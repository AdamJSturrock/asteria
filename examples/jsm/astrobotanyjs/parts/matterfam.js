// Shared helpers and organs for team matterfam: bubbles, iridescent skins, prisms, foam, lava and rime.
import { clamp, frame, len, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { deepRoots, ROOTS } from './roots.js'

export const UP = [0, 1, 0]

/**
 * The plant's roots, re-pivoted on the soil: the whole net puffs up from the ground as one when the plant breathes, instead
 * of each stretch beating on its own and pulling away from the next. Stilts lean on the trunk, so they stand still.
 * label and share let a body with several feet (an arch, a ring) root at each with its own pattern.
 */
export function groundRoots(ctx, m, sk, { label = 'roots', share = 1 } = {}) {
  const from = m.n, c = ctx.fork(label), kind = ctx.genome.roots
  m.at().flex(0).glow(); ROOTS[kind]({ ...c, g: { ...ctx.g, rootCount: Math.max(2, Math.round((ctx.g.rootCount ?? 6) * share)) } }, m, sk)
  if (ctx.g.deep) deepRoots(ctx.fork('deep' + label), m.at().flex(0).glow(), sk)
  const R = m.rootA, P = m.posA, still = kind === 'stilts'
  for (let i = from; i < m.n; i++) { const j = i * 7; R[j] = P[i * 3]; R[j + 1] = still ? P[i * 3 + 1] : 0; R[j + 2] = P[i * 3 + 2]; R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0 }
  // Where they lie, for anything that must keep clear of them.
  const pts = []; for (let i = from; i < m.n; i += 3) pts.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])
  return pts
}

/** Minimal skeleton foot so stock.roots() can anchor custom-built bodies. */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: [p[0], p[1] + Math.max(0.02, r), p[2]], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]
export const outDir = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/** Right-handed orthonormal frame safe against degenerate or parallel hints. */
export function safeFrame(o, y = UP, hint = null) {
  const yl = len(y), yy = yl > 1e-6 ? mul(y, 1 / yl) : UP
  return frame(o, yy, hint)
}

/** Drop near-duplicate consecutive points so tube() and frames() never divide by zero. */
export function cleanPath(pts, eps = 1e-5) {
  const out = []
  for (const p of pts) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1], p[2] - out[out.length - 1][2]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + eps * 10, out[0][2]])
  return out
}

/** Distance from point p to the segment a-b. */
export function segDist(p, a, b) {
  const ab = sub(b, a), l2 = Math.max(1e-12, ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2])
  const t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2)
  return len(sub(p, mad(a, ab, t)))
}

/** Clearance from p to the surface of a skeleton's limbs, skipping any in `skip`. */
export function limbGap(p, limbs, skip = []) {
  let d = 1e9
  for (const l of limbs) if (!skip.includes(l)) for (let k = 1; k < l.nodes.length; k++) d = Math.min(d, segDist(p, l.nodes[k - 1].p, l.nodes[k].p) - Math.max(l.nodes[k - 1].r, l.nodes[k].r))
  return d
}

/**
 * How far something can hang straight down from p before it would brush a limb. The first `skip` metres are not tested,
 * and neither is any limb stretch that passes within `own` of p (the one it hangs from).
 */
export function freeDrop(limbs, p, L, skip, pad, own = 0) {
  const n = 28, segs = []
  for (const l of limbs) for (let k = 1; k < l.nodes.length; k++) { const a = l.nodes[k - 1], b = l.nodes[k]; if (segDist(p, a.p, b.p) >= own) segs.push([a.p, b.p, Math.max(a.r, b.r) * 1.15]) }
  for (let i = 1; i <= n; i++) {
    const y = L * i / n
    if (y < skip) continue
    const q = [p[0], p[1] - y, p[2]], need = pad(y)
    for (const [a, b, r] of segs) if (segDist(q, a, b) - r < need) return Math.max(0, y - need * 1.5)
  }
  return L
}

/** Sample point and unit tangent along a polyline at t in 0..1. */
export function atPath(pts, t) {
  const n = pts.length - 1
  if (n <= 0) return { p: pts[0] ?? [0, 0, 0], d: UP }
  const f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i
  const p = lerp(pts[i], pts[i + 1], u)
  const d0 = sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i)])
  const dl = len(d0)
  return { p, d: dl > 1e-6 ? mul(d0, 1 / dl) : UP }
}

/** Assign one world-space pivot and axis to every vertex fn() writes. part: 0 stem, 1 part. */
export function holdPivot(m, p, axis, fn, part = 1) {
  const from = m.n, a = len(axis) > 1e-6 ? norm(axis) : UP
  fn()
  const R = m.rootA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = p[0]; R[j + 1] = p[1]; R[j + 2] = p[2]
    R[j + 3] = a[0]; R[j + 4] = a[1]; R[j + 5] = a[2]; R[j + 6] = part
  }
}

