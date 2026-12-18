# 04 Atmosphere and clouds: one air, one cloud field, from orbit to the ground

Checked 17 December 2026 against commit 1232eb9. No GPU was used, so nothing here was rendered or timed by me.
Labels: **[READ]** I read the code or the paper. **[CALC]** I ran the arithmetic. **[SAID]** the source's own claim. **[EST]** my estimate. **[MEM]** from memory.

> **Later, from the prototype:** one density function did draw the clouds from deep space to inside the deck. At half size, 56 steps and no history it costs 4.4 ms on the ground and 8.3 ms from 450 km at 1920 x 1200. From deep space 10 steps cut 30.7 ms to 5.6, but hard edges then speckle, so the soft threshold in section 4.4 is needed. A plain 22-step air march at full size costs 2.5 to 4.9 ms, which is the case for the tables.

## 1. The answer

1. **One air**: Hillaire 2020. Three small tables per planet, baked once in compute, then one march function for the limb, the haze over ground and the sky. It replaces `coastalSky`, `planetAir`, the haze in `planetSurface` and the exponential fog.
2. **One cloud field**: a seeded weather cube map (low cover, high cover, storm, top height) fixed to the planet. The same WGSL density function reads it from 20,000 km to inside the deck. Detail fades by pixel size, never by altitude.
3. **Never paint cloud into the albedo again.** Today two unrelated cloud patterns are on screen together from 280 km down to 17 km.
4. **Write our own march, about 700 lines of WGSL**, using MIT parts. Do not adopt takram's clouds whole: the WebGPU port takes 11.6 ms a frame on an M4 mini at only 1440 x 900, and it draws nothing from whole-disc distance.
5. **March small, rebuild bigger**: trace at 480 x 300, rebuild at 960 x 600, lay over the full frame. This is Unreal's recommended mode for ground-to-space flight.
6. **Haze goes through `scene.fogNode`**: one hook, every fogged material, solid and transparent, no depth pass needed.
7. **Cloud shadow goes through one function** read by the sun light, the globe and the haze. That also gives light shafts.
8. Budget on a base M4 at 1920 x 1200: **about 3 to 4 ms** for air, clouds and cloud shadow [EST], and about 75 MB (50 with a smaller weather map).
9. **First slice: about 4 hours of AI time.** It fixes cloud entry without the terrain rebuild, and waits only on the storms branch merging.
10. Two causes of the "shit" entry are small bugs, found by calculation: the air almost vanishes at 150 km, and the cloud march takes no sample within 1 km of the eye when looking level.

## 2. What is wrong today [READ + CALC]

| Altitude | What the code does | What you see |
|---|---|---|
| Any | Cloud is mixed into the albedo of generated worlds (`planetTexture`, html 6128). One texel is 26 km at best | Soft smears that cannot move, cast depth or be flown through |
| 408 to 115 km | `planetAir` fades the limb out (`outside`, html 7143) while `coastalSky` only starts at 165 km (Sky 101, 465) | At 150 km on an Earth-size world the limb is at 4% and the new sky at 5.5%. **The atmosphere switches off just as you reach it** |
| 280 to 85 km | The slab clouds fade in over the painted ones (Sky 153) | Two different cloud maps at once |
| 88 to 17 km | Terrain fades in over the shrinking globe (Flight 291) | The painted clouds dissolve into bare ground |
| 60 km up | Looking 10 degrees down, each of the 11 steps is 1.6 km long, with no jitter | Flat slices and banding |
| In the deck | Looking level, the step is 1,909 m and the **nearest sample is 955 m away**. At 10 degrees down it is 249 m | No whiteout, no wisps, nothing streams past |
| In the deck | The scripted descent crosses 3.2 to 1.25 km in **0.94 s** | It is over before it registers |
| Any | Light is one difference of two noise samples. No march to the sun, no multiple scattering | Grey cotton, no bright tops or dark bases |
| Any | Extinction is 0.0025 to 0.0063 per m. Frostbite quotes measured water cloud at 0.04 to 0.12 | Ten times too thin, so no sense of entering |
| Under 500 m | Clouds fade out between 13 and 1.4 degrees above the horizon (Sky 154) | A bare ring of sky where the cloudscape should be richest |
| Ground | Fog is `FogExp2` with one colour and no height falloff along the ray | Haze that does not match the sky behind it |
| Ground | No cloud shadow. The renderer is created with no options, so the ground scene has **no anti-aliasing**, and bloom only covers the orbital pass | Flat light, jagged edges, no sun glow |

Other facts: `planetAir` uses a fixed scale height of 1/340 of the radius, which is 18.7 km at Earth size and the same shape on every world. Orbit lights with a factor of 5.25 and the ground with a sun of 2.2 plus a fill of 1.45, so the two are not in one unit.

## 3. Findings

### 3.1 Atmosphere models

**Hillaire 2020** [READ: paper and HLSL]. https://sebh.github.io/publications/egsr2020.pdf, code https://github.com/sebh/UnrealEngineSkyAtmosphere (MIT, Epic Games). **USE DIRECTLY**.
- Transmittance table, then a multiple-scattering table that sums all orders in one step. No per-order loop, so it copes with thick air where Bruneton's needs many passes.
- Sky-view table: the sky for this eye, with rows packed at the horizon. Aerial perspective volume: haze for the view frustum.

