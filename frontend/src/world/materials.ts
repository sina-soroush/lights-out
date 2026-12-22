import {
  AdditiveBlending,
  Color,
  EqualStencilFunc,
  IncrementStencilOp,
  ShaderMaterial,
  type ShaderMaterialParameters,
  Vector3,
} from 'three'

/** Every colour by day and by night. Paint on the ground looks exactly as written here. */
const PALETTE = {
  ground: ['#1f45e0', '#121f6e'],
  groundFar: ['#1a3bc9', '#0c1650'],
  stripe: ['#4f78fb', '#2036a4'],
  asphalt: ['#4b5163', '#232840'],
  rubber: ['#3f4556', '#1c2036'],
  paint: ['#ffffff', '#dfe5ff'],
  ink: ['#0a1238', '#060a22'],
  yellow: ['#ffd51e', '#ffd51e'],
  lamp: ['#ff2b1c', '#ff2b1c'],
  haze: ['#ffdfcb', '#3a3a86'],
  sky: ['#6d97ff', '#070b2b'],
} satisfies Record<string, [day: string, night: string]>

type Name = keyof typeof PALETTE
const names = Object.keys(PALETTE) as Name[]
const shades = names.map((name) => PALETTE[name].map((hex) => new Color(hex)))

/** The light on solid things. A white surface that faces up is exactly white by day. */
const LIGHT = {
  sunlight: [new Color(0.86, 0.78, 0.66), new Color(0.4, 0.46, 0.66)],
  skylight: [new Color(0.35, 0.41, 0.52), new Color(0.13, 0.16, 0.36)],
  bounce: [new Color(0.09, 0.14, 0.4), new Color(0.03, 0.05, 0.2)],
}
type Light = keyof typeof LIGHT
const lights = Object.keys(LIGHT) as Light[]

/** Values that every shader can read. Changing one here changes it everywhere. */
export const shared = {
  sunDirection: { value: new Vector3(-0.5, 0.8, 0.42).normalize() },
  time: { value: 0 },
  /** How far the camera moves along the track in one frame. Painted marks are blurred by it. */
  blur: { value: 0 },
  shade: { value: 0.46 },
  ...(Object.fromEntries(
    [...names, ...lights].map((name) => [name, { value: new Color() }]),
  ) as Record<Name | Light, { value: Color }>),
}

/** Goes from day (0) to night (1). */
export function setNight(night: number): void {
  names.forEach((name, i) => shared[name].value.lerpColors(shades[i][0], shades[i][1], night))
  for (const name of lights) shared[name].value.lerpColors(LIGHT[name][0], LIGHT[name][1], night)
  shared.shade.value = 0.46 + 0.14 * night
}

/** Available in every fragment shader. */
const COMMON = /* glsl */ `
  uniform vec3 sunDirection, sunlight, skylight, bounce;
  uniform vec3 ground, groundFar, stripe, asphalt, rubber, paint, ink, yellow, lamp, haze, sky;
  uniform float time, blur, shade;

  // Sunlight, light from the sky, and light coming back up from the blue ground.
  vec3 lit(vec3 colour, vec3 normal) {
    vec3 around = mix(bounce, skylight, 0.5 + 0.5 * normal.y);
    return colour * (sunlight * max(dot(normal, sunDirection), 0.0) + around);
  }

  // Far things fade into the horizon. Height doesn't count, so the view from above stays clear.
  vec3 hazy(vec3 colour, vec3 point) {
    float away = distance(point.xz, cameraPosition.xz);
    return mix(colour, haze, smoothstep(230.0 + cameraPosition.y, 950.0 + cameraPosition.y, away) * 0.9);
  }

  // How much of a pixel, or of its movement in one frame, lies between two edges. Painted marks
  // get clean edges and real motion blur from this, without an extra drawing pass.
  float cover(float from, float to, float x, float width) {
    return max(min(to, x + width * 0.5) - max(from, x - width * 0.5), 0.0) / width;
  }
`

type Options = Omit<ShaderMaterialParameters, 'fragmentShader' | 'vertexShader'> & {
  vertex: string
  /** Varyings, uniforms and functions of this material. */
  declare?: string
  /** Sets `colour`, and `alpha` if it isn't 1. */
  fragment: string
}

export function material({
  vertex,
  declare = '',
  fragment,
  uniforms,
  ...rest
}: Options): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: `${COMMON}
      ${declare}
      void main() {
        vec3 colour;
        float alpha = 1.0;
        ${fragment}
        gl_FragColor = vec4(colour, alpha);
        #include <colorspace_fragment>
      }`,
    uniforms: { ...shared, ...uniforms },
    ...rest,
  })
}

