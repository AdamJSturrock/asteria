// Life stage, death, relic decay, fallen state, and animated GPU leaf-fall pool.
// Any family takes these dials via GENES in group 'stage'. Default (stage 0.4, fallen 0, fall 0) touches nothing.
import { GENES } from '../families/registry.js'
import { add, clamp, cross, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ROLE } from '../motion.js'

Object.assign(GENES, {
  stage: [0, 1, 0.4, 'Life stage', 'stage'],
  fallen: [0, 1, 0, 'Fallen', 'stage'],
  fall: [0, 1, 0, 'Leaf fall', 'stage'],
})
export const STAGES = ['Sprout', 'Young', 'Lush', 'Fruiting', 'Old', 'Dead', 'Relic']

const UP = [0, 1, 0]
const CLOSED_CAP = [[0, 0], [0.55, 0.08], [0.95, 0.35], [1, 0.65], [0.78, 0.95], [0.35, 1.15], [0, 1.22]]
const CLOSED_MUSH = [[0, 0], [0.22, 0.02], [0.65, 0.14], [1, 0.32], [0.92, 0.58], [0.58, 0.85], [0.22, 0.98], [0, 1.02]]

/** Close open solid boundary loops with outward-facing triangle fans (used after branch fractures). */
function sealSolid(m, t0 = 0, darkInk = [0.16, 0.13, 0.10]) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1) }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b) }
  const done = new Set()
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start
    while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const P = m.posA
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length)
    let n = [0, 0, 0]
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length]
      n = add(n, cross([P[q * 3] - c[0], P[q * 3 + 1] - c[1], P[q * 3 + 2] - c[2]], [P[p * 3] - c[0], P[p * 3 + 1] - c[1], P[p * 3 + 2] - c[2]]))
    }
    const nl = Math.hypot(...n); if (nl < 1e-12) continue
    n = [n[0] / nl, n[1] / nl, n[2] / nl]
    const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    m.inkA[j * 4] = darkInk[0]; m.inkA[j * 4 + 1] = darkInk[1]; m.inkA[j * 4 + 2] = darkInk[2]; m.inkA[j * 4 + 3] = 0.45
    m.glowA[j * 4 + 3] = 0; m.roleA[j] = m.roleA[s0]
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Drop vertices not referenced by any remaining triangle, remapping all index lists and metadata so nothing floats. */
function compactMesh(m) {
  const n = m.n, used = new Uint8Array(n)
  for (const L of [m.solid, m.veil, m.clear]) for (let t = 0; t < L.length; t++) used[L[t]] = 1
  let keep = 0; for (let i = 0; i < n; i++) if (used[i]) keep++
  if (keep === n) return
  // Preserve rootMeta and fallMeta ranges across compaction via per-vertex tags.
  const rTag = new Int32Array(n).fill(-1), fTag = new Int32Array(n).fill(-1)
  m.rootMeta.forEach((rm, idx) => { for (let i = Math.max(0, rm.from), e = Math.min(rm.to, n); i < e; i++) rTag[i] = idx })
  m.fallMeta.forEach((fm, idx) => { for (let i = Math.max(0, fm.from), e = Math.min(fm.to, n); i < e; i++) fTag[i] = idx })
  const remap = new Int32Array(n).fill(-1)
  let w = 0
  const copy = (arr, stride, dst, src) => { for (let k = 0; k < stride; k++) arr[dst * stride + k] = arr[src * stride + k] }
  for (let i = 0; i < n; i++) {
    if (!used[i]) continue
    remap[i] = w
    if (w !== i) {
      copy(m.posA, 3, w, i); copy(m.norA, 3, w, i); copy(m.inkA, 4, w, i); copy(m.glowA, 4, w, i)
      copy(m.skinA, 4, w, i); copy(m.bindA, 4, w, i); copy(m.rootA, 7, w, i)
      if (m.hyped) copy(m.hypA, 5, w, i)
      m.roleA[w] = m.roleA[i]; rTag[w] = rTag[i]; fTag[w] = fTag[i]
    }
    w++
  }
  m.n = w
  for (const L of [m.solid, m.veil, m.clear]) for (let t = 0; t < L.length; t++) L[t] = remap[L[t]]
  const rebuild = (old, tag) => {
    const out = []
    for (let i = 0; i < w;) {
      const id = tag[i]; if (id < 0) { i++; continue }
      let j = i + 1; while (j < w && tag[j] === id) j++
      out.push({ ...old[id], from: i, to: j }); i = j
    }
    return out
  }
  m.rootMeta = rebuild(m.rootMeta, rTag)
  m.fallMeta = rebuild(m.fallMeta, fTag)
}

/** Drop any triangle component that became disconnected from the ground (for grounded plants) after stripping or breaking. */
function pruneDisconnected(m) {
  for (let pass = 0; pass < 4; pass++) {
    const n = m.n; if (!n) return
    const P = m.posA, used = new Uint8Array(n)
    for (const L of [m.solid, m.veil, m.clear]) for (let t = 0; t < L.length; t++) used[L[t]] = 1
    let minY = 1e9, maxY = -1e9
    for (let i = 0; i < n; i++) if (used[i]) { const y = P[i * 3 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y }
    if (!(maxY > -1e8)) return
    const H = Math.max(maxY, 0.01)
    if (minY > H * 0.03) return // rootless plant: keep intact
    const up = new Int32Array(n).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[a] = b }
    for (const L of [m.solid, m.veil, m.clear]) for (let t = 0; t < L.length; t += 3) { join(L[t], L[t + 1]); join(L[t], L[t + 2]) }
    // Spatial join strictly tighter than tools/joins.mjs (using actual remaining H = maxY and guaranteed inside joins.mjs 3x3x3 cell).
    const reach = H * 0.009, cell = H * 0.038, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
    for (let i = 0; i < n; i++) if (used[i]) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i) }
    const R = m.rootA, rad = new Float32Array(n)
    for (let i = 0; i < n; i++) if (used[i] && !R[i * 7 + 6]) rad[i] = Math.hypot(P[i * 3] - R[i * 7], P[i * 3 + 1] - R[i * 7 + 1], P[i * 3 + 2] - R[i * 7 + 2])
    for (let i = 0; i < n; i++) {
      if (!used[i]) continue
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell)
      for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) {
        const bucket = grid.get(`${cx + dx},${cy + dy},${cz + dz}`); if (!bucket) continue
        for (const s of bucket) {
          if (find(i) === find(s)) continue
          const sx = P[s * 3] - x, sy = P[s * 3 + 1] - y, sz = P[s * 3 + 2] - z
          if (Math.hypot(sx, sy, sz) < reach) join(i, s)
          else if (!R[s * 7 + 6] && rad[s] > 0 && Math.abs(sx) < cell && Math.abs(sy) < cell && Math.abs(sz) < cell && Math.hypot(R[s * 7] - x, R[s * 7 + 1] - y, R[s * 7 + 2] - z) < rad[s] * 1.005 + reach * 0.3) join(i, s)
        }
      }
    }
    const grounded = new Set()
    for (let i = 0; i < n; i++) if (used[i] && P[i * 3 + 1] < H * 0.0085) grounded.add(find(i))
    if (!grounded.size) return
    let dropped = false
    for (const keyL of ['solid', 'veil', 'clear']) {
      const src = m[keyL], dst = []
      for (let t = 0; t < src.length; t += 3) {
        if (grounded.has(find(src[t]))) dst.push(src[t], src[t + 1], src[t + 2])
        else dropped = true
      }
      m[keyL] = dst
    }
    if (!dropped) break
  }
}

