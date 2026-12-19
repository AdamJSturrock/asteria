// Families 10-14: Passionflowers (passiontrap), Fringeblooms, Cupclusters, Nightblooms, Prismblooms.
import { add, clamp, cross, curve, dist, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { tune } from '../core/color.js'
import { PROFILES, spiral, surface, turned } from '../core/shapes.js'
import { ORGANS } from './organs.js'
import {
  aroundFrame, atPath, basalFoliage, cleanPath, clearOf, crystalPetal, dressCalyx,
  facingFrame, fanVein, foot, groundRoots, holdPivot, mixc,
  nectarDrop, outDir, prismSpectrum, rooted, safeFrame, sculptPetal, sculptStalk, solidTube, stamen, stemLeaf, tint, UP,
} from './blooms2.js'

// ===========================================================================
// 10. PASSIONFLOWERS (passiontrap) — radial banded filaments, stacked rings, 3-fold stigmas
// ===========================================================================

function passionOptions(rng, ctx) {
  const g = ctx.g, pal = ctx.pal
  return {
    coronaN: clamp(Math.round(g.filaments ?? rng.int(48, 66)), 32, 72),
    bands: rng.int(3, 5),
    wave: rng.range(0.35, 0.85),
    curl: rng.range(-0.9, 1.1),
    coronaLen: rng.range(0.58, 0.84),
    bandA: tint(pal.base, 0.3),
    bandB: [0.96, 0.96, 0.98],
    bandC: pal.disc,
    seed: rng.range(0, 99),
  }
}

/** One intricate banded passionflower of radius R on frame f (grows along +y). */
export function passionHead(ctx, m, f, R, o, { open = 1, phase = 0, res = 1 } = {}) {
  const { rng, pal, lit } = ctx, r0 = R * 0.14
  holdPivot(m, f.o, f.y, () => {
    // Three broad cupped involucre bracts cradling a flared saucer receptacle behind the flower.
    dressCalyx(ctx, m, f, r0, {
      sepals: 3, sepalLen: 2.5, sepalTilt: mix(0.4, 1.62, open), sepalW: 0.48, sepalCurl: 0.15, dark: 0.72, glow: 0.08, phase,
      profile: [[0, -0.75], [0.45, -0.6], [0.85, -0.2], [1.22, 0.35], [1.26, 0.65], [0.95, 0.92], [0, 0.96]],
    })

    if (open < 0.35) {
      // Ribbed pointed passionflower bud.
      const sh = { width: 0.44, at: 0.42, tip: 'point', cup: 1.35, reflex: -0.3, keel: 0.8 }
      for (let i = 0; i < 5; i++) {
        sculptPetal(ctx, m, aroundFrame(f, i / 5 * TAU + phase * 3, 0.26, r0 * 0.65, r0 * 0.2), R * 0.56, sh, {
          phase: phase + i / 5, sway: 0.04, nu: 5, nv: 7,
          paint: (s, y) => m.skin(0.55, 0.45).ink(mixc(pal.leafAt(0.3), pal.backAt(0.55), smooth(0.25, 0.9, y)), 0.55 + 0.45 * y).glow(),
        })
      }
      return
    }

    // 5 outer keeled sepals + 5 alternating broad petals forming a rich darker 10-rayed star dish behind the banded corona.
    const nuP = Math.max(4, Math.round(6 * res)), nvP = Math.max(6, Math.round(9 * res))
    for (let i = 0; i < 10; i++) {
      const sepal = i % 2 === 0, a = i / 10 * TAU + phase * 2
      const sh = { width: sepal ? 0.24 : 0.28, at: 0.48, tip: sepal ? 'acute' : 'round', cup: 0.26, reflex: 0.14, curl: sepal ? 0.16 : 0.08, keel: sepal ? 0.8 : 0.35 }
      sculptPetal(ctx, m, aroundFrame(f, a, sepal ? 1.44 : 1.38, r0 * 0.9, r0 * (sepal ? 0.32 : 0.42)), R * (sepal ? 0.98 : 0.92), sh, {
        phase: (phase + a / TAU) % 1, sway: 0.06, nu: nuP, nv: nvP,
        paint: (s, y) => {
          const vn = fanVein(s, y, 4)
          const c = sepal ? mixc(tint(pal.backAt(0.22 + y * 0.6), 0.78), pal.rim, vn * 0.28) : mixc(tint(pal.discAt(0.16 + y * 0.68), 0.82), pal.rim, vn * 0.26)
          m.skin(0.75, 0.45, 0.12).ink(c, 0.52 + 0.48 * y).glow(pal.glow, (1 - smooth(0, 0.32, y)) * 0.48 * lit)
        },
      })
    }

    // Closed solid lit nectar moat disc nestled flush inside the flared receptacle saucer (j=0..1 seals underside, j=2..nvM faces up).
    m.at(f, r0 * 1.22)
    const nvM = 6
    surface(m, ctx.sides(20), nvM, (u, v) => {
      const a = u * TAU, j = Math.round(v * nvM)
      if (j === 0) return [0, 0.38, 0]
      if (j === 1) return [Math.cos(a), 0.42, Math.sin(a)]
      const q = clamp((j - 2) / (nvM - 2)), r = 1 - q
      return [Math.cos(a) * r, 0.54 + 0.08 * Math.sin(r * Math.PI), Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const j = Math.round(v * nvM), q = j < 2 ? 0 : clamp((j - 2) / (nvM - 2))
        m.flex(0).skin(0.65, 0.8).ink(mixc(pal.throat, pal.rim, q * 0.4)).glow(pal.glow, (0.58 + 0.4 * (1 - q)) * lit)
      },
    })
    m.at()

    // Crisp high-contrast zebra-banded colour function for the radial corona rings.
    const bandCols = [tint(o.bandA, 0.55), o.bandB, o.bandC, pal.throat]
    const bandInk = t => {
      const x = t * o.bands, idx = Math.min(o.bands - 1, x | 0), u = x - idx
      return mixc(bandCols[idx % 4], bandCols[(idx + 1) % 4], smooth(0.84, 0.97, u))
    }

    // STACKED CORONA RING 1 (Outer): bold wavy radially zebra-striped sunburst filaments.
    const n1 = Math.max(24, ctx.count(Math.round(o.coronaN * res)))
    for (let i = 0; i < n1; i++) {
      const a = i / n1 * TAU + rng.range(-0.03, 0.03), q = aroundFrame(f, a, 1.34 + rng.range(-0.05, 0.05), r0 * 1.02, r0 * 0.62)
      const L = R * o.coronaLen * rng.range(0.92, 1.06), steps = ctx.k(7, 4), pts = []
      let p = q.o, d = q.y
      for (let j = 0; j <= steps; j++) {
        const t = j / steps; pts.push(p); p = mad(p, d, L / steps)
        d = norm(add(rotate(d, q.x, o.curl * 1.15 / steps * t), mul(cross(d, q.x), Math.sin(t * 9 + a * 3) * o.wave * 1.5 / steps)))
      }
      m.at()
      solidTube(m, cleanPath(pts), {
        keepRoot: true, sides: 4, cap: 'point', radius: t => R * 0.0145 * (1.2 - 0.62 * t),
        paint: t => m.flex(L * 0.14, t, (phase + a / TAU) % 1).skin(0.68, 0.58).ink(bandInk(t), 0.58 + 0.42 * t)
          .glow(t > 0.72 ? pal.glow2 : pal.glow, (t > 0.72 ? 0.85 : 0.2 + 0.36 * Math.sin(t * o.bands * Math.PI) ** 4) * lit),
      })
    }

    // STACKED CORONA RING 2 (Mid): shorter raised banded ring layered directly above Ring 1.
    const n2 = Math.max(16, ctx.count(Math.round(o.coronaN * 0.62 * res)))
    for (let i = 0; i < n2; i++) {
      const a = (i + 0.5) / n2 * TAU, q = aroundFrame(f, a, 0.94, r0 * 0.82, r0 * 0.7)
      const L = R * o.coronaLen * 0.54, steps = 5, pts = []
      let p = q.o, d = q.y
      for (let j = 0; j <= steps; j++) { const t = j / steps; pts.push(p); p = mad(p, d, L / steps); d = rotate(d, q.x, -0.35 / steps) }
      m.at()
      solidTube(m, cleanPath(pts), {
        keepRoot: true, sides: 4, cap: 'round', radius: t => R * 0.012 * (1.1 - 0.45 * t),
        paint: t => m.flex(L * 0.1, t, (phase + a / TAU + 0.25) % 1).skin(0.7, 0.68).ink(bandInk(1 - t)).glow(pal.glow2, (0.28 + 0.66 * t * t) * lit),
      })
    }

    // STACKED CORONA RING 3 (Inner operculum): tight upright glowing palisade guarding the central column.
    const n3 = Math.max(12, ctx.count(Math.round(22 * res)))
    for (let i = 0; i < n3; i++) {
      const a = i / n3 * TAU, q = aroundFrame(f, a, 0.32, r0 * 0.52, r0 * 0.68)
      stamen(ctx, m, q.o, q.y, R * 0.16, {
        r: R * 0.009, steps: 3, droop: 0, curl: 0, antherScale: 1.8, antherKind: 'ball',
        phase: (phase + a / TAU) % 1, sway: 0.04, filInk: t => mixc(o.bandA, pal.rim, t), antherGlow: 0.9,
      })
    }

    // CENTRAL COLUMN (androgynophore) + 5 hinged paddle-anthers + glossy ovary + 3-FOLD CLUB STIGMAS!
    const colH = R * 0.42, cTop = mad(f.o, f.y, colH), cMid = mad(f.o, f.y, colH * 0.76)
    m.at()
    solidTube(m, [mad(f.o, f.y, r0 * 0.4), mad(f.o, f.y, colH * 0.5), cTop], {
      keepRoot: true, sides: ctx.sides(10), cap: 'round',
      radius: t => R * mix(0.058, 0.04, t) * (1 + 0.25 * Math.exp(-t * 8)),
      paint: t => m.flex(0).skin(0.45, 0.65).ink(mixc(pal.throat, pal.leafAt(0.55), t), 0.6 + 0.4 * t).glow(pal.glow, (1 - t) * 0.35 * lit),
    })
    // 5-fold horizontal stamens with oversized glowing paddle anthers.
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + phase * 3, q = aroundFrame({ ...f, o: cMid }, a, 1.38, R * 0.03, 0)
      const stPts = [q.o, mad(q.o, q.y, R * 0.12), add(mad(q.o, q.y, R * 0.25), mul(f.y, -R * 0.05))]
      m.at()
      solidTube(m, cleanPath(stPts), {
        keepRoot: true, sides: 5, cap: 'round', radius: t => R * mix(0.017, 0.011, t),
        paint: t => m.flex(R * 0.04, t, (phase + i / 5) % 1).skin(0.5, 0.65).ink(mixc(pal.leafAt(0.5), pal.rim, t)).glow(),
      })
      // Hinged broad glowing pollen paddle-anther perpendicular to stamen arm!
      const e = stPts[2], tan = norm(cross(f.y, q.y))
      turned(m, mad(e, tan, -R * 0.075), tan, R * 0.042, [[0, 0], [0.65, 0.35], [1.0, 1.5], [1.0, 2.5], [0.65, 3.3], [0, 3.6]], {
        sides: 6, section: t => 0.72 + 0.35 * Math.abs(Math.sin(t)),
        paint: v => m.flex(R * 0.04, 1, (phase + i / 5) % 1).skin(0.55, 0.7, 0.15).ink(mixc(pal.tip, pal.glow2, 0.55), 0.85).glow(pal.glow2, 0.92 * lit),
      })
    }
    // Glossy 3-ribbed central ovary atop the column.
    turned(m, mad(cTop, f.y, -R * 0.02), f.y, R * 0.088, PROFILES.ball, {
      sides: ctx.sides(12), section: t => 1 + 0.08 * Math.cos(t * 3),
      paint: v => m.flex(0).skin(0.35, 0.85, 0.25).ink(mixc(pal.leafAt(0.45), pal.rim, v), 0.65 + 0.35 * v).glow(pal.glow, 0.22 * lit),
    })
    // THREE-FOLD STIGMAS: 3 unmistakable curved arms at 120° crowned with glowing velvet hammer-pads!
    const ovTop = mad(cTop, f.y, R * 0.14)
    for (let i = 0; i < 3; i++) {
      const a = (i + 0.5) / 3 * TAU + phase * 3, q = aroundFrame({ ...f, o: ovTop }, a, 0.68, R * 0.02, 0)
      const pts = [q.o, add(mad(q.o, q.y, R * 0.13), mul(f.y, R * 0.05)), add(mad(q.o, q.y, R * 0.27), mul(f.y, -R * 0.02))]
      m.at()
      solidTube(m, cleanPath(pts), {
        keepRoot: true, sides: 6, cap: 'round', radius: t => R * mix(0.015, 0.024, t),
        paint: t => m.flex(R * 0.04, t, (phase + i / 3) % 1).skin(0.45, 0.75).ink(mixc(pal.throat, o.bandA, t * 0.65)).glow(pal.glow, t * 0.45 * lit),
      })
      const tip = pts[2], td = norm(sub(tip, pts[1]))
      turned(m, mad(tip, td, -R * 0.02), td, R * 0.046, rooted([[0.5, 0], [1.15, 0.55], [1.2, 1.0], [0.75, 1.35], [0, 1.45]], 0.15), {
        sides: ctx.sides(8),
        paint: v => m.flex(R * 0.04, 1, (phase + i / 3) % 1).skin(0.55, 0.85, 0.25).ink(mixc(pal.throat, pal.tip, v * 0.75)).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
      })
    }
  })
  m.at()
}

