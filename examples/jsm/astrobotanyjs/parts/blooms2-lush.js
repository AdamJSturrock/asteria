// Families 1-4: Spiralroses, Bellcurtains (jellybell), Eyeblooms, Starbursts.
import { add, clamp, cross, curve, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { tune } from '../core/color.js'
import { PROFILES, surface, turned } from '../core/shapes.js'
import { ORGANS } from './organs.js'
import { ride } from './ride.js'
import {
  aroundFrame, atPath, basalFoliage, cleanPath, clearOf, dressCalyx, faceFrame,
  facingFrame, fanVein, foot, groundRoots, holdPivot, mixc, rooted,
  safeFrame, sculptPetal, sculptStalk, solidTube, stamen, stemLeaf, tint, UP,
} from './blooms2.js'

// ===========================================================================
// 1. SPIRALROSES — hundreds of petals in a golden-angle spiral, lit edges
// ===========================================================================

function roseOptions(rng, ctx) {
  const g = ctx.g, pal = ctx.pal
  return {
    petals: Math.round(mix(135, 205, clamp(g.petals ?? rng.next()))),
    unfurl: clamp(g.unfurl ?? rng.range(0.35, 0.95), 0.2, 1),
    curl: rng.range(0.5, 1.25),
    edgeGlow: rng.range(0.88, 1),
    twoTone: rng.chance(0.65),
    tip: rng.pick(['round', 'point', 'notch']),
    ruffle: rng.chance(0.45) ? rng.range(0.05, 0.16) : 0,
    veinColor: tune(pal.disc, -0.28, 1.38),
    edgeColor: rng.chance(0.55) ? pal.glow2 : pal.glow,
    thorns: rng.chance(0.85),
  }
}

/** One spiralrose of radius R on frame f: golden-angle Fibonacci rosette with glowing edge threads. */
export function spiralRoseHead(ctx, m, f, R, o, { scaleCount = 1, open = 1, phase = 0 } = {}) {
  const { rng, pal, lit } = ctx
  const r0 = R * 0.14, n = Math.max(32, ctx.count(Math.round(o.petals * scaleCount * mix(0.36, 1, open))))
  const dense = n > 120, nu = dense ? 6 : 7, nv = dense ? 7 : 8
  holdPivot(m, f.o, f.y, () => {
    // Swollen urn-shaped rose hip receptacle and 5 curling mossy sepals.
    dressCalyx(ctx, m, f, r0, {
      sepals: 5, sepalLen: 3.7, sepalTilt: mix(0.42, 2.05, open), sepalW: 0.25,
      sepalCurl: 1.0, dark: 0.72, glow: 0.12, phase,
      profile: [[0, -0.95], [0.42, -0.75], [0.88, -0.25], [1.12, 0.28], [0.95, 0.72], [0.85, 0.98], [0, 1.05]],
    })
    // Lit nectar-heart & miniature golden stamen ring hidden inside the innermost whorl.
    m.at(f, r0)
    turned(m, [0, 0.85, 0], UP, 0.42, rooted(PROFILES.bead), {
      sides: ctx.sides(8),
      paint: v => m.flex(0).skin(0.65, 0.85).ink(mixc(pal.throat, pal.tip, v), 0.8).glow(pal.glow, (0.6 + 0.4 * v) * lit),
    })
    m.at()
    if (open > 0.55) {
      const ns = Math.max(5, Math.round(10 * scaleCount))
      for (let i = 0; i < ns; i++) {
        const a = i / ns * TAU + phase * 5, q = aroundFrame(f, a, 0.25, r0 * 0.28, r0 * 0.95)
        stamen(ctx, m, q.o, q.y, R * 0.22, {
          r: R * 0.009, steps: 4, curl: -0.2, antherScale: 2.2, antherKind: 'ball',
          phase: phase + a / TAU, sway: 0.05, antherGlow: 0.92,
        })
      }
    }
    // Hundreds of petals laid out from inner tight spiral bud (k=0) to wide unfurled outer skirts (k=1).
    for (let i = 0; i < n; i++) {
      const k = i / Math.max(1, n - 1)
      const a = i * GOLDEN + phase * TAU
      const unfurl = mix(0.05, 0.74 + o.unfurl * 0.78, k ** 0.88) * mix(0.24, 1, open)
      const tilt = clamp(unfurl + rng.range(-0.04, 0.04), 0.05, 1.58)
      const L = R * mix(0.26, 1.06, k ** 0.62) * mix(0.64, 1, open) * rng.range(0.95, 1.05)
      const rad = r0 * mix(0.18, 0.92, k ** 0.72)
      const h = r0 * mix(1.38, 0.24, k ** 0.82)
      const sh = {
        width: mix(0.56, 0.46, k), at: mix(0.54, 0.66, k), claw: mix(0.14, 0.09, k), clawLen: 0.03,
        tip: k < 0.25 ? 'round' : o.tip, notch: 0.07,
        cup: mix(1.52, 0.42, k ** 0.7), cupEnd: mix(1.08, -0.18 * o.unfurl, k),
        reflex: mix(-0.44, 0.66 * o.unfurl, k ** 1.15) * open,
        curl: k > 0.35 ? o.curl * smooth(0.35, 1, k) * open : -0.3 * (1 - k),
        swirl: mix(0.26, 0.08, k), twist: (1 - k) * 0.2,
        ruffle: o.ruffle * smooth(0.45, 1, k), waves: 4, keel: 0.18,
      }
      const pf = aroundFrame(f, a, tilt, rad, h)
      const ph = (phase + k * 0.35 + a / TAU * 0.15) % 1
      const cInner = tint(pal.discAt(clamp(0.04 + k * 0.38)), 0.72)
      const cOuter = o.twoTone ? mixc(tint(pal.discAt(clamp(0.28 + k * 0.58)), 0.88), pal.rim, 0.26) : tint(pal.discAt(clamp(0.18 + k * 0.68)), 0.84)
      sculptPetal(ctx, m, pf, L, sh, {
        phase: ph, sway: 0.06 + k * 0.05, nu, nv, edgeFocus: true,
        paint: (s, y) => {
          const q = Math.abs(s)
          // Crisp razor-thin luminous thread tracing the full outer rim of every petal against darker velvet interior.
          const topEdge = smooth(0.9, 0.996, y)
          const sideEdge = smooth(0.88, 0.996, q) * smooth(0.16, 0.34, y)
          const rimThread = Math.max(topEdge, sideEdge)
          const vn = fanVein(s, y, 4)
          let col = mixc(cInner, cOuter, smooth(0.1, 0.86, y))
          col = mixc(col, o.veinColor, vn * 0.32 * (1 - rimThread))
          col = mixc(col, pal.tip, rimThread * 0.92)
          const heartGlow = (1 - k) ** 3.2 * (1 - y * 0.7) * 0.45
          const gVal = clamp(rimThread ** 1.25 * o.edgeGlow + heartGlow) * lit
          m.skin(0.76 - rimThread * 0.26, 0.34 + rimThread * 0.56, 0.2)
            .ink(col, 0.34 + 0.66 * smooth(0, 0.45, y + k * 0.24))
            .glow(rimThread > 0.28 ? o.edgeColor : pal.glow, gVal)
        },
      })
    }
  })
  m.at()
}

/** Compound pinnate rose leaf (3 or 5 serrated-look leaflets on a slender petiole stem). */
function roseLeaf(ctx, m, q, out, L, ph) {
  const { pal } = ctx
  const p0 = mad(q.p, out, q.r * 0.4)
  const dir = norm(add(mul(out, 0.9), [0, 0.22, 0]))
  const p1 = mad(p0, dir, L * 0.45), p2 = mad(p1, norm(add(dir, [0, -0.28, 0])), L * 0.55)
  m.at().bind(q.flex, q.phase)
  solidTube(m, [p0, p1, p2], {
    keepRoot: true, sides: 4, cap: 'round', radius: t => L * mix(0.024, 0.012, t),
    paint: t => m.root(t < 0.5 ? lerp(p0, p1, t * 2) : lerp(p1, p2, t * 2 - 1), UP, false).flex(0).skin(0.4, 0.5).ink(tint(pal.stemAt(0.45 + t * 0.4), 0.8), 0.7).glow(),
  })
  const side = norm(cross(UP, dir)), sh = { width: 0.34, at: 0.42, tip: 'point', cup: 0.22, reflex: 0.28, keel: 0.7 }
  const paintL = (s, v) => {
    const vn = fanVein(s, v, 5)
    m.skin(0.42, 0.62).ink(mixc(tint(pal.leafAt(0.1 + v * 0.45), 0.78), pal.top, vn * 0.35), 0.55 + 0.45 * v).glow()
  }
  // Terminal leaflet + pair of lateral leaflets.
  sculptPetal(ctx, m, facingFrame(p2, norm(add(dir, [0, -0.2, 0])), UP), L * 0.52, sh, { phase: ph, sway: 0.08, nu: 4, nv: 7, stem: true, paint: paintL })
  for (const sg of [-1, 1]) {
    const ld = norm(add(mul(side, sg * 0.9), add(mul(dir, 0.35), [0, -0.1, 0])))
    sculptPetal(ctx, m, facingFrame(p1, ld, UP), L * 0.42, sh, { phase: ph + sg * 0.1, sway: 0.07, nu: 4, nv: 6, stem: true, paint: paintL })
  }
}

/** Add curved rose thorns along a cane (built as part of the stem so they never slip). */
function caneThorns(ctx, m, pts, r0, r1, f0, f1, ph) {
  const { pal } = ctx, n = ctx.count(12)
  for (let i = 1; i < n; i++) {
    const t = mix(0.12, 0.86, i / n), s = atPath(pts, t), a = i * GOLDEN * 1.4
    const x = perp(s.d), out = add(mul(x, Math.cos(a)), mul(cross(s.d, x), Math.sin(a)))
    const r = mix(r0, r1, t ** 0.85), base = mad(s.p, out, r * 0.65), dir = norm(add(out, mul(s.d, -0.35)))
    m.at().bind(mix(f0, f1, t), ph)
    turned(m, base, dir, r * 0.55, rooted([[0.85, 0], [0.55, 1.0], [0.22, 2.2], [0, 3.1]], 0.2), {
      sides: 4, bend: v => mul(s.d, -v * v * r * 1.1),
      paint: v => m.root(s.p, UP, false).flex(0).skin(0.25, 0.65).ink(tint(pal.stemAt(0.15 + t * 0.4), 0.72), 0.65 + 0.35 * v).glow(),
    })
  }
}

export function buildSpiralrose(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ solitary: 3, spray: 3, pillar: 2.2, cushion: 2.4 }))
  const o = ctx.once('spiralrose', r => roseOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.008, H * 0.025), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.75, 1.3)
  groundRoots(ctx, m, foot(r0 * 0.9))

  if (plan === 'solitary') {
    const R = H * 0.32 * sz, top = [Math.cos(a0) * H * 0.1, H * 0.76, Math.sin(a0) * H * 0.1]
    const face = norm([Math.cos(a0) * 0.45, 1, Math.sin(a0) * 0.45])
    const pts = curve([[0, 0, 0], [Math.cos(a0 + 1.2) * H * 0.06, H * 0.28, Math.sin(a0 + 1.2) * H * 0.06], [top[0] * 0.8, H * 0.58, top[2] * 0.8], mad(top, face, -R * 0.18), top], ctx.k(24, 10))
    const st = sculptStalk(ctx, m, pts, r0 * 1.3, r0 * 0.65, { f0: 0, f1: 0.42, ph: 0.15, ribs: 6, dark: 0.78 })
    if (o.thorns) caneThorns(ctx, m, st.pts, r0 * 1.3, r0 * 0.65, 0, 0.42, 0.15)
    for (let i = 0; i < 4; i++) {
      const t = mix(0.22, 0.72, i / 3), s = atPath(st.pts, t), a = a0 + i * GOLDEN
      roseLeaf(ctx, m, { p: s.p, dir: s.d, r: mix(r0 * 1.3, r0 * 0.65, t), flex: t * 0.42, phase: 0.15 }, [Math.cos(a), 0, Math.sin(a)], H * mix(0.24, 0.14, i / 3), a / TAU)
    }
    // Side shoot with a half-open spiral bud.
    const sb = atPath(st.pts, 0.56), bOut = [Math.cos(a0 + 2.3), 0, Math.sin(a0 + 2.3)]
    const bTop = add(sb.p, add(mul(bOut, H * 0.22), [0, H * 0.18, 0]))
    const bDir = norm(add(mul(bOut, 0.55), UP))
    sculptStalk(ctx, m, curve([sb.p, lerp(sb.p, bTop, 0.5), bTop], ctx.k(12, 6)), r0 * 0.65, r0 * 0.42, { f0: 0.56 * 0.42, f1: 0.36, ph: 0.15, flare: 0.1, inside: r0 })
    m.bind(0.36, 0.15); spiralRoseHead(ctx.fork('bud'), m, safeFrame(bTop, bDir), R * 0.46, o, { scaleCount: 0.55, open: 0.35, phase: 0.45 })
    m.bind(0.42, 0.15); spiralRoseHead(ctx.fork('hero'), m, safeFrame(top, face), R, o, { scaleCount: 1.05, open: 1, phase: 0.15 })
  } else if (plan === 'pillar') {
    const h = H * 0.94, lean = [Math.cos(a0) * H * 0.14, 0, Math.sin(a0) * H * 0.14]
    const pts = curve([[0, 0, 0], [lean[0] * 0.6, h * 0.32, lean[2] * 0.6], [-lean[0] * 0.45, h * 0.68, -lean[2] * 0.45], [lean[0] * 0.55, h, lean[2] * 0.55]], ctx.k(28, 12))
    const st = sculptStalk(ctx, m, pts, r0 * 1.45, r0 * 0.5, { f0: 0, f1: 0.48, ph: 0.1, ribs: 6, dark: 0.76 })
    if (o.thorns) caneThorns(ctx, m, st.pts, r0 * 1.45, r0 * 0.5, 0, 0.48, 0.1)
    basalFoliage(ctx, m, [0, 0, 0], { n: 6, len: H * 0.22, width: 0.22, kind: 'lance', r0: r0 * 1.2 })
    const k = clamp(Math.round(g.arms ?? 4) + 2, 4, 6), placed = []
    for (let i = 0; i < k; i++) {
      const u = i / Math.max(1, k - 1), t = mix(0.28, 0.98, u), s = atPath(st.pts, t), a = a0 + i * GOLDEN
      const out = [Math.cos(a), 0, Math.sin(a)], R = H * mix(0.19, 0.13, u) * sz
      const isTop = i === k - 1
      const headP = isTop ? s.p : add(s.p, add(mul(out, R * 1.18), [0, R * 0.42, 0]))
      if (!isTop && !clearOf(placed, headP, R * 1.0, H * 0.02)) continue
      placed.push({ p: headP, r: R * 1.0 })
      const face = isTop ? UP : norm(add(mul(out, 0.65), [0, 0.78, 0]))
      if (!isTop) sculptStalk(ctx, m, curve([s.p, add(lerp(s.p, headP, 0.48), [0, -R * 0.1, 0]), mad(headP, face, -R * 0.18), headP], ctx.k(10, 5)), r0 * 0.58, r0 * 0.38, { f0: t * 0.48, f1: t * 0.48 + 0.04, ph: 0.1, flare: 0, sides: 7, inside: r0 * 0.6 })
      roseLeaf(ctx, m, { p: s.p, dir: s.d, r: mix(r0 * 1.45, r0 * 0.5, t), flex: t * 0.48, phase: 0.1 }, mul(out, -1), H * 0.18 * (1 - u * 0.28), a / TAU)
      m.bind(t * 0.48 + (isTop ? 0 : 0.04), 0.1)
      spiralRoseHead(ctx.fork('p' + i), m, safeFrame(headP, face), R, o, { scaleCount: 0.56, open: isTop ? 0.55 : mix(1, 0.78, u), phase: a / TAU })
    }
  } else if (plan === 'cushion') {
    const k = clamp(Math.round(g.arms ?? 5), 4, 6), placed = []
    basalFoliage(ctx, m, [0, 0, 0], { n: 9, len: H * 0.34, width: 0.24, tilt: 1.15, kind: 'spoon', r0: r0 * 1.6 })
    for (let i = 0; i < k; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / k), a = a0 + i * GOLDEN
      const R = H * (i === 0 ? 0.25 : mix(0.22, 0.15, q)) * sz
      const rad = i === 0 ? 0 : H * mix(0.22, 0.44, q) * (0.7 + 0.4 * g.spread)
      const h = H * mix(0.68, 0.36, q) * rng.range(0.92, 1.06)
      const top = [Math.cos(a) * rad, h, Math.sin(a) * rad]
      if (!clearOf(placed, top, R * 0.92, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.92 })
      const face = norm([Math.cos(a) * (0.12 + q * 0.65), 1, Math.sin(a) * (0.12 + q * 0.65)])
      const base = [Math.cos(a) * rad * 0.12, 0, Math.sin(a) * rad * 0.12]
      const side = [-Math.sin(a), 0, Math.cos(a)], sw = H * rng.range(-0.06, 0.06)
      sculptStalk(ctx, m, curve([base, add(lerp(base, top, 0.46), add([Math.cos(a) * R * 0.22, H * 0.05, Math.sin(a) * R * 0.22], mul(side, sw))), mad(top, face, -R * 0.18), top], ctx.k(18, 8)), r0 * 1.18, r0 * 0.56, { f0: 0, f1: 0.34, ph: a / TAU, dark: 0.76 })
      m.bind(0.34, a / TAU)
      spiralRoseHead(ctx.fork('c' + i), m, safeFrame(top, face), R, o, { scaleCount: i === 0 ? 0.78 : 0.58, open: i === k - 1 ? 0.42 : 1, phase: a / TAU })
    }
  } else {
    // Spray: branching arched rose cane bearing 3-5 graduated spiralroses + buds.
    const k = clamp(Math.round(g.arms ?? 4), 3, 5), placed = []
    basalFoliage(ctx, m, [0, 0, 0], { n: 5, len: H * 0.22, width: 0.2, kind: 'lance', r0: r0 * 1.2 })
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, a = a0 + i * GOLDEN
      const R = H * mix(0.24, 0.14, q) * sz, sp = H * mix(0.06, 0.38, q) * (0.75 + 0.45 * g.spread)
      const h = H * mix(0.84, 0.48, q) * rng.range(0.92, 1.06)
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.95, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.95 })
      const face = norm([Math.cos(a) * mix(0.25, 0.75, q), 1, Math.sin(a) * mix(0.25, 0.75, q)])
      const base = [Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45]
      const pts = curve([base, [top[0] * 0.35, h * 0.42, top[2] * 0.35], [top[0] * 0.82, h * 0.82, top[2] * 0.82], mad(top, face, -R * 0.15), top], ctx.k(18, 8))
      const st = sculptStalk(ctx, m, pts, r0 * mix(1.2, 0.75, q), r0 * 0.5, { f0: 0, f1: 0.42, ph: a / TAU, dark: 0.78 })
      if (o.thorns && i < 2) caneThorns(ctx, m, st.pts, r0, r0 * 0.5, 0, 0.42, a / TAU)
      const mid = atPath(st.pts, 0.52)
      roseLeaf(ctx, m, { p: mid.p, dir: mid.d, r: r0 * 0.8, flex: 0.22, phase: a / TAU }, [Math.cos(a + 1.5), 0, Math.sin(a + 1.5)], H * 0.17, a / TAU)
      m.bind(0.42, a / TAU)
      spiralRoseHead(ctx.fork('s' + i), m, safeFrame(top, face), R, o, { scaleCount: i === 0 ? 0.78 : 0.56, open: i === k - 1 && k > 3 ? 0.38 : 1, phase: a / TAU })
    }
  }
  m.at()
}

