// Fruit families for team gaps-other:
// 8. Runnerberries (strawberries)      9. Scalecrowns (pineapples)
// 10. Jewelrinds (pomegranates)       11. Glimmercanes (berries-currants)
import { add, clamp, cross, curve, dist, dot, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, PROFILES, surface } from '../core/shapes.js'
import {
  atPath, calyxCup, cleanPath, closedBlob, even, foot, glassTube, groundRoots,
  growCurve, growTree, holdPivot, leafBlade, leafFrame, level, liftY, mixc, outDir, rockMound,
  safeFrame, seal, solidTube, solidTurned, stalk, starFlower, tint, UP, woodLimbs,
} from './gaps-other.js'

// ---------------------------------------------------------------------------
// 8. RUNNERBERRIES (strawberries) — trifoliate rosettes, arching runners,
//    heart-cone berries studded with glowing golden achene seeds
// ---------------------------------------------------------------------------

/** One unmistakable three-part serrated strawberry leaf (part=0 round each leaflet midline -> 0% beating slip). */
function trifoliateLeaf(ctx, m, base, dir, L, flex, ph) {
  const { pal } = ctx, f = leafFrame(base, dir)
  const specs = [
    { ang: 0, sL: 1.0, sW: 0.74, tilt: 0.16 },
    { ang: 1.08, sL: 0.86, sW: 0.66, tilt: 0.22 },
    { ang: -1.08, sL: 0.86, sW: 0.66, tilt: 0.22 },
  ]
  for (const sp of specs) {
    const ld = norm(add(mul(f.y, Math.cos(sp.ang)), add(mul(f.x, Math.sin(sp.ang)), mul(f.z, -sp.tilt))))
    const lf = leafFrame(base, ld, f.z)
    m.at().bind(flex, ph)
    leafBlade(ctx, m, lf, L * sp.sL, L * sp.sW, {
      shape: 'ovate', serr: 0.24, teeth: 8, cup: 0.22, curl: 0.24, quilt: 0.35,
      gloss: 0.62, soft: 0.58, veinGlow: 0.2, edgeGlow: 0.12, flex: 0.1, phase: ph,
      nu: 5, nv: 7, stem: true,
      colorAt: (u, v, ax) => pal.leafAt(clamp(0.14 + v * 0.42 + ax * 0.14)),
    })
  }
}

/** One plump heart-cone strawberry capped with a leafy star calyx & studded in deeply embedded glowing golden seeds. */
function strawberryFruit(ctx, m, base, hangDir, L, R, flex, ph, seed = 0) {
  const { pal, lit } = ctx
  const f = safeFrame(base, hangDir) // +y points down toward the berry nose
  const nu = ctx.k(14, 8), nv = ctx.k(10, 6)
  const surfR = (a, b, t) => {
    const sh = Math.sin(Math.PI * clamp(t ** 0.72)) ** 0.78
    const baseR = R * sh * (1.18 - 0.45 * t)
    const sb = Math.sin(b)
    const flute = 1 + 0.045 * Math.cos(a * 5 + seed) * sb
    const dimp = 1 - 0.035 * (Math.cos(a * 11 + t * 18) * 0.5 + 0.5) * sb
    return baseR * flute * dimp
  }

  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    // Crisp leafy green 6-pointed star calyx rooted cleanly on the berry stem axis.
    calyxCup(ctx, m, safeFrame(mad(base, f.y, -L * 0.02), f.y, f.x), R * 1.15, {
      n: 6, L: 1.05, width: 0.34, flare: 0.92, dark: 0.82, glow: 0.18, phase: ph, keepPivot: true,
    })

    // Plump broad-shouldered heart-cone berry body (uniform along=0 matching calyx & seeds -> 0% internal slip).
    m.f = f; m.k = 1
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, t = (1 - Math.cos(b)) * 0.5
      const r0 = surfR(a, b, t)
      return [Math.cos(a) * r0, t * L, Math.sin(a) * r0]
    }, {
      loop: true,
      paint: (u, v) => {
        const b = v * Math.PI, t = (1 - Math.cos(b)) * 0.5
        const shoulder = smooth(0.28, 0.04, t), nose = smooth(0.75, 1, t)
        const baseC = pal.discAt(clamp(0.42 + t * 0.48))
        const c = mixc(mixc(baseC, pal.rim, shoulder * 0.35), pal.throat, nose * 0.35)
        m.flex(0, 0, ph).skin(0.62, 0.88, 0.14).ink(c, 0.68 + 0.32 * Math.sin(b))
          .glow(pal.glow, (0.14 + 0.22 * (1 - shoulder) * Math.sin(b)) * lit)
      },
    })

    // Fibonacci spiral of glowing golden achene seed-pearls embedded deeply into the exact dimpled berry skin (zero floating!).
    const nSeeds = ctx.count(24)
    for (let i = 0; i < nSeeds; i++) {
      const t = mix(0.18, 0.88, (i + 0.5) / nSeeds), b = Math.acos(clamp(1 - 2 * t, -1, 1)), a = i * GOLDEN + seed
      const r0 = surfR(a, b, t) * 0.86, sr = R * 0.09
      const loc = [Math.cos(a) * r0, t * L, Math.sin(a) * r0]
      const wp = add(base, add(mul(f.x, loc[0]), add(mul(f.y, loc[1]), mul(f.z, loc[2]))))
      const out = norm(add(mul(f.x, Math.cos(a)), add(mul(f.z, Math.sin(a)), mul(f.y, 0.22))))
      m.at()
      solidTurned(m, mad(wp, out, -sr * 0.45), out, sr, [[0.6, 0], [1, 0.6], [0.75, 1.25], [0, 1.55]], {
        sides: 4,
        paint: v => m.flex(0, 0, ph).skin(0.65, 0.95).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
      })
    }
    m.at()
  }, 1)
}

