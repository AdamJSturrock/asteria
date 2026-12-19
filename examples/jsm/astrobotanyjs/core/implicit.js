// Implicit flesh: describe a distance field, get a smooth closed mesh. Used for lattice trunks, sponges, brain corals, cages.
import { clamp } from './math.js'

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
export const smax = (a, b, k) => -smin(-a, -b, k)

/**
 * Surface nets over a block-sparse grid.
 * near(x, y, z, R) returns null when nothing lies within R of the point, otherwise a function (x, y, z) -> signed distance
 * (negative inside) that is valid in that neighbourhood. This is where limbs and cells are culled, so it decides the speed.
 * write(x, y, z, nx, ny, nz) sets the mesh brush for each vertex. limit: most grid points to visit.
 */
export function implicit(mesh, { near, min, max, cell, write, limit = 9e6 }) {
  const pad = cell * 2, size = [0, 1, 2].map(a => max[a] - min[a] + pad * 2)
  const want = size[0] * size[1] * size[2] / cell ** 3
  if (want > limit) cell *= Math.cbrt(want / limit)
  const o = min.map(a => a - pad), [nx, ny, nz] = size.map(s => Math.ceil(s / cell) + 1), sx = 1, sy = nx, sz = nx * ny
  const D = new Float32Array(nx * ny * nz).fill(1e3), B = 8, half = B * cell * 0.5, R = half * 1.733 + cell * 1.5, live = []
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const f = near(o[0] + i * cell + half, o[1] + j * cell + half, o[2] + k * cell + half, R)
    if (!f) continue
    live.push(i, j, k)
    for (let c = k; c < Math.min(nz, k + B); c++) for (let b = j; b < Math.min(ny, j + B); b++) for (let a = i; a < Math.min(nx, i + B); a++) D[a + b * sy + c * sz] = f(o[0] + a * cell, o[1] + b * cell, o[2] + c * cell)
  }
  const V = new Map(), base = mesh.n, at = (x, y, z) => { // trilinear, for gradients
    x = clamp((x - o[0]) / cell, 0, nx - 1.001); y = clamp((y - o[1]) / cell, 0, ny - 1.001); z = clamp((z - o[2]) / cell, 0, nz - 1.001)
    const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, q = i + j * sy + k * sz, m = (a, b, t) => a + (b - a) * t
    return m(m(m(D[q], D[q + 1], u), m(D[q + sy], D[q + sy + 1], u), v), m(m(D[q + sz], D[q + sz + 1], u), m(D[q + sz + sy], D[q + sz + sy + 1], u), v), w)
  }
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], off = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], d = new Float32Array(8)
  const pts = []
  for (let n = 0; n < live.length; n += 3) for (let c = live[n + 2]; c < Math.min(nz - 1, live[n + 2] + B); c++) for (let b = live[n + 1]; b < Math.min(ny - 1, live[n + 1] + B); b++) for (let a = live[n]; a < Math.min(nx - 1, live[n] + B); a++) {
    const q = a + b * sy + c * sz; let mask = 0
    for (let i = 0; i < 8; i++) if ((d[i] = D[q + off[i]]) < 0) mask |= 1 << i
    if (mask === 0 || mask === 255) continue
    let x = 0, y = 0, z = 0, m = 0
    for (const [s, e] of E) { const A = d[s], Z = d[e]; if (A < 0 === Z < 0) continue; const t = A / (A - Z); x += (s & 1) + ((e & 1) - (s & 1)) * t; y += (s >> 1 & 1) + ((e >> 1 & 1) - (s >> 1 & 1)) * t; z += (s >> 2) + ((e >> 2) - (s >> 2)) * t; m++ }
    V.set(q, pts.length / 3); pts.push(o[0] + (a + x / m) * cell, o[1] + (b + y / m) * cell, o[2] + (c + z / m) * cell)
  }
  const quads = []
  for (const q of V.keys()) {
    const a = D[q] < 0
    for (const [e, s, t] of [[sx, sy, sz], [sy, sz, sx], [sz, sx, sy]]) {
      if (a === D[q + e] < 0) continue
      const A = V.get(q), b = V.get(q - s), c = V.get(q - s - t), f = V.get(q - t)
      if (b === undefined || c === undefined || f === undefined) continue
      a ? quads.push(A, b, c, f) : quads.push(A, f, c, b)
    }
  }
  // One relaxation step takes the grid out of thin struts.
  const n = pts.length / 3, S = new Float32Array(n * 3), C = new Uint8Array(n)
  for (let i = 0; i < quads.length; i += 4) for (let j = 0; j < 4; j++) { const a = quads[i + j], b = quads[i + (j + 1 & 3)]; for (const [p, r] of [[a, b], [b, a]]) { S[p * 3] += pts[r * 3]; S[p * 3 + 1] += pts[r * 3 + 1]; S[p * 3 + 2] += pts[r * 3 + 2]; C[p]++ } }
  for (let i = 0; i < n; i++) {
    let x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2]
    if (C[i]) { x += (S[i * 3] / C[i] - x) * 0.5; y += (S[i * 3 + 1] / C[i] - y) * 0.5; z += (S[i * 3 + 2] / C[i] - z) * 0.5 }
    const h = cell, gx = at(x + h, y, z) - at(x - h, y, z), gy = at(x, y + h, z) - at(x, y - h, z), gz = at(x, y, z + h) - at(x, y, z - h), l = Math.hypot(gx, gy, gz) || 1
    write?.(x, y, z, gx / l, gy / l, gz / l)
    mesh.v(x, y, z, gx / l, gy / l, gz / l)
  }
  for (let i = 0; i < quads.length; i += 4) mesh.quad(base + quads[i], base + quads[i + 1], base + quads[i + 2], base + quads[i + 3])
  return { cell, vertices: n }
}

