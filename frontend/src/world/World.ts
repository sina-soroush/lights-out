import { Scene, WebGLRenderer } from 'three'
import { CameraRig } from './camera'
import { Cars, type Livery } from './cars'
import { Circuit, type Spot } from './circuit'
import { ground } from './ground'
import { Lamps } from './lamps'
import { setNight, shared } from './materials'
import { type Label, lettering, PAINT_FONT, PaintedBox } from './paint'
import {
  BOXES,
  gridSlot,
  type Lap,
  lapFocus,
  lapSeconds,
  type Pose,
  pose,
  sampleLap,
  type Slot,
} from './race'
import type { LapAnswer, LapRequest } from './race.worker'
import { Quality } from './quality'
import { crowd, scenery, trees } from './scenery'
import { type Insets, type Shot, SHOTS } from './shots'
import { clamp, mix, smoothstep, Spring } from './spring'
import { Trails } from './trails'

export const FIELD = 22
/** When a frame takes longer than this, in milliseconds, moving pictures do more harm than good. */
const TOO_SLOW = 45
/**
 * How long to go on drawing when nothing moves any more, in seconds. The first picture after a
 * break can take long, because the device has put its graphics to sleep.
 */
const REST = 2

/** A car on its way to a slot: it drives there, or hops over like a toy that someone picks up. */
type Move = {
  hop: boolean
  t: number
  seconds: number
  from: Pose
  to: Slot
  livery?: Livery
  painted?: boolean
}

/**
 * The 3D world behind the pages. It has one frame loop, which reads and writes plain numbers and
 * never touches React. When nothing moves for a moment, it stops drawing completely.
 */
export class World {
  /** Hears the time between two frames, in milliseconds. */
  onFrame: ((ms: number) => void) | null = null

  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly rig = new CameraRig()
  private readonly quality: Quality
  private readonly circuit = new Circuit()
  private readonly cars = new Cars(this.circuit, FIELD)
  private readonly lamps = new Lamps()
  private readonly trails = new Trails(this.circuit)
  private readonly boxes = BOXES.map((slot, i) => new PaintedBox(i + 1, slot))
  private readonly cheer = { value: 0 }
  private readonly worker = new Worker(new URL('./race.worker.ts', import.meta.url), {
    type: 'module',
  })

  private readonly poses = Array.from({ length: FIELD }, pose)
  /** Where each car stands or is going, and its own slot on the grid. */
  private readonly slots = Array.from({ length: FIELD }, (_, car) => gridSlot(car))
  private home = [...this.slots]
  private drivers = FIELD
  private liveries: Livery[]
  private readonly moves = new Map<number, Move>()
  private readonly springs = {
    lamps: Array.from({ length: 5 }, () => new Spring(0, 0.12)),
    yours: BOXES.map(() => new Spring(0, 0.35)),
    shown: BOXES.map(() => new Spring(0, 0.5)),
    night: new Spring(0, 0.9),
    cheer: new Spring(0, 0.8),
  }
  private readonly texts = BOXES.map(() => 'null')

  private lap: { plan: Lap | null; t: number; target: Slot[]; done: () => void } | null = null
  /** Goes up when a page wants something new. A race that was about to start then gives up. */
  private round = 0
  private following = false
  private readonly spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
  private request = 0
  private last = 0
  /** The seconds since something moved. */
  private still = 0
  private overview = { x: 0, z: 0 }

