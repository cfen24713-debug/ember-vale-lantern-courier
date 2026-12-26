// Ember Vale — Lantern Courier. Open-world state, input and simulation:
// 6 beacons, day/night cycle, weather, wind & wick, wolves, robber
// rock-paper-scissors, 3 tools, 4 commissions, shard upgrades and a
// riddle-egg dragon that carries you one station.
import {
  WORLD, LANDMARKS, buildScenery, colliders, inWater, waterDepth, onBridge, onRoad,
  inForest, inWindZone, nearBridge, bridgeLocal, BRIDGES, ITEM_SPOTS, ELDERS, COMMISSIONS,
  RIVER, LAKE, distanceToPolyline, distanceToSegment, ROADS, flowAt, DOCK, RAMP, cartNetworkExcess,
} from './world.js';
import {
  drawTerrain, drawScenery, drawMarkers, drawLandmarks, drawCart, drawCourier,
  drawVillager, drawWolf, drawBandit, drawDragon, drawBoat, drawHud, drawFullMap, drawForegroundTrees,
  drawTitle, drawEnd, drawAtmosphere, drawSkyBody, skyBodyAt, drawModal, modalButtons, drawStruggle, struggleButton, lmName, lmTask,
  drawTutorial, tutorialButtons,
} from './render.js';
import { sounds } from './audio.js';
import { t, RIDDLES } from './i18n.js';
import { ZH } from './lang.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot'); // cover|map|event|win (deterministic screenshot poses)
const debug = params.get('debug'); // beast|robber|egg|storm|night|dragon (play-test hooks)

const TOTAL_SECONDS = 600; // 10 minutes (widened from 8 for the event systems)
const CYCLE = 240; // dawn 25s, day 80s, dusk 45s, night 90s
let scenery = buildScenery();
let solids = colliders(scenery);
let state;

function phaseAt(cycleT) {
  if (cycleT < 25) return 'dawn';
  if (cycleT < 105) return 'day';
  if (cycleT < 150) return 'dusk';
  return 'night';
}

function freshState() {
  scenery = buildScenery();
  solids = colliders(scenery);
  const s = {
    mode: shot ? 'playing' : 'title',
    mapOpen: false, modal: null,
    elapsed: 0, timeLeft: TOTAL_SECONDS,
    cycleT: 40, phase: 'day',
    weather: 'clear', weatherT: 55, lightning: 0, lightningT: 5,
    rainFade: 0, thunderAt: -1, cricketT: 2, heartT: 0,
    shake: 0, fxT: 0, fxKind: '', inForestNow: false, wasForest: false,
    vel: { x: 0, y: 0 }, stepDist: 0, hoofDist: 0, wheelDist: 0, leafT: 0,
    wind: { angle: 0.6, strength: 1, t: 40 },
    questIndex: 0, lit: new Set(),
    shards: 0, shardsTotal: 0, score: 0, stamina: 1,
    wick: 100, wickMax: 100, wickOutWarned: false,
    mounted: false, toast: '', toastUntil: 0, waypoint: null, zoom: 0.8, stuckT: 0, reverseT: 0, manualStuckT: 0,
    inBoat: false,
    boat: { x: DOCK.boatX, y: DOCK.boatY, angle: 0.08, speed: 0, ridden: false,
      rowPhase: 0, strokeSide: 1, flowNoteAt: -99 },
    jump: { t: 0, dur: 0, h: 0, maxH: 0, cooldown: 0, mounted: false },
    nav: { stage: 0, timer: 0, side: 1, bestDist: Infinity, progressT: 0, deflect: 0, totalT: 0 }, navPath: [],
    steer: 0, reversing: false,
    player: { x: 620, y: 1810, facing: 1, moving: false, radius: 17 },
    cart: { x: 700, y: 1536, angle: -1.05, wheel: 0, moving: false, ridden: false,
      lean: 0, gait: 0, bounce: 0, speedNow: 0, headLead: 0, jumpH: 0, wheelSteer: 0,
      turnVel: 0, turnRate: 0, articulation: 0, horseLead: 0 },
    camera: { x: 650, y: 1720 },
    villagers: makeVillagers(), birds: makeBirds(), particles: [],
    items: ITEM_SPOTS.map((i) => ({ ...i, taken: false })),
    itemsOwned: { torch: false, sword: false },
    elders: ELDERS.map((e) => ({ ...e })),
    blessingUntil: -1, blessingDur: 60, dragonLost: false,
    struggle: null, deathCause: '', cartOffroadAt: -99,
    commissions: COMMISSIONS.map((c) => ({ ...c, state: 'available' })),
    egg: null, eggTimer: 4,
    wolf: null, bandit: null, dragon: null,
    beastCooldown: 20, robberCooldown: 35, invulnUntil: 0,
    torchFlare: 0, torchCooldown: 0,
    mood: 'calm', moodUntil: 0, speedMul: 1,
    terrainLabel: t('roadFoot'),
    stats: { wolves: 0, robbers: 0, riddles: 0 },
    gustWarnedAt: -99, tailwindAt: -99, waterWarnAt: -99, jumpWarnAt: -99,
    tutorial: { active: false, step: 0, startX: 620, startY: 1810, flags: {},
      target: null, targetScreen: null, hideGuide: !!shot },
  };
  s.egg = spawnEgg(s);
  return s;
}

function makeVillagers() {
  const homes = [[620, 1680], [2860, 1960], [1080, 900], [980, 760], [2620, 620]];
  const colors = ['#b4563e', '#4d7a9c', '#7a9c4d', '#9c6ab4', '#c48a3a', '#4d9c8a'];
  const villagers = [];
  homes.forEach(([hx, hy], hi) => {
    for (let i = 0; i < 4; i++) {
      villagers.push({
        x: hx + (i - 1.5) * 72, y: hy + 96 + (i % 2) * 62,
        homeX: hx, homeY: hy + 116, angle: i * 1.7 + hi, phase: i * 2.1,
        color: colors[(hi * 4 + i) % colors.length], hat: colors[(hi + i + 2) % colors.length],
      });
    }
  });
  return villagers;
}
function makeBirds() {
  return Array.from({ length: 14 }, (_, i) => ({
    x: (i * 263) % WORLD.width, y: 240 + (i * 171) % 1800,
    speed: 42 + (i % 5) * 9, phase: i * 1.3,
  }));
}

function spawnEgg(s) {
  for (let i = 0; i < 80; i++) {
    const x = 240 + Math.random() * (WORLD.width - 480);
    const y = 240 + Math.random() * (WORLD.height - 480);
    if (inWater(x, y)) continue;
    if (Math.hypot(x - s.player.x, y - s.player.y) < 620) continue;
    if (LANDMARKS.some((l) => Math.hypot(x - l.x, y - l.y) < 240)) continue;
    return { x, y, taken: false };
  }
  return { x: 1500, y: 900, taken: false };
}

state = freshState();
applyShotPose();
if (debug && !shot) {
  state.mode = 'playing';
  setTimeout(() => runDebug(debug), 350);
}

function applyShotPose() {
  if (!shot) return;
  state.elapsed = 96;
  state.itemsOwned.torch = true;
  state.items.find((i) => i.id === 'torch').taken = true;
  if (shot === 'cover') {
    state.cycleT = 128; state.phase = 'dusk';
    state.questIndex = 1; state.lit = new Set(['market']);
    state.shards = 2; state.shardsTotal = 2; state.score = 480; state.timeLeft = 512;
    state.blessingUntil = state.elapsed + 45;
    state.commissions[0].state = 'active';
    state.egg = { x: 905, y: 1885, taken: false };
    state.player.x = 706; state.player.y = 1708; state.player.moving = true; state.player.facing = 1;
    state.cart.x = 548; state.cart.y = 1618; state.cart.angle = -1.08;
    state.camera = { x: 716, y: 1712 }; state.zoom = 0.7;
    state.mood = 'determined';
  } else if (shot === 'map') {
    state.cycleT = 170; state.phase = 'night'; state.weather = 'rain'; state.rainFade = 1;
    state.questIndex = 2; state.lit = new Set(['market', 'windmill']);
    state.shards = 3; state.shardsTotal = 5; state.score = 1150; state.timeLeft = 402;
    state.itemsOwned.sword = true;
    state.items.find((i) => i.id === 'sword').taken = true;
    state.commissions[1].state = 'active';
    state.egg = { x: 2380, y: 760, taken: false };
    state.player.x = 860; state.player.y = 980;
    state.cart.x = 930; state.cart.y = 1050;
    state.camera = { x: 860, y: 980 }; state.mapOpen = true;
  } else if (shot === 'event') {
    // Dragon carrying Wren over the river bridge at dusk, cart below, wolf on the bank.
    state.cycleT = 132; state.phase = 'dusk';
    state.questIndex = 3; state.lit = new Set(['market', 'windmill', 'shrine']);
    state.shards = 5; state.shardsTotal = 7; state.score = 1980; state.timeLeft = 318;
    state.itemsOwned.sword = true;
    state.items.find((i) => i.id === 'sword').taken = true;
    state.blessingUntil = state.elapsed + 45;
    state.egg = { x: 1500, y: 900, taken: true };
    state.cart.x = 1962; state.cart.y = 1633; state.cart.angle = 0.3805; // on the south road, squared to the bridge
    state.dragon = {
      t: 2.1, phase: 'carry', x: 2040, y: 1392, scale: 1.28, facing: 1,
      wingPhase: 2.2, carrying: true,
      from: { x: 1720, y: 1560 }, to: { x: 2860, y: 2080 },
    };
    state.player.x = 2106; state.player.y = 1486; state.player.facing = 1;
    state.wolf = { x: 1668, y: 1712, facing: 1, state: 'chase', t: 3 };
    state.bandit = { x: 2265, y: 1695, facing: -1 };
    state.camera = { x: 2062, y: 1548 }; state.zoom = 0.68;
    state.mood = 'happy';
    state.toast = t('eggRight'); state.toastUntil = 999;
    state.fxKind = 'dragon'; state.fxT = 3; state.inForestNow = false;
  } else if (shot === 'win') {
    state.mode = 'won';
    state.cycleT = 185; state.phase = 'night';
    state.questIndex = LANDMARKS.length;
    state.lit = new Set(LANDMARKS.map((l) => l.id));
    state.shards = 4; state.shardsTotal = 10; state.score = 4260;
    state.timeLeft = 141; state.elapsed = 459;
    state.stats = { wolves: 2, robbers: 1, riddles: 1 };
    state.itemsOwned.sword = true;
    state.mounted = true; state.cart.ridden = true;
    state.cart.x = 3005; state.cart.y = 475; state.cart.angle = -0.8;
    state.player.x = 3005; state.player.y = 475;
    state.camera = { x: 3055, y: 405 }; state.zoom = 0.72;
    state.mood = 'happy';
  }
}

function runDebug(kind) {
  if (kind === 'beast') { state.cycleT = 180; state.phase = 'night'; forceBeast(); }
  else if (kind === 'robber') forceRobber();
  else if (kind === 'egg') { state.egg = { x: state.player.x + 90, y: state.player.y, taken: false }; }
  else if (kind === 'storm') setWeather('storm');
  else if (kind === 'night') { state.cycleT = 149.6; }
  else if (kind === 'dragon') startDragon();
}

// ---------- input ----------
const keys = new Set();
addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key);
  if (state.struggle) return; // mash the button; no other input while bitten
  if (state.modal) { modalKey(key); return; }
  if (key === ' ' && !event.repeat && state.mode === 'playing' && !state.mapOpen) tryJump();
  if (state.mode === 'title' && (key === 'enter' || key === ' ')) startGame();
  else if ((state.mode === 'won' || state.mode === 'lost') && key === 'r') restart();
  else if (state.mode === 'playing') {
    if (key === 'm') { state.mapOpen = !state.mapOpen; if (state.mapOpen) state.tutorial.flags.map = true; }
    if (key === 'h') beginTutorial(true);
    if (key === 'escape') state.mapOpen = false;
    if (key === 'r') restart();
    if (key === 'e') interact();
    if (key === 'f') talkOrPickup();
    if (key === 'q') torchFlare();
    if (key === 'u') { state.modal = { type: 'upgrade' }; state.tutorial.flags.upgrade = true; }
  }
});
addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

