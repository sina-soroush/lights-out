import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { getRace, getRaces } from '../api/demo'
import Button from '../components/Button'
import Game from '../components/Game'
import RacePicker from '../components/RacePicker'
import Sheet, { covered } from '../components/Sheet'
import { text } from '../text'
import { useData } from '../utils/useData'
import { useTitle } from '../utils/useTitle'
import { SHOTS } from '../world/shots'
import { useStage } from '../world/Stage'

/** Every race of the season, with its real result. Without an id in the address: the last one. */
export default function Demo() {
  const { raceId } = useParams()
  const navigate = useNavigate()
  const races = useData(getRaces, 'races')
  const id = raceId ?? races.data?.at(-1)?.id ?? null
  const race = useData((signal) => getRace(id!, signal), id)
  const picker = useRef<HTMLSelectElement>(null)
  const go = (race: number) => navigate(`/demo/${race}`)
  // The button that was pressed is gone with the old race. The menu stays, and it says the new one.
  const goOn = (race: number) => {
    go(race)
    picker.current?.focus()
  }
  const { demo } = text
  useTitle(race.data?.name ?? demo.title)

  const at = races.data?.findIndex((one) => one.id === race.data?.id) ?? -1
  const [next, previous] = [races.data?.[at + 1], races.data?.[at - 1]]
  const another = next
    ? { label: demo.result.next, go: () => goOn(next.id) }
    : previous
      ? { label: demo.result.previous, go: () => goOn(previous.id) }
      : null

  return (
    <>
      {races.data && races.data.length > 0 && (
        <RacePicker ref={picker} races={races.data} id={Number(id)} onChange={go} />
      )}
      {race.data && races.data ? (
        <Game key={race.data.id} race={race.data} another={another} />
      ) : races.data?.length === 0 ? (
        <Notice problem={demo.problem.noRaces} />
      ) : race.error instanceof ApiError && race.error.status === 404 ? (
        <Notice
          problem={demo.problem.notFound}
          action={demo.problem.lastRace}
          onAction={() => navigate('/demo')}
        />
      ) : races.error || race.error ? (
        <Notice
          problem={demo.problem.races}
          action={text.retry}
          onAction={() => {
            if (races.error) races.retry()
            if (race.error) race.retry()
          }}
        />
      ) : (
        <Notice />
      )}
    </>
  )
}

/** What went wrong, instead of a race. Without a problem: the race is still loading. */
function Notice({
  problem,
  action,
  onAction,
}: {
  problem?: { title: string; body: string }
  action?: string
  onAction?: () => void
}) {
  const { world } = useStage()
  const sheet = useRef<HTMLElement>(null)
  useEffect(() => world?.look(SHOTS.boxes, covered(sheet.current!)), [world])

  return (
    <Sheet ref={sheet}>
      {problem ? (
        <div role="alert">
          <h1 className="pt-5 text-[1.4rem] wide:pt-6 wide:pr-12">{problem.title}</h1>
          <p className="mt-2 text-[0.9375rem]/5 text-soft dark:text-pale">{problem.body}</p>
          {action && (
            <Button className="mt-5" onClick={onAction}>
              {action}
            </Button>
          )}
        </div>
      ) : (
        // Only shows up when loading takes a moment.
        <div aria-busy="true" className="animate-[appear_0.2s_0.25s_both] pt-5 wide:pt-2">
          <div className="h-7 w-3/4 bg-mist dark:bg-deep" />
          <div className="mt-14 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 bg-mist dark:bg-deep" />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {Array.from({ length: 22 }, (_, i) => (
              <div key={i} className="h-11 bg-mist dark:bg-deep" />
            ))}
          </div>
        </div>
      )}
    </Sheet>
  )
}
