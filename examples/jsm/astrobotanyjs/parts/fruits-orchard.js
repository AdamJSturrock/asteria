// Orchard fruit families: apple (Mirrorpomes), pear (Dropbells), cherry (Twinlamps), citrus (Sunwheels), mango (Swingdrapes).
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, table, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import {
  barkLimbs, calyxStar, cleanPath, CLOSED_BALL, CLOSED_DROP, CLOSED_SEED, DOWN, foliageCanopy, fruitFits,
  fruitLeaf, glassTint, groundFeet, groundRoots, hangFruit, innerCore, leafRosette, limbOf, MeshGrid, mixc,
  nectarDrop, outDir, placePart, ripenessOf, ripeTone, safeFrame, seal, sealedTube, sitFruit, stalkStart,
  tinyBlossom, tint, UP,
} from './fruits-core.js'

/** Build a branched orchard skeleton from a trunk + recursive forks, returning { sk, boughs, twigs }. */
function orchardSkeleton(rng, H, r0, g, plan) {
  const G = new Grower(rng), boughs = [], twigs = [], a0 = rng.range(0, TAU)
  const arms = clamp(Math.round(g.arms ?? 5), 3, 9), spread = clamp(g.spread ?? 0.65, 0.25, 1), lean = clamp(g.lean ?? 0.2, 0, 0.7)
  const addBough = (from, d, L, rad, level, maxLvl, rise) => {
    const l = G.limb(from.p, d, L, { r0: rad, r1: rad * (level >= maxLvl ? 0.34 : 0.62), steps: level ? 7 : 10, wander: 0.34, rise, depth: level + 1, from, tip: level >= maxLvl })
    if (level >= maxLvl) twigs.push(l); else boughs.push(l)
    if (level < maxLvl) {
      const k = level === 0 ? rng.int(2, 3) : 2
      for (let i = 0; i < k; i++) {
        const nd = G.at(l, mix(0.45, 0.96, (i + 0.5) / k))
        const az = a0 + i * GOLDEN + level * 1.4 + rng.range(-0.35, 0.35), x = perp(nd.dir)
        const side = add(mul(x, Math.cos(az)), mul(cross(nd.dir, x), Math.sin(az)))
        const ndir = norm(add(mul(nd.dir, 0.7), add(mul(side, mix(0.45, 0.95, spread)), [0, rise * 0.4, 0])))
        addBough(nd, ndir, L * rng.range(0.55, 0.78), nd.r * 0.72, level + 1, maxLvl, rise * 0.8)
      }
    }
  }

  if (plan === 'twin' || plan === 'multi') {
    const nT = plan === 'multi' ? rng.int(2, 3) : 2
    for (let t = 0; t < nT; t++) {
      const a = a0 + t / nT * TAU + rng.range(-0.25, 0.25)
      const trunk = G.limb([Math.cos(a) * r0 * 0.9, 0, Math.sin(a) * r0 * 0.9], outDir(a, 0.22 + lean * 0.2), H * rng.range(0.36, 0.48), { r0: r0 * 0.82, r1: r0 * 0.54, steps: 11, wander: 0.32, flare: 0.9, tip: false })
      const top = trunk.nodes[trunk.nodes.length - 1], nb = Math.max(2, Math.round(arms / nT) + 1)
      for (let i = 0; i < nb; i++) {
        const az = a + ((i / Math.max(1, nb - 1)) - 0.5) * 1.9 + rng.range(-0.2, 0.2)
        addBough(top, outDir(az, mix(0.55, 1.05, spread)), H * rng.range(0.32, 0.46), top.r * 0.68, 0, 1, 0.15)
      }
    }
  } else if (plan === 'espalier' || plan === 'tiered' || plan === 'pyramidal') {
    const hT = H * (plan === 'pyramidal' ? 0.92 : 0.82)
    const trunk = G.limb([0, 0, 0], outDir(a0, lean * 0.18), hT, { r0: r0 * 1.05, r1: r0 * 0.22, steps: 14, wander: 0.22, flare: 0.95, tip: plan === 'pyramidal' })
    const tiers = plan === 'espalier' ? 3 : 4
    for (let j = 0; j < tiers; j++) {
      const v = mix(0.32, 0.88, j / Math.max(1, tiers - 1)), nd = G.at(trunk, v)
      const n = plan === 'espalier' ? 2 : Math.max(3, Math.round(arms * mix(0.85, 0.45, j / tiers)))
      for (let i = 0; i < n; i++) {
        const az = plan === 'espalier' ? a0 + i * Math.PI + rng.range(-0.12, 0.12) : a0 + j * 1.1 + i / n * TAU + rng.range(-0.22, 0.22)
        const tilt = plan === 'pyramidal' ? mix(0.95, 0.52, j / tiers) : 1.25
        const L = H * mix(0.46, 0.18, j / tiers) * mix(0.75, 1.15, spread)
        addBough(nd, outDir(az, tilt), L, nd.r * 0.62, 0, 1, plan === 'pyramidal' ? 0.35 : -0.05)
      }
    }
  } else if (plan === 'weeping' || plan === 'umbrella' || plan === 'fountain') {
    const hT = H * (plan === 'fountain' ? 0.26 : 0.56)
    const trunk = G.limb([0, 0, 0], outDir(a0, lean * 0.32), hT, { r0: r0 * 1.1, r1: r0 * 0.62, steps: 12, wander: 0.3, flare: 0.95, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < arms; i++) {
      const a = a0 + i / arms * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * mix(0.44, 0.62, spread) * rng.range(0.82, 1.12)
      const l = G.limb(top.p, outDir(a, plan === 'fountain' ? 0.48 : 0.72), L, { r0: top.r * 0.6, r1: top.r * 0.16, steps: 11, wander: 0.25, bend: [mul(side, -1), plan === 'weeping' ? 1.35 : 0.58], depth: 1, from: top, tip: true })
      boughs.push(l)
      for (let k = 0; k < 2; k++) {
        const nd = G.at(l, mix(0.42, 0.8, k)), az = a + (k ? 0.7 : -0.7)
        const tw = G.limb(nd.p, outDir(az, 1.15), L * rng.range(0.32, 0.48), { r0: nd.r * 0.62, r1: H * 0.004, steps: 6, wander: 0.3, rise: plan === 'weeping' ? -0.45 : 0.1, depth: 2, from: nd, tip: true })
        twigs.push(tw)
      }
    }
  } else if (plan === 'column' || plan === 'candelabra') {
    const trunk = G.limb([0, 0, 0], outDir(a0, lean * 0.16), H * (plan === 'column' ? 0.92 : 0.42), { r0: r0 * 1.1, r1: r0 * (plan === 'column' ? 0.25 : 0.66), steps: 12, wander: 0.2, flare: 0.9, tip: plan === 'column' })
    const n = Math.max(4, arms)
    for (let i = 0; i < n; i++) {
      const a = a0 + i * GOLDEN, v = plan === 'column' ? mix(0.28, 0.86, i / n) : 1
      const nd = G.at(trunk, v), side = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * (plan === 'column' ? mix(0.28, 0.14, v) : rng.range(0.42, 0.56))
      const l = G.limb(nd.p, outDir(a, plan === 'column' ? 0.75 : 1.08), L, { r0: nd.r * 0.64, r1: nd.r * 0.22, steps: 9, wander: 0.24, bend: [side, plan === 'candelabra' ? 0.88 : 0.45], depth: 1, from: nd, tip: true })
      boughs.push(l)
      for (let k = 0; k < 2; k++) {
        const q = G.at(l, mix(0.46, 0.84, k)), az = a + (k ? 0.72 : -0.72)
        const tw = G.limb(q.p, outDir(az, 1.08), L * rng.range(0.28, 0.44), { r0: q.r * 0.6, r1: H * 0.004, steps: 5, wander: 0.28, rise: 0.18, depth: 2, from: q, tip: true })
        twigs.push(tw)
      }
    }
  } else {
    // Classic spreading / dome / leaning / gnarled / globe / cathedral / shrub
    const hT = H * (plan === 'cathedral' ? 0.58 : plan === 'shrub' ? 0.16 : plan === 'gnarled' ? 0.34 : 0.42)
    const trunk = G.limb([0, 0, 0], outDir(a0, plan === 'leaning' ? 0.42 : lean * 0.3), hT, { r0: r0 * 1.12, r1: r0 * 0.66, steps: 12, wander: plan === 'gnarled' ? 0.58 : 0.34, flare: 1.0, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < arms; i++) {
      const a = a0 + i / arms * TAU + rng.range(-0.26, 0.26)
      const tilt = mix(0.42, 1.08, spread) * (plan === 'dome' || plan === 'globe' ? 0.95 : 1)
      const L = H * mix(0.32, 0.48, spread) * rng.range(0.8, 1.15)
      addBough(top, outDir(a, tilt), L, top.r * 0.66, 0, 1, plan === 'dome' ? 0.18 : 0.25)
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.12 && q.t > 0.25) q.p = [q.p[0], H * 0.12, q.p[2]]
  return { sk, boughs, twigs }
}

/** Pick candidate fruit hanging nodes from twigs and outer boughs. */
function fruitNodes(rng, boughs, twigs, H) {
  const list = []
  for (const l of [...twigs, ...boughs]) {
    const start = Math.max(1, Math.floor(l.nodes.length * 0.28))
    for (let j = start; j < l.nodes.length; j++) {
      const nd = l.nodes[j]
      if (nd.p[1] > H * 0.22) list.push({ nd, limb: l, j, score: rng.next() + (l.depth > 1 ? 0.35 : 0) })
    }
  }
  return list.sort((a, b) => b.score - a.score)
}

/** Place tip blossoms on short pedicels past the twig leaves so petals stay clear and tear-free. */
function placeTipBlossoms(ctx, m, grid, tips, stemStart, stemEnd, H, r, opts) {
  const { pal } = ctx
  tips.forEach((t, i) => {
    if (i % 3 !== 0) return
    const snap = grid.snapStem(t.p, Math.max(t.r * 3, H * 0.04), stemStart, stemEnd)
    if (!snap) return
    const dir = norm(add(t.dir, [0, 0.35, 0])), headP = mad(snap.p, dir, r * 0.85), inP = stalkStart(snap, H)
    placePart(m, grid, snap.p, Math.min(Math.max(r * 0.45, H * 0.02), H * 0.025), H * 0.0095, () => {
      sitFruit(m, snap.p, dir, snap.flex, snap.phase, () => {
        sealedTube(m, [inP, snap.p, headP], { sides: 3, keepRoot: true, radius: () => r * 0.08, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.7)).glow() })
        tinyBlossom(ctx, m, headP, dir, r, { ...opts, flex: snap.flex, ph: snap.phase })
      })
    }, H * 0.05)
  })
}

// ---------------------------------------------------------------------------
// 1. MIRRORPOMES (fruitapple) — jewel-clear mirror-glass apples with 5-star light core
// ---------------------------------------------------------------------------
function drawMirrorApple(ctx, m, ripe, seed, withLeaf) {
  const { pal, lit } = ctx, split = smooth(0.62, 1, ripe)
  // Central axis pith column so the 5 blazing star-pips are physically joined to the stalk
  innerCore(ctx, m, -0.78, 0.72, 0.08, 0.55 + ripe * 0.45)
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + seed, dir = norm([Math.cos(a), 0.1, Math.sin(a)])
    sealedTube(m, [[0, 0.04, 0], [Math.cos(a) * 0.44, -0.02, Math.sin(a) * 0.44]], {
      sides: 4, keepRoot: true, radius: t => 0.048 * (1.1 - t * 0.45),
      paint: () => m.skin(0.75, 0.9).ink(pal.tip).glow(pal.glow, (0.55 + ripe * 0.45) * lit),
    })
    turned(m, [Math.cos(a) * 0.28, -0.08, Math.sin(a) * 0.28], dir, 0.16, CLOSED_SEED, {
      sides: ctx.sides(5),
      paint: v => m.skin(0.75, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.65 + ripe * 0.35) * (0.6 + 0.4 * v) * lit),
    })
  }
  // Crystal-clear jewel-tinted mirror-glass apple body (zero wash-out glow on broad skin; sharp lit cracks & lenticels)
  const nu = ctx.k(24, 10), nv = ctx.k(14, 7)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const dimple = 1 - 0.28 * Math.exp(-((Math.PI - b) ** 2) * 5.5) - 0.17 * Math.exp(-b * b * 6.5)
    const lobes = 1 + 0.05 * Math.cos(a * 5) * sb * sb
    const starCrack = Math.abs(Math.cos(a * 2.5)) ** 14 * smooth(0.4, 0, v) * split
    const k = dimple * lobes * (1 - starCrack * 0.18)
    return [Math.cos(a) * sb * k, -Math.cos(b) * k * 0.92, Math.sin(a) * sb * k]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const a = u * TAU, side = 0.5 + 0.5 * Math.cos(a + seed * 5)
      const [c1] = cells(p[0] * 5 + seed * 7, p[1] * 5, p[2] * 5)
      const lenticel = smooth(0.2, 0.06, c1)
      const star = Math.abs(Math.cos(a * 2.5)) ** 16 * smooth(0.45, 0, v) * split
      const col = mixc(glassTint(pal, ripe, v, side), pal.tip, lenticel * 0.35 + star * 0.7)
      m.skin(0.79 - lenticel * 0.18, 0.98, 0.45).ink(col, 0.65 + 0.35 * smooth(-1, 0.4, p[1])).glow(star > 0.2 ? pal.glow2 : pal.glow, (star * 0.85 + lenticel * ripe * 0.22) * lit)
    },
  })
  // Classic tiny apple stalk-leaf tucked beside the top dimple (inside hangFruit so it swings with the apple!)
  if (withLeaf) {
    const la = seed * 3.7, out = [Math.cos(la), 0, Math.sin(la)], side = [-Math.sin(la), 0, Math.cos(la)]
    surface(m, 2, 4, (u, v) => {
      const s = (u - 0.5) * 2, w = 0.28 * Math.sin(Math.PI * (0.1 + v * 0.88)) ** 0.7
      return [out[0] * (0.04 + v * 0.82) + side[0] * s * w, 0.72 + v * 0.36 - v * v * 0.22, out[2] * (0.04 + v * 0.82) + side[2] * s * w]
    }, {
      thin: true,
      paint: (u, v) => m.skin(0.55, 0.6).ink(pal.leafAt(0.22 + v * 0.42), 0.7 + 0.3 * v).glow(),
    })
  }
  calyxStar(ctx, m, [0, -0.76, 0], DOWN, 0.28, { n: 5, spread: 0.72, len: 1.25, glow: 0.45 * ripe })
  if (split > 0.3) nectarDrop(ctx, m, [0, -0.78, 0], DOWN, 0.15 * split)
}

