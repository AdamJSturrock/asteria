// Team harvest: plants people grow and keep, answered by aliens. Shared pieces: canes, blades, pearls, and the way
// a part rides on a stalk that bends, so ears, leaves and fruit move with it and nothing comes loose.
import { add, clamp, cross, dist, frame, mad, mix, mul, norm, rotate, smooth, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ride } from './ride.js'

/** Two integers to 0..1, for colour that changes kernel by kernel. */
export const hash2 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
/** The level part of a direction. */
export const level = d => { const l = Math.hypot(d[0], d[2]); return l > 1e-4 ? [d[0] / l, 0, d[2] / l] : [1, 0, 0] }
export const hair = h => [[1, 0], [0.55, h * 0.55], [0, h]]
export const GRAIN = [[0.3, 0], [0.82, 0.45], [1, 1.2], [0.86, 2], [0.45, 2.7], [0, 3.1]]

/**
 * Draw fn() as one part that pivots at base, then give every vertex it wrote the motion rule(p) -> [amount, along, phase].
 * Set bind() first: the part keeps the sway of the stem it sits on.
 */
export function hang(m, base, dir, rule, fn) { m.at().root(base, dir); m.held = true; ride(m, rule, fn); m.held = false; m.at() }
/** The rule for a part at the top of a stalk: it moves with the tip and its far end drifts further. */
export const onTip = (base, L, A, ph, more = 0.5) => p => [A * (1 + more * clamp(dist(p, base) / L)), 1, ph]
/** The rule for a part halfway up: it starts where the stalk is and lags behind it, tip last. */
export const onSide = (base, L, A, t0, ph, k = 0.7) => p => [A, t0 + (1 - t0) * k * clamp(dist(p, base) / L), ph]
/** Paint for things people made (posts, wires, urns): the pivot is the point itself, so they never sway, grow or wilt. */
export const made = (m, p) => m.root(p, [0, 1, 0], false).bind(0, 0).flex(0)
/**
 * For a tube along frames fs: pin(t) makes the ring at t a stem that pivots on its own middle. A stalk built this way swells
 * with the plant but never squeezes or stretches like a head, so what sits on its end stays there. Call it first in paint.
 */
export const spine = (m, fs) => { const n = fs.length - 1; return t => { let lo = 0, hi = n; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (fs[k].t <= t) lo = k; else hi = k } return m.root((t - fs[lo].t <= fs[hi].t - t ? fs[lo] : fs[hi]).o, [0, 1, 0], false) } }

/**
 * A stalk or cane along pts. Its own swing is amp at the top, so the whole stalk bends rather than only leaning.
 * joints: swollen pale rings at fractions of its length, which carry light. Returns { fs, at(t), L }.
 */
export function cane(ctx, m, pts, { r0, r1, joints = [], k = 1, f0 = 0, phase = 0, amp = 0, sides = 7, tone = [0.06, 1], lit = 0.35, flute = 0, gloss = 0.55 } = {}) {
  const fs = frames(pts), n = fs.length - 1, pal = ctx.pal, L = fs.length_, at = t => fs[Math.round(clamp(t) * n)], jw = Math.max(r0 * 2.2 / L, 1.3 / n)
  const J = t => { let s = 0; for (const j of joints) { const x = (t - j) / jw; s = Math.max(s, Math.exp(-x * x)) } return s }
  m.at()
  tube(m, fs, {
    sides: ctx.sides(sides), keepRoot: true, cap: 'round', section: flute ? a => 1 - flute * Math.abs(Math.cos(a * 3)) ** 2 : undefined,
    radius: t => mix(r0, r1, t) * (1 + 0.3 * J(t)) * (1 + 0.6 * Math.exp(-t * L / (r0 * 2.5))),
    paint: (t, a, p) => { const f = at(t), j = J(t), c = pal.stemAt(mix(tone[0], tone[1], t)); m.root(f.o, [0, 1, 0], false).bind(f0 + t * k, phase).flex(amp, t, phase).skin(0.3, gloss).ink(ctx.mark(c.map((x, i) => mix(x, pal.rim[i], j * 0.55)), p, t), ctx.ground(p)).glow(pal.glow, j * lit * ctx.lit) },
  })
  return { fs, at, L }
}

/**
 * A strap leaf: sheathes the stem at its base, arches out along `out` and droops, folded on its midrib.
 * Draw it inside hang() so it moves with the stem it grows from.
 */
export function blade(ctx, m, p, d, out, L, W, { droop = 0.8, twist = 0.5, fold = 0.3, tone = 0, glow = 0.3, ruffle = 0, tip = 0.92 } = {}) {
  const { pal, rng } = ctx, N = ctx.k(14, 5), pts = [], h = level(out); let q = p, e = d
  for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, L / N); e = norm(add(e, add(mul(h, droop * 0.6 / N), [0, -droop * 2.4 / N * (i / N), 0]))) }
  const fs = frames(pts), tw = rng.range(-1, 1) * twist * 2, s0 = norm(cross([0, 1, 0], h)), wv = rng.range(14, 26)
  surface(m, ctx.k(4, 2), N, (u, v) => {
    const f = fs[Math.round(v * N)], x = (u - 0.5) * 2, w = W * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.9)) ** 0.6) * (1 - smooth(0.55, 1, v) * tip), s = rotate(s0, f.y, tw * v), nn = cross(s, f.y)
    return add(f.o, add(mul(s, x * w * 0.5), mul(nn, Math.abs(x) * w * fold + (ruffle ? Math.sin(v * wv + x) * ruffle * w * x * x : 0))))
  }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.25, x); m.skin(0.75, 0.5).ink(pal.leafAt(clamp(0.12 + v * 0.62 + tone + x * 0.12)).map(c => c * (0.82 + 0.18 * mid)), 0.5 + 0.5 * smooth(0, 0.4, v)).glow(pal.glow, mid * glow * v * ctx.lit) } })
  return pts
}

/** A bead of fruit: clear with a lit seed inside, or solid and glossy. */
export function pearl(ctx, m, p, r, dir, { tone = 0.5, clear = true, lit = 0.8, seed = 0, squash = 1.08 } = {}) {
  const pal = ctx.pal, f = frame(p, dir), nu = ctx.k(10, 5), nv = ctx.k(7, 4)
  if (clear) turned(m, mad(p, f.y, -r * 0.42), f.y, r * 0.42, PROFILES.ball, { sides: ctx.sides(6), paint: () => m.skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, lit * ctx.lit) })
  surface(m, nu, nv, (u, v) => { const a = u * TAU, b = v * Math.PI, k = r * (1 + 0.04 * Math.sin(a * 3 + seed)); return add(p, add(mul(f.x, Math.cos(a) * Math.sin(b) * k), add(mul(f.y, -Math.cos(b) * k * squash), mul(f.z, Math.sin(a) * Math.sin(b) * k)))) },
    { loop: true, glass: clear, paint: (u, v) => m.skin(clear ? 0.9 : 0.65, 0.95, 0.25).ink(pal.discAt(clamp(tone + v * 0.3))).glow(pal.glow, (clear ? 0.12 : 0.3 * v * v) * lit * ctx.lit) })
}