/** 3-lobed palmate passionvine leaf on a stem point (part = 0). */
function passionLeaf(ctx, m, q, out, L, ph) {
  const { pal } = ctx, p0 = mad(q.p, out, q.r * 0.5)
  const dir = norm(add(mul(out, 0.85), [0, 0.35, 0])), side = norm(cross(UP, dir))
  const sh = { width: 0.28, at: 0.45, tip: 'point', cup: 0.24, reflex: 0.38, keel: 0.7 }
  const paintL = (s, v) => {
    const vn = fanVein(s, v, 5)
    m.skin(0.45, 0.58).ink(mixc(tint(pal.leafAt(0.12 + v * 0.48), 0.78), pal.top, vn * 0.35), 0.55 + 0.45 * v).glow()
  }
  m.bind(q.flex, q.phase)
  sculptPetal(ctx, m, facingFrame(p0, dir, UP), L, sh, { phase: ph, sway: 0.07, nu: 4, nv: 7, stem: true, paint: paintL })
  for (const sg of [-1, 1]) {
    const ld = norm(add(mul(dir, 0.58), mul(side, sg * 0.82)))
    sculptPetal(ctx, m, facingFrame(p0, ld, UP), L * 0.74, sh, { phase: ph + sg * 0.08, sway: 0.07, nu: 4, nv: 6, stem: true, paint: paintL })
  }
}

/** Helical curling vine tendril springing from a thicket cane (part = 0 stem round its root). */
function vineTendril(ctx, m, q, out, L, ph) {
  const { pal, lit } = ctx, N = ctx.k(20, 10), f = safeFrame(mad(q.p, out, q.r * 0.6), norm(add(out, [0, 0.35, 0])))
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N, a = t * TAU * 3.2, rr = L * 0.085 * smooth(0.15, 0.45, t) * (1.08 - t * 0.35)
    return add(f.o, add(mul(f.y, t * L), add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr))))
  })
  m.at().bind(q.flex, q.phase)
  solidTube(m, cleanPath(pts), {
    keepRoot: true, sides: 4, cap: 'point', radius: t => Math.max(ctx.height * 0.0018, L * 0.016 * (1.15 - 0.7 * t)),
    paint: t => m.root(pts[Math.min(N, Math.round(t * N))], UP, false).flex(L * 0.16, t, ph).skin(0.45, 0.6).ink(pal.leafAt(0.2 + t * 0.5)).glow(pal.glow, smooth(0.75, 1, t) * 0.3 * lit),
  })
}

export function buildPassiontrap(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ trellis_arch: 3, pillar: 2.6, thicket_crown: 2.4, solitary_vine: 2.2 }))
  const o = ctx.once('passiontrap', r => passionOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.01, H * 0.025), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.8, 1.3)
  groundRoots(ctx, m, foot(r0 * 0.9))

  const placed = [], allStalks = []
  // Check exact flower-dish cylinder (z along face, rho perpendicular) so the parent stalk strictly behind headP passes cleanly while any stalk beside/in front of the dish is rejected.
  const dishClearOfStalks = (headP, out, R, isBud) => {
    const pad = r0 * 1.4, zMin = -(isBud ? R * 0.2 : R * 0.24) - pad, zMax = R * 0.68 + pad, rMax = R * (isBud ? 0.52 : 1.06) + pad
    for (const sp of allStalks) {
      const dx = sp[0] - headP[0], dy = sp[1] - headP[1], dz = sp[2] - headP[2]
      const z = dx * out[0] + dy * out[1] + dz * out[2]
      if (z < zMin || z > zMax) continue
      const rx = dx - out[0] * z, ry = dy - out[1] * z, rz = dz - out[2] * z
      if (rx * rx + ry * ry + rz * rz < rMax * rMax) return false
    }
    return true
  }
  // Place leaves and tendrils at offset nodes strictly outside every flower's beating sphere so nothing ever slips.
  const clearRay = (p0, dir, L, pad) => [0.3, 0.6, 0.9, 1.05].every(u => clearOf(placed, mad(p0, dir, L * u), pad, H * 0.02))
  const dressFoliage = (st, count, rNode) => {
    const fMin = st.f0 ?? 0, fMax = st.bind[0]
    for (let i = 0; i < count; i++) {
      const t = mix(0.18, 0.86, (i + 0.5) / count), s = atPath(st.pts, t), fl = mix(fMin, fMax, t)
      const a = a0 + i * GOLDEN + 2.1
      for (const ang of [a, a + Math.PI * 0.65, a - Math.PI * 0.65]) {
        const out = norm([Math.cos(ang), 0.16, Math.sin(ang)]), L = H * 0.17
        if (!clearRay(s.p, out, L, L * 0.45)) continue
        passionLeaf(ctx, m, { p: s.p, dir: s.d, r: rNode, flex: fl, phase: st.bind[1] }, out, L, ang / TAU)
        const tOut = norm(add(mul(out, -0.7), [0, 0.45, 0])), Lt = H * 0.2
        if (clearRay(s.p, tOut, Lt, Lt * 0.25)) {
          vineTendril(ctx, m, { p: s.p, dir: s.d, r: rNode, flex: fl, phase: st.bind[1] }, tOut, Lt, (ang / TAU + 0.4) % 1)
        }
        break
      }
    }
  }
  const dressCane = (st, nFlowers, Rbase, res, outAt) => {
    const fMin = st.f0 ?? 0, fMax = st.bind[0]
    for (let i = 0; i < nFlowers; i++) {
      const u = nFlowers > 1 ? i / (nFlowers - 1) : 0.5, t = mix(0.28, 0.94, u), s = atPath(st.pts, t), fl = mix(fMin, fMax, t)
      const out = norm(outAt(s, i, t))
      const isBud = i === nFlowers - 1 && nFlowers > 3
      const R = Rbase * mix(1.08, 0.8, u)
      // Step pedicel cleanly away from the cane so the flat 10-rayed dish & beating corona never graze any stem.
      const pedL = R * (isBud ? 0.52 : 0.78)
      const headP = mad(s.p, out, pedL), center = mad(headP, out, R * 0.16), boundR = R * (isBud ? 0.62 : 1.15)
      if (headP[1] < H * 0.24 || !clearOf(placed, center, boundR, H * 0.03)) continue
      if (!dishClearOfStalks(headP, out, R, isBud)) continue
      placed.push({ p: center, r: boundR })
      sculptStalk(ctx, m, [s.p, lerp(s.p, headP, 0.5), headP], r0 * 0.46, r0 * 0.35, { f0: fl, f1: fl + 0.03, ph: st.bind[1], flare: 0, sides: 5, inside: r0 * 0.6 })
      m.bind(fl + 0.03, st.bind[1])
      passionHead(ctx.fork(`pf${Math.round(t * 99)}_${i}`), m, safeFrame(headP, out, UP), R, o, { open: isBud ? 0.2 : 1, phase: (st.bind[1] + i * 0.17) % 1, res })
    }
  }

  if (plan === 'trellis_arch') {
    // Twin organic climbing canes arching into a thicket arbor; flowers push strictly OUTWARD from the arch!
    const span = H * mix(0.36, 0.5, g.spread), X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const canes = []
    for (const sg of [-1, 1]) {
      const pts = curve([mul(X, sg * r0 * 0.45), add(mul(X, sg * span), add(mul(Z, sg * H * 0.06), [0, H * 0.46, 0])), add(mul(X, sg * span * 0.58), add(mul(Z, -sg * H * 0.05), [0, H * 0.88, 0])), add(mul(Z, sg * r0 * 2.5), [0, H * 0.96, 0])], ctx.k(24, 10))
      const st = sculptStalk(ctx, m, pts, r0 * 1.35, r0 * 0.5, { f0: 0, f1: 0.36, ph: sg > 0 ? 0.1 : 0.6, ribs: 6, dark: 0.68 })
      allStalks.push(...st.pts); canes.push({ st, sg })
    }
    for (const { st, sg } of canes) {
      dressCane(st, 3, H * 0.165 * sz, 0.76, (s, i, t) => {
        const horiz = Math.hypot(s.p[0], s.p[2]) > 1e-4 ? norm([s.p[0], 0, s.p[2]]) : mul(X, sg)
        const side = i % 2 === 0 ? 0.45 : -0.45
        return add(mul(horiz, 0.88), add(mul(Z, side * sg), [0, t > 0.72 ? 0.82 : 0.26, 0]))
      })
    }
    for (const { st } of canes) dressFoliage(st, 3, r0 * 0.8)
  } else if (plan === 'pillar') {
    // Twining woody vine spiralling up a curved thicket post; every bloom faces strictly radially AWAY from the post!
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const post = sculptStalk(ctx, m, curve([[0, 0, 0], add(mul(X, H * 0.08), [0, H * 0.34, 0]), add(mul(Z, H * 0.07), [0, H * 0.68, 0]), add(mul(X, -H * 0.04), [0, H * 0.94, 0])], ctx.k(24, 10)), r0 * 1.5, r0 * 0.45, { f0: 0, f1: 0.36, ph: 0.1, ribs: 7, dark: 0.58 })
    const N = ctx.k(42, 18), vPts = Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, a = a0 + t * TAU * 2.4, q = atPath(post.pts, t), rad = r0 * mix(1.65, 0.62, t)
      return [q.p[0] + Math.cos(a) * rad, q.p[1], q.p[2] + Math.sin(a) * rad]
    })
    const vine = sculptStalk(ctx, m, vPts, r0 * 0.7, r0 * 0.34, { f0: 0, f1: 0.36, ph: 0.1, ribs: 5, dark: 0.78 })
    allStalks.push(...post.pts, ...vine.pts)
    dressCane(vine, 5, H * 0.165 * sz, 0.76, (s, i, t) => {
      const pq = atPath(post.pts, t), rad = sub([s.p[0], 0, s.p[2]], [pq.p[0], 0, pq.p[2]])
      const out = len(rad) > 1e-4 ? norm(rad) : [Math.cos(a0 + i * GOLDEN), 0, Math.sin(a0 + i * GOLDEN)]
      return add(out, [0, 0.28, 0])
    })
    dressFoliage(vine, 4, r0 * 0.6)
  } else if (plan === 'solitary_vine') {
    const X = [Math.cos(a0), 0, Math.sin(a0)], R = H * 0.3 * sz
    const top = add(mul(X, H * 0.14), [0, H * 0.74, 0]), face = norm(add(mul(X, 0.78), [0, 0.62, 0]))
    const st = sculptStalk(ctx, m, curve([[0, 0, 0], add(mul(X, -H * 0.1), [0, H * 0.32, 0]), add(mul(X, H * 0.04), [0, H * 0.54, 0]), mad(top, face, -R * 0.52), top], ctx.k(24, 10)), r0 * 1.3, r0 * 0.62, { f0: 0, f1: 0.38, ph: 0.15, ribs: 6, dark: 0.7 })
    allStalks.push(...st.pts)
    placed.push({ p: mad(top, face, R * 0.16), r: R * 1.15 })
    m.bind(0.38, 0.15); passionHead(ctx.fork('psh0'), m, safeFrame(top, face, UP), R, o, { open: 1, phase: 0.15, res: 1 })
    const sb = atPath(st.pts, 0.54), bo = norm([-X[2], 0.35, X[0]]), bp = mad(sb.p, bo, H * 0.22), bR = R * 0.44
    if (clearOf(placed, mad(bp, bo, bR * 0.16), bR * 0.7, H * 0.03)) {
      placed.push({ p: mad(bp, bo, bR * 0.16), r: bR * 0.7 })
      sculptStalk(ctx, m, [sb.p, lerp(sb.p, bp, 0.5), bp], r0 * 0.6, r0 * 0.38, { f0: 0.54 * 0.38, f1: 0.3, ph: 0.15, flare: 0, inside: r0 })
      m.bind(0.3, 0.15); passionHead(ctx.fork('psb'), m, safeFrame(bp, bo, UP), bR, o, { open: 0.2, phase: 0.5, res: 0.6 })
    }
    dressFoliage(st, 3, r0 * 0.9)
  } else {
    // Thicket crown: forking gnarly thicket canes holding 4-5 shield-like passionflowers cleanly clear of all canes and leaves.
    const forkP = [0, H * 0.3, 0], k = clamp(Math.round(g.arms ?? 4), 3, 5), branches = []
    const tr = sculptStalk(ctx, m, curve([[0, 0, 0], [0, H * 0.15, 0], forkP], ctx.k(10, 5)), r0 * 1.5, r0 * 1.05, { f0: 0, f1: 0.14, ph: 0.1, dark: 0.66 })
    allStalks.push(...tr.pts)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.16, 0.16), out = [Math.cos(a), 0, Math.sin(a)]
      const sp = H * mix(0.28, 0.44, g.spread), h = H * (i === 0 ? 0.84 : rng.range(0.58, 0.78)), R = H * (i === 0 ? 0.2 : 0.16) * sz
      const top = [out[0] * sp, h, out[2] * sp], face = norm(add(mul(out, 0.82), [0, 0.58, 0]))
      const center = mad(top, face, R * 0.16)
      if (!clearOf(placed, center, R * 1.15, H * 0.03) || !dishClearOfStalks(top, face, R, false)) continue
      const bPts = curve([forkP, add(lerp(forkP, top, 0.5), [0, H * 0.05, 0]), mad(top, face, -R * 0.45), top], ctx.k(16, 7))
      if (bPts.some(bp => placed.some(o => dist(bp, o.p) < o.r + r0))) continue
      placed.push({ p: center, r: R * 1.15 })
      const st = sculptStalk(ctx, m, bPts, r0 * 0.85, r0 * 0.46, { f0: 0.14, f1: 0.38, ph: 0.1, flare: 0.1, inside: r0 * 1.1, dark: 0.7 })
      allStalks.push(...st.pts.slice(0, -3)); branches.push(st)
      m.bind(0.38, 0.1); passionHead(ctx.fork('ptc' + i), m, safeFrame(top, face, UP), R, o, { open: 1, phase: i / k, res: 0.76 })
    }
    for (const st of branches) dressFoliage(st, 2, r0 * 0.65)
  }
  m.at()
}

