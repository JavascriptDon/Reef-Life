// Things that drift through the reef without being fish: food, eggs and the shark.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOOD, RULES } from '../game/config.js';
import { uniforms, clamp, lerp, damp } from './shared.js';

const FLAKE_COLORS = ['#ff7a45', '#ffc53d', '#ff5470', '#ffe28a'].map((c) => new THREE.Color(c));
const PLANKTON_COLORS = ['#c9ff6b', '#7dffd1', '#fff07a'].map((c) => new THREE.Color(c));

function sharkGeometry() {
  const parts = [];
  const paint = (g, fn) => {
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const k = fn(p.getX(i), p.getY(i), p.getZ(i));
      c.set([k.r, k.g, k.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const back = new THREE.Color('#2f5478');
  const belly = new THREE.Color('#d9e9ea');
  const dark = new THREE.Color('#1c3450');
  const mixed = new THREE.Color();

  // Body: 1 unit long, nose at +z, flattened snout and slim tail stock.
  const rings = 34;
  const sides = 20;
  const pos = [];
  const idx = [];
  const girth = [[0, 0.004], [0.04, 0.036], [0.1, 0.062], [0.2, 0.09], [0.34, 0.108], [0.48, 0.1], [0.64, 0.07], [0.8, 0.036], [0.92, 0.02], [1, 0.012]];
  const at = (u) => {
    let i = 0;
    while (i < girth.length - 2 && u > girth[i + 1][0]) i++;
    const t = clamp((u - girth[i][0]) / (girth[i + 1][0] - girth[i][0]), 0, 1);
    return lerp(girth[i][1], girth[i + 1][1], t * t * (3 - 2 * t));
  };
  for (let i = 0; i < rings; i++) {
    const u = i / (rings - 1);
    const r = at(u);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      pos.push(Math.cos(a) * r * 0.92, Math.sin(a) * r * (Math.sin(a) < 0 ? 0.88 : 1.04) + u * 0.012, 0.5 - u);
      if (i < rings - 1) {
        const k = (j + 1) % sides;
        const A = i * sides + j, B = i * sides + k;
        idx.push(A, A + sides, B, B, A + sides, B + sides);
      }
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setIndex(idx);
  body.computeVertexNormals();
  parts.push(paint(body, (_x, y, z) => {
    const r = at(0.5 - z);
    const k = clamp((y / Math.max(r, 0.01) + 0.32) * 3.4, 0, 1);
    return mixed.lerpColors(belly, back, k);
  }).toNonIndexed());

  // Fins are cut from flat outlines and given a little thickness.
  const fin = (points, place) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 });
    g.translate(0, 0, -0.003);
    place(g);
    parts.push(paint(g, (_x, y) => mixed.lerpColors(back, dark, clamp(Math.abs(y) * 5, 0, 1))));
  };
  // Outline x runs towards the tail, y away from the body; rotating about y maps x to -z.
  const upright = (z, y) => (g) => { g.rotateY(Math.PI / 2); g.translate(0, y, z); };
  fin([[0, 0], [0.09, 0.13], [0.125, 0.135], [0.115, 0.05], [0.15, 0]], upright(0.13, 0.085));
  fin([[0, 0], [0.03, 0.035], [0.05, 0.035], [0.05, 0]], upright(-0.27, 0.035));
  fin([[0, 0], [0.13, 0.2], [0.17, 0.215], [0.115, 0.06], [0.1, 0], [0.12, -0.05], [0.13, -0.125], [0.09, -0.11], [0.03, -0.02]], upright(-0.47, 0.01));
  for (const side of [1, -1]) {
    fin([[0, 0], [0.13, 0.2], [0.17, 0.215], [0.13, 0.06], [0.12, 0]], (g) => {
      g.rotateY(Math.PI / 2);
      g.rotateZ(side * -1.95);
      g.translate(side * 0.075, -0.045, 0.2);
    });
    fin([[0, 0], [0.05, 0.07], [0.07, 0.075], [0.06, 0]], (g) => {
      g.rotateY(Math.PI / 2);
      g.rotateZ(side * -2.3);
      g.translate(side * 0.045, -0.04, -0.17);
    });
    // Gill slits
    for (let i = 0; i < 4; i++) {
      const slit = new THREE.BoxGeometry(0.004, 0.05 - i * 0.004, 0.004);
      slit.rotateX(-0.2);
      slit.translate(side * (at(0.24 + i * 0.018) * 0.925), 0.0, 0.26 - i * 0.018);
      parts.push(paint(slit, () => dark).toNonIndexed());
    }
  }
  for (const g of parts) if (g.index) throw new Error('shark parts must be non-indexed');
  return mergeGeometries(parts);
}

function createShark(scene) {
  const phase = { value: 0 };
  const bend = { value: 0 };
  const swimming = (material) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSwim = phase;
      shader.uniforms.uBend = bend;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uSwim, uBend;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float k = clamp(0.5 - position.z, 0.0, 1.3);
  transformed.x += sin(uSwim - k * 4.2) * (0.008 + k * k * 0.085) + uBend * k * k; }`);
    };
    return material;
  };
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const body = new THREE.Mesh(sharkGeometry(), swimming(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide })));
  body.frustumCulled = false;
  group.add(body);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0a1220', emissive: '#ffb02e', emissiveIntensity: 0, roughness: 0.15 });
  for (const side of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 12, 10), eyeMat);
    eye.position.set(side * 0.056, 0.016, 0.39);
    group.add(eye);
  }
  group.scale.setScalar(7.2);
  group.visible = false;
  scene.add(group);
  let yaw = null;

  return {
    reset() { yaw = null; },
    update(predator, dt, swimDt) {
      group.visible = !!predator;
      if (!predator) return;
      const { position: p, velocity: v } = predator;
      group.position.set(p.x, p.y, p.z);
      const flat = Math.hypot(v.x, v.z);
      const heading = Math.atan2(v.x, v.z);
      if (yaw === null) yaw = heading;
      const steps = Math.max(dt, swimDt);
      if (dt > 0 && flat > 0.05) {
        let turn = heading - yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const move = turn * damp(2.6, steps);
        yaw += move;
        const rate = clamp(move / steps, -1.6, 1.6);
        group.rotation.z = lerp(group.rotation.z, -rate * 0.3, damp(3, steps));
        bend.value = lerp(bend.value, rate * 0.1, damp(3, steps));
        group.rotation.x = lerp(group.rotation.x, -Math.atan2(v.y, Math.max(flat, 0.5)) * 0.8, damp(3, steps));
      }
      group.rotation.y = yaw;
      const hunting = predator.rest === 0;
      phase.value += swimDt * (hunting ? 5.4 : 3.2);
      eyeMat.emissiveIntensity = lerp(eyeMat.emissiveIntensity, hunting ? 2.2 : 0, damp(3, dt));
    },
  };
}

export function createItems(scene, particles) {
  const instanced = (geometry, material, capacity, order = 0) => {
    const m = new THREE.InstancedMesh(geometry, material, capacity);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    m.renderOrder = order;
    m.setColorAt(0, new THREE.Color('#ffffff'));
    m.count = 0;
    scene.add(m);
    return m;
  };

  const planktonGeo = new THREE.OctahedronGeometry(0.1, 0);
  planktonGeo.scale(1, 1.7, 1);
  const plankton = instanced(planktonGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), RULES.maxFood);

  const flakeGeo = new THREE.CircleGeometry(0.21, 7);
  const fp = flakeGeo.attributes.position;
  for (let i = 1; i < fp.count - 1; i++) {
    const k = 0.72 + ((i * 37) % 10) / 18;
    fp.setXYZ(i, fp.getX(i) * k, fp.getY(i) * k, (i % 2 ? 1 : -1) * 0.035);
  }
  fp.setXYZ(fp.count - 1, fp.getX(1), fp.getY(1), fp.getZ(1));
  flakeGeo.computeVertexNormals();
  const flakes = instanced(flakeGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, emissive: '#ff6a3a', emissiveIntensity: 0.3 }), RULES.maxFood);

  const pearls = instanced(new THREE.SphereGeometry(0.36, 28, 20), new THREE.MeshPhysicalMaterial({ color: '#fff4ea', roughness: 0.16, iridescence: 1, iridescenceIOR: 1.6, clearcoat: 1, emissive: '#ffd9ea', emissiveIntensity: 0.5 }), RULES.maxFood);

  const shells = instanced(new THREE.SphereGeometry(0.42, 20, 16), new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, roughness: 0.1, clearcoat: 1, emissive: '#ffcf9e', emissiveIntensity: 0.22, depthWrite: false }), RULES.maxFish, 4);
  const yolks = instanced(new THREE.SphereGeometry(0.19, 14, 10).scale(1, 0.85, 1.25), new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.12 }), RULES.maxFish);

  const shark = createShark(scene);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let trailClock = 0;

  return {
    reset() { shark.reset(); },
    update(state, dt, swimDt) {
      const t = uniforms.uTime.value;
      const count = { plankton: 0, flake: 0, pearl: 0 };
      const target = { plankton, flake: flakes, pearl: pearls };
      trailClock += dt;
      const shed = trailClock > 0.07;
      if (shed) trailClock = 0;

      for (const food of state.foods) {
        const m = target[food.type];
        const i = count[food.type]++;
        const { x, y, z } = food.position;
        const k = food.id * 1.37;
        const life = FOOD[food.type].life;
        const appear = clamp(food.age * 2.5, 0, 1) * clamp((life - food.age) / 2, 0, 1);
        dummy.position.set(x, y, z);
        if (food.type === 'plankton') {
          dummy.position.x += Math.sin(t * 0.6 + k) * 0.22;
          dummy.position.y += Math.sin(t * 0.8 + k * 2) * 0.16;
          dummy.rotation.set(t * 0.4 + k, t * 0.3 + k, 0);
          dummy.scale.setScalar(appear * (0.85 + 0.3 * Math.sin(t * 2 + k)));
          color.copy(PLANKTON_COLORS[food.id % 3]).multiplyScalar(0.9 + uniforms.uNight.value * 0.9);
        } else if (food.type === 'flake') {
          dummy.position.x += Math.sin(t * 1.4 + k) * 0.18;
          dummy.rotation.set(t * 1.1 + k, k, Math.sin(t * 1.3 + k) * 0.9);
          dummy.scale.setScalar(appear);
          color.copy(FLAKE_COLORS[food.id % 4]);
        } else {
          dummy.rotation.set(0, t, 0);
          dummy.scale.setScalar(appear * (1 + Math.sin(t * 3) * 0.04));
          color.set('#ffffff');
          if (shed && dt > 0) particles.sparkle(x, y, z, '#ffe6f2', 0.4);
        }
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, color);
      }

      let eggs = 0;
      for (const fish of state.fish) {
        if (fish.stage !== 0 || eggs >= RULES.maxFish) continue;
        const ready = clamp(fish.eggTime / RULES.hatchSeconds, 0, 1);
        const shake = ready * ready * 0.16 * Math.sin(t * (7 + ready * 12) + fish.id);
        dummy.position.set(fish.position.x + shake * 0.4, fish.position.y, fish.position.z);
        dummy.rotation.set(shake, fish.id, shake * 1.5);
        dummy.scale.setScalar(Math.min(1, fish.eggTime * 1.6 + 0.15) * (0.9 + ready * 0.22));
        dummy.updateMatrix();
        shells.setMatrixAt(eggs, dummy.matrix);
        color.setHSL(fish.traits.accentHue, 0.8, 0.82);
        shells.setColorAt(eggs, color);
        dummy.rotation.y = fish.id + t * (0.5 + ready * 3);
        dummy.scale.multiplyScalar(0.6 + ready * 0.6);
        dummy.updateMatrix();
        yolks.setMatrixAt(eggs, dummy.matrix);
        color.setHSL(fish.traits.hue, 0.95, 0.56);
        yolks.setColorAt(eggs, color);
        eggs++;
      }

      plankton.count = count.plankton;
      flakes.count = count.flake;
      pearls.count = count.pearl;
      shells.count = yolks.count = eggs;
      for (const m of [plankton, flakes, pearls, shells, yolks]) {
        m.instanceMatrix.needsUpdate = true;
        m.instanceColor.needsUpdate = true;
      }
      shark.update(state.predator, dt, swimDt);
    },
  };
}
