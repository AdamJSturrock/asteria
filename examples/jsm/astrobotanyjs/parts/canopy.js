// Shared kit for the canopy trees: rails (frames you can sample), straps, blades, ropes of cords and surface roots.
// Each family's own organs live in canopy-*.js and register themselves from there.
import { add, clamp, cross, curve, dot, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, outline, surface, tube } from '../core/shapes.js'

export const UP = [0, 1, 0], DOWN = [0, -1, 0]
export const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/** Frames along a path that can be read at any t (0..1 by length): at(t) -> { o, x, y, z, t }. */
export function rail(path) {
  const fs = path[0].o ? path : frames(path), n = fs.length - 1
  const at = t => {
    t = clamp(t); let lo = 0, hi = n
    while (hi - lo > 1) { const k = (lo + hi) >> 1; if (fs[k].t <= t) lo = k; else hi = k }
    const a = fs[lo], b = fs[hi], u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0
    const y = norm(lerp(a.y, b.y, u)), x0 = lerp(a.x, b.x, u), x = norm(sub(x0, mul(y, dot(x0, y))))
    return { o: lerp(a.o, b.o, u), x, y, z: cross(x, y), t }
  }
  return { fs, at, length: fs.length_ }
}

/**
 * Everything drawn until letGo() is one piece pivoting at p about axis (world space): a frond and its leaflets, a stalk and
 * its buds. It beats as one, and it rides the body under p as one, so nothing on it slips. part false: it lives as a stem.
 */
export const hold = (m, p, axis, part = true) => { m.at().root(p, axis, part); m.held = true; return m }
export const letGo = m => { m.held = false; return m.at() }

/** Index of the frame nearest t along a list of frames. */
const near = (fs, t) => { let lo = 0, hi = fs.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (fs[k].t <= t) lo = k; else hi = k } return t - fs[lo].t < fs[hi].t - t ? lo : hi }

/** Actual vertex columns emitted per ring by tube() given angularity options. */
export function ringCols(m, sides, opts = {}) {
  const sq = opts.square ?? m.angular?.square ?? 0, fa = opts.facets ?? m.angular?.facets ?? 0
  return sq > 0 || fa >= 3 ? outline(sides, sq, fa).cols : sides
}

/**
 * A tube that lives as a stem: every ring swells about its own centre, so a trunk or a stalk never stretches like a head
 * when the plant beats, and whatever sits on it rides its surface. Drawn in world space (the brush at m.at()).
 */
export function stalk(m, path, opts = {}) {
  const fs = path[0].o ? path : frames(path), paint = opts.paint, sides = opts.sides ?? 10
  const base = tube(m, fs, { ...opts, keepRoot: true, paint: (t, a, p, n) => { const f = fs[near(fs, t)]; m.root(f.o, f.y, false); paint?.(t, a, p, n) } })
  closeRing(m, base, ringCols(m, sides, opts), fs[0].o, fs[0].y) // seen from below, a trunk is not a hollow pipe
  return base
}
/** Close an open ring of a tube just drawn (base: the ring's first vertex, o its centre, d the way the tube runs) with a fan.
 *  end: the ring is the tube's last, so the fan faces on along d; tip: put the fan's centre there (a shallow cone). */
export function closeRing(m, base, sides, o, d, { end = false, tip = o } = {}) {
  like(m, base).root(o, d, false); const k = end ? 1 : -1, c = m.v(tip[0], tip[1], tip[2], d[0] * k, d[1] * k, d[2] * k)
  for (let i = 0; i < sides; i++) end ? m.tri(c, base + (i + 1) % sides, base + i) : m.tri(c, base + i, base + (i + 1) % sides)
}
/** Set the brush to what vertex i was written with (colour, light, skin, sway), to add a vertex that matches it. */
export const like = (m, i) => { for (let k = 0; k < 4; k++) { m.c[k] = m.inkA[i * 4 + k]; m.g[k] = m.glowA[i * 4 + k]; m.s[k] = m.skinA[i * 4 + k]; m.b[k] = m.bindA[i * 4 + k] } return m }

