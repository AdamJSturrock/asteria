// Families of team reef. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { ORGANS } from '../parts/organs.js'
import { everyTip } from '../parts/reef.js'

/** Small reef heads may sit on every bud, larger reef heads on the prominent tips; heads from other families are placed the stock way. */
const SMALL = new Set(['axial', 'fanBud', 'driftKnob']), OURS = new Set(['osculum', 'pillarCrown', 'featherCrown', 'plate'])
/** Stock skeleton, body, cover and growth, then heads sized to their own branches. */
const colony = (size = 1) => (ctx, m) => {
  const sk = stock.skeleton(ctx), tip = ctx.genome.tip; stock.stem(ctx, m, sk); stock.cover(ctx, m, sk); stock.growth(ctx, m, sk)
  if (SMALL.has(tip)) everyTip(ctx, m, { ...sk, tips: sk.buds ?? sk.tips }, ORGANS[tip], { size })
  else if (OURS.has(tip)) everyTip(ctx, m, { ...sk, tips: sk.tips.slice(0, sk.buds ? 16 : 60) }, ORGANS[tip], { size })
  else stock.heads({ ...ctx, family: { ...ctx.family, headSize: Math.max(0.18, ctx.family.headSize) } }, m, sk)
}

defineFamily({
  id: 'staghorn', name: 'Staghorns', habitat: 'reef', echo: 'staghorn and table corals', water: true,
  about: 'Blunt antlers of lime crowded with little cups. The growing ends go pale and light up, each ringed with living fingers.',
  height: [0.4, 2.2], form: { antlerBush: 4, tableTop: 2, bottlebrush: 2, fingerMound: 2 }, stem: { limestone: 1 }, cover: { corallites: 1 }, tip: { axial: 1 }, growth: { none: 1 },
  genes: { girth: [0.011, 0.022], arms: [3, 7], tiers: [1, 4], spread: [0.2, 0.9], droop: [-0.3, 0.3], wander: [0.2, 0.7], lean: [0, 0.4], coverDensity: [0.7, 1.4], coverLength: [0.7, 1.4] },
  headSize: 0.03, build: colony(1), skins: { plain: 4, mottled: 3, spotted: 1 }, nouns: ['horn', 'antler', 'coral', 'staghorn', 'tines'],
})

defineFamily({
  id: 'seafan', name: 'Sea fans', habitat: 'reef', echo: 'gorgonian sea fans', water: true,
  about: 'A horny net grown in one sheet across the current, its branches fused wherever they meet, furred with star polyps.',
  height: [0.5, 2.8], form: { seaFan: 4, fanBowl: 2, fanTwist: 2, fanBouquet: 2 }, stem: { gorgonin: 1 }, cover: { fanPolyps: 1 }, tip: { fanBud: 1 }, growth: { none: 3, rimThreads: 2 },
  genes: { girth: [0.0022, 0.0042], spread: [0.2, 0.9], holes: [0.2, 1], coverDensity: [0.7, 1.3], coverLength: [0.8, 1.3] },
  headSize: 0.02, build: colony(1.2), skins: { plain: 4, mottled: 2, spotted: 1 }, nouns: ['fan', 'net', 'lace', 'veil', 'whip'],
})

defineFamily({
  id: 'driftcoral', name: 'Driftcorals', habitat: 'reef', echo: 'colony corals', water: true,
  about: 'Grown by the water itself: each grain the current brings is taken by the nearest polyp, which grows a step towards it. Pitted flesh, flower polyps on long stalks.',
  height: [0.3, 1.8], form: { driftAntler: 3, driftBracket: 2, driftColumn: 2, driftMound: 2 }, stem: { pitted: 1 }, cover: { flowerPolyps: 1 }, tip: { driftKnob: 1 }, growth: { none: 1 },
  genes: { spread: [0.2, 0.9], wander: [0.2, 0.8], coverDensity: [0.6, 1.4], coverLength: [0.7, 1.4], drift: [0, 1, 0.5, 'Drift', 'shape'], stick: [0, 1, 0.5, 'Stickiness', 'shape'], grasp: [0, 1, 0.5, 'Reach', 'shape'], shade: [0, 1, 0.5, 'Reach for light', 'shape'], bulk: [0, 1, 0.5, 'Thickness', 'shape'] },
  headSize: 0.02, build: colony(1), skins: { plain: 5, mottled: 1 }, nouns: ['coral', 'polyp', 'drift', 'mound', 'reef'],
})