ORGANS.passiontrap = (ctx, m, f, R) => passionHead(ctx, m, f, R * 1.1, ctx.once('passiontrap', r => passionOptions(r, ctx)), { phase: ctx.rng.next(), res: 0.78 })

// ===========================================================================
// 11. FRINGEBLOOMS — petals split into delicate lace & drifting anemone fringes
// ===========================================================================

function fringeOptions(rng, ctx) {
  const g = ctx.g, pal = ctx.pal
  return {
    petals: clamp(Math.round(g.petals ?? rng.int(10, 15)), 7, 16),
    layers: rng.weighted({ 2: 5, 3: 2 }),
    splits: clamp(Math.round(g.fringes ?? rng.int(5, 7)), 4, 8),
    fringeLen: rng.range(0.65, 1.05),
    droop: rng.range(0.35, 0.95),
    driftBias: rng.range(0.25, 0.75),
    laceBeads: rng.chance(0.75),
    veinColor: tune(pal.disc, -0.2, 1.35),
    seed: rng.range(0, 99),
  }
}

/**
 * One petal split into lace and long drifting anemone fringes.
 * Blade grid columns align 1-to-1 with scalloped fringe peaks, every fringe flares radially outward in its own sector
 * (never looping back into the stalk), and blade + ribbon + tip share ONE continuous (amp, along, phase) law.
 */
function fringePetal(ctx, m, f, headCenter, totalL, baseFrac, width, splits, o, { phase = 0, amp = totalL * 0.2, res = 1 } = {}) {
  const { rng, pal, lit, height: H } = ctx
  const nSp = Math.max(3, Math.round(splits * res))
  const bladeL = totalL * baseFrac, fringeL = totalL * (1 - baseFrac) * o.fringeLen
  const nu = Math.max(6, nSp * 2), nv = Math.max(5, Math.round(6 * res))
  const edgePts = []
  const localBlade = (u, v) => {
    const s = (u - 0.5) * 2
    const notch = Math.abs(Math.cos(u * Math.PI * nSp)) // 0 at fringe peak (k+0.5)/nSp, 1 at deep lace notch k/nSp
    const w = width * mix(0.16, 1, Math.sin(clamp(v) * Math.PI * 0.62) ** 0.72) * (1 - 0.06 * notch * smooth(0.6, 1, v))
    const scallop = -0.09 * notch * smooth(0.6, 1, v)
    const y = (v + scallop) * bladeL
    const z = 0.34 * (s * s) * w - 0.2 * v * v * bladeL
    return [s * w * 0.5, y, z]
  }
  m.at(f, 1)
  surface(m, nu, nv, localBlade, {
    thin: true,
    paint: (u, v) => {
      const s = (u - 0.5) * 2, vn = fanVein(s, v, 5)
      const rim = smooth(0.75, 1, v)
      const c = mixc(pal.throat, pal.discAt(clamp(0.16 + v * 0.7)), smooth(0.06, 0.75, v))
      m.flex(amp, v * 0.38, phase).skin(0.86, 0.48, 0.22)
        .ink(mixc(c, pal.rim, vn * 0.32 + rim * 0.26), 0.5 + 0.5 * v)
        .glow(pal.glow, clamp((1 - v) ** 2 * 0.55 + vn * 0.3 + rim * 0.28) * lit)
    },
  })
  // Collect exact scalloped peak root positions & outgoing tangents right along v = 1 of the blade.
  for (let k = 0; k < nSp; k++) {
    const u = (k + 0.5) / nSp
    const p1 = m.world(localBlade(u, 1)), p0 = m.world(localBlade(u, 0.7))
    edgePts.push({ p: p1, d: norm(sub(p1, p0)), s: (u - 0.5) * 2, k })
  }
  m.at()

  // Long undulating lace fringes streaming radially outward & softly downward like glowing sea-anemone arms!
  const steps = ctx.k(Math.round(9 * res), 5)
  const floorY = Math.max(H * 0.14, headCenter[1] - totalL * 0.85)
  for (const e of edgePts) {
    const L = fringeL * (1.06 - Math.abs(e.s) * 0.28) * rng.range(0.88, 1.1)
    const rad = sub([e.p[0], 0, e.p[2]], [headCenter[0], 0, headCenter[2]])
    const radOut = len(rad) > 1e-4 ? norm(rad) : [f.y[0], 0, f.y[2]]
    // Steer gently outward + drooping + light breeze drift so fringes stay in their own sector clear of the stalk.
    const goal = norm(add(mul(radOut, 0.72), add([0, -o.droop * 0.72, 0], mul(ctx.drift, o.driftBias * 0.32))))
    const pts = [], q0 = o.seed + e.k * 1.9 + phase * 7
    let p = e.p, d = norm(add(e.d, mul(f.x, e.s * 0.26)))
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      pts.push(p)
      p = mad(p, d, L / steps)
      if (p[1] < floorY) p = [p[0], floorY, p[2]]
      const wob = Math.sin(t * 7.2 + q0) * 0.14 * (0.25 + t)
      d = norm(add(steer(d, goal, 1.65 / steps * (0.35 + t)), mul(f.x, wob * 0.8)))
    }
    const clean = cleanPath(pts), nf = clean.length - 1
    // Delicate flat lace ribbon peeling cleanly off the scalloped blade peak and tapering to a fine anemone tip!
    const w0 = width / nSp * 0.62
    const rawSide = cross(d, f.z), sideEnd = len(rawSide) > 1e-4 ? norm(rawSide) : perp(d)
    const sideAlign = sideEnd[0] * f.x[0] + sideEnd[1] * f.x[1] + sideEnd[2] * f.x[2] < 0 ? mul(sideEnd, -1) : sideEnd
    surface(m, 2, nf, (u, v) => {
      const j = Math.round(v * nf), qp = clean[j], s = (u - 0.5) * 2
      const side = norm(lerp(f.x, sideAlign, v))
      const bw = w0 * (1 - v * 0.84) * (1 + 0.22 * Math.sin(v * 14 + q0))
      const ruff = Math.sin(v * 15 + q0 + s) * bw * 0.38 * v
      return add(qp, add(mul(side, s * bw * 0.5), mul(f.z, ruff)))
    }, {
      thin: true,
      paint: (u, v) => {
        const al = mix(0.38, 1, v)
        const col = mixc(pal.discAt(clamp(0.45 + v * 0.5)), pal.threadAt(v), smooth(0.35, 1, v))
        m.flex(amp, al, phase).skin(0.9, 0.55, 0.25).ink(col, 0.65 + 0.35 * v)
          .glow(v > 0.68 ? pal.glow2 : pal.glow, (0.2 + v ** 2.1 * 0.78) * lit)
      },
    })
    if (o.laceBeads) {
      const tip = clean[nf], td = norm(sub(tip, clean[Math.max(0, nf - 1)]))
      turned(m, mad(tip, td, -totalL * 0.01), td, totalL * (e.k % 2 === 0 ? 0.019 : 0.014), rooted(PROFILES.drop), {
        sides: 5, paint: () => m.flex(amp, 1, phase).skin(0.75, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, 0.95 * lit),
      })
    }
  }
}

