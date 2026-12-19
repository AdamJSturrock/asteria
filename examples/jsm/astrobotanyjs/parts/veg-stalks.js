// Shoot, stalk, rib and maize vegetable families:
// asparagus, leek, celery, corn.
import { add, clamp, cross, curve, dist, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, turned } from '../core/shapes.js'
import { cleanPath, compoundLeaf, hash2, mixc, ROOTED_BALL, ROOTED_DROP, seal, sealedTube, stalk, starFlower, tint, unifyMotion, UP } from './veg.js'

// ---- 16. ASPARAGUS (vegasparagus) — Shingled lance-spears & luminous fern plumes ----

/** Tight overlapping triangular bract scale hugging an asparagus shaft or lance-tip. */
function spearScale(ctx, m, o, dir, out, w, L, { tipGlow = 0.65, lift = 0.24, tone = 0 } = {}) {
  const { pal, lit } = ctx
  const y = norm(dir), side = len(cross(y, out)) > 1e-4 ? norm(cross(y, out)) : perp(y), rad = norm(cross(side, y))
  surface(m, 4, 5, (u, v) => {
    const s = (u - 0.5) * 2
    const ww = w * (1 - v) ** 0.9 * (0.58 + 0.5 * Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.8)))
    const liftOff = (-0.08 + v ** 1.18 * (lift + 0.18)) * L * 0.45
    const hug = -s * s * w * 0.26
    return add(o, add(mul(y, v * L), add(mul(side, s * ww), mul(rad, liftOff + hug))))
  }, {
    thin: true, paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2
      const under = (1 - v) * 0.78, rim = smooth(0.55, 1, Math.max(ax, v))
      const col = mixc(tint(pal.stemAt(clamp(0.16 + tone + v * 0.36)), 0.72), pal.discAt(0.78), rim * 0.68)
      m.root(p, UP, false).skin(0.62, 0.82, 0.24).ink(col, 0.44 + 0.56 * v).glow(v > 0.62 ? pal.glow2 : pal.glow, clamp(under * 0.62 + rim * tipGlow) * lit)
    },
  })
}

/** Iconic tight conical asparagus spearhead built of 18-26 overlapping triangular bract scales. */
function spearHead(ctx, m, base, dir, L, R, seed = 0) {
  const { pal, lit } = ctx, f = frame(base, dir)
  m.at(f, 1)
  surface(m, ctx.k(12, 6), ctx.k(10, 5), (u, v) => {
    const a = u * TAU, r = R * Math.sqrt(smooth(0, 0.08, v)) * (1 - v) ** 0.72
    return [Math.cos(a) * r, v * L * 0.96, Math.sin(a) * r]
  }, {
    loop: true, paint: (u, v) => m.skin(0.75, 0.9, 0.25).ink(pal.discAt(clamp(0.35 + v * 0.6))).glow(v > 0.55 ? pal.glow2 : pal.glow, (0.45 + 0.55 * v) * lit),
  })
  m.at()
  const n = Math.max(14, ctx.count(24))
  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1), a = i * GOLDEN + seed
    const out = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))))
    const rad = R * (1 - t * 0.85) * 0.62
    const pos = add(mad(base, f.y, t * L * 0.84), mul(out, rad))
    const sL = L * mix(0.38, 0.22, t), sW = R * mix(0.78, 0.34, t)
    spearScale(ctx, m, pos, f.y, out, sW, sL, { tipGlow: 0.74 + t * 0.26, lift: mix(0.34, 0.16, t), tone: t * 0.2 })
  }
}

/** Airy feathery asparagus fern plume studded with tiny glowing ruby berries (all tubes & needles sealed!). */
function fernPlume(ctx, m, base, dir, L, seed = 0) {
  const { rng, pal, lit } = ctx, N = ctx.k(10, 5), pts = []
  let p = base, e = norm(dir)
  for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, e, L / N); e = norm(add(e, [0, -0.55 / N * (i / N), 0])) }
  const fs = frames(cleanPath(pts))
  sealedTube(m, fs, { sides: 4, cap: 'point', radius: t => L * 0.015 * (1 - t * 0.7), paint: t => m.skin(0.55, 0.6).ink(pal.leafAt(0.35 + t * 0.5)).glow(pal.glow, t * 0.35 * lit) })
  const nWhorls = Math.max(4, ctx.k(7, 4))
  for (let i = 1; i <= nWhorls; i++) {
    const t = i / (nWhorls + 0.5), fr = fs[Math.round(t * N)], subL = L * 0.42 * (1.1 - t * 0.55)
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * TAU + i * 0.9 + seed
      const d = norm(add(add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a))), mul(fr.y, 0.65)))
      // Start profile at [0, -0.4] so every needle is closed and deeply rooted in the plume stem.
      turned(m, fr.o, d, subL * 0.04, [[0, -0.4], [0.6, 0], [0.4, 10], [0, 25]], {
        sides: 3, paint: v => m.skin(0.75, 0.5).ink(pal.leafAt(0.45 + v * 0.45)).glow(pal.glow, v * 0.45 * lit),
      })
    }
    if (i % 2 === 1 && rng.chance(0.65)) {
      const ba = i * GOLDEN + seed, bd = norm([Math.cos(ba) * 0.5, -0.85, Math.sin(ba) * 0.5])
      const bp = mad(fr.o, bd, L * 0.06)
      sealedTube(m, [fr.o, bp], { sides: 3, radius: () => L * 0.005, paint: () => m.skin(0.5, 0.5).ink(pal.threadAt(0.5)).glow() })
      turned(m, bp, bd, L * 0.036, ROOTED_BALL, { sides: 6, paint: v => m.skin(0.75, 0.95, 0.2).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit) })
    }
  }
}

