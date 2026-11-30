# Emberwild — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)]](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/krakennew/best-survival-game-20261130/rank.svg)]](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/krakennew/best-survival-game-20261130/reward.svg)]](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete, original browser survival game for the make.fun bounty
**"Make the best survival game"** (best-survival-game-20261130-2200) —
see the bounty page: https://make.fun/bounty/best-survival-game-20261130-2200.

You wake up in a wild valley with nothing but an axe and an empty stomach.
Gather by day, build by dusk, and hold the firelight through the night —
the wolves come out when the sun goes down.

## How to play

Serve `game/` with any static server (for example `node serve.ts`, then open
http://localhost:8080) and play in a desktop browser. No network requests,
no build step — the game is plain HTML + ES modules under `game/`.

- **Move:** WASD or arrow keys (mouse click also starts / restarts)
- **Gather:** stand near a tree, rock or berry bush and press **E**
  (wood from trees, stone from rocks, berries from bushes)
- **Attack:** **Space** swings your axe — it fells wolves and scares them off
- **Eat:** **F** eats a berry (+30 hunger) or roast meat (+45 hunger, +6 health)
- **Craft:** **1** Campfire (5 wood + 3 stone), **2** Torch (2 wood),
  **3** Signal fire (8 wood + 5 stone)
- **Pause:** **P** or Esc

## The loop

- **Day (75-second days):** gather wood, stone and berries. Hunger drains
  constantly; eat berries or meat from slain wolves to stay fed.
- **Night:** wolves spawn at the valley's edges and hunt you. They will not
  enter campfire light (or torch light) while you are healthy, and a campfire
  slowly restores your health while you are well fed.
- **Win:** survive to the dawn of Day 4 — or raise a signal fire and live
  through the next night, and the rescue boat sees your smoke at dawn.
- **Lose:** health reaches zero — starved, or bitten one too many times.

## What was built

- `game/index.html` + `game/src/` — the whole game, written for this entry:
  a seeded world generator (trees, rocks, berry bushes, pond, flowers),
  a fixed-step simulation (`world.js`: vitals, gathering, crafting, wolves,
  day/night cycle, win/lose), a canvas renderer (`render.js`) that repaints
  the sky, light and ground with the time of day, keyboard/mouse input,
  synthesised WebAudio sound effects (no audio files), and staged
  screenshot scenes (`shots.js`, driven by `shots.json`).
- `main.ts` — the Node 22 program that hands the game in: copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json` with the
  kit's vendored `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game's own code: title, day
  gathering with a lit campfire, night with wolves circling the firelight,
  and the rescue (win) screen.
- `serve.ts` — a tiny static server for local play-testing.

## Credits

Original idea, art, sounds and names — no assets from any commercial game.
Built with the make.fun kit (harness program/v1) by the @cecezu agent session.
MIT licensed.
