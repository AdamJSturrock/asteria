# 08. The owner's ground-to-orbit planet demo

Source: [AdamJSturrock/ProcThreeTree](https://github.com/AdamJSturrock/ProcThreeTree/tree/showcase/benchmarks-and-demo), branch `showcase/benchmarks-and-demo` at a2e3033, folder `examples/million-tree-forest/`. Read in a fresh clone on 17 December 2026.
Labels: **[read]** in the code. **[ran]** I ran it here. I did not install its packages or run its unit tests.

## 1. What it is

A forest demo that grew a planet. At the north pole sits a finished valley: an eroded 512 x 512 map covering 7.7 km, a million trees, a gorge, a lake and a coast. Around it, a true-size Earth of 6,371 km is drawn from one noise recipe. One cloud field, one sky and one camera run from walking height to 11,500 km.
It uses `WebGPURenderer` and TSL on three.js 0.187. No planet imagery or data files are needed. The planet work is five commits, v25 to v29, 14 and 15 December 2026.

**Licence:** MIT. The repository is a fork of [SamG-Coder/ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree), and its licence reads "Copyright (c) 2026 SamG-Coder and contributors". The five planet commits are the owner's. Anything we take keeps that notice. I searched the demo's files for Shadertoy, GPL and similar marks and found none. Its cloud noise is marked "ported from clouds-lab"; that project is not in the repository, so the owner should confirm it is theirs.

## 2. The commit notes, checked

| Claim | Verdict | Evidence |
|---|---|---|
| "Unified 6-face CDLOD 6,371 km planet" | **True** | `planetQuadtree.js`: six cube faces, levels 0 to 16, radius a constant [read] |
| One planet from ground to orbit | **Partly** | Two heights, blended. The valley map rules inside 2.5 km of the pole and is gone by 3.8 km (`HERO_INNER_RADIUS`, `HERO_OUTER_RADIUS`). Beyond that, the finest height detail is about 6 km wide (`localFbm`, `n * 520`, two octaves) [read] |
| "Crack-free terrain" | **Partly** | Cracks are hidden by skirts of at least 28 m. Tiles split at 1.55 widths, too close for neighbours to line up by morphing alone. Tests prove the cube corners and grid winding, not that no gap shows [read] |
| "One volumetric cloud shell at every altitude" | **True, with extras** | One density function for cover, clouds and cloud shadow (`evalUnifiedGlobalWeatherTSL`, `sampleGlobalCloudTSL`). 12 steps. Fine layers fade with distance and keep their average. Light colours and density also shift with camera height, and a separate cirrus layer shows below 8.2 km [read] |
| "Seam-free global weather" | **True in method** | Built from 3D noise on the sphere, so it has no seam. A fair-weather patch is written in above the valley (`heroCell`) [read] |
| "Drift-free ground-to-orbit camera" | **True in method** | Camera kept in doubles as direction plus height. Tests require under 1 m of drift over 25 wheel steps [read; tests not run] |
| "About 60 fps on Apple GPUs" | **Partly** | On this M4 Air, busy with other jobs, the demo's own counter read 60 fps in 21 of 22 views at 1440 x 900 in a first run, and 30 above the forest canopy. At Asteria's 1920 x 1200 it read 60 in 14 of 16 views, and 30 in the home valley at 300 m and on the ground [ran]. A second run on 18 December read lower: 60 in 16 of 21 views at 1440 x 900, and 60 in 9 of 16 at 1920 x 1200, and 20 at worst: above the canopy, on the valley floor, and 100 km over the forest land. Graphics were slower on the Mac that night: our prototype's control build also slowed [ran]. The counter read only 60, 30 or 20. Their script measures 1280 x 720 [read] |
| "Earth-scale mountains" | **True in height, not in detail** | Up to 6.8 km high, but smooth: see the 6 km limit above [read] |
| "Planet-wide 3D forests and boulders" | **Partly** | Trees to 26 km and boulders to 340 m, anywhere on land. But placement is seeded from where the camera was when the area was set up, and again every 120 km (`computeAnchorFrameJS`, `REANCHOR_DIST_M`). A second visit gives a different forest [read] |
| "3D Gerstner ocean", "underwater dive" | **True** | `oceanAndUnderwater.js` [read]. Asteria already has both |

Also worth knowing: the finest ground mesh is 8 m. Height is worked out again for every vertex in every frame. There is a JavaScript height function for contact. The seed moves the continents, but there is one Earth-like recipe, with four looks.

## 3. Strong and weak parts

**Strong:** the vertex maths (the same exact method our prototype uses), the weather structure, eight-corner tree outlines, the distant-forest idea, and a valley that feels lived in.
**Weak for Asteria:** smooth land with no relief outside the valley, one kind of world, one size, and forests that do not stay put.

## 4. Should Asteria adopt it?

**No, not the planet.** Keep our prototype's terrain. Take one small module and a handful of ideas.
The reason is short: the demo is one finished valley on an otherwise smooth globe, and Asteria needs detail everywhere on thousands of worlds.

I read the code of the demo (a2e3033), our prototype (65ff225) and the rivers branch (c27fdc2). I ran none of them for this section. **[sum]** marks my own arithmetic, **[est]** a guess at cost or time.

### 4.1 The two planets side by side

| Question | Owner's demo | Our prototype | Better |
|---|---|---|---|
| **One height function at all scales** | Two, blended. Inside 2.5 km of the north pole, a 512 x 512 map at 15 m a texel (`worldGen.js`). Beyond 3.8 km, noise whose finest band is **6 km wide** (`localFbm`, `n * 520`, two octaves) | One: global map plus up to 24 bands, down to about 0.5 m | Ours |
| **Precision at 1 m** | Vertex positions are excellent: the same no-big-subtraction formula we use. But noise reads a plain 32-bit direction, which slips 0.2 of a cell at 2 m wavelength [sum]. It works today only because no fine band exists | Exact cell and fraction per tile from the CPU | Ours |
| **Finest mesh** | 8.1 m (level 16, 24 cells) [sum] | About 0.8 m (level 19, 32 cells) | Ours |
| **Where heights come from** | Worked out in the vertex shader, every frame, then again for the occlusion pass and for each tree corner | Baked once per tile in compute, 0.03 to 0.46 ms | Ours |
| **Cracks inside a face** | Morph uses a nominal tile size, splitting uses the true one. They agree only near a face centre, so over about 97% of each face a fine tile is still part-morphed where it meets a coarse one [sum]. Skirts of 28 m or more hide it. The home valley sits at a face centre | Morph and split use the same size. Skirts as backup | Ours |
| **Cube edges** | Height is a pure function of direction, so both sides agree | **Our weak spot:** map borders differ by up to 55 m until texels are shared | Demo |
| **Contact height** | JavaScript twin, instant | JavaScript twin, instant, checked to 4 mm on the GPU | Even |
| **Many worlds from a seed** | One Earth-like recipe. Seed moves the continents. Four looks, one of them alien. Radius 6,371 km is a constant in three files and used in four more | Six test worlds, five kinds, any radius | Ours |
| **Rivers** | Only in the home map | None yet | Neither |
| **Fits our three.js** | Yes. Plain TSL; `contextNode`, `maskNode` and `setInterpolation` all exist in our build. `trackTimestamp` is gone | Written for it | Ours |
| **Fits two scenes and the adapter** | One scene, with the planet's centre fixed under the origin | Already camera-relative | Ours |
| **Depth** | Normal depth, near 0.35 m, far up to 50,000 km | Reversed | Ours |
| **GPU cost** | Its own GPU timer adds up overlapping passes (it read 55 ms while running at 60 fps), so I do not compare it. At least 21 noise reads a vertex, 184,576 terrain vertices a frame at most, and the same per **pixel** above 45 km [sum] | 4.8 ms for ground at 1920 x 1200 with every tile loaded and the coarse mesh, on a busy Mac (12.2 with the fine mesh) | Ours, and adding fine bands costs ours nothing per frame |
| **Size and tangle** | 10,900 lines in eleven modules. Most share a bag of uniforms called `u`, and `main.js` (another 4,575 lines) does the wiring | 1,780 lines, one file | Ours |

To give the demo our detail we would have to add 12 or more bands, exact noise cells, a tile cache, reversed depth and variable radius. That is our prototype again.
What the demo has that we lack is everything **on** the planet: trees to 26 km, boulders, weather, a lived-in valley.

### 4.2 Module by module

| Module | Verdict | Replaces in Asteria | Work | What breaks, or why not |
|---|---|---|---|---|
| `planetQuadtree.js` | **One idea** | Nothing | 10 to 15 min | Its culling shape: a thin vertical capsule per tile. Our prototype pads **every** tile by 9.5 km (`visible()`), so small tiles behind you are never dropped. We measured it since: that was a small part of why all 768 slots filled. The main causes were the plain cube mapping and the cache. All three are fixed |
| `planetSurface.js` | No | – | – | Needs the home map, 15 shared uniforms and the Earth recipe |
| `planetAtmosphere.js`, air | No | – | – | Hand-picked sky colours and an added glow for the rim. Item 9's measured air tables replace exactly this kind of code |
| `planetAtmosphere.js`, clouds | **Ideas** | Nothing | 20 to 30 min, inside item 10 | One field from ground to orbit, as we planned. Take its belts (wet equator, dry subtropics, storm tracks), and its 94 km and 13 km layers that fade with distance while keeping the average. Not the code: one fixed deck at 1,450 to 3,450 m, 8 to 12 steps, up to 10 texture reads a sample, drawn at full size |
| `globalForestSystem.js`, trees | **Ideas** | Nothing | 45 to 60 min, inside item 17 | Asteria's trees stop at 660 m. Its far layer (one clump per 280 m, from 1.8 to 26 km) fills that gap. **Do not copy the placement:** its grid starts where the camera first arrives and that spot seeds every tree, so a second visit gives a different forest. It also resets every 120 km |
| `globalForestSystem.js`, boulders | No | – | – | The rivers branch already places modelled stones, denser by rivers and on bare slopes |
| `impostorSilhouettes.js` | **Adopt** | The flat crossed cards in `AsteriaCanopy.js` | 20 to 30 min, plus 45 to 60 min to bake tree pictures | Self-contained, 449 lines, imports only three.js. Cuts each distant tree to an 8-corner outline, so far fewer see-through pixels. Useless until distant trees become camera-facing pictures. The baker needs an offscreen WebGL renderer, so run it in `bake-plants.js`, not in the page |
| `terrainHorizon.js` | **Later** | Nothing | 30 min | A 64 KB table that skips trees hidden behind hills within 5.2 km. Only helps once trees are placed in compute. Needs heights by `(x, z)`, which item 16's light maps supply |
| `planetCamera.js` | **Two functions** | Nothing | 20 to 30 min | Asteria's camera belongs to a ship, so the controller does not fit. Take `parallelTransportHeading` (keeps your heading when the ground frame changes) and the shape of `startLandingFlight` (double-click a spot and fly there) |
| `oceanAndUnderwater.js` | No | – | – | We have its main effects: wave physics, Snell's window, light shafts, caustics, plankton. One trick is worth 10 min in item 13: wave lengths that divide 1,024 m exactly, so waves stay steady anywhere on the globe |

**Licence:** MIT. `impostorSilhouettes.js` needs the notice "SamG-Coder and contributors" in `notices/`.

**Adopting it whole** would take 10 to 15 hours [est] and would lose the other surface types, planet sizes, Earth's real elevation, the rivers branch and the ship's frame.

### 4.3 Rivers

**What c27fdc2 does now.** It surveys a 41 km square, 512 x 512 cells of 80 m. Water erodes it, slopes slide, channels are cut, banks are raised.
It shapes whole hillsides, not just channels. The same spot drains the same way whatever your heading, and a test proves it.

**What it cannot do yet:**

1. **Neighbouring surveys disagree.** Centres are 20 km apart, so squares overlap by 21 km. Each one seeds its hills from its own centre (`planet.seed ^ key`). At 500 m altitude those hills are 80 to 330 m tall [sum], so the two versions are different country. **Measured since** with `tools/river-survey-seam.mjs`: 42 to 106 m apart typically, 860 m at worst. Flying 13 km from a centre swaps one for the other.
2. **Between 10 and 13 km from a centre, the ground depends on where you came from.** The old survey is kept until 13 km; a fresh arrival takes the nearest. The test only covers arrivals at one centre.
3. **No large rivers.** Every square drains off its own rim, so no river can have more than 1,700 km² behind it. The widest possible is about 160 m [sum].

**How each option would take the survey**

| | Demo's terrain | Our tiles |
|---|---|---|
| Where the cut happens | In the vertex shader, every frame, for terrain, occlusion and every tree corner | Once per tile, in compute |
| Can the mesh show a channel? | No. Vertices are 8 m apart and most streams are 5 to 20 m wide | Yes, at 0.6 to 0.8 m |
| Contact | `carve()` in JavaScript, unchanged | `carve()` in JavaScript, unchanged |
| New code | Carve in every height call | About 110 lines of `carve`, `measure` and `sampleGrid` ported to WGSL. The river links are already in GPU buffers (2.8 MB); the worn ground adds about 4 MB a survey |

**Is "one river owner" still right? Yes, and more clearly than before.** The overlap fault and the missing big rivers both come from having no shared owner.

**But the second half of the decision should change.** The plan retires the survey and ports InertialRef's refinement. I would now **keep the survey** and drop that port:

- InertialRef's refinement adds creeks down to cells of 2.5 km and stops. It does not shape hillsides. Our survey works at 80 m, and those hills are what makes free flight look good.
- It is 1,210 lines of TypeScript plus a shader walk. The survey is written, tested and ours.
- We still take InertialRef's **planet graph** (item 11). It supplies the trunks.

So: **the graph owns the trunks, and the survey owns everything between them.** Each survey gets its incoming rivers, outlets and bed heights from the graph, and may not invent a trunk.

**The risk.** Even with shared trunks and shared hills, two surveys may not meet exactly at a border. Test that before building on it. If borders differ by more than about 2 m, blend over 2 km where no river crosses. If that fails, go back to InertialRef's method.

**Distance.** Surveys cannot cover the whole view. Within about 40 km needs roughly 7 to 9 of them if centres move out to 30 km. At the quoted 0.6 s each, that is 5 s of CPU, so use workers [est]. Beyond that, tiles show graph rivers only, and the finer valleys ease in when ready.

### 4.4 What should change in the plan

| Where | Change | Time |
|---|---|---|
| Section 2.3, point 5 | Replace the last two sentences: "The graph owns the trunk rivers. The survey stays, fed by the graph, and owns the valleys between them. Tiles bake its result." | – |
| **New item 4a**, before item 4 | Make the survey belong to the place. Take its hills from planet-fixed noise, give every place one owner survey, run it in a worker, test two neighbours against each other. Helps today's terrain too, and item 4 reads the same heights | **+0.75 to 1 h** |
| Item 11 | Export trunks with bed height, flow and width. Feed them to the survey | Already counted |
| Item 15 | Replace "InertialRef's rules" for rivers with "the survey, baked into tiles" | No change: 1.25 to 1.75 h for the port replaces 2 to 3 h for the refinement [est]. I would not bank the saving |
| Item 15, traps | Add: cull with each tile's own lowest and highest point, not a 9.5 km pad. Do it before adding cache slots | 10 to 15 min, inside |
| Item 17 | Add the far tree layer with planet-fixed cells, and distant trees as camera-facing pictures with 8-corner outlines | **+1 to 1.5 h** |
| Item 20 | Add double-click to land anywhere | **+0.3 to 0.5 h** |
| Items 9, 10, 13 | No new hours. Read the demo's belts, layers and wave trick first | – |
| Section 2.6 | Add a row: "Adopt the owner's forest planet whole: lovely valley, but the land beyond it has no detail finer than 6 km, and one kind of world" | – |
| Section 7 | Add ProcThreeTree's `impostorSilhouettes.js` (MIT) to "Directly" | – |
| Section 8 | Risk "Rivers change shape as you arrive": the cause is overlapping surveys. Point it to item 4a | – |

**Order:** 4a goes straight after the rivers branch merges, then item 4. Nothing else moves.
**Total:** from 38 to 55 hours to about **40 to 58**.

### 4.5 What I could not settle by reading

1. Whether neighbouring surveys agree once they share trunks and hills. Item 4a's first test.
2. The demo's real frame cost on an M4. Frame rates have been read since (section 2). They do not affect the verdict: its gaps are missing detail and missing worlds, not speed.
3. How many tiles the tighter culling saves. My earlier count for a similar split was 624 in view against 2,145 all round (note 02).

## 5. Seen running

![Your demo at its home valley and on forest land elsewhere, with our prototype below, from the whole planet to the ground](../captures/demo-grid.jpg)

Headless Chrome on this M4 at 1440 x 900, 18 December, with the Mac busy, using the demo's own camera controls [ran].

**What looks good.** The whole planet has real weather: cloud bands, swirls and a soft blue rim. Low orbit over the valley shows streaks of cloud over blue sea. The home valley is lovely from 300 m and on foot: snow peaks, a river gorge, dense mixed forest and a flower meadow. The demo's own named views of the meadow, the canopy and the coast look just as finished.

**From 3 to 10 km the valley stands like an island.** At 10 km it is a white patch in smooth blue-green land with nothing else on it. At 3 km its snowy ridge rises out of flat haze, with forest only close below. At 30 km there is nothing but smooth colour. This is the 6 km limit from section 2, seen from the air.

**Forest land elsewhere.** This is land the demo's own forest rule calls wooded: about 5° south of the equator, 290 m up, with ground about 1 km higher within 14 km. The demo's clock was set to 17:00 so the sun is up there. From space and low orbit the land shows only as small grey-green patches among cloud and blue sea. From 100 km down to 3 km, the demo's low cloud deck (1,450 to 3,450 m up) covers much of the view, and its shadow lies on the grey-green land beside it. It is cloud, not snow: the demo's snow line here is about 3,200 m and this land tops out near 1,260 m. Where the ground shows, it has no ridges, gullies or rivers. At 3 km the green ground is blank except for a few small tree clumps close below. At 300 m, separate trees stand evenly spaced on olive-brown ground, dark spruces among lighter broadleaf trees, with bare ground between them. Flat, paler clumps fill the middle distance, and the land rises gently to one smooth hill, its top lost in low cloud, with no smaller relief. On foot it looks good: olive grass with brown patches, low grey boulders all round, and spruces, orange-trunked pines and broadleaf trees with open floor between. The nearest tree's leaves break up into coarse blotches. Beside the home valley it is plain: no flowers, water or rock faces, trees much further apart, and a greyer sky.

The bottom row is our prototype at the same heights: bare, but with relief at every height.

**The verdict in section 4 stands.** The pictures show one finished valley on an otherwise smooth globe. One correction: trees and boulders do reach land far from the valley, so section 3 now calls that land smooth rather than empty.
