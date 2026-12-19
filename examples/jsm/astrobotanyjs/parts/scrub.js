// Parts for team scrub: meadow grasses and thicket shrubs, built light enough to plant by the thousand.
import { add, clamp, cross, curve, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { onStems } from './covers.js'
import { blob } from './swell.js'
import { ride } from './ride.js'

/** Scale primary part counts softly with detail so outlines still read at 0.2. */
export const lod = (ctx, n, min = 3, floor = 0.46) => Math.max(min, Math.round(n * mix(floor, 1, ctx.detail)))

/** Minimal rootstock stub for stock.roots(). */
export const foot = r => ({ limbs: [{ nodes: [{ p: [0, 0, 0], r, t: 0, flex: 0, phase: 0 }, { p: [0, r, 0], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }], tips: [] })

const safeNorm = (v, fallback = [0, 1, 0]) => { const l = len(v); return l > 1e-6 ? mul(v, 1 / l) : fallback }
const tint = (c, to, k) => [mix(c[0], to[0], k), mix(c[1], to[1], k), mix(c[2], to[2], k)]

/**
 * Ultra-light single-strip blade or hair written straight to the thin list: 3 tris (2 segs) or 5 tris (3 segs).
 * pts: k >= 3 world points, sides: k - 1 unit width vectors, widths: k - 1 half-widths, paint(v, p).
 */
export function thinStrip(m, pts, sides, widths, paint) {
  const k = pts.length, last = k - 1
  if (k < 3) return
  m.thin(true)
  const base = m.n
  for (let j = 0; j < last; j++) {
    const t = sub(pts[j + 1], pts[Math.max(0, j - 1)]), s = sides[j], nn = safeNorm(cross(s, t)), hw = widths[j], p = pts[j]
    paint(j / last, p)
    m.v(p[0] - s[0] * hw, p[1] - s[1] * hw, p[2] - s[2] * hw, nn[0], nn[1], nn[2])
    m.v(p[0] + s[0] * hw, p[1] + s[1] * hw, p[2] + s[2] * hw, nn[0], nn[1], nn[2])
  }
  const tp = pts[last], tn = safeNorm(cross(sides[last - 1], sub(tp, pts[last - 1])))
  paint(1, tp)
  const tip = m.v(tp[0], tp[1], tp[2], tn[0], tn[1], tn[2])
  for (let j = 0; j < last - 1; j++) { const r0 = base + j * 2, r1 = r0 + 2; m.quad(r0, r1, r1 + 1, r0 + 1) }
  const rL = base + (last - 1) * 2
  m.tri(rL, tip, rL + 1)
  m.thin(false)
}

/** A tube that is a stem: every ring swells about its own middle, so a culm breathes in girth and never stretches from its foot,
 *  and what rides it stays put. Same options as tube(). */
export function stemTube(m, pts, opts) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]))
  const at = t => { const d = clamp(t) * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < d) i++; const k = clamp((d - L[i - 1]) / ((L[i] - L[i - 1]) || 1)); return [0, 1, 2].map(j => mix(pts[i - 1][j], pts[i][j], k)) }
  m.at(); return tube(m, pts, { ...opts, keepRoot: true, paint: (t, a, p, n) => { m.root(at(t), [0, 1, 0], false); opts.paint?.(t, a, p, n) } })
}

/** Dark papery basal collar sheathing the foot of a culm, spring or fan. */
export function sheath(ctx, m, base, dir, r, h, ph, flat = 1) {
  const { pal } = ctx, d = safeNorm(dir), side = perp(d)
  m.at().root(base, d, false); m.held = true
  turned(m, base, d, r, [[1.35, 0], [1.15, h / r * 0.45], [0.92, h / r * 0.85], [1.08, h / r]], {
    sides: ctx.sides(7),
    section: flat < 1 ? a => mix(flat, 1, Math.abs(Math.cos(a))) : undefined,
    paint: v => m.bind(0, ph).flex(0).skin(0.25, 0.35).ink(tint(pal.base, pal.stem, v * 0.6), 0.5 + 0.4 * v).glow(),
  })
  m.held = false
  return side
}

/** Low sculpted cushion or rootstock mound sitting cleanly on y = 0. */
export function mound(ctx, m, rx, rz, h, seed, { topTone = 0.25, glowSeam = 0 } = {}) {
  const { pal } = ctx, nu = ctx.k(24, 10), nv = ctx.k(10, 5)
  const heightAt = (x, z) => {
    const q = Math.hypot(x / rx, z / rz)
    if (q >= 1) return 0
    const bump = 1 + 0.16 * fbm(x / rx * 2.4 + seed, 0.5, z / rz * 2.4 + seed, 3)
    return Math.max(0, h * (1 - q * q) ** 0.85 * bump)
  }
  m.at().root([0, 0, 0], [0, 1, 0], false)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, w = 0.9 + 0.06 * Math.sin(a * 5 + seed) + 0.04 * Math.cos(a * 3 - seed * 2)
    const x = Math.cos(a) * rx * q * w, z = Math.sin(a) * rz * q * w
    return [x, v === 0 ? 0 : Math.max(0.002 * h, heightAt(x, z)), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const k = fbm(p[0] / rx * 3 + seed, p[1] / Math.max(h, 1e-3), p[2] / rz * 3, 2)
      const c = tint(pal.base, pal.stemAt(clamp(topTone + v * 0.4 + k * 0.3)), smooth(0, 0.45, v))
      m.bind(0, 0).flex(0).skin(0.25, 0.3).ink(ctx.mark(c, p, v * 0.3), 0.45 + 0.5 * v).glow(pal.glow, glowSeam * smooth(0.1, 0.5, -k) * ctx.lit)
    },
  })
  // A sole closes it underneath, so it does not vanish when seen from below.
  surface(m, nu, 2, (u, v) => { const a = u * TAU, q = 1 - v, w = 0.9 + 0.06 * Math.sin(a * 5 + seed) + 0.04 * Math.cos(a * 3 - seed * 2); return [Math.cos(a) * rx * q * w, 0, Math.sin(a) * rz * q * w] }, { loop: true, flip: true, paint: () => m.bind(0, 0).flex(0).skin(0.25, 0.3).ink(pal.base, 0.35).glow() })
  return heightAt
}

/** Arching keeled grass blade: thin 3-column V-folded strip tapering smoothly to a point. */
export function archBlade(ctx, m, base, yaw, L, W, { pitch = 0.22, arch = 1.5, twist = 0, keel = 0.28, edgeGlow = 0, tipGlow = 0, ph = 0, wind = null, nv: nvIn = 10 } = {}) {
  const { pal, height: H } = ctx, nv = ctx.k(nvIn, 5)
  const out = [Math.cos(yaw), 0, Math.sin(yaw)], side0 = [-Math.sin(yaw), 0, Math.cos(yaw)]
  let p = [base[0], Math.max(0, base[1]), base[2]], d = norm([out[0] * Math.sin(pitch), Math.cos(pitch), out[2] * Math.sin(pitch)])
  const path = []
  for (let j = 0; j <= nv; j++) {
    const t = j / nv
    path.push({ p, d })
    p = mad(p, d, L / nv)
    if (p[1] < 0.004 * H) { p = [p[0], 0.004 * H, p[2]]; if (d[1] < 0) d = safeNorm([d[0], 0.05, d[2]], out) }
    d = rotate(d, side0, -(arch * (0.45 + 0.9 * t)) / nv)
    if (wind) d = steer(d, wind, 0.45 * t / nv)
    d = safeNorm(d, out)
  }
  m.at().root(base, [0, 1, 0], true); m.held = true
  surface(m, 2, nv, (u, v) => {
    const j = Math.round(v * nv), f = path[j], x = (u - 0.5) * 2
    const s = safeNorm(add(side0, mul(cross(f.d, side0), twist * v)), side0), nn = safeNorm(cross(s, f.d))
    const w = W * (0.65 + 0.42 * Math.sin(Math.PI * Math.min(1, v * 0.72 + 0.14))) * (1 - v ** 1.4) + W * 0.04 * (1 - v)
    return add(f.p, add(mul(s, x * w), mul(nn, Math.abs(x) * w * keel * (1 - v * 0.5))))
  }, {
    thin: true,
    paint: (u, v, p) => {
      const x = Math.abs(u - 0.5) * 2, mid = 1 - x
      const c = tint(pal.base, pal.leafAt(clamp(0.12 + v * 0.85)), smooth(0, 0.22, v))
      const g = (edgeGlow * x * (0.3 + 0.7 * v) + tipGlow * smooth(0.68, 1, v) + edgeGlow * 0.4 * mid * v) * ctx.lit
      m.bind(v * 0.22, ph).flex(L * 0.24, v, ph).skin(0.65, 0.45).ink(ctx.mark(c, p, v), 0.42 + 0.58 * smooth(0, 0.28, v)).glow(g > 0.02 ? (tipGlow > edgeGlow ? pal.glow2 : pal.glow) : null, clamp(g))
    },
  })
  m.held = false
}

/** Tall sheathed reed culm crowned by a billowing silky plume whose hair tips glow. */
export function silkyPlume(ctx, m, base, yaw, L, { arch = 0.7, windDir = [1, 0, 0], windPull = 0.35, plumeFrac = 0.46, hairs = 160, plumeW = 0.16, ph = 0 } = {}) {
  const { rng, pal, height: H } = ctx, N = ctx.k(20, 8), r0 = Math.max(H * 0.005, L * 0.011)
  const out = [Math.cos(yaw), 0, Math.sin(yaw)], side = [-Math.sin(yaw), 0, Math.cos(yaw)]
  let p = [base[0], 0, base[2]], d = norm([out[0] * 0.18, 1, out[2] * 0.18])
  const pts = [], dirs = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p); dirs.push(d)
    p = mad(p, d, L / N)
    if (p[1] < 0.04 * H && i > 1) p = [p[0], 0.04 * H, p[2]]
    d = rotate(d, side, -(arch * (0.3 + 1.3 * t)) / N)
    d = steer(d, norm([windDir[0], -0.15, windDir[2]]), windPull * (0.2 + 1.1 * t) / N)
    d = safeNorm(d, [0, 1, 0])
  }
  sheath(ctx, m, base, dirs[0], r0 * 1.4, L * 0.14, ph)
  stemTube(m, pts, {
    sides: ctx.sides(6), cap: 'point',
    radius: t => r0 * (1.15 - 0.85 * t ** 0.8) * (1 + 0.18 * Math.exp(-(((t * 3.5) % 1 - 0.5) ** 2) * 80)),
    paint: (t, a, q) => {
      const node = Math.exp(-(((t * 3.5) % 1 - 0.5) ** 2) * 90)
      const c = tint(pal.stemAt(clamp(t * 0.95)), pal.rim, node * 0.55)
      m.bind(t * 0.9, ph).flex(0).skin(0.35, 0.5).ink(ctx.mark(c, q, t), ctx.ground(q)).glow(pal.glow, t > 1 - plumeFrac ? (t - (1 - plumeFrac)) * 0.4 * ctx.lit : 0)
    },
  })
  m.held = false

  // Build sub-rachises along the upper plume so it billows like real pampas grass.
  const tStart = 1 - plumeFrac, segs = ctx.detail > 0.38 ? 4 : 2
  const hairTotal = Math.max(24, Math.round(hairs * mix(0.24, 1, ctx.detail)))
  const comb = norm([windDir[0] * 0.9 + out[0] * 0.35, -0.32, windDir[2] * 0.9 + out[2] * 0.35])
  const subBranches = lod(ctx, 6, 3, 0.5)
  const anchors = []
  for (let i = 0; i < subBranches; i++) {
    const q = (i + 0.3) / subBranches, t = mix(tStart, 0.86, q), idx = Math.min(N, Math.round(t * N))
    const a = i * GOLDEN + ph * 9, ax = perp(dirs[idx]), ay = cross(dirs[idx], ax)
    const radial = add(mul(ax, Math.cos(a)), mul(ay, Math.sin(a)))
    const sDir = norm(add(add(dirs[idx], mul(radial, 0.65)), mul(comb, 0.55)))
    const sLen = L * plumeW * 0.95 * Math.sin(Math.PI * (0.15 + q * 0.8)) ** 0.7
    const sp = [pts[idx], mad(pts[idx], sDir, sLen * 0.5), mad(mad(pts[idx], sDir, sLen), comb, sLen * 0.25)]
    m.at().root(pts[idx], sDir, true); m.held = true
    tube(m, sp, {
      keepRoot: true, sides: 4, cap: 'point', radius: u => r0 * 0.28 * (1 - u * 0.7),
      paint: u => m.bind(t * 0.9, ph).flex(sLen * 0.45, u * 0.5, ph + q * 0.2).skin(0.65, 0.4).ink(pal.threadAt(0.2 + u * 0.6)).glow(pal.glow, u * 0.25 * ctx.lit),
    })
    m.held = false
    anchors.push({ p0: sp[0], p1: sp[1], p2: sp[2], dir: sDir, t, len: sLen, ph: ph + q * 0.2 })
  }

  for (let i = 0; i < hairTotal; i++) {
    const onSub = i % 3 !== 0 && anchors.length > 0
    let p0, bDir, tAlong, hLen, hPh
    if (onSub) {
      const b = anchors[i % anchors.length], u = rng.range(0.15, 0.98)
      p0 = u < 0.5 ? lerp(b.p0, b.p1, u * 2) : lerp(b.p1, b.p2, (u - 0.5) * 2)
      bDir = b.dir; tAlong = b.t; hLen = L * plumeW * mix(0.85, 0.35, u) * rng.range(0.7, 1.25); hPh = b.ph + u * 0.15
    } else {
      const q = (i + rng.next()) / hairTotal
      tAlong = mix(tStart, 0.99, q)
      const f = tAlong * N, k = Math.min(N - 1, Math.floor(f))
      p0 = lerp(pts[k], pts[k + 1], f - k); bDir = dirs[k]
      // Plume envelope: full at the base, tapering gracefully to a silky spire tip.
      const env = Math.sin(Math.PI * clamp(q * 0.88 + 0.1)) ** 0.65 * (1.15 - q * 0.55)
      hLen = L * plumeW * env * rng.range(0.75, 1.3); hPh = ph + q * 0.35
    }
    const a = i * GOLDEN + ph * 13, x = perp(bDir), z = cross(bDir, x)
    const rad = add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))
    let hd = safeNorm(add(add(mul(bDir, 0.45), mul(rad, 0.85)), mul(comb, 0.65)))
    const hPts = [p0], hSides = [], hW = [], hw0 = Math.max(H * 0.0022, hLen * 0.036 * mix(1.45, 1, ctx.detail))
    let hp = p0
    const s0 = safeNorm(cross(hd, comb), perp(hd))
    for (let s = 1; s <= segs; s++) {
      const v = s / segs
      hp = mad(hp, hd, hLen / segs)
      if (hp[1] < 0.02 * H) hp = [hp[0], 0.02 * H, hp[2]]
      hPts.push(hp)
      // Twist strip slightly along length so hairs catch light from every side.
      const sw = rotate(s0, hd, (s - 1) * 0.45 + (i % 2 ? 0.5 : -0.5))
      hSides.push(safeNorm(sub(sw, mul(hd, dot(sw, hd))), perp(hd)))
      const uPrev = (s - 1) / segs
      hW.push(hw0 * (1 - uPrev * 0.45 + (uPrev > 0.65 ? 0.35 : 0)))
      hd = safeNorm(steer(hd, comb, 0.55 / segs))
    }
    m.at().root(p0, comb, true); m.held = true
    thinStrip(m, hPts, hSides, hW, v => {
      const endLit = smooth(0.58, 1, v)
      const c = pal.threadAt(clamp(0.15 + v * 0.85))
      m.bind(tAlong * 0.9, ph).flex(hLen * 0.55, v, hPh).skin(0.88, 0.45).ink(c, 0.65 + 0.35 * v).glow(v > 0.72 ? pal.glow2 : pal.glow, (0.06 + endLit * 0.88) * ctx.lit)
    })
    m.held = false
  }
}