canvas.addEventListener('pointerdown', (event) => {
  const sx = event.clientX, sy = event.clientY;
  if (state.struggle) {
    const b = struggleButton(canvas.clientWidth, canvas.clientHeight);
    if (sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h) struggleClick();
    return;
  }
  if (state.modal) {
    const btn = modalButtons(state, canvas.clientWidth, canvas.clientHeight)
      .find((b) => sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h);
    if (btn) modalAction(btn.id);
    return;
  }
  if (state.mode === 'title') { startGame(); return; }
  if (state.mode !== 'playing') return;
  const tutBtn = tutorialButtons(state, canvas.clientWidth, canvas.clientHeight)
    .find((b) => sx >= b.x && sx <= b.x + b.w && sy >= b.y && sy <= b.y + b.h);
  if (tutBtn && !state.mapOpen) {
    if (tutBtn.id === 'guide') beginTutorial(true);
    else if (tutBtn.id === 'tutSkip') endTutorial(false);
    else if (tutBtn.id === 'tutNext') { state.tutorial.flags.gotIt = true; checkTutorial(); }
    return;
  }
  if (state.mapOpen || state.dragon) return;
  const world = screenToWorld(sx, sy);
  let wx = Math.max(WORLD.margin, Math.min(WORLD.width - WORLD.margin, world.x));
  let wy = Math.max(WORLD.margin, Math.min(WORLD.height - WORLD.margin, world.y));
  // Clicked inside a house/tree/water? Aim at the nearest reachable spot
  // instead, so the autopilot never grinds forever against the target.
  if (state.mounted && cartNetworkExcess(wx, wy) > 0) {
    const snap = nearestCartPoint(wx, wy);
    wx = snap.x; wy = snap.y;
    if (state.elapsed - state.cartOffroadAt > 6) {
      state.cartOffroadAt = state.elapsed; toast(t('cartOffroad'));
    }
  }
  if (!state.mounted && inWater(wx, wy) && !onBridge(wx, wy)) {
    // Clicked across the water: walk to the near bank and say why —
    // on foot there is no swimming and no jumping the river.
    toast(t('tooDeep')); sounds.warn();
    for (let f = 0; f <= 1; f += 0.02) {
      const x = wx + (state.player.x - wx) * f, y = wy + (state.player.y - wy) * f;
      if (!inWater(x, y) && !collides(x, y, state.cart.angle, false)) { wx = x; wy = y; break; }
    }
  }
  if (collides(wx, wy, state.cart.angle, state.mounted)) {
    const spot = findFreeSpot(wx, wy, state.mounted, state.cart.angle);
    if (spot) { wx = spot.x; wy = spot.y; }
  }
  state.waypoint = { x: wx, y: wy }; state.tutorial.flags.waypoint = true;
  state.nav = { stage: 0, timer: 0, side: 1, bestDist: Infinity, progressT: 0, deflect: 0, totalT: 0 };
  state.navPath = planPath(wx, wy);
  state.stuckT = 0; state.reverseT = 0;
  burst(state.waypoint.x, state.waypoint.y, '#ffbe40', 10);
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  state.zoom = Math.max(0.6, Math.min(1.55, state.zoom * (event.deltaY < 0 ? 1.09 : 0.92)));
}, { passive: false });

function screenToWorld(sx, sy) {
  return {
    x: state.camera.x + (sx - canvas.clientWidth / 2) / state.zoom,
    y: state.camera.y + (sy - canvas.clientHeight / 2) / state.zoom,
  };
}

function modalKey(key) {
  const m = state.modal;
  if (m.type === 'night') {
    if (key === 'y' || key === 'enter') modalAction('go');
    if (key === 'n') modalAction('camp');
  } else if (m.type === 'robber') {
    if (['1', '2', '3'].includes(key)) modalAction(`rps${Number(key) - 1}`);
    if (key === '4' && state.itemsOwned.sword) modalAction('sword');
  } else if (m.type === 'riddle') {
    if (['1', '2', '3'].includes(key)) modalAction(`ans${Number(key) - 1}`);
  } else if (m.type === 'upgrade') {
    if (key === 'escape' || key === 'u') state.modal = null;
    if (['1', '2', '3'].includes(key)) modalAction(`up${Number(key) - 1}`);
  }
}

function modalAction(id) {
  const m = state.modal;
  if (!m) return;
  if (m.type === 'night') {
    state.modal = null;
    if (id === 'camp') {
      state.cycleT = 2; state.phase = 'dawn';
      state.timeLeft = Math.max(1, state.timeLeft - 20);
      state.wick = state.wickMax; state.wickOutWarned = false; state.stamina = 1;
      state.wolf = null;
      toast(t('camped')); sounds.quest();
    } else {
      toast(t('nightGoToast')); sounds.warn();
    }
  } else if (m.type === 'robber') {
    if (id === 'sword') {
      state.modal = null; state.bandit = null; state.stats.robbers += 1;
      state.score += 250; state.robberCooldown = 90;
      toast(t('robberSwordWin')); sounds.sword(); setMood('happy', 2.5);
      burst(state.player.x, state.player.y - 30, '#ffe9a8', 26);
      return;
    }
    const mine = Number(id.slice(3));
    const theirs = Math.floor(Math.random() * 3);
    const names = [t('rock'), t('paper'), t('scissors')];
    sounds.rps();
    if (mine === theirs) {
      m.message = t('robberDraw', { a: names[mine], b: names[theirs] });
      return;
    }
    const win = (mine - theirs + 3) % 3 === 1; // rock>scissors>paper>rock
    state.modal = null; state.bandit = null; state.robberCooldown = 90;
    if (win) {
      state.stats.robbers += 1; state.score += 250;
      toast(t('robberWin', { a: names[mine], b: names[theirs] }));
      sounds.quest(); setMood('happy', 2.5);
      burst(state.player.x, state.player.y - 30, '#ffd873', 30);
    } else {
      toast(t('robberLose', { a: names[mine], b: names[theirs] }));
      sounds.lose(); setMood('scared', 2.5);
      const back = lastLitPoint();
      state.mounted = false; state.cart.ridden = false;
      state.player.x = back.x; state.player.y = back.y + 130;
      state.cart.x = back.x + 80; state.cart.y = back.y + 90;
      state.waypoint = null; state.vel.x = 0; state.vel.y = 0;
      state.wick = Math.max(state.wick, 60);
      state.camera.x = state.player.x; state.camera.y = state.player.y;
      burst(state.player.x, state.player.y, '#c9a7e8', 24);
    }
  } else if (m.type === 'riddle') {
    // Two correct answers summon the dragon. A wrong answer is friendly:
    // the egg swaps in a fresh question and the correct count is kept.
    const pick = Number(id.slice(3));
    if (pick === m.riddles[m.idx].answer) {
      m.correct += 1; m.idx += 1;
      sounds.egg();
      if (m.correct >= 2) {
        state.modal = null;
        if (state.egg) state.egg.taken = true;
        state.eggTimer = 100;
        state.stats.riddles += 1; state.score += 200;
        toast(t('eggRight')); sounds.dragon(); sounds.dragonWind();
        state.shake = Math.max(state.shake, 7); state.fxKind = 'dragon'; state.fxT = 2.6;
        setMood('happy', 4);
        startDragon();
      } else {
        m.message = t('eggOneMore');
        burst(state.player.x, state.player.y - 50, '#e8d8ff', 20);
      }
    } else {
      // One wrong answer and the dragon is gone for this run: no retry,
      // no respawn. Restarting (R) is the only way back.
      state.modal = null;
      state.dragonLost = true;
      if (state.egg) state.egg.taken = true;
      state.eggTimer = 1e9;
      toast(t('eggWrongRetry'));
      sounds.warn(); sounds.dragonWind(); setMood('scared', 3);
      burst(state.player.x, state.player.y - 60, '#9aa8b8', 22);
    }
  } else if (m.type === 'upgrade') {
    const idx = Number(id.slice(2));
    if (state.shards < 3) { toast(t('upNoShards')); state.modal = null; return; }
    state.shards -= 3;
    if (idx === 0) { state.wickMax += 40; state.wick = state.wickMax; state.wickOutWarned = false; }
    if (idx === 1) state.speedMul *= 1.12;
    if (idx === 2) { state.blessingUntil = state.elapsed + 60; state.wick = state.wickMax; state.wickOutWarned = false; }
    state.modal = null;
    toast(t('upDone')); sounds.pickup(); setMood('happy', 2);
    burst(state.player.x, state.player.y - 40, '#8fd46a', 26);
  }
}

function lastLitPoint() {
  for (let i = LANDMARKS.length - 1; i >= 0; i--) {
    if (state.lit.has(LANDMARKS[i].id)) return LANDMARKS[i];
  }
  return LANDMARKS[0];
}

function startGame() {
  state.mode = 'playing';
  if (!shot && !debug && !tutorialStoredDone()) beginTutorial(false);
  toast(t('startToast'));
  sounds.start();
  announce(`${t('startToast')} ${lmTask(LANDMARKS[0])}`);
}
function restart() {
  state = freshState();
  state.mode = 'playing';
  if (shot) applyShotPose();
  toast(t('restartToast'));
  announce(t('restartToast'));
}
// ---------- beginner tutorial ----------
// 7 auto-detected steps; while active the countdown and the day/night
// cycle pause so a new player is never punished for learning. First
// entry auto-starts; completion/skip is remembered (localStorage when
// available, silently ignored otherwise); ? Guide button / H replays.
function tutorialStoredDone() {
  try { return localStorage.getItem('emberValeTutorialDone') === '1'; } catch { return false; }
}
function tutorialStoreDone() {
  try { localStorage.setItem('emberValeTutorialDone', '1'); } catch { /* offline single-file: ignore */ }
}
function beginTutorial(manual) {
  if (state.mode !== 'playing') return;
  const tut = state.tutorial;
  tut.active = true; tut.step = 0; tut.flags = {};
  tut.startX = state.player.x; tut.startY = state.player.y;
  if (manual) toast(t('tutTitle'));
  announce(t('tutStep0'));
  checkTutorial();
}
function endTutorial(completed) {
  const tut = state.tutorial;
  if (!tut.active) return;
  tut.active = false; tut.target = null; tut.targetScreen = null;
  tutorialStoreDone();
  if (completed) {
    state.score += 100;
    state.wick = state.wickMax; state.wickOutWarned = false;
    toast(t('tutReward')); sounds.quest(); setMood('happy', 3);
    burst(state.player.x, state.player.y - 40, '#ffd873', 34);
    announce(t('tutReward'));
  } else {
    toast(t('tutSkipped')); announce(t('tutSkipped'));
  }
}
function tutorialStepDone(step) {
  const tut = state.tutorial, f = tut.flags;
  switch (step) {
    case 0: return Math.hypot(state.player.x - tut.startX, state.player.y - tut.startY) > 130 || !!f.sprint;
    case 1: return state.itemsOwned.torch || state.questIndex >= 1
      || state.commissions.some((c) => c.state !== 'available');
    case 2: return state.mounted;
    case 3: return !!f.map || !!f.waypoint;
    case 4: return state.inBoat || !!f.jumped;
    case 5: return state.shardsTotal > 0 || !!f.upgrade;
    case 6: return !!f.gotIt;
    default: return true;
  }
}
function checkTutorial() {
  const tut = state.tutorial;
  if (!tut.active) return;
  while (tut.step <= 6 && tutorialStepDone(tut.step)) {
    tut.step += 1;
    if (tut.step > 6) { endTutorial(true); return; }
    sounds.pickup();
    burst(state.player.x, state.player.y - 46, '#ffbe40', 14);
    announce(t(`tutStep${tut.step}`));
    // Re-anchor step 0 if replayed mid-game so it needs fresh movement.
    if (tut.step === 0) { tut.startX = state.player.x; tut.startY = state.player.y; }
  }
  // Highlight target for the current step.
  tut.target = null; tut.targetScreen = null;
  const torch = state.items.find((i) => i.id === 'torch');
  if (tut.step === 0 || tut.step === 6) tut.target = { x: state.player.x, y: state.player.y - 20, r: 62 };
  else if (tut.step === 1) tut.target = torch && !torch.taken
    ? { x: torch.x, y: torch.y, r: 58 } : { x: LANDMARKS[0].x, y: LANDMARKS[0].y, r: 86 };
  else if (tut.step === 2) tut.target = { x: state.cart.x, y: state.cart.y, r: 96 };
  else if (tut.step === 3) tut.targetScreen = { x: canvas.clientWidth - 152, y: 119, r: 92 };
  else if (tut.step === 4) tut.target = { x: state.boat.x, y: state.boat.y, r: 84 };
  else if (tut.step === 5) {
    let best = null, bd = Infinity;
    for (const sh of scenery.shards) {
      if (sh.taken) continue;
      const d = Math.hypot(sh.x - state.player.x, sh.y - state.player.y);
      if (d < bd) { bd = d; best = sh; }
    }
    if (best) tut.target = { x: best.x, y: best.y, r: 52 };
  }
}
function toast(message) {
  state.toast = message;
  state.toastUntil = state.elapsed + 4.6;
}
function announce(message) { statusLine.textContent = message; }
function setMood(mood, seconds) {
  state.mood = mood;
  state.moodUntil = state.elapsed + seconds;
}
function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    state.particles.push({
      x, y, vx: Math.cos(angle) * (40 + Math.random() * 80),
      vy: Math.sin(angle) * (40 + Math.random() * 80) - 34,
      life: 0.95, color, size: 3 + Math.random() * 4.4,
    });
  }
}


