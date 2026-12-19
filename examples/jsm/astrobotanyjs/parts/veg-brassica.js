// Brassicas, leafy rosettes and fractal-head vegetable families:
// cabbage (opens like a flower), lettuce, broccoli (fractal heads), cauliflower (fractal curds), artichoke.
import { add, clamp, cross, curve, dirToWorld, dist, frame, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU, toWorld } from '../core/math.js'
import { surface, turned } from '../core/shapes.js'
import { hang, hash2, leafFrame, mixc, ROOTED_BEAD, ROOTED_CLUB, sealedTube, stalk, starFlower, swingFrom, tint, unifyMotion, UP, veinedLeaf } from './veg.js'

// ---- 11. CABBAGE (vegcabbage) — Cabbages that open like flowers ----

/** One sculpted broad-cupped rounded cabbage petal-leaf in the head frame (+y up). */
function cabbageLeaf(ctx, m, a, tier, R, { open = 0.7, savoy = 0, seed = 0, floorY = -0.02 * R } = {}) {
  const { pal, lit } = ctx
  // tier: 0 = tall cupped inner glowing heart bowl, 1 = broad unfurling outer wrapper petal.
  const tilt = mix(0.14 + open * 0.24, 0.84 + open * 0.36, tier ** 1.1)
  const lenL = R * mix(0.76, 1.38, tier ** 0.82)
  const maxW = R * mix(0.56, 1.04, tier ** 0.7)
  const cup = mix(0.62, 0.32, tier) * (1.14 - open * 0.24)
  const reflex = (tier > 0.36 ? (tier - 0.36) * 0.56 : 0) + open * 0.24
  const nu = ctx.k(12, 5), nv = ctx.k(12, 6)
  surface(m, nu, nv, (u, v) => {
    const s = (u - 0.5) * 2, ax = Math.abs(s)
    const rootT = smooth(0, 0.16, v)
    // Broad semicircular cabbage rim across v -> 1 instead of pinching to a sharp point.
    const topArc = 0.74 + 0.26 * Math.cos(s * Math.PI * 0.5)
    const latArc = Math.sin(s * Math.PI * 0.5)
    const w = maxW * (0.08 + 0.92 * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.62)) ** 0.52) * rootT
    const vLen = v * lenL * topArc
    const bulge = Math.sin(v * Math.PI * 0.86) * R * 0.32 * (1 - tier * 0.26)
    const curl = v * v * reflex * lenL * 0.44
    const rad = Math.max(0.002 * R, (Math.sin(tilt) * vLen + bulge + curl - (1 - ax * ax) * cup * w * 0.38) * (0.1 + 0.9 * rootT))
    const y = Math.cos(tilt) * vLen - v * v * reflex * lenL * 0.22 + (1 - ax * ax) * R * 0.11 * v
    const wrapA = a + latArc * (w / Math.max(rad, R * 0.22)) * 1.02
    const rfl = Math.sin(s * 7.5 + v * 10 + seed + a * 3) * (0.45 + 0.55 * ax) * smooth(0.52, 1, v) * R * (0.036 + savoy * 0.048)
    const bl = savoy ? Math.sin(s * 16 + v * 28 + seed) * Math.sin(v * 20 + a * 5) * (1 - ax * 0.25) * savoy * R * 0.038 : 0
    const rr = rad + rfl + bl
    return [Math.cos(wrapA) * rr, Math.max(floorY, y + rfl * 0.4), Math.sin(wrapA) * rr]
  }, {
    thin: true, paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2
      const mid = 1 - smooth(0, 0.16 * (1.2 - v * 0.45), ax)
      const forkVein = Math.abs(Math.sin((v * 5.5 - ax * 1.15) * Math.PI)) ** 14 * (1 - ax * 0.42) * smooth(0.1, 0.3, v)
      const net = savoy ? Math.abs(Math.sin(u * 26 + v * 18) * Math.sin(v * 22)) ** 6 * savoy * 0.5 : 0
      const vein = clamp(Math.max(mid, forkVein, net))
      const edge = smooth(0.76, 1, Math.max(ax, v))
      const inner = 1 - tier
      const leafCol = mixc(pal.leafAt(clamp(0.12 + inner * 0.42 + v * 0.32)), pal.discAt(clamp(0.36 + v * 0.55)), inner * 0.72 + edge * 0.36)
      const col = mixc(leafCol, pal.rim, vein * 0.62)
      m.root(p, UP, false).skin(0.58 + inner * 0.3, 0.56 + inner * 0.24, inner * 0.24)
        .ink(ctx.mark(col, m.world(p), tier), 0.5 + 0.5 * v)
        .glow(inner > 0.55 ? pal.glow2 : pal.glow, clamp(vein * (0.45 + savoy * 0.35) + edge * (0.32 + inner * 0.42) + inner * (1 - v * 0.4) * 0.55) * lit)
    },
  })
}

/** One complete blooming cabbage head on frame f. */
function cabbageHead(ctx, m, f, R, { nLeaves = 24, open = 0.75, savoy = 0, seed = 0, floorY = -0.02 * R } = {}) {
  const { pal, lit } = ctx
  m.at(f, 1)
  // Radiant inner cabbage heart bud seated right on the stem tip.
  surface(m, ctx.k(16, 8), ctx.k(10, 5), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const r = R * 0.25 * (1 + 0.08 * Math.sin(a * 5 + seed) * sb)
    return [Math.cos(a) * sb * r, R * 0.24 - Math.cos(b) * R * 0.24, Math.sin(a) * sb * r]
  }, {
    loop: true, paint: (u, v) => m.skin(0.85, 0.9, 0.25).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * lit),
  })
  if (open > 0.5) {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + seed, d = norm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35])
      turned(m, [Math.cos(a) * R * 0.09, R * 0.32, Math.sin(a) * R * 0.09], d, R * 0.08, ROOTED_CLUB, {
        sides: 5, paint: v => m.skin(0.85, 0.95).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * lit),
      })
    }
  }
  const n = Math.max(14, ctx.count(nLeaves))
  for (let i = 0; i < n; i++) {
    const tier = i / Math.max(1, n - 1), a = i * GOLDEN + seed
    cabbageLeaf(ctx, m, a, tier, R, { open, savoy, seed: seed + i * 0.7, floorY })
  }
  m.at()
}

