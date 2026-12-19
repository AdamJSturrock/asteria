// Families of team lithic: stone, metal and fire plants.
import { defineFamily } from './registry.js'
import { buildIronfern, buildMagmalily, buildMeteorbloom, buildSlagvine } from '../parts/lithic-fire.js'
import { buildBasaltpipe, buildGeyserhorn, buildLichenrock, buildPumiceball } from '../parts/lithic-stone.js'

defineFamily({
  id: 'magmalily', name: 'Magmalilies', habitat: 'dryland',
  echo: 'calla lilies and volcanic obsidian glass',
  about: 'Glossy black obsidian petals cracked over blazing molten cores, with viscous drips of lava hanging from their recurved tips on stretched glowing necks.',
  height: [0.55, 2.6],
  skins: { plain: 5, marbled: 1 },
  roots: { sprawl: 3, none: 2 },
  palettes: ['Blood moon', 'Ember reef', 'Sulphur vent', 'Mango shade', 'Copper dusk', 'Cobalt fire'],
  nouns: ['lily', 'obsidian', 'magma', 'chalice', 'ember', 'glass'],
  genes: {
    girth: [0.018, 0.036], arms: [2, 5, 3, 'Stalks', 'shape'], spread: [0.3, 0.9], tipSize: [0.85, 1.3],
    petals: [5, 8, 6, 'Obsidian petals', 'tips'], cracks: [0.4, 0.95, 0.68, 'Magma cracks', 'cover'], drips: [0.6, 1.45, 1, 'Lava drips', 'tips'],
    throb: [0.35, 0.8], breath: [0.1, 0.35], beat: [0.05, 0.25], tempo: [0.12, 0.3],
    run: [0.55, 1], signal: [0.15, 0.4], train: [1.5, 3.5], sharp: [0.3, 0.7], veins: [0.35, 0.8], shy: [0.1, 0.6],
  },
  build: buildMagmalily,
})

defineFamily({
  id: 'basaltpipe', name: 'Basaltpipes', habitat: 'dryland',
  echo: 'columnar basalt organ-pipes and fumarole vents',
  about: 'Stepped clusters of crisp hexagonal stone columns of many heights, joined at their cooling fractures, with plumes of glowing gas surging from vents at the tops.',
  height: [0.8, 4.8],
  skins: { plain: 5, mottled: 2 },
  roots: { sprawl: 2, none: 3 },
  palettes: ['Sulphur vent', 'Cobalt fire', 'Hot spring', 'Blood moon', 'Ember reef', 'Copper dusk', 'Glacier vein', 'Night orchid'],
  nouns: ['basalt', 'pipe', 'organ', 'vent', 'column', 'flue'],
  genes: {
    girth: [0.06, 0.11], spread: [0.25, 0.9],
    columns: [12, 22, 17, 'Columns', 'shape'], vents: [0.3, 0.72, 0.48, 'Active vents', 'tips'], plume: [0.65, 1.45, 1.05, 'Gas plumes', 'tips'],
    run: [0.7, 1], signal: [0.35, 0.85], train: [2, 4.5], sharp: [0.25, 0.65], spark: [0.15, 0.55],
    breath: [0.15, 0.5], throb: [0.15, 0.45], beat: [0, 0.1], tempo: [0.12, 0.3], restless: [0.1, 0.4],
  },
  build: buildBasaltpipe,
})

