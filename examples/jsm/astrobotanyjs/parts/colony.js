// Swarm colonies (hundreds of small plants flocking into a macro-shape, joined by gossamer threads)
// and colonies of specialists (ordered chains of distinct organs: float, swimmer, feeder, lamp, stinger).
import {
  add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU,
} from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ride } from './ride.js'
import { ORGANS } from './organs.js'
import { DOWN, even, seal, shiftPal, UP } from './structures-util.js'

const CLOSED_DROP = [[0, 0], ...PROFILES.drop]
const CLOSED_CLUB = [[0, 0], ...PROFILES.club]
const CLOSED_CRYSTAL = [[0, 0], ...PROFILES.crystal]
const CORE_BULB = [[0, -0.55], [0.68, -0.2], [0.92, 0.25], [0.65, 0.72], [0, 1.0]]

// =================================================================================================
// 1. SWARM COLONIES (Flockweeds & reusable flocking colony builder)
// =================================================================================================

/** Generate positions, flow tangents and relative sizes for N flocking plantlets forming one macro-shape. */
function swarmLayout(rng, plan, N, H, spread) {
  const members = [], a0 = rng.range(0, TAU), o = rng.range(0, 60)
  const W = H * mix(0.3, 0.48, spread)

  if (plan === 'tree') {
    // Flaring swirling trunk flowing through continuous branch-streams into layered canopy cloud-boughs.
    const trunkN = Math.round(N * 0.22), streamN = Math.round(N * 0.28), boughs = rng.int(4, 6)
    const hub = [0, H * 0.48, 0]
    const boughCfg = Array.from({ length: boughs }, (_, k) => {
      const q = boughs > 1 ? k / (boughs - 1) : 0.5
      const a = a0 + k / boughs * TAU + rng.range(-0.22, 0.22)
      const reach = W * mix(0.92, 0.42, q * 0.65) * rng.range(0.86, 1.12)
      const y = H * mix(0.62, 0.9, q)
      const rad = W * mix(0.34, 0.25, q)
      return { a, c: [Math.cos(a) * reach, y, Math.sin(a) * reach], rad, y }
    })
    for (let i = 0; i < trunkN; i++) {
      const t = (i + 0.5) / trunkN, ang = a0 + t * TAU * 1.9 + (i % 3) * 2.09
      const r = W * mix(0.28, 0.09, smooth(0, 0.55, t)) * (0.35 + 0.65 * Math.sqrt(rng.next()))
      const p = [Math.cos(ang) * r, H * mix(0.08, 0.5, t), Math.sin(ang) * r]
      const dir = norm([-Math.sin(ang) * 0.4, 1, Math.cos(ang) * 0.4])
      members.push({ p, dir, size: mix(0.92, 1.16, t), tone: 0.14 + t * 0.26, ph: t })
    }
    // Continuous arching stream-boughs bridging the trunk to every canopy cloud (no awkward bare jumps!)
    for (let i = 0; i < streamN; i++) {
      const b = boughCfg[i % boughs], q = ((Math.floor(i / boughs) + 0.5) / Math.max(1, Math.ceil(streamN / boughs)))
      const mid = [b.c[0] * 0.45, mix(hub[1], b.c[1], 0.58) + H * 0.04, b.c[2] * 0.45]
      const u = clamp(q + rng.range(-0.04, 0.04), 0.05, 0.96)
      const p0 = lerp(lerp(hub, mid, u), lerp(mid, b.c, u), u)
      const jitter = W * 0.09 * (0.4 + u * 0.8), ja = rng.range(0, TAU)
      const p = [p0[0] + Math.cos(ja) * jitter, p0[1] + rng.range(-0.6, 0.6) * jitter, p0[2] + Math.sin(ja) * jitter]
      const dir = norm(add(sub(b.c, hub), [0, H * 0.18, 0]))
      members.push({ p, dir, size: mix(1.06, 0.84, u), tone: 0.34 + u * 0.36, ph: (u * 0.7 + (i % boughs) / boughs) % 1 })
    }
    const crownN = N - trunkN - streamN
    for (let i = 0; i < crownN; i++) {
      const b = boughCfg[i % boughs], u = rng.next(), v = rng.range(-1, 1), th = rng.range(0, TAU)
      const rr = Math.cbrt(u) * b.rad
      const p = [
        b.c[0] + Math.cos(th) * rr * 1.18,
        clamp(b.c[1] + v * rr * 0.5, H * 0.42, H * 0.98),
        b.c[2] + Math.sin(th) * rr * 1.18,
      ]
      const out = norm([p[0], 0.35, p[2]])
      const swirl = norm([-out[2], 0.32, out[0]])
      members.push({ p, dir: norm(add(mul(swirl, 0.62), mul(UP, 0.42))), size: mix(1.18, 0.66, rr / b.rad), tone: 0.48 + (p[1] / H) * 0.46, ph: i / crownN })
    }
  } else if (plan === 'vortex') {
    // Sleek rising double-helix murmuration funnel with crisp negative space between the two streams.
    const turns = rng.range(2.1, 3.1)
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, strand = i % 2 ? Math.PI : 0
      const rBase = W * mix(0.1, 0.98, t ** 0.85)
      const ang = a0 + strand + t * TAU * turns + rng.range(-0.28, 0.28)
      const jitter = W * 0.1 * (0.3 + 0.75 * t)
      const p = [
        Math.cos(ang) * rBase + rng.range(-1, 1) * jitter,
        H * mix(0.09, 0.96, t) + rng.range(-0.025, 0.025) * H,
        Math.sin(ang) * rBase + rng.range(-1, 1) * jitter,
      ]
      const dir = norm([-Math.sin(ang) * 0.86, 0.52, Math.cos(ang) * 0.86])
      members.push({ p, dir, size: mix(0.66, 1.18, Math.sin(t * Math.PI * 0.85)), tone: 0.16 + t * 0.8, ph: t })
    }
  } else if (plan === 'arch') {
    // Broad soaring crescent archway with feathered trailing ends and an inner echo stream.
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const span = W * 2.2
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N, s = (t - 0.5) * 2
      const inner = i % 4 === 0
      const archY = H * (inner ? 0.6 : 0.88) * (1 - s * s * 0.76) + H * 0.12
      const thick = W * (inner ? 0.11 : 0.18) * (1 - Math.abs(s) * 0.42)
      const ra = rng.range(0, TAU), rd = Math.sqrt(rng.next()) * thick
      const p = [
        X[0] * s * span * 0.5 + Z[0] * Math.cos(ra) * rd,
        clamp(archY + Math.sin(ra) * rd * 0.72, H * 0.1, H * 0.97),
        X[2] * s * span * 0.5 + Z[2] * Math.cos(ra) * rd,
      ]
      const tan = norm(add(mul(X, 1), mul(UP, -s * 1.1)))
      members.push({ p, dir: tan, size: mix(1.18, 0.64, Math.abs(s)), tone: 0.22 + (1 - Math.abs(s)) * 0.72, ph: t })
    }
  } else if (plan === 'ring') {
    // Tilted toroidal halo-shoal streaming round an empty core with a descending comet tail.
    const tilt = rng.range(0.42, 0.85), ringN = Math.round(N * 0.78)
    const axis = norm([Math.cos(a0) * Math.sin(tilt), Math.cos(tilt), Math.sin(a0) * Math.sin(tilt)])
    const rf = frame([0, H * 0.58, 0], axis), R = W * 0.88, tubeR = W * 0.22
    for (let i = 0; i < ringN; i++) {
      const t = (i + 0.5) / ringN, a = t * TAU + rng.range(-0.08, 0.08)
      const ca = Math.cos(a), sa = Math.sin(a), b = rng.range(0, TAU), q = Math.sqrt(rng.next()) * tubeR
      const rad = add(mul(rf.x, ca), mul(rf.z, sa))
      const tan = add(mul(rf.x, -sa), mul(rf.z, ca))
      const p = add(rf.o, add(mul(rad, R + Math.cos(b) * q), mul(rf.y, Math.sin(b) * q * 0.75)))
      p[1] = Math.max(H * 0.12, p[1])
      members.push({ p, dir: norm(add(tan, [0, 0.18, 0])), size: mix(1.16, 0.7, q / tubeR), tone: 0.22 + 0.72 * (0.5 + 0.5 * Math.sin(a * 2)), ph: t })
    }
    const tailN = N - ringN
    const startP = add(rf.o, mul(rf.x, R))
    for (let i = 0; i < tailN; i++) {
      const t = (i + 0.5) / tailN, ang = t * 2.4, spreadT = tubeR * (0.62 - t * 0.34)
      const p = [
        startP[0] * (1 - t * 0.65) + Math.cos(ang + a0) * spreadT * rng.range(-1, 1),
        clamp(mix(startP[1], H * 0.12, t), H * 0.1, H * 0.9),
        startP[2] * (1 - t * 0.65) + Math.sin(ang + a0) * spreadT * rng.range(-1, 1),
      ]
      members.push({ p, dir: norm([0.2, -0.9, 0.2]), size: mix(0.95, 0.58, t), tone: 0.2 + (1 - t) * 0.6, ph: 0.7 + t * 0.3 })
    }
  } else {
    // Spire: 3-4 floating disc-tiers linked by swirling vertical streams.
    const tiers = rng.int(3, 4), streamN = Math.round(N * 0.24), discN = N - streamN
    for (let i = 0; i < streamN; i++) {
      const t = (i + 0.5) / streamN, a = a0 + t * TAU * 2.5
      const r = W * 0.14 * (0.5 + 0.5 * Math.sin(t * Math.PI))
      const p = [Math.cos(a) * r, H * mix(0.1, 0.94, t), Math.sin(a) * r]
      members.push({ p, dir: norm([-Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4]), size: mix(0.85, 1.12, t), tone: 0.2 + t * 0.5, ph: t })
    }
    for (let i = 0; i < discN; i++) {
      const k = i % tiers, q = tiers > 1 ? k / (tiers - 1) : 0.5
      const y0 = H * mix(0.24, 0.88, q), radMax = W * mix(1.0, 0.46, q)
      const u = Math.sqrt(rng.next()), a = rng.range(0, TAU) + fbm(u * 2 + o, k, 0, 2)
      const p = [Math.cos(a) * u * radMax, y0 + rng.range(-1, 1) * H * 0.042, Math.sin(a) * u * radMax]
      members.push({ p, dir: norm([-Math.sin(a) * 0.8, 0.45, Math.cos(a) * 0.8]), size: mix(1.18, 0.66, u), tone: 0.26 + q * 0.68, ph: (k / tiers + a / TAU) % 1 })
    }
  }
  return members
}

