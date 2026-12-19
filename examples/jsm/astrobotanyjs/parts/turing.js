// Turing skin (Gray-Scott reaction-diffusion pelts painted into ink and glow) and grow-time support for X-ray skin.
// Both are 0 by default and cost nothing unless a genome turns them up.
import { GENES } from '../families/registry.js'
import { clamp, mix, smooth } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { Rng } from '../core/rng.js'

Object.assign(GENES, {
  xray: [0, 1, 0, 'X-ray skin', 'skin'],
  turing: [0, 1, 0, 'Turing skin', 'skin'],
  turingForm: [0, 1, 0.5, 'Turing pattern', 'skin'],
  turingScale: [0, 1, 0.5, 'Turing scale', 'skin'],
})

// Five anchor stops along the live Gray-Scott ridge (Du = 0.44, Dv = 0.20, 9-point isotropic stencil):
// spots -> worms/rosettes -> labyrinth maze -> fingerprints/stripes -> reticulated holes.
const STOPS = [
  [0.0, 0.030, 0.0610],
  [0.25, 0.036, 0.0608],
  [0.5, 0.044, 0.0608],
  [0.75, 0.052, 0.0616],
  [1.0, 0.060, 0.0622],
]

/** Map two 0..1 dials (form, scale) to Gray-Scott (F, k) on the active pattern ridge, plus spatial tiling frequency and stretch. */
export function turingParams(form = 0.5, scale = 0.5) {
  const f = clamp(form), s = clamp(scale)
  let i = 1
  while (i < STOPS.length - 1 && STOPS[i][0] < f) i++
  const a = STOPS[i - 1], b = STOPS[i], u = (f - a[0]) / Math.max(1e-6, b[0] - a[0])
  const F = mix(a[1], b[1], u), k = mix(a[2], b[2], u) + (s - 0.5) * 0.0006
  const freq = mix(3.0, 0.95, s)
  const stretch = mix(0.75, 1.35, s)
  return { F, k, freq, stretch }
}

/** Run Gray-Scott reaction-diffusion on a periodic N x N grid. Returns normalized Float32Array in [0, 1]. */
export function grayScott(F, k, N = 48, steps = 440, rng = new Rng('turing:1')) {
  const len = N * N, Du = 0.44, Dv = 0.20, FK = F + k
  let u = new Float32Array(len).fill(1), v = new Float32Array(len)
  let u2 = new Float32Array(len), v2 = new Float32Array(len)
  // Seed a jittered lattice of 5x5 supercritical nuclei so patterns ignite reliably without starving one another.
  const G = Math.max(3, Math.round(N / 12)), step = N / G
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    const cx = Math.floor((gx + rng.range(0.22, 0.78)) * step) % N
    const cy = Math.floor((gy + rng.range(0.22, 0.78)) * step) % N
    for (let dy = -2; dy <= 2; dy++) {
      const y = (cy + dy + N) % N
      for (let dx = -2; dx <= 2; dx++) {
        const idx = y * N + (cx + dx + N) % N
        u[idx] = 0.50 + rng.range(-0.04, 0.04)
        v[idx] = 0.50 + rng.range(-0.04, 0.04)
      }
    }
  }
  for (let s = 0; s < steps; s++) {
    for (let y = 0; y < N; y++) {
      const ym = ((y - 1 + N) % N) * N, y0 = y * N, yp = ((y + 1) % N) * N
      for (let x = 0; x < N; x++) {
        const xm = (x - 1 + N) % N, xp = (x + 1) % N, i = y0 + x
        const uc = u[i], vc = v[i]
        const lu = 0.2 * (u[y0 + xm] + u[y0 + xp] + u[ym + x] + u[yp + x]) + 0.05 * (u[ym + xm] + u[ym + xp] + u[yp + xm] + u[yp + xp]) - uc
        const lv = 0.2 * (v[y0 + xm] + v[y0 + xp] + v[ym + x] + v[yp + x]) + 0.05 * (v[ym + xm] + v[ym + xp] + v[yp + xm] + v[yp + xp]) - vc
        const uvv = uc * vc * vc
        const un = uc + Du * lu - uvv + F * (1 - uc)
        const vn = vc + Dv * lv + uvv - FK * vc
        u2[i] = un < 0 ? 0 : un > 1 ? 1 : un
        v2[i] = vn < 0 ? 0 : vn > 1 ? 1 : vn
      }
    }
    const tu = u; u = u2; u2 = tu
    const tv = v; v = v2; v2 = tv
  }
  let lo = 1e9, hi = -1e9
  for (let i = 0; i < len; i++) { const q = v[i]; if (q < lo) lo = q; if (q > hi) hi = q }
  const span = hi - lo, out = new Float32Array(len)
  if (span > 1e-4) for (let i = 0; i < len; i++) out[i] = (v[i] - lo) / span
  return { data: out, size: N, min: lo, max: hi, span }
}

