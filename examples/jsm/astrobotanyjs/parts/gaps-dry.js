// Dryland parts: strings of windowed beads that pour over whatever holds them, the stones and bowls they pour over, brush flowers.
import { add, clamp, cross, dot, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { smin, smax } from '../core/implicit.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ROLE } from '../motion.js'

/** Bead outlines for turned(): the base sits on the string, the window is the far end. */
export const BEADS = {
  pearl: [[0, 0], [0.55, 0.12], [0.92, 0.5], [1, 1], [0.86, 1.52], [0.48, 1.88], [0.12, 2.04], [0, 2.1]],
  tear: [[0, 0], [0.6, 0.2], [0.95, 0.7], [0.88, 1.35], [0.5, 2.05], [0, 2.75]],
  banana: [[0, 0], [0.45, 0.2], [0.58, 0.8], [0.6, 1.7], [0.48, 2.5], [0.2, 2.95], [0, 3.05]],
  coin: [[0, 0], [0.82, 0.08], [1, 0.3], [0.92, 0.55], [0.45, 0.66], [0, 0.68]],
}

/** Gradient of a distance field, normalised. */
export const gradient = (F, p, e) => norm([F(p[0] + e, p[1], p[2]) - F(p[0] - e, p[1], p[2]), F(p[0], p[1] + e, p[2]) - F(p[0], p[1] - e, p[2]), F(p[0], p[1], p[2] + e) - F(p[0], p[1], p[2] - e)])

/**
 * Lay a string over the field F from p, heading `out`: it slides downhill hugging the skin `gap` above it, lets go where the
 * skin faces down, catches again on anything below, and coils on the ground. Returns [{ p, n, free }] one step apart:
 * n points away from what it lies on, free 0..1 how far it may swing.
 */
export function drape(F, p, out, L, step, gap, rng, { curl = 1, floor = 0 } = {}) {
  const down = [0, -1, 0], pts = []; let q = p, v = norm([out[0], 0, out[2]]), dir = v, falling = false, hang = 0, turn = rng.range(-1, 1) * curl
  for (let s = 0; s < L; s += step) {
    const d = F(...q), n = gradient(F, q, step * 0.25)
    if (falling && d < gap * 0.9) falling = false
    if (!falling && d < gap * 3) {
      const gn = dot(down, n); if (gn > 0.3 && q[1] > floor + gap * 2) falling = true
      dir = norm(add(sub(down, mul(n, gn)), mul(sub(v, mul(n, dot(v, n))), 0.75)))
    } else { falling = true; dir = steer(dir, down, 0.45) }
    if (q[1] <= floor + gap * 1.05) { v = rotate(v, [0, 1, 0], turn * step / gap * 0.12); dir = norm([v[0], 0, v[2]]); falling = false }
    const nn = q[1] <= floor + gap * 1.05 ? [0, 1, 0] : falling ? norm([q[0] + 1e-6, 0, q[2]]) : n
    hang = falling ? Math.min(1, hang + step / (L * 0.25)) : Math.max(0, hang - step / (L * 0.12))
    pts.push({ p: q, n: nn, free: hang })
    q = mad(q, dir, step)
    if (!falling && q[1] > floor + gap * 1.05) { const e = F(...q), m = gradient(F, q, step * 0.25); q = mad(q, m, gap - e) }
    if (q[1] < floor + gap) q = [q[0], floor + gap, q[2]]
  }
  return pts
}

/**
 * Beads along a laid string. o: { kind, r, window }. r shrinks towards the young tip. Beads face away from what they lie on, the
 * window outwards, and light runs down the string through them.
 */
export function beadString(ctx, m, pts, o, { phase = 0, A = 0 } = {}) {
  const { pal } = ctx, n = pts.length, prof = BEADS[o.kind], s = o.r, at = i => pts[Math.min(n - 1, i)]
  if (n < 2) return
  // A string is a stem, its beads part of it: as one part rooted at its top, a string longer than the plant would jerk on every beat.
  m.root(pts[0].p, pts[0].n, false); m.held = true
  const along = i => i / (n - 1), sw = i => clamp(at(i).free * 1.2)
  tube(m, pts.map(q => q.p), { sides: ctx.sides(4), cap: 'point', radius: t => s * 0.16 * (1 - t * 0.5), paint: t => { const i = Math.round(t * (n - 1)); m.root(at(i).p, [0, 1, 0], false).flex(A, sw(i), phase).skin(0.4, 0.5).ink(pal.stemAt(0.45 + t * 0.4), 0.7).glow(pal.glow, 0.25 * ctx.lit) } })
  for (let i = 0; i < n; i++) {
    const q = at(i), t = along(i), k = s * (1 - 0.5 * t ** 1.6) * (o.kind === 'coin' ? 1.2 : 1), tan = norm(sub(at(i + 1).p, at(Math.max(0, i - 1)).p)), side = norm(cross(tan, q.n)), alt = i % 2 ? 1 : -1
    const d = o.kind === 'coin' ? tan : norm(add(add(q.n, mul(side, alt * 0.75)), mul(tan, 0.35))), bend = o.kind === 'banana' ? (v => mul(norm(add(tan, mul(side, alt))), v * v * k * 0.9)) : null
    m.root(q.p, [0, 1, 0], false)
    turned(m, mad(q.p, d, -k * 0.15), d, k, prof, { sides: ctx.sides(8), bend, paint: v => { const w = smooth(o.window - 0.15, o.window + 0.1, v); m.flex(A, sw(i), phase).skin(0.55 + w * 0.4, 0.75 + w * 0.25, w * 0.2).ink(w > 0.5 ? pal.discAt(0.6 + v * 0.35) : pal.leafAt(clamp(0.2 + t * 0.35 + v * 0.3)), 0.45 + 0.55 * v).glow(pal.glow, (w * 0.55 + (i === n - 1 ? 0.4 : 0)) * ctx.lit) } })
  }
  m.held = false
}

/** A brush flower: a stalk that rises and nods, a pompom of long stamens with lit tips. */
export function brush(ctx, m, p, d, L, r, phase) {
  const { pal, rng } = ctx, pts = []; let q = p, e = d
  for (let i = 0; i <= 8; i++) { pts.push(q); q = mad(q, e, L / 8); e = norm(add(steer(e, [0, 1, 0], 0.12), mul(rng.dir(), 0.08))) }
  // The stalk is a stem; the pompom and its stamens are a head that beats on its tip.
  m.root(p, d, false); m.held = true
  tube(m, pts, { sides: ctx.sides(5), radius: t => r * 0.08 * (1.2 - t * 0.4), paint: t => m.root(pts[Math.round(t * 8)], d, false).flex(L * 0.2, t * 0.8, phase).skin(0.4, 0.5).ink(pal.stemAt(0.5 + t * 0.4)).glow() })
  const top = pts[8], n = ctx.count(34) + 6
  m.root(top, e)
  turned(m, top, e, r * 0.3, [[0, 0], [0.9, 0.2], [1, 0.6], [0.6, 1], [0, 1.1]], { sides: ctx.sides(8), paint: v => m.flex(L * 0.2, 0.8, phase).ink(pal.throat).glow(pal.glow, 0.3 * ctx.lit) })
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.4, w = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, dd = norm(add(mul(e, y + 0.4), add(mul(perp(e), Math.cos(a) * w), mul(cross(e, perp(e)), Math.sin(a) * w)))); turned(m, top, dd, r * 0.035, [[1, 0], [0.6, 14], [2.4, 18], [2.2, 21], [0, 23]], { sides: 3, paint: v => m.flex(L * 0.2, 0.8 + v * 0.2, phase).skin(0.6, 0.6).ink(v > 0.75 ? pal.tip : pal.threadAt(v)).glow(pal.glow2, v > 0.75 ? 0.9 * ctx.lit : 0) }) }
  m.held = false
}