/** Stone and crystal: everything fn() writes stays exactly where it is (only the wind carries it, with the stem it sits on). */
export function rigid(m, fn) {
  const from = m.n; fn()
  const R = m.rootA, P = m.posA
  for (let i = from; i < m.n; i++) { const j = i * 7; R[j] = P[i * 3]; R[j + 1] = P[i * 3 + 1]; R[j + 2] = P[i * 3 + 2]; R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0 }
}

/**
 * Noise can carve tiny islands off an implicit body. Drop every piece of the triangles written since `tri` that has fewer
 * than `least` vertices, and park its vertices on the body so nothing is left loose.
 */
export function dropSpecks(m, from, tri, least = 40) {
  const up = new Int32Array(m.n - from).map((_, i) => i), find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }
  const L = m.solid
  for (let t = tri; t < L.length; t += 3) { const a = find(L[t] - from), b = find(L[t + 1] - from), c = find(L[t + 2] - from); up[a] = c; up[b] = c }
  const size = new Map(); for (let i = 0; i < up.length; i++) { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1) }
  let big = -1, most = 0; for (const [r, k] of size) if (k > most) { most = k; big = r }
  if (big < 0) return
  const keep = []; for (let t = tri; t < L.length; t += 3) if (size.get(find(L[t] - from)) >= least) keep.push(L[t], L[t + 1], L[t + 2])
  L.length = tri; for (const v of keep) L.push(v)
  const home = up.findIndex((_, i) => find(i) === big) + from
  for (let i = 0; i < up.length; i++) if (size.get(find(i)) < least) for (let k = 0; k < 3; k++) m.posA[(from + i) * 3 + k] = m.posA[home * 3 + k]
}

/** Cyclic iridescent OKLab ramp derived from the plant's palette, cheap to query per vertex. */
export function iridRamp(ctx, key = 'irid', spread = 120) {
  return ctx.once(key, r => {
    const p = ctx.pal, s = r.sign(), a0 = r.range(-20, 20)
    const c0 = tune(p.disc, 0.02, 1.35, a0 - spread * 0.65 * s)
    const c1 = tune(p.rim, 0.04, 1.25, a0)
    const c2 = tune(p.glow, 0.02, 1.2, a0 + spread * 0.55 * s)
    const c3 = tune(p.glow2, 0.03, 1.2, a0 + spread * 1.15 * s)
    const c4 = tune(p.disc, -0.02, 1.3, a0 + spread * 1.7 * s)
    const fn = ramp([c0, c1, c2, c3, c4, c0])
    return x => fn(((x % 1) + 1) % 1)
  })
}

/**
 * One tension-sculpted translucent bubble with a contact dimple at its foot and optional lit core resting on its floor.
 * core: 'none' | 'wisp' | 'pearls' | 'yolk'. Set m.bind() before calling.
 * It grows from `seat` (default: its own foot), so it swells away from what it sits on. stem: true makes it a breathing
 * body that swells and throbs but never beats; otherwise it is a part that beats and closes for winter.
 * Everything inside shares the shell's pivot and touches its floor, so nothing floats loose in the jelly.
 * Returns the world point of its foot and of its crown.
 */
