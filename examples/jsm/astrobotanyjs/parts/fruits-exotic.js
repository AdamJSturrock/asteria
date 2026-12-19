// Jewel-inside & sculptural fruit families: pomegranate (Gemcrowns), fig (Hollowurns), lychee (Scalepearls), passionfruit (Orbitvines), starfruit (Fivefins).
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, table, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import {
  barkLimbs, calyxStar, cleanPath, CLOSED_BALL, CLOSED_DROP, CLOSED_SEED, CLOSED_SPIKE, DOWN, foliageCanopy, foot,
  fruitFits, fruitLeaf, glassTint, groundFeet, groundRoots, hangFruit, horizOut, innerCore, leafRosette, limbOf,
  lobedLeaf, MeshGrid, mixc, nectarDrop, outDir, placePart, ripenessOf, ripeTone, safeFrame, seal, sealedTube,
  sitFruit, splitHull, stalkStart, tinyBlossom, tint, UP,
} from './fruits-core.js'

// ---------------------------------------------------------------------------
// 16. GEMCROWNS (fruitpomegranate) — iconic 6-pointed crown calyx, burst open to seeds of light!
// ---------------------------------------------------------------------------
function drawGemPomegranate(ctx, m, ripe, seed, isOpen = ripe > 0.62) {
  const { pal, lit } = ctx, split = smooth(0.42, 1, ripe), nu = ctx.k(24, 12), nv = ctx.k(12, 6)
  // Slightly hexagonal 6-lobed pomegranate shell; opens wide on the front face (+y) when ripe to expose blazing jewel arils!
  const shape = (a, phi) => (1 + 0.048 * Math.cos(a * 6 + seed) * Math.sin(phi)) * (1 + 0.03 * fbm(Math.cos(a) * 3 + seed, Math.cos(phi) * 3, Math.sin(a) * 3, 2))
  if (isOpen) {
    const openA = mix(0.48, 1.2, split)
    splitHull(m, nu, nv, 4, 8, {
      openAngle: openA, thick: 0.16, stretch: 0.96, shape,
      paint: ({ zone, s, a }) => {
        if (zone === 0) {
          const skin = ripeTone(pal, ripe, s, 0.5 + 0.5 * Math.cos(a + seed * 3))
          m.skin(0.32, 0.68, 0.12).ink(skin, 0.58 + 0.42 * s).glow(pal.glow, 0.08 * ripe * lit)
        } else if (zone === 1) {
          // Pale creamy pith membrane exposed along the burst fracture rim
          m.skin(0.5, 0.45).ink(mixc(pal.rim, pal.tip, 0.72), 0.88).glow(pal.glow, 0.2 * s * lit)
        } else {
          // Creamy-pith septa dividing deep luminous ruby seed chambers
          const septum = Math.abs(Math.cos(a * 3)) ** 12
          m.skin(0.75, 0.85).ink(mixc(pal.throat, pal.tip, septum * 0.78), 0.72).glow(pal.glow2, (0.35 + (1 - septum) * 0.48) * split * lit)
        }
      },
    })
    // SEEDS OF LIGHT: densely packed crystalline ruby jewel-arils rooted into the concave burst hollow!
    const nArils = ctx.count(28) + 18, rIn = 0.82
    for (let i = 0; i < nArils; i++) {
      const q = Math.sqrt((i + 0.3) / nArils), a = i * GOLDEN + seed * 5
      const phi = q * clamp((Math.PI - openA) * 0.86, 0.35, Math.PI - 0.52)
      const p = [Math.cos(a) * Math.sin(phi) * rIn, -Math.cos(phi) * rIn * 0.96, Math.sin(a) * Math.sin(phi) * rIn]
      const dir = norm([-p[0] * 0.58, 0.88 - p[1] * 0.38, -p[2] * 0.58])
      const sz = 0.155 * (0.76 + 0.4 * ((i * 0.618) % 1))
      turned(m, mad(p, dir, -sz * 0.32), dir, sz, [[0, 0], [0.85, 0.35], [1, 1.05], [0.65, 1.78], [0, 2.2]], {
        sides: 5,
        paint: v => {
          const hot = 0.5 + 0.5 * v
          m.skin(0.88, 1, 0.42).ink(mixc(pal.backAt(0.35), pal.tip, hot * 0.65)).glow(i % 3 ? pal.glow2 : pal.glow, (0.68 + 0.32 * v) * split * lit)
        },
      })
    }
  } else {
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, phi = v * Math.PI, r = shape(a, phi)
      return [Math.cos(a) * Math.sin(phi) * r, -Math.cos(phi) * r * 0.96, Math.sin(a) * Math.sin(phi) * r]
    }, {
      loop: true,
      paint: (u, v) => m.skin(0.32, 0.68, 0.12).ink(ripeTone(pal, ripe, v, 0.5 + 0.5 * Math.cos(u * TAU + seed * 3)), 0.6 + 0.4 * v).glow(pal.glow, 0.1 * ripe * lit),
    })
  }
  // Bold flared 6-pointed pomegranate tubular crown calyx seated cleanly at world DOWN
  const cDir = isOpen ? norm([0, 0.12, 1]) : DOWN, cBase = mad([0, 0, 0], cDir, 0.86)
  const cf = safeFrame(cBase, cDir), cScale = 0.46
  surface(m, 18, 7, (u, v) => {
    const a = u * TAU
    let rad, y
    if (v < 0.12) { const t = v / 0.12; rad = t * 0.65; y = mix(-0.12, 0, t) }
    else if (v <= 0.78) {
      const s = (v - 0.12) / 0.66, tooth = 0.65 + 0.58 * Math.max(0, Math.cos(a * 6)) ** 1.4
      rad = mix(0.65, 1.18, s); y = s * 0.98 * (0.55 + 0.45 * tooth)
    } else {
      const t = (v - 0.78) / 0.22; rad = (1 - t) * 1.18; y = mix(0.82, 0.2, t)
    }
    const lx = Math.cos(a) * rad * cScale, ly = y * cScale, lz = Math.sin(a) * rad * cScale
    return add(cBase, add(mul(cf.x, lx), add(mul(cf.y, ly), mul(cf.z, lz))))
  }, {
    loop: true,
    paint: (u, v) => m.skin(0.35, 0.6).ink(ripeTone(pal, ripe, 0.55, 0.6), 0.65 + 0.35 * v).glow(pal.glow, smooth(0.45, 0.78, v) * 0.45 * ripe * lit),
  })
}

