// Berry, vine & shrub fruit families: grape (Prismvines), strawberry (Seedhearts), raspberry (Beadbrambles), blueberry (Bellberries), kiwi (Halovines).
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import {
  barkLimbs, calyxStar, cleanPath, CLOSED_BALL, CLOSED_DROP, CLOSED_SEED, CLOSED_SPIKE, DOWN, foliageCanopy, foot,
  fruitFits, fruitLeaf, glassTint, groundFeet, groundRoots, hangFruit, horizOut, innerCore, leafRosette, limbOf,
  lobedLeaf, MeshGrid, mixc, nectarDrop, outDir, placePart, ripenessOf, ripeTone, safeFrame, seal, sealedTube,
  sitFruit, splitHull, stalkStart, tinyBlossom, tint, UP,
} from './fruits-core.js'

/** Coiled spring vine tendril built as a stem (part = 0) so it swings without slipping on nearby leaves. */
function coilTendril(ctx, m, o, dir, L, r, flex, ph) {
  const { pal, lit } = ctx, N = ctx.k(18, 10), raw = []
  let p = o, d = norm(dir)
  for (let i = 0; i <= N; i++) { raw.push(p); p = mad(p, d, L / N); d = norm(steer(d, [0, 0.2, 0], 0.08)) }
  const fs = frames(raw), turns = 4.2
  const pts = fs.map((f, i) => {
    const t = i / N, a = t * turns * TAU, rad = L * 0.075 * smooth(0.3, 0.65, t) * (1.15 - t * 0.45)
    return add(f.o, add(mul(f.x, Math.cos(a) * rad), mul(f.z, Math.sin(a) * rad)))
  })
  m.at()
  sealedTube(m, pts, {
    sides: 4, keepRoot: true, cap: 'point', radius: t => r * (1.1 - t * 0.65),
    paint: t => { const q = pts[Math.round(t * N)]; m.root(q, UP, false).bind(flex, ph).flex(L * 0.25, t, ph).skin(0.6, 0.65).ink(pal.leafAt(0.32 + t * 0.45)).glow(pal.glow2, smooth(0.65, 1, t) * 0.65 * lit) },
  })
}

// ---------------------------------------------------------------------------
// 11. PRISMVINES (fruitgrape) — twisted woody vine, lobed leaves & conical prism-grape chandeliers
// ---------------------------------------------------------------------------
function drawGrapeBunch(ctx, m, stemP, attachP, L, br, flex, stemPh, ripe, ph, stemDrop = br * 2.15) {
  const { rng, pal, lit } = ctx, tilt = norm([rng.range(-0.14, 0.14), -1, rng.range(-0.14, 0.14)])
  const x = perp(tilt), z = cross(tilt, x), R = L * 0.36
  const rows = clamp(Math.round(L / (br * 1.65)), 4, 7)
  hangFruit(m, attachP, DOWN, flex, stemPh, stemDrop + L + br * 1.6, Math.min((stemDrop + L) * 0.28, ctx.height * 0.045), ph, () => {
    // Central woody bunch rachis joining every grape to the cordon
    const endP = mad(attachP, tilt, stemDrop + L * 0.88)
    sealedTube(m, [stemP, attachP, mad(attachP, tilt, stemDrop + L * 0.44), endP], {
      sides: 4, keepRoot: true, radius: t => br * mix(0.28, 0.14, t),
      paint: t => m.skin(0.3, 0.45).ink(pal.stemAt(0.65 + t * 0.25)).glow(pal.glow, t * 0.3 * ripe * lit),
    })
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.45) / rows, shoulder = t < 0.28 ? 1.24 : 1
      const ringR = R * (1 - t * 0.84) ** 0.72 * shoulder
      const n = Math.max(1, Math.round(TAU * ringR / (br * 1.95))), cen = mad(attachP, tilt, stemDrop + t * (L - br * 1.4))
      for (let i = 0; i < n; i++) {
        const a = (i + j * 0.5) / n * TAU + rng.range(-0.15, 0.15), rad = add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))
        const gP = mad(cen, rad, ringR), gR = br * rng.range(0.86, 1.14), gRipe = clamp(ripe + (0.4 - t) * 0.22, 0.15, 1)
        // Short pedicel connecting rachis -> grape center -> blazing internal seed-star so nothing floats
        sealedTube(m, [cen, gP], { sides: 3, keepRoot: true, radius: () => br * 0.11, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.75)).glow() })
        const gDir = norm(add(rad, mul(tilt, 0.35)))
        turned(m, mad(gP, gDir, -gR * 0.28), gDir, gR * 0.4, CLOSED_SEED, {
          sides: 4, paint: () => m.skin(0.72, 0.95).ink(pal.tip).glow(pal.glow2, (0.55 + gRipe * 0.45) * lit),
        })
        m.at(safeFrame(gP, gDir), gR).anchor(attachP, DOWN)
        surface(m, ctx.k(9, 6), ctx.k(6, 4), (u, v) => {
          const aa = u * TAU, b = v * Math.PI, sb = Math.sin(b), facet = 1 + 0.05 * Math.cos(aa * 5) * sb
          return [Math.cos(aa) * sb * facet, -Math.cos(b) * 1.12, Math.sin(aa) * sb * facet]
        }, {
          loop: true, glass: true,
          paint: (u, v) => m.skin(0.78, 1, 0.44).ink(glassTint(pal, gRipe, t * 0.6 + v * 0.4, (i % 3) * 0.3)).glow(),
        })
        m.at()
      }
    }
    // Anchor nectar drip straight into the bottom end of the rachis (never floating!)
    if (ripe > 0.65) nectarDrop(ctx, m, mad(endP, tilt, -br * 0.1), DOWN, br * 0.55 * smooth(0.65, 1, ripe))
  })
}

