// Maws: stemless monsters on the ground. Leathery warted lobes round a deep spiked bowl, cabbage-hard buds on the root they feed from,
// and the tall kind: one pleated hood round a wrinkled lit column. The lobes heave in turn round the bloom, like something breathing.
import { add, clamp, cross, curve, dot, frame, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { limbOf, mixc, repivot, shade } from './orders2.js'

const UP = [0, 1, 0]
export const mawLook = r => ({ lobes: r.int(4, 7), wart: r.range(7, 13), warty: r.range(0.5, 1), cup: r.range(-0.12, 0.3), curl: r.range(0, 0.5), rise: r.range(0.3, 1.1), arch: r.range(0.9, 2.2), open: r.range(0.45, 0.72), deep: r.range(0.8, 1.3), spikes: r.range(0.6, 1.2), ring: r.chance(0.5), bracts: r.int(5, 7), seed: r.range(0, 99) })

/** A thick leathery lobe from the bowl's foot out over the ground: warts raised and pale on top, darker below. ground(x, z): the height
 *  of what lies under it (a burl), which it arches clear of, so that nothing it lies on is rubbed as it heaves. */
function lobe(ctx, m, F, a, r0, L, W, T, o, { ph = 0, dead = 0, hB = 0.1, ground = () => -1e9 } = {}) {
  const c = [0, 0, 0], pal = ctx.pal, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], N = ctx.k(32, 10), sk = ctx.rng.range(-1, 1), seed = o.seed + a * 7
  // The lobe rises off the bowl's foot and arches over; low arches lie out on the ground like a rafflesia's, high ones stand as a crown.
  const up = [F.x[1], F.y[1], F.z[1]], world = q => add(F.o, add(mul(F.x, q[0]), add(mul(F.y, q[1]), mul(F.z, q[2])))), droop = Math.max(0, dead * 0.3 - o.cup) + 0.06
  const clear = (q, s) => { const w = W * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * s)) ** 0.55 * (1 + 0.2 * s) * 0.9, need = Math.max(...[-1, 0, 1].map(e => { const p = world(mad(q, side, e * w)); return ground(p[0], p[2]) - p[1] + T * 1.15 + (e ? droop * w : 0) })) + ctx.height * 0.012; return need > 0 ? mad(q, up, need) : q }
  const mid = []; { let p = add(mul(out, r0), [0, hB * 0.3, 0]), d = add(mul(out, Math.cos(o.rise)), [0, Math.sin(o.rise), 0]); for (let i = 0; i <= N; i++) { const s = i / N; mid.push(clear(add([p[0], Math.max(T * 0.95, p[1]), p[2]], mul(side, sk * L * 0.1 * s * s)), s)); d = norm(add(mul(out, Math.cos(o.rise - (o.arch + dead * 0.8) * s)), [0, Math.sin(o.rise - (o.arch + dead * 0.8) * s) + (o.curl - dead * 0.6) * smooth(0.6, 1, s) * 1.4, 0])); p = mad(p, d, L / N) } }
  const fr = mid.map((p, i) => { const y = norm(sub(mid[Math.min(N, i + 1)], mid[Math.max(0, i - 1)])), z = norm(cross(side, y)); return { o: p, y, z } })
  const wd = s => W * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * s)) ** 0.55 * (1 + 0.2 * s), wart = p => o.warty * smooth(0.45, 0.1, cells(p[0] * o.wart / L + seed, p[1] * o.wart / L, p[2] * o.wart / L)[0])
  const flat = (u, v) => { const f = fr[Math.round(v * N)], ca = Math.cos(u * TAU), sa = Math.sin(u * TAU), w = wd(v), t = T * (1 - 0.45 * v) * (1 - ca * ca) ** 0.4 + T * 0.12, rim = (o.cup - dead * 0.3) * w * ca * ca + w * 0.06 * Math.sin(v * 9 + ca * 3 + seed) * ca * ca; return { f, ca, sa, w, t, rim } }
  m.at(F) // the bloom sets its pivots and rhythm, so it beats as one body
  surface(m, ctx.k(48, 14), N, (u, v) => { const { f, ca, sa, w, t, rim } = flat(u, v), b = add(f.o, add(mul(side, ca * w), mul(f.z, sa * t + rim))), k = sa > 0 ? wart(b) * sa ** 0.5 * T * 0.7 : 0; return mad(b, f.z, k * 1.6) }, {
    loop: true, paint: (u, v, p) => {
      const sa = Math.sin(u * TAU), top = smooth(-0.2, 0.4, sa), w = wart(p) * top, n = fbm(p[0] * 4 / L + seed, p[1] * 4 / L, p[2] * 4 / L, 3), edge = Math.abs(Math.cos(u * TAU)) ** 6
      let col = mixc(pal.backAt(clamp(0.12 + v * 0.35 + n * 0.3)), pal.discAt(0.45 + n * 0.3), top * 0.55); col = mixc(col, pal.rim, w * 0.75); col = mixc(col, pal.tip, edge * top * 0.25); col = shade(mixc(col, pal.base, dead * 0.7), 1 - dead * 0.35)
      m.flex(L * 0.1, v, ph).skin(0.25, 0.4 + w * 0.3, 0.05).ink(ctx.mark(col, m.world(p), 0.6), (0.5 + 0.5 * top) * (0.6 + 0.4 * smooth(0, T * 3, p[1]))).glow(pal.glow, (1 - dead) * w * 0.12 * ctx.lit)
    },
  })
}

