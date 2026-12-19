# 02. One planet from orbit to boots: geometry, precision, caching

Labels: **[code]** read in source. **[paper]** read in the paper or slides. **[ran]** my own CPU script on this Mac (Apple M4, Node 24).
**[est]** arithmetic, not timed. **[memory]** not checked. **[audit]** measured by the audit agent: Chrome 159 headless, M4, `captures/audit/audit.json`.
I ran no GPU work myself.

> **Later, from the prototype** (`examples/webgpu_planet_tiles.html`, numbers in `captures/prototype/measurements.json`): a 133-texel tile with height, normal and colour takes 0.03 to 0.46 ms on this M4, so the parent chain is not needed for speed. Real shader heights match JavaScript within 4 mm from level 12 down, except exactly on cube edges, where the prototype's map borders differ by up to 55 m. No frame-to-frame jump showed between 120 and 2 km. On the ground, 768 map slots proved too few; the plan now uses 1,024, 768 and 512 (plan, section 2.5).

## 1. The answer

1. Replace the 96x64 globe and the nested CPU grids with **one quadtree on a cube-sphere**, drawn relative to the camera. Same mesh, same material, same height function at every distance. No cross-fade, no sinking globe.
2. **Choose tiles on the CPU** (0.2 to 0.8 ms [ran]). **Fill them on the GPU** in compute. Draw them as one instanced mesh, about 1.4 M triangles on foot.
3. **Two caches.** Heights are tiny, so 2,048 tiles cost 19 MiB and are never late. Material maps are big, so 768 tiles cost 142 MiB and may arrive a few frames late. A late tile keeps its parent's shape and picture, so nobody sees it.
4. **One height function in two languages**, JS and WGSL, both integer-hashed. They differ by 4 mm at most over 2 km relief [ran]. Contact, trees and reef keep calling JS with no delay. Do not read heights back for contact.
5. **Precision is solved, without doubles on the GPU.** The CPU sends each tile's centre as 64-bit fixed point. The shader only handles small offsets. Vertex error is about 1/100,000 of a grid step at levels 1 to 20 [ran].
6. **Never use double-single maths in WGSL.** The spec and Chrome both allow the compiler to reorder it away.
7. Turn on **reversed depth**. Today one depth step is about 92 m at 10 km when standing. Reversed, it is under 1 mm [ran].
8. Keep `terrain` and `geography` as a thin **adapter**, so ship, trees, water, reef and outpost stay as they are.
9. The landing cove becomes a **stamp**: a fixed place on the planet, with a fixed bearing, blended into the same function.

## 2. What is wrong today [code]

| Finding | Where | Effect |
|---|---|---|
| Two planets, swapped | `surfaceFrame().draw`: `cover` fades terrain in from 88 to 17 km while the globe shrinks 2,300 m | The visible swap |
| The swap also hides a depth fault | `camera.near = clamp(height*0.0009, 0.065, 2)`, far >= 480 km, normal depth | Step is 92 m at 10 km and 9 km at 100 km |
| Terrain is `transparent`, with `alphaTest` | `AsteriaTerrain` material | Apple's hidden-surface removal cannot skip covered ground ([WWDC20 10602](https://developer.apple.com/videos/play/wwdc2020/10602/)) |
| Frame is built from the **camera** at entry | `up`, `right`, `back` in `surfaceFrame` | Tree cells `(i, j)` land elsewhere on each visit |
| Detail orbit never sees | `mappedElevation` adds up to 82 m of noise | Ground and orbit disagree |
| Moving costs CPU | `terrain.update`, median 3.0 ms at 30 m and 3.7 ms at 60 km in forward flight, worst 10.7 ms. Hovering is 0.4 to 0.7 ms [audit] | Frame spikes while flying. Excludes the buffer upload |
| Positions are metres from the entry point, matrices multiplied in f32 | local scene uses the default `modelViewMatrix` | Steps of 8 mm at 100 km out, 6 cm at 1,000 km |

## 3. Findings

### 3.1 Cube-to-sphere mapping [ran]