/** Draw one crisp miniature flocking plantlet (bell, moth, umbrella or dart) centered at member.p. */
function drawSwarmMember(ctx, m, member, baseSize, kind, pal) {
  const { p, dir, size, tone } = member, r = baseSize * size, lit = ctx.lit
  const f = frame(p, dir)
  m.at(f, r)

  // Compact closed seed-body at [0,0,0] so connecting threads anchor cleanly into solid tissue.
  turned(m, [0, 0, 0], UP, 0.32, CORE_BULB, {
    sides: 5,
    paint: v => m.skin(0.62, 0.8, 0.25).ink(pal.nubAt(clamp(0.22 + tone * 0.48 + v * 0.25)), 0.58 + 0.42 * v)
      .glow(tone > 0.62 ? pal.glow2 : pal.glow, (0.28 + 0.52 * v) * lit),
  })

  if (kind === 'bell') {
    // Short internal stalk joining the seed-body directly into the medusa bell apex.
    const st0 = m.solid.length
    tube(m, [[0, 0.24, 0], [0, 0.56, 0]], {
      keepRoot: true, sides: 4, cap: 'round', radius: () => 0.06,
      paint: t => m.skin(0.68, 0.82).ink(pal.discAt(clamp(0.2 + tone * 0.4 + t * 0.2))).glow(pal.glow, 0.35 * lit),
    })
    seal(m, st0)
    // Sleek sculpted 10-sided fluted medusa-bell with flared scalloped rim + 2 trailing filaments.
    surface(m, 10, 5, (u, v) => {
      const a = u * TAU
      const bellR = Math.sin(v * Math.PI * 0.62) ** 0.78 * (0.72 + 0.28 * smooth(0.68, 1, v))
      const flute = 1 + 0.14 * Math.cos(a * 5) * smooth(0.18, 0.95, v)
      const q = bellR * flute
      const y = 0.56 - v * 0.96 - 0.08 * smooth(0.75, 1, v) * Math.abs(Math.sin(a * 2.5))
      return [Math.cos(a) * q * 0.84, y, Math.sin(a) * q * 0.84]
    }, {
      loop: true, glass: true, flip: true, paint: (u, v) => {
        const rib = Math.abs(Math.cos(u * TAU * 2.5)) ** 10
        m.skin(0.84 - rib * 0.25, 0.92, 0.38).ink(pal.discAt(clamp(0.14 + tone * 0.48 + v * 0.32)), 0.62 + 0.38 * v)
          .glow(pal.glow, clamp(smooth(0.68, 1, v) * 0.46 + rib * 0.18) * lit)
      },
    })
    for (const s of [-1, 1]) {
      const pts = [[s * 0.15, -0.08, 0], [s * 0.26, -0.58, s * 0.06], [s * 0.18, -1.18, -s * 0.05]]
      const t0 = m.solid.length
      tube(m, pts, {
        keepRoot: true, sides: 3, cap: 'point', radius: t => mix(0.052, 0.018, t),
        paint: t => m.skin(0.68, 0.62).ink(pal.threadAt(t)).glow(pal.glow2, (0.25 + 0.55 * t) * lit),
      })
      seal(m, t0)
    }
  } else if (kind === 'moth') {
    // Pair of angled translucent veined wings + glowing heart.
    for (const s of [-1, 1]) {
      surface(m, 3, 4, (u, v) => {
        const w = Math.sin(Math.PI * clamp(0.06 + v * 0.94)) ** 0.72 * 0.86
        const z = (u - 0.38) * w
        const x = s * (0.08 + v * 1.42)
        const y = 0.08 + v * 0.44 - Math.abs(u - 0.5) * 0.16 + v * v * 0.12
        return [x, y, z]
      }, {
        thin: true, paint: (u, v) => {
          const edge = Math.max(smooth(0.76, 1, v), Math.abs(u - 0.5) * 2)
          m.skin(0.86, 0.62, 0.28).ink(pal.discAt(clamp(0.16 + tone * 0.42 + v * 0.4)), 0.68 + 0.32 * v)
            .glow(pal.glow, clamp(edge * 0.6) * lit)
        },
      })
    }
  } else if (kind === 'umbrella') {
    // 5 flared fluted petals radiating from the glowing seed-heart.
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU, ca = Math.cos(a), sa = Math.sin(a)
      surface(m, 2, 4, (u, v) => {
        const s = (u - 0.5) * 2, bw = 0.38 * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.7
        const rad = 0.1 + v * 1.14, y = 0.14 + v * 0.36 - v * v * 0.45
        return [ca * rad - sa * s * bw, y, sa * rad + ca * s * bw]
      }, {
        thin: true, paint: (u, v) => {
          m.skin(0.82, 0.6, 0.22).ink(pal.leafAt(clamp(0.18 + tone * 0.36 + v * 0.44)), 0.64 + 0.36 * v)
            .glow(pal.glow, smooth(0.65, 1, v) * 0.64 * lit)
        },
      })
    }
  } else {
    // Dart: 3 swept crystal fins + bright prow spike.
    turned(m, [0, 0.18, 0], UP, 0.32, CLOSED_CRYSTAL, {
      sides: 4, paint: v => m.skin(0.45, 0.96, 0.45).ink(pal.tip).glow(pal.glow2, (0.28 + 0.68 * v) * lit),
    })
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * TAU, ca = Math.cos(a), sa = Math.sin(a)
      surface(m, 2, 3, (u, v) => {
        const rad = 0.08 + v * 1.18, z = (u - 0.5) * 0.32 * (1 - v * 0.5)
        return [ca * rad - sa * z, 0.28 - v * 0.95, sa * rad + ca * z]
      }, {
        thin: true, paint: (u, v) => m.skin(0.75, 0.85, 0.38).ink(pal.discAt(clamp(0.22 + tone * 0.46 + v * 0.3)))
          .glow(pal.glow, smooth(0.55, 1, v) * 0.68 * lit),
      })
    }
  }
  m.at()
}