export function vegcabbage(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ lotus: 3, savoy: 2.5, tall: 2.3, twin: 2.2 }))
  const a0 = rng.range(0, TAU), savoy = plan === 'savoy' ? rng.range(0.65, 1.0) : rng.chance(0.35) ? 0.45 : 0
  const open = plan === 'savoy' ? rng.range(0.28, 0.52) : rng.range(0.65, 0.98)
  const nLeaves = Math.round(clamp(g.arms ?? 10, 6, 14) * 2.4)

  if (plan === 'tall') {
    const sh = H * 0.54, R = H * 0.42 * (g.tipSize ?? 1)
    const st = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.04, sh * 0.5, Math.sin(a0) * H * 0.04], [Math.cos(a0) * H * 0.08, sh, Math.sin(a0) * H * 0.08]], ctx.k(14, 6)),
      H * 0.072, H * 0.046, { f0: 0, f1: 0.22, ph0: 0.1, sides: 10, flare: 0.55, glow: t => [pal.glow, 0.25 * t] })
    cabbageHead(ctx, m, frame(st.tip, st.dir), R, { nLeaves, open, savoy, seed: a0 })
    for (let i = 0; i < 3; i++) {
      const t = mix(0.34, 0.68, i / 2), nd = st.at(t), ba = a0 + i * GOLDEN + 1.2
      const bd = norm([Math.cos(ba) * 0.8, 0.55, Math.sin(ba) * 0.8]), br = R * 0.34
      const hp = mad(nd.p, bd, H * 0.065)
      sealedTube(m, [nd.p, hp], { sides: 6, radius: () => H * 0.018, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.5)).glow() })
      cabbageHead(ctx, m, frame(hp, bd), br, { nLeaves: 14, open: open * 0.6, savoy, seed: a0 + i * 4 })
    }
    unifyMotion(m, 0, H, { maxFlex: 0.28, maxAmp: 0.06, ph: 0.15 })
  } else if (plan === 'twin') {
    const R0 = H * 0.44 * (g.tipSize ?? 1), R1 = H * 0.28 * (g.tipSize ?? 1), R2 = H * 0.24 * (g.tipSize ?? 1)
    const d1 = R0 * 1.08 + R1 * 1.08, d2 = R0 * 1.04 + R2 * 1.04
    const heads = [
      { p: [0, 0, 0], R: R0, sh: H * 0.06, op: open, n: nLeaves },
      { p: [Math.cos(a0) * d1, 0, Math.sin(a0) * d1], R: R1, sh: H * 0.045, op: open * 0.45, n: Math.round(nLeaves * 0.65) },
      { p: [Math.cos(a0 + 2.3) * d2, 0, Math.sin(a0 + 2.3) * d2], R: R2, sh: H * 0.04, op: open * 0.35, n: Math.round(nLeaves * 0.6) },
    ]
    heads.forEach((h, i) => {
      const st = stalk(ctx, m, [h.p, [h.p[0], h.sh * 0.5, h.p[2]], [h.p[0], h.sh, h.p[2]]], h.R * 0.2, h.R * 0.14, { f0: 0, f1: 0.04, ph0: 0.15, sides: 8, flare: 0.5 })
      cabbageHead(ctx, m, frame(st.tip, UP), h.R, { nLeaves: h.n, open: h.op, savoy, seed: a0 + i * 3, floorY: -h.sh * 0.72 })
    })
    unifyMotion(m, 0, H, { maxFlex: 0.24, maxAmp: 0.055, ph: 0.15 })
  } else {
    // Ground-hugging lotus/savoy cabbage: low hidden stalk lets the whole flower-head beat & draw shut cleanly on touch.
    const sh = H * 0.058, R = H * 0.54 * (g.tipSize ?? 1), neck = H * 0.011
    const st = stalk(ctx, m, [[0, 0, 0], [0, sh * 0.5, 0], [0, sh, 0]], H * 0.064, neck, {
      f0: 0, f1: 0.03, ph0: 0.1, sides: 9, flare: 0.55,
      radius: t => mix(H * 0.064, H * 0.034, t) * (t > 0.72 ? mix(1, neck / (H * 0.034), smooth(0.72, 1, t)) : 1) * (1 + 0.55 * Math.exp(-t * 14)),
    })
    hang(m, st.tip, UP, [st.f1, st.ph1], swingFrom(st.tip, R * 1.4, H * 0.068, 0.1), () => {
      cabbageHead(ctx, m, frame(st.tip, UP), R, { nLeaves, open, savoy, seed: a0, floorY: -sh * 0.72 })
    })
  }
}

// ---- 12. LETTUCE (veglettuce) — Gossamer broad-crested hyperbolic-frilled rosettes ----

/** One translucent ruffled sea-glass lettuce leaf: lush broad semicircular curly-frilled crest, never a needle spike. */
function lettuceLeaf(ctx, m, a, tier, R, { kind = 'frill', seed = 0, floorY = -0.02 * R } = {}) {
  const { pal, lit } = ctx
  const romaine = kind === 'romaine', butter = kind === 'butter'
  const tilt = romaine ? mix(0.08, 0.44, tier ** 1.1) : butter ? mix(0.16, 0.94, tier ** 1.08) : mix(0.14, 1.04, tier ** 1.05)
  const lenL = R * (romaine ? mix(0.84, 1.44, tier ** 0.7) : mix(0.6, 1.3, tier ** 0.8))
  const maxW = R * (romaine ? mix(0.32, 0.56, tier ** 0.62) : butter ? mix(0.54, 0.96, tier ** 0.68) : mix(0.5, 0.98, tier ** 0.7))
  const frill = butter ? 0.34 : romaine ? 0.46 : 1.28
  const rBase = R * mix(0.01, 0.055, tier)
  const nu = ctx.k(butter ? 14 : 22, 8), nv = ctx.k(12, 6)
  surface(m, nu, nv, (u, v) => {
    const s = (u - 0.5) * 2, ax = Math.abs(s)
    const rootT = smooth(0, 0.14, v)
    // Broad rounded salad-leaf fan arc across v -> 1 so every top edge is a plush curved ruffle, never a point.
    const topArc = (romaine ? 0.8 : 0.72) + (romaine ? 0.2 : 0.28) * Math.cos(s * Math.PI * 0.5)
    const latArc = Math.sin(s * Math.PI * 0.5)
    const w = maxW * (0.14 + 0.86 * v ** 0.58) * rootT
    const vLen = v * lenL * topArc
    // 3-octave hyperbolic coral-lettuce frill rippling all along the wide curly upper margin.
    const marginPow = smooth(0.3, 1, v) ** 1.25 * (0.55 + 0.45 * ax ** 1.15)
    const b1 = Math.sin(s * 8.5 + v * 6.5 + seed) * frill
    const b2 = Math.sin(s * 17.5 - v * 10 + seed * 1.7) * 0.52 * frill
    const b3 = Math.sin(s * 29 + v * 13 + seed * 2.9) * 0.24 * frill
    const buckle = (b1 + b2 + b3) * marginPow * R * 0.115
    const rad = Math.max(0.002 * R, rBase + Math.sin(tilt) * vLen + v * v * R * (romaine ? 0.06 : 0.22) - (1 - ax * ax) * w * (romaine ? 0.42 : 0.32) + buckle)
    const y = Math.cos(tilt) * vLen + buckle * 0.48 + (1 - ax * ax) * R * 0.06 * v
    const ang = a + latArc * (w / Math.max(rad, R * 0.2)) * 0.96
    return [Math.cos(ang) * rad, Math.max(floorY, y), Math.sin(ang) * rad]
  }, {
    thin: true, paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2
      const mid = 1 - smooth(0, 0.15, ax)
      const vein = Math.abs(Math.sin((v * 6 - ax * 1.25) * Math.PI)) ** 16 * (1 - ax * 0.45)
      const rim = smooth(0.68, 1, Math.max(ax * 0.92, v))
      const inner = 1 - tier
      const c = mixc(mixc(pal.leafAt(clamp(0.18 + inner * 0.35 + v * 0.36)), pal.rim, Math.max(mid, vein) * 0.52), pal.discAt(0.84), rim * 0.56)
      m.root(p, UP, false).skin(0.88, 0.68, 0.22)
        .ink(ctx.mark(c, m.world(p), v), 0.55 + 0.45 * v)
        .glow(rim > 0.4 ? pal.glow2 : pal.glow, clamp(rim * (butter ? 0.56 : 0.92) + mid * (romaine ? 0.64 : 0.38) + vein * 0.32 + inner * 0.32) * lit)
    },
  })
}

