// Families of team bloom. See docs/CONTRACTS.md.
// Flowers in air, 0.2 to 5 m. Each family has its own build; their heads are organs too, so crossed species keep them.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, rotate, steer, sub, TAU } from '../core/math.js'
import { surface, tube } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { ORGANS } from '../parts/organs.js'
import { along, around, leafInk, lerp3, nod, petal, petalShape, rosette, shade, stemLeaf, UP } from '../parts/bloom.js'
import { starBud, starOptions } from '../parts/bloom-star.js'
import { faceFrame, maskBud, maskHead, maskOptions } from '../parts/bloom-mask.js'
import { palmate, raceme, spireOptions } from '../parts/bloom-spire.js'
import { globeHead, globeOptions } from '../parts/bloom-globe.js'
import { lotusBud, lotusHead, lotusOptions, pad, pod } from '../parts/bloom-lotus.js'
import { fireHead, fireOptions } from '../parts/bloom-fire.js'
import { bellOptions, hangFrom } from '../parts/bloom-bell.js'

// Stripes and bands look painted on a soft stalk; flowers keep to quiet skins.
const SKINS = { plain: 5, mottled: 2, spotted: 1, marbled: 1 }

/** Leaves at the foot: straps, spoons or lances, one shape per plant. */
function basal(ctx, m, { n = [5, 11], len = [0.12, 0.28], tilt = [0.9, 1.3], kinds = { strap: 2, lance: 2, spoon: 1 }, quilt = 0 } = {}) {
  const c = ctx.fork('basal'), r = c.rng, kind = r.weighted(kinds)
  const shape = petalShape(r, { tip: kind === 'spoon' ? 'round' : r.pick(['point', 'acute']), width: kind === 'strap' ? r.range(0.05, 0.09) : kind === 'spoon' ? r.range(0.18, 0.28) : r.range(0.1, 0.17), at: kind === 'spoon' ? 0.72 : r.range(0.3, 0.5), claw: 0.04, clawLen: kind === 'spoon' ? 0.3 : 0.02, cup: r.range(0.2, 0.7), swirl: 0, curl: 0, ruffle: r.chance(0.35) ? r.range(0.05, 0.2) : 0, waves: r.range(3, 6), venation: kind === 'strap' ? 'fan' : 'pinnate', veins: kind === 'strap' ? 3 : r.int(5, 9), keel: 0.9, reflex: r.range(0.2, 0.6), twist: 0, quilt: kind === 'strap' ? 0 : quilt * r.range(0.5, 1) })
  rosette(c, m, r.int(...n), ctx.height * r.range(...len), shape, leafInk(ctx, m, { lift: -0.05 }), { tilt: r.range(...tilt), r: ctx.height * ctx.g.girth * 0.8 })
}

/** Heads on the tips of a skeleton: the biggest and highest open, some of the rest stay buds. */
function heads(ctx, m, sk, { size, faceOut = 0.4, buds = 0.25, bud }) {
  const tips = [...sk.tips].sort((a, b) => b.p[1] - a.p[1]), n = Math.max(1, Math.round(tips.length * (ctx.g.tipCount ?? 1))), R = ctx.height * size * (ctx.g.tipSize ?? 1) / n ** 0.42, r = ctx.fork('heads').rng
  ctx.headRes = n > 8 ? 0.7 : n > 4 ? 0.85 : 1
  tips.slice(0, n).forEach((t, i) => {
    const f = frame(t.p, nod(t.dir, faceOut * r.range(0.6, 1.2) * (n === 1 ? 0.4 : 1))), c = ctx.fork('head' + i)
    m.bind(t.flex, t.phase).flex(0).glow()
    if (i > 0 && bud && r.chance(buds)) bud(c, m, f, R * r.range(0.6, 0.9), r.range(0, 0.6))
    else ORGANS[ctx.genome.tip](c, m, f, R * r.range(0.8, 1.1), t)
  })
}

defineFamily({
  id: 'starbloom', name: 'Starblooms', habitat: 'bloom', echo: 'daisies, lilies and passion flowers',
  about: 'Radial flowers in layers, ringed with banded threads, and in the middle a strange organ: a disc of florets, a column of anthers, a glowing orb, or another flower rising out of the first.',
  height: [0.3, 2], form: { bouquet: 4, cyme: 2, single: 2 }, stem: { stalk: 1 }, cover: { leafy: 1 }, tip: { starbloom: 1 }, skins: SKINS,
  genes: { girth: [0.007, 0.014], arms: [1, 7], tiers: [1, 2], spread: [0.25, 0.9], droop: [-0.3, 0.3], wander: [0.1, 0.5], flare: [0, 0.4], lean: [0, 0.6], tipSize: [0.8, 1.25], coverDensity: [0.5, 1.4], coverLength: [0.6, 1.3], petals: [0, 1, 0.5, 'Petals', 'tips'], layers: [0, 1, 0.5, 'Petal layers', 'tips'] },
  headSize: 0.24, nouns: ['star', 'bloom', 'daisy', 'lily', 'wheel'],
  build(ctx, m) {
    const sk = stock.skeleton(ctx)
    stock.stem(ctx, m, sk); stock.cover(ctx, m, sk); basal(ctx, m)
    heads(ctx, m, sk, { size: 0.27, faceOut: 0.45, bud: (c, m2, f, R, open) => starBud(c, m2, f, R, c.once('starbloom', rng => starOptions(rng, c, c.family.star)), open) })
  },
})

