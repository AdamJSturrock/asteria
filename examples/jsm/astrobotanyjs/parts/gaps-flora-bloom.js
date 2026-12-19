// Iconic flower gaps-flora builders: spiralrose (roses & peonies), velvetface (violets & pansies),
// columnbloom (hibiscus & mallows), trumpetcrown (daffodils & snowdrops).
import {
  UP, DOWN, GOLDEN, TAU, add, aroundDir, aroundFrame, clamp, cross, curve, dot, faceFrame,
  flatDir, foot, glassTube, glassTurned, groundRoots, headFlex, leafClear, leafFrame, len, lerp, lerp3, lod, mad, mix, mound, mul,
  noise, norm, packer, perp, PROFILES, rightFrame, rooted, rotate, safeNorm, shade, shapedPetal,
  simpleLeaf, smooth, steer, strapBlade, sub, surface, tube, turned, walk, wood,
} from './gaps-flora.js'

const FACE = 0.85

// ============================================================================
// 4. SPIRALROSES — concentric spiral-cupped roses, peonies & ranunculus with blazing scroll hearts
// ============================================================================

/** One spiral-cupped rose / peony / ranunculus head, all petals sharing one pivot on f.o. */
function spiralRoseHead(ctx, m, f, R, { kind = 'rose', nPetals = 44, bind = [0.45, 0], ph = 0 } = {}) {
  const { pal, rng, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.06, 1.35)
  const peony = kind === 'peony', ranunc = kind === 'ranunculus'
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Plump urn receptacle dome snug on f.o extending up into the floral core so every petal and filament embeds solidly.
  turned(m, [0, -0.09, 0], UP, 0.2, [[0, 0], [0.68, 0.25], [1.0, 0.78], [0.92, 1.38], [0.62, 1.78], [0, 1.9]], {
    sides: ctx.sides(10),
    paint: v => { fx([0, -0.09 + v * 0.38, 0]); m.skin(0.32, 0.5).ink(pal.stemAt(0.25 + v * 0.45), 0.55 + 0.45 * v).glow() },
  })
  // 5 recurved feathered calyx sepals framing the underside.
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.15
    shapedPetal(ctx, m, aroundFrame(f, a, 1.62, R * 0.16, R * 0.04), R * 0.68, {
      width: 0.16, at: 0.32, claw: 0.07, cup: 0.25, reflex: 0.35, point: 1, nu: 4, nv: 5, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.4, 0.45).ink(pal.leafAt(0.15 + v * 0.45), 0.55 + 0.45 * v).glow(),
    })
  }
  // Golden-angle concentric spiral of petals from tight blazing core out to reflexed outer guard cups.
  const count = lod(ctx, nPetals, 18, 0.5), a0 = rng.range(0, TAU)
  const nu = ctx.detail < 0.35 ? 4 : 6, nv = ctx.detail < 0.35 ? 5 : 6
  for (let i = 0; i < count; i++) {
    const q = i / Math.max(1, count - 1) // 0 tight inner heart .. 1 broad outer guard petals
    const a = a0 + i * GOLDEN
    const rad = R * mix(0.035, 0.2, q ** 1.15)
    const hOff = R * mix(0.14, 0.03, q)
    const tilt = ranunc ? mix(0.06, 1.12, q ** 1.05) : peony ? mix(0.12, 1.28, q ** 0.92) : mix(0.08, 1.38, q ** 1.08)
    const pLen = R * mix(ranunc ? 0.56 : 0.48, 1.04, q ** 0.62) * rng.range(0.95, 1.05)
    const cupAmt = mix(1.55, peony ? 0.65 : 0.52, q)
    // Iconic rose petal scroll: outer petals gently roll back at the upper center lip!
    const reflexAmt = ranunc ? mix(-0.35, -0.05, q) : mix(-0.32, 0.58, smooth(0.32, 1, q))
    const curlAmt = !ranunc && !peony ? smooth(0.45, 1, q) * 0.72 : 0
    const ruffAmt = peony ? mix(0.18, 0.32, q) : ranunc ? 0.04 : mix(0.03, 0.14, q)
    const wAmt = ranunc ? 0.54 : peony ? 0.56 : mix(0.46, 0.6, q)
    shapedPetal(ctx, m, aroundFrame(f, a, tilt, rad, hOff, 0.18 * (1 - q)), pLen, {
      width: wAmt, at: 0.62, claw: 0.11, cup: cupAmt, reflex: reflexAmt, curl: curlAmt,
      ruffle: ruffAmt, waves: peony ? 5 : 3, notch: peony ? 0.1 : 0.04, swirl: 0.16 * (1 - q * 0.5),
      nu, nv, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const ax = Math.abs(s), rim = smooth(0.8, 1, Math.max(ax, v))
        const heart = (1 - q) ** 1.45, baseHeat = (1 - v) * heart
        const c0 = lerp3(pal.throat, pal.discAt(clamp(0.15 + v * 0.72 + q * 0.15)), smooth(0, 0.5, q * 0.6 + v * 0.55))
        const c = lerp3(c0, pal.rim, rim * 0.58)
        m.skin(0.84, 0.24, 0.22).ink(c, 0.42 + 0.58 * clamp(v * 0.7 + q * 0.45))
          .glow(heart > 0.35 ? pal.glow2 : pal.glow, clamp(heart * 0.78 + baseHeat * 0.45 + rim * 0.45) * lit)
      },
    })
  }
  // Alien heart detail: luminous dew-tipped nectar filaments peeking from the innermost scroll.
  m.at(f, R).anchor(f.o, f.y)
  const nf = lod(ctx, 9, 4, 0.45)
  for (let i = 0; i < nf; i++) {
    const a = i / nf * TAU + a0, r = 0.055, top = [Math.cos(a) * 0.13, 0.55 + rng.range(0, 0.18), Math.sin(a) * 0.13]
    tube(m, [[Math.cos(a) * r, 0.08, Math.sin(a) * r], [Math.cos(a) * 0.09, 0.32, Math.sin(a) * 0.09], top], {
      keepRoot: true, sides: 3, cap: 'none', radius: () => 0.012,
      paint: (t, ang, p) => { fx(p); m.skin(0.7, 0.8).ink(pal.threadAt(t)).glow(pal.glow2, (0.3 + 0.65 * t) * lit) },
    })
    turned(m, mad(top, UP, -0.012), UP, 0.032, PROFILES.drop, {
      sides: 5,
      paint: () => { fx(top); m.skin(0.85, 1, 0.3).ink(pal.tip).glow(pal.glow2, 0.95 * lit) },
    })
  }
  m.at()
}

/** Tightly scrolled unfurling rosebud cupped by 5 sepals. */
function roseBud(ctx, m, f, R, bind, ph) {
  const { pal, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.05, 1.25)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  turned(m, [0, -0.09, 0], UP, 0.2, [[0, 0], [0.75, 0.3], [1, 0.85], [0.85, 1.4], [0, 1.6]], {
    sides: 8, paint: v => { fx([0, -0.09 + v * 0.32, 0]); m.skin(0.35, 0.5).ink(pal.stemAt(0.3 + v * 0.45)).glow() },
  })
  for (let i = 0; i < 8; i++) {
    const q = i / 7, a = i * GOLDEN
    shapedPetal(ctx, m, aroundFrame(f, a, mix(0.06, 0.38, q), R * mix(0.04, 0.14, q), R * 0.08, 0.35), R * mix(0.75, 0.95, q), {
      width: 0.45, at: 0.55, claw: 0.1, cup: 1.5, reflex: mix(-0.35, 0.1, q), nu: 4, nv: 5, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.8, 0.3, 0.2).ink(pal.discAt(0.18 + v * 0.7), 0.55 + 0.45 * v).glow(pal.glow2, (1 - q) * 0.6 * lit),
    })
  }
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, 0.55, R * 0.18, R * 0.04), R * 0.82, {
      width: 0.16, at: 0.35, claw: 0.06, cup: 0.55, reflex: 0.3, point: 1, nu: 3, nv: 4, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.35, 0.45).ink(pal.leafAt(0.2 + v * 0.45)).glow(),
    })
  }
  m.at()
}