| Table | Size | Steps | GTX 1080 | iPhone 6s |
|---|---|---|---|---|
| Transmittance | 256 x 64 | 40 | 0.01 ms | 0.53 ms |
| Multiple scattering | 32 x 32 | 20, 64 directions | 0.07 ms | 0.12 ms |
| Sky view | 200 x 100 (96 x 50 on phone) | 30 (8) | 0.05 ms | 0.27 ms |
| Aerial perspective | 32 x 32 x 32 (x 16) | 30 (8) | 0.04 ms | 0.11 ms |

- Whole sky 0.31 ms at 720p. From space the sky-view table wastes texels, so the paper switches to a per-pixel march: 0.5 ms total. With 32 shadowed steps for shafts: 1.0 ms.
- Limits it states: hue drifts in very dense coloured air, and strongly forward-scattering haze is less exact. Both matter for our Venus type, where we tune by eye anyway.

**Bruneton and Neyret 2008, and the 2017 code** [READ: 2017 code; the 2008 PDF would not download]. BSD-3. https://github.com/ebruneton/precomputed_atmospheric_scattering. **USE DIRECTLY with notice**.
- 4D table stored as 256 x 128 x 32, about 8 MB at half float. Hillaire measured 250 ms to rebuild it on a GTX 1080. One build per planet is affordable, but aerial perspective comes from the difference of two lookups, which breaks up at the horizon. KSP2 reported the same (note 06). Not for us.

**webgpu-sky-atmosphere** [READ]. MIT. https://github.com/JolifantoBambla/webgpu-sky-atmosphere. **USE DIRECTLY**.
- Clean WGSL of all four tables, with two suns and a full-azimuth sky table. Its README also advises the per-pixel march above a set height, for a smoother exit to space.
- It drives its own pipelines. Lift the WGSL functions into `wgslFn`, not the library.

**takram three-atmosphere** [READ]. MIT. https://github.com/takram-design-engineering/three-geospatial. **USE DIRECTLY**.
- The WebGPU side is TSL and current (0.19.1, May 2026). It keeps Bruneton's table for single scattering, takes multiple scattering from Hillaire's, and **marches between eye and surface by default** because that "completely eliminates" precision artefacts.
- Parameters are compiled in as constants, so each new air rebuilds every program (InertialRef ADR 0077). Bad for a game with a new planet every minute. Ours must be uniforms.

**web-planet** [READ]. MIT, raw WebGPU, tested on an M4. https://github.com/theanandprasad/web-planet. **USE DIRECTLY, structure not tuning**.
- Three tables once, then one per-pixel march of 32 steps for sky, haze and limb. No altitude switch at all. With full-resolution clouds its **whole frame is 7.6 ms at 22,000 km and 14.2 ms at 5 km**, 1080p, M4 10-core, Chrome 155 [SAID]. This is the best evidence we have for our machine.
- Its day-side picture is washed out and its clouds are blocky. Two causes: a 19.5 km weather texel, and a hard density threshold with no softening by pixel size.

**Analytic options.** Sebastian Lague's shader (MIT, [READ]) bakes optical depth only, has single scattering, and calls its ground dimming "a hacky mess". No multiple scattering means brown, dark twilight. Schüler's Chapman-function chapter (GPU Pro 3) gives optical depth without a table; I could not open it. Keep the idea only for tiny distant planets. **INFORMS ONLY** for the book.

**Other worlds.**
- Costa et al. 2020 (OpenSpace), https://arxiv.org/pdf/2010.03534 [READ]: Mars gas scattering in the ratio 1.29 : 3.06 : 7.64, scale height 8.0 km for gas and 11.1 km for dust. The table prints the exponent as 10^-3 per metre. That cannot be right: my own CO2 figure matches its digits at 10^-7 per metre [CALC].
- Schneegans et al. 2024, https://doi.org/10.1111/cgf.15010 (paper CC BY) [READ in part]: the blue glow round the Martian sun comes from dust that throws blue light forward more tightly than red. So **haze needs its own forward factor per colour channel**. One `vec3` gives us blue sunsets for free.
- Frostbite 2016 makes the same point and eye-balled its Mars numbers.
- Outerra and SpaceEngine: both reported to use Bruneton's model. I could not open either site's technical posts, so treat as [SAID].

### 3.2 Clouds

**Schneider, Horizon Zero Dawn 2015** [READ, slides]. INFORMS ONLY.
- A world weather map holds cover, rain and type. 128³ shape noise, 32³ detail, 64 to 128 view samples, 6 light samples. About 20 ms raw on PS4, about 2 ms once only 1 pixel in 16 is traced per frame.

**Nubis, Evolved 2022** [READ, slides]. INFORMS ONLY.
- Density is `noise - (1 - profile)`, with `profile = height curve x cover`. Step: `3 m + 60 m x distance / 16,384 m`. 96 to 180 view samples and 10 light samples on PS5, 60 to 90 and 6 on PS4. Superstorm 2 to 3 ms on PS5 at 1080p, up to 4 ms on PS4 at 540p.
- Fly-through clouds went from 4.2 to 1.3 ms by stepping with a distance bound.
- Lightning inside cloud, almost free: `(1 - d/radius)^12 x (1 - saturate(5 x density))`.
- Reprojection moves the stored point by wind before projecting it. We need that too.

