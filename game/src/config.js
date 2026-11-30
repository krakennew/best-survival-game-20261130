// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720, groundY: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 200,
  attackRange: 62,
  attackArc: 1.1,
  attackCooldown: 0.45,
  gatherRange: 64,
  gatherCooldown: 0.5,
  invulnerable: 1.0,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  hungerDrainPerSec: 0.65, // ~154 s from full to empty
  starveDps: 2.5,
  regenPerSec: 1.2, // near a lit campfire while well fed
  wolfBite: 10,
  berryFood: 30,
  meatFood: 45,
};

/** Seconds of one full day (day + night). Day 1 starts at morning. */
export const DAY = {
  seconds: 75,
  daysToWin: 3, // survive to the dawn of day 4
  dayFraction: 0.58, // portion of the cycle that is daylight
  duskFraction: 0.08,
};

export const COST = {
  campfire: { wood: 5, stone: 3 },
  torch: { wood: 2 },
  signal: { wood: 8, stone: 5 },
};

export const WOLF = {
  hp: 2,
  speed: 132,
  speedNight: 148,
  biteRange: 30,
  biteCooldown: 1.1,
  spawnPerNight: 2, // +1 per night survived
  maxAlive: 6,
  fireFleeRadius: 170,
  torchFleeRadius: 95,
};

export const WORLD_GEN = { trees: 15, rocks: 9, bushes: 11, flowers: 26 };

export const PALETTE = {
  backdrop: '#0c1210',
  skyDay: '#7ec8e3',
  skyDusk: '#e8863a',
  skyNight: '#0b1026',
  groundDay: '#5da24a',
  groundNight: '#1d3320',
  groundDusk: '#6b7a3a',
  water: '#3f8fbf',
  tree: '#2e7d32',
  treeDark: '#1b5e20',
  trunk: '#6d4c41',
  rock: '#8d9aa5',
  rockDark: '#5f6f7a',
  berry: '#e53935',
  bush: '#33691e',
  player: '#ffb74d',
  cloak: '#5d4037',
  wolf: '#4a4a55',
  wolfEye: '#ff5252',
  fire: '#ff9800',
  fireCore: '#ffeb3b',
  panel: 'rgba(12, 18, 16, 0.82)',
  text: '#f5f1e6',
  muted: '#b8c4b0',
  heart: '#ef5350',
  hunger: '#ffb300',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best (most days survived) is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best-days';