/** Bilinear periodic lookup on an N x N field at coordinates (u, v) in tile units. */
function sample2D(data, N, u, v) {
  let x = (u * N) % N; if (x < 0) x += N; if (x >= N) x = 0
  let y = (v * N) % N; if (y < 0) y += N; if (y >= N) y = 0
  const x0 = x | 0, y0 = y | 0, x1 = (x0 + 1) % N, y1 = (y0 + 1) % N, fx = x - x0, fy = y - y0
  const a = data[y0 * N + x0], b = data[y0 * N + x1], c = data[y1 * N + x0], d = data[y1 * N + x1]
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}

/** Contrast-preserving triplanar sample of a periodic 2D Turing field at world point (x, y, z) and normal (nx, ny, nz). */
function triSample(data, N, x, y, z, nx, ny, nz, fx, fy, ox, oy, oz) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz)
  const x2 = ax * ax, y2 = ay * ay, z2 = az * az
  let wx = x2 * x2 * x2, wy = y2 * y2 * y2, wz = z2 * z2 * z2
  const sum = wx + wy + wz
  if (sum > 1e-9) { wx /= sum; wy /= sum; wz /= sum } else { wx = 0; wy = 1; wz = 0 }
  const sx = sample2D(data, N, z * fx + oz, y * fy + oy)
  const sy = sample2D(data, N, x * fx + ox, z * fx + oz)
  const sz = sample2D(data, N, x * fx + ox, y * fy + oy)
  const avg = wx * sx + wy * sy + wz * sz
  const norm = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1
  return clamp(0.5 + (avg - 0.5) / norm)
}

/** Paint a reaction-diffusion pelt into vertex ink, glow and skin gloss/softness. */
function paintTuring(ctx, m, amount) {
  const g = ctx.g, H = Math.max(ctx.height, 0.01), pal = ctx.pal, rng = ctx.fork('turing').rng
  const { F, k, freq, stretch } = turingParams(g.turingForm ?? 0.5, g.turingScale ?? 0.5)
  const lowDetail = (ctx.detail ?? 1) < 0.3
  const field = grayScott(F, k, lowDetail ? 32 : 48, lowDetail ? 300 : 440, rng)
  if (field.span <= 1e-4) return
  const fx = freq / H, fy = freq * stretch / H
  const ox = rng.range(0, 1), oy = rng.range(0, 1), oz = rng.range(0, 1)
  const style = ctx.once('turing:style', r => ({
    invert: r.chance(0.25),
    ringGlow: r.chance(0.45),
    glowAlt: r.chance(0.35),
    accent: r.pick(['rim', 'tip', 'disc']),
  }))
  const hiCol = pal[style.accent] ?? pal.rim, loCol = pal.base, glowCol = style.glowAlt ? pal.glow2 : pal.glow
  const P = m.posA, N = m.norA, I = m.inkA, G = m.glowA, S = m.skinA, R = m.rootA
  const n = m.n, data = field.data, sz = field.size, lit = ctx.lit ?? 0.7

  for (let i = 0; i < n; i++) {
    const p3 = i * 3, j = i * 4
    let v = triSample(data, sz, P[p3], P[p3 + 1], P[p3 + 2], N[p3], N[p3 + 1], N[p3 + 2], fx, fy, ox, oy, oz)
    if (style.invert) v = 1 - v
    const mark = smooth(0.22, 0.78, v)
    const border = 4 * mark * (1 - mark) // peaks cleanly along the contour of spots and stripes
    const part = R[i * 7 + 6]
    const hi = part ? pal.tip : hiCol
    // Deepen background slightly, lift foreground toward palette accent, etch a subtle dark rosette rim on the boundary.
    const bgDark = 1 - amount * 0.34 * (1 - mark) - amount * 0.16 * border
    const hiMix = amount * mark * 0.72
    const loMix = amount * (1 - mark) * 0.25
    for (let c = 0; c < 3; c++) {
      const base = I[j + c] * bgDark
      I[j + c] = clamp(mix(mix(base, loCol[c], loMix), hi[c], hiMix), 0, 2)
    }
    // Crisp sparse bioluminescence on ridge cores or maze borders (kept tight so glow stays under ~20% of the body).
    const gMask = style.ringGlow ? smooth(0.55, 0.98, border) * 0.55 : smooth(0.68, 0.96, mark) * 0.65
    const gAmt = amount * gMask * lit
    if (gAmt > G[j + 3]) { G[j] = glowCol[0]; G[j + 1] = glowCol[1]; G[j + 2] = glowCol[2]; G[j + 3] = gAmt }
    // Subtle tactile contrast: pattern ridges slightly glossier and softer.
    S[j] = clamp(S[j] + amount * (mark - 0.35) * 0.14)
    S[j + 1] = clamp(S[j + 1] + amount * (mark - 0.4) * 0.22)
  }
}

