// Pathmolds: a slime-mould net that spreads over stones, finds the food pebbles around it, and shrinks back
// to the shortest pulsing tubes between them. Seeds span foraging fan-nets, pruning webs, and solved fruiting highways.
import { add, clamp, cross, curve, dist, dot, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { PROFILES, frames, surface, turned } from '../core/shapes.js'
import { mixc, pathAt, seal, sealedTube, segDist, shade, SUNK, UP } from './starred.js'

/** Draw a faceted mineral food pebble resting solidly on or embedded in its support. */
function drawPebble(ctx, m, c, rx, ry, rz, a0, seed, fed) {
  const { pal, lit } = ctx, ca = Math.cos(a0), sa = Math.sin(a0)
  const nu = ctx.k(20, 10), nv = ctx.k(14, 7)
  // Pale warm mineral nutrient stone, clearly separated in value from dark rock/wood and vivid glowing slime.
  const rockA = mixc(pal.stemAt(0.68), [0.58, 0.52, 0.44], 0.45)
  const rockB = mixc(pal.thread, [0.82, 0.76, 0.66], 0.4)
  m.at()
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI
    const sx = Math.cos(a) * Math.sin(b), sy = -Math.cos(b), sz = Math.sin(a) * Math.sin(b)
    const n = fbm(sx * 2.2 + seed, sy * 2.2, sz * 2.2, 3)
    const [f1, f2] = cells(sx * 2.8 + seed * 0.7, sy * 2.8, sz * 2.8)
    const facet = 1 + 0.11 * n - 0.09 * smooth(0.09, 0, f2 - f1)
    const lx = sx * rx * facet, ly = sy * ry * (sy < 0 ? 0.65 : 1) * facet, lz = sz * rz * facet
    const wx = c[0] + lx * ca - lz * sa, wz = c[2] + lx * sa + lz * ca
    return [wx, Math.max(0, c[1] + ly), wz]
  }, {
    loop: true,
    paint: (u, v, p, nn) => {
      const n = fbm(p[0] / rx * 1.5 + seed, p[1] / ry * 1.5, p[2] / rz * 1.5, 3)
      const pore = smooth(0.24, 0.08, cells(p[0] / rx * 3.4 + seed, p[1] / ry * 3.4, p[2] / rz * 3.4)[0])
      const up = smooth(-0.3, 0.7, nn[1])
      let col = mixc(rockA, rockB, clamp(0.32 + up * 0.48 + n * 0.32))
      col = mixc(col, shade(pal.base, 0.7), pore * 0.38)
      if (fed > 0) col = mixc(col, pal.disc, fed * (0.14 + 0.16 * pore))
      m.root(p, UP, false).bind(0, 0).flex(0).skin(0.16 + fed * 0.14, 0.34 + fed * 0.22).ink(col, (0.64 + 0.36 * up) * ctx.ground(p)).glow(pal.glow, fed * pore * 0.28 * lit)
    },
  })
}

/** Run a conductance-adaptation flow solver between food nodes to prune a web into shortest transport tubes. */
function solveNetwork(nodes, edges, foodIdx, stage, rng) {
  const N = nodes.length, E = edges.length
  const D = new Float32Array(E), P = new Float32Array(N)
  for (let i = 0; i < E; i++) D[i] = 0.55 + rng.range(-0.12, 0.12)
  const adj = Array.from({ length: N }, () => [])
  for (let i = 0; i < E; i++) {
    const e = edges[i]
    adj[e.a].push([e.b, i]); adj[e.b].push([e.a, i])
  }
  const iters = Math.round(mix(2, 40, stage ** 1.15)), dt = 0.24, mu = 1.48
  const flux = new Float32Array(E)
  for (let it = 0; it < iters; it++) {
    flux.fill(0)
    const pairs = Math.min(foodIdx.length, 6)
    for (let k = 0; k < pairs; k++) {
      const s = foodIdx[k % foodIdx.length]
      const t = foodIdx[(k + 1 + (it + k) % Math.max(1, foodIdx.length - 1)) % foodIdx.length]
      if (s === t) continue
      P.fill(0); P[s] = 1; P[t] = -1
      for (let sweep = 0; sweep < 14; sweep++) {
        for (let i = 0; i < N; i++) {
          if (i === s || i === t) continue
          let num = 0, den = 0
          for (const [nb, ei] of adj[i]) {
            const g = D[ei] / edges[ei].len
            num += g * P[nb]; den += g
          }
          if (den > 1e-9) P[i] = num / den
        }
      }
      for (let i = 0; i < E; i++) {
        const e = edges[i], q = (D[i] / e.len) * Math.abs(P[e.a] - P[e.b])
        if (q > flux[i]) flux[i] = q
      }
    }
    for (let i = 0; i < E; i++) {
      const q = flux[i] * 2.4, fq = (q ** mu) / (1 + q ** mu)
      D[i] = clamp(D[i] + dt * (fq - D[i] * 0.85), 0.004, 2.2)
    }
  }
  // Stitch captured food pebbles along minimum-cost flow highways so every fed pebble connects cleanly.
  const keep = new Uint8Array(E), inTree = new Uint8Array(N)
  const reachCount = stage < 0.28 ? Math.max(3, Math.round(foodIdx.length * mix(0.55, 0.92, stage / 0.28))) : foodIdx.length
  const target = new Set(foodIdx.slice(0, reachCount))
  const distTo = new Float32Array(N), prevNode = new Int32Array(N), prevEdge = new Int32Array(N)
  inTree[foodIdx[0]] = 1
  const reached = new Set([foodIdx[0]])
  while (reached.size < target.size) {
    distTo.fill(1e9); prevNode.fill(-1); prevEdge.fill(-1)
    const used = new Uint8Array(N)
    for (let i = 0; i < N; i++) if (inTree[i]) distTo[i] = 0
    for (let step = 0; step < N; step++) {
      let u = -1, best = 1e9
      for (let i = 0; i < N; i++) if (!used[i] && distTo[i] < best) { best = distTo[i]; u = i }
      if (u < 0) break
      used[u] = 1
      for (const [v, ei] of adj[u]) {
        const w = edges[ei].len / (0.18 + D[ei])
        if (distTo[u] + w < distTo[v]) { distTo[v] = distTo[u] + w; prevNode[v] = u; prevEdge[v] = ei }
      }
    }
    let pick = -1, bestD = 1e9
    for (const f of target) if (!reached.has(f) && distTo[f] < bestD) { bestD = distTo[f]; pick = f }
    if (pick < 0) break
    reached.add(pick)
    let cur = pick
    while (cur >= 0 && !inTree[cur]) {
      inTree[cur] = 1
      if (prevEdge[cur] >= 0) keep[prevEdge[cur]] = 1
      cur = prevNode[cur]
    }
  }
  const flow = new Float32Array(E)
  for (let i = 0; i < E; i++) {
    flow[i] = keep[i] ? Math.max(D[i], mix(0.7, 1.42, stage)) : D[i] * mix(1.18, 0.06, stage)
  }
  return { flow, keep, reached }
}

