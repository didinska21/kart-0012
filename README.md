# SLIPHEAT KARTS — drafting charges your boost but cooks your tires until grip dies: 3 tracks × 8 karts × 6 items × 3 laps, 60 item boxes + 80 coins a lap

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/didinska21/kart-0012/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/didinska21/kart-0012/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard)

A complete, original kart racer that runs offline in desktop Chrome from
static files — no build step, no network, no libraries.

## The causal hook

Sit in a rival's slipstream and your **boost charge** fills fast — but the
same dirty air **cooks your tires**. Hot tires grip less: steering answers
late and the tail slides wide exactly when you are fastest. Spend the charge
with SHIFT and you cook them further. Clean air cools you slowly; the blue
❄ cooling strips dump heat fast. Every overtake is a heat budget decision,
and the rivals play by the same physics — they draft, overheat and slide too.

## What's in the race

- **8 karts** on a grid (you start 8th — the comeback is the game), live
  position tower, lap counter, minimap with shortcut, finish podium
- **3 tracks**: Sunnyvale Loop (meadow + orchard dirt shortcut), Ember
  Canyon (sunset hairpins), Neon Harbor GP (night dockyard)
- **6 items**, position-weighted so leaders draw defence and the tail draws
  comebacks: 🌶 Pepper Boost, 🫧 Bubble Shield, 🐝 Homing Bee, 🛢 Grease
  Puddle, ❄ Frost Horn, 🧲 Coin Magnet
- **60 item boxes + 80 coins per lap**, 6 boost pads, 5 cooling strips,
  a dirt shortcut on every track
- Drift with SPACE and release for a boost; one hit = exactly one spin

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | drive |
| SPACE (hold in a corner, release) | drift, then drift boost |
| SHIFT | spend slipstream charge |
| E or mouse click | fire item |
| hold mouse | steer toward pointer |
| 1 / 2 / 3, ENTER | pick track, start |
| R / ESC | restart / back to menu |

## Run it

Serve `game/` with any static server and open it in desktop Chrome, e.g.
`python3 -m http.server --directory game`. Screenshots are staged from the
real simulation via `?shot=cover|drift|items|finish`.

## Structure

- `game/src/config.js` — tuning: kart, slipstream/heat, roster, items
- `game/src/track.js` — three circuits, centerline sampling, placements
- `game/src/race.js` — physics, AI, items, laps, positions, finish
- `game/src/render.js` — world, karts, HUD, minimap, menu, podium
- `game/src/input.js` / `audio.js` — keyboard+mouse, generated WebAudio
- `game/src/shots.js` — deterministic screenshot scenes
- `main.ts` + `vendor/makefun-game.ts` — make.fun hand-in and dossier

MIT licensed. Original names, art and code; any resemblance to a plumber
in a kart is purely thermal.