/** A flat folded fan of sword blades (irises/flax) with lit midribs, edges, splits and tip curls. */
export function swordFan(ctx, m, base, yaw, fanTilt, H, { blades = 7, width = 0.085, fanSpread = 0.72, splitChance = 0.35, curlAmt = 0.6, bud = false, ph = 0 } = {}) {
  const { rng, pal } = ctx, n = lod(ctx, blades, 4, 0.55)
  const fx = [Math.cos(yaw), 0, Math.sin(yaw)]
  const fy = norm(rotate([0, 1, 0], fx, fanTilt)), fz = cross(fx, fy)
  // Clasp sheath embracing the flattened equitant base.
  sheath(ctx, m, base, fy, H * width * 0.65, H * 0.14, ph, 0.32)

  for (let i = 0; i < n; i++) {
    const uFan = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, absU = Math.abs(uFan)
    const L = H * mix(1.04, 0.58, absU ** 1.3) * rng.range(0.88, 1.1)
    const W = H * width * mix(1.1, 0.72, absU) * rng.range(0.88, 1.12)
    // Nest leaves tightly back-to-front like a hand of cards so bases never fight.
    const layer = (i - (n - 1) / 2) * W * 0.11
    const p0 = add(base, add(mul(fx, uFan * W * 0.32), mul(fz, layer)))
    const fanAng = uFan * fanSpread * rng.range(0.88, 1.14)
    const initDir = norm(add(mul(fy, Math.cos(fanAng)), mul(fx, Math.sin(fanAng))))
    const doSplit = absU > 0.15 && rng.chance(splitChance)
    const doCurl = !doSplit && rng.chance(0.45 * curlAmt)
    const splitAt = doSplit ? rng.range(0.56, 0.76) : 1
    const archOut = (0.28 + absU * 0.95) * rng.range(0.75, 1.25), droopSide = rng.range(-0.18, 0.18) * uFan
    const N = ctx.k(doSplit ? 10 : 14, 6), step = (L * splitAt) / N
    const path = []; let p = p0, d = initDir
    const bendAxis = safeNorm(cross(initDir, fz), fx)
    for (let j = 0; j <= N; j++) {
      const v = (j / N) * splitAt
      path.push({ p, d, v })
      p = mad(p, d, step)
      if (p[1] < 0.005 * H) { p = [p[0], 0.005 * H, p[2]]; if (d[1] < 0) d = safeNorm([d[0], 0.06, d[2]], fx) }
      // Bend slightly out of the fan plane as the sword arches, curling sharply at tip if curled.
      const curlStep = doCurl && v > 0.68 ? (v - 0.68) * curlAmt * 14 : 0
      d = rotate(d, fz, -uFan * archOut * 0.6 / N)
      d = rotate(d, bendAxis, (droopSide * 0.8 + curlStep * (i % 2 ? 1 : -1)) / N)
      d = safeNorm(d, fy)
    }

    const bladeWidth = v => W * (0.46 + 0.54 * Math.max(0, Math.sin(Math.PI * Math.min(1, v * 0.78 + 0.15))) ** 0.72) * Math.sqrt(Math.max(0.004, 1 - Math.max(0, (v - 0.65) / 0.35) ** 2.1))
    const bPh = ph + i / n * 0.25
    m.at().root(p0, fy, true); m.held = true
    surface(m, 4, N, (u, v) => {
      const j = Math.round(v * N), q = path[j], x = (u - 0.5) * 2
      const w = bladeWidth(q.v) * 0.5
      const s = safeNorm(cross(q.d, fz), fx), nn = safeNorm(cross(s, q.d), fz)
      // Base folds into a crisp equitant V-crease, opening higher up into a keeled sword.
      const fold = (1 - smooth(0, 0.34, q.v)) * 0.72 + 0.16
      const keel = (1 - Math.abs(x)) * w * fold
      return add(q.p, add(mul(s, x * w * (1 - fold * 0.3)), mul(nn, keel)))
    }, {
      thin: true,
      paint: (u, v, q) => {
        const vv = v * splitAt, x = Math.abs(u - 0.5) * 2
        const mid = 1 - smooth(0, 0.22, x), edge = smooth(0.76, 1, x)
        const c = tint(pal.base, pal.leafAt(clamp(0.14 + vv * 0.82)), smooth(0, 0.2, vv))
        const glowAmt = (mid * 0.62 + edge * 0.78 + smooth(0.86, 1, vv) * 0.4) * (0.3 + 0.7 * vv) * ctx.lit
        m.bind(vv * 0.35, ph).flex(L * 0.15, vv, bPh).skin(0.68, 0.58, 0.08).ink(ctx.mark(c, q, vv), 0.4 + 0.6 * smooth(0, 0.25, vv)).glow(edge > mid ? pal.glow2 : pal.glow, clamp(glowAmt))
      },
    })

    // Real geometric split tips: two diverging curled tines sharing the exact split cross-section.
    if (doSplit) {
      const end = path[N], wSplit = bladeWidth(splitAt) * 0.5
      const sEnd = safeNorm(cross(end.d, fz), fx), nEnd = safeNorm(cross(sEnd, end.d), fz)
      const foldEnd = 0.16, M = ctx.k(7, 4), remL = L * (1 - splitAt)
      for (const sideSign of [-1, 1]) {
        const rootOff = add(mul(sEnd, sideSign * wSplit * 0.48), mul(nEnd, 0.5 * wSplit * foldEnd))
        let tp = add(end.p, rootOff), td = safeNorm(add(end.d, add(mul(sEnd, sideSign * 0.22), mul(nEnd, sideSign * 0.14))))
        const tPath = []
        for (let j = 0; j <= M; j++) {
          const uT = j / M, vv = mix(splitAt, 1, uT)
          tPath.push({ p: tp, d: td, v: vv, u: uT })
          tp = mad(tp, td, remL / M)
          if (tp[1] < 0.006 * H) tp = [tp[0], 0.006 * H, tp[2]]
          td = rotate(td, fz, -sideSign * (0.4 + curlAmt * 0.9) * uT / M)
          td = rotate(td, sEnd, sideSign * (0.6 + curlAmt * 1.6) * uT / M)
          td = safeNorm(td, end.d)
        }
        surface(m, 2, M, (u, v) => {
          const j = Math.round(v * M), q = tPath[j], x = (u - 0.5) * 2
          const w = wSplit * 0.48 * (1 - q.u ** 1.3) + W * 0.012 * (1 - q.u)
          const ts = safeNorm(cross(q.d, fz), sEnd), tn = safeNorm(cross(ts, q.d), nEnd)
          return add(q.p, add(mul(ts, x * w), mul(tn, (1 - Math.abs(x)) * w * 0.16)))
        }, {
          thin: true,
          paint: (u, v, q) => {
            const vv = mix(splitAt, 1, v), x = Math.abs(u - 0.5) * 2
            const c = pal.leafAt(clamp(0.14 + vv * 0.86))
            m.bind(vv * 0.35, ph).flex(L * 0.15, vv, bPh + sideSign * 0.05).skin(0.75, 0.62, 0.1).ink(ctx.mark(c, q, vv), 0.85 + 0.15 * v).glow(pal.glow2, (0.35 + x * 0.55) * (0.6 + 0.4 * v) * ctx.lit)
          },
        })
      }
    }
    m.held = false
  }

  // Optional jewel-like central flower-spear for medium-scale contrast.
  if (bud) {
    const sH = H * rng.range(0.68, 0.96), r = H * 0.012
    const pts = curve([base, mad(base, fy, sH * 0.5), add(mad(base, fy, sH), mul(fx, H * rng.range(-0.08, 0.08)))], ctx.k(10, 5))
    const e = pts[pts.length - 1], d = safeNorm(sub(e, pts[pts.length - 2]), fy)
    stemTube(m, pts, { sides: ctx.sides(6), cap: 'none', radius: t => r * (1.2 - 0.4 * t), paint: t => m.bind(t * 0.4, ph).flex(0).skin(0.45, 0.6).ink(pal.stemAt(0.3 + t * 0.7)).glow(pal.glow, t * 0.25 * ctx.lit) })
    m.held = false
    m.at(frame(e, d), H * 0.045).bind(0.4, ph)
    turned(m, [0, 0, 0], [0, 1, 0], 1, [[0.35, 0], [0.85, 0.7], [0.95, 1.5], [0.55, 2.5], [0, 3.4]], {
      sides: ctx.sides(7), section: a => 1 + 0.14 * Math.cos(a * 3),
      paint: v => m.flex(0.18, v, ph).skin(0.78, 0.75, 0.2).ink(pal.discAt(0.2 + v * 0.8)).glow(pal.glow2, (0.3 + v * 0.65) * ctx.lit),
    })
    m.at()
  }
}

/** Hanging clear fluted bubble with a dressed calyx and a lit seed moving as one lantern. */
export function glassBubble(ctx, m, stemPt, stemFlex, stemPh, hangLen, R, ph, { ribs = 8, twin = false } = {}) {
  const { pal, height: H } = ctx
  if (stemPt[1] < R * 2.5 + 0.045 * H) return
  const maxHang = Math.max(0.015 * H, stemPt[1] - R * 2.45 - 0.03 * H)
  const L = Math.min(hangLen, maxHang)
  const mid = [stemPt[0] + (ctx.drift[0] * 0.2) * L, stemPt[1] - L * 0.52, stemPt[2] + (ctx.drift[2] * 0.2) * L]
  const calyxPt = [stemPt[0] + (ctx.drift[0] * 0.35) * L, stemPt[1] - L, stemPt[2] + (ctx.drift[2] * 0.35) * L]
  const amp = Math.min(H * 0.28, L * 0.75 + R * 0.9)

  // Hair-thin pedicel swinging smoothly from 0 at the stem to 0.78 at the calyx.
  m.at().root(stemPt, [0, 1, 0], true); m.held = true
  tube(m, [stemPt, mid, calyxPt], {
    keepRoot: true, sides: 4, cap: 'none', radius: t => Math.max(H * 0.0014, R * 0.055 * (1.2 - 0.3 * t)),
    paint: t => m.bind(stemFlex, stemPh).flex(amp, t * 0.78, ph).skin(0.55, 0.5).ink(pal.threadAt(0.2 + t * 0.6)).glow(pal.glow, 0.15 * ctx.lit),
  })
  m.held = false

  // Calyx, internal glowing seed and clear fluted bladder ride as one unit so the seed never clips, on the pedicel's own pivot so the
  // whole hanging bubble beats and grows from the stem.
  ride(m, p => [amp, clamp(0.78 + clamp((calyxPt[1] - p[1]) / (R * 2.3)) * 0.22), ph, stemPt], () => {
    const f = frame(calyxPt, [0, -1, 0])
    m.at(f, R).bind(stemFlex, stemPh)
    // Dressed calyx hood (strictly increasing height so normals face outward).
    turned(m, [0, -0.04, 0], [0, 1, 0], 0.36, [[0.22, 0], [0.58, 0.32], [1.12, 0.85], [1.02, 1.25], [0.82, 1.48]], {
      sides: ctx.sides(6),
      paint: v => m.skin(0.35, 0.55).ink(pal.stemAt(0.45 + v * 0.45), 0.65 + 0.35 * v).glow(pal.glow, 0.12 * ctx.lit),
    })
    // Internal suspended lit seed (or twin seeds) inside the clear shell.
    const seeds = twin ? [[-0.24, 1.05, 0.06], [0.24, 1.25, -0.06]] : [[0, 1.12, 0]]
    for (const sp of seeds) {
      tube(m, [[0, 0.22, 0], [sp[0] * 0.5, sp[1] * 0.65, sp[2] * 0.5], sp], {
        sides: 4, cap: 'none', radius: () => 0.04,
        paint: t => m.skin(0.6, 0.7).ink(pal.threadAt(t)).glow(pal.glow, (0.35 + 0.5 * t) * ctx.lit),
      })
      turned(m, [sp[0], sp[1] - 0.18, sp[2]], [0, 1, 0], twin ? 0.24 : 0.32, PROFILES.drop, {
        sides: ctx.sides(7),
        paint: v => m.skin(0.75, 0.9, 0.15).ink(pal.tip).glow(pal.glow2, (0.75 + 0.25 * v) * ctx.lit),
      })
    }
    // Translucent ribbed teardrop shell.
    const nu = ctx.k(16, 8), nv = ctx.k(10, 5)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI
      const tear = Math.max(0, Math.sin(b)) ** 0.85 * (0.48 + 0.62 * Math.max(0, Math.sin(v * Math.PI * 0.78)))
      const fl = 1 + 0.065 * Math.abs(Math.cos(a * ribs / 2)) ** 2 * Math.sin(b)
      const r = tear * fl
      return [Math.cos(a) * r, 0.18 + (1 - Math.cos(b)) * 1.04, Math.sin(a) * r]
    }, {
      loop: true, glass: true,
      paint: (u, v) => {
        const rib = Math.abs(Math.cos(u * TAU * ribs / 2)) ** 10 * Math.sin(v * Math.PI)
        m.skin(0.92 - rib * 0.35, 0.96, 0.32).ink(pal.discAt(clamp(0.3 + v * 0.65))).glow(pal.glow, (rib * 0.35 + smooth(0.84, 1, v) * 0.22) * ctx.lit)
      },
    })
    m.at()
  })
}

