import type { Driver } from '../api/demo'
import { text } from '../text'
import { teamName } from '../utils/teams'

/** The time between one place and the next when the points appear, in milliseconds. */
export const REVEAL = 400

type Props = {
  drivers: Driver[]
  picks: (number | null)[]
  /** The place that the next tap on a driver fills, while there is something to choose. */
  active?: number
  onActivate?: (place: number) => void
  /** The points of each pick, and where that driver really finished. */
  results?: { points: number; position: number | null }[]
}

/** Your three picks, side by side like the boxes on the track. */
export default function Places({ drivers, picks, active, onActivate, results }: Props) {
  return (
    <div
      role="group"
      aria-label={text.demo.podium}
      className="sticky top-0 z-10 -mx-1 grid grid-cols-3 gap-2 bg-white px-1 py-2 dark:bg-ink"
    >
      {picks.map((car, place) => {
        const driver = car === null ? null : drivers[car]
        const result = results?.[place]
        const yours = result ? result.points > 0 : driver
        return (
          <button
            key={place}
            type="button"
            disabled={!onActivate}
            aria-pressed={onActivate && active === place}
            onClick={() => onActivate?.(place)}
            className={`flex h-20 min-w-0 flex-col items-start justify-between p-2 text-left transition-transform duration-150 ease-out enabled:active:scale-[0.97] ${
              yours ? 'bg-yours text-ink' : 'bg-mist dark:bg-deep'
            } ${onActivate && active === place ? 'outline-3 -outline-offset-3 outline-ink dark:outline-white' : ''}`}
          >
            <span className="flex w-full items-baseline justify-between font-paint text-lg/none">
              {text.places[place]}
              {result && (
                <span
                  className="text-xl/none transition duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none"
                  style={{ transitionDelay: `${place * REVEAL}ms` }}
                >
                  {result.points > 0 ? `+${result.points}` : 0}
                </span>
              )}
            </span>
            <span className="w-full">
              <span className="block truncate font-semibold">
                {driver?.family_name ?? text.demo.empty}
              </span>
              <span className="block truncate text-[0.8125rem]/4">
                {result
                  ? text.demo.result.finished(result.position)
                  : driver?.team && teamName(driver.team)}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
