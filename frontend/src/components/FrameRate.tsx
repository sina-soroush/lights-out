import { useEffect, useRef } from 'react'
import { useStage } from '../world/Stage'

/** How smooth the 3D world is. It stands still when nothing moves, because nothing is drawn then. */
export default function FrameRate() {
  const { world } = useStage()
  const output = useRef<HTMLOutputElement>(null)

  useEffect(() => {
    if (!world) return
    let frames: number[] = []
    world.onFrame = (ms) => {
      frames.push(ms)
      if (frames.length < 60) return
      const seconds = frames.reduce((sum, one) => sum + one, 0) / 1000
      const slowest = Math.max(...frames)
      output.current!.textContent = `${(60 / seconds).toFixed(0)} fps, slowest ${slowest.toFixed(0)} ms`
      frames = []
    }
    return () => {
      world.onFrame = null
    }
  }, [world])

  return (
    <output
      ref={output}
      aria-live="off"
      className="fixed top-3 right-15 z-30 bg-ink px-3 py-2.5 text-xs text-white tabular-nums empty:hidden wide:right-auto wide:left-1/3"
    />
  )
}
