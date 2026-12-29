// The first screen: title, choice of waters, and how a life in the reef goes.
import { MODES, STAGES, FOOD, RULES } from '../game/config.js';
import { el, stageGlyph } from './dom.js';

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
    el('li', {}, el('strong', {}, 'Meet. '), 'Click a fish to see how it is doing, then follow it. Food you drop with the buttons lands above the fish you picked.'),
    el('li', {}, el('strong', {}, 'Raise. '), 'Well-fed adults lay eggs. Their young inherit colour, fins, pattern and speed, each a little different.'));
}

export function createLobby(root, { onStart }) {
  let chosen = MODES[0].id;
  const options = MODES.map((m) => {
    const input = el('input', { type: 'radio', name: 'waters', value: m.id, checked: m.id === chosen });
    input.addEventListener('change', () => { chosen = m.id; });
    return el(`label.water.water-${m.id}`, {}, input,
      el('span.water-mark', { 'aria-hidden': 'true' }),
      el('span.water-text', {}, el('strong', {}, m.name), el('span', {}, m.blurb)),
      el('span.water-count', {}, `${m.fish} fish`));
  });
  const form = el('form.waters', {},
    el('fieldset', {}, el('legend', {}, 'Choose your waters'), options),
    el('button.go', { type: 'submit' }, 'Play as a fish'),
    el('button.quiet.watch', { type: 'button', onclick: () => onStart(chosen, false) }, 'Watch over the reef'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onStart(chosen, true);
  });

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
      node.hidden = false;
      node.scrollTop = 0;
    },
    hide() { node.hidden = true; },
  };
}
