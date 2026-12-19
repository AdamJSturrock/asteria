// Gourdlings: vines that sprawl, loop and climb, carrying gourds of every build: warted, striped, necked, winged, and some split open and lit.
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, table, TAU } from '../core/math.js'
import { curve } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { arcPts, even, limbOf, mixc, shade } from './orders2.js'

const UP = [0, 1, 0]
/** Gourd builds, stem end (s 0) to blossom end (s 1): length in sizes, radius stops, how far the neck swings off the body. */
const BUILDS = {
  round: { len: 0.72, r: [[0, 0], [0.05, 0.22], [0.22, 0.46], [0.5, 0.52], [0.82, 0.4], [0.97, 0.12], [1, 0]], dimple: 0.07 },
  egg: { len: 1, r: [[0, 0], [0.07, 0.15], [0.4, 0.33], [0.72, 0.37], [0.93, 0.22], [1, 0]] },
  bottle: { len: 1.35, r: [[0, 0], [0.03, 0.07], [0.15, 0.1], [0.32, 0.22], [0.44, 0.2], [0.56, 0.13], [0.76, 0.38], [0.9, 0.34], [1, 0]] },
  swan: { len: 1.7, bend: 2.1, r: [[0, 0], [0.03, 0.05], [0.45, 0.065], [0.62, 0.15], [0.8, 0.34], [0.93, 0.3], [1, 0]] },
  club: { len: 1.8, bend: 0.5, r: [[0, 0], [0.03, 0.06], [0.3, 0.085], [0.7, 0.18], [0.9, 0.21], [1, 0]] },
  turban: { len: 0.8, r: [[0, 0], [0.06, 0.18], [0.2, 0.3], [0.3, 0.24], [0.4, 0.42], [0.7, 0.52], [0.93, 0.32], [1, 0]], dimple: 0.05 },
}
export const gourdLook = r => ({
  kinds: [r.pick(Object.keys(BUILDS)), r.pick(Object.keys(BUILDS))], ribs: r.int(6, 14), ribDepth: r.range(0.03, 0.12), warts: r.chance(0.5) ? r.range(0.4, 1) : 0, stripes: r.chance(0.6) ? r.range(0.4, 1) : 0, wings: r.chance(0.3) ? r.pick([4, 5, 6, 8]) : 0,
  petals: r.int(3, 6), seeds: r.pick([3, 3, 5]), peel: r.range(1.6, 2.6), lobes: r.pick([3, 5, 5, 7]), lobeDepth: r.range(0.25, 0.6), tendril: r.range(0.8, 1.3), flower: r.range(0, 0.25), wart: r.range(5, 9), speck: r.chance(0.5) ? 1 : 0,
})

/** Centre line of a build: [x, y] per s, bending off the body towards the stem end. */
function spine(b, n) {
  const pts = [[0, b.dimple ? b.dimple * b.len : 0]], ang = []; let x = 0, y = pts[0][1]
  for (let i = 0; i <= n; i++) { const s = i / n, th = (b.bend ?? 0) * (1 - smooth(0, 0.62, s)); ang.push(th); if (i) { x += Math.sin(th) * b.len / n; y += Math.cos(th) * b.len / n; pts.push([x, y]) } }
  return { pts, ang }
}

