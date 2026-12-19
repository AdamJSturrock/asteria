// Shared anatomy for team fungi: cathedral domes, ruffled skirts, icicle teeth, fluted coral forks,
// dead seed-husks, cordyceps clubs & antlers, fringed splash-cups, dissolving ink bells, pagoda caps and mycelium webs.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit, smax, smin } from '../core/implicit.js'
import { blob } from './swell.js'

/** Minimal foot skeleton so stock.roots works on custom-built families. */
export const fungalFoot = r => ({
  limbs: [{ nodes: [{ p: [0, 0, 0], r, t: 0, flex: 0, phase: 0 }, { p: [0, r, 0], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

export const mixCol = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const scaleCol = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
export const tangentDir = (d, rng) => {
  const r = rng.dir(), t = sub(r, mul(d, dot(r, d)))
  return len(t) > 1e-4 ? norm(t) : perp(d)
}

const wrapPi = a => { let x = (a + Math.PI) % TAU; if (x < 0) x += TAU; return x - Math.PI }

/**
 * Glassdome: a cathedral-sized clear ribbed bell with scalloped Gothic arches and structural inner ribs.
 * Apex sits at `top` ([x, y, z]), hanging down by `D` metres along `-up`.
 * Returns { at(a, v), rimAt(a), top, D, R } in world space.
 */
export function cathedralBell(ctx, m, { top, up = [0, 1, 0], R, D, ribs = 12, lobes = 0, spire = 0.18, scallop = 0.45, flare = 0.14, bindFlex = 0.6, phase = 0.15, tone = 0.32 } = {}) {
  const { pal, rng } = ctx, f = frame(top, up, [1, 0, 0]), seed = rng.range(0, 99), rCount = Math.max(6, Math.round(ribs))
  // Local profile: v = 0 apex (r = 0, y = 0) -> v = 1 scalloped rim (r ~ R, y ~ -D).
  const prof = (a, v) => {
    const q = clamp(v)
    const ogive = Math.max(0, Math.sin(q * Math.PI * 0.56)) ** 0.82 * (1 - spire * (1 - q) ** 2.6)
    const waist = 1 + flare * smooth(0.7, 1, q)
    const lobe = lobes ? 1 + 0.14 * Math.cos(a * lobes) * smooth(0.15, 0.9, q) : 1
    const ribRidge = 1 + 0.032 * Math.abs(Math.cos(a * rCount / 2)) ** 5 * Math.sin(Math.PI * q)
    const r = R * ogive * waist * lobe * ribRidge
    const drop = D * (1 - Math.max(0, Math.cos(q * Math.PI * 0.495)) ** (1 + spire * 0.9))
    const arch = scallop * D * 0.16 * smooth(0.65, 1, q) * (1 - Math.abs(Math.sin(a * rCount / 2)) ** 1.35)
    return [Math.cos(a) * r, -drop - arch, Math.sin(a) * r]
  }
  const toW = p => [
    f.o[0] + f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2],
    f.o[1] + f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2],
    f.o[2] + f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2],
  ]

  // 3D structural ribs tucked along the inner vault, ending in pendant finials at the scalloped cusps.
  m.at(f, 1).bind(bindFlex, phase)
  const ribN = ctx.k(18, 8), ribR = Math.max(R * 0.014, D * 0.011)
  for (let i = 0; i < rCount; i++) {
    const a = i / rCount * TAU, pts = []
    for (let j = 0; j <= ribN; j++) {
      const v = mix(0.03, 1.0, j / ribN), p = prof(a, v)
      pts.push([p[0] * 0.975, p[1] - ribR * 0.25, p[2] * 0.975])
    }
    tube(m, pts, {
      keepRoot: true, sides: ctx.sides(7), cap: 'round',
      radius: t => ribR * (1.35 - t * 0.55 + 0.35 * Math.exp(-t * 14) + 0.28 * smooth(0.88, 1, t)),
      section: ang => 1 + 0.15 * Math.cos(ang * 3),
      paint: t => m.root([0, 0, 0], [0, 1, 0], true).bind(bindFlex, phase).flex(R * 0.04, t, i / rCount)
        .skin(0.55, 0.85, 0.25)
        .ink(pal.backAt(clamp(0.2 + t * 0.7)), 0.72 + 0.28 * t)
        .glow(pal.glow, (0.35 + 0.55 * t ** 1.5) * ctx.lit),
    })
    // Small glowing finial bead at each gothic cusp.
    const tip = pts[pts.length - 1]
    turned(m, tip, [0, -1, 0], ribR * 1.4, PROFILES.drop, {
      sides: ctx.sides(7),
      paint: v => m.flex(R * 0.06, 1, i / rCount).skin(0.8, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.55 + 0.4 * v) * ctx.lit),
    })
  }

  // Ornate glowing vault ring / keystone chandelier inside the upper bell.
  const keyN = ctx.k(32, 14), keyR = R * 0.28, keyY = -D * 0.22
  const keyPts = Array.from({ length: keyN + 1 }, (_, j) => {
    const a = j / keyN * TAU, w = 1 + 0.08 * Math.cos(a * rCount / 2)
    return [Math.cos(a) * keyR * w, keyY + Math.sin(a * rCount / 2) * D * 0.025, Math.sin(a) * keyR * w]
  })
  tube(m, keyPts, {
    keepRoot: true, sides: ctx.sides(7), cap: 'none',
    radius: () => ribR * 0.85,
    paint: t => m.root([0, 0, 0], [0, 1, 0], true).bind(bindFlex, phase).flex(0, 0.2, t)
      .skin(0.7, 0.9, 0.3).ink(pal.throat).glow(pal.glow2, 0.85 * ctx.lit),
  })

  // The clear cathedral glass dome itself: flip: true makes normals face outward since y decreases with v.
  const nu = ctx.k(Math.max(64, rCount * 5), 24), nv = ctx.k(26, 11)
  surface(m, nu, nv, (u, v) => prof(u * TAU, v), {
    loop: true, glass: true, flip: true,
    paint: (u, v, p) => {
      const a = u * TAU
      const rib = Math.abs(Math.cos(a * rCount / 2)) ** 18
      const crossWeb = Math.abs(Math.sin(v * 18 + Math.cos(a * rCount / 2) * 1.4)) ** 14 * smooth(0.35, 0.95, v)
      const rim = smooth(0.91, 1, v)
      const n = fbm(p[0] / R * 2.2 + seed, p[1] / D * 2.2, p[2] / R * 2.2, 2)
      m.root([0, 0, 0], [0, 1, 0], true).bind(bindFlex, phase).flex(R * 0.05, v, u)
        .skin(clamp(0.93 - rib * 0.42 - rim * 0.25, 0.35, 0.96), 0.96, 0.38)
        .ink(ctx.mark(pal.discAt(clamp(tone + v * 0.52 + n * 0.25)), m.world(p), 0.5))
        .glow(rim > 0.5 ? pal.glow2 : pal.glow, clamp(rib * 0.52 + crossWeb * 0.32 + rim * 0.78) * ctx.lit)
    },
  })
  m.at()
  return { at: (a, v) => toW(prof(a, v)), rimAt: a => toW(prof(a, 1)), top, R, D, f }
}

/**
 * A translucent ruffled membrane skirt hanging from a circular attachment ring under a bell, or from ring(a) -> [radius, height]
 * round the centre (a line along the bell's inner skin, so it hangs from the bell everywhere). Always keeps its hem safely above `floorY`.
 */
export function ruffledSkirt(ctx, m, { center, up = [0, 1, 0], ring, rTop, rBot, drop, waves = 9, amp = 0.18, bindFlex = 0.6, phase = 0.15, tone = 0.4, floorY = 0.06 } = {}) {
  const { pal, rng } = ctx, f = frame(center, up, [1, 0, 0]), ph = rng.range(0, TAU)
  const safeDrop = Math.max(0.05, Math.min(drop, center[1] - floorY))
  const wCount = Math.max(5, Math.round(waves))
  const maxAmp = Math.min(rBot * amp, rBot * 0.24)
  m.at(f, 1)
  surface(m, ctx.k(Math.max(60, wCount * 7), 24), ctx.k(16, 7), (u, v) => {
    const a = u * TAU
    const f1 = Math.sin(a * wCount + ph), f2 = Math.sin(a * (wCount * 2 + 1) - ph * 1.4)
    const [r0, y0] = ring ? ring(a) : [rTop, 0]
    const r = Math.max(0.01, mix(r0, rBot, v ** 0.85) + maxAmp * v ** 1.65 * (f1 + 0.42 * f2))
    const y = mix(y0, -safeDrop, v) + maxAmp * 0.32 * v ** 2 * Math.cos(a * wCount + ph)
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }, {
    loop: true, thin: true,
    paint: (u, v, p) => {
      const a = u * TAU
      const pleat = Math.abs(Math.cos(a * wCount + ph)) ** 10 * v
      const hem = smooth(0.84, 1, v)
      m.root([0, 0, 0], [0, 1, 0], true).bind(bindFlex, phase).flex(safeDrop * 0.18, v, u)
        .skin(0.92, 0.58, 0.22)
        .ink(ctx.mark(pal.discAt(clamp(tone + v * 0.48 + hem * 0.2)), m.world(p), v), 0.7 + 0.3 * v)
        .glow(hem > 0.5 ? pal.glow2 : pal.glow, clamp(pleat * 0.35 + hem * 0.72) * ctx.lit)
    },
  })
  m.at()
}

/**
 * A lit hanging cord from `top` down to `bottom` (grounded or free-hanging), beaded with spore lanterns.
 */
export function litCord(ctx, m, top, bottom, { radius, grounded = true, bindTop = 0.6, phase = 0, sway = 0.08, beads = 4 } = {}) {
  const { pal, rng } = ctx, N = ctx.k(14, 6), q = rng.range(0, TAU), bow = rng.range(0.02, 0.08) * dist(top, bottom)
  const pts = [], L = Math.max(0.05, dist(top, bottom))
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = lerp(top, bottom, t), belly = Math.sin(t * Math.PI) * bow
    pts.push([p[0] + Math.cos(q + t * 2.4) * belly, Math.max(0.008, p[1]), p[2] + Math.sin(q + t * 2.4) * belly])
  }
  m.at()
  const flexAt = t => grounded ? L * sway * Math.sin(t * Math.PI) : L * sway * t
  const bindAt = t => grounded ? bindTop * (1 - t) : bindTop
  const hold = () => m.root(top, [0, -1, 0], true) // one part hung from its top, so it moves with what it hangs from
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(5), cap: grounded ? 'round' : 'point',
    radius: t => radius * (1.25 - t * 0.35 + (grounded ? 0.8 * Math.exp(-((1 - t) * 14)) : 0) + 0.18 * Math.sin(t * 28 + q)),
    paint: t => hold().bind(bindAt(t), 0.15).flex(flexAt(t), t, phase)
      .skin(0.75, 0.8, 0.2)
      .ink(pal.threadAt(clamp(0.15 + t * 0.85)), 0.7 + 0.3 * (1 - t * 0.3))
      .glow(pal.glow, (0.3 + 0.45 * Math.sin(t * Math.PI)) * ctx.lit),
  })
  // Spaced glowing drops / lantern beads along the cord.
  const bCount = Math.max(1, Math.round(beads * ctx.fine))
  for (let i = 0; i < bCount; i++) {
    const t = mix(0.18, grounded ? 0.88 : 0.96, (i + rng.range(0.15, 0.85)) / bCount)
    const idx = Math.min(N - 1, Math.round(t * N)), p = pts[idx]
    const k = radius * rng.range(2.2, 3.8) * (i === bCount - 1 && !grounded ? 1.3 : 1)
    if (p[1] < k * 4.2) continue
    hold(); m.held = true
    turned(m, p, [0, -1, 0], k, i % 2 ? PROFILES.drop : PROFILES.ball, {
      sides: ctx.sides(7),
      paint: v => m.bind(bindAt(t), 0.15).flex(flexAt(t), t, phase + i * 0.07)
        .skin(0.85, 0.95, 0.3).ink(pal.tip).glow(i % 2 ? pal.glow2 : pal.glow, (0.65 + 0.35 * v) * ctx.lit),
    })
    m.held = false
  }
  // Small glowing mycelial holdfast bead where a grounded cord meets the floor: the cord's own foot, so it goes where the cord goes.
  if (grounded) {
    hold(); m.held = true
    turned(m, [bottom[0], 0, bottom[2]], [0, 1, 0], radius * 3.4, [[1.4, 0], [1.1, 0.35], [0.55, 0.75], [0, 0.95]], {
      sides: ctx.sides(7),
      paint: v => m.bind(bindAt(1), 0.15).flex(flexAt(1), 1, phase).skin(0.65, 0.75).ink(pal.discAt(0.4 + v * 0.5), 0.7 + 0.3 * v).glow(pal.glow2, v * 0.85 * ctx.lit),
    })
    m.held = false
  }
}

/**
 * Toothfall helper: gnarled fluted deadwood trunk, branch or root built cleanly with tubes
 * (zero disconnected SDF pebbles or ground blobs).
 */
