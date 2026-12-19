// Parts for team exotic: impossible geometry grown as living, glowing plants.
import { add, clamp, cross, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU, toWorld } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { arm } from './arms.js'
import { leaf } from './leaves.js'

const UP = [0, 1, 0]
const INV_PHI = (Math.sqrt(5) - 1) / 2

/** Minimal foot skeleton so custom builds can call stock.roots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, r, 0]), r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** The same path through n + 1 evenly spaced points, so a stem's rings can find their pivots by count. */
export function even(pts, n = pts.length - 1) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = L.at(-1) * i / n; while (j < pts.length - 2 && L[j + 1] < d) j++
    out.push(lerp(pts[j], pts[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}
/** A world point in the local units of frame f drawn at scale k. */
export const toLocal = (f, w, k = 1) => { const d = sub(w, f.o); return [dot(d, f.x) / k, dot(d, f.y) / k, dot(d, f.z) / k] }
/** Make everything written since vertex `from` a stem round the path pts: each vertex swells about the nearest point of the
 *  path and bends with the plant, never beating. For threads and tendrils that pass through other stems. */
export function stemmed(m, from, pts) {
  for (let i = from; i < m.n; i++) {
    const x = m.posA[i * 3], y = m.posA[i * 3 + 1], z = m.posA[i * 3 + 2]; let best = pts[0], bd = Infinity
    for (const p of pts) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; best = p } }
    m.rootA.set([best[0], best[1], best[2], 0, 1, 0, 0], i * 7)
  }
}
/** Close every open ring left in the solid triangles written since index t0 (the ends of tubes) with a fan, so no edge of a
 *  one-sided surface is left to see through. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1) }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b) }
  const P = m.posA, done = new Set(), end = L.length
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start; while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length); let n = [0, 0, 0]
    for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length], u = [0, 1, 2].map(k => P[p * 3 + k] - c[k]), v = [0, 1, 2].map(k => P[q * 3 + k] - c[k]); n = add(n, cross(v, u)) }
    if (len(n) < 1e-12) continue // a point cap or pole: its ring has no width to close
    n = norm(n); const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['posA', 3], ['norA', 3], ['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) if (A !== 'posA' && A !== 'norA') m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
  return L.length - end
}
/** Profile with its foot closed in a short cone, for a part that grows out of a surface rather than standing on it. */
export const rooted = (p, d = 0.25) => [[0, -d], ...p]

/**
 * Seamless closed tube round a loop of points (no seam, holonomy-corrected frames).
 * pts: N distinct loop points (without repeating pts[0]). twist: integer full turns so sections still meet.
 */
export function closedTube(m, pts, { radius = () => 0.04, sides = 10, section, flat = 1, twist = 0, paint, thin = false, glass = false, keepRoot = false } = {}) {
  const N = pts.length; if (N < 4) return
  const T = new Array(N)
  for (let i = 0; i < N; i++) {
    const d = sub(pts[(i + 1) % N], pts[(i - 1 + N) % N])
    T[i] = len(d) > 1e-8 ? norm(d) : [0, 1, 0]
  }
  let x = perp(T[0]), prev = T[0], total = 0
  const fs = [{ o: pts[0], x, y: T[0], z: cross(x, T[0]), t: 0 }], cum = [0]
  for (let i = 1; i <= N; i++) {
    const p = pts[i % N], y = T[i % N]
    cum.push(total += dist(p, pts[(i - 1) % N]))
    const ax = cross(prev, y), s = len(ax)
    if (s > 1e-6) x = rotate(x, mul(ax, 1 / s), Math.atan2(s, clamp(dot(prev, y), -1, 1)))
    x = norm(sub(x, mul(y, dot(x, y))))
    fs.push({ o: p, x, y, z: cross(x, y), t: 0 }); prev = y
  }
  for (let i = 0; i <= N; i++) fs[i].t = total > 1e-9 ? cum[i] / total : i / N
  const err = Math.atan2(dot(fs[N].x, fs[0].z), dot(fs[N].x, fs[0].x))
  const full = err + Math.round(twist) * TAU
  for (let i = 0; i <= N; i++) {
    const nx = rotate(fs[i].x, fs[i].y, full * fs[i].t)
    fs[i].x = nx; fs[i].z = cross(nx, fs[i].y)
  }
  if (!m.held && !keepRoot) m.root(pts[0], fs[0].y)
  const R = fs.map(f => Math.max(1e-5, radius(f.t))), list = glass ? m.clear : thin ? m.veil : m.solid, from = list.length
  const base = surface(m, sides, N, (u, v) => {
    const j = Math.round(v * N), f = fs[j], a = u * TAU, k = R[j] * (section ? section(a, f.t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, thin, glass, paint: paint && ((u, v, p, n) => { const f = fs[Math.round(v * N)]; paint(f.t, u * TAU, p, n, f.o) }) })
  // The last ring lies on the first: weld them so the loop has no seam.
  const last = base + N * sides
  for (let i = from; i < list.length; i++) if (list[i] >= last) list[i] -= N * sides
  return base
}

/** A curved sepal calyx dressing the joint where a stalk meets a bloom, pod or horizon. stem: sepals are stems round their
 *  midribs, for a calyx on the ground that must not beat against what lies there. */
export function calyx(ctx, m, f, R, { n = 6, len: L = 1, width = 0.28, flare = 0.75, dark = 0.7, glow = 0.15, phase = 0, stem = false, pivot, fit } = {}) {
  const { pal } = ctx; m.at(f, R); if (pivot) m.anchor(pivot[0], pivot[1])
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a)
    const at = (s, v) => {
      const w = width * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.92)) ** 0.75 * (1 - v * 0.25)
      const r = 0.14 + v * L * flare + v * v * L * 0.22, y = v * L * (0.95 - flare * 0.45) - v * v * L * 0.28
      const cup = s * s * w * 0.35
      return [ca * (r - cup) - sa * s * w, y + cup * 0.4, sa * (r - cup) + ca * s * w]
    }
    surface(m, ctx.k(6, 4), ctx.k(10, 5), (u, v) => at((u - 0.5) * 2, v), {
      thin: true, paint: (u, v) => {
        const edge = Math.abs(u - 0.5) * 2, c = pal.stemAt(clamp(0.12 + v * 0.55)).map(x => x * dark)
        if (stem) m.root(at(0, v), UP, false)
        if (fit) { const [amp, al, ph] = fit(m.world(at((u - 0.5) * 2, v))); m.flex(amp / R, al, ph) } else m.flex(L * 0.12, v, phase + a / TAU)
        m.skin(0.45, 0.5).ink(c, 0.55 + 0.45 * v).glow(pal.glow, smooth(0.82, 1, edge) * glow * ctx.lit)
      },
    })
  }
  m.at()
}

/**
 * Holebloom organ: black horizon sphere, blazing photon ring, gravitationally lensed halo, flat spiral accretion disc and
 * petals, clots carried in the disc, seed-moons slung out of it on lit threads, optional jets from the pole.
 * f.o is the middle of the horizon; the stalk enters it from below along -f.y. o.neck: the stalk's radius there.
 * o.toward: a world point the disc streams towards (a companion bloom), ending short of it.
 */