/** One gourd on frame F (origin at the stem, +y towards the blossom end), `size` metres long-ish. split: peeled open round a lit core. */
export function gourd(ctx, m, F, size, kind, o, { split = false, ph = 0, tone = 0 } = {}) {
  const pal = ctx.pal, b = BUILDS[kind], nv = ctx.k(size / ctx.height > 0.15 ? 38 : 28, 8), nu = ctx.k(Math.max(36, o.ribs * 4), 12), sp = spine(b, nv), seed = ctx.rng.range(0, 99), s0 = split ? 0.5 : 1
  const R = s => table(b.r, s), at = (s, a, k = 1) => { const i = Math.min(nv, Math.round(s * nv)), [x, y] = sp.pts[i], th = sp.ang[i], r = R(s) * k; return [x + Math.cos(th) * Math.cos(a) * r, y - Math.sin(th) * Math.cos(a) * r, Math.sin(a) * r] }
  const groove = a => 1 - Math.abs(Math.sin(a * o.ribs / 2)) ** 0.5, wart = p => o.warts ? smooth(0.34, 0.06, cells(p[0] * o.wart + seed, p[1] * o.wart, p[2] * o.wart)[0]) * o.warts : 0
  const shape = (s, a) => { const f = Math.sin(Math.PI * clamp(s)) ** 0.6, p = at(s, a, 1 - o.ribDepth * groove(a) * f), w = wart(p) * f; return w ? at(s, a, (1 - o.ribDepth * groove(a) * f) * (1 + w * 0.09)) : p }
  const dark = pal.backAt(0.15 + tone * 0.2), mid = pal.discAt(0.45 + tone * 0.3), pale = pal.rim
  const skinAt = (s, a, p) => { const n = fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 3), st = o.stripes * smooth(0.3, 0.75, groove(a) + n * 0.35), w = wart(p), dot = smooth(0.12, 0.04, cells(p[0] * 22 + seed, p[1] * 22, p[2] * 22)[0]) * o.speck, star = smooth(0.84, 1, s) * (0.5 + 0.5 * Math.cos(a * 5)); let c = mixc(mixc(mid, dark, clamp(0.25 + n * 0.9)), pale, Math.max(st * 0.8, dot * 0.7)); c = mixc(c, pal.tip, Math.max(w * 0.65, star * 0.5)); c = mixc(c, pal.stemAt(0.4), smooth(0.14, 0, s) * 0.8); return shade(c, 0.8 + 0.35 * (1 - groove(a))) }
  m.at(F, size).bind(m.b[0], m.b[1]).skin(0.35, 0.75, 0.08)
  surface(m, nu, nv, (u, v) => shape(v * s0, u * TAU), { loop: true, paint: (u, v, p) => { const s = v * s0; m.flex(0.04, s, ph).ink(ctx.mark(skinAt(s, u * TAU, p), m.world(p), 0.6), 0.55 + 0.45 * smooth(-0.3, 0.3, Math.sin(u * TAU)) * 0.5 + 0.25).glow(pal.glow, split ? smooth(0.35, 0.5, s) * 0.4 * ctx.lit : 0) } })
  // Wings run down the ridges, ruffled at the edge and lit along it.
  for (let k = 0; k < o.wings; k++) {
    const a = (k + 0.5) / o.wings * TAU + TAU / o.ribs / 2 * 0, W = 0.11 * b.len
    surface(m, 3, nv, (u, v) => { const s = mix(0.06, 0.94, v) * s0, p = at(s, a, 0.96), q = at(s, a, 2), d = norm(sub(q, p)), w = W * Math.sin(Math.PI * mix(0.06, 0.94, v)) ** 0.7 * u; return add(mad(p, d, w), [0, 0, 0.015 * Math.sin(v * 40 + k) * u * b.len]) }, { thin: true, paint: (u, v) => m.flex(0.05, v, ph).skin(0.8, 0.5).ink(mixc(mid, pale, u), 0.8).glow(pal.glow2, smooth(0.7, 1, u) * 0.5 * ctx.lit) })
  }
  if (split) {
    // Peeled: the rind past the waist opens in petals hinged at the cut, round a clear lit core seeded in rows.
    const k = o.petals, wHalf = Math.PI / k * 0.93, a0 = seed
    for (let j = 0; j < k; j++) {
      const aj = a0 + j / k * TAU, i0 = Math.round(s0 * nv), th = sp.ang[i0], t = [Math.sin(th), Math.cos(th), 0], N = [Math.cos(th) * Math.cos(aj), -Math.sin(th) * Math.cos(aj), Math.sin(aj)], T = norm(cross(t, N))
      surface(m, ctx.k(8, 4), ctx.k(12, 6), (u, v) => { const a = aj + (u - 0.5) * 2 * wHalf, s = mix(s0, 1, v), P0 = shape(s0, a), Q = shape(s, a); return add(P0, rotate(sub(Q, P0), T, o.peel * v ** 0.9)) }, { thin: true, paint: (u, v, p) => { const e = Math.abs(u - 0.5) * 2; m.flex(0.12, s0 + v * 0.5, ph).skin(0.7, 0.6).ink(mixc(skinAt(mix(s0, 1, v), aj, p), pal.throat, smooth(0.6, 1, e) * 0.6), 0.8).glow(pal.glow, (smooth(0.75, 1, e) * 0.5 + v * 0.2) * ctx.lit) } })
    }
    m.skin(0.92, 0.9, 0.2)
    surface(m, ctx.k(20, 10), ctx.k(12, 6), (u, v) => at(mix(s0 - 0.12, 0.96, v), u * TAU, 0.72 + 0.04 * Math.sin(u * TAU * o.seeds)), { loop: true, glass: true, paint: (u, v) => m.flex(0.04, s0 + v * 0.4, ph).ink(pal.discAt(0.3 + v * 0.5)).glow(pal.glow, (0.35 + 0.4 * Math.sin(Math.PI * v)) * ctx.lit) })
    for (let l = 0; l < o.seeds; l++) for (let i = 0, n = ctx.count(7); i < n; i++) {
      const s = mix(s0 - 0.05, 0.9, (i + 0.5) / n), a = a0 + (l + 0.5) / o.seeds * TAU, p = at(s, a, 0.38), q = at(s, a, 1.2)
      turned(m, p, norm(sub(q, p)), R(s) * 0.16 / 1, PROFILES.drop, { sides: ctx.sides(6), paint: v => m.flex(0.04, s, ph).skin(0.6, 0.9).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * ctx.lit) })
    }
  }
  // A corky stub and a five-point cap where the stalk holds on.
  m.skin(0.15, 0.3).glow()
  turned(m, at(0, 0), [0, -1, 0], 0.05 * b.len, [[0.4, -0.6], [0.55, 0.5], [0.45, 1.6], [0.7, 2.4], [0, 2.5]], { sides: ctx.sides(7), section: (a, v) => 1 + 0.25 * Math.cos(a * 5) * (1 - v), paint: v => m.flex(0.02, 0, ph).ink(pal.stemAt(0.3 + v * 0.3), 0.6) })
  m.at()
}