/** Harvest canopy leaves (or synthesize species leaves) into a GPU-animated falling-leaf pool (ROLE.FALL). */
function addFallingLeaves(ctx, m, fall) {
  const rng = ctx.fork('fall').rng, H = ctx.height, P = m.posA, R = m.rootA, n0 = m.n
  if (!n0) return
  // Estimate canopy spread and foot radius from existing vertices.
  let crownR = H * 0.25, footR = H * 0.05
  const highPos = []
  for (let i = 0; i < n0; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], r = Math.hypot(x, z)
    if (y < H * 0.08 && r < H * 0.22 && r > footR) footR = r
    if (y > H * 0.28) { if (r > crownR && r < H * 1.4) crownR = r; if (i % 7 === 0) highPos.push([x, y, z]) }
  }
  // Harvest real canopy veil leaf components (so Fireleaf maples drop real glowing flame-leaves!).
  const comps = []
  if (m.veil.length >= 9) {
    const up = new Int32Array(n0).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
    const inV = new Uint8Array(n0)
    for (let t = 0; t < m.veil.length; t += 3) {
      const a = m.veil[t], b = m.veil[t + 1], c = m.veil[t + 2]
      if (m.roleA[a] === ROLE.FALL) continue
      inV[a] = inV[b] = inV[c] = 1
      const ra = find(a), rb = find(b), rc = find(c); if (ra !== rb) up[rb] = ra; if (ra !== rc) up[rc] = ra
    }
    const map = new Map()
    for (let t = 0; t < m.veil.length; t += 3) {
      const a = m.veil[t]; if (!inV[a]) continue
      const r = find(a); let c = map.get(r); if (!c) map.set(r, c = { verts: new Set(), tris: [] })
      c.tris.push(a, m.veil[t + 1], m.veil[t + 2]); c.verts.add(a); c.verts.add(m.veil[t + 1]); c.verts.add(m.veil[t + 2])
    }
    for (const c of map.values()) {
      const vs = [...c.verts]; if (vs.length < 4 || vs.length > 180) continue
      let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], cx = 0, cy = 0, cz = 0
      for (const i of vs) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
        cx += x; cy += y; cz += z
        if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z
        if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z
      }
      cx /= vs.length; cy /= vs.length; cz /= vs.length
      const ext = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
      if (cy > H * 0.24 && ext > H * 0.015 && ext < H * 0.34) {
        const v0 = vs[0] * 7, launch = R[v0 + 6] && R[v0 + 1] > H * 0.2 ? [R[v0], R[v0 + 1], R[v0 + 2]] : [cx, cy, cz]
        comps.push({ vs, tris: c.tris, center: [cx, cy, cz], launch, ext })
      }
    }
  }
  const N = Math.max(4, Math.min(28, Math.round(ctx.count(8 + fall * 20))))
  // Index every ground-level vertex in a 2D spatial grid so landing spots never touch trunk, roots or static litter.
  const lowCell = Math.max(H * 0.04, 1e-4), lowGrid = new Map(), lKey = (x, z) => `${Math.floor(x / lowCell)},${Math.floor(z / lowCell)}`
  for (let i = 0; i < n0; i++) if (P[i * 3 + 1] < H * 0.07) { const k = lKey(P[i * 3], P[i * 3 + 2]); let l = lowGrid.get(k); if (!l) lowGrid.set(k, l = []); l.push(P[i * 3], P[i * 3 + 2]) }
  const placed = [], minGap = H * 0.032
  const clearLow = (gx, gz, rad) => {
    const k = Math.ceil(rad / lowCell), cx = Math.floor(gx / lowCell), cz = Math.floor(gz / lowCell), r2 = rad * rad
    for (let dx = -k; dx <= k; dx++) for (let dz = -k; dz <= k; dz++) {
      const b = lowGrid.get(`${cx + dx},${cz + dz}`); if (!b) continue
      for (let j = 0; j < b.length; j += 2) if ((b[j] - gx) ** 2 + (b[j + 1] - gz) ** 2 < r2) return false
    }
    return true
  }
  const pickLand = (launch, leafR, idx) => {
    const rMin = Math.max(footR * 1.8 + leafR, H * 0.09), rMax = Math.max(rMin + H * 0.14, crownR * 1.15), need = minGap + leafR * 1.25
    for (let tries = 0; tries < 36; tries++) {
      const a = Math.atan2(launch[2], launch[0]) + rng.range(-1.2, 1.2), r = Math.sqrt(mix(rMin * rMin, rMax * rMax, rng.next()))
      const gx = Math.cos(a) * r, gz = Math.sin(a) * r
      let ok = true
      for (const q of placed) if (Math.hypot(q[0] - gx, q[1] - gz) < need + q[2]) { ok = false; break }
      if (ok && clearLow(gx, gz, need)) { placed.push([gx, gz, leafR]); return [gx, 0.003 * H, gz] }
    }
    const a = idx * GOLDEN, r = rMax + leafR * 2 + (idx % 6) * (minGap + leafR)
    const gx = Math.cos(a) * r, gz = Math.sin(a) * r
    placed.push([gx, gz, leafR])
    return [gx, 0.003 * H, gz]
  }
  // Spread chosen canopy leaves evenly around the crown.
  if (comps.length > 1) {
    for (let i = comps.length - 1; i > 0; i--) { const j = rng.int(0, i); const t = comps[i]; comps[i] = comps[j]; comps[j] = t }
  }
  const I0 = m.inkA, G0 = m.glowA, S0 = m.skinA
  for (let k = 0; k < N; k++) {
    const from = m.n
    let launch, land
    if (comps.length) {
      const comp = comps[k % comps.length], c = comp.center
      launch = [comp.launch[0], Math.max(H * 0.24, comp.launch[1]), comp.launch[2]]
      // Build an orthonormal frame of the leaf blade so we lay it flat on XZ at its ground landing spot.
      let farV = comp.vs[0], farD = 0
      for (const i of comp.vs) { const d = Math.hypot(P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]); if (d > farD) { farD = d; farV = i } }
      const e1 = norm([P[farV * 3] - c[0], P[farV * 3 + 1] - c[1], P[farV * 3 + 2] - c[2]])
      let nSum = [0, 0, 0]
      for (let t = 0; t < comp.tris.length; t += 3) {
        const a = comp.tris[t], b = comp.tris[t + 1], e = comp.tris[t + 2]
        nSum = add(nSum, cross([P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], [P[e * 3] - P[a * 3], P[e * 3 + 1] - P[a * 3 + 1], P[e * 3 + 2] - P[a * 3 + 2]]))
      }
      const e2 = Math.hypot(...nSum) > 1e-9 ? norm(nSum) : perp(e1), e3 = norm(cross(e2, e1))
      land = pickLand(launch, Math.min(farD, H * 0.08), k)
      const yaw = rng.range(0, TAU), cy = Math.cos(yaw), sy = Math.sin(yaw)
      const mapIdx = new Map()
      m.at().thin(true)
      for (const i of comp.vs) {
        const dx = P[i * 3] - c[0], dy = P[i * 3 + 1] - c[1], dz = P[i * 3 + 2] - c[2]
        const lx = dx * e1[0] + dy * e1[1] + dz * e1[2], lz = dx * e3[0] + dy * e3[1] + dz * e3[2], ly = (dx * e2[0] + dy * e2[1] + dz * e2[2]) * 0.25
        const rx = lx * cy - lz * sy, rz = lx * sy + lz * cy
        const py = clamp(land[1] + ly, 0.0015 * H, 0.0085 * H)
        const nv = m.v(land[0] + rx, py, land[2] + rz, 0, 1, 0)
        for (let q = 0; q < 4; q++) { m.inkA[nv * 4 + q] = I0[i * 4 + q]; m.glowA[nv * 4 + q] = G0[i * 4 + q]; m.skinA[nv * 4 + q] = S0[i * 4 + q] }
        mapIdx.set(i, nv)
      }
      for (let t = 0; t < comp.tris.length; t += 3) m.tri(mapIdx.get(comp.tris[t]), mapIdx.get(comp.tris[t + 1]), mapIdx.get(comp.tris[t + 2]))
      m.thin(false)
    } else {
      // Fallback: synthesize a crisp curved alien leaf blade using the species palette.
      const hp = highPos.length ? highPos[rng.int(0, highPos.length - 1)] : [rng.range(-0.15, 0.15) * H, H * rng.range(0.45, 0.85), rng.range(-0.15, 0.15) * H]
      launch = [hp[0], Math.max(H * 0.26, hp[1]), hp[2]]
      const L = H * rng.range(0.035, 0.065), W = L * rng.range(0.45, 0.72), yaw = rng.range(0, TAU)
      land = pickLand(launch, L * 0.6, k)
      const f = { o: land, x: [-Math.sin(yaw), 0, Math.cos(yaw)], y: [Math.cos(yaw), 0, Math.sin(yaw)], z: UP }
      m.at(f, 1)
      surface(m, 2, 4, (u, v) => {
        const s = (u - 0.5) * 2, w = W * 0.5 * Math.sin(Math.PI * (0.06 + v * 0.92)) ** 0.7
        return [s * w, (v - 0.5) * L, Math.min(0.004 * H, (0.08 * s * s + 0.06 * Math.sin(v * Math.PI)) * L)]
      }, {
        thin: true,
        paint: (u, v) => m.skin(0.6, 0.4).ink(ctx.pal.leafAt(clamp(0.2 + v * 0.6)), 0.75 + 0.25 * v).glow(ctx.pal.glow, v * 0.25 * ctx.lit),
      })
      m.at()
    }
    const birth = clamp(launch[1] / H * 0.45 + 0.18, 0.28, 0.65)
    m.markFall({ from, to: m.n, launch, land, slot: N > 1 ? k / (N - 1) : 0, phase: (k * 0.6180339 + rng.range(0, 0.08)) % 1, speed: rng.range(0.55, 1), seed: rng.next(), birth })
  }
}

