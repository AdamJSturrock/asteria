// Phasearches: an overarching sky-vine hung with weighted seed-bobs on threads of harmonically graded lengths,
// swinging in and out of step in travelling waves and alternating braids.
import { add, clamp, cross, curve, dist, dot, frame, len, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, turned } from '../core/shapes.js'
import { leaf, leafShape } from './leaves.js'
import { ride } from './ride.js'
import { even, foot, groundedRoots, mixc, pathAt, sealedTube, segDist, SUNK, UP } from './starred.js'

/** Draw an arching woody sky-vine (stem, part = 0) plus a glowing companion tendril coiling round its bark. */
function drawVine(ctx, m, pts, r0, r1, f0, f1, { rootStart = true, rootEnd = false, seed = 0, ph = 0.15 } = {}) {
  const { pal, lit } = ctx
  const P = even(pts, Math.max(14, pts.length - 1)), fs = frames(P), at = pathAt(P)
  const flexAt = t => rootEnd ? f1 * Math.sin(t * Math.PI) : mix(f0, f1, t)
  m.at()
  sealedTube(m, fs, {
    keepRoot: true, sides: ctx.sides(12), cap: rootEnd ? 'none' : 'point',
    radius: t => {
      const base = mix(r0, r1, t ** 0.85)
      const fl0 = rootStart ? 1 + 0.9 * Math.exp(-t * 16) : 1
      const fl1 = rootEnd ? 1 + 0.85 * Math.exp(-(1 - t) * 16) : 1
      return base * fl0 * fl1 * (1 + 0.08 * Math.sin(t * 28 + seed))
    },
    section: (a, t) => 1 + 0.11 * Math.cos(a * 5 + t * 14 + seed),
    paint: (t, a, p) => {
      const f = flexAt(t), ridge = (0.5 + 0.5 * Math.cos(a * 5 + t * 14 + seed)) ** 4
      const c = mixc(pal.stemAt(clamp(0.08 + t * 0.72)), pal.rim, ridge * 0.16)
      m.root(at(t), UP, false).bind(f, ph).flex(0).skin(0.26, 0.45).ink(ctx.mark(c, p, t), (0.62 + 0.38 * (0.5 + 0.5 * Math.sin(a))) * ctx.ground(p)).glow(pal.glow, ridge * 0.16 * lit)
    },
  })

  // Slender bioluminescent companion vine coiling into the main arch bark (same pivot & flex -> zero slip).
  const coilPts = fs.map(fr => {
    const t = fr.t, a = seed + t * 18, base = mix(r0, r1, t ** 0.85)
    const fl0 = rootStart ? 1 + 0.65 * Math.exp(-t * 16) : 1
    const fl1 = rootEnd ? 1 + 0.65 * Math.exp(-(1 - t) * 16) : 1
    const r = base * fl0 * fl1 * 0.94
    return add(fr.o, add(mul(fr.x, Math.cos(a) * r), mul(fr.z, Math.sin(a) * r)))
  })
  sealedTube(m, coilPts, {
    keepRoot: true, sides: 5, cap: 'point',
    radius: t => mix(r0, r1, t) * 0.22 * smooth(0, 0.08, t) * (1 - 0.5 * t),
    paint: t => {
      const f = flexAt(t)
      m.root(at(t), UP, false).bind(f, ph).flex(0, t, ph).skin(0.65, 0.75).ink(pal.threadAt(0.2 + t * 0.7)).glow(pal.glow, (0.35 + 0.4 * Math.sin(t * Math.PI)) * lit)
    },
  })
  return { P, fs, at, flexAt }
}

