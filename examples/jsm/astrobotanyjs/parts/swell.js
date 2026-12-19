// Bodies: sacs, eggs, chambers, gulping tubes. Organs that learned to photosynthesise.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, smax, smin } from '../core/implicit.js'

/** Directions spread evenly over a sphere. */
export const sphere = (n, fn) => { for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * GOLDEN; fn([Math.cos(a) * r, y, Math.sin(a) * r], i) } }

/** Pack balls of very different sizes on and around a spine, each touching one already there. Returns [{ p, r, from }]. */
export function pile(rng, { count, spine, big, small, tight = 0.82, floor = 0 }) {
  const out = []
  for (let i = 0; i < count; i++) {
    const k = i / count, r = mix(big, small, k ** 0.55) * rng.range(0.75, 1.2); let best = null, score = -1e9
    for (let tries = 0; tries < 26; tries++) {
      let p, from = -1
      if (!out.length) p = [spine(0)[0], floor + r * 0.7, spine(0)[2]]
      else { from = Math.floor(rng.next() * out.length); const q = out[from], aim = spine(clamp((i + 1) / (count * 0.45))); p = mad(q.p, i < count * 0.45 ? steer(rng.dir(), sub(aim, q.p), rng.range(0.2, 0.8)) : rng.dir(), (q.r + r) * tight) }
      if (p[1] < floor + r * 0.55) p = [p[0], floor + r * 0.55, p[2]]
      let over = 0, touch = 0; for (const q of out) { const g = dist(p, q.p) - (q.r + r) * tight; if (g < -1e-6) over -= g; if (g < r * 0.15) touch++ }
      const near = i < count * 0.45 ? dist(p, spine(clamp((i + 1) / (count * 0.45)))) * 1.6 : Math.min(...[0, 0.2, 0.4, 0.6, 0.8, 1].map(t => dist(p, spine(t)))), s = -over * 9 / r + Math.min(3, touch) * 0.35 - near / big * 0.5
      if (s > score) { score = s; best = { p, r, from } }
    }
    out.push(best)
  }
  return out
}

/** One wet, pearly ball with a dimpled pole. `clear` shows what is inside; `from` is where it hangs from, so it opens and shrinks from there. */
export function ball(ctx, m, p, r, dir, { tone = 0.5, clear = false, dent = 0.12, glow = 0, seed = 0, rim = 0.3, from } = {}) {
  const f = frame(p, dir), pal = ctx.pal, nu = ctx.k(r / ctx.height > 0.07 ? 34 : r / ctx.height > 0.03 ? 18 : 11, 7), nv = ctx.k(r / ctx.height > 0.07 ? 20 : r / ctx.height > 0.03 ? 11 : 7, 5)
  m.at(f, r); if (from) m.anchor(from, f.y)
  surface(m, nu, nv, (u, v) => { const a = u * TAU, b = v * Math.PI, k = 1 - dent * Math.exp(-((Math.PI - b) ** 2) * 9) + 0.02 * Math.sin(a * 5 + seed) * Math.sin(b); return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * k, Math.sin(a) * Math.sin(b) * k] }, {
    loop: true, glass: clear, paint: (u, v, q) => {
      const n = fbm(q[0] * 1.7 + seed, q[1] * 1.7, q[2] * 1.7, 3), pole = smooth(0.8, 1, v), mer = Math.abs(Math.cos(u * TAU * 4 + n * 3)) ** 10 * Math.sin(Math.PI * v)
      m.flex(0.05, v, seed).ink(ctx.mark(pal.discAt(clamp(tone + n * 0.5 + pole * rim)), m.world(q), 0.6), clear ? 1 : 0.5 + 0.5 * smooth(-1, 0.3, q[1])).skin(clear ? 0.9 - mer * 0.35 : 0.65, 0.95, clear ? 0.3 : 0.25).glow(pal.glow, clamp(pole * 0.8 * glow + mer * glow * 0.35 + glow * 0.12) * ctx.lit)
    },
  })
}
/** A lit seed, or a curled embryo, for the inside of a clear ball. hold: a point on the ball's wall it is tied to by a cord, so
 *  it never floats; axis: the ball's own axis, so ball, cord and embryo grow and beat as one. */
