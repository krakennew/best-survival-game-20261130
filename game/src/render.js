// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. The sky, light and ground all
// shift with the time of day; night brings stars, a moon and a firelight glow.

import { DAY, FIELD, FONT, PALETTE, WOLF } from './config.js';
import { KIND_BUSH, KIND_FIRE, KIND_ROCK, KIND_SIGNAL, KIND_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 120, line: 32, bottom: 76 };

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(c1, c2, t) {
  const a = hexRgb(c1);
  const b = hexRgb(c2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function plainText(value, x, y, size, color, align, baseline = 'alphabetic') {
    if (!fonts.has(`p${size}`)) fonts.set(`p${size}`, `${size}px ${FONT}`);
    context.font = fonts.get(`p${size}`);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawSky(state, dark) {
    const t = state.dayT;
    let sky;
    if (dark < 0.5) sky = mix(PALETTE.skyDay, PALETTE.skyDusk, dark * 2);
    else sky = mix(PALETTE.skyDusk, PALETTE.skyNight, (dark - 0.5) * 2);
    // Sky band at the top of the field.
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, 150);
    // Sun by day, moon by night, travelling across the sky.
    const arcX = 90 + t * (FIELD.width - 180);
    const arcY = 118 - Math.sin(t * Math.PI) * 62;
    if (dark < 0.7) {
      circle(arcX, arcY, 30, '#ffd54f');
      circle(arcX, arcY, 38, 'rgba(255, 213, 79, 0.25)');
    } else {
      circle(arcX, arcY, 24, '#e8eaf6');
      circle(arcX - 8, arcY - 5, 20, 'rgba(11, 16, 38, 0.55)');
    }
    // Stars at night.
    if (dark > 0.4) {
      context.fillStyle = `rgba(255,255,255,${0.85 * (dark - 0.4) / 0.6})`;
      for (let i = 0; i < 42; i += 1) {
        const sx = ((i * 173.3) % FIELD.width);
        const sy = ((i * 97.7) % 120) + 8;
        context.fillRect(sx, sy, 2, 2);
      }
    }
    // Distant pine ridge.
    context.fillStyle = mix('#3e6b4f', '#0e1f16', dark);
    context.beginPath();
    context.moveTo(0, 150);
    for (let x = 0; x <= FIELD.width; x += 64) {
      const h = 118 + ((x * 37) % 23);
      context.lineTo(x, h);
      context.lineTo(x + 32, 150);
    }
    context.lineTo(FIELD.width, 150);
    context.closePath();
    context.fill();
  }

  function drawGround(state, dark) {
    const ground = dark < 0.5 ? mix(PALETTE.groundDay, PALETTE.groundDusk, dark * 2) : mix(PALETTE.groundDusk, PALETTE.groundNight, (dark - 0.5) * 2);
    context.fillStyle = ground;
    context.fillRect(0, 148, FIELD.width, FIELD.height - 148);
    // Grass tufts and speckles.
    for (let i = 0; i < 130; i += 1) {
      const gx = ((i * 211.7) % FIELD.width);
      const gy = 160 + ((i * 131.3) % (FIELD.height - 170));
      context.fillStyle = `rgba(0,0,0,${0.05 + (i % 3) * 0.03})`;
      context.fillRect(gx, gy, 7, 3);
    }
    // The pond, bottom-left.
    context.fillStyle = mix(PALETTE.water, '#16324a', dark * 0.7);
    context.beginPath();
    context.ellipse(180, 620, 120, 46, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.beginPath();
    context.ellipse(160, 610, 60, 16, 0, 0, Math.PI * 2);
    context.fill();
    // Flower dots.
    for (let i = 0; i < 26; i += 1) {
      const fx = ((i * 331.1) % FIELD.width);
      const fy = 170 + ((i * 197.9) % (FIELD.height - 190));
      circle(fx, fy, 3, i % 3 === 0 ? '#ff8a65' : i % 3 === 1 ? '#fff176' : '#f48fb1');
    }
  }

  function drawNode(node, state, dark, time) {
    const s = node.size;
    if (node.kind === KIND_TREE) {
      if (node.hp <= 0) {
        // Stump.
        context.fillStyle = PALETTE.trunk;
        context.beginPath();
        context.ellipse(node.x, node.y, 12 * s, 7 * s, 0, 0, Math.PI * 2);
        context.fill();
        return;
      }
      context.fillStyle = PALETTE.trunk;
      context.fillRect(node.x - 5 * s, node.y - 8 * s, 10 * s, 26 * s);
      const sway = Math.sin(time * 0.8 + node.phase) * 2;
      context.fillStyle = mix(PALETTE.tree, PALETTE.treeDark, dark);
      circle(node.x + sway, node.y - 34 * s, 26 * s, mix(PALETTE.tree, PALETTE.treeDark, dark));
      circle(node.x - 16 * s + sway, node.y - 18 * s, 18 * s, mix(PALETTE.treeDark, PALETTE.tree, 0.4));
      circle(node.x + 17 * s + sway, node.y - 18 * s, 18 * s, mix(PALETTE.treeDark, PALETTE.tree, 0.4));
      // Chop marks as the tree weakens.
      if (node.hp < node.maxHp) {
        context.fillStyle = '#fff8e1';
        context.fillRect(node.x - 8 * s, node.y - 4 * s, 5 * s, 3 * s);
      }
    } else if (node.kind === KIND_ROCK) {
      if (node.hp <= 0) return;
      context.fillStyle = mix(PALETTE.rock, PALETTE.rockDark, dark);
      context.beginPath();
      context.moveTo(node.x - 24 * s, node.y + 8 * s);
      context.lineTo(node.x - 12 * s, node.y - 18 * s);
      context.lineTo(node.x + 10 * s, node.y - 22 * s);
      context.lineTo(node.x + 24 * s, node.y + 8 * s);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.beginPath();
      context.moveTo(node.x - 12 * s, node.y - 18 * s);
      context.lineTo(node.x + 10 * s, node.y - 22 * s);
      context.lineTo(node.x + 2 * s, node.y - 8 * s);
      context.closePath();
      context.fill();
    } else if (node.kind === KIND_BUSH) {
      if (node.hp <= 0) {
        circle(node.x, node.y, 14 * s, mix(PALETTE.bush, '#000', dark * 0.5));
        return;
      }
      circle(node.x, node.y - 4 * s, 20 * s, mix(PALETTE.bush, '#000', dark * 0.4));
      circle(node.x - 14 * s, node.y + 2 * s, 13 * s, mix(PALETTE.bush, '#000', dark * 0.4));
      circle(node.x + 14 * s, node.y + 2 * s, 13 * s, mix(PALETTE.bush, '#000', dark * 0.4));
      for (let i = 0; i < 5; i += 1) {
        const bx = node.x - 14 + ((i * 13.7) % 28);
        const by = node.y - 16 + ((i * 7.3) % 16);
        circle(bx, by, 4, PALETTE.berry);
      }
    } else if (node.kind === KIND_FIRE || node.kind === KIND_SIGNAL) {
      const big = node.kind === KIND_SIGNAL;
      const flick = Math.sin(time * 9 + node.phase) * 3 + Math.sin(time * 23 + node.phase) * 1.5;
      // Glow.
      const glowR = big ? 150 : 110;
      const glow = context.createRadialGradient(node.x, node.y - 10, 8, node.x, node.y - 10, glowR);
      glow.addColorStop(0, 'rgba(255, 152, 0, 0.5)');
      glow.addColorStop(1, 'rgba(255, 152, 0, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(node.x, node.y - 10, glowR, 0, Math.PI * 2);
      context.fill();
      // Stone ring.
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        circle(node.x + Math.cos(a) * 20 * s, node.y + Math.sin(a) * 8 * s + 4, 6 * s, PALETTE.rockDark);
      }
      // Logs.
      context.strokeStyle = PALETTE.trunk;
      context.lineWidth = 5 * s;
      context.beginPath();
      context.moveTo(node.x - 14 * s, node.y + 4);
      context.lineTo(node.x + 14 * s, node.y + 4);
      context.moveTo(node.x - 12 * s, node.y + 8);
      context.lineTo(node.x + 12 * s, node.y + 0);
      context.stroke();
      // Flames.
      const fh = (big ? 46 : 30) + flick;
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(node.x - 12 * s, node.y + 2);
      context.quadraticCurveTo(node.x - 14 * s, node.y - fh, node.x, node.y - fh - 8);
      context.quadraticCurveTo(node.x + 14 * s, node.y - fh, node.x + 12 * s, node.y + 2);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(node.x - 6 * s, node.y + 2);
      context.quadraticCurveTo(node.x - 7 * s, node.y - fh * 0.55, node.x, node.y - fh * 0.62);
      context.quadraticCurveTo(node.x + 7 * s, node.y - fh * 0.55, node.x + 6 * s, node.y + 2);
      context.closePath();
      context.fill();
      if (big) {
        // Smoke column from the signal fire.
        context.fillStyle = 'rgba(220, 220, 220, 0.35)';
        for (let i = 0; i < 4; i += 1) {
          const sy = node.y - 70 - i * 26 - ((time * 12 + i * 20) % 26);
          circle(node.x + Math.sin(time + i * 2) * 8 + i * 4, sy, 10 + i * 3, 'rgba(220,220,220,0.28)');
        }
        plainText('SIGNAL', node.x, node.y + 34, 13, '#ffe082', 'center');
      }
    }
  }

  function drawWolf(wolf, dark, time) {
    const bob = Math.sin(wolf.runPhase) * 2;
    const face = wolf.face ?? 0;
    context.save();
    context.translate(wolf.x, wolf.y + bob);
    context.rotate(Math.max(-0.25, Math.min(0.25, Math.sin(wolf.runPhase * 0.5) * 0.12)));
    context.fillStyle = mix(PALETTE.wolf, '#23232e', dark * 0.5);
    // Body, head, ears, tail.
    context.beginPath();
    context.ellipse(0, 0, 24, 12, 0, 0, Math.PI * 2);
    context.fill();
    const hx = Math.cos(face) * 22;
    const hy = Math.sin(face) * 8;
    circle(hx, hy - 4, 11, mix(PALETTE.wolf, '#23232e', dark * 0.5));
    context.beginPath();
    context.moveTo(hx - 6, hy - 12);
    context.lineTo(hx - 2, hy - 22);
    context.lineTo(hx + 2, hy - 12);
    context.moveTo(hx + 4, hy - 12);
    context.lineTo(hx + 8, hy - 22);
    context.lineTo(hx + 11, hy - 11);
    context.fill();
    context.beginPath();
    context.moveTo(-22, -2);
    context.quadraticCurveTo(-34, -8, -32, 6);
    context.quadraticCurveTo(-26, 4, -22, 4);
    context.closePath();
    context.fill();
    // Snout + glowing eyes.
    circle(hx + Math.cos(face) * 9, hy - 2, 4, '#33333e');
    circle(hx + 3, hy - 7, 2.2, PALETTE.wolfEye);
    circle(hx + 3, hy - 1, 2.2, PALETTE.wolfEye);
    // Legs.
    context.strokeStyle = mix(PALETTE.wolf, '#23232e', dark * 0.5);
    context.lineWidth = 4;
    for (const lx of [-14, -4, 6, 14]) {
      context.beginPath();
      context.moveTo(lx, 8);
      context.lineTo(lx + Math.sin(wolf.runPhase + lx) * 4, 16);
      context.stroke();
    }
    // Health pips.
    if (wolf.hp < WOLF.hp) {
      context.fillStyle = '#37474f';
      context.fillRect(-14, -30, 28, 5);
      context.fillStyle = PALETTE.heart;
      context.fillRect(-14, -30, 28 * (wolf.hp / WOLF.hp), 5);
    }
    context.restore();
  }

  function drawPlayer(state, time) {
    const p = state.player;
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    // Torch glow.
    if (p.torches > 0) {
      const glow = context.createRadialGradient(p.x, p.y, 6, p.x, p.y, 95);
      glow.addColorStop(0, 'rgba(255, 183, 77, 0.4)');
      glow.addColorStop(1, 'rgba(255, 183, 77, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(p.x, p.y, 95, 0, Math.PI * 2);
      context.fill();
    }
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 16, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    if (blink) return;
    const bob = Math.sin(time * 6) * 0; // standing still unless moving; set by caller via swing
    void bob;
    // Cloak body.
    context.fillStyle = PALETTE.cloak;
    context.beginPath();
    context.moveTo(p.x - 13, p.y + 14);
    context.quadraticCurveTo(p.x - 15, p.y - 6, p.x, p.y - 12);
    context.quadraticCurveTo(p.x + 15, p.y - 6, p.x + 13, p.y + 14);
    context.closePath();
    context.fill();
    // Belt + satchel.
    context.fillStyle = '#3e2723';
    context.fillRect(p.x - 13, p.y + 2, 26, 4);
    context.fillStyle = '#8d6e63';
    context.fillRect(p.x + 6, p.y + 4, 9, 8);
    // Head + hood.
    circle(p.x, p.y - 16, 11, '#ffcc9e');
    context.fillStyle = PALETTE.cloak;
    context.beginPath();
    context.arc(p.x, p.y - 18, 12, Math.PI * 0.95, Math.PI * 2.05);
    context.closePath();
    context.fill();
    circle(p.x - 4, p.y - 16, 1.8, '#212121');
    circle(p.x + 4, p.y - 16, 1.8, '#212121');
    // Axe, swings when gathering / attacking.
    const swing = p.swing > 0 ? Math.sin((0.35 - p.swing) / 0.35 * Math.PI) * 1.2 : 0;
    const armA = p.face + swing - 0.6;
    const ax = p.x + Math.cos(armA) * 20;
    const ay = p.y - 4 + Math.sin(armA) * 12;
    context.strokeStyle = '#8d6e63';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(p.x + Math.cos(p.face) * 8, p.y - 2);
    context.lineTo(ax, ay);
    context.stroke();
    context.fillStyle = '#b0bec5';
    context.beginPath();
    context.moveTo(ax, ay);
    context.lineTo(ax + 10, ay - 4);
    context.lineTo(ax + 10, ay + 5);
    context.closePath();
    context.fill();
    if (p.torches > 0) {
      const tx = p.x - Math.cos(p.face) * 18;
      const ty = p.y - 2 + Math.sin(p.face) * 6;
      context.strokeStyle = '#6d4c41';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(p.x - Math.cos(p.face) * 8, p.y);
      context.lineTo(tx, ty);
      context.stroke();
      circle(tx, ty - 4, 5, PALETTE.fireCore);
    }
    // Facing tick.
    context.fillStyle = 'rgba(255,255,255,0.85)';
    context.beginPath();
    context.arc(p.x + Math.cos(p.face) * 22, p.y + Math.sin(p.face) * 22, 2.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawHud(state, dark) {
    const inv = state.inv;
    // Top bar.
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 64);
    // Health bar.
    plainText('❤ HEALTH', 20, 20, 15, PALETTE.text, 'left');
    context.fillStyle = '#37474f';
    context.fillRect(20, 28, 220, 16);
    context.fillStyle = state.health < 30 ? '#ff1744' : PALETTE.heart;
    context.fillRect(20, 28, 220 * (state.health / 100), 16);
    plainText(`${Math.ceil(state.health)}`, 248, 42, 15, PALETTE.text, 'left');
    // Hunger bar.
    plainText('🍗 HUNGER', 300, 20, 15, PALETTE.text, 'left');
    context.fillStyle = '#37474f';
    context.fillRect(300, 28, 220, 16);
    context.fillStyle = state.hunger < 30 ? '#ff6d00' : PALETTE.hunger;
    context.fillRect(300, 28, 220 * (state.hunger / 100), 16);
    plainText(`${Math.ceil(state.hunger)}`, 528, 42, 15, PALETTE.text, 'left');
    // Day + clock.
    const dayLabel = `DAY ${state.day} / ${DAY.daysToWin + 1}`;
    text(dayLabel, FIELD.width / 2, 30, 24, PALETTE.text, 'center');
    const clockX = FIELD.width / 2;
    const clockY = 50;
    circle(clockX, clockY, 9, '#263238');
    const ang = -Math.PI / 2 + state.dayT * Math.PI * 2;
    const dotX = clockX + Math.cos(ang) * 7;
    const dotY = clockY + Math.sin(ang) * 7;
    circle(dotX, dotY, 3.5, dark > 0.6 ? '#e8eaf6' : '#ffd54f');
    plainText(dark > 0.6 ? 'NIGHT' : state.dayT < 0.1 ? 'DAWN' : state.dayT > 0.55 ? 'DUSK' : 'DAY', FIELD.width / 2 + 70, 54, 13, dark > 0.6 ? '#b39ddb' : PALETTE.muted, 'left');
    // Wolves slain + days survived, right side.
    plainText(`🐺 slain ${state.wolvesSlain}`, FIELD.width - 220, 24, 15, PALETTE.text, 'left');
    plainText(`☀ survived ${state.daysSurvived} night${state.daysSurvived === 1 ? '' : 's'}`, FIELD.width - 220, 46, 15, PALETTE.muted, 'left');

    // Inventory strip, bottom-left.
    const slots = [
      ['🪵', 'Wood', inv.wood],
      ['🪨', 'Stone', inv.stone],
      ['🫐', 'Berries', inv.berry],
      ['🍖', 'Meat', inv.meat],
      ['🔥', 'Torches', state.player.torches],
    ];
    let ix = 16;
    for (const [icon, label, count] of slots) {
      context.fillStyle = PALETTE.panel;
      context.fillRect(ix, FIELD.height - 58, 104, 46);
      plainText(`${icon} ${count}`, ix + 10, FIELD.height - 30, 19, PALETTE.text, 'left');
      plainText(label, ix + 10, FIELD.height - 16, 11, PALETTE.muted, 'left');
      ix += 112;
    }
    // Craft menu, bottom-right. Unaffordable recipes are dimmed so the player can
    // see at a glance what they can build.
    const crafts = [
      ['1', 'Campfire', '5🪵 3🪨', state.inv.wood >= 5 && state.inv.stone >= 3],
      ['2', 'Torch', '2🪵', state.inv.wood >= 2],
      ['3', 'Signal fire', '8🪵 5🪨', state.inv.wood >= 8 && state.inv.stone >= 5],
    ];
    let cx = FIELD.width - 16 - crafts.length * 148;
    for (const [key, label, cost, afford] of crafts) {
      context.fillStyle = PALETTE.panel;
      context.fillRect(cx, FIELD.height - 58, 140, 46);
      plainText(`[${key}] ${label}`, cx + 8, FIELD.height - 30, 14, afford ? PALETTE.text : '#5f6f66', 'left');
      plainText(cost, cx + 8, FIELD.height - 16, 11, afford ? PALETTE.muted : '#45524b', 'left');
      cx += 148;
    }
    // Message toast.
    if (state.messageTimer > 0 && state.message) {
      const alpha = Math.min(1, state.messageTimer);
      context.fillStyle = `rgba(12, 18, 16, ${0.82 * alpha})`;
      const w = Math.min(720, 40 + state.message.length * 9);
      context.fillRect((FIELD.width - w) / 2, 76, w, 34);
      plainText(state.message, FIELD.width / 2, 98, 16, `rgba(245,241,230,${alpha})`, 'center');
    }
    // Controls hint.
    plainText('WASD / arrows move · E gather · Space attack · F eat · 1/2/3 craft · P pause', FIELD.width / 2, FIELD.height - 66, 13, 'rgba(245,241,230,0.75)', 'center');
  }

  function drawFloats(state) {
    for (const f of state.floats) {
      const alpha = Math.min(1, f.life);
      plainText(f.text, f.x, f.y - (1.1 - f.life) * 26, 17, `rgba(255, 241, 118, ${alpha})`, 'center');
    }
  }

  function nearestGatherable(state) {
    let best = null;
    let bestD = 90;
    for (const n of state.nodes) {
      if (n.hp <= 0) continue;
      if (n.kind !== KIND_TREE && n.kind !== KIND_ROCK && n.kind !== KIND_BUSH) continue;
      const d = Math.hypot(state.player.x - n.x, state.player.y - n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function drawField(state, dark, time) {
    drawSky(state, dark);
    drawGround(state, dark);
    // Draw nodes sorted by y so nearer things overlap correctly.
    const sorted = [...state.nodes].filter((n) => n.hp > 0 || n.kind === KIND_TREE).sort((a, b) => a.y - b.y);
    for (const n of sorted) drawNode(n, state, dark, time);
    // Highlight the nearest gatherable and prompt the player to press E.
    const target = nearestGatherable(state);
    if (target) {
      context.strokeStyle = 'rgba(255, 213, 79, 0.9)';
      context.lineWidth = 2.5;
      context.setLineDash([8, 6]);
      context.beginPath();
      context.arc(target.x, target.y, 34, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      const label = target.kind === KIND_TREE ? 'E — Chop wood' : target.kind === KIND_ROCK ? 'E — Mine stone' : 'E — Pick berries';
      context.fillStyle = 'rgba(12, 18, 16, 0.85)';
      const w = 30 + label.length * 8;
      context.fillRect(target.x - w / 2, target.y - 62, w, 26);
      plainText(label, target.x, target.y - 44, 14, '#ffecb3', 'center');
    }
    for (const w of state.wolves) drawWolf(w, dark, time);
    drawPlayer(state, time);
    drawFloats(state);
    // Night darkness overlay (firelight already glows through as radial gradients).
    if (dark > 0) {
      context.fillStyle = `rgba(5, 8, 30, ${dark * 0.42})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8, 12, 10, 0.88)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = accent || '#ffb300';
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plainText(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, accent || '#ffca28', 'center');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, time, dark) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state, dark, time);
    if (screen === SCREEN_TITLE) {
      text('EMBERWILD', FIELD.width / 2, 118, 72, '#ffca28', 'center');
      plainText('Survive the Long Night', FIELD.width / 2, 158, 26, PALETTE.text, 'center');
      drawPanel('A wild valley. Three nights. One way home.', [
        'Gather wood, stone and berries by day.',
        'Build a campfire to hold back the wolves at night.',
        'Raise a signal fire — or survive to the dawn of Day 4.',
        `Best so far: ${best} night${best === 1 ? '' : 's'} survived.`,
      ], 'Press Space or click to start', '#ffca28');
      return;
    }
    drawHud(state, dark);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The valley waits for you.'], 'Press P to resume', '#90caf9');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The wild claims you', [
        `You survived ${state.daysSurvived} night${state.daysSurvived === 1 ? '' : 's'} and slew ${state.wolvesSlain} ${state.wolvesSlain === 1 ? 'wolf' : 'wolves'}.`,
        `Gathered ${state.gathered} resources, built ${state.crafted} things.`,
        `Best: ${best} night${best === 1 ? '' : 's'} survived.`,
      ], 'Press Space or click to try again', '#ef5350');
    } else if (screen === SCREEN_WIN) {
      drawPanel('RESCUED!', [
        `You survived ${state.daysSurvived} night${state.daysSurvived === 1 ? '' : 's'} in Emberwild and slew ${state.wolvesSlain} ${state.wolvesSlain === 1 ? 'wolf' : 'wolves'}.`,
        state.signalBuilt ? 'Your signal fire was seen at dawn — the rescue boat is here.' : 'Three dawns, three long nights — and you are still standing.',
        `Best: ${best} night${best === 1 ? '' : 's'} survived.`,
      ], 'Press Space or click to play again', '#66bb6a');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
