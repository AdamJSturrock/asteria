// Subterranean tuber, rhizome and storage-root vegetable families:
// potato, ginger, yam, cassava, turnip.
import { add, clamp, cross, curve, dirToWorld, dist, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, sub, table, TAU, toWorld } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, surface, turned } from '../core/shapes.js'
import { cleanPath, compoundLeaf, glowHole, leafFrame, mixc, pinStill, ROOTED_DROP, rootHairs, rootSolid, seal, sealedTube, seatOnGround, stalk, starFlower, tint, unifyMotion, UP, veinedLeaf } from './veg.js'

// ---- 1. POTATO (vegpotato) ----

/** Plump lumpy alien potato tuber with recessed glowing "eyes" cradling sprout-gems and lit skin veins. */
function potatoTuber(ctx, m, c, axis, rx, ry, rz, { seed = 0, ph = 0, tone = 0, clear = false, pulled = false } = {}) {
  const { rng, pal, lit } = ctx
  const f = frame(c, axis), eyes = []
  const nEyes = rng.int(6, 9)
  for (let i = 0; i < nEyes; i++) {
    const t = mix(0.2, 0.82, (i + 0.5) / nEyes), a = i * GOLDEN + seed * 3.1
    const b = t * Math.PI
    eyes.push({ a, b, dir: [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)] })
  }
  const posAt = (a, b) => {
    const sb = Math.sin(b), d = [Math.cos(a) * sb, -Math.cos(b), Math.sin(a) * sb]
    // Keep angular ripple & kidney bow scaled by sb so north/south poles collapse cleanly to single points.
    const lump = 1 + 0.16 * fbm(d[0] * 1.9 + seed, d[1] * 1.7 + seed * 0.7, d[2] * 1.9, 2) + 0.08 * Math.sin(a * 2 + b * 3 + seed) * sb
    let dimple = 0
    for (const e of eyes) {
      const k = d[0] * e.dir[0] + d[1] * e.dir[1] + d[2] * e.dir[2]
      dimple = Math.max(dimple, smooth(0.85, 0.992, k))
    }
    const sc = lump * (1 - dimple * 0.28)
    const bow = Math.sin(b) * Math.cos(b) * 0.14 * Math.sin(seed * 2.3)
    return { p: [(d[0] * sc + bow) * rx, d[1] * ry * sc, d[2] * rz * sc], dimple }
  }
  m.at(f, 1)
  if (clear) {
    // Glowing inner starch core wired directly to eye-dimples by sealed internal veins so nothing floats inside.
    surface(m, ctx.k(14, 7), ctx.k(10, 5), (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      return [Math.cos(a) * sb * rx * 0.45, -Math.cos(b) * ry * 0.55, Math.sin(a) * sb * rz * 0.45]
    }, {
      loop: true, paint: (u, v) => m.root([0, 0, 0], UP, false).bind(0, ph).flex(0, v, ph)
        .skin(0.85, 0.9, 0.2).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * Math.sin(v * Math.PI)) * lit),
    })
    for (let i = 0; i < Math.min(4, eyes.length); i++) {
      const ep = posAt(eyes[i].a, eyes[i].b).p
      m.root([0, 0, 0], UP, false); m.held = true
      sealedTube(m, [[0, 0, 0], mul(ep, 0.55), ep], {
        sides: 4, cap: 'round', radius: () => Math.min(rx, rz) * 0.09,
        paint: t => m.bind(0, ph).flex(0, t, ph).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, (0.6 + 0.4 * t) * lit),
      })
      m.held = false
    }
  }
  surface(m, ctx.k(24, 10), ctx.k(16, 8), (u, v) => posAt(u * TAU, v * Math.PI).p, {
    loop: true, glass: clear,
    paint: (u, v, p) => {
      const { dimple } = posAt(u * TAU, v * Math.PI)
      const wp = m.world(p), n = fbm(p[0] / rx * 3 + seed, p[1] / ry * 3, p[2] / rz * 3, 2)
      const vein = smooth(0.1, 0.015, Math.abs(noise(p[0] / rx * 3.8 + seed * 2, p[1] / ry * 3.8, p[2] / rz * 3.8)))
      const skinC = tint(pal.backAt(clamp(0.18 + tone + n * 0.22 + v * 0.16)), 0.72)
      const col = mixc(mixc(skinC, pal.rim, vein * 0.42), pal.tip, dimple * 0.82)
      m.root([0, 0, 0], UP, false).bind(0, ph).flex(0, v, ph)
        .skin(clear ? 0.68 - dimple * 0.22 : 0.42 + dimple * 0.42, clear ? 0.9 : 0.52, clear ? 0.22 : 0.05)
        .ink(ctx.mark(col, wp, v), 0.56 + 0.44 * smooth(-ry, ry * 0.4, p[1]) - dimple * 0.18)
        .glow(dimple > 0.25 ? pal.glow2 : pal.glow, clamp(dimple * 1.0 + vein * 0.44) * lit)
    },
  })
  // Glowing gem-sprouts nestled inside the eyes.
  const sprLen = Math.min(rx, rz) * (pulled ? 0.42 : 0.3)
  for (let i = 0; i < eyes.length; i++) {
    const e = eyes[i], { p } = posAt(e.a, e.b), d = norm(e.dir)
    m.root([0, 0, 0], UP, false); m.held = true
    turned(m, mad(p, d, -sprLen * 0.3), d, sprLen * 0.42, [[0, -0.3], [0.68, 0], [0.88, 0.85], [0.46, 2], [0, 2.8]], {
      sides: 5, paint: q => m.bind(0, ph).flex(0, 0.5, ph).skin(0.8, 0.95, 0.25).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * q) * lit),
    })
    m.held = false
  }
  m.at()
}

