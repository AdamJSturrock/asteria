// Families of team gaps-flora: 17 alien families covering every uncovered Earth flora subtype
// listed under "gaps-flora" in docs/EARTH-COVERAGE.md, each with its own anatomy and multi-plan seeds.
import { defineFamily } from './registry.js'
import { buildArilwood, buildBriarrose, buildWaxbloom } from '../parts/gaps-flora-wood.js'
import { buildColumnbloom, buildSpiralrose, buildTrumpetcrown, buildVelvetface } from '../parts/gaps-flora-bloom.js'
import { buildForkwhisk, buildSporespike, buildStarpeat, buildVeilfern, buildWooltuft } from '../parts/gaps-flora-fern.js'
import { buildCaudextree, buildGreaseleaf, buildPadcactus, buildSplitvine, buildTrapspiral } from '../parts/gaps-flora-succ.js'

// 1. ARILWOODS -> yews-junipers
defineFamily({
  id: 'arilwood', name: 'Arilwoods', habitat: 'canopy', earth: ['yews-junipers'],
  echo: 'yews, junipers and weeping rimu',
  about: 'Ancient fluted conifers hung with feathery needle sprays and open translucent glass berry-cups that cradle dark, meridian-lit seeds instead of woody cones.',
  height: [3, 9], skins: { plain: 3, mottled: 2, banded: 2, marbled: 1 }, roots: { sprawl: 3, web: 1, none: 1 },
  palettes: ['Verdigris', 'Blood moon', 'Jade smoke', 'Ember reef', 'Glacier vein', 'Kelp forge'],
  nouns: ['yew', 'aril', 'juniper', 'chalice', 'bough', 'groveshade'],
  genes: {
    girth: [0.045, 0.085], arms: [5, 11], spread: [0.35, 0.85],
    sprays: [0.7, 1.35, 1, 'Needle sprays', 'cover'],
    arils: [0.35, 0.9, 0.65, 'Berry cups', 'tips'],
    breath: [0.05, 0.3], beat: [0.05, 0.25], run: [0.25, 0.7], spark: [0.2, 0.65], veins: [0.35, 0.85],
  },
  build: buildArilwood,
})

// 2. BRIARROSES -> rose-bushes
defineFamily({
  id: 'briarrose', name: 'Briarroses', habitat: 'thicket', earth: ['rose-bushes'],
  echo: 'wild rose bushes, sweetbriars and ramblers',
  about: 'Prickly arching bramble canes armed with hooked glass-tipped thorns that bristle when disturbed, flowering in cupped layered blooms alongside translucent glowing rosehips.',
  height: [1.2, 3.6], skins: { plain: 3, mottled: 2, spotted: 1 }, roots: { sprawl: 3, web: 1, none: 2 },
  palettes: ['Salt rose', 'Blood moon', 'Ember reef', 'Coral noon', 'Bruised plum', 'Verdigris'],
  nouns: ['briar', 'ramble', 'hip', 'thorn', 'bramble', 'eglantine'],
  genes: {
    girth: [0.01, 0.018], arms: [5, 10], spread: [0.35, 0.85], droop: [-0.2, 0.65], tipSize: [0.82, 1.25],
    prickles: [0.65, 1.35, 1, 'Hooked prickles', 'cover'],
    hips: [0.22, 0.65, 0.42, 'Glowing rosehips', 'tips'],
    bristle: [0.55, 1], shy: [0.35, 1.1], snap: [0.55, 0.95], flash: [0.3, 0.85], run: [0.3, 0.75], ring: [0.25, 0.7],
  },
  build: buildBriarrose,
})

// 3. WAXBLOOMS -> camellias-gardenias
defineFamily({
  id: 'waxbloom', name: 'Waxblooms', habitat: 'thicket', earth: ['camellias-gardenias'],
  echo: 'camellias, gardenias and glossy woodland shrubs',
  about: 'Mirror-leaved evergreen shrubs carrying formal, symmetrically layered porcelain-wax flowers whose inner scrolls shelter a faceted glowing pearl.',
  height: [1.2, 4.0], skins: { plain: 4, marbled: 2, mottled: 1 }, roots: { sprawl: 2, web: 1, none: 1 },
  palettes: ['Pearl moth', 'Salt rose', 'Jade smoke', 'Coral noon', 'Blood moon', 'Sea glass'],
  nouns: ['camellia', 'wax', 'porcelain', 'scroll', 'lacquer', 'chalice'],
  genes: {
    girth: [0.022, 0.044], spread: [0.35, 0.82], droop: [-0.15, 0.35], wander: [0.15, 0.55], lean: [0, 0.35], tipSize: [0.82, 1.25],
    layers: [3, 5, 4, 'Petal tiers', 'tips'],
    breath: [0.1, 0.35], beat: [0.08, 0.3], ring: [0.35, 0.85], veins: [0.2, 0.6],
  },
  build: buildWaxbloom,
})

