# 06 Prior art: who has built planets that hold up from space to the ground

Checked 17 December 2026. Stars and dates are from the GitHub API that day.
Evidence labels: **[code]** read in a local clone. **[doc]** the project's own README, design record or post. **[2nd]** press, wiki or search summary only. **[mem]** from memory, not checked.
Timings are the source's own, with its hardware. Nothing was run here.

## 1. The answer

1. Nobody has open-sourced a browser planet that looks great at every distance. The pieces exist, they are permissively licensed, and several are weeks old.
2. **Closest match: InertialRef** (Apache-2.0). Same stack as Asteria (three r187, WebGPU, TSL), same aim (galaxy to walking), about 80 design records with measured results. Take its terrain rules, GPU tile baker, drainage graph and "one material on both sides" rule. Do not copy its look: its own critics call its generated worlds "featureless balls".
3. **Best small thing to lift: web-planet** (MIT). One planet, one terrain path, one cloud field, one air model from 22,000 km to a ridge. 7.6 to 14.2 ms GPU at 1080p on an M4. Its art is weak.
4. **Best look from space: worldsmith** (MIT). Close to satellite photos. It stops about 510 km up at Earth size. Use it as the target for the global map bake, colours and cloud systems.
5. **Best near-ground source: spherecraft** (MIT) for compute-baked ground textures and a terrain light map. Its High setting allocates about 2 GiB, so take the ideas at a quarter of the size.
6. **Clouds:** a WebGPU/TSL port of takram's clouds targets stock three 0.187.0 (MIT). It is good near the ground and fails at whole-disc distance. Pair it with our own weather map, or write a smaller march like web-planet's.
7. The shared lesson from shipped games: **one set of data decides the colour, height and clouds at every distance.** The common failure is two representations with a swap between them, which is what Asteria has today.
8. Do not copy from: Cosmos Journeyer (AGPL, plus an NC-licensed snippet), Ithra Vael, Starseed, large_cbt (no licence), KSP mods (GPL, NC-ND), Shadertoy snippets (NC-SA by default).

## 2. Findings

### 2.1 The closest four

#### InertialRef: the architecture to follow
https://github.com/jonjaques/inertialref. Apache-2.0 (LICENSE and NOTICE opened). 1 star, created 2026-08-20, pushed 2026-12-09. TypeScript, three 0.187 WebGPURenderer + TSL, React. Pre-alpha, one maintainer. **[code + doc]**

What it does, from its design records in `docs/adr/`:

| Area | Method | Measured by them |
|---|---|---|
| LOD (0015, 0055) | Cube-sphere quadtree, 65x65 tiles, CDLOD morph, neighbours limited to one level apart. Refine while a grid cell covers more than 16 px | 300 to 600 tiles for a disc, 895 to 1,106 standing on the Moon. Selection 0.11 to 0.31 ms |
| Where detail stops | Measures, per body, the level past which the height function adds nothing | Level 9 or 10 before the metre-scale detail, 12 to 19 after |
| Tile baking (0023) | TSL compute, 16 tiles a batch, then read back; mesh built on the CPU, 8 a frame | 10 ms a batch against 806 ms on one CPU thread (M5). Moon landing sharp in 4.4 s, was 26 to 33 s |
| Precision | Lattice cell computed in float64 on the CPU, only the small remainder goes to the GPU | Exact through level 23 |
| Physics vs picture (0021) | Two functions. Contact uses the CPU float64 one. The gap is a published number | At most 1.25 m |
| Rivers (0043) | One drainage graph per planet, 6 x 64² jittered cells, priority flood; the height function cuts valleys to the graph's floors at any zoom | 50 to 110 ms a planet on the CPU, about 4.4 MB on the GPU |
| Colour (0020) | Colours are ratios of the planet's base colour. 4 to 8 bytes a vertex say what the ground is made of. Slope, height and latitude are worked out per pixel | Either side of the switch: Mars differs 3.1%, Earth 1.5% |
| Fine relief (0053) | Per-pixel gullies down the fall line, noise damped by slope, scree capped at 33° | About 8 ms at 3840x2400 under load |
| Tile cache (0045) | IndexedDB, 256 MiB, keyed by every input | Repeat visit: 1,390 hits, no misses |
| Clouds (0076 to 0082) | takram's WebGPU port, fed by its own weather | M6 mini, 1080p, whole frame: 15.1 ms ground, 22.4 ms from 400 km |

Frame cost overall (its `design/plans/perf.md`, M5, Chrome 152; it does not say whether clouds were drawn): steady 60 fps at 1920x1080 in orbit, descent and on the ground; at 2880x1800 the ground took 26.2 ms.

How it looks, judged from its 480x320 preset pictures: Earth is good, but it wears NASA imagery. A generated shore at dusk is moody and rather nice. Dry generated ground is bare, one colour, with blocky light and dark. Airless and gas-lit worlds are plain.

