# Ember Vale — Lantern Courier

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/cfen24713-debug/ember-vale-lantern-courier/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/cfen24713-debug/ember-vale-lantern-courier/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**6 beacons · 3 tools · 4 commissions · 3 weathers · answer 2 riddles, ride 1 dragon**

An original offline open-world browser game, built for the make.fun bounty
**"Make the best open world game"** ($175 USDC, 50 paid places, deadline
2026-12-27 00:00 UTC): https://make.fun/bounty/best-open-world-game-20261224-0000

You are Wren the Courier. In **10 minutes**, cross the 3400×2500 Ember Vale
along the golden route and light all six landmark beacons in order:
Ember Market → Grainwind Mill → Moss Shrine → Mistral Harbor →
Starfall Observatory → Dusk Lighthouse. Gather 12 ember shards on the way
(spend 3 to upgrade). Light all six to win; run out of dusk and the vale
goes dark.

## The world

- Gradient terrain with mottled grass, striped fields, sparkling river and
  lake, dark forest floor against shouldered, rutted roads — road and forest
  read apart at a glance. Houses and trees carry layered shadows, chimney
  smoke, window flower boxes and fruit trees; dusk and night lighting, lantern
  glow, stars and moon, rain streaks and lightning flashes.
- The courier has facial expressions (calm / frightened / happy / determined,
  changing with events), a cloak, scarf and satchel, and a walk cycle. The
  horse-cart has a maned horse with a gait, a striped canopy, cargo crates and
  barrels, a flag, hanging lanterns and rotating spoked wheels with ground
  contact shadows; the front wheels visibly steer.
- 20 villagers, 3 elders, birds and particles — everything is drawn in code,
  no image assets, no libraries, no network requests.
- One shared scale (courier ≈ 78 units ≈ 1.7 m): elders and villagers match
  the courier, the robber is taller and broader, the wolf's back reaches the
  courier's waist, cart and horse together span about 2.6 courier heights,
  pines stand about 2.3 heights (the largest near 3), cottage doors clear the
  courier's head.
- Collision that does not trap you: the cart collides as four circles (horse
  head / body / shafts / carriage), trees collide at the trunk, houses as wall
  rectangles. Movement slides along obstacles, steering is swept, reversing
  always escapes overlap, water has a depth gradient back to shore, mounting
  and dismounting pick safe spots, and click-to-ride pathfinds on the road
  graph with staged stuck recovery.
- Three bridges carry the roads over the river, each centred exactly on the
  road–river crossing with approach ramps; drawing, collision and the water
  exemption share one data table.
- A second river winds from the north-west forest past the market into a
  deep goldfish pond, then leaves through a narrow stream to the central
  river and on to the south-east. The whole water system is drawn as one
  layered body with flared, foam-collared mouths, so pond, tributary,
  stream and river blend without hard seams (the map draws it the same
  way). Eighteen goldfish — orange, red, white, gold, black and pink —
  swim in leader-led schools with spine-wave bodies, flowing translucent
  tails, depth shading (deep fish darker and smaller), bubbles, leaps and
  scatter-and-regroup behaviour around your boat. A rowboat waits at the
  market dock (E to board): row with WASD, oars dipping and splashing;
  downstream runs about 3x faster than rowing against the current, and the
  pond itself is open water you can row anywhere. On foot you cannot enter
  the water at all — walking or jumping at a bank splashes you back with a
  "too deep, take the rowboat" warning; crossings are bridges or the boat.
- Ember Market is a walled courtyard of tall pavilion stalls — high posts,
  eaved striped roofs, hanging lanterns, long shadows — with an open stone
  ramp at its north-east entrance (low side rails, no gate) that the cart
  drives up and down between plaza and road.
- The sun and moon live fixed in the top-left corner badge and hand over
  strictly in sequence — the sun (orange at dawn and dusk) sets completely
  before the moon rises, and the moon sets before the sun returns; they are
  never on screen together. Daylight brings a warm sun glow, night a cool
  moon glow with stars, and early morning adds Tyndall god-rays slanting
  from the corner through mist and drifting dust. Rain and storm clouds
  veil the corner body, and a sun/moon glitter path shimmers on the pond.