/** Strip leaves, snap outer branches cleanly, droop & wither heads, crack and bleach skin, kill glow. */
function applyDeath(ctx, m, old, dead, relic) {
  const rng = ctx.fork('death').rng, H = ctx.height, P = m.posA, N = m.norA, I = m.inkA, G = m.glowA, S = m.skinA, B = m.bindA, R = m.rootA
  let removed = false
  // 1. Strip foliage (veil leaf components). Leafy-only plants shrivel instead of vanishing completely.
  if (dead > 0.22 && m.veil.length >= 3) {
    const n = m.n, hasWood = m.solid.length >= m.veil.length * 0.25
    const up = new Int32Array(n).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
    for (let t = 0; t < m.veil.length; t += 3) {
      const a = m.veil[t], b = m.veil[t + 1], c = m.veil[t + 2]
      const ra = find(a), rb = find(b), rc = find(c); if (ra !== rb) up[rb] = ra; if (ra !== rc) up[rc] = ra
    }
    const compStats = new Map()
    for (let t = 0; t < m.veil.length; t += 3) {
      const r = find(m.veil[t]); let st = compStats.get(r); if (!st) compStats.set(r, st = { minY: 1e9, maxY: -1e9, count: 0 })
      for (let k = 0; k < 3; k++) { const y = P[m.veil[t + k] * 3 + 1]; if (y < st.minY) st.minY = y; if (y > st.maxY) st.maxY = y }
      st.count++
    }
    const drop = new Set(), stripChance = hasWood ? clamp((dead - 0.18) * 1.25) : clamp((dead - 0.45) * 0.55)
    const keepOne = !m.solid.length && !m.clear.length
    for (const [r, st] of compStats) {
      if (st.minY < -H * 0.005 && st.maxY < H * 0.06) continue // keep soil hole rims
      if (keepOne && drop.size + 1 >= compStats.size) break
      const h = ((Math.imul(r * 73856093 ^ 19349663, 2654435761) >>> 0) % 10000) / 10000
      if (h < stripChance) drop.add(r)
    }
    if (drop.size) {
      const next = []
      for (let t = 0; t < m.veil.length; t += 3) if (!drop.has(find(m.veil[t]))) next.push(m.veil[t], m.veil[t + 1], m.veil[t + 2])
      m.veil = next; removed = true
    }
  }
  // 2. Break off some outer upper branches cleanly, splinter and seal the fracture ends.
  if (dead > 0.52 && m.solid.length >= 360) {
    const n = m.n; let maxF = 0
    for (let t = 0; t < m.solid.length; t++) { const f = B[m.solid[t] * 4]; if (f > maxF) maxF = f }
    if (maxF >= 0.36) {
      const deg = new Int32Array(n)
      for (let t = 0; t < m.solid.length; t += 3) { deg[m.solid[t]] += 2; deg[m.solid[t + 1]] += 2; deg[m.solid[t + 2]] += 2 }
      const head = new Int32Array(n + 1); for (let i = 0; i < n; i++) head[i + 1] = head[i] + deg[i]
      const adj = new Int32Array(head[n]), pos = head.slice(0, n)
      for (let t = 0; t < m.solid.length; t += 3) {
        const a = m.solid[t], b = m.solid[t + 1], c = m.solid[t + 2]
        adj[pos[a]++] = b; adj[pos[a]++] = c; adj[pos[b]++] = a; adj[pos[b]++] = c; adj[pos[c]++] = a; adj[pos[c]++] = b
      }
      // Find well-separated high tips to consider snapping.
      const tips = []
      for (let i = 0; i < n; i++) {
        if (!deg[i] || R[i * 7 + 6] || B[i * 4] < maxF * 0.62 || P[i * 3 + 1] < H * 0.36) continue
        if (tips.some(v => Math.hypot(P[v * 3] - P[i * 3], P[v * 3 + 1] - P[i * 3 + 1], P[v * 3 + 2] - P[i * 3 + 2]) < H * 0.16)) continue
        tips.push(i); if (tips.length >= 10) break
      }
      const want = Math.min(tips.length, Math.max(1, Math.round(tips.length * (0.28 + 0.22 * dead + 0.15 * relic))))
      const cut = new Uint8Array(n); let cutTris = 0; const maxCutTris = Math.floor(m.solid.length / 3 * 0.28)
      for (let k = 0; k < want && cutTris < maxCutTris; k++) {
        const seedV = tips[rng.int(0, tips.length - 1)]
        if (cut[seedV]) continue
        const cutF = mix(maxF * 0.42, B[seedV * 4] * 0.88, rng.next())
        const q = [seedV], local = new Set([seedV])
        for (let qi = 0; qi < q.length && local.size < 2400; qi++) {
          const u = q[qi]
          for (let e = head[u], ee = head[u + 1]; e < ee; e++) {
            const v = adj[e]; if (local.has(v) || cut[v] || B[v * 4] < cutF || P[v * 3 + 1] < H * 0.24) continue
            local.add(v); q.push(v)
          }
        }
        if (local.size < 6 || local.size > n * 0.25) continue
        let triEst = 0; for (const v of local) triEst += deg[v] / 6
        if (cutTris + triEst > maxCutTris) continue
        for (const v of local) cut[v] = 1
        cutTris += triEst
      }
      if (cutTris > 0) {
        const next = [], border = new Set()
        for (let t = 0; t < m.solid.length; t += 3) {
          const a = m.solid[t], b = m.solid[t + 1], c = m.solid[t + 2], ca = cut[a], cb = cut[b], cc = cut[c]
          if (ca || cb || cc) {
            if (!ca) border.add(a); if (!cb) border.add(b); if (!cc) border.add(c)
            continue
          }
          next.push(a, b, c)
        }
        // Jagged splinter displacement on fracture rim vertices, then seal the broken end watertight.
        for (const v of border) {
          const jig = (noise(P[v * 3] * 35 / H, P[v * 3 + 1] * 35 / H, P[v * 3 + 2] * 35 / H)) * H * 0.012
          const dp = Math.hypot(P[v * 3] - R[v * 7], P[v * 3 + 1] - R[v * 7 + 1], P[v * 3 + 2] - R[v * 7 + 2])
          const radJ = clamp(jig * 0.3, -dp * 0.35, dp * 0.35)
          P[v * 3] += N[v * 3] * radJ; P[v * 3 + 1] += jig; P[v * 3 + 2] += N[v * 3 + 2] * radJ
        }
        m.solid = next
        sealSolid(m, 0, [0.22, 0.18, 0.13])
        removed = true
      }
    }
  }
  if (removed) { pruneDisconnected(m); compactMesh(m) }

  // 3. Wither and droop surviving heads/flowers/parts around their own pivots so sockets stay locked.
  // Re-fetch typed array views in case sealSolid() triggered PlantMesh.grow().
  const P2 = m.posA, N2 = m.norA, I2 = m.inkA, G2 = m.glowA, S2 = m.skinA, R2 = m.rootA
  const n = m.n, wither = Math.max(dead, old * 0.35), o0 = rng.range(0, 99), o1 = rng.range(0, 99)
  if (wither > 0.05) {
    const solidV = new Uint8Array(n), movedSolid = new Uint8Array(n)
    for (let t = 0; t < m.solid.length; t++) solidV[m.solid[t]] = 1
    const groups = new Map()
    for (let i = 0; i < n; i++) {
      if (!R2[i * 7 + 6] || m.roleA[i] === ROLE.FALL) continue
      const k = `${Math.round(R2[i * 7] * 500)},${Math.round(R2[i * 7 + 1] * 500)},${Math.round(R2[i * 7 + 2] * 500)}`
      let g = groups.get(k); if (!g) groups.set(k, g = []); g.push(i)
    }
    for (const verts of groups.values()) {
      const j0 = verts[0] * 7, rx = R2[j0], ry = R2[j0 + 1], rz = R2[j0 + 2]
      if (ry < H * 0.03) continue
      const ax = norm([R2[j0 + 3], R2[j0 + 4], R2[j0 + 5]])
      let maxR = 0
      for (const i of verts) { const d = Math.hypot(P2[i * 3] - rx, P2[i * 3 + 1] - ry, P2[i * 3 + 2] - rz); if (d > maxR) maxR = d }
      if (maxR < H * 0.012) continue
      const hRad = Math.hypot(rx, rz), out = hRad > 1e-4 ? [rx / hRad, 0, rz / hRad] : [Math.cos(rx * 19 + ry * 7), 0, Math.sin(rx * 19 + ry * 7)]
      const droopAx = norm([out[2], 0, -out[0]]), ang = wither * (0.48 + 0.42 * (Math.abs(Math.sin(rx * 17 + rz * 23 + ry * 11))))
      for (const i of verts) {
        const isSolid = solidV[i] === 1
        if (isSolid) movedSolid[i] = 1
        const q = [P2[i * 3] - rx, P2[i * 3 + 1] - ry, P2[i * 3 + 2] - rz], d = Math.hypot(...q), t = clamp(d / maxR)
        if (d < 1e-6) continue
        const h = dot(q, ax), side = sub(q, mul(ax, h)), shrink = 1 - wither * (isSolid ? 0.36 : 0.44) * t
        const crinkle = isSolid ? 0 : noise(P2[i * 3] * 26 / H + o0, P2[i * 3 + 1] * 26 / H, P2[i * 3 + 2] * 26 / H + o1) * wither * 0.1 * d
        let v = add(add(mul(side, shrink), mul(ax, h * (1 - wither * 0.12 * t))), [N2[i * 3] * crinkle, N2[i * 3 + 1] * crinkle, N2[i * 3 + 2] * crinkle])
        v = rotate(v, droopAx, ang * t)
        P2[i * 3] = rx + v[0]; P2[i * 3 + 1] = Math.max(0.002 * H, ry + v[1]); P2[i * 3 + 2] = rz + v[2]
        const rn = norm(rotate([N2[i * 3], N2[i * 3 + 1], N2[i * 3 + 2]], droopAx, ang * t))
        N2[i * 3] = rn[0]; N2[i * 3 + 1] = rn[1]; N2[i * 3 + 2] = rn[2]
      }
    }
    // Recompute smooth outward normals on deformed solid parts so non-uniform shrink and droop keep face and vertex normals aligned.
    const acc = new Float32Array(n * 3)
    for (let t = 0; t < m.solid.length; t += 3) {
      const a = m.solid[t], b = m.solid[t + 1], c = m.solid[t + 2]
      if (!movedSolid[a] && !movedSolid[b] && !movedSolid[c]) continue
      const ax0 = P2[a * 3], ay0 = P2[a * 3 + 1], az0 = P2[a * 3 + 2]
      const ux = P2[b * 3] - ax0, uy = P2[b * 3 + 1] - ay0, uz = P2[b * 3 + 2] - az0
      const vx = P2[c * 3] - ax0, vy = P2[c * 3 + 1] - ay0, vz = P2[c * 3 + 2] - az0
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      if (movedSolid[a]) { acc[a * 3] += nx; acc[a * 3 + 1] += ny; acc[a * 3 + 2] += nz }
      if (movedSolid[b]) { acc[b * 3] += nx; acc[b * 3 + 1] += ny; acc[b * 3 + 2] += nz }
      if (movedSolid[c]) { acc[c * 3] += nx; acc[c * 3 + 1] += ny; acc[c * 3 + 2] += nz }
    }
    for (let i = 0; i < n; i++) {
      if (!movedSolid[i]) continue
      const l = Math.hypot(acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2])
      if (l > 1e-12) { N2[i * 3] = acc[i * 3] / l; N2[i * 3 + 1] = acc[i * 3 + 1] / l; N2[i * 3 + 2] = acc[i * 3 + 2] / l }
    }
    if (dead > 0.2) { pruneDisconnected(m); compactMesh(m) }
  }
  if (dead > 0.7 && ctx.lenses?.length) ctx.lenses.length = 0

  // 4. Crack skin, extinguish glow, bleach and dry colours (and deepen hollow weathering for relics).
  const P3 = m.posA, N3 = m.norA, I3 = m.inkA, G3 = m.glowA, S3 = m.skinA, R3 = m.rootA, n3 = m.n
  const k1 = 15 / H, k2 = 44 / H
  for (let i = 0; i < n3; i++) {
    if (m.roleA[i] === ROLE.FALL) continue
    const p = i * 3, j = i * 4, x = P3[p], y = P3[p + 1], z = P3[p + 2]
    // Glow out when dead, dimming when old.
    G3[j + 3] *= Math.max(0, 1 - dead * 1.45 - old * 0.4)
    const f1 = Math.abs(noise(x * k1 + o0, y * k1 * 0.42, z * k1 + o1)), f2 = Math.abs(noise(x * k2 + o1, y * k2 * 0.55, z * k2 + o0))
    const crack = clamp(smooth(0.09, 0.012, f1) + 0.55 * smooth(0.08, 0.01, f2))
    const furrow = relic > 0 ? smooth(0.16, 0.01, Math.abs(noise(x * k1 * 0.7 + o1, y * k1 * 0.18, z * k1 * 0.7))) : 0
    // Physically indent cracks along inward normal, clamped by distance to pivot so thin twigs never invert.
    if (dead > 0.05 && !R3[i * 7 + 6]) {
      const distP = Math.hypot(x - R3[i * 7], y - R3[i * 7 + 1], z - R3[i * 7 + 2])
      const depth = Math.min(distP * 0.22, H * (0.0022 * dead * crack + 0.0045 * relic * furrow))
      P3[p] -= N3[p] * depth; P3[p + 1] -= N3[p + 1] * depth; P3[p + 2] -= N3[p + 2] * depth
    }
    const lum = I3[j] * 0.3 + I3[j + 1] * 0.55 + I3[j + 2] * 0.15
    const oldCol = [I3[j] * 0.78 + 0.05 * lum, I3[j + 1] * 0.72 + 0.04 * lum, I3[j + 2] * 0.62 + 0.02 * lum]
    const dryCol = [0.42 * (0.42 + 0.85 * lum), 0.37 * (0.42 + 0.85 * lum), 0.29 * (0.42 + 0.85 * lum)]
    const boneCol = [0.49 * (0.45 + 0.85 * lum), 0.48 * (0.45 + 0.85 * lum), 0.44 * (0.45 + 0.85 * lum)]
    const seamDark = 1 - clamp(crack * dead * 0.72 + furrow * relic * 0.65)
    for (let c = 0; c < 3; c++) {
      let col = mix(I3[j + c], oldCol[c], old * 0.65)
      col = mix(col, dryCol[c], dead * 0.88)
      col = mix(col, boneCol[c], relic * 0.75)
      I3[j + c] = col * seamDark
    }
    I3[j + 3] = clamp(I3[j + 3] * (1 - crack * dead * 0.35 - furrow * relic * 0.35))
    S3[j] *= 1 - dead * 0.85
    S3[j + 1] = mix(S3[j + 1], 0.07, Math.max(old * 0.4, dead * 0.92))
    S3[j + 2] *= 1 - dead
  }
  if (dead > 0.05) { pruneDisconnected(m); compactMesh(m) }
}

