// Shared kit for the tide families: paths that settle in a current, ribbons with frills, and a head placer.
import { add, clamp, cross, dist, dot, frame, len, mad, mix, mul, norm, perp, rotate, steer, sub } from '../core/math.js'
import { frames, surface } from '../core/shapes.js'
import { ORGANS } from './organs.js'

export const UP = [0, 1, 0]
/** The current's push, as grow() sets it, for forms that run without a context. */
export const DRIFT = [Math.cos(0.4), 0.12, Math.sin(0.4)]
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
export const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const bump = (t, at, w) => Math.exp(-(((t - at) / w) ** 2))
/** A direction leaning a in azimuth by tilt radians from straight up. */
export const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/**
 * A path that leaves p along d and gives in to `goal` as it grows, the way a soft arm settles in a current.
 * pull: how quickly it gives in, more towards the end. wob: a slow waver, q its phase, freq its count.
 * curl: radians of extra turn over the last part, about curlAxis. floor: { up, h } keeps points where dot(p, up) >= h. Returns steps + 1 points.
 */
export function streamPath(p, d, L, { steps = 16, goal, pull = 2, ease = 0.4, wob = 0, freq = 5, q = 0, curl = 0, curlAxis, from = 0.55, floor } = {}) {
  const pts = [p], w = norm([Math.cos(q), 0.5 * Math.sin(q * 1.7), Math.sin(q)])
  d = norm(d)
  for (let j = 1; j <= steps; j++) {
    const t = j / steps
    if (goal) d = steer(d, goal, clamp(pull / steps * (ease + t)))
    if (wob) { const s = norm(cross(d, w)); if (len(s) > 0.1) d = norm(mad(d, s, Math.sin(t * freq + q) * wob * (0.35 + t) * 6 / steps)) }
    if (curl && t > from) d = rotate(d, curlAxis, curl / steps / (1 - from) * 1.6 * ((t - from) / (1 - from)) ** 0.6)
    p = mad(p, d, L / steps)
    // On the floor an arm lies down and slides along it instead of passing through.
    if (floor) { const h = dot(p, floor.up) - floor.h; if (h < 0) { p = mad(p, floor.up, -h); const k = dot(d, floor.up); if (k < 0) d = norm(mad(d, floor.up, -k * 1.2)) } }
    pts.push(p)
  }
  return pts
}

/**
 * A strip along a path: blades, veils, oral arms, ribbons. Drawn from both sides.
 * width(t) half width. side: a hint for the flat axis at the root. twist(t) radians of roll.
 * shape(s, t, w) -> [across, lift] for s in -1..1 (folds, ruffles, frills; default flat). paint(t, s, p, n).
 */
export function ribbon(m, path, { width, side, twist, nu = 4, shape, paint } = {}) {
  const fs = frames(path), n = fs.length - 1
  let a0 = 0
  if (side) { const s = norm(add(mul(side, 1), mul(fs[0].y, -dot(side, fs[0].y)))); a0 = Math.atan2(dot(s, fs[0].z), dot(s, fs[0].x)) }
  const rows = fs.map(f => { const a = a0 + (twist ? twist(f.t) : 0), c = Math.cos(a), s = Math.sin(a); return { f, x: add(mul(f.x, c), mul(f.z, s)), z: add(mul(f.z, c), mul(f.x, -s)), w: width(f.t) } })
  return surface(m, nu, n, (u, v) => {
    const r = rows[Math.round(v * n)], s = u * 2 - 1, [dx, dz] = shape ? shape(s, r.f.t, r.w) : [s * r.w, 0]
    return add(r.f.o, add(mul(r.x, dx), mul(r.z, dz)))
  }, { thin: true, paint: paint && ((u, v, p, nn) => paint(rows[Math.round(v * n)].f.t, u * 2 - 1, p, nn)) })
}

/** Place heads on a skeleton's tips. A tip may carry its own radius R; otherwise the stock rule for a family's headSize. */
export function heads(ctx, m, sk, { tip = ctx.genome.tip, gap = ctx.family.headGap ?? 0.95 } = {}) {
  const tips = [...sk.tips].sort((a, b) => (b.R ?? b.r) - (a.R ?? a.r) || b.p[1] - a.p[1]), n = Math.max(1, Math.round(tips.length * (ctx.g.tipCount ?? 1)))
  const R0 = ctx.height * ctx.family.headSize * (ctx.g.tipSize ?? 1) / Math.max(1, Math.sqrt(n) * 0.42), r = ctx.fork('heads').rng, kept = []
  for (const t of tips.slice(0, n)) { const R = t.R ?? R0 * r.range(0.75, 1.15); if (!kept.some(q => dist(q.t.p, t.p) < Math.min(R, q.R) * gap)) kept.push({ t, R }) }
  const organ = ORGANS[tip] ?? ORGANS.crown
  kept.forEach(({ t, R }, i) => { m.bind(t.flex, t.phase).flex(0).glow(); organ(ctx.fork('head' + i), m, frame(t.p, t.dir), R, t) })
  m.at()
  return kept.length
}

/** Add a limb that follows a given path to a Grower. radius(u) by fraction of length. */
export function pathLimb(G, pts, radius, { depth = 0, from, tip = true } = {}) {
  const ph = from?.phase ?? G.rng.next(), base = from?.len ?? 0, nodes = []; let L = 0
  for (let i = 0; i < pts.length; i++) { if (i) L += dist(pts[i], pts[i - 1]); nodes.push({ p: pts[i], r: 0, len: base + L, phase: ph, u: 0 }) }
  for (const n of nodes) { n.u = L ? (n.len - base) / L : 0; n.r = radius(n.u) }
  const limb = { nodes, depth, dir: norm(sub(pts[pts.length - 1], pts[pts.length - 2])) }, e = nodes[nodes.length - 1]
  G.limbs.push(limb); if (tip) G.tips.push({ limb, node: e, p: e.p, dir: limb.dir, r: e.r, depth })
  return limb
}

/** The floor in a part's local space (m.at(f, R)): points p with dot(p, up) >= h are above it. A little clearance keeps tips off it. */
export const floorOf = (f, R, clear = 0.01) => ({ up: [f.x[1], f.y[1], f.z[1]], h: (clear * R - f.o[1]) / R })
export const WORLD_FLOOR = { up: UP, h: 0.002 }
/** Heads grown on another family's plant are often many and small: thin them by their size against the plant. */
export const headScale = (ctx, R, own) => own ? 1 : clamp(R / ctx.height / 0.12, 0.25, 1)

/** Shade a colour by how buried it is: dark at the root of a part, open at its end. */
export const ao = (t, lo = 0.5) => lo + (1 - lo) * clamp(t)
export { perp }
