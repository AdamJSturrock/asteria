// Families of team meadow. See docs/CONTRACTS.md.
// Small plants in air, planted by the thousand: the silhouette has to survive detail 0.2.
import { defineFamily } from './registry.js'
import { meadowBuild } from '../parts/meadow.js'
import { grassBlades } from '../parts/meadow-grass.js'
import { reedJoints } from '../parts/meadow-reed.js'
import { fernFronds } from '../parts/meadow-fern.js'
import { mossBody } from '../parts/meadow-moss.js'
import { emberLeaves } from '../parts/meadow-ember.js'
import { puffLeaves } from '../parts/meadow-puff.js'
import { thornArmour } from '../parts/meadow-thorn.js'
import { fanCrown } from '../parts/meadow-fan.js'

defineFamily({
  id: 'glassgrass', name: 'Glassgrasses', habitat: 'meadow', echo: 'grasses and sedges',
  about: 'Tufts of glassy blades whose margins carry a line or a string of light, with culms that lift plumes, combs, coiled springs or lanterns of seed.',
  height: [0.35, 1.2], form: { tuft: 3, sedgefan: 2, screw: 2, urchin: 2, mop: 2 }, stem: { culm: 1 }, cover: { bare: 1 }, tip: { plumehead: 3, combhead: 2, coilhead: 2, cagehead: 2 }, growth: { none: 1 },
  skins: { plain: 4, banded: 2, mottled: 1 },
  genes: {
    girth: [0.004, 0.008], arms: [2, 11], spread: [0.15, 0.75], droop: [-0.2, 0.5], wander: [0.1, 0.5], lean: [0, 0.4], tipSize: [0.8, 1.3], tipCount: [0.6, 1],
    blades: [26, 80, 50, 'Blades', 'shape'], bladeWidth: [0.012, 0.032, 0.022, 'Blade width', 'shape'], arch: [0.35, 1.1, 0.7, 'Arch', 'shape'],
  },
  headSize: 0.075, build: meadowBuild(grassBlades, { gap: 1 }), nouns: ['grass', 'sedge', 'rush', 'tuft', 'quill'],
})

defineFamily({
  id: 'pipereed', name: 'Pipereeds', habitat: 'meadow', echo: 'horsetails and bamboo',
  about: 'Stems built joint by joint, a toothed sheath and a lit ring at every node, hung with whorls of needles, umbrella discs or funnels, and crowned with tiled spore cones or umbels of rays.',
  height: [0.8, 2.6], form: { grove: 3, horsetail: 3, candelabra: 2, zigzag: 2 }, stem: { pipe: 1 }, cover: { bare: 1 }, tip: { sporecone: 3, rayumbel: 2 }, growth: { none: 1 },
  skins: { plain: 3, banded: 1, mottled: 1, spotted: 1 },
  genes: { girth: [0.012, 0.022], arms: [3, 7], spread: [0.2, 0.8], droop: [-0.1, 0.5], wander: [0.1, 0.5], lean: [0, 0.4], tipSize: [0.8, 1.3], tipCount: [0.7, 1] },
  headSize: 0.04, build: meadowBuild(reedJoints, { gap: 0.6 }), nouns: ['reed', 'pipe', 'flute', 'tail', 'cane'],
})

defineFamily({
  id: 'coilfern', name: 'Coilferns', habitat: 'meadow', echo: 'ferns',
  about: 'Fronds that unroll from tight spirals, each pinna a smaller spiral of its own; grown fronds keep a curl at every tip. Pinnules are scales, little hands or fans, with spores lit beneath.',
  height: [0.4, 1.5], form: { shuttle: 4, treefern: 3, bracken: 2, sprawl: 1 }, stem: { frondstalk: 1 }, cover: { bare: 1 }, tip: { sporespike: 3, crozierhead: 1 }, growth: { none: 1 },
  skins: { plain: 4, mottled: 1, banded: 1 },
  genes: {
    girth: [0.006, 0.011], arms: [3, 8], spread: [0.1, 0.9], droop: [-0.6, 0.8], wander: [0.1, 0.5], lean: [0, 0.4], flare: [0.3, 1], tipCount: [0, 0.7], tipSize: [0.8, 1.3],
    pairs: [9, 16, 12, 'Pinna pairs', 'shape'], pinnaLength: [0.2, 0.32, 0.26, 'Pinna length', 'shape'], curlKeep: [0.12, 0.24, 0.17, 'Kept curl', 'shape'], fertility: [0.2, 0.8, 0.5, 'Fertile fronds', 'cover'],
  },
  headSize: 0.06, build: meadowBuild(fernFronds), nouns: ['fern', 'coil', 'frond', 'crozier', 'brake'],
})