/** One complete strawberry rosette tuft (crowns, trifoliate leaves, arching fruit trusses & starry blossoms). */
function strawberryTuft(ctx, m, center, scale, { leaves = 8, berries = 5, flowers = 3, seed = 0, floorY = 0 } = {}) {
  const { rng, pal, lit, height: H } = ctx, R = H * 0.42 * scale
  const cr = R * 0.14

  // Grounded woody crown base seated firmly at floorY.
  m.at().bind(0, 0).flex(0)
  m.at(safeFrame([center[0], center[1] - cr * 0.15, center[2]], UP), cr); m.part = 0
  closedBlob(m, ctx.k(12, 6), ctx.k(7, 4), (a, b, dx, dy, dz) => [dx, (dy + 1) * 0.45, dz], {
    paint: (u, v) => m.root([0, 0, 0], UP, false).skin(0.35, 0.4).ink(pal.stemAt(0.15 + v * 0.35), 0.55 + 0.45 * v).glow(),
  })
  m.at()

  // Radiating arching petioles tipped with crisp 3-leaflet serrated strawberry leaves.
  const nL = Math.max(3, Math.round(leaves))
  for (let i = 0; i < nL; i++) {
    const a = seed + i * GOLDEN, q = (i + 0.5) / nL
    const tilt = mix(0.24, 0.96, q), Lpet = R * mix(0.62, 0.95, q) * rng.range(0.86, 1.14)
    const dir = outDir(a, tilt), top = liftY(add(center, [Math.cos(a) * Lpet * Math.sin(tilt), Lpet * Math.cos(tilt) + R * 0.08, Math.sin(a) * Lpet * Math.sin(tilt)]), floorY + R * 0.16)
    const mid = add(lerp(center, top, 0.5), [0, R * 0.12, 0])
    const pts = cleanPath(curve([center, mid, top], ctx.k(9, 5)))
    const f1 = clamp(Lpet / H * 0.36, 0.08, 0.35), ph = (a / TAU) % 1
    const st = stalk(ctx, m, pts, R * 0.022, R * 0.013, { f0: 0, f1, ph, sides: 6, flare: 0.35, gloss: 0.55 })
    const leafDir = norm(add(mul(level(st.dir), 0.9), [0, 0.28 - q * 0.2, 0]))
    trifoliateLeaf(ctx, m, st.top, leafDir, R * mix(0.46, 0.34, q) * rng.range(0.88, 1.12), f1, ph)
  }

  // Arching fruiting trusses dangling plump glowing strawberries cleanly spaced above ground (zero berry/flower collisions).
  const placedOrgans = []
  const nB = Math.max(0, Math.min(9, Math.round(berries)))
  for (let i = 0; i < nB; i++) {
    const a = seed + 0.6 + i / Math.max(1, nB) * TAU + rng.range(-0.08, 0.08)
    const reach = R * mix(0.66, 0.94, (i % 2) * 0.5 + rng.range(0, 0.35)), bL = R * rng.range(0.26, 0.38), bR = bL * rng.range(0.42, 0.5)
    const peak = add(center, [Math.cos(a) * reach * 0.55, R * rng.range(0.46, 0.68), Math.sin(a) * reach * 0.55])
    const tipY = Math.max(floorY + bL + H * 0.04, center[1] + R * rng.range(0.28, 0.48))
    const tip = [center[0] + Math.cos(a) * reach, tipY, center[2] + Math.sin(a) * reach]
    const hangD = norm([Math.cos(a) * 0.16, -1, Math.sin(a) * 0.16])
    const cen = mad(tip, hangD, bL * 0.45), hitR = Math.max(bR, bL * 0.52)
    if (placedOrgans.some(o => dist(o.c, cen) < (o.r + hitR) * 1.18)) continue
    placedOrgans.push({ c: cen, r: hitR })
    const pts = cleanPath(curve([center, peak, tip], ctx.k(11, 6)))
    const f1 = clamp(reach / H * 0.32, 0.08, 0.32), ph = (a / TAU + 0.2) % 1
    stalk(ctx, m, pts, R * 0.018, R * 0.011, { f0: 0, f1, ph, sides: 5, flare: 0.3, gloss: 0.6, glow: 0.22 })
    strawberryFruit(ctx, m, tip, hangD, bL, bR, f1, ph, a + i * 2.1)
  }

  // Upright starry white blossoms with glowing golden centers.
  const nF = Math.max(0, Math.round(flowers))
  for (let i = 0; i < nF; i++) {
    const a = seed + 1.8 + i * GOLDEN, reach = R * rng.range(0.24, 0.56), fh = R * rng.range(0.58, 0.94)
    const top = add(center, [Math.cos(a) * reach, fh, Math.sin(a) * reach])
    const fR = R * rng.range(0.18, 0.25)
    if (placedOrgans.some(o => dist(o.c, top) < (o.r + fR) * 1.15)) continue
    placedOrgans.push({ c: top, r: fR })
    const pts = cleanPath(curve([center, add(lerp(center, top, 0.5), [Math.cos(a) * R * 0.08, R * 0.1, Math.sin(a) * R * 0.08]), top], ctx.k(9, 5)))
    const f1 = clamp(fh / H * 0.42, 0.1, 0.4), ph = (a / TAU + 0.5) % 1
    const st = stalk(ctx, m, pts, R * 0.014, R * 0.009, { f0: 0, f1, ph, sides: 5, flare: 0.25, gloss: 0.55 })
    const fDir = norm(add(st.dir, [Math.cos(a) * 0.35, 0.85, Math.sin(a) * 0.35]))
    m.at().bind(f1, ph)
    holdPivot(m, st.top, fDir, () => starFlower(ctx, m, safeFrame(st.top, fDir), fR, { petals: 5, cup: 0.25, wide: 0.48, glowCore: 1, pale: 0.88, keepPivot: true, phase: ph }), 1)
  }
}

export function buildRunnerberry(ctx, m) {
  const { rng, g, pal, lit, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ patch: 3, cascade: 2.8, mound: 2.4, ring: 2.2 }))
  const a0 = rng.range(0, TAU), spread = mix(0.65, 1.15, g.spread ?? 0.65)
  const bScale = clamp(g.berries ?? 1, 0.65, 1.4), tufts = [], links = []

  if (plan === 'cascade') {
    const rock = rockMound(ctx, m, [0, 0, 0], H * 0.34, H * 0.21, H * 0.3, { seed: a0, dark: 0.42 })
    const crownSpot = rock.topAt(a0, 0.08)
    tufts.push({ c: crownSpot.p, s: 1.05, leaves: 9, berries: Math.round(6 * bScale), flowers: 4, floorY: crownSpot.p[1] - H * 0.14 })
    const nRun = rng.int(3, 4)
    for (let i = 0; i < nRun; i++) {
      const a = a0 + i / nRun * TAU + rng.range(-0.22, 0.22), d = H * 0.48 * spread
      tufts.push({ c: [Math.cos(a) * d, 0, Math.sin(a) * d], s: rng.range(0.55, 0.72), leaves: 5, berries: Math.round(2.5 * bScale), flowers: 1, floorY: 0 })
      links.push([0, tufts.length - 1, rock.topAt(a, 0.76).p])
    }
  } else if (plan === 'mound') {
    groundRoots(ctx, m, foot(H * 0.08), { share: 0.45 })
    tufts.push({ c: [0, 0, 0], s: 1.24, leaves: 13, berries: Math.round(9 * bScale), flowers: 5, floorY: 0 })
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI + rng.range(-0.4, 0.4), d = H * 0.46 * spread
      tufts.push({ c: [Math.cos(a) * d, 0, Math.sin(a) * d], s: 0.56, leaves: 4, berries: 2, flowers: 1, floorY: 0 })
      links.push([0, tufts.length - 1, null])
    }
  } else if (plan === 'ring') {
    const n = 4, rR = H * 0.34 * spread
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU, s = i === 0 ? 1.02 : rng.range(0.72, 0.88)
      tufts.push({ c: [Math.cos(a) * rR, 0, Math.sin(a) * rR], s, leaves: i === 0 ? 8 : 6, berries: Math.round((i === 0 ? 4 : 3) * bScale), flowers: 2, floorY: 0 })
      links.push([i, (i + 1) % n, null])
    }
    groundRoots(ctx, m, foot(H * 0.07, tufts[0].c), { label: 'r0', share: 0.4 })
  } else {
    groundRoots(ctx, m, foot(H * 0.08), { share: 0.45 })
    tufts.push({ c: [0, 0, 0], s: 1.08, leaves: 10, berries: Math.round(6 * bScale), flowers: 4, floorY: 0 })
    const nKids = rng.int(3, 4)
    for (let i = 0; i < nKids; i++) {
      const a = a0 + i / nKids * TAU + rng.range(-0.25, 0.25), d = H * rng.range(0.42, 0.56) * spread
      tufts.push({ c: [Math.cos(a) * d, 0, Math.sin(a) * d], s: rng.range(0.54, 0.7), leaves: 5, berries: Math.round(2.5 * bScale), flowers: i < 2 ? 1 : 0, floorY: 0 })
      links.push([0, tufts.length - 1, null])
    }
  }

  // Arching glowing stolon runners physically linking mother & daughter strawberry tufts.
  links.forEach(([ia, ib, midHint], li) => {
    const A = tufts[ia].c, B = tufts[ib].c
    const mid = midHint ? add(midHint, [0, H * 0.07, 0]) : add(lerp(A, B, 0.5), [0, H * rng.range(0.09, 0.16), 0])
    const pts = cleanPath(curve([A, mid, B], ctx.k(12, 6)))
    stalk(ctx, m, pts, H * 0.011, H * 0.0085, {
      f0: 0, f1: 0, ph: li * 0.23, sides: 6, flare: 0.15, gloss: 0.72,
      color: t => mixc(pal.stemAt(0.35), pal.discAt(0.5), 0.35 + 0.3 * Math.sin(Math.PI * t)),
      glow: t => 0.22 + 0.45 * Math.sin(Math.PI * t),
    })
  })

  tufts.forEach((t, i) => {
    strawberryTuft(ctx.fork('st' + i), m, t.c, t.s, { leaves: t.leaves, berries: t.berries, flowers: t.flowers, seed: a0 + i * 2.4, floorY: t.floorY })
    if (i > 0) groundRoots(ctx, m, foot(H * 0.06 * t.s, t.c), { label: 'rk' + i, share: 0.35 })
  })
  m.at()
}

