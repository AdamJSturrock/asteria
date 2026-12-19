// Families of team gaps-other: aquatic plants, seaweeds, corals, fruits, vegetables, herbs and crops.
// Covers all 20 subtypes listed under gaps-other in docs/EARTH-COVERAGE.md, one alien family per subtype.
import { defineFamily } from './registry.js'
import { PALETTES } from '../core/palette.js'
import {
  buildBulbdrift, buildVaultpad, buildJadefrill, buildBlisterwrack,
  buildChalktuft, buildWireplume, buildDiscpolyp,
} from '../parts/gaps-other-water.js'
import {
  buildRunnerberry, buildScalecrown, buildJewelrind, buildGlimmercane,
} from '../parts/gaps-other-fruit.js'
import {
  buildTuberlode, buildRufflehead, buildSpearplume,
  buildEmberpod, buildKnuckleflame, buildTeadaisy,
} from '../parts/gaps-other-veg.js'
import {
  buildFleeceboll, buildCherrybush, buildSweetcane,
} from '../parts/gaps-other-crops.js'

const RICH = Object.keys(PALETTES).filter(k => !['Pearl moth', 'Ink and milk', 'Glacier vein', 'Jade smoke', 'Dust lily'].includes(k))

// ---------------------------------------------------------------------------
// Aquatic plants, seaweeds and corals (7)
// ---------------------------------------------------------------------------

defineFamily({
  id: 'bulbdrift', name: 'Bulbdrifts', habitat: 'adrift', water: true,
  earth: ['water-hyacinths'], echo: 'water hyacinths and floating bulbs',
  about: 'Drifting water rosettes kept afloat by swollen glass-ribbed air bladders with glowing gas filaments coiled inside. Arching runners tie daughter tufts into one raft while orchid-like banner spikes rise above a curtain of feathery roots.',
  height: [0.55, 1.4], skins: { plain: 3, mottled: 2, banded: 1 }, palettes: RICH,
  nouns: ['float', 'hyacinth', 'raft', 'bladder', 'drift', 'rosette'],
  genes: {
    arms: [6, 12], spread: [0.35, 0.95],
    bulbs: [0.8, 1.35, 1.05, 'Air bulbs', 'shape'],
    hover: [0.45, 0.9], roam: [0.15, 0.45], roll: [0, 0], spin: [0, 0.2],
    breath: [0.25, 0.7], beat: [0.15, 0.55], tempo: [0.15, 0.4], restless: [0.3, 0.9], wave: [0.25, 0.7],
    run: [0.3, 0.8], spark: [0, 0.45], signal: [0.15, 0.45], veins: [0.3, 0.75],
  },
  build: buildBulbdrift,
})

defineFamily({
  id: 'vaultpad', name: 'Vaultpads', habitat: 'mire', water: true,
  earth: ['giant-water-platters'], echo: 'giant Victoria lily platters',
  about: 'Colossal rimmed water trays notched with twin drainage slits and braced beneath by glowing cathedral-vault girder ribs and defensive rim spines. Nocturnal multi-whorl blooms rise on stout curved stalks between the trays.',
  height: [0.8, 2.2], skins: { plain: 3, mottled: 2, marbled: 1 }, palettes: RICH,
  roots: { sprawl: 2, web: 2, none: 1 },
  nouns: ['platter', 'tray', 'vault', 'pad', 'basin', 'shield'],
  genes: {
    girth: [0.018, 0.036], spread: [0.5, 1], tipSize: [0.8, 1.3],
    ribs: [10, 18, 14, 'Vault ribs', 'shape'],
    rim: [0.12, 0.22, 0.16, 'Wall height', 'shape'],
    breath: [0.15, 0.5], beat: [0, 0.25], tempo: [0.12, 0.3], restless: [0.1, 0.45], wave: [0.25, 0.7],
    ring: [0.35, 0.9], run: [0.2, 0.65], signal: [0.12, 0.35], veins: [0.4, 0.85], shy: [0.2, 0.9],
  },
  build: buildVaultpad,
})

