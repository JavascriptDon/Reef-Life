// Fish state and movement. Positions are plain {x,y,z} objects.
import { WORLD, STAGES, RULES, PLAY, SKYFIN } from './config.js';
import { randomTraits } from './evolution.js';

let nextId = 1;
const NAMES = ['Pip', 'Coral', 'Nori', 'Bubbles', 'Kelp', 'Mango', 'Indigo', 'Pearl', 'Sable', 'Fig', 'Juno', 'Ripple', 'Ember', 'Moss', 'Lumen', 'Tansy', 'Koa', 'Marlow', 'Saffron', 'Wren'];

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/** After loading a saved reef, new fish must not reuse its ids. */
export function reserveIds(highest) {
  nextId = Math.max(nextId, highest + 1);
}																   
export function createFish({ stage = 1, traits = randomTraits(), position, generation = 1 } = {}) {
  const id = nextId++;
  return {
    id,
    name: `${NAMES[id % NAMES.length]} ${id}`,
    generation,
    stage,
    growth: STAGES[stage].threshold,
    energy: 80,
    age: 0, // seconds since hatching
    eggTime: 0,
    breedTimer: RULES.breedCooldown * Math.random(),
    children: 0,
    traits,
    position: position ? { ...position } : { x: rand(-22, 22), y: rand(4, 14), z: rand(-13, 13) },
    velocity: { x: rand(-1, 1), y: 0, z: rand(-1, 1) },
    wander: { x: rand(-1, 1), y: 0, z: rand(-1, 1) },
    turnRate: 0, // radians per second, eased so turns start and stop gently
    targetId: null, // food being chased
    fleeing: false,
  };
}

function nearestFood(fish, foods) {
  let best = null;
  let bestD = fish.traits.sense ** 2;
  for (const f of foods) {
    const d = (f.position.x - fish.position.x) ** 2 + (f.position.y - fish.position.y) ** 2 + (f.position.z - fish.position.z) ** 2;
    // Pearls are irresistible: they are noticed from three times as far.
    const weighted = f.type === 'pearl' ? d / 9 : d;
    if (weighted < bestD) {
      best = f;
      bestD = weighted;
    }
  }
  return best;
}

function toward(from, to, strength, out) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  out.x += (dx / len) * strength;
  out.y += (dy / len) * strength;
  out.z += (dz / len) * strength;
}

/** Movement for the fish you are playing. input: turn and lift are -1..1, thrust -1..1, dash boolean. */
export function movePlayer(fish, dt, input, heading) {
  const base = STAGES[fish.stage].speed * fish.traits.speed;
  // Always drifting a little, so the fish keeps facing where you point it.
  let pace = input.thrust > 0 ? PLAY.cruise * input.thrust : input.thrust < 0 ? 0.08 : 0.2;
  if (input.dash) pace = PLAY.dash;
  const k = Math.min(1, dt * 5);
  const v = fish.velocity;
  v.x += (Math.sin(heading) * base * pace - v.x) * k;
  v.z += (Math.cos(heading) * base * pace - v.z) * k;
  const p = fish.position;
  const flies = fish.stage === SKYFIN;
  const air = p.y > WORLD.ceiling;
  // In the air: hold up to climb on your wings, let go and you glide back down.
  const lift = !air ? input.lift * base * 0.9 : input.lift > 0 ? base * 1.1 : input.lift < 0 ? -base * 1.4 : -1.6;
  v.y += (lift - v.y) * (air ? Math.min(1, dt * 2.5) : k);
  p.x = Math.min(WORLD.halfWidth, Math.max(-WORLD.halfWidth, p.x + v.x * dt));
  const before = p.y;
  p.y = Math.min(flies ? WORLD.sky : WORLD.ceiling - 0.5, Math.max(WORLD.floor + 0.8, p.y + v.y * dt));
  p.z = Math.min(WORLD.halfDepth, Math.max(-WORLD.halfDepth, p.z + v.z * dt));
  // Bursting through the surface throws you into the air.
  if (before <= WORLD.ceiling && p.y > WORLD.ceiling) v.y = Math.max(v.y, 8);
  fish.fleeing = input.dash;
}

/** A Skyfin's own leap: surge up, sail through the air, splash back down. Returns true while leaping. */
function leap(fish, dt) {
  const p = fish.position;
  const v = fish.velocity;
  if (!fish.leaping) {
    fish.leapIn = (fish.leapIn ?? rand(2, 6)) - dt;
    if (fish.leapIn > 0) return false;
    fish.leaping = true;
  }
  if (p.y <= WORLD.ceiling) v.y = v.y < -1 ? v.y : 9;
  else v.y -= 8 * dt;
  p.x = Math.min(WORLD.halfWidth, Math.max(-WORLD.halfWidth, p.x + v.x * dt));
  p.z = Math.min(WORLD.halfDepth, Math.max(-WORLD.halfDepth, p.z + v.z * dt));
  p.y += v.y * dt;
  if (v.y < 0 && p.y < WORLD.ceiling - 2) {
    fish.leaping = false;
    fish.leapIn = rand(12, 24);
    v.y *= 0.3;
  }
  return true;
}

