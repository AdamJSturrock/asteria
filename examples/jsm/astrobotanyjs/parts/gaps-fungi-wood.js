// Wood- and host-dwelling fungi for gaps-fungi:
//   buildShellfan (oyster-mushrooms), buildRindveil (crust-fungi), buildGallstar (rusts-smuts).
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import {
  attachStem, atPath, cleanPath, evenPath, foot, glassTube, groundRoots, growCurve,
  mixc, myceliumPad, nearestOnPaths, rooted, safeDir, safeFrame, seal, solidTube, tint, UP, woodColours, woodLimb,
} from './gaps-fungi.js'

// ============================================================================
// 1. SHELLFANS — Oyster mushrooms (oyster-mushrooms)
//    Lush tiered rosettes of silky pearlescent shell fans with true decurrent
//    gills running down lateral stubs (plus stout king-oyster clumps) and
//    luminous nacre pearls cradled in gill clefts.
// ============================================================================

const oysterColours = ctx => ctx.once('gf-oyster-col', r => {
  const p = ctx.pal, mode = r.int(0, 2)
  const cap = mode === 0
    ? ramp([tune(p.base, 0.04, 0.85), tune(p.stem, -0.06, 0.98), p.disc, p.rim])
    : mode === 1
      ? ramp([tune(p.disc, -0.28, 1.18), tune(p.disc, -0.08, 1.12), tune(p.rim, -0.02, 0.95), p.thread])
      : ramp([tune(p.base, 0.04, 0.82), tune(p.top, -0.04, 0.96), tune(p.rim, -0.04, 0.92), p.thread])
  const gill = ramp([tune(p.rim, -0.28, 0.86), tune(p.rim, -0.06, 0.92), p.thread])
  const stub = ramp([tune(p.base, 0.06, 0.65), tune(p.rim, -0.14, 0.72), p.thread])
  return { cap, gill, stub, pearl: r.range(0.55, 0.88) }
})

/**
 * One silky, eccentric oyster-mushroom shell fan on frame f (+x projects outward, +y up, origin at lateral stub foot).
 * Broad smooth scallop silhouette + gently undulating delicate lip + flared lateral stub + deep decurrent gills + pearls.
 */
function oysterFan(ctx, m, f, R, {
  width = 1.14, lobes = 4, wave = 0.045, roll = 0.11, gills = 24,
  stubDrop = 0.24, cup = 0.16, pearls = 4, hero = true,
  pivot = [0, 0, 0], bindFlex = 0, bindPhase = 0, phase = 0, seed = 1, tone = 0,
} = {}) {
  const { rng, pal } = ctx, C = oysterColours(ctx), lit = ctx.lit
  const cx = 0.48, rx = 0.58, rz = 0.64 * width, ph = seed * 3.17
  const nu = ctx.k(hero ? 44 : 26, 14)

  // Broad, silky asymmetrical kidney/oyster-shell outline: full sweeping front & cheeks, pinched attachment cleft.
  const rimR = a => {
    const ca = Math.cos(a), sa = Math.sin(a)
    const oval = 1 / Math.hypot(ca / rx, sa / rz)
    const cleft = smooth(-0.32, -0.96, ca) * 0.3
    const lobe = 1 + (0.052 * Math.cos(a * lobes + ph) + 0.024 * Math.sin(a * (lobes + 2) - ph)) * smooth(-0.5, 0.35, ca)
    return Math.max(0.12, oval * (1 - cleft) * lobe)
  }
  const ripple = (a, s) => wave * (s ** 2.1) * (Math.sin(a * (lobes + 1) + ph * 1.3) + 0.38 * Math.cos(a * (lobes * 2 - 1) - ph)) * smooth(-0.6, 0.3, Math.cos(a))
  const capLift = (a, s) => {
    const ca = Math.cos(a)
    const rise = cup * (0.2 + 0.8 * smooth(-0.65, 0.7, ca)) * Math.sin(s * Math.PI * 0.76)
    const dome = 0.13 * (1 - (s - 0.42) ** 2 * 2.1) * smooth(0, 0.28, s)
    const dropLip = -roll * 0.52 * smooth(0.76, 1, s) ** 1.5
    return rise + dome + dropLip + ripple(a, s)
  }
  const thick = s => 0.108 * (1 - 0.74 * (s ** 0.85)) + 0.02

  const shellPt = (a, s, top) => {
    const rm = rimR(a), r = rm * s
    const ox = mix(0.05, cx, smooth(0, 0.75, s))
    const x = ox + Math.cos(a) * r
    const z = Math.sin(a) * r
    const yMid = mix(-stubDrop * (top ? 0.16 : 1.0), capLift(a, s), Math.pow(s, top ? 0.62 : 0.76))
    const th = thick(s)
    const y = top
      ? yMid + th * (0.66 + 0.24 * (1 - s)) - 0.048 * Math.exp(-s * s * 8)
      : yMid - th * 0.42 * (1 - s * 0.35)
    return [x, y, z]
  }

  // Closed CCW profile: underside hub (s=0 -> 1) -> smooth delicate lip -> silky upper cap (s=1 -> 0).
  const nU = ctx.k(hero ? 9 : 6, 4), nL = 4, nT = ctx.k(hero ? 10 : 6, 4), rows = []
  for (let i = 0; i <= nU; i++) rows.push({ z: 0, s: i / nU })
  for (let i = 1; i < nL; i++) rows.push({ z: 1, s: 1, k: i / nL })
  for (let i = nT; i >= 0; i--) rows.push({ z: 2, s: i / nT })
  const nv = rows.length - 1

  const posOf = (a, q) => {
    if (q.z === 0) return shellPt(a, q.s, false)
    if (q.z === 2) return shellPt(a, q.s, true)
    const lo = shellPt(a, 1, false), hi = shellPt(a, 1, true), mid = lerp(lo, hi, 0.5)
    const rad = safeDir([mid[0] - cx, 0, mid[2]]), h = dist(hi, lo) * 0.52, ang = -Math.PI * 0.5 + q.k * Math.PI
    const curl = Math.sin(q.k * Math.PI) * roll * 0.22 * smooth(-0.4, 0.4, Math.cos(a))
    return [mid[0] + rad[0] * (Math.cos(ang) * h + curl * 0.55), mid[1] + Math.sin(ang) * h - curl * 0.72, mid[2] + rad[2] * (Math.cos(ang) * h + curl * 0.55)]
  }

  const flexAt = s => smooth(0.32, 1, s)
  const swayAmt = 0.055

  // Sealed flared lateral stub bridging cleanly back into the rosette core or bark without poking out the back.
  m.at(f, R)
  const stubPts = [[-0.14, -stubDrop * 1.08, 0], [-0.02, -stubDrop * 0.84, 0], [0.1, -stubDrop * 0.34, 0]]
  solidTube(m, stubPts, {
    keepRoot: true, sides: ctx.sides(8), cap: 'round',
    radius: t => mix(0.1, 0.16, t) * (1 + 0.12 * Math.sin(t * 9)),
    paint: t => {
      m.anchor(pivot, UP); m.part = 0
      m.bind(bindFlex, bindPhase).flex(0)
      m.skin(0.42, 0.24, C.pearl * 0.35).ink(C.stub(0.15 + t * 0.75), 0.58 + 0.38 * t).glow()
    },
  })

  // Closed pearlescent oyster shell body (quiet silky cap top so gills & pearls lead at night without daytime fog).
  surface(m, nu, nv, (u, v) => posOf(u * TAU, rows[Math.round(v * nv)]), {
    loop: true,
    paint: (u, v, p) => {
      const q = rows[Math.round(v * nv)], a = u * TAU, wp = m.world(p)
      const n = fbm(p[0] * 3.2 + seed, p[1] * 3.2, p[2] * 3.2, 2)
      const fl = flexAt(q.s)
      m.anchor(pivot, UP); m.part = 0
      m.bind(bindFlex, bindPhase).flex(swayAmt, fl, phase)
      if (q.z === 2) {
        const fib = 0.88 + 0.14 * Math.sin(a * 36 + n * 3.5) * smooth(0.12, 0.88, q.s)
        const zone = 0.5 + 0.5 * Math.sin(q.s * 18 + n * 2.0)
        const c = tint(C.cap(clamp(0.06 + q.s * 0.8 + tone + zone * 0.1)), fib)
        const rimGlow = smooth(0.9, 1, q.s) * 0.14
        m.skin(0.52, 0.56, C.pearl * (0.42 + 0.58 * q.s))
        m.ink(ctx.mark(c, wp, q.s), 0.56 + 0.44 * q.s)
        m.glow(pal.glow, rimGlow * lit)
      } else if (q.z === 1) {
        m.skin(0.64, 0.58, C.pearl).ink(C.cap(0.94), 0.94).glow(pal.glow, 0.24 * lit)
      } else {
        m.skin(0.58, 0.34, C.pearl * 0.4).ink(C.gill(0.18 + q.s * 0.56), 0.38 + 0.38 * q.s)
        m.glow(pal.glow, smooth(0.5, 0.96, q.s) * 0.18 * lit)
      }
    },
  })

  // Crisp 3D decurrent gills sweeping down from the lateral stub base out to the delicate oyster lip.
  const nGills = Math.max(10, ctx.count(hero ? gills : Math.round(gills * 0.54)))
  const gillSeg = hero ? ctx.k(9, 5) : ctx.k(6, 4)
  for (let i = 0; i < nGills; i++) {
    const f0 = (i + 0.5) / nGills
    const a = mix(-2.45, 2.45, f0)
    const tier = i % 2 === 0 ? 0 : 1
    const sStart = tier === 0 ? 0.02 : 0.4
    const gDepth = (tier === 0 ? 0.118 : 0.068) * (0.68 + 0.32 * Math.cos(a * 0.42))
    surface(m, gillSeg, 2, (u, v) => {
      const s = mix(sStart, 0.97, u)
      const pt = shellPt(a, s, false)
      const env = Math.sin(Math.PI * clamp(u * 0.96 + 0.02)) ** 0.58 * smooth(0, 0.14, 1 - u)
      const crinkle = 0.005 * Math.sin(u * 16 + i * 1.7) * v
      return [pt[0] - Math.sin(a) * crinkle, pt[1] + 0.014 - gDepth * env * v, pt[2] + Math.cos(a) * crinkle]
    }, {
      thin: true,
      paint: (u, v) => {
        const s = mix(sStart, 0.97, u)
        const edge = smooth(0.5, 1, v)
        m.anchor(pivot, UP); m.part = 0
        m.bind(bindFlex, bindPhase).flex(swayAmt, flexAt(s), phase)
        m.skin(0.74, 0.48, C.pearl * 0.9)
        m.ink(C.gill(0.16 + 0.8 * v), 0.34 + 0.62 * v)
        m.glow(edge > 0.72 ? pal.glow2 : pal.glow, edge * (0.38 + 0.56 * smooth(0.2, 0.92, s)) * lit)
      },
    })
  }

  // Luminous nacre oyster pearls cradled on inner decurrent gill clefts of hero shells (closed rooted bead).
  if (hero && pearls > 0) {
    const nP = Math.max(1, ctx.count(pearls))
    const pearlProf = rooted(PROFILES.bead, 0.3)
    for (let i = 0; i < nP; i++) {
      const a = mix(-1.45, 1.45, (i + 0.5) / nP) + rng.range(-0.14, 0.14)
      const s = rng.range(0.32, 0.66), pt = shellPt(a, s, false)
      const pr = rng.range(0.048, 0.074)
      const seat = [pt[0], pt[1] - 0.046, pt[2]]
      turned(m, seat, [0, -1, 0], pr, pearlProf, {
        sides: ctx.sides(8),
        paint: v => {
          m.anchor(pivot, UP); m.part = 0
          m.bind(bindFlex, bindPhase).flex(swayAmt, flexAt(s), phase)
          m.skin(0.7, 1, 0.95).ink(pal.tip, 0.82 + 0.18 * v).glow(pal.glow2, (0.76 + 0.24 * v) * lit)
        },
      })
    }
  }
  m.at()
}