// ---------------------------------------------------------------------------
// 9. SCALECROWNS (pineapples) — saw-toothed sword rosette, 3D diamond-scaled
//    barrel fruit with glowing nectar seams & upright leafy crown rosette
// ---------------------------------------------------------------------------

/** One stiff channelled saw-toothed pineapple sword blade along +y of frame f. */
function swordBlade(ctx, m, f, L, W, { curl = 0.4, cup = 0.55, serr = 0.18, tone = 0, flex = 0.12, ph = 0, edgeGlow = 0.28, keepPivot = false, stem = false } = {}) {
  const { pal, lit } = ctx, nu = ctx.k(4, 3), nv = ctx.k(11, 5)
  const prevHeld = m.held
  if (keepPivot) { m.f = f; m.k = 1 } else m.at(f, 1)
  surface(m, nu, nv, (u, v) => {
    const x = (u - 0.5) * 2, ax = Math.abs(x)
    const saw = serr ? 1 - serr * (1 - ((v * 11) % 1)) * smooth(0.12, 0.25, v) * (1 - smooth(0.88, 1, v)) : 1
    const hw = W * 0.5 * (1 - v ** 1.35 * 0.94) * (0.72 + 0.35 * smooth(0, 0.2, v)) * saw
    const arch = -curl * L * v * v * 0.42
    const trough = ax * ax * hw * cup * 1.4
    return [x * hw, v * L, arch + trough]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2, edge = smooth(0.78, 1, ax), tip = smooth(0.84, 1, v)
      const baseC = pal.leafAt(clamp(0.14 + tone + v * 0.45))
      const c = mixc(mixc(baseC, pal.rim, edge * 0.38), pal.tip, tip * 0.55)
      if (stem) m.root([0, v * L, -curl * L * v * v * 0.42], UP, false)
      if (flex > 0) m.flex(L * flex, v, ph)
      else m.flex(0, 0, ph)
      m.skin(0.38, 0.62, 0.08).ink(ctx.mark(c, m.world(p), v), 0.58 + 0.42 * v)
        .glow(tip > 0.4 ? pal.glow2 : pal.glow, clamp(edge * edgeGlow + tip * 0.62) * lit)
    },
  })
  if (keepPivot) { m.at(); m.held = prevHeld } else m.at()
}

/** One iconic 3D Fibonacci-diamond-scaled pineapple fruit topped seamlessly by its upright sword crown. */
function pineappleHead(ctx, m, base, axis, L, R, { crownScale = 1, flex = 0.16, ph = 0, seed = 0 } = {}) {
  const { rng, pal, lit } = ctx, f = safeFrame(base, axis)
  const profR = t => R * Math.sin(Math.PI * clamp(0.06 + t * 0.88)) ** 0.62 * (0.98 + 0.08 * Math.sin(t * Math.PI))

  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    calyxCup(ctx, m, safeFrame(mad(base, f.y, -L * 0.04), f.y, f.x), R * 0.88, {
      n: 8, L: 1.05, width: 0.32, flare: 0.68, dark: 0.88, glow: 0.22, phase: ph, keepPivot: true,
    })

    // 1. Solid inner pineapple barrel with glowing golden nectar grooves between the scales.
    m.f = f; m.k = 1
    surface(m, ctx.k(18, 10), ctx.k(12, 6), (u, v) => {
      const a = u * TAU, b = v * Math.PI, t = (1 - Math.cos(b)) * 0.5
      const r = profR(t) * 0.94
      return [Math.cos(a) * r, t * L, Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const t = (1 - Math.cos(v * Math.PI)) * 0.5
        const c = mixc(pal.throat, pal.discAt(0.55 + t * 0.35), 0.55)
        m.flex(0, 0, ph).skin(0.65, 0.8).ink(c, 0.65 + 0.35 * t).glow(pal.glow2, (0.48 + 0.35 * Math.sin(Math.PI * t)) * lit)
      },
    })

    // 2. Closed 3D Fibonacci-spiral hexagonal diamond scales + upturned bract lips packing the whole barrel!
    const nScales = ctx.count(64)
    for (let i = 0; i < nScales; i++) {
      const t = mix(0.09, 0.91, (i + 0.5) / nScales), a = i * GOLDEN + seed
      const r0 = profR(t) * 0.88, scR = R * mix(0.25, 0.22, Math.abs(t - 0.5)) * 1.22
      const loc = [Math.cos(a) * r0, t * L, Math.sin(a) * r0]
      const wp = add(base, add(mul(f.x, loc[0]), add(mul(f.y, loc[1]), mul(f.z, loc[2]))))
      const out = norm(add(mul(f.x, Math.cos(a)), add(mul(f.z, Math.sin(a)), mul(f.y, (0.5 - t) * 0.25))))
      const sf = safeFrame(mad(wp, out, -scR * 0.2), out, f.y)
      m.f = sf; m.k = 1
      // Watertight closed diamond cushion scale (j=0 bottom pole -> j=1 underside -> j=2..5 faceted dome).
      surface(m, 6, 5, (u, v) => {
        const sa = u * TAU, j = Math.round(v * 5), fac = 1 + 0.14 * Math.cos(sa * 2)
        if (j === 0) return [0, -scR * 0.14, 0]
        if (j === 1) return [Math.cos(sa) * scR * 0.92 * fac, -scR * 0.1, Math.sin(sa) * scR * 0.92 * fac * 0.85]
        const sb = ((j - 2) / 3) * Math.PI * 0.5
        const rad = scR * Math.cos(sb) * fac
        return [Math.cos(sa) * rad, scR * 0.58 * Math.sin(sb), Math.sin(sa) * rad * 0.85]
      }, {
        loop: true,
        paint: (u, v) => {
          const j = Math.round(v * 5), vd = j < 2 ? 0 : (j - 2) / 3
          const seam = smooth(0.32, 0, vd), eye = smooth(0.68, 1, vd)
          const c = mixc(mixc(pal.backAt(clamp(0.22 + t * 0.52)), pal.discAt(0.55 + t * 0.35), vd * 0.72), pal.tip, eye * 0.45)
          m.flex(0, 0, ph).skin(0.42, 0.78, 0.12).ink(c, 0.62 + 0.38 * vd)
            .glow(seam > 0.35 ? pal.glow2 : pal.glow, clamp(seam * 0.72 + eye * 0.28) * lit)
        },
      })
      const brDir = norm(add(mul(out, 0.45), mul(f.y, 0.9)))
      m.at()
      solidTurned(m, mad(wp, out, scR * 0.2), brDir, scR * 0.16, [[1, 0], [0.65, 1.2], [0, 2.7]], {
        sides: 3,
        paint: v => m.flex(0, 0, ph).skin(0.45, 0.6).ink(mixc(pal.rim, pal.tip, v * 0.7)).glow(pal.glow2, v * 0.5 * lit),
      })
    }

    // 3. Signature upright leafy pineapple crown rosette rooted seamlessly into the fruit summit!
    const crownBase = mad(base, f.y, L * 0.91), nC = ctx.count(24)
    for (let i = 0; i < nC; i++) {
      const q = (i + 0.5) / nC, a = i * GOLDEN + seed + 1.1
      const tilt = mix(0.14, 1.22, q), cL = L * mix(0.72, 0.38, q) * crownScale * rng.range(0.9, 1.1)
      const rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
      const cDir = norm(add(mul(f.y, Math.cos(tilt)), mul(rad, Math.sin(tilt))))
      const cBase = add(crownBase, mul(rad, R * 0.2 * q))
      const cf = safeFrame(mad(cBase, cDir, -L * 0.03), cDir, cross(cDir, rad))
      swordBlade(ctx, m, cf, cL, cL * mix(0.24, 0.3, q), {
        curl: mix(0.12, 0.48, q), cup: 0.6, serr: 0.12, tone: 0.08 + q * 0.08,
        flex: 0, ph, edgeGlow: 0.35, keepPivot: true,
      })
    }
    m.at()
  }, 1)
}

