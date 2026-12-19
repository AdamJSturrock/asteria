// Woody gaps-flora builders: arilwood (yews & junipers), briarrose (wild rose bushes), waxbloom (camellias & gardenias).
import {
  UP, DOWN, GOLDEN, TAU, add, aroundDir, aroundFrame, clamp, cross, curve, dot, faceFrame,
  flares, flatDir, foot, glassTurned, groundRoots, headFlex, leafClear, leafFrame, len, lerp, lerp3, lod, mad, mix, mound, mul,
  noise, norm, packer, perp, PROFILES, rightFrame, rooted, rotate, safeNorm, shade, shapedPetal,
  simpleLeaf, smooth, steer, sub, surface, tube, turned, walk, wood,
} from './gaps-flora.js'

const HOOK = [[0, -0.35], [0.55, 0], [0.42, 0.7], [0.26, 1.8], [0.1, 3.1], [0, 4.1]]
const NEEDLE_BLADE = (ctx, m, o, d, side, L, W, bind, ph, sway, tone, juniper) => {
  const { pal, lit } = ctx, up = safeNorm(cross(side, d), UP)
  m.at().bind(bind[0], bind[1])
  surface(m, 2, 2, (u, v) => {
    const s = (u - 0.5) * 2, w = W * (1 - v ** 1.7) * (0.45 + 0.55 * smooth(0, 0.18, v))
    const droop = -L * (juniper ? 0.08 : 0.14) * v * v, keel = (1 - Math.abs(s)) * W * 0.35
    return add(mad(o, d, L * v), add(mul(side, s * w), mul(up, droop + keel)))
  }, {
    thin: true,
    paint: (u, v, p) => {
      const ax = Math.abs((u - 0.5) * 2), tip = smooth(0.75, 1, v)
      const c = pal.leafAt(clamp(0.05 + tone + v * 0.4 + (juniper ? 0.14 : 0)))
      m.root(p, UP, false).flex(sway, v, ph).skin(0.3, 0.55, juniper ? 0.24 : 0.06)
        .ink(shade(c, 0.52 + 0.38 * v), 0.5 + 0.5 * v)
        .glow(pal.glow, (tip * 0.18 + (1 - ax) * 0.04) * lit)
    },
  })
}

/** Open translucent fleshy berry-aril chalice cradling a dark glossy inner seed with a glowing meridian ring. */
function arilCup(ctx, m, attachP, dir, R, bind, ph, juniper = false) {
  const { pal, lit } = ctx, f = rightFrame(attachP, dir)
  const sw = 0.16, al = y => clamp(y / 1.45)
  m.at(f, R).bind(bind[0], bind[1])
  // Short stalk + basal scale collar anchoring deeply into both twig and inner seed.
  turned(m, [0, -0.35, 0], UP, 0.26, [[0, 0], [0.85, 0.5], [1.15, 1.4], [0.95, 2.0], [0, 2.3]], {
    sides: ctx.sides(5),
    paint: v => m.flex(sw, al(-0.35 + v * 0.6), ph).skin(0.25, 0.45).ink(pal.stemAt(0.25 + v * 0.45), 0.65).glow(),
  })
  // Inner dark glossy seed with a blazing meridian ring visible through the glass berry cup.
  const seedY = juniper ? 0.54 : 0.62
  surface(m, ctx.k(8, 5), ctx.k(6, 4), (u, v) => {
    const a = u * TAU, b = v * Math.PI, r = Math.sin(b) * (juniper ? 0.46 : 0.44)
    return [Math.cos(a) * r, seedY - Math.cos(b) * 0.5, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const ring = Math.exp(-(((v - 0.56) / 0.1) ** 2)), topEye = smooth(0.75, 1, v)
      const c = lerp3(shade(pal.base, 0.35), pal.throat, 0.35 + 0.4 * topEye)
      m.flex(sw, al(p[1]), ph).skin(0.2, 0.96, 0.35).ink(c, 0.75 + 0.25 * v)
        .glow(ring > 0.4 ? pal.glow2 : pal.glow, clamp(ring * 0.95 + topEye * 0.45) * lit)
    },
  })
  // Translucent fleshy open-cup yew aril (double-walled back to the seed base so zero glass open edges remain).
  const nu = ctx.k(12, 6), nv = ctx.k(10, 5)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU
    if (juniper) {
      const b = v * Math.PI, lobe = 1 + 0.12 * Math.cos(a * 3) * Math.sin(b)
      const r = Math.sin(b) * 0.86 * lobe
      return [Math.cos(a) * r, 0.1 + (1 - Math.cos(b)) * 0.8, Math.sin(a) * r]
    }
    const r = v < 0.08 ? mix(0, 0.42, v / 0.08)
      : v < 0.65 ? mix(0.42, 0.98, Math.sin((v - 0.08) / 0.57 * Math.PI * 0.5) ** 0.78)
      : v < 0.88 ? mix(0.98, 0.48, smooth(0.65, 0.88, v))
      : mix(0.48, 0, (v - 0.88) / 0.12)
    const y = v < 0.72 ? 0.08 + (v / 0.72) * 1.32
      : v < 0.88 ? mix(1.4, 0.62, (v - 0.72) / 0.16)
      : mix(0.62, 0.32, (v - 0.88) / 0.12)
    return [Math.cos(a) * r * (1 + 0.04 * Math.cos(a * 5)), y, Math.sin(a) * r * (1 + 0.04 * Math.cos(a * 5))]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const a = u * TAU, rim = smooth(0.68, 0.95, v), vein = Math.abs(Math.cos(a * (juniper ? 3 : 5) * 0.5)) ** 12
      const c = juniper ? lerp3(pal.discAt(0.55 + v * 0.35), pal.rim, 0.35 + rim * 0.4) : pal.discAt(clamp(0.18 + v * 0.72))
      m.flex(sw, al(p[1]), ph).skin(0.84 - rim * 0.2, 0.98, juniper ? 0.45 : 0.25)
        .ink(c, 0.82 + 0.18 * v)
        .glow(rim > 0.35 ? pal.glow2 : pal.glow, clamp(rim * 0.75 + vein * 0.45 + 0.15) * lit)
    },
  })
  m.at()
}

