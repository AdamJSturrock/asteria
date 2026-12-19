// Folds: fronds of crisp pleats that open and close like folding paper.
import { add, clamp, cross, curve, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { stockRoots } from './geometric-crystal.js'

const UP = [0, 1, 0], frac = x => x - Math.floor(x)
/** k pleats as a list of crease positions 0..1, each doubled so the facets either side shade flat: [[s, ridge 1 | valley -1 | edge 0]]. */
const creases = (k, per = 1) => { const out = []; for (let i = 0; i <= k * 2; i++) { const s = i / (k * 2), z = i === 0 || i === k * 2 ? 0 : i % 2 ? 1 : -1; for (let j = 0; j < per; j++) out.push([s, z]) ; if (i > 0 && i < k * 2) out.push([s, z]) } return out }

/** A fan: pleats radiate from a hinge at f.o across angle `span`; y_f is its middle, z_f the fold's lift. paint(s, r, z). */
function fan(ctx, m, f, R, span, k, depth, droop, paint) {
  const cols = creases(k), rows = ctx.k(10, 5), n = cols.length - 1
  surface(m, n, rows, (u, v) => {
    const [s, z] = cols[Math.round(u * n)], th = (s - 0.5) * span, scal = 1 - 0.08 * Math.abs(Math.sin(s * k * Math.PI)), r = R * mix(0.06, 1, v) * scal, h = depth * r * (z === 0 ? 0 : z * 0.5 + 0.5) - depth * r * 0.5
    return add(f.o, add(add(mul(f.y, Math.cos(th) * r), mul(f.x, Math.sin(th) * r)), mul(f.z, h - droop * r * r / R)))
  }, { thin: true, paint: (u, v) => { const [s, z] = cols[Math.round(u * n)]; paint(s, v, z) } })
}

/** An accordion frond along a rachis: pleats run across it, it narrows to a tip that may still be rolled up. */
function ribbon(ctx, m, path, W, k, depth, paint) {
  const fs = frames(path), rows = creases(k), n = rows.length - 1, cols = ctx.k(8, 4)
  surface(m, cols, n, (u, v) => {
    const [s, z] = rows[Math.round(v * n)], f = fs[Math.round(s * (fs.length - 1))], x = u * 2 - 1, w = W * Math.sin(Math.PI * Math.min(1, 0.08 + s * 0.95)) ** 0.6 * (1 - 0.15 * Math.abs(x) ** 3), h = depth * w * (z === 0 ? 0 : z) * (1 - x * x * 0.3)
    return add(f.o, add(mul(f.x, x * w), mul(f.z, h + Math.abs(x) * w * 0.15)))
  }, { thin: true, paint: (u, v) => { const [s, z] = rows[Math.round(v * n)]; paint(s, Math.abs(u * 2 - 1), z) } })
}

/** Foldferns: rosettes of pleated fronds, fans and stars that fold shut and open again like paper. */
export function foldfern(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['fan', 'ribbon', 'star', 'fan', 'ribbon']))
  const o = ctx.once('fold', r => ({ pleats: r.int(7, 15), depth: r.range(0.12, 0.3), span: r.range(1.6, 3.2), fiddle: r.range(0.15, 0.45), edge: r.chance(0.5) }))
  const n = kind === 'star' ? Math.max(2, Math.round(g.arms * 0.5)) : Math.round(g.arms), ph0 = rng.next()
  stockRoots(ctx, m, H * 0.05)
  const ink = (s, r, z, t) => { const valley = z < 0 ? 1 : 0, ridge = z > 0 ? 1 : 0; m.skin(0.85, 0.5, 0.1).ink(pal.leafAt(clamp(0.2 + r * 0.55 + t * 0.15)).map((c, i) => mix(c, pal.rim[i], ridge * 0.35)), 0.6 + 0.4 * r).glow(valley ? pal.glow : pal.glow2, (valley * 0.4 * (0.4 + r * 0.6) + (o.edge ? smooth(0.93, 1, r) * 0.5 : 0)) * ctx.lit) }
  m.angular = { square: 1, facets: 0 }
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + rng.range(-0.25, 0.25), q = Math.sqrt((i + 0.5) / n), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], ph = frac(i / n + ph0)
    if (kind === 'star') { // pleated stars lying on the ground and standing a little off it, one above the other
      const R = H * mix(0.55, 0.18, i / Math.max(1, n - 1)), y = H * (0.04 + i / Math.max(1, n - 1) * 0.85), c = [out[0] * H * 0.04 * q, y, out[2] * H * 0.04 * q]
      if (i) { m.at(); tube(m, [[0, 0, 0], c], { keepRoot: true, sides: 6, cap: 'none', radius: () => H * 0.008, paint: t => m.root([0, 0, 0], UP, false).bind(t * 0.5, ph).flex(0).ink(pal.stemAt(0.2 + t * 0.6)).glow() }) }
      const h = rotate([1, 0, 0], UP, a), f = { o: c, x: cross(UP, h), y: h, z: UP }
      m.at().anchor(c, UP).bind(y / H * 0.6, ph); fan(ctx, m, f, R, TAU * 0.999, o.pleats + 6, o.depth * 0.7, -0.15, (s, r, z) => { m.flex(R * 0.12, r, ph + s); ink(s, r, z, i / n) })
      continue
    }
    // A square petiole rising and leaning out.
    const L = H * mix(0.95, 0.55, q) * rng.range(0.85, 1.05), lean = mix(0.15, 0.6, q) * g.spread, tip = add(mul(out, L * lean), [0, L * 0.82, 0]), pts = curve([mul(out, H * 0.01), add(mul(out, L * lean * 0.3), [0, L * 0.45, 0]), tip], ctx.k(16, 8)), w = H * 0.009
    m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(8), radius: t => w * (1.3 - t * 0.5), paint: (t, an, p) => m.root(pts[Math.round(t * (pts.length - 1))], UP, false).bind(t * 0.7, ph).flex(0).skin(0.3, 0.5).ink(ctx.mark(pal.stemAt(0.15 + t * 0.7), p, t), ctx.ground(p)).glow(pal.glow, Math.abs(Math.sin(an * 2)) ** 12 * 0.3 * t * ctx.lit) })
    const dir = norm(sub(pts[pts.length - 1], pts[pts.length - 3]))
    if (kind === 'fan') { // the fan opens from the petiole's end, its face to the sky
      const y = norm(add(dir, [0, 0.35, 0])), z = norm(cross(side, y)), f = { o: tip, x: side, y, z: cross(side, y) }, R = H * mix(0.42, 0.26, q) * rng.range(0.85, 1.1), span = o.span * rng.range(0.85, 1.05)
      m.at().anchor(tip, y).bind(0.7, ph); fan(ctx, m, f, R, span, o.pleats, o.depth, 0.25, (s, r, zz) => { m.flex(R * 0.15, r, ph + s * 0.3); ink(s, r, zz, q) })
      m.at().anchor(tip, y).bind(0.7, ph).flex(0); turned(m, mad(tip, y, -R * 0.02), y, R * 0.05, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, 0.8 * ctx.lit) })
    } else { // an accordion frond along an arching rachis, the tip still rolled in a crozier if it is young
      const Lf = H * mix(0.75, 0.45, q) * rng.range(0.85, 1.1), young = rng.chance(o.fiddle), N = ctx.k(30, 12), rach = []
      let p = tip, d = norm(add(dir, [0, 0.2, 0])); const bend = norm(cross(d, side)), curl = young ? 9 : 1.6
      for (let j = 0; j <= N; j++) { const t = j / N; rach.push(p); p = mad(p, d, Lf / N * (young ? 1 - t * 0.6 : 1)); d = norm(rotate(d, side, -(curl * smooth(young ? 0.45 : 0.2, 1, t)) / N)) }
      m.at().anchor(tip, dir).bind(0.7, ph); ribbon(ctx, m, rach, Lf * (young ? 0.1 : 0.16), Math.round(o.pleats * 1.4), o.depth * 1.6, (s, r, z) => { m.flex(Lf * 0.12, s, ph + s * 0.2); ink(s, 1 - r * 0.6, z, q) })
    }
  }
  m.angular = null
  m.at()
}
