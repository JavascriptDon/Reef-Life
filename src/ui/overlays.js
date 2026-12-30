// Moments that take over the screen: help, the first Radiant, and the end of a reef.
import { STAGES } from '../game/config.js';
import { el, clock, stageGlyph } from './dom.js';
import { lifeline, howTo } from './lobby.js';

// Keys for watching over the reef. Swimming keys are listed in the how-to text.
const KEYS = [['F', 'Feed'], ['P', 'Pearl'], ['A', 'Add fish'], ['Space', 'Pause'], ['1 2 4', 'Speed'], ['C', 'Follow or stop'], ['R', 'Reset camera'], ['N', 'Day or night'], ['M', 'Sound on or off'], ['Esc', 'Deselect'], ['H', 'This help']];

export function createHelp(root, { onOpen, onClose }) {
  const dialog = el('dialog.help', { 'aria-label': 'How to play' },
    el('h2', {}, 'How the reef works'),
    lifeline(),
    howTo(),
    el('p.camera-note', {}, 'Drag to look around. Scroll or pinch to swim closer.'),
    el('dl.keys', {}, KEYS.map(([k, what]) => el('div', {}, el('dt', {}, el('kbd', {}, k)), el('dd', {}, what)))),
    el('button.go', { type: 'button', onclick: () => dialog.close() }, 'Back to the reef'));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', onClose);
  root.append(dialog);
  return {
    get open() { return dialog.open; },
    toggle() {
      if (dialog.open) dialog.close();
      else {
        onOpen();
        dialog.showModal();
        dialog.scrollTop = 0;
      }
    },
  };
}

export function createCelebration(root, { onFollow }) {
  let timer = 0;
  let id = null;
  const title = el('h2', {}, '');
  const node = el('section.celebration', { hidden: true, role: 'status' },
    el('span.celebration-fish', { html: stageGlyph(5) }),
    title,
    el('p', {}, 'Your first Radiant. Keep feeding it: at Skyfin it can leave the sea.'),
    el('button.go', { type: 'button', onclick: () => { hide(); onFollow(id); } }, 'Swim beside it'));
  root.append(node);
  function hide() {
    clearTimeout(timer);
    node.hidden = true;
  }
  return {
    hide,
    show(fishId, name) {
      id = fishId;
      title.textContent = `${name} is Radiant`;
      node.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(hide, 9000);
    },
  };
}

/** The end of the game: someone has flown. */
export function createFinale(root, { onContinue, onRestart }) {
  const title = el('h2', { id: 'finale-title' }, '');
  const lead = el('p', {}, '');
  const list = el('dl.ending-stats');
  const stay = el('button.go', { type: 'button' }, '');
  const node = el('section.ending.finale', { hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'finale-title' },
    el('div.ending-card', {}, title, lead, list,
      el('div.ending-actions', {}, stay, el('button.quiet', { type: 'button', onclick: onRestart }, 'Start a new reef'))));
  stay.addEventListener('click', () => {
    node.hidden = true;
    onContinue();
  });
  root.append(node);
  return {
    hide() { node.hidden = true; },
    get open() { return !node.hidden; },
    show(state, name, player) {
      title.textContent = player ? 'You left the sea' : `${name} left the sea`;
      lead.textContent = player
        ? `From a tiny fry to the open sky. Now catch sky moths and fly to the ringed islands.`
        : 'A fish from your reef has grown wings and taken to the air. Life found a way up.';
      stay.textContent = player ? 'Keep flying' : 'Keep watching';
      const s = state.stats;
      const rows = [['Time', clock(state.time)], ['Generations', s.maxGeneration], ['Births', s.births], ['Deaths', s.deaths], ['Evolutions', s.evolutions]];
      list.replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v)))));
      node.hidden = false;
      stay.focus();
    },
  };
}

export function createEnding(root, { onRestart, onLobby }) {
  const list = el('dl.ending-stats');
  const lead = el('p', {}, '');
  const again = el('button.go', { type: 'button', onclick: onRestart }, 'Start a new reef');
  const node = el('section.ending', { hidden: true, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ending-title' },
    el('div.ending-card', {},
      el('h2', { id: 'ending-title' }, 'The reef is quiet'),
      lead, list,
      el('div.ending-actions', {}, again, el('button.quiet', { type: 'button', onclick: onLobby }, 'Choose other waters'))));
  root.append(node);
  return {
    hide() { node.hidden = true; },
    show(state) {
      const s = state.stats;
      lead.textContent = `The last fish in ${state.mode.name} is gone. The coral is still here, and so is the light.`;
      const rows = [['Lasted', clock(state.time)], ['Best stage', STAGES[s.bestStage].name], ['Generations', s.maxGeneration], ['Births', s.births], ['Deaths', s.deaths], ['Evolutions', s.evolutions]];
      list.replaceChildren(...rows.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v)))));
      node.hidden = false;
      again.focus();
    },
  };
}