ORGANS.spiralrose = (ctx, m, f, R) => spiralRoseHead(ctx, m, f, R, ctx.once('spiralrose', r => roseOptions(r, ctx)), { scaleCount: 0.65, phase: ctx.rng.next() })

// ===========================================================================
// 2. BELLCURTAINS (jellybell) — translucent jellyfish petal bells hung in tiers
// ===========================================================================

function jellyOptions(rng, ctx) {
  const g = ctx.g
  return {
    lobes: rng.pick([6, 8, 8, 10, 12]),
    depth: rng.range(0.75, 1.25),
    flare: rng.range(0.18, 0.48),
    frill: rng.range(0.08, 0.22),
    tentacles: clamp(Math.round(g.tentacles ?? rng.int(8, 14)), 6, 16),
    tentacleLen: rng.range(1.1, 2.2),
    oralArms: rng.int(4, 6),
    tiers: clamp(Math.round(g.tiers ?? rng.int(2, 3)), 2, 3),
    soft: rng.range(0.78, 0.9),
    pearl: rng.range(0.35, 0.75),
    seed: rng.range(0, 99),
  }
}

/**
 * One translucent pulsing jellyfish bell hanging along -Y from apex `top`, radius R, height H = R * o.depth.
 * Drawn inside an enclosing ride() or holdPivot() so the bell dome, inner glowing organs, oral veil and tentacles pulse as one.
 */
