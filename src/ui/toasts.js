// Notifications. Events are gathered by kind and released one at a time, so a busy reef never floods the screen.
import { STAGES } from '../game/config.js';
import { el } from './dom.js';

const GAP = 1300; // ms between toasts
const SHOW = 4600;
const MAX_VISIBLE = 3;
// Most important first.
const ORDER = ['notice', 'milestone', 'shark', 'death', 'evolve', 'birth', 'hatch'];

const WORDING = {
  notice: (list) => list.at(-1).text,
  milestone: (list) => `${list.at(-1).name} is your first ${STAGES[list.at(-1).stage].name}`,
  shark: (list) => {
    const who = list[0].byPlayer ? 'You caught' : 'The shark took';
    return list.length > 1 ? `${who} ${list.length} fish` : `${who} ${list[0].name}`;
  },
  death: (list) => {
    if (list.length > 1) {
      const hungry = list.filter((e) => e.cause === 'hunger').length;
      return hungry === list.length ? `${hungry} fish starved` : hungry ? `${list.length} fish died, ${hungry} of hunger` : `${list.length} fish died of old age`;
    }
    return list[0].cause === 'hunger' ? `${list[0].name} starved` : `${list[0].name} died of old age`;
  },
  evolve: (list) => (list.length > 1 ? `${list.length} fish grew up a stage` : `${list[0].name} grew into ${/^[AE]/.test(STAGES[list[0].stage].name) ? 'an' : 'a'} ${STAGES[list[0].stage].name}`),
  birth: (list) => (list.length > 1 ? `${list.length} new eggs in the reef` : `${list[0].parentName} laid an egg, generation ${list[0].generation}`),
  hatch: (list) => (list.length > 1 ? `${list.length} eggs hatched` : `${list[0].name} hatched`),
};

export function createToasts(root) {
  const stack = el('div.toasts', { role: 'log', 'aria-live': 'polite', 'aria-label': 'Reef news' });
  root.append(stack);
  let waiting = {};
  let last = 0;

  function show(kind, text) {
    const node = el(`p.toast.toast-${kind}`, {}, text);
    stack.append(node);
    while (stack.children.length > MAX_VISIBLE) stack.firstChild.remove();
    setTimeout(() => {
      node.classList.add('leaving');
      setTimeout(() => node.remove(), 350);
    }, SHOW);
  }

  return {
    clear() {
      waiting = {};
      stack.replaceChildren();
    },
    say(text) { (waiting.notice ??= []).push({ text }); },
    event(e) {
      let kind = e.type;
      if (kind === 'death' && e.cause === 'shark') kind = 'shark';
      if (!WORDING[kind]) return;
      // The milestone already tells this story.
      if (kind === 'milestone' && waiting.evolve) waiting.evolve = waiting.evolve.filter((x) => x.name !== e.name);
      (waiting[kind] ??= []).push(e);
    },
    update(now) {
      if (now - last < GAP) return;
      const kind = ORDER.find((k) => waiting[k]?.length);
      if (!kind) return;
      last = now;
      show(kind, WORDING[kind](waiting[kind]));
      delete waiting[kind];
    },
  };
}
