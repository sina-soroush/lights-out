import { PerspectiveCamera, Vector3 } from 'three'
import type { Insets, Shot } from './shots'
import { clamp, Spring } from './spring'

/**
 * Moves the camera. Everything is a spring, so a new shot can start at any moment, also in the
 * middle of a move. The distance is worked out from what must fit, so a shot works on every screen.
 */
export class CameraRig {
  readonly camera = new PerspectiveCamera(30, 1, 1, 2600)
  private readonly shot = Array.from({ length: 8 }, () => new Spring(0, 1.1))
  private readonly insets = Array.from({ length: 4 }, () => new Spring(0, 0.7))
  private readonly pointer = [new Spring(0, 0.9), new Spring(0, 0.9)]
  private width = 1
  private height = 1
  private placed = false
  private readonly look = new Vector3()
  private readonly from = new Vector3()
  private readonly side = new Vector3()

  resize(width: number, height: number): void {
    this.width = width
    this.height = height
    this.camera.aspect = width / height
  }

  /** Goes to a shot. `seconds` is how long that takes; 0 cuts to it. */
  aim({ look, from, width, height }: Shot, seconds: number): void {
    this.from.set(...from).normalize()
    const values = [...look, this.from.x, this.from.y, this.from.z, width, height]
    this.shot.forEach((spring, i) => {
      if (seconds === 0 || !this.placed) spring.jump(values[i])
      spring.target = values[i]
      if (seconds) spring.seconds = seconds
    })
    this.placed = true
  }

  frame({ top, right, bottom, left }: Insets, cut: boolean): void {
    ;[top, right, bottom, left].forEach((value, i) => {
      if (cut) this.insets[i].jump(value)
      this.insets[i].target = value
    })
  }

  /** The pointer, from -1 to 1 in both directions. The camera leans a little towards it. */
  lean(x: number, y: number): void {
    this.pointer[0].target = x
    this.pointer[1].target = y
  }

  /** Returns whether the camera is still moving. */
  step(dt: number): boolean {
    let moving = false
    for (const spring of this.shot) moving = spring.step(dt) || moving
    for (const spring of this.insets) moving = spring.step(dt) || moving
    for (const spring of this.pointer) moving = spring.step(dt) || moving

    const { camera, shot, width, height } = this
    const [top, right, bottom, left] = this.insets.map((spring) => spring.value)
    this.look.set(shot[0].value, shot[1].value, shot[2].value)
    this.from.set(shot[3].value, shot[4].value, shot[5].value).normalize()

    // Far enough away for the shot to fit into the part of the screen that is free.
    const tangent = Math.tan((camera.fov * Math.PI) / 360)
    const free = [
      clamp(width - left - right, 120, width),
      clamp(height - top - bottom, 120, height),
    ]
    const tall = shot[7].value / ((2 * tangent * free[1]) / height)
    const wide = shot[6].value / ((2 * tangent * camera.aspect * free[0]) / width)
    const distance = Math.max(tall, wide)

    this.side.set(0, 1, 0).cross(this.from).normalize()
    camera.position.copy(this.look).addScaledVector(this.from, distance)
    camera.position.addScaledVector(this.side, this.pointer[0].value * distance * 0.035)
    camera.position.y = Math.max(camera.position.y - this.pointer[1].value * distance * 0.02, 0.8)
    camera.lookAt(this.look)
    camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height)
    return moving
  }
}
