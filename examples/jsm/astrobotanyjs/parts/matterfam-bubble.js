// Bubble, spawn and foam families: Frothcorals, Spawnwillows, Foambushes.
import { add, clamp, cross, curve, dist, dot, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { arm } from './arms.js'
import { ride } from './ride.js'
import { blob } from './swell.js'
import { atPath, bubble, cleanPath, collar, dropSpecks, foot, freeDrop, glassTube, groundRoots, iridRamp, limbGap, mixc, outDir, safeFrame, segDist, tint, UP } from './matterfam.js'

// ---------------------------------------------------------------------------
// 1. FROTHCORALS — coral heads of clustered translucent bubbles, light inside
// ---------------------------------------------------------------------------

/**
 * Seat bubbles on the reef and on each other, largest first. Each one sits on one thing at its foot (a spot on the rock or
 * the crown of a bubble already placed), may press lightly on its neighbours and never sinks into the rock.
 */
function packBubbles(rng, anchors, field, { count, big, small, drift, H, sink }) {
  const out = [], up = [0, 1, 0]
  for (let i = 0; i < count; i++) {
    const k = i / Math.max(1, count)
    const r = (k < 0.22 ? mix(big, big * 0.72, k / 0.22) : k < 0.62 ? mix(big * 0.64, big * 0.36, (k - 0.22) / 0.4) : mix(big * 0.32, small, (k - 0.62) / 0.38)) * rng.range(0.85, 1.15)
    const dent = rng.range(0.1, 0.2), stretch = rng.range(0.96, 1.1), foot = r * (1 - dent) * stretch, reach = r * Math.max(1, stretch)
    let best = null, score = -1e9
    for (let tries = 0; tries < 26; tries++) {
      let seat, dir, on = -1
      if (!out.length || k < 0.4 || tries % 3 === 0) {
        const a = anchors[Math.floor(rng.next() * anchors.length)]
        dir = norm(add(add(a.n, mul(rng.dir(), 0.3)), add(drift, mul(up, 0.25))))
        seat = mad(a.p, a.n, -sink)
      } else {
        on = Math.floor(rng.next() * out.length)
        const q = out[on]
        dir = norm(add(add(q.dir, mul(rng.dir(), 1.1)), drift))
        if (dir[1] < -0.2) continue
        seat = mad(q.p, dir, q.reach * 0.93)
      }
      const p = mad(seat, dir, foot)
      if (p[1] < reach + H * 0.015) continue
      // Clear of the rock, apart from a bubble seated on it, and only pressing lightly on its neighbours.
      if (field.f(p[0], p[1], p[2]) < (on < 0 ? foot * 0.82 : reach + H * 0.01)) continue
      let ok = true, touch = 0
      for (let j = 0; j < out.length && ok; j++) {
        if (j === on) continue
        const o = out[j], g = dist(p, o.p) - reach - o.reach
        if (g < -0.1 * Math.min(r, o.r)) ok = false
        else if (g < Math.min(r, o.r) * 0.5) touch++
      }
      if (!ok) continue
      const s = Math.min(3, touch) * 0.5 + p[1] / H * 0.25 + (on < 0 ? 0.5 : 0) + rng.next() * 0.4
      if (s > score) { score = s; best = { p, r, dir, seat, on, dent, stretch, reach, tier: k < 0.22 ? 0 : k < 0.62 ? 1 : 2 } }
    }
    if (best) out.push(best)
  }
  return out
}

/** Reef points between the bubbles where a sweeper can leave the rock and stream up without brushing any of them. */
function sweeperPaths(rng, field, bubbles, { count, H, drift, rock }) {
  const out = [], clear = (p, extra) => bubbles.every(b => dist(p, b.p) > b.reach + extra)
  for (let tries = 0; tries < count * 12 && out.length < count; tries++) {
    const s = field[Math.floor(rng.next() * field.length)]
    if (!s) break
    const d = norm(add(add(s.n, [0, 0.9, 0]), mul(drift, 0.3))), L = H * rng.range(0.12, 0.24)
    let ok = true
    for (let t = 0.05; t <= 1.001 && ok; t += 0.1) ok = clear(mad(s.p, d, L * t), H * 0.035 + L * 0.08 * t) && (t < 0.2 || rock.f(...mad(s.p, d, L * t)) > H * 0.025 + L * 0.1 * t)
    if (ok && out.every(o => dist(o.p, s.p) > H * 0.03)) out.push({ p: s.p, n: s.n, d, L })
  }
  return out
}

export function buildFrothcoral(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['head', 'table', 'chimney', 'arch', 'atoll']))
  const a0 = rng.range(0, TAU), o = rng.range(0, 99), W = H * mix(0.26, 0.5, g.spread)
  const big = clamp(H * g.girth * 1.25, H * 0.07, H * 0.17), spec = iridRamp(ctx, 'froth-irid', 115)
  const parts = [], anchors = []

  // Build the calcareous reef skeleton as an organic lobed/fluted body.
  if (kind === 'head') {
    const h = H * 0.34
    parts.push({ p: [0, h * 0.22, 0], r: W * 0.42, s: [1, 0.75, 1] })
    parts.push({ p: [0, h * 0.8, 0], r: W * 0.7, s: [1.05, 0.55, 0.95] })
    for (let i = 0; i < 6; i++) {
      const a = a0 + i * GOLDEN, d = W * rng.range(0.3, 0.58)
      parts.push({ p: [Math.cos(a) * d, h * rng.range(0.6, 1.05), Math.sin(a) * d], r: W * rng.range(0.26, 0.4), s: [1, 0.72, 1] })
    }
  } else if (kind === 'table') {
    const tiers = rng.int(2, 3)
    parts.push({ p: [0, H * 0.16, 0], r: W * 0.3, s: [0.9, 1.35, 0.9] })
    for (let t = 0; t < tiers; t++) {
      const u = (t + 1) / tiers, y = H * mix(0.26, 0.52, u), r = W * mix(0.9, 0.55, u * 0.7)
      const ox = Math.cos(a0 + t * 2.1) * W * 0.22 * t, oz = Math.sin(a0 + t * 2.1) * W * 0.22 * t
      parts.push({ p: [ox, y, oz], r, s: [1.1, 0.24, 0.92] })
      for (let k = 0; k < 4; k++) {
        const a = a0 + k * 1.57 + t, d = r * 0.62
        parts.push({ p: [ox + Math.cos(a) * d, y + H * 0.02, oz + Math.sin(a) * d], r: r * 0.34, s: [1, 0.36, 1] })
      }
    }
  } else if (kind === 'chimney') {
    const nc = rng.int(3, 5)
    parts.push({ p: [0, H * 0.1, 0], r: W * 0.5, s: [1.1, 0.45, 1.05] })
    for (let i = 0; i < nc; i++) {
      const a = a0 + i / nc * TAU + rng.range(-0.25, 0.25), q = i ? W * rng.range(0.3, 0.58) : 0
      const ch = H * (i ? rng.range(0.3, 0.5) : rng.range(0.44, 0.6)), r = W * (i ? rng.range(0.17, 0.26) : 0.26)
      for (let s = 0; s < 4; s++) {
        const v = (s + 0.5) / 4
        parts.push({ p: [Math.cos(a) * (q + v * W * 0.08), ch * v, Math.sin(a) * (q + v * W * 0.08)], r: r * (1.15 - v * 0.22), s: [1, 1.1, 1] })
      }
    }
  } else if (kind === 'arch') {
    const N = 9, span = W * 1.1, ca = Math.cos(a0), sa = Math.sin(a0)
    for (let i = 0; i <= N; i++) {
      const t = i / N, lx = (t - 0.5) * span * 2, ly = Math.sin(t * Math.PI) * H * 0.46 + H * 0.06, lz = Math.sin(t * TAU) * W * 0.16
      const r = W * (0.27 - 0.08 * Math.sin(t * Math.PI))
      parts.push({ p: [lx * ca - lz * sa, ly, lx * sa + lz * ca], r, s: [1, 0.85, 1] })
    }
  } else {
    // Atoll: a ring of rock round a hollow, tipped like a lens, the froth riding its crest.
    const N = 14, R = W * 0.95, tilt = rng.range(0.04, 0.16), ca = Math.cos(a0), sa = Math.sin(a0)
    for (let i = 0; i < N; i++) {
      const t = i / N * TAU, x = Math.cos(t) * R, z = Math.sin(t) * R, y = W * 0.1 + (z + R) * Math.sin(tilt) + W * 0.04 * Math.sin(t * 3 + o)
      parts.push({ p: [x * ca - z * sa, y, x * sa + z * ca], r: W * (0.26 + 0.06 * Math.sin(t * 2 + o)), s: [1, 0.8, 1] })
    }
  }
  // The rock stands in the sand: its lowest lobe always reaches below the ground.
  const low = parts.reduce((a, b) => b.p[1] - b.r * b.s[1] < a.p[1] - a.r * a.s[1] ? b : a), sink = low.p[1] - low.r * low.s[1] + H * 0.04
  if (sink > 0) low.p = [low.p[0], low.p[1] - sink, low.p[2]]

  const Rmax = Math.max(...parts.map(p => p.r)), ribs = rng.int(10, 18), cell = Math.max(H * 0.012, Rmax / (ctx.detail > 0.65 ? 11 : ctx.detail > 0.35 ? 7.5 : 5)), far = Rmax * 0.2 + cell * 2
  const body = blob(parts, 0.52, (d, x, y, z) => {
    if (Math.abs(d) > far) return d // the fluting cannot reach this far
    const ang = Math.atan2(z, x), flute = Math.sin(ang * ribs + y / H * 9 + o) * Rmax * 0.04
    const [c1] = cells(x / Rmax * 3.8 + o, y / Rmax * 3.8, z / Rmax * 3.8)
    return d + flute + Rmax * 0.055 * smooth(0.36, 0.1, c1) + Rmax * 0.04 * fbm(x / Rmax * 2.5 + o, y / Rmax * 2.5, z / Rmax * 2.5, 2)
  })

  // Roots leave the rock where it meets the ground: under the head, round the ring, at both feet of an arch.
  if (kind === 'arch') for (const [i, e] of [parts[0], parts[parts.length - 1]].entries()) groundRoots(ctx, m, foot(e.r * 0.9, [e.p[0], 0, e.p[2]]), { label: 'roots' + i, share: 0.6 })
  else groundRoots(ctx, m, foot(kind === 'atoll' ? W * 0.95 / 0.7 : W * 0.42))
  // Limestone barely breathes: each point swells a little away from the middle of its own lobe.
  const lobeOf = (x, y, z) => { let best = parts[0], d = 1e9; for (const b of parts) { const e = (b.p[0] - x) ** 2 + (b.p[1] - y) ** 2 + (b.p[2] - z) ** 2; if (e < d) { d = e; best = b } } return best.p }
  const deep = Math.min(cell * 1.2, H * 0.04), rock = []
  const fromV = m.n, fromT = m.solid.length
  implicit(m.at(), {
    ...body, cell, min: [body.min[0], -deep * 2, body.min[2]],
    // Carried a little way under the sand, so the rock stands in it at any detail.
    near: (x, y, z, Q) => body.near(x, y, z, Q) && ((X, Y, Z) => Math.max(body.f(X, Y, Z), -(Y + deep))),
    write(x, y, z, nx, ny, nz) {
      if (y > H * 0.1 && ny > 0.05) rock.push({ p: [x, y, z], n: [nx, ny, nz] })
      const t = clamp(y / H), [c1, c2] = cells(x / Rmax * 4.5 + o, y / Rmax * 4.5, z / Rmax * 4.5)
      const pit = smooth(0.32, 0.1, c1), ridge = smooth(0.16, 0, c2 - c1)
      const c = pal.stemAt(clamp(0.08 + t * 0.72 + ridge * 0.18))
      const col = mixc(tint(c, 1 - pit * 0.45), pal.rim, ridge * 0.25), q = lobeOf(x, y, z)
      m.root(lerp([x, y, z], [q[0], Math.max(0, q[1]), q[2]], 0.2), UP, false).bind(t * 0.18, 0.2).flex(0).skin(0.14, 0.3, 0.05)
        .ink(ctx.mark(col, [x, y, z], t), ctx.ground([x, y, z]) * (0.55 + 0.45 * smooth(-0.7, 0.6, ny)) * (1 - pit * 0.35))
        .glow(pal.glow, pit * smooth(0.18, 0.65, t) * 0.24 * ctx.lit)
    },
  })
  dropSpecks(m, fromV, fromT)

  // Seats on the upper and outer faces of the rock, taken from the surface as it was built.
  for (let i = 0; i < 120 && rock.length; i++) anchors.push(rock[Math.floor(rng.next() * rock.length)])
  if (!anchors.length) anchors.push({ p: [0, H * 0.35, 0], n: UP })

  const want = ctx.count(clamp(Math.round(g.arms), 16, 74))
  const drift = [ctx.drift[0] * 0.2, 0.12, ctx.drift[2] * 0.2]
  const bubbles = packBubbles(rng, anchors, body, { count: want, big, small: big * 0.2, drift, H, sink: Math.min(cell * 0.25, H * 0.01) })
  const litRate = clamp(g.litRatio ?? 0.4, 0.1, 0.85)

  // Each vesicle breathes: it swells away from its seat, the wave of it climbing the froth, and its cup and core go with it.
  bubbles.forEach((b, i) => {
    const t = clamp(b.seat[1] / H), ph = Math.atan2(b.p[2], b.p[0]) / TAU + i * 0.07
    const isLit = b.tier < 2 && rng.chance(litRate * (b.tier === 0 ? 1.2 : 0.75))
    const core = !isLit ? 'none' : b.tier === 0 ? rng.pick(['wisp', 'pearls']) : rng.pick(['yolk', 'pearls'])
    m.at().bind(clamp(0.1 + t * 0.35, 0.05, 0.5), 0.2)
    if (b.on < 0 && b.tier < 2) collar(ctx, m, b.seat, b.dir, b.r * 0.5, pal.stemAt(0.45 + t * 0.45), { sides: 9, gloss: 0.55, soft: 0.45, glow: isLit ? 0.25 : 0.06, stem: true })
    bubble(ctx, m, b.p, b.r, b.dir, {
      tone: clamp(0.32 + t * 0.45 + rng.range(-0.1, 0.1)),
      soft: b.tier === 2 ? 0.8 : rng.range(0.88, 0.95),
      pearl: rng.range(0.65, 0.95), dent: b.dent, stretch: b.stretch,
      seed: i * 0.73 + o, glow: isLit ? 0.28 : 0.08,
      core, phase: ph, sway: 0.06 + t * 0.04, spec, seat: b.seat, stem: true,
    })
  })

  // Fine sweepers stream from the rock in the crevices between the bubbles, sunk into it where they leave it.
  const tKind = ctx.once('sweep', r => r.pick(['thread', 'bead'])), w = H * 0.0045
  const paths = sweeperPaths(rng, rock, bubbles, { count: ctx.count(Math.round(g.tendrils ?? 10)), H, drift: ctx.drift, rock: body })
  paths.forEach((s, i) => {
    m.at().bind(clamp(s.p[1] / H * 0.18), 0.2)
    arm(ctx, m, mad(s.p, s.n, -w * 3), s.d, s.L * (g.tendrilLength ?? 0.9), w, {
      kind: tKind, phase: i / Math.max(1, paths.length), goal: norm(add(ctx.drift, [0, 1.4, 0])), pull: 1.2, wob: 0.1, sway: 0.3,
    })
  })
  m.at()
}