export function buildApple(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ spreading: 3, leaning: 2.2, espalier: 2, twin: 2 }))
  const r0 = clamp(H * g.girth, H * 0.028, H * 0.068), baseRipe = ripenessOf(ctx, 0.78), sz = clamp(g.fruitSize ?? 1, 0.5, 1.8)
  const { sk, boughs, twigs } = orchardSkeleton(rng, H, r0, g, plan)
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 7, glow: 0.15 })
  const stemEnd = m.n

  const leafL = H * 0.082, leafW = leafL * 0.6
  foliageCanopy(ctx, m, twigs, leafL, leafW, { per: 4, serr: 0.1, glow: 0.08 })
  const grid = new MeshGrid(m, H)

  const want = clamp(Math.round((g.crop ?? 18) * Math.max(0.35, ctx.detail)), 6, 26)
  const R0 = H * 0.046 * sz, placed = [], cands = fruitNodes(rng, boughs, twigs, H)
  for (const { nd, limb } of cands) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.78, 1.18), sl0 = r * rng.range(0.8, 1.35), ph = rng.next()
    const ripe = clamp(baseRipe + rng.range(-0.18, 0.15), 0.15, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.52, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.48]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.18, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r * 0.9 })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * 0.52)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.1, Math.min((sl + r * 2) * 0.3, H * 0.04), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, top, 0.5), top], { sides: ctx.sides(5), keepRoot: true, radius: t => r * mix(0.085, 0.06, t) * (1 + 0.45 * smooth(0.8, 1, t)), paint: () => m.skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawMirrorApple(ctx, m, ripe, ph * 17, placed.length % 2 === 0)
          m.at()
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.18 }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 2. DROPBELLS (fruitpear) — true teardrop pears with glowing bell-chime mouths & clappers
// ---------------------------------------------------------------------------
const PEAR_R = [[0, 0], [0.06, 0.34], [0.16, 0.86], [0.28, 1.04], [0.44, 0.86], [0.62, 0.5], [0.78, 0.38], [0.92, 0.2], [1, 0]]
const PEAR_Y = [[0, -1.04], [0.06, -1.28], [0.16, -1.16], [0.28, -0.78], [0.44, -0.22], [0.62, 0.34], [0.78, 0.86], [0.92, 1.3], [1, 1.48]]