**Nubis Cubed 2023** [READ, slides]. INFORMS ONLY.
- Voxel clouds, 512 x 512 x 64 at 8 m. Cost 10 to 12 ms at 960 x 540 before work, 2.2 to 4.0 ms after. Storing summed light saved about 40%.
- **The trick we want: cloud nearer than 200 m is drawn at 480 x 270, the rest at 960 x 540. "Saves around 50%".** Near cloud is blurry on screen, and it is the costly part of an entry.
- The voxel store is for a small authored area, not for a planet.

**Hillaire, Frostbite 2016** [READ]. https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016-pbs-frostbite-sky-clouds-new.pdf INFORMS ONLY.
- An integral that keeps energy with few samples: 21 samples match 512. Multiple scattering as 2 or 3 fading octaves. Two-lobe phase.
- Mean cloud depth weighted by transmittance, so haze is applied once. Overcast must dim the haze below it.
- 1.60 ms at 1080p on Xbox One at half resolution with 16 samples.

**Unreal, Hillaire 2020 slides and docs** [READ]. INFORMS ONLY.
- **Beer shadow map**: per sun texel store front depth, mean extinction, largest optical depth. `T = exp(-min(B, G x max(0, d - R)))`. Better than exponential maps at low sun.
- Cloud mode 0: trace at quarter, rebuild at half, lay over full. The docs recommend it for fast movement and ground to space. Sunset colour needs the sun's transmittance per step, not one value.

**takram three-clouds** (MIT, WebGL only) [READ].
- Up to 500 steps of 50 to 1,000 m, 8 scattering octaves, 2 sun steps plus three 512² Beer maps, 16-frame 4 x 4 rebuild.
- Frame rate [SAID]: iPad Pro M4 at 2420 x 1520, Medium 60, High 43 to 55. M3 Max at 4K, High 92 to 95 with the rebuild and 31 without.
- Their list of known faults: smearing in the rebuild, seams in the weather tiling, **no global cover and no view from space**.

**three-clouds-webgpu** (MIT, unofficial port, three 0.187.0 exactly) [READ: docs]. https://github.com/johnfewell/three-clouds-webgpu. USE DIRECTLY for parts.

| Their latest run, M4 mini, whole simple page, 11 Nov 2026 | ms |
|---|---|
| 1440 x 900 | 11.6 |
| 2880 x 1800 | 23.2 |

- An October run read 9.4 and 21.0. Our 1920 x 1200 canvas lies between the two sizes, so roughly 14 to 15 ms [EST], before any ground. The shadow maps alone are about 3.7 ms for 3 x 512² x 50 steps.
- InertialRef uses it (Apache-2.0, ADR 0076 to 0082) [READ]: 15.1 ms on the ground and 22.4 ms from 400 km on an M6 mini at 1080p. Steps had to stay at 200 to 300 m from orbit or cumulus turned to specks. It draws nothing from the whole face, so Earth fades to a textured deck at 316 km, with different weather on each side.
- 27,000 lines, tied to takram's packages and one tangent frame. It is untested on our 188dev build.

**webgpu-skyscape** (MIT) [READ]. https://github.com/nagoya0/webgpu-skyscape. USE DIRECTLY for parts.
- The same clouds as about 1,000 lines of **plain WGSL behind `wgslFn`**. This fits Asteria's style best: lift phase, scattering octaves, Beer map march and variance clipping from here. 2.7 to 2.9 ms for its whole 1080p frame on an RTX 4070 [SAID].

**DCS white paper** [READ]: a 400 km draw radius on a round Earth. They found fog near the ground should not share the cloud march, because thin dense fog smears under reprojection. So ground fog belongs in the haze volume, not the cloud pass.

**Star Citizen** [SAID, PCGH on the September 2026 report]: three cloud modes: half, temporal, and a quarter mode that uses **no history**. They also had cloud shadow maps go stale after fast camera moves.

**Not found or not read.** I found no technical source for Microsoft Flight Simulator or No Man's Sky clouds. The Red Dead 2 deck (238 MB) would not download. Hillaire's slides say it traced at quarter resolution with temporal upsampling and used exponential shadow maps.

### 3.3 What this means

1. From space, a thin layer does not need many samples, it needs a **good 2D map and soft thresholds**. In the deck it needs many short steps near the eye. One function with step length and detail tied to pixel size does both.
2. Everyone who uses two cloud systems has a seam: KSP2, InertialRef, Asteria.
3. History is worthless during entry. The design must look right with **spatial samples alone**.

## 4. Recommended design

### 4.1 New files

| File | Holds |
|---|---|
| `AsteriaAir.js` | Parameters per planet, the tables, `airMarch`, the haze volume, `fogNode`, sky colour |
| `AsteriaClouds.js` | Weather cube, noise, `cloudDensity`, `cloudMarch`, Beer maps, trace, rebuild, overlay mesh |
| `AsteriaWeatherMap.js` | Bakes the cube. The same function in plain JS gives the CPU the weather at one point |

`createSky()` keeps its present signature and returned fields, so Flight, Water, Sound and Outpost need no change.

All shaders work in **planet-fixed kilometres**, with the eye's height kept as its own number. Keep the present trick in `vapour` that finds height without subtracting two planet-sized numbers.

### 4.2 Air