// ---------- rowboat ----------
function boardBoat() {
  state.inBoat = true; state.boat.ridden = true;
  state.waypoint = null; state.navPath = [];
  state.player.x = state.boat.x; state.player.y = state.boat.y;
  state.vel.x = 0; state.vel.y = 0;
  toast(t('boatBoard')); sounds.oarSplash(true); setMood('happy', 2.4);
}
function leaveBoat() {
  // Only step ashore where dry, collision-free ground is within reach.
  const b = state.boat;
  let best = null;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    for (const d of [86, 112, 140]) {
      const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
      if (inWater(x, y) && !onBridge(x, y)) continue;
      if (collides(x, y, 0, false)) continue;
      if (!best || d < best.d) best = { x, y, d };
    }
    if (best && best.d === 86) break;
  }
  if (!best) { toast(t('boatNoBank')); sounds.warn(); return; }
  state.inBoat = false; state.boat.ridden = false; state.boat.speed = 0;
  state.player.x = best.x; state.player.y = best.y;
  state.vel.x = 0; state.vel.y = 0;
  toast(t('boatAshore')); sounds.oarSplash(false);
}
function updateBoat(dt) {
  const b = state.boat;
  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const len = Math.hypot(dx, dy);
  const flow = flowAt(b.x, b.y);
  let tx = 0, ty = 0;
  if (len > 0) {
    const ux = dx / len, uy = dy / len;
    const align = ux * flow.x + uy * flow.y; // +1 downstream, -1 upstream
    // Rowing power plus the current: ~300 u/s downstream, ~110 upstream.
    const speed = 205 + 95 * align;
    tx = ux * speed; ty = uy * speed;
    if (Math.abs(align) > 0.55 && state.elapsed - b.flowNoteAt > 16) {
      b.flowNoteAt = state.elapsed;
      toast(t(align > 0 ? 'boatDown' : 'boatUp'));
    }
    const targetAngle = Math.atan2(uy, ux);
    let diff = targetAngle - b.angle;
    diff = ((diff + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    b.angle += diff * Math.min(1, dt * 3.2);
    state.player.facing = ux >= 0 ? 1 : -1;
  }
  // Gentle drift with the current only when not rowing.
  if (len === 0) { tx += flow.x * 20; ty += flow.y * 20; }
  const ease = Math.min(1, dt * 2.1);
  state.vel.x += (tx - state.vel.x) * ease;
  state.vel.y += (ty - state.vel.y) * ease;
  const vx = state.vel.x * dt, vy = state.vel.y * dt;
  const floatable = (x, y) => inWater(x, y)
    && inWater(x + Math.cos(b.angle) * 25, y + Math.sin(b.angle) * 25)
    && inWater(x - Math.cos(b.angle) * 25, y - Math.sin(b.angle) * 25);
  let moved = 0;
  if (floatable(b.x + vx, b.y + vy)) { b.x += vx; b.y += vy; moved = Math.hypot(vx, vy); }
  else if (floatable(b.x + vx, b.y)) { b.x += vx; moved = Math.abs(vx); state.vel.y *= 0.4; }
  else if (floatable(b.x, b.y + vy)) { b.y += vy; moved = Math.abs(vy); state.vel.x *= 0.4; }
  else if (Math.hypot(state.vel.x, state.vel.y) > 90) {
    sounds.boatBump(); state.vel.x *= 0.25; state.vel.y *= 0.25;
  }
  b.speed = dt > 0 ? moved / dt : 0;
  state.player.x = b.x; state.player.y = b.y;
  state.player.moving = b.speed > 16;
  // Rowing cycle: oars dip once per stroke, splash + water sound on entry.
  if (len > 0 && b.speed > 12) {
    const prev = Math.sin(b.rowPhase);
    const align = (dx / len) * flow.x + (dy / len) * flow.y;
    b.rowPhase += dt * (align < -0.4 ? 7.4 : 5.2); // harder, faster strokes upstream
    if (prev <= 0 && Math.sin(b.rowPhase) > 0) {
      sounds.oarSplash(align < -0.4);
      for (const side of [-1, 1]) {
        const ox = b.x - Math.sin(b.angle) * side * 52;
        const oy = b.y + Math.cos(b.angle) * side * 52;
        for (let i = 0; i < 7; i++) {
          state.particles.push({
            x: ox + (Math.random() - 0.5) * 22, y: oy + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 60 - state.vel.x * 0.22,
            vy: -40 - Math.random() * 55, life: 0.55,
            color: 'rgba(225,246,255,0.92)', size: 2.6 + Math.random() * 2.4,
          });
        }
      }
    }
    // wake foam
    if (Math.random() < dt * 22) {
      state.particles.push({
        x: b.x - Math.cos(b.angle) * 52 + (Math.random() - 0.5) * 26,
        y: b.y - Math.sin(b.angle) * 52 + (Math.random() - 0.5) * 18,
        vx: -state.vel.x * 0.16, vy: -6, life: 0.9,
        color: 'rgba(235,248,255,0.75)', size: 3.4,
      });
    }
  }
  state.terrainLabel = t('boatLabel');
  followCamera(dt);
}

// ---------- interactions ----------
function interact() {
  if (state.dragon) return;
  if (state.inBoat) { leaveBoat(); return; }
  if (!state.mounted
      && Math.hypot(state.player.x - state.boat.x, state.player.y - state.boat.y) < 165) {
    boardBoat(); return;
  }
  // Relight a blown-out lantern at any lit beacon (or the market start).
  if (state.wick < 25) {
    const near = LANDMARKS.some((lm) => (state.lit.has(lm.id) || lm.id === 'market')
      && Math.hypot(state.player.x - lm.x, state.player.y - lm.y) < 150);
    if (near) {
      state.wick = state.wickMax; state.wickOutWarned = false;
      toast(t('relit')); sounds.beacon(); setMood('happy', 2);
      return;
    }
  }
  const target = LANDMARKS[state.questIndex];
  if (target && Math.hypot(state.player.x - target.x, state.player.y - target.y) < 135) {
    lightBeacon(target);
    return;
  }
  const cartDist = Math.hypot(state.player.x - state.cart.x, state.player.y - state.cart.y);
  if (state.mounted) {
    // Step down beside the cabin, never inside a tree/house/water.
    const side = state.cart.angle + Math.PI / 2;
    const spot = findFreeSpot(state.cart.x + Math.cos(side) * 96, state.cart.y + Math.sin(side) * 96, false, 0)
      || findFreeSpot(state.cart.x, state.cart.y, false, 0);
    state.mounted = false; state.cart.ridden = false;
    if (spot) { state.player.x = spot.x; state.player.y = spot.y; }
    toast(t('dismount')); sounds.mount();
  } else if (cartDist < 185) {
    // If the parked cart somehow overlaps scenery, nudge it clear first
    // so mounting never starts wedged.
    resolveOverlap(state.cart, true, state.cart.angle);
    if (collides(state.cart.x, state.cart.y, state.cart.angle, true)) {
      const spot = findFreeSpot(state.cart.x, state.cart.y, true, state.cart.angle);
      if (spot) { state.cart.x = spot.x; state.cart.y = spot.y; }
    }
    state.mounted = true; state.cart.ridden = true;
    state.player.x = state.cart.x; state.player.y = state.cart.y;
    toast(t('mount')); sounds.mount();
  } else toast(t('nothing'));
}

function talkOrPickup() {
  if (state.dragon) return;
  const p = state.player;
  for (const item of state.items) {
    if (!item.taken && Math.hypot(p.x - item.x, p.y - item.y) < 86) {
      item.taken = true;
      state.itemsOwned[item.id] = true;
      toast(item.id === 'torch' ? t('gotTorch') : t('gotSword'));
      sounds.pickup(); setMood('happy', 2.4);
      burst(item.x, item.y, '#ffd873', 28);
      return;
    }
  }
  for (const c of state.commissions) {
    if (c.state === 'available' && Math.hypot(p.x - c.giver[0], p.y - c.giver[1]) < 95) {
      c.state = 'active';
      toast(t('questAccept', { a: ZH ? c.nameZh : c.name }));
      sounds.quest();
      return;
    }
    if (c.state === 'active' && Math.hypot(p.x - c.target[0], p.y - c.target[1]) < 110) {
      c.state = 'done';
      state.score += c.reward;
      toast(t('questDone', { a: c.reward }));
      sounds.quest(); setMood('happy', 2.6);
      burst(p.x, p.y - 30, '#7fd46a', 32);
      return;
    }
  }
  for (const elder of state.elders) {
    if (Math.hypot(p.x - elder.x, p.y - elder.y) < 95) {
      state.blessingUntil = state.elapsed + state.blessingDur;
      toast(t('gotBlessing')); sounds.quest(); setMood('happy', 2.4);
      burst(elder.x, elder.y - 40, '#bfe8ff', 26);
      return;
    }
  }
  toast(t('nothing'));
}

function torchFlare() {
  if (!state.itemsOwned.torch) { toast(t('noTorch')); return; }
  if (state.torchCooldown > 0) return;
  state.torchFlare = 0.9;
  state.torchCooldown = 5;
  sounds.wind();
  if (state.wolf && Math.hypot(state.wolf.x - state.player.x, state.wolf.y - state.player.y) < 300) {
    repelWolf(true);
  }
}

function lightBeacon(landmark) {
  state.lit.add(landmark.id);
  state.questIndex += 1;
  state.score += 300 + Math.floor(state.timeLeft / 10);
  state.wick = state.wickMax; state.wickOutWarned = false;
  burst(landmark.x, landmark.y - 60, '#ffd873', 46);
  burst(landmark.x, landmark.y - 60, landmark.color, 28);
  sounds.beacon(); setMood('happy', 3);
  if (state.questIndex >= LANDMARKS.length) {
    state.mode = 'won';
    state.score += Math.floor(state.timeLeft) * 2;
    sounds.win();
    announce(`${t('winTitle')} ${t('statScore')}: ${state.score}`);
  } else {
    const next = LANDMARKS[state.questIndex];
    toast(t('litNext', { a: lmName(landmark), b: `${next.icon} ${lmName(next)}` }));
    announce(`${lmName(landmark)} ✓ ${lmTask(next)}`);
  }
}

// ---------- events ----------
function setWeather(kind) {
  state.weather = kind;
  state.weatherT = 70 + Math.random() * 45;
  if (kind === 'rain') { toast(t('weatherRain')); sounds.rainStart(); }
  else if (kind === 'storm') {
    toast(t('weatherStorm')); state.lightning = 0.42; state.lightningT = 2.5;
    state.thunderAt = state.elapsed + 0.7; state.shake = Math.max(state.shake, 3);
  } else toast(t('weatherClear'));
}
function rollWeather() {
  const r = Math.random();
  const next = r < 0.48 ? 'clear' : r < 0.8 ? 'rain' : 'storm';
  setWeather(next === state.weather && next === 'storm' ? 'rain' : next);
}

function forceBeast() {
  const a = Math.random() * Math.PI * 2;
  state.wolf = {
    x: state.player.x + Math.cos(a) * 300, y: state.player.y + Math.sin(a) * 300,
    facing: 1, state: 'warn', t: 2.6,
  };
  toast(t('beastWarn')); sounds.warn(); sounds.growl(); sounds.heartbeat();
  state.fxKind = 'beast'; state.fxT = 3.2; state.shake = Math.max(state.shake, 2.5);
  setMood('scared', 3);
}
function repelWolf(byTorch) {
  state.wolf = null;
  state.beastCooldown = 55;
  state.stats.wolves += 1;
  state.score += 150;
  toast(byTorch ? t('beastTorch') : t('beastEscape'));
  sounds.quest(); setMood('happy', 2.4);
}

function startStruggle() {
  if (state.itemsOwned.sword) {
    state.wolf = null; state.beastCooldown = 55; state.invulnUntil = state.elapsed + 6;
    state.stats.wolves += 1; state.score += 150;
    toast(t('beastSwordWin')); sounds.sword(); setMood('happy', 2.6);
    state.shake = Math.max(state.shake, 3);
    burst(state.player.x, state.player.y - 40, '#ffe9a8', 34);
    burst(state.player.x, state.player.y - 40, '#bfe8ff', 20);
    return;
  }
  state.struggle = { clicks: 0, need: 10, t: 5, total: 5 };
  if (state.wolf) { state.wolf.state = 'bite'; state.wolf.t = 99; }
  state.waypoint = null; state.navPath = [];
  state.vel.x = 0; state.vel.y = 0;
  toast(t('beastBite')); sounds.bite(); sounds.heartbeat();
  state.fxKind = 'beast'; state.fxT = 5; state.shake = Math.max(state.shake, 7);
  setMood('scared', 5);
}
function struggleClick() {
  const st = state.struggle;
  if (!st) return;
  st.clicks += 1;
  sounds.struggleClick(st.clicks);
  state.shake = Math.max(state.shake, 2.2);
  burst(state.player.x + (Math.random() - 0.5) * 70, state.player.y - 34, '#ffb3a0', 7);
  if (st.clicks >= st.need) {
    state.struggle = null;
    state.wolf = null; state.beastCooldown = 55; state.invulnUntil = state.elapsed + 6;
    state.stats.wolves += 1;
    state.wick = Math.max(0, state.wick - 10);
    state.score = Math.max(0, state.score - 50);
    toast(t('beastStruggleWin')); sounds.growl(); sounds.quest(); setMood('happy', 2.6);
    burst(state.player.x, state.player.y - 30, '#ffd873', 28);
  }
}
function updateStruggle(dt) {
  const st = state.struggle;
  st.t -= dt;
  state.fxKind = 'beast'; state.fxT = Math.max(state.fxT, 0.6);
  state.heartT -= dt;
  if (state.heartT <= 0) { state.heartT = 0.5; sounds.heartbeat(); }
  if (state.wolf) {
    state.wolf.x = state.player.x + (state.wolf.facing > 0 ? -44 : 44) + Math.sin(state.elapsed * 17) * 5;
    state.wolf.y = state.player.y + 8 + Math.cos(state.elapsed * 15) * 4;
    state.wolf.facing = state.player.x >= state.wolf.x ? 1 : -1;
  }
  state.player.moving = false; state.cart.moving = false;
  if (st.t <= 0) {
    state.struggle = null;
    state.deathCause = 'beast';
    state.mode = 'lost';
    sounds.lose(); sounds.growl();
    announce(t('beastDeath'));
  }
}

function forceRobber() {
  const a = state.mounted ? state.cart.angle : (state.player.facing > 0 ? 0 : Math.PI);
  state.bandit = {
    x: state.player.x + Math.cos(a) * 120, y: state.player.y + Math.sin(a) * 60,
    facing: state.player.facing > 0 ? -1 : 1,
  };
  toast(t('robberWarn')); sounds.gong(); sounds.horn();
  state.fxKind = 'robber'; state.fxT = 3.4; state.shake = Math.max(state.shake, 3);
  state.vel.x = 0; state.vel.y = 0; setMood('scared', 2);
  setTimeout(() => {
    if (state.bandit && state.mode === 'playing' && !state.modal) {
      state.modal = { type: 'robber', message: '' };
      sounds.rps();
    }
  }, 750);
}

function startDragon() {
  const target = LANDMARKS[Math.min(state.questIndex, LANDMARKS.length - 1)];
  state.dragon = {
    t: 0, phase: 'descend',
    x: state.player.x - 520, y: state.player.y - 430,
    scale: 1.06, facing: 1, wingPhase: 0, carrying: false,
    from: { x: state.player.x, y: state.player.y },
    to: { x: target.x, y: target.y + 132 },
  };
  state.mounted = false; state.cart.ridden = false; state.waypoint = null;
}

function updateDragon(dt) {
  const d = state.dragon;
  d.t += dt;
  d.wingPhase += dt * (d.phase === 'carry' ? 7.5 : 9);
  const ease = (f) => f * f * (3 - 2 * f);
  if (Math.random() < dt * 30) { // wind pressure streaming past
    state.particles.push({
      kind: 'streak',
      x: d.x + (Math.random() - 0.5) * 340, y: d.y + Math.random() * 160,
      vx: -d.facing * (260 + Math.random() * 200), vy: 90 + Math.random() * 90,
      life: 0.5, color: 'rgba(230,220,255,0.8)', size: 2.6,
    });
  }
  if (d.phase === 'descend') {
    const f = Math.min(1, d.t / 1.5);
    d.x = d.from.x - 520 * (1 - ease(f));
    d.y = d.from.y - 430 * (1 - ease(f)) - 78 * ease(f);
    d.facing = 1;
    if (f >= 1) {
      d.phase = 'carry'; d.t = 0; d.carrying = true;
      sounds.dragon(); sounds.dragonWind(); state.shake = Math.max(state.shake, 6);
    }
  } else if (d.phase === 'carry') {
    const f = Math.min(1, d.t / 2.6);
    const e = ease(f);
    d.x = d.from.x + (d.to.x - d.from.x) * e;
    d.y = d.from.y - 78 + (d.to.y - 78 - (d.from.y - 78)) * e - Math.sin(f * Math.PI) * 210;
    d.facing = d.to.x >= d.from.x ? 1 : -1;
    state.player.x = d.x + 52 * d.facing;
    state.player.y = d.y + 74;
    state.player.facing = d.facing;
    if (Math.random() < dt * 22) {
      state.particles.push({
        x: d.x + (Math.random() - 0.5) * 160, y: d.y + 30 + Math.random() * 40,
        vx: -d.facing * 60, vy: 26, life: 0.8, color: '#c9a7e8', size: 4.4,
      });
    }
    if (f >= 1) { d.phase = 'drop'; d.t = 0; }
  } else if (d.phase === 'drop') {
    const f = Math.min(1, d.t / 0.8);
    d.y = d.to.y - 78 - f * 60;
    state.player.x = d.to.x;
    state.player.y = d.to.y - 6 + f * 6;
    if (f >= 1) {
      d.phase = 'leave'; d.t = 0; d.carrying = false;
      state.vel.x = 0; state.vel.y = 0;
      toast(t('dragonDrop')); sounds.quest(); sounds.dragonWind();
      state.shake = Math.max(state.shake, 4); setMood('happy', 3);
      burst(state.player.x, state.player.y - 20, '#c9a7e8', 30);
    }
  } else { // leave
    d.x += d.facing * 560 * dt;
    d.y -= 330 * dt;
    if (d.t > 1.5) state.dragon = null;
  }
}


// ---------- jumping ----------
// Space jumps ON FOOT ONLY: in the cart or the rowboat it does nothing
// but a throttled reminder (no arc, no sound, no speed surge, the cart
// never leaves the ground). The arc is visual height (jump.h): above
// ~26 units low rocks stop colliding; water is never jumpable (see the
// bank check in tryJump), and houses, tree trunks and landmark towers
// never become passable.
function splashBurst(x, y, count = 14) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 12,
      vx: (Math.random() - 0.5) * 90, vy: -70 - Math.random() * 90,
      life: 0.55 + Math.random() * 0.3, color: 'rgba(225,246,255,0.95)', size: 2.6 + Math.random() * 2.6,
    });
  }
}
function warnTooDeep(x, y) {
  splashBurst(x, y);
  if (state.elapsed - state.waterWarnAt > 5) {
    state.waterWarnAt = state.elapsed;
    toast(t('tooDeep')); sounds.warn();
  }
}
// True if the straight line crosses open water (bridge decks exempt).
function crossesWater(x1, y1, x2, y2) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 26));
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f;
    if (inWater(x, y) && !onBridge(x, y)) return true;
  }
  return false;
}
function tryJump() {
  const j = state.jump;
  if (state.mounted || state.inBoat) {
    // Riding: no jump at all — just a gentle, throttled reminder.
    if (state.elapsed - state.jumpWarnAt > 6) {
      state.jumpWarnAt = state.elapsed;
      toast(t(state.mounted ? 'cartNoJump' : 'boatNoJump'));
    }
    return;
  }
  if (state.dragon || j.t > 0 || j.cooldown > 0) return;
  // No leaping the river: if the arc would land in open water the jump
  // is checked at the bank — splash, warning, momentum killed — so the
  // only way across is a bridge or the rowboat.
  {
    const sp = Math.hypot(state.vel.x, state.vel.y);
    const ux = sp > 20 ? state.vel.x / sp : state.player.facing, uy = sp > 20 ? state.vel.y / sp : 0;
    const lx = state.player.x + ux * Math.max(sp, 230) * 0.58;
    const ly = state.player.y + uy * Math.max(sp, 230) * 0.58;
    if (inWater(lx, ly) && !onBridge(lx, ly)) {
      let bx = lx, by = ly;
      for (let f = 0; f <= 1; f += 0.05) {
        const x = state.player.x + (lx - state.player.x) * f;
        const y = state.player.y + (ly - state.player.y) * f;
        if (inWater(x, y) && !onBridge(x, y)) { bx = x; by = y; break; }
      }
      warnTooDeep(bx, by);
      state.vel.x *= 0.22; state.vel.y *= 0.22;
    }
  }
  j.mounted = false;
  j.dur = 0.58;
  j.maxH = 64;
  j.t = j.dur;
  state.tutorial.flags.jumped = true;
  sounds.jump(false);
  dustBurst(state.player.x, state.player.y + 24, 8);
}
function dustBurst(x, y, count) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    state.particles.push({
      x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 6,
      vx: Math.cos(a) * (60 + Math.random() * 90), vy: -14 - Math.random() * 30,
      life: 0.55 + Math.random() * 0.3, color: 'rgba(212,186,138,0.9)', size: 4 + Math.random() * 4,
    });
  }
}
function updateJump(dt, terrain) {
  const j = state.jump;
  j.cooldown = Math.max(0, j.cooldown - dt);
  if (j.t <= 0) { j.h = 0; state.cart.jumpH = 0; return; }
  j.t -= dt;
  const f = Math.max(0, Math.min(1, 1 - j.t / j.dur)); // 0 take-off, 1 landing
  j.h = Math.sin(f * Math.PI) * j.maxH;
  state.cart.jumpH = j.mounted ? j.h : 0;
  if (j.t <= 0) {
    j.h = 0; state.cart.jumpH = 0;
    j.cooldown = 0.16;
    sounds.land(false, terrain);
    dustBurst(state.player.x, state.player.y + 26, 10);
    // Landed in water / inside scenery (lake, house wall): settle to the
    // nearest clear ground instead of staying wedged.
    if (collides(state.player.x, state.player.y, state.cart.angle, state.mounted)) {
      resolveOverlap(state.player, state.mounted, state.cart.angle);
      if (collides(state.player.x, state.player.y, state.cart.angle, state.mounted)) {
        const spot = findFreeSpot(state.player.x, state.player.y, state.mounted, state.cart.angle);
        if (spot) { state.player.x = spot.x; state.player.y = spot.y; }
      }
      if (state.mounted) { state.cart.x = state.player.x; state.cart.y = state.player.y; }
    }
  }
}


