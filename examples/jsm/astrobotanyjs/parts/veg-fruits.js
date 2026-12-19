// Fruiting vegetables, pods and gourd families:
// chilli (smouldering), tomato (lantern trusses), aubergine (lacquered velvet), peapod (glass/split pearl pods), pumpkin.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, sub, table, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, surface, turned } from '../core/shapes.js'
import { calyxCup, cleanPath, compoundLeaf, hash2, leafFrame, mixc, ROOTED_CLUB, ROOTED_DROP, sealedTube, stalk, starFlower, tendril, tint, unifyMotion, UP, veinedLeaf } from './veg.js'

// ---- 20. CHILLI (vegchilli) — Smouldering ember pepper pods ----

/** Glossy curved/twisted smouldering chilli pod: charred shoulder grading to incandescent molten ember tip. */
function chilliPod(ctx, m, joinP, dir, L, R, { kind = 'cayenne', seed = 0 } = {}) {
  const { pal, lit } = ctx, reaper = kind === 'reaper', N = ctx.k(20, 9)
  const pts = []; let p = joinP, e = norm(dir)
  const sideA = seed * 3.7, side = norm(add(mul(perp(e), Math.cos(sideA)), mul(cross(e, perp(e)), Math.sin(sideA))))
  const bend = kind === 'candle' ? 0.26 : kind === 'weeping' ? 1.55 : reaper ? 1.05 : 1.05
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p); p = mad(p, e, L / N)
    const turn = Math.sin(t * Math.PI * (kind === 'weeping' ? 1.75 : 1.08)) * bend / N * 2.1
    const curlTip = reaper && t > 0.54 ? (t - 0.54) * 4.6 / N : 0
    e = norm(add(e, mul(side, turn + curlTip)))
  }
  const fs = frames(cleanPath(pts))
  calyxCup(ctx, m, frame(joinP, fs[0].y), R * 1.15, { sepals: 5, len: 1.05, width: 0.34, curl: 0.2, flare: 0.85, dark: 0.65, glow: 0.25, seed })
  const radAt = t => {
    if (t <= 0 || t >= 1) return 0
    if (reaper) return R * table([[0, 0], [0.08, 0.84], [0.26, 1.12], [0.46, 0.82], [0.58, 0.24], [0.8, 0.13], [1, 0]], t)
    return R * table([[0, 0], [0.06, 0.68], [0.2, 1.0], [0.5, 0.82], [0.76, 0.42], [0.92, 0.14], [1, 0]], t)
  }
  const nu = ctx.sides(reaper ? 14 : 11)
  surface(m, nu, N, (u, v) => {
    const j = Math.round(v * N), fr = fs[j], a = u * TAU
    const wrinkle = reaper ? 1 + 0.17 * Math.sin(a * 4 + seed) * Math.sin(v * Math.PI) + 0.08 * Math.sin(v * 20 + a * 3) * Math.sin(v * Math.PI) : 1 - 0.05 * Math.abs(Math.cos(a * 2 + seed)) * Math.sin(v * Math.PI)
    const r = radAt(v) * wrinkle
    return add(fr.o, add(mul(fr.x, Math.cos(a) * r), mul(fr.z, Math.sin(a) * r)))
  }, {
    loop: true,
    paint: (u, v, wp) => {
      const a = u * TAU
      const ember = smooth(0.3, 0.94, v)
      const crack = smooth(0.14, 0.02, Math.abs(noise(Math.cos(a) * 2.8 + seed, v * 5.5, Math.sin(a) * 2.8))) * smooth(0.12, 0.55, v)
      // Dramatic charred obsidian shoulder grading through vivid smouldering ember belly to white-hot incandescent tip.
      const darkBase = tint(pal.base, 0.44)
      const midCol = mixc(pal.discAt(clamp(0.32 + v * 0.55)), pal.glow, 0.38)
      const hotCol = mixc(midCol, mixc(pal.tip, pal.glow2, 0.45), ember ** 1.3 * 0.82)
      const col = mixc(darkBase, hotCol, clamp(smooth(0.12, 0.64, v) * 0.94 + crack * 0.9))
      m.skin(0.28 + ember * 0.62, 0.98, 0.14)
        .ink(ctx.mark(col, wp, v), 0.54 + 0.46 * (1 - v * 0.18))
        .glow(ember > 0.52 || crack > 0.42 ? pal.glow2 : pal.glow, clamp(ember ** 1.25 * 1.0 + crack * 0.9) * lit)
    },
  })
}