function jellyBellUnit(ctx, m, top, R, o, { phase = 0, roomBelow = 1, res = 1, hasChild = false } = {}) {
  const { rng, pal, lit } = ctx
  const bh = R * o.depth, nL = o.lobes, nu = ctx.k(Math.round(Math.max(28, nL * 5) * res), 16), nv = ctx.k(Math.round(14 * res), 7)
  // Bell hangs down along -Y: local +y of frame f points DOWN so surface() stays right-handed.
  const f = { o: top, x: [1, 0, 0], y: [0, -1, 0], z: [0, 0, -1] }

  // 1. Solid glowing radial gonad/nectar core nested right beneath the bell apex (visible through the glass dome!).
  m.at(f, R)
  turned(m, [0, -0.08, 0], UP, 0.14, [[0, 0], [0.85, 0.3], [1.1, 0.85], [0.7, 1.35], [0, 1.5]], {
    sides: ctx.sides(8),
    paint: v => m.skin(0.65, 0.85, 0.2).ink(mixc(pal.throat, pal.tip, v), 0.8).glow(pal.glow, (0.45 + 0.5 * v) * lit),
  })
  // 4-fold glowing horseshoe canals looping out from and back into the central gonad core.
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + o.seed * 0.2, rad = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    const pts = Array.from({ length: 11 }, (_, j) => {
      const t = j / 10, arc = Math.sin(t * Math.PI), rr = 0.06 + 0.42 * arc, sw = Math.sin((t - 0.5) * Math.PI) * 0.2 * arc
      return [rad[0] * rr + side[0] * sw, 0.05 + 0.34 * arc * o.depth, rad[2] * rr + side[2] * sw]
    })
    solidTube(m, cleanPath(pts), {
      keepRoot: true, sides: 5, cap: 'round', radius: t => 0.055 * (0.65 + 0.55 * Math.sin(t * Math.PI)),
      paint: t => m.skin(0.75, 0.9, 0.3).ink(pal.tip, 0.95).glow(pal.glow2, (0.72 + 0.28 * Math.sin(t * Math.PI)) * lit),
    })
  }

  // 2. Ruffled inner oral-arm silk ribbons rooted inside the gonad heart and hanging within the glass dome.
  const floorRoom = Math.max(0, top[1] - ctx.height * 0.14)
  const maxOral = Math.max(R * 0.16, Math.min(bh * 1.12, roomBelow * 0.72, floorRoom * 0.8))
  for (let i = 0; i < o.oralArms; i++) {
    const a = i / o.oralArms * TAU + phase * 3, L = (maxOral / R) * rng.range(0.7, 0.98)
    const ca = Math.cos(a), sa = Math.sin(a)
    surface(m, 4, ctx.k(10, 5), (u, v) => {
      const s = (u - 0.5) * 2, w = (0.14 + 0.12 * Math.sin(Math.PI * v)) * (1 - v * 0.45)
      const ruff = Math.sin(v * 18 + i * 2 + o.seed) * 0.08 * Math.abs(s) * smooth(0.1, 0.5, v)
      const r = 0.04 + v * 0.16 + ruff
      return [ca * r - sa * s * w, 0.04 + v * L, sa * r + ca * s * w]
    }, {
      thin: true,
      paint: (u, v) => {
        const edge = Math.abs(u - 0.5) * 2
        m.skin(0.9, 0.6, 0.3).ink(mixc(pal.discAt(0.22 + v * 0.62), pal.rim, edge * 0.55), 0.7 + 0.3 * v)
          .glow(pal.glow2, clamp((1 - v) * 0.28 + smooth(0.76, 1, edge) * 0.58) * lit)
      },
    })
  }

  // 3. Inner crystal-clear jellyfish glass bell: ultra-transparent dome with crisp lit radial canals and scalloped rim.
  const bellPt = (u, v) => {
    const a = u * TAU, lobe = Math.abs(Math.cos(a * nL * 0.5))
    const dome = Math.sin(v * Math.PI * 0.52) ** 0.72
    const flare = smooth(0.62, 1, v) ** 1.6 * o.flare * 0.72
    const pleat = 1 + 0.08 * lobe * smooth(0.12, 0.75, v)
    const notch = smooth(0.72, 1, v) * o.frill * (lobe ** 1.4 - 0.45)
    const r = Math.max(0.015, (dome + flare * (0.7 + 0.5 * lobe)) * pleat)
    const y = (1 - Math.cos(v * Math.PI * 0.54)) * o.depth * 0.92 + notch
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  surface(m, nu, nv, bellPt, {
    loop: true, glass: true,
    paint: (u, v) => {
      const a = u * TAU, rib = Math.abs(Math.cos(a * nL * 0.5)) ** 12
      const rim = smooth(0.84, 1, v) ** 1.5, crown = (1 - smooth(0, 0.28, v)) ** 2.4
      const c = mixc(tint(pal.discAt(clamp(0.14 + v * 0.58)), 0.62), pal.rim, rim * 0.45 + rib * 0.36)
      m.skin(clamp(0.95 - rib * 0.24 - rim * 0.18, 0.54, 0.97), 0.98, o.pearl)
        .ink(c, 1).glow(rim > 0.38 ? pal.glow2 : pal.glow, clamp(rib * 0.52 + rim * 0.48 + crown * 0.24) * lit)
    },
  })

  // 3b. Draped overlapping translucent fluted petals curving smoothly down the outer dome and flaring gently at the hem.
  const pCount = Math.min(8, nL), pLen = R * (1.12 + o.depth * 0.44)
  const pSh = { width: 0.42, at: 0.54, tip: 'round', claw: 0.14, clawLen: 0.04, cup: 0.42, cupEnd: 0.12, reflex: -1.55, curl: 0.42, ruffle: 0.14, waves: 4, keel: 0.16 }
  for (let i = 0; i < pCount; i++) {
    const a = (i + 0.5) / pCount * TAU + o.seed * 0.15
    sculptPetal(ctx, m, aroundFrame(f, a, 1.32, R * 0.14, -R * 0.02), pLen, pSh, {
      phase: (phase + i / pCount) % 1, sway: 0, nu: Math.max(4, Math.round(5 * res)), nv: Math.max(6, Math.round(8 * res)), glass: true,
      paint: (s, y) => {
        const edge = smooth(0.82, 1, Math.max(Math.abs(s), y)) ** 1.5, vn = fanVein(s, y, 4)
        const c = mixc(tint(pal.discAt(clamp(0.14 + y * 0.62)), 0.6), pal.rim, edge * 0.5 + vn * 0.26)
        m.skin(clamp(0.95 - edge * 0.22 - vn * 0.16, 0.54, 0.97), 0.98, o.pearl)
          .ink(c, 1).glow(edge > 0.38 ? pal.glow2 : pal.glow, clamp(edge * 0.5 + vn * 0.24) * lit)
      },
    })
  }
  m.at(f, R)

  // 4. Glowing rhopalia drops seated directly on every scalloped petal tip around the bell margin.
  for (let i = 0; i < nL; i++) {
    const bp = bellPt(i / nL, 0.96)
    turned(m, [bp[0], bp[1] - 0.025, bp[2]], UP, 0.048, rooted(PROFILES.drop), {
      sides: 5,
      paint: v => m.skin(0.65, 0.95, 0.35).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * lit),
    })
  }

  // 5. Trailing beaded stinging-pollen tentacles anchored directly onto the scalloped rim, kept cleanly above ground and foliage.
  const yMaxLocal = Math.max(0.1, floorRoom / R)
  const tentRoom = Math.max(0, (hasChild ? Math.min(floorRoom, roomBelow * 1.25) : floorRoom) - bh * 0.94)
  const maxTent = Math.max(0, Math.min(R * o.tentacleLen * (hasChild ? 0.72 : 0.92), tentRoom - R * 0.06))
  const nt = ctx.count(Math.round(o.tentacles * res))
  if (maxTent > R * 0.16) {
    for (let i = 0; i < nt; i++) {
      const uT = ((i + 0.5) / nt + rng.range(-0.015, 0.015) + 1) % 1, a = uT * TAU
      const p0 = bellPt(uT, 0.92), rStart = Math.hypot(p0[0], p0[2]), yStart = p0[1]
      const avail = Math.max(0, yMaxLocal - yStart - 0.06)
      const L = Math.min(avail, (maxTent / R) * rng.range(0.55, 1.0))
      if (L < 0.16) continue
      const wob = rng.range(0.03, 0.08), q0 = rng.range(0, TAU)
      const steps = ctx.k(10, 5), pts = []
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, rr = rStart * (hasChild ? 0.96 - 0.04 * t : 1 - 0.18 * t) + Math.sin(t * 7 + q0) * wob * t
        pts.push(j === 0 ? p0 : [Math.cos(a + Math.sin(t * 5 + q0) * 0.08) * rr, Math.min(yMaxLocal, yStart + t * L), Math.sin(a + Math.sin(t * 5 + q0) * 0.08) * rr])
      }
      solidTube(m, cleanPath(pts), {
        keepRoot: true, sides: 4, cap: 'point',
        radius: t => 0.016 * (1.2 - 0.65 * t) * (1 + 0.55 * Math.sin(t * 28 + q0) ** 8),
        paint: t => m.skin(0.75, 0.8).ink(pal.threadAt(t), 0.7 + 0.3 * t).glow(t > 0.78 ? pal.glow2 : pal.glow, (0.2 + 0.75 * t ** 2) * lit),
      })
      const end = pts[steps]
      turned(m, [end[0], end[1] - 0.025, end[2]], UP, 0.034, rooted(PROFILES.drop), {
        sides: 5, paint: () => m.skin(0.75, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, 0.92 * lit),
      })
    }
  }
  m.at()
  // Return bottom of the inner core where a lower tier's connecting cord can anchor cleanly.
  return [top[0], top[1] - bh * (hasChild ? 0.55 : 0.9), top[2]]
}

