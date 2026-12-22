/** How long the music takes to fade out, in seconds: after the finish, and after a tap on the button. */
const AFTER_FINISH = 2.5
const AFTER_TAP = 0.15

/** The music of a race. If anything goes wrong with it, the race goes on in silence. */
export class Music {
  /** What the visitor wants. The browser remembers it. */
  on = true
  private readonly file: string | undefined
  private racing = false
  private context: AudioContext | null = null
  private sound: Promise<AudioBuffer | null> | null = null
  private playing: { source: AudioBufferSourceNode; volume: GainNode } | null = null

  constructor(file: string | undefined) {
    this.file = file
    try {
      this.on = localStorage.getItem('music') !== 'off'
    } catch {
      // The browser doesn't allow saving, so the music starts switched on.
    }
  }

  /** Without a file, or in a very old browser, there is no music and no button for it. */
  get available(): boolean {
    return this.file !== undefined && 'AudioContext' in globalThis
  }

  /** Downloads the music, so that it is there when the lights go out. */
  load(): Promise<AudioBuffer | null> {
    if (!this.available || !this.on) return Promise.resolve(null)
    return (this.sound ??= this.read())
  }

  /** Browsers allow sound only after a click or a tap. Call this while handling one. */
  unlock(): void {
    void this.load()
    this.context?.resume().catch(() => {})
  }

  /** The cars leave. */
  start(): void {
    this.racing = true
    void this.play()
  }

  /** The race is over, or the visitor has left it. */
  stop(): void {
    this.racing = false
    this.fade(AFTER_FINISH)
  }

  turn(on: boolean): void {
    this.on = on
    try {
      localStorage.setItem('music', on ? 'on' : 'off')
    } catch {
      // The browser doesn't allow saving. The button still works until the page is closed.
    }
    if (!on) return this.fade(AFTER_TAP)
    this.unlock()
    if (this.racing) void this.play()
  }

  private async read(): Promise<AudioBuffer | null> {
    try {
      this.context ??= this.open()
      const answer = await fetch(this.file!)
      if (!answer.ok) throw new Error(`The music did not load: ${answer.status}`)
      return await this.context.decodeAudioData(await answer.arrayBuffer())
    } catch {
      // The next race tries again.
      this.sound = null
      return null
    }
  }

  private open(): AudioContext {
    const context = new AudioContext()
    // The 3D world stands still in a hidden tab, so the music waits as well.
    document.addEventListener('visibilitychange', () => {
      const change = document.hidden ? context.suspend() : context.resume()
      change.catch(() => {})
    })
    return context
  }

  private async play(): Promise<void> {
    const sound = await this.load()
    // While it was loading, the race may have ended, or the visitor has switched the music off.
    if (!sound || !this.context || !this.racing || !this.on || this.playing) return
    const source = this.context.createBufferSource()
    const volume = this.context.createGain()
    source.buffer = sound
    source.connect(volume).connect(this.context.destination)
    source.start()
    this.playing = { source, volume }
  }

  private fade(seconds: number): void {
    if (!this.context || !this.playing) return
    const { source, volume } = this.playing
    const now = this.context.currentTime
    volume.gain.setValueAtTime(1, now)
    volume.gain.linearRampToValueAtTime(0, now + seconds)
    source.stop(now + seconds)
    this.playing = null
  }
}

// Take the file away, and the website is silent, without the button and the credit.
const files = import.meta.glob<string>('./race.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
})

export const music = new Music(files['./race.mp3'])
