// Families of team orders3: the asterid orders, parasites and oddities. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { lanternhusk } from '../parts/orders3-husk.js'
import { cloudhead, coilspray, pinwheel } from '../parts/orders3-bloom.js'
import { carrionstar, combhead, strapling } from '../parts/orders3-dry.js'
import { parasite } from '../parts/orders3-sky.js'
import { spiralhead, umbelcage } from '../parts/orders3-head.js'

defineFamily({
  id: 'lanternhusk', poster: 3, name: 'Lanternhusks', habitat: 'thicket', echo: 'lantern fruit and nightshades',
  about: 'Every fruit grows inside a paper lantern that breathes. The oldest lanterns rot down to a lace of veins, and the fruit inside them is lit.',
  height: [0.9, 2.6], skins: { plain: 4, mottled: 2, banded: 1 }, roots: { none: 3, sprawl: 1 }, nouns: ['lantern', 'husk', 'cage', 'bell', 'paper'],
  genes: { girth: [0.008, 0.015], arms: [3, 7], tiers: [2, 3], husk: [0.05, 0.085, 0.065, 'Lantern size', 'tips'], ripe: [0.3, 1, 0.6, 'Ripeness', 'tips'], rot: [0.1, 0.8, 0.4, 'Rotted to lace', 'tips'], leafSize: [0.1, 0.17, 0.13, 'Leaf size', 'cover'], coverDensity: [0.3, 1],
    beat: [0.15, 0.45], tempo: [0.12, 0.3], spark: [0.2, 0.8], run: [0, 0.3], restless: [0, 0.2], shy: [0.3, 1], breath: [0, 0], throb: [0, 0], veins: [0, 0.3] },
  build: lanternhusk,
})

defineFamily({
  id: 'pinwheel', poster: 5, name: 'Pinwheels', habitat: 'bloom', echo: 'gentians and periwinkles',
  about: 'Buds wound tight as drills open into twisted trumpets, each lobe overlapping the next like the vanes of a pinwheel. A ring of lit hairs stands in every throat, and light chases round the lobes.',
  height: [0.4, 1.4], skins: { plain: 4, mottled: 1, spotted: 1 }, nouns: ['pinwheel', 'trumpet', 'gentian', 'whorl', 'vane'],
  genes: { girth: [0.008, 0.014], arms: [3, 8], bloom: [0.1, 0.15, 0.12, 'Flower size', 'tips'], leafSize: [0.09, 0.15, 0.12, 'Leaf size', 'cover'], coverDensity: [0.5, 1.1],
    ring: [0.5, 1], signal: [0.3, 0.9], sharp: [0.3, 0.8], wave: [0, 0.4], beat: [0, 0.3], tempo: [0.15, 0.4], restless: [0, 0.15], breath: [0, 0], throb: [0, 0], run: [0, 0.3], shy: [0.2, 0.9] },
  build: pinwheel,
})

defineFamily({
  id: 'carrionstar', poster: 4, name: 'Carrionstars', habitat: 'dryland', echo: 'carrion flowers',
  about: 'Fat toothed stems keep the water. The flowers are laid out on the ground beside them: wrinkled, ringed and hairy stars as wide as the plant is tall, which breathe and beat like something lying in the sun.',
  height: [0.3, 1.1], skins: { plain: 3, mottled: 2, marbled: 1 }, roots: { none: 3, sprawl: 1 }, nouns: ['star', 'carrion', 'starfish', 'hide', 'lure'],
  genes: { girth: [0.06, 0.1], arms: [4, 9], star: [0.42, 0.65, 0.52, 'Star size', 'tips'], stars: [1, 4, 2, 'Stars', 'tips'],
    throb: [0.3, 0.8], tempo: [0.1, 0.3], breath: [0.2, 0.6], spark: [0.3, 0.8], wave: [0.3, 0.8], ring: [0, 0.5], restless: [0.2, 0.6], shy: [-0.5, 0.3], beat: [0, 0.2], run: [0, 0.3], veins: [0, 0.3] },
  build: carrionstar,
})

