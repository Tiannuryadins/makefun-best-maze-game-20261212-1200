# LANTERN DEEP: five drowned depths, one lantern — a charted map that fills as you go, brass keys, a beacon-lit exit portal, hunting sentries, and every run timed & counted

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Tiannuryadins/makefun-best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Tiannuryadins/makefun-best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original maze game for the [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) bounty on make.fun. You are a delver with a lantern, descending through five flooded depths beneath a sunken city. The dark hides everything beyond your flame — but every step charts the map.

## The systems (all visible in the screenshots)

- **A map that fills as you go** — the charted map on the right starts black and fills in cell by cell as your lantern reveals the maze, with explored keys, gems, oil, the pulsing exit, hunting sentries, and your position. The HUD reports % explored, and charting more of the dark pays bonus points.
- **A way out worth finding** — the exit portal burns a beacon shaft visible through the dark, with an edge compass arrow pointing to it. It stays sealed (🔒) until you collect that depth's brass keys, hidden in the far half of the maze; then it flares open (✦ EXIT OPEN ✦).
- **Timed & counted runs** — every depth runs a live clock against a par time, counts your steps tile by tile, gems, and score; clearing a depth pays a time bonus for beating par plus a charting bonus, and best times persist.
- **Five procedural depths** — The Sunken Steps, Flooded Galleries, The Brass Vaults, Choir of Echoes, The Lantern Heart: bigger braided mazes (loops, not just dead ends), more keys, sentries, traps, and a new palette each depth. Win to descend; clear all five for dawn.
- **Sentries that hunt the light** — cloaked wardens patrol, spot your lantern-glow, flash "!", and pathfind after you. A touch costs a heart and banishes the sentry home so escape stays possible.
- **Lantern oil & stamina** — oil drains and your light radius shrinks with it (flickering flame, warning flash under 22%); oil flasks refill it. Sprinting drains stamina. Spike floors bite, hearts heal, gems pay.
- **Keyboard + mouse** — WASD/arrows, SHIFT sprint, or click any floor tile and the delver pathfinds there along golden breadcrumbs. Three difficulties (Wanderer / Delver / Deepdark), pause, restart, synthesized WebAudio sound and ambient drone — no files, no network.

## How to play

`node serve.ts`, then open http://localhost:8080. Pick a difficulty (1/2/3), press ENTER or BEGIN THE DESCENT. Find the brass keys, follow the beacon, escape before the oil and hearts run out. P pause, R restart depth, M mute.

## Files

- `game/index.html` — the page; `game/src/main.js` — the whole game (procedural maze generation, fog-of-war lantern, charted minimap, sentry AI, campaign, rendering, synthesized audio, screenshot staging via `?shot=title|play|deep|win`).
- `main.ts` — hands the game in (copies `game/` and `screenshots/`, writes `dossier.json` with the vendored `vendor/makefun-game.ts`, copied unchanged from the kit).
- `shots.json` — the four screenshot scenes.
