// Herbclumps (id 'herbpot'): small fragrant clumps rooted straight in the ground, with dark soil or moss at their feet.
// Square stems, leaves in opposite pairs or whorls, spikes of tiny lit flowers, oil glands that glow.
import { add, clamp, cross, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { hang, onSide, onTip, spine } from './harvest.js'

const HERBS = {
  mint: { leaf: 'ovate', wide: 0.55, serr: 0.08, crinkle: 0.07, cup: 0.12, gloss: 0.4, nodes: 7, stems: [6, 12], per: 2, spike: 'whorls', bloom: 0.5, leafLen: 0.15, bare: 0 },
  basil: { leaf: 'ovate', wide: 0.72, serr: 0.01, crinkle: 0.02, cup: 0.4, gloss: 0.85, nodes: 6, stems: [4, 8], per: 2, spike: 'tiers', bloom: 0.45, leafLen: 0.19, bare: 0 },
  lavender: { leaf: 'linear', wide: 0.1, serr: 0, crinkle: 0, cup: 0.25, gloss: 0.2, nodes: 9, stems: [14, 24], per: 2, spike: 'dense', bloom: 1, leafLen: 0.12, bare: 0.5, silver: 0.45 },
  rosemary: { leaf: 'linear', wide: 0.07, serr: 0, crinkle: 0, cup: 0.35, gloss: 0.6, nodes: 16, stems: [6, 11], per: 4, spike: 'scatter', bloom: 0.7, leafLen: 0.07, bare: 0, woody: true },
  starwort: { leaf: 'lance', wide: 0.2, serr: 0, crinkle: 0.02, cup: 0.15, gloss: 0.7, nodes: 6, stems: [4, 9], per: 5, spike: 'spiral', bloom: 0.8, leafLen: 0.13, bare: 0, glands: true },
}

/** A herb leaf in frame f (+y along it, +z its face). */
function herbLeaf(ctx, m, f, size, h, tone) {
  const pal = ctx.pal; m.at(f, size)
  const w = v => h.leaf === 'ovate' ? Math.sin(Math.PI * Math.min(1, v ** 0.75 * 0.98 + 0.02)) * (1 - v * 0.2) : h.leaf === 'lance' ? Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) ** 0.7 * (1 - v * 0.4) : Math.min(1, v * 8) * (1 - v ** 3 * 0.8)
  surface(m, ctx.k(h.leaf === 'ovate' ? 6 : 2, 2), ctx.k(h.leaf === 'ovate' ? 8 : 5, 3), (u, v) => { const x = (u - 0.5) * 2, ww = w(v) * h.wide * 0.5 * (1 + h.serr * Math.sin(v * 38)); return [x * ww, v, Math.abs(x) ** 1.4 * ww * h.cup * 2 + h.crinkle * Math.sin(x * 7) * Math.sin(v * 14) - v * v * 0.12] },
    { thin: true, paint: (u, v, p) => { const x = Math.abs(u - 0.5) * 2, vein = h.leaf === 'ovate' ? Math.abs(Math.sin((v * 5 - x * 1.3) * Math.PI)) ** 12 * (1 - x * 0.7) : 0, gl = h.glands ? smooth(0.18, 0.08, cells(p[0] * 9 + tone * 40, p[1] * 9, 0)[0]) : 0; m.skin(0.6, h.gloss).ink(lerp(lerp(pal.leafAt(clamp(0.3 + v * 0.35 + tone)), pal.rim, (h.silver ?? 0) + vein * 0.25), pal.tip, gl * 0.6), 0.55 + 0.45 * v).glow(pal.glow2, (gl * 0.9 + vein * 0.12) * ctx.lit) } })
  m.at()
}

