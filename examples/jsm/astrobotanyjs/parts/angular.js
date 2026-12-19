// Angularity: four dials any family can take. square and facets cut the section of every stem; angles and steps bend every limb
// (in src/core/skeleton.js, through the genes the forms are given). All four are 0 unless a family or a person turns them up,
// and at 0 a plant grows exactly as it did before they existed.
import { GENES } from '../families/registry.js'
import { STEMS } from './stems.js'
import { clamp, cross, dot, sub, TAU } from '../core/math.js'
import { frames } from '../core/shapes.js'

Object.assign(GENES, {
  square: [0, 1, 0, 'Square limbs', 'angular'], facets: [0, 1, 0, 'Cut faces', 'angular'], angles: [0, 1, 0, 'Right angles', 'angular'], steps: [0, 1, 0, 'Stair steps', 'angular'],
})

/** The section the genes ask for, as tube() options, or null for round. facets 0..1 runs from eight faces down to three. */
export const cut = g => g?.facets > 0 ? { square: 0, facets: Math.round(8 - 5 * clamp(g.facets)) } : g?.square > 0 ? { square: clamp(g.square), facets: 0 } : null

/** Radius multiplier of that section at angle a, the same area as the circle. */
export function radial({ square, facets }) {
  if (facets >= 3) { const k = facets, R = Math.sqrt(TAU / (k * Math.sin(TAU / k))), w = TAU / k; return a => R * Math.cos(Math.PI / k) / Math.cos(((a % w) + w) % w - Math.PI / k) }
  const e = 2 / (1 - 0.94 * square), f = a => (Math.abs(Math.cos(a)) ** e + Math.abs(Math.sin(a)) ** e) ** (-1 / e)
  let area = 0; for (let i = 0; i < 64; i++) area += f(i / 64 * TAU) ** 2 / 2 * TAU / 64
  const K = Math.sqrt(Math.PI / area); return a => f(a) * K
}

/** Stems drawn as fields (lattice, flesh) are pressed into the section afterwards: every vertex moves out or in from the limb under it. */
function press(m, n0, lists, sk, shape) {
  const R = radial(shape), seg = []
  for (const l of sk.limbs) { const fs = frames(l.nodes.map(q => q.p)); for (let i = 1; i < l.nodes.length; i++) { const a = l.nodes[i - 1], b = l.nodes[i], d = sub(b.p, a.p), l2 = dot(d, d) || 1e-12, y = fs[i - 1].y, x = fs[i - 1].x; seg.push({ a: a.p, d, l2, x, y, z: cross(x, y), r: Math.max(a.r, b.r), c: [a.p[0] + d[0] / 2, a.p[1] + d[1] / 2, a.p[2] + d[2] / 2], h: Math.sqrt(l2) / 2 }) } }
  const P = m.posA, out = new Float32Array((m.n - n0) * 3)
  for (let i = n0; i < m.n; i++) {
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; let best = 1e9; const hit = []
    for (const s of seg) { if (Math.hypot(p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]) - s.h - s.r * 3 > best) continue; const v = sub(p, s.a), t = clamp(dot(v, s.d) / s.l2), q = [v[0] - s.d[0] * t, v[1] - s.d[1] * t, v[2] - s.d[2] * t], e = Math.hypot(...q) - s.r; hit.push(s, e, q); if (e < best) best = e }
    let sum = 0; const o = [0, 0, 0]
    for (let j = 0; j < hit.length; j += 3) {
      const s = hit[j], w = Math.exp(-(hit[j + 1] - best) / (s.r * 0.22 + 1e-9)); if (w < 0.02) continue
      const q = hit[j + 2], along = dot(q, s.y), x = dot(q, s.x), z = dot(q, s.z), k = R(Math.atan2(z, x)) - 1
      for (let c = 0; c < 3; c++) o[c] += w * (s.x[c] * x + s.z[c] * z) * k; sum += w
    }
    for (let c = 0; c < 3; c++) out[(i - n0) * 3 + c] = p[c] + (sum ? o[c] / sum : 0)
    if (p[1] >= 0 && out[(i - n0) * 3 + 1] < 0) out[(i - n0) * 3 + 1] = 0
  }
  P.set(out, n0 * 3)
  // Normals again, from the pressed faces.
  const N = new Float32Array((m.n - n0) * 3)
  for (const [list, from] of lists) for (let t = from; t < list.length; t += 3) {
    const a = list[t], b = list[t + 1], c = list[t + 2]; if (a < n0 || b < n0 || c < n0) continue
    const u = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], v = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]], f = cross(u, v)
    for (const k of [a, b, c]) for (let q = 0; q < 3; q++) N[(k - n0) * 3 + q] += f[q]
  }
  for (let i = n0; i < m.n; i++) { const j = (i - n0) * 3, l = Math.hypot(N[j], N[j + 1], N[j + 2]); if (l > 1e-12) for (let q = 0; q < 3; q++) m.norA[i * 3 + q] = N[j + q] / l }
}

const FIELD = new Set(['lattice', 'flesh'])
for (const [k, f] of Object.entries(STEMS)) STEMS[k] = (ctx, m, sk, ...rest) => {
  const shape = cut(ctx.g); if (!shape) return f(ctx, m, sk, ...rest)
  const n0 = m.n, lists = [m.solid, m.veil, m.clear].map(l => [l, l.length]), was = m.angular; m.angular = shape
  try { f(ctx, m, sk, ...rest) } finally { m.angular = was }
  if (FIELD.has(k)) press(m, n0, lists, sk, shape)
}
