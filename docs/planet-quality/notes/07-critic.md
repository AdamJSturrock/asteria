# 07. The case against the draft plan

I did not write the plan. I was asked to argue against it.
Labels: **[read]** code or licence file opened. **[ran]** my own CPU script on this Mac. **[calc]** arithmetic. **[est]** my judgement, not measured.
No GPU work. Note 01 did not exist when I finished, so the plan has **no measurement and no picture of today's Asteria**.
Branch facts are from `claude/rivers-and-sun` at `c27fdc2` and the uncommitted storms worktree, both read on 17 December 2026. No other note had read the rivers branch.

## 1. The five strongest objections

### 1. "One height function in two languages" cannot be built as written

The draft promises three things that exclude each other: Worldsmith's look, a 5 MB planet record, and a JavaScript twin that answers at once.

- Worldsmith's look is not in its worker. It is in `shaders-elevation.js`: 2,318 lines, of which about 1,580 are GLSL [read]. Counting octave arguments, an Earth-like texel can ask for 300 to 400 noise octaves before the early exits. `baseContinents` alone has 90 and `tectonics` 82 [ran].
- Note 02 priced the twin at **14** octaves. That costs 1.9 us a height here today (3.7 to 6 us in the note) [ran]. At the same price per octave, a Worldsmith twin costs about 40 to 55 us [calc].
- The kernel uses `exp`, `pow`, `sin` and `cos` freely. Note 02 bans them, because JavaScript and the GPU would disagree.
- The 5 MB record is a 256 grid, 39 km a cell. It holds nothing shorter than about 78 km. The detail bands start at 16 km. **Nothing supplies 78 to 16 km.** That gap is mountain ranges and coastline.
- The draft says trees and reef "call it at once, as they do now". Note 02, trap 14, says per-tree calls are too slow at 14 octaves. The draft dropped the fix.

**The rivers branch makes it worse, and the draft says only "merge it first".**
- It carves real ground in JavaScript: a 512 x 512 survey, 80 m cells, 41 km wide, built only below 14 km altitude. On test hills it moved the ground 97 m on average and 747 m at most [ran]. So the land changes shape as you arrive, which is the fault this plan exists to remove.
- GPU tiles know nothing of it. Porting `carve` and `measure` needs four 512² grids, a B-spline lookup, three noise octaves and two loops over up to 11 river links a texel.
- One survey asks for 262,144 base heights. Today that is under 0.1 s. At 14 octaves it is 0.5 to 1.5 s, at Worldsmith's price over 10 s, on the main thread, in slices of 3 to 9 ms. The drainage itself adds 1.2 s, with one step of 45 ms [ran].
- `AsteriaScatter.rebuild` makes about 3,000 height calls in one frame, every 12.6 m walked [calc]. At 14 octaves that is a 6 to 18 ms hitch.
- The plan then adds a second river system, the global graph. Nobody has said which river wins.

**Change demanded.** Rewrite section 2.3:
1. Bake the global height **once** on the GPU at 1024 a face and **read it back once** (25 MB, or 13 MB at 16 bits). Both languages then read the same numbers. No Worldsmith twin. This also fills the 78 to 16 km gap. Rivers still come from the CPU record, so they match on every machine.
2. Twin only a closed list of bands under 16 km, each with a JS/WGSL test. The list is in check 2.
3. Scatter, grass and shore depth read a small CPU cache of height tiles read back near the ship. Feet, gear and hull use the twin.
4. One river owner. InertialRef's `drainageRefinement.ts` (Apache-2.0, 1,210 lines, used by both its CPU field and its GPU kernel) already adds small creeks as a pure function of place [read]. Use it and retire the survey, or limit the survey to shading. Give this its own item, 2 to 3 h [est].

### 2. The plan does not make "all planets" better

The owner said: "all planets could look miles better." I ran the app's own `planetsFor` on 24,000 stars. The mix of star types is my assumption [ran].

| Type | Share of planets | Where the draft puts it |
|---|---|---|
| neptune + gas | 42% | Item 10, one line. The title says "gas giants and rings" and does not name neptune |
| ice, rock, desert, lava | 49% | Item 9, one line |
| cloud (Venus) | 5% | **In no item** |
| earth + ocean | **4%** | Item 4, 3 to 4 hours, first |