export function vegasparagus(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cluster: 3, ferning: 2.8, spiral: 2.2, row: 2 }))
  const a0 = rng.range(0, TAU), n = Math.round(clamp(g.arms ?? 10, 6, 15))
  const r0 = H * clamp(g.girth ?? 0.022, 0.014, 0.032), gap = H * mix(0.14, 0.3, g.spread)

  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN
    let base, leanDir, hFrac
    if (plan === 'row') {
      const x = ((i / Math.max(1, n - 1)) - 0.5) * gap * 3.4, z = rng.range(-0.35, 0.35) * gap
      base = [x, 0, z]; leanDir = [Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14]; hFrac = rng.range(0.32, 1.04)
    } else if (plan === 'spiral') {
      const r = gap * q * 0.95, tang = a + 1.05
      base = [Math.cos(a) * r, 0, Math.sin(a) * r]; leanDir = [Math.cos(tang) * (0.15 + q * 0.35), 0, Math.sin(tang) * (0.15 + q * 0.35)]
      hFrac = mix(1.04, 0.34, q * 0.85) * rng.range(0.88, 1.08)
    } else {
      const r = gap * q * 0.85
      base = [Math.cos(a) * r, 0, Math.sin(a) * r]; leanDir = [Math.cos(a) * q * mix(0.12, 0.32, g.spread), 0, Math.sin(a) * q * mix(0.12, 0.32, g.spread)]
      hFrac = i < 2 ? rng.range(0.88, 1.05) : rng.range(0.28, 0.92) * (1.08 - q * 0.25)
    }
    const isFern = plan === 'ferning' && i < Math.max(2, Math.round(n * 0.28))
    const sh = H * (isFern ? rng.range(0.92, 1.1) : hFrac), sr = r0 * rng.range(0.75, 1.18) * (isFern ? 0.82 : 1)
    const pts = curve([
      base,
      add(base, [leanDir[0] * sh * 0.32, sh * 0.45, leanDir[2] * sh * 0.32]),
      add(base, [leanDir[0] * sh * 0.88, sh * (isFern ? 0.98 : 0.84), leanDir[2] * sh * 0.88]),
    ], ctx.k(14, 6))
    const st = stalk(ctx, m, pts, sr * 1.12, sr * (isFern ? 0.35 : 0.78), {
      f0: 0, f1: 0.36 * clamp(sh / H), ph0: 0.15, sides: 8, flare: 0.22,
      color: t => mixc(pal.stemAt(clamp(0.15 + t * 0.65)), pal.leafAt(0.45), smooth(0.15, 0.75, t) * 0.65),
      glow: t => [pal.glow, smooth(0.55, 1, t) * 0.45],
    })
    const nSc = Math.max(3, Math.round(sh / (sr * 6.4)))
    for (let j = 1; j <= nSc; j++) {
      const t = mix(0.16, isFern ? 0.45 : 0.88, j / (nSc + 0.5)), nd = st.at(t)
      const sa = a + j * GOLDEN, out = norm(add(mul(nd.x, Math.cos(sa)), mul(nd.z, Math.sin(sa))))
      const scBase = mad(nd.p, out, nd.r * 0.72), sL = nd.r * 3.4
      spearScale(ctx, m, scBase, nd.d, out, nd.r * 1.05, sL, { tipGlow: 0.64, lift: 0.26, tone: t * 0.15 })
    }
    if (isFern) {
      const nPl = rng.int(5, 8)
      for (let j = 0; j < nPl; j++) {
        const t = mix(0.48, 0.98, j / (nPl - 1)), nd = st.at(t), pa = a + j * GOLDEN
        const pd = norm([Math.cos(pa) * 0.85, 0.45 + (1 - t) * 0.2, Math.sin(pa) * 0.85])
        const pL = H * mix(0.28, 0.12, j / (nPl - 1)) * rng.range(0.85, 1.15)
        fernPlume(ctx, m, nd.p, pd, pL, i * 7 + j * 3)
      }
    } else {
      const hL = Math.max(sr * 5.8, sh * 0.22) * (g.tipSize ?? 1)
      spearHead(ctx, m, mad(st.tip, st.dir, -sr * 0.45), st.dir, hL, st.r1 * 1.28, a0 + i * 2.1)
    }
  }
  unifyMotion(m, 0, H, { maxFlex: 0.38, maxAmp: 0.068, ph: 0.16 })
}