export function bubble(ctx, m, p, r, dir, {
  tone = 0.5, soft = 0.91, pearl = 0.75, dent = 0.14, stretch = 1.04,
  seed = 0, glow = 0.18, core = 'none', seat = null, stem = false, phase = 0, sway = 0.05, spec = null,
} = {}) {
  const { pal, rng } = ctx, f = safeFrame(p, dir), rel = r / Math.max(0.1, ctx.height)
  const nu = ctx.k(rel > 0.08 ? 30 : rel > 0.035 ? 18 : 11, 7)
  const nv = ctx.k(rel > 0.08 ? 18 : rel > 0.035 ? 11 : 7, 5)
  const rainbow = spec ?? iridRamp(ctx, 'bubble-irid', 110), foot = (1 - dent) * stretch
  m.at(f, r).anchor(seat ?? mad(p, f.y, -r * foot), f.y); m.part = stem ? 0 : 1
  const inner = (sw, along, ph) => m.flex(sw, along, ph)
  // What glows inside is drawn first so it sits cleanly behind the glass, and it rests on the floor at the foot.
  if (core === 'yolk') {
    const cr = rng.range(0.24, 0.36)
    turned(m, [0, -foot, 0], UP, cr, PROFILES.ball, {
      sides: ctx.sides(8),
      paint: v => inner(sway, 0.04 + 0.1 * v, phase).skin(0.65, 0.85, 0.2).ink(pal.tip).glow(pal.glow2, (0.75 + 0.25 * v) * ctx.lit),
    })
  } else if (core === 'pearls') {
    // A little helix of pearls stacked from the floor, each resting on the one below.
    let at = [0, -foot, 0], pr = rng.range(0.13, 0.18)
    const k = Math.max(2, ctx.count(rng.int(4, 7)))
    for (let i = 0; i < k && at[1] + pr * 2 < 0.62; i++) {
      const a = i * 2.1 + seed, lean = norm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55])
      turned(m, at, lean, pr, PROFILES.ball, {
        sides: ctx.sides(7),
        paint: v => inner(sway, 0.05 + 0.1 * (i + v) / k, phase).skin(0.7, 0.9, 0.3).ink(i % 2 ? pal.tip : pal.rim).glow(i % 2 ? pal.glow2 : pal.glow, (0.7 + 0.3 * v) * ctx.lit),
      })
      at = mad(at, lean, pr * 1.75); pr *= rng.range(0.78, 0.92)
    }
  } else if (core === 'wisp') {
    // A glowing helix sprung from the floor, fine as a hair where it leaves it.
    const n = ctx.k(16, 8), turns = rng.range(1.6, 2.6)
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, a = seed * 3 + t * turns * TAU, q = 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.8
      return [Math.cos(a) * q, mix(-foot, 0.5, t), Math.sin(a) * q]
    })
    tube(m, cleanPath(pts), {
      keepRoot: true, sides: ctx.sides(6), cap: 'round',
      radius: t => mix(0.004, 0.1, smooth(0, 0.25, t)) * (0.8 + 0.4 * t),
      paint: t => inner(sway, 0.05 + 0.15 * t, phase).skin(0.7, 0.85, 0.2).ink(pal.discAt(0.35 + 0.6 * t)).glow(t > 0.55 ? pal.glow2 : pal.glow, (0.55 + 0.45 * t) * ctx.lit),
    })
  }
  // Outer translucent soap/vesicle wall with subtle tension ripples and the contact dimple at its foot.
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const dip = dent * Math.exp(-(b * b) * 7)
    const wob = 1 - dip + 0.024 * Math.sin(a * 4 + seed * 3) * sb + 0.015 * Math.cos(b * 5 + seed * 5) * sb
    return [Math.cos(a) * sb * wob, -Math.cos(b) * wob * stretch, Math.sin(a) * sb * wob]
  }, {
    loop: true, glass: true,
    paint: (u, v, q) => {
      const n = fbm(q[0] * 1.9 + seed, q[1] * 1.9, q[2] * 1.9, 2)
      const band = rainbow(u * 0.7 + v * 1.15 + n * 0.45 + seed * 0.31)
      const base = pal.discAt(clamp(tone + v * 0.3 + n * 0.25))
      const col = mixc(base, band, 0.48 * pearl)
      const rim = Math.sin(Math.PI * v) ** 0.6 * (0.5 + 0.5 * Math.cos(u * TAU * 3 + n * 4))
      m.flex(sway, v, phase).skin(clamp(soft - rim * 0.06, 0.45, 0.96), 1, pearl).ink(col, 1).glow(core !== 'none' ? pal.glow : pal.glow2, clamp(glow * (0.35 + 0.65 * smooth(0.55, 1, v) + (core !== 'none' ? 0.3 : 0))) * ctx.lit)
    },
  })
  const out = { foot: m.world([0, -foot, 0]), crown: m.world([0, stretch, 0]) }
  m.at()
  return out
}

/**
 * A crisp faceted crystal prism along +y of frame f (base at origin, radius r, length L).
 * Every facet is flat-shaded with strictly outward normals so specular highlights snap cleanly.
 */