/** Divided rose/peony leaf on a stem point (rachis as living stem + 3–5 serrated leaflets). */
function roseStemLeaf(ctx, m, q, sideDir, L, ph) {
  const { pal } = ctx, f = leafFrame(q.p, sideDir, UP)
  const rachis = wood(ctx, m, [q.p, mad(q.p, f.y, L * 0.5), mad(mad(q.p, f.y, L), f.z, -L * 0.1)], t => L * 0.022 * (1.1 - t * 0.65), {
    sides: 4, cap: 'point', closeBase: false, skin: [0.35, 0.5],
    bind: t => [clamp(q.flex + t * 0.06), q.phase],
    color: t => pal.stemAt(0.35 + t * 0.35),
  })
  for (const frac of [0.42, 0.78]) {
    const p = rachis.at(frac)
    for (const sg of [-1, 1]) {
      const ld = safeNorm(add(mul(f.x, sg * 0.82), mul(p.dir, 0.56)), f.x)
      simpleLeaf(ctx, m, p.p, ld, f.z, L * 0.44, L * 0.24, { bind: [p.flex, p.phase], phase: ph, gloss: 0.62, teeth: 6, droop: 0.24, dark: 0.74, edgeGlow: 0.16, veinGlow: 0.12, nu: 4, nv: 5 })
    }
  }
  const end = rachis.at(1)
  simpleLeaf(ctx, m, end.p, end.dir, f.z, L * 0.52, L * 0.28, { bind: [end.flex, end.phase], phase: ph, gloss: 0.62, teeth: 7, droop: 0.26, dark: 0.74, edgeGlow: 0.18, veinGlow: 0.14, nu: 4, nv: 5 })
}

/** 4. SPIRALROSES — concentric spiral-cupped roses, peonies & ranunculus. */
export function buildSpiralrose(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ longstem: 3, peony: 3, ranunculus: 2.2, candelabra: 2.2 }))
  const kind = plan === 'peony' ? 'peony' : plan === 'ranunculus' ? 'ranunculus' : 'rose'
  const r0 = clamp(H * g.girth, H * 0.008, H * 0.024), a0 = rng.range(0, TAU)
  const nPetals = Math.round(clamp(g.petals ?? 44, 24, 64))
  mound(ctx, m, H * 0.1, H * 0.1, H * 0.03, rng.range(0, 50), { tone: 0.12 })
  groundRoots(ctx, m, foot(r0 * 1.8))

  // Lush basal divided peony/rose leaves on clumping plans.
  if (plan === 'peony' || plan === 'ranunculus') {
    const nb = lod(ctx, 7, 4, 0.5)
    for (let i = 0; i < nb; i++) {
      const a = a0 + i * GOLDEN, d = safeNorm([Math.cos(a) * 0.85, 0.52, Math.sin(a) * 0.85], UP)
      roseStemLeaf(ctx, m, { p: [Math.cos(a) * H * 0.03, H * 0.015, Math.sin(a) * H * 0.03], flex: 0, phase: i / nb }, d, H * rng.range(0.24, 0.36), i / nb)
    }
  }

  const placed = packer(), leafJobs = []
  const addStem = (base, a, hStem, tilt, arch, headR, isBud, ph) => {
    const out = flatDir(a), side = [-out[2], 0, out[0]]
    const N = ctx.k(14, 7), pts = []
    let p = base, d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
    for (let j = 0; j <= N; j++) {
      const t = j / N; pts.push(p); p = mad(p, d, hStem / N)
      d = rotate(d, side, -(arch * (0.3 + 0.9 * t)) / N)
    }
    const endP = pts[pts.length - 1], endD = safeNorm(sub(endP, pts[pts.length - 2]), UP)
    const faceD = safeNorm(steer(endD, add(UP, mul(out, 0.35)), 0.45), UP)
    let rUse = headR
    const center = mad(endP, faceD, rUse * 0.4)
    if (!placed.fits(center, rUse * (isBud ? 0.78 : 1.24), 1.04)) rUse *= 0.8
    if (!placed.fits(mad(endP, faceD, rUse * 0.4), rUse * (isBud ? 0.78 : 1.24), 1.02)) isBud = true
    placed.add(mad(endP, faceD, rUse * 0.4), rUse * (isBud ? 0.78 : 1.24))
    const st = wood(ctx, m, pts, t => r0 * (1.25 - t * 0.48), {
      sides: 8, bind: t => [clamp(t * 0.75), ph], skin: [0.32, 0.55],
      color: t => pal.stemAt(clamp(0.12 + t * 0.72)), cap: 'none',
    })
    for (const frac of [0.28, 0.54]) {
      const q = st.at(frac), la = a + (frac > 0.4 ? 1.7 : -1.7)
      const lDir = safeNorm([Math.cos(la) * 0.86, 0.42, Math.sin(la) * 0.86], UP)
      leafJobs.push({ q, lDir, L: H * rng.range(0.15, 0.22) * (1.12 - frac * 0.38), ph })
    }
    const end = st.at(1)
    if (isBud) roseBud(ctx, m, rightFrame(end.p, faceD), rUse * 0.65, [end.flex, end.phase], ph)
    else spiralRoseHead(ctx, m, rightFrame(end.p, faceD), rUse, { kind, nPetals, bind: [end.flex, end.phase], ph })
    return st
  }

  const sz = clamp(g.tipSize, 0.75, 1.3)
  if (plan === 'candelabra') {
    const main = addStem([0, 0, 0], a0, H * 0.84, 0.08, 0.14, H * 0.19 * sz, false, 0.1)
    const nb = rng.int(3, 4)
    for (let i = 0; i < nb; i++) {
      const frac = mix(0.42, 0.68, i / Math.max(1, nb - 1)), q = main.at(frac), a = a0 + (i + 0.5) / nb * TAU
      const out = flatDir(a), L = H * rng.range(0.28, 0.38), drift = rng.range(-0.06, 0.06)
      const pts = curve([q.p, add(mad(q.p, out, L * 0.58), [0, L * 0.34, 0]), add(mad(q.p, out, L * 0.96), [0, L * 0.78, 0])], ctx.k(10, 5))
      const endP = pts[pts.length - 1], fD = safeNorm(add(UP, mul(out, 0.45)), UP)
      const isBud = i === nb - 1, bR = H * (isBud ? 0.11 : rng.range(0.115, 0.145)) * sz
      if (placed.tryAdd(mad(endP, fD, bR * 0.4), bR * (isBud ? 0.78 : 1.24), 1.04) < 0) continue
      const br = wood(ctx, m, pts, t => q.r * (0.85 - t * 0.35), {
        sides: 6, bind: t => [clamp(q.flex + t * 0.25), q.phase + drift * t], skin: [0.32, 0.55],
        color: t => pal.stemAt(0.35 + t * 0.45), cap: 'none',
      })
      const e = br.at(1)
      if (isBud) roseBud(ctx, m, rightFrame(e.p, fD), bR, [e.flex, e.phase], e.phase)
      else spiralRoseHead(ctx, m, rightFrame(e.p, fD), bR, { kind, nPetals: Math.round(nPetals * 0.78), bind: [e.flex, e.phase], ph: e.phase })
    }
  } else {
    const nStems = plan === 'longstem' ? rng.int(2, 3) : plan === 'peony' ? rng.int(4, 5) : rng.int(4, 6)
    const baseR = H * (plan === 'longstem' ? 0.23 : plan === 'peony' ? 0.185 : 0.14) * sz / Math.max(1, nStems ** 0.22)
    for (let i = 0; i < nStems; i++) {
      const q = nStems > 1 ? i / (nStems - 1) : 0, a = a0 + i / nStems * TAU + rng.range(-0.18, 0.18)
      const hS = H * mix(0.88, 0.56, q) * rng.range(0.92, 1.06)
      const tilt = i === 0 ? 0.08 : mix(0.24, 0.58, q * g.spread + 0.18)
      const arch = plan === 'ranunculus' ? rng.range(0.5, 0.95) : rng.range(0.14, 0.42)
      const off = [Math.cos(a) * H * 0.035 * q, 0, Math.sin(a) * H * 0.035 * q]
      addStem(off, a, hS, tilt, arch, baseR * mix(1.06, 0.78, q), i === nStems - 1 && nStems >= 3 && rng.chance(0.65), i / nStems)
    }
  }
  for (const lj of leafJobs) {
    if (!leafClear(placed, lj.q.p, lj.lDir, UP, lj.L * 1.15, lj.L * 0.72, H * 0.015)) continue
    roseStemLeaf(ctx, m, lj.q, lj.lDir, lj.L, lj.ph)
  }
  m.at()
}

