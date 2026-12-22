// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { music } from '../sound/music'
import { fakeApi } from '../test/season'
import { StageContext } from '../world/Stage'
import type { World } from '../world/World'
import Demo from './Demo'

let api: ReturnType<typeof fakeApi>
const user = userEvent.setup()

beforeEach(() => {
  api = fakeApi()
  vi.stubGlobal('fetch', api.fetch)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Stands in for the 3D world, and lets the test decide when the lap is over. */
function fakeWorld() {
  const lap = { finish: () => {} }
  const world = {
    look: vi.fn(),
    follow: vi.fn(),
    field: vi.fn(),
    picks: vi.fn(),
    lights: vi.fn(),
    write: vi.fn(),
    mark: vi.fn(),
    applaud: vi.fn(),
    skip: vi.fn(() => lap.finish()),
    order: vi.fn(() => [0, 1, 2, 3]),
    race: vi.fn(
      (_finish: number[], _options: { mine: number[]; onStart: () => void }) =>
        new Promise<void>((done) => (lap.finish = done)),
    ),
  }
  return { ...world, lap }
}

function open(address: string, world: ReturnType<typeof fakeWorld> | null = fakeWorld()) {
  render(
    <StageContext value={{ world: world as unknown as World | null, loading: false }}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="/demo/:raceId?" element={<Demo />} />
        </Routes>
      </MemoryRouter>
    </StageContext>,
  )
  return world!
}

const heading = (name: string) => screen.findByRole('heading', { name })
const driver = (name: string) =>
  within(screen.getByRole('list')).getByRole('button', { name: new RegExp(name) })
const places = () =>
  within(screen.getByRole('group', { name: 'Your podium' }))
    .getAllByRole('button')
    .map((place) => place.textContent)

async function pick(...names: string[]) {
  await heading('Who made the podium?')
  for (const name of names) await user.click(driver(name))
}
const lock = () => user.click(screen.getByRole('button', { name: 'Lock it in' }))

describe('Demo', () => {
  it('opens the last race, and any race from the menu', async () => {
    open('/demo')
    await heading('Who made the podium?')
    expect(screen.getByText('Shanghai, 15 March 2026')).toBeTruthy()

    await user.selectOptions(screen.getByLabelText('Race'), '1. Australian Grand Prix')

    expect(await screen.findByText('Albert Park, 8 March 2026')).toBeTruthy()
    await waitFor(() => expect(document.title).toBe('Australian Grand Prix | Lights Out'))
  })

  it('fills the places one by one, and a second tap gives a place back', async () => {
    const world = open('/demo/12')
    await pick('Norris', 'Leclerc')
    expect(screen.getByRole('button', { name: 'Pick one more driver' })).toHaveProperty(
      'disabled',
      true,
    )
    expect(world.picks).toHaveBeenLastCalledWith([0, 3, null])

    await user.click(driver('Norris'))
    await user.click(driver('Russell'))

    expect(places()).toEqual(['1stRussellMercedes', '2ndLeclercFerrari', '3rdEmpty'])
    expect(world.picks).toHaveBeenLastCalledWith([2, 3, null])
  })

  it('changes a single place after tapping on it', async () => {
    open('/demo/12')
    await pick('Norris', 'Piastri', 'Russell')

    await user.click(screen.getByRole('button', { name: /^2nd/ }))
    await user.click(driver('Leclerc'))

    expect(places()).toEqual(['1stNorrisMcLaren', '2ndLeclercFerrari', '3rdRussellMercedes'])
  })

  it('locks the picks, shows the lap and only then the points', async () => {
    const world = open('/demo/12')
    await pick('Russell', 'Piastri', 'Norris')
    await lock()

    const options = expect.objectContaining({ mine: [2, 1, 0] })
    await waitFor(() => expect(world.race).toHaveBeenCalledWith([2, 0, 3, 1], options))
    expect(api.played).toEqual([{ p1: 3, p2: 2, p3: 1 }])
    expect(driver('Leclerc')).toHaveProperty('disabled', true)
    expect(screen.queryByText(/points/)).toBeNull()

    world.lap.finish()

    const title = await heading('You scored 7 points')
    await waitFor(() => expect(document.activeElement).toBe(title))
    expect(places()).toEqual([
      '1st+5RussellFinished 1st',
      '2nd0PiastriDid not finish',
      '3rd+2NorrisFinished 2nd',
    ])
    expect(driver('Piastri').textContent).toContain('Out')
    await waitFor(() => expect(world.mark).toHaveBeenLastCalledWith([true, false, false]))
    const labels = [
      { text: 'RUS', points: '+5' },
      { text: 'NOR', points: '+2' },
      { text: 'LEC', points: undefined },
    ]
    await waitFor(() => expect(world.write).toHaveBeenLastCalledWith(labels))
  })

  it('keeps the picks for another try, and goes on to the next race', async () => {
    const world = open('/demo/11')
    await pick('Russell', 'Piastri', 'Norris')
    await lock()
    await waitFor(() => expect(world.race).toHaveBeenCalled())
    world.lap.finish()

    await user.click(await screen.findByRole('button', { name: 'Change picks' }))
    expect(places()).toEqual(['1stRussellMercedes', '2ndPiastriMcLaren', '3rdNorrisMcLaren'])
    await lock()
    await waitFor(() => expect(world.race).toHaveBeenCalledTimes(2))
    world.lap.finish()
    await user.click(await screen.findByRole('button', { name: 'Next race' }))

    expect(await screen.findByText('Shanghai, 15 March 2026')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Race')))
    expect(places()).toEqual(['1stEmpty', '2ndEmpty', '3rdEmpty'])
  })

  it('plays the music from the moment the cars leave until the result', async () => {
    const [unlock, start, stop] = (['unlock', 'start', 'stop'] as const).map((name) =>
      vi.spyOn(music, name),
    )
    const world = open('/demo/12')
    await pick('Russell', 'Piastri', 'Norris')
    expect(unlock).not.toHaveBeenCalled()
    await lock()
    await waitFor(() => expect(world.race).toHaveBeenCalled())
    expect(unlock).toHaveBeenCalledTimes(1)
    expect(start).not.toHaveBeenCalled()

    world.race.mock.calls[0][1].onStart()
    expect(start).toHaveBeenCalledTimes(1)
    expect(stop).not.toHaveBeenCalled()

    world.lap.finish()
    await heading('You scored 7 points')
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it('works without a mouse', async () => {
    const world = open('/demo/12')
    await heading('Who made the podium?')

    driver('Norris').focus()
    await user.keyboard('{Enter}{Tab} {Tab}{Enter}')
    screen.getByRole('button', { name: 'Lock it in' }).focus()
    await user.keyboard('{Enter}')

    await waitFor(() => expect(world.race).toHaveBeenCalled())
    expect(api.played).toEqual([{ p1: 1, p2: 2, p3: 3 }])
  })

  it('goes straight to the points where 3D does not work', async () => {
    open('/demo/12', null)
    await pick('Russell', 'Piastri', 'Norris')
    await lock()

    expect(await heading('You scored 7 points')).toBeTruthy()
  })

  it('keeps the picks when the connection is lost', async () => {
    open('/demo/12')
    await pick('Russell', 'Piastri', 'Norris')
    api.down = true
    await lock()

    expect((await screen.findByRole('alert')).textContent).toContain('Your picks were not sent')
    expect(places()).toEqual(['1stRussellMercedes', '2ndPiastriMcLaren', '3rdNorrisMcLaren'])
  })

  it('offers another try when the races do not load', async () => {
    api.down = true
    open('/demo')
    expect(await heading('The races did not load')).toBeTruthy()

    api.down = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await heading('Who made the podium?')).toBeTruthy()
  })

  it.each(['/demo/999', '/demo/monza'])('leads back from the wrong address %s', async (address) => {
    open(address)
    expect(await heading('This race can’t be played')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Go to the last race' }))

    expect(await screen.findByText('Shanghai, 15 March 2026')).toBeTruthy()
  })

  it('says so when no race is over yet', async () => {
    api.races = []
    open('/demo')

    expect(await heading('No race has a final result yet')).toBeTruthy()
  })
})