/**
 * Graceful King Oyster (Pleurotus eryngii) crowning a tapered velvety club-to-trumpet stem:
 * bulbous lower belly tapering into a smooth flared gill-neck, sleek thin wavy eccentric cap with shallow dimple,
 * crisp decurrent gills sweeping visibly down the upper third of the stem, and glowing nacre pearls.
 */
function kingOyster(ctx, m, sp, stemR, capR, {
  lobes = 5, wave = 0.045, gills = 28, pearls = 4, hero = true,
  flMax = 0.22, phase = 0, seed = 1, tone = 0,
} = {}) {
  const { rng, pal } = ctx, C = oysterColours(ctx), lit = ctx.lit
  const pts = sp.pts, fs = sp.fs, N = pts.length - 1
  const atS = t => {
    const u = clamp(t) * N, i = Math.min(N - 1, Math.floor(u)), k = u - i, A = fs[i], B = fs[i + 1]
    return { o: lerp(A.o, B.o, k), x: safeDir(lerp(A.x, B.x, k), A.x), y: safeDir(lerp(A.y, B.y, k), A.y), z: safeDir(lerp(A.z, B.z, k), A.z) }
  }

  // Tapered velvety club-to-trumpet king-oyster stem: plump lower belly tapering gracefully up into the decurrent gill waist.
  m.at()
  solidTube(m, pts, {
    keepRoot: true, sides: ctx.sides(12), cap: 'none',
    radius: t => stemR * (1.18 * (1 - t * 0.44) + 0.26 * Math.sin(t * Math.PI * 0.78) + 0.24 * Math.exp(-t * 10) - 0.16 * smooth(0.8, 1, t)),
    section: a => 1 + 0.045 * Math.cos(a * 7 + seed),
    paint: (t, a, p) => {
      const f = atS(t)
      m.root(f.o, f.y, false).bind(t * flMax, phase).flex(0).skin(0.4, 0.26, C.pearl * 0.35)
      m.ink(ctx.mark(C.stub(0.14 + t * 0.78), p, t), ctx.ground(p) * (0.66 + 0.34 * t))
      m.glow(pal.glow, smooth(0.76, 1, t) * 0.18 * lit)
    },
  })

  // Sleek, thin, gracefully eccentric oyster cap crowning sp.top with deep decurrent gill slope!
  const capAxis = safeDir(add(sp.dir, [0, 0.38, 0]))
  const capPos = mad(sp.top, sp.dir, stemR * 0.04)
  const capF = safeFrame(capPos, capAxis)
  const capH = capR * 0.36, rs = clamp(stemR * 0.54 / capR, 0.14, 0.32)
  const ph = seed * 2.13

  const undPt = s => ({ r: mix(rs * 0.92, 0.95, s ** 0.82), y: mix(-0.62, 0.06, s ** 0.65) * (capH / capR) })
  const topPt = s => ({
    r: mix(0, 0.96, s),
    y: (mix(0.28, 0.56, Math.sin(s * Math.PI * 0.62) ** 0.85) - 0.1 * Math.exp(-s * s * 9) + 0.08 * smooth(0.55, 1, s)) * (capH / capR),
  })
  const nU = ctx.k(hero ? 8 : 5, 4), nL = 4, nT = ctx.k(hero ? 11 : 7, 5), rows = []
  rows.push({ r: 0, y: -0.68 * (capH / capR), z: 0, s: 0 })
  for (let i = 0; i <= nU; i++) { const s = i / nU, q = undPt(s); rows.push({ r: q.r, y: q.y, z: 0, s }) }
  const loLip = undPt(1), hiLip = topPt(1), midY = (loLip.y + hiLip.y) * 0.5, lipH = (hiLip.y - loLip.y) * 0.5
  for (let i = 1; i < nL; i++) {
    const k = i / nL, ang = -Math.PI * 0.5 + k * Math.PI
    rows.push({ r: 0.96 + Math.cos(ang) * 0.055, y: midY + Math.sin(ang) * lipH - Math.sin(k * Math.PI) * 0.02, z: 1, s: 1, k })
  }
  for (let i = nT; i >= 0; i--) { const s = i / nT, q = topPt(s); rows.push({ r: q.r, y: q.y, z: 2, s }) }

  const warp = (a, s, r, y) => {
    const ecc = 0.16 * smooth(0.18, 0.95, s)
    const lobe = 1 + 0.062 * Math.cos(a * lobes + ph) * (s ** 1.8) + 0.028 * Math.sin(a * (lobes + 2) - ph) * (s ** 2)
    const wav = wave * 0.82 * Math.sin(a * lobes + ph) * (s ** 2.1)
    return [Math.cos(a) * r * lobe + ecc, y + wav, Math.sin(a) * r * lobe]
  }

  const nv = rows.length - 1, nu = ctx.k(hero ? 42 : 26, 14)
  m.at(capF, capR)
  surface(m, nu, nv, (u, v) => {
    const q = rows[Math.round(v * nv)], a = u * TAU
    return warp(a, q.s, q.r, q.y)
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = rows[Math.round(v * nv)], a = u * TAU, wp = m.world(p)
      const fl = smooth(0.45, 1, q.s)
      m.anchor(sp.top, UP); m.part = 0
      m.bind(flMax, phase).flex(0.035, fl, phase)
      if (q.z === 2) {
        const zone = 0.5 + 0.5 * Math.sin(q.s * 16 + seed)
        const c = C.cap(clamp(0.08 + q.s * 0.76 + tone + zone * 0.08))
        m.skin(0.5, 0.5, C.pearl * (0.42 + 0.58 * q.s))
        m.ink(ctx.mark(c, wp, q.s), 0.58 + 0.42 * q.s)
        m.glow(pal.glow, smooth(0.88, 1, q.s) * 0.14 * lit)
      } else if (q.z === 1) {
        m.skin(0.62, 0.56, C.pearl).ink(C.cap(0.92), 0.92).glow(pal.glow, 0.24 * lit)
      } else {
        m.skin(0.6, 0.34, C.pearl * 0.4).ink(C.gill(0.2 + q.s * 0.55), 0.4 + 0.38 * q.s)
        m.glow(pal.glow, smooth(0.48, 0.95, q.s) * 0.18 * lit)
      }
    },
  })

  // Crisp long decurrent gills sweeping far down the upper stem waist out to the delicate cap margin.
  const nG = Math.max(14, ctx.count(hero ? gills : Math.round(gills * 0.52)))
  const gSeg = hero ? ctx.k(9, 5) : 5
  for (let i = 0; i < nG; i++) {
    const a = i / nG * TAU + rng.range(-0.015, 0.015)
    const tier = i % 2 === 0 ? 0 : 1
    const s0 = tier === 0 ? 0.0 : 0.42
    const depth = tier === 0 ? 0.115 : 0.068
    surface(m, gSeg, 2, (u, v) => {
      const s = mix(s0, 0.95, u), q = undPt(s), pt = warp(a, s, q.r, q.y)
      const env = Math.sin(Math.PI * clamp(u * 0.95 + 0.03)) ** 0.56 * smooth(0, 0.14, 1 - u)
      return [pt[0], pt[1] + 0.015 - depth * env * v, pt[2]]
    }, {
      thin: true,
      paint: (u, v) => {
        const s = mix(s0, 0.95, u), edge = smooth(0.5, 1, v)
        m.anchor(sp.top, UP); m.part = 0
        m.bind(flMax, phase).flex(0.035, smooth(0.45, 1, s), phase)
        m.skin(0.72, 0.46, C.pearl * 0.85)
        m.ink(C.gill(0.16 + 0.78 * v), 0.36 + 0.6 * v)
        m.glow(edge > 0.72 ? pal.glow2 : pal.glow, edge * (0.38 + 0.54 * smooth(0.18, 0.92, s)) * lit)
      },
    })
  }

  // Luminous nacre pearls cradled under the hero king-oyster cap gills.
  if (hero && pearls > 0) {
    const nP = Math.max(1, ctx.count(pearls)), pearlProf = rooted(PROFILES.bead, 0.3)
    for (let i = 0; i < nP; i++) {
      const a = i / nP * TAU + seed, s = rng.range(0.45, 0.74), q = undPt(s), pt = warp(a, s, q.r, q.y)
      turned(m, [pt[0], pt[1] - 0.048, pt[2]], [0, -1, 0], rng.range(0.055, 0.082), pearlProf, {
        sides: ctx.sides(7),
        paint: v => {
          m.anchor(sp.top, UP); m.part = 0
          m.bind(flMax, phase).flex(0.035, smooth(0.45, 1, s), phase)
          m.skin(0.7, 1, 0.95).ink(pal.tip, 0.82 + 0.18 * v).glow(pal.glow2, (0.76 + 0.24 * v) * lit)
        },
      })
    }
  }
  m.at()
}

