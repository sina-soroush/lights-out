import type { Driver } from '../api/demo'
import { text } from '../text'
import { livery, teamName } from '../utils/teams'

type Props = {
  drivers: Driver[]
  /** The drivers from first to last, as numbers in `drivers`. */
  order: number[]
  picks: (number | null)[]
  /** What stands at the end of a row: the points, or the position in the race. */
  detail: (car: number, position: number) => string | number
  onPick?: (car: number) => void
}

/** The height of a row, and the space around it. */
const [ROW, GAP] = [42, 6]

/**
 * All drivers in two columns, like the starting grid. First you pick from it. During the race it
 * is the live order: the same rows move to their new places.
 */
export default function DriverList({ drivers, order, picks, detail, onPick }: Props) {
  const rows = Math.ceil(drivers.length / 2)
  return (
    <ol className="relative mt-1" style={{ height: rows * (ROW + GAP) - GAP }}>
      {drivers.map((driver, car) => {
        const position = order.indexOf(car)
        const place = picks.indexOf(car)
        const [main, second] = livery(driver.team)
        const x = position % 2 ? `calc(100% + ${GAP}px)` : '0px'
        const y = Math.floor(position / 2) * (ROW + GAP)
        return (
          <li
            key={driver.id}
            className="absolute top-0 left-0 transition-transform duration-400 ease-in-out motion-reduce:transition-none"
            style={{
              width: `calc(50% - ${GAP / 2}px)`,
              height: ROW,
              transform: `translate(${x}, ${y}px)`,
            }}
          >
            <button
              type="button"
              disabled={!onPick}
              aria-pressed={onPick && place >= 0}
              onClick={() => onPick?.(car)}
              className={`flex size-full items-center gap-2 pr-2.5 text-left transition-transform duration-150 ease-out enabled:active:scale-[0.98] ${
                place >= 0
                  ? 'bg-yours text-ink'
                  : 'bg-mist dark:bg-deep [@media(hover:hover)]:enabled:hover:bg-[#d5deff] [@media(hover:hover)]:dark:enabled:hover:bg-[#25327e]'
              }`}
            >
              <span
                className="h-full w-1.5 shrink-0"
                style={{ background: `linear-gradient(${main} 62%, ${second} 62%)` }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.9375rem]/[1.15rem] font-semibold">
                  {driver.family_name}
                </span>
                <span
                  className={`block truncate text-xs/4 ${place >= 0 ? '' : 'text-soft dark:text-pale'}`}
                >
                  {teamName(driver.team)}
                </span>
              </span>
              <span
                className={`shrink-0 tabular-nums ${onPick && place < 0 ? 'text-[0.8125rem] text-soft dark:text-pale' : 'font-paint'}`}
              >
                {onPick && place >= 0 ? text.places[place] : detail(car, position)}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
