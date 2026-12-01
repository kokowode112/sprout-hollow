# Sprout Hollow

A complete little gardening game for make.fun's "best gardening game" bounty.
Plant seeds, water them with your can, watch them grow through four seasons,
and harvest them for coins and XP — forty days, six crops, rain, heatwaves
and aphids included. Everything is drawn procedurally on a canvas and every
sound is synthesised with WebAudio: no network requests, no external assets.

## How to play

- **Plant:** click a seed in the pouch at the bottom (or press 1–6), then click
  empty soil. Seeds cost coins in the shop on the right.
- **Water:** press W (or click the can) and click a planted plot. A full can
  waters 6 plots — refill it at the pond, or press R.
- **Grow:** press N (or the End Day button) to end the day. Watered crops grow
  overnight; dry soil stalls growth, and a crop left dry for two days wilts
  (water it to revive it).
- **Harvest:** click a mature crop (it glows gold and says "✓ ready") to collect
  coins and XP.
- **Seasons:** each season lasts 10 days and favours two crops, which pay +50%
  coins. The calendar at the top right always shows the season, the day, the
  favoured crops and tomorrow's weather forecast.
- **Weather:** rain waters every bed for free; a heatwave dries watered soil
  overnight. Aphids sometimes land at dawn — click them to shoo them off
  before they eat a day of growth.
- **Levels:** harvesting earns XP. New seed types unlock as you level up:
  Sunflower at 2, Fire Tomato at 3, Lantern Pumpkin at 4.
- **The year:** after day 40 the final score appears. Press Enter for a fresh
  year, or C to keep gardening in endless mode.

## Controls

| Key / mouse | Does what |
| --- | --- |
| Click a seed (1–6) | Pick that seed |
| W or 0 | Pick up the watering can |
| Click a plot | Plant / water / harvest / shoo aphids |
| Click the pond / R | Refill the watering can |
| Click a shop row | Buy one seed |
| N or End Day button | End the day |
| P or Esc | Pause |
| M | Mute |
| B | Hide / show the shop |
| Space / Enter | Start, resume, new year |

## Crops

| Crop | Days to grow | Seed | Sells for | Unlock |
| --- | --- | --- | --- | --- |
| Radish | 2 | 4c | 12c | Start |
| Dew Lettuce | 3 | 6c | 18c | Start |
| Carrot | 4 | 8c | 26c | Start |
| Sunflower | 5 | 12c | 40c | Level 2 |
| Fire Tomato | 6 | 15c | 55c | Level 3 |
| Lantern Pumpkin | 8 | 20c | 90c | Level 4 |

## Seasons

| Season | Days | Favoured crops |
| --- | --- | --- |
| Spring | 1–10 | Radish, Dew Lettuce |
| Summer | 11–20 | Fire Tomato, Sunflower |
| Autumn | 21–30 | Carrot, Lantern Pumpkin |
| Winter | 31–40 | Carrot, Radish |

## Running it

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```
node serve.ts   # http://localhost:8080
```

To hand the entry in, run the program at the repository root:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` there. `node tests/smoke.mjs` checks the build and the garden
rules headlessly.

## Layout

- `game/index.html` — the page and its canvas.
- `game/src/config.js` — crops, seasons, tuning numbers, layout.
- `game/src/random.js` — the seeded RNG behind weather and pests.
- `game/src/world.js` — the garden rules (plots, days, weather, pests, shop, XP).
- `game/src/audio.js` — WebAudio sound effects.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/render.js` — all canvas drawing and hit-testing.
- `game/src/shots.js` — the four staged screenshot scenes.
- `game/src/main.js` — boot, the game loop and the screen state machine.
- `main.ts` — the hand-in program (Node 22, standard library only).
- `serve.ts` — a tiny static server for local play.
- `tests/smoke.mjs` — dossier build + headless world-logic checks.