/** Lush overlapping oyster-shell rosette erupting from one fused fleshy basal stump welded into dead bark. */
function oysterRosette(ctx, m, anchor, outDir, R, {
  count = 8, lobes = 4, gills = 24, wave = 0.045, width = 1.14,
  pivot = [0, 0, 0], bindFlex = 0, bindPhase = 0, phase = 0, seed = 1,
} = {}) {
  const { rng, pal } = ctx, C = oysterColours(ctx)
  const coreH = R * 0.54, sideV = cross(UP, outDir)
  const coreBase = mad(anchor, outDir, -R * 0.09)
  const corePts = [
    [coreBase[0], Math.max(R * 0.14, coreBase[1]), coreBase[2]],
    add(mad(anchor, outDir, R * 0.04), [0, coreH * 0.4, 0]),
    add(mad(anchor, outDir, R * 0.09), [0, coreH * 0.94, 0]),
  ]
  m.at()
  solidTube(m, corePts, {
    keepRoot: true, sides: ctx.sides(9), cap: 'round',
    radius: t => R * mix(0.2, 0.11, t) * (1 + 0.12 * Math.sin(t * 9 + seed)),
    paint: t => {
      m.anchor(pivot, UP); m.part = 0; m.bind(bindFlex, bindPhase).flex(0)
      m.skin(0.46, 0.24).ink(C.stub(0.18 + t * 0.72), 0.52 + 0.44 * t).glow(pal.glow, 0.14 * t * ctx.lit)
    },
  })

  // Lush stepping roof-tile tiers: broad sweeping lower hero shells -> overlapping medium mid-shells -> crowded young upper shells.
  const n = Math.max(4, Math.round(count))
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1)
    const yaw = (i % 2 ? 1 : -1) * mix(0.16, 1.38, Math.pow(t, 0.72)) + rng.range(-0.14, 0.14)
    const dir = safeDir(rotate(outDir, UP, yaw))
    const spineP = atPath(corePts, clamp(t * 0.96)).p
    const sideShift = Math.sin(yaw) * R * 0.11
    const pos = add(spineP, add(mul(sideV, sideShift), mul(dir, R * 0.06)))
    if (pos[1] < R * 0.14) continue
    const fanR = R * mix(1.22, 0.4, Math.pow(t, 0.85)) * rng.range(0.88, 1.12)
    const pitch = mix(-0.08, 0.22, t) + rng.range(-0.05, 0.05)
    const upTilt = safeDir(add(UP, mul(dir, -pitch)))
    const fanF = safeFrame(pos, upTilt, dir)
    oysterFan(ctx, m, fanF, fanR, {
      width: width * rng.range(0.94, 1.18), lobes, wave, gills,
      stubDrop: mix(0.24, 0.16, t), cup: mix(0.14, 0.24, t),
      pearls: i < 2 ? 4 : i < 4 ? 2 : 0, hero: i < 4,
      pivot, bindFlex, bindPhase, phase, seed: seed + i * 3.7, tone: (t - 0.5) * 0.22,
    })
  }
}

export function buildShellfan(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ bouquet: 3.4, log: 2.8, arch: 2.4, king: 2.2 }))
  const a0 = rng.range(0, TAU), lobes = Math.round(clamp(g.lobes ?? 4, 3, 7))
  const gills = Math.round(clamp(g.gills ?? 24, 14, 34)), wave = clamp(g.ruffle ?? 0.045, 0.02, 0.09)
  const width = clamp(g.fanWidth ?? 1.14, 0.85, 1.38), count = clamp(g.fans ?? 18, 10, 28)
  const seed = rng.range(1, 70)

  if (plan === 'king') {
    // King-oyster clump: tapered velvety club-to-trumpet stems in clear elder/companion/young hierarchy!
    const nSt = clamp(Math.round(count * 0.36), 5, 7), footR = H * 0.14
    groundRoots(ctx, m, foot(footR))
    myceliumPad(ctx, m, [0, 0, 0], footR * 1.4, { cords: 6, reach: 1.7, glow: 0.28, dark: 0.55, seed })
    for (let i = 0; i < nSt; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / nSt), a = a0 + i * GOLDEN + rng.range(-0.18, 0.18)
      const h = H * mix(0.96, 0.32, q ** 0.92) * rng.range(0.9, 1.08)
      const base = [Math.cos(a) * footR * q * 0.82, 0, Math.sin(a) * footR * q * 0.82]
      const spAmt = 0.16 + q * 0.88 * clamp(g.spread ?? 0.65, 0.25, 1)
      const out = safeDir([Math.cos(a) * spAmt, 1, Math.sin(a) * spAmt])
      const sp = growCurve(rng, base, out, h * 0.78, { goal: safeDir([Math.cos(a) * (0.2 + q * 0.35), 1, Math.sin(a) * (0.2 + q * 0.35)]), pull: 1.7, wander: 0.14, steps: ctx.k(14, 7) })
      const sr = h * rng.range(0.072, 0.102), capR = h * rng.range(0.32, 0.44)
      kingOyster(ctx, m, sp, sr, capR, {
        lobes, wave, gills: Math.round(gills * 0.95), pearls: i < 3 ? 4 : 0, hero: i < 3,
        flMax: clamp(h / H * 0.24, 0.08, 0.26), phase: i / nSt, seed: seed + i * 5.1, tone: (q - 0.3) * 0.18,
      })
    }
    return
  }

  if (plan === 'log') {
    // Slim gnarled mossy deadwood log crowned along its TOP and BOTH FLANKS with lush cascading oyster bouquets!
    const diagA = rng.range(-0.4, 0.4) + (rng.chance(0.5) ? 0.42 : -0.42)
    const dir = [Math.cos(diagA), 0, Math.sin(diagA)], side = [-dir[2], 0, dir[0]]
    const r = H * 0.115, L = H * mix(1.18, 1.52, clamp(g.spread ?? 0.6, 0.2, 1)), centre = [0, 0, 0]
    const pts = curve([
      mad([0, r * 0.9, 0], dir, -L * 0.48),
      mad([0, r * 1.1, 0], add(mul(dir, -L * 0.14), mul(side, r * 0.24)), 1),
      mad([0, r * 1.24, 0], add(mul(dir, L * 0.2), mul(side, -r * 0.18)), 1),
      mad([0, r * 1.48, 0], dir, L * 0.48),
    ], ctx.k(24, 10))
    const log = woodLimb(ctx, m, pts, t => r * mix(1.1, 0.72, t), { centre, seed, veinGlow: 0.22, capStart: 'round', capEnd: 'broken' })
    groundRoots(ctx, m, foot(r * 1.2, [pts[0][0], 0, pts[0][2]]), { wood: true, share: 0.6 })
    const st = log.surf(0.76, 0.7)
    woodLimb(ctx, m, [st.f.o, mad(st.p, safeDir(add(st.n, [0, 0.95, 0])), H * 0.22)], t => r * mix(0.38, 0.16, t), { centre, seed: seed + 9, sides: 10, steps: 8, capStart: 'flat', capEnd: 'broken' })
    // Place 4 lush cascading rosettes spiraling along upper flanks and top crest so oyster shells dominate every view!
    const clusters = 4
    for (let c = 0; c < clusters; c++) {
      const t = mix(0.14, 0.84, c / (clusters - 1))
      const f = log.at(t)
      const upA = Math.atan2(dot(UP, f.z), dot(UP, f.x))
      const ang = upA + (c % 2 === 0 ? 0.78 : -0.78) + rng.range(-0.22, 0.22)
      const s = log.surf(t, ang)
      const out = safeDir([s.n[0], Math.max(0.18, s.n[1] * 0.55), s.n[2]])
      const seat = [s.p[0] - s.n[0] * r * 0.05, Math.max(r * 0.65, s.p[1]), s.p[2] - s.n[2] * r * 0.05]
      oysterRosette(ctx, m, seat, out, H * mix(0.46, 0.3, Math.abs(t - 0.45) * 1.35), {
        count: Math.max(4, Math.round(count / clusters) + (c < 2 ? 2 : 1)), lobes, gills, wave, width,
        pivot: centre, phase: c / clusters, seed: seed + c * 11,
      })
    }
    return
  }

  if (plan === 'arch') {
    // Sculptural gnarled dead bough draped with 3-4 lush tiered oyster shell bouquets fanning out into open air!
    const dir = [Math.cos(a0), 0, Math.sin(a0)], side = [-dir[2], 0, dir[0]]
    const span = H * mix(0.44, 0.64, clamp(g.spread ?? 0.6, 0.2, 1)), w = H * 0.082, centre = [-dir[0] * span * 0.58, 0, -dir[2] * span * 0.58]
    const pts = curve([
      mad([0, 0, 0], dir, -span * 0.82),
      add(mul(dir, -span * 0.66), [0, H * 0.44, 0]),
      add(mul(dir, -span * 0.12), add([0, H * 0.86, 0], mul(side, H * 0.08))),
      add(mul(dir, span * 0.5), add([0, H * 0.84, 0], mul(side, -H * 0.06))),
      add(mul(dir, span * 0.92), [0, H * 0.66, 0]),
    ], ctx.k(28, 12))
    const bough = woodLimb(ctx, m, pts, t => w * mix(1.26, 0.42, t ** 0.85) * (1 + 0.55 * Math.exp(-t * 14)), { centre, seed, veinGlow: 0.24, capStart: 'flat', capEnd: 'broken' })
    groundRoots(ctx, m, foot(w * 1.4, pts[0]), { wood: true })
    const clusters = 4
    for (let c = 0; c < clusters; c++) {
      const t = mix(0.24, 0.88, c / (clusters - 1))
      const f = bough.at(t), upA = Math.atan2(dot(UP, f.z), dot(UP, f.x))
      const ang = upA + (c % 2 ? 0.92 : -0.92) + rng.range(-0.24, 0.24)
      const s = bough.surf(t, ang)
      const out = safeDir([s.n[0] + side[0] * (c % 2 ? 0.35 : -0.35), 0.14, s.n[2] + side[2] * (c % 2 ? 0.35 : -0.35)])
      oysterRosette(ctx, m, mad(s.p, s.n, -w * 0.08), out, H * mix(0.4, 0.24, Math.abs(t - 0.5) * 1.4), {
        count: Math.max(4, Math.round(count / clusters) + (c === 1 ? 2 : 0)), lobes, gills, wave, width,
        pivot: centre, phase: c / clusters, seed: seed + c * 6.7,
      })
    }
    return
  }

  // Default plan 'bouquet': slender weathered leaning snag wrapped in 4 lush cascading oyster bouquets on all sides!
  const lean = [Math.cos(a0) * H * 0.16, 0, Math.sin(a0) * H * 0.16], r = H * 0.115, centre = [0, 0, 0]
  const pts = curve([[0, 0, 0], [lean[0] * 0.3, H * 0.34, lean[2] * 0.3], [lean[0] * 0.78, H * 0.7, lean[2] * 0.78], [lean[0], H * 0.96, lean[2]]], ctx.k(24, 10))
  const snag = woodLimb(ctx, m, pts, t => r * mix(1.22, 0.62, t) * (1 + 0.5 * Math.exp(-t * 12)), { centre, seed, veinGlow: 0.24, capStart: 'flat', capEnd: 'broken' })
  const fork = snag.surf(0.58, a0 + 2.3)
  woodLimb(ctx, m, [fork.f.o, mad(fork.p, safeDir(add(fork.n, [0, 0.78, 0])), H * 0.26)], t => r * mix(0.44, 0.18, t), { centre, seed: seed + 17, sides: 10, steps: 8, capStart: 'flat', capEnd: 'broken' })
  groundRoots(ctx, m, foot(r * 1.35), { wood: true })
  const tiers = 4
  for (let i = 0; i < tiers; i++) {
    const t = mix(0.18, 0.82, i / (tiers - 1))
    const az = a0 + i * 1.85 + rng.range(-0.18, 0.18)
    const s = snag.surf(t, az), out = safeDir([s.n[0], 0.1, s.n[2]])
    oysterRosette(ctx, m, mad(s.p, s.n, -r * 0.08), out, H * mix(0.44, 0.26, i / tiers), {
      count: Math.max(4, Math.round(count / tiers) + (i < 2 ? 2 : 0)), lobes, gills, wave, width,
      pivot: centre, phase: i / tiers, seed: seed + i * 9.3,
    })
  }
}

