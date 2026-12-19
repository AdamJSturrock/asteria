// Families of team orders2: the rosid orders, and a few of their neighbours, as they grew somewhere else. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { fractalhead } from '../parts/orders2-head.js'
import { gourdling } from '../parts/orders2-vine.js'
import { podrattle } from '../parts/orders2-pod.js'
import { maw } from '../parts/orders2-maw.js'
import { catkinwood, trunkfruit } from '../parts/orders2-tree.js'
import { fanwood, wheelwood, wingseed } from '../parts/orders2-canopy.js'
import { cranebill } from '../parts/orders2-beak.js'

defineFamily({
  id: 'fractalhead', name: 'Fractalheads', habitat: 'meadow', echo: 'romanesco and cauliflower',
  about: 'Every head is made of smaller heads, and those of smaller ones again, all wound on the same golden spiral. The head beats like one animal, and light runs round its spirals.',
  height: [0.5, 1.6], skins: { plain: 6, mottled: 1, marbled: 1 }, nouns: ['head', 'spire', 'whorl', 'cone', 'helix', 'curd'],
  genes: { cone: [0.45, 1, 0.75, 'Pointed', 'shape'], heads: [4, 13, 8, 'Heads', 'shape'], florets: [0.75, 1.1, 1, 'Florets', 'tips'], breath: [0.1, 0.5], beat: [0.1, 0.4], tempo: [0.12, 0.35], ring: [0.5, 1], signal: [0.15, 0.45], train: [1, 3], sharp: [0.4, 0.9], spark: [0, 0.3], run: [0, 0.4], shy: [0.3, 1.2], restless: [0, 0.1], wave: [0, 0.3], veins: [0.2, 0.6] },
  build: fractalhead,
})

defineFamily({
  id: 'gourdling', name: 'Gourdlings', habitat: 'thicket', echo: 'gourds, squashes and luffas',
  about: 'Vines that crawl, loop and rope themselves into posts, carrying gourds of every build. The gourds keep a heartbeat, and the ripest split along their seams and show a lit core.',
  height: [0.8, 2.4], skins: { plain: 4, mottled: 2, spotted: 1, banded: 1 }, nouns: ['gourd', 'vine', 'calabash', 'squash', 'creeper', 'lantern'],
  genes: { girth: [0.008, 0.015], vines: [3, 7, 5, 'Vines', 'shape'], gourds: [4, 14, 8, 'Gourds', 'tips'], fruit: [0.3, 0.55, 0.4, 'Fruiting', 'tips'], split: [0.1, 0.45, 0.25, 'Split open', 'tips'], leafy: [0.7, 1.3, 1, 'Leafiness', 'cover'], leafSize: [0.09, 0.15, 0.12, 'Leaf size', 'cover'],
    throb: [0.2, 0.6], tempo: [0.3, 0.8], restless: [0.4, 1.2], run: [0.3, 0.8], train: [2, 5], signal: [0.2, 0.6], breath: [0, 0.3], beat: [0, 0], spark: [0, 0.4], veins: [0.2, 0.6], shy: [0, 1], wave: [0, 0.2] },
  build: gourdling,
})

defineFamily({
  id: 'podrattle', name: 'Podrattles', habitat: 'thicket', echo: 'beans, locusts and screwbeans',
  about: 'The pods are the animal: clear, curled and twisted, the seeds lit inside them. They shake when anything passes, and the ripest have sprung open into a pair of helices.',
  height: [0.8, 3], skins: { plain: 5, mottled: 1, banded: 1 }, nouns: ['pod', 'rattle', 'bean', 'locust', 'coil', 'screw'],
  genes: { girth: [0.02, 0.04], pods: [10, 28, 18, 'Pods', 'tips'], podLength: [0.14, 0.3, 0.2, 'Pod length', 'tips'], podWidth: [0.09, 0.16, 0.12, 'Pod width', 'tips'], sprung: [0.1, 0.4, 0.2, 'Sprung', 'tips'], leafy: [0.6, 1.2, 0.9, 'Leafiness', 'cover'], leafSize: [0.12, 0.2, 0.16, 'Leaf size', 'cover'],
    restless: [0.6, 1.4], dots: [0.4, 1], spark: [0.2, 0.6], signal: [0.4, 1], train: [2, 5], sharp: [0.5, 1], run: [0, 0.3], beat: [0, 0.25], tempo: [0.4, 1], breath: [0, 0.2], shy: [0.6, 1.6], veins: [0.1, 0.4], wave: [0, 0.3] },
  build: podrattle,
})