defineFamily({
  id: 'jadefrill', name: 'Jadefrills', habitat: 'reef', water: true,
  earth: ['green-seaweeds'], echo: 'sea lettuce, mermaid’s wineglass and velvet horn',
  about: 'Sunlit tide-pool greenery anchored to reef stone: papery translucent sea-lettuce sheets lit along cell walls, slender stalks hoisting rayed wineglass parasols, or velvety dichotomous sponges with glowing fuzzy tips.',
  height: [0.45, 1.5], skins: { plain: 3, mottled: 2, spotted: 1 }, palettes: RICH,
  nouns: ['frill', 'lettuce', 'parasol', 'seaweed', 'velvet', 'sheet'],
  genes: {
    arms: [6, 13], spread: [0.45, 1], girth: [0.022, 0.042], tipSize: [0.75, 1.3],
    ruffle: [0.18, 0.42, 0.3, 'Edge frill', 'shape'],
    restless: [0.4, 1.1], wave: [0.4, 0.95], breath: [0, 0.3], beat: [0, 0.2],
    run: [0.35, 0.85], ring: [0.2, 0.65], signal: [0.15, 0.45], veins: [0.2, 0.6], shy: [0.3, 1],
  },
  build: buildJadefrill,
})

defineFamily({
  id: 'blisterwrack', name: 'Blisterwracks', habitat: 'reef', water: true,
  earth: ['wracks-rockweeds'], echo: 'bladderwracks and rockweeds',
  about: 'Tough forked leathery ribbons gripping intertidal boulders by conical holdfasts, buoyed by glowing paired air-blisters straddling each raised midrib and tipped with swollen warty fertile pods.',
  height: [0.5, 1.7], skins: { plain: 2, mottled: 3, spotted: 1 }, palettes: RICH,
  nouns: ['wrack', 'blister', 'strap', 'rockweed', 'frond', 'ribbon'],
  genes: {
    arms: [3, 7], spread: [0.4, 0.95],
    width: [0.052, 0.085, 0.068, 'Ribbon width', 'shape'],
    restless: [0.45, 1.2], wave: [0.35, 0.85], breath: [0.15, 0.55], beat: [0.1, 0.4], tempo: [0.15, 0.4],
    run: [0.35, 0.8], dots: [0.2, 0.65], spark: [0.15, 0.55], signal: [0.15, 0.4], shy: [0.2, 0.8],
  },
  build: buildBlisterwrack,
})

defineFamily({
  id: 'chalktuft', name: 'Chalktufts', habitat: 'reef', water: true,
  earth: ['coralline-algae'], echo: 'coralline and chalky seaweeds',
  about: 'Stony reef-cementing algae built from layered pale-rimmed crusts and branching chains of calcified biscuit coins joined by luminous living hinges, or spiky chalky maerl antlers.',
  height: [0.35, 1.1], skins: { plain: 2, banded: 3, mottled: 1 }, palettes: RICH,
  nouns: ['chalk', 'tuft', 'crust', 'coinweed', 'maerl', 'plate'],
  genes: {
    arms: [4, 10], spread: [0.45, 0.95],
    breath: [0, 0.2], beat: [0, 0.15], restless: [0.05, 0.3], wave: [0, 0.25],
    ring: [0.3, 0.85], run: [0.25, 0.7], spark: [0.1, 0.5], signal: [0.1, 0.32], shy: [0, 0.4],
  },
  build: buildChalktuft,
})

defineFamily({
  id: 'wireplume', name: 'Wireplumes', habitat: 'reef', water: true,
  earth: ['black-corals'], echo: 'black and wire corals',
  about: 'Glossy pitch-black thorny skeletons spiralling upward from reef boulders in deep-water corkscrews, curling whips or feathered bottlebrush fans, every jet axis lined with luminous six-tentacle star polyps.',
  height: [0.9, 3.2], skins: { plain: 4, banded: 1 }, palettes: RICH,
  nouns: ['wire', 'corkscrew', 'whip', 'plume', 'helix', 'antler'],
  genes: {
    girth: [0.01, 0.02], arms: [4, 9], spread: [0.4, 0.95], tipSize: [0.8, 1.3],
    turns: [2.0, 4.8, 3.2, 'Coil turns', 'shape'],
    restless: [0.35, 1.0], wave: [0.25, 0.75], breath: [0, 0.15], beat: [0.15, 0.55], tempo: [0.15, 0.45],
    run: [0.5, 1], dots: [0.3, 0.8], spark: [0.2, 0.65], signal: [0.2, 0.6], train: [2, 5], shy: [0.5, 1.4],
  },
  build: buildWireplume,
})