/** Glossy leaves in two ranks at the foot, each arching out over the last. */
function ranked(ctx, m, n, L, { width = [0.22, 0.32], tilt = 1.15, reflex = [0.3, 0.7] } = {}) {
  const r = ctx.rng, a0 = r.range(0, TAU), shape = petalShape(r, { tip: r.pick(['round', 'point']), width: r.range(...width), at: r.range(0.45, 0.6), claw: 0.08, clawLen: 0.02, cup: r.range(0.06, 0.2), swirl: 0, curl: 0, twist: 0, ruffle: r.chance(0.3) ? 0.06 : 0, venation: 'pinnate', veins: r.int(6, 10), keel: 0.6, reflex: 0 })
  const pal = ctx.pal, ink = (s, y, v) => m.ink(lerp3(shade(pal.leafAt(0.08 + y * 0.5), 0.7 + 0.3 * Math.abs(s)), pal.top, v * 0.25), 0.5 + 0.5 * y).skin(0.35, 0.75, 0.1).glow()
  m.bind(0, 0)
  for (let i = 0; i < n; i++) { const a = a0 + (i % 2) * Math.PI + r.range(-0.35, 0.35), k = 1 - 0.1 * i; petal(ctx, m, around({ o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }, a, tilt * r.range(0.8, 1.1) - i * 0.06, ctx.height * 0.01, ctx.height * 0.005 * i), L * k * r.range(0.85, 1.1), { ...shape, reflex: r.range(...reflex) }, { paint: ink, phase: i * 0.21, sway: 0.05, nu: 10, nv: 14, stem: true }) }
}
/** Aerial roots crawling out over the ground, silver with green tips. */
function roots(ctx, m, n) {
  const r = ctx.rng, H = ctx.height, pal = ctx.pal, silver = lerp3(pal.stemAt(0.25), [0.55, 0.6, 0.58], 0.55)
  m.at().bind(0, 0).flex(0).glow()
  for (let i = 0; i < n; i++) {
    const a = r.range(0, TAU), L = H * r.range(0.18, 0.35), w = H * r.range(0.007, 0.01), pts = []; let p = [Math.cos(a) * H * 0.02, H * 0.03, Math.sin(a) * H * 0.02], d = norm([Math.cos(a), -0.4, Math.sin(a)]), turn = r.range(-1, 1) * 2
    for (let j = 0; j <= 14; j++) { pts.push([p[0], Math.max(w * 0.9, p[1]) + w * 1.5 * Math.sin(j * 0.9 + a) ** 2 * (j / 14), p[2]]); p = mad(p, d, L / 14); const b = Math.atan2(d[2], d[0]) + turn * 0.18 + r.range(-0.3, 0.3); d = [Math.cos(b), d[1] * 0.5, Math.sin(b)] }
    tube(m, pts, { sides: ctx.sides(7), radius: t => w * (1 - 0.3 * t), cap: 'round', keepRoot: true, paint: t => m.root(pts[Math.round(t * 14)], UP, false).skin(0.3, 0.55).ink(lerp3(silver, pal.leafAt(0.7), smooth01(t, 0.85, 1)), ctx.ground([0, w, 0]) * (0.8 + 0.2 * t)) })
  }
}
const smooth01 = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Orchid sprays: flowers alternate along each arch, buds at the end, on short twisted stalks. */
function orchid(ctx, m, o) {
  const sk = stock.skeleton(ctx), r = ctx.fork('spray').rng, H = ctx.height, pal = ctx.pal
  stock.stem(ctx, m, sk)
  ranked(ctx.fork('leaves'), m, r.int(3, 6), H * r.range(0.3, 0.42))
  roots(ctx.fork('roots'), m, r.int(0, 4))
  const k = Math.round(mix(4, 10, ctx.g.flowers ?? 0.5)), nb = r.int(1, 3), secund = r.chance(0.6), twin = r.chance(0.2)
  sk.limbs.forEach((l, li) => {
    const tip = l.nodes[l.nodes.length - 1].p, base = l.nodes[0].p, outv = norm([tip[0] - base[0] + 1e-4, 0, tip[2] - base[2]]), side = norm(cross(UP, outv)), t0 = r.range(0.3, 0.5), total = k + nb
    // Flowers as wide as the gap between them, a little more where they alternate sides.
    const gap = l.nodes[l.nodes.length - 1].len * (0.985 - t0) / (total - 1), R0 = Math.min(H * 0.17, gap * (secund ? 0.95 : 1.25)) * (ctx.g.tipSize ?? 1)
    for (let j = 0; j < total; j++) {
      const t = mix(t0, 0.985, j / (total - 1)), q = along(l, t), isBud = j >= k, Rj = R0 * (1 - 0.22 * j / total) * (isBud ? mix(0.45, 0.25, (j - k) / nb) : 1)
      for (const s of twin && !isBud ? [1, -1] : [secund ? 1 : j % 2 ? 1 : -1]) {
        const D = norm(add(add(mul(side, s * 0.85), mul(outv, 0.3)), [0, -0.15, 0])), b = add(q.p, mul(norm(add(mul(D, 0.75), [0, -0.4, 0])), Rj * (isBud ? 0.5 : 0.75))), mid = add(lerp3(q.p, b, 0.5), [0, Rj * 0.12, 0])
        m.bind(q.flex, q.phase).flex(0).glow()
        // The flower stalk is a little stem; the flower pivots where it hangs from it.
        tube(m.at(), [q.p, mid, b], { sides: ctx.sides(6), radius: t2 => q.r * mix(0.5, 0.35, t2), cap: 'none', twist: 3, keepRoot: true, section: a => 1 - 0.12 * Math.abs(Math.cos(a * 3)), paint: t2 => m.root(t2 < 0.5 ? lerp3(q.p, mid, t2 * 2) : lerp3(mid, b, t2 * 2 - 1), D, false).skin(0.4, 0.5).ink(lerp3(pal.stemAt(0.85), pal.leafAt(0.5), t2), 0.7 + 0.3 * t2) })
        const c = ctx.fork(`mask${li}:${j}:${s}`)
        if (isBud) maskBud(c, m, frame(b, norm(add(D, [0, -0.3, 0]))), Rj)
        else maskHead(c, m, faceFrame(b, D), Rj * r.range(0.92, 1.05), o)
      }
    }
  })
}

