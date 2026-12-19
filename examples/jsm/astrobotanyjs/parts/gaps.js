// Parts for team gaps: fine hanging strands, dead limbs, cups and small lit things caught in them.
import { add, clamp, cross, dist, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'

/** A cup with a rolled lip, for turned(): lichen cups, areoles, little trumpets. */
export const CUP = [[0.22, 0], [0.16, 1.1], [0.26, 2.1], [0.8, 2.9], [1, 3.25], [0.86, 3.4], [0.5, 3.05], [0, 2.8]]

/**
 * A fine strand, few sides, so hundreds stay light. Hangs along dir from p for L metres, or runs to `end`.
 * kind: curl (tight springs), beard (gentle with fibrils), lace (zigzag, forks), plain.
 * amp/t0/span let a fork carry on the swing of the strand it left. Returns its points.
 */
export function strand(ctx, m, p, L, w, { kind = 'curl', phase = 0, sway = 0.3, curl = 1, color, glow = 0.15, motes = 0, dir = [0, -1, 0], end, fork = 0, amp, t0 = 0, span = 1, sides = 3 } = {}) {
  const { rng, pal } = ctx, N = ctx.k(Math.round(10 + L / ctx.height * 26), 5), q = rng.range(0, TAU), turns = rng.range(4, 9) * (0.5 + curl * 0.5), x = perp(end ? norm(sub(end, p)) : dir), z = cross(end ? norm(sub(end, p)) : dir, x), lean = mul([ctx.drift[0], 0, ctx.drift[2]], rng.range(0, 0.1)), pts = [], A = amp ?? L * sway, ink = color ?? (t => pal.threadAt(t))
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = end ? add(add(p, mul(sub(end, p), t)), [0, -Math.sin(Math.PI * t) * L * 0.06, 0]) : mad(mad(p, dir, L * t), lean, L * t * t)
    let o = 0, s = 0
    if (kind === 'curl') { const r = L * 0.028 * curl * smooth(0, 0.12, t) * (0.75 + 0.4 * Math.sin(t * 4 + q)), b = q + t * turns * TAU; o = Math.cos(b) * r; s = Math.sin(b) * r }
    else if (kind === 'lace') { o = (i % 2 ? 1 : -1) * L * 0.014 * curl * smooth(0, 0.08, t); s = Math.sin(t * 5 + q) * L * 0.03 * t }
    else { o = Math.sin(t * 8 + q) * L * 0.02 * (0.3 + curl) * t; s = Math.cos(t * 5.3 + q * 2) * L * 0.018 * (0.3 + curl) * t }
    pts.push(add(a, add(mul(x, o), mul(z, s))))
  }
  // A strand is a stem, each ring about its own point, and its fibrils, motes and forks stand on it there: as a part hung from
  // its top, a strand most of the plant long stretched on every beat, and what rode it slid down it.
  const along = t => t0 + t * span, own = !m.held, on = t => m.root(pts[Math.round(clamp(t) * N)], [0, 1, 0], false)
  m.held = true
  tube(m, pts, { sides, cap: 'point', radius: t => w * (1 - t * 0.55), paint: t => on(t).flex(A, along(t), phase).skin(0.55, 0.35).ink(ink(t), 0.45 + 0.55 * smooth(0, 0.5, along(t))).glow(pal.glow, along(t) ** 4 * glow * ctx.lit) })
  const at = t => pts[Math.round(clamp(t) * N)], dirAt = t => { const j = Math.round(clamp(t) * N); return norm(sub(pts[Math.min(N, j + 1)], pts[Math.max(0, j - 1)])) }
  if (kind === 'beard') for (let i = 0, n = ctx.count(Math.round(L / ctx.height * 30)); i < n; i++) { // fibrils: what makes a beard look grey and soft
    const t = rng.range(0.12, 0.96), d = norm(add(mul(dirAt(t), 0.55), mul(rng.dir(), 1))), k = w * 0.55
    on(t); turned(m, at(t), d, k, [[1, 0], [0, L * 0.035 / k]], { sides: 3, paint: v => m.flex(A, along(t), phase).ink(ink(t + v * 0.1), 0.6 + 0.4 * t).glow() })
  }
  for (let i = 0; i < fork; i++) { const t = rng.range(0.25, 0.65), d = norm(add(dirAt(t), mul(rng.dir(), 0.7))); strand(ctx, m, at(t), L * (1 - t) * rng.range(0.4, 0.8), w * 0.7, { kind, phase, curl, color: ink, glow, dir: norm(add(d, [0, -0.6, 0])), amp: A, t0: along(t), span: span * (1 - t) * 0.7 }) }
  for (let i = 0; i < motes; i++) { const t = rng.range(0.3, 1), k = w * rng.range(2, 3.6); on(t); turned(m, at(t), dirAt(t), k, PROFILES.ball, { sides: ctx.sides(5), paint: v => m.flex(A, along(t), phase).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }) }
  m.held = !own
  return pts
}

