// What there is to do above the water: islands to visit and sky moths to catch. Pure rules.
import { WORLD, RULES } from './config.js';

/** Each island is a cone standing on the sea: centre, radius and height. All inside the area you can fly. */
export const ISLANDS = [
  { x: -19, z: -9, r: 7, h: 5 },
  { x: 19, z: -8, r: 6, h: 7 },
  { x: 2, z: 12, r: 5, h: 4 },
];
const MOTHS = 16;
const RESPAWN = 8; // seconds

const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const newSpot = () => ({ x: rand(-24, 24), y: WORLD.ceiling + rand(2.5, 11), z: rand(-15, 15), wait: 0 });

export const createSky = () => ({ moths: Array.from({ length: MOTHS }, newSpot), visited: ISLANDS.map(() => false), caught: 0 });

/** How far the island under (x, z) stands above the sea, or 0 over open water. */
export function islandHeight(x, z) {
  return Math.max(0, ...ISLANDS.map((i) => i.h * (1 - Math.hypot(x - i.x, z - i.z) / i.r)));
}

export function driftSky(sky, dt) {
  for (const moth of sky.moths) {
    if (moth.wait > 0 && (moth.wait -= dt) <= 0) Object.assign(moth, newSpot());
  }
}

/** Your own Skyfin, after it has moved: land on islands, visit them and snap up moths. */
export function flySky(sky, fish, heightBefore, emit) {
  const p = fish.position;
  const rise = islandHeight(p.x, p.z);
  if (rise > 0) {
    if (heightBefore <= WORLD.ceiling) p.y = Math.min(p.y, WORLD.ceiling - 0.5); // no surfacing through rock
    else if (p.y < WORLD.ceiling + rise + 0.6) {
      p.y = WORLD.ceiling + rise + 0.6;
      fish.velocity.y = Math.max(0, fish.velocity.y);
    }
  }
  if (p.y <= WORLD.ceiling) return;

  ISLANDS.forEach((isle, i) => {
    if (sky.visited[i] || Math.hypot(p.x - isle.x, p.z - isle.z) > isle.r * 0.8 || p.y > WORLD.ceiling + isle.h + 4) return;
    sky.visited[i] = true;
    fish.energy = RULES.maxEnergy;
    emit('isle', { position: { ...p }, count: sky.visited.filter(Boolean).length });
  });
  for (const moth of sky.moths) {
    if (moth.wait > 0 || Math.hypot(moth.x - p.x, moth.y - p.y, moth.z - p.z) > 2) continue;
    moth.wait = RESPAWN;
    sky.caught++;
    fish.energy = Math.min(RULES.maxEnergy, fish.energy + 25);
    fish.growth += 1;
    emit('eat', { fishId: fish.id, food: 'moth', position: { x: moth.x, y: moth.y, z: moth.z } });
  }
}
