// Families of team tide. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { buildAnemone, buildBed, buildBell, buildKelp, buildLily, buildPen, buildSoft } from '../parts/tide.js'

defineFamily({
  id: 'anemone', name: 'Anemones', habitat: 'reef', echo: 'sea anemones and tube anemones', water: true,
  about: 'A muscular ribbed column on a gripping foot, an oral disc, and hundreds of arms in whorls: bulb-tipped, forked, beaded, coiled or ribboned by species.',
  height: [0.5, 2], form: { polyps: 1 }, stem: { column: 1 }, cover: { verrucae: 2, bare: 3 }, tip: { anemone: 1 }, growth: { none: 1 }, skins: { plain: 4, mottled: 2, banded: 1.5, marbled: 1.5 },
  genes: { girth: [0.055, 0.1], lean: [0, 0.6], flare: [0.2, 1], wander: [0, 0.5], tipSize: [0.85, 1.25], tendrils: [12, 34], tendrilLength: [0.8, 1.6], curl: [0, 1.2], coverDensity: [0.5, 1.5] },
  headSize: 0.22, nouns: ['anemone', 'polyp', 'rose', 'tuft', 'crown'], build: buildAnemone,
})

defineFamily({
  id: 'kelp', name: 'Kelps', habitat: 'reef', echo: 'giant kelp, bull kelp, sea palms and oarweeds', water: true,
  about: 'A holdfast of melted, branching roots; stipes that rise and bend over in the current; broad translucent ruffled blades on bladders that glow.',
  height: [3, 30], form: { kelp: 1 }, stem: { stipe: 1 }, cover: { fronds: 1 }, tip: { kelptip: 1 }, growth: { none: 1 }, skins: { plain: 4, mottled: 2, banded: 1, marbled: 1 },
  palettes: ['Kelp forge', 'Copper dusk', 'Sulphur vent', 'Verdigris', 'Jade smoke', 'Hot spring', 'Mango shade', 'Toxic lime', 'Royal rot', 'Deep lagoon', 'Blood moon', 'Sea glass', 'Ember reef', 'Night orchid'],
  genes: { girth: [0.004, 0.008], arms: [3, 6], wander: [0.1, 0.6], coverDensity: [0.7, 1.3], coverLength: [0.8, 1.3], ruffle: [0.2, 1, 0.5, 'Ruffle', 'cover'] },
  headSize: 0.03, nouns: ['kelp', 'wrack', 'oar', 'palm', 'streamer'], build: buildKelp,
})

defineFamily({
  id: 'sealily', name: 'Sea lilies', habitat: 'reef', echo: 'stalked crinoids and feather stars', water: true,
  about: 'A jointed stalk of star-shaped columnals with whorls of hooked cirri, a cup of plates, and arms that fork, feather with pinnules and curl at the tips.',
  height: [0.8, 3], form: { lily: 1 }, stem: { columnal: 1 }, cover: { bare: 1 }, tip: { crinoid: 1 }, growth: { none: 1 }, skins: { plain: 4, mottled: 1.5, marbled: 1 },
  genes: { girth: [0.008, 0.014], wander: [0.1, 0.6], tendrilLength: [1, 1.7], curl: [0.5, 1.3] },
  headSize: 0.07, nouns: ['lily', 'feather', 'parasol', 'stalk', 'star'], build: buildLily,
})

defineFamily({
  id: 'seapen', name: 'Sea pens', habitat: 'reef', echo: 'sea pens, sea whips and umbellulids', water: true,
  about: 'A fleshy quill anchored by a swollen bulb, with ranks of crescent leaves edged in polyps; bands of light seem to run up it as the leaves ripple in turn.',
  height: [0.6, 2.4], form: { quill: 1 }, stem: { quill: 1 }, cover: { penleaves: 1 }, tip: { umbel: 1 }, growth: { none: 1 }, skins: { plain: 4, mottled: 1, marbled: 1 },
  genes: { girth: [0.016, 0.026], wander: [0.1, 0.6], coverLength: [0.8, 1.25] },
  headSize: 0.05, nouns: ['pen', 'quill', 'feather', 'whip', 'plume'], build: buildPen,
})

defineFamily({
  id: 'softree', name: 'Soft trees', habitat: 'reef', echo: 'carnation corals, tree corals and pulsing xenia', water: true,
  about: 'A swollen, translucent trunk melted at its forks, its spicules showing in the skin, carrying blossoms of eight-armed polyps that shimmer open and shut.',
  height: [0.5, 2], form: { softtree: 1 }, stem: { spicule: 1 }, cover: { bare: 3, knobs: 1 }, tip: { blossom: 1 }, growth: { none: 1 }, skins: { plain: 4, mottled: 1.5, marbled: 1 },
  genes: { girth: [0.03, 0.05], coverDensity: [0.7, 1.4] },
  headSize: 0.05, nouns: ['tree', 'carnation', 'blossom', 'bush', 'pulse'], build: buildSoft,
})

defineFamily({
  id: 'veilbell', name: 'Veil bells', habitat: 'reef', echo: 'stalked jellyfish', water: true,
  about: 'A glassy bell on a soft stalk, lit from inside by its canals and gonads, pouring frilled oral veils and long marginal threads into the current.',
  height: [0.5, 2], form: { veil: 1 }, stem: { jelly: 1 }, cover: { bare: 1 }, tip: { veilbell: 1 }, growth: { none: 1 }, skins: { plain: 5, mottled: 1 },
  genes: { girth: [0.01, 0.018], wander: [0.1, 0.6], tendrils: [16, 40], tendrilLength: [1.1, 1.8] },
  headSize: 0.1, nouns: ['bell', 'lantern', 'veil', 'goblet', 'jelly'], build: buildBell,
})

defineFamily({
  id: 'ribbonbed', name: 'Ribbon beds', habitat: 'reef', echo: 'seagrass, eelgrass and tape grass', water: true,
  about: 'Runners crawl over the floor and send up sheathed shoots of long blades with lit margins, strap, corkscrew, fringed or paddle by species, all bending together as the current goes through.',
  height: [0.6, 2.4], form: { bed: 1 }, stem: { rhizome: 1 }, cover: { shoots: 1 }, tip: { spathe: 1 }, growth: { none: 1 }, skins: { plain: 5, mottled: 1 },
  genes: { girth: [0.008, 0.013], spread: [0.7, 1.3], tipCount: [0.15, 0.45], coverDensity: [0.8, 1.3] },
  headSize: 0.05, nouns: ['grass', 'ribbon', 'meadow', 'tape', 'bed'], build: buildBed,
})