export function buildPomegranate(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ multistem: 3, vase: 2.5, bonsai: 2.2, arch: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.022, H * 0.05), ripe = ripenessOf(ctx, 0.88), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), boughs = [], twigs = []
  const stems = plan === 'vase' || plan === 'bonsai' ? 1 : rng.int(3, 5)

  for (let s = 0; s < stems; s++) {
    const a = a0 + s / stems * TAU + rng.range(-0.3, 0.3), tilt = stems > 1 ? rng.range(0.22, 0.52) : 0.22
    const tH = H * (plan === 'bonsai' ? 0.38 : stems > 1 ? rng.range(0.42, 0.62) : 0.48)
    const tr = G.limb([Math.cos(a) * r0 * (stems > 1 ? 0.9 : 0), 0, Math.sin(a) * r0 * (stems > 1 ? 0.9 : 0)], outDir(a, tilt), tH, { r0: r0 * (stems > 1 ? 0.72 : 1.15), r1: r0 * 0.48, steps: 10, wander: plan === 'bonsai' ? 0.65 : 0.44, flare: 0.9, tip: false })
    const top = tr.nodes[tr.nodes.length - 1], nb = stems > 1 ? 2 : 4
    for (let i = 0; i < nb; i++) {
      const az = a + (stems > 1 ? (i ? 0.8 : -0.8) : i / nb * TAU) + rng.range(-0.25, 0.25), side = [-Math.sin(az), 0, Math.cos(az)]
      const b = G.limb(top.p, outDir(az, plan === 'arch' ? 0.72 : 0.95), H * rng.range(0.32, 0.52), { r0: top.r * 0.68, r1: r0 * 0.18, steps: 9, wander: 0.4, bend: plan === 'arch' ? [mul(side, -1), 1.15] : undefined, rise: 0.12, depth: 1, from: top, tip: true })
      boughs.push(b)
      for (let k = 0; k < 2; k++) {
        const nd = G.at(b, mix(0.45, 0.88, k)), tw = G.limb(nd.p, outDir(az + (k ? 0.65 : -0.65), 1.05), H * rng.range(0.18, 0.3), { r0: nd.r * 0.62, r1: H * 0.004, steps: 5, wander: 0.42, depth: 2, from: nd, tip: true })
        twigs.push(tw)
      }
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 7, dark: 0.78, glow: 0.12 })
  const stemEnd = m.n

  // Narrow glossy pomegranate leaf sprays along twigs + bright scarlet 6-petal blossoms on short clear pedicels
  const leafL = H * 0.072
  foliageCanopy(ctx, m, twigs, leafL, leafL * 0.36, { per: 4, glow: 0.08 })
  const grid = new MeshGrid(m, H)
  sk.tips.forEach((t, i) => {
    if (i % 3 !== 0) return
    const snap = grid.snapStem(t.p, Math.max(t.r * 3, H * 0.04), stemStart, stemEnd)
    if (!snap) return
    const br = H * 0.032, dir = norm(add(t.dir, [0, 0.35, 0])), headP = mad(snap.p, dir, br * 0.85), inP = stalkStart(snap, H)
    placePart(m, grid, snap.p, Math.min(Math.max(br * 0.45, H * 0.02), H * 0.025), H * 0.0095, () => {
      sitFruit(m, snap.p, dir, snap.flex, snap.phase, () => {
        sealedTube(m, [inP, snap.p, headP], { sides: 3, keepRoot: true, radius: () => br * 0.08, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.7)).glow() })
        tinyBlossom(ctx, m, headP, dir, br, { petals: 6, flex: snap.flex, ph: snap.phase, col: pal.disc, glow: 0.72 })
      })
    }, H * 0.05)
  })

  // Heavy burst jewel-pomegranates facing outward so their glowing ruby seeds of light shine straight out!
  const want = clamp(Math.round((g.crop ?? 13) * Math.max(0.4, ctx.detail)), 6, 18)
  const R0 = H * (plan === 'bonsai' ? 0.068 : 0.054) * sz, placed = [], spots = []
  for (const l of [...twigs, ...boughs]) for (let j = Math.floor(l.nodes.length * 0.4); j < l.nodes.length; j++) {
    const nd = l.nodes[j]
    if (nd.p[1] > H * 0.24) spots.push({ nd, limb: l, score: rng.next() + (l.depth > 1 ? 0.4 : 0) })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.82, 1.2), sl0 = r * rng.range(0.6, 1.15), ph = rng.next()
    const pRipe = clamp(ripe + rng.range(-0.22, 0.14), 0.2, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.5, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.48]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.4, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const hDir = horizOut(c, ph * TAU), face = norm([hDir[0], 0.2, hDir[2]]), isOpen = pRipe > 0.62
      const enter = isOpen ? add(c, add(mul(face, -r * 0.42), [0, r * 0.84, 0])) : add(c, [0, r * 0.84, 0])
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.4, Math.min((sl + r * 2) * 0.25, H * 0.036), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, enter, 0.5), enter], { sides: 5, keepRoot: true, radius: () => r * 0.12, paint: () => m.skin(0.3, 0.45).ink(pal.stemAt(0.65)).glow() })
          m.at(safeFrame(c, isOpen ? face : UP), r).anchor(snap.p, DOWN)
          drawGemPomegranate(ctx, m, pRipe, ph * 17, isOpen)
          m.at()
          if (pRipe > 0.72) nectarDrop(ctx, m, add(c, add(mul(face, isOpen ? -r * 0.16 : 0), [0, -r * 0.9, 0])), DOWN, r * 0.16 * smooth(0.72, 1, pRipe))
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.4 }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 17. HOLLOWURNS (fruitfig) — pale silver bark, palmate fig leaves & elongated teardrop anemone-urn figs
// ---------------------------------------------------------------------------
const FIG_SPHERE = [[0, 0.96], [0.18, 0.7], [0.36, 0.62], [0.56, 1.0], [0.74, 1.08], [0.88, 0.96], [1, 0.86]]

