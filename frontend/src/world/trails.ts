import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Mesh } from 'three'
import type { Circuit, Spot } from './circuit'
import { LAYER, material, PAINTED } from './materials'
import { type Lap, lapSeconds, pose, sampleLap } from './race'

const CARS = 3
const STEPS = 420
/** Seconds until a line is gone. */
const FADE = 2.6

/** Yellow lines that your three cars paint on the track while they race. */
export class Trails {
  readonly mesh: Mesh
  /** Seconds since the start of the lap. Only the part behind the cars is visible. */
  private readonly now = { value: 0 }
  /** When the lap is over. */
  private end = 0
  private readonly geometry = new BufferGeometry()

  constructor(private readonly circuit: Circuit) {
    const vertices = CARS * (STEPS + 1) * 2
    const attribute = (size: number) =>
      new Float32BufferAttribute(new Float32Array(vertices * size), size).setUsage(DynamicDrawUsage)
    this.geometry.setAttribute('position', attribute(3))
    this.geometry.setAttribute('when', attribute(2))
    const index: number[] = []
    for (let car = 0; car < CARS; car++) {
      for (let i = 0; i < STEPS; i++) {
        const a = (car * (STEPS + 1) + i) * 2
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
      }
    }
    this.geometry.setIndex(index)
    this.mesh = new Mesh(
      this.geometry,
      material({
        vertex: /* glsl */ `
          attribute vec2 when;
          varying vec2 vWhen;
          void main() {
            vWhen = when;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        declare: 'uniform float now; varying vec2 vWhen;',
        fragment: /* glsl */ `
          float age = now - vWhen.x;
          if (age < 0.0) discard;
          colour = yellow;
          alpha = cover(-0.8, 0.8, vWhen.y, max(fwidth(vWhen.y), 0.001)) * (1.0 - smoothstep(0.5, ${FADE.toFixed(1)}, age));`,
        ...PAINTED,
        uniforms: { now: this.now },
      }),
    )
    this.mesh.renderOrder = LAYER.trail
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** Lays the lines for a whole lap. They stay hidden until the cars have been there. */
  follow(lap: Lap, cars: number[]): void {
    const { position, when } = this.geometry.attributes
    const spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
    const now = pose()
    this.now.value = 0
    this.end = lapSeconds(lap)
    this.mesh.visible = cars.length > 0
    for (let car = 0; car < CARS; car++) {
      for (let i = 0; i <= STEPS; i++) {
        const t = (i / STEPS) * lapSeconds(lap)
        if (car < cars.length) sampleLap(lap, t, cars[car], now)
        for (const edge of [0, 1]) {
          const vertex = (car * (STEPS + 1) + i) * 2 + edge
          const width = car < cars.length ? 0.34 : 0
          this.circuit.at(now.s - 1.8, now.side + (edge ? width : -width), spot)
          position.setXYZ(vertex, spot.x, 0, spot.z)
          when.setXY(vertex, t, edge ? 1 : -1)
        }
      }
    }
    position.needsUpdate = when.needsUpdate = true
  }

  /** The cars have arrived, maybe because someone skipped the lap. The lines are there at once too. */
  finish(): void {
    this.now.value = Math.max(this.now.value, this.end)
  }

  clear(): void {
    this.mesh.visible = false
  }

  /** Moves on by `dt` seconds. Returns false once the last line has faded away. */
  step(dt: number): boolean {
    if (!this.mesh.visible) return false
    this.now.value += dt
    return (this.mesh.visible = this.now.value < this.end + FADE)
  }
}