| Item | Size, format | Steps | When | MB |
|---|---|---|---|---|
| Transmittance | 256 x 64 rgba16float | 40 | once per planet | 0.13 |
| Multiple scattering | 32 x 32 rgba16float | 20 x 64 | once | 0.01 |
| Sky irradiance | 64 x 16 rgba16float | 16 x 48 | once | 0.01 |
| Sky view | 256 x 144 rgba16float, full azimuth | 24 | every frame below half the air's height | 0.28 |
| Haze volume | 96 x 60 x 48, 2 x rgba16float (light, colour transmittance) | 2 per slice, one column per thread | every frame | 4.4 |

- Slices at `D x (k/48)²`, with D the horizon distance up to 600 km. Each column adds as it goes. Hillaire's reference code starts again from the eye for every slice, which is 16 times the work.
- **Above half the air's height** (about 50 km on Earth) use `airMarch` per pixel with 16 jittered steps. Blend between 40% and 60%. Both evaluate the same integral, so only rounding differs.
- The orbital globe and limb use the same `airMarch` in their own materials, with 8 steps when the disc is under 300 px. The limb mesh becomes a sphere at the top of the air.
- **Ground haze**: `scene.fogNode` reads the volume at `screenUV` and view distance. It overrides `scene.fog` in the pinned build (webgpu 18465) and reaches every material with `fog: true`. Keep the underwater fog as a branch, mixed by `water.y`.
- **Sun colour**: the key light, terrain, water and cloud all take the transmittance table. The sun goes orange by itself.
- **Sky light**: replace the hemisphere light with the irradiance table, later with the 9 coefficients in note 05.
- **One unit**: 1.0 is a white surface facing the sun above the air. Convert orbit's 5.25 and the ground's 2.2 to it, then set one exposure. Without this the planet changes brightness at launch.
- **Two suns**: the tables do not depend on the sun. Loop over both in the march and the sky view. Cost is about 1.6 times for those two passes [EST].

### 4.3 The weather cube

Bake six faces with a fragment shader into a `CubeRenderTarget`, rgba8 with mips. **1024 a face for the chosen planet** (9.8 km a texel, 32 MB), 64 for others. Note 03 lists 512. That gave web-planet its blocky look, so I ask for 1024.

| Channel | Meaning |
|---|---|
| R | Low and middle cloud cover |
| G | High ice cloud cover |
| B | Storm: rain, lightning, dark base |
| A | Top height, as a share of the deck's maximum |

Recipe for a wet world, from climate and seed:
1. Bands by latitude: rising air near the equator with tall tops, clear skies near 25 degrees, storm tracks at 40 to 60, low grey decks near the poles. Slow spinners get fewer, wider bands. Tidally locked worlds get one cap under the sun.
2. 8 to 24 cyclones: placed by seed, twisting the sample point by `angle x exp(-r²/R²)`, opposite spin in each half.
3. Curl-noise warp in three sizes, which draws out fronts.
4. Trade cumulus: low cover, small cells, streets along the wind. Sheet cloud off cool west coasts, from the land mask.
5. Earth: bake the existing cloud map (`mask.b`) into R and derive the rest.

- **Motion**: read the cube twice, shifted along the wind by two clocks half a period apart, and blend. No smearing, no re-bake.
- **Finer than the cube**: add octaves of the 3D noise on tiles of 74 and 37 km, then the shape noise, each faded out as it nears a pixel.
- **On the CPU**: evaluate the same function at the ship about twice a second for rain, sound and storm strength.

### 4.4 Density and light

```
fp    = t * pixelAngle                       // metres one pixel covers
w     = weather(n, fp)                       // cube mip from fp, plus octaves
hn    = (h - base) / (w.top * deckHeight)
dim   = w.low * rise(hn) * fall(hn, w.top)
n     = shape(p/9.1km) and detail(p/1.3km), each -> its mean as fp nears its cell size
far   = smoothstep(100 m, 4 km, fp)
width = mix(0.35, 1.0, far)                  // hard edges near, soft far
dens  = saturate((dim - (1 - n) * erosion * (1 - far)) / width)   // far = 1 gives dens = dim
```

- `far` is the fix for web-planet's blocky look. At a distance the result is plain cover. Choose `erosion` so that the average of `dens` over the noise stays near `dim`. Then a place keeps its opacity on the way down. Put that in a CPU test.
- Shape: 128³ rgba8, 8 MB, Perlin-Worley and Worley in four channels, baked in compute from `TileableVolumeNoise` (MIT). Detail: 32³. Replaces the 64³ value noise.
- Extinction 0.03 to 0.05 per m, so you see 60 to 100 m inside a cumulus.
- Light per step: 2 short samples to the sun, then the Beer map, then three fading scattering octaves with a two-lobe phase (0.8 and -0.25). Sky light from the irradiance table times `sqrt(1 - dim)`. Sun colour **per step** from the transmittance table, which gives the orange tops and blue bases.
- Use Frostbite's energy-keeping integral, so few steps are enough.

### 4.5 Steps

| Where the eye is | Steps | Length |
|---|---|---|
| Over 2,000 km | 6 to 8 | spread between the base and that column's own top. Far cover is smooth, so few are enough (InertialRef needed 200 to 300 m steps because its far cloud kept its hard puffs) |
| 2,000 to 250 km | 8 to 24 | as above, jittered |
| 250 km to the deck top | 24 to 48 | 150 m at entry, growing 4% a step |
| Within 2 km of the deck, or inside | 12 near + 36 far | near: 4 to 200 m, each 1.39 times the last. Far: 25 m growing 10% a step, reaching 7.7 km |
| Below | 32 | span / 32. Keep the horizon clouds: haze fades them, not a mask |

