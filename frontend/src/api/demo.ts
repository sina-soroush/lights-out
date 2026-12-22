import { request } from './client'

export type Race = {
  id: number
  round: number
  name: string
  country: string
  circuit: string
  race_start: string
}

export type Driver = {
  id: number
  code: string
  given_name: string
  family_name: string
  number: number | null
  team: string
  points: number
}

export type RaceWithDrivers = Race & { drivers: Driver[] }

export type Podium = [first: number, second: number, third: number]

export type Outcome = {
  total: number
  places: [number, number, number]
  bonus: number
  results: { driver: number; position: number | null; status: string }[]
  rivals: { strategy: 'championship' | 'last_podium'; picks: number[]; total: number }[]
}

export const getRaces = (signal?: AbortSignal) => request<Race[]>('/demo/races', { signal })

export const getRace = (id: number | string, signal?: AbortSignal) =>
  request<RaceWithDrivers>(`/demo/races/${encodeURIComponent(id)}`, { signal })

export const play = (id: number, [p1, p2, p3]: Podium) =>
  request<Outcome>(`/demo/races/${id}/play`, {
    method: 'POST',
    body: JSON.stringify({ p1, p2, p3 }),
  })
