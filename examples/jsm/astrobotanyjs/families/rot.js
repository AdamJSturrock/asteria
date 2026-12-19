// Families of team rot: the Underglow, the dark floor of the forest. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, frame, len, mad, mix, mul, norm, smooth, steer, sub, TAU } from '../core/math.js'
import { tube } from '../core/shapes.js'
import { ORGANS } from '../parts/organs.js'
import { annulus, capBox, capOptions, capRs, cords, fungusColours, limbAt, rootAt, shade, share, spaceCaps, stemTube, UP, volva } from '../parts/rot.js'
import { cageColours, egg } from '../parts/rot-veil.js'
import { moss, woodCentre } from '../parts/rot-bracket.js'
import { lampColours, plasmodium, sporangium, strand } from '../parts/rot-lamp.js'
import { crystal, runners, shardOptions } from '../parts/rot-shard.js'
import { HEAD_ROOM, orbColours, orbOptions, seed, web } from '../parts/rot-orb.js'
import { headBall, murmurColours, murmurOpts } from '../parts/rot-murmur.js'
import { axisOf, wyrmRadius } from '../parts/rot-wyrm.js'
import { curve } from '../core/math.js'
import { tube as tubeAlong } from '../core/shapes.js'
import { surface } from '../core/shapes.js'
import { FORMS } from '../core/skeleton.js'

/** Caps turn back towards the sky unless they hang or are threaded on a stalk. */
const capAxis = t => t.hang ? UP : t.mid ? t.dir : steer(t.dir, UP, 0.6)
/** Every head on its tip. */
function heads(ctx, m, sk, size) {
  sk.tips.forEach((t, i) => {
    const R = (t.cap ?? ctx.height * 0.15) * size, y = capAxis(t)
    m.bind(t.flex, t.phase).flex(0).glow()
    ORGANS[ctx.genome.tip](ctx.fork('head' + i), m, frame(t.p, y), R, t)
  })
}

defineFamily({
  id: 'gillcap', name: 'Gillcaps', habitat: 'rot', echo: 'mushrooms',
  about: 'Troops of caps of every age and profile, true gills, pores or teeth beneath, rings and torn eggs at the foot, pale cords lit under the leaf litter.',
  height: [0.5, 2], form: { gilltroop: 4, gillcluster: 2, pagoda: 1.2, crook: 1.6 }, stem: { stipe: 1 }, tip: { gillcap: 1 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.03, 0.06], arms: [2, 7], tiers: [1, 3], spread: [0.2, 0.9], wander: [0.1, 0.6], flare: [0.2, 1], lean: [0, 0.5], tipSize: [0.85, 1.2], tendrilLength: [0.6, 1.5], coverDensity: [0.3, 1.5] },
  palettes: ['Pearl moth', 'Royal rot', 'Bruised plum', 'Dust lily', 'Ink and milk', 'Jade smoke', 'Night orchid', 'Copper dusk', 'Blood moon', 'Void bloom', 'Salt rose', 'Sulphur vent', 'Glacier vein', 'Verdigris'],
  nouns: ['cap', 'hood', 'lamp', 'veil', 'parasol', 'bell'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), o = ctx.once('gillcap', rng => capOptions(rng, ctx.g, ctx.genome.form)), rng = ctx.fork('dress').rng, size = ctx.g.tipSize ?? 1
    const dress = { ring: rng.chance(0.55), volva: rng.chance(0.4), drop: rng.range(1.4, 3), flare: rng.range(0.9, 2) }
    spaceCaps(ctx, sk, o, { size, axis: capAxis, sink: true, move: ctx.genome.form === 'gilltroop' })
    stock.stem(ctx, m, sk)
    ctx.load = share(ctx, sk.tips.map(t => (t.cap ?? ctx.height * 0.15) * size))
    const feet = []
    for (const t of sk.tips) {
      const l = t.limb, base = footOf(sk, l); if (!t.mid) feet.push({ p: base.p, r: base.r, phase: base.phase })
      const R = (t.cap ?? ctx.height * 0.15) * size, L = limbAt(l, 0).length
      // A ring hangs clear of the cap's underside, or the gills beat across it.
      const under = dress.ring && !t.hang && !t.mid ? R * Math.max(mix(0.25, 0.4, rng.next()), -capBox(o, t.age, capRs(t, R)).low + 0.08) : 0
      if (under && t.age > 0.45 && L > under + R * 0.4) { const q = limbAt(l, -under); m.bind(q.flex, q.phase); annulus(ctx.fork('ring' + feet.length), m, frame(q.p, q.dir), q.r * 1.05, { drop: dress.drop, flare: dress.flare }) }
      if (dress.volva && !t.mid && ctx.genome.form !== 'gillcluster') { m.bind(0, base.phase ?? 0); volva(ctx.fork('volva' + feet.length), m, base.p, UP, base.r * 1.05, { h: clamp(R / base.r * 0.35, 1.2, 3) }) }
    }
    // Pins keep clear of the stipes, or they ride a trunk they only touch.
    const spots = cords(ctx.fork('cords'), m, feet, { reach: 0.32, glow: 0.35 }).filter(s => sk.limbs.every(l => Math.hypot(s.p[0] - l.nodes[0].p[0], s.p[2] - l.nodes[0].p[2]) > l.nodes[0].r * 1.9 + ctx.height * 0.04))
    // Pins and buttons along the cords: the next troop on its way.
    const pr = ctx.fork('pins').rng, n = Math.round(pr.range(2, 7) * (ctx.g.coverDensity ?? 1))
    for (let i = 0; i < n && spots.length; i++) {
      const s = spots[pr.int(0, spots.length - 1)], h = ctx.height * pr.range(0.015, 0.05), r = h * 0.2, age = pr.range(0.02, 0.2), R = h * 0.8 * size
      m.bind(0, 0).flex(0); stipeStub(ctx, m, s.p, h, r)
      ORGANS[ctx.genome.tip](ctx.fork('pin' + i), m, frame([s.p[0], h, s.p[2]], UP), R, { age, r, p: s.p })
    }
    heads(ctx, m, sk, size)
  },
})