/** Sparse sky-leaves seated cleanly on the upper bark of the arch, pointing upward clear of hanging threads. */
function spineLeaves(ctx, m, vine, r0, r1, lo, count, ph = 0.15) {
  const { rng, height: H } = ctx
  for (let i = 0; i < count; i++) {
    const t = mix(0.26, 0.9, (i + 0.4) / count)
    const idx = Math.min(vine.fs.length - 1, Math.round(t * (vine.fs.length - 1)))
    const fr = vine.fs[idx], rv = mix(r0, r1, t ** 0.85)
    const cr = cross(fr.y, UP), side = len(cr) > 0.1 ? norm(cr) : fr.x
    const sgn = i % 2 ? 1 : -1
    const dir = norm(add(mul(UP, 0.78), mul(side, sgn * rng.range(0.55, 0.95))))
    const zRaw = sub(fr.y, mul(dir, dot(fr.y, dir))), z = len(zRaw) > 0.1 ? norm(zRaw) : perp(dir), x = cross(dir, z)
    const o = add(fr.o, mul(dir, rv * 0.88)), L = H * rng.range(0.045, 0.075) * (1.05 - t * 0.25)
    m.at().bind(vine.flexAt(t), ph)
    leaf(ctx, m, { o, y: dir, z, x }, L, { ...lo, wide: Math.min(lo.wide, 0.42), curl: Math.min(lo.curl, 0.25) }, { phase: ph + i * 0.07, tone: 0.12 + t * 0.25, stalk: 0.02 })
  }
  m.at()
}

