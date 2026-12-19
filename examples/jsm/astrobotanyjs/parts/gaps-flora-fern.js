// Bog grass, fern & bryophyte builders: wooltuft (cottongrass), veilfern (filmy & climbing ferns),
// forkwhisk (whisk & adder's-tongue ferns), starpeat (sphagnum bog moss), sporespike (land hornworts).
import {
  UP, DOWN, GOLDEN, TAU, add, aroundDir, aroundFrame, clamp, cross, curve, dot,
  flares, flatDir, foot, glassTurned, groundRoots, leafFrame, len, lerp, lerp3, lod, mad, mix, mound, mul,
  noise, norm, packer, perp, PROFILES, rightFrame, rooted, rotate, safeNorm, seal, shade, shapedPetal,
  simpleLeaf, smooth, steer, strapBlade, sub, surface, tube, turned, walk, wood,
} from './gaps-flora.js'

// ============================================================================
// 8. WOOLTUFTS — bog cottongrasses with dark papery cups & glowing silk-filament wool puffs
// ============================================================================

/** One cottongrass wool puff: dark papery bract-cup + billowing backlit silk-ribbon cloud + optical-fibre halo.
 *  Built as stem surfaces (part = 0) riding the culm's bind so crowded puffs sway in wind without beating apart. */
function cottonPuff(ctx, m, o, dir, R, { wind = [1, 0, 0], windPull = 0.25, bind = [0.65, 0], ph = 0 } = {}) {
  const { pal, rng, lit } = ctx, f = rightFrame(o, dir)
  const woolWhite = lerp3(pal.thread, [1, 1, 1], 0.62)
  const scaleDark = shade(lerp3(pal.base, pal.stemAt(0.2), 0.4), 0.45)
  m.at(f, R).bind(bind[0], bind[1])
  // Dark papery bract receptacle cup clasping the base of the wool tuft (part = 0 round cup axis).
  m.root([0, 0, 0], UP, false)
  turned(m, [0, -0.22, 0], UP, 0.26, [[0, 0], [0.65, 0.35], [1.05, 1.05], [0.95, 1.65], [0, 1.8]], {
    sides: ctx.sides(8), paint: v => m.flex(0).skin(0.18, 0.65, 0.12).ink(scaleDark, 0.55 + 0.45 * v).glow(),
  })
  // 7 dark glossy pointed involucre glume scales cradling the puff base.
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * TAU + rng.range(-0.1, 0.1)
    shapedPetal(ctx, m, aroundFrame(f, a, 0.92, R * 0.18, R * 0.14), R * 0.62, {
      width: 0.26, at: 0.35, claw: 0.1, cup: 0.45, reflex: 0.15, point: 1, nu: 3, nv: 4, phase: ph, sway: 0.04, stem: true,
      paint: (s, v) => m.bind(bind[0], bind[1]).skin(0.2, 0.72, 0.15).ink(lerp3(scaleDark, pal.rim, v * 0.28), 0.55 + 0.45 * v).glow(),
    })
  }
  // Billowing rounded wool-silk cloud: overlapping luminous silky tapered strips combed subtly by bog wind!
  const nTufts = lod(ctx, 36, 15, 0.48)
  const wLocal = [dot(wind, f.x), dot(wind, f.y), dot(wind, f.z)]
  m.at(f, R).bind(bind[0], bind[1])
  for (let i = 0; i < nTufts; i++) {
    const q = Math.sqrt((i + 0.25) / nTufts), a = i * GOLDEN + rng.range(-0.1, 0.1)
    const tilt = mix(0.08, 1.54, q ** 0.94)
    const d0 = safeNorm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], UP)
    const d = safeNorm(add(d0, mul(wLocal, windPull * (0.4 + 0.6 * q))), d0)
    const side = safeNorm(cross(d, Math.abs(d[1]) > 0.92 ? [1, 0, 0] : UP), [1, 0, 0])
    const nrm = cross(side, d)
    const tL = mix(1.08, 0.86, q * 0.42) * rng.range(0.86, 1.15) * (1 + windPull * 0.36)
    const tW = mix(0.24, 0.34, q) * rng.range(0.86, 1.14)
    const curl = rng.range(0.22, 0.5) * (q + 0.25), base = [Math.cos(a) * 0.14 * q, 0.16, Math.sin(a) * 0.14 * q]
    surface(m, 2, ctx.k(5, 3), (u, v) => {
      const s = (u - 0.5) * 2, w = tW * Math.sin(Math.PI * clamp(0.12 + v * 0.88)) ** 0.65 * (1 - v * 0.38)
      const bow = add(mul(wLocal, windPull * 0.46 * v * v), mul(nrm, curl * v * v))
      return add(add(mad(base, d, tL * v), bow), mul(side, s * w))
    }, {
      thin: true,
      paint: (u, v, p) => {
        const ax = Math.abs((u - 0.5) * 2), tip = smooth(0.55, 1, v)
        const c = lerp3(pal.rim, woolWhite, 0.38 + v * 0.62)
        m.root(p, UP, false).flex(0.2, v, ph).skin(0.95, 0.25, 0.22).ink(c, 0.65 + 0.35 * v)
          .glow(tip > 0.4 ? pal.glow2 : pal.glow, clamp((0.18 + tip * 0.55 + ax * 0.15) * (0.5 + 0.5 * q)) * lit)
      },
    })
  }
  // Fine optical-fibre silk filaments extending past the puff cloud with tiny glowing dew-pearls.
  const nHairs = lod(ctx, 18, 8, 0.45)
  for (let i = 0; i < nHairs; i++) {
    const q = Math.sqrt((i + 0.5) / nHairs), a = i * GOLDEN + 1.1, tilt = mix(0.18, 1.38, q)
    const d0 = safeNorm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], UP)
    const hL = rng.range(1.05, 1.46) * (1 + windPull * 0.52)
    const p0 = [Math.cos(a) * 0.12, 0.18, Math.sin(a) * 0.12]
    const p1 = add(mad(p0, d0, hL * 0.55), mul(wLocal, windPull * 0.25))
    const p2 = add(mad(p0, d0, hL), mul(wLocal, windPull * 0.72))
    tube(m, [p0, p1, p2], {
      keepRoot: true, sides: 3, cap: 'point', radius: t => 0.016 * (1.1 - t * 0.8),
      paint: (t, ang, p) => m.root(p, UP, false).flex(0.26, t, ph).skin(0.9, 0.4, 0.2).ink(woolWhite).glow(pal.glow, (0.2 + t * 0.55) * lit),
    })
    if (i % 3 === 0) {
      m.root(p2, UP, false)
      turned(m, mad(p2, d0, -0.02), d0, 0.042, PROFILES.ball, {
        sides: 5, paint: () => m.flex(0.26, 1, ph).skin(0.85, 1, 0.3).ink(pal.tip).glow(pal.glow2, 0.92 * lit),
      })
    }
  }
  m.at()
}

