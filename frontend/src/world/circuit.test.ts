import { describe, expect, it } from 'vitest'
import { Circuit, distanceField, HALF_WIDTH, type Spot } from './circuit'

const circuit = new Circuit()
const spot = (): Spot => ({ x: 0, z: 0, heading: 0, bend: 0 })
const laps = Array.from({ length: 800 }, (_, i) => (i / 800) * circuit.length)

describe('Circuit', () => {
  it('is straight from the back of the grid to past the boxes', () => {
    for (let s = -112; s <= 48; s += 4) {
      const { x, z } = circuit.at(s, 0, spot())
      expect(Math.abs(x)).toBeLessThan(0.4)
      expect(z).toBeCloseTo(s, 0)
    }
  })

  it('goes on without a jump into the next lap', () => {
    const end = circuit.at(circuit.length - 0.01, 2, spot())
    const next = circuit.at(circuit.length + 0.01, 2, spot())

    expect(Math.hypot(end.x - next.x, end.z - next.z)).toBeLessThan(0.05)
    expect(Math.abs(end.heading - next.heading)).toBeLessThan(0.01)
  })

  it('has no corner tighter than the track is wide', () => {
    const tightest = Math.max(...laps.map((s) => Math.abs(circuit.at(s, 0, spot()).bend)))

    expect(1 / tightest).toBeGreaterThan(HALF_WIDTH * 2)
  })

  it('knows how far any point is from the track', () => {
    const field = distanceField(circuit)
    for (const side of [-20, -9, 9, 14, 60]) {
      const { x, z } = circuit.at(10, side, spot())
      const column = Math.round(((x - field.left) / field.width) * field.columns - 0.5)
      const row = Math.round(((z - field.top) / field.depth) * field.rows - 0.5)
      const cell = field.width / field.columns

      expect(Math.abs(field.distances[row * field.columns + column] - Math.abs(side))).toBeLessThan(
        cell,
      )
    }
  })
})