defineFamily({
  id: 'discpolyp', name: 'Discpolyps', habitat: 'reef', water: true,
  earth: ['mushroom-corals-zoanthids'], echo: 'mushroom corals and zoanthids',
  about: 'Solitary stony mushroom-coral plates carved with sharp radial septa around a glowing slit mouth, or dense reef cushions packed with stalked bullseye zoanthid button polyps fringed in bright feeding tentacles.',
  height: [0.35, 1.0], skins: { plain: 2, banded: 2, spotted: 2 }, palettes: RICH,
  nouns: ['polyp', 'disc', 'button', 'plate', 'cushion', 'corallite'],
  genes: {
    spread: [0.5, 1], tipSize: [0.8, 1.3],
    polyps: [16, 34, 24, 'Button polyps', 'tips'],
    septa: [26, 46, 36, 'Radial septa', 'shape'],
    breath: [0.2, 0.65], beat: [0.25, 0.75], tempo: [0.15, 0.45], restless: [0.2, 0.7], wave: [0.3, 0.8],
    ring: [0.45, 0.95], spark: [0.2, 0.65], signal: [0.15, 0.45], shy: [0.6, 1.6], shut: [0.4, 0.9],
  },
  build: buildDiscpolyp,
})

// ---------------------------------------------------------------------------
// Fruit families (4)
// ---------------------------------------------------------------------------

defineFamily({
  id: 'runnerberry', name: 'Runnerberries', habitat: 'meadow',
  earth: ['strawberries'], echo: 'strawberries and runner berries',
  about: 'Low rosettes of deeply notched three-part leaves sending glowing arching runners across earth and stone to root daughter tufts. Starry white blossoms share the patch with hanging heart-cone berries studded in luminous golden seed pearls.',
  height: [0.35, 0.85], skins: { plain: 3, spotted: 2, mottled: 1 }, palettes: RICH,
  roots: { web: 1, none: 3 },
  nouns: ['berry', 'runner', 'patch', 'tuft', 'crown', 'pip'],
  genes: {
    spread: [0.55, 1],
    berries: [0.7, 1.35, 1, 'Berries', 'tips'],
    breath: [0.1, 0.4], beat: [0, 0.25], restless: [0.1, 0.4], wave: [0, 0.25],
    spark: [0.35, 0.85], run: [0.25, 0.7], signal: [0.12, 0.38], veins: [0.2, 0.55], shy: [0.2, 0.8],
  },
  build: buildRunnerberry,
})

defineFamily({
  id: 'scalecrown', name: 'Scalecrowns', habitat: 'meadow',
  earth: ['pineapples'], echo: 'pineapples',
  about: 'A stiff ground rosette of channelled saw-toothed swords hoisting a single fused barrel fruit armoured in Fibonacci diamond scales with molten-glowing seams, topped seamlessly by its own upright miniature sword crown.',
  height: [0.65, 1.6], skins: { plain: 3, banded: 2, mottled: 1 }, palettes: RICH,
  roots: { sprawl: 2, web: 2, none: 1 },
  nouns: ['crown', 'pineapple', 'scale', 'rosette', 'bromel', 'crest'],
  genes: {
    spread: [0.55, 1], tipSize: [0.82, 1.25],
    swords: [18, 34, 26, 'Sword leaves', 'shape'],
    crown: [0.75, 1.35, 1.05, 'Top crown', 'tips'],
    breath: [0.1, 0.4], beat: [0, 0.2], restless: [0, 0.2], wave: [0, 0.2],
    ring: [0.3, 0.8], run: [0.35, 0.85], spark: [0.15, 0.5], signal: [0.15, 0.4], veins: [0.25, 0.65], shy: [0.1, 0.6],
  },
  build: buildScalecrown,
})