/** One fringebloom flower of radius R on frame f. */
export function fringeBloomHead(ctx, m, f, R, o, { phase = 0, res = 1 } = {}) {
  const { rng, pal, lit } = ctx, r0 = R * 0.13, hanging = f.y[1] < -0.5
  holdPivot(m, f.o, f.y, () => {
    dressCalyx(ctx, m, f, r0, { sepals: 5, sepalLen: 2.3, sepalTilt: 1.4, sepalW: 0.2, dark: 0.76, glow: 0.12, phase })
    // Blazing velvet nectar cup & curved stamen fountain at the heart.
    m.at(f, r0)
    turned(m, [0, 0.65, 0], UP, 0.68, rooted(PROFILES.bead), {
      sides: ctx.sides(10),
      paint: v => m.flex(0).skin(0.7, 0.82).ink(mixc(pal.throat, pal.tip, v)).glow(pal.glow, (0.6 + 0.38 * v) * lit),
    })
    m.at()
    const ns = Math.max(8, ctx.count(Math.round(14 * res)))
    for (let i = 0; i < ns; i++) {
      const a = i / ns * TAU + phase * 3, q = aroundFrame(f, a, 0.42, r0 * 0.45, r0 * 0.85)
      stamen(ctx, m, q.o, q.y, R * 0.36 * rng.range(0.85, 1.12), {
        r: R * 0.0085, steps: 5, curl: -0.3, axis: q.x, antherScale: 2.3, antherKind: 'drop',
        phase: (phase + Math.sin(a) * 0.06 + 1) % 1, sway: 0.12, filGlow: 0.32, antherGlow: 0.94,
      })
    }
    // 2-3 layered whorls of cupped split-lace anemone petals angled cleanly forward of the stalk so fringes never touch stems.
    const headAmp = R * 0.18
    for (let layer = 0; layer < o.layers; layer++) {
      const frac = o.layers > 1 ? layer / (o.layers - 1) : 0
      const k = Math.max(6, Math.round(o.petals * mix(0.64, 0.46, frac) * res))
      const tilt = mix(hanging ? 1.12 : 1.22, 0.68, frac), L = R * mix(1.1, 0.76, frac)
      for (let i = 0; i < k; i++) {
        const a = (i + layer * 0.5) / k * TAU + rng.range(-0.04, 0.04) + phase * 2
        fringePetal(ctx, m, aroundFrame(f, a, tilt, r0 * mix(0.85, 0.55, frac), r0 * mix(0.32, 0.66, frac)), f.o, L * rng.range(0.94, 1.06), 0.44, L * 0.31, o.splits, o, {
          phase: (phase + Math.sin(a) * 0.06 + 1) % 1, amp: headAmp, res,
        })
      }
    }
  })
  m.at()
}

export function buildFringebloom(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ anemone_plume: 2.8, fountain: 3, chandelier_drift: 2.4, tiered_lace: 2.2 }))
  const o = ctx.once('fringebloom', r => fringeOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.007, H * 0.018), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.8, 1.24)
  groundRoots(ctx, m, foot(r0 * 0.9))
  basalFoliage(ctx, m, [0, 0, 0], { n: 8, len: H * 0.21, width: 0.14, tilt: 1.08, kind: 'strap', r0: r0 * 1.4 })

  const placed = [], allStalks = []
  const headClear = (p, R, droopOff = 0) => {
    const c = [p[0], p[1] - droopOff, p[2]], rad = R * 1.32
    return clearOf(placed, c, rad, H * 0.03) && allStalks.every(sp => dist(sp, c) >= R * 1.15 + r0 * 1.5)
  }

  if (plan === 'anemone_plume') {
    const specs = [
      { a: a0, R: H * 0.3 * sz, h: H * 0.8, sp: H * 0.09, res: 0.95 },
      { a: a0 + 2.75, R: H * 0.19 * sz, h: H * 0.5, sp: H * 0.42, res: 0.74 },
    ]
    const k = rng.int(1, 2)
    for (let i = 0; i < k; i++) {
      const { a, R, h, sp, res } = specs[i]
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp], face = norm([Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45])
      const pts = curve([[Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45], [top[0] * 0.35, h * 0.45, top[2] * 0.35], mad(top, face, -R * 0.28), top], ctx.k(20, 8))
      if (!headClear(top, R, R * 0.18)) continue
      if (pts.slice(0, -4).some(sp2 => placed.some(q => dist(sp2, q.p) < q.r + r0))) continue
      placed.push({ p: [top[0], top[1] - R * 0.18, top[2]], r: R * 1.32 })
      const st = sculptStalk(ctx, m, pts, r0 * 1.25, r0 * 0.55, { f0: 0, f1: 0.45, ph: a / TAU })
      allStalks.push(...st.pts.slice(0, -4))
      if (i === 0) {
        const mid = atPath(st.pts, 0.3)
        stemLeaf(ctx, m, { p: mid.p, dir: mid.d, r: r0 * 0.9, flex: 0.14, phase: a / TAU }, [Math.cos(a + 1.8), 0, Math.sin(a + 1.8)], H * 0.16, { width: 0.16, reflex: 0.58 })
      }
      m.bind(0.45, a / TAU); fringeBloomHead(ctx.fork('fa' + i), m, safeFrame(top, face), R, o, { phase: a / TAU, res })
    }
  } else if (plan === 'chandelier_drift') {
    // Wide-sweeping shepherd's-crook canes ending vertically downward so hanging anemone skirts dangle in pure open air!
    const k = 3
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.14, 0.14), out = [Math.cos(a), 0, Math.sin(a)]
      const sp = H * mix(0.44, 0.56, g.spread), h = H * rng.range(0.82, 0.95), R = H * rng.range(0.15, 0.18) * clamp(sz, 0.85, 1.12)
      const apex = [out[0] * sp * 0.56, h * 1.0, out[2] * sp * 0.56]
      const over = [out[0] * sp * 1.0, h * 0.96, out[2] * sp * 1.0]
      const end = [out[0] * sp * 1.15, h * 0.82, out[2] * sp * 1.15]
      const pts = curve([[out[0] * r0 * 0.45, 0, out[2] * r0 * 0.45], [out[0] * sp * 0.15, h * 0.45, out[2] * sp * 0.15], [out[0] * sp * 0.36, h * 0.84, out[2] * sp * 0.36], apex, over, end], ctx.k(24, 10))
      const c = [end[0], end[1] - R * 0.55, end[2]]
      if (i > 0 && (!clearOf(placed, c, R * 1.32, H * 0.04) || allStalks.some(sp2 => dist(sp2, c) < R * 1.2 + r0 * 2))) continue
      placed.push({ p: c, r: R * 1.32 })
      const st = sculptStalk(ctx, m, pts, r0 * 1.1, r0 * 0.44, { f0: 0, f1: 0.46, ph: a / TAU })
      allStalks.push(...st.pts.slice(0, Math.floor(st.pts.length * 0.6)))
      m.bind(0.46, a / TAU)
      fringeBloomHead(ctx.fork('fc' + i), m, safeFrame(end, [0, -1, 0]), R, { ...o, droop: 0.9 }, { phase: a / TAU, res: 0.72 })
    }
  } else if (plan === 'tiered_lace') {
    const forkP = [0, H * 0.32, 0], k = clamp(Math.round(g.arms ?? 4), 3, 4)
    const tr = sculptStalk(ctx, m, curve([[0, 0, 0], [0, H * 0.16, 0], forkP], ctx.k(12, 6)), r0 * 1.4, r0 * 0.95, { f0: 0, f1: 0.14, ph: 0.1 })
    allStalks.push(...tr.pts)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU, sp = i === 0 ? H * 0.08 : H * mix(0.32, 0.46, g.spread)
      const h = H * (i === 0 ? 0.88 : rng.range(0.56, 0.72)), R = H * (i === 0 ? 0.2 : 0.16) * sz
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp], face = norm([Math.cos(a) * (i === 0 ? 0.25 : 0.62), 1, Math.sin(a) * (i === 0 ? 0.25 : 0.62)])
      const pts = curve([forkP, add(lerp(forkP, top, 0.5), [0, H * 0.04, 0]), mad(top, face, -R * 0.24), top], ctx.k(14, 6))
      if (!headClear(top, R, R * 0.18)) continue
      if (pts.slice(0, -4).some(sp2 => placed.some(q => dist(sp2, q.p) < q.r + r0))) continue
      placed.push({ p: [top[0], top[1] - R * 0.18, top[2]], r: R * 1.32 })
      const st = sculptStalk(ctx, m, pts, r0 * 0.8, r0 * 0.42, { f0: 0.14, f1: 0.44, ph: 0.1, flare: 0.1, inside: r0 * 1.1 })
      allStalks.push(...st.pts.slice(0, -4))
      m.bind(0.44, 0.1); fringeBloomHead(ctx.fork('ft' + i), m, safeFrame(top, face), R, o, { phase: i / k, res: 0.7 })
    }
  } else {
    // Fountain: 3-4 well-spaced arching stems spraying outward into a drifting cloud of fringed blooms.
    const k = clamp(Math.round(g.arms ?? 4), 3, 4)
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, a = a0 + i * GOLDEN
      const R = H * mix(0.21, 0.15, q) * sz, sp = H * mix(0.08, 0.44, q) * (0.76 + 0.42 * g.spread)
      const h = H * mix(0.86, 0.48, q) * rng.range(0.92, 1.06), top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      const face = norm([Math.cos(a) * mix(0.25, 0.72, q), 1, Math.sin(a) * mix(0.25, 0.72, q)])
      const pts = curve([[Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45], [top[0] * 0.4, h * 0.48, top[2] * 0.4], mad(top, face, -R * 0.24), top], ctx.k(16, 7))
      if (!headClear(top, R, R * 0.18)) continue
      if (pts.slice(0, -4).some(sp2 => placed.some(q2 => dist(sp2, q2.p) < q2.r + r0))) continue
      placed.push({ p: [top[0], top[1] - R * 0.18, top[2]], r: R * 1.32 })
      const st = sculptStalk(ctx, m, pts, r0 * mix(1.15, 0.72, q), r0 * 0.44, { f0: 0, f1: 0.46, ph: a / TAU })
      allStalks.push(...st.pts.slice(0, -4))
      m.bind(0.46, a / TAU); fringeBloomHead(ctx.fork('ff' + i), m, safeFrame(top, face), R, o, { phase: a / TAU, res: 0.7 })
    }
  }
  m.at()
}

ORGANS.fringebloom = (ctx, m, f, R) => fringeBloomHead(ctx, m, f, R * 1.1, ctx.once('fringebloom', r => fringeOptions(r, ctx)), { phase: ctx.rng.next(), res: 0.72 })

// ===========================================================================
// 12. CUPCLUSTERS — clusters of small cup flowers each holding a drop of liquid light
// ===========================================================================

function cupOptions(rng, ctx) {
  const g = ctx.g, pal = ctx.pal
  return {
    cups: clamp(Math.round(g.cups ?? rng.int(16, 26)), 10, 30),
    petals: rng.pick([5, 5, 6]),
    depth: rng.range(0.46, 0.72),
    overflow: rng.chance(0.55),
    lightColor: rng.chance(0.5) ? pal.glow2 : pal.glow,
    tip: rng.pick(['round', 'notch', 'point']),
    seed: rng.range(0, 99),
  }
}

