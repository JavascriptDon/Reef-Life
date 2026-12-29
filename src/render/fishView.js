// Every fish in the reef is drawn in a single instanced call.
// Each life stage is a full body shape with the same vertex layout; the shapes are stored in a
// float texture and blended in the vertex shader, so evolving is a true morph rather than a swap.
import * as THREE from 'three';
import { STAGES } from '../game/config.js';
import { uniforms, clamp, lerp, damp, radialTexture, CAUSTIC_GLSL, WORLD_POS_GLSL, PULSE_GLSL } from './shared.js';
import { seabedHeight } from './world.js';

const CAPACITY = 96;
/** World length of a fish body relative to its simulated size. */
export const BODY_SCALE = 1.75;
export const fishScale = (stage, traits) => STAGES[stage].size * traits.size * BODY_SCALE;

// Body is 1 unit long, nose at +z. Index 0 is Fry, 4 is Radiant.
const SHAPES = [
  { h: 0.125, w: 0.1, peak: 0.52, round: 0.72, ped: 0.012, eye: 0.062, dorsal: [0.03, 0.02], anal: 0.015, crest: 0.004, tail: { len: 0.2, spread: 0.5, fork: -0.1, sag: 0 }, pec: 0.1, ribbon: 0.02 },
  { h: 0.2, w: 0.115, peak: 0.6, round: 0.8, ped: 0.028, eye: 0.05, dorsal: [0.12, 0.08], anal: 0.07, crest: 0.006, tail: { len: 0.32, spread: 0.72, fork: 0.35, sag: 0 }, pec: 0.2, ribbon: 0.1 },
  { h: 0.3, w: 0.13, peak: 0.66, round: 0.86, ped: 0.04, eye: 0.042, dorsal: [0.24, 0.2], anal: 0.18, crest: 0.012, tail: { len: 0.44, spread: 0.86, fork: 0.42, sag: 0.02 }, pec: 0.27, ribbon: 0.28 },
  { h: 0.325, w: 0.155, peak: 0.6, round: 0.78, ped: 0.048, eye: 0.037, dorsal: [0.33, 0.42], anal: 0.28, crest: 0.2, tail: { len: 0.68, spread: 0.92, fork: 0.62, sag: 0.05 }, pec: 0.36, ribbon: 0.55 },
  { h: 0.285, w: 0.14, peak: 0.6, round: 0.8, ped: 0.042, eye: 0.036, dorsal: [0.42, 0.7], anal: 0.42, crest: 0.34, tail: { len: 1.05, spread: 0.98, fork: 0.5, sag: 0.13 }, pec: 0.52, ribbon: 1.05 },
  // Skyfin: a lean flyer whose side fins have become wings.
  { h: 0.25, w: 0.14, peak: 0.6, round: 0.82, ped: 0.04, eye: 0.036, dorsal: [0.24, 0.45], anal: 0.16, crest: 0.26, tail: { len: 0.75, spread: 0.95, fork: 0.7, sag: 0.02 }, pec: 1.25, ribbon: 0.5, wing: 1 },
];

const BODY = 0, FIN = 1, EYE = 2, PEC = 3, TAIL = 4;

