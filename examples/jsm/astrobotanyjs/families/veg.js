// Families of team veg: alien twins of Earth vegetables, from glowing underground tubers to fractal heads and smouldering fruit.
import { defineFamily } from './registry.js'
import { vegcassava, vegginger, vegpotato, vegturnip, vegyam } from '../parts/veg-tubers.js'
import { vegbeetroot, vegcarrot, veggarlic, vegonion, vegradish } from '../parts/veg-roots.js'
import { vegartichoke, vegbroccoli, vegcabbage, vegcauliflower, veglettuce } from '../parts/veg-brassica.js'
import { vegasparagus, vegcelery, vegcorn, vegleek } from '../parts/veg-stalks.js'
import { vegaubergine, vegchilli, vegpeapod, vegpumpkin, vegtomato } from '../parts/veg-fruits.js'

const SKINS = { plain: 4, mottled: 2, spotted: 1, banded: 1 }
const EARTHY = ['Copper dusk', 'Sulphur vent', 'Mango shade', 'Kelp forge', 'Ember reef', 'Royal rot', 'Verdigris', 'Hot spring', 'Night orchid', 'Salt rose']
const CRYSTAL = ['Mango shade', 'Ember reef', 'Sulphur vent', 'Copper dusk', 'Hot spring', 'Coral noon', 'Cobalt fire', 'Glacier vein', 'Ultraviolet', 'Blood moon', 'Deep lagoon']
const CRIMSON = ['Blood moon', 'Bruised plum', 'Ember reef', 'Night orchid', 'Ultraviolet', 'Royal rot', 'Mango shade', 'Copper dusk', 'Void bloom']
const TURNIP = ['Bruised plum', 'Night orchid', 'Royal rot', 'Salt rose', 'Ultraviolet', 'Deep lagoon', 'Sea glass', 'Verdigris', 'Cobalt fire', 'Jade smoke']
const GLASSY = ['Pearl moth', 'Sea glass', 'Salt rose', 'Glacier vein', 'Jade smoke', 'Coral noon', 'Hot spring', 'Night orchid', 'Copper dusk', 'Deep lagoon', 'Bruised plum']
const GREENY = ['Verdigris', 'Toxic lime', 'Kelp forge', 'Jade smoke', 'Sea glass', 'Deep lagoon', 'Hot spring', 'Royal rot', 'Night orchid', 'Copper dusk', 'Sulphur vent', 'Coral noon']
const FIERY = ['Blood moon', 'Ember reef', 'Mango shade', 'Sulphur vent', 'Copper dusk', 'Hot spring', 'Cobalt fire']
const VELVET = ['Bruised plum', 'Night orchid', 'Void bloom', 'Ultraviolet', 'Royal rot', 'Blood moon', 'Deep lagoon', 'Cobalt fire', 'Ember reef', 'Verdigris']

// ---- Roots & Tubers (edible body swells below y < 0; some seeds show 1-2 pulled up on the soil) ----

defineFamily({
  id: 'vegpotato', name: 'Lanternspuds', habitat: 'meadow', echo: 'potato',
  about: 'Leafy compound haulms topped with star nightshade blooms, hiding a subterranean web of plump glowing tubers whose dimpled eyes cradle bioluminescent sprouts. On some seeds one or two lie freshly turned on the soil beside glowing hollows.',
  height: [0.45, 1.1], skins: SKINS, palettes: EARTHY, nouns: ['spud', 'tuber', 'lantern', 'earthstar', 'haulm'],
  genes: {
    arms: [4, 9], girth: [0.015, 0.028], spread: [0.35, 0.95], tipSize: [0.8, 1.25], deep: [0.65, 1.15],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0, 0.25], tempo: [0.1, 0.28],
    run: [0.45, 0.9], spark: [0.25, 0.7], signal: [-0.45, -0.15], train: [1.5, 3.2], sharp: [0.3, 0.75], veins: [0.35, 0.85],
    shy: [0.3, 1.1], restless: [0, 0.25], wave: [0, 0], ring: [0, 0.2], dots: [0, 0.3],
  },
  build: vegpotato,
})