/** 8. WOOLTUFTS — tufted bog cottongrasses & hare's-tail sedges with glowing silk puffs. */
export function buildWooltuft(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ common: 3.2, harestail: 3, windswept: 2.2, tiered: 2 }))
  const windA = rng.range(0, TAU), wind = flatDir(windA)
  const footR = H * mix(0.08, 0.15, g.spread), sz = clamp(g.tipSize, 0.75, 1.3)
  mound(ctx, m, footR * 1.45, footR * 1.45, H * 0.055, rng.range(0, 50), { tone: 0.12, glow: 0.18 })
  groundRoots(ctx, m, foot(footR * 0.9))

  // Dense tussock of narrow keeled bog-sedge blades framing the lower half.
  const nBlades = lod(ctx, Math.round(clamp(g.blades ?? 38, 18, 56)), 14, 0.45)
  for (let i = 0; i < nBlades; i++) {
    const q = Math.sqrt((i + 0.35) / nBlades), a = i * GOLDEN + rng.range(-0.12, 0.12)
    const base = [Math.cos(a) * q * footR, H * 0.012, Math.sin(a) * q * footR]
    const bL = H * mix(0.56, 0.3, q) * rng.range(0.84, 1.15)
    strapBlade(ctx, m, base, a, bL, H * rng.range(0.008, 0.014), {
      pitch: mix(0.16, 0.82, q * g.spread), arch: mix(1.0, 2.0, q), ph: a / TAU,
      edgeGlow: 0.16, tipGlow: 0.28, wind: plan === 'windswept' ? wind : null, nv: 7,
    })
  }

  // Slender bog culms rising above the sedge tussock, topped by cleanly spaced luminous wool puffs!
  const placed = packer()
  const nStems = lod(ctx, Math.round(clamp(g.arms, 5, 14) * (plan === 'harestail' ? 1.15 : 0.82)), 4, 0.5)
  const r0 = clamp(H * g.girth * 0.55, H * 0.004, H * 0.011)
  for (let i = 0; i < nStems; i++) {
    const q = Math.sqrt((i + 0.35) / nStems), a = i * GOLDEN + 0.5, ph = i / nStems
    const out = plan === 'windswept' ? safeNorm(add(flatDir(a), mul(wind, 0.9)), wind) : flatDir(a)
    const side = [-out[2], 0, out[0]], base = [Math.cos(a) * q * footR * 0.72, H * 0.015, Math.sin(a) * q * footR * 0.72]
    const L = H * mix(1.02, 0.64, q) * rng.range(0.88, 1.08)
    const tilt = plan === 'harestail' ? mix(0.1, 0.46, q) : mix(0.16, 0.58, q * g.spread + 0.1)
    const arch = plan === 'windswept' ? 0.95 : plan === 'tiered' ? 1.35 : plan === 'common' ? 0.65 : 0.28
    const N = ctx.k(14, 7), pts = []
    let p = base, d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
    for (let j = 0; j <= N; j++) {
      const t = j / N; pts.push(p); p = mad(p, d, L / N)
      d = rotate(d, side, -(arch * (0.22 + 1.05 * t)) / N)
      if (plan === 'windswept') d = steer(d, safeNorm(add(wind, [0, 0.35, 0]), wind), 0.85 * t / N)
    }
    const st = wood(ctx, m, pts, t => r0 * (1.2 - t * 0.55), {
      sides: 5, cap: 'none', bind: t => [clamp(t * 0.82), ph], skin: [0.35, 0.45],
      color: t => pal.stemAt(clamp(0.12 + t * 0.72)),
    })
    const top = st.at(1), puffR = H * (plan === 'harestail' ? 0.11 : 0.082) * sz * rng.range(0.86, 1.12)
    if (plan === 'common' || plan === 'tiered') {
      // 2 drooping papery bract leaves right below the umbel fork + 2-3 nodding wool tassels on wide pedicels!
      for (let b = 0; b < 2; b++) {
        const ba = a + (b ? 1.4 : -1.4), bd = safeNorm([Math.cos(ba) * 0.85, -0.35, Math.sin(ba) * 0.85], out)
        simpleLeaf(ctx, m, top.p, bd, UP, H * 0.14, H * 0.016, { bind: [top.flex, top.phase], phase: ph, gloss: 0.45, droop: 0.55, edgeGlow: 0.12, nu: 3, nv: 4 })
      }
      const k = plan === 'tiered' ? 3 : rng.int(2, 3)
      for (let j = 0; j < k; j++) {
        const pa = a + (j - (k - 1) * 0.5) * 1.45, pOut = flatDir(pa), pL = H * rng.range(0.095, 0.15)
        const pe = add(top.p, add(mul(pOut, pL * 0.9), [0, -pL * 0.35, 0]))
        const pDir = safeNorm(add(pOut, [0, plan === 'tiered' ? -0.45 : 0.25, 0]), UP)
        const rUse = puffR * rng.range(0.82, 1.05)
        if (placed.tryAdd(mad(pe, pDir, rUse * 0.55), rUse * 0.95, 0.95) < 0) continue
        const ped = wood(ctx, m, [top.p, add(lerp(top.p, pe, 0.5), [0, pL * 0.22, 0]), pe], () => r0 * 0.48, {
          sides: 4, cap: 'none', bind: t => [clamp(top.flex + t * 0.08), top.phase], color: () => pal.stemAt(0.5),
        })
        const tip = ped.at(1)
        cottonPuff(ctx, m, tip.p, pDir, rUse, { wind, windPull: 0.22, bind: [tip.flex, tip.phase], ph })
      }
    } else {
      const pDir = plan === 'windswept' ? safeNorm(add(top.dir, mul(wind, 0.55)), UP) : safeNorm(add(top.dir, [0, 0.65, 0]), UP)
      placed.add(mad(top.p, pDir, puffR * 0.55), puffR * 0.9)
      cottonPuff(ctx, m, top.p, pDir, puffR, { wind, windPull: plan === 'windswept' ? 0.72 : 0.18, bind: [top.flex, top.phase], ph })
    }
  }
  m.at()
}

// ============================================================================
// 9. VEILFERNS — paper-thin translucent waterfall filmy ferns & twining climbing ferns
// ============================================================================