/** A limb resampled smoothly, with radius, sway and t carried: [{ p, r, flex, phase, t }]. */
export function limbPoints(ctx, limb, dense = 2) {
  const pts = curve(limb.nodes.map(n => [...n.p, n.r, n.flex ?? 0, n.phase ?? 0, n.t ?? 0]), Math.max(4, Math.round((limb.nodes.length - 1) * dense * ctx.fine)))
  return pts.map(q => ({ p: [q[0], q[1], q[2]], r: q[3], flex: q[4], phase: q[5], t: q[6] }))
}

/** A path that starts along d and bends by `bend` radians about `axis` over its length (an even arc, with optional extra curl at the end). */
export function arc(o, d, axis, L, bend, n = 12, curl = 0) {
  const pts = []; let p = o, dir = norm(d)
  for (let i = 0; i <= n; i++) { pts.push(p); const t = i / n; dir = rotate(dir, axis, (bend + curl * t * t * 3) / n); p = mad(p, dir, L / n) }
  return pts
}

/**
 * A strap along a rail: blade, ribbon, gill or frond. u runs across (0..1, midline at 0.5), v along.
 * width(v) half-width in metres, shape(u, v) -> [side, lift] offsets in half-widths (cup, fold, ruffle), twist(v) radians round the rail.
 */
export function strap(m, r, nu, nv, { width, shape, twist, paint, thin = true, flip = false, side: sideOf }) {
  return surface(m, nu, nv, (u, v) => {
    const f = r.at(v), w = width(v), s = (u - 0.5) * 2, [a, b] = shape ? shape(s, v) : [s, 0], tw = twist ? twist(v) : 0
    let x = f.x, z = f.z; if (sideOf) { const q = sideOf(v); x = q[0]; z = q[1] }
    if (tw) { x = rotate(x, f.y, tw); z = rotate(z, f.y, tw) }
    return add(f.o, add(mul(x, a * w), mul(z, b * w)))
  }, { thin, flip, paint: paint && ((u, v, p, n) => paint((u - 0.5) * 2, v, p, n)) })
}

/**
 * Cords twisted into a rope round a rail. radius(t) is the whole rope's radius. Each cord: { a0, k (thickness), start: optional world point to grow from }.
 * Returns each cord's path, so a fork can pick the cords up again.
 */
export function rope(ctx, m, pts, cords, { pitch, flat = 1, paint, sides = 7, cap = 'round', join = 0.25, swellFoot = 0 } = {}) {
  const r = rail(pts.map(q => q.p)), L = r.length, n = cords.length, paths = []
  for (let i = 0; i < n; i++) {
    const c = cords[i], path = []
    for (let j = 0; j < pts.length; j++) {
      const f = r.fs[j], q = pts[j], a = c.a0 + TAU * f.t * L / pitch, R = q.r * (1 - 0.55 * c.k * Math.sin(Math.PI / Math.max(3, n)))
      let p = add(f.o, add(mul(f.x, Math.cos(a) * R), mul(f.z, Math.sin(a) * R)))
      if (c.start) p = lerp(c.start, p, smooth(0, join, f.t) ** 0.7 * (f.t > 0 ? 1 : 0))
      path.push(p)
    }
    paths.push(path)
    const w = j => pts[j].r * Math.sin(Math.PI / Math.max(3, n)) * 1.08 * c.k * (1 + swellFoot * Math.exp(-pts[j].t * 30))
    tube(m, path, {
      sides: ctx.sides(sides), flat, cap, radius: t => w(Math.round(t * (pts.length - 1))),
      paint: (t, a, p) => { const q = pts[Math.round(t * (pts.length - 1))]; m.bind(q.flex, q.phase).flex(0); paint(q, a, p, i) },
    })
  }
  return paths
}

/**
 * Roots that leave the foot and sprawl over the ground, arching up in places and forking. n roots, r0 trunk radius at the foot, reach in metres.
 * paint(t, p) sets ink; roots are rooted (no sway) and live as stems, so they thicken in place and never slide over the ground.
 */