// ---- 17. LEEK (vegleek) — Pearlescent cylindrical shanks & crisp V-folded 2-ranked fans ----

/** One stately alien leek: glowing pearlescent cylindrical shank opening cleanly into a flat V-folded 2-ranked leaf fan. */
function oneLeek(ctx, m, base, axis, H, R, fanAngle, { bloom = false, seed = 0 } = {}) {
  const { rng, pal, lit } = ctx
  const shankH = H * rng.range(0.42, 0.54), topP = mad(base, axis, shankH)
  const st = stalk(ctx, m, [base, mad(base, axis, shankH * 0.5), topP], R * 1.18, R * 0.96, {
    f0: 0, f1: 0.14, ph0: 0.15, sides: 14, flare: 0.18,
    radius: t => R * (1 + 0.18 * Math.exp(-t * 10)) * (1 + 0.025 * Math.sin(t * 28)),
    skin: [0.76, 0.82, 0.45],
    color: t => mixc(mixc(pal.tip, pal.rim, 0.4), pal.leafAt(0.28), smooth(0.58, 1, t)),
    glow: t => {
      const band = Math.abs(Math.sin(t * 16 + seed)) ** 10
      return [t < 0.6 ? pal.glow2 : pal.glow, clamp((1 - t) * 0.35 + band * 0.55)]
    },
  })
  const fanX = [Math.cos(fanAngle), 0, Math.sin(fanAngle)], fanZ = [-fanX[2], 0, fanX[0]]
  const pairs = rng.int(4, 6)
  for (let p = 0; p < pairs; p++) {
    const q = p / Math.max(1, pairs - 1), tJoin = mix(0.68, 0.99, q), nd = st.at(tJoin)
    for (const s of [-1, 1]) {
      const spread = mix(0.76, 0.16, q) * s
      const d = norm(add(mul(axis, 1), mul(fanX, spread * 1.18)))
      const Ll = H * mix(0.56, 0.68, 1 - q * 0.34) * rng.range(0.9, 1.08), W = R * mix(2.4, 1.55, q)
      const N = ctx.k(15, 6), pts = []; let pt = nd.p, e = d
      const droop = mix(2.35, 0.78, q)
      for (let j = 0; j <= N; j++) {
        pts.push(pt); pt = mad(pt, e, Ll / N)
        e = norm(add(e, add(mul(fanX, s * droop * 0.32 / N), [0, -droop * 1.85 / N * (j / N), 0])))
      }
      const fs = frames(cleanPath(pts))
      surface(m, 6, N, (u, v) => {
        const fr = fs[Math.round(v * N)], x = (u - 0.5) * 2, ax = Math.abs(x)
        const w = W * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.5) * (1 - smooth(0.58, 1, v) * 0.94)
        const fold = cross(fanZ, fr.y)
        return add(fr.o, add(mul(fanZ, x * w * 0.5), mul(norm(fold), (ax - 0.4) * w * 0.42 * s)))
      }, {
        thin: true, paint: (u, v, wp) => {
          const ax = Math.abs(u - 0.5) * 2, keel = 1 - smooth(0, 0.18, ax), edge = smooth(0.76, 1, ax)
          const c = mixc(mixc(pal.tip, pal.leafAt(clamp(0.2 + v * 0.55)), smooth(0, 0.25, v)), pal.rim, Math.max(keel, edge) * 0.5)
          m.root(wp, UP, false).skin(0.72, 0.65, 0.15).ink(ctx.mark(c, wp, v), 0.55 + 0.45 * v)
            .glow(edge > 0.4 ? pal.glow2 : pal.glow, clamp(keel * 0.58 + edge * 0.52) * lit)
        },
      })
    }
  }
  if (bloom) {
    const bh = H * 0.88, bTop = mad(st.tip, norm(add(axis, mul(fanZ, 0.08))), bh)
    const sc = stalk(ctx, m, [st.tip, lerp(st.tip, bTop, 0.5), bTop], R * 0.42, R * 0.26, { f0: st.f1, f1: 0.46, ph0: 0.15, sides: 8, flare: 0, glow: t => [pal.glow, 0.35 * t] })
    const uR = H * 0.14, nf = Math.max(24, ctx.count(50))
    turned(m, mad(sc.tip, sc.dir, -uR * 0.1), sc.dir, uR * 0.18, PROFILES.ball, { sides: 7, paint: () => m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.85 * lit) })
    for (let i = 0; i < nf; i++) {
      const y = 1 - (i + 0.5) / nf * 1.85, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + seed
      const dd = [Math.cos(a) * r, y, Math.sin(a) * r], fp = mad(sc.tip, dd, uR * 0.88)
      sealedTube(m, [sc.tip, fp], { sides: 3, cap: 'round', radius: () => H * 0.002, paint: t => m.skin(0.65, 0.7).ink(pal.threadAt(0.3 + t * 0.6)).glow(pal.glow, t * 0.4 * lit) })
      turned(m, fp, dd, uR * 0.09, [[0, -0.2], [0.3, 0], [1, 0.5], [0.6, 1.3], [0, 1.6]], { sides: 5, paint: v => m.skin(0.85, 0.92, 0.25).ink(pal.discAt(0.4 + v * 0.6)).glow(i % 2 ? pal.glow2 : pal.glow, (0.45 + 0.55 * v) * lit) })
    }
  }
}

