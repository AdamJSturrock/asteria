// Crop families for team gaps-other:
// 18. Fleecebolls (cotton-bolls)       19. Cherrybushes (coffee-tea-crops)
// 20. Sweetcanes (sugarcane)
import { add, clamp, cross, curve, dist, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { surface } from '../core/shapes.js'
import {
  atPath, calyxCup, cleanPath, closedBlob, foot, groundRoots, growCurve,
  growTree, holdPivot, leafBlade, leafFrame, level, mixc, rockMound,
  safeFrame, solidTube, solidTurned, stalk, starFlower, tint, UP, woodLimbs,
} from './gaps-other.js'

// ---------------------------------------------------------------------------
// 18. FLEECEBOLLS (cotton-bolls) — dark woody field shrub, 3-5 lobed palmate
//     leaves & dark 5-valved star burrs bursting into luminous snow-white clouds
// ---------------------------------------------------------------------------

/** Broad 3-lobed palmate cotton leaf mounted cleanly at a node as part=0 (sways without beating through stems or neighbours). */
function palmateCottonLeaf(ctx, m, base, dir, L, flex, ph) {
  const { pal } = ctx, f = leafFrame(base, dir)
  const lobes = [
    { a: 0, sL: 1.0, sW: 0.56, z: 0 },
    { a: 1.06, sL: 0.8, sW: 0.48, z: -0.05 },
    { a: -1.06, sL: 0.8, sW: 0.48, z: -0.05 },
  ]
  for (const lb of lobes) {
    const ld = norm(add(mul(f.y, Math.cos(lb.a)), add(mul(f.x, Math.sin(lb.a)), mul(f.z, lb.z))))
    m.at().bind(flex, ph)
    leafBlade(ctx, m, leafFrame(base, ld, f.z), L * lb.sL, L * lb.sW, {
      shape: 'ovate', cup: 0.2, curl: 0.24, quilt: 0.25, gloss: 0.55, soft: 0.58,
      veinGlow: 0.24, flex: 0.08, phase: ph, nu: 4, nv: 6, stem: true,
      colorAt: (u, v, ax) => pal.leafAt(clamp(0.14 + v * 0.44 + ax * 0.12)),
    })
  }
}

/** One unmistakable open cotton boll: dark woody 5-pointed star burr bursting with billowing snow-white fleece clouds! */
function cottonBoll(ctx, m, base, dir, R, { open = true, flex = 0.22, ph = 0, seed = 0 } = {}) {
  const { pal, lit } = ctx, f = safeFrame(base, dir)
  const burrCol = mixc([0.14, 0.08, 0.06], pal.stemAt(0.18), 0.45)
  const fleeceCol = mixc([0.99, 0.99, 1.0], pal.rim, 0.12)

  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    // Short woody boll pedicel collar sealed closed at both ends.
    m.f = f; m.k = R
    solidTurned(m, [0, -0.22, 0], UP, 0.2, [[0.7, 0], [1, 0.55], [1.3, 1.2], [0, 1.25]], {
      sides: 6,
      paint: v => m.flex(0, 0, ph).skin(0.22, 0.42).ink(burrCol, 0.55 + 0.45 * v).glow(),
    })

    if (!open) {
      // Closed pointed dark-green/bronze ovoid unopened cotton boll cradled in 3 fringed bracteoles.
      surface(m, ctx.k(12, 7), ctx.k(9, 5), (u, v) => {
        const a = u * TAU, b = v * Math.PI, t = (1 - Math.cos(b)) * 0.5
        const r = 0.72 * Math.sin(b) ** 0.8 * (1.12 - 0.38 * t) * (1 + 0.07 * Math.cos(a * 5 + seed))
        return [Math.cos(a) * r, t * 1.48, Math.sin(a) * r]
      }, {
        loop: true,
        paint: (u, v) => {
          const seam = Math.abs(Math.cos(u * TAU * 2.5 + seed * 0.5)) ** 10
          const c = mixc(pal.stemAt(0.24 + v * 0.35), pal.rim, seam * 0.4)
          m.flex(0, 0, ph).skin(0.35, 0.62).ink(c, 0.6 + 0.4 * v).glow(pal.glow, seam * 0.45 * lit)
        },
      })
      calyxCup(ctx, m, f, R * 0.9, { n: 3, L: 1.3, width: 0.48, flare: 0.55, dark: 0.78, glow: 0.15, phase: ph, keepPivot: true })
      m.at()
      return
    }

    // 1. Crisp 5-valved dark woody split star burr flaring dramatically back behind the cloud!
    const nValves = 5
    for (let i = 0; i < nValves; i++) {
      const a = seed + i / nValves * TAU, ca = Math.cos(a), sa = Math.sin(a)
      surface(m, 4, 6, (u, v) => {
        const s = (u - 0.5) * 2
        const w = 0.42 * Math.sin(Math.PI * clamp(0.1 + v * 0.9)) ** 0.62 * (1 - 0.25 * v)
        const r = 0.08 + v * 1.24
        const y = 0.04 + Math.sin(v * Math.PI * 0.7) * 0.26 - v * v * 0.32 + s * s * 0.14
        return [ca * r - sa * s * w * 0.5, y, sa * r + ca * s * w * 0.5]
      }, {
        thin: true,
        paint: (u, v) => {
          const tip = smooth(0.7, 1, v)
          m.flex(0, 0, ph).skin(0.2, 0.55, 0.12).ink(mixc(burrCol, pal.backAt(0.25), 0.35 + v * 0.35), 0.55 + 0.45 * v)
            .glow(pal.glow, tip * 0.28 * lit)
        },
      })
    }

    // 2. Billowing luminous 5-lobed cloud of snow-white cotton fleece sharing uniform flex(0,0,ph) so puffs never tear apart!
    const puffs = [
      { o: [0, 0.58, 0], r: 0.64, s: 1.05 },
      { o: [Math.cos(seed) * 0.44, 0.52, Math.sin(seed) * 0.44], r: 0.56, s: 0.96 },
      { o: [Math.cos(seed + 1.57) * 0.46, 0.5, Math.sin(seed + 1.57) * 0.46], r: 0.54, s: 0.94 },
      { o: [Math.cos(seed + 3.14) * 0.44, 0.54, Math.sin(seed + 3.14) * 0.44], r: 0.55, s: 0.96 },
      { o: [Math.cos(seed + 4.71) * 0.45, 0.5, Math.sin(seed + 4.71) * 0.45], r: 0.52, s: 0.92 },
    ]
    for (let k = 0; k < puffs.length; k++) {
      const pf = puffs[k], wp = add(base, add(mul(f.x, pf.o[0] * R), add(mul(f.y, pf.o[1] * R), mul(f.z, pf.o[2] * R))))
      m.f = safeFrame(wp, f.y); m.k = R * pf.r
      closedBlob(m, ctx.k(9, 6), ctx.k(7, 4), (aa, bb, dx, dy, dz) => {
        const fluf = 1 + 0.16 * fbm(dx * 2.8 + k * 2 + seed, dy * 2.8, dz * 2.8, 2)
        return [dx * fluf, dy * fluf * pf.s, dz * fluf]
      }, {
        paint: (uu, vv) => {
          const core = smooth(0.45, 0, vv)
          const c = mixc(fleeceCol, pal.discAt(0.75), core * 0.16)
          m.flex(0, 0, ph).skin(0.92, 0.28, 0.18).ink(c, 0.78 + 0.22 * vv)
            .glow(k === 0 ? pal.glow2 : pal.glow, (0.28 + 0.42 * (1 - Math.abs(vv - 0.55))) * lit)
        },
      })
    }

    // 3. Delicate glowing silk wisps anchored inside the central puff crest, flexing only once clear of the fleece!
    const puff0 = mad(base, f.y, R * 0.58)
    for (let i = 0; i < 6; i++) {
      const a = seed + i * GOLDEN, wd = norm(add(mul(f.y, 0.75), add(mul(f.x, Math.cos(a) * 0.8), mul(f.z, Math.sin(a) * 0.8))))
      const wStart = mad(puff0, wd, R * 0.48)
      m.at()
      solidTurned(m, wStart, wd, R * 0.045, [[0.9, 0], [0.45, 5.5], [0, 12.5]], {
        sides: 3,
        paint: v => m.flex(R * 0.16, smooth(0.18, 1, v), ph).skin(0.9, 0.4).ink(fleeceCol).glow(pal.glow2, (0.3 + 0.55 * v) * lit),
      })
    }
    m.at()
  }, 1)
}

