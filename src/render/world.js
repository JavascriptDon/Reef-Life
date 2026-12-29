// The place itself: seabed, rock, coral gardens, kelp, the water surface, shafts of light, day and night.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { WORLD } from '../game/config.js';
import { uniforms, livingMaterial, seeded, clamp, lerp, damp, CAUSTIC_GLSL } from './shared.js';

const noise = new ImprovedNoise();
const UP = new THREE.Vector3(0, 1, 0);
const DAY_SECONDS = 170;

/** Seabed height. Nearly flat where fish live, climbing into slopes beyond. */
export function seabedHeight(x, z) {
  const out = Math.max(Math.abs(x) - 29, Math.abs(z) - 19, 0);
  const soft = (noise.noise(x * 0.09, 3.1, z * 0.09) - 0.35) * 0.5;
  const far = noise.noise(x * 0.055, 8.4, z * 0.055);
  return soft + Math.min(out * 0.16, 5) + Math.min(out / 14, 1) * far * 5;
}

// ---------- geometry helpers ----------

function setTip(geometry, fn) {
  const p = geometry.attributes.position;
  const tip = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) tip[i] = clamp(fn(p.getX(i), p.getY(i), p.getZ(i), i), 0, 1);
  geometry.setAttribute('aTip', new THREE.BufferAttribute(tip, 1));
  geometry.deleteAttribute('uv');
  return geometry;
}

function limb(from, to, r0, r1, sides, tip0, tip1) {
  const dir = to.clone().sub(from);
  const length = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, length, sides, 1, true);
  setTip(g, (_x, y) => lerp(tip0, tip1, y / length + 0.5));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return g;
}

function bead(at, r, tip) {
  const g = new THREE.SphereGeometry(r, 6, 5);
  setTip(g, () => tip);
  g.translate(at.x, at.y, at.z);
  return g;
}

function staghorn(rng) {
  const parts = [];
  const grow = (from, dir, length, r, depth) => {
    const to = from.clone().addScaledVector(dir, length);
    parts.push(limb(from, to, r, r * 0.72, 6, depth / 4, (depth + 1) / 4));
    if (depth === 3) {
      parts.push(bead(to, r * 0.85, 1));
      return;
    }
    const kids = depth === 0 ? 4 : 2 + (rng() > 0.55 ? 1 : 0);
    const spin = rng() * 6.28;
    for (let i = 0; i < kids; i++) {
      const a = spin + (i / kids) * 6.28;
      const d = dir.clone().multiplyScalar(0.9).add(new THREE.Vector3(Math.cos(a), 0.35, Math.sin(a)).multiplyScalar(0.75)).normalize();
      grow(to, d, length * (0.72 + rng() * 0.22), r * 0.74, depth + 1);
    }
  };
  grow(new THREE.Vector3(0, -0.1, 0), UP.clone(), 0.42, 0.12, 0);
  return mergeGeometries(parts);
}

function seaFan(rng) {
  const parts = [];
  const grow = (from, angle, length, r, depth) => {
    const bow = Math.sin(depth * 0.9) * 0.05;
    const to = new THREE.Vector3(from.x + Math.sin(angle) * length, from.y + Math.cos(angle) * length, from.z + bow);
    parts.push(limb(from, to, r, r * 0.76, 4, depth / 7, (depth + 1) / 7));
    if (depth === 6) return;
    const open = 0.26 + rng() * 0.2;
    grow(to, angle - open, length * (0.8 + rng() * 0.12), r * 0.74, depth + 1);
    grow(to, angle + open * (0.7 + rng() * 0.5), length * (0.8 + rng() * 0.12), r * 0.74, depth + 1);
  };
  grow(new THREE.Vector3(0, -0.1, 0), 0, 0.5, 0.07, 0);
  return mergeGeometries(parts);
}

function tableCoral() {
  const profile = [[0.16, -0.1], [0.12, 0.35], [0.3, 0.55], [0.9, 0.72], [1.25, 0.86], [1.22, 0.93], [0.8, 0.84], [0.02, 0.76]];
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 26);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    const k = 1 + r * 0.14 * Math.sin(a * 5) + r * 0.05 * Math.sin(a * 13);
    p.setXYZ(i, x * k, y + r * 0.09 * Math.sin(a * 3 + 1), z * k);
  }
  g.computeVertexNormals();
  return setTip(g, (x, _y, z) => Math.hypot(x, z) / 1.35);
}