/** Find connected components of an index list over vertices 0..n-1. Returns { count, compOf: Int32Array }. */
function meshComponents(list, n) {
  const up = new Int32Array(n).fill(-1)
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }
  for (let t = 0; t < list.length; t += 3) {
    const a = list[t], b = list[t + 1], c = list[t + 2]
    if (up[a] < 0) up[a] = a; if (up[b] < 0) up[b] = b; if (up[c] < 0) up[c] = c
    const ra = find(a), rb = find(b), rc = find(c)
    if (rb !== ra) up[rb] = ra
    if (rc !== ra) up[rc] = ra
  }
  const map = new Map(), compOf = new Int32Array(n).fill(-1)
  for (let i = 0; i < n; i++) if (up[i] >= 0) { const r = find(i); let id = map.get(r); if (id === undefined) { id = map.size; map.set(r, id) } compOf[i] = id }
  return { count: map.size, compOf }
}

/** Grow-time companion for X-ray skin: boosts wax softness, promotes outer covering components to glass past smoked-glass threshold while keeping glowing inner organs solid, and etches vascular veins. */
function applyXray(ctx, m, X) {
  const wax = smooth(0, 0.42, X), smoke = smooth(0.38, 0.72, X), ghost = smooth(0.65, 1, X)
  const n = m.n, P = m.posA, S = m.skinA, G = m.glowA, R = m.rootA, H = Math.max(ctx.height, 0.01), pal = ctx.pal, lit = ctx.lit ?? 0.7
  // Wax stage: soften tissue and shift gloss gently even before outer shells turn to glass.
  for (let i = 0; i < n; i++) {
    const j = i * 4
    S[j] = clamp(mix(S[j], Math.max(S[j], 0.74), wax * 0.85))
    S[j + 1] = clamp(mix(S[j + 1], mix(0.42, 0.88, smoke), wax * 0.7))
  }
  if (X <= 0.42) return

  // Above wax: move whole outer covering components from solid/veil to clear (glass), keeping inner glowing organs solid.
  const movedVerts = new Uint8Array(n)
  if (m.solid.length) {
    const { count, compOf } = meshComponents(m.solid, n)
    const info = Array.from({ length: count }, () => ({ verts: 0, tris: 0, glow: 0, part: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }))
    for (let i = 0; i < n; i++) {
      const c = compOf[i]; if (c < 0) continue
      const o = info[c]; o.verts++; o.glow += G[i * 4 + 3]; o.part += R[i * 7 + 6]
      for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < o.lo[k]) o.lo[k] = v; if (v > o.hi[k]) o.hi[k] = v }
    }
    for (let t = 0; t < m.solid.length; t += 3) { const c = compOf[m.solid[t]]; if (c >= 0) info[c].tris++ }
    const totalTris = m.solid.length / 3
    const keepSolid = new Uint8Array(count), big = []
    for (let d = 0; d < count; d++) if (info[d].tris > 20) big.push(d)
    for (let c = 0; c < count; c++) {
      const o = info[c]; if (!o.verts) continue
      const meanGlow = o.glow / o.verts, partShare = o.part / o.verts
      if (meanGlow > 0.28) { keepSolid[c] = 1; continue }
      // Small organ sitting inside another solid shell's bounding box stays solid as an inner organ.
      if (partShare > 0.5 && o.tris < totalTris * 0.14) {
        const cx = (o.lo[0] + o.hi[0]) * 0.5, cy = (o.lo[1] + o.hi[1]) * 0.5, cz = (o.lo[2] + o.hi[2]) * 0.5
        for (let bi = 0; bi < big.length; bi++) {
          const d = big[bi]
          if (d === c || info[d].tris <= o.tris * 2) continue
          const q = info[d]
          if (cx > q.lo[0] && cx < q.hi[0] && cy > q.lo[1] && cy < q.hi[1] && cz > q.lo[2] && cz < q.hi[2]) { keepSolid[c] = 1; break }
        }
      }
    }
    const nextSolid = []
    for (let t = 0; t < m.solid.length; t += 3) {
      const a = m.solid[t], b = m.solid[t + 1], e = m.solid[t + 2], c = compOf[a]
      if (c >= 0 && keepSolid[c]) nextSolid.push(a, b, e)
      else { m.clear.push(a, b, e); movedVerts[a] = movedVerts[b] = movedVerts[e] = 1 }
    }
    m.solid = nextSolid
  }

  if (X > 0.48 && m.veil.length) {
    const { count, compOf } = meshComponents(m.veil, n)
    const gSum = new Float32Array(count), vCnt = new Uint32Array(count)
    for (let i = 0; i < n; i++) { const c = compOf[i]; if (c >= 0) { gSum[c] += G[i * 4 + 3]; vCnt[c]++ } }
    const nextVeil = []
    for (let t = 0; t < m.veil.length; t += 3) {
      const a = m.veil[t], b = m.veil[t + 1], e = m.veil[t + 2], c = compOf[a]
      if (c >= 0 && vCnt[c] && gSum[c] / vCnt[c] > 0.45) nextVeil.push(a, b, e)
      else { m.clear.push(a, b, e); movedVerts[a] = movedVerts[b] = movedVerts[e] = 1 }
    }
    m.veil = nextVeil
  }
  m.thin(false)

  // Tune transparency softness and etch subtle glowing vascular veins into the translucent shell.
  const shellSoft = mix(0.3, 0.94, smooth(0.42, 1, X)), seed = ctx.fork('xray').rng.range(0, 99)
  const veinBoost = (smoke * 0.28 + ghost * 0.52) * lit
  for (let i = 0; i < n; i++) {
    if (!movedVerts[i]) continue
    const j = i * 4, px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2]
    S[j] = shellSoft
    S[j + 1] = clamp(mix(S[j + 1], 0.94, smoke))
    const v = Math.abs(fbm(px * 7 / H + seed, py * 4 / H, pz * 7 / H, 3))
    const ridge = smooth(0.11, 0, v) * veinBoost
    if (ridge > G[j + 3]) { G[j] = pal.glow[0]; G[j + 1] = pal.glow[1]; G[j + 2] = pal.glow[2]; G[j + 3] = ridge }
  }
}

/** Run once on every plant after build/weather/matter. Does nothing when turing and xray are 0. */
export function turing(ctx, m) {
  const g = ctx.g
  const T = clamp(+(g?.turing) || 0), X = clamp(+(g?.xray) || 0)
  if (T >= 0.01) paintTuring(ctx, m, T)
  if (X >= 0.01) applyXray(ctx, m, X)
}