export function buildFleeceboll(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ bush: 3.2, branch: 2.7, row: 2.3, tree: 2.3 }))
  const a0 = rng.range(0, TAU), spread = mix(0.62, 1.12, g.spread ?? 0.68)
  const r0 = clamp(H * (g.girth ?? 0.03), H * 0.018, H * 0.048), bollS = clamp(g.tipSize ?? 1, 0.8, 1.32)
  const placedBolls = []

  const growPlant = (origin, scale, leanDir, depth, seed, rootShare = 1) => {
    const sk = growTree(rng, g, [{
      p: origin, dir: leanDir, L: H * scale * (plan === 'tree' ? 0.44 : 0.3), r0: r0 * scale, tiers: depth,
    }], {
      kids: plan === 'branch' ? 2 : 3, kidScale: 0.72, rDecay: 0.65, spread: spread * 0.85,
      wander: plan === 'branch' ? 0.34 : 0.24, rise: lvl => (plan === 'branch' ? 0.14 : 0.26) - lvl * 0.06,
      flare: plan === 'branch' ? 0.72 : 0.5, steps: 7,
    })
    groundRoots(ctx, m, sk, { label: 'fr' + Math.round(seed * 10), share: rootShare * 0.55 })
    woodLimbs(ctx, m, sk, { sides0: 8, sides1: 6, gloss: 0.32, dark: 0.74 })

    // Broad palmate cotton leaves on intermediate nodes.
    for (let li = 0; li < sk.limbs.length; li++) {
      const limb = sk.limbs[li]
      if (limb.depth < 1) continue
      const nodes = limb.nodes, nL = ctx.count(limb.depth >= 2 ? 4 : 3)
      for (let k = 0; k < nL; k++) {
        const nd = nodes[Math.min(nodes.length - 1, Math.max(1, Math.round(mix(0.24, 0.82, k / Math.max(1, nL - 1)) * (nodes.length - 1))))]
        const la = seed + li * 1.9 + k * GOLDEN
        const ld = norm([Math.cos(la) * 0.9, 0.32, Math.sin(la) * 0.9])
        palmateCottonLeaf(ctx, m, nd.p, ld, H * scale * rng.range(0.13, 0.19), nd.flex, nd.phase)
      }
    }

    // Bursting luminous cotton bolls, unopened pointed bolls & pale mallow blossoms spaced cleanly so no two collide!
    const spots = []
    for (const limb of sk.limbs) {
      if (limb.depth < 1) continue
      const end = limb.nodes[limb.nodes.length - 1]
      if (end.p[1] > H * 0.18) spots.push(end)
      if (limb.depth === 1 && limb.nodes.length > 3) {
        const mid = limb.nodes[Math.floor(limb.nodes.length * 0.62)]
        if (mid.p[1] > H * 0.22) spots.push(mid)
      }
    }
    const maxBolls = plan === 'row' ? 7 : plan === 'branch' ? 11 : 15
    let made = 0
    for (let i = 0; i < spots.length && made < maxBolls + 4; i++) {
      const nd = spots[i], outA = Math.atan2(nd.p[2] - origin[2], nd.p[0] - origin[0]) + rng.range(-0.3, 0.3)
      const dir = norm([Math.cos(outA) * 0.55, 0.85, Math.sin(outA) * 0.55])
      if (made < maxBolls) {
        const isOpen = made < 2 || made % 5 !== 4
        const bR = H * scale * (plan === 'branch' ? rng.range(0.082, 0.112) : rng.range(0.068, 0.095)) * bollS
        const cPos = mad(nd.p, dir, bR * 0.55)
        if (placedBolls.some(q => dist(cPos, q.p) < (bR + q.r) * 1.28)) continue
        placedBolls.push({ p: cPos, r: bR })
        cottonBoll(ctx.fork(`cb${Math.round(seed)}_${i}`), m, nd.p, dir, bR, { open: isOpen, flex: nd.flex, ph: nd.phase, seed: outA + i })
      } else {
        const fR = H * scale * 0.075
        const cPos = mad(nd.p, dir, fR * 0.35)
        if (placedBolls.some(q => dist(cPos, q.p) < (fR + q.r) * 1.22)) continue
        placedBolls.push({ p: cPos, r: fR })
        m.at().bind(nd.flex, nd.phase)
        holdPivot(m, nd.p, dir, () => starFlower(ctx, m, safeFrame(nd.p, dir), fR, {
          petals: 5, cup: 0.52, wide: 0.56, pale: 0.9, glowCore: 1, keepPivot: true, phase: nd.phase,
        }), 1)
      }
      made++
    }
  }

  if (plan === 'row') {
    rockMound(ctx, m, [0, 0, 0], H * 0.46 * spread, H * 0.045, H * 0.46 * spread, { seed: a0, dark: 0.36 })
    for (let k = -1; k <= 1; k++) {
      const x = Math.cos(a0) * k * H * 0.32 * spread, z = Math.sin(a0) * k * H * 0.32 * spread
      growPlant([x, 0, z], k === 0 ? 0.95 : 0.76, norm([Math.cos(a0 + k * 0.4) * 0.12, 1, Math.sin(a0 + k * 0.4) * 0.12]), 2, a0 + k * 2.5, k === 0 ? 0.7 : 0.35)
    }
  } else if (plan === 'branch') {
    growPlant([0, 0, 0], 1.05, norm([Math.cos(a0) * 0.3, 0.95, Math.sin(a0) * 0.3]), 3, a0, 1)
  } else if (plan === 'tree') {
    growPlant([0, 0, 0], 1.12, norm([Math.cos(a0) * 0.1, 1, Math.sin(a0) * 0.1]), 3, a0, 1)
  } else {
    growPlant([0, 0, 0], 1.0, UP, 3, a0, 1)
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 19. CHERRYBUSHES (coffee-tea-crops) — tiered evergreen shrub, glossy wavy
//     opposite leaves, glowing ruby coffee cherry garlands with twin beans & tea flush
// ---------------------------------------------------------------------------

/** Tight axillary garland of 4-6 high-gloss ruby coffee cherries (half showing glowing twin coffee beans inside!). */
function coffeeCherryGarland(ctx, m, base, axis, bR, { count = 5, flex = 0.2, ph = 0, seed = 0 } = {}) {
  const { pal, lit } = ctx, f = safeFrame(base, axis)
  const n = Math.max(3, Math.min(6, ctx.count(count)))
  const rubyTint = mixc([0.84, 0.08, 0.14], pal.throat, 0.35)

  m.at().bind(flex, ph)
  holdPivot(m, base, f.y, () => {
    for (let i = 0; i < n; i++) {
      const a = seed + i / n * TAU, rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
      const out = norm(add(mul(rad, 0.88), mul(f.y, (i % 2 ? 0.28 : -0.22))))
      const pedEnd = mad(base, out, bR * 0.65), cen = mad(pedEnd, out, bR * 0.92)
      const clearCherry = i % 2 === 0

      // Short sealed pedicel extending into the cherry core so internal twin coffee beans are physically anchored (zero floating!).
      m.at()
      solidTube(m, [base, pedEnd, cen], {
        keepRoot: true, sides: 4, cap: 'round', radius: u => bR * mix(0.18, 0.1, u),
        paint: u => m.flex(0, 0, ph).skin(0.45, 0.65).ink(u > 0.5 ? pal.tip : pal.stemAt(0.3)).glow(pal.glow2, u > 0.45 && clearCherry ? 0.85 * lit : 0),
      })

      const bf = safeFrame(cen, out)
      if (clearCherry) {
        // Iconic paired twin coffee-bean heart anchored straight onto cen inside the translucent ruby cherry!
        for (const sg of [-1, 1]) {
          const bOff = add(cen, mul(bf.x, sg * bR * 0.22))
          m.f = safeFrame(bOff, out, bf.x); m.k = bR
          closedBlob(m, 6, 4, (aa, bb, dx, dy, dz) => [dx * 0.24, dy * 0.56, dz * 0.34], {
            paint: (uu, vv) => m.flex(0, 0, ph).skin(0.75, 0.92).ink(mixc(pal.tip, pal.glow2, 0.45)).glow(pal.glow2, (0.55 + 0.45 * vv) * lit),
          })
        }
      }

      // High-gloss ruby-crimson coffee cherry outer shell (translucent glass on alternating cherries!).
      m.f = bf; m.k = bR
      closedBlob(m, ctx.k(9, 6), ctx.k(7, 4), (aa, bb, dx, dy, dz) => [dx * 0.88, dy * 1.12, dz * 0.88], {
        glass: clearCherry,
        paint: (uu, vv) => {
          const tipDot = smooth(0.84, 1, vv)
          const c = mixc(mixc(pal.discAt(0.44 + vv * 0.48), rubyTint, 0.36), pal.throat, tipDot * 0.6)
          m.flex(0, 0, ph).skin(clearCherry ? 0.72 : 0.48, 0.98, clearCherry ? 0.28 : 0.16)
            .ink(c, 0.72 + 0.28 * vv)
            .glow(pal.glow, (clearCherry ? 0.14 : 0.24 + 0.28 * Math.sin(vv * Math.PI)) * lit)
        },
      })
    }
    m.at()
  }, 0)
}

/** Bright pale-jade "two leaves and a bud" young tea-flush shoot tip (part=0 so flush leaves never beat through nearby twigs). */
function teaFlushTip(ctx, m, base, dir, L, flex, ph) {
  const { pal, lit } = ctx, f = leafFrame(base, dir)
  const flushCol = mixc([0.78, 0.98, 0.42], pal.rim, 0.35)
  // Glowing silver-lime central rolled pekoe leaf bud pivoting along its own axis!
  m.at(f, L).bind(flex, ph)
  solidTurned(m, [0, 0, 0], UP, 0.11, [[0.6, 0], [1, 1.5], [0.55, 4.2], [0, 6.2]], {
    sides: 5,
    paint: v => m.root([0, v * 0.68, 0], UP, false).flex(0.08, v, ph)
      .skin(0.75, 0.85).ink(mixc(flushCol, pal.tip, v * 0.4)).glow(pal.glow2, (0.35 + 0.6 * v) * lit),
  })
  for (const sg of [-1, 1]) {
    const ld = norm(add(mul(f.y, 0.72), mul(f.x, sg * 0.68)))
    m.at().bind(flex, ph)
    leafBlade(ctx, m, leafFrame(base, ld, f.z), L * 0.96, L * 0.44, {
      shape: 'ovate', serr: 0.16, teeth: 8, cup: 0.25, curl: 0.18, gloss: 0.88, soft: 0.68,
      veinGlow: 0.42, edgeGlow: 0.25, flex: 0.08, phase: ph, nu: 4, nv: 6, stem: true,
      colorAt: (u, v) => mixc(flushCol, pal.leafAt(0.55 + v * 0.3), 0.35),
    })
  }
  m.at()
}

export function buildCherrybush(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ arabica: 3.2, tea: 2.8, grove: 2.3, espalier: 2.2 }))
  const a0 = rng.range(0, TAU), spread = mix(0.65, 1.15, g.spread ?? 0.68)
  const r0 = clamp(H * (g.girth ?? 0.036), H * 0.022, H * 0.056), isTea = plan === 'tea'

  let sk
  if (plan === 'grove') {
    const trunks = [0, 1].map(k => {
      const a = a0 + k * Math.PI + rng.range(-0.3, 0.3)
      return {
        p: [Math.cos(a) * r0 * 1.4, 0, Math.sin(a) * r0 * 1.4],
        dir: norm([Math.cos(a) * 0.26, 1, Math.sin(a) * 0.26]),
        L: H * (k ? 0.34 : 0.42), r0: r0 * (k ? 0.82 : 1.05), tiers: 3,
      }
    })
    sk = growTree(rng, g, trunks, { kids: 2, kidScale: 0.72, spread: spread * 0.86, wander: 0.24, rise: lvl => 0.2 - lvl * 0.06, flare: 0.55, steps: 8 })
  } else if (plan === 'espalier') {
    // Wide sculptural fan-trained coffee shrub spreading cleanly in one arched plane!
    const fanX = [Math.cos(a0), 0, Math.sin(a0)]
    sk = growTree(rng, g, [{ p: [0, 0, 0], dir: UP, L: H * 0.28, r0: r0 * 1.08, tiers: 3 }], {
      kids: 2, kidScale: 0.78, spread: 0.98, wander: 0.16, rise: lvl => 0.18 - lvl * 0.06, flare: 0.5, steps: 8, flatAxis: fanX,
    })
  } else if (isTea) {
    // Rounded dense multi-stemmed tea-garden shrub (Camellia sinensis).
    const trunks = [0, 1, 2, 3].map(i => {
      const a = a0 + i / 4 * TAU + rng.range(-0.22, 0.22)
      return {
        p: [Math.cos(a) * r0 * 0.8, 0, Math.sin(a) * r0 * 0.8],
        dir: norm([Math.cos(a) * 0.42 * spread, 1, Math.sin(a) * 0.42 * spread]),
        L: H * rng.range(0.28, 0.36), r0: r0 * 0.78, tiers: 2,
      }
    })
    sk = growTree(rng, g, trunks, { kids: 3, kidScale: 0.74, spread: spread * 0.96, wander: 0.24, rise: 0.16, flare: 0.45, steps: 7 })
  } else {
    // Classic slender Arabica coffee tree with tiered horizontal lateral boughs!
    sk = growTree(rng, g, [{
      p: [0, 0, 0], dir: norm([Math.cos(a0) * 0.06, 1, Math.sin(a0) * 0.06]), L: H * 0.42, r0, tiers: 3,
    }], {
      kids: 3, kidScale: 0.7, spread: spread * 0.9, wander: 0.22, rise: lvl => (lvl === 0 ? 0.32 : 0.04), flare: 0.6, steps: 8,
    })
  }

  groundRoots(ctx, m, sk, { share: 0.6 })
  woodLimbs(ctx, m, sk, { sides0: 8, sides1: 6, gloss: 0.38 })

  // Opposite glossy deeply-veined coffee/tea leaves (part=0) + dense axillary ruby coffee-cherry garlands along upper twigs!
  const twigs = sk.limbs.filter(l => l.depth >= 1), placedOrgans = []
  let garlandCount = 0
  for (let li = 0; li < twigs.length; li++) {
    const limb = twigs[li], nodes = limb.nodes, nNodes = limb.depth >= 2 ? 4 : 3
    for (let k = 0; k < nNodes; k++) {
      const t = mix(0.26, 0.92, k / Math.max(1, nNodes - 1))
      const idx = Math.min(nodes.length - 1, Math.max(1, Math.round(t * (nodes.length - 1))))
      const nd = nodes[idx], prev = nodes[Math.max(0, idx - 1)], segD = norm(sub(nd.p, prev.p))
      const rawSide = cross(segD, UP), side = len(rawSide) > 1e-4 ? norm(rawSide) : perp(segD)
      const lL = H * (isTea ? rng.range(0.11, 0.16) : rng.range(0.14, 0.21))
      const bR = H * 0.027 * clamp(g.tipSize ?? 1, 0.8, 1.3)
      const wantGarland = !isTea && garlandCount < 24 && nd.p[1] > H * 0.2 && (k + li) % 2 === 0
      const canGarland = wantGarland && placedOrgans.every(q => dist(nd.p, q.p) > (bR * 2.6 + q.r) * 1.15)
      const leafOrigin = canGarland ? mad(nd.p, segD, bR * 0.8) : nd.p

      // Crisp opposite pair of glossy wavy dark evergreen leaves (face-up via leafFrame, part=0)!
      for (const sg of [-1, 1]) {
        const lDir = norm(add(mul(side, sg * 0.88), add(mul(segD, 0.35), [0, 0.24, 0])))
        m.at().bind(nd.flex, nd.phase)
        leafBlade(ctx, m, leafFrame(leafOrigin, lDir), lL, lL * 0.48, {
          shape: 'ovate', serr: isTea ? 0.18 : 0.04, teeth: 10, ruffle: isTea ? 0.08 : 0.14, waves: 3.5,
          quilt: 0.42, cup: 0.22, curl: 0.28, gloss: 0.92, soft: 0.48, veinGlow: 0.22,
          flex: 0.08, phase: nd.phase, nu: 5, nv: 8, stem: true,
          colorAt: isTea ? null : (u, v, ax) => tint(pal.leafAt(clamp(0.14 + v * 0.45 + ax * 0.12)), 0.86),
        })
      }

      // Tight axillary garland of glossy ruby coffee cherries clustered right onto the branch node!
      if (canGarland) {
        placedOrgans.push({ p: nd.p, r: bR * 2.6 })
        coffeeCherryGarland(ctx.fork(`cg${li}_${k}`), m, nd.p, segD, bR, {
          count: limb.depth >= 2 ? 5 : 6, flex: nd.flex, ph: nd.phase, seed: a0 + li + k * 1.9,
        })
        garlandCount++
      }
    }
  }

  // Branch tips: bright luminous young tea-flush tips (`tea`) OR snowy starry fragrant blossoms spaced cleanly!
  const tips = sk.tips.filter(t => t.p[1] > H * 0.22)
  let flowers = 0
  for (let i = 0; i < tips.length; i++) {
    const tip = tips[i], d = steer(tip.dir, UP, 0.45)
    if (isTea && i % 3 !== 0) {
      teaFlushTip(ctx, m, tip.p, d, H * rng.range(0.1, 0.145), tip.flex, tip.phase)
    } else if (flowers < 12) {
      const fR = H * (isTea ? 0.072 : 0.056)
      if (placedOrgans.some(q => dist(tip.p, q.p) < (fR + q.r) * 1.15)) continue
      placedOrgans.push({ p: tip.p, r: fR })
      m.at().bind(tip.flex, tip.phase)
      holdPivot(m, tip.p, d, () => starFlower(ctx, m, safeFrame(tip.p, d), fR, {
        petals: isTea ? 6 : 5, cup: isTea ? 0.42 : 0.18, wide: isTea ? 0.56 : 0.34, pale: 0.94, glowCore: 1, keepPivot: true, phase: tip.phase,
      }), 1)
      flowers++
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 20. SWEETCANES (sugarcane) — stout barrel-internode jointed striped canes,
//     glowing node eye-buds & sap crystals, arching V-fans & silvery arrow plumes
// ---------------------------------------------------------------------------

/** One long arching deeply-ribbed sugarcane sword-blade clasping the cane node (part=0 round its arching midline). */
function caneBlade(ctx, m, base, dir, L, W, { curl = 0.85, flex = 0.35, ph = 0, tone = 0 } = {}) {
  const { pal, lit } = ctx, f = leafFrame(base, dir)
  const nu = ctx.k(4, 3), nv = ctx.k(14, 7)
  const midLoc = v => [0, v * L * (1 - 0.16 * v * v), -curl * L * (v ** 1.75) * 0.48]
  m.at(f, 1).bind(flex, ph)
  surface(m, nu, nv, (u, v) => {
    const x = (u - 0.5) * 2, ax = Math.abs(x)
    const hw = W * 0.5 * (1 - v ** 1.45 * 0.94) * (0.65 + 0.45 * smooth(0, 0.18, v))
    // Sweeping graceful parabolic arch of a sugarcane blade drooping cleanly downward!
    const arch = -curl * L * (v ** 1.75) * 0.48
    const vFold = ax * hw * 0.42
    return [x * hw, v * L * (1 - 0.16 * v * v), arch + vFold]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.18, ax), edge = smooth(0.82, 1, ax)
      const baseC = pal.leafAt(clamp(0.16 + tone + v * 0.46))
      const midC = mixc([0.96, 0.98, 0.9], pal.rim, 0.35)
      const c = mixc(baseC, midC, mid * 0.72 + edge * 0.18)
      m.root(midLoc(v), UP, false).flex(L * 0.14, v, ph).skin(0.55, 0.68, 0.08).ink(ctx.mark(c, m.world(p), v), 0.6 + 0.4 * v)
        .glow(mid > 0.35 ? pal.glow2 : pal.glow, clamp(mid * 0.42 + smooth(0.78, 1, v) * 0.3) * lit)
    },
  })
  m.at()
}