export function vegchilli(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ bush: 3, ornamental: 2.5, reaper: 2.3, weeping: 2.2 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.024, 0.016, 0.036)
  const podKind = { bush: 'cayenne', ornamental: 'candle', reaper: 'reaper', weeping: 'weeping' }[plan]

  const growBranch = (p, dir, L, rad, f0, ph, level) => {
    const N = ctx.k(10, 5), pts = []; let q = p, d = norm(dir)
    const arch = plan === 'weeping' && level >= 1 ? -0.9 : 0.15
    for (let i = 0; i <= N; i++) {
      pts.push(q); q = mad(q, d, L / N)
      d = norm(add(d, [Math.sin(i * 1.1 + ph * 9) * 0.05, arch / N * (i / N), Math.cos(i * 1.1 + ph * 9) * 0.05]))
    }
    const f1 = clamp(f0 + (level === 0 ? 0.14 : 0.16), 0, 0.56)
    const st = stalk(ctx, m, pts, rad, rad * (level === 0 ? 0.72 : 0.52), {
      f0, f1, ph0: ph, ph1: ph + 0.04, sides: level === 0 ? 9 : 6, flare: level === 0 ? 0.55 : 0,
      glow: t => [pal.glow, level >= 1 ? t * 0.22 : 0],
    })
    if (level < 2) {
      const k = level === 0 ? rng.int(3, 5) : rng.int(2, 3)
      for (let i = 0; i < k; i++) {
        const t = level === 0 ? mix(0.62, 1, i / Math.max(1, k - 1)) : mix(0.45, 1, i / Math.max(1, k - 1))
        const nd = st.at(t), ba = a0 + i * GOLDEN + level * 1.4 + ph * 7
        const tilt = mix(0.42, 0.92, g.spread) * (level ? 0.85 : 1)
        const bd = norm([Math.cos(ba) * Math.sin(tilt), Math.cos(tilt), Math.sin(ba) * Math.sin(tilt)])
        growBranch(nd.p, bd, L * rng.range(0.62, 0.82), nd.r * 0.72, nd.flex, nd.phase, level + 1)
      }
    }
    if (level >= 1) {
      const nL = level === 1 ? 4 : 5
      for (let i = 0; i < nL; i++) {
        const t = mix(0.24, 0.95, i / Math.max(1, nL - 1)), nd = st.at(t), la = a0 + i * GOLDEN + ph * 11
        // Angle glossy pepper leaves outward and slightly downward so foliage reads lushly around the glowing pods.
        const ld = norm([Math.cos(la) * 0.92, 0.12, Math.sin(la) * 0.92]), Ll = H * rng.range(0.14, 0.22)
        veinedLeaf(ctx, m, leafFrame(nd.p, ld), Ll, Ll * 0.52, { shape: 'ovate', serr: 0, cup: 0.2, droop: 0.42, veins: 6, glowVein: 0.22, gloss: 0.78, tone: -0.16, nu: 6, nv: 7, seed: i * 3 + ph * 20 })
      }
    }
    if (level === 2) {
      const nPods = plan === 'reaper' ? rng.int(1, 2) : rng.int(2, 3)
      for (let i = 0; i < nPods; i++) {
        const t = mix(0.35, 0.95, i / Math.max(1, nPods - 1)), nd = st.at(t)
        const upPod = plan === 'ornamental', pa = a0 + i * 2.4 + ph * 15
        const pedD = upPod ? norm([Math.cos(pa) * 0.28, 1, Math.sin(pa) * 0.28]) : norm([Math.cos(pa) * 0.32, -0.92, Math.sin(pa) * 0.32])
        const pedL = H * rng.range(0.035, 0.06), pEnd = mad(nd.p, pedD, pedL)
        const pL = H * (podKind === 'weeping' ? rng.range(0.2, 0.28) : podKind === 'reaper' ? rng.range(0.16, 0.22) : podKind === 'candle' ? rng.range(0.13, 0.18) : rng.range(0.15, 0.22)) * (g.tipSize ?? 1)
        const pR = pL * (podKind === 'reaper' ? 0.28 : podKind === 'weeping' ? 0.12 : podKind === 'candle' ? 0.17 : 0.19)
        sealedTube(m, [nd.p, pEnd], { sides: 4, radius: () => H * 0.0045, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.65)).glow() })
        chilliPod(ctx, m, pEnd, pedD, pL, pR, { kind: podKind, seed: i * 4.1 + ph * 30 })
      }
      if (rng.chance(0.45)) {
        const nd = st.at(0.88), fd = norm([Math.cos(ph * 25) * 0.5, 0.5, Math.sin(ph * 25) * 0.5]), fp = mad(nd.p, fd, H * 0.04)
        sealedTube(m, [nd.p, fp], { sides: 3, radius: () => H * 0.003, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.7)).glow() })
        starFlower(ctx, m, frame(fp, fd), H * 0.042, { petals: 5, cup: 0.18, reflex: 0.25, glow: 0.8, cone: true, seed: ph * 40 })
      }
    }
  }
  growBranch([0, 0, 0], norm([Math.cos(a0) * 0.08, 1, Math.sin(a0) * 0.08]), H * 0.38, r0, 0, 0.1, 0)
  unifyMotion(m, 0, H, { maxFlex: 0.36, maxAmp: 0.062, ph: 0.16 })
}

// ---- 21. TOMATO (vegtomato) — Translucent jewel-lantern tomatoes & star calyxes ----

/** One plump glossy glowing tomato (cherry orb, plum, or ribbed heirloom beefsteak) with inner glowing locules & 5-pointed star calyx. */
function tomatoFruit(ctx, m, topP, R, { heirloom = false, plum = false, ripe = 1, seed = 0 } = {}) {
  const { pal, lit } = ctx
  const squash = heirloom ? 0.76 : plum ? 1.24 : 0.94, ribs = heirloom ? 9 : 0
  const center = [topP[0], topP[1] - R * squash * 0.92, topP[2]]
  calyxCup(ctx, m, frame([topP[0], topP[1] + R * 0.04, topP[2]], [0, -1, 0]), R * 0.72, { sepals: 5, len: 1.2, width: 0.3, curl: -0.35, flare: 0.96, dark: 0.52, glow: 0.24, seed })
  const f = frame(center, UP)
  m.at(f, 1)
  // Glowing internal seed-chamber (locule) core joined up to calyx/pedicel by a sealed placental column.
  sealedTube(m, [[0, R * squash * 0.32, 0], [0, R * squash * 0.96, 0]], {
    sides: 5, cap: 'round', radius: () => R * 0.14,
    paint: () => m.skin(0.75, 0.85).ink(pal.tip).glow(pal.glow, 0.7 * lit),
  })
  surface(m, ctx.k(11, 6), ctx.k(8, 5), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const lobe = 1 + 0.22 * Math.cos(a * (heirloom ? 5 : 3) + seed) * sb
    return [Math.cos(a) * sb * R * 0.52 * lobe, -Math.cos(b) * R * squash * 0.62, Math.sin(a) * sb * R * 0.52 * lobe]
  }, {
    loop: true, paint: (u, v) => {
      const lobe = 0.5 + 0.5 * Math.cos(u * TAU * (heirloom ? 5 : 3) + seed)
      m.skin(0.85, 0.95, 0.2).ink(pal.tip).glow(ripe > 0.5 ? pal.glow2 : pal.glow, (0.58 + 0.42 * lobe) * (0.4 + 0.6 * ripe) * lit)
    },
  })
  // Rich ruby/amber/coral translucent outer tomato skin (glass: true with saturated colour so it glows like a jewel lantern!).
  const nu = ctx.k(heirloom ? 24 : 16, 9), nv = ctx.k(heirloom ? 14 : 11, 7)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const dimple = 1 - 0.16 * Math.exp(-((Math.PI - b) ** 2) * 8) - 0.1 * Math.exp(-(b * b) * 8)
    const pleat = heirloom ? 1 - 0.15 * Math.abs(Math.cos(a * ribs * 0.5 + seed)) ** 1.4 * sb : 1
    const r = R * dimple * pleat
    return [Math.cos(a) * sb * r, -Math.cos(b) * r * squash, Math.sin(a) * sb * r]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const crease = heirloom ? Math.abs(Math.cos(u * TAU * ribs * 0.5 + seed)) ** 6 * Math.sin(v * Math.PI) : 0
      const ripeSkin = mixc(tint(pal.backAt(clamp(0.16 + v * 0.28)), 0.8), mixc(pal.discAt(clamp(0.28 + v * 0.4)), pal.glow, 0.38), 0.68)
      const skinC = mixc(pal.leafAt(0.36), ripeSkin, ripe)
      const col = mixc(skinC, pal.rim, crease * 0.42)
      m.skin(0.52 - crease * 0.18, 1, 0.18)
        .ink(ctx.mark(col, m.world(p), v), 0.68 + 0.32 * v)
        .glow(pal.glow, clamp(0.18 + crease * 0.52) * ripe * lit)
    },
  })
  m.at()
}