export function holeHead(ctx, m, f, R, o) {
  const { rng, pal, lit } = ctx, rh = o.horizon, rp = rh * 1.15, ph0 = o.phase ?? rng.next(), seed = rng.range(0, 99), swirl = o.swirl, arms = o.arms
  // One body that pivots where the stalk enters the horizon. Each piece takes its place in the beat and the swing from how far
  // it lies from that point, so wherever two pieces touch they move as one.
  const B = mad(f.o, f.y, -R * rh), amp = 0.1, al = p => clamp(Math.hypot(p[0], p[1] + rh, p[2]) / 1.25)
  const fx = (p, ph = ph0) => m.flex(amp, al(p), ph), hold = () => m.at(f, R).anchor(B, f.y)

  // A dark cup of sepals sheathes the top of the stalk and opens under the disc, clear of the horizon, so the disc rests on it.
  const nS = o.sepals ?? 6, neck = clamp((o.neck ?? R * 0.03) / R, 0.01, 0.08), y0 = -rh - neck * 2.5
  hold()
  for (let i = 0; i < nS; i++) {
    const a0 = i / nS * TAU + seed, reach = rng.range(0.5, 0.6)
    surface(m, ctx.k(6, 4), ctx.k(12, 6), (u, v) => {
      const s = (u - 0.5) * 2, r = mix(neck * 1.2, reach, v ** 0.65), y = mix(y0, -0.014, v ** 1.7) + s * s * 0.02 * v
      const a = a0 + s * (TAU / nS) * (0.62 - 0.2 * v) * Math.sin(Math.PI * mix(0.5, 1, v)) ** 0.55
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      thin: true, paint: (u, v, p) => {
        const edge = Math.abs(u - 0.5) * 2, c = pal.stemAt(clamp(0.1 + v * 0.55)).map(x => x * 0.32)
        fx(p).skin(0.45, 0.5).ink(c, 0.55 + 0.45 * v).glow(pal.glow, smooth(0.8, 1, edge) * 0.22 * lit)
      },
    })
  }
  // Perfect matte black sphere that reflects nothing.
  surface(m, ctx.k(38, 16), ctx.k(22, 10), (u, v) => {
    const a = u * TAU, b = v * Math.PI
    return [Math.cos(a) * Math.sin(b) * rh, -Math.cos(b) * rh, Math.sin(a) * Math.sin(b) * rh]
  }, { loop: true, paint: (u, v, p) => fx(p).ink([0, 0, 0], 0).skin(0, 0, 0).glow() })

  // Blazing equatorial photon ring.
  const nRing = ctx.k(72, 28), ringPts = Array.from({ length: nRing }, (_, i) => { const a = i / nRing * TAU; return [Math.cos(a) * rp, 0, Math.sin(a) * rp] })
  closedTube(m, ringPts, {
    sides: ctx.sides(8), keepRoot: true, radius: () => rh * 0.052,
    paint: (t, a, p) => fx(p).skin(0.65, 0.95, 0.2).ink(pal.tip, 1).glow(pal.glow2, (0.9 + 0.1 * Math.sin(t * TAU * 3)) * lit),
  })
  // Lensed Einstein halo arching over and under the sphere, through the disc.
  const rp2 = rh * 1.23, haloPts = Array.from({ length: nRing }, (_, i) => { const a = i / nRing * TAU; return [Math.cos(a) * rp2, Math.sin(a) * rp2, 0] })
  closedTube(m, haloPts, {
    sides: ctx.sides(6), keepRoot: true, radius: t => rh * (0.022 + 0.018 * Math.abs(Math.sin(t * TAU))),
    paint: (t, a, p) => fx(p).skin(0.8, 0.9, 0.3).ink(pal.rim, 1).glow(pal.glow, (0.55 + 0.4 * Math.abs(Math.sin(t * TAU))) * lit),
  })

  // Swirling accretion veil. It starts inside the horizon, so the disc is joined to it, and stays black out to the photon
  // ring: the shadow of the hole.
  const rIn = rh * 0.94, rOut = 0.64
  surface(m, ctx.k(64, 24), ctx.k(16, 7), (u, v) => {
    const a = u * TAU, r = mix(rIn, rOut, v), wave = Math.sin(a * 3 - Math.log(r / rh) * swirl * 0.8 + seed) * 0.016 * smooth(rp, rOut, r)
    return [Math.cos(a) * r, wave, Math.sin(a) * r]
  }, {
    loop: true, glass: true, paint: (u, v, p) => {
      const a = u * TAU, r = mix(rIn, rOut, v), q = smooth(rp * 0.98, rOut, r), dark = 1 - smooth(rp * 0.92, rp * 1.04, r)
      const lane = Math.abs(Math.sin(a * arms * 0.5 - Math.log(r / rh) * swirl)) ** 6, hot = (1 - q) ** 1.35
      const c = pal.discAt(clamp(0.15 + hot * 0.7 + lane * 0.2)).map(x => x * (1 - dark))
      fx(p).skin(mix(0.92 - lane * 0.35 - hot * 0.25, 0.05, dark), 0.9, 0.2).ink(c, 1).glow(q < 0.24 ? pal.glow2 : pal.glow, clamp(hot * 0.8 + lane * 0.5 * (1 - q * 0.5)) * (1 - dark) * lit)
    },
  })

  // Logarithmic spiral accretion petals in two interleaved whorls, lying on the veil. Their tips swing on their own rhythm.
  const nP = Math.max(6, Math.round(o.petals)), nuP = ctx.k(6, 4), nvP = ctx.k(18, 8)
  for (let i = 0; i < nP; i++) {
    const inner = i % 2 === 1, a0 = i / nP * TAU + (inner ? 0.14 : 0), r0 = rh * (inner ? 1.24 : 1.28), r1 = (inner ? 0.72 : 1.06) * rng.range(0.88, 1.12)
    const maxW = TAU * r0 / nP * (inner ? 0.95 : 1.45) * rng.range(0.85, 1.15), lift = (inner ? 0.03 : -0.025) + rng.range(-0.02, 0.02), curl = o.curl * (inner ? 0.12 : 0.08) * (i % 3 === 0 ? -1 : 1)
    surface(m, nuP, nvP, (u, v) => {
      const s = (u - 0.5) * 2, r = mix(r0, r1, v ** 0.92), a = a0 + swirl * Math.log(r / r0) * 0.65
      const w = maxW * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94)) ** 0.65 * (0.65 + 0.55 * v)
      const rad = [Math.cos(a), 0, Math.sin(a)], tan = [-Math.sin(a), 0, Math.cos(a)]
      const dir = norm(add(mul(rad, 1), mul(tan, swirl * 0.65))), side = [-dir[2], 0, dir[0]]
      const y = (lift * v + curl * v * v + Math.sin(v * 9 + i) * 0.012 * v) * smooth(0.05, 0.4, v) + Math.abs(s) ** 1.5 * w * 0.18
      return [rad[0] * r + side[0] * s * w * 0.5, y, rad[2] * r + side[2] * s * w * 0.5]
    }, {
      thin: true, paint: (u, v, p) => {
        const s = Math.abs(u - 0.5) * 2, vein = (1 - smooth(0, 0.16, s)) * 0.8 + Math.abs(Math.cos(s * 6 * Math.PI)) ** 18 * 0.35
        const hot = smooth(0.38, 0, v), edge = smooth(0.76, 1, s) * (1 - v * 0.45)
        const c = pal.discAt(clamp(0.18 + (1 - v) * 0.65 + edge * 0.2))
        fx(p, ph0 + smooth(0.45, 1, v) * 0.3 * (i / nP)).skin(0.82, 0.7, 0.15).ink(ctx.mark(c.map(k => k * (0.45 + 0.55 * (1 - v * 0.5))), m.world(p), v), 0.7 + 0.3 * (1 - v)).glow(hot > 0.35 ? pal.glow2 : pal.glow, clamp(hot * 0.9 + vein * (0.45 + 0.4 * (1 - v)) + edge * 0.5) * lit)
      },
    })
  }

  // Clots carried round in the veil, growing out of it along the spiral lanes.
  const nDeb = ctx.count(o.debris ?? 36)
  for (let i = 0; i < nDeb; i++) {
    const t = Math.sqrt((i + 0.5) / nDeb), r = mix(rh * 1.35, rOut * 0.94, t), a = i * GOLDEN + swirl * Math.log(r / rh) * 0.55
    const p = [Math.cos(a) * r, 0, Math.sin(a) * r], dir = norm([-Math.sin(a) * 0.8 - Math.cos(a) * 0.35, rng.range(0.3, 0.6) * (i % 4 ? 1 : -1), Math.cos(a) * 0.8 - Math.sin(a) * 0.35])
    const sz = mix(0.024, 0.012, t) * rng.range(0.7, 1.4)
    turned(m, p, dir, sz, rooted(PROFILES[i % 3 ? 'crystal' : 'drop']), {
      sides: 5, paint: () => fx(p).skin(0.6, 0.9, 0.35).ink(pal.nubAt(0.3 + t * 0.5)).glow(t < 0.35 ? pal.glow2 : pal.glow, (0.35 + (1 - t) * 0.6) * lit),
    })
  }

  // Seed-moons slung out of the disc on inclined spirals: each is still held by the lit thread it rose along.
  const nOrb = Math.max(3, Math.round(o.moons ?? 6))
  for (let i = 0; i < nOrb; i++) {
    const a = i / nOrb * TAU + rng.range(-0.3, 0.3), inc = rng.range(0.28, 1.0) * (i % 2 ? 1 : -1), r = rng.range(0.78, 1.2), node = rng.range(0, TAU), sweep = rng.range(1.1, 1.9)
    const orb = (q, rr, ii) => {
      const x0 = Math.cos(q) * rr, z0 = Math.sin(q) * rr, y1 = z0 * Math.sin(ii), z1 = z0 * Math.cos(ii)
      return [x0 * Math.cos(node) - z1 * Math.sin(node), y1, x0 * Math.sin(node) + z1 * Math.cos(node)]
    }
    const nT = ctx.k(16, 8), path = Array.from({ length: nT + 1 }, (_, j) => { const t = j / nT; return orb(a - (1 - t) * sweep, mix(rOut * 0.8, r, t ** 0.8), inc * smooth(0, 0.85, t)) })
    const p0 = path.at(-1); if (toWorld(f, mul(p0, R))[1] < ctx.height * 0.07) continue
    const sz = rng.range(0.024, 0.042), fwd = norm(sub(p0, path.at(-2)))
    tube(m, path, {
      keepRoot: true, sides: 4, cap: 'round', radius: t => mix(0.011, sz * 0.32, t) * Math.sqrt(smooth(0, 0.08, t)),
      paint: (t, ang, p) => fx(p).skin(0.85, 0.7).ink(pal.threadAt(1 - t)).glow(pal.glow, (0.3 + 0.55 * t ** 1.5) * lit),
    })
    turned(m, mad(p0, fwd, -sz * 0.3), fwd, sz, rooted(PROFILES[i % 2 ? 'ball' : 'crystal']), {
      sides: ctx.sides(8), paint: () => fx(p0).skin(0.7, 0.95, 0.4).ink(pal.tip).glow(pal.glow2, 0.85 * lit),
    })
  }

  // Jets streaming from the top of the horizon; the stalk takes the place of the lower one.
  if (o.jets) {
    const nf = ctx.count(7) + 3
    for (let i = 0; i < nf; i++) {
      const a0 = i / nf * TAU + rng.range(-0.2, 0.2), L = rh * rng.range(1.1, 1.9)
      const pts = Array.from({ length: 12 }, (_, j) => {
        const t = j / 11, q = rh * (0.12 + 0.46 * t * t), a = a0 + t * 3.2
        return [Math.cos(a) * q, rh * 0.86 + t * (L + rh * 0.26), Math.sin(a) * q]
      })
      tube(m, pts, {
        keepRoot: true, sides: 4, cap: 'point', radius: t => rh * 0.032 * (1.15 - t * 0.85) * Math.sqrt(smooth(0, 0.12, t)),
        paint: (t, ang, p) => fx(p).skin(0.85, 0.7).ink(pal.threadAt(t)).glow(t < 0.35 ? pal.glow2 : pal.glow, (0.95 - t * 0.5) * lit),
      })
    }
  }

  // A stream torn from the disc towards a companion, thinning to nothing before it arrives: it reaches, it is not a bridge.
  if (o.toward) {
    const T = toLocal(f, o.toward, R), d = norm([T[0], 0, T[2]]), side = [-d[2], 0, d[0]], span = Math.hypot(T[0], T[2])
    for (let k = 0; k < 3; k++) {
      const s0 = (k - 1) * 0.12, start = add(mul(d, rOut * 0.55), mul(side, s0)), reach = span * rng.range(0.5, 0.62), lift = T[1] * 0.55 + rng.range(-0.08, 0.08)
      const nT = ctx.k(18, 8), pts = Array.from({ length: nT + 1 }, (_, j) => {
        const t = j / nT, bow = Math.sin(t * Math.PI) * (0.1 + k * 0.05) * (k % 2 ? 1 : -1)
        return add(add(start, mul(d, t * reach)), add(mul(side, bow + s0 * (1 - t)), [0, lift * t * t + 0.02 * Math.sin(t * Math.PI), 0]))
      })
      tube(m, pts, {
        keepRoot: true, sides: 5, cap: 'point', radius: t => (0.026 * (1 - t) ** 0.9 + 0.003) * Math.sqrt(smooth(0, 0.06, t)),
        paint: (t, ang, p) => fx(p).skin(0.85, 0.8).ink(pal.threadAt(t)).glow(t < 0.3 ? pal.glow2 : pal.glow, (0.45 + 0.55 * (1 - t)) * lit),
      })
    }
  }
  m.at()
}

