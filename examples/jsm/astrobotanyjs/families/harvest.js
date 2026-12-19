// Families of team harvest: plants people grow and keep, answered by aliens. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { grainfield } from '../parts/harvest-grain.js'
import { orchardball } from '../parts/harvest-orchard.js'
import { vinerow } from '../parts/harvest-vine.js'
import { gourdfield } from '../parts/harvest-gourd.js'
import { rootcrop } from '../parts/harvest-root.js'
import { hedgewall } from '../parts/harvest-hedge.js'
import { bamboogrove } from '../parts/harvest-bamboo.js'
import { herbpot } from '../parts/harvest-herb.js'
import { PALETTES } from '../core/palette.js'

// Kept plants are bred for colour: leave out the near-grey palettes.
const RICH = Object.keys(PALETTES).filter(k => !['Pearl moth', 'Ink and milk', 'Glacier vein', 'Jade smoke', 'Dust lily'].includes(k))

defineFamily({
  id: 'grainfield', poster: 63, name: 'Grainfields', habitat: 'meadow', echo: 'wheat, rice, maize and sorghum',
  about: 'A patch of tall stalks bowed under heavy ears that light from inside at dusk: spirals, strings of beads, plumes, pagodas, towers of kernels. When the wind crosses, the whole patch bends at once.',
  height: [0.8, 2.6], skins: { plain: 4, banded: 1, mottled: 1 }, palettes: RICH, nouns: ['grain', 'sheaf', 'ear', 'field', 'harvest', 'stook'],
  genes: { arms: [12, 40, 24, 'Stalks', 'shape'], spread: [0.2, 1], lean: [0, 0.8], nod: [0, 1, 0.5, 'Nod', 'shape'], girth: [0.005, 0.009, 0.007, 'Stalk width', 'shape'], tipSize: [0.8, 1.25], run: [0.5, 1], signal: [0.15, 0.45], train: [1.2, 3], sharp: [0.2, 0.7], spark: [0, 0.4], restless: [0, 0.2], shy: [0.2, 0.8], wave: [0, 0.3], breath: [0, 0], beat: [0, 0], throb: [0, 0], ring: [0, 0], dots: [0, 0.3], veins: [0.2, 0.6] },
  build: grainfield,
})

defineFamily({
  id: 'orchardball', poster: 13, name: 'Orchardballs', habitat: 'canopy', echo: 'apple, citrus and olive trees',
  about: 'Small round trees on braided trunks, so heavy with fruit the branches bow: blushed and speckled, clear with lit seeds, segmented and glowing under the peel, or wrapped in paper lanterns. What falls takes root where it lands.',
  height: [1.6, 5], skins: { plain: 3, mottled: 2, banded: 1 }, palettes: RICH, nouns: ['orchard', 'pippin', 'grove', 'bough', 'windfall', 'fruit'],
  genes: { girth: [0.035, 0.06], arms: [3, 6], spread: [0.2, 1], lean: [0, 1], coverDensity: [0.4, 1.2], tipSize: [0.8, 1.3], fruit: [8, 28, 16, 'Fruit', 'tips'], spark: [0.3, 0.8], run: [0, 0.4], signal: [0.1, 0.3], restless: [0, 0.15], breath: [0, 0.25], beat: [0, 0], throb: [0, 0], ring: [0, 0], dots: [0, 0], wave: [0, 0], shy: [0, 0.5], veins: [0.1, 0.4] },
  build: orchardball,
})

defineFamily({
  id: 'vinerow', poster: 18, name: 'Vinerows', habitat: 'thicket', echo: 'grapes, kiwi and hops',
  about: 'Old vines trained on posts and wires, arches, hop poles or a roof of beams. The cordons wind along the wires, the tendrils feel for the next one, and the bunches hang below lit like lamps.',
  height: [1.6, 3.2], skins: { plain: 3, mottled: 2, banded: 1 }, palettes: RICH, nouns: ['vine', 'trellis', 'arbour', 'bine', 'pergola', 'row'],
  genes: { girth: [0.018, 0.03, 0.024, 'Trunk width', 'shape'], spread: [0.3, 1], fruit: [8, 22, 14, 'Bunches', 'tips'], tipSize: [0.8, 1.25], restless: [0.5, 1.3], shy: [0.3, 1], run: [0.3, 0.8], signal: [0.15, 0.4], train: [1.5, 3.5], dots: [0, 0.5], spark: [0, 0.5], breath: [0, 0], beat: [0, 0], throb: [0, 0], ring: [0, 0], wave: [0, 0], veins: [0.3, 0.7] },
  build: vinerow,
})