/** Helical spring stem (corkscrew rush) with dressed basal sheath and glowing dorsal ridge. */
export function springStem(ctx, m, base, dir, L, { r0 = 0.015, coilR = 0.07, turns = 3.2, tighten = 0, arch = 0.35, ph = 0, hand = 1 } = {}) {
  const { rng, pal, height: H } = ctx
  const N = ctx.k(Math.round(22 + turns * 14), Math.max(14, Math.round(turns * 7)))
  const spine = []; let p = [base[0], 0, base[2]], d = safeNorm(dir, [0, 1, 0])
  const tiltAxis = perp(d), q0 = rng.range(0, TAU)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    spine.push(p)
    p = mad(p, d, L / N)
    if (p[1] < 0.015 * H && i > 0) p = [p[0], 0.015 * H, p[2]]
    d = rotate(d, tiltAxis, (arch * (0.5 + t)) / N)
    d = safeNorm(add(d, [Math.cos(q0 + t * 4) * 0.04, 0.02, Math.sin(q0 + t * 4) * 0.04]), [0, 1, 0])
  }
  const fs = frames(spine), pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, f = fs[i]
    const ramp = smooth(0, 0.14, t)
    const ang = q0 + hand * turns * TAU * (t + tighten * 0.35 * t * t)
    const rr = coilR * ramp * mix(1, clamp(1 - tighten * 0.55, 0.28, 1.45), t)
    const pt = add(f.o, add(mul(f.x, Math.cos(ang) * rr), mul(f.z, Math.sin(ang) * rr)))
    pts.push([pt[0], Math.max(0.008 * H, pt[1]), pt[2]])
  }
  sheath(ctx, m, base, dir, r0 * 1.55, Math.min(L * 0.16, H * 0.14), ph)
  stemTube(m, pts, {
    sides: ctx.sides(7), cap: 'point',
    radius: t => r0 * (1.1 - 0.72 * t ** 0.85),
    section: a => 1 + 0.09 * Math.cos(a * 4),
    paint: (t, a, q) => {
      const ridge = Math.max(0, Math.cos(a - t * 4)) ** 8
      const tip = smooth(0.84, 1, t)
      const c = tint(pal.base, pal.leafAt(clamp(0.15 + t * 0.85)), smooth(0, 0.16, t))
      m.bind(t, ph).flex(L * 0.13, t, ph).skin(0.45, 0.65, 0.08).ink(ctx.mark(c, q, t), ctx.ground(q)).glow(tip > 0.4 ? pal.glow2 : pal.glow, clamp(ridge * 0.5 + tip * 0.85) * ctx.lit)
    },
  })
  // Tiny glowing growing bud at the coil's tip.
  const endDir = safeNorm(sub(pts[N], pts[N - 1]), [0, 1, 0])
  turned(m, pts[N], endDir, r0 * 0.85, PROFILES.drop, {
    sides: ctx.sides(6),
    paint: v => m.bind(1, ph).flex(L * 0.13, 1, ph).skin(0.75, 0.85).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * ctx.lit),
  })
  m.held = false
}

/** One-sided comb of glowing curved teeth held out like a flag along windDir. */
export function combFlag(ctx, m, attachPt, stemDir, windDir, L, { teeth = 16, toothLen = 0.25, upTeeth = false, bow = 0.25, stemFlex = 0.8, stemPh = 0, combPh = 0 } = {}) {
  const { pal, height: H } = ctx
  const N = ctx.k(12, 6), wDir = safeNorm([windDir[0], 0, windDir[2]], [1, 0, 0])
  const side = safeNorm(cross([0, 1, 0], wDir), [0, 0, 1])
  // Dressed sheathing bract at the elbow.
  m.at().root(attachPt, stemDir, true); m.held = true
  const bUp = norm(add(mul(stemDir, 0.75), mul(wDir, 0.65))), bSide = safeNorm(cross(bUp, wDir), side)
  const bractL = Math.min(L * 0.26, H * 0.1)
  thinStrip(m, [attachPt, mad(attachPt, bUp, bractL * 0.55), mad(attachPt, bUp, bractL)], [bSide, bSide], [bractL * 0.24, bractL * 0.14], v => {
    m.bind(stemFlex, stemPh).flex(bractL * 0.2, v, combPh).skin(0.55, 0.45).ink(pal.stemAt(0.4 + v * 0.5)).glow(pal.glow, v * 0.2 * ctx.lit)
  })

  // Curved rachis (comb spine) streaming out along wDir.
  const pts = []; let p = attachPt, d = norm([wDir[0], upTeeth ? -0.06 : 0.32, wDir[2]])
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    p = mad(p, d, L / N)
    if (p[1] < 0.04 * H) p = [p[0], 0.04 * H, p[2]]
    d = rotate(d, side, (upTeeth ? -bow : bow) * (0.4 + 0.9 * t) / N)
    d = safeNorm(d, wDir)
  }
  const r0 = Math.max(H * 0.004, L * 0.028)
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(5), flat: 0.58, cap: 'point', // closed where it swells out of the culm, which is thinner than it
    radius: t => r0 * (1.15 - 0.8 * t ** 0.8) * Math.sqrt(smooth(0, 0.07, t)),
    paint: t => m.bind(clamp(stemFlex + t * 0.08), stemPh).flex(0).skin(0.45, 0.55).ink(pal.stemAt(0.4 + t * 0.55)).glow(pal.glow, (0.2 + 0.35 * t) * ctx.lit),
  })

  // One-sided row of parallel lit teeth combed the same way, rooted cleanly to the rachis.
  const nTeeth = lod(ctx, teeth, 7, 0.44), tProf = [[0.55, 0], [0.85, 0.85], [0.35, 3.0], [0, 5.8]]
  for (let i = 0; i < nTeeth; i++) {
    const q = (i + 0.5) / nTeeth, t = mix(0.06, 0.95, q), f = t * N, k = Math.min(N - 1, Math.floor(f))
    const p0 = lerp(pts[k], pts[k + 1], f - k)
    const tang = safeNorm(sub(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)]), wDir)
    const env = Math.sin(Math.PI * clamp(q * 0.86 + 0.12)) ** 0.55
    const tLen = Math.min(p0[1] - 0.02 * H, L * toothLen * env)
    if (tLen < H * 0.01) continue
    const tDir = safeNorm(add(mul([0, upTeeth ? 1 : -1, 0], 0.86), mul(tang, 0.48)))
    const tScale = tLen / 5.8, tPh = combPh + q * 0.85, tFlex = clamp(stemFlex + t * 0.08)
    turned(m, p0, tDir, tScale, tProf, { // on the comb's own pivot, so the comb beats as one piece about where it is held
      sides: 3,
      bend: v => mul(wDir, v * v * tLen * 0.34),
      paint: v => {
        const tip = smooth(0.45, 1, v)
        const c = pal.nubAt(clamp(0.15 + v * 0.85))
        m.bind(tFlex, stemPh).flex(tLen * 0.38, v, tPh).skin(0.72, 0.65, 0.12).ink(c, 0.55 + 0.45 * v).glow(v > 0.65 ? pal.glow2 : pal.glow, (0.15 + tip * 0.8) * ctx.lit)
      },
    })
  }
  m.held = false
}

/** Crisp 3D star-rosette of succulent scales for domescrub. */
export function starRosette(ctx, m, p, up, size, ph, { petals = 5, double = true } = {}) {
  const { pal } = ctx, f = frame(p, up), rings = double && ctx.detail > 0.38 ? 2 : 1
  m.at(f, size).bind(clamp(p[1] / ctx.height) * 0.12, ph).thin(true)
  m.flex(0, 0, ph).skin(0.55, 0.5).ink(pal.throat, 0.7).glow(pal.glow2, 0.55 * ctx.lit)
  const cIdx = m.v(0, 0.12, 0, 0, 1, 0)
  for (let r = 0; r < rings; r++) {
    const s = r === 0 ? 1 : 0.58, cup = r === 0 ? 0.28 : 0.68, rot = r * Math.PI / petals + ph * TAU
    for (let i = 0; i < petals; i++) {
      const a = rot + (i / petals) * TAU, ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca
      const hw = Math.sin(Math.PI / petals) * 0.48 * s
      const nn = norm([-ca * cup * 0.45, 1, -sa * cup * 0.45])
      const midC = pal.leafAt(clamp(0.32 + r * 0.25))
      m.flex(0.12, 0.45, ph + i / petals).skin(0.62, 0.48).ink(midC, 0.72 + r * 0.2).glow(pal.glow, r * 0.18 * ctx.lit)
      const lIdx = m.v(ca * 0.44 * s - tx * hw, 0.15 + cup * 0.18, sa * 0.44 * s - tz * hw, nn[0], nn[1], nn[2])
      const rIdx = m.v(ca * 0.44 * s + tx * hw, 0.15 + cup * 0.18, sa * 0.44 * s + tz * hw, nn[0], nn[1], nn[2])
      m.flex(0.16, 1, ph + i / petals).ink(pal.discAt(0.68 + r * 0.25), 0.95).glow(r ? pal.glow2 : pal.glow, (r ? 0.48 : 0.18) * ctx.lit)
      const tIdx = m.v(ca * s, 0.1 + cup * 0.55 * s, sa * s, nn[0], nn[1], nn[2])
      m.tri(cIdx, lIdx, tIdx); m.tri(cIdx, tIdx, rIdx)
    }
  }
  m.thin(false); m.at()
}

/** Tiny cupped blossom (star, bell, or plume) for fountainbush sleeves and ribbonbush notches. */
export function cupFloret(ctx, m, p, dir, size, kind, bindFlex, bindPh, ownPh, { worldAmp = 0, along = 0 } = {}) {
  const { pal } = ctx, f = frame(p, dir), petals = kind === 'star' ? 5 : kind === 'bell' ? 4 : 3
  m.at(f, size).bind(bindFlex, bindPh).thin(true)
  const amp = worldAmp / Math.max(size, 1e-4)
  m.flex(amp, along, ownPh).skin(0.85, 0.6).ink(pal.throat, 0.9).glow(pal.glow2, 0.85 * ctx.lit)
  const cIdx = m.v(0, 0.08, 0, 0, 1, 0)
  for (let i = 0; i < petals; i++) {
    const a = ownPh * TAU + (i / petals) * TAU, ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca
    const reach = kind === 'bell' ? 0.68 : kind === 'plume' ? (i === 0 ? 1.25 : 1.05) : 1.0
    const rise = kind === 'bell' ? 1.15 : kind === 'plume' ? 0.72 : 0.45
    const hw = kind === 'bell' ? 0.44 : kind === 'plume' ? (i === 0 ? 0.45 : 0.28) : 0.34
    const nn = norm([-ca * (kind === 'bell' ? 0.8 : 0.35), 1, -sa * (kind === 'bell' ? 0.8 : 0.35)])
    m.flex(amp + 0.15, clamp(along + 0.12), ownPh + i / petals).skin(0.9, 0.55).ink(pal.discAt(0.45 + i * 0.08), 0.88).glow(pal.glow, 0.42 * ctx.lit)
    const lIdx = m.v(ca * reach * 0.46 - tx * hw, rise * 0.55, sa * reach * 0.46 - tz * hw, nn[0], nn[1], nn[2])
    const rIdx = m.v(ca * reach * 0.46 + tx * hw, rise * 0.55, sa * reach * 0.46 + tz * hw, nn[0], nn[1], nn[2])
    m.flex(amp + 0.25, clamp(along + 0.24), ownPh + i / petals).ink(pal.rim, 1).glow(pal.glow2, 0.78 * ctx.lit)
    const tIdx = m.v(ca * reach, rise, sa * reach, nn[0], nn[1], nn[2])
    m.tri(cIdx, lIdx, tIdx); m.tri(cIdx, tIdx, rIdx)
  }
  m.thin(false); m.at()
}