// 4. SPIRALROSES -> roses
defineFamily({
  id: 'spiralrose', name: 'Spiralroses', habitat: 'bloom', earth: ['roses'],
  echo: 'garden roses, peonies and ranunculus',
  about: 'Lush multi-layered blooms wound in golden-angle spirals of reflexed velvet petals around a blazing heart of dew-tipped nectar filaments.',
  height: [0.55, 1.8], skins: { plain: 4, marbled: 2, mottled: 1 }, roots: { web: 2, none: 2 },
  palettes: ['Blood moon', 'Salt rose', 'Ember reef', 'Bruised plum', 'Pearl moth', 'Coral noon', 'Mango shade'],
  nouns: ['rose', 'peony', 'whorl', 'scroll', 'velvet', 'crown'],
  genes: {
    girth: [0.011, 0.021], spread: [0.25, 0.78], tipSize: [0.85, 1.25],
    petals: [28, 58, 44, 'Spiral petals', 'tips'],
    breath: [0.15, 0.45], beat: [0.12, 0.4], ring: [0.45, 0.9], run: [0.3, 0.75], shut: [0.35, 0.78], shy: [0.2, 0.9],
  },
  build: buildSpiralrose,
})

// 5. VELVETFACES -> violets-pansies
defineFamily({
  id: 'velvetface', name: 'Velvetfaces', habitat: 'bloom', earth: ['violets-pansies'],
  echo: 'pansies, sweet violets and violas',
  about: 'Flat bilateral five-petal velvet faces with dark blotched masks, blazing whiskered nectar guides and long clear glass spurs glowing behind the throat.',
  height: [0.35, 1.1], skins: { plain: 3, spotted: 2, marbled: 2 }, roots: { web: 2, none: 2 },
  palettes: ['Night orchid', 'Ultraviolet', 'Bruised plum', 'Cobalt fire', 'Void bloom', 'Sulphur vent', 'Pearl moth'],
  nouns: ['pansy', 'violet', 'mask', 'whisker', 'spur', 'visage'],
  genes: {
    girth: [0.01, 0.019], arms: [3, 8], spread: [0.3, 0.85], tipSize: [0.82, 1.25],
    wave: [0.2, 0.65], breath: [0.15, 0.45], spark: [0.3, 0.8], veins: [0.45, 0.9], shy: [0.3, 1], duck: [0.4, 1],
  },
  build: buildVelvetface,
})

// 6. COLUMNBLOOMS -> hibiscus-mallows
defineFamily({
  id: 'columnbloom', name: 'Columnblooms', habitat: 'bloom', earth: ['hibiscus-mallows'],
  echo: 'hibiscus, hollyhocks and rose mallows',
  about: 'Wide pleated crepe-silk five-petal funnels ringed by a dark glowing eye and pierced by a long translucent staminal column bristling with pollen pearls.',
  height: [0.9, 2.8], skins: { plain: 3, banded: 2, marbled: 2 }, roots: { sprawl: 2, web: 1, none: 2 },
  palettes: ['Ember reef', 'Mango shade', 'Coral noon', 'Ultraviolet', 'Blood moon', 'Hot spring', 'Salt rose'],
  nouns: ['hibiscus', 'mallow', 'column', 'funnel', 'spire', 'silkbella'],
  genes: {
    girth: [0.015, 0.028], arms: [3, 6], spread: [0.35, 0.82], tipSize: [0.85, 1.25],
    wave: [0.25, 0.75], breath: [0.12, 0.4], run: [0.4, 0.85], ring: [0.3, 0.75], dots: [0.25, 0.75], shy: [0.2, 0.8],
  },
  build: buildColumnbloom,
})

