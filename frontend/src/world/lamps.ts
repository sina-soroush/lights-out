import { BufferGeometry, Float32BufferAttribute, Mesh, PlaneGeometry } from 'three'
import { GLOWING, LAYER, material, PAINTED } from './materials'
import { GANTRY_Z, PODS } from './scenery'

/** The five start lights: the lamps with their glow, and the red light they throw on the track. */
export class Lamps {
  readonly meshes: Mesh[]
  /** The brightness of each pod, from left to right. */
  readonly level = { value: [0, 0, 0, 0, 0] }

  constructor() {
    const position: number[] = []
    const lamp: number[] = []
    const index: number[] = []
    const reach = 1.5
    PODS.forEach((x, pod) => {
      for (const y of [4.85, 6.05]) {
        for (const front of [1, -1]) {
          const first = position.length / 3
          for (const [dx, dy] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            position.push(x + dx * reach, y + dy * reach, GANTRY_Z + front * 0.33)
            lamp.push(dx, dy, pod)
          }
          const corners = front === 1 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
          index.push(...corners.map((corner) => first + corner))
        }
      }
    })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
    geometry.setAttribute('lamp', new Float32BufferAttribute(lamp, 3))
    geometry.setIndex(index)

    const lamps = new Mesh(
      geometry,
      material({
        vertex: /* glsl */ `
          attribute vec3 lamp;
          uniform float level[5];
          varying vec2 vPoint;
          varying float vLevel;
          void main() {
            vPoint = lamp.xy * ${reach.toFixed(2)};
            vLevel = level[int(lamp.z + 0.5)];
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        declare: 'varying vec2 vPoint; varying float vLevel;',
        fragment: /* glsl */ `
          float r = length(vPoint);
          float lens = 1.0 - smoothstep(0.42, 0.42 + fwidth(r), r);
          vec3 off = lamp * 0.05 + 0.012;
          vec3 on = mix(lamp, vec3(1.0, 0.72, 0.6), smoothstep(0.4, 0.0, r) * 0.75);
          float glow = pow(max(1.0 - r / ${reach.toFixed(2)}, 0.0), 2.6) * vLevel;
          // Already multiplied by alpha: the lens covers what is behind it, the glow only adds light.
          colour = mix(off, on, vLevel) * lens + lamp * glow * (1.0 - lens) * 0.85;
          alpha = lens;`,
        ...PAINTED,
        premultipliedAlpha: true,
        uniforms: { level: this.level },
      }),
    )
    lamps.renderOrder = LAYER.glow

    const glow = new Mesh(
      new PlaneGeometry(40, 34).rotateX(-Math.PI / 2).translate(0, 0, GANTRY_Z),
      material({
        vertex: /* glsl */ `
          uniform float level[5];
          varying vec2 vPoint;
          varying float vLevel;
          void main() {
            vPoint = uv * 2.0 - 1.0;
            vLevel = (level[0] + level[1] + level[2] + level[3] + level[4]) / 5.0;
            gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          }`,
        declare: 'varying vec2 vPoint; varying float vLevel;',
        fragment: /* glsl */ `
          float near = max(1.0 - length(vPoint), 0.0);
          colour = lamp;
          alpha = near * near * vLevel * (shade - 0.2) * 1.3;`,
        ...GLOWING,
        uniforms: { level: this.level },
      }),
    )
    glow.renderOrder = LAYER.trail
    this.meshes = [lamps, glow]
  }
}
