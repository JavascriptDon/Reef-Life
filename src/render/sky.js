// The islands and sky moths, only drawn once you are looking around above the water.
import * as THREE from 'three';
import { WORLD } from '../game/config.js';
import { ISLANDS } from '../game/sky.js';
import { uniforms } from './shared.js';

export function createSkyView(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const solid = (color) => new THREE.MeshLambertMaterial({ color, fog: false });
  const glow = (color, extra) => new THREE.MeshBasicMaterial({ color, fog: false, ...extra });

  const rings = ISLANDS.map(({ x, z, r, h }) => {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), solid('#3f9a5c'));
    hill.position.set(x, WORLD.ceiling + h / 2, z);
    const beach = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.96, r * 1.12, 0.5, 14), solid('#e8cf9a'));
    beach.position.set(x, WORLD.ceiling + 0.15, z);
    // A ring over each peak shows where to fly; red turns to green once visited.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.16, 8, 32), glow('#e4513f'));
    ring.position.set(x, WORLD.ceiling + h + 2, z);
    group.add(hill, beach, ring);
    return ring;
  });

  const body = new THREE.SphereGeometry(0.22, 10, 8);
  const wing = new THREE.CircleGeometry(0.42, 8).rotateX(-Math.PI / 2).translate(0.42, 0, 0);
  const bodyMat = glow('#ffd23f');
  const wingMat = glow('#fff6c9', { side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
  const moths = [];
  const moth = () => {
    const node = new THREE.Group();
    const left = new THREE.Mesh(wing, wingMat);
    const right = new THREE.Mesh(wing, wingMat);
    node.add(new THREE.Mesh(body, bodyMat), left, right);
    group.add(node);
    return { node, left, right };
  };

  return {
    update(sky) {
      group.visible = uniforms.uAir.value > 0.5;
      if (!group.visible) return;
      const t = uniforms.uTime.value;
      rings.forEach((ring, i) => {
        ring.rotation.y = t * 0.8;
        ring.material.color.set(sky.visited[i] ? '#2fbf8f' : '#e4513f');
      });
      sky.moths.forEach((m, i) => {
        const view = (moths[i] ??= moth());
        view.node.visible = !(m.wait > 0);
        view.node.position.set(m.x + Math.sin(t * 1.3 + i) * 0.3, m.y + Math.sin(t * 2.1 + i * 2) * 0.25, m.z);
        view.node.rotation.y = i + t * 0.6;
        const flap = Math.sin(t * 14 + i) * 0.8;
        view.left.rotation.z = flap;
        view.right.rotation.set(0, Math.PI, flap);
      });
    },
  };
}
