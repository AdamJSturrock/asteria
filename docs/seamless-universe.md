# Seamless Universe Grid — Design & Stage 2 Wiring Plan

## 1. Goal & Why We Are Replacing the Current Atlas

Asteria's current universe model (`examples/webgpu_lights_galaxy.html`) places 2,500,000 spherical regions of radius 350,000 kly randomly inside the 46,500,000 kly (46.5 Gly) observable radius. That design has three structural limits:

1. **Gaps and overlaps:** 2.5M randomly placed balls cover only ~52% of the observable volume while ~28.5% of their volume overlaps.
2. **Unselectable surroundings:** `updateSurroundings()` fills the mid-range cosmic web with 8 rotated, scaled octaves of the home region that carry no catalogue addresses and cannot be selected or visited.
3. **Hard region seam:** crossing from one region to another swaps the entire `cosmicWeb()` seed and reloads a fresh spherical ball rather than continuing the same filaments across space.

The seamless universe grid (`examples/jsm/asteria/AsteriaUniverse.js`) replaces all three with **one continuous 93-billion-light-year cosmic web** partitioned by an exact cubic cell lattice:

- Zero gaps and zero overlaps: every point inside the 46.5 Gly ball belongs to exactly one cell.
- Zero seams: filaments, clusters, walls, and voids are generated from global features keyed by global coordinates, never per-cell randomness.
- Every drawn point of light is a real, addressable galaxy `{ cell, index }` that can be picked, inspected, visited, and entered down to its individual stars and planets.
- Far structure preserves its real integrated light via a three-level **Cell → Anchor (LightBins) → Galaxy** hierarchy mirroring the stellar LOD (`ProgressiveLights` + `LightBins`), without fake dots.

All spatial coordinates in `AsteriaUniverse.js` use **thousands of light-years (kly)**, comoving today.

---

## 2. Cubic Cell Lattice & Integer Packing

### Lattice geometry
- **Cube side:** `CELL_SIZE = 700_000` kly (0.7 Gly; `HALF_CELL = 350_000` kly).
- **Integer coordinates:** `(i, j, k)` with cell `(i, j, k)` owning the half-open box:
  $$[i \cdot L - L/2,\; i \cdot L + L/2) \times [j \cdot L - L/2,\; j \cdot L + L/2) \times [k \cdot L - L/2,\; k \cdot L + L/2)$$
- **Home cell:** `(0, 0, 0)`, centred on the Milky Way at the exact origin `(0, 0, 0)`.
- **Observable ball:** `UNIVERSE_RADIUS = 46_500_000` kly ($R_c = 46.5 / 0.7 \approx 66.4286$ cell widths).
- **Existence rule:** a cell `(i, j, k)` exists iff its cube intersects the closed ball of radius `UNIVERSE_RADIUS`:
  $$\max(0, |i| L - L/2)^2 + \max(0, |j| L - L/2)^2 + \max(0, |k| L - L/2)^2 \le R^2$$
  Because $R^2 = 2.16225 \times 10^{15} < 2^{53}$, this predicate is evaluated in exact IEEE-754 integer arithmetic with zero rounding ambiguity. All existing cells satisfy $|i|, |j|, |k| \le 66$ (bounded safely by `MAX_CELL_COORD = 67`).
- **Cell counts:**
  - Volume-equivalent cell count ($\frac{4}{3}\pi R^3 / L^3$): **1,227,873** (~1.23M).
  - Cells whose centre lies inside the ball: **~1,227,873** (~1.23M).
  - Interior cells (all 8 cube corners inside $R$): **~1,186,682**.
  - Boundary cells (cube straddles the sphere surface): **~83,180** (galaxies in boundary cells are clipped to $x^2 + y^2 + z^2 \le R^2$ so the outer edge of the observable universe is a smooth 93 Gly sphere, never stepped cubes).
  - Total existing cells intersecting the ball: **~1,269,862**.

### Integer ID packing (`packCell` / `unpackCell`)
Each axis coordinate $n \in [-128, 127]$ is zigzag-encoded into an unsigned byte:
- `zig(n) = ((n << 1) ^ (n >> 31)) & 0xff` (`0 → 0`, `-1 → 1`, `1 → 2`, ..., `-67 → 133`, `67 → 134`)
- `unzig(u) = (u >>> 1) ^ -(u & 1)`
- `packCell(i, j, k) = (zig(k) << 16) | (zig(j) << 8) | zig(i)`