export function buildGrape(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ arch: 3, bush: 2.5, column: 2.2, canopy: 2.2 }))
  const r0 = clamp(H * g.girth, H * 0.02, H * 0.045), ripe = ripenessOf(ctx, 0.82), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), cordons = []

  if (plan === 'arch') {
    const span = H * 0.42, out = [Math.cos(a0), 0, Math.sin(a0)], side = [-Math.sin(a0), 0, Math.cos(a0)]
    const mains = []
    for (const s of [-1, 1]) {
      const pts = curve([
        mul(out, s * span),
        add(mul(out, s * span * 0.92), add(mul(side, s * H * 0.08), [0, H * 0.42, 0])),
        add(mul(out, s * span * 0.48), add(mul(side, -s * H * 0.05), [0, H * 0.84, 0])),
        add(mul(side, s * H * 0.03), [0, H * 0.94, 0]),
      ], 16)
      const c = limbOf(G, pts, r0 * 1.2, r0 * 0.48, 0, null, false, 1.0)
      mains.push(c); cordons.push(c)
    }
    for (const c of mains) for (let k = 0; k < 2; k++) {
      const nd = G.at(c, mix(0.45, 0.82, k)), az = a0 + (k ? 1.2 : -1.2) + rng.range(-0.25, 0.25)
      cordons.push(G.limb(nd.p, outDir(az, 1.15), H * rng.range(0.32, 0.48), { r0: nd.r * 0.65, r1: r0 * 0.24, steps: 8, wander: 0.45, rise: -0.22, depth: 1, from: nd, tip: true }))
    }
  } else if (plan === 'column') {
    for (let s = 0; s < 2; s++) {
      const N = 22, pts = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N, a = a0 + s * Math.PI + t * TAU * 1.6, rad = H * 0.09 * (1 - t * 0.35)
        return [Math.cos(a) * rad, t * H * 0.92, Math.sin(a) * rad]
      })
      const l = limbOf(G, pts, r0 * 1.05, r0 * 0.45, 0, null, false, 0.95)
      cordons.push(l)
      for (let k = 0; k < 3; k++) {
        const nd = G.at(l, mix(0.35, 0.88, k / 2)), az = a0 + s * Math.PI + k * 2.1
        cordons.push(G.limb(nd.p, outDir(az, 1.2), H * rng.range(0.28, 0.42), { r0: nd.r * 0.65, r1: r0 * 0.22, steps: 7, wander: 0.4, rise: -0.2, depth: 1, from: nd, tip: true }))
      }
    }
  } else if (plan === 'canopy') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.16), H * 0.68, { r0: r0 * 1.35, r1: r0 * 0.72, steps: 12, wander: 0.42, flare: 1, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < 6; i++) {
      const a = a0 + i / 6 * TAU + rng.range(-0.2, 0.2)
      cordons.push(G.limb(top.p, outDir(a, 1.28), H * rng.range(0.42, 0.56), { r0: top.r * 0.58, r1: r0 * 0.22, steps: 9, wander: 0.45, rise: -0.25, depth: 1, from: top, tip: true }))
    }
  } else {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.22), H * 0.36, { r0: r0 * 1.5, r1: r0 * 0.95, steps: 10, wander: 0.52, flare: 1.15, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < 5; i++) {
      const a = a0 + i / 5 * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      cordons.push(G.limb(top.p, outDir(a, 0.65), H * rng.range(0.5, 0.7), { r0: top.r * 0.55, r1: r0 * 0.2, steps: 10, wander: 0.42, bend: [mul(side, -1), 1.18], depth: 1, from: top, tip: true }))
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 5, dark: 0.78, glow: 0.14 })
  const stemEnd = m.n

  // Broad 5-lobed grape leaves (stem: true so dense foliage stays tear-free) & coiled tendrils along upper sides of cordons
  const leafSz = H * 0.155
  for (const c of cordons) {
    const step = Math.max(2, Math.floor(c.nodes.length / 5))
    for (let j = 2; j < c.nodes.length; j += step) {
      const nd = c.nodes[j], out = norm([nd.p[0] || 0.1, 0.95, nd.p[2] || 0.1]), side = perp(out)
      const lf = safeFrame(mad(nd.p, out, nd.r * 0.35), norm(add(out, mul(side, j % 2 ? 0.42 : -0.42))), side)
      m.bind(nd.flex, nd.phase)
      lobedLeaf(ctx, m, lf, leafSz * rng.range(0.76, 1.16), { lobes: 5, depth: 0.42, glow: 0.16, ph: nd.phase + j * 0.1, stem: true })
      if (j % 4 === 0) coilTendril(ctx, m, mad(nd.p, UP, nd.r * 0.6), norm(add(side, [0, 0.7, 0])), H * 0.14, r0 * 0.12, nd.flex, nd.phase + j * 0.13)
    }
  }
  const grid = new MeshGrid(m, H)

  // Heavy conical glowing prism-grape bunches hanging cleanly beneath the cordons
  const want = clamp(Math.round((g.crop ?? 10) * Math.max(0.4, ctx.detail)), 5, 15)
  const L0 = H * 0.23 * sz, br0 = H * 0.018 * sz, placed = [], spots = []
  for (const c of cordons) for (let j = 2; j < c.nodes.length - 1; j++) {
    const nd = c.nodes[j]
    if (nd.p[1] > H * 0.3) spots.push({ nd, limb: c, score: rng.next() })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const ph = rng.next(), bRipe = clamp(ripe + rng.range(-0.18, 0.15), 0.2, 1), inP = stalkStart(snap, H)
    for (const [sc, dropK] of [[1, 2.15], [1, 3.0], [0.8, 2.6]]) {
      const L = L0 * sc * rng.range(0.82, 1.15), br = br0 * sc * rng.range(0.88, 1.12), stemDrop = br * dropK
      const cen = add(snap.p, [0, -(stemDrop + L * 0.44), 0]), bound = L * 0.48
      if (!fruitFits(cen, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + L * 0.38 })) continue
      const collar = Math.min(Math.max(br * 1.1, H * 0.022), H * 0.028)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        drawGrapeBunch(ctx, m, inP, snap.p, L, br, snap.flex, snap.phase, bRipe, ph, stemDrop)
      }, H * 0.025)
      if (ok) { placed.push({ c: cen, r: bound }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 12. SEEDHEARTS (fruitstrawberry) — trifoliate rosettes, lit runners & firefly-seeded strawberries
// ---------------------------------------------------------------------------
function drawStrawberry(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, split = smooth(0.65, 1, ripe), nu = ctx.k(18, 9), nv = ctx.k(12, 6)
  const sbR = v => Math.max(0, Math.sin(Math.PI * v)) ** 0.72 * (0.42 + 0.72 * v ** 0.65) * (1 - smooth(0.92, 1, v) * 0.4)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, r = sbR(v) * (1 + 0.04 * Math.cos(a * 3 + seed))
    return [Math.cos(a) * r, mix(-1.28, 0.92, v), Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v) => {
      const side = 0.5 + 0.5 * Math.cos(u * TAU + seed * 4), tip = smooth(0.45, 0, v)
      const col = mixc(ripeTone(pal, ripe, 1 - v, side), pal.discAt(0.75), tip * ripe * 0.38)
      m.skin(0.62, 0.94, 0.15).ink(col, 0.6 + 0.4 * v).glow(pal.glow, (0.06 + tip * 0.34 * ripe) * lit)
    },
  })
  // External achene seeds studded all over the berry skin — blazing tiny specks of bioluminescent fire!
  const nSeeds = ctx.count(22) + 10
  for (let i = 0; i < nSeeds; i++) {
    const v = mix(0.14, 0.86, (i + 0.5) / nSeeds), a = i * GOLDEN + seed * 5, r = sbR(v) * 0.96
    const p = [Math.cos(a) * r, mix(-1.28, 0.92, v), Math.sin(a) * r], dir = norm([Math.cos(a), -0.35, Math.sin(a)])
    turned(m, p, dir, 0.074, CLOSED_SEED, {
      sides: 4, paint: () => m.skin(0.75, 1, 0.25).ink(pal.tip).glow(pal.glow2, (0.58 + ripe * 0.42) * lit),
    })
  }
  calyxStar(ctx, m, [0, 0.86, 0], UP, 0.48, { n: 6, spread: 0.92, len: 1.45, glow: 0.22 })
  if (split > 0.3) nectarDrop(ctx, m, [0, -1.24, 0], DOWN, 0.17 * split)
}