function drawBellPear(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, open = smooth(0.4, 1, ripe)
  const nu = ctx.k(22, 10), nv = ctx.k(18, 9)
  // Unmistakable pear silhouette: slender concave neck at +y swelling into heavy round bell-belly near -y, dimpled into a glowing bell-mouth
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, r = table(PEAR_R, v) * (1 + 0.03 * Math.cos(a * 5 + seed))
    const y = table(PEAR_Y, v) + (v < 0.06 ? 0.16 * open * (1 - v / 0.06) : 0)
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, side = 0.5 + 0.5 * Math.cos(a + seed * 4), vein = Math.abs(Math.cos(a * 5)) ** 16
      const [c1] = cells(p[0] * 5 + seed * 9, p[1] * 4, p[2] * 5), freck = smooth(0.24, 0.08, c1)
      const mouth = smooth(0.16, 0, v), col = mixc(ripeTone(pal, ripe, v * 0.85, side), pal.tip, freck * 0.35 + mouth * (0.4 + open * 0.55))
      m.skin(0.5 + mouth * 0.4, 0.88, 0.22).ink(col, 0.55 + 0.45 * smooth(-1.25, 0.8, p[1])).glow(mouth > 0.22 ? pal.glow2 : pal.glow, (mouth * (0.68 + open * 0.32) + vein * 0.38 * ripe) * lit)
    },
  })
  // Glowing chime-clapper filaments hanging straight down out of the pear's recessed bottom bell-mouth
  const clappers = open > 0.2 ? 3 : 1
  for (let i = 0; i < clappers; i++) {
    const a = i / clappers * TAU + seed, L = 0.44 + 0.28 * open + (i === 0 ? 0.18 : 0)
    const off = i === 0 ? [0, 0, 0] : [Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14]
    const end = [off[0] * 1.45, -1.24 - L, off[2] * 1.45]
    sealedTube(m, [[off[0], -0.96, off[2]], lerp([off[0], -1.16, off[2]], end, 0.5), end], {
      sides: 4, keepRoot: true, radius: () => 0.032,
      paint: t => m.skin(0.75, 0.85).ink(pal.threadAt(t)).glow(pal.glow, (0.45 + 0.5 * t) * lit),
    })
    turned(m, end, DOWN, i === 0 ? 0.14 : 0.095, CLOSED_DROP, {
      sides: 5, paint: v => m.skin(0.85, 1, 0.22).ink(pal.tip).glow(pal.glow2, (0.7 + 0.3 * v) * lit),
    })
  }
}

