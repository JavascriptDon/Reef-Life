// Evolution: stage thresholds (growth within one life) and inherited traits (across generations).
import { STAGES } from './config.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const jitter = (v, amount) => v + (Math.random() * 2 - 1) * amount;

export function randomTraits() {
  return {
    hue: Math.random(), // 0..1 body colour
    accentHue: Math.random(), // 0..1 fin colour
    speed: jitter(1, 0.15), // multiplier
    sense: jitter(9, 2), // food detection radius
    size: jitter(1, 0.12), // multiplier
    finLength: jitter(1, 0.25), // multiplier
    pattern: Math.floor(Math.random() * 3), // 0 plain, 1 stripes, 2 spots
  };
}

export function inheritTraits(parent) {
  return {
    hue: (jitter(parent.hue, 0.06) + 1) % 1,
    accentHue: (jitter(parent.accentHue, 0.08) + 1) % 1,
    speed: clamp(jitter(parent.speed, 0.09), 0.6, 1.8),
    sense: clamp(jitter(parent.sense, 1.2), 4, 18),
    size: clamp(jitter(parent.size, 0.07), 0.7, 1.45),
    finLength: clamp(jitter(parent.finLength, 0.14), 0.5, 2),
    pattern: Math.random() < 0.12 ? Math.floor(Math.random() * 3) : parent.pattern,
  };
}

/** Returns the stage index a fish with this growth has earned (never below Fry once hatched). */
export function stageForGrowth(growth) {
  let index = 1;
  for (let i = 2; i < STAGES.length; i++) {
    if (growth >= STAGES[i].threshold) index = i;
  }
  return index;
}

/** 0..1 progress from the current stage towards the next one (1 at the final stage). */
export function stageProgress(fish) {
  if (fish.stage === 0) return 0;
  const next = STAGES[fish.stage + 1];
  if (!next) return 1;
  const from = STAGES[fish.stage].threshold;
  return clamp((fish.growth - from) / (next.threshold - from), 0, 1);
}