function woodTube(ctx, m, rawPts, radiusFn, { flutes = 7, seed = 0, sides = 12 } = {}) {
  const { pal, height: H } = ctx
  const pts = []
  for (const p of rawPts) {
    if (!pts.length || dist(p, pts[pts.length - 1]) > Math.max(1e-4, H * 0.002)) pts.push(p)
  }
  if (pts.length < 2) return
  const N = pts.length - 1
  m.at()
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(sides), cap: 'round',
    radius: radiusFn,
    section: (a, t) => {
      const grain = 0.13 * Math.sin(a * flutes + t * 3.8 + seed) + 0.065 * Math.cos(a * (flutes * 2 - 1) - t * 2.4 + seed * 1.3)
      const knurl = 0.055 * fbm(Math.cos(a) * 1.9 + seed, t * 5.2, Math.sin(a) * 1.9, 2)
      return Math.max(0.55, 1 + (grain + knurl) * (1 - smooth(0.92, 1, t) * 0.45))
    },
    paint: (t, a, p, n) => {
      const g = fbm(p[0] / H * 11 + seed, p[1] / H * 4.2, p[2] / H * 11, 3)
      const groove = 0.5 + 0.5 * Math.sin(a * flutes + t * 3.8 + seed)
      const k = clamp(0.052 + 0.068 * (g + 0.5) + 0.028 * clamp(n[1]) + 0.022 * groove, 0.032, 0.24)
      const bark = mixCol([k * 1.15, k * 0.89, k * 0.67], pal.base, 0.2)
      const ao = clamp((0.46 + 0.54 * smooth(-0.75, 0.65, n[1])) * (0.72 + 0.28 * groove) * ctx.ground(p), 0.22, 1)
      m.root(pts[Math.min(N, Math.round(t * N))], [0, 1, 0], false)
        .bind(0, 0).flex(0).skin(0.03, 0.14).ink(bark, ao).glow()
    },
  })
}

/**
 * Toothfall: weathered deadwood host (stump, overhanging branch, forked snag or arched root-log)
 * with flared woody roots into y = 0 and sideways-stepping shelf seats (never stacked like a cake).
 * Returns { seats: [{ p, out, r, thick, woodR, t, isSub }], R }.
 */
export function toothHost(ctx, m, kind, H, { shelves = 6, spread = 0.65, rootCount = 6 } = {}) {
  const { rng } = ctx, seed = rng.range(0, 80), yaw = rng.range(0, TAU), sgn = rng.sign()
  const fx = Math.cos(yaw), fz = Math.sin(yaw), sx = -fz, sz = fx
  const shelfR = H * mix(0.22, 0.34, spread), seats = []
  const nRoots = Math.max(4, Math.min(10, Math.round(rootCount)))

  const sampleCurve = (pts, t) => {
    const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f))
    return lerp(pts[i], pts[i + 1], f - i)
  }

  const addRoots = (baseP, baseR, count, reachScale = 1) => {
    const a0 = yaw + rng.range(0, TAU)
    for (let i = 0; i < count; i++) {
      const a = a0 + (i + rng.range(-0.22, 0.22)) / count * TAU
      const reach = baseR * rng.range(2.2, 3.6) * reachScale, bend = rng.range(-0.45, 0.45)
      const p0 = [baseP[0] + Math.cos(a) * baseR * 0.28, baseR * 1.45, baseP[2] + Math.sin(a) * baseR * 0.28]
      const p1 = [baseP[0] + Math.cos(a + bend * 0.3) * reach * 0.45, baseR * 0.68, baseP[2] + Math.sin(a + bend * 0.3) * reach * 0.45]
      const p2 = [baseP[0] + Math.cos(a + bend) * reach * 0.82, baseR * 0.18, baseP[2] + Math.sin(a + bend) * reach * 0.82]
      const p3 = [baseP[0] + Math.cos(a + bend * 1.15) * reach, Math.max(0.002 * H, baseR * 0.04), baseP[2] + Math.sin(a + bend * 1.15) * reach]
      const pts = curve([p0, p1, p2, p3], ctx.k(10, 5))
      woodTube(ctx, m, pts, t => baseR * mix(0.46, 0.06, t ** 0.85), { flutes: 5, seed: seed + i * 2.1, sides: 8 })
    }
  }

  if (kind === 'branch') {
    // Sweeping diagonal dead bough rising across the scene, with a forked side limb.
    const span = H * mix(0.42, 0.56, spread), rBase = H * 0.105
    const main = curve([
      [-sx * sgn * span * 0.88, 0.01 * H, -sz * sgn * span * 0.88 - fx * H * 0.06],
      [-sx * sgn * span * 0.38, H * 0.38, -sz * sgn * span * 0.38 - fx * H * 0.08],
      [sx * sgn * span * 0.24, H * 0.66, sz * sgn * span * 0.24 - fx * H * 0.04],
      [sx * sgn * span * 0.82, H * 0.86, sz * sgn * span * 0.82 + fx * H * 0.04],
    ], ctx.k(24, 10))
    const rMain = t => rBase * (1.28 - t * 0.72 + 0.55 * Math.exp(-t * 14)) * (1 - 0.5 * smooth(0.93, 1, t))
    woodTube(ctx, m, main, rMain, { flutes: 8, seed, sides: 14 })
    addRoots(main[0], rBase * 0.9, nRoots, 0.85)
    // Secondary dead fork stepping forward-sideways from mid-bough.
    const forkO = sampleCurve(main, 0.44)
    const sideLimb = curve([
      forkO,
      add(forkO, [fx * H * 0.16 - sx * sgn * H * 0.12, H * 0.14, fz * H * 0.16 - sz * sgn * H * 0.12]),
      add(forkO, [fx * H * 0.3 - sx * sgn * H * 0.28, H * 0.2, fz * H * 0.3 - sz * sgn * H * 0.28]),
    ], ctx.k(12, 6))
    woodTube(ctx, m, sideLimb, t => rBase * mix(0.58, 0.14, t ** 0.85), { flutes: 6, seed: seed + 7.3, sides: 10 })

    // Shelves stepping sideways all along the diagonal main bough + forked limb!
    const mainCount = Math.max(3, shelves - 1)
    for (let i = 0; i < mainCount; i++) {
      const u = i / Math.max(1, mainCount - 1), t = mix(0.24, 0.88, u)
      const p = sampleCurve(main, t), wR = rMain(t)
      const aOff = yaw + (i % 2 ? 0.38 : -0.32) + rng.range(-0.18, 0.18)
      const out = norm([Math.cos(aOff), 0, Math.sin(aOff)])
      const sc = mix(0.76, 1.12, Math.sin(Math.PI * (0.16 + u * 0.74))) * rng.range(0.86, 1.14)
      seats.push({ p: mad(p, out, wR * 0.72), out, r: shelfR * sc, thick: shelfR * sc * 0.26, woodR: wR, t: u, isSub: false })
    }
    const fp = sampleCurve(sideLimb, 0.65), fOut = norm([fx * 0.85 - sx * sgn * 0.45, 0, fz * 0.85 - sz * sgn * 0.45])
    seats.push({ p: mad(fp, fOut, rBase * 0.28), out: fOut, r: shelfR * 0.76, thick: shelfR * 0.21, woodR: rBase * 0.35, t: 0.55, isSub: false })
  } else if (kind === 'snag') {
    // Tall Y-forked weathered dead snag with asymmetric limbs; shelves cascade sideways down both arms.
    const rBase = H * 0.115, forkP = [sx * sgn * H * 0.04, H * 0.38, sz * sgn * H * 0.04]
    const trunk = curve([[0, 0.01 * H, 0], [sx * sgn * H * 0.02, H * 0.2, sz * sgn * H * 0.02], forkP], ctx.k(12, 6))
    woodTube(ctx, m, trunk, t => rBase * (1.18 - t * 0.22 + 0.78 * Math.exp(-t * 14)), { flutes: 8, seed, sides: 14 })
    addRoots([0, 0, 0], rBase, nRoots, 0.95)
    const armA = curve([
      forkP,
      [sx * sgn * H * 0.18 - fx * H * 0.06, H * 0.66, sz * sgn * H * 0.18 - fz * H * 0.06],
      [sx * sgn * H * 0.34 - fx * H * 0.04, H * 0.93, sz * sgn * H * 0.34 - fz * H * 0.04],
    ], ctx.k(14, 6))
    const armB = curve([
      forkP,
      [-sx * sgn * H * 0.2 + fx * H * 0.05, H * 0.54, -sz * sgn * H * 0.2 + fz * H * 0.05],
      [-sx * sgn * H * 0.44 + fx * H * 0.08, H * 0.68, -sz * sgn * H * 0.44 + fz * H * 0.08],
    ], ctx.k(14, 6))
    const rA = t => rBase * mix(0.84, 0.18, t ** 0.85), rB = t => rBase * mix(0.76, 0.16, t ** 0.85)
    woodTube(ctx, m, armA, rA, { flutes: 7, seed: seed + 4.1, sides: 12 })
    woodTube(ctx, m, armB, rB, { flutes: 6, seed: seed + 9.2, sides: 11 })

    const nA = Math.max(2, Math.ceil(shelves * 0.5)), nB = Math.max(2, shelves - nA)
    for (let i = 0; i < nA; i++) {
      const u = i / Math.max(1, nA - 1), t = mix(0.24, 0.86, u), p = sampleCurve(armA, t), wR = rA(t)
      const aOff = yaw + sgn * mix(-0.15, 0.55, u) + rng.range(-0.16, 0.16), out = norm([Math.cos(aOff), 0, Math.sin(aOff)])
      const sc = mix(1.06, 0.68, u) * rng.range(0.88, 1.12)
      seats.push({ p: mad(p, out, wR * 0.72), out, r: shelfR * sc, thick: shelfR * sc * 0.27, woodR: wR, t: mix(0.5, 1, u), isSub: false })
    }
    for (let i = 0; i < nB; i++) {
      const u = i / Math.max(1, nB - 1), t = mix(0.18, 0.86, u), p = sampleCurve(armB, t), wR = rB(t)
      const aOff = yaw - sgn * mix(0.15, 0.65, u) + rng.range(-0.16, 0.16), out = norm([Math.cos(aOff), 0, Math.sin(aOff)])
      const sc = mix(0.98, 0.66, u) * rng.range(0.88, 1.12)
      seats.push({ p: mad(p, out, wR * 0.72), out, r: shelfR * sc, thick: shelfR * sc * 0.26, woodR: wR, t: mix(0.15, 0.6, u), isSub: false })
    }
  } else if (kind === 'log') {
    // Arched fallen dead log / root-bridge spanning open space, shelves stepping sideways across the arch!
    const span = H * mix(0.46, 0.58, spread), rBase = H * 0.115
    const arch = curve([
      [-sx * sgn * span, 0.01 * H, -sz * sgn * span],
      [-sx * sgn * span * 0.52, H * 0.52, -sz * sgn * span * 0.52 - fx * H * 0.06],
      [0, H * 0.72, -fx * H * 0.08],
      [sx * sgn * span * 0.54, H * 0.54, sz * sgn * span * 0.54 - fx * H * 0.04],
      [sx * sgn * span * 0.94, 0.01 * H, sz * sgn * span * 0.94],
    ], ctx.k(28, 12))
    const rArch = t => rBase * (0.76 + 0.34 * Math.sin(t * Math.PI) + 0.52 * Math.exp(-t * 14) + 0.42 * Math.exp(-(1 - t) * 14))
    woodTube(ctx, m, arch, rArch, { flutes: 8, seed, sides: 14 })
    addRoots(arch[0], rBase * 0.82, Math.max(3, Math.round(nRoots * 0.6)), 0.75)
    addRoots(arch[arch.length - 1], rBase * 0.7, Math.max(3, Math.round(nRoots * 0.5)), 0.68)

    for (let i = 0; i < shelves; i++) {
      const u = i / Math.max(1, shelves - 1), t = mix(0.18, 0.84, u), p = sampleCurve(arch, t), wR = rArch(t)
      const aOff = yaw + (i % 3 === 1 ? -0.42 : 0.32) + rng.range(-0.22, 0.22), out = norm([Math.cos(aOff), 0, Math.sin(aOff)])
      const sc = mix(0.72, 1.14, Math.sin(Math.PI * (0.12 + u * 0.76))) * rng.range(0.86, 1.14)
      seats.push({ p: mad(p, out, wR * 0.74), out, r: shelfR * sc, thick: shelfR * sc * 0.27, woodR: wR, t: Math.sin(t * Math.PI), isSub: false })
    }
  } else {
    // 'stump': stout leaning weathered dead tree stump with a broken side bough & diagonal sideways waterfall!
    const rBase = H * 0.135
    const stump = curve([
      [0, 0.01 * H, 0],
      [-fx * H * 0.04 + sx * sgn * H * 0.05, H * 0.32, -fz * H * 0.04 + sz * sgn * H * 0.05],
      [-fx * H * 0.09 + sx * sgn * H * 0.12, H * 0.64, -fz * H * 0.09 + sz * sgn * H * 0.12],
      [-fx * H * 0.12 + sx * sgn * H * 0.16, H * 0.9, -fz * H * 0.12 + sz * sgn * H * 0.16],
    ], ctx.k(20, 9))
    const rStump = t => rBase * (1.08 - t * 0.42 + 0.82 * Math.exp(-t * 14)) * (1 - 0.35 * smooth(0.92, 1, t))
    woodTube(ctx, m, stump, rStump, { flutes: 9, seed, sides: 14 })
    addRoots([0, 0, 0], rBase, nRoots, 1.0)
    // Broken dead branch jutting sideways from mid-stump so lower shelves step sideways off the trunk!
    const b0 = sampleCurve(stump, 0.56)
    const bough = curve([
      b0,
      add(b0, [-sx * sgn * H * 0.22 + fx * H * 0.08, H * 0.08, -sz * sgn * H * 0.22 + fz * H * 0.08]),
      add(b0, [-sx * sgn * H * 0.46 + fx * H * 0.14, H * 0.14, -sz * sgn * H * 0.46 + fz * H * 0.14]),
    ], ctx.k(12, 6))
    const rBough = t => rBase * mix(0.56, 0.14, t ** 0.85)
    woodTube(ctx, m, bough, rBough, { flutes: 6, seed: seed + 5.7, sides: 10 })
    // Opposite short splintered stub for asymmetric silhouette.
    const s0 = sampleCurve(stump, 0.72)
    woodTube(ctx, m, [s0, add(s0, [sx * sgn * H * 0.18 - fx * H * 0.08, H * 0.12, sz * sgn * H * 0.18 - fz * H * 0.08])], t => rBase * mix(0.42, 0.12, t), { flutes: 5, seed: seed + 11.4, sides: 8 })

    const onTrunk = Math.max(3, Math.round(shelves * 0.65)), onBough = Math.max(2, shelves - onTrunk)
    // Diagonal spiral stepping sideways down the stump flank (never concentric stacked rings!).
    for (let i = 0; i < onTrunk; i++) {
      const u = i / Math.max(1, onTrunk - 1), t = mix(0.28, 0.86, u), p = sampleCurve(stump, t), wR = rStump(t)
      const aOff = yaw + sgn * mix(-0.92, 0.98, u) + rng.range(-0.14, 0.14)
      const out = norm([Math.cos(aOff), 0, Math.sin(aOff)])
      const sc = mix(1.08, 0.64, u ** 0.9) * rng.range(0.88, 1.12)
      seats.push({ p: mad(p, out, wR * 0.78), out, r: shelfR * sc, thick: shelfR * sc * 0.28, woodR: wR, t: u, isSub: false })
    }
    for (let i = 0; i < onBough; i++) {
      const u = (i + 0.45) / onBough, t = mix(0.28, 0.88, u), p = sampleCurve(bough, t), wR = rBough(t)
      const aOff = yaw - sgn * (0.28 + u * 0.42) + rng.range(-0.14, 0.14)
      const out = norm([Math.cos(aOff), 0, Math.sin(aOff)])
      const sc = mix(0.92, 0.62, u) * rng.range(0.88, 1.12)
      seats.push({ p: mad(p, out, wR * 0.68), out, r: shelfR * sc, thick: shelfR * sc * 0.25, woodR: wR, t: 0.45 + u * 0.2, isSub: false })
    }
  }

  // Add 2-3 small secondary budding knuckle-shelves tucked in side crooks (big, medium, small rhythm!).
  const subN = Math.min(3, Math.max(2, Math.floor(seats.length * 0.45)))
  for (let i = 0; i < subN; i++) {
    const base = seats[Math.floor((i + 0.5) / subN * seats.length)]
    const sideA = Math.atan2(base.out[2], base.out[0]) + (i % 2 ? 1 : -1) * rng.range(0.62, 0.95)
    const out = norm([Math.cos(sideA), 0, Math.sin(sideA)])
    const p = [base.p[0] + out[0] * base.woodR * 0.25 - base.out[0] * base.woodR * 0.35, clamp(base.p[1] + rng.range(-0.07, 0.08) * H, H * 0.22, H * 0.88), base.p[2] + out[2] * base.woodR * 0.25 - base.out[2] * base.woodR * 0.35]
    seats.push({ p, out, r: base.r * rng.range(0.42, 0.56), thick: base.thick * 0.72, woodR: base.woodR, t: base.t, isSub: true })
  }
  return { seats, R: shelfR }
}

