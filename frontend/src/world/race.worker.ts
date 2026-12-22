import { Circuit } from './circuit'
import { type Lap, planLap, type Slot } from './race'

/** `round` comes back with the answer, so that an old answer can't be mistaken for a new one. */
export type LapRequest = { round: number; start: Slot[]; finish: Slot[]; watched: number[] }
export type LapAnswer = { round: number; lap: Lap }

const circuit = new Circuit()

// Working out a lap takes a moment. Here it doesn't hold up the frames.
onmessage = ({ data }: MessageEvent<LapRequest>) => {
  const { round, start, finish, watched } = data
  postMessage({ round, lap: planLap(circuit, start, finish, watched) } satisfies LapAnswer)
}