/** Irises: flat fans of sword leaves, upright scapes, each flower in a pair of green spathes. */
function iris(ctx, m, o) {
  const sk = stock.skeleton(ctx), r = ctx.fork('fans').rng, H = ctx.height, pal = ctx.pal
  stock.stem(ctx, m, sk)
  const sword = petalShape(r, { tip: 'point', width: r.range(0.045, 0.07), at: 0.55, full: 0.35, claw: 0.05, clawLen: 0.01, cup: 0.12, swirl: 0, curl: 0, twist: 0, ruffle: 0, venation: 'fan', veins: 4, keel: 1.2, reflex: 0 })
  const ink = leafInk(ctx, m, { veinK: 0.25 }), fans = r.int(1, 3)
  m.bind(0, 0)
  for (let k = 0; k < fans; k++) {
    const a = r.range(0, TAU), n = r.int(6, 10), spread = r.range(0.6, 1.1), off = k ? [Math.cos(a) * H * 0.07, 0, Math.sin(a) * H * 0.07] : [0, 0, 0]
    for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5, tilt = Math.abs(u) * spread, side = u < 0 ? a + Math.PI : a; petal(ctx, m, { ...around({ o: add(off, [Math.cos(side) * Math.abs(u) * H * 0.04, 0, Math.sin(side) * Math.abs(u) * H * 0.04]), x: [1, 0, 0], y: UP, z: [0, 0, 1] }, side, tilt, 0, 0, Math.PI / 2) }, H * r.range(0.5, 0.8) * (1 - Math.abs(u) * 0.5), { ...sword, reflex: r.range(0.05, 0.35) * (0.5 + Math.abs(u)), twist: r.range(-0.3, 0.3) }, { paint: ink, phase: i * 0.11 + k, sway: 0.05, nu: 5, nv: 14, stem: true }) }
  }
  const R = H * 0.17 * (ctx.g.tipSize ?? 1) / Math.max(1, sk.tips.length) ** 0.3
  sk.tips.forEach((t, i) => {
    const f = frame(t.p, steer(t.dir, UP, 0.6)), c = ctx.fork('iris' + i)
    m.bind(t.flex, t.phase).flex(0).glow()
    maskHead(c, m, f, R * r.range(0.9, 1.1), o)
    const spathe = { ...sword, width: 0.16, cup: 0.9, reflex: 0.15, keel: 0.6 }
    for (const s of [0, Math.PI]) petal(c, m, around(f, s + r.range(-0.3, 0.3), 0.25, R * 0.06, -R * 0.35), R * 0.75, spathe, { paint: ink, phase: t.phase, sway: 0.03, nu: 6, nv: 9, pivot: [f.o, f.y] })
    if (r.chance(0.6)) maskBud(c, m, frame(mad(t.p, sub(f.x, f.y), R * 0.2), norm(add(f.y, mul(f.x, 0.5)))), R * 0.45, [f.o, f.y])
  })
}

defineFamily({
  id: 'maskflower', name: 'Maskflowers', habitat: 'bloom', echo: 'orchids and irises',
  about: 'Two-sided flowers: a hood, wings that may run out into long twisted ribbons, and a patterned landing lip, flared, fringed, bearded, or blown into a slipper that glows from inside like a lantern.',
  height: [0.35, 1.5], form: { arch: 3, bouquet: 1 }, stem: { stalk: 1 }, cover: { bare: 1 }, tip: { maskflower: 1 }, skins: SKINS,
  genes: { girth: [0.006, 0.011], arms: [1, 3], spread: [0, 0.5], droop: [-0.3, 0.2], wander: [0.05, 0.3], flare: [0, 0.2], lean: [0, 0.3], tipSize: [0.85, 1.2], flowers: [0, 1, 0.5, 'Flowers per spray', 'tips'] },
  headSize: 0.12, nouns: ['mask', 'lip', 'slipper', 'moth', 'lantern'],
  build(ctx, m) {
    const plan = ctx.genome.form === 'arch' ? 'orchid' : 'iris', o = ctx.once('maskflower', rng => maskOptions(rng, ctx, { plan }))
    plan === 'orchid' ? orchid(ctx, m, o) : iris(ctx, m, o)
  },
})