// ============================================================================
// 5. VELVETFACES — flat 5-petal bilateral pansies & sweet violets with glowing masks & glass spurs
// ============================================================================

/** Flat bilateral 5-petal pansy/violet head facing +f.y, -f.z UP, +f.z DOWN, rear glass nectar spur along -f.y. */
function pansyHead(ctx, m, f, R, { violet = false, bind = [0.5, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.07, 1.35)
  const darkMask = shade(lerp3(pal.base, pal.throat, 0.5), 0.18)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Glossy calyx collar & raised floral core snug on f.o so all five staggered petals and throat tufts embed solidly.
  turned(m, [0, -0.06, 0], UP, 0.15, [[0, 0], [0.75, 0.3], [1.0, 0.85], [0.84, 1.25], [0, 1.42]], {
    sides: 7, paint: v => { fx([0, -0.06 + v * 0.24, 0]); m.skin(0.35, 0.5).ink(pal.leafAt(0.18 + v * 0.35)).glow() },
  })
  // Translucent glass nectar spur curving downward behind the throat, staying cleanly in front of the rising scape!
  const spL = violet ? 0.58 : 0.48, spPts = Array.from({ length: 8 }, (_, j) => {
    const t = j / 7
    return [0, -0.03 - t * spL * 0.62, 0.05 + t * spL * 0.6 + t * t * spL * 0.24]
  })
  const capPts = Array.from({ length: 7 }, (_, j) => {
    const t = j / 6 * 0.84
    return [0, -0.02 - t * spL * 0.62, 0.05 + t * spL * 0.6 + t * t * spL * 0.24]
  })
  tube(m, capPts, {
    keepRoot: true, sides: 4, cap: 'round', radius: () => 0.015,
    paint: (t, ang, p) => { fx(p); m.skin(0.8, 0.9).ink(pal.threadAt(t)).glow(pal.glow2, (0.4 + 0.55 * t) * lit) },
  })
  turned(m, capPts[6], DOWN, 0.045, PROFILES.ball, {
    sides: 6, paint: () => { fx(capPts[6]); m.skin(0.8, 1).ink(pal.tip).glow(pal.glow2, 0.95 * lit) },
  })
  glassTube(m, spPts, {
    keepRoot: true, sides: ctx.sides(7), cap: 'round',
    radius: t => mix(0.105, 0.04, t ** 0.85) * (1 + 0.35 * Math.exp(-((t - 0.9) ** 2) * 70)),
    paint: (t, ang, p) => { fx(p); m.skin(0.86, 0.96, 0.3).ink(pal.discAt(0.3 + t * 0.55)).glow(pal.glow2, (0.28 + 0.5 * t ** 1.4) * lit) },
  })

  // 5 sepals radiating flat behind the petals.
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU - Math.PI * 0.5
    shapedPetal(ctx, m, aroundFrame(f, a, 1.56, R * 0.1, -R * 0.02), R * 0.54, {
      width: 0.16, at: 0.35, claw: 0.07, cup: 0.15, reflex: 0.15, point: 1, nu: 3, nv: 4, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.4, 0.45).ink(pal.leafAt(0.16 + v * 0.4)).glow(),
    })
  }

  // Exact 5 bilateral velvet petals staggered in depth (+f.y) so overlap is crisp with zero z-fighting:
  // 1) Two rounded upper "ear" petals (back layer, 10:30 & 1:30 o'clock: a = -PI/2 +- 0.44).
  for (const sg of [-1, 1]) {
    const a = -Math.PI * 0.5 + sg * (violet ? 0.38 : 0.48)
    shapedPetal(ctx, m, aroundFrame(f, a, 1.48, R * 0.06, 0), R * (violet ? 0.98 : 1.04), {
      width: violet ? 0.52 : 0.68, at: 0.6, claw: 0.12, cup: 0.18, reflex: 0.12, ruffle: violet ? 0.04 : 0.1, waves: 3,
      swirl: -sg * 0.18, nu: 7, nv: 7, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const ax = Math.abs(s), rim = smooth(0.82, 1, Math.max(ax, v))
        const deep = smooth(0.45, 0.05, v) * 0.58
        const c = lerp3(pal.backAt(clamp(0.18 + v * 0.65)), darkMask, deep)
        m.skin(0.86, 0.14, 0.08).ink(lerp3(c, pal.rim, rim * 0.48), 0.58 + 0.42 * v)
          .glow(pal.glow, clamp(rim * 0.55 + (1 - v) ** 2 * 0.25) * lit)
      },
    })
  }
  // 2) Two lateral "cheek" petals (middle layer, 3:30 & 8:30 o'clock) with velvety face blotch & neon guides!
  for (const sg of [-1, 1]) {
    const a = sg > 0 ? 0.24 : Math.PI - 0.24
    shapedPetal(ctx, m, aroundFrame(f, a, 1.5, R * 0.07, R * 0.03), R * (violet ? 0.94 : 0.98), {
      width: violet ? 0.48 : 0.66, at: 0.58, claw: 0.11, cup: 0.14, reflex: 0.08, ruffle: violet ? 0.04 : 0.12, waves: 3,
      swirl: sg * 0.14, nu: 7, nv: 8, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const ax = Math.abs(s), blotch = smooth(0.6, 0.18, v + ax * 0.35) * smooth(0.06, 0.18, v)
        const rays = Math.abs(Math.sin(s * 7 * Math.PI)) ** 14 * smooth(0.68, 0.12, v)
        const rim = smooth(0.84, 1, Math.max(ax, v))
        let c = pal.discAt(clamp(0.28 + v * 0.68))
        c = lerp3(c, darkMask, blotch * 0.92)
        c = lerp3(c, pal.tip, rays * 0.78)
        m.skin(0.88, 0.12, 0.06).ink(lerp3(c, pal.rim, rim * 0.35), 0.58 + 0.42 * v)
          .glow(rays > 0.35 ? pal.glow2 : pal.glow, clamp(rays * 0.94 + rim * 0.32) * lit)
      },
    })
  }
  // 3) One wide notched lower "apron" petal (front layer, 6 o'clock: a = +PI/2) with dramatic glowing whiskers!
  shapedPetal(ctx, m, aroundFrame(f, Math.PI * 0.5, 1.54, R * 0.075, R * 0.058), R * (violet ? 1.08 : 1.14), {
    width: violet ? 0.58 : 0.76, at: 0.64, claw: 0.13, cup: 0.12, reflex: 0.16, ruffle: violet ? 0.05 : 0.14, waves: 4,
    notch: 0.12, nu: 8, nv: 9, phase: ph, pivot, flex: fx,
    paint: (s, v) => {
      const ax = Math.abs(s), blotch = smooth(0.68, 0.2, v + ax * 0.38) * smooth(0.08, 0.2, v)
      const rays = Math.abs(Math.sin(s * 9 * Math.PI)) ** 16 * smooth(0.76, 0.08, v)
      const eye = smooth(0.22, 0.02, Math.hypot(s * 0.8, v - 0.08))
      const rim = smooth(0.84, 1, Math.max(ax, v))
      let c = pal.discAt(clamp(0.26 + v * 0.7))
      c = lerp3(c, darkMask, blotch * 0.94)
      c = lerp3(c, pal.tip, clamp(rays * 0.86 + eye * 0.92))
      m.skin(0.9, 0.1, 0.08).ink(lerp3(c, pal.rim, rim * 0.32), 0.55 + 0.45 * v)
        .glow(eye > 0.3 || rays > 0.35 ? pal.glow2 : pal.glow, clamp(eye * 0.95 + rays * 0.94 + rim * 0.32) * lit)
    },
  })
  // Central glowing jewel beak + lateral beard whisker tufts embedded in the throat core.
  m.at(f, R).anchor(f.o, f.y)
  turned(m, [0, 0.05, 0.01], UP, 0.09, PROFILES.bead, {
    sides: 7, paint: v => { fx([0, 0.05 + v * 0.15, 0.01]); m.skin(0.75, 0.9).ink(pal.tip).glow(pal.glow2, (0.7 + 0.3 * v) * lit) },
  })
  for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) {
    const dir = safeNorm([sg * 0.72, 0.48, 0.18 + k * 0.16], UP)
    turned(m, [sg * 0.05, 0.06, 0.03], dir, 0.028, rooted(PROFILES.club, 0.4), {
      sides: 4, paint: v => { fx(mad([sg * 0.05, 0.06, 0.03], dir, v * 0.11)); m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, v * 0.9 * lit) },
    })
  }
  m.at()
}

