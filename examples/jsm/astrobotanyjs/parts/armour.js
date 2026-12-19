// Armour: thorns, barbs, hooked tips, plates and sharp points, for any plant. It reads the finished mesh, so it works on plants it
// has never seen. Stems carry their axis in their pivots (that is the skeleton, ring by ring), parts carry their own pivot, sheets
// their open edges. Whatever it adds borrows the pivot, sway and swing of the spot it grows from, so it rides with it.
import { GENES } from '../families/registry.js'
import { add, clamp, cross, dist, dot, len, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { surface, tube } from '../core/shapes.js'

Object.assign(GENES, {
  thorns: [0, 1, 0, 'Thorns', 'armour'], thornLength: [0.3, 2.5, 1, 'Thorn length', 'armour'], barbs: [0, 1, 0, 'Barbed edges', 'armour'],
  hooks: [0, 1, 0, 'Hooked tips', 'armour'], plating: [0, 1, 0, 'Plates', 'armour'], sharpness: [0, 1, 0, 'Sharpness', 'armour'],
})

const at = (m, i) => [m.posA[i * 3], m.posA[i * 3 + 1], m.posA[i * 3 + 2]]
const put = (m, i, p) => { m.posA[i * 3] = p[0]; m.posA[i * 3 + 1] = p[1]; m.posA[i * 3 + 2] = p[2] }
const inkOf = (m, i) => [m.inkA[i * 4], m.inkA[i * 4 + 1], m.inkA[i * 4 + 2]]
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
/** Take on the motion of vertex i: its pivot, its sway and its own swing. */
const like = (m, i, part) => { const R = m.rootA, j = i * 7; m.at(); for (let k = 0; k < 6; k++) m.r[k] = R[j + k]; m.part = part ?? R[j + 6]; for (let k = 0; k < 4; k++) m.b[k] = m.bindA[i * 4 + k]; m.s[3] = m.skinA[i * 4 + 3]; return m }

/** Run once on every plant after it is built. Costs nothing when every dial is at 0. */
export function armour(ctx, m) {
  const g = ctx.g, T = g.thorns || 0, B = g.barbs || 0, K = g.hooks || 0, P = g.plating || 0, S = g.sharpness || 0
  if (Math.max(T, B, K, P, S) < 0.01) return
  const c = ctx.fork('armour'), n0 = m.n
  if (S >= 0.01 || K >= 0.01) { const mark = new Uint8Array(n0); points(c, m, S, K, mark); sheets(c, m, S, K, mark); renormal(m, mark) }
  // New triangles stay under a seventh of the plant at full detail and fall to almost nothing far away.
  const budget = Math.max(0, Math.min(m.triangles * 0.14 * Math.min(1, ctx.detail) ** 1.6, 318000 - m.triangles)), w = P * 1.2 + T + B * 0.25
  const sites = P >= 0.01 || T >= 0.01 ? stemSites(m, ctx.height) : null
  if (B >= 0.01) barbs(c, m, B, K, budget * B * 0.25 / w)
  if (sites && P >= 0.01) plates(c, m, sites, P, budget * P * 1.2 / w)
  if (sites && T >= 0.01) thorns(c, m, sites, T, K, budget * T / w)
  m.at().flex(0).glow()
}

/** Normals again from the faces round every vertex that moved. */
function renormal(m, mark) {
  const P = m.posA, N = m.norA, acc = new Map()
  for (const L of [m.solid, m.veil, m.clear]) for (let t = 0; t < L.length; t += 3) {
    const a = L[t], b = L[t + 1], c = L[t + 2]; if (!(mark[a] | mark[b] | mark[c])) continue
    const n = cross(sub(at(m, b), at(m, a)), sub(at(m, c), at(m, a)))
    for (const i of [a, b, c]) if (mark[i]) { const s = acc.get(i); s ? (s[0] += n[0], s[1] += n[1], s[2] += n[2]) : acc.set(i, n.slice()) }
  }
  for (const [i, s] of acc) { const l = len(s); if (l > 1e-18) { N[i * 3] = s[0] / l; N[i * 3 + 1] = s[1] / l; N[i * 3 + 2] = s[2] / l } }
}

/** Every closed end in the mesh (a ring of points drawn together: the tip of a tube, a spine, a nub) is drawn out to a point and curled. */
function points(c, m, S, K, mark) {
  const P = m.posA, R = m.rootA, n = mark.length, H = c.height, found = []
  // First find every tip and how it would change; nothing moves yet.
  const tip = (b, s) => {
    const pole = at(m, b), part = R[b * 7 + 6], rings = []
    for (let d = 1; d <= 8; d++) {
      const st = b - d * s; if (st < 0 || R[st * 7 + 6] !== part) break
      let q = [0, 0, 0]; for (let k = 0; k < s; k++) q = add(q, at(m, st + k)); q = mul(q, 1 / s)
      let r = 0, lo = 1e9, hi = 0; for (let k = 0; k < s; k++) { const e = dist(at(m, st + k), q); r += e; lo = Math.min(lo, e); hi = Math.max(hi, e) } r /= s
      const h = dist(q, pole), last = rings[rings.length - 1]
      if (!(r > 1e-7) || lo < r * 0.4 || hi > r * 1.8 || (last ? h <= last.h || h > last.h + 4 * Math.max(r, last.r) : h > r * 10)) break
      rings.push({ st, c: q, r, h })
    }
    if (rings.length < 2) return
    let D = 0; for (let d = 1; d < Math.min(rings.length, 5); d++) if (rings[d].r > rings[D].r) D = d
    if (D === 0) D = Math.min(rings.length - 1, 2)
    const top = rings[D]
    if (top.r > H * 0.05 || rings.slice(D + 1).some(q => q.r < top.r * 0.68)) return // a ball or a bead closes again: leave it round
    const axis = norm(sub(pole, top.c)), piv = [R[b * 7], R[b * 7 + 1], R[b * 7 + 2]]
    if (part && dist(pole, piv) < dist(top.c, piv)) return // it points back at its own pivot: the floor of a cup
    const ext = Math.min(S * 2.4 * top.r, H * 0.04)
    found.push({ b, s, D, rings, top, axis, pole, ext, reach: top.r * 1.6 + ext + hD0(top, pole) * K * 0.7, lo: rings[rings.length - 1].st })
  }
  const hD0 = (top, pole) => dist(pole, top.c)
  // Runs of one point repeated: closed ends. Only those a triangle joins to the ring just before them are tips of what came before.
  const runs = [], run = new Int32Array(n)
  for (let i = 0; i < n - 2;) {
    let j = i + 1; while (j < n && P[j * 3] === P[i * 3] && P[j * 3 + 1] === P[i * 3 + 1] && P[j * 3 + 2] === P[i * 3 + 2]) j++
    if (j - i >= 3 && i - (j - i) >= 0) { runs.push(i, j - i); for (let k = i; k < j; k++) run[k] = runs.length / 2 }
    i = j
  }
  if (!runs.length) return
  const joined = new Uint8Array(runs.length / 2 + 1)
  for (const L of [m.solid, m.veil, m.clear]) for (let t = 0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const x = L[t + e], k = run[x]; if (!k || joined[k]) continue; const b = runs[k * 2 - 2], s = runs[k * 2 - 1]; for (let f = 1; f < 3; f++) { const y = L[t + (e + f) % 3]; if (y >= b - s && y < b) joined[k] = 1 } }
  for (let k = 1; k <= runs.length / 2; k++) if (joined[k]) tip(runs[k * 2 - 2], runs[k * 2 - 1])
  if (!found.length) return
  // A tip that anything else touches (a head on a stem end, a drop hanging from a spout) is left as it is, so nothing comes loose.
  const cell = Math.min(H * 0.16, Math.max(H * 0.01, found.reduce((q, f) => Math.max(q, f.reach), 0))), grid = new Map(), hk = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791)
  found.forEach((f, i) => { const k = hk(Math.floor(f.pole[0] / cell), Math.floor(f.pole[1] / cell), Math.floor(f.pole[2] / cell)); (grid.get(k) ?? grid.set(k, []).get(k)).push(i) })
  const touched = new Uint8Array(found.length)
  for (let v = 0; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell)
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
      const l = grid.get(hk(cx + i, cy + j, cz + k))
      if (!l) continue
      for (const q of l) {
        const f = found[q]; if (touched[q] || (v >= f.lo && v < f.b + f.s)) continue
        if (Math.hypot(x - f.pole[0], y - f.pole[1], z - f.pole[2]) < f.reach) { touched[q] = 1; continue }
        for (let d = 0; d < f.D; d++) { const r = f.rings[d]; if (Math.hypot(x - r.c[0], y - r.c[1], z - r.c[2]) < r.r * 1.45 + H * 0.012) { touched[q] = 1; break } }
      }
    }
  }
  found.forEach((f, q) => {
    if (touched[q]) return
    const { b, s, D, rings, top, axis, pole, ext } = f
    let bend = sub([0, -1, 0], mul(axis, -axis[1]))
    if (len(bend) < 0.3) { const o = [pole[0], 0, pole[2]]; bend = sub(o, mul(axis, dot(o, axis))); if (len(bend) < 1e-6) bend = perp(axis) }
    bend = norm(bend)
    const tp = mad(pole, axis, ext), hD = dot(sub(tp, top.c), axis)
    if (!(hD > 1e-9)) return
    const move = w => add(mul(bend, hD * K * 0.65 * w * w), mul(axis, -hD * K * 0.3 * w ** 3))
    for (let d = 0; d < D; d++) {
      const r = rings[d], hd = dot(sub(tp, r.c), axis), k = mix(r.r, top.r * hd / hD, S) / r.r, off = move(1 - hd / hD)
      for (let j = 0; j < s; j++) { const i = r.st + j, rel = sub(at(m, i), r.c), ax = mul(axis, dot(rel, axis)); put(m, i, add(add(r.c, ax), add(mul(sub(rel, ax), k), off))); mark[i] = 1 }
    }
    const e = add(tp, move(1)); for (let j = 0; j < s; j++) { put(m, b + j, e); mark[b + j] = 1 }
  })
}

