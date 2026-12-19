// Small vector kit. Points are plain [x, y, z] arrays, metres, +Y up.
export const TAU = Math.PI * 2
export const GOLDEN = Math.PI * (3 - Math.sqrt(5))
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x)
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
export const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = a => Math.hypot(a[0], a[1], a[2])
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const lerp = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const rotate = (v, k, a) => {
  const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross(k, v)
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]
}
export const perp = y => norm(Math.abs(y[1]) < 0.95 ? cross([0, 1, 0], y) : cross([0, 0, 1], y))
/** Bend direction `a` towards `b` by fraction t (0..1). */
export const steer = (a, b, t) => norm(lerp(a, b, t))

/** A frame is { o, x, y, z }: origin and axes. Organs grow along +y of their frame. */
export const frame = (o, y = [0, 1, 0], hint) => {
  y = norm(y)
  let x = hint ? sub(hint, mul(y, dot(hint, y))) : perp(y)
  x = len(x) < 1e-5 ? perp(y) : norm(x)
  return { o, x, y, z: cross(x, y) }
}
export const toWorld = (f, p) => [
  f.o[0] + f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2],
  f.o[1] + f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2],
  f.o[2] + f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2],
]
export const dirToWorld = (f, v) => [
  f.x[0] * v[0] + f.y[0] * v[1] + f.z[0] * v[2],
  f.x[1] * v[0] + f.y[1] * v[1] + f.z[1] * v[2],
  f.x[2] * v[0] + f.y[2] * v[1] + f.z[2] * v[2],
]
export const dirToLocal = (f, v) => [dot(f.x, v), dot(f.y, v), dot(f.z, v)]
export const spin = (f, a) => ({ o: f.o, x: rotate(f.x, f.y, a), y: f.y, z: rotate(f.z, f.y, a) })

/** Catmull-Rom through points, resampled to n + 1 points. */
export function curve(points, n) {
  const out = [], m = points.length - 1
  for (let i = 0; i <= n; i++) {
    const f = Math.min(i / n * m, m - 1e-6), k = Math.floor(f), t = f - k
    const a = points[Math.max(0, k - 1)], b = points[k], c = points[k + 1], d = points[Math.min(m, k + 2)]
    const p = []
    for (let j = 0; j < b.length; j++) p.push(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))
    out.push(p)
  }
  return out
}
/** Piecewise-linear lookup in [[x, y], ...]. */
export const table = (stops, x) => {
  if (x <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) if (x <= stops[i][0]) {
    const t = (x - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])
    return mix(stops[i - 1][1], stops[i][1], t * t * (3 - 2 * t))
  }
  return stops[stops.length - 1][1]
}