defineFamily({
  id: 'vegcarrot', name: 'Shardcarrots', habitat: 'meadow', echo: 'carrot',
  about: 'Faceted crystal taproots plunging deep into the earth round blazing prism cores, crowned with feathery lace fronds tipped in tiny crystal beads and tall starburst umbels. On some seeds a crystal carrot lies pulled on the ground.',
  height: [0.4, 0.95], skins: { plain: 5, banded: 1, mottled: 1 }, palettes: CRYSTAL, nouns: ['shard', 'prism', 'carrot', 'wedge', 'crystal'],
  genes: {
    spread: [0.3, 0.95], tipSize: [0.82, 1.28], deep: [0.65, 1.2],
    breath: [0.1, 0.35], beat: [0, 0], throb: [0, 0.2], tempo: [0.1, 0.28],
    run: [0.55, 1], spark: [0.35, 0.85], signal: [-0.5, -0.18], train: [1.5, 3.5], sharp: [0.45, 0.9], veins: [0.25, 0.65],
    shy: [0.4, 1.2], restless: [0.1, 0.35], wave: [0, 0.25], ring: [0, 0], dots: [0, 0.3],
  },
  build: vegcarrot,
})

defineFamily({
  id: 'vegbeetroot', name: 'Veinbeets', habitat: 'meadow', echo: 'beetroot',
  about: 'Deep crimson bulbs networked with raised veins of light that pulse down from broad heart-shaped leaves into the soil and out through the taproot. On some seeds a swollen beet lies pulled beside its glowing socket.',
  height: [0.38, 0.9], skins: SKINS, palettes: CRIMSON, nouns: ['beet', 'vein', 'heart', 'pulse', 'bulb'],
  genes: {
    spread: [0.3, 0.95], tipSize: [0.82, 1.28], deep: [0.6, 1.15],
    breath: [0.2, 0.55], beat: [0, 0], throb: [0.15, 0.5], tempo: [0.12, 0.32],
    run: [0.65, 1], signal: [-0.55, -0.2], train: [1.8, 4], sharp: [0.4, 0.85], veins: [0.65, 1],
    shy: [0.35, 1.1], restless: [0, 0.25], spark: [0, 0.3], ring: [0, 0.3], dots: [0, 0.3], wave: [0, 0.2],
  },
  build: vegbeetroot,
})

defineFamily({
  id: 'vegradish', name: 'Sparkradishes', habitat: 'meadow', echo: 'radish',
  about: 'Plump globe and icicle bulbs grading sharply from saturated shoulders to incandescent white-hot tips beneath serrated lyre-lobed rosettes. On some seeds one or two glow freshly pulled on top of the soil.',
  height: [0.28, 0.7], skins: SKINS, palettes: CRIMSON, nouns: ['radish', 'spark', 'coal', 'bulb', 'ember'],
  genes: {
    spread: [0.3, 0.95], tipSize: [0.82, 1.28], deep: [0.55, 1.1],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0.1, 0.35], tempo: [0.15, 0.38],
    run: [0.45, 0.9], spark: [0.4, 0.95], signal: [-0.45, -0.15], train: [1.5, 3.2], sharp: [0.4, 0.85], veins: [0.2, 0.55],
    shy: [0.5, 1.4], restless: [0.05, 0.3], ring: [0, 0.3], dots: [0, 0.4], wave: [0, 0.2],
  },
  build: vegradish,
})

defineFamily({
  id: 'vegonion', name: 'Glassonions', habitat: 'meadow', echo: 'onion',
  about: 'Nested concentric shells of papery glass glowing round a luminous heart, bearded with lit root threads under hollow tubular shoots and firework-globe allium blossoms. On some seeds a translucent bulb rests on the soil.',
  height: [0.45, 1.25], skins: { plain: 5, banded: 2 }, palettes: GLASSY, nouns: ['onion', 'layer', 'glass', 'globe', 'bulb'],
  genes: {
    spread: [0.3, 0.95], tipSize: [0.85, 1.28], deep: [0.55, 1.05],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0, 0.25], tempo: [0.1, 0.28],
    run: [0.55, 1], ring: [0.25, 0.7], spark: [0.2, 0.6], signal: [0.2, 0.55], train: [1.8, 4], sharp: [0.35, 0.8], veins: [0.3, 0.75],
    shy: [0.25, 0.9], restless: [0.1, 0.35], dots: [0, 0.35], wave: [0, 0.25],
  },
  build: vegonion,
})

