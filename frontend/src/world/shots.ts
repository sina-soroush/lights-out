// The pages need this before the 3D world is there. So nothing in here may import three.js.
import { mix } from './spring'

type Triple = [x: number, y: number, z: number]

/** What to look at, from which direction, and how much of it has to fit on the screen. */
export type Shot = { look: Triple; from: Triple; width: number; height: number }

/** The part of the screen that is covered by text or panels, in pixels. */
export type Insets = { top: number; right: number; bottom: number; left: number }

export const blend = (a: Shot, b: Shot, t: number): Shot => ({
  look: a.look.map((value, i) => mix(value, b.look[i], t)) as Triple,
  from: a.from.map((value, i) => mix(value, b.from[i], t)) as Triple,
  width: mix(a.width, b.width, t),
  height: mix(a.height, b.height, t),
})

/** The fixed places of the camera. During a race it follows the cars instead. */
export const SHOTS = {
  /** The whole grid behind the start lights. */
  grid: { look: [0, 2.4, 2], from: [-0.16, 0.24, 1], width: 30, height: 14 },
  /** The three boxes, seen from the front. */
  boxes: { look: [0, 0, 20], from: [-0.14, 0.66, 1], width: 17, height: 17 },
  /** The five lights. */
  lights: { look: [0, 5, 1.6], from: [0.16, 0.06, 1], width: 18, height: 6 },
  /** The points painted ahead of the boxes. */
  points: { look: [0, 0, 21], from: [0.2, 0.8, 1], width: 17, height: 17 },
  /** The circuit from above. */
  circuit: { look: [-66, 0, -24], from: [0.12, 0.8, 0.7], width: 190, height: 230 },
  /** Ready to go: the boxes, the grid behind them and room to drive away. */
  start: { look: [0, 0, 16], from: [-0.1, 0.5, 1], width: 30, height: 24 },
  /** The real podium. */
  finish: { look: [0, 0, 22], from: [-0.16, 0.58, 1], width: 17, height: 19 },
} satisfies Record<string, Shot>