/** Veined advancing fan membrane spreading across a substrate surface in early/mid foraging stages. */
function fanVeil(ctx, m, origin, dir, normal, radius, seed, slime, surfFn, embed) {
  const { pal, lit } = ctx
  const n = norm(normal), proj = sub(dir, mul(n, dot(dir, n)))
  const fwd = len(proj) > 1e-4 ? norm(proj) : perp(n), side = norm(cross(n, fwd))
  const nu = ctx.k(16, 8), nv = ctx.k(9, 4), span = 1.75
  m.at()
  surface(m, nu, nv, (u, v) => {
    const s = (u - 0.5) * 2, a = s * span * 0.5
    const sc = 1 + 0.2 * Math.sin(u * 6 * Math.PI + seed) ** 2 * smooth(0.28, 1, v)
    const r = radius * v * sc
    const d = add(mul(fwd, Math.cos(a)), mul(side, Math.sin(a)))
    const ruffle = radius * 0.03 * Math.sin(u * 10 * Math.PI + seed) * v
    const p = add(origin, add(mul(d, r), mul(n, ruffle - embed * (1 - v))))
    if (surfFn && v > 0) {
      const sy = surfFn(p[0], p[2])
      return [p[0], Math.max(0.004, mix(p[1], sy + radius * 0.018 + ruffle, smooth(0, 0.35, v))), p[2]]
    }
    return [p[0], Math.max(0.004, p[1] - r * 0.14 * v), p[2]]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const vein = Math.abs(Math.cos((u * 7 + Math.sin(v * 5 + seed) * 0.25) * Math.PI)) ** 12
      const rim = smooth(0.72, 1, v)
      const col = mixc(slime(0.25 + v * 0.55), pal.rim, rim * 0.48 + vein * 0.32)
      m.root(p, UP, false).bind(0, 0).flex(0, v, seed % 1).skin(0.86, 0.92, 0.18).ink(ctx.mark(col, p, v), 0.72 + 0.28 * v).glow(rim > 0.5 ? pal.glow2 : pal.glow, clamp(vein * 0.6 + rim * 0.78) * lit)
    },
  })
}

/** Delicate nodding fruiting sporangium built as a stem round its own spine (part = 0 -> zero beating slip). */
function sporangiumPin(ctx, m, base, dir, h, ph, slime) {
  const { pal, lit } = ctx
  const d = norm(add(dir, UP)), side = perp(d)
  const rootP = mad(base, d, -h * 0.06)
  const N = ctx.k(9, 5), pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const bow = Math.sin(t * Math.PI) * h * 0.12
    const q = add(mad(rootP, d, t * h * 0.88), mul(side, bow))
    pts.push([q[0], Math.max(0.003, q[1]), q[2]])
  }
  const at = pathAt(pts), top = pts[N], td = norm(sub(top, pts[N - 1])), rStalk = h * 0.032
  m.at().bind(0, ph)
  sealedTube(m, pts, {
    keepRoot: true, sides: ctx.sides(5), cap: 'none',
    radius: t => rStalk * (1.5 - 0.75 * t + 0.9 * Math.exp(-t * 14)),
    paint: t => m.root(at(t), UP, false).flex(h * 0.07, t, ph).skin(0.42, 0.68).ink(mixc(pal.base, slime(0.35), 0.38 + t * 0.5), 0.6 + 0.4 * t).glow(pal.glow, t * 0.26 * lit),
  })
  const headR = h * 0.115
  m.at().bind(0, ph).root(top, UP, false); m.held = true
  turned(m, mad(top, td, -headR * 0.18), td, headR, PROFILES.ball, {
    sides: ctx.sides(9),
    paint: v => m.flex(h * 0.07, 1, ph).skin(0.76, 0.96, 0.35).ink(mixc(slime(0.65), pal.tip, v * 0.65)).glow(pal.glow2, (0.58 + 0.42 * v) * lit),
  })
  m.held = false; m.at()
  return { a: base, b: mad(top, td, headR), r: headR }
}