defineFamily({
  id: 'veggarlic', name: 'Clovelamps', habitat: 'meadow', echo: 'garlic',
  about: 'Rings of distinct crescent lantern-cloves tucked beneath a sheer glass tunic, sending up flat keeled leaves and full-circle coiled scapes that burst into glowing pearl bulbils. On some seeds an open bulb rests on the earth.',
  height: [0.45, 1.15], skins: { plain: 5, mottled: 1 }, palettes: GLASSY, nouns: ['clove', 'garlic', 'coil', 'scape', 'lantern'],
  genes: {
    arms: [6, 11], spread: [0.3, 0.95], tipSize: [0.85, 1.25], deep: [0.55, 1.05],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0, 0.25], tempo: [0.12, 0.3],
    ring: [0.45, 0.95], run: [0.45, 0.9], spark: [0.25, 0.7], signal: [0.2, 0.55], train: [1.5, 3.5], sharp: [0.4, 0.85], veins: [0.25, 0.65],
    shy: [0.3, 1.0], restless: [0.1, 0.35], dots: [0, 0.35], wave: [0, 0.25],
  },
  build: veggarlic,
})

defineFamily({
  id: 'vegginger', name: 'Flameknuckles', habitat: 'mire', echo: 'ginger',
  about: 'Branching subterranean ginger hands glowing molten in every growth-ring crease, sending up graceful two-ranked reed canes beside sculptural shingled torch blooms whose crevices blaze with light.',
  height: [0.6, 1.5], skins: SKINS, palettes: EARTHY, nouns: ['ginger', 'knuckle', 'torch', 'hand', 'rhizome'],
  genes: {
    girth: [0.028, 0.055], spread: [0.35, 0.95], tipSize: [0.85, 1.25], deep: [0.5, 1.0],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0.15, 0.45], tempo: [0.12, 0.3],
    run: [0.55, 1], spark: [0.2, 0.65], signal: [0.2, 0.5], train: [1.8, 3.8], sharp: [0.35, 0.8], veins: [0.35, 0.8],
    shy: [0.2, 0.85], restless: [0.1, 0.35], ring: [0, 0.3], dots: [0, 0.3], wave: [0, 0.2],
  },
  build: vegginger,
})

defineFamily({
  id: 'vegyam', name: 'Coilyams', habitat: 'thicket', echo: 'yam',
  about: 'Massive fissured club-tubers glowing through deep seams far below the soil, feeding self-supporting braided towers of twining heart-leaf vines hung with luminous aerial bulbils.',
  height: [0.7, 1.8], skins: SKINS, palettes: VELVET, nouns: ['yam', 'coil', 'braid', 'bulbil', 'vine'],
  genes: {
    girth: [0.01, 0.017], spread: [0.3, 0.95], tipSize: [0.82, 1.25], deep: [0.7, 1.25],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0.1, 0.35], tempo: [0.1, 0.28],
    run: [0.55, 1], spark: [0.25, 0.7], signal: [0.2, 0.55], train: [1.6, 3.5], sharp: [0.35, 0.8], veins: [0.45, 0.9],
    shy: [0.25, 0.9], restless: [0.2, 0.6], coil: [0.25, 0.6], ring: [0, 0.2], dots: [0, 0.35], wave: [0, 0.2],
  },
  build: vegyam,
})

defineFamily({
  id: 'vegcassava', name: 'Spokeroots', habitat: 'thicket', echo: 'cassava',
  about: 'Knobby leaf-scarred woody canes forking into umbrella crowns of seven-fingered palmate star-leaves, balanced over a subterranean compass-wheel of fat spindle roots split by luminous sap seams.',
  height: [1.0, 2.4], skins: SKINS, palettes: EARTHY, nouns: ['spoke', 'cassava', 'manioc', 'wheel', 'starleaf'],
  genes: {
    arms: [5, 9], girth: [0.016, 0.034], spread: [0.35, 0.95], tipSize: [0.85, 1.25], deep: [0.6, 1.15],
    breath: [0.1, 0.35], beat: [0, 0], throb: [0, 0.25], tempo: [0.1, 0.26],
    run: [0.55, 1], signal: [0.18, 0.5], train: [1.5, 3.5], sharp: [0.35, 0.8], veins: [0.45, 0.9],
    shy: [0.2, 0.8], restless: [0.1, 0.35], spark: [0.1, 0.4], ring: [0, 0.25], dots: [0, 0.3], wave: [0, 0.2],
  },
  build: vegcassava,
})