// ---------------------------------------------------------------------------
// 2. SPAWNWILLOWS — weeping trees hung with frogspawn strands, lit dot in each
// ---------------------------------------------------------------------------

/** One hanging gelatinous frogspawn strand with graded clear eggs and a lit yolk dot in every egg. */
function spawnStrand(ctx, m, attachP, flex, stemPh, L, eggR, phase, doubleStrand) {
  const { rng, pal } = ctx, N = ctx.k(16, 7), q = rng.range(0, TAU), driftK = rng.range(0.03, 0.09)
  const pts = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N, w = Math.sin(t * 7 + q) * eggR * 0.65 * Math.sin(Math.PI * t)
    return [
      attachP[0] + ctx.drift[0] * L * driftK * t * t + Math.cos(q) * w,
      attachP[1] - L * t,
      attachP[2] + ctx.drift[2] * L * driftK * t * t + Math.sin(q) * w,
    ]
  })
  const ne = Math.max(3, Math.min(13, Math.round(L / Math.max(1e-4, eggR * (doubleStrand ? 2.6 : 3.1)))))
  const eggs = []
  for (let i = 0; i < ne; i++) {
    const t = mix(0.07, 0.96, (i + 0.5) / ne), s = atPath(pts, t)
    const size = eggR * mix(0.68, 1.18, Math.sin(Math.PI * clamp(t * 0.92 + 0.06)) ** 0.55) * rng.range(0.86, 1.14)
    if (!doubleStrand || i === 0) { eggs.push({ p: s.p, r: size, t }); continue }
    // Twin strands: two lines of eggs wound round the mucus core in a double helix, each egg still pressed on the core.
    const a = q + i * 1.05, sr = size * rng.range(0.78, 0.94), k = (size + sr) * 0.3
    eggs.push({ p: [s.p[0] + Math.cos(a) * k, s.p[1], s.p[2] + Math.sin(a) * k], r: size, t })
    eggs.push({ p: [s.p[0] - Math.cos(a) * k, s.p[1] - size * 0.5, s.p[2] - Math.sin(a) * k], r: sr, t })
  }

  m.at().bind(flex, stemPh)
  ride(m, p => {
    const d = clamp((attachP[1] - p[1]) / Math.max(1e-4, L))
    return [L * 0.22 * d, d, phase, attachP]
  }, () => {
    // 1. Lit yolk-dots inside every egg (solid, drawn before jelly capsules).
    for (let i = 0; i < eggs.length; i++) {
      const e = eggs[i], yr = e.r * rng.range(0.28, 0.4), ang = i * GOLDEN + q
      const yp = [e.p[0] + Math.cos(ang) * e.r * 0.14, e.p[1] + rng.range(-0.1, 0.14) * e.r, e.p[2] + Math.sin(ang) * e.r * 0.14]
      const gcol = i % 3 === 0 ? pal.glow2 : pal.glow
      // Tiny dark outer yolk-rim + bright glowing embryo core so it reads in both daylight and night.
      turned(m, [yp[0], yp[1] - yr, yp[2]], UP, yr, PROFILES.ball, {
        sides: ctx.sides(7),
        paint: v => m.skin(0.55, 0.85, 0.15).ink(mixc(pal.throat, pal.tip, smooth(0.2, 0.85, v)), 0.85).glow(gcol, (0.7 + 0.3 * v) * ctx.lit),
      })
    }
    // 2. Continuous clear mucus sheath binding the strand together (pinches between eggs).
    const fs = cleanPath(pts)
    glassTube(m, fs, {
      keepRoot: true, sides: ctx.sides(6), cap: 'round',
      radius: t => eggR * (0.28 + 0.22 * Math.abs(Math.sin(t * ne * Math.PI))) * (1.15 - t * 0.25),
      paint: t => m.skin(0.92, 1, 0.28).ink(pal.discAt(0.55 + 0.35 * t), 1).glow(pal.glow, 0.08 * ctx.lit),
    })
    // 3. Individual clear jelly egg capsules (teardrop-pulled slightly by gravity).
    const nu = ctx.k(11, 6), nv = ctx.k(7, 4)
    for (let i = 0; i < eggs.length; i++) {
      const e = eggs[i], r = e.r, sy = rng.range(1.06, 1.24)
      m.at(safeFrame(e.p, UP), r)
      surface(m, nu, nv, (u, v) => {
        const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), bulb = 1 + 0.08 * Math.sin(b) * (1 - v)
        return [Math.cos(a) * sb * bulb, -Math.cos(b) * sy, Math.sin(a) * sb * bulb]
      }, {
        loop: true, glass: true,
        paint: (u, v) => m.skin(0.93, 1, 0.35).ink(mixc(pal.discAt(0.65 + 0.3 * v), pal.thread, 0.35), 1).glow(pal.glow, (0.06 + 0.12 * smooth(0.6, 1, v)) * ctx.lit),
      })
      m.at()
    }
  })
}