- Phase B's promise, "Orbit looks like a world", is true for 1 planet in 25.
- Item 4 replaces `planetTexture` "for generated worlds". Mars, Mercury, Venus and the four giants of Sol have their own branch in that function [read]. **They keep today's paint after all 33 hours.** Note 03 asks for NASA maps here. The draft lost that.
- Earth has real elevation, a Himalaya patch at 1,200 samples a degree, night lights and its own cloud map. No item says how any of this enters the tiles.
- Item 4 says `planetsFor` is "not touched". The rivers branch, which the plan merges first, already rewrites it. Surface types stay, but gravity moves more than 5% on 47% of planets and air strength changes on 7% [ran]. It also adds `air`, `sky.rim`, `foliage` and `makeup`, which the colour table and air model must use.

**Change demanded.** Do gas and neptune straight after the light fix: largest share, no ground, no tile work. Add an item for the cloud type, one for Sol and one for Earth in the tile path. Take the golden test after the merge. Tell the owner plainly that every generated coastline changes once.

### 3. The worst complaint is served last, and there is no cheap exit

The owner's harshest words are about the ground: "really basic graphics and also shit!" Ground materials are item 8, in phase D. That is 15 to 20 hours in, one after another, by the draft's own numbers.

- Note 05 says materials and shadow cascades do **not** wait for tiles ("Uses today's elevation"). The order is a choice, not a need.
- Until item 6 lands, orbit gets mountains that the ground does not have. Better orbit makes the swap more obvious, not less.
- Item 6 is the riskiest item, rewrites the two most-used modules, and comes before anything proves it is needed.
- The stated reason for it is wrong. "Two functions never agree" is not the fault: globe and ground are already painted from one noise field. The fault is that the ground reads it at 256 x 128, then adds noise the globe never shows. Mesh density is not the fault either. Today's grid draws 7 to 15 px a quad and the new one 9.8 px at most [calc].

**Change demanded.** Order by complaint, then gate item 6:
1. Merge both branches. Measure and photograph (note 01).
2. Light, air gap, cascades, ground layers: 4 to 5.5 h. The ground stops looking cheap on day one.
3. Gas and neptune, then the global bake for all rocky types, read back for the ground too.
4. One weather.
5. **Stop. Show the owner.** Build tiles only if the 88 to 17 km hand-over still looks wrong on the new data, and only if the prototype meets a written budget.

### 4. The frame budget leaves things out, and it prices clouds the plan does not build

- Every row is an estimate. No row is measured. "Estimate from web-planet's M4 figures" overstates it: its README has whole-frame times only, at 1080p.
- **Left out:** water, the galaxy and orbital passes with their own 4x antialiasing and bloom (drawn every surface frame by `world.background()`), ship, cockpit, per-pixel river search, rain and storm curtain, reef, outpost, creatures.
- The cloud row (2.5 to 4 ms) is note 04's later design: small trace, history, Beer shadow maps. Item 3 builds the first slice: 960 x 600, no history, "about 3 to 5 ms". The cheaper design, cloud shadow and shafts (2 to 3 h) are in **no** item.
- web-planet measures 14.2 ms. At 1200 lines that is 15.8 ms. The draft's matching rows add up to 8.1 to 13.3 ms, and they **add** 12 to 20 texture reads a pixel and 4x antialiasing. The saving is hoped for, not shown.
- Note 05 drops resolution at 14.5 ms, not 16.7. That is the real line.

| | Draft | With the missing parts [est] |
|---|---|---|
| Sum | 11.6 to 21 ms | 11.6 to 21.3, plus 4 to 8 = **about 16 to 29 ms** |

60 fps at full 1920 x 1200 on a base M4 with everything on is **not believable**. At about 1536 x 960 (36% fewer pixels) it is plausible, still unproven.

**Change demanded.** Measure today's frame first, pass by pass. Use a 14.5 ms line. Add the missing rows. Say the default is about 1536 x 960 on a base M4. Price what is built, or add note 04's slice 3.