defineFamily({
  id: 'pumiceball', name: 'Pumiceballs', habitat: 'dryland',
  echo: 'volcanic pumice stones and balanced desert cairns',
  about: 'Porous matte stone spheres stacked on faceted stone stalks and collared necks, hollowed with real gas-bubble holes so incandescent fire glows out from their hearts.',
  height: [0.55, 3.0],
  skins: { plain: 4, mottled: 2 },
  roots: { sprawl: 2, none: 3 },
  palettes: ['Ember reef', 'Blood moon', 'Sulphur vent', 'Mango shade', 'Copper dusk', 'Cobalt fire'],
  nouns: ['pumice', 'cairn', 'brazier', 'cinder', 'orb', 'hearth'],
  genes: {
    girth: [0.034, 0.06], arms: [3, 4, 4, 'Spheres', 'shape'], spread: [0.3, 0.9], holes: [0.25, 0.9], tipSize: [0.85, 1.25],
    throb: [0.45, 0.95], tempo: [0.12, 0.32], run: [0.35, 0.8], spark: [0.25, 0.7], signal: [0.15, 0.4], train: [1.2, 3],
    breath: [0.05, 0.25], beat: [0, 0.1], restless: [0, 0.05],
  },
  build: buildPumiceball,
})

defineFamily({
  id: 'slagvine', name: 'Slagvines', habitat: 'thicket',
  echo: 'strangler briars and furnace clinker slag',
  about: 'Knotted vines of fused dark clinker and glassy slag arching and braiding through the thicket, with glowing trails of glossy molten beads crawling along their ridges.',
  height: [0.8, 4.2],
  skins: { plain: 4, mottled: 2, marbled: 1 },
  roots: { sprawl: 3, none: 2 },
  palettes: ['Blood moon', 'Ember reef', 'Sulphur vent', 'Copper dusk', 'Mango shade', 'Cobalt fire'],
  nouns: ['slag', 'clinker', 'vine', 'braid', 'smelt', 'cinder'],
  genes: {
    girth: [0.022, 0.042], arms: [3, 5, 4, 'Vines', 'shape'], spread: [0.35, 0.95],
    beads: [12, 26, 18, 'Molten beads', 'cover'],
    dots: [0.68, 1], run: [0.58, 1], signal: [0.28, 0.72], train: [2, 5], sharp: [0.45, 0.85],
    throb: [0.25, 0.65], breath: [0.1, 0.35], beat: [0, 0.15], tempo: [0.14, 0.35], restless: [0.05, 0.25],
  },
  build: buildSlagvine,
})

defineFamily({
  id: 'ironfern', name: 'Ironferns', habitat: 'meadow',
  echo: 'ostrich ferns and wrought-iron scrolls',
  about: 'Rusted forged-iron fronds that unroll from coiled metal fiddleheads into serrated iron blades, throwing crackling bursts of bright sparks from their tips.',
  height: [0.45, 2.2],
  skins: { plain: 4, mottled: 2 },
  roots: { sprawl: 3, none: 2 },
  palettes: ['Copper dusk', 'Blood moon', 'Ember reef', 'Sulphur vent', 'Mango shade', 'Cobalt fire'],
  nouns: ['iron', 'fern', 'rust', 'scroll', 'forge', 'spark'],
  genes: {
    arms: [7, 14, 10, 'Fronds', 'shape'], pairs: [8, 15, 12, 'Pinna pairs', 'shape'], spread: [0.35, 0.95],
    arch: [0.45, 1.05, 0.78, 'Frond arch', 'shape'], rust: [0.3, 0.85, 0.55, 'Rust patina', 'cover'],
    spark: [0.7, 1], dots: [0.45, 0.95], run: [0.45, 0.9], signal: [0.4, 0.95], train: [2.2, 5], sharp: [0.55, 0.95],
    wave: [0.2, 0.6], restless: [0.05, 0.25], breath: [0, 0.15], beat: [0, 0.15], shy: [0.2, 0.8],
  },
  build: buildIronfern,
})