export function vegleek(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ fan: 3, clump: 2.5, bloom: 2.3, giant: 2.2 }))
  const a0 = rng.range(0, TAU), r0 = H * clamp(g.girth ?? 0.036, 0.022, 0.055)
  const n = plan === 'giant' ? 3 : plan === 'clump' ? rng.int(5, 6) : rng.int(3, 5)
  const gap = H * mix(0.14, 0.25, g.spread)

  for (let i = 0; i < n; i++) {
    const sc = plan === 'giant' ? (i === 0 ? 1.18 : rng.range(0.62, 0.78)) : rng.range(0.76, 1.08)
    const a = a0 + i * GOLDEN, d = i === 0 && plan === 'giant' ? 0 : gap * Math.sqrt(i + 0.45) * (plan === 'clump' ? 0.7 : 0.92)
    const base = [Math.cos(a) * d, 0, Math.sin(a) * d]
    const lean = plan === 'clump' ? mix(0.05, 0.24, Math.sqrt(i / n)) : rng.range(0.02, 0.1)
    const axis = norm([Math.cos(a) * lean, 1, Math.sin(a) * lean])
    const fanA = plan === 'fan' ? a0 + i * 0.72 : a + Math.PI * 0.5 + rng.range(-0.3, 0.3)
    oneLeek(ctx, m, base, axis, H * sc, r0 * sc * (plan === 'giant' && i === 0 ? 1.35 : 1) * (g.tipSize ?? 1), fanA, {
      bloom: plan === 'bloom' && i < 2, seed: a0 + i * 3.1,
    })
  }
  unifyMotion(m, 0, H, { maxFlex: 0.36, maxAmp: 0.072, ph: 0.15 })
}

// ---- 18. CELERY (vegcelery) — Translucent C-section fluted ribs & lush toothed leafy crowns ----

/** Closed C-shaped crescent fluted celery rib stalk with strictly outward normals on both ribbed back and inner trough. */
function celeryStalk(ctx, m, pts, W, thick, outDir, { f0 = 0, f1 = 0.26, ph = 0, ribs = 7 } = {}) {
  const { pal, lit } = ctx
  const P = cleanPath(pts), fs = frames(P), N = P.length - 1, tri = m.solid.length
  const nu = ctx.k(24, 12), arc = 1.28
  m.at()
  surface(m, nu, N, (u, v) => {
    const j = Math.round(v * N), fr = fs[j], t = j / N
    const wS = W * (0.76 + 0.32 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85))) * (1 - t * 0.28)
    const thS = thick * (1.2 - t * 0.35)
    const back = norm(sub(outDir, mul(fr.y, outDir[0] * fr.y[0] + outDir[1] * fr.y[1] + outDir[2] * fr.y[2])))
    const side = norm(cross(back, fr.y))
    const outer = u <= 0.5, s = outer ? u * 2 : (1 - u) * 2, th = mix(-arc, arc, s)
    const edgePinch = Math.sin(s * Math.PI) ** 0.35
    const flute = outer ? 1 + 0.14 * Math.abs(Math.cos(s * ribs * Math.PI)) ** 2 * edgePinch : 1
    const rad = outer ? wS * 0.56 * flute : Math.max(0.001, wS * 0.56 - thS * edgePinch)
    const lx = Math.sin(th) * rad, lz = Math.cos(th) * rad - wS * 0.35
    return add(fr.o, add(mul(side, lx), mul(back, lz)))
  }, {
    loop: true,
    paint: (u, v, p) => {
      const j = Math.round(v * N), outer = u <= 0.5, s = outer ? u * 2 : (1 - u) * 2
      const ridge = outer ? Math.abs(Math.cos(s * ribs * Math.PI)) ** 6 : 0
      const str = !outer ? Math.abs(Math.sin(s * (ribs - 1) * Math.PI)) ** 10 : 0
      const fl = mix(f0, f1, v)
      const base = mixc(mixc(pal.tip, pal.leafAt(clamp(0.18 + v * 0.52)), smooth(0, 0.45, v)), pal.rim, ridge * 0.45 + str * 0.55)
      m.root(P[j], UP, false).bind(fl, ph).flex(0, v, ph)
        .skin(0.72, 0.85, 0.18)
        .ink(ctx.mark(base, p, v), 0.58 + 0.42 * v)
        .glow(str > 0.35 ? pal.glow2 : pal.glow, clamp(ridge * 0.45 + str * 0.92) * lit)
    },
  })
  seal(m, tri)
  return { tip: P[N], dir: fs[N].y, f1, ph }
}

