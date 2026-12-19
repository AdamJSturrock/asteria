# Shrink: from the ground to the Planck length

Design and shared contract for Asteria's shrink feature (branch `claude/micro-zoom`).
Four builders work from this file at the same time, each in its own files. The
APIs below are binding: code against them exactly, and do not change another
builder's file.

## The idea

Once the ship has landed, the player can press **Shrink**. The ship pops, then
keeps shrinking while the ground grows round it: soil, one grain, the grain's
crystal faces, the microscopic world, the realm below the wavelength of light,
molecules, a single atom, the empty space inside it, its nucleus, one proton,
its quarks, the unexplored scales below anything measured, and at the bottom the
Planck length. The player can stop at any scale, look and fly around there, and
get back to full size in about two seconds.

It works anywhere on any planet you can land on, and what you find comes from
what that planet and that spot are made of (`AsteriaElements.js` composition,
the terrain biome at the site, life and foliage).

**No loading, no seams.** Nothing is fetched, imported or compiled when the
player presses Shrink. Every layer is procedural on the GPU, built once, and
compiled ahead with `renderer.compileAsync` while the ship is landed. A new site
changes uniforms and instance buffers only, never a material or node graph.
Each layer's average colour equals the colour of the point it zooms out of, so
there is never a jump.

Pacing reference: the YouTube film "I shrink 10x every 21s until I'm an atom"
spends about 21 s per tenfold. Asteria is a game: holding Shrink goes about one
decade every 2.5 s, and a ruler click travels there with an eased log path.

## Scale variable

`s = log10( width of the view at the subject, in metres )`. A double, held only
in JavaScript. Nothing on the GPU ever sees 1e-35.

| Constant | Value |
|---|---|
| Planck length | 1.616255e-35 m, `s ≈ -34.79` (the bottom; the camera stops here) |
| Observable universe | 8.8e26 m across, `s ≈ 26.94` (top of the ruler) |

Human scale sits near the middle. The log midpoint of the whole ruler is about
0.1 mm, the width of a human egg cell or a hair.

## Regimes and colour

`colourAt( s )` in `AsteriaScale.js` returns how a layer should colour itself.
The physics behind it: you cannot resolve detail finer than about half the
wavelength of the light you look with. Visible light runs 380 to 750 nm. As the
view narrows toward those wavelengths, colour fails red first (longest), then
green, then blue. Below that the view is what an electron microscope gives:
greyscale. At molecular scale, colour returns as the standard scientific labels
(CPK / Jmol colours), which say what an atom is, not how it looks.

| Regime id | View width | Look |
|---|---|---|
| `world` | ≥ 1 cm | True colour, lit by the planet's real sun at the site |
| `macro` | 1 cm – 100 µm | True colour, macro-lens feel: shallow depth of field |
| `microscope` | 100 µm – ~1 µm | Light microscope: true colour, soft, slightly translucent |
| `drain` | ~4 µm – 380 nm | Channels fail in order: red over 3 µm → 750 nm, green 2.1 µm → 530 nm, blue 1.5 µm → 380 nm |
| `electron` | 380 nm – 20 nm | Greyscale, SEM look: dark background, bright edges and rims |
| `labels` | 20 nm – 10 fm | Convention colours fade back in: CPK for atoms, soft glowing electron clouds on near-black |
| `nuclear` | 10 fm – 0.3 fm | Protons warm red, neutrons cool grey-blue (labels) |
| `colour-charge` | 0.3 fm – 1e-19 m | Quarks red, green and blue: QCD colour charge, the three that sum to white |
| `unexplored` | 1e-19 m – 1e-33 m | Nothing measured goes below about 1e-19 m. Dim, mostly monochrome, increasingly turbulent quantum foam |
| `planck` | below 1e-33 m | Foam is everything. The bottom |

The HUD names the regime in a few words for the player, e.g. "Seen by light",
"Smaller than light: electron view", "Atoms: colours are labels", "Inside a
nucleus", "Inside a proton", "Unexplored: nothing has measured this small",
"Planck length".

## Visual references (describe, do not copy)

