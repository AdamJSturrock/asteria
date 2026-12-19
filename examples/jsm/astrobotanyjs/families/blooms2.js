// Fourteen flower families: layered petals, translucent bells, blinking eyes, exploding star umbels,
// moth orchids, stacked lily towers, crumpled silk poppies, glass lotuses, spiral sunwheels,
// banded passionflowers, drifting lace fringes, liquid-light cup clusters, nocturnal moon blooms and prism crystals.
import { defineFamily } from './registry.js'
import { buildEyebloom, buildJellybell, buildSpiralrose, buildStarburst } from '../parts/blooms2-lush.js'
import { buildCrownlotus, buildLilytower, buildOrchidmask, buildSunwheel, buildVeilpoppy } from '../parts/blooms2-ornate.js'
import { buildCupcluster, buildFringebloom, buildNightbloom, buildPassiontrap, buildPrismbloom } from '../parts/blooms2-wild.js'

const QUIET = { plain: 5, mottled: 2, spotted: 1, marbled: 1 }

defineFamily({
  id: 'spiralrose', name: 'Spiralroses', habitat: 'bloom',
  echo: 'cabbage roses and camellias',
  about: 'Hundreds of overlapping velvet petals laid out in an exact golden-angle spiral that unfurls from a tight bud eye, every petal margin traced by a razor thread of light.',
  height: [0.45, 2.2], tip: { spiralrose: 1 }, skins: QUIET, roots: { web: 2, sprawl: 1, none: 2 },
  palettes: ['Salt rose', 'Blood moon', 'Ember reef', 'Coral noon', 'Bruised plum', 'Pearl moth', 'Night orchid', 'Mango shade', 'Ultraviolet', 'Hot spring', 'Dust lily', 'Sea glass'],
  nouns: ['rose', 'spiral', 'rosette', 'whorl', 'bloom'],
  genes: {
    girth: [0.009, 0.018], arms: [3, 6], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    petals: [0, 1, 0.6, 'Petal count', 'tips'], unfurl: [0.25, 0.95, 0.65, 'Unfurl', 'tips'],
    ring: [0.55, 1], run: [0.3, 0.8], signal: [0.18, 0.5], breath: [0.05, 0.25], beat: [0, 0.2], restless: [0.1, 0.35],
  },
  build: buildSpiralrose,
})

defineFamily({
  id: 'jellybell', name: 'Bellcurtains', habitat: 'bloom',
  echo: 'fuchsias, medusa bells and hanging lanterns',
  about: 'Scalloped bells of translucent glass petals hung one beneath another in pulsing chandelier tiers, lit radial canals glowing inside each dome while beaded tentacles stream below.',
  height: [0.7, 3.0], tip: { jellybell: 1 }, skins: { plain: 5, mottled: 1 }, roots: { web: 2, loops: 1, none: 2 },
  palettes: ['Deep lagoon', 'Sea glass', 'Glacier vein', 'Night orchid', 'Ultraviolet', 'Pearl moth', 'Coral noon', 'Hot spring', 'Void bloom', 'Salt rose', 'Cobalt fire', 'Bruised plum'],
  nouns: ['bell', 'curtain', 'medusa', 'chime', 'lantern'],
  genes: {
    girth: [0.011, 0.022], arms: [3, 6], tiers: [2, 3], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    tentacles: [8, 15, 11, 'Tentacles', 'tips'],
    beat: [0.58, 0.95], tempo: [0.18, 0.42], wave: [0.45, 0.95], ring: [0.4, 0.9], run: [0.35, 0.85], restless: [0.35, 0.85], shy: [0.2, 0.8],
  },
  build: buildJellybell,
})