// ============================================================================
// 2. RINDVEILS — Crust fungi (crust-fungi)
//    Organic coalescing painted velvety sheets and spreading rinds hugging
//    dead bark, crossed by meandering dendritic glowing veins, merulioid
//    wart-clusters, exudate droplets and peeling concentrically-zoned curtains.
// ============================================================================

const crustColours = ctx => ctx.once('gf-crust-col', r => {
  const p = ctx.pal, s = r.int(0, 2)
  const rind = s === 0
    ? ramp([tune(p.stem, -0.06, 1.32), tune(p.top, 0.02, 1.28), p.disc, p.rim])
    : s === 1
      ? ramp([tune(p.base, 0.08, 1.25), tune(p.disc, -0.14, 1.35), p.disc, p.rim])
      : ramp([tune(p.throat, -0.06, 1.24), tune(p.disc, -0.04, 1.32), p.rim, p.thread])
  return { rind, margin: tune(p.thread, 0.02, 1.15), wart: ramp([tune(p.disc, -0.12, 1.25), p.rim, p.tip]) }
})

/**
 * Watertight thin organic resupinate crust sheet mapped directly onto a woodLimb's parametric bark (t, a).
 * Spreads in irregular confluent velvet continents with merulioid wrinkles & glowing dendritic hyphal veins,
 * tucks closed inside the bark, and peels horizontally into wavy concentrically banded parchment ruffles.
 */