/** Connect all swarm members via Prim's MST + sparse secondary flow-strands so the whole flock is ONE piece. */
function connectSwarmMST(ctx, m, members, H, pal) {
  const N = members.length
  if (N < 2) return
  const used = new Uint8Array(N), minD = new Float64Array(N).fill(1e9), parent = new Int32Array(N).fill(-1)
  used[0] = 1
  for (let i = 1; i < N; i++) { minD[i] = dist(members[0].p, members[i].p); parent[i] = 0 }

  const edges = []
  let sumLen = 0
  for (let step = 1; step < N; step++) {
    let best = -1, bestD = 1e9
    for (let i = 0; i < N; i++) if (!used[i] && minD[i] < bestD) { bestD = minD[i]; best = i }
    if (best < 0) break
    used[best] = 1
    edges.push([parent[best], best, bestD])
    sumLen += bestD
    const bp = members[best].p
    for (let i = 0; i < N; i++) {
      if (used[i]) continue
      const d = dist(bp, members[i].p)
      if (d < minD[i]) { minD[i] = d; parent[i] = best }
    }
  }

  const avgLen = sumLen / Math.max(1, edges.length), extraCap = Math.min(52, Math.round(N * 0.24))
  const seen = new Set(edges.map(([a, b]) => (a < b ? a * 4096 + b : b * 4096 + a)))
  let added = 0
  for (let i = 0; i < N && added < extraCap; i += Math.max(1, Math.floor(N / (extraCap * 2)))) {
    let best = -1, bestD = avgLen * 1.2
    for (let j = 0; j < N; j++) {
      if (i === j) continue
      const k = i < j ? i * 4096 + j : j * 4096 + i
      if (seen.has(k)) continue
      const d = dist(members[i].p, members[j].p)
      if (d < bestD) { bestD = d; best = j }
    }
    if (best >= 0) {
      seen.add(i < best ? i * 4096 + best : best * 4096 + i)
      edges.push([i, best, bestD]); added++
    }
  }

  const w = Math.max(H * 0.0014, H * 0.0017 * clamp(0.6 + ctx.detail * 0.4)), lit = ctx.lit
  m.at()
  for (let e = 0; e < edges.length; e++) {
    const [ai, bi, d] = edges[e], A = members[ai], B = members[bi]
    if (d < H * 0.002) continue
    const mid = lerp(A.p, B.p, 0.5)
    const sag = Math.min(d * 0.16, H * 0.04)
    const arch = add(mid, [0, -sag * 0.65, 0])
    const pts = curve([A.p, arch, B.p], 4)
    const t0 = m.solid.length
    tube(m, pts, {
      keepRoot: true, sides: 4, cap: 'point',
      radius: t => (t <= 0.005 ? 0 : w * (0.65 + 0.35 * Math.sin(t * Math.PI))),
      paint: t => m.skin(0.8, 0.72, 0.25).ink(pal.threadAt(0.35 + t * 0.45), 0.85)
        .glow(pal.glow, (0.2 + 0.26 * Math.sin(t * Math.PI)) * lit),
    })
    seal(m, t0)
  }
}

