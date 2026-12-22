import { type Circuit, HALF_WIDTH, type Spot } from './circuit'
import { clamp, mix, smoothstep } from './spring'

export const CAR_LENGTH = 5.2
export const CAR_WIDTH = 2

/** A place to stand: `s` units past the start line, `side` units from the middle of the track. */
export type Slot = { s: number; side: number }

/** The three painted boxes, for 1st, 2nd and 3rd place. */
export const BOXES: Slot[] = [
  { s: 20, side: -4.6 },
  { s: 17, side: 0 },
  { s: 14, side: 4.6 },
]

/** The starting grid: two columns behind the line. Places count from 0. */
export const gridSlot = (place: number): Slot => ({ s: -6 - 5 * place, side: place % 2 ? 3 : -3 })

/** How a car stands on the track. Angles are in radians. */
export type Pose = {
  s: number
  side: number
  lift: number
  yaw: number
  pitch: number
  roll: number
  steer: number
}

export const pose = (): Pose => ({ s: 0, side: 0, lift: 0, yaw: 0, pitch: 0, roll: 0, steer: 0 })

const FRAME = 1 / 60
const TOP_SPEED = 118
const SLOWEST_CORNER = 60
const GRIP = 210
const ACCELERATION = 48
const BRAKING = 80
/** Between two cars there is always this much track, plus this much time. */
const SPACING = 6.2
const GAP = 0.045
/** Cars closer than this along the track need room next to each other. */
const BESIDE = 7.6
const ROOM = 2.55
const MAX_SIDE = HALF_WIDTH - CAR_WIDTH / 2 - 0.4

/** A lap that is already worked out: for every car, one number per frame. */
export type Lap = {
  frames: number
  /** When the first three have stopped, in seconds. The others follow a moment later. */
  arrival: number
  s: Float32Array[]
  side: Float32Array[]
  yaw: Float32Array[]
  pitch: Float32Array[]
  roll: Float32Array[]
  steer: Float32Array[]
  /** Follows the front of the field and the watched cars, for the camera. */
  focus: Float32Array
}

export const lapSeconds = (lap: Lap) => (lap.frames - 1) * FRAME

/** The pose of one car `t` seconds after the start. Writes into `out`. */
export function sampleLap(lap: Lap, t: number, car: number, out: Pose): void {
  const at = clamp(t / FRAME, 0, lap.frames - 1.001)
  const f = Math.floor(at)
  const part = at - f
  out.s = mix(lap.s[car][f], lap.s[car][f + 1], part)
  out.side = mix(lap.side[car][f], lap.side[car][f + 1], part)
  out.yaw = mix(lap.yaw[car][f], lap.yaw[car][f + 1], part)
  out.pitch = mix(lap.pitch[car][f], lap.pitch[car][f + 1], part)
  out.roll = mix(lap.roll[car][f], lap.roll[car][f + 1], part)
  out.steer = mix(lap.steer[car][f], lap.steer[car][f + 1], part)
  out.lift = 0
}

export const lapFocus = (lap: Lap, t: number) => read(lap.focus, t / FRAME)

/**
 * Works out one lap from any line-up to any other, for example from your three picks to the real
 * result. While it plays, the frame loop only reads it back.
 */
export function planLap(
  circuit: Circuit,
  start: Slot[],
  finish: Slot[],
  watched: number[] = [],
): Lap {
  const from = ranks(start)
  const to = ranks(finish)
  const base = standingLap(circuit)
  const frames = base.length + Math.ceil((GAP * start.length) / FRAME) + 8
  const random = seeded(to.indexOf(0) * 23 + to.indexOf(1))

  // Cars overtake at random moments. If that puts too many of them next to each other, draw again.
  let s = driveForwards(base, frames, start, finish, from, to, random)
  let side = makeRoom(circuit, s, start, finish, from, to)
  for (let draw = 0; draw < 30 && touching(s, side); draw++) {
    s = driveForwards(base, frames, start, finish, from, to, random)
    side = makeRoom(circuit, s, start, finish, from, to)
  }

  // The camera leaves with your three drivers and arrives with the three who really win.
  const winners = start.map((_, car) => car).filter((car) => to[car] < 3)
  const yours = watched.length ? watched : winners
  const mean = (group: number[], f: number) =>
    group.reduce((sum, car) => sum + s[car][f], 0) / group.length
  const focus = Float32Array.from({ length: frames }, (_, f) =>
    mix(mean(yours, f), mean(winners, f), smoothstep(0.3, 0.6, f / frames)),
  )
  smooth(focus, 14)
  const arrival = (base.length + (2 * GAP) / FRAME) * FRAME
  return { frames, arrival, s, side, focus, ...leanAndSteer(circuit, s, side) }
}

