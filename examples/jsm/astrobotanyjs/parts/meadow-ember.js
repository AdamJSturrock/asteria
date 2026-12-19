// Emberbushes: dense woody thickets of small thick leaves set in strict order, hung with clusters of berries lit like embers
// and pods that split into stars round glowing seeds.
import { add, clamp, cross, dirToLocal, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { around, DOWN, few, lamina, out, shade, spine, UP, walk } from './meadow.js'

/** One woody limb and everything that forks from it. o: levels, shrink, spread, away (lean out of the bush), rise, side (chance of a side twig). */
export function shrub(G, rng, g, p, d, L, r, level, from, o) {
  const last = level >= o.levels, l = G.limb(p, d, L * rng.range(0.8, 1.2), { r0: r, r1: r * (last ? 0.45 : 0.7), steps: last ? 3 : 5, wander: o.wander, rise: o.rise + level * o.lift, depth: level, from, tip: last })
  for (const q of l.nodes) q.p[1] = Math.max(q.p[1], q.r * 1.2) // creeping stems run along the ground, not into it (in place: children share these points)
  if (last) return l
  const e = l.nodes[l.nodes.length - 1], away = norm([e.p[0], 0, e.p[2]]), n = rng.chance(o.three) ? 3 : 2, s = rng.range(0, TAU)
  for (let k = 0; k < n; k++) shrub(G, rng, g, e.p, norm(add(add(l.dir, mul(around(l.dir, s + k / n * TAU), o.spread)), mul(away, o.away))), L * o.shrink, r * 0.7, level + 1, e, o)
  if (rng.chance(o.side)) { const q = G.at(l, rng.range(0.4, 0.7)); shrub(G, rng, g, q.p, norm(add(add(q.dir, mul(around(q.dir, rng.range(0, TAU)), o.spread * 1.2)), mul(away, o.away))), L * o.shrink * 0.8, q.r * 0.75, level + 1, { ...q, len: q.len }, o) }
  return l
}
const bush = (G, levels) => Object.assign(G.done(), { levels })
Object.assign(FORMS, {
  /** A dome of many stems, every fork leaning out of the bush. */
  emberdome(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.6)), o = { levels: 4, shrink: 0.74, spread: mix(0.4, 0.8, g.spread), away: 0.45, rise: 0.25 - g.droop * 0.5, lift: 0, wander: g.wander, three: 0.2, side: 0.22 }
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3); shrub(G, rng, g, [Math.cos(a) * H * 0.03, 0, Math.sin(a) * H * 0.03], out(a, rng.range(0.25, 0.8) * mix(0.7, 1.2, g.spread)), H * 0.3, H * g.girth, 0, null, o) }
    return bush(G, 4)
  },
  /** Upright brooms: stems close together, forks hugging the axis. */
  emberbroom(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.6)), o = { levels: 4, shrink: 0.72, spread: 0.36, away: 0.2, rise: 0.5, lift: 0.08, wander: g.wander * 0.7, three: 0.15, side: 0.22 }
    for (let i = 0; i < n; i++) { const a = i * GOLDEN; shrub(G, rng, g, [Math.cos(a) * H * 0.04, 0, Math.sin(a) * H * 0.04], out(a, rng.range(0.06, 0.35)), H * 0.3, H * g.girth * 0.85, 0, null, o) }
    return bush(G, 4)
  },
  /** A mat: stems run low over the ground and turn their tips up. */
  embermat(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.5)), o = { levels: 4, shrink: 0.72, spread: 0.7, away: 0.6, rise: -0.05, lift: 0.3, wander: g.wander, three: 0.2, side: 0.22 }
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3); shrub(G, rng, g, [0, 0, 0], out(a, rng.range(1.15, 1.35)), H * 0.6, H * g.girth * 0.9, 0, null, o) }
    return bush(G, 4)
  },
  /** A gnarled little tree: a twisting trunk, then level branches making a flat crown. */
  embergnarl(rng, g) {
    const G = new Grower(rng), H = g.height, trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), 0.15 + g.lean * 0.3), H * rng.range(0.32, 0.45), { r0: H * g.girth * 1.8, r1: H * g.girth * 1.2, steps: 10, wander: 0.9, flare: 0.8, tip: false })
    const e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(3, 4), o = { levels: 3, shrink: 0.72, spread: 0.75, away: 0.7, rise: -0.1, lift: 0.25, wander: g.wander * 0.8, three: 0.2, side: 0.35 }, a0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3); shrub(G, rng, g, e.p, out(a, rng.range(0.9, 1.25)), H * 0.4, e.r * 0.8, 1, e, { ...o, levels: 4 }) }
    return bush(G, 4)
  },
})