function buildShape(S) {
  const pos = [];
  const root = [];
  const info = [];
  const index = [];
  const half = (u, size) => Math.max(0.004, size * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, S.peak))), S.round) * (1 - u * 0.25) + S.ped * u);
  const height = (u) => half(u, S.h);
  const width = (u) => half(u, S.w);

  // Body tube
  const rings = 22;
  const sides = 14;
  for (let i = 0; i < rings; i++) {
    const u = Math.pow(i / (rings - 1), 1.25);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const p = [Math.cos(a) * width(u), Math.sin(a) * height(u), 0.5 - u];
      pos.push(...p);
      root.push(...p);
      info.push(BODY, u, Math.sin(a) * 0.5 + 0.5, Math.cos(a));
      if (i < rings - 1) {
        const k = (j + 1) % sides;
        const A = i * sides + j, B = i * sides + k, Cc = A + sides, D = B + sides;
        index.push(A, Cc, B, B, Cc, D);
      }
    }
  }

  const sheet = (part, nu, nv, fn) => {
    const o = pos.length / 3;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const u = i / (nu - 1);
        const v = j / (nv - 1);
        pos.push(...fn(u, v));
        root.push(...fn(u, 0));
        info.push(part, u, v, 0);
        if (i < nu - 1 && j < nv - 1) {
          const a = o + j * nu + i;
          index.push(a, a + 1, a + nu, a + 1, a + nu + 1, a + nu);
        }
      }
    }
  };

  const [dh, sweep] = S.dorsal;
  // Dorsal: rises quickly, then trails back; the edge is scalloped along its rays.
  sheet(FIN, 14, 5, (u, v) => {
    const b = 0.24 + u * 0.62;
    const s = Math.pow(Math.sin(Math.PI * clamp(0.1 + u * 0.86, 0, 1)), 0.6) * (0.9 + 0.1 * Math.cos(u * 40));
    return [0, height(b) * 0.88 + v * dh * s, 0.5 - b - v * sweep * (0.35 + u * 0.65) * s];
  });
  sheet(FIN, 10, 4, (u, v) => {
    const b = 0.56 + u * 0.32;
    const s = Math.pow(Math.sin(Math.PI * clamp(0.14 + u * 0.8, 0, 1)), 0.7);
    return [0, -height(b) * 0.88 - v * S.anal * s, 0.5 - b - v * S.anal * 1.25 * s];
  });
  // Crest: a crown of tall rays behind the eyes.
  sheet(FIN, 9, 4, (u, v) => {
    const b = 0.1 + u * 0.18;
    const s = 0.72 + 0.28 * Math.cos(u * Math.PI * 8);
    return [0, height(b) * 0.85 + v * S.crest * s, 0.5 - b - v * S.crest * (0.4 + u * 0.9)];
  });
  sheet(TAIL, 15, 8, (u, v) => {
    const e = u * 2 - 1;
    const th = e * S.tail.spread;
    const r = S.tail.len * (1 - S.tail.fork * (1 - Math.pow(Math.abs(e), 1.3))) * (0.97 + 0.03 * Math.cos(u * 60));
    return [0, e * S.ped * 0.8 + Math.sin(th) * r * v - S.tail.sag * v * v, -0.485 - Math.cos(th) * r * v];
  });
  for (const side of [1, -1]) {
    sheet(PEC, 7, 4, (u, v) => {
      const b = 0.36;
      const f = S.pec * (0.65 + 0.35 * Math.sin(Math.PI * (0.2 + u * 0.7)));
      const spread = S.wing ? 1.05 : 0.62;
      const droop = S.wing ? -0.08 : 0.25;
      return [side * (width(b) * 0.9 + v * f * spread), -height(b) * 0.2 + (u - 0.5) * (0.04 + v * f * (S.wing ? 0.18 : 0.75)) - v * f * droop, 0.5 - b - v * f * (S.wing ? 0.3 : 0.72) - (0.5 - u) * v * f * (S.wing ? 0.75 : 0.2)];
    });
  }
  for (const side of [1, -1]) {
    sheet(FIN, 3, 9, (u, v) => {
      const b = 0.42;
      const r = S.ribbon;
      return [side * (0.025 + v * 0.07), -height(b) * 0.88 - Math.sin(v * 1.9) * r * 0.36, 0.5 - b - v * r + (u - 0.5) * 0.07 * (1 - v * 0.75)];
    });
  }
  // Eyes
  const eu = 0.15;
  for (const side of [1, -1]) {
    const o = pos.length / 3;
    const cx = side * (width(eu) - S.eye * 0.35);
    const cy = height(eu) * 0.28;
    for (let j = 0; j <= 6; j++) {
      for (let i = 0; i <= 8; i++) {
        const phi = (j / 6) * Math.PI;
        const th = (i / 8) * Math.PI * 2;
        // Pole points outwards, so rings of latitude become iris and pupil.
        const nx = Math.cos(phi) * side, ny = Math.sin(phi) * Math.cos(th), nz = Math.sin(phi) * Math.sin(th);
        const p = [cx + nx * S.eye * 0.8, cy + ny * S.eye, 0.5 - eu + nz * S.eye];
        pos.push(...p);
        root.push(...p);
        info.push(EYE, ny, Math.cos(phi), 0);
        if (i < 8 && j < 6) {
          const a = o + j * 9 + i;
          index.push(a, a + 1, a + 9, a + 1, a + 10, a + 9);
        }
      }
    }
  }
  return { pos, root, info, index };
}