/** Towering silvery-iridescent feathery sugarcane "arrow" plume (or beaded sorghum grain panicle!), part=0 with matched sway. */
function sugarcanePlume(ctx, m, base, dir, L, R, { sorghum = false, flex = 0.55, ph = 0, seed = 0 } = {}) {
  const { rng, pal, lit } = ctx
  const sp = growCurve(rng, base, dir, L, {
    goal: sorghum ? norm(add(level(dir), [0, -0.35, 0])) : norm(add(UP, mul(ctx.drift, 0.45))),
    pull: sorghum ? 1.2 : 0.8, wander: 0.14, steps: ctx.k(10, 5), floor: ctx.height * 0.2,
  })
  const silkCol = mixc([0.94, 0.92, 0.98], pal.rim, 0.38), amp = L * 0.2

  // Central feathery panicle rachis sealed at both ends.
  m.at().bind(flex, ph)
  solidTube(m, sp.pts, {
    keepRoot: true, sides: 5, cap: 'point', radius: t => R * 0.08 * (1 - t * 0.75),
    paint: t => m.root(atPath(sp.pts, t).p, UP, false).bind(flex, ph).flex(amp, t, ph)
      .skin(0.6, 0.65).ink(mixc(pal.stemAt(0.4), silkCol, t * 0.6)).glow(pal.glow, t * 0.3 * lit),
  })

  const nBranches = ctx.count(sorghum ? 18 : 22)
  for (let i = 0; i < nBranches; i++) {
    const t = mix(0.08, 0.96, i / Math.max(1, nBranches - 1)), s0 = atPath(sp.pts, t), a = seed + i * GOLDEN
    const env = Math.sin(Math.PI * clamp(0.1 + t * 0.9)) ** 0.72 * (1.12 - 0.52 * t)
    const f = safeFrame(s0.p, s0.d), rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const bL = R * env * (sorghum ? 0.75 : 1.25)
    const bDir = norm(add(mul(rad, sorghum ? 0.75 : 0.82), mul(s0.d, sorghum ? 0.55 : 0.62)))
    const bEnd = add(mad(s0.p, bDir, bL), [0, -bL * (sorghum ? 0.32 : 0.18), 0])

    if (sorghum) {
      // Beaded golden-crimson sweet-sorghum seed panicle branchlet!
      const bPts = [s0.p, lerp(s0.p, bEnd, 0.5), bEnd]
      m.at().bind(flex, ph)
      solidTube(m, bPts, {
        keepRoot: true, sides: 3, cap: 'round', radius: () => R * 0.032,
        paint: u => m.root(atPath(bPts, u).p, UP, false).bind(flex, ph).flex(amp, clamp(t + u * (1 - t) * 0.45), ph)
          .skin(0.5, 0.5).ink(pal.stemAt(0.4)).glow(),
      })
      for (let g = 1; g <= 3; g++) {
        const uG = g / 3, gp = atPath(bPts, uG).p, gr = R * mix(0.15, 0.1, uG)
        const alG = clamp(t + uG * (1 - t) * 0.45)
        m.at(safeFrame(gp, UP), gr).bind(flex, ph)
        closedBlob(m, 5, 3, (aa, bb, dx, dy, dz) => [dx, dy * 1.15, dz], {
          paint: (uu, vv) => m.root([0, 0, 0], UP, false).flex(amp / gr, alG, ph)
            .skin(0.65, 0.92).ink(mixc(pal.discAt(0.6 + vv * 0.35), pal.tip, vv * 0.45)).glow(pal.glow2, (0.35 + 0.65 * vv) * lit),
        })
      }
      m.at()
    } else {
      // Sweeping silvery-iridescent silky sugarcane arrow tassel wisp!
      const bPts = cleanPath(curve([s0.p, add(lerp(s0.p, bEnd, 0.5), [0, bL * 0.14, 0]), bEnd], 5))
      m.at().bind(flex, ph)
      solidTube(m, bPts, {
        keepRoot: true, sides: 3, cap: 'point', radius: u => R * 0.042 * (1 - u * 0.8),
        paint: u => m.root(atPath(bPts, u).p, UP, false).bind(flex, ph).flex(amp, clamp(t + u * (1 - t) * 0.45), ph)
          .skin(0.92, 0.7, 0.28).ink(mixc(silkCol, pal.discAt(0.68), u * 0.28), 0.78 + 0.22 * u)
          .glow(u > 0.5 ? pal.glow2 : pal.glow, (0.28 + 0.62 * u) * lit),
      })
      // Pair of fine silky side plumelets fanning off each branch.
      const rawS = cross(bDir, UP), sAxis = len(rawS) > 1e-4 ? norm(rawS) : perp(bDir)
      const mp = atPath(bPts, 0.5).p, al0 = clamp(t + 0.5 * (1 - t) * 0.45)
      for (const sg of [-1, 1]) {
        const sd = norm(add(bDir, mul(sAxis, sg * 0.55)))
        m.at().bind(flex, ph)
        solidTurned(m, mp, sd, R * 0.028, [[1, 0], [0.55, 7], [0, 16]], {
          sides: 3,
          paint: v => m.root(mad(mp, sd, v * R * 0.028 * 16), UP, false).bind(flex, ph).flex(amp, clamp(al0 + v * (1 - al0) * 0.45), ph)
            .skin(0.94, 0.75, 0.3).ink(silkCol).glow(pal.glow2, (0.25 + 0.65 * v) * lit),
        })
      }
    }
  }
  m.at()
}