/** One small jewel-like waxy cup flower holding a plump drop of glowing liquid light. */
export function cupFlower(ctx, m, f, R, o, { phase = 0, spill = false } = {}) {
  const { pal, lit } = ctx, nP = o.petals, r0 = R * 0.24
  holdPivot(m, f.o, f.y, () => {
    dressCalyx(ctx, m, f, r0, { sepals: nP, sepalLen: 1.9, sepalTilt: 1.2, sepalW: 0.34, dark: 0.72, glow: 0.06, phase })
    // Deep cupped waxy petals forming a cozy translucent chalice bowl.
    const sh = { width: 0.56, at: 0.56, tip: o.tip, notch: 0.08, claw: 0.14, clawLen: 0.02, cup: 1.15, cupEnd: 0.72, reflex: 0.14, curl: 0.22, keel: 0.25 }
    const proj = add([0, -1, 0], mul(f.y, f.y[1])), low = len(proj) > 1e-3 ? norm(proj) : f.x
    let bestAt = null, bestDot = -2, bestPh = phase
    for (let i = 0; i < nP; i++) {
      const a = i / nP * TAU + phase * 4, pPh = (phase + i / nP) % 1
      const pf = aroundFrame(f, a, o.depth, r0 * 0.65, r0 * 0.28)
      const at = sculptPetal(ctx, m, pf, R * 0.98, sh, {
        phase: pPh, sway: 0.05, nu: 5, nv: 7,
        paint: (s, y) => {
          const innerLit = (1 - smooth(0.15, 0.85, y)) ** 1.3, rim = smooth(0.84, 1, Math.max(Math.abs(s), y))
          const c = mixc(tint(pal.throat, 0.75), tint(pal.discAt(clamp(0.14 + y * 0.66)), 0.58), smooth(0.08, 0.72, y))
          m.skin(0.68, 0.84, 0.24).ink(mixc(c, pal.rim, rim * 0.36), 0.42 + 0.58 * y)
            .glow(o.lightColor, clamp(innerLit * 0.56 + rim * 0.28) * lit)
        },
      })
      const sc = pf.y[0] * low[0] + pf.y[1] * low[1] + pf.y[2] * low[2]
      if (sc > bestDot) { bestDot = sc; bestAt = at; bestPh = pPh }
    }
    // Plump drop of glowing liquid light nestled inside the cup (bright inner core + glossy glass meniscus dome!).
    m.at(f, R)
    turned(m, [0, 0.18, 0], UP, 0.36, [[0, 0], [0.75, 0.12], [0.98, 0.52], [0.85, 0.92], [0.45, 1.15], [0, 1.22]], {
      sides: ctx.sides(10),
      paint: v => m.flex(0).skin(0.75, 1, 0.25).ink(mixc(pal.tip, [1, 1, 0.95], 0.35 + 0.3 * v), 1).glow(o.lightColor, (0.78 + 0.22 * v) * lit),
    })
    surface(m, ctx.sides(14), ctx.k(7, 4), (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), rad = 0.52 * sb
      return [Math.cos(a) * rad, 0.18 + (1 - Math.cos(b)) * 0.36, Math.sin(a) * rad]
    }, {
      loop: true, glass: true,
      paint: (u, v) => m.flex(0).skin(0.86, 1, 0.5).ink(mixc(pal.rim, pal.tip, 0.55 + 0.35 * v), 1).glow(pal.glow2, (0.28 + 0.45 * v) * lit),
    })
    m.at()
    // Tiny ring of glowing pollen stamens rooted firmly inside the chalice receptacle and curving round the liquid light.
    for (let i = 0; i < nP; i++) {
      const a = (i + 0.5) / nP * TAU + phase * 4, q = aroundFrame(f, a, 0.54, R * 0.19, R * 0.15)
      stamen(ctx, m, q.o, q.y, R * 0.56, {
        r: R * 0.025, steps: 3, droop: 0, curl: -0.25, axis: q.x, antherScale: 1.9, antherKind: 'ball',
        phase: (phase + i / nP) % 1, sway: 0.05, antherGlow: 0.9,
      })
    }
    // Optional drop of liquid light welling directly off the lowest petal lip.
    if (spill && o.overflow && bestAt) {
      nectarDrop(ctx, m, bestAt(0.5, 0.96), [0, -1, 0], R * 0.16, { phase: bestPh, sway: R * 0.98 * 0.05, along: 0.96, glowK: 1 })
    }
  })
  m.at()
}

/** Build an organic two-tier branching hydrangea corymb of cup flowers with a lush leafy bract collar below. */
function cupDomeCluster(ctx, m, hub, axis, clusterR, nCups, cupR, o, flex, stemPh) {
  const { rng, height: H } = ctx, f = safeFrame(hub, axis), n = Math.max(8, ctx.count(nCups)), placed = []
  // Subtle collar of downward-swept waxy bracts well below the cluster on elevated domes (never touching outer cups).
  if (hub[1] > H * 0.32 && clusterR > H * 0.14) {
    const nb = clusterR > H * 0.22 ? 5 : 4
    for (let i = 0; i < nb; i++) {
      const a = i / nb * TAU + o.seed * 0.3, out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
      stemLeaf(ctx, m, { p: mad(hub, f.y, -cupR * 0.85), dir: f.y, r: Math.max(H * 0.006, cupR * 0.14), flex, phase: stemPh }, out, Math.min(clusterR * 0.4, cupR * 2.0), { width: 0.34, heart: true, up: -0.45, reflex: 0.65, gloss: 0.72 })
    }
  }
  // 4-5 secondary sub-hubs branch naturally out from the main hub instead of stiff umbrella spokes!
  const nSub = clusterR > H * 0.22 ? 5 : 3, subs = []
  for (let k = 0; k < nSub; k++) {
    const a = k / nSub * TAU + o.seed, out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const subP = add(hub, add(mul(out, clusterR * 0.44), mul(f.y, clusterR * 0.28)))
    sculptStalk(ctx, m, curve([hub, add(lerp(hub, subP, 0.5), mul(f.y, clusterR * 0.06)), subP], 6), Math.max(H * 0.005, cupR * 0.18), Math.max(H * 0.0036, cupR * 0.13), {
      f0: flex, f1: clamp(flex + 0.03), ph: stemPh, flare: 0, sides: 5, ribs: 0, inside: cupR * 0.22,
    })
    subs.push({ p: subP, a })
  }
  spiral(n, (i, q, a) => {
    const rad = q * clusterR, h = Math.cos(q * Math.PI * 0.46) * clusterR * 0.74 + cupR * 0.5
    const out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const p = add(hub, add(mul(out, rad), mul(f.y, h)))
    if (p[1] < H * 0.04 || !clearOf(placed, p, cupR * 0.74, H * 0.004)) return
    placed.push({ p, r: cupR * 0.74 })
    const dir = norm(add(mul(f.y, 1.05 - q * 0.34), mul(out, q * 0.9)))
    // Nearest sub-hub feeds the outer cups, while the main hub feeds central crown cups.
    let src = hub, f0s = flex
    if (q > 0.36) {
      let best = subs[0], bd = dist(p, subs[0].p)
      for (const s of subs) { const d = dist(p, s.p); if (d < bd) { bd = d; best = s } }
      src = best.p; f0s = clamp(flex + 0.03)
    }
    const mid = add(lerp(src, p, 0.5), mul(f.y, cupR * 0.22))
    sculptStalk(ctx, m, curve([src, mid, p], 6), Math.max(H * 0.0036, cupR * 0.13), Math.max(H * 0.0026, cupR * 0.095), {
      f0: f0s, f1: clamp(flex + 0.05), ph: stemPh, flare: 0, sides: 5, ribs: 0, inside: cupR * 0.18,
    })
    m.bind(clamp(flex + 0.05), stemPh)
    cupFlower(ctx.fork(`cc${Math.round(hub[1] * 99)}_${i}`), m, safeFrame(p, dir), cupR * rng.range(0.88, 1.12), o, {
      phase: (stemPh + a / TAU) % 1, spill: q > 0.68 && i % 3 === 0,
    })
  })
}

export function buildCupcluster(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ dome_corymb: 2.2, tiered_bouquet: 3, cascading_spray: 2.8, cushion_bed: 2.6 }))
  const o = ctx.once('cupcluster', r => cupOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.01, H * 0.025), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.8, 1.3)
  groundRoots(ctx, m, foot(r0 * 0.9))
  basalFoliage(ctx, m, [0, 0, 0], { n: 8, len: H * 0.28, width: 0.25, tilt: 1.05, kind: 'spoon', gloss: 0.72, r0: r0 * 1.4 })

  if (plan === 'dome_corymb') {
    const hub = [Math.cos(a0) * H * 0.09, H * 0.56, Math.sin(a0) * H * 0.09]
    const st = sculptStalk(ctx, m, curve([[0, 0, 0], [-hub[0] * 0.45, H * 0.26, -hub[2] * 0.45], [hub[0] * 0.75, H * 0.44, hub[2] * 0.75], hub], ctx.k(20, 8)), r0 * 1.4, r0 * 0.82, { f0: 0, f1: 0.34, ph: 0.1, ribs: 6 })
    for (let i = 0; i < 4; i++) {
      const t = mix(0.24, 0.74, i / 3), s = atPath(st.pts, t), a = a0 + i * GOLDEN
      stemLeaf(ctx, m, { p: s.p, dir: s.d, r: r0, flex: t * 0.34, phase: 0.1 }, [Math.cos(a), 0, Math.sin(a)], H * 0.18, { width: 0.28, heart: true, gloss: 0.72 })
    }
    cupDomeCluster(ctx, m, hub, UP, H * 0.36 * mix(0.84, 1.16, g.spread), Math.round(o.cups * 1.15), H * 0.078 * sz, o, 0.34, 0.1)
  } else if (plan === 'tiered_bouquet') {
    const forkP = [0, H * 0.28, 0], k = rng.int(3, 4), placed = []
    sculptStalk(ctx, m, curve([[0, 0, 0], [0, H * 0.14, 0], forkP], ctx.k(10, 5)), r0 * 1.5, r0 * 1.05, { f0: 0, f1: 0.12, ph: 0.1 })
    for (let i = 0; i < k; i++) {
      const a = a0 + i * GOLDEN, isTop = i === 0
      const clR = H * (isTop ? 0.2 : 0.15) * sz, sp = isTop ? H * 0.04 : H * mix(0.24, 0.36, g.spread)
      const h = H * (isTop ? 0.72 : rng.range(0.46, 0.62)), hub = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, hub, clR * 1.05, H * 0.02)) continue
      placed.push({ p: hub, r: clR * 1.05 })
      const axis = norm([Math.cos(a) * (isTop ? 0.12 : 0.42), 1, Math.sin(a) * (isTop ? 0.12 : 0.42)])
      sculptStalk(ctx, m, curve([forkP, lerp(forkP, hub, 0.5), hub], ctx.k(14, 6)), r0 * 0.9, r0 * 0.58, { f0: 0.12, f1: 0.34, ph: 0.1, flare: 0.1, inside: r0 * 1.1 })
      cupDomeCluster(ctx.fork('tb' + i), m, hub, axis, clR * 1.14, Math.round(o.cups * (isTop ? 0.58 : 0.42)), H * 0.08 * sz, o, 0.34, 0.1)
    }
  } else if (plan === 'cascading_spray') {
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]], span = H * mix(0.32, 0.48, g.spread)
    const pts = curve([[0, 0, 0], add(mul(X, span * 0.2), [0, H * 0.5, 0]), add(mul(X, span * 0.68), [0, H * 0.88, 0]), add(mul(X, span * 1.18), [0, H * 0.66, 0])], ctx.k(26, 10))
    const st = sculptStalk(ctx, m, pts, r0 * 1.35, r0 * 0.42, { f0: 0, f1: 0.45, ph: 0.1, ribs: 6 })
    const n = clamp(ctx.count(Math.round(o.cups * 0.75)), 10, 18), cupR = H * 0.082 * sz, placed = []
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1), t = mix(0.34, 0.98, u), s = atPath(st.pts, t), a = i * GOLDEN
      const out = norm(add(mul(Z, Math.cos(a)), add(mul(X, Math.sin(a) * 0.6), [0, 0.45, 0])))
      const p = mad(s.p, out, cupR * mix(1.8, 0.9, u))
      if (p[1] < H * 0.12 || !clearOf(placed, p, cupR * 0.82, H * 0.008)) continue
      placed.push({ p, r: cupR * 0.82 })
      sculptStalk(ctx, m, [s.p, lerp(s.p, p, 0.5), p], r0 * 0.42, r0 * 0.28, { f0: t * 0.45, f1: t * 0.45 + 0.04, ph: 0.1, flare: 0, sides: 5, inside: r0 * 0.5 })
      const dir = norm(add(out, [0, 0.9, 0]))
      m.bind(t * 0.45 + 0.04, 0.1)
      cupFlower(ctx.fork('cs' + i), m, safeFrame(p, dir), cupR * mix(1.08, 0.72, u), o, { phase: a / TAU, spill: i % 3 === 0 })
    }
  } else {
    // Cushion bed: low lush mound of branching short stems packed with glowing liquid-light chalices.
    const hub = [0, H * 0.24, 0]
    sculptStalk(ctx, m, [[0, 0, 0], [0, H * 0.12, 0], hub], r0 * 1.6, r0 * 1.15, { f0: 0, f1: 0.12, ph: 0.1 })
    cupDomeCluster(ctx, m, hub, UP, H * 0.42 * mix(0.8, 1.15, g.spread), o.cups, H * 0.092 * sz, o, 0.12, 0.1)
  }
  m.at()
}

