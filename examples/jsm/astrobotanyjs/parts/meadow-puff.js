// Puffbushes: feathery-leaved shrubs and little trees clouded with pompoms, bottlebrushes and smoke of lit filaments.
import { add, clamp, cross, dirToLocal, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { around, blade, DOWN, few, hold, out, shade, soilGuard, spine, UP, walk } from './meadow.js'
import { shrub } from './meadow-ember.js'

const tree = (G, levels) => Object.assign(G.done(), { levels })
Object.assign(FORMS, {
  /** A flat-topped canopy on one to three leaning trunks, its forks spreading level. */
  puffcanopy(rng, g) {
    const G = new Grower(rng), H = g.height, n = rng.int(1, 3), o = { levels: 3, shrink: 0.72, spread: 0.85, away: 0.8, rise: 0.05, lift: 0.05, wander: g.wander * 0.6, three: 0.3, side: 0.25 }
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), t = G.limb([Math.cos(a) * H * 0.03 * i, 0, Math.sin(a) * H * 0.03 * i], out(a, rng.range(0.05, 0.35) + g.lean * 0.3), H * rng.range(0.42, 0.55), { r0: H * g.girth * 1.4, r1: H * g.girth, steps: 8, wander: g.wander * 0.4, flare: 0.6, tip: false }), e = t.nodes[t.nodes.length - 1]
      for (let k = 0, m = rng.int(3, 4); k < m; k++) shrub(G, rng, g, e.p, out(a + k / m * TAU + rng.range(-0.3, 0.3), rng.range(0.9, 1.2)), H * 0.34, e.r * 0.8, 1, e, { ...o, levels: 3 })
    }
    return tree(G, 3)
  },
  /** A round, open bush. */
  puffdome(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.6)), o = { levels: 3, shrink: 0.74, spread: 0.65, away: 0.5, rise: 0.25 - g.droop * 0.4, lift: 0, wander: g.wander, three: 0.25, side: 0.25 }
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3); shrub(G, rng, g, [Math.cos(a) * H * 0.03, 0, Math.sin(a) * H * 0.03], out(a, rng.range(0.25, 0.75)), H * 0.38, H * g.girth, 0, null, o) }
    return tree(G, 3)
  },
  /** A fountain: a short trunk throwing arching wands that pour their tips down. */
  puffweep(rng, g) {
    const G = new Grower(rng), H = g.height, t = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.25), H * rng.range(0.45, 0.6), { r0: H * g.girth * 1.3, r1: H * g.girth, steps: 8, wander: g.wander * 0.4, flare: 0.5, tip: false }), e = t.nodes[t.nodes.length - 1]
    const o = { levels: 3, shrink: 0.8, spread: 0.45, away: 0.6, rise: 0.25, lift: -0.55, wander: g.wander * 0.5, three: 0.2, side: 0.2 }
    for (let k = 0, m = Math.max(4, Math.round(g.arms * 0.8)); k < m; k++) shrub(G, rng, g, e.p, out(k / m * TAU + rng.range(-0.3, 0.3), rng.range(0.5, 0.9)), H * 0.42, e.r * 0.75, 1, e, o)
    for (const l of G.limbs) if (l.depth) for (const q of l.nodes) q.p[1] = Math.max(q.p[1], H * 0.02) // pouring tips stop short of the soil; the trunk keeps its foot in it
    return tree(G, 3)
  },
  /** A vase of upright wands. */
  puffvase(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 0.7)), o = { levels: 3, shrink: 0.72, spread: 0.35, away: 0.3, rise: 0.55, lift: 0.05, wander: g.wander * 0.6, three: 0.15, side: 0.25 }
    for (let i = 0; i < n; i++) { const a = i * GOLDEN; shrub(G, rng, g, [Math.cos(a) * H * 0.04, 0, Math.sin(a) * H * 0.04], out(a, rng.range(0.1, 0.4)), H * 0.42, H * g.girth * 0.9, 0, null, o) }
    return tree(G, 3)
  },
})