defineFamily({
  id: 'eyebloom', name: 'Eyeblooms', habitat: 'bloom',
  echo: 'peacock ocelli and watching blossoms',
  about: 'Unblinking flowers whose centres are glossy glass-domed eyes with striated glowing irises and velvet pupils, cradled between curved veined petal lids fringed with pollen lashes that blink when approached.',
  height: [0.45, 2.0], tip: { eyebloom: 1 }, skins: QUIET, roots: { web: 2, sprawl: 1, none: 1 },
  palettes: ['Night orchid', 'Void bloom', 'Ultraviolet', 'Blood moon', 'Deep lagoon', 'Cobalt fire', 'Ember reef', 'Bruised plum', 'Toxic lime', 'Royal rot', 'Verdigris', 'Hot spring'],
  nouns: ['eye', 'watcher', 'gaze', 'ocellus', 'blink'],
  genes: {
    girth: [0.013, 0.024], arms: [3, 6], spread: [0.3, 0.9], tipSize: [0.85, 1.25],
    petals: [10, 16, 12, 'Outer petals', 'tips'], squint: [0.12, 0.36, 0.22, 'Lid closure', 'tips'],
    beat: [0.18, 0.42], tempo: [0.14, 0.34], shy: [0.75, 0.98], whole: [0, 0.1], shrink: [0, 0.15], duck: [0, 0.15], sink: [0, 0], shut: [0.65, 0.8], snap: [0.75, 0.98], recover: [1.5, 4], flash: [0.45, 0.95], spark: [0.25, 0.75], ring: [0.2, 0.65],
  },
  build: buildEyebloom,
})

defineFamily({
  id: 'starburst', name: 'Starbursts', habitat: 'meadow',
  echo: 'ornamental alliums and exploding fireworks',
  about: 'Exploding umbels of fine curving rays that arch outward like frozen fireworks, every ray tipped with a crisp miniature glowing star flower and trailing sparks.',
  height: [0.5, 2.4], tip: { starburst: 1 }, skins: { plain: 5, spotted: 1 }, roots: { web: 2, none: 3 },
  palettes: ['Ultraviolet', 'Cobalt fire', 'Ember reef', 'Hot spring', 'Night orchid', 'Sulphur vent', 'Glacier vein', 'Coral noon', 'Void bloom', 'Mango shade', 'Pearl moth', 'Salt rose'],
  nouns: ['burst', 'star', 'flare', 'spark', 'umbel'],
  genes: {
    girth: [0.006, 0.012], arms: [3, 6], spread: [0.3, 0.95], droop: [0.18, 0.85], tipSize: [0.85, 1.25],
    rays: [32, 62, 46, 'Firework rays', 'tips'],
    dots: [0.55, 1], spark: [0.55, 1], run: [0.35, 0.85], signal: [0.35, 0.85], train: [2.5, 5.5], sharp: [0.55, 0.95], beat: [0.1, 0.35], restless: [0.2, 0.6],
  },
  build: buildStarburst,
})

defineFamily({
  id: 'orchidmask', name: 'Moth orchids', habitat: 'bloom',
  echo: 'luna moths and spurred orchids',
  about: 'Arching spikes of flowers sculpted like resting moths and ceremonial masks: broad eyespot forewings, swallowtail hindwings, blazing lips with curling whisker-cirri and long trailing nectar spurs.',
  height: [0.45, 1.9], tip: { orchidmask: 1 }, skins: QUIET, roots: { none: 1 },
  palettes: ['Pearl moth', 'Night orchid', 'Salt rose', 'Bruised plum', 'Coral noon', 'Sea glass', 'Ultraviolet', 'Ember reef', 'Hot spring', 'Void bloom', 'Jade smoke', 'Dust lily'],
  nouns: ['moth', 'orchid', 'mask', 'spur', 'wing'],
  genes: {
    girth: [0.007, 0.013], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    flowers: [4, 7, 5, 'Moths per spray', 'tips'], tails: [0.9, 2.0, 1.4, 'Wing tails', 'tips'], spurs: [1.2, 2.4, 1.75, 'Spur length', 'tips'],
    beat: [0.08, 0.3], restless: [0.2, 0.65], wave: [0.15, 0.55], spark: [0.2, 0.6], run: [0.3, 0.75],
  },
  build: buildOrchidmask,
})