/** Ground sword-leaf bromeliad rosette cradling the pineapple stalk in an open bowl (part=0 round each sword's own midrib). */
function swordRosette(ctx, m, center, R, nLeaves, { seed = 0, toneShift = 0 } = {}) {
  const { rng, height: H } = ctx
  stalk(ctx, m, [[center[0], center[1], center[2]], [center[0], center[1] + R * 0.14, center[2]]], R * 0.14, R * 0.09, { f0: 0, f1: 0, sides: 8, flare: 0.3 })
  for (let i = 0; i < nLeaves; i++) {
    const q = (i + 0.5) / nLeaves, a = i * GOLDEN + seed
    // Open graceful bowl (tilt >= 0.66) so rosette swords cradle the pineapple without ever stabbing through its barrel!
    const tilt = mix(0.66, 1.32, q), L = R * mix(0.76, 1.1, Math.sin(q * Math.PI * 0.85 + 0.2)) * rng.range(0.88, 1.12)
    const dir = outDir(a, tilt), rad = [Math.cos(a), 0, Math.sin(a)], side = [-rad[2], 0, rad[0]]
    const bP = [center[0] + rad[0] * R * 0.08 * q, center[1] + H * 0.004, center[2] + rad[2] * R * 0.08 * q]
    const f = safeFrame(bP, dir, side)
    m.at().bind(0, 0.15)
    swordBlade(ctx, m, f, L, L * mix(0.18, 0.22, q), {
      curl: mix(0.22, 0.56, q), cup: 0.62, serr: 0.22, tone: toneShift + (i % 3) * 0.04,
      flex: 0.12, ph: 0.15, edgeGlow: 0.25, stem: true,
    })
  }
}