defineFamily({
  id: 'cushionmoss', name: 'Cushion mosses', habitat: 'meadow', echo: 'mosses, liverworts and lichens',
  about: 'Living mounds cobbled with tiny shoots and lit specks, carpets of forking liverwort straps, lichen towers and shrublets, lifting a forest of nodding urns, pixie cups, star umbrellas and glowing knobs.',
  height: [0.12, 0.45], form: { cushion: 4, carpet: 3, tower: 2, shrublet: 2 }, stem: { seta: 1 }, cover: { bare: 1 }, tip: { urncapsule: 3, pixiecup: 2, starumbrella: 2, knobcapsule: 2 }, growth: { none: 1 },
  skins: { plain: 4, mottled: 2, spotted: 1 },
  genes: { girth: [0.004, 0.007], arms: [3, 8], spread: [0.2, 0.9], droop: [-0.3, 0.4], wander: [0.1, 0.6], tipSize: [0.8, 1.3], tipCount: [0.6, 1], dome: [0.4, 1, 0.7, 'Dome', 'shape'] },
  headSize: 0.1, build: meadowBuild(mossBody, { gap: 0.8 }), nouns: ['moss', 'cushion', 'lichen', 'wort', 'cup'],
})

defineFamily({
  id: 'emberbush', name: 'Emberbushes', habitat: 'thicket', echo: 'heathers and berry shrubs',
  about: 'Dense woody thickets of small thick leaves set in strict order, hung with clusters of berries lit like embers and pods that split into stars round glowing seeds.',
  height: [0.7, 1.8], form: { emberdome: 4, emberbroom: 2, embermat: 2, embergnarl: 2 }, stem: { bark: 1 }, cover: { bare: 1 }, tip: { emberberries: 3, splitpod: 2 }, growth: { none: 1 },
  skins: { plain: 4, mottled: 2, spotted: 1 },
  genes: { girth: [0.012, 0.022], arms: [4, 9], spread: [0.3, 0.9], droop: [-0.3, 0.4], wander: [0.3, 0.8], lean: [0, 0.5], tipSize: [0.8, 1.3], tipCount: [0.08, 0.18] },
  headSize: 0.1, build: meadowBuild(emberLeaves, { gap: 0.9, mix: true, most: d => 10 + 40 * d }), nouns: ['bush', 'heath', 'berry', 'ember', 'briar'],
})

defineFamily({
  id: 'puffbush', name: 'Puffbushes', habitat: 'thicket', echo: 'mimosa, smoke bush and bottlebrush',
  about: 'Feathery-leaved shrubs and flat-topped little trees clouded with pompoms of lit filaments, bottlebrushes that grow on as leafy tips, and hazes of furred threads.',
  height: [1, 2.4], form: { puffcanopy: 3, puffdome: 3, puffweep: 2, puffvase: 2 }, stem: { wand: 1 }, cover: { bare: 1 }, tip: { pompom: 3, bottlebrush: 2, smokecloud: 2 }, growth: { none: 1 },
  skins: { plain: 4, mottled: 1, banded: 1 },
  genes: { girth: [0.01, 0.018], arms: [4, 9], spread: [0.3, 0.9], droop: [-0.3, 0.4], wander: [0.2, 0.7], lean: [0, 0.5], tipSize: [0.9, 1.4], tipCount: [0.55, 0.9] },
  headSize: 0.13, build: meadowBuild(puffLeaves, { gap: 0.7, mix: true, most: d => 10 + 64 * d }), nouns: ['puff', 'bush', 'brush', 'smoke', 'plume'],
})

defineFamily({
  id: 'thornknot', name: 'Thornknots', habitat: 'thicket', echo: 'brambles and crown of thorns',
  about: 'Canes that arch and root at their tips, weave into hollow cages or twist into ropes, armed with grand thorns; the flowers grow inside on short shoots and glow out between the canes.',
  height: [0.9, 2.2], form: { bramble: 3, thorncage: 3, thornrope: 2, thornmat: 2 }, stem: { cane: 1 }, cover: { bare: 1 }, tip: { thornrose: 3, thornlantern: 2, thorncorona: 2 }, growth: { none: 1 },
  skins: { plain: 4, mottled: 1, banded: 1, spotted: 1 },
  genes: { girth: [0.016, 0.026], arms: [5, 10], spread: [0.3, 0.9], droop: [-0.3, 0.6], wander: [0.2, 0.7], tipSize: [0.85, 1.3], tipCount: [0.7, 1] },
  headSize: 0.085, build: meadowBuild(thornArmour, { gap: 1 }), nouns: ['thorn', 'knot', 'briar', 'cage', 'bramble'],
})

defineFamily({
  id: 'fanleaf', name: 'Fanleaves', habitat: 'thicket', echo: 'gunnera, hostas and caladiums',
  about: 'A few enormous leaves on stout grooved stalks: palmate, heart, arrow or shield blades, ribbed and quilted, some cut through with real holes, some glazed with lit windows between their veins.',
  height: [0.8, 2.4], form: { fanrosette: 3, fangiant: 2, fanpeltate: 2, fanclump: 2 }, stem: { petiole: 1 }, cover: { bare: 1 }, tip: { heartleaf: 3, palmleaf: 3, arrowleaf: 2, shieldleaf: 2 }, growth: { none: 1 },
  skins: { plain: 4, mottled: 1, spotted: 1 },
  genes: { girth: [0.012, 0.022], arms: [4, 9], spread: [0.3, 0.9], droop: [-0.2, 0.5], wander: [0.1, 0.5], tipSize: [0.85, 1.2], tipCount: [1, 1] },
  headSize: 0.5, build: meadowBuild(fanCrown, { gap: 0.25 }), nouns: ['leaf', 'fan', 'shield', 'ear', 'frond'],
})
