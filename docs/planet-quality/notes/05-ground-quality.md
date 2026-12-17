# 05. Ground quality: from 3 km down to a footprint

Labels used below. **[code]** read in source. **[paper]** read in the slides, paper or talk transcript. **[est]** my estimate, not measured.
**[memory]** not checked. No GPU work was done for this note, so every M4 figure is [est].

## 1. The answer

1. **Fix the light first.** The ground is drawn outside the HDR pipeline: no antialiasing, no bloom, no AO. The sky fill is nearly as strong as the sun, so everything looks flat. Airless worlds get the same sky fill.
2. **Bake 8 ground layers per planet on the GPU at landing** (1024² colour+height and slope+roughness+openness, 85 MiB, nothing downloaded). Port the generator and ground shader from SphereCraft (MIT).
3. **Blend the best two layers per pixel by height**, project rock from the side, and store each layer's mean colour. Far ground uses the mean, so it matches near ground by construction.
4. **Put stones on every landable world.** Today seven of nine surface types have no scatter at all, and no world has a rock on dry land.
5. **Grass in compute**: 60-90k visible blades, 7 vertices, 16 blades per instance, opaque, no discard.
6. **Three shadow ranges**: 2-3 cascades for objects to 350 m, a terrain sun-and-sky clipmap to 98 km, and cloud shadow from the shared cloud map.
7. **Ambient light from the sky** as 9 SH coefficients, times baked sky openness. No probe GI, no SSGI.
8. **MSAA 4x, not TRAA.** Moving grass and temporal history do not mix, and Apple GPUs make MSAA cheap.
9. **Weather on the ground** (wet, puddles, snow cover, prints) is not in the storm branch. It belongs in this shader, driven by that branch's `sky.rain` and `sky.snow`.
10. **No runtime virtual texture in version 1.** Bake colour and normal into each terrain tile for the far range instead.
11. Lines 1-4 can go into today's `AsteriaTerrain` material. Tile-baked far shading, planet-fixed scatter and displacement wait for the new tile renderer.

## 2. Why it looks basic today (all [code] unless marked)