/** Draw one weighted seed-bob hanging along `dir` (pointing downward along its taut thread) from `top`. */
function drawBob(ctx, m, top, dir, Rb, kind, ph, idx) {
  const { pal, lit } = ctx
  const f = frame(top, dir), L = Rb * (kind === 'bell' ? 2.2 : 2.75)

  // Dressed woody calyx collar where the silk thread enters the bob's crown.
  m.at(f, Rb)
  turned(m, [0, -0.15, 0], UP, 0.38, [[0, -0.2], [0.55, 0], [1.05, 0.55], [0.85, 1.1], [0, 1.25]], {
    sides: ctx.sides(8),
    paint: v => m.skin(0.3, 0.55).ink(pal.stemAt(0.16 + v * 0.42), 0.7 + 0.3 * v).glow(pal.glow, v * 0.22 * lit),
  })

  if (kind === 'lantern') {
    // Glowing inner seed-kernel suspended inside a clear ribbed glass teardrop.
    sealedTube(m, [[0, 0.15, 0], [0, 0.7, 0], [0, 1.35, 0]], {
      keepRoot: true, sides: 4, cap: 'none', radius: () => 0.075,
      paint: t => m.skin(0.7, 0.85).ink(pal.threadAt(t)).glow(pal.glow, 0.55 * lit),
    })
    turned(m, [0, 0.95, 0], UP, 0.48, PROFILES.ball, {
      sides: ctx.sides(10),
      paint: v => m.skin(0.85, 0.98, 0.42).ink(pal.tip).glow(pal.glow2, (0.78 + 0.22 * v) * lit),
    })
    surface(m, ctx.k(24, 10), ctx.k(16, 8), (u, v) => {
      const a = u * TAU, prof = Math.sin(Math.PI * clamp(0.05 + v * 0.93)) ** 0.72 * (0.85 + 0.28 * Math.sin(v * Math.PI * 0.85))
      const r = prof * (1 + 0.06 * Math.cos(a * 6)) * smooth(0, 0.08, v) ** 0.5 * smooth(1, 0.92, v) ** 0.5
      return [Math.cos(a) * r, v * 2.55, Math.sin(a) * r]
    }, {
      loop: true, glass: true,
      paint: (u, v) => {
        const rib = Math.abs(Math.cos(u * TAU * 3)) ** 16
        m.skin(0.95 - rib * 0.35, 1, 0.38).ink(pal.discAt(clamp(0.35 + v * 0.55)), 1).glow(pal.glow, clamp(rib * 0.58 + smooth(0.85, 1, v) * 0.72) * lit)
      },
    })
  } else if (kind === 'bell') {
    // Fluted chime-bell opening downward with a luminous seed-clapper hanging inside.
    surface(m, ctx.k(26, 12), ctx.k(16, 8), (u, v) => {
      const a = u * TAU
      const bellR = mix(0.24, 1.02, v ** 0.78) * (1 + 0.16 * smooth(0.7, 1, v)) * (1 + 0.07 * Math.cos(a * 7) * v)
      const y = v * 2.15 + smooth(0.8, 1, v) * 0.12 * Math.cos(a * 7)
      return [Math.cos(a) * bellR, y, Math.sin(a) * bellR]
    }, {
      loop: true, thin: true,
      paint: (u, v, p) => {
        const rib = Math.abs(Math.cos(u * TAU * 3.5)) ** 12, rim = smooth(0.8, 1, v)
        const c = mixc(pal.backAt(clamp(0.22 + v * 0.6)), pal.rim, rim * 0.55 + rib * 0.22)
        m.skin(0.68, 0.78, 0.24).ink(ctx.mark(c, m.world(p), v), 0.65 + 0.35 * v).glow(rim > 0.5 ? pal.glow2 : pal.glow, clamp(rim * 0.82 + rib * 0.28) * lit)
      },
    })
    sealedTube(m, [[0, 0.15, 0], [0, 1.15, 0], [0, 2.05, 0]], {
      keepRoot: true, sides: 4, cap: 'none', radius: () => 0.065,
      paint: t => m.skin(0.75, 0.85).ink(pal.threadAt(t)).glow(pal.glow, 0.45 * lit),
    })
    turned(m, [0, 1.85, 0], UP, 0.36, SUNK.drop, {
      sides: ctx.sides(9),
      paint: v => m.skin(0.82, 0.98, 0.35).ink(pal.tip).glow(pal.glow2, (0.68 + 0.32 * v) * lit),
    })
  } else if (kind === 'spindle') {
    // Twisted helical plumb-top with rich colour travel, glowing spiral grooves, and a luminous tip drop.
    surface(m, ctx.k(24, 10), ctx.k(18, 8), (u, v) => {
      const a = u * TAU
      const prof = (v < 0.36 ? mix(0.22, 1.0, (v / 0.36) ** 0.7) : mix(1.0, 0.0, ((v - 0.36) / 0.64) ** 1.15)) * smooth(0, 0.06, v) ** 0.5
      const groove = 1 + 0.17 * Math.cos(a * 4 + v * 12) * Math.sin(v * Math.PI)
      return [Math.cos(a) * prof * groove, v * 2.75, Math.sin(a) * prof * groove]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const g0 = Math.max(0, -Math.cos(u * TAU * 4 + v * 12)) ** 5 * Math.sin(v * Math.PI)
        const tip = smooth(0.76, 1, v)
        const body = mixc(pal.backAt(clamp(0.14 + v * 0.42)), pal.discAt(clamp(0.35 + v * 0.5)), 0.45 + g0 * 0.5)
        const c = mixc(body, pal.tip, tip * 0.72)
        m.skin(0.42 + g0 * 0.4, 0.84, 0.3).ink(ctx.mark(c, m.world(p), v), 0.62 + 0.38 * (1 - g0 * 0.5)).glow(tip > 0.45 ? pal.glow2 : pal.glow, clamp(g0 * 0.88 + tip * 0.92) * lit)
      },
    })
  } else {
    // 'plummet': Weighted fluted seed-plummet with glowing equatorial lantern-band and 5 translucent wing-fins.
    surface(m, ctx.k(24, 10), ctx.k(16, 8), (u, v) => {
      const a = u * TAU
      const prof = Math.sin(Math.PI * clamp(0.04 + v * 0.94)) ** 0.7 * (1.15 - 0.55 * v) * smooth(0, 0.08, v) ** 0.45 * smooth(1, 0.9, v) ** 0.5
      const fl = 1 + 0.06 * Math.cos(a * 5)
      return [Math.cos(a) * prof * fl, v * 2.65, Math.sin(a) * prof * fl]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const dv = (v - 0.44) / 0.11, band = Math.exp(-dv * dv), tip = smooth(0.8, 1, v)
        const c = mixc(pal.backAt(clamp(0.16 + v * 0.55)), pal.rim, band * 0.65 + tip * 0.5)
        m.skin(0.4 + band * 0.45, 0.78, 0.22).ink(ctx.mark(c, m.world(p), v), 0.65 + 0.35 * (1 - v * 0.3)).glow(band > 0.35 ? pal.glow : pal.glow2, clamp(band * 0.95 + tip * 0.85) * lit)
      },
    })
    const fins = 5
    for (let k = 0; k < fins; k++) {
      const a = k / fins * TAU + idx * 0.4, ca = Math.cos(a), sa = Math.sin(a)
      surface(m, 3, ctx.k(10, 5), (u, v) => {
        const rIn = 0.22 * Math.sin(Math.PI * mix(0.14, 0.86, v))
        const rOut = (1.35 * Math.sin(v * Math.PI) ** 0.75 + 0.32) * (1.1 - v * 0.35)
        const r = mix(rIn, rOut, u), y = mix(0.32, 2.32, v)
        return [ca * r, y, sa * r]
      }, {
        thin: true,
        paint: (u, v) => {
          const edge = smooth(0.7, 1, u)
          m.skin(0.86, 0.65, 0.2).ink(pal.discAt(clamp(0.35 + v * 0.45 + edge * 0.2))).glow(pal.glow, edge * 0.58 * lit)
        },
      })
    }
  }
  m.at()
  return L
}

