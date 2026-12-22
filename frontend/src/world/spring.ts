const AT_REST = 0.0005
/** With this rate a spring gets 99% of the way in one second. */
const RATE = 6.64

/**
 * Moves a number to its target without overshooting.
 *
 * It uses the exact formula of a damped spring instead of small steps, so the motion is the same at
 * 60, 120 or 144 frames a second. A new target midway keeps the current speed, so nothing jumps.
 */
export class Spring {
  value: number
  target: number
  velocity = 0
  /** How long it takes to get 99% of the way. */
  seconds: number

  /** How far a spring runs behind a target that keeps moving, in seconds. */
  static lag(seconds: number): number {
    return (2 * seconds) / RATE
  }

  constructor(value: number, seconds: number) {
    this.value = this.target = value
    this.seconds = seconds
  }

  jump(value: number) {
    this.value = this.target = value
    this.velocity = 0
  }

  /** Moves on by `dt` seconds. Returns false once it has arrived. */
  step(dt: number): boolean {
    const gap = this.value - this.target
    if (Math.abs(gap) < AT_REST && Math.abs(this.velocity) < AT_REST) {
      this.jump(this.target)
      return false
    }
    const rate = RATE / this.seconds
    const drift = this.velocity + rate * gap
    const decay = Math.exp(-rate * dt)
    this.value = this.target + (gap + drift * dt) * decay
    this.velocity = (this.velocity - rate * drift * dt) * decay
    return true
  }
}

export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Goes smoothly from 0 to 1 while x goes from `from` to `to`. */
export function smoothstep(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}