function drawHollowFig(ctx, m, ripe, seed, isOpen = ripe > 0.66) {
  const { pal, lit } = ctx, open = smooth(0.48, 1, ripe), nu = ctx.k(20, 10), nv = ctx.k(14, 7)
  // Smooth monotonic spherical teardrop fig profile: narrow pleated neck at phi=0 swelling to plump ostiole belly near phi=PI
  const figShape = (a, phi) => table(FIG_SPHERE, clamp(phi / Math.PI)) * (1 + 0.042 * Math.cos(a * 9 + seed) * Math.sin(phi))
  if (isOpen) {
    // Tighter urn mouth (0.45..0.72 rad) so the fig reads as a mysterious swollen teardrop urn with a glowing ostiole eye!
    const openA = mix(0.45, 0.72, open)
    splitHull(m, nu, nv, 4, 8, {
      openAngle: openA, thick: 0.2, stretch: 1.32, shape: figShape,
      paint: ({ zone, s, a }) => {
        if (zone === 0) {
          const rib = 0.5 + 0.5 * Math.cos(a * 9 + seed)
          m.skin(0.42, 0.72, 0.15).ink(ripeTone(pal, ripe, 1 - s, rib * 0.6), 0.6 + 0.4 * s).glow(pal.glow, 0.08 * ripe * lit)
        } else if (zone === 1) {
          m.skin(0.65, 0.72).ink(mixc(pal.rim, pal.tip, 0.55)).glow(pal.glow, 0.42 * lit)
        } else {
          m.skin(0.88, 0.92).ink(mixc(pal.throat, pal.disc, s * 0.75), 0.78).glow(pal.glow2, (0.55 + 0.45 * s) * open * lit)
        }
      },
    })
    // Tiny glowing inverted-flower anemone florets lining the inside of the fig cavity!
    const nFl = ctx.count(14) + 8
    for (let i = 0; i < nFl; i++) {
      const q = Math.sqrt((i + 0.4) / nFl), a = i * GOLDEN + seed * 3
      const phi = q * 1.15, rIn = figShape(a, phi) * 0.78
      const p = [Math.cos(a) * Math.sin(phi) * rIn, -Math.cos(phi) * rIn * 1.32, Math.sin(a) * Math.sin(phi) * rIn]
      const dir = norm([-p[0] * 0.7, 0.92 - p[1] * 0.3, -p[2] * 0.7])
      turned(m, mad(p, dir, -0.06), dir, 0.1, [[0, 0], [0.5, 0.5], [1.1, 1.4], [0, 2.2]], {
        sides: 4, paint: v => m.skin(0.85, 0.95).ink(mixc(pal.disc, pal.tip, v)).glow(pal.glow2, (0.55 + 0.45 * v) * open * lit),
      })
    }
  } else {
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, phi = v * Math.PI, k = figShape(a, Math.PI - phi), r = k * Math.sin(phi)
      return [Math.cos(a) * r, -Math.cos(phi) * k * 1.32, Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const eye = smooth(0.18, 0, v)
        m.skin(0.42 + eye * 0.45, 0.72, 0.15).ink(mixc(ripeTone(pal, ripe, v, 0.5), pal.tip, eye * 0.8), 0.6 + 0.4 * v).glow(pal.glow2, eye * 0.8 * ripe * lit)
      },
    })
  }
}

