import type { WebGLRenderer } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Quality } from './quality'

afterEach(() => vi.unstubAllGlobals())

/** A device that needs `cost` milliseconds for a frame of the given size. */
function device(cost: number, [width, height]: [number, number], screen = 2) {
  let now = 0
  vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('devicePixelRatio', screen)
  const gl = { drawingBufferWidth: width, drawingBufferHeight: height, readPixels: () => {} }
  const renderer = { getContext: () => gl } as unknown as WebGLRenderer
  return new Quality(renderer, () => (now += cost))
}

describe('Quality', () => {
  it('is as sharp as the screen when drawing is quick', () => {
    const quality = device(4, [2880, 1800])
    quality.measure()

    expect(quality.ratio(1440, 900)).toBe(2)
  })

  it('draws only as many pixels as fit into the time', () => {
    const quality = device(33, [2880, 1800])
    quality.measure()

    // 11 of 33 milliseconds, so a third of the pixels.
    const ratio = quality.ratio(1440, 900)
    expect(1440 * ratio * (900 * ratio)).toBeCloseTo((2880 * 1800) / 3)
  })

  it('knows what that means for a window of another size', () => {
    const quality = device(33, [2880, 1800])
    quality.measure()

    expect(quality.ratio(720, 450)).toBe(2)
  })

  it('never gets coarser than a picture you can still read', () => {
    const quality = device(400, [1440, 900], 1)
    quality.measure()

    expect(quality.ratio(1440, 900)).toBe(0.6)
  })

  it('asks for a new measurement when frames stay late, but not after a single one', () => {
    const quality = device(10, [1440, 900])
    const frames = (ms: number, count: number) =>
      Array.from({ length: count }, () => quality.isLate(ms)).some(Boolean)

    expect(frames(16.7, 600)).toBe(false)
    expect(frames(120, 1)).toBe(false)
    expect(frames(16.7, 60)).toBe(false)
    expect(frames(33.3, 40)).toBe(true)
  })
})
