// Swimming as a fish: your status, on-screen controls, and what happens when your fish dies.
import { STAGES, RULES, SKYFIN, WORLD, SHARK } from '../game/config.js';
import { stageProgress } from '../game/evolution.js';
import { el, setText, stageGlyph, clock } from './dom.js';

const HELD = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'slow', ArrowDown: 'slow', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'up', KeyC: 'down', KeyQ: 'down', ShiftLeft: 'dash', ShiftRight: 'dash' };

export function createPlay(root, { onEgg, onStop, onContinue, onNew }) {
  const keys = new Set(); // keyboard codes held
  const touches = new Map(); // pointerId -> control name

  const hold = (name, label) => {
    const node = el(`button.pad.pad-${name}`, { type: 'button', 'aria-label': label }, label);
    node.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      node.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, name);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, (e) => touches.delete(e.pointerId));
    node.addEventListener('contextmenu', (e) => e.preventDefault());
    return node;
  };

  const portrait = el('span.portrait');
  const title = el('h2', {}, '');
  const hint = el('p.stage-line', {}, '');
  const meter = (label, cls) => {
    const value = el('span', {}, '');
    const fill = el('i');
    return { value, fill, node: el(`div.meter${cls}`, {}, el('div', {}, el('span', {}, label), value), el('span.bar', {}, fill)) };
  };
  const growth = meter('Growth', '');
  const energy = meter('Energy', '.meter-energy');
  const egg = el('button.follow', { type: 'button', onclick: (e) => { e.currentTarget.blur(); onEgg(); } }, 'Lay egg (E)');
  const stop = el('button.quiet', { type: 'button', onclick: (e) => { e.currentTarget.blur(); onStop(); } }, 'Just watch');
  const tally = el('p.shark-tally', { hidden: true });													  
  const card = el('section.me', { 'aria-label': 'Your fish' },
    el('header', {}, portrait, el('div', {}, title, hint)),
    growth.node, energy.node, tally,
    el('p.challenge-line'),				   
    el('footer', {}, egg, stop));
  const pads = el('div.pads', {},
    el('div.pad-group.steer', {}, hold('forward', 'Swim'), hold('left', 'Left'), hold('slow', 'Slow'), hold('right', 'Right')),
    el('div.pad-group.depth', {}, hold('up', 'Up'), hold('dash', 'Dash'), hold('down', 'Down')));
  const keyHint = el('p.key-hint', {}, 'W swim, A and D turn, Space up, C down, Shift dash, Esc pause');
  const node = el('div.play', { hidden: true }, card, pads, keyHint);

  const fallenTitle = el('h2', { id: 'fallen-title' }, '');
  const fallenText = el('p', {}, '');
  const heirButton = el('button.go', { type: 'button' }, '');
  let heirId = null;
  heirButton.addEventListener('click', () => (heirId == null ? onNew() : onContinue(heirId)));
  const fresh = el('button.quiet', { type: 'button', onclick: () => onNew() }, 'Hatch as a new fry');
  const fallen = el('section.ending.fallen', { hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fallen-title' },
    el('div.ending-card', {}, fallenTitle, fallenText, el('div.ending-actions', {}, heirButton, fresh, el('button.quiet', { type: 'button', onclick: () => onStop() }, 'Just watch'))));
  root.append(node, fallen);

  const releaseAll = () => {
    keys.clear();
    touches.clear();
  };
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', releaseAll);

  let shownStage = -1;
  /** The same card and controls serve a fish or the shark. */
  const dress = (shark) => {
    card.classList.toggle('as-shark', shark);
    card.setAttribute('aria-label', shark ? 'Your shark' : 'Your fish');
    for (const n of [portrait, growth.node, egg]) n.hidden = shark;
    setText(energy.node.querySelector('span'), shark ? 'Hunger' : 'Energy');
    tally.hidden = !shark;
  };
  return {
    releaseAll,
    /** Returns true if this key steers the fish. */
    keydown(e) {
      if (!HELD[e.code]) return false;
      e.preventDefault();
      keys.add(e.code);
      return true;
    },
    readInput(input) {
      const on = new Set([...[...keys].map((k) => HELD[k]), ...touches.values()]);
      const has = (n) => (on.has(n) ? 1 : 0);
      input.turn = has('right') - has('left');
      input.thrust = has('forward') - has('slow');
      input.lift = has('up') - has('down');
      input.dash = on.has('dash');
    },
    show(shark = false) {
      dress(shark);
      node.hidden = false;
      shownStage = -1;
    },
    hide() {
      node.hidden = true;
      fallen.hidden = true;
      releaseAll();
    },
    get fallen() { return !fallen.hidden; },
    updateShark(predator, fed, caught, left) {
      setText(title, 'You are the shark');
      const low = fed < SHARK.lowEnergy;
      setText(hint, predator.rest > 0 ? `Digesting, ${Math.ceil(predator.rest)}s` : low ? 'Starving: catch a fish now' : 'Bite fry, juveniles and adults');
      setText(energy.value, `${Math.ceil(fed)} of ${SHARK.maxEnergy} fed`);
      energy.fill.style.transform = `scaleX(${(fed / SHARK.maxEnergy).toFixed(3)})`;
      energy.node.classList.toggle('low', low);
      setText(tally, `Fish caught: ${caught}. Fish in the reef: ${left}`);
    },
    update(fish, canLay, sky) {
      const isEgg = fish.stage === 0;
      const next = STAGES[fish.stage + 1];
      if (shownStage !== fish.stage) {
        shownStage = fish.stage;
        portrait.innerHTML = stageGlyph(fish.stage);
      }
      setText(title, `You are ${fish.name}`);
      setText(hint, isEgg ? 'Waiting to hatch' : fish.stage === SKYFIN && fish.energy >= 30 ? (fish.position.y > WORLD.ceiling ? `Islands ${sky.visited.filter(Boolean).length} of ${sky.visited.length}, moths caught ${sky.caught}` : 'Hold Space to burst out of the sea') : canLay ? 'You are ready to lay an egg' : fish.energy < 30 ? 'Hungry: swim into food' : next ? `${STAGES[fish.stage].name}, eat to become ${next.name}` : `${STAGES[fish.stage].name}, fully grown`);
      setText(growth.value, next ? `${fish.growth.toFixed(1)} of ${next.threshold}` : fish.growth.toFixed(1));
      growth.fill.style.transform = `scaleX(${stageProgress(fish).toFixed(3)})`;
      setText(energy.value, `${Math.max(0, Math.round(fish.energy))} of ${RULES.maxEnergy}`);
      energy.fill.style.transform = `scaleX(${Math.max(0, fish.energy / RULES.maxEnergy).toFixed(3)})`;
      energy.node.classList.toggle('low', fish.energy < 30);
      egg.disabled = !canLay;
    },
    showFallen(name, cause, heir) {
      releaseAll();
      heirId = heir?.id ?? null;
      setText(fallenTitle, cause === 'shark' ? 'The shark got you' : cause === 'hunger' ? 'You starved' : 'A long life ends');
      setText(fallenText, heir ? `${name} is gone, but the family swims on.` : `${name} is gone and left no young. A new fry can take your place.`);
      setText(heirButton, heir ? `Swim on as ${heir.name}` : 'Hatch as a new fry');
      fresh.hidden = !heir;
      fallen.hidden = false;
      heirButton.focus();
    },
    showStarved(caught, seconds) {
      releaseAll();
      heirId = null;
      setText(fallenTitle, 'The shark starved');
      setText(fallenText, `You caught ${caught} fish and lasted ${clock(seconds)}.`);
      setText(heirButton, 'Hunt again');
      fresh.hidden = true;
      fallen.hidden = false;
      heirButton.focus();
    },
    hideFallen() { fallen.hidden = true; },
  };
}
