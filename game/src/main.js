// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. The game moves between five screens:
// title, play, paused, game over and win. Sounds are tiny synthesised WebAudio blips,
// made on the spot — no audio files, no network.
//
// ?seed=N fixes the world. ?shot=start|day|night|win|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRAFT, EVENT_DENIED, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN, EVENT_WOLF_DOWN, EVENT_DAWN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// --- tiny synth: one oscillator + gain envelope per sound ---
let audioCtx = null;
function audio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function blip(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
  const ctx = audio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ctx.currentTime + dur);
  gain.gain.setValueAtTime(vol, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}
function playSound(events) {
  if (events & EVENT_GATHER) blip(180, 0.12, 'triangle', 0.14, -60);
  if (events & EVENT_CRAFT) { blip(392, 0.15, 'sine', 0.14); setTimeout(() => blip(523, 0.2, 'sine', 0.12), 90); }
  if (events & EVENT_EAT) blip(660, 0.12, 'sine', 0.1, 120);
  if (events & EVENT_HIT) blip(110, 0.3, 'sawtooth', 0.18, -40);
  if (events & EVENT_WOLF_DOWN) { blip(220, 0.15, 'square', 0.1, -80); setTimeout(() => blip(330, 0.18, 'square', 0.08), 80); }
  if (events & EVENT_NIGHT) { blip(98, 0.7, 'sine', 0.14, 40); setTimeout(() => blip(147, 0.6, 'sine', 0.1), 250); }
  if (events & EVENT_DAWN) { blip(523, 0.25, 'sine', 0.1); setTimeout(() => blip(784, 0.35, 'sine', 0.1), 150); }
  if (events & EVENT_WIN) { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'sine', 0.12), i * 130)); }
  if (events & EVENT_DENIED) blip(140, 0.15, 'square', 0.07);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, performance.now() / 1000, world.darkness());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood, stone and berries before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.daysSurvived > best) {
      best = world.state.daysSurvived;
      saveBest(best);
    }
    announce(won
      ? `Rescued! You survived ${world.state.daysSurvived} nights.`
      : `The wild claims you. You survived ${world.state.daysSurvived} nights. Best ${best}.`);
  }

  // One take per frame: confirm/pause are handled here, everything else (gather,
  // attack, eat, craft) is handed to the first fixed step, so no press is lost.
  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      // The valley idles behind the title: daylight drifts, nothing can hurt you.
      world.state.dayT += STEP / 75;
      if (world.state.dayT >= 1) world.state.dayT -= 1;
      return;
    }
    const move = input.move();
    const events = world.step(STEP, move, actions);
    playSound(events);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_HIT) announce(`A wolf bit you! Health ${Math.ceil(world.state.health)}.`);
    else if (events & EVENT_NIGHT) announce('Night falls — wolves are hunting. Stay near firelight!');
    else if (events & EVENT_DAWN) announce(`Day ${world.state.day} — dawn breaks.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000, world.darkness());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Test hook: lets a headless play-test read live state without touching the game.
  window.__emberwild = {
    world,
    get screen() { return screen; },
    get best() { return best; },
  };

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