function lettuceHead(ctx, m, f, R, { nLeaves = 28, kind = 'frill', seed = 0, floorY = -0.02 * R } = {}) {
  const { pal, lit } = ctx
  m.at(f, 1)
  // Compact tucked inner heart bud staying snugly inside the inner romaine/frill leaves.
  turned(m, [0, 0, 0], UP, R * 0.14, [[0, -0.25], [0.55, 0], [0.92, 0.55], [0.75, 1.35], [0, 1.9]], {
    sides: ctx.sides(10), paint: v => m.skin(0.88, 0.85, 0.2).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
  })
  const n = Math.max(14, ctx.count(nLeaves))
  for (let i = 0; i < n; i++) lettuceLeaf(ctx, m, i * GOLDEN + seed, i / Math.max(1, n - 1), R, { kind, seed: seed + i * 0.9, floorY })
  m.at()
}

export function veglettuce(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ frill: 3, romaine: 2.5, butter: 2.3, patch: 2.2 }))
  const a0 = rng.range(0, TAU), nLeaves = Math.round(clamp(g.arms ?? 11, 6, 14) * 2.4)

  if (plan === 'patch') {
    const kinds = ['frill', 'butter', 'frill']
    for (let i = 0; i < 3; i++) {
      const a = a0 + i * 2.15, sc = i ? rng.range(0.65, 0.82) : 1.0
      const d = i ? H * 0.56 : 0
      const base = [Math.cos(a) * d, 0, Math.sin(a) * d], R = H * 0.44 * sc * (g.tipSize ?? 1), sh = H * 0.042 * sc
      const st = stalk(ctx, m, [base, [base[0], sh * 0.5, base[2]], [base[0], sh, base[2]]], R * 0.16, R * 0.12, { f0: 0, f1: 0.03, ph0: 0.15, sides: 7, flare: 0.4 })
      lettuceHead(ctx, m, frame(st.tip, UP), R, { nLeaves: Math.round(nLeaves * (i ? 0.65 : 0.9)), kind: kinds[i], seed: a0 + i * 5, floorY: -sh * 0.72 })
    }
  } else {
    const sh = H * 0.044, R = H * (plan === 'romaine' ? 0.56 : 0.52) * (g.tipSize ?? 1)
    const st = stalk(ctx, m, [[0, 0, 0], [0, sh * 0.5, 0], [0, sh, 0]], R * 0.18, R * 0.12, { f0: 0, f1: 0.03, ph0: 0.15, sides: 8, flare: 0.5 })
    lettuceHead(ctx, m, frame(st.tip, UP), R, { nLeaves, kind: plan, seed: a0, floorY: -sh * 0.72 })
  }
  unifyMotion(m, 0, H, { maxFlex: 0.24, maxAmp: 0.075, ph: 0.16 })
}

// ---- 13. BROCCOLI (vegbroccoli) — True recursive fractal floret heads & dense Romanesco spires ----