export function buildFig(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ spreading: 3, strangler: 2.5, rock: 2.2, umbrella: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.036, H * 0.072), ripe = ripenessOf(ctx, 0.84), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), boughs = [], twigs = []
  const arms = clamp(Math.round(g.arms ?? 5), 4, 8)

  if (plan === 'strangler') {
    for (let s = 0; s < 3; s++) {
      const a = a0 + s / 3 * TAU, N = 14
      const pts = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N, ang = a + t * 1.4, rad = r0 * mix(1.4, 0.45, Math.sin(t * Math.PI * 0.85))
        return [Math.cos(ang) * rad, t * H * 0.48, Math.sin(ang) * rad]
      })
      const tr = limbOf(G, pts, r0 * 0.65, r0 * 0.48, 0, null, false, 0.9)
      const top = tr.nodes[tr.nodes.length - 1]
      for (let k = 0; k < 2; k++) {
        const az = a + (k ? 0.65 : -0.65), b = G.limb(top.p, outDir(az, 0.92), H * rng.range(0.42, 0.56), { r0: top.r * 0.8, r1: r0 * 0.2, steps: 9, wander: 0.42, rise: 0.1, depth: 1, from: top, tip: true })
        boughs.push(b); twigs.push(b)
      }
    }
  } else {
    const hT = H * (plan === 'rock' ? 0.24 : plan === 'umbrella' ? 0.52 : 0.36)
    const trunk = G.limb([0, 0, 0], outDir(a0, plan === 'rock' ? 0.32 : 0.18), hT, { r0: r0 * 1.25, r1: r0 * 0.72, steps: 11, wander: 0.42, flare: 1.25, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < arms; i++) {
      const a = a0 + i / arms * TAU + rng.range(-0.26, 0.26), b = G.limb(top.p, outDir(a, plan === 'umbrella' ? 1.15 : 0.88), H * rng.range(0.42, 0.58), { r0: top.r * 0.65, r1: r0 * 0.22, steps: 9, wander: 0.4, rise: plan === 'umbrella' ? -0.05 : 0.12, depth: 1, from: top, tip: true })
      boughs.push(b)
      for (let k = 0; k < 2; k++) {
        const nd = G.at(b, mix(0.48, 0.9, k)), tw = G.limb(nd.p, outDir(a + (k ? 0.7 : -0.7), 1.05), H * rng.range(0.22, 0.36), { r0: nd.r * 0.65, r1: H * 0.005, steps: 6, wander: 0.38, depth: 2, from: nd, tip: true })
        twigs.push(tw)
      }
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 4, pale: 0.52, glow: 0.1 })
  const stemEnd = m.n

  // Lush deeply-incised 5-lobed palmate fig leaves along outer twigs & tips (stem: true so dense canopies stay tear-free)
  const leafSz = H * 0.135
  for (const tw of twigs) {
    for (const frac of [0.55, 0.85, 1]) {
      const nd = tw.nodes[Math.min(tw.nodes.length - 1, Math.round(frac * (tw.nodes.length - 1)))]
      m.bind(nd.flex, nd.phase)
      const count = frac === 1 ? 4 : 2
      for (let i = 0; i < count; i++) {
        const a = i / count * TAU + nd.phase * 6 + frac * 2, d = norm(add(mul(tw.dir, 0.45), [Math.cos(a), 0.45, Math.sin(a)]))
        lobedLeaf(ctx, m, safeFrame(nd.p, d, cross(d, UP)), leafSz * rng.range(0.75, 1.15), { lobes: 5, depth: 0.58, cup: 0.16, glow: 0.1, ph: nd.phase + i * 0.1, stem: true })
      }
    }
  }
  const grid = new MeshGrid(m, H)

  // Plump teardrop figs hanging along boughs and twigs, ripest dilating open at the ostiole to show glowing florets!
  const want = clamp(Math.round((g.crop ?? 16) * Math.max(0.4, ctx.detail)), 7, 24)
  const R0 = H * 0.036 * sz, placed = [], spots = []
  for (const l of [...boughs, ...twigs]) for (let j = 2; j < l.nodes.length; j++) {
    const nd = l.nodes[j]
    if (nd.p[1] > H * 0.22) spots.push({ nd, limb: l, score: rng.next() })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.8, 1.2), sl0 = r * rng.range(0.55, 1.0), ph = rng.next()
    const fRipe = clamp(ripe + rng.range(-0.22, 0.18), 0.18, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.55, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.48]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * 1.25), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.42, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const hDir = horizOut(c, ph * TAU), open = fRipe > 0.66, face = norm([hDir[0], -0.45, hDir[2]])
      const enter = open ? mad(c, mul(face, -1), r * 0.65) : add(c, [0, r * 0.82, 0])
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.7, Math.min((sl + r * 2) * 0.25, H * 0.035), ph, () => {
          sealedTube(m, [inP, snap.p, enter], { sides: 4, keepRoot: true, radius: t => r * mix(0.14, 0.24, t), paint: () => m.skin(0.35, 0.5).ink(pal.stemAt(0.6)).glow() })
          m.at(safeFrame(c, open ? face : UP), r).anchor(snap.p, DOWN)
          drawHollowFig(ctx, m, fRipe, ph * 19, open)
          m.at()
          if (fRipe > 0.72) nectarDrop(ctx, m, add(c, [0, -r * 1.02, 0]), DOWN, r * 0.16 * smooth(0.72, 1, fRipe))
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.42 }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 18. SCALEPEARLS (fruitlychee) — crimson pebbled-armour lychee panicles cracking to glowing pearl jelly!
// ---------------------------------------------------------------------------
function drawScaleLychee(ctx, m, c, face, r, ripe, seed, attachP) {
  const { pal, lit } = ctx, open = smooth(0.5, 1, ripe), nu = ctx.k(16, 8), nv = ctx.k(10, 5)
  m.at(safeFrame(c, open > 0.28 ? face : UP), r).anchor(attachP, DOWN)
  // Fast crisp turtle-shell pebbled wart bumps over the crimson/coral lychee rind
  const bumpy = (a, phi) => {
    const sb = Math.sin(phi), w = Math.sin(a * 8 + phi * 10 + seed * 5) * Math.sin(a * 8 - phi * 10 + seed * 3)
    return 0.9 + 0.18 * Math.abs(w) ** 0.72 * (0.45 + 0.55 * sb)
  }
  if (open > 0.28) {
    // Cracked pebbled armour shell opening wide to bare the pearlescent translucent white jelly orb inside!
    splitHull(m, nu, nv, 3, 6, {
      openAngle: mix(0.72, 1.38, open), thick: 0.13, stretch: 1.08, shape: bumpy,
      paint: ({ zone, s, a, phi }) => {
        if (zone === 0) {
          const bump = bumpy(a, phi) - 0.9
          m.skin(0.26, 0.65).ink(tint(mixc(ripeTone(pal, ripe, s, 0.55), pal.rim, bump * 2.0), 0.9), 0.6 + 0.4 * s).glow(pal.glow, bump * 1.45 * ripe * lit)
        } else {
          m.skin(0.5, 0.6).ink(mixc(pal.rim, pal.tip, 0.65)).glow(pal.glow, 0.2 * lit)
        }
      },
    })
    // Glossy dark veined seed & pith column anchored deep inside the bottom shell wall (`-1.06`) so nothing ever floats!
    innerCore(ctx, m, -1.06, 0.18, 0.14, 0.55)
    turned(m, [0, -0.34, 0], UP, 0.36, CLOSED_SEED, {
      sides: 6, paint: v => m.skin(0.25, 0.95, 0.2).ink(pal.base).glow(pal.glow, (0.28 + 0.42 * v) * lit),
    })
    // Gleaming pearlescent white translucent lychee jelly sphere (`glass`) snugly seated into the shell cup
    surface(m, ctx.k(14, 8), ctx.k(9, 5), (u, v) => {
      const a = u * TAU, b = v * Math.PI
      return [Math.cos(a) * Math.sin(b) * 0.84, -Math.cos(b) * 0.94, Math.sin(a) * Math.sin(b) * 0.84]
    }, {
      loop: true, glass: true,
      paint: () => m.skin(0.78, 1, 0.55).ink(mixc(pal.tip, [0.96, 0.97, 1], 0.55)).glow(pal.glow2, 0.42 * open * lit),
    })
  } else {
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, phi = v * Math.PI, k = bumpy(a, phi)
      return [Math.cos(a) * Math.sin(phi) * k, -Math.cos(phi) * k * 1.08, Math.sin(a) * Math.sin(phi) * k]
    }, {
      loop: true,
      paint: (u, v) => {
        const bump = bumpy(u * TAU, v * Math.PI) - 0.9
        m.skin(0.26, 0.65).ink(tint(mixc(ripeTone(pal, ripe, v, 0.55), pal.rim, bump * 2.0), 0.9), 0.6 + 0.4 * v).glow(pal.glow, bump * 1.45 * ripe * lit)
      },
    })
  }
  m.at()
}