/** Leaves, petals and fins: the far end of every long sheet is drawn to a point and curled down. */
function sheets(c, m, S, K, mark) {
  const V = m.veil, H = c.height, P = m.posA; if (!V.length) return
  const up = new Map(), find = i => { let r = i; while (up.get(r) !== r) r = up.get(r); let q = i; while (q !== r) { const nx = up.get(q); up.set(q, r); q = nx } return r }
  for (const i of V) if (!up.has(i)) up.set(i, i)
  for (let t = 0; t < V.length; t += 3) { const a = find(V[t]), b = find(V[t + 1]), e = find(V[t + 2]); up.set(b, a); up.set(find(e), a) }
  const groups = new Map(); for (const i of up.keys()) { const r = find(i); (groups.get(r) ?? groups.set(r, []).get(r)).push(i) }
  // Index non-veil vertices (solid/glass) so sheets carrying tip beads, cones or anthers are not curled away from them.
  const cell = Math.max(H * 0.03, 0.008), otherGrid = new Map(), hk = (i, j, k) => ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) | 0
  for (let i = 0; i < mark.length; i++) {
    if (up.has(i)) continue
    const k = hk(Math.floor(P[i * 3] / cell), Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell))
    const l = otherGrid.get(k); l ? l.push(i) : otherGrid.set(k, [i])
  }
  const nearOther = (x, y, z, r2) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const l = otherGrid.get(hk(cx + dx, cy + dy, cz + dz)); if (!l) continue
      for (let q = 0; q < l.length; q++) { const o = l[q], ex = P[o * 3] - x, ey = P[o * 3 + 1] - y, ez = P[o * 3 + 2] - z; if (ex * ex + ey * ey + ez * ez < r2) return true }
    }
    return false
  }
  const touchR2 = (H * 0.025) ** 2
  for (const list of groups.values()) {
    if (list.length < 8 || list.length > 6000) continue
    const j = list[0] * 7, root = [m.rootA[j], m.rootA[j + 1], m.rootA[j + 2]]; let piv = root, best = 1e9, far = root, E = 0
    for (const i of list) { const d = dist(at(m, i), root); if (d < best) { best = d; piv = at(m, i) } } // the sheet's own foot, wherever its pivot sits
    for (const i of list) { const d = dist(at(m, i), piv); if (d > E) { E = d; far = at(m, i) } }
    if (E < H * 0.004 || E > H * 0.45) continue
    const axis = norm(sub(far, piv)); let W = 0
    for (const i of list) { const rel = sub(at(m, i), piv); W = Math.max(W, len(sub(rel, mul(axis, dot(rel, axis))))) }
    if (E < W * 1.3) continue
    let carries = false
    for (const i of list) {
      const p = at(m, i), h = dot(sub(p, piv), axis)
      if (h / E >= 0.48 && nearOther(p[0], p[1], p[2], touchR2)) { carries = true; break }
    }
    if (carries) continue
    let bend = sub([0, -1, 0], mul(axis, -axis[1])); bend = len(bend) < 0.2 ? perp(axis) : norm(bend)
    for (const i of list) {
      const rel = sub(at(m, i), piv), h = dot(rel, axis), s = h / E; if (s < 0.55) continue
      const f = smooth(0.55, 1, s), lat = sub(rel, mul(axis, h))
      put(m, i, add(piv, add(mul(axis, h + E * S * 0.16 * f * f), add(mul(lat, 1 - S * 0.8 * f), mul(bend, E * K * 0.22 * f * f))))); mark[i] = 1
    }
  }
}