export function phasearch(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cantilever: 3.2, bridge: 3.2, spiral: 2.2, double: 2.4 }))
  const bobKind = ctx.once('bob', r => r.weighted({ plummet: 3, lantern: 3, spindle: 2.4, bell: 2.6 }))
  const waveMode = ctx.once('wave', r => r.weighted({ sine: 3.4, braid: 3, triple: 1.8, sweep: 2 }))
  const lo = ctx.once('leaf', leafShape)

  const a0 = rng.range(0, TAU), seed = rng.range(0, 90)
  const ca = Math.cos(a0), sa = Math.sin(a0)
  const rot = ([x, y, z]) => [x * ca - z * sa, y, x * sa + z * ca]
  const rVine = H * clamp(g.girth ?? 0.022, 0.014, 0.034)
  const rThread = Math.max(H * 0.0034, rVine * 0.15)
  const nBobs = clamp(Math.round(g.bobs ?? 13), 8, 16)
  const span = H * mix(0.5, 0.7, g.spread ?? 0.55)
  const bobScale = clamp(g.tipSize ?? 1, 0.75, 1.28)

  const combs = [], vineSegs = []
  const recordVine = (P, r0, r1) => {
    for (let i = 1; i < P.length; i++) {
      const t = i / P.length
      vineSegs.push({ a: P[i - 1], b: P[i], r: mix(r0, r1, t ** 0.85) })
    }
  }

  if (plan === 'bridge') {
    // Soaring twin-footed living sky-bridge arch rooted at both -span and +span.
    const k = rng.range(-0.08, 0.08) * H
    const ctrl = [[-span, 0, 0], [-span * 0.94, H * 0.48, k * 0.4], [-span * 0.52, H * 0.89, k], [0, H * 0.97, 0], [span * 0.52, H * 0.89, -k], [span * 0.94, H * 0.48, -k * 0.4], [span, 0, 0]].map(rot)
    const vine = drawVine(ctx, m, curve(ctrl, ctx.k(48, 20)), rVine, rVine * 0.92, 0, 0.24, { rootStart: true, rootEnd: true, seed })
    recordVine(vine.P, rVine, rVine * 0.92)
    groundedRoots(ctx.fork('r1'), m, foot(rVine * 1.7, ctrl[0]))
    groundedRoots(ctx.fork('r2'), m, foot(rVine * 1.7, ctrl[ctrl.length - 1]))
    spineLeaves(ctx, m, vine, rVine, rVine * 0.92, lo, ctx.count(10) + 4)
    combs.push({ vine, r0: rVine, r1: rVine * 0.92, tStart: 0.2, tEnd: 0.8, count: nBobs, symmetric: rng.chance(0.55), phaseShift: 0 })
  } else if (plan === 'spiral') {
    // Graceful ascending helix sky-vine climbing continuously into an elevated 3/4-turn spiral chime-crown.
    const Rhalo = H * mix(0.32, 0.42, g.spread ?? 0.55), y0 = H * 0.68, y1 = H * 0.96
    const ctrl = [[0, 0, 0], rot([Rhalo * 0.12, H * 0.26, 0]), rot([Rhalo * 0.48, H * 0.52, Rhalo * 0.14]), rot([Rhalo * 0.92, y0, Rhalo * 0.18])]
    const nArc = 9, sweep = TAU * 0.78
    for (let i = 1; i <= nArc; i++) {
      const u = i / nArc, a = 0.2 + u * sweep, r = Rhalo * (1 - u * 0.08)
      ctrl.push(rot([Math.cos(a) * r, mix(y0, y1, smooth(0, 1, u)), Math.sin(a) * r]))
    }
    const vine = drawVine(ctx, m, curve(ctrl, ctx.k(60, 24)), rVine * 1.15, rVine * 0.36, 0, 0.36, { rootStart: true, seed })
    recordVine(vine.P, rVine * 1.15, rVine * 0.36)
    groundedRoots(ctx, m, foot(rVine * 2))
    spineLeaves(ctx, m, vine, rVine * 1.15, rVine * 0.36, lo, ctx.count(10) + 4)
    combs.push({ vine, r0: rVine * 1.15, r1: rVine * 0.36, tStart: 0.42, tEnd: 0.96, count: nBobs, symmetric: false, phaseShift: 0 })
  } else if (plan === 'double') {
    // Forked trunk splitting cleanly into TWO wide overarching sky-arches at distinct heights and bearings.
    const forkP = rot([0, H * 0.34, 0])
    const trunk = drawVine(ctx, m, curve([[0, 0, 0], rot([H * 0.02, H * 0.17, 0]), forkP], 12), rVine * 1.32, rVine * 1.02, 0, 0.12, { rootStart: true, seed })
    recordVine(trunk.P, rVine * 1.32, rVine * 1.02)
    groundedRoots(ctx, m, foot(rVine * 2))
    const angles = [a0, a0 + rng.range(1.85, 2.75) * rng.sign()]
    const heights = [H * 0.95, H * 0.74]
    for (let b = 0; b < 2; b++) {
      const d = [Math.cos(angles[b]), 0, Math.sin(angles[b])], s = [-d[2], 0, d[0]], sp = span * (b ? 0.92 : 1.1)
      const yh = heights[b]
      const bPts = curve([
        forkP,
        add(forkP, add(mul(d, sp * 0.32), [0, (yh - forkP[1]) * 0.65, 0])),
        add(forkP, add(mul(d, sp * 0.72), add([0, yh - forkP[1], 0], mul(s, H * 0.03)))),
        add(forkP, add(mul(d, sp * 1.15), [0, (yh - forkP[1]) * 0.9, 0])),
        add(forkP, add(mul(d, sp * 1.32), [0, (yh - forkP[1]) * 0.97, 0])),
      ], ctx.k(34, 14))
      const v = drawVine(ctx, m, bPts, rVine * (b ? 0.82 : 0.94), rVine * 0.28, 0.12, 0.4, { rootStart: false, seed: seed + b * 17 })
      recordVine(v.P, rVine * (b ? 0.82 : 0.94), rVine * 0.28)
      spineLeaves(ctx, m, v, rVine * 0.88, rVine * 0.28, lo, ctx.count(6) + 3)
      combs.push({ vine: v, r0: rVine * 0.88, r1: rVine * 0.28, tStart: 0.36, tEnd: 0.93, count: Math.max(5, Math.round(nBobs * (b ? 0.48 : 0.56))), symmetric: false, phaseShift: b * 0.5 })
    }
  } else {
    // Sweeping parabolic sky-vine curving smoothly overhead without any sharp elbow and ending in a curling tip.
    const k = rng.range(-0.07, 0.07) * H
    const ctrl = [
      [-span * 0.88, 0, 0],
      [-span * 0.84, H * 0.38, k * 0.35],
      [-span * 0.54, H * 0.76, k * 0.8],
      [-span * 0.04, H * 0.95, k * 0.4],
      [span * 0.52, H * 0.92, -k * 0.35],
      [span * 0.96, H * 0.78, -k * 0.75],
      [span * 1.12, H * 0.86, -k * 0.55],
    ].map(rot)
    const vine = drawVine(ctx, m, curve(ctrl, ctx.k(48, 20)), rVine * 1.18, rVine * 0.32, 0, 0.38, { rootStart: true, seed })
    recordVine(vine.P, rVine * 1.18, rVine * 0.32)
    groundedRoots(ctx, m, foot(rVine * 2.1, ctrl[0]))
    spineLeaves(ctx, m, vine, rVine * 1.18, rVine * 0.32, lo, ctx.count(10) + 4)
    combs.push({ vine, r0: rVine * 1.18, r1: rVine * 0.32, tStart: 0.35, tEnd: 0.93, count: nBobs, symmetric: false, phaseShift: 0 })
  }

  // Hang the harmonically graded pendulum-wave combs with strict 3D capsule clearance against vines and siblings.
  const placed = [] // { tA, tB, bA, bB, rb }
  const waveCycles = rng.range(1.15, 2.05), wavePhi = rng.range(0, TAU)
  const waveAmpMax = clamp(g.waveSwing ?? rng.range(0.22, 0.36), 0.14, 0.38)
  const reverseGrade = rng.chance(0.45)

  for (const comb of combs) {
    const { vine, r0, r1, tStart, tEnd, count, symmetric, phaseShift } = comb
    const phaseStep = (waveMode === 'braid' ? 0.5 : waveMode === 'triple' ? 0.333 : 1 / Math.max(4, count)) * rng.range(0.88, 1.12)
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? i / (count - 1) : 0.5
      const t = mix(tStart, tEnd, u)
      const hPos = vine.at(t), rv = mix(r0, r1, t ** 0.85)
      const hFlex = vine.flexAt(t)
      // Anchor right on the vine's underside skin so m.finish() binds it with minimal breathing drift.
      const hook = [hPos[0], hPos[1] - rv * 0.92, hPos[2]]

      // Harmonic inverse-square length grading: L_i proportional to 1 / (k0 + i)^2.
      const s = symmetric ? Math.abs(u * 2 - 1) : (reverseGrade ? 1 - u : u)
      const freq = mix(1.0, 2.08, s), normInvSq = (1 / (freq * freq) - 1 / (2.08 * 2.08)) / (1 - 1 / (2.08 * 2.08))
      const maxRoom = Math.max(H * 0.14, hook[1] - H * 0.14)
      const minL = Math.min(maxRoom * 0.42, H * 0.12)
      const maxL = Math.min(maxRoom, H * 0.64)
      const Rb0 = H * mix(0.032, 0.046, normInvSq) * bobScale
      const bobLenK = bobKind === 'bell' ? 2.25 : 2.75
      let Lt = Math.max(H * 0.08, mix(minL, maxL - Rb0 * bobLenK, normInvSq))

      const tA = vine.at(Math.max(0, t - 0.01)), tB = vine.at(Math.min(1, t + 0.01))
      const tang = norm(sub(tB, tA))
      let swingAxis = cross(tang, UP)
      swingAxis = len(swingAxis) > 1e-4 ? norm(swingAxis) : [1, 0, 0]

      let theta = 0
      if (waveMode === 'braid') theta = waveAmpMax * (i % 2 ? 1 : -1) * Math.sin(u * Math.PI * 0.92 + 0.15)
      else if (waveMode === 'triple') theta = waveAmpMax * Math.sin((i % 3) * TAU / 3 + u * 2.4 + wavePhi)
      else if (waveMode === 'sweep') theta = waveAmpMax * 0.95 * Math.cos(u * Math.PI * 0.9 + 0.1)
      else theta = waveAmpMax * Math.sin(u * TAU * waveCycles + wavePhi)

      // Strict capsule check over both the thread and the full bob against every vine segment and sibling pendulum.
      const checkClear = (th, lenT, rb) => {
        const d = norm(add([0, -Math.cos(th), 0], mul(swingAxis, Math.sin(th))))
        const bTop = mad(hook, d, lenT), bEnd = mad(bTop, d, rb * bobLenK)
        if (bEnd[1] < H * 0.09) return null
        const threadStart = mad(hook, d, Math.min(lenT * 0.45, rv * 2.4 + H * 0.018))
        const hitVine = vineSegs.some(vs => {
          if (segDist(bTop, bEnd, vs.a, vs.b) < vs.r + rb * 1.55 + H * 0.032) return true
          if (segDist(hook, hook, vs.a, vs.b) < rv * 2.4 + H * 0.02) return false
          return segDist(threadStart, bTop, vs.a, vs.b) < vs.r + rThread * 3 + H * 0.028
        })
        if (hitVine) return null
        const hitSib = placed.some(o =>
          segDist(bTop, bEnd, o.bA, o.bB) < (o.rb + rb) * 1.48 + H * 0.025
          || segDist(threadStart, bTop, o.bA, o.bB) < o.rb * 1.4 + rThread * 3 + H * 0.022
          || segDist(bTop, bEnd, o.tA, o.tB) < rb * 1.4 + rThread * 3 + H * 0.022
          || segDist(threadStart, bTop, o.tA, o.tB) < H * 0.026)
        if (hitSib) return null
        return { d, bTop, bEnd, threadStart, rb, lenT }
      }

      let fit = checkClear(theta, Lt, Rb0)
      for (let tries = 0; tries < 8 && !fit; tries++) {
        // First dampen swing gently, then test opposite sign or shorter thread, never forcing a collision.
        const thTry = tries === 2 ? -theta * 0.65 : theta * (0.68 ** (tries + 1))
        const rbTry = Rb0 * (tries > 3 ? 0.92 ** (tries - 3) : 1)
        const ltTry = Lt * (tries > 2 ? 0.9 ** (tries - 2) : 1)
        if (ltTry < H * 0.07) break
        fit = checkClear(thTry, ltTry, rbTry)
      }
      if (!fit) continue
      const { d: dir, bTop: bobTop, bEnd, threadStart, rb: Rb, lenT } = fit
      placed.push({ tA: threadStart, tB: bobTop, bA: bobTop, bB: bEnd, rb: Rb })

      const ph = ((phaseShift + i * phaseStep + 0.1) % 1 + 1) % 1
      const swingAmp = Math.min(H * 0.18, lenT * 0.25 + H * 0.012)

      // Wrap collar + sealed thread + nodal bead + weighted bob in ONE ride() anchored at hook (zero internal slip).
      m.at().bind(hFlex, 0.15)
      ride(m, p => {
        const d = clamp(dot(sub(p, hook), dir) / Math.max(1e-4, lenT))
        return [swingAmp, d, ph, hook, hFlex, 0.15]
      }, () => {
        m.at()
        turned(m, mad(hook, dir, -rVine * 0.22), dir, rVine * 0.42, [[0, -0.2], [0.95, 0], [1.1, 0.45], [0.55, 1.0], [0.22, 1.5], [0, 1.7]], {
          sides: ctx.sides(7),
          paint: v => m.skin(0.35, 0.55).ink(pal.stemAt(0.25 + v * 0.5)).glow(pal.glow, v * 0.35 * lit),
        })
        const tPts = Array.from({ length: 7 }, (_, j) => lerp(hook, mad(bobTop, dir, Rb * 0.2), j / 6))
        sealedTube(m, tPts, {
          keepRoot: true, sides: 4, cap: 'none',
          radius: q => rThread * (0.9 + 0.75 * (Math.exp(-q * 14) + Math.exp(-(1 - q) * 14))),
          paint: q => m.skin(0.76, 0.85, 0.2).ink(pal.threadAt(0.15 + q * 0.75)).glow(pal.glow, (0.26 + 0.48 * q) * lit),
        })
        if (lenT > H * 0.22) {
          const midP = lerp(hook, bobTop, 0.52)
          turned(m, mad(midP, dir, -rThread * 2), dir, rThread * 2.2, PROFILES.ball, {
            sides: 6,
            paint: () => m.skin(0.82, 0.96, 0.32).ink(pal.tip).glow(pal.glow2, 0.78 * lit),
          })
        }
        drawBob(ctx.fork('b' + i), m, bobTop, dir, Rb, bobKind, ph, i)
      })
    }
  }
  m.at()
}