/** 5. VELVETFACES — flat 5-petal velvet pansies & violets with glowing whiskers & glass nectar spurs. */
export function buildVelvetface(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ pansy: 3.5, violet: 2.8, cascade: 2.2, royal: 2 }))
  const violet = plan === 'violet'
  const r0 = clamp(H * g.girth * 0.78, H * 0.006, H * 0.018), a0 = rng.range(0, TAU)
  const sz = clamp(g.tipSize, 0.75, 1.3)
  mound(ctx, m, H * 0.16, H * 0.16, H * 0.045, rng.range(0, 60), { tone: 0.14 })
  groundRoots(ctx, m, foot(H * 0.07))

  // Lush organic cushion of soft rounded heart-shaped violet leaves framing the bright velvet faces above.
  const nLeaves = lod(ctx, violet ? 16 : 13, 7, 0.5)
  for (let i = 0; i < nLeaves; i++) {
    const q = Math.sqrt((i + 0.35) / nLeaves), a = a0 + i * GOLDEN + rng.range(-0.14, 0.14)
    const out = flatDir(a), lStalk = H * mix(0.14, 0.27, q) * rng.range(0.84, 1.16)
    const p0 = [out[0] * H * 0.04 * q, H * 0.015, out[2] * H * 0.04 * q]
    const liftH = H * mix(0.18, 0.06, q) * rng.range(0.82, 1.18)
    const p1 = [p0[0] + out[0] * lStalk * 0.78, liftH, p0[2] + out[2] * lStalk * 0.78]
    const pet = wood(ctx, m, [p0, add(lerp(p0, p1, 0.5), [0, H * 0.04, 0]), p1], t => r0 * (0.85 - t * 0.3), {
      sides: 5, cap: 'none', bind: t => [clamp(t * 0.25), i / nLeaves], skin: [0.35, 0.5],
      color: t => shade(pal.stemAt(0.14 + t * 0.35), 0.7),
    })
    const e = pet.at(1), bL = H * mix(0.14, 0.21, 1 - q * 0.42) * rng.range(0.86, 1.14)
    simpleLeaf(ctx, m, e.p, safeNorm(add(out, [0, mix(0.28, -0.08, q), 0]), out), UP, bL, bL * 0.94, {
      bind: [e.flex, e.phase], phase: e.phase, gloss: 0.48, soft: 0.56, cup: 0.24, droop: 0.42,
      teeth: 0, heart: 0.85, rounded: 1, dark: 0.54, edgeGlow: 0.12, veinGlow: 0.08, nu: 8, nv: 9,
    })
  }

  // Gracefully curved flower scapes holding bold outward-tilted velvet pansy faces cleanly spaced apart!
  const placed = packer()
  const nFl = plan === 'royal' ? rng.int(2, 3) : Math.max(3, Math.round(clamp(g.arms, 3, 7)))
  const baseFaceR = H * (plan === 'royal' ? 0.26 : violet ? 0.165 : 0.205) * sz / Math.max(1, nFl ** 0.22)
  for (let i = 0; i < nFl; i++) {
    const q = nFl > 1 ? i / (nFl - 1) : 0
    const a = plan === 'royal' ? FACE + (i - (nFl - 1) * 0.5) * 1.15 : a0 + i / nFl * TAU + rng.range(-0.18, 0.18)
    const out = flatDir(a), side = [-out[2], 0, out[0]], ph = i / nFl
    const hS = H * (plan === 'cascade' ? mix(0.88, 0.48, q) : mix(0.92, 0.56, q)) * rng.range(0.9, 1.06)
    const reach = H * mix(0.18, plan === 'cascade' ? 0.54 : 0.42, q * g.spread + 0.18)
    let fR = baseFaceR * rng.range(0.9, 1.1)
    const top = [out[0] * reach, Math.max(H * 0.36 + fR * 1.24, hS), out[2] * reach]
    // Sweeping graceful pedicel crook pushing the face well forward of the stem so the rear glass spur never meets the stalk!
    const hook = add(top, add(mul(out, fR * 0.64), [0, -fR * 0.06, 0]))
    if (!placed.fits(hook, fR * 1.18, 1.06)) fR *= 0.8
    if (placed.tryAdd(hook, fR * 1.18, 1.04) < 0) continue
    const swaySide = rng.range(-0.08, 0.08) * H
    const p1 = [out[0] * reach * 0.22 + side[0] * swaySide, top[1] * 0.44, out[2] * reach * 0.22 + side[2] * swaySide]
    const p2 = [out[0] * reach * 0.68 + side[0] * swaySide * 0.5, top[1] * 0.86, out[2] * reach * 0.68 + side[2] * swaySide * 0.5]
    const p3 = add(top, add(mul(out, fR * 0.28), [0, fR * 0.24, 0]))
    const pts = curve([[out[0] * H * 0.025, 0, out[2] * H * 0.025], p1, p2, p3, hook], ctx.k(20, 9))
    const st = wood(ctx, m, pts, t => r0 * (1.1 - t * 0.42), {
      sides: 6, cap: 'none', bind: t => [clamp(t * 0.72), ph], skin: [0.35, 0.5],
      color: t => pal.stemAt(0.18 + t * 0.65),
    })
    const e = st.at(1)
    const fDir = safeNorm(add(out, [0, violet ? 0.16 : 0.44, 0]), out)
    pansyHead(ctx, m, faceFrame(e.p, fDir, UP), fR, {
      violet, bind: [e.flex, e.phase], ph,
    })
  }
  m.at()
}

// ============================================================================
// 6. COLUMNBLOOMS — wide silky 5-petal hibiscus/mallow funnels with long pollen-dusted columns
// ============================================================================