/** One translucent gossamer filmy-fern frond: dark wiry rachis + paired lobed lace pinnae + glowing bristle-sori. */
function filmyFrond(ctx, m, base, dir, L, W, { bind = [0.2, 0], ph = 0, droop = 0.75, coiledTip = false } = {}) {
  const { pal, rng, lit } = ctx, f = leafFrame(base, dir, UP)
  const N = ctx.k(coiledTip ? 20 : 14, 8), pts = []
  let p = base, d = f.y, side = f.x
  for (let i = 0; i <= N; i++) {
    const t = i / N; pts.push(p)
    const step = coiledTip && t > 0.72 ? (L / N) * (1 - 0.55 * smooth(0.72, 1, t)) : L / N
    p = mad(p, d, step)
    if (p[1] < 0.025 * ctx.height && i > 1) { p = [p[0], 0.025 * ctx.height, p[2]]; d = safeNorm([d[0], 0.18, d[2]], f.y) }
    const coilTurn = coiledTip && t > 0.72 ? 18.5 * smooth(0.72, 0.82, t) : 0
    d = rotate(d, side, -(droop * (0.2 + 1.15 * t) + coilTurn) / N)
  }
  const rachis = wood(ctx, m, pts, t => Math.max(ctx.height * 0.0022, W * 0.026 * (1.15 - t * 0.68)), {
    sides: 5, cap: 'point', skin: [0.22, 0.7],
    bind: t => [clamp(bind[0] + t * 0.25), bind[1]],
    color: t => shade(pal.stemAt(0.08 + t * 0.42), 0.48),
    glow: coiledTip ? t => [pal.glow2, smooth(0.74, 1, t) * 0.55 * lit] : null,
  })
  // Paired gossamer jewel-tinted translucent lobed pinnae along the rachis (thin + high soft, part = 0 -> zero beat slip!).
  const nPairs = lod(ctx, coiledTip ? 8 : 11, 4, 0.48)
  for (let i = 0; i < nPairs; i++) {
    const t = mix(0.1, coiledTip ? 0.68 : 0.94, i / Math.max(1, nPairs - 1)), q = rachis.at(t)
    const lf = leafFrame(q.p, q.dir, UP), env = Math.sin(Math.PI * clamp(0.1 + t * 0.9)) ** 0.58
    const pL = W * env * rng.range(0.88, 1.12), pW = pL * 0.4
    for (const sg of [-1, 1]) {
      const pDir = safeNorm(add(add(mul(lf.x, sg * 0.88), mul(lf.y, 0.48)), mul(lf.z, -0.08)), lf.x)
      const pf = leafFrame(q.p, pDir, lf.z)
      m.at(pf, pL).bind(q.flex, q.phase)
      // Scalloped deeply lobed backlit translucent membrane pinna with blazing forked veins!
      const pinnaPt = (u, v) => {
        const s = (u - 0.5) * 2, lobes = 4
        const cut = 1 - 0.56 * Math.abs(Math.sin(v * Math.PI * lobes)) ** 2.2 * smooth(0.08, 0.24, v) * (1 - smooth(0.85, 1, v))
        const w = (pW / pL) * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.62 * cut
        const ruff = 0.09 * w * Math.sin(v * lobes * TAU + sg) * Math.abs(s)
        return [s * w, v, -0.18 * v * v + ruff]
      }
      surface(m, ctx.k(6, 3), ctx.k(8, 4), pinnaPt, {
        thin: true,
        paint: (u, v, p) => {
          const ax = Math.abs((u - 0.5) * 2), mid = 1 - smooth(0, 0.16, ax)
          const fork = Math.abs(Math.sin((v * 4 - ax * 1.1) * Math.PI)) ** 16
          const rim = smooth(0.78, 1, ax)
          const c = shade(pal.leafAt(clamp(0.14 + v * 0.55 + rim * 0.14)), 0.76)
          m.root(p, UP, false).flex(0.15, v, ph).skin(0.84, 0.46, 0.22)
            .ink(c, 0.62 + 0.38 * v)
            .glow(fork > 0.35 ? pal.glow2 : pal.glow, clamp(mid * 0.35 + fork * 0.62 + rim * 0.26) * lit)
        },
      })
      // Tiny glowing bristle-sorus chalice seated directly on the pinna lobe margin (classic filmy-fern signature!).
      if (ctx.detail > 0.3 && i % 2 === 0) {
        const cupP = pinnaPt(sg > 0 ? 0.84 : 0.16, 0.52)
        m.root(cupP, UP, false)
        turned(m, cupP, safeNorm([sg * 0.5, 0.8, 0.25], UP), 0.068, rooted([[0.55, 0.5], [1, 1.3], [0.8, 1.5], [0, 1.4]], 0.3), {
          sides: 5, paint: v => m.flex(0.15, 0.52, ph).skin(0.8, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
        })
      }
      m.at()
    }
  }
}

/** 9. VEILFERNS — translucent waterfall filmy ferns & twining glass-lace climbing ferns. */
export function buildVeilfern(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ waterfall: 3, twiner: 3.2, arch: 2.2, fountain: 2.2 }))
  const a0 = rng.range(0, TAU), nFronds = lod(ctx, Math.round(clamp(g.arms, 7, 14)), 5, 0.5)
  const snagBark = (a, t) => 1 + 0.15 * Math.sin(a * 5 + t * 9) + 0.07 * Math.cos(a * 3 - t * 6)

  if (plan === 'twiner') {
    // Tall gnarled weathered deadwood snag with a broken fork stub, gripped by twining climbing-fern vines cascading outward!
    const rSnag = H * 0.036, lean = rng.range(-0.1, 0.1)
    const sPts = Array.from({ length: ctx.k(20, 9) + 1 }, (_, i) => {
      const t = i / ctx.k(20, 9), w = Math.min(1, t * 3)
      return [lean * H * t * t + Math.sin(t * 4 + a0) * H * 0.038 * w, H * 0.9 * t, Math.cos(t * 3.2 + a0) * H * 0.038 * w]
    })
    flares(ctx, m, [0, 0, 0], rSnag * 1.15, 5, { reach: [2.0, 3.2], dark: 0.42 })
    const snag = wood(ctx, m, sPts, t => rSnag * (1.22 - t * 0.56) * (1 + 0.7 * Math.exp(-t * 14)), {
      sides: 10, section: snagBark, bind: t => [t * 0.1, 0], skin: [0.06, 0.18], color: t => shade(pal.base, 0.36 + t * 0.18), cap: 'round',
    })
    // Short weathered deadwood fork stub so the snag reads as natural broken timber, never a sharpened stake.
    const stQ = snag.at(rng.range(0.52, 0.7)), stD = safeNorm(add(flatDir(a0 + 1.4), [0, 0.65, 0]), UP)
    wood(ctx, m, [stQ.p, mad(stQ.p, stD, H * 0.08), mad(stQ.p, safeNorm(add(stD, [0, 0.2, 0]), UP), H * 0.16)], t => stQ.r * (0.72 - t * 0.35), {
      sides: 7, section: snagBark, bind: () => [stQ.flex, 0], skin: [0.06, 0.18], color: t => shade(pal.base, 0.38 + t * 0.14), cap: 'round',
    })
    const nVines = rng.int(2, 3)
    for (let vi = 0; vi < nVines; vi++) {
      const turns = rng.range(1.8, 3.2) * (vi % 2 ? 1 : -1), vN = ctx.k(32, 14), vPts = []
      const topT = rng.range(0.76, 0.94)
      for (let i = 0; i <= vN; i++) {
        const t = i / vN, q = snag.at(t * topT), ang = a0 + vi * TAU / nVines + t * turns * TAU
        const rad = q.r * 0.92 + H * 0.004
        const vp = add(q.p, add(mul(q.x, Math.cos(ang) * rad), mul(q.z, Math.sin(ang) * rad)))
        vPts.push(i === 0 ? [vp[0], 0, vp[2]] : vp)
      }
      const vine = wood(ctx, m, vPts, t => H * 0.0075 * (1.15 - t * 0.45), {
        sides: 6, bind: t => [t * topT * 0.1, 0], skin: [0.35, 0.55],
        color: t => pal.stemAt(0.18 + t * 0.55), glow: t => [pal.glow, 0.22 * t * lit], cap: 'point',
      })
      const nF = lod(ctx, 7, 3, 0.5)
      for (let k = 0; k < nF; k++) {
        const t = mix(0.18, 0.92, k / Math.max(1, nF - 1)), q = vine.at(t)
        const out = safeNorm([q.p[0], 0.06, q.p[2]], flatDir(a0 + k * GOLDEN))
        // Cascade gracefully outward & arching downward like real Lygodium climbing fern!
        filmyFrond(ctx, m, q.p, safeNorm(add(mul(out, 0.96), [0, 0.08, 0]), out), H * rng.range(0.26, 0.4) * (1.1 - t * 0.25), H * rng.range(0.11, 0.165), {
          bind: [q.flex, q.phase], ph: (vi * 0.3 + k * 0.13) % 1, droop: rng.range(1.45, 2.05), coiledTip: k >= nF - 2,
        })
      }
    }
  } else if (plan === 'waterfall' || plan === 'arch') {
    // Gnarled fluted mossy deadwood overhang or stone/wood arch draped in lush cascading curtains of filmy fronds!
    const arch = plan === 'arch', span = H * (arch ? 0.36 : 0.24)
    const hPts = arch
      ? curve([[-span, 0, 0], [-span * 0.92, H * 0.5, H * 0.04], [0, H * 0.88, 0], [span * 0.85, H * 0.65, -H * 0.04], [span, 0, 0]], ctx.k(24, 10))
      : curve([[-span * 0.35, 0, 0], [-span * 0.2, H * 0.46, 0], [span * 0.25, H * 0.8, 0], [span * 0.92, H * 0.86, 0]], ctx.k(20, 8))
    flares(ctx, m, hPts[0], H * 0.058, 5, { reach: [2.0, 3.2], dark: 0.42 })
    if (arch) flares(ctx, m, hPts[hPts.length - 1], H * 0.052, 4, { reach: [1.8, 2.8], dark: 0.42 })
    const host = wood(ctx, m, hPts, t => H * (arch ? 0.05 : 0.062) * (arch ? 1 - 0.32 * Math.abs(t - 0.5) : 1.18 - t * 0.6) * (1 + 0.55 * Math.exp(-t * 14)), {
      sides: 10, section: snagBark, bind: () => [0, 0], skin: [0.1, 0.2], color: t => shade(pal.base, 0.34 + t * 0.16), cap: 'round',
    })
    const nDrop = Math.max(10, nFronds + 3)
    for (let i = 0; i < nDrop; i++) {
      const t = mix(arch ? 0.2 : 0.35, arch ? 0.82 : 0.96, i / Math.max(1, nDrop - 1)), q = host.at(t)
      const side = flatDir(a0 + i * GOLDEN), out = safeNorm(add(side, [0, 0.2, 0]), side)
      const maxDrop = Math.max(H * 0.24, q.p[1] * 0.92)
      filmyFrond(ctx, m, q.p, out, Math.min(maxDrop, H * rng.range(0.42, 0.68)), H * rng.range(0.13, 0.2), {
        bind: [0, i / nDrop], ph: i / nDrop, droop: rng.range(1.5, 2.25), coiledTip: i % 4 === 0,
      })
    }
  } else {
    // Free-standing damp-earth filmy-fern shuttlecock rosette with overarching lacy fronds & 3 coiled central fiddleheads!
    mound(ctx, m, H * 0.18, H * 0.18, H * 0.055, rng.range(0, 50), { tone: 0.1, skin: [0.22, 0.12, 0], glow: 0.1 })
    groundRoots(ctx, m, foot(H * 0.08))
    const nF = Math.max(9, nFronds)
    for (let i = 0; i < nF; i++) {
      const q = Math.sqrt((i + 0.35) / nF), a = a0 + i * GOLDEN, out = flatDir(a)
      const isFiddle = i < 3
      const tilt = isFiddle ? mix(0.12, 0.26, i / 2) : mix(0.32, 0.94, q * g.spread + 0.14)
      const d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
      filmyFrond(ctx, m, [out[0] * H * 0.04, H * 0.025, out[2] * H * 0.04], d, H * (isFiddle ? rng.range(0.52, 0.68) : mix(0.95, 0.6, q)), H * (isFiddle ? 0.12 : mix(0.22, 0.14, q)), {
        bind: [0, i / nF], ph: i / nF, droop: isFiddle ? 0.55 : mix(1.05, 1.85, q), coiledTip: isFiddle,
      })
    }
  }
  m.at()
}