/** Narrow drooping mire-willow leaflet pair perched along upper boughs. */
function willowLeaf(ctx, m, p, dir, L, flex, stemPh, ph) {
  const { pal } = ctx, side = perp(dir), up = cross(dir, side), W = L * 0.14
  m.at().root(p, dir, true).bind(flex, stemPh)
  surface(m, 4, ctx.k(8, 4), (u, v) => {
    const x = (u - 0.5) * 2, w = W * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.75
    const drop = -v * v * L * 0.32
    return add(add(p, mad([0, drop, 0], dir, v * L)), add(mul(side, x * w), mul(up, Math.abs(x) * w * 0.25)))
  }, {
    thin: true,
    paint: (u, v) => {
      const mid = 1 - smooth(0, 0.2, Math.abs(u - 0.5) * 2)
      m.flex(L * 0.25, v, ph).skin(0.55, 0.72, 0.08).ink(mixc(pal.leafAt(0.12 + v * 0.55), pal.rim, mid * 0.2), 0.6 + 0.4 * v).glow()
    },
  })
}

export function buildSpawnwillow(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['willow', 'cypress', 'arch', 'clump']))
  const G = new Grower(rng), r0 = clamp(H * g.girth, H * 0.018, H * 0.075), a0 = rng.range(0, TAU)
  const boughs = [], arms = clamp(Math.round(g.arms), 4, 12)

  if (kind === 'willow') {
    const trunk = G.limb([0, 0, 0], outDir(a0, g.lean * 0.25), H * 0.62, { r0, r1: r0 * 0.56, steps: 14, wander: 0.28, flare: 0.95, tip: false })
    for (let i = 0; i < arms; i++) {
      const f = G.at(trunk, mix(0.68, 1, (i + 0.4) / arms)), a = a0 + i * GOLDEN + rng.range(-0.2, 0.2)
      const side = [-Math.sin(a), 0, Math.cos(a)], L = H * mix(0.52, 0.85, g.spread) * rng.range(0.78, 1.12)
      const b = G.limb(f.p, outDir(a, 0.48), L, { r0: f.r * 0.58, r1: H * 0.0045, steps: 15, wander: 0.28, bend: [side, -(1.45 + clamp(g.droop, 0.1, 1) * 0.65)], depth: 1, from: f })
      boughs.push(b)
      if (rng.chance(0.55)) {
        const q = G.at(b, rng.range(0.32, 0.62)), a2 = a + rng.sign() * rng.range(0.45, 0.9), s2 = [-Math.sin(a2), 0, Math.cos(a2)]
        boughs.push(G.limb(q.p, outDir(a2, 0.72), L * 0.52, { r0: q.r * 0.65, r1: H * 0.0035, steps: 10, wander: 0.3, bend: [s2, -1.3], depth: 2, from: q }))
      }
    }
  } else if (kind === 'cypress') {
    const trunk = G.limb([0, 0, 0], outDir(a0, g.lean * 0.16), H * 0.92, { r0: r0 * 1.15, r1: r0 * 0.18, steps: 18, wander: 0.2, flare: 1.3 })
    const tiers = rng.int(3, 4)
    for (let t = 0; t < tiers; t++) {
      const v = mix(0.42, 0.9, t / (tiers - 1)), f = G.at(trunk, v), k = Math.max(3, Math.round(arms * mix(0.55, 0.32, t / tiers)))
      for (let i = 0; i < k; i++) {
        const a = a0 + t * 1.1 + i / k * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
        const L = H * mix(0.54, 0.26, t / tiers) * mix(0.75, 1.15, g.spread)
        boughs.push(G.limb(f.p, outDir(a, 1.05), L, { r0: f.r * 0.56, r1: H * 0.004, steps: 12, wander: 0.25, bend: [side, -(0.85 + clamp(g.droop, 0.1, 1) * 0.55)], depth: 1, from: f }))
      }
    }
  } else if (kind === 'arch') {
    const side = [-Math.sin(a0), 0, Math.cos(a0)]
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.25), H * 1.25, { r0: r0 * 1.1, r1: r0 * 0.18, steps: 20, wander: 0.2, flare: 1.1, bend: [side, -1.55] })
    boughs.push(trunk)
    for (let i = 0; i < arms; i++) {
      const f = G.at(trunk, mix(0.42, 0.94, (i + 0.5) / arms)), sg = i % 2 ? 1 : -1, a = a0 + sg * rng.range(0.65, 1.45), s2 = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * mix(0.32, 0.55, g.spread) * rng.range(0.75, 1.1)
      boughs.push(G.limb(f.p, outDir(a, 0.72), L, { r0: f.r * 0.58, r1: H * 0.004, steps: 12, wander: 0.3, bend: [s2, -1.35], depth: 1, from: f }))
    }
  } else {
    const trunks = rng.int(3, 4)
    for (let k = 0; k < trunks; k++) {
      const a = a0 + k / trunks * TAU + rng.range(-0.22, 0.22)
      const t = G.limb([Math.cos(a) * r0 * 1.2, 0, Math.sin(a) * r0 * 1.2], outDir(a, 0.32), H * rng.range(0.55, 0.72), { r0: r0 * 0.75, r1: r0 * 0.34, steps: 12, wander: 0.35, flare: 0.7, tip: false })
      for (let j = 0, m2 = Math.max(2, Math.round(arms / trunks)); j < m2; j++) {
        const f = G.at(t, mix(0.65, 1, (j + 0.5) / m2)), a2 = a + (j - (m2 - 1) / 2) * 0.85 + rng.range(-0.2, 0.2), s2 = [-Math.sin(a2), 0, Math.cos(a2)]
        boughs.push(G.limb(f.p, outDir(a2, 0.55), H * mix(0.42, 0.72, g.spread) * rng.range(0.8, 1.1), { r0: f.r * 0.62, r1: H * 0.004, steps: 12, wander: 0.28, bend: [s2, -(1.3 + clamp(g.droop, 0.1, 1) * 0.6)], depth: 1, from: f }))
      }
    }
  }

  // Clamp skeleton nodes safely above ground so even extreme drooping boughs never bury tips.
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.18 && q.t > 0.35) q.p = [q.p[0], H * 0.18 + (q.p[1] - H * 0.18) * 0.25, q.p[2]]

  // Wet, deeply fluted bog-willow bark.
  m.skin(0.16, 0.68, 0.06)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, {
      sides: l.depth ? 8 : 14, dense: l.depth ? 2 : 3,
      section: (a, t) => 1 + 0.14 * Math.sin(a * 6 + t * 10) * (1 - t * 0.4),
      color: (t, T, a) => {
        const groove = 0.5 + 0.5 * Math.sin(a * 6 + t * 10)
        return tint(pal.stemAt(clamp(0.06 + T * 0.65)), 0.62 + 0.42 * groove)
      },
      glow: (t, T, a) => [pal.glow, Math.max(0, -Math.sin(a * 6 + t * 10)) ** 6 * smooth(0.25, 0.85, T) * 0.14 * ctx.lit],
    })
  }
  const rootPts = groundRoots(ctx, m, sk)

  // Mire cypress knees rising around the wet base.
  if (kind === 'cypress' || rng.chance(0.45)) {
    const kn = ctx.count(rng.int(5, 9))
    for (let i = 0; i < kn; i++) {
      const a = a0 + i * GOLDEN + rng.range(-0.3, 0.3), d = H * rng.range(0.12, 0.32), kh = H * rng.range(0.07, 0.16), kr = r0 * rng.range(0.28, 0.46)
      m.at().bind(0, 0).flex(0)
      turned(m, [Math.cos(a) * d, -H * 0.004, Math.sin(a) * d], norm([Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12]), kr,
        [[1.3, 0], [0.92, kh / kr * 0.35], [0.75, kh / kr * 0.72], [0.46, kh / kr * 0.92], [0, kh / kr]], {
          sides: ctx.sides(7),
          paint: v => m.skin(0.18, 0.6, 0.05).ink(pal.stemAt(0.08 + v * 0.35), 0.55 + 0.45 * v).glow(),
        })
    }
  }

  // Gather candidate hanging spots along all weeping boughs and drape frogspawn strands.
  const spots = []
  for (const b of boughs) {
    const n = b.nodes.length
    for (let i = Math.max(2, Math.floor(n * 0.22)); i < n; i++) {
      const q = b.nodes[i]
      if (q.p[1] > H * 0.24) spots.push({ p: [q.p[0], q.p[1] - q.r * 0.7, q.p[2]], r: q.r, flex: q.flex, phase: q.phase, t: q.t, dir: norm(sub(q.p, b.nodes[i - 1].p)) })
    }
  }

  // Sparse drooping marsh-willow leaves on the upper boughs for botanical framing.
  const nLeaves = ctx.count(Math.min(70, spots.length * 2))
  // They hang down and out from their bough, and are left off where they would lie along another limb.
  for (let i = 0; i < nLeaves && spots.length; i++) {
    const s = spots[Math.floor(rng.next() * spots.length)], a = i * GOLDEN, x = perp(s.dir), z = cross(s.dir, x)
    const d = norm(add(add(add(mul(x, Math.cos(a) * 0.7), mul(z, Math.sin(a) * 0.7)), [0, -0.6, 0]), mul(s.dir, 0.3)))
    const p = add(s.p, [0, s.r * 1.1, 0]), L = H * rng.range(0.05, 0.095), far = H * 0.014 + L * 0.1
    let ok = true
    for (let t = 0.2; t <= 1.001 && ok; t += 0.2) {
      const q = mad(p, d, L * t)
      if (L * t < s.r * 2.2) continue
      for (const l of sk.limbs) { for (let k = 1; k < l.nodes.length && ok; k++) ok = segDist(q, l.nodes[k - 1].p, l.nodes[k].p) - Math.max(l.nodes[k - 1].r, l.nodes[k].r) > far; if (!ok) break }
    }
    if (ok) willowLeaf(ctx, m, p, d, L, s.flex, s.phase, a / TAU)
  }

  // Curtain of frogspawn strands hanging strictly clear of the ground.
  const want = ctx.count(clamp(Math.round(g.strands ?? 36), 14, 48))
  const eggR = H * 0.0135 * clamp(g.eggSize ?? 1, 0.65, 1.45), doubleStrand = ctx.once('double', r => r.chance(0.45))
  // Each strand hangs clear of every bough below the spot it hangs from, so it never swings or stretches through the bark,
  // and clear of the strands already hung, since each swings to its own rhythm.
  const hung = []
  for (let i = 0; i < want && spots.length; i++) {
    for (let tries = 0; tries < 3; tries++) {
      const s = spots[Math.floor((i + rng.next() * 0.85 + tries * 0.37) / want * spots.length) % spots.length]
      const room = s.p[1] - H * 0.08, er = eggR * rng.range(0.82, 1.2)
      if (room < H * 0.14) continue
      const pad = y => er * 1.5 + H * 0.014 + y * 0.1
      let L = freeDrop(sk.limbs, s.p, Math.min(room, H * rng.range(0.28, 0.72) * (0.65 + 0.5 * s.t)), s.r * 2.6 + pad(0) * 1.3, pad)
      // and ends above any root that rises beneath it.
      for (const q of rootPts) if (Math.hypot(q[0] - s.p[0], q[2] - s.p[2]) < er * 2.5 + H * 0.02) L = Math.min(L, s.p[1] - q[1] - er * 2 - H * 0.02)
      if (L < H * 0.12) continue
      if (hung.some(o => Math.hypot(o.p[0] - s.p[0], o.p[2] - s.p[2]) < (o.er + er) * 2.2 + H * 0.012 + Math.min(o.L, L) * 0.12 && Math.min(o.p[1], s.p[1]) > Math.max(o.p[1] - o.L, s.p[1] - L))) continue
      hung.push({ p: s.p, L, er })
      const ph = Math.atan2(s.p[2], s.p[0]) / TAU + rng.range(-0.08, 0.08)
      spawnStrand(ctx, m, s.p, s.flex, s.phase, L, er, ph, doubleStrand)
      break
    }
  }
  m.at()
}