/** The bowl: a closed underside, a thick wall, a pale diaphragm turned in over it and a throat that glows. Returns its profile. */
function bowl(ctx, m, F, Rb, hb, o, { ph = 0, dead = 0 } = {}) {
  const c = [0, 0, 0], pal = ctx.pal, Ro = Rb * o.open, seed = o.seed
  const ctl = [[0.001, -hb * 0.05, 0], [Rb * 0.75, -hb * 0.035, 0], [Rb * 1.1, 0, 0], [Rb * 1.2, hb * 0.4, 0], [Rb * 1.06, hb * 0.82, 0], [Rb * 0.84, hb * 1.0, 1], [mix(Rb * 0.84, Ro, 0.5), hb * 1.02, 1], [Ro * 1.04, hb * 0.98, 1], [Ro * 0.96, hb * 0.86, 2], [mix(Ro, Rb * 0.8, 0.6), hb * 0.55, 2], [Rb * 0.66, hb * 0.28, 2], [Rb * 0.4, hb * 0.16 * (2 - o.deep), 3], [0.001, hb * 0.24 * (2 - o.deep), 3]]
  const prof = curve(ctl, ctx.k(30, 12)), nv = prof.length - 1, spot = p => smooth(0.3, 0.1, cells(p[0] * 9 / Rb + seed, p[1] * 9 / Rb, p[2] * 9 / Rb)[0])
  m.at(F).root(c, UP).bind(0, ph)
  surface(m, ctx.k(64, 20), nv, (u, v) => { const q = prof[Math.round(v * nv)], a = u * TAU, r = q[0] * (1 + 0.04 * Math.sin(a * o.lobes + seed) * smooth(1.5, 0.5, q[2])), y = q[1] + (q[2] === 1 ? 0 : 0); return [c[0] + Math.cos(a) * r, c[1] + y, c[2] + Math.sin(a) * r] }, {
    loop: true, paint: (u, v, p) => {
      const q = prof[Math.round(v * nv)], z = q[2], n = fbm(p[0] * 5 / Rb + seed, p[1] * 5 / Rb, p[2] * 5 / Rb, 3), s = spot(p), depth = 1 - q[1] / hb
      let col, ao = 1, gl = 0
      if (z < 0.5) { col = mixc(pal.backAt(0.2 + n * 0.3), pal.rim, s * 0.5 * o.warty); ao = 0.55 + 0.45 * q[1] / hb }
      else if (z < 1.5) { col = mixc(pal.rim, pal.backAt(0.25), s * 0.85); col = mixc(col, pal.tip, 0.2) }
      else { col = mixc(pal.discAt(0.3 + n * 0.25), pal.throat, depth * 0.8); ao = 0.35 + 0.65 * (1 - depth); gl = depth * 0.55 }
      m.flex(Rb * 0.03, clamp(1 - z / 3), ph).skin(0.3, 0.55).ink(shade(ctx.mark(col, m.world(p), 0.6), 1 - dead * 0.4), ao).glow(pal.glow, gl * (1 - dead * 0.8) * ctx.lit)
    },
  })
  return prof
}

