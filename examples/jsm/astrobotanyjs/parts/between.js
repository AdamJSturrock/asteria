// Parts for team between: half plant, half creature. Bones, husks, digits, valves and wings.
import { add, clamp, cross, dot, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { frames, surface } from '../core/shapes.js'

/** Give every vertex fn() writes one pivot, so a whole body breathes, beats or shuts about one point. part: 0 stem, 1 part. */
export function hold(m, p, a, fn, part = 1) {
  const from = m.n; fn(); const R = m.rootA
  for (let i = from; i < m.n; i++) { const j = i * 7; R[j] = p[0]; R[j + 1] = p[1]; R[j + 2] = p[2]; R[j + 3] = a[0]; R[j + 4] = a[1]; R[j + 5] = a[2]; R[j + 6] = part }
}

/**
 * Roots lie in the soil. Whatever fn() draws becomes stem that only thickens, about a point just under its own skin, so it never
 * beats or slides over the ground and whatever touches it stays put.
 */
export function anchored(m, fn, depth) {
  const from = m.n; fn(); const R = m.rootA, P = m.posA, N = m.norA
  for (let i = from; i < m.n; i++) { const j = i * 7, k = i * 3; for (let c = 0; c < 3; c++) R[j + c] = P[k + c] - N[k + c] * depth; R[j + 6] = 0 }
}

/**
 * Whatever fn() draws beats in one phase. The core lags a part's beat by how far along it a vertex is, which shears a frill or a
 * mouth away from a body that pivots far off. So along becomes 1 everywhere and each vertex's own swing is scaled by its old along:
 * it still sways as far, the tip more than the root.
 */
export function together(m, fn) {
  const from = m.n; fn(); const B = m.bindA, S = m.skinA
  for (let i = from; i < m.n; i++) { B[i * 4 + 2] *= S[i * 4 + 3] ** 1.35; S[i * 4 + 3] = 1 }
}

/** Frames along a path whose x keeps facing `side` (a vector, or (t, i) => vector): flat bones keep their broad faces where they belong. */
export const sided = (pts, side) => frames(pts).map((f, i) => { const s = typeof side === 'function' ? side(f.t, i) : side, x = norm(sub(s, mul(f.y, dot(s, f.y)))); return { ...f, x, z: cross(x, f.y) } })

/** A swelling at each of n joints along t: 1 between them, 1 + k on them. */
export const knuckle = (t, n, k = 0.25, w = 60) => { const f = t * n % 1; return 1 + k * Math.exp(-((f - 0.5) ** 2) * w) }

/** The middle of a tube's ring at t, which runs by length along its path: what a stem built ring by ring pivots on. */
export function centre(pts) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]))
  return t => { const s = clamp(t) * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < s) i++; return lerp(pts[i - 1], pts[i], clamp((s - L[i - 1]) / ((L[i] - L[i - 1]) || 1))) }
}

/** Point at fractional index f of a list of points. */
export const at = (pts, f) => { const k = clamp(f, 0, pts.length - 1), i = Math.min(pts.length - 2, Math.floor(k)); return lerp(pts[i], pts[i + 1], k - i) }

/** A 2D turtle path in a plane: start point o, axes X (first heading) and Y (turns towards it), turn(s) radians per unit length. */
export function turtle(o, X, Y, L, n, turn, a0 = 0) {
  const pts = [o]; let p = o, a = a0
  for (let i = 1; i <= n; i++) { const s = (i - 0.5) / n; a += turn(s) * L / n; p = add(p, add(mul(X, Math.cos(a) * L / n), mul(Y, Math.sin(a) * L / n))); pts.push(p) }
  return pts
}

/**
 * A thin skin stretched between two rails of points (same length), part of the way up, with a torn, sagging free edge.
 * rails A, B; from, to: fractional indices; bulge(u, v) -> offset vector; paint(u, v, f, p).
 */
export function veil(m, A, B, { from = 0, to, nu = 8, nv = 12, sag = 0, bulge, paint, seed = 0, glass = false }) {
  surface(m, nu, nv, (u, v) => {
    const top = to - sag * Math.sin(Math.PI * u) * (0.7 + 0.6 * Math.abs(Math.sin(u * 7.3 + seed))), f = mix(from, top, v), p = lerp(at(A, f), at(B, f), u)
    return bulge ? add(p, bulge(u, v, f)) : p
  }, { thin: !glass, glass, paint: paint && ((u, v, p) => paint(u, v, mix(from, to - sag * Math.sin(Math.PI * u), v), p)) })
}

/** A curl of light: dots running along an inner face. 1 on the dots, 0 between. */
export const dots = (t, n, sharp = 8) => (0.5 + 0.5 * Math.sin(t * n * TAU)) ** sharp

/** Smooth 0..1 bell over [a, b]. */
export const bell = (a, b, x) => { const t = clamp((x - a) / (b - a)); return Math.sin(Math.PI * t) }


/**
 * A clear hanging sac with a gathered neck at the top and lit vessels down its sides: what lives inside shows through.
 * c middle, r radius, up the way to the neck. Returns the neck point.
 */
export function sac(ctx, m, c, r, up = [0, 1, 0], { tall = 1.25, veins = 7, tone = 0.45, seed = 0 } = {}) {
  const { pal } = ctx, y = norm(up), x = norm(Math.abs(y[1]) < 0.9 ? cross(y, [0, 1, 0]) : cross(y, [1, 0, 0])), z = cross(x, y), H = r * tall * 2
  const prof = v => Math.sin(Math.PI * Math.min(1, v * 0.88 + 0.04)) ** 0.75 * (1.08 - 0.42 * v) + 0.1 * smooth(0.82, 1, v) * Math.sin((v - 0.82) * 17)
  const P = (a, v) => { const k = r * prof(v) * (1 + 0.03 * Math.sin(a * veins + v * 6 + seed)); return add(add(c, mul(y, (v - 0.48) * H)), add(mul(x, Math.cos(a) * k), mul(z, Math.sin(a) * k))) }
  surface(m, ctx.k(36, 14), ctx.k(22, 9), (u, v) => P(u * TAU, v), { loop: true, glass: true, paint: (u, v) => { const a = u * TAU, k = Math.abs(Math.cos(a * veins / 2 + Math.sin(v * 5 + seed) * 0.5)) ** 28 * Math.sin(Math.PI * v), c2 = pal.discAt(clamp(tone + v * 0.35)); m.skin(0.97 - k * 0.45, 1, 0.45).ink(c2.map(q => q * (0.55 + 0.45 * k))).glow(pal.glow, clamp(k * 0.7 + smooth(0.85, 1, v) * 0.4) * ctx.lit) } })
  return add(c, mul(y, 0.52 * H))
}
