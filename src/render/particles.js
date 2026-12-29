// Bubbles, sparks and drifting motes. One pooled point cloud for events, one shader-driven cloud for motes.
import * as THREE from 'three';
import { WORLD } from '../game/config.js';
import { uniforms } from './shared.js';

const MAX = 1100;
const GLOW = 0;
const BUBBLE = 1;
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export function createParticles(scene, { vents, detail = 1 }) {
  // ---------- pooled particles ----------
  const pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const tint = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const kindSize = new THREE.BufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', pos);
  geometry.setAttribute('aTint', tint);
  geometry.setAttribute('aKind', kindSize);
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms,
    vertexShader: `attribute vec4 aTint; attribute vec2 aKind; varying vec4 vTint; varying float vKind; uniform float uPx;
void main(){ vTint = aTint; vKind = aKind.x; vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vTint.a *= exp(-mv.z * mv.z * 0.00025) * smoothstep(0.6, 2.0, -mv.z);
  gl_PointSize = aKind.y * uPx / max(0.6, -mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec4 vTint; varying float vKind;
void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
  float a;
  if (vKind > 0.5) {
    a = smoothstep(0.62, 0.92, d) * (1.0 - smoothstep(0.92, 1.0, d)) * 0.7 + 0.07;
    a += (1.0 - smoothstep(0.0, 0.26, length(p - vec2(-0.36, -0.4)))) * 0.95;
  } else { a = pow(1.0 - d, 2.0) + (1.0 - smoothstep(0.0, 0.3, d)) * 0.7; }
  gl_FragColor = vec4(vTint.rgb * a * vTint.a, a * vTint.a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 7;
  scene.add(points);

  const pool = [];
  const color = new THREE.Color();

  function add(kind, x, y, z, vx, vy, vz, size, life, c, drag = 1.6) {
    if (pool.length >= MAX) return;
    color.set(c);
    pool.push({ kind, x, y, z, vx, vy, vz, size, life, age: 0, r: color.r, g: color.g, b: color.b, drag, sway: Math.random() * 6.28 });
  }

  function spray(n, p, c, { speed = 2, size = 0.3, life = 1, lift = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const u = rand(-1, 1);
      const r = Math.sqrt(1 - u * u);
      const s = speed * rand(0.35, 1);
      add(GLOW, p.x, p.y, p.z, Math.cos(a) * r * s, u * s + lift, Math.sin(a) * r * s, size * rand(0.5, 1.2), life * rand(0.6, 1.2), Array.isArray(c) ? c[i % c.length] : c);
    }
  }
  function bubbles(n, p, spread = 0.4, size = 0.16) {
    for (let i = 0; i < n; i++) add(BUBBLE, p.x + rand(-spread, spread), p.y + rand(-spread, spread) * 0.5, p.z + rand(-spread, spread), rand(-0.3, 0.3), rand(0.9, 2.1), rand(-0.3, 0.3), size * rand(0.4, 1.5), rand(3, 8), '#d6fbff', 0);
  }

  // ---------- motes: marine snow by day, living sparks by night ----------
  const motes = Math.round(900 * detail);
  const motePos = new Float32Array(motes * 3);
  const moteSeed = new Float32Array(motes);
  for (let i = 0; i < motes; i++) {
    motePos.set([rand(-42, 42), rand(0.5, WORLD.ceiling - 0.5), rand(-32, 38)], i * 3);
    moteSeed[i] = Math.random();
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeed, 1));
  const moteCloud = new THREE.Points(moteGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms,
    vertexShader: `attribute float aSeed; varying float vA; varying vec3 vC; uniform float uTime, uPx, uNight;
void main(){ vec3 p = position; float s = aSeed * 6.283;
  p.x += sin(uTime * 0.13 + s * 3.0) * 1.8 + sin(uTime * 0.31 + s * 7.0) * 0.4;
  p.y += sin(uTime * 0.17 + s * 5.0) * 1.1;
  p.z += cos(uTime * 0.11 + s * 4.0) * 1.8;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float blink = pow(0.5 + 0.5 * sin(uTime * (0.5 + aSeed) + s * 9.0), 3.0);
  vA = mix(0.2, 0.18 + blink * 0.95, uNight) * smoothstep(1.0, 4.0, -mv.z) * exp(-mv.z * mv.z * 0.0004);
  vC = mix(vec3(0.85, 1.0, 0.95), mix(vec3(0.2, 1.0, 0.85), vec3(0.45, 0.6, 1.0), step(0.6, aSeed)), uNight);
  gl_PointSize = (0.05 + aSeed * 0.07 + uNight * 0.05) * uPx / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.5) * vA; gl_FragColor = vec4(vC * a, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  }));
  moteCloud.frustumCulled = false;
  moteCloud.renderOrder = 5;
  scene.add(moteCloud);

  const ventClock = vents.map(() => rand(0, 3));

  return {
    sparkle(x, y, z, c, size = 0.25) {
      add(GLOW, x + rand(-0.2, 0.2), y + rand(-0.2, 0.2), z + rand(-0.2, 0.2), rand(-0.15, 0.15), rand(-0.1, 0.25), rand(-0.15, 0.15), size * rand(0.4, 1), rand(0.8, 1.9), c);
    },
    splash(x, z) {
      const p = { x, y: WORLD.ceiling - 0.8, z };
      bubbles(9, p, 0.9, 0.14);
      spray(10, p, ['#fff3c4', '#ffb27a'], { speed: 1.6, size: 0.28, life: 1 });
    },
    burst(type, p, c) {
      if (type === 'eat') spray(4, p, c ?? '#fff0a8', { speed: 1.1, size: 0.2, life: 0.55 });
      else if (type === 'pearl') spray(40, p, ['#ffffff', '#ffd1ea', '#c9f2ff'], { speed: 3.2, size: 0.42, life: 1.5 });
      else if (type === 'hatch') { spray(16, p, [c ?? '#ffd9a8', '#fff2dc'], { speed: 1.7, size: 0.28, life: 1, lift: 0.5 }); bubbles(6, p); }
      else if (type === 'birth') spray(18, p, ['#ffb3c7', '#ffe0b8'], { speed: 1.2, size: 0.32, life: 1.4, lift: 0.4 });
      else if (type === 'evolve') { spray(34, p, [c ?? '#ffe08a', '#fff6d8'], { speed: 3.1, size: 0.38, life: 1.3 }); bubbles(5, p); }
      else if (type === 'radiant') { spray(170, p, ['#ffe27a', '#ff8fb8', '#8ff7e4', '#fff8e0'], { speed: 7.5, size: 0.6, life: 2.6 }); bubbles(24, p, 1.4, 0.24); }
      else if (type === 'death') { spray(12, p, ['#b9c9ff', '#e8edff'], { speed: 0.7, size: 0.34, life: 2, lift: 0.8 }); bubbles(4, p); }
      else if (type === 'attack') { bubbles(34, p, 1.1, 0.26); spray(16, p, ['#ff6a5a', '#ffd2c2'], { speed: 3.4, size: 0.32, life: 0.8 }); }
    },
    clear() { pool.length = 0; },
    update(dt) {
      const night = uniforms.uNight.value;
      vents.forEach((v, i) => {
        ventClock[i] -= dt;
        if (ventClock[i] < 0) {
          bubbles(1 + Math.floor(Math.random() * 3), v, 0.25, 0.17);
          ventClock[i] = Math.random() < 0.15 ? rand(2, 5) : rand(0.12, 0.5);
        }
      });
      let n = 0;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        p.age += dt;
        if (p.age >= p.life || (p.kind === BUBBLE && p.y > WORLD.ceiling - 0.15)) continue;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vz *= k;
        p.vy *= k;
        if (p.kind === BUBBLE) {
          p.vx = Math.sin(p.age * 3.2 + p.sway) * 0.35;
          p.vz = Math.cos(p.age * 2.7 + p.sway) * 0.35;
        }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const t = p.age / p.life;
        const fade = Math.min(1, p.age * 9) * (p.kind === BUBBLE ? Math.min(1, (1 - t) * 5) * (0.75 - night * 0.3) : (1 - t) * (1 - t) * 0.9);
        pos.setXYZ(n, p.x, p.y, p.z);
        tint.setXYZW(n, p.r, p.g, p.b, fade);
        kindSize.setXY(n, p.kind, p.size);
        pool[n++] = p;
      }
      pool.length = n;
      geometry.setDrawRange(0, n);
      pos.needsUpdate = tint.needsUpdate = kindSize.needsUpdate = true;
    },
  };
}