- Sand grains under SEM: frosted, pitted quartz with curved conchoidal fractures; feldspar with flat cleavage steps.
- Plant cells by light microscope: rectangular walls, green chloroplast discs streaming round a large clear vacuole.
- Diatoms: ornate glassy silica shells. Bacteria: small rods and spheres.
- Atoms imaged by electron ptychography (Cornell, 2021): soft blurred dots in a regular lattice.
- A single molecule by atomic force microscope (IBM Zurich, pentacene, 2009): bonds as bright lines.
- The hydrogen atom's orbital photographed with a "quantum microscope" (2013): concentric soft rings.
- David Goodsell's paintings of crowded cell interiors: flat colour per molecule type, packed tight.
- Lattice QCD vacuum animations (Derek Leinweber): lumpy, writhing blobs of gluon field.
- Wheeler's quantum foam: spacetime as boiling bubbles at the smallest scales.
- Electron clouds are probability densities (s, p, d shapes), never Bohr rings.

## The descent at a site

`descent( site )` returns the ordered steps for one landing spot. Step ids are a
fixed vocabulary; layers are keyed by them.

| Step id | Main view widths (`top` → `bottom`, log10 m) | What it is |
|---|---|---|
| `surface` | 0.5 → -2 | The ground under the ship: pebbles, grains, grass blades or leaf litter, snow crystals, sea surface, glassy crust |
| `grain` | -2 → -4 | One grain, leaf, crystal or droplet |
| `microscope` | -4 → -6.3 | The grain's crystal terraces; or a plant cell; or plankton, diatoms and bacteria in water |
| `nanoscale` | -6.3 → -8.3 | SEM view: crystal steps and nanostructure; or chloroplast membranes; or the bulk of the liquid |
| `molecule` | -8.3 → -9.7 | The lattice or molecules of the material |
| `atom` | -9.7 → -11.3 | One atom: its electron cloud |
| `electron-cloud` | -11.3 → -13.7 | Inside the atom: the cloud thins to almost nothing, the nucleus a growing speck |
| `nucleus` | -13.7 → -14.8 | Protons and neutrons packed together |
| `nucleon` | -14.8 → -16.5 | One proton or neutron: three valence quarks in a gluon field, flickering sea quarks |
| `quark` | -16.5 → -19.5 | A quark as a point; "smallest measured" at about 1e-19 m |
| `unexplored` | -19.5 → -33 | Quantum foam, growing |
| `planck` | -33 → -34.79 | The bottom |

A layer is fully visible between its `top` and `bottom` and fades over
`FADE = 0.6` decades beyond each end, so neighbours always overlap.

### Materials

`material` is one of: `quartz`, `feldspar`, `olivine`, `basalt-glass`,
`hematite`, `calcite`, `halite`, `ice`, `sulfur`, `graphite`, `iron`,
`seawater`, `leaf`. How the site picks one:

| Biome (`terrain.biomeAt`) or condition | Material |
|---|---|
| `Ocean`, `River`, or the ship is underwater | `seawater` (river: `salt = 0`) |
| `Snow` | `ice` |
| `Volcanic` | `basalt-glass` (`hot = true` on a lava world) |
| `Forest`, `Grassland` with life | `leaf` |
| `Beach` | `quartz`, or `calcite` if Ca is rich |
| `Desert` | `quartz`, or `hematite` if Fe is rich and the air is oxidising |
| `Rock`, or anything else | weighted from the makeup: `feldspar` (Ca, Al, Na), `olivine` (Mg), `hematite` (Fe), `graphite` (carbide > 0.5), `iron` (core > 0.55), `sulfur` (S rich); seeded by the site |

## Contract: `examples/jsm/asteria/AsteriaScale.js` (builder 1, pure, no three)

