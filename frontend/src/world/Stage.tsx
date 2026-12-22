import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react'
import { TEAMS } from '../utils/teams'
import type { World } from './World'

type Stage = {
  /** The 3D world, once it is ready. It stays null without WebGL, and every page works without it. */
  world: World | null
  loading: boolean
}

export const StageContext = createContext<Stage>({ world: null, loading: false })

export const useStage = () => useContext(StageContext)

/** Puts the 3D world behind all pages. It loads on its own, after the text is already there. */
export default function StageProvider({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [stage, setStage] = useState<Stage>({ world: null, loading: true })

  useEffect(() => {
    let left = false
    let world: World | null = null
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

    const load = async () => {
      const { World } = await import('./World')
      if (left) return
      world = await World.create(canvas.current!, calm, TEAMS)
      if (left) world.dispose()
      else setStage({ world, loading: false })
    }
    load().catch(() => setStage({ world: null, loading: false }))

    const resize = new ResizeObserver(() => world?.resize())
    resize.observe(canvas.current!)
    const lean = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      world?.lean((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1)
    }
    addEventListener('pointermove', lean, { passive: true })

    return () => {
      left = true
      resize.disconnect()
      removeEventListener('pointermove', lean)
      world?.dispose()
    }
  }, [])

  return (
    <StageContext value={stage}>
      <canvas
        ref={canvas}
        aria-hidden="true"
        className={`fixed inset-0 -z-10 h-lvh w-full transition-opacity duration-700 ${stage.world ? '' : 'opacity-0'}`}
      />
      {children}
    </StageContext>
  )
}
