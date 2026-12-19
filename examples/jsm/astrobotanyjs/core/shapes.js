// Surfaces: everything that is not implicit is written with these four.
import { add, clamp, cross, dot, frame, len, mad, mix, mul, norm, perp, rotate, sub, TAU } from './math.js'

/**
 * A grid surface. pos(u, v) -> [x, y, z] in the mesh's local space, u and v 0..1.
 * opts: loop (u wraps), paint(u, v, p, n) sets brush state per vertex, thin (two-sided), glass (see-through), flip.
 * Normals come from the grid itself, so folds, ribs and ruffles in `pos` shade properly.
 */
export function surface(m, nu, nv, pos, { loop = false, paint, thin = false, glass = false, flip = false } = {}) {
  const cols = loop ? nu : nu + 1, P = new Array(cols * (nv + 1)), N = new Array(P.length)
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) P[j * cols + i] = pos(i / nu, j / nv)
  const at = (i, j) => P[j * cols + (loop ? (i + cols) % cols : clamp(i, 0, cols - 1))]
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
    const du = sub(at(i + 1, j), at(i - 1, j)), dv = sub(at(i, Math.min(nv, j + 1)), at(i, Math.max(0, j - 1)))
    const n = cross(dv, du), l = len(n)
    N[j * cols + i] = l > 1e-12 * (1 + dot(dv, dv)) ? mul(n, (flip ? -1 : 1) / l) : null
  }
  // Poles have no normal of their own: take the mean of the next row.
  for (const [j, k] of [[0, 1], [nv, nv - 1]]) {
    let s = [0, 0, 0]; for (let i = 0; i < cols; i++) if (N[k * cols + i]) s = add(s, N[k * cols + i])
    const mean = len(s) > 1e-6 ? norm(s) : [0, 1, 0]
    for (let i = 0; i < cols; i++) N[j * cols + i] ??= mean
  }
  glass ? m.glass() : m.thin(thin)
  const base = m.n
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i, p = P[k], n = N[k] ?? [0, 1, 0]
    paint?.(i / nu, j / nv, p, n)
    m.v(p[0], p[1], p[2], n[0], n[1], n[2])
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * cols + i, b = base + j * cols + (i + 1) % cols, c = b + cols, d = a + cols
    flip ? m.quad(a, b, c, d) : m.quad(a, d, c, b)
  }
  m.thin(false)
  return base
}

/** Parallel-transport frames along a path: [{ o, x, y, z, t }], y forward, t 0..1 by length. */
export function frames(path) {
  const out = [], n = path.length - 1; let total = 0; const L = [0]
  for (let i = 1; i <= n; i++) L.push(total += len(sub(path[i], path[i - 1])))
  let x = null, prev = null
  for (let i = 0; i <= n; i++) {
    const y = norm(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)]))
    if (!x) x = perp(y)
    else { const ax = cross(prev, y), s = len(ax); if (s > 1e-6) x = rotate(x, mul(ax, 1 / s), Math.atan2(s, dot(prev, y))); x = norm(sub(x, mul(y, dot(x, y)))) }
    out.push({ o: path[i], x, y, z: cross(x, y), t: total ? L[i] / total : 0 }); prev = y
  }
  out.length_ = total
  return out
}

/**
 * A cross-section with square corners (square 0 round .. 1 square, a superellipse) or few flat faces (facets: how many), as unit
 * points round a loop of the same area as the unit circle; null for a plain circle. Corners are doubled, so faces shade flat.
 * at(i, turn) -> [x, z, angle] for column i, the whole outline turned by `turn`.
 */
export function outline(sides, square = 0, facets = 0) {
  if (facets >= 3) {
    const k = Math.round(facets), per = Math.max(1, Math.round(sides / k)), R = Math.sqrt(TAU / (k * Math.sin(TAU / k))), cols = k * (per + 1)
    return { cols, at(i, turn = 0) { i = (i % cols + cols) % cols; const j = Math.floor(i / (per + 1)), s = (i % (per + 1)) / per, a0 = j / k * TAU + turn, a1 = a0 + TAU / k; return [mix(Math.cos(a0), Math.cos(a1), s) * R, mix(Math.sin(a0), Math.sin(a1), s) * R, (j + s) / k * TAU] } }
  }
  if (square > 0) {
    const e = 1 - 0.94 * clamp(square), cols = Math.max(8, Math.ceil(sides / 8) * 8), pt = a => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e] }
    let area = 0; for (let i = 0; i < 64; i++) { const p = pt(i / 64 * TAU), q = pt((i + 1) / 64 * TAU); area += (p[0] * q[1] - q[0] * p[1]) / 2 }
    const K = Math.sqrt(Math.PI / area)
    return { cols, at(i, turn = 0) { const a = i / cols * TAU, [x, z] = pt(a), c = Math.cos(turn) * K, s = Math.sin(turn) * K; return [x * c - z * s, x * s + z * c, a] } }
  }
  return null
}

/**
 * Tube along a path.
 * radius(t) -> metres. section(a, t) -> radius multiplier round the angle (ribs, flutes, scales). flat: 1 round .. 0.1 strap.
 * paint(t, a, p, n) sets brush state. cap: 'round' | 'point' | 'none'.
 * square 0..1 and facets (flat faces, 3 and up) cut the section as outline() does; left out they come from m.angular, if a family set it.
 */
