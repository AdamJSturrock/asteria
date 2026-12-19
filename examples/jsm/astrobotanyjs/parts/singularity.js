// Singularity organ, shared botanical cradle/stem helpers, and cross-family sprouting.
// Any family can carry mini black holes via ORGANS.singularity or the singularity genes.
import { GENES } from '../families/registry.js'
import { ORGANS } from './organs.js'
import {
  AIR, bristle, CALM, carry, cower, flinch, flick, life, lift, pivot,
  recoil, rideOf, ROLE, rootless, season, senses, sway, touching, wander, WATER,
} from '../motion.js'
import {
  add, clamp, cross, curve, dist, dot, frame, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU,
} from '../core/math.js'
import { frames, surface, tube, turned } from '../core/shapes.js'

const UP = [0, 1, 0]

// Keep GENES.holes untouched (used by lattice stems); expose singularity dials under group 'singularity'.
Object.assign(GENES, {
  holeCount: [0, 12, 0, 'Holes', 'singularity'],
  holeSize: [0.4, 2, 1, 'Hole size', 'singularity'],
  discHeat: [0, 1, 0.55, 'Disc heat', 'singularity'],
  discSpin: [-2, 2, 1, 'Disc spin', 'singularity'],
  discTilt: [-1.2, 1.2, 0.35, 'Disc tilt', 'singularity'],
})

/** Curated cosmic tints (linear RGB) for multi-coloured singularity fruits and beads. */
export const HOLE_TINTS = [
  [1.0, 1.0, 1.0],
  [0.24, 0.62, 1.0],
  [0.14, 0.94, 0.84],
  [0.22, 0.95, 0.44],
  [1.0, 0.78, 0.16],
  [1.0, 0.3, 0.08],
  [1.0, 0.16, 0.54],
  [0.64, 0.26, 1.0],
  [0.94, 0.46, 0.98],
  [0.86, 0.96, 0.28],
]

/** Linear RGB glow colour harmonizing botanical veins and petals with the GPU accretion disc. */
export function heatColor(heat = 0.55, tint = null) {
  const t = clamp(heat)
  const stops = [
    [0.0, [0.78, 0.07, 0.02]],
    [0.32, [1.0, 0.26, 0.04]],
    [0.62, [1.0, 0.66, 0.18]],
    [0.84, [1.0, 0.94, 0.82]],
    [1.0, [0.58, 0.86, 1.0]],
  ]
  let c = stops[stops.length - 1][1]
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const f = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])
      c = [0, 1, 2].map(k => mix(stops[i - 1][1][k], stops[i][1][k], f))
      break
    }
  }
  if (!tint) return c
  const sat = Math.max(tint[0], tint[1], tint[2]) - Math.min(tint[0], tint[1], tint[2])
  const k = smooth(0.05, 0.3, sat) * 0.78
  return [0, 1, 2].map(i => mix(c[i], tint[i], k))
}

/** Minimal foot skeleton so custom builds can call stock.roots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, r, 0]), r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Resample a path to n + 1 evenly spaced points by arc length. */
export function even(pts, n = pts.length - 1) {
  const L = [0]
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const out = [], total = L[L.length - 1]
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < pts.length - 2 && L[j + 1] < d) j++
    out.push(lerp(pts[j], pts[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Close any open boundary loops left in solid triangles written since index t0. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map()
  const key = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a)
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1)
  }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = L[t + e], b = L[t + (e + 1) % 3]
    if (count.get(key(a, b)) === 1) next.set(a, b)
  }
  const P = m.posA, done = new Set()
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start
    while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length)
    let n = [0, 0, 0]
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length]
      const u = [P[p * 3] - c[0], P[p * 3 + 1] - c[1], P[p * 3 + 2] - c[2]]
      const v = [P[q * 3] - c[0], P[q * 3 + 1] - c[1], P[q * 3 + 2] - c[2]]
      n = add(n, cross(v, u))
    }
    if (len(n) < 1e-12) continue
    n = norm(n)
    const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) {
      m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    }
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Seamless closed tube round a loop of distinct points (holonomy-corrected, welded seam). */
export function closedTube(m, pts, { radius = () => 0.04, sides = 10, section, flat = 1, twist = 0, paint, thin = false, keepRoot = false } = {}) {
  const N = pts.length; if (N < 4) return -1
  const T = new Array(N)
  for (let i = 0; i < N; i++) {
    const d = sub(pts[(i + 1) % N], pts[(i - 1 + N) % N])
    T[i] = len(d) > 1e-8 ? norm(d) : UP
  }
  let x = perp(T[0]), prev = T[0], total = 0
  const fs = [{ o: pts[0], x, y: T[0], z: cross(x, T[0]), t: 0 }], cum = [0]
  for (let i = 1; i <= N; i++) {
    const p = pts[i % N], y = T[i % N]
    cum.push(total += dist(p, pts[(i - 1) % N]))
    const ax = cross(prev, y), s = len(ax)
    if (s > 1e-6) x = rotate(x, mul(ax, 1 / s), Math.atan2(s, clamp(dot(prev, y), -1, 1)))
    x = norm(sub(x, mul(y, dot(x, y))))
    fs.push({ o: p, x, y, z: cross(x, y), t: 0 }); prev = y
  }
  for (let i = 0; i <= N; i++) fs[i].t = total > 1e-9 ? cum[i] / total : i / N
  const err = Math.atan2(dot(fs[N].x, fs[0].z), dot(fs[N].x, fs[0].x))
  const full = err + Math.round(twist) * TAU
  for (let i = 0; i <= N; i++) {
    const nx = rotate(fs[i].x, fs[i].y, full * fs[i].t)
    fs[i].x = nx; fs[i].z = cross(nx, fs[i].y)
  }
  if (!m.held && !keepRoot) m.root(pts[0], fs[0].y)
  const R = fs.map(f => Math.max(1e-5, radius(f.t))), list = thin ? m.veil : m.solid, from = list.length
  const base = surface(m, sides, N, (u, v) => {
    const j = Math.round(v * N), f = fs[j], a = u * TAU, k = R[j] * (section ? section(a, f.t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, thin, paint: paint && ((u, v, p, n) => { const f = fs[Math.round(v * N)]; paint(f.t, u * TAU, p, n, f.o) }) })
  const last = base + N * sides
  for (let i = from; i < list.length; i++) if (list[i] >= last) list[i] -= N * sides
  return base
}

/** Curved organic stem: each ring swells about its own centre so it never beats against attached parts. */
export function stalk(ctx, m, pts, r0, r1, {
  f0 = 0, f1 = 0.45, flexFn, ph = 0, dark = 0.5, ribs = 6, glow = 0.2, glowCol, flare = 0.75, sides = 10, inside = 0,
  cap = 'round', twist = 0, pearl = 0.14,
} = {}) {
  const { pal, lit } = ctx, P = even(pts, Math.max(8, pts.length - 1)), fs = frames(P), N = P.length - 1
  const t0 = inside / (fs.length_ || 1), tri = m.solid.length, gc = glowCol ?? pal.glow
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, twist,
    radius: t => Math.max(ctx.height * 0.0022, mix(r0, r1, t ** 0.88) * (1 + flare * Math.exp(-t * 13))) * (inside ? Math.sqrt(smooth(0, t0, t)) : 1),
    section: ribs ? a => 1 - 0.11 * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined,
    paint: (t, a, p) => {
      const f = flexFn ? flexFn(t) : mix(f0, f1, t), c = pal.stemAt(clamp(0.08 + t * 0.65)).map(x => x * dark)
      const ridge = ribs ? smooth(0.76, 1, Math.abs(Math.sin(a * ribs * 0.5))) : 0
      m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(f, ph).flex(0)
        .skin(0.28, 0.58, pearl).ink(ctx.mark(c, p, t), ctx.ground(p))
        .glow(gc, (smooth(0.62, 1, t) * glow + ridge * glow * 0.55) * lit)
    },
  })
  seal(m, tri)
  return P
}