/** Crust a weathered relic husk with moss cushions, lichen rosettes, shelf brackets and small clustered fungi. */
function addRelicGrowth(ctx, m, relic) {
  const rng = ctx.fork('relic').rng, H = ctx.height, n0 = m.n, P = m.posA, N = m.norA, R = m.rootA
  if (n0 < 12 || !m.solid.length) return
  const budget = Math.min(18000, Math.max(1200, Math.round((m.solid.length / 3) * 0.32)), Math.max(0, 112000 - m.triangles)) * relic * ctx.fine
  let usedTris = 0
  const copyBind = (from, h) => {
    for (let i = from; i < m.n; i++) {
      for (let k = 0; k < 7; k++) m.rootA[i * 7 + k] = m.rootA[h * 7 + k]
      for (let k = 0; k < 4; k++) m.bindA[i * 4 + k] = m.bindA[h * 4 + k]
      m.skinA[i * 4 + 3] = m.skinA[h * 4 + 3]; m.roleA[i] = ROLE.STEM
    }
  }
  // Collect candidate host spots on solid bark, well spaced apart.
  const solidV = new Uint8Array(n0); for (let t = 0; t < m.solid.length; t++) solidV[m.solid[t]] = 1
  const spots = [], minGap = H * 0.032, step = Math.max(1, Math.floor(n0 / 1600))
  for (let i = 0; i < n0; i += step) {
    if (!solidV[i] || m.roleA[i] === ROLE.FALL || R[i * 7 + 6]) continue
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    if (y < H * 0.025 || y > H * 0.88) continue
    if (spots.some(s => Math.hypot(P[s * 3] - x, P[s * 3 + 1] - y, P[s * 3 + 2] - z) < minGap)) continue
    spots.push(i)
  }
  for (let i = spots.length - 1; i > 0; i--) { const j = rng.int(0, i); const t = spots[i]; spots[i] = spots[j]; spots[j] = t }

  const mossA = [0.06, 0.16, 0.04], mossB = [0.19, 0.30, 0.08]
  const lichA = [0.34, 0.44, 0.33], lichB = [0.56, 0.52, 0.34]
  const shelfA = [0.28, 0.14, 0.06], shelfB = [0.62, 0.56, 0.44]
  const capA = [0.38, 0.21, 0.10], capB = [0.54, 0.46, 0.34]
  m.at().glow()
  for (const h of spots) {
    if (usedTris >= budget || m.triangles > 114000) break
    const p = [P[h * 3], P[h * 3 + 1], P[h * 3 + 2]], nrm = norm([N[h * 3], N[h * 3 + 1], N[h * 3 + 2]]), ny = nrm[1], yFrac = p[1] / H
    const stemR = Math.max(H * 0.005, Math.hypot(p[0] - R[h * 7], p[1] - R[h * 7 + 1], p[2] - R[h * 7 + 2]))
    const from = m.n, t0 = m.solid.length
    if (ny > 0.22 && rng.chance(0.55)) {
      // Velvety moss cushion: 3-5 overlapping soft bumpy tufts embedded into upward bark.
      const k = rng.int(3, 5), baseR = Math.min(stemR * 0.95, H * rng.range(0.014, 0.032) * (0.65 + 0.5 * relic)), f = frame(p, nrm)
      for (let c = 0; c < k; c++) {
        const a = c * GOLDEN + rng.range(0, 1), off = c === 0 ? 0 : Math.min(stemR * 0.4, baseR * rng.range(0.35, 0.85)), r = baseR * (c === 0 ? 1 : rng.range(0.55, 0.85))
        const o = mad(add(p, add(mul(f.x, Math.cos(a) * off), mul(f.z, Math.sin(a) * off))), nrm, -r * 0.35)
        const d = norm(add(mul(nrm, 0.65), mul(UP, 0.35)))
        turned(m, o, d, r, [[0, 0], [0.75, 0.08], [1, 0.28], [0.85, 0.52], [0.42, 0.68], [0, 0.74]], {
          sides: ctx.sides(7), section: th => 1 + 0.16 * Math.sin(th * 3 + c * 2),
          paint: v => m.skin(0.42, 0.06).ink([mix(mossA[0], mossB[0], v), mix(mossA[1], mossB[1], v), mix(mossA[2], mossB[2], v)], 0.55 + 0.45 * v).glow(),
        })
      }
    } else if (stemR >= H * 0.012 && Math.abs(ny) < 0.48 && yFrac > 0.08 && yFrac < 0.72 && rng.chance(0.45)) {
      // Watertight tiered woody shelf bracket fungi jutting horizontally out of vertical dead bark.
      const tiers = rng.int(2, 3), out = norm([nrm[0], 0, nrm[2]]), side = norm(cross(UP, out)), baseW = Math.min(stemR * 1.4, H * rng.range(0.022, 0.048) * (0.6 + 0.5 * relic))
      for (let ti = 0; ti < tiers; ti++) {
        const w = baseW * (1 - ti * 0.22) * rng.range(0.85, 1.15), o = add(add(p, [0, (ti - 0.5) * Math.min(stemR * 0.45, baseW * 0.45), 0]), mul(side, rng.range(-0.25, 0.25) * Math.min(stemR * 0.5, baseW)))
        const start = mad(o, out, -Math.min(stemR * 0.6, w * 0.35)), f = { o: start, x: side, y: UP, z: out }
        m.at(f, 1)
        surface(m, ctx.k(10, 6), ctx.k(8, 5), (u, v) => {
          const phi = u * TAU, env = Math.sin(v * Math.PI), th = (v - 0.5) * Math.PI * 1.05
          const reach = w * env * (0.5 - 0.5 * Math.cos(phi)) * (1 + 0.08 * Math.cos(th * 5))
          const thick = w * 0.24 * env * (Math.sin(phi) > 0 ? 0.9 : 0.45)
          return [Math.sin(th) * reach, Math.sin(phi) * thick, Math.cos(th) * reach]
        }, {
          loop: true, flip: true,
          paint: (u, v) => {
            const top = u < 0.5, rim = smooth(0.32, 0.5, u) * (1 - smooth(0.5, 0.68, u))
            const c = top ? shelfA.map((a, i) => mix(a, shelfB[i], rim * 0.85)) : shelfB.map(a => a * 0.85)
            m.skin(0.18, 0.14).ink(c, top ? 0.65 + 0.35 * rim : 0.45 + 0.3 * rim).glow()
          },
        })
        m.at()
      }
    } else if (stemR >= H * 0.01 && yFrac < 0.38 && ny > 0.08 && rng.chance(0.45)) {
      // Cluster of small toadstool fungi sprouting upward from lower damp bark.
      const k = rng.int(2, 4), f = frame(p, nrm), sz = Math.min(stemR * 0.8, H * rng.range(0.012, 0.026) * (0.65 + 0.45 * relic))
      for (let c = 0; c < k; c++) {
        const a = c * GOLDEN + rng.next(), r = sz * rng.range(0.6, 1.15), L = r * rng.range(2.2, 3.6), sp = Math.min(sz * 0.45, stemR * 0.35)
        const base = mad(add(p, add(mul(f.x, Math.cos(a) * sp), mul(f.z, Math.sin(a) * sp))), nrm, -r * 0.45)
        const bend = [Math.cos(a) * r * 0.7, L * 0.55, Math.sin(a) * r * 0.7], top = add(base, [bend[0] * 1.1, L, bend[2] * 1.1])
        tube(m, [base, add(base, bend), top], { sides: 5, cap: 'round', radius: t => r * (0.24 - 0.08 * t), paint: t => m.skin(0.35, 0.15).ink(capB.map(x => x * (0.75 + 0.25 * t)), 0.6 + 0.4 * t).glow() })
        turned(m, mad(top, UP, -r * 0.12), UP, r * 0.85, CLOSED_MUSH, {
          sides: ctx.sides(8),
          paint: v => m.skin(0.38, 0.18).ink([mix(capB[0], capA[0], v), mix(capB[1], capA[1], v), mix(capB[2], capA[2], v)], 0.5 + 0.5 * v).glow(),
        })
      }
    } else if (ny > -0.25) {
      // Ruffled lichen rosette hugging the dead bark.
      const r = Math.min(stemR * 1.05, H * rng.range(0.016, 0.036) * (0.65 + 0.5 * relic)), lobes = rng.int(5, 9), o = mad(p, nrm, -r * 0.18)
      const pale = rng.chance(0.5) ? lichA : lichB
      turned(m, o, nrm, r, CLOSED_CAP, {
        sides: ctx.sides(9), section: (th, v) => (1 + 0.22 * Math.sin(th * lobes) * smooth(0.2, 0.8, v)) * (v < 0.7 ? 1 : 0.75),
        paint: v => m.skin(0.22, 0.1).ink(pale.map(c => c * (0.78 + 0.28 * v)), 0.6 + 0.4 * v).glow(),
      })
      // Flatten the rosette against the bark plane (along nrm).
      for (let i = from; i < m.n; i++) {
        const q = [m.posA[i * 3] - o[0], m.posA[i * 3 + 1] - o[1], m.posA[i * 3 + 2] - o[2]], h0 = dot(q, nrm)
        const s = sub(q, mul(nrm, h0)), flat = add(s, mul(nrm, h0 * 0.18))
        m.posA[i * 3] = o[0] + flat[0]; m.posA[i * 3 + 1] = o[1] + flat[1]; m.posA[i * 3 + 2] = o[2] + flat[2]
      }
    }
    if (m.n > from) { copyBind(from, h); usedTris += (m.solid.length - t0) / 3 }
  }
  m.at()
}