/** The skin of the stems, as triangles to draw spots from by area. */
function stemSites(m, H) {
  const R = m.rootA, P = m.posA, L = m.solid, idx = [], cum = []; let A = 0
  for (let t = 0; t < L.length; t += 3) {
    const a = L[t], b = L[t + 1], c = L[t + 2]; if (R[a * 7 + 6] || R[b * 7 + 6] || R[c * 7 + 6]) continue
    if (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1] < H * 0.06) continue
    const area = len(cross(sub(at(m, b), at(m, a)), sub(at(m, c), at(m, a)))) / 2; if (!(area > 0)) continue
    A += area; idx.push(t); cum.push(A)
  }
  return idx.length ? { idx, cum, area: A } : null
}
/** One spot on a stem: point, outward normal, the way up the stem, its radius, and the vertex whose motion it takes. */
function site(m, S, rng, H) {
  const x = rng.next() * S.area; let lo = 0, hi = S.cum.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (S.cum[k] < x) lo = k + 1; else hi = k }
  const t = S.idx[lo], v = [m.solid[t], m.solid[t + 1], m.solid[t + 2]], A = at(m, v[0]), B = at(m, v[1]), C = at(m, v[2])
  let u = rng.next(), w = rng.next(); if (u + w > 1) { u = 1 - u; w = 1 - w }
  const p = add(A, add(mul(sub(B, A), u), mul(sub(C, A), w))), N = m.norA, wt = [1 - u - w, u, w]
  let n = norm(cross(sub(B, A), sub(C, A))); const vn = v.reduce((s, i) => add(s, [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]), [0, 0, 0]); if (dot(n, vn) < 0) n = mul(n, -1)
  const pv = v.map(i => [m.rootA[i * 7], m.rootA[i * 7 + 1], m.rootA[i * 7 + 2]]), fl = v.map(i => m.bindA[i * 4]), piv = pv.reduce((s, q, k) => mad(s, q, wt[k]), [0, 0, 0])
  let a = 0, b = 0; for (let k = 1; k < 3; k++) { if (fl[k] < fl[a]) a = k; if (fl[k] > fl[b]) b = k }
  let tan = sub(pv[b], pv[a]); tan = sub(tan, mul(n, dot(tan, n)))
  if (len(tan) < H * 1e-5) { tan = sub([0, 1, 0], mul(n, n[1])); if (len(tan) < 1e-3) tan = perp(n) }
  const near = wt[0] >= wt[1] && wt[0] >= wt[2] ? v[0] : wt[1] >= wt[2] ? v[1] : v[2]
  return { p, n, tan: norm(tan), r: Math.max(dist(p, piv), H * 1e-4), i: near }
}