function crustPatch(ctx, m, host, t0, a0, spanT, spanA, {
  centre = [0, 0, 0], thickness = 0.008, warts = 22, lipReach = 0.1, lipSide = 1,
  zones = 7, seed = 1, phase = 0,
} = {}) {
  const { rng, pal, height: H } = ctx, C = crustColours(ctx), lit = ctx.lit
  const ph = seed * 2.7, nu = ctx.k(46, 16), nIn = ctx.k(9, 5)
  // Flowing irregular map-like amoeboid margin like real coalescing crust colonies.
  const edgeR = phi => {
    const cx = Math.cos(phi), sx = Math.sin(phi)
    const warp = fbm(cx * 1.35 + seed, sx * 1.35 + seed * 0.7, seed * 0.3, 3)
    return clamp(1 + 0.24 * warp + 0.09 * Math.sin(phi * 2 + ph) + 0.055 * Math.cos(phi * 3 - ph * 1.3), 0.68, 1.34)
  }
  // Dendritic meandering merulioid wrinkle-veins crossing the velvety rind.
  const veinVal = (rt, ra, r) => {
    const u1 = fbm(rt * 12 + seed, ra * 2.8, seed, 3)
    const u2 = fbm(rt * 22 - seed * 0.5, ra * 5.0 + u1 * 1.7, seed + 5, 2)
    const v1 = (1 - smooth(0.015, 0.14, Math.abs(u1))) * 0.92
    const v2 = (1 - smooth(0.015, 0.13, Math.abs(u2))) * 0.68
    return clamp(Math.max(v1, v2) * smooth(0.04, 0.22, r) * (1 - smooth(0.88, 1, r)))
  }
  // Closed CCW profile: center pole -> thin skin-tight velvety sheet -> crisp raised fimbriate border -> tucked pole inside bark.
  const rows = []
  for (let i = 0; i <= nIn; i++) rows.push({ r: i / nIn * 0.96, h: 1, edge: 0 })
  rows.push({ r: 1.0, h: 1.14, edge: 1 }, { r: 1.018, h: 0.3, edge: 1 }, { r: 1.008, h: -0.75, edge: 2 }, { r: 0, h: -0.95, edge: 2 })
  const nv = rows.length - 1

  const maxSpan = Math.max(0.05, Math.min(t0 - 0.04, 0.96 - t0) / 1.38)
  const safeSpanT = Math.min(spanT, maxSpan)
  const sample = (phi, r, hK) => {
    const er = edgeR(phi), rt = clamp(t0 + Math.cos(phi) * safeSpanT * r * er, 0.03, 0.97)
    const ra = a0 + Math.sin(phi) * spanA * r * er
    const s = host.surf(rt, ra)
    const vn = veinVal(rt, ra, clamp(r))
    const wrinkle = 0.24 * Math.sin(r * zones * Math.PI + fbm(rt * 7, ra * 2.5, seed, 2) * 2.6) * smooth(0.1, 0.94, r)
    const lift = thickness * (hK * (0.76 + 0.22 * (1 - clamp(r) * 0.35) + wrinkle) + (hK > 0 ? vn * 0.92 : 0))
    return { p: mad(s.p, s.n, lift), s, vn, r: clamp(r), rt, ra }
  }

  m.at()
  surface(m, nu, nv, (u, v) => {
    const q = rows[Math.round(v * nv)], p = sample(u * TAU, q.r, q.h).p
    return [p[0], Math.max(H * 0.004, p[1]), p[2]]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = rows[Math.round(v * nv)], phi = u * TAU, info = sample(phi, q.r, q.h)
      const band = 0.5 + 0.5 * Math.sin(q.r * zones * Math.PI + fbm(info.rt * 8 + seed, info.ra * 2.6, 0, 2) * 2.6)
      const rim = smooth(0.86, 1, q.r)
      const baseC = mixc(C.rind(clamp(0.08 + q.r * 0.54 + band * 0.28)), C.margin, rim * 0.72)
      const col = mixc(baseC, pal.glow, info.vn * 0.45)
      m.root(centre, UP, false).bind(0, 0).flex(0)
      m.skin(0.24 + rim * 0.26 + info.vn * 0.28, 0.14 + info.vn * 0.45, 0.08)
      m.ink(ctx.mark(col, p, q.r), 0.56 + 0.42 * smooth(0.1, 0.96, q.r))
      m.glow(rim > 0.7 ? pal.glow2 : pal.glow, clamp(info.vn * 0.84 + (q.edge === 1 ? 0.36 : rim * 0.16)) * lit)
    },
  })

  // Sparse clustered tiny odontioid papillae and round glossy exudate dew-beads (never spiky teeth!).
  const nW = ctx.count(warts), nubProf = rooted(PROFILES.nub, 0.35), beadProf = rooted(PROFILES.bead, 0.3)
  for (let i = 0; i < nW; i++) {
    const q = Math.sqrt((i + 0.4) / nW) * 0.76, phi = i * GOLDEN + seed
    const cl = noise(Math.cos(phi) * 2.4 + seed, Math.sin(phi) * 2.4, q * 3.8)
    if (cl < 0.1) continue
    const info = sample(phi, q, 0.92), sz = thickness * rng.range(0.42, 0.86)
    if (info.p[1] < H * 0.025) continue
    const bleed = i % 4 === 0
    turned(m, mad(info.p, info.s.n, -sz * 0.3), info.s.n, sz * (bleed ? 0.72 : 0.88), bleed ? beadProf : nubProf, {
      sides: 5,
      paint: v => {
        m.root(centre, UP, false).bind(0, 0).flex(0)
        m.skin(bleed ? 0.82 : 0.36, bleed ? 1 : 0.32).ink(bleed ? pal.tip : C.wart(0.2 + v * 0.72), 0.62 + 0.38 * v)
        m.glow(pal.glow2, (bleed ? 0.62 : v * v * 0.24) * lit)
      },
    })
  }

  // Thin, concentrically zoned effused-reflexed parchment ruffles peeling horizontally outward from the upper/lateral crust border!
  if (lipReach > H * 0.015) {
    const nCurtains = lipReach > H * 0.085 ? 2 : 1
    for (let ci = 0; ci < nCurtains; ci++) {
      const arcCenter = (ci === 0 ? 0 : Math.PI * 0.75 * lipSide) + rng.range(-0.35, 0.35)
      const arcHalf = rng.range(0.65, 1.08) * (ci === 0 ? 1 : 0.72), uSteps = ctx.k(26, 12), vSteps = ctx.k(8, 4)
      const waves = rng.int(5, 8), reachK = lipReach * (ci === 0 ? 1 : 0.68)
      const lipAt = (u, v) => {
        const phi = arcCenter + (u - 0.5) * 2 * arcHalf
        const base = sample(phi, 0.94, 0.92), s = base.s
        const env = Math.sin(Math.PI * u) ** 0.68
        const reach = reachK * env
        // Step cleanly horizontally outward like Stereum ostrea / oak curtain crust, with gentle scalloped ripples!
        const horiz = safeDir([s.n[0], 0.14 * lipSide, s.n[2]], s.n)
        const outD = safeDir(add(mul(s.n, 0.55), mul(horiz, 0.65)))
        const ruffle = reach * 0.16 * Math.sin(u * waves * Math.PI + seed + ci * 2) * (v ** 1.35)
        const archY = reach * (0.16 * v - 0.18 * v * v) * (lipSide < 0 ? -1 : 1)
        const p = add(
          mad(base.p, s.n, -thickness * 0.28 * (1 - v)),
          add(mul(outD, reach * v), [0, archY + ruffle * 0.85, 0]),
        )
        return { p: [p[0], Math.max(H * 0.012, p[1]), p[2]], env, u, v, phi }
      }
      surface(m, uSteps, vSteps, (u, v) => lipAt(u, v).p, {
        thin: true,
        paint: (u, v, p) => {
          const band = 0.5 + 0.5 * Math.sin(v * 22 + u * 3.5 + seed), hem = smooth(0.82, 1, v)
          const c = mixc(C.rind(clamp(0.14 + v * 0.62 + band * 0.26)), C.margin, hem * 0.86)
          m.root(centre, UP, false).bind(0, 0).flex(reachK * 0.14, v, phase + u * 0.3)
          m.skin(0.56, 0.34, 0.12).ink(ctx.mark(c, p, v), 0.58 + 0.42 * v)
          m.glow(hem > 0.62 ? pal.glow2 : pal.glow, (hem * 0.54 + band * 0.14 * v) * lit)
        },
      })
    }
  }
  m.at()
}

export function buildRindveil(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ underside: 3, slab: 2.8, fallen: 2.8, cradle: 2.2 }))
  const a0 = rng.range(0, TAU), patches = Math.round(clamp(g.patches ?? 6, 4, 9))
  const curtain = clamp(g.curtain ?? 0.11, 0.05, 0.18), warts = Math.round(clamp(g.warts ?? 22, 8, 42))
  const seed = rng.range(1, 80), spread = clamp(g.spread ?? 0.6, 0.2, 1)

  if (plan === 'slab') {
    // Curved hollowed weathered bark-shell encrusted in coalescing painted velvet maps & tiered parchment ruffles!
    const r = H * mix(0.2, 0.27, spread), centre = [0, 0, 0]
    const lean = [Math.cos(a0) * H * 0.14, 0, Math.sin(a0) * H * 0.14]
    const pts = curve([[0, 0, 0], [lean[0] * 0.38, H * 0.34, lean[2] * 0.38], [lean[0] * 0.86, H * 0.72, lean[2] * 0.86], [lean[0], H * 0.96, lean[2]]], ctx.k(24, 10))
    const slab = woodLimb(ctx, m, pts, t => r * mix(1.06, 0.68, t ** 0.85) * (1 + 0.18 * Math.exp(-t * 10)), { centre, seed, sides: 30, steps: 26, flat: 0.28, curveArc: 0.56, capStart: 'flat', capEnd: 'broken', veinGlow: 0.2 })
    groundRoots(ctx, m, foot(r * 0.85), { wood: true })
    const nP = Math.max(5, patches)
    for (let i = 0; i < nP; i++) {
      const t = mix(0.14, 0.84, (i + 0.45) / nP) + rng.range(-0.04, 0.04)
      const ang = (i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + rng.range(-0.48, 0.48)
      crustPatch(ctx, m, slab, t, ang, rng.range(0.2, 0.3), rng.range(0.95, 1.48), {
        centre, thickness: H * rng.range(0.0065, 0.011), warts: Math.round(warts * 0.72),
        lipReach: i % 2 === 0 ? H * curtain * rng.range(0.75, 1.2) : H * curtain * 0.42, lipSide: 1,
        zones: rng.int(7, 11), seed: seed + i * 7.3, phase: i / nP,
      })
    }
    return
  }

  if (plan === 'fallen') {
    // Tilted cleft fallen log propped up on a curved gnarled dead root-knee with sweeping confluent crust blankets!
    const dir = [Math.cos(a0), 0, Math.sin(a0)], side = [-dir[2], 0, dir[0]]
    const r = H * 0.18, L = H * mix(1.22, 1.62, spread), centre = [0, 0, 0]
    const pts = curve([
      mad([0, r * 0.82, 0], dir, -L * 0.48),
      mad([0, H * 0.34, 0], dir, -L * 0.1),
      mad([0, H * 0.58, 0], dir, L * 0.24),
      mad([0, H * 0.74, 0], dir, L * 0.52),
    ], ctx.k(24, 10))
    const log = woodLimb(ctx, m, pts, t => r * mix(1.1, 0.68, t), { centre, seed, veinGlow: 0.22, capStart: 'round', capEnd: 'broken' })
    const prop = log.surf(0.6, Math.PI)
    const kneeFoot = add([prop.p[0], 0, prop.p[2]], add(mul(side, r * 1.15), mul(dir, r * 0.35)))
    const kneeMid = add(lerp(kneeFoot, prop.f.o, 0.55), mul(side, r * 0.45))
    woodLimb(ctx, m, curve([kneeFoot, kneeMid, prop.f.o], 10), t => r * mix(0.46, 0.26, t) * (1 + 0.4 * Math.exp(-t * 10)), { centre, seed: seed + 13, sides: 10, steps: 10, capStart: 'flat', capEnd: 'round' })
    groundRoots(ctx, m, foot(r * 0.9, kneeFoot), { label: 'proproots', share: 0.5, wood: true })
    for (let i = 0; i < patches; i++) {
      const t = mix(0.14, 0.86, (i + 0.5) / patches)
      const ang = (i % 2 === 0 ? 0.55 : -0.85) + rng.range(-0.45, 0.45)
      crustPatch(ctx, m, log, t, ang, rng.range(0.2, 0.32), rng.range(1.1, 1.65), {
        centre, thickness: H * rng.range(0.0065, 0.011), warts: Math.round(warts * 0.72),
        lipReach: H * curtain * rng.range(0.68, 1.12), lipSide: 1,
        zones: rng.int(6, 10), seed: seed + i * 6.7, phase: i / patches,
      })
    }
    return
  }

  if (plan === 'cradle') {
    // Asymmetric twin leaning weathered snag & fork blanketed in creeping painted crusts and horizontal parchment tiers.
    const side = [Math.cos(a0), 0, Math.sin(a0)], r = H * 0.135, centre = [0, 0, 0]
    const trunks = [-1, 1].map((s, idx) => {
      const h = H * (idx === 0 ? 0.98 : rng.range(0.56, 0.7))
      const outK = idx === 0 ? 0.95 : 1.75
      const pts = curve([
        [side[0] * s * r * 0.3, 0, side[2] * s * r * 0.3],
        [side[0] * s * r * outK * 0.85, h * 0.4, side[2] * s * r * outK * 0.85],
        [side[0] * s * r * outK * 1.35, h * 0.76, side[2] * s * r * outK * 1.35],
        [side[0] * s * r * outK * 1.5, h, side[2] * s * r * outK * 1.5],
      ], ctx.k(20, 9))
      return woodLimb(ctx, m, pts, t => r * (idx === 0 ? 1.15 : 0.9) * mix(1.12, 0.5, t), { centre, seed: seed + idx * 19, sides: 20, steps: 20, capStart: 'flat', capEnd: 'broken', veinGlow: 0.22 })
    })
    groundRoots(ctx, m, foot(r * 1.5), { wood: true })
    for (let i = 0; i < patches; i++) {
      const host = trunks[i % 2], t = mix(0.18, 0.82, Math.floor(i / 2) / Math.max(1, Math.ceil(patches / 2) - 1))
      const ang = a0 + (i % 2 ? 0.75 : -0.75) + rng.range(-0.5, 0.5)
      crustPatch(ctx, m, host, t, ang, rng.range(0.22, 0.32), rng.range(1.1, 1.65), {
        centre, thickness: H * rng.range(0.0065, 0.011), warts: Math.round(warts * 0.72),
        lipReach: H * curtain * rng.range(0.68, 1.12), lipSide: 1,
        zones: rng.int(6, 10), seed: seed + i * 8.1, phase: i / patches,
      })
    }
    return
  }

  // Default plan 'underside': sweeping diagonal arched dead bough painted along its belly & flanks in glowing crust!
  const dir = [Math.cos(a0), 0, Math.sin(a0)], side = [-dir[2], 0, dir[0]]
  const span = H * mix(0.55, 0.76, spread), w = H * 0.13, centre = [-dir[0] * span * 0.55, 0, -dir[2] * span * 0.55]
  const pts = curve([
    mad([0, 0, 0], dir, -span * 0.85),
    add(mul(dir, -span * 0.65), [0, H * 0.42, 0]),
    add(mul(dir, -span * 0.08), add([0, H * 0.84, 0], mul(side, H * 0.07))),
    add(mul(dir, span * 0.55), add([0, H * 0.88, 0], mul(side, -H * 0.05))),
    add(mul(dir, span * 0.95), [0, H * 0.72, 0]),
  ], ctx.k(28, 12))
  const limb = woodLimb(ctx, m, pts, t => w * mix(1.22, 0.5, t ** 0.85) * (1 + 0.5 * Math.exp(-t * 14)), { centre, seed, sides: 24, steps: 26, capStart: 'flat', capEnd: 'broken', veinGlow: 0.22 })
  groundRoots(ctx, m, foot(w * 1.4, pts[0]), { wood: true })
  for (let i = 0; i < patches; i++) {
    const t = mix(0.18, 0.88, (i + 0.5) / patches)
    const f = limb.at(t)
    const downA = Math.atan2(dot([0, -1, 0], f.z), dot([0, -1, 0], f.x))
    const ang = downA + (i % 2 ? 0.62 : -0.62) + rng.range(-0.32, 0.32)
    crustPatch(ctx, m, limb, t, ang, rng.range(0.19, 0.3), rng.range(1.15, 1.7), {
      centre, thickness: H * rng.range(0.0068, 0.011), warts: Math.round(warts * 0.78),
      lipReach: H * curtain * rng.range(0.75, 1.25), lipSide: -1,
      zones: rng.int(6, 10), seed: seed + i * 7.9, phase: i / patches,
    })
  }
}

