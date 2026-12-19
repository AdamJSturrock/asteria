// Families of team matterfam: iridescence, bubbles, spawn, foam, lava, rime and geodes.
import { defineFamily } from './registry.js'
import '../parts/matterfam.js'
import { buildFoambush, buildFrothcoral, buildSpawnwillow } from '../parts/matterfam-bubble.js'
import { buildBeetleleaf, buildOpalfern, buildSoapbloom } from '../parts/matterfam-irid.js'
import { buildGeodepod, buildLavaspine, buildRimewood } from '../parts/matterfam-mineral.js'

defineFamily({
  id: 'frothcoral', name: 'Frothcorals', habitat: 'reef', water: true,
  echo: 'bubble coral and sea foam',
  about: 'Porous limestone heads, rings and arches crowned with packed clouds of translucent bubbles in every size. Light is trapped inside the largest bladders, and fine sweepers stream from the crevices between them.',
  height: [0.4, 2.4],
  skins: { plain: 4, mottled: 2, spotted: 2 },
  roots: { sprawl: 2, web: 2, none: 1 },
  palettes: ['Deep lagoon', 'Sea glass', 'Hot spring', 'Coral noon', 'Glacier vein', 'Pearl moth', 'Night orchid', 'Ember reef', 'Ultraviolet', 'Salt rose', 'Jade smoke', 'Verdigris', 'Cobalt fire'],
  nouns: ['froth', 'bubble', 'foam', 'coral', 'bladder', 'pearl'],
  genes: {
    arms: [28, 72, 48, 'Bubbles', 'shape'], girth: [0.06, 0.135, 0.095, 'Bubble size', 'shape'], spread: [0.3, 1],
    litRatio: [0.22, 0.65, 0.42, 'Lit bubbles', 'tips'], tendrils: [6, 18], tendrilLength: [0.4, 1.2],
    breath: [0.35, 0.85], beat: [0.3, 0.75], tempo: [0.12, 0.3], spark: [0.35, 0.9], ring: [0.2, 0.6], run: [0.15, 0.45], restless: [0.3, 0.9], shy: [0.3, 1.1],
  },
  build: buildFrothcoral,
})

defineFamily({
  id: 'spawnwillow', name: 'Spawnwillows', habitat: 'mire',
  echo: 'weeping willows draped in frogspawn',
  about: 'Gnarled wetland trees with wet fluted boughs that hang long curtains of clear gelatinous spawn. A bright lit dot turns inside every egg, pulsing down the strands as they swing together.',
  height: [2.4, 10],
  skins: { plain: 4, mottled: 3, marbled: 1 },
  roots: { buttress: 3, stilts: 2, sprawl: 2, web: 1 },
  palettes: ['Verdigris', 'Jade smoke', 'Deep lagoon', 'Sea glass', 'Night orchid', 'Toxic lime', 'Royal rot', 'Kelp forge', 'Hot spring', 'Copper dusk', 'Glacier vein', 'Void bloom'],
  nouns: ['spawn', 'willow', 'roe', 'curtain', 'weeper', 'clutch'],
  genes: {
    girth: [0.026, 0.052], arms: [5, 11], spread: [0.4, 0.95], droop: [0.25, 0.85], lean: [0, 0.45],
    strands: [22, 46, 34, 'Spawn strands', 'cover'], eggSize: [0.75, 1.35, 1, 'Egg size', 'tips'],
    breath: [0.15, 0.45], beat: [0.1, 0.35], tempo: [0.15, 0.35], dots: [0.5, 1], run: [0.35, 0.85], spark: [0.25, 0.7], signal: [0.15, 0.45], train: [2, 5], restless: [0.15, 0.5], veins: [0.15, 0.45],
  },
  build: buildSpawnwillow,
})

defineFamily({
  id: 'soapbloom', name: 'Soapblooms', habitat: 'bloom',
  echo: 'clematis and soap-bubble wands',
  about: 'Slender metallic wire stems ending in flowers whose petals are shimmering soap films stretched taut on bent wire frames. They billow in the slightest draught and flare with rainbow oil-bands.',
  height: [0.4, 2.2],
  skins: { plain: 5, mottled: 1 },
  roots: { web: 3, loops: 1, none: 1 },
  palettes: ['Pearl moth', 'Sea glass', 'Salt rose', 'Night orchid', 'Ultraviolet', 'Coral noon', 'Glacier vein', 'Hot spring', 'Deep lagoon', 'Void bloom', 'Bruised plum', 'Cobalt fire'],
  nouns: ['film', 'bloom', 'wand', 'prism', 'bubble', 'shimmer'],
  genes: {
    arms: [1, 6, 3, 'Stems', 'shape'], petals: [4, 9, 6, 'Petals', 'tips'], girth: [0.005, 0.011],
    spread: [0.25, 0.9], tipSize: [0.85, 1.35], curl: [0.2, 1.2],
    wave: [0.55, 1], ring: [0.45, 0.95], spark: [0.2, 0.6], signal: [0.25, 0.65], restless: [0.35, 0.95], shy: [0.2, 0.9], beat: [0.15, 0.45], tempo: [0.2, 0.45],
  },
  build: buildSoapbloom,
})