/** Hanging herringbone tomato truss graduating from large ripe glowing orbs to small buds at its tip. */
function tomatoTruss(ctx, m, base, outDir, L, R0, { count = 6, heirloom = false, plum = false, seed = 0 } = {}) {
  const { pal } = ctx, N = ctx.k(12, 6), pts = []
  let p = base, e = norm(add(mul(outDir, 0.72), [0, -0.68, 0]))
  for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, e, L / N); e = norm(add(e, [0, -1.2 / N, 0])) }
  const fs = frames(cleanPath(pts)), side0 = len(cross(UP, outDir)) > 1e-4 ? norm(cross(UP, outDir)) : perp(outDir)
  sealedTube(m, fs, { sides: 5, cap: 'point', radius: t => L * 0.02 * (1.1 - t * 0.6), paint: () => m.skin(0.45, 0.55).ink(pal.stemAt(0.6)).glow() })
  for (let i = 0; i < count; i++) {
    const t = mix(0.18, 0.94, count > 1 ? i / (count - 1) : 0.5), fr = fs[Math.round(t * N)]
    const s = i % 2 ? 1 : -1, R = R0 * mix(1.06, 0.54, t)
    const pedEnd = add(fr.o, add(mul(side0, s * R * 1.15), [0, -R * 0.55, 0]))
    sealedTube(m, [fr.o, lerp(fr.o, pedEnd, 0.5), pedEnd], { sides: 4, radius: () => L * 0.012, paint: () => m.skin(0.45, 0.55).ink(pal.stemAt(0.65)).glow() })
    tomatoFruit(ctx, m, pedEnd, R, { heirloom, plum, ripe: clamp(1.15 - t * 0.65), seed: seed + i * 2.7 })
  }
}

export function vegtomato(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cherry: 3, heirloom: 2.6, arch: 2.2, bush: 2.2 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.018, 0.012, 0.028)
  const heirloom = plan === 'heirloom', plum = plan === 'bush' && rng.chance(0.55)
  const nVines = plan === 'arch' ? 2 : plan === 'bush' ? rng.int(4, 5) : rng.int(3, 4)

  for (let i = 0; i < nVines; i++) {
    const a = a0 + i / nVines * TAU + rng.range(-0.2, 0.2), out = [Math.cos(a), 0, Math.sin(a)]
    const vh = H * (plan === 'bush' ? rng.range(0.68, 0.92) : rng.range(0.84, 1.06)), sp = H * mix(0.16, 0.36, g.spread)
    const pts = plan === 'arch'
      ? curve([[out[0] * r0, 0, out[2] * r0], [out[0] * sp * 0.55, vh * 0.52, out[2] * sp * 0.55], [out[0] * sp * 1.15, vh * 0.96, out[2] * sp * 1.15], [out[0] * sp * 1.5, vh * 0.72, out[2] * sp * 1.5]], ctx.k(20, 8))
      : curve([[out[0] * r0, 0, out[2] * r0], [out[0] * sp * 0.45, vh * 0.4, out[2] * sp * 0.45], [out[0] * sp * 0.95, vh * 0.76, out[2] * sp * 0.95], [out[0] * sp * 0.78, vh, out[2] * sp * 0.78]], ctx.k(18, 8))
    const st = stalk(ctx, m, pts, r0 * 1.1, r0 * 0.36, { f0: 0, f1: 0.46, ph0: 0.15, sides: 7, flare: 0.35 })
    const nL = rng.int(4, 6)
    for (let j = 0; j < nL; j++) {
      const t = mix(0.18, 0.92, j / Math.max(1, nL - 1)), nd = st.at(t)
      const la = a + (j % 2 ? 1.1 : -1.1) + rng.range(-0.25, 0.25), ld = norm([Math.cos(la) * 0.9, 0.3, Math.sin(la) * 0.9])
      const Ll = H * rng.range(0.24, 0.36) * (1.1 - t * 0.26)
      compoundLeaf(ctx, m, nd.p, ld, Ll, { pairs: 3, leafW: 0.28, shape: 'ovate', serr: 0.24, droop: 0.48, tiltDown: 0.55, tone: rng.range(-0.16, -0.02), glowVein: 0.22, seed: i * 11 + j })
    }
    const nTr = plan === 'cherry' || plan === 'arch' ? rng.int(2, 3) : 2
    for (let k = 0; k < nTr; k++) {
      const t = mix(0.36, 0.82, nTr > 1 ? k / (nTr - 1) : 0.6), nd = st.at(t)
      const ta = a + (k % 2 ? 0.55 : -0.55), tOut = [Math.cos(ta), 0, Math.sin(ta)]
      const trL = H * (heirloom ? 0.16 : plan === 'cherry' ? 0.28 : 0.2)
      const fR = H * (heirloom ? 0.088 : plan === 'cherry' ? 0.044 : 0.064) * (g.tipSize ?? 1)
      const cnt = heirloom ? rng.int(2, 3) : plan === 'cherry' ? rng.int(5, 6) : rng.int(3, 5)
      if (nd.p[1] - trL - fR * 1.4 < H * 0.06) continue
      tomatoTruss(ctx, m, nd.p, tOut, trL, fR, { count: cnt, heirloom, plum, seed: i * 9 + k * 5 })
    }
    const fNd = st.at(0.95), fa = a + 0.8, fd = norm([Math.cos(fa) * 0.65, 0.65, Math.sin(fa) * 0.65]), fp = mad(fNd.p, fd, H * 0.06)
    sealedTube(m, [fNd.p, fp], { sides: 3, radius: () => H * 0.0035, paint: () => m.skin(0.45, 0.5).ink(pal.stemAt(0.75)).glow() })
    starFlower(ctx, m, frame(fp, fd), H * 0.052, { petals: 5, cup: 0.12, reflex: 0.34, glow: 0.9, cone: true, seed: i * 7 })
  }
  unifyMotion(m, 0, H, { maxFlex: 0.38, maxAmp: 0.065, ph: 0.16 })
}

// ---- 22. AUBERGINE (vegaubergine) — Lacquered iridescent teardrops & spiky calyx helmets ----