| Finding | Where | Effect |
|---|---|---|
| Ground has no antialiasing | `new THREE.WebGPURenderer()` at html:2225 has no `antialias`, so `_samples` is 0. `surfaceFrame.draw` calls `renderer.render()` straight to the canvas. Only the orbital pass has `samples: 4`. | Jagged ridges and shimmering leaves |
| Ground gets no bloom or post effect | The `RenderPipeline` output becomes a sky quad (`flightSky`, html:6451). The ground is tone mapped separately on top. | Sun glints and lava do not glow; grading cannot cover sky and ground together |
| Sun to sky ratio is about 1.07 to 1 | `key` 2.2, `fill` 1.45. With the sun at 45 degrees: 2.2 x 0.71 = 1.56 against 1.45. A clear day is roughly 111,000 lux of bright sunlight against 20,000 lux in clear-sky shade ([Daylight table](https://en.wikipedia.org/wiki/Daylight)), so about 4 to 1 on flat ground at 45 degrees. | Flat, shadowless look |
| Airless worlds keep the sky fill | `fill.intensity = lerp(0.12, 1.45, daylight)` ignores `planet.atmosphere`. `AsteriaSky` sets fog to zero, but not the fill. | Moons look like overcast Earth |
| One 256 px grey texture does everything | UV scale gives 15.6 mm per texel (natural) or 11.8 mm (guided). At eye height one pixel covers about 1.8 mm. | Ground is 6-9x magnified mush underfoot |
| About ten reads of that one tile per pixel, plus bump, caustics and ripples | `material.colorNode` | The fetch budget for real layers is already being spent |
| Roughness is a constant 0.91; normals come from one bump scale of 0.22 | same | Sand, rock, ice and mud reflect light alike |
| `createFlora` returns a no-op unless the surface is `earth` or `ocean` | `AsteriaFlora.js` | Nothing on rock, desert, ice, lava and cloud worlds |
| Grass is 3,600 tufts, gone by 34 m, casting no shadow | `AsteriaFlora.js` | A lawn patch that follows the player |
| Tree cells are tangent-plane cells around the entry point | `evaluate(i, j)`, `TREE_STEP` | Trees sit in different places on each visit |
| Terrain is always `transparent: true` with `alphaTest` | `AsteriaTerrain.js` | See trap 1: it blocks AO and defeats Apple's hidden surface removal |

## 3. Findings

### 3.1 How shipped games shade terrain

| Game | Method | Cost and memory (source hardware) |
|---|---|---|
| **Far Cry 5** [paper] | 8-bit material ID map. Each pixel reads 4 neighbouring texels, so 16 texture reads, blended with bilinear weights modified by material height. Cached in a virtual texture, which brings it to 4 reads. Far ground uses the quadtree tile's own colour and normal. Cliffs: full triplanar would be 48 reads, 96 with two scales; stochastic choice cuts it to 12 near and 8 far. | 1.5-2 ms G-buffer terrain; 0.1 ms GPU culling. 32 detail materials resident, about 70 MB |
| **Call of Duty** (Advances 2023) [paper] | One material index and one tint colour per terrain vertex. Random rotation per vertex (16 steps) hides tiling. "Vista UVs" resample the same texture at larger scale far away. | Physical pages from 13x13 (very low) to 42x42 (ultra) of 256 px. 4 to 20 pages composited per frame |
| **Far Cry 4 AVT** [paper] | Adaptive virtual texture, 10 texels per cm | PS4: 0.1 ms static, 0.5-1 ms while moving. 220 MB |
| **Battlefield 3** [paper] | Splats cached at 32 samples per metre, then direct splatting near the camera to reach 500-1000 per metre, limited to 50-100 m | PS3: 10-20 ms uncached, 2.5-3 ms cached |
| **Horizon Zero Dawn** [paper] | GPU placement. Density maps are turned into points by ordered dither thresholds. Layered dithering stops assets of one footprint colliding. | 0.25 ms average, 100,000+ objects. About 4 MB per km² of placement maps |

What this gives Asteria:
- Every engine splits **near = layers, far = baked tile colour**. The tile cache gives us the far half.
- Far Cry 5 tried tessellated displacement and "rejected it due to cost". It used small meshes coloured by the terrain instead.
- Far Cry 5 and Call of Duty both make rocks and grass **sample the terrain's height and colour** near their base. That is why their objects look planted and ours look dropped.

### 3.2 Open ground code that already fits a planet

**SphereCraft** (`AI-Three-D/spherecraft`, MIT, licence file checked) is the best find. Raw WebGPU, quadtree planet a few hundred km in radius.

- `groundMaterials.js` + `groundMaterialGenerator.wgsl.js` [code]: 17 layers made from code. It draws thousands of real blades, leaves, twigs and stones into a tiling relief map from above, then derives slope, openness and colour. The last mips are corrected so a layer's average equals its declared `mean`.
- `groundSurface.wgsl.js` [code]: ranks layers, draws the top two, interlocks them by height, and fades them out before a third takes over. It adds a 4.7x larger, rotated copy to hide repeats, and 3 parallax steps inside 16 m. Rock uses side projections only where rock exists. It also outputs wetness and puddle factors. I count 12-20 reads per near pixel.
- Coordinates repeat at 1/128 of a cube face, a power of two, so they stay exact in 32-bit floats.
- `TerrainLightMap.js` [code]: 4 maps of 256² covering 1.5, 6, 24.6 and 98 km. Each stores sun visibility (22 steps) and sky openness (8 directions x 12 steps). One map is refreshed per frame.
- Grass comment [code]: 16 blades per instance cut the far band from 1.9 ms to 0.8 ms on an M1 Pro.
- **Memory warning** [code]: its own profile on an M1 Pro measured 2.2 GiB of WebGPU allocations. Terrain arrays were 1,099 MiB and ground materials 235 MiB. Copy the methods, not the pool sizes.

**false-earth** (`momentchan/false-earth`, MIT) [code]: compute grass in three.js TSL. It has indirect draws, 3 LODs (15, 5 and 2 segments), Voronoi clumps, wind and player push. It uses 1,048,576 candidates in an 80 m square. Closest starting point for grass in our renderer.

**planet-explorer** (`onimusya/planet-explorer`, **no licence, informs only**): best published per-pass numbers for this kind of scene. RTX 3060 laptop, 1080p [README]: main pass 4.3-7.5 ms, four 2048² cascades 0.3-1.6 ms, clouds 0.9-2.3 ms, post 0.8 ms, total 7.7-11.1 ms. That GPU has roughly 2.5x an M4's theoretical compute [memory], so **the same frame would miss 60 fps on an M4**. Our stack has to be leaner than that one.

### 3.3 Where the layer textures come from

| Option | Size | Verdict |
|---|---|---|
| Baked in compute or a render pass | 0 bytes to download; under 1 s at landing [est] | **Recommended.** Colours follow each planet's palette, so alien worlds work too |
| `generateGroundMaps()` in ProcThreeTree (MIT) | 0 bytes. 6 soils, CPU, plain typed arrays [code] | Quick first step in a worker. Softer than SphereCraft's |
| Poly Haven (CC0) | `aerial_rocks_02` at 1K JPG: 768 + 1150 + 206 + 108 KB = 2.2 MB per material (from their file API) | Fallback for hero rock. Their terms forbid scraping, so host our own copies |
| ambientCG (CC0) | `Rock030`: 9.2 MB for the 1K JPG zip | Same use |

### 3.4 Hiding repetition

| Method | Reads per map | Licence | Use |
|---|---|---|---|
| Heitz and Neyret 2018, Burley 2019, histogram preserving | 3 + table lookups | Papers: informs | Needs a preprocessed texture. Good for noise, worse for structured ground |
| Mikkelsen hex tiling 2022 | 3, no preprocessing | **MIT** (checked). `hextiling_rws.h` keeps precision far from the origin | Sand, snow and regolith, where one layer fills the view |
| Larger rotated copy | +1 | MIT (SphereCraft) | **Default** |
| Variant tiles sharing one border | +0 | MIT (SphereCraft `groundLie`) | Wide masks and cliffs |
| Inigo Quilez's articles | 2-4 [memory] | Pages would not load for me; licence not confirmed | Skip |

Tripling reads on two layers and two maps means 12 reads just to hide tiling. The rotated copy plus real biome variation does most of the job for one.

### 3.5 Projection on cliffs

- three's `triplanarTexture` [code] is 3 reads per map, **colour only**. It does not handle array layers, explicit gradients or normals. Do not use it here.
- Biplanar uses 2 reads and needs explicit gradients.
- Recommended: choose the strongest side with a ragged, noise-broken border for wide cliff detail (1 read). Blend up to three sides only for the fine rock layer, where rock weight is above 2%.

### 3.6 Relief close up

- **Parallax with 3 steps inside 16 m** costs 3 reads and is enough for pebbles and clods. It cannot change the silhouette.
- **Real geometry** must carry anything above about 5 cm: stones, plus a mesh spacing of 12.5 cm near the feet. Today it is 0.5 m.
- Full parallax occlusion (13+ steps) is not worth it on a whole ground plane.
- **Prints and tracks**: a window of 1024² at 2 cm (20 m, `rg8`, 2 MiB) that wraps around the player. Stamps push the surface down and raise a rim. The shader uses it as height for normals, parallax and mesh. Keep the last 512 prints in a list so they survive leaving the window. Ghost of Yotei uses a displacement buffer in the same way ([PlayStation Blog](https://blog.playstation.com/?p=411201)).

### 3.7 Grass

Ghost of Tsushima, from the talk transcript [paper]:
- Considers just over 1 million blades, draws about 83,000, 2.5 ms on PS4.
- 15 vertices near and 7 far. Distant tiles are twice as wide with the same blade count, so 3 of 4 blades fade out first.
- Cheap tricks that matter: Voronoi clumps share height and facing, normals tilt outward, blades seen edge-on are thickened, and distant normals blend to the clump's normal while gloss drops.
- Occlusion culling brought only a small gain.
- Grass did **not** write motion vectors and was a "poor target" for temporal effects.
- Shadows come from a raised, dithered terrain proxy plus short screen-space shadows.

### 3.8 Distant forest that matches near trees

- The rule is the same as for soil: **store the species' mean colour and use it in the terrain**. ProcThreeTree's planet demo does this with `canopyAvgCol` [code].
- One density value per tile texel must drive four things: tree spawning, terrain tint, AO under trees and canopy roughness.
- ProcThreeTree (MIT) has 1,362 plants, 25 rocks, mesh LODs, octahedral impostors and `threejs-tree-gen/webgpu`. The WebGPU file covers materials, wind and forests [code]. **Its impostor baker targets the WebGL renderer**, so bake impostors offline or port it.
- It does not stream over a planet by itself. `planForest` places a finite stand. Its `million-tree-forest` example has the camera-following grids: 156² cells of 26 m to 2.4 km, and 128² cells of 280 m to 26 km [code].

### 3.9 Shadows

| Option | Cost | Verdict |
|---|---|---|
| `CSMShadowNode`, 3 x 2048² | +2.8 to +3.2 ms on an Intel Xe-LPG laptop GPU; +1.9 to +2.2 ms on an RTX 5060. 1600x900, MSAA, three r186 ([Sundial README](https://github.com/increasinglyHuman/poqpoq-sundial)) | **Version 1**, with 2 cascades plus a slow third |
| Sundial paged shadows (MIT) | +2.4 to +2.7 ms in the same Intel test | Later. 128 MiB of pages. Peer range is r186-r187 and it uses renderer internals; we are on r188dev |
| `VirtualShadowNode` (the owner's three.js fork) | Not measured | Fits our pinned build. Cached pages suit a static forest. Needs opaque casters, so leaf cutouts must be solved first |
| Terrain sun-and-sky clipmap | 0.1-0.3 ms [est], 6 MiB | **Version 1.** Mountain shadows across valleys at 98 km; no shadow map can do that |

### 3.10 Ambient light and AO

- **Sky SH**: project the atmosphere's sky view into 9 coefficients in compute. planet-explorer does this inside a 0.20-0.27 ms pass that also holds two atmosphere LUTs and all culling.
- **Bounce**: take the lower hemisphere's colour from the tile's mean ground colour. Today it is a fixed brown.
- **AO, cheapest first**: texture openness (free, already in the layer), sky openness from the clipmap, a dark blob under trees and rocks, then optional half-resolution GTAO.
- **GTAO**: XeGTAO High costs 2.39 ms at 1080p on an Intel i7-1195G7 and 0.56 ms on an RTX 2060 ([README](https://github.com/GameTechDev/XeGTAO)). Add it only if it wins a side-by-side.
- **Probe GI, SSGI**: not worth it outdoors. Sky SH plus bounce carries the look.

### 3.11 Antialiasing

| | MSAA 4x | TRAA or TAAU |
|---|---|---|
| Ridges and blades | Good | Good when still |
| Moving grass | Good | Smears without per-blade motion vectors |
| Leaf cutouts | Needs `alphaToCoverage` (present in the build) | Good |
| Cost on Apple | Low. Apple calls it "really efficient when used correctly" because samples can stay in tile memory ([WWDC20](https://developer.apple.com/videos/play/wwdc2020/10632/)) | Extra pass plus motion vectors everywhere |

Chrome 146 shipped transient attachments, and the pinned three uses them when `storeMultisampledColorBuffer` is false [code]. **Choose MSAA.** Let clouds keep their own temporal history. Control specular shimmer by raising roughness in the mips.

### 3.12 Exposure and tone mapping

- The current ACES fit works per channel. Polyphony's slides note that per-channel mapping "can cause hue twist" [paper]. That hurts sunsets and lava most.
- **AgX** is in the build and is a one-line test.
- **GT7** is an MIT C++ sample (checked) that blends a hue-preserving and a per-channel curve. It ports to about 120 lines of TSL [est].
- **Khronos Neutral** was designed for product colour accuracy. Skip it.
- **Auto exposure**: 128-bin histogram, metered between the 50th and 95th percentiles, **correct only half the difference**, clamp to about -1.5 to +3.5 EV. These values come from planet-explorer's README. Half correction keeps caves dark and snow bright.
- **Local tone mapping** by exposure fusion: Wronski estimates under 1 ms on older consoles but did not profile it. His demo code is public domain. Version 2.
- **Grading**: one small `cdl()` per biome. It is already in TSL.

### 3.13 Wetness, snow, sparkle and regolith

- **Wet surfaces** (Lagarde, [blog](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/)): `f = lerp(1, 0.2, porosity)`, then `albedo *= lerp(1, f, wet)` and `gloss = lerp(1, gloss, lerp(1, f, 0.5 * wet))`. He advises drying in about a minute, not in real time.
- **Puddles**: raise a water level through the layer's height channel where slope is under 1% and the wide mask says hollow. Flat normal, roughness 0.05.
- **Snow cover**: grow with time, shed above about 35 degrees, fill layer hollows first. `sky.snow` is the input.
- **Sparkle** on snow, ice and sand: a hashed world cell, lit by a tight highlight, faded once the cell is under a pixel. Physically based glints (Deliot and Belcour) added about 6 ms at 4K on a 35 W RTX 4070 laptop GPU in Kneiphof's comparison table. Too expensive.
- **Regolith**: use `BRDF_EON`, the rough diffuse model already in the pinned build (`MeshPhysicalNodeMaterial.diffuseRoughnessNode`; today's terrain uses the Standard material). Multiply by `1 + B0 / (1 + tan(g/2)/h)`, where g is the sun-surface-eye angle and h is 0.02-0.08 rad ([lunar dust review](https://arxiv.org/pdf/2511.08503)). This gives the bright halo around your own shadow. Start with B0 near 1 and tune by eye.

### 3.14 Cheap tricks, best value first

1. Correct sun-to-sky ratio. No cost.
2. Aerial perspective and valley fog (the atmosphere note owns these).
3. Cloud shadows drifting over the land. One read.
4. Wide colour variation at 16 m, 256 m and 8 km. Two or three reads.
5. Landing with the sun at 15-35 degrees by default.
6. Scale cues: stones from 2 cm to 20 m, trees of believable height, birds.
7. One wind field shared by grass, leaves, dust, rain and water.
8. Dust, pollen, embers or ice crystals: 4-8k particles near the eye. planet-explorer measured 0.02 ms.

## 4. Recommended design

### 4.1 What the tile cache must supply (request to the LOD and world-generation work)

| Channel | Format | Use |
|---|---|---|
| Height | `r32float` or `r16` with tile range | Mesh, contact, terrain light |
| Normal from a finer height | `rg8snorm` | Shading beyond the mesh resolution |
| Material families (organic, mineral, soil, cold) | `rgba8unorm` | Layer ranking |
| Climate (temperature, moisture, rock type, flow or deposition) | `rgba8unorm` | Palette, wetness, river beds, scree |
| Forest and grass density | `rg8unorm` | Spawning, tint, AO |
| Baked far colour + roughness | `rgba8unorm` 128² | Shading past 150 m, from the same layer means |

For 512 tiles of 128², baked colour plus normal costs about 85 MiB with mips. The normal slot there is four bytes; `rg8snorm` cuts it to 64 MiB.
**The colour in the orbital map must come from these same layer means.** That is what makes space and ground agree.

### 4.2 Ground material

| Item | Value |
|---|---|
| Layers per planet | 8, baked at landing |
| `groundAlbedo` array | 1024² x 8, `rgba8unorm-srgb`, height in alpha, full mips: 42.7 MiB |
| `groundSurface` array | 1024² x 8, `rgba8unorm`: slope xy, roughness, openness: 42.7 MiB |
| Wide masks | 5 layers of 512²: mosaic x2, cliff x2, fields: 6.7 MiB |
| Tile period | 2.2-3.2 m, so 2.1-3.1 mm per texel against 1.8 mm per pixel at eye height |
| Low tier | 512² layers: 21 MiB |
| Range | Parallax to 16 m, layers to 150 m, baked tile colour and wide masks beyond |
| Reads per pixel | 12-20 near, 4-6 far |
| Sampler | Anisotropy 4 on layers, 2 on masks |

### 4.3 Scatter (pure function of planet, face, level and cell)

| Class | Cell | Reach | Triangles | Visible [est] |
|---|---|---|---|---|
| Pebbles | 0.5 m | 18 m | 20-40 | 3k |
| Stones | 2 m | 80 m | 80-150 | 3k |
| Boulders | 12 m | 1.2 km | 80-600 | 4k |
| Outcrops | 96 m | 8 km | 300-2,000 | 1k |
| Grass | 2 m patches | 120 m | 5 | 60-90k blades |
| Trees, mesh | 14 m | 250 m | 600-5,000 | 400 |
| Trees, impostor | 26 m | 2.5 km | 2 | 10k |
| Canopy tint | tile | horizon | 0 | none |

- Each cell hashes integers to a jitter, a yaw, a scale and a **threshold**. An object exists when density is above its threshold. Thinning at a distance only raises the bar, so nothing moves or swaps. This is Horizon's dither idea with the existing `hash(seed, i, j, salt)`.
- One compute pass per class: hash, read the tile, test density and frustum, append to an indirect draw. Skip Hi-Z in version 1. Apple's hidden surface removal already avoids shading covered opaque pixels.
- Stones use **the same rock-layer shader function** and planet coordinates as the ground. The lowest 15% of each stone blends to ground colour.
- Grass roots take the ground layer's mean colour, so blades fade into matching soil.

### 4.4 Light

| Part | Setting |
|---|---|
| Sun to sky, flat ground, sun at 45 degrees | 4 to 1. For example `key` 3.6, `fill` 0.6 until the sky SH lands |
| Airless worlds | Sky fill 0, bounce about 5% of sun times ground colour |
| Cascades | 2048² to 40 m (about 5 cm per texel), 2048² to 350 m. Optional 1024² to 1.5 km, refreshed every 8th frame |
| Terrain light | 4 x 256², about 6 MiB, one map per frame |
| Sky SH | 9 coefficients, every frame |
| Post | MSAA 4x resolve, bloom, exposure, tone map, biome grade in one HDR chain |

### 4.5 Frame budget at 1920x1200 on an M4 (all [est]; measure before trusting)

| Pass | ms |
|---|---|
| Terrain shading, full screen | 2.5-4.0 |
| Grass, including compute | 1.5-2.5 |
| Stones and trees | 1.5-2.5 |
| Shadow cascades | 1.5-2.5 |
| Terrain light, sky SH, scatter compute | 0.4-0.8 |
| Bloom, exposure, tone map | 0.6-1.0 |
| **Ground total** | **8-13** |
| Left for sky, clouds and water | 3-8 |

The top of both ranges does not fit in 16.7 ms. Build the resolution governor early: drop 5% when GPU time passes 14.5 ms, and recover below 11.5 ms. A fanless MacBook Air also slows as it warms [memory].
GPU memory for everything in this note: about 190-230 MiB at 1024² layers.

### 4.6 What each surface type needs

| Type | Layers | Scatter | Signature effect |
|---|---|---|---|
| **earth** | Grass, dry grass, forest floor, dirt, gravel, rock, sand, snow | Grass, trees, stones, logs | Canopy tint, wet shore, puddles |
| **ocean** | Sand, wet sand, basalt, shell gravel, grass, forest floor, rock, reef rock | Palms, driftwood, beach stones | Swash line, black or white sand by rock type |
| **desert** | Ripple sand, coarse sand, pebble pavement, cracked clay, rock, scree | Pebbles, boulders, dry shrubs | Ripples aligned to wind, blown sand, sparkle, strata on mesas |
| **rock** (airless) | Fine regolith, clumpy regolith, ejecta gravel, rock, dust-filled crater | Boulders with dust skirts, small craters | Opposition halo, black shadows, lasting footprints |
| **ice** | Wind-packed snow, fresh snow, blue ice, dirty ice, frost, rock | Ice blocks, pressure ridges, few stones | Sparkle, cracks with parallax depth, blue transmission tint |
| **lava** | Ropy basalt, broken clinker, ash, glassy crust, sulphur, rock | Spatter, slabs, vents | Glow only in the cracks of the layer height, heat haze, embers |
| **cloud** (Venus-like) | Platy basalt, weathered slabs, dust, gravel | Flat slabs | Orange diffuse light, no sun shadow, dense haze |
| **gas, neptune** | Not landable (`canLand`) | None | Owned by the atmosphere note |

Two cautions:
- Lava glow today is a smooth noise blob with no link to relief. Drive it from layer height so it sits **in** the cracks.
- Sand ripples are in the layer texture. **Dunes must be terrain height**, so they belong to world generation.

### 4.7 Water edges

`AsteriaWater` already has shore foam, depth fade, analytic sky reflection and Snell's window [code]. Missing pieces:
1. **Wet sand**: a band from the waterline up to about 0.6 m, porosity darkening, roughness 0.9 to 0.25. This is in the terrain shader and can go in now.
2. **Refraction** from the opaque colour and depth (`viewportSharedTexture`), with absorption along the true path.
3. **SSR** with sky fallback. `SSRNode` exists upstream. planet-explorer uses 28 steps. Version 2.

### 4.8 Order of work (AI working time, excluding GPU queue waits)

| Step | Touches | Time | Waits for tiles? |
|---|---|---|---|
| A. One HDR ground pass, MSAA, bloom; sun-to-sky ratio; airless fill; opaque terrain below 17 km | `AsteriaFlight.js` (`surfaceFrame`, `draw`), html:2225, html:6451 | 60-90 min | No |
| B. `AsteriaGround.js`: bake layers, height blend, side rock, wet, puddles and snow inputs | `AsteriaTerrain.js` colour, normal and roughness nodes | 2-3 h | No. Uses today's elevation, normal and climate |
| C. `AsteriaScatter.js`: stones on all landable worlds | New. Planet-fixed cells from the start | 60-90 min | No, but height must come from the CPU function until tiles exist |
| D. Cascades | `key.shadow.shadowNode` | 30-45 min | No |
| E. Compute grass | Replaces `rebuildGrass` | 2 h | **Yes**, needs height on the GPU |
| F. Terrain light clipmap | New | 60-90 min | **Yes** |
| G. Baked far tile colour, canopy tint, forest density | Tile generator | 60-90 min | **Yes** |
| H. Sky SH, exposure, AgX or GT7, biome grade | With the atmosphere work | 60-90 min | No |
| I. Prints and tracks | `AsteriaGround.js`, `AsteriaPilot.js` | 60 min | Displacement yes, shading no |

With three agents, A to D take about 3 hours of wall time. A goes first and alone, because every other look is judged through it.

### 4.9 Already covered elsewhere, so do not repeat

- **`claude/allweather-storms`** (read in its worktree): falling rain and snow, splashes, shelter, rings on water, lightning on water and sky fill. `AsteriaTerrain.js` is **not** changed there. No ground wetness, puddles or snow cover. It exposes `sky.rain`, `sky.snow` and `sky.storm`.
- **`claude/rivers-and-sun`**: not on this Mac or on GitHub, so I relied on the brief. It owns river carving, sun direction and the per-planet plant list. Step B must wait for its terrain edits or be merged after them.
- **CreatureJS**: needs only the print stamping function from step I.

## 5. Traps and failure modes

1. **Transparent terrain silently disables AO.** The pinned build skips `builtinAOContext`, `builtinIndirectDiffuseContext` and `builtinIndirectSpecularContext` when `material.transparent` is true [code]. Terrain always is.
2. **Discard and blending defeat hidden surface removal.** Apple says to draw opaque first, then discard, then translucent. A full-screen terrain material with `alphaTest` is the worst case. Draw blades and pebbles as plain opaque geometry.
3. **Skip a depth prepass done only for speed.** Apple's advice is that hidden surface removal serves the same purpose without the second geometry pass.
4. **Changing `transparent` at run time recompiles the pipeline** and will hitch. Build both materials up front.
5. **CSM needs care here** [code]. Call `updateFrustums()` whenever near, far, aspect or field of view changes. Asteria changes near and far every frame. Set `maxFar` near 350, or the splits are computed against a 480 km far plane. Never call it before the first render: the pinned version fails if its frustum does not exist yet.
6. **`LightProbe` is gone in r188.** Use `getShIrradianceAt` (exported) in a small custom light node.
7. **Default device limits apply.** The renderer passes no `requiredLimits`, so assume 16 sampled textures per stage and 256 array layers. Use texture arrays, and count shadow maps against the 16.
8. **Float precision.** Absolute coordinates on a 6,371 km planet break millimetre texels. Use tile-local coordinates that wrap at a power-of-two share of the cube face.
9. **Branches need explicit gradients.** Compute gradients first, then use `textureSampleGrad` inside layer branches, or seams appear at layer borders.
10. **Normal maps must come from a tiling height field.** Mikkelsen's README warns that others show a visible tilt when rotated. Baked layers satisfy this.
11. **Storage textures cannot be sRGB.** Write `rgba8unorm`, then copy to an sRGB texture, as SphereCraft does.
12. **Every layer needs a true mean.** Forget it and the ground changes colour at 150 m.
13. **Changing tone mapping affects every galaxy and star view.** Apply it behind a planet-only switch until the orbit views are checked.
14. **Firefox and Safari**: transient attachments are optional. MSAA still works, but uses more bandwidth and memory.

### Addons: what is here and what to copy

Asteria ships only `BloomNode`, `LightBins`, `ManyLights`, `ProgressiveLights` and `ImprovedNoise`.
`vendor/three/build/three.webgpu.js` is **byte-identical** to commit `b4f1ce7` of the owner's three.js fork, which is cloned at `~/Documents/GitHub/three.js`. Copy addons from that commit.
I checked the imports of 42 addons, including every file below, against the vendored build and found none missing. That proves they will load, not that they look right.

| Need | File under `examples/jsm/` | Origin |
|---|---|---|
| Cascades | `csm/CSMShadowNode.js`, `csm/CSMFrustum.js` | Upstream, MIT |
| AO | `tsl/display/GTAONode.js` | Upstream, MIT |
| Temporal AA and upscaling | `tsl/display/TRAANode.js`, `TAAUNode.js`, `FSR1Node.js` + `tsl/utils/TAAUtils.js`, `utils/Reprojection.js`, `math/Halton.js` | Upstream, MIT |
| Reflections, GI, contact shadows | `SSRNode.js`, `SSGINode.js`, `SSSNode.js` in `tsl/display/` | Upstream, MIT |
| Cached shadow pages, virtual texture | `tsl/shadows/VirtualShadowNode.js`, `textures/VirtualTexture.js` | The fork, MIT |
| Impostors | `objects/Impostor.js`, `utils/ImpostorAtlas.js` | Upstream, MIT |

Already in the build: AgX, Neutral and ACES tone mapping, storage array textures, `textureStore`, indirect draws and dispatches, `bumpMap`, `BRDF_EON`, `ExternalTexture` (wraps a raw GPU texture), `alphaToCoverage`, transient MSAA attachments.

## 6. Questions only a prototype can settle

1. Does the layer shader hold 4 ms on an M4 at 1920x1200 with MSAA? This decides the low tier.
2. Can SphereCraft's generator run on `renderer.backend.device` and be wrapped with `ExternalTexture` as an array with mips? If not, port it to three's render targets.
3. AgX or GT7 on three scenes: ocean sunset, lava at night, snow at noon.
4. Does half-resolution GTAO add anything once openness and sky visibility are in?
5. How many blades make a meadow look full at 65 degrees field of view: 60k or 120k?
6. How do leaf cutouts look with `alphaToCoverage` against the current hard cutoff?

## 7. Sources

Class: **D** use directly, **A** attribution or conditions, **I** informs only.

| Source | Class | What we take |
|---|---|---|
| [SphereCraft](https://github.com/AI-Three-D/spherecraft) | D, MIT (checked) | Layer generator, ground shader, terrain light clipmap, grass batching |
| [false-earth](https://github.com/momentchan/false-earth) | D, MIT (checked) | TSL compute grass with indirect draws |
| [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) | D, MIT (checked) | Plants, rocks, soils, far forest tint |
| [hextile-demo](https://github.com/mmikk/hextile-demo), [paper](https://jcgt.org/published/0011/03/05/) | D, MIT (checked) | Hex tiling for single-layer ground |
| [Sundial](https://github.com/increasinglyHuman/poqpoq-sundial) | D, MIT (checked) | CSM timings; later option |
| [three.js](https://github.com/mrdoob/three.js) and the owner's fork | D, MIT | Addons above |
| [GT7 tone mapping sample](https://blog.selfshadow.com/publications/s2025-shading-course/pdi/supplemental/gt7_tone_mapping.cpp) | D, MIT (in file) | Tone curve |
| [XeGTAO](https://github.com/GameTechDev/XeGTAO) | D, MIT (stated in README) | GTAO timings |
| [GodotGrass](https://github.com/2Retr0/GodotGrass) | D, MIT (checked) | Cross-check on blade shape |
| [ambientCG](https://docs.ambientcg.com/license/), [Poly Haven](https://polyhaven.com/license) | D, CC0 | Fallback materials |
| [planet-explorer](https://github.com/onimusya/planet-explorer) | I, no licence | Per-pass timings, exposure settings |
| [Terrain Rendering in Far Cry 5](https://media.gdcvault.com/gdc2018/presentations/TerrainRenderingFarCry5.pdf) | I | Read counts, cliff shading, objects that sample terrain |
| [Large Scale Terrain Rendering, Call of Duty](https://advances.realtimerendering.com/s2023/Etienne%28ATVI%29-Large%20Scale%20Terrain%20Rendering%20with%20notes%20%28Advances%202023%29.pdf) | I | Material per vertex, tile hiding, page budgets |
| [Adaptive Virtual Texture, Far Cry 4](https://media.gdcvault.com/gdc2015/presentations/Chen_Ka_AdaptiveVirtualTexture.pdf) | I | Virtual texture cost and memory |
| [Terrain in Battlefield 3](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/gdc12-terrain-in-battlefield3.pdf) | I | Near and far split |
| [Placement in Horizon Zero Dawn](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf) | I | Dither placement |
| [Procedural Grass in Ghost of Tsushima](https://www.youtube.com/watch?v=Ibe1JBF5i5Y) | I | Grass numbers (read as a transcript) |
| [Burley 2019](https://www.jcgt.org/published/0008/04/02/) | I | Histogram blending trade-offs |
| [Area-light glints, 2024](https://arxiv.org/abs/2408.13611) | I, repo has no licence file | Glint cost |
| [Exposure fusion, Wronski](https://bartwronski.com/2022/02/28/exposure-fusion-local-tonemapping-for-real-time-rendering/) | D, public domain (stated in post) | Local tone mapping |
| [Chrome 146 WebGPU notes](https://developer.chrome.com/blog/new-in-webgpu-146) | I | Transient attachments |

**Not read.** The Witcher 3 landscape talk (no public slides found), Ghost Recon Wildlands (members only; Far Cry 5 credits it for its shading), "Samurai Landscapes" and Journey's sand talk (pages only). Nothing above relies on them.
