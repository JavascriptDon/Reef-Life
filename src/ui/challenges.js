// Shows the challenges: the next one on your cards, the full list in help, and a banner when one is done.
import { CHALLENGES, nextChallenge } from '../game/challenges.js';
import { el, setText } from './dom.js';

const STORE = 'reef-challenges';

export function createChallenges(root, { onDone }) {
  let finished = new Set();
  try { finished = new Set(JSON.parse(localStorage.getItem(STORE)) ?? []); } catch { /* storage blocked or damaged */ }

  const lines = [...root.querySelectorAll('.challenge-line')];
  const banner = el('div.challenge-done', { role: 'status', hidden: true });
  const items = CHALLENGES.map((c) => {
    const note = el('span');
    return { c, note, node: el('li', {}, el('strong', {}, c.name), note) };
  });
  const list = el('section.challenges', {}, el('h3', {}, 'Challenges'), el('ul', {}, items.map((i) => i.node)));
  root.querySelector('.help h2').before(list);
  root.append(banner);
  let timer = 0;

  return {
    hide() { banner.hidden = true; },
    update(state, playing) {
      const fresh = CHALLENGES.filter((c) => !finished.has(c.id) && c.done(state));
      if (fresh.length) {
        for (const c of fresh) finished.add(c.id);
        try { localStorage.setItem(STORE, JSON.stringify([...finished])); } catch { /* storage blocked */ }
        banner.replaceChildren(el('strong', {}, 'Challenge complete'), ...fresh.map((c) => el('span', {}, c.name)));
        banner.hidden = false;
        clearTimeout(timer);
        timer = setTimeout(() => { banner.hidden = true; }, 4500);
        onDone();
      }
      const next = nextChallenge(finished, state, playing);
      const text = next ? `Challenge: ${next.name} (${next.progress(state)})` : 'All challenges here are done';
      for (const line of lines) setText(line, text);
      for (const { c, note, node } of items) {
        node.classList.toggle('done', finished.has(c.id));
        setText(note, finished.has(c.id) ? 'Done' : c.progress(state));
      }
    },
  };
}
