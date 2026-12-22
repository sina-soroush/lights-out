import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three'

export type Point = [x: number, y: number, z: number]

/** A fixed colour, or one of the two colours of a car's team. */
export type Coat = 'main' | 'second' | `#${string}`

/** A cross-section at one z. `cut` is how much of each corner is taken off. */
export type Ring = { z: number; x: [number, number]; y: [number, number]; cut?: number }

/** The centre of a wheel, then 1 for a rear and 2 for a front wheel. Zeros for everything else. */
export type Wheel = [x: number, y: number, z: number, kind: number]
const NO_WHEEL: Wheel = [0, 0, 0, 0]

const edge1 = new Vector3()
const edge2 = new Vector3()
const middle = new Vector3()

/** Collects simple blocks into one geometry, so that a whole scene needs only a few draw calls. */
export class Shape {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly tint: number[] = []
  private readonly coat: number[] = []
  private readonly wheel: number[] = []
  private origin = { x: 0, z: 0, heading: 0 }

  /** Everything added from now on stands at this place and looks in this direction. */
  stand(x: number, z: number, heading: number): this {
    this.origin = { x, z, heading }
    return this
  }

  /** A flat face. It is turned so that it looks away from `inside`. */
  face(coat: Coat, corners: Point[], centre: Point, wheel = NO_WHEEL, normals?: Point[]): this {
    const points = corners.map((point) => place(this.origin, point))
    const inside = place(this.origin, centre)
    const [a, b, c] = points
    edge1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    edge2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    edge1.cross(edge2)
    if (edge1.lengthSq() < 1e-12) return this
    edge1.normalize()
    middle.set(0, 0, 0)
    for (const [x, y, z] of points) middle.add(edge2.set(x, y, z))
    middle.divideScalar(points.length).sub(edge2.set(...inside))
    const outwards = edge1.dot(middle) >= 0
    if (!outwards) edge1.negate()

    const colour = coat === 'main' || coat === 'second' ? new Color(0) : new Color(coat)
    for (let i = 1; i < points.length - 1; i++) {
      for (const corner of outwards ? [0, i, i + 1] : [0, i + 1, i]) {
        this.position.push(...points[corner])
        this.normal.push(...(normals?.[corner] ?? (edge1.toArray() as Point)))
        this.tint.push(colour.r, colour.g, colour.b)
        this.coat.push(coat === 'main' ? 1 : 0, coat === 'second' ? 1 : 0)
        this.wheel.push(...wheel)
      }
    }
    return this
  }

  /** A block along z that can change its size from ring to ring. */
  block(coat: Coat, ...rings: Ring[]): this {
    const outlines = rings.map(outline)
    const centres = rings.map((ring): Point => [mean(ring.x), mean(ring.y), ring.z])
    for (let i = 0; i < rings.length - 1; i++) {
      const [a, b] = [outlines[i], outlines[i + 1]]
      const inside = centres[i].map((value, axis) => (value + centres[i + 1][axis]) / 2) as Point
      for (let k = 0; k < a.length; k++) {
        const next = (k + 1) % a.length
        this.face(coat, [a[k], a[next], b[next], b[k]], inside)
      }
    }
    const last = rings.length - 1
    this.face(coat, outlines[0], centres[1])
    return this.face(coat, outlines[last], centres[last - 1])
  }

  box(coat: Coat, x: [number, number], y: [number, number], z: [number, number], cut = 0): this {
    return this.block(coat, { z: z[0], x, y, cut }, { z: z[1], x, y, cut })
  }

  /** The same block on the left and on the right. */
  pair(coat: Coat, ...rings: Ring[]): this {
    this.block(coat, ...rings)
    return this.block(
      coat,
      ...rings.map((ring) => ({ ...ring, x: [-ring.x[1], -ring.x[0]] as [number, number] })),
    )
  }

  /** A round disc or roller that turns around the x axis. */
  roller(
    coat: Coat,
    centre: Point,
    radius: number,
    width: number,
    wheel = NO_WHEEL,
    sides = 18,
  ): this {
    const [x, y, z] = centre
    const at = (side: number, r: number, dx: number): Point => {
      const angle = (side / sides) * 2 * Math.PI
      return [x + dx, y + Math.sin(angle) * r, z + Math.cos(angle) * r]
    }
    const half = width / 2
    for (let i = 0; i < sides; i++) {
      const [a, b] = [i, i + 1]
      const round = [a, b, b, a].map((side) => at(side, 1, 0).map((v, k) => v - centre[k]) as Point)
      this.face(
        coat,
        [at(a, radius, -half), at(b, radius, -half), at(b, radius, half), at(a, radius, half)],
        centre,
        wheel,
        round,
      )
    }
    for (const dx of [-half, half]) {
      this.face(
        coat,
        Array.from({ length: sides }, (_, i) => at(i, radius, dx)),
        centre,
        wheel,
      )
    }
    return this
  }

  /** A square bar between two points. */
  beam(coat: Coat, from: Point, to: Point, size: number): this {
    const a = new Vector3(...from)
    const b = new Vector3(...to)
    const along = b.clone().sub(a)
    const across = new Vector3(0, 1, 0).cross(along)
    if (across.lengthSq() < 1e-6) across.set(1, 0, 0)
    across.setLength(size / 2)
    const up = along
      .clone()
      .cross(across)
      .setLength(size / 2)
    const corner = (end: Vector3, x: number, y: number) =>
      end.clone().addScaledVector(across, x).addScaledVector(up, y).toArray() as Point
    const ends = [a, b].map((end) => [
      corner(end, -1, -1),
      corner(end, 1, -1),
      corner(end, 1, 1),
      corner(end, -1, 1),
    ])
    const centre = a.clone().lerp(b, 0.5).toArray() as Point
    for (let k = 0; k < 4; k++) {
      const next = (k + 1) % 4
      this.face(coat, [ends[0][k], ends[0][next], ends[1][next], ends[1][k]], centre)
    }
    return this.face(coat, ends[0], centre).face(coat, ends[1], centre)
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.position, 3))
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normal, 3))
    geometry.setAttribute('tint', new Float32BufferAttribute(this.tint, 3))
    if (this.coat.some(Boolean)) {
      geometry.setAttribute('coat', new Float32BufferAttribute(this.coat, 2))
      geometry.setAttribute('wheel', new Float32BufferAttribute(this.wheel, 4))
    }
    return geometry
  }
}

/** Turns a point around the origin and moves it to its place in the world. */
export function place(
  { x, z, heading }: { x: number; z: number; heading: number },
  point: Point,
): Point {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)]
  return [x + sin * point[2] + cos * point[0], point[1], z + cos * point[2] - sin * point[0]]
}

const mean = ([from, to]: [number, number]) => (from + to) / 2

/** The eight corners of a ring: a rectangle with its corners taken off. */
function outline({ z, x: [x0, x1], y: [y0, y1], cut = 0 }: Ring): Point[] {
  return [
    [x0 + cut, y0, z],
    [x1 - cut, y0, z],
    [x1, y0 + cut, z],
    [x1, y1 - cut, z],
    [x1 - cut, y1, z],
    [x0 + cut, y1, z],
    [x0, y1 - cut, z],
    [x0, y0 + cut, z],
  ]
}