function buildGeometry() {
  const shapes = SHAPES.map(buildShape);
  const count = shapes[0].pos.length / 3;
  const rows = shapes.length * 3;
  const data = new Float32Array(count * rows * 4);
  const write = (row, src) => {
    for (let i = 0; i < count; i++) {
      const o = (row * count + i) * 4;
      data[o] = src[i * 3];
      data[o + 1] = src[i * 3 + 1];
      data[o + 2] = src[i * 3 + 2];
    }
  };
  shapes.forEach((s, k) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
    g.setIndex(s.index);
    g.computeVertexNormals();
    write(k * 3, s.pos);
    write(k * 3 + 1, g.attributes.normal.array);
    write(k * 3 + 2, s.root);
    g.dispose();
  });
  const morph = new THREE.DataTexture(data, count, rows, THREE.RGBAFormat, THREE.FloatType);
  morph.needsUpdate = true;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shapes[2].pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aInfo', new THREE.Float32BufferAttribute(shapes[0].info, 4));
  geometry.setIndex(shapes[0].index);
  return { geometry, morph };
}

function fishMaterial(morph) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.05, side: THREE.DoubleSide, transparent: true });
  material.forceSinglePass = true;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uMorph: { value: morph } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aInfo;
attribute vec3 iColA;
attribute vec3 iColB;
attribute vec4 iParams; // stage 0..4, fin length, pattern, glow
attribute vec4 iSwim;   // phase, amplitude, bend, flash
uniform highp sampler2D uMorph;
varying vec4 vInfo;
varying vec3 vColA, vColB, vWPos;
varying vec4 vPar;
varying float vFlash;
vec3 shapeAt(int row) {
  int a = int(floor(iParams.x));
  int b = min(a + 1, 5);
  return mix(texelFetch(uMorph, ivec2(gl_VertexID, a * 3 + row), 0).xyz, texelFetch(uMorph, ivec2(gl_VertexID, b * 3 + row), 0).xyz, fract(iParams.x));
}`)
      .replace('#include <beginnormal_vertex>', `
vec3 fishP = shapeAt(0);
vec3 fishRoot = shapeAt(2);
vec3 objectNormal = normalize(shapeAt(1) + vec3(0.0, 1e-5, 0.0));
float isFin = step(0.5, aInfo.x) * (1.0 - step(1.5, aInfo.x)) + step(2.5, aInfo.x);
float isPec = step(2.5, aInfo.x) * (1.0 - step(3.5, aInfo.x));
fishP = mix(fishP, fishRoot + (fishP - fishRoot) * iParams.y, isFin);
// Fins ripple, paddles row.
fishP.x += isFin * (1.0 - isPec) * sin(iSwim.x * 0.8 - aInfo.z * 3.2 + aInfo.y * 5.0) * aInfo.z * 0.045 * iParams.y;
fishP.y += isPec * sin(iSwim.x * 0.55) * aInfo.z * mix(0.11, 0.5, smoothstep(4.0, 5.0, iParams.x));
fishP.z += isPec * cos(iSwim.x * 0.55) * aInfo.z * 0.05;
// The wave that travels from head to tail.
float along = clamp(0.5 - fishP.z, 0.0, 2.4);
// Growth of the swing levels off, so long tails do not whip from side to side.
float reach = min(along, 1.0);
float env = iSwim.y * (0.08 + reach * reach * 0.6);
float wave = iSwim.x - along * 4.4;
float slope = -(env * cos(wave) * -4.4 + iSwim.y * reach * 1.2 * step(along, 1.0) * sin(wave)) - iSwim.z * along * 1.4;
fishP.x += env * sin(wave) + iSwim.z * reach * along * 0.7;
objectNormal = normalize(vec3(objectNormal.x, objectNormal.y, objectNormal.z - slope * objectNormal.x));`)
      .replace('#include <begin_vertex>', `vec3 transformed = fishP;