/** Grounded roots held as stem-like ground flares so they never slip from trunk forks while breathing or beating. */
export function groundRoots(ctx, m, stock, sk) {
  const from = m.n, t0 = m.solid.length
  stock.roots(ctx, m, sk)
  seal(m, t0)
  for (let i = from; i < m.n; i++) {
    m.rootA.set([m.posA[i * 3], 0, m.posA[i * 3 + 2], 0, 1, 0, 0], i * 7)
    m.bindA[i * 4] = m.skinA[i * 4 + 3] * 0.22
    m.bindA[i * 4 + 2] = 0
  }
}

/** Basal strap leaves anchored inside the trunk foot so they always form one connected body. */
export function basalStraps(ctx, m, base, n, L, w, { ph0 = 0, dark = 0.55, glowCol } = {}) {
  const { rng, pal, lit } = ctx, gc = glowCol ?? pal.glow
  m.at().bind(0, ph0)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.22, 0.22), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    const l = L * rng.range(0.72, 1.16), arch = rng.range(0.35, 0.78), ph = (ph0 + a / TAU) % 1
    const at = (s, v) => {
      const bw = w * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94)) ** 0.72
      const r = v * l * (0.65 + 0.35 * arch)
      const y = Math.max(0.002, Math.sin(v * Math.PI * 0.78) * l * (0.72 - 0.34 * arch) + Math.abs(s) * bw * 0.32)
      return [base[0] + out[0] * r + side[0] * s * bw, base[1] + y, base[2] + out[2] * r + side[2] * s * bw]
    }
    surface(m, ctx.k(4, 2), ctx.k(10, 5), (u, v) => at((u - 0.5) * 2, v), {
      thin: true, paint: (u, v, p) => {
        const edge = Math.abs(u - 0.5) * 2
        m.root(at(0, v), UP, false).flex(l * 0.14, v, ph).skin(0.55, 0.58, 0.15)
          .ink(ctx.mark(pal.leafAt(clamp(0.1 + v * 0.65)).map(x => x * dark), p, v), 0.55 + 0.45 * v)
          .glow(gc, smooth(0.8, 1, edge) * 0.42 * lit)
      },
    })
  }
  m.at()
}

/** Record a raw hole entry on ctx.lenses; packLenses() resolves its final motion/ride attributes after m.finish(). */
export function recordLens(ctx, entry) {
  if (!ctx.lenses) ctx.lenses = []
  ctx.lenses.push(entry)
}

/** Pack ctx.lenses into plain serializable records carrying each host vertex's final sway, pivot, ride and rim data. */
export function packLenses(d, raw) {
  if (!raw?.length || !d.count) return []
  const q = 1 / 65535
  return raw.map(h => {
    const i = clamp(h.host ?? 0, 0, Math.max(0, d.count - 1))
    const j = i * 4, pv = pivot(d, i), rd = rideOf(d, i)
    const ax = norm(h.axis ?? UP)
    const r = Math.max(1e-4, h.r)
    const along = clamp(h.along ?? (d.skin[j + 3] / 255), 0, 1)
    const u = perp(pv.a)
    const rim = [h.p[0] + u[0] * r, h.p[1] + u[1] * r, h.p[2] + u[2] * r]
    const anc = h.anchor ?? pv.r
    const ancAlong = clamp(h.anchorAlong ?? 0, 0, 1)
    return {
      p: [+h.p[0].toFixed(4), +h.p[1].toFixed(4), +h.p[2].toFixed(4)],
      r: +r.toFixed(4),
      rim: [+rim[0].toFixed(4), +rim[1].toFixed(4), +rim[2].toFixed(4)],
      anchor: [+anc[0].toFixed(4), +anc[1].toFixed(4), +anc[2].toFixed(4)],
      anchorAlong: +ancAlong.toFixed(5),
      axis: [+ax[0].toFixed(4), +ax[1].toFixed(4), +ax[2].toFixed(4)],
      heat: +clamp(h.heat ?? 0.55).toFixed(3),
      spin: +(Math.abs(h.spin ?? 1) < 0.08 ? ((h.spin ?? 1) < 0 ? -0.15 : 0.15) : (h.spin ?? 1)).toFixed(3),
      tint: (h.tint ?? [1, 1, 1]).map(v => +clamp(v).toFixed(3)),
      discOut: +clamp(h.discOut ?? 3.4, 1.8, 5.2).toFixed(3),
      seed: +((h.seed ?? 0) % 99).toFixed(2),
      host: i,
      part: pv.part,
      still: pv.still,
      birth: +pv.birth.toFixed(5),
      role: pv.role,
      bind: [+(d.bind[j] * q).toFixed(5), +(d.bind[j + 1] * q).toFixed(5), +(d.bind[j + 2] * q).toFixed(5), +(d.bind[j + 3] * q).toFixed(5)],
      along: +along.toFixed(5),
      pivot: [+pv.r[0].toFixed(4), +pv.r[1].toFixed(4), +pv.r[2].toFixed(4), pv.part ? 1 : -1],
      pivAxis: [+pv.a[0].toFixed(4), +pv.a[1].toFixed(4), +pv.a[2].toFixed(4)],
      ride: rd ? [+rd.side[0].toFixed(4), +rd.side[1].toFixed(4), +rd.side[2].toFixed(4), +((rd.stem ? 1 : -1) * (clamp(rd.flex) + 0.01)).toFixed(5)] : [0, 0, 0, 0],
      rise: rd ? [+rd.tall[0].toFixed(4), +rd.tall[1].toFixed(4), +rd.tall[2].toFixed(4), +rd.beat.toFixed(5)] : [0, 0, 0, 0],
      rideQuiet: rd ? rd.quiet : 0,
      rideGrows: rd ? rd.grows : 0,
      rideBirth: rd ? +rd.birth.toFixed(5) : 0,
      rideSheds: rd ? rd.sheds : 0,
    }
  })
}

const ss = (a, b, x) => {
  const d = b - a
  if (d === 0) return x >= b ? 1 : 0
  const t = clamp((x - a) / d, 0, 1)
  return t * t * (3 - 2 * t)
}
const liveAt = (d, delay, w, zone, began, ended, time, who, habit) => {
  if (!(zone > 1e-9)) return 0
  const s = ss(zone, zone * 0.25, d)
  return s > 0 ? w * s * flinch(time - began - delay, ended - began, who) * habit : 0
}

/** Unpack a serialized lens record once so per-frame CPU posing allocates nothing. */
export function prepareLens(h) {
  const pv = h.pivot ?? [h.p[0], h.p[1], h.p[2], 1]
  const pa = norm(h.pivAxis ?? UP)
  const part = h.part ?? (pv[3] >= 0 ? 1 : 0)
  const bd = h.bind ?? [0, 0, 0, 0]
  const rw = h.ride?.[3] ?? 0
  const ride = Math.abs(rw) > 0 ? {
    side: [h.ride[0], h.ride[1], h.ride[2]],
    tall: [h.rise?.[0] ?? 0, h.rise?.[1] ?? 0, h.rise?.[2] ?? 0],
    stem: rw > 0,
    flex: clamp(Math.abs(rw) - 0.01, 0, 1),
    beat: h.rise?.[3] ?? 0,
    quiet: h.rideQuiet ?? 0,
    grows: h.rideGrows ?? 0,
    birth: h.rideBirth ?? clamp(Math.abs(rw) - 0.01, 0, 1),
    sheds: h.rideSheds ?? 0,
  } : null
  const rb = ride ? [
    pv[0] - ride.side[0] - ride.tall[0],
    pv[1] - ride.side[1] - ride.tall[1],
    pv[2] - ride.side[2] - ride.tall[2],
  ] : null
  const r = Math.max(1e-4, h.r)
  const u = perp(pa)
  const rim = h.rim ? [h.rim[0], h.rim[1], h.rim[2]] : [h.p[0] + u[0] * r, h.p[1] + u[1] * r, h.p[2] + u[2] * r]
  const anchor = h.anchor ? [h.anchor[0], h.anchor[1], h.anchor[2]] : [pv[0], pv[1], pv[2]]
  return {
    p: [h.p[0], h.p[1], h.p[2]],
    r,
    rim,
    rimDist: Math.max(1e-5, dist(rim, h.p)),
    anchor,
    anchorAlong: clamp(h.anchorAlong ?? 0, 0, 1),
    axis: norm(h.axis ?? UP),
    heat: h.heat ?? 0.55,
    spin: h.spin ?? 1,
    tint: h.tint ?? [1, 1, 1],
    discOut: h.discOut ?? 3.4,
    seed: h.seed ?? 0,
    flex: bd[0],
    phase0: bd[1],
    amp: bd[2],
    armPhase: bd[3],
    along: clamp(h.along ?? 0, 0, 1),
    piv: [pv[0], pv[1], pv[2]],
    pivAxis: pa,
    part,
    still: h.still ?? 0,
    birth: h.birth ?? bd[0],
    role: h.role ?? 0,
    ride,
    rb,
    rideNoTall: !!(ride && ride.tall[0] === 0 && ride.tall[1] === 0 && ride.tall[2] === 0),
  }
}