/** Local shape of a Möbius band of half-width W (odd half-twists): pt(u across, s along), frameAt(s), rim radius. */
function mobiusShape(W, { twists = 1, wide = 0.62, tall = 1.0, wave = 0.1, pinch = 0.32, anchor = 'base' } = {}) {
  const tw = (Math.round(twists) | 1)
  const C = s => {
    const th = s * TAU
    return anchor === 'base'
      ? [Math.sin(th) * wide, (1 - Math.cos(th)) * tall, Math.sin(th * 2) * wave]
      : [Math.cos(th) * wide, Math.sin(th) * tall, Math.sin(th * 2) * wave]
  }
  const eps = 1e-3, frameAt = s => {
    const p = C(s), T = norm(sub(C(s + eps), C(s - eps)))
    const U = norm(cross(T, [0, 0, 1])), V = cross(U, T), phi = Math.PI * 0.5 + s * Math.PI * tw
    const c = Math.cos(phi), sn = Math.sin(phi)
    return { p, B: add(mul(U, c), mul(V, sn)), N: add(mul(U, -sn), mul(V, c)) }
  }
  const hw = s => W * (1 - pinch * (0.5 + 0.5 * Math.cos(s * TAU)))
  const pt = (u, s) => {
    const w = (u - 0.5) * 2, q = frameAt(s), b = hw(s), cam = b * 0.16 * Math.sin(w * Math.PI)
    return add(q.p, add(mul(q.B, w * b), mul(q.N, cam)))
  }
  return { pt, frameAt, rimR: Math.max(0.012, W * 0.085) }
}
/** World points over a band drawn in frame f at scale R, for fitting bands against each other. */
export function mobiusCloud(f, R, W, o, n = 48) {
  const { pt } = mobiusShape(W, o), out = []
  for (let i = 0; i < n; i++) for (const u of [0, 0.25, 0.5, 0.75, 1]) out.push(toWorld(f, mul(pt(u, i / n), R)))
  return out
}

/**
 * One-sided Möbius leaf/ribbon with odd half-twists (1 or 3), seamless odd cross-camber,
 * chevron veins, and a single unbroken glowing rim tube tracing both apparent edges.
 * swing(s): how far each point along the band may swing on its own (0 where it is held).
 * stem: built as a stem round its own midline, so it swells and bends but never beats (for leaves that cross each other).
 */
export function mobiusStrip(ctx, m, f, R, W, { veins = 14, phase = 0, sway = 0.22, beads = 0, tone = 0.35, stem = false, ...o } = {}) {
  const { pal, lit, rng } = ctx, nv = ctx.k(64, 24), nu = ctx.k(10, 5), { pt, frameAt: fa, rimR } = mobiusShape(W, o)
  const swing = s => (o.anchor ?? 'base') === 'base' ? Math.sin(Math.PI * s) : 0.4 + 0.5 * Math.sin(Math.PI * s)
  const frameAt = s => { const q = fa(s); if (stem) m.root(q.p, UP, false); return q }
  m.at(f, R)
  surface(m, nu, nv, pt, {
    loop: false, thin: true, paint: (u, v, p) => {
      const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.14, x), edge = smooth(0.8, 1, x)
      const ch = Math.abs(Math.sin((v * veins - x * 1.1) * Math.PI)) ** 18 * (1 - x * 0.35); if (stem) frameAt(v)
      const c = pal.leafAt(clamp(tone + Math.sin(Math.PI * v) * 0.38 + x * 0.25))
      m.flex(sway, swing(v), phase).skin(0.84, 0.65, 0.18).ink(ctx.mark(c, m.world(p), v), 0.62 + 0.38 * Math.sin(Math.PI * v)).glow(edge > 0.4 ? pal.glow2 : pal.glow, clamp(edge * 0.85 + mid * 0.35 + ch * 0.45) * lit)
    },
  })
  // One single unbroken glowing rim tracing w = +1 then seamlessly w = -1.
  const edgePts = []
  for (let lap = 0; lap < 2; lap++) for (let i = 0; i < nv; i++) edgePts.push(pt(lap ? 0 : 1, i / nv))
  closedTube(m, edgePts, {
    sides: ctx.sides(6), keepRoot: true, radius: () => rimR,
    paint: t => (stem && frameAt((t * 2) % 1), m.flex(sway, swing((t * 2) % 1), phase)).skin(0.75, 0.9, 0.3).ink(pal.tip, 1).glow(pal.glow2, (0.7 + 0.25 * Math.sin(t * TAU * 2)) * lit),
  })
  if (beads > 0) {
    const nb = ctx.count(beads)
    for (let i = 0; i < nb; i++) {
      const t = (i + 0.5) / nb, idx = Math.floor(t * edgePts.length) % edgePts.length, p = edgePts[idx]
      const s = (t * 2) % 1, q = frameAt(s), d = norm(add(mul(q.B, t < 0.5 ? 1 : -1), mul(q.N, rng.range(-0.3, 0.3))))
      turned(m, p, d, rimR * rng.range(1.4, 2.2), rooted(PROFILES.drop, 0.4), {
        sides: 6, paint: () => (stem && frameAt(s), m.flex(sway, swing(s), phase)).skin(0.8, 0.95).ink(pal.nubAt(0.7)).glow(pal.glow2, 0.75 * lit),
      })
    }
  }
  m.at()
}

/** Catmull-Rom point on control list with one guide point at each end (u in 0..1 runs pts[1]..pts[m-1]). */
function cr2(pts, u) {
  const seg = pts.length - 3, f = 1 + clamp(u) * seg, k = Math.min(pts.length - 3, Math.floor(f)), t = f - k
  const a = pts[k - 1], b = pts[k], c = pts[k + 1], d = pts[k + 2]
  return [0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))
}

/** Profile of a Klein bottle pod in its own plane: sample(v) -> { cx, cy, nx, ny, r, zone, s } for v 0..1 from the outer lip, up
 *  the belly, over the swan neck, back through the belly wall and down the inner funnel to the lip again. */