// ---------------------------------------------------------------------------
// 3. FOAMBUSHES — cushion of dry glassy foam blown from vents in the stems
// ---------------------------------------------------------------------------

/** A flared dark woody vent nozzle with a ribbed rim and softly lit inner throat. */
function ventNozzle(ctx, m, p, dir, r, len0, flex, phase) {
  const { pal } = ctx, f = safeFrame(p, dir)
  // Profile: outside up to rolled rim, then down into the dark glowing vent throat.
  const prof = [
    [0.85, 0, 0], [0.95, 0.35, 0], [1.18, 0.72, 0], [1.34, 0.94, 1],
    [1.22, 1.04, 1], [0.96, 1.0, 1], [0.76, 0.82, 2], [0.58, 0.38, 2], [0.18, 0.12, 2], [0, 0.1, 2],
  ]
  // Woody like the stem it caps, so it swells with that stem instead of beating on its own.
  m.at(f, 1).bind(flex, phase); m.part = 0
  surface(m, ctx.sides(12), prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const k = q[0] * r * (1 + 0.09 * Math.cos(a * 7) * (q[2] < 2 ? 1 : 0.4))
    return [Math.cos(a) * k, q[1] * len0, Math.sin(a) * k]
  }, {
    loop: true,
    paint: (u, v) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
      const rib = 0.5 + 0.5 * Math.cos(a * 7), deep = q[2] === 2 ? smooth(0.65, 1, v) : 0
      const col = q[2] === 2 ? mixc(pal.base, pal.throat, deep) : mixc(tint(pal.stemAt(0.18 + q[1] * 0.35), 0.55 + 0.35 * rib), pal.rim, q[2] === 1 ? 0.25 : 0)
      m.flex(0).skin(q[2] === 2 ? 0.5 : 0.08, q[2] === 1 ? 0.45 : 0.18, 0.05)
        .ink(col, q[2] === 2 ? 0.5 : 0.75 + 0.25 * q[1])
        .glow(pal.glow, deep * 0.78 * ctx.lit)
    },
  })
  m.at()
}

