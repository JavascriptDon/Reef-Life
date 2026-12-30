// Tuning values for the whole game. No Three.js or DOM in here.

export const WORLD = {
  halfWidth: 30, // x runs from -halfWidth to +halfWidth
  halfDepth: 20, // z
  floor: 0, // y of the seabed
  ceiling: 18, // y of the water surface
  sky: 34, // as high as a Skyfin can fly
};

// A fish advances when its growth reaches the next stage's threshold.
export const STAGES = [
  { id: 'egg', name: 'Egg', threshold: 0, size: 0.35, speed: 0, lifespan: Infinity },
  { id: 'fry', name: 'Fry', threshold: 0, size: 0.5, speed: 2.6, lifespan: 90 },
  { id: 'juvenile', name: 'Juvenile', threshold: 3, size: 0.8, speed: 3.2, lifespan: 140 },
  { id: 'adult', name: 'Adult', threshold: 9, size: 1.15, speed: 3.6, lifespan: 220 },
  { id: 'elder', name: 'Elder', threshold: 20, size: 1.5, speed: 3.4, lifespan: 300 },
  { id: 'radiant', name: 'Radiant', threshold: 36, size: 1.9, speed: 4.0, lifespan: 420 },
  { id: 'skyfin', name: 'Skyfin', threshold: 55, size: 2.1, speed: 4.6, lifespan: 600 },
];

export const RADIANT = 5;
export const SKYFIN = 6; // the final form: it can leave the water
export const FLIGHT_GOAL = WORLD.ceiling + 8; // fly this high to finish the game

export const FOOD = {
  plankton: { energy: 14, growth: 1, sink: 0.15, life: 60 },
  flake: { energy: 24, growth: 1.5, sink: 0.7, life: 30 },
  pearl: { energy: 40, growth: 8, sink: 1.4, life: 40 },
};

export const RULES = {
  maxEnergy: 100,
  drain: 1.1, // energy per second
  hungryBelow: 85,
  hatchSeconds: 6,
  breedEnergy: 72,
  breedCost: 34,
  breedCooldown: 28,
  maxFish: 60,
  maxFood: 140,
  flakesPerFeed: 6,
  feedCooldown: 1.2,
  pearlCooldown: 20,
  addFishCooldown: 8,
};

// When you swim as a fish yourself.
export const PLAY = {
  cruise: 1.25, // speed multiplier over the fish's own speed
  dash: 2.1,
  dashDrain: 2.5, // extra energy per second while dashing
  turnRate: 2.4, // radians per second
  magnet: 2.8, // food this close drifts into your mouth
};

// When you swim as the shark. Speeds are metres per second.
export const SHARK = {
  drift: 1.2,
  cruise: 5,
  dash: 8,
  turnRate: 2,
  climb: 3,
  mouth: 2.8, // from the middle of the body to the jaws
  bite: 1.9,
  digest: 4, // seconds before the next catch
  maxEnergy: 100,
  drain: 1.8, // energy per second, only while you are the shark
  dashDrain: 1.5, // extra while dashing
  meal: [0, 20, 30, 45], // energy from a fish, by its stage
  lowEnergy: 30,
  fewPrey: 6, // while you hunt, newcomers drift in when there are fewer than this
  newcomerEvery: 5, // seconds
};
// Lobby choices.
export const MODES = [
  { id: 'calm', name: 'Calm Lagoon', blurb: 'Plenty of plankton, no predator.', fish: 10, planktonRate: 2.2, predator: false },
  { id: 'wild', name: 'Wild Reef', blurb: 'Food is scarcer and a shark patrols.', fish: 12, planktonRate: 1.6, predator: true },
  { id: 'deep', name: 'Lean Waters', blurb: 'Little food. Your feeding matters.', fish: 8, planktonRate: 0.8, predator: true },
];