/** A hanging vertical curtain of 1-3 tiered pulsing jellyfish bells linked by a central glowing cord, all riding one hook. */
function bellTierChain(ctx, m, hook, flex, stemPh, R0, tiers, o, phase, res = 1) {
  const { pal, lit, height: H } = ctx
  const cord0 = Math.min(R0 * 0.55, Math.max(H * 0.025, hook[1] * 0.1))
  let totalDrop = cord0
  const bells = []
  let y = hook[1] - cord0, r = R0
  for (let k = 0; k < tiers; k++) {
    const bh = r * o.depth
    if (y - bh < H * 0.17) break
    bells.push({ top: [hook[0], y, hook[2]], r, k })
    const step = bh * 1.16 + r * 0.32
    y -= step; totalDrop += step; r *= 0.72
  }
  if (!bells.length) return
  const span = Math.max(H * 0.15, hook[1] - Math.max(H * 0.14, bells.at(-1).top[1] - bells.at(-1).r * (o.depth + o.tentacleLen)))
  m.at().bind(flex, stemPh)
  ride(m, p => {
    const d = clamp((hook[1] - p[1]) / span)
    return [span * 0.2, d, phase, hook]
  }, () => {
    // Continuous glowing pedicel cord from hook on stem down through every bell's heart so nothing floats.
    const last = bells.at(-1), cordEnd = [hook[0], last.top[1] - last.r * 0.12, hook[2]]
    const N = ctx.k(14, 6)
    const cPts = Array.from({ length: N + 1 }, (_, i) => lerp(hook, cordEnd, i / N))
    solidTube(m, cleanPath(cPts), {
      keepRoot: true, sides: 5, cap: 'round', radius: t => Math.max(H * 0.0025, R0 * 0.055 * (1 - t * 0.35)),
      paint: t => m.skin(0.65, 0.85, 0.2).ink(pal.threadAt(0.2 + t * 0.7)).glow(pal.glow, (0.3 + 0.5 * t) * lit),
    })
    for (let i = 0; i < bells.length; i++) {
      const b = bells[i], next = bells[i + 1]
      const room = next ? (b.top[1] - next.top[1]) * 0.92 : Math.max(0, b.top[1] - H * 0.14)
      jellyBellUnit(ctx.fork('jb' + i), m, b.top, b.r, o, { phase: (phase + i * 0.18) % 1, roomBelow: room, res, hasChild: !!next })
    }
  })
}

export function buildJellybell(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ pagoda: 3, curtain: 2.8, candelabra: 2.4, canopy: 2.2 }))
  const o = ctx.once('jellybell', r => jellyOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.01, H * 0.026), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.75, 1.2)
  groundRoots(ctx, m, foot(r0 * 0.9))
  basalFoliage(ctx, m, [0, 0, 0], { n: 5, len: H * 0.15, width: 0.2, tilt: 1.22, kind: 'lance', gloss: 0.7, r0: r0 * 1.4 })

  if (plan === 'canopy') {
    // Crane-neck arching stem sweeping clear to one side so the entire jellyfish canopy & satellites hang in pure open air.
    const X = [Math.cos(a0), 0, Math.sin(a0)], R = H * 0.16 * sz
    const top = add(mul(X, H * 0.34), [0, H * 0.9, 0])
    const pts = curve([[0, 0, 0], add(mul(X, -H * 0.2), [0, H * 0.44, 0]), add(mul(X, -H * 0.08), [0, H * 0.86, 0]), add(mul(X, H * 0.18), [0, H * 0.98, 0]), top], ctx.k(28, 12))
    sculptStalk(ctx, m, pts, r0 * 1.25, r0 * 0.5, { f0: 0, f1: 0.36, ph: 0.15, ribs: 6, glow: 0.35 })
    const sat = rng.int(4, 5), span = top[1] - H * 0.14, bellTop = [top[0], top[1] - R * 0.24, top[2]]
    m.at().bind(0.36, 0.15)
    ride(m, p => [span * 0.14, clamp((top[1] - p[1]) / span), 0.15, top], () => {
      solidTube(m, [top, lerp(top, bellTop, 0.5), bellTop], {
        keepRoot: true, sides: 5, cap: 'round', radius: () => Math.max(H * 0.003, R * 0.06),
        paint: t => m.skin(0.65, 0.85, 0.2).ink(ctx.pal.threadAt(t)).glow(ctx.pal.glow, (0.3 + 0.5 * t) * ctx.lit),
      })
      jellyBellUnit(ctx.fork('cap'), m, bellTop, R, o, { phase: 0.15, roomBelow: bellTop[1] - H * 0.14, res: 1 })
      for (let i = 0; i < sat; i++) {
        const a = a0 + i / sat * TAU + 0.35, sr = R * 0.3, rr = R * 0.94
        const armEnd = [bellTop[0] + Math.cos(a) * rr, bellTop[1] - R * o.depth * 1.05, bellTop[2] + Math.sin(a) * rr]
        const ribStart = [bellTop[0], bellTop[1] - R * 0.05, bellTop[2]]
        const ribMid = [bellTop[0] + Math.cos(a) * rr * 0.65, bellTop[1] - R * o.depth * 0.45, bellTop[2] + Math.sin(a) * rr * 0.65]
        solidTube(m, cleanPath([ribStart, ribMid, armEnd]), {
          keepRoot: true, sides: 4, cap: 'round', radius: () => R * 0.025,
          paint: t => m.skin(0.75, 0.9).ink(ctx.pal.threadAt(t)).glow(ctx.pal.glow, (0.3 + 0.5 * t) * ctx.lit),
        })
        jellyBellUnit(ctx.fork('sat' + i), m, armEnd, sr, o, { phase: (0.15 + i / sat) % 1, roomBelow: Math.max(0, armEnd[1] - H * 0.14), res: 0.65 })
      }
    })
  } else if (plan === 'curtain') {
    // High overhanging arch bough spacing 3 lush tiered jellybell curtains strictly clear of the rising trunk and each other.
    const span = H * mix(0.82, 1.0, g.spread), X = [Math.cos(a0), 0, Math.sin(a0)]
    const pts = curve([[0, 0, 0], add(mul(X, -span * 0.16), [0, H * 0.5, 0]), add(mul(X, span * 0.08), [0, H * 0.96, 0]), add(mul(X, span * 0.56), [0, H * 0.98, 0]), add(mul(X, span * 1.0), [0, H * 0.86, 0])], ctx.k(34, 14))
    const st = sculptStalk(ctx, m, pts, r0 * 1.4, r0 * 0.36, { f0: 0, f1: 0.44, ph: 0.1, ribs: 6, glow: 0.25 })
    const trunkPts = st.pts.slice(0, Math.floor(st.pts.length * 0.46))
    const k = 3, placedXZ = []
    for (let i = 0; i < k; i++) {
      const t = mix(0.56, 0.98, i / (k - 1)), s = atPath(st.pts, t)
      const R = Math.min(H * mix(0.145, 0.115, i / (k - 1)) * sz, span * 0.22)
      if (placedXZ.some(q => Math.hypot(q.p[0] - s.p[0], q.p[2] - s.p[2]) < (q.r + R) * 1.36 + H * 0.025)) continue
      if (trunkPts.some(tp => Math.hypot(tp[0] - s.p[0], tp[2] - s.p[2]) < R * 1.38 + r0 * 2 + H * 0.03)) continue
      placedXZ.push({ p: s.p, r: R })
      bellTierChain(ctx.fork('cur' + i), m, s.p, t * 0.44, 0.1, R, i < 2 ? Math.min(3, o.tiers) : 2, o, i / k, 0.76)
    }
  } else if (plan === 'candelabra') {
    // Wide-sweeping candelabra arms keeping every 2-tier bell curtain cleanly clear of the trunk and neighbors.
    const trunkTop = [0, H * 0.34, 0]
    sculptStalk(ctx, m, curve([[0, 0, 0], [0, H * 0.17, 0], trunkTop], ctx.k(12, 6)), r0 * 1.45, r0 * 1.05, { f0: 0, f1: 0.14, ph: 0.1, ribs: 7 })
    const k = clamp(Math.round(g.arms ?? 4), 3, 4), placedXZ = []
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.14, 0.14), out = [Math.cos(a), 0, Math.sin(a)]
      const reach = H * mix(0.4, 0.54, g.spread) * rng.range(0.92, 1.08), apexH = H * rng.range(0.86, 0.98)
      const R = Math.min(H * 0.125 * sz, reach * 0.34)
      const end = add(mul(out, reach), [0, apexH - H * 0.08, 0])
      if (placedXZ.some(q => Math.hypot(q.p[0] - end[0], q.p[2] - end[2]) < (q.r + R) * 1.4 + H * 0.035)) continue
      placedXZ.push({ p: end, r: R })
      const pts = curve([trunkTop, add(mul(out, reach * 0.3), [0, apexH * 0.86, 0]), add(mul(out, reach * 0.76), [0, apexH, 0]), end], ctx.k(20, 8))
      sculptStalk(ctx, m, pts, r0 * 0.9, r0 * 0.36, { f0: 0.14, f1: 0.42, ph: 0.1, flare: 0.1, inside: r0 * 1.2 })
      bellTierChain(ctx.fork('can' + i), m, end, 0.42, 0.1, R, Math.min(2, o.tiers), o, i / k, 0.76)
    }
  } else {
    // Pagoda: dramatic shepherd's-crook stem sweeping wide to -X then +X so the 3-tier medusa chandelier hangs in pure open air.
    const X = [Math.cos(a0), 0, Math.sin(a0)], hook = add(mul(X, H * 0.42), [0, H * 0.92, 0])
    const pts = curve([[0, 0, 0], add(mul(X, -H * 0.22), [0, H * 0.44, 0]), add(mul(X, -H * 0.08), [0, H * 0.88, 0]), add(mul(X, H * 0.24), [0, H * 0.99, 0]), hook], ctx.k(30, 12))
    const st = sculptStalk(ctx, m, pts, r0 * 1.35, r0 * 0.46, { f0: 0, f1: 0.42, ph: 0.2, ribs: 6, glow: 0.3 })
    const mid = atPath(st.pts, 0.42)
    stemLeaf(ctx, m, { p: mid.p, dir: mid.d, r: r0, flex: 0.18, phase: 0.2 }, mul(X, -1), H * 0.16, { width: 0.2, gloss: 0.65 })
    bellTierChain(ctx.fork('pag'), m, hook, 0.42, 0.2, H * 0.175 * sz, Math.max(2, o.tiers), o, 0.2, 0.95)
  }
  m.at()
}

