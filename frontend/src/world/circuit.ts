import { CatmullRomCurve3, Vector3 } from 'three'
import { clamp, mix } from './spring'

/** From the middle of the track to its edge. One unit is about a metre. */
export const HALF_WIDTH = 7

/** The middle of the track from above, as [x, z]. Cars start at the first point and drive up z. */
const POINTS = [
  [0, 0],
  [0, 30],
  [0, 52],
  [-1, 66],
  [-11, 91],
  [-34, 105],
  [-60, 97],
  [-75, 72],
  [-72, 42],
  [-88, 18],
  [-116, 10],
  [-138, -10],
  [-140, -42],
  [-118, -62],
  [-90, -58],
  [-68, -74],
  [-66, -108],
  [-62, -142],
  [-37, -162],
  [-10, -154],
  [0, -130],
  [0, -112],
  [0, -84],
  [0, -56],
  [0, -28],
]

const SAMPLES = 2048

/** A place on the track. `bend` is positive where the track turns towards positive sides. */
export type Spot = { x: number; z: number; heading: number; bend: number }

export class Circuit {
  readonly length: number
  private readonly x = new Float32Array(SAMPLES + 1)
  private readonly z = new Float32Array(SAMPLES + 1)
  private readonly heading = new Float32Array(SAMPLES + 1)
  private readonly bend = new Float32Array(SAMPLES + 1)
  private readonly line = new Float32Array(SAMPLES + 1)
  /** How far the heading turns in one lap: a full circle, left or right. */
  private readonly turn: number

  constructor() {
    const curve = new CatmullRomCurve3(
      POINTS.map(([x, z]) => new Vector3(x, 0, z)),
      true,
      'centripetal',
    )
    curve.arcLengthDivisions = 4000
    this.length = curve.getLength()
    curve.getSpacedPoints(SAMPLES).forEach((point, i) => {
      this.x[i] = point.x
      this.z[i] = point.z
    })

    const { x, z, heading, bend } = this
    for (let i = 0; i < SAMPLES; i++) {
      const before = (i || SAMPLES) - 1
      const angle = Math.atan2(x[i + 1] - x[before], z[i + 1] - z[before])
      const last = i ? heading[i - 1] : 0
      heading[i] = last + wrap(angle - last)
    }
    this.turn = heading[SAMPLES - 1] > 0 ? 2 * Math.PI : -2 * Math.PI
    heading[SAMPLES] = heading[0] + this.turn

    const step = this.length / SAMPLES
    for (let i = 0; i < SAMPLES; i++) {
      const before = i ? heading[i - 1] : heading[SAMPLES - 1] - this.turn
      bend[i] = (heading[i + 1] - before) / (2 * step)
    }
    bend[SAMPLES] = bend[0]
    bend.set(blur(bend, 3 / step))

    // The racing line: wide before and after a corner, close to the inside in the middle of it.
    const corner = blur(bend, 9 / step)
    const around = blur(bend, 40 / step)
    this.line.forEach((_, i) => {
      this.line[i] = clamp(corner[i] * 190 - around[i] * 150, -3.4, 3.4)
    })
  }

  /** The place `s` units along the track and `side` units from its middle. Writes into `spot`. */
  at(s: number, side: number, spot: Spot): Spot {
    const laps = Math.floor(s / this.length)
    const position = (s / this.length - laps) * SAMPLES
    const i = Math.floor(position)
    const t = position - i
    const heading = mix(this.heading[i], this.heading[i + 1], t)
    spot.x = mix(this.x[i], this.x[i + 1], t) + Math.cos(heading) * side
    spot.z = mix(this.z[i], this.z[i + 1], t) - Math.sin(heading) * side
    spot.heading = heading + laps * this.turn
    spot.bend = mix(this.bend[i], this.bend[i + 1], t)
    return spot
  }

  racingLine(s: number): number {
    const lap = s / this.length
    return this.line[Math.floor((lap - Math.floor(lap)) * SAMPLES)]
  }
}

/** Everything the ground needs to paint stripes that follow the track. */
export type DistanceField = {
  /** The distance to the middle of the track, row by row. */
  distances: Float32Array
  columns: number
  rows: number
  left: number
  top: number
  width: number
  depth: number
}

/** Measures how far each point of the ground is from the track. */
export function distanceField(circuit: Circuit, columns = 256): DistanceField {
  const margin = 170
  const count = 1024
  const xs = new Float32Array(count)
  const zs = new Float32Array(count)
  const spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
  for (let i = 0; i < count; i++) {
    circuit.at((i / count) * circuit.length, 0, spot)
    xs[i] = spot.x
    zs[i] = spot.z
  }
  const left = Math.min(...xs) - margin
  const top = Math.min(...zs) - margin
  const width = Math.max(...xs) + margin - left
  const depth = Math.max(...zs) + margin - top
  const rows = Math.round((columns * depth) / width)
  const distances = new Float32Array(columns * rows)

  // Working in blocks lets each one skip the parts of the track that can't be the nearest.
  const block = 16
  const near = new Uint16Array(count)
  const reach = (block * width) / columns
  for (let row = 0; row < rows; row += block) {
    for (let column = 0; column < columns; column += block) {
      const x = left + ((column + block / 2) / columns) * width
      const z = top + ((row + block / 2) / rows) * depth
      let nearest = Infinity
      for (let i = 0; i < count; i++)
        nearest = Math.min(nearest, (xs[i] - x) ** 2 + (zs[i] - z) ** 2)
      const limit = (Math.sqrt(nearest) + 1.5 * reach) ** 2
      let candidates = 0
      for (let i = 0; i < count; i++) {
        if ((xs[i] - x) ** 2 + (zs[i] - z) ** 2 < limit) near[candidates++] = i
      }
      for (let r = row; r < Math.min(row + block, rows); r++) {
        for (let c = column; c < Math.min(column + block, columns); c++) {
          const px = left + ((c + 0.5) / columns) * width
          const pz = top + ((r + 0.5) / rows) * depth
          let best = Infinity
          for (let k = 0; k < candidates; k++) {
            const dx = xs[near[k]] - px
            const dz = zs[near[k]] - pz
            best = Math.min(best, dx * dx + dz * dz)
          }
          distances[r * columns + c] = Math.sqrt(best)
        }
      }
    }
  }
  return { distances, columns, rows, left, top, width, depth }
}

/** Turns any angle into one between -180 and 180 degrees. */
export const wrap = (angle: number) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI))

/** Averages every value of a closed loop with its neighbours. Twice, for a rounder result. */
function blur(values: Float32Array, reach: number): Float32Array {
  const size = values.length - 1
  const radius = Math.max(1, Math.round(reach))
  let from = values
  for (let pass = 0; pass < 2; pass++) {
    const to = new Float32Array(values.length)
    let sum = 0
    for (let i = -radius; i <= radius; i++) sum += from[(i + size) % size]
    for (let i = 0; i <= size; i++) {
      to[i] = sum / (2 * radius + 1)
      sum += from[(i + radius + 1) % size] - from[(i - radius + size) % size]
    }
    from = to
  }
  return from
}
