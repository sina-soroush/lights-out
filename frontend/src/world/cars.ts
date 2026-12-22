import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
} from 'three'
import { carShape, WHEEL_RADIUS } from './carShape'
import type { Circuit, Spot } from './circuit'
import { LAYER, solid } from './materials'
import type { Pose } from './race'

export type Livery = [main: string, second: string]

/** The whole field in two draw calls: one for the cars and one for their shadows. */
export class Cars {
  readonly meshes: Mesh[]
  private readonly place: InstancedBufferAttribute
  private readonly motion: InstancedBufferAttribute
  private readonly main: InstancedBufferAttribute
  private readonly second: InstancedBufferAttribute
  private readonly geometry: InstancedBufferGeometry
  private readonly spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }

  constructor(
    private readonly circuit: Circuit,
    size: number,
  ) {
    const shape = carShape()
    const geometry = new InstancedBufferGeometry()
    for (const [name, attribute] of Object.entries(shape.attributes))
      geometry.setAttribute(name, attribute)
    geometry.instanceCount = size
    this.geometry = geometry
    this.place = new InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(
      DynamicDrawUsage,
    )
    this.motion = new InstancedBufferAttribute(new Float32Array(size * 4), 4).setUsage(
      DynamicDrawUsage,
    )
    this.main = new InstancedBufferAttribute(new Float32Array(size * 3), 3)
    this.second = new InstancedBufferAttribute(new Float32Array(size * 3), 3)
    geometry.setAttribute('place', this.place)
    geometry.setAttribute('motion', this.motion)
    geometry.setAttribute('main1', this.main)
    geometry.setAttribute('main2', this.second)

    const { body, shadow } = solid('CAR')
    this.meshes = [new Mesh(geometry, body), new Mesh(geometry, shadow)]
    this.meshes[0].renderOrder = LAYER.solid
    this.meshes[1].renderOrder = LAYER.shadow
    for (const mesh of this.meshes) mesh.frustumCulled = false
  }

  /** How many cars are drawn. */
  set count(count: number) {
    this.geometry.instanceCount = count
  }

  paint(car: number, [main, second]: Livery): void {
    this.main.set(new Color(main).toArray(), car * 3)
    this.second.set(new Color(second).toArray(), car * 3)
    this.main.needsUpdate = this.second.needsUpdate = true
  }

  put(car: number, pose: Pose): void {
    const { x, z, heading } = this.circuit.at(pose.s, pose.side, this.spot)
    this.place.setXYZW(car, x, pose.lift, z, heading + pose.yaw)
    this.motion.setXYZW(
      car,
      pose.pitch,
      pose.roll,
      pose.steer,
      (pose.s / WHEEL_RADIUS) % (2 * Math.PI),
    )
    this.place.needsUpdate = this.motion.needsUpdate = true
  }
}