export function buildScalecrown(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ classic: 3.2, tall: 2.6, twin: 2.2, royal: 2.2 }))
  const a0 = rng.range(0, TAU), spread = mix(0.7, 1.15, g.spread ?? 0.65)
  const crownS = clamp(g.crown ?? 1, 0.72, 1.38), fruitS = clamp(g.tipSize ?? 1, 0.8, 1.28)
  const nLeaves = clamp(Math.round(g.swords ?? 26), 18, 34)

  groundRoots(ctx, m, foot(H * 0.12))
  swordRosette(ctx, m, [0, 0, 0], H * 0.56 * spread, nLeaves, { seed: a0 })

  const addPineappleStalk = (base, dir, sH, fL, fR, ph, sd, slips = 0) => {
    const sp = growCurve(rng, base, dir, sH, { goal: steer(dir, UP, 0.65), pull: 1.2, wander: 0.1, steps: ctx.k(9, 5), floor: 0 })
    const f1 = clamp(sH / H * 0.28, 0.08, 0.28)
    const st = stalk(ctx, m, sp.pts, Math.max(H * 0.024, fR * 0.26), Math.max(H * 0.018, fR * 0.22), {
      f0: 0, f1, ph, sides: 8, flare: 0.35, gloss: 0.55, glow: 0.2,
    })
    // Clasping stem bracts below the fruit (part=0 round their midlines, flaring cleanly clear of the pineapple belly).
    for (let k = 0; k < 4; k++) {
      const t = mix(0.2, 0.58, k / 3), q = st.at(t), ba = sd + k * GOLDEN
      const rad = add(mul(q.x, Math.cos(ba)), mul(q.z, Math.sin(ba)))
      const bd = norm(add(mul(q.y, 0.55), mul(rad, 0.85)))
      m.at().bind(q.flex, ph)
      swordBlade(ctx, m, safeFrame(q.o, bd, cross(bd, rad)), sH * 0.34, sH * 0.09, { curl: 0.34, serr: 0.14, flex: 0.08, ph, stem: true })
    }
    pineappleHead(ctx.fork('ph' + Math.round(sd * 10)), m, st.top, steer(st.dir, UP, 0.5), fL, fR, { crownScale: crownS, flex: f1, ph, seed: sd })
    // Baby mini-pineapple slips sprouting on outstretched lateral pedicels cleanly clear of the main pineapple!
    for (let k = 0; k < slips; k++) {
      const q = st.at(0.62), sa = sd + k * Math.PI + 0.8
      const rad = add(mul(q.x, Math.cos(sa)), mul(q.z, Math.sin(sa)))
      const sDir = norm(add(mul(q.y, 0.42), mul(rad, 1.0)))
      const sTip = mad(q.o, sDir, fR * 1.72)
      stalk(ctx, m, [q.o, sTip], fR * 0.12, fR * 0.09, { f0: q.flex, f1: q.flex + 0.05, ph, sides: 5 })
      pineappleHead(ctx.fork('sl' + k), m, sTip, norm(add(sDir, [0, 0.72, 0])), fL * 0.42, fR * 0.42, { crownScale: crownS * 1.12, flex: q.flex + 0.05, ph, seed: sa })
    }
  }

  if (plan === 'tall') {
    addPineappleStalk([0, 0, 0], norm([Math.cos(a0) * 0.08, 1, Math.sin(a0) * 0.08]), H * 0.44, H * 0.34 * fruitS, H * 0.145 * fruitS, 0.1, a0, 2)
  } else if (plan === 'twin') {
    for (let k = 0; k < 2; k++) {
      const a = a0 + k * Math.PI + rng.range(-0.18, 0.18)
      addPineappleStalk([Math.cos(a) * H * 0.075, 0, Math.sin(a) * H * 0.075], norm([Math.cos(a) * 0.52, 1, Math.sin(a) * 0.52]), H * (k ? 0.3 : 0.42), H * (k ? 0.25 : 0.3) * fruitS, H * (k ? 0.115 : 0.135) * fruitS, k * 0.45, a + k * 2, 0)
    }
  } else if (plan === 'royal') {
    addPineappleStalk([0, 0, 0], UP, H * 0.3, H * 0.36 * fruitS, H * 0.155 * fruitS, 0.1, a0, 1)
    for (let k = 0; k < 2; k++) {
      const a = a0 + k * 2.6 + 0.7, d = H * 0.36 * spread
      const p = [Math.cos(a) * d, 0, Math.sin(a) * d]
      stalk(ctx, m, [[0, H * 0.02, 0], lerp([0, H * 0.02, 0], p, 0.5), [p[0], H * 0.02, p[2]]], H * 0.024, H * 0.018, { f0: 0, f1: 0, sides: 6 })
      swordRosette(ctx, m, p, H * 0.28 * spread, 12, { seed: a + 1, toneShift: 0.08 })
      groundRoots(ctx, m, foot(H * 0.06, p), { label: 'pr' + k, share: 0.3 })
    }
  } else {
    addPineappleStalk([0, 0, 0], norm([Math.cos(a0) * 0.06, 1, Math.sin(a0) * 0.06]), H * 0.3, H * 0.36 * fruitS, H * 0.155 * fruitS, 0.1, a0, 2)
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 10. JEWELRINDS (pomegranates) — gnarled orchard shrub, 6-pointed calyx-crowned
//     leathery globes split open to expose glowing faceted ruby aril jewel chambers
// ---------------------------------------------------------------------------

/** One pomegranate fruit with crisp 6-point tubular calyx crown; optionally cracked wide into organic ruby aril jewel chambers! */
function pomegranateFruit(ctx, m, base, hangDir, R, { split = true, winged = false, faceDir = null, flex = 0.2, ph = 0, seed = 0 } = {}) {
  const { pal, lit } = ctx
  const f = safeFrame(base, hangDir, faceDir ?? [Math.cos(seed), 0, Math.sin(seed)])
  const nu = ctx.k(24, 10), nv = ctx.k(16, 7)
  const splitA = 0

  // Asymmetric jagged diagonal fracture cleft with an internal cream pith septum ridge (authentic split pomegranate, never face-like!).
  const cleftAt = (a, b) => {
    if (!split) return { depth: 0, septum: 0 }
    const da = Math.atan2(Math.sin(a - splitA), Math.cos(a - splitA))
    const uLat = b / Math.PI
    // Diagonal slanted tear wider near the upper-right shoulder and tapering down toward the calyx.
    const skewA = da - (uLat - 0.55) * 0.42 + Math.sin(uLat * 11 + seed) * 0.08
    const halfW = mix(0.88, 0.42, smooth(0.24, 0.88, uLat)) + 0.1 * Math.sin(uLat * 16 + seed * 2)
    const lat = smooth(0.22, 0.46, uLat) * smooth(0.9, 0.64, uLat)
    const raw = smooth(halfW + 0.14, halfW * 0.22, Math.abs(skewA)) * lat
    // Crisp internal membrane septum ridge dividing the burst cavity into two jewel chambers.
    const sep = raw > 0.22 ? smooth(0.14, 0.02, Math.abs(skewA - 0.06)) * smooth(0.32, 0.78, uLat) * raw : 0
    return { depth: raw * (1 - sep * 0.52), septum: sep }
  }

  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    m.f = f; m.k = 1
    solidTurned(m, [0, -R * 0.12, 0], UP, R * 0.14, [[0.8, 0], [1, 0.6], [1.4, 1.3], [0, 1.4]], {
      sides: 6,
      paint: v => m.flex(0, 0, ph).skin(0.25, 0.4).ink(pal.stemAt(0.2 + v * 0.3), 0.6 + 0.4 * v).glow(),
    })

    // 1. Leathery crowned globe body cracked asymmetrically open on split fruits.
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), cb = Math.cos(b)
      const { depth } = cleftAt(a, b)
      const wings = winged ? 1 + 0.32 * Math.abs(Math.cos(a * 2.5)) ** 3 * sb : 1 + 0.055 * Math.cos(a * 6 + seed) * sb
      const r0 = R * sb * wings * (1 - depth * 0.46)
      const y = (1 - cb) * 0.5 * R * 1.92
      return [Math.cos(a) * r0, y, Math.sin(a) * r0]
    }, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, b = v * Math.PI, { depth, septum } = cleftAt(a, b)
        const rim = smooth(0.05, 0.22, depth) * (1 - smooth(0.3, 0.52, depth))
        const inside = smooth(0.22, 0.46, depth)
        const rib = winged ? Math.abs(Math.cos(a * 2.5)) ** 6 * Math.sin(b) : 0
        const rind = mixc(pal.backAt(clamp(0.24 + (1 - Math.cos(b)) * 0.26)), pal.discAt(0.42 + Math.sin(b) * 0.38), 0.52)
        const pith = mixc([0.96, 0.88, 0.68], pal.rim, 0.28)
        const deepWall = mixc(pal.throat, pith, 0.35 + septum * 0.65)
        const c = mixc(mixc(rind, pith, rim * 0.88), deepWall, inside * 0.9)
        m.flex(0, 0, ph).skin(inside > 0.3 ? 0.5 : 0.34, inside > 0.3 ? 0.42 : 0.8, 0.1)
          .ink(c, 0.62 + 0.38 * Math.sin(b))
          .glow(inside > 0.3 ? pal.glow : pal.glow, clamp(inside * 0.28 + rib * 0.45 + rim * 0.18) * lit)
      },
    })

    // 2. Unmistakable flared 6-pointed tubular pomegranate calyx crown at the nose!
    const nTeeth = winged ? 5 : 6, crownY = R * 1.84
    solidTurned(m, [0, crownY - R * 0.08, 0], UP, R * 0.26, [[0.85, 0], [0.95, 0.55], [1.12, 1.05], [0.55, 1.1], [0, 0.7]], {
      sides: ctx.sides(10),
      paint: v => m.flex(0, 0, ph).skin(0.32, 0.65).ink(pal.backAt(0.3 + v * 0.4), 0.65 + 0.35 * v).glow(pal.glow, v * 0.18 * lit),
    })
    for (let i = 0; i < nTeeth; i++) {
      const a = i / nTeeth * TAU + seed * 0.3, ca = Math.cos(a), sa = Math.sin(a)
      const td = norm([ca * 0.46, 0.92, sa * 0.46])
      solidTurned(m, [ca * R * 0.22, crownY + R * 0.14, sa * R * 0.22], td, R * 0.11, [[1, 0], [0.72, 1.3], [0, 2.8]], {
        sides: 4,
        paint: v => m.flex(0, 0, ph).skin(0.35, 0.68).ink(mixc(pal.discAt(0.45), pal.tip, v * 0.45)).glow(pal.glow, v * 0.3 * lit),
      })
    }

    // 3. Organic Fibonacci-packed clusters of glowing faceted garnet/ruby aril jewels inside the two split chambers!
    if (split) {
      const nArils = ctx.count(36)
      for (let i = 0; i < nArils; i++) {
        // Golden-angle disc scatter mapped over the diagonal wedge cavity (never uniform horizontal rows!).
        const q = Math.sqrt((i + 0.35) / nArils), ang = i * GOLDEN + seed * 1.7
        const uLat = clamp(0.52 + Math.sin(ang) * q * 0.3, 0.26, 0.84)
        const a = splitA + (uLat - 0.55) * 0.42 + Math.cos(ang) * q * 0.74
        const b = uLat * Math.PI, sb = Math.sin(b), cb = Math.cos(b)
        const { depth, septum } = cleftAt(a, b)
        if (depth < 0.2 || septum > 0.48) continue
        const wings = winged ? 1 + 0.32 * Math.abs(Math.cos(a * 2.5)) ** 3 * sb : 1 + 0.055 * Math.cos(a * 6 + seed) * sb
        const rWall = R * sb * wings * (1 - depth * 0.46)
        const loc = [Math.cos(a) * rWall, (1 - cb) * 0.5 * R * 1.92, Math.sin(a) * rWall]
        const out = norm([Math.cos(a), -cb * 0.22, Math.sin(a)])
        const arR = R * mix(0.148, 0.102, (i % 4) / 3) * (0.85 + 0.25 * (1 - q))
        const wp = add(base, add(mul(f.x, loc[0]), add(mul(f.y, loc[1]), mul(f.z, loc[2]))))
        const wOut = norm(add(mul(f.x, out[0]), add(mul(f.y, out[1]), mul(f.z, out[2]))))
        m.f = safeFrame(mad(wp, wOut, -arR * 0.45), wOut, f.y); m.k = 1
        // Deep saturated jewel aril with faceted ruby-crystal glint.
        const jewelC = mixc(pal.discAt(clamp(0.52 + (i % 5) * 0.09)), pal.throat, 0.28)
        closedBlob(m, 5, 3, (aa, bb, dx, dy, dz) => {
          const fac = 1 + 0.12 * Math.cos(aa * 3 + i)
          return [dx * arR * 0.92 * fac, (dy + 1) * arR * 0.72, dz * arR * 0.84 * fac]
        }, {
          paint: (uu, vv) => m.flex(0, 0, ph).skin(0.8, 0.98, 0.38)
            .ink(mixc(jewelC, pal.glow2, vv * 0.42), 0.82 + 0.18 * vv)
            .glow(vv > 0.55 ? pal.glow2 : pal.glow, (0.45 + 0.55 * vv) * lit),
        })
      }
    }
    m.at()
  }, 1)
}

