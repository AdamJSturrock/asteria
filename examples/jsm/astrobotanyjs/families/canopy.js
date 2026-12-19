// Families of team canopy: trees, 4 to 40 m. Their organs live in src/parts/canopy-*.js.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { clamp, dist, frame, norm } from '../core/math.js'

/** Lean a direction towards the sky until it is at most `max` radians from straight up. */
const tilt = (d, max) => { const a = Math.acos(Math.max(-1, Math.min(1, d[1]))); if (a <= max) return d; const h = Math.hypot(d[0], d[2]) || 1; return norm([d[0] / h * Math.sin(max), Math.cos(max), d[2] / h * Math.sin(max)]) }
import { ORGANS } from '../parts/organs.js'
import { COVERS } from '../parts/covers.js'
import '../parts/canopy-cordwood.js'
import '../parts/canopy-parasol.js'
import '../parts/canopy-weeper.js'
import '../parts/canopy-spirewood.js'
import '../parts/canopy-plumepalm.js'
import '../parts/canopy-bottlewood.js'
import '../parts/canopy-helixwood.js'

defineFamily({
  id: 'cordwood', name: 'Cordwoods', habitat: 'canopy', echo: 'banyans and strangler figs',
  about: 'A trunk of loose cords that twist together, splay into a skirt of roots and peel off into a spire of fine arms. Every arm ends in a great trumpet streaming filaments, and buds wait along the twigs.',
  height: [6, 16], form: { cordspire: 1 }, stem: { cords: 1 }, cover: { buds: 4, bare: 1 }, tip: { trumpet: 1 }, growth: { none: 1 },
  genes: { girth: [0.028, 0.05], arms: [5, 11], tiers: [1, 3], spread: [0.15, 0.85], droop: [-0.3, 0.5], wander: [0.2, 0.7], lean: [0, 0.5], tipSize: [0.8, 1.25], tipCount: [0.6, 1], tendrils: [6, 24], tendrilLength: [1, 2], curl: [0.2, 1], coverDensity: [0.4, 1.4], coverLength: [0.7, 1.4], cords: [6, 14, 9, 'Cords', 'shape'], props: [0, 1, 0.3, 'Prop roots', 'shape'] },
  headSize: 0.14, headGap: 1.45, nouns: ['cord', 'wood', 'trumpet', 'rope', 'bough'],
})

defineFamily({
  id: 'parasol', name: 'Parasols', habitat: 'canopy', echo: 'umbrella thorns and parasol mushrooms',
  about: 'One colossal disc held tilted on a bent, fluted neck. Its rolled rim is packed with crystals in drifts, ribs run in to a strange centre, and heavy roots sprawl over the ground. Some carry two or three discs on one neck.',
  height: [4, 14], form: { parasol: 1 }, stem: { fluted: 1 }, cover: { bare: 3, veil: 2 }, tip: { parasol: 1 }, growth: { none: 1 },
  genes: { girth: [0.05, 0.085], lean: [0.2, 0.9], wander: [0.1, 0.5], flare: [0.3, 1], tipSize: [0.85, 1.15], coverDensity: [0.6, 1.4], coverLength: [0.8, 1.3], discs: [0.5, 2.8, 1, 'Discs', 'shape'] },
  headSize: 0.4, nouns: ['parasol', 'table', 'shade', 'disc', 'canopy'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx); stock.stem(ctx, m, sk); stock.cover(ctx, m, sk)
    if (!sk.parasol) stock.heads(ctx, m, sk)
    // Discs face the sky more than the neck does; stacked discs share the height between them.
    else sk.tips.forEach((t, i) => { const R = ctx.height * ctx.family.headSize * (ctx.g.tipSize ?? 1) * t.scale / (sk.tips.length > 1 ? 1.35 : 1); m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('head' + i), m, frame(t.p, tilt(t.dir, t.through ? 0.35 : 0.7)), R, t) })
    stock.growth(ctx, m, sk)
  },
})

defineFamily({
  id: 'weeper', name: 'Weepers', habitat: 'canopy', echo: 'willows and wisteria',
  about: 'Sinewy limbs arch over and pour curtains almost to the ground: strings of beads, twisting ribbons or threads of lit pods, all swaying as one cloth. Lanterns hang from the ends of the arms.',
  height: [5, 18], form: { weeper: 1 }, stem: { sinew: 1 }, cover: { curtain: 1 }, tip: { lantern: 1 }, growth: { none: 1 },
  genes: { girth: [0.03, 0.06], arms: [5, 10], tiers: [1, 3], spread: [0.3, 0.9], droop: [-0.2, 0.6], wander: [0.2, 0.6], flare: [0.3, 1], lean: [0, 0.6], tipSize: [0.8, 1.2], tipCount: [0.3, 0.8], coverDensity: [0.7, 1.4] },
  headSize: 0.024, headGap: 1, nouns: ['weeper', 'veil', 'curtain', 'willow', 'bough'],
})