defineFamily({
  id: 'vegturnip', name: 'Moonturnips', habitat: 'meadow', echo: 'turnip',
  about: 'Two-tone bulbs with iridescent upper domes, a blazing glowing halo right at the soil line, and milky-luminous lower spheres tapering into crisp taproots beneath ruffled rosettes.',
  height: [0.35, 0.85], skins: SKINS, palettes: TURNIP, nouns: ['turnip', 'moon', 'halo', 'crown', 'bulb'],
  genes: {
    spread: [0.3, 0.95], tipSize: [0.85, 1.28], deep: [0.6, 1.15],
    breath: [0.2, 0.55], beat: [0, 0], throb: [0.1, 0.35], tempo: [0.1, 0.28],
    ring: [0.5, 1], run: [0.4, 0.85], signal: [0.15, 0.45], train: [1.4, 3], sharp: [0.35, 0.8], veins: [0.3, 0.75],
    shy: [0.4, 1.2], restless: [0.05, 0.25], spark: [0, 0.35], dots: [0, 0.3], wave: [0, 0.25],
  },
  build: vegturnip,
})

// ---- Brassicas, Leafy Heads & Shoots ----

defineFamily({
  id: 'vegcabbage', name: 'Bloomcabbages', habitat: 'meadow', echo: 'cabbage',
  about: 'Layered rosettes of fleshy cupped leaves with bold glowing midribs that unfurl open like giant alien lotuses round a radiant heart. Brush near and the whole flower-head draws shut.',
  height: [0.35, 0.9], skins: SKINS, palettes: GREENY, nouns: ['cabbage', 'lotus', 'head', 'rosette', 'savoy'],
  genes: {
    arms: [8, 13], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    breath: [0.2, 0.55], beat: [0.1, 0.3], tempo: [0.1, 0.25], wave: [0.2, 0.6],
    ring: [0.35, 0.85], run: [0.3, 0.75], signal: [0.15, 0.45], train: [1.5, 3], sharp: [0.3, 0.7], veins: [0.5, 0.95],
    shy: [0.5, 1.2], shut: [0.5, 0.8], snap: [0.3, 0.65], recover: [2, 6], restless: [0, 0.2], spark: [0, 0.25], dots: [0, 0.2],
  },
  build: vegcabbage,
})

defineFamily({
  id: 'veglettuce', name: 'Frillhearts', habitat: 'meadow', echo: 'lettuce',
  about: 'Gossamer translucent lettuce rosettes whose hyperbolic frilled margins blaze with neon light round a crisp glowing core, rippling in concentric waves at the slightest breeze.',
  height: [0.3, 0.75], skins: { plain: 5, mottled: 2 }, palettes: GREENY, nouns: ['lettuce', 'frill', 'heart', 'ruffle', 'veil'],
  genes: {
    arms: [8, 14], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    breath: [0.15, 0.45], beat: [0.05, 0.25], tempo: [0.12, 0.3], wave: [0.45, 0.95], restless: [0.15, 0.45],
    ring: [0.45, 0.95], run: [0.3, 0.75], signal: [0.18, 0.5], train: [1.5, 3.5], sharp: [0.3, 0.75], veins: [0.35, 0.8],
    shy: [0.35, 1.0], shut: [0.35, 0.7], spark: [0, 0.3], dots: [0, 0.25],
  },
  build: veglettuce,
})

defineFamily({
  id: 'vegbroccoli', name: 'Spirebrocs', habitat: 'meadow', echo: 'broccoli',
  about: 'Stout leafy stalks branching into recursive fractal domes and Fibonacci Romanesco spires studded with winking glowing flower buds that occasionally pop open into tiny lit stars.',
  height: [0.45, 1.15], skins: SKINS, palettes: GREENY, nouns: ['broc', 'floret', 'spire', 'fractal', 'dome'],
  genes: {
    arms: [5, 9], girth: [0.05, 0.1], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    breath: [0.15, 0.45], beat: [0, 0.2], tempo: [0.12, 0.3],
    spark: [0.45, 0.95], run: [0.35, 0.85], ring: [0.2, 0.6], signal: [0.2, 0.55], train: [1.8, 4], sharp: [0.4, 0.85], veins: [0.25, 0.65],
    shy: [0.25, 0.85], restless: [0, 0.2], dots: [0.15, 0.5], wave: [0, 0.25],
  },
  build: vegbroccoli,
})