export function roots(ctx, m, { n, r0, reach, centre = [0, 0, 0], rise = 0.7, fork = 0.55, thick = 0.5, a0 = 0, sides = 9, paint, lumpy = 0.12, hump = 1 }) {
  const rng = ctx.rng
  const lay = (P, W, depth) => {
    const fs = frames(P), at = t => { let lo = 0, hi = fs.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (fs[k].t <= t) lo = k; else hi = k } return t - fs[lo].t < fs[hi].t - t ? lo : hi }
    stalk(m.at(), fs, { sides: ctx.sides(sides), radius: t => W[at(t)] * (1 + lumpy * Math.sin(t * 23 + depth * 2)), cap: 'point', paint: (t, a, q) => { m.bind(0, 0).flex(0).glow(); paint(clamp(t * (depth ? 0.7 : 1) + depth * 0.3), q) } })
  }
  const walk = (p, d, L, w, depth, P = [], W = []) => {
    const N = ctx.k(18, 7), hp = rng.range(0, 6), hk = rng.range(0.5, 1.5) * hump; let dir = d
    for (let j = 1; j <= N; j++) {
      const t = j / N, turn = rng.range(-0.3, 0.3); dir = norm(rotate(dir, UP, turn * 0.6)); p = mad(p, dir, L / N)
      const wt = w * (1 - t) ** 0.8 + w * 0.06, arch = Math.max(0, Math.sin(t * 7 + hp)) ** 3 * wt * 1.6 * hk * (1 - t)
      // The centre rides about half a radius up: half buried, lifting clear where it arches.
      p = [p[0], wt * 0.35 + arch, p[2]]; P.push(p); W.push(wt)
    }
    lay(P, W, depth)
    if (depth < 2) for (let f = 0; f < 2; f++) if (rng.chance(fork * (f ? 0.4 : 1))) { const k = Math.floor(P.length * rng.range(0.3, 0.65)), q = P[k], qd = norm(sub(P[Math.min(P.length - 1, k + 1)], q)); walk(q, norm(rotate([qd[0], 0, qd[2]], UP, rng.sign() * rng.range(0.45, 1))), L * rng.range(0.35, 0.6), W[k] * 0.72, depth + 1, [q], [W[k] * 0.72]) }
  }
  for (let i = 0; i < n; i++) {
    const a = a0 + (i + rng.range(-0.3, 0.3)) / n * TAU, d = [Math.cos(a), 0, Math.sin(a)], w = r0 * thick * rng.range(0.7, 1.15)
    // From inside the trunk wall, down a shoulder to the ground, then away over it.
    const top = add(centre, [d[0] * r0 * 0.45, r0 * rise * rng.range(0.8, 1.3), d[2] * r0 * 0.45]), knee = add(centre, [d[0] * (r0 + w * 1.2), w * 0.45, d[2] * (r0 + w * 1.2)])
    const P = curve([top, add(lerp(top, knee, 0.55), [0, w * 0.25, 0]), knee], 5), W = P.map((_, j) => w * mix(1.5, 1, j / 5))
    walk(knee, d, reach * rng.range(0.6, 1.15), w, 0, P, W)
  }
}

/**
 * Detail for a head organ costing about `cost` triangles at full detail, so all the heads of a plant share one budget.
 * The head count is read back from how stock heads sizes them: R = height * headSize * tipSize / max(1, sqrt(n) * 0.42).
 * On its home family and skeleton (ctx.organ names it) a head keeps full detail: that family is budgeted as a whole.
 */
export const lod = (ctx, R, cost, budget = 80000) => { if (ctx.family.tip?.[ctx.organ] && ctx.family.form?.[ctx.genome.form]) return 1; const k = (ctx.family.headSize ?? 0.12) * ctx.height * (ctx.g.tipSize ?? 1) / R, n = k < 1.4 ? 3 : (k / 0.42) ** 2; return clamp(budget / (n * cost), 0.05, 1) }
/** Keep at most n tipped ends on a grower, dropping at random: heads from other families can be heavy. */
export const capTips = (G, rng, n = 18) => { while (G.tips.length > n) G.tips.splice(rng.int(0, G.tips.length - 1), 1) }

/** Value along a sorted list of [x, y] stops, linear. */
export const lerpStops = (s, x) => { if (x <= s[0][0]) return s[0][1]; for (let i = 1; i < s.length; i++) if (x <= s[i][0]) return mix(s[i - 1][1], s[i][1], (x - s[i - 1][0]) / (s[i][0] - s[i - 1][0])); return s[s.length - 1][1] }
/** Darken or lighten a linear colour. */
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
export const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export { perp }