// ---------- waypoint pathfinding (road-graph A*) ----------
// Click-to-move used to steer straight at the target and veer around
// obstacles, which loops forever in villages. Now: if the straight line
// is blocked, plan over the road network (road vertices + start/target
// connectors) and follow sub-targets; recovery stages replan if needed.
function lineClear(x1, y1, x2, y2, mounted) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(1, Math.ceil(dist / 42));
  const angle = Math.atan2(y2 - y1, x2 - x1);
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    if (f < 0.14 || f > 0.86) continue; // endpoints may sit in a pocket
    // Planning clearance is forgiving (the capsule slides along
    // scenery in practice); only deep overlap counts as blocked.
    if (penetration(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, angle, mounted) > 20) return false;
  }
  return true;
}
function nearestCartPoint(tx, ty) {
  let best = null;
  const consider = (ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy || 1;
    const f = Math.max(0, Math.min(1, ((tx - ax) * dx + (ty - ay) * dy) / len2));
    const x = ax + dx * f, y = ay + dy * f;
    const d = Math.hypot(tx - x, ty - y);
    if (!best || d < best.d) best = { x, y, d };
  };
  for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) consider(road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]);
  consider(RAMP.ax, RAMP.ay, RAMP.bx, RAMP.by);
  return best;
}
function planPath(tx, ty) {
  const sx = state.player.x, sy = state.player.y, mounted = state.mounted;
  if (!mounted) return []; // on foot, steering avoidance + recovery suffices
  if (lineClear(sx, sy, tx, ty, mounted)) return [];
  const nodes = [{ x: sx, y: sy }, { x: tx, y: ty }];
  const edges = new Map();
  const addEdge = (a, b) => {
    if (!edges.has(a)) edges.set(a, []);
    if (!edges.has(b)) edges.set(b, []);
    const w = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
    edges.get(a).push([b, w]); edges.get(b).push([a, w]);
  };
  for (const road of ROADS) {
    let prev = -1;
    for (const [x, y] of road) {
      nodes.push({ x, y });
      const idx = nodes.length - 1;
      if (prev >= 0) addEdge(prev, idx);
      prev = idx;
    }
  }
  // Coarse free-space grid so villages/forests always have a way
  // through, even where no road vertex is reachable in a straight line.
  const gridStart = nodes.length;
  if (false) { // cart autopilot stays on the road graph: no free-space grid
  const gridIndex = new Map();
  for (let gx = 180; gx < WORLD.width; gx += 220) {
    for (let gy = 180; gy < WORLD.height; gy += 220) {
      if (penetration(gx, gy, 0, mounted) > 20) continue;
      gridIndex.set(`${gx},${gy}`, nodes.length);
      nodes.push({ x: gx, y: gy });
    }
  }
  for (const [key, idx] of gridIndex) {
    const [gx, gy] = key.split(',').map(Number);
    for (const [ox, oy] of [[220, 0], [0, 220], [220, 220], [220, -220]]) {
      const nb = gridIndex.get(`${gx + ox},${gy + oy}`);
      if (nb !== undefined && lineClear(gx, gy, gx + ox, gy + oy, mounted)) addEdge(idx, nb);
    }
    // Grid nodes also join the road graph where they can see a vertex.
    for (let i = 2; i < gridStart; i++) {
      const d = Math.hypot(nodes[i].x - gx, nodes[i].y - gy);
      if (d < 330 && lineClear(gx, gy, nodes[i].x, nodes[i].y, mounted)) addEdge(idx, i);
    }
  }
  }
  // Ring nodes around start/target give the final approach options
  // from several directions instead of one blocked straight line.
  for (const [cx, cy] of [[sx, sy], [tx, ty]]) {
    for (const r of [200, 330]) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (x < 120 || y < 120 || x > WORLD.width - 120 || y > WORLD.height - 120) continue;
        if (penetration(x, y, a, mounted) > 20 || cartNetworkExcess(x, y) > 0) continue;
        nodes.push({ x, y });
      }
    }
  }
  // Connect start/target to nearby vertices with a clear line.
  for (const end of [0, 1]) {
    const byDist = [];
    for (let i = 2; i < nodes.length; i++) {
      const d = Math.hypot(nodes[i].x - nodes[end].x, nodes[i].y - nodes[end].y);
      byDist.push([d, i]);
      if (d < 760 && lineClear(nodes[end].x, nodes[end].y, nodes[i].x, nodes[i].y, mounted)) addEdge(end, i);
    }
    // Endpoints in a pocket (village centre) may see no clear line at
    // all: still connect the nearest few vertices — the final approach
    // uses steering avoidance + recovery stages.
    byDist.sort((a, b) => a[0] - b[0]);
    for (const [, i] of byDist.slice(0, 6)) addEdge(end, i);
  }
  for (let i = 2; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
      if (d < 90 || (d < 360 && lineClear(nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y, mounted))) addEdge(i, j);
    }
  }
  // A*
  const open = new Set([0]);
  const came = new Map(), gScore = new Map([[0, 0]]);
  const h = (i) => Math.hypot(nodes[i].x - tx, nodes[i].y - ty);
  while (open.size) {
    let cur = -1, bestF = Infinity;
    for (const i of open) {
      const f = (gScore.get(i) ?? Infinity) + h(i);
      if (f < bestF) { bestF = f; cur = i; }
    }
    if (cur === 1) {
      const path = [];
      let n = 1;
      while (n !== 0 && n !== undefined) { path.unshift(nodes[n]); n = came.get(n); }
      return path.slice(0, -1); // last node is the target itself
    }
    open.delete(cur);
    for (const [nb, w] of edges.get(cur) || []) {
      const g = (gScore.get(cur) ?? Infinity) + w;
      if (g < (gScore.get(nb) ?? Infinity)) {
        gScore.set(nb, g); came.set(nb, cur); open.add(nb);
      }
    }
  }
  return [];
}