/** Wide silky 5-petal hibiscus/mallow funnel + signature protruding pollen-dusted staminal column. */
function hibiscusHead(ctx, m, f, R, { pendant = false, bind = [0.45, 0], ph = 0 } = {}) {
  const { pal, rng, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.09, 1.85)
  const eyeCol = shade(lerp3(pal.throat, pal.base, 0.45), 0.32)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Double calyx snug on f.o: fluted sepal cup + ring of slender outer epicalyx bracts.
  turned(m, [0, -0.09, 0], UP, 0.18, [[0, 0], [0.75, 0.25], [1.05, 0.78], [0.88, 1.35], [0, 1.45]], {
    sides: 8, paint: v => { fx([0, -0.09 + v * 0.26, 0]); m.skin(0.35, 0.5).ink(pal.leafAt(0.14 + v * 0.4)).glow() },
  })
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, 1.56, R * 0.14, R * 0.02), R * 0.48, {
      width: 0.11, at: 0.3, claw: 0.05, cup: 0.15, reflex: 0.25, point: 1, nu: 3, nv: 4, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.35, 0.45).ink(pal.leafAt(0.15 + v * 0.4)).glow(),
    })
  }
  // 5 wide overlapping pinwheel crepe-silk petals with contrasting ringed eye & luminous veins.
  const tilt = pendant ? 0.82 : 1.18, a0 = rng.range(0, TAU)
  for (let i = 0; i < 5; i++) {
    const a = a0 + i / 5 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, tilt, R * 0.09, R * 0.08, 0.2), R * 1.05, {
      width: 0.66, at: 0.66, claw: 0.14, cup: pendant ? 0.55 : 0.26, reflex: pendant ? 0.18 : 0.28,
      pleats: 8, ruffle: 0.18, waves: 4, swirl: 0.26, nu: 9, nv: 9, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const ax = Math.abs(s)
        const eye = smooth(0.34, 0.12, v), ring = Math.exp(-(((v - 0.3) / 0.055) ** 2))
        const vein = Math.abs(Math.sin((s * 5.5) * Math.PI)) ** 14 * (1 - v * 0.25)
        const edge = smooth(0.84, 1, Math.max(ax, v))
        let c = pal.discAt(clamp(0.16 + v * 0.82))
        c = lerp3(c, eyeCol, eye * 0.85)
        c = lerp3(c, pal.rim, clamp(edge * 0.45 + vein * 0.28 + ring * 0.55))
        m.skin(0.85, 0.38, 0.28).ink(c, 0.48 + 0.52 * v)
          .glow(ring > 0.3 || eye > 0.5 ? pal.glow2 : pal.glow, clamp(ring * 0.85 + vein * 0.48 + edge * 0.38 + eye * 0.25) * lit)
      },
    })
  }
  // Signature long protruding staminal column (1.35..1.65 R long) with glowing pollen brush & 5 stigma pads!
  const colL = pendant ? 1.65 : 1.38
  const colPts = Array.from({ length: 12 }, (_, j) => {
    const t = j / 11
    return [Math.sin(t * 2.2 + ph * 6) * 0.05 * t, 0.04 + t * colL, Math.sin(t * Math.PI * 0.7) * (pendant ? 0.08 : 0.14) * t]
  })
  m.at(f, R).anchor(f.o, f.y)
  // Glowing core inside translucent column sheath.
  tube(m, colPts, {
    keepRoot: true, sides: ctx.sides(6), cap: 'round', radius: t => mix(0.058, 0.028, t),
    paint: (t, ang, p) => { fx(p); m.skin(0.75, 0.85, 0.2).ink(lerp3(pal.throat, pal.tip, t)).glow(pal.glow, (0.35 + 0.55 * t) * lit) },
  })
  glassTube(m, colPts, {
    keepRoot: true, sides: ctx.sides(8), cap: 'round', radius: t => mix(0.09, 0.048, t),
    paint: (t, ang, p) => { fx(p); m.skin(0.88, 0.98, 0.35).ink(pal.discAt(0.35 + t * 0.6)).glow(pal.glow, (0.15 + 0.35 * t) * lit) },
  })
  // Bottle-brush spiral of glowing pollen-dusted anthers along upper 45% of the column!
  const nPol = lod(ctx, 28, 12, 0.45)
  for (let i = 0; i < nPol; i++) {
    const u = i / Math.max(1, nPol - 1), t = mix(0.46, 0.91, u)
    const j = Math.min(10, Math.floor(t * 11)), q = lerp(colPts[j], colPts[j + 1], t * 11 - j)
    const a = i * GOLDEN, out = [Math.cos(a), 0.25, Math.sin(a)], d = safeNorm(out, UP)
    const fL = mix(0.24, 0.13, Math.abs(u - 0.5) * 2) * rng.range(0.85, 1.15), end = mad(q, d, fL)
    tube(m, [q, end], {
      keepRoot: true, sides: 3, cap: 'none', radius: () => 0.011,
      paint: (s, ang, p) => { fx(p); m.skin(0.65, 0.6).ink(pal.threadAt(s)).glow(pal.glow, 0.3 * lit) },
    })
    turned(m, mad(end, d, -0.016), d, 0.042, PROFILES.ball, {
      sides: 5, paint: () => { fx(end); m.skin(0.7, 0.9, 0.2).ink(pal.tip).glow(pal.glow2, 0.92 * lit) },
    })
  }
  // 5 splayed velvety glowing stigma cushions crowning the column tip!
  const tip = colPts[11]
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + a0, d = safeNorm([Math.cos(a) * 0.55, 0.84, Math.sin(a) * 0.55], UP)
    const end = mad(tip, d, 0.14)
    tube(m, [tip, end], {
      keepRoot: true, sides: 4, cap: 'none', radius: () => 0.018,
      paint: (s, ang, p) => { fx(p); m.skin(0.6, 0.7).ink(pal.discAt(0.7)).glow(pal.glow, 0.5 * lit) },
    })
    turned(m, mad(end, d, -0.02), d, 0.068, PROFILES.bead, {
      sides: 7, paint: v => { fx(end); m.skin(0.85, 0.45, 0.15).ink(pal.throat).glow(pal.glow2, (0.65 + 0.35 * v) * lit) },
    })
  }
  m.at()
}