/** Spikes crowd the bowl's floor and climb its lower wall, tips lit. Each stands on the floor as the profile really runs. */
function spikes(ctx, m, F, Rb, hb, o, prof, { ph = 0, dead = 0 } = {}) {
  const c = [0, 0, 0], pal = ctx.pal
  const floor = r => { for (let i = prof.length - 1; i > 0; i--) { const a = prof[i], b = prof[i - 1]; if (b[0] >= r) return mix(a[1], b[1], clamp((r - a[0]) / (b[0] - a[0] || 1))) } return hb * 0.28 }
  m.at(F)
  const n = ctx.count(Math.round(150 * o.spikes))
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n) * Rb * 0.7, a = i * GOLDEN, d = norm([Math.cos(a) * q / Rb * 0.7, 1, Math.sin(a) * q / Rb * 0.7]), k = mix(hb * 0.32, Rb * 0.05, (q / Rb / 0.7) ** 1.5) * ctx.rng.range(0.75, 1.2), p = [c[0] + Math.cos(a) * q, c[1] + floor(q) - k * 0.4, c[2] + Math.sin(a) * q]
    turned(m, p, d, k, [[0.42, 0], [0.36, 1.2], [0.24, 2.6], [0.1, 3.6], [0, 4.4]], { sides: ctx.sides(6), paint: v => m.flex(k * 0.6, v, ph + a / TAU * 0.2).skin(0.5, 0.6).ink(mixc(pal.nubAt(0.2 + v * 0.5), pal.tip, v * v), 0.5 + 0.5 * v).glow(pal.glow2, v ** 3 * 0.9 * (1 - dead) * ctx.lit) })
  }
}

/** A hard bud like a skull of cabbage: overlapping leathery bracts round a core, the top ones parting when it is near to open.
 *  Hard as wood, so it swells with the plant but never beats, and stays put on the root it presses against. */