/** One recursive fractal floret dome (sealed twigs + snug broccoli cap dome + dense nubbly buds + star blooms). */
function brocFloret(ctx, m, base, dir, R, { depth = 1, seed = 0, bloom = 0.18 } = {}) {
  const { rng, pal, lit } = ctx, f = frame(base, dir)
  if (depth > 0) {
    const k = depth === 1 ? rng.int(3, 5) : 3
    for (let i = 0; i < k; i++) {
      const a = i / k * TAU + seed, tilt = mix(0.32, 0.66, (i + 0.5) / k)
      const sd = norm(add(mul(f.y, Math.cos(tilt)), add(mul(f.x, Math.cos(a) * Math.sin(tilt)), mul(f.z, Math.sin(a) * Math.sin(tilt)))))
      const L = R * rng.range(0.62, 0.88), top = mad(base, sd, L)
      sealedTube(m, [base, lerp(base, top, 0.55), top], {
        sides: 5, cap: 'round', radius: t => R * mix(0.26, 0.17, t),
        paint: t => m.skin(0.4, 0.55).ink(pal.stemAt(clamp(0.42 + t * 0.4)), 0.65 + 0.35 * t).glow(pal.glow, t * 0.24 * lit),
      })
      brocFloret(ctx, m, top, sd, R * rng.range(0.58, 0.74), { depth: depth - 1, seed: seed + i * 2.1, bloom })
    }
    const cTop = mad(base, f.y, R * 0.78)
    sealedTube(m, [base, cTop], { sides: 5, radius: t => R * mix(0.24, 0.17, t), paint: () => m.skin(0.4, 0.55).ink(pal.stemAt(0.68)).glow() })
    brocFloret(ctx, m, cTop, f.y, R * 0.66, { depth: depth - 1, seed: seed + 9.3, bloom })
    return
  }
  // Pole-safe terminal broccoli cap dome hugging the twig tip smoothly (strictly monotonic outward normals!).
  m.at(f, 1)
  surface(m, ctx.k(10, 6), ctx.k(7, 4), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const bump = 1 + 0.12 * Math.sin(a * 6 + seed) * Math.sin(b * 5) * sb * sb
    return [Math.cos(a) * sb * R * 1.06 * bump, (0.3 - Math.cos(b) * 0.42) * R * bump, Math.sin(a) * sb * R * 1.06 * bump]
  }, {
    loop: true, paint: (u, v) => {
      const cr = 0.5 + 0.5 * Math.sin(u * TAU * 6 + seed) * Math.sin(v * Math.PI * 5)
      m.skin(0.42, 0.52).ink(tint(pal.leafAt(clamp(0.1 + v * 0.38 + cr * 0.14)), 0.78), 0.48 + 0.52 * v).glow(pal.glow, cr * v * 0.32 * lit)
    },
  })
  // Dense nubbly broccoli-bud mosaic crowding the dome crown.
  const nBuds = Math.max(6, ctx.count(13))
  for (let i = 0; i < nBuds; i++) {
    const q = Math.sqrt((i + 0.5) / nBuds), a = i * GOLDEN + seed, el = (1 - q) * Math.PI * 0.44 + 0.12
    const d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]
    const bp = [d[0] * R * 0.96, (0.3 + d[1] * 0.38) * R, d[2] * R * 0.96]
    const h = hash2(i, Math.round(seed * 19)), isLit = h > 0.64
    if (h > 1 - bloom * 0.36) {
      const pIn = toWorld(f, mad(bp, d, -R * 0.14)), pOut = toWorld(f, mad(bp, d, R * 0.12)), wd = dirToWorld(f, d)
      m.at()
      sealedTube(m, [pIn, pOut], { sides: 3, radius: () => R * 0.045, paint: () => m.skin(0.5, 0.5).ink(pal.stemAt(0.7)).glow() })
      starFlower(ctx, m, frame(pOut, wd), R * 0.28, { petals: 4, cup: 0.25, reflex: 0.08, glow: 0.95, cone: true, seed: i })
      m.at(f, 1)
    } else {
      turned(m, mad(bp, d, -R * 0.1), d, R * mix(0.21, 0.15, q), ROOTED_BEAD, {
        sides: 4, paint: v => m.skin(0.58, 0.76, 0.14)
          .ink(isLit ? pal.nubAt(0.32 + v * 0.64) : tint(pal.leafAt(0.14 + v * 0.4), 0.8), 0.5 + 0.5 * v)
          .glow(isLit ? pal.glow2 : pal.glow, (isLit ? 0.9 : 0.16) * v * lit),
      })
    }
  }
  m.at()
}

/** Dense recursive Fibonacci spiral fractal pyramid turret (for Romanesco broccoli & fractal cauliflower). */
function fractalTurret(ctx, m, f, R, Hc, { level = 1, nSub = 26, opal = false, seed = 0 } = {}) {
  const { pal, lit } = ctx
  m.at(f, 1)
  // Smooth multi-ring base flare (v = 0..0.24) puts vertices right onto the supporting stalk rim at every detail level!
  const coneR = v => (v <= 0.24 ? (v / 0.24) ** 1.15 : (1 - clamp((v - 0.24) / 0.76)) ** 0.76) * R
  const coneY = v => (v <= 0.24 ? mix(-0.02, 0.05, v / 0.24) : mix(0.05, 1.0, clamp((v - 0.24) / 0.76))) * Hc
  surface(m, ctx.k(level ? 18 : 10, level ? 10 : 6), ctx.k(level ? 18 : 10, level ? 12 : 6), (u, v) => {
    const a = u * TAU
    const rib = 1 + 0.11 * Math.sin(a * 5 + v * 12 + seed) * Math.sin(v * Math.PI)
    const r = coneR(v) * rib
    return [Math.cos(a) * r, coneY(v), Math.sin(a) * r]
  }, {
    loop: true, paint: (u, v, p) => {
      const ridge = 0.5 + 0.5 * Math.sin(u * TAU * 5 + v * 12 + seed)
      const col = opal
        ? mixc(pal.rim, pal.discAt(clamp(0.35 + v * 0.5)), 0.42)
        : mixc(tint(pal.leafAt(clamp(0.12 + v * 0.5)), 0.82), pal.rim, ridge * 0.28 + v * 0.25)
      m.skin(opal ? 0.78 : 0.52, opal ? 0.85 : 0.68, opal ? 0.58 : 0.16)
        .ink(ctx.mark(col, m.world(p), v), 0.5 + 0.5 * v)
        .glow(v > 0.7 ? pal.glow2 : pal.glow, clamp((opal ? 0.22 : 0.12) + smooth(0.5, 1, v) * 0.78 + ridge * 0.16) * lit)
    },
  })
  // Tightly packed golden-angle Fibonacci spiral of interlocking self-similar fractal sub-pyramids seated right ON the cone wall!
  const n = Math.max(7, ctx.count(nSub))
  for (let i = 0; i < n; i++) {
    const t = mix(0.06, 0.88, (i + 0.5) / n), a = i * GOLDEN + seed
    const vCone = mix(0.25, 0.92, t)
    const r = coneR(vCone) * 0.95, y = coneY(vCone)
    const p = [Math.cos(a) * r, y, Math.sin(a) * r]
    const out = norm([Math.cos(a) * 0.82, 0.56 + t * 0.46, Math.sin(a) * 0.82])
    const subR = R * mix(0.35, 0.14, t), subH = Hc * mix(0.35, 0.14, t)
    if (level > 0) {
      fractalTurret(ctx, m, frame(toWorld(f, p), dirToWorld(f, out)), subR, subH, { level: level - 1, nSub: 8, opal, seed: seed + i * 1.7 })
      m.at(f, 1)
    } else {
      turned(m, mad(p, out, -subR * 0.08), out, subR * 0.92, [[0, -0.2], [0.74, 0], [0.84, 0.48], [0.46, 1.18], [0, 1.72]], {
        sides: 5, paint: v => {
          const isTip = v > 0.58
          m.skin(opal ? 0.8 : 0.6, opal ? 0.9 : 0.82, opal ? 0.6 : 0.18)
            .ink(opal ? mixc(pal.tip, pal.rim, 1 - v) : pal.nubAt(0.28 + v * 0.68), 0.56 + 0.44 * v)
            .glow(isTip ? pal.glow2 : pal.glow, clamp(0.22 + v * 0.74) * lit)
        },
      })
    }
  }
  m.at()
}

