import { configure } from '@testing-library/react'
import { vi } from 'vitest'
import type { Outcome, Race, RaceWithDrivers } from '../api/demo'

// On a busy computer, a page can need more than the usual second to change.
configure({ asyncUtilTimeout: 5000 })
vi.setConfig({ testTimeout: 20_000 })

/** A small season for the tests: two races, four drivers. */
export const RACES: Race[] = [
  ['Australian Grand Prix', 'Albert Park', '2026-03-08T04:00:00Z'],
  ['Chinese Grand Prix', 'Shanghai', '2026-03-15T07:00:00Z'],
].map(([name, circuit, race_start], i) => ({
  id: 11 + i,
  round: 1 + i,
  name,
  circuit,
  race_start,
  country: name,
}))

export const race = (id: number): RaceWithDrivers => ({
  ...RACES.find((one) => one.id === id)!,
  drivers: [
    { id: 1, code: 'NOR', family_name: 'Norris', team: 'McLaren', points: 25 },
    { id: 2, code: 'PIA', family_name: 'Piastri', team: 'McLaren', points: 18 },
    { id: 3, code: 'RUS', family_name: 'Russell', team: 'Mercedes', points: 15 },
    { id: 4, code: 'LEC', family_name: 'Leclerc', team: 'Ferrari', points: 0 },
  ].map((driver) => ({ ...driver, given_name: '', number: null })),
})

/** Russell wins, Norris is second, Leclerc third. Piastri does not finish. */
export const outcome: Outcome = {
  total: 7,
  places: [5, 0, 2],
  bonus: 0,
  results: [
    { driver: 3, position: 1, status: 'Finished' },
    { driver: 1, position: 2, status: 'Finished' },
    { driver: 4, position: 3, status: 'Finished' },
    { driver: 2, position: null, status: 'Retired' },
  ],
  rivals: [
    { strategy: 'championship', picks: [1, 2, 3], total: 4 },
    { strategy: 'last_podium', picks: [1, 3, 4], total: 9 },
  ],
}

/** Answers like the real API. A test can change `races`, or make requests fail with `down`. */
export function fakeApi() {
  const api = {
    races: RACES,
    down: false,
    played: [] as unknown[],
    async fetch(path: string, options: RequestInit = {}) {
      if (api.down) throw new TypeError('Failed to fetch')
      const [, id, play] = path.match(/^\/api\/v1\/demo\/races(?:\/(\w+))?(\/play)?$/) ?? []
      if (id && !api.races.some((one) => String(one.id) === id)) {
        return new Response('Not found', { status: 404 })
      }
      if (play) api.played.push(JSON.parse(String(options.body)))
      return Response.json(play ? outcome : id ? race(Number(id)) : api.races)
    },
  }
  return api
}