export function buildLychee(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ dome: 3, vase: 2.5, weeping: 2.2, multi: 2 }))
  const r0 = clamp(H * g.girth, H * 0.028, H * 0.062), ripe = ripenessOf(ctx, 0.84), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), boughs = [], twigs = []
  const nT = plan === 'multi' ? 3 : 1, arms = clamp(Math.round(g.arms ?? 6), 4, 8)

  for (let t = 0; t < nT; t++) {
    const aT = a0 + t / nT * TAU, tr = G.limb([Math.cos(aT) * r0 * (nT > 1 ? 0.9 : 0), 0, Math.sin(aT) * r0 * (nT > 1 ? 0.9 : 0)], outDir(aT, nT > 1 ? 0.25 : 0.14), H * rng.range(0.38, 0.5), { r0: r0 * (nT > 1 ? 0.72 : 1.1), r1: r0 * 0.55, steps: 11, wander: 0.28, flare: 0.95, tip: false })
    const top = tr.nodes[tr.nodes.length - 1], nb = Math.max(2, Math.round(arms / nT) + (nT > 1 ? 1 : 0))
    for (let i = 0; i < nb; i++) {
      const a = aT + (nT > 1 ? ((i / Math.max(1, nb - 1)) - 0.5) * 2.2 : i / nb * TAU) + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      const b = G.limb(top.p, outDir(a, plan === 'dome' ? 0.98 : 0.76), H * rng.range(0.4, 0.54), { r0: top.r * 0.66, r1: r0 * 0.2, steps: 9, wander: 0.28, bend: plan === 'weeping' ? [mul(side, -1), 1.25] : undefined, rise: 0.14, depth: 1, from: top, tip: true })
      boughs.push(b)
      for (let k = 0; k < 2; k++) {
        const nd = G.at(b, mix(0.48, 0.92, k)), tw = G.limb(nd.p, outDir(a + (k ? 0.72 : -0.72), 1.08), H * rng.range(0.22, 0.36), { r0: nd.r * 0.62, r1: H * 0.004, steps: 6, wander: 0.28, depth: 2, from: nd, tip: true })
        twigs.push(tw)
      }
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 5, dark: 0.85, glow: 0.1 })
  const stemEnd = m.n

  // Lush glossy pinnate lychee leaf sprays along twigs
  const leafL = H * 0.092
  foliageCanopy(ctx, m, twigs, leafL, leafL * 0.34, { per: 4, curl: 0.42, glow: 0.08 })
  const grid = new MeshGrid(m, H)

  // Heavy abundant hanging panicle clusters of 5–7 pebbled crimson lychees
  const want = clamp(Math.round((g.crop ?? 12) * Math.max(0.45, ctx.detail)), 7, 16)
  const R0 = H * 0.028 * sz, placed = [], spots = []
  for (const tw of twigs) {
    for (const frac of [0.52, 0.8, 0.96]) {
      const nd = tw.nodes[Math.min(tw.nodes.length - 1, Math.max(1, Math.round(frac * (tw.nodes.length - 1))))]
      if (nd.p[1] > H * 0.24) spots.push({ nd, limb: tw, score: rng.next() + frac * 0.45 })
    }
  }
  for (const b of boughs) {
    const nd = b.nodes[Math.floor(b.nodes.length * 0.75)]
    if (nd && nd.p[1] > H * 0.26) spots.push({ nd, limb: b, score: rng.next() * 0.7 })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const ph = rng.next(), out = horizOut(nd.p, ph * TAU)
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const inP = stalkStart(snap, H)
    for (const [sc, dropMul] of [[1, 1], [1, 1.38], [0.8, 1.2]]) {
      const r = R0 * sc * rng.range(0.86, 1.12), bound = r * 2.35
      const cen = add(snap.p, [out[0] * r * 1.25, -r * 2.65 * dropMul, out[2] * r * 1.25])
      if (!fruitFits(cen, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r * 2.2 })) continue
      const count = rng.int(5, 7), tilt = norm(sub(cen, snap.p))
      const collar = Math.min(Math.max(r * 0.72, H * 0.022), H * 0.028)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, r * 6.2 * dropMul, Math.min(r * 1.6, H * 0.04), ph, () => {
          const spineStart = mad(snap.p, tilt, r * 1.28 * dropMul), spineEnd = mad(spineStart, tilt, r * 2.9)
          sealedTube(m, [inP, snap.p, spineStart, spineEnd], { sides: 4, keepRoot: true, radius: () => r * 0.12, paint: () => m.skin(0.3, 0.45).ink(pal.stemAt(0.65)).glow() })
          for (let k = 0; k < count; k++) {
            const t = (k + 0.35) / count, a = k * GOLDEN + ph * 9, rad = r * (1.1 + 0.5 * Math.sin(t * Math.PI))
            const spP = lerp(spineStart, spineEnd, t), lc = add(spP, [Math.cos(a) * rad, -r * 0.78, Math.sin(a) * rad])
            const lR = r * rng.range(0.86, 1.14), lRipe = clamp(ripe + (k % 2 ? 0.16 : -0.18), 0.2, 1)
            const hDir = horizOut(lc, ph * TAU + k), face = norm([hDir[0], 0.15, hDir[2]])
            const enter = smooth(0.5, 1, lRipe) > 0.28 ? add(lc, add(mul(face, -lR * 0.4), [0, lR * 0.52, 0])) : add(lc, [0, lR * 0.7, 0])
            sealedTube(m, [spP, enter], { sides: 3, keepRoot: true, radius: () => r * 0.09, paint: () => m.skin(0.35, 0.45).ink(pal.stemAt(0.7)).glow() })
            drawScaleLychee(ctx, m, lc, face, lR, lRipe, ph * 17 + k, snap.p)
          }
        })
      }, H * 0.025)
      if (ok) { placed.push({ c: cen, r: bound }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 19. ORBITVINES (fruitpassionfruit) — striped-corona passionflowers & jelly-sac egg passionfruits
// ---------------------------------------------------------------------------
function drawPassionflowerHead(ctx, m, o, dir, R, attachP) {
  const { pal, lit } = ctx, f = safeFrame(o, dir)
  m.at(f, R).anchor(attachP, dir)
  turned(m, [0, -0.06, 0], UP, 0.18, [[0, 0], [0.85, 0.25], [1, 0.55], [0, 0.75]], { sides: 6, paint: () => m.skin(0.5, 0.6).ink(pal.leafAt(0.45)).glow() })
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    surface(m, 3, 4, (u, v) => {
      const s = (u - 0.5) * 2, w = 0.24 * Math.sin(Math.PI * (0.1 + v * 0.88)) ** 0.7
      return [out[0] * (0.04 + v * 0.98) + side[0] * s * w, 0.03 - v * v * 0.16, out[2] * (0.04 + v * 0.98) + side[2] * s * w]
    }, {
      thin: true,
      paint: (u, v) => m.skin(0.8, 0.55).ink(mixc(pal.rim, pal.tip, 0.45 + 0.35 * v), 0.75 + 0.25 * v).glow(pal.glow, (1 - v) * 0.35 * lit),
    })
  }
  const nf = ctx.count(16) + 12
  for (let i = 0; i < nf; i++) {
    const a = i / nf * TAU, out = [Math.cos(a), 0, Math.sin(a)]
    sealedTube(m, [[out[0] * 0.05, 0.04, out[2] * 0.05], [out[0] * 0.52, 0.14, out[2] * 0.52], [out[0] * 0.94, 0.08, out[2] * 0.94]], {
      sides: 3, keepRoot: true, cap: 'point', radius: t => 0.032 * (1.1 - t * 0.75),
      paint: t => {
        const band = Math.sin(t * Math.PI * 3) ** 2
        m.skin(0.75, 0.9, 0.3).ink(mixc(pal.throat, pal.disc, band)).glow(band > 0.5 ? pal.glow2 : pal.glow, (0.35 + 0.65 * band) * lit)
      },
    })
  }
  sealedTube(m, [[0, 0, 0], [0, 0.44, 0]], { sides: 5, keepRoot: true, radius: () => 0.075, paint: t => m.skin(0.6, 0.75).ink(pal.leafAt(0.6)).glow(pal.glow, 0.4 * t * lit) })
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * TAU + 0.4, end = [Math.cos(a) * 0.36, 0.58, Math.sin(a) * 0.36]
    sealedTube(m, [[0, 0.42, 0], [Math.cos(a) * 0.2, 0.58, Math.sin(a) * 0.2], end], { sides: 4, keepRoot: true, radius: () => 0.042, paint: () => m.skin(0.65, 0.85).ink(pal.throat).glow(pal.glow2, 0.75 * lit) })
    turned(m, end, norm(sub(end, [0, 0.4, 0])), 0.09, CLOSED_BALL, { sides: 5, paint: () => m.skin(0.7, 0.95).ink(pal.tip).glow(pal.glow2, 0.95 * lit) })
  }
  m.at()
}