**What it got wrong or left out**
- Generated worlds lack character. Its own review (`design/plans/look-council-defects.md`): "featureless balls" that could be swapped between scenes unnoticed.
- Nothing casts a shadow except clouds (`design/plans/the-shadows.md`). Crater rims and hills do not shade the ground.
- No plants, no ground textures. Rocks only.
- Two weathers on Earth: the volume below about 316 km, a photo deck above. ADR 0082 admits this breaks its own rule.
- The mesh is still built on the main thread, and they name it as the new bottleneck.
- The distant sphere is a second object. They hide the swap by giving both the same material graph and baking the sphere from the same tiles. That works, but one tile path from orbit down is simpler.

Files worth reading: `packages/rendering/src/terrainSelect.ts`, `apps/game/src/render/terrainKernel.ts`, `terrainProducer.ts`, `terrain.ts`, `packages/universe/src/terrain.ts`, `docs/agents/invariants.md`.

#### web-planet: the smallest complete answer
https://github.com/theanandprasad/web-planet. MIT (LICENSE opened). 0 stars, one push on 2026-10-17. Raw WebGPU and WGSL, about 110 KB of source, no engine. Tested only in Chrome on an M4. **[code]**

- `js/quadtree.js`: CPU quadtree in float64 to level 20 (10 m tiles, 32x32 quads). LOD distance combines horizontal distance to the footprint with vertical distance to the tile's height range.
- `js/wgsl/terrain.js`: each tile baked once in compute into a 4,096-slot storage buffer, 24 bytes a texel. That is 107 MB (my arithmetic). It stores height at this level **and** at the parent's, so the morph blends real values. Moisture, relief and land factor are stored too, so materials use the same data at every level. No readback.
- `js/wgsl/common.js`: noise finer than 8 km is evaluated from an anchor snapped to an 8 km grid, with the anchor's integer cell computed exactly on the CPU. Detail is stable anywhere on a 6,360 km planet in f32.
- The pixel shader continues the noise octaves from the mesh down to the pixel footprint, so the normal always matches the height.
- `js/wgsl/atmosphere.js`: Hillaire tables once, then one per-pixel march for sky, haze and limb. No switch at any altitude.
- `js/wgsl/clouds.js`: one 512 px cube map (cover, top height) drives the march from space to under the deck and also the ground shadow. Detail smaller than a pixel fades to its mean.
- `js/wgsl/post.js`: air split in front of and behind the cloud, TAA reprojected in float64, AgX.
- Tests hold the JavaScript and WGSL noise to each other.

| Point in the dive (README, M4 10-core, 1920x1080) | GPU | Tiles |
|---|---|---|
| 22,000 km | 7.6 ms | 24 |
| ~90 km | 11.2 ms | 796 |
| ~5 km | 14.2 ms | 1,560 |
| Ridge | 13.0 ms | 1,813 |

Scaled by pixels alone to 1920x1200, 14.2 ms becomes about 15.8 ms, before any trees, water or bloom from Asteria. Clouds and air would have to run at half size.

How it looks: the limb and sunrise shots are excellent. The lit disc is washed out, its clouds have hard blocky edges, and the ocean shows faint striping. I infer the cloud map is too coarse: one texel is about 19.5 km. The ridge is one brown, "smooth sculpted clay" in its own words.

**What it left out:** rivers, biome character, ground materials, plants, waves, anything below 30 m up, more than one planet. No GPU-to-CPU route for walking, though the JavaScript twin covers that.

#### worldsmith: the look from orbit
https://github.com/ovidiuvio/worldsmith. MIT (LICENSE opened). 31 stars, pushed 2026-12-13. Raw WebGL2, 83,000 lines, 101 world types. **[code + doc]**

- A worker does sea level, climate, depression filling, stream-power erosion, lakes and rivers on a cube grid (`src/gen/terrain/hydrology.js`). The GPU then bakes cube maps: height r16f, normal rgb10a2, albedo + roughness, material, emissive, night lights, clouds.
- Faces are 1,024 px on High. That is about 9.8 km a texel at Earth size and roughly 220 MB with mips for the seven maps (my arithmetic). A small preview shows first. Its target is a High bake in about 3 s on an M4 Max.
- It ray-marches relief from the height map and adds analytic close-up detail (`src/render/terrestrial/closeup.js`): branching gullies, dunes, strata, crevasses, each faded by pixel footprint.
- Clouds are composed weather systems: placed cyclones and hurricanes, curl-warped lookups, fronts, cloud streets (`cloud-systems.js`, `shaders-clouds.js`).
- `docs/COLOR-BIBLE.md` gives target colours for over 70 world types, and rules such as "muted vegetation (olive, never pure green)" and readability from value contrast, not saturation.

How it looks: the best globes found. The low-orbit shot (`docs/images/closeup.jpg`) shows river networks, red desert fading to olive and dark forest, snow on ranges, shallow shelves and streaky cloud. It reads as a photo. Dune and Toxic worlds are a little painterly.