defineFamily({
  id: 'lilytower', name: 'Lilytowers', habitat: 'bloom',
  echo: 'giant Himalayan lilies and pagoda spires',
  about: 'Tall architectural spires stacked with whorls of six-tepaled trumpet lilies opening upward one tier above another, throats glowing and pollen-laden anthers thrusting to the sky.',
  height: [0.9, 3.6], tip: { lilytower: 1 }, skins: QUIET, roots: { web: 2, sprawl: 1, none: 2 },
  palettes: ['Salt rose', 'Pearl moth', 'Mango shade', 'Ember reef', 'Coral noon', 'Night orchid', 'Hot spring', 'Glacier vein', 'Sea glass', 'Dust lily', 'Sulphur vent', 'Bruised plum'],
  nouns: ['tower', 'lily', 'spire', 'pagoda', 'trumpet'],
  genes: {
    girth: [0.011, 0.022], arms: [3, 5], tiers: [3, 6], spread: [0.2, 0.8], tipSize: [0.85, 1.25],
    run: [0.5, 0.95], train: [2, 4.5], signal: [0.2, 0.5], breath: [0.08, 0.3], beat: [0.05, 0.25], restless: [0.05, 0.25],
  },
  build: buildLilytower,
})

defineFamily({
  id: 'veilpoppy', name: 'Veilpoppies', habitat: 'bloom',
  echo: 'Iceland poppies and crumpled silk',
  about: 'Gossamer petals crumpled like thin iridescent silk film so sunlight pours through every crease, ringing a stark dark velvet capsule and obsidian crown of glowing-tipped stamens.',
  height: [0.45, 2.0], tip: { veilpoppy: 1 }, skins: { plain: 5, mottled: 1 }, roots: { web: 2, none: 3 },
  palettes: ['Salt rose', 'Pearl moth', 'Coral noon', 'Mango shade', 'Ember reef', 'Blood moon', 'Sea glass', 'Night orchid', 'Ultraviolet', 'Hot spring', 'Glacier vein', 'Copper dusk'],
  nouns: ['poppy', 'veil', 'silk', 'goblet', 'film'],
  genes: {
    girth: [0.007, 0.013], arms: [3, 6], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    crinkle: [0.5, 1.15, 0.85, 'Silk crumple', 'tips'], stamens: [36, 72, 54, 'Dark stamens', 'tips'],
    wave: [0.45, 0.95], restless: [0.35, 0.9], ring: [0.3, 0.75], spark: [0.25, 0.65], beat: [0.05, 0.25],
  },
  build: buildVeilpoppy,
})

defineFamily({
  id: 'crownlotus', name: 'Crownlotuses', habitat: 'mire',
  echo: 'sacred lotuses and stained-glass chalices',
  about: 'Wide upturned mire pads veined with light beneath chalices of blown glass petals, each opening around a scalloped crown seed-head studded with burning lantern-seeds.',
  height: [0.5, 2.4], tip: { crownlotus: 1 }, skins: { plain: 5, mottled: 2 }, roots: { web: 2, sprawl: 1, none: 1 },
  palettes: ['Sea glass', 'Deep lagoon', 'Glacier vein', 'Hot spring', 'Salt rose', 'Pearl moth', 'Night orchid', 'Jade smoke', 'Verdigris', 'Coral noon', 'Void bloom', 'Cobalt fire'],
  nouns: ['lotus', 'crown', 'chalice', 'pad', 'glass'],
  genes: {
    girth: [0.009, 0.017], spread: [0.4, 1], tipSize: [0.85, 1.25],
    pads: [0, 1, 0.55, 'Mire pads', 'shape'], petals: [18, 34, 26, 'Glass petals', 'tips'], seeds: [10, 22, 16, 'Seed lights', 'tips'],
    spark: [0.45, 0.95], ring: [0.35, 0.85], run: [0.25, 0.65], breath: [0.1, 0.35], beat: [0.1, 0.3], tempo: [0.12, 0.28],
  },
  build: buildCrownlotus,
})