defineFamily({
  id: 'geyserhorn', name: 'Geyserhorns', habitat: 'dryland',
  echo: 'travertine hot-spring terraces and volcanic horns',
  about: 'Curved horn-shaped stone chimneys ringed with layered scalloped mineral terraces, pulsing luminous plumes of hot steam light out of their flared mouths.',
  height: [0.7, 4.2],
  skins: { plain: 4, banded: 2, mottled: 1 },
  roots: { sprawl: 2, none: 3 },
  palettes: ['Hot spring', 'Sulphur vent', 'Sea glass', 'Copper dusk', 'Glacier vein', 'Ember reef', 'Dust lily'],
  nouns: ['geyser', 'horn', 'sinter', 'vent', 'terrace', 'plume'],
  genes: {
    girth: [0.095, 0.165], arms: [3, 4, 3, 'Horns', 'shape'], spread: [0.3, 0.95],
    terraces: [6, 12, 8, 'Mineral terraces', 'shape'], shelf: [0.18, 0.4, 0.28, 'Terrace depth', 'shape'], steam: [0.7, 1.45, 1.05, 'Steam plume', 'tips'],
    run: [0.75, 1], signal: [0.4, 0.95], train: [2, 4.5], sharp: [0.25, 0.6], breath: [0.35, 0.8],
    throb: [0.2, 0.55], tempo: [0.15, 0.38], restless: [0.15, 0.45], beat: [0, 0.1],
  },
  build: buildGeyserhorn,
})

defineFamily({
  id: 'lichenrock', name: 'Lichenrocks', habitat: 'rot',
  echo: 'glacial boulders, map-lichens and desert stone-roses',
  about: 'Angular weathered boulders crusted with bioluminescent map-lichens and ruffled foliose rosettes, their crevices blooming with chiseled layered stone flowers.',
  height: [0.35, 2.2],
  skins: { plain: 4, mottled: 2 },
  roots: { sprawl: 2, none: 3 },
  palettes: ['Verdigris', 'Toxic lime', 'Night orchid', 'Jade smoke', 'Royal rot', 'Copper dusk', 'Sulphur vent', 'Hot spring', 'Deep lagoon'],
  nouns: ['lichen', 'cairn', 'boulder', 'stone', 'rose', 'slate'],
  genes: {
    spread: [0.35, 0.95], tipSize: [0.85, 1.25],
    lichen: [0.35, 0.9, 0.62, 'Lichen crust', 'cover'], flowers: [4, 9, 6, 'Stone flowers', 'tips'],
    spark: [0.3, 0.85], ring: [0.3, 0.8], run: [0.2, 0.6], signal: [0.12, 0.4], train: [1.5, 3.5], sharp: [0.3, 0.7],
    breath: [0, 0.15], beat: [0, 0.1], throb: [0.1, 0.4], tempo: [0.1, 0.28],
  },
  build: buildLichenrock,
})

defineFamily({
  id: 'meteorbloom', name: 'Meteorblooms', habitat: 'dryland',
  echo: 'cratered iron meteorites and flame lilies',
  about: 'Heavy iron-nickel meteorites dimpled with impact craters and fractured cleanly open, a swirling living flower of licking fire petals blooming straight from the incandescent crack.',
  height: [0.55, 2.8],
  skins: { plain: 5, mottled: 2 },
  roots: { sprawl: 2, none: 3 },
  palettes: ['Blood moon', 'Mango shade', 'Ember reef', 'Sulphur vent', 'Copper dusk', 'Cobalt fire'],
  nouns: ['meteor', 'iron', 'crater', 'flare', 'cinder', 'star'],
  genes: {
    tipSize: [0.85, 1.3], petals: [6, 11, 8, 'Flame petals', 'tips'], split: [0.42, 0.95, 0.68, 'Crack width', 'shape'],
    craters: [12, 24, 18, 'Impact craters', 'cover'],
    run: [0.65, 1], spark: [0.4, 0.9], wave: [0.4, 0.9], signal: [0.35, 0.85], train: [2, 4.5], sharp: [0.35, 0.75],
    throb: [0.35, 0.8], beat: [0.15, 0.45], tempo: [0.18, 0.42], restless: [0.35, 0.9], shy: [-0.4, 0.5],
  },
  build: buildMeteorbloom,
})