// Module-level scratch state reused by poseLens so per-frame updates do not allocate wrappers.
const _lifeOpt = { age: 1, open: 1, draw: 1, side: 1, tall: 1, body: null, still: 0, birth: 0, role: 0, yr: null, alive: 1 }
const _liveWho = { ...CALM }
const _leafScale = (yr, r) => {
  const x = Math.sin(r[0] * 12.9898 + r[1] * 78.233 + r[2] * 37.719 + 1.23) * 43758.5453
  const h = x - Math.floor(x)
  return yr.flush * (0.62 + 0.38 * h) + yr.bloom + yr.spore * ss(0.32, 0.72, h) * (0.45 + 0.45 * h)
}
const _pSway = [0, 0, 0], _pCow = [0, 0, 0], _pCarry = [0, 0, 0], _rp = [0, 0, 0], _q = [0, 0, 0]
const _T = [0, 0, 0], _cPlant = [0, 0, 0], _rimPlant = [0, 0, 0], _ancPlant = [0, 0, 0], _ax = [0, 1, 0]
const _tc = { active: false, own: 0, k: 0, kb: 0, rec: null, bodyRec: null, fl0: 0, fl1: 0, fl2: 0, T: _T, bStr: 0 }
const _ZERO3 = [0, 0, 0], _DEF_HI = [0, 1, 0]

// Pose one rest point with the exact src/motion.js + src/three/material.js motion chain.
// cacheMode: 0 independent, 1 write shared touch terms (hole centre), 2 reuse shared touch terms (head rim).
function posePoint(rest, prep, al, H, reach, lo, hi, centre, radius, ownSeed, who, state, sx, sy, sz, cacheMode, outPlant, outFinal) {
  const { time, age, open, env, felt, touch } = state
  const f = prep.flex
  const live = !felt && touch?.active && touch.w > 0 ? touch : null
  const hasTouch = !!(felt || live)
  let own = 0, kb = 0, rec = null, bodyRec = null, T = _T, bStr = 0

  if (hasTouch) {
    if (cacheMode === 2 && _tc.active) {
      own = _tc.own; kb = _tc.kb; rec = _tc.rec; bodyRec = _tc.bodyRec; T = _tc.T; bStr = _tc.bStr
    } else {
      const shy = clamp(who.shy, 0, 1)
      let k = 0
      if (felt) {
        own = felt.near(rest, f)
        k = felt.near(prep.piv, f)
        kb = felt.body(f)
        T = felt.T
        rec = recoil(k * shy, who, open)
        bodyRec = prep.ride ? recoil(felt.near(prep.rb, f) * shy, who, open) : null
      } else {
        const tx = live.tx - sx, ty = live.ty - sy, tz = live.tz - sz
        _T[0] = tx; _T[1] = ty; _T[2] = tz; T = _T
        const R = live.feel * senses(who)
        const zone = R + who.ripple * 2 * H
        const wave = who.ripple * 1.6
        const habit = 1 / (1 + who.memory * (live.touches ?? 0) * 0.8)
        const dr = Math.hypot(rest[0] - tx, rest[1] - ty, rest[2] - tz)
        own = liveAt(dr, wave * dr / H, live.w, zone, live.began, live.ended, time, who, habit)
        const dp = Math.hypot(prep.piv[0] - tx, prep.piv[1] - ty, prep.piv[2] - tz)
        k = liveAt(dp, wave * dp / H, live.w, zone, live.began, live.ended, time, who, habit)
        const ox = Math.max(0, lo[0] - tx, tx - hi[0])
        const oy = Math.max(0, lo[1] - ty, ty - hi[1])
        const oz = Math.max(0, lo[2] - tz, tz - hi[2])
        const outD = Math.hypot(ox, oy, oz)
        const up = clamp(ty, 0, H) / H
        kb = liveAt(outD, wave * Math.abs(f - up), live.w, zone, live.began, live.ended, time, who, habit)
        rec = recoil(k * shy, who, open)
        if (prep.ride) {
          const db = Math.hypot(prep.rb[0] - tx, prep.rb[1] - ty, prep.rb[2] - tz)
          bodyRec = recoil(liveAt(db, wave * db / H, live.w, zone, live.began, live.ended, time, who, habit) * shy, who, open)
        }
      }
      bStr = prep.part && who.bristle && k * shy > 0 && prep.amp < 0.02 && prep.ride?.stem && prep.rideNoTall
        ? k * shy * (1 - ss(0, 0.02, prep.amp))
        : 0
      if (cacheMode === 1) {
        _tc.active = true; _tc.own = own; _tc.k = k; _tc.kb = kb; _tc.rec = rec; _tc.bodyRec = bodyRec; _tc.T = T; _tc.bStr = bStr
      }
    }
  } else if (cacheMode === 1) {
    _tc.active = false; _tc.bStr = 0
  }

  let px = rest[0], py = rest[1], pz = rest[2]
  const yr = state.yr ?? null, alive = state.alive ?? 1
  const still = !hasTouch && age === 1 && open === 1 && (!yr || yr.bloom === 1) && !who.breath && !who.beat && !who.throb
  let ampScale = 1
  if (prep.part && yr) {
    if (prep.role === ROLE.LEAF) ampScale = _leafScale(yr, prep.piv)
    else if (prep.role === ROLE.FRUIT) ampScale = yr.fruit
  }
  if (!still) {
    if (hasTouch) {
      _lifeOpt.age = age; _lifeOpt.open = rec.open; _lifeOpt.draw = rec.draw; _lifeOpt.side = rec.side; _lifeOpt.tall = rec.tall; _lifeOpt.body = bodyRec
    } else {
      _lifeOpt.age = age; _lifeOpt.open = open; _lifeOpt.draw = 1; _lifeOpt.side = 1; _lifeOpt.tall = 1; _lifeOpt.body = null
    }
    _lifeOpt.still = prep.still; _lifeOpt.birth = prep.birth; _lifeOpt.role = prep.role; _lifeOpt.yr = yr; _lifeOpt.alive = alive
    const lp = life(rest, prep.piv, prep.pivAxis, prep.part, f, prep.phase0, al, time, who, _lifeOpt, prep.ride)
    px = lp[0]; py = lp[1]; pz = lp[2]
    if (hasTouch && bStr > 0) {
      const lft = lift(prep.ride, time, who, age, open, bodyRec, yr, alive, rec.draw)
      _rp[0] = prep.piv[0] + lft[0]; _rp[1] = prep.piv[1] + lft[1]; _rp[2] = prep.piv[2] + lft[2]
      _q[0] = px - _rp[0]; _q[1] = py - _rp[1]; _q[2] = pz - _rp[2]
      const bq = bristle(_q, prep.pivAxis, prep.ride.side, bStr, who, H)
      px = _rp[0] + bq[0]; py = _rp[1] + bq[1]; pz = _rp[2] + bq[2]
    }
  }

  let liveWho = who
  if (alive < 1) {
    Object.assign(_liveWho, who)
    _liveWho.restless = who.restless * alive
    _liveWho.wave = who.wave * alive
    liveWho = _liveWho
  }
  _pSway[0] = px + sx; _pSway[1] = py + sy; _pSway[2] = pz + sz
  const d = sway(_pSway, f, prep.phase0, prep.amp * reach * age * ampScale, al, prep.armPhase, time, H, env, liveWho, prep.pivAxis, hasTouch ? own * Math.abs(who.shy) * 0.8 : 0)
  px += d[0]; py += d[1]; pz += d[2]

  if (hasTouch) {
    if (cacheMode === 2) {
      px += _tc.fl0; py += _tc.fl1; pz += _tc.fl2
    } else {
      const fl = flick(rest, T, prep.amp * reach * own, al, who, H)
      if (cacheMode === 1) { _tc.fl0 = fl[0]; _tc.fl1 = fl[1]; _tc.fl2 = fl[2] }
      px += fl[0]; py += fl[1]; pz += fl[2]
    }
    _pCow[0] = px; _pCow[1] = py; _pCow[2] = pz
    const cw = cower(_pCow, f, kb, T, who, H)
    px = cw[0]; py = cw[1]; pz = cw[2]
  }

  outPlant[0] = px; outPlant[1] = py; outPlant[2] = pz
  if (!outFinal) return

  px += sx; py += sy; pz += sz
  if (rootless(who)) {
    _pCarry[0] = px; _pCarry[1] = py; _pCarry[2] = pz
    const rBody = Math.max(1e-5, radius)
    if (state.free == null) {
      const cp = carry(_pCarry, al, time, liveWho, centre, rBody, ownSeed, !!state.follow)
      px = cp[0]; py = cp[1]; pz = cp[2]
    } else {
      const cp = carry(_pCarry, al, time, liveWho, centre, rBody, ownSeed, false)
      px = cp[0]; py = cp[1]; pz = cp[2]
      if (state.free !== 1) {
        const late = time - al * (who.roll > 0 ? 0.16 : 1.1)
        const w = wander(late, liveWho, rBody, ownSeed)
        px -= w.o[0] * (1 - state.free)
        pz -= w.o[2] * (1 - state.free)
      }
    }
  }
  outFinal[0] = px; outFinal[1] = py; outFinal[2] = pz
}

