// The screenshot scenes behind ?shot=start|day|night|win. Each one plays the real
// rules forward from a fresh world (or stages real world state) so the frame is what a
// short game really looks like, and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_WIN, KIND_FIRE, KIND_SIGNAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const ACTION_GATHER = 4;
const ACTION_CRAFT_FIRE = 32;

/** Step the world forward `seconds` with a fixed move and no actions. */
function advance(world, seconds, move = { x: 0, y: 0 }) {
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) world.step(STEP, move, 0);
}

export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'day') {
    // Morning gathering: walk to the nearest tree and chop it, then light a campfire.
    state.dayT = 0.22;
    const tree = state.nodes.find((n) => n.kind === 0 && n.hp > 0);
    if (tree) {
      state.player.x = tree.x - 40;
      state.player.y = tree.y + 10;
      for (let i = 0; i < 3; i += 1) {
        world.step(STEP, { x: 0, y: 0 }, ACTION_GATHER);
        advance(world, 0.6);
      }
    }
    // Light the campfire with the gathered wood (top up stone so the craft succeeds).
    state.inv.stone = Math.max(state.inv.stone, 3);
    world.step(STEP, { x: 0, y: 0 }, ACTION_CRAFT_FIRE);
    // Step over to a berry bush so the gather prompt ring shows in the shot.
    const bush = state.nodes.find((n) => n.kind === 2 && n.hp > 0);
    if (bush) {
      state.player.x = bush.x - 38;
      state.player.y = bush.y + 8;
    }
    advance(world, 0.4);
    state.message = 'Campfire lit — its glow keeps the wolves back and warms you.';
    state.messageTimer = 6;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    // A campfire already burns; night falls and the wolves close in.
    state.dayT = 0.3;
    state.inv.wood = 12;
    state.inv.stone = 6;
    state.inv.berry = 5;
    world.step(STEP, { x: 0, y: 0 }, ACTION_CRAFT_FIRE);
    state.player.x = 640;
    state.player.y = 380;
    const fire = state.nodes.find((n) => n.kind === KIND_FIRE);
    if (fire) { fire.x = 640; fire.y = 420; }
    state.dayT = 0.59;
    advance(world, 12); // cross into night; wolves spawn and hunt
    state.message = 'Night falls — wolves are hunting. Stay near firelight!';
    state.messageTimer = 6;
    return { screen: SCREEN_PLAY, best: 1 };
  }
  if (name === 'win') {
    // Dawn of day 4, signal fire smoking: rescued.
    state.dayT = 0.05;
    state.day = 4;
    state.daysSurvived = 3;
    state.wolvesSlain = 4;
    state.gathered = 38;
    state.crafted = 3;
    state.inv.wood = 6;
    state.inv.stone = 2;
    state.inv.berry = 4;
    state.inv.meat = 2;
    state.player.x = 640;
    state.player.y = 400;
    state.nodes.push({ kind: KIND_SIGNAL, x: 700, y: 380, hp: 99, maxHp: 99, phase: 0, size: 1.4 });
    state.nodes.push({ kind: KIND_FIRE, x: 580, y: 420, hp: 99, maxHp: 99, phase: 1, size: 1 });
    state.signalBuilt = true;
    state.won = true;
    void EVENT_WIN;
    return { screen: SCREEN_WIN, best: 3 };
  }
  if (name === 'end') {
    // Game over: a wolf got the player on night two.
    state.day = 2;
    state.daysSurvived = 1;
    state.wolvesSlain = 1;
    state.gathered = 14;
    state.crafted = 1;
    state.health = 0;
    state.over = true;
    return { screen: SCREEN_OVER, best: 1 };
  }
  // Default: start — a fresh morning, title screen over the living valley.
  advance(world, 4);
  return { screen: SCREEN_TITLE, best: 0 };
}