/** Build a complete hovering/roaming swarm colony of small plants bound by gossamer silk threads. */
export function buildSwarm(ctx, m, opts = {}) {
  const { rng, g, pal, height: H } = ctx
  const plan = opts.plan ?? ctx.once('plan', r => r.weighted({ tree: 3, vortex: 2.6, arch: 2.4, ring: 2.3, spire: 2.3 }))
  const kind = opts.kind ?? ctx.once('member', r => r.pick(['bell', 'moth', 'umbrella', 'dart']))
  const want = Math.max(28, Math.min(230, ctx.count(Math.round(g.arms ?? 180))))
  const members = swarmLayout(rng, plan, want, H, clamp(g.spread ?? 0.65, 0.25, 1))
  const palAccent = shiftPal(pal, rng.sign() * rng.range(18, 42), 0.03, 1.08)

  const c = [0, 0, 0]
  for (const mb of members) { c[0] += mb.p[0]; c[1] += mb.p[1]; c[2] += mb.p[2] }
  c[0] /= members.length; c[1] /= members.length; c[2] /= members.length
  let R = H * 0.25
  for (const mb of members) R = Math.max(R, dist(mb.p, c))
  ctx.body = { c, r: R }

  const baseSize = clamp(H * mix(0.035, 0.022, clamp((want - 40) / 190)), H * 0.017, H * 0.04)
  const rhythm = p => clamp(0.5 + 0.42 * ((p[1] - c[1]) * 1.05 + (p[0] - c[0]) * 0.5 + (p[2] - c[2]) * 0.45) / Math.max(H, 0.1), 0.03, 0.97)

  ride(m, p => [H * 0.13, clamp(0.14 + 0.86 * dist(p, c) / Math.max(R, 0.1)), rhythm(p), c, 0, rhythm(p)], () => {
    for (let i = 0; i < members.length; i++) {
      drawSwarmMember(ctx, m, members[i], baseSize, kind, i % 3 === 0 ? palAccent : pal)
    }
    connectSwarmMST(ctx, m, members, H, pal)
  })
  m.at()
}

// =================================================================================================
// 2. COLONIES OF SPECIALISTS (Float, Swimmer, Feeder, Lamp, Stinger — budding in biological order)
// =================================================================================================