defineFamily({
  id: 'jewelrind', name: 'Jewelrinds', habitat: 'thicket',
  earth: ['pomegranates'], echo: 'pomegranates and jewel fruits',
  about: 'Gnarled orchard boughs hung with narrow glossy leaves, crinkled scarlet trumpets and heavy leathery globes sporting six-pointed calyx crowns. Half the fruits split dramatically open to expose parchment chambers packed with glowing faceted ruby seeds.',
  height: [1.6, 4.2], skins: { plain: 3, mottled: 2, marbled: 1 }, palettes: RICH,
  roots: { sprawl: 3, buttress: 1, web: 1 },
  nouns: ['rind', 'pomegranate', 'jewel', 'bough', 'aril', 'globe'],
  genes: {
    girth: [0.028, 0.055], spread: [0.5, 1], tipSize: [0.8, 1.28],
    split: [0.35, 0.95, 0.65, 'Split fruit', 'tips'],
    breath: [0.1, 0.35], beat: [0, 0.25], restless: [0, 0.25], wave: [0, 0.2],
    spark: [0.4, 0.9], run: [0.15, 0.55], signal: [0.1, 0.32], veins: [0.15, 0.45], shy: [0.1, 0.6],
  },
  build: buildJewelrind,
})

defineFamily({
  id: 'glimmercane', name: 'Glimmercanes', habitat: 'thicket',
  earth: ['berries-currants'], echo: 'blueberries, raspberries and currants',
  about: 'Arching woody fruiting canes dressed in lobed serrated leaves and bowed with pendant glassy currant strings showing glowing star-seeds inside, velvety clustered drupelet domes, or dusty indigo bell-crowned berry bunches.',
  height: [0.9, 2.2], skins: { plain: 3, mottled: 2, spotted: 1 }, palettes: RICH,
  roots: { sprawl: 2, web: 2, none: 1 },
  nouns: ['cane', 'currant', 'strig', 'bramble', 'berry', 'cluster'],
  genes: {
    girth: [0.015, 0.032], arms: [4, 10], spread: [0.5, 1], tipSize: [0.8, 1.28],
    breath: [0, 0.25], beat: [0, 0.2], restless: [0.15, 0.55], wave: [0, 0.3],
    spark: [0.4, 0.95], dots: [0.25, 0.75], run: [0.2, 0.6], signal: [0.15, 0.42], veins: [0.15, 0.45], shy: [0.2, 0.8],
  },
  build: buildGlimmercane,
})

// ---------------------------------------------------------------------------
// Vegetables and herbs (6)
// ---------------------------------------------------------------------------

defineFamily({
  id: 'tuberlode', name: 'Tuberlodes', habitat: 'meadow',
  earth: ['potatoes-yams'], echo: 'potatoes, yams and tubers',
  about: 'Leafy compound haulms, twining heart-leaf vines or giant taro ears masking an underground hoard of knobby glowing-eyed tubers linked along buried stolon cords, with plump chitting roots breaching the soil crest.',
  height: [0.55, 1.4], skins: { plain: 3, mottled: 2, spotted: 1 }, palettes: RICH,
  nouns: ['tuber', 'lode', 'yam', 'spud', 'haulm', 'corm'],
  genes: {
    arms: [5, 11], spread: [0.55, 1], deep: [0.55, 1.1],
    tubers: [0.75, 1.32, 1.05, 'Tuber size', 'roots'],
    breath: [0.15, 0.55], beat: [0, 0.25], tempo: [0.12, 0.3], restless: [0.1, 0.4],
    run: [0.3, 0.8], spark: [0.2, 0.65], signal: [-0.4, -0.15], veins: [0.3, 0.75], shy: [0.3, 1],
  },
  build: buildTuberlode,
})

defineFamily({
  id: 'rufflehead', name: 'Ruffleheads', habitat: 'meadow',
  earth: ['leafy-greens'], echo: 'lettuces, kale, Swiss chard and bok choy',
  about: 'Concentric edible heads and curling stalks of deeply savoy-blistered, wildly frilled leaves ribbed with thick luminous porcelain or rainbow midribs that glow down into the crisp folded heart.',
  height: [0.38, 1.15], skins: { plain: 3, mottled: 2, marbled: 1 }, palettes: RICH,
  roots: { web: 2, sprawl: 1, none: 2 },
  nouns: ['head', 'lettuce', 'kale', 'chard', 'ruffle', 'rosette'],
  genes: {
    spread: [0.55, 1],
    leaves: [18, 34, 26, 'Leaves', 'shape'],
    ruffle: [0.2, 0.56, 0.38, 'Margin frill', 'shape'],
    breath: [0.2, 0.65], beat: [0, 0.2], tempo: [0.1, 0.28], restless: [0.1, 0.45], wave: [0.25, 0.75],
    ring: [0.25, 0.75], run: [0.25, 0.75], signal: [0.12, 0.36], veins: [0.45, 0.95], shy: [0.2, 0.8],
  },
  build: buildRufflehead,
})