/** 6. COLUMNBLOOMS — wide silky hibiscus funnels & hollyhock towers with protruding pollen columns. */
export function buildColumnbloom(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ tropical: 3.2, hollyhock: 2.8, swamp: 2.2, pendant: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.012, H * 0.032), a0 = rng.range(0, TAU)
  const sz = clamp(g.tipSize, 0.75, 1.3)
  mound(ctx, m, H * 0.12, H * 0.12, H * 0.035, rng.range(0, 60), { tone: 0.12 })
  groundRoots(ctx, m, foot(r0 * 1.8))

  const placed = packer()
  if (plan === 'hollyhock') {
    // Towering mallow/hollyhock spire rising from a shared basal rosette, lined with silky saucers & apical fluted buds.
    const nSpires = rng.int(1, 2), spirePts = []
    const spires = []
    for (let s = 0; s < nSpires; s++) {
      const a = a0 + s * Math.PI, off = nSpires > 1 ? [Math.cos(a) * H * 0.085, 0, Math.sin(a) * H * 0.085] : [0, 0, 0]
      const hS = H * (s === 0 ? 1 : rng.range(0.72, 0.86)), ph = s / nSpires
      const leanOut = flatDir(a + (s ? 0.25 : -0.25))
      const pts = walk(off, safeNorm([leanOut[0] * (s ? 0.16 : 0.08), 1, leanOut[2] * (s ? 0.16 : 0.08)], UP), hS, ctx.k(18, 8), (d, t) => add(d, add([leanOut[0] * 0.03 * Math.sin(t * 4), 0.04, leanOut[2] * 0.03 * Math.sin(t * 4)], mul(rng.dir(), 0.025))))
      const st = wood(ctx, m, pts, t => r0 * (1.35 - t * 0.82) * (1 + 0.5 * Math.exp(-t * 14)), {
        sides: 9, bind: t => [clamp(t * 0.78), ph], skin: [0.35, 0.45],
        color: t => pal.stemAt(clamp(0.1 + t * 0.7)), cap: 'point',
      })
      for (let j = 2; j < st.pts.length; j += 2) spirePts.push(st.pts[j])
      spires.push({ st, a, ph, s })
    }
    const clearOfSpires = (c, rad) => spirePts.every(q => (c[0] - q[0]) ** 2 + (c[1] - q[1]) ** 2 + (c[2] - q[2]) ** 2 > rad * rad)
    for (const { st, a, ph, s } of spires) {
      // Tiered hibiscus saucers climbing from mid-stalk to below the apical buds on clear outward pedicels!
      const nf = lod(ctx, s === 0 ? 7 : 5, 3, 0.5)
      for (let i = 0; i < nf; i++) {
        const u = i / Math.max(1, nf - 1), t = mix(0.38, 0.85, u), q = st.at(t)
        let R = H * mix(0.125, 0.08, u) * sz
        let chosen = null
        for (let tries = 0; tries < 5 && !chosen; tries++) {
          const fa = a + i * GOLDEN + tries * 1.25, out = flatDir(fa)
          const pL = Math.max(H * 0.095, R * 0.88)
          const peP = mad(q.p, safeNorm(add(out, [0, 0.22, 0]), out), pL)
          const fDir = safeNorm(add(out, [0, 0.16, 0]), out)
          const ctr = mad(peP, fDir, R * 0.45)
          if (placed.fits(ctr, R * 1.12, 1.05) && clearOfSpires(ctr, R * 1.02)) chosen = { out, pL, peP, fDir, ctr }
          else if (tries === 2) R *= 0.84
        }
        if (!chosen) continue
        placed.add(chosen.ctr, R * 1.12)
        const ped = wood(ctx, m, [q.p, chosen.peP], v => q.r * 0.42, {
          sides: 4, cap: 'none', bind: v => [clamp(q.flex + v * 0.05), q.phase], color: () => pal.stemAt(0.6),
        })
        const pe = ped.at(1)
        hibiscusHead(ctx, m, faceFrame(pe.p, chosen.fDir, UP), R, { bind: [pe.flex, pe.phase], ph })
      }
      // Broad petiolate palmately-lobed mallow leaves around the lower stalk (clear of blooms).
      for (let i = 0; i < 6; i++) {
        const t = mix(0.05, 0.34, i / 5), q = st.at(t), la = a + i * GOLDEN, out = flatDir(la)
        const petL = H * mix(0.09, 0.05, i / 5), petEnd = add(q.p, [out[0] * petL, petL * 0.28, out[2] * petL])
        const lL = H * mix(0.19, 0.12, i / 5), lDir = safeNorm([out[0] * 0.92, 0.14, out[2] * 0.92], out)
        if (!leafClear(placed, petEnd, lDir, UP, lL, lL * 0.86, H * 0.018)) continue
        const pet = wood(ctx, m, [q.p, petEnd], () => q.r * 0.26, {
          sides: 4, cap: 'none', bind: v => [clamp(q.flex + v * 0.04), q.phase], color: () => pal.stemAt(0.32),
        })
        const pe = pet.at(1)
        simpleLeaf(ctx, m, pe.p, lDir, UP, lL, lL * 0.86, {
          bind: [pe.flex, pe.phase], phase: ph, gloss: 0.48, lobes: 5, teeth: 5, heart: 0.65, rounded: 0.8, droop: 0.42, dark: 0.68, edgeGlow: 0.12, nu: 7, nv: 8,
        })
      }
      // Unopened fluted spiral hibiscus buds crowning the hollyhock spire apex.
      for (let b = 0; b < 3; b++) {
        const bt = mix(0.93, 0.99, b / 2), bq = st.at(bt), ba = a + (b + 1) * GOLDEN
        const bd = safeNorm(add(flatDir(ba), [0, 1.35 + b * 0.5, 0]), UP), bR = H * mix(0.05, 0.03, b / 2) * sz
        m.at(rightFrame(bq.p, bd), bR).bind(bq.flex, bq.phase)
        turned(m, [0, -0.15, 0], UP, 1, [[0, 0], [0.45, 0.25], [0.58, 0.8], [0.42, 1.45], [0.18, 2.05], [0, 2.35]], {
          sides: ctx.sides(7), section: (ang, v) => 1 + 0.1 * Math.cos(ang * 5 + v * 3.5),
          paint: v => m.flex(0.08, smooth(0.1, 1, v), ph).skin(0.65, 0.55).ink(v < 0.32 ? pal.leafAt(0.2 + v) : pal.discAt(0.2 + v * 0.7), 0.58 + 0.42 * v).glow(pal.glow, smooth(0.45, 1, v) * 0.55 * ctx.lit),
        })
        m.at()
      }
    }
  } else {
    // Tropical branching bush, swamp mallow clump, or pendant lantern-hibiscus canes.
    const pendant = plan === 'pendant', swamp = plan === 'swamp'
    const nBranches = Math.max(3, Math.round(clamp(g.arms, 3, 6)))
    const headR = H * (swamp ? 0.19 : 0.155) * sz / Math.max(1, nBranches ** 0.18)
    const leafJobs = []
    for (let i = 0; i < nBranches; i++) {
      const q = nBranches > 1 ? i / (nBranches - 1) : 0, a = a0 + i / nBranches * TAU + rng.range(-0.18, 0.18)
      const out = flatDir(a), side = [-out[2], 0, out[0]], ph = i / nBranches
      const L = H * (pendant ? rng.range(0.95, 1.25) : mix(0.96, 0.62, q)) * rng.range(0.9, 1.08)
      const tilt = mix(0.22, 0.62, q * g.spread + 0.18)
      const arch = pendant ? 1.55 : swamp ? 0.45 : 0.62
      const N = ctx.k(14, 7), pts = []
      let p = [out[0] * H * 0.035, 0, out[2] * H * 0.035], d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
      for (let j = 0; j <= N; j++) {
        const t = j / N; pts.push(p); p = mad(p, d, L / N)
        d = rotate(d, side, -(arch * (0.25 + 1.05 * t)) / N)
        d = safeNorm(add(d, mul(rng.dir(), 0.05 / N)), d)
      }
      const st = wood(ctx, m, pts, t => r0 * (1.2 - t * 0.58) * (1 + 0.45 * Math.exp(-t * 14)), {
        sides: 8, bind: t => [clamp(t * 0.72), ph], skin: [0.3, 0.58],
        color: t => pal.stemAt(clamp(0.1 + t * 0.68)), cap: 'none',
      })
      const end = st.at(1)
      const fDir = pendant ? safeNorm(add(DOWN, mul(out, 0.28)), DOWN) : swamp ? safeNorm(add(UP, mul(out, 0.42)), UP) : safeNorm(add(out, [0, 0.35, 0]), out)
      let R = headR * rng.range(0.88, 1.1)
      if (!placed.fits(mad(end.p, fDir, R * 0.45), R * 1.12, 1.04)) R *= 0.8
      placed.add(mad(end.p, fDir, R * 0.45), R * 1.12)
      hibiscusHead(ctx, m, faceFrame(end.p, fDir, UP), R, { pendant, bind: [end.flex, end.phase], ph })
      const nl = lod(ctx, 5, 3, 0.45)
      for (let k = 0; k < nl; k++) {
        const t = mix(0.2, 0.72, k / Math.max(1, nl - 1)), bq = st.at(t), sg = k % 2 ? 1 : -1
        const lSide = safeNorm(cross(bq.dir, UP), perp(bq.dir))
        const lDir = safeNorm(add(add(mul(lSide, sg * 0.88), mul(bq.dir, 0.28)), [0, 0.08, 0]), lSide)
        const lL = H * rng.range(0.14, 0.21) * (1.15 - t * 0.32)
        leafJobs.push({ bq, lDir, lL, ph })
      }
    }
    // Lush glossy petiolate hibiscus leaves placed AFTER blooms so they stay strictly clear of beating funnels.
    for (const { bq, lDir, lL, ph } of leafJobs) {
      const petEnd = mad(bq.p, lDir, lL * 0.26)
      if (!leafClear(placed, petEnd, lDir, UP, lL, lL * 0.72, H * 0.018)) continue
      const pet = wood(ctx, m, [bq.p, petEnd], () => bq.r * 0.28, {
        sides: 4, cap: 'none', bind: v => [clamp(bq.flex + v * 0.03), bq.phase], color: () => pal.stemAt(0.35),
      })
      const pe = pet.at(1)
      simpleLeaf(ctx, m, pe.p, lDir, UP, lL, lL * 0.72, {
        bind: [pe.flex, pe.phase], phase: ph, gloss: 0.84, teeth: 8, lobes: swamp ? 3 : 0, heart: 0.45, rounded: 0.55, droop: 0.46, dark: 0.68, edgeGlow: 0.16, veinGlow: 0.1, nu: 6, nv: 7,
      })
    }
  }
  m.at()
}