/** Crinkled waxy scarlet pomegranate trumpet blossom. */
function pomegranateBloom(ctx, m, base, dir, R, flex, ph) {
  const { pal, lit } = ctx, f = safeFrame(base, dir)
  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    m.f = f; m.k = R
    solidTurned(m, [0, -0.1, 0], UP, 0.34, [[0, 0], [0.7, 0.35], [1, 1.1], [1.18, 1.7], [0.72, 1.75], [0, 1.3]], {
      sides: ctx.sides(7),
      paint: v => m.flex(0, 0, ph).skin(0.45, 0.85).ink(pal.discAt(0.4 + v * 0.45), 0.7 + 0.3 * v).glow(pal.glow, v * 0.35 * lit),
    })
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, ca = Math.cos(a), sa = Math.sin(a)
      surface(m, ctx.k(5, 3), ctx.k(6, 4), (u, v) => {
        const s = (u - 0.5) * 2, w = 0.44 * Math.sin(Math.PI * clamp(0.1 + v * 0.9)) ** 0.6
        const crinkle = Math.sin(v * 14 + s * 5 + i) * 0.06 * v
        const r = 0.22 + v * 0.75, y = 0.45 + v * 0.52 + crinkle + s * s * 0.18
        return [ca * r - sa * s * w * 0.5, y, sa * r + ca * s * w * 0.5]
      }, {
        thin: true,
        paint: (u, v) => m.flex(0.08, v, ph).skin(0.82, 0.55).ink(mixc(pal.discAt(0.65 + v * 0.35), pal.tip, v * 0.3)).glow(pal.glow2, (0.28 + 0.52 * (1 - v)) * lit),
      })
    }
    m.at()
  }, 1)
}