/** Cradling ring of lush outward-flaring dark wrapper leaves clasping the stalk and framing the curd openly. */
function outerWrapper(ctx, m, base, R, H, { n = 10, spread = 0.65, seed = 0, stalkR = R * 0.25 } = {}) {
  const { pal, lit } = ctx
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + seed + (i % 2 ? 0.18 : 0), outer = i % 2 === 1
    const W = R * (outer ? 0.78 : 0.68)
    const clearR = R * (outer ? 1.16 : 1.04)
    // Stay lower than the curd crown and flare gracefully outward so the cauliflower/Romanesco dome is proudly visible!
    const riseH = H * (outer ? 0.46 : 0.58)
    const flareOut = R * mix(0.45, 0.85, spread) * (outer ? 1.28 : 0.92)
    const nu = ctx.k(8, 4), nv = ctx.k(13, 6)
    m.at()
    surface(m, nu, nv, (u, v) => {
      const s = (u - 0.5) * 2, ax = Math.abs(s)
      const rootT = smooth(0, 0.16, v)
      const topArc = 0.8 + 0.2 * Math.cos(s * Math.PI * 0.5)
      const latArc = Math.sin(s * Math.PI * 0.5)
      const w = W * 0.5 * (0.14 + 0.86 * v ** 0.55) * rootT
      // Row 0 sits RIGHT ON stalkR (0.96*stalkR), row 1 sits just outside -> airtight attachment at every detail level!
      const sweep = smooth(0.06, 0.62, v)
      const rad = stalkR * mix(0.96, 1.1, smooth(0, 0.12, v)) + clearR * sweep ** 0.82 + flareOut * v ** 1.65 * topArc - (1 - ax * ax) * w * 0.2
      const y = base[1] - stalkR * 0.08 * (1 - v) + riseH * smooth(0.18, 0.9, v) ** 1.1 * topArc - v ** 2.3 * H * (outer ? 0.22 : 0.12)
      const rfl = Math.sin(s * 7 + v * 16 + seed + i * 3) * (0.4 + 0.6 * ax) * smooth(0.42, 1, v) * W * 0.11
      const ang = a + latArc * (w / Math.max(rad, R * 0.28)) * 0.92
      return [base[0] + Math.cos(ang) * (rad + rfl), Math.max(0.008 * H, y + rfl * 0.32), base[2] + Math.sin(ang) * (rad + rfl)]
    }, {
      thin: true, paint: (u, v, p) => {
        const ax = Math.abs(u - 0.5) * 2
        const mid = 1 - smooth(0, 0.16, ax)
        const rib = Math.abs(Math.sin((v * 7 - ax * 0.95) * Math.PI)) ** 14 * (1 - ax * 0.55) * smooth(0.08, 0.25, v)
        const vStr = Math.max(mid, rib)
        const leafC = tint(pal.leafAt(clamp(0.08 + v * 0.34)), 0.72)
        const col = mixc(leafC, pal.rim, vStr * 0.52)
        m.root(p, UP, false).skin(0.62, 0.62).ink(ctx.mark(col, p, v), 0.52 + 0.48 * v).glow(pal.glow, clamp(vStr * 0.36 + smooth(0.84, 1, ax) * 0.16) * lit)
      },
    })
  }
}

export function vegbroccoli(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ dome: 3, romanesco: 2.5, sprouting: 2.5, twin: 2 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.075, 0.045, 0.11)

  if (plan === 'romanesco') {
    const sh = H * 0.095, R = H * 0.44 * (g.tipSize ?? 1), Hc = H * 0.84
    const st = stalk(ctx, m, [[0, 0, 0], [0, sh * 0.5, 0], [0, sh, 0]], R * 0.24, R * 0.36, { f0: 0, f1: 0.06, ph0: 0.1, sides: 10, flare: 0.35 })
    outerWrapper(ctx, m, st.tip, R * 0.92, H * 0.86, { n: 8, spread: g.spread, seed: a0, stalkR: st.r1 })
    fractalTurret(ctx, m, frame(st.tip, UP), R, Hc, { level: 1, nSub: 32, opal: false, seed: a0 })
    unifyMotion(m, 0, H, { maxFlex: 0.24, maxAmp: 0.055, ph: 0.15 })
    return
  }

  const growHead = (baseP, trunkDir, hScale, fBase, ph) => {
    const tH = H * (plan === 'sprouting' ? 0.46 : 0.42) * hScale
    const pts = curve([baseP, add(baseP, mul(trunkDir, tH * 0.5)), add(baseP, mul(trunkDir, tH))], ctx.k(12, 6))
    const tr = stalk(ctx, m, pts, r0 * hScale, r0 * 0.78 * hScale, { f0: fBase, f1: fBase + 0.18, ph0: ph, sides: 10, ribs: 5, flare: fBase ? 0 : 0.5 })
    const nL = plan === 'sprouting' ? 6 : 5
    for (let i = 0; i < nL; i++) {
      const t = mix(0.24, 0.72, i / Math.max(1, nL - 1)), nd = tr.at(t), la = a0 + i * GOLDEN + ph * 6
      const ld = norm([Math.cos(la) * 0.9, 0.22, Math.sin(la) * 0.9]), Ll = H * rng.range(0.32, 0.48) * hScale
      veinedLeaf(ctx, m, leafFrame(nd.p, ld), Ll, Ll * 0.48, {
        shape: 'paddle', serr: 0.06, cup: 0.22, ruffle: 0.22, droop: 0.48, veins: 7, glowVein: 0.3, gloss: 0.65, tone: -0.08, nu: 7, nv: 9, seed: i * 5 + ph * 10,
      })
    }
    const nB = plan === 'sprouting' ? rng.int(7, 9) : Math.round(clamp(g.arms ?? 7, 5, 8))
    for (let i = 0; i < nB; i++) {
      const t = plan === 'sprouting' ? mix(0.55, 1, i / (nB - 1)) : mix(0.74, 1, i / (nB - 1))
      const nd = tr.at(t), center = i === nB - 1 && plan !== 'sprouting'
      const a = a0 + i * GOLDEN + ph * 8
      const tilt = center ? 0.08 : mix(0.32, plan === 'sprouting' ? 0.9 : 0.64, g.spread) * rng.range(0.8, 1.12)
      const bd = norm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)])
      const bl = H * (plan === 'sprouting' ? rng.range(0.26, 0.48) : mix(0.3, 0.22, i / nB)) * hScale
      const bTop = mad(nd.p, bd, bl), mid = add(lerp(nd.p, bTop, 0.52), [0, bl * 0.14, 0])
      const br = stalk(ctx, m, curve([nd.p, mid, bTop], ctx.k(10, 5)), nd.r * 0.54, nd.r * 0.34, { f0: nd.flex, f1: nd.flex + 0.2, ph0: nd.phase, sides: 7, flare: 0 })
      const flR = H * (plan === 'sprouting' ? rng.range(0.088, 0.125) : rng.range(0.145, 0.19)) * hScale * (g.tipSize ?? 1)
      brocFloret(ctx, m, br.tip, br.dir, flR, { depth: 1, seed: a0 + i * 3.1, bloom: plan === 'sprouting' ? 0.38 : 0.16 })
    }
  }

  if (plan === 'twin') {
    const forkH = H * 0.18, tr0 = stalk(ctx, m, [[0, 0, 0], [0, forkH * 0.5, 0], [0, forkH, 0]], r0 * 1.25, r0 * 1.05, { f0: 0, f1: 0.08, ph0: 0.1, sides: 10, flare: 0.55 })
    growHead(tr0.tip, norm([Math.cos(a0) * 0.36, 1, Math.sin(a0) * 0.36]), 0.92, tr0.f1, 0.1)
    growHead(tr0.tip, norm([-Math.cos(a0) * 0.44, 1, -Math.sin(a0) * 0.44]), 0.72, tr0.f1, 0.1)
  } else {
    growHead([0, 0, 0], norm([Math.cos(a0) * 0.08, 1, Math.sin(a0) * 0.08]), 1.0, 0, 0.1)
  }
  unifyMotion(m, 0, H, { maxFlex: 0.3, maxAmp: 0.06, ph: 0.15 })
}