/** Things to pour over. Each: { f distance (plain), skin (with texture, for drawing), min, max, crown: [points to grow from], top }. */
export const PERCHES = {
  stone(H, rng, o) {
    const sx = rng.range(0.85, 1.25), sz = rng.range(0.7, 1), top = H * rng.range(0.45, 0.6), R = H * 0.36, c = H * 0.2
    const f = (x, y, z) => smax((Math.hypot(x / sx, (y - c) / 0.85, z / sz) - R) * 0.75, y - top, H * 0.08) + fbm(x / H * 3 + o, y / H * 3, z / H * 3, 3) * H * 0.05
    return { f, skin: (x, y, z) => f(x, y, z) + fbm(x / H * 14 + o, y / H * 14, z / H * 14, 2) * H * 0.008, min: [-R * sx * 1.4, 0, -R * sz * 1.4], max: [R * sx * 1.4, top + H * 0.05, R * sz * 1.4], top, crown: [[0, top, 0]] }
  },
  cairn(H, rng, o) {
    const k = rng.int(3, 5), st = []; let y = 0
    for (let i = 0; i < k; i++) { const s = 1 - i / k * 0.55, rx = H * 0.3 * s * rng.range(0.85, 1.15), ry = H * rng.range(0.07, 0.1) * s, rz = rx * rng.range(0.7, 1); y += ry * (i ? 1.6 : 1); st.push({ c: [rng.range(-1, 1) * H * 0.06 * (i ? 1 : 0), y, rng.range(-1, 1) * H * 0.06 * (i ? 1 : 0)], r: [rx, ry, rz] }); y += ry * 0.4 }
    const f = (x, y2, z) => { let d = 1e3; for (const s of st) { const e = (Math.hypot((x - s.c[0]) / s.r[0], (y2 - s.c[1]) / s.r[1], (z - s.c[2]) / s.r[2]) - 1) * s.r[1] * 0.9; d = d > 900 ? e : smin(d, e, H * 0.015) } return d + fbm(x / H * 4 + o, y2 / H * 4, z / H * 4, 3) * H * 0.012 }
    const t = st[k - 1], top = t.c[1] + t.r[1]
    return { f, skin: (x, y2, z) => f(x, y2, z) + fbm(x / H * 16 + o, y2 / H * 16, z / H * 16, 2) * H * 0.005, min: [-H * 0.42, 0, -H * 0.42], max: [H * 0.42, top + H * 0.03, H * 0.42], top, crown: [[t.c[0], top, t.c[2]]] }
  },
  bowl(H, rng, o) { // a bowl woven of the plant's own roots, raised on a twisted stalk of them
    const yb = H * rng.range(0.42, 0.6), Rb = H * rng.range(0.24, 0.34), dep = H * rng.range(0.13, 0.2), th = H * 0.03, rp = H * rng.range(0.035, 0.06), tw = rng.range(8, 18) * rng.sign()
    const wall = [], N = 10; for (let i = 0; i <= N; i++) { const t = i / N; wall.push([Rb * (0.3 + 0.7 * Math.sin(t * Math.PI / 2) ** 0.8) * (1 + 0.12 * t * t), yb + dep * t ** 1.3]) }
    const segs = [[[0, 0], [0, yb]], ...wall.slice(1).map((q, i) => [wall[i], q]), [[0, yb + dep * 0.94], [wall[9][0] * 0.97, yb + dep * 0.94]]]
    const seg2 = (r, y, [a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((r - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(r - a[0] - dx * t, y - a[1] - dy * t) }
    const nl = rng.int(4, 7), legs = Array.from({ length: nl }, (_, i) => { const a = i / nl * TAU + o + rng.range(-0.3, 0.3), q = H * rng.range(0.13, 0.24); return [Math.cos(a) * q, Math.sin(a) * q, a] }), seg3 = (x, y, z, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)); seg3.t = t; return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) }, knees = legs.map(([lx, lz]) => [[lx, -H * 0.01, lz], [lx * 0.55, yb * 0.16, lz * 0.55]]), hub = [0, yb * 0.46, 0]
    const f = (x, y, z) => { const r = Math.hypot(x, z); let d = y > yb * 0.4 ? seg2(r, y, segs[0]) - rp : 1e3; if (y < yb * 0.6) for (const [foot, knee] of knees) { const e1 = seg3(x, y, z, foot, knee) - rp * mix(0.35, 0.5, seg3.t), e2 = seg3(x, y, z, knee, hub) - rp * 0.55; d = smin(d, Math.min(e1, e2), rp * 0.6) } for (let i = 1; i < segs.length; i++) d = smin(d, seg2(r, y, segs[i]) - th, th * 0.8); return d + fbm(x / H * 5 + o, y / H * 5, z / H * 5, 2) * H * 0.018 }
    return { f, skin: (x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z), stalk = smooth(yb, yb * 0.9, y); return f(x, y, z) + H * 0.01 * (stalk * Math.abs(Math.sin(a * 6 + y / H * tw)) ** 0.6 + (1 - stalk) * Math.sin(a * 18 + y / H * 60) * Math.sin(a * 18 - y / H * 60)) - H * 0.002 * (r < Rb * 0.25 ? 0 : 1) }, min: [-Rb * 1.3, 0, -Rb * 1.3], max: [Rb * 1.3, yb + dep + th * 2, Rb * 1.3], top: yb + dep * 0.94 + th, crown: [[0, yb + dep * 0.94 + th, 0]], woven: true, yb }
  },
}