### 5. Tiles will look soft, and softest from orbit

Note 02 assumed a 65 degree lens. **Orbit uses 41 degrees** (`surveyFov`, html 2198; 65 is for flight only) [read]. Each texel then covers 1.7 times more screen.

| View | Today's map, at the centre | 128 tiles, K = 3, average (worst) |
|---|---|---|
| Default planet view, 6.8 radii, 41 deg | 1.1 px | **1.6 (1.7), softer than today** |
| Zoomed in, 2.6 radii, 41 deg | 4.1 px | 2.7 (3.1) |
| 1,000 km, 65 deg | 25 px | 1.8 (2.4) |
| Flight at 300 m, 65 deg | - | 1.6 (2.4) |

Figures are screen pixels per texel, so lower is sharper [ran]. The limit at 41 degrees is 4.2 px. Earth would fall from its 4096 map to a level 1 tile with texels four times wider in the default view.
- Near the ground there is a second hole. Maps stop at level 16 (1.19 m a texel) and ground layers stop at 150 m. From 150 to 460 m each texel covers **7.5 down to 2.5 px**. On flat ground that is a thin strip. Looking down from a ship at 200 to 400 m, or at a hillside, it fills the view.
- web-planet stays sharp because its pixel shader adds the missing octaves. The plan copies the tiles and drops that.

**Change demanded.** Split by pixels, not by tile edges, using the real lens. In orbit, 1 texel a pixel needs at most 671 map slots, so it fits the planned 768. Add per-pixel normal octaves below the texel. Carry ground layers to about 460 m or bake maps to level 18. Do not raise the tile size: 256 costs 536 MiB. Do not raise K everywhere: 1.5 px on foot needs about 1,290 slots, 239 MiB.

## 2. The nine checks

### Check 1. The cheap path

| Step | Hours | Needs tiles? |
|---|---|---|
| Light, HDR, antialiasing, airless fill | 1 to 1.5 | No (note 05, A) |
| Air gap, slower deck | 0.3 | No |
| Ground layers in today's material | 2 to 3 | No (note 05, B) |
| Two shadow cascades | 0.5 to 0.75 | No (note 05, D) |
| One weather, first slice | 4 | "No terrain work" (note 04) |
| Global bake for all nine types | 6 to 8.5 | No |
| Read the 1024 bake back into `AsteriaGeography`; start the JS relief at 16 km | 0.75 to 1.25 [est] | No |
| Exposure and grade | 1 | No |
| **Total** | **about 16 to 20** | against 26 to 37 |

- It fixes flat light, mush underfoot, marble planets, double clouds, the 4% rim, and ground that does not know its own map. I judge that at 80% of the look.
- Only the read-back adapter is thrown away if tiles follow.
- What it cannot do: the globe and grid still cross-fade from 88 to 17 km. That lasts 3.7 s of the scripted descent [ran], but a pilot can hover in it. "Seamless" is then not fully met. That is the honest case for tiles, and it should be decided by looking.

### Check 2. The twin, counted

Bands finer than 16 km that note 03's nine recipes need on both sides: cell craters, scarps, mesas with strata, dunes, river cut and fill with meander warp, lakes, gully filter, glaciers and fjords, atolls, ice ridges, crack nets, rafts and polygon ground, convection cells, lava lobes, crust plates, pancake domes. **About 16.** Then landing stamps and the branch's `carve`.
- The Worldsmith functions behind them are about 600 lines of GLSL [read]. Each needs WGSL, JavaScript and an agreement test. At about 10 minutes each that is 2.5 to 3 h [est]. Note 02 allows 40 to 60 minutes, for plain fBm.
- The gully filter visits 27 cells an octave with `exp`, `cos` and `sin`. It is the dearest band and the least portable.
- The prototype's twin has two bands, noise and craters [read]. If it passes, that does not prove item 6.
- Read-back alone is not better: it is late after a jump. Read-back for crowds, twin for contact is right.

### Check 3. Memory

The High column does add up to 525 MB. It leaves out: the orbital and sky passes with their own 4x targets (about 170 MB nominal, there today) [calc], note 03's global maps (110 to 140 MB, where the draft's row has room for about 13), and grass and scatter buffers (about 50 MB [est]). **Expect about 850 MB.** The text promises three tiers and the table shows two.