/** Multi-stemmed velvet antler shrub skeleton: 10-30 antlers from one knotted base, each forking 3-4 times into a rounded open crown. */
export function antlerSkeleton(rng, g, H, kind) {
  const G = new Grower(rng)
  const nAntlers = Math.max(4, Math.round(g.arms))
  const maxTier = Math.max(2, Math.round(g.tiers))
  const dens = clamp((nAntlers - 10) / 20)
  const r0 = H * g.girth * mix(1.12, 0.74, dens)
  const burlR = clamp(H * mix(0.085, 0.145, g.spread) * mix(0.86, 1.18, dens), r0 * 2.2, H * 0.22)
  const burlH = burlR * rng.range(0.74, 1.04)
  const subProb = mix(0.82, 0.24, dens)
  const maxPerAntler = Math.round(mix(18, 11, dens))
  const leanA = rng.range(0, TAU), leanV = [Math.cos(leanA) * g.lean * 0.22, 0, Math.sin(leanA) * g.lean * 0.22]

  const sculpt = (limb, rad0, rad1, isTip, isRoot) => {
    const last = limb.nodes.length - 1
    for (let i = 0; i <= last; i++) {
      const u = i / last, node = limb.nodes[i]
      if (!isRoot || i > 1) {
        const minY = isRoot ? 0.04 * H : 0.1 * H
        if (node.p[1] < minY) node.p = [node.p[0], minY, node.p[2]]
      }
      if (isTip) {
        const waist = 1 - 0.14 * Math.sin(Math.PI * Math.min(1, u * 1.18))
        const bulb = 1 + 0.56 * smooth(0.44, 0.9, u) - 0.09 * smooth(0.9, 1, u)
        const joinFlare = 1 + 0.12 * Math.exp(-u * 8)
        node.r = Math.max(H * 0.0055, mix(rad0, rad1, u * 0.65) * waist * bulb * joinFlare)
      } else {
        const baseFlare = isRoot ? (1 + 0.72 * Math.exp(-u * 5.5)) : (1 + 0.14 * Math.exp(-u * 8))
        const forkSwell = 1 + 0.15 * smooth(0.72, 1, u)
        node.r = Math.max(H * 0.005, mix(rad0, rad1, u ** 0.85) * baseFlare * forkSwell)
      }
    }
    const e = limb.nodes[last]
    limb.dir = safeNorm(sub(e.p, limb.nodes[Math.max(0, last - 1)].p), limb.dir)
    if (isTip && G.tips.length) {
      const tip = G.tips[G.tips.length - 1]
      if (tip.limb === limb) { tip.p = e.p; tip.dir = limb.dir; tip.r = e.r }
    }
  }

  let used = 0
  const fork = (from, dir, L, rad, level, rank, yaw, outDir) => {
    let isTip = level >= maxTier
    if (!isTip && rank > 0 && used >= maxPerAntler - 1) isTip = true
    if (!isTip && rank === 1 && level >= 2 && !rng.chance(subProb)) isTip = true
    if (!isTip && rank >= 2 && (level >= maxTier - 1 || nAntlers > 15 || !rng.chance(0.4))) isTip = true
    const steps = isTip ? 6 : level === 0 ? 6 : 4
    const upBias = kind === 'candelabra' ? 0.66 : kind === 'stag' ? 0.46 : kind === 'thicket' ? 0.28 : 0.36
    const startP = level === 0 ? from.p : mad(from.p, dir, -rad * 0.24)
    const limb = G.limb(startP, dir, L, {
      r0: rad, r1: rad * (isTip ? 0.82 : 0.76), steps, wander: g.wander * (level === 0 ? 0.3 : 0.46),
      rise: upBias - g.droop * 0.38, depth: level, from, tip: isTip,
    })
    used++
    sculpt(limb, rad, rad * (isTip ? 0.8 : 0.76), isTip, level === 0)
    if (isTip) return

    const e = limb.nodes[limb.nodes.length - 1]
    const royal = rank === 0 && level === maxTier - 1 && (kind === 'palmate' || rng.chance(0.28)) && used <= maxPerAntler - 2
    const k = royal ? 3 : 2
    const ax = safeNorm(cross(limb.dir, [0, 1, 0]), perp(limb.dir))
    const ay = safeNorm(cross(limb.dir, ax), perp(ax))
    const roll = kind === 'palmate' ? yaw * 0.22 : yaw + (level % 2 ? 1.24 : -1.16)
    const radOut = safeNorm([e.p[0], 0, e.p[2]], outDir)
    const mainIdx = rng.chance(0.5) ? 0 : k - 1
    // Recurse main beam first so every antler is guaranteed its full 3-4 forks before secondary tines spend the remainder.
    const order = k === 2 ? (mainIdx === 0 ? [0, 1] : [1, 0]) : [0, 1, 2]
    for (const i of order) {
      const s = k > 1 ? (i / (k - 1)) * 2 - 1 : 0
      const sp = mix(0.42, 0.78, g.spread) * (kind === 'thicket' ? 1.16 : kind === 'palmate' ? 0.92 : 1) * rng.range(0.84, 1.14)
      const side = add(mul(ax, Math.cos(roll) * s), mul(ay, Math.sin(roll) * s))
      const upLift = kind === 'candelabra' ? 0.44 : kind === 'stag' ? 0.34 : 0.24
      let nd = safeNorm(add(add(limb.dir, mul(side, sp)), add([0, upLift, 0], mul(radOut, 0.16))))
      if (nd[0] * radOut[0] + nd[2] * radOut[2] < -0.15) nd = safeNorm(add(nd, add(mul(radOut, 0.48), [0, 0.22, 0])))
      if (nd[1] < 0.08 && e.p[1] < 0.46 * H) nd = safeNorm([nd[0], 0.3, nd[2]], [0, 1, 0])
      const isMain = k === 2 && i === mainIdx
      const nextRank = royal ? rank + 1 : (isMain ? rank : rank + 1)
      const nextL = L * (isMain ? rng.range(0.75, 0.9) : rng.range(0.62, 0.82))
      const nextR = kind === 'palmate' ? Math.max(H * 0.011, e.r * 0.84) : Math.max(H * 0.008, e.r * (isMain ? 0.8 : 0.72))
      fork(e, nd, nextL, nextR, level + 1, nextRank, roll + i * 0.35, radOut)
    }
  }

  const a0 = rng.range(0, TAU)
  for (let i = 0; i < nAntlers; i++) {
    used = 0
    const q = Math.sqrt((i + 0.35) / nAntlers)
    const a = a0 + i * GOLDEN + rng.range(-0.16, 0.16)
    const outDir = [Math.cos(a), 0, Math.sin(a)]
    const radP = q * burlR * 0.78
    const baseP = [outDir[0] * radP, burlH * mix(0.62, 0.22, q * q), outDir[2] * radP]
    const tiltMax = kind === 'thicket' ? 1.06 : kind === 'candelabra' ? 0.76 : 0.94
    const tilt = clamp(mix(0.14, tiltMax, q ** 0.9) * mix(0.76, 1.14, g.spread) * rng.range(0.86, 1.12), 0.08, 1.18)
    const initDir = safeNorm(add([outDir[0] * Math.sin(tilt), Math.cos(tilt), outDir[2] * Math.sin(tilt)], leanV))
    const reach = H * mix(1.04, 0.66, q ** 1.35) * rng.range(0.88, 1.12)
    const L0 = reach * (maxTier >= 4 ? 0.29 : 0.34)
    const rStem = r0 * mix(1.08, 0.76, q) * rng.range(0.88, 1.12)
    fork({ p: baseP, len: 0, phase: (i * GOLDEN / TAU) % 1 }, initDir, L0, rStem, 0, 0, a, outDir)
  }
  return { ...G.done(), burlR, burlH, nAntlers }
}

/** Knotted basal burl, velvet antler racks with swollen lit growing tips, and dense visible backlit nap. */
export function velvetAntlers(ctx, m, sk, kind) {
  const { rng, pal, height: H } = ctx
  const burlR = sk.burlR ?? H * 0.11, burlH = sk.burlH ?? burlR * 0.85, seed = rng.range(0, 80)

  // Sculpted knotted woody-velvet basal burl grounding all antlers together.
  const bNu = ctx.k(30, 12), bNv = ctx.k(12, 5)
  m.at().root([0, 0, 0], [0, 1, 0], false)
  surface(m, bNu, bNv, (u, v) => {
    const a = u * TAU, q = Math.max(0, 1 - v) ** 0.82
    const fl = 1 + 0.13 * Math.sin(a * 5 + seed) + 0.08 * Math.cos(a * 9 - seed * 1.7) + 0.14 * fbm(Math.cos(a) * 2.1 + seed, v * 2.2, Math.sin(a) * 2.1 + seed, 2)
    const r = burlR * 1.18 * q * (0.9 + 0.14 * fl) * (1 + 0.18 * Math.exp(-v * 6))
    const y = v === 0 ? 0 : Math.max(0.002 * H, burlH * Math.max(0, 1 - (1 - v) ** 1.8) * (0.86 + 0.22 * fl))
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const k = fbm(p[0] / Math.max(burlR, 1e-3) * 3.2 + seed, p[1] / Math.max(burlH, 1e-3) * 2.2, p[2] / Math.max(burlR, 1e-3) * 3.2, 2)
      const c = tint(pal.base, pal.stemAt(clamp(0.18 + v * 0.32 + k * 0.28)), smooth(0, 0.4, v))
      m.bind(0, 0).flex(0).skin(0.32, 0.22).ink(ctx.mark(c, p, v * 0.2), 0.42 + 0.54 * v).glow(pal.glow, smooth(0.12, 0.48, -k) * 0.22 * ctx.lit)
    },
  })

  // Velvet antler shafts and plump swollen luminous growing tips.
  const tipLimbs = new Set(sk.tips.map(t => t.limb))
  for (const l of sk.limbs) {
    const isTip = tipLimbs.has(l)
    m.skin(isTip ? 0.78 : 0.68, 0.15)
    limbTube(ctx, m, l, {
      sides: l.depth === 0 ? 10 : l.depth === 1 ? 8 : 7,
      dense: isTip ? 1.8 : l.depth === 0 ? 1.8 : 1.45,
      flat: kind === 'palmate' && l.depth >= 1 ? 0.58 : 1,
      swell: (t, T) => 1 + 0.04 * Math.sin(t * 14 + l.depth * 2 + T * 5),
      color: (t, T) => {
        const tipFlush = isTip ? smooth(0.4, 0.96, t) : smooth(0.84, 1, T) * 0.28
        const shaft = tint(pal.stemAt(clamp(0.08 + T * 0.82)), pal.backAt(clamp(0.15 + T * 0.7)), 0.32)
        const warmTip = tint(pal.discAt(clamp(0.55 + tipFlush * 0.4)), pal.tip, 0.48 + tipFlush * 0.36)
        return tint(shaft, warmTip, tipFlush * 0.92)
      },
      glow: (t, T, a) => {
        const tipGlow = isTip ? smooth(0.44, 0.98, t) : 0
        const vein = Math.abs(Math.cos(a * 2 + T * 9)) ** 18 * 0.14 * smooth(0.14, 0.7, T)
        const amt = clamp(tipGlow ** 1.3 * 0.94 + vein)
        return amt > 0.02 ? [tipGlow > 0.25 ? pal.glow2 : pal.glow, amt * ctx.lit] : null
      },
    })
  }

  // Visible backlit downy velvet nap standing proud along every antler contour.
  const napN = ctx.count(Math.round(5200 * (ctx.g.nap ?? 1)))
  const wComp = mix(1.75, 1, ctx.detail)
  onStems(ctx, sk, napN, s => {
    const tipBoost = smooth(0.6, 1, s.t)
    const L = clamp(s.r * mix(0.84, 1.35, tipBoost), H * 0.015, H * 0.044) * rng.range(0.72, 1.3)
    const hw0 = clamp(s.r * 0.21, H * 0.0036, H * 0.0078) * wComp
    const d0 = safeNorm(add(mul(s.n, 0.82), mul(s.dir, 0.56)))
    const d1 = safeNorm(add(mul(s.n, 0.58), mul(s.dir, 0.8)))
    const p0 = [s.p[0], Math.max(0.01 * H, s.p[1]), s.p[2]]
    const p1 = mad(p0, d0, L * 0.54), p2 = mad(p1, d1, L * 0.46)
    const sd = safeNorm(cross(d0, s.dir), perp(d0))
    m.at().root(p0, d0, true); m.held = true
    thinStrip(m, [p0, [p1[0], Math.max(0.01 * H, p1[1]), p1[2]], [p2[0], Math.max(0.01 * H, p2[1]), p2[2]]], [sd, sd], [hw0, hw0 * 0.52], v => {
      const rootC = tint(pal.base, pal.stemAt(clamp(0.15 + s.t * 0.7)), 0.72)
      const endC = tint(pal.leafAt(clamp(0.45 + s.t * 0.5)), pal.tip, 0.35 + tipBoost * 0.55)
      const c = tint(rootC, endC, smooth(0.05, 0.95, v))
      m.bind(s.flex, s.phase).flex(L * 0.26, v, s.phase + s.t * 0.5).skin(0.95, 0.12).ink(c, 0.46 + 0.54 * v).glow(tipBoost > 0.35 ? pal.glow2 : pal.glow, clamp(v * (0.14 + tipBoost * 0.62)) * ctx.lit)
    })
    m.held = false
  }, { from: 0.06, inset: 0.9 })

  // Glowing plush velvet halo crowning every swollen growing tip bulb.
  const perTip = Math.max(2, ctx.count(sk.tips.length > 90 ? 7 : 11))
  for (const tip of sk.tips) {
    const f = frame(tip.p, tip.dir)
    const tW = clamp(tip.r * 0.22, H * 0.0038, H * 0.008) * wComp
    for (let i = 0; i < perTip; i++) {
      const a = i * GOLDEN, b = Math.sqrt((i + 0.35) / perTip) * 1.32
      const d = safeNorm(add(mul(f.y, Math.cos(b)), add(mul(f.x, Math.sin(b) * Math.cos(a)), mul(f.z, Math.sin(b) * Math.sin(a)))))
      const p0 = mad(tip.p, d, tip.r * 0.88), L = tip.r * rng.range(0.55, 1.02), sd = perp(d)
      const p1 = mad(p0, d, L * 0.54), p2 = mad(p0, d, L)
      m.at().root(p0, d, true); m.held = true
      thinStrip(m, [p0, [p1[0], Math.max(0.01 * H, p1[1]), p1[2]], [p2[0], Math.max(0.01 * H, p2[1]), p2[2]]], [sd, sd], [tW, tW * 0.55], v => {
        m.bind(tip.flex, tip.phase).flex(L * 0.24, v, tip.phase + a / TAU).skin(0.95, 0.2).ink(pal.tip, 0.78 + 0.22 * v).glow(pal.glow2, (0.42 + 0.56 * v) * ctx.lit)
      })
      m.held = false
    }
  }
}