function drawPassionfruit(ctx, m, ripe, seed, isOpen = ripe > 0.68) {
  const { pal, lit } = ctx, split = smooth(0.5, 1, ripe), nu = ctx.k(20, 10), nv = ctx.k(12, 6)
  const wrink = (a, phi) => 1 + 0.035 * split * Math.sin(a * 9 + seed) * Math.sin(phi * 7) * Math.sin(phi)
  if (isOpen) {
    splitHull(m, nu, nv, 4, 8, {
      openAngle: mix(0.52, 1.18, split), thick: 0.16, stretch: 1.18, shape: wrink,
      paint: ({ zone, s, a }) => {
        if (zone === 0) m.skin(0.35, 0.92, 0.22).ink(ripeTone(pal, ripe, s, 0.5 + 0.5 * Math.cos(a + seed)), 0.6 + 0.4 * s).glow(pal.glow, 0.08 * ripe * lit)
        else if (zone === 1) m.skin(0.55, 0.55).ink(mixc(pal.rim, pal.tip, 0.7)).glow(pal.glow, 0.25 * lit)
        else m.skin(0.72, 0.85).ink(mixc(pal.disc, pal.tip, 0.55)).glow(pal.glow2, 0.58 * split * lit)
      },
    })
    const nSacs = ctx.count(16) + 12
    for (let i = 0; i < nSacs; i++) {
      const q = Math.sqrt((i + 0.35) / nSacs), a = i * GOLDEN + seed * 4, phi = q * 1.12, rIn = 0.84
      const p = [Math.cos(a) * Math.sin(phi) * rIn, -Math.cos(phi) * rIn * 1.18, Math.sin(a) * Math.sin(phi) * rIn]
      const dir = norm([-p[0] * 0.5, 0.9, -p[2] * 0.5])
      turned(m, mad(p, dir, -0.05), dir, 0.075, CLOSED_SEED, { sides: 4, paint: () => m.skin(0.2, 0.9).ink([0.04, 0.03, 0.04]).glow() })
      m.glass(true)
      turned(m, mad(p, dir, -0.08), dir, 0.16, CLOSED_BALL, {
        sides: 5, paint: v => m.skin(0.8, 1, 0.25).ink(mixc(pal.disc, pal.tip, 0.5 + 0.4 * v)).glow(pal.glow2, (0.58 + 0.42 * v) * split * lit),
      })
      m.glass(false)
    }
  } else {
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, phi = v * Math.PI, k = wrink(a, phi)
      return [Math.cos(a) * Math.sin(phi) * k * 0.95, -Math.cos(phi) * k * 1.18, Math.sin(a) * Math.sin(phi) * k * 0.95]
    }, {
      loop: true,
      paint: (u, v) => m.skin(0.35, 0.92, 0.22).ink(ripeTone(pal, ripe, v, 0.5 + 0.5 * Math.cos(u * TAU + seed)), 0.6 + 0.4 * v).glow(pal.glow, 0.1 * ripe * lit),
    })
  }
}