Stop at 1% light left. Read the weather first and take double steps in clear air.

### 4.6 Entry effects, inside the same march

1. **Near field**: the 12 short steps. This alone brings whiteout and passing wisps.
2. **Speed**: squash the noise coordinate along the velocity by `1 / (1 + v x dt / cell)`. Wisps turn into streaks at 3 km/s and back to puffs at hover.
3. **Rags above and below**: let the top and base vary by 300 m with noise, so the first wisps arrive before the deck.
4. **Light**: brighter toward the sun, darker with depth below the top. Ease exposure over 0.4 s so the break-out flares.
5. **Droplets on the cockpit glass**, and engine light on near cloud. Later.
6. **Lightning**: keep the storms branch's `strike` term as it is, and add the Nubis glow.
7. **Time**: give the deck 2.5 to 3 s in `altitudeAt`. Suggested points: 9.5 s at 9,700 m, 11 s at 4,200 m, 14 s at 900 m, 17 s at 56 m, 20 s down. The slopes need tuning.

### 4.7 Shadow

- Beer maps: 3 cascades of 512² rgba16float, half-widths 4, 24 and 160 km, snapped to texels. 24 steps. **One cascade a frame**, all three after a jump of more than 10% of a cascade's width, or they go stale as Star Citizen's did.
- One function, `cloudSun(p)`: the Beer map when near, and the weather cube read along the sun ray beyond 160 km and from orbit.
- Readers: `key.colorNode` (all lit materials at once, nodes 37932), the globe, water, the haze volume. The haze volume is what makes light shafts.
- Overcast: multiply the sky view and sky light by the mean cloud transmittance overhead.

### 4.8 Where each pass goes in the frame

Surface mode today: `world.background()` draws the galaxy and orbital passes with bloom, `clearDepth()`, then `world.draw()` ends with `renderer.render(scene, camera)` (Flight 320), then the cockpit. Each of these also runs a full-screen output pass.

| # | Pass | Where in the code |
|---|---|---|
| 0 | Air tables and weather cube | When a planet is chosen, with `promotePlanet`. Compile the cloud pipelines here too |
| 1 | Galaxy, suns, moons | `world.background()`, unchanged |
| 2 | Sky view, haze volume, one Beer cascade | In `draw()` just after `water.update`, before line 320. New `sky.render(renderer)` |
| 3 | Cloud trace 480 x 300, two rgba16float targets (light + opacity; depth) | Same call |
| 4 | Rebuild to 960 x 600 with history | Same call |
| 5 | Local scene: sky dome, globe, terrain, water, all with `fogNode` | Line 320 |
| 6 | Cloud overlay | Inside pass 5, as the mesh now called "Cumulus and cirrus" at order 50, so rain (51) and shafts (52) keep working |
| 7 | Ship, rain, bolts | Inside pass 5 |
| 8 | Bloom, tone map | To be added for the ground. Today only orbit has bloom |

**The overlay** needs no second haze pass. With `Tc` the cloud's transmittance, `C` its light and `L`, `T` the haze volume read at the cloud's mean distance:

`colour = (1 - Tc) x L + T x C`, `alpha = 1 - Tc`, premultiplied over the scene, which already has its own haze.

**Clouds against mountains**, in two stages:
- First: write the cloud's front distance as the overlay's depth. Hardware depth testing hides cloud behind peaks, as the shell does today. A peak that stands inside a cloud gets a hard edge.
- Later: split pass 5 into solid + water, then clouds, then everything above them (InertialRef ADR 0063 did this). The trace then stops at real depth.

**Orbital view** (several planets on screen): clouds and air run inside the globe's material at full resolution with MSAA, using the same functions. No extra passes.

### 4.9 Rebuilding from a small trace

- Each traced pixel covers 4 x 4 on screen. The ray moves through the four half-resolution positions in turn, plus noise.
- Reproject with the cloud's mean distance, the wind shift, and the **camera movement computed in doubles on the CPU**. At 24 km/s the eye moves 410 m a frame; for a deck 50 km away that is about 8 pixels, which reprojection handles.
- Trust history by `1 - saturate(move / (0.04 x distance))`. In the deck it falls to zero, so near cloud is fresh every frame and blurred slightly instead. That is safe: near cloud is soft, as Nubis Cubed shows.
- Clamp history to the local mean and spread. Reject off-screen points and jumps in depth.
- Noise: our own 128² void-and-cluster tile plus the golden ratio per frame, 16 KB. **Do not ship takram's `stbn.bin`**: its origin is not stated, and webgpu-skyscape reports it may come from NVIDIA's non-commercial pack (their ADR 0038; I did not verify).

### 4.10 Cost and memory

| Pass, 1920 x 1200, base M4 | ms [EST] | Based on |
|---|---|---|
| Sky view + haze volume | 0.3 to 0.5 | Hillaire's GTX 1080 figures, M4 taken as 2 to 2.5 times slower [MEM] |
| One Beer cascade | 0.5 to 0.7 | The port's 3.7 ms for three at 50 steps |
| Trace, 144,000 rays, up to 48 steps | 1.2 to 2.0 | web-planet's full-resolution march inside its 14.2 ms |
| Rebuild | 0.2 to 0.3 | 0.58 M pixels |
| Overlay | 0.3 to 0.5 | One read, full screen |
| **Total near the deck** | **2.5 to 4.0** | Note 05 leaves 3 to 8 ms for sky, clouds and water |
| From orbit, in the globe material | 1.5 to 3.0 | 6 to 8 cloud steps and 16 air steps on disc pixels |