function displacedBall(detail, displace, tipFn) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const tips = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const d = displace(v);
    tips.push(tipFn(v, d));
    v.multiplyScalar(d);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return setTip(g, (_x, _y, _z, i) => tips[i]);
}

const brainCoral = () => displacedBall(
  14,
  (v) => {
    const n = noise.noise(v.x * 2.4 + 5, v.y * 2.4, v.z * 2.4);
    return 0.94 + 0.055 * Math.sin(n * 34 + v.x * 4);
  },
  (v, d) => (d - 0.88) / 0.12 * 0.75 * clamp(v.y + 0.6, 0.2, 1),
);

const rock = (seed) => displacedBall(
  9,
  (v) => 1 + noise.noise(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3) * 0.55 + noise.noise(v.x * 3.6, v.y * 3.6 + seed, v.z * 3.6) * 0.2 + noise.noise(v.x * 9, v.y * 9, v.z * 9 + seed) * 0.05,
  (v) => v.y * 0.5 + 0.5,
);

function tubeSponge(rng) {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.8 + rng() * 1.1;
    const r = 0.13 + rng() * 0.09;
    const pts = [[r * 0.7, -0.1], [r * 0.85, h * 0.3], [r * 1.12, h * 0.75], [r * 1.18, h], [r * 1.02, h + 0.05], [r * 0.78, h - 0.03], [r * 0.6, h * 0.55]];
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 12);
    setTip(g, (x, y, z) => (Math.hypot(x, z) < r * 0.8 && y > h * 0.4 ? 0.1 : y / (h + 0.05)));
    const a = (i / 6) * 6.28 + rng();
    g.rotateX(Math.sin(a) * 0.22);
    g.rotateZ(-Math.cos(a) * 0.22);
    g.translate(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26);
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function anemone(rng) {
  const parts = [];
  for (let i = 0; i < 34; i++) {
    const a = i * 2.39996;
    const spread = Math.sqrt(i / 34);
    const lean = spread * 0.95;
    const base = new THREE.Vector3(Math.cos(a) * spread * 0.34, 0.12, Math.sin(a) * spread * 0.34);
    const d1 = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize();
    const mid = base.clone().addScaledVector(d1, 0.34 + rng() * 0.1);
    const end = mid.clone().add(new THREE.Vector3(Math.cos(a) * lean * 0.2, 0.3 + rng() * 0.12, Math.sin(a) * lean * 0.2));
    parts.push(limb(base, mid, 0.055, 0.045, 5, 0.2, 0.55), limb(mid, end, 0.045, 0.032, 5, 0.55, 0.92), bead(end, 0.058, 1));
  }
  const foot = new THREE.CylinderGeometry(0.42, 0.34, 0.3, 14);
  setTip(foot, () => 0.12);
  parts.push(foot);
  return mergeGeometries(parts);
}

