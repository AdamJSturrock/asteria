// Families of team structures: nested scales, three-tier epibionts, swarm colonies,
// colonies of specialists, and anastomosing catenary living bridges.
import { defineFamily } from './registry.js'
import {
  buildChainlord, buildFlockweed, buildHostTower, buildRussianForest, buildSpanbridge,
} from '../parts/structures-families.js'

// 1. RUSSIAN FORESTS — nested scales: trees whose leaves are tiny trees whose leaves are tinier still.
defineFamily({
  id: 'russianforest', name: 'Russian forests', habitat: 'canopy',
  echo: 'recursive bonsai groves and fractal canopies',
  about: 'A tree whose leaves are tiny trees whose leaves are tinier still: three nested scales of branching trunks, crowns and glowing micro-groves growing out of every branch tip.',
  height: [3.5, 11],
  skins: { plain: 4, mottled: 2, marbled: 2 },
  roots: { buttress: 3, sprawl: 2, web: 1 },
  palettes: ['Jade smoke', 'Verdigris', 'Copper dusk', 'Night orchid', 'Deep lagoon', 'Sea glass', 'Ember reef', 'Glacier vein', 'Hot spring', 'Kelp forge', 'Pearl moth', 'Royal rot'],
  nouns: ['forest', 'grove', 'doll', 'canopy', 'fractal', 'tier'],
  genes: {
    girth: [0.04, 0.075], arms: [4, 7], tiers: [1, 2], spread: [0.42, 0.9],
    nestDepth: [2.6, 3], nestScale: [0.24, 0.34],
    run: [0.55, 1], dots: [0.2, 0.7], signal: [0.2, 0.55], train: [2, 4.5],
    breath: [0.1, 0.4], beat: [0, 0.25], restless: [0.12, 0.48], veins: [0.2, 0.6],
  },
  build: buildRussianForest,
})

// 2. HOST TOWERS — three-tier epibiont stacks: colossal host, planet-suited epiphytes, crust colonies on those.
defineFamily({
  id: 'hosttower', name: 'Host towers', habitat: 'canopy',
  echo: 'strangler figs and cloud-forest banyan towers',
  about: 'A colossal gnarled host tower whose forks and bark terraces cradle a whole second flora of planet-suited epiphytes, which in turn are coated in glowing miniature crust colonies.',
  height: [4.5, 14],
  skins: { mottled: 3, plain: 3, marbled: 2 },
  roots: { buttress: 3, stilts: 2, sprawl: 2 },
  palettes: ['Kelp forge', 'Copper dusk', 'Verdigris', 'Jade smoke', 'Royal rot', 'Dust lily', 'Night orchid', 'Deep lagoon', 'Ember reef', 'Bruised plum', 'Hot spring', 'Glacier vein'],
  nouns: ['tower', 'host', 'banyan', 'cradle', 'terrace', 'ark'],
  genes: {
    girth: [0.05, 0.084], arms: [4, 8], spread: [0.45, 0.95], epibiont: [0.75, 1],
    run: [0.35, 0.85], spark: [0.3, 0.85], signal: [0.15, 0.45],
    breath: [0.15, 0.45], beat: [0.05, 0.25], restless: [0.15, 0.52], veins: [0.15, 0.5],
  },
  build: buildHostTower,
})