  private constructor(
    canvas: HTMLCanvasElement,
    /**
     * Set when the visitor asked for less motion, or when the device is far too slow for it: the
     * camera cuts and the race is skipped.
     */
    private calm: boolean,
    teams: Livery[],
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      stencil: true,
      powerPreference: 'high-performance',
    })
    this.quality = new Quality(this.renderer, () => this.draw())
    canvas.addEventListener('webglcontextrestored', () => this.wake())
    this.liveries = Array.from(
      { length: FIELD },
      (_, car) => teams[Math.floor(car / 2) % teams.length],
    )
    this.scene.matrixWorldAutoUpdate = false
    this.scene.add(
      ...ground(this.circuit),
      ...scenery(this.circuit, teams),
      ...crowd(this.cheer),
      ...trees(this.circuit),
      ...this.cars.meshes,
      ...this.boxes.map((box) => box.mesh),
      ...this.lamps.meshes,
      this.trails.mesh,
      lettering(['LIGHTS', 'OUT'], 38, 11.6, 13),
    )
    this.liveries.forEach((livery, car) => this.cars.paint(car, livery))
    this.slots.forEach((slot, car) => {
      Object.assign(this.poses[car], slot)
      this.cars.put(car, this.poses[car])
    })
    setNight(0)
  }

  /** Builds everything, compiles the shaders and draws a few times, all before anyone sees it. */
  static async create(canvas: HTMLCanvasElement, calm: boolean, teams: Livery[]): Promise<World> {
    await document.fonts.load(`400 100px ${PAINT_FONT}`, 'LIGHTS OUT 123')
    const world = new World(canvas, calm, teams)
    world.resize()
    await world.renderer.compileAsync(world.scene, world.rig.camera)
    world.look(SHOTS.start, { top: 0, right: 0, bottom: 0, left: 0 }, 0)
    world.rig.step(0)
    // The first drawing of anything is slow, and would hold up the race when the camera gets there.
    // So draw it all now, also what is out of sight.
    const things = world.scene.children
    const before = things.map(({ visible, frustumCulled }) => ({ visible, frustumCulled }))
    things.forEach((thing) => Object.assign(thing, { visible: true, frustumCulled: false }))
    world.draw()
    if (world.fit() > TOO_SLOW) world.calm = true
    things.forEach((thing, i) => Object.assign(thing, before[i]))
    return world
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement
    this.renderer.setPixelRatio(this.quality.ratio(width, height))
    this.renderer.setSize(width, height, false)
    this.rig.resize(width, height)
    this.wake()
  }

  // What the pages can ask for

  look(shot: Shot, insets: Insets, seconds = 1.2): void {
    this.following = false
    this.rig.aim(shot, this.calm ? 0 : seconds)
    this.rig.frame(insets, this.calm)
    this.wake()
  }

  /** The camera stays with the cars for as long as a lap lasts. */
  follow(insets: Insets): void {
    this.following = true
    this.rig.frame(insets, this.calm)
    this.wake()
  }

  lean(x: number, y: number): void {
    if (this.calm) return
    this.rig.lean(x, y)
    this.wake()
  }

  /** Switches on the first `count` of the five start lights. */
  lights(count: number): void {
    this.springs.lamps.forEach((lamp, i) => (lamp.target = i < count ? 1 : 0))
    this.wake()
  }

  night(on: boolean, now = false): void {
    if (now) this.springs.night.jump(on ? 1 : 0)
    this.springs.night.target = on ? 1 : 0
    setNight(this.springs.night.value)
    this.wake()
  }

  /** Sends everyone back to the grid, in new colours. Car 0 stands first. */
  field(liveries: Livery[]): void {
    this.round++
    this.skip()
    this.trails.clear()
    // Whoever stands first now becomes the new first car, so nobody has to cross the whole grid.
    const order = this.order()
    const poses = order.map((car) => ({ ...this.poses[car] }))
    const old = order.map((car) => this.liveries[car])
    this.moves.clear()
    this.drivers = this.cars.count = Math.min(liveries.length, FIELD)
    this.liveries = old.map((livery, car) => liveries[car] ?? livery)
    this.liveries.forEach((livery, car) => {
      Object.assign(this.poses[car], poses[car])
      this.cars.paint(car, old[car])
      this.slots[car] = this.home[car] = gridSlot(car)
      this.send(car, { hop: true, t: -car * 0.028, seconds: 0.62, livery })
    })
    this.mark([])
    this.write([])
  }

  /** The cars from first to last, as they are on the track right now. */
  order(): number[] {
    const cars = this.poses.map((_, car) => car).filter((car) => car < this.drivers)
    return cars.sort((a, b) => this.poses[b].s - this.poses[a].s)
  }

  /** Which car stands in each box. Cars that are no longer in one go back to the grid. */
  picks(boxes: (number | null)[]): void {
    this.round++
    this.skip()
    this.trails.clear()
    let hops = 0
    this.slots.forEach((slot, car) => {
      const box = boxes.indexOf(car)
      const target = box >= 0 ? BOXES[box] : this.home[car]
      if (slot === target) return
      this.slots[car] = target
      const fromGrid = box >= 0 && slot.s < 0
      const seconds = fromGrid ? clamp(0.75 + (target.s - slot.s) / 75, 1, 2.1) : 0.7
      this.send(car, { hop: !fromGrid, t: fromGrid ? 0 : -0.028 * hops++, seconds })
    })
    this.mark(boxes.map((car) => car !== null))
  }

  /** Paints a word ahead of each box, for example a driver's code. */
  write(labels: (Label | null)[]): void {
    this.boxes.forEach((box, i) => {
      const label = labels[i] ?? null
      const text = JSON.stringify(label)
      if (text === this.texts[i]) return
      this.texts[i] = text
      if (label) {
        box.write(label)
        this.springs.shown[i].jump(0)
      }
      this.springs.shown[i].target = label ? 1 : 0
    })
    this.wake()
  }

  /** Turns boxes yellow: your pick stands in the right place. */
  mark(right: boolean[]): void {
    this.springs.yours.forEach((spring, i) => (spring.target = right[i] ? 1 : 0))
    this.wake()
  }

  /**
   * One lap from where the cars stand now to a finishing order (car numbers, winner first).
   * `podium` puts the first three into the boxes. `onStart` runs when the lights go out and the cars
   * leave. Resolves when the first three have stopped.
   */
  async race(
    finish: number[],
    {
      mine = [],
      podium = true,
      onStart,
    }: { mine?: number[]; podium?: boolean; onStart?: () => void } = {},
  ) {
    const slots = finish.map((_, place) =>
      podium ? (BOXES[place] ?? gridSlot(place - BOXES.length)) : gridSlot(place),
    )
    const target = this.home.map((slot, car) => slots[finish.indexOf(car)] ?? slot)
    // The lights stay on for a moment, as before a real start.
    const round = ++this.round
    const plan = this.calm ? null : await this.plan(target, mine, round)
    if (round !== this.round) return
    this.lights(0)
    this.mark([])
    this.moves.clear()
    this.liveries.forEach((livery, car) => this.cars.paint(car, livery))
    await new Promise<void>((done) => {
      if (!podium) this.home = target
      this.lap = { plan, t: 0, target, done }
      if (plan) {
        this.trails.follow(plan, mine)
        this.wake()
        onStart?.()
      } else {
        this.skip()
      }
    })
  }

  /** Ends the lap now: every car stands where it finishes. */
  skip(): void {
    if (!this.lap) return
    const { target, done } = this.lap
    this.lap = null
    this.trails.finish()
    target.forEach((slot, car) => {
      this.slots[car] = slot
      Object.assign(this.poses[car], pose(), slot)
      this.cars.put(car, this.poses[car])
    })
    this.wake()
    done()
  }

  /** Makes the grandstand jump for a moment. */
  applaud(): void {
    if (this.calm) return
    this.springs.cheer.target = 1
    setTimeout(() => {
      this.springs.cheer.target = 0
      this.wake()
    }, 2600)
    this.wake()
  }

  dispose(): void {
    cancelAnimationFrame(this.request)
    this.worker.terminate()
    this.renderer.dispose()
  }

  // The frame loop

  private wake(): void {
    if (this.request) return
    this.last = 0
    this.request = requestAnimationFrame(this.frame)
  }

  private readonly frame = (now: number): void => {
    // After a pause or a very long frame, go on slowly instead of jumping ahead.
    const ms = this.last ? now - this.last : 1000 / 60
    if (this.last) this.onFrame?.(ms)
    this.last = now
    this.still = this.step(Math.min(ms / 1000, 0.05)) ? 0 : this.still + ms / 1000
    if (this.quality.isLate(ms)) this.fit()
    this.draw()
    this.request = this.still < REST ? requestAnimationFrame(this.frame) : 0
  }

  private draw(): void {
    this.renderer.render(this.scene, this.rig.camera)
  }

  /** Makes the picture as sharp as this device can draw it in time. Returns the time of a frame. */
  private fit(): number {
    const before = this.quality.measure()
    const { width } = this.renderer.domElement
    this.resize()
    return this.renderer.domElement.width === width ? before : this.quality.measure()
  }

  private step(dt: number): boolean {
    let moving = false
    const { lamps, yours, shown, night, cheer } = this.springs
    lamps.forEach((spring, i) => {
      moving = spring.step(dt) || moving
      this.lamps.level.value[i] = spring.value
    })
    this.boxes.forEach((box, i) => {
      moving = yours[i].step(dt) || moving
      moving = shown[i].step(dt) || moving
      box.yours.value = yours[i].value
      box.shown.value = shown[i].value
    })
    if (night.step(dt)) {
      setNight(night.value)
      moving = true
    }
    if (cheer.step(dt) || cheer.target > 0) {
      this.cheer.value = cheer.value
      shared.time.value = (shared.time.value + dt) % 1000
      moving = true
    }
    moving = this.trails.step(dt) || moving
    if (this.lap?.plan) {
      this.playLap(this.lap.plan, (this.lap.t += dt))
      moving = true
    }
    for (const [car, move] of this.moves) {
      this.playMove(car, move, dt)
      moving = true
    }

    const { x, z } = this.overview
    moving = this.rig.step(dt) || moving
    const { camera } = this.rig
    this.overview.x = camera.position.x
    this.overview.z = camera.position.z
    const travelled = Math.hypot(this.overview.x - x, this.overview.z - z)
    // Half a frame of motion blur, like a film camera. Not after a cut.
    shared.blur.value = travelled < 6 ? travelled * 0.6 : 0
    return moving
  }

  private playLap(plan: Lap, t: number): void {
    for (let car = 0; car < FIELD; car++) {
      sampleLap(plan, t, car, this.poses[car])
      this.cars.put(car, this.poses[car])
    }
    if (this.following) {
      // Close at the start and at the finish, further away in between.
      const far =
        smoothstep(0.2, 2.6, t) * (1 - smoothstep(plan.arrival - 3.4, plan.arrival - 0.4, t))
      const seconds = mix(1, 0.8, far)
      // The camera is a spring, so it runs behind. Aiming that much earlier makes up for it.
      const focus = lapFocus(plan, t + Spring.lag(seconds))
      const ahead = this.circuit.at(focus + mix(3, 8, far), 0, this.spot)
      this.rig.aim(
        {
          look: [ahead.x, 0, ahead.z],
          from: [0.1 + 0.34 * Math.sin(ahead.heading), mix(0.62, 0.78, far), 0.8],
          width: mix(36, 76, far),
          height: mix(24, 40, far),
        },
        seconds,
      )
    }
    if (t >= plan.arrival) this.lap?.done()
    if (t >= lapSeconds(plan)) this.skip()
  }

  private send(car: number, move: Omit<Move, 'from' | 'to'>): void {
    const to = this.slots[car]
    // A move that was still on its way may not have put its new paint on yet.
    if (this.calm || !move.livery) this.cars.paint(car, this.liveries[car])
    if (this.calm) {
      this.moves.delete(car)
      Object.assign(this.poses[car], pose(), to)
      this.cars.put(car, this.poses[car])
    } else {
      this.moves.set(car, { ...move, from: { ...this.poses[car] }, to })
    }
  }

  private playMove(car: number, move: Move, dt: number): void {
    move.t += dt
    if (move.t < 0) return
    const u = Math.min(move.t / move.seconds, 1)
    const { from, to } = move
    const now = this.poses[car]
    if (move.hop) {
      const part = smoothstep(0, 1, u)
      now.s = mix(from.s, to.s, part)
      now.side = mix(from.side, to.side, part)
      now.lift = from.lift * (1 - u) + 4 * u * (1 - u) * (1.7 + Math.abs(to.s - from.s) * 0.05)
      now.yaw = mix(from.yaw, 0, part)
      now.pitch = now.steer = 0
      // New paint goes on in the air, halfway through a roll.
      now.roll = move.livery ? part * 2 * Math.PI : 0
      if (move.livery && u > 0.5 && !move.painted) {
        this.cars.paint(car, move.livery)
        move.painted = true
      }
    } else {
      driveOut(from, to, u, move.seconds, now)
    }
    if (u === 1) {
      Object.assign(now, pose(), to)
      this.moves.delete(car)
    }
    this.cars.put(car, now)
  }

  /**
   * Works out the lap while the lights are still on, as long as before a real start. If that fails
   * there is no plan, and the race goes straight to its result.
   */
  private async plan(finish: Slot[], watched: number[], round: number): Promise<Lap | null> {
    const lap = new Promise<Lap | null>((resolve) => {
      this.worker.onmessage = ({ data }: MessageEvent<LapAnswer>) => {
        if (data.round === round) resolve(data.lap)
      }
      this.worker.onerror = () => resolve(null)
      this.worker.postMessage({ round, start: this.slots, finish, watched } satisfies LapRequest)
    })
    await new Promise((done) => setTimeout(done, 1100))
    return lap
  }
}

/** From a grid slot, through the free lane in the middle, into one of the boxes. */
function driveOut(from: Pose, to: Slot, u: number, seconds: number, out: Pose): void {
  const side = (s: number) => {
    const lane = mix(from.side, 0, smoothstep(0, 9, s - from.s))
    return mix(lane, to.side, smoothstep(-2, to.s - 3, s))
  }
  const distance = to.s - from.s
  out.s = from.s + distance * u * u * u * (10 + u * (6 * u - 15))
  out.side = side(out.s)
  const angle = (s: number) => Math.atan2(side(s + 0.6) - side(s - 0.6), 1.2)
  out.yaw = angle(out.s)
  out.steer = clamp((angle(out.s + 1.5) - out.yaw) * 2, -0.45, 0.45)
  const acceleration = (distance * 60 * u * (1 - u) * (1 - 2 * u)) / seconds ** 2
  out.pitch = clamp(-acceleration * 0.0011, -0.05, 0.06)
  // Someone may pick a car that is still in the air. It lands on the way.
  const landing = Math.max(1 - u * 5, 0) ** 2
  out.lift = from.lift * landing
  out.roll = (from.roll > Math.PI ? from.roll - 2 * Math.PI : from.roll) * landing
}