function strawberryFoliage(ctx, m, center, H, scale, a0, ph) {
  const { rng, pal } = ctx, nL = ctx.count(7) + 5
  m.at()
  turned(m, [center[0], 0, center[2]], UP, H * 0.065 * scale, CLOSED_BALL, {
    sides: 8, paint: v => m.root([center[0], 0, center[2]], UP, false).bind(0, ph).flex(0).skin(0.3, 0.4).ink(pal.stemAt(0.2 + v * 0.3)).glow(),
  })
  // Trifoliate (3-leaflet) serrated strawberry leaves on arching petioles (part = 0 stems so leaves never slip)
  for (let i = 0; i < nL; i++) {
    const a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    const pLen = H * rng.range(0.32, 0.52) * scale, tilt = mix(0.28, 0.86, (i % 5) / 4)
    const tip = add(center, [out[0] * pLen * Math.sin(tilt), pLen * Math.cos(tilt), out[2] * pLen * Math.sin(tilt)])
    const pts = curve([add(center, [0, H * 0.02 * scale, 0]), add(lerp(center, tip, 0.5), [0, pLen * 0.14, 0]), tip], 7)
    m.at()
    sealedTube(m, pts, {
      sides: 4, keepRoot: true, radius: () => H * 0.008 * scale,
      paint: t => { const q = pts[Math.round(t * (pts.length - 1))]; m.root(q, UP, false).bind(t * 0.22, ph).flex(0).skin(0.45, 0.5).ink(pal.leafAt(0.22 + t * 0.3)).glow() },
    })
    const lL = H * 0.17 * scale, lW = lL * 0.74
    m.bind(0.22, ph)
    for (const ang of [-0.92, 0, 0.92]) {
      const ld = norm(add(mul(out, Math.cos(ang)), add(mul(side, Math.sin(ang)), [0, 0.22, 0])))
      fruitLeaf(ctx, m, safeFrame(tip, ld, cross(ld, UP)), lL * (ang === 0 ? 1.05 : 0.88), lW * (ang === 0 ? 1 : 0.88), { serr: 0.14, cup: 0.26, curl: 0.3, flex: 0.1, ph: ph + i * 0.07, stem: true })
    }
  }
}

function strawberryFruiting(ctx, m, grid, center, H, scale, ripe, sz, a0, ph, berriesCount, avoidAngles, Hfull) {
  const { rng, pal, lit } = ctx
  // Starry white strawberry blossoms rising proudly above the leaf mound, validated clear of every leaf
  for (let i = 0; i < Math.max(1, Math.round(scale * 3)); i++) {
    const a = a0 + i * 2.1 + 0.4, fl0 = H * rng.range(0.5, 0.68) * scale
    for (const hMul of [1, 1.24]) {
      const fl = fl0 * hMul, top = add(center, [Math.cos(a) * fl * 0.45, fl, Math.sin(a) * fl * 0.45])
      const fromAll = m.n, lensAll = [m.solid.length, m.veil.length, m.clear.length]
      m.at()
      sealedTube(m, [add(center, [0, H * 0.02, 0]), add(lerp(center, top, 0.5), [0, fl * 0.12, 0]), top], {
        sides: 4, keepRoot: true, radius: () => H * 0.006 * scale,
        paint: t => m.root(lerp(center, top, t), UP, false).bind(t * 0.2, ph).flex(0).skin(0.5, 0.5).ink(pal.leafAt(0.4)).glow(),
      })
      const fromHead = m.n
      tinyBlossom(ctx, m, top, norm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]), H * 0.068 * scale, { petals: 5, flex: 0.2, ph: ph + i * 0.15, col: pal.tip, glow: 0.8 })
      if (grid.fitAdded(fromHead, Hfull * 0.0095, top, Math.min(Hfull * 0.024, H * 0.03 * scale), Hfull * 0.04)) { grid.sync(); break }
      m.n = fromAll; m.solid.length = lensAll[0]; m.veil.length = lensAll[1]; m.clear.length = lensAll[2]
      m.at().thin(false).glass(false).flex(0).glow()
    }
  }
  // Arching fruiting trusses carrying plump glowing strawberries cleanly outside the leaf mound & runners
  const R0 = H * 0.095 * scale * sz
  for (let i = 0; i < berriesCount; i++) {
    let a = a0 + i / Math.max(1, berriesCount) * TAU + rng.range(-0.18, 0.18)
    for (const av of avoidAngles) {
      const da = ((a - av + Math.PI) % TAU + TAU) % TAU - Math.PI
      if (Math.abs(da) < 0.28) a += da >= 0 ? 0.32 : -0.32
    }
    const out = [Math.cos(a), 0, Math.sin(a)], r = R0 * rng.range(0.78, 1.15)
    const reach0 = H * rng.range(0.46, 0.64) * scale, archY = Math.max(r * 2.8, H * rng.range(0.42, 0.56) * scale)
    const bRipe = clamp(ripe + rng.range(-0.22, 0.18), 0.18, 1)
    for (const rMul of [1, 1.24]) {
      const reach = reach0 * rMul, tip = add(center, [out[0] * reach, archY * 0.82, out[2] * reach])
      const c = add(tip, [out[0] * r * 0.25, -r * 1.48, out[2] * r * 0.25])
      if (c[1] - r * 1.4 < Hfull * 0.03) continue
      const fromAll = m.n, lensAll = [m.solid.length, m.veil.length, m.clear.length]
      const truss = curve([add(center, [0, H * 0.02 * scale, 0]), add(center, [out[0] * reach * 0.55, archY, out[2] * reach * 0.55]), tip], 9)
      m.at()
      sealedTube(m, truss, {
        sides: 4, keepRoot: true, radius: () => H * 0.008 * scale,
        paint: t => { const q = truss[Math.round(t * (truss.length - 1))]; m.root(q, UP, false).bind(t * 0.22, ph).flex(0).skin(0.45, 0.55).ink(pal.leafAt(0.36 + t * 0.2)).glow(pal.glow, t * 0.2 * lit) },
      })
      const fromBerry = m.n, dirUp = norm(sub(tip, c)), inTip = truss[truss.length - 2]
      const collar = Math.min(Math.max(r * 0.36, Hfull * 0.022), Hfull * 0.027)
      hangFruit(m, tip, DOWN, 0.22, ph, r * 3.1, Math.min(r * 0.7, Hfull * 0.03), (ph + i * 0.13) % 1, () => {
        sealedTube(m, [lerp(tip, inTip, 0.25), tip, mad(c, dirUp, r * 0.85)], { sides: 4, keepRoot: true, radius: () => r * 0.1, paint: () => m.skin(0.4, 0.5).ink(pal.leafAt(0.4)).glow() })
        m.at(safeFrame(c, dirUp), r).anchor(tip, DOWN)
        drawStrawberry(ctx, m, bRipe, ph * 17 + i)
        m.at()
      })
      if (grid.fitAdded(fromBerry, Hfull * 0.0095, tip, collar, Hfull * 0.025)) { grid.sync(); break }
      m.n = fromAll; m.solid.length = lensAll[0]; m.veil.length = lensAll[1]; m.clear.length = lensAll[2]
      m.at().thin(false).glass(false).flex(0).glow()
    }
  }
}

