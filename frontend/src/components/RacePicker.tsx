import type { Ref } from 'react'
import type { Race } from '../api/demo'
import { text } from '../text'

type Props = {
  races: Race[]
  id: number
  onChange: (id: number) => void
  ref?: Ref<HTMLSelectElement>
}

const longDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' })

/** The name of the race over the 3D world, like the caption of a broadcast. It is also the menu. */
export default function RacePicker({ races, id, onChange, ref }: Props) {
  const race = races.find((one) => one.id === id)
  return (
    <div className="fixed top-15 left-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-col items-start sm:top-3 sm:max-w-[calc(100%-17rem)] wide:top-auto wide:bottom-8 wide:left-8 wide:max-w-[calc(100%-min(28.5rem,54vw)-4rem)] short:wide:bottom-3 short:wide:left-3 short:wide:max-w-[calc(46%-1.5rem)]">
      <label className="relative max-w-full bg-white text-ink">
        <span className="sr-only">{text.demo.race}</span>
        <select
          ref={ref}
          value={race ? id : ''}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-12 sm:h-10 max-w-full cursor-pointer appearance-none truncate bg-transparent pr-11 pl-4 font-paint text-base wide:h-14 wide:text-xl"
        >
          {!race && <option value="">{text.demo.choose}</option>}
          {races.map(({ id, round, name }) => (
            <option key={id} value={id}>
              {text.demo.raceOption(round, name)}
            </option>
          ))}
        </select>
        <svg
          viewBox="0 0 12 8"
          className="pointer-events-none absolute top-1/2 right-4 w-3 -translate-y-1/2"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          aria-hidden="true"
        >
          <path d="m1 1 5 5 5-5" />
        </svg>
      </label>
      {race && (
        <p className="bg-ink px-4 py-1.5 text-sm text-white">
          {text.demo.details(race.circuit, longDate.format(new Date(race.race_start)))}
        </p>
      )}
    </div>
  )
}