export function vegpotato(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ mound: 3, cluster: 2.5, tall: 2, harvested: 2.5 }))
  const clear = ctx.once('clear', r => r.chance(0.3)), a0 = rng.range(0, TAU)
  const depth = H * 0.46 * Math.max(0.45, g.deep ?? 0.85)
  const nStems = plan === 'cluster' ? rng.int(4, 6) : plan === 'tall' ? rng.int(3, 4) : rng.int(3, 5)
  const r0 = H * clamp(g.girth ?? 0.022, 0.014, 0.032)

  // Underground tap & stolon web radiating to glowing potatoes below y = 0.
  const nTubers = Math.round(clamp(g.arms ?? 6, 4, 10))
  for (let i = 0; i < nTubers; i++) {
    const a = a0 + i * GOLDEN + rng.range(-0.22, 0.22), q = (i + 0.5) / nTubers
    const reach = H * mix(0.16, 0.44, q) * mix(0.75, 1.25, g.spread)
    const ty = -mix(depth * 0.28, depth * 0.96, q ** 0.85)
    const tc = [Math.cos(a) * reach, ty, Math.sin(a) * reach]
    const mid = [Math.cos(a + 0.25) * reach * 0.55, ty * 0.48, Math.sin(a + 0.25) * reach * 0.55]
    stalk(ctx, m, curve([[0, 0.01 * H, 0], [Math.cos(a) * reach * 0.15, -depth * 0.12, Math.sin(a) * reach * 0.15], mid, tc], ctx.k(14, 6)),
      r0 * 0.36, r0 * 0.2, { f0: 0, f1: 0, ph0: i / nTubers, sides: 6, flare: 0, glow: t => [pal.glow, 0.38 * t] })
    const sz = H * mix(0.115, 0.072, q) * rng.range(0.82, 1.2) * (g.tipSize ?? 1)
    const ax = norm([Math.cos(a + 0.6), rng.range(-0.35, 0.35), Math.sin(a + 0.6)])
    potatoTuber(ctx, m, tc, ax, sz * rng.range(0.72, 0.92), sz * rng.range(1.05, 1.38), sz * rng.range(0.68, 0.88), {
      seed: i * 1.7 + a0, ph: i / nTubers, tone: rng.range(-0.08, 0.12), clear,
    })
  }
  // Fine feeder roots descending beneath the crown.
  for (let i = 0, nr = ctx.count(7) + 3; i < nr; i++) {
    const a = a0 + i * GOLDEN + 0.5, L = depth * rng.range(0.55, 1.05)
    const pts = [[0, 0, 0], [Math.cos(a) * L * 0.28, -L * 0.45, Math.sin(a) * L * 0.28], [Math.cos(a + 0.4) * L * 0.45, -L, Math.sin(a + 0.4) * L * 0.45]]
    stalk(ctx, m, curve(pts, ctx.k(10, 5)), r0 * 0.22, r0 * 0.04, { f0: 0, f1: 0, ph0: 0, sides: 4, cap: 'point', flare: 0, glow: t => [pal.glow, t * 0.45] })
  }

  // Lush branching leafy potato haulm + star nightshade flowers.
  const haulmH = H * (plan === 'tall' ? 0.96 : 0.82)
  for (let i = 0; i < nStems; i++) {
    const a = a0 + i / nStems * TAU + rng.range(-0.25, 0.25), out = [Math.cos(a), 0, Math.sin(a)]
    const sh = haulmH * rng.range(0.72, 1.04), sp = H * mix(0.18, 0.38, g.spread) * (plan === 'tall' ? 0.72 : 1)
    const ph = 0.15
    const pts = curve([
      [out[0] * r0 * 0.65, -0.01 * H, out[2] * r0 * 0.65],
      [out[0] * sp * 0.48, sh * 0.4, out[2] * sp * 0.48],
      [out[0] * sp * 0.95, sh * 0.76, out[2] * sp * 0.95],
      [out[0] * sp * 0.82, sh, out[2] * sp * 0.82],
    ], ctx.k(16, 7))
    const st = stalk(ctx, m, pts, r0, r0 * 0.36, { f0: 0, f1: 0.4, ph0: ph, sides: 7, ribs: 4, flare: 0.3 })
    const nLeaves = rng.int(4, 6)
    for (let j = 0; j < nLeaves; j++) {
      const t = mix(0.22, 0.92, j / Math.max(1, nLeaves - 1)), nd = st.at(t)
      const la = a + (j % 2 ? 1 : -1) * 1.05 + rng.range(-0.3, 0.3)
      const ld = norm([Math.cos(la) * 0.9, 0.36, Math.sin(la) * 0.9])
      const Ll = H * rng.range(0.26, 0.38) * (1.1 - t * 0.25)
      compoundLeaf(ctx, m, nd.p, ld, Ll, {
        pairs: rng.int(2, 3), leafW: 0.3, shape: 'ovate', serr: 0.05, droop: 0.48, tiltDown: 0.55,
        tone: rng.range(-0.08, 0.1), glowVein: 0.3, seed: i * 9 + j,
      })
    }
    // Star nightshade blossoms at stem apex.
    const nFl = plan === 'tall' ? rng.int(2, 4) : rng.int(2, 3)
    for (let k = 0; k < nFl; k++) {
      const fa = a + k * GOLDEN, fd = norm([Math.cos(fa) * 0.52, 0.82, Math.sin(fa) * 0.52])
      const pedL = H * rng.range(0.08, 0.13), fTop = mad(st.tip, fd, pedL), flR = H * rng.range(0.068, 0.095)
      sealedTube(m, [st.tip, lerp(st.tip, fTop, 0.5), fTop], { sides: 4, radius: () => r0 * 0.26, paint: () => m.skin(0.45, 0.5).ink(pal.stemAt(0.75)).glow() })
      starFlower(ctx, m, frame(fTop, norm(add(fd, [0, 0.32, 0]))), flR, { petals: 5, cup: 0.12, reflex: 0.26, glow: 0.85, cone: true, seed: i * 5 + k })
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.36, maxAmp: 0.065, ph: 0.18 })

  // Pulled-up glowing potatoes resting cleanly on the soil on ~60% of seeds (always on 'harvested').
  const nPull = plan === 'harvested' ? 2 : rng.chance(0.52) ? rng.int(1, 2) : 0
  for (let i = 0; i < nPull; i++) {
    const a = a0 + 0.85 + i * 1.15, distP = H * rng.range(0.44, 0.6)
    const holeP = [Math.cos(a) * distP * 0.72, 0, Math.sin(a) * distP * 0.72]
    glowHole(ctx, m, holeP, H * 0.075, i * 3.1)
    const c = [Math.cos(a) * distP, H * 0.12, Math.sin(a) * distP]
    const sz = H * rng.range(0.088, 0.118) * (g.tipSize ?? 1)
    const from = m.n
    potatoTuber(ctx, m, c, norm([Math.cos(a + 1.55), 0.1, Math.sin(a + 1.55)]), sz * 0.84, sz * 1.32, sz * 0.74, {
      seed: 40 + i * 4.3, ph: 0.4 + i * 0.2, tone: 0.08, clear, pulled: true,
    })
    pinStill(m, from, 0.4 + i * 0.2)
    seatOnGround(m, from, -0.002 * H)
  }
}

// ---- 2. GINGER (vegginger) ----