defineFamily({
  id: 'maw', name: 'Maws', habitat: 'rot', echo: 'rafflesias and corpse flowers',
  about: 'No stem, no leaf: it lives inside a root and comes up as one enormous warted bloom round a deep bowl of lit spikes. Its lobes heave in turn, slowly, and its next buds sit beside it like cabbages carved from leather.',
  height: [0.7, 2.2], skins: { plain: 4, mottled: 3, spotted: 1 }, nouns: ['maw', 'bowl', 'gape', 'corpse', 'hood', 'pit'],
  genes: { beat: [0.2, 0.5], tempo: [0.06, 0.18], wave: [0.4, 1], ring: [0.3, 0.8], signal: [0.08, 0.25], throb: [0, 0.35], breath: [0.2, 0.6], restless: [0, 0.2], shy: [1, 2], run: [0, 0.3], spark: [0, 0.3], veins: [0.2, 0.5], sharp: [0.2, 0.6], train: [1, 2] },
  build: maw,
})

defineFamily({
  id: 'trunkfruit', name: 'Trunkfruits', habitat: 'canopy', echo: 'cacao, jackfruit and cannonball trees',
  about: 'A swollen cask of a trunk that flowers and fruits straight off its bark: ridged pods, studded jacks, cannonballs on cords. The fruit beat like hearts hung on the tree.',
  height: [3, 8], skins: { plain: 4, mottled: 2, spotted: 1 }, nouns: ['cask', 'trunk', 'pod', 'jack', 'fruit', 'drum'],
  genes: { girth: [0.05, 0.085], lean: [0, 0.5], fruits: [5, 14, 9, 'Fruit', 'tips'], fruitSize: [0.14, 0.22, 0.17, 'Fruit size', 'tips'], leafSize: [0.12, 0.2, 0.16, 'Leaf size', 'cover'],
    throb: [0.25, 0.6], tempo: [0.25, 0.6], breath: [0.2, 0.6], run: [0.2, 0.6], spark: [0, 0.3], veins: [0.2, 0.5], restless: [0, 0.2], signal: [0.2, 0.5], train: [1.5, 3], shy: [0, 0.8], beat: [0, 0.2], wave: [0, 0.2] },
  build: trunkfruit,
})

defineFamily({
  id: 'catkinwood', name: 'Catkinwoods', habitat: 'canopy', echo: 'birches and hazels',
  about: 'Pale banded trunks that weep, fan or corkscrew, and pour from every fine twig a curtain of swinging tassels. Each tassel lets fall a thin stream of lit dust.',
  height: [3, 9], skins: { plain: 6, mottled: 1 }, nouns: ['catkin', 'tassel', 'birch', 'hazel', 'veil', 'dustwood'],
  genes: { girth: [0.012, 0.024], lean: [0, 0.6], tassels: [0.7, 1.3, 1, 'Tassels', 'cover'],
    restless: [0.15, 0.5], run: [0.4, 0.9], dots: [0.3, 0.8], spark: [0.3, 0.8], signal: [0.3, 0.7], train: [3, 7], sharp: [0.5, 1], veins: [0.1, 0.4], breath: [0, 0.2], wave: [0, 0.3], shy: [0, 0.6], beat: [0, 0.15], tempo: [0.2, 0.5] },
  build: catkinwood,
})