/** Wands: smooth and slender, ringed with old leaf scars, glossy towards the tips. */
STEMS.wand = (ctx, m, sk) => {
  const { pal, rng } = ctx, gap = rng.range(0.06, 0.12)
  for (const l of sk.limbs) {
    const outer = l.depth >= (sk.levels ?? 3) - 1
    m.skin(0.2, outer ? 0.6 : 0.35)
    if (outer && ctx.detail < 0.5) { spine(ctx, m, l, T => pal.stemAt(clamp(T))); continue }
    limbTube(ctx, m, l, { sides: l.depth ? 6 : 10, dense: l.depth ? 1 : 2, cap: outer || (ctx.detail < 0.5 && l.depth) ? 'point' : 'round', color: (t, T) => { const c = pal.stemAt(clamp(T * 0.9)), ring = Math.exp(-((T / gap % 1 - 0.5) ** 2) * 200); return shade(c, 1 - ring * 0.35) } })
  }
}

/** Feathery leaves: a rachis with pairs of comb-edged pinnae, folding along the outer twigs. */
export function puffLeaves(ctx, m, sk) {
  const { rng, pal, height: H } = ctx, outer = (sk.levels ?? 3) - 1, twigs = sk.limbs.filter(l => l.depth >= outer)
  const o = ctx.once('puffbush', r => ({ pinnae: r.int(3, 7), size: r.range(0.8, 1.2), fold: r.range(0.1, 0.6), droop: r.range(0, 0.7), tone: r.range(-0.08, 0.08) }))
  const budget = 50000 * ctx.detail ** 1.7, cost = (ctx.detail > 0.4 ? 24 : 8) * o.pinnae * 2, per = Math.max(1, Math.min(5, Math.round(budget / (twigs.length * cost)))), stride = Math.max(1, Math.round(twigs.length * cost / budget)), L = H * 0.1 * o.size * Math.min(1.8, Math.sqrt(4 / per * stride) ** 0.6), cols = ctx.detail > 0.4 ? 2 : 2, rows = ctx.detail > 0.4 ? 6 : 2
  twigs.forEach((l, ti) => {
    if (ti % stride) return // short of budget: leaf every few twigs, larger
    const N = l.nodes, n = per
    for (let j = 0; j < n; j++) {
      const t = mix(0.25, 0.9, (j + 0.5) / n), f = t * (N.length - 1), i = Math.min(N.length - 2, Math.floor(f)), q = N[i], p = lerp(N[i].p, N[i + 1].p, f - i), d = norm(sub(N[i + 1].p, N[i].p)), s = around(d, j * GOLDEN + rng.next()), ph = rng.next()
      const rachis = walk(p, norm(add(s, mul(d, 0.6))), L, 4, (u, dd) => add(dd, mul(DOWN, o.droop * 0.15)), H * 0.01)
      // the whole leaf is one part: its pinnae hang from a drawn rachis and beat and close with it
      const loc = hold(m, p, sub(rachis[1], rachis[0]))
      m.bind(q.flex, q.phase).skin(0.55, 0.45)
      tube(m, [rachis[0], lerp(rachis[0], rachis[1], 0.2), ...rachis.slice(1)].map(loc), { sides: 3, radius: t => t < 1 ? L * 0.014 * (1 - 0.6 * t) * Math.min(1, t * 20) : 0, cap: 'none', paint: t => m.flex(L * 0.4, t * 0.8, ph).ink(shade(pal.stemAt(0.9), 0.9), 0.7).glow() })
      for (let k = 0; k < o.pinnae * 2; k++) {
        const u = mix(0.2, 0.95, (Math.floor(k / 2) + 0.5) / o.pinnae), side = k % 2 ? 1 : -1, ri = Math.min(3, Math.floor(u * 4)), a = rachis[ri], b = rachis[ri + 1], base = lerp(a, b, u * 4 - ri), rd = norm(sub(b, a)), across = norm(cross(rd, UP)), lp = L * 0.45 * (1 - 0.4 * u)
        const dir = norm(add(add(mul(across, side), mul(rd, 0.5)), mul(UP, o.fold * 0.6))), pts = [base, mad(base, dir, lp * 0.5), mad(base, add(dir, mul(DOWN, 0.15 * o.droop)), lp)].map(q => q[1] < H * 0.01 ? [q[0], H * 0.01, q[2]] : q)
        blade(m, pts.map(loc), { width: v => lp * 0.18 * (1 - v * 0.6) * (0.35 + 0.65 * Math.abs(Math.sin(v * Math.PI * 5))), side: norm(cross(dir, UP)), cols, paint: (e, v, pp) => m.flex(L * 0.4, u * 0.8 + v * 0.2, ph).ink(ctx.mark(shade(pal.leafAt(clamp(0.25 + u * 0.35 + v * 0.15 + o.tone)), 0.8 + 0.25 * e), add(pp, p), t), 0.6 + 0.4 * v).glow() })
      }
    }
  })
  m.at()
}