// ---------- simulation ----------
// Collision shapes: on foot one small circle at the feet; mounted, a
// capsule of four circles along the horse-cart (horse head, horse body,
// shafts, cabin) so the long vehicle fits roads and bridges without the
// old single fat circle wedging on corners.
const CART_CAPSULE = [[84, 21], [37, 24], [-12, 25], [-58, 26]]; // [offset, radius] smaller cart, ~2.6x courier height
function shapeAt(x, y, angle, mounted) {
  if (!mounted) return [{ x, y, r: 17 }];
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return CART_CAPSULE.map(([off, r]) => ({ x: x + cos * off, y: y + sin * off, r }));
}
// Total penetration depth of a shape at (x, y); 0 means fully clear.
function penetration(x, y, angle, mounted) {
  let total = 0;
  // Airborne: high enough clears low rocks. Water NEVER clears — not on
  // foot, not mid-jump, not in the cart: rivers are crossed by bridge
  // or rowboat only. Houses/trees/towers stay solid at any height.
  const airH = state && state.jump ? state.jump.h : 0;
  const clearLow = airH > 26;
  for (const c of shapeAt(x, y, angle, mounted)) {
    if (mounted) {
      const excess = cartNetworkExcess(c.x, c.y);
      if (excess > 0) total += 10 + excess * 3;
    }
    if (c.x < WORLD.margin || c.y < WORLD.margin
        || c.x > WORLD.width - WORLD.margin || c.y > WORLD.height - WORLD.margin) total += 40;
    // On foot only the bridge deck itself is exempt; the cart keeps a
    // small manoeuvring corridor on the deck so turning never wedges.
    if (inWater(c.x, c.y) && !onBridge(c.x, c.y)
        && !(mounted && nearBridge(c.x, c.y, 60, 80))) {
      // Depth gradient (not a flat penalty) so sliding along the bank
      // always reduces penetration and reversing out always works.
      total += 14 + waterDepth(c.x, c.y) * 1.7;
    }
    for (const s of solids) {
      if (clearLow && s.low) continue; // jumped clean over the rock
      if (s.hw !== undefined) { // house rectangle
        const qx = Math.max(s.x - s.hw, Math.min(c.x, s.x + s.hw));
        const qy = Math.max(s.y - s.hh, Math.min(c.y, s.y + s.hh));
        const d = Math.hypot(c.x - qx, c.y - qy);
        if (d < c.r) total += c.r - d + (d === 0 ? Math.min(c.x - (s.x - s.hw), (s.x + s.hw) - c.x, c.y - (s.y - s.hh), (s.y + s.hh) - c.y) : 0);
      } else {
        const d = Math.hypot(c.x - s.x, c.y - s.y);
        if (d < c.r + s.r) total += c.r + s.r - d;
      }
    }
  }
  return total;
}
function collides(x, y, angle, mounted) {
  return penetration(x, y, angle, mounted) > 0.01;
}
// Deepest single push-out vector (solids and world bounds, not water).
function deepestPush(x, y, angle, mounted) {
  let best = null;
  for (const c of shapeAt(x, y, angle, mounted)) {
    const bounds = [
      [WORLD.margin - c.x, 1, 0], [c.x - (WORLD.width - WORLD.margin), -1, 0],
      [WORLD.margin - c.y, 0, 1], [c.y - (WORLD.height - WORLD.margin), 0, -1],
    ];
    for (const [depth, nx, ny] of bounds) {
      if (depth > 0 && (!best || depth > best.depth)) best = { depth, nx, ny };
    }
    for (const s of solids) {
      if (state && state.jump && state.jump.h > 26 && s.low) continue;
      let depth = 0, nx = 0, ny = 0;
      if (s.hw !== undefined) {
        const qx = Math.max(s.x - s.hw, Math.min(c.x, s.x + s.hw));
        const qy = Math.max(s.y - s.hh, Math.min(c.y, s.y + s.hh));
        const dx = c.x - qx, dy = c.y - qy, d = Math.hypot(dx, dy);
        if (d > 0 && d < c.r) { depth = c.r - d; nx = dx / d; ny = dy / d; }
        else if (d === 0) { // centre inside the rect: exit by nearest edge
          const edges = [
            [c.x - (s.x - s.hw), -1, 0], [(s.x + s.hw) - c.x, 1, 0],
            [c.y - (s.y - s.hh), 0, -1], [(s.y + s.hh) - c.y, 0, 1],
          ].sort((a, b) => a[0] - b[0]);
          depth = edges[0][0] + c.r; nx = edges[0][1]; ny = edges[0][2];
        }
      } else {
        const dx = c.x - s.x, dy = c.y - s.y, d = Math.hypot(dx, dy);
        if (d < c.r + s.r) {
          depth = c.r + s.r - d;
          nx = d > 0.01 ? dx / d : 1; ny = d > 0.01 ? dy / d : 0;
        }
      }
      if (depth > 0 && (!best || depth > best.depth)) best = { depth, nx, ny };
    }
  }
  return best;
}
// Push an actor out of scenery (after mounting, turning, teleporting).
function resolveOverlap(actor, mounted, angle) {
  for (let i = 0; i < 10; i++) {
    const push = deepestPush(actor.x, actor.y, angle, mounted);
    if (!push) return true;
    actor.x += push.nx * (push.depth + 0.6);
    actor.y += push.ny * (push.depth + 0.6);
  }
  return !collides(actor.x, actor.y, angle, mounted);
}
// Nearest clear position to (cx, cy), searching in widening rings.
function findFreeSpot(cx, cy, mounted, angle) {
  if (!collides(cx, cy, angle, mounted)) return { x: cx, y: cy };
  for (let ring = 24; ring <= 560; ring += 24) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + ring * 0.01;
      const x = cx + Math.cos(a) * ring, y = cy + Math.sin(a) * ring;
      if (!collides(x, y, angle, mounted)) return { x, y };
    }
  }
  return null;
}
// Move with sliding: full step, then per-axis, then along the obstacle
// tangent. If already overlapping (turned into a tree, teleported), any
// step that reduces penetration is allowed, so reversing always escapes.
function moveActor(actor, dx, dy, mounted, angle) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 9));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    const cur = penetration(actor.x, actor.y, angle, mounted);
    const candidates = [[sx, sy], [sx, 0], [0, sy]];
    const push = deepestPush(actor.x + sx, actor.y + sy, angle, mounted);
    if (push) { // slide along the obstacle surface
      const dot = sx * push.nx + sy * push.ny;
      candidates.push([sx - dot * push.nx, sy - dot * push.ny]);
    }
    // Steering assist: deflect around corners (landmark, bridge end,
    // house wall) instead of grinding to a halt head-on.
    for (const turn of [0.55, -0.55, 1.1, -1.1, 1.45, -1.45]) {
      const cos = Math.cos(turn), sin = Math.sin(turn);
      candidates.push([(sx * cos - sy * sin) * 0.9, (sx * sin + sy * cos) * 0.9]);
    }
    if (cur > 0.01) { // wedged: a step straight out of the overlap
      const out = deepestPush(actor.x, actor.y, angle, mounted);
      if (out) candidates.push([out.nx * Math.hypot(sx, sy), out.ny * Math.hypot(sx, sy)]);
    }
    let moved = false;
    const curExcess = mounted
      ? Math.max(...shapeAt(actor.x, actor.y, angle, true).map((c) => cartNetworkExcess(c.x, c.y)))
      : 0;
    for (const [mx, my] of candidates) {
      if (mx === 0 && my === 0) continue;
      if (mounted) {
        const nextExcess = Math.max(...shapeAt(actor.x + mx, actor.y + my, angle, true)
          .map((c) => cartNetworkExcess(c.x, c.y)));
        if (nextExcess > Math.max(2, curExcess) + 0.01) continue; // never deeper off-road
      }
      const pen = penetration(actor.x + mx, actor.y + my, angle, mounted);
      if (pen <= 0.01 || pen < cur - 0.01) {
        actor.x += mx; actor.y += my; moved = true; break;
      }
    }
    if (!moved) break;
  }
}

function terrainAt(x, y) {
  if (onRoad(x, y) || onBridge(x, y)) return 'road';
  if (inForest(x, y)) return 'forest';
  return 'grass';
}