defineFamily({
  id: 'spearplume', name: 'Spearplumes', habitat: 'meadow',
  earth: ['asparagus-shoots'], echo: 'asparagus and edible shoots',
  about: 'Stout fleshy spears thrusting straight from a mossy rhizome crown, clad in staggered triangular scales and tight imbricated tip cones before mature shoots burst aloft into misty clouds of glowing feathery needles.',
  height: [0.6, 1.8], skins: { plain: 3, banded: 2, mottled: 1 }, palettes: RICH,
  roots: { web: 2, none: 3 },
  nouns: ['spear', 'shoot', 'plume', 'lance', 'ferntip', 'bundle'],
  genes: {
    girth: [0.018, 0.038], arms: [6, 14], spread: [0.45, 0.95],
    breath: [0.1, 0.4], beat: [0, 0.2], restless: [0.2, 0.65], wave: [0.1, 0.45],
    run: [0.45, 0.95], spark: [0.15, 0.55], signal: [0.2, 0.55], train: [1.5, 4], veins: [0.2, 0.55], shy: [0.3, 1],
  },
  build: buildSpearplume,
})

defineFamily({
  id: 'emberpod', name: 'Emberpods', habitat: 'meadow',
  earth: ['chillies-peppers'], echo: 'chillies and sweet peppers',
  about: 'Forking pepper bushes hung with starry white blossoms and lacquered high-gloss pods glowing like hot coals from within: curved horns, pleated lantern habaneros, blocky four-lobed bells or skyward candle flames.',
  height: [0.55, 1.5], skins: { plain: 4, mottled: 1, spotted: 1 }, palettes: RICH,
  roots: { sprawl: 2, web: 2, none: 1 },
  nouns: ['chilli', 'pepper', 'ember', 'pod', 'lantern', 'horn'],
  genes: {
    girth: [0.022, 0.044], spread: [0.5, 1], tipSize: [0.82, 1.28],
    breath: [0.1, 0.35], beat: [0.15, 0.55], tempo: [0.15, 0.45], restless: [0.1, 0.4],
    throb: [0.2, 0.7], spark: [0.25, 0.75], run: [0.2, 0.65], signal: [0.15, 0.45], veins: [0.15, 0.45], shy: [0.2, 0.8],
  },
  build: buildEmberpod,
})

defineFamily({
  id: 'knuckleflame', name: 'Knuckleflames', habitat: 'bloom',
  earth: ['gingers-turmeric'], echo: 'ginger, turmeric and aromatic rhizomes',
  about: 'Knobby golden ringed rhizome hands sprawling half-emergent at the soil line, sending up two-ranked reed-like leafy canes alongside waxy honeycomb beehive and torch-ginger cones glowing with peeking florets.',
  height: [0.8, 2.3], skins: { plain: 3, banded: 2, mottled: 1 }, palettes: RICH,
  roots: { web: 2, none: 2 },
  nouns: ['ginger', 'torch', 'rhizome', 'knuckle', 'turmeric', 'cone'],
  genes: {
    spread: [0.5, 1], tipSize: [0.82, 1.28], deep: [0.35, 0.75],
    breath: [0.15, 0.45], beat: [0.1, 0.4], tempo: [0.15, 0.4], restless: [0.15, 0.5],
    run: [0.35, 0.85], ring: [0.25, 0.7], spark: [0.2, 0.55], signal: [0.18, 0.48], veins: [0.25, 0.65], shy: [0.2, 0.8],
  },
  build: buildKnuckleflame,
})