export function buildPear(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ pyramidal: 3, weeping: 2.2, candelabra: 2.2, column: 2 }))
  const r0 = clamp(H * g.girth, H * 0.025, H * 0.058), baseRipe = ripenessOf(ctx, 0.78), sz = clamp(g.fruitSize ?? 1, 0.5, 1.8)
  const { sk, boughs, twigs } = orchardSkeleton(rng, H, r0, g, plan)
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 8, dark: 0.9, glow: 0.12 })
  const stemEnd = m.n

  const leafL = H * 0.076, leafW = leafL * 0.62
  foliageCanopy(ctx, m, twigs, leafL, leafW, { per: 4, glow: 0.08 })
  const grid = new MeshGrid(m, H)

  const want = clamp(Math.round((g.crop ?? 18) * Math.max(0.35, ctx.detail)), 6, 26)
  const R0 = H * 0.038 * sz, placed = [], cands = fruitNodes(rng, boughs, twigs, H)
  for (const { nd, limb } of cands) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.8, 1.18), sl0 = r * rng.range(0.78, 1.4), bound = r * 1.65, ph = rng.next()
    const ripe = clamp(baseRipe + rng.range(-0.18, 0.16), 0.15, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.55, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.45]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * 1.42), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * 1.28)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 3.2, Math.min((sl + r * 2.8) * 0.34, H * 0.045), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, top, 0.5), top], { sides: ctx.sides(5), keepRoot: true, radius: t => r * mix(0.085, 0.065, t) * (1 + 0.45 * smooth(0.8, 1, t)), paint: () => m.skin(0.35, 0.45).ink(pal.stemAt(0.7)).glow() })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawBellPear(ctx, m, ripe, ph * 19)
          m.at()
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: bound }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 3. TWINLAMPS (fruitcherry) — banded cherry bark hung with paired/tripled jewel cherries & ember stones
// ---------------------------------------------------------------------------
function drawCherryOrb(ctx, m, c, dirUp, r, ripe, seed, attachP) {
  const { pal, lit } = ctx
  m.at(safeFrame(c, dirUp), r).anchor(attachP, DOWN)
  // Blazing heart-stone suspended inside along the stalk core
  innerCore(ctx, m, -0.3, 0.72, 0.075, 0.6 + ripe * 0.4)
  turned(m, [0, -0.38, 0], UP, 0.38, CLOSED_SEED, {
    sides: ctx.sides(6),
    paint: v => m.skin(0.72, 0.95).ink(pal.tip).glow(pal.glow2, (0.65 + ripe * 0.35) * (0.7 + 0.3 * v) * lit),
  })
  // Deep wet jewel-gloss cherry glass (zero wash-out glow on the glass skin so the inner ember lantern stays crisp!)
  const nu = ctx.k(16, 8), nv = ctx.k(10, 5)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const dimple = 1 - 0.28 * Math.exp(-((Math.PI - b) ** 2) * 7)
    const cleft = 1 - 0.1 * Math.exp(-(((a - Math.PI) * 2.2) ** 2)) * sb
    return [Math.cos(a) * sb * dimple * cleft * 1.05, -Math.cos(b) * dimple * 0.94, Math.sin(a) * sb * dimple * cleft * 1.05]
  }, {
    loop: true, glass: true,
    paint: (u, v) => m.skin(0.76, 1, 0.32).ink(tint(glassTint(pal, ripe, v, 0.5 + 0.5 * Math.cos(u * TAU + seed)), 0.78)).glow(),
  })
  if (ripe > 0.78) nectarDrop(ctx, m, [0, -0.9, 0], DOWN, 0.16 * smooth(0.78, 1, ripe))
  m.at()
}

