import { CanvasTexture, Mesh, PlaneGeometry } from 'three'
import { LAYER, material, PAINTED } from './materials'
import type { Slot } from './race'

export const PAINT_FONT = '"Special Gothic Expanded One"'

/** Letters painted along the asphalt, to be read by someone who looks back at the grid. */
export function lettering(lines: string[], z: number, width: number, length: number): Mesh {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const pen = canvas.getContext('2d')!
  const row = canvas.height / lines.length
  lines.forEach((line, i) =>
    fit(pen, line, canvas.width / 2, row * (i + 0.5), canvas.width, row * 0.86),
  )
  const mesh = decal(
    canvas,
    0,
    z,
    width,
    length,
    'colour = paint; alpha = texture2D(map, vUv).a * 0.94;',
  )
  return mesh
}

/** What is painted ahead of a box, and the points that this place gave you. */
export type Label = { text: string; points?: string }

const BOX = { width: 4.1, length: 14 }

/** One of the three boxes in front of the grid: its place, and a short text ahead of it. */
export class PaintedBox {
  readonly mesh: Mesh
  /** 0 is white and empty, 1 is yellow: one of your picks stands here. */
  readonly yours = { value: 0 }
  /** How much of the text is painted already. */
  readonly shown = { value: 0 }
  private readonly canvas = document.createElement('canvas')
  private readonly texture: CanvasTexture

  constructor(
    private readonly place: number,
    slot: Slot,
  ) {
    this.canvas.width = 384
    this.canvas.height = 1312
    this.mesh = decal(
      this.canvas,
      slot.side,
      slot.s + 3.6,
      BOX.width,
      BOX.length,
      /* glsl */ `
        // Red holds the box and its number, green the text ahead of it, blue your points.
        vec3 marks = texture2D(map, vUv).rgb;
        colour = mix(paint, yellow, marks.b > 0.1 ? 1.0 : marks.r > marks.g ? yours : 0.0);
        alpha = max(marks.r, max(marks.g, marks.b) * smoothstep(0.0, 0.25, shown * 1.25 - vUv.x)) * 0.96;`,
      { yours: this.yours, shown: this.shown },
    )
    this.texture = (this.mesh.material as ReturnType<typeof material>).uniforms.map.value
    this.write({ text: '' })
  }

  write({ text, points }: Label): void {
    const pen = this.canvas.getContext('2d')!
    const unit = this.canvas.width / BOX.width
    pen.globalCompositeOperation = 'source-over'
    pen.fillStyle = '#000'
    pen.fillRect(0, 0, this.canvas.width, this.canvas.height)
    pen.strokeStyle = pen.fillStyle = '#f00'
    pen.lineWidth = 0.2 * unit
    // The box itself, seven units long, around the car.
    pen.strokeRect(0.55 * unit, 0.3 * unit, 3 * unit, 6.6 * unit)
    fit(pen, String(this.place), 2.05 * unit, 3.7 * unit, 2 * unit, 4.4 * unit)
    pen.fillStyle = '#0f0'
    if (text)
      fit(
        pen,
        text,
        2.05 * unit,
        (points ? 9.2 : 10) * unit,
        3.3 * unit,
        (points ? 2.7 : 4.2) * unit,
      )
    pen.fillStyle = '#00f'
    if (points) fit(pen, points, 2.05 * unit, 12.2 * unit, 3.3 * unit, 2.4 * unit)
    this.texture.needsUpdate = true
  }
}

/** Writes one line into a box, stretched to fill its height like letters on a road. */
function fit(
  pen: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  pen.save()
  pen.font = `400 200px ${PAINT_FONT}`
  pen.textAlign = 'left'
  pen.textBaseline = 'alphabetic'
  const size = pen.measureText(text)
  const [left, up] = [size.actualBoundingBoxLeft, size.actualBoundingBoxAscent]
  const tall = up + size.actualBoundingBoxDescent
  const wide = left + size.actualBoundingBoxRight
  const scaleX = Math.min(width / wide, (height / tall) * 0.9)
  pen.translate(x, y)
  pen.scale(scaleX, height / tall)
  pen.fillText(text, left - wide / 2, up - tall / 2)
  pen.restore()
}

function decal(
  canvas: HTMLCanvasElement,
  x: number,
  z: number,
  width: number,
  length: number,
  fragment: string,
  uniforms: Record<string, { value: unknown }> = {},
): Mesh {
  const map = new CanvasTexture(canvas)
  map.anisotropy = 8
  // The top of the text points back to the grid, away from the reader.
  const geometry = new PlaneGeometry(width, length).rotateX(-Math.PI / 2).translate(x, 0, z)
  const mesh = new Mesh(
    geometry,
    material({
      vertex: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      declare: 'uniform sampler2D map; uniform float yours, shown; varying vec2 vUv;',
      fragment,
      uniforms: { map: { value: map }, ...uniforms },
      ...PAINTED,
    }),
  )
  mesh.renderOrder = LAYER.paint
  return mesh
}