ORGANS.cupcluster = (ctx, m, f, R) => {
  const o = ctx.once('cupcluster', r => cupOptions(r, ctx))
  cupDomeCluster(ctx, m, f.o, f.y, R * 0.72, 9, R * 0.28, o, m.b[0], m.b[1])
}

// ===========================================================================
// 13. NIGHTBLOOMS ('dryland') — dull armored day-buds, colossal pale moon flowers
// ===========================================================================

function nightOptions(rng, ctx) {
  const g = ctx.g, pal = ctx.pal
  const dryBark = mixc([0.21, 0.165, 0.125], pal.stemAt(0.22), 0.28)
  const paleCol = mixc(pal.discAt(0.78), [0.95, 0.96, 0.92], 0.58)
  return {
    petals: clamp(Math.round(g.petals ?? rng.int(10, 14)), 8, 16),
    stamens: clamp(Math.round(g.stamens ?? rng.int(55, 85)), 36, 90),
    stigmaRays: rng.int(7, 11),
    outerCurl: rng.range(0.65, 1.35),
    dryBark,
    dryDark: tint(dryBark, 0.54),
    paleCol,
    moonGlow: mixc(pal.glow, [0.92, 0.96, 0.85], 0.35),
    seed: rng.range(0, 99),
  }
}

/** Tightly closed, dull scaly armored day-bud sitting on a dryland stem. */
function closedDayBud(ctx, m, f, R, o, phase = 0) {
  const { lit } = ctx
  holdPivot(m, f.o, f.y, () => {
    m.at(f, R)
    // Heavy dull armored spindle bud wrapped in dark overlapping dusty desert bracts.
    turned(m, [0, -0.1, 0], UP, 0.36, [[0, 0], [0.55, 0.15], [0.96, 0.9], [1.08, 1.75], [0.82, 2.55], [0.32, 3.15], [0, 3.45]], {
      sides: ctx.sides(12), section: (a, v) => 1 + 0.1 * Math.abs(Math.sin(a * 5 + v * 12)),
      paint: v => {
        const crack = smooth(0.86, 1, v)
        m.flex(0).skin(0.06 + crack * 0.42, 0.1 + crack * 0.28, 0)
          .ink(mixc(o.dryDark, o.paleCol, crack * 0.62), 0.5 + 0.5 * v)
          .glow(o.moonGlow, crack * 0.45 * lit)
      },
    })
    m.at()
    // Twelve crisp angled armored desert bracts spiralling up and flaring slightly at their dry pointed tips.
    for (let i = 0; i < 12; i++) {
      const a = i * GOLDEN + o.seed, k = i / 11
      sculptPetal(ctx, m, aroundFrame(f, a, mix(0.46, 0.22, k), R * mix(0.32, 0.24, k), R * mix(0.12, 0.72, k)), R * mix(0.5, 0.38, k), {
        width: 0.38, at: 0.34, tip: 'acute', cup: 0.92, reflex: 0.12, curl: 0.24, keel: 0.95,
      }, {
        phase: (phase + a / TAU) % 1, sway: 0.02, nu: 4, nv: 5,
        paint: (s, y) => m.skin(0.06, 0.1).ink(mixc(o.dryDark, o.dryBark, y * 0.85), 0.5 + 0.5 * y).glow(),
      })
    }
  })
  m.at()
}

/** One colossal pale luminous moon-flower bursting open from a dryland floral tube! */
export function nightMoonHead(ctx, m, f, R, o, { phase = 0, res = 1 } = {}) {
  const { rng, pal, lit } = ctx, tubeL = R * 0.65
  holdPivot(m, f.o, f.y, () => {
    // Dull scaly exterior floral neck carrying the enormous bloom out from the stem, closed at both ends.
    const neckPts = [mad(f.o, f.y, -R * 0.05), mad(f.o, f.y, tubeL * 0.5), mad(f.o, f.y, tubeL)]
    m.at()
    solidTube(m, neckPts, {
      keepRoot: true, sides: ctx.sides(12), cap: 'round',
      radius: t => R * mix(0.11, 0.22, t ** 1.8) * Math.sqrt(smooth(0, 0.16, t)),
      paint: t => m.flex(0).skin(0.14 + t * 0.2, 0.18).ink(mixc(o.dryDark, o.dryBark, t), 0.55 + 0.45 * t).glow(),
    })
    const topF = { ...f, o: neckPts[2] }
    // Armored dryland calyx scales flaring back at the base of the moon-bloom.
    dressCalyx(ctx, m, topF, R * 0.21, {
      sepals: 7, sepalLen: 2.8, sepalTilt: 1.85, sepalW: 0.22, sepalCurl: 0.45, dark: 0.45, glow: 0, phase,
    })

    // Whorl 0 (Outer Halo): long narrow spidery recurved tepals flaring wide like a moonbeam corona without hooking back into the stem.
    const nOut = Math.max(8, Math.round(o.petals * 1.15 * res))
    for (let i = 0; i < nOut; i++) {
      const a = i / nOut * TAU + phase * 2
      sculptPetal(ctx, m, aroundFrame(topF, a, 1.48, R * 0.2, R * 0.02), R * 1.04 * rng.range(0.92, 1.08), {
        width: 0.13, at: 0.35, tip: 'acute', cup: 0.15, reflex: 0.34, curl: o.outerCurl * 0.58, keel: 0.5,
      }, {
        phase: (phase + a / TAU) % 1, sway: 0.12, nu: 4, nv: Math.max(6, Math.round(9 * res)),
        paint: (s, y) => {
          const c = mixc(mixc(o.dryBark, pal.backAt(0.65), 0.6), o.paleCol, smooth(0.1, 0.75, y))
          m.skin(0.84, 0.42, 0.18).ink(c, 0.6 + 0.4 * y).glow(o.moonGlow, clamp((1 - y) * 0.25 + smooth(0.75, 1, y) * 0.35) * lit)
        },
      })
    }

    // Whorls 1-3: Huge sumptuous overlapping layers of ghostly luminous pale moon-petals!
    const nuP = Math.max(5, Math.round(7 * res)), nvP = Math.max(7, Math.round(10 * res))
    for (let layer = 0; layer < 3; layer++) {
      const frac = layer / 2, k = Math.max(6, Math.round(o.petals * mix(1, 0.72, frac) * res))
      const tilt = mix(1.28, 0.64, frac), L = R * mix(1.02, 0.74, frac)
      const sh = {
        width: mix(0.32, 0.38, frac), at: 0.54, tip: 'point', claw: 0.08, clawLen: 0.04,
        cup: mix(0.45, 0.82, frac), reflex: mix(0.38, -0.05, frac), curl: mix(0.35, -0.1, frac),
        ruffle: 0.08, waves: 4, keel: 0.28,
      }
      for (let i = 0; i < k; i++) {
        const a = (i + layer * 0.5) / k * TAU + rng.range(-0.04, 0.04) + phase * 2
        sculptPetal(ctx, m, aroundFrame(topF, a, tilt, R * mix(0.18, 0.11, frac), R * mix(0.05, 0.12, frac)), L * rng.range(0.95, 1.05), sh, {
          phase: (phase + a / TAU) % 1, sway: 0.1, nu: nuP, nv: nvP,
          paint: (s, y) => {
            const vn = fanVein(s, y, 5), q = Math.abs(s)
            const throat = (1 - smooth(0, 0.45, y)) ** 1.6, edge = smooth(0.78, 1, Math.max(q, y))
            const c = mixc(mixc(pal.throat, o.paleCol, smooth(0.08, 0.52, y)), [0.98, 0.99, 0.96], edge * 0.45 + vn * 0.25)
            const g = clamp(throat * 0.92 + edge * 0.48 + vn * 0.26 + 0.14) * lit
            m.skin(0.92, 0.5, 0.22).ink(c, 0.62 + 0.38 * y).glow(throat > 0.4 ? pal.glow2 : o.moonGlow, g)
          },
        })
      }
    }

    // Blazing moonlit nectar cup + exuberant fountain of pale glowing stamens + multi-rayed star stigma!
    m.at(topF, R * 0.2)
    turned(m, [0, 0.05, 0], UP, 1, [[0, 0], [0.7, 0.2], [1.0, 0.65], [0.85, 0.9], [0, 0.85]], {
      sides: ctx.sides(12), paint: v => m.flex(0).skin(0.8, 0.8).ink(pal.tip, 1).glow(pal.glow2, (0.65 + 0.35 * v) * lit),
    })
    m.at()
    const ns = Math.max(24, ctx.count(Math.round(o.stamens * res)))
    for (let i = 0; i < ns; i++) {
      const k = i / ns, a = i * GOLDEN + o.seed, q = aroundFrame(topF, a, mix(0.28, 0.95, k ** 0.7), R * mix(0.05, 0.15, k), R * 0.14)
      stamen(ctx, m, q.o, q.y, R * mix(0.46, 0.64, k) * rng.range(0.88, 1.12), {
        r: R * 0.007, steps: 5, droop: 0.12, curl: -0.38, axis: q.x, antherScale: 2.4, antherKind: 'ball',
        phase: (phase + a / TAU) % 1, sway: 0.14,
        filInk: t => mixc(o.paleCol, pal.tip, t), antherInk: () => pal.tip, filGlow: 0.42, antherGlow: 0.96,
      })
    }
    const sty = stamen(ctx, m, mad(topF.o, topF.y, R * 0.12), topF.y, R * 0.76, {
      r: R * 0.02, steps: 6, droop: 0, curl: 0, antherScale: 1.5, antherKind: 'ball', phase, sway: 0.08, filGlow: 0.55, antherGlow: 1,
    })
    for (let i = 0; i < o.stigmaRays; i++) {
      const a = i / o.stigmaRays * TAU, q = aroundFrame(safeFrame(sty.end, sty.dir), a, 1.05, 0, 0)
      turned(m, q.o, q.y, R * 0.026, rooted(PROFILES.club), {
        sides: 5, paint: () => m.flex(R * 0.76 * 0.08, 1, phase).skin(0.75, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * lit),
      })
    }
  })
  m.at()
}

/** Swollen gnarled bottle-caudex anchored into the desert floor with deep dryland bark furrows & crown scales (part = 0). */
function desertCaudex(ctx, m, base, ch, cr, ua, ph, dryColor) {
  const { rng } = ctx, cPts = curve([base, [base[0] + Math.cos(ua) * cr * 0.25, ch * 0.46, base[2] + Math.sin(ua) * cr * 0.25], [base[0] + Math.cos(ua) * cr * 0.12, ch, base[2] + Math.sin(ua) * cr * 0.12]], ctx.k(20, 9))
  const nu = ctx.sides(20), nv = cPts.length - 1, seed = rng.range(0, 99)
  m.at().bind(0, ph).flex(0).glow()
  // Closed gnarled desert bottle-belly: flared root buttresses at y=0, furrowed bark belly, collared woody crown.
  const profR = t => cr * (0.78 + 0.64 * Math.sin(clamp(t * 1.15) * Math.PI) ** 1.2 + 0.28 * Math.exp(-t * 12)) * mix(1.06, 0.38, t ** 1.35)
  surface(m, nu, nv + 2, (u, v) => {
    const a = u * TAU
    if (v < 0.001) return [base[0], 0, base[2]]
    if (v > 0.999) return [cPts[nv][0], cPts[nv][1] + cr * 0.06, cPts[nv][2]]
    const t = clamp((v - 1 / (nv + 2)) / (1 - 2 / (nv + 2))), q = atPath(cPts, t)
    const furrow = 1 + 0.14 * Math.cos(a * 11 + t * 4.2 + seed) + 0.08 * Math.sin(t * 20 - a * 4 + seed) + 0.05 * Math.sin(t * 32)
    const r = profR(t) * furrow
    return [q.p[0] + Math.cos(a) * r, q.p[1], q.p[2] + Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, t = clamp(v), groove = Math.abs(Math.cos(a * 5.5 + t * 2.1 + seed * 0.5)) ** 2
      const ring = 0.5 + 0.5 * Math.sin(t * 32)
      const c = dryColor(t).map(x => x * (0.86 + 0.18 * ring) * (1 - groove * 0.34))
      const q = atPath(cPts, t)
      m.root(q.p, UP, false).bind(t * 0.12, ph).flex(0).skin(0.04, 0.09).ink(ctx.mark(c, p, t), ctx.ground(p)).glow()
    },
  })
  // Short spiny dryland crown scales dressing the woody branch-fork collar.
  const crown = cPts[nv]
  m.at().bind(0.12, ph)
  for (let i = 0; i < 7; i++) {
    const a = ua + i / 7 * TAU
    sculptPetal(ctx, m, aroundFrame(safeFrame(crown, UP), a, 1.05, cr * 0.32, -cr * 0.08), cr * 0.62, {
      width: 0.34, at: 0.3, tip: 'acute', cup: 0.55, reflex: 0.25, keel: 0.9,
    }, {
      phase: ph, sway: 0.02, nu: 3, nv: 4, stem: true,
      paint: (s, y) => m.skin(0.05, 0.1).ink(dryColor(0.35 + y * 0.5), 0.55 + 0.45 * y).glow(),
    })
  }
  m.at()
  return { top: crown, pts: cPts }
}

