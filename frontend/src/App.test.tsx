// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { music } from './sound/music'
import { fakeApi } from './test/season'

const user = userEvent.setup()
const isDark = () => document.documentElement.classList.contains('dark')

beforeEach(() => {
  vi.stubGlobal('fetch', fakeApi().fetch)
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  document.documentElement.className = ''
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const open = () =>
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )

// These tests run without WebGL, like a browser that can't show the 3D world.
describe('App', () => {
  it('leads from the home page to a whole round of the demo, also without 3D', async () => {
    open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Call the podium before the lights go out',
    )

    await user.click(screen.getAllByRole('link', { name: 'Play the demo' })[0])
    for (const name of [/Russell/, /Piastri/, /Norris/]) {
      await user.click(await screen.findByRole('button', { name }))
    }
    await user.click(screen.getByRole('button', { name: 'Lock it in' }))

    expect(await screen.findByRole('heading', { name: 'You scored 7 points' })).toBeTruthy()
  })

  it('switches between day and night, and remembers it', async () => {
    open()
    await user.click(screen.getByRole('button', { name: 'Switch to night' }))
    expect(isDark()).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'Switch to day' }))
    expect(isDark()).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')
  })

  it('has a button for the music, but only where there is music, and names the composer', async () => {
    vi.spyOn(music, 'available', 'get').mockReturnValue(true)
    const turn = vi.spyOn(music, 'turn').mockReturnValue()
    open()
    expect(screen.queryByRole('button', { name: /music/ })).toBeNull()
    expect(screen.getByText('Music by Hans Zimmer.')).toBeTruthy()

    await user.click(screen.getAllByRole('link', { name: 'Play the demo' })[0])
    await user.click(screen.getByRole('button', { name: 'Turn the music off' }))
    expect(turn).toHaveBeenLastCalledWith(false)

    await user.click(screen.getByRole('button', { name: 'Turn the music on' }))
    expect(turn).toHaveBeenLastCalledWith(true)
  })
})