/** A palmate leaf on a petiole: lobed shield, veins running out to the lobe tips. F: origin at the petiole, y forward, z up. */
export function palm(ctx, m, F, L, o, ph) {
  const pal = ctx.pal, k = o.lobes, tmax = 2.55, step = tmax * 0.86 * 2 / (k - 1), dd = o.lobeDepth, sd = ctx.rng.range(0, 9)
  const edge = th => 1 - dd * (0.5 - 0.5 * Math.cos(th * TAU / step)) ** 0.7, vein = (th, v) => { const x = th / step, d = Math.abs(x - Math.round(x)) * step; return 1 - smooth(0, 0.05 / Math.max(v, 0.15), d) }
  m.at(F, L)
  surface(m, ctx.k(18, 8), ctx.k(8, 4), (u, v) => { const th = (u - 0.5) * 2 * tmax, r = edge(th) * v * (1 - 0.18 * Math.abs(th) / tmax), z = 0.2 * v * v - 0.1 * v + 0.09 * v ** 3 * Math.sin(th * 9 + sd); return [Math.sin(th) * r, Math.cos(th) * r * 0.92 + 0.02, z] }, {
    thin: true, paint: (u, v) => { const th = (u - 0.5) * 2 * tmax, vn = vein(th, v); m.flex(0.18, v, ph).skin(0.7, 0.45).ink(mixc(pal.leafAt(clamp(0.15 + v * 0.55)), pal.rim, vn * 0.35), 0.65 + 0.35 * v).glow(pal.glow, vn * 0.5 * ctx.lit) },
  })
  m.at()
}