defineFamily({
  id: 'spiretower', name: 'Spiretowers', habitat: 'bloom', echo: 'foxgloves, lupins and delphiniums',
  about: 'Tall spikes that open from the bottom up, buds tight at the top: bells that hang glowing clappers, pea flowers or spurred stars, on single towers, clumps, candelabras or corkscrews.',
  height: [0.6, 3], form: { spires: 1 }, stem: { stalk: 1 }, cover: { bare: 1 }, tip: { spiretower: 1 }, skins: SKINS,
  genes: { girth: [0.008, 0.016], arms: [1, 5], tiers: [1, 2], spread: [0, 0.6], wander: [0, 0.3], flare: [0, 0.3], lean: [0, 0.3], tipSize: [0.8, 1.2] },
  headSize: 0.1, nouns: ['spire', 'tower', 'bell', 'candle', 'steeple'],
  build(ctx, m) {
    const o = ctx.once('spiretower', rng => spireOptions(rng, ctx)), sk = stock.skeleton(ctx), H = ctx.height, r = ctx.fork('spikes').rng
    if (o.helix) for (const l of sk.limbs) for (const q of l.nodes) { const k = smooth01(q.u, 0.2, 0.6) * H * o.helix.r * (l.depth ? 0.6 : 1), a = o.helix.turns * TAU * q.u; q.p = [q.p[0] + Math.cos(a) * k, q.p[1], q.p[2] + Math.sin(a) * k] }
    stock.stem(ctx, m, sk)
    if (o.leaf === 'palmate') {
      const c = ctx.fork('palmate'), ink = leafInk(ctx, m), k = c.rng.int(5, 11), n = c.rng.int(6, 11)
      m.bind(0, 0)
      for (let i = 0; i < n; i++) { const a = i * 2.4 + c.rng.range(-0.2, 0.2), d = [Math.cos(a), 0.15, Math.sin(a)]; palmate(c, m, [Math.cos(a) * H * 0.01, H * 0.01, Math.sin(a) * H * 0.01], norm(d), H * c.rng.range(0.16, 0.26) * (1 - i * 0.03), k, ink, i * 0.1) }
    } else basal(ctx, m, o.leaf === 'broad' ? { n: [6, 12], len: [0.16, 0.3], tilt: [1, 1.35], kinds: { spoon: 2, lance: 1 }, quilt: 1.6 } : { len: [0.15, 0.3], quilt: 0.6 })
    const size = H * o.size * (ctx.g.tipSize ?? 1) / Math.max(1, sk.limbs.length) ** 0.2, lr = ctx.fork('stemleaves'), shape = petalShape(lr.rng, { tip: 'point', width: lr.rng.range(0.14, 0.24), at: 0.35, claw: 0.1, clawLen: 0.01, cup: 0.3, swirl: 0, curl: 0, twist: 0, ruffle: 0.05, venation: 'pinnate', veins: 6, keel: 0.8, reflex: 0.3, quilt: o.leaf === 'broad' ? 1 : 0 }), ink = leafInk(ctx, m)
    // Leaves climb the bare stem below the flowers, smaller as they go.
    for (const l of sk.limbs) { const t1 = l.depth ? 0.25 : o.from, k = Math.round(lr.rng.range(2, 5) * t1 / 0.4); for (let i = 0; i < k; i++) { const t = mix(l.depth ? 0.08 : 0.05, t1 - 0.04, (i + 0.5) / k), q = along(l, t), a = i * 2.4 + lr.rng.range(0, 1), x = norm(cross(q.dir, [Math.cos(a), 0, Math.sin(a)])), n = norm(cross(x, q.dir)); stemLeaf(lr, m, { ...q, n, p: mad(q.p, n, q.r * 0.6), a }, H * 0.14 * (1 - 0.6 * i / k) * (l.depth ? 0.6 : 1), shape, ink, { up: 1, droop: 0.2 }) } }
    sk.limbs.forEach((l, i) => raceme(ctx.fork('raceme' + i), m, l, o, size * (l.depth ? 0.8 : 1), l.depth ? 0.3 : o.from))
  },
})