/** A floret: a small trumpet with a flared lip. */
const FLORET = [[0.25, 0], [0.3, 1.1], [0.55, 1.8], [1, 2.2], [0.7, 2.5], [0, 2.4]]
function spike(ctx, m, b, d, L, h, o, cap = 200, rBase = L * 0.02) {
  const { pal, rng } = ctx, N = ctx.k(8, 4), pts = []; let p = b, e = d
  for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, e, L / N); e = norm(add(e, [0, 0.04, 0])) }
  const at = t => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)); return { p: lerp(pts[i], pts[i + 1], f - i), d: norm(sub(pts[i + 1], pts[i])) } }
  const rAt = t => mix(Math.min(rBase * 0.95, L * 0.02), L * 0.02 * (1 - t * 0.6), smooth(0, 0.15, t))
  tube(m, pts, { sides: 4, keepRoot: true, cap: 'point', radius: rAt, paint: t => m.skin(0.4, 0.4).ink(pal.leafAt(0.5 + t * 0.3)).glow() })
  const kind = h.spike, whorls = { whorls: 5, tiers: 4, dense: 12, scatter: 5, spiral: 1 }[kind], fs = L * (kind === 'dense' ? 0.035 : 0.05) * o.floret
  if (kind === 'spiral') { const n = Math.min(Math.floor(cap), ctx.count(36) + 8); for (let i = 0; i < n; i++) { const t = 0.15 + 0.85 * i / n, q = at(t), x = perp(q.d), z = cross(q.d, x), a = t * 18, out = norm(add(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), mul(q.d, 0.4))); turned(m, mad(q.p, out, rAt(t) * 0.6), out, fs * (1.2 - t * 0.5), FLORET, { sides: ctx.sides(5), paint: v => m.skin(0.8, 0.5).ink(pal.discAt(0.3 + v * 0.65)).glow(pal.glow2, v * 0.85 * ctx.lit) }) } return }
  for (let j = 0; j < whorls; j++) {
    const t = kind === 'dense' ? 0.25 + 0.75 * j / whorls : 0.2 + 0.8 * j / whorls, q = at(t), x = perp(q.d), z = cross(q.d, x), k = kind === 'dense' ? 7 : kind === 'scatter' ? 2 : 6, sz = fs * (1.15 - t * 0.45)
    if (kind === 'tiers') for (let s = 0; s < 2; s++) { const a = s * Math.PI + j, bd = norm(add(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), mul(q.d, -0.2))), f = frame(q.p, bd, cross(bd, q.d)); m.at(f, sz * 2.2).anchor(b, d); surface(m, 2, 3, (u, v) => { const e = (u - 0.5) * 2; return [e * Math.sin(Math.PI * v) * 0.4, v, e * e * 0.15] }, { thin: true, paint: (u, v) => m.skin(0.7, 0.5).ink(pal.leafAt(0.5 + v * 0.3)).glow() }); m.at().root(b, d); m.held = true }
    for (let i = 0, nf = Math.max(2, Math.min(ctx.count(k) + (kind === 'scatter' ? 0 : 2), Math.floor(cap / whorls))); i < nf; i++) { const a = (i + j * 0.5) / nf * TAU + rng.range(-0.2, 0.2), out = norm(add(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), mul(q.d, kind === 'dense' ? 0.6 : 0.3))); turned(m, mad(q.p, out, rAt(t) * 0.6), out, sz, FLORET, { sides: ctx.sides(kind === 'dense' ? 4 : 5), paint: v => m.skin(0.8, 0.5).ink(pal.discAt(clamp(0.3 + v * 0.6 + t * 0.1))).glow(pal.glow2, v ** 2 * 0.9 * ctx.lit) }) }
  }
  turned(m, pts[N], at(1).d, fs * 0.9, PROFILES.drop, { sides: ctx.sides(5), paint: v => m.skin(0.7, 0.6).ink(pal.discAt(0.7 + v * 0.3)).glow(pal.glow2, 0.9 * ctx.lit) })
}

const CLOD = [[0, 0], [0.72, 0.14], [1, 0.48], [0.85, 0.92], [0.45, 1.2], [0, 1.3]]
const MOSS = [[0, 0], [0.36, 0.28], [0.38, 1.15], [0, 2.2]]

