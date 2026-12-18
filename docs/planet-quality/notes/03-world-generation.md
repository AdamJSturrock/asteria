# 03. World generation

What a generated planet should be, how to build it in a few seconds from a seed, and nine recipes.
Labels: [READ] = I read the code or paper. [MEASURED] = I timed or sampled it here. [BLURB] = abstract, readme or search
result only. [MEMORY] = general knowledge, check before relying on it. [ESTIMATE] = arithmetic, not timed.

> **Decided later by the plan:** tiles use a direct height function, not the parent chain in section 3.3, and contact uses the JavaScript twin, not read-back (21.8 ms measured). The global map is still baked on the GPU and read back once. See the plan, section 2.3.

## 1. The answer

1. Stop painting noise. Simulate a small planet once (plates, sea level, winds, rain, rivers), then add detail to it.
2. Do not write this from zero. **Worldsmith** (MIT) already does the whole global stage in the browser, for every one of our
   nine types, and its pictures from orbit are close to satellite photos. Port it from GLSL to WGSL, with **planetgen** (also MIT, already WGSL) as a donor.
3. Global stage: a cube-sphere of 6 x 256 x 256 cells (39 km each at Earth size) in a Web Worker. My own plain-JS version of
   these steps took 1.0 s on an M4 [MEASURED]. A GPU bake then writes 6 x 1024 x 1024 maps, 9.8 km per texel.
4. Worldsmith stops at about 510 km altitude. Below that we add the missing part: a **tile chain**. Each quadtree tile is its
   parent, upsampled, plus one new band of detail. That is one function of (seed, direction, level), so nothing is swapped.
5. Rivers come from the global drainage graph as line segments with height, flow and width. Local terrain is carved to them.
   The river seen from orbit is then the same object as the river beside the ship.
6. Space and ground share one climate-to-colour table per planet. Today they share only a 130 km texel.
7. Learned terrain cannot ship here: the best open model is 1.1 GB. Real height tiles are useful for tuning and close detail, not
   for mountains, because they repeat and cannot join our rivers.
8. `planetsFor` does not change. Same address, same kind, size, orbit, temperature. Only the surface painter is replaced.

## 2. Findings

### 2.1 What we have now [READ]

- `planetsFor` (html:5815) is a good deterministic system generator. It uses one random stream in a fixed order.
- `planetTexture` (html:5954) uses a separate stream, from `planet.seed` and the index. So the painter can be replaced freely.
- `alien()` sums four value-noise octaves and one grit octave into `terrain`. Earth, ocean, lava, ice, rock and desert all
  colour that same field. Nothing knows about plates, climate, wind or water.
- Cloud is baked into the albedo, then unmixed again by `AsteriaGeography.decode`. This loses colour under cloud.
- Craters (270) are stamped in longitude and latitude on rock and desert only, at sizes tied to map height.
- Ring geometry runs from 1.22 to 2.25 planet radii (html:7443).

### 2.2 Worldsmith: the code to start from [READ]

Source: https://github.com/ovidiuvio/worldsmith, MIT, raw WebGL2 and plain JS, no dependencies. 101 world types.

- `hydrology.js` (703 lines, worker): sea level from an area-weighted quantile; temperature; three-cell winds bent by eddies;
  moisture carried upwind-to-downwind with rain shadow; priority-flood; steepest descent; implicit stream-power erosion
  (14 iterations); lakes; rivers as segments `[a.xyz, b.xyz, widthA, widthB]`. Grid is 256 per face on High, climate 128.
- `shaders-elevation.js` (2,318 lines): CPU layout on a 96-per-face grid (cratons, signed distance to coast, 13 to 20 plates with
  angular velocity, convergent/divergent/transform distances, hotspot chains), then GLSL for continents, shelves, ranges, trenches, rifts,
  old orogens, volcanoes, craters, maria, ice shells, nitrogen convection, rift canyons, mesas, lava, gullies, glaciers, dunes,
  salt flats, atolls, lakes, rivers and sea ice. Every noise octave fades out by pixel footprint, so it is already LOD-aware.
- `shaders-surface.js` (1,131 lines): biome colour from temperature, moisture, slope, height, flow and soil province.
- `tiled.js` (727 lines): bakes any window of a virtual cube face up to 32,768 texels (305 m per texel at Earth size). This
  proves that the same function can feed quadtree tiles down to our level 7.
- `gas/bake.js` (1,108 lines): a divergence-free velocity cube, then each texel is traced backwards through it (132 steps on High).
- Quality: 1024 faces on High. The author's target is a High bake in about 3 s on an **M4 Max** [BLURB, a target, not a timing].
  Our base M4 has a quarter of that GPU. Expect the GPU part to be several times slower until we measure it.
- Limits: camera stops at 1.08 radii. No walkable ground, no collision height.
- Licence traps: `real-data.js` holds colours measured from EOxCloudless 2016 (CC BY 4.0, notice needed), so skip that file. Its
  `phacelle` function is its own 27-cell 3D version of Rune Skovbo Johansen's idea, but CREDITS.md does not name him. Credit him.

Two more projects settle open points [READ]:

- **planetgen** (El1xio, MIT or Apache-2.0, Rust and wgpu). `generate.wgsl` (2,061 lines) is WGSL compute that writes a 6-layer `texture_storage_2d_array<r32float>`. It covers plates,
  craters, volcanoes, cracks, ice lines, sea ice, dunes, gas bands and storms, and has a patch mode for zoomed windows. Rivers are drained on the CPU, then read as a cube map. Its gullies
  use 8 corner cells instead of 27. From orbit it looks very good, though its greens are more saturated and its clouds are cottony next to Worldsmith's. Comments are in English, docs in French.