defineFamily({
  id: 'sporeglobe', name: 'Sporeglobes', habitat: 'bloom', echo: 'alliums, dandelions and sea hollies',
  about: 'Perfect spheres on stems, laid out by the golden angle: star umbels, seed clocks letting parachutes go on the air, spiny cones on metal ruffs, and netted cages with a light floating inside.',
  height: [0.3, 2.2], form: { single: 3, bouquet: 3, cyme: 2 }, stem: { stalk: 1 }, cover: { bare: 1 }, tip: { sporeglobe: 1 }, skins: SKINS,
  genes: { girth: [0.006, 0.013], arms: [1, 6], tiers: [1, 2], spread: [0.1, 0.7], droop: [-0.2, 0.15], wander: [0.05, 0.35], flare: [0, 0.3], lean: [0, 0.4], tipSize: [0.8, 1.2], florets: [0, 1, 0.5, 'Florets', 'tips'] },
  headSize: 0.15, nouns: ['globe', 'orb', 'clock', 'moon', 'puff'],
  build(ctx, m) {
    const form = ctx.genome.form, pick = { single: { allium: 3, cage: 3, clock: 1 }, bouquet: { clock: 3, allium: 1 }, cyme: { holly: 3, allium: 1 } }[form] ?? { allium: 1 }
    const o = ctx.once('sporeglobe', rng => globeOptions(rng, ctx, { kind: rng.weighted(pick) })), sk = stock.skeleton(ctx), H = ctx.height, r = ctx.fork('globes').rng
    stock.stem(ctx, m, sk)
    if (o.kind === 'clock') {
      const c = ctx.fork('rosette'), sh = petalShape(c.rng, { tip: 'point', width: c.rng.range(0.13, 0.2), at: 0.7, claw: 0.04, clawLen: 0.1, cup: 0.2, swirl: 0, curl: 0, twist: 0, ruffle: 0.1, waves: 4, venation: 'pinnate', veins: 6, keel: 1, reflex: 0.2, lobes: c.rng.int(3, 6), lobeDepth: c.rng.range(0.45, 0.7) })
      rosette(c, m, c.rng.int(7, 14), H * c.rng.range(0.18, 0.3), sh, leafInk(ctx, m), { tilt: c.rng.range(1.15, 1.4), droop: 0.3 })
    } else if (o.kind === 'holly') {
      const c = ctx.fork('spiny'), sh = petalShape(c.rng, { tip: 'acute', width: c.rng.range(0.16, 0.26), at: 0.45, claw: 0.08, clawLen: 0.02, cup: 0.3, swirl: 0, curl: 0, twist: 0, ruffle: 0.2, waves: 5, venation: 'pinnate', veins: 6, keel: 0.8, reflex: 0.3, lobes: c.rng.int(4, 6), lobeDepth: 0.4 }), ink = leafInk(ctx, m, { veinK: 0.6 })
      basal(ctx, m, { n: [4, 8], len: [0.14, 0.22], kinds: { spoon: 1 } })
      for (const l of sk.limbs) if (l.depth < 2) for (let i = 0, k = r.int(1, 2); i < k; i++) { const q = along(l, 0.15 + i * 0.3 + r.range(0, 0.1)), a = r.range(0, TAU), x = norm(cross(q.dir, [Math.cos(a), 0, Math.sin(a)])), n = norm(cross(x, q.dir)); stemLeaf(c, m, { ...q, n, p: mad(q.p, n, q.r * 0.6), a }, H * 0.12 * (l.depth ? 0.6 : 1), sh, ink, { up: 0.6, droop: 0.3 }) }
    } else basal(ctx, m, { n: [5, 10], len: [0.3, 0.5], tilt: [0.45, 0.9], kinds: { strap: 3, lance: 1 } })
    const tips = sk.tips
    const R = H * (tips.length > 1 ? 0.15 : 0.18) * (ctx.g.tipSize ?? 1) / Math.max(1, tips.length) ** 0.42
    tips.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); globeHead(ctx.fork('globe' + i), m, frame(t.p, steer(t.dir, UP, 0.5)), R * r.range(0.8, 1.1) * (i ? 0.9 : 1) * (o.kind === 'holly' ? 1.6 : o.kind === 'clock' ? 1.2 : 1), o) })
  },
})

/** Stalks drawn as skeleton limbs, so they sway and take the stem builder: [{ from, to, r0, r1, bow }]. */
function stalks(rng, list) {
  const G = new Grower(rng)
  for (const s of list) {
    const N = 12, mid = add(lerp3(s.from, s.to, 0.5), s.bow), ph = rng.next(), nodes = []; let len = 0
    for (let i = 0; i <= N; i++) { const t = i / N, p = add(add(mul(s.from, (1 - t) ** 2), mul(mid, 2 * t * (1 - t))), mul(s.to, t * t)); if (i) len += Math.hypot(...sub(p, nodes[i - 1].p)); nodes.push({ p, r: mix(s.r0, s.r1, t), len, phase: ph, u: t }) }
    const limb = { nodes, depth: 0, dir: norm(sub(nodes[N].p, nodes[N - 1].p)) }; G.limbs.push(limb); G.tips.push({ limb, node: nodes[N], p: nodes[N].p, dir: limb.dir, r: s.r1, depth: 0 }); s.limb = limb
  }
  return G.done()
}

