// The game of life itself. Pure state and rules; rendering and UI only read it.
import { WORLD, STAGES, FOOD, RULES, MODES, PLAY, SHARK, SKYFIN, FLIGHT_GOAL } from './config.js';
import { inheritTraits, stageForGrowth } from './evolution.js';
import { createSky, driftSky, flySky } from './sky.js';													   
import { createFish, moveFish, movePlayer, reserveIds } from './fish.js';

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/** saved: an earlier snapshot() to carry on from. */
export function createSimulation(modeId = 'calm', saved = null) {
  const mode = MODES.find((m) => m.id === modeId) ?? MODES[0];
  let nextFoodId = 1;
  let planktonBudget = 0;
  let newcomerClock = 0;						
  let events = [];

  const state = {
    mode,
    time: 0,
    fish: [],
    foods: [],
    predator: mode.predator ? { position: { x: -26, y: 9, z: 0 }, velocity: { x: 3, y: 0, z: 0 }, target: { x: 20, y: 8, z: 5 }, rest: 10 } : null,
	sky: createSky(), // islands visited and moths, for your flying fish																	
    cooldowns: { feed: 0, pearl: 0, addFish: 0 },
    stats: { births: 0, deaths: 0, evolutions: 0, bestStage: 2, maxGeneration: 1, playerEggs: 0 },
    over: false,
    ascended: false, // has anyone left the sea yet
    playerFlew: false, // the finale of playing as a fish
    playerId: null, // the fish you are swimming as, if any
    heading: 0,
    sharkPlayer: false, // are you swimming as the shark
    sharkCatches: 0, // this hunt: since you last starved
    sharkTime: 0, // seconds you have survived this hunt
    sharkEnergy: SHARK.maxEnergy,		 
    input: { turn: 0, thrust: 0, lift: 0, dash: false },
  };

  // type: 'hatch' | 'evolve' | 'birth' | 'death' | 'attack' | 'eat' | 'milestone' | 'extinct'
  const emit = (type, data) => events.push({ type, ...data });

  function addFood(type, x, y, z) {
    if (state.foods.length >= RULES.maxFood) state.foods.shift();
    state.foods.push({ id: nextFoodId++, type, age: 0, position: { x, y, z } });
  }

  const randomPlankton = () => addFood('plankton', rand(-26, 26), rand(3, 16), rand(-16, 16));

  if (saved) {
    const { nextFoodId: foodId, ...rest } = saved;
    Object.assign(state, structuredClone(rest), { mode, input: state.input });
    nextFoodId = foodId;
    reserveIds(Math.max(...state.fish.map((f) => f.id)));
  } else {
    for (let i = 0; i < mode.fish; i++) state.fish.push(createFish({ stage: i < 3 ? 2 : 1 }));
    for (let i = 0; i < 35; i++) randomPlankton();
  }

  function kill(fish, cause) {
    fish.dead = true;
    state.stats.deaths++;
    const player = fish.id === state.playerId;
    if (player) state.playerId = null;
    emit('death', { player, fishId: fish.id, name: fish.name, cause, byPlayer: cause === 'shark' && state.sharkPlayer, stage: fish.stage, position: { ...fish.position } });
  }

  const preyable = (f) => !f.dead && f.stage > 0 && f.stage < 4; // eggs hide, elders are too big

  function steerShark(dt) {
    const s = state.predator;
    const { turn, thrust, lift, dash } = state.input;
	if (state.sharkEnergy <= 0) return; // starved: waiting for you to choose what next
    state.sharkTime += dt;
    // A hunting shark would soon empty the reef, so young fish keep arriving from the open sea.
    if (state.fish.filter(preyable).length < SHARK.fewPrey) {
      newcomerClock += dt;
      // Never fewer than three, so your bite cannot be what empties the reef.
      if (newcomerClock >= SHARK.newcomerEvery || state.fish.length < 3) {
        newcomerClock = 0;
        state.fish.push(createFish({ stage: 2 }));
      }
    }
    state.sharkEnergy = Math.max(0, state.sharkEnergy - (SHARK.drain + (dash ? SHARK.dashDrain : 0)) * dt);																					   
    s.rest = Math.max(0, s.rest - dt);
    state.heading -= turn * SHARK.turnRate * dt;
    const pace = dash ? SHARK.dash : thrust > 0 ? SHARK.cruise : thrust < 0 ? 0.4 : SHARK.drift;
    const k = Math.min(1, dt * 3);
    const v = s.velocity;
    v.x += (Math.sin(state.heading) * pace - v.x) * k;
    v.y += (lift * SHARK.climb - v.y) * k;
    v.z += (Math.cos(state.heading) * pace - v.z) * k;
    const p = s.position;
    const within = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
    p.x = within(p.x + v.x * dt, -WORLD.halfWidth, WORLD.halfWidth);
    p.y = within(p.y + v.y * dt, WORLD.floor + 1.5, WORLD.ceiling - 1.5);
    p.z = within(p.z + v.z * dt, -WORLD.halfDepth, WORLD.halfDepth);
	const starve = () => { if (state.sharkEnergy <= 0) emit('starve', {}); };
    if (s.rest > 0) return starve();
    const x = p.x + Math.sin(state.heading) * SHARK.mouth;
    const z = p.z + Math.cos(state.heading) * SHARK.mouth;
    const prey = state.fish.find((f) => preyable(f) && Math.hypot(f.position.x - x, f.position.y - p.y, f.position.z - z) < SHARK.bite);
	if (!prey) return starve();
    state.sharkEnergy = Math.min(SHARK.maxEnergy, state.sharkEnergy + SHARK.meal[prey.stage]);
    state.sharkCatches++;
    kill(prey, 'shark');
    emit('attack', { position: { ...prey.position } });
    s.rest = SHARK.digest;
  }

  function updatePredator(dt) {
    const s = state.predator;
    if (!s) return;
	if (state.sharkPlayer) {
      steerShark(dt);
      return;
    }				 
    s.rest = Math.max(0, s.rest - dt);
    let goal = s.target;
    let prey = null;
    if (s.rest === 0) {
      let best = 100;
      for (const f of state.fish) {
        if (!preyable(f)) continue;
        const d = Math.hypot(f.position.x - s.position.x, f.position.y - s.position.y, f.position.z - s.position.z);
        if (d < Math.min(best, 10)) {
          best = d;
          prey = f;
        }
      }
      if (prey) goal = prey.position;
    }
    const dx = goal.x - s.position.x;
    const dy = goal.y - s.position.y;
    const dz = goal.z - s.position.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const speed = prey ? 4.2 : 3;
    const k = Math.min(1, dt * 1.5);
    s.velocity.x += ((dx / d) * speed - s.velocity.x) * k;
    s.velocity.y += ((dy / d) * speed - s.velocity.y) * k;
    s.velocity.z += ((dz / d) * speed - s.velocity.z) * k;
    s.position.x += s.velocity.x * dt;
    s.position.y += s.velocity.y * dt;
    s.position.z += s.velocity.z * dt;
    if (prey && d < 1.6) {
      kill(prey, 'shark');
      emit('attack', { position: { ...prey.position } });
      s.rest = 22;
    }
    if (!prey && d < 3) s.target = { x: rand(-26, 26), y: rand(4, 14), z: rand(-16, 16) };
  }

  function breed(fish, newborns) {
    fish.energy -= RULES.breedCost;
    fish.breedTimer = RULES.breedCooldown;
    fish.children++;
    const child = createFish({ stage: 0, traits: inheritTraits(fish.traits), position: fish.position, generation: fish.generation + 1 });
    child.parentId = fish.id;
    newborns.push(child);
    state.stats.births++;
    state.stats.maxGeneration = Math.max(state.stats.maxGeneration, child.generation);
    emit('birth', { fishId: child.id, parentName: fish.name, generation: child.generation, position: { ...fish.position } });
  }

  const canLay = (fish) => fish.stage >= 3 && fish.breedTimer === 0 && fish.energy >= RULES.breedEnergy;

  function possess(id) {
    const fish = state.fish.find((f) => f.id === id);
    if (!fish) return null;
    state.playerId = id;
    state.heading = Math.atan2(fish.velocity.x, fish.velocity.z);
    Object.assign(state.input, { turn: 0, thrust: 0, lift: 0, dash: false });
    return fish;
  }

  function step(dt) {
    state.time += dt;
    for (const key in state.cooldowns) state.cooldowns[key] = Math.max(0, state.cooldowns[key] - dt);

    planktonBudget += mode.planktonRate * dt;
    while (planktonBudget >= 1) {
      planktonBudget--;
      randomPlankton();
    }

    for (const food of state.foods) {
      food.age += dt;
      food.position.y = Math.max(WORLD.floor + 0.3, food.position.y - FOOD[food.type].sink * dt);
    }
    state.foods = state.foods.filter((f) => f.age < FOOD[f.type].life);

    updatePredator(dt);
	driftSky(state.sky, dt);						

    const newborns = [];
    for (const fish of state.fish) {
      if (fish.dead) continue;
      if (fish.stage === 0) {
        fish.eggTime += dt;
        fish.position.y = Math.max(WORLD.floor + 0.5, fish.position.y - 1.2 * dt);
        if (fish.eggTime >= RULES.hatchSeconds) {
          fish.stage = 1;
          emit('hatch', { fishId: fish.id, name: fish.name, position: { ...fish.position } });
        }
        continue;
      }

      fish.age += dt;
      fish.energy -= RULES.drain * (0.7 + 0.3 * fish.traits.speed * fish.traits.size) * dt;
      const player = fish.id === state.playerId;
      const heightBefore = fish.position.y;
      if (player) {
        state.heading -= state.input.turn * PLAY.turnRate * dt;
        movePlayer(fish, dt, state.input, state.heading);
        if (state.input.dash) fish.energy -= PLAY.dashDrain * dt;
        for (const f of state.foods) {
          const dx = fish.position.x - f.position.x;
          const dy = fish.position.y - f.position.y;
          const dz = fish.position.z - f.position.z;
          const d = Math.hypot(dx, dy, dz);
          if (d > PLAY.magnet || d < 0.01) continue;
          const pull = Math.min(d, 4 * dt) / d;
          f.position.x += dx * pull;
          f.position.y += dy * pull;
          f.position.z += dz * pull;
        }
      } else moveFish(fish, dt, state.foods, state.fish, state.predator);

      if (fish.stage === SKYFIN) {
		if (player) flySky(state.sky, fish, heightBefore, emit);														
        const y = fish.position.y;
        if ((heightBefore <= WORLD.ceiling) !== (y <= WORLD.ceiling)) emit('splash', { position: { ...fish.position } });
        if (player && !state.playerFlew && y >= FLIGHT_GOAL) {
          state.playerFlew = true;
          state.ascended = true;
          emit('ascend', { player: true, fishId: fish.id, name: fish.name });
        } else if (!player && !state.ascended && y > WORLD.ceiling + 2) {
          state.ascended = true;
          emit('ascend', { player: false, fishId: fish.id, name: fish.name });
        }
      }

      const reach = (player ? 1.1 : 0.5) + STAGES[fish.stage].size * 0.6;
      const i = state.foods.findIndex((f) => Math.hypot(f.position.x - fish.position.x, f.position.y - fish.position.y, f.position.z - fish.position.z) < reach);
      if (i >= 0 && (player || fish.energy < RULES.hungryBelow + 10)) {
        const [food] = state.foods.splice(i, 1);
        fish.energy = Math.min(RULES.maxEnergy, fish.energy + FOOD[food.type].energy);
        fish.growth += FOOD[food.type].growth;
        emit('eat', { fishId: fish.id, food: food.type, position: { ...food.position } });
      }

      const earned = stageForGrowth(fish.growth);
      if (earned > fish.stage) {
        fish.stage = earned;
        state.stats.evolutions++;
        emit('evolve', { fishId: fish.id, name: fish.name, stage: earned, position: { ...fish.position } });
        if (earned > state.stats.bestStage) {
          state.stats.bestStage = earned;
          emit('milestone', { stage: earned, name: fish.name });
        }
      }

      fish.breedTimer = Math.max(0, fish.breedTimer - dt);
      // Your own fish only breeds when you choose to.
      if (!player && canLay(fish) && state.fish.length + newborns.length < RULES.maxFish) breed(fish, newborns);

      if (fish.energy <= 0) kill(fish, 'hunger');
      else if (fish.age >= STAGES[fish.stage].lifespan) kill(fish, 'age');
    }

    state.fish = state.fish.filter((f) => !f.dead).concat(newborns);
    if (state.fish.length === 0) {
      state.over = true;
      emit('extinct', {});
    }
  }

  return {
    state,
    possess,
    /** Take over the shark. False where no shark patrols. */
    possessShark() {
      const s = state.predator;
      if (!s) return false;
	// A starved hunt is over: the next one starts fresh.
      if (state.sharkEnergy <= 0) Object.assign(state, { sharkEnergy: SHARK.maxEnergy, sharkCatches: 0, sharkTime: 0 });																		 
      if (!state.sharkPlayer) {
        state.sharkPlayer = true;
        state.playerId = null;
        state.heading = Math.atan2(s.velocity.x, s.velocity.z);
        s.rest = 0;
      }
      Object.assign(state.input, { turn: 0, thrust: 0, lift: 0, dash: false });
      return true;
    },
    /** Hand the shark back. It rests before hunting on its own again. */
    releaseShark() {
      state.sharkPlayer = false;
      state.predator.rest = 22;
      state.predator.target = { x: rand(-26, 26), y: rand(4, 14), z: rand(-16, 16) };
    },							   
    /** Everything needed to carry on later, as plain data. */
    snapshot() {
      return { ...state, mode: mode.id, nextFoodId };
    }, 
    release() {
      state.playerId = null;
    },
    /** Adds a new young fish and puts you in control of it. */
    spawnPlayer() {
      const fish = createFish({ stage: 1, position: { x: 0, y: 7, z: 4 } });
      fish.energy = 95;
      state.fish.push(fish);
      return possess(fish.id);
    },
    canLayEgg() {
      const fish = state.fish.find((f) => f.id === state.playerId);
      return !!fish && canLay(fish) && state.fish.length < RULES.maxFish;
    },
    layEgg() {
      if (!this.canLayEgg()) return false;
      const newborns = [];
      breed(state.fish.find((f) => f.id === state.playerId), newborns);
      state.fish.push(...newborns);
	  state.stats.playerEggs++;					   
      return true;
    },
    /** Advance by dt seconds (already scaled by game speed). Returns the events since the last call. */
    update(dt) {
      // Fixed sub-steps keep fast-forward stable.
      let left = Math.min(dt, 0.5);
      while (left > 0 && !state.over) {
        step(Math.min(left, 0.05));
        left -= 0.05;
      }
      const out = events;
      events = [];
      return out;
    },
    /** Drop a pinch of flakes from the surface above (x, z). */
    feed(x, z) {
      if (state.over || state.cooldowns.feed > 0) return false;
      for (let i = 0; i < RULES.flakesPerFeed; i++) addFood('flake', x + rand(-1.5, 1.5), WORLD.ceiling - 1 - rand(0, 2), z + rand(-1.5, 1.5));
      state.cooldowns.feed = RULES.feedCooldown;
      return true;
    },
    dropPearl(x, z) {
      if (state.over || state.cooldowns.pearl > 0) return false;
      addFood('pearl', x, WORLD.ceiling - 1, z);
      state.cooldowns.pearl = RULES.pearlCooldown;
      return true;
    },
    addFish() {
      if (state.over || state.cooldowns.addFish > 0 || state.fish.length >= RULES.maxFish) return false;
      state.fish.push(createFish({ stage: 1 }));
      state.cooldowns.addFish = RULES.addFishCooldown;
      return true;
    },
  };
}