/** Truly flat, paper-thin twisting ribbon stem with crisp regular marginal notches and a slender midrib; returns notch sockets + end frame. */
export function ribbonStem(ctx, m, rawPts, flexA, flexB, ph, { coreR = 0.005, wingW = 0.05, twist = 1.35, notchCount = 7, tipCap = true, initX = null, altNotch = true, startTaper = 0.32, forkEnd = false, midStart = null } = {}) {
  const { pal, height: H } = ctx
  const nNotch = Math.max(2, Math.round(notchCount))
  const perNotch = ctx.detail > 0.42 ? 8 : 4
  const nv = Math.max(12, Math.round(nNotch * perNotch))
  const pts = curve(rawPts, nv)
  const fs = frames(pts), N = fs.length - 1

  // Align frame roll at v = 0 with parent's flat ribbon plane so forks split coplanar with zero kink.
  let roll0 = 0
  if (initX) {
    const proj = sub(initX, mul(fs[0].y, dot(initX, fs[0].y)))
    if (len(proj) > 1e-5) {
      const u0 = norm(proj)
      roll0 = Math.atan2(dot(u0, fs[0].z), dot(u0, fs[0].x))
    }
  }

  // Regular arc-length notch steps along left (-1) and right (+1) margins.
  const notchStep = 0.82 / nNotch
  const makeCenters = side => {
    const off = altNotch && side < 0 ? 0.5 : 0, list = []
    for (let k = 0; k < nNotch; k++) {
      const vc = 0.09 + (k + 0.5 + off) * notchStep
      if (vc <= 0.91) list.push(vc)
    }
    return list
  }
  const leftCs = makeCenters(-1), rightCs = makeCenters(1)
  const dipAt = (v, list) => {
    let best = 0
    for (let i = 0; i < list.length; i++) {
      const d = (v - list[i]) / notchStep
      const k = Math.exp(-((d / 0.17) ** 2))
      if (k > best) best = k
    }
    return best
  }

  const rows = fs.map(f => {
    const v = f.t, tw = roll0 + twist * v, ct = Math.cos(tw), st = Math.sin(tw)
    const rx = add(mul(f.x, ct), mul(f.z, st)), rz = add(mul(f.z, ct), mul(f.x, -st))
    const baseIn = mix(startTaper, 1, smooth(0, 0.14, v))
    const lenTaper = mix(1, forkEnd ? 0.92 : 0.74, v ** 1.1)
    const endShape = forkEnd ? (1 + 0.16 * smooth(0.82, 1, v)) : tipCap ? Math.sqrt(Math.max(0.0025, 1 - smooth(0.86, 1, v) ** 1.7)) : 1
    const w = wingW * baseIn * lenTaper * endShape
    const dipL = dipAt(v, leftCs), dipR = dipAt(v, rightCs)
    return { f, v, rx, rz, w, dipL, dipR }
  })

  // Crisp paper-thin two-sided ribbon blade (width:thickness ~20:1) with subtle raised central vein and shallow camber.
  m.at().root(pts[0], fs[0].y, false); m.held = true
  surface(m, 6, N, (u, v) => {
    const row = rows[Math.round(v * N)], s = (u - 0.5) * 2, absS = Math.abs(s)
    const dip = s >= 0 ? row.dipR : row.dipL
    const wSide = row.w * (1 - 0.36 * dip * smooth(0.22, 1, absS))
    const rib = coreR * 0.65 * Math.exp(-(s * s) * 18)
    const camber = -row.w * 0.045 * (s * s)
    const lip = dip * row.w * 0.035 * (absS * absS)
    const p = add(row.f.o, add(mul(row.rx, s * wSide), mul(row.rz, rib + camber + lip)))
    return [p[0], Math.max(0.01 * H, p[1]), p[2]]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const row = rows[Math.round(v * N)], s = (u - 0.5) * 2, edge = Math.abs(s)
      const fl = mix(flexA, flexB, row.v)
      const mid = 1 - smooth(0, 0.2, edge), rim = smooth(0.76, 1, edge)
      const nDip = (s >= 0 ? row.dipR : row.dipL) * smooth(0.54, 1, edge)
      const bodyC = tint(pal.stemAt(clamp(0.14 + fl * 0.58)), pal.leafAt(clamp(0.26 + fl * 0.64)), smooth(0.12, 0.72, edge))
      const c = tint(bodyC, pal.rim, rim * 0.62 + nDip * 0.28)
      const tipLit = !forkEnd && tipCap ? smooth(0.9, 1, row.v) * 0.42 : 0
      const gAmt = clamp(rim ** 1.4 * 0.62 + mid * 0.24 + nDip * 0.68 + tipLit) * ctx.lit
      m.root(row.f.o, row.f.y, false).bind(fl, ph).flex(0).skin(0.55 + edge * 0.35, 0.58, 0.14).ink(ctx.mark(c, p, fl), ctx.ground(p) * (0.72 + 0.28 * edge)).glow(nDip > 0.3 ? pal.glow2 : pal.glow, gAmt)
    },
  })

  // Slender structural midrib rod running down the flat ribbon's centerline (branching cleanly from midStart on Y-forks).
  const midRaw = pts.length > 26 ? curve(rawPts, ctx.k(22, 10)) : pts
  const midPts = midStart ? [midStart, ...midRaw.slice(1)] : midRaw
  const midFs = frames(midPts)
  tube(m, midFs, {
    keepRoot: true, sides: ctx.sides(5), cap: forkEnd || !tipCap ? 'none' : 'point',
    radius: t => coreR * (1.12 - 0.58 * t) * (forkEnd || !tipCap ? 1 : 1 - smooth(0.88, 1, t) * 0.75),
    paint: (t, ang, p) => {
      const fl = mix(flexA, flexB, t), idx = Math.min(midFs.length - 1, Math.round(t * (midFs.length - 1)))
      m.root(midFs[idx].o, midFs[idx].y, false).bind(fl, ph).flex(0).skin(0.32, 0.62, 0.08).ink(ctx.mark(pal.stemAt(clamp(0.12 + fl * 0.72)), p, fl), ctx.ground(p)).glow(pal.glow, (0.22 + 0.2 * fl) * ctx.lit)
    },
  })
  m.held = false

  // Record exact world sockets nestled right at the bottom of every marginal notch (matched by true arc-length row.v).
  const notches = []
  for (const [side, list] of [[-1, leftCs], [1, rightCs]]) {
    for (let k = 0; k < list.length; k++) {
      const vc = list[k]
      let i0 = 0
      while (i0 < N - 1 && rows[i0 + 1].v < vc) i0++
      const a = rows[i0], b = rows[i0 + 1]
      const frac = clamp((vc - a.v) / Math.max(1e-6, b.v - a.v))
      const o = lerp(a.f.o, b.f.o, frac), up = safeNorm(lerp(a.f.y, b.f.y, frac), a.f.y)
      const rx = safeNorm(lerp(a.rx, b.rx, frac), a.rx), face = safeNorm(lerp(a.rz, b.rz, frac), a.rz)
      const w = mix(a.w, b.w, frac), out = mul(rx, side)
      const np = mad(o, out, w * 0.64)
      if (np[1] < 0.03 * H) continue
      notches.push({ p: np, out, up, face, w, t: vc, flex: mix(flexA, flexB, vc), stemPh: ph, ownPh: ph + vc * 0.45 + (side > 0 ? 0 : 0.23) })
    }
  }
  const endRow = rows[N]
  notches.end = { p: endRow.f.o, dir: endRow.f.y, rx: endRow.rx, rz: endRow.rz, w: endRow.w, flex: flexB }
  return notches
}

/** Long arching cane sleeved end-to-end in spiraling tiny cupped lit blossoms. */
export function fountainCane(ctx, m, base, yaw, L, { tilt = 0.32, arch = 2.15, windDir = null, windPull = 0.2, blossoms = 38, floretKind = 'star', blossomSize = 0.032, ph = 0 } = {}) {
  const { pal, height: H } = ctx, N = ctx.k(18, 8)
  const out = [Math.cos(yaw), 0, Math.sin(yaw)], side = [-Math.sin(yaw), 0, Math.cos(yaw)]
  let p = [base[0], 0, base[2]], d = norm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)])
  const pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    p = mad(p, d, L / N)
    if (p[1] < 0.045 * H && i > 1) { p = [p[0], 0.045 * H, p[2]]; d = safeNorm([d[0], Math.max(0.08, d[1] + 0.25), d[2]], out) }
    const nearFloor = smooth(0.16 * H, 0.05 * H, p[1])
    d = rotate(d, side, -(arch * (0.35 + 1.15 * t) * (1 - nearFloor * 0.85)) / N)
    if (windDir) d = steer(d, norm([windDir[0], -0.25, windDir[2]]), windPull * t / N)
    d = safeNorm(d, out)
  }
  const r0 = Math.max(H * 0.005, L * 0.01)
  stemTube(m, pts, {
    sides: ctx.sides(6), cap: 'point',
    radius: t => r0 * (1.25 - 0.9 * t ** 0.78),
    paint: (t, a, q) => m.bind(t * 0.95, ph).flex(0).skin(0.32, 0.45).ink(ctx.mark(pal.stemAt(clamp(0.08 + t * 0.85)), q, t), ctx.ground(q)).glow(pal.glow, t * 0.16 * ctx.lit),
  })
  m.held = false

  // Spiral sleeve of tiny cupped blossoms from lower cane to drooping tip.
  const fs = frames(pts), nB = lod(ctx, blossoms, 10, 0.36)
  for (let i = 0; i < nB; i++) {
    const q = (i + 0.4) / nB, t = mix(0.14, 0.98, q), idx = Math.min(N, Math.round(t * N)), f = fs[idx]
    const a = i * GOLDEN + ph * TAU, rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const dir = safeNorm(add(mul(rad, 0.82), add(mul(f.y, 0.42), [0, floretKind === 'bell' ? -0.35 : 0.2, 0])))
    const sz = H * blossomSize * mix(0.7, 1.15, Math.sin(Math.PI * clamp(q * 0.85 + 0.1))) * mix(1.32, 1, ctx.detail)
    cupFloret(ctx, m, mad(f.o, rad, r0 * (1.1 - t * 0.7)), dir, sz, floretKind, t * 0.95, ph, ph + q * 0.6)
  }

  // Sparse tiny dark leaves tucked along the lower third for contrast.
  const nL = ctx.count(Math.round(blossoms * 0.25))
  for (let i = 0; i < nL; i++) {
    const t = mix(0.08, 0.42, (i + 0.5) / Math.max(1, nL)), idx = Math.min(N, Math.round(t * N)), f = fs[idx]
    const a = i * GOLDEN * 2 + ph * 5, rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const lDir = safeNorm(add(mul(rad, 0.7), mul(f.y, 0.65))), lLen = H * blossomSize * 1.6, lSide = safeNorm(cross(lDir, f.y), f.x)
    const p0 = f.o, p1 = mad(p0, lDir, lLen * 0.55), p2 = mad(p1, safeNorm(add(lDir, [0, -0.25, 0])), lLen * 0.45)
    m.at().root(p0, lDir, true); m.held = true
    thinStrip(m, [p0, p1, p2], [lSide, lSide], [lLen * 0.22, lLen * 0.14], v => {
      m.bind(t * 0.95, ph).flex(lLen * 0.2, v, ph + t).skin(0.55, 0.45).ink(pal.leafAt(0.2 + v * 0.5), 0.7 + 0.3 * v).glow()
    })
    m.held = false
  }
}