// ============================================================================
// 3. GALLSTARS — Rusts and smut fungi (rusts-smuts)
//    Dark pitted woody cedar-apple rust galls exploding with plump fluted
//    translucent gelatinous spore-horns, and clustered glossy silvery-slate
//    corn-smut tumours splitting open with blazing spore-fissures.
//    All pieces project onto their host stem spine (part = 0) for zero slip!
// ============================================================================

const rustColours = ctx => ctx.once('gf-rust-col', r => {
  const p = ctx.pal, W = woodColours(ctx)
  return {
    gall: ramp([tint(W.bark(0.12), 0.65), tint(W.bark(0.42), 0.82), W.bark(0.84)]),
    horn: ramp([tune(p.disc, -0.06, 1.42), p.disc, p.rim, p.tip]),
    smut: ramp([tune(p.base, 0.14, 0.42), tune(p.rim, -0.18, 0.46), tune(p.thread, -0.06, 0.36)]),
    crack: ramp([tint(p.base, 0.12), tune(p.throat, -0.08, 1.35), p.glow2]),
    husk: ramp([W.bark(0.55), W.bare(0.55), W.bare(0.92)]),
  }
})

/**
 * One plump, undulating fluted gelatinous telial spore-horn bursting out of a gall dimple or split tumour,
 * with a glowing braided inner spore-canal. Uses part = 0 anchored to `baseRoot` and `smooth(0.22, 1, arcT)`
 * so the horn root and collar stay 100% welded with zero slip under breathing, throbbing, beating, and swaying!
 */
function telialHorn(ctx, m, exitP, dir, L, r0, {
  curl = 0.8, baseRoot = exitP, bindFlex = 0.16, bindPhase = 0.1, phase = 0, seed = 1,
} = {}) {
  const { rng, pal } = ctx, C = rustColours(ctx), lit = ctx.lit
  const d0 = safeDir(dir), side1 = perp(d0), side2 = cross(d0, side1)
  const ph1 = rng.range(0, TAU), ph2 = rng.range(0, TAU)
  const steps = ctx.k(11, 6), pts = [mad(exitP, d0, -r0 * 0.55), exitP]
  let p = exitP, d = d0
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const w1 = Math.sin(t * 5.0 + ph1) * curl * 0.44
    const w2 = Math.cos(t * 4.2 + ph2) * curl * 0.34
    d = safeDir(add(d, add(mul(side1, w1 / steps * 3.0), add(mul(side2, w2 / steps * 3.0), [0, -0.32 * t / steps * 2.4, 0]))))
    p = mad(p, d, L / steps)
    pts.push(p)
  }
  const clean = cleanPath(pts), sway = L * 0.15
  const corePts = clean.slice(0, Math.max(3, clean.length - 1))
  const coreScale = (corePts.length - 1) / Math.max(1, clean.length - 1)
  // Stay completely locked (`along = 0`) through the buried base and peridial collar lip!
  const hornAlong = t => smooth(0.22, 1, t)

  // Inner glowing braided spore-canal (watertight solidTube carrying the crisp bioluminescent spine at night).
  m.at()
  solidTube(m, corePts, {
    keepRoot: true, sides: 4, cap: 'point',
    radius: t => r0 * 0.36 * (1 - t * 0.65) * (1 + 0.24 * Math.sin(t * 22 + seed)),
    paint: t => {
      const s = t * coreScale
      m.anchor(baseRoot, UP); m.part = 0
      m.bind(bindFlex, bindPhase).flex(sway, hornAlong(s), phase)
      m.skin(0.78, 0.88).ink(pal.tip, 0.92).glow(s > 0.55 ? pal.glow2 : pal.glow, (0.58 + 0.42 * s) * lit)
    },
  })

  // Plump wet fluted translucent gelatinous outer spore-horn (crisp glossy jelly; only tips & subtle inner core glow!).
  glassTube(m, clean, {
    keepRoot: true, sides: ctx.sides(8), cap: 'point', twist: rng.range(-1.8, 1.8),
    radius: t => r0 * 1.24 * (1.16 - t * 0.88) * (1 + 0.24 * Math.exp(-t * 14) + 0.11 * Math.sin(t * 17 + seed)),
    section: a => 1 + 0.16 * Math.cos(a * 5),
    paint: (t, a) => {
      const flute = 0.5 + 0.5 * Math.cos(a * 5)
      m.anchor(baseRoot, UP); m.part = 0
      m.bind(bindFlex, bindPhase).flex(sway, hornAlong(t), phase)
      m.skin(mix(0.58, 0.84, t), 1, 0.18)
      m.ink(C.horn(clamp(0.14 + t * 0.72 + flute * 0.14)), 0.76 + 0.24 * t)
      m.glow(t > 0.65 ? pal.glow2 : pal.glow, (0.05 + smooth(0.56, 1, t) * 0.42) * lit)
    },
  })
  m.at()
}

/**
 * Dark, gnarled, golf-ball-pitted woody cedar-apple rust gall erupting through flared peridial collars into
 * plump curling translucent gelatinous spore-horns. Welds directly onto `hostPaths` via `attachStem` for zero slip!
 */