/** Flat two-ranked feathery yew needle spray (or scale-tuft on juniper), with optional glowing arils beneath. */
function yewSpray(ctx, m, base, dir, L, { bind, ph, juniper = false, arilChance = 0.65, droop = 0.25 } = {}) {
  const { rng, pal, height: H } = ctx
  const f = leafFrame(base, dir, UP)
  const N = ctx.k(7, 4), pts = []
  let p = base, d = f.y
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    p = mad(p, d, L / N)
    if (p[1] < H * 0.06 && i > 0) { p = [p[0], H * 0.06, p[2]]; d = safeNorm([d[0], 0.12, d[2]], f.x) }
    d = safeNorm(add(d, [0, -droop * (0.4 + t) / N, 0]), d)
  }
  const r0 = Math.max(H * 0.0022, L * 0.018), drift = rng.range(-0.04, 0.04)
  // Build the spray shoot as a living stem so needles and arils ride it cleanly with zero slip.
  const twig = wood(ctx, m, pts, t => r0 * (1.1 - t * 0.75), {
    sides: 4, cap: 'point', closeBase: false, skin: [0.28, 0.45],
    bind: t => [clamp(bind[0] + t * 0.12), bind[1] + drift * t],
    color: t => pal.stemAt(0.25 + t * 0.45),
  })
  const pairs = lod(ctx, juniper ? 6 : 9, 4, 0.45)
  for (let i = 0; i < pairs; i++) {
    const t = mix(0.08, 0.96, i / Math.max(1, pairs - 1)), sq = twig.at(t)
    const lf = leafFrame(sq.p, sq.dir, UP), env = Math.sin(Math.PI * clamp(0.14 + t * 0.84)) ** 0.52
    const nL = L * (juniper ? 0.34 : 0.42) * env * rng.range(0.85, 1.15)
    const nW = nL * (juniper ? 0.3 : 0.21)
    for (const sg of [-1, 1]) {
      const nd = safeNorm(add(add(mul(lf.x, sg * (juniper ? 0.65 : 0.88)), mul(lf.y, juniper ? 0.7 : 0.44)), mul(lf.z, juniper ? 0.28 : 0.06)), lf.x)
      NEEDLE_BLADE(ctx, m, sq.p, nd, lf.y, nL, nW, [sq.flex, sq.phase], ph + t * 0.12, nL * 0.22, rng.range(-0.06, 0.08), juniper)
    }
    if (juniper || i % 2 === 0) {
      const upD = safeNorm(add(mul(lf.y, 0.62), mul(lf.z, juniper ? 0.78 : 0.42)), lf.z)
      NEEDLE_BLADE(ctx, m, sq.p, upD, lf.x, nL * (juniper ? 0.88 : 0.68), nW * 0.92, [sq.flex, sq.phase], ph + t * 0.15, nL * 0.2, 0.06, juniper)
    }
  }
  if (rng.chance(arilChance)) {
    const sq = twig.at(rng.range(0.35, 0.82))
    const aR = clamp(L * rng.range(0.105, 0.155), H * 0.013, H * 0.032)
    const upOnly = juniper || sq.p[1] < aR * 2.4
    const aDir = upOnly ? safeNorm(add(UP, mul(rng.dir(), 0.42)), UP) : safeNorm(add(DOWN, mul(f.x, rng.range(-0.32, 0.32))), DOWN)
    arilCup(ctx, m, sq.p, aDir, aR, [sq.flex, sq.phase], ph + 0.1, juniper)
  }
  m.at()
}