/** Topple a dead plant along the ground with torn-up roots exposed at its base, resting solidly on y = 0 (nothing floating). */
function applyFallen(ctx, m, fallen) {
  const rng = ctx.fork('fallen').rng, H = ctx.height
  if (!m.n) return
  // Estimate actual foot center and radius, then sprout a torn-up earthen root-ball & jagged snapped roots before toppling.
  let fx = 0, fz = 0, fc = 0, footR = H * 0.045
  for (let i = 0; i < m.n; i++) if (m.posA[i * 3 + 1] < H * 0.08) { fx += m.posA[i * 3]; fz += m.posA[i * 3 + 2]; fc++ }
  if (fc) { fx /= fc; fz /= fc }
  for (let i = 0; i < m.n; i++) if (m.posA[i * 3 + 1] < H * 0.08) { const r = Math.hypot(m.posA[i * 3] - fx, m.posA[i * 3 + 2] - fz); if (r < H * 0.18 && r > footR) footR = r }
  const mud = [0.11, 0.08, 0.055], woodSnap = [0.38, 0.32, 0.24], fromRoots = m.n, tRoots = m.solid.length
  m.at().bind(0, 0).flex(0).glow()
  // Cloddy soil plate clinging to the upturned foot.
  turned(m, [fx, footR * 0.35, fz], [0, -1, 0], footR * 1.35 * fallen, [[0, 0], [0.85, 0.12], [1, 0.35], [0.78, 0.65], [0.35, 0.85], [0, 0.92]], {
    sides: ctx.sides(10), section: a => 1 + 0.22 * noise(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 1.3),
    paint: v => m.skin(0.12, 0.06).ink(mud.map(c => c * (0.7 + 0.5 * v)), 0.55 + 0.45 * v).glow(),
  })
  // Jagged torn root stubs radiating downward & outward from the uprooted base.
  const nRoots = Math.round(mix(6, 12, fallen))
  for (let i = 0; i < nRoots; i++) {
    const a = i / nRoots * TAU + rng.range(-0.28, 0.28), L = footR * rng.range(1.6, 3.2) * (0.4 + 0.6 * fallen)
    const w = footR * rng.range(0.14, 0.28), pts = []
    let q = [fx + Math.cos(a) * footR * 0.25 * fallen, footR * 0.15, fz + Math.sin(a) * footR * 0.25 * fallen]
    let d = norm([Math.cos(a) * rng.range(0.55, 1.15), -rng.range(0.4, 1.0), Math.sin(a) * rng.range(0.55, 1.15)])
    for (let s = 0; s <= 5; s++) { pts.push(q); q = mad(q, d, L / 5); d = norm(add(d, mul(rng.dir(), 0.42))) }
    tube(m, pts, {
      sides: 5, cap: 'point', radius: t => w * (1 - t * 0.72),
      paint: t => m.skin(0.14, 0.08).ink([mix(mud[0], woodSnap[0], t * t), mix(mud[1], woodSnap[1], t * t), mix(mud[2], woodSnap[2], t * t)], 0.55 + 0.45 * t).glow(),
    })
  }
  sealSolid(m, tRoots, mud)
  m.markRole(fromRoots, ROLE.STEM)
  if (fallen > 0.05) m.rootMeta = [] // uprooted dead roots rotate solidly as part of the log
  const P = m.posA, N = m.norA, R = m.rootA, B = m.bindA

  // Rigid-body topple around the foot: tilt until both the upturned root-ball and fallen crown rest solidly on y = 0.
  const dirA = rng.range(0, TAU), dir = [Math.cos(dirA), 0, Math.sin(dirA)], rotAx = [dir[2], 0, -dir[0]]
  const theta0 = fallen * Math.PI * 0.46
  let footLow = 1e9, crownAng = 1e9
  for (let i = 0; i < m.n; i++) {
    const rp = rotate([P[i * 3] - fx, P[i * 3 + 1], P[i * 3 + 2] - fz], rotAx, theta0)
    const along = rp[0] * dir[0] + rp[2] * dir[2]
    if (along <= footR * 2.5 && rp[1] < footLow) footLow = rp[1]
  }
  if (footLow > 1e8) footLow = 0
  for (let i = 0; i < m.n; i++) {
    const rp = rotate([P[i * 3] - fx, P[i * 3 + 1], P[i * 3 + 2] - fz], rotAx, theta0)
    const along = rp[0] * dir[0] + rp[2] * dir[2]
    if (along > footR * 2.5) {
      const a = Math.atan2(rp[1] - footLow, along)
      if (a < crownAng) crownAng = a
    }
  }
  const theta = theta0 + (crownAng < 1e8 ? fallen * clamp(crownAng, -0.32, 0.32) : 0)
  let minY = 1e9
  for (let i = 0; i < m.n; i++) {
    const p = i * 3, j = i * 7
    const rp = rotate([P[p] - fx, P[p + 1], P[p + 2] - fz], rotAx, theta)
    const rn = norm(rotate([N[p], N[p + 1], N[p + 2]], rotAx, theta))
    const rr = rotate([R[j] - fx, R[j + 1], R[j + 2] - fz], rotAx, theta)
    const ra = norm(rotate([R[j + 3], R[j + 4], R[j + 5]], rotAx, theta))
    P[p] = rp[0] + fx; P[p + 1] = rp[1]; P[p + 2] = rp[2] + fz
    N[p] = rn[0]; N[p + 1] = rn[1]; N[p + 2] = rn[2]
    R[j] = rr[0] + fx; R[j + 1] = rr[1]; R[j + 2] = rr[2] + fz
    R[j + 3] = ra[0]; R[j + 4] = ra[1]; R[j + 5] = ra[2]
    B[i * 4] *= 1 - fallen * 0.92 // fallen log rests still on the ground
    if (rp[1] < minY) minY = rp[1]
  }
  const liftY = 0.002 * H - minY
  for (let i = 0; i < m.n; i++) {
    P[i * 3 + 1] += liftY
    R[i * 7 + 1] += liftY
  }
  pruneDisconnected(m); compactMesh(m)
}

/** Run life-stage, death, relic decay, fallen topple, and GPU leaf-fall pool before m.finish(). */
export function lifestage(ctx, m) {
  const stage = clamp(ctx.g.stage ?? 0.4), fallen = clamp(ctx.g.fallen ?? 0), fall = clamp(ctx.g.fall ?? 0)
  const old = smooth(0.58, 0.78, stage), dead = Math.max(smooth(0.72, 0.86, stage), fallen * 0.85), relic = smooth(0.86, 0.98, stage)
  if (old <= 0 && dead <= 0 && relic <= 0 && fallen <= 0 && fall <= 0) return
  if (fall > 0 && dead < 0.65 && fallen < 0.35) addFallingLeaves(ctx, m, fall)
  if (old > 0 || dead > 0 || relic > 0) applyDeath(ctx, m, old, dead, relic)
  if (relic > 0.1) { addRelicGrowth(ctx, m, relic); pruneDisconnected(m); compactMesh(m) }
  if (fallen > 0.01) applyFallen(ctx, m, fallen)
  m.at().thin(false).flex(0).glow()
}