/** The node a limb stands on the ground with: a crook's hook grows from the top of its rise, so walk back down to the foot. */
function footOf(sk, l) {
  for (let i = 0; i < 8; i++) { const from = sk.limbs.find(k => k !== l && k.nodes.at(-1).p === l.nodes[0].p); if (!from) break; l = from }
  return l.nodes[0]
}

function stipeStub(ctx, m, p, h, r) {
  const C = fungusColours(ctx)
  stemTube(m, [[p[0], 0, p[2]], [p[0], h * 0.5, p[2]], [p[0], h, p[2]]], { sides: 7, radius: t => r * (1.3 - 0.4 * t), cap: 'none', paint: t => m.skin(0.45, 0.3).ink(C.stipe(0.2 + t * 0.7), 0.6 + 0.4 * t).glow() })
}

defineFamily({
  id: 'veilcage', name: 'Veilcages', habitat: 'rot', echo: 'stinkhorns and cage fungi',
  about: 'Netted balls, spongy arms that meet overhead and heads that drop lace skirts to the ground, each bursting from a torn egg. Slime gathers inside the nets and is lit where it drips.',
  height: [0.45, 1.6], form: { hatch: 3, stinkhorn: 3 }, stem: { spongy: 1 }, tip: { latticeball: 3, veilhead: 2.2, cagearms: 2.6 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.035, 0.06], arms: [1, 6], spread: [0.2, 0.9], wander: [0.1, 0.5], flare: [0.2, 0.8], lean: [0, 0.4], tipSize: [0.85, 1.15], coverDensity: [0.4, 1.4] },
  palettes: ['Blood moon', 'Ember reef', 'Mango shade', 'Sulphur vent', 'Royal rot', 'Toxic lime', 'Bruised plum', 'Kelp forge', 'Hot spring', 'Copper dusk', 'Ultraviolet', 'Night orchid', 'Cobalt fire'],
  nouns: ['cage', 'veil', 'lantern', 'horn', 'lace', 'net'],
  build(ctx, m) {
    const tip = ctx.genome.tip, form = tip === 'veilhead' && ctx.genome.form === 'hatch' ? 'stinkhorn' : ctx.genome.form, size = ctx.g.tipSize ?? 1, rng = ctx.fork('dress').rng, C = cageColours(ctx)
    const sk = (FORMS[form] ?? FORMS[ctx.genome.form])(ctx.fork('form').rng, { ...ctx.g, height: ctx.height, girth: ctx.g.girth * (tip === 'latticeball' ? 1 : 0.62) })
    const live = sk.tips.filter(t => (t.age ?? 1) >= 0.22), eggs = sk.tips.filter(t => (t.age ?? 1) < 0.22)
    ctx.load = share(ctx, live.map(t => (t.cap ?? ctx.height * 0.15) * size), 2.4)
    // A hatched head sits on the soil in its egg: the stub under it is hidden in the cup, so it is left out and the head stands alone.
    stock.stem(ctx, m, { ...sk, limbs: form === 'hatch' ? [] : sk.limbs.filter(l => live.some(t => t.limb === l)) })
    const feet = []
    for (const t of sk.tips) {
      const base = t.limb.nodes[0], R = (t.cap ?? ctx.height * 0.15) * size, young = smooth(0.22, 0.6, t.age ?? 1), foot = { p: base.p, phase: base.phase }
      feet.push(foot)
      if ((t.age ?? 1) < 0.22) { foot.start = R * 0.42 * 1.3; egg(ctx.fork('egg' + feet.length), m, base.p, R * 0.42, { crack: (t.age ?? 0) / 0.22 }); continue }
      m.bind(0, base.phase ?? 0); const cup = form !== 'hatch' ? [base.r * 1.15, 1.8] : tip === 'latticeball' ? [R * mix(0.45, 0.72, young), mix(1.6, 0.8, young)] : [R * 0.33, 1.15], lobes = rng.int(3, 6)
      // A hatched head carries its egg as part of itself, and its cords leave from outside the cup.
      if (form === 'hatch') { t.cup = { p: base.p, r: cup[0], h: cup[1], lobes, color: C.egg }; foot.start = cup[0] * 1.35; continue }
      volva(ctx.fork('volva' + feet.length), m, base.p, UP, cup[0], { h: cup[1], lobes, color: C.egg })
    }
    // Eggs still waiting round the foot of tall ones.
    // Each steps out until it clears the stalks and the eggs already laid.
    if (form === 'stinkhorn') for (let i = 0, n = rng.int(1, 3), laid = []; i < n; i++) {
      const a = rng.range(0, TAU), r = ctx.height * rng.range(0.03, 0.06), clear = q => laid.every(e => Math.hypot(e.p[0] - q[0], e.p[2] - q[2]) > (e.r + r) * 1.25) && sk.limbs.every(l => Math.hypot(l.nodes[0].p[0] - q[0], l.nodes[0].p[2] - q[2]) > l.nodes[0].r * 2.2 + r * 1.2)
      let d = ctx.height * rng.range(0.12, 0.3), p = [Math.cos(a) * d, 0, Math.sin(a) * d]
      for (let k = 0; k < 30 && !clear(p); k++) { d += r * 0.5; p = [Math.cos(a) * d, 0, Math.sin(a) * d] }
      laid.push({ p, r }); feet.push({ p, start: r * 1.3 }); egg(ctx.fork('wait' + i), m, p, r, { crack: rng.next() })
    }
    cords(ctx.fork('cords'), m, feet, { reach: 0.25, glow: 0.2, color: C.egg })
    sk.tips.forEach((t, i) => {
      if ((t.age ?? 1) < 0.22) return
      const R = (t.cap ?? ctx.height * 0.15) * size * mix(0.45, 1, smooth(0.22, 0.6, t.age ?? 1)), y = form === 'hatch' ? UP : steer(t.dir, UP, 0.4)
      m.bind(t.flex, t.phase).flex(0).glow()
      ORGANS[tip](ctx.fork('head' + i), m, frame(form === 'hatch' ? [t.p[0], 0, t.p[2]] : t.p, y), R, t)
    })
  },
})