function kelp(rng) {
  const height = 10;
  const positions = [];
  const tips = [];
  const index = [];
  const quad = (a, b, c, d, ta, tb) => {
    const o = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    tips.push(ta, ta, tb, tb);
    index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  };
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const y0 = (i / steps) * height;
    const y1 = ((i + 1) / steps) * height;
    const t0 = y0 / height;
    const t1 = y1 / height;
    quad([-0.05, y0, 0], [0.05, y0, 0], [-0.05, y1, 0], [0.05, y1, 0], t0, t1);
    if (i < 1) continue;
    for (let s = 0; s < 2; s++) {
      const a = i * 1.9 + s * Math.PI + rng() * 0.5;
      const cx = Math.cos(a), cz = Math.sin(a);
      const L = 1.35 * (1 - t0 * 0.35);
      const w = 0.2;
      const p = (k, side) => [cx * L * k - cz * side * w * Math.sin(Math.PI * (0.12 + k * 0.85)), y0 + Math.sin(k * 2.2) * 0.62, cz * L * k + cx * side * w * Math.sin(Math.PI * (0.12 + k * 0.85))];
      quad(p(0, -1), p(0, 1), p(0.5, -1), p(0.5, 1), t0, t0 + 0.03);
      quad(p(0.5, -1), p(0.5, 1), p(1, -1), p(1, 1), t0 + 0.03, t0 + 0.06);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(tips.map((t) => Math.min(1, t)), 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function grassTuft(rng) {
  const positions = [];
  const tips = [];
  const index = [];
  for (let b = 0; b < 7; b++) {
    const a = rng() * 6.28;
    const ox = Math.cos(a) * rng() * 0.22, oz = Math.sin(a) * rng() * 0.22;
    const h = 0.55 + rng() * 0.75;
    const lean = 0.18 + rng() * 0.25;
    const o = positions.length / 3;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const w = 0.045 * (1 - t * 0.9);
      const x = ox + Math.cos(a) * lean * t * t, z = oz + Math.sin(a) * lean * t * t;
      positions.push(x - Math.sin(a) * w, h * t, z + Math.cos(a) * w, x + Math.sin(a) * w, h * t, z - Math.cos(a) * w);
      tips.push(t, t);
      if (i < 4) index.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(tips, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// ---------- light over a day ----------

const C = (hex) => new THREE.Color(hex);
const NOON = { top: C('#a6fff0'), horizon: C('#189fc4'), deep: C('#0a4c86'), sun: C('#fff3cf'), sunI: 3.3, sky: C('#9ff3ff'), ground: C('#d9a77e'), hemiI: 2.1, caustic: 1.15, night: 0, shaft: 0.85 };
const DUSK = { top: C('#ffb27d'), horizon: C('#6a4fa8'), deep: C('#2b2470'), sun: C('#ff9a6b'), sunI: 2.6, sky: C('#d79cff'), ground: C('#7a4a7c'), hemiI: 1.6, caustic: 0.6, night: 0.45, shaft: 0.75 };
const NIGHT = { top: C('#3f86d6'), horizon: C('#0d2a66'), deep: C('#070f33'), sun: C('#8fb8ff'), sunI: 1.1, sky: C('#4a78d8'), ground: C('#2a2a6a'), hemiI: 1.05, caustic: 0.2, night: 1, shaft: 0.3 };
const DAWN = { top: C('#ffe0a8'), horizon: C('#3d93b5'), deep: C('#1f4c88'), sun: C('#ffd59a'), sunI: 2.6, sky: C('#ffd0c4'), ground: C('#a07a86'), hemiI: 1.7, caustic: 0.7, night: 0.25, shaft: 1 };
const KEYS = [[0, NOON], [0.24, NOON], [0.36, DUSK], [0.47, NIGHT], [0.8, NIGHT], [0.9, DAWN], [1, NOON]];

// ---------- the world ----------

export function createWorld(scene, { detail = 1 } = {}) {
  const rng = seeded(20417);
  const group = new THREE.Group();
  scene.add(group);
  scene.fog = new THREE.FogExp2('#189fc4', 0.0145);

  const sun = new THREE.DirectionalLight('#ffffff', 3);
  sun.position.set(12, 40, 14);
  const hemi = new THREE.HemisphereLight('#ffffff', '#888888', 2);
  scene.add(sun, hemi);

  // Backdrop dome and water surface share one sky function so they meet without a seam.
  const SKY = /* glsl */ `
uniform vec3 uTop, uHorizon, uDeep;
uniform float uAir, uNight, uTime;
vec3 airColor(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(mix(vec3(0.78, 0.92, 1.0), vec3(0.2, 0.52, 0.93), pow(up, 0.55)), mix(vec3(0.13, 0.17, 0.4), vec3(0.01, 0.02, 0.1), up), uNight);
  float s = max(0.0, dot(d, normalize(vec3(0.35, 0.4, -0.85))));
  c += mix(vec3(1.0, 0.85, 0.5), vec3(0.6, 0.7, 1.0), uNight) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25);
  vec2 q = d.xz / (up + 0.18);
  float cloud = sin(q.x * 1.7 + uTime * 0.03) * sin(q.y * 2.3) + 0.6 * sin(q.x * 4.1 + q.y * 3.3 + 1.7) + 0.3 * sin(q.x * 9.0 - q.y * 7.0);
  return mix(c, mix(vec3(1.0), vec3(0.2, 0.25, 0.45), uNight), smoothstep(0.45, 1.5, cloud) * smoothstep(0.02, 0.2, up));
}
vec3 skyColor(vec3 d) {
  if (uAir > 0.5) return airColor(d);
  vec3 c = mix(uHorizon, uTop, smoothstep(0.08, 1.0, d.y) * 0.75);
  return mix(c, uDeep, smoothstep(0.0, -0.55, d.y));
}`;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(150, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir; ${SKY}
void main(){ gl_FragColor = vec4(skyColor(normalize(vDir)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  group.add(dome);

  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260, 1, 1).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms,
      vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
      fragmentShader: `varying vec3 vW; ${SKY} ${CAUSTIC_GLSL}
void main(){
  vec3 ray = vW - cameraPosition;
  float dist = length(ray);
  vec2 drift = vec2(sin(vW.z * 0.21 + uTime * 0.4), cos(vW.x * 0.17 + uTime * 0.33)) * 0.9;
  float a = caustic((vW.xz + drift) * 0.045, uTime * 0.38);
  float b = caustic((vW.zx - drift) * 0.1 + 0.3, uTime * 0.5);
  float glare = exp(-length(vW.xz - vec2(6.0, -4.0)) * 0.075);
  vec3 c = mix(uHorizon, uTop, 0.42 + glare * 0.5);
  c += uTop * (a * 0.9 + b * 0.35) * (0.35 + glare * 1.3) * (1.0 - uNight * 0.45);
  c += uTop * glare * glare * 0.9;
  if (uAir > 0.5) {
    vec3 dir = normalize(ray);
    float fresnel = pow(1.0 - clamp(-dir.y, 0.0, 1.0), 3.0);
    vec3 sea = mix(vec3(0.02, 0.3, 0.52), vec3(0.01, 0.05, 0.16), uNight) + uTop * (a * 0.5 + b * 0.25) * (1.0 - uNight * 0.6);
    sea = mix(sea, airColor(vec3(dir.x, -dir.y, dir.z)), fresnel * 0.75);
    gl_FragColor = vec4(mix(airColor(vec3(dir.x, 0.0, dir.z)), sea, exp(-dist * dist * 0.00004)), mix(0.74, 1.0, fresnel));
  } else {
    gl_FragColor = vec4(mix(skyColor(normalize(ray)), c, exp(-dist * dist * 0.00042)), 1.0);
  }
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    }),
  );
  surface.position.y = WORLD.ceiling;
  surface.material.transparent = true;
  group.add(surface);

  // Islands on the horizon, only seen once you are out of the water.
  const isles = new THREE.Group();
  for (const [x, z, r, h] of [[-62, -70, 16, 11], [48, -88, 24, 15], [86, 30, 13, 8], [-90, 34, 18, 10]]) {
    for (const [radius, height, y, color] of [[r, h * 0.3, 0, '#e8cf9a'], [r * 0.72, h, h * 0.1, '#3f9a5c']]) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 9), new THREE.MeshLambertMaterial({ color, fog: false }));
      hill.position.set(x, WORLD.ceiling + y + height / 2 - 0.3, z);
      isles.add(hill);
    }
  }
  isles.visible = false;
  group.add(isles);

  // Seabed
  const sandGeo = new THREE.PlaneGeometry(170, 130, 110, 90).rotateX(-Math.PI / 2);
  const sp = sandGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) sp.setY(i, seabedHeight(sp.getX(i), sp.getZ(i)));
  sandGeo.computeVertexNormals();
  setTip(sandGeo, () => 0);
  group.add(new THREE.Mesh(sandGeo, livingMaterial({ color: '#f0cfa4', sand: true, caustic: 0.95, roughness: 0.95 })));

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  function plant(geometry, material, spots) {
    const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
    spots.forEach((s, i) => {
      dummy.position.set(s.x, s.y ?? seabedHeight(s.x, s.z) - (s.sink ?? 0), s.z);
      dummy.rotation.set(s.rx ?? 0, s.ry ?? rng() * 6.28, s.rz ?? 0);
      dummy.scale.set(s.s * (s.wide ?? 1), s.s * (s.tall ?? 1), s.s * (s.wide ?? 1));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      tint.set(s.color).offsetHSL((rng() - 0.5) * 0.035, 0, (rng() - 0.5) * 0.08);
      mesh.setColorAt(i, tint);
    });
    group.add(mesh);
    return mesh;
  }

  // Coral gardens around an open sand channel.
  const gardens = [
    [-19, -15, 7], [15, -16, 8], [-2, -23, 9], [-29, 3, 6], [30, 0, 6.5], [11, 9, 3.4], [-9, 7, 3], [25, 15, 5], [-23, 15, 5], [31, -18, 7], [-33, -17, 7],
  ];
  const weight = gardens.reduce((n, g) => n + g[2], 0);
  const spot = (tight = 1) => {
    let r = rng() * weight;
    const g = gardens.find((c) => (r -= c[2]) <= 0) ?? gardens[0];
    const a = rng() * 6.28;
    const d = Math.sqrt(rng()) * g[2] * tight;
    return { x: g[0] + Math.cos(a) * d * 1.25, z: g[1] + Math.sin(a) * d };
  };
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const scatter = (n, make, tight) => Array.from({ length: Math.round(n) }, () => ({ ...spot(tight), ...make() }));
  // Anything tall stays outside the swimming lanes.
  const reach = (o) => (Math.abs(o.x) > 26 || Math.abs(o.z) > 17 ? 1.7 : 1);
  const grown = (list) => list.map((o) => ({ ...o, s: o.s * reach(o) }));

  // Rock
  const rockMat = livingMaterial({ caustic: 0.75, shade: 0.55, roughness: 0.95 });
  const ROCK = ['#7d6f93', '#6c7f97', '#94788e', '#5f7d8a'];
  const boulders = grown(scatter(46, () => ({ s: 0.5 + rng() * 1.1, tall: 0.65 + rng() * 0.4, sink: 0.25, color: pick(ROCK) }), 0.9));
  const towers = [
    [-31, -27, 8, 1.35], [-23, -31, 6.5, 1], [22, -28, 7.5, 1.5], [31, -25, 6, 1.1], [6, -34, 9, 0.9], [-42, -8, 9, 1.2], [43, -7, 8.5, 1.35], [40, 14, 6.5, 0.9], [-41, 15, 6.5, 1], [14, -26, 3.4, 1.1],
  ].map(([x, z, s, tall]) => ({ x, z, s, tall, sink: s * 0.2, color: pick(ROCK) }));
  plant(rock(3), rockMat, [...boulders.filter((_, i) => i % 2), ...towers.filter((_, i) => i % 2)]);
  plant(rock(17), rockMat, [...boulders.filter((_, i) => !(i % 2)), ...towers.filter((_, i) => !(i % 2))]);

  // A stone arch at the back of the reef, hung with fans.
  const archGeo = new THREE.TorusGeometry(7.4, 1.7, 14, 60, Math.PI);
  archGeo.deleteAttribute('uv');
  const ap = archGeo.attributes.position;
  const an = archGeo.attributes.normal;
  for (let i = 0; i < ap.count; i++) {
    const x = ap.getX(i), y = ap.getY(i), z = ap.getZ(i);
    const n = noise.noise(x * 0.42, y * 0.42, z * 0.42) * 1.5 + noise.noise(x * 1.3, y * 1.3, z * 1.3) * 0.45;
    ap.setXYZ(i, x + an.getX(i) * n, y + an.getY(i) * n, z + an.getZ(i) * n);
  }
  archGeo.computeVertexNormals();
  setTip(archGeo, (_x, y) => y / 9);
  const arch = new THREE.Mesh(archGeo, livingMaterial({ color: '#83708f', caustic: 0.8, shade: 0.5, roughness: 0.95 }));
  arch.position.set(-10, seabedHeight(-10, -24) - 1, -24);
  arch.rotation.y = 0.22;
  group.add(arch);
  arch.updateMatrixWorld();
  const onArch = (angle, radius, zOff = 0) => arch.localToWorld(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, zOff));

  // Coral
  const HOT = ['#ff4f6d', '#ff7b3a', '#ff5fb0', '#ffb52e', '#c04dff'];
  const COOL = ['#2fe0c2', '#3b8bff', '#8d5bff', '#ff6fa8', '#f4d63c'];
  const d = detail;
  const coralMat = livingMaterial({ glow: 1.1, caustic: 0.7 });
  plant(staghorn(rng), coralMat, grown(scatter(44 * d, () => ({ s: 0.9 + rng() * 1.1, sink: 0.05, color: pick(HOT) }))));
  plant(staghorn(rng), coralMat, grown(scatter(34 * d, () => ({ s: 0.8 + rng() * 1, sink: 0.05, color: pick(COOL) }))));
  plant(tableCoral(), livingMaterial({ glow: 0.75, caustic: 0.9, side: THREE.DoubleSide }), grown(scatter(26 * d, () => ({ s: 0.9 + rng() * 1.1, color: pick(['#ff8f5a', '#58d6b4', '#b679ff', '#ff6f8f']) }))));
  plant(brainCoral(), livingMaterial({ glow: 0.8, caustic: 0.8 }), grown(scatter(20 * d, () => ({ s: 0.45 + rng() * 0.75, tall: 0.75, sink: 0.05, color: pick(['#b8e04a', '#ff9bb8', '#46d3c0', '#ffc04d']) }))));
  plant(tubeSponge(rng), livingMaterial({ glow: 0.9, side: THREE.DoubleSide }), grown(scatter(26 * d, () => ({ s: 0.8 + rng() * 0.8, color: pick(['#ffcf33', '#b45cff', '#ff6a4d', '#4fb4ff']) }))));
  const fanSpots = grown(scatter(24 * d, () => ({ s: 0.8 + rng() * 0.6, ry: (rng() - 0.5) * 1.6, color: pick(['#ff3f7f', '#a94bff', '#ff8a2b', '#ffd43b']) })));
  for (let i = 0; i < 9; i++) {
    const angle = 0.5 + (i / 8) * 2.1;
    const p = onArch(angle, 8.8, (rng() - 0.5) * 1.6);
    fanSpots.push({ x: p.x, y: p.y, z: p.z, s: 0.7 + rng() * 0.5, ry: 0.2, rz: angle - Math.PI / 2, color: pick(HOT) });
  }
  plant(seaFan(rng), livingMaterial({ sway: 0.1, glow: 1.2, side: THREE.DoubleSide }), fanSpots);
  plant(anemone(rng), livingMaterial({ sway: 0.14, glow: 1.5 }), scatter(26 * d, () => ({ s: 0.8 + rng() * 0.8, color: pick(['#ff7ac0', '#7dffcf', '#ffa65c', '#9a8bff']) }), 0.8));

  // Plants
  const kelpSpots = [];
  for (let i = 0; i < 62 * d; i++) {
    const side = rng();
    const x = side < 0.4 ? -32 - rng() * 11 : side < 0.75 ? 32 + rng() * 11 : -24 + rng() * 54;
    const z = side < 0.75 ? -26 + rng() * 38 : -29 - rng() * 9;
    kelpSpots.push({ x, z, s: 0.8 + rng() * 0.45, sink: 0.1, color: pick(['#3fae6a', '#9fbf3a', '#2f9e8a', '#c9a43a']) });
  }
  plant(kelp(rng), livingMaterial({ sway: 1.5, glow: 0.35, caustic: 0.5, shade: 0.6, side: THREE.DoubleSide }), kelpSpots);
  const grassSpots = scatter(620 * d, () => ({ s: 0.7 + rng() * 0.9, color: pick(['#37c48a', '#6fd06a', '#21a79a', '#b4cf4a']) }), 1.35);
  plant(grassTuft(rng), livingMaterial({ sway: 0.22, glow: 0.7, side: THREE.DoubleSide }), grassSpots);

  // Shafts of light: upright sheets that always turn to face the viewer.
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, premultipliedAlpha: true, uniforms,
    vertexShader: `varying vec2 vUv; varying float vSeed; varying float vNear; void main(){
  vUv = uv; vec3 c = modelMatrix[3].xyz; vSeed = c.x * 1.7 + c.z;
  vec3 look = cameraPosition - c; look.y = 0.0; vNear = length(look);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), look));
  float spread = mix(1.5, 0.75, uv.y);
  vec3 w = c + right * position.x * spread + vec3((uv.y - 1.0) * 6.0, position.y, (uv.y - 1.0) * 2.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vSeed; varying float vNear; uniform float uTime, uShaft, uShaftsOff; uniform vec3 uTop;
void main(){
  float x = vUv.x * 9.0 + vSeed;
  float s = 0.5 + 0.5 * sin(x * 1.7 + uTime * 0.22) * sin(x * 0.9 - uTime * 0.17 + 1.0);
  s *= 0.6 + 0.4 * sin(x * 4.3 + uTime * 0.31);
  float edge = pow(sin(vUv.x * 3.14159), 2.0);
  float fall = pow(vUv.y, 1.4) * smoothstep(1.0, 0.86, vUv.y);
  float a = s * edge * fall * uShaft * uShaftsOff * smoothstep(5.0, 16.0, vNear) * (0.75 + 0.25 * sin(uTime * 0.3 + vSeed));
  gl_FragColor = vec4(uTop * a * 0.34, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  const shaftGeo = new THREE.PlaneGeometry(9, 19);
  for (const [x, z] of [[-20, -8], [-11, -15], [-3, -5], [5, -13], [12, -3], [20, -12], [26, 4], [-26, 6], [1, 7], [-13, 3]]) {
    const m = new THREE.Mesh(shaftGeo, shaftMat);
    m.position.set(x, 9, z);
    m.frustumCulled = false;
    m.renderOrder = 6;
    group.add(m);
  }

  // Where bubbles rise from the seabed.
  const vents = [[-17, -12], [14, -13], [10.5, 8], [-9.5, 6.5]].map(([x, z]) => ({ x, y: seabedHeight(x, z) + 0.4, z }));

  // ---------- day and night ----------
  let phase = 0.2;
  let hurry = null; // phase we are quickly turning towards
  const mix = {};

  function applyPhase() {
    let i = 0;
    while (i < KEYS.length - 2 && phase >= KEYS[i + 1][0]) i++;
    const [p0, a] = KEYS[i];
    const [p1, b] = KEYS[i + 1];
    let t = clamp((phase - p0) / (p1 - p0), 0, 1);
    t = t * t * (3 - 2 * t);
    for (const k of ['sunI', 'hemiI', 'caustic', 'night', 'shaft']) mix[k] = lerp(a[k], b[k], t);
    uniforms.uTop.value.lerpColors(a.top, b.top, t);
    uniforms.uHorizon.value.lerpColors(a.horizon, b.horizon, t);
    uniforms.uDeep.value.lerpColors(a.deep, b.deep, t);
    uniforms.uNight.value = mix.night;
    uniforms.uCausticAmt.value = mix.caustic;
    uniforms.uShaft.value = mix.shaft;
    sun.color.lerpColors(a.sun, b.sun, t);
    sun.intensity = mix.sunI;
    hemi.color.lerpColors(a.sky, b.sky, t);
    hemi.groundColor.lerpColors(a.ground, b.ground, t);
    hemi.intensity = mix.hemiI;
    scene.fog.color.copy(uniforms.uHorizon.value);
  }
  applyPhase();

  let pulse = null;

  return {
    vents,
    get phase() { return phase; },
    get night() { return uniforms.uNight.value; },
    setPhase(p) { phase = p; hurry = null; applyPhase(); },
    /** Turn quickly towards night, or towards day if it is already dark. */
    turnTide() {
      const dark = phase > 0.4 && phase < 0.85;
      hurry = dark ? 1.04 : 0.5;
    },
    /** Send a wave of light across the reef from a point. */
    pulse(position, color, strength = 1) {
      uniforms.uPulsePos.value.set(position.x, position.y, position.z);
      uniforms.uPulseColor.value.copy(color);
      pulse = { t: 0, strength };
    },
    update(dt, time, camera) {
      uniforms.uTime.value = time;
      const air = camera.position.y > WORLD.ceiling;
      uniforms.uAir.value = air ? 1 : 0;
      isles.visible = air;
      uniforms.uShaftsOff.value = air ? 0 : 1;
      scene.fog.density = air ? 0.004 : 0.0145;
      dome.position.copy(camera.position);
      if (hurry !== null) {
        const end = hurry;
        const gap = (end - phase + 2) % 1;
        if (gap < 0.012 || gap > 0.97) hurry = null;
        else phase = (phase + Math.max(0.03, gap * damp(1.4, 1)) * dt * 0.8) % 1;
      } else {
        phase = (phase + dt / DAY_SECONDS) % 1;
      }
      applyPhase();
      if (pulse) {
        pulse.t += dt;
        const k = pulse.t / (2.2 + pulse.strength * 1.6);
        uniforms.uPulseR.value = pulse.t * 15;
        uniforms.uPulseAmp.value = Math.max(0, 1 - k) * pulse.strength;
        if (k >= 1) pulse = null;
      }
    },
  };
}