defineFamily({
  id: 'opalfern', name: 'Opalferns', habitat: 'meadow',
  echo: 'maidenhair and ostrich ferns',
  about: 'Arching dark lacquered rachises lined with translucent opal pinnae that flash play-of-colour from every angle, coiled fiddleheads waiting at the centre as waves of light roll from foot to tip.',
  height: [0.4, 2.0],
  skins: { plain: 4, mottled: 2, marbled: 1 },
  roots: { web: 3, sprawl: 1, none: 1 },
  palettes: ['Pearl moth', 'Glacier vein', 'Sea glass', 'Deep lagoon', 'Night orchid', 'Ultraviolet', 'Hot spring', 'Salt rose', 'Jade smoke', 'Void bloom', 'Coral noon', 'Cobalt fire'],
  nouns: ['opal', 'fern', 'frond', 'plume', 'gleam', 'crozier'],
  genes: {
    arms: [6, 15, 10, 'Fronds', 'shape'], pairs: [8, 18, 13, 'Pinna pairs', 'shape'], spread: [0.3, 1],
    arch: [0.4, 1.3, 0.8, 'Frond arch', 'shape'], girth: [0.008, 0.018], croziers: [2, 5, 3, 'Fiddleheads', 'tips'],
    run: [0.75, 1], train: [2.5, 5.5], signal: [0.35, 0.85], sharp: [0.35, 0.75], wave: [0.4, 0.85], ring: [0.25, 0.65], breath: [0.1, 0.35], restless: [0.25, 0.7], veins: [0.4, 0.85],
  },
  build: buildOpalfern,
})

defineFamily({
  id: 'beetleleaf', name: 'Shellbushes', habitat: 'thicket',
  echo: 'scarab wing-cases and sensitive plants',
  about: 'Jointed dark shrubs hung with hinged pairs of hard, striated beetle-shell leaves in metallic green and violet. They snap shut on a beat and click back open to flash glowing under-wings.',
  height: [0.6, 2.8],
  skins: { plain: 4, mottled: 2, spotted: 1 },
  roots: { sprawl: 3, buttress: 1, web: 1 },
  palettes: ['Night orchid', 'Verdigris', 'Deep lagoon', 'Bruised plum', 'Ultraviolet', 'Jade smoke', 'Royal rot', 'Toxic lime', 'Void bloom', 'Cobalt fire'],
  nouns: ['shell', 'scarab', 'clasp', 'wing', 'bush', 'carapace'],
  genes: {
    arms: [4, 9, 6, 'Branches', 'shape'], tiers: [1, 3], spread: [0.35, 0.95], girth: [0.014, 0.03],
    leafSize: [0.09, 0.18, 0.13, 'Shell size', 'cover'], openness: [0.2, 0.9, 0.55, 'Shell gap', 'cover'],
    beat: [0.65, 1], tempo: [0.35, 0.85], shy: [0.7, 1.5], spark: [0.35, 0.85], wave: [0.3, 0.7], restless: [0.3, 0.8], run: [0.15, 0.45], sharp: [0.65, 1],
  },
  build: buildBeetleleaf,
})

defineFamily({
  id: 'foambush', name: 'Foambushes', habitat: 'dryland',
  echo: 'pumice cushions and spittlebug froth',
  about: 'Gnarled arid stems ending in flared woody vents that blow porous cushions of dry, brittle glassy foam and frosted blisters, linked by spun-glass threads.',
  height: [0.35, 1.8],
  skins: { plain: 3, mottled: 3, spotted: 1 },
  roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Salt rose', 'Dust lily', 'Pearl moth', 'Sea glass', 'Copper dusk', 'Sulphur vent', 'Jade smoke', 'Coral noon', 'Glacier vein', 'Hot spring', 'Mango shade'],
  nouns: ['foam', 'pumice', 'vent', 'froth', 'cushion', 'meringue'],
  genes: {
    arms: [4, 10, 7, 'Vents', 'shape'], spread: [0.35, 1], foam: [0.5, 1.35, 0.9, 'Foam cushion', 'shape'],
    blisters: [18, 52, 34, 'Glassy blisters', 'cover'], girth: [0.025, 0.055],
    breath: [0.45, 0.95], beat: [0.25, 0.6], tempo: [0.1, 0.28], run: [0.3, 0.75], spark: [0.2, 0.55], signal: [0.15, 0.4], veins: [0.1, 0.3],
  },
  build: buildFoambush,
})

