# SHAMAL

Multiplayer monster truck racing across a desert that is generated from a new seed every race. Runs in the browser on phones, iPads and computers. One Node server hosts the page and the race rooms.

## Run it

    npm install
    npm run dev        # http://localhost:3000

## Put it on Render

`render.yaml` sets everything up: in Render choose New, Blueprint, and pick this repository. The build command is `npm ci && npm run build` and the start command is `npm start`. Every push to the default branch redeploys.

The free plan sleeps after 15 minutes without visitors, and the first visit after that takes about a minute.

## Where things are

| Path | What it does |
| --- | --- |
| `gen/gen.c` | Terrain generator: dunes, mesas, strata, erosion, road carving, ambient occlusion. Compiled to `assets/gen.wasm` with `npm run wasm` |
| `shared/world.js` | Random course, loops, wall rides, ramps, pads, themes |
| `shared/room.js` | Lobbies, countdown, laps, knockout, power-ups, bots. Runs on the server online and in the browser for solo play |
| `server/index.js` | Web server and WebSocket rooms |
| `client/src/game/` | Truck physics, driving help (`assist.js`), bot driver, controls and camera look, sound (`worklet.js` models the V8s) |
| `client/src/gfx/` | Renderer: terrain, sky, water, fog, shadows, bloom, truck models, spray |
| `client/src/ui.js`, `hud.js` | Menus and race display |

## Useful commands

- `npm test` bakes three maps and drives a full lap in every truck
- `node tools/human.mjs 2` drives eight maps like a casual keyboard player (0 = no driving help, 1 = Normal, 2 = Easy) and counts spins, rolls and time off the road
- `node tools/world-preview.mjs 1:wadi 2:empty && python3 tools/preview.py 1 2` draws maps from above