- Natural cart steering: the smaller cart turns with a speed-dependent
  radius (tight at a walk, wide arc at a gallop, auto-slowing for corners)
  and capped angular acceleration, so the heading eases through bends with
  no snap flips; the horse leads into the turn while the cabin lags behind
  the hitch like a real trailer and straightens out, reversing (Shift +
  opposite direction) swings the cabin without jack-knifing, and the
  click-to-ride autopilot uses the same model and slows before bends.
- Beginner tutorial: first entry starts a 7-step guided training (move,
  market torch/beacon, cart, map/compass, boat, shards/upgrades, dangers)
  with a pulsing highlight ring and arrow on each target, auto-detected
  completion, a Skip button, and the countdown plus day/night cycle paused
  while learning; finishing grants +100 score and a refilled lantern, and
  the ? Guide button (or H) replays it any time. English/Chinese throughout.
- Feel and sound: cart acceleration, coasting and braking inertia, body lean
  and horse-head lead in turns, wheel speed matched to ground speed, dust and
  speed lines at a gallop. Synthesised WebAudio throughout — hoofbeats at
  walk / trot / gallop, footsteps that change on road, grass and forest leaf
  litter, creaking cart wheels, roars, thunder, a dragon cry, night crickets.
- Forest immersion: canopies fade translucent as you enter, foreground leaves
  occlude the courier, the light dims with dappled spots, leaves rustle and
  birds burst out. Event feedback everywhere: beast attacks pulse red at the
  screen edge with a heartbeat, robbers close the vignette to a gong, the
  dragon turns the sky violet-gold, rain fades in and out, lightning flashes
  before its thunder, night falls smoothly as stars come out.

## Systems (every number is real)

- **Day and night** cycle every 240 seconds (dawn 25 / day 80 / dusk 45 /
  night 90). When night falls you choose: ride on into beast country, or camp
  until dawn (−20 seconds, wick and stamina restored).
- **Beast chase**: at night in grass and forest, rustling, a roar and a "!"
  warn you 2.6 seconds before the wolf charges. Sprint away (+150) or wave the
  torch with Q (+150). If it bites and holds you, mash the big DRIVE OFF!
  button — 10 clicks within 5 seconds (progress and timer on screen) drives
  it off for 10 wick and 50 points; click too slowly and you are mauled to
  death. Carrying the hero sword drives it off instantly, unharmed.
- **Robber rock-paper-scissors**: robbers stop you on the road and it is
  settled by rock-paper-scissors (keys 1/2/3 or click). Win +250, draw
  replays, lose and you are sent back to the last lit beacon (lit beacons stay
  lit). Carry the hero sword and press 4 to drive them off instead.
- **3 tools**: the torch (pick up at Ember Market, Q drives off beasts), the
  villagers' blessing (ask any of the 3 elders with F; beast and robber odds
  drop to about 1/6 for 60 seconds, HUD countdown included), and the hero sword (pick up at Mill
  Hamlet; robbers need no guessing game). The HUD shows what you carry.
- **Wind and wick**: wind direction turns about every 40 seconds (HUD arrow);
  3 gust zones (dashed circles on the map) drain your wick fast, a tailwind
  adds 20% speed, a headwind takes 14%. Wick burns down at night and in rain,
  refills near lit beacons, and when it dies you slow until you relight it
  with E at a lit beacon.
- **3 weathers**: clear, rain (speed ×0.88, wick drains faster) and storm
  (×0.82, lightning and thunder), rotating at random.
- **4 commissions**: deliver a parcel, find a copper bell by the lake, carry
  herbs, rush fresh fish. "!" takes a job, "★" hands it in (F), worth
  300–400 points each.
- **Upgrades**: press U and spend 3 shards — a bigger wick (+40 cap), wind
  boots and harness (+12% speed), or a blessing charm (instant 60-second
  blessing and a full wick). Repeatable and stacking.
- **Hidden dragon egg**: a glowing egg appears at a random spot (marked "?" on
  the maps). It asks riddles from a bank of **10** (3 choices each): answer
  **2** correctly — the panel shows "Question 1/2" and your progress; one
  wrong answer and the dragon flies away for the rest of the run (restart
  to try again) — and a dragon dives
  from the sky, picks the courier up in its claws and sets them down at the
  next beacon.
- **Terrain speed**: the cart runs on roads, bridge decks and the courtyard
  ramp only — it slides along the verge with a bump and a warning instead of
  entering grass, forest or water, and click-to-ride pathfinds along roads
  (off-road clicks snap to the nearest road). On foot road ×1.15, grass
  ×1.0, forest ×0.78. The HUD shows the current factor.