function celeryHeart(ctx, m, center, H, spread, { nStalks = 12, ph0 = 0, seed = 0, bolted = false } = {}) {
  const { rng, pal } = ctx
  stalk(ctx, m, [center, add(center, [0, H * 0.05, 0]), add(center, [0, H * 0.09, 0])], H * 0.095, H * 0.075, { f0: 0, f1: 0, ph0, sides: 10, flare: 0.3, color: () => mixc(pal.tip, pal.leafAt(0.15), 0.35) })
  for (let i = 0; i < nStalks; i++) {
    const q = Math.sqrt((i + 0.5) / nStalks), a = i * GOLDEN + seed, out = [Math.cos(a), 0, Math.sin(a)]
    const rBase = H * 0.072 * q, h = H * mix(0.44, 0.92, q ** 0.72) * rng.range(0.88, 1.08)
    const flare = mix(0.05, 0.3 * mix(0.65, 1.32, spread), q ** 1.2)
    const waist = rBase * 0.65 + H * flare * 0.12, topR = rBase + H * flare
    const pts = curve([
      add(center, mul(out, rBase)),
      add(center, [out[0] * waist, h * 0.38, out[2] * waist]),
      add(center, [out[0] * mix(waist, topR, 0.5), h * 0.74, out[2] * mix(waist, topR, 0.5)]),
      add(center, [out[0] * topR, h, out[2] * topR]),
    ], ctx.k(16, 7))
    const W = H * mix(0.036, 0.064, q), th = W * 0.32
    const st = celeryStalk(ctx, m, pts, W, th, out, { f0: 0, f1: 0.28 * q + 0.06, ph: ph0, ribs: 7 })
    // Lush toothed diamond-lobed celery leaf spray bursting airily from every rib tip!
    const Ll = H * mix(0.22, 0.34, q) * rng.range(0.86, 1.15)
    const ld = norm(add(st.dir, mul(out, mix(0.42, 0.78, q))))
    compoundLeaf(ctx, m, st.tip, ld, Ll, {
      pairs: 3, leafW: 0.4, shape: 'diamond', serr: 0.24, glowVein: 0.44, droop: mix(0.32, 0.48, q), tiltDown: mix(0.38, 0.62, q), seed: seed + i * 5, r0: W * 0.18,
    })
  }
  if (bolted) {
    const bh = H * 1.18, st = stalk(ctx, m, curve([add(center, [0, H * 0.05, 0]), add(center, [0, bh * 0.55, 0]), add(center, [Math.cos(seed) * H * 0.06, bh, Math.sin(seed) * H * 0.06])], ctx.k(16, 7)),
      H * 0.024, H * 0.008, { f0: 0, f1: 0.42, ph0, sides: 8, ribs: 7, flare: 0.2, glow: t => [pal.glow, 0.35 * t] })
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU + seed, d = norm([Math.cos(a) * 0.65, 0.78, Math.sin(a) * 0.65]), L = H * 0.16, end = mad(st.tip, d, L)
      sealedTube(m, [st.tip, end], { sides: 4, radius: () => H * 0.004, paint: () => m.skin(0.5, 0.6).ink(pal.stemAt(0.7)).glow() })
      for (let j = 0; j < 5; j++) {
        const ba = j / 5 * TAU + k, fp = mad(end, norm([Math.cos(ba) * 0.6, 0.8, Math.sin(ba) * 0.6]), H * 0.045)
        sealedTube(m, [end, fp], { sides: 3, radius: () => H * 0.0022, paint: () => m.skin(0.6, 0.6).ink(pal.threadAt(0.5)).glow() })
        starFlower(ctx, m, frame(fp, UP), H * 0.034, { petals: 5, cup: 0.2, reflex: 0.1, glow: 0.9, cone: true, seed: k + j })
      }
    }
  }
}