/** Sleek mirror-glossy teardrop or curving slender aubergine gripped by a clasping clawed calyx helmet. */
function aubergineFruit(ctx, m, joinP, dir, L, R, { slender = false, ribbed = false, seed = 0 } = {}) {
  const { pal, lit } = ctx, N = ctx.k(20, 9), pts = []
  let p = joinP, e = norm(dir)
  const sideA = seed * 2.9, side = norm(add(mul(perp(e), Math.cos(sideA)), mul(cross(e, perp(e)), Math.sin(sideA))))
  const curveAmt = slender ? 0.95 : 0.22
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p); p = mad(p, e, L / N)
    e = norm(add(e, mul(side, Math.sin(t * Math.PI) * curveAmt / N * 2.2)))
  }
  const fs = frames(cleanPath(pts))
  calyxCup(ctx, m, frame(mad(joinP, fs[0].y, -R * 0.08), fs[0].y), R * (slender ? 1.15 : 0.72), {
    sepals: 5, len: slender ? 1.3 : 1.15, width: 0.42, curl: -0.18, flare: 0.72, dark: 0.55, glow: 0.48, seed,
  })
  const radAt = t => {
    if (t <= 0 || t >= 1) return 0
    if (slender) return R * table([[0, 0], [0.06, 0.58], [0.22, 0.78], [0.62, 0.96], [0.86, 1.0], [0.96, 0.62], [1, 0]], t)
    return R * table([[0, 0], [0.06, 0.36], [0.24, 0.56], [0.54, 0.92], [0.76, 1.02], [0.91, 0.8], [0.97, 0.42], [1, 0]], t)
  }
  const nu = ctx.sides(ribbed ? 22 : 16)
  surface(m, nu, N, (u, v) => {
    const j = Math.round(v * N), fr = fs[j], a = u * TAU
    const rib = ribbed ? 1 - 0.1 * Math.abs(Math.cos(a * 4 + seed)) ** 1.6 * Math.sin(v * Math.PI) : 1
    const r = radAt(v) * rib
    return add(fr.o, add(mul(fr.x, Math.cos(a) * r), mul(fr.z, Math.sin(a) * r)))
  }, {
    loop: true,
    paint: (u, v, wp) => {
      const a = u * TAU
      const neb = smooth(0.095, 0.012, Math.abs(noise(Math.cos(a) * 2.8 + seed, v * 5.2, Math.sin(a) * 2.8))) * smooth(0.15, 0.85, v)
      const stripe = ribbed ? Math.abs(Math.cos(a * 4 + seed)) ** 8 * Math.sin(v * Math.PI) : 0
      const baseC = tint(pal.backAt(clamp(0.05 + v * 0.28)), 0.72)
      const col = mixc(baseC, pal.discAt(0.8), clamp(neb * 0.84 + stripe * 0.82))
      m.skin(0.32 + neb * 0.4, 1, 0.56)
        .ink(ctx.mark(col, wp, v), 0.56 + 0.44 * (1 - Math.abs(v - 0.65)))
        .glow(neb > 0.35 ? pal.glow2 : pal.glow, clamp(neb * 1.0 + stripe * 0.82 + smooth(0.88, 1, v) * 0.4) * lit)
    },
  })
}

export function vegaubergine(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ globe: 3, slender: 2.6, cluster: 2.2, standard: 2.2 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.028, 0.018, 0.042)
  const slender = plan === 'slender', ribbed = plan === 'cluster'

  const trunkH = H * (plan === 'standard' ? 0.5 : 0.32)
  const tr = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.02, trunkH * 0.5, Math.sin(a0) * H * 0.02], [Math.cos(a0) * H * 0.04, trunkH, Math.sin(a0) * H * 0.04]], ctx.k(12, 6)),
    r0 * 1.15, r0 * 0.85, { f0: 0, f1: 0.14, ph0: 0.15, sides: 9, flare: 0.55 })

  const nArms = Math.round(clamp(g.arms ?? 4, 3, 6))
  for (let i = 0; i < nArms; i++) {
    const t0 = mix(0.68, 1, i / Math.max(1, nArms - 1)), nd = tr.at(t0)
    const a = a0 + i / nArms * TAU + rng.range(-0.22, 0.22), out = [Math.cos(a), 0, Math.sin(a)]
    const armL = H * rng.range(0.45, 0.66), sp = armL * mix(0.55, 0.95, g.spread)
    const pts = curve([nd.p, add(nd.p, [out[0] * sp * 0.52, armL * 0.58, out[2] * sp * 0.52]), add(nd.p, [out[0] * sp, armL * (plan === 'standard' ? 0.72 : 0.9), out[2] * sp])], ctx.k(14, 6))
    const br = stalk(ctx, m, pts, nd.r * 0.72, nd.r * 0.34, { f0: nd.flex, f1: nd.flex + 0.24, ph0: 0.15, sides: 7, flare: 0 })
    // Lush velvety wavy-lobed aubergine leaves clothing the arching arms generously around the heavy fruit.
    const nL = rng.int(5, 7)
    for (let j = 0; j < nL; j++) {
      const t = mix(0.2, 0.98, j / (nL - 1)), lnd = br.at(t), la = a + (j % 2 ? 1 : -1) * 1.05
      const ld = norm([Math.cos(la) * 0.9, 0.16, Math.sin(la) * 0.9]), Ll = H * rng.range(0.26, 0.36) * (1.12 - t * 0.22)
      veinedLeaf(ctx, m, leafFrame(lnd.p, ld), Ll, Ll * 0.72, {
        shape: 'ovate', lobes: 3, lobeDepth: 0.22, cup: 0.22, droop: 0.48, veins: 6, glowVein: 0.36, gloss: 0.32, soft: 0.78, tone: -0.1, nu: 8, nv: 10, seed: i * 7 + j,
      })
    }
    const nFr = slender ? rng.int(2, 3) : rng.int(1, 2)
    for (let k = 0; k < nFr; k++) {
      const t = mix(0.42, 0.82, nFr > 1 ? k / (nFr - 1) : 0.6), fnd = br.at(t)
      const fL = H * (slender ? rng.range(0.22, 0.32) : rng.range(0.18, 0.26)) * (g.tipSize ?? 1)
      const fR = fL * (slender ? 0.16 : 0.38)
      const pedL = H * 0.055, pEnd = add(fnd.p, [out[0] * pedL * 0.35, -pedL, out[2] * pedL * 0.35])
      if (pEnd[1] - fL < H * 0.05) continue
      sealedTube(m, [fnd.p, lerp(fnd.p, pEnd, 0.5), pEnd], { sides: 5, radius: () => H * 0.01, paint: () => m.skin(0.35, 0.5).ink(pal.stemAt(0.45)).glow() })
      aubergineFruit(ctx, m, pEnd, norm([out[0] * 0.15, -1, out[2] * 0.15]), fL, fR, { slender, ribbed, seed: i * 11 + k * 5 })
    }
    if (rng.chance(0.75)) {
      const fd = norm([out[0] * 0.7, 0.55, out[2] * 0.7]), fp = mad(br.tip, fd, H * 0.055)
      sealedTube(m, [br.tip, fp], { sides: 4, radius: () => H * 0.004, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.6)).glow() })
      starFlower(ctx, m, frame(fp, fd), H * 0.062, { petals: 5, cup: 0.22, reflex: 0.18, glow: 0.88, cone: true, seed: i * 3 })
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.34, maxAmp: 0.058, ph: 0.15 })
}

// ---- 23. PEAPOD (vegpeapod) — Translucent & split crescent pods cradling luminous pearl-peas ----