/** 5 distinct reusable specialist organs for modular chains (also registered in ORGANS). */
export const SPECIALISTS = {
  /** Pneumatophore: iridescent crested gas-bladder prow with glowing internal gas-pearls and budding nursery. */
  float(ctx, m, f, R, { pal = ctx.pal } = {}) {
    const lit = ctx.lit, nu = ctx.k(24, 12), nv = ctx.k(14, 7)
    m.at(f, R)
    turned(m, [0, -0.18, 0], UP, 0.42, [[0, 0], [0.85, 0.18], [1.0, 0.52], [0.68, 0.85], [0, 0.95]], {
      sides: ctx.sides(10),
      paint: v => m.skin(0.32, 0.65, 0.2).ink(pal.stemAt(0.15 + v * 0.35), 0.55 + 0.4 * v).glow(pal.glow, v * 0.25 * lit),
    })
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * TAU + 0.4
      turned(m, [Math.cos(a) * 0.34, -0.02, Math.sin(a) * 0.34], norm([Math.cos(a), -0.4, Math.sin(a)]), 0.16, PROFILES.ball, {
        sides: 6, paint: v => m.skin(0.75, 0.9, 0.3).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.4 + 0.5 * v) * lit),
      })
    }
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * TAU, y = 0.62 + k * 0.26, rad = k === 1 ? 0 : 0.22
      const tip = [Math.cos(a) * rad, y, Math.sin(a) * rad]
      const t0 = m.solid.length
      tube(m, [[0, 0.1, 0], [tip[0] * 0.5, y * 0.55, tip[2] * 0.5], tip], {
        keepRoot: true, sides: 4, cap: 'round', radius: () => 0.045,
        paint: t => m.skin(0.6, 0.7).ink(pal.threadAt(t)).glow(pal.glow, 0.45 * lit),
      })
      seal(m, t0)
      turned(m, [tip[0], tip[1] - 0.12, tip[2]], UP, 0.22 * (k === 1 ? 1.25 : 0.9), PROFILES.ball, {
        sides: ctx.sides(8), paint: v => m.skin(0.8, 0.95, 0.35).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
      })
    }
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI
      const rib = 1 + 0.09 * Math.cos(a * 6) * Math.sin(b)
      const q = Math.sin(b) * (0.86 + 0.18 * Math.sin(b * 2)) * rib
      return [Math.cos(a) * q, 0.06 + (1 - Math.cos(b)) * 0.92, Math.sin(a) * q]
    }, {
      loop: true, glass: true, paint: (u, v) => {
        const rib = Math.abs(Math.cos(u * TAU * 3)) ** 12
        m.skin(0.92 - rib * 0.35, 1, 0.55).ink(pal.discAt(clamp(0.25 + v * 0.65)))
          .glow(pal.glow, clamp(rib * 0.48 + smooth(0.8, 1, v) * 0.65) * lit)
      },
    })
    surface(m, ctx.k(4, 2), ctx.k(12, 6), (u, v) => {
      const s = (u - 0.5) * 2, ang = mix(-1.1, 1.1, v)
      const baseR = 0.84, fin = 0.56 * Math.sin(v * Math.PI) ** 0.75 * (1 + 0.14 * Math.sin(v * 22))
      const y = 0.98 + Math.cos(ang) * (baseR + (1 - Math.abs(s)) * fin) * 0.92
      const x = Math.sin(ang) * (baseR + (1 - Math.abs(s)) * fin * 0.85)
      const z = s * 0.07 * Math.sin(v * Math.PI)
      return [x, y, z]
    }, {
      thin: true, paint: (u, v) => {
        const rim = 1 - Math.abs(u - 0.5) * 2
        m.skin(0.9, 0.75, 0.5).ink(pal.discAt(clamp(0.4 + rim * 0.55)))
          .glow(pal.glow2, smooth(0.55, 1, rim) * 0.82 * lit)
      },
    })
    m.at()
  },

  /** Nectophore: translucent ribbed jet-propulsion swimming bell with pulsing velum lip and inner nozzle. */
  swimmer(ctx, m, f, R, { pal = ctx.pal } = {}) {
    const lit = ctx.lit, nu = ctx.k(18, 10), nv = ctx.k(10, 5), ribs = 8
    m.at(f, R)
    const t0 = m.solid.length
    tube(m, [[0, -0.32, 0], [0, 0.08, 0], [0, 0.36, 0]], {
      keepRoot: true, sides: 6, cap: 'round', radius: t => mix(0.14, 0.22, t),
      paint: t => m.skin(0.45, 0.7).ink(pal.stemAt(0.3 + t * 0.4)).glow(pal.glow, 0.3 * lit),
    })
    seal(m, t0)
    turned(m, [0, 0.16, 0], UP, 0.32, CLOSED_DROP, {
      sides: ctx.sides(7), paint: v => m.skin(0.6, 0.85, 0.2).ink(pal.throat).glow(pal.glow2, (0.4 + 0.55 * v) * lit),
    })
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, q = Math.sin(v * 1.95) ** 0.78 * (1 + 0.08 * Math.cos(a * ribs))
      const y = 0.08 + (1 - Math.cos(v * 1.85)) * 0.88
      return [Math.cos(a) * q * 0.92, y, Math.sin(a) * q * 0.92]
    }, {
      loop: true, glass: true, paint: (u, v) => {
        const rib = Math.abs(Math.cos(u * TAU * ribs * 0.5)) ** 12
        const lip = smooth(0.84, 1, v)
        m.skin(0.92 - rib * 0.4, 0.98, 0.42).ink(pal.discAt(clamp(0.28 + v * 0.65)))
          .glow(pal.glow, clamp(rib * 0.55 + lip * 0.85) * lit)
      },
    })
    m.at()
  },

  /** Gastrozooid: fleshy pleated trumpet-mouth feeder with glowing gullet and twin curled catching palps. */
  feeder(ctx, m, f, R, { pal = ctx.pal } = {}) {
    const lit = ctx.lit
    m.at(f, R)
    const prof = [
      [0, -0.22], [0.16, -0.15], [0.22, 0.18], [0.48, 0.65], [0.95, 1.15],
      [1.06, 1.32], [0.88, 1.38], [0.58, 1.05], [0.28, 0.62], [0, 0.42],
    ]
    turned(m, [0, 0, 0], UP, 1.0, prof, {
      sides: ctx.sides(14),
      section: (a, v) => 1 + 0.14 * smooth(0.25, 0.8, v) * Math.cos(a * 7),
      paint: v => {
        const inside = smooth(0.58, 0.95, v)
        m.skin(0.54 + inside * 0.25, 0.68, 0.14)
          .ink(inside > 0.5 ? pal.discAt(clamp(1.2 - inside * 0.9)) : pal.backAt(clamp(0.2 + v * 0.65)), 0.55 + 0.45 * Math.sin(v * Math.PI))
          .glow(pal.glow2, (inside * 0.78 + smooth(0.45, 0.6, v) * smooth(0.75, 0.6, v) * 0.5) * lit)
      },
    })
    for (const s of [-1, 1]) {
      const pPts = Array.from({ length: 8 }, (_, j) => {
        const t = j / 7, ang = t * 3.8 * s
        return [s * 0.26 + Math.sin(ang) * 0.24 * t, 0.26 + t * 1.08, Math.cos(ang) * 0.22 * t - 0.1]
      })
      const t0 = m.solid.length
      tube(m, pPts, {
        keepRoot: true, sides: 4, cap: 'point', radius: t => mix(0.068, 0.022, t),
        paint: t => m.skin(0.65, 0.7).ink(pal.threadAt(t)).glow(pal.glow, smooth(0.4, 1, t) * 0.65 * lit),
      })
      seal(m, t0)
    }
    m.at()
  },

  /** Photophore: dark concave reflector-hood cradling a blazing light-pearl behind a clear glass lens. */
  lamp(ctx, m, f, R, { pal = ctx.pal } = {}) {
    const lit = ctx.lit
    m.at(f, R)
    const cupP = [[0, -0.25], [0.22, -0.1], [0.68, 0.16], [1.02, 0.58], [0.95, 0.82], [0.74, 0.72], [0.42, 0.34], [0, 0.22]]
    turned(m, [0, 0, 0], UP, 0.9, cupP, {
      sides: ctx.sides(10),
      section: (a, v) => 1 + 0.1 * Math.cos(a * 5) * smooth(0.2, 0.7, v),
      paint: v => m.skin(0.24, 0.82, 0.38).ink(pal.base.map(c => 0.03 + c * 0.45), 0.5 + 0.45 * v)
        .glow(pal.glow, smooth(0.42, 0.65, v) * smooth(0.85, 0.65, v) * 0.68 * lit),
    })
    turned(m, [0, 0.22, 0], UP, 0.4, PROFILES.ball, {
      sides: ctx.sides(8), paint: v => m.skin(0.85, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.8 + 0.2 * v) * lit),
    })
    surface(m, ctx.k(14, 8), 6, (u, v) => {
      const a = u * TAU, b = v * Math.PI * 0.52, r = Math.sin(b) * 0.76
      return [Math.cos(a) * r, 0.45 + Math.cos(b) * 0.58, Math.sin(a) * r]
    }, {
      loop: true, glass: true, flip: true, paint: (u, v) => m.skin(0.95, 1, 0.55).ink(pal.discAt(0.75 + v * 0.2))
        .glow(pal.glow2, (1 - v) * 0.48 * lit),
    })
    m.at()
  },

  /** Dactylozooid: armoured battery-collar launching a coiled barbed nematocyst whip beaded with glowing lures. */
  stinger(ctx, m, f, R, { pal = ctx.pal, length = 4.2, coil = 1 } = {}) {
    const lit = ctx.lit, rng = ctx.rng
    m.at(f, R)
    turned(m, [0, -0.22, 0], UP, 0.38, [[0, 0], [0.95, 0.2], [1.0, 0.65], [0.55, 0.95], [0, 1.05]], {
      sides: 7, paint: v => m.skin(0.3, 0.7).ink(pal.stemAt(0.2 + v * 0.45)).glow(pal.glow, v * 0.35 * lit),
    })
    const segs = ctx.k(18, 9), q0 = rng.range(0, TAU), turns = 2.6 * coil
    const pts = Array.from({ length: segs + 1 }, (_, i) => {
      const t = i / segs, a = q0 + t * TAU * turns
      const rad = 0.28 * smooth(0.12, 0.55, t) * (1 - t * 0.3) * coil
      return [Math.cos(a) * rad, 0.1 + t * length, Math.sin(a) * rad]
    })
    const t0 = m.solid.length
    tube(m, pts, {
      keepRoot: true, sides: 5, cap: 'point',
      radius: t => mix(0.12, 0.032, t ** 0.8),
      paint: t => m.skin(0.65, 0.72).ink(pal.threadAt(t)).glow(pal.glow, (0.25 + 0.55 * t) * lit),
    })
    seal(m, t0)
    const nBeads = ctx.detail > 0.4 ? 5 : 3
    for (let k = 1; k <= nBeads; k++) {
      const t = k / (nBeads + 0.3), j = clamp(Math.round(t * segs), 1, segs - 1), p = pts[j]
      turned(m, p, norm(sub(pts[j + 1], pts[j - 1])), 0.14 * mix(1.15, 0.72, t), PROFILES.ball, {
        sides: 6, paint: v => m.skin(0.75, 0.9).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, 0.88 * lit),
      })
    }
    const end = pts[segs], eDir = norm(sub(end, pts[segs - 1]))
    turned(m, mad(end, eDir, -0.08), eDir, 0.18, CLOSED_DROP, {
      sides: 6, paint: v => m.skin(0.8, 0.95).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * lit),
    })
    m.at()
  },
}