export function vegcelery(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ bunch: 3, fountain: 2.6, double: 2.2, bolted: 2.2 }))
  const a0 = rng.range(0, TAU), n = Math.round(clamp(g.arms ?? 12, 8, 16))
  if (plan === 'double') {
    const off = H * 0.24
    celeryHeart(ctx, m, [Math.cos(a0) * off, 0, Math.sin(a0) * off], H, g.spread * 0.85, { nStalks: Math.round(n * 0.8), ph0: 0.15, seed: a0 })
    celeryHeart(ctx, m, [-Math.cos(a0) * off, 0, -Math.sin(a0) * off], H * 0.84, g.spread * 0.85, { nStalks: Math.round(n * 0.7), ph0: 0.15, seed: a0 + 2.2 })
  } else {
    celeryHeart(ctx, m, [0, 0, 0], H, plan === 'fountain' ? clamp(g.spread + 0.45, 0.75, 1.2) : g.spread * 0.75, {
      nStalks: plan === 'fountain' ? n + 2 : n, ph0: 0.15, seed: a0, bolted: plan === 'bolted',
    })
  }
  unifyMotion(m, 0, H, { maxFlex: 0.32, maxAmp: 0.062, ph: 0.15 })
}

// ---- 19. CORN (vegcorn) — Jewel-kernel glass-gem cobs, peeling husks, optic-fiber silk & prop-roots ----

/** Fat jewel-kernel alien corn cob with dazzling mosaic lit kernels, peeling husks & glowing optic-fiber silk. */
function prismCob(ctx, m, base, dir, L, R, { rows = 14, husks = 5, twist = 0.2, seed = 0 } = {}) {
  const { rng, pal, lit } = ctx, f = frame(base, dir)
  const rings = Math.max(10, Math.round(L / (TAU * R / rows) * 0.85))
  const nu = ctx.k(rows * 2, 16), nv = ctx.k(rings * 2, 16)
  const env = v => v === 0 || v === 1 ? 0 : Math.sin(Math.PI * clamp(0.04 + v * 0.96)) ** 0.35 * (1.06 - 0.32 * v)
  const cell = (u, v) => {
    const x = u * rows + v * twist * rows * 0.25, ci = Math.floor(x), cu = x - ci
    const y = v * rings + ((ci & 1) ? 0.5 : 0), ri = Math.floor(y), cv = y - ri
    return { ci: ((ci % rows) + rows) % rows, ri, bump: (Math.sin(Math.PI * clamp(cu)) * Math.sin(Math.PI * clamp(cv))) ** 0.45 }
  }
  m.at(f, 1)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, k = R * env(v) * (0.86 + 0.18 * cell(u, v).bump)
    return [Math.cos(a) * k, v * L, Math.sin(a) * k]
  }, {
    loop: true, paint: (u, v) => {
      const c = cell(u, v), h = hash2(c.ci + Math.round(seed * 7), c.ri + 13)
      const jewel = h > 0.62 ? 1 : h > 0.35 ? 0.52 : 0.12
      const col = h > 0.62 ? pal.nubAt(0.35 + h * 0.6) : h > 0.32 ? pal.discAt(0.2 + h * 0.7) : pal.backAt(0.12 + h * 0.5)
      m.skin(0.65 + jewel * 0.25, 0.98, 0.38 + jewel * 0.32)
        .ink(col.map(x => x * (0.38 + 0.62 * c.bump)), 0.55 + 0.45 * c.bump)
        .glow(h > 0.76 ? pal.glow2 : pal.glow, jewel * c.bump * 1.0 * lit)
    },
  })
  for (let i = 0; i < husks; i++) {
    const a0 = i / husks * TAU + seed, span = TAU / husks * 0.74
    const Lh = L * rng.range(0.7, 1.02), peel = R * rng.range(1.65, 2.75)
    surface(m, ctx.k(6, 3), ctx.k(14, 6), (u, v) => {
      const a = a0 + (u - 0.5) * span * (1 - v * 0.62)
      const open = peel * smooth(0.24, 1, v) ** 1.45
      const r = R * mix(0.16, Math.max(0.3, env(Math.min(v, 0.92))) * 1.06 + 0.04, smooth(0, 0.12, v)) + open
      return [Math.cos(a) * r, v * Lh - open * 0.32, Math.sin(a) * r]
    }, {
      thin: true, paint: (u, v, p) => {
        const vein = Math.abs(Math.sin(u * 16)) ** 10, edge = smooth(0.75, 1, Math.abs(u - 0.5) * 2)
        m.root(p, UP, false).skin(0.84, 0.48, 0.1).ink(pal.leafAt(clamp(0.25 + v * 0.55)).map(x => x * (0.8 + 0.2 * vein)), 0.55 + 0.45 * v)
          .glow(pal.glow, clamp(vein * 0.35 + edge * 0.35) * v * lit)
      },
    })
  }
  m.at()
  // Glowing optic-fiber corn silk streaming from inside the cob tip (sealed!).
  const tip = mad(base, f.y, L * 0.93), fall = norm(add([0, -1, 0], mul(ctx.drift, 0.45)))
  const nSilk = Math.max(8, ctx.count(24))
  for (let i = 0; i < nSilk; i++) {
    const a = i * GOLDEN + seed, l = L * rng.range(0.36, 0.72), M = ctx.k(8, 4), pts = []
    let p = add(tip, add(mul(f.x, Math.cos(a) * R * 0.16), mul(f.z, Math.sin(a) * R * 0.16)))
    let e = norm(add(f.y, add(mul(f.x, Math.cos(a) * 0.55), mul(f.z, Math.sin(a) * 0.55))))
    for (let j = 0; j <= M; j++) { pts.push(p); p = mad(p, e, l / M); e = steer(e, fall, 0.22) }
    sealedTube(m, pts, {
      sides: 3, cap: 'point', radius: t => L * 0.006 * (1 - t * 0.55),
      paint: t => m.skin(0.8, 0.75, 0.2).ink(pal.threadAt(0.3 + t * 0.7)).glow(t > 0.45 ? pal.glow2 : pal.glow, (0.38 + 0.62 * t) * lit),
    })
  }
}