/** Dead bark: the palette's colour bleached towards grey, dark in the grooves, crusted pale in patches. */
export function bark(ctx, c, p, a, t, groove = 0) {
  const H = ctx.height, l = (c[0] + c[1] + c[2]) / 3, crust = smooth(0.15, 0.4, fbm(p[0] / H * 14 + 7, p[1] / H * 14, p[2] / H * 14, 3)), g = 1 - 0.45 * groove
  return [0, 1, 2].map(i => mix(mix(c[i], [l * 1.08, l, l * 0.86][i], 0.6), ctx.pal.rim[i] * 0.55, crust * 0.35) * g)
}

/** A dead limb off a host point o: gnarled, tapered, arching over and down. Returns [{ p, r }]. */
export function deadLimb(ctx, m, o, d, L, r0, { bind = [0, 0], tone = 0.4, twigs = 2, droop = 0.1 } = {}) {
  const { rng, pal } = ctx, N = ctx.k(12, 6), path = [], radius = s => r0 * (1 - s * 0.82) * (1 + 0.45 * Math.exp(-s * 12)) * (1 + 0.1 * Math.sin(s * 29))
  let q = o; for (let j = 0; j <= N; j++) { path.push(q); q = mad(q, d, L / N); d = norm(add(steer(d, norm([d[0] * 0.6, -1, d[2] * 0.6]), droop), mul(rng.dir(), 0.22))) }
  // Each ring about its own point of the limb, as on the trunk, so it does not swell about where it leaves it.
  let axis = path, ax = s => axis[Math.round(clamp(s) * (axis.length - 1))]
  const paint = (s, a, p) => m.root(ax(s), [0, 1, 0], false).bind(bind[0], bind[1]).flex(0).skin(0.1, 0.2).ink(bark(ctx, ctx.mark(pal.stemAt(clamp(tone + s * 0.2)), p, tone), p, a, s, smooth(0.6, 1, Math.sin(a * 4 + s * 11))), 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(a))).glow()
  m.at(); tube(m, path, { keepRoot: true, sides: ctx.sides(9), cap: 'point', radius, section: (a, s) => 1 + 0.1 * Math.sin(a * 4 + s * 11), paint })
  for (let i = 0; i < twigs; i++) { const s = rng.range(0.3, 0.85), j = Math.round(s * N), e = norm(add(mul(rng.dir(), 1), [0, 0.4, 0])), l = L * rng.range(0.12, 0.25), r = radius(s) * 0.5, tw = [path[j], mad(path[j], e, l * 0.5), mad(mad(path[j], e, l), rng.dir(), l * 0.2)]; axis = tw; tube(m, tw, { keepRoot: true, sides: ctx.sides(5), cap: 'point', radius: u => r * (1 - u * 0.8), paint }) }
  return path.map((p, j) => ({ p, r: radius(j / N), f: bind[0] }))
}