defineFamily({
  id: 'gourdfield', poster: 22, name: 'Gourdfields', habitat: 'meadow', echo: 'pumpkins, melons and squash',
  about: 'One crown sends runners out over the ground in every direction. Great crinkled leaves stand up on stalks like umbrellas, and in their shade the fruit swells, ribbed or netted or striped, until some of it splits and the lit flesh shows.',
  height: [0.5, 1.3], skins: { plain: 3, mottled: 2, spotted: 1 }, palettes: RICH, nouns: ['gourd', 'patch', 'pumpkin', 'squash', 'melon', 'calabash'],
  genes: { arms: [3, 6, 4, 'Runners', 'shape'], spread: [0.3, 1], wander: [0.2, 0.8], girth: [0.016, 0.026, 0.02, 'Runner width', 'shape'], fruit: [3, 8, 5, 'Fruit', 'tips'], cracked: [0, 0.4, 0.2, 'Split fruit', 'tips'], leafSize: [0.8, 1.2, 1, 'Leaf size', 'cover'], tipSize: [0.8, 1.25], breath: [0.2, 0.6], run: [0.5, 1], signal: [0.1, 0.35], train: [1, 2.5], sharp: [0.3, 0.8], restless: [0, 0.3], shy: [0.4, 1.4], veins: [0.4, 0.9], throb: [0, 0.3], beat: [0, 0], ring: [0, 0], spark: [0, 0], dots: [0, 0.4], wave: [0, 0] },
  build: gourdfield,
})

defineFamily({
  id: 'rootcrop', poster: 13, name: 'Rootcrops', habitat: 'meadow', echo: 'carrots, beets, radishes and onions',
  about: 'A bed of leafy tops whose real body is underground: ringed, banded or corkscrewed, swollen and lit from inside. A few have been pulled and lie beside the glowing holes they left, root hairs curled under them like legs.',
  height: [0.35, 0.9], skins: { plain: 4, mottled: 1, spotted: 1 }, palettes: RICH, nouns: ['root', 'bed', 'tuber', 'bulb', 'taproot', 'crop'],
  genes: { arms: [5, 14, 9, 'Plants', 'shape'], spread: [0.4, 1], deep: [0.6, 1.2], breath: [0.3, 0.8], tempo: [0.1, 0.3], run: [0.4, 0.9], signal: [-0.4, -0.15], train: [1, 2.5], sharp: [0.3, 0.8], restless: [0, 0.3], shy: [0.8, 2], veins: [0.4, 0.9], spark: [0, 0.3], beat: [0, 0], throb: [0, 0], ring: [0, 0], dots: [0, 0.3], wave: [0, 0] },
  build: rootcrop,
})

defineFamily({
  id: 'hedgewall', poster: 18, name: 'Hedgewalls', habitat: 'thicket', echo: 'box, yew and privet',
  about: 'Dense clipped growth kept in shapes: waved and crenellated walls with windows, gateways, spirals, stacked balls, rings that turn inside rings, knots. Tiny packed leaves, lit buds in the cut faces, and the whole hedge breathing, very slowly.',
  height: [1.2, 3.2], skins: { plain: 1 }, palettes: RICH, nouns: ['hedge', 'topiary', 'wall', 'box', 'yew', 'knot'],
  genes: { spread: [0.3, 1], coverDensity: [0.7, 1.3], buds: [70, 200, 130, 'Lit buds', 'tips'], breath: [0.2, 0.6], tempo: [0.06, 0.18], spark: [0.4, 1], signal: [0.1, 0.3], run: [0, 0.3], shy: [0.3, 1], restless: [0, 0], beat: [0, 0], throb: [0, 0], ring: [0, 0], dots: [0, 0], wave: [0, 0], veins: [0, 0.2] },
  build: hedgewall,
})

defineFamily({
  id: 'bamboogrove', poster: 10, name: 'Bamboogroves', habitat: 'canopy', echo: 'bamboo',
  about: 'Tall jointed culms, round or square, swollen or zigzag, some clear enough to show the lit pith inside. Papery sheaths wrap the young joints, sprays of narrow leaves hang from the old ones, light climbs from ring to ring, and new shoots push up at the foot like spears.',
  height: [3, 9], skins: { plain: 4, banded: 1, mottled: 1 }, palettes: RICH, nouns: ['bamboo', 'grove', 'culm', 'cane', 'stand', 'reed'],
  genes: { arms: [8, 26, 16, 'Culms', 'shape'], girth: [0.006, 0.012, 0.009, 'Culm width', 'shape'], spread: [0.3, 1], lean: [0, 0.8], run: [0.6, 1], signal: [0.3, 0.7], train: [2, 5], sharp: [0.5, 1], dots: [0, 0.4], spark: [0, 0], restless: [0, 0.2], breath: [0, 0], beat: [0, 0], throb: [0, 0], ring: [0, 0], wave: [0, 0], shy: [0, 0.5], veins: [0.2, 0.5] },
  build: bamboogrove,
})

defineFamily({
  id: 'herbpot', poster: 11, name: 'Herbclumps', habitat: 'meadow', echo: 'mint, basil, lavender and rosemary',
  about: 'Small fragrant clumps rooted straight in the soil, with dark earth or velvety moss at their feet. Square stems, leaves in pairs or stars, spikes of tiny lit flowers. Brush past and they flinch, and every flower flickers at once.',
  height: [0.3, 0.8], skins: { plain: 4, mottled: 1 }, palettes: RICH, nouns: ['herb', 'clump', 'sprig', 'mint', 'thyme', 'posy'],
  genes: { spread: [0.3, 1], restless: [0.1, 0.4], spark: [0.3, 0.8], dots: [0, 0.4], run: [0.3, 0.7], signal: [0.2, 0.5], shy: [0.5, 1.5], veins: [0.2, 0.5], breath: [0, 0], beat: [0, 0], throb: [0, 0], ring: [0, 0], wave: [0, 0] },
  build: herbpot,
})