function kleinShape(o) {
  const tall = o.tall ?? 1.2, belly = o.belly ?? 0.56, neck = o.neck ?? 0.13, mouth = o.mouth ?? 0.25, reach = o.reach ?? 0.96
  const ctrl = [
    [0.14 * reach, 0.64 * tall], [0, tall], [0.14 * reach, 1.36 * tall],
    [0.60 * reach, 1.48 * tall], [0.98 * reach, 1.12 * tall], [0.84 * reach, 0.64 * tall],
    [0.36 * reach, 0.46 * tall], [0, 0.34 * tall], [0.36 * reach, 0.22 * tall],
  ]
  const sample = v => {
    if (v <= 0.36) {
      const s = v / 0.36, g = Math.sin(s * Math.PI) * (0.65 + 0.35 * Math.cos(s * Math.PI))
      const r = mix(mouth, neck, smooth(0, 1, s)) + (belly - mix(mouth, neck, 0.41)) * (g / 0.766)
      return { cx: 0, cy: tall * (1 - Math.cos(s * Math.PI * 0.5)), nx: 1, ny: 0, r, zone: 0, s }
    }
    if (v < 0.78) {
      const u = (v - 0.36) / 0.42, p = cr2(ctrl, u), p0 = cr2(ctrl, Math.max(0, u - 0.004)), p1 = cr2(ctrl, Math.min(1, u + 0.004))
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy) || 1
      return { cx: p[0], cy: p[1], nx: dy / l, ny: -dx / l, r: neck * (1 - 0.12 * Math.sin(u * Math.PI)), zone: 1, s: u }
    }
    const s = (v - 0.78) / 0.22
    return { cx: 0, cy: tall * 0.34 * (1 - Math.sin(s * Math.PI * 0.5)), nx: -1, ny: 0, r: neck + (mouth - neck) * (1 - Math.cos(s * Math.PI * 0.5)), zone: 2, s }
  }
  return { sample, tall, belly, neck, mouth }
}
/** Where a pod's drop hangs, in the pod's local units: from the lowest point of the lip, straight down. Null if no room. */
export function dropPath(f, o) {
  if (!o.drop) return null
  const mouth = o.mouth ?? 0.25, down = toLocal({ ...f, o: [0, 0, 0] }, [0, -1, 0]), side = norm([down[0], 0, down[2]]), lipP = len(side) > 1e-3 ? mul(side, mouth * 0.98) : [mouth * 0.98, 0, 0]
  const L = Math.min(o.drop * 0.9, 0.38)
  return L > 0.1 ? { lipP, down, end: mad(lipP, down, L) } : null
}
/** World points over a pod's shell in frame f at scale R, for keeping pods clear of each other. */
export function kleinCloud(f, R, o, nu = 16, nv = 40) {
  const { sample } = kleinShape(o), out = []
  for (let j = 0; j <= nv; j++) { const q = sample(j / nv); for (let i = 0; i < nu; i++) { const a = i / nu * TAU, c = Math.cos(a) * q.r; out.push(toWorld(f, mul([q.cx + c * q.nx, q.cy + c * q.ny, Math.sin(a) * q.r], R))) } }
  const dp = dropPath(f, o); if (dp) for (let t = 0; t <= 1.0001; t += 0.125) out.push(toWorld(f, mul(mad(lerp(dp.lipP, dp.end, t), dp.down, t * 0.1), R)))
  return out
}

/**
 * Translucent Klein bottle seed pod: rounded bottom lip joining the outer belly to the inner funnel, a swan neck piercing back
 * through the belly wall, a glowing collar where it does, and lit seeds standing inside on threads from the inner funnel.
 * The whole pod is one body that pivots at its lip, f.o, where its stalk holds it; each piece takes its beat from its height.
 * o.hold: radius of the stalk (or cord) that enters the lip along -f.y. o.drop: room below the lip (in R) for a hanging drop.
 */
export function kleinPod(ctx, m, f, R, o) {
  const { rng, pal, lit } = ctx, { sample, tall, belly, neck, mouth } = kleinShape(o), ribs = o.ribs ?? 8, ph = o.phase ?? rng.next(), seed = rng.range(0, 99)
  const al = p => clamp(Math.abs(p[1]) / (tall * 1.5)), fx = p => m.flex(0.06, al(p), ph)
  m.at(f, R)
  // A cup of sepals sheathes the stalk, closes under the lip and clasps the foot of the belly, so pod and stalk are one.
  const nS = 6, nk = clamp((o.hold ?? R * 0.03) / R, 0.01, 0.12), cupTo = rng.range(0.16, 0.26)
  for (let i = 0; i < nS; i++) {
    const a0 = i / nS * TAU + seed
    surface(m, ctx.k(6, 4), ctx.k(14, 7), (u, v) => {
      const sx = (u - 0.5) * 2, q = sample(0.36 * cupTo * clamp((v - 0.3) / 0.7)), t = clamp(v / 0.3)
      const r = v < 0.3 ? mix(nk * 1.2, mouth * 1.04 + 0.012, t ** 1.6) : q.r * 1.04 + 0.012, y = v < 0.3 ? mix(-0.16, 0, t ** 0.8) : q.cy
      const a = a0 + sx * (TAU / nS) * (0.58 - 0.18 * v) * Math.sin(Math.PI * mix(0.5, 1, v)) ** 0.6
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      thin: true, paint: (u, v, p) => {
        const edge = Math.abs(u - 0.5) * 2, c = pal.stemAt(clamp(0.12 + v * 0.55)).map(x => x * 0.72)
        fx(p).skin(0.45, 0.5).ink(c, 0.55 + 0.45 * v).glow(pal.glow, smooth(0.82, 1, edge) * 0.3 * lit)
      },
    })
  }
  // Lit seeds stand on threads that rise from the wall of the inner funnel.
  const nSeeds = ctx.count(12) + 4, coreY = tall * 0.58, funnel = y => { const s = Math.asin(clamp(1 - y / (tall * 0.34))) / (Math.PI * 0.5); return neck + (mouth - neck) * (1 - Math.cos(s * Math.PI * 0.5)) }
  for (let i = 0; i < nSeeds; i++) {
    const t = (i + 0.5) / nSeeds, a = i * GOLDEN + seed, rad = belly * mix(0.28, 0.54, Math.sin(t * Math.PI))
    const p = [Math.cos(a) * rad, mix(tall * 0.28, tall * 0.86, t), Math.sin(a) * rad], y0 = Math.min(tall * 0.3, p[1] - 0.14) * rng.range(0.6, 1)
    const anchor = [Math.cos(a) * funnel(y0) * 0.97, y0, Math.sin(a) * funnel(y0) * 0.97], sz = mix(0.065, 0.038, Math.abs(t - 0.5) * 2)
    tube(m, [anchor, add(lerp(anchor, p, 0.5), [0, 0.04, 0]), p], {
      keepRoot: true, sides: 4, cap: 'round', radius: s => 0.012 * Math.sqrt(smooth(0, 0.1, s)),
      paint: (s, ang, q) => fx(q).skin(0.7, 0.8).ink(pal.threadAt(s)).glow(pal.glow, (0.4 + 0.4 * s) * lit),
    })
    turned(m, mad(p, norm(sub(p, [0, coreY, 0])), -sz * 0.6), norm(sub(p, [0, coreY, 0])), sz, PROFILES.ball, {
      sides: ctx.sides(8), paint: () => fx(p).skin(0.8, 0.95, 0.3).ink(pal.tip).glow(i % 2 ? pal.glow2 : pal.glow, 0.9 * lit),
    })
  }
  // Glowing collar right where the swan neck pierces the belly wall.
  const bellyAtY = y => {
    const s = Math.acos(clamp(1 - y / tall, 0, 1)) / (Math.PI * 0.5)
    const g = Math.sin(s * Math.PI) * (0.65 + 0.35 * Math.cos(s * Math.PI))
    return mix(mouth, neck, smooth(0, 1, s)) + (belly - mix(mouth, neck, 0.41)) * (g / 0.766)
  }
  let pierce = sample(0.71)
  for (let i = 0; i <= 40; i++) {
    const q = sample(mix(0.62, 0.77, i / 40))
    if (q.cx <= bellyAtY(q.cy)) { pierce = q; break }
  }
  const pf = frame([pierce.cx, pierce.cy, 0], [-pierce.ny, pierce.nx, 0])
  const nCol = ctx.k(24, 12), colPts = Array.from({ length: nCol }, (_, i) => {
    const a = i / nCol * TAU, r = pierce.r * 1.12
    return add(pf.o, add(mul(pf.x, Math.cos(a) * r), mul(pf.z, Math.sin(a) * r)))
  })
  closedTube(m, colPts, {
    sides: ctx.sides(6), keepRoot: true, radius: () => neck * 0.24,
    paint: (t, a, q) => fx(q).skin(0.7, 0.9, 0.3).ink(pal.rim).glow(pal.glow2, (0.75 + 0.2 * Math.sin(t * TAU * 4)) * lit),
  })

  // Translucent Klein bottle shell.
  const nu = ctx.k(42, 18), nv = ctx.k(72, 30), rows = Array.from({ length: nv + 1 }, (_, j) => sample(j / nv))
  surface(m, nu, nv, (u, v) => {
    const q = rows[Math.round(v * nv)], a = u * TAU
    const fl = 1 + 0.035 * Math.cos(a * ribs + v * 6) * (q.zone === 1 ? 0.7 : 1)
    const r = q.r * fl, ca = Math.cos(a) * r, sa = Math.sin(a) * r
    return [q.cx + ca * q.nx, q.cy + ca * q.ny, sa]
  }, {
    loop: true, glass: true, paint: (u, v, p) => {
      const q = rows[Math.round(v * nv)], a = u * TAU
      const vein = Math.abs(Math.cos(a * ribs * 0.5 + v * 3)) ** 18
      const lip = q.zone === 2 ? smooth(0.65, 1, q.s) : q.zone === 0 ? smooth(0.14, 0, q.s) : 0
      const inner = q.zone === 2 ? 0.75 : q.zone === 1 && q.s > 0.72 ? 0.65 : 0
      const c = pal.discAt(clamp(0.22 + v * 0.55 + vein * 0.25))
      fx(p).skin(0.94 - vein * 0.42 - lip * 0.2, 0.98, 0.35).ink(ctx.mark(c, m.world(p), v), 1).glow(inner > 0.4 ? pal.glow2 : pal.glow, clamp(vein * 0.55 + lip * 0.7 + inner * 0.45) * lit)
    },
  })

  // A drop hanging by a thread from the lowest point of the lip; it swings from there, still part of the pod.
  const dp = dropPath(f, o)
  if (dp) {
    const { lipP, down, end } = dp, L = dist(lipP, end), sz = 0.05, amp = 0.2
    {
      tube(m, [lipP, mad(lipP, down, L * 0.5), end], {
        keepRoot: true, sides: 4, cap: 'none', radius: s => mix(0.018, 0.012, s) * Math.sqrt(smooth(0, 0.15, s)),
        paint: s => m.flex(amp, s, ph).skin(0.8, 0.9).ink(pal.threadAt(s)).glow(pal.glow, (0.35 + 0.5 * s) * lit),
      })
      turned(m, mad(end, down, -sz * 0.3), down, sz, PROFILES.drop, { sides: 7, paint: () => m.flex(amp, 1, ph).skin(0.85, 1).ink(pal.tip).glow(pal.glow2, 0.95 * lit) })
    }
  }
  m.at()
}

