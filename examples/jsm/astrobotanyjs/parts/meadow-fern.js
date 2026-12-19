// Coilferns: fronds unroll from tight spirals and every pinna does the same, so a young frond is a spiral of spirals.
// Grown fronds keep a curl at each tip. Pinnules are scales, little hands or fans; spores light up beneath them.
import { add, clamp, cross, dot, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { across, blade, few, hold, lamina, out, palm, shade, stemTube, UP } from './meadow.js'

/**
 * A coiling curve in its own plane (x forward, y up), finely stepped: [{ x, y, th, s }].
 * u 0 tight .. 1 open, rise: start heading, arch: droop of the open part, turns: coil of a fully rolled curve, keep: share that stays rolled when open.
 * The rolled part is a log spiral: curvature grows as it winds in.
 */
export function coil(L, { u = 1, rise = 0, arch = 0, turns = 2.5, keep = 0, knee = 0, kneeAt = 0.4, n = 300 }) {
  const roll = Math.max(1 - u, keep), s0 = (1 - roll) * L, Lr = L - s0, b = 2.4, Th = TAU * turns * Math.sqrt(roll), A = Lr > 1e-9 ? Th * b / (Lr * (Math.exp(b) - 1)) : 0, pts = [], ds = L / n
  let x = 0, y = 0, th = rise
  for (let i = 0; i <= n; i++) {
    const s = i * ds; pts.push({ x, y, th, s })
    th -= (s < s0 ? arch / Math.max(s0, 1e-9) : A * Math.exp(b * (s - s0) / Lr)) * ds
    if (knee && s >= kneeAt * L && s < (kneeAt + 0.1) * L) th -= knee / (0.1 * L) * ds // a knee: the stalk turns to hold its blade level
    x += Math.cos(th) * ds; y += Math.sin(th) * ds
  }
  pts.s0 = s0; pts.L = L
  return pts
}
/** Thin a fine coil to nodes: nA along its length plus one per `turn` radians of winding, so spirals stay round. */
export function sample(c, nA, turn = 0.32) {
  const out = [], L = c.L; let cost = 0, next = 1
  out.push(c[0])
  for (let i = 1; i < c.length; i++) { cost += (c[i].s - c[i - 1].s) / L * nA + Math.abs(c[i].th - c[i - 1].th) / turn; if (cost >= next || i === c.length - 1) { out.push(c[i]); next = Math.floor(cost) + 1 } }
  out.s0 = c.s0; out.L = L
  return out
}
// Point, heading and arc position at arc length s along nodes that carry .s.
function at(nodes, s) {
  let i = 1; while (i < nodes.length - 1 && nodes[i].s < s) i++
  const a = nodes[i - 1], b = nodes[i], u = clamp((s - a.s) / ((b.s - a.s) || 1))
  return { p: lerp(a.p, b.p, u), d: norm(sub(b.p, a.p)), a, b, u }
}

/** A frond as a skeleton limb: its rachis follows a coil in the vertical plane at azimuth a. */
function frond(G, rng, base, a, L, o) {
  const c = sample(coil(L, o), 16, 0.3), X = out(a, Math.PI / 2), P = across(a), from = o.from, ph = from?.phase ?? rng.next(), len0 = from?.len ?? 0, s0 = c.s0, side = o.side ?? 0
  const nodes = c.map(q => { const k = q.s / L, young = q.s > s0 ? mix(1, 0.3, (q.s - s0) / Math.max(1e-9, L - s0)) : 1; return { p: [base[0] + X[0] * q.x + P[0] * side * k * k * L, Math.max(base[1] + q.y, o.ground ?? 0.004), base[2] + X[2] * q.x + P[2] * side * k * k * L], r: o.r0 * mix(1, 0.3, k) * young, len: len0 + q.s, s: q.s, phase: ph } })
  const limb = { nodes, depth: o.depth ?? 1, frond: { a, P, u: o.u ?? 1, s0, L, bare: o.bare ?? 0.15, fertile: !!o.fertile } }
  limb.dir = norm(sub(nodes[nodes.length - 1].p, nodes[nodes.length - 2].p)); G.limbs.push(limb)
  return limb
}
const fertileStalks = (G, rng, g, from, n) => { for (let i = 0; i < n; i++) { const a = rng.range(0, TAU); G.limb(from ? from.p : [0, 0, 0], out(a, rng.range(0.1, 0.4)), g.height * rng.range(0.22, 0.4) * (from ? 0.6 : 1), { r0: g.height * g.girth * 0.8, r1: g.height * g.girth * 0.5, steps: 7, rise: 0.4, wander: 0.15, depth: 2, from }) } }
const fertile = (rng, g) => rng.chance(g.tipCount ?? 0.3) ? rng.int(1, 3) : 0

Object.assign(FORMS, {
  /** A shuttlecock: open fronds rising round a heart of croziers. */
  shuttle(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.5)), young = rng.int(2, 4), r0 = H * g.girth, keep = g.curlKeep ?? 0.08
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rng.range(-0.2, 0.2); frond(G, rng, [Math.cos(a) * H * 0.02, 0.005 * H, Math.sin(a) * H * 0.02], a, H * rng.range(0.95, 1.15), { u: rng.range(0.88, 1), rise: mix(1.5, 1.25, g.spread) + rng.range(-0.08, 0.08), arch: mix(0.35, 1.05, (g.droop + 1) / 2) * rng.range(0.8, 1.2), turns: 2.6, keep, r0, side: rng.range(-0.08, 0.08), fertile: rng.chance(g.fertility ?? 0.4), ground: H * 0.004 }) }
    for (let i = 0; i < young; i++) { const a = rng.range(0, TAU); frond(G, rng, [Math.cos(a) * H * 0.015, 0.005 * H, Math.sin(a) * H * 0.015], a, H * rng.range(0.85, 1.1), { u: rng.range(0.45, 0.75), rise: rng.range(1.5, 1.62), arch: 0.1, turns: 3, r0: r0 * 1.9 }) }
    fertileStalks(G, rng, g, null, fertile(rng, g))
    return G.done()
  },
  /** A tree fern: a shaggy trunk with a parasol of drooping fronds and croziers at its apex. */
  treefern(rng, g) {
    const G = new Grower(rng), H = g.height, r0 = H * g.girth, trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.25), H * rng.range(0.38, 0.55), { r0: r0 * 3.2, r1: r0 * 2.4, steps: 8, wander: g.wander * 0.3, flare: g.flare * 0.8, tip: false })
    trunk.trunk = true
    const e = trunk.nodes[trunk.nodes.length - 1], n = Math.max(5, Math.round(g.arms * 1.6)), keep = g.curlKeep ?? 0.08
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rng.range(-0.2, 0.2); frond(G, rng, e.p, a, H * rng.range(0.6, 0.78), { u: rng.range(0.9, 1), rise: mix(0.95, 0.35, g.spread) + rng.range(-0.15, 0.15), arch: mix(1, 2.1, (g.droop + 1) / 2) * rng.range(0.85, 1.15), turns: 2.6, keep, r0, from: e, side: rng.range(-0.1, 0.1), fertile: rng.chance(g.fertility ?? 0.4), bare: 0.12, ground: H * 0.01 }) }
    for (let i = 0, k = rng.int(2, 4); i < k; i++) { const a = rng.range(0, TAU); frond(G, rng, e.p, a, H * rng.range(0.3, 0.5), { u: rng.range(0.25, 0.6), rise: rng.range(1.4, 1.58), arch: 0.1, turns: 3, r0: r0 * 1.8, from: e }) }
    fertileStalks(G, rng, g, e, Math.min(2, fertile(rng, g)))
    return G.done()
  },
  /** Fronds flung low and far, arching back to the ground like a rosette. */
  sprawl(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.3)), r0 = H * g.girth, keep = g.curlKeep ?? 0.08
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.25, 0.25); frond(G, rng, [Math.cos(a) * H * 0.03, 0.005 * H, Math.sin(a) * H * 0.03], a, H * rng.range(1.25, 1.6), { u: rng.range(0.9, 1), rise: mix(1.2, 0.85, g.spread) + rng.range(-0.1, 0.1), arch: mix(1.2, 1.9, (g.droop + 1) / 2), turns: 2.6, keep, r0, side: rng.range(-0.15, 0.15), fertile: rng.chance(g.fertility ?? 0.4), ground: H * 0.01 }) }
    for (let i = 0, k = rng.int(2, 4); i < k; i++) { const a = rng.range(0, TAU); frond(G, rng, [Math.cos(a) * H * 0.02, 0.005 * H, Math.sin(a) * H * 0.02], a, H * rng.range(0.7, 1), { u: rng.range(0.3, 0.7), rise: rng.range(1.45, 1.6), arch: 0.1, turns: 3, r0: r0 * 1.9 }) }
    fertileStalks(G, rng, g, null, fertile(rng, g))
    return G.done()
  },
  /** One to three tall fronds: a bare stalk, then a wide blade held level. */
  bracken(rng, g) {
    const G = new Grower(rng), H = g.height, n = rng.int(1, 3), r0 = H * g.girth * 1.3, keep = g.curlKeep ?? 0.08
    for (let i = 0; i < n; i++) { const a = rng.range(0, TAU); frond(G, rng, [Math.cos(a) * H * 0.04 * i, 0.005 * H, Math.sin(a) * H * 0.04 * i], a, H * rng.range(1.25, 1.45) * (i ? 0.8 : 1), (b => ({ u: rng.range(0.92, 1), rise: rng.range(1.5, 1.57), arch: rng.range(0.3, 0.8), knee: rng.range(0.9, 1.25), kneeAt: b - 0.08, turns: 2.6, keep, r0, side: rng.range(-0.1, 0.1), bare: b, fertile: rng.chance(g.fertility ?? 0.4) }))(rng.range(0.4, 0.5))) }
    for (let i = 0, k = rng.int(1, 2); i < k; i++) { const a = rng.range(0, TAU); frond(G, rng, [Math.cos(a) * H * 0.05, 0.005 * H, Math.sin(a) * H * 0.05], a, H * rng.range(0.55, 0.85), { u: rng.range(0.4, 0.7), rise: 1.54, arch: 0.1, turns: 3, r0: r0 * 1.5, bare: 0.45 }) }
    fertileStalks(G, rng, g, null, fertile(rng, g))
    return G.done()
  },
})