/** Feathery branching maize tassel crowning the top of each corn stalk. */
function cornTassel(ctx, m, base, dir, L, seed = 0) {
  const { rng, pal, lit } = ctx, f = frame(base, dir), nSp = rng.int(5, 8)
  for (let i = 0; i < nSp; i++) {
    const isMain = i === 0, a = i * GOLDEN + seed
    const l = L * (isMain ? 1.05 : rng.range(0.58, 0.86)), M = ctx.k(9, 4), pts = []
    let p = base, e = isMain ? f.y : norm(add(mul(f.y, 0.75), add(mul(f.x, Math.cos(a) * 0.7), mul(f.z, Math.sin(a) * 0.7))))
    for (let j = 0; j <= M; j++) { pts.push(p); p = mad(p, e, l / M); e = norm(add(e, [0, -0.55 / M * (j / M), 0])) }
    sealedTube(m, pts, {
      sides: 4, cap: 'point', radius: t => L * 0.015 * (1 - t * 0.65),
      paint: t => m.skin(0.6, 0.6).ink(pal.threadAt(0.2 + t * 0.7)).glow(pal.glow, (0.25 + 0.5 * t) * lit),
    })
    for (let k = 1; k <= 6; k++) {
      const idx = Math.round(k / 6.5 * M), q = pts[idx], ba = a + k * 2.1
      const bd = norm([Math.cos(ba) * 0.7, 0.35, Math.sin(ba) * 0.7])
      turned(m, q, bd, L * 0.022, ROOTED_DROP, { sides: 4, paint: v => m.skin(0.75, 0.85).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, v * 0.85 * lit) })
    }
  }
}

