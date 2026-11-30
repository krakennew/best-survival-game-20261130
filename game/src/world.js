// The game's rules and state, with no drawing and no browser in it: the player, the
// scattered world (trees, rocks, berry bushes), gathering, crafting, campfires, the
// day/night cycle, wolves, hunger and health, and the win/lose conditions. step()
// advances one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, announcements) without the world knowing about screens or audio.

import { COST, DAY, FIELD, PLAYER, VITALS, WOLF, WORLD_GEN } from './config.js';

export const KIND_TREE = 0;
export const KIND_ROCK = 1;
export const KIND_BUSH = 2;
export const KIND_FIRE = 3; // campfire
export const KIND_SIGNAL = 4; // signal fire (win path)
export const KIND_WOLF = 5;

export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_EAT = 4;
export const EVENT_HIT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_DAWN = 128;
export const EVENT_NIGHT = 256;
export const EVENT_DENIED = 512; // a craft/gather was attempted without enough resources

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2 + 40,
    radius: PLAYER.radius, face: -Math.PI / 2,
    invulnerable: 0, attackTimer: 0, gatherTimer: 0, swing: 0,
    torches: 0,
  };
  // Nodes: gatherable / buildable things in the world. Wolves live separately.
  const nodes = [];
  const wolves = [];
  const floats = []; // floating "+2 wood" feedback, {x,y,text,life}
  const state = {
    player, nodes, wolves, floats,
    health: VITALS.healthMax,
    hunger: VITALS.hungerMax,
    inv: { wood: 0, stone: 0, berry: 2, meat: 0 },
    day: 1,
    dayT: 0.08, // morning of day 1
    elapsed: 0,
    daysSurvived: 0,
    signalBuilt: false,
    signalNightSurvived: false,
    wolvesSlain: 0,
    gathered: 0,
    crafted: 0,
    nightSpawned: 0,
    wasNight: false,
    message: '',
    messageTimer: 0,
    won: false,
    over: false,
  };

  function scatter(kind, count, minX, maxX, minY, maxY) {
    for (let i = 0; i < count; i += 1) {
      const x = minX + random() * (maxX - minX);
      const y = minY + random() * (maxY - minY);
      if (dist(x, y, player.x, player.y) < 120) continue;
      const node = { kind, x, y, hp: 3, maxHp: 3, phase: random() * Math.PI * 2, size: 0.85 + random() * 0.4 };
      if (kind === KIND_TREE) { node.hp = 3; node.maxHp = 3; }
      if (kind === KIND_ROCK) { node.hp = 3; node.maxHp = 3; }
      if (kind === KIND_BUSH) { node.hp = 2; node.maxHp = 2; }
      nodes.push(node);
    }
  }

  function reset() {
    nodes.length = 0;
    wolves.length = 0;
    floats.length = 0;
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2 + 40;
    player.face = -Math.PI / 2;
    player.invulnerable = 0;
    player.attackTimer = 0;
    player.gatherTimer = 0;
    player.swing = 0;
    player.torches = 0;
    state.health = VITALS.healthMax;
    state.hunger = VITALS.hungerMax;
    state.inv = { wood: 0, stone: 0, berry: 2, meat: 0 };
    state.day = 1;
    state.dayT = 0.08;
    state.elapsed = 0;
    state.daysSurvived = 0;
    state.signalBuilt = false;
    state.signalNightSurvived = false;
    state.wolvesSlain = 0;
    state.gathered = 0;
    state.crafted = 0;
    state.nightSpawned = 0;
    state.wasNight = false;
    state.message = 'Gather wood, stone and berries before dark.';
    state.messageTimer = 6;
    state.won = false;
    state.over = false;
    scatter(KIND_TREE, WORLD_GEN.trees, 60, FIELD.width - 60, 90, FIELD.height - 60);
    scatter(KIND_ROCK, WORLD_GEN.rocks, 60, FIELD.width - 60, 90, FIELD.height - 60);
    scatter(KIND_BUSH, WORLD_GEN.bushes, 60, FIELD.width - 60, 90, FIELD.height - 60);
    // A pond for looks (decor only, drawn by the renderer from a fixed spot).
  }

  /** 0 = full day, 1 = full night. Smooth through dawn/dusk. */
  function darkness() {
    const t = state.dayT;
    const dayEnd = DAY.dayFraction;
    const duskEnd = dayEnd + DAY.duskFraction;
    if (t < dayEnd) return 0;
    if (t < duskEnd) return (t - dayEnd) / DAY.duskFraction;
    if (t < 0.94) return 1;
    return 1 - (t - 0.94) / 0.06;
  }

  function isNight() {
    return darkness() > 0.6;
  }

  function nearestNode(kind, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const n of nodes) {
      if (n.kind !== kind || n.hp <= 0) continue;
      const d = dist(player.x, player.y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function nearestGatherable() {
    let best = null;
    let bestD = PLAYER.gatherRange + 26;
    for (const n of nodes) {
      if (n.hp <= 0) continue;
      if (n.kind !== KIND_TREE && n.kind !== KIND_ROCK && n.kind !== KIND_BUSH) continue;
      const d = dist(player.x, player.y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function addFloat(x, y, text) {
    floats.push({ x, y, text, life: 1.1 });
  }

  function say(text, seconds = 4) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([k, v]) => (state.inv[k] ?? 0) >= v);
  }

  function pay(cost) {
    for (const [k, v] of Object.entries(cost)) state.inv[k] -= v;
  }

  function gather(events) {
    const node = nearestGatherable();
    if (!node) return events;
    if (player.gatherTimer > 0) return events;
    player.gatherTimer = PLAYER.gatherCooldown;
    player.face = Math.atan2(node.y - player.y, node.x - player.x);
    player.swing = 0.35;
    node.hp -= 1;
    if (node.kind === KIND_TREE) {
      state.inv.wood += 2;
      state.gathered += 2;
      addFloat(node.x, node.y - 30, '+2 wood');
    } else if (node.kind === KIND_ROCK) {
      state.inv.stone += 2;
      state.gathered += 2;
      addFloat(node.x, node.y - 26, '+2 stone');
    } else {
      state.inv.berry += 3;
      state.gathered += 3;
      addFloat(node.x, node.y - 22, '+3 berries');
    }
    if (node.hp <= 0) {
      // Bushes regrow by morning; trees and rocks stay gone.
      if (node.kind === KIND_BUSH) node.regrow = true;
    }
    return events | EVENT_GATHER;
  }

  function craft(kind, events) {
    const cost = kind === KIND_FIRE ? COST.campfire : kind === KIND_SIGNAL ? COST.signal : COST.torch;
    if (!canAfford(cost)) {
      say('Not enough resources — gather more first.');
      return events | EVENT_DENIED;
    }
    pay(cost);
    state.crafted += 1;
    if (kind === KIND_SIGNAL) {
      nodes.push({ kind: KIND_SIGNAL, x: player.x + 44, y: player.y, hp: 99, maxHp: 99, phase: 0, size: 1.4 });
      state.signalBuilt = true;
      say('Signal fire raised! Survive until dawn and rescue will see the smoke.');
      addFloat(player.x + 44, player.y - 40, 'Signal fire!');
    } else if (kind === KIND_FIRE) {
      nodes.push({ kind: KIND_FIRE, x: player.x + 40, y: player.y + 8, hp: 99, maxHp: 99, phase: random() * 6, size: 1 });
      say('Campfire lit — its glow keeps the wolves back and warms you.');
      addFloat(player.x + 40, player.y - 30, 'Campfire!');
    } else {
      player.torches += 1;
      say('Torch lit — carry its light into the dark.');
    }
    return events | EVENT_CRAFT;
  }

  function eat(events) {
    if (state.inv.berry > 0) {
      state.inv.berry -= 1;
      state.hunger = clamp(state.hunger + VITALS.berryFood, 0, VITALS.hungerMax);
      addFloat(player.x, player.y - 34, '+berry');
      return events | EVENT_EAT;
    }
    if (state.inv.meat > 0) {
      state.inv.meat -= 1;
      state.hunger = clamp(state.hunger + VITALS.meatFood, 0, VITALS.hungerMax);
      state.health = clamp(state.health + 6, 0, VITALS.healthMax);
      addFloat(player.x, player.y - 34, '+roast meat');
      return events | EVENT_EAT;
    }
    say('Nothing to eat — gather berries from bushes.');
    return events | EVENT_DENIED;
  }

  function nearFire() {
    for (const n of nodes) {
      if ((n.kind === KIND_FIRE || n.kind === KIND_SIGNAL) && dist(player.x, player.y, n.x, n.y) < WOLF.fireFleeRadius) return true;
    }
    return false;
  }

  function spawnWolves() {
    const want = Math.min(WOLF.maxAlive, WOLF.spawnPerNight + state.day - 1);
    const toSpawn = want - wolves.length;
    for (let i = 0; i < toSpawn; i += 1) {
      const side = Math.floor(random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) { x = random() * FIELD.width; y = 20; }
      if (side === 1) { x = random() * FIELD.width; y = FIELD.height - 20; }
      if (side === 2) { x = 20; y = random() * FIELD.height; }
      if (side === 3) { x = FIELD.width - 20; y = random() * FIELD.height; }
      wolves.push({ kind: KIND_WOLF, x, y, hp: WOLF.hp, biteTimer: 0, phase: random() * 6, runPhase: random() * 6 });
    }
    state.nightSpawned = want;
  }

  function attack(events) {
    if (player.attackTimer > 0) return events;
    player.attackTimer = PLAYER.attackCooldown;
    player.swing = 0.3;
    for (const w of wolves) {
      const d = dist(player.x, player.y, w.x, w.y);
      if (d > PLAYER.attackRange + 14) continue;
      const ang = Math.atan2(w.y - player.y, w.x - player.x);
      let diff = Math.abs(ang - player.face);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.attackArc) continue;
      w.hp -= 1;
      w.x += Math.cos(ang) * 26;
      w.y += Math.sin(ang) * 26;
      if (w.hp <= 0) {
        w.dead = true;
        state.wolvesSlain += 1;
        state.inv.meat += 2;
        addFloat(w.x, w.y - 20, '+2 meat');
        events |= EVENT_WOLF_DOWN;
      }
    }
    return events;
  }

  /** One fixed step. `move` is a normalised {x,y}; `actions` is the input bit flags. */
  function step(dt, move, actions) {
    let events = 0;
    if (state.won || state.over) return events;
    state.elapsed += dt;

    // --- clock ---
    const prevT = state.dayT;
    state.dayT += dt / DAY.seconds;
    if (state.dayT >= 1) {
      state.dayT -= 1;
      state.day += 1;
      state.daysSurvived += 1;
      if (state.signalBuilt) state.signalNightSurvived = true;
      for (const n of nodes) if (n.regrow) { n.hp = n.maxHp; n.regrow = false; }
      events |= EVENT_DAWN;
      if (state.daysSurvived >= DAY.daysToWin || state.signalNightSurvived) {
        state.won = true;
        return events | EVENT_WIN;
      }
      say(`Day ${state.day} — dawn breaks. ${DAY.daysToWin - state.daysSurvived} more dawn${DAY.daysToWin - state.daysSurvived === 1 ? '' : 's'} to survive.`);
    }
    const night = isNight();
    if (night && !state.wasNight) {
      spawnWolves();
      say('Night falls — wolves are hunting. Stay near firelight!');
      events |= EVENT_NIGHT;
    }
    state.wasNight = night;

    // --- movement ---
    const speed = PLAYER.speed * (night && player.torches === 0 ? 0.94 : 1);
    player.x = clamp(player.x + move.x * speed * dt, 24, FIELD.width - 24);
    player.y = clamp(player.y + move.y * speed * dt, 78, FIELD.height - 24);
    if (move.x !== 0 || move.y !== 0) player.face = Math.atan2(move.y, move.x);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.attackTimer > 0) player.attackTimer = Math.max(0, player.attackTimer - dt);
    if (player.gatherTimer > 0) player.gatherTimer = Math.max(0, player.gatherTimer - dt);
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
    if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);
    for (const f of floats) f.life -= dt;
    for (let i = floats.length - 1; i >= 0; i -= 1) if (floats[i].life <= 0) floats.splice(i, 1);

    // --- actions ---
    if (actions & 4) events = gather(events); // ACTION_GATHER
    if (actions & 8) events = attack(events); // ACTION_ATTACK
    if (actions & 16) events = eat(events); // ACTION_EAT
    if (actions & 32) events = craft(KIND_FIRE, events);
    if (actions & 64) events = craft('torch', events);
    if (actions & 128) events = craft(KIND_SIGNAL, events);

    // --- vitals ---
    state.hunger = clamp(state.hunger - VITALS.hungerDrainPerSec * dt, 0, VITALS.hungerMax);
    if (state.hunger <= 0) {
      state.health -= VITALS.starveDps * dt;
    } else if (state.hunger > 50 && nearFire()) {
      state.health = clamp(state.health + VITALS.regenPerSec * dt, 0, VITALS.healthMax);
    }
    if (state.health <= 0) {
      state.health = 0;
      state.over = true;
      return events | EVENT_OVER;
    }

    // --- wolves ---
    const fireHere = nearFire();
    for (const w of wolves) {
      if (w.dead) continue;
      w.runPhase += dt * 10;
      if (w.biteTimer > 0) w.biteTimer -= dt;
      const d = dist(player.x, player.y, w.x, w.y);
      const inFireLight = fireHere && d < WOLF.fireFleeRadius;
      const inTorchLight = player.torches > 0 && d < WOLF.torchFleeRadius;
      let vx = 0;
      let vy = 0;
      if ((inFireLight || inTorchLight) && state.health > 25) {
        // Wolves circle the light, afraid to enter it.
        const away = Math.atan2(w.y - player.y, w.x - player.x);
        vx = Math.cos(away + 0.9) * WOLF.speed * 0.6;
        vy = Math.sin(away + 0.9) * WOLF.speed * 0.6;
      } else {
        const ang = Math.atan2(player.y - w.y, player.x - w.x);
        const sp = night ? WOLF.speedNight : WOLF.speed;
        vx = Math.cos(ang) * sp;
        vy = Math.sin(ang) * sp;
      }
      w.x = clamp(w.x + vx * dt, 12, FIELD.width - 12);
      w.y = clamp(w.y + vy * dt, 60, FIELD.height - 12);
      if (d < WOLF.biteRange && w.biteTimer <= 0 && player.invulnerable === 0) {
        w.biteTimer = WOLF.biteCooldown;
        state.health -= VITALS.wolfBite;
        player.invulnerable = PLAYER.invulnerable;
        events |= EVENT_HIT;
        say('A wolf bit you! Fight back with Space, or get to the fire.');
        if (state.health <= 0) {
          state.health = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }
    for (let i = wolves.length - 1; i >= 0; i -= 1) if (wolves[i].dead) wolves.splice(i, 1);
    // Wolves melt away at dawn.
    if (!night && wolves.length > 0 && prevT < DAY.dayFraction) {
      wolves.length = 0;
    }
    void prevT;
    return events;
  }

  reset();
  return { state, reset, step, darkness, isNight, nearFire, nearestGatherable };
}