function bud(ctx, m, c, r, open, o, ph) {
  const pal = ctx.pal, rng = ctx.rng, seed = rng.range(0, 99)
  m.at().root(c, UP, false).bind(0, ph)
  surface(m, ctx.k(20, 10), ctx.k(12, 6), (u, v) => { const a = u * TAU, b = v * Math.PI, k = r * 0.82 * (1 + 0.06 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, b)); return [c[0] + Math.cos(a) * Math.sin(b) * k, c[1] + r * 0.78 - Math.cos(b) * k * 0.92, c[2] + Math.sin(a) * Math.sin(b) * k] }, { loop: true, paint: (u, v, p) => m.flex(0.02 * r, v, ph).skin(0.3, 0.5).ink(mixc(pal.backAt(0.3), pal.rim, smooth(0.32, 0.12, cells(p[0] * 9 / r, p[1] * 9 / r, p[2] * 9 / r)[0]) * 0.6), 0.6).glow(pal.glow, v * open * 0.4 * ctx.lit) })
  for (let L = 0; L < 3; L++) {
    const k = o.bracts + L, rl = r * (0.86 + L * 0.07), top = mix(0.25, 0.75, L / 2) * Math.PI * (1 - open * 0.25), span = TAU / k * 0.72
    for (let j = 0; j < k; j++) {
      const a0 = j / k * TAU + L * 0.6 + seed, lift = open * (0.4 + L * 0.3)
      surface(m, ctx.k(9, 5), ctx.k(8, 4), (u, v) => { const a = a0 + (u - 0.5) * 2 * span * (1 - 0.25 * v * v), b = mix(Math.PI * 0.97, top, v), w = Math.cos((u - 0.5) * Math.PI) , k2 = rl * (1 + 0.05 * w + lift * smooth(0.5, 1, v) * 0.5); const y = -Math.cos(b) * k2 * 0.95, s = Math.sin(b) * k2 * (1 + lift * smooth(0.6, 1, v) * 0.4); return [c[0] + Math.cos(a) * s, c[1] + r * 0.78 + y, c[2] + Math.sin(a) * s] }, {
        thin: true, paint: (u, v, p) => { const e = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin(u * 7 * Math.PI)) ** 12 * (1 - v * 0.5); m.flex(r * 0.05 * (L + 1), v, ph + j / k * 0.1).skin(0.2, 0.45).ink(shade(mixc(pal.stemAt(0.15 + v * 0.35 + L * 0.1), pal.rim, vein * 0.3 + smooth(0.85, 1, e) * 0.2), 0.7 + 0.3 * v), 0.55 + 0.45 * v).glow(pal.glow, vein * 0.15 * ctx.lit) },
      })
    }
  }
}

/** A gnarled host root crawling through the clearing. Returns its points. */
function host(ctx, m, from, to, r, ph) {
  const rng = ctx.rng, mid = add(mul(add(from, to), 0.5), [rng.range(-1, 1) * r * 6, 0, rng.range(-1, 1) * r * 6]), pts = curve([from, mid, to], ctx.k(26, 10)).map((p, i, A) => [p[0], r * (0.55 + 0.4 * Math.sin(i * 0.9)) * (1 - Math.sin(Math.PI * i / (A.length - 1)) * 0), p[2]])
  m.skin(0.15, 0.35); limbTube(ctx, m, limbOf(pts, { r0: r, r1: r * 0.6, f0: 0, f1: 0.02, ph }), { sides: 10, dense: 2, section: (a, t) => 1 + 0.18 * noise(t * 14, Math.cos(a), Math.sin(a)), color: (t, T, a, p) => shade(ctx.pal.stemAt(0.1 + 0.2 * noise(p[0] * 9, p[1] * 9, p[2] * 9)), 0.8) })
  return pts
}

/**
 * The tall kind: a buried tuber, a pleated hood flaring out of it, maroon inside, and a wrinkled column far taller than the hood, ringed
 * in lit pores. Tuber and column are flesh that swells but does not beat; the hood beats, pivoting on the ring where it leaves the tuber.
 */
