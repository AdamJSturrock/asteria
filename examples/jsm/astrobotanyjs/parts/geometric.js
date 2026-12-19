// Exact shapes for the geometric families: rings with true corners, solids turned from creased profiles, the five regular solids.
import { add, clamp, cross, dot, frame, len, mad, mix, mul, norm, perp, sub, TAU } from '../core/math.js'
import { surface, tube, turned } from '../core/shapes.js'

/** A regular k-gon of unit circumradius, corners doubled so each face shades flat. at(i) -> [x, z, angle, edge 0 mid-face .. 1 corner]. */
export const poly = (k, per = 1, turn = 0, sx = 1, sz = 1) => {
  const cols = k * (per + 1)
  return { cols, at(i) { i = (i % cols + cols) % cols; const j = Math.floor(i / (per + 1)), s = (i % (per + 1)) / per, a0 = j / k * TAU + turn, a1 = a0 + TAU / k; return [mix(Math.cos(a0), Math.cos(a1), s) * sx, mix(Math.sin(a0), Math.sin(a1), s) * sz, (j + s) / k * TAU, Math.abs(s - 0.5) * 2] } }
}
/** A square of half-width 1, edges along x and z. */
export const square = (per = 1, sx = 1, sz = 1) => poly(4, per, Math.PI / 4, Math.SQRT2 * sx, Math.SQRT2 * sz)
export const round = (cols, sx = 1, sz = 1) => ({ cols, at: i => { const a = i / cols * TAU; return [Math.cos(a) * sx, Math.sin(a) * sz, a, 0] } })

/**
 * Turn a profile round a ring in the mesh's current frame, y up. prof: [[r, h, crease, ...tags]]; crease rows are doubled so the
 * faces either side shade flat. A profile that runs from the bottom middle outwards and up faces out; so does a top face run from
 * its edge inwards. paint(row, at, p, n): row is the profile entry, at the ring point [x, z, angle, edge].
 */
export function lathe(m, ring, prof, { paint, glass = false, thin = false } = {}) {
  const rows = []; for (const q of prof) { rows.push(q); if (q[2]) rows.push(q) }
  const nv = rows.length - 1, pts = Array.from({ length: ring.cols }, (_, i) => ring.at(i)), pt = u => pts[Math.round(u * ring.cols) % ring.cols]
  return surface(m, ring.cols, nv, (u, v) => { const q = rows[Math.round(v * nv)], c = pt(u); return [c[0] * q[0], q[1], c[1] * q[0]] }, { loop: true, glass, thin, paint: paint && ((u, v, p, n) => paint(rows[Math.round(v * nv)], pt(u), p, n)) })
}

/** A box of half-sizes [x, y, z] with chamfered edges, in the current frame. paint(edge 0..1, face, p, n). */
export function box(m, [x, y, z], bevel, paint, per = 1) {
  const b = Math.min(bevel, x * 0.45, y * 0.45, z * 0.45), k = 1 - b / Math.min(x, z)
  lathe(m, square(per, x, z), b > 0 ? [[0, -y], [k, -y, 1, 1], [1, -y + b, 1, 1], [1, y - b, 1, 1], [k, y, 1, 1], [0, y]] : [[0, -y], [1, -y, 1, 1], [1, y, 1, 1], [0, y]], { paint: paint && ((q, c, p, n) => paint(Math.max(q[3] ?? 0, c[3] > 0.99 && q[0] > 0.99 ? 1 : 0), q, p, n)) })
}

// The five regular solids, unit circumradius, faces wound anticlockwise seen from outside.
const PHI = (1 + Math.sqrt(5)) / 2
const wind = (V, F) => F.map(f => { const n = norm(f.reduce((s, i) => add(s, V[i]), [0, 0, 0])), x = norm(sub(V[f[0]], mul(n, dot(V[f[0]], n)))), y = cross(n, x); return [...f].sort((a, b) => Math.atan2(dot(V[a], y), dot(V[a], x)) - Math.atan2(dot(V[b], y), dot(V[b], x))) })
const tris = V => { let e = 9; for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) e = Math.min(e, len(sub(V[i], V[j]))); const F = [], ok = (a, b) => Math.abs(len(sub(V[a], V[b])) - e) < 1e-3; for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) for (let k = j + 1; k < V.length; k++) if (ok(i, j) && ok(j, k) && ok(i, k)) F.push([i, j, k]); return wind(V, F) }
const dual = ({ V, F }) => { const W = F.map(f => norm(f.reduce((s, i) => add(s, V[i]), [0, 0, 0]))); return { V: W, F: wind(W, V.map((_, i) => F.map((f, j) => f.includes(i) ? j : -1).filter(j => j >= 0))) } }
const solid = V => { V = V.map(norm); return { V, F: tris(V) } }
const tetra = solid([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]), octa = solid([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]])
const icosa = solid([[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]])
export const SOLIDS = { tetra, cube: dual(octa), octa, dodeca: dual(icosa), icosa }

/** Frame on a face of a solid placed at frame f with radius R: o at the face middle, y out, x towards the face's first corner. */
export function faceFrame(S, face, f, R) {
  const c = mul(face.reduce((s, i) => add(s, S.V[i]), [0, 0, 0]), 1 / face.length), w = p => add(f.o, add(mul(f.x, p[0] * R), add(mul(f.y, p[1] * R), mul(f.z, p[2] * R))))
  const o = w(c), y = norm(sub(w(mul(c, 2)), o)), corner = w(S.V[face[0]])
  return { ...frame(o, y, sub(corner, o)), r: len(sub(corner, o)) }
}

/** A string of cubelets or beads along a world path, swinging as one arm from root: o = { root, axis, amp, phase, ink(t) }. */
export function chain(ctx, m, pts, size, kind, o) {
  const n = pts.length - 1
  for (let i = 1; i <= n; i++) {
    const t = i / n, d = norm(sub(pts[i], pts[i - 1])), s = size(t)
    if (kind === 'cube') { m.at(frame(pts[i], d, perp(d)), s).anchor(o.root, o.axis).flex(o.amp / s, t, o.phase); o.ink(t); box(m, [1, 1, 1], ctx.detail < 0.5 ? 0 : 0.2, null) }
    else { m.at().anchor(o.root, o.axis).flex(o.amp, t, o.phase); o.ink(t); m.held = true; turned(m, mad(pts[i], d, -s), d, s, [[0.3, 0], [0.9, 0.35], [1, 1], [0.7, 1.6], [0, 1.9]], { sides: ctx.sides(7) }); m.held = false }
  }
  m.at()
}
export { tube }
