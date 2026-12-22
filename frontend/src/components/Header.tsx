import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { text } from '../text'
import { useStage } from '../world/Stage'
import MusicButton from './MusicButton'

/** The name and the switches, at the top right of the 3D world. The race menu has the left. */
export default function Header() {
  const { world } = useStage()
  const inDemo = useLocation().pathname.startsWith('/demo')
  // `index.html` has already decided: the visitor's last choice, or else what their device prefers.
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    world?.night(dark)
  }, [dark, world])

  const toggle = () => {
    setDark(!dark)
    try {
      localStorage.setItem('theme', dark ? 'light' : 'dark')
    } catch {
      // The browser doesn't allow saving. The switch still works until the page is closed.
    }
  }

  return (
    <header
      className={`fixed top-0 right-0 z-20 flex gap-2 p-3 text-white wide:px-8 wide:py-4 short:p-3 ${inDemo ? 'wide:right-[min(28.5rem,54vw)]' : ''}`}
    >
      <Link
        to="/"
        aria-label={text.toHome}
        className="flex h-10 items-center bg-ink px-3.5 font-paint text-lg"
      >
        {text.name}
      </Link>
      {inDemo && <MusicButton />}
      <button
        type="button"
        onClick={toggle}
        aria-label={dark ? text.toDay : text.toNight}
        className="grid size-10 place-items-center bg-ink transition-transform duration-150 ease-out active:scale-95"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
          {dark ? (
            <path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm-1-6h2v4h-2V1Zm0 18h2v4h-2v-4ZM1 11h4v2H1v-2Zm18 0h4v2h-4v-2ZM3.5 5 5 3.5l2.8 2.8-1.4 1.4L3.5 5Zm12.7 12.7 1.4-1.4 2.9 2.7-1.5 1.5-2.8-2.8ZM3.5 19l2.9-2.7 1.4 1.4L5 20.5 3.5 19ZM16.2 6.3 19 3.5 20.5 5l-2.9 2.7-1.4-1.4Z" />
          ) : (
            <path d="M20.7 14.5A9 9 0 0 1 9.5 3.3a9 9 0 1 0 11.2 11.2Z" />
          )}
        </svg>
      </button>
    </header>
  )
}