defineFamily({
  id: 'parasite', poster: 6, name: 'Cradles', habitat: 'sky', echo: 'mistletoe',
  about: 'Round as planets and made of nothing but forks, each ball grips a dying tree and drinks from it. Lit strands run under the dead bark into the grip, and the clear berries in every fork shine with the stolen sap.',
  height: [3, 7], skins: { plain: 1 }, roots: { none: 1 }, nouns: ['cradle', 'nest', 'orb', 'witch', 'thief'],
  genes: { girth: [0.025, 0.045], ball: [0.08, 0.14, 0.11, 'Ball size', 'tips'], balls: [1, 5, 3, 'Balls', 'tips'],
    throb: [0.3, 0.7], tempo: [0.15, 0.35], run: [0.5, 1], signal: [0.2, 0.6], train: [2, 5], spark: [0, 0.4], dots: [0, 0.5], restless: [0, 0], breath: [0, 0], beat: [0, 0], shy: [0, 0.4], wave: [0, 0], veins: [0, 0] },
  build: parasite,
})

defineFamily({
  id: 'umbelcage', poster: 3, name: 'Umbelcages', habitat: 'meadow', echo: 'carrots and giant hogweed',
  about: 'Each ribbed cane ends in a firework: rays that end in rays that end in lit florets. When it seeds, the whole umbel curls shut into a cage and keeps its glowing seeds inside.',
  height: [1.2, 4], skins: { plain: 3, mottled: 1 }, roots: { none: 3, sprawl: 1 }, nouns: ['umbel', 'cage', 'firework', 'parasol', 'nest'],
  genes: { girth: [0.009, 0.016], umbel: [0.1, 0.16, 0.13, 'Umbel size', 'tips'], coverDensity: [0.5, 1],
    dots: [0.4, 1], run: [0.3, 0.8], signal: [0.4, 1], train: [2, 5], spark: [0, 0.5], sharp: [0.4, 0.9], beat: [0, 0.3], tempo: [0.1, 0.3], restless: [0, 0.2], breath: [0, 0], throb: [0, 0], shy: [0, 0.6], veins: [0, 0.2] },
  build: umbelcage,
})

defineFamily({
  id: 'spiralhead', poster: 2, name: 'Spiralheads', habitat: 'meadow', echo: 'sunflowers and thistles',
  about: 'Great heads packed with florets by the golden angle, so two families of spirals turn against each other. A lit ring of open florets moves out across the disc as it ripens; heads may dome, sink, saddle or grow double.',
  height: [0.6, 3.2], skins: { plain: 3, mottled: 1, banded: 1 }, roots: { none: 1 }, nouns: ['wheel', 'disc', 'spiral', 'sun', 'head'],
  genes: { girth: [0.012, 0.02], head: [0.13, 0.2, 0.16, 'Head size', 'tips'], leafSize: [0.2, 0.3, 0.25, 'Leaf size', 'cover'], coverDensity: [0.7, 1.3],
    run: [0.5, 1], ring: [0.3, 0.8], signal: [0.15, 0.5], train: [2, 6], sharp: [0.3, 0.8], spark: [0, 0.3], dots: [0, 0.3], breath: [0, 0.3], beat: [0, 0.15], tempo: [0.1, 0.3], restless: [0, 0.1], throb: [0, 0], shy: [0.3, 1.2], veins: [0, 0.2] },
  build: spiralhead,
})

defineFamily({
  id: 'coilspray', poster: 2, name: 'Coilsprays', habitat: 'bloom', echo: 'borages and forget-me-nots',
  about: 'Every stem ends in a scorpion tail wound tight with buds. It unrolls one flower at a time, pink buds turning blue as they open, and the tails sway and search by themselves.',
  height: [0.4, 1.6], skins: { plain: 4, mottled: 1 }, roots: { none: 1 }, nouns: ['coil', 'tail', 'scorpion', 'fiddle', 'curl'],
  genes: { girth: [0.008, 0.014], coilLength: [0.32, 0.5, 0.4, 'Coil length', 'tips'], leafSize: [0.12, 0.2, 0.16, 'Leaf size', 'cover'], coverDensity: [0.6, 1.2],
    restless: [0.4, 1.2], wave: [0.2, 0.7], dots: [0.3, 0.8], signal: [0.3, 0.8], tempo: [0.2, 0.5], beat: [0, 0.3], shy: [0.5, 1.5], breath: [0, 0], throb: [0, 0], run: [0, 0.4], spark: [0, 0.3], veins: [0, 0.2] },
  build: coilspray,
})