/**
 * Toothfall: one irregular, asymmetrically lobed, knuckled fleshy shelf fused into dead wood.
 * Closed watertight solid with outward normals; returns an exact underside sampler for dense tooth curtains.
 */
export function toothShelf(ctx, m, seat, { knuckle = 0.55, seed = 0 } = {}) {
  const { rng, pal, height: H } = ctx
  const R = seat.r, thick = seat.thick, embed = seat.woodR * 0.55
  const origin = mad(seat.p, seat.out, -embed)
  const f = frame(origin, [0, 1, 0], seat.out) // +x outward from wood, +y up, +z sideways tangent

  // 3 to 5 irregular asymmetric lobes (largest projecting out near the front middle!).
  const nLobes = rng.int(3, 5), lobes = []
  for (let i = 0; i < nLobes; i++) {
    const u = nLobes > 1 ? i / (nLobes - 1) * 2 - 1 : 0
    const a = u * 1.18 + rng.range(-0.22, 0.22)
    const midBoost = 1 - Math.abs(u) * 0.35
    lobes.push({ a, w: rng.range(0.32, 0.56), h: rng.range(0.24, 0.46) * midBoost })
  }
  // 3 to 5 chunky knuckled hummocks across the upper shelf cap.
  const nKn = rng.int(3, 5), knobs = []
  for (let i = 0; i < nKn; i++) {
    const a = rng.range(-1.15, 1.15), rq = rng.range(0.22, 0.74)
    knobs.push({ x: Math.cos(a) * rq, z: Math.sin(a) * rq, w: rng.range(0.22, 0.38), h: rng.range(0.24, 0.52) * knuckle })
  }
  const ph1 = rng.range(0, TAU), ph2 = rng.range(0, TAU)

  const outline = ang => {
    const wa = wrapPi(ang)
    const fan = mix(0.22, 1.0, smooth(Math.PI, 1.32, Math.abs(wa)))
    let lb = 0
    for (const l of lobes) lb += l.h * Math.exp(-(((wa - l.a) / l.w) ** 2))
    const cren = 0.055 * Math.sin(wa * 9 + ph1) + 0.03 * Math.cos(wa * 15 + ph2)
    return Math.max(0.2, fan * (0.76 + lb + cren))
  }

  const yBot = (ang, q) => {
    const wa = wrapPi(ang), mid = Math.max(0, Math.cos(wa * 0.55))
    const vault = (0.28 + 0.52 * (1 - q * q) * (0.82 + 0.18 * mid * smooth(0, 0.3, q))) * thick
    const bump = 0.08 * thick * Math.sin(wa * 6 + q * 8 + ph1) * Math.sin(Math.PI * q)
    return -vault * (1 - smooth(0.88, 1, q) * 0.72) + bump
  }

  const yTop = (ang, q) => {
    const wa = wrapPi(ang), rOut = outline(wa), lx = Math.cos(wa) * q * rOut, lz = Math.sin(wa) * q * rOut
    const backCollar = smooth(0.15, -0.45, lx) * thick * 0.65 * (1 - q * 0.3)
    const dome = thick * (0.48 * Math.sqrt(Math.max(0.01, 1 - q * q * 0.88)) + 0.14 * (1 - q))
    let kn = 0
    for (const k of knobs) kn += k.h * Math.exp(-(((lx - k.x) ** 2 + (lz - k.z) ** 2) / (k.w * k.w)))
    const n = fbm(lx * 3.6 + seed, 0.5, lz * 3.6 + seed, 3)
    const terrace = (0.09 * n + 0.055 * Math.sin(q * 15 + n * 3.2 + ph2)) * thick * (0.45 + knuckle) * Math.sin(Math.PI * clamp(q))
    return Math.max(yBot(wa, q) + thick * 0.18, dome + backCollar + kn * thick + terrace)
  }

  const nu = ctx.k(seat.isSub ? 24 : 38, 14), nv = ctx.k(seat.isSub ? 12 : 18, 8)
  const lipR = thick * 0.16
  m.at(f, 1).bind(seat.t * 0.18, 0.12)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, rEdge = R * outline(a)
    let rad, y
    if (v <= 0.44) {
      const q = v / 0.44
      rad = q * rEdge
      y = yBot(a, q)
    } else if (v < 0.56) {
      const s = (v - 0.44) / 0.12, b = (s - 0.5) * Math.PI
      rad = rEdge + Math.cos(b) * lipR
      y = mix(yBot(a, 1), yTop(a, 1), 0.5 + 0.5 * Math.sin(b))
    } else {
      const q = (1 - v) / 0.44
      rad = q * rEdge
      y = yTop(a, q)
    }
    return [Math.cos(a) * rad, y, Math.sin(a) * rad]
  }, {
    loop: true,
    paint: (u, v, p, n) => {
      const isUnder = v < 0.46, isLip = v >= 0.46 && v <= 0.56
      const q = isUnder ? v / 0.46 : isLip ? 1 : (1 - v) / 0.44
      const wp = m.world(p), h01 = clamp(wp[1] / H)
      const g = fbm(p[0] / R * 3.2 + seed, p[1] / R * 3.2, p[2] / R * 3.2, 3)
      const cCap = mixCol(pal.backAt(clamp(0.16 + q * 0.55 + g * 0.25)), pal.discAt(clamp(0.42 + q * 0.48 + g * 0.22)), smooth(0.18, 0.85, q))
      const cLip = mixCol(pal.discAt(clamp(0.7 + g * 0.2)), pal.rim, 0.42)
      const cUnd = pal.discAt(clamp(0.32 + q * 0.52 + g * 0.18))
      const col = isLip ? cLip : isUnder ? cUnd : cCap
      const ao = clamp((isUnder ? 0.38 + 0.46 * q : 0.52 + 0.48 * smooth(-0.3, 0.7, n[1])) * ctx.ground(wp), 0.22, 1)
      const underGlow = isUnder ? (1 - q * 0.4) * smooth(-0.15, 0.35, -g) * 0.24 : isLip ? 0.14 : 0
      m.root([0, 0, 0], [0, 1, 0], false).bind(seat.t * 0.18, 0.12).flex(0)
        .skin(isUnder ? 0.72 : 0.54, isUnder ? 0.76 : 0.52, isUnder ? 0.12 : 0.05)
        .ink(ctx.mark(col, wp, h01), ao)
        .glow(pal.glow, underGlow * ctx.lit)
    },
  })
  m.at()

  return {
    outline, f, R, thick,
    underAt(ang, q) {
      const rEdge = R * outline(ang), rad = q * rEdge, y = yBot(ang, q)
      return toWorld(f, [Math.cos(ang) * rad, y, Math.sin(ang) * rad])
    },
  }
}

/**
 * Toothfall: one long, fine, tapering 3-sided icicle tooth (9-15 tris, exact outward normals)
 * lit intensely at its tip, with an optional swollen glistening drop gathering at the point.
 */
export function icicleTooth(ctx, m, p, length, r0, { phase = 0, bindFlex = 0.18, bendAmt = 0.04, drips = 0, hasDrop = false, floorY = 0.015, hold } = {}) {
  const { pal, rng, height: H } = ctx
  const dropRoom = (hasDrop || drips > 0) ? r0 * 3.8 : 0
  const maxL = p[1] - floorY - dropRoom
  const L = Math.min(length, maxL)
  if (L < r0 * 2.2) return

  const ba = rng.range(0, TAU), bx = Math.cos(ba) * L * bendAmt, bz = Math.sin(ba) * L * bendAmt
  const a0 = phase * TAU * 7.3 + ba * 0.5
  const segs = ctx.detail > 0.35 ? 3 : 2
  const rings = segs === 3 ? [[0, 1.0], [0.36, 0.6], [0.72, 0.25]] : [[0, 1.0], [0.54, 0.42]]
  const invHyp = 1 / Math.hypot(L, r0), radK = L * invHyp, slope = r0 * invHyp
  const startY = p[1] + r0 * 1.15
  const c0 = Math.cos(a0), s0 = Math.sin(a0)
  const c1 = Math.cos(a0 + TAU / 3), s1 = Math.sin(a0 + TAU / 3)
  const c2 = Math.cos(a0 + TAU * 2 / 3), s2 = Math.sin(a0 + TAU * 2 / 3)
  const dirs = [[c0, s0], [c1, s1], [c2, s2]]

  const paintAt = v => {
    const tip = smooth(0.56, 1, v), hot = smooth(0.78, 1, v)
    const col = mixCol(pal.discAt(clamp(0.42 + v * 0.48)), pal.tip, tip * 0.74)
    m.bind(bindFlex, 0.12).flex(L * 0.08, v, phase)
      .skin(0.76 + tip * 0.14, 0.78 + tip * 0.2, 0.16 + tip * 0.24)
      .ink(col, 0.48 + 0.52 * smooth(0, 0.62, v))
      .glow(mixCol(pal.glow, pal.glow2, hot), clamp(tip ** 1.6 * 0.46 + hot * 0.54) * ctx.lit)
  }

  // On a shelf (hold: its frame) it is grown like the shelf, a stem about the shelf's own pivot, so it swells with the shelf it hangs from.
  hold ? m.at().root(hold.o, hold.y, false) : m.at().root(p, [0, -1, 0], true); m.held = true
  m.thin(false)
  const base = m.n
  for (let j = 0; j < rings.length; j++) {
    const [v, rk] = rings[j], r = r0 * rk
    const cx = p[0] + bx * v * v, cy = startY - L * v, cz = p[2] + bz * v * v
    paintAt(v)
    for (let i = 0; i < 3; i++) {
      const [ca, sa] = dirs[i]
      m.v(cx + ca * r, cy, cz + sa * r, ca * radK, -slope, sa * radK)
    }
  }
  // Sharp lit apex vertex
  paintAt(1)
  const tipX = p[0] + bx, tipY = startY - L, tipZ = p[2] + bz
  const tipIdx = m.v(tipX, tipY, tipZ, 0, -1, 0)
  for (let j = 0; j < rings.length - 1; j++) {
    const rA = base + j * 3, rB = base + (j + 1) * 3
    for (let i = 0; i < 3; i++) {
      const nxt = (i + 1) % 3
      m.quad(rA + i, rA + nxt, rB + nxt, rB + i)
    }
  }
  const lastR = base + (rings.length - 1) * 3
  for (let i = 0; i < 3; i++) m.tri(lastR + i, lastR + (i + 1) % 3, tipIdx)

  // Swollen glistening teardrop gathering directly on the tooth tip.
  if (hasDrop || drips > 0) {
    const ds = r0 * rng.range(1.65, 2.35)
    if (tipY - ds * 3.4 > floorY) {
      turned(m, [tipX, tipY + r0 * 0.45, tipZ], [0, -1, 0], ds, PROFILES.drop, {
        sides: ctx.detail > 0.35 ? 6 : 4,
        paint: v => m.bind(bindFlex, 0.12).flex(L * 0.09, 1, phase)
          .skin(0.88, 1.0, 0.42).ink(pal.tip).glow(pal.glow2, (0.7 + 0.3 * v) * ctx.lit),
      })
    }
    // Optional droplets strung below it, each hanging from the tail of the one above (never loose in the air).
    let dy = tipY + r0 * 0.45 - ds * 3.55
    for (let k = 0; k < drips; k++) {
      const s = ds * mix(0.72, 0.48, k / Math.max(1, drips))
      if (dy - s * 4.2 < Math.max(floorY, H * 0.038)) break
      turned(m, [tipX, dy, tipZ], [0, -1, 0], s, PROFILES.drop, {
        sides: ctx.detail > 0.35 ? 6 : 4,
        paint: v => m.bind(bindFlex, 0.12).flex(L * 0.11, 1, phase + (k + 1) * 0.08)
          .skin(0.9, 1.0, 0.42).ink(pal.tip).glow(pal.glow2, (0.78 + 0.22 * v) * ctx.lit),
      })
      dy -= s * 3.55
    }
  }
  m.held = false
}