/** Exact (p, q) torus knot points in frame f (major radius R, minor radius r). */
export function torusKnotPts(p, q, R, r, N, f) {
  const out = []
  for (let i = 0; i < N; i++) {
    const t = i / N * TAU, rad = R + r * Math.cos(q * t)
    out.push(toWorld(f, [rad * Math.cos(p * t), r * Math.sin(q * t), rad * Math.sin(p * t)]))
  }
  return out
}

/**
 * A ribbed, living torus-knot vine with a glowing spiral groove, sparse tendrils and leaves. A vine is a stem: each ring swells
 * about its own centre and the knot bends with the plant, so the posts that hold it never slide along it. Light runs both ways
 * round the loop from one point to the opposite one, so it has no seam. Tendrils are stems too; leaves are parts on the vine.
 */
export function knotVine(ctx, m, pts, w, { ribs = 4, phase = 0, tendrils = 6, leaves = 6, leafO, bind = [0.4, 0.2] } = {}) {
  const { rng, pal, lit } = ctx, N = pts.length, c = pts.reduce((a, b) => add(a, mul(b, 1 / N)), [0, 0, 0]), loop = t => Math.abs(t - 0.5) * 2
  m.at().bind(bind[0], bind[1])
  closedTube(m, pts, {
    sides: ctx.sides(12), keepRoot: true, twist: 2,
    radius: t => w * (1 + 0.14 * Math.sin(t * TAU * 9)),
    section: a => 1 + 0.14 * Math.cos(a * ribs),
    paint: (t, a, p, n, o) => {
      const groove = Math.max(0, -Math.cos(a * ribs)) ** 6
      const col = pal.stemAt(clamp(0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * TAU * 3))))
      m.root(o, UP, false).flex(0, loop(t), phase).skin(0.45, 0.65, 0.1).ink(ctx.mark(col, p, t), 0.72 + 0.28 * (1 - groove)).glow(pal.glow, clamp(groove * 0.92 + 0.08) * lit)
    },
  })
  // Sparse outer-bend tendrils and leaves so the knot crossings stay razor clear.
  const nT = ctx.count(tendrils), curls = []
  for (let i = 0; i < nT; i++) {
    const idx = Math.floor((i + 0.35) / nT * N) % N, p = pts[idx], out = norm(sub(p, c))
    const L = Math.min(p[1] * 0.72, w * rng.range(6, 12)); if (L < w * 2) continue
    m.at().bind(bind[0], bind[1]); const from = m.n, t0 = m.solid.length
    const path = arm(ctx, m, mad(p, out, w * 0.5), norm(add(out, [0, rng.range(-0.2, 0.5), 0])), L, w * 0.24, {
      kind: i % 2 ? 'coil' : 'thread', phase: phase + idx / N, goal: norm(add(out, [0, -0.35, 0])), pull: 1.1, sway: 0.28,
    })
    seal(m, t0); stemmed(m, from, path); curls.push(...path)
  }
  // A leaf grows only where its blade keeps clear of every strand of the knot but the one it leaves.
  if (leafO && leaves > 0) {
    const nL = ctx.count(leaves)
    for (let i = 0; i < nL; i++) {
      const idx = Math.floor((i + 0.7) / nL * N) % N, p = pts[idx], out = norm(sub(p, c)), L = w * rng.range(3.6, 5.8), tone = rng.range(-0.1, 0.15)
      for (const sg of [1, -1]) {
        const tan = norm(sub(pts[(idx + 1) % N], pts[(idx - 1 + N) % N])), y = norm(add(out, mul(tan, 0.45 * sg)))
        const cr = cross(y, tan), z = len(cr) > 1e-4 ? norm(cr) : perp(y), x = cross(y, z), o = mad(p, out, w * 0.5)
        const blade = []; for (let v = 0.3; v <= 1.15; v += 0.1) for (const k of [-0.25, 0, 0.25]) blade.push(add(o, add(mul(y, v * L), mul(x, k * L))))
        if (!blade.every(b => pts.every((q, j) => Math.min(Math.abs(j - idx), N - Math.abs(j - idx)) < N * 0.03 || dist(b, q) > w * 1.8) && curls.every(q => dist(b, q) > w * 1.2))) continue
        m.at().bind(bind[0], bind[1])
        leaf(ctx, m, { o, y, z, x }, L, leafO, { phase: phase + idx / N, tone, stalk: 0.02 }); break
      }
    }
  }
  m.at()
}

/** A clasping vine coil wrapping where a support stalk grabs a knot vine: a stem round the point it grips. */
export function clasp(ctx, m, p, tan, r, bind = [0.3, 0.2]) {
  const { pal } = ctx, f = frame(p, tan), N = 22
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N, a = t * TAU * 1.5
    return toWorld(f, [Math.cos(a) * r * 1.35, (t - 0.5) * r * 3.2, Math.sin(a) * r * 1.35])
  })
  m.at().root(p, UP, false).bind(bind[0], bind[1])
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(6), cap: 'point', radius: t => r * 0.34 * Math.sin(Math.PI * clamp(t)) ** 0.5,
    paint: t => m.flex(0).skin(0.4, 0.6).ink(pal.stemAt(0.2 + t * 0.5)).glow(pal.glow2, (0.3 + 0.5 * Math.sin(t * Math.PI)) * ctx.lit),
  })
}

/** World points over a torus of radii R, r in frame f (axis f.y), for keeping tori clear of each other. */
export function torusCloud(f, R, r, n = 24) {
  const out = [], L = r * 2.3 + R * 0.4
  for (let i = 0; i < n; i++) for (let j = 0; j < 10; j++) { const a = i / n * TAU, b = j / 10 * TAU, q = R + r * 1.12 * Math.cos(b); out.push(toWorld(f, [Math.cos(a) * q, r * 1.12 * Math.sin(b), Math.sin(a) * q])) }
  // The spore plumes streaming out of the hole on both sides.
  for (const sd of [1, -1]) for (let i = 0; i < 10; i++) for (let j = 1; j <= 5; j++) { const t = j / 5, a = i / 10 * TAU, q = (R - r) * (1 - 0.45 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) + R * 0.85 * t * t; out.push(toWorld(f, [Math.cos(a) * q, sd * (r * 0.5 + t * L), Math.sin(a) * q])) }
  return out
}

/**
 * Fat everting torus with helical ribs, a glowing gullet, shoulder beads and beaded spore threads rooted in the throat that
 * stream out through the hole on both sides. along runs 0 on the outer equator to 1 in the throat and back, so light is drawn in
 * through the hole and the minor circle has no seam. pivot: [point, axis], where its stalk holds it, so it beats about that point.
 * stem: held at more than one place, it swells about its own tube instead of beating. saddles: angles round the ring where a
 * stalk joins it, each dressed with a ribbed collar.
 */