for (const [k, fn] of Object.entries(SPECIALISTS)) ORGANS['specialist_' + k] = fn

/** Build a complete modular colony of 5 specialist organs budding in strict biological order along a stolon. */
export function buildSpecialistChain(ctx, m, opts = {}) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = opts.plan ?? ctx.once('plan', r => r.weighted({ serpent: 3, helix: 2.6, banner: 2.5, twin: 2.2 }))
  const a0 = rng.range(0, TAU), curl = clamp(g.curl ?? 0.75, 0.25, 1.35)
  const u = clamp(H * (g.girth ?? 0.036), H * 0.022, H * 0.056)
  const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]

  const feederPal = shiftPal(pal, 48, 0.03, 1.12)
  const lampPal = shiftPal(pal, -55, 0.04, 1.18)
  const stingerPal = shiftPal(pal, 115, 0.02, 1.15)

  const spines = []
  const mkPath = (nSeg, fn) => even(Array.from({ length: nSeg + 1 }, (_, i) => fn(i / nSeg)), nSeg)

  if (plan === 'helix') {
    const rMax = H * 0.16 * curl, turns = 1.6 + curl * 0.7
    spines.push(mkPath(ctx.k(48, 22), t => {
      const a = a0 + t * TAU * turns, r = rMax * smooth(0, 0.28, t) * (1 - t * 0.25)
      return [Math.cos(a) * r, H * mix(0.92, 0.18, t), Math.sin(a) * r]
    }))
  } else if (plan === 'banner') {
    // High buoyant prow streaming horizontally/diagonally into an undulating pelagic ribbon banner!
    const span = H * mix(0.62, 0.9, curl * 0.75)
    spines.push(mkPath(ctx.k(46, 20), t => {
      const s = (t - 0.5) * 2
      const y = H * mix(0.86, 0.34, t ** 1.15) + Math.sin(t * Math.PI * 1.8) * H * 0.085
      const wave = Math.sin(t * TAU * 1.35) * H * 0.11 * curl
      return [X[0] * s * span * 0.52 + Z[0] * wave, y, X[2] * s * span * 0.52 + Z[2] * wave]
    }))
  } else if (plan === 'twin') {
    const head = [0, H * 0.92, 0]
    for (const side of [1, -1]) {
      const scaleL = side > 0 ? 1 : 0.72
      spines.push(mkPath(ctx.k(38, 18), t => {
        const a = a0 + side * (0.4 + t * 3.8 * curl), r = H * 0.14 * smooth(0, 0.3, t) * (1 + t * 0.4)
        return [head[0] + Math.cos(a) * r + X[0] * side * H * 0.09 * t, head[1] - t * H * 0.72 * scaleL, head[2] + Math.sin(a) * r + X[2] * side * H * 0.09 * t]
      }))
    }
  } else {
    const span = H * 0.78
    spines.push(mkPath(ctx.k(48, 22), t => {
      const sw = Math.sin(t * Math.PI * 2.2) * H * 0.14 * curl
      const zw = Math.cos(t * Math.PI * 1.8) * H * 0.1 * curl
      return [
        X[0] * mix(-span * 0.42, span * 0.48, t) + Z[0] * sw,
        H * mix(0.9, 0.24, t ** 0.9) + Math.sin(t * Math.PI * 2) * H * 0.06,
        X[2] * mix(-span * 0.42, span * 0.48, t) + Z[2] * zw,
      ]
    }))
  }

  const headP = spines[0][0]
  const midC = spines[0][Math.floor(spines[0].length * 0.45)]
  ctx.body = { c: [midC[0], H * 0.55, midC[2]], r: H * 0.4 }
  const startV = m.n

  // 1. FLOAT (Pneumatophore prow crowning the chain head)
  const f0 = frames(spines[0])[0]
  const prowAxis = norm(add(mul(f0.y, -0.45), mul(UP, 0.9)))
  SPECIALISTS.float(ctx.fork('float'), m, frame(headP, prowAxis), u * 1.98, { pal })

  const totalMods = clamp(Math.round(g.arms ?? 17), 10, 26)
  for (let si = 0; si < spines.length; si++) {
    const line = spines[si], fs = frames(line), N = fs.length - 1
    const at = t => fs[clamp(Math.round(t * N), 0, N)]
    const mult = si === 0 ? 1 : 0.72

    // Muscular ribbed stolon tube carrying pulses from the float to the stingers
    const t0 = m.solid.length
    m.at()
    tube(m, fs, {
      keepRoot: true, sides: ctx.sides(8), cap: 'point',
      radius: t => u * mult * mix(0.24, 0.08, t) * (1 + 0.12 * Math.sin(t * 42)),
      section: a => 1 + 0.08 * Math.cos(a * 4),
      paint: (t, a) => m.skin(0.55, 0.75, 0.2).ink(pal.stemAt(clamp(0.2 + t * 0.7)), 0.7 + 0.3 * t)
        .glow(pal.glow, (0.32 + 0.42 * smooth(0.5, 1, Math.cos(a * 2))) * lit),
    })
    seal(m, t0)

    // Translucent ruffled dorsal fin-crest undulating along the stolon spine
    const finN = ctx.k(28, 12)
    surface(m, 3, finN, (u0, v) => {
      const t = mix(0.05, 0.94, v), f = at(t)
      const hFin = u * mult * 0.85 * Math.sin(clamp(0.04 + v * 0.92) * Math.PI) ** 0.65 * (1 + 0.22 * Math.sin(v * 26))
      const ruff = Math.sin(v * 34) * u * mult * 0.22 * u0
      const upDir = norm(add(mul(f.x, 0.4), mul(UP, 0.92)))
      return add(f.o, add(mul(upDir, u0 * hFin), mul(f.z, ruff)))
    }, {
      thin: true, paint: (u0, v) => m.skin(0.9, 0.75, 0.42).ink(pal.discAt(clamp(0.25 + u0 * 0.65)), 0.68 + 0.32 * u0)
        .glow(pal.glow, smooth(0.62, 1, u0) * 0.75 * lit),
    })

    // 2. SWIMMERS (Nectophores): t = 0.07 .. 0.38, rhythmic overlapping jet-propulsion train
    const nSwim = Math.max(4, Math.round(totalMods * 0.34 * mult * clamp(0.45 + ctx.detail * 0.55, 0.5, 1)))
    for (let i = 0; i < nSwim; i++) {
      const q = nSwim > 1 ? i / (nSwim - 1) : 0.5
      const t = mix(0.07, 0.38, q), f = at(t)
      const pairs = i < 1 ? 1 : 2
      for (let p = 0; p < pairs; p++) {
        const ang = i * 1.32 + p * Math.PI + a0
        const side = add(mul(f.x, Math.cos(ang)), mul(f.z, Math.sin(ang)))
        const bellDir = norm(add(mul(side, 0.84), mul(f.y, 0.54)))
        const sz = u * mult * mix(0.68, 1.34, Math.sin(clamp(0.15 + q * 0.85) * Math.PI * 0.85))
        SPECIALISTS.swimmer(ctx.fork(`sw_${si}_${i}_${p}`), m, frame(f.o, bellDir), sz, { pal })
      }
    }

    // 3. FEEDERS (Gastrozooids): t = 0.39 .. 0.75, warm pleated trumpet mouths opening outward/downward
    const nFeed = Math.max(3, Math.round(totalMods * 0.28 * mult * clamp(0.45 + ctx.detail * 0.55, 0.5, 1)))
    for (let i = 0; i < nFeed; i++) {
      const q = nFeed > 1 ? i / (nFeed - 1) : 0.5
      const t = mix(0.39, 0.75, q), f = at(t)
      const ang = i * GOLDEN + a0 + 0.5
      const side = add(mul(f.x, Math.cos(ang)), mul(f.z, Math.sin(ang)))
      const feedDir = norm(add(mul(side, 0.9), add(mul(f.y, 0.15), [0, -0.32, 0])))
      const sz = u * mult * mix(1.12, 0.78, q) * rng.range(0.88, 1.12)
      SPECIALISTS.feeder(ctx.fork(`fd_${si}_${i}`), m, frame(f.o, feedDir), sz, { pal: feederPal })
    }

    // 4. LAMPS (Photophores): t = 0.42 .. 0.85, hooded reflector lanterns beaming outward along the body
    const nLamp = Math.max(3, Math.round(totalMods * 0.26 * mult * clamp(0.45 + ctx.detail * 0.55, 0.5, 1)))
    for (let i = 0; i < nLamp; i++) {
      const q = nLamp > 1 ? i / (nLamp - 1) : 0.5
      const t = mix(0.42, 0.85, q), f = at(t)
      const ang = i * GOLDEN + a0 + Math.PI
      const side = add(mul(f.x, Math.cos(ang)), mul(f.z, Math.sin(ang)))
      const lampDir = norm(add(mul(side, 0.92), [0, 0.34, 0]))
      const sz = u * mult * mix(0.98, 0.62, q)
      SPECIALISTS.lamp(ctx.fork(`lp_${si}_${i}`), m, frame(f.o, lampDir), sz, { pal: lampPal })
    }

    // 5. STINGERS (Dactylozooids): t = 0.56 .. 0.98, coiled beaded stinging whips trailing from the tail
    const nSting = Math.max(4, Math.round((g.tendrils ?? 14) * mult * clamp(0.4 + ctx.detail * 0.6, 0.42, 1)))
    for (let i = 0; i < nSting; i++) {
      const q = nSting > 1 ? i / (nSting - 1) : 0.5
      const t = mix(0.56, 0.98, q), f = at(t)
      const ang = i * GOLDEN + a0
      const side = add(mul(f.x, Math.cos(ang)), mul(f.z, Math.sin(ang)))
      const downDir = norm(add(mul(DOWN, 0.85), add(mul(side, 0.35), mul(f.y, 0.25))))
      const maxLen = Math.max(H * 0.08, (f.o[1] - H * 0.05) * 0.88)
      const whipLen = Math.min(maxLen, H * 0.22 * (g.tendrilLength ?? 1) * mix(1.05, 0.58, q) * rng.range(0.75, 1.15))
      const sz = u * mult * mix(0.48, 0.3, q)
      SPECIALISTS.stinger(ctx.fork(`st_${si}_${i}`), m, frame(f.o, downDir), sz, {
        pal: stingerPal, length: whipLen / Math.max(sz, 1e-4), coil: mix(0.7, 1.25, curl * 0.7),
      })
    }
  }

  let reach = H * 0.5
  const P = m.posA
  for (let i = startV; i < m.n; i++) {
    const d = Math.hypot(P[i * 3] - headP[0], P[i * 3 + 1] - headP[1], P[i * 3 + 2] - headP[2])
    if (d > reach) reach = d
  }
  const amp = H * 0.18
  for (let i = startV; i < m.n; i++) {
    const d = Math.hypot(P[i * 3] - headP[0], P[i * 3 + 1] - headP[1], P[i * 3 + 2] - headP[2])
    const al = clamp(d / reach, 0, 1)
    m.rootA.set([headP[0], headP[1], headP[2], 0, 1, 0, 1], i * 7)
    m.bindA[i * 4] = 0; m.bindA[i * 4 + 1] = 0.2; m.bindA[i * 4 + 2] = amp; m.bindA[i * 4 + 3] = 0.25
    m.skinA[i * 4 + 3] = al
  }
  m.at()
}