defineFamily({
  id: 'brackets', name: 'Brackets', habitat: 'rot', echo: 'shelf fungi',
  about: 'Shelves stacked on dead wood: a hollow log, a broken stump or a standing snag, eaten from inside. Their growth rings and growing edges are lit at night.',
  height: [0.7, 3.2], form: { log: 3, stump: 3, snag: 2 }, stem: { deadwood: 1 }, tip: { bracket: 1 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { arms: [3, 7], spread: [0.2, 0.9], wander: [0.1, 0.6], lean: [0, 0.6], tipSize: [0.85, 1.2] },
  palettes: ['Copper dusk', 'Sulphur vent', 'Mango shade', 'Ember reef', 'Kelp forge', 'Blood moon', 'Royal rot', 'Jade smoke', 'Dust lily', 'Verdigris', 'Bruised plum', 'Hot spring', 'Toxic lime', 'Cobalt fire'],
  nouns: ['shelf', 'hoof', 'tier', 'stair', 'fan', 'ledge'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), size = ctx.g.tipSize ?? 1
    stock.stem(ctx, m, sk)
    const wood = woodCentre(sk); for (const t of sk.tips) t.wood = wood // the shelves are built into the wood they grow on
    const trunk = sk.limbs[0], rs = trunk.nodes.map(n => n.r)
    moss(ctx.fork('moss'), m, trunk.nodes.map(n => n.p), t => rs[Math.round(t * (rs.length - 1))], { amount: ctx.genome.form === 'log' ? 1.4 : 0.6, avoid: sk.tips.map(t => ({ p: t.p, r: (t.cap ?? ctx.height * 0.15) * size * 2.2 })) })
    ctx.load = share(ctx, sk.tips.map(t => (t.cap ?? ctx.height * 0.15) * size), 5)
    sk.tips.forEach((t, i) => { m.bind(0, 0).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('shelf' + i), m, frame(t.p, UP, t.dir), (t.cap ?? ctx.height * 0.15) * size, t) })
  },
})

