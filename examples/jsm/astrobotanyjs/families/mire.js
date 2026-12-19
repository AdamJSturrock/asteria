// Families of team mire. See docs/CONTRACTS.md.
// Bog carnivores (pitchers, snapjaws, dewlashes), dryland succulents (ribcolumns, rosettes, living stones) and sky growers (skyvines, driftbladders).
import { defineFamily } from './registry.js'
import { build, moss } from '../parts/mire.js'
import '../parts/mire-bog.js'
import { gravel } from '../parts/mire-dry.js'
import '../parts/mire-stone.js'
import '../parts/mire-sky.js'

// Stripes round a stem read as candy, so these families leave banding out.
const SKINS = { plain: 3, mottled: 3, spotted: 2, marbled: 2 }
const DRY = ['Jade smoke', 'Verdigris', 'Copper dusk', 'Dust lily', 'Salt rose', 'Sea glass', 'Glacier vein', 'Pearl moth', 'Kelp forge', 'Hot spring', 'Sulphur vent', 'Mango shade', 'Royal rot', 'Coral noon']
const STONE = ['Dust lily', 'Salt rose', 'Pearl moth', 'Copper dusk', 'Jade smoke', 'Sea glass', 'Royal rot', 'Kelp forge', 'Coral noon', 'Bruised plum', 'Mango shade', 'Verdigris']
const SKY = ['Deep lagoon', 'Night orchid', 'Coral noon', 'Glacier vein', 'Pearl moth', 'Ultraviolet', 'Cobalt fire', 'Sea glass', 'Hot spring', 'Void bloom', 'Salt rose', 'Jade smoke', 'Verdigris', 'Ember reef']
const BOG = ['Verdigris', 'Blood moon', 'Toxic lime', 'Kelp forge', 'Jade smoke', 'Royal rot', 'Bruised plum', 'Night orchid', 'Copper dusk', 'Mango shade', 'Sulphur vent', 'Ember reef']

defineFamily({
  id: 'pitcher', name: 'Pitchers', habitat: 'mire', echo: 'pitcher plants',
  about: 'Deep patterned vessels with a ribbed glossy collar, a lid and fangs, standing in rings or hung from tendrils, a lit pool at the bottom of each.',
  height: [0.9, 2.6], form: { pitcherClump: 3, pitcherLiana: 3, pitcherChandelier: 2, pitcherUrns: 2 }, stem: { creeper: 1 }, cover: { bare: 1 }, tip: { pitcher: 1 }, palettes: BOG, skins: SKINS,
  genes: { girth: [0.012, 0.022], arms: [4, 9], spread: [0.2, 0.9], lean: [0, 0.4], wander: [0.2, 0.7], flare: [0.2, 0.8], tipSize: [0.85, 1.15] },
  headSize: 0.09, nouns: ['pitcher', 'urn', 'snare', 'flask', 'well'],
  build: (ctx, m) => build(ctx, m, (c, mm, sk) => { if (ctx.genome.form !== 'pitcherChandelier' || c.rng.chance(0.5)) moss(c.fork('moss'), mm, ctx.height * (ctx.genome.form === 'pitcherUrns' ? 0.5 : 0.16), { clear: sk.tips.filter(t => t.p[1] < ctx.height * 0.05).map(t => [t.p[0], t.p[2], (t.size ?? 0) * (ctx.g.tipSize ?? 1) * 1.3]) }) }),
})

defineFamily({
  id: 'snapjaw', name: 'Snapjaws', habitat: 'mire', echo: 'flytraps',
  about: 'Hinged toothed lobes at every stage of opening, wet coloured throats and lit trigger hairs; some shut like a fist of three to five lobes.',
  height: [0.5, 1.5], form: { snapRosette: 3, snapStalks: 3, snapColumn: 2, snapWheel: 2 }, stem: { creeper: 1 }, cover: { bare: 1 }, tip: { snapjaw: 1 }, palettes: BOG, skins: SKINS,
  genes: { girth: [0.01, 0.02], arms: [5, 10], spread: [0.2, 0.9], lean: [0, 0.4], wander: [0.1, 0.5], flare: [0.2, 0.7], tipSize: [0.85, 1.15] },
  headSize: 0.08, nouns: ['jaw', 'snap', 'trap', 'maw', 'clasp'],
  build: (ctx, m) => build(ctx, m, (c, mm) => moss(c.fork('moss'), mm, ctx.height * (ctx.genome.form === 'snapRosette' ? 0.14 : 0.2))),
})

defineFamily({
  id: 'dewlash', name: 'Dewlashes', habitat: 'mire', echo: 'sundews',
  about: 'Coiling straps and paddles furred with stalked drops of glowing glue, young leaves still rolled into fiddleheads.',
  height: [0.4, 2], form: { dewRosette: 3, dewFountain: 3, dewForks: 2, dewTree: 2 }, stem: { creeper: 1 }, cover: { bare: 4, dew: 1 }, tip: { dewpad: 1 }, palettes: BOG, skins: SKINS,
  genes: { girth: [0.008, 0.016], arms: [5, 10], spread: [0.2, 0.9], lean: [0, 0.4], wander: [0.1, 0.5], flare: [0.2, 0.7], tipSize: [0.85, 1.15], coverDensity: [0.6, 1.2] },
  headSize: 0.07, nouns: ['dew', 'lash', 'glue', 'whip', 'tear'],
  build: (ctx, m) => build(ctx, m, (c, mm) => moss(c.fork('moss'), mm, ctx.height * (ctx.genome.form === 'dewTree' ? 0.09 : 0.14))),
})