```js
export const PLANCK = 1.616255e-35;
export const UNIVERSE = 8.8e26;
export const LOWEST;   // Math.log10( PLANCK )
export const HIGHEST;  // Math.log10( UNIVERSE )
export const FADE = 0.6;

// "12.4 µm", "1.4 Å" alt, "105,700 light-years", "62,000 Planck lengths".
// Below 1 m: mm µm nm pm fm am zm ym rm qm (SI 2022 adds ronto 1e-27, quecto 1e-30),
// then Planck lengths below 1e-31 m. Above: m, km, then AU from 1e11 m,
// then light-years from 0.1 ly with "thousand", "million", "billion".
// Three significant figures.
export function formatLength( metres ) → { value: string, unit: string, text: string, alt: string | null }

// Descending by size. Each: { id, label, metres }.
// At least: observable universe, cosmic web filament, Milky Way, Solar System,
// Sun, Earth, mountain, human, ant, grain of sand, hair width, red blood cell,
// bacterium, virus, DNA width, water molecule, atom, nucleus, proton,
// smallest measured, Planck length.
export const landmarks;

// Ascending bands for the ruler: { id, label, top, bottom } in log10 m.
// Includes 'visible-light' (log10 7.5e-7 → log10 3.8e-7) and 'unexplored' (-19 → -33).
export const bands;

// { regime, keep: [ r, g, b ] 0..1 channel retention, grey: 0..1 SEM look,
//   labels: 0..1 convention colours, depthOfField: 0..1, label: string for the HUD }
export function colourAt( s );

// site = { surface, biome, life, wet, underwater, makeup, layers, carbide,
//          air, temperature, seed, groundColour: '#rrggbb', foliage }
// Returns { material, salt, hot, steps: [ { id, top, bottom, label, ... } ], target: { Z, A } }
// 'molecule' step carries { structure, formula, name }; 'atom' and below carry { Z, A, symbol, name }.
export function descent( site );

// { name, formula, colour: '#rrggbb' true colour of the bulk, lattice:
//   'framework' | 'rocksalt' | 'ice-ih' | 'bcc' | 'layers' | 'rings' | 'amorphous' | 'liquid' | 'organic',
//   atoms: [ { Z, count } ] per formula unit }
export const materials;

// A small deterministic block of the material, centred on the origin, in ångström.
// { positions: Float32Array (xyz), numbers: Uint8Array (Z per atom), bonds: Uint32Array (index pairs) }
// count ≈ atoms wanted. Liquids and glass: seeded packing with real bond lengths.
// leaf: a chlorophyll-like porphyrin ring with Mg at its centre, plus water.
// seawater: H2O at liquid density with Na+ and Cl- ions at about 1 per 110 waters (salt scales it).
export function latticeBlock( material, count, seed, salt = 1 );

export function isotope( Z );        // mass number of the most abundant stable isotope (longest-lived if none)
export function atomRadius( Z );     // picometres, empirical
export function cpk( Z );            // '#rrggbb' Jmol colour
export function shells( Z );         // electrons per shell, e.g. Si → [ 2, 8, 4 ]
// Nucleons packed in a sphere of radius 1.2 fm × A^(1/3). { positions: Float32Array (fm), protons: Uint8Array (1 or 0) }
export function nucleusLayout( Z, A, seed );
// 'proton' → [ { flavour: 'u', charge: 2/3 }, { 'u' }, { 'd', -1/3 } ]; 'neutron' → u d d.
export function quarks( kind );
```

Test: `test/e2e/asteria-scale.js` (node, `node:assert/strict`, same style as
`test/e2e/asteria-drift.js`), added to the `npm test` script in `package.json`.

## Contract: layers (builders 2 and 3)

`examples/jsm/asteria/AsteriaMicroLight.js` exports
`createLightLayers( { site, plan } )` for `surface`, `grain`, `microscope`,
`nanoscale`. `examples/jsm/asteria/AsteriaMicroMatter.js` exports
`createMatterLayers( { site, plan } )` for `molecule`, `atom`,
`electron-cloud`, `nucleus`, `nucleon`, `quark`, `unexplored`, `planck`.
`plan` is what `descent( site )` returned. Each returns an array of:

```js
{
	id,                  // a step id
	top, bottom,         // log10 m, fully visible between, FADE beyond
	unitLog,             // log10 metres per local unit of group
	group,               // THREE.Object3D, added to the micro scene once by the combiner
	setSite( site, plan ),   // uniforms and instance buffers only; never a new material
	update( frame ),
	pick( frame ),       // optional: { Z, A } of the atom or nucleon nearest the view centre, or null
	dispose()
}

frame = {
	s, dt, time,
	weight,              // 0..1 fade, already includes FADE; 0 means the combiner hides the group
	colour,              // colourAt( s )
	pan,                 // { x, z } this layer's own pan in its local units, small numbers
	sun,                 // THREE.Vector3, unit, micro scene space (+Y is up from the ground)
	sunColour,           // THREE.Color of the starlight at the site
	camera               // the micro camera
}
```