**Limits:** camera stops at 1.08 radii. WebGL2 GLSL, so it needs porting. 83,000 lines, so take parts. `src/gen/real-data.js` holds colours measured from EOxCloudless 2016 (CC BY 4.0): copying those numbers needs the EOX credit.

#### spherecraft: the ground
https://github.com/AI-Three-D/spherecraft. MIT (LICENSE opened). 0 stars, pushed 2026-12-13. Raw WebGPU, large codebase. Planet radius about 290 km, read off its screenshot coordinates. **[code + doc]**

- GPU quadtree walk, tile hash table, streamed texture arrays (2,048 layers of 128²).
- `groundMaterials.js` + `groundMaterialGenerator.wgsl.js`: tiling grass, forest floor, gravel and dirt made in compute by scattering thousands of blades, stones, leaves and twigs. No downloaded textures. Each layer stores its mean colour, so far ground matches near ground.
- `TerrainLightMap.js`: four nested 256² maps, 1.5 to 98 km, giving terrain sun shadow and sky visibility far beyond any shadow map. Fades out between 26 and 40 km up.
- Clouds: marched volume, and a cheaper stack of lit slabs from orbit that cross-fades 40 to 80 km above the cloud tops.
- `docs/gpu-memory-profile-plan.md` (M1 Pro): 2,172 MiB by default, later 1,950 MiB High, 954 Medium, 231 Low. Terrain tile arrays alone were 1,099 MiB.

How it looks: eye-level grass with layered hills is the best open, licensed ground shot found. From a few kilometres up the land is blurry and the planet is obviously small.

### 2.2 Other browser planets