defineFamily({
  id: 'cloudhead', poster: 3, name: 'Cloudheads', habitat: 'thicket', echo: 'hydrangeas',
  about: 'Clouds of four-lobed florets gather round small, tight hearts of lit beads. In some the florets hang loose on stalks as fine as hair and drift around the heart by themselves; across one head the colour wanders between two hues.',
  height: [0.8, 2.6], skins: { plain: 4, mottled: 1 }, roots: { none: 3, sprawl: 1 }, nouns: ['cloud', 'mop', 'puff', 'bouquet', 'swarm'],
  genes: { girth: [0.01, 0.018], arms: [3, 7], head: [0.2, 0.3, 0.25, 'Head size', 'tips'], leafSize: [0.12, 0.2, 0.16, 'Leaf size', 'cover'], coverDensity: [0.6, 1.2],
    restless: [0.4, 1], breath: [0.2, 0.5], beat: [0, 0.3], spark: [0.3, 0.9], tempo: [0.15, 0.4], run: [0, 0.4], ring: [0, 0], throb: [0, 0], wave: [0, 0.3], shy: [0.3, 1], veins: [0, 0.2] },
  build: cloudhead,
})

defineFamily({
  id: 'combhead', poster: 3, name: 'Combheads', habitat: 'dryland', echo: 'teasels',
  about: 'Prickled candelabras topped with armoured combs of hooked scales. A band of open florets lights each comb and climbs it as the season goes, and long spined whips curl up round its foot. Leaf pairs fuse into cups that hold water.',
  height: [0.9, 2.6], skins: { plain: 3, banded: 1 }, roots: { none: 3, sprawl: 1 }, nouns: ['comb', 'teasel', 'mace', 'brush', 'whip'],
  genes: { girth: [0.008, 0.013], comb: [0.055, 0.08, 0.065, 'Comb size', 'tips'],
    run: [0.6, 1], signal: [0.2, 0.6], train: [1, 3], sharp: [0.5, 1], ring: [0, 0.4], restless: [0, 0.25], breath: [0, 0], throb: [0, 0], beat: [0, 0.1], spark: [0, 0.2], dots: [0, 0.2], tempo: [0.1, 0.3], shy: [0, 0.5], veins: [0, 0.2] },
  build: combhead,
})

defineFamily({
  id: 'strapling', poster: 3, name: 'Straplings', habitat: 'dryland', echo: 'welwitschia',
  about: 'A cracked woody saucer that has only ever made two leaves. They never stop growing, and tear lengthwise into ribbons metres long that curl, twist and sometimes rise and stream as if they were under water. Cones of light stand on forked stalks at the rim.',
  height: [0.5, 1.4], skins: { plain: 1 }, roots: { none: 1 }, nouns: ['strap', 'ribbon', 'saucer', 'tangle', 'elder'],
  genes: { saucer: [0.35, 0.5, 0.42, 'Saucer size', 'shape'], ribbons: [6, 14, 10, 'Ribbons per leaf', 'cover'], reach: [1.4, 2.4, 1.9, 'Leaf length', 'cover'], cone: [0.07, 0.1, 0.085, 'Cone size', 'tips'],
    restless: [0.3, 1], wave: [0.2, 0.6], tempo: [0.1, 0.25], run: [0.3, 0.8], signal: [0.15, 0.4], spark: [0.3, 0.8], breath: [0, 0], throb: [0, 0], beat: [0, 0], shy: [0, 0.5], veins: [0, 0.3] },
  build: strapling,
})