function rustGall(ctx, m, center, R, hostPaths, {
  horns = 20, hornLen = 2.6, curl = 0.8, seed = 1, skipDir = null,
} = {}) {
  const { rng, pal, height: H } = ctx, C = rustColours(ctx), lit = ctx.lit
  const nH = Math.max(8, ctx.count(horns)), exits = []
  for (let i = 0; i < nH; i++) {
    const y = 1 - (i + 0.5) / nH * 1.82, rr = Math.sqrt(Math.max(0.001, 1 - y * y)), a = i * GOLDEN + seed
    const d = safeDir([Math.cos(a) * rr, y, Math.sin(a) * rr])
    if (skipDir && dot(d, skipDir) > 0.74) continue
    if (exits.some(e => dot(e.d, d) > 0.85)) continue
    exits.push({ d, r: R * rng.range(0.15, 0.22), ph: (i * 0.29 + seed) % 1 })
  }

  const nu = ctx.k(30, 14), nv = ctx.k(18, 9)
  const radAt = d => {
    let r = 1 + 0.085 * fbm(d[0] * 2.8 + seed, d[1] * 2.8, d[2] * 2.8, 3)
    for (const e of exits) {
      const al = dot(d, e.d)
      if (al > 0.85) r -= smooth(0.85, 0.99, al) * 0.22
    }
    return R * r
  }

  // Dark gnarled woody gall sphere + peridial collars welded to hostPaths (exact pole collapse for watertight mesh!).
  const gallFrom = m.n
  m.at()
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = (v === 0 || v === 1) ? 0 : Math.sin(b)
    const d = [Math.cos(a) * sb, -Math.cos(b), Math.sin(a) * sb], rr = radAt(d)
    const p = mad(center, d, rr)
    return [p[0], Math.max(H * 0.008, p[1]), p[2]]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const d = safeDir(sub(p, center)), n = fbm(d[0] * 4 + seed, d[1] * 4, d[2] * 4, 2)
      let pit = 0
      for (const e of exits) pit = Math.max(pit, smooth(0.88, 0.995, dot(d, e.d)))
      const col = mixc(C.gall(clamp(0.14 + (n + 0.5) * 0.65)), C.horn(0.32), pit * 0.72)
      m.flex(0).skin(0.1 + pit * 0.26, 0.16 + pit * 0.35)
      m.ink(col, 0.38 + 0.54 * smooth(-0.7, 0.6, d[1]) * (1 - pit * 0.42))
      m.glow(pal.glow, pit * 0.54 * lit)
    },
  })

  const cupProf = [[0, -0.35], [0.95, -0.2], [1.18, 0.24], [1.3, 0.62], [0.94, 0.66], [0.74, 0.24], [0, 0.1]]
  const hornSeats = []
  for (let i = 0; i < exits.length; i++) {
    const e = exits[i], rr = radAt(e.d), seat = mad(center, e.d, rr * 0.96)
    if (seat[1] < H * 0.02) continue
    turned(m, seat, e.d, e.r * 0.88, cupProf, {
      sides: 6, section: t => 1 + 0.18 * Math.cos(t * 5),
      paint: v => {
        m.flex(0).skin(0.24, 0.28).ink(C.gall(0.38 + v * 0.54), 0.55 + 0.45 * v).glow(pal.glow, v * 0.34 * lit)
      },
    })
    hornSeats.push({ e, seat, i })
  }
  attachStem(m, gallFrom, hostPaths)

  // Every gelatinous horn inherits the EXACT host stem pivot & flex of its collar seat!
  for (const { e, seat, i } of hornSeats) {
    const hit = nearestOnPaths(seat, hostPaths)
    const L = R * hornLen * rng.range(0.7, 1.26)
    telialHorn(ctx, m, seat, e.d, L, e.r * 0.8, {
      curl, baseRoot: hit.p, bindFlex: hit.flex, bindPhase: hit.phase, phase: e.ph, seed: seed + i * 3.1,
    })
  }
}

/**
 * Clustered glossy silvery-slate corn-smut tumours (Ustilago maydis) bulging in a tapering ear along a host stalk,
 * framed by long ribbed dry papery husks and splitting along dark-soot blazing spore fissures.
 * Every tumour and husk projects onto `hostPaths` for zero slip!
 */
function smutCob(ctx, m, pts, t0, t1, rHost, hostPaths, {
  tumours = 18, tongues = 4, seed = 1,
} = {}) {
  const { rng, pal, height: H } = ctx, C = rustColours(ctx), lit = ctx.lit
  const fs = frames(cleanPath(pts)), N = fs.length - 1
  const atF = t => fs[Math.min(N, Math.max(0, Math.round(clamp(t) * N)))]

  // Tall torn papery ribbed host husks cradling the lower third of the mutated smut cob and flaring gracefully outward.
  const nHusk = rng.int(5, 7), baseF = atF(t0)
  const huskFrom = m.n
  for (let i = 0; i < nHusk; i++) {
    const a = i / nHusk * TAU + seed + rng.range(-0.18, 0.18)
    const out = safeDir(add(mul(baseF.x, Math.cos(a)), mul(baseF.z, Math.sin(a))))
    const side = safeDir(cross(baseF.y, out))
    const L = rHost * rng.range(6.4, 9.2), W = rHost * rng.range(1.25, 1.85)
    m.at()
    surface(m, 6, ctx.k(10, 5), (u, v) => {
      const s = u * 2 - 1, wv = W * Math.sin(Math.PI * clamp(0.06 + v * 0.94)) ** 0.65
      const cup = (1 - s * s) * W * 0.24 * (1 - v * 0.45)
      const peel = L * (0.22 * v + 0.92 * v * v) * 0.68
      const rise = L * v * (1.08 - 0.5 * v)
      const p = add(baseF.o, add(mul(out, rHost * 0.88 + peel - cup), add(mul(baseF.y, rise), mul(side, s * wv))))
      return [p[0], Math.max(H * 0.008, p[1]), p[2]]
    }, {
      thin: true,
      paint: (u, v) => {
        const rib = 0.5 + 0.5 * Math.cos((u - 0.5) * 18)
        m.flex(L * 0.09, smooth(0.45, 1, v), i / nHusk)
        m.skin(0.24, 0.14).ink(C.husk(clamp(0.18 + v * 0.68 + rib * 0.12)), 0.52 + 0.48 * v).glow()
      },
    })
  }
  attachStem(m, huskFrom, hostPaths)

  // Crowded bloated glossy smut-blister kernels tapering cleanly like a swollen mutated grain cob!
  const nT = Math.max(9, ctx.count(tumours)), splitCrests = []
  const tumFrom = m.n
  for (let i = 0; i < nT; i++) {
    const u = i / Math.max(1, nT - 1), t = mix(t0 + 0.05, t1, u)
    const f = atF(t), a = i * GOLDEN + seed
    const out = safeDir(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))))
    const tilt = safeDir(add(out, mul(f.y, rng.range(-0.08, 0.42))))
    const env = Math.sin(Math.PI * clamp(u * 0.86 + 0.08)) ** 0.6
    const r = rHost * rng.range(1.15, 1.98) * (0.62 + 0.52 * env)
    const seat = mad(f.o, out, rHost * 0.52), split = i % 2 === 0
    const stretch = 1.18 + 0.22 * (i % 2)
    const nu = ctx.k(18, 9), nv = ctx.k(12, 6), bf = safeFrame(seat, tilt)
    m.at(bf, r)
    surface(m, nu, nv, (uu, vv) => {
      const ang = uu * TAU, b = vv * Math.PI, sb = (vv === 0 || vv === 1) ? 0 : Math.sin(b)
      // Taper cleft cleanly to 0 before both poles so every split smut tumour stays 100% watertight!
      const cleftEnv = smooth(0.26, 0.54, vv) * smooth(1, 0.82, vv)
      const cleft = split ? Math.exp(-((Math.sin(ang) * 4.2) ** 2)) * cleftEnv * 0.34 : 0
      const k = 1 - cleft + 0.07 * Math.sin(ang * 3 + i) * sb + 0.05 * Math.cos(b * 3 + seed) * sb
      return [Math.cos(ang) * sb * k, (1 - Math.cos(b)) * 0.82 * stretch * k - 0.16, Math.sin(ang) * sb * k]
    }, {
      loop: true,
      paint: (uu, vv, p) => {
        const ang = uu * TAU, wp = m.world(p)
        const cleftEnv = smooth(0.26, 0.54, vv) * smooth(1, 0.84, vv)
        const crack = split ? cleftEnv * Math.exp(-((Math.sin(ang) * 4.8) ** 2)) : 0
        const lip = split ? cleftEnv * Math.exp(-(((Math.abs(Math.sin(ang)) - 0.22) * 7.2) ** 2)) : 0
        const skinC = mixc(C.smut(clamp(0.16 + vv * 0.68)), C.crack(0.12 + crack * 0.84), clamp(crack * 0.96 + lip * 0.45))
        m.flex(0).skin(0.34 + crack * 0.44, 0.96 - crack * 0.55, 0.48 * (1 - crack))
        m.ink(ctx.mark(skinC, wp, vv), 0.54 + 0.46 * vv * (1 - crack * 0.52))
        m.glow(crack > 0.35 ? pal.glow2 : pal.glow, clamp(crack * 0.9 + lip * 0.22) * lit)
      },
    })
    m.at()
    // Record the outer flank of split tumours so plump spore-curls erupt gracefully out of the split seam.
    if (split && u > 0.2 && u < 0.84) {
      const apex = mad(seat, tilt, r * (1.28 * stretch - 0.16))
      splitCrests.push({ apex, dir: safeDir(add(tilt, [0, 0.38, 0])), i })
    }
  }
  attachStem(m, tumFrom, hostPaths)

  // Soft curling translucent spore-ribbons erupting organically out of split smut seams!
  const nH = Math.min(splitCrests.length, Math.max(2, ctx.count(tongues)))
  for (let k = 0; k < nH; k++) {
    const s = splitCrests[Math.floor(k * splitCrests.length / nH)]
    const hit = nearestOnPaths(s.apex, hostPaths)
    telialHorn(ctx, m, s.apex, s.dir, rHost * rng.range(1.9, 3.0), rHost * 0.36, {
      curl: 1.15, baseRoot: hit.p, bindFlex: hit.flex, bindPhase: hit.phase, phase: (k / nH + 0.25) % 1, seed: seed + k * 5,
    })
  }
}

