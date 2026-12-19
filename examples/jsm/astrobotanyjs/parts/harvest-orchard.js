// Orchardballs: small round trees heavy with fruit you would want to pick. The trunk is a braid of strands that fused as
// they grew; twigs reach out to a round shell and end in leaf rosettes; fruit hangs under them and some lies at the foot.
import { add, clamp, cross, curve, dist, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { hang } from './harvest.js'

/** A limb from a list of points, continuing the length and rhythm of the node it grows from. */
function limbOf(G, pts, r0, r1, depth, from, tip = false) {
  let len = from?.len ?? 0; const ph = from?.phase ?? G.rng.next(), nodes = pts.map((p, i) => { if (i) len += dist(p, pts[i - 1]); return { p, r: mix(r0, r1, i / (pts.length - 1)), len, phase: ph } })
  const l = { nodes, depth, dir: norm(sub(pts[pts.length - 1], pts[pts.length - 2])) }; G.limbs.push(l)
  if (tip) G.tips.push({ limb: l, node: nodes[nodes.length - 1], p: pts[pts.length - 1], dir: l.dir, r: r1, depth })
  return l
}

/** A small glossy leaf, cheap enough to make by the hundred. Grows along +y of f, face +z. pin: [point, axis] of the piece it
 *  belongs to, so a rosette or a fruit and its leaf pulse as one; else it pivots on its own base. */
export function leaflet(ctx, m, f, size, o, ph, tone = 0, pin) {
  const pal = ctx.pal; m.at(f, size); if (pin) m.anchor(pin[0], pin[1])
  surface(m, ctx.k(5, 2), ctx.k(7, 4), (u, v) => { const x = (u - 0.5) * 2, w = Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.03)) ** 0.8 * o.wide * 0.5 * (1 - v * (1 - o.tip) * 0.7) * (o.serr ? 1 + 0.12 * Math.sin(v * 40) : 1); return [x * w, v, Math.abs(x) ** 1.5 * w * o.cup * 2 + o.curl * v * v * 0.35] },
    { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.18, x); m.flex(0.2, v, ph).skin(0.55, 0.8).ink(pal.leafAt(clamp(0.12 + tone + v * 0.42 + x * 0.14)).map(c => c * (0.82 + 0.18 * mid)), 0.6 + 0.4 * v).glow(pal.glow, mid * v * 0.1 * ctx.lit) } })
  m.at()
}

/** A core from y0 up to the fruit's top at y1, where its stalk comes in: what grows inside a clear fruit hangs from it. */
const core = (ctx, m, y0, y1, w, s) => turned(m, [0, y0, 0], [0, 1, 0], 1, [[w, 0], [w * 0.7, (y1 - y0) * 0.9], [w * 0.9, y1 - y0], [0, y1 - y0 + w * 0.5]], { sides: ctx.sides(5), paint: v => m.skin(0.6, 0.7).ink(ctx.pal.stemAt(0.75 + v * 0.2)).glow(ctx.pal.glow2, (0.6 - v * 0.4) * s.lit * ctx.lit) })