defineFamily({
  id: 'sunwheel', name: 'Sunwheels', habitat: 'meadow',
  echo: 'giant sunflowers and heliotropes',
  about: 'Colossal composite heads packed with crisp Fibonacci spirals of blooming florets inside layered grooved ray petals, every flower on the plant turning in unison toward the light.',
  height: [0.8, 3.5], tip: { sunwheel: 1 }, skins: QUIET, roots: { sprawl: 2, web: 2, none: 1 },
  palettes: ['Mango shade', 'Sulphur vent', 'Ember reef', 'Hot spring', 'Copper dusk', 'Coral noon', 'Kelp forge', 'Blood moon', 'Cobalt fire', 'Salt rose', 'Dust lily', 'Toxic lime'],
  nouns: ['wheel', 'sun', 'disc', 'crown', 'dial'],
  genes: {
    girth: [0.016, 0.03], arms: [3, 5], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    rays: [20, 38, 28, 'Ray petals', 'tips'], florets: [110, 210, 165, 'Spiral florets', 'tips'],
    ring: [0.45, 0.95], run: [0.35, 0.8], spark: [0.2, 0.6], beat: [0.05, 0.2], breath: [0.08, 0.28],
  },
  build: buildSunwheel,
})

defineFamily({
  id: 'passiontrap', name: 'Passionflowers', habitat: 'thicket',
  echo: 'passionflowers and climbing clockvines',
  about: 'Twining thicket vines with coiled tendrils and lobed leaves carrying intricate flowers of stacked zebra-banded corona rings, five hinged pollen paddles and three dramatic club stigmas.',
  height: [0.8, 3.4], tip: { passiontrap: 1 }, skins: QUIET, roots: { sprawl: 2, web: 2, loops: 1 },
  palettes: ['Night orchid', 'Ultraviolet', 'Bruised plum', 'Cobalt fire', 'Deep lagoon', 'Blood moon', 'Ember reef', 'Royal rot', 'Verdigris', 'Toxic lime', 'Void bloom', 'Coral noon'],
  nouns: ['passion', 'clock', 'wheel', 'corona', 'vine'],
  genes: {
    girth: [0.011, 0.021], arms: [3, 5], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    filaments: [40, 68, 54, 'Corona filaments', 'tips'],
    ring: [0.5, 1], run: [0.45, 0.9], wave: [0.3, 0.75], restless: [0.2, 0.55], beat: [0, 0.16], breath: [0, 0.18], shy: [0.35, 0.95], shut: [0.35, 0.75],
  },
  build: buildPassiontrap,
})

defineFamily({
  id: 'fringebloom', name: 'Fringeblooms', habitat: 'bloom',
  echo: 'fringed pinks and sea anemones in air',
  about: 'Cupped silk flowers whose petals divide cleanly into lacy ribbons and long undulating fringes that drift and ripple on the breeze like glowing anemone arms.',
  height: [0.45, 2.2], tip: { fringebloom: 1 }, skins: { plain: 5, mottled: 1 }, roots: { web: 2, none: 2 },
  palettes: ['Coral noon', 'Salt rose', 'Sea glass', 'Night orchid', 'Ultraviolet', 'Pearl moth', 'Ember reef', 'Hot spring', 'Deep lagoon', 'Bruised plum', 'Glacier vein', 'Cobalt fire'],
  nouns: ['fringe', 'lace', 'anemone', 'plume', 'tassel'],
  genes: {
    girth: [0.008, 0.015], arms: [3, 5], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    petals: [9, 15, 12, 'Petals', 'tips'], fringes: [4, 7, 6, 'Fringes per petal', 'tips'],
    restless: [0.45, 0.95], wave: [0.45, 0.9], run: [0.4, 0.85], dots: [0.3, 0.8], beat: [0.04, 0.18], breath: [0, 0.15],
  },
  build: buildFringebloom,
})