function update(dt) {
  for (const v of state.villagers) {
    v.angle += dt * 0.14;
    v.x = v.homeX + Math.cos(v.angle + v.phase) * 122;
    v.y = v.homeY + Math.sin(v.angle * 1.3 + v.phase) * 64;
  }
  for (const bird of state.birds) {
    bird.x += bird.speed * dt;
    bird.y += Math.sin(state.elapsed * 0.7 + bird.phase) * 12 * dt;
    if (bird.x > WORLD.width + 60) bird.x = -60;
  }
  state.particles = state.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; if (!p.kind) p.vy += 90 * dt; }
  state.lightning = Math.max(0, state.lightning - dt);
  state.shake = Math.max(0, state.shake - dt * 16);
  state.fxT = Math.max(0, state.fxT - dt);
  const rainTarget = state.weather === 'clear' ? 0 : 1;
  state.rainFade += (rainTarget - state.rainFade) * Math.min(1, dt * 0.55); // rain fades in/out
  if (state.thunderAt > 0 && state.elapsed >= state.thunderAt) {
    state.thunderAt = -1; sounds.thunderFar(); // thunder arrives after the flash
  }
  state.torchFlare = Math.max(0, state.torchFlare - dt);
  state.torchCooldown = Math.max(0, state.torchCooldown - dt);

  if (state.mode !== 'playing') { state.player.moving = false; return; }
  checkTutorial();
  if (state.modal || state.mapOpen) { state.player.moving = false; state.cart.moving = false; return; }
  const tutActive = state.tutorial.active; // countdown + cycle pause while learning

  state.elapsed += dt;
  if (state.blessingUntil > 0 && state.elapsed >= state.blessingUntil) {
    state.blessingUntil = -1;
    toast(t('blessingEnd'));
  }
  if (state.struggle) { updateStruggle(dt); followCamera(dt); return; }
  if (!tutActive) state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0; state.mode = 'lost';
    sounds.lose(); announce(t('loseTitle'));
    return;
  }

  // Day/night cycle + nightfall prompt.
  const prevPhase = state.phase;
  if (!tutActive) state.cycleT = (state.cycleT + dt) % CYCLE;
  state.phase = phaseAt(state.cycleT);
  if (prevPhase !== 'night' && state.phase === 'night' && !state.dragon) {
    state.modal = { type: 'night' };
    state.fxKind = 'night'; state.fxT = 3;
    sounds.warn(); sounds.crickets();
    return;
  }
  if (state.phase === 'night') {
    state.cricketT -= dt;
    if (state.cricketT <= 0) { state.cricketT = 2.6 + Math.random() * 2.4; sounds.crickets(); }
  }
  // Weather + lightning.
  if (!tutActive) state.weatherT -= dt;
  if (state.weatherT <= 0) rollWeather();
  if (state.weather === 'storm') {
    state.lightningT -= dt;
    if (state.lightningT <= 0) {
      state.lightning = 0.42;
      state.lightningT = 3.5 + Math.random() * 5.5;
      state.thunderAt = state.elapsed + 0.45 + Math.random() * 0.9;
    }
  }
  // Wind shifts.
  state.wind.t -= dt;
  if (state.wind.t <= 0) {
    state.wind.angle = Math.random() * Math.PI * 2;
    state.wind.strength = 0.6 + Math.random() * 0.9;
    state.wind.t = 38 + Math.random() * 18;
    sounds.wind();
  }
  state.beastCooldown -= dt;
  state.robberCooldown -= dt;

  if (state.dragon) {
    updateDragon(dt);
    followCamera(dt);
    return;
  }
  if (state.inBoat) { updateBoat(dt); return; }

  // --- movement input ---
  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  const manualInput = dx !== 0 || dy !== 0; // before waypoint fills dx/dy
  if (dx === 0 && dy === 0 && state.waypoint) {
    // Follow A* sub-targets along the road graph when planned.
    if (Math.hypot(state.waypoint.x - state.player.x, state.waypoint.y - state.player.y) < 72) {
      state.navPath = [];
    }
    while (state.navPath.length
        && Math.hypot(state.navPath[0].x - state.player.x, state.navPath[0].y - state.player.y) < 58) {
      state.navPath.shift();
      state.nav.bestDist = Infinity; state.nav.progressT = 0; state.nav.totalT = 0;
    }
    const sub = state.navPath[0] || state.waypoint;
    const wx = sub.x - state.player.x;
    const wy = sub.y - state.player.y;
    if (!state.navPath.length
        && Math.hypot(state.waypoint.x - state.player.x, state.waypoint.y - state.player.y) < (state.mounted ? 36 : 28)) {
      state.waypoint = null; state.nav.stage = 0; state.nav.deflect = 0;
    } else { dx = wx; dy = wy; }
  } else if (dx !== 0 || dy !== 0) { state.waypoint = null; state.navPath = []; }
  if (state.waypoint && !manualInput) {
    // --- waypoint autopilot with staged self-recovery ---
    // Progress = distance to target shrinking. No progress for ~2.2s (or
    // grinding in place) escalates: veer one side -> reverse out -> veer
    // the other side -> squeeze to the nearest clear spot toward target.
    const nav = state.nav;
    const distNow = Math.hypot(dx, dy); // to current sub-target
    if (distNow < nav.bestDist - 26) { nav.bestDist = distNow; nav.progressT = 0; }
    else nav.progressT += dt;
    nav.timer = Math.max(0, nav.timer - dt);
    nav.totalT = (nav.totalT || 0) + dt;
    nav.lifeT = (nav.lifeT || 0) + dt;
    const escalate = () => {
      nav.progressT = 0; nav.bestDist = distNow; nav.totalT = 0;
      nav.stage += 1;
      if (nav.stage === 1 && state.navPath.length > 1) state.navPath.shift();
      if (nav.stage === 1 || nav.stage === 3) {
        // Pick the clearer side to veer around the obstacle.
        const baseA = Math.atan2(dy, dx);
        const probe = (turn) => penetration(
          state.player.x + Math.cos(baseA + turn) * 170,
          state.player.y + Math.sin(baseA + turn) * 170, baseA + turn, state.mounted);
        nav.side = nav.stage === 1
          ? (probe(-0.95) <= probe(0.95) ? -1 : 1)
          : -nav.side;
        nav.deflect = nav.side * 1.3; // wall-follow sideways out of pockets
        nav.timer = 1.5;
      } else if (nav.stage === 2) {
        // Replan along the road graph from wherever we ended up.
        state.navPath = planPath(state.waypoint.x, state.waypoint.y);
        state.reverseT = 0.7; nav.deflect = 0; nav.timer = 0.7;
        state.vel.x = 0; state.vel.y = 0;
      } else {
        // Last resort: squeeze to the nearest clear spot toward the
        // target (never past it), with a toast so it reads as effort.
        const fdx = state.waypoint.x - state.player.x, fdy = state.waypoint.y - state.player.y;
        const fDist = Math.hypot(fdx, fdy) || 1;
        const ux = fdx / fDist, uy = fdy / fDist;
        let placed = false;
        if (true) { // last resort always lands by the target
          // Close enough: squeeze to the nearest clear ground by the
          // target itself rather than another hopeful hop forward.
          let spot = null;
          for (let ai = 0; ai < 8 && !spot; ai++) {
            const cand = findFreeSpot(state.waypoint.x, state.waypoint.y, state.mounted, Math.atan2(uy, ux) + ai * Math.PI / 4);
            // The squeeze-through must never teleport across open water.
            if (cand && !crossesWater(state.player.x, state.player.y, cand.x, cand.y)) {
              spot = cand;
              state.cart.angle = Math.atan2(uy, ux) + ai * Math.PI / 4;
            }
          }
          if (!spot && crossesWater(state.player.x, state.player.y, state.waypoint.x, state.waypoint.y)) {
            state.waypoint = null; state.navPath = [];
            toast(t('tooDeep')); sounds.warn();
            nav.stage = 0; nav.deflect = 0; nav.timer = 0;
            state.vel.x = 0; state.vel.y = 0;
            return;
          }
          if (spot) {
            state.player.x = spot.x; state.player.y = spot.y;
            if (state.mounted) { state.cart.x = spot.x; state.cart.y = spot.y; }
            placed = true;
          }
        }
        for (const ahead of placed ? [] : [150, 230, 320, 430]) {
          if (ahead > fDist + 60) break;
          for (const side of [0, 90, -90, 170, -170]) {
            const x = state.player.x + ux * ahead - uy * side;
            const y = state.player.y + uy * ahead + ux * side;
            const a = Math.atan2(uy, ux);
            if (!collides(x, y, a, state.mounted)
                && !crossesWater(state.player.x, state.player.y, x, y)) {
              state.player.x = x; state.player.y = y;
              if (state.mounted) { state.cart.x = x; state.cart.y = y; state.cart.angle = a; }
              placed = true; break;
            }
          }
          if (placed) break;
        }
        if (!placed) {
          const spot = findFreeSpot(state.player.x, state.player.y, state.mounted, state.cart.angle);
          if (spot) { state.player.x = spot.x; state.player.y = spot.y; }
        }
        state.navPath = [];
        if (Math.hypot(state.waypoint.x - state.player.x, state.waypoint.y - state.player.y) < 225) {
          state.waypoint = null; // squeezed to the target's doorstep: arrived
        }
        toast(t('navTeleport'));
        dustBurst(state.player.x, state.player.y + 24, 16);
        nav.stage = 0; nav.deflect = 0; nav.timer = 0;
        nav.bestDist = state.waypoint ? Math.hypot(state.waypoint.x - state.player.x, state.waypoint.y - state.player.y) : Infinity;
        state.vel.x = 0; state.vel.y = 0;
        if (state.waypoint) { dx = state.waypoint.x - state.player.x; dy = state.waypoint.y - state.player.y; }
      }
    };
    // Also escalate on total time: wandering around a village can keep
    // shrinking the distance in bursts without ever arriving.
    const expectedT = distNow / (state.mounted ? 240 : 140) + (state.navPath.length ? 13 : 10);
    if (nav.lifeT > 26 && nav.timer <= 0 && state.reverseT <= 0) {
      nav.stage = 3; escalate(); // hard cap: never grind forever
    } else if (((nav.progressT > 2.8 && distNow > 130) || (nav.totalT > expectedT && distNow > 240))
        && nav.timer <= 0 && state.reverseT <= 0) escalate();
    state.navEscalate = escalate;
    if (state.reverseT > 0) {
      state.reverseT -= dt;
      dx = -dx; dy = -dy;
    } else if (nav.timer > 0 && nav.deflect !== 0) {
      const a = Math.atan2(dy, dx) + nav.deflect;
      dx = Math.cos(a); dy = Math.sin(a);
    } else {
      // Look-ahead avoidance: probe several veer angles, take the
      // clearest gentle one instead of only left/right.
      const len0 = Math.hypot(dx, dy) || 1;
      const headAngle = Math.atan2(dy / len0, dx / len0);
      const ahead = (turn) => {
        const a = headAngle + turn;
        const look = state.mounted ? 235 : 110;
        return penetration(state.player.x + Math.cos(a) * look,
          state.player.y + Math.sin(a) * look, a, state.mounted);
      };
      if (ahead(0) > 0.01) {
        let bestTurn = 0, bestPen = ahead(0);
        for (const turn of [0.5, -0.5, 0.95, -0.95, 1.4, -1.4, 1.9, -1.9]) {
          const pen = ahead(turn) + Math.abs(turn) * 7;
          if (pen < bestPen) { bestPen = pen; bestTurn = turn; }
        }
        if (bestTurn !== 0) {
          const a = headAngle + bestTurn;
          dx = Math.cos(a); dy = Math.sin(a);
        }
      }
    }
  }
  const length = Math.hypot(dx, dy);
  const sprinting = keys.has('shift') && !state.mounted && length > 0 && state.stamina > 0.02;
  if (sprinting) state.tutorial.flags.sprint = true;
  state.stamina = Math.max(0, Math.min(1, state.stamina + (sprinting ? -dt * 0.3 : dt * 0.2)));

  const terrain = terrainAt(state.player.x, state.player.y);
  updateJump(dt, terrain);
  const terrainMul = state.mounted
    ? { road: 1, grass: 0.62, forest: 0.48 }[terrain]
    : { road: 1.15, grass: 1, forest: 0.78 }[terrain];
  state.cart.showHint = state.mode === 'playing';
  state.terrainLabel = state.mounted && terrain !== 'road'
    ? t('cartRoadOnly')
    : t(state.mounted
      ? { road: 'road', grass: 'grass', forest: 'forest' }[terrain]
      : { road: 'roadFoot', grass: 'grassFoot', forest: 'forestFoot' }[terrain]);
  const weatherMul = state.weather === 'storm' ? 0.82 : state.weather === 'rain' ? 0.88 : 1;
  let windMul = 1;
  const gust = inWindZone(state.player.x, state.player.y);
  if (gust && length > 0) {
    const dot = (dx / length) * Math.cos(state.wind.angle) + (dy / length) * Math.sin(state.wind.angle);
    if (dot > 0.55) {
      windMul = 1.2;
      if (state.elapsed - state.tailwindAt > 14) { state.tailwindAt = state.elapsed; toast(t('tailwind')); }
    } else if (dot < -0.55) windMul = 0.86;
  }
  const airborne = state.jump.h > 8;
  const speed = (state.mounted ? 505 : sprinting ? 338 : 220)
    * (airborne ? Math.max(terrainMul, 0.92) : terrainMul)
    * (airborne ? 1 : weatherMul) * windMul * state.speedMul * (state.wick <= 0 ? 0.78 : 1);
  // Inertia: velocity eases toward the desired velocity, so the cart
  // accelerates, coasts and brakes with weight instead of snapping.
  let desiredX = length > 0 ? (dx / length) * speed : 0;
  let desiredY = length > 0 ? (dy / length) * speed : 0;
  state.reversing = false;
  if (state.mounted) {
    // --- cart steering model ---
    // Heading turns toward the input direction at a capped rate: very
    // nimble at low speed (tight U-turns on bridges/narrow lanes),
    // steadier at a gallop. Velocity follows the heading, not the raw
    // input, so the cart never slides sideways. Pressing roughly
    // backwards at low speed reverses (multi-point turns work); the
    // autopilot instead creeps while turning in place.
    const curSpeed = Math.hypot(state.vel.x, state.vel.y);
    if (length > 0) {
      const desiredAngle = Math.atan2(dy, dx);
      let diff = desiredAngle - state.cart.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      // Manual input turns the cart around (U-turn); reversing is
      // Shift + roughly-opposite direction (manual) or the waypoint
      // recovery stage, which flips the target direction.
      const wantReverse = Math.abs(diff) > 2.2
        && ((!manualInput && state.reverseT > 0) || (manualInput && keys.has('shift')));
      const turnTarget = wantReverse ? diff - Math.sign(diff) * Math.PI : diff;
      // Natural steering: turn rate is speed-dependent (tight radius
      // slow, wide arc at a gallop) and angular acceleration is capped,
      // so the heading eases in/out of turns — never a snap flip or
      // spin-in-place. Velocity follows the heading (below).
      const maxRate = 2.35 - Math.min(1, curSpeed / 505) * 1.35; // 2.35 -> 1.0 rad/s
      const desiredRate = Math.max(-maxRate, Math.min(maxRate, turnTarget * 2.4));
      const angAccel = 5.5; // rad/s^2
      state.cart.turnVel += Math.max(-angAccel * dt,
        Math.min(angAccel * dt, desiredRate - state.cart.turnVel));
      let turnStep = state.cart.turnVel * dt;
      if (Math.sign(turnStep) === Math.sign(turnTarget)
          && Math.abs(turnStep) > Math.abs(turnTarget)) turnStep = turnTarget;
      if (Math.abs(turnTarget) < 0.02 && Math.abs(state.cart.turnVel) < 0.06) state.cart.turnVel = 0;
      if (turnStep !== 0) {
        const prevAngle = state.cart.angle;
        let turned = false;
        // Sweep check with multi-point assist: if the swing wedges,
        // nudge fore/aft a little (like shuffling in a tight lane).
        outer: for (const frac of [1, 0.6, 0.3]) {
          for (const shift of [0, 26, -26, 52, -52]) {
            const nx = state.cart.x + Math.cos(prevAngle) * shift;
            const ny = state.cart.y + Math.sin(prevAngle) * shift;
            const na = prevAngle + turnStep * frac;
            if (!collides(nx, ny, na, true)) {
              state.cart.x = nx; state.cart.y = ny; state.cart.angle = na;
              state.player.x = nx; state.player.y = ny;
              turned = true; break outer;
            }
          }
        }
        if (!turned) {
          // Last resort: rotate in place, pushing out of overlap.
          state.cart.turnVel *= 0.4;
          state.cart.angle = prevAngle + turnStep * 0.5;
          resolveOverlap(state.cart, true, state.cart.angle);
          state.player.x = state.cart.x; state.player.y = state.cart.y;
        }
        state.cart.turnRate = dt > 0 ? (state.cart.angle - prevAngle) / dt : 0;
      } else state.cart.turnRate = 0;
      // Front-wheel steer visual follows the actual turn rate.
      const steerTarget = Math.max(-0.55, Math.min(0.55, state.cart.turnVel * 0.34));
      state.cart.wheelSteer += (steerTarget - state.cart.wheelSteer) * Math.min(1, dt * 8);
      state.steer = state.cart.wheelSteer;
      if (wantReverse) {
        state.reversing = true;
        const revSpeed = 195 * terrainMul * weatherMul;
        desiredX = Math.cos(state.cart.angle) * -revSpeed;
        desiredY = Math.sin(state.cart.angle) * -revSpeed;
      } else {
        // Slow for corners: the sharper the heading change (and the
        // sharper the upcoming autopilot bend), the slower the cart,
        // so it arcs through instead of ploughing straight on.
        let align = Math.abs(diff) > 2.6 ? 0.14
          : Math.max(0.3, Math.cos(diff) * 0.75 + 0.25);
        if (Math.abs(diff) > 0.45) {
          align = Math.min(align, Math.max(0.16, Math.min(0.86, 1.05 - Math.abs(diff) * 0.42)));
        }
        if (!manualInput && state.navPath.length >= 2) {
          const node = state.navPath[0], next = state.navPath[1];
          const dNode = Math.hypot(node.x - state.player.x, node.y - state.player.y);
          if (dNode < 320) {
            const a1 = Math.atan2(node.y - state.player.y, node.x - state.player.x);
            const a2 = Math.atan2(next.y - node.y, next.x - node.x);
            let bend = Math.abs(((a2 - a1) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
            align *= Math.max(0.38, 1 - bend * 0.34 * (1 - dNode / 320));
          }
        }
        desiredX = Math.cos(state.cart.angle) * speed * align;
        desiredY = Math.sin(state.cart.angle) * speed * align;
      }
    } else {
      state.cart.wheelSteer *= Math.max(0, 1 - dt * 6);
      state.cart.turnRate = 0;
      state.cart.turnVel *= Math.max(0, 1 - dt * 6);
    }
    // Steering assist: if the capsule would wedge ahead — bridge edge,
    // riverbank, tree — bias the velocity to the clearest side. Only
    // when blocked, and never while reversing or airborne.
    if (length > 0 && !state.reversing && state.jump.h <= 10) {
      const headA = state.cart.angle;
      const aheadPen = (turn) => {
        const a = headA + turn;
        return penetration(state.player.x + Math.cos(a) * 110,
          state.player.y + Math.sin(a) * 110, a, true);
      };
      if (aheadPen(0) > 0.01) {
        let bestTurn = 0, bestPen = aheadPen(0);
        for (const turn of [0.45, -0.45, 0.85, -0.85, 1.25, -1.25]) {
          const pen = aheadPen(turn) + Math.abs(turn) * 6;
          if (pen < bestPen) { bestPen = pen; bestTurn = turn; }
        }
        if (bestTurn !== 0) {
          const a = headA + bestTurn;
          const sp = Math.hypot(desiredX, desiredY);
          desiredX = Math.cos(a) * sp; desiredY = Math.sin(a) * sp;
        }
      }
    }
  }
  const accel = state.mounted ? (length > 0 ? 2.6 : 1.9) : 8.5;
  const blend = Math.min(1, dt * accel);
  state.vel.x += (desiredX - state.vel.x) * blend;
  state.vel.y += (desiredY - state.vel.y) * blend;
  const velSpeed = Math.hypot(state.vel.x, state.vel.y);
  if (length === 0 && velSpeed < 9) { state.vel.x = 0; state.vel.y = 0; }
  state.player.moving = velSpeed > 14;
  state.cart.moving = state.mounted && velSpeed > 14;
  state.cart.speedNow = state.mounted ? velSpeed : 0;
  if (velSpeed > 1) {
    const vx = state.vel.x * dt;
    const vy = state.vel.y * dt;
    const beforeX = state.player.x, beforeY = state.player.y;
    moveActor(state.player, vx, vy, state.mounted, state.cart.angle);
    if (state.mounted) {
      // Bridge rails: only guide the cart while it travels roughly
      // along the deck. Turning across the deck (U-turn) is allowed —
      // the water exemption corridor covers the whole bridge area, so
      // manoeuvring on the bridge can never wedge against the river.
      for (const b of BRIDGES) {
        let headingDiff = Math.abs(((state.cart.angle - b.angle) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        if (headingDiff > Math.PI / 2) headingDiff = Math.PI - headingDiff;
        if (headingDiff > 0.85) continue;
        const { lx, ly } = bridgeLocal(b, state.player.x, state.player.y);
        const rail = b.h / 2 - 22;
        if (Math.abs(lx) < b.w / 2 - 10 && Math.abs(ly) > rail && Math.abs(ly) < b.h / 2 + 30) {
          const clamped = Math.sign(ly) * rail;
          const cos = Math.cos(b.angle), sin = Math.sin(b.angle);
          state.player.x = b.x + lx * cos - clamped * sin;
          state.player.y = b.y + lx * sin + clamped * cos;
          const lat = -state.vel.x * sin + state.vel.y * cos;
          state.vel.x += lat * sin; state.vel.y -= lat * cos;
        }
      }
    }
    const movedDist = Math.hypot(state.player.x - beforeX, state.player.y - beforeY);
    if (!state.mounted && length > 0 && movedDist < velSpeed * dt * 0.62) {
      // Pressing into the bank: splash + "too deep" (throttled).
      const dl = Math.hypot(dx, dy) || 1;
      const ax = state.player.x + (dx / dl) * 48, ay = state.player.y + (dy / dl) * 48;
      if (inWater(ax, ay) && !onBridge(ax, ay)) warnTooDeep(ax, ay);
    }
    if (movedDist < velSpeed * dt * 0.25 && length > 0) {
      state.vel.x *= 0.55; state.vel.y *= 0.55;
      if (state.mounted && manualInput) {
        const aheadX = state.player.x + Math.cos(state.cart.angle) * 120;
        const aheadY = state.player.y + Math.sin(state.cart.angle) * 120;
        if (cartNetworkExcess(aheadX, aheadY) > 6) {
          state.shake = Math.max(state.shake, 1.6);
          if (state.elapsed - state.cartOffroadAt > 6) {
            state.cartOffroadAt = state.elapsed;
            toast(t('cartOffroad')); sounds.warn();
          }
        }
      }
    }
    // Universal un-wedge: holding a direction but barely moving for
    // ~0.9s pushes the actor out of overlap (or to the nearest clear
    // spot), so no tree/rock/bridge corner can trap the player forever.
    if (length > 0 && manualInput && movedDist < speed * dt * 0.18) {
      state.manualStuckT += dt;
      if (state.manualStuckT > 0.55) {
        state.manualStuckT = 0;
        const actor = state.player;
        // Prefer a clear spot ahead in the travel direction with the
        // cart squared to that heading, so we do not re-wedge instantly.
        const dLen = Math.hypot(desiredX, desiredY) || 1;
        const ux = desiredX / dLen, uy = desiredY / dLen;
        const dAngle = Math.atan2(uy, ux);
        let placed = false;
        {
          for (const ahead of [70, 120, 180, 250, 340]) {
            for (const side of [0, 70, -70, 140, -140]) {
              const x = actor.x + ux * ahead - uy * side;
              const y = actor.y + uy * ahead + ux * side;
              if (!collides(x, y, dAngle, state.mounted)
                  && !crossesWater(actor.x, actor.y, x, y)) {
                actor.x = x; actor.y = y; state.cart.angle = dAngle; placed = true; break;
              }
            }
            if (placed) break;
          }
        }
        if (!placed) {
          resolveOverlap(actor, state.mounted, state.cart.angle);
          if (collides(actor.x, actor.y, state.cart.angle, state.mounted)) {
            const spot = findFreeSpot(actor.x, actor.y, state.mounted, state.cart.angle);
            if (spot) { actor.x = spot.x; actor.y = spot.y; }
          }
        }
        state.vel.x = desiredX * 0.4; state.vel.y = desiredY * 0.4;
      }
    } else state.manualStuckT = 0;
    if (state.waypoint && state.reverseT <= 0 && length > 0 && !manualInput) {
      // Grinding in place escalates the recovery stages immediately
      // instead of waiting for the no-progress timer.
      if (movedDist < speed * dt * 0.2 && state.nav.timer <= 0) {
        state.stuckT += dt;
        if (state.stuckT > 0.7) { state.stuckT = 0; if (state.navEscalate) state.navEscalate(); }
      } else state.stuckT = 0;
    }
    if (Math.abs(state.vel.x) > 18) state.player.facing = state.vel.x > 0 ? 1 : -1;
    // --- movement sounds, paced by distance travelled ---
    if (state.mounted && state.jump.h <= 10) {
      state.hoofDist += movedDist; state.wheelDist += movedDist;
      const tier = velSpeed < 250 ? 0 : velSpeed < 425 ? 1 : 2;
      if (state.hoofDist > 66 && movedDist > 0) { state.hoofDist = 0; sounds.hoof(tier, terrain); }
      if (state.wheelDist > 155 && movedDist > 0) { state.wheelDist = 0; sounds.wheel(terrain); }
    } else if (state.jump.h <= 10) {
      state.stepDist += movedDist;
      if (state.stepDist > 54 && movedDist > 0) { state.stepDist = 0; sounds.step(terrain, sprinting); }
    }
    if (state.mounted) {
      state.cart.x = state.player.x; state.cart.y = state.player.y;
      // Heading is integrated by the steering model before movement;
      // here we only derive lean / head-lead visuals from it.
      const turnRate = state.cart.turnRate || 0;
      state.cart.lean += (Math.max(-0.16, Math.min(0.16, turnRate * 0.05)) - state.cart.lean) * Math.min(1, dt * 6);
      state.cart.headLead += ((state.cart.wheelSteer || 0) * 0.55 - state.cart.headLead) * Math.min(1, dt * 5);
      // Trailer articulation: horse leads, cabin lags opposite the turn
      // then straightens with distance; reversing amplifies the swing
      // but is capped well short of jack-knifing.
      const tr = state.cart.turnRate || 0;
      let artTarget = Math.max(-0.42, Math.min(0.42, -tr * 0.17));
      if (state.reversing) {
        artTarget = Math.max(-0.48, Math.min(0.48, state.cart.articulation * 1.35 - tr * 0.2));
      }
      const artK = state.reversing ? 1.6 : Math.max(0.9, Math.min(4.2, 0.9 + velSpeed / 130));
      state.cart.articulation += (artTarget - state.cart.articulation) * Math.min(1, dt * artK);
      state.cart.horseLead += (Math.max(-0.26, Math.min(0.26, tr * 0.11)) - state.cart.horseLead)
        * Math.min(1, dt * 7);
      state.cart.wheel += movedDist / 18; // smaller wheel radius: no skating
      state.cart.gait += movedDist / 25;
      state.cart.bounce = Math.sin(state.cart.gait * 2) * Math.min(1, velSpeed / 420) * 2.6;
      if (Math.random() < dt * (terrain === 'road' ? 10 : 18)) {
        state.particles.push({
          x: state.cart.x - Math.cos(state.cart.angle) * 70, y: state.cart.y + 26,
          vx: -state.vel.x * 0.32, vy: -16, life: 0.55,
          color: terrain === 'forest' ? 'rgba(90,130,70,0.85)' : 'rgba(205,175,125,0.85)', size: 5,
        });
      }
      // Speed streaks at a gallop.
      if (velSpeed > 400 && Math.random() < dt * 26) {
        const side = (Math.random() - 0.5) * 130;
        state.particles.push({
          kind: 'streak',
          x: state.cart.x - Math.sin(state.cart.angle) * side, y: state.cart.y + Math.cos(state.cart.angle) * side - 24,
          vx: -state.vel.x * 1.5, vy: -state.vel.y * 1.5, life: 0.32,
          color: 'rgba(255,248,226,0.75)', size: 2.4,
        });
      }
    }
  } else {
    state.cart.lean *= Math.max(0, 1 - dt * 5);
    state.cart.headLead *= Math.max(0, 1 - dt * 5);
    state.cart.articulation *= Math.max(0, 1 - dt * 3);
    state.cart.horseLead *= Math.max(0, 1 - dt * 5);
    state.cart.bounce = 0;
  }
  // Forest immersion: entering the trees startles birds and rustles leaves.
  state.inForestNow = terrain === 'forest';
  if (state.inForestNow && !state.wasForest && velSpeed > 30) {
    sounds.birdsong(); sounds.leaves();
    for (let i = 0; i < 6; i++) {
      state.particles.push({
        kind: 'bird',
        x: state.player.x + (Math.random() - 0.5) * 220, y: state.player.y - 60 - Math.random() * 60,
        vx: (Math.random() < 0.5 ? -1 : 1) * (90 + Math.random() * 70), vy: -70 - Math.random() * 50,
        life: 1.6, color: 'rgba(40,55,45,0.9)', size: 3,
      });
    }
  }
  if (state.inForestNow && velSpeed > 40) {
    state.leafT -= dt;
    if (state.leafT <= 0) { state.leafT = 1.4 + Math.random() * 1.6; sounds.leaves(); }
  }
  state.wasForest = state.inForestNow;

  // --- wick (lantern fuel) ---
  let drain = 0;
  if (state.phase === 'night') drain += 0.22;
  if (state.weather === 'rain') drain += 0.5;
  if (state.weather === 'storm') drain += 0.85;
  if (gust) {
    drain += 2.1 * state.wind.strength;
    if (state.elapsed - state.gustWarnedAt > 16) {
      state.gustWarnedAt = state.elapsed;
      toast(t('gustWarn')); sounds.wind();
    }
    if (Math.random() < dt * 16) { // leaves streaming past
      state.particles.push({
        x: state.player.x - Math.cos(state.wind.angle) * 190 + (Math.random() - 0.5) * 160,
        y: state.player.y - Math.sin(state.wind.angle) * 190 + (Math.random() - 0.5) * 160,
        vx: Math.cos(state.wind.angle) * 330, vy: Math.sin(state.wind.angle) * 330,
        life: 0.75, color: 'rgba(190,220,140,0.9)', size: 3.6,
      });
    }
  }
  const nearLit = LANDMARKS.some((lm) => state.lit.has(lm.id)
    && Math.hypot(state.player.x - lm.x, state.player.y - lm.y) < 190);
  if (nearLit) state.wick = Math.min(state.wickMax, state.wick + dt * 4);
  else state.wick = Math.max(0, state.wick - drain * dt);
  if (state.wick <= 0 && !state.wickOutWarned) {
    state.wickOutWarned = true;
    toast(t('wickOut')); sounds.warn(); setMood('scared', 3);
  }
  if (state.wick > 0) state.wickOutWarned = false;

  // --- shards ---
  for (const shard of scenery.shards) {
    if (!shard.taken && Math.hypot(state.player.x - shard.x, state.player.y - shard.y) < 54) {
      shard.taken = true;
      state.shards += 1; state.shardsTotal += 1; state.score += 100;
      burst(shard.x, shard.y, '#ff9a3c', 18);
      toast(t('shardToast', { a: state.shardsTotal }));
      sounds.shard();
    }
  }
  const target = LANDMARKS[state.questIndex];
  if (target && Math.hypot(state.player.x - target.x, state.player.y - target.y) < 135
      && state.toastUntil < state.elapsed) {
    toast(t('pressLight', { a: lmName(target) }));
  }

  updateEvents(dt, terrain);
  followCamera(dt);

  // Mood fallback.
  if (state.elapsed > state.moodUntil) {
    state.mood = (state.wolf || state.wick <= 0) ? 'scared'
      : sprinting || state.weather === 'storm' ? 'determined' : 'calm';
  }
}

function followCamera(dt) {
  const viewW = canvas.clientWidth / state.zoom;
  const viewH = canvas.clientHeight / state.zoom;
  const focus = state.dragon && state.dragon.carrying
    ? { x: state.dragon.x, y: state.dragon.y + 40 } : state.player;
  const tx = Math.max(viewW / 2 - 130, Math.min(WORLD.width - viewW / 2 + 130, focus.x));
  const ty = Math.max(viewH / 2 - 130, Math.min(WORLD.height - viewH / 2 + 130, focus.y));
  state.camera.x += (tx - state.camera.x) * Math.min(1, dt * 5);
  state.camera.y += (ty - state.camera.y) * Math.min(1, dt * 5);
}

function updateEvents(dt, terrain) {
  if (state.struggle || state.modal || state.tutorial.active) return;
  const blessed = state.blessingUntil > state.elapsed;
  const nearBeacon = LANDMARKS.some((lm) => Math.hypot(state.player.x - lm.x, state.player.y - lm.y) < 230);

  // Wolf: night, off-road, warning first, then chase.
  if (!state.wolf && state.phase === 'night' && state.beastCooldown <= 0 && !nearBeacon
      && terrain !== 'road' && state.elapsed > state.invulnUntil) {
    const p = (terrain === 'forest' ? 0.013 : 0.006) * (blessed ? 0.16 : 1);
    if (Math.random() < p * dt) forceBeast();
  }
  if (state.wolf) {
    const wolf = state.wolf;
    wolf.t -= dt;
    state.heartT -= dt;
    if (state.heartT <= 0) { state.heartT = wolf.state === 'chase' ? 0.62 : 0.95; sounds.heartbeat(); }
    if (wolf.state === 'warn') {
      wolf.facing = state.player.x >= wolf.x ? 1 : -1;
      if (Math.random() < dt * 7) { // rustling grass
        state.particles.push({
          x: wolf.x + (Math.random() - 0.5) * 70, y: wolf.y + (Math.random() - 0.5) * 40,
          vx: 0, vy: -34, life: 0.6, color: 'rgba(120,170,90,0.9)', size: 4,
        });
      }
      if (wolf.t <= 0) {
        wolf.state = 'chase'; wolf.t = 14;
        toast(t('beastChase')); sounds.growl(); sounds.heartbeat();
        state.fxKind = 'beast'; state.fxT = 4; state.shake = Math.max(state.shake, 4.5);
        setMood('scared', 4);
      }
    } else {
      const dx = state.player.x - wolf.x, dy = state.player.y - wolf.y;
      const dist = Math.hypot(dx, dy) || 1;
      const wolfSpeed = terrainAt(wolf.x, wolf.y) === 'forest' ? 272 : 298;
      moveActor(wolf, (dx / dist) * wolfSpeed * dt, (dy / dist) * wolfSpeed * dt, false, 0);
      wolf.facing = dx >= 0 ? 1 : -1;
      if (dist < 48 && state.elapsed > state.invulnUntil && !state.inBoat) {
        startStruggle();
      } else if (dist > 560 || wolf.t <= 0) repelWolf(false);
    }
  }

  // Robber: on roads, any phase, blessing shrinks the odds.
  if (!state.bandit && !state.wolf && state.robberCooldown <= 0 && !nearBeacon
      && terrain === 'road' && state.questIndex >= 1) {
    const p = 0.0042 * (blessed ? 0.16 : 1);
    if (Math.random() < p * dt) forceRobber();
  }

  // Hidden egg: respawn timer + trigger.
  if (!state.egg || state.egg.taken) {
    state.eggTimer -= dt;
    if (state.eggTimer <= 0) { state.egg = spawnEgg(state); state.eggTimer = 100; }
  } else if (Math.hypot(state.player.x - state.egg.x, state.player.y - state.egg.y) < 56) {
    if (state.dragonLost) {
      state.egg.taken = true; state.eggTimer = 1e9;
      toast(t('eggDragonGone')); sounds.warn();
      return;
    }
    const pool = [...RIDDLES].sort(() => Math.random() - 0.5);
    state.modal = { type: 'riddle', riddles: [pool[0], pool[1]], idx: 0, correct: 0, message: '' };
    sounds.egg();
    burst(state.egg.x, state.egg.y, '#e8d8ff', 26);
  }
}

// ---------- drawing ----------
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

function draw() {
  state.cart.showHint = state.mode === 'playing';
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const view = {
    x: state.camera.x - w / state.zoom / 2,
    y: state.camera.y - h / state.zoom / 2,
    w: w / state.zoom, h: h / state.zoom,
  };
  ctx.save();
  if (state.shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * state.shake * 2, (Math.random() - 0.5) * state.shake * 2);
  }
  ctx.translate(w / 2, h / 2);
  ctx.scale(state.zoom, state.zoom);
  ctx.translate(-state.camera.x, -state.camera.y);

  drawTerrain(ctx, view, state.elapsed, state);
  drawScenery(ctx, scenery, view, state.elapsed, state);
  drawMarkers(ctx, state, state.elapsed);
  drawLandmarks(ctx, state, state.elapsed);

  if (state.waypoint) {
    ctx.strokeStyle = '#ffbe40'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(state.waypoint.x, state.waypoint.y, 20 + Math.sin(state.elapsed * 5) * 4, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffbe40';
    ctx.beginPath(); ctx.arc(state.waypoint.x, state.waypoint.y, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Interaction hints near pickups / elders / commissions.
  if (state.mode === 'playing' && !state.modal) drawHints(ctx);

  state.player.jumpH = state.mounted ? 0 : state.jump.h;
  const actors = [
    ...state.villagers.map((v) => ({ y: v.y, draw: () => drawVillager(ctx, v, state.elapsed) })),
    { y: state.cart.y + 12, draw: () => drawCart(ctx, state.cart, state.elapsed) },
  ];
  if (state.wolf) actors.push({ y: state.wolf.y, draw: () => drawWolf(ctx, state.wolf, state.elapsed) });
  if (state.bandit) actors.push({ y: state.bandit.y, draw: () => drawBandit(ctx, state.bandit, state.elapsed) });
  actors.push({ y: state.boat.y + 8, draw: () => drawBoat(ctx, state.boat, state.elapsed, state) });
  const carried = state.dragon && state.dragon.carrying;
  if (!state.mounted && !carried && !state.inBoat) {
    actors.push({ y: state.player.y, draw: () => drawCourier(ctx, state.player, state.elapsed, state) });
  }
  actors.sort((a, b) => a.y - b.y);
  for (const actor of actors) actor.draw();
  if (state.inBoat) {
    const rower = {
      ...state.player,
      x: state.boat.x - Math.cos(state.boat.angle) * 2,
      y: state.boat.y - 16,
      moving: state.boat.speed > 16, jumpH: 0,
      rowing: state.boat.speed > 12, rowPhase: state.boat.rowPhase,
    };
    drawCourier(ctx, rower, state.elapsed, state);
  }
  if (state.mounted) {
    const rider = {
      ...state.player,
      x: state.cart.x - Math.cos(state.cart.angle) * 13,
      y: state.cart.y - Math.sin(state.cart.angle) * 13 - 34,
      moving: false, jumpH: state.cart.jumpH || 0,
    };
    drawCourier(ctx, rider, state.elapsed, state);
  }
  if (state.dragon) {
    // Dragon shadow on the ground, then dragon + carried courier.
    ctx.fillStyle = 'rgba(20,30,24,0.3)';
    ctx.beginPath();
    ctx.ellipse(state.dragon.x, Math.min(WORLD.height - 60, state.dragon.y + 300), 120, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    drawDragon(ctx, state.dragon, state.elapsed);
    if (carried) drawCourier(ctx, { ...state.player, moving: false }, state.elapsed, state);
  }
  drawForegroundTrees(ctx, scenery, view, state.elapsed, state);
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
    if (p.kind === 'streak') {
      ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.09, p.y - p.vy * 0.09); ctx.stroke();
    } else if (p.kind === 'bird') {
      const flap = Math.sin(state.elapsed * 16 + p.x * 0.05) * 6;
      ctx.strokeStyle = p.color; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - 11, p.y + flap);
      ctx.quadraticCurveTo(p.x, p.y - 5, p.x + 11, p.y + flap);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Birds (not at night).
  if (state.phase !== 'night') {
    ctx.strokeStyle = 'rgba(40,55,45,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const bird of state.birds) {
      const flap = Math.sin(state.elapsed * 9 + bird.phase) * 7;
      ctx.beginPath();
      ctx.moveTo(bird.x - 15, bird.y + flap);
      ctx.quadraticCurveTo(bird.x - 5, bird.y - 6, bird.x, bird.y);
      ctx.quadraticCurveTo(bird.x + 5, bird.y - 6, bird.x + 15, bird.y + flap);
      ctx.stroke();
    }
  }
  ctx.restore();

  drawAtmosphere(ctx, state, w, h, state.elapsed);
  if (state.mode === 'title') { drawTitle(ctx, w, h, state.elapsed); drawSkyBody(ctx, state, w, h, state.elapsed); }
  else {
    drawHud(ctx, state, w, h);
    drawSkyBody(ctx, state, w, h, state.elapsed);
    drawTutorial(ctx, state, w, h, state.elapsed);
    if (state.mapOpen) drawFullMap(ctx, state, w, h);
    if (state.modal) drawModal(ctx, state, w, h, state.elapsed);
    if (state.struggle) drawStruggle(ctx, state, w, h, state.elapsed);
    if (state.mode === 'won' || state.mode === 'lost') drawEnd(ctx, state, w, h);
  }
}

function drawHints(ctx) {
  const p = state.player;
  const hint = (x, y, text) => {
    ctx.font = `700 16px ${ZH ? "'Microsoft YaHei',sans-serif" : 'Georgia,serif'}`;
    const tw = ctx.measureText(text).width + 30;
    ctx.fillStyle = 'rgba(22,36,27,0.9)';
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - 17, tw, 34, 17); ctx.fill();
    ctx.strokeStyle = '#ffbe40'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 1);
  };
  if (!state.inBoat && !state.mounted
      && Math.hypot(p.x - state.boat.x, p.y - state.boat.y) < 190) {
    hint(state.boat.x, state.boat.y - 96, t('boatHint'));
  }
  for (const item of state.items) {
    if (!item.taken && Math.hypot(p.x - item.x, p.y - item.y) < 110) hint(item.x, item.y - 66, t('pickupHint'));
  }
  for (const elder of state.elders) {
    if (Math.hypot(p.x - elder.x, p.y - elder.y) < 110) hint(elder.x, elder.y - 104, t('blessingHint'));
  }
  for (const c of state.commissions) {
    const pos = c.state === 'available' ? c.giver : c.state === 'active' ? c.target : null;
    if (pos && Math.hypot(p.x - pos[0], p.y - pos[1]) < 120) hint(pos[0], pos[1] - 122, t('questHint'));
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (!shot) update(dt);
  else {
    state.elapsed += dt * 0.4; // gentle animation, frozen pose for screenshots
    if (state.dragon) state.dragon.wingPhase += dt * 6;
    state.lightning = Math.max(0, state.lightning - dt);
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for local play-testing and screenshot checks.
window.__emberVale = {
  get state() { return state; },
  get solids() { return solids; },
  get scenery() { return scenery; },
  LANDMARKS, interact, talkOrPickup, restart, forceBeast, forceRobber, startDragon, setWeather,
  moveActor, collides, penetration, resolveOverlap, findFreeSpot, shapeAt, tryJump, planPath, lineClear,
  boardBoat, leaveBoat, updateBoat, flowAt, struggleClick, startStruggle, modalAction, nearestCartPoint,
  inWater, waterDepth, skyBodyAt, crossesWater, beginTutorial, endTutorial, checkTutorial, tutorialButtons, cartNetworkExcess,
};