function corpse(ctx, m, H, o) {
  const pal = ctx.pal, rng = ctx.rng, seed = o.seed, hs = H * rng.range(0.38, 0.5), R0 = H * 0.08, R1 = H * rng.range(0.3, 0.44), waves = rng.int(5, 9), pleats = rng.int(16, 28), lean = [rng.range(-0.08, 0.08), 0, rng.range(-0.08, 0.08)]
  m.at().root([0, H * 0.06, 0], UP, false).bind(0, 0)
  surface(m, ctx.k(28, 12), ctx.k(10, 6), (u, v) => { const a = u * TAU, b = v * Math.PI, k = H * 0.15 * (1 + 0.12 * fbm(Math.cos(a) * 2 + seed, Math.sin(a) * 2, b, 3)); return [Math.cos(a) * Math.sin(b) * k * 1.15, H * 0.02 - Math.cos(b) * k * 0.55, Math.sin(a) * Math.sin(b) * k * 1.15] }, { loop: true, paint: (u, v, p) => m.flex(0).skin(0.15, 0.3).ink(mixc(pal.stemAt(0.15), pal.rim, smooth(0.3, 0.12, cells(p[0] * 30 / H, p[1] * 30 / H, p[2] * 30 / H)[0]) * 0.4), 0.55 + 0.45 * v).glow() })
  const hood = (u, v, inset) => { const a = u * TAU, pl = Math.cos(a * pleats), r = mix(R0, R1, v ** 0.75) * (1 + 0.06 * pl * v) - inset, y = H * 0.06 + v * hs + v ** 2 * H * 0.09 * Math.sin(a * waves + seed) - v * v * hs * 0.12 * Math.max(0, Math.cos(a - seed)); return [Math.cos(a) * r + lean[0] * y, y, Math.sin(a) * r + lean[2] * y] }
  const spots = p => smooth(0.3, 0.12, cells(p[0] * 22 / H + seed, p[1] * 22 / H, p[2] * 22 / H)[0])
  // The rhythm runs round the hood from one side to the other both ways, so it never wraps and the hood has no seam.
  const at = u => 0.5 - 0.5 * Math.cos(u * TAU), from = m.n
  m.skin(0.35, 0.5).at()
  surface(m, ctx.k(72, 24), ctx.k(16, 8), (u, v) => hood(u, v, 0), { loop: true, paint: (u, v, p) => m.flex(hs * 0.08, v, at(u)).ink(mixc(pal.leafAt(0.2 + v * 0.5), pal.rim, spots(p) * 0.55), 0.55 + 0.45 * v).glow() })
  surface(m, ctx.k(72, 24), ctx.k(16, 8), (u, v) => hood(u, v, H * 0.008 * (1.2 - v)), { loop: true, flip: true, paint: (u, v) => { const pl = 0.5 + 0.5 * Math.cos(u * TAU * pleats); m.flex(hs * 0.08, v, at(u)).ink(shade(mixc(pal.throat, pal.discAt(0.4), v), 0.65 + 0.35 * pl), 0.4 + 0.6 * v).glow(pal.glow, (1 - v) ** 2 * 0.5 * ctx.lit) } })
  const nr = ctx.k(120, 40); tube(m, Array.from({ length: nr + 1 }, (_, i) => hood(i / nr, 1, H * 0.004)), { keepRoot: true, sides: ctx.sides(6), cap: 'none', radius: () => H * 0.007, paint: t => m.flex(hs * 0.08, 1, at(t)).ink(pal.rim, 0.9).glow(pal.glow2, 0.3 * ctx.lit) })
  repivot(m, from, p => { const y = H * 0.06, a = Math.atan2(p[2] - lean[2] * p[1], p[0] - lean[0] * p[1]); return [[Math.cos(a) * R0 + lean[0] * y, y, Math.sin(a) * R0 + lean[2] * y], UP] })
  // The column: thick, wrinkled, swollen near the top; pores in rising spirals light one after another.
  // One column, or a few leaning apart from one foot.
  const cols = rng.weighted({ 1: 3, 2: 1, 3: 1 }) | 0
  for (let j = 0; j < cols; j++) {
    const top = H * rng.range(0.85, 1) * (j ? 0.75 : 1), az = seed + j / cols * TAU, sp = cols > 1 ? 0.18 : 0, nc = ctx.k(30, 12), col = Array.from({ length: nc + 1 }, (_, i) => { const t = i / nc, y = H * 0.04 + t * top; return [lean[0] * y * 1.3 + Math.cos(az) * sp * y * t + Math.sin(t * 3 + seed + j) * H * 0.01, y, lean[2] * y * 1.3 + Math.sin(az) * sp * y * t] }), w = cols > 1 ? 0.75 : 1, rad = t => H * w * mix(0.035, 0.075, smooth(0, 0.7, t)) * (1 - 0.55 * smooth(0.82, 1, t))
    m.at()
    tube(m, col, { keepRoot: true, sides: ctx.sides(28), radius: rad, section: (a, t) => 1 + 0.08 * noise(Math.cos(a) * 3 + seed + j, Math.sin(a) * 3, t * 22) + 0.05 * Math.sin(a * 11 + t * 30), paint: (t, a) => { const pore = Math.abs(Math.sin(a * 6 + t * 70)) ** 30; m.root(col[Math.round(t * nc)], UP, false).bind(t * 0.6, 0.2 + j * 0.2).flex(0).skin(0.35, 0.55).ink(mixc(pal.stemAt(0.25 + t * 0.4), pal.tip, smooth(0.25, 0.9, t) * 0.8), 0.6 + 0.4 * t).glow(pal.glow2, pore * smooth(0.3, 0.9, t) * ctx.lit) } })
  }
}

