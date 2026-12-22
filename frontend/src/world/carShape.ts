import type { BufferGeometry } from 'three'
import { Shape, type Wheel } from './shape'

const CARBON = '#1d2236'
const TYRE = '#151823'
const METAL = '#c4cbdd'
const WHITE = '#ffffff'

export const WHEEL_RADIUS = 0.37

/** An open-wheel car made of simple blocks, 5.2 units long. It looks along z. */
export function carShape(): BufferGeometry {
  const car = new Shape()

  // Nose, cockpit and engine cover
  car.block(
    'main',
    { z: 2.55, x: [-0.12, 0.12], y: [0.19, 0.31], cut: 0.04 },
    { z: 1.95, x: [-0.18, 0.18], y: [0.19, 0.46], cut: 0.06 },
    { z: 1.05, x: [-0.28, 0.28], y: [0.16, 0.64], cut: 0.09 },
    { z: 0.42, x: [-0.37, 0.37], y: [0.13, 0.74], cut: 0.1 },
    { z: -0.35, x: [-0.39, 0.39], y: [0.13, 0.72], cut: 0.1 },
  )
  car.block(
    'second',
    { z: 2.5, x: [-0.06, 0.06], y: [0.3, 0.33] },
    { z: 1.95, x: [-0.07, 0.07], y: [0.44, 0.475] },
    { z: 1.05, x: [-0.08, 0.08], y: [0.62, 0.655] },
    { z: 0.5, x: [-0.08, 0.08], y: [0.71, 0.745] },
  )
  car.block(
    'main',
    { z: -0.3, x: [-0.2, 0.2], y: [0.3, 1.06], cut: 0.1 },
    { z: -0.95, x: [-0.22, 0.22], y: [0.3, 0.95], cut: 0.09 },
    { z: -2.1, x: [-0.09, 0.09], y: [0.3, 0.52], cut: 0.03 },
  )
  car.block(
    'second',
    { z: -0.75, x: [-0.025, 0.025], y: [0.8, 1.1] },
    { z: -2.0, x: [-0.025, 0.025], y: [0.45, 0.88] },
  )
  car.box(CARBON, [-0.12, 0.12], [0.82, 0.98], [-0.3, -0.27])

  // Sides and floor
  car.pair(
    'main',
    { z: 0.45, x: [0.3, 0.76], y: [0.22, 0.62], cut: 0.08 },
    { z: -0.3, x: [0.28, 0.8], y: [0.13, 0.62], cut: 0.1 },
    { z: -1.05, x: [0.18, 0.58], y: [0.13, 0.46], cut: 0.08 },
    { z: -1.85, x: [0.04, 0.24], y: [0.13, 0.32], cut: 0.03 },
  )
  car.pair(
    CARBON,
    { z: 0.44, x: [0.37, 0.7], y: [0.3, 0.55] },
    { z: 0.47, x: [0.37, 0.7], y: [0.3, 0.55] },
  )
  car.pair(
    'second',
    { z: 0.3, x: [0.44, 0.72], y: [0.61, 0.632] },
    { z: -0.3, x: [0.42, 0.7], y: [0.61, 0.632] },
    { z: -1.0, x: [0.24, 0.44], y: [0.45, 0.472] },
  )
  car.box(CARBON, [-0.76, 0.76], [0.05, 0.1], [-2, 1])

  // Wings
  car.box('second', [-1, 1], [0.1, 0.15], [2.24, 2.68])
  car.block(
    'main',
    { z: 2.36, x: [-0.96, 0.96], y: [0.2, 0.24] },
    { z: 2.08, x: [-0.96, 0.96], y: [0.3, 0.34] },
  )
  car.pair(
    'main',
    { z: 2.02, x: [0.96, 1], y: [0.08, 0.38] },
    { z: 2.7, x: [0.96, 1], y: [0.08, 0.3] },
  )
  car.block(
    'second',
    { z: -2.08, x: [-0.6, 0.6], y: [0.84, 0.89] },
    { z: -2.5, x: [-0.6, 0.6], y: [0.98, 1.04] },
  )
  car.block(
    CARBON,
    { z: -2.08, x: [-0.58, 0.58], y: [0.5, 0.54] },
    { z: -2.35, x: [-0.58, 0.58], y: [0.55, 0.59] },
  )
  car.pair(
    'main',
    { z: -2, x: [0.58, 0.63], y: [0.42, 1.02] },
    { z: -2.6, x: [0.58, 0.63], y: [0.5, 1.12] },
  )
  car.box(CARBON, [-0.03, 0.03], [0.4, 0.9], [-2.3, -2.12])

  // The driver, and the halo around their head
  car.box(CARBON, [-0.24, 0.24], [0.72, 0.745], [-0.28, 0.4])
  car.block(
    WHITE,
    { z: 0.18, x: [-0.11, 0.11], y: [0.74, 0.92], cut: 0.05 },
    { z: 0.04, x: [-0.14, 0.14], y: [0.72, 1], cut: 0.07 },
    { z: -0.16, x: [-0.12, 0.12], y: [0.74, 0.97], cut: 0.06 },
  )
  car.box(CARBON, [-0.115, 0.115], [0.82, 0.89], [0.1, 0.2])
  const arc = Array.from({ length: 9 }, (_, i): [number, number, number] => {
    const angle = (i / 8) * Math.PI
    return [0.38 * Math.cos(angle), 0.94 + 0.06 * Math.sin(angle), -0.3 + 0.86 * Math.sin(angle)]
  })
  for (let i = 0; i < 8; i++) car.beam(CARBON, arc[i], arc[i + 1], 0.065)
  car.beam(CARBON, [0, 0.72, 0.66], [0, 1, 0.55], 0.05)

  for (const side of [-1, 1]) {
    car.beam(CARBON, [side * 0.22, 0.46, 1.42], [side * 0.7, 0.42, 1.6], 0.045)
    car.beam(CARBON, [side * 0.2, 0.26, 1.85], [side * 0.7, 0.3, 1.62], 0.045)
    car.beam(CARBON, [side * 0.18, 0.4, -1.35], [side * 0.62, 0.4, -1.62], 0.05)
    car.beam(CARBON, [side * 0.12, 0.26, -1.9], [side * 0.62, 0.3, -1.66], 0.05)
    addWheel(car, [side * 0.84, WHEEL_RADIUS, 1.6, 2], 0.34)
    addWheel(car, [side * 0.82, WHEEL_RADIUS, -1.62, 1], 0.44)
  }
  return car.build()
}

function addWheel(car: Shape, wheel: Wheel, width: number): void {
  const [x, y, z] = wheel
  car.roller(TYRE, [x, y, z], WHEEL_RADIUS, width, wheel)
  // Six pieces in two colours, so that you can see the wheel turn.
  for (const side of [-1, 1]) {
    const face = x + side * (width / 2 + 0.005)
    const rim = (i: number): [number, number, number] => {
      const angle = (i / 12) * 2 * Math.PI
      return [face, y + Math.sin(angle) * 0.23, z + Math.cos(angle) * 0.23]
    }
    for (let i = 0; i < 12; i += 2) {
      car.face(
        i % 4 ? CARBON : METAL,
        [[face, y, z], rim(i), rim(i + 1), rim(i + 2)],
        [x, y, z],
        wheel,
      )
    }
  }
}
