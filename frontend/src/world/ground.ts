import {
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DataTexture,
  DataUtils,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RedFormat,
  BackSide,
  Vector4,
} from 'three'
import { type Circuit, distanceField, HALF_WIDTH, type Spot } from './circuit'
import { LAYER, material, PAINTED } from './materials'
import { clamp, smoothstep } from './spring'

const REACH = 1000
const KERB = 1.5

/** The sky, the painted ground and the track. All of it is flat colour, worked out per pixel. */
export function ground(circuit: Circuit): Mesh[] {
  return [sky(), land(circuit), track(circuit)]
}

function sky(): Mesh {
  // A tall ring around everything. It ends at the ground, so no pixel is painted twice.
  const geometry = new CylinderGeometry(REACH, REACH, 900, 48, 1, true).translate(0, 450, 0)
  const mesh = new Mesh(
    geometry,
    material({
      vertex: /* glsl */ `
        varying float vHeight;
        void main() {
          vHeight = position.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      declare: 'varying float vHeight;',
      fragment: 'colour = mix(haze, sky, smoothstep(0.0, 420.0, vHeight));',
      side: BackSide,
      depthWrite: false,
    }),
  )
  mesh.renderOrder = LAYER.sky
  return mesh
}

function land(circuit: Circuit): Mesh {
  const field = distanceField(circuit)
  const data = Uint16Array.from(field.distances, DataUtils.toHalfFloat)
  const distances = new DataTexture(data, field.columns, field.rows, RedFormat, HalfFloatType)
  distances.minFilter = distances.magFilter = LinearFilter
  distances.needsUpdate = true

  const mesh = new Mesh(
    new CircleGeometry(REACH, 48).rotateX(-Math.PI / 2),
    material({
      vertex: /* glsl */ `
        varying vec3 vPosition;
        void main() {
          vPosition = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      declare: /* glsl */ `
        uniform sampler2D distances;
        uniform vec4 field;
        varying vec3 vPosition;`,
      // Stripes that follow the track, like the painted run-off areas of a real circuit.
      // They get wider the further away they are.
      fragment: /* glsl */ `
        float d = texture2D(distances, (vPosition.xz - field.xy) * field.zw).r;
        float x = sqrt(max(d - 7.0, 0.0)) * 1.05;
        float width = max(fwidth(x), 0.0001);
        float n = floor(x);
        float odd = mod(n, 2.0);
        float next = clamp((x - n - 1.0) / width + 1.0, 0.0, 1.0);
        float light = mix(odd, 1.0 - odd, next);
        light = mix(light, 0.5, smoothstep(0.35, 1.0, width));
        float near = 1.0 - smoothstep(26.0, 130.0, d);
        colour = mix(mix(groundFar, ground, near), mix(ground, stripe, near), light);
        // One white line, a little away from the track.
        float line = cover(10.6, 11.4, d, max(fwidth(d), 0.001));
        colour = mix(colour, paint, line);
        colour = hazy(colour, vPosition);
      `,
      uniforms: {
        distances: { value: distances },
        field: { value: new Vector4(field.left, field.top, 1 / field.width, 1 / field.depth) },
      },
      depthWrite: false,
    }),
  )
  mesh.renderOrder = LAYER.ground
  return mesh
}

function track(circuit: Circuit): Mesh {
  const steps = 720
  const half = circuit.length / 2
  const across = [-HALF_WIDTH - KERB, -HALF_WIDTH, 0, HALF_WIDTH, HALF_WIDTH + KERB]
  const position: number[] = []
  const way: number[] = []
  const index: number[] = []
  const spot: Spot = { x: 0, z: 0, heading: 0, bend: 0 }
  for (let i = 0; i <= steps; i++) {
    // From half a lap before the start line to half a lap after it, so that nothing breaks there.
    const s = -half + (i / steps) * circuit.length
    let bend = 0
    for (let near = -14; near <= 14; near += 2)
      bend += Math.abs(circuit.at(s + near, 0, spot).bend) / 15
    const kerb = smoothstep(0.009, 0.02, bend) * KERB
    const line = circuit.racingLine(s)
    for (const side of across) {
      const { x, z } = circuit.at(s, clamp(side, -HALF_WIDTH - kerb, HALF_WIDTH + kerb), spot)
      position.push(x, 0, z)
      way.push(s, clamp(side, -HALF_WIDTH - kerb, HALF_WIDTH + kerb), line)
    }
    if (i === steps) continue
    for (let k = 0; k < across.length - 1; k++) {
      const a = i * across.length + k
      const b = a + across.length
      index.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('way', new Float32BufferAttribute(way, 3))
  geometry.setIndex(index)

  const mesh = new Mesh(
    geometry,
    material({
      vertex: /* glsl */ `
        attribute vec3 way;
        varying vec3 vWay, vPosition;
        void main() {
          vWay = way;
          vPosition = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      declare: /* glsl */ `
        varying vec3 vWay, vPosition;

        // Half white, half not, once per unit. Blurred over the given width.
        float half1(float x) { return 0.5 * floor(x) + max(fract(x) - 0.5, 0.0); }
        float stripes(float x, float width) {
          return (half1(x + width * 0.5) - half1(x - width * 0.5)) / width;
        }`,
      fragment: /* glsl */ `
        float s = vWay.x;
        float side = vWay.y;
        float edge = abs(side);
        float ws = max(fwidth(s), 0.0001);
        float we = max(fwidth(side), 0.0001);
        float moving = ws + blur;

        // Asphalt, darker where the cars drive.
        float worn = exp(-pow((side - vWay.z * 0.8) * 0.36, 2.0));
        colour = mix(asphalt, rubber, worn * 0.8);

        // White lines along both edges, kerbs in the corners.
        colour = mix(colour, paint, cover(6.45, 6.8, edge, we));
        float kerb = smoothstep(${HALF_WIDTH.toFixed(1)}, ${HALF_WIDTH.toFixed(1)} + we, edge);
        colour = mix(colour, mix(ink, paint, stripes(s / 7.0, moving / 7.0)), kerb);

        // The chequered line.
        float board = stripes(side / 1.4, we / 1.4);
        float rows = cover(-0.7, 0.0, s, moving) * board + cover(0.0, 0.7, s, moving) * (1.0 - board);
        colour = mix(colour, paint, rows * step(edge, 6.45));

        // Grid slots: left and right in turn, one every five units.
        if (s < -1.0 && s > -118.0 && edge < 6.0) {
          float first = side < 0.0 ? 6.0 : 11.0;
          float slot = clamp(floor((-s - first) / 10.0 + 0.5), 0.0, 10.0);
          float y = s + first + slot * 10.0;
          float x = abs(edge - 3.0);
          float marks = cover(3.0, 3.22, y, moving) * cover(0.0, 1.45, x, we);
          marks = max(marks, cover(1.7, 3.22, y, moving) * cover(1.25, 1.45, x, we));
          colour = mix(colour, paint, marks);
        }
        colour = hazy(colour, vPosition);
      `,
      ...PAINTED,
    }),
  )
  mesh.renderOrder = LAYER.track
  return mesh
}