// A flower head's filaments: a fine stalk with a lit anther; cheap enough to make by the hundred.
const filament = (ctx, m, p, d, len, along, amp, ph, v0 = 0) => turned(m, p, d, len / 18, ctx.detail > 0.4 ? [[1, 0], [0.55, 12], [0.4, 16.5], [1.6, 17.2], [0, 18.6]] : [[1, 0], [0.6, 15], [0, 18]], {
  sides: 3, paint: v => m.flex(amp, Math.min(1, along + v * 0.15), ph).ink(v > 0.85 ? ctx.pal.tip : ctx.pal.threadAt(v0 + v * (1 - v0)), 0.6 + 0.4 * v).glow(ctx.pal.glow2, smooth(0.75, 1, v) * 0.85 * ctx.lit),
})

Object.assign(ORGANS, {
  /** A pompom: two shells of filaments round a small core, the inner short and deep, the outer long and lit at every tip. */
  pompom(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('pompom', r => ({ n: r.int(60, 110), inner: r.range(0.4, 0.65), fuzz: r.range(0.75, 1) })), ph = rng.next()
    m.at(f, R).skin(0.6, 0.4)
    // a stalk closed round the twig below, running up into the core, and filaments rooted inside the core
    turned(m, [0, -0.32, 0], UP, 1, [[0, 0], [0.05, 0.04], [0.06, 0.3], [0.09, 0.55], [0.09, 0.72], [0, 0.78]], { sides: ctx.sides(5), paint: v => m.flex(0.35, 0.25 * v, ph).ink(pal.stemAt(0.9)).glow() })
    const c = [0, 0.55, 0], far = ctx.detail < 0.35, n = far ? 10 : few(ctx, o.n, 0.22)
    if (!far) turned(m, [0, 0.33, 0], UP, 0.22, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0.35, 0.25, ph).ink(pal.discAt(0.3 + v * 0.4), 0.5).glow(pal.glow, 0.3 * lit) })
    // far away: a spiky shell of the same colour as the filaments, smaller than them so their tips still break the outline
    if (far) turned(m, mad(c, UP, -0.62), UP, 0.62, [[0, 0], [0.62, 0.22], [0.95, 0.65], [1, 1], [0.95, 1.35], [0.62, 1.78], [0, 2]], { sides: 7, section: (a, v) => 1 + 0.28 * Math.abs(Math.cos(a * 3.5 + v * 9)) - 0.1, paint: v => m.skin(0.8, 0.2).flex(0.35, 0.3, ph).ink(pal.threadAt(0.45 + v * 0.3), 0.7).glow(pal.glow2, 0.25 * lit) })
    for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, b = Math.acos(1 - 2 * q), a = i * GOLDEN, d = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)], inner = i % 3 === 0, len = (inner ? o.inner : 1) * rng.range(o.fuzz, 1.1) * 0.95; filament(ctx, m, mad(c, d, 0.15), d, len, 0.25, 0.35, ph, inner ? 0 : 0.3) }
    m.at()
  },
  /** A bottlebrush: filaments radiating all round a length of stem, which grows on beyond it as a leafy tip. */
  bottlebrush(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('bottlebrush', r => ({ len: r.range(2.8, 4.4), n: r.int(90, 160), reach: r.range(0.7, 1), droop: r.range(0, 0.6) })), ph = rng.next(), gv = dirToLocal(f, DOWN)
    const L = o.len, axis = walk([0, 0, 0], UP, L * 1.25, ctx.k(10, 5), (t, d) => add(d, mul(gv, o.droop * 0.08)))
    m.at(f, R).skin(0.4, 0.5)
    tube(m, axis, { sides: ctx.sides(5), radius: t => 0.1 * (1 - t * 0.6) * smooth(0, 0.08, t) ** 0.5, cap: 'point', paint: t => m.flex(L * 0.15, t * 0.9, ph).ink(pal.stemAt(0.85 + t * 0.15), 0.7).glow() })
    const far = ctx.detail < 0.35, n = far ? 12 : few(ctx, o.n, 0.18)
    if (far) { const a = axis[0], b = axis[Math.round((axis.length - 1) * 0.78)], d = sub(b, a), l = Math.hypot(...d), w = o.reach * 0.58; turned(m, mad(a, d, 0.04), d, 1, [[0.1, 0], [w * 0.8, l * 0.08], [w, l * 0.45], [w * 0.85, l * 0.85], [0.1, l * 0.96]], { sides: 8, section: (an, v) => 1 + 0.22 * Math.abs(Math.cos(an * 4 + v * 13)) - 0.1, paint: v => m.skin(0.8, 0.2).flex(L * 0.15, v * 0.7, ph).ink(pal.threadAt(0.45 + v * 0.3), 0.7).glow(pal.glow2, 0.25 * lit) }) }
    for (let i = 0; i < n; i++) { const t = mix(0.04, 0.78, (i + 0.5) / n), k = t * (axis.length - 1), j = Math.min(axis.length - 2, Math.floor(k)), p = lerp(axis[j], axis[j + 1], k - j), d0 = norm(sub(axis[j + 1], axis[j])), d = norm(add(around(d0, i * GOLDEN), mul(d0, 0.25))), len = o.reach * (0.7 + 0.3 * Math.sin(Math.PI * t / 0.8)) * rng.range(0.85, 1.1); filament(ctx, m, p, d, len, t * 0.9, L * 0.15, ph) }
    // the axis grows on past the brush: a tuft of narrow leaves
    m.skin(0.5, 0.5)
    for (let i = 0, k = far ? 0 : 4; i < k; i++) { const e = axis[axis.length - 1], d0 = norm(sub(e, axis[axis.length - 2])), d = norm(add(d0, mul(around(d0, i / 4 * TAU), 0.7))); blade(m, [e, mad(e, d, 0.3), mad(e, d, 0.6)], { width: v => 0.07 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)), side: norm(cross(d, UP)), cols: 2, paint: (ee, v) => m.flex(L * 0.15, 0.9 + v * 0.1, ph).ink(pal.leafAt(0.4 + v * 0.4), 0.7).glow() }) }
    m.at()
  },
  /** Smoke: a loose panicle of hair-fine threads, every thread furred, the whole thing a lit haze. */
  smokecloud(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('smokecloud', r => ({ branches: r.int(6, 9), sub: r.int(3, 5), reach: r.range(2.2, 3.2), hairs: r.int(6, 12) })), ph = rng.next()
    m.at(f, R)
    const soil = soilGuard(m, ctx.height * 0.01)
    const thread = (p, d, L, depth, along) => {
      const pts = walk(p, d, L, ctx.k(5, 3), (t, dd) => add(dd, mul(rng.dir(), 0.25))).map(soil)
      m.skin(0.7, 0.3); tube(m, pts, { sides: 3, radius: t => t < 1 ? 0.025 * (1 - t * 0.6) / (depth + 1) : 0, cap: 'none', paint: t => m.flex(1, Math.min(1, along + t * 0.3), ph).ink(pal.threadAt(0.3 + t * 0.5 + depth * 0.15), 0.7).glow(pal.glow2, depth ? 0.25 * lit : 0) })
      const h = ctx.detail > 0.35 ? o.hairs : 1
      for (let i = 0; i < h; i++) { const t = (i + 0.5) / h, k = Math.min(pts.length - 1, Math.round(t * (pts.length - 1))), hd = norm(add(rng.dir(), d)); turned(m, pts[k], hd, L * 0.012, [[1, 0], [0.4, 12], [0, 24]], { sides: 3, paint: v => m.flex(1, Math.min(1, along + t * 0.3 + v * 0.1), ph).ink(pal.threadAt(0.6 + v * 0.4), 0.8).glow(pal.glow2, v * 0.6 * lit) }) }
      if (depth < 1) for (let i = 0, ns = ctx.detail > 0.35 ? o.sub : 1; i < ns; i++) { const t = mix(0.3, 0.95, i / Math.max(1, o.sub - 1)), k = Math.round(t * (pts.length - 1)); thread(pts[k], norm(add(d, mul(rng.dir(), 1.1))), L * 0.55, depth + 1, Math.min(1, along + t * 0.3)) }
    }
    // a knot at the twig's tip, where the threads part
    m.skin(0.6, 0.35); turned(m, [0, -0.08, 0], UP, 0.07, PROFILES.ball, { sides: ctx.sides(6), paint: v => m.flex(0).ink(pal.threadAt(0.2 + v * 0.2), 0.7).glow() })
    for (let i = 0, k = ctx.detail > 0.35 ? o.branches : 5; i < k; i++) thread([0, 0, 0], norm(add(out(i * GOLDEN, rng.range(0.3, 1.2)), [0, 0.3, 0])), o.reach * rng.range(0.7, 1), 0, 0)
    m.at()
  },
})