export function evTorus(ctx, m, f, R, r, { ribs = 14, twist = 3, spores = 44, streams = 14, phase = 0, pivot = null, stem = false, saddles = [] } = {}) {
  const { rng, pal, lit } = ctx, seed = rng.range(0, 99), nu = ctx.k(72, 28), nv = ctx.k(38, 16)
  const alB = b => 1 - Math.abs((((b / TAU) % 1) + 1) % 1 * 2 - 1), amp = R * 0.04
  const centre = a => [Math.cos(a) * R, 0, Math.sin(a) * R], hold = a => stem && m.root(centre(a), UP, false)
  m.at(f, 1); if (pivot) m.anchor(pivot[0], pivot[1])
  const tri = m.solid.length, base = surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * TAU
    const pleat = 0.065 * Math.cos(a * ribs + b * twist) * (0.55 + 0.45 * Math.cos(b))
    const roll = 0.055 * Math.sin(b * 6 - a * 2 + seed)
    const rr = r * (1 + pleat + roll), q = R + rr * Math.cos(b)
    return [Math.cos(a) * q, rr * Math.sin(b), Math.sin(a) * q]
  }, {
    loop: true, paint: (u, v, p) => {
      const a = u * TAU, b = v * TAU, cb = Math.cos(b)
      const throat = smooth(-0.1, -0.95, cb), lip = Math.abs(Math.sin(b)) ** 2
      const rib = (0.5 + 0.5 * Math.cos(a * ribs + b * twist)) ** 4
      const n = fbm(p[0] / R * 2.5 + seed, p[1] / R * 2.5, p[2] / R * 2.5, 2)
      const base = pal.backAt(clamp(0.2 + lip * 0.45 + n * 0.35))
      const col = base.map((x, i) => mix(x, pal.throat[i], throat * 0.85))
      hold(a); m.flex(amp, alB(b), phase).skin(0.55 + throat * 0.3, 0.72 + throat * 0.2, 0.12).ink(ctx.mark(col, m.world(p), v), 0.5 + 0.5 * smooth(-1, 0.4, cb)).glow(throat > 0.45 ? pal.glow : pal.glow2, clamp(throat * 0.92 + rib * lip * 0.38) * lit)
    },
  })
  // The last minor ring lies on the first: weld them so the skin has no seam.
  for (let i = tri, last = base + nv * nu; i < m.solid.length; i++) if (m.solid[i] >= last) m.solid[i] -= nv * nu
  // Ribbed collars embracing the ring where a stalk joins it.
  for (const aC of saddles) {
    surface(m, ctx.k(16, 8), ctx.k(14, 6), (u, v) => {
      const a = aC + (u - 0.5) * 0.95, b = (v - 0.5) * 1.6
      const rr = r * 1.08 + r * 0.14 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), q = R + rr * Math.cos(b)
      return [Math.cos(a) * q, rr * Math.sin(b), Math.sin(a) * q]
    }, {
      thin: true, paint: (u, v, p) => {
        const edge = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2
        hold(aC + (u - 0.5) * 0.95); m.flex(amp, alB((v - 0.5) * 1.6), phase).skin(0.4, 0.65).ink(ctx.mark(pal.stemAt(clamp(0.3 + edge * 0.4)), m.world(p), 0.4), 0.65 + 0.35 * (1 - edge)).glow(pal.glow, smooth(0.75, 1, edge) * 0.4 * lit)
      },
    })
  }

  // Sparse fleshy shoulder beads around the outer crest for medium-small scale contrast.
  const nb = ctx.count(24)
  for (let i = 0; i < nb; i++) {
    const a = i / nb * TAU + rng.range(-0.08, 0.08), b = rng.pick([-0.85, 0.85]) + rng.range(-0.2, 0.2)
    if (saddles.some(aC => Math.abs(Math.atan2(Math.sin(a - aC), Math.cos(a - aC))) < 0.6)) continue
    const p = [(R + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b), (R + r * Math.cos(b)) * Math.sin(a)]
    const d = [Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)]
    hold(a); turned(m, p, d, r * rng.range(0.08, 0.14), rooted(PROFILES.bead, 0.5), {
      sides: 6, paint: s => m.flex(amp, alB(b), phase).skin(0.6, 0.8).ink(pal.nubAt(0.3 + s * 0.7)).glow(pal.glow2, s ** 2 * 0.65 * lit),
    })
  }

  // Spore threads rooted in the throat stream out through the hole on both sides, beaded with glowing spores that grow
  // smaller towards the tip, the last one a drop. Each swings more the further out it reaches.
  const nStr = ctx.count(streams) + 4, nSp = Math.max(2, Math.round((spores + 8) / nStr))
  for (let i = 0; i < nStr; i++) {
    const a = i / nStr * TAU + seed, side = i % 2 ? 1 : -1, b0 = Math.PI - side * rng.range(0.3, 0.6), q0 = R + r * Math.cos(b0)
    const L = r * rng.range(1.4, 2.2) + R * 0.4, flare = R * rng.range(0.35, 0.8), spin = rng.range(0.6, 1.4) * side, N = ctx.k(16, 8)
    const path = Array.from({ length: N + 1 }, (_, j) => {
      const t = j / N, aa = a + spin * t, q = q0 * (1 - 0.45 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5)) + flare * t * t
      return [Math.cos(aa) * q, r * Math.sin(b0) * 0.92 + side * t * L, Math.sin(aa) * q]
    })
    if (toWorld(f, path.at(-1))[1] < ctx.height * 0.04) continue
    const al0 = alB(b0), from = m.n, sw = t => m.flex(amp + t * R * 0.14, al0 + (1 - al0) * t, phase)
    hold(a); tube(m, path, {
      keepRoot: true, sides: 4, cap: 'round', radius: t => R * 0.011 * (1.1 - t * 0.5) * Math.sqrt(smooth(0, 0.06, t)),
      paint: t => sw(t).skin(0.85, 0.7).ink(pal.threadAt(t)).glow(pal.glow, (0.25 + 0.6 * t) * lit),
    })
    for (let k = 0; k < nSp; k++) {
      const t = mix(0.45, 1, (k + 1) / nSp), j = Math.round(t * N), p = path[j], d = norm(sub(path[Math.min(N, j + 1)], path[Math.max(0, j - 1)]))
      const last = k === nSp - 1, sz = R * mix(0.032, 0.02, t) * (last ? 1.3 : rng.range(0.8, 1.15))
      turned(m, mad(p, d, -sz * (last ? 0.2 : 1)), d, sz, last ? PROFILES.drop : PROFILES.ball, {
        sides: ctx.sides(7), paint: () => sw(t).skin(0.8, 0.95, 0.25).ink(pal.tip).glow(k % 2 ? pal.glow2 : pal.glow, 0.85 * lit),
      })
    }
    if (stem) stemmed(m, from, path.map(p => toWorld(f, p)))
  }
  m.at()
}

/**
 * Exponentially ruffling hyperbolic crochet leaf surface (4 cascading harmonic octaves).
 * full = true builds a 360-degree coral rosette/chalice; full = false builds a broad ruffled frond.
 */
export function hyperBlade(ctx, m, f, R, { full = true, span = Math.PI * 1.15, n1 = 5, depth = 0.26, cup = 0.45, curl = 0.35, phase = 0, tone = 0.28, sway = 0.26, bind = [0.1, 0.1], hole = 0.08 } = {}) {
  const { pal, lit, rng } = ctx, seed = rng.range(0, 99), m1 = Math.max(3, Math.round(n1))
  const m2 = m1 * 2 + 1, m3 = m2 * 2 + 1, m4 = m3 * 2 - 1
  const nu = ctx.k(full ? 220 : 120, full ? 72 : 40), nv = ctx.k(24, 10)
  // A ruffle the mesh cannot carry (under about seven points a wave) aliases into spikes: such octaves fade out.
  const room = full ? nu : nu * TAU / span, keep = q => smooth(5, 8, room / q), k2 = keep(m2), k3 = keep(m3), k4 = keep(m4)
  m.at(f, R).bind(bind[0], bind[1])
  surface(m, nu, nv, (u, v) => {
    const a = full ? u * TAU : (u - 0.5) * span
    const edgeFade = full ? 1 : Math.sin(u * Math.PI) ** 0.45
    const b1 = Math.sin(a * m1 + seed) * smooth(0.1, 0.65, v) ** 1.4
    const b2 = Math.sin(a * m2 + seed * 1.7 + 1.1) * smooth(0.32, 0.85, v) ** 1.7 * 0.58 * k2
    const b3 = Math.sin(a * m3 + seed * 2.3 + 2.4) * smooth(0.56, 1, v) ** 2.0 * 0.34 * k3
    const b4 = Math.sin(a * m4 + seed * 3.1 + 0.7) * smooth(0.76, 1, v) ** 2.2 * 0.18 * k4
    const buck = (b1 + b2 + b3 + b4) * depth * edgeFade
    // Foreshorten slightly where buckling is steep so folds crochet organically.
    const rRaw = (full ? hole : 0.04) + (full ? 1 - hole : 0.96) * v ** 0.88 * (full ? 1 : (0.35 + 0.65 * Math.sin(u * Math.PI) ** 0.55))
    const r = rRaw * (1 - clamp(buck * buck * 1.5, 0, 0.24))
    const y = cup * v ** 1.35 - curl * Math.max(0, v - 0.55) ** 2 + buck
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }, {
    loop: full, thin: true, paint: (u, v, p) => {
      const a = full ? u * TAU : (u - 0.5) * span
      const v1 = Math.abs(Math.cos(a * m1 * 0.5)) ** 18 * (1 - v * 0.4)
      const v2 = Math.abs(Math.cos(a * m2 * 0.5)) ** 18 * smooth(0.25, 0.75, v) * 0.7
      const v3 = Math.abs(Math.cos(a * m3 * 0.5)) ** 16 * smooth(0.55, 1, v) * 0.55
      const vein = clamp(v1 + v2 + v3), margin = smooth(0.84, 1, v), frill = smooth(0.93, 1, v)
      const c = pal.leafAt(clamp(tone + v * 0.52 + vein * 0.18)).map((x, i) => mix(x, pal.disc[i], margin * 0.65))
      m.flex(sway, v, full ? u : phase + u * 0.2).skin(0.9 - vein * 0.25, 0.7, 0.25).ink(ctx.mark(c, m.world(p), v), 0.52 + 0.48 * smooth(0, 0.35, v)).glow(frill > 0.4 ? pal.glow2 : pal.glow, clamp(margin * 0.85 + vein * 0.4) * lit)
    },
  })
  m.at()
}