/** Along the track: everyone drives the same lap, later and further back the lower their place. */
function driveForwards(
  base: Float32Array,
  frames: number,
  start: Slot[],
  finish: Slot[],
  from: number[],
  to: number[],
  random: () => number,
): Float32Array[] {
  const seconds = base.length * FRAME
  const startLine = [...start].sort((a, b) => b.s - a.s)
  const finishLine = [...finish].sort((a, b) => b.s - a.s)
  return start.map((_, car) => {
    // The field spreads out first. Then each car changes places at its own moment, and takes
    // longer the more places it moves.
    const half = clamp(0.13 + Math.abs(to[car] - from[car]) * 0.024, 0.13, 0.31)
    const middle = mix(0.23 + half, 0.87 - half, random())
    return Float32Array.from({ length: frames }, (_, f) => {
      const t = f * FRAME
      const place = mix(from[car], to[car], smoothstep(middle - half, middle + half, t / seconds))
      const standing = placeOf(t < seconds / 2 ? startLine : finishLine, place)
      const racing = smoothstep(0.35, 2.7, t) * (1 - smoothstep(seconds - 2.6, seconds - 0.6, t))
      const late = GAP * place * smoothstep(0.35, 2.7, t)
      return read(base, (t - late) / FRAME) + mix(standing, 14 - SPACING * place, racing)
    })
  })
}

/** Two cars next to each other for a while. Which one is on the left never changes meanwhile. */
type Meeting = { left: Float32Array; right: Float32Array; from: number; room: Float32Array }

/** Sideways: follow the racing line, but leave room for every car alongside. */
function makeRoom(
  circuit: Circuit,
  s: Float32Array[],
  start: Slot[],
  finish: Slot[],
  from: number[],
  to: number[],
): Float32Array[] {
  const side = s.map((distance, car) => {
    const own = to[car] % 2 ? 1.3 : -1.3
    const line = distance.map((here) => {
      const left = circuit.length + finish[car].s - here
      const leaving = smoothstep(4, 60, here - start[car].s)
      const free = mix(start[car].side, circuit.racingLine(here) + own, leaving)
      return mix(finish[car].side, free, smoothstep(110, 230, left))
    })
    smooth(line, 10)
    return line
  })

  const meetings: Meeting[] = []
  const frames = s[0].length
  for (let a = 0; a < s.length; a++) {
    for (let b = a + 1; b < s.length; b++) {
      for (let f = 0; f < frames; f++) {
        if (Math.abs(s[a][f] - s[b][f]) >= BESIDE) continue
        const first = f
        while (f < frames && Math.abs(s[a][f] - s[b][f]) < BESIDE) f++
        // Side by side on the grid the painted lanes decide. Later, whoever gains places goes left.
        // That gives one order for all cars, so three of them can never block each other.
        const order =
          first === 0
            ? start[a].side - start[b].side
            : f === frames
              ? finish[a].side - finish[b].side
              : to[a] - from[a] - (to[b] - from[b]) || a - b
        const room = Float32Array.from({ length: f - first }, (_, i) => {
          const apart = Math.abs(s[a][first + i] - s[b][first + i])
          return ROOM * (1 - smoothstep(CAR_LENGTH + 0.3, BESIDE, apart))
        })
        meetings.push({
          left: side[order < 0 ? a : b],
          right: side[order < 0 ? b : a],
          from: first,
          room,
        })
      }
    }
  }

  // Push cars apart, smooth the paths, repeat. The smoothing makes them move over in good time.
  for (let round = 0; round < 20; round++) {
    for (const { left, right, from: first, room } of meetings) {
      for (let i = 0; i < room.length; i++) {
        const f = first + i
        const missing = room[i] - (right[f] - left[f])
        if (missing <= 0) continue
        // Half each, unless one of them is already at the edge of the track.
        const goLeft = clamp(missing / 2, missing - (MAX_SIDE - right[f]), left[f] + MAX_SIDE)
        left[f] -= goLeft
        right[f] += missing - goLeft
      }
    }
    for (const line of side) {
      for (let f = 0; f < frames; f++) line[f] = clamp(line[f], -MAX_SIDE, MAX_SIDE)
      smooth(line, round < 15 ? 7 : 2)
    }
  }

  // The smoothing leaves everyone a few centimetres off. Start and stop exactly in the painted slot.
  side.forEach((line, car) => {
    const [first, last] = [start[car].side - line[0], finish[car].side - line[frames - 1]]
    for (let f = 0; f < 60; f++) {
      const part = 1 - smoothstep(0, 60, f)
      line[f] += first * part
      line[frames - 1 - f] += last * part
    }
  })
  return side
}

function touching(s: Float32Array[], side: Float32Array[]): boolean {
  for (let a = 0; a < s.length; a++) {
    for (let b = a + 1; b < s.length; b++) {
      for (let f = 0; f < s[a].length; f += 2) {
        if (
          Math.abs(s[a][f] - s[b][f]) < CAR_LENGTH &&
          Math.abs(side[a][f] - side[b][f]) < CAR_WIDTH
        ) {
          return true
        }
      }
    }
  }
  return false
}

