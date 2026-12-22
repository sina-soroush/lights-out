import { describe, expect, it } from 'vitest'
import { Circuit } from './circuit'
import {
  BOXES,
  CAR_LENGTH,
  CAR_WIDTH,
  gridSlot,
  lapSeconds,
  planLap,
  pose,
  sampleLap,
  type Slot,
} from './race'

const circuit = new Circuit()
const CARS = 22

/** The first three stand in the boxes, everyone else on the grid. */
function lineUp(order: number[]): Slot[] {
  const slots: Slot[] = []
  order.forEach((car, place) => (slots[car] = place < 3 ? BOXES[place] : gridSlot(place - 3)))
  return slots
}

/** Different finishing orders, always the same ones. */
function shuffled(seed: number): number[] {
  const key = (car: number) => (Math.sin(car * 91.7 + seed * 17.3) * 43758.5) % 1
  return Array.from({ length: CARS }, (_, car) => car).sort((a, b) => key(a) - key(b))
}

const orders = [0, 1, 2, 3, 4, 5].map(shuffled)
const laps = orders.slice(1).map((finish, i) => ({
  start: lineUp(orders[i]),
  finish: lineUp(finish),
  lap: planLap(circuit, lineUp(orders[i]), lineUp(finish)),
}))

describe('A lap', () => {
  it('starts in one line-up and ends in the other, one lap later', () => {
    for (const { lap, start, finish } of laps) {
      for (let car = 0; car < CARS; car++) {
        const [first, last] = [pose(), pose()]
        sampleLap(lap, 0, car, first)
        sampleLap(lap, lapSeconds(lap), car, last)

        expect(first.s).toBeCloseTo(start[car].s, 1)
        expect(first.side).toBeCloseTo(start[car].side, 1)
        expect(last.s).toBeCloseTo(circuit.length + finish[car].s, 1)
        expect(last.side).toBeCloseTo(finish[car].side, 1)
      }
    }
  })

  it('takes between 9 and 14 seconds', () => {
    for (const { lap } of laps) {
      expect(lapSeconds(lap)).toBeGreaterThan(9)
      expect(lapSeconds(lap)).toBeLessThan(14)
    }
  })

  it('never lets a car drive backwards', () => {
    for (const { lap } of laps) {
      for (let car = 0; car < CARS; car++) {
        const now = pose()
        let last = -Infinity
        for (let t = 0; t < lapSeconds(lap); t += 0.05) {
          sampleLap(lap, t, car, now)
          expect(now.s).toBeGreaterThan(last - 0.02)
          last = now.s
        }
      }
    }
  })

  it('never lets two cars touch', () => {
    let touching = 0
    for (const { lap } of laps) {
      const poses = Array.from({ length: CARS }, pose)
      for (let t = 0; t < lapSeconds(lap); t += 1 / 30) {
        poses.forEach((out, car) => sampleLap(lap, t, car, out))
        for (let a = 0; a < CARS; a++) {
          for (let b = a + 1; b < CARS; b++) {
            const along = Math.abs(poses[a].s - poses[b].s)
            const across = Math.abs(poses[a].side - poses[b].side)
            if (along < CAR_LENGTH - 0.3 && across < CAR_WIDTH - 0.1) touching++
          }
        }
      }
    }
    expect(touching).toBe(0)
  })
})