/**
 * Flamecoral: sharp vivid colour law — creamy pale foot breaking crisply into saturated fluted hues and burning tips.
 */
export function flameColor(pal, T) {
  const foot = mixCol([0.76, 0.73, 0.68], pal.rim, 0.26)
  const mid1 = pal.stemAt(clamp(0.45 + T * 0.55))
  const mid2 = pal.discAt(clamp(0.28 + T * 0.72))
  const mid = mixCol(mid1, mid2, smooth(0.24, 0.74, T))
  const hot = mixCol(pal.tip, pal.glow2, 0.58)
  const s1 = smooth(0.1, 0.29, T), s2 = smooth(0.64, 0.89, T)
  return mixCol(mixCol(foot, mid, s1), hot, s2)
}

/**
 * Flamecoral: buried gnarled, fluted root-lump that melts tangentially into the soil (zero white disc!).
 * Returns { footH, rootP(x, z) } for planting crowded flame tongues deep inside the root caudex.
 */
export function flameFoot(ctx, m, R, footH, { flutes = 6, leanDir = [1, 0, 0], stretch = 1, seed = 0 } = {}) {
  const { rng, pal, height: H } = ctx
  const lobes = rng.int(5, 8), ph1 = rng.range(0, TAU), ph2 = rng.range(0, TAU)
  const paleFoot = mixCol([0.76, 0.73, 0.68], pal.rim, 0.26)
  const soilDark = scaleCol(pal.base, 0.52)
  const sx = -leanDir[2], sz = leanDir[0]

  const nu = ctx.k(40, 18), nv = ctx.k(14, 7)
  m.at()
  // v = 0 outer soil-melting skirt -> v = 1 central crown (r decreases, y increases -> outward normals!).
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU
    const rootLobe = 1 + 0.34 * Math.sin(a * lobes + ph1) * (1 - v) ** 1.35 + 0.17 * Math.cos(a * (lobes + 2) + ph2) * (1 - v)
    const rib = 1 + 0.11 * Math.cos(a * (flutes * 2) + v * 2.5) * Math.sin(v * Math.PI)
    const q = (1 - v) ** 0.88
    const rad = R * 1.26 * q * rootLobe * rib
    const lx = Math.cos(a) * rad * stretch, lz = Math.sin(a) * rad
    const x = leanDir[0] * lx + sx * lz, z = leanDir[2] * lx + sz * lz
    const knurl = fbm(x / R * 3.8 + seed, v * 3.2, z / R * 3.8 + seed, 3) * footH * 0.16 * v * Math.sin(v * Math.PI)
    // Tangential slope into y = 0 (v ** 1.65) so the buried root lump melts smoothly into the ground!
    const y = Math.max(0.001 * H, footH * (v ** 1.65) + knurl)
    return [x, y, z]
  }, {
    loop: true,
    paint: (u, v, p, n) => {
      const a = u * TAU, groove = Math.max(0, -Math.cos(a * (flutes * 2) + v * 2.5)) ** 3
      const g = fbm(p[0] / R * 4.2 + seed, p[1] / R * 4.2, p[2] / R * 4.2, 3)
      const earthBlend = smooth(0.02, 0.34, v)
      const crownWarm = smooth(0.68, 1.0, v)
      const col = mixCol(mixCol(soilDark, paleFoot, earthBlend), flameColor(pal, 0.24), crownWarm * 0.45)
      const shaded = scaleCol(col, 0.8 + 0.22 * (1 - groove * 0.65) + g * 0.1)
      const ao = clamp((0.28 + 0.72 * smooth(0, 0.42, v)) * (0.72 + 0.28 * smooth(-0.4, 0.8, n[1])), 0.22, 1)
      m.root([0, 0, 0], [0, 1, 0], false).bind(v * 0.08, 0.1).flex(0)
        .skin(0.32 + earthBlend * 0.28, 0.28 + earthBlend * 0.18)
        .ink(ctx.mark(shaded, p, v * 0.12), ao).glow()
    },
  })

  // Short gnarled creeping root-folds emerging from the melting lobes and diving straight into the soil.
  const nVeins = Math.min(lobes, ctx.detail > 0.3 ? 7 : 4)
  for (let i = 0; i < nVeins; i++) {
    const a = i / nVeins * TAU + ph1 / lobes + rng.range(-0.18, 0.18)
    const ca = Math.cos(a), sa = Math.sin(a)
    const dx = leanDir[0] * ca * stretch + sx * sa, dz = leanDir[2] * ca * stretch + sz * sa
    const rStart = R * 0.78, rEnd = R * rng.range(1.22, 1.56)
    const pts = curve([
      [dx * rStart, footH * 0.28, dz * rStart],
      [dx * mix(rStart, rEnd, 0.48), footH * 0.16, dz * mix(rStart, rEnd, 0.48)],
      [dx * rEnd, 0.002 * H, dz * rEnd],
    ], ctx.k(7, 4))
    tube(m.at(), pts, {
      keepRoot: true, sides: ctx.sides(6), cap: 'point',
      radius: t => R * mix(0.14, 0.025, t ** 0.85),
      paint: t => m.root([0, 0, 0], [0, 1, 0], false).bind(0, 0.1).flex(0)
        .skin(0.35, 0.32).ink(mixCol(paleFoot, soilDark, smooth(0.15, 0.95, t)), 0.45 + 0.4 * (1 - t)).glow(),
    })
  }
  return { footH }
}

/**
 * Flamecoral: recursively grown flattened, deeply fluted fingers forking 2-3 times in palmate fans,
 * gathering inward into one crowded flame-shaped mass with sharp pale-to-burning gradient.
 */
export function flameFork(ctx, m, start, dir, L, r0, level, o) {
  const { rng, pal, height: H } = ctx
  const N = ctx.k(level === 0 ? 9 : level === 1 ? 7 : 5, 4), pts = [], q = rng.range(0, TAU)
  let p = start, d = norm([dir[0], Math.max(0.2, dir[1]), dir[2]])
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    const h01 = clamp(p[1] / H)
    const flick = Math.sin(t * 4.8 + q) * o.wander * 0.24
    // Gather tongues gently inward toward the rising flame apex so the whole colony reads as ONE flame!
    const toApexX = (o.apex[0] - p[0]) / (H * 0.45 + 1e-4)
    const toApexZ = (o.apex[2] - p[2]) / (H * 0.45 + 1e-4)
    const gather = smooth(0.14, 0.72, h01) * o.gather
    const upPull = norm([
      o.leanDir[0] * o.lean + toApexX * gather + Math.cos(q) * flick,
      1.15,
      o.leanDir[2] * o.lean + toApexZ * gather + Math.sin(q) * flick,
    ])
    d = steer(d, upPull, (0.55 + t * 0.95) / N * 1.9)
    d = norm([d[0], Math.max(0.18, d[1]), d[2]])
    p = mad(p, d, L / N)
  }

  const isTip = level >= o.maxLevel
  const spanT = isTip ? (1 - o.t0) : (1 - o.t0) * (level === 0 ? 0.38 : level === 1 ? 0.48 : 0.56)
  const t0 = o.t0, t1 = Math.min(1, t0 + spanT)
  const r1 = r0 * (isTip ? 0.16 : 0.74)
  const flutes = Math.max(4, o.flutes - Math.min(2, level))
  const flat = clamp(o.flat * (1 - level * 0.08), 0.26, 0.54)
  const palm = isTip ? 0 : 0.48

  const fs = frames(pts)
  // Align frame x-axis with parent blade plane when available so palmate forks stay coplanar & sculpted!
  if (o.bladeX) {
    const x0 = sub(o.bladeX, mul(fs[0].y, dot(o.bladeX, fs[0].y)))
    if (len(x0) > 1e-4) {
      const nx0 = norm(x0)
      const angAlign = Math.atan2(-dot(nx0, fs[0].z), dot(nx0, fs[0].x))
      for (const fr of fs) {
        fr.x = norm(rotate(fr.x, fr.y, angAlign))
        fr.z = cross(fr.x, fr.y)
      }
    }
  }

  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(Math.max(6, flutes * 2)), cap: isTip ? 'point' : 'round',
    flat, twist: o.twist * (isTip ? 0.65 : 1),
    radius: t => mix(r0, r1, t ** 0.82) * (1 + 0.16 * Math.exp(-t * 10)),
    section: (a, t) => {
      const fl = o.fluteDepth * (0.74 * Math.cos(a * flutes) + 0.26 * Math.cos(a * flutes * 2)) * Math.sin(Math.PI * clamp(0.06 + t * 0.9))
      const crotchFlare = palm * smooth(0.52, 1, t) ** 1.35 * (Math.cos(a) ** 2)
      return Math.max(0.32, 1 + fl + crotchFlare)
    },
    paint: (t, a, wp) => {
      const h01 = clamp((wp[1] - H * 0.04) / (H * 0.92))
      const T = clamp(mix(mix(t0, t1, t), h01, 0.36))
      const groove = Math.max(0, -Math.cos(a * flutes)) ** 3
      const burn = smooth(0.56, 1, T), hot = smooth(0.76, 1, T)
      const col = flameColor(pal, T)
      const ao = clamp(ctx.ground(wp) * (0.7 + 0.3 * (1 - groove * 0.6)), 0.32, 1)
      m.root(o.rootP, [0, 1, 0], true).bind(T * 0.72, 0.1).flex(H * 0.08, T, mix(o.from ?? o.phase, o.phase, smooth(0, 0.4, t))) // a fork starts swinging as its parent does
        .skin(0.56 + burn * 0.34, 0.44 + burn * 0.38, burn * 0.22)
        .ink(ctx.mark(scaleCol(col, 0.86 + 0.16 * (1 - groove * 0.5)), wp, T), ao)
        .glow(mixCol(pal.glow, pal.glow2, hot), clamp(burn ** 1.7 * 0.94 + groove * smooth(0.3, 0.8, T) * 0.36) * ctx.lit)
    },
  })

  const endF = fs[N], end = endF.o, endDir = endF.y
  if (isTip) {
    // Flickering crown-tipped micro-flames (Artomyces-style prongs).
    if (o.crowned && ctx.detail >= 0.32 && r1 > H * 0.0022) {
      const prongs = rng.int(2, 4), pL = L * rng.range(0.22, 0.36)
      for (let k = 0; k < prongs; k++) {
        const s = prongs > 1 ? (k / (prongs - 1) * 2 - 1) : 0
        const pd = norm(add(mul(endDir, 0.9), add(mul(endF.x, s * 0.52), mul(endF.z, rng.range(-0.22, 0.22)))))
        const tipPts = [mad(end, endDir, -r1 * 0.45), mad(end, pd, pL * 0.55), mad(mad(end, pd, pL), [0, 1, 0], pL * 0.25)]
        tube(m, tipPts, {
          keepRoot: true, sides: 4, flat: 0.45, cap: 'point',
          radius: t => r1 * 0.72 * (1 - t * 0.82),
          paint: t => m.root(o.rootP, [0, 1, 0], true).bind(0.72 + t * 0.14, 0.1).flex(H * 0.1, 0.88 + t * 0.12, o.phase + k * 0.04)
            .skin(0.88, 0.86, 0.24).ink(flameColor(pal, 0.88 + t * 0.12)).glow(pal.glow2, (0.78 + 0.22 * t) * ctx.lit),
        })
      }
    }
    return
  }

  // Fork predominantly along the wide palmate plane of the flattened blade!
  const kids = rng.chance(o.split3 * (level === 0 ? 1.15 : 0.72)) ? 3 : 2
  const twistNext = rng.range(-0.65, 0.65)
  const splitPlane = norm(rotate(endF.x, endDir, twistNext * 0.35))
  const splitNorm = cross(splitPlane, endDir)
  for (let i = 0; i < kids; i++) {
    const s = kids > 1 ? (i / (kids - 1) * 2 - 1) : 0
    const fanAng = s * mix(0.28, 0.56, o.spread) * rng.range(0.84, 1.16)
    const zJitter = rng.range(-0.18, 0.18) * o.spread
    const cd = norm(add(mul(endDir, Math.cos(fanAng)), add(mul(splitPlane, Math.sin(fanAng)), mul(splitNorm, zJitter))))
    const childStart = add(mad(end, endDir, -r1 * 0.52), mul(endF.x, s * r1 * 0.46))
    const asymL = i === 0 ? rng.range(0.76, 0.92) : rng.range(0.64, 0.84)
    flameFork(ctx, m, childStart, cd, L * asymL, r1 * rng.range(0.76, 0.92), level + 1, {
      ...o, t0: t1, bladeX: norm(rotate(splitPlane, cd, rng.range(-0.45, 0.45))),
      phase: o.phase + (i + 1) * 0.055, from: o.phase,
    })
  }
}

/**
 * Huskrider: builds a dead, dry, cracked alien seed-husk or botanical shell (strictly plant, never animal)
 * using implicit geometry so walls have real thickness, cracks, and cavities.
 * Returns { exits: [{ p, dir, r }], pull(p), R }.
 */
