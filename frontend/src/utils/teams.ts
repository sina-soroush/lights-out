import type { Livery } from '../world/cars'

/** Our own colours for each team, not their official ones. */
const LIVERIES: Record<string, Livery> = {
  McLaren: ['#ff7a00', '#1b1d24'],
  Mercedes: ['#11c5b0', '#1b2030'],
  'Red Bull': ['#15225e', '#ffc61a'],
  Ferrari: ['#e3122b', '#ffffff'],
  Williams: ['#1a6bff', '#ffffff'],
  RB: ['#f4f6ff', '#2b4bff'],
  'Aston Martin': ['#0a7a5a', '#cfe84b'],
  Haas: ['#e9ecef', '#e3122b'],
  Audi: ['#a9b0b6', '#d9142e'],
  Alpine: ['#ff6fc1', '#1560e8'],
  Cadillac: ['#15161a', '#e8c872'],
}

export const TEAMS = Object.values(LIVERIES)

/** "Haas F1 Team" is called "Haas" everywhere on the website. */
export const teamName = (team: string) => team.replace(/ F1 Team$/, '')

/** A team that we don't know yet is grey. */
export const livery = (team: string): Livery => LIVERIES[teamName(team)] ?? ['#8d95ad', '#ffffff']
