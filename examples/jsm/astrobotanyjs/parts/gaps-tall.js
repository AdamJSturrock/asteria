// Tall things: reeds with lit velvet clubs and mops of filaments, and the parts of a fan mast.
import { add, clamp, cross, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'

/**
 * A reed from base: tall, tapered, bending into the wind. club { t0, t1, r }: the stem itself swells into velvet there, so it
 * can never come loose. tri: a three-sided stem. sway: how far it bends (bind) at the top. Returns { pts, top, dir, bindAt }.
 */
export function reed(ctx, m, base, dir, L, r0, { ph = 0, club = null, tri = false, bend = 0.3, sway = 0.9, burst = false } = {}) {
  const { pal, rng } = ctx, N = ctx.k(44, 14), pts = [], wind = norm([ctx.drift[0], 0, ctx.drift[2]]), q = rng.range(0, TAU); let p = base, e = dir
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(p); p = mad(p, e, L / N); e = norm(add(steer(e, norm(add([0, -0.4, 0], mul(wind, 1))), bend * 0.06 * t), [Math.cos(q) * 0.004, 0, Math.sin(q) * 0.004])) }
  const bindAt = t => [clamp(t) * sway, ph], cz = club ? t => smooth(club.t0 - 0.01, club.t0 + 0.025, t) * (1 - smooth(club.t1 - 0.025, club.t1 + 0.01, t)) : () => 0
  const radius = t => { const s = r0 * (1.15 - t * 0.6) * (1 + 0.6 * Math.exp(-t * 40)); if (!club) return s; const k = cz(t), u = (t - club.t0) / (club.t1 - club.t0); return mix(club && t > club.t1 ? s * 0.55 : s, club.r * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 8)), k) }
  // Each ring, and whatever stands on the reed there, is rooted on its own point of the axis: rooted at the foot, the whole
  // reed swelled about it when the plant breathed and its top slid off whatever it carries.
  const seed = rng.range(0, 99), at = t => pts[Math.round(clamp(t) * N)]
  m.root(base, [0, 1, 0], false); m.held = true
  tube(m, pts, { sides: ctx.sides(club ? 12 : 8), cap: 'point', radius, section: tri ? (a, t) => 1 - cz(t) * 0 + (1 - cz(t)) * (-0.18 * Math.abs(Math.cos(a * 1.5)) ** 0.5 + 0.1) : null, paint: (t, a, pp) => {
    m.root(at(t), [0, 1, 0], false); const k = cz(t), cr = club ? club.r * 0.55 : 1, [f1] = k ? cells(pp[0] / cr + seed, pp[1] / cr, pp[2] / cr) : [1], dot = k * smooth(0.35, 0.15, f1), c = pal.stemAt(clamp(0.2 + t * 0.65)), v = pal.backAt(clamp(0.05 + dot * 0.5)).map(x => x * 0.5)
    m.bind(...bindAt(t)).flex(0).skin(k ? 0.65 : 0.3, k ? 0.08 : 0.45).ink(ctx.mark(c.map((x, i) => mix(x, v[i], k)), pp, t), 0.55 + 0.45 * smooth(0, 0.15, t)).glow(pal.glow, (k * (0.18 + dot * 0.75) + (1 - k) * 0.05) * ctx.lit)
  } })
  if (club) { // velvet: short nubs crowding the club; above it the thin spike with its pale florets
    const n = ctx.count(Math.round(club.r * L * (club.t1 - club.t0) * TAU / (club.r * 0.16) ** 2 * 0.25))
    for (let i = 0; i < n * 1.6; i++) { const t = mix(club.t0 + 0.02, club.t1 - 0.02, rng.next()), u = t * N, j = Math.min(N - 1, Math.floor(u)), o = add(pts[j], mul(sub(pts[j + 1], pts[j]), u - j)), a = rng.range(0, TAU), f = norm(sub(pts[j + 1], pts[j])), x = perp(f), d = add(mul(x, Math.cos(a)), mul(cross(f, x), Math.sin(a))); m.root(o, [0, 1, 0], false).bind(...bindAt(t)); turned(m, mad(o, d, radius(t) * 0.94), norm(add(d, mul(rng.dir(), 0.3))), club.r * 0.07, [[1, 0], [0.75, 1.3], [0, 2.1]], { sides: 3, paint: v => m.flex(0).skin(0.6, 0.05).ink(pal.backAt(0.06 + v * 0.18).map(x => x * 0.55)).glow(pal.glow2, v ** 3 * 0.35 * ctx.lit) }) }
    for (let i = 0; i < ctx.count(18); i++) { const t = mix(club.t1 + 0.02, Math.min(0.99, club.t1 + 0.14), i / 18), j = Math.round(t * N); m.root(pts[j], [0, 1, 0], false).bind(...bindAt(t)); turned(m, pts[j], norm(add(rng.dir(), [0, 0.4, 0])), r0 * 0.9, PROFILES.ball, { sides: 4, paint: () => m.flex(0).skin(0.5, 0.3).ink(pal.nubAt(0.6)).glow(pal.glow2, 0.25 * ctx.lit) }) }
    if (burst) { // going to seed: fluff bursts from one side, each hair with a lit seed
      const side = rng.range(0, TAU), n2 = ctx.count(120) + 10
      for (let i = 0; i < n2; i++) { const t = mix(club.t0 + 0.05, club.t1 - 0.05, rng.next()), j = Math.round(t * N), a = side + rng.range(-1.2, 1.2), f = norm(sub(pts[Math.min(N, j + 1)], pts[Math.max(0, j - 1)])), x = perp(f), d = norm(add(add(mul(x, Math.cos(a)), mul(cross(f, x), Math.sin(a))), mul(rng.dir(), 0.4))), l = club.r * rng.range(1.5, 3.5); m.root(pts[j], [0, 1, 0], false).bind(...bindAt(t)); turned(m, mad(pts[j], d, radius(t) * 0.9), d, club.r * 0.025, [[1, 0], [0.4, l / (club.r * 0.025) * 0.9], [2.5, l / (club.r * 0.025)], [0, l / (club.r * 0.025) + 2]], { sides: 3, paint: v => m.flex(l * 0.5, v, ph + a / TAU).skin(0.8, 0.3).ink(pal.threadAt(0.4 + v * 0.6)).glow(pal.glow2, v > 0.9 ? 0.9 * ctx.lit : 0.1 * ctx.lit) }) }
    }
  }
  m.held = false
  return { pts, top: pts[N], dir: norm(sub(pts[N], pts[N - 1])), bindAt, radius }
}

