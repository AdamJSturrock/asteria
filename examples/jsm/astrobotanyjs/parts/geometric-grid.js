// Grids: trees that turn only at right angles, square panels, honeycombs, spiral stairs, sponges and folds.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { box, chain, lathe, poly, square } from './geometric.js'
import { stockRoots } from './geometric-crystal.js'
import { ROLE } from '../motion.js'

const UP = [0, 1, 0], frac = x => x - Math.floor(x)

/** A polyline with each corner rounded into a short arc of radius up to r, so a square bar can bend round it. */
export function elbows(pts, r, n = 5) {
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const A = pts[i - 1], B = pts[i], C = pts[i + 1], k = Math.min(r, dist(A, B) * 0.45, dist(B, C) * 0.45), a = mad(B, norm(sub(A, B)), k), c = mad(B, norm(sub(C, B)), k)
    for (let j = 0; j <= n; j++) { const t = j / n; out.push(add(add(mul(a, (1 - t) ** 2), mul(B, 2 * t * (1 - t))), mul(c, t * t))) }
  }
  out.push(pts[pts.length - 1])
  // Even out the long runs so the bar's rings are not too far apart.
  const even = [out[0]]; for (let i = 1; i < out.length; i++) { const d = dist(out[i - 1], out[i]), m = Math.max(1, Math.round(d / (r * 1.5))); for (let j = 1; j <= m; j++) even.push(lerp(out[i - 1], out[i], j / m)) }
  return even
}

/** A square panel leaf, slightly cupped, its veins a lit grid, on frame f (y is its face). */
function panel(ctx, m, f, s, ph, root, cells) {
  const { pal } = ctx, cup = 0.08
  m.at(f, s).anchor(root, f.y)
  surface(m, ctx.k(8, 4), ctx.k(8, 4), (u, v) => { const x = u * 2 - 1, z = v * 2 - 1; return [x, cup * (x * x + z * z), z] }, { thin: true, paint: (u, v) => { const x = u * 2 - 1, z = v * 2 - 1, grid = Math.max(Math.abs(Math.cos(x * cells * Math.PI / 2)), Math.abs(Math.cos(z * cells * Math.PI / 2))) ** 24, edge = smooth(0.86, 1, Math.max(Math.abs(x), Math.abs(z))); m.flex(s * 0.25, (Math.max(Math.abs(x), Math.abs(z)) + 1) / 2, ph).skin(0.75, 0.55, 0.1).ink(pal.leafAt(clamp(0.3 + (z + 1) * 0.2 + edge * 0.25)).map(c => c * (1 - grid * 0.25)), 0.85).glow(pal.glow, (grid * 0.35 + edge * 0.45) * ctx.lit) } })
  m.at()
}