export function buildCherry(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ tiered: 2.8, umbrella: 2.5, gnarled: 2.2, fountain: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.024, H * 0.056), baseRipe = ripenessOf(ctx, 0.82), sz = clamp(g.fruitSize ?? 1, 0.5, 1.8)
  const { sk, boughs, twigs } = orchardSkeleton(rng, H, r0, g, plan)
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 0, band: 1, dark: 0.52, glow: 0.34 })
  const stemEnd = m.n

  const leafL = H * 0.072, leafW = leafL * 0.5
  foliageCanopy(ctx, m, twigs, leafL, leafW, { per: 4, serr: 0.1, glow: 0.08 })
  const grid = new MeshGrid(m, H)
  placeTipBlossoms(ctx, m, grid, sk.tips, stemStart, stemEnd, H, H * 0.028, { petals: 5, glow: 0.55 })

  const want = clamp(Math.round((g.crop ?? 24) * Math.max(0.35, ctx.detail)), 8, 32)
  const R0 = H * 0.025 * sz, placed = [], cands = fruitNodes(rng, boughs, twigs, H)
  for (const { nd, limb } of cands) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const pair = rng.chance(0.38) ? 3 : 2, r = R0 * rng.range(0.84, 1.18), sl0 = r * rng.range(2.4, 3.9)
    const ph = rng.next(), a0 = rng.range(0, TAU), ripe = clamp(baseRipe + rng.range(-0.18, 0.15), 0.15, 1)
    const inP = stalkStart(snap, H), collar = Math.min(Math.max(r * 0.72, H * 0.022), H * 0.027)
    for (const slMul of [1, 1.38]) {
      const sl = sl0 * slMul, cen = add(snap.p, [0, -(sl + r), 0])
      if (!fruitFits(cen, r * 2.4, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.4 + r * 1.4 })) continue
      const forkP = add(snap.p, [0, -sl * 0.28, 0])
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.4, Math.min((sl + r * 2) * 0.36, H * 0.045), ph, () => {
          sealedTube(m, [inP, snap.p, forkP], { sides: 4, keepRoot: true, radius: () => r * 0.13, paint: t => m.skin(0.5, 0.6).ink(pal.stemAt(0.7)).glow(pal.glow, 0.38 * t * ctx.lit) })
          for (let k = 0; k < pair; k++) {
            const a = a0 + k / pair * TAU, spread = r * (pair === 3 ? 1.28 : 1.18), drop = r * (k === 1 ? 0.32 : 0)
            const c = add(cen, [Math.cos(a) * spread, -drop, Math.sin(a) * spread]), dirUp = norm(sub(forkP, c)), top = mad(c, dirUp, r * 0.55)
            sealedTube(m, [forkP, add(lerp(forkP, top, 0.5), [Math.cos(a) * r * 0.3, 0, Math.sin(a) * r * 0.3]), top], {
              sides: 4, keepRoot: true, radius: t => r * mix(0.11, 0.09, t),
              paint: t => m.skin(0.55, 0.65).ink(pal.leafAt(0.5 + t * 0.3)).glow(pal.glow, (0.28 + 0.52 * t) * ripe * ctx.lit),
            })
            drawCherryOrb(ctx, m, c, dirUp, r, ripe, ph * 13 + k, snap.p)
          }
        })
      }, H * 0.025)
      if (ok) { placed.push({ c: cen, r: r * 2.4 }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 4. SUNWHEELS (fruitcitrus) — crystal-rind citrus with blazing turbine segments & curling peel
// ---------------------------------------------------------------------------
function drawSunCitrus(ctx, m, morph, segs, ripe, seed) {
  const { pal, lit } = ctx, peel = smooth(0.62, 1, ripe), nu = ctx.k(segs * 4, 14), nv = ctx.k(12, 6)
  const sq = morph === 'lemon' ? 1.28 : morph === 'tangerine' ? 0.78 : 0.94
  // Blazing inner wheel of citrus segments joined along the central core axis
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, g = Math.abs(Math.sin(a * segs * 0.5)) ** 0.36
    const k = 0.84 * (1 - 0.22 * (1 - g) * Math.sin(b)) + 0.14 * (Math.exp(-((Math.PI - b) ** 2) * 10) + Math.exp(-b * b * 10))
    return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * k * sq, Math.sin(a) * Math.sin(b) * k]
  }, {
    loop: true,
    paint: (u, v) => {
      const g = Math.abs(Math.sin(u * TAU * segs * 0.5))
      const col = mixc(pal.rim, ripeTone(pal, ripe, 0.65, g, pal.leafAt(0.6), pal.discAt(0.5 + g * 0.42)), 0.85)
      m.skin(0.88, 0.85, 0.15).ink(col, 0.7 + 0.3 * g).glow(g > 0.3 ? pal.glow : pal.glow2, g * g * (0.45 + ripe * 0.55) * lit)
    },
  })
  // Crystal-clear pored citrus rind (glass): zero haze glow so the glowing segment wheel reads razor-sharp
  const cutV = peel * 0.36
  surface(m, ctx.k(22, 10), nv, (u, v) => {
    const a = u * TAU, b = mix(cutV * Math.PI, Math.PI, v), sb = Math.sin(b)
    const nip = morph === 'lemon' ? 0.2 * (Math.exp(-b * b * 10) + Math.exp(-((Math.PI - b) ** 2) * 10)) : 0
    const pore = 1 + 0.025 * noise(Math.cos(a) * sb * 12 + seed * 7, -Math.cos(b) * 12, Math.sin(a) * sb * 12)
    const k = (v === 0 && cutV > 0.02 ? 0.82 : 1.02) * pore
    return [Math.cos(a) * sb * k, -Math.cos(b) * (sq + nip) * k, Math.sin(a) * sb * k]
  }, {
    loop: true, glass: true,
    paint: (u, v) => m.skin(0.88, 0.96, 0.18).ink(glassTint(pal, ripe, v, 0.55)).glow(),
  })
  // Curling translucent peel ribbons rooted directly onto the cut rind rim on dead-ripe sunwheels
  if (peel > 0.24) {
    const strips = 4, b0 = cutV * Math.PI
    for (let i = 0; i < strips; i++) {
      const a0 = i / strips * TAU + seed, span = TAU / strips * 0.72
      surface(m, 4, 7, (u, v) => {
        const a = a0 + (u - 0.5) * span * (1 - v * 0.48)
        const curl = v * v * peel * 1.25, r = Math.sin(b0) * 0.82 + v * 0.78 * peel + Math.sin(v * Math.PI) * 0.26 * peel
        const y = -Math.cos(b0) * sq - v * 0.62 * peel + curl * 0.68
        return [Math.cos(a) * r, y, Math.sin(a) * r]
      }, {
        thin: true,
        paint: (u, v) => m.skin(0.65, 0.85, 0.15).ink(mixc(ripeTone(pal, ripe, 0.5, 0.6), pal.rim, v * 0.4)).glow(pal.glow, v * 0.28 * peel * lit),
      })
    }
    nectarDrop(ctx, m, [0, -sq * 0.92, 0], DOWN, 0.14 * peel)
  }
  calyxStar(ctx, m, [0, sq * 0.94, 0], UP, 0.28, { n: 5, spread: 0.85, len: 1.1, glow: 0.2 })
}

