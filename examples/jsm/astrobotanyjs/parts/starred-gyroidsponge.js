// Labyrinth sponges: a continuous minimal-surface reef spire pierced by two intertwined,
// oppositely coloured tunnel systems that corkscrew past each other without ever meeting.
import { add, clamp, dist, mad, mix, mul, norm, perp, smooth, TAU } from '../core/math.js'
import { blend, lin2lab, tune } from '../core/color.js'
import { smax, smin } from '../core/implicit.js'
import { cells, fbm } from '../core/noise.js'
import { turned } from '../core/shapes.js'
import { meltGrounded, mixc, shade, UP } from './starred.js'

/** Signed distance to a tapered capsule from a (radius ra) to b (radius rb). */
function capsule(x, y, z, a, b, ra, rb) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const l2 = dx * dx + dy * dy + dz * dz || 1e-9
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l2)
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (ra + (rb - ra) * t)
}

/** Pick two strongly contrasting tunnel hues from the plant's palette so both labyrinths always read apart. */
function tunnelColours(pal) {
  const g1 = pal.glow
  let g2 = pal.glow2, shifted = false
  const [, a1, b1] = lin2lab(g1), [, a2, b2] = lin2lab(g2)
  const h1 = Math.atan2(b1, a1), h2 = Math.atan2(b2, a2)
  const dh = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)))
  if (dh < 1.05) { g2 = tune(g1, 0, 1.1, 152); shifted = true }
  const colA = blend(pal.disc, g1, 0.65), deepA = tune(g1, -0.24, 1.18, -8)
  const colB = shifted ? tune(g2, -0.05, 1.14, 0) : blend(pal.throat, g2, 0.72)
  const deepB = tune(g2, -0.24, 1.2, 8)
  return { g1, g2, colA, deepA, colB, deepB }
}

