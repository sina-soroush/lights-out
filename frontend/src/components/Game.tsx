import { useEffect, useReducer, useRef, useState } from 'react'
import { type Outcome, play, type Podium, type RaceWithDrivers } from '../api/demo'
import { music } from '../sound/music'
import { text } from '../text'
import { livery } from '../utils/teams'
import { SHOTS } from '../world/shots'
import { useStage } from '../world/Stage'
import Button from './Button'
import Credit from './Credit'
import DriverList from './DriverList'
import Places, { REVEAL } from './Places'
import Sheet, { covered } from './Sheet'

type Props = {
  race: RaceWithDrivers
  /** The race to offer afterwards, and whether it comes later in the season or earlier. */
  another: { label: string; go: () => void } | null
}

/**
 * The three places, and the one that the next driver goes to. Cars and drivers are the same number
 * everywhere in here: the place in `race.drivers`.
 */
type Choice = { picks: (number | null)[]; active: number }

function choose({ picks, active }: Choice, tap: { car: number } | { place: number }): Choice {
  if ('place' in tap) return { picks, active: tap.place }
  // A second tap on a driver gives the place back.
  const place = picks.indexOf(tap.car)
  if (place >= 0) return { picks: picks.with(place, null), active: place }
  // On to the next empty place. When all three are filled, the last one stays open to changes.
  const next = picks.with(active, tap.car)
  return { picks: next, active: next.includes(null) ? next.indexOf(null) : active }
}