export function buildStrawberry(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ rosette: 3, patch: 2.6, cascade: 2.2, arch: 2 }))
  const ripe = ripenessOf(ctx, 0.85), sz = clamp(g.fruitSize ?? 1, 0.55, 1.6), a0 = rng.range(0, TAU)
  const berries = clamp(Math.round((g.crop ?? 7) * Math.max(0.45, ctx.detail)), 3, 10)
  const pups = plan === 'patch' ? 3 : plan === 'rosette' ? 2 : 1
  const pupAngles = Array.from({ length: pups }, (_, i) => a0 + i / pups * TAU + 0.6)
  const feet = [{ p: [0, 0, 0], r: H * 0.12 }], rosettes = []

  // Pass 1: build all mother & daughter foliage rosettes, lit creeping runners, and roots
  const hMain = H * (plan === 'arch' ? 1.18 : 1)
  strawberryFoliage(ctx, m, [0, 0, 0], hMain, 1, a0, 0.1)
  rosettes.push({ center: [0, 0, 0], H: hMain, scale: 1, ripe, sz, a0, ph: 0.1, count: berries, avoid: pupAngles })
  for (let i = 0; i < pups; i++) {
    const a = pupAngles[i], d = H * rng.range(0.76, 1.04), dst = [Math.cos(a) * d, 0, Math.sin(a) * d]
    const sc = rng.range(0.48, 0.64)
    feet.push({ p: dst, r: H * 0.06 })
    const rPts = curve([[0, H * 0.025, 0], [Math.cos(a) * d * 0.35, H * 0.075, Math.sin(a) * d * 0.35], [Math.cos(a) * d * 0.7, H * 0.055, Math.sin(a) * d * 0.7], [dst[0], H * 0.025, dst[2]]], 12)
    m.at()
    sealedTube(m, rPts, {
      sides: 5, keepRoot: true, radius: () => H * 0.011,
      paint: t => { const q = rPts[Math.round(t * (rPts.length - 1))]; m.root([q[0], 0, q[2]], UP, false).bind(0, i / pups).flex(0, t, i / pups).skin(0.5, 0.65).ink(pal.stemAt(0.45 + t * 0.4)).glow(pal.glow, (0.35 + 0.45 * Math.sin(t * Math.PI)) * lit) },
    })
    strawberryFoliage(ctx, m, dst, H, sc, a + 0.8, 0.4 + i * 0.2)
    rosettes.push({ center: dst, H, scale: sc, ripe: clamp(ripe - 0.1, 0.25, 1), sz: sz * 0.85, a0: a + 0.8, ph: 0.4 + i * 0.2, count: Math.max(2, Math.round(berries * 0.45)), avoid: [a + Math.PI] })
  }
  groundRoots(ctx, m, foot(H * 0.12), { feet })
  const grid = new MeshGrid(m, H)
  // Pass 2: place all starry blossoms and glowing firefly-seeded strawberries clear of every leaf & runner
  for (const r of rosettes) strawberryFruiting(ctx, m, grid, r.center, r.H, r.scale, r.ripe, r.sz, r.a0, r.ph, r.count, r.avoid, H)
  m.at()
}

// ---------------------------------------------------------------------------
// 13. BEADBRAMBLES (fruitraspberry) — thorny arching canes & hollow-thimble glowing drupelet raspberries
// ---------------------------------------------------------------------------
function drawRaspberry(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, slip = smooth(0.58, 1, ripe)
  // Blazing white glowing cone-receptacle (the raspberry core!); extends deep so drop & thimble always join cleanly
  turned(m, [0, -0.78, 0], UP, 0.48, [[0, 0], [0.55, 0.25], [0.9, 1.15], [0.92, 2.05], [0.52, 3.0], [0, 3.45]], {
    sides: 6, paint: v => m.skin(0.88, 0.95).ink(mixc(pal.tip, [1, 0.98, 0.95], 0.55)).glow(pal.glow2, (0.72 + slip * 0.28) * (0.68 + 0.32 * v) * lit),
  })
  const yOff = -slip * 0.42 // dead-ripe bead-thimble slips partly downward revealing the blazing conical core collar!
  const n = ctx.count(15) + 10
  for (let i = 0; i < n; i++) {
    const t = (i + 0.4) / n, a = i * GOLDEN + seed * 4, env = Math.sin(Math.PI * (0.12 + 0.82 * t)) ** 0.58
    const rad = 0.55 * env, y = mix(0.62, -0.9, t) + yOff, br = 0.28 * (0.8 + 0.3 * env)
    const p = [Math.cos(a) * rad, y, Math.sin(a) * rad], dir = norm([Math.cos(a), (0.35 - t) * 0.5, Math.sin(a)])
    turned(m, mad(p, dir, -br * 0.4), dir, br, CLOSED_BALL, {
      sides: 5, paint: v => m.skin(0.75, 0.98, 0.22).ink(ripeTone(pal, ripe, t, (i % 3) * 0.28)).glow(pal.glow, (0.12 + v * ripe * 0.5) * lit),
    })
    if (i % 2 === 0) {
      turned(m, mad(p, dir, br * 1.32), dir, 0.032, [[0, 0], [1, 0.4], [0, 6.2]], {
        sides: 3, paint: v => m.skin(0.8, 0.9).ink(pal.threadAt(v)).glow(pal.glow2, v * 0.72 * ripe * lit),
      })
    }
  }
  calyxStar(ctx, m, [0, 0.82, 0], UP, 0.48, { n: 5, spread: 0.92, len: 1.55, glow: 0.2 })
  if (slip > 0.3) nectarDrop(ctx, m, [0, -0.84 + yOff * 0.5, 0], DOWN, 0.16 * slip)
}