export function buildCitrus(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ globe: 3, shrub: 2.5, twisted: 2, tiered: 2 }))
  const morph = ctx.once('morph', r => r.weighted({ orange: 3, lemon: 2.2, tangerine: 2 }))
  const segs = ctx.once('segs', r => r.int(8, 10))
  const r0 = clamp(H * g.girth, H * 0.025, H * 0.058), baseRipe = ripenessOf(ctx, 0.8), sz = clamp(g.fruitSize ?? 1, 0.5, 1.8)
  const { sk, boughs, twigs } = orchardSkeleton(rng, H, r0, g, plan === 'twisted' ? 'gnarled' : plan)
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 5, glow: 0.1 })
  const stemEnd = m.n

  const leafL = H * 0.082, leafW = leafL * 0.56
  foliageCanopy(ctx, m, twigs, leafL, leafW, { per: 4, cup: 0.28, glow: 0.08 })
  const grid = new MeshGrid(m, H)
  placeTipBlossoms(ctx, m, grid, sk.tips, stemStart, stemEnd, H, H * 0.032, { petals: 5, col: pal.tip, glow: 0.68 })

  const want = clamp(Math.round((g.crop ?? 18) * Math.max(0.35, ctx.detail)), 6, 26)
  const R0 = H * 0.045 * sz, placed = [], cands = fruitNodes(rng, boughs, twigs, H)
  for (const { nd, limb } of cands) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.78, 1.16), sl0 = r * rng.range(0.52, 1.05), bound = r * 1.4
    const ph = rng.next(), ripe = clamp(baseRipe + rng.range(-0.2, 0.18), 0.15, 1)
    const inP = stalkStart(snap, H), collar = Math.min(Math.max(r * 0.52, H * 0.022), H * 0.028)
    const topH = morph === 'lemon' ? 1.48 : 1.06
    for (const slMul of [1, 1.5]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * topH), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * (morph === 'lemon' ? 1.25 : 0.78))
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.2, Math.min((sl + r * 2) * 0.28, H * 0.038), ph, () => {
          sealedTube(m, [inP, snap.p, top], { sides: 5, keepRoot: true, radius: t => r * mix(0.09, 0.07, t), paint: () => m.skin(0.3, 0.45).ink(pal.stemAt(0.7)).glow() })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawSunCitrus(ctx, m, morph, segs, ripe, ph * 17)
          m.at()
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: bound }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 5. SWINGDRAPES (fruitmango) — kidney-curved sunset mangoes on long cords with anemone-cilia stone
// ---------------------------------------------------------------------------
function drawSwingMango(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, split = smooth(0.55, 1, ripe), nu = ctx.k(20, 10), nv = ctx.k(14, 7)
  // Asymmetric kidney-beak mango: flat laterally, curved along +x, hooked beak near bottom (-y)
  const mangoPos = (a, b) => {
    const sb = Math.sin(b), cb = -Math.cos(b), v = b / Math.PI
    const kidney = 0.24 * Math.sin(v * Math.PI) ** 1.15 + 0.28 * smooth(0.42, 0.05, v) * smooth(0, 0.12, v)
    const cleft = Math.exp(-(((a - Math.PI) * 2.6) ** 2)) * Math.sin(v * Math.PI) * split
    const rx = 0.94 * (1 - cleft * 0.26), rz = 0.72 * (1 - cleft * 0.18)
    return [Math.cos(a) * sb * rx + kidney, cb * 1.5, Math.sin(a) * sb * rz]
  }
  surface(m, nu, nv, (u, v) => mangoPos(u * TAU, v * Math.PI), {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, seam = Math.exp(-(((a - Math.PI) * 3) ** 2)) * Math.sin(v * Math.PI) * split
      const band = clamp(v * 0.85 + 0.22 * Math.cos(a + seed * 4) + 0.12 * fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 2))
      const sunset = mixc(pal.leafAt(0.4), mixc(pal.backAt(band), pal.rim, smooth(0.68, 1, band) * 0.55), smooth(0.1, 0.8, ripe + band * 0.25))
      const canal = smooth(0.09, 0.015, Math.abs(fbm(p[0] * 5 + seed * 3, p[1] * 4, p[2] * 5, 2)))
      const col = mixc(mixc(sunset, pal.tip, canal * 0.52 * ripe), pal.throat, seam * 0.82)
      m.skin(0.48 + seam * 0.45, 0.94, 0.35).ink(col, 0.62 + 0.38 * smooth(-1.4, 0.5, p[1])).glow(seam > 0.18 ? pal.glow2 : pal.glow, clamp(seam * 1.0 + canal * 0.88 * ripe + smooth(0.28, 0, v) * 0.48 * ripe) * lit)
    },
  })
  // Ripest mangoes split along the inner curve to wave glowing sea-anemone filaments of the flat stone
  if (split > 0.24) {
    const nf = ctx.count(8) + 4
    for (let i = 0; i < nf; i++) {
      const t = mix(0.22, 0.78, i / (nf - 1)), base = mangoPos(Math.PI, t * Math.PI)
      const dir = norm([-1, (t - 0.5) * 0.5, Math.sin(i * 2.1) * 0.45]), L = (0.42 + 0.38 * split) * Math.sin(Math.PI * t)
      sealedTube(m, [add(base, [0.16, 0, 0]), base, mad(base, dir, L)], {
        sides: 3, keepRoot: true, cap: 'point', radius: s => 0.046 * (1 - s * 0.62),
        paint: s => m.skin(0.84, 0.94).ink(pal.threadAt(s)).glow(pal.glow2, (0.72 + 0.28 * s) * split * lit),
      })
    }
    nectarDrop(ctx, m, [0.22, -1.44, 0], DOWN, 0.16 * split)
  }
}