/** Rigid banded keratin quill rooted along bodyNormal so shy=1 snaps flattened quills erect on touch. */
export function bandedQuill(ctx, m, base, bodyNormal, sweepDir, L, r0, ph, { flatten = 0.58, bands = 5 } = {}) {
  const { pal, height: H } = ctx, N = ctx.k(8, 4)
  let d = safeNorm(lerp(bodyNormal, sweepDir, flatten), bodyNormal)
  if (d[1] < 0.04 && base[1] < 0.22 * H) d = safeNorm([d[0], 0.12, d[2]], bodyNormal)
  const side = safeNorm(cross(d, bodyNormal), perp(d))
  const pts = []; let p = mad(base, bodyNormal, -r0 * 0.6)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    p = mad(p, d, L / N)
    if (p[1] < 0.015 * H && i > 0) p = [p[0], 0.015 * H, p[2]]
    d = safeNorm(rotate(d, side, 0.22 * t / N), d)
  }
  // Root pivot uses steeper bodyNormal: when shy=1 reduces `open`, lifeNode pulls the quill erect!
  m.at().root(base, bodyNormal, true); m.held = true
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(6), cap: 'point',
    radius: t => r0 * (1.28 * Math.exp(-t * 14) + 1.05 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.85)) ** 0.45 * (1 - t * 0.86)),
    paint: (t, a, q) => {
      const b = smooth(-0.16, 0.16, Math.sin(t * bands * TAU + ph * 3))
      const edge = Math.exp(-((Math.sin(t * bands * TAU + ph * 3)) ** 2) * 32)
      const tip = smooth(0.84, 1, t)
      const dark = tint(pal.base, pal.stem, 0.28), pale = tint(pal.rim, pal.tip, 0.55)
      const c = tint(dark, pale, b)
      m.bind(0.08, ph).flex(L * 0.18, t, ph).skin(0.18, 0.88, 0.14).ink(c, 0.52 + 0.48 * t).glow(tip > 0.35 ? pal.glow2 : pal.glow, clamp(edge * 0.3 + tip * 0.82) * ctx.lit)
    },
  })
  m.held = false
}

/** Translucent articulated jointed fingers (pencilbush) grown breadth-first with glowing knuckle rings. */
export function pencilTree(ctx, m, H, { kind = 'coral', segments = 88, spread = 0.62, girth = 0.032, droop = 0.15 } = {}) {
  const { rng, pal } = ctx, maxSegs = lod(ctx, segments, 26, 0.38)
  const rBase = H * girth
  mound(ctx, m, rBase * 2.4, rBase * 2.4, rBase * 1.1, rng.range(0, 50), { topTone: 0.12 })

  const queue = [], drawn = []
  const roots = kind === 'samphire' ? rng.int(2, 4) : kind === 'candelabra' ? 1 : rng.int(2, 3)
  const a0 = rng.range(0, TAU)
  for (let i = 0; i < roots; i++) {
    const a = a0 + (i / roots) * TAU + rng.range(-0.2, 0.2)
    const tilt = roots > 1 ? mix(0.14, 0.44, spread) : 0.08
    const d = norm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)])
    queue.push({
      p: [Math.cos(a) * rBase * 0.5, rBase * 0.35, Math.sin(a) * rBase * 0.5],
      d, L: H * (kind === 'candelabra' ? 0.3 : 0.24) * rng.range(0.85, 1.15),
      r: rBase * (roots > 1 ? 0.85 : 1.12), depth: 0, flex0: 0, ph0: i / roots, ph1: i / roots, plane: perp(d),
    })
  }

  let head = 0
  while (head < queue.length && drawn.length < maxSegs) {
    const seg = queue[head++]
    const maxDepth = kind === 'candelabra' ? 4 : 3
    const budgetLeft = maxSegs - drawn.length - (queue.length - head)
    const canFork = seg.depth < maxDepth && budgetLeft >= 2
    const kids = canFork ? (kind === 'samphire' ? 3 : kind === 'candelabra' && seg.depth === 0 ? rng.int(3, 4) : (rng.chance(0.32) ? 3 : 2)) : 0
    const isTip = kids === 0
    const N = ctx.k(6, 3), pts = []; let p = seg.p, d = seg.d
    const bendAx = safeNorm(cross(d, [0, 1, 0]), perp(d))
    for (let i = 0; i <= N; i++) {
      const t = i / N
      pts.push(p)
      p = mad(p, d, seg.L / N)
      if (p[1] < 0.025 * H && i > 0) { p = [p[0], 0.025 * H, p[2]]; d = safeNorm([d[0], Math.max(0.18, d[1]), d[2]], [0, 1, 0]) }
      if (kind === 'cascading' && seg.depth >= 1) d = rotate(d, bendAx, (isTip ? 0.65 : -0.55 * (0.4 + droop)) / N)
      else d = steer(d, [0, 1, 0], (0.28 - droop * 0.4) / N)
      d = safeNorm(add(d, mul(rng.dir(), 0.05 / N)), [0, 1, 0])
    }
    const flex1 = clamp(seg.flex0 + (1 - seg.flex0) * (isTip ? 1 : 0.34))
    drawn.push({ ...seg, pts, endDir: d, flex1, isTip })

    if (kids > 0) {
      const endP = pts[N], ax = safeNorm(sub(seg.plane, mul(d, dot(seg.plane, d))), perp(d)), ay = cross(d, ax)
      const rot = kind === 'samphire' ? Math.PI * 0.5 : rng.range(1.1, 2.0)
      const rx = add(mul(ax, Math.cos(rot)), mul(ay, Math.sin(rot))), ry = cross(d, rx)
      for (let i = 0; i < kids; i++) {
        let nd, kL, kR
        if (kind === 'samphire' && kids === 3) {
          // Opposite decussate pair + upright central finger.
          const s = i - 1
          nd = s === 0 ? safeNorm(add(d, [0, 0.35, 0])) : safeNorm(add(mul(d, 0.74), mul(rx, s * mix(0.45, 0.88, spread))))
          kL = seg.L * (s === 0 ? 0.82 : 0.68) * rng.range(0.85, 1.12)
          kR = seg.r * (s === 0 ? 0.82 : 0.74)
        } else {
          const az = (i / kids) * TAU + (kids === 2 ? 0 : rng.range(-0.25, 0.25))
          const tilt = mix(0.32, 0.82, spread) * rng.range(0.82, 1.15)
          const rad = add(mul(rx, Math.cos(az)), mul(ry, Math.sin(az)))
          nd = safeNorm(add(mul(d, Math.cos(tilt)), mul(rad, Math.sin(tilt))))
          kL = seg.L * rng.range(0.72, 0.94)
          kR = seg.r * (kind === 'candelabra' ? 0.74 : 0.8)
        }
        queue.push({ p: endP, d: nd, L: kL, r: Math.max(H * 0.006, kR), depth: seg.depth + 1, flex0: flex1, ph0: seg.ph1, ph1: seg.ph1 + (i - (kids - 1) / 2) * 0.05, plane: rx })
      }
    }
  }

  const ringProf = [[0.62, 0], [1.14, 0.18], [1.14, 0.52], [0.62, 0.72]]
  for (const s of drawn) {
    const fs = frames(s.pts), N = fs.length - 1, nu = ctx.sides(s.depth ? 8 : 10)
    // Solid glowing knuckle ring at the base joint of every finger (except soil foot).
    if (s.depth > 0) {
      const ringSize = s.r * 0.84, rBaseP = mad(s.pts[0], fs[0].y, -ringSize * 0.34)
      m.at().root(s.pts[0], fs[0].y, false); m.held = true
      turned(m, rBaseP, fs[0].y, ringSize, ringProf, {
        sides: ctx.sides(8),
        paint: v => m.bind(s.flex0, s.ph0).flex(0).skin(0.55, 0.85, 0.2).ink(pal.rim, 0.9).glow(pal.glow, (0.55 + 0.4 * Math.sin(v * Math.PI)) * ctx.lit),
      })
      m.held = false
    }
    // Inner glowing sap-marrow inside translucent segments.
    if (s.depth <= 2 && ctx.detail > 0.3) {
      stemTube(m, s.pts, {
        sides: 4, cap: 'none', radius: t => s.r * 0.24 * (1 - t * 0.15),
        paint: t => m.bind(mix(s.flex0, s.flex1, t), mix(s.ph0, s.ph1, t)).flex(0).skin(0.65, 0.8).ink(pal.discAt(0.3 + t * 0.6)).glow(pal.glow, (0.45 + 0.3 * t) * ctx.lit),
      })
      m.held = false
    }
    // Translucent plump finger barrel (domed and color-flushed on terminal tips).
    const rows = fs.map(f => {
      const barrel = s.isTip
        ? mix(0.66, 1.06, Math.max(0, Math.sin(Math.PI * Math.min(0.82, f.t * 0.72 + 0.08))) ** 0.7)
        : mix(0.65, 1.08, Math.max(0, Math.sin(Math.PI * f.t)) ** 0.68)
      return { f, r: s.r * barrel, t: f.t }
    })
    if (s.isTip) {
      const e = fs[N], er = rows[N].r
      for (const [dd, kk] of [[0.48, 0.82], [0.84, 0.44], [1, 0]]) rows.push({ f: { ...e, o: mad(e.o, e.y, er * dd) }, r: er * kk, t: 1 })
    }
    const nv = rows.length - 1
    m.at().root(s.pts[0], fs[0].y, false); m.held = true
    surface(m, nu, nv, (u, v) => {
      const row = rows[Math.round(v * nv)], a = u * TAU
      return add(row.f.o, add(mul(row.f.x, Math.cos(a) * row.r), mul(row.f.z, Math.sin(a) * row.r)))
    }, {
      loop: true, glass: true,
      paint: (u, v, p) => {
        const row = rows[Math.round(v * nv)], fl = mix(s.flex0, s.flex1, row.t), ph = mix(s.ph0, s.ph1, row.t)
        const flush = s.isTip ? smooth(0.42, 0.96, row.t) : 0
        const bodyC = pal.leafAt(clamp(0.18 + fl * 0.55))
        const tipC = tint(pal.throat, pal.tip, 0.45)
        const c = tint(bodyC, tipC, flush * 0.85)
        const ringGlow = (1 - smooth(0, 0.12, row.t)) * 0.35 + (!s.isTip ? smooth(0.88, 1, row.t) * 0.35 : 0)
        m.root(row.f.o, row.f.y, false).bind(fl, ph).flex(0).skin(mix(0.68, 0.44, flush), 0.94, 0.2).ink(ctx.mark(c, p, fl), ctx.ground(p)).glow(flush > 0.25 ? pal.glow2 : pal.glow, clamp(ringGlow + flush * 0.78) * ctx.lit)
      },
    })
    m.held = false
  }
}

