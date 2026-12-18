# Asteria: one planet from space to footprint

Written 17 December 2026 against commit 1232eb9. Times are AI working time and leave out waiting for the shared GPU slot.

Research notes: [audit of today's build](planet-quality/notes/01-audit.md) · [level of detail](planet-quality/notes/02-lod-persistence.md) · [world generation](planet-quality/notes/03-world-generation.md) · [air and clouds](planet-quality/notes/04-atmosphere-clouds.md) · [ground](planet-quality/notes/05-ground-quality.md) · [prior art and licences](planet-quality/notes/06-prior-art.md) · [the case against this plan](planet-quality/notes/07-critic.md) · [your own planet demo](planet-quality/notes/08-owner-planet-demo.md)

## 1. The answer in plain words

Asteria has two of everything. Two planets: a painted globe, then a separate patch of ground that fades in between 88 and 17 km. Two sets of clouds: some painted on the globe, then an unrelated slab you fly through. Two skies. Two lighting scales. Most of the ugly moments on the way down are one of those pairs swapping.

You asked if this is level of detail. It is, with one rule added: **every level must be a closer look at the same planet, never a different picture.** So the plan is to build one of each.

| One… | What it is | Replaces |
|---|---|---|
| **Planet record** | Plates, climate, rain and rivers, worked out once from the seed | Noise painted straight into a picture |
| **Height** | Any point on the planet has one height. The picture, the landing gear, the trees and your feet all use it | A blurred map, plus up to 82 m of bumps that orbit never shows |
| **Terrain** | Tiles that split into finer tiles as you approach, drawn the same way from deep space to your boots | The globe and the nested ground grids |
| **Air** | One model for the blue rim, the haze and the sky | Three unrelated formulas |
| **Weather** | One cloud map per planet. The cyclone you see from orbit is the one you fly into | Painted clouds and the slab |
| **Colour** | One climate-to-colour table. The far colour is the average of the near ground | A tint read from a map with 156 km texels |

Consistency alone will not make it beautiful. Others have built the consistent version and it looks plain. So half of this plan is look: real light, real ground materials, worlds with geology, and weather with shape. That half does not wait for the new terrain, and it comes first.

I built a small working version to check this before recommending it: [examples/webgpu_planet_tiles.html](../examples/webgpu_planet_tiles.html). One terrain, one air, one cloud field, on our own three.js, on this Mac. It took under an hour of working time. Same altitudes, today against the prototype:

![Today's build and the prototype at eight altitudes](planet-quality/captures/before-after.jpg)

Two things to take from that picture. From 100 km down to 3 km the one-planet version is clearly better, with no swap anywhere. But from deep space today's glow still looks richer, and on the ground today at least has trees. The structure fixes consistency. The look is separate work.

**The best news is the cost.** Asteria redraws the whole galaxy behind the planet every frame. That takes 11 to 14 ms of today's 16 to 19 ms at full quality, even at noon on the ground when you cannot see it. Draw it once, keep the picture, and there is room for nearly everything below.

## 2. The architecture

### 2.1 How it fits together

```
seed ─► planetsFor ─► worker: plates, climate, erosion, river graph        (deterministic, cached)
                         │
                         ▼
                 GPU bakes the global height map once, read back once      (6 x 1024², same numbers for both)
                         │
     height(place) = global map + fine bands + rivers + landing sites
           │                                   │
   JavaScript version                   WGSL compute version
   landing gear, hull, feet             fills tiles: height, normal, colour, climate
           │                                   │
   small CPU cache of nearby tiles ◄─── read back near the ship, for trees, grass, creatures
                                               │
                           one quadtree of tiles, orbit to ground
                                               │
 one air model ─► haze on everything ─► one HDR frame ◄─ one weather map ─► clouds, shadows, rain
```

### 2.2 Terrain tiles

- A cube-sphere with six quadtrees, levels 1 to about 19. The finest grid is 0.6 m at Earth size.
- The CPU picks the tiles each frame: 0.01 to 1.1 ms, timed on this Mac. Compute shaders fill them. One instanced draw shows them.
- **Split by screen pixels with the real lens**, not by a fixed distance. Orbit uses a 41 degree lens, so a fixed rule would look softer than today's map. Aim for 1 pixel a texel in orbit and under 2 on foot. The pixel shader adds the finer bumps that fall between texels.
- Vertices slide onto the parent tile's shape before a level changes, so nothing pops. A late tile keeps its parent's picture.
- Positions: the CPU sends each tile's centre exactly and shaders only handle small offsets. Error is about 1/100,000 of a grid step. Plain 32-bit positions would be about a metre out.
- Depth is reversed. Today one depth step is 92 m at 10 km when you stand on the ground. Reversed, it is under 1 mm.
- The terrain is opaque. Today it is always see-through, which wastes fill rate and silently disables ambient occlusion.

### 2.3 Height: what is shared, and what is written twice

1. **Plates, climate and the river graph run in a worker**, in plain arithmetic. Rivers are chaotic, so a rounding difference on another GPU could send one to a different sea.
2. **The GPU then bakes one global height map**, 1,024 px a face, with ranges, coasts, basins and large craters. It is read back once (13 to 25 MB). From then on JavaScript and the GPU read the same numbers, so nobody writes that large shader twice.
3. **Detail finer than about 20 km is a short, closed list of bands.** Each is a pure function of place, written in both languages, with a test that compares them.
4. **Crowds use read-back.** Trees, grass, stones and creatures make thousands of height calls. They read a small CPU cache of tiles near the ship. Landing gear, hull and feet call the JavaScript version, which is never late.
5. **Rivers: the planet's graph owns the trunks, and the survey owns the valleys between them.** The survey on `claude/rivers-and-sun` shapes whole hillsides at 80 m, which is what makes the ground look good, so we keep it. It must first become part of the place: today two neighbouring surveys disagree about the same ground by 42 to 106 m typically, and by up to 860 m (**measured**, item 4a). Once tiles exist, they bake the survey's result.

Rejected: building each tile from its parent. It is cheaper, but then JavaScript cannot answer "how high is it here?" without waiting for the GPU.

### 2.4 Frame budget

The line is **14.5 ms**, not 16.7, to leave room for a warm laptop. A governor lowers resolution above it.

All at 1920 x 1200 on a base M4. "Measured" means timed on this Mac on 17 or 18 December 2026.

| Standing on the ground | ms | Basis |
|---|---|---|
| Galaxy, redrawn every frame | 11 to 14 | **Measured**, today. Becomes about 0.3 once frozen |
| Everything else today: terrain, sky, clouds, water, trees, ship, bloom | 4.6 to 4.9 | **Measured** at 257 m |

| The plan, on the ground | ms | Basis |
|---|---|---|
| Frozen galaxy, sun and moons | 0.5 | Estimate |
| Terrain tiles with 4x antialiasing | 4.8 | **Measured** with every tile loaded and the coarse mesh, on a busy Mac. The fine mesh took 12.2 |
| Ground materials on top | 1 to 2 | Estimate |
| Air, from tables | 0.5 | Estimate. The prototype's plain march costs 4.9 |
| Clouds at half size, no history | 4.4 | **Measured** in the prototype |
| Shadows and terrain light | 1 to 2 | Estimate |
| Trees, stones, grass | 2 to 4 | Estimate |
| Water, ship, bloom, tone curve | 1.5 to 2 | Estimate |
| **Total** | **about 16 to 20** | Over the 14.5 line at full size |
| **The same at 1536 x 960** | **about 10 to 13** | 64% of the pixels, and most of the cost follows pixels. Make this the base M4 default |

Terrain was timed on a busy Mac (load average 48 to 79), with tiles 1.45 times softer than asked so they fit 1,024 tile slots. In the same run the old build, timed beside it as a control, took 1.8 times as long as when first measured, so 4.8 is probably high. The cloud figure comes from the first, faster run.

Item 18 should take about 2 ms off clouds. Baking new tiles while moving costs 0.03 to 0.46 ms each (**measured**), so 6 a frame stays under 3 ms.

### 2.5 Memory

All estimates, except tile maps: the prototype allocates 276 MB for 1,024 slots, in a less compact format than planned.

| Part | High | Medium | Low |
|---|---|---|---|
| Already there: galaxy and orbital passes with antialiasing | 170 | 110 | 60 |
| Ground screen targets with antialiasing | 130 | 75 | 35 |
| Tile heights | 19 | 19 | 19 |
| Tile maps (1,024, 768, 512 slots) | 229 | 172 | 115 |
| Global height, both copies, and climate | 55 | 30 | 14 |
| Weather map, noise, cloud targets, cloud shadow | 75 | 45 | 20 |
| Ground layers (8 at 1024, 512, 512 px) and masks | 92 | 28 | 23 |
| Shadow maps and terrain light | 38 | 22 | 10 |
| Grass, stones and tree buffers | 50 | 30 | 10 |
| **Total, MB** | **about 860** | **about 530** | **about 305** |

Fewer slots than these do not fit. Standing on the ground (CPU simulation), 1,024 slots leave tiles 1.5 times softer than asked at 1920 x 1200 and 1.2 times at 1536 x 960. 768 leave them 1.6 times softer at 1536 x 960, and 512 never finish loading there. At 600 pixels high even 512 never finish on the ground, so Low needs a looser distance rule, not yet tested.

Medium is the default on a base M4. Low is for phones and integrated graphics.

### 2.6 Why this and not something else

| Alternative | Why it loses |
|---|---|
| **Cheap path:** better maps, light and ground on today's two planets | The strongest rival: about 16 to 20 hours and most of the look. We do all of it first. It leaves the 88 to 17 km cross-fade, so it never becomes seamless |
| Move today's nested grids to the GPU | Rings around the pilot have no address, so nothing can be cached or found again, and they cannot draw a globe |
| Triangle bisection on the GPU (2024 research) | Needs 64-bit maths that WebGPU lacks, has no licence, cannot hold baked maps |
| Nanite-style clusters | WebGPU has no mesh shaders |
| Adopt [InertialRef](https://github.com/jonjaques/inertialref) whole | Closest project to ours, with superb engineering notes. It is its own TypeScript app, has no plants or ground textures, and its dry worlds look bare |
| Adopt takram's volumetric clouds | Its WebGPU port takes 11.6 ms on an M4 mini at only 1440 x 900, and draws nothing from whole-planet distance |
| Adopt your own [forest planet demo](planet-quality/notes/08-owner-planet-demo.md) whole | Lovely valley, very good maths, one cloud field. But beyond the valley its land has no detail finer than about 6 km, and it makes one kind of world at one size. We take its tree outlines and several ideas |
| AI-generated terrain | The best open model is a 1.1 GB download and cannot join our rivers |

## 3. Today, in pictures

Seven worlds, eight altitudes, plus the hand-over and the cloud mismatch. Every picture, its cause in the code and how to repeat it are in [note 01](planet-quality/notes/01-audit.md).

![Every world at every altitude today](planet-quality/captures/audit-grid.jpg)

The five worst faults, all confirmed in the code:

1. **Every planet burns out to white between 165 and 60 km.** Exposure rises 5.9 times while the globe is still lit for orbit ([lava at 100 km](planet-quality/captures/audit/lava-100km.jpg), [Earth-like](planet-quality/captures/audit/earth-100km.jpg)). It also causes the white band at the horizon lower down.
2. **From 10 km to 300 m the ground is one flat colour.** Nothing exists between a 150 km map texel and 82 m bumps ([Earth-like](planet-quality/captures/audit/earth-300m.jpg), [desert](planet-quality/captures/audit/desert-10km-down.jpg)).
3. **One place shows three landscapes.** Orbit, free flight and the Land button disagree at the same coordinates ([Land button](planet-quality/captures/audit/ocean-landsite-300m.jpg), [free flight](planet-quality/captures/audit/ocean-landsite-natural-300m.jpg)).
4. **Clouds ignore the map.** Every arrival meets the identical deck, with holes in the same places ([clear spot](planet-quality/captures/audit/earth-clouds-clear-30km.jpg), [overcast spot](planet-quality/captures/audit/earth-clouds-overcast-30km.jpg)).
5. **Worlds lose their identity.** A lava lake becomes a yellow-green lawn ([on foot](planet-quality/captures/audit/lava-ground.jpg)). A gas giant becomes Earth's blue sky over a blank floor ([inside](planet-quality/captures/audit/gas-300m.jpg)).

One encouraging find: the scripted landing sites look far better than free flight with the very same materials ([canyon](planet-quality/captures/audit/desert-landsite-300m.jpg), [plain](planet-quality/captures/audit/desert-landsite-natural-300m.jpg)). They have hills. Relief between 100 m and 5 km does most of the work.

![The hand-over from globe to ground, 90 km to 15 km](planet-quality/captures/audit-handover.jpg)

## 4. What the prototype showed

> **Updated 18 December.** The first prototype loaded too few tiles, so its ground was softer than it should have been and timed too fast. The pictures and terrain figures below come from the fixed build, which loads every tile.

![The prototype's four worlds](planet-quality/captures/prototype-grid.jpg)

Full numbers and conditions: [measurements.json](planet-quality/captures/prototype/measurements.json).

| Question reading could not settle | Answer |
|---|---|
| Can our three.js fill planet tiles on the GPU fast enough? | Yes. 0.03 to 0.46 ms a tile, with every octave worked out from scratch |
| Do the shader and JavaScript agree on height? | Within 4 mm from tile level 12 down to the finest, and within 3 cm at level 3, the coarsest tested. **Except on cube edges**, where my simple map borders differ by up to 55 m. The real build must share border texels |
| Is there any pop between orbit and ground? | No. Over 240 frames from 120 km to 2 km, no frame changed more than 2.3% more than its neighbours, with either mesh. At most one tile was ever waiting |
| Does a coarser tile mesh look worse? | Not that I can see. 16 x 16 cells a tile against 32 x 32, in the same views on four worlds: no difference in skylines, relief or the pop test, even with skylines magnified 4 times. It takes a third to a half of the terrain time, so it is now the default (picture below). Shimmer while moving sideways was not tested |
| What does the terrain cost with every tile loaded? | On the ground, 4.8 ms with the coarse mesh and 12.2 with the fine at 1920 x 1200; 2.9 and 8.5 at 1536 x 960. Timed on a busy Mac, so probably high (section 2.4) |
| Can one cloud field work from space to inside the deck? | Yes. One function drew every cloud in these pictures. It needs few steps from space (30.7 ms falls to 5.6 ms) and soft edges there, or it looks speckled |
| How long does the global stage take? | 0.55 s for plates, climate and rain; 1.5 s with air tables, cloud map and noise. On the main thread, so it must move to a worker |
| Is 1 pixel a texel affordable from orbit? | Whole-planet distance is the costliest view for terrain: 10.1 ms with the coarse mesh and 21.8 with the fine, at 1920 x 1200 on a busy Mac. Use about 1.4 pixels a texel there, with fine bumps added in the pixel shader, and time it again |
| Can feet use heights read back from the GPU? | Not alone. Read-back takes 21.8 ms typically and 37.5 ms at worst. JavaScript takes 2 to 3 microseconds a height |

![The fine mesh above, the coarse mesh below, at 3 km, 300 m and on the ground](planet-quality/captures/mesh-compare.jpg)

What it does not show: rivers, trees, water waves, shadows, real ground materials, the ship, or Earth's own data. Its worlds are simple noise and plates, and its bare ground proves that the structure alone is not enough.

To look around in it, run this from the repository folder, then open <http://localhost:8123/examples/webgpu_planet_tiles.html> in Chrome. Drag to look, WASD to move, wheel for altitude. The menu also offers two worlds I have not captured, Pelagia and Cinder. Add `?grid=32` to the address for the fine mesh.

```bash
python3 -m http.server 8123
```

## 5. Ranked changes

Ranked by how much better the picture gets for each hour of work. "Gain" is my judgement out of 5, made from the audit pictures. Views: **O** orbit, **E** entry through air and cloud, **G** ground.

| # | Change | Views | Gain | Hours | Waits for |
|---|---|---|---|---|---|
| 1 | Draw the galaxy once | all | pays for the rest | 0.75 to 1 | – |
| 2 | Fix the broken frames on the way down | E G | 4 | 1 to 1.5 | Both branches merged |
| 3 | Light the ground properly | G E | 5 | 1 to 1.5 | 2 |
| 4a | Make river surveys agree with each other | G E | 3 | 0.75 to 1 | Rivers branch merged |
| 4 | Hills and mountains in free flight | G E | 4 | 1 to 1.5 | 4a |
| 5 | Object shadows to 350 m, not 112 m | G | 2.5 | 0.5 to 0.75 | 3 |
| 6 | Real ground materials | G | 5 | 2 to 3 | Rivers branch merged |
| 7 | Gas giants, ice giants and rings | O E | 4 | 1.5 to 2.5 | – |
| 8 | Exposure and colour grade | all | 2 | 1 | 3 |
| 9 | One air | all | 3.5 | 2 to 3 | 2 |
| 10 | One weather, and an entry you can feel | all | 5 | 3.5 to 4.5 | Storms branch merged |
| 11 | Real worlds: the pipeline, Earth-like and ocean | O G | 5 | 5 to 7 | – |
| 12 | Real worlds: rock, desert, ice, lava, cloud, moons and Sol | O G | 4.5 | 3.5 to 5 | 11 |
| 13 | Sea and shore | E G | 2.5 | 1.5 to 2 | 9 |
| 14 | Night sides | O E | 1.5 | 0.5 to 0.75 | 9, 11 |
| 15 | **One terrain from orbit to boots** | all | 5 | 7 to 10 | 11 to finish; can start now |
| 16 | Mountain shadows and light from the sky | E G | 2.5 | 1 to 1.5 | 15 |
| 17 | Grass, far forests, and plants that stay where they grew | G E | 3.5 | 3 to 4.5 | 15 |
| 18 | Cheaper, sharper clouds with light shafts | E G | 2 | 2 to 3 | 10 |
| 19 | Wet ground, snow cover, footprints | G | 1.5 | 1 | 6 |
| 20 | Landing sites and saved links that stay put, land anywhere | G | 1.5 | 0.8 to 1.25 | 15 |

Total: about 40 to 57 hours in series. Item 15 ranks low per hour, but it is the only one that makes the trip seamless, and 16, 17 and 20 need it.

### 1. Draw the galaxy once
- **Fixes:** 11 to 14 ms of GPU time a frame spent redrawing stars and dust behind the planet, most of it hidden by the planet or by daylight. The app only thins the galaxy once a frame passes 27 ms, and never on shared links, so players mostly just lose frame rate.
- **Approach:** when you enter planetary flight, draw the galaxy into a cube map and show that. Keep the sun, moons and other planets live. Refresh after a long cruise, or when you leave.
- **Source:** our own code.
- **Files:** the `sky` pass, `flightSky` and `hierarchy.update` in `webgpu_lights_galaxy.html`.
- **Proof:** GPU time at 257 m falls from 18.6 ms to about 5. Night-sky captures before and after look the same.

### 2. Fix the broken frames on the way down
- **Fixes:** plain bugs, separate from any design question. The white-out from 165 to 60 km. The pale lid and broken polygon edges across the sky ([ice](planet-quality/captures/audit/ice-ground.jpg)). The dark band with stars at midday ([desert](planet-quality/captures/audit/desert-10km.jpg)). Lava that lands as a lawn ([on foot](planet-quality/captures/audit/lava-ground.jpg)). The blue rim that vanishes in flight ([orbit](planet-quality/captures/audit/earth-orbit.jpg)). A 179 to 203 ms stall on the first frame of flight over wet worlds.
- **Approach:** scale the globe by the same exposure factor as the stars behind it. Leave the orbital air shell out of the copy made for flight. Overlap the two skies' fades. Hide stars behind a bright sky. Read the lava map's glow in the ground, and stop its colours clipping. Give the cloud deck 2.5 to 3 seconds instead of 0.94. Build the surface scene over several frames.
- **Source:** our own code; note 01, section 5, gives the line for each. These fixes are not yet tested.
- **Files:** `planetAir`, `planetSurface` and `planetTexture` in the page; `AsteriaSky.js`, `AsteriaFlight.js`, `AsteriaTerrain.js`.
- **Proof:** the audit grid again, same seats. Brightness of rim and ground against altitude from 400 to 10 km, with no jump.

### 3. Light the ground properly
- **Fixes:** flat, shadowless ground and jagged edges on every world ([desert at 300 m](planet-quality/captures/audit/desert-300m.jpg), [ice on foot](planet-quality/captures/audit/ice-ground.jpg)). Moons and other airless worlds lit like an overcast day.
- **Approach:** draw the ground inside the same HDR frame as the sky, with 4x antialiasing and bloom. Today it goes straight to the screen afterwards with neither. Set sunlight to skylight near 4 to 1; it is 1.07 to 1. No sky light on airless worlds. Make the terrain opaque below the fade. Add a governor that trades resolution for frame rate.
- **Source:** our own code; note 05.
- **Files:** `AsteriaFlight.js` (`surfaceFrame`, `draw`); the renderer and `flightSky` in the page.
- **Proof:** the same seat before and after on six worlds. A test that a flat white card under a 45 degree sun reads 4 to 1.

### 4a. Make river surveys agree with each other
- **Fixes:** the ground changes under you. Each survey covers 41 km, centres are 20 km apart, and each seeds its hills from its own centre. Where two overlap, the same spot differs by 42 m (plains) to 106 m (uplands) typically, and 860 m at worst. Past 13 km from a centre, one replaces the other.
- **Approach:** take the hills from noise fixed to the planet, not to the survey. Give every place one owner survey. Run it in a worker: it takes 0.8 to 1.3 s of CPU here. Then test neighbours against each other.
- **If borders still differ by more than about 2 m:** blend over 2 km where no river crosses. If that fails, use [InertialRef's method](https://github.com/jonjaques/inertialref/blob/main/packages/universe/src/drainageRefinement.ts) (Apache-2.0).
- **Source:** our own code.
- **Files:** `AsteriaDrainage.js` and `AsteriaRivers.js` on `claude/rivers-and-sun`.
- **Proof:** [river-survey-seam.mjs](planet-quality/tools/river-survey-seam.mjs) runs on the CPU in seconds. It must fall from 42 to 106 m to under 2.

### 4. Hills and mountains in free flight
- **Fixes:** the flat plain at every height below 30 km ([300 m](planet-quality/captures/audit/earth-300m.jpg), [3 km on ice](planet-quality/captures/audit/ice-3km.jpg)).
- **Approach:** put the prototype's relief bands, from 130 km down to 100 m, into today's `mappedElevation`. Mountains where the map is high, plains where it is low, broken coasts in place of ruler-straight ones. They are fixed to the planet, so they stay when the new terrain arrives. The rivers branch now adds hill country inside its surveys on wet worlds, so start with the dry ones and keep the two from stacking.
- **Source:** our own prototype, `heightAt` in [webgpu_planet_tiles.html](../examples/webgpu_planet_tiles.html).
- **Files:** `AsteriaTerrain.js`, after the rivers branch merges, because its surveys read the same function.
- **Proof:** the Land button and free flight look equally rich at 300 m. `terrain.update` stays under 6 ms in forward flight at 300 m (3.7 today).

### 5. Object shadows to 350 m
- **Approach:** two shadow ranges in place of one 112 m map.
- **Source:** `CSMShadowNode` from [three.js](https://github.com/mrdoob/three.js) (MIT).
- **Files:** copy the addon into `examples/jsm`; `AsteriaFlight.js`.
- **Proof:** tree and ship shadows at 40, 150 and 300 m. Frame time before and after.

### 6. Real ground materials
- **Fixes:** one grey 256 px tile for every surface on every world, magnified 6 to 9 times underfoot ([Earth-like, looking at your feet](planet-quality/captures/audit/earth-ground-feet.jpg), [lava on foot](planet-quality/captures/audit/lava-ground.jpg)).
- **Approach:** bake eight materials per planet on the GPU when you land: soil, gravel, rock, sand, snow and so on. Blend the top two by height and project rock from the side. Store each one's average colour, so far ground matches near ground. No downloads.
- **Source:** [spherecraft](https://github.com/AI-Three-D/spherecraft) (MIT): its ground generator and ground shader only. Leave its erosion filter, which comes from MPL-2.0 code.
- **Files:** new `AsteriaGround.js`; the material in `AsteriaTerrain.js`.
- **Proof:** boot-level and 300 m captures on six worlds. The average colour of each material at 150 m equals its stored average.

### 7. Gas giants, ice giants and rings
- **Fixes:** 42% of generated planets are giants (the critic ran `planetsFor` on 24,000 stars), and they share one noise pattern ([whole planet](planet-quality/captures/audit/gas-space.jpg), [low orbit](planet-quality/captures/audit/gas-orbit.jpg), [inside](planet-quality/captures/audit/gas-300m.jpg)).
- **Approach:** trace cloud colour backwards through a swirling wind field, with belts, ovals, polar hexagons and thin bright streaks. Three cloud decks to sink through. Rings from one seeded density profile, with proper shadows both ways and glow when backlit. Ice giants are pale blue-green and calm.
- **Source:** [worldsmith](https://github.com/ovidiuvio/worldsmith) `src/gen/gas` (MIT).
- **Files:** new `AsteriaGasGiant.js`; the gas branch of `planetTexture`; `planetBand` and `planetRing`.
- **Proof:** captures beside NASA's Jupiter, Saturn, Uranus and Neptune. A one-minute capture in which the bands move and never repeat.

### 8. Exposure and colour grade
- **Approach:** one exposure for space and ground, easing as you land. Try AgX and GT7 curves against today's ACES. A light grade per climate.
- **Source:** AgX is in our build. [GT7 sample](https://blog.selfshadow.com/publications/s2025-shading-course/pdi/supplemental/gt7_tone_mapping.cpp) (MIT).
- **Files:** the render pipeline in the page; `AsteriaPhotometry.js`.
- **Proof:** ocean sunset, lava at night and snow at noon, side by side. Galaxy views unchanged.

### 9. One air
- **Fixes:** a sky, a rim and a fog that disagree ([hand-over](planet-quality/captures/audit-handover.jpg)).
- **Approach:** three small tables per planet, then one march for rim, haze and sky. Haze reaches every material through `scene.fogNode`. Gas and dust per world, two suns, blue sunsets on dusty worlds.
- **Source:** [Hillaire 2020](https://github.com/sebh/UnrealEngineSkyAtmosphere) (MIT, keep the Epic Games notice), [webgpu-sky-atmosphere](https://github.com/JolifantoBambla/webgpu-sky-atmosphere) (MIT).
- **Files:** new `AsteriaAir.js`; `AsteriaSky.js`; `planetSurface` and `planetAir`.
- **Proof:** tables checked against [Bruneton's](https://github.com/ebruneton/precomputed_atmospheric_scattering) reference values. Captures at noon, dusk and night from 400 km to the ground.

### 10. One weather, and an entry you can feel
- **Fixes:** two unrelated cloud patterns on screen at once between 280 and 17 km ([where the map says clear, the sky is overcast](planet-quality/captures/audit-clouds.jpg)). No whiteout, because the nearest cloud sample is 955 m from your eye.
- **Approach:** one weather map per planet: cover, high ice, storms and cloud height, with cyclones, storm tracks and clear deserts. One density function reads it from any distance, with detail fading by pixel size. Stop painting cloud into the planet's colour. Add 12 short steps near the eye and wisps that streak with speed. Storm cells from the storms branch sit inside the map's storms.
- **Source:** [web-planet](https://github.com/theanandprasad/web-planet) (MIT), [webgpu-skyscape](https://github.com/nagoya0/webgpu-skyscape) (MIT; keep takram's notice; leave its `drops.ts` and `structureNormal`, which follow Shadertoy code). Our own cloud noise, already written for the prototype. Read the belts and fading layers in your demo's `planetAtmosphere.js` first.
- **Files:** new `AsteriaWeatherMap.js` and `AsteriaClouds.js`; `AsteriaSky.js`; `planetTexture`.
- **Proof:** one cyclone framed at 400, 60, 12 and 3 km. A test that average cover stays within 5% from 10 km pixels to 10 m pixels.

### 11. Real worlds: the pipeline, Earth-like and ocean
- **Fixes:** six planet types coloured from the same noise, with a marbled look and coasts that have no reason to be there ([Earth-like](planet-quality/captures/audit/earth-space.jpg), [its low orbit](planet-quality/captures/audit/earth-orbit.jpg)).
- **Approach:** plates, sea level, winds, rain shadow, erosion and the river graph in a worker. One GPU bake of height, normal, colour and climate, read back once. Today's globe and today's ground both read it, so they agree before tiles exist.
- **Rivers:** the graph hands each survey its trunk rivers, with bed height, flow and width. Today no river can be wider than about 160 m, because every survey drains only itself.
- **Source:** worldsmith (MIT; skip `real-data.js` and `realism.js`, whose colours need a credit), InertialRef's river graph (Apache-2.0, keep its NOTICE).
- **Files:** new `AsteriaWorldSpec.js`, `AsteriaWorldgen.worker.js`, `AsteriaPlanetKernel.js`; `planetTexture`; `AsteriaGeography.js`.
- **Proof:** globes beside NASA photographs. The same record from the same seed on every run. A test that each address keeps its planet's type, size and orbit.
- **Tell players:** every generated coastline changes once.

### 12. Real worlds: rock, desert, ice, lava, cloud, moons and Sol
- **Fixes:** worlds that lose their character on the way down. Lava glows from space and is a yellow-green field on foot ([orbit](planet-quality/captures/audit/lava-orbit.jpg), [ground](planet-quality/captures/audit/lava-ground.jpg)). [Desert](planet-quality/captures/audit/desert-3km.jpg) and [ice](planet-quality/captures/audit/ice-3km.jpg) are one flat colour from 30 km to 300 m. These types, with moons and Sol, are about half of all planets.
- **Approach:** the recipes and palettes in note 03: rays and basins, canyons and dunes, Europa's lines, lava that glows only in its cracks, a deep amber Venus. Moons use the rock and ice recipes. Mars, Mercury and Venus get NASA height and colour maps. Earth keeps its real data.
- **Source:** worldsmith (MIT); NASA and USGS maps (public domain, credit them; check each file's terms before shipping).
- **Files:** `AsteriaPlanetKernel.js`, `AsteriaWorldSpec.js`; the Sol branch of `planetTexture`; `addMoons`.
- **Proof:** a contact sheet of every type at 3 radii and at 450 km, and nobody can swap two of them unnoticed.

### 13. Sea and shore
- **Approach:** one sun-glint formula at every height, wave roughness that grows with distance, wet sand, refraction over shallows.
- **Source:** our own `AsteriaWater.js`; note 05. From your demo: wave lengths that divide 1,024 m exactly stay steady anywhere on the globe.
- **Files:** `AsteriaWater.js`; the terrain material.
- **Proof:** glint from 450 km to the beach without a jump in brightness.

### 14. Night sides
- **Approach:** aurora, lava glow, lightning inside real storms, ringlight and moonlight. No city lights on empty worlds.
- **Source:** note 03. **Files:** the planet material, `AsteriaAir.js`, `AsteriaClouds.js`.
- **Proof:** night captures at orbit and on the ground for six worlds.

### 15. One terrain from orbit to boots
- **Fixes:** the swap between 88 and 17 km ([hand-over](planet-quality/captures/audit-handover.jpg)), the featureless middle altitudes ([30 km](planet-quality/captures/audit/earth-30km.jpg), [300 m](planet-quality/captures/audit/earth-300m.jpg)), and up to 10.7 ms of CPU time when today's grids rebuild in forward flight.
- **Approach:** section 2.2. `terrain` and `geography` keep their names and calls as an adapter, so ship, trees, water, reef, outpost and creatures keep working. Includes the river survey baked into tiles (about 110 lines ported to WGSL), Earth's real elevation, the frame fixed to the planet, and reversed depth.
- **Source:** web-planet (MIT), [CDLOD](https://github.com/fstrugar/CDLOD) (MIT), InertialRef's rules (Apache-2.0), and our prototype, which already has the tile picker, the compute baking, the blending and the agreement test.
- **Files:** new `AsteriaPlanetTiles.js` and `AsteriaPlanetHeight.js`; rewritten `AsteriaTerrain.js` and `AsteriaGeography.js`; `surfaceFrame`. About half of `test/e2e/asteria-terrain.js` reads today's meshes and must be rewritten.
- **Traps:** share texels across cube edges, where the prototype was up to 55 m out. Leave room for parents: use 1,024, 768 and 512 tile-map slots (section 2.5), because 512 never finish loading on the ground at 1536 x 960, and give Low a looser distance rule. Keep 2,048 small height tiles, as note 02 says, and ask for the nearest first. Use the tangent cube mapping, keep finished tiles while they wait for their neighbours, and cull each tile by its own ground height. When the cache is still too small, soften every tile a little instead of loading and dropping the same ones for ever. Use 16 x 16 cells a tile: it looked the same as 32 x 32 in every capture and took a third to a half of the time. Check it again on cliffs and canyons, which the test worlds lack. Ask the graphics card before requesting 1,024 texture layers. Write layers with `.depth()` before `.store()`.
- **Proof:** it ships behind `?tiles` and becomes the default only when it beats the old path in every audit view, stays under 14.5 ms, and a 60-frame descent from 120 km to 2 km shows no jump between frames.

### 16. Mountain shadows and light from the sky
- **Approach:** four nested light maps out to 98 km for terrain shadow and sky openness. Sky light taken from the air model.
- **Source:** spherecraft's `TerrainLightMap` (MIT).
- **Files:** new `AsteriaTerrainLight.js`. **Proof:** a low-sun valley with and without it.

### 17. Grass, far forests, and plants that stay where they grew
- **Approach:** 60,000 to 90,000 blades placed by compute. Trees and stones placed in cells fixed to the planet, so the same tree is there next time. Distant forest tint equals the average of the trees. Between 660 m and 26 km, add a far layer of tree clumps as camera-facing pictures, cut to eight-corner outlines so they cost little.
- **Source:** [false-earth](https://github.com/momentchan/false-earth) grass (MIT, credit requested; not its astronaut model); `impostorSilhouettes.js` and the far-layer idea from your [forest planet demo](https://github.com/AdamJSturrock/ProcThreeTree/tree/showcase/benchmarks-and-demo) (MIT, keep the SamG-Coder notice; not its tree placement, which changes between visits); and the stones already on `claude/rivers-and-sun`.
- **Files:** `AsteriaFlora.js`, `AsteriaScatter.js`. **Proof:** land twice from opposite headings and compare.

### 18. Cheaper, sharper clouds with light shafts
- **Approach:** trace a quarter-size picture and rebuild it over several frames. Cloud shadow maps that also draw the shafts.
- **Source:** webgpu-skyscape (MIT). **Files:** `AsteriaClouds.js`. **Proof:** frame time halves, with no smearing during entry.

### 19. Wet ground, snow cover, footprints
- **Approach:** driven by the rain and snow the storms branch already reports. **Source:** note 05. **Files:** `AsteriaGround.js`, `AsteriaPilot.js`. **Proof:** the same spot dry, in rain, an hour later.

### 20. Landing sites and saved links that stay put, land anywhere
- **Approach:** the scripted cove becomes a fixed place on the planet, blended into the same height function. Old links that now open over sea move to the nearest shore. Double-click any place to fly down to it, as in your demo.
- **Source:** note 02, section 4.9. **Files:** new `AsteriaStamps.js`; `AsteriaOutpost.js`. **Proof:** the same cove from four headings.

## 6. What to do first

**Before anything else:** merge `claude/rivers-and-sun`, then `claude/allweather-storms`. Both edit the files that items 2, 3, 4, 6 and 10 change, and the storms work was still uncommitted when I looked. Items 1, 7, 11 and 15 can start now, because they are mostly new files.

**The three early wins, one for each view:**

| View | First change | Why this one |
|---|---|---|
| Orbit | 7. Gas and ice giants | 42% of generated planets, no ground to worry about, good code to start from |
| Entry | 2. Fix the broken frames | The white-out and the dark lid are bugs. Fixing them cleans up every descent on every world |
| Ground | 3. Light, 4. hills, then 6. materials | Your harshest complaint. None of them needs the new terrain |

With three agents side by side:

| Phase | Agent 1 | Agent 2 | Agent 3 | Wall time | What you will see |
|---|---|---|---|---|---|
| **A** | 1, 2, 3, 5 | 4a, 4, 6 | 7, 8 | 4 to 5.5 h | Headroom. A clean descent. Ground with light, hills, shadow and real materials. Giants worth stopping for |
| **B** | 9, 10 | 11, 12 | 15, behind `?tiles` | 8.5 to 12 h | Worlds with geology. You fly into the cloud you saw from orbit. The swap gone, when you turn the switch on |
| **Look** | | | | your call | Compare the two terrains on the same route, and choose |
| **C** | 13, 14 | 16, 17 | 18, 19, 20 | 4 to 6 h | Grass, long shadows, shores, shafts of light |

About 17 to 24 hours of working time with three agents, plus the GPU queue. Every "proof" line needs a turn on the GPU. Turns have taken 70 to 92 minutes to come round, so batch captures and reserve a block of GPU time for phase B.

Rebuild the audit grid at the end of each phase with [capture-audit.mjs](planet-quality/capture-audit.mjs). It took 7 minutes on the GPU.

## 7. Licences

Asteria is public and MIT. I or the research team opened the licence file of each project below.

| Use | Projects | Duty |
|---|---|---|
| **Directly** | [worldsmith](https://github.com/ovidiuvio/worldsmith), [spherecraft](https://github.com/AI-Three-D/spherecraft), [web-planet](https://github.com/theanandprasad/web-planet), [webgpu-skyscape](https://github.com/nagoya0/webgpu-skyscape), [webgpu-sky-atmosphere](https://github.com/JolifantoBambla/webgpu-sky-atmosphere), [Hillaire's sky](https://github.com/sebh/UnrealEngineSkyAtmosphere), [CDLOD](https://github.com/fstrugar/CDLOD), [false-earth](https://github.com/momentchan/false-earth), three.js addons, `impostorSilhouettes.js` from ProcThreeTree (all MIT) | Keep each notice in `notices/`. ProcThreeTree's names SamG-Coder and contributors |
| **With conditions** | [InertialRef](https://github.com/jonjaques/inertialref) (Apache-2.0): keep licence and NOTICE, say what we changed. [Bruneton's tables](https://github.com/ebruneton/precomputed_atmospheric_scattering) (BSD-3). [Johansen's erosion filter](https://blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html) (MPL-2.0): one file that keeps its header, or write our own | As stated |
| **Ideas only** | Cosmos Journeyer (AGPL), Proland's shaders (GPL-3), World Orogen and gaseous-giganticus (GPL), the 2024 triangle bisection code and planet-explorer (no licence), all game talks | Copy nothing |

**Skip these parts of otherwise safe projects:** worldsmith's `real-data.js` and `realism.js`; spherecraft's erosion filter; webgpu-skyscape's `drops.ts` and `structureNormal`; takram's blue-noise file, whose origin is not stated; TileableVolumeNoise, whose Worley noise follows a Shadertoy with no stated licence. Note 03's Mars and Moon colours came from CC BY-SA photos, so measure them again from NASA images.

## 8. Risks and open questions

| Risk | What we do |
|---|---|
| It does not hold 60 fps on a base M4 | Item 1 first. The coarse tile mesh. Default to 1536 x 960. A governor. Three quality levels. Measure at every phase |
| Consistent but dull | Look work is phase A, not last. Every phase ends with the grid in front of you |
| The new terrain breaks ships, trees, water or creatures | It sits behind the same calls, and behind `?tiles`, until it wins |
| Ground changes as one river survey replaces another | Item 4a, with a CPU test. Later the planet's graph gives every survey the same trunk rivers |
| Copied code is young: most of the best projects have under 40 stars | Copy small parts, with tests, and read them for pasted code |
| Saved links to a beach open over sea | Item 20 moves them to the nearest shore. Coastlines change once, so tell players |

**Still open**
1. Does the eight-material ground shader stay under 2 ms on top of the tiles? Test it first in item 6.
2. Do clouds look clean at half size without history, with the ship in front? The prototype shows some grain at cloud edges.
3. How long is worldsmith's full bake on a base M4? Its author quotes 3 s as a target on a much faster M4 Max.
4. Does the worker give the same planet in Chrome, Safari and Firefox?
5. Does the coarse tile mesh still look the same on cliffs and canyons, and while flying sideways?

**What changed after the critic.** A separate agent argued against my first draft ([note 07](planet-quality/notes/07-critic.md)). I accepted: ground and light first; giants early; Sol, moons, cloud worlds and seas added; the global height baked once and read back, not written in two languages; tiles split by pixels; a tighter frame line; honest hours. I kept one thing it wanted to leave open. It said to build the new terrain only if the cheap fixes leave a visible swap. The prototype and the hand-over pictures convince me they will, so item 15 goes ahead in parallel, behind a switch, and you make the final choice by eye.

**What changed after reading your planet demo.** I had your ProcThreeTree planet checked as a replacement for the prototype ([note 08](planet-quality/notes/08-owner-planet-demo.md)). It is not the better base, for the reasons in section 2.6, but it gave us tree outlines, the far forest, cloud belts and land-anywhere. Checking the rivers branch at the same time changed the rivers decision and added item 4a.