/** Rachises: dark, glossy, shaggy with scales at the foot; a tree fern's trunk is a column of old frond bases. */
STEMS.frondstalk = (ctx, m, sk) => {
  const { rng, pal } = ctx
  for (const l of sk.limbs) {
    if (l.trunk) { // knobbed by a spiral of old leaf bases
      const k = rng.int(5, 8), pitch = rng.range(14, 24); m.skin(0.2, 0.3)
      stemTube(ctx, m, l, { sides: 18, dense: 4, section: (a, t) => 1 + 0.14 * Math.max(0, Math.sin(a * k + t * pitch)) ** 3, color: (t, T, a) => shade(lerp(pal.base, pal.stemAt(T), 0.5), 0.6 + 0.5 * Math.max(0, Math.sin(a * k + t * pitch)) ** 3) })
      continue
    }
    // the rolled end of a frond is where its light gathers: find where it starts, by node, as limbTube runs by node
    const f = l.frond, i0 = f ? l.nodes.findIndex(q => q.s > f.s0) : -1, t0 = i0 > 0 ? i0 / (l.nodes.length - 1) : 2
    m.skin(0.3, 0.6)
    stemTube(ctx, m, l, { sides: l.frond ? 6 : 7, dense: 2, cap: 'point', color: (t, T) => pal.stemAt(clamp(0.15 + T * 0.85)), glow: t => t > t0 ? [pal.glow, smooth(t0, Math.min(1, t0 + 0.15), t) * 0.7 * ctx.lit] : null })
  }
  // Scales and hairs where fronds leave the ground, and over every crozier.
  if (ctx.detail < 0.35) return
  m.skin(0.4, 0.3)
  for (const l of sk.limbs) {
    if (!l.frond) continue
    const f = l.frond, n = ctx.count(l.frond.u < 0.7 ? 46 : 18)
    for (let i = 0; i < n; i++) {
      const young = f.u < 0.7, s = young ? mix(f.s0 * 0.6, f.L * 0.95, rng.next()) : f.L * rng.range(0, 0.18), q = at(l.nodes, s), side = norm(cross(q.d, rng.dir())), r = mix(q.a.r, q.b.r, q.u)
      m.bind(q.a.flex, q.a.phase).flex(0)
      turned(m, mad(q.p, side, r * 0.8), norm(add(side, mul(q.d, young ? 0.2 : 0.8))), r * (young ? 0.35 : 0.5), [[0.6, 0], [0.5, 1.5], [0, 3]], { sides: 3, section: a => 0.35 + 0.65 * Math.abs(Math.cos(a)), paint: v => m.ink(lerp(pal.base, pal.thread, young ? 0.65 * v : 0.25 * v), 0.6 + 0.4 * v).glow() })
    }
  }
  m.at()
}