/** Turns the path of every car into the small movements of its body and front wheels. */
function leanAndSteer(circuit: Circuit, s: Float32Array[], side: Float32Array[]) {
  const frames = s[0].length
  const list = () => s.map(() => new Float32Array(frames))
  const [yaw, pitch, roll, steer] = [list(), list(), list(), list()]
  const spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
  s.forEach((distance, car) => {
    for (let f = 0; f < frames; f++) {
      const before = Math.max(f - 3, 0)
      const after = Math.min(f + 3, frames - 1)
      const travelled = distance[after] - distance[before]
      const speed = travelled / ((after - before) * FRAME)
      const acceleration = (distance[after] + distance[before] - 2 * distance[f]) / (3 * FRAME) ** 2
      const { bend } = circuit.at(distance[f], 0, spot)
      yaw[car][f] = Math.atan2(side[car][after] - side[car][before], Math.max(travelled, 0.8))
      pitch[car][f] = clamp(-acceleration * 0.0009, -0.05, 0.07)
      roll[car][f] = clamp(speed * speed * bend * 0.0003, -0.09, 0.09)
      steer[car][f] = clamp(bend * 11 + yaw[car][f] * 0.7, -0.45, 0.45)
    }
    smooth(yaw[car], 3)
    smooth(pitch[car], 4)
    smooth(steer[car], 4)
  })
  return { yaw, pitch, roll, steer }
}

/** The distance covered at every frame of a lap from standstill to standstill. */
function standingLap(circuit: Circuit): Float32Array {
  const steps = 1200
  const step = circuit.length / steps
  const speed = new Float32Array(steps + 1)
  const spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
  for (let i = 1; i < steps; i++) {
    const { bend } = circuit.at(i * step, 0, spot)
    speed[i] = clamp(Math.sqrt(GRIP / Math.max(Math.abs(bend), 1e-4)), SLOWEST_CORNER, TOP_SPEED)
  }
  for (let i = 1; i <= steps; i++) {
    speed[i] = Math.min(speed[i], Math.sqrt(speed[i - 1] ** 2 + 2 * ACCELERATION * step))
  }
  for (let i = steps - 1; i >= 0; i--) {
    speed[i] = Math.min(speed[i], Math.sqrt(speed[i + 1] ** 2 + 2 * BRAKING * step))
  }

  const still = 8
  const distance = Array.from({ length: still }, () => 0)
  let time = 0
  for (let i = 0; i < steps; i++) {
    const lasts = (2 * step) / (speed[i] + speed[i + 1])
    const gain = (speed[i + 1] - speed[i]) / lasts
    for (let next = (distance.length - still) * FRAME; next < time + lasts; next += FRAME) {
      const part = next - time
      distance.push(i * step + speed[i] * part + (gain * part * part) / 2)
    }
    time += lasts
  }
  distance.push(...Array.from({ length: still + 1 }, () => circuit.length))
  const lap = Float32Array.from(distance)
  smooth(lap, 6)
  return lap
}

/** Reads a list between two entries. Before the first and after the last it stays the same. */
function read(values: Float32Array, at: number): number {
  const i = clamp(at, 0, values.length - 1)
  const floor = Math.min(Math.floor(i), values.length - 2)
  return mix(values[floor], values[floor + 1], i - floor)
}

/** Where a place in a line-up is. Also works halfway between two places. */
function placeOf(line: Slot[], place: number): number {
  const i = clamp(Math.floor(place), 0, line.length - 2)
  return mix(line[i].s, line[i + 1].s, place - i)
}

/** The place of every car in a line-up, counting from 0 at the front. */
function ranks(slots: Slot[]): number[] {
  const line = slots.map((_, car) => car).sort((a, b) => slots[b].s - slots[a].s)
  return slots.map((_, car) => line.indexOf(car))
}

/** Averages each value with its neighbours, twice, which takes out sudden changes. */
function smooth(values: Float32Array, radius: number): void {
  const last = values.length - 1
  const copy = new Float32Array(values.length)
  for (let pass = 0; pass < 2; pass++) {
    copy.set(values)
    let sum = 0
    for (let i = -radius; i <= radius; i++) sum += copy[clamp(i, 0, last)]
    for (let i = 0; i <= last; i++) {
      values[i] = sum / (2 * radius + 1)
      sum += copy[Math.min(i + radius + 1, last)] - copy[Math.max(i - radius, 0)]
    }
  }
}

/** Random numbers that are the same every time, so the same race always looks the same. */
function seeded(seed: number): () => number {
  let state = seed + 1
  return () => {
    state = (state * 16807) % 2147483647
    return (state % 10000) / 10000
  }
}