/** Fruit, each drawn round its middle in a unit frame whose +y points up its stalk. s: { seed, tone (ripeness), lit }. */
export const FRUITS = {
  /** Blushed on the sunny side, speckled, dimpled at both ends, a lit star where the flower was. */
  apple(ctx, m, o, s) {
    const pal = ctx.pal
    surface(m, ctx.k(22, 10), ctx.k(14, 7), (u, v) => { const a = u * TAU, b = v * Math.PI, k = (1 - 0.2 * Math.exp(-((Math.PI - b) ** 2) * 5) - 0.1 * Math.exp(-b * b * 7) + 0.035 * Math.cos(a * o.lobes) * Math.sin(b) ** 2) * (1 + 0.08 * Math.cos(b) * o.pear); return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * k * 0.94, Math.sin(a) * Math.sin(b) * k] },
      { loop: true, paint: (u, v, p) => { const side = 0.5 + 0.5 * Math.cos(u * TAU + s.seed * 7), n = fbm(p[0] * 2.5 + s.seed * 9, p[1] * 2.5, p[2] * 2.5, 3), [c1] = cells(p[0] * 6 + s.seed * 5, p[1] * 6, p[2] * 6), blush = clamp(s.tone * 1.1 + side * 0.5 + n * 0.5 - 0.3), c = lerp(pal.leafAt(clamp(0.5 + v * 0.25 + n * 0.2)), pal.discAt(clamp(0.4 + blush * 0.55)), clamp(s.tone * 1.3 + side * 0.25 - 0.1)); m.skin(0.35, 0.95, 0.12).ink(lerp(c, pal.tip, smooth(0.2, 0.08, c1) * 0.5), 0.55 + 0.45 * smooth(-1, 0.4, p[1])).glow(pal.glow2, (smooth(0.85, 1, 1 - v) * 0.6 + smooth(0.3, 1, 1 - v) * 0.35 + 0.08) * s.lit * ctx.lit) } })
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; turned(m, [Math.cos(a) * 0.08, -0.86, Math.sin(a) * 0.08], [Math.cos(a), -0.6, Math.sin(a)], 0.05, [[1, 0], [0.5, 1.4], [0, 2.4]], { sides: 3, paint: v => m.skin(0.3, 0.3).ink(pal.stemAt(0.5 + v * 0.3)).glow(pal.glow2, v * 0.6 * s.lit * ctx.lit) }) }
  },
  /** Segments that glow under a clear, pored peel. */
  citrus(ctx, m, o, s) {
    const pal = ctx.pal, n = o.lobes, nv = ctx.k(14, 7), sq = 0.92
    // The segments meet at a core that runs from the stalk to the flower end, so they hang in the peel and do not float.
    surface(m, ctx.k(n * 4, 12), nv, (u, v) => { const a = u * TAU, b = v * Math.PI, g = Math.abs(Math.sin(a * n / 2)) ** 0.4, k = 0.84 * (1 - 0.14 * (1 - g) * Math.sin(b)) + 0.13 * (Math.exp(-((Math.PI - b) ** 2) * 12) + Math.exp(-b * b * 12)); return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * k * sq, Math.sin(a) * Math.sin(b) * k] },
      { loop: true, paint: u => { const g = Math.abs(Math.sin(u * TAU * n / 2)); m.skin(0.85, 0.7).ink(lerp(pal.discAt(0.45 + g * 0.45), pal.leafAt(0.7), (1 - s.tone) * 0.5)).glow(pal.glow, g ** 2 * 0.8 * s.lit * ctx.lit) } })
    surface(m, ctx.k(28, 12), nv, (u, v) => { const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)], k = 1 + 0.018 * noise(d[0] * 13 + s.seed * 9, d[1] * 13, d[2] * 13) - 0.04 * Math.exp(-((Math.PI - b) ** 2) * 6); return [d[0] * k, d[1] * k * sq, d[2] * k] },
      { loop: true, glass: true, paint: (u, v) => m.skin(0.8, 0.95, 0.15).ink(lerp(pal.leafAt(0.55 + v * 0.3), pal.discAt(0.75 + v * 0.2), clamp(s.tone * 1.4 - 0.1))).glow(pal.glow, 0.05 * ctx.lit) })
  },
  /** Clear and striped with veins, a knot of lit seeds inside, a dry tuft below. */
  berry(ctx, m, o, s) {
    const pal = ctx.pal, n = Math.max(6, o.lobes)
    core(ctx, m, -0.32, 1.02, 0.05, s)
    for (let i = 0; i < 7; i++) { const a = i * GOLDEN + s.seed * 4, q = 0.064 * Math.sqrt((i + 0.5) / 7); turned(m, [Math.cos(a) * q, -0.25 + i * 0.07, Math.sin(a) * q], [Math.cos(a), 0.8, Math.sin(a)], 0.09, PROFILES.drop, { sides: ctx.sides(5), paint: () => m.skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, 0.9 * s.lit * ctx.lit) }) }
    surface(m, ctx.k(24, 10), ctx.k(14, 7), (u, v) => { const a = u * TAU, b = v * Math.PI, vein = Math.abs(Math.cos(a * n / 2)) ** 30, k = (1 + 0.025 * vein) * (1 + 0.05 * Math.cos(b)); return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * k * 1.1, Math.sin(a) * Math.sin(b) * k] },
      { loop: true, glass: true, paint: (u, v) => { const vein = Math.abs(Math.cos(u * TAU * n / 2)) ** 30; m.skin(0.92 - vein * 0.4, 0.95, 0.3).ink(lerp(pal.discAt(clamp(0.25 + v * 0.3 + s.tone * 0.35)), pal.rim, vein * 0.5)).glow(pal.glow, (vein * 0.45 + 0.06) * s.lit * ctx.lit) } })
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; turned(m, [0, -1.05, 0], [Math.cos(a) * 0.7, -1, Math.sin(a) * 0.7], 0.04, [[1, 0], [0.4, 3], [0, 5]], { sides: 3, paint: v => m.skin(0.2, 0.2).ink(pal.stemAt(0.6 + v * 0.3)).glow() }) }
  },
  /** Long, glossy and half clear: you see the lit stone. */
  drupe(ctx, m, o, s) {
    const pal = ctx.pal
    turned(m, [0, -0.6, 0], [0, 1, 0], 0.3, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.skin(0.5, 0.7).ink(pal.nubAt(0.4 + v * 0.5)).glow(pal.glow2, (0.5 + 0.4 * v) * s.lit * ctx.lit) })
    core(ctx, m, 0.4, 1.27, 0.06, s)
    surface(m, ctx.k(20, 9), ctx.k(14, 7), (u, v) => { const a = u * TAU, b = v * Math.PI, k = 1 - 0.08 * Math.exp(-((Math.PI - b) ** 2) * 6) + 0.03 * Math.cos(a) * Math.sin(b); return [Math.cos(a) * Math.sin(b) * k * 0.8, -Math.cos(b) * 1.3 - 0.12 * Math.exp(-b * b * 3), Math.sin(a) * Math.sin(b) * k * 0.8] },
      { loop: true, glass: true, paint: (u, v, p) => { const n = fbm(p[0] * 3 + s.seed * 7, p[1] * 3, p[2] * 3, 2); m.skin(0.62, 1, 0.2).ink(lerp(pal.leafAt(0.5 + v * 0.3), pal.backAt(clamp(0.15 + n * 0.4 + v * 0.3)), clamp(s.tone * 1.5 - 0.2))).glow(pal.glow, 0.05 * ctx.lit) } })
  },
  /** Nothing on Earth quite: a pleated paper lantern round a lit berry, netted with veins. */
  lantern(ctx, m, o, s) {
    const pal = ctx.pal, n = o.lobes > 7 ? 5 : o.lobes, prof = v => mix(0.085, Math.sin(Math.PI * (0.05 + v * 0.92)) ** 0.85 * (0.75 + 0.35 * v) + 0.04, smooth(0, 0.1, v))
    turned(m, [0, -0.85, 0], [0, 1, 0], 0.42, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.skin(0.7, 0.9).ink(pal.nubAt(0.7)).glow(pal.glow2, 0.95 * s.lit * ctx.lit) })
    core(ctx, m, -0.1, 0.98, 0.035, s)
    surface(m, ctx.k(n * 6, 15), ctx.k(14, 7), (u, v) => { const a = u * TAU, r = prof(v) * (1 - 0.16 * Math.abs(Math.sin(a * n / 2)) ** 0.6); return [Math.cos(a) * r, 1 - v * 2.4, Math.sin(a) * r] },
      { loop: true, thin: true, paint: (u, v, p) => { const rib = Math.abs(Math.cos(u * TAU * n / 2)) ** 20, [f1, f2] = cells(p[0] * 4 + s.seed * 5, p[1] * 4, p[2] * 4), net = smooth(0.14, 0.03, f2 - f1); m.skin(0.95 - rib * 0.4, 0.35).ink(lerp(lerp(pal.leafAt(0.6), pal.backAt(0.45 + v * 0.45), clamp(s.tone * 1.3)), pal.rim, Math.max(net, rib) * 0.6)).glow(pal.glow2, (0.12 + net * 0.25 + rib * 0.2) * s.lit * ctx.lit) } })
  },
}