defineFamily({
  id: 'mirelotus', name: 'Lotuses', habitat: 'bloom', echo: 'water lilies and lotus',
  about: 'Deep bowls of petals laid by the golden angle over great veined pads: pads that float flat, turn up a coloured wall, cup like funnels, or pour off their edges in strands that end in drops of light.',
  height: [0.4, 2.2], form: { single: 1, clump: 1 }, stem: { stalk: 1 }, cover: { bare: 1 }, tip: { mirelotus: 1 }, skins: { plain: 5, mottled: 2 },
  genes: { girth: [0.006, 0.012], spread: [0.4, 1], tipSize: [0.85, 1.2], pads: [0, 1, 0.5, 'Pads', 'shape'] },
  headSize: 0.15, nouns: ['lotus', 'lily', 'bowl', 'pad', 'chalice'],
  build(ctx, m) {
    const plan = ctx.genome.form === 'single' ? 'lotus' : 'lily', lily = plan === 'lily', o = ctx.once('mirelotus', rng => lotusOptions(rng, ctx, { plan })), r = ctx.fork('mire').rng, H = ctx.height, g = ctx.g
    const W = H * (lily ? 0.75 : 0.7) * (0.7 + 0.5 * g.spread), np = Math.round(mix(lily ? 4 : 3, lily ? 10 : 8, g.pads ?? 0.5)), sw = H * g.girth, a0 = r.range(0, TAU), list = [], pads = [], heads = []
    for (let i = 0; i < np; i++) {
      const q = Math.sqrt((i + 0.6) / np), a = a0 + i * GOLDEN, R = H * (lily ? r.range(0.2, 0.32) : r.range(0.2, 0.3)) * (1.1 - q * 0.3), c = [Math.cos(a) * q * W, 0, Math.sin(a) * q * W]
      const raised = !lily && (o.pad !== 'flat' || r.chance(0.4)), y = raised ? H * r.range(0.25, 0.7) * (1.2 - q * 0.5) : H * 0.012
      const P = { c: [c[0], y, c[2]], R, raised }; pads.push(P)
      if (raised) list.push(P.s = { from: [c[0] * 0.55, 0, c[2] * 0.55], to: [c[0], y - R * 0.02, c[2]], r0: sw * 1.1, r1: sw * 0.8, bow: [0, y * 0.1, 0] })
      else P.runner = { from: [c[0] * 0.3, 0, c[2] * 0.3], to: [c[0], y - R * 0.02, c[2]], r0: sw * 0.9, r1: sw * 0.75, bow: [0, 0, 0] } // a pad on the ground still has its stalk
    }
    const nf = r.int(1, lily ? 3 : 4), Rf = H * (lily ? 0.34 : 0.26) * (g.tipSize ?? 1)
    for (let i = 0; i < nf; i++) {
      // Flowers keep apart, so their petals never cut through each other's.
      const a = a0 + 1.3 + i * 2.4, q = i ? r.range(0.25, 0.6) : r.range(0, 0.2), kind = i === 0 ? 'flower' : r.weighted(lily ? { flower: 2, bud: 1 } : { flower: 2, bud: 2, pod: 1 }), d = i ? Math.max(q * W * (lily ? 0.6 : 1), Rf * (lily ? 1.9 : 1.5)) : q * W * (lily ? 0.6 : 1)
      const top = [Math.cos(a) * d, H * (lily ? r.range(0.1, 0.22) : r.range(0.75, 1) * (i ? 0.85 : 1)), Math.sin(a) * d]
      heads.push({ kind, s: { from: [top[0] * 0.5, 0, top[2] * 0.5], to: top, r0: sw * 1.2, r1: sw * 0.9, bow: [Math.cos(a) * H * 0.05, 0, Math.sin(a) * H * 0.05] } }); list.push(heads[i].s)
    }
    const sk = stalks(r, list); stalks(ctx.fork('runners').rng, pads.filter(P => P.runner).map(P => P.runner))
    // Runners join the plant's own skeleton, so they bend by the same law, but draw their rhythm apart from the stalks.
    for (const P of pads) if (P.runner) { P.s = P.runner; for (const n of P.s.limb.nodes) { n.flex = clamp(n.len / sk.length); n.t = n.flex } sk.limbs.push(P.s.limb) }
    stock.stem(ctx, m, sk)
    pads.forEach((P, i) => { const t = P.s?.limb.nodes.at(-1); m.bind(t ? t.flex : 0.05, t ? t.phase : i * 0.17).flex(0).glow(); pad(ctx.fork('pad' + i), m, P.c, P.R, o, i * 0.17, { tilt: P.raised ? [r.range(-0.15, 0.15), 1, r.range(-0.15, 0.15)] : [0, 1, 0] }) })
    heads.forEach((h, i) => {
      const t = h.s.limb.nodes.at(-1), d = h.s.limb.dir, c = ctx.fork('head' + i)
      m.bind(t.flex, t.phase).flex(0).glow()
      if (h.kind === 'flower') lotusHead(c, m, frame(t.p, steer(d, UP, 0.7)), Rf * (i ? 0.85 : 1), o)
      else if (h.kind === 'bud') lotusBud(c, m, frame(t.p, steer(d, UP, 0.5)), Rf * 0.7, o)
      else pod(c, m, t.p, norm(add(d, [0, -1.2, 0])), Rf * 0.32, o, false)
    })
  },
})