export function deadHusk(ctx, m, kind, H) {
  const { rng, pal } = ctx, o = rng.range(0, 99), R = H * rng.range(0.24, 0.34), yaw = rng.range(0, TAU)
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const rotY = p => [p[0] * cy - p[2] * sy, p[1], p[0] * sy + p[2] * cy]
  const invY = (x, y, z) => [x * cy + z * sy, y, -x * sy + z * cy]
  let sdf, minB, maxB, exits = [], crackCenters = []

  if (kind === 'splitpod') {
    // Curved ribbed woody seed-pod lying on its side, split wide open down its upper seam.
    const L = R * 1.85, W = R * 0.78, T = R * 0.72
    const wall = R * 0.13
    sdf = (X, Y, Z) => {
      const [x, y, z] = invY(X, Y, Z)
      const curveZ = z - 0.22 * R * Math.cos(clamp(x / L, -1, 1) * Math.PI * 0.5)
      const q = Math.hypot(x / L, (y - T * 0.72) / T, curveZ / W)
      const a = Math.atan2(y - T * 0.72, curveZ)
      const rib = 0.055 * Math.sin(a * 9 + x / R * 1.4) + 0.035 * fbm(x / R * 4 + o, y / R * 4, z / R * 4, 3)
      const outer = (q - 1 + rib) * W
      const shell = Math.abs(outer + wall * 0.5) - wall * 0.5
      // Jagged longitudinal wedge opening along the top crest.
      const jag = 0.08 * R * Math.sin(x / R * 6 + o) + 0.04 * R * Math.cos(x / R * 13)
      const openWedge = (y - T * 0.65) - Math.abs(curveZ - jag) * 1.15 - R * 0.05
      const endCut = Math.abs(x) - L * 0.88
      const splitCut = smin(openWedge, -endCut, R * 0.08)
      return smax(shell, splitCut, R * 0.04)
    }
    minB = [-L * 1.25, 0, -L * 1.25]; maxB = [L * 1.25, T * 1.9, L * 1.25]
    for (let i = 0; i < 6; i++) {
      const u = mix(-0.68, 0.68, i / 5) + rng.range(-0.06, 0.06)
      const x = u * L, cz = 0.22 * R * Math.cos(clamp(u, -1, 1) * Math.PI * 0.5) + rng.range(-0.14, 0.14) * W
      const p = rotY([x, T * 0.75, cz])
      exits.push({ p, dir: norm(rotY([u * 0.35, 1, rng.range(-0.35, 0.35)])), r: R * 0.14 })
      crackCenters.push(p)
    }
  } else if (kind === 'crackednut') {
    // Pentagonal fluted alien nut-shell with thick walls and burst eruption pores.
    const sides = rng.int(5, 7), cY = R * 0.78, wall = R * 0.15
    const holes = Array.from({ length: rng.int(3, 5) }, (_, i) => {
      const a = i * GOLDEN + 0.4, el = mix(0.42, 0.92, i / 4)
      const d = norm([Math.cos(a) * Math.sqrt(1 - el * el), el, Math.sin(a) * Math.sqrt(1 - el * el)])
      return { c: [d[0] * R * 0.92, cY + d[1] * R * 0.92, d[2] * R * 0.92], r: R * rng.range(0.24, 0.34), d }
    })
    sdf = (x, y, z) => {
      const dx = x, dy = (y - cY) / 0.92, dz = z, a = Math.atan2(dz, dx)
      const ridge = 0.12 * Math.cos(a * sides + dy / R * 0.6) * (1 - Math.abs(dy / R) * 0.4)
      const rough = 0.045 * fbm(x / R * 4.5 + o, y / R * 4.5, z / R * 4.5, 3)
      const outer = Math.hypot(dx, dy, dz) - R * (1 + ridge + rough)
      let d = Math.abs(outer + wall * 0.5) - wall * 0.5
      for (const h of holes) d = smax(d, h.r - Math.hypot(x - h.c[0], y - h.c[1], z - h.c[2]), R * 0.05)
      return d
    }
    minB = [-R * 1.25, 0, -R * 1.25]; maxB = [R * 1.25, cY + R * 1.25, R * 1.25]
    for (const h of holes) { exits.push({ p: mad(h.c, h.d, -R * 0.16), dir: h.d, r: h.r * 0.5 }); crackCenters.push(h.c) }
  } else if (kind === 'spiralcase') {
    // Coiled helical botanical seed-case (like a giant fallen screw-bean) with an open dorsal split.
    const balls = []
    for (let i = 0; i < 16; i++) {
      const t = i / 15, a = yaw + t * 5.2, q = R * mix(0.25, 1.15, t), rad = R * mix(0.22, 0.52, t)
      balls.push({ p: [Math.cos(a) * q, rad * 0.72 + t * R * 0.35, Math.sin(a) * q], r: rad, s: [1, 0.85, 1] })
    }
    const b = blob(balls, 0.55, (d, x, y, z) => d + R * 0.045 * Math.sin(Math.atan2(z, x) * 18 + y / R * 9) + R * 0.03 * fbm(x / R * 5 + o, y / R * 5, z / R * 5, 3))
    sdf = b.f; minB = b.min.map((v, i) => i === 1 ? 0 : v - R * 0.12); maxB = b.max.map(v => v + R * 0.12)
    for (let i = 3; i < 15; i += 2) {
      const q = balls[i], p = [q.p[0], q.p[1] + q.r * 0.65, q.p[2]]
      exits.push({ p, dir: norm([q.p[0] * 0.35, 1, q.p[2] * 0.35]), r: q.r * 0.32 })
      crackCenters.push(p)
    }
  } else {
    // 'buriedurn': half-buried tilted woody seed-capsule / giant cracked acorn urn gaping upward.
    const tilt = rng.range(0.18, 0.42), ct = Math.cos(tilt), st = Math.sin(tilt), wall = R * 0.15, urnH = R * 1.45
    sdf = (X, Y, Z) => {
      const [rx, ry, rz] = invY(X, Y, Z)
      const x = rx * ct - (ry - R * 0.4) * st, y = rx * st + (ry - R * 0.4) * ct, z = rz
      const t = clamp((y + R * 0.4) / urnH), profR = R * (0.65 + 0.48 * Math.max(0, Math.sin(t * Math.PI * 0.82)) ** 0.7)
      const a = Math.atan2(z, x), ribs = 0.08 * Math.cos(a * 11) + 0.04 * fbm(x / R * 4 + o, y / R * 4, z / R * 4, 3)
      const body = Math.hypot(x, z) - profR * (1 + ribs)
      const shell = Math.abs(body + wall * 0.5) - wall * 0.5
      const jagRim = urnH * 0.72 + R * 0.14 * Math.sin(a * 5 + o) + R * 0.08 * Math.cos(a * 9)
      return smax(shell, y - jagRim, R * 0.06)
    }
    minB = [-R * 1.45, 0, -R * 1.45]; maxB = [R * 1.45, urnH * 1.25, R * 1.45]
    for (let i = 0; i < 6; i++) {
      const a = i * GOLDEN, q = Math.sqrt((i + 0.3) / 6) * R * 0.52
      const p = rotY([Math.cos(a) * q * ct + R * 0.35 * st, R * 0.55 + Math.cos(a) * q * st, Math.sin(a) * q])
      exits.push({ p, dir: norm(rotY([Math.cos(a) * 0.35 + st * 0.6, ct, Math.sin(a) * 0.35])), r: R * 0.15 })
      crackCenters.push(p)
    }
  }

  const maxSpan = Math.max(maxB[0] - minB[0], maxB[1] - minB[1], maxB[2] - minB[2])
  const cell = maxSpan / (ctx.detail > 0.6 ? 42 : ctx.detail > 0.3 ? 28 : 19)
  implicit(m.at(), {
    min: minB, max: maxB, cell,
    near: (x, y, z, rad) => sdf(x, y, z) < rad * 2.2 ? (X, Y, Z) => Math.max(sdf(X, Y, Z), -Y) : null,
    write(x, y, z, nx, ny) {
      const n = fbm(x / R * 5 + o, y / R * 5, z / R * 5, 3)
      const ash = 0.09 + 0.11 * clamp(n + 0.5) + 0.04 * clamp(ny)
      const wood = mixCol([ash * 1.15, ash * 0.96, ash * 0.8], pal.base, 0.22)
      let nearCrack = 0
      for (const c of crackCenters) nearCrack = Math.max(nearCrack, smooth(R * 0.42, R * 0.06, Math.hypot(x - c[0], y - c[1], z - c[2])))
      m.root([x, Math.min(y, R * 0.3), z], [0, 1, 0], false).bind(0, 0).flex(0)
        .skin(0.05, 0.14)
        .ink(wood, clamp((0.45 + 0.55 * smooth(-0.7, 0.7, ny)) * ctx.ground([x, y, z]), 0.2, 1))
        .glow(pal.glow, nearCrack ** 2 * 0.32 * ctx.lit)
    },
  })

  const eps = R * 0.025
  const pull = p => {
    let q = p
    for (let i = 0; i < 4; i++) {
      const d = sdf(q[0], q[1], q[2])
      const n = norm([sdf(q[0] + eps, q[1], q[2]) - sdf(q[0] - eps, q[1], q[2]), sdf(q[0], q[1] + eps, q[2]) - sdf(q[0], q[1] - eps, q[2]), sdf(q[0], q[1], q[2] + eps) - sdf(q[0], q[1], q[2] - eps)])
      q = mad(q, n, -d * 0.85)
      if (i === 3) return { p: [q[0], Math.max(0.008, q[1]), q[2]], n }
    }
  }
  return { exits, pull, R }
}

/**
 * Huskrider: one erupting cordyceps fruiting stalk — either a perithecia-studded fertile club or a forked antler.
 */
export function cordycepsFruit(ctx, m, start, dir, L, r0, kind, { phase = 0, wander = 0.45, curl = 0.5 } = {}) {
  const { rng, pal, height: H } = ctx
  // Eruption collar where the fungal stalk bursts through the dead seed-husk.
  m.at().root(start, dir, true); m.held = true
  turned(m, mad(start, dir, -r0 * 0.4), dir, r0 * 1.45, [[1.35, 0], [1.15, 0.45], [0.78, 0.95], [0.55, 1.35]], {
    sides: ctx.sides(9),
    section: a => 1 + 0.16 * Math.sin(a * 5 + phase * 18),
    paint: v => m.bind(0.06, phase).flex(0, 0, phase).skin(0.55, 0.65).ink(pal.stemAt(0.2 + v * 0.4), 0.7 + 0.3 * v).glow(pal.glow, (1 - v * 0.5) * 0.35 * ctx.lit),
  })
  m.held = false

  const growPath = (p0, d0, len0, steps, wAmt) => {
    const pts = [], q = rng.range(0, TAU)
    let p = p0, d = norm([d0[0], Math.max(0.15, d0[1]), d0[2]])
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      pts.push(p)
      const drift = [Math.cos(q + t * 4.2) * wAmt * 0.25, 0.35, Math.sin(q + t * 4.2) * wAmt * 0.25]
      d = steer(d, norm(add(d, drift)), 1.6 / steps)
      if (t > 0.7) d = norm(add(d, [Math.cos(q) * curl * 0.32 / steps, 0.1 / steps, Math.sin(q) * curl * 0.32 / steps]))
      p = mad(p, d, len0 / steps)
    }
    return pts
  }

  if (kind === 'club') {
    const N = ctx.k(18, 8), pts = growPath(start, dir, L, N, wander), fs = frames(pts)
    const clubStart = rng.range(0.46, 0.62), swell = rng.range(1.65, 2.5)
    const radAt = t => {
      const head = smooth(clubStart, clubStart + 0.16, t) * Math.max(0, Math.sin(Math.PI * clamp((t - clubStart + 0.08) / (1.08 - clubStart)))) ** 0.55
      return r0 * (mix(1.05, 0.68, clamp(t / clubStart)) * (1 - head * 0.35) + head * swell)
    }
    m.at()
    tube(m, fs, {
      keepRoot: true, sides: ctx.sides(12), cap: 'round',
      radius: radAt,
      section: (a, t) => 1 + 0.08 * Math.sin(a * 6 + t * 12) * smooth(0.1, 0.5, t),
      paint: (t, a, wp) => {
        const fert = smooth(clubStart, clubStart + 0.18, t)
        const c = mixCol(pal.stemAt(clamp(0.15 + t * 0.8)), pal.discAt(clamp(0.25 + t * 0.7)), fert)
        m.root(start, dir, true).bind(0.1 + t * 0.65, phase).flex(L * 0.15, t, phase)
          .skin(0.45 + fert * 0.3, 0.72 + fert * 0.2, fert * 0.2)
          .ink(ctx.mark(c, wp, t), 0.6 + 0.4 * t)
          .glow(pal.glow, clamp(fert * 0.42 + smooth(0.85, 1, t) * 0.35) * ctx.lit)
      },
    })
    // Signature perithecia pustule beads studding the swollen fertile club head.
    const count = ctx.count(Math.round(36 * (L / H + 0.45)))
    m.at().root(start, dir, true); m.held = true
    for (let i = 0; i < count; i++) {
      const t = mix(clubStart + 0.06, 0.96, (i + 0.5) / count)
      const fi = Math.min(fs.length - 1, Math.round(t * (fs.length - 1))), f = fs[fi]
      const a = i * GOLDEN, out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
      const rr = radAt(t), p = mad(f.o, out, rr * 0.88), s = rr * rng.range(0.16, 0.26)
      turned(m, p, norm(add(out, mul(f.y, 0.25))), s, PROFILES.bead, {
        sides: ctx.sides(5),
        paint: v => m.bind(0.1 + t * 0.65, phase).flex(L * 0.15, t, phase + i * 0.03)
          .skin(0.75, 0.9, 0.25).ink(pal.nubAt(0.3 + v * 0.7), 0.55 + 0.45 * v)
          .glow(i % 3 ? pal.glow2 : pal.glow, (0.35 + v * 0.62) * ctx.lit),
      })
    }
    m.held = false
  } else {
    // 'antler': sinuous curving stalk splitting 2-3 tiers into flattened ribbed glowing antlers.
    const branch = (p0, d0, l0, rad, lvl, t0, ph) => {
      const N = ctx.k(lvl === 0 ? 12 : 8, 5), pts = growPath(p0, d0, l0, N, wander * (1 + lvl * 0.3))
      const t1 = Math.min(1, t0 + (lvl === 2 ? 1 - t0 : 0.38))
      m.at()
      tube(m, pts, {
        keepRoot: true, sides: ctx.sides(lvl === 0 ? 10 : 7), cap: 'round',
        flat: lvl ? 0.62 : 0.85,
        radius: t => mix(rad, rad * (lvl === 2 ? 0.35 : 0.72), t ** 0.85) * (lvl === 2 ? 1 + 0.45 * smooth(0.82, 1, t) : 1),
        section: a => 1 + 0.1 * Math.cos(a * 4),
        paint: (t, a, wp) => {
          const T = mix(t0, t1, t), tip = smooth(0.65, 1, T)
          m.root(start, dir, true).bind(0.1 + T * 0.7, phase).flex(L * 0.18, T, ph)
            .skin(0.5 + tip * 0.35, 0.68 + tip * 0.22, tip * 0.25)
            .ink(ctx.mark(mixCol(pal.stemAt(clamp(0.2 + T * 0.75)), pal.tip, tip * 0.65), wp, T), 0.62 + 0.38 * T)
            .glow(tip > 0.5 ? pal.glow2 : pal.glow, clamp(tip ** 1.6 * 0.92 + 0.12) * ctx.lit)
        },
      })
      if (lvl >= 2) return
      const end = pts[N], ed = norm(sub(pts[N], pts[N - 1])), bx = perp(ed), bz = cross(ed, bx)
      const forks = lvl === 0 ? rng.int(2, 3) : 2, baseA = rng.range(0, TAU)
      for (let k = 0; k < forks; k++) {
        const a = baseA + k / forks * TAU + rng.range(-0.3, 0.3), sp = rng.range(0.45, 0.85)
        const cd = norm(add(ed, add(mul(bx, Math.cos(a) * sp), mul(bz, Math.sin(a) * sp))))
        branch(mad(end, ed, -rad * 0.4), cd, l0 * rng.range(0.58, 0.78), rad * 0.7, lvl + 1, t1, ph + (k + 1) * 0.08)
      }
    }
    branch(start, dir, L * 0.56, r0, 0, 0, phase)
  }
}