/** A gnarled burl of host root under a tilted bloom, so it can lift the bloom's lower side off the ground. Wood, so it swells with
 *  the plant but never beats, and the bloom on it rides it. */
function burl(ctx, m, c, R, h, seed) {
  const pal = ctx.pal
  const shape = (a, v) => { const b = v * Math.PI / 2, n = fbm(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, v * 2, 3), k = R * (1 + 0.28 * n) * (1 + 0.15 * Math.cos(a * 3 + seed)); return [Math.cos(b) * k, (Math.sin(b) * h + 0.25 * n * h) * smooth(0, 0.15, v)] }
  m.at().root([c[0], 0, c[2]], UP, false).bind(0, 0)
  surface(m, ctx.k(30, 12), ctx.k(12, 6), (u, v) => { const a = u * TAU, [r, y] = shape(a, v); return [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r] }, { loop: true, paint: (u, v, p) => m.flex(0).skin(0.15, 0.35).ink(shade(mixc(pal.stemAt(0.12 + 0.2 * v), pal.rim, smooth(0.25, 0.08, cells(p[0] * 14 / R, p[1] * 14 / R, p[2] * 14 / R)[0]) * 0.3), 0.7 + 0.3 * v), 0.5 + 0.5 * v).glow() })
  // The height of its skin over (x, z), so what lies on it can keep clear.
  return (x, z) => { const a = Math.atan2(z - c[2], x - c[0]), d = Math.hypot(x - c[0], z - c[2]); let q0 = shape(a, 1); for (let i = 23; i >= 0; i--) { const q = shape(a, i / 24); if (q[0] >= d) return mix(q0[1], q[1], clamp((d - q0[0]) / (q[0] - q0[0] || 1))); q0 = q } return -1e9 }
}