- **InertialRef** (jonjaques, Apache-2.0 with NOTICE), ADR 0043: **the river design we need, already working**. One drainage graph per planet, 6 x 64 x 64 jittered nodes, built on the CPU in 50 to
  110 ms (Node, M-series, author's figure), about 4.4 MB. The height function cuts to the graph's floors at any zoom, on CPU and GPU alike. It rejected erosion simulation per tile because
  "a grid pass on a patch's own samples is a different function at every level". It has no tributaries below its grid and lists that as future work.

### 2.3 Plates and continents

| Source | How | Cost | Verdict |
|---|---|---|---|
| Cortial et al. 2019 [READ] | 500k Fibonacci samples, real plate motion, subduction, collision, rifting, 2 Myr steps, then amplification from SRTM samples | 0.19 s a step at 60k points, 1.90 s at 500k, plus 13.1 s for each new-crust event (i7-6700K). "a few hundreds iteration" | Too slow for us. The shape rules are useful |
| Cortial user study [READ] | 24 people, 6 pairs: 97 votes for tectonic planets, 47 for noise | | **Plates beat noise, p < 0.4%** |
| Red Blob 1843 [READ] | random flood-fill plates, one motion vector each, distance fields to mountain, coast and ocean seeds | very cheap | Apache-2.0. Author lists its own bugs and weak mountains |
| Experilous (Gainey) | plate boundary pressure and shear pick a height profile; air, heat and moisture flow | | Archive unreachable for me. Use only through Red Blob |
| ZyFou ProceduralPlanets [READ part] | rigid plates carry rasters, subduct, rift, over hundreds of Myr, in JS | not timed | MIT. A possible later upgrade to the layout step |
| World Orogen [READ docs] | closed-form "past", 40k-cell sim, climate, rivers, ice, in the browser "in seconds" | | GPL-3.0. Do not copy. Best proof that the idea works on the web |
| PlaTec, WorldEngine, tectonics.js, Undiscovered Worlds | flat-map or long simulations | seconds to minutes [MEMORY] | LGPL, MIT, CC BY, GPL. Nothing we need |
| Gleba | closed program | | No source. Informs only |

Choice: **instant plates** (Worldsmith's layout). A 250 Myr simulation looks a little better and costs 10 to 100 times more.

### 2.4 Erosion and drainage

- **Stream power, implicit** (Braun and Willett 2013; Cordonnier 2016). Visit cells from the mouth upstream and solve
  `h = (h + uplift + f*h_receiver) / (1 + f)`, `f = K*sqrt(area)/length`. It is stable at any step size and costs O(n).
- **Priority-flood** (Barnes 2014) fills hollows so every cell drains. A bucket queue makes it almost O(n). The paper is free to use;
  its reference repository has no licence, so write our own or use Worldsmith's.
- **FastFlow** (Jain et al. 2024) [READ]: GPU routing in O(log n). 512 x 512: 10 implicit iterations in 0.1 s on an RTX A6000, against 2.6 s on
  the CPU. We do not need it: our graph is small, and a CPU graph is the same on every machine (see section 4).
- **Schott 2023 and 2024** [READ shaders]: both repositories are MIT. GLSL compute for stream power, thermal and deposition, with
  x2 upsampling between passes. Its preset runs 3000 + 600 + 2000 passes at 256, then 1500 + 1000 + 700 at 512, and so on to 2048. Great
  look, far too many passes for a live tile, and results depend on the tile border. Use it offline to make reference pictures.
- **GPU-Gang WebGPU-Erosion-Simulation** (BSD-3): a WebGPU port of Schott 2023. Useful WGSL reference.
- **Cortial 2020, "Real-Time Hyper-Amplification of Planets"** [BLURB; the PDF sits behind a bot check]: subdivision with rules that
  keep rivers and valleys through the levels, on the GPU. This is the published basis for our tile chain.
- **Rune Skovbo Johansen's erosion filter** (March 2026) [READ the post and a C# port]. A pure function of position, height and slope. Each
  octave draws stripes down the slope with "Phacelle" noise (4 x 4 cells, 16 cos/sin/exp per octave), then bends the slope so
  that smaller gullies branch off. Returns height, slope and a ridge map that marks creases.
  Licence: **MPL-2.0**. File-level copyleft: it can live in our MIT repository if that one file keeps the MPL header.
  The older versions by Clay John and Fewes are MIT according to a port's notice file. Jens-Maier's port is CC BY-NC-SA: do not use.
  Known limit, in his words: river lines "can't consistently" be unbroken. So it makes gullies, never rivers.
- **Inigo Quilez derivative noise**: divide each octave by `1 + dot(d,d)`. Flat valleys, sharp crests, cheap. MIT snippets.
- **Dendry** (Gaillard 2019): locally computed branching patterns. perfoon/Dendry-Noise is MIT. Slower than the filter and does not follow
  an existing height field as well [MEMORY]. Keep for dry delta and crack patterns only.
- **Gradient Terrain Authoring** (Guerin 2022) [BLURB]: edit slopes, then solve for height; real time up to 1024 x 1024. Needs a global solve
  per tile, so it breaks "pure function". Not for streaming.

### 2.5 Climate and biomes

- Temperature: `T = lerp(Teq, Tpole, |sin(lat)|^2.2) - 6.5 K/km * height + noise`. Scale both ends from `planet.temperature`.
- Wind: trades (0 to 30 degrees, blowing west and to the equator), westerlies (30 to 60), polar easterlies. Bend with eddies or rain shadows
  become ruled lines.
- Rain: 180 sweeps of moving moisture downwind on a 128 grid took 70 to 100 ms [MEASURED]. Add rain where air climbs.
- Continentality: seasonal swing grows with distance from the sea and with latitude and tilt. This makes taiga and steppe instead
  of one more forest. Ocean currents: a warm offset on west-side basins' poleward coasts, a cold one on east sides in the trades [MEMORY].
- Koppen limits (Beck 2018) [BLURB]: tropical if coldest month >= 18 C; polar if warmest month < 10 C; arid if rain (mm) < 10 x threshold,
  desert below 5 x. The threshold is about `2*T + 14`. Use these to **test** the result, not to paint it.
- Paint with a smooth 2D table of temperature by moisture. Star Citizen's planet tech v4 moved to temperature and humidity maps for
  the same reason: it fixed the ground-to-space transition [BLURB].

### 2.6 Craters, dunes, ice, rings

- **Crater counts**: cumulative number per area falls as about radius^-2 for small craters in equilibrium (Minton 2019, Hirabayashi 2017)
  [BLURB]. So each halving of size has about four times as many craters, and every octave covers the same share of the ground. One cell grid per octave
  gives this at any scale.
- **Crater shape**: bowls have depth about 1/5 to 1/7 of width. On the Moon, the change to flat floors with central peaks starts near 14 to 17 km and ends
  near 24 to 28 km; on Mars at 3 to 8 km [BLURB]. Scale this size by 1/gravity. Complex depth is `1.044*D^0.301` km (Pike). Ejecta height falls as r^-3.
  Peak rings appear in the largest, then multi-ring basins. Rays only on the youngest few percent.
- **Dunes**: spacing from about 300 m near coasts to 3.5 km inland (Andreotti 2009; the reason is disputed) [BLURB]. Crests lie across one steady wind, along a two-way
  wind. Wind comes from our own wind map.
- **Europa**: double ridges, dark triple bands, arcs (cycloids), chaos rafts. Worldsmith has all four, drawn oldest first. **Enceladus**: four near-parallel
  warm cracks 130 km long and 35 km apart at one pole [MEMORY]. **Polygon ground**: 10 to 30 m cells [MEMORY], a Voronoi border at level 10 and below.
- **Saturn's rings**: optical depth about 0.05 to 0.10 in C and 0.5 in A [BLURB]; B is above 1 and often opaque [MEMORY]. Edges in Saturn radii: C 1.24, B 1.53, Cassini
  Division 1.95 to 2.03, A to 2.27, F at 2.33 [MEMORY]. Voyager profiles in NASA's PDS are public. Bjorn Jonsson's 13,177-sample tables state no licence, so derive our own.

### 2.7 Gas giants

- **gaseous-giganticus** (GPL-2.0) [READ docs]: curl of simplex noise plus counter-rotating bands moves 8 million particles for 1000 steps. Vortices go only
  where band speed is low. Recipe only, no code.
- Its author later built a real fluid version (gaseous-gusty-ball, no licence) and reports that fluid dynamics "did not dramatically improve the look".
  So **a baked curl flow is enough**.
- **loveascent/procedural-planets** (Apache-2.0, has a NOTICE file): live fluid simulation on a sphere in WebGPU/WGSL. Best open WGSL reference.
- **Worldsmith gas** (MIT): no particles. Trace each texel backwards through the flow. Deterministic, no gaps, works per tile, includes the polar hexagon.
  The best fit for us.

### 2.8 Learned and example-based terrain

| Model | Licence | Download | Browser? |
|---|---|---|---|
| Terrain Diffusion 30m / 90m (2025, SIGGRAPH 2026) [READ repo, sizes from Hugging Face] | code and weights MIT | 1,015 + 112 + 11 MB; official ONNX is 2,030 + 224 + 22 MB | No. 0.66 s for the second 512 x 512 tile and 2.2 GB of memory on an RTX 3090 Ti. An M4 is far slower. No sphere, no rivers |
| its coarse model alone | MIT | 11 MB (22 MB ONNX) | It would run, but the author still feeds it Perlin continents, and it makes 23 km pixels |
| MESA (2025) | "adobe-license" | 3,585 MB U-Net + 848 MB | No |
| TerraFusion (2025) | no weights found | | No |

- Quality proof: the paper's image-distance score is 196.7 for blended Perlin and 14.8 for its model (lower is better). Noise alone is far from real.
- **Real height tiles.** A 512 x 512 16-bit tile at the bit rate of our own `earth-elevation.png` (4.8 bits a sample) is about 157 KB, so 24 tiles
  cost about 3.8 MB [ESTIMATE]. Sources: USGS 3DEP, NASA SRTM, MOLA, LOLA and HiRISE terrain models are US public domain with credit asked [MEMORY];
  Copernicus GLO-30 is free worldwide, including commercial use, with the notice "produced using Copernicus WorldDEM-30 (c) DLR e.V. ..." [BLURB, check the PDF].
  Avoid FABDEM and MERIT (non-commercial or share-alike terms) [MEMORY].
- **Do baked tiles beat noise?** Against plain fBm, yes, clearly. Against global drainage plus the erosion filter, only a little, and with two real costs.
  They repeat: Elite Dangerous Odyssey moved to prefabricated shapes, and players opened a long thread titled "all terrain is tiling/repeating" [BLURB, community
  claims]. And their valleys do not join our rivers.
- Verdict: (a) use real tiles **offline** as targets for slope histograms, drainage density and height curves; (b) ship about 12 small close-range relief tiles
  (256 x 256, metre scale, about 0.5 MB in all) for rock, lava, sand and ice below level 13, where drainage no longer matters.

## 3. Recommended design

### 3.1 Files

| New file | Runs on | From |
|---|---|---|
| `AsteriaWorldSpec.js` | main | turns `planet` into generator settings. Small, pure, tested |
| `AsteriaWorldgen.worker.js` | worker | port of Worldsmith layout and hydrology, plus a CPU coarse height |
| `AsteriaWorldShaders.js` | GPU | WGSL ports of elevation, surface and cloud bakes |
| `AsteriaGasGiant.js` | GPU | WGSL port of the velocity, trace and warp bakes |
| `AsteriaErosionFilter.js` | GPU | the filter. MPL-2.0 header on this file only, or our own code from the MIT ancestors |
| `AsteriaTiles.js` | GPU and main | the tile chain and the height read-back (shared with the LOD notes) |

Replaces: `planetTexture` for generated worlds, `AsteriaGeography.heightAt`/`tint`/`bathymetry`, the height half of `AsteriaTerrain`. Keep the Geography
interface `{ seed, latitude, longitude, uvAt, heightAt, tint }`, so Flight, Flora, Reef and Shoals keep working.

### 3.2 Global stage

Timings: my own prototype, one thread, Node 24 on an M4. Not Worldsmith's code.

| Step | Grid per face | Where | Time | Output |
|---|---|---|---|---|
| 1 Spec | - | main | < 1 ms | settings |
| 2 Layout: continents, plates, distances, hotspot and crater lists | 96 | worker | about 100 ms [ESTIMATE] | 3 cubes rgba16f, 1.3 MB; list texture |
| 3 Coarse height, **on the CPU** | 256 | worker | 0.5 s [MEASURED] | r32f, 1.6 MB |
| 4 Sea level quantile | 256 | worker | 45 ms [MEASURED] | one number |
| 5 Wind, temperature, rain | 128 | worker | 70 to 100 ms for the march [MEASURED] | rgba8 |
| 6 Priority-flood x5, routing x5, stream power x15 | 256 | worker | 0.31 to 0.42 s [MEASURED] | eroded height |
| 7 Final drainage, lakes, rivers | 256 | worker | 50 ms + lists [MEASURED] | segments; flow, lake level |
| 8 Elevation bake | 1024 | GPU, 256-px tiles | not measured | height + masks |
| 9 Normal, surface, cloud bakes | 1024 | GPU | not measured | below |

Totals for the CPU part: 0.34 s at 128, **1.0 s at 256**, 2.0 s at 384, 4.0 s at 512. The neighbour table costs a further 0.26 s once per page. Use 256. Only 384 for the
selected world if the audit shows spare time.

Maps kept for the selected planet (6 x 1024 x 1024 = 6.3 M texels, 10 km each; this matches one screen pixel when the globe is 1,200 px tall):

| Map | Format | MB | Holds |
|---|---|---|---|
| height | r32float | 25 | metres. The root of the tile chain, so do not use 16 bits (steps of 4 m at 8 km) |
| normal | rgb10a2unorm | 25 | object space |
| albedo + roughness | rgba8 (sRGB view) | 25 | **no cloud, no light** |
| material | rgba8 | 25 | liquid, snow/ice, glow, ridge/flow |
| climate (256) | 2 x rgba8 | 3 | temperature, rain, season swing, distance to coast; wind x, y, soil province, sand |
| cloud (512) | rgba8 | 6 | low, high, storm, top height. Feeds the sky notes |

About 110 MB, or 140 MB with mips. Other bodies in the system use 128 faces (about 2 MB each). Store the worker result (compressed, 2 to 3 MB [ESTIMATE]) in IndexedDB by
`(generatorVersion, seed)`, so a second visit is instant.

Order for the player: flat-tinted globe at once; a 64-face layout without erosion in under 100 ms [ESTIMATE]; the full worker result at about 1.2 s; GPU tiles then arrive over many frames,
centre of the view first. Never block the main thread. Generate the other planets in the background, one at a time.

### 3.3 Regional stage: the tile chain

`H(seed, dir, L) = up( H(seed, dir, L-1) ) + D_L( dir, parent height, parent slope, climate, rivers )`

- Root: the 1024 cube (levels 0 to 2). Tile: 256 x 256 plus a border of 8, so 272 x 272, r32float, 296 KB, with an rgba8 material tile of 296 KB.
- Border 8 is enough: a child needs 4 parent texels, plus 2 for bicubic filtering, plus 1 for slope.
- Each tile computes only its **own** one-octave band, because the parent holds the rest. That is the big saving against evaluating 20 octaves per tile.
- Estimate: 74k texels x about 3,000 operations = 0.2 GFLOP, or roughly 0.2 to 0.5 ms on a base M4. Arithmetic only. The audit agent should time it.

| Level | Texel (Earth size) | New band |
|---|---|---|
| 0 to 2 | 39 to 9.8 km | global cube |
| 3 to 5 | 4.9 to 1.2 km | fold belts along ranges, coast detail, river valleys and lakes from segments, craters of 5 to 60 km |
| 6 to 9 | 611 to 76 m | erosion filter, one octave per level, following the carved slope; terraces; dune fields; lava flow fronts |
| 10 to 12 | 38 to 9.5 m | last gullies, talus, polygon ground, small craters, dune crests, river banks and bars |
| 13 to 17 | 4.8 to 0.3 m | close-range relief tiles chosen by material; hand over to the ground-material notes |

Contact height: read back the r32float tiles of level 14 and finer within about 1.5 km of the ship (9 to 16 tiles, under 5 MB) with `getArrayBufferAsync`. Until they arrive use the parent.
Plants, gear and feet all sample this one array. The current 82 m of invisible noise in `mappedElevation` goes away.

Vertical size: peak height about `9 km / gravity`, held between 2.5 and 22 km. Geometry is never exaggerated. Only the **normal** is strengthened, up to x2.5 when a texel is
wider than 10 km, fading to x1 at 300 m. Otherwise ranges look flat from orbit.

### 3.4 Rivers: from orbit to the bank

1. The worker emits each channel segment: two points, two bed heights, two flows (m3/s), order, lake or sea flag. 64 bytes each; expect 20,000 to 30,000, under 2 MB [ESTIMATE].
2. Flow = rain x 0.35 x upstream area. Width = about 5 x sqrt(flow) metres, depth goes with flow^0.4 (Leopold and Maddock). Even an Amazon is 2 to 3 km wide.
3. So from space a river is mostly its **valley and green belt**, not its water. Store water as a fraction of the texel, and draw a belt of wetter climate around it.
4. Segments are 39 km long and straight. Make meanders by **bending the lookup**, not the line: move the query point by two or three scales of smooth noise before measuring distance. InertialRef, Worldsmith
   and planetgen all do this. Keep the warp's total slope under 0.5, or the river folds over itself. InertialRef hit that at 2.3.
5. Bed height falls steadily between the two ends, so water never runs uphill. The terrain must be **cut and filled** to that bed: where a hollow dips below the bed, raise it across the whole valley
   width. InertialRef tried cutting only and got water standing above the land beside it. Carve after craters, or a crater rim dams the river.
6. Then the erosion filter runs on the carved slope, so gullies flow into the valley.
7. Lakes: one flat level per lake from the flooded height. The shore is where terrain crosses that level, at any zoom.

**Contract for `claude/rivers-and-sun`.** Its local valley carver should take three inputs from here: trunk lines (`riversNear(dir, radius)`), bed heights, and lake levels. It may invent side
streams. It must not invent trunks, and must not depend on arrival heading. Its drainage pass should treat the trunk as its outlet. If a patch has no trunk, it lies on a divide, and streams
leave by the patch edge following the parent slope.

### 3.5 One colour for space and ground

- Per planet, build a 64 x 64 table of temperature by moisture, with four layers: ground colour, plant colour and cover, soil and sand, snow and roughness. 64 KB.
- The global bake, the tiles, the plants and the close materials all read it. Close materials are stored as **ratios around 1.0**, so their average over a metre equals the table colour.
- Keep the plants' average colour equal to the plant layer. Otherwise a forest changes hue as you land.

### 3.6 The nine recipes

Colours marked (m) I measured: Earth from our own `earth-day.jpg`; the others by grouping NASA and Wikimedia photos. Others are design picks, or come from Worldsmith's palette (ws, MIT).
Every type has three palette variants. `planet.color` already picks one of three hues, so use it as the variant key. All relief numbers are for 1 g.

**1. rock** (Mercury, Moon, Callisto)
- From space: bright rays, dark lava plains, two or three huge basins, a sharp terminator with long shadows. No air means no limb glow, and that contrast is the beauty.
- On the ground: crisp small craters at every step, soft old rims, boulders round young craters, black sky.
- Layers: two-sided crust (0.2 to 0.5) > 3 to 8 basins of 300 to 1,500 km > maria filling basins below a level > listed craters > cell craters, 1 octave per level down to 1 m > scarps and wrinkle ridges.
- Settings: craters fill 55 to 85% of cells per octave; simple-to-complex at 16 km x (0.16 / gravity); youngest 3% get rays of 5 to 14 radii; age softens the profile.
- Palette (m): Moon `#474544 #615f5d #797574 #8e8b89 #a8a5a4`; Mercury `#625f5f #858181 #9c9998 #d2d0ce`; brown variant Callisto `#675c51 #887a6b #a49687 #e0ddd3`. Rays: the lightest swatch.
- Super-Earths above 1.15 radii: lower relief, broad shields, faint air, fewer craters.

**2. desert** (Mars, Arabia, the outback)
- From space: dark rock showing through bright dust, one canyon system a quarter of the globe long, two to five shields with summit craters, thin polar caps, dust veils at the limb.
- On the ground: banded mesas and buttes, dune seas lying across the wind, dry river beds and fans, desert varnish on rocks.
- Layers: crust > rift canyon 2,000 to 4,000 km long and 4 to 7 km deep > **ancient drainage** (the same river code, dry) > mesas with 4 to 8 strata > dunes where sand collects and slope is low > wind streaks behind craters > craters (25 to 45%).
- Settings: dune spacing 300 m to 3.5 km; slip face 33 degrees; terraces of 20 to 80 m; cap edge at 150 K for CO2 or 265 K for water.
- Palette (m): Mars `#6a574f #976a58 #be8169 #df7e5d #f78660`; Arabia `#c4a275 #c5a67a`; Namib `#93663f #a58057`; outback `#6a3d22 #774a2e #895d41`; Sahel `#7b663e #ac9067`. Caps `#f2ebe2`.

**3. earth** (Earth-like)
- From space: deep blue-black sea, pale turquoise shelves, dark green and tan belts that follow rain and not stripes, brown ranges with white crests, river belts, deltas, cloud swirls.
- On the ground: valleys that drain, forest edges set by climate, snow line set by height, beaches below cliffs, rivers with banks.
- Layers: full global stage > shelf 50 to 200 km wide, 0 to 200 m deep > fold belts > old worn ranges > rivers and lakes > erosion filter > glaciers and fjords when colder than -3 C > dunes when rain < 250 mm > sea ice below -2 C.
- Settings: land 25 to 45%; 5 to 8 cratons; 13 to 20 plates; lapse rate 6.5 K/km; tree line at a warmest month of 10 C; drainage threshold about 7 cells.
- Palette (m): rainforest `#142207 #1f2d0e`; temperate forest `#192909 #223212`; taiga `#0b1603 #242e11`; savanna `#5d492f #7b6345`; steppe `#5e4d2f #6e5d3f`; prairie `#3c3c1d #524e30`; tundra `#353113 #413c1d`; high plateau `#7a643f #98825f`; sand `#a18766 #c5a67a`;
  ice `#f0f0f0 #fcfefd`; open sea `#020514`; coral bank `#155767 #58938c`. These are ground colours without air. The sky code adds the blue.
- Other suns: around an M dwarf, turn plants toward maroon and near-black `#2a1a14 #3e221a #7c4a2c` (ws crimson forest). This is speculation, but looks natural.

**4. ocean**
- From space: a nearly unbroken deep blue with several great cyclones, sun glint, arcs of islands with bright rings, dark plankton swirls, small polar ice.
- On the ground: volcanic islands with gullies, black or white beaches, lagoons, sea stacks; cliffs and ridges under water.
- Layers: plates drive the **sea floor** (ridges, trenches, transform cuts, hotspot chains) > peaks breaking the surface at 2 to 8% land > atolls where old islands sank in water above 20 C > fringing reefs > erosion filter on islands (strong, spokes from the summit) > sea ice.
- Settings: ocean 92 to 98%; depth = 2.5 km + 0.35 x sqrt(age in Myr) km; 6 to 12 hotspots; trenches 8 to 11 km. This replaces `bathymetry()`.
- Palette: open sea (m) `#020514`, banks (m) `#155767 #2e737e #58938c`, lagoon `#35a7a0`, beach `#e9d49a` (ws), basalt `#3c3a37` (ws), island green (m) `#132008 #212e12`. Plankton tint `#0d3b3a` at 20% or less.

**5. ice** (Europa, Ganymede, Enceladus, Triton, Pluto)
- From space: pick one of four looks by seed. (a) Europa: cream shell with rust lines. (b) Ganymede: dark old ground cut by pale grooves. (c) Enceladus: blinding white with blue cracks and jets at one pole. (d) Pluto: cream nitrogen plain beside dark red uplands.
- On the ground: double ridges 100 to 300 m high, blue crevasses, tilted rafts, polygon ground, frost, jets against black sky.
- Layers: smooth shell > 80 to 150 great-circle and cycloid lines, oldest first > two Voronoi crack nets > chaos rafts > soft craters (8 to 16%) > for (c) four cracks 130 km long, 35 km apart, with glow in infrared and jets > for (d) convection cells 10 to 40 km wide.
- Palette (m): Europa `#7b5d47 #9a7f58 #a9a485 #c7c6ac`, line stain `#8a624c` (ws); Ganymede `#726a62 #988d82 #c9beb0 #ded4ce`; Enceladus `#9c9c9c #d3d3d3 #e9e9e9` with crack blue `#86b0c2` (ws); Triton `#676359 #a49f9d #d9cfc9`; Pluto `#776f64 #beb4a6 #ece1d1` with tholin `#5c3d2c` (ws).
- Temperatures of 200 to 240 K with air: use glaciers, dark ranges poking through, and sea-ice leads instead.

**6. lava** (Io, 55 Cnc e, early Earth)
- From space: black crust with a net of orange cracks, a few bright lakes, yellow and white sulphur halos, a red-hot day side with a dark night side drawn in glowing lines.
- On the ground: ropy and blocky flows, levees, lava falls, crust plates with bright seams, ash cones, smoke columns lit from below.
- Layers: rift network from plates > lava seas below a level (10 to 18%) > 45 to 80 volcanoes, 1 to 3 shields > flow lobes going **down the slope** (route them with the river code) > crust plates (Voronoi, drifting) > ash and sulphur rings 100 to 600 km wide.
- Settings: heat is a field in kelvin, not a colour. Crust 500 to 800 K (almost no visible light), seams 1,100 to 1,400 K, vents up to 1,600 K. Convert with a black-body curve in HDR so bloom does the rest. Lava should cover under 8% of the surface at high brightness, or it looks like a candle.
- Palette: crust `#14100f #2a1a14 #3a201a` (ws); old flow `#4a2a20`; sulphur from Io (m) `#897839 #afa04f #c9be62 #dfd478 #f7ec8c`; red rings `#b82e18` (ws).
- If the orbit is under 10 days: lava sea only on the day side, frozen black crust at night.

**7. cloud** (Venus, Titan)
- From space: full cover with a huge sideways Y shape, fine streaks, a polar vortex and a thick layered limb. Low contrast is correct, so let form and limb carry it.
- On the ground: dim amber light, flat horizon lost in haze, cracked basalt plains, pancake domes, shields, ring-shaped coronae. Titan variant: dark hydrocarbon lakes, pebbles, long dunes.
- Layers below the deck: volcanic plains > 5 to 15 coronae of 200 to 600 km > 1,000 small shields > few craters, none under 3 km (air stops them) > tesserae: highlands folded in two directions. Deck: the gas-giant tracer with strong super-rotation and weak bands.
- Palette (m): Venus true colour `#a6a6a8 #c3c2c2 #dbd8d6 #eceae7`; today's amber is a filtered look, so keep it as one variant; Titan `#a1874f #c2a559 #dabd62 #f0cc66`. Ground `#4a3a2c #6b5238`, lit orange.

**8. gas** (Jupiter, Saturn, hot giants)
- From space: 10 to 16 unequal belts with folded, curling edges, one named storm with a wake, white ovals in a string, blue-grey hot spots, calmer poles. Slow motion that does not repeat.
- Inside: decks at three heights with real gaps, storm towers, lightning.
- Layers: zonal wind profile (seeded, strongest at the equator) > curl noise, 3 scales, strongest where wind shear is strong > 10 to 40 vortices only in weak shear, spinning against the belt > trace 132 steps back for colour and cloud height > hexagon (30% of giants, one pole).
- Motion: keep the velocity cube. Blend two copies of the map advected for 0 to T and T/2 to 3T/2. Draw high haze, main deck and dark deep deck at separate speeds with height parallax.
- Palette (m): Jupiter `#716c61 #9a8b7a #b6a897 #ccc5b9 #e6e5e1`, storm `#b4603c`; Saturn `#7f7863 #9f9372 #bda577 #dbbc7c`. True colour is gentler than today's. Above 1,000 K: dark `#321408 #7c3312` with glow on the night side.
- Rings: one 2048 x 1 profile of optical depth, colour and forward scatter. Build it from seed as 3 zones (thin, dense, medium), one wide gap, 5 to 20 narrow gaps at moon resonances, and density waves near each gap. Shadow on the planet: ray to ring plane, then
  `exp(-tau / |sin(sun height)|)`. Planet shadow on the rings: a soft cylinder test. Forward scatter: thin zones glow when lit from behind, dense ones go dark. Lit-side brightness must not equal unlit-side.

**9. neptune** (Uranus, Neptune, sub-Neptunes)
- From space: calm pale blue-green, very soft bands, one dark oval, bright thin cloud streaks that cast shadows, a bright polar hood. Irwin et al. 2024: the two planets are nearly the same greenish blue, and the deep-blue Neptune was a contrast stretch [BLURB].
- Inside: haze that deepens to teal, methane cirrus bands, dark blue below.
- Layers: the gas tracer with 4 to 7 wide bands at 10 to 15% of Jupiter's contrast > one dark vortex with a bright companion cloud > 10 to 30 cirrus streaks above the deck with parallax shadow > polar haze.
- Palette (m): Uranus `#8c9da5 #a5b8c3 #bbd0db #cbe3ee`; Neptune `#859aa0 #97b0b9 #a9c9d6`; dark spot `#5d7d90`. Keep one stronger blue variant `#4f78b0` for variety. Warm sub-Neptunes: grey-lavender haze `#b7aec0` with almost no bands.

**Tidally locked worlds.** `planetsFor` already gives periods under 10 days almost no tilt. Treat these as locked. Temperature follows the angle from the sun-facing point instead of latitude. Ocean or earth: a round open sea with a permanent storm, ringed by ice ("eyeball").
Desert: burnt centre, green or frosty ring at the terminator. Ice: dark melt disc. The address, name and kind stay the same.

**Night sides.** No city lights on generated worlds. Use: aurora ovals 15 to 25 degrees from the magnetic pole (air, and a fast spin or an active star); lava from the heat field; lightning only inside storm cells of the cloud map; faint plankton glow on warm coasts of a few ocean worlds (under 5%);
light from rings and moons. Otherwise near black.

**Exotic but natural.** Change the chemistry, not the saturation. Ranges from the measured photos: rock and ice swatches stay at low chroma; a planet's darkest and lightest ground differ by 3 to 5 times in luminance. Give each world one main hue, one neighbour, and one rare accent under 5% of the area.

### 3.7 Keeping addresses stable

- Do not touch `planetsFor`. No new `random()` calls inside it. Add a golden test: hash the output for 200 star keys.
- Every new setting comes from `hash(planet.seed, 'name')`, never from a shared stream. Then adding a setting later does not shift the others.
- Keep `GENERATOR = 2` as a constant in the cache key and the share link. Bump it only on purpose. Links without it load the current generator.
- The kind, size, gravity, temperature, tilt, air, rings and colour variant stay. Coastlines **will** change once. The old field cannot be kept, because it is the problem.
- Sol: Earth keeps its real data. Mercury, Venus and Mars should use NASA height and colour maps (MOLA, Magellan, MESSENGER; 2 to 4 MB each at 2K [ESTIMATE]), not recipes.

### 3.8 Effort (AI time)

| Work | Time [ESTIMATE] |
|---|---|
| Spec, worker port, tests, cache | 40 to 60 min |
| Elevation and surface WGSL port | 90 to 120 min |
| Gas giant and rings | 45 to 60 min |
| Tile chain, river refinement, read-back | 90 to 120 min |
| Tuning nine types with captures | 2 to 3 h, held back by the single GPU slot |

About 6 to 9 h in series, or 3 to 4 h with four agents. Do it in this order: earth, rock, gas, then the rest. Earth exercises every step.

## 4. Traps

1. **Rivers must come from CPU numbers.** Drainage is chaotic. A change in the last bit of a height can move a river to another sea. GPUs differ in their last bits. So compute the coarse height in the worker, and use the GPU only to add detail on top.
   Worldsmith bakes the coarse height on the GPU and reads it back; change this.
   Related: one-sided detail has a mean. Craters only dig, so leaving out the fine ones lifts the coarse ground. InertialRef measured 600 m of error on Earth and drowned 97% of its river nodes. Add the
   mean of every band you leave out, or make each band average to zero.
2. `Math.sin`, `exp`, `pow` and `hypot` may differ between browsers. Use only `+ - * /`, `sqrt`, `Math.imul` and `fround` in steps 2 to 7, with small polynomials for the rest. My prototype gave the same hash twice in one engine; it was not tested across engines.
3. Do not index a constant WGSL array with a runtime value in a hot loop. On Metal, InertialRef measured 85 ms for a frame that way, against 19 ms when picking the gradient from hash bits. This hits most
   noise code, including a direct port. Also hash with integers (pcg or the mixers we have). `fract(sin(x))`, used in Schott's shaders, breaks on Apple and mobile GPUs at large inputs.
4. **f32 runs out of digits.** A unit direction times 6,371 km has steps of about 0.5 m. Below level 8, pass each octave's integer cell and fraction from the CPU in doubles, plus a small offset per texel.
5. Cube edges: neighbouring faces refine from slightly different parents. Cells for the erosion filter must be in 3D, or blended over the edge. Check with a gull's-eye capture at a cube corner.
6. Colour attachments: the default limit is 32 bytes per sample [BLURB], and an rgba8 target counts as 8 [MEMORY]. So four per pass. Worldsmith writes six in the elevation pass. Split it, or ask for 64 and fall back.
7. Pinned three: `StorageTexture`, `Storage3DTexture` and `StorageArrayTexture` exist; there is no cube storage texture. Bake by rendering to cube faces (`activeCubeFace`), or compute into a 6-layer array. The renderer enables every adapter feature by itself, but limits only through
   `requiredLimits` [READ]. Compute output to rgb10a2 or r16float needs `texture-formats-tier1` [MEMORY], while render targets in these formats do not.
8. `r32float` cannot be filtered without `float32-filterable`. Read it with `textureLoad` and do the bicubic by hand.
9. Compile time. Worldsmith's author found one big elevation shader too heavy for Windows drivers and cut it into passes. Make one pipeline per planet kind, with unused parts left out, and compile ahead of time.
10. Priority-flood sends every basin to the sea. On dry worlds keep closed basins when rain is low; they become salt flats and Caspian-type lakes.
11. Straight climate bands look fake. Bend latitude by 10 to 15 degrees of noise, and break biome borders with two warps.
12. The erosion filter needs a fade near zero slope, or plains get stripes. Keep it off lakes, seas, dunes and maria.
13. Air and craters: no craters below about 3 km under a Venus-like sky, few on wet worlds. Old craters on an Earth-like world look wrong.
14. Do not multiply noise into colour to hide low resolution. It is what makes today's planets look like marble.
15. Licences: GPL (World Orogen, gaseous-giganticus, Undiscovered Worlds, 3DWorld), CC BY-NC-SA (Jens-Maier) and no licence (gaseous-gusty-ball, Barnes' repository, RNGalaxy) must not reach our code.
16. Saved links with `lat` and `lon` still land at the same place, but ground height changes. Re-seat outposts on load.

## 5. Sources

Classes: USE = use directly. COND = attribution or conditions. INFO = informs only. I opened the LICENSE file of each repository listed here unless noted.

| Source | Link | Class | What we take |
|---|---|---|---|
| Worldsmith | https://github.com/ovidiuvio/worldsmith | USE (MIT), except `real-data.js` (COND, EOX notice) | layout, hydrology, elevation, surface, gas, colours |
| planetgen | https://github.com/El1xio/planetgen | USE (MIT or Apache-2.0) | WGSL for relief, gullies, craters, ice, gas |
| InertialRef, ADR 0043 and 0053 | https://github.com/jonjaques/inertialref | COND (Apache-2.0, NOTICE) | river graph, cut and fill, Metal trap |
| ZyFou ProceduralPlanets | https://github.com/ZyFou/ProceduralPlanets | USE (MIT) | drifting plates, later upgrade |
| Demiurge | https://github.com/owenyuwono/demiurge | USE (MIT) | one shared height function; three.js WebGPU; worker pool |
| loveascent procedural-planets | https://github.com/loveascent/procedural-planets | COND (Apache-2.0, NOTICE) | WGSL fluid gas giant, river geometry |
| Red Blob planet 1843, mapgen4 | https://www.redblobgames.com/x/1843-planet-generation/ | COND (Apache-2.0) | plate and river rules |
| Schott StreamPowerErosion, MultiScaleErosion | https://github.com/H-Schott/MultiScaleErosion | USE (MIT) | offline reference erosion |
| GPU-Gang WebGPU erosion | https://github.com/GPU-Gang/WebGPU-Erosion-Simulation | USE (BSD-3) | WGSL stream power |
| dandrino, terrain erosion 3 ways | https://github.com/dandrino/terrain-erosion-3-ways | USE (MIT) | not needed |
| Rune Skovbo Johansen, erosion filter | https://blog.runevision.com/2026/03/fast-and-gorgeous-erosion-filter.html | COND (MPL-2.0, one file) | gullies, ridge map |
| Phacelle noise | https://blog.runevision.com/2026/01/phacelle-cheap-directional-noise.html | COND (MPL-2.0 per the port) | stripes |
| lpmitchell C# port, with cube-sphere blending | https://github.com/lpmitchell/AdvancedTerrainErosion | COND (MPL-2.0 and MIT parts) | how to use it on a sphere |
| Clay John; Fewes | https://www.shadertoy.com/view/MtGcWh , https://www.shadertoy.com/view/7ljcRW | USE (MIT per the port's notices, page not opened) | ancestor code |
| Jens-Maier erosionFilter | https://github.com/Jens-Maier/erosionFilter | INFO (CC BY-NC-SA) | nothing |
| perfoon Dendry-Noise | https://github.com/perfoon/Dendry-Noise | USE (MIT) | crack patterns |
| Cortial et al. 2019 | https://hal.science/hal-02136820 | INFO (paper) | plate rules, user study, timings |
| Cortial et al. 2020 | https://hal.science/hal-02967067 | INFO (abstract only) | amplification idea |
| Cordonnier et al. 2016 | https://inria.hal.science/hal-01262376 | INFO (not opened) | stream power in graphics |
| Jain et al. 2024, FastFlow | https://diglib.eg.org/handle/10.1111/cgf15243 | INFO (paper read) | GPU routing timings |
| Guerin et al. 2022 | https://diglib.eg.org/handle/10.1111/cgf14460 | INFO (abstract) | why not |
| Barnes et al. priority-flood | https://github.com/r-barnes/Barnes2013-Depressions | INFO (no licence file) | the algorithm, from the paper |
| World Orogen | https://orogen.studio | INFO (GPL-3.0) | proof in the browser; climate checks |
| PlaTec; WorldEngine; tectonics.js | https://github.com/Mindwerks | INFO (LGPL); USE (MIT); COND (CC BY 4.0) | nothing needed |
| Undiscovered Worlds; RNGalaxy | https://github.com/JonathanCRH/Undiscovered_Worlds | INFO (GPL-3.0; none) | nothing |
| gaseous-giganticus; gaseous-gusty-ball | https://github.com/smcameron/gaseous-giganticus | INFO (GPL-2.0; no licence) | recipe: vortices in weak shear |
| Terrain Diffusion | https://github.com/xandergos/terrain-diffusion , https://arxiv.org/abs/2512.08309 | USE (MIT) | offline comparison only |
| MESA | https://arxiv.org/abs/2504.07210 | INFO (Adobe licence) | nothing |
| TerraFusion | https://arxiv.org/abs/2505.04050 | INFO | nothing |
| Copernicus DEM licence | https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM | COND (notice) | tuning targets |
| USGS 3DEP, NASA SRTM, MOLA, LOLA, HiRISE | https://www.usgs.gov/3d-elevation-program , https://pds.nasa.gov | USE (public domain, from memory) | close-range tiles, Sol planets |
| Minton 2019; Hirabayashi 2017 | https://arxiv.org/abs/1902.07746 , https://arxiv.org/abs/1701.00471 | INFO | crater counts |
| Lunar and Martian crater shape | https://arxiv.org/abs/2103.00291 , https://arxiv.org/abs/1906.08826 | INFO | sizes of bowl and complex craters |
| Andreotti 2009, and the reply | https://www.nature.com/articles/nature07787 , https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9065025/ | INFO | dune spacing |
| Beck 2018, Koppen | https://pmc.ncbi.nlm.nih.gov/articles/PMC6207062 | INFO | climate test |
| Irwin 2024 | https://doi.org/10.1093/mnras/stad3761 | INFO | true Uranus and Neptune colour |
| Saturn ring tables, Jonsson | https://bjj.mmedia.is/data/s_rings/index.html | INFO (no licence stated) | check our own profile |
| Voyager ring profiles, PDS | https://catalog.data.gov/dataset/vg1-vg2-sr-iss-ring-profiles-v1-0-dd5de | USE (public, not downloaded) | our own ring profile |
| Elite Odyssey tiling thread | https://forums.frontier.co.uk/goto/post?id=9356038 | INFO (community) | why stamped terrain fails |
| Star Citizen planet tech v4 | https://theimpound.com/blogs/star-citizen-wiki/planet-tech-v4 | INFO (fan wiki) | climate maps for space and ground |
| NASA planet photos via Wikimedia Commons; NASA Blue Marble in the repo | https://commons.wikimedia.org | colour values only, no pixels shipped. Most are public domain; Mars (OSIRIS) and the Moon photo are CC BY-SA | palettes |