const plan = ctx => ctx.once('orchard', r => ({
  shape: r.weighted({ dome: 3, globe: 2, multi: 2, weeping: 1.5, cage: 1.5 }), fruit: r.weighted({ apple: 3, citrus: 2.5, berry: 2, drupe: 2, lantern: 1.5 }),
  braid: r.chance(0.65), strands: r.int(2, 4), twist: r.range(0.5, 1.8) * r.sign(), leaf: { wide: r.range(0.32, 0.6), cup: r.range(0, 0.3), curl: r.range(-0.3, 0.5), tip: r.range(0.55, 1), serr: r.chance(0.35) },
  per: r.int(5, 8), lobes: r.int(5, 12), pear: r.range(-0.5, 1.5), size: r.range(0.03, 0.052), long: r.range(0.85, 1.3), sprout: r.chance(0.6),
}))

/** Distance from p along d to the shell of an ellipsoid (centre C, radii R). */
const hit = (p, d, C, R) => { const q = [0, 1, 2].map(i => (p[i] - C[i]) / R[i]), e = [0, 1, 2].map(i => d[i] / R[i]), a = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, b = q[0] * e[0] + q[1] * e[1] + q[2] * e[2], c = q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - 1; return Math.max(0, (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a) }

export function orchardball(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = plan(ctx), G = new Grower(rng), r0 = H * g.girth, S = o.shape, up = [0, 1, 0]
  let h0, C, R
  if (S === 'dome') { h0 = H * rng.range(0.26, 0.36); const ry = (H - h0) * 0.6, rx = H * mix(0.42, 0.56, g.spread); R = [rx, ry, rx * 0.92]; C = [0, H - ry, 0] }
  else if (S === 'globe') { h0 = H * rng.range(0.42, 0.55); const r = (H - h0) * 0.55; R = [r, r, r]; C = [0, H - r, 0] }
  else if (S === 'multi') { h0 = H * rng.range(0.3, 0.42); const ry = (H - h0) * 0.55; R = [H * mix(0.5, 0.68, g.spread), ry, H * mix(0.45, 0.6, g.spread)]; C = [0, H - ry, 0] }
  else if (S === 'cage') { h0 = H * rng.range(0.2, 0.3); const r = (H - h0) * 0.5; R = [r, r, r]; C = [0, h0 + r, 0] }
  else { h0 = H * rng.range(0.58, 0.72); const rx = H * mix(0.4, 0.58, g.spread); R = [rx, H * 0.4, rx]; C = [0, h0, 0] }
  // Trunks: an S-curved axis, or two or three that lean apart.
  const nT = S === 'multi' ? rng.int(2, 3) : 1, trunks = [], strands = []
  for (let i = 0; i < nT; i++) {
    const a = rng.range(0, TAU) + i * TAU / nT, off = nT > 1 ? R[0] * 0.28 : H * 0.03 * g.lean, top = [Math.cos(a) * off, h0, Math.sin(a) * off], foot = nT > 1 ? [Math.cos(a) * r0 * 0.8, 0, Math.sin(a) * r0 * 0.8] : [0, 0, 0], w = rng.range(-1, 1) * H * 0.03
    const pts = curve([foot, [mix(foot[0], top[0], 0.3) + w, h0 * 0.35, mix(foot[2], top[2], 0.3) - w], [mix(foot[0], top[0], 0.7) - w, h0 * 0.7, mix(foot[2], top[2], 0.7) + w], top], ctx.k(16, 8)), rr = r0 * (nT > 1 ? 0.7 : 1)
    if (o.braid) for (let k = 0; k < o.strands; k++) strands.push(limbOf(G, pts.map((p, j) => { const t = j / (pts.length - 1), b = k / o.strands * TAU + o.twist * t * TAU * 0.5 + i, q = rr * (0.5 + 1.5 * Math.exp(-t * 7)) * (1 - 0.5 * t); return [p[0] + Math.cos(b) * q, p[1], p[2] + Math.sin(b) * q] }), rr * 0.62 * (1 + 0.4 / o.strands), rr * 0.4, 0, null))
    trunks.push(limbOf(G, pts, rr, rr * 0.75, 0, null))
  }
  const crownLimbs = [], twigs = [], spots = []
  const branch = (from, d, level, r) => { const top = from.p, L = hit(top, d, C, R) * (level ? rng.range(0.55, 0.8) : rng.range(0.45, 0.62)), steps = ctx.k(level ? 6 : 9, 4); if (L < r * 3) return; const l = G.limb(top, d, L, { r0: r, r1: r * 0.6, steps, wander: 0.35, rise: S === 'dome' || S === 'multi' ? 0.05 : 0.15, from, depth: level + 1, tip: false }); crownLimbs.push(l)
    if (level < 1) for (let k = 0, n = rng.int(2, 3); k < n; k++) { const u = rng.range(0.5, 0.95), nd = G.at(l, u), out = sub(nd.p, [C[0], nd.p[1], C[2]]), e = norm(add(add(rotate(nd.dir, norm(cross(nd.dir, up)), rng.range(-0.7, 0.7)), mul(norm(add(out, [1e-4, 0, 0])), 0.5)), [0, 0.25, 0])); branch({ ...nd, len: nd.len }, e, level + 1, r * 0.55) } }
  if (S === 'cage') {
    // Ribs follow the shell from the trunk top to a knot at the top: a wicker ball.
    const n = Math.round(g.arms) + 3, tw = o.twist * 0.6
    for (let i = 0; i < n; i++) { const a0 = i / n * TAU, M = ctx.k(18, 9), pts = Array.from({ length: M + 1 }, (_, j) => { const t = j / M, th = t * Math.PI, ph = a0 + tw * Math.sin(th) * 1.2, q = R[0] * Math.sin(th) * (1 + 0.06 * Math.sin(t * 9 + i)); return [C[0] + Math.cos(ph) * q, C[1] - Math.cos(th) * R[1], C[2] + Math.sin(ph) * q] }); crownLimbs.push(limbOf(G, pts, r0 * 0.38, r0 * 0.2, 1, trunks[0].nodes[trunks[0].nodes.length - 1])) }
  } else if (S === 'weeping') {
    for (let i = 0, n = Math.round(g.arms) + 1; i < n; i++) {
      const a = i / n * TAU + rng.range(-0.25, 0.25), out = [Math.cos(a), 0, Math.sin(a)], reach = R[0] * rng.range(0.75, 1.05), lift = H * rng.range(0.06, 0.16), drop = h0 * rng.range(0.45, 0.7), top = trunks[0].nodes[trunks[0].nodes.length - 1]
      const M = ctx.k(14, 7), pts = Array.from({ length: M + 1 }, (_, j) => { const t = j / M; return [top.p[0] + out[0] * reach * Math.sin(t * Math.PI * 0.55), top.p[1] + lift * Math.sin(t * Math.PI * 0.8) - drop * t ** 2.2, top.p[2] + out[2] * reach * Math.sin(t * Math.PI * 0.55)] }), l = limbOf(G, pts, r0 * 0.34, r0 * 0.1, 1, top); crownLimbs.push(l)
      // Strings hang from the arch, and the fruit hangs on the strings.
      for (let k = 0, s = rng.int(2, 4); k < s; k++) { const nd = l.nodes[Math.round(rng.range(0.3, 0.92) * (l.nodes.length - 1))], len = Math.max(H * 0.08, (nd.p[1] - H * 0.06) * rng.range(0.35, 0.8)), q = add(nd.p, mul(out, H * 0.02)), ps = curve([nd.p, add(q, [0, -len * 0.4, 0]), add(q, [rng.range(-1, 1) * H * 0.02, -len, rng.range(-1, 1) * H * 0.02])], ctx.k(8, 4)); twigs.push(limbOf(G, ps, r0 * 0.12, r0 * 0.07, 2, nd, true)) }
    }
  } else trunks.forEach(t => { const top = t.nodes[t.nodes.length - 1], n = Math.max(2, Math.round(g.arms / nT)); for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), tilt = S === 'globe' ? rng.range(0.35, 0.85) : rng.range(0.65, 1.15); branch({ ...top, len: top.len }, [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], 0, r0 * 0.55) } })
  // Twigs reach from the nearest branch to points on the round shell: that is what makes the ball.
  if (S !== 'weeping') {
    const pool = []; for (const l of crownLimbs) l.nodes.forEach((nd, j) => { if (j > l.nodes.length * 0.3) pool.push(nd) })
    const n = Math.round(mix(36, 70, g.coverDensity) * (S === 'cage' ? 0.55 : 1)), low = { dome: -0.4, globe: -0.7, multi: -0.3, cage: -0.85 }[S]
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) / n * (1 - low), q = Math.sqrt(1 - y * y), a = i * GOLDEN, nrm0 = [Math.cos(a) * q, y, Math.sin(a) * q], deep = S === 'cage' ? rng.range(1.0, 1.06) : rng.range(0.86, 1.02), s = [C[0] + nrm0[0] * R[0] * deep, C[1] + nrm0[1] * R[1] * deep, C[2] + nrm0[2] * R[2] * deep]
      let best = pool[0], bd = 1e9, score = 1e9; for (const nd of pool) { const e = dist(nd.p, s), sc = e + (nd.uses ?? 0) * H * 0.05; if (sc < score) { score = sc; bd = e; best = nd } }
      if (bd < H * 0.015) continue
      best.uses = (best.uses ?? 0) + 1
      const pts = curve([best.p, add(lerp(best.p, s, 0.5), [0, bd * 0.12, 0]), s], ctx.k(6, 3)); twigs.push(limbOf(G, pts, Math.max(H * 0.004, best.r * 0.5), H * 0.003, 3, best, true)); spots.push(norm([nrm0[0] / R[0], nrm0[1] / R[1], nrm0[2] / R[2]]))
    }
  }
  const sk = G.done()
  // Wood. A braided trunk is one melted body with the first branches grown into it.
  const bark = (t, T, a) => { const c = pal.stemAt(T * 0.9); return c.map(x => x * (0.8 + 0.2 * Math.sin(a * 7 + T * 40))) }, groove = (t, T, a) => [pal.glow, smooth(-0.7, -1, Math.sin(a * 7 + T * 40)) * 0.22 * ctx.lit]
  const melt = l => o.braid && l.depth === 1 && (S === 'dome' || S === 'globe' || S === 'multi')
  if (o.braid) {
    const body = { limbs: [...strands, ...crownLimbs.filter(melt)] }, seed = rng.range(0, 50), field = limbField(body, { blend: 0.75, shape: (d, x, y, z) => d + r0 * 0.12 * fbm(x / r0 * 1.5 + seed, y / r0 * 0.5, z / r0 * 1.5, 2) })
    implicit(m.at(), { min: field.min, max: field.max, cell: r0 / (ctx.detail > 0.6 ? 5 : 3.2), near: field.near, write(x, y, z) { const w = field.where(x, y, z), p = [x, y, z], ridge = 0.85 + 0.15 * Math.sin(Math.atan2(z - w.axis[2], x - w.axis[0]) * 6 + y / r0 * 3); m.skin(0.25, 0.4).root(w.axis, up, false).bind(w.flex, w.phase).flex(0).glow(pal.glow, smooth(0.8, 0.72, ridge) * 0.35 * ctx.lit).ink(ctx.mark(pal.stemAt(w.t * 0.9).map(c => c * ridge), p, w.t), ctx.ground(p)) } })
  } else for (const l of trunks) { m.skin(0.25, 0.4); limbTube(ctx, m, l, { sides: 14, dense: 2, swell: t => 1 + 0.5 * Math.exp(-t * 9), section: (a, t) => 1 + 0.07 * Math.sin(a * 7 + t * 9), color: bark, glow: groove }) }
  m.skin(0.25, 0.45)
  for (const l of crownLimbs) if (!melt(l)) limbTube(ctx, m, l, { sides: l.depth > 1 ? 7 : 10, dense: 2, color: bark, glow: groove })
  for (const l of twigs) limbTube(ctx, m, l, { sides: 5, dense: 1.5 })
  // Leaves in rosettes at the twig ends, facing out of the ball.
  const leafLen = H * 0.072 * o.long, per = Math.max(3, ctx.count(o.per))
  twigs.forEach((l, i) => {
    const e = l.nodes[l.nodes.length - 1], n = spots[i] ?? norm(add(l.dir, [0, 0.4, 0])), x = norm(cross(n, Math.abs(n[1]) > 0.9 ? [1, 0, 0] : up)), z = cross(n, x)
    const at = S === 'weeping' ? l.nodes.filter((_, j) => j % 2 === 1) : [e]
    for (const nd of at) { m.bind(nd.flex, nd.phase); const pin = [nd.p, n]; for (let j = 0, k = per - rng.int(0, 2); j < k; j++) { const a = (j + rng.range(-0.3, 0.3)) / k * TAU + i, d = norm(add(add(mul(S === 'weeping' ? [0, -0.3, 0] : n, rng.range(0.3, 1.1)), add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))), [0, -rng.range(0, 0.5), 0])), f = frame(nd.p, d, cross(d, S === 'weeping' ? [Math.cos(a), 0.5, Math.sin(a)] : n)); leaflet(ctx, m, f, leafLen * rng.range(0.6, 1.2) * (S === 'weeping' ? 0.7 : 1), o.leaf, nd.phase + j * 0.07, rng.range(-0.1, 0.12), pin) } }
  })
  // Fruit hangs under the leaves, more on the lower and outer side; the riper the further out.
  const nf = Math.round(g.fruit), order = twigs.map((l, i) => ({ l, i, s: (S === 'weeping' ? rng.next() : S === 'cage' ? spots[i][1] + rng.range(0, 0.6) : 1 - (spots[i]?.[1] ?? 0) * 0.8 + rng.range(0, 0.9)) })).sort((a, b) => b.s - a.s)
  const wood = sk.limbs.flatMap(l => l.nodes.slice(1).map((n, j) => [l.nodes[j], n, l, j])), segD = (p, a, b) => { const ab = sub(b, a), t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / ((ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2) || 1)); return dist(p, mad(a, ab, t)) }
  const R0 = H * o.size * g.tipSize, pend = { apple: 0.35, citrus: 0.3, berry: 1.1, drupe: 0.6, lantern: 0.9 }[o.fruit], wide = { apple: 1, citrus: 1, berry: 1.15, drupe: 1.35, lantern: 1.25 }[o.fruit], hung = []
  order.forEach(({ l }, i) => {
    if (hung.length >= nf) return
    const at = S === 'weeping' ? l.nodes.length - 1 : Math.round((l.nodes.length - 1) * 0.6), nd = l.nodes[at], r = R0 * rng.range(0.6, 1.2), sl0 = r * pend * (S === 'cage' ? rng.range(2, 6) : rng.range(0.7, 1.4)), ph = nd.phase + i * 0.09, tone = Math.sqrt(rng.next()), jx = rng.range(-1, 1) * r * 0.3, jz = rng.range(-1, 1) * r * 0.3
    // A fruit hangs clear of other fruit and of the wood, its own twig's tip and leaves too, or it would pass through them as it
    // swings: on a shorter stalk where it is crowded (in a cage, a longer one to hang clear of the ribs), or not at all.
    const clear = c => !hung.some(h => dist(h.c, c) < (h.r + r) * wide * 1.1) && !wood.some(([a, b, w, j]) => (w !== l || j > at) && segD(c, a.p, b.p) < r * wide + Math.max(a.r, b.r) * 1.2) && !(at < l.nodes.length - 1 && dist(l.nodes[l.nodes.length - 1].p, c) < r * wide + leafLen * 0.3)
    const sl = (S === 'cage' ? [1, 1.4, 1.8, 2.3, 0.6, 0.35] : [1, 0.6, 0.35, 0.2]).map(k => Math.max(r * 0.2, sl0 * k)).find(q => clear(add(nd.p, [jx, -(q + r), jz])))
    if (sl === undefined) return
    const c = add(nd.p, [jx, -(sl + r), jz]), dirUp = norm(sub(nd.p, c)), f = frame(c, dirUp), top = mad(c, dirUp, r * 0.85)
    hung.push({ c, r })
    m.bind(nd.flex, nd.phase); hang(m, nd.p, [0, -1, 0], p => [(sl + r * 2) * 0.35, clamp(dist(p, nd.p) / (sl + r * 2)), ph], () => {
      tube(m, [nd.p, lerp(nd.p, top, 0.5), top], { sides: ctx.sides(5), keepRoot: true, cap: 'none', radius: t => r * mix(0.07, 0.05, t) * (1 + 0.6 * smooth(0.8, 1, t)), paint: t => m.skin(0.3, 0.4).ink(pal.stemAt(0.7 + t * 0.2)).glow() })
      if (o.fruit === 'apple' && i % 2 === 0) { const d = norm(add(sub(top, nd.p), [r, r * 0.5, 0])); leaflet(ctx, m, frame(lerp(nd.p, top, 0.6), d, cross(d, up)), leafLen * 0.6, o.leaf, ph, 0, [nd.p, [0, -1, 0]]); m.root(nd.p, [0, -1, 0]); m.held = true }
      m.at(f, r); m.anchor(nd.p, [0, -1, 0]); FRUITS[o.fruit](ctx, m, o, { seed: i * 0.37 + 0.1, tone, lit: rng.chance(0.4) ? 1 : 0.45 }); m.at().root(nd.p, [0, -1, 0]); m.held = true
    })
  })
  // Windfall: a few lie at the foot, apart, and the oldest have already sprouted. A fruit, its sprout and the sprout's leaves are
  // one piece: the sprout starts in the fruit's middle and swings from where it leaves the skin.
  const fallen = rng.int(2, 7), spread = Math.min(R[0], R[2]) * 0.9, lying = []
  for (let i = 0; i < fallen; i++) {
    const a = rng.range(0, TAU), q = mix(r0 * 3, spread, Math.sqrt(rng.next())), r = R0 * rng.range(0.7, 1.1), y = { drupe: r * 0.75, lantern: r * 0.7 }[o.fruit] ?? r * 0.88, c = [Math.cos(a) * q, y, Math.sin(a) * q], d = norm([rng.range(-1, 1), o.fruit === 'lantern' || o.fruit === 'drupe' ? 0.15 : rng.range(-0.2, 1), rng.range(-1, 1)]), F = frame(c, d), tone = rng.range(0.6, 1)
    if (lying.some(w => dist(w.c, c) < (w.r + r) * wide * 1.05)) continue
    lying.push({ c, r })
    m.at(F, r).bind(0, 0).flex(0); FRUITS[o.fruit](ctx, m, o, { seed: 5 + i, tone, lit: 0.6 }); m.at()
    if (o.sprout && i % 2 === 0) { const b = add(c, [0, r * 0.7, 0]), tip = add(b, [r * 0.2, r * 1.5, 0]); hang(m, c, F.y, p => [r * 0.3, clamp((p[1] - b[1]) / (r * 1.5)), i * 0.2], () => { tube(m, [c, b, add(b, [0, r * 0.8, 0]), tip], { sides: 4, keepRoot: true, radius: t => r * 0.05 * (1 - t * 0.5), paint: t => m.skin(0.5, 0.5).ink(pal.leafAt(0.3 + t * 0.4)).glow(pal.glow, t * 0.3 * ctx.lit) }); for (const s of [-1, 1]) { const dd = norm([s, 0.6, 0.2]); leaflet(ctx, m, frame(tip, dd, cross(dd, up)), r * 1.1, o.leaf, i * 0.2, 0, [c, F.y]) } }) }
  }
}
