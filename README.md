# Squatchy's Adventures

A 3D adventure for the browser. It's Mama Squatch's birthday tomorrow, so Squatchy sets off across Squatch Valley to find 8 presents, from the salmon falls and a night-time ranger camp to the Snake River Canyon in Twin Falls and the yetis' mountain.

Part of the [Game Clubhouse](https://markwarddesign.github.io/). Squatchy is the same 3D model as Baby Squatch's Pinecone Island.

## The map

The game opens on an illustrated map of Squatch Valley. Tap a place to see its goals and best time, and tap again (or press Go) to travel there. Squatchy's token hops along the trail. Each place opens once you've finished the one before it.

## The places

| Place | What's new |
|---|---|
| **Mama's Den** | Home. Every present you find goes on the party table. Find all 8 for the birthday party. |
| **Wildflower Meadow** | Stumps, bouncy mushrooms, floating stepping stones, a raft and sinking lily pads. |
| **Salmon Falls** | Lily pads, a river of drifting logs, then catch 8 leaping salmon at the waterfall (ripples show where one will jump). |
| **Ranger Camp** | A night-time sneak. Rangers walk with flashlight cones and a searchlight sweeps from the tower. Hide in bushes, duck behind tents and rocks, or stay up high (rangers never look up). |
| **Glowcap Cave** | Dark, with a lantern glow. Blue and pink blocks take turns, hidden paths appear when you get close, bats, and 6 crystals to light. |
| **Knievel Hill** (Twin Falls) | Rocket-skateboard down the hill, hit the boost pads and jump the Snake River Canyon. 3 rocket boosts per jump. Miss and the parachute pops. |
| **Perrine Bridge** (Twin Falls) | BASE jump off the bridge, open your parachute, steer through 6 rings and land on the sandbar. |
| **Yeti Mountain** | Slippery ice, a grumpy yeti rolling snowballs, wind gusts on a narrow ridge, a ski lift and a friendly yeti at the top. |
| **Frosty Peak** | A snowboard race against the Yeti down a mountainside of pines and jumps. |

Every place has **3 stars**: find the present, find the 3 golden pinecones, and beat that place's challenge (no splashes, never spotted, light every crystal, land in the bullseye, beat the Yeti...). Checkpoints are little campsites whose fire lights up when you reach them. Stars, best times and best trick scores are saved in `localStorage`.

## Controls

| | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Move / steer | WASD / arrows | drag on the left side | left stick |
| Jump (hold for higher) | Space | Jump button | A |
| Rocket boost, open parachute | Space (in the air) | Jump | A |
| Tricks on a board, in the air | F + ↑ front flip, F + ↓ backflip, F + ← / → 360, F alone grab | Trick button + stick | X |
| Look around | drag the mouse, Q / E, scroll to zoom | drag on the right side | right stick |
| Camera: Free, Follow, Squatch-eye | V | 🎥 button | Y |
| Pause / mute | P or Esc / M | II button | Start |

Chain tricks in one jump for a combo bonus. Land in the middle of a flip and it's a wipeout.

## Tech

One static `index.html`, no build step. 3D with [Babylon.js](https://www.babylonjs.com/) from a CDN, the Fredoka font, and a tiny WebAudio synth for sound effects. Places are built in code from a small kit (slabs, ramps, mesas, movers, campsites, rangers...) in the `PLACES` list. Add `?test` to the URL to unlock every place.

Run locally with any static server, e.g. `python3 -m http.server`.