Memory: air 5 MB, weather 32, noise 8, Beer maps 6, trace and history 20. **About 70 to 75 MB for the chosen planet**, or about 50 with a 512 cube.
Quality levels: trace size, then far steps 36 to 20, then Beer cascades 3 to 2. Do not cut the near steps.

### 4.11 Altitude by altitude (Earth size)

| Altitude | Pixel at the ground | Ground | Air | Clouds | What changes |
|---|---|---|---|---|---|
| Over 20,000 km | over 21 km | Globe material | 8 steps in material | 6 steps, cube mip 1 and up | Nothing |
| 20,000 to 10,000 km | 21 to 11 km | Globe material | 16 steps | 6 to 8 steps, full cube | Detail fades in |
| About 10,000 km (launch, 2.58 radii) | 11 km | Same material, local scene | Overlay path takes over | Same function, small trace | **The only change of pass.** Mix both cloud layers as premultiplied colour over 0.5 s in the overlay shader |
| 10,000 to 400 km | 11 km to 0.4 km | Globe | Per-pixel march | 8 to 24 steps, octaves in | Cloud shadow from the cube |
| 400 to 160 km | 420 to 170 m | Globe | Per-pixel march | 24 steps, shape noise in | Limb stays at full strength, so no gap at 150 km |
| 160 to 88 km | 170 to 93 m | Globe | Per-pixel march | 32 to 48 steps | Beer maps fade in |
| 88 to 17 km | 93 to 18 m | Terrain fades in **under an unchanged cloud layer** | March to tables, 60 to 40 km | 48 steps | Cloud hides most of the terrain swap |
| 17 km to deck top | 18 to 4 m | Terrain | Tables | Detail noise, rags | Pass through the ice veil at 8 to 9 km |
| In the deck | under 4 m | Hidden | Haze volume | 12 + 36, no history | Whiteout, streaks, lightning |
| Below | under 2 m | Terrain | Tables, dimmed by cover | 32 steps | Flat dark bases, shafts, moving shadow, rain curtain |

For other worlds scale by the air's top and the deck's top, not by fixed kilometres.

Mix cloud layers **as colour and transmittance in one shader**. Fading two overlays against each other leaks: at the halfway point a solid cloud would show 25% of the ground [CALC].

### 4.12 Nine surface types

Gas scattering is per 1,000 km (R, G, B). H is scale height. "Haze" is scattering per km at the ground, with the share not absorbed and the forward factor per colour. All are starting values [EST] except Earth's, which are Hillaire's.

| Type | Gas, H | Haze, H | Absorber | Sky and sunset | Clouds |
|---|---|---|---|---|---|
| **earth** | 5.8, 13.6, 33.1; 8 km | 0.004 to 0.016, 1.2 km, 0.9, g 0.8 | Ozone layer at 25 km: 0.65, 1.88, 0.085 | Blue; gold to red with a violet band | Water. Base 1.2 km, tops 3 to 12, ice at 9 |
| **ocean** | 1 to 2 x earth; 8 to 10 km | 0.008, 1.5 km, 0.97, g 0.8 | Half ozone | Paler, milky horizon; peach | Water. Base 0.7 km, more cover, strong cyclones |
| **desert**, thin (60%) | 0.12, 0.28, 0.68; 11 km | Dust 0.02 to 0.06, 11 km, (0.97, 0.90, 0.72), g (0.65, 0.72, 0.82) | In the dust | Butterscotch; **blue glow round the sun** | Dust storms from the B channel, 0 to 20 km. Thin ice cloud |
| **desert**, thick (40%) | 4, 9, 22; 8 km | Dust 0.03, 3 km, (0.96, 0.88, 0.70) | None | Pale tan; deep orange | Rare dust walls, few cumulus |
| **rock** | None | None | None | Black, stars by day, hard light. Also zero the fill light | None |
| **lava** | 0.12, 0.29, 0.70; 18 km | Ash 0.03 to 0.08, 4 km, (0.80, 0.70, 0.58) | Sulphur, in blue | Brown-black; dull red. Lit from below by lava near vents | Ash plumes from vents, dark, orange undersides |
| **ice** | 0.8, 1.9, 4.8; 10 to 16 km | Ice dust 0.002, 0.8 km, 0.999, g 0.85 | None | Deep navy overhead; cold pink. Halo round the sun later | High veils, ground fog in basins |
| **cloud** (Venus) | 50, 120, 290; 16 km (a tenth of real) | 0.01, 16 km | Blue, spread like the gas: 2, 15, 70 | Orange murk below, cream above; sun never seen | One full deck, 45 to 65 km, 0.5 to 1 per km. A long amber tunnel |
| **gas** (Jupiter) | 2.3, 5.3, 13; 24 km | 0.003, 24 km | Blue-brown in the deck | Tan haze; soft gold | Three decks: 0, -35 and -75 km, towers up from the lowest. Below that, dark |
| **neptune** | 5.2, 12.2, 30; 20 km | 0.002, 20 km | Methane, in red: 20, 2, 0 | Cyan; pale sunset | Smooth deck at 0, bright streaks at +40 km casting shadow |