ORGANS.jellybell = (ctx, m, f, R) => {
  const o = ctx.once('jellybell', r => jellyOptions(r, ctx))
  bellTierChain(ctx, m, f.o, m.b[0], m.b[1], R * 0.75, 2, o, ctx.rng.next(), 0.75)
}

// ===========================================================================
// 3. EYEBLOOMS — glossy cabochon eyes framed by blinking eyelid petals & lashes
// ===========================================================================

function eyeOptions(rng, ctx) {
  const g = ctx.g, pal = ctx.pal
  return {
    petals: clamp(Math.round(g.petals ?? rng.int(10, 16)), 8, 18),
    squint: clamp(g.squint ?? rng.range(0.14, 0.36), 0.1, 0.48),
    slit: rng.chance(0.45) ? rng.range(0.32, 0.54) : 1,
    pupilR: rng.range(0.26, 0.34),
    lashes: rng.int(18, 28),
    irisFibers: rng.int(20, 30),
    irisRing: rng.chance(0.5) ? pal.glow2 : pal.glow,
    lidColor: tune(pal.disc, -0.22, 1.2),
    seed: rng.range(0, 99),
  }
}

/** One eyebloom of radius R looking out along +y of frame f (dorsal/upper lid toward +z). */
export function eyeBloomHead(ctx, m, f, R, o, { open = 1, phase = 0, res = 1 } = {}) {
  const { rng, pal, lit } = ctx
  const rEye = R * 0.44, r0 = rEye * 0.96
  holdPivot(m, f.o, f.y, () => {
    // Deep wide dark receptacle socket cradling the eye dome (inner floor sits below the convex eyeball center!).
    dressCalyx(ctx, m, f, r0, {
      sepals: 6, sepalLen: open < 0.35 ? 1.5 : 1.7, sepalTilt: mix(0.42, 1.72, open), sepalW: 0.24, dark: 0.62, glow: 0.1, phase,
      profile: [[0, -0.75], [0.45, -0.55], [0.85, -0.15], [1.14, 0.22], [1.16, 0.3], [0.95, 0.22], [0, 0.14]],
    })

    // Two layers of radiating veined petals framing the eye socket.
    if (open > 0.35) {
      const nP = Math.max(6, Math.round(o.petals * res))
      for (let layer = 0; layer < 2; layer++) {
        const k = layer === 0 ? nP : Math.round(nP * 0.82)
        const tilt = mix(1.48, 1.18, layer) * mix(0.4, 1, open)
        const L = R * mix(1.04, 0.74, layer) * mix(0.55, 1, open)
        const sh = { width: mix(0.24, 0.2, layer), at: 0.45, tip: layer ? 'acute' : 'point', cup: 0.32, reflex: mix(0.42, 0.18, layer), curl: 0.26, keel: 0.45 }
        for (let i = 0; i < k; i++) {
          const a = (i + layer * 0.5) / k * TAU + phase * 2
          sculptPetal(ctx, m, aroundFrame(f, a, tilt, rEye * 0.88, rEye * 0.16), L * rng.range(0.92, 1.06), sh, {
            phase: (phase + a / TAU) % 1, sway: 0.09, nu: Math.max(4, Math.round(6 * res)), nv: Math.max(6, Math.round(10 * res)),
            paint: (s, y) => {
              const vn = fanVein(s, y, 4), edge = smooth(0.84, 1, Math.abs(s))
              const c = mixc(pal.discAt(clamp(0.12 + layer * 0.2 + y * 0.72)), pal.throat, (1 - smooth(0, 0.35, y)) * 0.55)
              m.skin(0.75, 0.45, 0.12).ink(mixc(c, pal.rim, vn * 0.35 + edge * 0.25), 0.5 + 0.5 * y)
                .glow(pal.glow, clamp(vn * (1 - y * 0.55) * 0.38 + (1 - smooth(0, 0.32, y)) * 0.32) * lit)
            },
          })
        }
      }
    }

    // The glossy convex cabochon eyeball: sclera collar -> dark limbus -> striated glowing iris -> jet-black velvet pupil.
    m.at(f, rEye)
    const nuE = ctx.k(Math.round(36 * res), 16), nvE = ctx.k(Math.round(16 * res), 9)
    // Closed convex dome: j=0 bottom center, j=1 rim, j=2..nvE convexly rises from rim (r=1) to center apex (r=0)!
    surface(m, nuE, nvE, (u, v) => {
      const a = u * TAU, j = Math.round(v * nvE)
      if (j === 0) return [0, 0.06, 0]
      if (j === 1) return [Math.cos(a), 0.12, Math.sin(a)]
      const q = clamp((j - 2) / (nvE - 2)), r = 1 - q
      const dome = Math.cos(r * Math.PI * 0.5) ** 0.82
      const h = 0.2 + 0.36 * dome + 0.018 * Math.cos(a * o.irisFibers) * smooth(0.28, 0.72, r)
      return [Math.cos(a) * r, h, Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, j = Math.round(v * nvE), q = j < 2 ? 0 : clamp((j - 2) / (nvE - 2)), r = 1 - q
        const px = Math.cos(a) * r / o.slit, pz = Math.sin(a) * r, pd = Math.hypot(px, pz)
        const inPupil = 1 - smooth(o.pupilR * 0.9, o.pupilR * 1.06, pd)
        const collarette = Math.exp(-(((pd - o.pupilR * 1.32) / 0.095) ** 2))
        const fiber = 0.5 + 0.5 * Math.cos(a * o.irisFibers + Math.sin(r * 16 + o.seed) * 0.85)
        const crypt = 0.5 + 0.5 * Math.sin(a * (o.irisFibers * 0.5) - r * 12)
        const limbus = smooth(0.68, 0.77, r) * (1 - smooth(0.82, 0.89, r))
        const sclera = smooth(0.81, 0.9, r)
        let col = mixc(tint(pal.discAt(clamp(0.1 + fiber * 0.68)), 0.38 + 0.78 * fiber * (0.7 + 0.3 * crypt)), pal.tip, collarette * 0.9)
        col = mixc(col, tint(pal.base, 0.18), limbus * 0.96)
        col = mixc(col, mixc(pal.rim, [0.94, 0.91, 0.84], 0.55), sclera * 0.92)
        col = mixc(col, [0.001, 0.001, 0.002], inPupil)
        const g = (collarette * 1.0 + fiber * (1 - sclera) * (1 - limbus) * 0.52) * (1 - inPupil) * lit
        m.flex(0).skin(0.14 * (1 - inPupil), 0.98 - inPupil * 0.08, 0.24 * (1 - inPupil) * (1 - sclera))
          .ink(col, 1 - inPupil * 0.94).glow(o.irisRing, clamp(g))
      },
    })

    // Ultra-clear optical glass cornea arching cleanly outside the convex eyeball for crisp wet catchlight without clouding the black pupil.
    surface(m, nuE, ctx.k(Math.round(10 * res), 5), (u, v) => {
      const a = u * TAU, b = mix(Math.PI * 0.5, 0, v)
      return [Math.cos(a) * Math.sin(b) * 1.03, 0.21 + Math.cos(b) * 0.45, Math.sin(a) * Math.sin(b) * 1.03]
    }, {
      loop: true, glass: true,
      paint: () => m.flex(0).skin(0.985, 1, 0.04).ink([0.008, 0.01, 0.014], 1).glow(),
    })

    // Upper (+z) and lower (-z) sculpted almond eyelid-petals wrapping cleanly outside the convex cornea with sweeping lashes.
    const lidNu = ctx.k(Math.round(18 * res), 8), lidNv = ctx.k(Math.round(9 * res), 5)
    const closeAmt = mix(0.96, o.squint, open)
    for (const sg of [1, -1]) {
      const cover = sg > 0 ? closeAmt * 1.12 : closeAmt * 0.82
      const lidPt = (u, v) => {
        const s = (u - 0.5) * 2, ang = s * Math.PI * 0.49
        const arch = Math.cos(ang), rRim = mix(1.07, 1.12, v)
        const lat = Math.sin(ang) * rRim
        const reach = sg * mix(arch * rRim, arch * (1 - cover * 1.02), v)
        const rise = smooth(0, 0.3, v), rr2 = lat * lat + reach * reach
        const domeY = 0.2 + Math.sqrt(Math.max(0, 1.3 - rr2)) * 0.54 * rise + 0.06 * (1 - rise)
        const lipCurl = smooth(0.76, 1, v) * 0.065
        return [lat, domeY + lipCurl * (0.25 + 0.75 * arch), reach]
      }
      const lidPh = (phase + (sg > 0 ? 0 : 0.5)) % 1
      surface(m, lidNu, lidNv, lidPt, {
        thin: true,
        paint: (u, v) => {
          const s = Math.abs(u - 0.5) * 2, margin = smooth(0.78, 1, v), vein = Math.abs(Math.sin(u * 14 * Math.PI)) ** 10
          const c = mixc(mixc(o.lidColor, pal.discAt(0.18 + v * 0.4), v), pal.throat, margin * 0.48)
          m.flex(0.14, v * 0.22, lidPh).skin(0.48, 0.52, 0.14)
            .ink(mixc(c, pal.rim, vein * 0.2 + margin * 0.22), 0.55 + 0.45 * v)
            .glow(pal.glow, clamp(margin * (1 - s * 0.45) * (open < 0.35 ? 0.82 : 0.4) + vein * 0.12) * lit)
        },
      })
      // Sweeping curved eyelash-stamens flaring gracefully outward along the eyelid rim.
      const nl = Math.max(4, Math.round(o.lashes * (sg > 0 ? 0.62 : 0.38) * res))
      for (let i = 0; i < nl; i++) {
        const u = mix(0.1, 0.9, i / Math.max(1, nl - 1)), p0 = lidPt(u, 0.96)
        const radial = norm([p0[0] * 0.9, 0.38, p0[2] * 0.9 + sg * 0.72])
        const env = Math.sin(u * Math.PI) ** 0.6, lashL = (sg > 0 ? 0.74 : 0.46) * env * mix(0.32, 1, open)
        const p1 = mad(p0, norm(add(radial, [0, 0.52, 0])), lashL * 0.48)
        const p2 = mad(p1, norm(add(radial, [0, 0.12, sg * 0.35])), lashL * 0.52)
        const pts = [p0, p1, p2]
        solidTube(m, cleanPath(pts), {
          keepRoot: true, sides: 4, cap: 'round', radius: t => 0.02 * (1.2 - 0.65 * t),
          paint: t => m.flex(0.14, 0.2112 + 0.7888 * t, lidPh).skin(0.4, 0.7).ink(mixc(pal.base, pal.threadAt(t), t), 0.65 + 0.35 * t).glow(pal.glow2, t * t * 0.65 * lit),
        })
        const tip = pts[2], td = norm(sub(tip, pts[1]))
        turned(m, mad(tip, td, -0.02), td, 0.028, rooted(PROFILES.ball), {
          sides: 5, paint: () => m.flex(0.14, 1, lidPh).skin(0.65, 0.9).ink(pal.tip).glow(pal.glow2, 0.88 * lit),
        })
      }
    }
    m.at()
  })
  m.at()
}