defineFamily({
  id: 'sporelamp', name: 'Sporelamps', habitat: 'rot', echo: "puffballs, earthstars, slime moulds and bird's nest fungi",
  about: 'Globes that split into stars and stand on the points, lamps on shaggy stalks, cups of lit eggs, and slimes that spread glossy veins and raise forests of sporangia hung with drops.',
  height: [0.3, 1.2], form: { starfield: 3, lampstalk: 3, slimeweb: 2.5, nestcups: 2 }, stem: { shaggy: 1 }, tip: { earthstar: 3, puffball: 2, nestcup: 1.5 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.012, 0.025], arms: [2, 7], spread: [0.2, 0.9], wander: [0.1, 0.6], flare: [0.2, 0.8], lean: [0, 0.4], tipSize: [0.85, 1.15], coverDensity: [0.5, 1.5] },
  palettes: ['Sulphur vent', 'Toxic lime', 'Mango shade', 'Pearl moth', 'Dust lily', 'Royal rot', 'Kelp forge', 'Copper dusk', 'Night orchid', 'Jade smoke', 'Ultraviolet', 'Blood moon', 'Verdigris', 'Hot spring'],
  nouns: ['lamp', 'star', 'puff', 'nest', 'spore', 'globe'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), size = ctx.g.tipSize ?? 1
    if (sk.slime) return slime(ctx, m)
    const form = ctx.genome.form, tip = form === 'nestcups' ? 'nestcup' : form === 'starfield' && ctx.genome.tip === 'nestcup' ? 'earthstar' : ctx.genome.tip
    ctx.load = share(ctx, sk.tips.map(t => (t.cap ?? ctx.height * 0.15) * size), 3)
    if (form !== 'starfield') stock.stem(ctx, m, sk)
    cords(ctx.fork('cords'), m, sk.limbs.map(l => ({ p: l.nodes[0].p })), { reach: 0.16, per: [3, 5], glow: 0.3, color: lampColours(ctx).skin })
    sk.tips.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[tip](ctx.fork('lamp' + i), m, frame(t.p, t.sunk ? UP : steer(t.dir, UP, 0.5)), (t.cap ?? ctx.height * 0.15) * size, t) })
  },
})

