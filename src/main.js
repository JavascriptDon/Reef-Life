// Bootstrap, main loop, camera and input.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WORLD, STAGES, RADIANT } from './game/config.js';
import { createSimulation } from './game/simulation.js';
import { uniforms, clamp, lerp, damp } from './render/shared.js';
import { createWorld, seabedHeight } from './render/world.js';
import { createFishView, fishScale } from './render/fishView.js';
import { createItems } from './render/items.js';
import { createSkyView } from './render/sky.js';
import { islandHeight } from './game/sky.js';											
import { createParticles } from './render/particles.js';
import { createLobby } from './ui/lobby.js';
import { createHud } from './ui/hud.js';
import { createToasts } from './ui/toasts.js';
import { createHelp, createCelebration, createEnding, createFinale } from './ui/overlays.js';
import { el } from './ui/dom.js';
import { createPlay } from './ui/play.js';
import { createSound } from './sound.js';
import { createSaves } from './save.js';
import { createChallenges } from './ui/challenges.js';												  

const canvas = document.getElementById('reef');
const ui = document.getElementById('ui');

function start() {
  const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = Math.min(window.innerWidth, window.innerHeight) < 560;

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 320);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: compact ? 2 : 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.75, 0.82);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const world = createWorld(scene, { detail: compact ? 0.6 : 1 });
  const particles = createParticles(scene, { vents: world.vents, detail: compact ? 0.6 : 1 });
  const fishView = createFishView(scene);
  const items = createItems(scene, particles);
  const skyView = createSkyView(scene);									   

  let ratio = Math.min(window.devicePixelRatio || 1, compact ? 1.75 : 1.5);
  function resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.fov = w < h ? 66 : 50;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    uniforms.uPx.value = (h * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- camera ----------
  const HOME = { position: new THREE.Vector3(5, 9.5, 33), target: new THREE.Vector3(0, 7.4, -1) };
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = 46;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.minPolarAngle = Math.PI * 0.2;
  controls.rotateSpeed = 0.6;
  let glide = null; // scripted camera move
  let approach = 0; // seconds left of easing towards a followed fish
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  controls.addEventListener('start', () => {
    glide = null;
    approach = 0;
  });
  function glideTo(position, target, duration) {
    glide = { fromP: camera.position.clone(), fromT: controls.target.clone(), position: position.clone(), target: target.clone(), t: 0, duration: calmMotion.matches ? 0.01 : duration };
  }

  // ---------- game state ----------
  let screen = 'lobby'; // 'lobby' | 'game'
  let sim = null;
  let paused = false;
  let speed = 1;
  let selectedId = null;
  let following = false;
  let followingShark = false;						 
  let celebrated = false;
  let demoFeed = 4;
  let playing = false; // swimming as a fish or as the shark
  const asShark = () => playing && sim.state.sharkPlayer;						 

  /** The lobby runs a real reef, stocked with every life stage so the title screen shows where this goes. */
  function stockLobby() {
    sim = createSimulation('calm');
    const cast = [5, 4, 4, 3, 3, 3, 2, 2, 1, 1];
    sim.state.fish.forEach((f, i) => {
      f.stage = cast[i % cast.length];
      f.growth = STAGES[f.stage].threshold;
      if (i < 5) {
        f.position.x = -4 + i * 4.2;
        f.position.y = 6 + (i % 3) * 2.4;
        f.position.z = 6 + (i % 2) * 5;
      }
    });
    sim.state.stats.bestStage = RADIANT;
  }

  function clearScene() {
    fishView.clear();
    items.reset();
    particles.clear();
    toasts.clear();
    celebration.hide();
    ending.hide();
    finale.hide();
	challenges.hide();				  
    play.hide();
    hud.setPlaying(false);
    playing = false;
    selectedId = null;
    following = false;
	followingShark = false;					   
  }

  // ---------- saving ----------
  const saves = createSaves();
  let saveClock = 0;
  function saveReef() {
    if (screen !== 'game') return;
    if (sim.state.over) saves.clear();
    else saves.write({ sim: sim.snapshot(), playing, phase: world.phase, celebrated });
  }
  window.addEventListener('pagehide', saveReef);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveReef(); });
  function enterLobby() {
	saveReef();		   
    clearScene();
    screen = 'lobby';
    paused = false;
    stockLobby();
    hud.hide();
    lobby.show();
    controls.enabled = false;
    glide = null;
  }

  let modeId = 'calm';