/**
 * Cupmaw: one thick double-walled elf-cup / bird's nest goblet with fringed eyelash rim,
 * glowing pool or tethered pearlescent peridiole eggs, and frozen ballistic splashes leaping over the rim.
 */
export function cupBowl(ctx, m, f, R, { depth = 0.85, lip = 0.085, stalk = 0.18, bell = 0.72, lobes = 0, split = 0, fill = 'both', fringe = 32, splash = 0.75, bindFlex = 0.18, phase = 0 } = {}) {
  const { pal, rng, height: H } = ctx, seed = rng.range(0, 99), splitA = rng.range(0, TAU)
  const wall = Math.max(0.065, lip * 0.95), floorH = Math.max(0.14 * depth, 0.1)
  const outerR = s => mix(stalk, 1.0, s ** bell), outerH = s => depth * (s ** 0.76)
  const outerHAtR = r => outerH(clamp((r - stalk) / Math.max(0.05, 1 - stalk)) ** (1 / bell))

  // Build counter-clockwise closed profile (outer -> rounded lip -> inner basin) for outward solid normals.
  const A = ctx.k(11, 6), B = ctx.k(8, 5), C = ctx.k(11, 6), prof = []
  for (let i = 0; i < A; i++) { const s = i / A; prof.push({ r: outerR(s), h: outerH(s), s, zone: 0 }) }
  for (let i = 0; i <= B; i++) {
    const a = -Math.PI / 2 + i / B * (Math.PI * 1.35)
    prof.push({ r: 1 + Math.cos(a) * lip, h: depth + lip + Math.sin(a) * lip, s: 1, zone: 1, z: i / B })
  }
  const rIn0 = 1 + Math.cos(Math.PI * 0.85) * lip, hIn0 = depth + lip + Math.sin(Math.PI * 0.85) * lip
  for (let i = 1; i <= C; i++) {
    const s = i / C, r = rIn0 * (1 - s)
    const hRaw = mix(floorH, hIn0, (1 - s) ** 1.35)
    prof.push({ r, h: Math.max(hRaw, outerHAtR(r) + wall * (1 - s * 0.35)), s: 1 - s, zone: 2 })
  }

  const warp = (r, h, s, a) => {
    const lobe = lobes ? 1 + 0.11 * s * s * Math.cos(a * lobes + seed) : 1
    const cleft = split ? 1 - split * 0.48 * smooth(0.15, 0.85, s) * Math.exp(-(wrapPi(a - splitA) ** 2) * 3.8) : 1
    const wave = 0.045 * s ** 2 * Math.sin(a * 4 + seed)
    return [r * lobe, floorH + (h - floorH) * cleft + wave * cleft]
  }
  const ribs = rng.int(16, 28)
  m.at(f, R).bind(bindFlex, phase)
  surface(m, ctx.k(52, 20), prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const rib = q.zone === 0 ? 0.025 * Math.abs(Math.cos(a * ribs / 2)) * Math.sin(Math.PI * q.s) : 0
    const [r, h] = warp(q.r * (1 + rib), q.h, q.s, a)
    return [Math.cos(a) * r, h, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
      const rib = Math.abs(Math.cos(a * ribs / 2)), n = fbm(p[0] * 2.5 + seed, p[1] * 2.5, p[2] * 2.5, 2)
      let c, ao = 1, g = 0, soft = 0.45, gloss = 0.45
      if (q.zone === 0) {
        c = scaleCol(pal.backAt(clamp(0.15 + q.s * 0.72 + n * 0.2)), 0.76 + 0.28 * rib)
        ao = 0.58 + 0.42 * q.s; soft = 0.38; gloss = 0.35
      } else if (q.zone === 1) {
        c = pal.discAt(clamp(0.8 + n * 0.2)); soft = 0.7; gloss = 0.75; g = 0.32
      } else {
        c = pal.discAt(clamp(q.s * 0.92 + n * 0.18)); ao = 0.55 + 0.45 * smooth(0, 0.75, q.s)
        soft = 0.72; gloss = 0.88; g = (1 - q.s) ** 1.6 * 0.72
      }
      m.flex(0.05, 0, phase).skin(soft, gloss, q.zone === 2 ? 0.18 : 0) // beats in step with the lashes and eggs it carries, no seam
        .ink(ctx.mark(c, m.world(p), 0.6), ao).glow(pal.glow, g * ctx.lit)
    },
  })

  // Fringed eyelash rim circling the cup lip (Cookeina-style curved cilia).
  const fCount = ctx.count(fringe)
  const outTilt = rng.range(0.15, 0.75), lashLen = rng.range(0.18, 0.38)
  for (let i = 0; i < fCount; i++) {
    const a = i / fCount * TAU + rng.range(-0.04, 0.04)
    const [r, h] = warp(1 + lip * 0.25, depth + lip * 1.85, 1, a)
    const p = [Math.cos(a) * r, h - lip * 0.2, Math.sin(a) * r]
    const d = norm([Math.cos(a) * outTilt, 1, Math.sin(a) * outTilt])
    const L = lashLen * rng.range(0.68, 1.25), w = 0.024
    const ratio = L / w, bOut = L * rng.range(-0.18, 0.26)
    turned(m, p, d, w, [[1, 0], [0.74, ratio * 0.32], [0.38, ratio * 0.7], [0, ratio]], {
      sides: 4,
      bend: v => [Math.cos(a) * bOut * v * v, 0, Math.sin(a) * bOut * v * v],
      paint: v => m.flex(L * 0.45, v, a / TAU).skin(0.75, 0.65).ink(pal.threadAt(0.2 + v * 0.8), 0.65 + 0.35 * v).glow(pal.glow2, v ** 1.6 * 0.82 * ctx.lit),
    })
  }

  // Interior glowing pool.
  const poolY = mix(floorH, Math.max(floorH + 0.08, depth * 0.85), 0.56)
  const poolR = clamp(rIn0 * Math.max(0, (poolY - floorH) / Math.max(0.05, hIn0 - floorH)) ** 0.74, 0.2, rIn0 * 0.92)
  if (fill === 'pool' || fill === 'both') {
    surface(m, ctx.k(30, 14), ctx.k(9, 4), (u, v) => {
      const a = u * TAU, q = v * poolR
      const [wr] = warp(q, poolY, v * 0.8, a)
      const ripple = 0.018 * Math.sin(v * 14 + seed) * (1 - v * 0.5) + 0.045 * v ** 5
      return [Math.cos(a) * wr, poolY + ripple, Math.sin(a) * wr]
    }, {
      loop: true, thin: true,
      paint: (u, v) => {
        const ring = 0.5 + 0.5 * Math.sin(v * 14 + seed)
        m.flex(0.03, v * 0.4, u).skin(0.92, 1.0, 0.38)
          .ink(mixCol(pal.throat, pal.tip, 0.35 + ring * 0.35))
          .glow(mixCol(pal.glow, pal.glow2, ring * 0.55), (0.62 + 0.32 * (1 - v * 0.4)) * ctx.lit)
      },
    })
  }

  // Bird's nest peridiole eggs tethered inside the bowl.
  if (fill === 'eggs' || fill === 'both') {
    const eCount = rng.int(3, 7), eggR = mix(0.2, 0.13, (eCount - 3) / 4)
    for (let i = 0; i < eCount; i++) {
      const a = i * GOLDEN + seed, q = i === 0 ? 0.08 : Math.sqrt((i + 0.3) / eCount) * poolR * 0.65
      const ex = Math.cos(a) * q, ez = Math.sin(a) * q, ey = (fill === 'both' ? poolY : floorH + eggR * 0.68) + rng.range(-0.03, 0.06)
      // Glossy flattened pearlescent egg (y increases with v so outward solid normals).
      surface(m, ctx.k(16, 8), ctx.k(10, 5), (u, v) => {
        const ang = u * TAU, b = v * Math.PI
        return [ex + Math.cos(ang) * Math.sin(b) * eggR, ey - Math.cos(b) * eggR * 0.64, ez + Math.sin(ang) * Math.sin(b) * eggR]
      }, {
        loop: true,
        paint: (u, v) => {
          const seam = smooth(0.4, 0.6, Math.abs(v - 0.5) * 2)
          m.flex(0.04, 0.4, i / eCount).skin(0.55, 0.98, 0.55)
            .ink(pal.nubAt(clamp(0.35 + v * 0.6)), 0.7 + 0.3 * v)
            .glow(pal.glow2, (0.35 + (1 - seam) * 0.55) * ctx.lit)
        },
      })
      // Coiled luminous funiculus tether to floor.
      const cordPts = Array.from({ length: 8 }, (_, j) => {
        const t = j / 7, ca = a + t * 5
        return [mix(0, ex, t) + Math.cos(ca) * 0.04 * Math.sin(t * Math.PI), mix(floorH, ey - eggR * 0.3, t), mix(0, ez, t) + Math.sin(ca) * 0.04 * Math.sin(t * Math.PI)]
      })
      tube(m, cordPts, {
        keepRoot: true, sides: 4, cap: 'none', radius: () => 0.015,
        paint: t => m.flex(0.04, t * 0.3, i / eCount).skin(0.8, 0.8).ink(pal.threadAt(t)).glow(pal.glow, 0.65 * ctx.lit),
      })
    }
  }

  // Dynamic splashing arcs, droplets and launching egg leaping out over the rim!
  const arcs = Math.round(splash * rng.range(3, 7))
  for (let i = 0; i < arcs; i++) {
    const a = split ? splitA + rng.range(-0.65, 0.65) : i / Math.max(1, arcs) * TAU + rng.range(-0.35, 0.35)
    const reach = rng.range(1.22, 1.62), peak = depth + lip * 2 + rng.range(0.38, 0.82)
    // Out of the pool, or with no pool off the floor of the cup among the eggs: never out of the air inside it.
    const wet = fill === 'pool' || fill === 'both', p0 = [Math.cos(a) * (wet ? poolR * 0.55 : 0.12), wet ? poolY : floorH - 0.01, Math.sin(a) * (wet ? poolR * 0.55 : 0.12)]
    const p1 = [Math.cos(a) * 0.96, peak, Math.sin(a) * 0.96]
    const p2 = [Math.cos(a) * reach, depth * rng.range(0.35, 0.85), Math.sin(a) * reach]
    const raw = curve([p0, p1, p2], ctx.k(12, 6))
    // Clip trajectory safely above ground in world space.
    const pts = []
    for (const pt of raw) { if (m.world(pt)[1] > 0.035 * H) pts.push(pt); else break }
    if (pts.length < 3) continue
    tube(m, pts, {
      keepRoot: true, sides: ctx.sides(5), cap: 'point',
      radius: t => 0.032 * (1.25 - t * 0.85) * (1 + 0.25 * Math.sin(t * 22)),
      paint: t => m.flex(0.18, t, a / TAU).skin(0.88, 1.0, 0.35)
        .ink(pal.tip).glow(mixCol(pal.glow, pal.glow2, t), (0.55 + 0.42 * t) * ctx.lit),
    })
    // Droplets strung off the splash tip, each from the tail of the one before, or a peridiole egg held on it as it leaves.
    const end = pts[pts.length - 1], dir = norm(sub(end, pts[pts.length - 2]))
    const launchEgg = (fill === 'eggs' || fill === 'both') && i === 0
    if (launchEgg && m.world(mad(end, dir, 0.14))[1] > 0.05 * H) {
      const ep = mad(end, dir, -0.03)
      turned(m, ep, dir, 0.095, PROFILES.ball, {
        sides: ctx.sides(8),
        paint: v => m.flex(0.18, 1, a / TAU).skin(0.6, 1.0, 0.55).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit), // swings as the tip it sits on
      })
    } else for (let k = 1, at = 0.01; k <= 2; k++) {
      const ds = 0.042 * (1.15 - k * 0.25), dp = mad(end, dir, at); at += ds * 3.5
      if (m.world(dp)[1] <= 0.03 * H) break
      turned(m, dp, dir, ds, PROFILES.drop, {
        sides: ctx.sides(6),
        paint: () => m.flex(0.18, 1, a / TAU).skin(0.9, 1.0, 0.35).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit),
      })
    }
  }
  m.at()
}