/** Crescent curved peapod (translucent glass OR split open) holding a neat row of glowing pearl-peas anchored via funicles. */
function pearlPod(ctx, m, joinP, dir, L, R, { nPeas = 5, split = false, seed = 0 } = {}) {
  const { pal, lit } = ctx, N = ctx.k(22, 10), pts = []
  let p = joinP, e = norm(dir)
  const curvePlane = norm(cross(e, UP))
  const inCurve = len(curvePlane) > 1e-4 ? norm(cross(curvePlane, e)) : perp(e)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p); p = mad(p, e, L / N)
    e = norm(add(e, mul(inCurve, 0.85 / N * (0.4 + t))))
  }
  const fs = frames(cleanPath(pts))
  calyxCup(ctx, m, frame(joinP, fs[0].y), R * 0.9, { sepals: 5, len: 1.0, width: 0.34, curl: 0.1, flare: 0.7, dark: 0.75, glow: 0.25, seed })

  const frameAt = j => {
    const fr = fs[j]
    const dors = norm(sub(inCurve, mul(fr.y, dot(inCurve, fr.y))))
    const side = norm(cross(dors, fr.y))
    return { o: fr.o, y: fr.y, dors, side }
  }
  const podEnv = t => t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) ** 0.55 * (1 + 0.14 * Math.sin(t * nPeas * Math.PI) ** 2)

  // Luminous pearl-peas lined neatly along the pod, EACH joined to the dorsal seam by a sealed glowing funicle.
  for (let i = 0; i < nPeas; i++) {
    const t = mix(0.16, 0.84, nPeas > 1 ? i / (nPeas - 1) : 0.5), j = Math.round(t * N)
    const fr = frameAt(j), pr = R * 0.72 * Math.sin(Math.PI * t) ** 0.32
    const seamP = mad(fr.o, fr.dors, R * (split ? 1.18 : 1.24) * podEnv(t))
    const peaC = mad(fr.o, fr.dors, R * 0.12)
    sealedTube(m, [seamP, lerp(seamP, peaC, 0.5), peaC], {
      sides: 4, cap: 'round', radius: () => pr * 0.24,
      paint: s => m.skin(0.7, 0.8).ink(pal.threadAt(s)).glow(pal.glow, (0.45 + 0.45 * s) * lit),
    })
    const pf = frame(peaC, fr.dors)
    m.at(pf, 1)
    surface(m, ctx.k(11, 6), ctx.k(8, 5), (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      return [Math.cos(a) * sb * pr, -Math.cos(b) * pr, Math.sin(a) * sb * pr]
    }, {
      loop: true, paint: (u, v) => m.skin(0.84, 0.98, 0.38).ink(mixc(pal.tip, pal.glow2, 0.32)).glow(i % 2 ? pal.glow2 : pal.glow, (0.82 + 0.18 * Math.sin(v * Math.PI)) * lit),
    })
    m.at()
  }

  if (split) {
    for (const sgn of [-1, 1]) {
      surface(m, ctx.k(8, 4), N, (u, v) => {
        const j = Math.round(v * N), fr = frameAt(j), env = podEnv(v)
        const openA = smooth(0.08, 0.92, v) * 0.72
        const ang = u * Math.PI * (0.94 - openA * 0.35)
        const flatW = R * 0.72 * env, tallH = R * 1.18 * env
        const lx = Math.sin(ang) * flatW * sgn + sgn * openA * R * 0.65 * u * u
        const lz = Math.cos(ang) * tallH
        return add(fr.o, add(mul(fr.side, lx), mul(fr.dors, lz)))
      }, {
        thin: true, paint: (u, v, wp) => {
          const edge = smooth(0.75, 1, u), seam = 1 - smooth(0, 0.18, u)
          const c = mixc(tint(pal.leafAt(clamp(0.18 + v * 0.38)), 0.74), pal.rim, Math.max(edge, seam) * 0.55)
          m.root(wp, UP, false).skin(0.72, 0.78, 0.15).ink(ctx.mark(c, wp, v), 0.58 + 0.42 * u).glow(edge > 0.4 ? pal.glow2 : pal.glow, clamp(edge * 0.75 + seam * 0.45) * lit)
        },
      })
    }
  } else {
    surface(m, ctx.sides(14), N, (u, v) => {
      const j = Math.round(v * N), fr = frameAt(j), a = u * TAU, env = podEnv(v)
      const seam = Math.abs(Math.cos(a)) ** 10 * 0.16
      const lx = Math.sin(a) * R * 0.72 * env
      const lz = Math.cos(a) * R * (1.14 + seam) * env
      return add(fr.o, add(mul(fr.side, lx), mul(fr.dors, lz)))
    }, {
      loop: true, glass: true,
      paint: (u, v, wp) => {
        const seam = Math.abs(Math.cos(u * TAU)) ** 12
        const c = mixc(tint(pal.leafAt(clamp(0.24 + v * 0.42)), 0.86), pal.rim, seam * 0.62)
        m.skin(0.78 - seam * 0.28, 0.96, 0.3).ink(ctx.mark(c, wp, v), 0.75 + 0.25 * v).glow(pal.glow, clamp(seam * 0.7 + 0.14) * lit)
      },
    })
  }
}

/** Sculptural winged butterfly pea blossom. */
function peaFlower(ctx, m, f, R) {
  const { pal, lit } = ctx
  m.at(f, R)
  for (const [ang, w, l, tilt] of [[0, 0.75, 1.05, 0.3], [1.15, 0.42, 0.85, 0.85], [-1.15, 0.42, 0.85, 0.85]]) {
    surface(m, 5, 6, (u, v) => {
      const s = (u - 0.5) * 2, bw = w * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9)) ** 0.65
      const r = v * l * Math.sin(tilt), y = v * l * Math.cos(tilt)
      const ca = Math.cos(ang), sa = Math.sin(ang)
      return [ca * r - sa * s * bw, y + s * s * bw * 0.2, sa * r + ca * s * bw]
    }, {
      thin: true, paint: (u, v, p) => m.root(p, UP, false).skin(0.88, 0.65, 0.2).ink(pal.discAt(clamp(0.25 + v * 0.7)), 0.6 + 0.4 * v).glow(v > 0.6 ? pal.glow2 : pal.glow, (0.35 + 0.55 * v) * lit),
    })
  }
  m.at()
}