/** A spring tendril: a reach, then a coil that changes hand halfway, as a pulled spring does. */
function tendril(ctx, m, p, d, L, ph) {
  const n = ctx.k(40, 14), base = arcPts(p, d, L, n, { goal: UP, pull: 0.8 }), rc = L * 0.06, turns = ctx.rng.range(4, 7), pts = []
  for (let i = 0; i <= n; i++) { const t = i / n, f = base[Math.min(n, i + 1)], e = base[Math.max(0, i - 1)], y = norm(sub(f, e)), x = norm(cross(y, [0.3, 1, 0.2])), z = cross(x, y), w = t < 0.62 ? t : 1.24 - t, a = w * turns * TAU, r = rc * smooth(0.18, 0.4, t) * (1.1 - t * 0.5); pts.push(add(base[i], add(mul(x, Math.cos(a) * r), mul(z, Math.sin(a) * r)))) }
  m.at().root(p, d)
  tube(m, pts, { sides: ctx.sides(4), cap: 'point', radius: t => L * 0.008 * (1.3 - t), paint: t => m.flex(L * 0.4, t, ph).skin(0.5, 0.5).glow().ink(ctx.pal.stemAt(0.6 + t * 0.4)) })
}

/** A five-point trumpet flower, open towards +y of F. */
function trumpet(ctx, m, F, R, ph) {
  const pal = ctx.pal; m.at(F, R)
  surface(m, ctx.k(30, 15), ctx.k(9, 5), (u, v) => { const a = u * TAU, tip = Math.abs(Math.cos(a * 2.5)) ** 0.6, r = (0.12 + 0.88 * v ** 2) * (1 + 0.28 * tip * v * v), y = v * 0.9 - 0.25 * v ** 3 * tip; return [Math.cos(a) * r, y, Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v) => m.flex(0.15, v, ph).skin(0.8, 0.5).ink(pal.discAt(0.15 + v * 0.8), 0.6 + 0.4 * v).glow(pal.glow, (1 - v) ** 2 * 0.8 * ctx.lit) })
  turned(m, [0, 0.1, 0], [0, 1, 0], 0.06, PROFILES.club, { sides: 6, paint: v => m.flex(0.1, v, ph).ink(pal.tip).glow(pal.glow2, v * 0.8 * ctx.lit) })
  m.at()
}