export function buildJewelrind(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ shrub: 3, bonsai: 2.5, bough: 2.5, starfruit: 2.2 }))
  const a0 = rng.range(0, TAU), winged = plan === 'starfruit', splitRate = clamp(g.split ?? 0.65, 0.35, 1)
  const r0 = clamp(H * (g.girth ?? 0.042), H * 0.025, H * 0.068), spread = mix(0.55, 1.05, g.spread ?? 0.65)

  const nTrunks = plan === 'bonsai' ? 1 : plan === 'bough' ? 2 : rng.int(3, 4)
  const trunks = []
  for (let i = 0; i < nTrunks; i++) {
    const a = a0 + i / nTrunks * TAU + rng.range(-0.25, 0.25)
    const dir = plan === 'bonsai'
      ? norm([Math.cos(a0) * 0.42, 0.9, Math.sin(a0) * 0.42])
      : norm([Math.cos(a) * (0.22 + (nTrunks > 1 ? 0.24 : 0)) * spread, 1, Math.sin(a) * (0.22 + (nTrunks > 1 ? 0.24 : 0)) * spread])
    const tL = H * (plan === 'bonsai' ? 0.46 : plan === 'bough' ? 0.44 : 0.34) * rng.range(0.86, 1.12)
    trunks.push({
      p: [Math.cos(a) * r0 * (nTrunks > 1 ? 0.85 : 0), 0, Math.sin(a) * r0 * (nTrunks > 1 ? 0.85 : 0)],
      dir, L: tL, r0: r0 * (i === 0 ? 1.15 : 0.84), tiers: 2,
    })
  }
  const sk = growTree(rng, g, trunks, {
    kids: plan === 'bonsai' ? 3 : plan === 'bough' ? 3 : 2,
    kidScale: 0.72, rDecay: 0.65, spread: spread * 0.86,
    wander: plan === 'bonsai' ? 0.46 : 0.32,
    rise: lvl => (plan === 'bonsai' ? 0.14 : 0.24) - lvl * 0.08,
    flare: 0.65, steps: 9,
  })
  groundRoots(ctx, m, sk)
  woodLimbs(ctx, m, sk, { sides0: 9, sides1: 6, ribs: 5, ribDepth: 0.09, gloss: 0.35 })

  // Lush narrow opposite/clustered pomegranate leaves along upper limbs (part=0 round midlines -> 0% beating slip).
  const leafLimbs = sk.limbs.filter(l => l.depth >= 1)
  for (let li = 0; li < leafLimbs.length; li++) {
    const limb = leafLimbs[li], nodes = limb.nodes
    const nL = ctx.count(limb.depth === 2 ? 9 : 6)
    for (let k = 0; k < nL; k++) {
      const nd = nodes[Math.min(nodes.length - 1, Math.max(1, Math.round(mix(0.22, 0.96, k / Math.max(1, nL - 1)) * (nodes.length - 1))))]
      const la = a0 + li * 1.7 + k * GOLDEN
      const lDir = norm([Math.cos(la) * 0.88, 0.32 + (k % 2) * 0.22, Math.sin(la) * 0.88])
      const lf = leafFrame(nd.p, lDir), L = H * rng.range(0.105, 0.165)
      m.at().bind(nd.flex, nd.phase)
      leafBlade(ctx, m, lf, L, L * 0.38, {
        shape: 'lance', cup: 0.22, curl: 0.26, gloss: 0.84, soft: 0.52,
        veinGlow: 0.18, flex: 0.1, phase: nd.phase, nu: 4, nv: 6, stem: true,
      })
    }
  }

  // Heavy crowned pomegranates spaced strictly apart so no two globes ever clip or slip during beating!
  const tips = sk.tips.filter(t => t.p[1] > H * 0.24)
  const fCount = Math.min(Math.max(3, tips.length - 2), plan === 'bonsai' ? 5 : rng.int(6, 9))
  const fRBase = H * (plan === 'bonsai' ? 0.102 : 0.084) * clamp(g.tipSize ?? 1, 0.78, 1.28)
  const placed = []
  let placedF = 0, placedB = 0
  for (let i = 0; i < tips.length; i++) {
    const tip = tips[i]
    const outA = Math.atan2(tip.p[2], tip.p[0]) + rng.range(-0.35, 0.35)
    if (placedF < fCount) {
      const fR = fRBase * rng.range(0.84, 1.14)
      if (tip.p[1] < fR * 2.25 + H * 0.04) continue
      const hangD = norm([Math.cos(outA) * 0.16, -1, Math.sin(outA) * 0.16])
      const cen = mad(tip.p, hangD, fR)
      if (placed.some(o => dist(o.c, cen) < (o.r + fR) * 1.28)) continue
      placed.push({ c: cen, r: fR })
      const split = placedF < 3 || rng.chance(splitRate)
      const faceDir = [Math.cos(outA), 0, Math.sin(outA)]
      pomegranateFruit(ctx.fork('pg' + i), m, tip.p, hangD, fR, { split, winged, faceDir, flex: tip.flex, ph: tip.phase, seed: outA })
      placedF++
    } else if (placedB < 6) {
      const bR = H * 0.052, bDir = norm(add(tip.dir, [0, 0.45, 0]))
      if (placed.some(o => dist(o.c, tip.p) < o.r + bR * 1.3)) continue
      placed.push({ c: tip.p, r: bR })
      pomegranateBloom(ctx.fork('pb' + i), m, tip.p, bDir, bR, tip.flex, tip.phase)
      placedB++
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 11. GLIMMERCANES (berries-currants) — arching fruiting canes, glassy currant
//     strigs with inner seed-stars, clustered raspberry domes, blueberry bells
// ---------------------------------------------------------------------------

/** One 3-lobed maple-like currant/bramble leaf (part=0 round each lobe's midline -> 0% beating slip). */
function lobedBerryLeaf(ctx, m, base, dir, L, flex, ph) {
  const { pal } = ctx, f = leafFrame(base, dir)
  const lobes = [{ a: 0, s: 1.0, w: 0.72 }, { a: 0.96, s: 0.78, w: 0.62 }, { a: -0.96, s: 0.78, w: 0.62 }]
  for (const lb of lobes) {
    const d = norm(add(mul(f.y, Math.cos(lb.a)), mul(f.x, Math.sin(lb.a))))
    m.at().bind(flex, ph)
    leafBlade(ctx, m, leafFrame(base, d, f.z), L * lb.s, L * lb.w, {
      shape: 'ovate', serr: 0.22, teeth: 7, cup: 0.2, curl: 0.24, gloss: 0.64, soft: 0.56,
      veinGlow: 0.18, flex: 0.1, phase: ph, nu: 4, nv: 6, stem: true,
      colorAt: (u, v, ax) => tint(pal.leafAt(clamp(0.12 + v * 0.38 + ax * 0.1)), 0.88),
    })
  }
}

/** One drooping currant strig (part=0 along its raceme curve -> glassy jewel garlands sway cleanly with 0% beating slip!). */
function currantStrig(ctx, m, base, outDirH, L, bR, flex, ph, seed = 0) {
  const { rng, pal, lit, height: H } = ctx
  const maxDrop = Math.max(bR * 4, base[1] - H * 0.06 - bR * 2)
  const drop = Math.min(L, maxDrop)
  if (drop < bR * 3.2) return

  const pts = cleanPath(curve([
    base,
    add(base, [outDirH[0] * drop * 0.24, -drop * 0.32, outDirH[2] * drop * 0.24]),
    add(base, [outDirH[0] * drop * 0.16, -drop, outDirH[2] * drop * 0.16]),
  ], ctx.k(9, 5)))
  const N = pts.length - 1

  m.at().bind(flex, ph)
  solidTube(m, pts, {
    keepRoot: true, sides: 5, cap: 'round',
    radius: t => bR * mix(0.22, 0.12, t),
    paint: t => m.root(pts[Math.min(N, Math.round(t * N))], UP, false).bind(flex, ph).flex(drop * 0.12, t, ph)
      .skin(0.4, 0.6).ink(pal.stemAt(0.3 + t * 0.4), 0.75).glow(pal.glow, t * 0.2 * lit),
  })

  // 7-10 plump translucent glassy currant globes hanging along the strig (each pivoting on its raceme node s0.p as part=0).
  const nB = Math.max(5, Math.min(10, ctx.count(9)))
  for (let i = 0; i < nB; i++) {
    const t = mix(0.14, 0.98, i / Math.max(1, nB - 1)), s0 = atPath(pts, t)
    const a = seed + i * GOLDEN, r = bR * mix(1.06, 0.72, t)
    const side = norm([Math.cos(a) * 0.75, -0.65, Math.sin(a) * 0.75])
    const pedEnd = mad(s0.p, side, r * 1.45)
    const coreEnd = mad(pedEnd, side, r * 0.95)
    const bCen = mad(pedEnd, side, r * 0.92), bf = safeFrame(bCen, side)
    m.at().bind(flex, ph)
    holdPivot(m, s0.p, UP, () => {
      solidTube(m, [s0.p, pedEnd, coreEnd], {
        keepRoot: true, sides: 4, cap: 'round',
        radius: u => r * mix(0.14, 0.08, u),
        paint: u => m.bind(flex, ph).flex(drop * 0.12, t, ph).skin(0.5, 0.7).ink(u > 0.5 ? pal.tip : pal.stemAt(0.4)).glow(pal.glow2, u > 0.45 ? 0.85 * lit : 0),
      })
      m.f = bf; m.k = 1
      closedBlob(m, 5, 3, (aa, bb, dx, dy, dz) => {
        const star = 1 + 0.35 * Math.cos(aa * 5) * Math.sin(bb)
        return [dx * r * 0.36 * star, dy * r * 0.42, dz * r * 0.36 * star]
      }, {
        paint: () => m.bind(flex, ph).flex(drop * 0.12, t, ph).skin(0.8, 0.95).ink(pal.tip).glow(pal.glow2, 0.95 * lit),
      })
      closedBlob(m, ctx.k(9, 6), ctx.k(7, 4), (aa, bb, dx, dy, dz) => {
        const stripe = 1 + 0.03 * Math.cos(aa * 6) * Math.sin(bb)
        return [dx * r * stripe, dy * r * 1.02, dz * r * stripe]
      }, {
        glass: true,
        paint: (uu, vv) => {
          const vein = Math.abs(Math.cos(uu * TAU * 3)) ** 10
          const jewel = mixc(pal.discAt(0.45 + vv * 0.45), pal.throat, 0.18)
          m.bind(flex, ph).flex(drop * 0.12, t, ph).skin(0.76 - vein * 0.22, 0.98, 0.3)
            .ink(mixc(jewel, pal.rim, vein * 0.24), 0.85)
            .glow(pal.glow, (0.16 + vein * 0.26) * lit)
        },
      })
      m.at()
      solidTurned(m, mad(bCen, side, r * 0.95), side, r * 0.24, [[1, 0], [0.55, 0.6], [0, 1.3]], {
        sides: 5,
        paint: () => m.bind(flex, ph).flex(drop * 0.12, t, ph).skin(0.2, 0.3).ink(tint(pal.base, 0.5), 0.5).glow(),
      })
    }, 0)
  }
  m.at()
}

/** One plump conical raspberry/blackberry composed of 18 overlapping glossy drupelet beads + flared star calyx! */
function raspberryDome(ctx, m, base, hangDir, R, flex, ph, seed = 0) {
  const { pal, lit } = ctx, f = safeFrame(base, hangDir)
  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    calyxCup(ctx, m, safeFrame(mad(base, f.y, -R * 0.1), f.y, f.x), R * 1.12, {
      n: 5, L: 1.15, width: 0.34, flare: 0.95, dark: 0.82, glow: 0.18, phase: ph, keepPivot: true,
    })
    m.f = f; m.k = 1
    solidTurned(m, [0, 0, 0], UP, R * 0.55, [[0, 0], [0.95, 0.35], [0.85, 1.4], [0.45, 2.2], [0, 2.5]], {
      sides: 7,
      paint: v => m.flex(0, 0, ph).skin(0.7, 0.8).ink(pal.throat).glow(pal.glow2, 0.65 * lit),
    })
    const nd = ctx.count(18)
    for (let i = 0; i < nd; i++) {
      const q = (i + 0.4) / nd, a = i * GOLDEN + seed
      const y = mix(0.24, 1.42, q) * R, ringR = R * mix(0.62, 0.18, q ** 1.2)
      const dr = R * mix(0.36, 0.28, q)
      const loc = [Math.cos(a) * ringR, y, Math.sin(a) * ringR]
      const wp = add(base, add(mul(f.x, loc[0]), add(mul(f.y, loc[1]), mul(f.z, loc[2]))))
      m.f = safeFrame(wp, f.y); m.k = 1
      closedBlob(m, 6, 4, (aa, bb, dx, dy, dz) => [dx * dr, dy * dr * 0.94, dz * dr], {
        paint: (uu, vv) => m.flex(0, 0, ph).skin(0.65, 0.94, 0.22)
          .ink(mixc(pal.discAt(0.42 + q * 0.48), pal.tip, smooth(0.7, 1, vv) * 0.25), 0.72 + 0.28 * vv)
          .glow(q > 0.65 ? pal.glow2 : pal.glow, (0.18 + 0.35 * smooth(0.5, 1, vv)) * lit),
      })
    }
    m.at()
  }, 1)
}