defineFamily({
  id: 'crownfire', name: 'Crownfires', habitat: 'bloom', echo: 'proteas, artichokes and bromeliads',
  about: 'Armoured cones of glossy bracts laid by the golden angle, opening on a furnace of filaments that glow at the tips and throw embers into the air: woody shrubs, silver thistle globes, and tanks of banded leaves holding a lit pool.',
  height: [0.4, 2], form: { thicket: 2, single: 2, clump: 2 }, stem: { stalk: 1 }, cover: { bare: 1 }, tip: { crownfire: 1 }, skins: SKINS,
  genes: { girth: [0.018, 0.035], arms: [1, 3], tiers: [1, 1], spread: [0.3, 0.7], droop: [-0.3, 0.1], wander: [0.1, 0.4], flare: [0.1, 0.5], lean: [0, 0.3], tipSize: [0.85, 1.2], bracts: [0, 1, 0.5, 'Bracts', 'tips'] },
  headSize: 0.15, nouns: ['fire', 'crown', 'torch', 'brazier', 'cone'],
  build(ctx, m) {
    const form = ctx.genome.form, plan = form === 'thicket' ? 'protea' : form === 'single' ? 'artichoke' : 'bromeliad', o = ctx.once('crownfire', rng => fireOptions(rng, ctx, { plan, nest: plan === 'bromeliad' && rng.chance(0.4) })), r = ctx.fork('fire').rng, H = ctx.height, pal = ctx.pal
    let sk
    if (plan === 'bromeliad') { const G = new Grower(r); G.limb([0, 0, 0], [r.range(-0.1, 0.1), 1, r.range(-0.1, 0.1)], H * (o.nest ? r.range(0.12, 0.2) : r.range(0.5, 0.7)), { r0: H * 0.022, r1: H * 0.016, steps: 10, wander: 0.1 }); sk = G.done() }
    else sk = stock.skeleton(plan === 'artichoke' ? { ...ctx, g: { ...ctx.g, girth: ctx.g.girth * 1.4, lean: ctx.g.lean * 0.5 }, genome: ctx.genome, height: H * 0.72 } : ctx)
    stock.stem(ctx, m, sk)
    if (plan === 'protea') {
      const c = ctx.fork('leather'), sh = petalShape(c.rng, { tip: c.rng.pick(['round', 'point']), width: c.rng.range(0.16, 0.24), at: 0.55, claw: 0.06, clawLen: 0.03, cup: 0.35, swirl: 0, curl: 0, twist: 0, ruffle: 0, venation: 'pinnate', veins: 5, keel: 0.7, reflex: -0.05 }), edge = c.rng.chance(0.5)
      const ink = (s2, y, v) => m.ink(lerp3(lerp3(shade(pal.leafAt(0.1 + y * 0.3), 0.8), pal.top, v * 0.3), pal.rim, edge ? smooth01(Math.abs(s2), 0.8, 1) * 0.5 : 0), 0.55 + 0.45 * y).skin(0.25, 0.7).glow()
      for (const l of sk.limbs) { const k = Math.round(c.rng.range(5, 10) * (l.depth ? 0.8 : 0.5)); for (let i = 0; i < k; i++) { const q = along(l, mix(0.25, 0.92, i / k)), a = i * GOLDEN + c.rng.range(0, 0.5), x = norm(cross(q.dir, [Math.cos(a), 0.01, Math.sin(a)])), n = norm(cross(x, q.dir)); stemLeaf(c, m, { ...q, n, p: mad(q.p, n, q.r * 0.6), a }, H * c.rng.range(0.1, 0.15), sh, ink, { up: 1.6, droop: 0.05 }) } }
    } else if (plan === 'artichoke') {
      const c = ctx.fork('thistle'), sh = petalShape(c.rng, { tip: 'acute', width: c.rng.range(0.2, 0.28), at: 0.45, claw: 0.06, clawLen: 0.05, cup: 0.3, swirl: 0, curl: 0, twist: 0, ruffle: 0.15, waves: 5, venation: 'pinnate', veins: 7, keel: 1, reflex: 0.3, lobes: c.rng.int(4, 6), lobeDepth: c.rng.range(0.4, 0.65) }), silver = [0.72, 0.78, 0.78]
      const ink = (s2, y, v) => m.ink(lerp3(lerp3(pal.leafAt(0.1 + y * 0.3), silver, 0.35), [0.9, 0.92, 0.9], v * 0.5), 0.55 + 0.45 * y).skin(0.35, 0.35, 0.15).glow()
      rosette(c, m, c.rng.int(7, 11), H * c.rng.range(0.45, 0.6), sh, ink, { tilt: c.rng.range(0.6, 0.9), droop: 0.55 })
      for (const l of sk.limbs) for (let i = 0; i < 3; i++) { const q = along(l, 0.12 + i * 0.17), a = i * 2.4 + 0.5, x = norm(cross(q.dir, [Math.cos(a), 0.01, Math.sin(a)])), n = norm(cross(x, q.dir)); stemLeaf(c, m, { ...q, n, p: mad(q.p, n, q.r * 0.6), a }, H * (0.3 - i * 0.06), sh, ink, { up: 0.7, droop: 0.4 }) }
    } else {
      // A tank of stiff banded leaves round a lit pool.
      const c = ctx.fork('tank'), sh = petalShape(c.rng, { tip: 'acute', width: c.rng.range(0.08, 0.13), at: 0.3, full: 0.4, claw: 0.1, clawLen: 0.01, cup: 0.5, swirl: 0, curl: 0, twist: 0, ruffle: 0, venation: 'fan', veins: 3, keel: 0.8, reflex: 0 }), bands = c.rng.range(8, 22), blush = c.rng.range(0.3, 0.9), n = c.rng.int(12, 22)
      m.bind(0, 0)
      for (let i = 0; i < n; i++) {
        const k = i / n, a = i * GOLDEN, inner = 1 - k, ink = (s2, y, v) => { const b = 0.5 + 0.5 * Math.sin(y * bands * Math.PI + s2 * 0.5); m.ink(lerp3(shade(lerp3(pal.leafAt(0.1 + y * 0.3), pal.discAt(0.4), blush * (1 - k) * smooth01(y, 0.4, 0) ), 0.75 + 0.25 * b), pal.rim, b * 0.12), 0.5 + 0.5 * y).skin(0.35, 0.6).glow() }
        petal(c, m, around({ o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }, a, mix(1.2, 0.35, inner) + c.rng.range(-0.08, 0.08), H * 0.03, H * 0.005), H * mix(0.5, 0.32, inner) * c.rng.range(0.9, 1.1), { ...sh, reflex: mix(0.7, 0.15, inner) }, { paint: ink, phase: i * 0.13, sway: 0.04, nu: 5, nv: 12, stem: true })
      }
      m.at().root([0, H * 0.035, 0], UP).skin(0.05, 1, 0.4).flex(0)
      surface(m, 16, 2, (u, v) => { const a = u * TAU, rr = H * 0.045 * v; return [Math.cos(a) * rr, H * 0.035, Math.sin(a) * rr] }, { loop: true, paint: () => m.ink(shade(pal.throat, 0.6), 0.5).glow(pal.glow, 0.5 * ctx.lit) })
    }
    // The highest few tips carry heads; the rest stay leafy shoots.
    const tips = [...sk.tips].sort((a, b) => b.p[1] - a.p[1]).slice(0, 6); ctx.headRes = tips.length > 4 ? 0.7 : tips.length > 2 ? 0.85 : 1
    const R = H * (plan === 'artichoke' ? 0.25 : plan === 'bromeliad' ? (o.nest ? 0.24 : 0.16) : 0.22) * (ctx.g.tipSize ?? 1) / Math.max(1, tips.length) ** 0.4
    tips.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); fireHead(ctx.fork('fire' + i), m, frame(t.p, steer(t.dir, UP, 0.6)), R * r.range(0.85, 1.1), o) })
  },
})