/** A slime: veins over the ground, tufts of sporangia standing on them, strands slung between their heads, dripping. */
function slime(ctx, m) {
  const H = ctx.height, rng = ctx.fork('slime').rng, pts = plasmodium(ctx.fork('veins'), m, [0, 0, 0], H * 0.6, H * 0.055)
  const kinds = [rng.pick(['ball', 'column', 'drop'])]; if (rng.chance(0.4)) kinds.push(rng.pick(['ball', 'column', 'drop']))
  const tufts = rng.int(5, 9), heads = [], near = pts.filter(q => q.depth <= 2)
  for (let c = 0; c < tufts; c++) {
    const at = near[rng.int(0, near.length - 1)], k = Math.round(rng.int(6, 15) * (ctx.g.coverDensity ?? 1)), kind = kinds[c % kinds.length], tall = rng.range(0.4, 1)
    for (let i = 0; i < k; i++) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * H * 0.11, p = [at.p[0] + Math.cos(a) * d, 0, at.p[2] + Math.sin(a) * d], h = H * tall * rng.range(0.55, 1), lean = mul([Math.cos(a), 0, Math.sin(a)], rng.range(0, 0.6))
      m.bind(0, 0); sporangium(ctx.fork('sp' + c + '_' + i), m, frame(p, UP), h, kind, lean); heads.push(add(mad(p, UP, h * (kind === 'column' ? 0.4 : 0.72)), mul(lean, h * 0.12)))
    }
  }
  // Strands between near heads, a few drops on each.
  for (let i = 0, n = Math.round(heads.length * 0.4); i < n; i++) {
    const a = heads[rng.int(0, heads.length - 1)], b = heads.filter(q => q !== a).sort((x, y) => Math.hypot(...sub(x, a)) - Math.hypot(...sub(y, a)))[rng.int(1, 4)]
    if (b && Math.hypot(...sub(a, b)) < H * 0.4) { m.bind(0.5, rng.next()); strand(ctx.fork('st' + i), m, a, b, H * 0.004, rng.int(0, 3)) }
  }
}

defineFamily({
  id: 'shardplant', name: 'Shardplants', habitat: 'dryland', echo: 'nothing: half crystal, half root',
  about: 'Living roots that grow faceted crystals the way other plants grow buds: each sits in veined sheaths, roots climb it, and phantom layers and a lit core grow inside.',
  height: [0.5, 2], form: { druse: 3, obelisk: 2, crystalfingers: 2, rhizome: 2 }, stem: { roots: 1 }, tip: { shard: 1 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.04, 0.07], arms: [2, 7], spread: [0.2, 0.9], wander: [0.1, 0.6], lean: [0, 0.4], tipSize: [0.85, 1.15] },
  palettes: ['Glacier vein', 'Ultraviolet', 'Night orchid', 'Void bloom', 'Sea glass', 'Pearl moth', 'Cobalt fire', 'Bruised plum', 'Hot spring', 'Jade smoke', 'Salt rose', 'Deep lagoon', 'Toxic lime', 'Coral noon'],
  nouns: ['shard', 'prism', 'spire', 'geode', 'root', 'facet'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), size = ctx.g.tipSize ?? 1, rng = ctx.fork('loose').rng
    stock.stem(ctx, m, sk)
    for (const l of sk.limbs) if (!l.depth && l.nodes[0].p[1] < l.nodes[0].r) runners(ctx.fork('run' + sk.limbs.indexOf(l)), m, l.nodes[0].p, l.nodes[0].r * 1.6, rng.int(4, 7), ctx.height * 0.28)
    // Loose shards half sunk in the dry ground round the foot.
    const o = ctx.once('shard', r => shardOptions(r, ctx.g))
    for (let c = 0, k = rng.int(0, 2); c < k; c++) { const a0 = rng.range(0, TAU), d = ctx.height * rng.range(0.3, 0.55); for (let i = 0, n = rng.int(2, 4); i < n; i++) { const a = a0 + rng.range(-0.08, 0.08), q = d + rng.range(-0.04, 0.04) * ctx.height, r = ctx.height * rng.range(0.008, 0.018), p = [Math.cos(a) * q, -r * 0.6, Math.sin(a) * q]; m.bind(0, 0); crystal(ctx.fork('loose' + c + '_' + i), m, frame(p, norm([Math.cos(a + i) * 0.7, rng.range(0.4, 1), Math.sin(a + i) * 0.7])), r, o, rng.range(2.5, 4.5), m => rootAt(m, p)) } }
    sk.tips.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('shard' + i), m, frame(t.p, t.dir), (t.cap ?? ctx.height * 0.15) * size, t) })
  },
})

