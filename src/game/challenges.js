// Goals to work towards. Pure rules: each one reads the simulation state.
import { RADIANT } from './config.js';

const ELDER = 4;
const count = (value, goal) => `${Math.min(value, goal)} of ${goal}`;

export const CHALLENGES = [
  {
    id: 'nursery', name: 'Welcome 20 young',
    done: (s) => s.stats.births >= 20,
    progress: (s) => count(s.stats.births, 20),
  },
  {
    id: 'elder3', name: 'Raise a third-generation Elder',
    done: (s) => s.fish.some((f) => f.stage >= ELDER && f.generation >= 3),
    progress: (s) => {
      const best = Math.max(0, ...s.fish.filter((f) => f.stage >= ELDER).map((f) => f.generation));
      return best ? `best Elder is generation ${best}` : `no Elder yet, generation ${s.stats.maxGeneration} born`;
    },
  },
  {
    id: 'eggs', name: 'Lay 3 eggs as a fish', swimOnly: true,
    done: (s) => s.stats.playerEggs >= 3,
    progress: (s) => count(s.stats.playerEggs, 3),
  },
  {
    id: 'shark', name: 'Raise a Radiant in shark waters', sharkOnly: true,
    done: (s) => s.mode.predator && s.fish.some((f) => f.stage >= RADIANT),
    progress: (s) => (s.mode.predator ? 'not yet' : 'play Wild Reef or Lean Waters'),
  },
  {
    id: 'hunter', name: 'Catch 10 fish in one shark hunt', huntOnly: true,
    done: (s) => s.sharkCatches >= 10,
    progress: (s) => (s.mode.predator ? count(s.sharkCatches, 10) : 'play Wild Reef or Lean Waters'),
  },
  {
    id: 'survivor', name: 'Survive 3 minutes as the shark', huntOnly: true,
    done: (s) => s.sharkTime >= 180,
    progress: (s) => (s.mode.predator ? `${count(Math.floor(s.sharkTime), 180)} seconds` : 'play Wild Reef or Lean Waters'),
  },
  {
    id: 'sky', name: 'Fly out of the sea as a fish', swimOnly: true,
    done: (s) => s.playerFlew,
    progress: () => 'become a Skyfin, then hold Up or Space',
  },
  {
    id: 'moths', name: 'Catch 10 sky moths', swimOnly: true,
    done: (s) => s.sky.caught >= 10,
    progress: (s) => count(s.sky.caught, 10),
  },
  {
    id: 'isles', name: 'Visit all 3 islands', swimOnly: true,
    done: (s) => s.sky.visited.every(Boolean),
    progress: (s) => count(s.sky.visited.filter(Boolean).length, 3),
  },
];

/** The first unfinished challenge that can be completed in this reef, the way you are playing it. */
export function nextChallenge(finished, state, playing) {
  const open = CHALLENGES.filter((c) => !finished.has(c.id) && (!c.swimOnly || playing) && (!c.sharkOnly || state.mode.predator) && (!c.huntOnly || state.sharkPlayer));
  // While you are the shark, hunting goals come first.
  return open.find((c) => c.huntOnly) ?? open[0] ?? null;
}
