// Families of team gaps-fungi: the six uncovered Earth fungal subtypes, alien everywhere else.
// Covers: oyster-mushrooms, crust-fungi, pin-moulds, rusts-smuts, milkcaps, elfin-saddles.
import { defineFamily } from './registry.js'
import { buildGallstar, buildRindveil, buildShellfan } from '../parts/gaps-fungi-wood.js'
import { buildBleedgill, buildFlutesaddle, buildSporeshot } from '../parts/gaps-fungi-floor.js'

defineFamily({
  id: 'shellfan', name: 'Shellfans', habitat: 'rot',
  earth: ['oyster-mushrooms'],
  echo: 'oyster mushrooms',
  about: 'Lush tiered rosettes of silky, pearlescent shell-shaped fans stepping sideways from dead timber or crowning stout king-oyster stalks. Deep decurrent gills sweep down their lateral stubs and cradle tiny glowing nacre pearls.',
  height: [0.45, 2.6],
  skins: { plain: 4, mottled: 2, banded: 1, marbled: 1 },
  roots: { web: 2, sprawl: 2, none: 1 },
  palettes: ['Pearl moth', 'Salt rose', 'Sea glass', 'Glacier vein', 'Dust lily', 'Ink and milk', 'Bruised plum', 'Jade smoke', 'Copper dusk', 'Coral noon', 'Night orchid', 'Sulphur vent'],
  nouns: ['oyster', 'shell', 'fan', 'nacre', 'scallop', 'shelf'],
  genes: {
    fans: [12, 24, 18, 'Shell fans', 'shape'],
    fanWidth: [0.92, 1.32, 1.12, 'Fan width', 'shape'],
    lobes: [3, 6, 4, 'Rim lobes', 'shape'],
    gills: [18, 32, 24, 'Decurrent gills', 'shape'],
    ruffle: [0.025, 0.075, 0.045, 'Rim ruffle', 'shape'],
    spread: [0.3, 0.95],
    breath: [0.15, 0.45], beat: [0, 0], wave: [0.35, 0.8], restless: [0.15, 0.5],
    ring: [0.3, 0.75], run: [0.25, 0.65], spark: [0.2, 0.55], signal: [0.18, 0.45], tempo: [0.12, 0.28],
    shy: [0.15, 0.65],
  },
  build: buildShellfan,
})

defineFamily({
  id: 'rindveil', name: 'Rindveils', habitat: 'rot',
  earth: ['crust-fungi'],
  echo: 'crust fungi and parchment fungi',
  about: 'Coalescing painted sheets, velvety rinds and creeping organic patches hugging the flanks and underside of dead bark. Meandering glowing veins cross the rind while its pale borders peel outward into concentrically zoned parchment curtains.',
  height: [0.4, 2.2],
  skins: { plain: 3, mottled: 3, banded: 2, marbled: 1 },
  roots: { sprawl: 2, web: 2, none: 2 },
  palettes: ['Cobalt fire', 'Blood moon', 'Copper dusk', 'Sulphur vent', 'Royal rot', 'Bruised plum', 'Verdigris', 'Ember reef', 'Ultraviolet', 'Mango shade', 'Night orchid', 'Jade smoke'],
  nouns: ['crust', 'rind', 'parchment', 'curtain', 'velvet', 'sheet'],
  genes: {
    patches: [5, 8, 6, 'Crust sheets', 'shape'],
    curtain: [0.06, 0.16, 0.11, 'Parchment ruffles', 'shape'],
    warts: [10, 32, 22, 'Spore papillae', 'cover'],
    spread: [0.3, 0.95],
    breath: [0.08, 0.28], beat: [0, 0], wave: [0.3, 0.75], restless: [0.1, 0.38],
    run: [0.55, 1], veins: [0.5, 1], ring: [0.25, 0.65], signal: [0.15, 0.42], train: [2, 4.5],
  },
  build: buildRindveil,
})

defineFamily({
  id: 'sporeshot', name: 'Sporeshots', habitat: 'rot',
  earth: ['pin-moulds'],
  echo: 'pin moulds and spore cannons',
  about: 'A miniature phototropic forest of hair-thin crystal stalks erupting from dark humus clods or a colonized woodland cap, each swelling into a glowing ocellus and clear focusing dew-lens beneath a glossy obsidian spore projectile.',
  height: [0.25, 1.3],
  skins: { plain: 4, mottled: 2, spotted: 1 },
  roots: { web: 2, none: 3 },
  palettes: ['Glacier vein', 'Ink and milk', 'Pearl moth', 'Sulphur vent', 'Sea glass', 'Hot spring', 'Ultraviolet', 'Void bloom', 'Night orchid', 'Deep lagoon', 'Cobalt fire', 'Dust lily'],
  nouns: ['pin', 'cannon', 'lens', 'mould', 'dew', 'needle'],
  genes: {
    pins: [34, 60, 46, 'Pin stalks', 'shape'],
    lensSize: [0.85, 1.38, 1.08, 'Lens size', 'tips'],
    spread: [0.3, 0.95],
    breath: [0.08, 0.28], beat: [0, 0], restless: [0.4, 1.05], wave: [0.25, 0.68], tempo: [0.25, 0.55],
    spark: [0.45, 0.95], dots: [0.35, 0.85], run: [0.25, 0.65], signal: [0.28, 0.65],
    shy: [0.4, 1.2], snap: [0.65, 1], bristle: [0.35, 0.85], duck: [0.3, 0.85],
  },
  build: buildSporeshot,
})