- **Bilingual**: English is the entered version; `?lang=zh` switches the whole
  interface, riddles included, to Chinese.

## Controls

| Key | Action |
|---|---|
| WASD / arrows | Move (click sets a waypoint and auto-rides; wheel zooms) |
| Shift | Sprint on foot (stamina); in the cart, Shift + opposite direction reverses |
| H / ? Guide | Replay the beginner tutorial |
| Space | Jump — on foot only (no jumping in the cart or rowboat); clears low rocks, never water, houses, trees or beacons |
| E | Mount / dismount the cart, board / leave the rowboat, light a beacon in its gold ring, relight a dead wick |
| Click | Set a waypoint (cart snaps to roads) / mash DRIVE OFF! when a beast bites |
| F | Talk: pick up tools, take and hand in commissions, ask for a blessing |
| Q | Wave the torch to drive off the wolf (needs the torch, 5 s cooldown) |
| U | Upgrade panel (3 shards, pick one of three) |
| 1/2/3 (4) | Rock-paper-scissors / riddle answers / upgrade choice (4 draws the sword) |
| Y / N | Ride on through the night / camp until dawn |
| M | Full map (landmarks, route, gust zones, commissions, the egg) |
| R | Restart |

## Play locally

Needs Node.js 22.18 or later.

```bash
node serve.ts            # then open http://localhost:8080  (Chinese: ?lang=zh)
```

`game/index.html` uses ES modules, so serve it over HTTP rather than opening
it as a `file://` page. The game itself makes no network requests and loads
nothing from outside `game/`.

Hand-in check, exactly as the grader runs it:

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

| Path | What it is |
|---|---|
| `main.ts` | Hand-in entry (Node 22, standard library only): copies `game/` and `screenshots/` to the output directory and writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's copy, unchanged |
| `game/index.html` + `game/src/*.js` | The game: `main.js` state/events/simulation, `render.js` drawing/HUD/maps/dialogs, `world.js` world data, `i18n.js` English/Chinese strings and the 10 riddles, `lang.js` language choice, `audio.js` synthesised sound |
| `screenshots/1-cover.jpg` … `4-win.jpg` | 4 real renders, 1280×720 JPEG: dawn courtyard market under the corner sun with Tyndall rays, the full map with the smoothed river/pond/stream, rowing the goldfish pond by moonlight with the moon's glitter path, the cart on the road with wheels under the body |
| `LICENSE` | MIT |
| `serve.ts` / `shots.json` | Local server / screenshot poses (`?shot=cover/map/event/win`; `?debug=beast/robber/egg/storm/night/dragon` forces an event for testing and does not affect normal play) |

## Verification (headless Chromium, 2026-12-26)

- All 4 screenshots are real 1280×720 renders, inspected by eye; console
  errors **0**.
- Scripted play passed: start, WASD movement, mount and ride the cart, light
  the market beacon, map toggle, pick up the torch, robber
  rock-paper-scissors and its settlement, wolf warning → chase → pounce,
  torch drive-off, the night choice, riddle answers → dragon pickup and
  delivery, storm weather, upgrades, commission take/hand-in, elder blessing,
  wick relight.
- Terrain speed measured (cart, 0.5 s): road 143 px vs forest 57–61 px,
  matching ×1.0 / ×0.48.
- Playtest rounds fixed proportions, cart collision, bridge alignment (all
  three river crossings), steering and U-turns (about 0.9 s on the south
  bridge), click-waypoint stuck recovery (road-graph A* plus staged recovery,
  26 s hard cap; worst pocket target about 21 s), jumping, and 2.5D volume
  for the cart, robber, wolf and dragon. A scripted manual-keyboard run lit
  all six beacons and won with no stuck spots (longest standstill 0.2 s).
- `node main.ts` builds the dossier with no refusals; `game/` holds no
  network references and no external libraries.
- Not verified: a full human playthrough for balance (10 minutes is a
  deliberate allowance; the route rides in about 3–4 minutes, leaving room
  for events, commissions and getting lost), and the sound by ear (headless
  runs only prove the code paths fire without errors).

## Notes

- Every name, drawing, sound and riddle is original; nothing copies a
  commercial game.
- `?shot=` / `?debug=` exist only for screenshots and testing; normal play
  uses no parameters.