/** Knobby ringed horizontal ginger rhizome "hand" branching into fat glowing fingers. */
function gingerHand(ctx, m, origin, heading, L, r0, { ph = 0, seed = 0, pulled = false } = {}) {
  const { rng, pal, lit } = ctx, buds = []
  const branch = (p, dir, lenB, rad, level) => {
    const N = ctx.k(level ? 10 : 16, 6), pts = []
    let q = p, d = norm(dir)
    for (let i = 0; i <= N; i++) {
      pts.push(q)
      q = mad(q, d, lenB / N)
      d = norm(add(d, [Math.sin(i * 1.4 + seed + level) * 0.09, pulled ? 0 : -0.02, Math.cos(i * 1.2 + seed) * 0.09]))
    }
    const rings = Math.max(4, Math.round(lenB / (rad * 0.9)))
    const fs = frames(cleanPath(pts))
    m.at()
    sealedTube(m, fs, {
      sides: ctx.sides(level ? 10 : 12), cap: 'round',
      radius: t => rad * (0.82 + 0.26 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.85)) ** 0.6) * (1 - 0.1 * Math.abs(Math.sin(t * rings * Math.PI)) ** 8) * (t < 0.08 && level > 0 ? smooth(0, 0.08, t) * 0.4 + 0.6 : 1),
      paint: (t, a, wp) => {
        const ring = Math.abs(Math.sin(t * rings * Math.PI)) ** 10
        const tipG = smooth(0.78, 1, t)
        const idx = Math.min(N, Math.round(t * N))
        const c = mixc(pal.backAt(clamp(0.3 + t * 0.35 + 0.12 * Math.sin(a * 2 + seed))), pal.rim, ring * 0.55)
        m.root(pts[idx], UP, false).bind(0, ph).flex(0, t, ph)
          .skin(0.45 + tipG * 0.3, 0.65, 0.08)
          .ink(ctx.mark(c, wp, t), 0.65 + 0.35 * (1 - ring * 0.4))
          .glow(tipG > 0.3 ? pal.glow2 : pal.glow, clamp(ring * 0.72 + tipG * 0.85) * lit)
      },
    })
    const tipP = pts[N], tipD = fs[N].y
    buds.push({ p: tipP, d: tipD, r: rad * 0.65 })
    if (level < 2) {
      const nForks = level === 0 ? rng.int(3, 5) : rng.int(1, 2)
      for (let i = 0; i < nForks; i++) {
        const t = mix(0.22, 0.84, (i + 0.5) / nForks), idx = Math.round(t * N)
        const sgn = i % 2 ? 1 : -1, turn = sgn * rng.range(0.65, 1.25)
        const cr = cross(fs[idx].y, UP), side = len(cr) > 1e-4 ? norm(cr) : fs[idx].x
        const nd = norm(add(mul(fs[idx].y, Math.cos(turn)), add(mul(side, Math.sin(turn)), [0, pulled ? 0.06 : rng.range(-0.1, 0.12), 0])))
        branch(pts[idx], nd, lenB * rng.range(0.42, 0.68), rad * rng.range(0.7, 0.88), level + 1)
      }
    }
  }
  branch(origin, [Math.cos(heading), pulled ? 0 : -0.05, Math.sin(heading)], L, r0, 0)
  for (let i = 0; i < buds.length; i++) {
    const b = buds[i], bd = norm(add(b.d, [0, 0.45, 0]))
    m.at().root(b.p, UP, false); m.held = true
    turned(m, mad(b.p, bd, -b.r * 0.25), bd, b.r * 0.55, [[0, -0.25], [0.7, 0], [0.8, 0.7], [0.35, 1.8], [0, 2.5]], {
      sides: 6, paint: v => m.bind(0, ph).flex(0, 0.9, ph).skin(0.75, 0.85, 0.2).ink(pal.tip).glow(pal.glow2, (0.4 + 0.6 * v) * lit),
    })
    m.held = false
  }
  return buds
}

/** Sculptural pinecone-bract ginger torch inflorescence with glowing crevices and unfurling alien tongues. */
function gingerTorch(ctx, m, base, dir, L, R, seed = 0) {
  const { pal, lit } = ctx, f = frame(base, dir)
  m.at(f, 1)
  surface(m, ctx.k(14, 7), ctx.k(10, 5), (u, v) => {
    const a = u * TAU, r = R * 0.58 * Math.sin(Math.PI * clamp(v)) ** 0.55
    return [Math.cos(a) * r, v * L * 0.94, Math.sin(a) * r]
  }, {
    loop: true, paint: (u, v) => m.skin(0.85, 0.9).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
  })
  const nB = Math.max(16, ctx.count(34))
  for (let i = 0; i < nB; i++) {
    const t = i / (nB - 1), a = i * GOLDEN + seed, y0 = t * L * 0.88
    const rad = R * Math.sin(Math.PI * (0.14 + t * 0.82)) ** 0.65 * (1.06 - t * 0.24)
    const ca = Math.cos(a), sa = Math.sin(a), bh = L * mix(0.24, 0.14, t), bw = rad * 0.92
    surface(m, 5, 5, (u, v) => {
      const s = (u - 0.5) * 2, w = bw * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.85)) ** 0.65
      const r = rad * (0.4 + 0.66 * Math.sin(v * Math.PI * 0.65)) + (1 - s * s) * R * 0.18 * v
      const y = y0 + v * bh
      return [ca * r - sa * s * w, y, sa * r + ca * s * w]
    }, {
      thin: true, paint: (u, v, p) => {
        const edge = Math.max(smooth(0.72, 1, Math.abs(u - 0.5) * 2), smooth(0.7, 1, v))
        const inner = (1 - v) * 0.85
        const baseC = mixc(tint(pal.backAt(clamp(0.14 + t * 0.4)), 0.85), pal.discAt(clamp(0.32 + t * 0.5 + v * 0.25)), 0.55 + v * 0.35)
        const c = mixc(baseC, pal.rim, edge * 0.6)
        m.root(p, UP, false).skin(0.62, 0.88, 0.18).ink(c, 0.48 + 0.52 * v).glow(inner > 0.3 ? pal.glow2 : pal.glow, clamp(edge * 0.62 + inner * 0.65) * lit)
      },
    })
    if (i > 4 && i < nB - 4 && i % 5 === 0) {
      const p0 = [ca * rad * 0.48, y0 + bh * 0.5, sa * rad * 0.48]
      const td = norm([ca * 0.9, 0.45, sa * 0.9])
      turned(m, p0, td, R * 0.16, [[0, -0.25], [0.3, 0], [0.55, 1.4], [0.9, 2.3], [0.4, 3.1], [0, 3.5]], {
        sides: 5, paint: v => m.skin(0.85, 0.95, 0.25).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * lit),
      })
    }
  }
  m.at()
}