/** Uniform hash grid over points with a per-point payload. near(x, y, z, r) lists candidates. */
export class PointGrid {
  constructor(size) { this.s = size; this.m = new Map() }
  key(i, j, k) { return (i * 73856093 ^ j * 19349663 ^ k * 83492791) | 0 }
  add(p, data) { const s = this.s, k = this.key(Math.floor(p[0] / s), Math.floor(p[1] / s), Math.floor(p[2] / s)); const l = this.m.get(k); const e = { p, data }; l ? l.push(e) : this.m.set(k, [e]) }
  near(x, y, z, r) {
    const s = this.s, out = []
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) for (let j = Math.floor((y - r) / s); j <= Math.floor((y + r) / s); j++) for (let k = Math.floor((z - r) / s); k <= Math.floor((z + r) / s); k++) {
      const l = this.m.get(this.key(i, j, k)); if (l) for (const e of l) if (Math.hypot(e.p[0] - x, e.p[1] - y, e.p[2] - z) <= r && !out.includes(e)) out.push(e)
    }
    return out
  }
}

/** The smooth body of a skeleton, cut flat at the ground (y = 0) unless cut is false: near() for implicit(), plus where(p) -> { t, r, flex, phase, d, axis } of the closest limb. */
export function limbField(skeleton, { blend = 0.6, swell = 0, shape, cut = true } = {}) {
  const seg = []
  for (const limb of skeleton.limbs) for (let i = 1; i < limb.nodes.length; i++) {
    const a = limb.nodes[i - 1], b = limb.nodes[i], d = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9
    seg.push({ a, b, d, l2, c: [a.p[0] + d[0] / 2, a.p[1] + d[1] / 2, a.p[2] + d[2] / 2], h: Math.sqrt(l2) / 2 + Math.max(a.r, b.r) + swell })
  }
  const one = (s, x, y, z) => { const px = x - s.a.p[0], py = y - s.a.p[1], pz = z - s.a.p[2], t = clamp((px * s.d[0] + py * s.d[1] + pz * s.d[2]) / s.l2); s.t = t; return Math.hypot(px - s.d[0] * t, py - s.d[1] * t, pz - s.d[2] * t) - (s.a.r + (s.b.r - s.a.r) * t) - swell }
  const gather = (x, y, z, R) => seg.filter(s => Math.hypot(s.c[0] - x, s.c[1] - y, s.c[2] - z) - s.h < R)
  const body = list => (x, y, z) => { let d = 1e3; for (const s of list) { const e = one(s, x, y, z); const k = blend * (s.a.r + s.b.r) * 0.5; d = k > 1e-5 ? smin(d, e, k) : Math.min(d, e) } if (shape) d = shape(d, x, y, z); return cut && d < -y ? -y : d }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const l of skeleton.limbs) for (const n of l.nodes) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], n.p[i] - n.r - swell); hi[i] = Math.max(hi[i], n.p[i] + n.r + swell) }
  lo[1] = Math.max(lo[1], 0)
  return {
    min: lo, max: hi, body,
    near(x, y, z, R) { const list = gather(x, y, z, R); return list.length ? body(list) : null },
    /** Blended over every limb that is nearly as close, so nothing jumps at a fork. */
    where(x, y, z) {
      let best = 1e9; const hit = []
      for (const q of seg) { if (Math.hypot(q.c[0] - x, q.c[1] - y, q.c[2] - z) - q.h > best + q.a.r * 0.8) continue; const e = one(q, x, y, z); if (e < best + q.a.r * 0.8) hit.push(q, e, q.t); if (e < best) best = e }
      const o = { t: 0, r: 0, flex: 0, phase: 0, d: best, axis: [0, 0, 0] }; let sum = 0
      for (let i = 0; i < hit.length; i += 3) { const s = hit[i], u = hit[i + 2], w = Math.exp(-(hit[i + 1] - best) / (s.a.r * 0.22 + 1e-9)); if (w < 0.02) continue; sum += w; for (const k of ['t', 'r', 'flex', 'phase']) o[k] += w * (s.a[k] + (s.b[k] - s.a[k]) * u); for (let k = 0; k < 3; k++) o.axis[k] += w * (s.a.p[k] + s.d[k] * u) }
      for (const k of ['t', 'r', 'flex', 'phase']) o[k] /= sum; o.axis = o.axis.map(v => v / sum); return o
    },
  }
}