- Data needed: gas (strength, H, absorption), haze (strength, H, absorption, forward factor), one tent-shaped layer, top height, ground albedo. About 12 `vec4` uniforms.
- Scale height: `H = 8.0 x (T/255) x (29/molar mass) / gravity` in km. `planet.temperature`, `gravity` and `atmosphere` already exist. `atmosphere` becomes the strength multiplier, up to 30% by seed.
- Top of the air: 12 times the larger H, at most 8% of the radius.
- Gas worlds have no ground (`canLand` is false), so light and cloud simply thicken to dark. Set a crush depth near -120 km.

### 4.13 First slice: about 4 hours of AI time

Goal: one cloud pattern from orbit to the ground, and an entry you can feel. No terrain work.

| Step | Work | AI time |
|---|---|---|
| 0 | **Close the 150 km gap.** Keep `planetAir` until `coastalSky` is in: change its fade to run between 165 and 60 km in real kilometres, so the two always add to one. A few lines | 10 min |
| 1 | `AsteriaWeatherMap.js`: cube bake for wet and cloudy worlds; Earth from its existing map | 45 min |
| 2 | Stop writing cloud into the albedo in `planetTexture`. Globe material reads the cube with `cloudDensity` at 6 steps, plus shadow | 35 min |
| 3 | `AsteriaClouds.js`: new noise, march, near field, streaks, per-step light. Trace at 960 x 600 with **no history**, noise jitter, small blur | 75 min |
| 4 | Overlay mesh replaces `coastalCloudShell` + `coastalVapour` at order 50 | 25 min |
| 5 | Slower crossing in `altitudeAt` | 10 min |
| 6 | Tests (mean opacity against pixel size; JS and WGSL weather agree) and captures at 400, 150, 60, 12, 3, 2 and 0.5 km | 45 min + GPU queue |

Expected cost about 3 to 5 ms [EST], against 33 to 55 noise reads a pixel at full resolution today. Steps 0 and 5 can ship alone as a quick win.

After that: **slice 2** the air tables, `airMarch`, `fogNode`, one light unit (2 to 3 h). **Slice 3** smaller trace with history, Beer maps, shafts, shadow on the ground (2 to 3 h). **Slice 4** the other seven types (1.5 to 2 h). **Slice 5** split pass, soft mountain edges, ground bloom (1 to 1.5 h).

### 4.14 Living with `claude/allweather-storms` [READ in its worktree]

It is uncommitted work in `AsteriaSky.js` (206 changed lines), `AsteriaWeather.js` (136) and new curtain, lightning and precipitation modules.

- **Do not start slice 1 in `AsteriaSky.js` until it merges.** Steps 1 and 3 are new files and can start now. Step 4 is then one swap.
- Keep every field it returns: `changeable, swell, storm, rain, snow, shelter, strike, light, glow`, and the options on `update()`.
- Carry its cloud changes over: the `strike` uniform (eye-relative metres, reach in w) and the glow spread with its `near` easing. Five lines.
- It repeats `1250 - 480 x storm` as the cloud base about seven times across the sky and curtain modules, and passes it to the rain. Export one `deckBase(storm)` and keep these numbers in slice 1.
- Its curtain wraps the sky dome and expects premultiplied light and cover. The new sky must return the same.
- **A mismatch to settle**: its fronts repeat every 4.9 km (`sin(along / 780)`). The globe's storms are hundreds of kilometres wide. Treat its fronts as rain cells **inside** a storm: multiply `strengthAt()` by the cube's B channel at the ship. Otherwise it rains every 5 km on a clear-looking world.

## 5. Traps

**Pinned three (188dev), checked in `vendor/three/build`**
1. No cube storage texture: only 2d, 2d array and 3d (webgpu 45508). Render the weather cube's faces instead. Cube mips are supported.
2. No 3D mip generation: there is no 3D entry in the mip shader (40121 on). Set `generateMipmaps = false` on every storage texture. The default is **true**, so a 2D one also rebuilds its mips after each write.
3. No limits are requested, so WebGPU defaults hold: 4 storage textures and 16 sampled textures a stage, 32 bytes of colour targets a pixel. Our trace uses 16 bytes.
4. `renderer.compute(node, size)` throws for nodes made with `compute(count)`. Use `computeKernel()`.
5. `light.colorNode` replaces colour **and intensity**. Multiply intensity back in.
6. `scene.fogNode` wins over `scene.fog`. Keep `scene.fog` alive: Flight 290 uses its density to detect storms.
7. The build ships only `BloomNode`. `TRAANode`, `TAAUNode`, `TemporalReprojectNode` and `GodraysNode` exist upstream (MIT) at the same revision, and the core functions they import are exported here. None is needed for clouds.
8. `velocity` covers meshes, not clouds. Write our own reprojection.
9. With MSAA on the ground scene (note 05 wants it), the depth is multisampled: read sample 0, and keep it stored.

**Depth.** The near plane falls to 0.065 m on the ground and the buffer is 24-bit. One step is then 92 m at 10 km and 825 m at 30 km [CALC]. `fogNode` avoids this by using view distance. The later depth-clipped trace needs `reversedDepthBuffer: true`, which the build supports. Test the galaxy and cockpit passes first.