defineFamily({
  id: 'lavaspine', name: 'Emberspines', habitat: 'dryland',
  echo: 'volcanic hornitos and columnar cacti',
  about: 'Ribbed basalt columns armed with obsidian spines and split by thin glowing fissures over molten cores. Lava wells over every crater and runs down the columns, and viscous drops stretch from their elbows and arches.',
  height: [0.8, 4.5],
  skins: { plain: 4, mottled: 2, marbled: 2 },
  roots: { sprawl: 3, buttress: 2, web: 1 },
  palettes: ['Blood moon', 'Ember reef', 'Sulphur vent', 'Mango shade', 'Cobalt fire', 'Copper dusk', 'Hot spring', 'Ultraviolet', 'Void bloom'],
  nouns: ['ember', 'spine', 'slag', 'cinder', 'pillar', 'furnace'],
  genes: {
    girth: [0.05, 0.1], arms: [2, 6, 4, 'Columns', 'shape'], spread: [0.25, 0.85],
    cracks: [0.3, 1, 0.65, 'Magma cracks', 'shape'], spines: [14, 42, 26, 'Spines', 'cover'], drips: [0.4, 1.3, 0.85, 'Lava drips', 'tips'],
    throb: [0.45, 0.9], breath: [0.25, 0.65], tempo: [0.1, 0.25], run: [0.55, 1], signal: [0.12, 0.35], train: [1.5, 3.5], sharp: [0.3, 0.7], veins: [0.4, 0.85],
  },
  build: buildLavaspine,
})

defineFamily({
  id: 'rimewood', name: 'Rimewoods', habitat: 'canopy',
  echo: 'hoarfrost trees and rime-encrusted pines',
  about: 'Trees grown entirely of translucent faceted rime ice, with aurora-like veins of light frozen inside their trunks, feathery hoarfrost plumes on every branch and organ-pipes of icicles below.',
  height: [3.5, 16],
  skins: { plain: 5, marbled: 1 },
  roots: { buttress: 3, sprawl: 2, web: 1 },
  palettes: ['Glacier vein', 'Pearl moth', 'Ink and milk', 'Sea glass', 'Deep lagoon', 'Void bloom', 'Jade smoke', 'Night orchid', 'Cobalt fire', 'Salt rose'],
  nouns: ['rime', 'frost', 'spire', 'glacier', 'icicle', 'plume'],
  genes: {
    girth: [0.028, 0.058], arms: [5, 11], tiers: [2, 3], spread: [0.35, 0.9], lean: [0.05, 0.45],
    feathers: [0.6, 1.4, 1, 'Rime feathers', 'cover'], icicles: [0.5, 1.4, 1, 'Icicles', 'cover'],
    spark: [0.45, 0.95], run: [0.2, 0.55], ring: [0.15, 0.5], signal: [0.08, 0.25], breath: [0, 0.15], beat: [0, 0.1], restless: [0.02, 0.12],
  },
  build: buildRimewood,
})

defineFamily({
  id: 'geodepod', name: 'Geodepods', habitat: 'rot',
  echo: 'agate geodes and split seed pods',
  about: 'Heavy, dull stone pods anchored by dark roots and fractured open along agate-banded rims, revealing hollows bristling with glowing crystal prisms. Some split onto a hollow so black it swallows the light, ringed by a glowing accretion rim.',
  height: [0.4, 2.2],
  skins: { plain: 4, mottled: 2, marbled: 1 },
  roots: { web: 3, sprawl: 2, none: 1 },
  palettes: ['Night orchid', 'Ultraviolet', 'Void bloom', 'Cobalt fire', 'Glacier vein', 'Bruised plum', 'Ember reef', 'Hot spring', 'Deep lagoon', 'Toxic lime', 'Sulphur vent', 'Blood moon'],
  nouns: ['geode', 'pod', 'druse', 'hollow', 'cleft', 'crystal'],
  genes: {
    arms: [1, 6, 3, 'Pods', 'shape'], spread: [0.3, 0.95], crystals: [16, 48, 30, 'Crystals', 'tips'],
    split: [0.35, 1, 0.7, 'Split width', 'shape'], girth: [0.16, 0.34, 0.24, 'Pod size', 'shape'],
    throb: [0.35, 0.85], spark: [0.5, 1], beat: [0.15, 0.45], tempo: [0.12, 0.3], run: [0.25, 0.65], signal: [0.15, 0.45], shy: [0.2, 0.8],
  },
  build: buildGeodepod,
})