export function buildPassionfruit(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ arch: 3, spire: 2.5, curtain: 2.2, mound: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.014, H * 0.034), ripe = ripenessOf(ctx, 0.82), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), vines = []

  if (plan === 'spire') {
    for (let s = 0; s < 2; s++) {
      const N = 22, pts = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N, a = a0 + s * Math.PI + t * TAU * 2.2, rad = H * mix(0.18, 0.05, t)
        return [Math.cos(a) * rad, t * H * 0.94, Math.sin(a) * rad]
      })
      vines.push(limbOf(G, pts, r0 * 1.05, r0 * 0.36, 0, null, false, 0.95))
    }
  } else if (plan === 'mound') {
    for (let i = 0; i < 5; i++) {
      const a = a0 + i / 5 * TAU + rng.range(-0.25, 0.25), side = [-Math.sin(a), 0, Math.cos(a)]
      vines.push(G.limb([Math.cos(a) * r0, 0, Math.sin(a) * r0], outDir(a, 0.52), H * rng.range(0.75, 1.08), { r0: r0 * 0.95, r1: r0 * 0.32, steps: 14, wander: 0.45, bend: [mul(side, -1), 1.38], flare: 0.8, depth: 0, tip: true }))
    }
  } else if (plan === 'curtain') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.15), H * 0.84, { r0: r0 * 1.4, r1: r0 * 0.65, steps: 12, wander: 0.35, flare: 0.9, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < 6; i++) {
      const a = a0 + i / 6 * TAU, side = [-Math.sin(a), 0, Math.cos(a)]
      vines.push(G.limb(top.p, outDir(a, 0.58), H * rng.range(0.55, 0.78), { r0: top.r * 0.52, r1: r0 * 0.22, steps: 12, wander: 0.35, bend: [mul(side, -1), 1.72], depth: 1, from: top, tip: true }))
    }
  } else {
    const span = H * 0.42, out = [Math.cos(a0), 0, Math.sin(a0)], side = [-Math.sin(a0), 0, Math.cos(a0)]
    for (const s of [-1, 1]) {
      const pts = curve([
        mul(out, s * span),
        add(mul(out, s * span * 0.92), add(mul(side, s * H * 0.07), [0, H * 0.46, 0])),
        add(mul(out, s * span * 0.35), add(mul(side, -s * H * 0.05), [0, H * 0.88, 0])),
        [0, H * 0.9, 0],
      ], 16)
      const v = limbOf(G, pts, r0 * 1.15, r0 * 0.45, 0, null, false, 1.0); vines.push(v)
      for (let k = 0; k < 2; k++) {
        const nd = G.at(v, mix(0.45, 0.85, k)), az = a0 + (k ? 1.15 : -1.15)
        vines.push(G.limb(nd.p, outDir(az, 1.15), H * rng.range(0.32, 0.48), { r0: nd.r * 0.6, r1: r0 * 0.22, steps: 8, wander: 0.42, rise: -0.25, depth: 1, from: nd, tip: true }))
      }
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 5, dark: 0.8, glow: 0.14 })
  const stemEnd = m.n

  // Pass 1: all 3-lobed passionfruit leaves & coiled spring tendrils
  const leafSz = H * 0.135, placed = [], flowerSpots = []
  for (const v of vines) {
    const step = Math.max(2, Math.floor(v.nodes.length / 5))
    for (let j = 2; j < v.nodes.length; j += step) {
      const nd = v.nodes[j], hOut = horizOut(nd.p, j * 1.9 + nd.phase * 6), out = norm([hOut[0], 0.72, hOut[2]]), side = perp(out)
      m.bind(nd.flex, nd.phase)
      lobedLeaf(ctx, m, safeFrame(mad(nd.p, out, nd.r * 0.35), norm(add(out, mul(side, j % 2 ? 0.5 : -0.5))), side), leafSz * rng.range(0.75, 1.15), { lobes: 3, depth: 0.56, cup: 0.18, glow: 0.14, ph: nd.phase + j * 0.1, stem: true })
      if (j % 4 === 0) {
        const tN = 14, raw = [], tL = H * 0.13; let tp = mad(nd.p, UP, nd.r * 0.6), td = norm(add(side, [0, 0.6, 0]))
        for (let q = 0; q <= tN; q++) { raw.push(tp); tp = mad(tp, td, tL / tN) }
        const tfs = frames(raw), tpts = tfs.map((f, q) => { const u = q / tN, aa = u * TAU * 4, tr = tL * 0.08 * smooth(0.25, 0.6, u); return add(f.o, add(mul(f.x, Math.cos(aa) * tr), mul(f.z, Math.sin(aa) * tr))) })
        m.at(); sealedTube(m, tpts, { sides: 3, keepRoot: true, cap: 'point', radius: u => r0 * 0.14 * (1 - u * 0.6), paint: u => m.root(tpts[Math.round(u * tN)], UP, false).bind(nd.flex, nd.phase).flex(tL * 0.2, u, nd.phase).skin(0.6, 0.65).ink(pal.leafAt(0.45)).glow(pal.glow, u * 0.45 * lit) })
      }
      if (j % 4 === 2 && nd.p[1] > H * 0.28) flowerSpots.push({ nd, limb: v, out, j })
    }
  }
  const grid = new MeshGrid(m, H)

  // Pass 2: striped-corona passionflowers (pedicel + flower unified on snapped vine bark, clear of all leaves!)
  for (const { nd, limb, out, j } of flowerSpots) {
    const snap = grid.snapStem(mad(nd.p, out, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const fR = H * 0.068, inP = stalkStart(snap, H), collar = Math.min(Math.max(r0 * 0.9, H * 0.022), H * 0.026)
    for (const reach of [0.65, 1.05]) {
      const fP = mad(snap.p, out, fR * reach)
      if (!fruitFits(fP, fR * 1.1, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + fR })) continue
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        sitFruit(m, snap.p, out, snap.flex, snap.phase, () => {
          sealedTube(m, [inP, snap.p, fP], { sides: 4, keepRoot: true, radius: () => r0 * 0.18, paint: () => m.skin(0.45, 0.5).ink(pal.leafAt(0.4)).glow() })
          drawPassionflowerHead(ctx, m, fP, out, fR, snap.p)
        })
      }, H * 0.05)
      if (ok) { placed.push({ c: fP, r: fR * 1.15 }); break }
    }
  }

  // Pass 3: abundant glossy hanging egg passionfruits, ripest split outward to show glowing amber jelly sacs!
  const want = clamp(Math.round((g.crop ?? 12) * Math.max(0.45, ctx.detail)), 6, 16)
  const R0 = H * 0.048 * sz, spots = []
  for (const v of vines) for (let j = 2; j < v.nodes.length - 1; j++) {
    const nd = v.nodes[j]
    if (nd.p[1] > H * 0.22) spots.push({ nd, limb: v, score: rng.next() })
  }
  spots.sort((a, b) => b.score - a.score)
  let count = 0
  for (const { nd, limb } of spots) {
    if (count >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const ph = rng.next(), pRipe = clamp(ripe + rng.range(-0.2, 0.18), 0.2, 1), inP = stalkStart(snap, H)
    for (const [sc, slMul] of [[1, 1], [1, 1.48], [0.82, 1.25]]) {
      const r = R0 * sc * rng.range(0.84, 1.14), sl = r * rng.range(0.85, 1.55) * slMul
      const c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * 1.15), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.4, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const hDir = horizOut(c, ph * TAU), face = norm([hDir[0], 0.16, hDir[2]]), split = pRipe > 0.68
      const enter = split ? add(c, add(mul(face, -r * 0.5), [0, r * 0.84, 0])) : add(c, [0, r * 0.9, 0])
      const collar = Math.min(Math.max(r * 0.5, H * 0.022), H * 0.028)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.5, Math.min((sl + r * 2) * 0.28, H * 0.04), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, enter, 0.5), enter], { sides: 4, keepRoot: true, radius: () => r * 0.11, paint: () => m.skin(0.35, 0.45).ink(pal.leafAt(0.45)).glow() })
          calyxStar(ctx, m, add(enter, [0, r * 0.08, 0]), UP, r * 0.42, { n: 3, spread: 0.92, len: 1.45, glow: 0.2 })
          m.at(safeFrame(c, split ? face : UP), r).anchor(snap.p, DOWN)
          drawPassionfruit(ctx, m, pRipe, ph * 19, split)
          m.at()
          if (pRipe > 0.72) nectarDrop(ctx, m, add(c, add(mul(face, split ? -r * 0.18 : 0), [0, -r * 0.92, 0])), DOWN, r * 0.15 * smooth(0.72, 1, pRipe))
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.4 }); count++; break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 20. FIVEFINS (fruitstarfruit) — razor-sharp 5-winged crystal carambola stars with crisp fibre-optic rims!
// ---------------------------------------------------------------------------
function drawStarfruit(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, split = smooth(0.65, 1, ripe), nu = ctx.k(40, 20), nv = ctx.k(14, 7)
  // Internal blazing 5-pointed seed-star pith column visible straight through the crystal carambola fins!
  innerCore(ctx, m, -1.18, 1.35, 0.08, 0.6 + ripe * 0.4)
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + seed
    for (let j = 0; j < 2; j++) {
      const y = mix(-0.46, 0.46, j)
      sealedTube(m, [[0, y, 0], [Math.cos(a) * 0.34, y, Math.sin(a) * 0.34]], { sides: 3, keepRoot: true, radius: () => 0.036, paint: () => m.skin(0.8, 0.92).ink(pal.tip).glow(pal.glow2, (0.55 + ripe * 0.45) * lit) })
      turned(m, [Math.cos(a) * 0.25, y, Math.sin(a) * 0.25], [Math.cos(a), 0, Math.sin(a)], 0.11, CLOSED_SEED, {
        sides: 4, paint: () => m.skin(0.78, 0.95).ink(pal.tip).glow(pal.glow2, (0.65 + ripe * 0.35) * lit),
      })
    }
  }
  // RAZOR-SHARP 5-WINGED STARFRUIT (CARAMBOLA): deep 0.24 valleys flaring to 1.20 knife-sharp fibre-optic fin edges!
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const star = Math.max(0, Math.cos(a * 5 + seed * 5)) ** 1.6
    const r = (0.24 + 0.96 * star) * Math.max(0, sb) ** 0.76
    return [Math.cos(a) * r, -Math.cos(b) * 1.48, Math.sin(a) * r]
  }, {
    loop: true, glass: true,
    paint: (u, v) => {
      const a = u * TAU, fin = Math.max(0, Math.cos(a * 5 + seed * 5)) ** 2.6
      // Crisp glowing fibre-optic highlight STRICTLY on the knife-edge of all 5 fins (zero blur on broad fin faces!)
      const edge = smooth(0.78, 0.99, fin)
      const col = mixc(glassTint(pal, ripe, v, fin), pal.tip, edge * 0.65)
      m.skin(0.88 - edge * 0.3, 0.98, 0.28).ink(col, 0.7 + 0.3 * fin).glow(pal.glow2, edge * edge * (0.55 + ripe * 0.45) * lit)
    },
  })
  if (split > 0.28) nectarDrop(ctx, m, [0, -1.42, 0], DOWN, 0.16 * split)
}