export function vegginger(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ hand: 3, grove: 2.5, torch: 2.5, sprawl: 2 }))
  const a0 = rng.range(0, TAU), depth = H * 0.18 * Math.max(0.45, g.deep ?? 0.75)
  const rhizR = H * clamp(g.girth ?? 0.042, 0.028, 0.06), rhizL = H * mix(0.32, 0.55, g.spread)

  const startP = [-Math.cos(a0) * rhizL * 0.45, -depth * 0.65, -Math.sin(a0) * rhizL * 0.45]
  const buds = gingerHand(ctx, m, startP, a0, rhizL, rhizR, { ph: 0.1, seed: a0 })
  for (let i = 0, nr = Math.min(10, buds.length + 4); i < nr; i++) {
    const b = buds[i % buds.length], Lr = H * rng.range(0.14, 0.28), a = a0 + i * GOLDEN
    stalk(ctx, m, curve([b.p, add(b.p, [Math.cos(a) * Lr * 0.22, -Lr * 0.5, Math.sin(a) * Lr * 0.22]), add(b.p, [Math.cos(a) * Lr * 0.35, -Lr, Math.sin(a) * Lr * 0.35])], ctx.k(8, 4)),
      rhizR * 0.16, rhizR * 0.03, { f0: 0, f1: 0, ph0: 0, sides: 4, cap: 'point', flare: 0, glow: t => [pal.glow, 0.4 * t] })
  }

  // Gracefully arching tropical reed-like ginger canes with lush two-ranked drooping lance leaves & terminal leaf caps.
  const nCanes = plan === 'grove' ? rng.int(5, 7) : plan === 'torch' ? rng.int(3, 4) : rng.int(3, 5)
  for (let i = 0; i < nCanes; i++) {
    const src = buds[i % buds.length], base = [src.p[0], src.p[1], src.p[2]]
    const ca = a0 + i * GOLDEN + rng.range(-0.2, 0.2), lean = mix(0.26, 0.52, g.spread)
    const ch = H * rng.range(0.74, 1.02), cw = H * 0.015
    const pts = curve([
      base, [base[0] + Math.cos(ca) * ch * 0.03, 0.04 * H, base[2] + Math.sin(ca) * ch * 0.03],
      [base[0] + Math.cos(ca) * ch * lean * 0.38, ch * 0.56, base[2] + Math.sin(ca) * ch * lean * 0.38],
      [base[0] + Math.cos(ca) * ch * lean * 0.84, ch * 0.88, base[2] + Math.sin(ca) * ch * lean * 0.84],
      [base[0] + Math.cos(ca) * ch * lean * 1.18, ch * 0.98, base[2] + Math.sin(ca) * ch * lean * 1.18],
    ], ctx.k(16, 7))
    const st = stalk(ctx, m, pts, cw * 1.25, cw * 0.34, { f0: 0, f1: 0.45, ph0: 0.15, sides: 7, flare: 0.25 })
    const rankA = ca + Math.PI * 0.5, nL = rng.int(6, 9)
    for (let j = 0; j < nL; j++) {
      const t = mix(0.24, 0.94, j / (nL - 1)), nd = st.at(t), s = j % 2 ? 1 : -1
      const la = rankA + (s > 0 ? 0 : Math.PI) + rng.range(-0.18, 0.18)
      const ld = norm([Math.cos(la) * 0.9, 0.18 - t * 0.16, Math.sin(la) * 0.9])
      const Ll = H * mix(0.32, 0.22, Math.abs(t - 0.52)) * rng.range(0.88, 1.15)
      veinedLeaf(ctx, m, leafFrame(nd.p, ld), Ll, Ll * 0.38, {
        shape: 'lance', serr: 0, cup: 0.22, droop: 0.54, veins: 9, glowVein: 0.36, glowEdge: 0.18, gloss: 0.72, tone: t * 0.15, seed: i * 11 + j,
      })
    }
    // Cap every arching cane apex with an emerging terminal lance blade so no blunt bare stick pokes out!
    const tipD = norm(add(st.dir, [Math.cos(ca) * 0.65, -0.1, Math.sin(ca) * 0.65]))
    veinedLeaf(ctx, m, leafFrame(st.tip, tipD), H * 0.22, H * 0.075, {
      shape: 'lance', serr: 0, cup: 0.24, droop: 0.48, veins: 8, glowVein: 0.42, glowEdge: 0.24, gloss: 0.76, tone: 0.18, seed: i * 23,
    })
  }

  // Separate short leafless flower scapes bearing glowing pinecone ginger torches.
  const nTorch = plan === 'torch' ? rng.int(3, 4) : rng.int(1, 3)
  for (let i = 0; i < nTorch; i++) {
    const src = buds[(i + nCanes) % buds.length], ta = a0 + i * 2.1 + 0.6
    const th = H * (plan === 'torch' ? rng.range(0.38, 0.56) : rng.range(0.26, 0.42))
    const top = [src.p[0] + Math.cos(ta) * H * 0.1, th, src.p[2] + Math.sin(ta) * H * 0.1]
    const st = stalk(ctx, m, curve([src.p, [src.p[0], 0.02 * H, src.p[2]], lerp(src.p, top, 0.55), top], ctx.k(12, 6)),
      H * 0.015, H * 0.011, { f0: 0, f1: 0.22, ph0: 0.15, sides: 6, flare: 0.15, glow: t => [pal.glow, 0.35 * t] })
    const headL = H * rng.range(0.17, 0.24) * (g.tipSize ?? 1), headR = headL * 0.42
    gingerTorch(ctx, m, mad(st.tip, st.dir, -headL * 0.06), st.dir, headL, headR, i * 3.7 + a0)
  }
  unifyMotion(m, 0, H, { maxFlex: 0.4, maxAmp: 0.07, ph: 0.18 })

  // Optional snapped glowing ginger knuckle resting cleanly broadside on top of the soil.
  if (plan === 'sprawl' || rng.chance(0.5)) {
    const pa = a0 + 1.9, dp = H * rng.range(0.34, 0.45)
    glowHole(ctx, m, [Math.cos(pa) * dp * 0.72, 0, Math.sin(pa) * dp * 0.72], rhizR * 1.8, 17)
    const from = m.n
    gingerHand(ctx, m, [Math.cos(pa) * dp, rhizR * 1.2, Math.sin(pa) * dp], pa + 1.5, rhizL * 0.56, rhizR * 0.9, { ph: 0.5, seed: 33, pulled: true })
    pinStill(m, from, 0.5)
    seatOnGround(m, from, -0.002 * H)
  }
}

// ---- 3. YAM (vegyam) ----

/** Heavy, curved, longitudinally fissured yam tuber with glowing starch veins in its cracks. */
function yamBody(ctx, m, F, L, R, { ph = 0, seed = 0, tone = 0, pulled = false } = {}) {
  const { pal, lit } = ctx
  const bend = v => [Math.sin(v * 2.7 + seed) * 0.14 * (1 - v), Math.cos(v * 2.1 + seed * 1.3) * 0.11 * (1 - v)]
  const prof = v => {
    const r = R / L * table([[0, 0], [0.06, 0.65], [0.22, 1.0], [0.46, 0.92], [0.72, 0.68], [0.92, 0.34], [1, 0]], v)
    return [r, (v - 0.96) * 1.0]
  }
  const hairs = []
  rootSolid(ctx, m, F, L, {
    nu: 24, nv: 26, prof, bend,
    mod: (a, v, r) => {
      const fiss = Math.abs(Math.sin(a * 4.5 + Math.sin(v * 5 + seed) * 0.7)) ** 10
      const lump = 1 + 0.11 * fbm(Math.cos(a) * 2.2 + seed, v * 5, Math.sin(a) * 2.2, 2)
      return r * lump * (1 - 0.18 * fiss * Math.sin(Math.PI * v))
    },
    paint: (u, v, p, sp) => {
      const a = u * TAU, fiss = Math.abs(Math.sin(a * 4.5 + Math.sin(v * 5 + seed) * 0.7)) ** 10 * Math.sin(Math.PI * v)
      const bark = pal.stemAt(clamp(0.08 + tone + v * 0.25))
      const col = mixc(bark, pal.discAt(0.72), fiss * 0.85)
      m.root(sp, UP, false).bind(0, ph).flex(0, 1 - v, ph)
        .skin(0.28 + fiss * 0.55, 0.32 + fiss * 0.55, fiss * 0.15)
        .ink(ctx.mark(col, m.world(p), v), 0.55 + 0.45 * v)
        .glow(fiss > 0.45 ? pal.glow2 : pal.glow, clamp(fiss * 0.95) * lit)
    },
  })
  for (let i = 0; i < 18; i++) {
    const v = mix(0.12, 0.85, (i + 0.5) / 18), a = i * GOLDEN + seed, [r, y] = prof(v), [bx, bz] = bend(v)
    hairs.push({ p: [Math.cos(a) * r * 0.88 + bx, y, Math.sin(a) * r * 0.88 + bz], c: [bx, y, bz], d: norm([Math.cos(a), -0.35, Math.sin(a)]), v })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, lenScale: 0.13 })
}

