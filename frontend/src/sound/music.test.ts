// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Music } from './music'

const source = { buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
const gain = { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }
const context = {
  currentTime: 10,
  resume: vi.fn(async () => {}),
  suspend: vi.fn(async () => {}),
  decodeAudioData: vi.fn(async () => 'the sound'),
  createBufferSource: () => source,
  createGain: () => ({ gain, connect: vi.fn() }),
}
const fetched = vi.fn()

beforeEach(() => {
  localStorage.clear()
  source.connect.mockImplementation((next) => next)
  fetched.mockImplementation(async () => new Response('music'))
  vi.stubGlobal('fetch', fetched)
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function () {
      return context
    }),
  )
})
afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

/** Lets everything that is already on its way arrive. */
const settle = () => new Promise((done) => setTimeout(done))

describe('Music', () => {
  it('loads once, starts with the cars, and fades out after the finish', async () => {
    const music = new Music('/race.mp3')
    await music.load()
    music.unlock()
    expect(source.start).not.toHaveBeenCalled()

    music.start()
    await settle()
    expect(source.start).toHaveBeenCalledTimes(1)

    music.stop()
    expect(gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 12.5)
    expect(source.stop).toHaveBeenCalledWith(12.5)

    music.start()
    await settle()
    expect(source.start).toHaveBeenCalledTimes(2)
    expect(fetched).toHaveBeenCalledTimes(1)
  })

  it('stays silent when it arrives after the race', async () => {
    const music = new Music('/race.mp3')
    music.start()
    music.stop()
    await settle()

    expect(source.start).not.toHaveBeenCalled()
  })

  it('downloads nothing when it is off, and remembers that', async () => {
    new Music('/race.mp3').turn(false)
    const music = new Music('/race.mp3')
    expect(music.on).toBe(false)
    music.unlock()
    music.start()
    await settle()
    expect(fetched).not.toHaveBeenCalled()

    // Switched on in the middle of a race, it joins in.
    music.turn(true)
    await settle()
    expect(source.start).toHaveBeenCalledTimes(1)
  })

  it('lets the race go on when the file is missing, and tries again next time', async () => {
    fetched.mockImplementationOnce(async () => new Response('', { status: 404 }))
    const music = new Music('/race.mp3')
    music.start()
    await settle()
    expect(source.start).not.toHaveBeenCalled()

    music.stop()
    music.start()
    await settle()
    expect(source.start).toHaveBeenCalledTimes(1)
  })

  it('does nothing without a file', async () => {
    const music = new Music(undefined)
    expect(music.available).toBe(false)
    music.unlock()
    music.start()
    music.stop()
    await settle()

    expect(AudioContext).not.toHaveBeenCalled()
  })
})