export function crystalPrism(ctx, m, f, r, L, {
  sides = 6, point = 0.28, taper = 0.94, glass = false, soft = 0.55, pearl = 0.85,
  glowBase = 0.65, glowTip = 0.35, colorA = null, colorB = null, seed = 0, flex = 0, phase = 0,
} = {}) {
  const { pal, rng } = ctx, n = Math.max(4, Math.round(sides)), tipH = clamp(point, 0.14, 0.48) * L, hs = Math.max(L * 0.25, L - tipH)
  const ang = Array.from({ length: n }, (_, i) => (i + rng.range(-0.08, 0.08)) / n * TAU)
  const rad = Array.from({ length: n }, () => rng.range(0.84, 1.16))
  const apex = [rng.range(-0.1, 0.1) * r, L, rng.range(-0.1, 0.1) * r]
  const corner = (i, y) => { const j = i % n, k = mix(1, taper, y / Math.max(1e-5, hs)) * rad[j] * r; return [Math.cos(ang[j]) * k, y, Math.sin(ang[j]) * k] }
  const cA = colorA ?? pal.throat, cB = colorB ?? pal.rim
  const nv = ctx.k(4, 2)
  m.at(f, 1)
  const paint = (u, y, i, cap) => {
    const t = clamp(y / Math.max(1e-5, L)), edge = smooth(0.32, 0.5, Math.abs(u - 0.5))
    const shade = 0.84 + 0.16 * Math.sin(i * 1.9 + seed)
    const c = mixc(tint(mixc(cA, cB, t ** 0.8), shade), pal.tip, edge * 0.28 + (cap ? 0.18 * t : 0))
    const g = mix(glowBase, glowTip, t) + edge * 0.22 + (cap ? 0.25 * t * t : 0)
    m.flex(flex, t, phase).skin(soft, 1, pearl).ink(c, 0.72 + 0.28 * t).glow(t > 0.6 ? pal.glow2 : pal.glow, clamp(g) * ctx.lit)
  }
  for (let i = 0; i < n; i++) {
    surface(m, 2, nv, (u, v) => {
      const y = v * hs, a = corner(i, y), b = corner(i + 1, y)
      return [mix(a[0], b[0], u), y, mix(a[2], b[2], u)]
    }, { glass, paint: (u, v) => paint(u, v * hs, i, false) })
    surface(m, 2, 2, (u, v) => {
      const a = corner(i, hs), b = corner(i + 1, hs), e = [mix(a[0], b[0], u), hs, mix(a[2], b[2], u)]
      return [mix(e[0], apex[0], v), mix(hs, L, v), mix(e[2], apex[2], v)]
    }, { glass, paint: (u, v) => paint(mix(u, 0.5, v), mix(hs, L, v), i, true) })
  }
  m.at()
}

/**
 * A fleshy ribbed cup that seats a bubble or organ on rock or bark, closed all round (it rolls over at the lip and has a
 * floor), sunk a little into what it sits on. Its pivot is `seat`, shared with what it holds, so the two move as one.
 */
export function collar(ctx, m, seat, dir, r, col, { sides = 10, gloss = 0.5, soft = 0.35, glow = 0, stem = false, lip = 0.66 } = {}) {
  const prof = [[0, -0.5], [0.78, -0.46], [1.06, -0.08], [1.16, lip * 0.45], [1.1, lip * 0.85], [0.95, lip], [0.8, lip * 0.85], [0.62, lip * 0.45], [0.3, 0.14], [0, 0.1]]
  m.at(safeFrame(seat, dir), 1); m.part = stem ? 0 : 1
  turned(m, [0, 0, 0], UP, r, prof, {
    sides: ctx.sides(sides), section: t => 1 + 0.08 * Math.cos(t * 5),
    paint: v => { const h = 1 - Math.abs(v - 0.55) * 1.6; m.flex(0).skin(soft, gloss).ink(tint(col, 0.7 + 0.35 * h), 0.6 + 0.4 * h).glow(ctx.pal.glow, glow * clamp(h) * ctx.lit) },
  })
  m.at()
}

/** A translucent glass tube along a path, since core tube() always writes solid or thin. */
export function glassTube(m, path, { radius = () => 0.04, sides = 8, section = null, flat = 1, twist = 0, paint, cap = 'round', keepRoot = false } = {}) {
  const fs = path[0].o ? path : frames(cleanPath(path))
  if (!m.held && !keepRoot) m.root(fs[0].o, fs[0].y)
  const R = fs.map(f => radius(f.t)), rows = fs.map((f, i) => ({ f, r: R[i], t: f.t }))
  if (cap === 'round') {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    if (r > 1e-5) for (const [d, k] of [[0.55, 0.83], [0.9, 0.44], [1, 0]]) rows.push({ f: { ...e, o: mad(e.o, e.y, r * d) }, r: r * k, t: 1 })
  } else if (cap === 'point') {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    rows.push({ f: { ...e, o: mad(e.o, e.y, r * 2) }, r: 0, t: 1 })
  }
  const nv = rows.length - 1
  return surface(m, sides, nv, (u, v) => {
    const { f, r, t } = rows[Math.round(v * nv)], a = u * TAU + twist * t, k = r * (section ? section(u * TAU, t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, glass: true, paint: paint && ((u, v, p, n) => paint(rows[Math.round(v * nv)].t, u * TAU, p, n)) })
}
