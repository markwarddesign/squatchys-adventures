# Squatchy's Adventures

A 3D adventure for the browser: **Keep the Secret!** A photographer called Penny Flash has come to Squatch Valley with a bag full of trail cameras. If she gets one clear photo of a squatch, folks will come looking forever. Squatchy has to help his woodland friends, knock Penny's cameras over from behind, and lead her on a wild goose chase, from the salmon falls to the Snake River Canyon in Twin Falls and the yetis' mountain.

Part of the [Game Clubhouse](https://markwarddesign.github.io/). Squatchy is the same 3D model as Baby Squatch's Pinecone Island.

## Squatch Valley

The game starts in **Squatch Valley**, a big walkable valley: Mama's den on its hill, a river with log bridges, forests, rolling hills, a lookout, and Penny's camp with her camper van. Eight trailheads lead off to the places in the story; each one opens when the story gets there (until then a fallen log blocks it). Squatchy's friends gather at the den as the story goes on, and every keepsake he brings home goes on the table outside.

Things to do in the valley: knock over Penny's 6 valley cameras, find 10 golden pinecones in high and hidden spots, and hide in the bushes near Penny's camp to overhear what she's planning next. Don't let Penny see you!

The illustrated map is now fast travel (pause → Map).

## The story

| | Place | Who needs help | Jobs |
|---|---|---|---|
| 1 | **Wildflower Meadow** | Clover the bunny | Knock over 3 cameras, find 5 lost carrots (two are over in Bramble Hollow), pick flowers on Flower Hill |
| 2 | **Salmon Falls** | Ollie the otter and Bram the beaver | Knock over 3 cameras (one is on top of the waterfall), catch 8 leaping salmon, catch the giant one |
| 3 | **Ranger Camp** | Professor Hoot | Sneak past rangers at night and take back Penny's blurry photo from the ranger cabin |
| 4 | **Glowcap Cave** | Mama | Light 6 crystals, clear out the cameras, reach the family's hidden grotto |
| 5 | **Knievel Hill** (Twin Falls) | Hoot | Find 3 rocket fuel cans, launch off Evel Knievel's real 1974 dirt ramp, dodge Penny's drones and the crosswind, and topple her GIANT camera |
| 6 | **Perrine Bridge** (Twin Falls) | Hoot | Walk out on the steel truss arch bridge (486 ft above the river), BASE jump and grab Penny's lost roll of film from the sandbar |
| 7 | **Yeti Mountain** | Yuki the yeti (and grumpy Grumbo) | Dodge Grumbo's snowballs, cross the windy ridge, ride the lift up to warn Yuki |
| 8 | **Frosty Peak** | Yuki | The finale: snowboard race down the mountain and leave Penny with a photo of a snowman in a scarf |

Then it's home to the den for the party.

Each place has a quest list (top right) and **3 stars**: finish the quest, find its 3 golden pinecones, and beat its challenge (finish in under 2:00, no splashes, never spotted, never snapped by a camera, land in the bullseye, fly through all 6 rings, no snowball hits, beat Yuki down the mountain). Trail cameras and rangers see in coloured cones: walk in front of a lens and it's **SNAP!**, back to the last campsite. Sneak up from behind and give the camera a push.

Walk up to friends to talk to them; tap (or press Space) to move the conversation along.

## Controls

| | Keyboard | Touch | Gamepad |
|---|---|---|---|
| Move / steer | WASD / arrows | drag on the left side | left stick |
| Jump (hold for higher) | Space | Jump button | A |
| Rocket boost, open parachute | Space (in the air) | Jump | A |
| Tricks on a board, in the air | F + ↑ front flip, F + ↓ backflip, F + ← / → 360, F alone grab | Trick button + stick | X |
| Look around | drag the mouse, Q / E, scroll to zoom | drag on the right side | right stick |
| Camera: Free, Follow, Squatch-eye | V | 🎥 button | Y |
| Talk / next line | Space or Enter | tap the screen | A |
| Pause (map, back to the valley) / mute | P or Esc / M | II button | Start |

Chain tricks in one jump for a combo bonus. Land in the middle of a flip and it's a wipeout.

## Tech

One static `index.html`, no build step. 3D with [Babylon.js](https://www.babylonjs.com/) from a CDN, the Fredoka font, and a tiny WebAudio synth for sound effects. Places are built in code from a small kit (organic ground chunks, ramps, movers, campsites, rangers, trail cameras, friends...) in the `PLACES` list; the story, quests and dialogue live in `STORY`, `VALLEY_INTRO` and `VALLEY_BEATS`. Add `?test` to the URL to unlock every place.

Run locally with any static server, e.g. `python3 -m http.server`.

## Profiles

Sign in with a Game Clubhouse profile on the title screen and your adventure saves to that profile (game id `squatchys-adventures`), so it follows you to any device. Guests save on the device; a guest adventure moves into a brand-new profile the first time you sign in.