export function buildEyebloom(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ sentinel: 3, watcher: 2.8, hydra: 2.4, rosette: 2.2 }))
  const o = ctx.once('eyebloom', r => eyeOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.012, H * 0.03), a0 = rng.range(-0.5, 1.2), sz = clamp(g.tipSize ?? 1, 0.8, 1.3)
  groundRoots(ctx, m, foot(r0 * 0.9))

  if (plan === 'sentinel') {
    const R = H * 0.34 * sz, top = [Math.cos(a0) * H * 0.08, H * 0.72, Math.sin(a0) * H * 0.08]
    const gaze = norm([Math.sin(a0) * 0.88, 0.48, Math.cos(a0) * 0.88])
    const pts = curve([[0, 0, 0], [top[0] * 0.25, H * 0.3, top[2] * 0.25], mad(top, gaze, -R * 0.55), top], ctx.k(24, 10))
    const st = sculptStalk(ctx, m, pts, r0 * 1.45, r0 * 0.72, { f0: 0, f1: 0.36, ph: 0.1, ribs: 8, dark: 0.7, glow: 0.2 })
    basalFoliage(ctx, m, [0, 0, 0], { n: 7, len: H * 0.28, width: 0.24, kind: 'lance', dark: 0.72, r0: r0 * 1.4 })
    // Side sleeping eyelid bud.
    const sb = atPath(st.pts, 0.48), bOut = norm([-gaze[2], 0.35, gaze[0]]), bTop = mad(sb.p, bOut, H * 0.24)
    sculptStalk(ctx, m, curve([sb.p, lerp(sb.p, bTop, 0.5), bTop], ctx.k(10, 5)), r0 * 0.7, r0 * 0.45, { f0: 0.48 * 0.36, f1: 0.28, ph: 0.1, flare: 0.1, inside: r0 })
    m.bind(0.28, 0.1); eyeBloomHead(ctx.fork('ebud'), m, faceFrame(bTop, bOut), R * 0.46, o, { open: 0.14, phase: 0.55, res: 0.7 })
    m.bind(0.36, 0.1); eyeBloomHead(ctx.fork('ehero'), m, faceFrame(top, gaze), R, o, { open: 1, phase: 0.1, res: 1 })
  } else if (plan === 'rosette') {
    basalFoliage(ctx, m, [0, 0, 0], { n: 10, len: H * 0.46, width: 0.28, tilt: 1.18, kind: 'spoon', dark: 0.68, gloss: 0.65, r0: r0 * 1.6 })
    const k = clamp(Math.round(g.arms ?? 4), 3, 5), placed = []
    for (let i = 0; i < k; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / k), a = a0 + i * GOLDEN
      const R = H * (i === 0 ? 0.28 : mix(0.22, 0.15, q)) * sz
      const sp = i === 0 ? 0 : H * mix(0.24, 0.4, q) * (0.7 + 0.4 * g.spread)
      const top = [Math.cos(a) * sp, H * mix(0.58, 0.36, q), Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.96, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.96 })
      const gaze = i === 0 ? norm([Math.sin(a0) * 0.72, 0.7, Math.cos(a0) * 0.72]) : norm([Math.cos(a) * 0.85, 0.56, Math.sin(a) * 0.85])
      sculptStalk(ctx, m, curve([[Math.cos(a) * sp * 0.2, 0, Math.sin(a) * sp * 0.2], [top[0] * 0.6, top[1] * 0.55, top[2] * 0.6], mad(top, gaze, -R * 0.24), top], ctx.k(14, 6)), r0 * 1.15, r0 * 0.62, { f0: 0, f1: 0.26, ph: a / TAU, dark: 0.7 })
      m.bind(0.26, a / TAU)
      eyeBloomHead(ctx.fork('er' + i), m, faceFrame(top, gaze), R, o, { open: i === k - 1 ? 0.18 : 1, phase: a / TAU, res: 0.78 })
    }
  } else if (plan === 'hydra') {
    const forkP = [0, H * 0.36, 0], k = clamp(Math.round(g.arms ?? 5), 4, 6), placed = []
    sculptStalk(ctx, m, curve([[0, 0, 0], [0, H * 0.18, 0], forkP], ctx.k(12, 6)), r0 * 1.55, r0 * 1.1, { f0: 0, f1: 0.14, ph: 0.1, dark: 0.68 })
    basalFoliage(ctx, m, [0, 0, 0], { n: 6, len: H * 0.24, width: 0.22, kind: 'lance', dark: 0.7, r0: r0 * 1.5 })
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)]
      const R = H * (i === 0 ? 0.22 : rng.range(0.15, 0.2)) * sz
      const reach = H * mix(0.28, 0.46, g.spread) * (i === 0 ? 0.45 : rng.range(0.85, 1.15))
      const top = [out[0] * reach, H * (i === 0 ? 0.84 : rng.range(0.62, 0.78)), out[2] * reach]
      if (!clearOf(placed, top, R * 0.96, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.96 })
      const gaze = norm(add(mul(out, i === 0 ? 0.72 : 0.94), [0, i === 0 ? 0.7 : 0.36, 0]))
      sculptStalk(ctx, m, curve([forkP, add(lerp(forkP, top, 0.5), [0, H * 0.06, 0]), mad(top, gaze, -R * 0.24), top], ctx.k(16, 7)), r0 * 0.85, r0 * 0.48, { f0: 0.14, f1: 0.38, ph: 0.1, flare: 0.1, inside: r0 * 1.1, dark: 0.72 })
      m.bind(0.38, 0.1)
      eyeBloomHead(ctx.fork('eh' + i), m, faceFrame(top, gaze), R, o, { open: i === k - 1 ? 0.2 : 1, phase: i / k, res: 0.72 })
    }
  } else {
    // Watcher: staggered stems in a clump gazing outward in different directions.
    const k = clamp(Math.round(g.arms ?? 4), 3, 5), placed = []
    basalFoliage(ctx, m, [0, 0, 0], { n: 7, len: H * 0.26, width: 0.22, kind: 'lance', dark: 0.72, r0: r0 * 1.4 })
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, a = a0 + i * GOLDEN
      const R = H * mix(0.25, 0.15, q) * sz, sp = H * mix(0.08, 0.36, q) * (0.7 + 0.45 * g.spread)
      const h = H * mix(0.84, 0.46, q) * rng.range(0.92, 1.06)
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.95, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.95 })
      const gaze = norm([Math.cos(a + 0.25) * mix(0.55, 0.95, q), mix(0.75, 0.35, q), Math.sin(a + 0.25) * mix(0.55, 0.95, q)])
      const base = [Math.cos(a) * r0 * 0.5, 0, Math.sin(a) * r0 * 0.5]
      sculptStalk(ctx, m, curve([base, [top[0] * 0.4, h * 0.45, top[2] * 0.4], mad(top, gaze, -R * 0.28), top], ctx.k(18, 8)), r0 * mix(1.2, 0.75, q), r0 * 0.55, { f0: 0, f1: 0.4, ph: a / TAU, dark: 0.72 })
      m.bind(0.4, a / TAU)
      eyeBloomHead(ctx.fork('ew' + i), m, faceFrame(top, gaze), R, o, { open: i === k - 1 && k > 3 ? 0.2 : 1, phase: a / TAU, res: 0.78 })
    }
  }
  m.at()
}