export function embryo(ctx, m, p, r, stage, seed, { hold, axis } = {}) {
  const pal = ctx.pal, f = frame(p, [Math.sin(seed * 9), 0.8, Math.cos(seed * 9)]); m.at(f, r); if (axis) m.anchor(p, axis)
  // The cord runs from the embryo to the wall with a little sag, flares and ends in a pad; its swing fades to the wall's.
  const cord = (from, al) => { if (!hold) return; const d = sub(hold, p), e = [dot(d, f.x) / r, dot(d, f.y) / r, dot(d, f.z) / r], k = norm(sub(e, from)), sag = mul(perp(k), 0.08)
    tube(m, [0, 0.35, 0.7, 1].map(t => add(add(from, mul(sub(e, from), t)), mul(sag, Math.sin(t * Math.PI)))), { sides: ctx.sides(5), cap: 'none', radius: t => mix(0.035, 0.06, t ** 3), paint: t => m.flex(0.05, al * (1 - t), seed).skin(0.6, 0.6).ink(pal.threadAt(0.3 + t * 0.5)).glow(pal.glow, (0.25 + 0.4 * (1 - t)) * ctx.lit) })
    turned(m, mad(e, k, 0.02), mul(k, -1), 0.06, [[1.3, 0], [1.2, 0.3], [0.6, 0.7], [0, 0.8]], { sides: ctx.sides(6), paint: () => m.flex(0).ink(pal.threadAt(0.9)).glow(pal.glow, 0.25 * ctx.lit) }) }
  if (stage < 0.33) { turned(m, [0, -0.3, 0], [0, 1, 0], 0.3, PROFILES.ball, { sides: ctx.sides(10), paint: v => m.skin(0.7, 0.8).flex(0.05, 1, seed).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }); return cord([0, -0.3, 0], 1) } // from the seed's lower pole
  const turns = mix(1.9, 0.9, stage), pts = Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = t * turns * TAU, q = mix(0.12, 0.55, t); return [Math.cos(a) * q, (t - 0.5) * 0.35, Math.sin(a) * q] })
  tube(m, pts, { sides: ctx.sides(8), radius: t => mix(0.15, 0.03, t) * (1 + 0.15 * Math.sin(t * 40)), paint: t => m.skin(0.7, 0.8).flex(0.12, t, seed).ink(pal.discAt(0.2 + t * 0.7)).glow(t < 0.2 ? pal.glow2 : pal.glow, (0.35 + 0.65 * (1 - t)) * ctx.lit) })
  cord(pts[3], 0) // from inside the body, so it leaves through its skin
  for (let i = 0; i < 9; i++) { const q = pts[4 + i * 2 > 21 ? 21 : 4 + i * 2]; for (const s of [-1, 1]) turned(m, q, norm([q[0] * 0.6, s * 0.9, q[2] * 0.6]), 0.035, PROFILES.drop, { sides: 5, paint: v => m.flex(0.12, i / 9, seed).ink(pal.threadAt(v)).glow(pal.glow, v * 0.5 * ctx.lit) }) }
}

/** Thick vessels that fork over a body. onto(p) -> { p, n } pulls a point to the skin. pivot(p) gives each point the pivot of the body
 *  under it, and beat that body's rhythm: the light still runs along the vessels, but they beat in step with the skin they lie on. */
export function vessels(ctx, m, starts, onto, { length, radius, levels = 3, wander = 0.5, along0 = 0, span = 1, glow = 0.8, pivot, beat = 0 }) {
  const rng = ctx.rng, pal = ctx.pal
  const go = (p, d, L, r, level, s0, ph) => {
    const N = ctx.k(9, 5), pts = []; let q = onto(p)
    for (let i = 0; i <= N; i++) { pts.push(mad(q.p, q.n, r * 0.35)); d = norm(add(d, mul(rng.dir(), wander * 0.5))); d = norm(sub(d, mul(q.n, d[0] * q.n[0] + d[1] * q.n[1] + d[2] * q.n[2]))); q = onto(mad(q.p, d, L / N)) }
    const s1 = Math.min(1, s0 + span / (levels + 1)); tube(m, pts, { keepRoot: true, sides: ctx.sides(7), radius: t => r * mix(1, level === levels ? 0.15 : 0.66, t), cap: 'point', paint: (t, a, p) => { const s = mix(s0, s1, t), al = along0 + s * (1 - along0); if (pivot) m.root(pivot(p), [0, 1, 0], true).bind(m.b[0], beat + al * 0.22); m.flex(0, al, ph).skin(0.5, 0.8).ink(pal.stemAt(0.3 + s * 0.7)).glow(pal.glow, glow * (1 - 0.5 * s) * ctx.lit) } })
    if (level < levels) for (let i = 0, k = rng.int(2, 3); i < k; i++) go(q.p, norm(rotate(d, q.n, (i - (k - 1) / 2) * rng.range(0.7, 1.2))), L * rng.range(0.6, 0.85), r * 0.66, level + 1, s1, ph + i * 0.05)
  }
  starts.forEach(({ p, d }, i) => go(p, d, length * rng.range(0.8, 1.2), radius, 0, 0, i / starts.length))
}
/** Melted union of balls as an implicit body: { near, min, max, pull(p) } */
export function blob(balls, blend = 0.5, shape = d => d) {
  const R = Math.max(...balls.map(b => b.r)), at = (list, x, y, z) => { let d = 1e3; for (const b of list) { const s = b.s ?? [1, 1, 1], e = (Math.hypot((x - b.p[0]) / s[0], (y - b.p[1]) / s[1], (z - b.p[2]) / s[2]) - b.r) * Math.min(...s); d = d > 900 ? e : smin(d, e, blend * Math.min(b.r, R) + 1e-6) } return shape(d, x, y, z) }
  const f = (x, y, z) => at(balls, x, y, z), min = [0, 1, 2].map(i => Math.min(...balls.map(b => b.p[i] - b.r * (b.s?.[i] ?? 1) * 1.15))), max = [0, 1, 2].map(i => Math.max(...balls.map(b => b.p[i] + b.r * (b.s?.[i] ?? 1) * 1.15)))
  return { min, max, f, near: (x, y, z, Q) => { const l = balls.filter(b => Math.hypot(b.p[0] - x, b.p[1] - y, b.p[2] - z) - b.r * Math.max(...(b.s ?? [1])) * 1.1 < Q + blend * b.r); return l.length ? (X, Y, Z) => Math.max(at(l, X, Y, Z), -Y) : null },
    pull(p) { let q = p; for (let i = 0; i < 4; i++) { const e = R * 0.02, d = f(...q), n = norm([f(q[0] + e, q[1], q[2]) - f(q[0] - e, q[1], q[2]), f(q[0], q[1] + e, q[2]) - f(q[0], q[1] - e, q[2]), f(q[0], q[1], q[2] + e) - f(q[0], q[1], q[2] - e)]); q = mad(q, n, -d * 0.9); if (i === 3) return { p: q, n } } } }
}