/** Thorns along the stems: flared at the foot, needle-fine at the end, straight or clawed back towards the ground. */
function thorns(c, m, S, T, K, budget) {
  const { rng, pal, height: H } = c, o = c.once('thorns', r => ({ lay: r.weighted({ single: 3, pair: 2, three: 1 }), bow: r.range(-0.2, 0.45), pale: r.range(0.4, 0.9) }))
  const k = { single: 1, pair: 2, three: 3 }[o.lay], sides = c.sides(5), rows = K > 0.15 ? c.k(7, 4) : c.k(4, 3), per = sides * (rows + 2) * 2 * k
  const want = Math.min(Math.floor(budget / per), c.count(Math.round(T * 340)))
  for (let i = 0; i < want; i++) {
    const s = site(m, S, rng, H); if (s.r < H * 0.0012) continue
    const L = clamp(s.r * 3, H * 0.016, H * 0.07) * (c.g.thornLength ?? 1) * rng.range(0.6, 1.2), w = Math.min(s.r * 0.6, L * 0.16), base = inkOf(m, s.i), side = cross(s.tan, s.n)
    const end = lerp3(pal.tip, pal.rim, 1 - o.pale), fl = m.bindA[s.i * 4], ph = m.bindA[s.i * 4 + 1]
    for (let j = 0; j < k; j++) {
      const a = k === 1 ? 0 : (j - (k - 1) / 2) * 1.05, lean = K > 0.15 ? -0.1 : 0.25 + o.bow * 0.4
      let d = norm(add(add(mul(s.n, Math.cos(a)), mul(side, Math.sin(a))), mul(s.tan, lean)))
      const back = norm(sub(mul(s.tan, -1), mul(d, -dot(s.tan, d)))), turn = norm(cross(d, back)), curl = K * 2.6 + o.bow * 0.5
      const pts = [mad(s.p, s.n, -w * 1.6)]; let p = mad(s.p, s.n, -w * 0.7); for (let q = 0; q <= rows; q++) { const t = q / rows; pts.push(p); p = mad(p, d, L / rows); d = rotate(d, turn, curl / rows * (0.25 + t * 1.5)) }
      like(m, s.i, 0).skin(0.15, 0.75, 0.05); m.held = true // the stem's own pivot: the thorn thickens and grows with it
      tube(m, pts, { sides, cap: 'point', radius: t => t < 0.01 ? 0 : w * ((1 - t) ** 1.15 * 0.85 + 0.05) * (1 + 0.9 * Math.exp(-t * 9)), paint: t => m.ink(lerp3(base, end, smooth(0.05, 0.85, t)), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.72, 1, t) * 0.7 * c.lit) }); m.held = false
    }
  }
}