// ============================================================================
// 10. FORKWHISKS — leafless 3-winged forked whisk ferns (synangia) & adder's-tongue/moonwort spikes
// ============================================================================

/** Glowing 3-lobed Psilotum spore synangium anchored onto a whisk-fern fork ridge. */
function synangium(ctx, m, p, out, R, bind, ph) {
  const { pal, lit } = ctx, f = rightFrame(p, out)
  m.at(f, R).bind(bind[0], bind[1])
  // Short stubby receptacle plug rooting deeply into the whisk stem so all 3 lobes anchor solidly.
  turned(m, [0, -0.5, 0], UP, 0.42, [[0, 0], [0.95, 0.4], [1.05, 1.3], [0.8, 1.9], [0, 2.05]], {
    sides: 5, paint: v => m.flex(0).skin(0.45, 0.6).ink(pal.leafAt(0.28 + v * 0.35)).glow(),
  })
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU, lp = [Math.cos(a) * 0.34, 0.05, Math.sin(a) * 0.34]
    turned(m, lp, safeNorm([Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4], UP), 0.56, PROFILES.ball, {
      sides: ctx.sides(6),
      paint: v => m.flex(0).skin(0.65, 0.92, 0.25).ink(lerp3(pal.tip, pal.discAt(0.8), 0.35)).glow(pal.glow2, (0.55 + 0.42 * v) * lit),
    })
  }
  m.at()
}