Rules for every layer:

- The combiner sets `group.scale = 10 ** ( unitLog - s )`, so one micro-scene
  unit is the view width, and hides groups whose weight is 0. Choose `unitLog`
  near the middle of your span so local coordinates stay between about 0.01 and 100.
- Fade by `frame.weight` (opacity or dissolve), never by popping.
- Ground-like layers are slabs in the local XZ plane at y = 0 with relief up +Y;
  the camera looks down at them. Atom and smaller are 3D, centred on the origin.
- Wrap or hash `pan` so the field is endless. Never accumulate large offsets on the GPU.
- Match the parent: a layer's mean colour where it fades in equals the parent's
  colour at the centre (`site.groundColour`, the material's true colour, the
  greyscale luminance, then CPK).
- Apply `frame.colour`: `keep` per channel, `grey` toward luminance with an SEM
  edge glow, `labels` toward convention colours.
- TSL / WebGPU via `three/webgpu` and `three/tsl`, as in `AsteriaBelts.js`.
  In this three build `vec3( new THREE.Color() )` renders black; use `uniform( color )`.
- Budget: the whole micro scene at 60 fps on an M3 Pro laptop. Instanced meshes,
  no per-frame allocation, at most two or three layers drawn at once.

## Contract: combiner and integration (builder 4)

`examples/jsm/asteria/AsteriaMicro.js` exports `createMicro( renderer )` →

```js
{
	prepare( site ),             // call when the ship has landed: descent(), setSite on every layer, compileAsync
	draw( renderer, frame ),     // after the ground scene, autoClear false, clearDepth first
	s, setScale( s ),            // log10 view width
	opaque,                      // true once the micro scene covers the screen, so the ground scene can be skipped
	camera, scene,
	target,                      // { Z, A, symbol, name } the dive is heading for, from pick()
	dispose()
}
```

`examples/jsm/asteria/AsteriaScaleRuler.js` exports `createScaleRuler( host )` →
`{ set( s ), onPick( fn ), hidden }`: a slim vertical log ruler on the right
edge, Planck at the bottom, the observable universe at the top, ticks each
decade, unit labels every third, landmark dots with names on hover, the visible
light band as a rainbow strip, the unexplored band hatched, and a marker with
the current view width (`formatLength`). Shown in every view: universe, cosmic
web, galaxy, system, planet, ground and micro.

`AsteriaFlight.js` and `webgpu_lights_galaxy.html`:

- A **Shrink** button in `#flight-actions` beside Exit ship, shown only when landed. Key Z.
- New flight mode `micro`. Hold Z or the on-screen ▼ to shrink, X or ▲ to grow,
  mouse wheel to change scale, drag to look, WASD to drift (speed in view widths per second).
- **Full size** button and key G: an eased log path back to the landed ship in about
  two seconds from any depth. Clicking the ruler's human tick does the same.
- Clicking a ruler landmark below human scale while landed or shrunk travels there.
- Pop on Shrink: squash (0.08 s), overshoot spring, a bright rim flash and a
  ring of sparks; then the ship keeps a constant size on screen while the world grows.
  Reduced motion: no bounce, a short fade.
- The descent starts in the real ground scene: the ship and chase distance shrink
  together and the camera pitches down to look at the site. The micro scene takes
  over around a 2 m view width, drawn over the ground with matching camera and
  field of view. Once `micro.opaque`, skip `world.draw` but keep the clocks running.
- HUD in micro mode: the instruments read **Ship** (its length) and **View** (the
  view width), the regime label, and what you are heading into ("Quartz",
  "Oxygen atom", "Oxygen-16 nucleus", "Proton").
- `?shrink=<s>` with `land=` lands, then opens at that scale, for captures and tests.
- Feed the ruler from every other view's camera (system, galaxy, universe) with
  its current view width in metres.

## Out of scope for this pass

Sound beyond an optional soft pop through the existing audio graph, animals,
multiplayer, saving a shrunk position in links (other than `?shrink=`).