/**
 * Inkveil: a tall bell dissolving upward from a jagged rim into wet black ink,
 * glowing inner gills, hanging gothic lacework and black-and-luminous dripping curtains.
 */
export function inkBell(ctx, m, top, bellH, R, { up = [0, 1, 0], ribs = 22, melt = 0.55, scroll = 0.2, scales = 24, bindFlex = 0.55, phase = 0, puddle = true } = {}) {
  const { pal, rng, height: H } = ctx, f = frame(top, up, [1, 0, 0]), seed = rng.range(0, 99)
  const rCount = Math.max(12, Math.round(ribs)), tatters = rng.int(7, 13)
  const inkBlack = scaleCol(pal.base, 0.08)

  // Jagged melting margin height fraction per angle a (0.48..1.0).
  const meltAt = a => {
    const w = Math.sin(a * tatters + seed) * 0.11 + Math.sin(a * (tatters * 2 + 1) - seed * 1.6) * 0.065 + Math.cos(a * (tatters * 3 - 1) + seed * 2.1) * 0.035
    return clamp(1 - melt * (0.36 + 0.64 * clamp(0.5 + w * 2.4)), 0.46, 1.0)
  }
  const prof = (a, s) => {
    const q = clamp(s)
    const flare = scroll * smooth(0.58, 1, q) ** 1.6
    const r = R * (Math.sin(q * Math.PI * 0.52) ** 0.72 * (0.28 + 0.72 * q ** 0.55) + flare * 0.55) * (1 + 0.042 * Math.abs(Math.cos(a * rCount / 2)) * smooth(0.18, 0.85, q))
    const y = -bellH * (q ** 1.15 - flare * 0.24)
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  const toW = p => [
    f.o[0] + f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2],
    f.o[1] + f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2],
    f.o[2] + f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2],
  ]

  m.at(f, 1).bind(bindFlex, phase)
  // Outer dissolving bell wall (thin: true so ragged dissolving rim is crisp from both sides).
  const nu = ctx.k(Math.max(56, rCount * 3), 24), nv = ctx.k(24, 10)
  surface(m, nu, nv, (u, v) => prof(u * TAU, v * meltAt(u * TAU)), {
    loop: true, thin: true, flip: true,
    paint: (u, v, p) => {
      const a = u * TAU, s = v * meltAt(a), edge = 1 - v
      const pleat = Math.abs(Math.cos(a * rCount / 2))
      const tide = 0.26 + 0.24 * melt + 0.14 * fbm(Math.cos(a) * 2.8 + seed, s * 4.5, Math.sin(a) * 2.8, 3) + 0.08 * pleat
      const inked = smooth(tide, tide * 0.32, edge)
      const rimGlow = smooth(0.14, 0, edge)
      const veinGlow = pleat ** 12 * smooth(0.45, 0.06, edge)
      const pale = mixCol(pal.discAt(clamp(0.68 + (1 - s) * 0.28)), pal.rim, 0.45)
      const c = mixCol(scaleCol(pale, 0.78 + 0.22 * pleat), inkBlack, inked)
      m.root([0, 0, 0], [0, 1, 0], true).bind(bindFlex, phase).flex(bellH * 0.05, v, phase + 0.1 * Math.sin(a)) // ripples round, with no seam
        .skin(mix(0.45, 0.15, inked), mix(0.32, 0.98, inked), inked * 0.34)
        .ink(ctx.mark(c, m.world(p), s), 0.62 + 0.38 * (1 - s * 0.4))
        .glow(rimGlow > 0.45 ? pal.glow2 : pal.glow, clamp(rimGlow * 0.92 + veinGlow * 0.65) * ctx.lit)
    },
  })

  // Shaggy upturned fibrous scales on the intact pale crown.
  const sCount = ctx.count(scales)
  for (let i = 0; i < sCount; i++) {
    const q = Math.sqrt((i + 0.3) / Math.max(1, sCount)) * 0.44, a = i * GOLDEN + seed
    const p = prof(a, q), out = norm([Math.cos(a) * 0.85, -0.35 + q * 0.7, Math.sin(a) * 0.85])
    const sz = R * mix(0.085, 0.05, q / 0.44) * rng.range(0.75, 1.25)
    turned(m, p, out, sz, [[0.9, 0], [0.95, 1.0], [0.5, 2.2], [0, 2.9]], {
      sides: 4, section: t => 0.35 + 0.65 * Math.abs(Math.cos(t)),
      bend: v => [Math.cos(a) * sz * 0.9 * v * v, sz * 1.1 * v * v, Math.sin(a) * sz * 0.9 * v * v],
      paint: v => m.flex(bellH * 0.03, 0.1, a / TAU).skin(0.4, 0.35).ink(pal.backAt(clamp(0.45 + v * 0.45)), 0.7 + 0.3 * v).glow(),
    })
  }

  // Liquefying radial inner gill plates tucked inside the bell.
  const gCount = Math.min(28, Math.max(10, Math.round(rCount * 0.75)))
  for (let i = 0; i < gCount; i++) {
    const a = i / gCount * TAU, mLim = meltAt(a), ca = Math.cos(a), sa = Math.sin(a)
    surface(m, 2, ctx.k(9, 4), (u, v) => {
      const s = mix(0.18, mLim * 0.98, v), outer = prof(a, s)
      const rad = Math.hypot(outer[0], outer[2]), inR = rad * (1 - 0.36 * Math.max(0, Math.sin(Math.PI * v)) ** 0.7)
      const r = mix(inR, rad * 0.97, u)
      return [ca * r, outer[1], sa * r]
    }, {
      thin: true,
      paint: (u, v) => {
        const edge = (1 - u) * smooth(0.45, 1, v)
        m.flex(bellH * 0.04, v, a / TAU).skin(0.22, 0.92, 0.25)
          .ink(mixCol(inkBlack, pal.discAt(0.5), (1 - v) * 0.35), 0.55 + 0.45 * (1 - u))
          .glow(pal.glow, clamp(edge * 0.85 + smooth(0.88, 1, v) * 0.7) * ctx.lit)
      },
    })
  }

  // Sample rim points in world space for gothic lacework and black-and-glowing drip curtains.
  m.at()
  const rimPts = [], laceN = Math.max(12, Math.round(tatters * 2))
  for (let i = 0; i < laceN; i++) {
    const a = i / laceN * TAU, mV = meltAt(a)
    rimPts.push({ a, mV, p: toW(prof(a, mV)) })
  }

  // Crisscrossing gothic ink-lace catenaries bridging the dissolving tatters.
  const laceR = Math.max(R * 0.011, H * 0.0022)
  for (let i = 0; i < laceN; i++) {
    const A = rimPts[i], B = rimPts[(i + 1) % laceN]
    const span = dist(A.p, B.p), sag = Math.min(span * rng.range(0.55, 1.35), Math.min(A.p[1], B.p[1]) * 0.7)
    const mid = lerp(A.p, B.p, 0.5)
    const pts = curve([A.p, [mix(A.p[0], mid[0], 0.5), Math.max(0.025 * H, mix(A.p[1], mid[1], 0.5) - sag * 0.65), mix(A.p[2], mid[2], 0.5)], [mid[0], Math.max(0.025 * H, mid[1] - sag), mid[2]], [mix(mid[0], B.p[0], 0.5), Math.max(0.025 * H, mix(mid[1], B.p[1], 0.5) - sag * 0.65), mix(mid[2], B.p[2], 0.5)], B.p], ctx.k(8, 4))
    tube(m, pts, {
      keepRoot: true, sides: 4, cap: 'none',
      radius: t => laceR * (1.2 - 0.55 * Math.sin(t * Math.PI)),
      paint: t => {
        const midGlow = Math.sin(t * Math.PI) ** 2
        m.root(top, [0, -1, 0], true).bind(bindFlex, phase).flex(bellH * 0.12, 0.35 + midGlow * 0.4, A.a / TAU)
          .skin(0.25, 0.96, 0.3).ink(inkBlack)
          .glow(i % 2 ? pal.glow : pal.glow2, (0.25 + midGlow * 0.65) * ctx.lit)
      },
    })
  }

  // Vertical black-and-glowing drip threads + detached falling drops below the rim.
  const dripN = ctx.count(Math.max(14, Math.round(rCount * 1.2)))
  const hung = new Set()
  for (let i = 0; i < dripN; i++) {
    // From a point of the rim as drawn: the margin is more jagged than its columns, so between them it is not there.
    const k = Math.round((i / dripN + rng.range(-0.08, 0.08) / TAU) * nu), col = ((k % nu) + nu) % nu
    if (hung.has(col)) continue
    hung.add(col)
    const a = col / nu * TAU, mV = meltAt(a)
    const start = toW(prof(a, mV))
    if (start[1] < 0.08 * H) continue
    const maxL = start[1] - 0.03 * H
    const L = Math.min(maxL, bellH * rng.range(0.28, 1.15) * (0.45 + melt * 0.85))
    const N = ctx.k(10, 5), w = laceR * rng.range(0.85, 1.45), glowy = i % 3 !== 0
    const pts = Array.from({ length: N + 1 }, (_, j) => {
      const t = j / N
      return [start[0] + Math.sin(t * 5 + i) * w * 1.4, Math.max(0.02 * H, start[1] - L * t), start[2] + Math.cos(t * 5 + i) * w * 1.4]
    })
    tube(m, pts, {
      keepRoot: true, sides: 5, cap: 'point',
      radius: t => w * (1.15 - t * 0.68) * (1 + 0.35 * Math.sin(t * 18 + i) ** 2),
      paint: t => m.root(f.o, f.y, true).bind(bindFlex * (1 - t * 0.4), phase).flex(L * 0.14, t, a / TAU) // hung from the bell's own pivot: it beats with the bell
        .skin(glowy ? 0.45 : 0.12, 1.0, 0.35)
        .ink(glowy ? mixCol(inkBlack, pal.tip, t * 0.45) : inkBlack)
        .glow(i % 2 ? pal.glow2 : pal.glow, (glowy ? 0.2 + t * 0.72 : t ** 3 * 0.35) * ctx.lit),
    })
    // Hanging viscous drop at the thread end, and 1-2 more strung below it, each hanging from the tail of the one above.
    let dy = pts[N][1]
    const drops = rng.int(1, 3)
    m.root(f.o, f.y, true); m.held = true
    for (let k = 0; k < drops; k++) {
      const ds = w * rng.range(2.2, 3.4) * (1 - k * 0.2)
      if (dy - ds * 3.8 < 0.015 * H) break
      const isLit = (i + k) % 2 === 0
      turned(m, [pts[N][0], dy, pts[N][2]], [0, -1, 0], ds, PROFILES.drop, {
        sides: ctx.sides(6),
        paint: v => m.bind(bindFlex * 0.5, phase).flex(L * 0.18, 1, a / TAU + k * 0.1)
          .skin(isLit ? 0.75 : 0.08, 1.0, 0.38)
          .ink(isLit ? pal.tip : inkBlack)
          .glow(isLit ? (i % 3 ? pal.glow2 : pal.glow) : pal.glow, (isLit ? 0.95 : 0.12 * v) * ctx.lit),
      })
      dy -= ds * rng.range(3.45, 3.65)
    }
    m.held = false
  }

  // Glossy black-and-luminous ink puddle ring directly on the ground under the dripping rim.
  if (puddle) {
    const pR = R * (1.12 + scroll * 0.45)
    m.at()
    surface(m, ctx.k(34, 14), ctx.k(6, 3), (u, v) => {
      const a = u * TAU, r = pR * mix(0.22, 1.0, v) * (1 + 0.14 * Math.sin(a * 5 + seed) + 0.08 * Math.cos(a * 9 - seed))
      return [top[0] + Math.cos(a) * r, 0.008 * H + 0.004 * H * Math.sin(v * Math.PI), top[2] + Math.sin(a) * r]
    }, {
      loop: true, thin: true,
      paint: (u, v) => {
        const ring = Math.exp(-((v - 0.65) ** 2) * 28)
        m.root([top[0], 0, top[2]], [0, 1, 0], false).bind(0, phase).flex(0, 1, u)
          .skin(0.15, 1.0, 0.42).ink(inkBlack, 0.9)
          .glow(pal.glow, ring * 0.78 * ctx.lit)
      },
    })
  }
}

/**
 * Ringtower: one architectural pagoda-story mushroom cap on frame `f` with stem-sleeves,
 * protruding glowing radial gills wired to `tierT` (0 bottom .. 1 top) so light climbs story by story.
 * Returns { rimAt(a) } in world space.
 */
