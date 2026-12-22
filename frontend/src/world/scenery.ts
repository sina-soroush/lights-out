import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  type Object3D,
} from 'three'
import type { Livery } from './cars'
import type { Circuit, Spot } from './circuit'
import { LAYER, solid } from './materials'
import { place, type Point, Shape } from './shape'
import { mix } from './spring'

const WHITE = '#ffffff'
const INK = '#141c46'
const PALE = '#cfdaff'
const STEEL = '#8fa2e6'

/** Where the five light pods hang, from left to right. */
export const PODS = [-2, -1, 0, 1, 2].map((i) => i * 2.35)
export const GANTRY_Z = 1.6

/** The gantry, the garages, the pit wall, the grandstands and the bridge, all in one piece. */
export function scenery(circuit: Circuit, teams: Livery[]): Object3D[] {
  const set = new Shape()

  // The gantry with the start lights
  for (const x of [-10.2, 10.2]) {
    set.box(WHITE, [x - 0.35, x + 0.35], [0, 7.9], [GANTRY_Z - 0.35, GANTRY_Z + 0.35])
    set.box(INK, [x - 0.7, x + 0.7], [0, 0.5], [GANTRY_Z - 0.7, GANTRY_Z + 0.7])
  }
  for (const y of [6.6, 7.8]) {
    for (const z of [-0.45, 0.45])
      set.beam(WHITE, [-10.2, y, GANTRY_Z + z], [10.2, y, GANTRY_Z + z], 0.18)
  }
  for (let i = 0; i < 12; i++) {
    const [x, up] = [-10.2 + i * 1.7, i % 2 === 0]
    for (const z of [-0.45, 0.45]) {
      set.beam(
        PALE,
        [x, up ? 6.6 : 7.8, GANTRY_Z + z],
        [x + 1.7, up ? 7.8 : 6.6, GANTRY_Z + z],
        0.12,
      )
    }
  }
  for (const x of PODS) {
    set.box(INK, [x - 0.72, x + 0.72], [4.15, 6.75], [GANTRY_Z - 0.3, GANTRY_Z + 0.3], 0.12)
  }

  // Pit wall and garages, one for each team
  set.box(WHITE, [-10.9, -10.5], [0, 1.05], [-112, 52])
  set.box(INK, [-10.95, -10.45], [0.8, 1.08], [-112, 52])
  teams.forEach(([main, second], i) => {
    const z = 40 - i * 13
    set.box(WHITE, [-29, -19], [0, 4.8], [z - 6.3, z + 6.3], 0.12)
    set.box(INK, [-19.1, -18.96], [0, 3.1], [z - 4.8, z + 4.8])
    set.box(main as `#${string}`, [-19.5, -18.7], [3.4, 4.5], [z - 6.3, z + 6.3])
    set.box(second as `#${string}`, [-18.75, -18.66], [3.4, 3.62], [z - 6.3, z + 6.3])
    set.box(PALE, [-27.5, -22], [4.8, 5.5], [z - 3, z + 3], 0.1)
  })

  // Grandstands: rows of steps with a wall in front and behind
  for (const [x, z, heading, length] of STANDS) {
    set.stand(x, z, heading)
    const along: [number, number] = [-length / 2, length / 2]
    for (let row = 0; row < ROWS; row++) {
      const [depth, y] = rowAt(row)
      set.box(row % 2 ? PALE : WHITE, [depth - 0.75, ROWS * 1.5], [y - 0.62, y], along)
    }
    set.box(INK, [-1.1, -0.8], [0, 1.5], along)
    set.box(STEEL, [ROWS * 1.5, ROWS * 1.5 + 0.3], [0, ROWS * 0.62 + 2.6], along)
  }

  // A footbridge over the far side of the track
  const { x, z, heading } = circuit.at(BRIDGE, 0, { x: 0, z: 0, heading: 0, bend: 0 })
  set.stand(x, z, heading)
  set.box(INK, [-15, 15], [6.2, 6.6], [-1.6, 1.6])
  for (const side of [-1.6, 1.6]) {
    set.beam(WHITE, [-15, 8, side], [15, 8, side], 0.2)
    for (let i = 0; i < 12; i++) {
      const [from, up] = [-15 + i * 2.5, i % 2 === 0]
      set.beam(WHITE, [from, up ? 6.6 : 8, side], [from + 2.5, up ? 8 : 6.6, side], 0.14)
    }
  }
  for (const end of [-14, 14]) {
    set.box(WHITE, [end - 0.5, end + 0.5], [0, 6.2], [-1.4, 1.4], 0.1)
    set.box(PALE, [end - 1.6, end + 1.6], [0, 0.5], [-2.4, 2.4])
  }

  const { body, shadow } = solid('SET')
  const geometry = set.build()
  return [
    layer(new Mesh(geometry, body), LAYER.solid),
    layer(new Mesh(geometry, shadow), LAYER.shadow),
  ]
}