### Check 4. Sharpness

See objection 5. At 65 degrees and 1,200 px: 2.45 px at the near edge, about 1.5 on average. Note 02's "push one mip softer" as the morph ends puts it back near 2.4 px at the far edge too. Against a 1024-px face, level 3 tiles match it below 7,500 km and are 2 to 4 times coarser above.

### Check 5. Ranking, conflicts, tests

- **Too high:** item 5. Nobody complained about tree positions, and it does not fix them. Cells are fixed to the level 9 square you *entered* (19.5 km wide). Enter next door, fly over, and the trees differ. The rivers branch already has the right lattice, fixed to cube faces (`anchorAt`).
- **Too low:** 8 (ground), 11 (shadows reach 112 m today), 10 (42% of planets).
- **Partly done already:** "denser stones" in 12. The branch's `AsteriaScatter` puts stones on every landable world.
- **No ocean item at all.** Most of an Earth descent is over water. Sun glint is one formula in orbit and another below.
- **Rivers branch:** 80 lines of `AsteriaFlight`, 94 of `AsteriaTerrain`, 110 of the page. It sets night fill to 0.52, up from 0.12, on airless worlds too, against item 1. It tints the sun by its own formula, against item 7. The branch was rewritten while I read it.
- **Storms branch:** 211 changed lines in `AsteriaSky`, 67 in `AsteriaFlight.draw`, **not committed**. Items 1 and 3 cannot start before it lands. No date is given.
- **Creatures** call height many times a step. They need the CPU tile cache.
- **Tests:** `asteria-terrain.js` reads the CPU meshes (seams, retiring levels, ray hits). Item 6 removes those meshes, so about half of its 259 lines go, and the new ones need a GPU. `asteria-rivers.js` (166 lines) tests the survey. The flight test needs `contact.terrain === 'geographic'`. The plan has no test item.

### Check 6. Time

| Item | Draft | Size of the source | Verdict |
|---|---|---|---|
| 4 Worlds | 3 to 4 h | Worldsmith's rocky path 5,194 lines, 280 KB, plus InertialRef's river graph, 2,879 lines | 5 to 7 h |
| 6 Tiles | 5 to 6.5 h | web-planet in full is 2,532 lines, but without rivers, Earth, 16 bands or tests | 8 to 11 h |
| 9 Four worlds | 2 to 3 h | About 11 bands in two languages, plus tuning | 4 to 5 h |
| 10 Gas | 1 to 1.5 h | 2,420 lines (bake and renderer) | 1.5 to 2.5 h |
| 3, 7, 8, 11 | | spherecraft's ground and light parts are 2,121 lines | Credible |

- **The total is wrong.** The draft's own phases add up to 26.5 to 37 h, not 24 to 33.
- **"10 to 14 with three agents" is impossible.** A, then B, then C is 12 to 16 h in line, before D and E.
- The notes' own totals add up to 31 to 43 h, with some overlap. With Sol, Earth, the cloud type, rivers and tests, plan on **35 to 45 h**, or 18 to 24 with three agents [est].
- Writing code is not the limit. Those 280 KB are about a quarter of an hour of output. Looking is the limit. The audit asked for the GPU at 14:50 and was still waiting at 15:25, with 12 jobs in the queue. Every "Proof" line is one more trip. State the number of trips.

### Check 7. Facts