export function storyCap(ctx, m, f, R, { stemR = 0.16, tierT = 0.5, gills = 24, upturn = 0.25, wave = 0.05, isTop = false, phase = 0 } = {}) {
  const { pal, rng } = ctx, seed = rng.range(0, 99), gCount = Math.max(10, Math.round(gills))
  const sR = clamp(stemR, 0.08, 0.34), lip = 0.042, collarH = 0.16, rimH = 0.08 + upturn * 0.14
  const topH = 0.34 + (isTop ? 0.16 : 0.06), waveN = rng.int(5, 9)

  // Counter-clockwise closed profile: lower collar -> concave gill underside -> rolled rim -> upturned pagoda roof -> upper collar/apex.
  const prof = []
  const A = ctx.k(9, 5), B = ctx.k(6, 4), C = ctx.k(11, 5)
  for (let i = 0; i < A; i++) {
    const s = i / A, r = mix(sR * 0.92, 1.0, s ** 0.72)
    const h = mix(-collarH, rimH, s ** 0.62) + 0.06 * Math.sin(s * Math.PI)
    prof.push({ r, h, s, zone: 0 })
  }
  for (let i = 0; i <= B; i++) {
    const a = -Math.PI / 2 + i / B * Math.PI
    prof.push({ r: 1 + Math.cos(a) * lip, h: rimH + lip + Math.sin(a) * lip, s: 1, zone: 1 })
  }
  const endR = isTop ? 0 : sR * 0.88
  for (let i = 1; i <= C; i++) {
    const s = i / C, r = mix(1.0, endR, s)
    const arch = mix(rimH + lip * 2, topH, s ** 1.15) - upturn * 0.16 * Math.sin(s * Math.PI)
    const floorSafe = mix(-collarH, rimH, clamp((r - sR * 0.92) / Math.max(0.1, 1 - sR * 0.92)) ** 0.62) + 0.065
    prof.push({ r, h: Math.max(arch, floorSafe), s: 1 - s, zone: 2 })
  }

  const tierBind = 0.04 + tierT * 0.9
  const warpY = (a, s) => wave * s ** 2.2 * Math.sin(a * waveN + seed)
  m.at(f, R).bind(tierBind, 0.15)
  surface(m, ctx.k(Math.max(44, gCount * 2), 20), prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const gill = q.zone === 0 ? -0.022 * Math.abs(Math.cos(a * gCount / 2)) * Math.sin(Math.PI * q.s) : 0
    const ridge = q.zone === 2 ? 0.012 * Math.abs(Math.cos(a * gCount / 2)) * Math.sin(Math.PI * q.s) : 0
    return [Math.cos(a) * q.r, q.h + gill + ridge + warpY(a, q.s), Math.sin(a) * q.r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
      const gill = Math.abs(Math.cos(a * gCount / 2)), n = fbm(p[0] * 2.5 + seed, p[1] * 2.5, p[2] * 2.5, 2)
      if (q.zone === 0) {
        // Lit underside gill-bed: constant small `along` so the whole tier ignites together in bottom-to-top waves!
        m.bind(tierBind, 0.15).flex(0.015, 0.05, u).skin(0.85, 0.72, 0.15)
          .ink(pal.discAt(clamp(0.35 + q.s * 0.55 + n * 0.15)), 0.65 + 0.35 * q.s)
          .glow(mixCol(pal.glow, pal.glow2, tierT * 0.5), clamp(0.45 + gill * 0.45) * ctx.lit)
      } else if (q.zone === 1) {
        m.bind(tierBind, 0.15).flex(0.02, 0.08, u).skin(0.65, 0.75, 0.2)
          .ink(pal.rim, 0.9).glow(pal.glow2, 0.55 * ctx.lit)
      } else {
        const ring = 0.85 + 0.15 * Math.sin(q.s * 22 + n * 4)
        m.bind(tierBind, 0.15).flex(0.015, 0.05, u).skin(0.35, 0.5, 0.1)
          .ink(ctx.mark(scaleCol(pal.backAt(clamp(0.15 + q.s * 0.7 + n * 0.2)), ring), m.world(p), tierT), 0.72 + 0.28 * (1 - q.s * 0.4))
          .glow()
      }
    },
  })

  // Protruding translucent radial gill lamellae hanging under the cap eaves.
  for (let i = 0; i < gCount; i++) {
    const a = i / gCount * TAU, ca = Math.cos(a), sa = Math.sin(a)
    surface(m, 2, ctx.k(6, 3), (u, v) => {
      const r = mix(sR * 1.02, 0.96, v), arch = mix(-collarH * 0.6, rimH, v ** 0.65) + 0.04 * Math.sin(v * Math.PI) + warpY(a, v)
      const depth = 0.085 * Math.sin(Math.PI * clamp(0.08 + v * 0.88)) ** 0.75
      return [ca * r, arch - depth * u, sa * r]
    }, {
      thin: true,
      paint: (u, v) => m.bind(tierBind, 0.15).flex(0.02, 0.05, a / TAU)
        .skin(0.92, 0.78, 0.2)
        .ink(pal.discAt(clamp(0.45 + v * 0.5)), 0.75 + 0.25 * u)
        .glow(mixCol(pal.glow, pal.glow2, tierT * 0.55), clamp(0.4 + u * 0.58) * ctx.lit),
    })
  }

  const rimAt = a => {
    const p = [Math.cos(a) * (1 + lip * 0.4), rimH + warpY(a, 1), Math.sin(a) * (1 + lip * 0.4)]
    return [
      f.o[0] + (f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2]) * R,
      f.o[1] + (f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2]) * R,
      f.o[2] + (f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2]) * R,
    ]
  }
  m.at()
  return { rimAt }
}

/**
 * Threadcity: swollen organic junction ganglion where rising mycelium cords meet and exchange pulses.
 */
export function myceliumKnot(ctx, m, p, r, { h01 = 0.5, phase = 0 } = {}) {
  const { pal } = ctx
  m.at(frame(p, [0, 1, 0]), r).bind(h01 * 0.78, 0.2)
  surface(m, ctx.k(14, 7), ctx.k(9, 5), (u, v) => {
    const a = u * TAU, b = v * Math.PI
    const bump = 1 + 0.14 * Math.sin(a * 4 + phase * 18) * Math.sin(b * 3)
    return [Math.cos(a) * Math.sin(b) * bump, -Math.cos(b) * bump * 0.88, Math.sin(a) * Math.sin(b) * bump]
  }, {
    loop: true,
    paint: (u, v) => m.flex(0, 0.2, phase).skin(0.68, 0.78, 0.2)
      .ink(pal.discAt(clamp(0.35 + v * 0.5)), 0.7 + 0.3 * v)
      .glow(pal.glow, (0.35 + 0.45 * Math.sin(v * Math.PI)) * ctx.lit),
  })
  m.at()
}

/**
 * Threadcity: translucent triangular tension-web membrane gusset tucked between 3 mycelium nodes.
 */
export function webBay(ctx, m, a, b, c, { hA = 0.4, hB = 0.4, hC = 0.6, phase = 0 } = {}) {
  const { pal } = ctx, mid = mul(add(add(a, b), c), 1 / 3)
  m.at()
  surface(m, ctx.k(6, 3), ctx.k(6, 3), (u, v) => {
    // Smooth barycentric triangle collapsed softly along v = 1 -> c with slight inward tension dip.
    const ab = lerp(a, b, u), p = lerp(ab, c, v)
    const center = 4 * u * (1 - u) * v * (1 - v)
    return lerp(p, mid, center * 0.28)
  }, {
    thin: true,
    paint: (u, v) => {
      const h = mix(mix(hA, hB, u), hC, v)
      const edge = Math.max(smooth(0.15, 0, v), smooth(0.85, 1, v), smooth(0.14, 0, Math.min(u, 1 - u)))
      const strand = Math.abs(Math.sin((u * 6 + v * 5) * Math.PI)) ** 12
      m.root(mid, [0, 1, 0], true).bind(h * 0.78, 0.2).flex(dist(a, c) * 0.03 * (1 - edge), v, phase)
        .skin(0.95, 0.55, 0.22)
        .ink(pal.discAt(clamp(0.4 + h * 0.5)), 0.85)
        .glow(pal.glow, clamp(edge * 0.42 + strand * 0.38) * ctx.lit)
    },
  })
}

/**
 * Threadcity: miniature bespoke glowing fruiting-body lamp sprouting from a mycelium node or ridge.
 * `kind`: 'bell' | 'chalice' | 'orb' | 'parasol'.
 */
export function fruitingLamp(ctx, m, p, dir, size, kind, { h01 = 0.6, phase = 0 } = {}) {
  const { pal, rng } = ctx, stalkL = size * rng.range(1.4, 2.5)
  const mid = mad(mad(p, dir, stalkL * 0.55), tangentDir(dir, rng), stalkL * 0.16)
  const top = mad(p, norm(add(dir, [0, 0.85, 0])), stalkL)
  const pts = curve([p, mid, top], ctx.k(8, 4)), tipDir = norm(sub(pts[pts.length - 1], pts[pts.length - 2]))

  m.at()
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(6), cap: 'none',
    radius: t => size * mix(0.14, 0.065, t) * (1 + 0.5 * Math.exp(-t * 14)),
    paint: t => m.root(p, dir, true).bind(h01 * 0.78, 0.2).flex(stalkL * 0.14, t * 0.5, phase)
      .skin(0.7, 0.75).ink(pal.threadAt(0.2 + t * 0.75), 0.75 + 0.25 * t).glow(pal.glow, (0.3 + t * 0.45) * ctx.lit),
  })

  const f = frame(top, tipDir)
  m.at(f, size).bind(h01 * 0.78, 0.2)
  if (kind === 'orb') {
    // Glowing inner spore heart inside a clear ribbed mini-lantern glass globe, held up on a filament from the stalk.
    tube(m, [[0, -0.12, 0], [0, 0.14, 0], [0, 0.4, 0]], { sides: 4, cap: 'none', radius: t => mix(0.07, 0.04, t), paint: t => m.flex(0.14, 0.9 * t, phase).skin(0.7, 0.75).ink(pal.threadAt(0.6 + t * 0.4)).glow(pal.glow, 0.6 * ctx.lit) })
    turned(m, [0, 0.32, 0], [0, 1, 0], 0.38, PROFILES.ball, {
      sides: ctx.sides(8),
      paint: v => m.flex(0.14, 0.9, phase).skin(0.8, 0.95).ink(pal.tip).glow(pal.glow2, (0.75 + 0.25 * v) * ctx.lit),
    })
    surface(m, ctx.k(18, 8), ctx.k(11, 5), (u, v) => {
      const a = u * TAU, b = v * Math.PI, r = Math.sin(b) * (0.85 + 0.08 * Math.cos(a * 6))
      return [Math.cos(a) * r, 0.65 - Math.cos(b) * 0.72, Math.sin(a) * r]
    }, {
      loop: true, glass: true,
      paint: (u, v) => {
        const rib = Math.abs(Math.cos(u * TAU * 3)) ** 14
        m.flex(0.14, 1, phase).skin(0.92 - rib * 0.35, 0.98, 0.35).ink(pal.discAt(0.4 + v * 0.5)).glow(pal.glow, (rib * 0.6 + smooth(0.8, 1, v) * 0.45) * ctx.lit)
      },
    })
  } else if (kind === 'chalice') {
    // Glowing miniature funnel-goblet with luminous bead inside.
    surface(m, ctx.k(20, 9), ctx.k(9, 4), (u, v) => {
      const a = u * TAU, r = (0.1 + 0.9 * v ** 0.75) * (1 + 0.08 * Math.cos(a * 7) * v)
      return [Math.cos(a) * r, v ** 1.2 * 0.92, Math.sin(a) * r]
    }, {
      loop: true, thin: true,
      paint: (u, v) => m.flex(0.16, 0.6 + v * 0.4, phase).skin(0.88, 0.85, 0.25)
        .ink(pal.discAt(0.3 + v * 0.65)).glow(mixCol(pal.glow, pal.glow2, v), (0.45 + 0.52 * (1 - v * 0.3)) * ctx.lit),
    })
    turned(m, [0, -0.03, 0], [0, 1, 0], 0.28, PROFILES.ball, { // sits on the stalk's tip in the throat of the funnel
      sides: ctx.sides(7),
      paint: () => m.flex(0.14, 0.8, phase).skin(0.8, 1).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit),
    })
  } else {
    // 'bell' or 'parasol': delicate pleated mini-cap with glowing gill-underside and rim beads.
    const wide = kind === 'parasol' ? 1.28 : 0.82, drop = kind === 'parasol' ? 0.32 : 0.95
    surface(m, ctx.k(22, 10), ctx.k(10, 5), (u, v) => {
      const a = u * TAU, r = wide * Math.sin(v * Math.PI * 0.54) ** 0.8 * (1 + 0.06 * Math.cos(a * 10) * v)
      return [Math.cos(a) * r, 0.2 - drop * (1 - Math.cos(v * Math.PI * 0.52)), Math.sin(a) * r]
    }, {
      loop: true, thin: true, flip: true,
      paint: (u, v) => {
        const rim = smooth(0.72, 1, v), rib = Math.abs(Math.cos(u * TAU * 5)) ** 10
        m.flex(0.16, 0.6 + v * 0.4, phase).skin(0.88, 0.82, 0.25)
          .ink(pal.discAt(0.35 + v * 0.6))
          .glow(rim > 0.4 ? pal.glow2 : pal.glow, clamp(0.35 + rim * 0.6 + rib * 0.35) * ctx.lit)
      },
    })
    // Hanging glowing clapper / spore-heart under the mini-bell.
    turned(m, [0, 0.08, 0], [0, -1, 0], 0.24, PROFILES.drop, {
      sides: ctx.sides(7),
      paint: v => m.flex(0.2, 1, phase).skin(0.85, 0.95).ink(pal.tip).glow(pal.glow2, (0.75 + 0.25 * v) * ctx.lit),
    })
  }
  m.at()
}
