// The first screen: title, choice of waters, and how a life in the reef goes.
import { MODES, STAGES, FOOD, RULES } from '../game/config.js';
import { el, stageGlyph, clock, setText } from './dom.js';

/** The six life stages with the growth each one needs. Also used in the help dialog. */
export function lifeline() {
  const note = (s, i) => (i === 0 ? `Hatches in ${RULES.hatchSeconds}s` : i === 1 ? 'Growth 0' : `Growth ${s.threshold}`);
  return el('ol.lifeline', { 'aria-label': 'Life stages and the growth each one needs' },
    STAGES.map((s, i) => el(`li.life.life-${s.id}`, {},
      el('span.life-fish', { html: stageGlyph(i) }),
      el('strong', {}, s.name),
      el('span', {}, note(s, i)))));
}

export function howTo() {
  return el('ul.howto', {},
    el('li', {}, el('strong', {}, 'Swim. '), 'Play as a fish: W swims, A and D turn, Space rises, C dives, Shift dashes, E lays an egg once you are a well-fed adult.'),
    el('li', {}, el('strong', {}, 'Feed. '), `Click the water to scatter flakes there. Eating restores energy and adds growth: plankton +${FOOD.plankton.growth}, flakes +${FOOD.flake.growth}, a pearl +${FOOD.pearl.growth}.`),
    el('li', {}, el('strong', {}, 'Meet. '), 'Click a fish to see how it is doing, then follow it. Food you drop with the buttons lands above the fish you picked. Where a shark patrols, click it or press Follow shark to swim alongside, or Play as shark to steer it. Keep catching small fish, or you starve.'),
    el('li', {}, el('strong', {}, 'Raise. '), 'Well-fed adults lay eggs. Their young inherit colour, fins, pattern and speed, each a little different.'));
}

export function createLobby(root, { saves, onStart, onContinue }) {
  let chosen = MODES[0].id;
  const options = MODES.map((m) => {
    const input = el('input', { type: 'radio', name: 'waters', value: m.id, checked: m.id === chosen });
    input.addEventListener('change', () => { chosen = m.id; offerShark(); disarm(); });
    return el(`label.water.water-${m.id}`, {}, input,
      el('span.water-mark', { 'aria-hidden': 'true' }),
      el('span.water-text', {}, el('strong', {}, m.name), el('span', {}, m.blurb)),
      el('span.water-count', {}, `${m.fish} fish`));
  });
  const resume = el('button.go', { type: 'button', onclick: () => { const saved = saves.read(); if (saved) onContinue(saved); } }, 'Continue your reef');
  const about = el('p.saved-note', {}, '');
  const saved = el('div.saved', {}, resume, about);
  const play = el('button.go', { type: 'submit' }, 'Play as a fish');
  const watch = el('button.quiet.watch', { type: 'button' }, 'Watch over the reef');
  const hunt = el('button.quiet.watch', { type: 'button' }, 'Play as the shark');
  const offerShark = () => { hunt.hidden = !MODES.find((m) => m.id === chosen).predator; };																				 
  const keep = el('input', { type: 'checkbox', checked: saves.enabled });
  keep.addEventListener('change', () => saves.setEnabled(keep.checked));
  const form = el('form.waters', {}, saved,
    el('fieldset', {}, el('legend', {}, 'Choose your waters'), options),
    play, watch, hunt,
    el('label.keep', {}, keep, el('span', {}, 'Save my reef between visits')));

  // A new reef replaces the saved one, so that takes a second tap.
  let armed = null;
  const disarm = () => {
    armed = null;
    setText(play, saves.read() ? 'Play in a new reef' : 'Play as a fish');
    setText(watch, saves.read() ? 'Watch a new reef' : 'Watch over the reef');
	setText(hunt, saves.read() ? 'Be the shark in a new reef' : 'Play as the shark');
  };
  const startNew = (button, as) => {
    if (saves.enabled && saves.read() && armed !== button) {
      disarm();
      armed = button;
      setText(button, 'Tap again to replace saved reef');
      return;
    }
    onStart(chosen, as);
  };
  watch.addEventListener('click', () => startNew(watch, false));
  hunt.addEventListener('click', () => startNew(hunt, 'shark'));									  
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    startNew(play, true);
  });

  function refresh() {
    const data = saves.read();
    saved.hidden = !data;
    if (data) {
      const mode = MODES.find((m) => m.id === data.sim.mode) ?? MODES[0];
      setText(about, `${mode.name}, ${data.sim.fish.length} fish, ${clock(data.sim.time)} played`);
    }
    disarm();
  }
  offerShark();			
  refresh();
  const node = el('main.lobby', {},
    el('div.lobby-top', {},
      el('header.masthead', {},
        el('h1', {}, el('span', {}, 'Reef'), el('span.of', {}, 'of'), el('span', {}, 'Life')),
        el('p', {}, 'Every fish here hatches small and plain. Feed one well enough, for long enough, and it grows wings. Fly out of the sea to win.')),
      form),
    el('section.lobby-how', { 'aria-label': 'How to play' }, lifeline(), howTo()));
  root.append(node);

  return {
    show() {
	  refresh();		
      node.hidden = false;
      node.scrollTop = 0;
    },
    hide() { node.hidden = true; },
  };
}