defineFamily({
  id: 'vegcauliflower', name: 'Opalcurds', habitat: 'meadow', echo: 'cauliflower',
  about: 'Luminous opalescent domes of recursive fractal curds and spiral pearl turrets glowing warmly from every deep crevice, cradled tightly in a cup of dark arching rib-veined wrapper leaves.',
  height: [0.35, 0.9], skins: { plain: 5, mottled: 2 }, palettes: GLASSY, nouns: ['curd', 'opal', 'fractal', 'dome', 'pearl'],
  genes: {
    spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    breath: [0.2, 0.55], beat: [0, 0.2], throb: [0.1, 0.35], tempo: [0.1, 0.25],
    spark: [0.35, 0.85], ring: [0.25, 0.7], run: [0.2, 0.65], signal: [0.15, 0.4], train: [1.5, 3], sharp: [0.3, 0.7], veins: [0.25, 0.65],
    shy: [0.35, 1.0], shut: [0.3, 0.65], restless: [0, 0.15], dots: [0, 0.25], wave: [0, 0.2],
  },
  build: vegcauliflower,
})

defineFamily({
  id: 'vegartichoke', name: 'Crownchokes', habitat: 'bloom', echo: 'artichoke',
  about: 'Fluted stalks rising out of jagged thistle rosettes into armored pinecone globes of glowing-edged bracts, their mature crowns bursting open into blazing fountains of swaying silk plumes.',
  height: [0.7, 1.8], skins: SKINS, palettes: ['Verdigris', 'Bruised plum', 'Night orchid', 'Royal rot', 'Jade smoke', 'Sea glass', 'Ultraviolet', 'Deep lagoon', 'Salt rose', 'Copper dusk'], nouns: ['choke', 'crown', 'bract', 'plume', 'thistle'],
  genes: {
    arms: [2, 4], girth: [0.024, 0.045], spread: [0.3, 0.95], tipSize: [0.85, 1.25],
    breath: [0.15, 0.45], beat: [0.15, 0.4], tempo: [0.12, 0.3], wave: [0.2, 0.6], restless: [0.15, 0.5],
    ring: [0.35, 0.85], run: [0.35, 0.8], spark: [0.2, 0.6], signal: [0.2, 0.5], train: [1.5, 3.5], sharp: [0.35, 0.8], veins: [0.3, 0.7],
    shy: [0.45, 1.2], shut: [0.45, 0.8], bristle: [0.25, 0.65], snap: [0.4, 0.75], recover: [2, 7], dots: [0, 0.35],
  },
  build: vegartichoke,
})

defineFamily({
  id: 'vegasparagus', name: 'Lancespears', habitat: 'meadow', echo: 'asparagus',
  about: 'Clusters of tapered spears armored in appressed triangular scales that glow underneath like lantern louvers, shooting up beside feathery ferned stalks hung with tiny lit berries.',
  height: [0.5, 1.5], skins: { plain: 4, banded: 2, mottled: 1 }, palettes: GREENY, nouns: ['spear', 'lance', 'shoot', 'spire', 'plume'],
  genes: {
    arms: [7, 14], girth: [0.015, 0.03], spread: [0.25, 0.95], tipSize: [0.85, 1.25],
    breath: [0.05, 0.25], beat: [0, 0], tempo: [0.15, 0.38],
    run: [0.65, 1], dots: [0.2, 0.65], signal: [0.3, 0.75], train: [2, 4.8], sharp: [0.5, 0.95], veins: [0.2, 0.55],
    shy: [0.3, 1.0], duck: [0.5, 0.8], restless: [0.1, 0.35], spark: [0.15, 0.5], ring: [0, 0.2], wave: [0, 0.2],
  },
  build: vegasparagus,
})

defineFamily({
  id: 'vegleek', name: 'Pipeleeks', habitat: 'meadow', echo: 'leek',
  about: 'Tall pearlescent cylindrical shanks pulsing with upward rings of light before splitting cleanly into flat two-ranked fans of V-folded keeled leaves and soaring starburst flower globes.',
  height: [0.55, 1.4], skins: { plain: 5, banded: 2 }, palettes: GREENY, nouns: ['leek', 'pipe', 'shank', 'fan', 'sheath'],
  genes: {
    girth: [0.024, 0.05], spread: [0.25, 0.95], tipSize: [0.85, 1.25],
    breath: [0.1, 0.35], beat: [0, 0], tempo: [0.12, 0.3],
    run: [0.6, 1], ring: [0.2, 0.6], signal: [0.22, 0.6], train: [1.8, 4.2], sharp: [0.45, 0.9], veins: [0.35, 0.8],
    shy: [0.2, 0.85], restless: [0.1, 0.35], spark: [0.1, 0.45], dots: [0, 0.3], wave: [0, 0.3],
  },
  build: vegleek,
})