// 7. TRUMPETCROWNS -> daffodils-snowdrops
defineFamily({
  id: 'trumpetcrown', name: 'Trumpetcrowns', habitat: 'meadow', earth: ['daffodils-snowdrops'],
  echo: 'daffodils, narcissus, snowdrops and amaryllis',
  about: 'Spring bulb flowers rising from ribbed glowing papery bulbs into flat strap leaves and bent scapes crowned with fluted trumpet coronas or nodding snowdrop lanterns.',
  height: [0.45, 1.35], skins: { plain: 4, banded: 2, mottled: 1 }, roots: { web: 2, none: 2 },
  palettes: ['Sulphur vent', 'Pearl moth', 'Glacier vein', 'Sea glass', 'Mango shade', 'Ink and milk', 'Dust lily'],
  nouns: ['trumpet', 'corona', 'daffodil', 'snowdrop', 'bulb', 'bell'],
  genes: {
    girth: [0.011, 0.02], spread: [0.25, 0.75], tipSize: [0.85, 1.25],
    trumpet: [0.4, 1.0, 0.72, 'Corona length', 'tips'],
    breath: [0.15, 0.45], beat: [0.1, 0.35], ring: [0.45, 0.92], run: [0.25, 0.7], shy: [0.25, 0.9], duck: [0.45, 1],
  },
  build: buildTrumpetcrown,
})

// 8. WOOLTUFTS -> cotton-grasses
defineFamily({
  id: 'wooltuft', name: 'Wooltufts', habitat: 'mire', earth: ['cotton-grasses'],
  echo: 'cottongrasses and bog sedges',
  about: 'Tufted peatland sedges lifting slender nodding stalks crowned with billowing backlit clouds of optical-fibre wool-silk that bob and stream in the bog wind.',
  height: [0.45, 1.4], skins: { plain: 4, banded: 2 }, roots: { web: 2, none: 2 },
  palettes: ['Pearl moth', 'Glacier vein', 'Sea glass', 'Jade smoke', 'Ink and milk', 'Verdigris', 'Deep lagoon'],
  nouns: ['tuft', 'cotton', 'sedge', 'plume', 'bob', 'fleece'],
  genes: {
    girth: [0.01, 0.018], arms: [6, 14], spread: [0.3, 0.85], tipSize: [0.82, 1.25],
    blades: [22, 48, 36, 'Sedge blades', 'cover'],
    restless: [0.35, 1.1], wave: [0.3, 0.8], spark: [0.25, 0.75], run: [0.25, 0.65], shy: [0.15, 0.7],
  },
  build: buildWooltuft,
})

// 9. VEILFERNS -> filmy-climbing-ferns
defineFamily({
  id: 'veilfern', name: 'Veilferns', habitat: 'mire', earth: ['filmy-climbing-ferns'],
  echo: 'filmy waterfall ferns and twining climbing ferns',
  about: 'Paper-thin translucent glass-membrane fern fronds veined in glowing forks, cascading off mossy ledges or spiralling up weathered snags with coiled fiddleheads.',
  height: [0.8, 3.2], skins: { plain: 3, mottled: 2, marbled: 2 }, roots: { web: 2, none: 2 },
  palettes: ['Sea glass', 'Jade smoke', 'Verdigris', 'Deep lagoon', 'Glacier vein', 'Night orchid'],
  nouns: ['veil', 'filmy', 'lace', 'frond', 'fiddle', 'curtain'],
  genes: {
    arms: [6, 12], spread: [0.35, 0.85],
    breath: [0.15, 0.45], wave: [0.35, 0.85], run: [0.3, 0.8], veins: [0.55, 0.95], shy: [0.25, 0.9], coil: [0.3, 0.78],
  },
  build: buildVeilfern,
})

// 10. FORKWHISKS -> whisk-adders-tongue-ferns
defineFamily({
  id: 'forkwhisk', name: 'Forkwhisks', habitat: 'mire', earth: ['whisk-adders-tongue-ferns'],
  echo: 'whisk ferns, adder-tongues and moonworts',
  about: 'Primitive leafless three-winged broomstick ferns branching in crisp glowing forks studded with three-lobed spore lanterns, or clasping single-leaf adder-tongue spikes.',
  height: [0.4, 1.4], skins: { plain: 3, banded: 2, spotted: 1 }, roots: { web: 2, none: 2 },
  palettes: ['Kelp forge', 'Toxic lime', 'Verdigris', 'Sulphur vent', 'Jade smoke', 'Royal rot'],
  nouns: ['whisk', 'fork', 'adder', 'moonwort', 'spike', 'broom'],
  genes: {
    girth: [0.01, 0.018], arms: [3, 6], spread: [0.3, 0.82],
    beat: [0.15, 0.45], run: [0.35, 0.85], dots: [0.3, 0.8], spark: [0.3, 0.75], veins: [0.4, 0.85],
  },
  build: buildForkwhisk,
})