export function buildStarfruit(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ umbrella: 3, tiered: 2.5, vase: 2.2, weeping: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.024, H * 0.054), ripe = ripenessOf(ctx, 0.84), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), boughs = [], twigs = []
  const arms = clamp(Math.round(g.arms ?? 6), 4, 9)

  const hT = H * (plan === 'tiered' ? 0.86 : plan === 'vase' ? 0.38 : 0.54)
  const trunk = G.limb([0, 0, 0], outDir(a0, 0.14), hT, { r0: r0 * 1.12, r1: r0 * (plan === 'tiered' ? 0.22 : 0.6), steps: 12, wander: 0.24, flare: 0.95, tip: plan === 'tiered' })
  const tiers = plan === 'tiered' ? 4 : 1
  for (let j = 0; j < tiers; j++) {
    const nd = plan === 'tiered' ? G.at(trunk, mix(0.36, 0.9, j / (tiers - 1))) : trunk.nodes[trunk.nodes.length - 1]
    const n = plan === 'tiered' ? Math.max(3, Math.round(arms * mix(0.85, 0.45, j / tiers))) : arms
    for (let i = 0; i < n; i++) {
      const a = a0 + j * 1.1 + i / n * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * (plan === 'tiered' ? mix(0.46, 0.22, j / tiers) : rng.range(0.42, 0.58))
      const b = G.limb(nd.p, outDir(a, plan === 'vase' ? 0.78 : 1.15), L, { r0: nd.r * 0.62, r1: r0 * 0.16, steps: 9, wander: 0.26, bend: plan === 'weeping' ? [mul(side, -1), 1.3] : undefined, rise: plan === 'umbrella' ? -0.1 : 0.12, depth: 1, from: nd, tip: true })
      boughs.push(b)
      for (let k = 0; k < 2; k++) {
        const q = G.at(b, mix(0.45, 0.88, k)), tw = G.limb(q.p, outDir(a + (k ? 0.7 : -0.7), 1.15), L * 0.42, { r0: q.r * 0.6, r1: H * 0.004, steps: 6, wander: 0.28, depth: 2, from: q, tip: true })
        twigs.push(tw)
      }
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 5, dark: 0.86, glow: 0.12 })
  const stemEnd = m.n

  // Lush pinnate starfruit leaf sprays along twigs
  const leafL = H * 0.082
  foliageCanopy(ctx, m, twigs, leafL, leafL * 0.38, { per: 4, glow: 0.08 })
  const grid = new MeshGrid(m, H)

  // Hanging razor-winged crystal starfruits beneath boughs & twigs
  const want = clamp(Math.round((g.crop ?? 18) * Math.max(0.4, ctx.detail)), 7, 24)
  const R0 = H * 0.04 * sz, placed = [], spots = []
  for (const l of [...twigs, ...boughs]) for (let j = 2; j < l.nodes.length; j++) {
    const nd = l.nodes[j]
    if (nd.p[1] > H * 0.22) spots.push({ nd, limb: l, score: rng.next() })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.8, 1.2), sl0 = r * rng.range(0.88, 1.75), ph = rng.next()
    const sRipe = clamp(ripe + rng.range(-0.22, 0.16), 0.18, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.55, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.45]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * 1.4), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.6, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * 1.18)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 3.1, Math.min((sl + r * 2.6) * 0.32, H * 0.042), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, top, 0.5), top], { sides: 4, keepRoot: true, radius: () => r * 0.09, paint: () => m.skin(0.35, 0.45).ink(pal.stemAt(0.68)).glow() })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawStarfruit(ctx, m, sRipe, ph * 17)
          m.at()
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.6 }); break }
    }
  }
  m.at()
}