/** 10. FORKWHISKS — dichotomous 3-winged whisk ferns & single-leaf adder's-tongue / moonwort ferns. */
export function buildForkwhisk(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ whisk: 3.5, adder: 3.2, moonwort: 2.2, weeping: 2 }))
  const a0 = rng.range(0, TAU)
  mound(ctx, m, H * 0.16, H * 0.16, H * 0.045, rng.range(0, 60), { tone: 0.12, glow: 0.15 })
  groundRoots(ctx, m, foot(H * 0.07))

  if (plan === 'whisk' || plan === 'weeping') {
    // Classic Psilotum dichotomous leafless 3-winged green broomsticks studded with glowing 3-lobed synangia!
    const weep = plan === 'weeping', r0 = clamp(H * g.girth, H * 0.008, H * 0.02)
    let anchor = [0, H * 0.025, 0], anchorBind = [0, 0]
    if (weep) {
      // Gnarled overarching weathered snag rooted directly through the mound holding a cascading whisk-fern curtain.
      const sPts = curve([[-H * 0.14, 0, 0], [-H * 0.08, H * 0.52, H * 0.02], [H * 0.08, H * 0.88, 0], [H * 0.24, H * 0.9, -H * 0.02]], ctx.k(16, 7))
      flares(ctx, m, sPts[0], H * 0.052, 5, { reach: [2.0, 3.2], dark: 0.42 })
      const snag = wood(ctx, m, sPts, t => H * 0.052 * (1.2 - t * 0.52) * (1 + 0.45 * Math.exp(-t * 14)), {
        sides: 10, section: (a, t) => 1 + 0.14 * Math.cos(a * 5 + t * 8), bind: () => [0, 0], skin: [0.08, 0.2], color: t => shade(pal.base, 0.36 + t * 0.16), cap: 'round',
      })
      anchor = snag.at(0.86).p
    }
    const growFork = (p, d, L, rad, lv, maxLv, fl0, ph0, plane) => {
      const N = ctx.k(7, 4), drift = rng.range(-0.06, 0.06)
      const pts = walk(p, d, L, N, (dir, t, pt) => {
        if (pt[1] < H * 0.06) return safeNorm([dir[0], Math.max(0.18, dir[1] + 0.45), dir[2]], UP)
        return add(dir, [0, (weep ? -0.95 : 0.22) * t / N, 0])
      })
      const fl1 = clamp(fl0 + (1 - fl0) * (lv >= maxLv ? 0.85 : 0.35))
      const br = wood(ctx, m, pts, t => rad * (1 - t * 0.28), {
        sides: 9, flat: weep ? 0.38 : 1, twist: weep ? 0.6 : 1.2,
        section: weep ? undefined : a => 1 + 0.26 * Math.cos(a * 3),
        bind: t => [mix(fl0, fl1, t), ph0 + drift * t], skin: [0.42, 0.58],
        color: (t, a) => {
          const ridge = Math.max(0, Math.cos(a * 3)) ** 4
          return lerp3(pal.leafAt(clamp(0.16 + lv * 0.15 + t * 0.3)), pal.rim, ridge * 0.42)
        },
        glow: (t, a) => [pal.glow, Math.max(0, Math.cos(a * 3)) ** 10 * (0.28 + 0.45 * (lv / Math.max(1, maxLv))) * lit],
        cap: lv >= maxLv ? 'point' : 'round',
      })
      // Glowing 3-lobed spore synangia along upper branches!
      if (lv >= maxLv - 1) {
        const ns = lv === maxLv ? 3 : 2
        for (let k = 0; k < ns; k++) {
          const t = mix(0.28, 0.84, (k + 0.5) / ns), q = br.at(t), sa = k * 2.4 + lv
          const out = aroundDir(q.dir, sa)
          synangium(ctx, m, mad(q.p, out, q.r * 0.72), out, clamp(rad * 1.65, H * 0.011, H * 0.028), [q.flex, q.phase], q.phase + k * 0.1)
        }
      }
      if (lv >= maxLv) return
      const end = br.at(1), ax = safeNorm(rotate(plane, end.dir, Math.PI * 0.5), perp(end.dir))
      const sp = mix(0.32, 0.58, g.spread) * rng.range(0.86, 1.14)
      for (const sg of [-1, 1]) {
        const cd = safeNorm(rotate(end.dir, ax, sg * sp), end.dir)
        growFork(end.p, cd, L * rng.range(0.72, 0.88), rad * 0.78, lv + 1, maxLv, end.flex, end.phase, ax)
      }
    }
    const nBase = weep ? 6 : Math.max(3, Math.round(clamp(g.arms, 3, 6)))
    const maxLv = ctx.detail < 0.35 ? 2 : 3
    for (let i = 0; i < nBase; i++) {
      const a = a0 + i / nBase * TAU + rng.range(-0.2, 0.2), out = flatDir(a)
      const start = weep ? anchor : [out[0] * H * 0.055, H * 0.02, out[2] * H * 0.055]
      const d0 = weep ? safeNorm(add(mul(out, 0.65), [0, -0.68, 0]), DOWN) : safeNorm(add(mul(out, 0.24 + g.spread * 0.25), UP), UP)
      growFork(start, d0, H * (weep ? 0.22 : 0.28) * rng.range(0.85, 1.15), r0 * (weep ? 1.1 : 1), 0, maxLv, anchorBind[0], i / nBase, perp(d0))
    }
  } else {
    // Adder's-tongue (single fleshy clasping leaf + double-ranked glowing spore spike) OR Moonwort (crescent pinnae + grape panicle)!
    const moon = plan === 'moonwort', nStalks = rng.int(3, 5), r0 = clamp(H * g.girth, H * 0.009, H * 0.022)
    for (let i = 0; i < nStalks; i++) {
      const q = nStalks > 1 ? i / (nStalks - 1) : 0, a = a0 + i * GOLDEN, out = flatDir(a), ph = i / nStalks
      const hS = H * mix(0.96, 0.62, q) * rng.range(0.9, 1.06), splitH = hS * rng.range(0.36, 0.48)
      const base = [out[0] * H * 0.095 * q, H * 0.012, out[2] * H * 0.095 * q]
      const splitP = [base[0] + out[0] * H * 0.075, splitH, base[2] + out[2] * H * 0.075]
      const lower = wood(ctx, m, [base, lerp(base, splitP, 0.5), splitP], t => r0 * (1.2 - t * 0.25), {
        sides: 8, cap: 'round', bind: t => [clamp(t * 0.28), ph], skin: [0.45, 0.62],
        color: t => pal.leafAt(0.14 + t * 0.38),
      })
      const sq = lower.at(1)
      if (!moon) {
        // One bold fleshy cupped ovate adder's-tongue leaf clasping the upright spore-spike base!
        const lDir = safeNorm(add(mul(out, 0.62), [0, 0.78, 0]), UP)
        simpleLeaf(ctx, m, sq.p, lDir, UP, hS * 0.44, hS * 0.22, {
          bind: [sq.flex, sq.phase], phase: ph, gloss: 0.78, soft: 0.58, cup: 0.55, droop: 0.14,
          edgeGlow: 0.32, veinGlow: 0.35, nu: 8, nv: 10,
        })
        // Tall upright double-ranked adder's-tongue spore spike thrusting straight out of the leaf's heart!
        const spTop = [splitP[0] + out[0] * H * 0.02, hS, splitP[2] + out[2] * H * 0.02]
        const spike = wood(ctx, m, [splitP, lerp(splitP, spTop, 0.5), spTop], t => r0 * mix(0.62, 0.24, t), {
          sides: 7, cap: 'point', closeBase: false, bind: t => [clamp(sq.flex + t * 0.52), sq.phase], skin: [0.45, 0.6],
          color: t => pal.stemAt(0.35 + t * 0.55),
        })
        const pairs = lod(ctx, 14, 7, 0.45), side = [-out[2], 0, out[0]]
        for (let k = 0; k < pairs; k++) {
          const t = mix(0.38, 0.94, k / Math.max(1, pairs - 1)), bq = spike.at(t)
          const env = Math.sin(Math.PI * ((k + 0.5) / pairs)) ** 0.55
          for (const sg of [-1, 1]) {
            const bd = safeNorm(add(mul(side, sg), [0, 0.18, 0]), side)
            m.at().root(bq.p, bd, true).bind(bq.flex, bq.phase); m.held = true
            turned(m, mad(bq.p, side, sg * bq.r * 0.65), bd, r0 * 0.82 * env, PROFILES.ball, {
              sides: 6, paint: v => m.flex(0).skin(0.75, 0.92, 0.25).ink(pal.tip).glow(pal.glow2, (0.55 + 0.42 * v) * lit),
            })
            m.held = false
          }
        }
      } else {
        // Moonwort: sterile frond of paired crescent-moon fleshy pinnae + fertile branched grape-cluster spore panicle!
        const fDir = safeNorm(add(mul(out, 0.72), [0, 0.68, 0]), UP)
        const frond = wood(ctx, m, [splitP, mad(splitP, fDir, hS * 0.24), mad(splitP, fDir, hS * 0.46)], t => r0 * (0.72 - t * 0.45), {
          sides: 6, cap: 'point', closeBase: false, bind: t => [clamp(sq.flex + t * 0.3), sq.phase], color: t => pal.leafAt(0.25 + t * 0.45),
        })
        const lf = leafFrame(splitP, fDir, UP)
        for (let k = 0; k < 5; k++) {
          const t = mix(0.18, 0.92, k / 4), fq = frond.at(t), cL = hS * mix(0.14, 0.065, k / 4)
          for (const sg of [-1, 1]) {
            const cd = safeNorm(add(mul(lf.x, sg * 0.92), mul(fq.dir, 0.35)), lf.x)
            simpleLeaf(ctx, m, fq.p, cd, lf.z, cL, cL * 0.95, { bind: [fq.flex, fq.phase], phase: ph + k * 0.08, gloss: 0.72, cup: 0.35, droop: 0.08, heart: 0.6, edgeGlow: 0.25, nu: 5, nv: 5 })
          }
        }
        // Fertile upright branched panicle of glowing spore grapes.
        const panPts = [splitP, add(splitP, [0, (hS - splitH) * 0.5, 0]), add(splitP, [-out[0] * H * 0.04, hS - splitH, -out[2] * H * 0.04])]
        const pan = wood(ctx, m, panPts, t => r0 * (0.65 - t * 0.4), {
          sides: 6, cap: 'point', closeBase: false, bind: t => [clamp(sq.flex + t * 0.48), sq.phase], color: t => pal.stemAt(0.4 + t * 0.5),
        })
        for (let k = 0; k < 6; k++) {
          const t = mix(0.42, 0.95, k / 5), pq = pan.at(t), pa = k * GOLDEN + a, pOut = aroundDir(pq.dir, pa)
          const bL = hS * mix(0.11, 0.045, k / 5), tipP = mad(pq.p, safeNorm(add(pOut, [0, 0.45, 0]), UP), bL)
          const subB = wood(ctx, m, [pq.p, tipP], () => r0 * 0.26, { sides: 4, cap: 'none', closeBase: false, bind: s => [clamp(pq.flex + s * 0.06), pq.phase], color: () => pal.stemAt(0.7) })
          for (let b = 0; b < 3; b++) {
            const bq = subB.at(mix(0.4, 1, b / 2))
            m.at().root(bq.p, UP, true).bind(bq.flex, bq.phase); m.held = true
            turned(m, mad(bq.p, UP, -r0 * 0.25), UP, r0 * 0.72, PROFILES.ball, {
              sides: 5, paint: v => m.flex(0).skin(0.75, 0.92).ink(pal.tip).glow(pal.glow2, (0.55 + 0.42 * v) * lit),
            })
            m.held = false
          }
        }
      }
    }
  }
  m.at()
}

// ============================================================================
// 11. STARPEATS — spongy star-tipped Sphagnum bog mosses with water-lens beads & spore capsules
// ============================================================================