export function vegyam(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ braid: 3, arch: 2.5, giant: 2.5, twin: 2 }))
  const a0 = rng.range(0, TAU), depth = H * 0.42 * Math.max(0.45, g.deep ?? 0.9)

  const nYams = plan === 'giant' ? 2 : rng.int(2, 3)
  for (let i = 0; i < nYams; i++) {
    const a = a0 + i * 2.1, off = i ? H * 0.1 : 0, Ly = depth * (i === 0 ? 1.05 : rng.range(0.65, 0.85))
    const Ry = Ly * (plan === 'giant' && i === 0 ? 0.34 : rng.range(0.22, 0.29)) * (g.tipSize ?? 1)
    const yp = [Math.cos(a) * off, 0.02 * H, Math.sin(a) * off]
    if (i > 0) stalk(ctx, m, [[0, 0, 0], lerp([0, 0, 0], yp, 0.5), yp], H * 0.016, H * 0.014, { f0: 0, f1: 0, ph0: 0, sides: 6, flare: 0 })
    const F = frame(yp, norm([Math.cos(a) * (i ? 0.32 : 0.1), 1, Math.sin(a) * (i ? 0.32 : 0.1)]))
    yamBody(ctx, m, F, Ly, Ry, { ph: i * 0.2, seed: a0 + i * 3.1, tone: rng.range(-0.06, 0.08) })
  }

  // Self-supporting twining / smoothly arching heart-leaf vines with plump glowing aerial bulbils.
  const nVines = plan === 'twin' ? 4 : rng.int(2, 4), vr = H * clamp(g.girth ?? 0.011, 0.007, 0.018)
  for (let i = 0; i < nVines; i++) {
    const a = a0 + i / nVines * TAU, vh = H * rng.range(0.78, 1.04), N = ctx.k(26, 11)
    let pts
    if (plan === 'arch') {
      const span = H * mix(0.28, 0.48, g.spread), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]]
      pts = curve([
        [0, 0, 0],
        add(mul(out, span * 0.3), add(mul(side, vr * 2), [0, vh * 0.55, 0])),
        add(mul(out, span * 0.72), add(mul(side, -vr * 2), [0, vh * 0.98, 0])),
        add(mul(out, span * 1.05), [0, vh * 0.78, 0]),
        add(mul(out, span * 1.18), [0, vh * 0.42, 0]),
      ], N)
    } else {
      pts = []
      const cx = plan === 'twin' ? Math.cos(a0 + (i < 2 ? 0 : Math.PI)) * H * 0.13 : 0
      const cz = plan === 'twin' ? Math.sin(a0 + (i < 2 ? 0 : Math.PI)) * H * 0.13 : 0
      const turns = rng.range(2.2, 3.6)
      for (let j = 0; j <= N; j++) {
        const t = j / N, ang = a + t * turns * TAU, rad = H * mix(0.055, 0.014, t) * (plan === 'giant' ? 1.5 : 1) * smooth(0, 0.12, t)
        pts.push([cx * smooth(0, 0.25, t) + Math.cos(ang) * rad, t * vh, cz * smooth(0, 0.25, t) + Math.sin(ang) * rad])
      }
    }
    const st = stalk(ctx, m, pts, vr * 1.15, vr * 0.45, { f0: 0, f1: 0.46, ph0: 0.15, sides: 6, flare: 0.2, glow: t => [pal.glow, 0.22 * t] })
    const nL = rng.int(6, 10)
    for (let j = 0; j < nL; j++) {
      const t = mix(0.16, 0.96, j / (nL - 1)), nd = st.at(t)
      const la = a + j * GOLDEN, ld = norm([Math.cos(la) * 0.9, 0.15, Math.sin(la) * 0.9])
      const Ll = H * rng.range(0.13, 0.2) * (1.15 - t * 0.32), pet = Ll * 0.34
      const bladeP = mad(nd.p, ld, pet)
      sealedTube(m, [nd.p, bladeP], { sides: 4, radius: () => vr * 0.32, paint: () => m.skin(0.45, 0.5).ink(pal.stemAt(0.65)).glow() })
      // True cordate heart leaf hanging gracefully down from its petiole.
      veinedLeaf(ctx, m, leafFrame(bladeP, norm(add(ld, [0, -0.58, 0]))), Ll, Ll * 0.95, {
        shape: 'heart', serr: 0, cup: 0.2, droop: 0.35, veins: 7, glowVein: 0.46, glowEdge: 0.22, gloss: 0.8, tone: rng.range(-0.08, 0.1), nu: 10, nv: 12, seed: i * 13 + j,
      })
      // Plump dangling glowing aerial yam bulbils at select nodes.
      if (j % 3 === 1 && nd.p[1] > H * 0.24) {
        const dropL = Math.min(nd.p[1] * 0.45, H * rng.range(0.08, 0.14)), bR = H * rng.range(0.025, 0.038)
        const bEnd = [nd.p[0] + Math.cos(la + 1.2) * bR * 0.8, nd.p[1] - dropL, nd.p[2] + Math.sin(la + 1.2) * bR * 0.8]
        sealedTube(m, [nd.p, lerp(nd.p, bEnd, 0.5), bEnd], { sides: 4, radius: () => vr * 0.24, paint: s => m.skin(0.6, 0.6).ink(pal.threadAt(s)).glow(pal.glow, 0.4 * s * lit) })
        turned(m, mad(bEnd, [0, -1, 0], -bR * 0.2), [0, -1, 0], bR, ROOTED_DROP, {
          sides: ctx.sides(10), paint: v => m.skin(0.75, 0.92, 0.28).ink(pal.nubAt(0.3 + v * 0.65)).glow(pal.glow2, (0.45 + 0.55 * v) * lit),
        })
      }
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.42, maxAmp: 0.075, ph: 0.16 })

  // Optional pulled yam resting cleanly broadside on the soil so its fissured club-tuber silhouette always reads clearly.
  if (rng.chance(0.55)) {
    const pa = a0 + 1.4, dp = H * rng.range(0.34, 0.48), Ly = depth * 0.76, Ry = Ly * 0.27
    glowHole(ctx, m, [Math.cos(pa) * dp * 0.7, 0, Math.sin(pa) * dp * 0.7], Ry * 1.05, 21)
    const from = m.n, F = frame([Math.cos(pa) * dp, Ry * 1.1, Math.sin(pa) * dp], norm([Math.cos(pa + 1.55), 0.08, Math.sin(pa + 1.55)]), UP)
    yamBody(ctx, m, F, Ly, Ry, { ph: 0.4, seed: 51, pulled: true })
    pinStill(m, from, 0.4)
    seatOnGround(m, from, -0.002 * H)
  }
}

