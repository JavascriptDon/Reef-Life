// In-game display: tally, goal track, toolbar, action buttons and the fish inspector.
import { STAGES, RULES } from '../game/config.js';
import { stageProgress } from '../game/evolution.js';
import { el, setText, clock, ICONS, stageGlyph } from './dom.js';

const TOP = STAGES.length - 1;
const PATTERNS = ['Plain', 'Striped', 'Spotted'];
const css = (hue, light) => `hsl(${Math.round(hue * 360)} 88% ${light}%)`;

export function createHud(root, on) {
  // A mouse click should not leave a button focused, or Space would press it again.
  const button = (cls, label, icon, action, key) => el(`button.${cls}`, {
    type: 'button', 'aria-label': label, title: key ? `${label} (${key})` : label, html: icon,
    onclick: (e) => { if (e.detail > 0) e.currentTarget.blur(); action(); },
  });

  // ---------- tally ----------
  const population = el('strong.pop', {}, '0');
  const stat = (label) => {
    const value = el('dd', {}, '0');
    return { value, node: el('div', {}, el('dt', {}, label), value) };
  };
  const generation = stat('Generation');
  const best = stat('Best stage');
  const births = stat('Births');
  const deaths = stat('Deaths');
  const elapsed = stat('Time');
  const sharkNote = el('p.shark-note');
  const sharkFollow = el('button.follow.shark-follow', { type: 'button', onclick: (e) => { if (e.detail > 0) e.currentTarget.blur(); on.followShark(); } }, 'Follow shark');
  const sharkPlay = el('button.follow.shark-follow', { type: 'button', onclick: (e) => { e.currentTarget.blur(); on.playShark(); } }, 'Play as shark');
  const shark = el('div.shark-row', { hidden: true }, sharkNote, sharkFollow, sharkPlay);					 
  const tally = el('section.tally', { 'aria-label': 'Reef status' },
    el('div.pop-wrap', {}, population, el('span', {}, 'fish')),
    el('dl', {}, generation.node, best.node, births.node, deaths.node, elapsed.node));

  // ---------- goal ----------
  const pips = STAGES.slice(1).map((s, i) => el('li', { html: stageGlyph(i + 1), title: s.name }));
  const leaderText = el('span', {}, '');
  const leaderBar = el('i');
  let leaderId = null;
  const leader = el('button.leader', { type: 'button', title: 'Look at the fish closest to Skyfin', onclick: (e) => { if (e.detail > 0) e.currentTarget.blur(); if (leaderId != null) on.select(leaderId); } },
    leaderText, el('span.bar', {}, leaderBar));
  const goal = el('section.goal', { 'aria-label': 'Goal: raise a Skyfin that can fly' }, el('ol.pips', {}, pips), leader, shark, el('p.challenge-line'));

  // ---------- toolbar ----------
  const pause = button('tool', 'Pause', ICONS.pause, on.pause, 'Space');
  const speeds = [1, 2, 4].map((s) => el('button', { type: 'button', 'aria-label': `Speed ${s} times`, title: `Speed ${s}x (${s})`, onclick: (e) => { if (e.detail > 0) e.currentTarget.blur(); on.speed(s); } }, `${s}x`));
  const tide = button('tool.tide', 'Turn day to night', '<span class="dial"><i></i></span>', on.tide, 'N');
  const dial = tide.querySelector('.dial');
  const mute = button('tool.mute', 'Turn sound off', ICONS.sound, on.sound, 'M');
  // Small screens only: clear the cards away and keep just the toolbar (and the steering pads).
  const mini = button('tool.mini', 'Hide cards', ICONS.hide, () => {
    const hidden = root.classList.toggle('minimised');
    const label = hidden ? 'Show cards' : 'Hide cards';
    mini.innerHTML = hidden ? ICONS.show : ICONS.hide;
    mini.setAttribute('aria-label', label);
    mini.title = label;
  });
  const toolbar = el('nav.toolbar', { 'aria-label': 'Game controls' },
    pause, el('div.speeds', { role: 'group', 'aria-label': 'Game speed' }, speeds),
    tide,
    mute,
    mini,
    button('tool', 'Reset camera', ICONS.camera, on.resetCamera, 'R'),
    button('tool', 'How to play', ICONS.help, on.help, 'H'),
    button('tool', 'Back to lobby', ICONS.leave, on.lobby));

  // ---------- actions ----------
  const makeAction = (id, label, key, icon, total, run) => {
    const wait = el('span.wait', { 'aria-hidden': 'true' });
    const node = el(`button.action.action-${id}`, { type: 'button', title: `${label} (${key})`, onclick: (e) => { if (e.detail > 0) e.currentTarget.blur(); run(); } },
      el('span.orb', {}, el('span.icon', { html: icon }), wait),
      el('span.action-label', {}, label, el('kbd', {}, key)));
    return { node, wait, total, last: -1 };
  };
  const actions = {
    feed: makeAction('feed', 'Feed', 'F', ICONS.feed, RULES.feedCooldown, on.feed),
    pearl: makeAction('pearl', 'Pearl', 'P', ICONS.pearl, RULES.pearlCooldown, on.pearl),
    addFish: makeAction('add', 'Add fish', 'A', ICONS.fish, RULES.addFishCooldown, on.addFish),
  };
  const dock = el('div.dock', { role: 'group', 'aria-label': 'Look after the reef' }, Object.values(actions).map((a) => a.node));

  // ---------- inspector ----------
  const name = el('h2', {}, '');
  const stageLine = el('p.stage-line', {}, '');
  const portrait = el('span.portrait', {});
  const meter = (label) => {
    const value = el('span', {}, '');
    const fill = el('i');
    return { value, fill, node: el('div.meter', {}, el('div', {}, el('span', {}, label), value), el('span.bar', {}, fill)) };
  };
  const growth = meter('Growth');
  const energy = meter('Energy');
  energy.node.classList.add('meter-energy');
  const fact = (label) => {
    const value = el('dd', {}, '');
    return { value, node: el('div', {}, el('dt', {}, label), value) };
  };
  const facts = {
    generation: fact('Generation'), children: fact('Young'), age: fact('Age'), pattern: fact('Pattern'),
    speed: fact('Speed'), sense: fact('Senses'), size: fact('Size'), fins: fact('Fins'),
  };
  const swatchA = el('i', { title: 'Body colour' });
  const swatchB = el('i', { title: 'Fin colour' });
  const follow = el('button.follow', { type: 'button', onclick: (e) => { if (e.detail > 0) e.currentTarget.blur(); on.follow(); } }, 'Follow');
  const inspector = el('aside.inspector', { 'aria-label': 'Selected fish', hidden: true },
    el('header', {}, portrait, el('div', {}, name, stageLine), button('tool.shut', 'Close', ICONS.close, on.deselect, 'Esc')),
    growth.node, energy.node,
    el('dl.facts', {}, Object.values(facts).map((f) => f.node)),
    el('footer', {}, el('span.swatches', {}, swatchA, swatchB), follow,
      el('button.follow', { type: 'button', onclick: (e) => { e.currentTarget.blur(); on.playAs(); } }, 'Play as')));

  const node = el('div.hud', { hidden: true }, el('div.corner', {}, tally, goal), toolbar, dock, inspector);
  root.append(node);

  let shownId = null;
  let shownStage = -1;

  function inspect(fish, following) {
    const open = !!fish;
    if (inspector.hidden === open) {
      inspector.hidden = !open;
      node.classList.toggle('inspecting', open);
    }
    if (!open) {
      shownId = null;
      return;
    }
    if (shownId !== fish.id || shownStage !== fish.stage) {
      shownId = fish.id;
      shownStage = fish.stage;
      portrait.innerHTML = stageGlyph(fish.stage);
      const t = fish.traits;
      const a = css(t.hue, 60);
      const b = css(t.accentHue, 62);
      inspector.style.setProperty('--fish-a', a);
      inspector.style.setProperty('--fish-b', b);
      setText(name, fish.name);
      setText(facts.pattern.value, PATTERNS[t.pattern]);
      setText(facts.speed.value, `${t.speed.toFixed(2)}x`);
      setText(facts.size.value, `${t.size.toFixed(2)}x`);
      setText(facts.fins.value, `${t.finLength.toFixed(2)}x`);
      setText(facts.sense.value, `${t.sense.toFixed(1)} m`);
      setText(facts.generation.value, fish.generation);
    }
    const egg = fish.stage === 0;
    const next = STAGES[fish.stage + 1];
    setText(stageLine, egg ? 'Egg' : next ? `${STAGES[fish.stage].name}, next ${next.name}` : `${STAGES[fish.stage].name}, fully grown`);
    const progress = egg ? Math.min(1, fish.eggTime / RULES.hatchSeconds) : stageProgress(fish);
    setText(growth.value, egg ? `Hatches in ${Math.max(0, Math.ceil(RULES.hatchSeconds - fish.eggTime))}s` : next ? `${fish.growth.toFixed(1)} of ${next.threshold}` : fish.growth.toFixed(1));
    growth.fill.style.transform = `scaleX(${progress.toFixed(3)})`;
    setText(energy.value, egg ? 'Resting' : `${Math.max(0, Math.round(fish.energy))} of ${RULES.maxEnergy}`);
    energy.fill.style.transform = `scaleX(${Math.max(0, fish.energy / RULES.maxEnergy).toFixed(3)})`;
    energy.node.classList.toggle('low', !egg && fish.energy < 30);
    setText(facts.children.value, fish.children);
    setText(facts.age.value, clock(fish.age));
    setText(follow, following ? 'Stop following' : 'Follow');
    follow.setAttribute('aria-pressed', following);
  }

  return {
    show() { node.hidden = false; },
    setMuted(muted) {
      const label = muted ? 'Turn sound on' : 'Turn sound off';
      mute.innerHTML = muted ? ICONS.muted : ICONS.sound;
      mute.setAttribute('aria-label', label);
      mute.title = `${label} (M)`;
    },
    setPlaying(playing) { node.classList.toggle('playing', playing); },
    hide() { node.hidden = true; inspect(null); },
    /** Small shake when an action is not ready yet. */
    refuse(id) {
      const n = actions[id].node;
      n.classList.remove('refused');
      void n.offsetWidth;
      n.classList.add('refused');
    },
    cooldowns(state) {
      for (const [id, a] of Object.entries(actions)) {
        const left = state.cooldowns[id];
        const k = Math.round((left / a.total) * 100);
        if (k === a.last) continue;
        a.last = k;
        a.wait.style.setProperty('--left', `${k}%`);
        a.node.classList.toggle('waiting', k > 0);
        setText(a.wait, left > 2 ? Math.ceil(left) : '');
      }
      actions.addFish.node.classList.toggle('full', state.fish.length >= RULES.maxFish);
    },
    update(state, { paused, speed, phase, selected, following, followingShark }) {
      setText(population, state.fish.length);
      setText(generation.value, state.stats.maxGeneration);
      setText(best.value, STAGES[state.stats.bestStage].name);
      setText(births.value, state.stats.births);
      setText(deaths.value, state.stats.deaths);
      setText(elapsed.value, clock(state.time));

      pips.forEach((p, i) => p.classList.toggle('lit', i + 1 <= state.stats.bestStage));
      let top = null;
      for (const f of state.fish) if (f.stage > 0 && (!top || f.growth > top.growth)) top = f;
      leaderId = top?.id ?? null;
      leader.disabled = !top;
      if (top) {
        const need = STAGES[TOP].threshold;
        setText(leaderText, top.stage === TOP ? `${top.name} is a ${STAGES[TOP].name}` : `${top.name} leads, ${top.growth.toFixed(1)} of ${need} to ${STAGES[TOP].name}`);
        leaderBar.style.transform = `scaleX(${Math.min(1, top.growth / need).toFixed(3)})`;
      } else setText(leaderText, 'Waiting for an egg to hatch');

      shark.hidden = !state.predator;
      if (state.predator) {
        const hunting = state.predator.rest === 0;
        setText(sharkNote, hunting ? 'The shark is hunting' : 'The shark is resting');
        sharkNote.classList.toggle('hunting', hunting);
		setText(sharkFollow, followingShark ? 'Stop following' : 'Follow shark');
        sharkFollow.setAttribute('aria-pressed', followingShark);																		 														 
      }

      if (pause.dataset.on !== String(paused)) {
        pause.dataset.on = String(paused);
        pause.innerHTML = paused ? ICONS.play : ICONS.pause;
        pause.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
        pause.title = paused ? 'Resume (Space)' : 'Pause (Space)';
        node.classList.toggle('paused', paused);
      }
      speeds.forEach((b, i) => b.setAttribute('aria-pressed', [1, 2, 4][i] === speed));
      dial.style.transform = `rotate(${Math.round(phase * 360 - 40)}deg)`;
      const dark = phase > 0.4 && phase < 0.85;
      const tideLabel = dark ? 'Turn night to day' : 'Turn day to night';
      if (tide.getAttribute('aria-label') !== tideLabel) {
        tide.setAttribute('aria-label', tideLabel);
        tide.title = `${tideLabel} (N)`;
        tide.classList.toggle('dark', dark);
      }
      inspect(selected, following);
    },
  };
}