/** Bark: fissured ridges running along the wood, pale on the ridges, dark in the cracks. */
STEMS.bark = (ctx, m, sk) => {
  const { pal, rng } = ctx, o = rng.range(0, 99), k = rng.range(5, 9)
  m.skin(0.12, 0.25)
  for (const l of sk.limbs) {
    const thick = l.depth < 2, last = l.depth >= (sk.levels ?? 3)
    if (l.depth >= (sk.levels ?? 3) - 1 && ctx.detail < 0.5) { // far away the finest twigs are tapered spines
      spine(ctx, m, l, T => shade(lerp(pal.stemAt(clamp(T * 0.7)), pal.base, 0.35), 0.8))
      continue
    }
    limbTube(ctx, m, l, {
      sides: thick ? 9 : 5, dense: thick ? 2 : 1, cap: last || (ctx.detail < 0.5 && l.depth) ? 'point' : 'round',
      section: thick ? (a, t) => 1 + 0.09 * fbm(Math.cos(a) * 1.2 + o, Math.sin(a) * 1.2, t * k, 2) : undefined,
      color: (t, T, a) => { const c = pal.stemAt(clamp(T * 0.7)), r = thick ? fbm(Math.cos(a) * 1.2 + o, Math.sin(a) * 1.2, t * k, 2) : 0; return shade(lerp(c, pal.base, 0.15), 0.8 + r * 1.2) },
    })
  }
}

/** Leaves along the outer twigs, in one strict order per plant. */
export function emberLeaves(ctx, m, sk) {
  const { rng, pal, lit, height: H } = ctx, outer = (sk.levels ?? 3) - 2
  const o = ctx.once('emberbush', r => ({ kind: r.weighted({ heath: 3, scale: 2, oval: 3, rosette: 2 }), size: r.range(0.8, 1.25), whorl: r.int(3, 4), lean: r.range(0.25, 0.7), tone: r.range(-0.1, 0.1), vein: r.chance(0.4) }))
  const twigs = sk.limbs.filter(l => l.depth >= outer), per = { heath: 16, scale: 22, oval: 9, rosette: 1 }[o.kind], cost = { heath: 18 * o.whorl, scale: 48, oval: 48, rosette: 0 }[o.kind]
  const budget = 70000 * ctx.detail ** 1.8, n = o.kind === 'rosette' ? 1 : Math.max(1, Math.min(per, Math.round(budget / (twigs.length * cost)))), sz = H * 0.028 * o.size * Math.min(1.8, Math.sqrt(per / n) ** 0.7)
  const leafInk = (v, i) => m.ink(ctx.mark(pal.leafAt(clamp(0.15 + v * 0.45 + o.tone + (i % 3) * 0.04)), [0, 0, 0], v), 0.6 + 0.4 * v)
  if (ctx.detail < 0.35 && o.kind !== 'rosette') { // far away a twig's leaves melt into one leafy spindle round it
    m.skin(0.35, 0.45)
    for (const l of twigs) {
      if (l.depth < (sk.levels ?? 3)) continue
      const a = l.nodes[0], b = l.nodes[l.nodes.length - 1], d = sub(b.p, a.p), Lt = Math.hypot(...d) / sz, w = o.kind === 'oval' ? 1.3 : 0.9
      // closed round the twig at its foot, and running on past the twig's tip so the tip stays inside when it beats
      m.at().bind((a.flex + b.flex) / 2, b.phase).flex(0).glow(); turned(m, mad(a.p, d, -0.05), d, sz, [[0, 0], [0.3, Lt * 0.04], [w, Lt * 0.25], [w * 0.9, Lt * 0.75], [0, Lt * 1.2]], { sides: 3, paint: v => m.ink(pal.leafAt(clamp(0.2 + v * 0.45 + o.tone)), 0.6 + 0.4 * v) })
    }
    m.at(); return
  }
  for (const l of twigs) {
    const N = l.nodes, L = N.length - 1, last = l.depth >= (sk.levels ?? 3), ph = N[0].phase
    const point = t => { const f = t * L, i = Math.min(L - 1, Math.floor(f)), u = f - i; return { p: lerp(N[i].p, N[i + 1].p, u), d: norm(sub(N[i + 1].p, N[i].p)), r: mix(N[i].r, N[i + 1].r, u), q: N[i] } }
    if (o.kind === 'rosette') { // a whorl of leaves round the tip, the fruit sits in its middle
      if (!last) continue
      const { p, d, q } = point(0.92), k = few(ctx, 7, 0.35)
      for (let j = 0; j < k; j++) { const s = around(d, j / k * TAU + rng.range(-0.2, 0.2)), y = norm(add(s, mul(d, 0.35))), x = norm(cross(y, d)); m.at().bind(q.flex, q.phase); lamina(m, { o: p, x, y, z: cross(x, y) }, sz * 2.2, sz * 0.7, { outline: v => Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.8, nu: ctx.detail > 0.4 ? 4 : 2, nv: ctx.detail > 0.4 ? 3 : 1, fold: 0.25, bend: 0.5, paint: (x2, v) => { m.skin(0.4, 0.75).flex(sz * 0.8, v, ph); leafInk(v, j); m.glow(pal.glow, o.vein && Math.abs(x2) < 0.2 ? 0.35 * lit : 0) } }) }
      continue
    }
    for (let j = 0; j < n; j++) {
      const t = mix(0.12, 0.97, (j + 0.5) / n), { p, d, r, q } = point(t)
      m.at().bind(q.flex, q.phase).flex(0)
      if (o.kind === 'heath') { // whorls of needles pointing up the twig
        for (let w = 0; w < o.whorl; w++) { const s = around(d, j * 0.9 + w / o.whorl * TAU), dir = norm(add(mul(d, 1 - o.lean), mul(s, o.lean * 1.4))); m.skin(0.3, 0.6); turned(m, mad(p, s, r * 0.8), dir, sz * 0.13, [[1, 0], [0.9, 3], [0.5, 6.5], [0, 8.5]], { sides: 3, paint: v => { m.flex(sz * 0.3, v, ph); leafInk(0.3 + v * 0.7, j) } }) }
      } else if (o.kind === 'scale') { // decussate scales pressed to the twig, so it looks braided
        for (let w = 0; w < 2; w++) { const s = around(d, (j % 2) * Math.PI / 2 + w * Math.PI), dir = norm(add(d, mul(s, 0.7))); m.skin(0.3, 0.45); turned(m, mad(p, s, r * 0.5), dir, Math.max(r * 1.6, sz * 0.38), [[0.8, 0], [1, 0.6], [0.7, 1.5], [0, 2.2]], { sides: 4, section: a => 0.45 + 0.55 * Math.abs(Math.cos(a)), paint: v => leafInk(0.25 + v * 0.6, j) }) }
      } else { // thick glossy ovals, one per node by the golden angle
        const s = around(d, j * GOLDEN), dir = norm(add(mul(s, 1), mul(d, 0.45))), k = sz * rng.range(0.85, 1.15)
        m.skin(0.35, 0.85); turned(m, mad(p, s, r * 0.6), dir, k * 0.35, [[0.2, 0], [0.75, 0.6], [1, 1.6], [0.8, 2.6], [0, 3.3]], { sides: ctx.sides(6), section: a => 0.32 + 0.68 * Math.abs(Math.cos(a)), paint: v => { m.flex(k * 0.3, v, ph); leafInk(0.3 + v * 0.55, j); m.glow(pal.glow, o.vein ? smooth(0.7, 1, v) * 0.25 * lit : 0) } })
      }
    }
  }
  m.at()
}