// ---- 4. CASSAVA (vegcassava) ----

/** Fat spindle-shaped cassava storage root radiating outward like a wheel spoke below ground. */
function cassavaSpoke(ctx, m, origin, dir, L, R, { ph = 0, seed = 0, pulled = false } = {}) {
  const { pal, lit } = ctx
  const F = frame(origin, dir, UP)
  const bend = v => [Math.sin(v * 3.1 + seed) * 0.05 * v, Math.cos(v * 2.4 + seed) * 0.04 * v]
  const prof = v => {
    const r = R / L * table([[0, 0.16], [0.08, 0.45], [0.24, 0.92], [0.5, 1.0], [0.76, 0.8], [0.92, 0.36], [1, 0]], v)
    return [r, v]
  }
  const tri = m.solid.length
  rootSolid(ctx, m, F, L, {
    nu: 20, nv: 22, prof, bend,
    mod: (a, v, r) => r * (1 - 0.12 * Math.abs(Math.cos(a * 3 + seed)) ** 8 * Math.sin(Math.PI * v)) * (1 + 0.06 * noise(Math.cos(a) * 3 + seed, v * 8, Math.sin(a) * 3)),
    paint: (u, v, p, sp) => {
      const a = u * TAU, seam = Math.abs(Math.cos(a * 3 + seed)) ** 10 * Math.sin(Math.PI * v)
      const barkNoise = 0.08 * fbm(Math.cos(a) * 4 + seed, v * 9, Math.sin(a) * 4, 2)
      const c = mixc(tint(pal.stemAt(clamp(0.14 + v * 0.28 + barkNoise)), 0.85), pal.rim, clamp(seam * 0.82))
      m.root(sp, UP, false).bind(0, ph).flex(0, v, ph)
        .skin(0.3 + seam * 0.55, 0.45 + seam * 0.45, seam * 0.22)
        .ink(ctx.mark(c, m.world(p), v), 0.55 + 0.45 * (1 - v * 0.3))
        .glow(seam > 0.35 ? pal.glow2 : pal.glow, clamp(seam * 0.94 + smooth(0.84, 1, v) * 0.68) * lit)
    },
  })
  seal(m, tri)
  const hairs = []
  for (let i = 0; i < 12; i++) {
    const v = mix(0.25, 0.94, (i + 0.5) / 12), a = i * GOLDEN + seed, [r, y] = prof(v), [bx, bz] = bend(v)
    hairs.push({ p: [Math.cos(a) * r * 0.9 + bx, y, Math.sin(a) * r * 0.9 + bz], c: [bx, y, bz], d: norm([Math.cos(a), 0.35, Math.sin(a)]), v })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, lenScale: 0.11 })
}

/** Deeply cut 7-fingered palmate cassava star-leaf tilted so the star reads richly from side angles. */
function palmateLeaf(ctx, m, base, dir, petL, bladeR, { fingers = 7, tone = 0, seed = 0 } = {}) {
  const { pal, lit } = ctx, end = mad(base, dir, petL), mid = add(lerp(base, end, 0.5), [0, petL * 0.1, 0])
  sealedTube(m, [base, mid, end], {
    sides: 5, cap: 'round',
    radius: t => petL * 0.032 * (1.15 - t * 0.35),
    paint: t => m.skin(0.5, 0.65).ink(pal.discAt(clamp(0.25 + t * 0.5))).glow(pal.glow, (0.25 + 0.35 * t) * lit),
  })
  const face = norm(add(dir, [0, -0.82, 0])), f = leafFrame(end, face)
  for (let i = 0; i < fingers; i++) {
    const s = (i / (fingers - 1) - 0.5) * 2, ang = s * 2.15
    const fLen = bladeR * (1 - 0.34 * s * s), fW = fLen * 0.25
    const fd = norm(add(mul(f.y, Math.cos(ang)), add(mul(f.x, Math.sin(ang)), mul(f.z, -0.22 * Math.abs(s)))))
    veinedLeaf(ctx, m, leafFrame(end, fd, f.x), fLen, fW, {
      shape: 'lance', serr: 0, cup: 0.18, droop: 0.4, veins: 6, glowVein: 0.54, glowEdge: 0.2, gloss: 0.68, tone: tone + Math.abs(s) * 0.08, nu: 6, nv: 8, seed: seed + i,
    })
  }
}