export function tube(m, path, { radius = () => 0.05, sides = 10, section, flat = 1, twist = 0, paint, cap = 'round', thin = false, keepRoot = false, square = m.angular?.square ?? 0, facets = m.angular?.facets ?? 0 } = {}) {
  let fs = path[0].o ? path : frames(path)
  if (!m.held && !keepRoot) m.root(fs[0].o, fs[0].y) // a loose tube grows out of its own first point
  const R = fs.map(f => radius(f.t)), rows = fs.map((f, i) => ({ f, r: R[i], t: f.t }))
  if (cap === 'round') { // two extra rings close the end in a dome
    const e = fs[fs.length - 1], r = R[R.length - 1]
    if (r > 1e-5) for (const [d, k] of [[0.55, 0.83], [0.9, 0.44], [1, 0]]) rows.push({ f: { ...e, o: mad(e.o, e.y, r * d) }, r: r * k, t: 1 })
  } else if (cap === 'point') { const e = fs[fs.length - 1], r = R[R.length - 1]; rows.push({ f: { ...e, o: mad(e.o, e.y, r * 2) }, r: 0, t: 1 }) }
  const nv = rows.length - 1, ring = square > 0 || facets >= 3 ? outline(sides, square, facets) : null
  if (ring) return surface(m, ring.cols, nv, (u, v) => {
    const { f, r, t } = rows[Math.round(v * nv)], [x, z, a] = ring.at(Math.round(u * ring.cols), twist * t), k = r * (section ? section(a, t) : 1), c = x * k, s = z * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, thin, paint: paint && ((u, v, p, n) => paint(rows[Math.round(v * nv)].t, ring.at(Math.round(u * ring.cols))[2], p, n)) })
  return surface(m, sides, nv, (u, v) => {
    const { f, r, t } = rows[Math.round(v * nv)], a = u * TAU + twist * t, k = r * (section ? section(u * TAU, t) : 1), c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, thin, paint: paint && ((u, v, p, n) => paint(rows[Math.round(v * nv)].t, u * TAU, p, n)) })
}

/**
 * A small turned part standing on a surface: bead, nub, spine, club, seed. Cheap, made by the thousand.
 * profile: [[radius, height], ...] in units of `size`. paint(v) is called per ring, v 0..1.
 */
export function turned(m, p, dir, size, profile, { sides = 6, paint, bend = null, section } = {}) {
  const f = frame(p, dir), n = profile.length, base = m.n
  if (!m.held) m.root(p, f.y)
  for (let j = 0; j < n; j++) {
    const [r, h] = profile[j], a = profile[Math.max(0, j - 1)], b = profile[Math.min(n - 1, j + 1)]
    const dr = b[0] - a[0], dh = b[1] - a[1], l = Math.hypot(dr, dh) || 1, nr = dh / l, nh = -dr / l, v = j / (n - 1)
    paint?.(v)
    const o = bend ? bend(v) : null
    for (let i = 0; i < sides; i++) {
      const t = i / sides * TAU, c = Math.cos(t), s = Math.sin(t), k = r * size * (section ? section(t, v) : 1), H = h * size
      const x = f.o[0] + f.x[0] * c * k + f.z[0] * s * k + f.y[0] * H + (o ? o[0] : 0), y = f.o[1] + f.x[1] * c * k + f.z[1] * s * k + f.y[1] * H + (o ? o[1] : 0), z = f.o[2] + f.x[2] * c * k + f.z[2] * s * k + f.y[2] * H + (o ? o[2] : 0)
      m.v(x, y, z, (f.x[0] * c + f.z[0] * s) * nr + f.y[0] * nh, (f.x[1] * c + f.z[1] * s) * nr + f.y[1] * nh, (f.x[2] * c + f.z[2] * s) * nr + f.y[2] * nh)
    }
  }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) { const a = base + j * sides + i, b = base + j * sides + (i + 1) % sides; m.quad(a, a + sides, b + sides, b) }
}
export const PROFILES = {
  bead: [[0.35, 0], [0.86, 0.35], [1, 0.95], [0.72, 1.55], [0, 1.85]],
  ball: [[0, 0], [0.6, 0.15], [0.95, 0.6], [1, 1], [0.8, 1.6], [0.42, 1.9], [0, 2]],
  nub: [[0.6, 0], [0.62, 0.8], [0.85, 1.5], [0.8, 2.1], [0.4, 2.6], [0, 2.75]],
  spine: [[0.5, 0], [0.32, 1.2], [0.16, 2.6], [0, 4]],
  club: [[0.22, 0], [0.18, 1.4], [0.24, 2.4], [0.7, 3], [0.72, 3.6], [0, 4.1]],
  drop: [[0.2, 0], [0.5, 0.5], [0.9, 1.2], [0.8, 1.9], [0.35, 2.9], [0, 3.9]],
  crystal: [[0.7, 0], [0.8, 1.6], [0.78, 2.2], [0, 3.2]],
}

/** Place n points evenly on a disc or dome by the golden angle: fn(i, radius 0..1, angle). */
export const spiral = (n, fn, start = 0) => { for (let i = 0; i < n; i++) fn(i, Math.sqrt((i + 0.5) / n), start + i * Math.PI * (3 - Math.sqrt(5))) }