defineFamily({
  id: 'orbweaver', name: 'Orbweavers', habitat: 'rot', echo: 'nothing: plants that hold a light in the air',
  about: 'Each holds a lit seed it never touches: hung in a lantern of ribs and veins, pinned inside rings within rings, circled by petals on hairs, or caught at the hub of a web spun between its stems.',
  height: [0.8, 2.4], form: { orbstalk: 3, nodding: 2.5, webframe: 2 }, stem: { ringed: 1 }, tip: { lantern: 3, armillary: 2.5, orbit: 2 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.01, 0.022], arms: [2, 6], spread: [0.2, 0.9], wander: [0.1, 0.5], flare: [0.2, 0.7], lean: [0, 0.4], tipSize: [0.85, 1.2] },
  palettes: ['Void bloom', 'Night orchid', 'Ultraviolet', 'Deep lagoon', 'Glacier vein', 'Royal rot', 'Blood moon', 'Cobalt fire', 'Ember reef', 'Copper dusk', 'Bruised plum', 'Jade smoke', 'Hot spring', 'Sea glass'],
  nouns: ['orb', 'lantern', 'weaver', 'cradle', 'loom', 'halo'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), size = ctx.g.tipSize ?? 1, rng = ctx.fork('orb').rng, o = ctx.once('orb', r => orbOptions(r, ctx.g)), H = ctx.height
    stock.stem(ctx, m, sk)
    ctx.load = share(ctx, sk.tips.map(t => (t.cap ?? ctx.height * 0.15) * size), 2.5)
    for (const l of sk.limbs) if (l.nodes[0].p[1] < 0.01) leaves(ctx.fork('leaf' + sk.limbs.indexOf(l)), m, l.nodes[0].p, rng.int(3, 6), H * rng.range(0.1, 0.18))
    if (sk.web) {
      // Anchor the web on each stem, spin it, and hang a head at the hub.
      const anchors = sk.limbs.flatMap(l => [0.45, 0.72, 0.95].map(f => limbAt(l, limbAt(l, 0).length * f))), hub = [0, 0, 0]
      for (const q of anchors) for (let i = 0; i < 3; i++) hub[i] += q.p[i] / anchors.length
      hub[1] *= 1.05
      const at = web(ctx.fork('web'), m, hub, anchors, o)
      const R = H * 0.22 * size, k = { lantern: 0.6 * (o.squash * 1.05), armillary: 0.62 * 1.25, orbit: 0.75 * 0.9 }[ctx.genome.tip] ?? 0.6
      m.bind(at.flex, at.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('hub'), m, frame(mad(hub, UP, -R * k), UP), R, { hold: { pivot: hub, rigid: true } }) // caught at the hub, it moves with the threads
      sk.tips.forEach(t => { m.at().bind(t.flex, t.phase).flex(0); seed(ctx.fork('bud'), m, mad(t.p, t.dir, t.cap * 0.4), t.cap * 0.4, o) })
      return
    }
    // A head keeps clear of the other stalks, or its petals and rings swing through them.
    const [room, along] = HEAD_ROOM[ctx.genome.tip] ?? [1, 0.8]
    sk.tips.forEach((t, i) => {
      const y = t.hang ? [0, -1, 0] : steer(t.dir, UP, 0.5); let R = (t.cap ?? ctx.height * 0.15) * size
      for (let k = 0; k < 8; k++) { const c = mad(t.p, y, R * along), d = Math.min(...sk.limbs.filter(l => l !== t.limb && l.nodes.at(-1).p !== t.limb.nodes[0].p || l.nodes.at(-1).p === t.limb.nodes[0].p && t.hang).flatMap(l => l.nodes.map(n => len(sub(n.p, c)) - n.r)), 1e9); if (d > R * room * 1.05 || R < (t.cap ?? 0) * size * 0.5) break; R *= 0.9 }
      m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('orb' + i), m, frame(t.p, y), R, t)
    })
  },
})

/** Lance leaves round a foot, arching out and down, veined. Rooted on the foot, so they swell with it. */
function leaves(ctx, m, p, n, L) {
  const { rng, pal } = ctx, C = orbColours(ctx)
  m.at().bind(0, 0).skin(0.6, 0.4).glow().root([p[0], 0, p[2]], UP, false)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.3, 0.3), d = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], l = L * rng.range(0.7, 1.2), w = l * rng.range(0.12, 0.2), ph = rng.next()
    surface(m, ctx.k(4, 2), ctx.k(10, 5), (u, v) => { const s = u * 2 - 1, wv = w * Math.sin(Math.PI * Math.min(1, v * 1.1)) ** 0.7, arch = Math.sin(v * Math.PI * 0.8) * l * 0.35 - v * v * l * 0.25; return [p[0] + d[0] * v * l + side[0] * s * wv, Math.max(0.002, arch + Math.abs(s) * wv * 0.3), p[2] + d[2] * v * l + side[2] * s * wv] },
      { thin: true, paint: (u, v) => { const mid = smooth(0.15, 0, Math.abs(u - 0.5)); m.flex(l * 0.08, v, ph).ink(shade(pal.leafAt(0.15 + 0.7 * v), 0.8 + 0.3 * mid), 0.5 + 0.5 * v) } })
  }
  m.flex(0).at()
}