// 3. FLOCKWEEDS — swarm colonies: hundreds of small plants flocking into one shape, linked by gossamer threads.
defineFamily({
  id: 'flockweed', name: 'Flockweeds', habitat: 'adrift',
  echo: 'starling murmurations and drifting plankton blooms',
  about: 'Hundreds of tiny airborne plantlets flocking together into one shifting macro-shape, linked by gossamer silk threads so the whole cloud drifts, ripples and re-forms as one organism.',
  height: [2.0, 8.5],
  skins: { plain: 4, spotted: 2 },
  palettes: ['Sea glass', 'Night orchid', 'Glacier vein', 'Pearl moth', 'Ultraviolet', 'Hot spring', 'Deep lagoon', 'Coral noon', 'Void bloom', 'Salt rose', 'Cobalt fire', 'Verdigris'],
  nouns: ['flock', 'swarm', 'murmur', 'cloud', 'shoal', 'drift'],
  genes: {
    arms: [140, 225, 180, 'Flock size', 'shape'], spread: [0.35, 0.95],
    hover: [0.5, 0.95], roam: [0.35, 0.85], roll: [0, 0],
    restless: [0.8, 1.8], wave: [0.45, 0.95], spark: [0.45, 0.95], run: [0.4, 0.9], dots: [0.35, 0.85],
    shy: [0.5, 1.3], bristle: [0.4, 0.9], ripple: [0.4, 0.9],
  },
  build: buildFlockweed,
})

// 4. CHAINLORDS — colonies of specialists: float, swimmer, feeder, lamp and stinger budding in strict order.
defineFamily({
  id: 'chainlord', name: 'Chainlords', habitat: 'adrift', water: true,
  echo: 'siphonophores and deep-sea colonial chains',
  about: 'A single sinuous colony budding five distinct specialist organs in strict order along a glowing spine: a crested gas-float prow, pulsing swimming bells, flared feeding mouths, hooded reflector lamps, and trailing barbed stingers.',
  height: [2.5, 14],
  skins: { plain: 4, banded: 2 },
  palettes: ['Deep lagoon', 'Void bloom', 'Ultraviolet', 'Cobalt fire', 'Ember reef', 'Night orchid', 'Hot spring', 'Sea glass', 'Glacier vein', 'Coral noon', 'Bruised plum', 'Blood moon'],
  nouns: ['chain', 'lord', 'convoy', 'train', 'siphon', 'banner'],
  genes: {
    arms: [12, 24, 17, 'Modules', 'shape'], curl: [0.3, 1.25], girth: [0.026, 0.048, 0.036, 'Module scale', 'shape'],
    tendrils: [8, 20], tendrilLength: [0.6, 1.4],
    hover: [0.45, 0.9], roam: [0.3, 0.8], roll: [0, 0],
    beat: [0.55, 0.95], tempo: [0.22, 0.48], run: [0.7, 1], dots: [0.4, 0.9], signal: [0.35, 0.9], train: [2.5, 5.5],
    shy: [0.3, 1.1], coil: [0.4, 0.9],
  },
  build: buildChainlord,
})

// 5. SPANBRIDGES — anastomosing living bridges: spaced root-towers welding overhead into catenary lantern spans.
defineFamily({
  id: 'spanbridge', name: 'Spanbridges', habitat: 'thicket',
  echo: 'living root bridges and strangler archways',
  about: 'Spaced root-towers that lean across open air and weld overhead into braided catenary suspension arches, hanging an inverted garden of glowing lantern-bells and silk tassels in the void beneath.',
  height: [2.2, 8.5],
  skins: { plain: 3, mottled: 3, banded: 2 },
  roots: { buttress: 3, sprawl: 2, web: 1 },
  palettes: ['Copper dusk', 'Night orchid', 'Ember reef', 'Verdigris', 'Deep lagoon', 'Royal rot', 'Hot spring', 'Bruised plum', 'Jade smoke', 'Cobalt fire', 'Mango shade', 'Void bloom'],
  nouns: ['bridge', 'span', 'arch', 'viaduct', 'cloister', 'vault'],
  genes: {
    girth: [0.028, 0.055], arms: [2, 4, 3, 'Towers', 'shape'], spread: [0.45, 1], droop: [0.2, 0.85],
    tendrils: [6, 16], run: [0.65, 1], dots: [0.3, 0.85], ring: [0.3, 0.8], signal: [0.25, 0.7], train: [2, 5],
    breath: [0.15, 0.45], beat: [0.15, 0.5], restless: [0.2, 0.65], wave: [0.3, 0.75],
  },
  build: buildSpanbridge,
})