/** A mop of fine rays from p round axis d: umbrella, globe or fountain. Bracts at its foot. bind is the stem's at the top. */
export function mop(ctx, m, p, d, Lr, { kind = 'umbrella', n = 80, ph = 0, w = 0.003, bracts = 4 } = {}) {
  const { pal, rng } = ctx, x0 = perp(d), z0 = cross(d, x0), cone = { umbrella: [0.7, 1.75], globe: [0.1, 2.5], fountain: [0.15, 1.1] }[kind], droop = { umbrella: 0.35, globe: 0.12, fountain: 0.75 }[kind], N = ctx.k(7, 4)
  m.root(p, d); m.held = true
  const count = ctx.count(n) + 10
  for (let i = 0; i < count; i++) {
    const y = (i + 0.5) / count, th = mix(cone[0], cone[1], kind === 'umbrella' ? Math.sqrt(y) : y), a = i * 2.39996, r = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), L = Lr * rng.range(0.75, 1.1) * (kind === 'umbrella' ? 0.75 + 0.35 * Math.sqrt(y) : 1), pts = []
    let q = p, e = norm(add(mul(d, Math.cos(th)), mul(r, Math.sin(th))))
    for (let j = 0; j <= N; j++) { pts.push(q); q = mad(q, e, L / N); e = steer(e, [0, -1, 0], droop * 0.32 * (j / N + 0.3)) }
    const pa = ph + a / TAU * 0.15
    tube(m, pts, { sides: 3, cap: 'none', radius: t => w * (1.2 - t * 0.6), paint: t => m.flex(L * 0.35, t, pa).skin(0.55, 0.4).ink(t < 0.5 ? pal.leafAt(clamp(0.25 + t * 0.9)) : pal.threadAt(clamp((t - 0.5) * 1.6)), 0.5 + 0.5 * t).glow(pal.glow, t ** 4 * 0.3 * ctx.lit) })
    const e2 = norm(sub(pts[N], pts[N - 1]))
    for (let k = 0; k < 3; k++) turned(m, pts[N], norm(add(e2, mul(rng.dir(), 0.8))), w * 1.6, [[1, 0], [0.7, 3], [1.6, 4.5], [0, 6]], { sides: 3, paint: v => m.flex(L * 0.35, 1, pa).skin(0.6, 0.6).ink(v > 0.6 ? pal.tip : pal.threadAt(0.6)).glow(pal.glow2, v > 0.6 ? 0.8 * ctx.lit : 0) })
  }
  for (let i = 0; i < bracts; i++) { const a = i / bracts * TAU + 0.3, r = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), side = cross(d, r), L = Lr * rng.range(0.4, 0.7), W = Lr * 0.06; surface(m, 3, ctx.k(8, 4), (u, v) => { const x = (u - 0.5) * 2, e = norm(add(mul(d, Math.cos(0.9 + v * 0.9)), mul(r, Math.sin(0.9 + v * 0.9)))), c = add(p, mul(add(mul(d, 0.2), mul(r, 1)), v * L * 0.5)); return add(add(c, mul(e, v * L * 0.5)), mul(side, x * W * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)))) }, { thin: true, paint: (u, v) => m.flex(L * 0.2, v, ph).skin(0.7, 0.4).ink(pal.leafAt(0.4 + v * 0.4)).glow() }) }
  m.held = false
}

