// Uniforms, GLSL and small helpers shared by everything that lives in the water.
import * as THREE from 'three';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Frame-rate independent smoothing factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

/** Small seeded generator so the reef is the same place every visit. */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One set of uniform objects, referenced by every material.
export const uniforms = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uCausticAmt: { value: 1 },
  uCausticColor: { value: new THREE.Color('#d8fff4') },
  uTop: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uDeep: { value: new THREE.Color() },
  uShaft: { value: 1 },
  uShaftsOff: { value: 1 },
  uAir: { value: 0 }, // 1 when the camera is above the water
  uPulsePos: { value: new THREE.Vector3() },
  uPulseR: { value: 0 },
  uPulseAmp: { value: 0 },
  uPulseColor: { value: new THREE.Color('#ffe08a') },
  uPx: { value: 800 }, // pixels per world unit at distance 1
};

export const CAUSTIC_GLSL = /* glsl */ `
float caustic(vec2 p, float t) {
  vec2 q = mod(p * 6.28318, 6.28318) - 250.0;
  vec2 i = q;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = q + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(q.x / (sin(i.x + tt) / 0.005), q.y / (cos(i.y + tt) / 0.005)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return min(pow(abs(c), 8.0), 1.6);
}`;

/** World position varying, written after the regular projection chunk. */
export const WORLD_POS_GLSL = /* glsl */ `
#include <project_vertex>
{
  vec4 reefWp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    reefWp = instanceMatrix * reefWp;
  #endif
  vWPos = (modelMatrix * reefWp).xyz;
}`;

export const PULSE_GLSL = /* glsl */ `
{
  float pd = distance(vWPos, uPulsePos) - uPulseR;
  totalEmissiveRadiance += (diffuseColor.rgb * 0.9 + uPulseColor * 0.35) * exp(-pd * pd * 0.09) * uPulseAmp;
}`;

/**
 * Material for sand, rock and coral: moving caustics by day, inner glow by night,
 * sway in the current, and the wave of light that a new Radiant sends out.
 * Geometry needs an `aTip` attribute (0 at the root, 1 at the tip).
 */
export function livingMaterial({ sway = 0, glow = 0, caustic = 0.8, shade = 1, roughness = 0.75, side = THREE.FrontSide, color = '#ffffff', sand = false } = {}) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, side });
  if (sand) material.defines.REEF_SAND = '';
  const own = { uSway: { value: sway }, uGlow: { value: glow }, uCausticOwn: { value: caustic }, uShade: { value: shade } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aTip;
varying float vTip;
varying float vPhase;
varying vec3 vWPos;
uniform float uTime;
uniform float uSway;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vTip = aTip;
vPhase = 0.0;
#ifdef USE_INSTANCING
  vPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.5;
#endif
{
  float sw = aTip * aTip * uSway;
  transformed.x += (sin(uTime * 0.9 + vPhase + position.y * 0.35) + 0.4 * sin(uTime * 1.7 + vPhase * 2.0 + position.z * 3.0)) * sw;
  transformed.z += cos(uTime * 0.7 + vPhase * 1.3 + position.y * 0.3 + position.x * 3.0) * sw * 0.7;
}`)
      .replace('#include <project_vertex>', WORLD_POS_GLSL);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vTip;
varying float vPhase;
varying vec3 vWPos;
uniform float uTime, uNight, uGlow, uCausticAmt, uCausticOwn, uShade, uPulseR, uPulseAmp;
uniform vec3 uCausticColor, uPulsePos, uPulseColor;
${CAUSTIC_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef REEF_SAND
  float warp = sin(vWPos.x * 0.31 + sin(vWPos.z * 0.23) * 2.0) * 1.6 + sin(vWPos.z * 0.57) * 0.7;
  float ripple = sin(vWPos.z * 3.1 + vWPos.x * 0.9 + warp * 2.2);
  float grain = fract(sin(dot(floor(vWPos.xz * 22.0), vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb *= 0.9 + ripple * 0.075 + grain * 0.09;
#else
  diffuseColor.rgb *= mix(1.0, mix(0.42, 1.12, vTip), uShade);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + 0.4, pow(vTip, 5.0) * 0.6 * uShade);
#endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float ca = caustic(vWPos.xz * 0.085 + vWPos.y * 0.03, uTime * 0.5);
  float high = clamp(vWPos.y / 18.0 * 0.6 + 0.6, 0.0, 1.0);
  float haze = smoothstep(75.0, 20.0, length(vViewPosition));
  totalEmissiveRadiance += diffuseColor.rgb * uCausticColor * ca * uCausticAmt * uCausticOwn * high * haze;
  float breath = 0.75 + 0.25 * sin(uTime * 0.8 + vPhase);
  totalEmissiveRadiance += diffuseColor.rgb * uGlow * uNight * (0.12 + vTip * vTip * 1.5) * breath;
}
${PULSE_GLSL}`);
  };
  return material;
}

/** Soft round sprite texture drawn on a canvas. */
export function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
