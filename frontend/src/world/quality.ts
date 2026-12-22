import type { WebGLRenderer } from 'three'

/** Drawing may take this many milliseconds. The browser needs the rest of the 16.7 for itself. */
const BUDGET = 11
/** With fewer pixels than this per pixel of the page, the picture looks broken. */
const COARSEST = 0.6

/**
 * Finds out how many pixels a device can draw in time, and makes the picture only as sharp as that.
 * A laptop with a very fine screen and a weak graphics chip needs it to keep its 60 frames a second.
 */
export class Quality {
  private readonly renderer: WebGLRenderer
  private readonly draw: () => void
  private pixels = Infinity
  private late = 0

  constructor(renderer: WebGLRenderer, draw: () => void) {
    this.renderer = renderer
    this.draw = draw
  }

  /** Canvas pixels per pixel of the page, for a canvas of this size. */
  ratio(width: number, height: number): number {
    const sharpest = Math.min(devicePixelRatio, 2)
    const affordable = Math.sqrt(this.pixels / (width * height))
    // A little less than sharp looks bad and saves almost nothing.
    if (affordable > sharpest * 0.9) return sharpest
    return Math.max(affordable, Math.min(COARSEST, sharpest))
  }

  /** Draws a few frames and returns the best time, in milliseconds. */
  measure(): number {
    const gl = this.renderer.getContext()
    const pixel = new Uint8Array(4)
    // The best of five, because a graphics card that was resting is slow at first.
    let best = Infinity
    for (let i = 0; i < 5; i++) {
      const start = performance.now()
      this.draw()
      // Reading something back is the only way to wait until the drawing is really done.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      best = Math.min(best, performance.now() - start)
    }
    this.pixels = (gl.drawingBufferWidth * gl.drawingBufferHeight * BUDGET) / Math.max(best, 0.1)
    this.late = 0
    return best
  }

  /**
   * Takes the time between two frames. Returns true once they have been late for a second or two:
   * the device may have become hot, or busy with something else. Then it is time to measure again.
   */
  isLate(ms: number): boolean {
    this.late = Math.max(this.late + (ms > 22 ? 2 : -1), 0)
    return this.late > 60
  }
}
