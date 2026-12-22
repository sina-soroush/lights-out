import { describe, expect, it } from 'vitest'
import { Spring } from './spring'

/** Runs a spring for `seconds` at a frame rate and returns every value it had. */
function run(spring: Spring, seconds: number, fps: number): number[] {
  return Array.from({ length: Math.round(seconds * fps) }, () => {
    spring.step(1 / fps)
    return spring.value
  })
}

describe('Spring', () => {
  it('moves the same at every frame rate', () => {
    const ends = [30, 60, 144].map((fps) => {
      const spring = new Spring(0, 1)
      spring.target = 10
      return run(spring, 0.5, fps).at(-1)!
    })

    expect(ends[0]).toBeCloseTo(ends[1], 5)
    expect(ends[2]).toBeCloseTo(ends[1], 5)
  })

  it('gets there on time and never overshoots', () => {
    const spring = new Spring(0, 1)
    spring.target = 10
    const values = run(spring, 1, 60)

    expect(values.at(-1)).toBeGreaterThan(9.8)
    expect(Math.max(...values)).toBeLessThanOrEqual(10)
  })

  it('does not jump when the target changes midway', () => {
    const spring = new Spring(0, 1)
    spring.target = 10
    const before = run(spring, 0.2, 60)
    spring.target = -10
    const after = run(spring, 0.2, 60)

    const lastStep = before.at(-1)! - before.at(-2)!
    const nextStep = after[0] - before.at(-1)!
    expect(Math.abs(nextStep - lastStep)).toBeLessThan(0.35)
  })

  it('comes to rest, so the page can stop drawing', () => {
    const spring = new Spring(0, 0.5)
    spring.target = 1
    run(spring, 3, 60)

    expect(spring.step(1 / 60)).toBe(false)
    expect(spring.value).toBe(1)
  })

  it('runs behind a moving target by the lag it promises', () => {
    const spring = new Spring(0, 0.8)
    const speed = 120
    for (let i = 1; i <= 240; i++) {
      spring.target = (i * speed) / 60
      spring.step(1 / 60)
    }

    // Up to one frame less, because the target only moves once a frame.
    const lag = (spring.target - spring.value) / speed
    expect(lag).toBeLessThanOrEqual(Spring.lag(0.8))
    expect(lag).toBeGreaterThan(Spring.lag(0.8) - 1 / 60)
  })
})