// ---- 14. CAULIFLOWER (vegcauliflower) — Luminous opalescent fractal curds ----

/** One recursive opalescent cauliflower curd lobe with strictly pole-safe outward normals! */
function curdLobe(ctx, m, c, dir, R, { level = 1, seed = 0 } = {}) {
  const { pal, lit } = ctx, f = frame(c, dir)
  m.at(f, 1)
  surface(m, ctx.k(level ? 12 : 9, 6), ctx.k(level ? 8 : 6, 4), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const bump = 1 + 0.11 * Math.sin(a * 5 + seed) * Math.sin(b * 4 + seed) * sb * sb
    return [Math.cos(a) * sb * R * bump, (0.2 - Math.cos(b) * 0.78) * R * bump, Math.sin(a) * sb * R * bump]
  }, {
    loop: true, paint: (u, v, p) => {
      const crev = smooth(0.5, -0.5, Math.sin(u * TAU * 5 + seed) * Math.sin(v * Math.PI * 4 + seed)) * Math.sin(v * Math.PI)
      const opal = mixc(pal.tip, pal.rim, 0.35 + 0.45 * (1 - v))
      const col = mixc(opal, pal.discAt(0.42), crev * 0.52)
      m.skin(0.76, 0.86, 0.65)
        .ink(ctx.mark(col, m.world(p), v), 0.62 + 0.38 * v - crev * 0.2)
        .glow(crev > 0.4 ? pal.glow : pal.glow2, clamp(crev * 0.88 + 0.14) * lit)
    },
  })
  if (level > 0) {
    const k = Math.max(5, ctx.count(7))
    for (let i = 0; i < k; i++) {
      const q = Math.sqrt((i + 0.5) / k), a = i * GOLDEN + seed, el = (1 - q) * Math.PI * 0.44 + 0.12
      const d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]
      const p = [d[0] * R * 0.54, (0.2 + d[1] * 0.5) * R, d[2] * R * 0.54]
      curdLobe(ctx, m, toWorld(f, p), dirToWorld(f, d), R * mix(0.5, 0.38, q), { level: level - 1, seed: seed + i * 2.3 })
      m.at(f, 1)
    }
  }
  m.at()
}

function cauliHead(ctx, m, f, R, H, { kind = 'classic', spread = 0.6, seed = 0, stalkR = R * 0.24 } = {}) {
  const { pal, lit } = ctx
  outerWrapper(ctx, m, f.o, R * (kind === 'fractal' ? 0.92 : 0.98), H, { n: kind === 'classic' ? 9 : 8, spread, seed, stalkR })
  if (kind === 'fractal') {
    fractalTurret(ctx, m, f, R * 0.98, R * 1.54, { level: 1, nSub: 26, opal: true, seed })
    return
  }
  // Solid fleshy central curd core dome uniting stalk tip and ALL primary/tiered curd lobes (zero floating!).
  const coreTall = kind === 'tiered' ? 0.56 : 0.46
  m.at(f, 1)
  surface(m, ctx.k(16, 8), ctx.k(12, 6), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    return [Math.cos(a) * sb * R * 0.66, R * (coreTall - 0.08) - Math.cos(b) * R * coreTall, Math.sin(a) * sb * R * 0.66]
  }, {
    loop: true, paint: (u, v) => m.skin(0.75, 0.82, 0.52).ink(pal.rim, 0.55 + 0.45 * v).glow(pal.glow, 0.45 * lit),
  })
  const tiers = kind === 'tiered' ? 2 : 1
  for (let t = 0; t < tiers; t++) {
    const sc = t ? 0.64 : 1.0, yOff = t ? R * 0.5 : R * 0.12
    const nLobes = t ? 7 : Math.max(9, ctx.count(13))
    for (let i = 0; i < nLobes; i++) {
      const q = Math.sqrt((i + 0.5) / nLobes), a = i * GOLDEN + seed + t * 2, el = (1 - q) * Math.PI * 0.45 + 0.12
      const d = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]
      const p = [d[0] * R * 0.48 * sc, yOff + d[1] * R * 0.36 * sc, d[2] * R * 0.48 * sc]
      curdLobe(ctx, m, toWorld(f, p), dirToWorld(f, d), R * mix(0.46, 0.36, q) * sc, { level: 1, seed: seed + i * 3.1 + t * 9 })
      m.at(f, 1)
    }
  }
  m.at()
}

export function vegcauliflower(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ classic: 3, fractal: 2.8, tiered: 2.2, trio: 2 }))
  const a0 = rng.range(0, TAU)

  if (plan === 'trio') {
    for (let i = 0; i < 3; i++) {
      const a = a0 + i * 2.15, sc = i ? rng.range(0.58, 0.74) : 1.0
      const d = i ? H * 0.58 : 0
      const base = [Math.cos(a) * d, 0, Math.sin(a) * d], R = H * 0.44 * sc * (g.tipSize ?? 1), sh = H * 0.08 * sc
      const st = stalk(ctx, m, [base, [base[0], sh * 0.5, base[2]], [base[0], sh, base[2]]], R * 0.24, R * 0.36, { f0: 0, f1: 0.04, ph0: 0.15, sides: 9, flare: 0.35 })
      cauliHead(ctx, m, frame(st.tip, UP), R, H * sc, { kind: i === 0 ? 'classic' : 'fractal', spread: g.spread, seed: a0 + i * 4, stalkR: st.r1 })
    }
  } else {
    const sh = H * 0.085, R = H * 0.48 * (g.tipSize ?? 1)
    const st = stalk(ctx, m, [[0, 0, 0], [0, sh * 0.5, 0], [0, sh, 0]], R * 0.24, R * 0.36, { f0: 0, f1: 0.05, ph0: 0.15, sides: 10, flare: 0.35 })
    cauliHead(ctx, m, frame(st.tip, UP), R, H, { kind: plan, spread: g.spread, seed: a0, stalkR: st.r1 })
  }
  unifyMotion(m, 0, H, { maxFlex: 0.24, maxAmp: 0.055, ph: 0.15 })
}

