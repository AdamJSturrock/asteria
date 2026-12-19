// Arms: everything long and soft that trails from a floating, rolling or rooted body, at any angle.
import { add, clamp, cross, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'

export const ARMS = ['thread', 'bead', 'ribbon', 'feather', 'fork', 'club', 'coil']
/**
 * arm(ctx, mesh, p, d, length, width, { kind, phase, goal, pull, wob, hold, sway }) in world space.
 * goal: where it would rather point, pull how strongly (0 straight .. 4 at once). wob: loose curves. hold: keep the pivot already set on the mesh
 * (for arms on a beating bell), otherwise it grows out of its own root. sway: how far the tip may drift, in lengths.
 */
export function arm(ctx, m, p, d, L, w, { kind = 'thread', phase = 0, goal = [0, -1, 0], pull = 1.4, wob = 0.16, hold = false, sway = 0.34, ink, tip = 1 } = {}) {
  const { pal, rng } = ctx, N = ctx.k({ coil: 34, ribbon: 44 }[kind] ?? 20, 8), pts = [], q = rng.range(0, TAU), f = rng.range(0.6, 1.6), held = m.held, color = ink ?? pal.threadAt; let e = d, at = p
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(at); at = mad(at, e, L / N); e = norm(add(steer(e, goal, pull / N), [Math.cos(q + t * 7 * f) * wob * 0.5, Math.sin(q * 1.7 + t * 5 * f) * wob * 0.3, Math.sin(q + t * 7 * f) * wob * 0.5])) }
  if (kind === 'coil') { const fs = frames(pts); for (let i = 0; i <= N; i++) { const t = i / N, a = t * 34 + q, r = L * 0.03 * smooth(0.1, 0.5, t) * (1.1 - t * 0.5); pts[i] = add(fs[i].o, add(mul(fs[i].x, Math.cos(a) * r), mul(fs[i].z, Math.sin(a) * r))) } }
  if (!hold) m.root(p, d); m.held = true
  const set = t => m.flex(L * sway, t, phase), glow = t => m.glow(t > 0.82 ? pal.glow2 : pal.glow, (t > 0.82 ? 0.75 : 0.15 + t * 0.25) * ctx.lit)
  if (kind === 'ribbon') {
    const fs = frames(pts), ruff = rng.range(2.5, 5), W = w * 7
    surface(m, ctx.k(6, 4), N, (u, v) => { const k = fs[Math.round(v * N)], x = (u - 0.5) * 2, b = W * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.9)) ** 0.6 * (1 - v * 0.35), edge = Math.abs(x) ** 1.5 * Math.sin(v * ruff * TAU + (x > 0 ? 0 : 1.7)) * b * 0.55; return add(k.o, add(mul(k.x, x * b * 0.5), mul(k.z, edge))) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2; set(v); m.skin(0.9, 0.5).ink(pal.discAt(clamp(0.35 + v * 0.4 + x * 0.3))).glow(pal.glow, (smooth(0.8, 1, x) * 0.5 + (1 - smooth(0, 0.25, x)) * 0.45) * ctx.lit) } })
  } else {
    tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => w * (kind === 'bead' ? 0.5 + 0.1 * Math.sin(t * 90) : (1.15 * (1 - t) ** 0.7 + 0.18)) * (kind === 'club' ? 1 + 3 * Math.exp(-((t - 0.93) ** 2) * 260) : 1), paint: t => { set(t); m.skin(0.65, 0.6).ink(color(t), 0.6 + 0.4 * t); glow(t) } })
    const dirAt = i => norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)]))
    if (kind === 'bead') for (let i = 1, n = ctx.count(16) + 3; i <= n; i++) { const t = i / n, j = Math.round(t * N), u = j / N; set(u); turned(m, pts[j], dirAt(j), w * mix(2.4, 1, t) * (i % 3 ? 0.75 : 1.2), PROFILES.ball, { sides: ctx.sides(8), paint: v => m.skin(0.8, 0.9).ink(pal.nubAt(0.3 + 0.7 * t)).glow(i % 3 ? pal.glow : pal.glow2, (i % 3 ? 0.35 : 0.85) * ctx.lit) }) }
    if (kind === 'feather') for (let i = 0, n = ctx.count(58) + 8; i < n; i++) { const t = mix(0.1, 0.98, i / n), j = Math.round(t * N), u = j / N, k = dirAt(j), x = perp(k), s = i % 2 ? 1 : -1, a = q + t * 2, side = norm(add(mul(x, Math.cos(a) * s), add(mul(cross(k, x), Math.sin(a) * s), mul(k, 0.55)))); turned(m, pts[j], side, L * 0.0035 + w * 0.2, [[1, 0], [0.8, 7], [0, 20 * Math.sin(Math.PI * (0.12 + t * 0.86)) ** 0.6]], { sides: 4, paint: v => { set(u); m.skin(0.7, 0.4).ink(pal.threadAt(0.3 + v * 0.7)).glow(pal.glow, v * 0.5 * ctx.lit) } }) }
    if (kind === 'fork') for (let i = 0; i < 4; i++) { const t = 0.45 + i * 0.14, j = Math.round(t * N), u = j / N, k = dirAt(j), x = perp(k), a = q + i * 2.4; let o = pts[j], g = norm(add(k, add(mul(x, Math.cos(a)), mul(cross(k, x), Math.sin(a))))); const l = L * 0.3 * (1.2 - t * 0.6), sub2 = []; for (let b = 0; b <= 7; b++) { sub2.push(o); o = mad(o, g, l / 7); g = steer(g, goal, 0.16) } tube(m, sub2, { sides: 5, cap: 'point', radius: s => w * 0.5 * (1.1 - s), paint: s => { const T = Math.min(1, u + s * (1 - u)); set(T); m.ink(color(T)); glow(T) } }) }
    if (kind === 'thread' || kind === 'coil') { set(1); turned(m, pts[N], dirAt(N), w * 1.7 * tip, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) }
  }
  m.held = held; return pts
}