/** Exact hypotrochoid or epitrochoid roulette points with 3D over-under weave and shallow bowl cup. */
export function roulettePts(p, q, k, epi, R, cup, weave, N) {
  const out = [], d = q * k, A = epi ? p + q : p - q, ratio = A / q, maxR = Math.abs(A) + d
  for (let i = 0; i < N; i++) {
    const th = i / N * TAU * q
    const x = (A * Math.cos(th) + (epi ? -d : d) * Math.cos(ratio * th)) / maxR
    const z = (A * Math.sin(th) - d * Math.sin(ratio * th)) / maxR
    const r = Math.hypot(x, z), y = cup * r ** 1.6 + weave * Math.sin(th * p / q)
    out.push([x * R, y * R, z * R])
  }
  return out
}

/** World points round a spirograph head in frame f at scale R (its disc and cup), for keeping heads clear of each other. */
export function spiroCloud(f, R, cup = 0.25) {
  const out = []
  for (const r of [0, 0.2, 0.5, 0.8, 1.16]) for (const lift of [-0.04, 0.14, 0.34 * (1 - r)]) for (let i = 0; i < (r ? 24 : 1); i++) { const a = i / 24 * TAU; out.push(toWorld(f, mul([Math.cos(a) * r, cup * 1.2 * r ** 1.6 + lift, Math.sin(a) * r], R))) }
  return out
}

/**
 * Spirograph flower head: exact multi-looped star roulette of thin lit line, optional nested counter-roulette, gossamer
 * veil, star-tip dew beads, a receptacle with a golden-angle stamen heart, lit spokes from it to the inner cusps of every
 * roulette, and a calyx. f.o is where the stalk enters the receptacle: the whole head is one body that pivots there, and
 * every piece sways by where it lies in the head, so crossing strands move as one. o.hold: the stalk's radius there.
 */
export function spiroHead(ctx, m, f, R, o) {
  const { rng, pal, lit } = ctx, ph = o.phase ?? rng.next(), p = o.p, q = o.q
  const fx = (pt, k = 1) => m.flex(0.16 * k, clamp(Math.hypot(pt[0], pt[2])), ph + Math.atan2(pt[2], pt[0]) / TAU * 0.5)
  calyx(ctx, m, { ...f, o: mad(f.o, f.y, -R * 0.04) }, R * 0.42, { n: Math.min(9, Math.max(5, p)), len: 0.9, width: 0.2, flare: 0.85, dark: 0.65, glow: 0.25, pivot: [f.o, f.y], fit: pw => { const l = toLocal(f, pw, R); return [0.16 * R, clamp(Math.hypot(l[0], l[2])), ph + Math.atan2(l[2], l[0]) / TAU * 0.5] } })
  m.at(f, R)
  // The receptacle: a low lit dome the stalk enters from below and the stamens stand on.
  const rc = Math.max(0.17, (o.hold ?? 0) / R * 1.6), dome = r => 0.07 * Math.max(0, 1 - (r / rc) ** 2) ** 0.6 + 0.012
  turned(m, [0, -0.03, 0], UP, rc, rooted([[0.55, 0], [0.92, 0.1], [1, 0.22], [0.82, 0.36], [0.45, 0.48], [0, 0.52]], 0.2), {
    sides: ctx.sides(14), paint: v => fx([rc * (1 - v), 0, 0]).skin(0.6, 0.7, 0.2).ink(pal.discAt(0.2 + v * 0.3)).glow(pal.glow, (0.3 + 0.4 * v) * lit),
  })
  const N = ctx.k(Math.min(340, p * 26), Math.min(130, p * 12)), w0 = o.line ?? 0.022
  const pts = roulettePts(p, q, o.k, o.epi, 1, o.cup, 0.042, N)
  closedTube(m, pts, {
    sides: ctx.sides(6), keepRoot: true,
    radius: t => { const r = Math.hypot(pts[Math.floor(t * N) % N][0], pts[Math.floor(t * N) % N][2]); return w0 * (0.65 + 0.65 * r) },
    paint: (t, a, pt) => {
      const r = clamp(Math.hypot(pt[0], pt[2]))
      fx(pt).skin(0.75, 0.9, 0.3).ink(pal.discAt(clamp(0.15 + r * 0.85)), 0.7 + 0.3 * r).glow(r > 0.8 ? pal.glow2 : pal.glow, (0.45 + 0.55 * r) * lit)
    },
  })
  const loops = [pts]
  // Nested second counter-roulette in the accent hue.
  if (o.double) {
    const q2 = o.q2 ?? Math.max(1, q - 1), N2 = ctx.k(Math.min(260, p * 20), Math.min(100, p * 10))
    const pts2 = roulettePts(p, q2, o.k2 ?? 0.68, !o.epi, 0.68, o.cup * 1.2 + 0.06, 0.03, N2).map(v => [v[0], v[1] + 0.08, v[2]])
    closedTube(m, pts2, {
      sides: ctx.sides(5), keepRoot: true, radius: () => w0 * 0.72,
      paint: (t, a, pt) => fx(pt).skin(0.8, 0.95, 0.35).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * clamp(Math.hypot(pt[0], pt[2]) / 0.68)) * lit),
    })
    loops.push(pts2)
  }
  // Lit spokes from the rim of the receptacle to the innermost point of each lobe of every roulette, so the lines are held.
  for (const L of loops) {
    for (let i = 0; i < p; i++) {
      let best = null, br = Infinity
      for (const v of L) { const ang = (Math.atan2(v[2], v[0]) + TAU) % TAU, r = Math.hypot(v[0], v[2]); if (ang >= i / p * TAU && ang < (i + 1) / p * TAU && r < br) { br = r; best = v } }
      if (!best || br < rc * 0.9) continue
      const a = Math.atan2(best[2], best[0]), s0 = [Math.cos(a) * rc * 0.7, dome(rc * 0.7), Math.sin(a) * rc * 0.7], path = [s0, add(lerp(s0, best, 0.5), [0, 0.02, 0]), best]
      tube(m, path, { keepRoot: true, sides: 4, cap: 'none', radius: t => w0 * 0.42 * Math.sqrt(smooth(0, 0.1, t) * smooth(1, 0.9, t)), paint: (t, ang, pt) => fx(pt).skin(0.75, 0.8).ink(pal.threadAt(0.4 + t * 0.5)).glow(pal.glow, (0.35 + 0.3 * t) * lit) })
    }
  }
  // Optional gossamer translucent scalloped petal web from the receptacle to the outer star cusps.
  if (o.veil) {
    surface(m, ctx.k(p * 10, p * 4), ctx.k(8, 4), (u, v) => {
      const a = u * TAU, lobe = 0.62 + 0.34 * Math.abs(Math.cos(a * p * 0.5)) ** 1.4, r = rc * 0.8 + v * (lobe - rc * 0.8)
      return [Math.cos(a) * r, mix(dome(rc * 0.8) - 0.01, o.cup * r ** 1.6 - 0.015 + 0.025 * Math.sin(a * p) * v, smooth(0, 0.3, v)), Math.sin(a) * r]
    }, {
      loop: true, glass: true, paint: (u, v, pt) => {
        const a = u * TAU, rib = Math.abs(Math.cos(a * p * 0.5)) ** 14
        fx(pt).skin(0.95 - rib * 0.35, 0.9, 0.3).ink(pal.discAt(0.25 + v * 0.65)).glow(pal.glow, clamp(rib * 0.35 + smooth(0.88, 1, v) * 0.55) * lit)
      },
    })
  }
  // Luminous dew beads perched on the outer star loops.
  for (let i = 0; i < p; i++) {
    let best = null, br = -1
    for (const v of pts) { const ang = (Math.atan2(v[2], v[0]) + TAU) % TAU; if (ang >= i / p * TAU && ang < (i + 1) / p * TAU) { const r = Math.hypot(v[0], v[2]); if (r > br) { br = r; best = v } } }
    if (!best) continue
    turned(m, best, norm([best[0], 0.55, best[2]]), w0 * 1.9, rooted(PROFILES.drop, 0.3), {
      sides: 6, paint: () => fx(best).skin(0.8, 0.95, 0.35).ink(pal.tip).glow(pal.glow2, 0.8 * lit),
    })
  }
  // Stamen heart: golden-angle cluster of slender glowing anthers standing on the receptacle.
  const ns = ctx.count(16) + 5
  spiral(ns, (i, q2, a) => {
    const r0 = q2 * rc * 0.85, h = mix(0.28, 0.14, q2), b0 = [Math.cos(a) * r0, dome(r0) - 0.01, Math.sin(a) * r0], e = [Math.cos(a) * (r0 + h * 0.55), b0[1] + h, Math.sin(a) * (r0 + h * 0.55)]
    tube(m, [b0, [Math.cos(a) * (r0 + h * 0.2), b0[1] + h * 0.6, Math.sin(a) * (r0 + h * 0.2)], e], {
      keepRoot: true, sides: 4, cap: 'round', radius: s => 0.012 * Math.sqrt(smooth(0, 0.12, s)),
      paint: (s, ang, pt) => fx(pt, 0.5).skin(0.7, 0.7).ink(pal.threadAt(s)).glow(pal.glow, s * 0.5 * lit),
    })
    turned(m, mad(e, norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), -0.03), norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), 0.03, PROFILES.ball, {
      sides: 6, paint: () => fx(e, 0.5).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.92 * lit),
    })
  })
  m.at()
}