**Precision.** At 6,371 km a 32-bit float steps by 0.5 m. Form noise coordinates as `fract(eye / tile)` in doubles on the CPU, plus `ray x distance / tile` in the shader.

**Planet turn.** The orbital globe spins; the local scene is frozen at entry. Always read the cube in planet-fixed directions, or the weather jumps at launch.

**Look.**
- Cloud worlds and generated worlds bake cloud into colour that `AsteriaGeography.decode` later unmixes for the ground tint. Remove both together.
- Do not thicken the air to make the limb bigger from far away. It would no longer match the ground. Let bloom do it.
- Jitter without a blur looks like static on a still camera. Slice 1 must hold the noise pattern still when the ship is still.
- Pipeline build: the port saw about 450 ms of stall on its first cloud frame, and compiling ahead did not remove it. Draw one tiny cloud frame when the planet is chosen, never first at entry.
- `fogNode` also reaches the globe in the local scene. Its material must drop its own haze there, or the air counts twice.

**What not to do**: 3D voxel clouds for a planet; a separate cirrus painting; a second cloud system for orbit; temporal rebuild as the only source of quality.

## 6. Sources

| Source | Licence class | Use |
|---|---|---|
| [Hillaire 2020 paper](https://sebh.github.io/publications/egsr2020.pdf), [code](https://github.com/sebh/UnrealEngineSkyAtmosphere) | Code MIT: USE | All air tables |
| [webgpu-sky-atmosphere](https://github.com/JolifantoBambla/webgpu-sky-atmosphere) | MIT: USE | WGSL of the tables, two suns |
| [web-planet](https://github.com/theanandprasad/web-planet) | MIT: USE | One-field structure, M4 timings, split of air and cloud |
| [three-geospatial](https://github.com/takram-design-engineering/three-geospatial) | MIT: USE, not its noise file | Cloud density, Beer map tail, noise bake |
| [webgpu-skyscape](https://github.com/nagoya0/webgpu-skyscape) | MIT, keep takram's notice: USE | WGSL for phase, octaves, shadow march, clipping |
| [three-clouds-webgpu](https://github.com/johnfewell/three-clouds-webgpu) | MIT, carry its notice list | Timings, setup traps |
| [InertialRef ADRs](https://github.com/jonjaques/inertialref) | Apache-2.0 | Step law from orbit, pass order, one shadow term |
| [TileableVolumeNoise](https://github.com/sebh/TileableVolumeNoise) | MIT: USE | Perlin-Worley bake |
| [Bruneton 2017](https://github.com/ebruneton/precomputed_atmospheric_scattering) | BSD-3: USE with notice | Reference values for tests |
| [Solar-System, Lague](https://github.com/SebLague/Solar-System) | MIT: USE | Compared, not chosen |
| [three.js addons](https://github.com/mrdoob/three.js) | MIT: USE | Later temporal AA, if wanted |
| [webgpu_realtime_clouds](https://github.com/joshbrew/webgpu_realtime_clouds) | MIT: USE | Gas-giant cloud styles to study. Very large code |
| [Frostbite 2016](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/s2016-pbs-frostbite-sky-clouds-new.pdf) | INFORMS | Integral, octaves, cloud and haze order |
| [Hillaire 2020 slides](https://blog.selfshadow.com/publications/s2020-shading-course/hillaire/s2020_pbs_hillaire_slides.pdf), [Unreal docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-cloud-component-in-unreal-engine) | INFORMS | Beer maps, trace modes |
| [HZD 2015](https://advances.realtimerendering.com/s2015/The%20Real-time%20Volumetric%20Cloudscapes%20of%20Horizon%20-%20Zero%20Dawn%20-%20ARTR.pdf), [Nubis 2022](https://advances.realtimerendering.com/s2022/SIGGRAPH2022-Advances-NubisEvolved-NoVideos.pdf), [Nubis Cubed 2023](https://advances.realtimerendering.com/s2023/Nubis%20Cubed%20(Advances%202023).pdf) | INFORMS | Density, steps, near-cloud resolution, lightning |
| [DCS white paper](https://www.digitalcombatsimulator.com/upload/medialibrary/4be/i4yclzs5ict5bkd1pe4bxrz0zqz1dffz/Volumetric_Weather_White_Paper.pdf) | INFORMS | Keep ground fog apart from clouds |
| [Costa 2020](https://arxiv.org/pdf/2010.03534), [Schneegans 2024](https://doi.org/10.1111/cgf.15010) | INFORMS (second is CC BY) | Mars values, colour-dependent forward haze |
| [PCGH on Star Citizen](https://www.pcgameshardware.de/Star-Citizen-Spiel-3481/News/Wolken-Rendering-Quarter-Res-Monatsbericht-September-2026-1556196/) | INFORMS | History-free mode, stale shadows |
| Cosmos Journeyer | AGPL-3.0: INFORMS | Not opened for code |

## 7. Only a prototype can settle

1. Is a history-free 960 x 600 trace clean enough in the deck, or does it need 64 steps?
2. Does mean opacity really hold from 10 km pixels to 10 m pixels? This decides whether the weather "changes" on the way down.
3. The real M4 cost of the trace, with the ship, water and terrain in the same frame.
4. Is the Venus type better with the true high deck (45 to 65 km), or a low one that fits today's descent?