/** A low hummock of dark earth or velvety moss at the clump's feet, closed flat on y = 0, with clods, tufts and anchoring rootlets. */
function groundFoot(ctx, m, c, Rx, Rz, Hm, yaw, o, seed, woody, scale) {
  const { rng, pal, height: H } = ctx, up = [0, 1, 0], cy = Math.cos(yaw), sy = Math.sin(yaw), Rm = Math.sqrt(Rx * Rz)
  const toW = (lx, y, lz) => [c[0] + lx * cy - lz * sy, y, c[2] + lx * sy + lz * cy]
  const toL = (wx, wz) => { const dx = wx - c[0], dz = wz - c[2]; return [dx * cy + dz * sy, -dx * sy + dz * cy] }
  const edge = a => 1 + 0.08 * Math.sin(a * 2 + seed) + 0.06 * Math.cos(a * 3 - seed * 1.4) + 0.045 * Math.sin(a * 5 + seed * 2.1) + 0.025 * Math.cos(a * 7 - seed * 0.9)
  const mossAt = (wx, wz) => o.foot === 'soil' ? 0 : o.foot === 'moss' ? 1 : smooth(-0.08, 0.32, fbm(wx / Rm * 2.3 + seed + 7, 1.3, wz / Rm * 2.3, 3) + 0.08)
  const surfY = (q, wx, wz) => {
    const s = clamp(1 - q), mp = mossAt(wx, wz)
    const soilP = s ** 1.15 * (1.85 - 0.85 * s), mossP = Math.sin(s * Math.PI * 0.5) ** 0.72
    const bump = mix(0.22, 0.26, mp) * fbm(wx / Rm * 3.2 + seed, seed * 0.5, wz / Rm * 3.2, 3)
    return Hm * mix(soilP, mossP * 1.08, mp) * Math.max(0.58, 1 + bump * smooth(0, 0.28, s))
  }
  const nu = ctx.k(Rx > Rz * 1.3 ? 40 : 32, 14), nv = ctx.k(12, 7), topRows = nv - 3
  const gridY = new Float32Array((topRows + 1) * nu)
  for (let k = 0; k <= topRows; k++) {
    const q = 0.96 * (1 - k / topRows)
    for (let i = 0; i < nu; i++) {
      const a = i / nu * TAU, e = edge(a), w = toW(Math.cos(a) * q * Rx * e, 0, Math.sin(a) * q * Rz * e)
      gridY[k * nu + i] = surfY(q, w[0], w[2])
    }
  }
  // Exact height of the triangulated cushion at local (lx, lz), so clods, tufts, rootlets and stems meet it flush.
  const heightAt = (lx, lz) => {
    const ex = lx / Rx, ez = lz / Rz, ang = (Math.atan2(ez, ex) + TAU) % TAU, q = Math.hypot(ex, ez) / edge(ang)
    if (q >= 1) return 0
    const fu = ((Math.atan2(ez, ex) / TAU + 1) % 1) * nu, i0 = Math.floor(fu) % nu, i1 = (i0 + 1) % nu, su = fu - Math.floor(fu)
    if (q >= 0.96) return mix(gridY[i0], gridY[i1], su) * ((1 - q) / 0.04)
    const fk = (1 - q / 0.96) * topRows, k0 = clamp(Math.floor(fk), 0, topRows - 1), k1 = k0 + 1, sk = clamp(fk - k0)
    const a0 = gridY[k0 * nu + i0], b0 = gridY[k0 * nu + i1], c0 = gridY[k1 * nu + i1], d0 = gridY[k1 * nu + i0]
    return su <= sk ? a0 * (1 - sk) + d0 * (sk - su) + c0 * su : a0 * (1 - su) + b0 * (su - sk) + c0 * sk
  }
  // Rows 0..2 close the underside on y = 0; row 3 steps up at the same radius as row 1 so rim normals face outwards.
  surface(m.at(), nu, nv, (u, v) => {
    const i = Math.round(u * nu) % nu, j = Math.round(v * nv), a = i / nu * TAU, e = edge(a)
    if (j === 0) return [c[0], 0, c[2]]
    if (j === 1) return toW(Math.cos(a) * 0.96 * Rx * e, 0, Math.sin(a) * 0.96 * Rz * e)
    if (j === 2) return toW(Math.cos(a) * Rx * e, 0, Math.sin(a) * Rz * e)
    const k = j - 3, q = 0.96 * (1 - k / topRows), w = toW(Math.cos(a) * q * Rx * e, 0, Math.sin(a) * q * Rz * e)
    return [w[0], gridY[k * nu + i], w[2]]
  }, {
    loop: true, paint: (u, v, p, nrm) => {
      const j = Math.round(v * nv), hFrac = clamp(p[1] / (Hm || 1))
      const n1 = fbm(p[0] / Rm * 4.5 + seed, p[1] / Rm * 4, p[2] / Rm * 4.5, 3)
      const [f1] = cells(p[0] / Rm * 11 + seed, p[1] / Rm * 11, p[2] / Rm * 11), grain = smooth(0.16, 0.62, f1)
      const patch = o.foot === 'soil' ? 0 : o.foot === 'moss' ? smooth(-0.35, 0.15, n1 + 0.35) * smooth(0.05, 0.28, hFrac) : mossAt(p[0], p[2]) * smooth(0.05, 0.25, hFrac)
      const k = 0.062 + 0.042 * n1 + 0.014 * (1 - grain), soilC = [k * 1.24 + pal.base[0] * 0.22, k + pal.base[1] * 0.22, k * 0.78 + pal.base[2] * 0.22]
      const mossC = lerp(pal.stemAt(clamp(0.06 + hFrac * 0.2)), pal.leafAt(clamp(0.14 + hFrac * 0.22 + n1 * 0.16 + (1 - grain) * 0.08)), 0.58)
      const ao = j < 2 ? 0.35 : 0.42 + 0.46 * smooth(0, 0.62, hFrac) * (0.75 + 0.25 * clamp(nrm[1])) + 0.12 * (1 - grain)
      const lit = j < 2 ? 0 : smooth(0.58, 0.9, n1 + 0.4) * (patch > 0.4 ? 0.14 : 0.1) * ctx.lit
      m.root(p, up, false).bind(0, 0).flex(0).skin(mix(0.04, 0.38, patch), mix(0.08, 0.16, patch)).ink(lerp(soilC, mossC, patch), ao).glow(patch > 0.4 ? pal.glow : pal.glow2, lit)
    },
  })
  // Clods of loose earth embedded into soil or mixed hummocks.
  if (o.foot !== 'moss') {
    const nCrumb = o.foot === 'soil' ? ctx.count(10) + 2 : ctx.count(6) + 1
    for (let i = 0; i < nCrumb; i++) {
      const a = rng.range(0, TAU), q = rng.range(0.18, 0.84), e = edge(a), lx = Math.cos(a) * q * Rx * e, lz = Math.sin(a) * q * Rz * e
      const my = heightAt(lx, lz), cr = Hm * rng.range(0.18, 0.34), cp = toW(lx, Math.max(0, my - cr * 0.72), lz), d = cp[1] < cr * 0.25 ? up : norm([rng.range(-0.16, 0.16), 1, rng.range(-0.16, 0.16)])
      m.at(); m.root(cp, up, false).bind(0, 0).flex(0); m.held = true
      turned(m, cp, d, cr, CLOD, { sides: 5, section: t => 0.84 + 0.16 * Math.cos(t * 3 + i) + 0.08 * Math.sin(t * 2 - i), paint: v => { const k = 0.055 + 0.04 * v; m.skin(0.04, 0.08).ink([k * 1.24 + pal.base[0] * 0.2, k + pal.base[1] * 0.2, k * 0.78 + pal.base[2] * 0.2], 0.5 + 0.4 * v).glow() } })
      m.held = false
    }
  }
  // Velvety moss tufts nestled into moss or mixed cushions.
  if (o.foot !== 'soil') {
    const nTuft = o.foot === 'moss' ? ctx.count(16) + 4 : ctx.count(9) + 2
    for (let i = 0; i < nTuft; i++) {
      const a = i * GOLDEN + rng.range(-0.3, 0.3), q = Math.sqrt((i + 0.5) / nTuft) * 0.82, e = edge(a), lx = Math.cos(a) * q * Rx * e, lz = Math.sin(a) * q * Rz * e, w0 = toW(lx, 0, lz)
      if (o.foot === 'mixed' && mossAt(w0[0], w0[2]) < 0.35) continue
      const my = heightAt(lx, lz), sz = Hm * rng.range(0.2, 0.36) * (1.15 - q * 0.4)
      const base = [w0[0], Math.max(H * 0.001, my - Math.min(sz * 0.55, my * 0.48)), w0[2]], ph = (i * 0.17 + seed) % 1, sprigs = rng.int(3, 4)
      m.at().bind(0, ph)
      for (let k = 0; k < sprigs; k++) {
        const sa = k / sprigs * TAU + rng.range(-0.4, 0.4), tilt = rng.range(0.2, 0.58), sd = norm([Math.cos(sa) * tilt, 1, Math.sin(sa) * tilt]), s2 = sz * rng.range(0.75, 1.18)
        m.root(base, up, false); m.held = true
        turned(m, base, sd, s2, MOSS, { sides: 3, section: t => 0.72 + 0.28 * Math.cos(t * 2), paint: v => m.flex(s2 * 0.25, v, ph).skin(0.55, 0.2).ink(pal.leafAt(clamp(0.18 + v * 0.32 + (i % 3) * 0.04)), 0.5 + 0.5 * v).glow(pal.glow, v ** 3 * (i % 4 === 0 ? 0.28 : 0.06) * ctx.lit) })
        m.held = false
      }
    }
  }
  // Short anchoring rootlets half-embedded in the earth around the stem bases.
  const nRoot = woody ? rng.int(5, 8) : o.foot === 'moss' ? rng.int(3, 5) : rng.int(4, 7)
  const paintRoot = (t, a2, p) => m.root(p, up, false).bind(0, 0).flex(0).skin(0.25, 0.3).ink(pal.stemAt(clamp(0.06 + (1 - t) * 0.22)), 0.5 + 0.45 * smooth(0, 0.5, p[1] / (Hm || 1))).glow(pal.glow, (1 - t) * 0.12 * ctx.lit)
  for (let i = 0; i < nRoot; i++) {
    const a = i / nRoot * TAU + rng.range(-0.35, 0.35), q0 = rng.range(0.08, 0.26), q1 = rng.range(0.62, 0.84), bend = rng.range(-0.22, 0.22), rw = H * (woody ? 0.0085 : 0.0055) * scale * rng.range(0.75, 1.2), M = ctx.k(8, 4), pts = []
    for (let j = 0; j <= M; j++) {
      const t = j / M, q = mix(q0, q1, t), ang = a + bend * Math.sin(t * Math.PI), e = edge(ang), lx = Math.cos(ang) * q * Rx * e, lz = Math.sin(ang) * q * Rz * e
      const my = heightAt(lx, lz), arch = Math.sin(t * Math.PI) * rw * (woody ? 0.45 : 0.2), rise = smooth(0, 0.24, t) * smooth(1, 0.68, t)
      const bury = Math.min(my * 0.5, Math.max(rw * 0.7, my - rw * 1.1))
      pts.push(toW(lx, mix(bury, my + arch, rise), lz))
    }
    m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(6), cap: 'point', radius: t => rw * (1 - t * 0.72), paint: paintRoot })
    if ((woody || o.foot === 'soil') && i % 2 === 0) {
      const fIdx = Math.max(1, Math.round(M * 0.45)), tf = fIdx / M, qf = mix(q0, q1, tf), af = a + bend * Math.sin(tf * Math.PI), side = rng.sign() * rng.range(0.38, 0.62), M2 = ctx.k(5, 3), subPts = [pts[fIdx]]
      for (let j = 1; j <= M2; j++) {
        const t = j / M2, q = mix(qf, Math.min(0.86, qf + 0.28), t), ang = af + side * t, e = edge(ang), lx = Math.cos(ang) * q * Rx * e, lz = Math.sin(ang) * q * Rz * e
        const my = heightAt(lx, lz), bury = Math.min(my * 0.48, Math.max(rw * 0.45, my - rw * 0.8))
        subPts.push(toW(lx, mix(my + rw * 0.15, bury, smooth(0.15, 0.92, t)), lz))
      }
      m.at(); tube(m, subPts, { keepRoot: true, sides: ctx.sides(5), cap: 'point', radius: t => rw * 0.55 * (1 - t * 0.7), paint: paintRoot })
    }
  }
  return { toW, edge, heightAt, heightAtWorld: (wx, wz) => { const [lx, lz] = toL(wx, wz); return heightAt(lx, lz) } }
}