// 11. STARPEATS -> peat-sphagnum-mosses
defineFamily({
  id: 'starpeat', name: 'Starpeats', habitat: 'mire', earth: ['peat-sphagnum-mosses'],
  echo: 'sphagnum and peat bog mosses',
  about: 'Spongy water-swollen bog cushions carpeted in crisp five- and six-rayed starry moss heads holding crystalline water-lens beads beneath stalked dark-and-gold spore capsules.',
  height: [0.32, 0.95], skins: { plain: 3, mottled: 3, spotted: 2 }, roots: { none: 1 },
  palettes: ['Verdigris', 'Blood moon', 'Jade smoke', 'Sea glass', 'Kelp forge', 'Ember reef'],
  nouns: ['peat', 'star', 'cushion', 'bog', 'lens', 'hummock'],
  genes: {
    spread: [0.35, 0.88],
    stars: [68, 108, 86, 'Star heads', 'cover'],
    breath: [0.25, 0.65], beat: [0.15, 0.45], spark: [0.35, 0.85], ring: [0.25, 0.7], throb: [0.25, 0.7],
  },
  build: buildStarpeat,
})

// 12. SPORESPIKES -> land-hornworts
defineFamily({
  id: 'sporespike', name: 'Sporespikes', habitat: 'mire', earth: ['land-hornworts'],
  echo: 'land hornworts and Anthoceros',
  about: 'Ruffled ground-hugging velvet rosettes dotted with glowing symbiotic pockets and bristling with slender upright spore horns that split into twin curling valves round a lit needle.',
  height: [0.35, 1.15], skins: { plain: 3, spotted: 3, mottled: 2 }, roots: { none: 1 },
  palettes: ['Toxic lime', 'Kelp forge', 'Verdigris', 'Deep lagoon', 'Royal rot', 'Jade smoke'],
  nouns: ['horn', 'thallus', 'valve', 'needle', 'spire', 'wort'],
  genes: {
    girth: [0.011, 0.02], spread: [0.35, 0.85],
    horns: [14, 34, 24, 'Spore horns', 'tips'],
    beat: [0.15, 0.45], run: [0.45, 0.9], spark: [0.35, 0.85], veins: [0.3, 0.75], shy: [0.3, 0.95], duck: [0.35, 0.9],
  },
  build: buildSporespike,
})

// 13. PADCACTI -> prickly-pears
defineFamily({
  id: 'padcactus', name: 'Padcacti', habitat: 'dryland', earth: ['prickly-pears'],
  echo: 'prickly pears and bunny-ears paddle cacti',
  about: 'Articulated flat paddle-segments chained rim to rim, woven with glowing internal lattice ribs, bristling diamond-grid spine stars, cratered pear fruits and silky desert blooms.',
  height: [0.8, 3.2], skins: { plain: 3, mottled: 2, spotted: 2 }, roots: { sprawl: 2, none: 2 },
  palettes: ['Verdigris', 'Mango shade', 'Ember reef', 'Copper dusk', 'Kelp forge', 'Sulphur vent', 'Blood moon'],
  nouns: ['pad', 'paddle', 'pear', 'tuna', 'prickle', 'ear'],
  genes: {
    girth: [0.068, 0.11], spread: [0.3, 0.85], tipSize: [0.82, 1.25],
    spines: [0.65, 1.4, 1, 'Areole spines', 'cover'],
    bristle: [0.65, 1], shy: [0.4, 1.2], snap: [0.55, 0.95], flash: [0.35, 0.9], veins: [0.35, 0.8], spark: [0.25, 0.7],
    breath: [0, 0.08], throb: [0, 0.06],
  },
  build: buildPadcactus,
})

// 14. CAUDEXTREES -> jade-caudex-succulents
defineFamily({
  id: 'caudextree', name: 'Caudextrees', habitat: 'dryland', earth: ['jade-caudex-succulents'],
  echo: 'jade plants, desert roses and elephant-foot caudices',
  about: 'Sculptural water-swollen trunks and cracked glowing tortoise-shell domes branching into cross-paired lacquered coin leaves or stubby arms crowned with pinwheel trumpet flowers.',
  height: [0.7, 2.8], skins: { plain: 3, mottled: 2, marbled: 2, banded: 1 }, roots: { sprawl: 3, web: 1, none: 1 },
  palettes: ['Copper dusk', 'Jade smoke', 'Verdigris', 'Salt rose', 'Ember reef', 'Dust lily', 'Blood moon'],
  nouns: ['caudex', 'jade', 'bottle', 'tortoise', 'coin', 'bonsai'],
  genes: {
    girth: [0.065, 0.105], arms: [3, 6], spread: [0.35, 0.85], tipSize: [0.82, 1.25],
    breath: [0.15, 0.45], beat: [0.1, 0.35], veins: [0.4, 0.85], ring: [0.25, 0.7],
  },
  build: buildCaudextree,
})