export function buildRaspberry(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ fountain: 3, hedge: 2.5, weeping: 2.2, spire: 2 }))
  const r0 = clamp(H * g.girth, H * 0.008, H * 0.022), ripe = ripenessOf(ctx, 0.84), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), canes = []
  const nC = clamp(Math.round(g.arms ?? 7), 4, 10)

  for (let i = 0; i < nC; i++) {
    const a = a0 + i / nC * TAU + rng.range(-0.24, 0.24), side = [-Math.sin(a), 0, Math.cos(a)]
    const q = i === 0 ? 0 : Math.sqrt(i / nC) * H * (plan === 'hedge' ? 0.24 : 0.1)
    const L = H * rng.range(0.78, 1.15) * (plan === 'spire' ? 1.05 : 1)
    const bend = plan === 'weeping' ? 1.72 : plan === 'spire' ? 0.45 : 1.32
    const tilt = plan === 'spire' ? 0.28 : plan === 'hedge' ? 0.66 : 0.56
    const c = G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], outDir(a, tilt), L, { r0: r0 * rng.range(0.85, 1.15), r1: r0 * 0.35, steps: 14, wander: 0.32, bend: [mul(side, -1), bend], flare: 0.65, depth: 0, tip: true })
    canes.push(c)
    for (let k = 0; k < 2; k++) {
      const nd = G.at(c, mix(0.42, 0.82, k)), az = a + (k ? 0.82 : -0.82)
      canes.push(G.limb(nd.p, outDir(az, 1.08), L * rng.range(0.26, 0.42), { r0: nd.r * 0.65, r1: r0 * 0.24, steps: 6, wander: 0.32, rise: -0.15, depth: 1, from: nd, tip: true }))
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 5, dark: 0.85, glow: 0.12 })
  const stemEnd = m.n

  // Small thorns built right onto canes as part = 0 stems + compound toothed bramble leaves
  const leafL = H * 0.1
  for (const c of canes) {
    for (let j = 2; j < c.nodes.length; j += 3) {
      const nd = c.nodes[j], out = norm([nd.p[0] || 0.1, 0.45, nd.p[2] || 0.1]), side = perp(out)
      m.at().bind(nd.flex, nd.phase)
      turned(m, nd.p, norm(add(out, [0, -0.35, 0])), nd.r * 0.9, CLOSED_SPIKE, {
        sides: 3, paint: v => m.root(nd.p, UP, false).flex(0).skin(0.2, 0.6).ink(pal.stemAt(0.4 + v * 0.4)).glow(),
      })
      for (const s of [-0.72, 0, 0.72]) {
        const ld = norm(add(mul(out, 0.72), add(mul(side, s), [0, 0.28, 0])))
        fruitLeaf(ctx, m, safeFrame(mad(nd.p, out, nd.r * 0.35), ld, cross(ld, UP)), leafL * (s === 0 ? 1 : 0.78), leafL * 0.56, { serr: 0.14, flex: 0.1, ph: nd.phase + j * 0.1, stem: true })
      }
    }
  }
  const grid = new MeshGrid(m, H)

  // Hanging hollow-thimble glowing aggregate raspberries along fruiting laterals
  const want = clamp(Math.round((g.crop ?? 18) * Math.max(0.4, ctx.detail)), 7, 26)
  const R0 = H * 0.038 * sz, placed = [], spots = []
  for (const c of canes) for (let j = Math.floor(c.nodes.length * 0.36); j < c.nodes.length; j++) {
    const nd = c.nodes[j]
    if (nd.p[1] > H * 0.2) spots.push({ nd, limb: c, score: rng.next() + (c.depth ? 0.5 : 0) })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.82, 1.18), sl0 = r * rng.range(1.15, 2.0), ph = rng.next()
    const bRipe = clamp(ripe + rng.range(-0.22, 0.16), 0.18, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.55, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.48]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.4, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * 0.72)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.4, Math.min((sl + r * 2) * 0.32, H * 0.038), ph, () => {
          sealedTube(m, [inP, snap.p, top], { sides: 4, keepRoot: true, radius: () => r * 0.09, paint: () => m.skin(0.35, 0.45).ink(pal.leafAt(0.45)).glow() })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawRaspberry(ctx, m, bRipe, ph * 19)
          m.at()
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.4 }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 14. BELLBERRIES (fruitblueberry) — heath shrub, urn blossoms & abundant 5-crown sapphire blueberries
// ---------------------------------------------------------------------------
function drawBlueberryOrb(ctx, m, c, dirUp, r, ripe, seed, attachP) {
  const { pal, lit } = ctx, nu = ctx.k(14, 8), nv = ctx.k(9, 5)
  m.at(safeFrame(c, dirUp), r).anchor(attachP, DOWN)
  const yRim = -Math.cos(0.14 * Math.PI) * 0.92
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    // Bottom pole folds cleanly inward into a blazing sapphire star aperture
    const y = v < 0.14 ? mix(-0.7, yRim, v / 0.14) : -Math.cos(b) * 0.92
    const rad = sb * (1.08 + 0.03 * Math.cos(a * 5 + seed))
    return [Math.cos(a) * rad, y, Math.sin(a) * rad]
  }, {
    loop: true,
    paint: (u, v) => {
      const mouth = smooth(0.3, 0, v), bloom = 0.5 + 0.5 * Math.cos(u * TAU * 2 + seed)
      // Dusty powdery frost-bloom exterior with blazing lantern eye inside the 5-pointed crown!
      const skinCol = mixc(ripeTone(pal, ripe, v, bloom), pal.rim, 0.24 * (1 - mouth))
      m.skin(0.28 + mouth * 0.65, 0.24 + mouth * 0.72, 0.42).ink(mixc(skinCol, pal.tip, mouth * 0.88), 0.65 + 0.35 * v).glow(mouth > 0.22 ? pal.glow2 : pal.glow, (mouth * (0.55 + ripe * 0.45) + 0.08 * ripe) * lit)
    },
  })
  // Crisp 5-pointed flared blueberry crown calyx framing the glowing lantern eye!
  calyxStar(ctx, m, [0, -0.88, 0], DOWN, 0.38, { n: 5, spread: 0.66, len: 1.45, glow: 0.78 * ripe, col: ripeTone(pal, ripe, 0.3, 0.5) })
  m.at()
}