// The shape of a frond's outline: pinna length along the blade, s 0 at the first pinna .. 1 at the tip.
const ENVELOPES = {
  lance: s => Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.08)) ** 0.8 * (1 - 0.25 * s),
  delta: s => (1 - s) ** 0.7 * (0.45 + 0.55 * smooth(0, 0.12, s)) + 0.06,
  oblong: s => smooth(0, 0.18, s) * (1 - s ** 4) * 0.85 + 0.08,
  spear: s => smooth(0, 0.5, s) * (1 - s) ** 0.5 * 1.3 + 0.08,
}

/** Pinnae along every frond: each a small coil of its own, carrying pinnules, sori beneath. */
export function fernFronds(ctx, m, sk) {
  const { rng, pal, lit, height: H, g } = ctx
  const o = ctx.once('coilfern', r => ({
    leaf: r.weighted({ scale: 3, hand: 2, fan: 2 }), env: r.pick(Object.keys(ENVELOPES)), sweep: r.range(0.3, 0.8), alt: r.chance(0.5), vee: r.range(-0.05, 0.35), pArch: r.range(0.05, 0.6),
    per: r.int(6, 11), leafLen: r.range(0.24, 0.36), fingers: r.pick([3, 5]), sori: r.range(0.5, 1), tone: r.range(-0.1, 0.1),
  }))
  const pairs = few(ctx, Math.round(g.pairs ?? 14), 0.5), keepP = (g.curlKeep ?? 0.08) * 1.3, fine = ctx.detail >= 0.4
  // Foreign skeletons still grow fronds: every branch becomes one, held open.
  const fronds = sk.limbs.filter(l => l.frond)
  if (!fronds.length) for (const l of sk.limbs) if (l.depth) { let s = 0; l.nodes.forEach((q, i) => { if (i) s += Math.hypot(...sub(q.p, l.nodes[i - 1].p)); q.s = s }); l.frond = { a: 0, P: null, u: 1, s0: s, L: s, bare: 0.1 }; fronds.push(l) }
  // A budget of leaflets for the whole plant: past it, fewer and larger pinnules.
  const est = fronds.length * pairs * 4 * o.per, k = Math.min(1, 3200 * ctx.detail / est), per = Math.max(3, Math.round(o.per * k)), big = Math.min(1.3, Math.sqrt(o.per / per))
  for (const l of fronds) {
    const f = l.frond, L = f.L, env = ENVELOPES[o.env], np = Math.max(3, Math.round(pairs * (f.u < 0.7 ? 0.8 : 1))), Lp = L * (g.pinnaLength ?? 0.26), ph = rng.next()
    if (ctx.detail < 0.3) { // far away: the whole frond is one serrated blade along its rachis, its curl intact
      const pts = l.nodes.map(q => q.p), P0 = f.P ?? norm(cross(l.dir, UP)), kb = f.bare
      m.at().bind(0, 0).skin(0.6, 0.45)
      blade(m, pts, { // it lies along the rachis, so it swells and bends with it as a stem
        side: P0, cols: 2, fold: o.vee * 0.8, stem: true,
        width: t => { const s = t * L, k = (t - kb) / (0.985 - kb); if (k <= 0 || k >= 1) return 0; const young = s > f.s0 ? mix(0.75, 0.2, clamp((s - f.s0) / Math.max(1e-9, L - f.s0))) : 1; return Lp * env(k) * young * Math.cos(o.sweep * 0.6) * (0.72 + 0.28 * Math.abs(Math.sin(k * Math.PI * np))) },
        paint: (e, t, p) => { const i = Math.min(l.nodes.length - 1, Math.round(t * (l.nodes.length - 1))), q = l.nodes[i]; m.bind(q.flex, q.phase).flex(Lp * 0.3 * e, e, ph).ink(ctx.mark(shade(pal.leafAt(clamp(0.1 + t * 0.55 + e * 0.2 + o.tone)), 0.82 + 0.25 * e), p, t), (0.55 + 0.45 * t) * ctx.ground(p)).glow(pal.glow, t * L > f.s0 ? 0.5 * lit : 0) },
      })
      continue
    }
    for (let i = 0; i < np * 2; i++) {
      const sigma = i % 2 ? 1 : -1, k = (Math.floor(i / 2) + 0.5 + (o.alt && sigma > 0 ? 0.5 : 0)) / np; if (k >= 1) continue
      const s = L * mix(f.bare, 0.985, k), q = at(l.nodes, s), T = q.d, P0 = f.P ?? norm(cross(T, UP)), F = norm(cross(P0, T)), Pp = cross(T, F)
      const rolled = clamp((s - f.s0) / Math.max(1e-9, L - f.s0)), young = s > f.s0 ? mix(0.75, 0.25, rolled) : 1, lp = Lp * env(k) * young * rng.range(0.9, 1.1)
      if (lp < H * 0.01) continue
      const up = 1 - 0.95 * smooth(f.s0 - 0.08 * L, f.s0 + 0.04 * L, s), D = norm(add(add(mul(Pp, sigma * Math.cos(o.sweep)), mul(T, Math.sin(o.sweep))), mul(F, o.vee))), Fp = norm(sub(F, mul(D, dot(F, D))))
      const c = sample(coil(lp, { u: up, rise: 0.08, arch: o.pArch, turns: 2.2, keep: keepP, n: 120 }), fine ? 9 : 5, fine ? 0.4 : 0.7)
      const pts = c.map(e => { const p = add(q.p, add(mul(D, e.x), mul(Fp, e.y))); return p[1] < H * 0.006 ? [p[0], H * 0.006, p[2]] : p }), frame = j => { const th = c[j].th, t2 = add(mul(D, Math.cos(th)), mul(Fp, Math.sin(th))), n2 = add(mul(D, -Math.sin(th)), mul(Fp, Math.cos(th))); return { t2, n2, s2: cross(t2, n2) } }
      const bf = mix(q.a.flex, q.b.flex, q.u), bp = q.a.phase, amp = lp * 0.4, base = s / L
      m.at().bind(bf, bp)
      const leafColor = (v, e) => { let col = pal.leafAt(clamp(0.1 + base * 0.55 + v * 0.22 + o.tone)); if (s > f.s0) col = lerp(col, pal.disc, 0.4 * rolled + 0.2); return shade(col, 0.82 + 0.25 * e) }
      if (!fine) { // far away: one lobed strap per pinna, following its coil
        const lobes = Math.max(2, Math.round(o.per / 2)), w = lp * o.leafLen * 0.8
        m.skin(0.6, 0.45)
        blade(m, pts, { width: t => w * (1 - 0.75 * t) * (0.55 + 0.45 * Math.abs(Math.sin(t * Math.PI * lobes))), side: frame(0).s2, cols: 2, paint: (e, t, p) => m.flex(amp, t * 0.9, ph).ink(ctx.mark(leafColor(t, e), p, base), (0.55 + 0.45 * t) * ctx.ground(p)).glow() })
        continue
      }
      // one pinna is one part: its pinnules and sori grow on it, so they beat and close with it
      const loc = hold(m, pts[0], sub(pts[1], pts[0]))
      m.skin(0.4, 0.5)
      const tc = c.s0 / c.L, curlGlow = t => (t > tc ? smooth(tc, Math.min(1, tc + 0.1), t) : 0) * 0.6 * lit
      tube(m, pts.map(loc), { sides: 3, radius: t => mix(q.a.r, q.b.r, q.u) * 0.45 * (1 - t * 0.7), cap: 'none', paint: t => m.flex(amp, t * 0.9, ph).ink(pal.stemAt(clamp(0.5 + base * 0.5)), 0.7).glow(pal.glow, curlGlow(t)) })
      // pinnules along the pinna, small towards its tip and inside a coil
      const n2 = Math.max(2, Math.round(per * mix(0.5, 1, Math.sqrt(lp / Lp))))
      m.skin(0.65, 0.45, 0.05)
      for (let j = 0; j < n2 * 2; j++) {
        const s2 = (Math.floor(j / 2) + 0.5) / n2, side = j % 2 ? 1 : -1, ci = Math.min(c.length - 1, Math.round(s2 * (c.length - 1))), fr = frame(ci), ls = lp * o.leafLen * big * (1 - 0.55 * s2) * (c[ci].s > c.s0 ? 0.6 : 1), along = s2 * 0.9
        const y = norm(add(add(mul(fr.s2, side * Math.cos(o.sweep * 0.8)), mul(fr.t2, Math.sin(o.sweep * 0.8))), mul(fr.n2, 0.1))), x = norm(cross(y, fr.n2)), lf = { o: loc(pts[ci]), x, y, z: cross(x, y) }
        const lg = curlGlow(c[ci].s / c.L) * 0.35, paint = (e, v, p) => m.flex(amp, along + v * 0.08, ph).ink(ctx.mark(leafColor(s2 * 0.6 + v * 0.4, e), m.world(p), base), (0.55 + 0.45 * v) * ctx.ground(m.world(p))).glow(pal.glow, lg)
        if (o.leaf === 'scale') lamina(m, lf, ls, ls * 0.42, { outline: v => Math.sin(Math.PI * Math.min(1, v * 0.88 + 0.1)) ** 0.7, nu: 2, nv: 3, cup: 0.4, bend: 0.5, paint: (xx, v, p) => paint(Math.abs(xx), v, p) })
        else if (o.leaf === 'hand') palm(m, lf, ls * 0.9, { spread: 0.95, edge: e => 0.35 + 0.65 * Math.abs(Math.cos(e * o.fingers * Math.PI / 2)) ** 1.5, nu: ctx.detail > 0.75 ? o.fingers * 4 : o.fingers * 2 + 2, nv: 2, cup: 0.25, paint: (e, r, p) => paint(r, r, p) })
        else palm(m, lf, ls * 0.78, { spread: 0.8, edge: e => (0.9 + 0.1 * Math.abs(Math.cos(e * 7 * Math.PI))) * (1 - 0.28 * Math.exp(-e * e * 30)), nu: 6, nv: 2, cup: 0.12, wave: 0.08, paint: (e, r, p) => paint(r, r, p) })
      }
      // sori: lit beads in two rows beneath fertile pinnae
      if (f.fertile && s < f.s0) {
        const k = Math.max(1, ctx.count(Math.round(6 * o.sori))); m.skin(0.5, 0.7, 0.3)
        for (let j = 0; j < k * 2; j++) {
          const s2 = mix(0.1, 0.8, (Math.floor(j / 2) + 0.5) / k), ci = Math.round(s2 * (c.length - 1)), fr = frame(ci), side = j % 2 ? 1 : -1
          turned(m, loc(add(pts[ci], add(mul(fr.n2, -lp * 0.012), mul(fr.s2, side * lp * o.leafLen * 0.3)))), mul(fr.n2, -1), lp * 0.03, [[0.8, 0], [1, 0.5], [0, 1]], { sides: 4, paint: v => m.flex(amp, s2 * 0.9, ph).ink(pal.nubAt(0.4 + 0.6 * v), 0.8).glow(pal.glow2, (0.7 + 0.3 * v) * lit) })
        }
      }
    }
  }
  m.at()
}