/** One upright Sphagnum moss shoot topped by a crisp 5-6 rayed starry capitulum & glistening water-lens droplet.
 *  Built as stem surfaces (part = 0) so densely overlapping starry carpets never slip on beat. */
function sphagnumShoot(ctx, m, base, up, shootH, starR, { rays = 5, ph = 0, bead = true, sink = 0.04 } = {}) {
  const { pal, lit } = ctx, f = rightFrame(base, up)
  const top = mad(base, f.y, shootH)
  const footP = [base[0], Math.max(0, base[1] - sink), base[2]]
  // Spongy stem rooted deeply inside the bog cushion (down toward y = 0) so no shoot can ever float.
  const st = wood(ctx, m, [footP, lerp(base, top, 0.45), top], t => starR * mix(0.24, 0.16, t), {
    sides: 5, cap: 'round', bind: t => [clamp(t * 0.12), ph], skin: [0.65, 0.35],
    color: t => shade(pal.leafAt(0.12 + t * 0.38), 0.72),
  })
  const e = st.at(1)
  // Lower pendant branch-fascicle skirt tucked under the star crown, carpeting the bog cushion in spongy texture.
  const fq = st.at(0.55)
  for (let i = 0; i < rays; i++) {
    const a = (i + 0.5) / rays * TAU + ph * 6
    const lf = aroundFrame({ ...f, o: fq.p }, a, 2.08, starR * 0.12, 0)
    shapedPetal(ctx, m, lf, starR * 0.85, {
      width: 0.28, at: 0.38, claw: 0.1, cup: 0.35, reflex: 0.22, point: 1, nu: 2, nv: 3, phase: ph, sway: 0.03, stem: true,
      paint: (s, v) => m.bind(fq.flex, fq.phase).skin(0.65, 0.35).ink(shade(pal.leafAt(0.14 + v * 0.35), 0.68), 0.5 + 0.5 * v).glow(),
    })
  }
  // Signature crisp 5-6 pointed Sphagnum starry capitulum crown (outer ray whorl + bright tight inner star)!
  m.at().bind(e.flex, e.phase)
  for (let tier = 0; tier < 2; tier++) {
    const n = rays, tilt = tier === 0 ? 1.32 : 0.64, rLen = starR * (tier === 0 ? 1.12 : 0.66)
    for (let i = 0; i < n; i++) {
      const a = (i + tier * 0.5) / n * TAU + ph * 6
      shapedPetal(ctx, m, aroundFrame({ ...f, o: e.p }, a, tilt, starR * (tier === 0 ? 0.1 : 0.04), starR * tier * 0.03), rLen, {
        width: tier === 0 ? 0.36 : 0.42, at: 0.42, claw: 0.12, cup: 0.45, reflex: tier === 0 ? 0.28 : -0.1, point: 1,
        nu: 2, nv: 4, phase: ph, sway: 0.04, stem: true,
        paint: (s, v) => {
          const edge = smooth(0.7, 1, Math.max(Math.abs(s), v))
          const c = lerp3(pal.leafAt(clamp(0.24 + v * 0.58)), pal.discAt(0.72), tier * 0.45 + edge * 0.35)
          m.bind(e.flex, e.phase).skin(0.78, 0.55, 0.16).ink(c, 0.58 + 0.42 * v)
            .glow(tier ? pal.glow2 : pal.glow, clamp((tier * 0.52 + edge * 0.45) * (0.4 + 0.6 * v)) * lit)
        },
      })
    }
  }
  // Translucent water-storage lens droplet nestled deeply in the starry capitulum heart!
  if (bead) {
    m.at({ ...f, o: e.p }, starR).bind(e.flex, e.phase).root([0, 0, 0], UP, false)
    glassTurned(m, [0, -0.08, 0], UP, 0.26, PROFILES.ball, {
      sides: 6, paint: v => m.flex(0).skin(0.92, 1.0, 0.45).ink(pal.rim).glow(pal.glow2, (0.35 + 0.5 * v) * lit),
    })
  }
  m.at()
}