/** Overlapping scales on the thick of the stems, free edge down like tiles, wrapped round the trunk. */
function plates(c, m, S, P, budget) {
  const { rng, pal, height: H } = c, nu = c.k(10, 6), nv = c.k(6, 4), want = Math.floor(budget / (nu * nv * 2)), cand = [], laid = []
  if (want < 1) return
  const maxR = H * 0.11
  for (let i = 0; i < want * 6; i++) cand.push(site(m, S, rng, H))
  const rmax = cand.reduce((a, s) => Math.max(a, Math.min(s.r, maxR)), 0)
  for (const s of cand) {
    if (laid.length >= want) break
    const sr = Math.min(s.r, maxR)
    if (sr < rmax * mix(0.55, 0.22, P) || sr < H * 0.004) continue
    const Wd = sr * 1.3, Lg = sr * 1.7, gap = Math.min(Wd, Lg) * mix(1.15, 0.62, P)
    if (laid.some(q => dist(q, s.p) < gap)) continue
    laid.push(s.p)
    const N = s.n, Y = mul(s.tan, -1), X = cross(Y, N), th = sr * 0.13, base = inkOf(m, s.i)
    like(m, s.i, 0).skin(0.1, 0.35).glow()
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sa = Math.sin(a), lo = Math.max(0, sa), x = Math.cos(a) * Math.sin(b) * Wd * 0.5 * (1 - 0.42 * lo * lo), y = sa * Math.sin(b) * Lg * 0.5 * (1 + 0.22 * lo ** 4), top = Math.cos(b)
      const z = top * th * 0.5 + th * 0.8 * Math.exp(-((x / (Wd * 0.12)) ** 2)) * Math.max(0, top) - x * x / (2 * sr * 1.05) + smooth(-0.6, 1, y / (Lg * 0.5)) * th * 1.5 - th * 0.55
      return add(s.p, add(mul(X, x), add(mul(Y, y), mul(N, z))))
    }, { loop: true, paint: (u, v) => { const sa = Math.sin(u * TAU), rim = Math.sin(v * Math.PI), out = v < 0.5, lit = smooth(0.2, 1, sa); m.ink(out ? lerp3(base, pal.rim, rim ** 6 * 0.35 * lit + 0.05) : pal.base, out ? 0.55 + 0.45 * lit : 0.3) } })
  }
}