export function buildBlueberry(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ mound: 3, upright: 2.5, windswept: 2.2, bonsai: 2 }))
  const r0 = clamp(H * g.girth, H * 0.012, H * 0.028), ripe = ripenessOf(ctx, 0.84), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), stemsList = [], twigs = []
  const stems = plan === 'bonsai' ? 2 : clamp(Math.round(g.arms ?? 6), 4, 8)

  for (let i = 0; i < stems; i++) {
    const a = plan === 'windswept' ? a0 + rng.range(-0.9, 0.9) : a0 + i / stems * TAU + rng.range(-0.25, 0.25)
    const tilt = plan === 'mound' ? rng.range(0.62, 1.1) : plan === 'windswept' ? rng.range(0.45, 0.88) : rng.range(0.24, 0.58)
    const L = H * (plan === 'mound' ? rng.range(0.55, 0.78) : rng.range(0.68, 0.96))
    const l = G.limb([Math.cos(a) * r0, 0, Math.sin(a) * r0], outDir(a, tilt), L, { r0: r0 * rng.range(0.75, 1.15), r1: r0 * 0.25, steps: 9, wander: plan === 'bonsai' ? 0.65 : 0.38, rise: 0.2, flare: 0.6, depth: 0, tip: false })
    stemsList.push(l)
    for (let k = 0; k < 3; k++) {
      const nd = G.at(l, mix(0.42, 0.96, k / 2)), az = a + (k - 1) * 0.95 + rng.range(-0.25, 0.25)
      const tw = G.limb(nd.p, outDir(az, rng.range(0.48, 1.18)), L * rng.range(0.36, 0.56), { r0: nd.r * 0.68, r1: H * 0.0035, steps: 6, wander: 0.42, rise: 0.1, depth: 1, from: nd, tip: true })
      twigs.push(tw)
    }
  }
  const sk = G.done()
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 4, dark: 0.75, glow: 0.1 })
  const stemEnd = m.n

  // Lush small glossy oval heath leaves along twigs + delicate hanging white urn bell blossoms
  const leafL = H * 0.072
  foliageCanopy(ctx, m, twigs, leafL, leafL * 0.54, { per: 4, glow: 0.08 })
  const grid = new MeshGrid(m, H)
  twigs.forEach((tw, idx) => {
    if (idx % 3 !== 0) return
    const mid = tw.nodes[Math.floor(tw.nodes.length * 0.55)]
    const snap = grid.snapStem(mad(mid.p, DOWN, mid.r), Math.max(mid.r * 3, H * 0.04), stemStart, stemEnd)
    if (!snap) return
    const bellP = add(snap.p, [0, -H * 0.036, 0]), inP = stalkStart(snap, H)
    placePart(m, grid, snap.p, H * 0.022, H * 0.0095, () => {
      hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, H * 0.075, H * 0.015, idx * 0.17, () => {
        sealedTube(m, [inP, snap.p, bellP], { sides: 3, keepRoot: true, radius: () => H * 0.003, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.7)).glow() })
        m.at(safeFrame(bellP, DOWN), H * 0.02).anchor(snap.p, DOWN)
        turned(m, [0, 0, 0], UP, 1, [[0, 0], [0.42, 0.2], [0.95, 0.9], [0.85, 1.7], [0.55, 2.05], [0, 2.0]], {
          sides: 6, paint: v => m.skin(0.88, 0.75).ink(mixc(pal.rim, pal.tip, v)).glow(pal.glow, (0.25 + 0.55 * v) * lit),
        })
        m.at()
      })
    }, H * 0.03)
  })

  // Abundant drooping clusters of 5–7 frost-bloomed 5-crown glowing blueberries hanging cleanly outside the twigs!
  const want = clamp(Math.round((g.crop ?? 16) * Math.max(0.45, ctx.detail)), 8, 22)
  const R0 = H * 0.028 * sz, placed = [], spots = []
  for (const tw of twigs) {
    for (const frac of [0.52, 0.78, 0.96]) {
      const nd = tw.nodes[Math.min(tw.nodes.length - 1, Math.max(1, Math.round(frac * (tw.nodes.length - 1))))]
      if (nd.p[1] > H * 0.18) spots.push({ nd, limb: tw, score: rng.next() + frac * 0.4 })
    }
  }
  for (const st of stemsList) {
    const nd = st.nodes[Math.floor(st.nodes.length * 0.7)]
    if (nd && nd.p[1] > H * 0.2) spots.push({ nd, limb: st, score: rng.next() * 0.7 })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const ph = rng.next(), out = horizOut(nd.p, ph * TAU)
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const inP = stalkStart(snap, H)
    for (const [sc, dropMul] of [[1, 1], [1, 1.38], [0.8, 1.2]]) {
      const r = R0 * sc * rng.range(0.86, 1.12), bound = r * 2.05
      const cen = add(snap.p, [out[0] * r * 1.25, -r * 2.25 * dropMul, out[2] * r * 1.25])
      if (!fruitFits(cen, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r * 2.1 })) continue
      const count = rng.int(5, 7), tilt = norm(sub(cen, snap.p))
      const collar = Math.min(Math.max(r * 0.72, H * 0.022), H * 0.028)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, r * 5.2 * dropMul, Math.min(r * 1.4, H * 0.032), ph, () => {
          const spineStart = mad(snap.p, tilt, r * 1.32 * dropMul), spineEnd = mad(spineStart, tilt, r * 2.5)
          sealedTube(m, [inP, snap.p, spineStart, spineEnd], { sides: 4, keepRoot: true, radius: () => r * 0.12, paint: () => m.skin(0.35, 0.45).ink(pal.stemAt(0.65)).glow() })
          for (let k = 0; k < count; k++) {
            const t = (k + 0.35) / count, a = k * GOLDEN + ph * 9, rad = r * (0.85 + 0.45 * Math.sin(t * Math.PI))
            const spP = lerp(spineStart, spineEnd, t), bc = add(spP, [Math.cos(a) * rad, -r * 0.55, Math.sin(a) * rad])
            const bR = r * rng.range(0.84, 1.14), dirUp = norm(sub(spP, bc))
            sealedTube(m, [spP, mad(bc, dirUp, bR * 0.72)], { sides: 3, keepRoot: true, radius: () => r * 0.09, paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.75)).glow() })
            drawBlueberryOrb(ctx, m, bc, dirUp, bR, clamp(ripe + (0.45 - t) * 0.42, 0.12, 1), ph * 11 + k, snap.p)
          }
        })
      }, H * 0.025)
      if (ok) { placed.push({ c: cen, r: bound }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 15. HALOVINES (fruitkiwi) — gnarled woody lianas & fuzzy kiwis sliced open to blazing emerald starbursts
// ---------------------------------------------------------------------------
function drawHaloKiwi(ctx, m, ripe, seed, isOpen = ripe > 0.62) {
  const { pal, lit } = ctx, split = smooth(0.42, 1, ripe), nu = ctx.k(22, 10), nv = ctx.k(12, 6)
  if (isOpen) {
    // Solid sliced-open kiwi: fuzzy brown ovoid shell -> crisp cut rim -> gently concave EMERALD STARBURST cross-section face!
    const pr = Math.PI - mix(0.62, 1.05, split), yCut = -Math.cos(pr) * 1.24, rCut = Math.sin(pr) * 0.92
    const nvA = nv, nvB = 3, nvC = 7
    const rows = []
    for (let i = 0; i <= nvA; i++) rows.push({ z: 0, s: i / nvA })
    for (let i = 1; i <= nvB; i++) rows.push({ z: 1, s: i / nvB })
    for (let i = 1; i <= nvC; i++) rows.push({ z: 2, s: i / nvC })
    const tot = rows.length - 1
    const evalAt = (u, v) => {
      const a = u * TAU, row = rows[Math.round(v * tot)]
      if (row.z === 0) {
        const phi = row.s * pr, sb = Math.sin(phi)
        return { p: [Math.cos(a) * sb * 0.92, -Math.cos(phi) * 1.24, Math.sin(a) * sb * 0.92], row, a, rN: 1 }
      }
      if (row.z === 1) {
        const r = mix(rCut, rCut * 0.9, row.s), y = yCut + 0.03 * Math.sin(row.s * Math.PI)
        return { p: [Math.cos(a) * r, y, Math.sin(a) * r], row, a, rN: 1 }
      }
      const rN = 1 - row.s, r = rCut * 0.9 * rN, y = yCut - 0.1 * Math.sin(row.s * Math.PI * 0.5)
      return { p: [Math.cos(a) * r, y, Math.sin(a) * r], row, a, rN }
    }
    surface(m, nu, tot, (u, v) => evalAt(u, v).p, {
      loop: true,
      paint: (u, v) => {
        const { p, row, a, rN } = evalAt(u, v)
        if (row.z === 0) {
          const n = fbm(p[0] * 5 + seed, p[1] * 5, p[2] * 5, 2)
          const skin = mixc(pal.stemAt(0.28 + n * 0.25), [0.34, 0.22, 0.12], ctx.genome.world ? 0.15 : 0.52)
          m.skin(0.22, 0.2).ink(skin, 0.6 + 0.4 * row.s).glow()
        } else if (row.z === 1) {
          m.skin(0.55, 0.72).ink(pal.leafAt(0.65)).glow(pal.glow, 0.35 * lit)
        } else {
          // Iconic blazing emerald kiwi cross-section: luminous white starburst core -> bright radiating emerald flesh!
          const ray = Math.abs(Math.cos(a * 9 + seed)) ** 5
          const core = smooth(0.42, 0.14, rN) + smooth(0.58, 0.26, rN) * ray * 0.58
          const emerald = mixc(pal.leafAt(0.75), pal.discAt(0.68), 0.45)
          const col = mixc(emerald, pal.tip, clamp(core))
          m.skin(0.88, 0.92, 0.15).ink(col, 0.88).glow(core > 0.35 ? pal.glow2 : pal.glow, (0.42 + core * 0.58) * split * lit)
        }
      },
    })
    // Crisp 3D necklace of tiny glossy jet-black kiwi seeds embedded right on the glowing emerald cross-section!
    const nSeeds = ctx.count(12) + 8, rSeed = rCut * 0.46
    for (let i = 0; i < nSeeds; i++) {
      const a = i / nSeeds * TAU + seed * 2
      const sp = [Math.cos(a) * rSeed, yCut - 0.08, Math.sin(a) * rSeed]
      turned(m, sp, norm([Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25]), 0.055, CLOSED_SEED, {
        sides: 4, paint: () => m.skin(0.1, 0.95).ink([0.02, 0.02, 0.025]).glow(),
      })
    }
  } else {
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      return [Math.cos(a) * sb * 0.92, -Math.cos(b) * 1.24, Math.sin(a) * sb * 0.92]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const n = fbm(p[0] * 5 + seed, p[1] * 5, p[2] * 5, 2)
        const skin = mixc(pal.stemAt(0.28 + n * 0.25), [0.34, 0.22, 0.12], ctx.genome.world ? 0.15 : 0.52)
        m.skin(0.22, 0.2).ink(skin, 0.6 + 0.4 * v).glow()
      },
    })
  }
  // Fine glowing halo hairs bristling over the fuzzy brown kiwi shell
  const nH = ctx.count(36) + 18
  for (let i = 0; i < nH; i++) {
    const t = mix(0.1, 0.88, (i + 0.5) / nH), a = i * GOLDEN + seed * 3, b = t * Math.PI, sb = Math.sin(b)
    if (isOpen && t > 0.54) continue
    const p = [Math.cos(a) * sb * 0.88, -Math.cos(b) * 1.2, Math.sin(a) * sb * 0.88], dir = norm([Math.cos(a) * sb, -Math.cos(b) * 0.7, Math.sin(a) * sb])
    turned(m, p, dir, 0.022, [[0, 0], [1, 0.4], [0, 8.2]], {
      sides: 3, paint: v => m.skin(0.7, 0.4).ink(pal.threadAt(0.3 + v * 0.6)).glow(pal.glow, v * v * (0.38 + ripe * 0.52) * lit),
    })
  }
}