const ROWS = 10
const BRIDGE = 318
/** Where each grandstand begins, the way it looks, and its length. */
const STANDS: [x: number, z: number, heading: number, length: number][] = [
  ...[0, 1, 2, 3].map((i): [number, number, number, number] => [15.5, 30 - i * 32, 0, 29]),
  [-36, -186, Math.PI / 2, 44],
  [-162, -28, Math.PI, 36],
  [-42, 128, -Math.PI / 2, 40],
]
const rowAt = (row: number): [depth: number, y: number] => [row * 1.5, 1.1 + row * 0.62]

/** Small wooden people. They jump while `cheer` is above 0. */
export function crowd(cheer: { value: number }): Object3D[] {
  const person = new Shape()
  turned(person, WHITE, [0, 0.3], [0.62, 0.22])
  turned(person, '#e2a987', [0.64, 0.1], [0.78, 0.19], [0.95, 0.13])

  const next = random(7)
  const people: Many = { place: [], shade: [] }
  for (const [x, z, heading, length] of STANDS) {
    for (let row = 0; row < ROWS; row++) {
      const [depth, y] = rowAt(row)
      for (let along = 0.6 - length / 2; along < length / 2 - 0.4; along += 0.86) {
        if (next() < 0.16) continue
        const seat: Point = [depth + (next() - 0.5) * 0.3, y, along + (next() - 0.5) * 0.25]
        people.place.push(...place({ x, z, heading }, seat), 1)
        SHIRTS[Math.floor(next() * SHIRTS.length)].toArray(people.shade, people.shade.length)
      }
    }
  }
  return many(person, people, cheer).slice(0, 1)
}

const SHIRTS = [WHITE, WHITE, PALE, '#9db6ff', INK, '#ffd9bf', '#f4a9bd', '#7fd6c8'].map(
  (hex) => new Color(hex),
)
const LEAVES = ['#f7f9ff', '#cddaff', '#a9ecdb'].map((hex) => new Color(hex))

/** Toy trees in small groups, wherever there is enough room around the track. */
export function trees(circuit: Circuit): Object3D[] {
  const tree = new Shape()
  turned(tree, '#5d6fb8', [0, 0.32], [1.5, 0.22])
  turned(tree, WHITE, [1.2, 0.9], [2.2, 1.75], [3.6, 1.55], [4.8, 0.55])

  const next = random(11)
  const wood: Many = { place: [], shade: [] }
  const spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
  const track = Array.from({ length: 240 }, (_, i) => {
    circuit.at((i / 240) * circuit.length, 0, spot)
    return [spot.x, spot.z]
  })
  const free = (x: number, z: number) =>
    track.every(([tx, tz]) => Math.hypot(tx - x, tz - z) > 19) &&
    // Not between the garages and the track, and not in a grandstand
    !(x > -34 && x < 36 && z > -116 && z < 60) &&
    STANDS.every(([sx, sz, , length]) => Math.hypot(sx - x, sz - z) > length / 2 + 12)
  for (let group = 0; group < 70; group++) {
    const [x, z] = [mix(-215, 75, next()), mix(-225, 170, next())]
    const leaf = LEAVES[Math.floor(next() * LEAVES.length)]
    for (let i = 0; i < 3 + next() * 6; i++) {
      const [tx, tz] = [x + (next() - 0.5) * 17, z + (next() - 0.5) * 17]
      if (!free(tx, tz)) continue
      wood.place.push(tx, 0, tz, 0.75 + next() * 0.75)
      leaf.toArray(wood.shade, wood.shade.length)
    }
  }
  return many(tree, wood, { value: 0 })
}

type Many = { place: number[]; shade: number[] }

/** The same small shape many times, in one draw call (and one more for the shadows). */
function many(shape: Shape, { place, shade }: Many, cheer: { value: number }): Object3D[] {
  const geometry = new InstancedBufferGeometry()
  for (const [name, attribute] of Object.entries(shape.build().attributes))
    geometry.setAttribute(name, attribute)
  geometry.setAttribute('place', new InstancedBufferAttribute(new Float32Array(place), 4))
  geometry.setAttribute('shade1', new InstancedBufferAttribute(new Float32Array(shade), 3))
  geometry.instanceCount = place.length / 4
  const { body, shadow } = solid('MANY', { cheer })
  return [
    layer(new Mesh(geometry, body), LAYER.solid),
    layer(new Mesh(geometry, shadow), LAYER.shadow),
  ]
}

/** A shape with six sides, like something turned on a lathe: pairs of height and radius. */
function turned(
  shape: Shape,
  coat: `#${string}`,
  ...rings: [height: number, radius: number][]
): void {
  const corner = (ring: number, side: number): Point => {
    const [y, radius] = rings[ring]
    const angle = (side / 6) * 2 * Math.PI
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const middle = (rings[i][0] + rings[i + 1][0]) / 2
    for (let k = 0; k < 6; k++) {
      shape.face(
        coat,
        [corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k)],
        [0, middle, 0],
      )
    }
  }
  const top = Array.from({ length: 6 }, (_, k) => corner(rings.length - 1, k))
  shape.face(coat, top, [0, rings[0][0], 0])
}

/** Random numbers that are the same on every visit. */
function random(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

function layer(mesh: Mesh, order: number): Mesh {
  mesh.renderOrder = order
  mesh.frustumCulled = false
  return mesh
}