Object.assign(ORGANS, {
  /** A fertile spike: tiers of short twigs, each holding a cluster of lit spore cases, ending in a curl. */
  sporespike(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('sporespike', r => ({ len: r.range(2.4, 3.6), tiers: r.int(6, 11), per: r.int(3, 6), curl: r.chance(0.6) }))
    const ph = rng.next(), c = sample(coil(o.len, { u: o.curl ? 0.82 : 1, rise: Math.PI / 2, turns: 2.4, n: 160 }), 10, 0.4), pts = c.map(e => [e.x, e.y, 0])
    m.at(f, R).skin(0.45, 0.5)
    tube(m, pts, { sides: ctx.sides(5), radius: t => mix(0.1, 0.035, t), cap: 'point', paint: t => m.flex(o.len * 0.25, t * 0.9, ph).ink(pal.stemAt(0.85), 0.7).glow(pal.glow, t ** 6 * 0.6 * lit) })
    const n = few(ctx, o.tiers, 0.5)
    m.skin(0.5, 0.75, 0.3)
    for (let i = 0; i < n; i++) {
      const t = mix(0.12, 0.78, i / Math.max(1, n - 1)), ci = Math.round(t * (c.length - 1)), base = pts[ci], k = Math.max(1, ctx.count(o.per)), size = 0.22 * (0.55 + 0.45 * Math.sin(Math.PI * t))
      for (let j = 0; j < k; j++) { const a = i * GOLDEN + j / k * TAU, d = norm([Math.cos(a), 0.45, Math.sin(a)]); turned(m, mad(base, d, 0.05), d, size, PROFILES.ball, { sides: ctx.sides(6), paint: v => m.flex(o.len * 0.25, t * 0.9, ph).ink(pal.nubAt(0.3 + 0.7 * v), 0.6 + 0.4 * v).glow(pal.glow2, v * 0.75 * lit) }) }
    }
    m.at()
  },
  /** A fiddlehead: one tight, scaly spiral with a lit heart. Sits on any stem. */
  crozierhead(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, ph = rng.next(), c = sample(coil(3, { u: 0.25, rise: Math.PI / 2, turns: 2.8, n: 200 }), 8, 0.3), pts = c.map(e => [e.x, e.y, 0])
    m.at(f, R).skin(0.55, 0.55)
    tube(m, pts, { sides: ctx.sides(8), radius: t => 0.22 * (1 - t * 0.75), cap: 'round', paint: t => m.flex(0.6, t * 0.6, ph).ink(lerp(pal.stemAt(0.7), pal.disc, t), 0.6 + 0.4 * t).glow(pal.glow, smooth(0.8, 1, t) * 0.8 * lit) })
    const n = ctx.count(40); m.skin(0.4, 0.3)
    for (let i = 0; i < n; i++) { const t = rng.range(0.1, 0.95), ci = Math.round(t * (c.length - 1)), d = norm(add(rng.dir(), [0, 0, 0])); turned(m, mad(pts[ci], d, 0.15 * (1 - t * 0.7)), d, 0.05, [[0.6, 0], [0.4, 1.5], [0, 3]], { sides: 3, paint: v => m.flex(0.6, t * 0.6, ph).ink(lerp(pal.base, pal.thread, 0.6 * v)).glow() }) }
    m.at()
  },
})