/**
 * Things on the ground are drawn in layers, like paint, and never write depth. So they can't
 * flicker through each other, however far away the camera is.
 */
export const LAYER = {
  solid: 0,
  sky: 1,
  ground: 2,
  track: 3,
  paint: 4,
  trail: 5,
  shadow: 6,
  glow: 7,
}
export const PAINTED: ShaderMaterialParameters = { transparent: true, depthWrite: false }
export const GLOWING: ShaderMaterialParameters = { ...PAINTED, blending: AdditiveBlending }

const SOLID_VERTEX = /* glsl */ `
  attribute vec3 tint;
  uniform vec3 sunDirection;
  uniform float time;
  varying vec3 vColour, vNormal, vPosition;
  varying float vGloss;

  vec2 turn(vec2 p, float angle) {
    float c = cos(angle), s = sin(angle);
    return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }

  #ifdef CAR
    attribute vec2 coat;    // how much of the main and of the second team colour
    attribute vec4 wheel;   // the centre of the wheel, then 0 for body, 1 for rear, 2 for front
    attribute vec4 place;   // x, height, z, heading
    attribute vec4 motion;  // pitch, roll, steering, wheel rotation
    attribute vec3 main1, main2;
  #endif
  #ifdef MANY
    attribute vec4 place;   // x, height, z, size
    attribute vec3 shade1;  // replaces the white parts
    uniform float cheer;
  #endif

  void main() {
    vec3 p = position, n = normal;
    vColour = tint;
    vGloss = 0.0;

    #ifdef CAR
      vColour += main1 * coat.x + main2 * coat.y;
      vGloss = coat.x + coat.y;
      if (wheel.w > 0.5) {
        p -= wheel.xyz;
        p.yz = turn(p.yz, motion.w);
        n.yz = turn(n.yz, motion.w);
        if (wheel.w > 1.5) {
          p.zx = turn(p.zx, motion.z);
          n.zx = turn(n.zx, motion.z);
        }
        p += wheel.xyz;
      }
      // The body leans on its wheels. In the air the whole car turns.
      if (wheel.w < 0.5 || place.y > 0.01) {
        p.y -= 0.35;
        p.yz = turn(p.yz, motion.x);
        n.yz = turn(n.yz, motion.x);
        p.xy = turn(p.xy, motion.y);
        n.xy = turn(n.xy, motion.y);
        p.y += 0.35;
      }
      p.zx = turn(p.zx, place.w);
      n.zx = turn(n.zx, place.w);
      p += place.xyz;
    #endif

    #ifdef MANY
      if (tint.r > 0.99) vColour = shade1;
      // People jump in their own rhythm when there is something to cheer about.
      float rhythm = fract(sin(place.x * 12.9 + place.z * 78.2) * 437.5) * 6.28;
      p = p * place.w + place.xyz;
      p.y += max(sin(time * 9.0 + rhythm), 0.0) * 0.32 * cheer * (0.6 + 0.4 * sin(rhythm * 7.0));
    #endif

    #ifdef SHADOW
      p.xz -= sunDirection.xz * (p.y / sunDirection.y);
      p.y = 0.0;
    #endif

    vNormal = n;
    vPosition = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`

/** The material for solid things, and the one that draws their shadow flat on the ground. */
export function solid(kind: 'SET' | 'CAR' | 'MANY', uniforms: Options['uniforms'] = {}) {
  const body = material({
    vertex: SOLID_VERTEX,
    declare: 'varying vec3 vColour, vNormal, vPosition; varying float vGloss;',
    fragment: /* glsl */ `
      vec3 normal = normalize(vNormal);
      vec3 view = normalize(cameraPosition - vPosition);
      colour = lit(vColour, normal);
      // Varnish: a small reflection of the sun, and a bright edge from the sky.
      float shine = pow(max(dot(normal, normalize(view + sunDirection)), 0.0), 70.0) * 0.6;
      float edge = pow(1.0 - max(dot(normal, view), 0.0), 3.0) * 0.35;
      colour = hazy(colour + vGloss * (sunlight * shine + skylight * edge), vPosition);
    `,
    defines: { [kind]: 1 },
    uniforms,
  })
  const shadow = material({
    vertex: SOLID_VERTEX,
    fragment: 'colour = ink; alpha = shade;',
    defines: { [kind]: 1, SHADOW: 1 },
    uniforms,
    ...PAINTED,
    // Each pixel gets darker only once, even where two shadows overlap.
    stencilWrite: true,
    stencilFunc: EqualStencilFunc,
    stencilRef: 0,
    stencilZPass: IncrementStencilOp,
  })
  return { body, shadow }
}
