// Universal fruit pass: adds any of 12 alien fruit kinds to any built plant while staying under 10% extra triangles.
// Fruits anchor directly onto real host vertices and keep clear of other limbs/parts so joins and tears stay clean.
import { add, clamp, cross, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { surface, tube, turned } from '../core/shapes.js'
import { calyxStar, CLOSED_BALL, CLOSED_DROP, CLOSED_SEED, CLOSED_SPIKE, DOWN, glassTint, innerCore, MeshGrid, mixc, nectarDrop, ripenessOf, ripeTone, safeFrame, seal, splitHull, tint, UP } from './fruits-core.js'

export const FRUIT_KINDS = ['berry', 'drupe', 'pome', 'citrus', 'pod', 'nut', 'cone', 'aggregate', 'multiple', 'gourd', 'capsule', 'trunk']

/** Collect candidate attachment vertices on the built plant (stems preferred, trunk-biased for cauliflory). */
function gatherSites(m, H, isTrunk) {
  const P = m.posA, N = m.norA, R = m.rootA, B = m.bindA, S = m.skinA
  const used = new Uint8Array(m.n), stems = [], fallback = []
  for (let t = 0; t < m.solid.length; t++) used[m.solid[t]] = 1
  const step = Math.max(1, Math.floor(m.n / 6000))
  for (let i = 0; i < m.n; i += step) {
    if (!used[i]) continue
    const y = P[i * 3 + 1]
    if (y < H * (isTrunk ? 0.14 : 0.2) || y > H * (isTrunk ? 0.68 : 0.95)) continue
    const ny = N[i * 3 + 1]
    const isStem = R[i * 7 + 6] === 0 && B[i * 4 + 2] < 1e-4 && S[i * 4 + 3] < 0.02
    const sr = Math.hypot(P[i * 3] - R[i * 7], P[i * 3 + 1] - R[i * 7 + 1], P[i * 3 + 2] - R[i * 7 + 2])
    if (isStem) {
      if (isTrunk && (Math.abs(ny) > 0.65 || sr < H * 0.012)) continue
      if (!isTrunk && ny > 0.45) continue
      stems.push({ i, sr, ny, y, stem: true })
    } else if (!isTrunk && ny < 0.55) {
      fallback.push({ i, sr: H * 0.014, ny, y, stem: false })
    }
  }
  if (isTrunk && stems.length < 6) {
    for (let i = 0; i < m.n; i += step) {
      if (!used[i]) continue
      const y = P[i * 3 + 1]
      if (y < H * 0.14 || y > H * 0.72 || Math.abs(N[i * 3 + 1]) > 0.75) continue
      const isStem = R[i * 7 + 6] === 0 && B[i * 4 + 2] < 1e-4
      stems.push({ i, sr: Math.max(H * 0.015, Math.hypot(P[i * 3] - R[i * 7], P[i * 3 + 1] - R[i * 7 + 1], P[i * 3 + 2] - R[i * 7 + 2])), ny: N[i * 3 + 1], y, stem: isStem })
    }
  }
  return stems.length ? stems : fallback
}

/** Draw a watertight closed stalk from slightly inside host p0 to p1 so it joins cleanly without open caps. */
function drawStalk(ctx, m, p0, p1, r, n0 = null, col = null) {
  const { pal } = ctx, start = n0 ? mad(p0, n0, -r * 0.35) : p0, mid = lerp(p0, p1, 0.5)
  const t0 = m.solid.length
  tube(m, [start, p0, mid, p1], {
    sides: Math.max(3, ctx.sides(4)), keepRoot: true, cap: 'round',
    radius: t => t < 0.01 ? 0 : r * mix(1.08, 0.75, t) * (1 + 0.35 * smooth(0.8, 1, t)),
    paint: t => m.skin(0.3, 0.4).ink(col ?? pal.stemAt(0.55 + t * 0.3)).glow(),
  })
  seal(m, t0)
}

// ---------------------------------------------------------------------------
// The 12 compact fruit bodies, drawn in local unit space (+y toward stalk/base).
// ---------------------------------------------------------------------------
const BODIES = {
  /** Clear veined orb with internal glowing seeds attached to the stalk core and a ripe drip. */
  berry(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.65, 1, ripe)
    innerCore(ctx, m, -0.35, 1.0, 0.07, 0.35 + ripe * 0.65)
    for (let i = 0; i < 4; i++) {
      const a = i * GOLDEN + seed * 5
      turned(m, [Math.cos(a) * 0.06, -0.25 + i * 0.14, Math.sin(a) * 0.06], [Math.cos(a), 0.7, Math.sin(a)], 0.12, CLOSED_SEED, {
        sides: 4, paint: () => m.skin(0.65, 0.85).ink(pal.tip).glow(pal.glow2, (0.3 + ripe * 0.7) * lit),
      })
    }
    const nu = ctx.k(10, 6), nv = ctx.k(6, 4)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, k = 1 + 0.04 * Math.cos(a * 5) * Math.sin(b)
      return [Math.cos(a) * Math.sin(b) * k * 0.92, -Math.cos(b) * k * 1.08, Math.sin(a) * Math.sin(b) * k * 0.92]
    }, {
      loop: true, glass: true,
      paint: (u, v) => {
        const vein = Math.abs(Math.cos(u * TAU * 3)) ** 18
        m.skin(0.88 - vein * 0.3, 0.95, 0.25).ink(glassTint(pal, ripe, v, vein)).glow(pal.glow, vein * 0.48 * ripe * lit)
      },
    })
    calyxStar(ctx, m, [0, -1.04, 0], DOWN, 0.24, { n: 5, spread: 0.7, len: 1.2, glow: 0.4 * ripe })
    if (split > 0.25) nectarDrop(ctx, m, [0, -1.04, 0], DOWN, 0.14 * split, { glow: 0.95 })
  },

  /** Sutured oval stone-fruit: blushed skin hinting at the glowing stone inside, dripping at peak ripeness. */
  drupe(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.65, 1, ripe), nu = ctx.k(10, 6), nv = ctx.k(7, 4)
    if (ripe > 0.4) {
      innerCore(ctx, m, -0.1, 1.15, 0.07, ripe)
      turned(m, [0, -0.45, 0], UP, 0.34, CLOSED_SEED, { sides: 5, paint: () => m.skin(0.5, 0.7).ink(pal.tip).glow(pal.glow2, ripe * 0.85 * lit) })
    }
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), cleft = Math.exp(-(((a - Math.PI) * 2.4) ** 2)) * sb
      const r = (1 - 0.22 * cleft + 0.05 * Math.cos(a) * sb) * (1 - 0.12 * Math.exp(-((Math.PI - b) ** 2) * 5))
      return [Math.cos(a) * sb * r * 0.86, -Math.cos(b) * 1.18 - 0.1 * Math.exp(-b * b * 4), Math.sin(a) * sb * r * 0.86]
    }, {
      loop: true, glass: ripe > 0.4,
      paint: (u, v) => {
        const a = u * TAU, side = 0.5 + 0.5 * Math.cos(a + seed * 3), cleft = Math.exp(-(((a - Math.PI) * 3) ** 2))
        m.skin(ripe > 0.4 ? 0.84 : 0.45, 0.92, 0.12).ink(ripe > 0.4 ? glassTint(pal, ripe, v, side) : ripeTone(pal, ripe, v, side)).glow(pal.glow, cleft * split * 0.85 * lit)
      },
    })
    if (split > 0.3) nectarDrop(ctx, m, [0, -1.24, 0], DOWN, 0.13 * split)
  },

  /** Dimpled 5-lobed apple/pear pome with calyx star and glowing base split when dead ripe. */
  pome(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.62, 1, ripe), pear = (seed % 1) * 0.32 - 0.08
    const nu = ctx.k(12, 6), nv = ctx.k(7, 4)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      const dimple = 1 - 0.22 * Math.exp(-((Math.PI - b) ** 2) * 5) - 0.14 * Math.exp(-b * b * 6)
      const k = dimple * (1 + 0.045 * Math.cos(a * 5) * sb * sb) * (1 + pear * Math.cos(b))
      return [Math.cos(a) * sb * k, -Math.cos(b) * k * (0.95 + pear * 0.4), Math.sin(a) * sb * k]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const a = u * TAU, side = 0.5 + 0.5 * Math.cos(a + seed * 5), eye = smooth(0.24, 0, v)
        const seam = Math.abs(Math.cos(a * 2.5)) ** 10 * smooth(0.45, 0, v) * split
        const col = mixc(ripeTone(pal, ripe, v, side), pal.tip, seam * 0.6)
        m.skin(0.35 + split * 0.2, 0.92, 0.14).ink(col, 0.6 + 0.4 * smooth(-1, 0.5, p[1])).glow(pal.glow2, (eye * ripe * 0.6 + seam * 0.9) * lit)
      },
    })
    calyxStar(ctx, m, [0, -0.84, 0], DOWN, 0.26, { n: 5, spread: 0.75, len: 1.1, glow: 0.55 * ripe })
    if (split > 0.3) nectarDrop(ctx, m, [0, -0.88, 0], DOWN, 0.14 * split)
  },

  /** Oblate pored translucent rind over 8 blazing glowing citrus segments meeting along the stalk core. */
  citrus(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, segs = 7 + (Math.floor(seed * 7) % 3), nu = ctx.k(14, 8), nv = ctx.k(6, 4)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, g = Math.abs(Math.sin(a * segs * 0.5)) ** 0.45
      const k = 0.82 * (1 - 0.16 * (1 - g) * Math.sin(b)) + 0.14 * (Math.exp(-((Math.PI - b) ** 2) * 10) + Math.exp(-b * b * 10))
      return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * k * 0.9, Math.sin(a) * Math.sin(b) * k]
    }, {
      loop: true,
      paint: u => {
        const g = Math.abs(Math.sin(u * TAU * segs * 0.5))
        m.skin(0.85, 0.8).ink(ripeTone(pal, ripe, 0.6, g, pal.leafAt(0.65), pal.discAt(0.55 + g * 0.4))).glow(pal.glow, g * g * (0.25 + ripe * 0.75) * lit)
      },
    })
    surface(m, ctx.k(12, 6), nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]
      const k = 1 + 0.025 * noise(d[0] * 10 + seed * 9, d[1] * 10, d[2] * 10)
      return [d[0] * k, d[1] * k * 0.92, d[2] * k]
    }, {
      loop: true, glass: true,
      paint: (u, v) => m.skin(0.86, 0.95, 0.15).ink(glassTint(pal, ripe, v, 0.5)).glow(),
    })
    if (ripe > 0.75) nectarDrop(ctx, m, [0, -0.92, 0], DOWN, 0.12 * smooth(0.75, 1, ripe))
  },

  /** Curved chambered legume pod that splits along its glowing ventral seam to bare a row of lit seeds. */
  pod(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.45, 1, ripe), chambers = 3 + (Math.floor(seed * 5) % 2)
    const nu = ctx.k(10, 6), nv = ctx.k(10, 5)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, env = Math.max(0, Math.sin(Math.PI * v)) ** 0.75
      const swell = 1 + 0.24 * Math.sin(v * Math.PI * chambers) ** 2
      const rx = 0.42 * env * swell, rz = 0.28 * env * swell, bend = Math.sin(Math.PI * v) * 0.45
      const seam = Math.exp(-(((a - Math.PI) * 2.5) ** 2)) * split * env
      return [Math.cos(a) * rx * (1 - seam * 0.45) + bend, 1.0 - v * 2.7, Math.sin(a) * rz * (1 - seam * 0.3)]
    }, {
      loop: true, flip: true,
      paint: (u, v) => {
        const a = u * TAU, seam = Math.exp(-(((a - Math.PI) * 3) ** 2)) * split * Math.sin(Math.PI * v)
        m.skin(0.3 + seam * 0.5, 0.55).ink(mixc(ripeTone(pal, ripe, v, 0.4), pal.throat, seam)).glow(pal.glow, seam * 0.95 * lit)
      },
    })
    if (split > 0.25) {
      for (let i = 0; i < chambers; i++) {
        const v = (i + 0.5) / chambers, bend = Math.sin(Math.PI * v) * 0.45
        turned(m, [-0.22 + bend, 1.0 - v * 2.7, 0], [-1, 0, 0], 0.15 * split, CLOSED_BALL, {
          sides: 4, paint: () => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, split * 0.95 * lit),
        })
      }
      nectarDrop(ctx, m, [0, -1.7, 0], DOWN, 0.13 * split)
    }
  },

  /** Acorn/hazelnut: scaly fluted woody cupule clasping a glossy ribbed nut that cracks with glowing veins. */
  nut(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.6, 1, ripe), nu = ctx.k(10, 6), nv = ctx.k(6, 4)
    // Watertight woody cupule cap at the stalk end (+y): closes back inside the nut body.
    surface(m, nu, 5, (u, v) => {
      const a = u * TAU, closed = v > 0.8 ? (1 - v) / 0.2 : 1, b = Math.min(1, v / 0.8) * Math.PI * 0.56
      const r = 1.08 * (1 + 0.09 * Math.sin(a * 8 + v * 12)) * Math.sin(b) * closed * 0.95
      const y = v > 0.8 ? mix(0.15 + Math.cos(Math.PI * 0.56) * 0.88, 0.3, (v - 0.8) / 0.2) : 0.15 + Math.cos(b) * 0.88
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      loop: true, flip: true,
      paint: (u, v) => m.skin(0.12, 0.25).ink(tint(pal.stemAt(0.2 + v * 0.35), 0.72), 0.65 + 0.35 * (1 - v)).glow(),
    })
    // Glossy ribbed conical nut emerging downward
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, rib = 1 + 0.05 * Math.cos(a * 6)
      const r = Math.sin(b) * (0.86 - 0.16 * (1 - v)) * rib
      return [Math.cos(a) * r, -Math.cos(b) * 1.15 - 0.18, Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const crack = Math.abs(Math.cos(u * TAU * 3 + seed * 4)) ** 18 * smooth(0.6, 0.05, v) * split
        const base = mixc(pal.stemAt(0.35 + ripe * 0.45), pal.backAt(0.55), ripe * 0.65)
        m.skin(0.15 + crack * 0.6, 0.85, 0.1).ink(mixc(base, pal.tip, crack), 0.65 + 0.35 * v).glow(pal.glow2, (crack * 0.95 + smooth(0.15, 0, v) * split * 0.6) * lit)
      },
    })
  },

  /** Overlapping golden-spiral cone scales round a glowing core; scales flare open with ripeness. */
  cone(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, open = smooth(0.25, 0.95, ripe)
    // Inner glowing resinous spindle core
    turned(m, [0, -1.2, 0], UP, 1, [[0, 0], [0.36, 0.5], [0.44, 1.3], [0.24, 2.05], [0, 2.2]], {
      sides: 5, paint: v => m.skin(0.5, 0.7).ink(mixc(pal.stemAt(0.4), pal.tip, open * 0.6)).glow(pal.glow2, (0.15 + open * 0.8) * lit),
    })
    const n = ctx.count(12) + 6
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a = i * GOLDEN + seed * 3, env = Math.sin(Math.PI * (0.12 + 0.82 * t)) ** 0.75
      const y = mix(0.85, -1.05, t), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
      const tilt = mix(0.38, 1.05, open), dir = norm(add(mul(out, tilt), [0, -1, 0])), L = 0.68 * env
      surface(m, 2, 3, (u, v) => {
        const s = (u - 0.5) * 2, w = 0.38 * env * Math.sin(Math.PI * (0.15 + v * 0.85)) ** 0.6
        return add([out[0] * 0.25 * env, y, out[2] * 0.25 * env], add(mul(dir, v * L), add(mul(side, s * w), mul(out, v * v * 0.22 * open))))
      }, {
        thin: true,
        paint: (u, v) => m.skin(0.25 + open * 0.35, 0.45).ink(mixc(pal.stemAt(0.25 + t * 0.4), pal.backAt(0.6), ripe * 0.65), 0.6 + 0.4 * v).glow(pal.glow, (1 - v) * open * 0.55 * lit),
      })
    }
  },

  /** Raspberry-like aggregate cluster of glossy drupelet beads tightly packed round a glowing core. */
  aggregate(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.68, 1, ripe)
    innerCore(ctx, m, -0.95, 0.92, 0.34, 0.5 + ripe * 0.5)
    const n = ctx.count(10) + 6
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, a = i * GOLDEN + seed * 4, env = Math.sin(Math.PI * (0.12 + 0.84 * t)) ** 0.65
      const r = 0.28 * (0.8 + 0.35 * env), rad = 0.44 * env, y = mix(0.62, -0.78, t)
      const dir = norm([Math.cos(a), (0.45 - t) * 0.5, Math.sin(a)])
      turned(m, [Math.cos(a) * rad * 0.72, y, Math.sin(a) * rad * 0.72], dir, r, CLOSED_BALL, {
        sides: 4, paint: v => m.skin(0.68, 0.95, 0.2).ink(ripeTone(pal, ripe, t, (i % 3) * 0.3)).glow(pal.glow, (0.1 + v * ripe * 0.55) * lit),
      })
    }
    calyxStar(ctx, m, [0, 0.85, 0], UP, 0.34, { n: 5, spread: 0.85, len: 1.3, glow: 0.2 })
    if (split > 0.3) nectarDrop(ctx, m, [0, -0.92, 0], DOWN, 0.14 * split)
  },

  /** Pineapple-like compound multiple fruit: diamond-eyed fused shell crowned by spiky tuft bracts. */
  multiple(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, nu = ctx.k(12, 8), nv = ctx.k(8, 5)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      const eye = Math.abs(Math.sin(a * 4 + v * 12) * Math.sin(a * 4 - v * 12))
      const r = (0.86 + 0.14 * eye) * (1 - 0.12 * Math.cos(b) ** 2)
      return [Math.cos(a) * sb * r * 0.88, -Math.cos(b) * 1.28, Math.sin(a) * sb * r * 0.88]
    }, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, eye = Math.abs(Math.sin(a * 4 + v * 12) * Math.sin(a * 4 - v * 12))
        const groove = smooth(0.32, 0.04, eye)
        m.skin(0.35 + groove * 0.4, 0.65).ink(mixc(ripeTone(pal, ripe, v, eye), pal.tip, groove * ripe * 0.6)).glow(pal.glow, groove * (0.15 + ripe * 0.8) * lit)
      },
    })
    calyxStar(ctx, m, [0, -1.24, 0], DOWN, 0.44, { n: 6, spread: 0.55, len: 2.0, glow: 0.35 * ripe })
  },

  /** Deeply ribbed alien gourd that cracks open along a blazing fissure when dead ripe. */
  gourd(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.6, 1, ripe), ribs = 8, nu = ctx.k(16, 8), nv = ctx.k(7, 4)
    const cu = (seed * 5) % TAU
    const crack = (a, v) => {
      if (split < 0.05) return 0
      const da = Math.abs(((a - cu + Math.PI) % TAU + TAU) % TAU - Math.PI)
      const w = 0.28 * split * Math.sin(Math.PI * clamp((v - 0.2) / 0.65))
      return smooth(w, w * 0.3, da)
    }
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), c = crack(a, v)
      const k = (1 - 0.16 * (1 - Math.abs(Math.cos(a * ribs * 0.5)) ** 0.6) * sb) * (1 - c * 0.22)
      return [Math.cos(a) * sb * k * 1.12, -Math.cos(b) * k * 0.86, Math.sin(a) * sb * k * 1.12]
    }, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, c = crack(a, v), rib = Math.abs(Math.cos(a * ribs * 0.5))
        m.skin(0.3 + c * 0.5, 0.65).ink(mixc(ripeTone(pal, ripe, v, rib), pal.throat, c)).glow(c > 0.2 ? pal.glow2 : pal.glow, (c * 0.95 + (1 - rib) * 0.15 * ripe) * lit)
      },
    })
    if (split > 0.35) nectarDrop(ctx, m, [0, -0.84, 0], DOWN, 0.15 * split)
  },

  /** 5-valved star-capsule: closed pointed bud when green, valves peeling back to bare a glowing seed spire. */
  capsule(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, open = smooth(0.3, 0.95, ripe), valves = 4 + (Math.floor(seed * 3) % 2)
    // Blazing seed column exposed inside as the valves flare back
    turned(m, [0, -0.84, 0], UP, 1, [[0, 0], [0.28, 0.35], [0.34, 0.95], [0.2, 1.55], [0, 1.84]], {
      sides: 5, paint: v => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, (0.25 + open * 0.75) * lit),
    })
    for (let i = 0; i < valves; i++) {
      const a = i / valves * TAU + seed, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
      surface(m, 3, 5, (u, v) => {
        const s = (u - 0.5) * 2, env = Math.max(0, Math.sin(Math.PI * v)) ** 0.7
        const flare = open * 1.15 * v * v, r = 0.04 + env * 0.6 + flare, y = 0.94 - v * 2.1 + open * 0.55 * v * v * v
        const w = 0.55 * env * (1 - v * 0.3)
        return [out[0] * r + side[0] * s * w, y, out[2] * r + side[2] * s * w]
      }, {
        thin: true,
        paint: (u, v) => {
          const edge = Math.abs(u - 0.5) * 2
          m.skin(0.45 + open * 0.3, 0.65).ink(mixc(ripeTone(pal, ripe, v, 0.5), pal.rim, edge * 0.35)).glow(pal.glow, (open * 0.45 * (1 - edge) + v * 0.25 * open) * lit)
        },
      })
    }
    if (open > 0.45) nectarDrop(ctx, m, [0, -0.78, 0], DOWN, 0.14 * open)
  },

  /** Cauliflorous cacao/fig pod bursting directly from main trunk bark, splitting along vertical lit ribs. */
  trunk(ctx, m, ripe, seed) {
    const { pal, lit } = ctx, split = smooth(0.5, 1, ripe), nu = ctx.k(12, 6), nv = ctx.k(7, 4)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      const groove = Math.abs(Math.cos(a * 2.5)) ** 6, k = (0.85 + 0.15 * Math.cos(a * 5)) * (1 - groove * split * 0.16 * sb)
      return [Math.cos(a) * sb * k * 0.82, Math.cos(b) * -1.25 + 1.2, Math.sin(a) * sb * k * 0.82]
    }, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, seam = Math.abs(Math.cos(a * 2.5)) ** 10 * split * Math.sin(Math.PI * v)
        m.skin(0.28 + seam * 0.55, 0.65).ink(mixc(ripeTone(pal, ripe, v, 0.5), pal.tip, seam * 0.8)).glow(pal.glow2, (seam * 0.95 + ripe * 0.1) * lit)
      },
    })
    if (split > 0.35) nectarDrop(ctx, m, [0, 2.42, 0], UP, 0.12 * split)
  },
}