export function vegpeapod(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ braid: 3, arch: 2.5, bush: 2.3, cascade: 2.2 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.011, 0.007, 0.017)
  const nVines = plan === 'bush' ? rng.int(4, 6) : plan === 'cascade' ? 4 : rng.int(3, 5)

  for (let i = 0; i < nVines; i++) {
    const a = a0 + i / nVines * TAU, out = [Math.cos(a), 0, Math.sin(a)]
    const vh = H * (plan === 'bush' ? rng.range(0.55, 0.82) : rng.range(0.84, 1.06)), N = ctx.k(22, 9), pts = []
    if (plan === 'arch') {
      const sp = H * mix(0.24, 0.48, g.spread)
      for (let j = 0; j <= N; j++) {
        const t = j / N, r = sp * t ** 0.85, y = Math.sin(t * Math.PI * 0.84) * vh
        pts.push([out[0] * r, Math.max(0.06 * H, y) * smooth(0, 0.08, t), out[2] * r])
      }
    } else if (plan === 'bush') {
      const sp = H * mix(0.22, 0.42, g.spread)
      for (let j = 0; j <= N; j++) {
        const t = j / N, w = Math.sin(t * 6 + i) * r0 * 2.5
        pts.push([out[0] * sp * t + w, vh * t * (1.15 - t * 0.2), out[2] * sp * t - w])
      }
    } else {
      const cx = plan === 'cascade' ? Math.cos(a0 + (i < 2 ? 0 : Math.PI)) * H * 0.14 : 0
      const cz = plan === 'cascade' ? Math.sin(a0 + (i < 2 ? 0 : Math.PI)) * H * 0.14 : 0
      const turns = rng.range(2.0, 3.2)
      for (let j = 0; j <= N; j++) {
        const t = j / N, ang = a + t * turns * TAU, rad = H * mix(0.065, 0.015, t) * smooth(0, 0.12, t)
        pts.push([cx * smooth(0, 0.25, t) + Math.cos(ang) * rad, t * vh, cz * smooth(0, 0.25, t) + Math.sin(ang) * rad])
      }
    }
    const st = stalk(ctx, m, pts, r0 * 1.1, r0 * 0.42, { f0: 0, f1: 0.46, ph0: 0.15, sides: 6, flare: 0.25 })
    const nNodes = rng.int(5, 7)
    for (let j = 0; j < nNodes; j++) {
      const t = mix(0.22, 0.96, j / (nNodes - 1)), nd = st.at(t), na = a + j * GOLDEN
      const nOut = [Math.cos(na), 0, Math.sin(na)]
      const Ll = H * rng.range(0.13, 0.19), ld = norm([nOut[0] * 0.9, 0.26, nOut[2] * 0.9])
      const mid = mad(nd.p, ld, Ll * 0.48), end = mad(nd.p, ld, Ll * 0.88)
      sealedTube(m, [nd.p, mid, end], { sides: 3, radius: () => r0 * 0.32, paint: () => m.skin(0.5, 0.55).ink(pal.leafAt(0.35)).glow() })
      const sd = len(cross(ld, UP)) > 1e-4 ? norm(cross(ld, UP)) : perp(ld)
      for (const q of [mid, end]) for (const s of [-1, 1]) {
        const bDir = norm(add(mul(sd, s * 0.82), add(mul(ld, 0.35), [0, -0.42, 0])))
        veinedLeaf(ctx, m, leafFrame(q, bDir, sd), Ll * 0.58, Ll * 0.44, { shape: 'ovate', serr: 0, cup: 0.22, droop: 0.28, veins: 5, glowVein: 0.3, gloss: 0.65, nu: 5, nv: 6, seed: i * 9 + j + s })
      }
      tendril(ctx, m, end, norm(add(ld, [0, 0.35, 0])), Ll * 1.05, r0 * 0.24, { turns: rng.range(3.5, 5.5), seed: i * 5 + j })
      if (j % 2 === 1 && nd.p[1] > H * 0.22) {
        const podL = H * rng.range(0.14, 0.22) * (g.tipSize ?? 1), podR = podL * 0.14
        const pedL = H * 0.045, pedD = norm([nOut[0] * 0.4, -0.9, nOut[2] * 0.4]), pEnd = mad(nd.p, pedD, pedL)
        const isSplit = plan === 'bush' ? rng.chance(0.65) : rng.chance(0.45)
        sealedTube(m, [nd.p, pEnd], { sides: 4, radius: () => r0 * 0.34, paint: () => m.skin(0.45, 0.55).ink(pal.stemAt(0.6)).glow() })
        pearlPod(ctx, m, pEnd, norm([nOut[0] * 0.22, -0.96, nOut[2] * 0.22]), podL, podR, { nPeas: rng.int(4, 6), split: isSplit, seed: i * 13 + j * 4 })
      } else if (j >= nNodes - 2) {
        const fd = norm([nOut[0] * 0.72, 0.62, nOut[2] * 0.72]), fp = mad(nd.p, fd, H * 0.055)
        sealedTube(m, [nd.p, fp], { sides: 3, radius: () => r0 * 0.28, paint: () => m.skin(0.45, 0.55).ink(pal.stemAt(0.7)).glow() })
        peaFlower(ctx, m, frame(fp, fd), H * 0.062)
      }
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.42, maxAmp: 0.072, ph: 0.16 })
}

// ---- 24. PUMPKIN (vegpumpkin) — Cinder-ribbed glowing pumpkins, runners & umbrella leaves ----

/** Deeply ribbed glowing lantern-pumpkin (classic flattened-sphere OR turban squash) with smooth carved-lantern cleft & seeds. */
function pumpkinBody(ctx, m, f, R, { ribs = 11, squash = 0.72, turban = false, crack = false, seed = 0, tone = 0 } = {}) {
  const { pal, lit } = ctx, cu = (seed * 7.3) % TAU, cv = [0.26, 0.76]
  const crackAt = (a, b) => {
    if (!crack) return 0
    const v = b / Math.PI, da = Math.abs(((a - cu + Math.PI) % TAU + TAU) % TAU - Math.PI)
    // Broad smooth sculpted molten cleft bevel avoids jagged triangle stair-stepping at night.
    const w = 0.25 * Math.sin(Math.PI * clamp((v - cv[0]) / (cv[1] - cv[0]))) ** 0.85 * (1 + 0.1 * Math.sin(v * 9 + seed))
    return smooth(w * 1.18, w * 0.16, da)
  }
  const posOf = (a, b) => {
    const sb = Math.sin(b), cb = -Math.cos(b)
    const rib = Math.abs(Math.cos(a * ribs * 0.5)), groove = 1 - 0.15 * (1 - rib ** 0.55) * sb ** 0.65
    const dimple = 1 - 0.32 * Math.exp(-((Math.PI - b) ** 2) * 5) - 0.22 * Math.exp(-(b * b) * 5)
    let r = groove * dimple, y = cb * squash * dimple
    if (turban && b > Math.PI * 0.68) {
      const u = (b - Math.PI * 0.68) / (Math.PI * 0.32)
      r *= 0.62 + 0.25 * Math.sin(u * Math.PI)
      y = squash * (0.45 + 0.62 * Math.sin(u * Math.PI * 0.5))
    }
    const c = crackAt(a, b)
    return [Math.cos(a) * sb * r * (1 - c * 0.22), y * (1 - c * 0.1), Math.sin(a) * sb * r * (1 - c * 0.22)]
  }
  m.at(f, R)
  surface(m, ctx.k(54, 18), ctx.k(26, 10), (u, v) => posOf(u * TAU, v * Math.PI), {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, b = v * Math.PI, rib = Math.abs(Math.cos(a * ribs * 0.5))
      const flute = (1 - rib) ** 2.6 * Math.sin(b) ** 0.8
      const c = crackAt(a, b), isCrown = turban && b > Math.PI * 0.68
      const baseC = isCrown ? pal.discAt(clamp(0.45 + tone + v * 0.3)) : pal.backAt(clamp(0.32 + tone + rib * 0.42))
      const col = mixc(mixc(baseC, pal.rim, flute * 0.65), pal.tip, c * 0.85)
      m.root([0, p[1], 0], UP, false).skin(0.45 + flute * 0.35 + c * 0.4, 0.72 - c * 0.2, isCrown ? 0.28 : 0.08)
        .ink(ctx.mark(col, m.world(p), v), 0.55 + 0.45 * smooth(-0.9, 0.35, p[1]))
        .glow(c > 0.35 || isCrown ? pal.glow2 : pal.glow, clamp(c * 0.98 + flute * 0.78 + (isCrown ? 0.35 : 0)) * lit)
    },
  })
  if (crack) {
    for (let i = 0; i < 8; i++) {
      const v = mix(cv[0] + 0.1, cv[1] - 0.1, i / 7), b = v * Math.PI, a = cu + (i % 2 ? 0.06 : -0.06)
      const p = posOf(a, b), d = norm([Math.cos(a) * Math.sin(b), -Math.cos(b) * 0.3, Math.sin(a) * Math.sin(b)])
      turned(m, mad(p, d, -0.02), d, 0.055, ROOTED_DROP, { sides: 5, paint: q => m.skin(0.75, 0.9).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * q) * lit) })
    }
  }
  m.at()
}