export function buildGallstar(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cedarstar: 3.4, smutcob: 2.6, crown: 2.5, witchesbroom: 2.2 }))
  const a0 = rng.range(0, TAU), horns = Math.round(clamp(g.horns ?? 20, 10, 32))
  const hornLen = clamp(g.hornLen ?? 2.6, 1.5, 3.6), spread = clamp(g.spread ?? 0.6, 0.2, 1)
  const seed = rng.range(1, 80)

  if (plan === 'smutcob') {
    const nSt = rng.int(2, 3), r0 = H * 0.048
    groundRoots(ctx, m, foot(r0 * 2.2), { wood: true })
    myceliumPad(ctx, m, [0, 0, 0], r0 * 2.2, { cords: 5, reach: 1.6, glow: 0.24, dark: 0.55, seed })
    for (let i = 0; i < nSt; i++) {
      const a = a0 + i * 2.25 + rng.range(-0.22, 0.22), sc = i === 0 ? 1 : mix(0.76, 0.54, i / nSt)
      const h = H * sc * 0.88, off = i === 0 ? 0 : H * 0.12 * (0.6 + spread * 0.5)
      const base = [Math.cos(a) * off, 0, Math.sin(a) * off]
      const sp = growCurve(rng, base, safeDir([Math.cos(a) * (0.2 + i * 0.24), 1, Math.sin(a) * (0.2 + i * 0.24)]), h, { goal: safeDir([Math.cos(a) * 0.18, 1, Math.sin(a) * 0.18]), pull: 1.4, wander: 0.22, steps: ctx.k(16, 8) })
      const fl = 0.2 * sc, flexAt = t => t * fl, ph = i / nSt
      const host = woodLimb(ctx, m, sp.pts, t => r0 * sc * mix(1.25, 0.7, t), { seed: seed + i * 11, sides: 12, steps: 14, flexAt, phase: ph, capStart: 'flat', capEnd: 'round' })
      smutCob(ctx, m, host.pts, 0.3, 0.92, r0 * sc, [{ pts: host.pts, flexAt, phase: ph }], {
        tumours: Math.round(18 * sc), tongues: Math.round(4 * sc), seed: seed + i * 17,
      })
    }
    return
  }

  if (plan === 'witchesbroom') {
    const r0 = H * 0.068, knotP = [Math.cos(a0) * H * 0.05, H * 0.34, Math.sin(a0) * H * 0.05]
    const trunkPts = curve([[0, 0, 0], [knotP[0] * 0.4, H * 0.16, knotP[2] * 0.4], knotP], ctx.k(12, 6))
    const trunkFlex = t => t * 0.1
    const trunk = woodLimb(ctx, m, trunkPts, t => r0 * mix(1.3, 1.05, t) * (1 + 0.36 * smooth(0.72, 1, t)), { seed, sides: 14, steps: 12, flexAt: trunkFlex, phase: 0.1, capStart: 'flat', capEnd: 'round' })
    groundRoots(ctx, m, foot(r0 * 1.8), { wood: true })

    // Dense contorted broom of 10-13 gnarled twigs erupting upward from the swollen canker-knot (outer twigs reach above galls!).
    const twigs = rng.int(10, 13), allPaths = [{ pts: trunk.pts, flexAt: trunkFlex, phase: 0.1 }], twigData = []
    for (let i = 0; i < twigs; i++) {
      const q = Math.sqrt((i + 0.3) / twigs), a = a0 + i * GOLDEN
      const dir = safeDir([Math.cos(a) * mix(0.22, 0.96 * spread, q), 1, Math.sin(a) * mix(0.22, 0.96 * spread, q)])
      const L = H * (i >= twigs - 3 ? rng.range(0.62, 0.78) : mix(0.62, 0.36, q) * rng.range(0.84, 1.14))
      const sp = growCurve(rng, knotP, dir, L, { goal: safeDir([Math.cos(a) * 0.34, 1, Math.sin(a) * 0.34]), pull: 1.5, wander: 0.62, steps: ctx.k(11, 6), floor: H * 0.08 })
      const tFlex = t => 0.1 + t * 0.22
      const limb = woodLimb(ctx, m, sp.pts, t => r0 * mix(0.42, 0.12, t), { seed: seed + i * 7, sides: 8, steps: 10, flexAt: tFlex, phase: 0.1, capStart: 'flat', capEnd: 'round' })
      const seg = { pts: limb.pts, flexAt: tFlex, phase: 0.1 }
      allPaths.push(seg); twigData.push({ limb, seg, i })
    }
    rustGall(ctx, m, knotP, r0 * 1.48, allPaths, { horns: Math.round(horns * 0.55), hornLen: hornLen * 0.78, curl: 0.85, seed, skipDir: [0, -1, 0] })
    for (const { limb, seg, i } of twigData) {
      if (i < 3) {
        const tG = rng.range(0.54, 0.8), gP = atPath(limb.pts, tG).p
        rustGall(ctx, m, gP, H * mix(0.1, 0.072, i / 3), [seg], { horns: Math.round(horns * 0.55), hornLen: hornLen * 0.86, curl: 0.9, seed: seed + i * 13 })
      } else {
        const tH = rng.range(0.45, 0.82), at = atPath(limb.pts, tH), hit = nearestOnPaths(at.p, [seg])
        telialHorn(ctx, m, at.p, safeDir(add(perp(at.d), [0, 0.35, 0])), H * rng.range(0.1, 0.17), r0 * 0.24, {
          curl: 0.92, baseRoot: hit.p, bindFlex: hit.flex, bindPhase: hit.phase, phase: i / twigs, seed: seed + i,
        })
      }
    }
    return
  }

  if (plan === 'crown') {
    // Monumental hybrid split gall-crown perched on a twisted stem: smut cob below, woody neck, blazing rust star above!
    const r0 = H * 0.06
    const sp = growCurve(rng, [0, 0, 0], safeDir([Math.cos(a0) * 0.22, 1, Math.sin(a0) * 0.22]), H * 0.62, { goal: UP, pull: 1.3, wander: 0.26, steps: ctx.k(16, 8) })
    const flexAt = t => t * 0.16
    const stem = woodLimb(ctx, m, sp.pts, t => r0 * mix(1.32, 0.9, t) * (1 + 0.48 * Math.exp(-t * 12)), { seed, sides: 14, steps: 14, flexAt, phase: 0.1, capStart: 'flat', capEnd: 'round' })
    const hostPaths = [{ pts: stem.pts, flexAt, phase: 0.1 }]
    groundRoots(ctx, m, foot(r0 * 1.9), { wood: true })
    smutCob(ctx, m, stem.pts, 0.22, 0.6, r0 * 0.95, hostPaths, { tumours: 13, tongues: 3, seed: seed + 4 })
    rustGall(ctx, m, sp.top, H * 0.155, hostPaths, { horns: Math.round(horns * 1.1), hornLen: hornLen * 1.05, curl: 0.84, seed, skipDir: [0, -1, 0] })
    return
  }

  // Default plan 'cedarstar': gnarled forked dark host branch bearing 3-4 explosive cedar-apple rust horn-stars!
  const r0 = H * 0.054
  const mainSp = growCurve(rng, [0, 0, 0], safeDir([Math.cos(a0) * 0.3, 1, Math.sin(a0) * 0.3]), H * 0.84, { goal: safeDir([Math.cos(a0) * 0.22, 1, Math.sin(a0) * 0.22]), pull: 1.1, wander: 0.38, steps: ctx.k(18, 9) })
  const mainFlex = t => t * 0.18
  const mainLimb = woodLimb(ctx, m, mainSp.pts, t => r0 * mix(1.36, 0.42, t) * (1 + 0.55 * Math.exp(-t * 14)), { seed, sides: 14, steps: 16, flexAt: mainFlex, phase: 0.1, capStart: 'flat', capEnd: 'broken' })
  const mainSeg = { pts: mainLimb.pts, flexAt: mainFlex, phase: 0.1 }
  groundRoots(ctx, m, foot(r0 * 1.8), { wood: true })

  const heroAt = atPath(mainLimb.pts, 0.72)
  rustGall(ctx, m, heroAt.p, H * 0.142, [mainSeg], { horns, hornLen, curl: 0.8, seed })

  const nSide = rng.int(2, 3)
  for (let i = 0; i < nSide; i++) {
    const t = mix(0.32, 0.66, i / Math.max(1, nSide - 1)), b = atPath(mainLimb.pts, t)
    const az = a0 + (i + 1) * 2.15 + rng.range(-0.24, 0.24)
    const dir = safeDir([Math.cos(az) * mix(0.7, 1.08, spread), rng.range(0.28, 0.72), Math.sin(az) * mix(0.7, 1.08, spread)])
    const L = H * rng.range(0.34, 0.52)
    const subSp = growCurve(rng, b.p, dir, L, { goal: safeDir([Math.cos(az) * 0.72, 0.5, Math.sin(az) * 0.72]), pull: 1.1, wander: 0.38, steps: ctx.k(10, 5), floor: H * 0.18 })
    const subFlex = u => t * 0.18 + u * 0.12
    const subLimb = woodLimb(ctx, m, subSp.pts, u => r0 * mix(0.54, 0.2, u), { seed: seed + (i + 1) * 13, sides: 9, steps: 9, flexAt: subFlex, phase: 0.1, capStart: 'flat', capEnd: 'broken' })
    const subSeg = { pts: subLimb.pts, flexAt: subFlex, phase: 0.1 }
    const tG = rng.range(0.58, 0.84), gP = atPath(subLimb.pts, tG).p
    rustGall(ctx, m, gP, H * mix(0.106, 0.076, i / nSide), [subSeg], {
      horns: Math.max(9, Math.round(horns * mix(0.68, 0.48, i / nSide))),
      hornLen: hornLen * rng.range(0.84, 1.05), curl: 0.86, seed: seed + (i + 1) * 19,
    })
  }
}