/**
 * Pose one prepared hole on the CPU (centre, head-rim scale, disc axis, and optional anchor).
 * Writes into `out` ({ p, axis, r, scale, anchor? }) so callers stay allocation-free per frame.
 * `mat` (column-major 4x4 array at `mo`) applies per-instance createField placement matching material.js.
 */
export function poseLens(prep, plant, who, state, mat, mo, out) {
  const H = plant.height ?? 1
  const reach = plant.reach ?? H * 0.5
  const lo = plant.lo ?? plant.min ?? _ZERO3
  _DEF_HI[1] = H
  const hi = plant.hi ?? plant.max ?? _DEF_HI
  const centre = plant.centre ?? plant.body?.c ?? _ZERO3
  const radius = plant.radius ?? plant.body?.r ?? 1
  const ownSeed = plant.own ?? plant.body?.s ?? 0

  let sx = 0, sy = 0, sz = 0, instScale = 1
  if (mat) {
    const cx = prep.p[0], cy = prep.p[1], cz = prep.p[2]
    sx = mat[mo] * cx + mat[mo + 4] * cy + mat[mo + 8] * cz + mat[mo + 12] - cx
    sy = mat[mo + 1] * cx + mat[mo + 5] * cy + mat[mo + 9] * cz + mat[mo + 13] - cy
    sz = mat[mo + 2] * cx + mat[mo + 6] * cy + mat[mo + 10] * cz + mat[mo + 14] - cz
    instScale = Math.hypot(mat[mo], mat[mo + 1], mat[mo + 2])
  }

  // Pose the hole centre and a second point on the head's rim; their separation gives the live head scale.
  posePoint(prep.p, prep, prep.along, H, reach, lo, hi, centre, radius, ownSeed, who, state, sx, sy, sz, 1, _cPlant, out.p)
  posePoint(prep.rim, prep, prep.along, H, reach, lo, hi, centre, radius, ownSeed, who, state, sx, sy, sz, 2, _rimPlant, null)

  const headScale = (state.age < 1 && state.age - prep.birth * 0.82 <= 0.004)
    ? 0
    : Math.hypot(_rimPlant[0] - _cPlant[0], _rimPlant[1] - _cPlant[1], _rimPlant[2] - _cPlant[2]) / prep.rimDist
  out.scale = headScale
  out.r = prep.r * headScale * instScale

  // Rotate the accretion disc normal with bristle, instance rotation, and rootless wandering.
  let ax = prep.axis[0], ay = prep.axis[1], az = prep.axis[2]
  if (_tc.active && _tc.bStr > 0) {
    _ax[0] = ax; _ax[1] = ay; _ax[2] = az
    const ba = bristle(_ax, prep.pivAxis, prep.ride.side, _tc.bStr, who, H)
    ax = ba[0]; ay = ba[1]; az = ba[2]
  }
  if (mat) {
    const tx = mat[mo] * ax + mat[mo + 4] * ay + mat[mo + 8] * az
    const ty = mat[mo + 1] * ax + mat[mo + 5] * ay + mat[mo + 9] * az
    const tz = mat[mo + 2] * ax + mat[mo + 6] * ay + mat[mo + 10] * az
    ax = tx; ay = ty; az = tz
  }
  if (rootless(who)) {
    const late = state.time - prep.along * (who.roll > 0 ? 0.16 : 1.1)
    const w = wander(late, who, Math.max(1e-5, radius), ownSeed)
    if (who.spin) {
      const yaw = who.spin * 2.4 * (state.time - prep.along * 0.35)
      const cy = Math.cos(yaw), sy = Math.sin(yaw)
      const rx = ax * cy + az * sy, rz = az * cy - ax * sy
      ax = rx; az = rz
    }
    const ca = Math.cos(w.angle), sa = Math.sin(w.angle)
    const kx = w.axis[0], ky = w.axis[1], kz = w.axis[2]
    const kd = (kx * ax + ky * ay + kz * az) * (1 - ca)
    const rx = ax * ca + (ky * az - kz * ay) * sa + kx * kd
    const ry = ay * ca + (kz * ax - kx * az) * sa + ky * kd
    const rz = az * ca + (kx * ay - ky * ax) * sa + kz * kd
    ax = rx; ay = ry; az = rz
  }
  const alen = Math.hypot(ax, ay, az)
  if (alen > 1e-6) {
    out.axis[0] = ax / alen; out.axis[1] = ay / alen; out.axis[2] = az / alen
  } else {
    out.axis[0] = 0; out.axis[1] = 1; out.axis[2] = 0
  }

  if (out.anchor) {
    let asx = 0, asy = 0, asz = 0
    if (mat) {
      const bx = prep.anchor[0], by = prep.anchor[1], bz = prep.anchor[2]
      asx = mat[mo] * bx + mat[mo + 4] * by + mat[mo + 8] * bz + mat[mo + 12] - bx
      asy = mat[mo + 1] * bx + mat[mo + 5] * by + mat[mo + 9] * bz + mat[mo + 13] - by
      asz = mat[mo + 2] * bx + mat[mo + 6] * by + mat[mo + 10] * bz + mat[mo + 14] - bz
    }
    posePoint(prep.anchor, prep, prep.anchorAlong, H, reach, lo, hi, centre, radius, ownSeed, who, state, asx, asy, asz, 0, _ancPlant, out.anchor)
  }
  return out
}

/**
 * Pose every hole on a grown plant mesh using the exact same state options as pose() in src/motion.js.
 * Returns [{ p, anchor, axis, r, scale }] in the plant's own space.
 */
export function poseLenses(m, { time = 0, age = 1, season: s = 1, env = m.water ? WATER : AIR, follow = true, touch = null } = {}) {
  if (!m.lenses?.length) return []
  const g = m.genome.genes, who = { ...CALM, ...g }
  const yr = season(s), { open } = yr
  const stage = g?.stage ?? 0.4, fallenV = g?.fallen ?? 0
  const dead = Math.max(ss(0.72, 0.86, stage), ss(0.3, 0.9, fallenV)), alive = 1 - dead
  const effAge = age * (0.24 + 0.76 * ss(0, 0.35, stage))
  const felt = touch ? touching(m, who, touch, time) : null
  const plant = {
    height: m.height, reach: m.reach, lo: m.min, hi: m.max,
    centre: m.body.c, radius: m.body.r, own: m.body.s,
  }
  const state = { time, age: effAge, open, yr, alive, env, free: null, follow, felt, touch: null }
  return m.lenses.map(h => {
    const prep = prepareLens(h)
    const out = { p: [0, 0, 0], anchor: [0, 0, 0], axis: [0, 1, 0], r: prep.r, scale: 1 }
    poseLens(prep, plant, who, state, null, 0, out)
    return out
  })
}