/** Living animal-coat hummock: sculpted hide with crisp partings, whorls & crown, two-tone whorl-following markings, short underfur + long guard hairs, and sweeping stroking light waves. */
export function peltCoat(ctx, m, patchR, patchH, { kind = 'whorls', coat = 'stripes', blades = 3800, coatScale = 1.1, swirl = 0.95 } = {}) {
  const { rng, pal, height: H } = ctx, seed = rng.range(0, 80)
  const aspect = kind === 'parting' ? rng.range(0.66, 0.82) : kind === 'drift' ? rng.range(0.74, 0.88) : rng.range(0.84, 1.02)
  const axisA = rng.range(0, TAU), ca = Math.cos(axisA), sa = Math.sin(axisA)
  const spin0 = rng.sign()

  // Arrange a clear primary crown whorl plus counter-rotating flank whorls.
  const whorls = []
  if (kind === 'parting') {
    whorls.push({ x: -ca * patchR * 0.28, z: -sa * patchR * 0.28, spin: spin0 * swirl * 1.1, rad: patchR * 0.32, amp: 1.1 })
    for (const s of [-1, 1]) {
      const ux = 0.28 * patchR, vz = s * 0.36 * patchR * aspect
      whorls.push({ x: ux * ca - vz * sa, z: ux * sa + vz * ca, spin: -s * spin0 * swirl * 0.95, rad: patchR * 0.32, amp: 0.85 })
    }
  } else if (kind === 'drift') {
    whorls.push({ x: -ca * patchR * 0.3, z: -sa * patchR * 0.3, spin: spin0 * swirl * 1.25, rad: patchR * 0.36, amp: 1.2 })
    const ux = 0.22 * patchR, vz = spin0 * 0.32 * patchR * aspect
    whorls.push({ x: ux * ca - vz * sa, z: ux * sa + vz * ca, spin: -spin0 * swirl * 1.05, rad: patchR * 0.32, amp: 0.9 })
  } else if (kind === 'tufted') {
    const count = rng.int(3, 4)
    whorls.push({ x: -ca * patchR * 0.08, z: -sa * patchR * 0.08, spin: spin0 * swirl * 1.2, rad: patchR * 0.34, amp: 1.25 })
    for (let i = 1; i < count; i++) {
      const locA = (i / (count - 1)) * TAU + rng.range(-0.25, 0.25), q = rng.range(0.36, 0.5)
      const ux = Math.cos(locA) * q * patchR, vz = Math.sin(locA) * q * patchR * aspect
      whorls.push({ x: ux * ca - vz * sa, z: ux * sa + vz * ca, spin: (i % 2 ? -1 : 1) * spin0 * swirl, rad: patchR * 0.3, amp: 0.95 })
    }
  } else {
    whorls.push({ x: -ca * patchR * 0.14 - sa * patchR * 0.06, z: -sa * patchR * 0.14 + ca * patchR * 0.06, spin: spin0 * swirl * 1.28, rad: patchR * 0.38, amp: 1.3 })
    const extra = rng.int(2, 3)
    for (let i = 0; i < extra; i++) {
      const locA = (i / extra) * TAU + 0.55 + rng.range(-0.22, 0.22), q = rng.range(0.38, 0.52)
      const ux = Math.cos(locA) * q * patchR, vz = Math.sin(locA) * q * patchR * aspect
      whorls.push({ x: ux * ca - vz * sa, z: ux * sa + vz * ca, spin: (i % 2 ? 1 : -1) * -spin0 * swirl, rad: patchR * 0.32, amp: 0.92 })
    }
  }
  const crown = whorls[0]

  const edgeScale = a => 0.92 + 0.055 * Math.sin(a * 3 + seed) + 0.035 * Math.cos(a * 5 - seed * 1.7)
  const partingDist = (x, z) => {
    const along = x * ca + z * sa, across = -x * sa + z * ca
    const bow = Math.sin(along / patchR * 2.4) * patchR * 0.15
    return { along, d: across - bow }
  }

  // Sculpted creature-back hummock with crown rise, tuft bosses, and recessed parting cleft.
  const heightAt = (x, z) => {
    const ux = (x * ca + z * sa) / patchR, vz = (-x * sa + z * ca) / (patchR * aspect)
    const sc = edgeScale(Math.atan2(vz, ux)), q = Math.hypot(ux, vz) / sc
    if (q >= 1) return 0
    let h = patchH * Math.max(0, 1 - q * q) ** 0.72
    if (kind === 'drift' || kind === 'parting') h *= 1 + 0.18 * smooth(0.55, -0.55, ux)
    let boss = 0, dimple = 0
    for (let i = 0; i < whorls.length; i++) {
      const w = whorls[i], d2 = (x - w.x) ** 2 + (z - w.z) ** 2
      if (kind === 'tufted') boss += 0.24 * Math.exp(-d2 / (w.rad * w.rad * 0.9))
      else if (i === 0) boss += 0.15 * Math.exp(-d2 / (w.rad * w.rad))
      dimple = Math.max(dimple, Math.exp(-d2 / ((patchR * 0.09) ** 2)))
    }
    h *= 1 + boss - dimple * 0.09
    if (kind === 'parting') {
      const { along, d } = partingDist(x, z)
      const cleft = Math.exp(-((d / (patchR * 0.095)) ** 2)) * smooth(0.92, 0.28, Math.abs(along / patchR))
      h *= 1 - cleft * 0.16
    }
    const ripple = 1 + 0.1 * fbm(x / patchR * 2.3 + seed, 0.5, z / patchR * 2.3 + seed, 3)
    return Math.max(0, h * ripple)
  }

  const surfNormal = (x, z) => {
    const e = patchR * 0.016
    return safeNorm([heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)], [0, 1, 0])
  }

  // Flow field with crisp partings, radiating crown pinwheels, counter-rotating whorls, and raised collision crests.
  const flowAt = (x, z) => {
    let wfx = 0, wfz = 0, sumW = 0, crownEye = 0
    for (let i = 0; i < whorls.length; i++) {
      const w = whorls[i], dx = x - w.x, dz = z - w.z, r = Math.hypot(dx, dz) + patchR * 0.024
      const wt = w.amp / (r * r + (patchR * 0.12) ** 2)
      wfx += (dx * 0.62 - dz * w.spin * 1.15) / r * wt
      wfz += (dz * 0.62 + dx * w.spin * 1.15) / r * wt
      sumW += wt
      crownEye = Math.max(crownEye, Math.exp(-((r / (patchR * (i === 0 ? 0.105 : 0.082))) ** 2)))
    }
    const coh = clamp(Math.hypot(wfx, wfz) / (sumW + 1e-6))
    const whorlCrest = clamp((1 - coh) * 1.35) * (1 - crownEye)

    if (kind === 'parting') {
      const { along, d } = partingDist(x, z)
      const s = d >= 0 ? 1 : -1
      const inSpan = smooth(0.96, 0.32, Math.abs(along / patchR))
      const parting = Math.exp(-((d / (patchR * 0.085)) ** 2)) * inSpan
      const shoulder = Math.exp(-(((Math.abs(d) - patchR * 0.15) / (patchR * 0.13)) ** 2)) * inSpan
      const pfx = -sa * s * 0.88 + ca * 0.48, pfz = ca * s * 0.88 + sa * 0.48
      const wn = safeNorm([wfx, 0, wfz], [pfx, 0, pfz])
      const mixW = clamp(smooth(0.18, 0.55, Math.abs(d) / patchR) * 0.48 + crownEye * 0.65)
      return { dir: safeNorm([mix(pfx, wn[0], mixW), 0, mix(pfz, wn[2], mixW)], [ca, 0, sa]), parting, crownEye: crownEye * 0.7, crest: clamp(Math.max(shoulder, whorlCrest * 0.65)) }
    }
    if (kind === 'drift') {
      const { along, d } = partingDist(x, z)
      const wn = safeNorm([wfx, 0, wfz], [ca, 0, sa])
      const pull = clamp(crownEye * 0.92 + 0.38 * smooth(patchR * 0.55, 0, Math.hypot(x - crown.x, z - crown.z)))
      const parting = Math.exp(-((d / (patchR * 0.075)) ** 2)) * smooth(0.2, -0.45, along / patchR) * 0.65
      return { dir: safeNorm([mix(ca, wn[0], pull), 0, mix(sa, wn[2], pull)], [ca, 0, sa]), parting, crownEye, crest: clamp(Math.max(whorlCrest, Math.exp(-(((Math.abs(d) - patchR * 0.14) / (patchR * 0.14)) ** 2)) * 0.55)) }
    }
    return { dir: safeNorm([wfx, 0, wfz], [ca, 0, sa]), parting: 0, crownEye, crest: whorlCrest }
  }

  // Two-tone coat markings warped smoothly by the whorls and parting so stripes & rosettes follow the fur flow.
  const coatAt = (x, z) => {
    let wx = x, wz = z, swirlPhase = 0
    for (const w of whorls) {
      const dx = x - w.x, dz = z - w.z, r = Math.hypot(dx, dz)
      const inf = Math.exp(-((r / (w.rad * 1.25)) ** 2))
      const ang = w.spin * 1.45 * inf, c = Math.cos(ang), s = Math.sin(ang)
      wx += (dx * c - dz * s - dx) * 0.85
      wz += (dx * s + dz * c - dz) * 0.85
      swirlPhase += (Math.atan2(dz, dx) * w.spin * 0.35 + (r / patchR) * 2.1) * inf
    }
    const u = (wx * ca + wz * sa) / patchR, v = (-wx * sa + wz * ca) / patchR
    const warp = fbm(wx / patchR * 2.5 + seed, 0.4, wz / patchR * 2.5 + seed, 2) * 0.32
    if (coat === 'stripes') {
      const coord = kind === 'parting' ? (u * 4.8 - Math.abs(v) * 2.5 + warp * 2.0) : (u * 4.2 + swirlPhase * 1.35 + warp * 2.2)
      const s = Math.sin(coord * coatScale * Math.PI * 0.55)
      return { dark: smooth(0.05, 0.56, -s), light: smooth(0.05, 0.56, s), spot: smooth(0.38, 0.9, s) }
    }
    if (coat === 'rosettes') {
      const [f1] = cells(wx / patchR * 2.95 * coatScale + seed, 0.5, wz / patchR * 2.95 * coatScale + seed)
      const ring = smooth(0.18, 0.27, f1) * (1 - smooth(0.3, 0.4, f1))
      const core = 1 - smooth(0.15, 0.24, f1)
      const ground = smooth(0.36, 0.46, f1)
      return { dark: ring, light: ground, spot: core }
    }
    if (coat === 'chevron') {
      const s = Math.sin((u * 4.6 - Math.abs(v) * 4.1 + swirlPhase * 0.85 + warp * 1.8) * coatScale * Math.PI * 0.55)
      return { dark: smooth(0.04, 0.54, -s), light: smooth(0.04, 0.54, s), spot: smooth(0.36, 0.88, s) }
    }
    const n = fbm(wx / patchR * 3.1 * coatScale + seed, 0.3, wz / patchR * 3.1 * coatScale + seed, 3) + swirlPhase * 0.12
    return { dark: smooth(0.04, 0.36, -n), light: smooth(0.04, 0.36, n), spot: smooth(0.18, 0.46, n) }
  }

  // Smooth sweeping stroke phase (1.75 cycles across the coat -> 1-2 unmistakable travelling wave crests).
  const strokeA = axisA + 0.35, sca = Math.cos(strokeA), ssa = Math.sin(strokeA)
  const strokeRaw = (x, z) => {
    if (kind === 'whorls' || kind === 'tufted') {
      const dc = Math.hypot(x - crown.x, z - crown.z), ac = Math.atan2(z - crown.z, x - crown.x)
      return (dc / (patchR * 1.12)) * 1.75 - (ac / TAU) * 0.24 * (crown.spin >= 0 ? 1 : -1)
    }
    const across = Math.abs(-x * sa + z * ca) / patchR
    return ((x * sca + z * ssa) / (2 * patchR) + 0.5) * 1.75 + across * 0.18
  }

  // Sculpted hide body underneath the fur, revealing warm glowing parting clefts and crown eyes.
  // Rings are spaced so the height falls evenly from one to the next (the hummock is steep at its edge), and there are enough round
  // the rim that the fur planted on the true surface stands on the skin, not above its flat facets.
  const hNu = ctx.k(42, 28), hNv = ctx.k(16, 8)
  m.at().root([0, 0, 0], [0, 1, 0], false)
  surface(m, hNu, hNv, (u, v) => {
    const a = u * TAU, sc = edgeScale(a), q = Math.sqrt(1 - v ** 1.39) * 0.999
    const ux = Math.cos(a) * q * sc, vz = Math.sin(a) * q * sc
    const x = (ux * ca - vz * sa * aspect) * patchR
    const z = (ux * sa + vz * ca * aspect) * patchR
    return [x, v === 0 ? 0 : Math.max(0.002 * H, heightAt(x, z)), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const fl = flowAt(p[0], p[2]), pat = coatAt(p[0], p[2])
      const seam = clamp(fl.parting * 0.85 + fl.crownEye * 0.72)
      const hideC = tint(tint(pal.base, pal.stemAt(0.24), pat.light * 0.55 + pat.spot * 0.65), pal.throat, seam * 0.65)
      const hidePh = clamp(strokeRaw(p[0], p[2]) / 1.9, 0.02, 0.98)
      m.bind(0.02, hidePh).flex(0, 0.5, hidePh).skin(0.35 + seam * 0.35, 0.28).ink(hideC, 0.38 + 0.52 * v).glow(seam > 0.35 ? pal.glow2 : pal.glow, seam * 0.52 * ctx.lit)
    },
  })
  // A sole closes the hide underneath, so it does not vanish when seen from below.
  surface(m, hNu, 2, (u, v) => { const a = u * TAU, sc = edgeScale(a), q = (1 - v) * 0.999, ux = Math.cos(a) * q * sc, vz = Math.sin(a) * q * sc; return [(ux * ca - vz * sa * aspect) * patchR, 0, (ux * sa + vz * ca * aspect) * patchR] }, { loop: true, flip: true, paint: () => m.bind(0.02, 0.5).flex(0, 0.5, 0.5).skin(0.35, 0.28).ink(pal.base, 0.35).glow() })

  const segs = ctx.detail > 0.36 ? 3 : 2
  const wScale = mix(1.85, 1, ctx.detail)

  // Shared two-tone color mixer for both underfur and guard hairs.
  const hairColors = (pat, crest) => {
    const darkRoot = tint(pal.base, pal.stem, 0.25), darkTip = tint(pal.base, pal.stemAt(0.32), 0.72)
    const lightRoot = tint(pal.stem, pal.top, 0.32), lightTip = tint(pal.leafAt(0.76), pal.rim, 0.58)
    const spotTip = coat === 'rosettes' ? tint(pal.discAt(0.34), pal.disc, 0.62) : tint(pal.discAt(0.76), pal.tip, 0.42)
    const toneL = clamp(pat.light * 0.85 + pat.spot * 0.7 - pat.dark * 0.65 + 0.15)
    const rootC = tint(darkRoot, lightRoot, toneL)
    let tipC = tint(darkTip, lightTip, toneL)
    if (pat.spot > 0.05) tipC = tint(tipC, spotTip, clamp(pat.spot * 0.82))
    if (crest > 0.05) tipC = tint(tipC, pal.rim, crest * 0.26)
    return { rootC, tipC }
  }

  // Layer 1: Dense short plush velvety underfur hugging the sculpted hide in clumped flowing locks. Every hair roots a little under the
  // true skin, so it grows out through whatever facet of the hide lies over it.
  const nUnder = Math.max(460, Math.round(blades * mix(0.22, 1, ctx.detail)))
  spiral(nUnder, (i, q, a) => {
    const jA = a + rng.range(-0.16, 0.16), sc = edgeScale(jA), r = q * 0.96
    const ux = Math.cos(jA) * r * sc, vz = Math.sin(jA) * r * sc
    const x = (ux * ca - vz * sa * aspect) * patchR
    const z = (ux * sa + vz * ca * aspect) * patchR
    const y = heightAt(x, z)
    if (y < 0.001 * H && q > 0.92) return
    const fl = flowAt(x, z)
    // Open up crisp parting line and pinwheel crown eyes so the coat architecture reads clearly.
    if ((fl.parting > 0.76 || fl.crownEye > 0.82) && rng.chance(0.64)) return
    const surfN = surfNormal(x, z), pat = coatAt(x, z)
    const tang0 = safeNorm(sub(fl.dir, mul(surfN, dot(fl.dir, surfN))), fl.dir)
    const clump = fbm(x / patchR * 10.5 + seed, 0.2, z / patchR * 10.5 + seed, 2)
    const tang = safeNorm(rotate(tang0, surfN, clump * 0.22), tang0)
    const side = safeNorm(cross(tang, surfN), [-tang[2], 0, tang[0]])

    const shortCut = (1 - fl.parting * 0.38) * (1 - fl.crownEye * 0.32)
    const L = H * mix(0.22, 0.34, clamp(fl.crest * 0.85 + (1 - q) * 0.3)) * rng.range(0.8, 1.18) * shortCut
    const hw0 = clamp(patchR * 0.023, H * 0.011, H * 0.026) * wScale * rng.range(0.82, 1.18)
    const lift = mix(0.3, 0.62, fl.crest) * (1 - fl.crownEye * 0.38)
    const pts = [[x, Math.max(0.002 * H, y - H * 0.012), z]], sides = [], widths = []
    let p = pts[0], d = safeNorm(add(mul(tang, 1 - lift * 0.34), mul(surfN, lift)))
    const goal = safeNorm(add(mul(tang, 0.96), mul(surfN, 0.1 + fl.crest * 0.18)), tang)
    for (let s = 1; s <= segs; s++) {
      p = mad(p, d, L / segs)
      if (p[1] < 0.004 * H) p = [p[0], 0.004 * H, p[2]]
      pts.push(p); sides.push(side)
      widths.push(hw0 * (1 - ((s - 1) / segs) * 0.56))
      d = safeNorm(steer(d, goal, 0.78 / segs), tang)
    }

    const strokePh = strokeRaw(x, z)
    const liftAxis = safeNorm(add(mul(surfN, 0.85), mul(tang, 0.45)), [0, 1, 0])
    const { rootC, tipC } = hairColors(pat, fl.crest)
    const tipGlowBase = (0.28 + pat.spot * 0.38 + pat.light * 0.2 + fl.crest * 0.24) * ctx.lit
    m.at().root(pts[0], liftAxis, true); m.held = true
    thinStrip(m, pts, sides, widths, v => {
      const c = tint(rootC, tipC, smooth(0.06, 0.92, v))
      const gAmt = smooth(0.38, 1, v) * tipGlowBase
      m.bind(0.03, strokePh).flex(Math.min(H * 0.28, L * 0.66), v, strokePh).skin(0.78, 0.32).ink(c, 0.42 + 0.58 * v).glow(pat.spot > 0.38 ? pal.glow2 : pal.glow, clamp(gAmt))
    })
    m.held = false
  })

  // Layer 2: Longer arching silky guard hairs emerging prominently through the short underfur.
  const nGuard = Math.max(76, Math.round(blades * 0.15 * mix(0.24, 1, ctx.detail)))
  spiral(nGuard, (i, q, a) => {
    const jA = a + rng.range(-0.2, 0.2), sc = edgeScale(jA), r = (q ** 1.12) * 0.91
    const ux = Math.cos(jA) * r * sc, vz = Math.sin(jA) * r * sc
    const x = (ux * ca - vz * sa * aspect) * patchR
    const z = (ux * sa + vz * ca * aspect) * patchR
    const y = heightAt(x, z)
    if (y < 0.01 * H) return
    const fl = flowAt(x, z)
    if (fl.parting > 0.7 || fl.crownEye > 0.78) return
    const surfN = surfNormal(x, z), pat = coatAt(x, z)
    const tang = safeNorm(sub(fl.dir, mul(surfN, dot(fl.dir, surfN))), fl.dir)
    const side = safeNorm(cross(tang, surfN), [-tang[2], 0, tang[0]])

    const L = H * rng.range(0.48, 0.8) * (1.06 - q * 0.36) * (1 + fl.crest * 0.22)
    const hw0 = clamp(patchR * 0.012, H * 0.006, H * 0.014) * wScale
    const lift = mix(0.56, 0.82, fl.crest)
    const pts = [[x, Math.max(0.004 * H, y - H * 0.012), z]], sides = [], widths = []
    let p = pts[0], d = safeNorm(add(mul(tang, 1 - lift * 0.35), mul(surfN, lift)))
    const goal = safeNorm(add(mul(tang, 0.94), mul(surfN, 0.05)), tang)
    for (let s = 1; s <= segs; s++) {
      p = mad(p, d, L / segs)
      if (p[1] < 0.006 * H) p = [p[0], 0.006 * H, p[2]]
      pts.push(p)
      // Slight gentle roll along the guard hair so its silky edge catches rim light from every angle.
      const sVec = safeNorm(rotate(side, d, (s - 1) * 0.35 * (i % 2 ? 1 : -1)), side)
      sides.push(sVec)
      widths.push(hw0 * (1 - ((s - 1) / segs) * 0.62))
      d = safeNorm(steer(d, goal, 0.85 / segs), tang)
    }

    const strokePh = strokeRaw(x, z)
    const liftAxis = safeNorm(add(mul(surfN, 0.86), mul(tang, 0.44)), [0, 1, 0])
    const { rootC } = hairColors(pat, fl.crest)
    const shaftC = tint(rootC, pal.stemAt(0.45), 0.38), guardTip = tint(pal.rim, pal.tip, 0.62)
    const guardGlow = (0.48 + pat.spot * 0.32 + fl.crest * 0.2) * ctx.lit
    m.at().root(pts[0], liftAxis, true); m.held = true
    thinStrip(m, pts, sides, widths, v => {
      const c = tint(shaftC, guardTip, smooth(0.28, 0.94, v))
      const gAmt = smooth(0.4, 1, v) * guardGlow
      m.bind(0.03, strokePh).flex(Math.min(H * 0.36, L * 0.66), v, strokePh).skin(mix(0.65, 0.88, v), mix(0.72, 0.6, v), 0.16 * v).ink(c, 0.52 + 0.48 * v).glow(v > 0.62 ? pal.glow2 : pal.glow, clamp(gAmt))
    })
    m.held = false
  }, 1.9)
}

