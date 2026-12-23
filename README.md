# Fall Line

<img src="docs/brand/logo.svg" alt="Cold Smoke Games" width="420">

An extreme sports game by **Cold Smoke Games** that runs in the browser. Ski: drop 930 m down a 2.6 km alpine course, carve 38 gates, and throw flips, spins and grabs off nine jumps. Surf: ride an endless reef break under snowy mountains. The wave grows as you ride, buoys stand on the face to pass above or below, and a clock runs down. Get barrelled, and launch off the lip.

![Carving through the course](docs/carve.jpg)

![Backflip off a jump](docs/backflip.jpg)

![Tucked under the lip in a barrel](docs/barrel.jpg)

## Play

You need [Node.js](https://nodejs.org) 22 or newer and a browser with WebGL 2.

```
npm install
npm start
```

Then open http://localhost:4173. The build also writes `dist/Fall Line.html`, a single file that runs offline by double click.

Pick Ski or Surf on the lift ticket.

| Ski | On snow | In the air |
|---|---|---|
| ← → | Carve | With Space: spin |
| ↑ | Tuck | With Space: frontflip |
| ↓ | Hockey stop | With Space: backflip |
| Space | Hold and release to jump, or hold off a kicker | Hold to rotate, let go to land |
| Shift | | Grab |
| C / R / Esc / M | Helmet view, restart, pause, mute | |

| Surf | On the wave | In the air |
|---|---|---|
| ← → | Turn up the face and back down | With Space: spin |
| ↑ | Pump for speed | With Space: frontflip |
| ↓ | Stall, and let the wave curl over you | With Space: backflip |
| Space | Jump off the lip | Hold to rotate, let go to land |
| Shift | | Grab your board |
| C / R / Esc / M | Rider view, ride again, pause, mute | |

Skiing: a missed gate costs 2 seconds. Landed tricks score Style, and each different element in one jump multiplies the score. Land upside down or sideways and you fall.

Surfing: you have 40 seconds on the clock. Pass each buoy on the side it is marked for: yellow with its cones up means pass above, nearer the lip; red with its cones down means pass below. The right side adds time, and a wrong side costs 2 seconds. Barrels and tricks add time too, and the bonus shrinks the further you ride. When the clock runs out, the ride ends as soon as you land or come out of the barrel. The score is the metres you ride. Stay ahead of the white water.

## How it works

- `src/physics.js`: force-based skiing at 120 steps a second. The body rides a sprung leg over a ski whose sideways grip depends on how hard it is pressed into the snow.
- `src/rig.js`: poses the skeleton from those forces with springs and inverse kinematics. There are no animation clips.
- `src/world.js`: the mountain as one height function shared by physics, rendering and props.
- `src/scene.js`: three.js rendering, including the snow, cloth and mountain shaders.
- `src/surf/`: the surfing. `wave.js` is the breaking wave as one function, used by the ride (`physics.js`) and repeated in the water shaders (`ocean.js`); a test checks that the two agree. `buoys.js` places the buoys on the face. `splash.js` is the water in the air and `rig.js` poses the surfer.
- `src/partner.js`: a second skier that follows orders through `window.partner` (skiing only).
- `blender/`: the models, made by Blender 5.3 Python scripts. The riders are sculpted as signed distance fields and baked to one texture set. The mountain heightmap comes from `terrain.mjs` (Node), an erosion simulation.

## Test

```
npm test            # physics and scoring in both sports, and the second skier
npm run test:play   # plays the built game in Chrome or Edge with real key presses (Windows)
```

## Rebuild the models

The finished models are in `assets/`, so you only need this to change them. `run.sh` expects Blender 5.3 at its default Windows path, and the bakes need an NVIDIA RTX card.

```
sh run.sh skier; WHO=surfer sh run.sh skier; sh run.sh board
for i in 0 1 2; do ONE=$i sh run.sh rocks; done; sh run.sh rocks_join
sh run.sh trees; sh run.sh props
node blender/terrain.mjs shots/terrain && sh run.sh mountains
```