vInfo = aInfo; vColA = iColA; vColB = iColB; vPar = iParams; vFlash = iSwim.w;`)
      .replace('#include <project_vertex>', WORLD_POS_GLSL);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vInfo;
varying vec3 vColA, vColB, vWPos;
varying vec4 vPar;
varying float vFlash;
uniform float uTime, uNight, uCausticAmt, uPulseR, uPulseAmp;
uniform vec3 uCausticColor, uPulsePos, uPulseColor;
float fishGlow = 0.0;
${CAUSTIC_GLSL}
float hash2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float part = vInfo.x, u = vInfo.y, v = vInfo.z;
  float grown = smoothstep(0.1, 1.6, vPar.x);
  float royal = smoothstep(2.4, 4.0, vPar.x);
  vec3 c;
  if (part < 0.5) {
    float back = smoothstep(0.6, 1.0, v);
    vec3 belly = mix(vColA, vec3(1.0, 0.94, 0.84), 0.62);
    c = mix(belly, vColA, smoothstep(0.08, 0.46, v));
    c = mix(c, vColA * vColA * 0.75, back * 0.8);
    float p = 0.0;
    if (vPar.z > 1.5) {
      vec2 g = vec2(u * 13.0, v * 6.5);
      vec2 cell = floor(g);
      vec2 o = vec2(hash2(cell), hash2(cell + 7.0)) * 0.5 + 0.25;
      p = 1.0 - smoothstep(0.24, 0.33, length(fract(g) - o) / (0.65 + 0.6 * hash2(cell + 3.0)));
      p *= smoothstep(0.16, 0.26, u);
    } else if (vPar.z > 0.5) {
      p = smoothstep(0.1, 0.4, sin(u * 27.0 + sin(v * 4.0) * 0.8 + 0.6)) * smoothstep(0.16, 0.22, u);
    }
    c = mix(c, vColB, p * grown * 0.92);
    // A gill line, a mask on older fish, and a fine lattice of scales.
    c *= 1.0 - 0.3 * grown * (1.0 - smoothstep(0.0, 0.014, abs(u - 0.25 - 0.05 * sin(v * 3.1416)))) * step(0.22, v) * step(v, 0.78);
    c = mix(c, vColB, royal * (1.0 - smoothstep(0.03, 0.17, u)) * 0.75);
    c *= 0.93 + 0.11 * grown * sin(u * 120.0 + v * 6.0) * sin(v * 60.0 - u * 20.0);
    float lateral = 1.0 - smoothstep(0.0, 0.035, abs(v - 0.55 - 0.05 * sin(u * 5.0)));
    fishGlow = p * 0.6 + lateral * 0.9 * step(0.24, u) + 0.12;
    diffuseColor.a = mix(0.72, 1.0, grown);
  } else if (part > 1.5 && part < 2.5) {
    float ring = v;
    c = mix(vec3(0.96, 0.9, 0.72), mix(vColB, vec3(1.0, 0.8, 0.25), 0.5), smoothstep(0.45, 0.6, ring));
    c = mix(c, vec3(0.012, 0.02, 0.05), smoothstep(0.7, 0.76, ring));
    fishGlow = 0.05 * (1.0 - smoothstep(0.7, 0.76, ring));
  } else {
    c = mix(vColA, vColB, smoothstep(0.0, 0.45, v));
    float rays = 0.5 + 0.5 * sin(u * 75.0);
    c *= 0.78 + 0.3 * rays;
    c = mix(c, vec3(1.0, 0.96, 0.88), smoothstep(0.88, 1.0, v) * 0.55 * grown);
    float bands = part > 3.5 ? smoothstep(0.2, 0.7, sin(v * 15.0)) * step(0.5, vPar.z) * 0.35 : 0.0;
    c = mix(c, vColA, bands);
    fishGlow = 0.18 + v * 0.75 + rays * 0.12;
    diffuseColor.a = mix(0.95, 0.58, smoothstep(0.1, 0.95, v)) * mix(0.75, 1.0, grown);
  }
  diffuseColor.rgb = c;
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 viewN = normalize(vViewPosition);
  float rim = pow(1.0 - abs(dot(normal, viewN)), 2.6);
  float ca = caustic(vWPos.xz * 0.12 + vWPos.y * 0.05, uTime * 0.5);
  totalEmissiveRadiance += diffuseColor.rgb * (0.16 + 0.12 * uNight);
  totalEmissiveRadiance += diffuseColor.rgb * uCausticColor * ca * uCausticAmt * 0.55 * smoothstep(-0.2, 0.8, normal.y);
  totalEmissiveRadiance += mix(vColB, vec3(0.7, 0.95, 1.0), 0.35) * rim * 0.42;
  float royal = smoothstep(3.0, 4.0, vPar.x);
  float flow = mix(1.0, 0.55 + 0.75 * pow(0.5 + 0.5 * sin((vInfo.y + vInfo.z * 0.6) * 9.0 - uTime * 2.4), 2.0), royal);
  vec3 lightCol = mix(mix(vColB, vColA, 0.35), vec3(1.0, 0.9, 0.62), royal * 0.3);
  totalEmissiveRadiance += lightCol * fishGlow * vPar.w * flow * (0.5 + uNight * 1.25);
  totalEmissiveRadiance += (vec3(1.0, 0.93, 0.75) * 0.7 + vColB) * vFlash * (0.5 + rim);
}
${PULSE_GLSL}`);
  };
  return material;
}