defineFamily({
  id: 'gallstar', name: 'Gallstars', habitat: 'rot',
  earth: ['rusts-smuts'],
  echo: 'cedar-apple rust and corn smut',
  about: 'Dark pitted woody galls and glossy silvery-slate smut tumours erupting along gnarled host stems, splitting open along glowing spore-fissures and bursting into wet, curling translucent gelatinous spore-horns.',
  height: [0.45, 2.4],
  skins: { plain: 3, mottled: 3, spotted: 2, marbled: 1 },
  roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Mango shade', 'Ember reef', 'Sulphur vent', 'Blood moon', 'Copper dusk', 'Bruised plum', 'Cobalt fire', 'Night orchid', 'Royal rot', 'Hot spring', 'Ultraviolet', 'Coral noon'],
  nouns: ['gall', 'rust', 'smut', 'horn', 'blister', 'star'],
  genes: {
    horns: [14, 28, 20, 'Spore horns', 'tips'],
    hornLen: [1.8, 3.3, 2.6, 'Horn reach', 'tips'],
    spread: [0.3, 0.95],
    breath: [0.25, 0.65], beat: [0, 0], throb: [0.2, 0.55], restless: [0.4, 0.95],
    wave: [0.3, 0.75], tempo: [0.16, 0.36], run: [0.5, 0.95], spark: [0.3, 0.75], signal: [0.2, 0.52],
    shy: [0.2, 0.8], bristle: [0.25, 0.75],
  },
  build: buildGallstar,
})

defineFamily({
  id: 'bleedgill', name: 'Bleedgills', habitat: 'rot',
  earth: ['milkcaps'],
  echo: 'saffron and indigo milkcaps',
  about: 'Stout, boldly zoned funnel-capped mushrooms on pitted hollow stems. Thick glowing latex milk wells out along bruised arcs of their decurrent gills, hanging in heavy glossy teardrops and pooling below.',
  height: [0.3, 1.8],
  skins: { banded: 3, plain: 3, mottled: 2, spotted: 1 },
  roots: { web: 3, sprawl: 2, none: 1 },
  palettes: ['Mango shade', 'Cobalt fire', 'Ember reef', 'Verdigris', 'Blood moon', 'Salt rose', 'Night orchid', 'Sulphur vent', 'Copper dusk', 'Bruised plum', 'Deep lagoon', 'Pearl moth'],
  nouns: ['milkcap', 'bleeder', 'latex', 'funnel', 'weeping', 'gill'],
  genes: {
    zones: [4, 9, 6, 'Cap rings', 'shape'],
    gills: [28, 48, 38, 'Decurrent gills', 'shape'],
    spread: [0.3, 0.95],
    breath: [0.2, 0.5], beat: [0, 0], throb: [0.2, 0.55], tempo: [0.14, 0.34],
    restless: [0.15, 0.45], dots: [0.45, 0.95], run: [0.3, 0.75], spark: [0.25, 0.65], signal: [0.18, 0.45],
    shy: [0.2, 0.75], flash: [0.5, 1],
  },
  build: buildBleedgill,
})

defineFamily({
  id: 'flutesaddle', name: 'Flutesaddles', habitat: 'rot',
  earth: ['elfin-saddles'],
  echo: 'elfin saddles and false morels',
  about: 'Deeply fluted, chambered stalks perforated with tall gothic cavities around a glowing inner core, hoisting asymmetric origami-folded elfin saddle wings and deeply wrinkled cerebral false morels.',
  height: [0.35, 2.2],
  skins: { plain: 4, mottled: 2, marbled: 2 },
  roots: { web: 3, sprawl: 2, none: 1 },
  palettes: ['Ink and milk', 'Pearl moth', 'Dust lily', 'Copper dusk', 'Blood moon', 'Bruised plum', 'Night orchid', 'Void bloom', 'Salt rose', 'Jade smoke', 'Sulphur vent', 'Royal rot'],
  nouns: ['saddle', 'mitre', 'flute', 'lantern', 'crest', 'lobe'],
  genes: {
    ribs: [5, 8, 6, 'Stalk ribs', 'shape'],
    fold: [0.48, 0.88, 0.66, 'Saddle fold', 'shape'],
    spread: [0.3, 0.95],
    breath: [0.25, 0.6], beat: [0, 0], wave: [0.3, 0.75], restless: [0.15, 0.48],
    run: [0.45, 0.9], veins: [0.4, 0.85], ring: [0.25, 0.65], signal: [0.18, 0.48], tempo: [0.12, 0.3],
    shy: [0.15, 0.7],
  },
  build: buildFlutesaddle,
})