export function buildMango(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ dome: 3, cathedral: 2.4, leaning: 2.2, multi: 2 }))
  const r0 = clamp(H * g.girth, H * 0.03, H * 0.066), baseRipe = ripenessOf(ctx, 0.8), sz = clamp(g.fruitSize ?? 1, 0.5, 1.8)
  const { sk, boughs, twigs } = orchardSkeleton(rng, H, r0, g, plan)
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 6, dark: 0.85, glow: 0.12 })
  const stemEnd = m.n

  // Long drooping tropical lance-leaf foliage along twigs + whorls at tips
  const leafL = H * 0.115, leafW = leafL * 0.24
  foliageCanopy(ctx, m, twigs, leafL * 0.88, leafW, { per: 3, curl: 0.65, glow: 0.08 })
  for (const t of sk.tips) leafRosette(ctx, m, t.p, t.dir, ctx.count(6) + 3, leafL, leafW, { flex: t.flex, ph: t.phase, curl: 0.72, glow: 0.08 })
  const grid = new MeshGrid(m, H)

  // Long pendulous mango cords hanging dramatically beneath the boughs
  const want = clamp(Math.round((g.crop ?? 16) * Math.max(0.35, ctx.detail)), 6, 24)
  const R0 = H * 0.038 * sz, placed = [], cands = fruitNodes(rng, boughs, twigs, H)
  for (const { nd, limb } of cands) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.8, 1.18), sl0 = r * rng.range(3.0, 5.2), bound = r * 1.65
    const ph = rng.next(), ripe = clamp(baseRipe + rng.range(-0.2, 0.18), 0.15, 1)
    const inP = stalkStart(snap, H), collar = Math.min(Math.max(r * 0.55, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.25]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * 1.4), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      if (!fruitFits(lerp(snap.p, c, 0.5), r * 0.5, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * 1.38)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 3.1, Math.min((sl + r * 2.6) * 0.35, H * 0.055), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, top, 0.5), top], {
            sides: 4, keepRoot: true, radius: t => r * mix(0.085, 0.06, t),
            paint: t => m.skin(0.4, 0.5).ink(pal.stemAt(0.65 + t * 0.25)).glow(pal.glow, t * 0.42 * ripe * ctx.lit),
          })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawSwingMango(ctx, m, ripe, ph * 17)
          m.at()
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: bound }); break }
    }
  }
  m.at()
}