/** A length of dead wood along pts: grooved, pale on top. flex(t) is how far each part sways. Returns [{ p, r, f }] to hang things from. */
export function wood(ctx, m, pts, radius, flex, { tone = 0, cap = 'point' } = {}) {
  // The axis point a ring belongs to, found by length as the tube lays its rings, not by count: curve() spaces points unevenly.
  const { pal } = ctx, N = pts.length - 1, Ls = [0]; for (let i = 1; i <= N; i++) Ls.push(Ls[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])))
  const at = t => { let i = 0; while (i < N && Ls[i + 1] / Ls[N] <= clamp(t) + 1e-9) i++; return pts[i] }
  m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(14), cap, radius, section: (a, t) => 1 + 0.11 * Math.sin(a * 5 + t * 14) + 0.05 * Math.sin(a * 11 - t * 37), paint: (t, a, p) => m.root(at(t), [0, 1, 0], false).bind(flex(t), 0.1).flex(0).skin(0.1, 0.2).ink(bark(ctx, ctx.mark(pal.stemAt(clamp(tone + t * 0.6)), p, t), p, a, t, smooth(0.5, 1, Math.sin(a * 5 + t * 14))), 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a))).glow() })
  // Standing on the ground, it is closed underneath, grooves and all, in the frame the tube was drawn in.
  if (pts[0][1] < radius(0)) { const f = frames(pts)[0]; surface(m, ctx.sides(14), 1, (u, v) => { const a = u * TAU, k = radius(0) * (1 + 0.11 * Math.sin(a * 5) + 0.05 * Math.sin(a * 11)) * (1 - v); return add(f.o, add(mul(f.x, Math.cos(a) * k), mul(f.z, Math.sin(a) * k))) }, { loop: true, flip: true, paint: () => m.root(f.o, [0, 1, 0], false).ink(pal.stemAt(0.05).map(x => x * 0.5), 0.4) }) }
  return pts.map((p, i) => ({ p, r: radius(i / N), f: flex(i / N) }))
}

/** Sample a set of polylines [{ p, r, ... }] by length: returns pick(s) for s in 0..1 and the total length. */
export function along(lines) {
  const seg = []; let total = 0
  for (const [k, l] of lines.entries()) for (let i = 1; i < l.length; i++) { const d = dist(l[i].p, l[i - 1].p); seg.push({ a: l[i - 1], b: l[i], at: total, d, k }); total += d }
  return { total, pick(s) { const S = clamp(s) * total; let lo = 0, hi = seg.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (seg[mid].at <= S) lo = mid; else hi = mid - 1 } const g = seg[lo], u = clamp((S - g.at) / (g.d || 1)), o = { line: g.k, dir: norm(sub(g.b.p, g.a.p)) }; for (const key in g.a) o[key] = key === 'p' ? add(g.a.p, mul(sub(g.b.p, g.a.p), u)) : typeof g.a[key] === 'number' ? mix(g.a[key], g.b[key], u) : g.a[key]; return o } }
}