| Mapping | Area, largest/smallest | Edge, largest/smallest | Inverse | Verdict |
|---|---|---|---|---|
| Plain normalise | 5.17 | 2.12 | exact | Tiles at face centres 5x larger |
| S2 quadratic | 2.09 | 1.80 | exact | Middling |
| Spherified | 1.34 | 1.73 | needs iteration | Used by web-planet. Its inverse is a Newton loop |
| **Tangent, pi/4** | 1.41 | **1.41** | exact (`atan`) | **Use this** |
| Tangent, 0.8687 | 1.31 | 1.69 | exact | Best area of the simple ones, worse edges |
| COBE, 6 terms | 1.03 | 1.67 | needs iteration | Most equal area, not worth the cost |

Every mapping has 60 degree corners at the eight cube corners. Detail levels depend on tile *edge*, so the smallest edge spread wins. My area ranking agrees with [Zucker and Higashi 2018](https://jcgt.org/published/0007/02/01/) [paper].

Face edge at Earth size is 10,007 km. Level 10 is 9.8 km, 13 is 1.2 km, 16 is 153 m, 19 is 19 m.

### 3.2 Precision [ran]

| Method | Vertex error, level 10 | Level 18 | Level 20 |
|---|---|---|---|
| Plain f32: `R * dir - camera` | 1.0 m | 1.1 m | 1.3 m |
| **Difference form** | 2.9 mm | 0.01 mm | 0.003 mm |

A level 20 grid step is 0.30 m, so plain f32 is useless there. hello-terrain still does it that way.

**Difference form.** Let `p0` be the tile centre on the cube and `p1` the vertex. Never subtract two large numbers:

```
t  = tan(h)                            // h = small angle from centre, by short polynomial, not tan()
du = t * (1 + u0*u0) / (1 - u0*t)      // same for dv
s  = inv0 * inv1                       // inv = 1/length of the cube point
di = -(du*(u0+u1) + dv*(v0+v1)) * s*s / (inv0 + inv1)
offset = R * ( p1*inv1 - p0*inv0 )  expanded as  R * ( du*inv1 + u0*di, dv*inv1 + v0*di, di )
vertex = (centre - camera, from CPU doubles) + offset + up*height
```

One formula covers levels 1 to 20. web-planet and bevy_terrain use a second-order Taylor surface near the camera and another formula far away. This needs no switch. It fails at level 0, where the polynomial runs out, so **always split to level 1** (24 tiles).

**Noise lattice.** CPU sends the tile centre as 64-bit fixed point (two `u32` per axis). For a wavelength of `2^k`, the cell is the high bits and the fraction is the low bits. The shader adds `offset/wavelength`, takes `floor`, and hashes `cell + floor`. Error at level 18 is at most 0.3 mm, against 250 mm for plain f32, and no sample landed in the wrong cell.

**Why not double-single.** WGSL says "An implementation may reassociate operations" ([section 15.7.5](https://www.w3.org/TR/WGSL/)). That deletes the error term the trick depends on. Chrome's `strictMath` switch stops it, but it is [a developer flag](https://developer.chrome.com/docs/web-platform/webgpu/developer-features), not for production.

### 3.3 Detail schemes

| Scheme | How it works | Fit here |
|---|---|---|
| **CDLOD** ([paper and code, MIT](https://github.com/fstrugar/CDLOD)) | Quadtree by 3D distance. Each vertex slides to its parent grid before the parent takes over. One grid mesh | **Use.** Its CPU walk was under 0.6 ms on a 2009 Atom [paper] |
| [Geometry clipmaps](https://hhoppe.com/geomclipmap.pdf) | Nested rings around the viewer, refilled as you move | Today's scheme. Rings have no address, so nothing can be cached or found again. Does not wrap a globe |
| [Spherical clipmaps 2006](https://diglib.eg.org/items/7b198898-fef4-4d95-9e5b-2141938ad59b/full) (abstract only) | Concentric circles on the sphere | Same cache problem |
| [CBT 2024](https://arxiv.org/abs/2407.02215) | Triangles split and merge on the GPU. Earth-size in 7 MiB, 0.1 ms update on an AMD 6800 XT [paper] | Needs `double` and `uint64_t` in shaders [code]. WGSL has neither. Repo has **no licence**. Triangles are not tiles, so no baked maps |
| GPU quadtree ([Far Cry 5](https://media.gdcvault.com/gdc2018/presentations/TerrainRenderingFarCry5.pdf)) | Compute picks patches, indirect draw | 0.1 ms culling, 1.5 to 2 ms terrain on console [paper]. `terrain-kit` (MIT) shows it runs in three.js. Saves us under 1 ms and the cache still lives on the CPU. Later |
| Nanite-style meshlets | Prebuilt clusters, software raster | No mesh shaders in WebGPU. The surface has no finished mesh to cluster. CBT authors put a full Earth mesh at exabytes [paper] |
| Virtual texture with feedback | Pixels ask for pages, CPU reads that back | Call of Duty reads it back 3 frames later [paper]. Our tiles carry their own texture layer, so no page table is needed |

**Correction to the brief: 64-bit atomics now exist.** Chrome's [157-160 post](https://developer.chrome.com/blog/new-in-webgpu-157-160) (15 December 2026) adds `atomic-vec2u-min-max`. It is min and max only. Dawn's commit says Apple family 8 on Mac and up, "So not the m1". The pinned three.js does not request it. This M4's adapter offers it [audit]. It does not change the choice above.

### 3.4 Real projects that already do this

- **[web-planet](https://github.com/theanandprasad/web-planet)** (MIT) [code]. Raw WebGPU, CPU CDLOD to level 20, compute-baked heights, reversed depth, JS twin with tests. On an M4 in Chrome 155 at 1080p its README gives 7.6 ms at 22,000 km, 14.2 ms at 5 km and 13.0 ms on a ridge, for the **whole** frame with clouds and three shadow passes. It passes no frustum planes, so it draws all 1,813 tiles around the camera, up to four times (once, plus three shadow maps). We cull, so we draw about a third.
- **[InertialRef](https://github.com/jonjaques/inertialref)** (Apache-2.0 with NOTICE) [code]. Three r187, orbit to on foot. Restricted quadtree, 65x65 patches, CPU doubles stay the truth for landing. Sixteen tiles take 10 ms on the GPU against 806 ms on one CPU thread (M5), including read-back. Building meshes on the CPU afterwards is now its slow step. We avoid that by reading heights in the vertex shader.
- **[hello-terrain](https://github.com/kenjinp/hello-terrain)** (MIT) [code]. TSL cube-sphere quadtree. Good face-edge code. No morph, only skirts. Recomputes every tile when the set changes. Alpha. Borrow parts, do not depend on it.
- **Proland** [code]. The producer and tile-cache model below is its idea: tiles in use are pinned, unused ones stay until space is needed. C++ is BSD-3. In the fork I read, **all 221 GLSL files with a licence header are GPL-3**. Do not copy shaders.
- **Pinionfall** (Cyril Monkewitz / `@3merillon`, commercial source licence; author gave permission to inspect) **[doc]**: WebGPU procedural worlds engine (`pinionfall.com`, `dev.pinionfall.com`). 800 m radius RPG worlds using 3D Manifold Dual Contouring (MDC) on a strict single-cut octree with 1.25 m voxels, Rust/WASM density-field physics, and infinite-far Reversed-Z (`depth32float`). MDC itself does not fit Asteria's 6,371 km tectonic/hydrology heightfield worlds (3D `(N+4)^3` volume sampling + QEF solves + 3-runtime collision parity vs 2D cube-sphere heightfields), except if Asteria ever adds true caves/overhangs. **What we took from its December 2026 devlogs:** (1) landing Reversed-Z early so every later pass gets hardware Early-Z/Hi-Z and single-division `near / d` depth linearization (while guarding sky `d <= 0`, `>= 1e-30` floors, and orthographic CSMs staying standard); (2) deriving `morphStart` directly from the split threshold (`0.5 + 0.75 / reach`) so parents never begin morphing before splitting; (3) last-sibling queue priority + hysteresis + speculative pre-gen; (4) screen-space px/s pop census; (5) WGSL traps (`select()` evaluates both arguments; every call site is inlined, so duplicate noise/vertex calls multiply compile and run time).

### 3.5 Contact: JS twin or GPU read-back?

| | JS twin of the same function | Read tiles back |
|---|---|---|
| Delay | None | **21.8 ms median, 37.5 ms worst**, one drawn frame [audit, 16 bytes, GPU frames near 17 ms] |
| After a jump or fast flight | Right at once | Wrong or missing until tiles arrive |
| Cost | 3.7 to 6 us a height at 14 octaves, 1.3 to 1.6 us at 8 [ran] | Free on CPU, plus copies |
| Matches the picture | Within 4.2 mm, 0.5 mm typical [ran, shader maths emulated] | Exactly |
| Existing callers | No change: 15 synchronous `heightAt` call sites on the rivers branch | All must handle "not ready" |

Use the twin. The catch: it costs about 12 times today's noise (0.3 us [ran]). 1,000 calls is about 4 ms. So scatter must move to compute, or read a small CPU tile cache.

### 3.6 Depth

| Distance, standing (near 0.065 m) | Normal depth step | Reversed f32 step |
|---|---|---|
| 100 m | 9 mm | 0.01 mm |
| 10 km | 92 m | 0.7 mm |
| 100 km | 9.2 km | 9 mm |

Logarithmic depth also fixes range but writes `frag_depth`. Apple says a shader that updates depth sends the pixel back to hidden-surface removal. **Reversed, not logarithmic.**

## 4. Recommended design

### 4.1 Numbers

| Item | Value |
|---|---|
| Mapping | Tangent pi/4, 6 faces, levels 1 to `Lmax` |
| `Lmax` | `ceil(log2(faceEdge / (32 * 0.6 m)))`. 19 for Earth (0.60 m grid), less on small worlds |
| Tile mesh | 32x32 quads, plus a skirt of 256 triangles |
| Split | When nearer than `K = 3` tile edges. Nearest quads are at most 9.8 px wide |
| Morph | From 0.75 to 0.98 of a level's range, per vertex |
| Heights | Storage buffer, 35x35 samples x 2 floats (own height, parent height), 2,048 slots: **19 MiB** |
| Maps | Two `StorageArrayTexture`, `rgba8unorm`, 128 + 8 border, 3 mips, 768 layers: **142 MiB** |
| Map A, B | A: far colour + roughness. B: normal xy, sky openness, wetness |
| Ecology | Two more at 64 + 8, `rgba8unorm`, no mips: 30 MiB. Material families, climate, density, for `05` |
| Finest map level | 16 (1.2 m texels). Below that, tiling ground materials take over and tiles reuse the level 16 layer |
| Instance record | 96 bytes a tile, rewritten each frame, about 60 KB |

Total about **190 MiB**. Drop to 512 map layers (about 135 MiB in all) on 8 GB machines.

### 4.2 Tiles in view, K = 3, 65 degree lens, 1920x1200 [ran]

| Camera | In view | All round | Million triangles | CPU select |
|---|---|---|---|---|
| 22,000 km | 15 | 15 | 0.03 | 0.01 ms |
| 1,000 km | 117 | 257 | 0.27 | 0.07 ms |
| 88 km | 197 | 653 | 0.45 | 0.29 ms |
| 5 km | 339 | 1,193 | 0.78 | 0.26 ms |
| 300 m | 479 | 1,752 | 1.10 | up to 0.82 ms |
| On foot | 624 | 2,145 | 1.44 | 0.43 ms |

Standing on a 4 km ridge gives 643. Adding every shadow caster within 25 km gives 1,689, so size the instance buffer for 2,048. web-planet's 1,813 is an all-round count and agrees with mine.

### 4.3 Tiles built per frame [ran, 60 fps, real Asteria speeds]

Heights at 32 to 64 a frame were **never late** on any path (peak need 27). Maps, 768 slots, parents pinned:

| Path | 6 a frame: late frames, worst | 12 a frame |
|---|---|---|
| Scripted descent, 18 s | 160 of 1,080, 46 tiles | **6, 4 tiles** |
| Boost at 300 m, 1.1 km/s | 195 of 600, 14 | 14, 8 |
| Boost at 5 km, 17 km/s | 501 of 600, 26 | 64, 12 |
| Walk, 7.5 m/s | 0 | 0 |
| Spin on foot, 90 deg/s | all, 237 | 36, 10 |
| Spin on foot, 180 deg/s | all, 471 | all, 232 |

A late tile shows its parent's map, one level softer. For fast spins, use idle frames to fill a ring behind the camera at K = 1.5 (about 620 map tiles).

### 4.4 Budget at 1920x1200 on an M4

| Step | Cost | Basis |
|---|---|---|
| Select, sort, write instances | 0.3 to 0.9 ms CPU | [ran] for select, in Node. Today's moving cost is 1.4 to 3.7 ms median [audit] |
| Heights, 0 to 27 tiles | under 0.5 ms GPU | [est] |
| Maps, up to 12 tiles, only while moving | **1.2 to 12 ms GPU. Not known** | [est] 0.1 to 1 ms a tile, see below |
| Vertices, 1.4 M triangles | 1 to 1.5 ms GPU | [est] |
| Shading | see `05` | |

The map cost is the weakest number in this note. My arithmetic says 0.1 ms. SphereCraft's 128-texel source pass measured 0.52 ms on an M1 Pro, with a different function [code]. InertialRef's much heavier function works out at 0.6 ms for 4,761 samples on an M5; our map tile has 18,496 lighter ones. **Measure it first**, then set the tiles per frame from GPU time, not from a constant.

### 4.5 Never late, never swapped

1. A new child starts at the far end of its range, fully morphed. Its shape *is* its parent's shape. A missing tile therefore just stays at morph 1 and reads its ancestor's layer with a scaled UV.
2. Each height sample stores its own level and its parent's. Octaves fade by grid step, so the two differ, and the morph blends them.
3. As morph goes to 1, push the texture sample one mip softer. That matches the parent's map, so there is no sharpening pop.
4. Cracks. With K = 3 and morph starting at 0.75, 80,019 edge samples gave **0 violations** and no neighbours more than one level apart [ran]. At 0.65 it was 22%. At K = 2 it was 11% even from 0.75. The test covers edges inside a face only. Keep the skirt as a safety net.
5. Cube edges: some faces count an edge in opposite directions, so "slide to the even vertex" can pick different ends. InertialRef rounds toward the lower planet-fixed coordinate. Copy that rule.

### 4.6 The height function contract (shared with `03`)

`height(p) = macro(p) + sum of bands(p, height so far, slope so far, climate, rivers near p) + stamps(p)`

- `macro` comes from the world-generation maps. Same bicubic weights in both languages, and the JS side owns the numbers.
- Each band is a pure function of place. No band reads a neighbouring tile.
- About 14 octaves from 16 km to 2 m.
- Pick gradients from hash bits, not from a constant array (a Metal trap `03` documents).
- Use only `+ - * /`, `sqrt`, integer ops. `sin` and `pow` differ between GPUs and browsers.
- Compare integers, not floats, for any yes/no choice such as "is there a crater here".

**This disagrees with `03`, section 3.3.** That note builds each tile from its parent and reads heights back for contact. Building from the parent is cheaper: one octave a tile, not 14. But interpolating the parent gives a different height from evaluating the point, so JS can no longer answer "how high is it here?" on its own.
**Suggested settlement:** heights (mesh and contact) use the direct function, at 1,225 samples a tile. Maps may use the parent chain if the measured cost needs it, because a few millimetres do not matter in a normal map. Its 272-texel tiles would also need about 350 MiB for the 621 map tiles on foot. Ours need about 115.

### 4.7 Living with the two scenes

**Yes, one renderer can replace both.** The mesh sits at the camera. The vertex shader outputs camera-relative positions. One uniform sets the unit: 1 in the local scene, AU per metre in the orbital scene. Only one of the two draws the planet at a time, as now (`background()` hides `body.mesh`).

- Far or unselected planets keep the simple sphere, textured from the same world maps. Switch at about 100 px across, where both show the same texels.
- The local scene must use the CPU-side matrix. `highpModelViewMatrix` is already used for the orbital pass; set `renderer.highPrecision = true` for the local one.
- Draw the ground opaque. Remove `setFade` blending, the 2,300 m shrink and `globe.visible`.

**Planet-fixed frame.** Take `surfaceFrame`'s up/right/back from the planet, not the camera: the centre of the level 9 cell below the ship (19.5 km wide). Then `(x, z)` means the same place on every visit, and **existing tree code becomes persistent with no change**. The ship starts at an offset, so `position.set(0, world.orbit, 0)` in `launch` must change. Level 9 keeps offsets under 14 km, about 1 mm in f32. This could ship before the new renderer.

### 4.8 The adapter

`createTerrain(options)` and `createGeography(options)` keep their names and results.

| Call | New body |
|---|---|
| `heightAt(x, z)` | Tangent point to direction, JS height, minus sagitta. Ground rises along the radius, not along Y, so solve `x' = x / (1 + h/R)` once (4.7 m sideways at 10 km out and 3 km up) |
| `biomeAt(x, z)` | Same strings, from climate and height |
| `update(x, z, altitude, time)` | Select, queue, dispatch, write instances |
| `landingMargin(x, z)` | Distance outside the nearest pad stamp, else `Infinity` |
| `setFade(a)` | Sets `visible = a > 0` only. `draw` calls `update` at every altitude |
| `water` | Same uniforms |
| `survey`, `riverAt`, `revision` | **New on `claude/rivers-and-sun`.** Keep them. A finished survey raises `revision`, marks overlapping tiles dirty and eases the cut in over a second |
| `geography.uvAt` | Unchanged |
| `geography.heightAt`, `tint` | Read the macro maps |
| New: `contactAt(x, z)` | Interpolates the drawn triangle's three corners. For feet and landing gear only |

Two functions need a small edit: `applyDistantWater` and `applyRivers` read an `elevation` vertex attribute and tangent-plane `positionWorld`. Let them accept nodes, so the new mesh can pass its own.

### 4.9 The landing cove as a stamp

- **Fixed place.** Split the globe into level 5 cells (313 km). Each cell owns one site: the best coast or flat ground in it, found from the macro map. It is a pure function of planet and cell, so nothing is stored.
- **Fixed bearing.** Seaward (`-z`) is the downhill direction of the macro map there. No arrival heading.
- **Same code.** Run today's `guidedElevation` once in a worker, seeded by planet and site. Save two grids: 512x512 at 8 m, and 256x256 at 0.5 m for the pad. JS and WGSL read the same grids, so no port is needed.
- **Blend** into the planet from 1.6 to 2 km, not the present 3.4 to 18 km.
- **Outpost, reef and clearings keep their coordinates**, because at a site the local frame is the site's frame.
- The Land button flies to the site in the cell below, up to about 220 km away. The descent path needs that sideways move. "Land here" elsewhere adds only a small pad stamp, which can be saved with the visit.

### 4.10 Alternatives and why they lose

| Option | For | Why it loses |
|---|---|---|
| Keep the two planets, improve the blend | Least work | The swap is the complaint. Two functions never agree |
| GPU clipmaps | Constant cost | No addresses, so nothing persists or caches. No globe view |
| CBT 2024 | Elegant, 0.1 ms | f64 and int64, no licence, no baked maps. Would run the full height function per vertex per frame |
| Fully GPU-driven quadtree | No CPU select | Saves under 1 ms. Tile cache still needs the CPU. Revisit past 2,000 visible tiles |
| Virtual texture with feedback | Any texel density | Page table, read-back delay, popping pages. One layer per tile does the job |
| Depend on hello-terrain | MIT, TSL, ready | f32 positions (1 m error), no morph, rebuilds all tiles |
| CPU-built meshes (InertialRef) | Simple | Its own notes name mesh building as the slow step |

### 4.11 Work, in AI working time

| Step | Time |
|---|---|
| 1. Reversed depth, then check every pass by eye | 15 to 25 min |
| 2. Planet-fixed frame in today's code | 20 to 30 min |
| 3. JS + WGSL height twin, with a GPU test page comparing both | 40 to 60 min |
| 4. Quadtree, caches, instanced mesh, plain shading | 60 to 90 min |
| 5. Adapter, then delete the swap | 40 to 60 min |
| 6. Maps and real shading (with `05`) | 60 to 90 min |
| 7. Stamps and sites | 30 to 45 min |

About 4.5 to 6.5 hours in series. Steps 1, 2 and 3 can run side by side. GPU queue waits are extra.

Files: new `AsteriaPlanetTiles.js`, `AsteriaPlanetHeight.js`, `AsteriaStamps.js`. Rewritten `AsteriaTerrain.js`, `AsteriaGeography.js`. Edited `surfaceFrame`, `launch`, and the renderer constructor at html:2225.

## 5. Pinned three.js: what it can do [code]

The build calls itself `188dev` (`three.core.js:6`), not 187. Line numbers are in `vendor/three/build/three.webgpu.js` unless noted.

| Need | Status |
|---|---|
| `renderer.compute`, `computeAsync` | Yes (25809, 25944). The page already uses compute for stars and dust |
| `StorageTexture`, `StorageArrayTexture` | Yes (53356, 53552). `setMipLevel` picks the mip to write |
| `wgslFn` with `texture_storage_2d_array` arguments | Parsed (42922 to 42939). Not tried |
| Indirect draw and dispatch | Yes (51201, 50962). `geometry.setIndirect`. No multi-draw |
| `reversedDepthBuffer` | Yes, constructor only (22635). Uses `depth32float`, flips compares, shadow bias and frustum |
| `logarithmicDepthBuffer` | Yes, ignored if reversed is on (23433) |
| Render bundles | Yes, `BundleGroup` (52658). Little use for one instanced draw |
| `getArrayBufferAsync` | Yes (24971). Pass a `ReadbackBuffer` (53278) to reuse memory |
| Timestamps | `trackTimestamp` is **gone**. Use `GPUTimer` (about 54130) |
| `highpModelViewMatrix` | Yes (`three.nodes.js:17331`), also `renderer.highPrecision` (24065). Not with `InstancedMesh` |
| Storage buffer in a vertex shader | Yes, read-only (44404) |
| `rgba16float`, `r32float` storage | Yes. `r32float` filters only with `float32-filterable`, which is on here [audit] |
| `r16float`, `rg8snorm`, `r8unorm` storage | Only with `texture-formats-tier1`. Requested if present (38848), and on here [audit] |

## 6. Traps

1. **Array layers.** The app runs with 256 today. We need 768, and this M4 allows 2,048 [audit]. Ask the adapter, then pass `requiredLimits: { maxTextureArrayLayers }`. Asking for too much makes startup fail (49209).
2. **Writing to a layer.** `textureStore(tex, uv, v).depth(i)` fails to compile: the store is queued first, and `.depth` only changes a copy, so the layer is missing from the WGSL. Write `storageTexture(tex, uv, v).depth(i).toStack()`. hello-terrain documents this, and the pinned code has the same order.
3. **One dispatch for all jobs.** Each `renderer.compute()` call is its own submit. A kernel listed twice in one call sees only the last uniform values. Put jobs in a storage buffer and use the group's z as the job number.
4. `compute(count)` then passing a size **throws** (25809). Use `computeKernel()`.
5. `r16unorm` is marked unfilterable, in the spec and in three's bind layout. Do not plan on it for smooth heights.
6. Four storage textures per stage by default. Writing two maps with three mips is six. This M4 allows 8 [audit], so request 8, or use two dispatches where it is missing.
7. `maxStorageBufferBindingSize` defaults to 128 MiB. Heights at 19 MiB are fine. web-planet's 107 MiB is close to it.
8. `alphaTest`, `discard`, `transparent` or a depth write on the ground loses Apple's free overdraw removal.
9. Far must be finite: `makePerspective` gives NaN for `far = Infinity` in reversed mode (`three.core.js:11226`). Use `1e12`.
10. **Reversed depth is now live in main Asteria** (`webgpu_lights_galaxy.html`, `reversedDepthBuffer: true`). Four projection/depth assumptions had to be fixed alongside it: `ProgressiveLights.js` clip-space Z bounds with group `extent` (`clip.z >= 0 && clip.z <= clip.w + extent` when reversed), `AsteriaHologram.js` (`v.k = camera.reversedDepth ? point.z : 1 - point.z`), behind-camera `pos.z >= 0 && pos.z <= 1` guards in `webgpu_lights_galaxy.html` (`positionTarget`) and `AsteriaHorizon.js`, plus `fog: false` on the orbital atmosphere shell so raising `camera.far` in `AsteriaFlight.js` removes limb-glow slicing without tinting the sky.
11. **WGSL `select()` and inlining traps (from Pinionfall):** `select(a, b, cond)` evaluates both arguments, and WGSL inlines every function call site. In the prototype, `dress` was re-running the full 24-octave `terrain()` pass and the vertex shader was calling `place()` 3x; caching climate in a batch scratch buffer and splitting `placeMeta`/`placeOffset` eliminates both.
11. Band-limited heights change the average. If fine craters only dig, coarse tiles float above them. Centre each band on zero.
12. The cache must hold visible tiles **plus their parents**. InertialRef's fell short and the disk snapped between levels. Ours: 474 + 147 = 621 of 768 on foot.
13. A rivers survey changes ground that is already on screen. Ease it in, and re-seat anything standing on it.
14. JS `heightAt` per tree is too slow at 14 octaves. Move scatter to compute (as `05` proposes).
15. Flying 1,000 km inside one tangent frame still distorts `(x, z)`. Re-anchoring mid-flight is a later job: every module holding positions must be told.

## 7. Sources

Use = copy freely with the notice. Cond = extra terms. Info = read only.

| Source | Class | What we take |
|---|---|---|
| [CDLOD](https://github.com/fstrugar/CDLOD), Strugar | Use (MIT file; shader headers say zlib) | Selection, morph |
| [web-planet](https://github.com/theanandprasad/web-planet) | Use (MIT) | Proof on M4, own + parent heights, LRU slots, test ideas |
| [InertialRef](https://github.com/jonjaques/inertialref), ADRs 0015, 0021, 0023, 0055, 0075 | Cond (Apache-2.0, keep NOTICE) | Edge rounding rule, integer tests, cache sizing, r187 traps |
| [hello-terrain](https://github.com/kenjinp/hello-terrain) | Use (MIT) | Cube-face neighbours, layer store fix |
| [terrain-kit](https://github.com/vibegameengine/terrain-kit) | Use (MIT) | GPU quadtree in three.js, if needed later |
| [bevy_terrain](https://github.com/kurtkuehnert/bevy_terrain) | Use (MIT or Apache-2.0) | Integer tile + fraction coordinates |
| [SphereCraft](https://github.com/AI-Three-D/spherecraft) | Use (MIT) | M1 Pro tile timing, detail tiers |
| [Proland fork](https://github.com/LarsFlaeten/Proland_dev) | C++ Cond (BSD-3), **GLSL Info (GPL-3)** | Producer and cache model |
| [large_cbt](https://github.com/AnisB/large_cbt), [paper](https://arxiv.org/abs/2407.02215) | Info (no licence file) | Why not CBT |
| [libcbt](https://github.com/jdupuy/libcbt) | Use (MIT option) | Not needed |
| [nanite-webgpu](https://github.com/Scthe/nanite-webgpu) | Use (MIT) | Limits of meshlets in WebGPU |
| [Cube-to-sphere projections](https://jcgt.org/published/0007/02/01/) | Info | Mapping comparison |
| [Far Cry 5 terrain](https://media.gdcvault.com/gdc2018/presentations/TerrainRenderingFarCry5.pdf), [Call of Duty 2023](https://advances.realtimerendering.com/s2023/Etienne%28ATVI%29-Large%20Scale%20Terrain%20Rendering%20with%20notes%20%28Advances%202023%29.pdf) | Info | Budgets, feedback delay |
| [WebGPU](https://www.w3.org/TR/webgpu/), [WGSL](https://www.w3.org/TR/WGSL/) specs | Info | Limits, formats, reassociation |

## 8. Not known yet

1. **GPU time for one map tile on an M4.** Decides tiles per frame, and whether maps need the parent chain.
2. Whether real shader maths matches JS as closely as my emulation. I rounded every step to f32 in JS. A GPU may fuse steps. Needs a test page.
3. Whether the morph and map softening are truly invisible in motion. Needs eyes on a capture.
4. Crack behaviour across cube edges with tall relief. My test did not cover it.

