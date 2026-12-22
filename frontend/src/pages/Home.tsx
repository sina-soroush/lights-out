import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import Credit from '../components/Credit'
import { text } from '../text'
import { TEAMS } from '../utils/teams'
import { useTitle } from '../utils/useTitle'
import { isWide } from '../utils/wide'
import { blend, type Insets, type Shot, SHOTS } from '../world/shots'
import { smoothstep } from '../world/spring'
import { useStage } from '../world/Stage'
import type { World } from '../world/World'

/** Where the camera is at each part of the page. */
const STOPS: Shot[] = [SHOTS.grid, SHOTS.boxes, SHOTS.lights, SHOTS.points, SHOTS.circuit]

/** The field finishes its first lap in a new order, so that something happens on the way. */
const FIRST_LAP = [2, 0, 5, 1, 3, 8, 4, 6, 10, 7, 13, 9, 11, 12, 17, 14, 16, 15, 19, 18, 21, 20]
/** The three cars that show how picking works: the first three after that lap. */
const PICKS = [0, 2, 5]

/** The text stands at the bottom, or at the bottom left. The camera keeps its subject out of there. */
function insets(part: HTMLElement): Insets {
  if (isWide()) return { top: 56, right: 0, bottom: innerHeight * 0.26, left: innerWidth * 0.26 }
  const text = part.firstElementChild as HTMLElement
  return {
    top: 64,
    right: 0,
    bottom: part.offsetTop + part.offsetHeight - text.offsetTop + 12,
    left: 0,
  }
}

export default function Home() {
  useTitle()
  const { world } = useStage()
  const page = useRef<HTMLDivElement>(null)
  const racing = useRef(false)
  const [stop, setStop] = useState(0)

  // The camera follows the scroll position from stop to stop.
  useEffect(() => {
    const update = () => {
      const parts = [...page.current!.children] as HTMLElement[]
      const i = Math.max(
        parts.findLastIndex((part) => part.offsetTop <= scrollY + 1),
        0,
      )
      const next = Math.min(i + 1, STOPS.length - 1)
      const way =
        next > i ? (scrollY - parts[i].offsetTop) / (parts[next].offsetTop - parts[i].offsetTop) : 0
      const nearest = way > 0.5 ? next : i
      setStop(nearest)
      const free = insets(parts[nearest])
      if (racing.current && i === 0 && way < 0.3) world?.follow(free)
      else world?.look(blend(STOPS[i], STOPS[next], smoothstep(0.1, 0.9, way)), free, 0.7)
    }
    update()
    addEventListener('scroll', update, { passive: true })
    addEventListener('resize', update)
    return () => {
      removeEventListener('scroll', update)
      removeEventListener('resize', update)
    }
  }, [world])

  // The start: five lights one by one, then a first lap. Only when you begin at the top.
  useEffect(() => {
    if (!world) return
    world.field(TEAMS.flatMap((team) => [team, team]))
    if (scrollY > innerHeight / 2) return
    let left = false
    const lights = [1, 2, 3, 4, 5].map((count) =>
      setTimeout(() => world.lights(count), 500 + count * 350),
    )
    const start = setTimeout(async () => {
      racing.current = true
      const done = world.race(FIRST_LAP, { podium: false })
      const first = page.current!.firstElementChild as HTMLElement
      setTimeout(() => !left && scrollY < innerHeight * 0.3 && world.follow(insets(first)), 1100)
      await done
      racing.current = false
      if (!left && scrollY < innerHeight * 0.3) world.look(SHOTS.grid, insets(first), 2)
    }, 2300)
    return () => {
      left = true
      racing.current = false
      lights.forEach(clearTimeout)
      clearTimeout(start)
    }
  }, [world])

  useStop(world, stop)

  const { home } = text
  return (
    <div ref={page} className="relative">
      <Part>
        <h1 className="max-w-[16ch] text-[clamp(2.4rem,5vw,4.75rem)] short:max-w-none short:text-3xl">
          {home.title}
        </h1>
        <p className="mt-5 max-w-[34rem] text-lg wide:text-xl short:mt-3 short:text-base">
          {home.intro}
        </p>
        <PlayLink />
      </Part>
      {[home.pick, home.lock, home.points].map(({ title, body }) => (
        <Part key={title}>
          <h2 className="max-w-[16ch] text-[clamp(2.1rem,4.6vw,4rem)] short:max-w-none short:text-3xl">
            {title}
          </h2>
          <p className="mt-5 max-w-[34rem] text-lg wide:text-xl short:mt-3 short:text-base">
            {body}
          </p>
        </Part>
      ))}
      <Part>
        <h2 className="max-w-[16ch] text-[clamp(2.1rem,4.6vw,4rem)] short:max-w-none short:text-3xl">
          {home.start.title}
        </h2>
        <p className="mt-5 max-w-[34rem] text-lg wide:text-xl short:mt-3 short:text-base">
          {home.start.body}
        </p>
        <PlayLink />
        <Credit className="mt-14" />
      </Part>
    </div>
  )
}

/** What the world shows at each stop. */
function useStop(world: World | null, stop: number) {
  const shown = useRef(0)
  useEffect(() => {
    if (!world || shown.current === stop) return
    shown.current = stop
    if (stop === 0) {
      world.picks([null, null, null])
      world.write([])
      world.lights(0)
    } else {
      world.picks(PICKS)
      world.lights([0, 4, 5, 0, 0][stop])
      if (stop === 1) world.write(['YOUR', 'THREE', 'PICKS'].map((word) => ({ text: word })))
      if (stop === 3) world.write(['+5', '+2', '0'].map((points) => ({ text: points })))
    }
  }, [world, stop])
}

function Part({ children }: { children: ReactNode }) {
  return (
    <section className="shade flex min-h-svh flex-col justify-end px-4 pt-24 pb-12 text-white wide:px-8 short:pb-5">
      {children}
    </section>
  )
}

function PlayLink() {
  return (
    <Link
      to="/demo"
      className="mt-8 inline-flex h-14 short:mt-4 items-center self-start bg-white px-7 font-paint text-lg text-ink transition-transform duration-150 ease-out active:scale-[0.97]"
    >
      {text.play}
    </Link>
  )
}