ORGANS.eyebloom = (ctx, m, f, R) => eyeBloomHead(ctx, m, faceFrame(f.o, f.y), R, ctx.once('eyebloom', r => eyeOptions(r, ctx)), { phase: ctx.rng.next(), res: 0.8 })

// ===========================================================================
// 4. STARBURSTS — exploding firework umbels of tiny star flowers on fine rays
// ===========================================================================

function starburstOptions(rng, ctx) {
  const g = ctx.g
  return {
    rays: clamp(Math.round(g.rays ?? rng.int(36, 62)), 24, 72),
    starPoints: rng.pick([5, 5, 6]),
    droop: clamp(g.droop ?? rng.range(0.2, 0.85), 0.05, 1.0),
    doubleShell: rng.chance(0.65),
    sparks: rng.chance(0.75),
    starSize: rng.range(0.11, 0.17),
    seed: rng.range(0, 99),
  }
}

/** One tiny crisp 5- or 6-pointed star floret seated at p looking along d, sharing the ray tip's exact flex. */
function miniStar(ctx, m, p, d, r, points, phase, sway, along = 1) {
  const { pal, lit } = ctx, f = safeFrame(p, d)
  m.at(f, r)
  // Tiny radiant pollen bead and miniature glowing anther rays at the center of the star.
  turned(m, [0, -0.08, 0], UP, 0.22, PROFILES.ball, {
    sides: 5, paint: v => m.flex(sway / Math.max(1e-4, r), along, phase).skin(0.7, 0.95).ink(pal.tip).glow(pal.glow2, (0.75 + 0.25 * v) * lit),
  })
  if (r > ctx.height * 0.024) {
    for (let i = 0; i < points; i++) {
      const a = (i + 0.5) / points * TAU + phase * 5, sd = norm([Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55])
      turned(m, [0, 0.08, 0], sd, 0.14, rooted([[0.35, 0], [0.22, 2.2], [0.55, 3.0], [0, 3.4]], 0.12), {
        sides: 4, paint: v => m.flex(sway / Math.max(1e-4, r), along, phase).skin(0.75, 0.9).ink(pal.tip).glow(pal.glow2, (0.45 + 0.55 * v) * lit),
      })
    }
  }
  // Crisp pointed star petals radiating outward from the hub.
  for (let i = 0; i < points; i++) {
    const a = i / points * TAU + phase * 5, ca = Math.cos(a), sa = Math.sin(a)
    const rad = [ca, 0, sa], side = [-sa, 0, ca]
    surface(m, 2, 3, (u, v) => {
      const s = (u - 0.5) * 2, w = 0.31 * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.72 * (1 - v * 0.42)
      const q = 0.06 + v * 1.02, y = 0.24 * v - 0.22 * v * v + Math.abs(s) * w * 0.28
      return [rad[0] * q + side[0] * s * w, y, rad[2] * q + side[2] * s * w]
    }, {
      thin: true,
      paint: (u, v) => {
        const edge = Math.abs(u - 0.5) * 2
        const c = mixc(tint(pal.discAt(clamp(0.18 + v * 0.74)), 0.85), pal.tip, smooth(0.58, 1, v) * 0.62)
        m.flex(sway / Math.max(1e-4, r), along, phase).skin(0.86, 0.62, 0.26).ink(c, 0.6 + 0.4 * v)
          .glow(v > 0.62 ? pal.glow2 : pal.glow, clamp((1 - v) * 0.5 + smooth(0.68, 1, v) * 0.78 + edge * 0.22) * lit)
      },
    })
  }
  m.at()
}