/** as: false to watch, true to swim as a fish, 'shark' to be the shark. */
  function enterGame(id, as = false, saved = null) {
    modeId = id;
    clearScene();
    screen = 'game';
    paused = false;
    speed = 1;
    celebrated = saved?.celebrated ?? false;
    sim = createSimulation(id, saved?.sim);
    world.setPhase(saved?.phase ?? 0.06);
    lobby.hide();
    hud.show();
    controls.enabled = true;
    controls.minAzimuthAngle = -Infinity;
    glideTo(HOME.position, HOME.target, 2.6);
    if (as === 'shark' || (as && sim.state.sharkPlayer)) startShark();
    else if (as) startPlaying((saved && sim.possess(sim.state.playerId)) || sim.spawnPlayer());
    else toasts.say(saved ? 'Welcome back to your reef.' : 'Click the water to feed. Click a fish to meet it.');
    refreshHud();
	saveReef();				  
  }

  // ---------- playing as a fish ----------
  function takeControls() {	  
    playing = true;
    paused = false;
    speed = 1;
    glide = null;
    following = false;
    followingShark = false;
    controls.enabled = false;
    hud.setPlaying(true);
    play.releaseAll();
    play.hideFallen();
    play.show(sim.state.sharkPlayer);						  
    canvas.style.cursor = 'default';
  }
  function startPlaying(fish) {
    if (!fish) return;
    selectedId = fish.id;
    takeControls();
    play.update(fish, sim.canLayEgg(), sim.state.sky);
    toasts.say(`You are ${fish.name}. Swim into food to grow.`);
    refreshHud();
  }
  function startShark() {
    if (!sim.possessShark()) return;
    selectedId = null;
    takeControls();
    toasts.say('You are the shark. Swim into small fish to catch them.');
    refreshHud();
  }						 
 function stopPlaying() {
    const shark = asShark();
    const fish = selectedFish();
    if (shark) sim.releaseShark();
    else sim.release();
    playing = false;
    paused = false;
    play.hide();
    hud.setPlaying(false);
    controls.enabled = true;
    if (shark) {
      const p = sim.state.predator.position;
      controls.target.set(p.x, p.y, p.z);
      followingShark = true;
      approach = 1.2;
    } else if (fish) {
      controls.target.set(fish.position.x, fish.position.y, fish.position.z);
      following = true;
      approach = 1.2;
    } else {
      selectedId = null;
      glideTo(HOME.position, HOME.target, 1.5);
    }
    refreshHud();
  }
  function layEgg() {
    if (playing && !paused && sim.layEgg()) particles.burst('birth', selectedFish().position);
  }

  const selectedFish = () => (selectedId == null ? null : sim.state.fish.find((f) => f.id === selectedId) ?? null);

  function select(id) {
    if (playing) return;
    selectedId = id;
	followingShark = false;					   
    if (id == null) following = false;
    refreshHud();
  }
 
 /** The shark is not a fish you can inspect, so following it closes the fish card. */
  function toggleSharkFollow() {
    if (playing || !sim.state.predator) return;
    followingShark = !followingShark;
    if (followingShark) {
      selectedId = null;
      following = false;
      glide = null;
      approach = 1.8;
    }
    refreshHud();
  }																					   
  function toggleFollow(force) {
	if (followingShark) {
      toggleSharkFollow();
      return;
    }
    if (!selectedFish()) return;
    following = force ?? !following;
    if (following) {
      glide = null;
      approach = 1.8;
    }
    refreshHud();
  }

  // ---------- player actions ----------
  /** Buttons and keys aim above the chosen fish, or near the middle of the view. */
  function aim() {
    const f = selectedFish();
    if (f) return { x: f.position.x + f.velocity.x * 0.6, z: f.position.z + f.velocity.z * 0.6 };
    return {
      x: clamp(controls.target.x + (Math.random() - 0.5) * 14, -24, 24),
      z: clamp(controls.target.z + (Math.random() - 0.5) * 10, -14, 14),
    };
  }
  const canAct = () => screen === 'game' && !playing && !paused && !sim.state.over && !help.open;
  function feedAt(x, z) {
    if (!canAct()) return;
    if (sim.feed(x, z)) particles.splash(x, z);
    else hud.refuse('feed');
  }
  function feed() {
    const p = aim();
    feedAt(p.x, p.z);
  }
  function pearl() {
    if (!canAct()) return;
    const p = aim();
    if (sim.dropPearl(p.x, p.z)) particles.splash(p.x, p.z);
    else hud.refuse('pearl');
  }
  function addFish() {
    if (!canAct()) return;
    if (sim.addFish()) {
      const f = sim.state.fish.at(-1);
      particles.burst('hatch', f.position);
      toasts.say(`${f.name} joined the reef`);
    } else hud.refuse('addFish');
  }
  function togglePause() {
    if (screen !== 'game' || sim.state.over) return;
    paused = !paused;
    refreshHud();
  }
  function setSpeed(s) {
    speed = s;
    refreshHud();
  }
  function resetCamera() {
    if (playing) return;
    following = false;
	followingShark = false;													
    glideTo(HOME.position, HOME.target, 1.5);
    refreshHud();
  }

  // ---------- ui ----------
  const sound = createSound();
  const lobby = createLobby(ui, {
    saves,
    onStart: enterGame,
    onContinue: (saved) => enterGame(saved.sim.mode, saved.playing, saved),
  });
  const hud = createHud(ui, {
    pause: togglePause, speed: setSpeed, tide: () => world.turnTide(), resetCamera, help: () => help.toggle(), lobby: enterLobby,
    feed, pearl, addFish, deselect: () => select(null), follow: () => toggleFollow(), followShark: toggleSharkFollow, playShark: startShark, select,
    playAs: () => startPlaying(sim.possess(selectedId)),
    sound: () => hud.setMuted(sound.toggle()),
  });
  hud.setMuted(sound.muted);
  const play = createPlay(ui, {
    onEgg: layEgg,
    onStop: stopPlaying,
    onContinue: (id) => startPlaying(sim.possess(id)),
	onNew: () => (asShark() ? startShark() : startPlaying(sim.spawnPlayer())),
  });
  const toasts = createToasts(ui);
  const celebration = createCelebration(ui, {
    onFollow(id) {
      select(id);
      toggleFollow(true);
    },
  });
  const ending = createEnding(ui, { onRestart: () => enterGame(modeId, asShark() ? 'shark' : playing), onLobby: enterLobby });
  const finale = createFinale(ui, { onContinue: () => play.releaseAll(), onRestart: () => enterGame(modeId, asShark() ? 'shark' : playing) });
  let pausedBeforeHelp = false;
  const help = createHelp(ui, {
    onOpen() {
      pausedBeforeHelp = paused;
      paused = true;
      refreshHud();
    },
    onClose() {
      paused = pausedBeforeHelp;
      if (screen === 'game') refreshHud();
    },
  });

  const challenges = createChallenges(ui, { onDone: () => sound.evolve() });																		
 function refreshHud() {
    if (screen !== 'game') return;
    challenges.update(sim.state, playing && !asShark());
    if (playing) {
      const me = selectedFish();
      if (asShark()) play.updateShark(sim.state.predator, sim.state.sharkEnergy, sim.state.sharkCatches, sim.state.fish.length);
      else if (me) play.update(me, sim.canLayEgg(), sim.state.sky);
      hud.update(sim.state, { paused, speed, phase: world.phase, selected: null, following: false, followingShark: false });
      return;
    }
    const selected = selectedFish();
    if (!selected) {
      selectedId = null;
      following = false;
    }
    hud.update(sim.state, { paused, speed, phase: world.phase, selected, following, followingShark });
  }

  // ---------- pointer ----------
  function pickFish(clientX, clientY, slack) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    let best = null;
    let bestDepth = Infinity;
    for (const f of sim.state.fish) {
      v1.set(f.position.x, f.position.y, f.position.z);
      const depth = v1.distanceTo(camera.position);
      v1.project(camera);
      if (v1.z > 1) continue;
      const px = Math.hypot((v1.x * 0.5 + 0.5) * w - clientX, (-v1.y * 0.5 + 0.5) * h - clientY);
      const radius = (fishScale(f.stage, f.traits) * 0.6 * uniforms.uPx.value) / ratio / depth;
      if (px < Math.max(slack, radius) && depth < bestDepth) {
        best = f;
        bestDepth = depth;
      }
    }
    return best;
  }

  /** The shark is long, so test its middle, head and tail. Matches the drawn size in render/items.js. */
  function pickShark(clientX, clientY, slack) {
    const s = sim.state.predator;
    if (!s) return false;
    const length = Math.hypot(s.velocity.x, s.velocity.z) || 1;
    return [-2.4, 0, 2.4].some((along) => {
      v1.set(s.position.x + (s.velocity.x / length) * along, s.position.y, s.position.z + (s.velocity.z / length) * along);
      const depth = v1.distanceTo(camera.position);
      v1.project(camera);
      if (v1.z > 1) return false;
      const px = Math.hypot((v1.x * 0.5 + 0.5) * window.innerWidth - clientX, (-v1.y * 0.5 + 0.5) * window.innerHeight - clientY);
      return px < Math.max(slack, (1.3 * uniforms.uPx.value) / ratio / depth);
    });
  }  
  /** Where a click lands in the water: the upright plane through the camera's focus, or sand/surface if nearer. */
  function waterPoint(clientX, clientY) {
    v1.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1, 0.5).unproject(camera);
    const dir = v1.sub(camera.position).normalize();
    const facing = v2.copy(controls.target).sub(camera.position).setY(0).normalize();
    const hits = [];
    const across = dir.dot(facing);
    if (across > 0.05) hits.push(Math.hypot(controls.target.x - camera.position.x, controls.target.z - camera.position.z) / across);
    if (dir.y < -0.01) hits.push((WORLD.floor - camera.position.y) / dir.y);
    if (dir.y > 0.01) hits.push((WORLD.ceiling - camera.position.y) / dir.y);
    const t = Math.min(...hits.filter((d) => d > 0), 60);
    return {
      x: clamp(camera.position.x + dir.x * t, -WORLD.halfWidth + 3, WORLD.halfWidth - 3),
      z: clamp(camera.position.z + dir.z * t, -WORLD.halfDepth + 3, WORLD.halfDepth - 3),
    };
  }

  const down = new Map();
  let press = null;
  canvas.addEventListener('pointerdown', (e) => {
    down.set(e.pointerId, true);
    press = down.size === 1 && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() } : null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > (e.pointerType === 'mouse' ? 5 : 11)) press = null;
    if (e.pointerType === 'mouse' && e.buttons === 0 && screen === 'game' && !playing) canvas.style.cursor = pickFish(e.clientX, e.clientY, 14) || pickShark(e.clientX, e.clientY, 14) ? 'pointer' : 'crosshair';
  });
  const release = (e) => {
    down.delete(e.pointerId);
    const tap = press && press.id === e.pointerId && e.type === 'pointerup' && performance.now() - press.at < 600;
    press = null;
    if (!tap || screen !== 'game' || playing || sim.state.over) return;
    const fish = pickFish(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 24);
    if (fish) {
      select(fish.id);
      return;
    }
	if (pickShark(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 24)) {
      if (!followingShark) toggleSharkFollow();
      return;
    }																		   
    const p = waterPoint(e.clientX, e.clientY);
    feedAt(p.x, p.z);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  // ---------- keyboard ----------
  window.addEventListener('keydown', (e) => {
    if (screen !== 'game' || e.ctrlKey || e.metaKey) return;
    if (playing && !help.open && !play.fallen && !finale.open && !sim.state.over && play.keydown(e)) return;
    if (finale.open) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    if (help.open) {
      if (key === 'h') help.toggle();
      return;
    }
    if (sim.state.over) return;
    if (playing) {
      if (play.fallen) return;
      if (key === 'e') layEgg();
      else if (key === 'escape') togglePause();
      else if (key === 'n') world.turnTide();
      else if (key === 'h') help.toggle();
      else if (key === 'm') hud.setMuted(sound.toggle());
      return;
    }
    if (key === ' ') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      togglePause();
    } else if (key === 'f') feed();
    else if (key === 'p') pearl();
    else if (key === 'a') addFish();
    else if (key === '1' || key === '2' || key === '4') setSpeed(Number(key));
    else if (key === 'r') resetCamera();
    else if (key === 'c') toggleFollow();
    else if (key === 'n') world.turnTide();
    else if (key === 'h') help.toggle();
    else if (key === 'm') hud.setMuted(sound.toggle());
    else if (key === 'escape') select(null);
  });

  // ---------- simulation events ----------
  const gold = new THREE.Color('#ffd76a');
  function handle(event) {
    const p = event.position;
    switch (event.type) {
      case 'eat':
        fishView.onEat(event.fishId);
        if (screen === 'game' && event.fishId === (playing ? sim.state.playerId : selectedId)) sound.eat();
        particles.burst(event.food === 'pearl' ? 'pearl' : 'eat', p);
        break;
      case 'hatch': particles.burst('hatch', p, fishView.accentOf(event.fishId)); break;
      case 'birth': particles.burst('birth', p); break;
	  case 'isle':
        particles.burst('evolve', p, gold);
        sound.evolve();
        break;			  
	  case 'attack':
        particles.burst('attack', p);
        if (screen === 'game' && asShark()) sound.eat();
        break;												   
      case 'splash':
        particles.splash(p.x, p.z);
        particles.burst('hatch', { x: p.x, y: WORLD.ceiling, z: p.z });
        break;
      case 'ascend':
        // While you are swimming, only your own first flight ends the game.
        if (screen === 'game' && event.player === playing) {
          play.releaseAll();
          celebration.hide();
          finale.show(sim.state, event.name, event.player);
        } else if (screen === 'game') toasts.say(`${event.name} leapt out of the sea`);
        break;
      case 'death':
        if (event.player) {
          // The newest child carries the line on.
          const heir = sim.state.fish.filter((f) => f.parentId === event.fishId).at(-1);
          play.showFallen(event.name, event.cause, heir);
        }
        fishView.onDeath(event.fishId, event.cause);
        if (event.cause !== 'shark') particles.burst('death', p);
        break;
      case 'evolve': {
        fishView.onEvolve(event.fishId);
        if (screen === 'game' && (!playing || event.fishId === sim.state.playerId)) sound.evolve();
        if (playing && event.fishId === sim.state.playerId) toasts.say(`You grew into ${STAGES[event.stage].name}`);
        const accent = fishView.accentOf(event.fishId) ?? gold;
        if (event.stage === RADIANT) {
          particles.burst('radiant', p);
          world.pulse(p, gold, 1.5);
          if (screen === 'game' && !playing && !celebrated) {
            celebrated = true;
            celebration.show(event.fishId, event.name);
          }
        } else {
          particles.burst('evolve', p, accent);
          if (event.stage !== RADIANT) world.pulse(p, accent, 0.55);
        }
        break;
      }
      case 'starve':
        if (screen === 'game') play.showStarved(sim.state.sharkCatches, sim.state.sharkTime);
        break;
      case 'extinct':
        if (screen === 'game') {
          play.hideFallen();
          celebration.hide();
          ending.show(sim.state);
        }
        break;
    }
    if (screen === 'game') toasts.event(event);
  }

  /** Warn while the hunting shark is close to your fish, or, when watching, to any fish it could catch. */
  function warnOfShark() {
    const s = sim.state.predator;
    if (!s || s.rest > 0 || asShark()) return;
    const near = (f) => f && f.stage > 0 && f.stage < 4 && Math.hypot(f.position.x - s.position.x, f.position.y - s.position.y, f.position.z - s.position.z) < 10;
    if (playing) {
      if (near(selectedFish())) sound.shark(1.1);
    } else if (sim.state.fish.some(near)) sound.shark(9);
  }

  // ---------- camera per frame ----------
  /** Keep a moving subject in the middle, easing in to a viewing distance at first. */
  function track(position, distance, dt) {
    v1.set(position.x, position.y, position.z).sub(controls.target).multiplyScalar(damp(4.5, dt));
    controls.target.add(v1);
    camera.position.add(v1);
    if (approach > 0) {
      approach -= dt;
      v2.copy(camera.position).sub(controls.target);
      v2.setLength(lerp(v2.length(), distance, damp(2.6, dt)));
      camera.position.copy(controls.target).add(v2);
    }
  }							
  function moveCamera(dt, time) {
    if (screen === 'lobby') {
      const t = calmMotion.matches ? 0 : time * 0.05;
      const wide = camera.aspect > 1;
      camera.position.set(Math.sin(t) * 12 + 3, 7.4 + Math.sin(t * 1.7) * 1.4, 27 + Math.cos(t) * 3);
      // Look past the panel so the reef sits beside the title, not behind it.
      controls.target.set(wide ? -3.5 : 0, wide ? 6.2 : 5, -3);
      camera.lookAt(controls.target);
      return;
    }
    if (playing) {
      chase(dt);
      return;
    }
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / glide.duration);
      const k = glide.t * glide.t * glide.t * (glide.t * (glide.t * 6 - 15) + 10);
      camera.position.lerpVectors(glide.fromP, glide.position, k);
      controls.target.lerpVectors(glide.fromT, glide.target, k);
      if (glide.t >= 1) glide = null;
	  } else if (followingShark && sim.state.predator) {
      track(sim.state.predator.position, 14, dt);
    } else if (following) {
      const f = selectedFish();
	  if (f) track(f.position, 5.5 + fishScale(f.stage, f.traits) * 1.6, dt);
    }
    controls.update();
    keepCameraSide(following ? selectedFish() : null);
    camera.lookAt(controls.target);
  }

  /** Above the sand, and on the same side of the water surface as the fish we are watching. */
  function keepCameraSide(f) {
    const low = seabedHeight(camera.position.x, camera.position.z) + 1.1;
    camera.position.y = f && f.position.y > WORLD.ceiling
      ? Math.max(camera.position.y, WORLD.ceiling + 1 + islandHeight(camera.position.x, camera.position.z))
      : clamp(camera.position.y, low, WORLD.ceiling - 0.9);
  }

  /** Camera behind and a little above your fish, or the shark. */
  function chase(dt) {
    const shark = asShark();
    const f = shark ? sim.state.predator : selectedFish();
    if (!f) return;
    const h = sim.state.heading;
    const back = shark ? 11 : 2.6 + fishScale(f.stage, f.traits) * 1.7;
    const ahead = shark ? 5 : 2.5;
    const k = damp(5, dt);
    v1.set(f.position.x - Math.sin(h) * back, f.position.y + back * 0.3, f.position.z - Math.cos(h) * back);
    camera.position.lerp(v1, k);
    keepCameraSide(f);
    v2.set(f.position.x + Math.sin(h) * ahead, f.position.y - 0.7, f.position.z + Math.cos(h) * ahead);
    controls.target.lerp(v2, damp(9, dt));
    camera.lookAt(controls.target);
  }

  // ---------- main loop ----------
  let last = 0;
  let time = 0;
  let raf = 0;
  let hudClock = 0;
  let trailClock = 0;
  let slow = { sum: 0, n: 0, level: 0 };

  /** If the device struggles, lower resolution first, then drop the bloom. */
  function watchPace(raw) {
    if (raw > 0.25) return;
    slow.sum += raw;
    if (++slow.n < 90) return;
    const average = slow.sum / slow.n;
    slow = { sum: 0, n: 0, level: slow.level };
    if (average < 0.027 || slow.level >= 3) return;
    slow.level++;
    if (slow.level === 1) ratio = Math.min(ratio, 1);
    else if (slow.level === 2) bloom.enabled = false;
    else ratio = 0.75;
    resize();
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    const dt = clamp(raw, 0, 0.1);
    time += dt;
    watchPace(raw);

    const running = !paused && !sim.state.over && !(playing && play.fallen) && !finale.open;
    if (playing) play.readInput(sim.state.input);
    const simDt = running ? dt * (screen === 'game' ? speed : 1) : 0;
    if (simDt > 0) for (const event of sim.update(simDt)) handle(event);
    if (screen === 'game' && running) warnOfShark();
    if (screen === 'lobby') {
      demoFeed -= dt;
      if (demoFeed <= 0) {
        demoFeed = 7;
        sim.feed((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 14);
      }
      if (sim.state.over) stockLobby();
    }

    moveCamera(dt, time);
    world.update(dt, time, camera);
    const liveDt = paused ? 0 : dt;
    fishView.update(sim.state.fish, liveDt, simDt, camera, screen === 'game' && !playing ? selectedId : null);
    items.update(sim.state, liveDt, simDt);
	skyView.update(sim.state.sky);				 
    trailClock += liveDt;
    if (trailClock > 0.05) {
      trailClock = 0;
      fishView.eachGlowing((v, radiant) => {
        if (!radiant && Math.random() > 0.3) return;
        const back = v.scale * 0.75;
        particles.sparkle(v.x - Math.sin(v.yaw) * back, v.y - Math.sin(v.pitch) * back, v.z - Math.cos(v.yaw) * back, Math.random() < 0.4 ? '#fff0bf' : v.colB, radiant ? 0.42 : 0.24);
      });
    }
    particles.update(liveDt);

    if (screen === 'game') {
	  saveClock += dt;
      if (saveClock > 5) {
        saveClock = 0;
        saveReef();
      }										   
      hud.cooldowns(sim.state);
      hudClock += dt;
      if (hudClock > 0.15) {
        hudClock = 0;
        refreshHud();
      }
      toasts.update(now);
    }

    bloom.strength = 0.26 + world.night * 0.42;
    composer.render(dt);
  }

  function run() {
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else run();
  });

  enterLobby();
  // Open the first visit as the light starts to turn.
  world.setPhase(0.27);
  run();
}

try {
  start();
} catch (error) {
  console.error(error);
  ui.replaceChildren(el('section.no-reef', { role: 'alert' },
    el('h1', {}, 'The reef could not open'),
    el('p', {}, 'Reef of Life needs WebGL. Turn on hardware acceleration in your browser settings, or try another browser.'),
    el('button.go', { type: 'button', onclick: () => location.reload() }, 'Try again')));
}