export function buildFoambush(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['cushion', 'ventstack', 'shrub', 'drift']))
  const a0 = rng.range(0, TAU), o = rng.range(0, 99), W = H * mix(0.32, 0.62, g.spread)
  const foamK = clamp(g.foam ?? 0.9, 0.45, 1.45), r0 = clamp(H * g.girth, H * 0.018, H * 0.065)
  const G = new Grower(rng), vents = [], lobes = []

  if (kind === 'cushion') {
    // Leaning stems start a little under the ground, so their open feet are buried.
    const nv = clamp(Math.round(g.arms ?? 7), 4, 10)
    lobes.push({ p: [0, H * 0.28 * foamK, 0], r: W * 0.68 * foamK, s: [1.1, 0.62, 1.02] })
    for (let i = 0; i < nv; i++) {
      const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.35) / nv)
      const tilt = 0.18 + q * 0.85, L = H * mix(0.66, 0.38, q) * rng.range(0.82, 1.12)
      const l = G.limb([Math.cos(a) * r0 * q * 1.4, -r0 * Math.sin(tilt) * 1.3, Math.sin(a) * r0 * q * 1.4], outDir(a, tilt), L, { r0: r0 * (1.1 - q * 0.3), r1: r0 * 0.58, steps: 8, wander: 0.45, flare: 0.6 })
      const tip = l.nodes[l.nodes.length - 1]
      vents.push({ p: tip.p, dir: l.dir, r: tip.r * 1.15, flex: 0.2, phase: i / nv })
      lobes.push({ p: mad(tip.p, l.dir, -tip.r * 0.6), r: W * mix(0.42, 0.22, q) * foamK, s: [1.05, 0.72, 1.05] })
    }
  } else if (kind === 'ventstack') {
    const nv = clamp(Math.round((g.arms ?? 6) * 0.75), 3, 7)
    for (let i = 0; i < nv; i++) {
      const a = a0 + i * GOLDEN, q = i ? W * rng.range(0.18, 0.5) : 0
      const L = H * (i ? rng.range(0.38, 0.72) : rng.range(0.62, 0.82))
      const l = G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], norm([Math.cos(a) * 0.18 + ctx.drift[0] * 0.12, 1, Math.sin(a) * 0.18 + ctx.drift[2] * 0.12]), L, { r0: r0 * (i ? 0.85 : 1.15), r1: r0 * 0.68, steps: 9, wander: 0.32, flare: 0.8 })
      const tip = l.nodes[l.nodes.length - 1]
      vents.push({ p: tip.p, dir: l.dir, r: tip.r * 1.25, flex: 0.25, phase: i / nv })
      // Blown foam plume drifting downwind from every chimney mouth: the first puff swallows the mouth, each next one
      // grows out of the one before.
      let at = tip.p, pr = 0
      for (let k = 0; k < 3; k++) {
        const u = (k + 0.5) / 3, r = W * mix(0.22, 0.32, u) * (1 - u * 0.3) * foamK
        at = k ? add(mad(at, norm([ctx.drift[0], 0, ctx.drift[2]]), (pr + r) * 0.55), [0, r * 0.25, 0]) : add(at, [0, r * 0.45, 0])
        lobes.push({ p: at, r, s: [1.15, 0.78, 0.95] }); pr = r
      }
    }
  } else if (kind === 'shrub') {
    const nv = clamp(Math.round((g.arms ?? 7) * 0.7), 3, 6)
    for (let i = 0; i < nv; i++) {
      const a = a0 + i / nv * TAU + rng.range(-0.28, 0.28)
      const lean = rng.range(0.3, 0.72), main = G.limb([0, -r0 * Math.sin(lean) * 1.1, 0], outDir(a, lean), H * rng.range(0.35, 0.58), { r0: r0 * 0.85, r1: r0 * 0.48, steps: 7, wander: 0.55, flare: 0.5, tip: false })
      const e = main.nodes[main.nodes.length - 1]
      for (let k = 0; k < 2; k++) {
        const a2 = a + (k ? 0.75 : -0.75) + rng.range(-0.2, 0.2)
        const b = G.limb(e.p, outDir(a2, rng.range(0.35, 0.95)), H * rng.range(0.2, 0.36), { r0: e.r * 0.82, r1: e.r * 0.52, steps: 6, wander: 0.45, depth: 1, from: e })
        const tip = b.nodes[b.nodes.length - 1]
        vents.push({ p: tip.p, dir: b.dir, r: tip.r * 1.25, flex: 0.35, phase: (i * 2 + k) / (nv * 2) })
        lobes.push({ p: mad(tip.p, b.dir, tip.r * 1.4), r: W * rng.range(0.18, 0.32) * foamK, s: [1, 0.82, 1] })
      }
    }
  } else {
    const nv = clamp(Math.round((g.arms ?? 6) * 0.85), 4, 8), Lr = W * 1.85, ca = Math.cos(a0), sa = Math.sin(a0)
    const runner = G.limb([-ca * Lr * 0.5, r0 * 0.6, -sa * Lr * 0.5], [ca, 0.08, sa], Lr, { r0: r0 * 1.05, r1: r0 * 0.72, steps: 14, wander: 0.35, tip: false })
    // It creeps along the ground and dives into it where it starts, so its open end is buried.
    runner.nodes.forEach((q, i) => { q.p = [q.p[0], i ? Math.max(r0 * 0.5, q.p[1] * 0.3 + r0 * 0.5) : -r0 * 1.3, q.p[2]] })
    for (let i = 0; i < nv; i++) {
      const f = G.at(runner, mix(0.08, 0.92, i / Math.max(1, nv - 1))), tilt = rng.range(0.1, 0.55), az = a0 + i * 2.1
      const sh = G.limb(f.p, outDir(az, tilt), H * rng.range(0.18, 0.42), { r0: f.r * 0.78, r1: f.r * 0.55, steps: 6, wander: 0.35, depth: 1, from: f })
      const tip = sh.nodes[sh.nodes.length - 1]
      vents.push({ p: tip.p, dir: sh.dir, r: tip.r * 1.2, flex: 0.18, phase: i / nv })
      lobes.push({ p: add(tip.p, [0, W * 0.06, 0]), r: W * rng.range(0.24, 0.4) * foamK * (1 - Math.abs(i / nv - 0.5) * 0.45), s: [1.1, 0.68, 1.05] })
    }
  }

  const sk = G.done()
  groundRoots(ctx, m, sk)
  // Dry gnarled woody vent stems.
  m.skin(0.08, 0.16, 0)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, {
      sides: l.depth ? 7 : 10, dense: 2,
      section: (a, t) => 1 + 0.1 * Math.sin(a * 5 + t * 12),
      color: (t, T, a) => tint(pal.stemAt(clamp(0.08 + T * 0.45)), 0.55 + 0.35 * (0.5 + 0.5 * Math.sin(a * 5 + t * 12))),
    })
  }
  for (const v of vents) ventNozzle(ctx, m, v.p, v.dir, v.r, v.r * 1.55, v.flex, v.phase)

  // Porous glassy pumice foam. It is blown from the vents, so it breathes away from them: each point swells from halfway
  // to the nearest stem and sways with that stem, so the nozzles never shift inside it.
  const Rmax = Math.max(H * 0.1, ...lobes.map(b => b.r)), cell = Math.max(H * 0.012, Rmax / (ctx.detail > 0.65 ? 9 : ctx.detail > 0.35 ? 7 : 5))
  // Far from the skin the pits cannot change which side a point is on, so the noise is only paid for near it: pits cut
  // in by at most a fifth of a lobe, the web and bumps stand out by a tenth.
  const foamBody = blob(lobes, 0.62, (d, x, y, z) => {
    if (d > Rmax * 0.1 + cell * 2 || d < -Rmax * 0.2 - cell * 2) return d
    const sc = Rmax * 0.48, [c1, c2] = cells(x / sc + o, y / sc, z / sc)
    const pit = smooth(0.45, 0.14, c1) * Rmax * 0.14
    const web = smooth(0.15, 0, c2 - c1) * Rmax * 0.045
    return d + pit - web + Rmax * 0.045 * fbm(x / Rmax * 3 + o, y / Rmax * 3, z / Rmax * 3, 2)
  })
  // Nearest point of the vent skeleton, and the stems' sway rhythm blended by nearness.
  const segs = sk.limbs.flatMap(l => l.nodes.slice(1).map((n, k) => { const a = l.nodes[k].p, d = sub(n.p, a); return { a, d, l2: Math.max(1e-12, dot(d, d)), flex: (l.nodes[k].flex + n.flex) / 2, phase: (l.nodes[k].phase + n.phase) / 2 } }))
  // Blended smoothly between nearby stems, so neighbouring points of the foam never move in different directions.
  const skel = ([x, y, z]) => {
    let bx = 0, by = 0, bz = 0, wf = 0, wp = 0, ws = 0
    for (const g of segs) {
      const t = clamp(((x - g.a[0]) * g.d[0] + (y - g.a[1]) * g.d[1] + (z - g.a[2]) * g.d[2]) / g.l2), px = g.a[0] + g.d[0] * t, py = g.a[1] + g.d[1] * t, pz = g.a[2] + g.d[2] * t
      const e = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2, w = 1 / (1e-10 + e * e)
      bx += w * px; by += w * py; bz += w * pz; wf += w * g.flex; wp += w * g.phase; ws += w
    }
    return { p: [bx / ws, by / ws, bz / ws], flex: wf / ws, phase: wp / ws }
  }
  const skin = [], fromV = m.n, fromT = m.solid.length
  implicit(m.at(), {
    ...foamBody, cell,
    write(x, y, z, nx, ny, nz) {
      const sc = Rmax * 0.48, [c1, c2] = cells(x / sc + o, y / sc, z / sc), t = clamp(y / H), k = skel([x, y, z])
      const pit = smooth(0.42, 0.12, c1), wall = smooth(0.18, 0, c2 - c1)
      const n = fbm(x / Rmax * 3 + o, y / Rmax * 3, z / Rmax * 3, 2)
      const foamCol = mixc(mixc(pal.discAt(clamp(0.45 + t * 0.4 + n * 0.25)), pal.rim, 0.45 + wall * 0.4), pal.throat, pit * 0.55)
      const piv = lerp([x, y, z], k.p, 0.4)
      skin.push({ p: [x, y, z], n: [nx, ny, nz], piv, flex: k.flex, phase: k.phase })
      m.root(piv, UP, false).bind(k.flex, k.phase).flex(0)
        .skin(0.18 + wall * 0.16, 0.72 + wall * 0.2, 0.28)
        .ink(ctx.mark(foamCol, [x, y, z], t), ctx.ground([x, y, z]) * (0.5 + 0.5 * smooth(-0.6, 0.7, ny)) * (1 - pit * 0.45))
        .glow(pal.glow, pit * pit * smooth(0.12, 0.55, t) * 0.55 * ctx.lit)
    },
  })
  dropSpecks(m, fromV, fromT)

  // Frosted glass blisters sitting on the foam, crowding towards the vents. Each rides the foam where it sits and beats
  // about that spot, so it is kept clear of the other blisters and of the stems.
  const nb = ctx.count(clamp(Math.round(g.blisters ?? 34), 14, 54)), spec = iridRamp(ctx, 'foam-irid', 75), gap = H * 0.012
  const tops = skin.filter(q => q.n[1] > 0.25 && q.p[1] > H * 0.04), placed = [], mouth = q => Math.min(...vents.map(v => dist(v.p, q)))
  for (let i = 0; i < nb && tops.length; i++) {
    let best = null, score = -1e9
    for (let tries = 0; tries < 16; tries++) {
      const s0 = tops[Math.floor(rng.next() * tops.length)], near = mouth(s0.p)
      const r = clamp(W * mix(0.16, 0.05, Math.min(1, near / (W * 0.8))) * rng.range(0.7, 1.25) * foamK, H * 0.012, H * 0.09)
      const dent = rng.range(0.08, 0.16), stretch = rng.range(0.92, 1.12), foot = r * (1 - dent) * stretch, reach = r * Math.max(1, stretch)
      const dir = norm(add(s0.n, [ctx.drift[0] * 0.3, 0.4, ctx.drift[2] * 0.3])), seat = mad(s0.p, s0.n, -Math.min(cell * 0.1, H * 0.004)), c = mad(seat, dir, foot)
      // Cheap tests first: the foam field is costly to sample.
      if (placed.some(b => dist(b.c, c) < b.reach + reach + gap) || vents.some(v => dist(mad(v.p, v.dir, v.r * 0.8), c) < reach + v.r * 1.7 + gap) || limbGap(c, sk.limbs) < reach + gap) continue
      if (foamBody.f(...c) < foot * 0.8) continue
      const fx = perp(dir), fz = cross(dir, fx)
      // As it beats it narrows about its axis, so only skin far from the axis can slide over the foam: those points of its
      // lower half must keep clear of it.
      if ([0, 1, 2, 3, 4, 5].some(k => { const w = add(mul(fx, Math.cos(k * 1.047)), mul(fz, Math.sin(k * 1.047))); return [0.55, 0.9, 1.25, 1.57].some(b => { const wob = 1 - dent * Math.exp(-b * b * 7), side = Math.sin(b) * wob * r; return side > H * 0.035 && foamBody.f(...add(c, add(mul(w, side), mul(dir, -Math.cos(b) * wob * stretch * r)))) < H * 0.009 }) })) continue
      const sc = -near / W + rng.next() * 0.6
      if (sc > score) { score = sc; best = { c, r, dir, seat, dent, stretch, reach } }
    }
    if (!best) continue
    placed.push(best)
    m.at().bind(0.2, 0)
    bubble(ctx, m, best.c, best.r, best.dir, {
      tone: rng.range(0.55, 0.9), soft: rng.range(0.56, 0.74), pearl: 0.42, dent: best.dent, stretch: best.stretch,
      seed: i * 0.81 + o, glow: best.r > W * 0.08 ? 0.16 : 0.06, core: best.r > W * 0.08 && rng.chance(0.35) ? 'yolk' : 'none',
      phase: i * 0.05, sway: 0.02, spec, seat: best.seat,
    })
  }

  // Fragile spun-glass threads strung from foam to foam. Each end moves with the foam it leaves, and everything between
  // follows the two ends, so a thread stretches with the breathing foam and never pulls free.
  const nth = ctx.count(14)
  for (let i = 0, tries = 0; i < nth && tries < nth * 10 && skin.length > 2; tries++) {
    const A = tops[Math.floor(rng.next() * tops.length)], B = tops[Math.floor(rng.next() * tops.length)], d = dist(A.p, B.p)
    if (d < H * 0.08 || d > H * 0.45) continue
    const mid = add(lerp(A.p, B.p, 0.5), [0, -d * 0.12, 0])
    const path = cleanPath(curve([A.p, [mid[0], Math.max(H * 0.03, mid[1]), mid[2]], B.p], ctx.k(10, 5)))
    const inner = path.slice(2, -2)
    if (inner.some(q => foamBody.f(...q) < H * 0.01 || placed.some(b => dist(b.c, q) < b.reach + H * 0.006))) continue
    const qa = sub(A.p, A.piv), qb = sub(B.p, B.piv), from = m.n
    m.at().bind(A.flex, A.phase)
    tube(m, path, {
      keepRoot: true, sides: 4, cap: 'round', radius: t => H * 0.0022 * (1.3 - 0.6 * Math.sin(Math.PI * t)),
      paint: t => m.flex(d * 0.05, Math.sin(Math.PI * t), i / nth).skin(0.65, 0.95, 0.45).ink(pal.thread, 0.9).glow(pal.glow, 0.12 * ctx.lit),
    })
    // Each ring takes its pivot so that its offset from it blends the two ends' offsets, and the two ends' rhythm.
    for (let v = from; v < m.n; v++) {
      const p = [m.posA[v * 3], m.posA[v * 3 + 1], m.posA[v * 3 + 2]], ab = sub(B.p, A.p), t = clamp(dot(sub(p, A.p), ab) / Math.max(1e-12, dot(ab, ab)))
      const piv = sub(p, lerp(qa, qb, t)), j = v * 7
      m.rootA[j] = piv[0]; m.rootA[j + 1] = piv[1]; m.rootA[j + 2] = piv[2]; m.rootA[j + 3] = 0; m.rootA[j + 4] = 1; m.rootA[j + 5] = 0; m.rootA[j + 6] = 0
      m.bindA[v * 4] = mix(A.flex, B.flex, t); m.bindA[v * 4 + 1] = mix(A.phase, B.phase, t)
    }
    i++
  }
  m.at()
}