defineFamily({
  id: 'cupcluster', name: 'Cupclusters', habitat: 'bloom',
  echo: 'hydrangeas and nectar chalices',
  about: 'Branching domes and cascading sprays of small waxy cup flowers, every single chalice holding a glistening bead of glowing liquid light that occasionally wells over the lip.',
  height: [0.4, 2.0], tip: { cupcluster: 1 }, skins: QUIET, roots: { web: 2, sprawl: 1, none: 2 },
  palettes: ['Hot spring', 'Sea glass', 'Salt rose', 'Mango shade', 'Coral noon', 'Glacier vein', 'Deep lagoon', 'Pearl moth', 'Night orchid', 'Ember reef', 'Sulphur vent', 'Verdigris'],
  nouns: ['cup', 'chalice', 'cluster', 'drop', 'bowl'],
  genes: {
    girth: [0.011, 0.021], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    cups: [14, 28, 20, 'Cups', 'tips'],
    spark: [0.55, 1], throb: [0.15, 0.45], tempo: [0.15, 0.38], ring: [0.2, 0.6], breath: [0, 0.22], beat: [0.05, 0.22],
  },
  build: buildCupcluster,
})

defineFamily({
  id: 'nightbloom', name: 'Nightblooms', habitat: 'dryland',
  echo: 'desert roses and queen-of-the-night',
  about: 'Gnarled, dusty dryland caudexes and armored shrubs hung with tight dull day-buds that burst open at night into colossal pale moonlit flowers overflowing with glowing stamens.',
  height: [0.6, 2.8], tip: { nightbloom: 1 }, skins: { plain: 3, mottled: 3, marbled: 1 }, roots: { sprawl: 3, web: 1, none: 1 },
  palettes: ['Dust lily', 'Pearl moth', 'Ink and milk', 'Salt rose', 'Glacier vein', 'Sea glass', 'Copper dusk', 'Jade smoke', 'Void bloom', 'Night orchid', 'Sulphur vent', 'Hot spring'],
  nouns: ['moon', 'nightbloom', 'caudex', 'lantern', 'ghost'],
  genes: {
    girth: [0.02, 0.042], arms: [4, 6], spread: [0.3, 0.95], tipSize: [0.85, 1.28],
    petals: [9, 15, 12, 'Moon petals', 'tips'], stamens: [48, 86, 68, 'Stamens', 'tips'],
    throb: [0.18, 0.48], breath: [0.08, 0.28], tempo: [0.08, 0.2], ring: [0.3, 0.75], run: [0.25, 0.65], beat: [0, 0.12],
    shy: [0.55, 0.9], whole: [0, 0.1], shrink: [0.05, 0.2], duck: [0, 0.15], shut: [0.68, 0.8], snap: [0.35, 0.7], recover: [3, 8],
  },
  build: buildNightbloom,
})

defineFamily({
  id: 'prismbloom', name: 'Prismblooms', habitat: 'bloom',
  echo: 'quartz druse and cut-glass flowers',
  about: 'Faceted obsidian stems crowned with multi-tiered rosettes of beveled crystal petals that split light into vivid spectral colours around a blazing jewel-cut heart.',
  height: [0.45, 2.2], tip: { prismbloom: 1 }, skins: { plain: 5, marbled: 1 }, roots: { web: 2, sprawl: 1, none: 2 },
  palettes: ['Glacier vein', 'Pearl moth', 'Ultraviolet', 'Void bloom', 'Cobalt fire', 'Sea glass', 'Night orchid', 'Deep lagoon', 'Hot spring', 'Ink and milk', 'Salt rose', 'Ember reef'],
  nouns: ['prism', 'crystal', 'shard', 'gem', 'facet'],
  genes: {
    girth: [0.011, 0.022], arms: [3, 5], spread: [0.3, 0.9], tipSize: [0.85, 1.25],
    petals: [6, 9, 7, 'Crystal petals', 'tips'], dispersion: [0.68, 1.0, 0.86, 'Light split', 'tips'],
    beat: [0, 0.05], breath: [0, 0.05], restless: [0, 0.08], spark: [0.65, 1], ring: [0.45, 0.95], sharp: [0.6, 1], signal: [0.2, 0.55],
  },
  build: buildPrismbloom,
})