/** Teeth along the open edges of sheets, leaning towards the tip. Each is one two-sided triangle, so they cost almost nothing. */
function barbs(c, m, B, K, budget) {
  const V = m.veil, n = m.n, H = c.height, pal = c.pal, own = new Map(); if (!V.length) return
  for (let t = 0; t < V.length; t += 3) for (let e = 0; e < 3; e++) { const u = V[t + e], v = V[t + (e + 1) % 3], k = u < v ? u * n + v : v * n + u; own.set(k, own.has(k) ? -1 : t) }
  const edges = []; for (const [k, t] of own) if (t >= 0) edges.push(k, t)
  const step = Math.max(1, Math.ceil(edges.length / 2 / Math.max(1, budget)))
  for (let q = 0; q < edges.length; q += 2 * step) {
    const k = edges[q], t = edges[q + 1], u = Math.floor(k / n), v = k % n, w = V[t] !== u && V[t] !== v ? V[t] : V[t + 1] !== u && V[t + 1] !== v ? V[t + 1] : V[t + 2]
    const au = m.skinA[u * 4 + 3], av = m.skinA[v * 4 + 3]; if ((au + av) / 2 < 0.12) continue
    const A = at(m, u), Bp = at(m, v), e = sub(Bp, A), el = len(e); if (el < 1e-7) continue
    const M = lerp3(A, Bp, 0.5), mc = sub(M, at(m, w)), out = norm(sub(mc, mul(e, dot(mc, e) / (el * el)))), fwd = mul(e, (av >= au ? 1 : -1) / el), h = Math.min(el * mix(0.8, 1.7, B), H * 0.03)
    const tipP = add(M, add(mul(out, h), mul(fwd, h * (0.45 + K * 0.8)))), nu = [m.norA[u * 3], m.norA[u * 3 + 1], m.norA[u * 3 + 2]], nv = [m.norA[v * 3], m.norA[v * 3 + 1], m.norA[v * 3 + 2]]
    m.thin(true)
    const i0 = like(m, u).ink(inkOf(m, u), m.inkA[u * 4 + 3]).glow().v(...A, ...nu), i1 = like(m, v).ink(inkOf(m, v), m.inkA[v * 4 + 3]).glow().v(...Bp, ...nv)
    const i2 = like(m, au >= av ? u : v).ink(lerp3(inkOf(m, u), pal.tip, 0.65)).glow(pal.glow2, 0.75 * c.lit).v(...tipP, ...nu)
    m.tri(i0, i1, i2).thin(false)
  }
}