/** Toothed blade options, drawn once per plant: width, teeth, how deep they cut, fold along the midrib, curl. */
export const bladeShape = r => ({ wide: r.range(0.1, 0.26), teeth: r.int(5, 13), depth: r.range(0.12, 0.4), fold: r.range(0.06, 0.35), curl: r.range(-0.4, 0.3), veins: r.int(5, 10) })
/** A toothed blade along +y of frame f, face +z, L long: teeth point to the tip, the midrib is lit. */
export function blade(ctx, m, f, L, o, { tone = 0, glow = 0.5 } = {}) {
  const { pal } = ctx; m.at(f, L)
  surface(m, ctx.k(8, 4), ctx.k(18, 7), (u, v) => { const x = (u - 0.5) * 2, k = (v * o.teeth) % 1, w = o.wide * Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.98)) ** 0.75 * (1 - o.depth * (1 - k) * smooth(0.05, 0.25, v)) + 0.01; return [x * w, v, Math.abs(x) * w * o.fold * 2 + o.curl * v * v * 0.35 + 0.012 * Math.sin(v * o.veins * TAU + Math.abs(x) * 4)] }, {
    thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.12, x), vein = Math.abs(Math.sin((v * o.veins - x * 0.8) * Math.PI)) ** 16 * (1 - x * 0.6); m.skin(0.75, 0.6).ink(pal.leafAt(clamp(0.25 + tone + v * 0.4 + x * 0.25)).map(c => c * (0.7 + 0.3 * v)), 0.7 + 0.3 * v).glow(pal.glow, clamp(mid * 0.6 + vein * 0.3 + smooth(0.88, 1, x) * 0.2) * glow * ctx.lit) },
  })
  m.at()
}
/** A gas float on a short stalk from p towards d, r its radius. clear: see the lit bubble inside. mucro: the little spine at its tip. */
export function bladder(ctx, m, p, d, r, { clear = false, mucro = true, tone = 0.5, glow = 0.6 } = {}) {
  const { pal } = ctx, c = mad(p, d, r * 2.2), f = { ...frame0(c, d) }
  m.at(); tube(m, [p, mad(mad(p, d, r * 0.6), perp(d), r * 0.25), mad(p, d, r * 1.3)], { sides: ctx.sides(4), cap: 'none', radius: t => r * mix(0.22, 0.3, t), paint: t => m.skin(0.4, 0.5).ink(pal.stemAt(0.5 + t * 0.3)).glow() })
  if (clear) { m.at(f, r); turned(m, [0, -0.35, 0], [0, 1, 0], 0.32, PROFILES.ball, { sides: ctx.sides(6), paint: () => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }) }
  m.at(f, r)
  surface(m, ctx.k(10, 6), ctx.k(7, 4), (u, v) => { const a = u * TAU, b = v * Math.PI, k = 1 - 0.18 * Math.exp(-((b) ** 2) * 3); return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * (1.08 - 0.1 * v), Math.sin(a) * Math.sin(b) * k] }, { loop: true, glass: clear, paint: (u, v) => m.skin(clear ? 0.92 : 0.7, 0.95, 0.2).ink(pal.discAt(clamp(tone + v * 0.35)), 0.6 + 0.4 * v).glow(pal.glow2, (clear ? 0.1 : smooth(0.55, 1, v) * glow) * ctx.lit) })
  if (mucro) turned(m, [0, 1, 0], [0, 1, 0], 0.12, PROFILES.spine, { sides: 4, paint: v => m.ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, v * 0.6 * ctx.lit) })
  m.at(); return c
}
const frame0 = (o, y) => { y = norm(y); const x = perp(y); return { o, x, y, z: cross(x, y) } }

/** Turn everything written since vertex `from` about point c and axis k: positions, normals, pivots. For a raft riding a swell. */
export function tilt(m, from, c, k, a) {
  const r = (v, o) => { const p = o ? [v[0] - c[0], v[1] - c[1], v[2] - c[2]] : v, q = rotate(p, k, a); return o ? [q[0] + c[0], q[1] + c[1], q[2] + c[2]] : q }
  for (let i = from; i < m.n; i++) {
    const P = r([m.posA[i * 3], m.posA[i * 3 + 1], m.posA[i * 3 + 2]], 1), N = r([m.norA[i * 3], m.norA[i * 3 + 1], m.norA[i * 3 + 2]], 0), j = i * 7, R = r([m.rootA[j], m.rootA[j + 1], m.rootA[j + 2]], 1), X = r([m.rootA[j + 3], m.rootA[j + 4], m.rootA[j + 5]], 0)
    m.posA.set(P, i * 3); m.norA.set(N, i * 3); m.rootA.set(R, j); m.rootA.set(X, j + 3)
  }
}