/** A long strap leaf from base, arching out along `out` and over. */
export function strap(ctx, m, base, out, L, W, { ph = 0, arch = 0.6, twist = 1 } = {}) {
  const { pal, rng } = ctx, N = ctx.k(16, 6), pts = []; let p = base, e = norm(add([0, 1, 0], mul(out, 0.25 + arch * 0.3)))
  for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, e, L / N); e = steer(e, norm(add(out, [0, -0.6, 0])), arch * 0.12 * (i / N + 0.2)) }
  // A stem round its own midrib: as one part rooted at its foot, a strap half the plant's height stretched on every beat.
  const tw = rng.range(-1, 1) * twist, x0 = norm(cross([0, 1, 0], out))
  m.root(base, [0, 1, 0], false); m.held = true
  surface(m, 3, N, (u, v) => { const i = Math.round(v * N), q = pts[i], d = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])), s = rotate(norm(sub(x0, mul(d, x0[0] * d[0] + x0[1] * d[1] + x0[2] * d[2]))), d, tw * v), x = (u - 0.5) * 2, w = W * (1 - v ** 3 * 0.9); return add(add(q, mul(s, x * w)), mul(cross(s, d), x * x * w * 0.35)) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2; m.root(pts[Math.round(v * N)], [0, 1, 0], false).flex(L * 0.3, v, ph).skin(0.6, 0.45).ink(pal.leafAt(clamp(0.15 + v * 0.6 + x * 0.1)), 0.5 + 0.5 * v).glow(pal.glow, (1 - smooth(0, 0.2, x)) * 0.12 * ctx.lit) } })
  m.held = false
}