const plan = ctx => ctx.once('herb', r => ({ herb: r.weighted({ mint: 2.5, basil: 2.5, lavender: 2.5, rosemary: 2, starwort: 1.5 }), bed: r.weighted({ clump: 3, spread: 2, tuft: 1.5, drift: 1.5 }), foot: r.weighted({ moss: 2.5, soil: 2.5, mixed: 1.5 }), group: r.chance(0.35) ? r.int(2, 3) : 1, long: r.range(1.7, 2.4), yaw: r.range(-0.4, 0.4), floret: r.range(0.85, 1.25), seed: r.range(0, 50) }))

export function herbpot(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = plan(ctx), h = HERBS[o.herb], up = [0, 1, 0], a0 = rng.range(0, TAU)
  const spec = kind => ({
    clump: { rs: 0.165, sx: 1, lp: 0.8, lean: 1, stems: 1 },
    spread: { rs: 0.23, sx: 1, lp: 0.72, lean: 1.25, stems: 1.1 },
    tuft: { rs: 0.115, sx: 1, lp: 0.88, lean: 0.75, stems: 0.95 },
    drift: { rs: 0.155, sx: o.long, lp: 0.78, lean: 1, stems: 1.65 },
  }[kind])
  const p0 = spec(o.bed), Rx0 = H * p0.rs * 1.42 * p0.sx, Rz0 = H * p0.rs * 1.42
  const clumps = [{ c: [0, 0, 0], s: 1, kind: o.bed, yaw: o.bed === 'drift' ? o.yaw : rng.range(0, TAU) }]
  for (let i = 1; i < o.group; i++) {
    const s = rng.range(0.62, 0.84), kind = o.bed === 'drift' ? 'clump' : o.bed, sp = spec(kind), Rm = H * sp.rs * 1.42 * s
    const a = a0 + i * 2.35 + rng.range(-0.25, 0.25), da = a - clumps[0].yaw
    const r0 = (Rx0 * Rz0) / Math.hypot(Rz0 * Math.cos(da), Rx0 * Math.sin(da)), dd = (r0 + Rm) * rng.range(1.24, 1.38)
    clumps.push({ c: [Math.cos(a) * dd, 0, Math.sin(a) * dd], s, kind, yaw: rng.range(0, TAU) })
  }
  const counts = clumps.map(P => Math.min(26, Math.round(rng.int(...h.stems) * spec(P.kind).stems * (P.s < 0.9 ? 0.7 : 1))))
  const totalStems = counts.reduce((s, x) => s + x, 0), cap = Math.max(12, 1500 / (totalStems * h.bloom + 1))
  clumps.forEach((P, pi) => {
    const sp = spec(P.kind), Rs = H * sp.rs * P.s, Rx = Rs * 1.42 * sp.sx, Rz = Rs * 1.42, Hm = H * (o.foot === 'moss' ? 0.056 : 0.044) * P.s
    const S = groundFoot(ctx.fork('foot' + pi), m, P.c, Rx, Rz, Hm, P.yaw, o, o.seed + pi * 13.7, h.woody, P.s), Lp = H * sp.lp * P.s, n = counts[pi]
    for (let si = 0; si < n; si++) {
      // Square stems rise straight out of the soil or moss, lean out and arch a little; leaves come in pairs turned a quarter each node, or in whorls.
      const a = si * GOLDEN + rng.range(-0.3, 0.3), q = Math.sqrt((si + 0.5) / n) * 0.75, em = 0.5 + 0.5 * S.edge(a)
      const lx = Math.cos(a) * q * Rs * sp.sx * em, lz = Math.sin(a) * q * Rs * em, my = S.heightAt(lx, lz)
      const emerge = S.toW(lx, my, lz), wa = a + P.yaw, out = [Math.cos(wa), 0, Math.sin(wa)]
      const d0 = norm(add(up, mul(out, (0.14 + q * 0.68 * g.spread) * sp.lean)))
      const La = Lp * rng.range(0.62, 1) * (1.1 - q * 0.35), ph = si * 0.13 + pi * 0.3, A = La * 0.15
      const leafy = 1 - h.bare, nodes = Math.max(3, Math.round(h.nodes * (ctx.detail < 0.4 ? 0.6 : 1)))
      const leafU = Array.from({ length: nodes }, (_, j) => (j + 0.6) / nodes * leafy * 0.95)
      // Place a stem ring at every leaf whorl plus smooth steps between, so whorls never bunch and every leaf sits on its own ring.
      const rawU = [0, ...leafU, 1], maxStep = 1 / ctx.k(12, 5), us = [0], nodeIdx = []
      for (let i = 1; i < rawU.length; i++) {
        const a0u = rawU[i - 1], b0u = rawU[i], mSub = Math.max(1, Math.ceil((b0u - a0u) / maxStep))
        for (let s = 1; s <= mSub; s++) us.push(mix(a0u, b0u, s / mSub))
        if (i <= nodes) nodeIdx.push(us.length - 1)
      }
      const pull = add(mul(out, 0.5), [0, h.woody ? -0.3 : -0.6, 0])
      // Vertical foot buried inside the cushion from y = 0 up to the emergence point, so tilted stems never poke below ground.
      const pts = [[emerge[0], 0, emerge[2]], [emerge[0], my * 0.55, emerge[2]], emerge]
      let p = emerge, d = d0
      for (let i = 1; i < us.length; i++) { const du = us[i] - us[i - 1]; p = mad(p, d, La * du); d = norm(add(d, mul(pull, 0.25 * du))); pts.push(p) }
      const fs = frames(pts), tSoil = fs[2].t, alongOf = t => clamp((t - tSoil) / (1 - tSoil)), pin = spine(m, fs)
      const sw = H * 0.0068 * (h.woody ? 1.4 : 1) * mix(0.75, 1, P.s), rAt = al => sw * (1 - al * 0.55) * (1 + 0.45 * Math.exp(-al * 18))
      m.at(); tube(m, fs, { keepRoot: true, sides: ctx.sides(8), cap: 'round', section: a2 => 1 / (Math.abs(Math.cos(a2 + 0.785)) ** 4 + Math.abs(Math.sin(a2 + 0.785)) ** 4) ** 0.25, radius: t => t < 1e-6 ? 0 : rAt(alongOf(t)),
        paint: t => { const al = alongOf(t); pin(t).bind(0, ph).flex(A, al, ph).skin(0.4, 0.5).ink(h.woody ? pal.stemAt(clamp(0.1 + al * 0.6)) : lerp(pal.stemAt(0.5 + al * 0.3), pal.leafAt(0.4), 0.5), 0.55 + 0.45 * al).glow() } })
      for (let j = 0; j < nodes; j++) {
        const u = leafU[j], f = fs[2 + nodeIdx[j]], al = alongOf(f.t), x = perp(f.y), z = cross(f.y, x), rStem = rAt(al)
        for (let k = 0; k < h.per; k++) {
          const b = j * (h.per === 2 ? Math.PI / 2 : 0.6) + k * TAU / h.per + si, rad = add(mul(x, Math.cos(b)), mul(z, Math.sin(b)))
          const size = H * h.leafLen * 1.12 * P.s * (1.05 - u * 0.5) * rng.range(0.8, 1.15), lBase = mad(f.o, rad, rStem * 0.55)
          let ld = norm(add(add(rad, mul(f.y, h.leaf === 'linear' ? 0.9 : 0.35)), [0, -0.1, 0]))
          // Keep low leaves clear of the ground and cushion under them.
          const midY = S.heightAtWorld(lBase[0] + ld[0] * size * 0.5, lBase[2] + ld[2] * size * 0.5)
          const tipY = S.heightAtWorld(lBase[0] + ld[0] * size, lBase[2] + ld[2] * size)
          const minY = Math.max((midY + H * 0.015 - lBase[1]) / (size * 0.5) + 0.06, (tipY + H * 0.02 - lBase[1]) / size + 0.16)
          if (ld[1] < minY) { const y = clamp(minY, 0.08, 0.88), hr = Math.hypot(ld[0], ld[2]); ld = hr > 1e-5 ? [ld[0] / hr * Math.sqrt(1 - y * y), y, ld[2] / hr * Math.sqrt(1 - y * y)] : [0, 1, 0] }
          const tone = rng.range(-0.08, 0.1)
          m.bind(0, ph); hang(m, lBase, ld, onSide(lBase, size, A, al, ph), () => herbLeaf(ctx, m, frame(lBase, ld, cross(ld, up)), size, h, tone))
        }
      }
      if (rng.chance(h.bloom)) { const e = fs[fs.length - 1], Ls = H * 0.22 * P.s * (h.spike === 'dense' ? 1.2 : 1) * rng.range(0.8, 1.15); m.bind(0, ph); hang(m, e.o, e.y, onTip(e.o, Ls, A, ph, 0.5), () => spike(ctx, m, e.o, e.y, Ls, h, o, cap, rAt(1))) }
    }
  })
}