export function buildSweetcane(ctx, m) {
  const { rng, g, pal, lit, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ stool: 3.2, field: 2.6, sorghum: 2.4, crystal: 2.4 }))
  const a0 = rng.range(0, TAU), spread = mix(0.55, 1.05, g.spread ?? 0.62)
  const rBase = clamp(H * (g.girth ?? 0.032), H * 0.02, H * 0.05)
  const nCanes = plan === 'sorghum' ? rng.int(3, 5) : plan === 'field' ? rng.int(9, 12) : rng.int(6, 9)
  const isCrystal = plan === 'crystal', isSorghum = plan === 'sorghum', ph = 0.2

  groundRoots(ctx, m, foot(H * 0.09), { share: 0.45 })
  // Grounded rhizome stool mound anchoring the cane clump.
  rockMound(ctx, m, [0, 0, 0], H * (plan === 'field' ? 0.34 : 0.22) * spread, H * 0.05, H * (plan === 'field' ? 0.34 : 0.22) * spread, { seed: a0, dark: 0.4 })

  for (let i = 0; i < nCanes; i++) {
    const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.2) / nCanes)
    const d = H * mix(0.02, plan === 'field' ? 0.28 : 0.16, q) * spread
    const base = [Math.cos(a) * d, 0, Math.sin(a) * d]
    const cH = H * (isSorghum ? mix(0.86, 0.62, q) : mix(0.88, 0.56, q)) * rng.range(0.88, 1.08)
    const lean = plan === 'field'
      ? norm([Math.cos(a0) * 0.34 + Math.cos(a) * 0.12, 1, Math.sin(a0) * 0.34 + Math.sin(a) * 0.12])
      : norm([Math.cos(a) * (0.06 + q * 0.22 * spread), 1, Math.sin(a) * (0.06 + q * 0.22 * spread)])

    const sp = growCurve(rng, base, lean, cH, {
      goal: plan === 'field' ? norm([Math.cos(a0) * 0.42, 0.92, Math.sin(a0) * 0.42]) : UP,
      pull: 1.15, wander: 0.08, steps: ctx.k(22, 10), floor: 0,
    })
    const nJoints = rng.int(7, 10), r0 = rBase * mix(1.12, 0.78, q), f1 = clamp(cH / H * 0.55, 0.22, 0.6)
    const stripePhase = a + i
    const hasPlume = isSorghum ? i < 3 : i < (plan === 'field' ? 4 : 3)

    // 1. STOUT BARREL-INTERNODE JOINTED SUGARCANE STALK (double-ringed pale waxy nodes + barrelled segments!).
    const st = stalk(ctx, m, sp.pts, r0, r0 * (hasPlume ? 0.34 : 0.62), {
      f0: 0, f1, ph, sides: 10, flare: 0.25, soft: 0.32, gloss: 0.86, pearl: isCrystal ? 0.28 : 0.12,
      swell: t => {
        const u = (t * nJoints) % 1
        // Gently barrelled fleshy internode + crisp pinched groove & raised double node-band collar!
        const barrel = 0.94 + 0.12 * Math.sin(u * Math.PI)
        const ring = 0.16 * Math.exp(-(((u - 0.04) / 0.045) ** 2)) + 0.14 * Math.exp(-(((u - 0.96) / 0.045) ** 2))
        const neck = hasPlume ? 1 - 0.3 * smooth(0.84, 1, t) : 1
        return (barrel + ring) * neck
      },
      color: (t, ang) => {
        const u = (t * nJoints) % 1
        const nodeBand = Math.exp(-(((Math.min(u, 1 - u)) / 0.075) ** 2))
        const stripe = Math.sin(ang * 5 + stripePhase) * 0.5 + 0.5
        const stalkC = mixc(pal.leafAt(clamp(0.2 + t * 0.35)), pal.backAt(0.35 + stripe * 0.35), stripe * 0.52)
        const waxRing = mixc([0.95, 0.96, 0.85], pal.rim, 0.4)
        return mixc(stalkC, waxRing, nodeBand * 0.78)
      },
      glow: t => {
        const u = (t * nJoints) % 1
        const nodeGlow = Math.exp(-(((Math.min(u, 1 - u)) / 0.06) ** 2))
        return clamp(nodeGlow * (isCrystal ? 0.88 : 0.45))
      },
      glowColor: pal.glow2,
    })

    // 2. Alternating glowing node eye-buds (and glowing crystal sugar-geode clusters on `crystal` plan!) riding cane as part=0.
    const planeX = [-Math.sin(a + 0.6), 0, Math.cos(a + 0.6)]
    for (let j = 1; j < nJoints; j++) {
      const t = j / nJoints, nd = st.at(t), sg = j % 2 ? 1 : -1
      const side = mul(planeX, sg)
      if (j < nJoints * 0.65) {
        // Swollen oval eye-bud (or glowing crystal sap geode cluster!) right at the node band.
        const budP = mad(nd.o, side, nd.r * 0.92), bDir = norm(add(mul(side, 0.75), mul(nd.y, 0.65)))
        m.at().bind(nd.flex, ph)
        holdPivot(m, nd.o, bDir, () => {
          if (isCrystal) {
            for (let c = 0; c < 3; c++) {
              const ca = c * 2.1 + j, cd = norm(add(bDir, [Math.cos(ca) * 0.45, 0.2, Math.sin(ca) * 0.45]))
              solidTurned(m, mad(budP, side, -nd.r * 0.15), cd, nd.r * 0.28, [[0.8, 0], [1, 1.5], [0, 3.4]], {
                sides: 5,
                paint: v => m.flex(0, 0, ph).skin(0.85, 0.98, 0.35).ink(mixc(pal.rim, pal.tip, v * 0.6)).glow(pal.glow2, (0.45 + 0.55 * v) * lit),
              })
            }
          } else {
            m.f = safeFrame(budP, bDir); m.k = nd.r * 0.42
            closedBlob(m, 6, 4, (aa, bb, dx, dy, dz) => [dx * 0.75, dy * 1.25, dz * 0.62], {
              paint: (uu, vv) => m.flex(0, 0, ph).skin(0.65, 0.9).ink(pal.tip).glow(pal.glow2, (0.35 + 0.55 * vv) * lit),
            })
            m.at()
          }
        }, 0)
      }
      // 3. Sweeping upper V-fan of long gracefully arching two-ranked sugarcane sword-blades!
      if (t >= 0.42) {
        const bDir = norm(add(mul(side, 0.74), mul(nd.y, mix(0.75, 0.98, (t - 0.4) / 0.6))))
        const bL = H * mix(0.58, 0.36, (t - 0.4) / 0.6) * rng.range(0.88, 1.12)
        caneBlade(ctx, m, nd.o, bDir, bL, H * mix(0.056, 0.038, t), {
          curl: mix(1.02, 0.65, (t - 0.4) / 0.6), flex: nd.flex, ph, tone: (i % 3) * 0.04,
        })
      }
    }

    // Slender sugarcane brace/prop rootlets stepping down from the lowest cane node onto the stool mound!
    const lowN = st.at(0.11)
    for (let p = 0; p < 3; p++) {
      const pa = a + (p - 1) * 0.85, pr = r0 * 2.8 + H * 0.04
      const footP = [base[0] + Math.cos(pa) * pr, 0, base[2] + Math.sin(pa) * pr]
      const midP = [mix(lowN.o[0], footP[0], 0.55), lowN.o[1] * 0.72, mix(lowN.o[2], footP[2], 0.55)]
      stalk(ctx, m, cleanPath(curve([lowN.o, midP, footP], 6)), r0 * 0.18, r0 * 0.1, { f0: lowN.flex, f1: 0, ph, sides: 4, flare: 0, gloss: 0.45 })
    }

    // 4. Summit crowning blades + towering silvery feathery sugarcane "arrow" plume on the tallest canes!
    if (hasPlume) {
      sugarcanePlume(ctx.fork('sp' + i), m, st.top, steer(st.dir, UP, 0.55), H * (isSorghum ? 0.28 : 0.34), H * (isSorghum ? 0.1 : 0.14), {
        sorghum: isSorghum, flex: f1, ph, seed: a + i * 2.1,
      })
    } else {
      for (const sg of [-1, 1]) {
        const bDir = norm(add(mul(planeX, sg * 0.44), mul(st.dir, 0.92)))
        caneBlade(ctx, m, st.top, bDir, H * 0.42, H * 0.04, { curl: 0.78, flex: f1, ph, tone: 0.06 })
      }
    }
  }
  m.at()
}