/** One exploding firework starburst umbel of radius R centred at f.o (pivots at f.o, hub on stalk tip). */
export function starburstHead(ctx, m, f, R, o, { scaleCount = 1, compound = false, phase = 0 } = {}) {
  const { rng, pal, lit } = ctx
  const hub = f.o
  holdPivot(m, hub, f.y, () => {
    // Spiky involucre shell-casing bracts flaring back beneath the burst hub.
    dressCalyx(ctx, m, f, R * 0.07, {
      sepals: 9, sepalLen: 3.8, sepalTilt: 2.05, sepalW: 0.14, sepalCurl: 0.4, dark: 0.78, glow: 0.15, phase,
      profile: [[0, -0.8], [0.6, -0.4], [1.1, 0.2], [1.0, 0.8], [0, 1.05]],
    })
    // Compact radiant ignition core ringed by a burst of tiny bright spark-filaments.
    m.at(f, R * 0.052)
    turned(m, [0, 0.15, 0], UP, 1, PROFILES.ball, {
      sides: ctx.sides(8),
      paint: v => m.flex(0).skin(0.7, 0.88).ink(mixc(pal.throat, pal.tip, v)).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
    })
    m.at()
    for (let i = 0; i < 10; i++) {
      const y = mix(0.92, -0.1, (i + 0.5) / 10), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + o.seed
      const sd = norm(add(mul(f.y, y), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))))
      stamen(ctx, m, hub, sd, R * rng.range(0.14, 0.22), {
        r: Math.max(ctx.height * 0.0014, R * 0.007), steps: 3, droop: 0.1, curl: 0, antherScale: 2.1, antherKind: 'ball',
        phase: (phase + a / TAU) % 1, sway: 0.08, filGlow: 0.4, antherGlow: 0.95,
      })
    }

    const fireRay = (origin, dir, lenR, starR, rPhase, ampOverride, isSub = false) => {
      const steps = ctx.k(isSub ? 5 : 8, 4), pts = []
      let p = origin, d = norm(dir)
      for (let j = 0; j <= steps; j++) {
        const t = j / steps
        pts.push(p)
        p = mad(p, d, lenR / steps)
        if (p[1] < ctx.height * 0.04) p = [p[0], ctx.height * 0.04, p[2]]
        // Parabolic firework willow droop: curves gracefully downward as the ray shoots outward.
        d = norm(add(d, [0, -o.droop * (isSub ? 0.55 : 1.15) * (0.25 + t) / steps, 0]))
      }
      const end = pts[steps], ed = norm(sub(end, pts[steps - 1]))
      const rayW = Math.max(ctx.height * 0.0014, R * (isSub ? 0.008 : 0.011))
      const amp = ampOverride > 0 ? ampOverride : lenR * 0.22
      const al0 = ampOverride > 0 ? 0.58 : 0
      const alAt = t => mix(al0, 1, t)
      m.at()
      solidTube(m, cleanPath(pts), {
        keepRoot: true, sides: 3, cap: 'round', radius: t => rayW * (1.2 - 0.55 * t),
        paint: t => m.flex(amp, alAt(t), rPhase).skin(0.65, 0.6).ink(mixc(pal.stemAt(0.7), pal.threadAt(t), smooth(0.15, 0.85, t)), 0.65 + 0.35 * t)
          .glow(t > 0.72 ? pal.glow2 : pal.glow, (0.08 + t ** 2.6 * 0.78) * lit),
      })
      // Tiny trailing spark-buds clinging along the outer third of main rays.
      if (!isSub && o.sparks && rng.chance(0.65)) {
        const j = Math.max(1, steps - 2), sp = pts[j], sd = norm(sub(pts[j + 1], pts[j - 1])), t = j / steps
        turned(m, sp, norm(add(sd, mul(perp(sd), 0.7))), starR * 0.16, rooted(PROFILES.drop), {
          sides: 4, paint: () => m.flex(amp, alAt(t), rPhase).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.85 * lit),
        })
      }
      miniStar(ctx, m, mad(end, ed, -starR * 0.08), ed, starR, o.starPoints, rPhase, amp, 1)
      return { end, dir: ed, amp }
    }

    if (compound) {
      // Compound firework: 7-10 primary bursts exploding into miniature secondary bursts.
      const nMain = clamp(ctx.count(Math.round(9 * scaleCount)), 5, 11)
      for (let i = 0; i < nMain; i++) {
        const y = mix(0.96, -0.15, (i + 0.5) / nMain), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + o.seed
        const d0 = norm(add(mul(f.y, y), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))))
        const L1 = R * rng.range(0.55, 0.72), ph = (phase + a / TAU) % 1
        const steps = 6, pts = []; let p = hub, d = d0
        for (let j = 0; j <= steps; j++) { pts.push(p); p = mad(p, d, L1 / steps); d = norm(add(d, [0, -o.droop * 0.5 / steps, 0])) }
        const subHub = pts[steps], amp1 = R * 0.22
        m.at()
        solidTube(m, cleanPath(pts), {
          keepRoot: true, sides: 4, cap: 'round', radius: t => R * 0.015 * (1.2 - 0.5 * t),
          paint: t => m.flex(amp1, t * 0.58, ph).skin(0.6, 0.6).ink(pal.stemAt(0.55 + t * 0.4)).glow(pal.glow, t * 0.45 * lit),
        })
        // Glowing secondary burst node where all sub-rays erupt.
        turned(m, mad(subHub, UP, -R * 0.025), UP, R * 0.028, PROFILES.ball, {
          sides: 6, paint: v => m.flex(amp1, 0.58, ph).skin(0.7, 0.95).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * lit),
        })
        const nSub = clamp(ctx.count(Math.round(10 * scaleCount)), 5, 12)
        for (let k = 0; k < nSub; k++) {
          const sy = mix(0.95, -0.55, (k + 0.5) / nSub), sr = Math.sqrt(Math.max(0, 1 - sy * sy)), sa = k * GOLDEN + i
          const sd = norm([Math.cos(sa) * sr, sy, Math.sin(sa) * sr])
          fireRay(subHub, sd, R * rng.range(0.28, 0.42), R * o.starSize * 0.78, ph, amp1, true)
        }
      }
    } else {
      // Concentric shell burst: outer long sweeping rays + optional inner denser sparkling shell.
      const nOut = clamp(ctx.count(Math.round(o.rays * scaleCount)), 16, 68)
      for (let i = 0; i < nOut; i++) {
        const y = mix(0.98, -0.45, (i + 0.5) / nOut), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + o.seed
        const d = norm(add(mul(f.y, y), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))))
        const L = R * rng.range(0.84, 1.08), starR = R * o.starSize * rng.range(0.82, 1.18)
        fireRay(hub, d, L, starR, (phase + a / TAU) % 1, 0, false)
      }
      if (o.doubleShell) {
        const nIn = clamp(ctx.count(Math.round(o.rays * 0.45 * scaleCount)), 8, 28)
        for (let i = 0; i < nIn; i++) {
          const y = mix(0.96, -0.2, (i + 0.5) / nIn), r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + o.seed + 1.7
          const d = norm(add(mul(f.y, y), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))))
          fireRay(hub, d, R * rng.range(0.42, 0.6), R * o.starSize * 0.72, (phase + a / TAU + 0.3) % 1, 0, true)
        }
      }
    }
  })
  m.at()
}

export function buildStarburst(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ chrysanthemum: 2.8, salvo: 3, compound: 2.4, fountain: 2.2 }))
  const o = ctx.once('starburst', r => starburstOptions(r, ctx))
  const r0 = clamp(H * g.girth, H * 0.005, H * 0.015), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.75, 1.3)
  groundRoots(ctx, m, foot(r0 * 0.9))
  basalFoliage(ctx, m, [0, 0, 0], { n: rng.int(9, 14), len: H * rng.range(0.28, 0.44), width: 0.09, tilt: 0.85, kind: 'strap', r0: r0 * 1.4 })

  if (plan === 'chrysanthemum' || plan === 'compound') {
    const R = H * 0.32 * sz, top = [Math.cos(a0) * H * 0.06, H * 0.74, Math.sin(a0) * H * 0.06]
    const pts = curve([[0, 0, 0], [top[0] * 0.3, H * 0.36, top[2] * 0.3], top], ctx.k(20, 8))
    sculptStalk(ctx, m, pts, r0 * 1.25, r0 * 0.65, { f0: 0, f1: 0.45, ph: 0.1, ribs: 6, glow: 0.25 })
    m.bind(0.45, 0.1)
    starburstHead(ctx.fork('sb0'), m, safeFrame(top, UP), R, o, { scaleCount: 1, compound: plan === 'compound', phase: 0.1 })
    // 1-2 smaller companion explosions shooting off lower on curving meadow stalks.
    for (let i = 0, nb = rng.int(1, 2); i < nb; i++) {
      const a = a0 + 2.1 + i * 2.4, sp = H * rng.range(0.24, 0.36), h = H * rng.range(0.42, 0.56), r2 = R * rng.range(0.48, 0.62)
      const p2 = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      sculptStalk(ctx, m, curve([[Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45], [p2[0] * 0.5, h * 0.55, p2[2] * 0.5], p2], ctx.k(14, 6)), r0 * 0.85, r0 * 0.45, { f0: 0, f1: 0.36, ph: a / TAU })
      m.bind(0.36, a / TAU)
      starburstHead(ctx.fork('sbc' + i), m, safeFrame(p2, norm([Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25])), r2, o, { scaleCount: 0.45, compound: false, phase: a / TAU })
    }
  } else if (plan === 'fountain') {
    const k = clamp(Math.round(g.arms ?? 5), 4, 6), placed = []
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.2, 0.2), R = H * rng.range(0.16, 0.22) * sz
      const sp = H * mix(0.22, 0.42, g.spread) * rng.range(0.75, 1.15), h = H * rng.range(0.56, 0.82)
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.85, H * 0.015)) continue
      placed.push({ p: top, r: R * 0.85 })
      const base = [Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45]
      const side = [-Math.sin(a), 0, Math.cos(a)], sw = H * rng.range(-0.07, 0.07)
      sculptStalk(ctx, m, curve([base, add([top[0] * 0.3, h * 0.48, top[2] * 0.3], mul(side, sw)), [top[0] * 0.85, h * 0.88, top[2] * 0.85], top], ctx.k(18, 8)), r0, r0 * 0.45, { f0: 0, f1: 0.46, ph: a / TAU })
      m.bind(0.46, a / TAU)
      starburstHead(ctx.fork('sf' + i), m, safeFrame(top, norm([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4])), R, o, { scaleCount: 0.42, phase: a / TAU })
    }
  } else {
    // Salvo: 3-5 bursts at staggered firework altitudes on graceful arching meadow stalks.
    const k = clamp(Math.round(g.arms ?? 4), 3, 5), placed = []
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, a = a0 + i * GOLDEN
      const R = H * mix(0.24, 0.14, q) * sz, sp = H * mix(0.06, 0.4, q) * (0.72 + 0.45 * g.spread)
      const h = H * mix(0.84, 0.38, q) * rng.range(0.9, 1.08)
      const top = [Math.cos(a) * sp, h, Math.sin(a) * sp]
      if (!clearOf(placed, top, R * 0.94, H * 0.02)) continue
      placed.push({ p: top, r: R * 0.94 })
      const base = [Math.cos(a) * r0 * 0.45, 0, Math.sin(a) * r0 * 0.45]
      const side = [-Math.sin(a), 0, Math.cos(a)], sw = H * rng.range(-0.06, 0.06)
      sculptStalk(ctx, m, curve([base, add([top[0] * 0.35, h * 0.5, top[2] * 0.35], mul(side, sw)), top], ctx.k(18, 8)), r0 * mix(1.15, 0.72, q), r0 * 0.45, { f0: 0, f1: 0.48, ph: a / TAU })
      m.bind(0.48, a / TAU)
      starburstHead(ctx.fork('sv' + i), m, safeFrame(top, UP), R, o, { scaleCount: i === 0 ? 0.65 : 0.42, compound: i === 0 && rng.chance(0.35), phase: a / TAU })
    }
  }
  m.at()
}

ORGANS.starburst = (ctx, m, f, R) => starburstHead(ctx, m, f, R * 1.05, ctx.once('starburst', r => starburstOptions(r, ctx)), { scaleCount: 0.55, phase: ctx.rng.next() })