export function pathmold(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ mound: 3, cairn: 3, arch: 2.6, crater: 2.4 }))
  const stage = clamp(g.stage ?? rng.next(), 0, 1)
  const nFood = clamp(Math.round(g.pebbles ?? 7), 5, 10)
  const a0 = rng.range(0, TAU), seed = rng.range(0, 90)
  const ca = Math.cos(a0), sa = Math.sin(a0)
  const rot = ([x, y, z]) => [x * ca - z * sa, y, x * sa + z * ca]

  // Vivid wet plasmodium colour ramp travelling from saturated disc core to luminous pale rim.
  const slime = t => mixc(pal.discAt(clamp(0.18 + t * 0.75)), pal.rim, smooth(0.62, 1, t) * 0.45)
  // Quiet dark matte substrate tones (no loud skin mottling!) so food pebbles and glowing slime net read clearly.
  const barkLo = shade(mixc(pal.base, [0.09, 0.075, 0.06], 0.55), 0.75)
  const barkHi = shade(mixc(pal.stemAt(0.18), [0.22, 0.18, 0.15], 0.5), 0.82)
  const soil = (ny, n, groove = 0) => shade(mixc(barkLo, barkHi, clamp(0.28 + ny * 0.45 + n * 0.32)), 1 - groove * 0.38)

  const pebbles = []
  const nodes = []
  const obstacles = [] // { a, b, r } solid substrate segments kept clear of sporangia
  let surfY = () => 0, hasHeightfield = false, archSamples = null

  // 1. Sculpt the organic 3D substrate and seat food pebbles firmly on it.
  if (plan === 'mound') {
    hasHeightfield = true
    const Rm = H * mix(0.64, 0.9, g.spread ?? 0.5), Hm = H * rng.range(0.46, 0.62)
    surfY = (x, z) => {
      const r = Math.hypot(x, z) / Rm
      if (r >= 1) return 0
      const dome = Math.cos(r * Math.PI * 0.5) ** 1.3 * Hm
      const terrace = Math.sin(r * 7.5 + seed) * Hm * 0.032 * (1 - r)
      const ridge = fbm(x / Rm * 2.6 + seed, z / Rm * 2.6, 1.3, 3) * Hm * 0.26 * (1 - r * r)
      return Math.max(0, dome + ridge + terrace)
    }
    const t0 = m.solid.length
    m.at()
    surface(m, ctx.k(44, 18), ctx.k(24, 10), (u, v) => {
      const a = u * TAU, q = 1 - v, r = Rm * q * (1 + 0.12 * Math.sin(a * 4 + seed) + 0.06 * Math.cos(a * 7 - seed))
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      return [x, v === 0 ? 0 : surfY(x, z), z]
    }, {
      loop: true,
      paint: (u, v, p, nn) => {
        const n = fbm(p[0] / Rm * 4.5 + seed, p[1] / Hm * 4.5, p[2] / Rm * 4.5, 3)
        const [c1, c2] = cells(p[0] / Rm * 6 + seed, p[1] / Hm * 6, p[2] / Rm * 6)
        const crack = smooth(0.14, 0.02, c2 - c1)
        m.root(p, UP, false).bind(0, 0).flex(0).skin(0.06, 0.16).ink(soil(nn[1], n, crack), (0.48 + 0.52 * smooth(-0.2, 0.8, nn[1])) * (1 - crack * 0.25) * ctx.ground(p)).glow()
      },
    })
    seal(m, t0)
    // Food pebbles nested across the flanks, crown, and rim.
    for (let i = 0; i < nFood; i++) {
      const q = i === 0 ? 0.1 : mix(0.3, 0.94, Math.sqrt((i + 0.3) / nFood))
      const a = a0 + i * GOLDEN + rng.range(-0.18, 0.18), r = Rm * q
      const x = Math.cos(a) * r, z = Math.sin(a) * r, pr = H * mix(0.108, 0.068, i / nFood) * rng.range(0.85, 1.18)
      const yBase = surfY(x, z), c = [x, Math.max(pr * 0.45, yBase + pr * 0.2), z]
      pebbles.push({ c, rx: pr * rng.range(0.9, 1.25), ry: pr * rng.range(0.62, 0.9), rz: pr * rng.range(0.85, 1.2), a: rng.range(0, TAU), seed: seed + i * 7.1 })
    }
    const nWay = ctx.k(44, 22)
    for (let i = 0; i < nWay; i++) {
      const q = Math.sqrt((i + 0.5) / nWay) * 0.94, a = a0 + i * GOLDEN * 1.37
      const x = Math.cos(a) * Rm * q, z = Math.sin(a) * Rm * q, y = surfY(x, z)
      const e = Rm * 0.03, gx = surfY(x + e, z) - surfY(x - e, z), gz = surfY(x, z + e) - surfY(x, z - e)
      nodes.push({ p: [x, y, z], n: norm([-gx, 2 * e, -gz]), food: -1, pebble: -1 })
    }
  } else if (plan === 'cairn') {
    // Stepped cairn of weathered dark slate slabs with clear overhangs where slime nets cascade down.
    hasHeightfield = true
    const baseR = H * 0.54, tiers = 4, slabs = []
    let prevTop = 0, prevC = [0, 0, 0], prevR = baseR
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1), rx = baseR * mix(1.02, 0.38, f), rz = rx * rng.range(0.82, 1.08)
      const ry = H * mix(0.13, 0.09, f), ang = a0 + t * 0.95
      const shift = t === 0 ? [0, 0, 0] : rot([Math.sin(f * 3 + seed) * prevR * 0.22, 0, Math.cos(f * 2.5 + seed) * prevR * 0.2])
      const cy = t === 0 ? ry * 0.46 : prevTop + ry * 0.42
      const c = [prevC[0] * 0.5 + shift[0], cy, prevC[2] * 0.5 + shift[2]]
      slabs.push({ c, rx, ry, rz, a: ang })
      prevTop = cy + ry * 0.92; prevC = c; prevR = Math.min(rx, rz)
      const ct = Math.cos(ang), st = Math.sin(ang)
      m.at()
      surface(m, ctx.k(26, 12), ctx.k(14, 7), (u, v) => {
        const a = u * TAU, b = v * Math.PI, sx = Math.cos(a) * Math.sin(b), sy = -Math.cos(b), sz = Math.sin(a) * Math.sin(b)
        const [f1, f2] = cells(sx * 2.6 + seed + t * 5, sy * 2.6, sz * 2.6)
        const n = 1 + 0.08 * fbm(sx * 2.5 + seed + t * 5, sy * 2.5, sz * 2.5, 3) - 0.08 * smooth(0.1, 0, f2 - f1)
        const lx = sx * rx * n, ly = sy * ry * (sy < 0 ? 0.85 : 0.96) * n, lz = sz * rz * n
        return [c[0] + lx * ct - lz * st, Math.max(0, c[1] + ly), c[2] + lx * st + lz * ct]
      }, {
        loop: true,
        paint: (u, v, p, nn) => {
          const n = fbm(p[0] / rx * 3.5 + seed, p[1] / ry * 3.5, p[2] / rz * 3.5, 3)
          const [c1, c2] = cells(p[0] / rx * 4 + seed, p[1] / ry * 4, p[2] / rz * 4)
          const crack = smooth(0.12, 0.01, c2 - c1)
          m.root(p, UP, false).bind(0, 0).flex(0).skin(0.06, 0.18).ink(soil(nn[1], n, crack), (0.52 + 0.48 * smooth(-0.2, 0.8, nn[1])) * ctx.ground(p)).glow()
        },
      })
    }
    surfY = (x, z) => {
      let best = 0
      for (const s of slabs) {
        const dx = x - s.c[0], dz = z - s.c[2], ct = Math.cos(s.a), st = Math.sin(s.a)
        const lx = dx * ct + dz * st, lz = -dx * st + dz * ct
        const q = Math.hypot(lx / s.rx, lz / s.rz)
        if (q < 1) best = Math.max(best, s.c[1] + s.ry * Math.sqrt(Math.max(0, 1 - q * q)))
      }
      return best
    }
    for (let i = 0; i < nFood; i++) {
      const t = i / Math.max(1, nFood - 1)
      const slab = slabs[Math.min(slabs.length - 1, Math.floor(t * slabs.length))]
      const a = a0 + i * GOLDEN + 0.4, rad = i === nFood - 1 ? 0.08 * slab.rx : Math.min(slab.rx, slab.rz) * rng.range(0.48, 0.78)
      const x = slab.c[0] + Math.cos(a) * rad, z = slab.c[2] + Math.sin(a) * rad
      const pr = H * mix(0.094, 0.068, t) * rng.range(0.85, 1.15)
      const sy = surfY(x, z)
      const y = i < 2 ? pr * 0.42 : Math.max(pr * 0.42, sy + pr * 0.02)
      pebbles.push({ c: [x, y, z], rx: pr * 1.1, ry: pr * 0.78, rz: pr, a: rng.range(0, TAU), seed: seed + i * 6.3 })
    }
    for (let i = 0, nw = ctx.k(34, 18); i < nw; i++) {
      const slab = slabs[i % slabs.length], a = a0 + i * GOLDEN * 1.6, q = rng.range(0.35, 0.88)
      const x = slab.c[0] + Math.cos(a) * slab.rx * q, z = slab.c[2] + Math.sin(a) * slab.rz * q
      nodes.push({ p: [x, Math.max(0.005, surfY(x, z)), z], n: norm([Math.cos(a) * 0.5, 0.85, Math.sin(a) * 0.5]), food: -1, pebble: -1 })
    }
  } else if (plan === 'arch') {
    // Gnarled decaying fallen nurse-log arch with flared buttress roots and broken side snags.
    const span = H * mix(0.56, 0.74, g.spread ?? 0.5), archH = H * rng.range(0.5, 0.68), rLog = H * rng.range(0.085, 0.118)
    const archPts = curve([
      rot([-span * 1.02, 0, H * 0.04]),
      rot([-span * 0.86, archH * 0.44, -H * 0.06]),
      rot([-span * 0.34, archH * 0.96, H * 0.05]),
      rot([span * 0.24, archH * 0.98, -H * 0.05]),
      rot([span * 0.78, archH * 0.52, H * 0.04]),
      rot([span * 1.0, 0, -H * 0.03]),
    ], ctx.k(36, 16))
    const archFs = frames(archPts)
    const logR = t => {
      // Taper gently from the thick buttress root-end (t=0) to the gnarled far end (t=1), flaring cleanly into the soil at both ends.
      const base = rLog * mix(1.18, 0.82, t)
      const butt0 = 1 + 0.78 * Math.exp(-t * 14)
      const butt1 = 1 + 0.52 * Math.exp(-(1 - t) * 14)
      const gnarl = 1 + 0.14 * Math.sin(t * 19 + seed) + 0.08 * Math.cos(t * 31 - seed)
      return base * butt0 * butt1 * gnarl
    }
    archSamples = archFs.map(fr => ({ p: fr.o, r: logR(fr.t) }))
    for (let i = 1; i < archSamples.length; i++) {
      obstacles.push({ a: archSamples[i - 1].p, b: archSamples[i].p, r: Math.max(archSamples[i - 1].r, archSamples[i].r) })
    }
    m.at()
    sealedTube(m, archFs, {
      keepRoot: true, sides: ctx.sides(16), cap: 'none',
      radius: logR,
      section: (a, t) => {
        const flute = (Math.exp(-t * 10) + Math.exp(-(1 - t) * 10) * 0.6) * 0.22 * Math.cos(a * 5 + seed)
        return 1 + 0.1 * Math.cos(a * 7 + t * 11 + seed) + 0.06 * Math.sin(a * 11 - t * 6) + flute
      },
      paint: (t, a, p, nn) => {
        const n = fbm(p[0] / rLog * 1.4 + seed, p[1] / rLog * 1.4, p[2] / rLog * 1.4, 3)
        const furrow = Math.max(0, -Math.cos(a * 7 + t * 11 + seed)) ** 4
        m.root(p, UP, false).bind(0, 0).flex(0).skin(0.06, 0.16).ink(soil(nn[1], n, furrow), (0.48 + 0.52 * smooth(-0.4, 0.7, nn[1])) * (1 - furrow * 0.28) * ctx.ground(p)).glow()
      },
    })
    // Two short broken snag stubs sprouting off the weathered log so it reads unmistakably as deadwood, not a tube.
    for (let s = 0; s < 2; s++) {
      const ts = s === 0 ? rng.range(0.24, 0.36) : rng.range(0.64, 0.76)
      const fr = archFs[Math.round(ts * (archFs.length - 1))], rs = logR(ts) * 0.52
      const sgn = s === 0 ? 1 : -1
      const sDir = norm(add(mul(fr.z, sgn * 0.85), add(mul(UP, 0.55), mul(fr.y, 0.25))))
      const sL = H * rng.range(0.12, 0.2)
      const sPts = curve([mad(fr.o, sDir, rs * 0.35), mad(fr.o, sDir, sL * 0.58), add(mad(fr.o, sDir, sL), [0, sL * 0.15, 0])], 7)
      sealedTube(m, sPts, {
        keepRoot: true, sides: 8, cap: 'round',
        radius: q => rs * mix(1.0, 0.38, q),
        section: a => 1 + 0.14 * Math.cos(a * 5 + s),
        paint: (q, a, p, nn) => {
          const n = fbm(p[0] / rs + seed, p[1] / rs, p[2] / rs, 2)
          m.root(p, UP, false).bind(0, 0).flex(0).skin(0.06, 0.16).ink(soil(nn[1], n, 0.2), ctx.ground(p)).glow()
        },
      })
      obstacles.push({ a: sPts[0], b: sPts[sPts.length - 1], r: rs })
    }
    // Food pebbles: half seated deeply into the log crest/flanks, half on the ground round its feet.
    const onLog = Math.max(3, Math.round(nFood * 0.55))
    for (let i = 0; i < nFood; i++) {
      const pr = H * rng.range(0.068, 0.098)
      if (i < onLog) {
        const t = mix(0.16, 0.84, i / Math.max(1, onLog - 1))
        const fr = archFs[Math.min(archFs.length - 1, Math.round(t * (archFs.length - 1)))]
        const side = (i % 2 ? 1 : -1) * rng.range(0.25, 0.62)
        const lat = rot([0, 0, side]), rawUp = add(mul(UP, 0.88), lat)
        const rawPerp = sub(rawUp, mul(fr.y, dot(rawUp, fr.y)))
        const radDir = len(rawPerp) > 1e-4 ? norm(rawPerp) : fr.x
        pebbles.push({ c: mad(fr.o, radDir, logR(t) * 0.68), rx: pr * 1.1, ry: pr * 0.76, rz: pr, a: rng.range(0, TAU), seed: seed + i * 5.7, elevated: true })
      } else {
        const k = i - onLog, m2 = Math.max(1, nFood - onLog)
        const fx = mix(-span * 0.82, span * 0.82, (k + 0.5) / m2), fz = (k % 2 ? 1 : -1) * H * rng.range(0.22, 0.44)
        pebbles.push({ c: rot([fx, pr * 0.42, fz]), rx: pr * 1.15, ry: pr * 0.7, rz: pr * 1.05, a: rng.range(0, TAU), seed: seed + i * 5.7 })
      }
    }
    for (let i = 0, nw = ctx.k(24, 14); i < nw; i++) {
      const t = mix(0.05, 0.95, i / (nw - 1)), fr = archFs[Math.min(archFs.length - 1, Math.round(t * (archFs.length - 1)))]
      const ang = i * 2.1 + seed, rHere = logR(t) * 0.95
      const side = add(mul(fr.x, Math.cos(ang) * rHere), mul(fr.z, Math.sin(ang) * rHere))
      const p = add(fr.o, side)
      nodes.push({ p: [p[0], Math.max(0.008, p[1]), p[2]], n: norm(side), food: -1, pebble: -1, elevated: p[1] > H * 0.15 })
    }
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12
      nodes.push({ p: rot([mix(-span * 0.8, span * 0.8, t), 0.008, Math.sin(t * 7 + seed) * H * 0.25]), n: UP, food: -1, pebble: -1 })
    }
  } else {
    // 'crater': ring of jagged faceted dark basalt pillars enclosing a brood basin, bridged by suspended slime catenaries.
    const ringR = H * mix(0.42, 0.58, g.spread ?? 0.5), nSt = Math.max(5, Math.min(8, nFood))
    const t0 = m.solid.length
    m.at()
    surface(m, ctx.k(32, 14), ctx.k(10, 5), (u, v) => {
      const a = u * TAU, r = ringR * 1.18 * (1 - v)
      const rim = Math.sin(v * Math.PI) ** 1.35 * H * 0.09 * (1 + 0.22 * Math.sin(a * 5 + seed))
      return [Math.cos(a) * r, v === 0 ? 0 : Math.max(0.004, rim), Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v, p, nn) => {
        const n = fbm(p[0] / ringR * 4.5 + seed, p[1] / H * 4.5, p[2] / ringR * 4.5, 3)
        m.root(p, UP, false).bind(0, 0).flex(0).skin(0.06, 0.18).ink(soil(nn[1], n, 0.15), ctx.ground(p)).glow()
      },
    })
    seal(m, t0)
    for (let i = 0; i < nSt; i++) {
      const a = a0 + i / nSt * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)]
      const ph = H * mix(0.32, 0.78, ((i * 3) % nSt) / Math.max(1, nSt - 1)) * rng.range(0.85, 1.12)
      const pr = H * rng.range(0.072, 0.108), base = [out[0] * ringR, 0, out[2] * ringR]
      const lean = rng.range(-0.2, 0.22), top = [base[0] + out[0] * ph * lean, ph, base[2] + out[2] * ph * lean]
      const pts = curve([base, add(lerp(base, top, 0.5), mul(out, pr * 0.28)), top], 8)
      m.at()
      sealedTube(m, pts, {
        keepRoot: true, sides: ctx.sides(10), cap: 'round',
        radius: t => pr * (1.15 - 0.48 * t + 0.55 * Math.exp(-t * 10)) * (1 + 0.08 * Math.sin(t * 14 + i)),
        section: (ang, t) => 1 + 0.18 * Math.cos(ang * 5 + i + t * 2) - 0.08 * Math.abs(Math.sin(ang * 2.5 + i)),
        paint: (t, ang, p, nn) => {
          const n = fbm(p[0] / pr * 1.4 + seed, p[1] / pr * 1.4, p[2] / pr * 1.4, 3)
          const groove = Math.max(0, -Math.cos(ang * 5 + i + t * 2)) ** 3
          m.root(p, UP, false).bind(0, 0).flex(0).skin(0.06, 0.2).ink(soil(nn[1], n, groove), ctx.ground(p)).glow()
        },
      })
      obstacles.push({ a: base, b: top, r: pr })
      const fr = H * rng.range(0.068, 0.094)
      pebbles.push({ c: [top[0], top[1] + fr * 0.35, top[2]], rx: fr * 1.1, ry: fr * 0.78, rz: fr, a: a + 0.5, seed: seed + i * 8.3, elevated: true })
      for (const f of [0.25, 0.6]) {
        const wp = lerp(base, top, f)
        nodes.push({ p: mad(wp, out, -pr * (0.95 - 0.35 * f)), n: mul(out, -1), food: -1, pebble: -1, elevated: f > 0.4 })
      }
    }
    const cr = H * 0.095
    pebbles.push({ c: [0, cr * 0.52, 0], rx: cr * 1.25, ry: cr * 0.68, rz: cr * 1.15, a: a0, seed: seed + 41 })
    for (let i = 0; i < 10; i++) {
      const a = a0 + i / 10 * TAU, r = ringR * 0.52
      nodes.push({ p: [Math.cos(a) * r, 0.02 * H, Math.sin(a) * r], n: UP, food: -1, pebble: -1 })
    }
  }

  // Add one primary food node atop every food pebble.
  const foodIdx = []
  pebbles.forEach((pb, i) => {
    const idx = nodes.length
    nodes.push({ p: [pb.c[0], pb.c[1] + pb.ry * 0.88, pb.c[2]], n: UP, food: i, pebble: i, elevated: !!pb.elevated })
    foodIdx.push(idx)
  })

  // 2. Build 3D local transport graph (K-nearest neighbors + elevated air-bridge shortcuts).
  const edges = [], edgeSet = new Set()
  const addEdge = (a, b, bridge = false) => {
    if (a === b) return
    const k = a < b ? a * 4096 + b : b * 4096 + a
    if (edgeSet.has(k)) return
    edgeSet.add(k)
    edges.push({ a, b, len: Math.max(H * 0.02, dist(nodes[a].p, nodes[b].p)), bridge })
  }
  const maxStep = H * 0.58
  for (let i = 0; i < nodes.length; i++) {
    const cand = []
    for (let j = 0; j < nodes.length; j++) if (j !== i) cand.push([j, dist(nodes[i].p, nodes[j].p)])
    cand.sort((x, y) => x[1] - y[1])
    const deg = nodes[i].food >= 0 ? 5 : 4
    for (let k = 0; k < Math.min(deg, cand.length); k++) {
      const [j, d] = cand[k]
      if (d < maxStep || k < 2) addEdge(i, j, (nodes[i].elevated || nodes[j].elevated) && d > H * 0.14)
    }
  }
  for (let i = 0; i < foodIdx.length; i++) for (let j = i + 1; j < foodIdx.length; j++) {
    const a = foodIdx[i], b = foodIdx[j], d = dist(nodes[a].p, nodes[b].p)
    if (d < H * 0.7 && (nodes[a].elevated || nodes[b].elevated || plan === 'crater')) addEdge(a, b, true)
  }

  // 3. Solve conductance transport network according to stage.
  const { flow, keep, reached } = solveNetwork(nodes, edges, foodIdx, stage, rng)

  pebbles.forEach((pb, i) => {
    drawPebble(ctx, m, pb.c, pb.rx, pb.ry, pb.rz, pb.a, pb.seed, reached.has(foodIdx[i]) ? mix(0.45, 1, stage) : 0)
  })

  // Compute graph hop distance from foodIdx[0] so tidal pulses flow continuously through the net.
  const hop = new Float32Array(nodes.length).fill(1e9)
  hop[foodIdx[0]] = 0
  for (let pass = 0; pass < 10; pass++) {
    for (let i = 0; i < edges.length; i++) {
      if (flow[i] < 0.08) continue
      const e = edges[i]
      if (hop[e.a] + e.len < hop[e.b]) hop[e.b] = hop[e.a] + e.len
      if (hop[e.b] + e.len < hop[e.a]) hop[e.a] = hop[e.b] + e.len
    }
  }
  let maxHop = H * 0.5
  for (let i = 0; i < nodes.length; i++) if (hop[i] < 1e8) maxHop = Math.max(maxHop, hop[i])

  // 4. Build the single connected plasmodium tube network rooted at foodIdx[0].
  const baseW = H * clamp(g.girth ?? 0.022, 0.012, 0.036)
  const cut = mix(0.055, 0.46, stage ** 1.15)
  const nodeFlow = new Float32Array(nodes.length)
  const candAdj = Array.from({ length: nodes.length }, () => [])
  for (let i = 0; i < edges.length; i++) {
    if (flow[i] < cut && !keep[i]) continue
    const e = edges[i]
    candAdj[e.a].push([e.b, i]); candAdj[e.b].push([e.a, i])
  }
  const seenNode = new Uint8Array(nodes.length), seenEdge = new Uint8Array(edges.length)
  const qNodes = [foodIdx[0]]
  seenNode[foodIdx[0]] = 1
  for (let qi = 0; qi < qNodes.length; qi++) {
    const u = qNodes[qi]
    for (const [v, ei] of candAdj[u]) {
      seenEdge[ei] = 1
      if (!seenNode[v]) { seenNode[v] = 1; qNodes.push(v) }
    }
  }
  const activeEdges = []
  for (let i = 0; i < edges.length; i++) {
    if (!seenEdge[i]) continue
    activeEdges.push(i)
    const e = edges[i], f = flow[i]
    nodeFlow[e.a] = Math.max(nodeFlow[e.a], f)
    nodeFlow[e.b] = Math.max(nodeFlow[e.b], f)
  }

  // Push surface tube points cleanly onto the outside of substrate, log, and pebbles so nothing clips inside.
  const liftOver = (p, r) => {
    let q = [p[0], p[1], p[2]]
    if (archSamples) {
      let best = null, bd = 1e9
      for (const s of archSamples) {
        const d = dist(q, s.p)
        if (d < bd) { bd = d; best = s }
      }
      if (best && bd < best.r * 1.05 + r * 0.5) {
        const push = best.r * 1.05 + r * 0.5
        const dir = bd > 1e-4 ? norm(sub(q, best.p)) : UP
        q = mad(best.p, dir, push)
      }
    }
    let y = Math.max(surfY(q[0], q[2]), 0)
    for (const pb of pebbles) {
      const dx = (q[0] - pb.c[0]) / (pb.rx * 1.04), dz = (q[2] - pb.c[2]) / (pb.rz * 1.04)
      const q2 = dx * dx + dz * dz
      if (q2 < 1) {
        const py = pb.c[1] + pb.ry * Math.sqrt(1 - q2)
        if (Math.abs(q[1] - py) < pb.ry * 1.8) y = Math.max(y, py)
      }
    }
    return [q[0], Math.max(q[1], Math.max(r * 0.45, y + r * 0.36)), q[2]]
  }

  const tubeSegs = []
  for (const ei of activeEdges) {
    const e = edges[ei], f = flow[ei], main = keep[ei] === 1
    const A = nodes[e.a].p, B = nodes[e.b].p, L = e.len
    const r = baseW * clamp(f ** 0.72, 0.22, 1.35) * (main ? mix(0.95, 1.42, stage) : mix(0.72, 0.4, stage))
    const N = ctx.k(main ? 12 : 7, 5), pts = []
    const midP = lerp(A, B, 0.5)
    const midSurf = surfY(midP[0], midP[2])
    let nearLog = false
    if (archSamples) {
      for (const s of archSamples) if (dist(midP, s.p) < s.r * 1.45) { nearLog = true; break }
    }
    const airBridge = e.bridge && !nearLog && (midP[1] - midSurf > H * 0.08)
    const sag = airBridge ? Math.min(L * 0.16, (midP[1] - midSurf) * 0.45) : 0
    const crSway = cross(sub(B, A), UP), swayDir = len(crSway) > 1e-4 ? norm(crSway) : [1, 0, 0]
    const wob = L * 0.065 * (main ? 0.45 : 1) * rng.range(-1, 1)

    for (let j = 0; j <= N; j++) {
      const t = j / N
      let p = lerp(A, B, t)
      const bow = Math.sin(t * Math.PI)
      p = mad(p, swayDir, bow * wob)
      if (airBridge) p = [p[0], Math.max(r * 0.5, p[1] - sag * bow), p[2]]
      else if (j > 0 && j < N) p = liftOver(p, r)
      pts.push(p)
    }
    tubeSegs.push({ a: pts[0], b: pts[N], mid: pts[N >> 1], r })
    const at = pathAt(pts), al0 = clamp(hop[e.a] / maxHop), al1 = clamp(hop[e.b] / maxHop)
    const ph = (ei * 0.17) % 1, pulses = Math.max(2, Math.round(L / (baseW * 5.8)))
    const bridgeAmp = airBridge ? Math.min(H * 0.02, sag * 0.16) : 0
    m.at()
    sealedTube(m, pts, {
      keepRoot: true, sides: ctx.sides(main ? 8 : 5), flat: airBridge ? 0.9 : 0.64, cap: 'round',
      radius: t => {
        const endFlare = 1 + 0.42 * (Math.exp(-t * 9) + Math.exp(-(1 - t) * 9))
        const peristalsis = main ? 1 + 0.24 * Math.sin(t * pulses * TAU + ph * TAU) : 1 + 0.1 * Math.sin(t * 14 + ph * TAU)
        return r * endFlare * peristalsis
      },
      paint: (t, a, p) => {
        const s = mix(al0, al1, t), crest = 0.5 + 0.5 * Math.sin(a)
        const swell = main ? (0.5 + 0.5 * Math.sin(t * pulses * TAU + ph * TAU)) ** 2 : 0.22
        const col = mixc(slime(0.18 + s * 0.55 + crest * 0.2), pal.tip, swell * 0.28)
        const alMove = airBridge ? Math.sin(t * Math.PI) : s
        m.root(at(t), UP, false).bind(0, ph).flex(bridgeAmp, alMove, ph).skin(0.74, 0.94, 0.18).ink(ctx.mark(col, p, s), 0.62 + 0.38 * crest).glow(swell > 0.62 && main ? pal.glow2 : pal.glow, clamp((main ? 0.4 + swell * 0.52 : 0.22) * (0.65 + 0.35 * crest)) * lit)
      },
    })
    if (airBridge && main && sag > H * 0.028 && rng.chance(0.5)) {
      const jMid = N >> 1, tMid = jMid / N, mid = pts[jMid], dSz = r * rng.range(1.2, 1.7)
      const alMid = Math.sin(tMid * Math.PI)
      m.at().bind(0, ph).root(mid, UP, false); m.held = true
      turned(m, mad(mid, UP, r * 0.2), [0, -1, 0], dSz, SUNK.drop, {
        sides: ctx.sides(6),
        paint: v => m.flex(bridgeAmp, alMid, ph).skin(0.84, 0.98, 0.25).ink(mixc(slime(0.6), pal.tip, v * 0.5)).glow(pal.glow2, (0.52 + 0.45 * v) * lit),
      })
      m.held = false
    }
  }

  // 5. Melted plasmodial junction domes and sealed feeding tendrils clasping each captured pebble.
  for (let i = 0; i < nodes.length; i++) {
    const f = nodeFlow[i]
    if (f < cut && nodes[i].food < 0) continue
    const nd = nodes[i], isFood = nd.food >= 0 && reached.has(i)
    if (nd.food >= 0 && !isFood) continue
    const r = baseW * clamp(f ** 0.72, 0.35, 1.45) * (isFood ? 1.52 : 1.16)
    m.at().bind(0, (i * 0.13) % 1)
    turned(m, mad(nd.p, nd.n, -r * 0.35), nd.n, r, [[0, 0], [0.95, 0.12], [1.05, 0.45], [0.72, 0.82], [0, 1.0]], {
      sides: ctx.sides(8),
      paint: v => m.root(nd.p, UP, false).flex(0, clamp(hop[i] / maxHop), (i * 0.13) % 1).skin(0.76, 0.94, 0.2).ink(slime(0.35 + v * 0.5)).glow(isFood ? pal.glow2 : pal.glow, (isFood ? 0.62 : 0.35) * (0.5 + 0.5 * v) * lit),
    })
    if (isFood) {
      const pb = pebbles[nd.food], wraps = ctx.count(5) + 2
      for (let w = 0; w < wraps; w++) {
        const a = w / wraps * TAU + pb.seed, N = 7, wpts = []
        for (let j = 0; j <= N; j++) {
          const t = j / N, b = t * Math.PI * 0.58
          const lx = Math.cos(a) * Math.sin(b) * pb.rx * 1.01, ly = Math.cos(b) * pb.ry * 0.98, lz = Math.sin(a) * Math.sin(b) * pb.rz * 1.01
          const ca2 = Math.cos(pb.a), sa2 = Math.sin(pb.a)
          wpts.push([pb.c[0] + lx * ca2 - lz * sa2, Math.max(0.004, pb.c[1] + ly), pb.c[2] + lx * sa2 + lz * ca2])
        }
        const wat = pathAt(wpts), rw = baseW * mix(0.55, 0.85, stage)
        sealedTube(m, wpts, {
          keepRoot: true, sides: 5, cap: 'point',
          radius: t => rw * (1.15 - 0.85 * t),
          paint: t => m.root(wat(t), UP, false).bind(0, (i * 0.13) % 1).flex(0, t, w / wraps).skin(0.76, 0.92, 0.15).ink(slime(0.3 + t * 0.55)).glow(pal.glow, (0.58 - 0.35 * t) * lit),
        })
      }
    }
  }

  // 6. Stage-specific biology: foraging fan-veils early -> fruiting sporangia tufts late.
  if (stage < 0.64) {
    const fanStrength = smooth(0.64, 0.08, stage)
    const fanCount = ctx.count(Math.round(mix(5, 16, fanStrength)))
    const cands = nodes.filter((nd, i) => nodeFlow[i] >= cut * 0.65 && nd.p[1] > H * 0.01 && (hasHeightfield || nd.p[1] < H * 0.16)).sort((a, b) => dist(b.p, [0, H * 0.25, 0]) - dist(a.p, [0, H * 0.25, 0]))
    for (let i = 0; i < Math.min(fanCount, cands.length); i++) {
      const nd = cands[i], out = norm([nd.p[0], 0.15, nd.p[2]])
      fanVeil(ctx, m, nd.p, out, nd.n, H * mix(0.085, 0.18, fanStrength) * rng.range(0.78, 1.2), seed + i * 4.3, slime, hasHeightfield ? surfY : null, baseW * 0.45)
    }
  }
  if (stage > 0.38) {
    const fruitStrength = smooth(0.38, 0.88, stage), placedPins = []
    for (let i = 0; i < pebbles.length; i++) {
      if (!reached.has(foodIdx[i])) continue
      const pb = pebbles[i], k = ctx.count(Math.round(mix(2, 6, fruitStrength)))
      for (let j = 0; j < k; j++) {
        const a = j * GOLDEN + pb.seed, q = Math.sqrt((j + 0.5) / Math.max(1, k)) * 0.68
        const lx = Math.cos(a) * pb.rx * q, lz = Math.sin(a) * pb.rz * q
        const ca2 = Math.cos(pb.a), sa2 = Math.sin(pb.a)
        const base = [pb.c[0] + lx * ca2 - lz * sa2, pb.c[1] + pb.ry * Math.sqrt(Math.max(0.18, 1 - q * q)) * 0.88, pb.c[2] + lx * sa2 + lz * ca2]
        const dir = norm([Math.cos(a) * q * 0.6, 1, Math.sin(a) * q * 0.6])
        const sh = H * mix(0.08, 0.19, fruitStrength) * rng.range(0.75, 1.18)
        const tipEst = mad(base, norm(add(dir, UP)), sh), hr = sh * 0.12
        // Skip if this sporangium would collide with an overhanging log, rock pillar, air-bridge, or sibling pin.
        const hiStart = mad(base, UP, hr * 2.2)
        const hitPin = placedPins.some(p => segDist(base, tipEst, p.a, p.b) < (hr + p.r) * 1.45)
        const hitObs = obstacles.some(o => segDist(hiStart, tipEst, o.a, o.b) < o.r + hr * 1.6)
        const hitTube = tubeSegs.some(ts => segDist(hiStart, tipEst, ts.a, ts.b) < ts.r + hr * 1.4)
        const hitRoof = hasHeightfield && surfY(tipEst[0], tipEst[2]) > tipEst[1] - hr
        if (hitPin || hitObs || hitTube || hitRoof) continue
        placedPins.push(sporangiumPin(ctx, m, base, dir, sh, (i * 0.19 + j * 0.07) % 1, slime))
      }
    }
  }
  m.at()
}
