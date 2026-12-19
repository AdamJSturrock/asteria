// Shared kit for the alien Earth trees: hand-built trunks and limbs that carry their own sway, and spots to hang things from.
import { add, clamp, cross, lerp, mad, mix, mul, norm, perp, sub, TAU } from '../core/math.js'
import { frames, tube, turned } from '../core/shapes.js'

/** A stand-in skeleton for the stock roots, round a foot of radius r. */
export const foot = (r, p = [0, 0, 0]) => ({ limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, r, 0]), r, t: 0.05, flex: 0.05, phase: 0 }], depth: 0 }], tips: [] })

/** Walk n steps of L / n from p; turn(d, t, p) gives the next direction. */
export function walk(p, d, L, n, turn) { const pts = [p]; for (let i = 1; i <= n; i++) { p = mad(p, d, L / n); pts.push(p); if (turn) d = norm(turn(d, i / n, p)) } return pts }

/**
 * A trunk or limb along pts. R(t) radius, bind(t) -> [flex, phase] so it sways with what it grows from, color(t, a, p, n), glow(t, a, p, n) -> [rgb, amount].
 * swing(t) -> [amount, along, phase] lets the limb itself move like an arm (restless, wave).
 * Returns { fs, at(t) -> { p, dir, x, z, r, flex, phase, t }, out(t, a) -> point on the skin at angle a }.
 */
export function wood(ctx, m, pts, R, { bind = t => [t, 0], color, glow, section, twist = 0, sides = 12, skin = [0.2, 0.4], cap = 'round', ao = 1, swing } = {}) {
  const fs = frames(pts), N = fs.length - 1, row = t => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, a = fs[i], b = fs[i + 1]; return { o: lerp(a.o, b.o, u), y: norm(lerp(a.y, b.y, u)), x: a.x, z: a.z, t: mix(a.t, b.t, u) } }
  m.at(); m.skin(...skin); m.held = false
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, twist, section, radius: R,
    paint: (t, a, p, n) => { const f = row(t), [fl, ph] = bind(t), sw = swing?.(t); m.root(f.o, [0, 1, 0], false).bind(fl, ph); sw ? m.flex(...sw) : m.flex(0); const g = glow?.(t, a, p, n); g ? m.glow(g[0], g[1]) : m.glow(); m.ink(color ? color(t, a, p, n) : ctx.pal.stemAt(t), ctx.ground(p) * (typeof ao === 'function' ? ao(t, a, p, n) : ao)) },
  })
  const at = t => { const f = row(t), [fl, ph] = bind(t); return { p: f.o, dir: f.y, x: f.x, z: f.z, r: R(t), flex: fl, phase: ph, t } }
  return { fs, at, out: (t, a, k = 1) => { const q = at(t); return { ...q, p: add(q.p, add(mul(q.x, Math.cos(a) * q.r * k), mul(q.z, Math.sin(a) * q.r * k))), n: norm(add(mul(q.x, Math.cos(a)), mul(q.z, Math.sin(a)))) } } }
}

/** Unit direction round axis d at angle a. */
export const around = (d, a) => { const x = perp(d), z = cross(d, x); return norm(add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))) }

/** A turned part in the glass list: clear rods, needles, beads. */
export function glassTurned(m, p, d, size, profile, opts) { m.glass(true); turned(m, p, d, size, profile, opts); m.glass(false) }

/** Point at s of a Grower limb after done(): { p, r, dir, flex, phase, t }. */
export function on(limb, s) {
  const n = limb.nodes, f = clamp(s) * (n.length - 1), i = Math.min(n.length - 2, Math.floor(f)), u = f - i, a = n[i], b = n[i + 1]
  return { p: lerp(a.p, b.p, u), r: mix(a.r, b.r, u), dir: norm(sub(b.p, a.p)), flex: mix(a.flex, b.flex, u), phase: mix(a.phase, b.phase, u), t: mix(a.t, b.t, u) }
}
export const ring = (n, fn, a0 = 0) => { for (let i = 0; i < n; i++) fn(i, a0 + i / n * TAU) }
/** n + 1 points of fn(t), t 0..1. */
export const line = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
/** Short root flares round a foot, sinking into the ground, painted by color(t) from the trunk outwards. */
export function flares(ctx, m, p0, r0, n, color, { reach = [3, 6], skin = [0.25, 0.4] } = {}) {
  const { rng } = ctx, a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), d = [Math.cos(a), 0, Math.sin(a)], l = r0 * rng.range(...reach); wood(ctx, m, line(ctx.k(8, 5), t => [p0[0] + d[0] * (r0 * 0.5 + l * t), r0 * 1.6 * (1 - t) ** 2, p0[2] + d[2] * (r0 * 0.5 + l * t)]), t => r0 * 0.45 * (1 - t * 0.8), { sides: 7, cap: 'point', bind: () => [0, 0], skin, color }) }
}