/** 1. ARILWOODS — ancient fluted yews, gnarled junipers & weeping rimu studded with glass berry-arils. */
export function buildArilwood(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ churchyard: 3.5, juniper: 2.5, rimu: 2.2, candelabra: 2.2 }))
  const juniper = plan === 'juniper', rimu = plan === 'rimu'
  const r0 = clamp(H * g.girth, H * 0.025, H * 0.1), flutes = rng.int(6, 9), tw = rng.range(-1.8, 1.8), o = rng.range(0, 80)
  const barkCol = (t, a, p) => {
    const fl = Math.abs(Math.cos(a * flutes * 0.5)) ** 2.2
    const c = shade(pal.stemAt(clamp(0.06 + t * 0.55)), 0.58 + 0.42 * (1 - fl * 0.65))
    return juniper ? lerp3(c, pal.rim, smooth(0.65, 1, noise(a * 2 + o, p[1] / H * 5, 0)) * 0.32) : c
  }
  const barkGlow = (t, a) => {
    const groove = Math.max(0, -Math.cos(a * flutes)) ** 8
    return [pal.glow, groove * (0.28 + 0.35 * (1 - t)) * lit]
  }
  groundRoots(ctx, m, foot(r0 * 1.4))
  flares(ctx, m, [0, 0, 0], r0 * 1.15, rng.int(5, 7), { reach: [2.2, 4.0], dark: 0.72, glow: 0.06 })

  const trunks = [], nTrunks = plan === 'candelabra' ? rng.int(3, 4) : 1
  const windA = rng.range(0, TAU), wind = flatDir(windA)
  for (let ti = 0; ti < nTrunks; ti++) {
    const a = ti / nTrunks * TAU + rng.range(-0.3, 0.3)
    const start = nTrunks > 1 ? [Math.cos(a) * r0 * 0.55, 0, Math.sin(a) * r0 * 0.55] : [0, 0, 0]
    const lean = juniper ? rng.range(0.32, 0.58) : nTrunks > 1 ? rng.range(0.18, 0.32) : rng.range(0.04, 0.14)
    const lDir = juniper ? wind : flatDir(a)
    const hT = H * (ti === 0 ? (rimu ? 0.96 : 0.86) : rng.range(0.72, 0.9))
    const N = ctx.k(24, 10), pts = []
    for (let j = 0; j <= N; j++) {
      const t = j / N, swayX = Math.sin(t * 4.2 + o + ti) * r0 * (juniper ? 1.5 : 0.6)
      const swayZ = Math.cos(t * 3.5 + o + ti) * r0 * (juniper ? 1.5 : 0.6)
      pts.push([
        start[0] + lDir[0] * Math.sin(lean) * hT * t ** 1.25 + swayX,
        hT * t * (juniper ? 1 - 0.15 * t * t : 1),
        start[2] + lDir[2] * Math.sin(lean) * hT * t ** 1.25 + swayZ,
      ])
    }
    const rt = r0 * (nTrunks > 1 ? 0.65 : 1) * (rimu ? 0.68 : 1)
    const tr = wood(ctx, m, pts, t => rt * (1 - t * (rimu ? 0.86 : 0.74)) * (1 + 0.85 * Math.exp(-t * 14)), {
      sides: 16, twist: tw, bind: t => [t * 0.42, ti / nTrunks], skin: [0.22, 0.35],
      section: a2 => 1 - 0.16 * Math.abs(Math.cos(a2 * flutes * 0.5)) ** 1.6,
      color: barkCol, glow: barkGlow, cap: 'point',
    })
    trunks.push({ tr, hT, a0: a + o })
  }

  const boughPerTrunk = Math.max(4, Math.round(clamp(g.arms, 4, 10) * (nTrunks > 1 ? 0.42 : 1.0)))
  const sprayCount = clamp(g.sprays ?? 1, 0.6, 1.3)
  for (let ti = 0; ti < trunks.length; ti++) {
    const { tr, hT, a0 } = trunks[ti]
    for (let i = 0; i < boughPerTrunk; i++) {
      const frac = i / Math.max(1, boughPerTrunk - 1)
      const tJoin = mix(rimu ? 0.32 : 0.34, 0.94, frac)
      const q = tr.at(tJoin)
      const az = a0 + i * GOLDEN + rng.range(-0.22, 0.22)
      const out = juniper ? safeNorm(add(flatDir(az), mul(wind, 0.65)), wind) : flatDir(az)
      const bLen = H * mix(rimu ? 0.36 : 0.46, 0.15, frac ** 1.05) * mix(0.75, 1.2, g.spread) * rng.range(0.84, 1.14)
      const lift = rimu ? mix(0.14, 0.35, frac) : juniper ? rng.range(0.18, 0.48) : mix(0.14, 0.56, frac) + rng.range(-0.08, 0.12)
      const bPts = walk(q.p, safeNorm(add(out, [0, lift, 0]), out), bLen, ctx.k(10, 5), (d, s, p) => {
        if (p[1] < H * 0.16) return add([d[0], Math.max(0.18, d[1] + 0.3), d[2]], mul(rng.dir(), 0.04))
        const sag = rimu ? -0.52 * s : juniper ? 0.18 * Math.sin(s * 5 + i) : -0.22 * s + 0.24 * smooth(0.55, 1, s)
        return add(d, add([0, sag / 4, 0], mul(rng.dir(), 0.09)))
      })
      const drift = rng.range(-0.08, 0.08)
      const rb0 = Math.max(q.r * 0.52, H * 0.008)
      const br = wood(ctx, m, bPts, s => rb0 * (1 - s * 0.72) * (1 + 0.45 * Math.exp(-s * 10)), {
        sides: 8, bind: s => [clamp(q.flex + s * 0.35), q.phase + drift * s], skin: [0.22, 0.38],
        color: s => shade(pal.stemAt(clamp(0.14 + tJoin * 0.4 + s * 0.3)), 0.75), cap: 'point',
      })
      // Layered feathery needle sprays fanning along the bough in billowing evergreen clouds.
      const nSp = lod(ctx, Math.round((rimu ? 10 : 8) * sprayCount * (1.18 - frac * 0.3)), 4, 0.45)
      for (let k = 0; k < nSp; k++) {
        const s = mix(0.18, 0.98, (k + 0.5) / nSp), sq = br.at(s)
        const side = safeNorm(cross(sq.dir, UP), perp(sq.dir)), sg = k % 2 ? 1 : -1
        const spPitch = juniper ? rng.range(0.16, 0.46) : rng.range(-0.18, 0.32)
        const spDir = rimu
          ? safeNorm(add(add(mul(side, sg * 0.42), mul(sq.dir, 0.35)), [0, -0.82, 0]), DOWN)
          : safeNorm(add(add(mul(sq.dir, 0.56), mul(side, sg * 0.82)), [0, spPitch, 0]), sq.dir)
        const spL = H * (rimu ? rng.range(0.16, 0.25) : rng.range(0.13, 0.205)) * (1.15 - frac * 0.28)
        yewSpray(ctx, m, sq.p, spDir, spL, {
          bind: [sq.flex, sq.phase], ph: (sq.phase + k * 0.09) % 1, juniper,
          arilChance: clamp(g.arils ?? 0.65, 0.2, 1), droop: rimu ? 0.55 : rng.range(0.18, 0.34),
        })
      }
      // Terminal fan tuft at the bough tip so branches finish in dense evergreen plumes.
      const bt = br.at(0.98)
      yewSpray(ctx, m, bt.p, safeNorm(add(bt.dir, [0, rimu ? -0.65 : 0.12, 0]), bt.dir), H * 0.13, {
        bind: [bt.flex, bt.phase], ph: bt.phase, juniper, arilChance: 0.55, droop: rimu ? 0.5 : 0.2,
      })
    }
    // Crown leader tuft at top of trunk.
    const top = tr.at(0.98)
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU + a0, spDir = safeNorm([Math.cos(a) * 0.72, 0.68, Math.sin(a) * 0.72], UP)
      yewSpray(ctx, m, top.p, spDir, H * 0.11, {
        bind: [top.flex, top.phase], ph: k / 5, juniper, arilChance: 0.7, droop: 0.15,
      })
    }
  }
  m.at()
}

// ============================================================================
// 2. BRIARROSES — prickly arching wild rose bushes with layered blooms & glowing rosehips
// ============================================================================

/** Pinnate 5-leaflet serrated wild rose leaf growing off a cane. */
function roseLeaf(ctx, m, o, dir, L, bind, ph) {
  const { pal } = ctx, f = leafFrame(o, dir, UP)
  const pts = [o, mad(o, f.y, L * 0.5), mad(mad(o, f.y, L), f.z, -L * 0.12)]
  // Build rachis as a slim stem continuing the cane's bind so every leaflet stays locked to it.
  const rachis = wood(ctx, m, pts, t => L * 0.022 * (1.1 - t * 0.65), {
    sides: 4, cap: 'point', closeBase: false, skin: [0.35, 0.5],
    bind: t => [clamp(bind[0] + t * 0.08), bind[1]],
    color: t => pal.stemAt(0.4 + t * 0.35),
  })
  for (const frac of [0.36, 0.72]) {
    const q = rachis.at(frac)
    for (const sg of [-1, 1]) {
      const ld = safeNorm(add(add(mul(f.x, sg * 0.85), mul(q.dir, 0.52)), mul(f.z, -0.08)), f.x)
      simpleLeaf(ctx, m, q.p, ld, f.z, L * 0.42, L * 0.23, { bind: [q.flex, q.phase], phase: ph, gloss: 0.62, teeth: 5, droop: 0.25, dark: 0.74, edgeGlow: 0.14, veinGlow: 0.1, nu: 4, nv: 5 })
    }
  }
  const end = rachis.at(1)
  simpleLeaf(ctx, m, end.p, end.dir, f.z, L * 0.48, L * 0.27, { bind: [end.flex, end.phase], phase: ph, gloss: 0.62, teeth: 6, droop: 0.28, dark: 0.74, edgeGlow: 0.18, veinGlow: 0.12, nu: 4, nv: 5 })
}