// 15. GREASELEAVES -> butterworts
defineFamily({
  id: 'greaseleaf', name: 'Greaseleaves', habitat: 'mire', earth: ['butterworts'],
  echo: 'butterworts and Pinguicula',
  about: 'Glistening flat rosettes of wet, up-curled flypaper tongue leaves beaded in luminous mucilage pearls, raising hair-thin scapes tipped with spurred five-lobed violet blossoms.',
  height: [0.35, 1.0], skins: { plain: 3, mottled: 2, marbled: 1 }, roots: { none: 1 },
  palettes: ['Night orchid', 'Toxic lime', 'Bruised plum', 'Sea glass', 'Ultraviolet', 'Jade smoke'],
  nouns: ['butterwort', 'grease', 'dew', 'spur', 'tongue', 'slick'],
  genes: {
    girth: [0.01, 0.018], arms: [3, 7], spread: [0.3, 0.85], tipSize: [0.82, 1.28],
    breath: [0.2, 0.55], throb: [0.25, 0.7], spark: [0.4, 0.9], veins: [0.35, 0.8], shy: [0.35, 1.1], coil: [0.35, 0.78], shut: [0.28, 0.72],
  },
  build: buildGreaseleaf,
})

// 16. TRAPSPIRALS -> corkscrew-plants (rootless hovering!)
defineFamily({
  id: 'trapspiral', name: 'Trapspirals', habitat: 'adrift', earth: ['corkscrew-plants'],
  echo: 'corkscrew plants and Genlisea',
  about: 'Rootless hovering bog rosettes holding spurred blossoms above while trailing swollen translucent digestion bells that split into twin counter-twisting helical lobster-pot ribbons.',
  height: [0.65, 2.0], skins: { plain: 3, marbled: 2, banded: 1 }, roots: { none: 1 },
  palettes: ['Sea glass', 'Deep lagoon', 'Void bloom', 'Night orchid', 'Hot spring', 'Glacier vein', 'Toxic lime'],
  nouns: ['spiral', 'corkscrew', 'helix', 'utricle', 'trap', 'chime'],
  genes: {
    arms: [5, 8], spread: [0.3, 0.82], tipSize: [0.82, 1.25],
    hover: [0.24, 0.52], roam: [0.03, 0.14], roll: [0, 0], spin: [0, 0.04],
    breath: [0.25, 0.6], beat: [0.2, 0.55], run: [0.45, 0.95], dots: [0.35, 0.85], signal: [-0.95, -0.35],
    shy: [0.4, 1.2], coil: [0.45, 0.78], shrink: [0.35, 0.8],
  },
  build: buildTrapspiral,
})

// 17. SPLITVINES -> fenestrated-climbers
defineFamily({
  id: 'splitvine', name: 'Splitvines', habitat: 'canopy', earth: ['fenestrated-climbers'],
  echo: 'Monstera and split-leaf Swiss-cheese climbers',
  about: 'Jointed tropical vines gripping deadwood totems, arches and mossy pillars with ground-reaching corded aerial roots, unfurling colossal glossy leaves punched with lit open windows and finger splits.',
  height: [1.4, 4.6], skins: { plain: 3, mottled: 2, marbled: 2 }, roots: { none: 1 },
  palettes: ['Verdigris', 'Jade smoke', 'Deep lagoon', 'Sea glass', 'Toxic lime', 'Copper dusk'],
  nouns: ['split', 'window', 'vine', 'laceleaf', 'spathe', 'climber'],
  genes: {
    girth: [0.017, 0.03], arms: [7, 11], spread: [0.35, 0.85], tipSize: [0.85, 1.25],
    breath: [0.15, 0.45], wave: [0.25, 0.7], veins: [0.45, 0.9], run: [0.3, 0.75], ring: [0.3, 0.8],
  },
  build: buildSplitvine,
})