/** A flattened stalk along pts that keeps its broad side in the plane whose normal is n: w(t) across, h(t) thick. */
export function flatStalk(ctx, m, pts, n, w, h, paint) {
  const N = pts.length - 1
  surface(m, ctx.sides(8), N, (u, v) => { const i = Math.round(v * N), e = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])), s = norm(cross(n, e)), a = u * TAU; return add(add(pts[i], mul(s, Math.cos(a) * w(v))), mul(n, Math.sin(a) * h(v))) }, { loop: true, paint: (u, v, p) => paint(v, u * TAU, p) })
}
/** A heart of light: a two-lobed glowing bulb where a leaf meets its stalk. */
export function heart(ctx, m, p, d, k, flex) {
  const { pal } = ctx
  turned(m, mad(p, d, -k * 0.6), d, k, [[0, 0], [0.3, 0.08], [0.56, 0.25], [0.8, 0.5], [0.95, 0.8], [1, 1.05], [0.92, 1.32], [0.7, 1.56], [0.4, 1.72], [0, 1.66]], { sides: ctx.sides(18), section: (a, v) => 1 + 0.32 * Math.abs(Math.cos(a)) ** 3 * smooth(0.4, 1, v), paint: v => { flex(); m.skin(0.85, 0.9, 0.3).ink(pal.tip.map((c, i) => mix(c, pal.glow2[i], 0.55 + 0.3 * v))).glow(pal.glow2, (0.5 + 0.45 * v) * ctx.lit) } })
}
/** A paddle blade along e in the plane with normal n, torn into strips between its veins; the midrib carries light. */
export function paddle(ctx, m, p, e, n, L, W, { strips = 16, torn = 0.3, flex, tone = 0 } = {}) {
  const { pal, rng } = ctx, N = 14, mid = []; let q = p, d = e
  for (let i = 0; i <= N; i++) { mid.push(q); q = mad(q, d, L / N); d = steer(d, [0, -1, 0], 0.012) }
  const at = v => { const f = v * N, i = Math.min(N - 1, Math.floor(f)); return add(mid[i], mul(sub(mid[i + 1], mid[i]), f - i)) }, width = v => W * Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.98)) ** 0.55
  flatStalk(ctx, m, mid, n, v => W * 0.035 * (1 - v * 0.7), v => W * 0.03 * (1 - v * 0.7), (v, a, pp) => { flex(v); m.skin(0.4, 0.5).ink(pal.leafAt(clamp(0.55 + v * 0.3))).glow(pal.glow, 0.5 * ctx.lit) })
  for (const side of [1, -1]) for (let k = 0; k < strips; k++) {
    const v0 = (k + 0.08) / strips, v1 = (k + 0.92) / strips, reach = rng.chance(torn) ? rng.range(0.55, 0.9) : 1, ang = 0.35
    surface(m, 1, ctx.k(5, 3), (u, t) => { const v = mix(v0, v1, u) + t * ang * (W / L) * 0.6, b = at(Math.min(1, v)), s = norm(cross(n, norm(sub(at(Math.min(1, v + 0.02)), at(Math.max(0, v - 0.02)))))); return add(add(b, mul(s, side * t * width(v) * reach)), mul(n, t * t * W * 0.12 * Math.sin(k * 1.7 + side))) }, { thin: true, paint: (u, t) => { const v = mix(v0, v1, u); flex(0.5 + v * 0.5); const vein = Math.abs(u - 0.5) * 2; m.skin(0.75, 0.45).ink(pal.leafAt(clamp(0.3 + tone + v * 0.35 + t * 0.2)).map(c => c * (0.75 + 0.25 * t)), 0.6 + 0.4 * t).glow(pal.glow, (smooth(0.85, 1, t) * 0.35 + (1 - smooth(0, 0.15, t)) * 0.3) * ctx.lit) } })
  }
}
/** A palmate leaf at p: segments fan out in the plane with normal n round the stalk's line e, pleated, their tips split and drooping. */
export function palmLeaf(ctx, m, p, e, n, R, { segs = 30, spread = 1.4, flex, tone = 0 } = {}) {
  const { pal, rng } = ctx, s0 = norm(cross(n, e))
  for (let k = 0; k < segs; k++) {
    const th = (k / (segs - 1) - 0.5) * 2 * spread, dir = norm(add(mul(e, Math.cos(th)), mul(s0, Math.sin(th)))), side = norm(cross(n, dir)), L = R * (0.75 + 0.25 * Math.cos(th * 0.8)) * rng.range(0.9, 1.05), W = R * Math.PI * spread / segs * 0.62, fold = (k % 2 ? 1 : -1) * W * 0.5, droop = smooth(0.5, 1.6, Math.abs(th)) * 0.5 + 0.15
    surface(m, 2, ctx.k(9, 4), (u, v) => { const x = (u - 0.5) * 2, split = v > 0.8 ? Math.sign(x || 1) * (v - 0.8) * W * 1.4 : 0, w = W * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.9)) ** 0.5; return add(add(add(p, mul(dir, v * L)), mul(side, x * w * 0.5 + split)), add(mul(n, (1 - Math.abs(x)) * fold * (1 - v * 0.5)), [0, -v * v * L * droop, 0])) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2; flex(0.55 + v * 0.45); m.skin(0.7, 0.5).ink(pal.leafAt(clamp(0.3 + tone + v * 0.45)).map(c => c * (0.7 + 0.3 * x)), 0.6 + 0.4 * v).glow(pal.glow, ((1 - x) * 0.25 * (1 - v) + smooth(0.92, 1, v) * 0.3) * ctx.lit) } })
  }
}
/** An eye leaf: an oval in the plane with normal n, ringed in colour round a lit middle, like the eye of a tail feather. */
export function eyeLeaf(ctx, m, p, e, n, L, W, { flex } = {}) {
  const { pal } = ctx, s = norm(cross(n, e))
  surface(m, ctx.k(12, 6), ctx.k(12, 6), (u, v) => { const x = (u - 0.5) * 2, w = W * Math.sin(Math.PI * Math.min(1, 0.03 + v * 0.97)) ** 0.7; return add(add(add(p, mul(e, v * L)), mul(s, x * w)), mul(n, x * x * w * 0.25)) }, { thin: true, paint: (u, v) => { const x = (u - 0.5) * 2, r = Math.hypot(x * 0.9, (v - 0.62) * 2.2), ring = Math.cos(r * 9) * 0.5 + 0.5; flex(0.55 + v * 0.45); m.skin(0.7, 0.6, 0.35).ink(r < 0.3 ? pal.throat : ring > 0.5 ? pal.discAt(clamp(0.5 + r * 0.5)) : pal.leafAt(clamp(0.4 + v * 0.4)), 0.7 + 0.3 * v).glow(r < 0.3 ? pal.glow2 : pal.glow, (r < 0.3 ? 0.85 : smooth(0.85, 1, ring) * 0.3) * ctx.lit) } })
}