/** Open cupped wild rose blossom with 2-3 layered whorls, star sepals & glowing stamen crucible. */
function wildRose(ctx, m, f, R, { layers = 2, ph = 0, bind = [0.4, 0] } = {}) {
  const { pal, rng, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.08, 1.3)
  m.at().bind(bind[0], bind[1])
  // Plump urn hypanthium cup snug on f.o and extending up into the floral core so every petal embeds solidly.
  m.at(f, R).anchor(f.o, f.y)
  turned(m, [0, -0.1, 0], UP, 0.18, [[0, 0], [0.7, 0.25], [1.02, 0.85], [0.92, 1.45], [0.65, 1.85], [0, 1.95]], {
    sides: ctx.sides(8),
    paint: v => { fx([0, -0.1 + v * 0.35, 0]); m.skin(0.35, 0.55).ink(pal.stemAt(0.3 + v * 0.45), 0.6 + 0.4 * v).glow() },
  })
  // 5 spreading pointed star sepals.
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.2
    shapedPetal(ctx, m, aroundFrame(f, a, 1.62, R * 0.14, R * 0.05), R * 0.65, {
      width: 0.15, at: 0.3, claw: 0.07, cup: 0.22, reflex: 0.3, point: 1, nu: 4, nv: 5, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.4, 0.45).ink(pal.leafAt(0.18 + v * 0.45), 0.55 + 0.45 * v).glow(),
    })
  }
  // Cupped layered wild rose petals (5 outer broad notched cups + inner upright cupped layer).
  for (let j = 0; j < layers; j++) {
    const n = j === 0 ? 5 : 6, k = 1 - j * 0.22, tilt = mix(0.92, 0.44, j / Math.max(1, layers - 1))
    const off = j * 0.52
    for (let i = 0; i < n; i++) {
      const a = (i + off) / n * TAU + rng.range(-0.06, 0.06)
      shapedPetal(ctx, m, aroundFrame(f, a, tilt, R * (0.14 - j * 0.03), R * (0.08 + j * 0.05)), R * k * rng.range(0.94, 1.06), {
        width: 0.58 - j * 0.06, at: 0.64, claw: 0.08, cup: 0.68 + j * 0.25, reflex: 0.08 - j * 0.18,
        ruffle: 0.12, waves: 3, notch: 0.12, swirl: 0.14, nu: 5, nv: 6, phase: ph, pivot, flex: fx,
        paint: (s, v) => {
          const ax = Math.abs(s), rim = smooth(0.78, 1, Math.max(ax, v)), core = (1 - smooth(0, 0.38, v)) ** 1.5
          const c = lerp3(pal.discAt(clamp(0.15 + v * 0.78)), pal.throat, core * 0.55)
          m.skin(0.8, 0.35, 0.15).ink(c, 0.52 + 0.48 * v)
            .glow(core > 0.3 ? pal.glow2 : pal.glow, clamp(core * 0.85 + rim * 0.42) * lit)
        },
      })
    }
  }
  // Glowing nectar crucible heart + ring of crystal-tipped stamens.
  m.at(f, R).anchor(f.o, f.y)
  turned(m, [0, 0.08, 0], UP, 0.16, PROFILES.bead, {
    sides: ctx.sides(8),
    paint: v => { fx([0, 0.08 + v * 0.28, 0]); m.skin(0.75, 0.85, 0.2).ink(pal.tip).glow(pal.glow2, (0.55 + 0.4 * v) * lit) },
  })
  const nSt = lod(ctx, 10, 6, 0.45)
  for (let i = 0; i < nSt; i++) {
    const a = i / nSt * TAU, tilt = rng.range(0.32, 0.62), h = rng.range(0.28, 0.42)
    const dir = safeNorm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], UP)
    const end = mad([Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1], dir, h)
    tube(m, [[Math.cos(a) * 0.1, 0.08, Math.sin(a) * 0.1], mad([Math.cos(a) * 0.1, 0.1, Math.sin(a) * 0.1], dir, h * 0.55), end], {
      keepRoot: true, sides: 3, cap: 'none', radius: () => 0.014,
      paint: (t, ang, p) => { fx(p); m.skin(0.6, 0.7).ink(pal.threadAt(t)).glow(pal.glow, t * 0.5 * lit) },
    })
    turned(m, mad(end, dir, -0.015), dir, 0.036, PROFILES.ball, {
      sides: 5,
      paint: () => { fx(end); m.skin(0.7, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, 0.92 * lit) },
    })
  }
  m.at()
}