/** Melted cushion-dome body with glowing fissures and tightly packed 3D star-rosettes (domescrub). */
export function domeCushion(ctx, m, balls, H, { kind = 'cloud', cracks = 0.75, rosettes = 380, petals = 5 } = {}) {
  const { rng, pal } = ctx, seed = rng.range(0, 90)
  const R = Math.max(...balls.map(b => b.r))
  const freq = (kind === 'brain' ? 2.4 : 2.1) / R
  const crackAt = (x, y, z) => {
    if (kind === 'brain') {
      const w = fbm(x * freq * 0.9 + seed, y * freq * 0.9, z * freq * 0.9, 2) * 3.8
      const g = Math.abs(Math.sin((x * freq * 1.4 + z * freq * 1.1) + w))
      return 1 - smooth(0.02, 0.24, g)
    }
    const [f1, f2] = cells(x * freq + seed, y * freq * 1.1, z * freq + seed)
    return 1 - smooth(0.02, 0.26, clamp((f2 - f1) * 1.9))
  }
  const groove = R * 0.06 * cracks
  const body = blob(balls, 0.52, (d, x, y, z) => d + groove * crackAt(x, y, z) + R * 0.025 * fbm(x * freq * 1.8 + seed, y * freq * 1.8, z * freq * 1.8, 2))
  const cell = Math.max(H * 0.012, R / mix(7, 19, ctx.detail))

  implicit(m.at(), {
    ...body, cell,
    write(x, y, z, nx, ny) {
      const cr = crackAt(x, y, z), n = fbm(x * freq * 2.2 + seed, y * freq * 2.2, z * freq * 2.2, 3)
      const boss = pal.backAt(clamp(0.18 + clamp(y / H) * 0.55 + n * 0.35))
      const c = tint(boss, pal.throat, cr * 0.85)
      m.root([x * 0.5, 0, z * 0.5], [0, 1, 0], false).bind(clamp(y / H) * 0.12, 0.1).flex(0).skin(0.24 + cr * 0.5, 0.35).ink(ctx.mark(c, [x, y, z], 0.5), (0.45 + 0.55 * smooth(-0.6, 0.7, ny)) * (1 - cr * 0.35)).glow(pal.glow, clamp(cr ** 1.4 * 0.92) * ctx.lit)
    },
  })

  // Tile the hard swollen bosses with crisp succulent rosettes, leaving glowing fissures crisp and open.
  const nR = Math.max(48, Math.round(rosettes * mix(0.22, 1, ctx.detail)))
  const baseSize = R * mix(0.17, 0.11, ctx.detail)
  for (let i = 0; i < nR; i++) {
    const b = balls[i % balls.length], s = b.s ?? [1, 1, 1]
    const dir = rng.dir()
    if (dir[1] < -0.22) dir[1] = -dir[1]
    const probe = [b.p[0] + dir[0] * b.r * s[0] * 1.15, b.p[1] + dir[1] * b.r * s[1] * 1.15, b.p[2] + dir[2] * b.r * s[2] * 1.15]
    const q = body.pull(probe)
    // Only where the pull really reached the skin: in a fold it can stop short and leave a rosette in the air.
    if (!q || q.p[1] < 0.03 * H || q.n[1] < 0.06 || crackAt(q.p[0], q.p[1], q.p[2]) > 0.34 || Math.abs(body.f(...q.p)) > baseSize * 0.3) continue
    const sz = baseSize * rng.range(0.7, 1.25) * mix(0.75, 1.15, clamp(b.r / R))
    const ph = (i * 0.13) % 1
    starRosette(ctx, m, mad(q.p, q.n, -sz * 0.08), q.n, sz, ph, { petals, double: true })
  }
}

/** Low hunched animal-like hide with warm glowing underfur and defensive banded quills (quillbush). */
export function quillHide(ctx, m, parts, H, { kind = 'hunch', quills = 95, flatten = 0.58, bands = 5, fur = 1000 } = {}) {
  const { rng, pal } = ctx, seed = rng.range(0, 90), R = Math.max(...parts.map(b => b.r))
  const body = blob(parts, 0.62, (d, x, y, z) => d + R * 0.04 * fbm(x / R * 2.5 + seed, y / R * 2.5, z / R * 2.5, 2))
  const cell = Math.max(H * 0.018, R / mix(5.2, 11.0, ctx.detail))
  implicit(m.at(), {
    ...body, cell,
    write(x, y, z, nx, ny) {
      const n = fbm(x / R * 3 + seed, y / R * 3, z / R * 3, 3)
      const c = tint(pal.base, pal.stemAt(clamp(0.2 + clamp(y / H) * 0.5 + n * 0.3)), 0.72)
      m.root([x * 0.4, 0, z * 0.4], [0, 1, 0], false).bind(0.05, 0.1).flex(0).skin(0.5, 0.35).ink(ctx.mark(c, [x, y, z], 0.3), 0.42 + 0.58 * smooth(-0.6, 0.7, ny)).glow(pal.glow, (0.12 + smooth(0.1, 0.45, -n) * 0.28) * ctx.lit)
    },
  })

  const backA = rng.range(0, TAU), backDir = [Math.cos(backA), -0.1, Math.sin(backA)]
  const sampleBody = () => {
    const b = rng.pick(parts), s = b.s ?? [1, 1, 1], d = rng.dir()
    if (d[1] < -0.15) d[1] = -d[1]
    const probe = [b.p[0] + d[0] * b.r * s[0] * 1.15, b.p[1] + d[1] * b.r * s[1] * 1.15, b.p[2] + d[2] * b.r * s[2] * 1.15]
    return { q: body.pull(probe), b }
  }

  // Soft lit underfur welling warmly between the quill roots.
  const furN = Math.max(160, Math.round(fur * mix(0.24, 1, ctx.detail))), fW = H * 0.0085 * mix(1.6, 1, ctx.detail)
  for (let i = 0; i < furN; i++) {
    const { q } = sampleBody()
    if (!q || q.p[1] < 0.025 * H || q.n[1] < 0.04) continue
    const L = H * rng.range(0.09, 0.17), d0 = safeNorm(add(q.n, mul(backDir, 0.38))), sd = perp(d0)
    const p1 = mad(q.p, d0, L * 0.52), p2 = mad(p1, safeNorm(add(d0, mul(backDir, 0.45))), L * 0.48)
    const ph = (i * 0.097) % 1
    m.at().root(q.p, q.n, true); m.held = true
    thinStrip(m, [q.p, [p1[0], Math.max(0.01 * H, p1[1]), p1[2]], [p2[0], Math.max(0.01 * H, p2[1]), p2[2]]], [sd, sd], [fW, fW * 0.52], v => {
      const c = pal.discAt(clamp(0.25 + v * 0.7))
      m.bind(0.06, ph).flex(L * 0.35, v, ph).skin(0.92, 0.25).ink(c, 0.55 + 0.45 * v).glow(pal.glow, (0.2 + v * 0.65) * ctx.lit)
    })
    m.held = false
  }

  // Banded quills swept back in calm posture, snapping erect when touched (shy = 1).
  const qN = lod(ctx, quills, 26, 0.42)
  for (let i = 0; i < qN; i++) {
    const { q, b } = sampleBody()
    if (!q || q.p[1] < 0.04 * H || q.n[1] < 0.08) continue
    let sweep = backDir
    if (kind === 'rosette') {
      const rad = safeNorm([q.p[0], 0, q.p[2]], [1, 0, 0])
      sweep = safeNorm(add(mul(rad, 0.72), [-rad[2] * 0.65, 0.1, rad[0] * 0.65]))
    } else if (kind === 'twin') {
      const out = safeNorm([q.p[0] - b.p[0], 0.15, q.p[2] - b.p[2]], backDir)
      sweep = safeNorm(add(mul(backDir, 0.65), mul(out, 0.45)))
    }
    const dorsal = smooth(0.35, 0.95, q.n[1])
    const qL = H * mix(0.34, 0.78, dorsal) * (kind === 'ridge' ? mix(0.85, 1.35, dorsal) : 1) * rng.range(0.78, 1.2)
    const qR = Math.max(H * 0.008, qL * rng.range(0.026, 0.04))
    bandedQuill(ctx, m, q.p, q.n, sweep, qL, qR, (i / qN + Math.atan2(q.p[2], q.p[0]) / TAU) % 1, { flatten, bands })
  }
}