defineFamily({
  id: 'ribcolumn', name: 'Ribcolumns', habitat: 'dryland', echo: 'cacti',
  about: 'Ribbed, twisted and segmented columns with a spine star on every node of every rib, and flowers ringed round their crowns.',
  height: [0.6, 3.5], form: { cactusCandelabra: 3, cactusOrgan: 3, cactusBarrel: 2, cactusChain: 2 }, stem: { columnar: 1 }, cover: { bare: 1 }, tip: { cactusbloom: 1 }, palettes: DRY, skins: { plain: 4, mottled: 2, marbled: 1, spotted: 1 },
  genes: { girth: [0.05, 0.1], arms: [2, 8], spread: [0.2, 0.8], lean: [0, 0.3], wander: [0.1, 0.4], tipSize: [0.85, 1.15] },
  headSize: 0.06, nouns: ['rib', 'column', 'spine', 'candle', 'barrel'],
  build: (ctx, m) => build(ctx, m, (c, mm) => gravel(c.fork('grit'), mm, ctx.height * 0.4)),
})

defineFamily({
  id: 'rosette', name: 'Rosettes', habitat: 'dryland', echo: 'agaves, aloes, echeverias and haworthias',
  about: 'Perfect spirals of fat leaves, toothed, marbled, waxed or windowed, as single giants with masts, packed mounds, trees of rosettes or stacked towers.',
  height: [0.4, 1.8], form: { rosetteSingle: 3, rosetteClump: 3, rosetteTree: 2, rosetteTower: 2 }, stem: { creeper: 1 }, cover: { bare: 1 }, tip: { rosette: 1 }, palettes: DRY, skins: { plain: 4, mottled: 2, marbled: 2, spotted: 1 },
  genes: { girth: [0.03, 0.06], arms: [4, 10], spread: [0.3, 0.9], lean: [0, 0.3], wander: [0.2, 0.6], tipSize: [0.85, 1.15] },
  headSize: 0.14, nouns: ['rosette', 'star', 'whorl', 'crown', 'urn'],
  build: (ctx, m) => build(ctx, m, (c, mm) => gravel(c.fork('grit'), mm, ctx.height * 0.6, 60)),
})

defineFamily({
  id: 'livingstone', name: 'Living stones', habitat: 'dryland', echo: 'lithops',
  about: 'Plump split bodies melted into huddles, rings, pillars or stacks that grow out of their own clefts, each topped by a translucent patterned window, one daisy from the cleft.',
  height: [0.15, 0.7], form: { stoneCluster: 4, stoneRing: 2, stonePillars: 2, stoneStack: 2 }, stem: { stones: 1 }, cover: { bare: 1 }, tip: { stoneflower: 1 }, palettes: STONE, skins: { plain: 1 },
  genes: { arms: [3, 12], spread: [0.2, 0.9], tipSize: [0.85, 1.2] },
  headSize: 0.12, nouns: ['stone', 'pebble', 'split', 'egg', 'tooth'],
  build: (ctx, m) => build(ctx, m, (c, mm) => gravel(c.fork('grit'), mm, ctx.height * 0.55, 50)),
})

defineFamily({
  id: 'skyvine', name: 'Skyvines', habitat: 'sky', echo: 'vines and lianas',
  about: 'Vines that climb nothing: self-supporting corkscrews, loops and plaits, or a living rope wound round a dead mast, hung with heart leaves, coiled tendrils and lanterns lit from inside.',
  height: [1.2, 4], form: { vineHelix: 3, vineLoops: 2, vineMast: 3, vineBraid: 2 }, stem: { creeper: 1 }, cover: { vinery: 1 }, tip: { lantern: 1 }, palettes: SKY, skins: SKINS,
  genes: { girth: [0.008, 0.014], arms: [3, 9], spread: [0.2, 0.9], lean: [0, 0.3], wander: [0.2, 0.6], flare: [0.2, 0.6], tipSize: [0.85, 1.2] },
  headSize: 0.03, nouns: ['vine', 'rope', 'coil', 'lantern', 'spiral'],
  build: (ctx, m) => build(ctx, m, (c, mm) => moss(c.fork('moss'), mm, ctx.height * 0.1, { tone: 0.1 })),
})

defineFamily({
  id: 'driftbladder', name: 'Driftbladders', habitat: 'sky', echo: 'nothing; a kelp that lives in the air',
  about: 'Gas bags and crest sails held up on threads from a clawed holdfast, lit along their veins, trailing kelp blades, veils and beaded threads downwind.',
  height: [1.5, 4.5], form: { driftSingle: 2, driftCluster: 3, driftChain: 3, driftSail: 2 }, stem: { creeper: 1 }, cover: { bare: 1 }, tip: { bladder: 1 }, palettes: SKY, skins: SKINS,
  genes: { arms: [4, 10], spread: [0.2, 0.9], tipSize: [0.85, 1.2] },
  headSize: 0.06, nouns: ['float', 'bladder', 'kite', 'veil', 'drifter'],
  build: (ctx, m) => build(ctx, m),
})