export function buildNightbloom(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ caudex: 3, desert_candelabra: 2.8, rosette_spire: 2.4, twin_urn: 2.2 }))
  const o = ctx.once('nightbloom', r => nightOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.018, H * 0.044), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.82, 1.25)
  groundRoots(ctx, m, foot(r0 * 0.9))
  const dryColor = t => mixc(o.dryDark, o.dryBark, t)

  if (plan === 'caudex' || plan === 'twin_urn') {
    const count = plan === 'twin_urn' ? 2 : 1, placed = [], stemObs = []
    for (let u = 0; u < count; u++) {
      const ua = a0 + u * Math.PI + rng.range(-0.25, 0.25), off = u === 0 ? 0 : H * 0.24
      const base = [Math.cos(ua) * off, 0, Math.sin(ua) * off]
      const ch = H * (u === 0 ? 0.46 : 0.34), cr = H * (u === 0 ? 0.125 : 0.095)
      if (u > 0) {
        const ry = r0 * 0.8
        sculptStalk(ctx, m, [[0, ry, 0], [base[0] * 0.5, ry * 1.4, base[2] * 0.5], [base[0], ry, base[2]]], r0 * 1.3, r0 * 1.1, {
          f0: 0, f1: 0, ph: 0.25, ribs: 7, glow: 0, flare: 0, soft: 0.05, gloss: 0.12, colorFn: dryColor,
        })
      }
      const caud = desertCaudex(ctx, m, base, ch, cr, ua, u * 0.5, dryColor)
      for (const p of caud.pts) stemObs.push({ p, r: cr * 1.25 })
      const crown = caud.top, branches = u === 0 ? rng.int(3, 4) : 3
      for (let i = 0; i < branches; i++) {
        const a = ua + i / branches * TAU + rng.range(-0.16, 0.16), out = [Math.cos(a), 0, Math.sin(a)]
        const isBloom = i < (u === 0 ? 2 : 1)
        const bL = H * (isBloom ? rng.range(0.3, 0.38) : rng.range(0.2, 0.28))
        const end = add(crown, add(mul(out, bL * 0.82), [0, bL * (isBloom ? 0.78 : 0.52), 0]))
        const R = H * (isBloom ? (i === 0 && u === 0 ? 0.22 : 0.18) : 0.11) * sz
        const dir = norm(add(mul(out, 0.72), [0, 0.7, 0]))
        // Check TRUE bloom/bud volumetric center (after floral neck) AND branch path against ALL placed blooms, buds, and caudexes!
        const center = mad(end, dir, R * (isBloom ? 0.65 : 0.42)), boundR = R * (isBloom ? 1.18 : 0.6)
        const bPts = curve([crown, add(lerp(crown, end, 0.5), [out[0] * H * 0.04, H * 0.03, out[2] * H * 0.04]), mad(end, dir, -R * 0.18), end], ctx.k(14, 6))
        if (!clearOf(placed, center, boundR, H * 0.03)) continue
        if (stemObs.some(so => dist(so.p, center) < boundR * 0.92 + so.r)) continue
        if (bPts.some(bp => placed.some(o => dist(bp, o.p) < o.r + r0))) continue
        placed.push({ p: center, r: boundR })
        const bst = sculptStalk(ctx, m, bPts, cr * 0.28, cr * 0.13, {
          f0: 0.12, f1: 0.26, ph: u * 0.5, ribs: 6, glow: 0, flare: 0.1, inside: cr * 0.35, soft: 0.05, gloss: 0.12, colorFn: dryColor,
        })
        for (const p of bst.pts.slice(0, -2)) stemObs.push({ p, r: cr * 0.25 })
        m.bind(0.26, u * 0.5)
        if (isBloom) nightMoonHead(ctx.fork(`nc${u}_${i}`), m, safeFrame(end, dir, UP), R, o, { phase: a / TAU, res: i === 0 ? 0.95 : 0.72 })
        else closedDayBud(ctx.fork(`nb${u}_${i}`), m, safeFrame(end, dir), R, o, a / TAU)
      }
    }
  } else if (plan === 'rosette_spire') {
    // Armored stiff dull dryland sword rosette sending up a curving stalk with dull day-buds + 1 colossal moon-bloom!
    basalFoliage(ctx, m, [0, 0, 0], { n: rng.int(12, 16), len: H * 0.3, width: 0.18, tilt: 1.14, kind: 'sword', dark: 0.48, gloss: 0.14, r0: r0 * 1.8 })
    const R = H * 0.26 * sz, top = [Math.cos(a0) * H * 0.12, H * 0.7, Math.sin(a0) * H * 0.12]
    const face = norm([Math.cos(a0) * 0.68, 0.74, Math.sin(a0) * 0.68])
    const placed = [{ p: mad(top, face, R * 0.65), r: R * 1.18 }]
    const st = sculptStalk(ctx, m, curve([[0, 0, 0], [top[0] * 0.25, H * 0.34, top[2] * 0.25], mad(top, face, -R * 0.32), top], ctx.k(20, 8)), r0 * 1.25, r0 * 0.56, {
      f0: 0, f1: 0.32, ph: 0.15, ribs: 8, glow: 0, soft: 0.06, gloss: 0.14, colorFn: dryColor,
    })
    for (let i = 0; i < 3; i++) {
      const t = mix(0.36, 0.64, i / 2), s = atPath(st.pts, t), a = a0 + 1.5 + i * 2.1
      const out = norm([Math.cos(a), 0.34, Math.sin(a)]), bp = mad(s.p, out, H * 0.17)
      const Rb = H * 0.11 * sz, bCenter = mad(bp, out, Rb * 0.42)
      if (!clearOf(placed, bCenter, Rb * 0.6, H * 0.035)) continue
      if (st.pts.some(sp => dist(sp, bCenter) < Rb * 0.65 + r0)) continue
      placed.push({ p: bCenter, r: Rb * 0.6 })
      sculptStalk(ctx, m, [s.p, bp], r0 * 0.46, r0 * 0.32, { f0: t * 0.32, f1: t * 0.32 + 0.04, ph: 0.15, flare: 0, inside: r0 * 0.6, soft: 0.06, gloss: 0.12, colorFn: dryColor })
      m.bind(t * 0.32 + 0.04, 0.15); closedDayBud(ctx.fork('rb' + i), m, safeFrame(bp, out), Rb, o, a / TAU)
    }
    m.bind(0.32, 0.15); nightMoonHead(ctx.fork('rhero'), m, safeFrame(top, face, UP), R, o, { phase: 0.15, res: 1 })
  } else {
    // Desert candelabra: gnarled woody dry shrub carrying closed dull day-buds below and 2-3 enormous luminous moon-flowers above!
    const forkP = [0, H * 0.28, 0], k = clamp(Math.round(g.arms ?? 5), 4, 5), placed = [], stemObs = []
    const tr = sculptStalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.02, H * 0.14, Math.sin(a0) * H * 0.02], forkP], ctx.k(12, 6)), r0 * 1.6, r0 * 1.1, { f0: 0, f1: 0.12, ph: 0.1, ribs: 9, glow: 0, soft: 0.05, gloss: 0.12, colorFn: dryColor })
    for (const p of tr.pts) stemObs.push({ p, r: r0 * 1.4 })
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.14, 0.14), isBloom = i < 2
      const sp = H * (isBloom ? mix(0.2, 0.38, i) : mix(0.3, 0.42, (i - 2) / 2)) * mix(0.84, 1.12, g.spread)
      const h = H * (isBloom ? mix(0.72, 0.56, i) : rng.range(0.38, 0.48))
      const R = H * (isBloom ? mix(0.21, 0.175, i) : 0.11) * sz
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp], face = norm([Math.cos(a) * 0.68, 0.74, Math.sin(a) * 0.68])
      const center = mad(top, face, R * (isBloom ? 0.65 : 0.42)), boundR = R * (isBloom ? 1.18 : 0.6)
      const elbow = [Math.cos(a) * sp * 0.72, forkP[1] + (h - forkP[1]) * 0.32, Math.sin(a) * sp * 0.72]
      const bPts = curve([forkP, elbow, mad(top, face, -R * 0.2), top], ctx.k(16, 7))
      if (!clearOf(placed, center, boundR, H * 0.03)) continue
      if (stemObs.some(so => dist(so.p, center) < boundR * 0.92 + so.r)) continue
      if (bPts.some(bp => placed.some(o => dist(bp, o.p) < o.r + r0))) continue
      placed.push({ p: center, r: boundR })
      const bst = sculptStalk(ctx, m, bPts, r0 * 0.85, r0 * 0.42, {
        f0: 0.12, f1: 0.34, ph: 0.1, ribs: 7, glow: 0, flare: 0.1, inside: r0 * 1.1, soft: 0.05, gloss: 0.12, colorFn: dryColor,
      })
      for (const p of bst.pts.slice(0, -2)) stemObs.push({ p, r: r0 * 0.8 })
      m.bind(0.34, 0.1)
      if (isBloom) nightMoonHead(ctx.fork('dc' + i), m, safeFrame(top, face, UP), R, o, { phase: i / k, res: i === 0 ? 0.92 : 0.72 })
      else closedDayBud(ctx.fork('db' + i), m, safeFrame(top, face), R, o, i / k)
    }
  }
  m.at()
}

ORGANS.nightbloom = (ctx, m, f, R) => nightMoonHead(ctx, m, f, R * 1.15, ctx.once('nightbloom', r => nightOptions(r, ctx)), { phase: ctx.rng.next(), res: 0.82 })

// ===========================================================================
// 14. PRISMBLOOMS — faceted crystal petals that split light into spectral colours
// ===========================================================================

function prismOptions(rng, ctx) {
  const g = ctx.g
  return {
    petals: clamp(Math.round(g.petals ?? rng.int(6, 9)), 5, 10),
    tiers: rng.weighted({ 2: 3, 3: 5 }),
    dispersion: clamp(g.dispersion ?? rng.range(0.58, 0.92), 0.35, 1),
    curl: rng.range(0.06, 0.24),
    wide: rng.range(0.28, 0.42),
    thick: rng.range(0.08, 0.14),
    stamens: rng.int(7, 13),
    seed: rng.range(0, 99),
  }
}

