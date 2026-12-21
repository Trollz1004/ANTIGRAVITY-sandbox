/**
 * Mount Plymouth / Central Florida Time-Synced GLSL Aurora Sky Dome.
 *
 * Smoothly shifts from crisp emerald-teal daylight to deep indigo and
 * violet-amber twilight, scales intensity with active compute load, and
 * emits a crimson compliance ripple when a hard block fires.
 */
import * as THREE from "three";

export interface AuroraDomeHandle {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setSolarPalette: (primary: [number, number, number], secondary: [number, number, number], dayFactor: number) => void;
  setLoadAndFlare: (load: number, flare: number) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

const VERTEX_SHADER = `
  varying vec3 vWorldPos;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform float uTime;
  uniform float uLoad;
  uniform float uFlare;
  uniform float uDayFactor;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.02 + vec2(7.3, 4.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float elev = clamp(dir.y, 0.0, 1.0);
    float az = atan(dir.z, dir.x);

    // Base sky gradient synced to Mount Plymouth solar phase.
    vec3 horizonDay = vec3(0.055, 0.11, 0.145);
    vec3 zenithDay = vec3(0.025, 0.065, 0.095);
    vec3 horizonNight = vec3(0.085, 0.055, 0.125);
    vec3 zenithNight = vec3(0.02, 0.024, 0.058);

    vec3 horizonCol = mix(horizonNight, horizonDay, uDayFactor);
    vec3 zenithCol = mix(zenithNight, zenithDay, uDayFactor);
    vec3 col = mix(horizonCol, zenithCol, pow(elev, 0.55));

    // Flowing aurora ribbons curving across the sanctuary sky.
    float ts = uTime * (0.08 + 0.09 * uLoad);
    vec2 bandCoord = vec2(az * 1.65 + ts * 0.45, elev * 3.2 - ts * 0.2);
    float warp = fbm(bandCoord * 1.4 + vec2(0.0, ts * 0.3));
    float curtain = fbm(vec2(az * 4.2 + warp * 2.4, elev * 2.1 + ts * 0.18));
    float streaks = noise(vec2(az * 24.0 + warp * 4.0, elev * 4.5));

    float bandMask = smoothstep(0.06, 0.24, elev) * (1.0 - smoothstep(0.58, 0.92, elev));
    float ribbon = pow(smoothstep(0.42, 0.78, curtain * 0.68 + streaks * 0.32), 2.1);

    vec3 auroraCol = mix(uPrimary, uSecondary, smoothstep(0.32, 0.74, warp));
    col += auroraCol * ribbon * bandMask * (0.58 + 0.52 * uLoad);

    // Subtle twilight rim glow near the distant peaks.
    float rim = exp(-elev * 7.0) * (0.18 + 0.16 * (1.0 - uDayFactor));
    col += uSecondary * rim * 0.55;

    // Crimson compliance ripple across the sky when a hard block triggers.
    if (uFlare > 0.01) {
      float wave = 0.5 + 0.5 * sin(elev * 22.0 - uTime * 6.5);
      col += vec3(0.98, 0.26, 0.28) * uFlare * (0.35 + 0.35 * wave) * (0.4 + 0.6 * bandMask);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createAuroraSkyDome(): AuroraDomeHandle {
  const geometry = new THREE.SphereGeometry(48, 32, 20);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uLoad: { value: 0.45 },
      uFlare: { value: 0 },
      uDayFactor: { value: 0.55 },
      uPrimary: { value: new THREE.Color(0.18, 0.86, 0.64) },
      uSecondary: { value: new THREE.Color(0.95, 0.58, 0.28) },
    },
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "MountPlymouthAuroraSky";

  return {
    mesh,
    material,
    setSolarPalette(primary, secondary, dayFactor) {
      material.uniforms.uPrimary.value.setRGB(primary[0], primary[1], primary[2]);
      material.uniforms.uSecondary.value.setRGB(secondary[0], secondary[1], secondary[2]);
      material.uniforms.uDayFactor.value = dayFactor;
    },
    setLoadAndFlare(load, flare) {
      material.uniforms.uLoad.value = load;
      material.uniforms.uFlare.value = flare;
    },
    update(elapsed) {
      material.uniforms.uTime.value = elapsed;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