const GLOW_BY_STAGE = [0.1, 0.14, 0.24, 0.6, 1.25, 0.45];

export function createFishView(scene) {
  const { geometry, morph } = buildGeometry();
  const attr = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const colA = attr('iColA', 3);
  const colB = attr('iColB', 3);
  const params = attr('iParams', 4);
  const swim = attr('iSwim', 4);
  const mesh = new THREE.InstancedMesh(geometry, fishMaterial(morph), CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.count = 0;
  scene.add(mesh);

  // Soft shadows on the sand keep fish anchored in the space.
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#0b2347', map: radialTexture([[0, 'rgba(255,255,255,0.55)'], [0.5, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]), transparent: true, depthWrite: false }),
    CAPACITY,
  );
  shadows.frustumCulled = false;
  shadows.renderOrder = 1;
  shadows.count = 0;
  scene.add(shadows);

  // Halos around fish old enough to glow.
  const haloGeo = new THREE.BufferGeometry();
  const haloPos = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const haloCol = new THREE.BufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(THREE.DynamicDrawUsage);
  haloGeo.setAttribute('position', haloPos);
  haloGeo.setAttribute('aCol', haloCol);
  const halos = new THREE.Points(haloGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms,
    vertexShader: `attribute vec4 aCol; varying vec3 vC; uniform float uPx; void main(){ vC = aCol.rgb; vec4 mv = modelViewMatrix * vec4(position, 1.0); vC *= exp(-mv.z * mv.z * 0.0003); gl_PointSize = aCol.a * uPx / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.4); gl_FragColor = vec4(vC * a, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  halos.frustumCulled = false;
  halos.renderOrder = 2;
  scene.add(halos);

  // Two lamps are lent to the brightest fish.
  const lamps = [0, 1].map(() => {
    const l = new THREE.PointLight('#ffd98a', 0, 15, 1.6);
    scene.add(l);
    return l;
  });

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1, 64),
    new THREE.MeshBasicMaterial({ color: '#fff1c9', transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false }),
  );
  ring.visible = false;
  ring.renderOrder = 9;
  scene.add(ring);

  const views = new Map();
  const causes = new Map();
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  const pale = new THREE.Color('#9fb0b8');
  const col = new THREE.Color();

  function makeView(fish) {
    const v = fish.velocity;
    const body = new THREE.Color().setHSL(fish.traits.hue, 0.9, 0.55);
    // Accents that land on the body hue would vanish, so nudge them to a neighbouring colour.
    let accent = fish.traits.accentHue;
    const gap = Math.abs(((accent - fish.traits.hue + 1.5) % 1) - 0.5);
    if (gap < 0.1) accent = (accent + 0.16) % 1;
    return {
      fish, x: fish.position.x, y: fish.position.y, z: fish.position.z,
      stage: fish.stage - 1, scale: 0, yaw: Math.atan2(v.x, v.z), pitch: 0, bank: 0, bend: 0,
      phase: Math.random() * 6, amp: 0.1, flash: 0, gulp: 0, tone: 0, dying: 0,
      colA: body, colB: new THREE.Color().setHSL(accent, 0.95, 0.6),
    };
  }

  return {
    clear() {
      views.clear();
      causes.clear();
    },
    onEat(id) { const v = views.get(id); if (v) v.gulp = 1; },
    onEvolve(id) { const v = views.get(id); if (v) v.flash = 1; },
    onDeath(id, cause) { causes.set(id, cause); },
    /** Accent colour of a fish, for particles. */
    accentOf(id) { return views.get(id)?.colB ?? null; },
    /** Calls back with each glowing fish so it can shed light behind it. */
    eachGlowing(fn) {
      for (const v of views.values()) if (!v.dying && v.fish.stage >= 4) fn(v, v.fish.stage >= 5);
    },

    /** dt drives animation (0 while paused); swimDt follows game speed. */
    update(fishList, dt, swimDt, camera, selectedId) {
      const alive = new Set();
      for (const fish of fishList) {
        if (fish.stage === 0) continue;
        alive.add(fish.id);
        if (!views.has(fish.id)) views.set(fish.id, makeView(fish));
      }
      let n = 0;
      let h = 0;
      let lampIndex = 0;
      lamps.forEach((l) => { l.intensity = 0; });
      ring.visible = false;

      for (const [id, v] of views) {
        const f = v.fish;
        if (!alive.has(id)) {
          if (!v.dying) v.dying = causes.get(id) === 'shark' ? 0.86 : 0.0001;
          causes.delete(id);
          v.dying += dt / 2.2;
          v.y += dt * 0.55;
          v.amp *= 1 - damp(3, dt);
          v.bank = lerp(v.bank, Math.PI * 0.9, damp(1.6, dt));
          if (v.dying >= 1) {
            views.delete(id);
            continue;
          }
        } else if (dt > 0) {
          v.x = f.position.x;
          v.y = f.position.y;
          v.z = f.position.z;
          const s = f.velocity;
          const flat = Math.hypot(s.x, s.z);
          const speed = Math.hypot(flat, s.y);
          const steps = Math.max(dt, swimDt);
          if (flat > 0.05) {
            let turn = Math.atan2(s.x, s.z) - v.yaw;
            turn = Math.atan2(Math.sin(turn), Math.cos(turn));
            const move = turn * damp(f.fleeing ? 9 : 5, steps);
            v.yaw += move;
            const rate = clamp(move / Math.max(steps, 0.001), -3, 3);
            v.bank = lerp(v.bank, -rate * 0.24, damp(4, steps));
            v.bend = lerp(v.bend, rate * 0.09, damp(5, steps));
          }
          v.pitch = lerp(v.pitch, clamp(Math.atan2(s.y, Math.max(flat, 0.4)), -0.7, 0.7), damp(4, steps));
          const small = 1 / Math.sqrt(STAGES[f.stage].size);
          v.phase += swimDt * (2.2 + speed * 1.5) * small;
          v.amp = lerp(v.amp, clamp(0.045 + speed * 0.018, 0.045, 0.12), damp(4, steps));
        }

        const target = f.stage - 1;
        if (v.stage < target) v.stage = Math.min(target, v.stage + dt * Math.max(0.7, target - v.stage) * 0.9);
        const goal = fishScale(f.stage, f.traits);
        v.scale = lerp(v.scale, goal, damp(2.4, dt));
        v.flash *= 1 - damp(1.5, dt);
        v.gulp *= 1 - damp(6, dt);
        v.tone = lerp(v.tone, clamp((30 - f.energy) / 30, 0, 1) * 0.72, damp(2, dt));

        const fade = v.dying ? Math.pow(1 - v.dying, 0.7) : 1;
        const size = v.scale * fade * (1 + v.flash * 0.16 + v.gulp * 0.09);
        dummy.position.set(v.x, v.y, v.z);
        dummy.rotation.set(-v.pitch, v.yaw, v.bank);
        dummy.scale.setScalar(Math.max(0.001, size));
        dummy.updateMatrix();
        if (n < CAPACITY) {
          mesh.setMatrixAt(n, dummy.matrix);
          col.copy(v.colA).lerp(pale, v.tone);
          colA.setXYZ(n, col.r, col.g, col.b);
          col.copy(v.colB).lerp(pale, v.tone);
          colB.setXYZ(n, col.r, col.g, col.b);
          const lo = Math.floor(v.stage);
          const glow = lerp(GLOW_BY_STAGE[lo], GLOW_BY_STAGE[Math.min(5, lo + 1)], v.stage - lo) * fade * (1 - v.tone * 0.5);
          params.setXYZW(n, clamp(v.stage, 0, 5), f.traits.finLength, f.traits.pattern, glow);
          swim.setXYZW(n, v.phase, v.amp, v.bend, v.flash);

          const ground = seabedHeight(v.x, v.z) + 0.09;
          const lift = clamp((v.y - ground) / 16, 0, 1);
          dummy.position.set(v.x, ground, v.z);
          dummy.rotation.set(0, v.yaw, 0);
          const sh = size * (1 - lift * 0.55);
          dummy.scale.set(sh * 0.7, 1, sh * 1.35);
          dummy.updateMatrix();
          shadows.setMatrixAt(n, dummy.matrix);

          const aura = Math.max(v.flash * 1.1, clamp(v.stage - 2, 0, 2) * 0.16) * fade * (0.55 + uniforms.uNight.value * 0.6);
          if (aura > 0.02) {
            haloPos.setXYZ(h, v.x, v.y, v.z);
            haloCol.setXYZW(h, col.r * aura, col.g * aura, col.b * aura, size * (2.6 + v.flash * 1.5));
            h++;
          }
          if (f.stage >= 5 && !v.dying && lampIndex < lamps.length) {
            const lamp = lamps[lampIndex++];
            lamp.position.set(v.x, v.y, v.z);
            lamp.color.copy(col).lerp(pale.set('#ffe3a0'), 0.4);
            pale.set('#9fb0b8');
            lamp.intensity = 12 + uniforms.uNight.value * 30;
          }
          n++;
        }
      }

      const chosen = selectedId == null ? null : fishList.find((f) => f.id === selectedId);
      if (chosen) {
        ring.visible = true;
        ring.position.set(chosen.position.x, chosen.position.y, chosen.position.z);
        ring.quaternion.copy(camera.quaternion);
        ring.scale.setScalar(Math.max(0.9, fishScale(chosen.stage, chosen.traits) * 0.85) * (1 + Math.sin(uniforms.uTime.value * 2.4) * 0.025));
      }

      mesh.count = n;
      shadows.count = n;
      haloGeo.setDrawRange(0, h);
      for (const a of [mesh.instanceMatrix, shadows.instanceMatrix, colA, colB, params, swim, haloPos, haloCol]) a.needsUpdate = true;
    },
  };
}