// ============================================================================
// 7. TRUMPETCROWNS — daffodils, narcissus, snowdrops & amaryllis rising from lit bulbs
// ============================================================================

/** Daffodil / narcissus / amaryllis star-and-trumpet head: 6 star tepals + glowing fluted corona trumpet. */
function daffodilHead(ctx, m, f, R, { cupLen = 0.72, cupWide = 0.42, amaryllis = false, bind = [0.55, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.07, 1.45)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Swollen ovary snug on f.o continuing forward into a perianth tube so tepals, corona and stamens all anchor solidly.
  turned(m, [0, -0.09, 0], UP, 0.16, [[0, 0], [0.7, 0.25], [1, 0.82], [0.82, 1.45], [0.96, 1.85], [0.92, 2.08], [0, 2.0]], {
    sides: 8, paint: v => { fx([0, -0.09 + v * 0.34, 0]); m.skin(0.35, 0.55).ink(v < 0.65 ? pal.leafAt(0.2 + v * 0.45) : pal.discAt(0.25 + v * 0.35)).glow() },
  })
  // Papery translucent spathe hood rising cleanly above the ovary elbow (forward of the scape stalk!).
  shapedPetal(ctx, m, aroundFrame(f, -Math.PI * 0.5, 1.48, R * 0.13, R * 0.02), R * 0.46, {
    width: 0.22, at: 0.38, claw: 0.1, cup: 0.55, reflex: -0.22, point: 1, nu: 4, nv: 5, phase: ph, pivot, flex: fx,
    paint: (s, v) => m.skin(0.75, 0.35).ink(lerp3(pal.rim, pal.stemAt(0.7), 0.5), 0.65 + 0.35 * v).glow(pal.glow, (1 - v) * 0.22 * lit),
  })
  // 6 alternating crisp luminous star tepals (outer whorl of 3 + inner whorl of 3).
  const tilt = amaryllis ? 0.92 : 1.44
  for (let w = 0; w < 2; w++) {
    for (let i = 0; i < 3; i++) {
      const a = (i + w * 0.5) / 3 * TAU
      shapedPetal(ctx, m, aroundFrame(f, a, tilt - w * 0.08, R * 0.11, R * (0.14 + w * 0.03)), R * (amaryllis ? 1.12 : 1.0), {
        width: amaryllis ? 0.36 : 0.38, at: 0.48, claw: 0.11, cup: amaryllis ? 0.38 : 0.24, reflex: amaryllis ? 0.38 : 0.12,
        point: 1, ruffle: 0.06, waves: 3, nu: 6, nv: 7, phase: ph, pivot, flex: fx,
        paint: (s, v) => {
          const ax = Math.abs(s), mid = Math.exp(-((ax / 0.16) ** 2)), edge = smooth(0.8, 1, Math.max(ax, v))
          const base = amaryllis ? pal.discAt(clamp(0.28 + v * 0.65)) : lerp3(pal.discAt(clamp(0.42 + v * 0.52)), [1, 0.98, 0.92], 0.36)
          const c = lerp3(base, pal.rim, edge * 0.35 + mid * 0.18)
          m.skin(0.78, 0.48, 0.14).ink(c, 0.55 + 0.45 * v)
            .glow(pal.glow, clamp(mid * 0.28 * (1 - v * 0.4) + edge * 0.24) * lit)
        },
      })
    }
  }
  // Signature central fluted, frilled glowing trumpet corona with bold accent contrast against the star tepals!
  m.at(f, R).anchor(f.o, f.y)
  const waves = 12, nu = ctx.k(32, 16), nv = ctx.k(12, 6), cH = amaryllis ? 0.32 : cupLen
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU
    const fl = 1 + 0.09 * Math.cos(a * waves) * smooth(0.18, 1, v)
    const frill = smooth(0.68, 1, v) ** 1.4
    const flare = mix(0.14, cupWide * (1 + 0.55 * frill), v ** 0.78) * fl
    const h = 0.15 + v * cH + frill * 0.09 * Math.sin(a * waves)
    return [Math.cos(a) * flare, h, Math.sin(a) * flare]
  }, {
    loop: true, thin: true,
    paint: (u, v, p) => {
      const a = u * TAU, rib = Math.abs(Math.cos(a * waves * 0.5)) ** 6, rim = smooth(0.76, 1, v)
      const rich = lerp3(pal.discAt(0.08), pal.glow2, 0.62)
      const c = lerp3(rich, pal.tip, clamp(v * 0.38 + rim * 0.58))
      fx(p); m.skin(0.85, 0.72, 0.28).ink(c, 0.46 + 0.54 * v)
        .glow(rim > 0.3 ? pal.glow2 : pal.glow, clamp(rim * 0.95 + rib * 0.48 + (1 - v) * 0.35) * lit)
    },
  })
  // Glowing stamens inside the trumpet (sweeping long past the rim on amaryllis!).
  const stL = amaryllis ? 1.15 : cH * 0.78
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, out = [Math.cos(a), 0, Math.sin(a)]
    const end = [out[0] * (amaryllis ? 0.36 : 0.14), 0.18 + stL, out[2] * (amaryllis ? 0.36 : 0.14)]
    tube(m, [[out[0] * 0.04, 0.16, out[2] * 0.04], [out[0] * (amaryllis ? 0.2 : 0.09), 0.18 + stL * 0.55, out[2] * (amaryllis ? 0.2 : 0.09)], end], {
      keepRoot: true, sides: 3, cap: 'none', radius: () => 0.014,
      paint: (t, ang, p) => { fx(p); m.skin(0.7, 0.7).ink(pal.threadAt(t)).glow(pal.glow, t * 0.45 * lit) },
    })
    turned(m, mad(end, UP, -0.015), UP, 0.044, PROFILES.drop, {
      sides: 5, paint: () => { fx(end); m.skin(0.8, 0.95).ink(pal.tip).glow(pal.glow2, 0.92 * lit) },
    })
  }
  m.at()
}

/** Nodding snowdrop lantern head: 3 sweeping outer teardrop wing-tepals + 3 shorter notched inner glowing heart-cup petals. */
function snowdropHead(ctx, m, f, R, { bind = [0.55, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.07, 1.35)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  turned(m, [0, -0.09, 0], UP, 0.16, [[0, 0], [0.78, 0.35], [1, 0.85], [0.82, 1.4], [0.68, 1.62], [0, 1.7]], {
    sides: 8, paint: v => { fx([0, -0.09 + v * 0.28, 0]); m.skin(0.4, 0.6).ink(pal.leafAt(0.28 + v * 0.4)).glow() },
  })
  // 3 long, sweeping pearlescent white/lit outer teardrop wing-tepals.
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, 0.62, R * 0.09, R * 0.08), R * 1.15, {
      width: 0.36, at: 0.62, claw: 0.07, cup: 0.68, reflex: -0.05, nu: 6, nv: 8, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const edge = smooth(0.78, 1, Math.max(Math.abs(s), v))
        const c = lerp3(pal.rim, pal.thread, 0.45 + v * 0.35)
        m.skin(0.86, 0.68, 0.32).ink(c, 0.62 + 0.38 * v).glow(pal.glow, (0.18 + edge * 0.45) * lit)
      },
    })
  }
  // 3 shorter notched inner lantern petals marked with vivid glowing heart-chevrons!
  for (let i = 0; i < 3; i++) {
    const a = (i + 0.5) / 3 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, 0.24, R * 0.05, R * 0.1), R * 0.64, {
      width: 0.34, at: 0.68, claw: 0.1, cup: 1.05, reflex: -0.18, notch: 0.14, nu: 6, nv: 7, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const ax = Math.abs(s)
        const heart = smooth(0.58, 0.85, v) * smooth(0.72, 0.2, Math.abs(ax - (1 - v) * 1.2))
        const c = lerp3(pal.thread, pal.glow2, heart * 0.9)
        m.skin(0.88, 0.72, 0.2).ink(c, 0.58 + 0.42 * v).glow(pal.glow2, clamp(heart * 0.95 + (1 - v) * 0.2) * lit)
      },
    })
  }
  m.at()
}