defineFamily({
  id: 'vegcelery', name: 'Fluteribs', habitat: 'meadow', echo: 'celery',
  about: 'Tight waisted bunches of translucent crescent-fluted stalks whose glowing internal strings race with sap-light up into crowns of toothed diamond leaves.',
  height: [0.45, 1.1], skins: { plain: 5, banded: 1 }, palettes: GREENY, nouns: ['celery', 'rib', 'flute', 'bunch', 'stalk'],
  genes: {
    arms: [8, 14], spread: [0.25, 0.95], tipSize: [0.85, 1.2],
    breath: [0.1, 0.35], beat: [0, 0], tempo: [0.15, 0.35],
    run: [0.65, 1], veins: [0.6, 1], signal: [0.25, 0.65], train: [2, 4.5], sharp: [0.45, 0.9],
    shy: [0.25, 0.9], restless: [0.1, 0.35], spark: [0, 0.35], dots: [0.15, 0.5], ring: [0, 0.2], wave: [0, 0.25],
  },
  build: vegcelery,
})

// ---- Fruiting Vegetables, Pods, Ears & Gourds ----

defineFamily({
  id: 'vegchilli', name: 'Emberchillies', habitat: 'dryland', echo: 'chilli',
  about: 'Forked pepper bushes hung with curved, upright or scorpion-tailed pods that smoulder from dark charred shoulders to molten glowing tips. Brush past and every ember flares bright.',
  height: [0.55, 1.5], skins: SKINS, palettes: FIERY, nouns: ['chilli', 'ember', 'cinder', 'pepper', 'scorch'],
  genes: {
    girth: [0.016, 0.032], spread: [0.35, 0.95], tipSize: [0.85, 1.28],
    breath: [0.1, 0.35], beat: [0, 0.2], throb: [0.25, 0.65], tempo: [0.18, 0.45],
    run: [0.55, 1], spark: [0.35, 0.85], signal: [0.25, 0.65], train: [1.6, 3.8], sharp: [0.4, 0.85], veins: [0.35, 0.8],
    shy: [0.25, 0.95], flash: [0.7, 1], snap: [0.5, 0.85], restless: [0.05, 0.3], ring: [0, 0.2], dots: [0, 0.4], wave: [0, 0.15],
  },
  build: vegchilli,
})

defineFamily({
  id: 'vegtomato', name: 'Lanternvines', habitat: 'meadow', echo: 'tomato',
  about: 'Feathery compound-leaved tomato vines draped with trusses of glossy glass-skinned orbs and ribbed heirlooms topped by crisp five-pointed star calyxes, their internal seed-chambers glowing like hung lanterns.',
  height: [0.8, 2.2], skins: SKINS, palettes: FIERY, nouns: ['tomato', 'lantern', 'truss', 'orb', 'vine'],
  genes: {
    girth: [0.012, 0.025], spread: [0.3, 0.95], tipSize: [0.85, 1.28],
    breath: [0.15, 0.45], beat: [0, 0.2], throb: [0.1, 0.35], tempo: [0.12, 0.3],
    run: [0.45, 0.9], spark: [0.25, 0.7], signal: [0.2, 0.5], train: [1.5, 3.5], sharp: [0.3, 0.75], veins: [0.25, 0.65],
    shy: [0.2, 0.85], restless: [0.1, 0.35], ring: [0, 0.25], dots: [0, 0.35], wave: [0, 0.2],
  },
  build: vegtomato,
})

