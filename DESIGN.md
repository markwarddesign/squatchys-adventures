# Squatchy's Adventures: the game plan

This is the plan everything in the game should fit. When you add a level, a character, a menu or a toy, check it against this page first.

## The promise

**Keep the squatch secret.** Penny Flash, a photographer, has come to Squatch Valley to get one clear photo of a squatch. Squatchy follows her trail from his family's den out across Idaho and spoils every shot. Along the way he collects a present for Mama's birthday from each place.

Three things every part of the game should do:
1. **Push the story on.** Every place is a chapter of Penny's trail, and it tells you where the trail leads next.
2. **Be playful to move around in.** Running, gliding, climbing, sliding, swimming and riding should feel good everywhere, not only in one level.
3. **Look like one storybook.** Characters are soft plush toys, worlds are bright and chunky, and the menus look like wood-framed storybook cards.

## The structure: a hub, 3 acts, and side trips

```
                 ┌──────────── Squatch Valley (the hub: Mama's den) ────────────┐
                 │  3 roads leave the village green, one per act, via act gates │
  Act I  · The Valley         Act II · The Canyon              Act III · The High Country
  (green woods, creeks)       (gold rock, violet caves)        (snow and ice)
  1 Wildflower Meadow         4 Glowcap Cave                   7 Yeti Mountain
  2 Salmon Falls              5 Knievel Hill                   8 Frosty Peak
  3 Ranger Camp               6 Perrine Bridge
     side trips:                 side trips:                      holiday trips (open any time):
     Glowmoss Grotto (ch 1)      Banana Jungle (after ch 3)       Jingle Village
     Secret Island (after ch 2)  Coral Cove (after ch 4)          Great Reindeer Race (after Jingle Village)
                                 Squatch Moon (after ch 5)
```

- **Hub: Squatch Valley.** The den sits on a village green. Three roads leave the green, one per act, each through a painted act gate: the **Lake Road** west past Hidden Lake (Act I, chapters 1–3), the **Canyon Road** across the river bridge to the falls, the Mushroom Grove and the golden canyon grass (Act II, chapters 4–6), and the **Frost Trail** south through Crystal Hollow to frosty ground (Act III, chapters 7–8). Along each road the chapters come in story order, each trailhead farther from the den than the last. A trail stays blocked by a fallen log until the story reaches it, and a gold marker on screen points to the next one.
- **Acts** are groups of chapters with one look (palette, music, weather). The first time you enter an act it opens with a title card ("Act II · The Canyon").
- **Chapters** (the 8 main places) unlock one after another. Each one gives Mama a present.
- **Side trips** are optional worlds, each found through a secret in the world (the raft, the seaplane, the dive flag, the rocket, the lily-pond glow). They **open only after the chapter that hints at them**, so the story and the game agree: Penny's notebook in Ranger Camp mentions a "Bigfoot on a tropical island", and after that the seaplane will fly you to Bob's jungle. Once found, a side trip stays open. Trips leave from clear places: **Hidden Lake Dock** (Penny's seaplane to Banana Jungle; Secret Island out in the lake), Santa's sleigh by the den, and onward from inside a trip (the jungle's dive flag to Coral Cove, the island's rocket to Squatch Moon). When a chapter opens a trip, the win card says so and how to get there, and a **blue marker** in the valley leads to it until you've been.
- **Holiday trips** (the North Pole) are seasonal and open any time.

The data for all of this lives in `index.html`: `PLACES` (chapters), `WORLDS` (side trips), `ACTS` (acts), `CHAPTERS` (story lines), `TRIP_AFTER` (what each side trip needs), `TRIP_FROM` / `TRIP_HOW` (where each trip leaves from), `TRAILS` (hub trailheads).

## The template for every level

Every chapter has the same parts, so players always know what to do:

| Part | What it is |
|---|---|
| Story goal | The thing Penny's trail needs from you here (★ 1). It earns Mama's present. |
| 3 golden pinecones | Hidden around the level for explorers (★ 2). |
| A challenge | One skill test, like a time limit, never getting spotted, or never falling in (★ 3). |
| A secret spot | Optional; it is marked on the win screen. |
| A friend | Someone to talk to who gives the story goal. |
| A toy | One thing to play with that is not needed for the goal (a slide, a ride, a hoop course). |

Side trips have **one treasure** and **one friend**, plus toys. Every place has a **chapter title, a "story so far" line and a "trail leads on" line** in `CHAPTERS`.

## Art direction

- **Characters are plush toys.** They are soft, round and cute, never creepy. Squatchy and cousin Bob are modelled on real plush toys. Every character uses the plush rig (`buildSquatch`) with costume options (flower, apron, scarf, shaggy yeti coat). If a 3D character changes, say whether its 2D sprite still matches.
- **Animals are semi-realistic but friendly.** They have real proportions with big kind eyes and soft fur.
- **One palette per act.** Act I is fresh greens and creek blues. Act II is gold, rust and violet. Act III is white, ice blue and pine. Side trips have their own bright accent (jungle green, coral pink, moon violet).
- **The map is a storybook map.** Acts are named in ribbons and chapters sit on one dirt trail. Side trips sit out on the Far Shores to the west, linked by dotted travel routes.

## UI system

One skin for everything (the CSS block "the game's skin"):
- **Cards** are paper panels in a wood frame with a red ribbon title.
- **Buttons** are chunky and glossy: green means go, gold means retry or alternative, blue means navigate.
- **The HUD** is dark glass chips with gold rims, in the top corners only.
- **Toasts** are short wood-framed notes. A **banner** shows the chapter title in big outlined letters.
- **How to play** is its own screen, opened from the title and pause screens, never a wall of text.

## Roadmap (next)

1. Give each act its own music and weather, and a short act-finale moment (Ranger Camp, Perrine Bridge, Frosty Peak).
2. Give every chapter a toy from the template (some still lack one).
3. Give the hub a "Penny's tent" board that shows the chapter list and stars, the same as the map.
4. Redraw the 2D sprites for Mama and the yetis to match their new 3D looks.