export function vegcassava(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ fork: 3, clump: 2.5, tree: 2.2, harvest: 2.3 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.024, 0.016, 0.036)
  const depth = H * 0.26 * Math.max(0.45, g.deep ?? 0.8)

  const nRoots = Math.round(clamp(g.arms ?? 7, 5, 10))
  for (let i = 0; i < nRoots; i++) {
    const a = a0 + i / nRoots * TAU + rng.range(-0.18, 0.18)
    const dip = rng.range(0.32, 0.62), Lr = H * mix(0.24, 0.38, g.spread) * rng.range(0.78, 1.15)
    const Rr = Lr * rng.range(0.16, 0.22) * (g.tipSize ?? 1)
    const dir = norm([Math.cos(a) * Math.cos(dip), -Math.sin(dip), Math.sin(a) * Math.cos(dip)])
    cassavaSpoke(ctx, m, [0, -depth * 0.1, 0], dir, Lr, Rr, { ph: i / nRoots, seed: a0 + i * 2.3 })
  }

  const growCane = (p, dir, L, rad, f0, ph, level) => {
    const N = ctx.k(14, 6), pts = []; let q = p, d = norm(dir)
    for (let i = 0; i <= N; i++) {
      pts.push(q); q = mad(q, d, L / N)
      d = norm(add(d, [Math.sin(i * 1.3 + ph * 12) * 0.04, 0.08 / N, Math.cos(i * 1.3 + ph * 12) * 0.04]))
    }
    const f1 = clamp(f0 + (level ? 0.2 : 0.24), 0, 0.65), knobs = Math.max(5, Math.round(L / (rad * 3.8)))
    const st = stalk(ctx, m, pts, rad, rad * (level ? 0.58 : 0.78), {
      f0, f1, ph0: ph, ph1: ph + 0.04, sides: level ? 7 : 9, flare: level ? 0 : 0.45,
      radius: t => mix(rad, rad * (level ? 0.58 : 0.78), t) * (1 + 0.14 * Math.exp(-((t * knobs % 1 - 0.5) ** 2) * 45)) * (1 + (level ? 0 : 0.45 * Math.exp(-t * 14))),
      glow: t => { const k = Math.exp(-((t * knobs % 1 - 0.5) ** 2) * 55); return [pal.glow, k * 0.55] },
    })
    const maxLvl = plan === 'tree' ? 2 : 1
    if (level < maxLvl) {
      const k = plan === 'clump' ? 2 : 3
      for (let i = 0; i < k; i++) {
        const ba = a0 + i / k * TAU + level * 0.7 + ph * 4
        const tilt = mix(0.45, 0.85, g.spread) * (level ? 0.75 : 1)
        const bd = norm(add(mul(st.dir, Math.cos(tilt)), [Math.cos(ba) * Math.sin(tilt), 0, Math.sin(ba) * Math.sin(tilt)]))
        growCane(st.tip, bd, L * rng.range(0.55, 0.74), st.r1 * 0.82, st.f1, st.ph1, level + 1)
      }
    } else {
      const nLeaves = rng.int(5, 8)
      for (let i = 0; i < nLeaves; i++) {
        const t = mix(0.45, 1, i / (nLeaves - 1)), nd = st.at(t)
        const la = a0 + i * GOLDEN + ph * 8, ld = norm([Math.cos(la) * 0.88, 0.34 + t * 0.2, Math.sin(la) * 0.88])
        const petL = H * rng.range(0.11, 0.17), bladeR = H * rng.range(0.14, 0.21) * (g.tipSize ?? 1)
        palmateLeaf(ctx, m, nd.p, ld, petL, bladeR, { fingers: rng.pick([5, 7, 7]), tone: rng.range(-0.08, 0.1), seed: i * 5 + ph * 20 })
      }
    }
  }
  const nMain = plan === 'clump' ? rng.int(3, 4) : 1
  for (let i = 0; i < nMain; i++) {
    const a = a0 + i / nMain * TAU, tilt = nMain > 1 ? rng.range(0.26, 0.42) : (plan === 'harvest' ? 0.24 : 0.08)
    const dir = norm([Math.cos(a) * tilt, 1, Math.sin(a) * tilt])
    const baseL = H * (plan === 'tree' ? 0.48 : plan === 'clump' ? rng.range(0.46, 0.62) : 0.52) * rng.range(0.88, 1.08)
    growCane([0, -depth * 0.1, 0], dir, baseL, r0 * (nMain > 1 ? 0.76 : 1.05), 0, i / nMain * 0.25, 0)
  }
  unifyMotion(m, 0, H, { maxFlex: 0.42, maxAmp: 0.068, ph: 0.16 })

  // Optional pulled cassava spindle roots resting cleanly on top of the soil.
  const nPull = plan === 'harvest' ? 2 : rng.chance(0.48) ? 1 : 0
  for (let i = 0; i < nPull; i++) {
    const pa = a0 + 0.9 + i * 0.85, dp = H * rng.range(0.38, 0.52), Lr = H * rng.range(0.22, 0.3), Rr = Lr * 0.19
    glowHole(ctx, m, [Math.cos(pa) * dp * 0.72, 0, Math.sin(pa) * dp * 0.72], Rr * 1.25, 60 + i)
    const from = m.n, dir = norm([Math.cos(pa + 1.3), 0.06, Math.sin(pa + 1.3)])
    cassavaSpoke(ctx, m, [Math.cos(pa) * dp - dir[0] * Lr * 0.5, Rr * 1.1, Math.sin(pa) * dp - dir[2] * Lr * 0.5], dir, Lr, Rr, { ph: 0.4 + i * 0.2, seed: 80 + i * 5, pulled: true })
    pinStill(m, from, 0.4 + i * 0.2)
    seatOnGround(m, from, -0.002 * H)
  }
}

// ---- 5. TURNIP (vegturnip) ----

/** Plump two-tone moon-turnip: deep iridescent upper shoulder, blazing equatorial halo, pale luminous lower bulb & taproot. */
function turnipBulb(ctx, m, F, L, R, { ph = 0, seed = 0, tone = 0, pulled = false } = {}) {
  const { pal, lit } = ctx
  const prof = v => {
    const r = R / L * table([[0, 0], [0.18, 0.08], [0.34, 0.28], [0.52, 0.82], [0.68, 1.02], [0.84, 0.88], [0.95, 0.42], [1, 0]], v)
    return [r, -0.82 + v * 1.1]
  }
  const bend = v => [Math.sin(v * 2.2 + seed) * 0.04 * (1 - v), Math.cos(v * 1.8 + seed) * 0.04 * (1 - v)]
  const hairs = []
  rootSolid(ctx, m, F, L, {
    nu: 26, nv: 24, prof, bend,
    mod: (a, v, r) => r * (1 + 0.03 * Math.cos(a * 6 + seed) * smooth(0.35, 0.9, v)) * (1 + 0.025 * noise(Math.cos(a) * 3 + seed, v * 8, Math.sin(a) * 3)),
    paint: (u, v, p, sp) => {
      const upper = smooth(0.62, 0.77, v), halo = Math.exp(-((v - 0.68) ** 2) * 140)
      const lowerGlow = smooth(0.66, 0.35, v) * smooth(0.08, 0.32, v)
      const pale = mixc(pal.rim, pal.tip, 0.55)
      // Rich saturated upper crown for crisp classic purple/plum/indigo-top vs milky-bottom turnip contrast in daylight.
      const dome = mixc(tint(pal.backAt(clamp(0.08 + tone + (v - 0.65) * 0.55)), 0.52), tint(pal.discAt(clamp(0.2 + tone + (v - 0.65) * 0.6)), 0.72), 0.55)
      const col = mixc(mixc(pale, dome, upper), pal.tip, halo * 0.6)
      m.root(sp, UP, false).bind(0, ph).flex(0, 1 - v, ph)
        .skin(0.62 + lowerGlow * 0.25, 0.76 + upper * 0.22, upper * 0.55 + halo * 0.25)
        .ink(ctx.mark(col, m.world(p), v), 0.62 + 0.38 * smooth(0.15, 0.85, v))
        .glow(halo > 0.3 ? pal.glow2 : pal.glow, clamp(halo * 0.96 + lowerGlow * 0.45 + smooth(0.18, 0, v) * 0.65) * lit)
    },
  })
  for (let i = 0; i < 16; i++) {
    const v = mix(0.06, 0.44, (i + 0.5) / 16), a = i * GOLDEN + seed, [r, y] = prof(v), [bx, bz] = bend(v)
    hairs.push({ p: [Math.cos(a) * r * 0.9 + bx, y, Math.sin(a) * r * 0.9 + bz], c: [bx, y, bz], d: norm([Math.cos(a), -0.45, Math.sin(a)]), v })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, lenScale: 0.14 })
  return toWorld(F, [0, 0.25 * L, 0])
}