Properties:
- Exact bijection between `[-128, 127]^3` and `[0, 16_777_215]` (24 unsigned bits).
- `HOME_CELL = packCell(0, 0, 0) === 0`, matching Asteria's existing convention where `0` is home and can be omitted from URLs.
- Fits in 5 base-36 characters (`36^5 = 60,466,176`), matching existing survey codes.
- `cellOfPoint(x, y, z)` maps any point in the observable ball to its unique cell with exact half-open boundary guards matching the cell generation bounds.

---

## 3. Global Seamless Cosmic Web

To match the visual look and statistical contrast of today's `cosmicWeb()` (a warped 3D Voronoi foam of cluster nodes, branching filaments, wispy sheets, and deep voids) without Bowyer-Watson Delaunay seams or $O(N^2)$ cost, `AsteriaUniverse.js` uses the **exact geometric dual of a globally jittered Body-Centered Cubic (BCC) tetrahedral honeycomb**.

### Why the BCC dual?
- A BCC lattice of void centres (even sites $(2u, 2v, 2w)$ and odd sites $(2u+1, 2v+1, 2w+1)$ at half-spacing $h = 64{,}000$ kly, full step $S = 128{,}000$ kly) has a unique space-filling Delaunay tetrahedralization (12 congruent disphenoids per $S^3$).
- Its Voronoi dual is a tiling of **truncated octahedra** (2 voids per $S^3 \implies 953.7$ voids/Gly³, within 2% of `cosmicWeb`'s 973 voids/Gly³):
  - **12 cluster nodes** per $S^3$ (6 per void; Poisson-Voronoi averages 6.77), each of degree 4.
  - **24 branching filaments** per $S^3$ (12 per void; Poisson-Voronoi averages 13.53), oriented along diagonal $\langle 1, 1, 0 \rangle$ directions rather than cube axes.
  - **14 polygonal walls** per $S^3$ (6 squares + 8 hexagons; 7 per void; Poisson-Voronoi averages 7.77).
- **Jitter + Rotation + Global Warp:**
  1. Each global void site is deterministically jittered by $\pm 0.38 h$ per axis, deforming surrounding nodes, filaments, and walls coherently so voids vary over a ~3.5:1 diameter range.
  2. Each dual node (tetrahedron centroid) receives an additional $\pm 0.24 h$ hashed offset, smearing filament angles isotropically over the sphere.
  3. The entire feature lattice is rotated by a fixed non-axis-aligned orthonormal matrix $R$ so no lattice symmetry aligns with cell faces or camera axes.
  4. Every galaxy passes through the same continuous two-octave 3D trigonometric warp used by `cosmicWeb()` (evaluated via a 4096-entry linearly interpolated sine table, error $< 3 \times 10^{-7}$).
  5. A single constant global translation `webOffset` (found once per universe seed from the nearest strong filament near the origin) places the Milky Way on a real filament without introducing any seam anywhere in space.

### Feature weights, contrast, and colour mix
Per-feature weights and galaxy scatter match `cosmicWeb()`:
- **Nodes (19%):** `mass = 0.02 + 1.8 * u^7`, weight $\propto \text{mass}^2$, scatter $w = (1750 + 8050 r^2)(0.6 + 0.54\,\text{mass})$ kly, warm amber-gold cores (`heat = min(1, 0.42*mass + 0.4*r)`, `light = 0.45 + 2.55*u^3`).
- **Filaments (69%):** `strength = (0.09 + 0.5*(m_a + m_b)) * (0.08 + 2.5*u^2)`, weight $\propto \text{length} \cdot \text{strength}$, 15% clustered near an along-edge knot, `heat = min(0.85, r^3*0.58 + 0.11*strength)`, `light = 0.24 + 1.4*u^4`.
- **Walls (12%):** fan-triangulated squares and hexagons, `opacity = u^2`, weight $\propto \text{opacity} \cdot \text{area}$, cool faint blue (`heat = 0.18*r`, `light = 0.13 + 0.2*u`).
- **Large-scale modulation & giant-scale "super-web" (stylised):**
  - **Stylised note:** The real observable universe is nearly uniform (homogeneous and isotropic) on billion-light-year scales above ~300–500 Mly. Without a stronger multi-Gly structure, however, the universe view's 1.27 million 700 Mly cell glows look like nearly uniform noise because `largeScaleMod` varies by only ±22% and sub-cell superclusters average out across a 700 Mly cube.
  - To give the 93 Gly universe view clear giant filaments and super-voids, `AsteriaUniverse.js` adds a **stylised, global, seamless "super-web"**: a second rotated, jittered BCC lattice at `4.2 Gly` spacing (`SW_STEP = 4,200,000` kly, mean strand length ~3.64 Gly), where each odd super-node connects to 4 deterministically hashed corner nodes. Strands (`R = 1.344 Gly`, FWHM ~1.22 Gly, $\sigma \approx 520$ Mly) and super-nodes (`R = 1.512 Gly`) use a compact $C^1$ triweight falloff $(1 - d^2 / R^2)^3$ passed through a soft saturation curve above a void floor (`0.22`), making cells on strands ~3–5× denser than cells in super-voids (cell-count coefficient of variation $\ge 0.5$).
  - A constant global seed shift places the Milky Way (`HOME_CELL`) on a real super-strand rather than a deep void, and the product `largeScaleMod * superWebMod` is normalised to exact mean `1` over the 46.5 Gly observable ball (~8,300 stratified interior samples cached per seed), so `totals()` remains within 5% of 307 billion galaxies.
  - `cellSummary()`, `countDrawn()`, and the fast `generateCell()` fallback evaluate `cellDensityMod()` via 4-point tetrahedral quadrature over each 700 Mly cube (exact for linear and quadratic terms, < 0.5% quadrature error), while `featureMod()` applies the same `largeScaleMod * superWebMod` pointwise alongside six incommensurate sub-cell supercluster waves (150–210 Mly) that average to < 1% over a 700 Mly cube. As a result, the individual galaxies follow the exact same giant filaments as the universe view and `cellSummary().count` stays within 10% of `generateCell().totalCount`.
- **Colour mapping:** identical to `cosmicWeb()`:
  `r = max(0.1, light * min(1, 0.39 + 1.15 * heat))`,
  `g = max(0.1, light * (0.64 + 0.44 * heat - 0.39 * heat^3))`,
  `b = light * min(1, 1.4 - 1.04 * heat)`.

### Zero-seam ownership rule
Every overlapping BCC cell within the strict worst-case padding (`220,000` kly, covering unjittered node radius + max void/node jitter + max warp + max scatter) is queried. Every candidate galaxy's global Float64 position `(gx, gy, gz)` is computed purely from its global feature key and local index `m`, independent of the querying cell. A cell keeps a galaxy iff `(gx, gy, gz)` falls inside its exact half-open cube `[min, max)` (and inside `UNIVERSE_RADIUS` for boundary cells). Neighbouring cells evaluate bit-for-bit identical global coordinates for every straddling feature, guaranteeing zero duplicates, zero gaps, and exact density and direction continuity across every face.

---

## 4. Density Calibration & Path to 2 Trillion Galaxies

- Exported constant: **`MEAN_GALAXY_DENSITY = 729_850`** galaxies per $\text{Gly}^3$ (matching 131,073 galaxies in a 350,000 kly ball).
- One full 0.7 Gly cell has volume $0.343\text{ Gly}^3 \implies \mathbf{250{,}339}$ galaxies on average (varying with local superclusters and supervoids).
- Total volume of the 46.5 Gly observable ball: $421{,}160.36\text{ Gly}^3 \implies \mathbf{\approx 307.4\text{ billion}}$ galaxies.
- Expected feature weights are normalized analytically to exact expectations ($\mathbb{E}[\text{mass}^2] = 0.2254$, $\mathbb{E}[\text{strength}] = 0.30597$, etc.) and converted to integer galaxy counts via **unbiased stochastic rounding** (`floor(λ) + (h < λ - floor(λ))`), keeping the mean exact at any density.
- Raising `MEAN_GALAXY_DENSITY` to `~4_750_000` later scales the entire model smoothly to the ~2 trillion galaxy estimate with no algorithm changes.

---

## 5. Hierarchy, Prefix Property & Unresolved Glow

Mirroring the stellar LOD (`ProgressiveLights` + `LightBins`), the universe has three nested levels:

1. **Cell (`cellSummary`)**: O(1) cell-level glow centroid, total linear RGB, estimated galaxy count, and anchor address `{ cell, index: 0 }` for universe-scale rendering of all ~1.27M cells.
2. **Cluster / Group Anchors (`cellAnchors`, `anchors` in `generateCell`)**: an $8 \times 8 \times 8$ (`ANCHOR_GRID = 8`, 512 bins of side 87,500 kly — finer than a cosmic void) LightBins grid inside each cell. Each occupied bin stores its intensity-weighted centroid, total linear RGB, **unresolved residual RGB** (`totalRgb - drawnRgb`), total/unresolved galaxy counts, and the index of its brightest real galaxy.
3. **Individual Galaxies (`generateCell`, `cellPositions`)**: stored in cell-local Float32 offsets (`positions`, `Float32Array(N * 3)`) plus linear web `colors` (`Float32Array(N * 3)`).

### Exact prefix property & fast partial generation
Within every feature $f$ of count $C_f$, galaxy $m \in [0, C_f - 1]$ draws its brightness quantile via stratified decreasing sampling:
$$u_m = 1 - \frac{m + r_m}{C_f}, \qquad r_m \in [0, 1)$$
This preserves the exact $\text{Uniform}(0, 1)$ marginal distribution while making `light(f, m)` strictly decreasing in $m$. Quantizing `light` to a 20-bit unsigned `rank` makes `(rank, -featOrd, -m)` strictly decreasing along every feature stream:
- **Small `limit` (`<= 16,384`):** a typed-array binary max-heap merges the feature streams directly and stops after emitting `limit` galaxies (~1–3 ms for `limit = 1,000`).
- **Large `limit` / full cell (`> 16,384`):** all inside-cell galaxies are generated linearly into scratch typed arrays and sorted by a 2-pass stable 10-bit LSD radix sort (~20–35 ms for ~250,000 galaxies).

Because both paths evaluate the exact same candidate coordinates and strictly obey `(descending rank, ascending featOrd, ascending m)` — with the Milky Way fixed at `{ cell: 0, index: 0 }` — the first $N$ galaxies of any cell are **bit-for-bit identical** for every $N$.

---

## 6. Address Format & Galaxy Identity

### Stable address
- Runtime address object: `{ cell, index }` where `cell` is the packed 24-bit cell ID (`0` for home) and `index` is the 0-based prefix index within that cell (`0` for the Milky Way in cell `0`).
- Cell-local Float32 offsets `[lx, ly, lz]` plus exact integer cell coords `[i, j, k]` give sub-31-ly positional precision even at 46.5 Gly (`worldKly = i * CELL_SIZE + lx` in Float64; relative to the floating-origin camera cell `(ci - camI) * CELL_SIZE + (lx - camLx)` before casting to Float32 for GPU shaders!).

### Galaxy identity (`galaxyAt`, `galaxyDemographics`, `galaxyProfile`)
All physical and visual properties are derived deterministically from `galaxyHash(cell, index, seed)`:
- `{ cell: 0, index: 0 }` is always the **Milky Way** at exact `(0, 0, 0)` (Spiral, 400B stars, 100,000 ly diameter, 1,000 ly thick, 4M $M_\odot$ Sgr A*, clockwise, 4 arms).
- All other galaxies draw `type` (Spiral 61.7%, Elliptical 23.4%, Irregular 14.8%), `population`, `diameter`, `thickness`, `density`, `mass`, and `speed` from the exact `demographics()` / `physical()` distributions, and draw `name`, palette (`core`, `armsColor`, `knots`), `arms`, `twist`, `spread`, `direction`, `bulge`, `warp`, `coreLight`, `clumps`, `dustAmount`, `phase`, and orthonormal `discFrame` matching `galaxyProfile()` and `discFrame()`.
- Star addresses inside a galaxy extend naturally to `{ cell, index, seed, child, leaf }`, so every star in every galaxy remains stably addressable and visitable.

---

## 7. LOD Planning Rule (`planView`)

`planView(eyeKly, pixelsPerKlyAtUnitDepth, budget = 4_000_000, options)` partitions all ~1.27M cells into:
- `cells`: `[{ cell, limit }]` sorted nearest-first, with `sum(limit) <= budget`.
- `glow`: `Uint32Array` of all remaining cells shown only via their LightBins glow.

For each cell, let $d_{\text{face}}$ be the Euclidean distance from `eyeKly` to the closest point on the cell's cube, and $d = d_{\text{face}} + 0.20\, L$. The cell's projected screen area is:
$$A_{\text{px}} = \left(\frac{\text{pixelsPerKlyAtUnitDepth} \cdot L}{d}\right)^2$$
Desired point count is $\lfloor \sigma A_{\text{px}} \rfloor$, capped at the cell's capacity and transitioned to `glow` below `minLimit` (default 64). A 1024-bin distance histogram solves for the largest screen density $\sigma \le \sigma_{\max}$ whose total points fit within `budget`, followed by an exact refinement pass on eligible candidates.

Key behaviours:
- **Camera inside a cell (10 kly to 350 kly):** the containing cell receives full detail (~250k); when crossing a face, both cells sharing the face have $d_{\text{face}} = 0$ and both receive full detail (no LOD pop at faces). Surrounding shells fall off smoothly as $1/d^2$ out to ~9–12 Gly, then hand off to `glow`.
- **Just outside the universe (50 Gly):** near-side edge cells resolve into thousands of individual galaxies while the far side uses glow.
- **Far universe overview (100–200 Gly):** every cell subtends only ~4–10 pixels; individual cells smoothly hand off to the 1.27M LightBins cell glow layer, keeping total points well under `budget`.

---

## 8. Census (`totals` & `countDrawn`)

- `totals({ density, abundance })` computes universe-wide galaxy and star totals analytically without generating cells:
  - `galaxies = Math.round(volumeGly3 * density)` (~307.4 billion today).
  - `stars` (`BigInt`) multiplies by the exact analytical expectation `MEAN_STARS_PER_GALAXY` (~68.71 billion stars/galaxy from integrating the `demographics()` piecewise power laws, giving $\approx 2.11 \times 10^{22}$ stars, ~21.1 sextillion).
- `countDrawn(entries, options)` sums drawn galaxies, full cell populations, and BigInt star counts over any `{ cell, limit }` set in $O(|\text{entries}|)$.

---

## 9. Stage 2 Wiring Plan (`examples/webgpu_lights_galaxy.html`)

Stage 1 delivers the pure engine and tests without editing the HTML page. Stage 2 wires `AsteriaUniverse.js` into `examples/webgpu_lights_galaxy.html` as follows:

### 9.1 Imports & state replacement
- Import `AsteriaUniverse.js` (`HOME_CELL`, `CELL_SIZE`, `UNIVERSE_RADIUS`, `packCell`, `unpackCell`, `cellExists`, `cellCenterKly`, `generateCell`, `cellAnchors`, `cellSummary`, `cellPositions`, `galaxyAt`, `galaxyDemographics`, `galaxyProfile`, `planView`, `totals`, `countDrawn`, `seedSalt`).
- Replace `regionId` / `regionCount` / `originRegion` with:
  - `currentCell` (packed 24-bit cell ID, default `HOME_CELL = 0`)
  - `currentGalaxy` (prefix index within `currentCell`, default `0`)
  - `currentAddress = { cell: currentCell, index: currentGalaxy }`
  - Floating origin in exact Float64 kly: `originCellCoords = unpackCell(currentCell)` and `originLocalKly` (from `galaxyAt(currentAddress).localKly`). Every rendered cell offset is computed relative to `(originCellCoords, originLocalKly)` in Float64 before uploading to Float32 GPU buffers so coordinates stay exact at 46.5 Gly.

### 9.2 Functions replaced or removed
| Legacy function / object | Stage 2 replacement |
|---|---|
| `cosmicWeb(seed)` & `makeMap()` | **Removed.** Replaced by an LRU cache of streamed cells from `generateCell(cell, { limit, seed })` driven by `planView()`. |
| `regionCentre()`, `sampleBall()`, `regionCount` | **Removed.** Replaced by `cellCenterKly(cell)` and the exact cubic lattice. |
| `updateSurroundings()` (fake octaves) | **Removed.** Replaced by real neighbouring cells from `planView().cells` plus LightBins anchor/cell residual glow (`cellAnchors` / `cellSummary`). |
| `buildAtlas()` & `atlas` | **Replaced** by a GPU instanced glow layer backed by `cellSummary` (for `planView().glow`) and `anchors.unresolvedRgb` (for partially resolved cells in `planView().cells`), using the same additive Gaussian sprite shader and `LightBins` energy conservation. |
| `buildSurvey()` & `surveyMesh` | **Replaced** by a pooled multi-cell instanced galaxy mesh (up to `DEFAULT_BUDGET` = 4,000,000 slots, or chunked per-cell vertex/storage buffers) populated from `generateCell(cell, { limit })`. Each cell uploads its cell-local Float32 `positions` and `colors` plus its Float64-computed relative cell origin uniform. |
| `rebaseRegion(id)` & `flyToRegion(id)` | **Replaced** by `switchGalaxy({ cell, index })`, which smoothly rebases the floating origin to the target galaxy's cell and local offset with zero universe reload and zero seam! |
| `galaxyLocation(index)` | **Replaced** by `galaxyOffsetKly(address)` returning `(cellCenter - currentCellCenter) + (local - currentLocal)` in Float64 kly. |
| `physical(id)` & `galaxyProfile(id)` | **Delegated** to `galaxyDemographics(cell, index, { seed, abundance })` and `galaxyProfile(cell, index, { seed })`, applying the galaxy designer's `design` overrides only when `cell === currentCell && index === currentGalaxy`. |
| `discFrame(id)` | **Delegated** to `galaxyProfile(cell, index).discFrame`. |
| `pickGalaxy(...)` & `pickRegion(...)` | **Unified** into a single picker! See §9.4. |
| `createCensus()` & `updateCounts()` | **Replaced** using `totals()` and `countDrawn()` + frustum count over active cells. See §9.3. |
| `webChart()` / `nearbyChart()` | **Updated** to query the current cell (and adjacent cells near faces) from the LRU cell cache instead of the single `map` ball. |

### 9.3 Census HUD (`#cosmos` and `#census`)
- `#cosmos` (Universe view): reads `totals({ abundance: universeAbundance })` directly:
  - `#model-galaxies`: exact integer formatted (~307,383,886,076 galaxies, or scaled with `MEAN_GALAXY_DENSITY`).
  - `#model-stars`: `epochCount(totals.stars)` formatted in sextillions (≈ 21.1 sextillion today, updating live with the cosmic timeline!).
- `#census` (Cosmic web view):
  - **In view:** galaxies drawn and projected inside the view frustum across active `planView().cells` (plus unresolved counts in visible glow cells), with star totals from `countDrawn()`.
  - **This cell** (replacing "This region · 700 million ly across"): current cell's full galaxy count (~250k, varying with the web) and star count (`countDrawn` / exact sum).
  - **Observable universe:** stays linked to the real-universe reference (`200B–2T` / `≈ 10²²–10²⁴`) alongside the model's exact 307B / ~2.1×10²² census.

### 9.4 Picking & Visit Links
- **Unified picking (no separate `inAtlas` region picker):**
  1. When inside a galaxy (`!distant`), existing GPU `pickStar(x, y)` runs first.
  2. In cosmic web or universe views, pick against active resolved cells using `cellPositions(cell, limit)` (or a WebGPU compute pick pass mirroring `pickStar` over the active galaxy buffer + glow buffer so picking stays < 1 ms even with 4M galaxies!).
  3. If the click lands on a far `glow` cell (not yet resolved to individual galaxies), selecting it targets that cell's real brightest galaxy `{ cell, index: 0 }` via `galaxyAt({ cell, index: 0 })` — so every visible point of light in every view selects a real galaxy!
  4. Selecting any galaxy opens `#survey-card` with `galaxyAt(address)` stats and "Visit galaxy", which flies seamlessly to `address` and rebases the floating origin without reloading the web.
- **URL format & backwards compatibility:**
  - New canonical galaxy URL params: `?cell=<packedId>&galaxy=<index>` (omitting `cell` when `cell === 0`, omitting `galaxy` when `index === 0`).
  - Star visits inside any galaxy: `?cell=<c>&galaxy=<g>&visit=...` (or explicit star params), hashing `cell` into `starObject.key` (`c-<cell>-g-<index>-s-...`) so planets and stars are unique across all 307 billion galaxies.
  - Legacy `?region=<r>&galaxy=<g>` links: keep a lightweight fallback mapper (or map `region` deterministically to a valid cell ID via `allCells().ids[region % count]`) so old shared links never break.

### 9.5 Light-travel dark edge stays visual only
- `lightFrom(distance)` and `redshiftColour(colour, transfer)` (driven by `AsteriaCosmos.js` and `#lightcone`) remain strictly in the fragment/vertex display shader as visual light-travel dimming and redshift.
- `AsteriaUniverse.js` generates comoving galaxy positions, cell membership, LOD plans, and census totals independently of the light cone and cosmic age: galaxies beyond the current light-travel horizon or event horizon still exist in the catalogue, remain selectable when `#lightcone` is toggled off or when viewing at a different epoch, and only dim visually on screen when `#lightcone` or `#horizons` is enabled.

### 9.6 Performance budget (keeping 104–120 FPS)
- **Async / incremental cell streaming:** `planView()` runs only when the camera moves significantly (e.g. > 5% of distance to nearest boundary or zoom change > 10%), not every frame. Newly needed cells or raised limits are generated across frames (1 cell per frame or in a Web Worker using the same pure `AsteriaUniverse.js` module!) and uploaded into a pre-allocated GPU ring/pool buffer.
- **Zero-pop limit upgrades:** because of the prefix property, raising a cell from `limit = 1,000` to `limit = 10,000` appends slots `1,000..9,999` while keeping slots `0..999` untouched in place and subtracting their light from the cell's `unresolvedRgb` glow.
- **GPU draw count:** 1 instanced draw call for active galaxies (up to 4M budget, culled via indirect compute or frustum-culled cell chunks) + 1 instanced draw call for LightBins anchor/cell glow, matching today's single-pass WebGPU frame cost (~2–4 ms GPU).


---

## 10. Open Items & Verification Notes

1. **Test execution & timing measurement:** Stage 1 was built without shell execution. Run `node --test test/e2e/asteria-universe.js` (and `npm test`) to verify all assertions and time `generateCell()` on a full ~250k cell against the < 60 ms target. If empirical cell mean diverges by more than ~1–2% from `MEAN_GALAXY_DENSITY`, fine-tune `EDGE_EFF_LEN` (`1.082`) and `WALL_AREA_EFF` (`14.06`) in `examples/jsm/asteria/AsteriaUniverse.js`.
2. **Preset galaxy destinations (`#destinations`):** The HTML page's preset dropdown currently hardcodes legacy indices (`68254`, `43114`, `11502`) for dwarf spiral, giant spiral, and giant elliptical examples. Stage 2 should resolve equivalent curated `{ cell: 0, index }` addresses (found via `galaxyDemographics(0, i)`) so preset destinations remain valid.
3. **Local-group neighbourhood around the Milky Way:** Legacy `makeMap()` overwrote the last 96 slots with a dense 96-galaxy ring inside 16 Mly of the Milky Way. Stage 1 keeps the global cosmic web purely seamless and places `(0, 0, 0)` directly on a real filament via `webOffset`; Stage 2 can decide whether to rely purely on that natural filament neighbourhood or keep a named Local Group overlay.
4. **Frustum prioritization vs omnidirectional `planView`:** `planView()` is intentionally omnidirectional so turning the camera never pops cells. Stage 2 can optionally stream cells inside the camera frustum first from `planView().cells` and keep the rest queued behind them.
5. **Universe-scale glow baking:** All ~1.27M `cellSummary()` points fit in ~20 MB (`vec4` position/luminosity + `vec4` RGB/cellId). Stage 2 should build that static buffer once in a Web Worker (or lazily in slices when zooming past ~15 Gly) so initial galaxy startup stays instant.
6. **Legacy `?region=` links:** Decide in Stage 2 whether legacy `?region=<r>&galaxy=<g>` links should redirect deterministically into the new cell lattice (`allCells().ids[r % count]`) or show a notice, keeping `?galaxy=0` / `?here` links identical.