export function vegcorn(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ stand: 3, hero: 2.5, row: 2.3, pagoda: 2.2 }))
  const a0 = rng.range(0, TAU), n = plan === 'hero' ? rng.int(1, 2) : plan === 'row' ? rng.int(4, 5) : rng.int(3, 5)
  const r0 = H * clamp(g.girth ?? 0.018, 0.012, 0.028), gap = H * mix(0.16, 0.3, g.spread)
  const rows = 2 * rng.int(6, 8)

  for (let i = 0; i < n; i++) {
    const sc = plan === 'hero' ? (i === 0 ? 1.08 : 0.82) : rng.range(0.84, 1.06)
    let base
    if (plan === 'row') base = [((i / Math.max(1, n - 1)) - 0.5) * gap * (n - 1) * 0.95, 0, (i % 2 ? 1 : -1) * gap * 0.16]
    else if (i === 0 && plan === 'hero') base = [0, 0, 0]
    else { const a = a0 + i * GOLDEN, r = gap * Math.sqrt(i + 0.35) * 0.75; base = [Math.cos(a) * r, 0, Math.sin(a) * r] }

    const sh = H * sc * 0.86, sr = r0 * (plan === 'hero' && i === 0 ? 1.3 : 1) * sc
    const leanA = a0 + i * 1.3, lean = H * rng.range(0.02, 0.09)
    const joints = [0.09, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9]
    const pts = curve([base, add(base, [Math.cos(leanA) * lean * 0.35, sh * 0.45, Math.sin(leanA) * lean * 0.35]), add(base, [Math.cos(leanA) * lean, sh, Math.sin(leanA) * lean])], ctx.k(20, 8))
    const st = stalk(ctx, m, pts, sr * 1.15, sr * 0.52, {
      f0: 0, f1: 0.42, ph0: 0.15, sides: 9, flare: 0.18,
      radius: t => {
        let jw = 0
        for (const j of joints) jw = Math.max(jw, Math.exp(-((t - j) ** 2) * 320))
        return mix(sr * 1.12, sr * 0.5, t) * (1 + 0.26 * jw)
      },
      glow: t => {
        let jw = 0
        for (const j of joints) jw = Math.max(jw, Math.exp(-((t - j) ** 2) * 360))
        return [pal.glow, jw * 0.6]
      },
    })
    const propNd = st.at(joints[0]), nProp = plan === 'hero' ? 7 : 5
    for (let k = 0; k < nProp; k++) {
      const pa = a0 + k / nProp * TAU + i, reach = sr * rng.range(4.2, 6.2)
      const footP = [base[0] + Math.cos(pa) * reach, -0.004 * H, base[2] + Math.sin(pa) * reach]
      const midP = [mix(propNd.p[0], footP[0], 0.55), propNd.p[1] * 0.65, mix(propNd.p[2], footP[2], 0.55)]
      stalk(ctx, m, curve([propNd.p, midP, footP], ctx.k(8, 4)), sr * 0.32, sr * 0.24, {
        f0: propNd.flex, f1: 0, ph0: 0.15, sides: 5, flare: 0, glow: t => [pal.glow, (1 - t) * 0.3],
      })
    }
    const rankA = a0 + i * 1.1
    for (let j = 1; j < joints.length; j++) {
      const nd = st.at(joints[j]), s = j % 2 ? 1 : -1, la = rankA + (s > 0 ? 0 : Math.PI) + rng.range(-0.18, 0.18)
      const out = [Math.cos(la), 0, Math.sin(la)], ld = norm(add(nd.d, mul(out, 0.95)))
      const Ll = H * mix(0.44, 0.28, j / joints.length) * sc, W = sr * 4.2
      const N = ctx.k(12, 5), lPts = []; let pt = nd.p, e = ld
      for (let q = 0; q <= N; q++) { lPts.push(pt); pt = mad(pt, e, Ll / N); e = norm(add(e, add(mul(out, 0.35 / N), [0, -1.6 / N * (q / N), 0]))) }
      const lfs = frames(cleanPath(lPts)), side0 = norm(cross(UP, out))
      surface(m, 5, N, (u, v) => {
        const fr = lfs[Math.round(v * N)], x = (u - 0.5) * 2
        const w = W * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.85)) ** 0.55) * (1 - smooth(0.55, 1, v) * 0.92)
        const nn = cross(side0, fr.y), ruff = Math.sin(v * 20 + i) * 0.12 * w * x * x
        return add(fr.o, add(mul(side0, x * w * 0.5), mul(nn, Math.abs(x) * w * 0.22 + ruff)))
      }, {
        thin: true, paint: (u, v, wp) => {
          const ax = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.2, ax)
          m.root(wp, UP, false).skin(0.72, 0.52).ink(pal.leafAt(clamp(0.18 + v * 0.55 + ax * 0.1)), 0.55 + 0.45 * v).glow(pal.glow, mid * 0.34 * v * lit)
        },
      })
    }
    const nCobs = plan === 'hero' || plan === 'pagoda' ? 2 : rng.int(1, 2)
    for (let c = 0; c < nCobs; c++) {
      const jIdx = c === 0 ? 3 : 4, nd = st.at(joints[jIdx])
      const ca = rankA + (c % 2 ? 0.4 : Math.PI + 0.4), out = [Math.cos(ca), 0, Math.sin(ca)]
      const cd = norm(add(nd.d, mul(out, 0.66))), cobL = H * (plan === 'hero' ? 0.27 : 0.22) * sc * (g.tipSize ?? 1), cobR = cobL * 0.24
      const join = mad(nd.p, cd, sr * 1.4)
      sealedTube(m, [nd.p, lerp(nd.p, join, 0.5), join], { sides: 6, radius: () => sr * 0.62, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.55)).glow() })
      prismCob(ctx, m, join, cd, cobL, cobR, { rows, husks: 5, twist: plan === 'pagoda' ? 0.65 : 0.15, seed: a0 + i * 7 + c * 3 })
    }
    const tL = H * (plan === 'pagoda' ? 0.24 : 0.18) * sc
    cornTassel(ctx, m, st.tip, st.dir, tL, a0 + i * 4)
  }
  unifyMotion(m, 0, H, { maxFlex: 0.4, maxAmp: 0.068, ph: 0.15 })
}