/** One race: pick three drivers, lock them in, watch the lap, see the points. */
export default function Game({ race: { id, drivers }, another }: Props) {
  const { world, loading } = useStage()
  const [phase, setPhase] = useState<'pick' | 'race' | 'result'>('pick')
  const [{ picks, active }, tap] = useReducer(choose, { picks: [null, null, null], active: 0 })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [failed, setFailed] = useState(false)
  const [canSkip, setCanSkip] = useState(false)
  const [live, setLive] = useState<number[] | null>(null)
  const sheet = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const raced = useRef(false)

  const missing = picks.filter((car) => car === null).length
  const finish = outcome?.results.map(({ driver }) => drivers.findIndex((one) => one.id === driver))
  const championship = drivers.map((_, car) => car)
  const order = (phase === 'result' ? finish : phase === 'race' ? live : null) ?? championship

  // Every step has its own heading. Someone who scrolled down to a driver should still see it, and
  // the button that had the focus is gone.
  const showHeading = () => {
    sheet.current!.scrollTop = 0
    heading.current!.focus({ preventScroll: true })
  }

  const lock = async () => {
    music.unlock()
    setFailed(false)
    setCanSkip(false)
    setPhase('race')
    showHeading()
    try {
      setOutcome(await play(id, picks.map((car) => drivers[car!].id) as Podium))
    } catch {
      setPhase('pick')
      setFailed(true)
    }
  }

  const again = () => {
    raced.current = false
    setOutcome(null)
    setLive(null)
    setPhase('pick')
    showHeading()
  }

  // Whoever picks a driver is about to play, so the music can load now.
  useEffect(() => {
    if (missing < 3) void music.load()
  }, [missing])

  // Everyone on the grid, in the colours of this race.
  useEffect(() => {
    world?.field(drivers.map(({ team }) => livery(team)))
  }, [world, drivers])

  // The camera, for each phase and every size of the window.
  useEffect(() => {
    if (!world) return
    const racing = phase === 'race'
    const shot = { pick: SHOTS.boxes, race: SHOTS.start, result: SHOTS.finish }[phase]
    const aim = () => world.look(shot, covered(sheet.current!, racing), racing ? 0.9 : 1.3)
    const resize = () => (racing ? world.follow(covered(sheet.current!, true)) : aim())
    aim()
    if (racing) resize()
    addEventListener('resize', resize)
    return () => removeEventListener('resize', resize)
  }, [world, phase])

  // Your picks drive to their boxes, and each one switches on another light.
  useEffect(() => {
    if (!world || phase === 'result') return
    if (phase === 'race') {
      world.lights(5)
      return
    }
    world.picks(picks)
    world.write(picks.map((car) => (car === null ? null : { text: drivers[car].code })))
    world.lights(1 + picks.filter((car) => car !== null).length)
  }, [world, phase, picks, drivers])

  // The race starts when both the result and the 3D world are there.
  useEffect(() => {
    if (phase !== 'race' || !outcome || loading) return
    if (!world) {
      setPhase('result')
      return
    }
    let left = false
    const cars = outcome.results.map(({ driver }) => drivers.findIndex((one) => one.id === driver))
    const mine = picks.filter((car) => car !== null)
    world.race(cars, { mine, onStart: () => music.start() }).then(() => {
      if (left) return
      raced.current = true
      setPhase('result')
    })
    const skip = setTimeout(() => setCanSkip(true), 1500)
    const watch = setInterval(() => {
      const now = world.order()
      setLive((old) => (old && now.every((car, i) => car === old[i]) ? old : now))
    }, 200)
    return () => {
      left = true
      music.stop()
      clearTimeout(skip)
      clearInterval(watch)
    }
  }, [world, loading, phase, outcome, picks, drivers])

  // The real podium: names and points appear on the track one after the other.
  useEffect(() => {
    if (phase !== 'result' || !outcome) return
    showHeading()
    if (!world) return
    const podium = outcome.results
      .slice(0, 3)
      .map(({ driver }) => drivers.findIndex((one) => one.id === driver))
    // Whoever was faster than the 3D world still gets to see who stands in the boxes.
    if (!raced.current) world.picks(podium)
    const labels = podium.map((car) => {
      const points = outcome.places[picks.indexOf(car)]
      return { text: drivers[car].code, points: points ? `+${points}` : undefined }
    })
    world.write([])
    const timers = [1, 2, 3].map((count) =>
      setTimeout(() => world.write(labels.slice(0, count)), 300 + (count - 1) * REVEAL),
    )
    world.mark(podium.map((car, place) => picks[place] === car))
    world.applaud()
    return () => timers.forEach(clearTimeout)
  }, [world, phase, outcome, picks, drivers])

  const { demo } = text
  const copy = { pick: demo.pick, race: demo.racing, result: demo.result }[phase]
  const firstRace = drivers.every(({ points }) => points === 0)
  const rival = (name: Outcome['rivals'][number]['strategy']) =>
    outcome?.rivals.find(({ strategy }) => strategy === name)?.total ?? 0

  return (
    <Sheet
      ref={sheet}
      lowered={phase === 'race'}
      footer={
        <>
          {failed && (
            <p role="alert" className="mb-3">
              {demo.problem.picks}
            </p>
          )}
          {phase === 'pick' && (
            <Button className="w-full" disabled={missing > 0} onClick={lock}>
              {missing ? demo.pick.missing(missing) : demo.pick.lock}
            </Button>
          )}
          {phase === 'race' && (
            <Button className="w-full" disabled={!canSkip} onClick={() => world?.skip()}>
              {canSkip ? demo.racing.skip : demo.racing.wait}
            </Button>
          )}
          {phase === 'result' && (
            <div className="flex gap-2">
              <Button className="flex-1" quiet onClick={again}>
                {demo.result.again}
              </Button>
              {another && (
                <Button className="flex-1" onClick={another.go}>
                  {another.label}
                </Button>
              )}
            </div>
          )}
        </>
      }
    >
      <h1 ref={heading} tabIndex={-1} className="pt-5 text-[1.4rem] outline-none wide:pt-6">
        {typeof copy.title === 'string' ? copy.title : copy.title(outcome!.total)}
      </h1>
      <p className="mt-2 min-h-[2lh] text-[0.9375rem]/5 text-soft dark:text-pale">
        {phase === 'race'
          ? demo.racing.help
          : phase === 'pick'
            ? firstRace
              ? demo.pick.firstRace
              : demo.pick.help
            : firstRace
              ? demo.result.firstRace
              : demo.result.rivals(rival('championship'), rival('last_podium'))}
      </p>
      <Places
        drivers={drivers}
        picks={picks}
        active={active}
        onActivate={phase === 'pick' ? (place) => tap({ place }) : undefined}
        results={
          phase === 'result'
            ? picks.map((car, place) => ({
                points: outcome!.places[place],
                position: outcome!.results.find(({ driver }) => driver === drivers[car!].id)!
                  .position,
              }))
            : undefined
        }
      />
      <DriverList
        drivers={drivers}
        order={order}
        picks={picks}
        onPick={phase === 'pick' ? (car) => tap({ car }) : undefined}
        detail={(car, position) => {
          if (phase === 'pick') return demo.points(drivers[car].points)
          if (phase === 'race') return position + 1
          return outcome!.results[position].position ?? demo.result.out
        }}
      />
      <Credit className="mt-6 text-soft dark:text-pale" />
    </Sheet>
  )
}