export function maw(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('maw', mawLook), plan = ctx.once('plan', r => r.weighted({ single: 3, pair: 2, ring: 3, corpse: 2 })), a0 = rng.range(0, TAU)
  // Blooms are planned first so each knows its neighbours: a lobe reaching towards another bloom stops at its share of the ground.
  // A burl is arched over; buds, placed after the blooms, keep out of their way.
  const blooms = [], keep = [], mounds = [], ground = (x, z) => mounds.reduce((y, f) => Math.max(y, f(x, z)), -1e9)
  // The bowl, and the lobes' feet where they hug it, are flesh of the burl it sits in: they swell with it, about the burl's own root, and
  // do not beat. Beyond the bowl the lobes beat, each point pivoting on the nearest point of the bowl's round, so nothing slides where
  // lobe meets bowl and the overlaps move as one. Their own swing is laid over space too, by angle round the bowl and distance out; it
  // runs from one side round both flanks to the other, so it never wraps.
  const bloom = b => {
    const { c, base = c, tilt, az, D, ph, dead = 0 } = b, F = frame(c, norm([Math.cos(az) * Math.sin(tilt), Math.cos(tilt), Math.sin(az) * Math.sin(tilt)])), Rb = D * 0.2, hb = D * 0.24 * o.deep, k = o.lobes, L = D * 0.36, W = Math.PI * Rb * 1.25 / k * 1.9, T = D * 0.05
    // The longest a lobe at angle a may grow before its midline or its edge crosses into a neighbour's share of the ground or onto a
    // bud. The midline is the one lobe() draws, so it scales with length; widths do not.
    const run = Array.from({ length: 25 }, (_, i) => i / 24).map(s => { const f = o.rise - (o.arch + dead * 0.8) * s, d = norm([Math.cos(f), Math.sin(f) + (o.curl - dead * 0.6) * smooth(0.6, 1, s) * 1.4, 0]); return { s, d } })
    const cap = a => {
      const out = add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a))), side = add(mul(F.x, -Math.sin(a)), mul(F.z, Math.cos(a))), p0 = add(mul(out, Rb * 0.95), mul(F.y, hb * 0.105)), at = (n, q) => n[0] * q[0] + n[2] * q[2]
      let best = 1e9
      for (const e of [...blooms, ...keep]) {
        if (e === b) continue
        const v = [e.c[0] - c[0], 0, e.c[2] - c[2]], d = Math.hypot(v[0], v[2]), n = [v[0] / d, 0, v[2] / d], lim = e.D ? d * D / (D + e.D) : d - e.r * 1.1, sn = Math.abs(at(n, side)); let q = [0, 0, 0]
        for (let i = 0; i < run.length; i++) { const { s, d: u } = run[i], w = W * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * s)) ** 0.55 * (1 + 0.2 * s), k = at(n, q) + 0.1 * s * s * sn; if (k > 1e-3) best = Math.min(best, (lim - at(n, p0) - w * sn) / k); q = add(q, mul(add(mul(out, u[0]), mul(F.y, u[1])), 1 / 24)) }
      }
      return best
    }
    const a1 = a0 + ph * 3, from = m.n, foot = Rb * 0.95; let prof
    m.at(F).bind(0, 0) // one rhythm with the burl, whichever of the two a lobe's pivot finds under it
    ride(m, p => { const d = sub(p, c), x = dot(d, F.x), z = dot(d, F.z); return [L * 0.1, smooth(Rb * 0.85, Rb + L, Math.hypot(x, z)), 0.5 - 0.5 * Math.cos(Math.atan2(z, x) - a1)] }, () => {
      for (let i = 0; i < k; i++) {
        const a = a1 + i / k * TAU + rng.range(-0.08, 0.08), len = Math.min(L * rng.range(0.9, 1.1), cap(a))
        if (len > L * 0.2) lobe(ctx, m, F, a, foot, len, W, T, o, { ph: i / k, dead, hB: hb * 0.35, ground }) // crowded out by a neighbour
      }
      prof = bowl(ctx, m, F, Rb, hb, o, { dead })
    })
    spikes(ctx, m, F, Rb, hb, o, prof, { ph, dead }); m.at()
    // Pivots snap to steps fine enough that neighbours move alike but few enough to stay cheap.
    const Rf = Rb * 1.26, Yt = hb * 1.06, snap = (v, s) => Math.round(v / s) * s
    repivot(m, from, p => {
      const d = sub(p, c), x = dot(d, F.x), y = dot(d, F.y), z = dot(d, F.z), r = Math.hypot(x, z)
      if (r <= Rf && y <= Yt) return [base, UP, false]
      const q = snap(Math.atan2(z, x), TAU / 120), k = snap(Math.min(r, Rf), Rb / 8), h = snap(Math.min(y, Yt), hb / 8)
      return [add(c, add(mul(F.y, h), add(mul(F.x, Math.cos(q) * k), mul(F.z, Math.sin(q) * k)))), F.y]
    })
  }
  // Buds sit by the root, each in its own room, clear of the blooms' lobes and of one another.
  const free = (c, r) => blooms.every(b => Math.hypot(c[0] - b.c[0], c[2] - b.c[2]) > b.D * 0.6 + r) && keep.every(e => Math.hypot(c[0] - e.c[0], c[2] - e.c[2]) > e.r + r * 1.05)
  const buds = (pts, n, R) => {
    for (let i = 0; i < n; i++) for (let t = 0; t < 8; t++) {
      const p = pts[Math.round(rng.range(0.05, 0.95) * (pts.length - 1))], r = R * rng.range(0.55, 1), c = [p[0] + rng.range(-1, 1) * R * 0.3, 0, p[2] + rng.range(-1, 1) * R * 0.3]
      if (!free(c, r)) continue
      keep.push({ c, r: r * 0.95 }); bud(ctx, m, c, r, rng.chance(0.45) ? rng.range(0.3, 0.9) : 0, o, i / n); break
    }
  }
  const dx = [Math.cos(a0), 0, Math.sin(a0)], seed = o.seed
  if (plan === 'corpse') {
    corpse(ctx, m, H, o)
    const root = host(ctx, m, mad([0, 0, 0], dx, -H * 0.45), mad([0, 0, 0], dx, H * 0.55), H * 0.025, 0)
    buds(root.filter(p => Math.hypot(p[0], p[2]) > H * 0.25), rng.int(1, 3), H * 0.08)
  } else if (plan === 'ring') {
    // A mound of host root with blooms on its flanks, each leaning out.
    const n = rng.int(3, 4), R = H * 0.3, h = H * rng.range(0.22, 0.32)
    host(ctx, m, mad([0, 0, 0], dx, -H * 0.75), mad([0, 0, 0], dx, H * 0.7), H * 0.03, 0)
    mounds.push(burl(ctx, m, [0, 0, 0], R, h, seed))
    for (let i = 0; i < n; i++) { const az = a0 + (i + 0.5) / n * TAU, t = rng.range(0.55, 0.85), D = H * rng.range(0.45, 0.6), r = R * 0.72; blooms.push({ c: [Math.cos(az) * r, h * 0.62, Math.sin(az) * r], base: [0, 0, 0], tilt: t, az, D, ph: i / n, dead: i === n - 1 && rng.chance(0.4) ? 0.8 : 0 }) }
    blooms.forEach(bloom)
    buds(host(ctx, m, mad([0, 0, 0], dx, H * 0.2), mad([0, 0, 0], [dx[2], 0, -dx[0]], H * 0.8), H * 0.022, 0.3).filter(p => Math.hypot(p[0], p[2]) > R * 1.4), rng.int(1, 3), H * 0.09)
  } else {
    const root = host(ctx, m, mad([0, 0, 0], dx, -H * 0.8), mad([0, 0, 0], dx, H * 0.85), H * 0.03, 0)
    const az = a0 + rng.range(1, 2) * rng.sign(), t = rng.range(0.15, 0.35)
    mounds.push(burl(ctx, m, [0, 0, 0], H * 0.34, H * 0.1 + H * 0.56 * Math.sin(t) * 0.8, seed))
    blooms.push({ c: [0, H * 0.56 * Math.sin(t) * 0.75 + H * 0.04, 0], base: [0, 0, 0], tilt: t, az, D: H, ph: 0 })
    if (plan === 'pair') { const p = mad([0, 0, 0], dx, H * 0.66), t2 = rng.range(0.3, 0.6); mounds.push(burl(ctx, m, p, H * 0.22, H * 0.06 + H * 0.35 * Math.sin(t2) * 0.8, seed + 3)); blooms.push({ c: [p[0], H * 0.35 * Math.sin(t2) * 0.75 + H * 0.03, p[2]], base: [p[0], 0, p[2]], tilt: t2, az: a0 + 0.3, D: H * 0.62, ph: 0.5, dead: rng.chance(0.6) ? rng.range(0.5, 1) : 0 }) }
    blooms.forEach(bloom)
    buds(root.filter(p => Math.hypot(p[0], p[2]) > H * 0.45 && Math.hypot(p[0] - dx[0] * H * 0.66, p[2] - dx[2] * H * 0.66) > H * 0.4), rng.int(2, 4), H * 0.09)
  }
  m.at()
}