/** Tight terminal cluster of 4-6 dusty-indigo bell-crowned blueberries on forked pedicels. */
function blueberryCluster(ctx, m, base, dir, bR, flex, ph, seed = 0) {
  const { pal, lit } = ctx, f = safeFrame(base, dir)
  const n = ctx.count(5)
  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + seed, tilt = i === 0 ? 0.15 : 0.72
      const rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
      const pd = norm(add(mul(f.y, Math.cos(tilt)), mul(rad, Math.sin(tilt))))
      const cen = mad(base, pd, bR * (i === 0 ? 1.5 : 1.75))
      m.at()
      solidTube(m, [base, cen], {
        keepRoot: true, sides: 4, cap: 'round', radius: () => bR * 0.14,
        paint: () => m.flex(0, 0, ph).skin(0.35, 0.5).ink(pal.stemAt(0.35)).glow(),
      })
      const bf = safeFrame(cen, pd)
      m.f = bf; m.k = 1
      surface(m, ctx.k(10, 6), ctx.k(9, 5), (u, v) => {
        const aa = u * TAU
        if (v > 0.84) {
          const q = (v - 0.84) / 0.16, star = 1 + 0.24 * Math.cos(aa * 5)
          const r = bR * 0.44 * star * (1 - q)
          const y = bR * (0.98 - 0.28 * q)
          return [Math.cos(aa) * r, y, Math.sin(aa) * r]
        }
        const bb = (v / 0.84) * Math.PI * 0.86, sb = Math.sin(bb), cb = Math.cos(bb)
        const rim = smooth(0.68, 0.84, v), star = 1 + 0.24 * Math.cos(aa * 5) * rim
        const r = bR * sb * star
        const y = -cb * bR * 0.9 + rim * bR * 0.16
        return [Math.cos(aa) * r, y, Math.sin(aa) * r]
      }, {
        loop: true,
        paint: (uu, vv) => {
          const crown = smooth(0.7, 0.92, vv)
          const dusty = mixc(pal.backAt(0.32 + vv * 0.4), pal.rim, 0.32)
          m.flex(0, 0, ph).skin(0.35 + crown * 0.45, 0.38 + crown * 0.5, 0.16)
            .ink(mixc(dusty, pal.tip, crown * 0.65), 0.68 + 0.32 * vv)
            .glow(crown > 0.4 ? pal.glow2 : pal.glow, (crown * 0.85 + 0.1 * Math.sin(vv * Math.PI)) * lit)
        },
      })
    }
    m.at()
  }, 1)
}

export function buildGlimmercane(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ currant: 3.0, raspberry: 2.6, blueberry: 2.8, fountain: 2.4 }))
  const a0 = rng.range(0, TAU), spread = mix(0.6, 1.12, g.spread ?? 0.65)
  const r0 = clamp(H * (g.girth ?? 0.022), H * 0.013, H * 0.036)
  const nCanes = clamp(Math.round(g.arms ?? 7), 4, 10)
  const bSize = clamp(g.tipSize ?? 1, 0.78, 1.32)
  const placedClusters = []

  groundRoots(ctx, m, foot(H * 0.09), { share: 0.55 })

  for (let i = 0; i < nCanes; i++) {
    const a = a0 + i / nCanes * TAU + rng.range(-0.22, 0.22), ph = (a / TAU) % 1
    const cL = H * (plan === 'fountain' ? rng.range(0.88, 1.15) : rng.range(0.68, 0.98))
    const archOut = (plan === 'fountain' ? 0.68 : plan === 'raspberry' ? 0.56 : 0.44) * spread
    const N = ctx.k(16, 8), pts = []; let p = [Math.cos(a) * r0 * 1.4, 0, Math.sin(a) * r0 * 1.4]
    let d = norm([Math.cos(a) * archOut * 0.55, 1, Math.sin(a) * archOut * 0.55])
    const droopTarget = norm([Math.cos(a) * 0.92, plan === 'blueberry' ? 0.35 : -0.35, Math.sin(a) * 0.92])
    for (let j = 0; j <= N; j++) {
      const t = j / N; pts.push(liftY(p, j === 0 ? 0 : H * 0.06))
      p = mad(p, d, cL / N)
      d = norm(add(steer(d, droopTarget, (0.8 + t * 1.4) / N), [Math.sin(t * 6 + a) * 0.06, 0, Math.cos(t * 6 + a) * 0.06]))
    }
    const f1 = clamp(cL / H * 0.45, 0.15, 0.5)
    const st = stalk(ctx, m, pts, r0 * rng.range(0.85, 1.15), r0 * 0.28, {
      f0: 0, f1, ph, sides: 7, flare: 0.4, gloss: 0.42, glow: 0.12,
    })

    const nNodes = plan === 'fountain' ? 5 : 4
    for (let k = 0; k < nNodes; k++) {
      const t = mix(0.24, 0.92, k / Math.max(1, nNodes - 1)), q = st.at(t)
      const sg = k % 2 ? 1 : -1, outH = norm([Math.cos(a + sg * 0.6), 0, Math.sin(a + sg * 0.6)])
      const leafD = norm(add(mul(outH, 0.88), [0, 0.42, 0]))
      lobedBerryLeaf(ctx, m, q.o, leafD, H * mix(0.24, 0.15, t), q.flex, ph)
      if (k < nNodes - 1) {
        const oppH = norm([Math.cos(a - sg * 0.72), 0, Math.sin(a - sg * 0.72)])
        lobedBerryLeaf(ctx, m, q.o, norm(add(mul(oppH, 0.9), [0, 0.35, 0])), H * mix(0.18, 0.12, t), q.flex, ph)
      }

      if (plan === 'currant' || plan === 'fountain') {
        if (q.o[1] > H * 0.24) {
          currantStrig(ctx.fork(`cs${i}_${k}`), m, q.o, outH, H * rng.range(0.24, 0.36) * bSize, H * 0.022 * bSize, q.flex, ph, a + k * 2.1)
        }
      } else if (plan === 'raspberry') {
        const spDir = norm(add(mul(outH, 0.78), [0, 0.22, 0]))
        const spTip = mad(q.o, spDir, H * 0.085), rbR = H * 0.042 * bSize
        if (spTip[1] > H * 0.14 && !placedClusters.some(o => dist(o.c, spTip) < (o.r + rbR) * 1.8)) {
          placedClusters.push({ c: spTip, r: rbR })
          stalk(ctx, m, [q.o, spTip], q.r * 0.65, q.r * 0.42, { f0: q.flex, f1: q.flex + 0.04, ph, sides: 4 })
          raspberryDome(ctx.fork(`rb${i}_${k}`), m, spTip, norm([outH[0] * 0.2, -1, outH[2] * 0.2]), rbR, q.flex + 0.04, ph, a + k * 1.9)
        }
      } else {
        const twL = H * rng.range(0.12, 0.19), twDir = norm(add(mul(outH, 0.75), [0, 0.55, 0]))
        const twEnd = mad(q.o, twDir, twL), bbR = H * 0.028 * bSize
        if (!placedClusters.some(o => dist(o.c, twEnd) < (o.r + bbR) * 2.8)) {
          placedClusters.push({ c: twEnd, r: bbR })
          stalk(ctx, m, [q.o, add(lerp(q.o, twEnd, 0.5), [0, H * 0.02, 0]), twEnd], q.r * 0.68, q.r * 0.35, { f0: q.flex, f1: q.flex + 0.06, ph, sides: 5 })
          blueberryCluster(ctx.fork(`bb${i}_${k}`), m, twEnd, norm([outH[0] * 0.35, -0.85, outH[2] * 0.35]), bbR, q.flex + 0.06, ph, a + k * 1.7)
        }
      }
    }

    if (plan === 'raspberry' && st.top[1] > H * 0.18) {
      m.at().bind(f1, ph)
      holdPivot(m, st.top, st.dir, () => starFlower(ctx, m, safeFrame(st.top, steer(st.dir, UP, 0.5)), H * 0.055, { petals: 5, pale: 0.85, keepPivot: true, phase: ph }), 1)
    }
  }
  m.at()
}