| Project | Licence, stars, last push | Method and key files | Look | Worth taking |
|---|---|---|---|---|
| [Demiurge](https://github.com/owenyuwono/demiurge) | MIT, 36, 2026-08-20. three 0.182 WebGPU **[code + doc]** | 500 km world, worker meshing, plates then erosion then climate then clouds. `terrainSampler.ts`, `VolumetricClouds.ts`, `CLAUDE.md` | No pictures in repo | Lessons: 256² erosion (3 km a texel) made every river attempt fail, so they deleted rivers. Cloud placement must come from a low-frequency warped weather map |
| [procedural-planets](https://github.com/ZyFou/ProceduralPlanets) | MIT, 30, 2026-12-04. three, WebGL2 **[code + doc]** | CDLOD quadtree; plates, erosion, rivers as curves baked to ~1 MB (`src/engine/sim/`) | Very good globe: shelves, cloud shadows | Rivers as Bezier curves, sharp at any zoom. The worker-safe simulator |
| [hello-terrain](https://github.com/kenjinp/hello-terrain) | MIT (file names Poimandres as holder), 45, 2026-12-15. three >= 0.183 WebGPU + TSL **[code]** | Quadtree on sphere, plane or torus, compute heights, CPU height queries and raycast | Debug views only | Query and readback design. Not a drop-in: the GPU position is `origin + direction x radius` in f32, half-metre steps at Earth size, and there is no morph, only skirts |
| [hello-worlds](https://github.com/kenjinp/hello-worlds) | **No licence file**, 152, 2024-06-24 | Older worker version of the above | Stylised | Informs only |
| [three-clouds-webgpu](https://github.com/johnfewell/three-clouds-webgpu) | MIT, 0, 2026-12-01. three 0.187.0 exactly **[doc]** | takram's clouds in TSL: cascaded shadows, shafts, temporal upscale | Strong | M4 mini whole frame 9.4 ms at DPR 1, 21 ms at DPR 2 |
| [webgpu-skyscape](https://github.com/nagoya0/webgpu-skyscape) | MIT, 4, 2026-10-17. three 0.186 **[doc]** | A second port of the same clouds, over real terrain | Excellent from a jet, partly because the ground is photos | ADR 0038: takram's noise node leaked about 1 MB a terrain tile |
| [three-geospatial](https://github.com/takram-design-engineering/three-geospatial) | MIT, 1,820, 2026-05-27 | Bruneton air (WebGPU ready), clouds still WebGL | Best in class for Earth | Atmosphere package, see 02 |
| [planetgen](https://github.com/El1xio/planetgen) | MIT or Apache-2.0, 0, 2026-12-17. Rust + wgpu **[code]** | `generate.wgsl` (2,061 lines: plates, climate, rivers). `sim.wgsl`: 6 x 128² two-layer wind and vapour model makes the clouds | Excellent globe, rivers and lakes visible | WGSL can be used almost as is. Ground LOD is only a plan |
| [pixel-biosphere](https://github.com/monancho/pixel-biosphere) | Code MIT, **art all rights reserved**, 4, 2026-11-29 **[doc]** | Pixel-art planet, orbit to riverbank | Charming, 2D | Coarse levels are made by shrinking the fine ones, so a forest stays put at every zoom |
| [Ithra Vael](https://github.com/onimusya/planet-explorer) | **No licence file**, 0, 2026-11-20 **[doc]** | 16 km tiling world, ground only, plants, animals, collisions | No pictures in repo | Informs only. 8.3 ms average at 1080p on an RTX 3060 laptop, with half-res clouds and precomputed terrain shadow |
| [Starseed](https://github.com/raddad772/Starseed) | **No licence file**, 0, 2026-10-15. three r186 WebGL2 **[code]** | Worker quadtree, children shown only when all four are ready | Maps only seen | Informs only |
| [Cosmos Journeyer](https://github.com/BarthPaleologue/CosmosJourneyer) | **AGPL-3.0**, 65, 2026-12-17. Babylon.js, WebGL2 shaders **[code]** | Heights now in Rust/WASM workers, not WebGPU compute. Flat cloud layer from a 2D table | Good from low orbit; the ground is plain grass and cloned pines | Informs only |
| [threejs-procedural-planets](https://github.com/dgreenheck/threejs-procedural-planets) | MIT, 307, 2025-02-03 | One sphere, noise shader, sprite clouds | Stylised globe, no landing | Nothing new |
| [ProceduralTerrain_Part10](https://github.com/simondevyoutube/ProceduralTerrain_Part10), [Quick_3D_MMORPG](https://github.com/simondevyoutube/Quick_3D_MMORPG) | MIT, 62 and 490, 2022 to 2023 | Cube-sphere quadtree in workers, WebGL | Dated | Teaching only |
| [False Earth](https://github.com/momentchan/false-earth) | MIT, README asks for credit; the astronaut model is bought. 173, 2026-07-04 **[doc]** | TSL compute grass, not a planet | Beautiful grass field | Grass clumping and wind. Not the model |
| [Pinionfall](https://dev.pinionfall.com/) (`@3merillon`) | Commercial source licence (owner gave permission to inspect) **[doc]** | 800 m RPG planets: GPU Manifold Dual Contouring on single-cut octree, infinite-far Reversed-Z (`depth32float`), visibility buffer, separated cirrus layer, LUT air, volumetric clouds | Strong RPG worlds & ground-to-orbit | Reversed-Z sequencing & depth-read traps, split-derived morph bands, last-sibling queue priority, px/s pop census, WGSL `select()`/inlining gotchas. Skip MDC for Asteria's 6,371 km heightfield planets unless caves/overhangs are added |
| [terrain-kit](https://github.com/vibegameengine/terrain-kit) | MIT, 0, 2026-11-08. three >= 0.185 **[doc]** | GPU-selected quadtree, flat | Not shown | Small TSL example of GPU selection |
| the-matrix | MIT, already used by Asteria | Real Earth, one fixed valley | - | Its planet quadtree is still on its roadmap |

### 2.3 Native and engine projects

| Project | Licence, stars, last push | What it shows |
|---|---|---|
| [Proland](https://github.com/LarsFlaeten/Proland_dev) (INRIA; this is a community clone) | C++ is BSD-3 (every module's LICENCE.TXT), but **221 of its 223 GLSL files carry a GPL-3 header** (checked by the lead after notes 02 and 06 disagreed). 96, 2017 **[code]** | The original of the tile-producer design: each tile's height comes from its parent plus new noise, with normals and colour made by further producers and cached on the GPU. Read `terrain/examples/exercise2/upsampleShader.glsl` |
| [bevy_terrain](https://github.com/kurtkuehnert/bevy_terrain) | MIT or Apache-2.0 (both files; GitHub shows only Apache). 321, 2025-04 **[code]** | Compute tile refinement in 44 lines (`refine_tiles.wgsl`), float64 positions far away, a fitted surface near the camera. Needs pre-made data, generates nothing |
| [large_cbt](https://github.com/AnisB/large_cbt) (Benyoub and Dupuy) | **No licence.** 182, 2025-10 | Triangle bisection on the GPU for whole planets. Informs only. The older [libcbt](https://github.com/jdupuy/libcbt) and [libleb](https://github.com/jdupuy/libleb) are MIT or public domain |
| [Solar-System](https://github.com/SebLague/Solar-System), [Geographical-Adventures](https://github.com/SebLague/Geographical-Adventures) | MIT, 1,386 and 3,679, 2024 **[code for the first]** | Small planets with three whole-sphere meshes swapped by distance. Pretty, stylised. Good crater and ocean shaders. Does not scale |
| [godot_voxel](https://github.com/Zylann/godot_voxel), [solar_system_demo](https://github.com/Zylann/solar_system_demo), [atmosphere shader](https://github.com/Zylann/godot_atmosphere_shader) | MIT (GitHub shows "Other" for the last two; the files are MIT text). 4,430 / 304 / 155, 2026 | Voxel octree planets with caves. Useful only if Asteria wants digging |
| [godot-cuberact-planet](https://github.com/cuberact/godot-cuberact-planet-chunked-lod) | MIT, 167, 2026-11 **[doc]** | Clean teaching version of chunked LOD at true Earth size |
| [UnityProceduralPlanets](https://github.com/JakubNei/UnityProceduralPlanets) | Unlicense, 150, 2021 **[doc]** | Bicubic upsampling of a base map, then noise weighted by slope. A simple way to add detail that respects the orbital map |
| [NFSpace](https://github.com/unconed/NFSpace) | BSD-style, 121, 2010 | [Blog](https://acko.net/blog/making-worlds-4-the-devils-in-the-details/) trap: 16-bit float heights make flat steps after a few zooms |
| [Pioneer](https://github.com/pioneerspacesim/pioneer) | GPL-3 (README and `licenses/`; GitHub shows none), 1,960 | Full-scale landings since the 2000s. Informs only |
| [Celestia](https://github.com/CelestiaProject/Celestia), [FlightGear](https://github.com/FlightGear/flightgear) | GPL-2, 2,431 and 839 | Informs only |
| [OpenSpace](https://github.com/OpenSpace/OpenSpace) | MIT, 1,343 | Globe browsing of real data |
| [Gaia Sky](https://github.com/langurmonkey/gaiasky) | MPL-2.0, 13 on the mirror | Copied files would stay MPL. Informs only for us |
| [CesiumJS](https://github.com/CesiumGS/cesium), [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) | Apache-2.0, 16,064 and 2,570 | Real data streaming. Cesium's horizon test is the one web-planet uses |
| [iTowns](https://github.com/iTowns/itowns) | MIT and CeCILL-B, 1,279 | Same, French national data |
| [Space Engineers](https://github.com/KeenSoftwareHouse/SpaceEngineers) source | EULA, source-available | Do not copy |

### 2.4 Shipped games

Public detail is thinner than expected. The strongest sources are the KSP2 and SpaceEngine developers' own posts.

| Game | What they did | Evidence |
|---|---|---|
| **SpaceEngine** | Bakes the final blended colour and normal of each tile into 256² textures and adds 10 levels below 1 m a pixel to reach 1 mm. Up to 64 materials, because material count costs only bake time. 100+ fps on a GTX 1060 at 1080p. Cost: 700 to 800 MB of tiles plus 900 MB of detail textures. Seams appear where a shader needs a neighbour tile | [Developer post](https://spaceengine.org/news/blog180323/) **[doc]** |
| **KSP2** | Detailed local shader near the planet, cheaper "Scaled" shader further out. The developer says planets "look incredible" from orbit but the ground lacks "consistent visual quality". Terrain took 29.9 ms of a frame on a mobile GTX 1060. They planned to replace it with a concurrent binary tree, and the studio closed first | [Insights 18](https://steamcommunity.com/games/954850/announcements/detail/3677790625550443946) **[doc]** |
| **KSP2 sky** | Once haze between the eye and the ground was drawn, distance and scale became readable at once. Computing it as the difference of two table lookups broke up at the horizon for lack of precision. Cloud, terrain and parts all take sunlight through the same air. Low-res clouds cost 5.45 ms on a 2080 Super at 1440p | Insights 22, via the [Steam feed](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=954850&count=200&maxlength=0) **[doc]** |
| **Star Citizen** | Planet tech v4 dropped pre-painted global colour maps. Temperature and humidity maps pick ground materials, so orbit shows "the actual ground texture". v5 adds geology, soil and slope, and the planet shader works out far colour including trees that are not loaded. Testers still report pop-in and seams | [Wiki v5](https://starcitizen.tools/Planet_Tech_v5), [CitizenCon 2019](https://starcitizen.tools/CitizenCon_2019_-_Terra_Firmer) **[2nd]** |
| **No Man's Sky** | Voxel regions, then meshing, texturing, population, all from a function of position. Terrain noise with slope erosion and domain warping. "Worlds Part I" moved to dual marching cubes, a mesh-based sea, rewritten clouds and GPU-placed plants and rocks | [GDC 2017 generation](https://www.gdcvault.com/play/1024265/Continuous_World_Generation_in__No_Man_s_Sky_), [GDC 2017 maths](https://www.youtube.com/watch?v=C9RyEiEzMiU), [patch notes](https://www.nomanssky.com/worlds-part-i-update/). I could read the abstracts and notes, not the talks **[doc + 2nd]** |
| **Elite Dangerous** | A planet-wide mask, set by crust thickness, tidal stress and tectonics, picks terrain zones; smaller zones follow the flow of the layer above. Odyssey mixed in hand-made terrain pieces, and players reported the same mountains repeating across planets | [MCV interview](https://mcvuk.com/business-news/odyssey-will-transform-the-multiplayer-experience-in-elite-taking-the-next-step-for-elite-dangerous/) **[doc]**, [forum thread](https://forums.frontier.co.uk/threads/new-planet-tech-is-killer-of-exploration-all-terrain-is-tiling-repeating-not-procedural-random.577719/) **[2nd]** |
| **Outerra** | Refines real elevation with fractal detail on the GPU. Fine tiles live in a space centred on the tile. Later added sideways displacement so steep slopes look natural, at the cost of exact collisions | [Blog](https://outerra.blogspot.com/2008/07/intro.html) **[doc]** |
| **MSFS 2024** | Ground became real 3D, with materials inferred from aerial photos, and plants placed on top | [Seminar report](https://fselite.net/content/microsoft-seminar-at-fsexpo-2024-more-details-on-msfs-2024/) **[2nd]** |
| **Star Wars Outlaws** | One unbroken take-off, scripted through cloud that appears to hide an asset swap | Press reading of the trailer **[2nd]** |
| **Starfield** | Kilometre tiles wrapped round a planet, with ground and space kept as separate places | **[2nd]** |
| **Dual Universe** | Voxels with many LODs; big mountains stay visible from orbit | [PC Gamer](https://www.pcgamer.com/uk/dual-universe-preview) **[2nd]** |
| **Outer Wilds** | Hand-made planets about the size of islands, so scale is not a problem to solve | **[2nd]** |
| Infinity: Battlescape, Astroneer, Light No Fire | No usable technical source found | - |

**What made the good ones good**
1. One record of the planet (height, climate, material) read at every distance. The far colour is the average of the near ground, trees included.
2. Haze that gets the distance right. It does more for scale than extra triangles.
3. Structure at every scale: ranges, then ridges, then gullies. Plain noise reads as noise.
4. Muted colours with strong light-dark contrast. Bright green is the quickest way to look cheap.
5. Cloud systems with shape (fronts, spirals, clear deserts), not scattered puffs.
6. Detail that changes continuously. Cloud cover or speed hides a swap only once; flying slowly exposes it.

## 3. Recommended design for Asteria, from prior art

The other notes own the final numbers. This says whose solution to start from and where it lands.

| Step | Start from | Concrete shape | Replaces or touches |
|---|---|---|---|
| 1. One terrain path from orbit to ground | web-planet's structure, InertialRef's rules | 6-face quadtree, 33x33 or 65x65 tiles, one-level limit, morph using stored parent heights, refine above 16 px a cell, reversed depth, tile-relative positions. Cache 2,048 tiles of 33² x 24 B = 54 MB | `AsteriaTerrain.js` grids; the globe mesh and swap in `AsteriaFlight.surfaceFrame()` |
| 2. Exact noise anywhere | web-planet anchor trick, with its JS/WGSL twin test | Split at 8 km, integer cells from JavaScript doubles | `AsteriaGeography.js` |
| 3. Planet record, baked once in a worker + compute | worldsmith and planetgen for the pipeline; InertialRef for rivers | Height, climate, cover, clouds as cube maps. 1,024² faces for the chosen planet, 256² for others. Drainage graph 6 x 64², about 4 MB | `planetTexture`, `promotePlanet` |
| 4. One colour function | worldsmith's colour guide; InertialRef's ratios; Star Citizen's rule | Same WGSL function for globe and ground. Far colour = mean of ground layer, including plant cover | `planetSurface` |
| 5. Near-ground materials | spherecraft's generator and stored means | 8 layers at 512², baked at load, about 22 MB with mips if two RGBA8 textures each | the 256 px grey tile |
| 6. Terrain shadow and sky light | spherecraft's nested light maps | 4 maps of 256², refreshed over many frames | beside the one 2048 shadow map |
| 7. One air model | web-planet or takram, per note 02 | Same tables for sky, haze, limb, sun colour | `AsteriaSky.js`, `planetAir` |
| 8. One weather map | web-planet's structure with worldsmith's weather systems | Cover and top height, at least 1,024² faces. Same map for orbit, cloud march and ground shadow | `earthCloudCover` and the cloud slab, now unrelated |
| 9. Walking height | InertialRef's split | JavaScript double function is the truth. Keep the drawn gap under about 0.1 m near the feet, since we walk | `AsteriaFlight.js`, `AsteriaOutpost.js` |

**My sizes.** Step 3 at 1,024²: one 4-byte cube map is 25 MB, 34 MB with mips. Four maps are about 134 MB. Step 5: 8 layers x 512² x 4 B x 2 x 1.33 = 22 MB. Total new memory is roughly 210 MB plus screen targets. InertialRef uses up to 303 MB for tile meshes alone; spherecraft about 2 GB.

**Time, as AI working time, my estimate.** A first three/TSL port of web-planet's tile path with its tests: 30 to 60 minutes. Colour and bake pipeline from worldsmith's approach: 1 to 2 hours. Both exclude the GPU queue and review of the look, which will take longer than the code.

**Apache-2.0 into an MIT repo.** Allowed. Keep the licence text and the NOTICE in `notices/`, keep copyright headers, and state in each copied file that it was changed. MIT and BSD parts need their notice kept too.

## 4. Traps and failure modes

**Design traps others hit**
- Two representations with a swap. KSP2's terrain shaders, InertialRef's Earth clouds and Asteria today. The seam moves but never goes away.
- A cloud map coarser than about 10 km a texel gives blocky edges from space (web-planet).
- A small repeating weather tile shows as a grid from orbit. InertialRef saw takram's stock map repeat every 90 km.
- From orbit, cloud march steps that grow with distance skip over cumulus. InertialRef had to hold 200 to 300 m steps, which made orbit dearer (22.4 ms) than the ground (15.1 ms).
- takram's port is a tangent fit round one anchor. Past about 2,000 km it draws nothing useful.
- Rivers on a coarse grid look like smears or kilometre-wide canals. Demiurge tried four ways and deleted them. Store rivers as lines or a graph and cut the height function to them.
- Detail that the picture has and the physics does not, or the reverse. Publish the gap and test it.
- A quadtree cache smaller than its working set strobes instead of degrading. InertialRef needed twice the selection limit, because ancestors count too.
- Reusing terrain stamps. Players notice the repeats (Elite).
- Architecture first, look later. InertialRef solved precision and seams and still has plain worlds. Budget look work from the first day.

**Shader and precision traps (InertialRef's records)**
- Never subtract two planetary radii in a shader. At Earth size f32 steps are half a metre and the coastline crawls. Use `(2·a·l + l·l) / (|p| + |a|)`.
- Never take screen derivatives of a planetary position. Mip levels jump at tile edges. Use distance times pixel angle.
- A constant array indexed at run time in WGSL is very slow on Metal: 85 ms against 19 ms for the same noise.
- Metal's `tanh` underflows for tiny arguments. Write your own.
- Dither or noise textures loaded once per material leak memory when every tile has a material.

**Checked in `vendor/three/build`**
- It reports `REVISION = '188dev'`, although `package.json` says `0.187.0-asteria`. Packages pinned to `>=0.187 <0.188`, such as the cloud port, are untested on it.
- `renderer.compute(node, size)` throws for nodes made with `compute(count)`. Use `computeKernel()` (`three.webgpu.js` line 25831). InertialRef lost its terrain to this.
- Scissoring into a render target reads `renderTarget.scissorTest`, not the renderer's flag (line 24639). It matters when baking atlas tiles.
- `TempNode` is deprecated and warns. The cloud port and takram's packages still use it.
- `reversedDepthBuffer` exists (line 22635). It cannot be combined with the logarithmic buffer (line 23433).
- Stock r187 breaks when two `compileAsync` calls overlap (three issue 35315): some objects never draw. Our build sets and restores that state around each item, so it may already be fixed. It needs a short test before we warm several shaders at once.

**Licence traps**
- Cosmos Journeyer is AGPL, but its `terrain-generation` package says Apache-2.0. That package's `erosion.rs` is adapted from a Shadertoy shader marked CC BY-NC-SA 3.0. Treat the whole package as off limits.
- Shadertoy code with no stated licence is CC BY-NC-SA 3.0. Not usable in an MIT repo.
- Johansen's erosion filter, the usual source for cheap gullies, is MPL-2.0 according to InertialRef, who rewrote it from the idea. Do the same.
- InertialRef's and pixel-biosphere's art, sound and planet photos have separate terms. Take code only.
- worldsmith's measured colours need the EOX credit. Its soundtrack is CC BY 4.0.
- Most of the best finds are weeks old, have 0 to 36 stars and were written largely with AI help. The licences are clear, but nothing is battle-tested. Copy with tests, and skim for pasted code.

## 5. Sources and licences

Classes: **USE** (MIT, BSD, Apache, public domain; keep the notice). **CONDITIONS** (extra duties). **INFORMS** (read, do not copy).

| Project | Licence (file opened unless noted) | Class | What we take |
|---|---|---|---|
| InertialRef | Apache-2.0 + NOTICE | USE, keep NOTICE, mark changes | LOD rules, tile baker, drainage graph, seam rules, r187 traps |
| web-planet | MIT | USE | Tile bake, anchor noise, air and cloud structure, tests |
| worldsmith | MIT; some colour data from CC BY 4.0 imagery | USE; CONDITIONS for `real-data.js` | Bake pipeline, hydrology worker, weather systems, colour guide |
| spherecraft | MIT | USE | Ground texture generator, terrain light maps |
| planetgen | MIT or Apache-2.0 | USE | WGSL generation, wind and cloud model |
| procedural-planets (ZyFou) | MIT | USE | Worker simulator, rivers as curves |
| Demiurge | MIT | USE | Cloud placement notes, settled failures |
| hello-terrain | MIT (holder named as Poimandres) | USE | Height queries and readback |
| three-clouds-webgpu | MIT, long third-party list | USE, carry its notices | Volumetric clouds, if the budget allows |
| webgpu-skyscape | MIT; map tiles are not ours | USE code only | Second cloud port, leak note |
| three-geospatial | MIT | USE | Atmosphere |
| terrain-kit, threejs-procedural-planets, simondev's two | MIT | USE | Little |
| False Earth | MIT, README asks for credit, bought model | USE code, credit; not the model | Grass |
| pixel-biosphere | Code MIT, art reserved | USE code only | Consistent zoom levels |
| Proland | C++ BSD-3; shaders GPL-3 | INFORMS for shaders; C++ usable | Producer design only. Copy no shader |
| Bruneton 2017 | BSD-3 | USE | See note 02 |
| bevy_terrain | MIT or Apache-2.0 | USE | Compute refinement |
| libcbt, libleb | MIT or public domain | USE | Only if we go to triangle bisection |
| Solar-System, Geographical-Adventures | MIT | USE | Crater and ocean shaders |
| godot_voxel and Zylann's demos, godot-cuberact-planet, CDLOD (Strugar) | MIT | USE | Reference |
| UnityProceduralPlanets | Unlicense | USE | Slope-weighted upsampling |
| NFSpace | BSD-style | USE | Historical |
| CesiumJS, 3DTilesRendererJS | Apache-2.0 | USE, keep notices | Horizon culling |
| OpenSpace | MIT | USE | - |
| iTowns | MIT and CeCILL-B | USE under MIT | - |
| Gaia Sky | MPL-2.0 | CONDITIONS (copied files stay MPL) | Nothing |
| Cosmos Journeyer | AGPL-3.0; sub-package Apache-2.0 with an NC-SA snippet | INFORMS | Nothing |
| Celestia, FlightGear, Pioneer, Scatterer (KSP) | GPL-2, GPL-2, GPL-3, GPL-3 | INFORMS | Ideas |
| Parallax (KSP, `Gameslinx/Tessellation`) | CC BY-NC-ND 4.0 | INFORMS | Ideas |
| Parallax Continued, EVE clouds (KSP) | No licence file at the root | INFORMS | Ideas |
| large_cbt, hello-worlds, Starseed, Ithra Vael, SpaceEngine-Web, webgpu-landscape-rendering | No licence file | INFORMS | Ideas, timings |
| lagrange (EepyBerry) | "I'm So Tired" no-resale licence | INFORMS | Nothing |
| Space Engineers source | EULA | INFORMS | Nothing |
| Unity Asset Store content, Shadertoy without a stated licence | Store EULA **[mem]**, CC BY-NC-SA 3.0 **[mem]** | INFORMS | Nothing |
| Pinionfall devlogs (Reversed-Z + Infinite Far, Manifold Dual Contouring) | Copyright blog | INFORMS | Reversed-Z + infinite far, split-derived morph bands, hysteresis, speculative pre-gen, single-pass scratch bake |
| mote (`3merillon/mote`) | MIT | USE (ideas) | Procedural GPU Gaussian-splat Earth (29 levels, 60,000 km to 1.4 mm). Requires Chrome/Edge 157+ 64-bit atomics + RTX-class desktop GPU (no Safari/Firefox/M1/mobile), so not a direct fit for Asteria's cross-browser target |
| lightweightvk_ai (`corporateshark/lightweightvk_ai`) | MIT | USE (ideas) | Block-level forest scatter culling (96 m blocks vs view + shadow), trimmed octahedral impostor cards (3-view soft blend), far-cascade shadow caching, Hi-Z/mesh-shader stem+leaf culling (Vulkan 1.3; compute + indirect draw equivalent in WebGPU) |
| GeoloJS (`maxliebscher/GeoloJS`) | MIT | USE (worker templates) | Procedural Three.js rocks, stratified waterfront cliffs and boulders with geological wear. Best used via Web Worker baking 6–8 multi-LOD templates per planet on landing + GPU instancing (exact same architecture as `AsteriaBotany.worker.js`) |
| KSP2, SpaceEngine, Outerra posts; game talks | Copyright | INFORMS | Techniques only |

README and licence file disagreements: False Earth (MIT file, README adds a credit request), pixel-biosphere (README splits code and art, and an `ASSETS.md` backs it), Cosmos Journeyer (AGPL overall, one Apache package), bevy_terrain (GitHub shows only Apache), Pioneer (GPL-3 in README, no top-level file).

**Not settled here**
- I could not watch the two No Man's Sky talks, read KSP2's "Planet Tech" post (the forum refused the request), or open the Infinity: Battlescape journal.
- Looks are judged from still pictures in the repositories, not from running the demos.
- Two other public browser space projects already use the name Asteria: a game called Asteria-7 and a fictional star system in SpaceEngine-Web.