Object.assign(ORGANS, {
  /** A hanging cluster of berries lit from inside like embers, each with a dark star where its flower was. */
  emberberries(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('emberberries', r => ({ n: r.int(5, 12), hang: r.range(0.4, 1.2), size: r.range(0.32, 0.45), spread: r.range(0.5, 0.9) }))
    const ph = rng.next(), gv = dirToLocal(f, DOWN), L = 0.9, axis = walk([0, 0, 0], UP, L, ctx.k(5, 3), (t, d) => add(d, mul(gv, o.hang * 0.5)))
    m.at(f, R).skin(0.4, 0.5)
    tube(m, axis, { sides: ctx.sides(4), radius: t => 0.06 * (1 - t * 0.4), cap: 'round', paint: t => m.flex(0.6, t * 0.6, ph).ink(pal.stemAt(0.8), 0.7).glow() })
    const n = few(ctx, o.n, 0.25), ball = ctx.detail > 0.4 ? PROFILES.ball : [[0, 0], [0.9, 0.5], [0.9, 1.4], [0, 2]]
    for (let i = 0; i < n; i++) {
      const t = mix(0.35, 1, (i + 0.5) / n), k = Math.min(axis.length - 1, Math.round(t * (axis.length - 1))), s = norm(add(around(norm(sub(axis[Math.min(axis.length - 1, k + 1)], axis[Math.max(0, k - 1)])), i * GOLDEN), mul(gv, 0.4))), stalk = 0.18 + 0.2 * (1 - t), e = mad(axis[k], s, stalk), r = o.size * rng.range(0.85, 1.15) * (0.75 + 0.25 * t)
      tube(m, [axis[k], e], { sides: 3, radius: () => 0.025, cap: 'none', paint: () => m.flex(0.6, t * 0.6, ph).ink(pal.stemAt(0.85)).glow() })
      const b = mad(e, s, r * 0.9)
      m.skin(0.75, 0.9, 0.2); turned(m, mad(b, s, -r), s, r, ball, { sides: ctx.sides(8), paint: v => m.flex(0.6, Math.min(1, t * 0.6 + 0.1), ph).ink(lerp(pal.nubAt(0.55 + v * 0.3), pal.tip, smooth(0.6, 1, v) * 0.4), 0.7 + 0.3 * v).glow(pal.glow2, (0.45 + 0.4 * Math.sin(Math.PI * v)) * lit) })
      if (ctx.detail > 0.4) { m.skin(0.3, 0.3); for (let c = 0; c < 4; c++) turned(m, mad(b, s, r * 0.95), norm(add(s, mul(around(s, c / 4 * TAU), 1.2))), r * 0.12, [[1, 0], [0.5, 1.5], [0, 3]], { sides: 3, paint: () => m.ink(pal.base, 0.6).glow() }) }
    }
    m.at()
  },
  /** A pod that splits: valves peel back into a star, glowing seeds hang in its heart on threads. */
  splitpod(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('splitpod', r => ({ valves: r.int(3, 5), open: r.range(0.4, 1), seeds: r.int(2, 5), len: r.range(1.1, 1.6) }))
    const ph = rng.next(), k = o.valves, open = o.open * rng.range(0.75, 1.15), L = o.len, nv = ctx.k(8, 4), nu = ctx.k(6, 3)
    m.at(f, R).skin(0.35, 0.6)
    // the cup narrows round the twig and has a floor, so nothing shows through between the valves
    turned(m, [0, -0.15, 0], UP, 1, [[0, 0], [0.08, 0.02], [0.14, 0.12], [0.22, 0.2], [0.18, 0.26], [0.1, 0.29], [0, 0.3]], { sides: ctx.sides(8), paint: v => m.flex(0).ink(pal.stemAt(0.85 + v * 0.1), 0.7).glow() })
    // each valve: a curved shell whose centre line rises, then curls outward and down as it opens
    const spine = []; let x = 0.18, y = 0.1, th = Math.PI / 2 - 0.25
    for (let j = 0; j <= nv; j++) { const v = j / nv; spine.push({ x, y, v }); th -= (0.5 + open * 2.6 * v) / nv * (v > 0.25 ? 1 : 0.3); x += Math.cos(th) * L / nv; y += Math.sin(th) * L / nv }
    for (let i = 0; i < k; i++) {
      const a0 = i / k * TAU + 0.3, span = TAU / k * 0.46
      m.skin(0.5, 0.65)
      surface(m, nu, nv, (u, v) => { const q = spine[Math.round(v * nv)], a = a0 + (u * 2 - 1) * span * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.05)), bulge = 0.08 * Math.sin(Math.PI * v) * (1 - (u * 2 - 1) ** 2); return [Math.cos(a) * (q.x + bulge), q.y, Math.sin(a) * (q.x + bulge)] }, {
        thin: true, paint: (u, v) => m.flex(0.35, v * 0.5, ph + i * 0.1).ink(lerp(pal.backAt(0.2 + v * 0.6), pal.disc, smooth(0.6, 1, v) * 0.5), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.85, 1, v) * 0.3 * lit),
      })
    }
    // a column rises from the floor, and the seeds hang from its head on threads
    const n = Math.max(1, ctx.count(o.seeds))
    m.skin(0.5, 0.6); turned(m, [0, 0.1, 0], UP, 1, [[0, 0], [0.05, 0.01], [0.035, 0.1], [0.03, 0.3], [0.05, 0.36], [0.04, 0.4], [0, 0.42]], { sides: ctx.sides(5), paint: v => m.flex(0.35, 0.3 * v, ph).ink(pal.threadAt(0.2 + v * 0.3), 0.7).glow() })
    m.skin(0.7, 0.9, 0.3)
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), top = [0, 0.37 + 0.1 * i / n, 0], e = [Math.cos(a) * 0.14, 0.15 + rng.range(-0.05, 0.1), Math.sin(a) * 0.14]; tube(m, [top, lerp(top, e, 0.5), e], { sides: 3, radius: () => 0.018, cap: 'none', paint: () => m.flex(0.35, 0.3, ph).ink(pal.threadAt(0.4)).glow() }); turned(m, e, norm(sub(e, top)), 0.13, [[0, 0], ...PROFILES.drop], { sides: ctx.sides(7), paint: v => m.flex(0.35, 0.35, ph).ink(pal.nubAt(0.6 + 0.4 * v)).glow(pal.glow2, (0.7 + 0.3 * v) * lit) }) }
    m.at()
  },
})