// ---- 15. ARTICHOKE (vegartichoke) — Armored bract globes & electric silk plumes ----

/** Iconic shingled pinecone-armored artichoke globe dressed cleanly down to the stalk collar, bursting into glowing silk plumes. */
function artichokeGlobe(ctx, m, f, R, { open = 0.35, nBracts = 40, seed = 0 } = {}) {
  const { pal, lit } = ctx
  m.at(f, 1)
  // Plump fleshy artichoke receptacle ("heart") seated flush on the flared stalk collar (y = -0.07*R..0.97*R).
  const heartRx = 0.56 * R, heartRy = 0.52 * R, heartCy = 0.45 * R
  const surfR = y => Math.sqrt(Math.max(0.06, 1 - clamp((y - heartCy) / heartRy, -0.96, 0.96) ** 2)) * heartRx
  surface(m, ctx.k(18, 8), ctx.k(14, 6), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    return [Math.cos(a) * sb * heartRx, heartCy - Math.cos(b) * heartRy, Math.sin(a) * sb * heartRx]
  }, {
    loop: true, paint: (u, v) => m.skin(0.5, 0.65).ink(pal.stemAt(clamp(0.18 + v * 0.48)), 0.5 + 0.5 * v).glow(pal.glow, smooth(0.65, 1, v) * 0.65 * lit),
  })
  // Layered Fibonacci armor-bracts starting RIGHT ON the receptacle surface from collar to crown (no bare ball, zero floating!).
  const n = Math.max(22, ctx.count(nBracts))
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1), a = i * GOLDEN + seed
    const y0 = R * mix(0.01, 0.82, t ** 0.92)
    // Anchor v = 0 right on the receptacle shell (0.96 * surfR) so every bract hugs tightly with zero vertex gap!
    const rBase = surfR(y0) * 0.96
    const flare = mix(0.26 + open * 0.28, 0.04 + open * 0.52, t ** 0.85)
    const bl = R * mix(0.74, 0.58, t), bw = R * mix(0.46, 0.24, t)
    surface(m, 5, 7, (u, v) => {
      const s = (u - 0.5) * 2, ax = Math.abs(s)
      // Broad fleshy spoon-shaped artichoke scale tapering cleanly to a glowing tipped point at v = 1.
      const w = bw * (1 - v ** 2.1) * (0.58 + 0.48 * Math.sin(Math.PI * Math.min(1, 0.14 + v * 0.86)))
      const belly = Math.sin(v * Math.PI * 0.76) * R * 0.18 * (1 - t * 0.35)
      const tipOut = v * v * (0.06 + open * 0.38) * R
      const rad = rBase + v * bl * Math.sin(flare) + belly + tipOut - (1 - ax * ax) * w * 0.24 * smooth(0, 0.25, v)
      const y = y0 + v * bl * Math.cos(flare)
      const ang = a + s * (w / Math.max(rad, R * 0.22)) * 0.88
      return [Math.cos(ang) * rad, y, Math.sin(ang) * rad]
    }, {
      thin: true, paint: (u, v, p) => {
        const ax = Math.abs(u - 0.5) * 2
        const edge = smooth(0.68, 1, ax), tip = smooth(0.76, 1, v), seam = (1 - v) * 0.48
        const base = mixc(pal.leafAt(clamp(0.1 + t * 0.32 + v * 0.24)), pal.backAt(clamp(0.28 + t * 0.42)), v * 0.58)
        const col = mixc(base, pal.rim, Math.max(edge * 0.52, tip * 0.88))
        m.root(p, UP, false).skin(0.42 + tip * 0.35, 0.72, 0.24 + edge * 0.22)
          .ink(ctx.mark(col, m.world(p), t), 0.52 + 0.48 * v)
          .glow(tip > 0.4 ? pal.glow2 : pal.glow, clamp(tip * 0.95 + edge * 0.34 + seam * 0.38) * lit)
      },
    })
  }
  // Blazing electric thistle silk plume erupting out of a solid floral cushion cap (5-point tubes rooted ON the cap -> 0 floats!).
  if (open > 0.16) {
    surface(m, ctx.k(14, 7), ctx.k(8, 4), (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      return [Math.cos(a) * sb * R * 0.42, R * 0.82 - Math.cos(b) * R * 0.18, Math.sin(a) * sb * R * 0.42]
    }, {
      loop: true, paint: (u, v) => m.skin(0.8, 0.85).ink(pal.discAt(0.4 + v * 0.5)).glow(pal.glow, (0.4 + 0.5 * v) * lit),
    })
    const nFil = Math.max(16, ctx.count(Math.round(28 + open * 34)))
    const pLen = R * mix(0.38, 1.15, open)
    for (let i = 0; i < nFil; i++) {
      const q = Math.sqrt((i + 0.5) / nFil), a = i * GOLDEN + seed * 2
      const rStart = R * 0.34 * q, spread = q * mix(0.28, 0.88, open)
      const yCap = R * (0.82 + Math.sqrt(Math.max(0.04, 1 - (rStart / (R * 0.42)) ** 2)) * 0.16)
      const p0 = [Math.cos(a) * rStart, yCap - R * 0.02, Math.sin(a) * rStart]
      const p1 = [Math.cos(a) * (rStart + pLen * spread * 0.15), yCap + pLen * 0.25, Math.sin(a) * (rStart + pLen * spread * 0.15)]
      const p2 = [Math.cos(a) * (rStart + pLen * spread * 0.52), yCap + pLen * 0.65, Math.sin(a) * (rStart + pLen * spread * 0.52)]
      const p3 = [Math.cos(a) * (rStart + pLen * spread), yCap + pLen * (1.02 - q * 0.22), Math.sin(a) * (rStart + pLen * spread)]
      sealedTube(m, [p0, p1, p2, p3], {
        sides: 3, cap: 'point', radius: s => R * 0.022 * (1.1 - s * 0.65),
        paint: s => m.skin(0.85, 0.85, 0.2).ink(pal.discAt(clamp(0.35 + s * 0.65))).glow(s > 0.5 ? pal.glow2 : pal.glow, (0.45 + 0.55 * s) * lit),
      })
    }
  }
  m.at()
}