defineFamily({
  id: 'wingseed', name: 'Wingseeds', habitat: 'canopy', echo: 'maples, sycamores and winged dipterocarps',
  about: 'It never grows a leaf. Its crown is hung with bunches of glassy veined wings, in pairs and in three- to five-bladed propellers, and they turn and shiver all day.',
  height: [3, 9], skins: { plain: 5, mottled: 1, banded: 1 }, nouns: ['wing', 'key', 'rotor', 'propeller', 'maple', 'glide'],
  genes: { girth: [0.03, 0.05], lean: [0, 0.4], bunches: [0.7, 1.3, 1, 'Bunches', 'cover'], wingSize: [0.07, 0.11, 0.09, 'Wing size', 'cover'],
    restless: [0.5, 1.2], veins: [0.4, 0.9], run: [0.3, 0.7], ring: [0, 0.5], spark: [0.1, 0.4], signal: [0.2, 0.6], train: [2, 4], wave: [0, 0.3], shy: [0, 0.8], breath: [0, 0.2], beat: [0, 0.15], tempo: [0.2, 0.5] },
  build: wingseed,
})

defineFamily({
  id: 'fanwood', name: 'Fanwoods', habitat: 'canopy', echo: 'ginkgo',
  about: 'Old arms studded with knobbed spurs, each spur holding a few pleated fans of gold tissue. The fans fold and open slowly in time, and the oldest limbs grow stalactites of wood.',
  height: [3, 10], skins: { plain: 5, mottled: 1 }, nouns: ['fan', 'spur', 'gold', 'ginkgo', 'pleat', 'maiden'],
  genes: { girth: [0.025, 0.045], lean: [0, 0.4], spurs: [0.7, 1.3, 1, 'Spurs', 'cover'], fanSize: [0.06, 0.095, 0.075, 'Fan size', 'cover'],
    beat: [0.2, 0.5], tempo: [0.1, 0.25], wave: [0.2, 0.6], ring: [0.2, 0.6], run: [0.2, 0.6], veins: [0.3, 0.7], restless: [0.1, 0.4], signal: [0.15, 0.4], spark: [0, 0.2], shy: [0, 1], breath: [0, 0.2] },
  build: fanwood,
})

defineFamily({
  id: 'wheelwood', name: 'Wheelwoods', habitat: 'canopy', echo: 'wheel trees',
  about: 'Candelabra arms, pagoda whorls or a spiral of spurs, each ending in a stack of spoked wheels. Every wheel is a flower without petals, and light chases round its rim as if it were turning.',
  height: [3, 8], skins: { plain: 5, banded: 1 }, nouns: ['wheel', 'candle', 'spoke', 'whorl', 'pagoda', 'rim'],
  genes: { girth: [0.03, 0.05], lean: [0, 0.3], wheel: [0.07, 0.11, 0.09, 'Wheel size', 'tips'],
    ring: [0.6, 1], wave: [0.4, 1], signal: [0.3, 0.8], train: [1, 2], sharp: [0.4, 0.9], spark: [0, 0.2], restless: [0, 0.2], breath: [0, 0.3], run: [0, 0.3], veins: [0.2, 0.5], shy: [0, 1], beat: [0, 0.2], tempo: [0.2, 0.5] },
  build: wheelwood,
})

defineFamily({
  id: 'cranebill', name: 'Cranebills', habitat: 'meadow', echo: 'cranesbills and storksbills',
  about: 'Wiry stems fork in pairs over a rosette of cut leaves, and every fork ends in a flower or a long beak. Ripe beaks split, their five awns roll into springs, and the springs fling their lit seeds: a few are always in the air.',
  height: [0.4, 1.4], skins: { plain: 5, mottled: 1, banded: 1 }, nouns: ['beak', 'bill', 'spring', 'crane', 'stork', 'sling'],
  genes: { leaves: [5, 10, 7, 'Leaves', 'cover'], leafSize: [0.1, 0.16, 0.13, 'Leaf size', 'cover'], beak: [0.2, 0.34, 0.26, 'Beak length', 'tips'], flung: [0, 4, 2, 'In the air', 'tips'],
    restless: [0.3, 0.8], dots: [0.4, 1], spark: [0.3, 0.8], signal: [0.4, 1], train: [2, 5], sharp: [0.6, 1], wave: [0, 0.4], beat: [0, 0.3], tempo: [0.3, 0.8], run: [0, 0.3], shy: [0.2, 1.2], veins: [0.2, 0.5], breath: [0, 0.2] },
  build: cranebill,
})