/** Glossy translucent glowing urn-shaped rosehip showing illuminated seeds inside + 5 crown sepals. */
function roseHip(ctx, m, o, dir, R, bind, ph) {
  const { pal, lit } = ctx, f = rightFrame(o, dir), pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.12, 1.85)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Solid calyx collar + slender glowing central seed-column so every inner seed is solidly attached.
  turned(m, [0, -0.1, 0], UP, 0.2, [[0, 0], [0.75, 0.3], [1.05, 0.9], [0.85, 1.35], [0, 1.5]], {
    sides: ctx.sides(7), paint: v => { fx([0, -0.1 + v * 0.3, 0]); m.skin(0.35, 0.55).ink(pal.stemAt(0.3 + v * 0.45)).glow() },
  })
  tube(m, [[0, 0.0, 0], [0, 0.62, 0], [0, 1.18, 0]], {
    keepRoot: true, sides: 5, cap: 'round', radius: t => mix(0.12, 0.065, t),
    paint: (t, ang, p) => { fx(p); m.skin(0.7, 0.85).ink(pal.throat).glow(pal.glow, (0.3 + 0.45 * t) * lit) },
  })
  // Illuminated seeds rooted directly into the central column inside the translucent urn hip.
  for (let i = 0; i < 4; i++) {
    const a = i * GOLDEN, r = 0.045, y = 0.32 + i * 0.2
    turned(m, [Math.cos(a) * r, y, Math.sin(a) * r], safeNorm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35], UP), 0.14, rooted(PROFILES.drop, 0.45), {
      sides: 5,
      paint: v => { fx([Math.cos(a) * r, y + v * 0.32, Math.sin(a) * r]); m.skin(0.8, 0.95).ink(pal.tip).glow(pal.glow2, 0.92 * lit) },
    })
  }
  // Translucent glossy urn body, closed cleanly at both poles so glass has zero open edges.
  surface(m, ctx.k(14, 7), ctx.k(10, 5), (u, v) => {
    const a = u * TAU
    const r = v < 0.08 ? mix(0, 0.34, v / 0.08)
      : v < 0.82 ? Math.sin((v - 0.04) / 0.78 * Math.PI) ** 0.72 * 0.78 + 0.12 * (1 - v)
      : v < 0.94 ? mix(0.28, 0.32, (v - 0.82) / 0.12)
      : mix(0.32, 0, (v - 0.94) / 0.06)
    return [Math.cos(a) * r, v * 1.55, Math.sin(a) * r]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const belly = Math.sin(v * Math.PI)
      fx(p); m.skin(0.72, 0.98, 0.2).ink(pal.discAt(clamp(0.12 + v * 0.65)), 0.75 + 0.25 * v)
        .glow(pal.glow, (0.22 + belly * 0.52) * lit)
    },
  })
  // Solid apex collar closing the urn neck so all 5 crown sepals anchor solidly into the hip.
  turned(m, [0, 1.44, 0], UP, 0.3, [[0, 0], [0.95, 0.12], [1.08, 0.38], [0.85, 0.56], [0, 0.52]], {
    sides: ctx.sides(8), paint: v => { fx([0, 1.44 + v * 0.16, 0]); m.skin(0.35, 0.55).ink(pal.stemAt(0.45 + v * 0.3), 0.65 + 0.35 * v).glow() },
  })
  // 5 crown sepals flaring directly off the solid apex collar, sharing the head's spatial motion.
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, 0.95, R * 0.24, R * 1.52), R * 0.72, {
      width: 0.12, at: 0.25, claw: 0.05, cup: 0.18, reflex: 0.45, point: 1, nu: 3, nv: 4, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.35, 0.4).ink(pal.leafAt(0.15 + v * 0.4), 0.6 + 0.4 * v).glow(),
    })
  }
  m.at()
}