defineFamily({
  id: 'murmur', name: 'Murmurs', habitat: 'rot', echo: 'nothing: fields of listening organs',
  about: 'Horns, ears and dishes on sinewy stalks, every one turned to the same bearing, sized in a harmonic series like pipes, with skins stretched across their throats.',
  height: [0.6, 2], form: { chorus: 3, pipes: 2.5, candelabra: 2 }, stem: { sinew: 1 }, tip: { horn: 3, ear: 2.5, dish: 2 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.012, 0.025], arms: [2, 7], spread: [0.2, 0.9], wander: [0.1, 0.5], flare: [0.2, 0.8], lean: [0, 0.3], tipSize: [0.85, 1.2] },
  palettes: ['Bruised plum', 'Salt rose', 'Copper dusk', 'Dust lily', 'Pearl moth', 'Coral noon', 'Royal rot', 'Ember reef', 'Night orchid', 'Jade smoke', 'Verdigris', 'Mango shade', 'Blood moon', 'Hot spring'],
  nouns: ['murmur', 'ear', 'horn', 'choir', 'echo', 'hush'],
  build(ctx, m) {
    // The forms are told how much room each head needs across, so a row of pipes spaces its stalks to fit them.
    const room = { horn: 0.5, ear: 0.85, dish: 0.58 }[ctx.genome.tip] ?? 0.6
    const sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, room }), size = ctx.g.tipSize ?? 1, rng = ctx.fork('murmur').rng, o = murmurOpts(ctx), C = murmurColours(ctx), H = ctx.height
    stock.stem(ctx, m, sk)
    ctx.load = share(ctx, sk.tips.map(t => (t.cap ?? ctx.height * 0.15) * size), 4)
    const feet = sk.limbs.filter(l => !l.depth).map(l => l.nodes[0])
    if (sk.row && feet.length > 1) { // the rhizome the row stands on
      const pts = curve(feet.map(n => [n.p[0], n.r * 0.6, n.p[2]]), ctx.k(30, 10)), r0 = feet[0].r
      m.at().bind(0, 0).flex(0).skin(0.35, 0.5); stemTube(m, pts, { sides: ctx.sides(10), cap: 'round', radius: t => r0 * mix(1.1, 0.6, t) * (1 + 0.2 * Math.sin(t * 40)), paint: (t, a, p) => m.ink(C.stalk(0.15 + 0.2 * t), ctx.ground(p) * 0.8).glow() })
    } else cords(ctx.fork('cords'), m, feet.map(n => ({ p: n.p })), { reach: 0.22, per: [3, 5], width: 0.004, glow: 0.15, color: C.stalk })
    for (const n of feet) leaves(ctx.fork('leaf' + feet.indexOf(n)), m, n.p, rng.int(2, 4), H * rng.range(0.06, 0.12))
    const other = { horn: 'ear', ear: 'dish', dish: 'horn' }[ctx.genome.tip] ?? 'horn'
    // Neighbouring heads keep out of each other: the smaller of two that would meet gives way a little, so the series still reads.
    const kinds = sk.tips.map((t, i) => o.second && i % 3 === 2 ? other : ctx.genome.tip), Rs = sk.tips.map(t => (t.cap ?? ctx.height * 0.15) * size), R0 = [...Rs]
    for (let pass = 0; pass < 10; pass++) {
      let moved = false
      for (let i = 0; i < Rs.length; i++) for (let j = i + 1; j < Rs.length; j++) {
        const A = headBall(ctx, kinds[i], sk.tips[i].p, sk.tips[i].dir, Rs[i]), B = headBall(ctx, kinds[j], sk.tips[j].p, sk.tips[j].dir, Rs[j])
        if (len(sub(A.c, B.c)) > A.r + B.r + H * 0.015) continue
        const [a, b] = Rs[i] < Rs[j] ? [i, j] : [j, i]
        if (Rs[a] > R0[a] * 0.6) { Rs[a] *= 0.92; moved = true } else if (Rs[b] > R0[b] * 0.8) { Rs[b] *= 0.92; moved = true }
      }
      if (!moved) break
    }
    sk.tips.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[kinds[i]](ctx.fork('ear' + i), m, frame(t.p, t.dir), Rs[i], t) })
  },
})