export function gourdling(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('gourd', gourdLook), plan = ctx.once('plan', r => r.weighted({ sprawl: 3, mound: 2, arbor: 3, loops: 2 })), a0 = rng.range(0, TAU), vr = H * g.girth, seed = rng.range(0, 99)
  const vine = (pts, f0, f1, ph, r0 = vr, r1 = vr * 0.45) => { m.skin(0.3, 0.55); const l = limbOf(even(pts), { r0, r1, f0, f1, ph }); limbTube(ctx, m, l, { sides: 8, dense: 1 / ctx.fine, section: a => 1 + 0.08 * Math.cos(a * 5), glow: (t, T) => ctx.veins ? [pal.glow, 0.25 * ctx.veins] : null }); take(l.nodes.map(q => [q.p, q.r * 1.2 + H * 0.005]), 'v', l); return l }
  // Stalks are stems: they sway with the vine where they leave it and never beat, so what hangs on their end stays on it.
  const stalk = (pts, r, q, c) => limbTube(ctx, m, limbOf(pts, { r0: r, r1: r, f0: q.flex, f1: q.flex, ph: q.phase }), { sides: 5, dense: 1, color: () => c })
  // Fruit comes first: every vine's gourds are placed before anything else is drawn, each clear of the others and of other vines. Leaves
  // then keep out of the fruit and other vines, and tendrils and flowers out of all of it, so nothing hangs through anything else; each is
  // judged as a few balls. Leaves may lie over leaves, as foliage does.
  // Vines are obstacles too, all but the one a thing grows from (own) near the spot it grows from (within keep of near).
  const taken = [], hits = (balls, kinds, own, near, keep = 1e9) => balls.some(([c, r]) => taken.some(([q, k, w, id]) => kinds.includes(w) && !(id === own && Math.hypot(...sub(q, near ?? q)) < keep) && Math.hypot(...sub(c, q)) < r + k)), take = (balls, w, id) => { for (const b of balls) taken.push([...b, w, id]); return true }
  let gourds = 0; const most = Math.round(g.gourds), vines = []
  const dress = (l, opts = {}) => vines.push([l, opts])
  // What grows at each node of a vine, decided before anything is drawn.
  const plan1 = (l, { hang = false } = {}) => {
    const N = l.nodes, step = Math.max(1, Math.round(N.length / (7 * g.leafy))), out = []
    for (let i = 2; i < N.length - 1; i += step) {
      const q = N[i], d = norm(sub(N[i + 1].p, N[i - 1].p)), side = norm(cross(d, UP)), s = (i / step) % 2 ? 1 : -1, ph = q.phase + i * 0.03, at = { q, ph, l }
      out.push(at)
      // Leaf on a petiole standing up off the vine, judged as six balls over its fan and a string down its petiole.
      const pd = norm(add(add(mul(side, s * 0.45), UP), mul(d, 0.2))), pl = H * rng.range(0.07, 0.13) * (hang ? 0.7 : 1), pe = arcPts(q.p, pd, pl, 6, { goal: norm(add(mul(side, s), [0, 0.3, 0])), pull: 0.6 })
      const fwd = norm(add(mul(side, s), mul(d, 0.3))), z = norm(add(UP, mul(fwd, -0.35))), y = norm(sub(fwd, mul(z, fwd[0] * z[0] + fwd[1] * z[1] + fwd[2] * z[2]))), x = cross(y, z), L = H * g.leafSize * rng.range(0.75, 1.2)
      const fan = L => [[pe[6], L * 0.35], [mad(pe[6], y, L * 0.55), L * 0.45], [add(pe[6], add(mul(x, L * 0.55), mul(y, L * 0.25))), L * 0.4], [add(pe[6], add(mul(x, -L * 0.55), mul(y, L * 0.25))), L * 0.4], [add(pe[6], add(mul(x, L * 0.45), mul(y, -L * 0.4))), L * 0.35], [add(pe[6], add(mul(x, -L * 0.45), mul(y, -L * 0.4))), L * 0.35], ...pe.slice(1).map(p => [p, vr * 0.6])]
      at.leaf = { pe, F: { o: pe[6], y, z, x }, L, fan }
      if (i % (step * 2) === 0) { const td = norm(add(mul(side, -s), [0, 0.5, 0])), tl = H * 0.13 * o.tendril; at.coil = { td, tl, balls: [[mad(q.p, norm(add(td, UP)), tl * 0.5), tl * 0.45]] } }
      if (gourds < most && rng.chance(g.fruit) && i > 3) {
        const kind = o.kinds[rng.chance(0.65) ? 0 : 1], sz = H * rng.range(0.17, 0.32) * (BUILDS[kind].len > 1.3 ? 0.8 : 1), split = rng.chance(g.split), b = BUILDS[kind], wide = Math.max(...b.r.map(r => r[1])) * sz
        const hangs = hang || q.p[1] > vr * 5, room = q.p[1] - b.len * sz * 1.1 - H * 0.03
        if (hangs && room < H * 0.02) continue
        const j0 = [rng.range(-0.15, 0.15), rng.range(-0.15, 0.15)], m0 = rng.range(-0.6, 0.6), tone = rng.range(-0.2, 0.3)
        // Where it would hang, stand or lie; the first of a few tries that is clear of other fruit and other vines wins.
        const place = (k, e) => {
          if (hangs) { const p = mad(q.p, UP, -vr * 2), dn = norm([j0[0] + e * 0.3, -1, j0[1] - e * 0.3]); return { st: [[q.p, mad(q.p, dn, H * 0.03), p], vr * 0.35, 0.7], F: frame(p, dn, side) } }
          if (kind === 'round' || kind === 'turban') { const p = add(mad(q.p, side, k * wide * 1.1), mad([0, b.len * sz * 0.98, 0], d, e * wide)); return { st: [[q.p, add(mad(q.p, side, k * wide * 0.6), [0, b.len * sz * 1.1, 0]), p], vr * 0.4, 0.6], F: frame(p, [0, -1, 0], side) } }
          const out = norm(add(mul(side, k), mul(d, m0 + e))), lift = b.bend ? spine(b, 20).pts[17][0] * sz : 0, p = add(mad(q.p, side, k * (vr * 2.5 + wide)), [0, wide * 0.95 + lift, 0]) // lying beside its vine, not on it
          return { st: [[q.p, add(mad(q.p, side, k * (vr + wide * 0.5)), [0, p[1] * 0.7, 0]), p], vr * 0.4, 0.6], F: frame(p, out, [0, -1, 0]) }
        }
        for (const [k, e] of [[s, 0], [-s, 0], [s, 0.7], [-s, -0.7], [s, -0.7], [-s, 0.7]]) {
          // Balls down its own bent spine, wings and all; peeled petals splay wide of the waist. Its stalk joins the vines in the way of others.
          const { st, F } = place(k, e), sp = spine(b, 10), fin = o.wings ? 0.11 * b.len * sz : 0
          const body = [0, 1, 3, 5, 7, 9].map(i => [add(F.o, add(mul(F.x, sp.pts[i][0] * sz), mul(F.y, sp.pts[i][1] * sz))), Math.max(table(b.r, i / 10), 0.08) * sz * 1.15 + fin]).concat(split ? [[mad(F.o, F.y, b.len * sz * 0.55), Math.max(wide, b.len * sz * 0.5) * 1.1]] : [])
          if (!hits(body, ['g', 'v'], l, q.p, wide + vr * 4) && take(body, 'g') && take(even(st[0], 6).map(p => [p, vr]), 'v', l)) { at.gourd = { st, F, sz, kind, split, tone }; gourds++; break }
        }
      } else if (rng.chance(o.flower)) { const up = norm(add(UP, mul(side, -s * 0.5))), e = mad(q.p, up, H * 0.06); at.flower = { up, e, balls: [[mad(e, up, H * 0.03), H * 0.06]] } }
    }
    return out
  }
  const draw = nodes => {
    for (const { q, ph, l, leaf, coil, gourd: gd, flower } of nodes) {
      // A leaf crowded by fruit or a vine grows smaller, and only gives up when even a small one would not fit.
      const L = [1, 0.8, 0.62].map(k => leaf.L * k).find(L => !hits(leaf.fan(L), ['g', 'v', 't', 'f'], l))
      if (L && take(leaf.fan(L), 'l')) {
        m.at(); limbTube(ctx, m, limbOf(leaf.pe, { r0: vr * 0.32, r1: vr * 0.22, f0: q.flex, f1: q.flex + 0.06, ph }), { sides: 5, dense: 1 })
        m.bind(q.flex + 0.06, q.phase); palm(ctx, m, leaf.F, L, o, ph)
      }
      m.bind(q.flex, q.phase)
      if (coil && !hits(coil.balls, ['g', 'l', 't', 'f', 'v'], l) && take(coil.balls, 't')) tendril(ctx, m, q.p, coil.td, coil.tl, ph + 0.3)
      if (gd) { stalk(gd.st[0], gd.st[1], q, pal.stemAt(gd.st[2])); m.bind(q.flex, q.phase); gourd(ctx, m, gd.F, gd.sz, gd.kind, o, { split: gd.split, ph, tone: gd.tone }) }
      if (flower && !hits(flower.balls, ['g', 'l', 't', 'f']) && take(flower.balls, 'f')) { stalk([q.p, flower.e], vr * 0.25, q, pal.stemAt(0.8)); m.bind(q.flex, q.phase); trumpet(ctx, m, frame(flower.e, flower.up), H * 0.045, ph) }
    }
  }
  // A path that crawls over the ground, turning as the soil tells it to.
  const crawl = (p, a, L, n, hoop = 0, rise = 0) => { const pts = []; for (let i = 0; i <= n; i++) { const t = i / n, y = Math.max(rise * Math.sin(Math.PI * Math.min(1, t / 0.42)) * (t < 0.42 ? 1 : 0), hoop ? hoop * Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t * 0.4) : 0); pts.push([p[0], vr + y, p[2]]); a += noise(p[0] / H * 3 + seed, p[2] / H * 3, 1) * 0.7; p = [p[0] + Math.cos(a) * L / n, 0, p[2] + Math.sin(a) * L / n] } return pts }
  const n = Math.round(g.vines)
  if (plan === 'arbor') {
    // Old vines rope together into a post, and the young ones pour off its top.
    const top = [Math.cos(a0) * H * 0.05, H * 0.62, Math.sin(a0) * H * 0.05], k = rng.int(3, 4)
    for (let j = 0; j < k; j++) vine(Array.from({ length: 12 }, (_, i) => { const t = i / 11, a = j / k * TAU + t * 5; return [top[0] * t + Math.cos(a) * vr * 1.6 * (1 + (1 - t) ** 3 * 2), top[1] * t, top[2] * t + Math.sin(a) * vr * 1.6 * (1 + (1 - t) ** 3 * 2)] }), 0, 0.35, j / k, vr * 1.5, vr * 1.1)
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), out = [Math.cos(a), 0, Math.sin(a)], pts = arcPts(top, norm(add(out, [0, 0.9, 0])), H * rng.range(0.7, 1.05), ctx.k(24, 12), { axis: norm(cross(out, UP)), turn: -rng.range(2.2, 3), wob: 0.05, q: i }); dress(vine(pts.filter(p => p[1] > H * 0.06), 0.35, 1, i / n), { hang: true }) }
  } else if (plan === 'mound') {
    const big = H * rng.range(0.42, 0.55), kind = rng.pick(['round', 'turban', 'egg'])
    const F = frame([0, BUILDS[kind].len * big * 0.97, 0], [0, -1, 0]), wide = Math.max(...BUILDS[kind].r.map(x => x[1])) * big
    m.bind(0, 0); gourd(ctx, m, F, big, kind, o, { split: rng.chance(0.6), ph: 0, tone: 0.1 }); take([0.2, 0.5, 0.8].map(t => [mad(F.o, F.y, BUILDS[kind].len * big * t), wide]), 'g')
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, r = Math.max(...BUILDS[kind].r.map(x => x[1])) * big * 0.9; dress(vine(crawl([Math.cos(a) * r, 0, Math.sin(a) * r], a + 0.6, H * rng.range(0.6, 0.9), ctx.k(26, 12)), 0, 0.2, i / n)) }
  } else {
    const hoop = plan === 'loops' ? H * rng.range(0.25, 0.45) : 0
    // The knob the vines leave from is their own root: stem, so it swells with them and never beats.
    m.at().root([0, 0, 0], UP, false).bind(0, 0); m.held = true
    turned(m, [0, 0, 0], UP, vr * 3, [[1, 0], [1.3, 0.5], [0.9, 1.2], [0.4, 1.8], [0, 2]], { sides: ctx.sides(10), paint: v => m.flex(0).skin(0.2, 0.4).ink(pal.stemAt(0.1 + v * 0.3), 0.6).glow() }); m.held = false
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3); dress(vine(crawl([0, 0, 0], a, H * rng.range(0.6, 0.95), ctx.k(30, 14), hoop, hoop ? 0 : H * rng.range(0.25, 0.5)), 0, hoop ? 0.45 : 0.3, i / n), { hang: false }) }
  }
  const nodes = vines.map(([l, opts]) => plan1(l, opts))
  nodes.forEach(draw)
  m.at()
}