/** Crinkled palmate umbrella pumpkin leaf on frame f (+y along blade, +z upper face). */
function pumpkinLeaf(ctx, m, f, size, seed = 0) {
  const { pal, lit } = ctx, Th = Math.PI * 0.88, k = 5
  const lobe = th => Math.abs(Math.cos(th / Th * Math.PI * k * 0.5))
  m.at(f, size)
  surface(m, ctx.k(24, 10), ctx.k(8, 4), (u, v) => {
    const th = (u - 0.5) * 2 * Th
    const R = (0.45 + 0.55 * Math.cos(th * 0.5)) * (0.68 + 0.32 * lobe(th) ** 0.5) * (1 + 0.04 * Math.sin(th * 28))
    const r = v * R * 0.62, x = Math.sin(th) * r, y = Math.cos(th) * r + 0.04 * smooth(0, 0.25, v)
    const z = 0.18 * r * r + 0.04 * Math.sin(th * k * 3 + seed) * Math.sin(v * 10) * v - 0.1 * y * y + 0.05 * Math.sin(v * Math.PI) * v
    return [x, y, z]
  }, {
    thin: true, paint: (u, v, p) => {
      const th = (u - 0.5) * 2 * Th, vn = lobe(th) ** 40
      const mott = smooth(0.25, 0.65, fbm(p[0] * 6 + seed, p[1] * 6, 0, 2) + vn * 0.5)
      const col = mixc(pal.leafAt(clamp(0.22 + v * 0.35)), pal.rim, clamp(vn * 0.65 + mott * 0.3))
      m.root(p, UP, false).skin(0.6, 0.38).ink(col, 0.58 + 0.42 * v).glow(pal.glow, vn * 0.45 * lit)
    },
  })
  m.at()
}

/** 5-lobed fluted glowing pumpkin trumpet blossom tightly fused to its pedicel (zero floating stamen!). */
function pumpkinTrumpet(ctx, m, base, dir, L, seed = 0) {
  const { pal, lit } = ctx, f = frame(base, dir)
  // Crisp green receptacle calyx cupping the trumpet throat cleanly onto the pedicel tip.
  calyxCup(ctx, m, frame(mad(base, dir, -L * 0.04), dir), L * 0.22, { sepals: 5, len: 1.0, width: 0.28, curl: 0.2, flare: 0.72, dark: 0.7, glow: 0.2, seed })
  m.at(f, L)
  surface(m, ctx.k(24, 10), ctx.k(9, 4), (u, v) => {
    const a = u * TAU, lob = Math.abs(Math.cos(a * 2.5)) ** 0.7
    // Start at r = 0.008 right inside the pedicel so the trumpet corolla never leaves a gap!
    const r = mix(0.008, 0.085, smooth(0, 0.22, v)) + 0.44 * v ** 2.1 * (1 + 0.32 * lob * v ** 3)
    return [Math.cos(a) * r, v * (1 - 0.24 * v ** 4 * lob) - 0.14 * v ** 5 * lob, Math.sin(a) * r]
  }, {
    thin: true, paint: (u, v, p) => {
      const vein = Math.abs(Math.cos(u * TAU * 5)) ** 18
      m.root(p, UP, false).skin(0.88, 0.55).ink(mixc(pal.discAt(clamp(0.2 + v * 0.75)), pal.rim, vein * 0.35), 0.52 + 0.48 * v)
        .glow(v < 0.45 ? pal.glow2 : pal.glow, clamp((1 - v) ** 1.6 * 0.9 + vein * 0.35) * lit)
    },
  })
  // Deeply embedded closed stamen club rooted straight into the pedicel end at y = -0.02.
  turned(m, [0, -0.02, 0], UP, 0.072, ROOTED_CLUB, { sides: 5, paint: v => m.skin(0.7, 0.85).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * lit) })
  m.at()
}