defineFamily({
  id: 'vegaubergine', name: 'Velvetgourds', habitat: 'thicket', echo: 'aubergine',
  about: 'Broad velvety-leaved nightshade bushes bowed under heavy mirror-lacquered teardrops and curving pendants gripped by clawed calyx helmets, nebula veins glowing quietly beneath the dark gloss.',
  height: [0.65, 1.6], skins: SKINS, palettes: VELVET, nouns: ['aubergine', 'eggplant', 'velvet', 'pendant', 'gourd'],
  genes: {
    arms: [3, 6], girth: [0.018, 0.038], spread: [0.35, 0.95], tipSize: [0.85, 1.28],
    breath: [0.15, 0.45], beat: [0, 0.2], throb: [0.15, 0.45], tempo: [0.1, 0.28],
    run: [0.45, 0.9], spark: [0.2, 0.6], signal: [0.18, 0.45], train: [1.4, 3.2], sharp: [0.35, 0.8], veins: [0.4, 0.85],
    shy: [0.2, 0.85], restless: [0.05, 0.25], ring: [0, 0.25], dots: [0, 0.3], wave: [0, 0.15],
  },
  build: vegaubergine,
})

defineFamily({
  id: 'vegpeapod', name: 'Pearlpods', habitat: 'meadow', echo: 'peapod',
  about: 'Braided climbing pea vines with paired oval leaflets, restless curling tendrils and butterfly blooms, hung with translucent glass and split-open crescent pods cradling neat rows of glowing pearl-peas.',
  height: [0.65, 1.8], skins: { plain: 5, mottled: 2 }, palettes: GREENY, nouns: ['pod', 'pea', 'pearl', 'tendril', 'vine'],
  genes: {
    girth: [0.01, 0.016], spread: [0.3, 0.95], tipSize: [0.85, 1.28],
    breath: [0.1, 0.35], beat: [0, 0.2], tempo: [0.15, 0.35], restless: [0.35, 0.9],
    run: [0.45, 0.9], spark: [0.3, 0.8], dots: [0.2, 0.65], signal: [0.22, 0.55], train: [1.8, 4], sharp: [0.35, 0.8], veins: [0.25, 0.65],
    shy: [0.35, 1.1], coil: [0.4, 0.75], snap: [0.4, 0.75], recover: [2, 6], ring: [0, 0.25], wave: [0, 0.25],
  },
  build: vegpeapod,
})

defineFamily({
  id: 'vegcorn', name: 'Prismcobs', habitat: 'meadow', echo: 'corn',
  about: 'Tall jointed maize stalks braced by radial prop-roots and crowned with feathered tassels, cradling peeled cobs of glowing glass-gem kernels that stream luminous optic-fiber silk.',
  height: [1.3, 3.0], skins: { plain: 4, banded: 2, mottled: 1 }, palettes: CRYSTAL, nouns: ['cob', 'maize', 'corn', 'kernel', 'tassel'],
  genes: {
    girth: [0.012, 0.026], spread: [0.25, 0.95], tipSize: [0.85, 1.28],
    breath: [0.05, 0.25], beat: [0, 0], tempo: [0.12, 0.3],
    run: [0.6, 1], spark: [0.45, 0.95], dots: [0.2, 0.6], signal: [0.22, 0.55], train: [1.8, 4], sharp: [0.4, 0.85], veins: [0.3, 0.75],
    shy: [0.15, 0.75], restless: [0.15, 0.45], ring: [0, 0.2], wave: [0, 0.3],
  },
  build: vegcorn,
})

defineFamily({
  id: 'vegpumpkin', name: 'Cinderpumpkins', habitat: 'meadow', echo: 'pumpkin',
  about: 'Sprawling five-angled runners raising great crinkled umbrella leaves and glowing trumpets around deeply ribbed pumpkins whose sunken flutes and split cavities blaze from within like carved lanterns.',
  height: [0.45, 1.2], skins: SKINS, palettes: FIERY, nouns: ['pumpkin', 'gourd', 'lantern', 'cinder', 'squash'],
  genes: {
    arms: [3, 6], girth: [0.016, 0.032], spread: [0.35, 0.95], tipSize: [0.85, 1.25],
    breath: [0.15, 0.45], beat: [0, 0], throb: [0.15, 0.45], tempo: [0.1, 0.26],
    run: [0.55, 1], signal: [0.15, 0.45], train: [1.4, 3], sharp: [0.35, 0.8], veins: [0.45, 0.9],
    shy: [0.3, 1.0], restless: [0.1, 0.35], spark: [0.15, 0.5], ring: [0, 0.2], dots: [0, 0.35], wave: [0, 0.15],
  },
  build: vegpumpkin,
})