const CUP_PROF = [[0, 0], [0.52, 0.16], [0.88, 0.45], [1.0, 0.82], [0.84, 1.12], [0.42, 1.02], [0, 0.85]]
const DROP_PROF = [[0, 0], [0.68, 0.35], [1.0, 1.0], [0.76, 1.65], [0, 2.0]]

/**
 * Botanical singularity organ: dark calyx socket, flared lower/rear chalice struts and collar held cleanly
 * on the calyx side so no strut crosses in front of the black hole or its lensed arcs, thin veined accretion
 * petals spiralling in the disc's spin direction, and filament-tethered luminous debris drops. Every vertex
 * shares one pivot at the stalk join so nothing slips or floats.
 */
export function singularityOrgan(ctx, m, f, R, opts = {}) {
  const { rng, pal, g, lit, height: H } = ctx
  const orgFrom = m.n
  const style = opts.style ?? 'head'
  const sizeScale = clamp(g.holeSize ?? 1, 0.4, 2)
  const r = Math.max(H * 0.018, opts.r ?? R * (style === 'bead' ? 0.36 : style === 'fruit' ? 0.38 : 0.34) * sizeScale)
  const heat = clamp(opts.heat ?? g.discHeat ?? 0.55)
  const rawSpin = opts.spin ?? g.discSpin ?? 1
  const spinRate = Math.abs(rawSpin) < 0.1 ? (rawSpin < 0 ? -0.25 : 0.25) : rawSpin
  const spinSign = spinRate < 0 ? -1 : 1
  const tilt = clamp(opts.tilt ?? g.discTilt ?? 0.35, -1.25, 1.25)
  const tint = opts.tint ?? [1, 1, 1]
  const discOut = clamp(opts.discOut ?? (style === 'bead' ? 2.85 : style === 'fruit' ? 3.1 : 3.6), 2.1, 4.8)
  const seed = opts.seed ?? rng.range(0, 95)

  // B is where the pedicel starts physically; piv is the animation pivot (defaults to B); C is the black hole centre.
  const B = opts.base ?? f.o
  const piv = opts.pivot ?? B
  const dir = norm(opts.dir ?? f.y)
  const neckLen = opts.neckLen ?? (style === 'bead' ? r * 0.42 : style === 'fruit' ? r * 0.65 : r * 0.52)
  const cupP = opts.cup ?? mad(B, dir, neckLen)
  const C = opts.center ?? mad(cupP, dir, r * 1.46)
  const pivAxis = norm(opts.pivAxis ?? (dist(C, piv) > 1e-5 ? sub(C, piv) : dir))

  let discAxis = opts.axis ? norm(opts.axis) : null
  if (!discAxis) {
    const side = perp(dir)
    const az = opts.tiltAz ?? rng.range(0, TAU)
    const tiltDir = add(mul(side, Math.cos(az)), mul(cross(dir, side), Math.sin(az)))
    discAxis = norm(add(mul(dir, Math.cos(tilt)), mul(tiltDir, Math.sin(tilt))))
  }

  const glowCol = heatColor(heat, tint)
  const darkCol = pal.stemAt(0.1).map(c => 0.02 + c * 0.22)
  const midCol = pal.stemAt(0.28).map(c => 0.03 + c * 0.34)
  const petalCol = pal.discAt(0.28).map(c => 0.04 + c * 0.45)

  // Single pivot `piv` and continuous along = dist(p, piv) / span keep every piece of the organ locked together.
  const stemFlex = opts.flex ?? m.b[0], stemPhase = opts.phase ?? m.b[1]
  const armPhase = opts.armPhase ?? rng.next()
  const swingAmp = opts.swing ?? (style === 'bead' ? 0.015 : style === 'cage' ? 0.01 : 0.045) * r
  const span = opts.span ?? Math.max(dist(C, piv) + r * discOut * 0.9, r * 2.5)
  const setAt = p => {
    const al = clamp(dist(p, piv) / span, 0, 1)
    m.anchor(piv, pivAxis).bind(stemFlex, stemPhase).flex(swingAmp, al, armPhase)
  }

  m.at()
  m.anchor(piv, pivAxis).bind(stemFlex, stemPhase)

  // 1. Tapered dark pedicel from B into the calyx socket (starts at radius 0 buried inside the stem -> 0 open edges).
  const pedR = Math.max(H * 0.0025, opts.neckR ?? r * (style === 'bead' ? 0.22 : 0.26))
  if (dist(B, cupP) > H * 0.004) {
    const pedPts = even(curve([B, lerp(B, cupP, 0.5), cupP], ctx.k(7, 4)), ctx.k(7, 4))
    const t0 = m.solid.length
    tube(m, pedPts, {
      keepRoot: true, sides: ctx.sides(style === 'bead' ? 6 : 8), cap: 'round',
      radius: t => pedR * Math.sqrt(smooth(0, 0.22, t)) * mix(0.85, 1.12, t),
      paint: (t, a, p) => {
        setAt(p)
        m.skin(0.24, 0.68, 0.22).ink(darkCol, 0.55 + 0.35 * t).glow(glowCol, smooth(0.65, 1, t) * 0.22 * lit)
      },
    })
    seal(m, t0)
  }

  // 2. Closed volcanic-glass calyx socket at cupP (watertight profile starting and ending at r = 0).
  const cupR = Math.max(pedR * 1.45, r * (style === 'bead' ? 0.34 : 0.42))
  const cupBase = mad(cupP, dir, -cupR * 0.35)
  const cupN = m.n
  m.at(frame(cupBase, dir), 1)
  m.anchor(piv, pivAxis).bind(stemFlex, stemPhase)
  turned(m, [0, 0, 0], UP, cupR, CUP_PROF, {
    sides: ctx.sides(style === 'bead' ? 7 : 10),
    section: a => 1 + 0.09 * Math.cos(a * (style === 'bead' ? 4 : 6)),
    paint: v => {
      const wp = mad(cupBase, dir, v * cupR)
      setAt(wp)
      m.skin(0.22, 0.78, 0.28).ink(darkCol, 0.45 + 0.4 * v).glow(glowCol, smooth(0.55, 1, v) * 0.35 * lit)
    },
  })
  m.at()
  m.anchor(piv, pivAxis).bind(stemFlex, stemPhase)

  // 3. Flared lower/rear chalice struts sweeping outward on the calyx side (-dir) of the hole so no
  // strut or collar ever rises in front of the black sphere, photon ring, or lensed upper/lower arcs.
  const clawCount = opts.claws ?? (style === 'bead' ? 3 : style === 'fruit' ? 4 : style === 'pod' ? 3 : style === 'cage' ? 3 : rng.int(4, 6))
  const dC = Math.max(r * 1.25, dot(sub(C, cupP), dir))
  const cradleY = style === 'cage'
    ? -Math.max(r * 1.48, dC - r * 0.1)
    : -Math.max(r * 1.52, dC + r * 0.04)
  const cradleCenter = mad(C, dir, cradleY)
  const ringR = r * (opts.ringScale ?? (style === 'cage' ? 0.94 : style === 'bead' ? 1.22 : style === 'fruit' ? 1.24 : style === 'pod' ? 1.24 : 1.38))
  const collarPts = []
  const cF = frame(cupP, dir)
  const clawBase = mad(cupP, dir, cupR * 0.15)
  const clawAz0 = rng.range(0, TAU)
  const hasRing = opts.ring ?? (style === 'head' || style === 'cage')
  const radAt = ang => ringR * (1 + 0.03 * Math.sin(ang * clawCount))
  const dip = style === 'cage' ? r * 0.02 : r * 0.1

  for (let i = 0; i < clawCount; i++) {
    const a = clawAz0 + i / clawCount * TAU
    const radial = add(mul(cF.x, Math.cos(a)), mul(cF.z, Math.sin(a)))
    const tang = add(mul(cF.x, -Math.sin(a) * spinSign), mul(cF.z, Math.cos(a) * spinSign))
    const aEnd = a + 0.24 * spinSign
    const endRad = add(mul(cF.x, Math.cos(aEnd)), mul(cF.z, Math.sin(aEnd)))
    const p0 = mad(clawBase, radial, cupR * 0.34)
    const p1 = add(mad(cradleCenter, dir, -dip), mul(radial, ringR * 0.44))
    const p2 = add(mad(cradleCenter, dir, -dip * 0.65), add(mul(radial, ringR * 0.78), mul(tang, r * 0.12)))
    const p3 = add(cradleCenter, add(mul(radial, ringR * 0.96), mul(tang, r * 0.2)))
    const p4 = hasRing
      ? add(cradleCenter, mul(endRad, radAt(aEnd) * 0.985))
      : add(mad(cradleCenter, dir, r * 0.07), add(mul(endRad, ringR * 1.04), mul(tang, r * 0.18)))
    const segs = ctx.k(style === 'bead' ? 8 : 12, 5)
    const pts = even(curve([p0, p1, p2, p3, p4], segs), segs)
    // Pick an actual point along the outer strut shaft in cF so petals and filaments root directly on the strut.
    const gripP = pts[Math.min(pts.length - 2, Math.round(pts.length * 0.72))]
    const gripRel = sub(gripP, C)
    const gripA = Math.atan2(dot(gripRel, cF.z), dot(gripRel, cF.x))
    const gripR = Math.hypot(dot(gripRel, cF.x), dot(gripRel, cF.z))
    const gripY = dot(gripRel, cF.y)
    collarPts.push({ p: gripP, a: gripA, rad: gripR, y: gripY, radial, tang })
    const clawR = Math.max(H * 0.0022, r * (style === 'bead' ? 0.072 : style === 'fruit' ? 0.078 : 0.09))
    const t0 = m.solid.length
    tube(m, pts, {
      keepRoot: true, sides: ctx.sides(style === 'bead' ? 5 : 6), cap: 'round',
      radius: t => clawR * Math.sqrt(smooth(0, 0.18, t)) * mix(1.05, hasRing ? 0.65 : 0.24, t ** 0.9),
      paint: (t, ang, p) => {
        setAt(p)
        const edgeGlow = smooth(0.42, 1, t) * (0.28 + 0.35 * smooth(0.6, 1, Math.cos(ang)))
        m.skin(0.25, 0.72, 0.3).ink(lerp(darkCol, midCol, t), 0.55 + 0.4 * t).glow(glowCol, edgeGlow * lit)
      },
    })
    seal(m, t0)
  }

  // Optional slender lower chalice collar ring linking the strut tips cleanly below the hole.
  let hostVert = cupN
  if (hasRing) {
    const ringSegs = ctx.k(style === 'cage' ? 22 : 28, 14)
    const loopPts = Array.from({ length: ringSegs }, (_, i) => {
      const a = i / ringSegs * TAU, rad = radAt(a)
      return add(cradleCenter, add(mul(cF.x, Math.cos(a) * rad), mul(cF.z, Math.sin(a) * rad)))
    })
    const ringThick = Math.max(H * 0.002, r * 0.064)
    const rb = closedTube(m, loopPts, {
      keepRoot: true, sides: ctx.sides(6), flat: 0.65,
      radius: t => ringThick * (0.82 + 0.28 * Math.abs(Math.sin(t * TAU * clawCount * 0.5))),
      paint: (t, ang, p) => {
        setAt(p)
        const inner = smooth(0.3, 1, -Math.cos(ang))
        m.skin(0.22, 0.82, 0.35).ink(darkCol, 0.65).glow(glowCol, (0.25 + 0.65 * inner) * lit)
      },
    })
    if (rb >= 0) hostVert = rb
  }

  // 4. Thin veined accretion petals sweeping out along logarithmic spirals from the lower chalice rim.
  const petalCount = opts.petals ?? (style === 'head' ? ctx.count(10) : style === 'fruit' ? ctx.count(5) : style === 'bead' ? ctx.count(4) : style === 'cage' ? ctx.count(6) : ctx.count(4))
  const pLen = r * (style === 'head' ? mix(0.88, 1.16, clamp(discOut / 4.5)) : style === 'fruit' ? 0.68 : style === 'bead' ? 0.5 : style === 'cage' ? 0.36 : 0.56)
  const pWidth = r * (style === 'head' ? 0.22 : style === 'fruit' ? 0.16 : style === 'bead' ? 0.14 : style === 'cage' ? 0.12 : 0.15)
  const swirlTurn = (style === 'head' ? 1.35 : 0.95) * spinSign
  const pCols = ctx.k(5, 2), pRows = ctx.k(style === 'head' ? 11 : 7, 4)

  for (let i = 0; i < petalCount; i++) {
    const anchor = hasRing ? null : collarPts[i % collarPts.length]
    const a0 = anchor ? anchor.a : clawAz0 + (i / petalCount) * TAU + rng.range(-0.1, 0.1)
    // Seat ringed petals at 0.985 * radAt so v = 0 pierces the polygonal collar chord solidly even at low detail.
    const startR = anchor ? anchor.rad : radAt(a0) * 0.985
    const startY = anchor ? anchor.y : cradleY
    const lenScale = rng.range(0.82, 1.14), wScale = rng.range(0.84, 1.16)
    const extraTurn = anchor && i >= collarPts.length ? 0.22 * spinSign : 0
    const dropTilt = style === 'cage'
      ? rng.range(0.02, 0.08) * r
      : (style === 'bead' || style === 'pod')
        ? rng.range(-0.14, -0.04) * r
        : rng.range(-0.26, -0.1) * r
    const at = (s, v) => {
      // Spiral outward from the lower collar/strut anchor in cF, staying cleanly beneath the hole and lower lensed arc.
      const rad = startR + v * pLen * lenScale
      const ang = a0 + v * (swirlTurn + extraTurn) * (0.8 + 0.4 * v)
      const w = pWidth * wScale * Math.sin(Math.PI * Math.min(1, v * 0.95)) ** 0.75 * (1 - v * 0.22)
      const ca = Math.cos(ang), sa = Math.sin(ang)
      const rx = ca * rad - sa * s * w * 0.35
      const rz = sa * rad + ca * s * w * 0.35
      const ry = startY + dropTilt * v + s * w * 0.24 * Math.sin(v * Math.PI)
      return add(C, add(add(mul(cF.x, rx), mul(cF.z, rz)), mul(cF.y, ry)))
    }
    surface(m, pCols, pRows, (u, v) => at((u - 0.5) * 2, v), {
      thin: true, paint: (u, v, p) => {
        setAt(p)
        const x = Math.abs(u - 0.5) * 2
        const innerEdge = smooth(0.4, 0, u) * (1 - v * 0.55)
        const midVein = (1 - smooth(0, 0.2, x)) * (1 - v * 0.4)
        const glowAmt = clamp(innerEdge * 0.85 + midVein * 0.55 + (1 - v) * 0.35, 0, 1)
        m.skin(0.62, 0.55, 0.26).ink(lerp(darkCol, petalCol, v * 0.75 + x * 0.25), 0.65 + 0.35 * v)
          .glow(glowCol, glowAmt * (0.55 + 0.4 * lit))
      },
    })
  }

  // 5. Filament-tethered spiral debris drops (zero floating pieces: every drop rides a slender lit filament from the collar).
  const debrisCount = opts.debris ?? (style === 'head' ? ctx.count(6) : style === 'fruit' ? ctx.count(2) : style === 'bead' ? 0 : ctx.count(2))
  for (let i = 0; i < debrisCount; i++) {
    const anchor = hasRing ? null : collarPts[i % collarPts.length]
    const a0 = anchor ? anchor.a : clawAz0 + (i + 0.5) / Math.max(1, debrisCount) * TAU
    const startR = anchor ? anchor.rad : radAt(a0) * 0.985
    const startY = anchor ? anchor.y : cradleY
    const maxOut = style === 'head' ? Math.min(1.08, Math.max(0.62, discOut - 2.1)) : style === 'cage' ? 0.24 : 0.56
    const outR = startR + r * rng.range(style === 'cage' ? 0.14 : 0.34, maxOut)
    const sweep = rng.range(0.6, 1.15) * spinSign
    const elev = style === 'cage' ? startY + rng.range(0.02, 0.08) * r : startY + rng.range(-0.22, -0.04) * r
    const fSegs = ctx.k(7, 4)
    const fPts = Array.from({ length: fSegs + 1 }, (_, k) => {
      const t = k / fSegs
      const rad = mix(startR, outR, t ** 0.85)
      const ang = a0 + sweep * t
      return add(C, add(add(mul(cF.x, Math.cos(ang) * rad), mul(cF.z, Math.sin(ang) * rad)), mul(cF.y, mix(startY, elev, t))))
    })
    const filR = Math.max(H * 0.0014, r * 0.022)
    const t0 = m.solid.length
    tube(m, fPts, {
      keepRoot: true, sides: 4, cap: 'point',
      radius: t => filR * Math.sqrt(smooth(0, 0.2, t)) * mix(1, 0.45, t),
      paint: (t, a, p) => {
        setAt(p)
        m.skin(0.4, 0.6, 0.2).ink(darkCol, 0.7).glow(glowCol, (0.35 + 0.55 * t) * lit)
      },
    })
    seal(m, t0)
    const tipP = fPts[fPts.length - 1], tipDir = norm(sub(tipP, fPts[fPts.length - 2]))
    const dropR = Math.max(H * 0.003, r * rng.range(0.055, 0.095))
    m.at(frame(mad(tipP, tipDir, -dropR * 0.4), tipDir), 1)
    m.anchor(piv, pivAxis).bind(stemFlex, stemPhase)
    turned(m, [0, 0, 0], UP, dropR, DROP_PROF, {
      sides: ctx.sides(6),
      paint: v => {
        setAt(tipP)
        m.skin(0.3, 0.85, 0.4).ink(darkCol, 0.75).glow(glowCol, (0.55 + 0.45 * v) * lit)
      },
    })
    m.at()
    m.anchor(piv, pivAxis).bind(stemFlex, stemPhase)
  }

  // 6. Subtle outer dark sepals flaring back beneath the chalice cup (frames the join like a real blossom).
  const sepalCount = opts.sepals ?? (style === 'bead' ? 3 : style === 'head' ? 6 : 4)
  const sepLen = cupR * (style === 'cage' ? 1.15 : style === 'bead' ? 1.45 : 1.8), sepW = cupR * 0.38
  for (let i = 0; i < sepalCount; i++) {
    const a = clawAz0 + (i + 0.5) / sepalCount * TAU
    const ca = Math.cos(a), sa = Math.sin(a)
    const at = (s, v) => {
      const w = sepW * Math.sin(Math.PI * Math.min(1, v * 0.94)) ** 0.72 * (1 - v * 0.22)
      const rad = cupR * 0.32 + v * sepLen * 0.94
      const yy = style === 'cage'
        ? cupR * 0.08 + v * sepLen * 0.16 - v * v * sepLen * 0.06
        : cupR * 0.04 - v * sepLen * 0.12 - v * v * sepLen * 0.26
      const lx = ca * rad - sa * s * w, lz = sa * rad + ca * s * w
      return add(cupP, add(add(mul(cF.x, lx), mul(cF.z, lz)), mul(cF.y, yy)))
    }
    surface(m, ctx.k(3, 2), ctx.k(6, 3), (u, v) => at((u - 0.5) * 2, v), {
      thin: true, paint: (u, v, p) => {
        setAt(p)
        const edge = Math.abs(u - 0.5) * 2
        m.skin(0.38, 0.55, 0.18).ink(lerp(darkCol, midCol, v), 0.55 + 0.4 * v).glow(glowCol, smooth(0.75, 1, edge) * 0.35 * lit)
      },
    })
  }

  m.at()
  if (style !== 'pod' && m.n > orgFrom) m.markRole(orgFrom, ROLE.FLOWER)

  recordLens(ctx, {
    p: C, r, axis: discAxis, heat, spin: spinRate, tint, discOut, seed,
    host: hostVert, along: clamp(dist(C, piv) / span, 0, 1),
  })
  return { center: C, r, axis: discAxis, host: hostVert }
}