defineFamily({
  id: 'spirewood', name: 'Spirewoods', habitat: 'canopy', echo: 'conifers and monkey puzzles',
  about: 'A ringed mast wound with whorls of blades that crowd and shorten upwards on a logarithmic spacing, or with one or two helical frills, or clad in armour of scale-blades. Its cones open at the top like eyes of light.',
  height: [8, 30], form: { mast: 3, puzzle: 1 }, stem: { mast: 1 }, cover: { whorls: 4, frill: 3, scaleblades: 2 }, tip: { cone: 1 }, growth: { none: 1 },
  genes: { girth: [0.012, 0.028], arms: [5, 10], tiers: [1, 3], spread: [0.3, 0.9], droop: [-0.3, 0.5], wander: [0, 0.4], lean: [0, 0.4], flare: [0.3, 1], tipSize: [0.8, 1.3], coverDensity: [0.75, 1.3], coverLength: [0.8, 1.3] },
  headSize: 0.03, headGap: 1, nouns: ['spire', 'mast', 'pine', 'cone', 'spindle'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), cover = ctx.genome.cover, arms = sk.limbs.filter(l => l.depth)
    stock.stem(ctx, m, sk)
    // Arms are always armoured; a lone armoured mast carries a whorled crown above its armour.
    if (sk.mast && arms.length && cover !== 'scaleblades') COVERS.scaleblades(ctx.fork('armour'), m, { ...sk, limbs: arms })
    if (sk.mast && !arms.length && cover === 'scaleblades') { const from = ctx.fork('crown').rng.range(0.5, 0.68); COVERS.scaleblades({ ...ctx.fork('cover'), armourTo: from + 0.05 }, m, sk); COVERS.whorls({ ...ctx.fork('whorls'), whorlFrom: from }, m, sk) }
    else stock.cover(ctx, m, sk)
    stock.heads(ctx, m, sk); stock.growth(ctx, m, sk)
  },
})

defineFamily({
  id: 'plumepalm', name: 'Plumepalms', habitat: 'canopy', echo: 'palms, tree ferns and cycads',
  about: 'A trunk of spiral plates, leaf-scar rings or old frond stubs under a burst of great arching fronds. The leaflets hang as tongues, stand as combs or spread as pleated fans, lit along their veins, and young fronds wait coiled in the heart.',
  height: [4, 20], form: { palm: 3, palmclump: 1 }, stem: { plated: 1 }, cover: { bare: 1 }, tip: { plume: 1 }, growth: { none: 1 },
  genes: { girth: [0.02, 0.04], lean: [0, 0.8], wander: [0, 0.3], flare: [0.2, 0.8], droop: [-0.3, 0.6], tipSize: [0.85, 1.2] },
  headSize: 0.42, headGap: 0.5, nouns: ['palm', 'plume', 'fern', 'frond', 'crown'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx); stock.stem(ctx, m, sk); stock.cover(ctx, m, sk); stock.growth(ctx, m, sk); stock.roots(ctx, m, sk)
    // Every trunk wears its crown: one that would crowd a neighbour is drawn smaller, never left off as a bare pole.
    const tips = [...sk.tips].sort((a, b) => b.r - a.r || b.p[1] - a.p[1]).slice(0, Math.max(1, Math.round(sk.tips.length * (ctx.g.tipCount ?? 1)))), R = ctx.height * ctx.family.headSize * (ctx.g.tipSize ?? 1) / Math.max(1, Math.sqrt(tips.length) * 0.42), r = ctx.fork('heads').rng, kept = []
    for (const t of tips) { const k = clamp(Math.min(Infinity, ...kept.map(q => dist(q.p, t.p))) / (R * ctx.family.headGap), 0.45, 1); m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('head' + kept.length), m, frame(t.p, t.dir), R * r.range(0.75, 1.15) * k, t); kept.push(t) }
  },
})

defineFamily({
  id: 'bottlewood', name: 'Bottlewoods', habitat: 'canopy', echo: 'baobabs and bottle trees',
  about: 'A swollen, fleshy body with deep folds, hollow inside, its wall opened by lipped windows onto a glowing cavity. Some grow as a fused pair or a tall flask. Above it twitches a small, nervous crown of jittery twigs tipped with lit tufts.',
  height: [4, 16], form: { bottle: 1 }, stem: { bottle: 1 }, cover: { bare: 1 }, tip: { tuft: 1 }, growth: { none: 1 }, skins: { plain: 3, mottled: 3, marbled: 2 },
  genes: { girth: [0.11, 0.2], arms: [3, 7], tiers: [2, 4], wander: [0.6, 1], lean: [0, 0.3], holes: [0.3, 1], tipSize: [0.8, 1.3], tipCount: [0.5, 1] },
  headSize: 0.05, nouns: ['bottle', 'flask', 'urn', 'gourd', 'jar'],
})

defineFamily({
  id: 'helixwood', name: 'Helixwoods', habitat: 'canopy', echo: 'nothing on Earth; strangler vines at most',
  about: 'Trunks of twisted fibre that twine as double and triple helices, plait in threes, rise as arches whose legs twist together, or throw themselves round in loops. Rungs of veined membrane, beaded rods or thread join the strands, drumskins fill the loops, and every end is a corkscrew round a lit bead.',
  height: [5, 18], form: { helix: 1 }, stem: { twine: 1 }, cover: { rungs: 1 }, tip: { corkscrew: 1 }, growth: { none: 1 },
  genes: { girth: [0.01, 0.02], arms: [3, 8], lean: [0, 0.6], tipSize: [0.8, 1.3] },
  headSize: 0.06, nouns: ['helix', 'twine', 'ladder', 'braid', 'coil'],
})