defineFamily({
  id: 'tubesponge', name: 'Tube sponges', habitat: 'reef', echo: 'tube, vase and barrel sponges', water: true,
  about: 'Open chimneys with folded, ridged or netted walls, lit from inside, rims ruffled and crowded with nubs. Each mouth breathes out threads that the current carries off.',
  height: [0.4, 2.6], form: { chimneyCluster: 4, chimneyBranch: 2, barrel: 2 }, stem: { chimney: 1 }, cover: { bare: 1 }, tip: { osculum: 1 }, growth: { exhale: 3, none: 1 },
  genes: { girth: [0.05, 0.11], arms: [2, 8], spread: [0.2, 0.9], wander: [0.1, 0.6], lean: [0, 0.4], flare: [0.2, 0.8], tendrils: [4, 14], tendrilLength: [0.6, 1.4], ruffle: [0, 1, 0.5, 'Ruffle', 'shape'] },
  headSize: 0.08, build: colony(1), skins: { plain: 4, mottled: 3, spotted: 1 }, nouns: ['chimney', 'pipe', 'urn', 'sponge', 'flue'],
})

defineFamily({
  id: 'braindome', name: 'Brain domes', habitat: 'reef', echo: 'brain and star corals', water: true,
  about: 'Domes, pillars and cairns carved by a labyrinth of ridges whose valleys glow. Some are lanterns: hollow shells opened along their valleys onto a lit core.',
  height: [0.3, 2.2], form: { brainDome: 3, brainPillars: 2, brainStack: 2, brainLobes: 2 }, stem: { meander: 1 }, cover: { bare: 1 }, tip: { pillarCrown: 1 }, growth: { none: 1 },
  genes: { spread: [0.1, 0.9], arms: [3, 9], girth: [0, 1] },
  headSize: 0.05, build: colony(1), skins: { plain: 5, mottled: 1 }, nouns: ['dome', 'brain', 'boulder', 'cairn', 'maze'],
})

defineFamily({
  id: 'shelfreef', name: 'Shelf reefs', habitat: 'reef', echo: 'plate and lettuce corals', water: true,
  about: 'Thin plates whose edges outgrow their middles and buckle into ruffles, in whorled tiers, spiral stairs, upright rosettes and funnels. The growing edge glows and lets out a fringe.',
  height: [0.4, 2.4], form: { shelfPagoda: 3, shelfSpiral: 2, shelfLettuce: 3, shelfFunnel: 2 }, stem: { shelfStalk: 1 }, cover: { bare: 1 }, tip: { plate: 1 }, growth: { none: 1 },
  genes: { tiers: [1, 4], arms: [3, 9], spread: [0.2, 0.9], droop: [-0.4, 0.6], wander: [0.1, 0.5], ruffle: [0, 1, 0.5, 'Ruffle', 'shape'], bulk: [0, 1, 0.5, 'Column', 'shape'] },
  headSize: 0.1, build: colony(1), skins: { plain: 4, mottled: 2, banded: 1 }, nouns: ['shelf', 'plate', 'lettuce', 'stair', 'tier'],
})

defineFamily({
  id: 'organpipe', name: 'Organ pipes', habitat: 'reef', echo: 'organ-pipe coral and tube worms', water: true,
  about: 'Packed pipes with collared mouths, each crowned with feathers that spread wide or draw back inside. Blocks tied by platforms, splaying vent colonies, spirals and worm-reef mats.',
  height: [0.3, 2.4], form: { pipeBlock: 3, pipeSplay: 3, pipeSpiral: 2, pipeMat: 2 }, stem: { pipes: 1 }, cover: { bare: 1 }, tip: { featherCrown: 1 }, growth: { none: 1 },
  genes: { arms: [3, 10], spread: [0.2, 0.9], wander: [0.1, 0.6], droop: [-0.3, 0.3], bulk: [0, 1, 0.5, 'Pipe width', 'shape'], open: [0.4, 1, 0.75, 'Open', 'tips'] },
  headSize: 0.04, build: colony(1), skins: { plain: 4, mottled: 2 }, nouns: ['pipe', 'flute', 'plume', 'organ', 'quill'],
})