// Register as a stock tip organ so any family or genome with tip: 'singularity' carries real mini black holes.
ORGANS.singularity = (ctx, m, f, R) => {
  const { rng, g, height: H } = ctx
  const sz = clamp(g.holeSize ?? 1, 0.4, 2)
  const r = clamp(R * 0.32 * sz, H * 0.02, H * 0.13)
  singularityOrgan(ctx, m, f, R, {
    style: 'head', r,
    heat: clamp((g.discHeat ?? 0.55) + rng.range(-0.12, 0.12)),
    spin: (g.discSpin ?? 1) * (rng.chance(0.25) ? -1 : 1),
    tilt: clamp((g.discTilt ?? 0.35) + rng.range(-0.25, 0.25), -1.2, 1.2),
  })
}

// ---- Cross-family sprouting: when any stock/custom family dials up holeCount > 0, sprout mini black-hole pods cleanly.

function pickSpots(m, H) {
  const lists = [m.solid, m.veil], T = (m.solid.length + m.veil.length) / 3
  const tri = new Uint32Array(T * 3), area = new Float64Array(T), tier = new Uint8Array(T), isVeil = new Uint8Array(T), cdf = new Float64Array(T)
  const P = m.posA, R = m.rootA, long = (H * 0.22) ** 2, sums = [0, 0, 0]
  let t = 0
  lists.forEach((L, k) => {
    for (let a = 0; a < L.length; a += 3, t++) {
      const i0 = L[a], i1 = L[a + 1], i2 = L[a + 2]
      const A = i0 * 3, B = i1 * 3, C = i2 * 3
      const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2]
      const vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2]
      const sliver = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2) > long
      const midY = (P[A + 1] + P[B + 1] + P[C + 1]) / 3
      tri[t * 3] = i0; tri[t * 3 + 1] = i1; tri[t * 3 + 2] = i2; isVeil[t] = k
      if (sliver || midY < H * 0.22) continue
      const w = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * 0.5
      // Prefer sturdy upper stems (part === 0, pivot above ground) over loose parts and thin veils/leaves.
      const stem = k === 0 && !R[i0 * 7 + 6] && !R[i1 * 7 + 6] && !R[i2 * 7 + 6]
        && R[i0 * 7 + 1] > H * 0.02 && R[i1 * 7 + 1] > H * 0.02 && R[i2 * 7 + 1] > H * 0.02
      const tr = stem ? 0 : k === 0 ? 1 : 2
      area[t] = w; tier[t] = tr; sums[tr] += w
    }
  })
  const maxTier = sums[0] > 0 && sums[0] >= sums[1] * 0.08 ? 0 : (sums[0] + sums[1]) > 0 ? 1 : 2
  let sum = 0
  for (let i = 0; i < T; i++) cdf[i] = sum += (tier[i] <= maxTier ? area[i] : 0)
  return { T, tri, isVeil, cdf, sum }
}