/**
 * Exact aperiodic Penrose P3 rhomb tiling via Robinson triangle deflation.
 * Returns [{ type: 0 (thin 36/144) | 1 (fat 72/108), v: [V0,V1,V2,V3] in XZ (CCW), c: [cx,cz], q, ang }].
 */
export function penroseRhombs(depth = 3, ox = 0, oz = 0, cropR = 0.95, rot = 0) {
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  let tris = []
  for (let i = 0; i < 10; i++) {
    const a0 = rot + i * TAU / 10, a1 = rot + (i + 1) * TAU / 10
    const v0 = [Math.cos(a0), Math.sin(a0)], v1 = [Math.cos(a1), Math.sin(a1)]
    tris.push(i % 2 === 0 ? [0, [0, 0], v0, v1] : [0, [0, 0], v1, v0])
  }
  for (let d = 0; d < depth; d++) {
    const next = []
    for (const [type, A, B, C] of tris) {
      if (type === 0) {
        const P = lerp2(A, B, INV_PHI)
        next.push([0, C, P, B], [1, P, C, A])
      } else {
        const Q = lerp2(B, C, INV_PHI), R = lerp2(B, A, INV_PHI)
        next.push([1, Q, C, A], [1, R, Q, B], [0, Q, R, A])
      }
    }
    tris = next
  }
  // Pair mirror-image triangles sharing base BC into complete rhombs (distance check avoids hash boundaries).
  const used = new Uint8Array(tris.length), rhombs = []
  const mids = tris.map(([, , B, C]) => [(B[0] + C[0]) * 0.5, (B[1] + C[1]) * 0.5])
  for (let i = 0; i < tris.length; i++) {
    if (used[i]) continue
    const [t1, A1, B1, C1] = tris[i], m1 = mids[i]
    for (let j = i + 1; j < tris.length; j++) {
      if (used[j] || tris[j][0] !== t1) continue
      const m2 = mids[j]
      if (Math.hypot(m1[0] - m2[0], m1[1] - m2[1]) < 1e-4) {
        used[i] = used[j] = 1
        const A2 = tris[j][1]
        // Shift by (ox, oz), crop to circle, and enforce positive XZ orientation for upward surface() normals.
        const sh = p => [p[0] - ox, p[1] - oz]
        let V0 = sh(B1), V1 = sh(A1), V2 = sh(C1), V3 = sh(A2)
        const cx = (V0[0] + V2[0]) * 0.5, cz = (V0[1] + V2[1]) * 0.5, r = Math.hypot(cx, cz)
        if (r > cropR) break
        if ((V3[1] - V0[1]) * (V1[0] - V0[0]) - (V3[0] - V0[0]) * (V1[1] - V0[1]) < 0) [V1, V3] = [V3, V1]
        rhombs.push({ type: t1, v: [V0, V1, V2, V3], c: [cx, cz], q: clamp(r / cropR), ang: Math.atan2(cz, cx) })
        break
      }
    }
  }
  return rhombs
}

/**
 * Sculpt one plump succulent Penrose rhomb leaf-tile (fat = glossy cupped pad, thin = tall lit keel) as a closed slab: a domed
 * top over an underside that rests on bedY(x, z), welded at the rim, the outer edge of outer tiles lifting like an agave
 * leaf. Tiles are ground: each point swells up out of the earth under it and the wind moves it by its distance from the middle
 * (wind(p) -> [amount, along, phase]), the same law as the bed, so no tile slides on the bed or on its neighbour.
 */
export function penroseTile(ctx, m, rh, { scale = 1, gap = 0.93, thick = 0.08, bedY, tilt = 0.16, yOff = 0, spine = false, wind } = {}) {
  const { pal, lit } = ctx, c = [rh.c[0] * scale, rh.c[1] * scale], fat = rh.type === 1
  const V = rh.v.map(([x, z]) => [mix(c[0], x * scale, gap), mix(c[1], z * scale, gap)])
  const rad = Math.hypot(c[0], c[1]) > 1e-5 ? [c[0] / Math.hypot(c[0], c[1]), c[1] / Math.hypot(c[0], c[1])] : [1, 0]
  const tileH = thick * (fat ? 0.92 : 1.24) * (1.18 - rh.q * 0.36)
  const nu = ctx.k(7, 3), nv = ctx.k(7, 3), cols = nu + 1
  const at = (u, v, top) => {
    const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = u * v, w3 = (1 - u) * v
    const x = w0 * V[0][0] + w1 * V[1][0] + w2 * V[2][0] + w3 * V[3][0]
    const z = w0 * V[0][1] + w1 * V[1][1] + w2 * V[2][1] + w3 * V[3][1]
    const e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI)
    const keel = 1 - Math.abs(u + v - 1), dome = fat ? e ** 0.38 * (1 - 0.14 * e) : e ** 0.52 * (0.8 + 0.42 * keel ** 2)
    const lift = tilt * rh.q ** 1.4 * Math.max(0, (x - c[0]) * rad[0] + (z - c[1]) * rad[1])
    return [x, Math.max(0.002, yOff + bedY(x, z) + lift + (top ? tileH * dome : 0)), z]
  }
  const ground = p => { m.root([p[0], 0, p[2]], UP, false); const [a, al, ph] = wind(p); m.flex(a, al, ph) }
  m.at().bind(0, 0)
  const list = m.solid, t0 = list.length
  const top = surface(m, nu, nv, (u, v) => at(u, v, true), {
    paint: (u, v, p) => {
      const e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI), seam = smooth(0.26, 0, e), keel = (1 - Math.abs(u + v - 1)) ** 4 * e
      const col = fat
        ? pal.leafAt(clamp(0.18 + rh.q * 0.48 + e * 0.26))
        : pal.discAt(clamp(0.28 + (1 - rh.q) * 0.42 + keel * 0.35))
      const gCol = fat ? pal.glow : pal.glow2, gAmt = fat ? seam * 0.65 + e ** 3 * 0.12 : clamp(keel * 0.85 + seam * 0.4)
      ground(p); m.skin(fat ? 0.58 : 0.72, fat ? 0.82 : 0.92, fat ? 0.1 : 0.3).ink(ctx.mark(col, p, rh.q), 0.5 + 0.5 * smooth(0, 0.35, e)).glow(gCol, gAmt * lit)
    },
  })
  const t1 = list.length
  const bot = surface(m, nu, nv, (u, v) => at(u, v, false), { flip: true, paint: (u, v, p) => { ground(p); m.skin(0.4, 0.4).ink(pal.stemAt(0.15 + rh.q * 0.2), 0.45).glow() } })
  // Weld the underside's rim to the top's, so the slab is closed.
  const rim = k => { const ix = k % cols, j = Math.floor(k / cols); return ix === 0 || ix === nu || j === 0 || j === nv }
  for (let i = t1; i < list.length; i++) { const k = list[i] - bot; if (rim(k)) list[i] = top + k }
  // The rim faces outwards, between the top and the underside.
  for (let k = 0; k < cols * (nv + 1); k++) if (rim(k)) { const N = m.norA, a = (top + k) * 3, b = (bot + k) * 3, n = [N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]], q = [m.posA[a] - c[0], 0, m.posA[a + 2] - c[1]]; N.set(norm(len(n) > 0.2 ? n : len(q) > 1e-6 ? q : [0, 1, 0]), a) }
  if (spine && fat) {
    // Apical dryland spine at the outward-most corner of outer fat rhombs.
    // It grows out of the top of the pad a little in from that corner, where the pad is thick enough to hold it.
    let best = 0, bd = -1e9
    V.forEach((q, k) => { const d = q[0] * rad[0] + q[1] * rad[1]; if (d > bd) { bd = d; best = k } })
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]][best], base = at(mix(uv[0], 0.5, 0.3), mix(uv[1], 0.5, 0.3), true)
    m.at(); ground(base); m.held = true
    turned(m, base, norm([rad[0] * 0.75, 0.65, rad[1] * 0.75]), thick * 0.36, rooted(PROFILES.spine, 0.5), {
      sides: 5, paint: s => m.skin(0.3, 0.6).ink(pal.nubAt(0.3 + s * 0.7)).glow(pal.glow2, s ** 2 * 0.65 * lit),
    })
    m.held = false
  }
  m.at()
  return t0
}
