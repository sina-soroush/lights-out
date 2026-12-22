import { useState } from 'react'
import { music } from '../sound/music'
import { text } from '../text'

/** Switches the music of the race on and off, also in the middle of a race. */
export default function MusicButton() {
  const [on, setOn] = useState(music.on)
  if (!music.available) return null

  const toggle = () => {
    music.turn(!on)
    setOn(!on)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={on ? text.musicOff : text.musicOn}
      className="grid size-10 place-items-center bg-ink transition-transform duration-150 ease-out active:scale-95"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
        <path d="M2.5 8.5v7h4l5.5 5v-17l-5.5 5h-4Z" />
        {on ? (
          <path d="M14 8v8a4.2 4.2 0 0 0 0-8Zm0-4.5v2.2a6.6 6.6 0 0 1 0 12.6v2.2a8.8 8.8 0 0 0 0-17Z" />
        ) : (
          <path d="m21.5 10-1.5-1.5-2 2-2-2-1.5 1.5 2 2-2 2 1.5 1.5 2-2 2 2 1.5-1.5-2-2 2-2Z" />
        )}
      </svg>
    </button>
  )
}