defineFamily({
  id: 'teadaisy', name: 'Teadaisies', habitat: 'meadow',
  earth: ['chamomile-tea-herbs'], echo: 'chamomile and herbal-tea plants',
  about: 'Breezy sprays of feathery foliage and fragrant quilted herb bushes crowned with clouds of luminous high-domed golden chamomile buttons framed by slightly reflexed white ray petals.',
  height: [0.4, 1.1], skins: { plain: 4, mottled: 1 }, palettes: RICH,
  roots: { web: 2, none: 2 },
  nouns: ['chamomile', 'daisy', 'sprig', 'infusion', 'tuft', 'herb'],
  genes: {
    spread: [0.5, 1], tipSize: [0.8, 1.28],
    daisies: [14, 24, 19, 'Daisies', 'tips'],
    breath: [0, 0.25], beat: [0, 0.2], restless: [0.25, 0.75], wave: [0.1, 0.45],
    spark: [0.4, 0.9], run: [0.2, 0.6], signal: [0.15, 0.4], veins: [0.15, 0.45], shy: [0.3, 1],
  },
  build: buildTeadaisy,
})

// ---------------------------------------------------------------------------
// Crops (3)
// ---------------------------------------------------------------------------

defineFamily({
  id: 'fleeceboll', name: 'Fleecebolls', habitat: 'meadow',
  earth: ['cotton-bolls'], echo: 'cotton',
  about: 'Dark woody field shrubs clad in broad three-lobed palmate leaves and five-valved split star burrs bursting into huge moonlit clouds of luminous snow-white fleece spun with glowing silk wisps.',
  height: [0.9, 2.2], skins: { plain: 4, mottled: 1 }, palettes: RICH,
  roots: { sprawl: 2, web: 2, none: 1 },
  nouns: ['boll', 'fleece', 'cotton', 'burr', 'cloud', 'tuft'],
  genes: {
    girth: [0.02, 0.044], spread: [0.5, 1], tipSize: [0.82, 1.28],
    breath: [0.15, 0.5], beat: [0, 0.2], restless: [0.15, 0.5], wave: [0.1, 0.4],
    spark: [0.25, 0.7], run: [0.15, 0.5], signal: [0.1, 0.35], veins: [0.2, 0.55], shy: [0.2, 0.8],
  },
  build: buildFleeceboll,
})

defineFamily({
  id: 'cherrybush', name: 'Cherrybushes', habitat: 'thicket',
  earth: ['coffee-tea-crops'], echo: 'coffee and tea',
  about: 'Tiered evergreen understorey shrubs with opposite wavy glossy leaves, starry snowy blossoms and tight axillary garlands of high-gloss ruby coffee cherries—half clear enough to reveal the glowing twin beans inside—or luminous pale young tea flushes.',
  height: [1.2, 3.4], skins: { plain: 3, mottled: 2 }, palettes: RICH,
  roots: { sprawl: 3, web: 2 },
  nouns: ['coffee', 'cherry', 'tea', 'flush', 'shrub', 'bough'],
  genes: {
    girth: [0.024, 0.05], spread: [0.55, 1], tipSize: [0.82, 1.28],
    breath: [0.1, 0.35], beat: [0, 0.2], restless: [0.1, 0.45], wave: [0, 0.25],
    spark: [0.35, 0.85], run: [0.2, 0.65], dots: [0.2, 0.6], signal: [0.15, 0.4], veins: [0.25, 0.6], shy: [0.2, 0.8],
  },
  build: buildCherrybush,
})

defineFamily({
  id: 'sweetcane', name: 'Sweetcanes', habitat: 'meadow',
  earth: ['sugarcane'], echo: 'sugarcane and sweet sorghum',
  about: 'Towering solid barrel-internode jointed canes encircled by glowing pale waxy node collars, alternating eye-buds and crystal sap clusters, exploding aloft into sweeping arching blade-fans and silvery feathery arrow plumes.',
  height: [2.2, 5.2], skins: { plain: 3, banded: 2, mottled: 1 }, palettes: RICH,
  roots: { web: 2, none: 3 },
  nouns: ['cane', 'stool', 'arrow', 'stalk', 'plume', 'stand'],
  genes: {
    girth: [0.022, 0.046], spread: [0.45, 0.95],
    breath: [0, 0.2], beat: [0, 0.15], restless: [0.2, 0.65], wave: [0.2, 0.6],
    run: [0.5, 1], dots: [0.2, 0.65], signal: [0.25, 0.65], train: [2, 5], sharp: [0.4, 0.9], veins: [0.3, 0.7], shy: [0.2, 0.7],
  },
  build: buildSweetcane,
})