export function vegartichoke(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ candelabra: 3.2, bud: 2.5, clump: 2.5, bloom: 2.3 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.032, 0.022, 0.048)

  // Solid basal crown collar uniting all stalks and saw-lobed basal thistle leaves at the ground (zero floating!).
  stalk(ctx, m, [[0, 0, 0], [0, H * 0.03, 0], [0, H * 0.06, 0]], r0 * 1.5, r0 * 1.15, { f0: 0, f1: 0, ph0: 0.1, sides: 10, flare: 0.35 })

  // Dramatic basal rosette of deeply saw-lobed (pinnatifid) arching thistle-artichoke leaves anchored right on the collar rim.
  const nBasal = plan === 'bud' || plan === 'bloom' ? 7 : rng.int(6, 9)
  for (let i = 0; i < nBasal; i++) {
    const a = a0 + i / nBasal * TAU + rng.range(-0.18, 0.18)
    const ld = norm([Math.cos(a) * 0.88, 0.52, Math.sin(a) * 0.88]), Ll = H * rng.range(0.38, 0.58)
    const base = [Math.cos(a) * r0 * 1.05, H * 0.026, Math.sin(a) * r0 * 1.05]
    veinedLeaf(ctx, m, leafFrame(base, ld), Ll, Ll * 0.38, {
      shape: 'lance', lobes: 5, lobeDepth: 0.58, serr: 0.12, cup: 0.22, droop: 0.44, veins: 9, glowVein: 0.36, glowEdge: 0.25, gloss: 0.45, pearl: 0.12, tone: -0.05, stalkLen: -0.06, nu: 8, nv: 13, seed: i * 4,
    })
  }

  // Natural artichoke stalk flaring gracefully UP into the receptacle base (no pinched neck!).
  const flaredRadius = (rStart, rMid, rTop) => t => mix(rStart, rMid, t) * (1 + 0.48 * Math.exp(-t * 14)) * (1 + smooth(0.84, 1, t) * (rTop / Math.max(1e-4, rMid) - 1))

  if (plan === 'bud' || plan === 'bloom') {
    const isOpen = plan === 'bloom'
    const sh = H * (isOpen ? 0.58 : 0.7), R = H * (isOpen ? 0.34 : 0.3) * (g.tipSize ?? 1)
    const st = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.04, sh * 0.5, Math.sin(a0) * H * 0.04], [Math.cos(a0) * H * 0.06, sh, Math.sin(a0) * H * 0.06]], ctx.k(16, 7)),
      r0 * 1.15, r0 * 1.45, {
        f0: 0, f1: 0.24, ph0: 0.15, sides: 10, ribs: 8, flare: 0,
        radius: flaredRadius(r0 * 1.15, r0 * 0.85, Math.max(r0 * 1.4, R * 0.28)),
        glow: t => [pal.glow, 0.22 * t],
      })
    artichokeGlobe(ctx, m, frame(mad(st.tip, st.dir, -H * 0.008), st.dir), R, {
      open: isOpen ? rng.range(0.76, 1.0) : rng.range(0.06, 0.32), nBracts: 44, seed: a0,
    })
  } else if (plan === 'clump') {
    const k = rng.int(3, 4)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.2, 0.2), sc = i === 0 ? 1.0 : rng.range(0.68, 0.88)
      const sh = H * 0.7 * sc, sp = H * mix(0.14, 0.3, g.spread) * (i ? 1 : 0.24), R = H * 0.23 * sc * (g.tipSize ?? 1)
      const pts = curve([[Math.cos(a) * r0 * 0.4, 0, Math.sin(a) * r0 * 0.4], [Math.cos(a) * sp * 0.6, sh * 0.5, Math.sin(a) * sp * 0.6], [Math.cos(a) * sp, sh, Math.sin(a) * sp]], ctx.k(14, 6))
      const st = stalk(ctx, m, pts, r0 * sc, r0 * 1.1 * sc, {
        f0: 0, f1: 0.28 * sc, ph0: 0.15, sides: 9, ribs: 7, flare: 0,
        radius: flaredRadius(r0 * sc, r0 * 0.7 * sc, Math.max(r0 * sc, R * 0.28)),
      })
      artichokeGlobe(ctx, m, frame(mad(st.tip, st.dir, -H * 0.008), st.dir), R, { open: i === 0 ? rng.range(0.55, 0.85) : rng.range(0.05, 0.32), nBracts: 36, seed: a0 + i * 3 })
    }
  } else {
    const sh = H * 0.72, R0 = H * 0.26 * (g.tipSize ?? 1)
    const st = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.03, sh * 0.5, Math.sin(a0) * H * 0.03], [Math.cos(a0) * H * 0.05, sh, Math.sin(a0) * H * 0.05]], ctx.k(16, 7)),
      r0 * 1.15, r0 * 1.4, {
        f0: 0, f1: 0.26, ph0: 0.15, sides: 10, ribs: 8, flare: 0,
        radius: flaredRadius(r0 * 1.15, r0 * 0.82, Math.max(r0 * 1.35, R0 * 0.28)),
        glow: t => [pal.glow, 0.22 * t],
      })
    artichokeGlobe(ctx, m, frame(mad(st.tip, st.dir, -H * 0.008), st.dir), R0, { open: rng.range(0.45, 0.84), nBracts: 42, seed: a0 })
    const nArms = Math.round(clamp(g.arms ?? 3, 2, 4))
    for (let i = 0; i < nArms; i++) {
      const t = mix(0.42, 0.72, i / Math.max(1, nArms - 1)), nd = st.at(t)
      const ba = a0 + i / nArms * TAU + 0.5, sp = H * mix(0.2, 0.34, g.spread), bh = H * rng.range(0.18, 0.3)
      const top = [nd.p[0] + Math.cos(ba) * sp, nd.p[1] + bh, nd.p[2] + Math.sin(ba) * sp]
      const mid = [nd.p[0] + Math.cos(ba) * sp * 0.72, nd.p[1] + bh * 0.32, nd.p[2] + Math.sin(ba) * sp * 0.72]
      const Rside = H * rng.range(0.15, 0.19) * (g.tipSize ?? 1)
      const armS = stalk(ctx, m, curve([nd.p, mid, top], ctx.k(12, 5)), nd.r * 0.68, Rside * 0.28, {
        f0: nd.flex, f1: nd.flex + 0.15, ph0: 0.15, sides: 8, ribs: 6, flare: 0,
        radius: flaredRadius(nd.r * 0.68, nd.r * 0.52, Math.max(nd.r * 0.72, Rside * 0.28)),
      })
      artichokeGlobe(ctx, m, frame(mad(armS.tip, armS.dir, -H * 0.006), armS.dir), Rside, { open: rng.range(0.05, 0.28), nBracts: 30, seed: a0 + i * 5 })
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.28, maxAmp: 0.055, ph: 0.15 })
}