/** Ruffled lyre-lobed turnip rosette growing from crownP. */
function turnipGreens(ctx, m, crownP, axis, H, { n = 7, seed = 0, pulled = false } = {}) {
  const { rng, pal, lit } = ctx, f0 = frame(crownP, axis)
  for (let i = 0; i < n; i++) {
    const a = pulled ? (i / Math.max(1, n - 1) - 0.5) * 1.5 : i * GOLDEN + seed
    const q = pulled ? 0.8 : Math.sqrt((i + 0.5) / n)
    const spread = pulled ? 0.45 : mix(0.3, 0.94, q)
    const localD = pulled ? norm([Math.sin(a) * 0.5, 1, 0.25]) : norm([Math.cos(a) * spread, 1, Math.sin(a) * spread])
    const d = norm(dirToWorld(f0, localD)), Ll = H * rng.range(0.56, 0.92) * (1.1 - q * 0.26) * (pulled ? 0.72 : 1)
    const pet = Ll * 0.24, endP = mad(crownP, d, pet)
    if (pulled && endP[1] < H * 0.025) endP[1] = H * 0.025
    const from = m.n
    sealedTube(m, [crownP, endP], { sides: 5, radius: t => H * 0.018 * (1.1 - t * 0.4), paint: t => m.skin(0.55, 0.55).ink(pal.leafAt(clamp(0.18 + t * 0.3))).glow(pal.glow, 0.22 * lit) })
    veinedLeaf(ctx, m, leafFrame(endP, d), Ll * 0.84, Ll * 0.44, {
      shape: 'lyre', serr: 0.1, ruffle: 0.42, cup: 0.2, droop: pulled ? 0.12 : 0.42, veins: 7, glowVein: 0.36, glowEdge: 0.24, gloss: 0.48, tone: rng.range(-0.08, 0.1), nu: 8, nv: 11, seed: seed + i * 3,
    })
    if (pulled) for (let k = from; k < m.n; k++) if (m.posA[k * 3 + 1] < 0.004 * H) m.posA[k * 3 + 1] = 0.004 * H
  }
}

export function vegturnip(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ trio: 3, prize: 2.5, bolted: 2, patch: 2.5 }))
  const a0 = rng.range(0, TAU), depth = H * 0.58 * Math.max(0.45, g.deep ?? 0.85)
  const n = plan === 'prize' ? 3 : plan === 'patch' ? rng.int(4, 5) : rng.int(2, 4)

  // Space turnips cleanly so bulbs never fuse or interpenetrate.
  const spots = []
  for (let i = 0; i < n; i++) {
    const sc = i === 0 && (plan === 'prize' || plan === 'bolted') ? (plan === 'prize' ? 1.2 : 1.05) : rng.range(0.7, 0.94)
    const L = depth * sc, R = L * rng.range(0.36, 0.46) * (g.tipSize ?? 1)
    if (i === 0 && (plan === 'prize' || plan === 'bolted')) { spots.push({ p: [0, 0, 0], sc, L, R }); continue }
    let p = null
    for (let k = 0; k < 16; k++) {
      const a = a0 + i * GOLDEN + k * 0.42, r = (H * mix(0.28, 0.42, g.spread) + R) * Math.sqrt(i + 0.5) * (0.72 + k * 0.08)
      const q = [Math.cos(a) * r, 0, Math.sin(a) * r]
      if (spots.every(o => dist(q, o.p) > (o.R + R) * 1.28)) { p = q; break }
    }
    if (p) spots.push({ p, sc, L, R })
  }
  const nPull = plan === 'patch' ? 2 : rng.chance(0.55) ? 1 : 0
  const pulledList = []
  spots.forEach((sp, i) => {
    const pulled = i >= spots.length - nPull && spots.length > 1
    if (pulled) { pulledList.push({ sp, i }); return }
    const F = frame(sp.p, norm([rng.range(-0.07, 0.07), 1, rng.range(-0.07, 0.07)]))
    const crown = turnipBulb(ctx, m, F, sp.L, sp.R, { ph: i * 0.18, seed: a0 + i * 2.7, tone: rng.range(-0.06, 0.08) })
    turnipGreens(ctx, m, crown, F.y, H * sp.sc * 0.72, { n: rng.int(6, 9), seed: a0 + i * 5 })
    if (plan === 'bolted' && i === 0) {
      const bh = H * 1.12, st = stalk(ctx, m, curve([crown, add(crown, [0, bh * 0.45, 0]), add(crown, [Math.cos(a0) * H * 0.08, bh, Math.sin(a0) * H * 0.08])], ctx.k(16, 7)),
        H * 0.018, H * 0.006, { f0: 0, f1: 0.42, ph0: 0.15, sides: 7, flare: 0.2 })
      for (let k = 0; k < 10; k++) {
        const t = mix(0.55, 1, k / 9), nd = st.at(t), fa = a0 + k * GOLDEN
        const fd = norm([Math.cos(fa) * 0.72, 0.65, Math.sin(fa) * 0.72]), ped = H * mix(0.09, 0.03, k / 9), fp = mad(nd.p, fd, ped)
        sealedTube(m, [nd.p, fp], { sides: 4, radius: () => H * 0.004, paint: () => m.skin(0.45, 0.5).ink(pal.stemAt(0.75)).glow() })
        starFlower(ctx, m, frame(fp, fd), H * rng.range(0.044, 0.064), { petals: 4, cup: 0.18, reflex: 0.12, glow: 0.85, cone: true, seed: k * 2.1 })
      }
    }
  })
  unifyMotion(m, 0, H, { maxFlex: 0.34, maxAmp: 0.065, ph: 0.16 })

  // Pulled turnips resting cleanly clear of all upright bulbs beside compact glowing hollows.
  const upright = spots.slice(0, spots.length - pulledList.length)
  for (const { sp, i } of pulledList) {
    const dirA = Math.atan2(sp.p[2], sp.p[0]) || (a0 + i * 1.9)
    const holeP = sp.p
    glowHole(ctx, m, holeP, sp.R * 0.95, 90 + i)
    const sideA = dirA + 0.35, push = Math.max(sp.R * 2.9, sp.L * 0.68, H * 0.32)
    let pos = add(holeP, [Math.cos(sideA) * push, sp.R * 1.15, Math.sin(sideA) * push])
    if (upright.some(o => Math.hypot(pos[0] - o.p[0], pos[2] - o.p[2]) < (o.R + sp.R) * 1.85)) {
      pos = add(holeP, [Math.cos(dirA) * push * 1.35, sp.R * 1.15, Math.sin(dirA) * push * 1.35])
    }
    // Orient pulled turnip broadside to the radial vector so its two-tone halo profile always reads cleanly.
    const dir = norm([Math.cos(dirA + 1.55), 0.12, Math.sin(dirA + 1.55)])
    const F = frame(pos, dir, UP), from = m.n
    const crown = turnipBulb(ctx, m, F, sp.L * 0.9, sp.R * 0.92, { ph: 0.4 + i * 0.15, seed: 70 + i * 3, pulled: true })
    const dy = seatOnGround(m, from, -0.002 * H)
    turnipGreens(ctx, m, [crown[0], crown[1] + dy, crown[2]], F.y, H * sp.sc * 0.58, { n: 5, seed: 80 + i * 4, pulled: true })
    pinStill(m, from, 0.4 + i * 0.15)
  }
}
