// Families of team fruits: 20 alien twins of Earth fruit, recognisable at a glance and alien everywhere else.
import { defineFamily } from './registry.js'
import { buildApple, buildCherry, buildCitrus, buildMango, buildPear } from '../parts/fruits-orchard.js'
import { buildBanana, buildCoconut, buildDragonfruit, buildDurian, buildPineapple } from '../parts/fruits-tropical.js'
import { buildBlueberry, buildGrape, buildKiwi, buildRaspberry, buildStrawberry } from '../parts/fruits-berry.js'
import { buildFig, buildLychee, buildPassionfruit, buildPomegranate, buildStarfruit } from '../parts/fruits-exotic.js'

defineFamily({
  id: 'fruitapple', name: 'Mirrorpomes', habitat: 'canopy', echo: 'apple',
  about: 'Spreading gnarled orchard trees hung with translucent mirror-glass apples. Inside every blushed orb hangs a five-pointed star of glowing pips, and the ripest split open along their carpels to drip liquid light.',
  height: [2.8, 7.5], skins: { plain: 3, mottled: 2, spotted: 1 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Blood moon', 'Ember reef', 'Mango shade', 'Coral noon', 'Verdigris', 'Salt rose', 'Kelp forge', 'Hot spring', 'Copper dusk', 'Toxic lime'],
  nouns: ['pome', 'pippin', 'mirror', 'orchard', 'starcore', 'bough'],
  genes: {
    girth: [0.032, 0.058], arms: [4, 7], spread: [0.45, 0.95], lean: [0, 0.45],
    crop: [12, 24, 18, 'Apples', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    spark: [0.35, 0.85], run: [0.15, 0.55], signal: [0.12, 0.38], veins: [0.15, 0.45], breath: [0.05, 0.28], beat: [0.1, 0.35], tempo: [0.15, 0.35], restless: [0.05, 0.25],
  },
  build: buildApple,
})

defineFamily({
  id: 'fruitpear', name: 'Dropbells', habitat: 'canopy', echo: 'pear',
  about: 'Tall pyramidal orchard trees draped with long-necked pears that swell like blown glass. Their dimpled bottoms open into glowing chime-mouths hung with luminous clapper filaments that sway in the breeze.',
  height: [3.0, 8.0], skins: { plain: 3, mottled: 2, spotted: 1 }, roots: { sprawl: 3, buttress: 1, web: 1 },
  palettes: ['Kelp forge', 'Verdigris', 'Sulphur vent', 'Mango shade', 'Toxic lime', 'Copper dusk', 'Hot spring', 'Coral noon', 'Salt rose', 'Sea glass'],
  nouns: ['bell', 'chime', 'drop', 'plumb', 'pear', 'spire'],
  genes: {
    girth: [0.028, 0.052], arms: [4, 8], spread: [0.35, 0.85], lean: [0, 0.35],
    crop: [12, 24, 18, 'Pears', 'fruit'], ripeness: [0.52, 1], fruitSize: [0.8, 1.3],
    spark: [0.35, 0.85], ring: [0.2, 0.6], run: [0.15, 0.5], signal: [0.12, 0.35], veins: [0.15, 0.45], breath: [0.05, 0.25], beat: [0.1, 0.35], tempo: [0.15, 0.35], restless: [0.1, 0.35],
  },
  build: buildPear,
})

defineFamily({
  id: 'fruitcherry', name: 'Twinlamps', habitat: 'canopy', echo: 'cherry',
  about: 'Glossy horizontal-banded dark trees hung everywhere with paired and tripled cherries on glowing forked stalks. Each wet translucent orb holds a pulsing ember stone suspended inside like a tiny lantern.',
  height: [2.5, 7.5], skins: { plain: 4, banded: 2 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Blood moon', 'Ember reef', 'Bruised plum', 'Salt rose', 'Coral noon', 'Night orchid', 'Ultraviolet', 'Mango shade', 'Hot spring'],
  nouns: ['twin', 'lamp', 'cherry', 'ember', 'bead', 'pair'],
  genes: {
    girth: [0.028, 0.052], arms: [4, 7], spread: [0.45, 0.95], lean: [0, 0.45],
    crop: [16, 30, 24, 'Pairs', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.8, 1.3],
    spark: [0.45, 0.95], dots: [0.35, 0.8], run: [0.25, 0.65], signal: [0.18, 0.45], train: [2, 4.5], beat: [0.2, 0.55], tempo: [0.2, 0.48], restless: [0.1, 0.35],
  },
  build: buildCherry,
})

defineFamily({
  id: 'fruitcitrus', name: 'Sunwheels', habitat: 'canopy', echo: 'citrus (orange, lemon and lime)',
  about: 'Compact glossy evergreen trees studded with star blossoms and frosted crystal-rind citrus. Bright segmented turbine wheels glow right through the pored peel, and the ripest curl their rinds back in ribbons to bare the light inside.',
  height: [2.0, 5.5], skins: { plain: 3, mottled: 2, spotted: 1 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Mango shade', 'Sulphur vent', 'Toxic lime', 'Hot spring', 'Ember reef', 'Kelp forge', 'Verdigris', 'Coral noon', 'Cobalt fire'],
  nouns: ['wheel', 'citrus', 'sun', 'lantern', 'segment', 'grove'],
  genes: {
    girth: [0.028, 0.052], arms: [4, 7], spread: [0.4, 0.9], lean: [0, 0.35],
    crop: [12, 24, 18, 'Fruits', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    ring: [0.4, 0.9], spark: [0.25, 0.7], run: [0.15, 0.5], signal: [0.15, 0.4], veins: [0.2, 0.5], breath: [0.1, 0.35], beat: [0.1, 0.35], tempo: [0.15, 0.35],
  },
  build: buildCitrus,
})

defineFamily({
  id: 'fruitbanana', name: 'Archhands', habitat: 'mire', echo: 'banana',
  about: 'Giant tropical herbs of clasping sheaths and wind-split paddle fronds. One heavy stalk arches out and down, laden with tiered hands of glowing ridged bananas that peel back at the tips above a dripping crimson heart.',
  height: [2.2, 5.5], skins: { plain: 4, banded: 2, mottled: 1 }, roots: { sprawl: 2, web: 3, none: 1 },
  palettes: ['Sulphur vent', 'Mango shade', 'Toxic lime', 'Kelp forge', 'Verdigris', 'Ember reef', 'Hot spring', 'Royal rot', 'Blood moon'],
  nouns: ['hand', 'arch', 'bunch', 'frond', 'heart', 'crescent'],
  genes: {
    girth: [0.04, 0.068], ripeness: [0.5, 1], fruitSize: [0.8, 1.25],
    run: [0.45, 0.9], signal: [0.18, 0.48], train: [1.8, 4], veins: [0.3, 0.7], breath: [0.15, 0.45], beat: [0.05, 0.25], tempo: [0.12, 0.3], restless: [0.1, 0.35],
  },
  build: buildBanana,
})

defineFamily({
  id: 'fruitpineapple', name: 'Crownbracts', habitat: 'meadow', echo: 'pineapple',
  about: 'Rosettes of saw-edged sword leaves cradling a stout stalk topped by a diamond-armoured pineapple crowned in its own spiky tuft. Every Fibonacci eye houses a glowing pistil-lens linked by fissures of light.',
  height: [0.7, 1.8], skins: { plain: 3, banded: 2, mottled: 1 }, roots: { web: 3, sprawl: 2, none: 1 },
  palettes: ['Sulphur vent', 'Mango shade', 'Verdigris', 'Toxic lime', 'Hot spring', 'Kelp forge', 'Ember reef', 'Copper dusk', 'Royal rot'],
  nouns: ['crown', 'bract', 'rosette', 'spire', 'pine', 'eye'],
  genes: {
    ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    ring: [0.45, 0.95], run: [0.35, 0.8], spark: [0.25, 0.7], signal: [0.18, 0.5], train: [2, 5], sharp: [0.35, 0.75], breath: [0.15, 0.45], beat: [0.15, 0.4], tempo: [0.15, 0.35],
  },
  build: buildPineapple,
})

defineFamily({
  id: 'fruitgrape', name: 'Prismvines', habitat: 'thicket', echo: 'grape',
  about: 'Twisted woody vines with lobed leaves and coiled spring tendrils hung with heavy conical chandeliers of translucent faceted grapes. A tiny lit seed-star shines inside every berry as pulses chase down each bunch.',
  height: [1.2, 3.2], skins: { plain: 3, mottled: 2, banded: 1 }, roots: { sprawl: 3, loops: 2, web: 1 },
  palettes: ['Night orchid', 'Bruised plum', 'Ultraviolet', 'Void bloom', 'Verdigris', 'Blood moon', 'Deep lagoon', 'Toxic lime', 'Royal rot'],
  nouns: ['vine', 'bunch', 'prism', 'cluster', 'chandelier', 'arbour'],
  genes: {
    girth: [0.022, 0.04], crop: [7, 14, 10, 'Bunches', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    dots: [0.4, 0.9], run: [0.35, 0.8], spark: [0.25, 0.7], signal: [0.18, 0.5], train: [2, 4.5], veins: [0.25, 0.65], restless: [0.25, 0.75], shy: [0.2, 0.8],
  },
  build: buildGrape,
})

defineFamily({
  id: 'fruitstrawberry', name: 'Seedhearts', habitat: 'meadow', echo: 'strawberry',
  about: 'Low rosettes of trifoliate serrated leaves linked by glowing creeping runners to daughter pups. Plump heart-shaped strawberries hang beneath star blossoms, studded all over their outside with tiny blazing firefly seeds.',
  height: [0.35, 0.95], skins: { plain: 4, spotted: 2 }, roots: { web: 3, none: 2 },
  palettes: ['Blood moon', 'Ember reef', 'Coral noon', 'Salt rose', 'Mango shade', 'Hot spring', 'Verdigris', 'Bruised plum'],
  nouns: ['heart', 'runner', 'berry', 'patch', 'seed', 'truss'],
  genes: {
    crop: [5, 10, 7, 'Berries', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    spark: [0.5, 1], run: [0.45, 0.9], dots: [0.35, 0.85], signal: [0.2, 0.55], train: [1.5, 4], veins: [0.25, 0.65], breath: [0.1, 0.35], shy: [0.2, 0.9],
  },
  build: buildStrawberry,
})

defineFamily({
  id: 'fruitraspberry', name: 'Beadbrambles', habitat: 'thicket', echo: 'raspberry',
  about: 'Arching thorny canes carrying hollow-thimble berries built from dozens of glossy glowing drupelet beads, each tipped with a fine lit hair. The ripest slip partly off their blazing white conical core.',
  height: [0.9, 2.4], skins: { plain: 3, mottled: 2, banded: 1 }, roots: { sprawl: 3, loops: 2, web: 1 },
  palettes: ['Blood moon', 'Ember reef', 'Bruised plum', 'Salt rose', 'Ultraviolet', 'Coral noon', 'Mango shade', 'Night orchid'],
  nouns: ['bramble', 'bead', 'thimble', 'cane', 'berry', 'briar'],
  genes: {
    girth: [0.01, 0.02], arms: [5, 10], crop: [12, 24, 18, 'Berries', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    spark: [0.4, 0.9], run: [0.25, 0.65], dots: [0.25, 0.7], signal: [0.18, 0.45], veins: [0.15, 0.45], restless: [0.15, 0.5], shy: [0.2, 0.8], bristle: [0.3, 0.8],
  },
  build: buildRaspberry,
})

defineFamily({
  id: 'fruitblueberry', name: 'Bellberries', habitat: 'thicket', echo: 'blueberry',
  about: 'Wiry finely branched heath shrubs hung with white urn-blossoms and tight clusters of dusty frost-bloomed berries. Inside every crisp five-pointed crown calyx blazes a miniature sapphire lantern aperture.',
  height: [0.6, 1.9], skins: { plain: 4, mottled: 2 }, roots: { web: 3, sprawl: 2, none: 1 },
  palettes: ['Deep lagoon', 'Cobalt fire', 'Void bloom', 'Night orchid', 'Ultraviolet', 'Glacier vein', 'Sea glass', 'Bruised plum'],
  nouns: ['heath', 'bell', 'berry', 'bloom', 'crown', 'cluster'],
  genes: {
    girth: [0.014, 0.026], arms: [4, 8], crop: [10, 22, 16, 'Clusters', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    spark: [0.5, 1], ring: [0.3, 0.75], run: [0.2, 0.55], signal: [0.18, 0.48], breath: [0.05, 0.25], beat: [0.15, 0.45], tempo: [0.18, 0.42],
  },
  build: buildBlueberry,
})

defineFamily({
  id: 'fruitmango', name: 'Swingdrapes', habitat: 'canopy', echo: 'mango',
  about: 'Lush tropical canopy trees with rosettes of drooping lance leaves and kidney-shaped mangoes hanging on remarkably long pendulous cords. Marbled sunset skins split down the cheek to wave glowing anemone-like stone fibres.',
  height: [3.5, 9.5], skins: { plain: 3, mottled: 2, marbled: 2 }, roots: { buttress: 3, sprawl: 2, web: 1 },
  palettes: ['Mango shade', 'Ember reef', 'Hot spring', 'Sulphur vent', 'Verdigris', 'Coral noon', 'Blood moon', 'Copper dusk', 'Toxic lime'],
  nouns: ['mango', 'drape', 'cord', 'pendulum', 'sunset', 'bough'],
  genes: {
    girth: [0.034, 0.06], arms: [4, 7], spread: [0.5, 0.95], lean: [0, 0.45],
    crop: [10, 22, 16, 'Mangoes', 'fruit'], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    run: [0.3, 0.75], veins: [0.35, 0.8], spark: [0.2, 0.6], signal: [0.15, 0.4], breath: [0.1, 0.35], restless: [0.2, 0.6],
  },
  build: buildMango,
})

defineFamily({
  id: 'fruitpomegranate', name: 'Gemcrowns', habitat: 'dryland', echo: 'pomegranate',
  about: 'Twisted spiny dryland trees hung with leathery orbs topped by flared six-pointed crowns. The ripest burst wide open along pale pith walls to expose dense chambers of crystalline ruby arils — literal seeds of light.',
  height: [1.5, 4.5], skins: { plain: 3, mottled: 2, marbled: 1 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Blood moon', 'Ember reef', 'Mango shade', 'Cobalt fire', 'Bruised plum', 'Coral noon', 'Copper dusk', 'Ultraviolet', 'Hot spring'],
  nouns: ['crown', 'gem', 'ruby', 'vault', 'burst', 'aril'],
  genes: {
    girth: [0.025, 0.046], crop: [8, 18, 13, 'Crowns', 'fruit'], ripeness: [0.62, 1], fruitSize: [0.85, 1.35],
    spark: [0.55, 1], throb: [0.2, 0.6], beat: [0.15, 0.45], tempo: [0.15, 0.38], run: [0.2, 0.55], signal: [0.15, 0.4],
  },
  build: buildPomegranate,
})

defineFamily({
  id: 'fruitfig', name: 'Hollowurns', habitat: 'canopy', echo: 'fig',
  about: 'Silver-barked gnarled figs crowned with deeply lobed palmate leaves and teardrop syconia along boughs and twigs. As they ripen, each bottom eye dilates open onto a glowing cavern lined inward with tiny anemone florets.',
  height: [2.4, 7.5], skins: { plain: 3, mottled: 3, banded: 1 }, roots: { buttress: 3, stilts: 2, sprawl: 2 },
  palettes: ['Bruised plum', 'Night orchid', 'Verdigris', 'Royal rot', 'Blood moon', 'Copper dusk', 'Ember reef', 'Deep lagoon', 'Kelp forge'],
  nouns: ['urn', 'fig', 'syconium', 'hollow', 'bough', 'ostiole'],
  genes: {
    girth: [0.04, 0.068], arms: [4, 7], crop: [10, 22, 16, 'Figs', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.8, 1.3],
    beat: [0.25, 0.65], breath: [0.2, 0.55], tempo: [0.14, 0.36], spark: [0.3, 0.75], run: [0.2, 0.55], signal: [0.12, 0.36], veins: [0.2, 0.5],
  },
  build: buildFig,
})

defineFamily({
  id: 'fruitdragonfruit', name: 'Flamecales', habitat: 'dryland', echo: 'dragonfruit',
  about: 'Scalloped three-winged climbing cacti cascading in dryland fountains, bearing crimson dragonfruits fringed with neon-tipped flame scales. The ripest split open to reveal starry opalescent white flesh speckled with black jewel seeds.',
  height: [1.4, 3.8], skins: { plain: 4, mottled: 2 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Ember reef', 'Blood moon', 'Ultraviolet', 'Toxic lime', 'Hot spring', 'Bruised plum', 'Coral noon', 'Mango shade', 'Night orchid'],
  nouns: ['scale', 'flame', 'cactus', 'dragon', 'fountain', 'wing'],
  genes: {
    girth: [0.028, 0.048], arms: [5, 10], crop: [7, 15, 11, 'Dragonfruits', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.85, 1.35],
    run: [0.4, 0.85], spark: [0.35, 0.8], ring: [0.2, 0.6], signal: [0.18, 0.48], veins: [0.25, 0.65], breath: [0.15, 0.45], beat: [0.1, 0.35],
  },
  build: buildDragonfruit,
})

defineFamily({
  id: 'fruitdurian', name: 'Thornvaults', habitat: 'canopy', echo: 'durian',
  about: 'Buttressed rainforest titans hanging enormous, fiercely pyramidal-spiked durians straight from their thick horizontal boughs. Ember-tipped armour shells cleave along five glowing sutures, bulging with luminous custard lobes.',
  height: [4.0, 11.0], skins: { plain: 3, mottled: 2, banded: 1 }, roots: { buttress: 4, sprawl: 2, stilts: 1 },
  palettes: ['Kelp forge', 'Sulphur vent', 'Verdigris', 'Toxic lime', 'Mango shade', 'Royal rot', 'Copper dusk', 'Hot spring'],
  nouns: ['vault', 'thorn', 'durian', 'husk', 'bough', 'custard'],
  genes: {
    girth: [0.04, 0.068], arms: [4, 8], crop: [8, 16, 12, 'Durians', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.85, 1.35],
    throb: [0.25, 0.65], breath: [0.2, 0.55], tempo: [0.12, 0.3], spark: [0.25, 0.7], run: [0.2, 0.55], signal: [0.12, 0.32], bristle: [0.4, 0.9],
  },
  build: buildDurian,
})

defineFamily({
  id: 'fruitcoconut', name: 'Skyhusks', habitat: 'canopy', echo: 'coconut',
  about: 'Curved ringed palms crowned with sweeping pinnate feather fronds above a heavy tight clutch of three-sided coconuts. Their three eyes blaze milk-white from inside, streaming glowing threads of luminous nectar down below the crown.',
  height: [5.0, 14.0], skins: { plain: 3, banded: 3, mottled: 1 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Copper dusk', 'Verdigris', 'Sea glass', 'Hot spring', 'Kelp forge', 'Deep lagoon', 'Mango shade', 'Sulphur vent', 'Glacier vein'],
  nouns: ['husk', 'palm', 'clutch', 'frond', 'sky', 'milk'],
  genes: {
    girth: [0.02, 0.034], ripeness: [0.55, 1], fruitSize: [0.8, 1.3],
    dots: [0.35, 0.8], run: [0.3, 0.75], spark: [0.25, 0.7], signal: [0.15, 0.42], train: [1.5, 4], breath: [0.1, 0.35], restless: [0.15, 0.45],
  },
  build: buildCoconut,
})

defineFamily({
  id: 'fruitkiwi', name: 'Halovines', habitat: 'thicket', echo: 'kiwi',
  about: 'Twining woody lianas with broad heart leaves hung with fuzzy egg-shaped kiwis wrapped in glowing halo-tipped hairs. The ripest cleave open to display a blazing emerald starburst core ringed by jet-black seeds.',
  height: [1.4, 3.4], skins: { plain: 3, mottled: 3 }, roots: { sprawl: 3, loops: 2, web: 1 },
  palettes: ['Toxic lime', 'Verdigris', 'Kelp forge', 'Sea glass', 'Copper dusk', 'Royal rot', 'Hot spring', 'Jade smoke'],
  nouns: ['halo', 'liana', 'kiwi', 'starburst', 'vine', 'bower'],
  genes: {
    girth: [0.02, 0.038], crop: [8, 18, 14, 'Kiwis', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.8, 1.3],
    ring: [0.35, 0.85], spark: [0.3, 0.75], run: [0.25, 0.65], signal: [0.16, 0.45], veins: [0.25, 0.65], restless: [0.25, 0.7],
  },
  build: buildKiwi,
})

defineFamily({
  id: 'fruitlychee', name: 'Scalepearls', habitat: 'canopy', echo: 'lychee',
  about: 'Lush evergreen trees hung with heavy panicles of crimson pebbled-armour lychees. On the ripest fruits, the brittle bumpy shell cracks wide open to reveal a gleaming pearlescent white jelly sphere with a dark glowing-veined seed inside.',
  height: [2.5, 6.8], skins: { plain: 3, spotted: 2, mottled: 1 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Ember reef', 'Blood moon', 'Salt rose', 'Coral noon', 'Mango shade', 'Bruised plum', 'Hot spring', 'Pearl moth'],
  nouns: ['pearl', 'scale', 'lychee', 'panicle', 'shell', 'jelly'],
  genes: {
    girth: [0.03, 0.056], arms: [4, 8], crop: [7, 15, 11, 'Panicles', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.8, 1.3],
    spark: [0.4, 0.9], run: [0.2, 0.55], ring: [0.2, 0.6], signal: [0.15, 0.4], beat: [0.15, 0.45], tempo: [0.15, 0.35],
  },
  build: buildLychee,
})

defineFamily({
  id: 'fruitpassionfruit', name: 'Orbitvines', habitat: 'bloom', echo: 'passionfruit',
  about: 'Climbing three-lobed vines studded with striped-corona passionflowers and glossy egg passionfruits. Ripest fruits wrinkle and split open into glowing hollows packed with translucent amber jelly sacs cradling dark seeds.',
  height: [1.3, 3.2], skins: { plain: 3, mottled: 2, marbled: 1 }, roots: { web: 3, loops: 2, sprawl: 1 },
  palettes: ['Ultraviolet', 'Night orchid', 'Bruised plum', 'Cobalt fire', 'Mango shade', 'Hot spring', 'Void bloom', 'Ember reef', 'Royal rot'],
  nouns: ['orbit', 'corona', 'passion', 'vine', 'halo', 'sac'],
  genes: {
    girth: [0.016, 0.03], crop: [7, 15, 11, 'Fruits', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.8, 1.3],
    ring: [0.55, 1], spark: [0.35, 0.85], run: [0.3, 0.75], signal: [0.2, 0.55], train: [2, 4.5], wave: [0.3, 0.75], restless: [0.3, 0.8],
  },
  build: buildPassionfruit,
})

defineFamily({
  id: 'fruitstarfruit', name: 'Fivefins', habitat: 'canopy', echo: 'starfruit',
  about: 'Graceful tropical trees hung beneath their boughs with deeply five-winged translucent starfruits. Each sharp waxy fin carries a blazing fibre-optic edge-ridge and frames a glowing five-pointed seed star inside.',
  height: [2.2, 6.5], skins: { plain: 4, banded: 2 }, roots: { sprawl: 3, web: 2, none: 1 },
  palettes: ['Sulphur vent', 'Toxic lime', 'Mango shade', 'Hot spring', 'Verdigris', 'Kelp forge', 'Sea glass', 'Cobalt fire'],
  nouns: ['fin', 'star', 'carambola', 'prism', 'lantern', 'wing'],
  genes: {
    girth: [0.026, 0.05], arms: [4, 8], crop: [12, 24, 18, 'Starfruits', 'fruit'], ripeness: [0.58, 1], fruitSize: [0.8, 1.3],
    ring: [0.45, 0.95], run: [0.35, 0.8], spark: [0.3, 0.8], signal: [0.18, 0.5], train: [2, 5], sharp: [0.4, 0.85], beat: [0.1, 0.35],
  },
  build: buildStarfruit,
})