/** Gridwoods: limbs that turn only at right angles, square panel leaves held to the light, pulses running the grid. */
export function gridwood(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['tiers', 'candelabra', 'table', 'tiers', 'candelabra']))
  const o = ctx.once('grid', r => ({ yaw: r.range(0, TAU), cells: r.int(2, 4), sun: norm([r.range(-0.4, 0.4), 1, r.range(-0.4, 0.4)]), lantern: r.range(0.1, 0.35), square: r.range(0.75, 1) }))
  const axes = [0, 1, 2, 3].map(i => [Math.cos(o.yaw + i * Math.PI / 2), 0, Math.sin(o.yaw + i * Math.PI / 2)]), limbs = [], tips = [], r0 = H * g.girth
  // A limb is a polyline of straight runs; children leave it at right angles and turn up again.
  const grow = (p, d, L, r, level, t0, from) => {
    const pts = [p]; let q = p, dir = d, left = L, runs = 0
    while (left > L * 0.12 && runs < 4) {
      const run = runs === 0 ? left * (d[1] > 0.5 ? 1 : rng.range(0.35, 0.6)) : left * rng.range(0.45, 0.8)
      q = mad(q, dir, run); pts.push(q); left -= run; runs++
      dir = dir[1] > 0.5 ? rng.pick(axes) : UP // horizontal runs turn up, rising ones turn out
      if (d[1] > 0.5 && level === 0) break
    }
    const limb = { pts: elbows(pts, r * 2.2), r, level, t0, t1: t0 + L / (H * 1.6), from }; limbs.push(limb)
    const total = limb.pts.reduce((s, x, i) => i ? s + dist(x, limb.pts[i - 1]) : 0, 0)
    if (level >= g.tiers) { tips.push({ p: limb.pts[limb.pts.length - 1], d: norm(sub(limb.pts[limb.pts.length - 1], limb.pts[limb.pts.length - 2])), t: limb.t1, level }); return }
    // Children along the limb, each out along an axis it does not already follow.
    const kids = level === 0 ? Math.round(g.arms) : rng.int(2, 3)
    for (let i = 0; i < kids; i++) {
      const s = level === 0 ? mix(kind === 'table' ? 0.75 : 0.3, 0.92, (i + 0.5) / kids) : mix(0.55, 1, rng.next()), at = atLen(limb.pts, s * total), here = norm(sub(at.next, at.p))
      const choices = axes.filter(a => Math.abs(dot(a, here)) < 0.5), out = level === 0 ? axes[(i + rng.int(0, 3)) % 4] : rng.pick(choices.length ? choices : axes)
      const LL = (level === 0 ? H * mix(0.35, 0.6, g.spread) * (kind === 'table' ? 1.3 : 1.15 - s * 0.5) : L * rng.range(0.45, 0.7))
      grow(at.p, kind === 'table' && level === 0 ? out : out, LL, r * (level === 0 ? 0.62 : 0.68), level + 1, mix(limb.t0, limb.t1, s), at.p)
    }
  }
  grow([0, 0, 0], UP, H * (kind === 'table' ? 0.62 : kind === 'candelabra' ? 0.5 : 0.82), r0, 0, 0, null)
  stockRoots(ctx, m, r0)
  m.angular = { square: o.square, facets: 0 }
  for (const l of limbs) {
    const pts = l.pts, n = pts.length - 1, ph = frac(l.t0 * 3.7)
    m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(12), cap: l.level >= g.tiers ? 'round' : 'none', radius: t => l.r * mix(1.15, 0.7, t) * (l.level ? 1 : 1 + 0.9 * Math.exp(-t * 14)), paint: (t, a, p) => { const T = mix(l.t0, l.t1, t), edge = Math.abs(Math.sin(a * 2)) ** 14; m.root(pts[Math.round(t * n)], UP, false).bind(clamp(T), ph).flex(0).skin(0.25, 0.55).ink(ctx.mark(pal.stemAt(clamp(0.1 + T * 0.8)).map(c => c * (0.8 + 0.3 * edge)), p, T), ctx.ground(p)).glow(pal.glow, edge * (0.25 + 0.45 * T) * ctx.lit) } })
  }
  m.angular = null
  // Leaves: square panels in loose tiles, faces turned to the light, lined up with the grid.
  for (const tip of tips) {
    const ph = frac(tip.t * 5.3 + tip.p[0]), s = H * g.leafSize
    m.bind(clamp(tip.t), ph)
    if (rng.chance(o.lantern)) { // a lit cube on a thread instead
      const L = H * rng.range(0.05, 0.1), e = mad(tip.p, UP, -L); m.at().anchor(tip.p, UP); m.held = true; tube(m, [tip.p, e], { sides: 4, cap: 'none', radius: () => r0 * 0.08, paint: t => m.flex(L * 0.5, t, ph).ink(pal.threadAt(t)).glow() }); m.held = false
      m.at(frame(mad(e, UP, -s * 0.5), UP, axes[0]), s * 0.45).anchor(tip.p, UP).flex(L * 0.5 / (s * 0.45), 1, ph).skin(0.7, 0.9, 0.3).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit); box(m, [1, 1, 1], 0.12, null); m.at(); continue
    }
    for (let i = 0, n = rng.int(5, 10); i < n; i++) {
      const a = rng.pick(axes), b = rng.pick([-1, 0, 1]), c = add(add(tip.p, mul(a, s * (1.2 + rng.next() * 1.2))), [0, s * (0.6 + rng.next() * 1.4) * (b + 1.2), 0]), nrm = norm(add(o.sun, mul(rng.dir(), 0.35))), f = frame(c, nrm, axes[0])
      const from = m.n
      m.at().anchor(tip.p, f.y); m.held = true; tube(m, [tip.p, mad(c, nrm, -s * 0.05)], { sides: 4, cap: 'none', radius: t => r0 * 0.12 * (1 - t * 0.5), paint: t => m.flex(s * 0.25, t * 0.5, ph).skin(0.4, 0.5).ink(pal.stemAt(0.85)).glow(pal.glow, t * 0.3 * ctx.lit) }); m.held = false
      panel(ctx, m, f, s * rng.range(0.75, 1.1), ph + i * 0.07, tip.p, o.cells)
      m.markRole(from, ROLE.LEAF)
    }
  }
  m.at()
}
/** The point at arc length s along a polyline, and the one after it. */
const atLen = (pts, s) => { let acc = 0; for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); if (acc + d >= s) return { p: lerp(pts[i - 1], pts[i], (s - acc) / (d || 1)), next: pts[i] }; acc += d } return { p: pts[pts.length - 1], next: mad(pts[pts.length - 1], norm(sub(pts[pts.length - 1], pts[pts.length - 2])), 1) } }