export function moveFish(fish, dt, foods, neighbours, predator) {
  if (fish.stage === SKYFIN && leap(fish, dt)) return;
  const p = fish.position;
  const steer = { x: 0, y: 0, z: 0 };

  // Wander: a slowly drifting heading.
  const w = fish.wander;
  w.x += rand(-2, 2) * dt;
  w.y += rand(-1, 1) * dt;
  w.z += rand(-2, 2) * dt;
  const wl = Math.hypot(w.x, w.y, w.z) || 1;
  w.x /= wl;
  w.y = (w.y / wl) * 0.6;
  w.z /= wl;
  steer.x += w.x * 0.6;
  steer.y += w.y * 0.6;
  steer.z += w.z * 0.6;

  const food = fish.energy < RULES.hungryBelow ? nearestFood(fish, foods) : null;
  fish.targetId = food ? food.id : null;
  if (food) toward(p, food.position, 2.4, steer);

  // Loose schooling with similar colours, plus personal space.
  for (const other of neighbours) {
    if (other === fish || other.stage === 0) continue;
    const dx = other.position.x - p.x;
    const dy = other.position.y - p.y;
    const dz = other.position.z - p.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1.6 && d > 0.001) {
      const push = 1.8 * (1 - d / 1.6); // fades in, so neighbours never snap each other around
      steer.x -= (dx / d) * push;
      steer.y -= (dy / d) * push;
      steer.z -= (dz / d) * push;
    } else if (d < 6 && Math.abs(other.traits.hue - fish.traits.hue) < 0.12) {
      steer.x += other.velocity.x * 0.04 + (dx / d) * 0.05;
      steer.z += other.velocity.z * 0.04 + (dz / d) * 0.05;
    }
  }

  fish.fleeing = false;
  if (predator) {
    const d = Math.hypot(predator.position.x - p.x, predator.position.y - p.y, predator.position.z - p.z);
    if (d < 7) {
      fish.fleeing = true;
      toward(predator.position, p, 4, steer);
    }
  }

  // Turn back before reaching the edges of the tank. The push grows the closer the edge is.
  const margin = 6;
  const edge = (value, limit, room) => -Math.sign(value) * Math.max(0, (Math.abs(value) - (limit - room)) / room);
  const ex = edge(p.x, WORLD.halfWidth, margin);
  const ez = edge(p.z, WORLD.halfDepth, margin);
  steer.x += ex * 3.5;
  steer.z += ez * 3.5;
  // Swing the wandering heading inwards too, so the fish does not drift straight back.
  w.x += ex * 3 * dt;
  w.z += ez * 3 * dt;
  steer.y += edge(p.y - (WORLD.ceiling + WORLD.floor) / 2, (WORLD.ceiling - WORLD.floor) / 2, 3) * 2.5;

  const max = STAGES[fish.stage].speed * fish.traits.speed * (fish.fleeing ? 1.5 : food ? 1.2 : 0.75);
  const sl = Math.hypot(steer.x, steer.y, steer.z) || 1;
  const k = Math.min(1, dt * (fish.fleeing ? 5 : 2.6));
  const v = fish.velocity;

  // Fish cannot slide sideways or flip on the spot: they steer a heading and swim along it.
  let heading = Math.atan2(v.x, v.z);
  let off = 0;
  // Food almost straight above or below gives no useful compass direction, so hold course.
  if (Math.hypot(steer.x, steer.z) > 0.25) {
    const d = Math.atan2(steer.x, steer.z) - heading;
    off = Math.atan2(Math.sin(d), Math.cos(d));
  }
  const limit = fish.fleeing ? 4.5 : food ? 3.2 : 1.8;
  const wanted = Math.max(-limit, Math.min(limit, off * 3));
  fish.turnRate += (wanted - fish.turnRate) * Math.min(1, dt * 6);
  heading += fish.turnRate * dt;
  // Slow down for sharp turns, which also stops fish circling food they cannot reach.
  const forward = (max * Math.hypot(steer.x, steer.z)) / sl;
  const pace = Math.max(max * 0.3, forward * (0.4 + 0.6 * Math.max(0, Math.cos(off))));
  let flat = Math.hypot(v.x, v.z);
  flat += (pace - flat) * k;
  v.x = Math.sin(heading) * flat;
  v.z = Math.cos(heading) * flat;
  v.y += ((steer.y / sl) * max - v.y) * k;

  p.x = Math.min(WORLD.halfWidth, Math.max(-WORLD.halfWidth, p.x + v.x * dt));
  p.y = Math.min(WORLD.ceiling - 0.5, Math.max(WORLD.floor + 0.8, p.y + v.y * dt));
  p.z = Math.min(WORLD.halfDepth, Math.max(-WORLD.halfDepth, p.z + v.z * dt));
}