export function vegpumpkin(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ patch: 3, mound: 2.5, trail: 2.2, turban: 2.3 }))
  const a0 = rng.range(0, TAU), turban = plan === 'turban', rr = H * clamp(g.girth ?? 0.024, 0.016, 0.036)
  const reach = H * { patch: mix(1.0, 1.65, g.spread), trail: mix(1.3, 1.95, g.spread), mound: mix(0.65, 1.05, g.spread), turban: mix(0.9, 1.5, g.spread) }[plan]
  const nRun = Math.round(clamp(g.arms ?? 4, 3, 6)), runners = [], nodes = []

  for (let i = 0; i < nRun; i++) {
    let a = plan === 'trail' ? a0 + (i / Math.max(1, nRun - 1) - 0.5) * 1.15 : a0 + i / nRun * TAU + rng.range(-0.25, 0.25)
    const L = reach * rng.range(0.75, 1.08), N = ctx.k(14, 7), pts = []
    let p = [0, rr * 0.85, 0]
    for (let j = 0; j <= N; j++) {
      pts.push(p)
      a += noise(p[0] / H * 2.2 + a0, p[2] / H * 2.2, i * 2.3) * 0.5 + rng.range(-0.1, 0.1)
      p = [p[0] + Math.cos(a) * L / N, rr * 0.85 + Math.max(0, noise(p[0] / H * 4, a0, p[2] / H * 4)) * rr * 1.2, p[2] + Math.sin(a) * L / N]
    }
    const ph = 0.16
    stalk(ctx, m, pts, rr * 1.2, rr * 0.52, {
      f0: 0, f1: 0, ph0: ph, sides: 8, ribs: 5, flare: 0.2,
      glow: (t, ang) => [pal.glow, (1 - Math.abs(Math.cos(ang * 2.5))) ** 3 * 0.5],
    })
    runners.push({ pts, ph })
    for (let j = 2; j < N; j += 2) nodes.push({ p: pts[j], dir: norm(sub(pts[j], pts[j - 1])), ph, idx: j, N })
  }

  const placed = [], squash = turban ? 0.64 : rng.range(0.64, 0.8), ribs = rng.int(9, 14)
  const segD = (p, a, b) => { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1)); return dist(p, mad(a, ab, t)) }
  const clear = (c, R, skipP) =>
    placed.every(o => dist(c, o.c) > R + o.R + rr * 1.5) &&
    runners.every(rn => rn.pts.every((q, j) => j === 0 || dist(rn.pts[j - 1], skipP) < 1e-4 || dist(q, skipP) < 1e-4 || segD(c, rn.pts[j - 1], q) > R + rr * 1.8))

  const want = plan === 'mound' ? 4 : rng.int(3, 5), baseR = H * 0.28 * (g.tipSize ?? 1)
  const shuffled = nodes.map((nd, i) => ({ nd, k: hash2(i, Math.round(a0 * 99)) + (nd.idx > 2 ? 0 : 1.5) })).sort((a, b) => a.k - b.k)
  for (const { nd } of shuffled) {
    if (placed.length >= want) break
    const hero = placed.length === 0, R0 = baseR * (hero ? rng.range(1.38, 1.72) : rng.range(0.55, 0.98)), s0 = rng.sign()
    for (const [sg, R] of [[s0, R0], [-s0, R0], [s0, R0 * 0.72], [-s0, R0 * 0.72]]) {
      const side = norm(cross(nd.dir, [0, sg, 0]))
      const c = [nd.p[0] + side[0] * (R * 1.15 + rr * 1.5), R * squash * 0.78, nd.p[2] + side[2] * (R * 1.15 + rr * 1.5)]
      if (!clear(c, R * 1.04, nd.p)) continue
      const ax = norm([rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)]), f = frame(c, ax)
      // Embed peduncle deeply inside the pumpkin's top dimple so it ALWAYS joins solidly!
      const topH = turban ? squash * 0.94 : squash * 0.58
      const stalkTop = mad(c, ax, R * topH)
      const flank = add(lerp(nd.p, stalkTop, 0.55), add(mul(side, -R * 0.35), [0, R * squash * 0.78, 0]))
      const crown = add(stalkTop, [0, R * 0.28, 0])
      stalk(ctx, m, curve([nd.p, flank, crown, stalkTop], ctx.k(14, 7)), rr * 0.72, rr * 1.05, {
        f0: 0, f1: 0, ph0: nd.ph, sides: 7, ribs: 5, twist: 1.5, flare: 0, glow: t => [pal.glow, t * 0.25],
      })
      pumpkinBody(ctx, m, f, R, { ribs, squash, turban, crack: hero || rng.chance(0.32), seed: a0 + placed.length * 4.7, tone: rng.range(-0.08, 0.1) })
      placed.push({ c, R, nd })
      break
    }
  }
  if (!placed.length && nodes.length) {
    const nd = nodes[0], R = baseR * 1.15, side = norm(cross(nd.dir, UP)), c = [nd.p[0] + side[0] * (R * 1.15 + rr * 2), R * squash * 0.78, nd.p[2] + side[2] * (R * 1.15 + rr * 2)]
    const f = frame(c, UP), stalkTop = mad(c, UP, R * (turban ? squash * 0.94 : squash * 0.58))
    stalk(ctx, m, curve([nd.p, add(lerp(nd.p, stalkTop, 0.5), [0, R * squash * 0.78, 0]), add(stalkTop, [0, R * 0.26, 0]), stalkTop], ctx.k(12, 6)), rr * 0.72, rr * 1.05, { f0: 0, f1: 0, ph0: nd.ph, sides: 7, ribs: 5, flare: 0 })
    pumpkinBody(ctx, m, f, R, { ribs, squash, turban, crack: true, seed: a0 })
    placed.push({ c, R, nd })
  }

  const inFruit = p => Math.min(1e9, ...placed.map(o => dist(p, o.c) - o.R))
  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i]
    if (placed.some(o => o.nd === nd) || inFruit(nd.p) < rr * 2.8) continue
    if (rng.chance(0.28)) continue
    const sg = i % 2 ? 1 : -1, side = norm(cross(nd.dir, [0, sg, 0]))
    const Lp = H * rng.range(0.26, 0.62) * (plan === 'mound' ? 1.15 : 1)
    const leanOut = rng.range(0.45, 0.78)
    const top = add(nd.p, [side[0] * Lp * leanOut, Lp * rng.range(0.82, 1.0), side[2] * Lp * leanOut])
    const mid = add(nd.p, [side[0] * Lp * leanOut * 0.38, Lp * 0.66, side[2] * Lp * leanOut * 0.38])
    if (inFruit(top) < rr * 3 || inFruit(mid) < rr * 2) continue
    const leafSz = H * rng.range(0.36, 0.56)
    const lfDir = norm([side[0] + rng.range(-0.3, 0.3), rng.range(0.15, 0.45), side[2] + rng.range(-0.3, 0.3)])
    sealedTube(m, curve([nd.p, mid, top], ctx.k(9, 4)), {
      sides: 6, cap: 'round', radius: t => rr * mix(0.62, 0.32, t),
      paint: t => m.skin(0.45, 0.4).ink(pal.leafAt(clamp(0.18 + t * 0.35)), 0.6 + 0.4 * t).glow(),
    })
    pumpkinLeaf(ctx, m, leafFrame(top, lfDir), leafSz, a0 + i * 2.3)
    if (rng.chance(0.34)) {
      const fd = norm([-side[0] * 0.4, 1, -side[2] * 0.4]), fL = H * rng.range(0.14, 0.22), fTop = mad(nd.p, fd, fL * 0.75)
      if (inFruit(fTop) > rr * 2.5) {
        sealedTube(m, [nd.p, fTop], { sides: 4, radius: () => rr * 0.26, paint: () => m.skin(0.45, 0.45).ink(pal.stemAt(0.6)).glow() })
        pumpkinTrumpet(ctx, m, fTop, fd, fL, i * 3.1)
      }
    }
    if (i % 3 === 1) {
      const td = norm(add(mul(side, -0.85), [0, 0.55, 0])), tL = H * rng.range(0.16, 0.26)
      tendril(ctx, m, nd.p, td, tL, rr * 0.15, { turns: rng.range(3.5, 5.5), seed: i * 4.2 })
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.22, maxAmp: 0.055, ph: 0.16 })
}