export function gyroidsponge(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ spire: 3.2, chalice: 2.8, twin: 2.6, pagoda: 2.4 }))
  const C = tunnelColours(pal)
  const a0 = rng.range(0, TAU), seed = rng.range(0, 90)
  const ca = Math.cos(a0), sa = Math.sin(a0)
  const ox = rng.range(0, TAU), oy = rng.range(0, TAU), oz = rng.range(0, TAU)
  const twist = rng.range(0.55, 1.45) * rng.sign()
  const spread = clamp(g.spread ?? 0.5, 0.1, 1)

  // 1. Construct the sculpted outer reef-spire envelope dEnv(x, y, z) and tight bounding box.
  let dEnv, min, max, estSpan, boundR
  const footR = H * mix(0.24, 0.33, spread)

  if (plan === 'chalice') {
    const rTop = H * mix(0.32, 0.42, spread), rWaist = H * 0.145, tiltX = ca * H * 0.05, tiltZ = sa * H * 0.05
    const lobes = rng.int(4, 7)
    dEnv = (x, y, z) => {
      const t = clamp(y / H)
      const cx = tiltX * t * t, cz = tiltZ * t * t
      const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz), ang = Math.atan2(dz, dx)
      const prof = t < 0.3
        ? mix(footR * 0.9, rWaist, smooth(0, 0.3, t))
        : mix(rWaist, rTop, smooth(0.26, 0.88, t) ** 0.85) * (1 - 0.14 * smooth(0.86, 1, t))
      const fl = 1 + 0.08 * Math.cos(ang * lobes + t * 3 + seed) * smooth(0.2, 0.85, t)
      const dr = r - prof * fl, dy = y - H * 0.96
      const outer = dr > 0 && dy > 0 ? Math.hypot(dr, dy) : Math.max(dr, dy)
      const bowl = Math.hypot(dx, (y - H * 1.02) * 0.85, dz) - rTop * 0.56
      return smax(outer, -bowl, H * 0.045)
    }
    const W = rTop * 1.18 + Math.abs(tiltX) + H * 0.06
    min = [-W, 0, -W]; max = [W, H * 1.02, W]; estSpan = rTop * 2.1; boundR = W
  } else if (plan === 'twin') {
    const h2 = H * rng.range(0.7, 0.84), sep = H * mix(0.11, 0.17, spread)
    const r1 = H * mix(0.16, 0.21, spread), r2 = r1 * rng.range(0.76, 0.92), twS = rng.range(1.6, 2.8) * rng.sign()
    const c1 = t => { const a = a0 + t * twS, s = sep * smooth(0.05, 0.55, t) * (1 - 0.25 * t); return [Math.cos(a) * s, t * H * 0.94, Math.sin(a) * s] }
    const c2 = t => { const a = a0 + Math.PI + t * twS, s = sep * smooth(0.05, 0.55, t) * (1 - 0.2 * t); return [Math.cos(a) * s, t * h2, Math.sin(a) * s] }
    const segs = []
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6, t1 = (i + 1) / 6
      segs.push([c1(t0), c1(t1), r1 * mix(1.18, 0.42, t0), r1 * mix(1.18, 0.42, t1)])
      segs.push([c2(t0), c2(t1), r2 * mix(1.15, 0.42, t0), r2 * mix(1.15, 0.42, t1)])
    }
    dEnv = (x, y, z) => {
      let d = 1e3
      for (const s of segs) d = smin(d, capsule(x, y, z, s[0], s[1], s[2], s[3]), H * 0.075)
      return d
    }
    const W = sep + r1 * 1.35 + H * 0.05
    min = [-W, 0, -W]; max = [W, H * 1.02, W]; estSpan = (sep + r1) * 1.85; boundR = W
  } else if (plan === 'pagoda') {
    const tiers = rng.int(3, 4), r0 = H * mix(0.28, 0.37, spread), lobes = rng.int(5, 8)
    const leanX = ca * H * rng.range(0.03, 0.09), leanZ = sa * H * rng.range(0.03, 0.09)
    dEnv = (x, y, z) => {
      const t = clamp(y / H)
      const cx = leanX * Math.sin(t * Math.PI * 0.8), cz = leanZ * Math.sin(t * Math.PI * 0.8)
      const dx = x - cx, dz = z - cz, r = Math.hypot(dx, dz), ang = Math.atan2(dz, dx)
      const wave = 0.72 + 0.34 * Math.sin(t * tiers * TAU - Math.PI * 0.4)
      const rad = r0 * mix(1.05, 0.32, t ** 0.9) * wave * (1 + 0.07 * Math.cos(ang * lobes + seed))
      return smax(r - rad, y - H * 0.97, H * 0.05)
    }
    const W = r0 * 1.25 + H * 0.1
    min = [-W, 0, -W]; max = [W, H * 1.02, W]; estSpan = r0 * 1.95; boundR = W
  } else {
    const r0 = H * mix(0.26, 0.35, spread), lean = rng.range(0.06, 0.16) * H
    const main = [
      [[0, 0, 0], [ca * lean * 0.45, H * 0.48, sa * lean * 0.45], r0 * 1.08, r0 * 0.76],
      [[ca * lean * 0.45, H * 0.48, sa * lean * 0.45], [ca * lean, H * 0.9, sa * lean], r0 * 0.76, r0 * 0.34],
    ]
    const nSub = rng.int(1, 2)
    for (let i = 0; i < nSub; i++) {
      const a = a0 + Math.PI * 0.72 + i * 2.1, sh = H * rng.range(0.42, 0.64), sr = r0 * rng.range(0.48, 0.66)
      const bx = Math.cos(a) * r0 * 0.85, bz = Math.sin(a) * r0 * 0.85
      main.push([[bx, 0, bz], [bx + Math.cos(a) * sr * 0.55, sh, bz + Math.sin(a) * sr * 0.55], sr * 1.05, sr * 0.45])
    }
    dEnv = (x, y, z) => {
      let d = 1e3
      for (const s of main) d = smin(d, capsule(x, y, z, s[0], s[1], s[2], s[3]), H * 0.08)
      return d
    }
    const W = r0 * 1.85 + lean + H * 0.06
    min = [-W, 0, -W]; max = [W, H * 1.03, W]; estSpan = r0 * 2.1; boundR = W
  }

  // Sculpted calcareous reef holdfast flaring organically onto y = 0.
  const dFoot = (x, y, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x)
    const fr = footR * (1.06 + 0.16 * Math.sin(a * 5 + seed) + 0.09 * Math.cos(a * 3 - seed))
    const dr = r - fr * (1 - smooth(0, H * 0.13, y) * 0.48), dy = y - H * 0.085
    return dr > 0 && dy > 0 ? Math.hypot(dr, dy) : Math.max(dr, dy)
  }

  // 2. Crisp gyroid period & adaptive grid resolution (thin architectural walls without pinching).
  const periodFrac = clamp(g.period ?? 0.32, 0.25, 0.42)
  const lam = H * periodFrac
  const k = TAU / lam
  const baseRes = mix(24, 64, clamp(ctx.detail) ** 0.65)
  const scaleRes = clamp(0.68 * H / Math.max(estSpan, H * 0.45), 0.78, 1.08)
  const cell = H / (baseRes * scaleRes)
  const halfW = Math.max(cell * 1.18, lam * mix(0.072, 0.104, clamp(g.wall ?? 0.5)))
  const smoothK = Math.max(cell * 1.22, lam * 0.058)

  const gyroidAt = (x, y, z) => {
    const ang = twist * (y / H), ct = Math.cos(ang), st = Math.sin(ang)
    const tx = x * ct - z * st, tz = x * st + z * ct
    const u = tx * k + ox, v = y * k + oy, w = tz * k + oz
    const su = Math.sin(u), cu = Math.cos(u), sv = Math.sin(v), cv = Math.cos(v), sw = Math.sin(w), cw = Math.cos(w)
    const val = su * cv + sv * cw + sw * cu
    const gu = cu * cv - sw * su, gv = cv * cw - su * sv, gw = cw * cu - sv * sw
    const gl = Math.hypot(gu, gv, gw) + 0.08
    return [val, gl]
  }

  const field = (x, y, z) => {
    const env = dEnv(x, y, z)
    if (env > smoothK * 2.5 && y > H * 0.2) return env
    const [val, gl] = gyroidAt(x, y, z)
    const dWall = Math.abs(val) / (k * gl) - halfW
    let d = smax(env, dWall, smoothK)
    if (y < H * 0.2) d = smin(d, dFoot(x, y, z), H * 0.045)
    return Math.max(d, -y)
  }

  // 3. Mesh via grounded surface nets (meltGrounded strips any isolated clipped specks).
  const mouths = []
  const footDark = shade(mixc(pal.base, pal.stemAt(0.12), 0.45), 0.85)
  const paleRim = mixc(pal.rim, pal.thread, 0.52)
  m.at()
  meltGrounded(m, {
    min, max, cell, collect: false,
    near: (x, y, z, R) => {
      if (Math.hypot(x, z) > boundR + R) return null
      if (dEnv(x, y, z) > R * 4.0 && (y - R > H * 0.25 || dFoot(x, y, z) > R * 4.0)) return null
      return field
    },
    write(x, y, z, nx, ny, nz) {
      const p = [x, y, z], h = clamp(y / H)
      const env = dEnv(x, y, z)
      const fVal = y < H * 0.22 ? dFoot(x, y, z) : 1e3
      const [val, gl] = gyroidAt(x, y, z)
      const normG = clamp(val / (halfW * k * gl + 1e-5), -1, 1)

      // Solid dark-footed holdfast mask prevents tunnel colours from bleeding onto basal lobes.
      const footMask = clamp(Math.max(smooth(H * 0.12, H * 0.03, y), smooth(H * 0.035, -H * 0.015, fVal) * smooth(H * 0.19, H * 0.08, y)))
      const outer = clamp(Math.max(smooth(-smoothK * 1.4, -smoothK * 0.08, env), footMask))
      const isA = smooth(0.14, 0.56, normG) * (1 - outer * 0.9)
      const isB = smooth(-0.14, -0.56, normG) * (1 - outer * 0.9)
      const deep = smooth(-smoothK * 0.35, -H * 0.13, env) * (1 - footMask)
      const tunnel = Math.max(isA, isB)

      // Dry porous limestone stereom on outer ribs vs wet glossy living tissue inside both tunnel systems.
      const tex = fbm(x / lam * 3.2 + seed, y / lam * 3.2, z / lam * 3.2, 2)
      const pore = smooth(0.28, 0.1, cells(x / lam * 6.5 + seed, y / lam * 6.5, z / lam * 6.5)[0]) * (1 - tunnel)
      let skel = mixc(pal.stemAt(clamp(0.14 + h * 0.52 + tex * 0.16)), paleRim, (1 - footMask) * (0.48 + 0.38 * smooth(-smoothK * 0.7, 0, env)))
      skel = mixc(skel, footDark, footMask * 0.88)
      skel = shade(skel, 1 - pore * 0.24)
      const tA = mixc(C.colA, C.deepA, deep * 0.62)
      const tB = mixc(C.colB, C.deepB, deep * 0.62)

      let col = skel
      if (isA > 0.01) col = mixc(col, tA, isA)
      if (isB > 0.01) col = mixc(col, tB, isB)

      const dPow = deep ** 1.35
      const glowA = isA * (0.06 + 0.76 * dPow), glowB = isB * (0.06 + 0.76 * dPow)
      const useA = glowA >= glowB
      const glowAmt = Math.max(glowA, glowB) * lit
      const glowCol = useA ? C.g1 : C.g2
      const ph = useA ? 0.22 : 0.72
      const ao = ctx.ground(p) * (0.56 + 0.44 * smooth(-0.5, 0.7, ny)) * (1 - deep * 0.24) * (1 - pore * 0.22)

      const s = smooth(0, H * 0.12, y), flex = h * 0.12
      m.root([x * (1 - s), y, z * (1 - s)], UP, false).bind(flex, 0.25).flex(0, h, ph)
      m.skin(mix(0.14, 0.76, tunnel), mix(0.22, 0.88, tunnel), isB * 0.28 + isA * 0.12)
      m.ink(ctx.mark(col, p, h), ao)
      glowAmt > 0.03 ? m.glow(glowCol, glowAmt) : m.glow()

      // Collect candidate tunnel-mouth rims for curved colour-matched filtering polyp fans.
      if (y > H * 0.16 && footMask < 0.15 && outer > 0.22 && outer < 0.72 && Math.abs(normG) > 0.45 && ny > -0.25 && rng.chance(0.065 * ctx.detail)) {
        mouths.push({ p, n: [nx, ny, nz], a: normG > 0, flex, h })
      }
    },
  })

  // 4. Curved colour-matched filtering polyp fans perched along tunnel mouths (stem-rooted for zero beating slip).
  const keptMouths = [], minGap = lam * 0.3, maxTufts = ctx.count(36) + 8
  const frondProf = [[0, -0.45], [0.82, 0], [0.68, 1.8], [0.58, 3.8], [0.86, 5.5], [0, 6.8]]
  for (const spot of mouths) {
    if (keptMouths.length >= maxTufts) break
    if (keptMouths.some(q => dist(q.p, spot.p) < minGap)) continue
    const testP = mad(spot.p, spot.n, lam * 0.11)
    if (field(testP[0], testP[1], testP[2]) < cell * 0.6) continue
    keptMouths.push(spot)
    const L = lam * rng.range(0.14, 0.2), col = spot.a ? C.colA : C.colB, gCol = spot.a ? C.g1 : C.g2
    const ph = (spot.a ? 0.22 : 0.72) + rng.range(-0.08, 0.08)
    const nFronds = ctx.detail > 0.4 ? 4 : 2
    const s = smooth(0, H * 0.12, spot.p[1])
    const baseRoot = [spot.p[0] * (1 - s), spot.p[1], spot.p[2] * (1 - s)]
    m.at().bind(spot.flex, 0.25).root(baseRoot, UP, false); m.held = true
    for (let f = 0; f < nFronds; f++) {
      const side = perp(spot.n), ang = (f / nFronds - 0.5) * 1.4
      const d = norm(add(spot.n, add(mul(side, Math.sin(ang) * 0.55), mul(rng.dir(), 0.28))))
      const curlDir = norm(add(UP, mul(ctx.drift, 0.5)))
      turned(m, mad(spot.p, spot.n, -L * 0.12), d, L * 0.135, frondProf, {
        sides: 4,
        bend: v => mul(curlDir, v * v * L * 0.35),
        paint: v => m.flex(L * 0.42, smooth(0.15, 1, v), ph).skin(0.76, 0.88, 0.25).ink(mixc(col, pal.tip, v * 0.5), 0.65 + 0.35 * v).glow(gCol, smooth(0.4, 1, v) * 0.82 * lit),
      })
    }
    m.held = false
  }
  m.at()
}