/**
 * A flat jointed pad: obovate, narrow where it joins, thick in the middle. Defined as a function so areoles can sit on it exactly:
 * at(s, v, face) -> { p, n } with s across -1..1, v base to tip, face +1 or -1. y is the long axis, x across, z the face.
 */
export function padShape(f, l, w, t) {
  const hw = v => w * 0.5 * Math.sin(Math.PI * Math.min(1, 0.02 + v * 0.98)) ** 0.62 * (0.32 + 0.68 * smooth(0, 0.42, v)), ht = v => t * 0.5 * Math.sin(Math.PI * Math.min(1, 0.02 + v * 0.98)) ** 0.5 * (0.6 + 0.4 * smooth(0, 0.3, v))
  const along = v => (1 - Math.cos(v * Math.PI)) * 0.5 * l
  const pt = (a, v) => add(add(add(f.o, mul(f.y, along(v))), mul(f.x, Math.cos(a) * hw(v))), mul(f.z, Math.sin(a) * ht(v)))
  const at = (s, v, face) => { const a = face > 0 ? Math.acos(clamp(s, -1, 1)) : -Math.acos(clamp(s, -1, 1)), e = 1e-3, p = pt(a, v), n = norm(cross(sub(pt(a + e, v), pt(a - e, v)), sub(pt(a, Math.min(1, v + e)), pt(a, Math.max(0, v - e))))); return { p, n: dot(n, sub(p, add(f.o, mul(f.y, along(v))))) < 0 ? mul(n, -1) : n } }
  return { pt, at, hw, ht, along, f, l }
}
/** A woolly cushion with a few spines; it lights at dusk. */
export function areole(ctx, m, p, n, k, { spines = 3, A = 0, along = 0, phase = 0, glow = 0.8 } = {}) {
  const { pal, rng } = ctx
  turned(m, mad(p, n, -k * 0.3), n, k, [[0.9, 0], [1, 0.35], [0.75, 0.7], [0, 0.85]], { sides: ctx.sides(6), paint: v => m.flex(A, along, phase).skin(0.6, 0.2).ink(pal.nubAt(0.55 + v * 0.45), 0.6 + 0.4 * v).glow(pal.glow2, v * glow * ctx.lit) })
  for (let i = 0; i < spines; i++) { const d = norm(add(n, mul(rng.dir(), 0.7))), L = k * rng.range(2.5, 5.5); turned(m, mad(p, n, k * 0.4), d, k * 0.18, [[1, 0], [0.5, L / k * 3], [0, L / (k * 0.18)]], { sides: 3, paint: v => m.flex(A, along, phase).skin(0.3, 0.6).ink(pal.threadAt(0.3 + v * 0.7)).glow() }) }
}
/** One pad with its areoles. bind: the sway of the stem it sits on. Returns the shape for children. */
export function pad(ctx, m, f, l, w, t, { bind = [0, 0], rows = 6, tone = 0, spines = 3 } = {}) {
  const { pal } = ctx, S = padShape(f, l, w, t), from = m.n
  const mid = (s, v) => add(add(f.o, mul(f.y, S.along(v))), mul(f.x, s * S.hw(v)))
  m.root(f.o, f.y, false); m.held = true; m.bind(bind[0], bind[1])
  surface(m, ctx.k(30, 12), ctx.k(18, 8), (u, v) => S.pt(u * TAU, v), { loop: true, paint: (u, v, p) => { const c = Math.cos(u * TAU), rim = Math.abs(c) ** 6; m.root(mid(c, v), f.y, false).flex(0).skin(0.35, 0.35).ink(ctx.mark(pal.stemAt(clamp(0.35 + tone + v * 0.35 + rim * 0.2)), p, 0.5), 0.55 + 0.45 * smooth(0, 0.3, v)).glow(pal.glow, rim * smooth(0.6, 1, v) * 0.15 * ctx.lit) } })
  // Areoles on a diamond lattice over both faces and round the rim.
  for (const face of [1, -1]) for (let j = 1; j < rows; j++) { const v = j / rows * 0.94 + 0.03, cols = Math.max(1, Math.round(S.hw(v) / (l / rows) * 1.6)); for (let i = 0; i <= cols; i++) { const s = (i + (j % 2) * 0.5) / (cols + 0.5) * 2 - 1 + 0.5 / (cols + 0.5); if (Math.abs(s) > 0.93) continue; const q = S.at(s, v, face); m.root(mid(s, v), f.y, false); areole(ctx, m, q.p, q.n, l * 0.022, { spines, glow: 0.45 }) } }
  m.held = false; m.markRole(from, ROLE.STEM); return S
}
/** A ribbed rope stem along pts, areoles on its ribs. free(t) 0..1: how much each part may swing. */
export function rope(ctx, m, pts, r, { ribs = 4, bind = [0, 0], A = 0, phase = 0, free = () => 0, tone = 0 } = {}) {
  const { pal } = ctx, fs = frames(pts), n = fs.length - 1, from = m.n
  m.root(pts[0], fs[0].y, false); m.held = true; m.bind(bind[0], bind[1])
  tube(m, fs, { sides: ctx.sides(ribs * 4), cap: 'round', radius: t => r * (1 - t * 0.35) * (1 + 0.5 * Math.exp(-t * 30)), section: a => 1 - 0.22 * Math.abs(Math.sin(a * ribs / 2)) ** 1.5, paint: (t, a, p) => { const f = fs[Math.round(t * n)], crest = Math.abs(Math.cos(a * ribs / 2)) ** 4; m.root(f.o, f.y, false).flex(A, free(t), phase).skin(0.35, 0.4).ink(ctx.mark(pal.stemAt(clamp(0.3 + tone + t * 0.4)).map(k => k * (0.7 + 0.35 * crest)), p, t), 0.6 + 0.4 * crest).glow() } })
  const step = Math.max(2, Math.round(n / (fs.length_ / (r * 3.2))))
  for (let i = 2; i < n; i += step) for (let k = 0; k < ribs; k++) { const f = fs[i], a = k / ribs * TAU + i * 0.3, d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))); m.root(f.o, f.y, false); areole(ctx, m, mad(f.o, d, r * (1 - i / n * 0.35)), d, r * 0.32, { spines: 2, A, along: free(f.t), phase, glow: 0.55 }) }
  m.held = false; m.markRole(from, ROLE.STEM)
}
/** A petal along a curve that leaves `base` at angle phi0 from the axis and curls by `curl`; cup bends it across. */
function petal(ctx, m, base, axis, out, L, W, phi0, curl, cup, ink, glow, flex) {
  const side = norm(cross(axis, out)), N = ctx.k(12, 6), pts = []; let p = base
  for (let i = 0; i <= N; i++) { const t = i / N, phi = phi0 + curl * t * t; pts.push(p); p = add(p, mul(add(mul(axis, Math.cos(phi)), mul(out, Math.sin(phi))), L / N)) }
  surface(m, ctx.k(6, 4), N, (u, v) => { const x = (u - 0.5) * 2, i = Math.round(v * N), q = pts[i], d = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])), nn = cross(side, d), w = W * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)) ** 0.7 * (0.35 + 0.65 * v ** 0.5); return add(add(q, mul(side, x * w)), mul(nn, x * x * w * cup)) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2; flex(v); m.skin(0.85, 0.5, 0.15).ink(ink(v, x), 0.55 + 0.45 * v).glow(glow.c, glow.k(v, x) * ctx.lit) } })
}
/** The night flower: a long scaled tube, recurved outer tepals, a cup of broad inner ones, a mass of stamens and a star of a stigma. */
export function nightFlower(ctx, m, p, d, R, phase) {
  const { pal, rng } = ctx, tubeL = R * rng.range(0.9, 1.5), N = 12, pts = []; let q = p, e = d
  for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, tubeL / N); e = steer(e, [0, 1, 0], 0.08) }
  const top = pts[N], axis = e, x0 = perp(axis), z0 = cross(axis, x0), A = R * 0.25
  m.root(p, d); m.held = true
  tube(m, pts, { sides: ctx.sides(12), cap: 'none', radius: t => R * (0.11 + 0.17 * t ** 2.5), paint: t => m.flex(A, t * 0.3, phase).skin(0.5, 0.4).ink(pal.backAt(0.1 + t * 0.4), 0.6 + 0.4 * t).glow() })
  for (let i = 0; i < ctx.count(14) + 4; i++) { const t = 0.15 + 0.8 * i / 18, j = Math.round(t * N), a = i * 2.39996, o = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), r = R * (0.11 + 0.17 * t ** 2.5); turned(m, mad(pts[j], o, r * 0.8), norm(add(o, mul(axis, 1.4))), R * 0.035, [[1, 0], [0.6, 2], [0, 4]], { sides: 3, paint: v => m.flex(A, t * 0.3, phase).ink(pal.backAt(0.3 + v * 0.4)).glow() }); turned(m, mad(pts[j], o, r), norm(add(o, axis)), R * 0.006, [[1, 0], [0, 50]], { sides: 3, paint: v => m.flex(A, t * 0.3, phase).ink(pal.threadAt(v)).glow() }) }
  const ring = (n, L, W, phi0, curl, cup, ink, glow, r0, rot) => { for (let i = 0; i < n; i++) { const a = (i + rot) / n * TAU, out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); petal(ctx, m, mad(top, out, r0), axis, out, L * rng.range(0.9, 1.08), W, phi0 + rng.range(-0.08, 0.08), curl, cup, ink, glow, v => m.flex(A, 0.3 + v * 0.7, phase + a / TAU * 0.1)) } }
  ring(rng.int(14, 22), R * 1.05, R * 0.075, 1.4, 1.35, -0.2, (v, x) => pal.backAt(clamp(0.25 + v * 0.55)), { c: pal.glow, k: (v, x) => smooth(0.85, 1, x) * 0.3 }, R * 0.26, 0)
  ring(rng.int(12, 18), R * 0.95, R * 0.24, 1.05, 0.5, 0.3, (v, x) => pal.discAt(clamp(0.45 + v * 0.55)), { c: pal.glow, k: (v, x) => (1 - v) ** 2 * 0.5 + smooth(0.9, 1, x) * 0.2 }, R * 0.22, 0.5)
  ring(rng.int(10, 15), R * 0.82, R * 0.22, 0.8, 0.45, 0.35, (v, x) => pal.discAt(clamp(0.6 + v * 0.4)), { c: pal.glow, k: (v, x) => (1 - v) ** 2 * 0.6 }, R * 0.16, 0.25)
  for (let i = 0, n = ctx.count(150) + 20; i < n; i++) { const a = i * 2.39996, r0 = R * rng.range(0.04, 0.16), out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), L = R * rng.range(0.4, 0.62), dd = norm(add(axis, mul(out, rng.range(0.3, 0.7)))); turned(m, mad(top, out, r0), dd, R * 0.006, [[1, 0], [0.8, L / (R * 0.012)], [2.6, L / (R * 0.006)], [2.4, L / (R * 0.006) + 3], [0, L / (R * 0.006) + 5]], { sides: 3, bend: v => mul(axis, -v * v * L * 0.15), paint: v => m.flex(A, 0.35 + v * 0.3, phase).skin(0.6, 0.5).ink(v > 0.9 ? pal.tip : pal.threadAt(0.2 + v * 0.7)).glow(pal.glow2, v > 0.9 ? 0.85 * ctx.lit : 0) }) }
  const sty = [top, mad(top, axis, R * 0.35), mad(mad(top, axis, R * 0.72), x0, R * 0.04)]
  tube(m, sty, { sides: ctx.sides(7), radius: t => R * 0.022 * (1 - t * 0.3), paint: t => m.flex(A, 0.35 + t * 0.3, phase).skin(0.5, 0.6).ink(pal.discAt(0.7 + t * 0.3)).glow(pal.glow, t * 0.4 * ctx.lit) })
  for (let i = 0, n = rng.int(10, 16); i < n; i++) { const a = i / n * TAU, out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); turned(m, sty[2], norm(add(out, mul(axis, 0.5))), R * 0.016, PROFILES.club, { sides: 5, paint: v => m.flex(A, 0.66, phase).skin(0.6, 0.7).ink(pal.tip).glow(pal.glow2, 0.8 * ctx.lit) }) }
  // The throat glows: a lit cup at the bottom of the flower.
  turned(m, mad(top, axis, -R * 0.05), axis, R * 0.2, [[0.5, 0], [1, 0.4], [1.1, 0.7], [0, 0.72]], { sides: ctx.sides(12), paint: v => m.flex(A, 0.3, phase).skin(0.7, 0.6).ink(pal.throat).glow(pal.glow, (0.5 + 0.4 * v) * ctx.lit) })
  m.held = false
}
/** A closed bud, scaled like a pine cone, tipped with the tepals it has not opened yet. */
export function nightBud(ctx, m, p, d, R, phase) {
  const { pal } = ctx, L = R * 1.8; m.root(p, d); m.held = true
  turned(m, p, d, R * 0.25, [[0.45, 0], [0.5, 2], [0.9, 3.6], [1.25, 5], [1, 6.2], [0.4, 7], [0, 7.3]], { sides: ctx.sides(12), section: (a, v) => 1 + 0.08 * Math.abs(Math.sin(a * 5 + v * 12)), paint: v => m.flex(R * 0.2, v * 0.5, phase).skin(0.5, 0.4).ink(v > 0.7 ? pal.backAt(0.5 + v * 0.4) : pal.stemAt(0.5 + v * 0.3), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.8, 1, v) * 0.3 * ctx.lit) })
  for (let i = 0; i < 12; i++) { const a = i * 2.39996, v = 0.25 + i / 12 * 0.5, x = perp(d), o = add(mul(x, Math.cos(a)), mul(cross(d, x), Math.sin(a))); turned(m, add(mad(p, d, L * v * 1.02), mul(o, R * 0.25 * (0.6 + v * 0.6))), norm(add(o, mul(d, 1.5))), R * 0.05, [[1, 0], [0.5, 2], [0, 3.5]], { sides: 3, paint: () => m.flex(R * 0.2, v * 0.5, phase).ink(pal.backAt(0.4)).glow() }) }
  m.held = false
}