| Claim | Result |
|---|---|
| Ship crosses the deck in 0.94 s | **True** [ran], scripted descent only |
| Air fades to about 4% at 150 km | **True** for the rim. The disc keeps its own haze |
| Nearest cloud sample 955 m away | **True**, looking level |
| Sun to sky 1.07 to 1 | **True** at 45 degrees |
| Depth step 92 m at 10 km | **True** on foot |
| Hidden 82 m noise | **True** (81.9) |
| Cloud port takes 11.6 ms | **True** (11.61, their figure) |
| CDLOD is MIT | **True** (shader and source headers say zlib) |
| "130 km texel" | **False.** The map is 256 x 128, so 156 km at Earth size |
| `planetsFor` unchanged | **False** once the rivers branch merges |
| "24 to 33 hours", "10 to 14 with three agents" | **False**, see check 6 |
| "1.4 million triangles at most" | **False.** That is one camera. With shadow casters, note 02 has 1,689 tiles, 3.9 M, and each cascade draws again |
| Trees "call it at once, as they do now" | **False** by note 02 |
| Item 5 fixes tree positions | **False** beyond one 19.5 km square |
| Note 03: InertialRef "has no tributaries" | **False.** The code has them; only its ADR 0043 is out of date |
| "its own review calls its worlds 'featureless balls'" | **Half true.** It is said of five gas-lit worlds in one round |
| Record "in about a second" | **Unproven.** Timed on note 03's stand-in, not Worldsmith. The GPU bake is untimed: 3 s is a target for an M4 **Max**, and note 03 expects ours to be several times slower |
| "It is proven" (web-planet) | **Unproven** for us. It stops 30 m up and calls its ground "smooth sculpted clay" |
| "Same record hash on every run" | **Unproven** across browsers. Note 03 says so |

### Check 8. Licences

I opened all eight. MIT: web-planet, Worldsmith, spherecraft, webgpu-skyscape, webgpu-sky-atmosphere (also keep the Epic Games notice), CDLOD, TileableVolumeNoise. Apache-2.0 with NOTICE: InertialRef. Problems inside them:
1. **TileableVolumeNoise, named in item 3, is not clean.** Line 8 of its .cpp: "Worley noise based on https://www.shadertoy.com/view/Xl2XRR". Note 06 bars Shadertoy code with no stated licence. Write our own. The prototype already has one.
2. **webgpu-skyscape:** `effects/drops.ts` follows the Shadertoy "Heartfelt". `structureNormal.wgsl` cites another Shadertoy. Take neither. Phase, octaves and shadow march are takram's MIT code, but the shadow march calls `structureNormal`, so replace that call.
3. **spherecraft:** `advancedTerrainCompute.wgsl.js` holds "the RuneVision filter", whose source is MPL-2.0 by note 03. Take only the ground generator, ground surface and light map. I found no such marks there.
4. **Worldsmith:** keep the notices in `CREDITS.md` (Quilez, MIT). `real-data.js` is only read by `realism.js`, so skip both.
5. **Our own palettes:** note 03 measured Mars and the Moon from CC BY-SA photos. The plan skips Worldsmith's CC BY numbers and then uses these. Measure again from NASA images.
6. The plan's licence section is still TODO. It must exist before the first copied line.

### Check 9. Missing altogether

- **Moons.** Plain noise on a 96 x 64 sphere, in view on most approaches. No item.
- **Sol and Earth.** See objection 2. They are what most visitors see first.
- **Ocean** from orbit to waterline: glint, wet shore, refraction. Note 05 lists them. The draft dropped them.
- **Night side.** Aurora, lava glow, ring light and moonlight are in note 03 only.
- **Phones and weak GPUs.** The app has touch controls and a small-screen path today. The smallest budget shown is 290 MB, and there is no Low tier.
- **Loading.** Shader compile stalls (about 450 ms for clouds in note 04), and what is on screen while the bake runs. Today a planet appears at once.
- **Saved links.** `lat` and `lon` links survive, but coasts move, so a saved beach may open over sea.
- **Crossing the surface.** Note 02, trap 15: the flat frame distorts after 1,000 km. Persistence stops there.

## 3. What is right and should stay

1. Light first (item 1), and the two-line air fix. Both are proven by calculation.
2. One weather map, and no cloud painted into colour. The best change for the entry.
3. Plates, climate and rain from a worker, not more noise. The 39 km record is already four times finer than today's 156 km map.
4. One climate-to-colour table, with far colour equal to the mean of near ground.
5. Positions: exact centre from the CPU, small offsets in the shader, integer hashes, no double-single maths.
6. Reversed depth and opaque terrain.
7. Not adopting InertialRef or takram's clouds whole, and no triangle bisection or learned terrain.
8. The `terrain` and `geography` adapter, if tiles go ahead.
9. The resolution governor in phase one.