/** 7. TRUMPETCROWNS — spring bulb daffodils, poet's narcissus, nodding snowdrops & giant amaryllis. */
export function buildTrumpetcrown(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ daffodil: 3.5, snowdrop: 2.8, narcissus: 2.4, amaryllis: 2 }))
  const snow = plan === 'snowdrop', amaryllis = plan === 'amaryllis'
  const r0 = clamp(H * g.girth, H * 0.008, H * 0.024), a0 = rng.range(0, TAU)
  const sz = clamp(g.tipSize, 0.75, 1.3), cupLen = clamp(g.trumpet ?? 0.72, 0.3, 1.05)

  // Partially emergent glowing papery bulb-crown grounded cleanly at y = 0.
  const bulbR = H * (amaryllis ? 0.1 : 0.072)
  m.at().bind(0, 0).flex(0)
  surface(m, ctx.k(20, 10), ctx.k(10, 5), (u, v) => {
    const a = u * TAU, r = bulbR * Math.sin(v * Math.PI) ** 0.72 * (1 + 0.06 * Math.cos(a * 8))
    return [Math.cos(a) * r, v * bulbR * 1.45, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const rib = Math.abs(Math.cos(u * TAU * 6)) ** 10
      const c = lerp3(pal.stemAt(0.12 + v * 0.35), pal.rim, v * 0.35 + rib * 0.25)
      m.root([0, 0, 0], UP, false).skin(0.45, 0.4).ink(ctx.mark(c, p, v), 0.55 + 0.45 * v).glow(pal.glow, rib * 0.45 * lit)
    },
  })
  groundRoots(ctx, m, foot(bulbR))

  // Graceful tuft of linear spring-bulb strap leaves fanning outward below the blossoms so no blade ever stabs a flower!
  const nBlades = lod(ctx, snow ? 10 : 13, 6, 0.45)
  for (let i = 0; i < nBlades; i++) {
    const a = a0 + i * GOLDEN, q = i / Math.max(1, nBlades - 1)
    const bL = H * mix(0.56, 0.32, q) * rng.range(0.88, 1.1)
    const bW = H * (amaryllis ? 0.04 : snow ? 0.019 : 0.026)
    strapBlade(ctx, m, [Math.cos(a) * bulbR * 0.55, bulbR * 0.3, Math.sin(a) * bulbR * 0.55], a, bL, bW, {
      pitch: mix(0.24, 0.58, q * g.spread + 0.14), arch: snow ? 1.15 : 0.78, ph: i / nBlades,
      edgeGlow: 0.16, tipGlow: 0.28, tone: -0.06, nv: 8,
    })
  }

  // Smooth leafless scapes rising cleanly from the bulb crown into smooth shepherd's-crook arcs!
  const placed = packer()
  const nScapes = amaryllis ? 1 : plan === 'narcissus' ? rng.int(1, 2) : rng.int(3, 4)
  for (let i = 0; i < nScapes; i++) {
    const q = nScapes > 1 ? i / (nScapes - 1) : 0
    const a = nScapes === 1 ? FACE : a0 + i / nScapes * TAU + rng.range(-0.18, 0.18)
    const out = flatDir(a), ph = i / Math.max(1, nScapes)
    const hS = H * mix(0.96, 0.72, q) * rng.range(0.94, 1.04)
    const reach = nScapes === 1 ? H * 0.08 : H * (0.18 + q * 0.16)
    const base = [out[0] * bulbR * 0.35, bulbR * 0.5, out[2] * bulbR * 0.35]
    const pts = snow
      ? curve([
          base,
          [out[0] * reach * 0.3, hS * 0.48, out[2] * reach * 0.3],
          [out[0] * reach * 0.78, hS * 0.92, out[2] * reach * 0.78],
          [out[0] * (reach + H * 0.042), hS + H * 0.044, out[2] * (reach + H * 0.042)],
          [out[0] * (reach + H * 0.095), hS + H * 0.022, out[2] * (reach + H * 0.095)],
          [out[0] * (reach + H * 0.125), hS - H * 0.036, out[2] * (reach + H * 0.125)],
        ], ctx.k(26, 12))
      : curve([
          base,
          [out[0] * reach * 0.35, hS * 0.54, out[2] * reach * 0.35],
          [out[0] * reach * 0.92, hS * 0.96, out[2] * reach * 0.92],
          [out[0] * (reach + H * 0.055), hS + H * 0.015, out[2] * (reach + H * 0.055)],
        ], ctx.k(18, 8))
    const st = wood(ctx, m, pts, t => r0 * (amaryllis ? 1.55 : 1.05) * (1.15 - t * 0.38), {
      sides: 8, cap: 'none', bind: t => [clamp(t * 0.72), ph], skin: [0.42, 0.55],
      color: t => pal.leafAt(clamp(0.18 + t * 0.52)),
    })
    const e = st.at(1)
    if (snow) {
      // Soft curving papery spathe hood arching gently off the shepherd's-crook elbow!
      const crest = st.at(0.74)
      shapedPetal(ctx, m, leafFrame(crest.p, safeNorm(add(crest.dir, [0, 0.55, 0]), UP), out), H * 0.088, {
        width: 0.24, at: 0.38, claw: 0.1, cup: 0.65, reflex: 0.24, point: 1, nu: 4, nv: 5, phase: ph, sway: 0.04, stem: true,
        paint: (s, v) => m.bind(crest.flex, crest.phase).skin(0.76, 0.35).ink(pal.rim, 0.65 + 0.35 * v).glow(pal.glow, (1 - v) * 0.22 * lit),
      })
      const fDir = safeNorm(add(DOWN, mul(out, 0.3)), DOWN)
      let R = H * 0.14 * sz
      if (!placed.fits(mad(e.p, fDir, R * 0.55), R * 0.92, 1.04)) R *= 0.8
      placed.add(mad(e.p, fDir, R * 0.55), R * 0.92)
      snowdropHead(ctx, m, rightFrame(e.p, fDir), R, { bind: [e.flex, e.phase], ph })
    } else if (plan === 'narcissus' || amaryllis) {
      const k = amaryllis ? rng.int(2, 3) : rng.int(3, 4)
      for (let j = 0; j < k; j++) {
        const ba = a + (j + 0.25) / k * TAU + rng.range(-0.1, 0.1), bOut = flatDir(ba)
        const R = H * (amaryllis ? 0.142 : 0.105) * sz
        const pedL = Math.max(H * 0.115, R * (amaryllis ? 1.22 : 1.02))
        const pe = add(e.p, add(mul(bOut, pedL), [0, amaryllis ? 0.04 * H : 0.018 * H, 0]))
        const fDir = safeNorm(add(bOut, [0, amaryllis ? 0.18 : -0.06, 0]), bOut)
        if (placed.tryAdd(mad(pe, fDir, R * 0.45), R * 0.94, 1.02) < 0) continue
        const ped = wood(ctx, m, [e.p, add(lerp(e.p, pe, 0.5), [0, pedL * 0.22, 0]), pe], () => r0 * 0.55, {
          sides: 5, cap: 'none', bind: t => [clamp(e.flex + t * 0.06), e.phase], color: () => pal.leafAt(0.55),
        })
        const tip = ped.at(1)
        daffodilHead(ctx, m, faceFrame(tip.p, fDir, UP), R, {
          cupLen: 0.34, cupWide: amaryllis ? 0.34 : 0.48, amaryllis, bind: [tip.flex, tip.phase], ph,
        })
      }
    } else {
      const fDir = safeNorm(add(out, [0, -0.16, 0]), out)
      let R = H * 0.16 * sz
      if (!placed.fits(mad(e.p, fDir, R * 0.45), R * 1.02, 1.04)) R *= 0.8
      placed.add(mad(e.p, fDir, R * 0.45), R * 1.02)
      daffodilHead(ctx, m, faceFrame(e.p, fDir, UP), R, {
        cupLen, cupWide: 0.42, bind: [e.flex, e.phase], ph,
      })
    }
  }
  m.at()
}