/** One faceted light-splitting crystal blossom of radius R on frame f. */
export function prismBloomHead(ctx, m, f, R, o, { open = 1, phase = 0, res = 1 } = {}) {
  const { rng, pal, lit } = ctx, rainbow = prismSpectrum(ctx, 'prism-spec'), r0 = R * 0.15
  holdPivot(m, f.o, f.y, () => {
    // Angular 6-faceted obsidian-metallic gem receptacle & cut-crystal sepals!
    m.at(f, r0)
    turned(m, [0, -0.75, 0], UP, 1, [[0, 0], [0.55, 0.2], [1.05, 0.78], [1.12, 1.32], [0.75, 1.65], [0, 1.72]], {
      sides: 6,
      paint: v => m.flex(0).skin(0.12, 1, 0.65).ink(mixc(tint(pal.base, 0.55), pal.stemAt(0.4), v), 0.65 + 0.35 * v).glow(pal.glow, v ** 3 * 0.25 * lit),
    })
    m.at()
    // 6 sharp dark obsidian-crystal backing sepals.
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + phase * 2
      crystalPetal(ctx, m, aroundFrame(f, a, mix(0.4, 1.65, open), r0 * 0.85, r0 * 0.25), R * 0.52, R * 0.13, R * 0.045, {
        point: 0.42, curl: 0.12, glass: false, soft: 0.14, pearl: 0.72, dispersion: 0.22, rainbow, seed: o.seed + i, phase, sway: 0.01, glowEdge: 0.28,
      })
    }

    // Glowing brilliant-cut solid light-gem nucleus + crystal-rod stamens (drawn BEFORE glass petals so they shine right through!).
    m.at(f, R * 0.17)
    turned(m, [0, 0.5, 0], UP, 1, [[0, 0], [0.85, 0.42], [1.14, 0.9], [0.74, 1.38], [0, 1.5]], {
      sides: 8,
      paint: v => m.flex(0).skin(0.55, 1, 0.95).ink(mixc(pal.tip, rainbow(v * 0.85 + o.seed), 0.42), 1).glow(pal.glow2, (0.76 + 0.24 * v) * lit),
    })
    m.at()
    if (open > 0.45) {
      const ns = Math.max(5, Math.round(o.stamens * res))
      for (let i = 0; i < ns; i++) {
        const a = i / ns * TAU + o.seed, q = aroundFrame(f, a, rng.range(0.28, 0.68), r0 * 0.42, r0 * 0.85)
        const L = R * rng.range(0.36, 0.58)
        crystalPetal(ctx, m, q, L, R * 0.032, R * 0.028, {
          point: 0.26, curl: -0.06, glass: false, soft: 0.55, pearl: 0.95, dispersion: o.dispersion, rainbow, seed: o.seed + i * 2.1, phase: (phase + a / TAU) % 1, sway: 0.03, glowEdge: 0.85,
        })
      }
    }

    // 2-3 layered whorls of beveled crystal petals: outer iridescent solid prism blades + clear jewel-tinted inner glass crown!
    for (let tier = 0; tier < o.tiers; tier++) {
      const frac = o.tiers > 1 ? tier / (o.tiers - 1) : 0, isGlass = tier === o.tiers - 1
      const k = Math.max(5, Math.round(o.petals * mix(1, 0.78, frac) * res))
      const tilt = mix(1.38, 0.5, frac) * mix(0.28, 1, open)
      const L = R * mix(1.06, 0.68, frac), W = L * o.wide * mix(1.06, 0.86, frac), T = L * o.thick
      for (let i = 0; i < k; i++) {
        const a = (i + tier * 0.5) / k * TAU + phase * 2
        const pf = aroundFrame(f, a, tilt, r0 * mix(0.95, 0.52, frac), r0 * mix(0.5, 0.88, frac))
        crystalPetal(ctx, m, pf, L * rng.range(0.94, 1.06), W, T, {
          point: rng.range(0.26, 0.42), curl: o.curl * mix(1, -0.35, frac) * open,
          glass: isGlass, soft: isGlass ? 0.86 : 0.42, pearl: isGlass ? 0.98 : 0.9, dispersion: clamp(o.dispersion * 1.15),
          rainbow, seed: o.seed + i * 1.45 + tier * 3.1, phase: (phase + a / TAU) % 1, sway: 0.025, glowEdge: isGlass ? 0.55 : 0.52,
        })
      }
    }
  })
  m.at()
}

/** Basal ring of sharp faceted crystal-shard leaves rooted cleanly around the stem foot. */
function crystalBase(ctx, m, H, r0, rainbow, o) {
  const { rng } = ctx, n = rng.int(5, 8), a0 = rng.range(0, TAU)
  m.at().bind(0.02, 0)
  for (let i = 0; i < n; i++) {
    const a = a0 + i * GOLDEN, L = H * rng.range(0.16, 0.28), tl = rng.range(0.62, 1.15)
    const dir = outDir(a, tl), base = [Math.cos(a) * r0 * 0.45, -r0 * 0.08, Math.sin(a) * r0 * 0.45]
    holdPivot(m, base, dir, () => {
      crystalPetal(ctx, m, safeFrame(base, dir, UP), L, L * 0.26, L * 0.075, {
        point: 0.42, curl: 0.08, glass: false, soft: 0.22, pearl: 0.75, dispersion: o.dispersion * 0.55,
        rainbow, seed: o.seed + i * 2.9, phase: a / TAU, sway: 0.015, glowEdge: 0.35,
      })
    }, 0)
  }
}

export function buildPrismbloom(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ solitary_gem: 2.8, cluster: 3, scepter: 2.4, geode_lotus: 2.4 }))
  const o = ctx.once('prismbloom', r => prismOptions(r, ctx))
  const rainbow = prismSpectrum(ctx, 'prism-spec')
  const r0 = clamp(H * g.girth, H * 0.01, H * 0.025), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.8, 1.3)
  groundRoots(ctx, m, foot(r0 * 0.9))
  crystalBase(ctx, m, H, r0, rainbow, o)
  const stemOpts = { facets: 6, sides: 6, dark: 0.52, soft: 0.14, gloss: 0.96, pearl: 0.6, glow: 0.24 }

  if (plan === 'solitary_gem') {
    const R = H * 0.34 * sz, X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const top = add(mul(X, H * 0.08), [0, H * 0.74, 0])
    const face = norm([Math.cos(a0) * 0.54, 0.92, Math.sin(a0) * 0.54])
    const st = sculptStalk(ctx, m, [[0, 0, 0], add(mul(X, -H * 0.06), [0, H * 0.28, 0]), add(mul(Z, H * 0.06), [0, H * 0.54, 0]), top], r0 * 1.35, r0 * 0.72, { ...stemOpts, f0: 0, f1: 0.24, ph: 0.1 })
    // Angular side crystal bud spur seated cleanly below the main crystal blossom.
    const sb = atPath(st.pts, 0.44), bo = norm([-Math.sin(a0), 0.45, Math.cos(a0)]), bp = mad(sb.p, bo, H * 0.28)
    sculptStalk(ctx, m, [sb.p, bp], r0 * 0.72, r0 * 0.46, { ...stemOpts, f0: 0.44 * 0.24, f1: 0.2, ph: 0.1, flare: 0, inside: r0 })
    m.bind(0.2, 0.1); prismBloomHead(ctx.fork('pbud'), m, safeFrame(bp, bo, UP), R * 0.45, o, { open: 0.35, phase: 0.5, res: 0.75 })
    m.bind(0.24, 0.1); prismBloomHead(ctx.fork('phero'), m, safeFrame(top, face, UP), R, o, { open: 1, phase: 0.1, res: 1 })
  } else if (plan === 'scepter') {
    // Angular faceted mineral-kink crystal scepter carrying 3-4 rainbow prism crowns well clear of the shaft.
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const st = sculptStalk(ctx, m, [[0, 0, 0], add(mul(X, H * 0.08), [0, H * 0.3, 0]), add(mul(Z, H * 0.08), [0, H * 0.62, 0]), add(mul(X, -H * 0.04), [0, H * 0.88, 0])], r0 * 1.4, r0 * 0.54, { ...stemOpts, f0: 0, f1: 0.28, ph: 0.1 })
    const k = 4, placed = []
    for (let i = 0; i < k; i++) {
      const u = i / (k - 1), t = mix(0.32, 0.98, u), s = atPath(st.pts, t), a = a0 + i * GOLDEN
      const isTop = i === k - 1, out = isTop ? norm(add(mul(X, 0.35), UP)) : norm([Math.cos(a), 0.52, Math.sin(a)])
      const R = H * mix(0.21, 0.15, u) * sz, headP = isTop ? s.p : mad(s.p, out, R * 1.15)
      if (!isTop && !clearOf(placed, headP, R * 1.0, H * 0.02)) continue
      placed.push({ p: headP, r: R * 1.0 })
      if (!isTop) sculptStalk(ctx, m, [s.p, headP], r0 * 0.62, r0 * 0.42, { ...stemOpts, f0: t * 0.28, f1: t * 0.28 + 0.04, ph: 0.1, flare: 0, inside: r0 * 0.6 })
      m.bind(t * 0.28 + (isTop ? 0 : 0.04), 0.1)
      prismBloomHead(ctx.fork('ps' + i), m, safeFrame(headP, out, UP), R, o, { open: isTop ? 0.55 : 1, phase: a / TAU, res: 0.78 })
    }
  } else if (plan === 'geode_lotus') {
    // Low wide crown of 2-3 huge faceted crystal lotuses springing right out of a crystalline base.
    const k = rng.int(2, 3), placed = []
    for (let i = 0; i < k; i++) {
      const a = a0 + i * GOLDEN, R = H * (i === 0 ? 0.34 : 0.24) * sz
      const sp = i === 0 ? 0 : H * 0.26, h = H * (i === 0 ? 0.44 : 0.32)
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.88, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.88 })
      const face = norm([Math.cos(a) * (i === 0 ? 0.15 : 0.58), 1, Math.sin(a) * (i === 0 ? 0.15 : 0.58)])
      const stFoot = [Math.cos(a) * sp * 0.3, 0, Math.sin(a) * sp * 0.3]
      if (i > 0) sculptStalk(ctx, m, [[0, r0 * 0.5, 0], [stFoot[0], r0 * 0.5, stFoot[2]]], r0 * 0.95, r0 * 0.85, { ...stemOpts, f0: 0, f1: 0, ph: a / TAU, flare: 0 })
      sculptStalk(ctx, m, [stFoot, top], r0 * 1.5, r0 * 0.95, { ...stemOpts, f0: 0, f1: 0.14, ph: a / TAU })
      m.bind(0.14, a / TAU); prismBloomHead(ctx.fork('pg' + i), m, safeFrame(top, face, UP), R, o, { open: 1, phase: a / TAU, res: i === 0 ? 1 : 0.8 })
    }
  } else {
    // Cluster: 3-5 staggered angular faceted stems carrying rainbow-splitting crystal blossoms.
    const k = clamp(Math.round(g.arms ?? 4), 3, 5), placed = []
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, a = a0 + i * GOLDEN
      const R = H * mix(0.24, 0.15, q) * sz, sp = H * mix(0.06, 0.36, q) * (0.72 + 0.42 * g.spread)
      const h = H * mix(0.82, 0.46, q) * rng.range(0.92, 1.06), top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.92, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.92 })
      const face = norm([Math.cos(a) * mix(0.24, 0.68, q), 1, Math.sin(a) * mix(0.24, 0.68, q)])
      sculptStalk(ctx, m, [[Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45], [top[0] * 0.45, h * 0.5, top[2] * 0.45], top], r0 * mix(1.2, 0.78, q), r0 * 0.55, { ...stemOpts, f0: 0, f1: 0.26, ph: a / TAU })
      m.bind(0.26, a / TAU); prismBloomHead(ctx.fork('pc' + i), m, safeFrame(top, face, UP), R, o, { open: i === k - 1 && k > 3 ? 0.32 : 1, phase: a / TAU, res: 0.78 })
    }
  }
  m.at()
}

ORGANS.prismbloom = (ctx, m, f, R) => prismBloomHead(ctx, m, f, R * 1.1, ctx.once('prismbloom', r => prismOptions(r, ctx)), { phase: ctx.rng.next(), res: 0.85 })