/** 2. BRIARROSES — prickly arching wild rose bushes with glass prickles, cupped layered roses & glowing hips. */
export function buildBriarrose(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ fountain: 3.5, rambler: 2.5, hedge: 2.5, archway: 2 }))
  const nCanes = Math.max(4, Math.round(clamp(g.arms, 4, 12)))
  const r0 = clamp(H * g.girth, H * 0.008, H * 0.022), a0 = rng.range(0, TAU)
  const layers = plan === 'hedge' ? 3 : rng.pick([2, 2, 3])
  mound(ctx, m, H * 0.14, H * 0.14, H * 0.04, rng.range(0, 50), { tone: 0.12 })
  groundRoots(ctx, m, foot(H * 0.07))

  const windA = rng.range(0, TAU), wind = flatDir(windA), placed = packer(), canePts = []
  const canes = []
  for (let i = 0; i < nCanes; i++) {
    const q = Math.sqrt((i + 0.4) / nCanes)
    const a = plan === 'archway' ? a0 + (i / nCanes) * TAU : a0 + i * GOLDEN + rng.range(-0.18, 0.18)
    const out = plan === 'rambler' ? safeNorm(add(flatDir(a), mul(wind, 0.75)), wind) : flatDir(a)
    const side = [-out[2], 0, out[0]]
    const L = H * (plan === 'rambler' ? rng.range(1.1, 1.55) : plan === 'hedge' ? rng.range(0.75, 1.05) : rng.range(0.95, 1.38)) * (1.06 - q * 0.22)
    const tilt = plan === 'hedge' ? mix(0.14, 0.52, q * g.spread) : mix(0.18, 0.65, q * g.spread)
    const arch = plan === 'hedge' ? mix(0.45, 1.1, g.droop * 0.5 + 0.5) : plan === 'archway' ? 2.45 : mix(1.45, 2.35, g.droop * 0.5 + 0.5)
    const base = [out[0] * q * H * 0.07, 0, out[2] * q * H * 0.07]
    const N = ctx.k(18, 8), pts = []
    let p = base, d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
    for (let j = 0; j <= N; j++) {
      const t = j / N
      pts.push(p)
      p = mad(p, d, L / N)
      if (p[1] < H * 0.04 && j > 2) { p = [p[0], H * 0.04, p[2]]; d = safeNorm([d[0], 0.12, d[2]], out) }
      d = rotate(d, side, -(arch * (0.28 + 1.2 * t)) / N)
      d = safeNorm(add(d, mul(rng.dir(), 0.06 / N)), d)
    }
    const ph = i / nCanes
    const cane = wood(ctx, m, pts, t => r0 * (1.22 - t * 0.72) * (1 + 0.5 * Math.exp(-t * 14)), {
      sides: 7, bind: t => [clamp(t * 0.85), ph], skin: [0.3, 0.55],
      color: t => pal.stemAt(clamp(0.12 + t * 0.72)),
      glow: (t, a2) => [pal.glow, (Math.max(0, Math.cos(a2 * 2)) ** 6 * 0.22 + 0.06) * (0.4 + 0.6 * t) * lit],
      cap: 'point',
    })
    for (let j = 2; j < cane.pts.length; j += 2) canePts.push({ p: cane.pts[j], caneIdx: i })
    canes.push({ cane, ph, i })
  }
  const clearOfCanes = (c, rad) => {
    for (let j = 0; j < canePts.length; j++) {
      const q = canePts[j].p
      const dx = c[0] - q[0], dy = c[1] - q[1], dz = c[2] - q[2]
      if (dx * dx + dy * dy + dz * dz < rad * rad) return false
    }
    return true
  }
  for (const { cane, ph, i } of canes) {
    // Curved translucent glass-tipped shark-fin prickles along the cane (stiff parts on stem -> bristle on touch!).
    const nTh = lod(ctx, Math.round(11 * clamp(g.prickles ?? 1, 0.5, 1.5)), 5, 0.45)
    for (let k = 0; k < nTh; k++) {
      const t = mix(0.08, 0.92, (k + 0.5) / nTh), cq = cane.at(t)
      const ta = k * GOLDEN + i, nrm = safeNorm(add(mul(cq.x, Math.cos(ta)), mul(cq.z, Math.sin(ta))), cq.x)
      const thDir = safeNorm(add(nrm, mul(cq.dir, -0.25)), nrm), thL = clamp(cq.r * 3.4, H * 0.018, H * 0.048)
      m.at().root(mad(cq.p, nrm, cq.r * 0.65), thDir, true).bind(cq.flex, cq.phase).flex(0)
      m.held = true
      turned(m, mad(cq.p, nrm, cq.r * 0.65), thDir, thL / 4.1, HOOK, {
        sides: 4, bend: v => mul(cq.dir, -thL * 0.35 * v * v),
        paint: v => m.skin(0.65, 0.92, 0.25).ink(lerp3(pal.stemAt(0.45), pal.tip, v)).glow(pal.glow2, smooth(0.45, 1, v) * 0.95 * lit),
      })
      m.held = false
    }
    // Short lateral flowering shoots holding cupped wild roses & drooping glowing hips, packed clear of blooms & canes.
    const nShoots = lod(ctx, Math.max(2, Math.round((plan === 'hedge' ? 28 : 24) / Math.max(4, nCanes))), 2, 0.5)
    for (let k = 0; k < nShoots; k++) {
      const t = mix(0.44, 0.96, (k + 0.5) / nShoots), cq = cane.at(t)
      const sg = (k + i) % 2 ? 1 : -1, lfSide = safeNorm(cross(cq.dir, UP), perp(cq.dir))
      const outRadial = safeNorm([cq.p[0], 0, cq.p[2]], lfSide)
      const sDir = safeNorm(add(add(mul(lfSide, sg * 0.48), mul(outRadial, 0.45)), [0, 0.78, 0]), UP)
      const isHip = rng.chance(clamp(g.hips ?? 0.42, 0.15, 0.78))
      const sL = H * rng.range(0.11, 0.18)
      const tipP = mad(cq.p, sDir, sL)
      const bR = H * rng.range(0.068, 0.102) * clamp(g.tipSize, 0.75, 1.3)
      const hR = H * rng.range(0.028, 0.044) * clamp(g.tipSize, 0.75, 1.3)
      const fDir = safeNorm(add(sDir, [0, 0.55, 0]), UP)
      const hDir = safeNorm(add(mul(outRadial, 0.42), [0, -0.92, 0]), DOWN)
      const center = isHip ? mad(tipP, hDir, hR * 0.78) : mad(tipP, fDir, bR * 0.3)
      const rad = isHip ? hR * 1.25 : bR * 1.18
      const ok = placed.fits(center, rad, 1.06) && clearOfCanes(center, rad * 0.92)
      if (!ok) {
        const fc = mad(tipP, hDir, hR * 0.78)
        if (!placed.fits(fc, hR * 1.22, 1.05) || !clearOfCanes(fc, hR * 0.9)) continue
        placed.add(fc, hR * 1.22)
        const shoot = wood(ctx, m, [cq.p, mad(cq.p, sDir, sL * 0.55), tipP], s => cq.r * mix(0.65, 0.42, s), {
          sides: 5, bind: s => [clamp(cq.flex + s * 0.1), cq.phase], skin: [0.3, 0.5],
          color: s => pal.stemAt(0.45 + s * 0.35), cap: 'round',
        })
        const tip = shoot.at(1)
        roseHip(ctx, m, tip.p, hDir, hR, [tip.flex, tip.phase], ph)
        continue
      }
      placed.add(center, rad)
      const shoot = wood(ctx, m, [cq.p, mad(cq.p, sDir, sL * 0.55), tipP], s => cq.r * mix(0.65, 0.42, s), {
        sides: 5, bind: s => [clamp(cq.flex + s * 0.1), cq.phase], skin: [0.3, 0.5],
        color: s => pal.stemAt(0.45 + s * 0.35), cap: 'round',
      })
      const tip = shoot.at(1)
      if (isHip) {
        roseHip(ctx, m, tip.p, hDir, hR, [tip.flex, tip.phase], ph)
      } else {
        wildRose(ctx, m, rightFrame(tip.p, fDir), bR, {
          layers, ph, bind: [tip.flex, tip.phase],
        })
      }
    }
  }
  // Place compound pinnate rose leaves AFTER blooms/hips so foliage always stays strictly clear of beating heads.
  for (const { cane, ph } of canes) {
    const nLf = lod(ctx, 8, 4, 0.45)
    for (let k = 0; k < nLf; k++) {
      const t = mix(0.14, 0.84, (k + 0.5) / nLf), cq = cane.at(t), sg = k % 2 ? 1 : -1
      const lfSide = safeNorm(cross(cq.dir, UP), perp(cq.dir))
      const lDir = safeNorm(add(add(mul(lfSide, sg * 0.88), mul(cq.dir, 0.42)), [0, 0.14, 0]), lfSide)
      const lL = H * rng.range(0.11, 0.16)
      if (!leafClear(placed, cq.p, lDir, UP, lL * 1.15, lL * 0.72, H * 0.015)) continue
      roseLeaf(ctx, m, cq.p, lDir, lL, [cq.flex, cq.phase], ph)
    }
  }
  m.at()
}

// ============================================================================
// 3. WAXBLOOMS — glossy evergreen camellias & gardenias with formal porcelain-wax blossoms
// ============================================================================