defineFamily({
  id: 'bellvine', name: 'Chandeliers', habitat: 'bloom', echo: 'fuchsias and angel trumpets',
  about: 'Flowers that hang from arching canes and weeping boughs: sepals flung back over skirts stacked two, three and four deep, hems hung with drops of light, stamens trailing far below; or long trumpets whose points curl back.',
  height: [0.6, 3], form: { arch: 3, weeping: 2 }, stem: { stalk: 1 }, cover: { bare: 1 }, tip: { bellvine: 1 }, skins: SKINS,
  genes: { girth: [0.008, 0.018], arms: [3, 7], spread: [0.1, 0.6], droop: [-0.6, -0.1], wander: [0.1, 0.4], flare: [0.1, 0.5], lean: [0, 0.3], tipSize: [0.85, 1.2] },
  headSize: 0.1, nouns: ['chandelier', 'bell', 'lantern', 'drop', 'skirt'],
  build(ctx, m) {
    const form = ctx.genome.form, o = ctx.once('bellvine', rng => bellOptions(rng, ctx, { kind: form === 'weeping' ? rng.weighted({ trumpet: 3, chandelier: 2, fuchsia: 1 }) : rng.weighted({ fuchsia: 1, chandelier: 1 }) }))
    const H = ctx.height, sk = stock.skeleton(form === 'weeping' ? { ...ctx, g: { ...ctx.g, spread: 0.45 + ctx.g.spread * 0.5, droop: 0.3 - ctx.g.droop * 0.5 } } : ctx), r = ctx.fork('canes').rng, pal = ctx.pal
    stock.stem(ctx, m, sk)
    const leaf = petalShape(r, { tip: 'acute', width: r.range(0.2, 0.3), at: 0.38, claw: 0.05, clawLen: 0.03, cup: 0.25, swirl: 0, curl: 0, twist: 0, ruffle: 0.06, venation: 'pinnate', veins: 6, keel: 0.8, reflex: 0.35, lobes: r.int(7, 11), lobeDepth: 0.08 }), ink = leafInk(ctx, m, { veinK: 0.45 })
    const L = H * (o.kind === 'trumpet' ? 0.17 : 0.15) * (ctx.g.tipSize ?? 1) / Math.max(1, sk.limbs.length) ** 0.15
    const t0 = form === 'weeping' ? 0.4 : 0.35, gap = L * (o.kind === 'trumpet' ? 1.5 : 1), count = l => Math.max(2, Math.round((l.nodes.at(-1).len - l.nodes[0].len) * (0.98 - t0) / gap)), canes = sk.limbs.filter(l => !(form === 'weeping' && l.depth === 0))
    // Plants that carry many flowers draw each a little coarser.
    ctx.headRes = clamp(16 / canes.reduce((a, l) => a + count(l) * (o.kind === 'trumpet' ? 0.6 : 1.5), 0), 0.5, 1)
    canes.forEach((l, li) => {
      const n = count(l)
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), q = along(l, mix(t0, 0.98, u)), x0 = norm(cross(q.dir, UP)), side = rotate(Math.hypot(...x0) > 0.1 ? x0 : [1, 0, 0], q.dir, i * Math.PI / 2)
        for (const s2 of [1, -1]) { const nn = mul(side, s2); stemLeaf(ctx, m, { ...q, n: nn, p: mad(q.p, nn, q.r * 0.6), a: i }, H * 0.09 * (1 - 0.3 * u), leaf, ink, { up: 0.3, droop: 0.4, nu: 8, nv: 12 }) }
        const open = 1 - smooth01(u, 0.7, 1), per = o.kind === 'trumpet' ? 1 : r.chance(0.35) ? 2 : 1, Lh = L * mix(0.4, 1, open)
        // Nothing trails into the ground: stamens shorten to fit, and the lowest flowers are left off.
        const room = q.p[1] / Lh - 1.1, oh = room < o.stamenLen * o.style ? { ...o, stamenLen: room / o.style } : o
        if (room < 0.5) continue
        for (let k = 0; k < per; k++) hangFrom(ctx.fork(`bell${li}:${i}:${k}`), m, q, mul(side, k ? -1 : 1), Lh * r.range(0.9, 1.08), oh, open, r.next(), o.kind === 'trumpet' ? 0.35 : 0.6)
      }
    })
  },
})