export function buildKiwi(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ arch: 3, bower: 2.5, spiral: 2.5, cascade: 2.5 }))
  const r0 = clamp(H * g.girth, H * 0.018, H * 0.042), ripe = ripenessOf(ctx, 0.82), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), vines = []

  if (plan === 'spiral') {
    for (let s = 0; s < 2; s++) {
      const N = 22, pts = Array.from({ length: N + 1 }, (_, i) => {
        const t = i / N, a = a0 + s * Math.PI + t * TAU * 1.8, rad = H * mix(0.14, 0.06, t)
        return [Math.cos(a) * rad, t * H * 0.92, Math.sin(a) * rad]
      })
      const v = limbOf(G, pts, r0, r0 * 0.42, 0, null, false, 1.0); vines.push(v)
      for (let k = 0; k < 3; k++) {
        const nd = G.at(v, mix(0.4, 0.9, k / 2)), az = a0 + s * Math.PI + k * 2.2
        vines.push(G.limb(nd.p, outDir(az, 1.15), H * rng.range(0.32, 0.48), { r0: nd.r * 0.62, r1: r0 * 0.22, steps: 8, wander: 0.45, rise: -0.25, depth: 1, from: nd, tip: true }))
      }
    }
  } else if (plan === 'bower') {
    // Organic twisted multi-stem pergola bower with wandering crooked lianas & cascading fruiting laterals
    for (let i = 0; i < 3; i++) {
      const a = a0 + i / 3 * TAU + rng.range(-0.22, 0.22), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], span = H * rng.range(0.34, 0.44)
      const pts = curve([
        mul(out, span),
        add(mul(out, span * 0.9), add(mul(side, H * rng.range(-0.08, 0.08)), [0, H * 0.42, 0])),
        add(mul(out, span * 0.35), add(mul(side, H * rng.range(-0.07, 0.07)), [0, H * 0.82, 0])),
        add(mul(out, -span * 0.14), [0, H * 0.88, 0]),
      ], 16)
      const v = limbOf(G, pts, r0 * 1.12, r0 * 0.38, 0, null, false, 1.05); vines.push(v)
      for (let k = 0; k < 2; k++) {
        const nd = G.at(v, mix(0.48, 0.86, k)), az = a + (k ? 1.1 : -1.1)
        vines.push(G.limb(nd.p, outDir(az, 1.25), H * rng.range(0.28, 0.42), { r0: nd.r * 0.62, r1: r0 * 0.2, steps: 7, wander: 0.48, rise: -0.28, depth: 1, from: nd, tip: true }))
      }
    }
  } else if (plan === 'cascade') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.34), H * 0.7, { r0: r0 * 1.4, r1: r0 * 0.65, steps: 12, wander: 0.45, flare: 1, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < 6; i++) {
      const a = a0 + i / 6 * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      vines.push(G.limb(top.p, outDir(a, 0.72), H * rng.range(0.48, 0.68), { r0: top.r * 0.52, r1: r0 * 0.22, steps: 10, wander: 0.42, bend: [mul(side, -1), 1.38], depth: 1, from: top, tip: true }))
    }
  } else {
    const span = H * 0.42, out = [Math.cos(a0), 0, Math.sin(a0)], side = [-Math.sin(a0), 0, Math.cos(a0)]
    for (const s of [-1, 1]) {
      const pts = curve([
        mul(out, s * span),
        add(mul(out, s * span * 0.9), add(mul(side, s * H * 0.08), [0, H * 0.44, 0])),
        add(mul(out, s * span * 0.38), add(mul(side, -s * H * 0.06), [0, H * 0.86, 0])),
        add(mul(side, s * H * 0.03), [0, H * 0.92, 0]),
      ], 16)
      const v = limbOf(G, pts, r0 * 1.18, r0 * 0.46, 0, null, false, 1.05); vines.push(v)
      for (let k = 0; k < 3; k++) {
        const nd = G.at(v, mix(0.42, 0.88, k / 2)), az = a0 + (k % 2 ? 1.15 : -1.15)
        vines.push(G.limb(nd.p, outDir(az, 1.22), H * rng.range(0.3, 0.46), { r0: nd.r * 0.6, r1: r0 * 0.22, steps: 8, wander: 0.44, rise: -0.24, depth: 1, from: nd, tip: true }))
      }
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 6, dark: 0.72, glow: 0.12 })
  const stemEnd = m.n

  // Broad rounded heart-shaped kiwi leaves (stem: true so overlapping vine canopies never slip) & coiled tendrils
  const leafSz = H * 0.145
  for (const v of vines) {
    const step = Math.max(2, Math.floor(v.nodes.length / 4))
    for (let j = 2; j < v.nodes.length; j += step) {
      const nd = v.nodes[j], hOut = horizOut(nd.p, j * 1.7 + nd.phase * 6), out = norm([hOut[0] * 0.75, 0.88, hOut[2] * 0.75]), side = perp(out)
      m.bind(nd.flex, nd.phase)
      lobedLeaf(ctx, m, safeFrame(mad(nd.p, out, nd.r * 0.35), norm(add(out, mul(side, j % 2 ? 0.55 : -0.55))), side), leafSz * rng.range(0.72, 1.15), { lobes: 1, depth: 0.12, cup: 0.24, glow: 0.14, ph: nd.phase + j * 0.1, stem: true })
      if (j % 4 === 0) coilTendril(ctx, m, mad(nd.p, UP, nd.r * 0.6), norm(add(side, [0, 0.6, 0])), H * 0.13, r0 * 0.12, nd.flex, nd.phase + j * 0.11)
    }
  }
  const grid = new MeshGrid(m, H)

  // Haloed fuzzy kiwis hanging beneath the vines, ripest sliced open to blazing emerald starbursts facing outward!
  const want = clamp(Math.round((g.crop ?? 14) * Math.max(0.45, ctx.detail)), 7, 20)
  const R0 = H * 0.05 * sz, placed = [], spots = []
  for (const v of vines) for (let j = 2; j < v.nodes.length - 1; j++) {
    const nd = v.nodes[j]
    if (nd.p[1] > H * 0.24) spots.push({ nd, limb: v, score: rng.next() })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3.5, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const r = R0 * rng.range(0.82, 1.18), sl0 = r * rng.range(1.05, 1.9), ph = rng.next()
    const kRipe = clamp(ripe + rng.range(-0.18, 0.18), 0.25, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(r * 0.5, H * 0.022), H * 0.028)
    for (const slMul of [1, 1.48]) {
      const sl = sl0 * slMul, c = add(snap.p, [rng.range(-0.18, 0.18) * r, -(sl + r * 1.2), rng.range(-0.18, 0.18) * r])
      if (!fruitFits(c, r * 1.45, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r })) continue
      const hDir = horizOut(c, ph * TAU), face = norm([hDir[0], 0.16, hDir[2]])
      const split = kRipe > 0.62, top = split ? add(c, add(mul(face, -r * 0.36), [0, r * 0.62, 0])) : add(c, [0, r * 0.95, 0])
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.6, Math.min((sl + r * 2.2) * 0.3, H * 0.04), ph, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, top, 0.5), top], { sides: 4, keepRoot: true, radius: () => r * 0.1, paint: () => m.skin(0.3, 0.4).ink(pal.stemAt(0.65)).glow() })
          m.at(safeFrame(c, split ? face : UP), r).anchor(snap.p, DOWN)
          drawHaloKiwi(ctx, m, kRipe, ph * 17, split)
          m.at()
          if (kRipe > 0.72) nectarDrop(ctx, m, add(c, add(mul(face, split ? -r * 0.16 : 0), [0, -r * 0.86, 0])), DOWN, r * 0.15 * smooth(0.72, 1, kRipe))
        })
      }, H * 0.025)
      if (ok) { placed.push({ c, r: r * 1.45 }); break }
    }
  }
  m.at()
}