defineFamily({
  id: 'wyrmroot', name: 'Wyrmroots', habitat: 'canopy', echo: 'nothing: colossal roots with no tree',
  about: 'Roots the size of trees with no tree to feed: they arch in and out of the soil, curl into croziers or open like hands, and carry small gardens of ferns, caps and lit bulbs on their backs.',
  height: [3, 9], form: { wyrm: 3, rootgate: 2, rootcrown: 2.5 }, stem: { wyrm: 1 }, tip: { garden: 1 }, cover: { bare: 1 }, growth: { none: 1 },
  genes: { girth: [0.05, 0.085], arms: [2, 7], spread: [0.2, 0.9], wander: [0.1, 0.5], tipSize: [0.85, 1.2], coverDensity: [0.5, 1.5] },
  palettes: ['Kelp forge', 'Verdigris', 'Jade smoke', 'Copper dusk', 'Royal rot', 'Toxic lime', 'Mango shade', 'Deep lagoon', 'Night orchid', 'Bruised plum', 'Blood moon', 'Dust lily', 'Sea glass', 'Hot spring'],
  nouns: ['root', 'wyrm', 'coil', 'arch', 'crook', 'hand'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx), size = ctx.g.tipSize ?? 1, rng = ctx.fork('gardens').rng, H = ctx.height
    stock.stem(ctx, m, sk)
    // Gardens on the backs of the big roots, where they run level enough to hold soil and no other root passes close.
    const spots = [], clear = (l, n) => sk.limbs.every(k => k === l || k.nodes.every(o => len(sub(o.p, n.p)) > o.r + n.r + H * 0.2))
    for (const l of sk.limbs.filter(l => !l.depth)) for (let i = 2; i < l.nodes.length - 2; i++) { const a = l.nodes[i - 1], b = l.nodes[i + 1], d = norm(sub(b.p, a.p)); if (Math.abs(d[1]) < 0.55 && l.nodes[i].p[1] > l.nodes[i].r && clear(l, l.nodes[i])) spots.push({ ...l.nodes[i], along: d, limb: l }) }
    const n = Math.min(spots.length, Math.round(rng.range(2, 6) * (ctx.g.coverDensity ?? 1))), gardens = []
    for (let i = 0; i < n; i++) gardens.push(spots.splice(rng.int(0, spots.length - 1), 1)[0])
    ctx.load = share(ctx, [...gardens.map(() => H * 0.08), ...sk.tips.map(() => H * 0.04)], 6)
    // Each garden lies along its root, on the skin itself, and knows how the root curves away under it.
    gardens.forEach((q, i) => { const r = wyrmRadius(ctx, q.p, q.r); m.bind(q.flex, q.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('garden' + i), m, frame(mad(q.p, UP, r), UP, q.along), H * rng.range(0.1, 0.16) * size, { bed: r, axis: axisOf(q.limb) }) })
    // A garden on a free tip is as big as the room the rest of the root leaves it: a hook curls back close round its own tip.
    sk.tips.forEach((t, i) => {
      const r = wyrmRadius(ctx, t.p, t.r) * 0.45, end = t.node.len, room = Math.min(...sk.limbs.flatMap(l => l.nodes.filter(n => l !== t.limb || end - n.len > H * 0.15).map(n => len(sub(n.p, t.p)) - wyrmRadius(ctx, n.p, n.r))), 1e9)
      const g = ctx.fork('tipgarden' + i); if (room * 0.7 < H * 0.02) return // curled right against itself: no room
      m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](g, m, frame(t.p, steer(t.dir, UP, 0.6)), Math.min(H * 0.06 * size, room * 0.7), { ...t, bed: r, round: true, axis: axisOf(t.limb) })
    })
  },
})