function stickTo(m, hostV, hostAlong, from, root7 = null, bind4 = null) {
  const R = m.rootA, B = m.bindA, S = m.skinA
  for (let i = from; i < m.n; i++) {
    for (let k = 0; k < 7; k++) R[i * 7 + k] = root7 ? root7[k] : R[hostV * 7 + k]
    for (let k = 0; k < 4; k++) B[i * 4 + k] = bind4 ? bind4[k] : B[hostV * 4 + k]
    S[i * 4 + 3] = hostAlong
  }
}

/**
 * Add mini black-hole pods to any plant whose genome asks for holeCount >= 1 and did not already build its own.
 * Each pod inherits the pivot, sway and ride of the host vertex it grows from so nothing floats or tears.
 */
export function sproutSingularities(ctx, m) {
  if (ctx.lenses?.length) return
  const count = Math.round(clamp(ctx.g.holeCount ?? 0, 0, 12))
  if (count < 1 || m.n < 12 || m.triangles > 105000) return
  const H = ctx.height, rng = ctx.fork('sprout-holes').rng, sf = pickSpots(m, H)
  if (!(sf.sum > 0)) return

  const sizeScale = clamp(ctx.g.holeSize ?? 1, 0.4, 2)
  const baseR = clamp(H * 0.048 * sizeScale / Math.max(1, Math.sqrt(count) * 0.48), H * 0.022, H * 0.11)
  const placed = [], P = m.posA, N = m.norA, R0 = m.rootA, B0 = m.bindA, S = m.skinA, initN = m.n
  const step = Math.max(1, Math.floor(initN / 900)), tries = count * 36
  const samePivot = (i, j) => { for (let k = 0; k < 7; k++) if (R0[i * 7 + k] !== R0[j * 7 + k]) return false; return true }

  for (let attempt = 0; attempt < tries && placed.length < count && m.triangles < 110000; attempt++) {
    const u = (rng.next() || 1e-9) * sf.sum; let lo = 0, hi = sf.T - 1
    while (lo < hi) { const mid = (lo + hi) >> 1; if (sf.cdf[mid] < u) lo = mid + 1; else hi = mid }
    const a = sf.tri[lo * 3], b = sf.tri[lo * 3 + 1], c = sf.tri[lo * 3 + 2]
    const r1 = Math.sqrt(rng.next()), r2 = rng.next(), w = [1 - r1, r1 * (1 - r2), r1 * r2]
    const p = [0, 1, 2].map(k => P[a * 3 + k] * w[0] + P[b * 3 + k] * w[1] + P[c * 3 + k] * w[2])
    const rawN = [0, 1, 2].map(k => N[a * 3 + k] * w[0] + N[b * 3 + k] * w[1] + N[c * 3 + k] * w[2])
    let n = len(rawN) > 1e-6 ? norm(rawN) : UP
    if (sf.isVeil[lo] && dot(n, [p[0], 0.35, p[2]]) < 0) n = mul(n, -1)

    // Pick the closest triangle corner as hostV so stretched tube segments stay anchored to the right ring.
    const d2 = i => (P[i * 3] - p[0]) ** 2 + (P[i * 3 + 1] - p[1]) ** 2 + (P[i * 3 + 2] - p[2]) ** 2
    const da = d2(a), db = d2(b), dc = d2(c)
    const hostV = da <= db ? (da <= dc ? a : c) : (db <= dc ? b : c)
    const hostPart = R0[hostV * 7 + 6] !== 0

    // On hollow solid stems (e.g. lattice trunks), only sprout from the outer wall, never into the cavity.
    if (!sf.isVeil[lo] && !hostPart) {
      const rx = p[0] - R0[hostV * 7], ry = p[1] - R0[hostV * 7 + 1], rz = p[2] - R0[hostV * 7 + 2]
      const rLen = Math.hypot(rx, ry, rz)
      if (rLen > H * 0.004 && (rx * n[0] + ry * n[1] + rz * n[2]) < rLen * 0.05) continue
    }

    const dir = norm(add(mul(n, 0.88), [0, 0.32, 0]))
    const fit = attempt < tries * 0.5 ? 1 : attempt < tries * 0.8 ? 0.78 : 0.62
    const r = Math.max(H * 0.018, baseR * fit * rng.range(0.76, 1.24))
    const estC = mad(p, dir, r * 2.08)
    if (estC[1] < r * 2.2) continue
    if (placed.some(q => dist(q.c, estC) < (q.r + r) * 2.8)) continue

    // Keep the hole sphere clear of all tissue, and the chalice clear of other pivots or branches ahead of p.
    let blocked = false
    const cradleC = mad(p, dir, r * 0.56)
    const holeClearSq = (r * 1.45) ** 2
    const partClearSq = (r * 1.65) ** 2
    const stemAheadSq = (r * 1.25) ** 2
    const aheadCut = r * 0.35
    for (let i = 0; i < initN; i += step) {
      if (samePivot(i, hostV)) continue
      const qx = P[i * 3], qy = P[i * 3 + 1], qz = P[i * 3 + 2]
      const dx = qx - estC[0], dy = qy - estC[1], dz = qz - estC[2]
      if (dx * dx + dy * dy + dz * dz < holeClearSq) { blocked = true; break }
      const cx = qx - cradleC[0], cy = qy - cradleC[1], cz = qz - cradleC[2]
      const c2 = cx * cx + cy * cy + cz * cz
      const qPart = R0[i * 7 + 6] !== 0
      if (hostPart || qPart) {
        if (c2 < partClearSq) { blocked = true; break }
      } else if (c2 < stemAheadSq) {
        const ahead = (qx - p[0]) * dir[0] + (qy - p[1]) * dir[1] + (qz - p[2]) * dir[2]
        if (ahead > aheadCut) { blocked = true; break }
      }
    }
    if (blocked) continue

    // On a continuous stem triangle, interpolate the stem axis and flex at p so the pod swells purely radially with it.
    let root7 = null, bind4 = null, hostAlong = S[hostV * 4 + 3]
    const sameStem = !R0[a * 7 + 6] && !R0[b * 7 + 6] && !R0[c * 7 + 6]
      && !B0[a * 4 + 2] && !B0[b * 4 + 2] && !B0[c * 4 + 2]
      && Math.abs(B0[a * 4 + 1] - B0[b * 4 + 1]) < 0.01 && Math.abs(B0[a * 4 + 1] - B0[c * 4 + 1]) < 0.01
      && Math.hypot(R0[a * 7] - R0[b * 7], R0[a * 7 + 1] - R0[b * 7 + 1], R0[a * 7 + 2] - R0[b * 7 + 2]) < H * 0.14
      && Math.hypot(R0[a * 7] - R0[c * 7], R0[a * 7 + 1] - R0[c * 7 + 1], R0[a * 7 + 2] - R0[c * 7 + 2]) < H * 0.14
    if (sameStem) {
      root7 = [
        R0[a * 7] * w[0] + R0[b * 7] * w[1] + R0[c * 7] * w[2],
        R0[a * 7 + 1] * w[0] + R0[b * 7 + 1] * w[1] + R0[c * 7 + 1] * w[2],
        R0[a * 7 + 2] * w[0] + R0[b * 7 + 2] * w[1] + R0[c * 7 + 2] * w[2],
        0, 1, 0, 0,
      ]
      bind4 = [
        B0[a * 4] * w[0] + B0[b * 4] * w[1] + B0[c * 4] * w[2],
        B0[hostV * 4 + 1],
        0,
        0,
      ]
      hostAlong = S[a * 4 + 3] * w[0] + S[b * 4 + 3] * w[1] + S[c * 4 + 3] * w[2]
    }
    const from = m.n
    const multiHue = count >= 4 && rng.chance(0.55)
    const tint = multiHue ? rng.pick(HOLE_TINTS) : [1, 1, 1]
    const out = singularityOrgan(ctx.fork('sh' + placed.length), m, frame(p, dir), r / 0.34, {
      style: 'pod', r, base: p, dir, neckLen: r * 0.62, debris: 0,
      heat: clamp((ctx.g.discHeat ?? 0.55) + rng.range(-0.22, 0.22)),
      spin: (ctx.g.discSpin ?? 1) * (rng.chance(0.35) ? -1 : 1),
      tilt: clamp((ctx.g.discTilt ?? 0.35) + rng.range(-0.45, 0.45), -1.2, 1.2),
      tint, discOut: rng.range(2.5, 3.2),
    })
    stickTo(m, hostV, hostAlong, from, root7, bind4)
    // Point the recorded lens at the re-stuck host vertex so its motion matches the host surface identically.
    const last = ctx.lenses[ctx.lenses.length - 1]
    last.host = from
    last.along = hostAlong
    last.anchor = p
    last.anchorAlong = hostAlong
    placed.push({ c: out.center, r })
  }
}