/** Formal symmetrically imbricated waxy camellia / gardenia blossom with pearlescent porcelain sheen. */
function waxFlower(ctx, m, f, R, { gardenia = false, tiers = 4, ph = 0, bind = [0.35, 0] } = {}) {
  const { pal, lit } = ctx, pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.05, 1.25)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Tapered glossy dark calyx cup meeting the slim pedicel cleanly right at f.o and supporting every petal tier.
  turned(m, [0, -0.05, 0], UP, 0.18, [[0, 0], [0.42, 0.2], [0.95, 0.78], [1.05, 1.38], [0.58, 1.82], [0, 1.92]], {
    sides: ctx.sides(8),
    paint: v => { fx([0, -0.05 + v * 0.35, 0]); m.skin(0.22, 0.85).ink(pal.leafAt(0.08 + v * 0.25), 0.55 + 0.45 * v).glow() },
  })
  // 5 glossy waxy sepals cupped gently forward around the calyx base so they never stab back into the twig.
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU
    shapedPetal(ctx, m, aroundFrame(f, a, 1.18, R * 0.15, R * 0.09), R * 0.46, {
      width: 0.32, at: 0.5, claw: 0.12, cup: 0.52, reflex: 0.04, nu: 4, nv: 4, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.22, 0.88).ink(pal.leafAt(0.1 + v * 0.3), 0.5 + 0.5 * v).glow(),
    })
  }
  // Formal concentric tiers: exact imbrication (or pinwheel-spiralled gardenia whorls).
  const nPerTier = gardenia ? 6 : 8, tCount = ctx.detail < 0.35 ? Math.max(2, tiers - 1) : tiers
  for (let j = 0; j < tCount; j++) {
    const frac = j / Math.max(1, tCount - 1) // 0 outer .. 1 inner
    const tilt = mix(gardenia ? 1.2 : 1.14, 0.24, frac ** 0.92)
    const len = R * mix(0.96, 0.34, frac ** 1.1)
    const offset = gardenia ? j * 0.45 : (j % 2) * 0.5
    const n = j === tCount - 1 ? Math.max(5, nPerTier - 2) : nPerTier
    for (let i = 0; i < n; i++) {
      const a = (i + offset) / n * TAU
      shapedPetal(ctx, m, aroundFrame(f, a, tilt, R * mix(0.2, 0.05, frac), R * (0.12 + frac * 0.16), gardenia ? 0.26 : 0), len, {
        width: gardenia ? 0.38 : 0.44, at: 0.62, claw: 0.14, cup: mix(0.42, 1.15, frac), reflex: mix(0.12, -0.18, frac),
        swirl: gardenia ? 0.38 : 0.04, notch: gardenia ? 0 : 0.05, nu: 5, nv: 5, phase: ph, pivot, flex: fx,
        paint: (s, v) => {
          const ax = Math.abs(s), edge = smooth(0.76, 1, Math.max(ax, v))
          const mid = Math.exp(-((ax / 0.12) ** 2)) * (1 - v * 0.3)
          const base = lerp3(pal.discAt(clamp(0.28 + v * 0.62)), pal.rim, frac * 0.35 + edge * 0.35)
          m.skin(0.58, 0.94, 0.34).ink(base, 0.58 + 0.42 * v)
            .glow(frac > 0.65 ? pal.glow2 : pal.glow, clamp(frac * 0.55 + edge * 0.42 + mid * 0.32) * lit)
        },
      })
    }
  }
  // Faceted glowing porcelain wax-pearl heart nestled in the innermost scroll.
  m.at(f, R).anchor(f.o, f.y)
  turned(m, [0, 0.18, 0], UP, 0.14, PROFILES.crystal, {
    sides: 6,
    paint: v => { fx([0, 0.18 + v * 0.42, 0]); m.skin(0.65, 1.0, 0.5).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * lit) },
  })
  m.at()
}

/** Glowing glossy teardrop camellia bud tucked in a glossy calyx. */
function waxBud(ctx, m, o, dir, R, bind, ph) {
  const { pal, lit } = ctx, f = rightFrame(o, dir)
  m.at(f, R).bind(bind[0], bind[1])
  turned(m, [0, -0.06, 0], UP, 0.45, [[0, 0], [0.75, 0.35], [1, 1.05], [0.55, 1.75], [0, 2.2]], {
    sides: ctx.sides(8),
    paint: v => m.flex(0.06, smooth(0.12, 1, v), ph).skin(0.55, 0.96, 0.32)
      .ink(v < 0.35 ? pal.leafAt(0.15 + v) : pal.discAt(0.3 + v * 0.6), 0.6 + 0.4 * v)
      .glow(pal.glow, smooth(0.4, 1, v) * 0.65 * lit),
  })
  m.at()
}