/** 11. STARPEATS — spongy star-tipped Sphagnum bog cushions with water lenses & glowing spore capsules. */
export function buildStarpeat(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ hummock: 3.2, terraced: 2.6, tuft: 2.6, atoll: 2.4 }))
  const R = H * mix(0.45, 0.72, g.spread) * (plan === 'tuft' ? 0.74 : plan === 'atoll' ? 1.08 : 1)
  const mH = H * (plan === 'tuft' ? 0.44 : plan === 'terraced' ? 0.34 : plan === 'atoll' ? 0.29 : 0.25)
  const seed = rng.range(0, 60), rays = rng.pick([5, 5, 6])
  const wobAt = a => 1 + 0.16 * Math.sin(a * 5 + seed) + 0.08 * Math.cos(a * 3 - seed)

  // Unified dark matte bumpy peat cushion grounded solidly on y = 0 so stars read as a velvety bog carpet.
  const nu = ctx.k(34, 16), nv = ctx.k(16, 8), a0 = rng.range(0, TAU)
  const yAt = (x, z) => {
    const a = Math.atan2(z, x), wob = wobAt(a)
    const q = clamp(Math.hypot(x, z) / (R * wob))
    if (q >= 1) return 0
    const bump = 1 + 0.22 * noise(x / R * 5 + seed, 1, z / R * 5) + 0.1 * noise(x / R * 12, 3, z / R * 12)
    if (plan === 'atoll') {
      // Genuine sunken peat crater bowl: solid floor in center rising to a bold bog ring around q = 0.56.
      const rim = Math.sin(q * Math.PI) ** 0.72
      const bowl = 0.22 * (1 - q) * (1 - q) + 0.92 * rim
      return Math.max(0, mH * bowl * bump)
    }
    if (plan === 'terraced') {
      // Distinct twin-stepped peat terrace with asymmetric shoulder hummock!
      const step = Math.cos(q * Math.PI * 0.5) ** 0.88 + 0.32 * Math.sin(q * 8.5 + 0.6) * (1 - q * 0.7)
      const subH = 0.35 * Math.exp(-(((x - R * 0.32) / (R * 0.38)) ** 2 + ((z + R * 0.18) / (R * 0.38)) ** 2))
      return Math.max(0, mH * clamp(step + subH, 0.06, 1.38) * (1 - q ** 4) * (0.9 + 0.14 * bump))
    }
    if (plan === 'tuft') return Math.max(0, mH * Math.cos(q * Math.PI * 0.5) ** 0.65 * bump)
    return Math.max(0, mH * Math.cos(q * Math.PI * 0.5) ** 0.95 * bump)
  }
  const tri0 = m.solid.length
  m.at().bind(0, 0).flex(0)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, wob = wobAt(a)
    const x = Math.cos(a) * R * wob * q, z = Math.sin(a) * R * wob * q
    return [x, q >= 0.999 ? 0 : yAt(x, z), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const n = 0.5 + 0.5 * noise(p[0] / R * 7 + seed, p[1] * 6, p[2] / R * 7)
      const c = shade(lerp3(pal.leafAt(0.08 + v * 0.24), pal.stemAt(0.14), n * 0.45), 0.38 + 0.2 * v)
      m.root([p[0], 0, p[2]], UP, false).skin(0.28, 0.12, 0).ink(ctx.mark(c, p, v), 0.45 + 0.55 * v).glow(pal.glow, n * 0.08 * v * lit)
    },
  })
  seal(m, tri0)
  // Glowing translucent peat-water pool grounded cleanly to y = 0 and extending wide into the atoll peat ring so it never floats!
  if (plan === 'atoll') {
    const pR = R * 0.46, poolTop = mH * 0.56
    m.at().bind(0, 0).flex(0)
    surface(m, ctx.k(24, 12), 6, (u, v) => {
      const a = u * TAU
      const rr = v === 0 || v === 1 ? 0 : v <= 0.5 ? pR * smooth(0, 0.2, v) : pR * (1 - (v - 0.5) * 2)
      const y = v < 0.22 ? 0 : v < 0.52 ? mix(0, poolTop * 0.94, (v - 0.22) / 0.3) : mix(poolTop * 0.94, poolTop, (v - 0.52) / 0.48)
      return [Math.cos(a) * rr, y, Math.sin(a) * rr]
    }, {
      loop: true, glass: true,
      paint: (u, v, p) => m.root([p[0], 0, p[2]], UP, false).skin(0.86, 1.0, 0.48).ink(pal.discAt(0.65)).glow(pal.glow, (0.4 + smooth(0.45, 1, v) * 0.48) * lit),
    })
  }
  // Dense lush interlocking carpet of upright star-tipped Sphagnum capitula covering the cushion & dressing the outer rim!
  const nShoots = lod(ctx, Math.round(clamp(g.stars ?? 86, 56, 118)), 24, 0.55)
  const shootScale = plan === 'tuft' ? 1.24 : 1.04
  for (let i = 0; i < nShoots; i++) {
    const q = Math.sqrt((i + 0.3) / nShoots), a = a0 + i * GOLDEN
    if (plan === 'atoll' && q < 0.38) continue
    const wob = wobAt(a), rr = q * R * wob * 0.91, x = Math.cos(a) * rr, z = Math.sin(a) * rr
    const surfY = yAt(x, z), y = Math.max(0, surfY - H * 0.006)
    const sH = H * mix(plan === 'tuft' ? 0.24 : 0.19, 0.068, q) * shootScale * rng.range(0.82, 1.18)
    const starR = H * mix(0.11, 0.074, q) * shootScale * rng.range(0.85, 1.15)
    const up = safeNorm([Math.cos(a) * q * (plan === 'tuft' ? 0.85 : 0.62), 1, Math.sin(a) * q * (plan === 'tuft' ? 0.85 : 0.62)], UP)
    sphagnumShoot(ctx, m, [x, y, z], up, sH, starR, { rays, ph: i / nShoots, bead: i % 2 === 0, sink: Math.max(H * 0.04, surfY * 0.5) })
  }
  // Slender pale glassy arching stalks rooted deeply into the cushion, hoisting dark-and-gold glowing spore capsules!
  const nCaps = lod(ctx, rng.int(6, 12), 4, 0.45)
  for (let i = 0; i < nCaps; i++) {
    const q = mix(plan === 'atoll' ? 0.46 : 0.1, 0.74, (i + 0.5) / nCaps), a = a0 + i * GOLDEN + 0.8
    const rr = q * R * wobAt(a) * 0.82, x = Math.cos(a) * rr, z = Math.sin(a) * rr
    const surfY = yAt(x, z), y0 = Math.max(0, surfY - H * 0.04)
    const cH = H * rng.range(0.34, 0.62) * (1.12 - q * 0.32), ph = i / nCaps
    const bow = H * rng.range(0.03, 0.075), bowA = a + rng.range(-0.6, 0.6)
    const mid = [x + Math.cos(bowA) * bow * 0.45, surfY + cH * 0.56, z + Math.sin(bowA) * bow * 0.45]
    const top = [x + Math.cos(bowA) * bow, surfY + cH, z + Math.sin(bowA) * bow]
    const stalk = wood(ctx, m, [[x, y0, z], mid, top], t => H * 0.0046 * (1.1 - t * 0.3), {
      sides: 5, cap: 'round', bind: t => [clamp(t * 0.45), ph], skin: [0.8, 0.9, 0.25],
      color: t => pal.rim, glow: t => [pal.glow, t * 0.45 * lit],
    })
    const e = stalk.at(1), capR = H * rng.range(0.022, 0.034)
    m.at(rightFrame(e.p, e.dir), capR).bind(e.flex, e.phase)
    surface(m, ctx.k(10, 6), ctx.k(8, 4), (u, v) => {
      const ang = u * TAU, b = v * Math.PI, r = Math.sin(b) * (1 + 0.08 * Math.exp(-(((v - 0.72) / 0.08) ** 2)))
      return [Math.cos(ang) * r, -0.18 + (1 - Math.cos(b)) * 0.95, Math.sin(ang) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const lid = Math.exp(-(((v - 0.72) / 0.08) ** 2))
        const c = lerp3(shade(pal.base, 0.38), pal.tip, lid * 0.85)
        m.flex(0).skin(0.35, 0.96, 0.25).ink(c, 0.65 + 0.35 * v).glow(pal.glow2, (lid * 0.95 + 0.15) * lit)
      },
    })
  }
  m.at()
}

// ============================================================================
// 12. SPORESPIKES — flat dark-green ruffled hornwort rosettes bristling with split glowing spore horns
// ============================================================================

/** One hornwort spore horn: basal fleshy involucre collar anchored cleanly to y = 0 + slender horn splitting into twin curling valves round a blazing columella! */
function sporeHorn(ctx, m, base, dir, L, r0, { split = 0.48, curl = 1.05, ph = 0 } = {}) {
  const { pal, rng, lit } = ctx, N = ctx.k(14, 7), sw = L * 0.2
  const side = safeNorm(cross(dir, UP), perp(dir)), ax = cross(dir, side)
  const footP = [base[0], 0, base[2]], sink = base[1] / Math.max(r0, 1e-4)
  const alOf = y => clamp((y - base[1]) / Math.max(L, 1e-4))
  // Basal tubular involucre sheath anchored through the thallus (part = 0 so it never slips against the thallus on beat!).
  m.at(rightFrame(base, dir), r0).bind(0, ph)
  const invTop = 3.05 + sink * 0.74
  turned(m, [0, -sink, 0], UP, 1.35, [[0, 0], [1.15, 0.5 + sink * 0.74], [1.05, 1.7 + sink * 0.74], [0.82, 2.9 + sink * 0.74], [0, invTop]], {
    sides: ctx.sides(7),
    paint: v => {
      const ly = -sink + v * invTop * 1.35
      m.root([0, ly, 0], UP, false).flex(sw / r0, clamp((ly * r0) / Math.max(L, 1e-4)), ph)
        .skin(0.55, 0.48).ink(pal.leafAt(0.14 + v * 0.38), 0.6 + 0.4 * v).glow(pal.glow, v * 0.2 * lit)
    },
  })
  m.at()

  // Compute the horn spine curve from base to tip.
  const bow = rng.range(0.18, 0.55), pts = []
  let p = base, d = safeNorm(dir, UP)
  for (let i = 0; i <= N; i++) {
    const t = i / N; pts.push({ p, d, t }); p = mad(p, d, L / N)
    d = safeNorm(add(d, mul(ax, bow * (0.3 + t) / N)), d)
  }
  const splitIdx = split > 0.08 ? Math.max(2, Math.floor((1 - split) * N)) : N
  const unsplit = [footP, ...pts.slice(0, splitIdx + 1).map(q => q.p)]
  // Lower intact horn tube anchored down to y = 0 through the thallus (part = 0 round local spine!).
  m.at().bind(0, ph); m.held = true
  tube(m, unsplit, {
    keepRoot: true, sides: ctx.sides(7), cap: split > 0.08 ? 'round' : 'point',
    radius: t => r0 * mix(1.05, split > 0.08 ? 0.68 : 0.14, t),
    paint: (t, ang, pt) => {
      const al = alOf(pt[1])
      m.root(pt, UP, false).flex(sw, al, ph).skin(0.52, 0.55).ink(pal.leafAt(clamp(0.18 + al * 0.62)), 0.55 + 0.45 * al)
        .glow(pal.glow, smooth(0.5, 1, al) * 0.45 * lit)
    },
  })
  // If mature (split > 0.08): horn bifurcates cleanly from splitIdx into TWO curling ribbon valves + blazing central columella!
  if (split > 0.08) {
    const spLen = N - splitIdx, rJoin = r0 * 0.68
    // Blazing central columella needle rising straight through the split!
    const colPts = pts.slice(splitIdx).map(q => q.p)
    tube(m, colPts, {
      keepRoot: true, sides: 5, cap: 'point', radius: t => rJoin * mix(0.45, 0.12, t),
      paint: (t, ang, pt) => {
        m.root(pt, UP, false).flex(sw, alOf(pt[1]), ph).skin(0.85, 0.92, 0.3).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * t) * lit)
      },
    })
    // Twin diverging curling ribbon-valves peeling back from the columella!
    for (const sg of [-1, 1]) {
      const nv = Math.max(4, spLen)
      surface(m, 3, nv, (u, v) => {
        const s = (u - 0.5) * 2, idx = Math.min(N, splitIdx + Math.round(v * spLen))
        const q = pts[idx], w = rJoin * 1.28 * (1 - v * 0.52)
        const splay = sg * (rJoin * 0.35 + L * split * 0.32 * v ** 1.45 * curl)
        const tw = v * 2.4 * sg * curl, cs = Math.cos(tw), sn = Math.sin(tw)
        const vSide = add(mul(side, cs), mul(ax, sn)), vNrm = add(mul(side, -sn), mul(ax, cs))
        return add(add(q.p, mul(side, splay)), add(mul(vSide, s * w), mul(vNrm, Math.abs(s) * w * 0.3)))
      }, {
        thin: true,
        paint: (u, v, pt) => {
          const edge = smooth(0.55, 1, Math.abs((u - 0.5) * 2))
          const c = lerp3(pal.leafAt(0.45 + v * 0.4), pal.tip, edge * 0.6 + v * 0.35)
          m.root(pt, UP, false).flex(sw, alOf(pt[1]), ph).skin(0.62, 0.65, 0.18).ink(c, 0.6 + 0.4 * v)
            .glow(edge > 0.35 ? pal.glow2 : pal.glow, clamp(0.25 + edge * 0.68 + v * 0.35) * lit)
        },
      })
    }
  }
  m.held = false; m.at()
}