/** Stairtrees: square plates wind up a column like a spiral stair, each plate a leaf, a ripple climbing them. */
export function stairtree(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['stair', 'double', 'whorls', 'stair', 'twist']))
  const o = ctx.once('stair', r => ({ shape: r.pick(['cone', 'spindle', 'column', 'cone']), slab: r.chance(0.3), facets: r.chance(0.5) ? r.pick([4, 6, 8]) : 0, tilt: r.range(0.05, 0.35), veins: r.int(3, 6), wedge: r.range(0, 0.6) }))
  const top = H * 0.96, r0 = H * g.girth, ph0 = rng.next(), n = Math.round(g.plates), turn = TAU / mix(9, 22, g.tight), spirals = kind === 'double' ? 2 : 1
  const profile = t => ({ cone: 1.05 - t * 0.85, spindle: 0.35 + 0.8 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05)), column: 0.8 - t * 0.25 })[o.shape]
  stockRoots(ctx, m, r0)
  // The column: faceted or round, ringed where each plate leaves it.
  const axis = t => [Math.sin(t * 2.2 + ph0 * 6) * H * 0.02, t * top, Math.cos(t * 1.7 + ph0 * 6) * H * 0.02], pts = Array.from({ length: 33 }, (_, i) => axis(i / 32))
  m.angular = o.facets ? { square: 0, facets: o.facets } : null
  m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(12), cap: 'point', radius: t => r0 * (1.1 - t * 0.75) * (1 + 0.8 * Math.exp(-t * 18)), twist: o.facets ? 2.5 : 0, paint: (t, a, p) => m.root(axis(t), UP, false).bind(t * 0.8, ph0).flex(0).skin(0.3, 0.55).ink(ctx.mark(pal.stemAt(0.08 + t * 0.85), p, t), ctx.ground(p)).glow(pal.glow, (o.facets ? Math.abs(Math.cos(a * o.facets / 2)) ** 10 : 0.1) * (0.2 + 0.4 * t) * ctx.lit) })
  m.angular = null
  for (let s = 0; s < spirals; s++) for (let i = 0; i < n; i++) {
    const t = mix(0.1, 0.93, (i + 0.5) / n), whorl = kind === 'whorls' ? Math.floor(i / 5) : 0, a = kind === 'whorls' ? (i % 5) / 5 * TAU + whorl * 0.6 : i * turn * (s ? -1 : 1) + s * Math.PI, c = axis(t), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    if (kind === 'whorls' && (Math.floor(i / 5) % 2)) continue
    const W = H * g.spread * profile(t) * rng.range(0.92, 1.08), w = Math.max(W * 0.2, Math.min(W * 0.42, turn * (r0 + W * 0.5) * 0.42)) * (kind === 'twist' ? 0.75 : 1), ph = frac(t * 2.4 + s * 0.5), lift = o.tilt + t * 0.15, twist = kind === 'twist' ? t * 2.2 : 0
    const base = mad(c, out, r0 * 0.6), x = norm(add(mul(out, Math.cos(lift)), [0, Math.sin(lift), 0])), z = rotate(side, x, twist), y = cross(z, x)
    m.at().anchor(base, x).bind(t * 0.8, ph0)
    if (o.slab) { m.at({ o: mad(base, x, W * 0.5), x: z, y, z: mul(x, -1) }, 1).anchor(base, x).flex(W * 0.08 / 1, 0.5, ph); box(m, [w, w * 0.08, W * 0.5], w * 0.04, (edge, q, p) => m.flex(W * 0.12, clamp(0.5 - p[2] / W), ph).skin(0.25, 0.6).ink(pal.leafAt(clamp(0.25 + t * 0.6 + edge * 0.2))).glow(pal.glow, edge * 0.5 * ctx.lit)) }
    else surface(m, ctx.k(6, 3), ctx.k(9, 4), (u, v) => { const half = w * mix(1 - o.wedge, 1, u), q = (v * 2 - 1) * half; return add(add(base, mul(x, u * W)), add(mul(z, q), mul(y, W * (0.08 * u * u + 0.05 * (q / w) ** 2)))) }, { thin: true, paint: (u, v) => { const q = Math.abs(v * 2 - 1), vein = Math.abs(Math.cos(q * o.veins * Math.PI)) ** 20 * (1 - u * 0.3), edge = Math.max(smooth(0.9, 1, u), smooth(0.88, 1, q)); m.flex(W * 0.16, u, ph).skin(0.7, 0.55, 0.1).ink(pal.leafAt(clamp(0.2 + t * 0.55 + u * 0.2)).map(k => k * (1 - vein * 0.2)), 0.6 + 0.4 * u).glow(edge > vein ? pal.glow2 : pal.glow, (vein * 0.3 + edge * 0.55) * ctx.lit) } })
  }
  // The finial: a bud of small plates curling shut round a light.
  const tipP = axis(1), k = rng.int(7, 12)
  for (let i = 0; i < k; i++) { const a = i * 2.4, out = [Math.cos(a), 0, Math.sin(a)], s = H * 0.035 * (1 - i / k * 0.5), base = mad(tipP, UP, -H * 0.03 + i * H * 0.004), x = norm(add(mul(out, 0.35), [0, 1, 0])), z = [-Math.sin(a), 0, Math.cos(a)], y = cross(z, x); m.at().anchor(tipP, UP).bind(0.85, ph0); surface(m, 3, 5, (u, v) => add(add(base, mul(x, u * s * 1.6)), add(mul(z, (v * 2 - 1) * s * 0.5 * (1 - u * 0.4)), mul(y, -u * u * s * 0.6))), { thin: true, paint: (u) => m.flex(s * 0.3, u, i / k).skin(0.7, 0.6).ink(pal.discAt(0.4 + u * 0.5)).glow(pal.glow2, u * 0.6 * ctx.lit) }) }
  m.at().bind(0.85, ph0); turned(m, mad(tipP, UP, H * 0.01), UP, H * 0.012, PROFILES.drop, { sides: ctx.sides(8), paint: () => m.flex(0).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
  m.at()
}

/** One wax cell: an open hexagonal cup on frame f (y out of the comb), radius rw, depth d, a drop of light in it or a lid on it. */
function cell(ctx, m, f, rw, d, { capped, root, ph, tone }) {
  const { pal } = ctx, w = 0.86
  m.at(f, rw).anchor(root.p, root.n)
  lathe(m, poly(6, 1), ctx.detail < 0.5 ? (capped ? [[0, -d], [1, -d, 1, 0], [1, 0, 1, 1], [0, 0.14, 0, 2]] : [[0, -d], [1, -d, 1, 0], [1, 0, 1, 1], [0, -d * 0.7, 0, 3]]) : capped ? [[0, -d], [1, -d, 1, 0], [1, 0, 1, 1], [w, 0.02, 1, 1], [w * 0.6, 0.12, 0, 2], [0, 0.16, 0, 2]] : [[0, -d], [1, -d, 1, 0], [1, 0, 1, 1], [w, 0, 1, 1], [w, -d * 0.8, 1, 3], [0, -d * 0.8, 0, 3]], {
    paint: (q) => { const z = q[3]; m.flex(0, 0, ph).skin(z === 2 ? 0.5 : 0.35, 0.75, 0.2).ink(z === 2 ? pal.discAt(0.35 + tone * 0.4) : z === 1 ? pal.rim : pal.backAt(clamp(0.3 + tone * 0.5 - (z === 3 ? 0.25 : 0))), z === 3 ? 0.55 : 1).glow(z === 1 ? pal.glow : pal.glow2, (z === 1 ? 0.3 : z === 3 ? 0.25 : z === 2 ? 0.08 : 0) * ctx.lit) },
  })
  if (!capped) { m.flex(0, 0.5, ph); turned(m, [0, -d * 0.8, 0], [0, 1, 0], 0.42, ctx.detail < 0.5 ? [[0, 0], [1, 0.9], [0, 1.8]] : PROFILES.ball, { sides: ctx.sides(9), paint: v => m.skin(0.8, 1, 0.3).ink(pal.tip).glow(pal.glow2, (0.55 + 0.4 * v) * ctx.lit) }) }
  m.at()
}

/** Combtrees: a trunk that opens into hexagonal wax cells, each holding a drop of light. */
export function combtree(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['parasol', 'cup', 'pendant', 'branches', 'parasol', 'branches']))
  const o = ctx.once('comb', r => ({ capped: r.range(0, 0.45), depth: r.range(0.7, 1.4), drips: r.int(6, 18), facets: r.chance(0.5) ? 6 : 0 })), r0 = H * g.girth, ph0 = rng.next()
  stockRoots(ctx, m, r0)
  // Tile a cap of a sphere with hexagons: a flat hex grid laid on it from the middle out, as an azimuthal map.
  const comb = (F, Rs, ring, concave, flex) => {
    const rc = Rs * g.cell, step = rc * Math.sqrt(3) * 1.04, rho = Rs * ring, N = Math.ceil(rho / step) + 1, centre = mad(F.o, F.y, concave ? Rs : -Rs)
    const shell = (th, ph, k = 1) => add(centre, mul(add(mul(F.y, concave ? -Math.cos(th) : Math.cos(th)), mul(add(mul(F.x, Math.cos(ph)), mul(F.z, Math.sin(ph))), Math.sin(th))), Rs * k))
    // The flesh under the cells.
    const prof = Array.from({ length: 13 }, (_, i) => i / 12 * ring)
    m.at(); surface(m, ctx.k(48, 18), 12, (u, v) => shell(prof[Math.round(v * 12)], u * TAU, 0.985), { loop: true, flip: concave, paint: (u, v, p) => m.root(F.o, F.y, false).bind(flex, ph0).flex(0).skin(0.4, 0.5).ink(pal.stemAt(0.7 + v * 0.25), 0.5).glow() })
    surface(m, ctx.k(48, 18), 8, (u, v) => { const th = ring * (1 - v * 0.7); return shell(th, u * TAU, 0.985 - 0.06 * Math.sin(Math.PI * v) - (concave ? -0.05 : 0.05) * v) }, { loop: true, flip: !concave, paint: (u, v, p) => m.root(F.o, F.y, false).bind(flex, ph0).flex(0).skin(0.4, 0.5).ink(pal.stemAt(0.55 + v * 0.2), 0.6).glow(pal.glow, smooth(0.7, 1, Math.abs(Math.cos(u * TAU * 12))) * 0.15 * ctx.lit) })
    const at = []
    for (let q = -N; q <= N; q++) for (let r = -N; r <= N; r++) { const x = step * (q + r * 0.5), z = step * r * Math.sqrt(3) / 2, s = Math.hypot(x, z); if (s > rho - rc * 0.6) continue; at.push([s, Math.atan2(z, x)]) }
    at.forEach(([s, a], i) => {
      const th = s / Rs, p = shell(th, a), n = concave ? norm(sub(centre, p)) : norm(sub(p, centre)), edge = s / rho, rw = rc * (1 - 0.35 * edge ** 3) * 0.98, hint = add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a)))
      cell(ctx, m, frame(mad(p, n, rw * 0.6), n, rotate(F.x, F.y, 0)), rw, 0.9 * o.depth, { capped: rng.chance(o.capped * (1 - edge * 0.5)), root: { p: F.o, n: F.y }, ph: frac(edge * 2 + ph0), tone: edge })
    })
    // Drips of light from the underside.
    for (let i = 0, nd = ctx.count(o.drips); i < nd && !concave; i++) { const a = i / nd * TAU + rng.range(-0.2, 0.2), th = ring * rng.range(0.6, 0.98), p = shell(th, a, 0.9), L = Rs * rng.range(0.25, 0.7); m.at().anchor(F.o, F.y).bind(flex, ph0); m.held = true; tube(m, [p, mad(p, UP, -L * 0.5), mad(p, UP, -L)], { sides: 4, cap: 'none', radius: t => Rs * 0.008 * (1.2 - t * 0.5), paint: t => m.flex(L * 0.35, t, i / nd).skin(0.6, 0.7).ink(pal.threadAt(t)).glow(pal.glow, t * 0.4 * ctx.lit) }); m.flex(L * 0.35, 1, i / nd); turned(m, mad(p, UP, -L - Rs * 0.04), [0, -1, 0], Rs * 0.022, PROFILES.drop, { sides: ctx.sides(7), paint: () => m.skin(0.8, 1).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }); m.held = false }
  }
  const trunk = (pts, w, t0, t1) => { m.angular = o.facets ? { square: 0, facets: 6 } : null; m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(12), cap: 'none', radius: t => w * (1 - t * 0.3) * (1 + 0.8 * Math.exp(-t * 16) * (t0 ? 0 : 1) + 1.2 * smooth(0.85, 1, t)), twist: 1.5, paint: (t, a, p) => m.root(pts[Math.round(t * (pts.length - 1))], UP, false).bind(mix(t0, t1, t), ph0).flex(0).skin(0.3, 0.55).ink(ctx.mark(pal.stemAt(0.1 + mix(t0, t1, t) * 0.75), p, t), ctx.ground(p)).glow(pal.glow, (o.facets ? Math.abs(Math.cos(a * 3)) ** 12 : 0) * 0.3 * ctx.lit) }); m.angular = null }
  if (kind === 'branches') {
    const n = rng.int(3, 5), base = curve([[0, 0, 0], [0, H * 0.35, 0]], 8); trunk(base, r0, 0, 0.4)
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), out = [Math.cos(a), 0, Math.sin(a)], h = H * rng.range(0.6, 0.85), pts = curve([[0, H * 0.33, 0], add(mul(out, H * 0.15), [0, H * 0.5, 0]), add(mul(out, H * 0.22), [0, h, 0])], 12), d = norm(sub(pts[12], pts[10])), Rs = H * rng.range(0.2, 0.28); trunk(pts, r0 * 0.6, 0.4, 0.85); comb(frame(pts[12], norm(add(d, [0, 0.8, 0]))), Rs, rng.range(0.7, 0.95), false, 0.85) }
  } else if (kind === 'pendant') { // a nest hung from a bent trunk, cells all over it
    const top = H * 0.9, out = [Math.cos(ph0 * TAU), 0, Math.sin(ph0 * TAU)], pts = curve([[0, 0, 0], [0, top * 0.6, 0], add(mul(out, H * 0.15), [0, top, 0]), add(mul(out, H * 0.32), [0, top * 0.93, 0])], 16), tip = pts[16], R = H * 0.16, c = mad(tip, UP, -R * 1.05)
    trunk(pts, r0, 0, 0.8)
    const n = ctx.count(Math.round(4 * Math.PI / (g.cell * g.cell * 3.6))) + 20
    for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * GOLDEN, d = norm([Math.cos(a) * rr, y * 1.25, Math.sin(a) * rr]), stretch = y > 0 ? 1 : 1.25 + (-y) * 0.4, p = add(c, [d[0] * R, d[1] * R * stretch, d[2] * R]); if (y > 0.9) continue; cell(ctx, m, frame(p, d), R * g.cell * 0.98, 0.9 * o.depth, { capped: rng.chance(o.capped), root: { p: tip, n: UP }, ph: frac(i / n + ph0), tone: (1 - y) / 2 }) }
    m.at().anchor(tip, UP).bind(0.8, ph0); turned(m, c, UP, R * 0.92, [[0, -1.3], [0.6, -1.1], [0.95, -0.4], [1, 0.3], [0.7, 0.9], [0.2, 1.08], [0, 1.1]], { sides: ctx.sides(16), paint: v => m.flex(0).skin(0.4, 0.5).ink(pal.stemAt(0.6 + v * 0.3), 0.5).glow() })
  } else { // one crown: a parasol or a cup of comb on a single trunk
    const top = H * (kind === 'cup' ? 0.66 : 0.68), pts = curve([[0, 0, 0], [rng.range(-1, 1) * H * 0.04, top * 0.5, rng.range(-1, 1) * H * 0.04], [0, top, 0]], 14), Rs = H * (kind === 'cup' ? rng.range(0.3, 0.38) : rng.range(0.4, 0.55))
    trunk(pts, r0, 0, 0.8); comb(frame(pts[14], UP), Rs, kind === 'cup' ? rng.range(0.8, 1.1) : rng.range(0.7, 0.95), kind === 'cup', 0.8)
  }
  m.at()
}