/** Stick vertices written since `from` onto host vertex v (part = 1 anchored at p0 on still stems, else exact host copy). */
function bindToHost(m, v, p0, axis, span, swing, ph, from) {
  const R = m.rootA, B = m.bindA, S = m.skinA, P = m.posA
  const stillStem = R[v * 7 + 6] === 0 && B[v * 4 + 2] < 1e-4 && S[v * 4 + 3] < 0.02
  if (stillStem) {
    const ax = len(axis) > 1e-6 ? norm(axis) : DOWN
    for (let i = from; i < m.n; i++) {
      const j = i * 7
      R[j] = p0[0]; R[j + 1] = p0[1]; R[j + 2] = p0[2]
      R[j + 3] = ax[0]; R[j + 4] = ax[1]; R[j + 5] = ax[2]; R[j + 6] = 1
      B[i * 4] = B[v * 4]; B[i * 4 + 1] = B[v * 4 + 1]
      if (swing > 0) {
        const d = (P[i * 3] - p0[0]) * ax[0] + (P[i * 3 + 1] - p0[1]) * ax[1] + (P[i * 3 + 2] - p0[2]) * ax[2]
        B[i * 4 + 2] = swing; S[i * 4 + 3] = clamp(d / Math.max(1e-4, span)); B[i * 4 + 3] = ph
      } else {
        B[i * 4 + 2] = 0; S[i * 4 + 3] = 0; B[i * 4 + 3] = ph
      }
    }
  } else {
    for (let i = from; i < m.n; i++) {
      for (let k = 0; k < 7; k++) R[i * 7 + k] = R[v * 7 + k]
      for (let k = 0; k < 4; k++) B[i * 4 + k] = B[v * 4 + k]
      S[i * 4 + 3] = S[v * 4 + 3]
    }
  }
}