/** One ground-hugging ruffled velvet hornwort thallus rosette with glowing internal symbiotic pockets. */
function hornThallus(ctx, m, cx, cz, R, thick, seed) {
  const { pal, lit } = ctx, nu = ctx.k(48, 28), nv = ctx.k(12, 6), lobes = 7
  const edgeR = a => R * (0.86 + 0.16 * Math.sin(a * lobes + seed) + 0.09 * Math.cos(a * (lobes + 2) - seed * 1.3))
  const topY = (x, z) => {
    const a = Math.atan2(z - cz, x - cx), er = edgeR(a), q = clamp(Math.hypot(x - cx, z - cz) / er)
    const ruff = Math.sin(a * lobes + seed) * thick * 0.56 * smooth(0.36, 1, q)
    const curlUp = thick * 0.24 * smooth(0.68, 1, q) * (0.5 + 0.5 * Math.sin(a * lobes + seed))
    return Math.max(thick * 0.16, thick * (1.08 - q * 0.55) + ruff + curlUp)
  }
  const tri0 = m.solid.length
  m.at().bind(0, 0).flex(0)
  // Tapered organic skirt curling softly up to the ruffled velvet margin (v=0 grounded at y=0, v=1 at center).
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = v < 0.18 ? mix(0.92, 1.0, v / 0.18) : (1 - v) / 0.82, er = edgeR(a)
    const x = cx + Math.cos(a) * er * q, z = cz + Math.sin(a) * er * q
    const y = v < 0.18 ? mix(0, topY(x, z), (v / 0.18) ** 0.72) : topY(x, z)
    return [x, Math.max(0, y), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = v < 0.18 ? 1 : (1 - v) / 0.82, rim = smooth(0.74, 1, q)
      // Glowing cyanobacteria symbiotic pockets embedded inside the dark velvet rosette!
      const pocket = smooth(0.42, 0.86, noise(p[0] / R * 9 + seed, 2.1, p[2] / R * 9)) * (1 - rim)
      const c = lerp3(shade(pal.leafAt(0.08 + q * 0.28), 0.46), pal.rim, rim * 0.36 + pocket * 0.35)
      m.root([p[0], 0, p[2]], UP, false).skin(0.55, 0.32, 0.06).ink(ctx.mark(c, p, q), 0.48 + 0.52 * q)
        .glow(pocket > 0.35 ? pal.glow2 : pal.glow, clamp(pocket * 0.88 + rim * 0.28) * lit)
    },
  })
  seal(m, tri0)
  return { edgeR, topY }
}

/** 12. SPORESPIKES — flat dark-green ruffled hornwort rosettes bristling with split glowing spore horns. */
export function buildSporespike(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ rosette: 3.5, colony: 2.8, crown: 2.2, drift: 2 }))
  const R = H * mix(0.42, 0.68, g.spread), thick = H * 0.05, seed = rng.range(0, 80)
  const windA = rng.range(0, TAU), wind = flatDir(windA)
  const pads = []
  if (plan === 'colony') {
    const nP = rng.int(3, 5)
    for (let i = 0; i < nP; i++) {
      // Keep every satellite pad overlapping generously with the central pad so the whole colony is ONE connected mat!
      const a = i / nP * TAU + seed, d = i ? R * rng.range(0.36, 0.52) : 0, rP = R * (i ? rng.range(0.56, 0.7) : 0.78)
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d
      pads.push({ cx, cz, r: rP, ...hornThallus(ctx, m, cx, cz, rP, thick * (i ? 0.85 : 1), seed + i * 5) })
    }
  } else {
    pads.push({ cx: 0, cz: 0, r: R, ...hornThallus(ctx, m, 0, 0, R, thick * (plan === 'crown' ? 1.3 : 1), seed) })
    // Second smaller ruffled inner rosette tier for lush layered Anthoceros velvet!
    hornThallus(ctx, m, 0, 0, R * 0.62, thick * 1.45, seed + 3.7)
  }
  // Forest of slender upright & split-tipped spore horns bristling out of the thallus rosettes!
  const nHorns = lod(ctx, Math.round(clamp(g.horns ?? 24, 10, 38)), 10, 0.5)
  const rBase = clamp(H * g.girth, H * 0.009, H * 0.022)
  for (let i = 0; i < nHorns; i++) {
    const pad = pads[i % pads.length], q = Math.sqrt(((i / pads.length) + 0.35) / Math.max(1, nHorns / pads.length))
    const a = i * GOLDEN + seed, er = pad.edgeR(a), rr = clamp(q, 0.05, 0.8) * er
    const x = pad.cx + Math.cos(a) * rr, z = pad.cz + Math.sin(a) * rr
    const y = Math.max(H * 0.008, pad.topY(x, z) - H * 0.006)
    const lean = plan === 'drift' ? 0.52 : mix(0.08, 0.4, q)
    const d0 = plan === 'drift'
      ? safeNorm(add(mul(wind, 0.58), [Math.cos(a) * 0.14, 1, Math.sin(a) * 0.14]), UP)
      : safeNorm([Math.cos(a) * lean, 1, Math.sin(a) * lean], UP)
    const hL = H * mix(0.98, 0.42, q * 0.85) * rng.range(0.84, 1.12)
    // Mature tall central horns split deep into twin curling ribbon valves; young outer horns stay needle-like!
    const split = q < 0.7 ? rng.range(0.34, plan === 'crown' ? 0.68 : 0.56) : (rng.chance(0.35) ? 0.24 : 0)
    sporeHorn(ctx, m, [x, y, z], d0, hL, rBase * mix(1.15, 0.72, q), {
      split, curl: plan === 'crown' ? 1.35 : 1.05, ph: i / nHorns,
    })
  }
  m.at()
}