/** 3. WAXBLOOMS — glossy evergreen camellia & gardenia shrubs with porcelain-like symmetrical blossoms. */
export function buildWaxbloom(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ woodland: 3, espali: 2.5, bush: 2.5, specimen: 2.4 }))
  const gardenia = plan === 'bush' || rng.chance(0.32)
  const r0 = clamp(H * g.girth, H * 0.016, H * 0.048), a0 = rng.range(0, TAU)
  const tiers = Math.round(clamp(g.layers ?? g.tiers ?? 4, 3, 5))
  groundRoots(ctx, m, foot(r0 * 0.85))
  flares(ctx, m, [0, 0, 0], r0 * 1.15, rng.int(4, 6), { reach: [2.0, 3.6], dark: 0.72 })

  const tips = [], branches = []
  const grow = (p, d, L, rad, lv, maxLv, fl0, ph0) => {
    const N = ctx.k(8, 4), segPts = walk(p, d, L, N, (dir, t) => {
      const rise = plan === 'espali' ? (lv ? -0.08 : 0.42) : plan === 'bush' ? 0.12 - g.droop * 0.35 : 0.24 - g.droop * 0.35
      return add(dir, add([0, rise / N, 0], mul(rng.dir(), g.wander * 0.34 / N)))
    })
    const fl1 = clamp(fl0 + (1 - fl0) * (lv >= maxLv ? 0.85 : 0.42)), drift = rng.range(-0.07, 0.07)
    const br = wood(ctx, m, segPts, t => rad * (1 - t * (lv >= maxLv ? 0.48 : 0.28)) * (1 + (lv === 0 ? 0.72 * Math.exp(-t * 14) : 0)), {
      sides: lv === 0 ? 12 : lv === 1 ? 8 : 6, bind: t => [mix(fl0, fl1, t), ph0 + drift * t], skin: [0.18, 0.72, 0.06],
      color: t => shade(pal.stemAt(clamp(0.08 + lv * 0.18 + t * 0.25)), 0.72), cap: 'round',
    })
    branches.push({ br, lv })
    const end = br.at(1)
    if (lv >= maxLv) { tips.push({ ...end, collar: br.at(0.66), br }); return }
    const k = lv === 0 ? (plan === 'specimen' ? rng.int(3, 4) : rng.int(2, 3)) : (plan === 'espali' ? 3 : 2)
    const az0 = rng.range(0, TAU)
    for (let i = 0; i < k; i++) {
      const az = plan === 'espali' ? a0 + (i - (k - 1) * 0.5) * 0.85 + rng.range(-0.2, 0.2) : az0 + i / k * TAU + rng.range(-0.25, 0.25)
      const splay = mix(0.45, 0.96, g.spread) * (plan === 'espali' ? 1.12 : plan === 'specimen' ? 1.05 : 0.9)
      const side = aroundDir(end.dir, az)
      const cd = safeNorm(add(mul(end.dir, Math.cos(splay)), mul(side, Math.sin(splay))), side)
      grow(end.p, cd, L * rng.range(0.68, 0.86), rad * 0.7, lv + 1, maxLv, end.flex, end.phase)
    }
  }

  const nStems = plan === 'specimen' ? 1 : plan === 'bush' ? rng.int(4, 5) : rng.int(2, 3)
  const maxLv = plan === 'specimen' ? 3 : 2
  for (let i = 0; i < nStems; i++) {
    const a = a0 + i / nStems * TAU + rng.range(-0.28, 0.28)
    const tilt = nStems === 1 ? Math.max(0.08, g.lean * 0.35) : mix(0.24, 0.64, g.spread)
    const d0 = safeNorm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], UP)
    const base = nStems > 1 ? [Math.cos(a) * r0 * 0.7, 0, Math.sin(a) * r0 * 0.7] : [0, 0, 0]
    grow(base, d0, H * (plan === 'specimen' ? 0.44 : plan === 'bush' ? 0.28 : 0.35) * rng.range(0.86, 1.12), r0 * (nStems > 1 ? 0.72 : 1.08), 0, maxLv, 0, i / nStems)
  }

  // Place ALL formal waxy blossoms and buds FIRST on crisp lifted pedicels with generous clearance so nothing touches them during beat!
  const placed = packer(), branchPts = []
  for (const { br } of branches) for (let j = 1; j < br.pts.length; j += 2) branchPts.push({ p: br.pts[j], br })
  const clearOfBranches = (c, rad, ownBr) => {
    for (let j = 0; j < branchPts.length; j++) {
      if (branchPts[j].br === ownBr) continue
      const q = branchPts[j].p
      const dx = c[0] - q[0], dy = c[1] - q[1], dz = c[2] - q[2]
      if (dx * dx + dy * dy + dz * dz < rad * rad) return false
    }
    return true
  }
  const maxBlooms = Math.min(tips.length, lod(ctx, 13, 6, 0.5))
  const step = Math.max(1, Math.floor(tips.length / Math.max(1, maxBlooms)))
  const bSize = H * rng.range(0.076, 0.104) * clamp(g.tipSize, 0.75, 1.25)
  const tipState = []
  for (let i = 0; i < tips.length; i++) {
    const q = tips[i], fDir = safeNorm(add(q.dir, [0, plan === 'espali' ? 0.85 : 0.48, 0]), UP)
    const R = bSize * rng.range(0.86, 1.1), pedL = R * 0.44
    const fp = mad(q.p, fDir, pedL), center = mad(fp, fDir, R * 0.38)
    const wantBloom = i % step === 0 && clearOfBranches(center, R * 1.38, q.br) && placed.tryAdd(center, R * 1.32, 1.04) >= 0
    if (wantBloom) {
      const ped = wood(ctx, m, [q.p, lerp(q.p, fp, 0.5), fp], t => Math.max(H * 0.004, q.r * mix(0.68, 0.46, t)), {
        sides: 5, cap: 'none', bind: t => [clamp(q.flex + t * 0.03), q.phase], skin: [0.22, 0.75],
        color: () => pal.stemAt(0.45),
      })
      const tip = ped.at(1)
      waxFlower(ctx, m, rightFrame(tip.p, fDir), R, {
        gardenia, tiers, ph: tip.phase, bind: [tip.flex, tip.phase],
      })
      tipState.push({ q, fDir, bloom: true })
    } else {
      const budR = bSize * 0.4, budCtr = mad(q.p, fDir, budR * 0.55)
      if (rng.chance(0.42) && clearOfBranches(budCtr, budR * 1.35, q.br) && placed.tryAdd(budCtr, budR * 1.32, 1.06) >= 0) {
        waxBud(ctx, m, q.p, fDir, budR, [q.flex, q.phase], q.phase)
        tipState.push({ q, fDir, bloom: true })
      } else {
        tipState.push({ q, fDir, bloom: false })
      }
    }
  }

  // Place glossy dark evergreen foliage AFTER flowers, strictly verified clear of every beating flower & bud sphere!
  const leafL = H * rng.range(0.095, 0.135)
  for (const { br, lv } of branches) {
    if (lv === 0 && maxLv >= 2 && plan === 'specimen') continue
    const nl = lod(ctx, lv === maxLv ? 5 : lv === 0 ? 3 : 5, 2, 0.5)
    for (let k = 0; k < nl; k++) {
      const t = mix(0.2, lv === maxLv ? 0.68 : 0.9, (k + 0.5) / nl), q = br.at(t)
      const a = k * GOLDEN + lv * 1.3, out = aroundDir(q.dir, a)
      const lDir = safeNorm(add(add(mul(out, 0.88), mul(q.dir, 0.28)), [0, 0.08, 0]), out)
      const lenUse = leafL * rng.range(0.82, 1.15)
      if (!leafClear(placed, q.p, lDir, UP, lenUse, lenUse * 0.52, H * 0.02)) continue
      simpleLeaf(ctx, m, q.p, lDir, UP, lenUse, lenUse * 0.52, {
        bind: [q.flex, q.phase], phase: q.phase, gloss: 0.96, soft: 0.24, pearl: 0.12, dark: 0.62,
        cup: 0.22, droop: 0.3, teeth: 7, edgeGlow: 0.1, veinGlow: 0.06, tone: -0.08, nu: 5, nv: 6,
      })
    }
  }
  for (let i = 0; i < tipState.length; i++) {
    const { q, fDir, bloom } = tipState[i]
    const cq = bloom ? q.collar : q
    const nCol = bloom ? 3 : 4
    for (let k = 0; k < nCol; k++) {
      const a = k / nCol * TAU + i * GOLDEN + rng.range(-0.25, 0.25), out = aroundDir(fDir, a)
      const tilt = bloom ? rng.range(-0.62, -0.35) : rng.range(0.05, 0.38)
      const lDir = safeNorm(add(out, mul(fDir, tilt)), out)
      const lenUse = leafL * rng.range(bloom ? 0.72 : 0.84, bloom ? 0.94 : 1.08)
      if (!leafClear(placed, cq.p, lDir, UP, lenUse, lenUse * 0.48, H * 0.02)) continue
      simpleLeaf(ctx, m, cq.p, lDir, UP, lenUse, lenUse * 0.48, {
        bind: [cq.flex, cq.phase], phase: cq.phase, gloss: 0.97, soft: 0.24, pearl: 0.14, dark: 0.6,
        cup: 0.2, droop: 0.28, teeth: 6, edgeGlow: 0.1, veinGlow: 0.05, tone: -0.1, nu: 4, nv: 5,
      })
    }
  }
  m.at()
}