/** Resolve the active fruit kind name from ctx.g.fruitKind (0 = drawn from plant seed, 1..12 = explicit kind). */
export function resolveFruitKind(ctx) {
  const k = ctx.g.fruitKind
  if (typeof k === 'string' && BODIES[k]) return k
  const n = Number(k) || 0
  if (n < 0.5) return ctx.fork('fruit:kind').rng.pick(FRUIT_KINDS)
  return FRUIT_KINDS[clamp(Math.round(n) - 1, 0, FRUIT_KINDS.length - 1)]
}

/** Run the universal fruit pass on any plant after its body is built. Costs nothing when fruit is 0. */
export function runFruitPass(ctx, m) {
  // Skip families that built their own fruit (our 20 fruit* families, or harvest families using fruit as a count > 1).
  if (ctx.fruited || (ctx.family?.genes?.fruit?.[1] > 1)) return
  const amount = clamp(ctx.g.fruit || 0, 0, 1)
  if (amount < 0.01) return
  const T0 = m.triangles
  if (T0 < 20) return
  const share = clamp((ctx.detail - 0.12) / 0.78) ** 1.15
  const budget = Math.min(T0 * 0.092 * share * (0.35 + 0.65 * amount), 316000 - T0)
  if (budget < 45) return

  const H = ctx.height, rng = ctx.fork('fruit:pass').rng
  const kind = resolveFruitKind(ctx), isTrunk = kind === 'trunk', seated = isTrunk || kind === 'nut'
  const baseRipe = ripenessOf(ctx, 0.65), sizeK = clamp(ctx.g.fruitSize ?? 1, 0.4, 2)
  const sites = gatherSites(m, H, isTrunk)
  if (!sites.length) return

  const grid = new MeshGrid(m, H), P = m.posA, N = m.norA, limit = T0 + budget
  const want = Math.max(2, Math.round(amount * 26 * Math.max(0.25, ctx.detail)))
  const placed = [], gap = H * 0.014, rootless = (ctx.g.hover || 0) + (ctx.g.roam || 0) + (ctx.g.roll || 0) + (ctx.g.spin || 0) > 0
  const hangRatio = { berry: 0.9, drupe: 0.75, pome: 0.7, citrus: 0.55, pod: 0.85, nut: 0.15, cone: 0.5, aggregate: 0.75, multiple: 0.55, gourd: 0.9, capsule: 0.85, trunk: 0.08 }[kind] ?? 0.7
  const extR = { pod: 1.85, cone: 1.3, multiple: 1.35, trunk: 1.4, capsule: 1.35, gourd: 1.2 }[kind] ?? 1.15

  const maxTries = Math.min(sites.length * 2, want * 14 + 40)
  for (let tries = 0; tries < maxTries && placed.length < want && m.triangles < limit - 30; tries++) {
    const s = sites[rng.int(0, sites.length - 1)], v = s.i
    const p0 = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]
    const n0 = norm([N[v * 3], N[v * 3 + 1], N[v * 3 + 2]])
    const r0 = clamp(H * 0.022 * sizeK * clamp(s.sr / (H * 0.018), 0.6, 1.35), H * 0.009, H * 0.052) * rng.range(0.82, 1.18)

    let chosen = null
    for (const sc of [1, 0.75]) {
      const r = r0 * sc, bound = r * extR
      let c, ax, stalkEnd, span
      if (isTrunk) {
        ax = norm(add(n0, [0, -0.25, 0]))
        c = mad(p0, ax, r * 1.15); stalkEnd = p0; span = r * 2.4
      } else if (kind === 'nut') {
        ax = norm(add(mul(n0, 0.55), [0, -0.85, 0]))
        c = mad(p0, ax, r * 1.1); stalkEnd = mad(p0, ax, r * 0.35); span = r * 2.2
      } else {
        const sl = r * hangRatio * rng.range(0.75, 1.25), outOff = mul([n0[0], 0, n0[2]], r * 0.45)
        c = add(add(p0, outOff), [0, -(sl + r), 0])
        ax = norm(sub(c, p0)); stalkEnd = mad(c, mul(ax, -1), r * (kind === 'pod' ? 0.82 : 0.65)); span = dist(p0, c) + bound
      }
      if (!rootless && c[1] - bound < H * 0.04) continue
      if (placed.some(q => dist(q.c, c) < q.r + bound + gap)) continue
      const skipR = Math.max(s.sr * 1.5, r * 0.9) + gap
      if (!grid.clear(c, bound + gap, p0, skipR)) continue
      if (!seated && !grid.clear(lerp(p0, c, 0.45), r * 0.45 + gap * 0.5, p0, skipR)) continue
      chosen = { r, bound, c, ax, stalkEnd, span }; break
    }
    if (!chosen) continue

    const { r, bound, c, ax, stalkEnd, span } = chosen
    const from = m.n, lens = [m.solid.length, m.veil.length, m.clear.length]
    const ripe = clamp(baseRipe + rng.range(-0.14, 0.14), 0, 1), ph = rng.next()

    m.at().flex(0).glow()
    if (isTrunk) {
      // Short gnarled bark cushion right at p0, then pod growing outward along ax
      const f = safeFrame(p0, ax)
      m.at(f, r)
      turned(m, [0, 0, 0], UP, 0.42, [[0, 0], [1, 0.2], [0.85, 0.65], [0, 0.85]], { sides: 5, paint: () => m.skin(0.2, 0.3).ink(ctx.pal.stemAt(0.35)).glow() })
      BODIES.trunk(ctx, m, ripe, ph * 19 + tries)
    } else {
      drawStalk(ctx, m, p0, stalkEnd, r * 0.09, n0)
      const f = safeFrame(c, norm(sub(p0, c)))
      m.at(f, r)
      BODIES[kind](ctx, m, ripe, ph * 19 + tries)
    }
    m.at()

    if (m.triangles > limit) {
      m.n = from; m.solid.length = lens[0]; m.veil.length = lens[1]; m.clear.length = lens[2]
      break
    }
    const collar = Math.min(Math.max(r * (seated ? 0.85 : 0.55), H * 0.022), H * 0.028)
    if (!grid.fitAdded(from, H * 0.0095, p0, collar, rootless ? -1e9 : H * 0.02)) {
      m.n = from; m.solid.length = lens[0]; m.veil.length = lens[1]; m.clear.length = lens[2]
      continue
    }
    bindToHost(m, v, p0, ax, span, (seated || rootless) ? 0 : Math.min(span * 0.24, H * 0.035), ph, from)
    grid.sync()
    placed.push({ c, r: bound })
  }
  m.at().thin(false).glass(false).flex(0).glow()
}
