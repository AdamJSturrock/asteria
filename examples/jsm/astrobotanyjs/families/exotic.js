// Families of team exotic: exact, impossible geometry grown as living, glowing plants.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU, toWorld } from '../core/math.js'
import { noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arm } from '../parts/arms.js'
import { leaf, leafShape } from '../parts/leaves.js'
import { bough, ride } from '../parts/ride.js'
import { calyx, clasp, even, evTorus, foot, holeHead, hyperBlade, kleinCloud, kleinPod, knotVine, mobiusCloud, mobiusStrip, penroseRhombs, penroseTile, seal, spiroCloud, spiroHead, stemmed, toLocal, torusCloud, torusKnotPts } from '../parts/exotic.js'

const UP = [0, 1, 0]

/**
 * Curved organic stem with flared foot, flutes and optional darkening. A stem, not a part: each ring swells about its own
 * centre and bends with the plant, so it never stretches like a beating head. inside: how far the start is buried in the
 * stem it branches from; it grows out of a point there, so no open end shows.
 */
function stalk(ctx, m, pts, r0, r1, { f0 = 0, f1 = 0.45, ph = 0, dark = 1, ribs = 7, glow = 0.15, flare = 0.85, sides = 12, inside = 0 } = {}) {
  const { pal, lit } = ctx, P = even(pts, Math.max(8, pts.length - 1)), fs = frames(P), N = P.length - 1, t0 = inside / (fs.length_ || 1), tri = m.solid.length
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap: 'round',
    radius: t => Math.max(ctx.height * 0.002, mix(r0, r1, t ** 0.85) * (1 + flare * Math.exp(-t * 14))) * (inside ? Math.sqrt(smooth(0, t0, t)) : 1),
    section: ribs ? a => 1 - 0.1 * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined,
    paint: (t, a, p) => {
      const f = mix(f0, f1, t), c = pal.stemAt(clamp(0.08 + t * 0.65)).map(x => x * dark)
      m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(f, ph).flex(0).skin(0.32, 0.55).ink(ctx.mark(c, p, t), ctx.ground(p)).glow(pal.glow, smooth(0.65, 1, t) * glow * lit)
    },
  })
  seal(m, tri) // the foot, seen from below
}

/** Stock roots held as ground: each point grows up out of, and swells about, the earth under it, in order out from the foot.
 *  Built as parts they stretch from their own starts when the plant beats and tear from the buds at their forks. */
function roots(ctx, m, sk) {
  const from = m.n, t0 = m.solid.length; stock.roots(ctx, m, sk); seal(m, t0)
  for (let i = from; i < m.n; i++) {
    const j = i * 7; m.rootA.set([m.posA[i * 3], 0, m.posA[i * 3 + 2], 0, 1, 0, 0], j)
    m.bindA[i * 4] = m.skinA[i * 4 + 3] * 0.25; m.bindA[i * 4 + 2] = 0
  }
}

/** Narrow basal strap leaves round a stem foot. Stems round their midribs: they wave and swell but never beat through the stalk. */
function straps(ctx, m, base, n, L, w, ph0 = 0) {
  const { rng, pal, lit } = ctx
  m.at().bind(0, ph0)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.25, 0.25), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    const l = L * rng.range(0.7, 1.15), arch = rng.range(0.35, 0.8), ph = (ph0 + a / TAU) % 1
    const at = (s, v) => {
      const bw = w * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.94)) ** 0.7
      const r = v * l * (0.65 + 0.35 * arch), y = Math.max(0.003, Math.sin(v * Math.PI * 0.78) * l * (0.75 - 0.35 * arch) + Math.abs(s) * bw * 0.35)
      return [base[0] + out[0] * r + side[0] * s * bw, base[1] + y, base[2] + out[2] * r + side[2] * s * bw]
    }
    surface(m, ctx.k(4, 2), ctx.k(10, 5), (u, v) => at((u - 0.5) * 2, v), {
      thin: true, paint: (u, v, p) => {
        const edge = Math.abs(u - 0.5) * 2
        m.root(at(0, v), UP, false).flex(l * 0.14, v, ph).skin(0.65, 0.55).ink(ctx.mark(pal.leafAt(clamp(0.12 + v * 0.72)), p, v), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.84, 1, edge) * 0.35 * lit)
      },
    })
  }
  m.at()
}

// 1. HOLEBLOOMS (blackhole)
defineFamily({
  id: 'blackhole', poster: 101, name: 'Holeblooms', habitat: 'between',
  echo: 'nothing: a flower built round an event horizon',
  about: 'A flower whose heart is a perfect black sphere that reflects nothing, ringed by a thin blazing photon ring and a flat accretion disc of spiralling petals. Light runs inward along every petal while tiny seed-moons orbit it.',
  height: [0.8, 5], skins: { plain: 4, marbled: 2, spotted: 1 }, roots: { web: 3, sprawl: 1, loops: 1 },
  nouns: ['horizon', 'singularity', 'well', 'eclipse', 'maw', 'void'],
  genes: {
    girth: [0.014, 0.028], tipSize: [0.85, 1.25], curl: [0.2, 1.1],
    petals: [10, 22, 16, 'Accretion petals', 'tips'], swirl: [2.2, 5.2, 3.6, 'Spiral wind', 'tips'],
    moons: [4, 9, 6, 'Orbiting moons', 'tips'],
    run: [0.7, 1], dots: [0.35, 0.85], ring: [0.3, 0.8], signal: [-1.15, -0.45], train: [2.5, 5], sharp: [0.45, 0.85],
    veins: [0, 0], beat: [0.05, 0.2], breath: [0, 0.2], restless: [0.3, 0.9], wave: [0.2, 0.6], tempo: [0.15, 0.4],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ tilted: 3, twin: 2, cradle: 2.5, spindle: 2 }))
    const o = ctx.once('hole', r => ({
      horizon: r.range(0.26, 0.35), swirl: g.swirl, arms: r.int(3, 7), petals: Math.round(g.petals),
      curl: g.curl, debris: r.int(26, 48), moons: Math.round(g.moons), sepals: r.int(5, 8), jets: plan === 'spindle' || r.chance(0.2),
    }))
    const r0 = clamp(H * g.girth, H * 0.01, H * 0.045), a0 = rng.range(-0.6, 1.4), sz = clamp(g.tipSize, 0.7, 1.35)
    roots(ctx, m, foot(r0 * 1.6))

    const face = (c, az, tilt) => {
      const y = norm([Math.sin(az) * Math.sin(tilt), Math.cos(tilt), Math.cos(az) * Math.sin(tilt)])
      const x = norm(cross(UP, y)), z = cross(x, y)
      return { o: c, x, y, z }
    }

    // Every stalk runs into the bottom of its horizon along the bloom's axis, where the whole bloom pivots.
    const under = (f, R) => mad(f.o, f.y, -R * o.horizon)
    if (plan === 'cradle') {
      // Dark claws spread wide on the ground and gather under the hole into one neck.
      const R = H * 0.38 * sz, c = [0, Math.max(R * 1.15, H * 0.56), 0], f = face(c, a0, rng.range(0.68, 1.02)), B = under(f, R)
      const claws = rng.int(3, 5), footR = R * rng.range(0.55, 0.75), neckP = mad(B, f.y, -R * 0.3)
      for (let i = 0; i < claws; i++) {
        const a = a0 + i / claws * TAU + rng.range(-0.15, 0.15), out = [Math.cos(a), 0, Math.sin(a)], fP = [B[0] + out[0] * footR, 0, B[2] + out[2] * footR]
        const pts = curve([fP, [fP[0] + out[0] * footR * 0.3, neckP[1] * 0.45, fP[2] + out[2] * footR * 0.3], [mix(fP[0], neckP[0], 0.55), neckP[1] * 0.88, mix(fP[2], neckP[2], 0.55)], mad(neckP, out, R * 0.03), B], ctx.k(24, 10))
        stalk(ctx, m, pts, r0 * 0.9, r0 * 0.3, { f0: 0, f1: 0.28, ph: 0.2, dark: 0.38, glow: 0.35 })
      }
      m.bind(0.28, 0.2); holeHead(ctx.fork('h0'), m, f, R, { ...o, neck: r0 * 0.7 })
    } else if (plan === 'twin') {
      const R1 = H * 0.28 * sz, R2 = R1 * rng.range(0.55, 0.68)
      const c1 = [Math.cos(a0) * H * 0.19, Math.max(R1 * 1.2, H * 0.68), Math.sin(a0) * H * 0.19]
      const c2 = [-Math.cos(a0) * H * 0.28, Math.max(R2 * 1.3, H * 0.44), -Math.sin(a0) * H * 0.28]
      const f1 = face(c1, a0 + 0.3, rng.range(0.62, 0.98)), f2 = face(c2, a0 - 0.5, rng.range(0.55, 0.95))
      const forkP = [0, H * 0.24, 0], B1 = under(f1, R1), B2 = under(f2, R2)
      stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.12, 0], forkP], ctx.k(12, 6)), r0 * 1.25, r0 * 0.95, { f0: 0, f1: 0.12, ph: 0.1, dark: 0.45 })
      stalk(ctx, m, curve([forkP, lerp(forkP, B1, 0.52), mad(B1, f1.y, -R1 * 0.4), B1], ctx.k(18, 8)), r0 * 0.88, r0 * 0.42, { f0: 0.12, f1: 0.36, ph: 0.2, dark: 0.42, flare: 0.1, inside: r0 * 1.1 })
      stalk(ctx, m, curve([forkP, add(lerp(forkP, B2, 0.5), [0, -H * 0.04, 0]), mad(B2, f2.y, -R2 * 0.4), B2], ctx.k(16, 8)), r0 * 0.72, r0 * 0.32, { f0: 0.12, f1: 0.28, ph: 0.6, dark: 0.42, flare: 0.1, inside: r0 * 1.1 })
      m.bind(0.36, 0.2); holeHead(ctx.fork('h1'), m, f1, R1, { ...o, jets: false, neck: r0 * 0.42 })
      // The smaller companion streams light towards the primary.
      m.bind(0.28, 0.6); holeHead(ctx.fork('h2'), m, f2, R2, { ...o, petals: Math.max(8, Math.round(o.petals * 0.7)), debris: 18, moons: 3, jets: false, neck: r0 * 0.32, toward: c1 })
    } else {
      const R = H * (plan === 'spindle' ? 0.34 : 0.38) * sz, tilt = plan === 'spindle' ? rng.range(0.75, 1.08) : rng.range(0.58, 0.96)
      const c = [Math.cos(a0) * H * 0.08, Math.max(R * 1.15, H * 0.64), Math.sin(a0) * H * 0.08], f = face(c, a0 + 0.2, tilt), B = under(f, R)
      const pts = curve([[0, 0, 0], [B[0] * 0.15, B[1] * 0.3, B[2] * 0.15], [B[0] * 0.6 - f.y[0] * H * 0.08, B[1] * 0.62, B[2] * 0.6 - f.y[2] * H * 0.08], mad(B, f.y, -R * 0.42), B], ctx.k(26, 12))
      // A spindle's stalk is lit towards the top: it stands in for the lower jet.
      stalk(ctx, m, pts, r0 * 1.15, r0 * 0.45, { f0: 0, f1: 0.32, ph: 0.2, dark: 0.42, glow: plan === 'spindle' ? 0.75 : 0.3 })
      straps(ctx, m, [0, 0, 0], rng.int(4, 7), H * rng.range(0.18, 0.28), H * 0.025, 0.1)
      m.bind(0.32, 0.2); holeHead(ctx.fork('h0'), m, f, R, { ...o, neck: r0 * 0.45 })
    }
    m.at()
  },
})

// 2. MOEBIUSLEAVES (mobius)
defineFamily({
  id: 'mobius', poster: 102, name: 'Moebiusleaves', habitat: 'meadow',
  echo: 'ribbon grasses and hart’s-tongue fern',
  about: 'Leaves and ribbons grown as one-sided strips with a half twist, so the lit edge runs continuously round both faces. Whole plants are woven from linked loops.',
  height: [0.35, 2.2], skins: { plain: 4, banded: 2, mottled: 1 }, roots: { web: 2, none: 2 },
  nouns: ['ribbon', 'loop', 'twist', 'band', 'strip', 'belt'],
  genes: {
    arms: [4, 10, 7, 'Strips', 'shape'], spread: [0.3, 1], width: [0.14, 0.28, 0.2, 'Strip width', 'shape'],
    run: [0.6, 1], dots: [0.25, 0.75], ring: [0.2, 0.6], signal: [0.25, 0.65], train: [1.5, 4], sharp: [0.35, 0.8],
    restless: [0.25, 0.8], wave: [0.3, 0.8], breath: [0.1, 0.4], beat: [0, 0.25], shy: [0.1, 0.7],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ rosette: 3, chain: 3, wreath: 2.2, spiral: 2.2 }))
    const so = ctx.once('strip', r => ({
      twists: r.weighted({ 1: 4, 3: 1 }), veins: r.int(10, 18), beads: r.chance(0.45) ? r.int(6, 12) : 0, wave: r.range(0.06, 0.15),
    }))
    const W = clamp(g.width, 0.11, 0.3), a0 = rng.range(0, TAU), n = clamp(Math.round(g.arms), 3, 11)
    roots(ctx, m, foot(H * 0.08))

    if (plan === 'chain') {
      // A standing chain of Möbius links, each threaded through the one below and lowered onto it until the two touch, so
      // the chain stands on itself. It moves as one body from its foot, every point by its height, so links never part.
      const links = clamp(Math.round(n * 0.55), 3, 5), baseR = H / (1.8 + links * 0.92), bendA = rng.range(0, TAU), Wl = W * 0.85
      const rs = Array.from({ length: links }, (_, i) => baseR * mix(1.05, 0.68, i / Math.max(1, links - 1)))
      const lo = { ...so, wide: 0.72, tall: 1.0, pinch: 0.12, anchor: 'center' }, rim = r => Math.max(0.012, Wl * 0.085) * r
      const at = (i, y) => { const ang = a0 + i * Math.PI * 0.5 + Math.sin(i * 2.3 + a0) * 0.14, drift = Math.sin(i * 0.9) * H * 0.04, x = [Math.cos(ang), 0, Math.sin(ang)]; return { o: [Math.cos(bendA) * drift, y, Math.sin(bendA) * drift], x, y: UP, z: cross(x, UP) } }
      const near = (A, B) => { let d = 1e9, at = null; for (const p of A) for (const q of B) { const e = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (e < d) { d = e; at = lerp(p, q, 0.5) } } return [Math.sqrt(d), at] }
      const fs = [], first = at(0, 0), low = Math.min(...mobiusCloud(first, rs[0], Wl, lo, 64).map(p => p[1])), hold = []
      fs.push(at(0, -low - H * 0.004))
      for (let i = 1; i < links; i++) {
        const prev = mobiusCloud(fs[i - 1], rs[i - 1], Wl, lo, 128).filter(p => p[1] > fs[i - 1].o[1]), span = rs[i - 1] + rs[i], touch = (rim(rs[i - 1]) + rim(rs[i])) * 0.8
        let f = at(i, fs[i - 1].o[1] + span * 0.9), c0 = mad(fs[i - 1].o, UP, rs[i - 1])
        for (let k = 0; k <= 60; k++) { const g = at(i, fs[i - 1].o[1] + span * (0.55 + k * 0.01)), [d, c] = near(prev, mobiusCloud(g, rs[i], Wl, lo, 128).filter(p => p[1] < g.o[1])); if (d < touch) { f = g; c0 = c; break } }
        fs.push(f); hold.push(c0)
      }
      // The bottom link is the chain's root: a stem standing in its calyx. The links above beat as one body about the point
      // where the first of them rests on it, and everything swings by its height.
      const top = fs.at(-1).o[1] + rs.at(-1), sway = p => [H * 0.08, clamp(p[1] / top), 0.2]
      calyx(ctx, m, frame([0, 0, 0], UP), baseR * 0.52, { n: 5, len: 0.72, width: 0.28, flare: 0.65, dark: 0.7, glow: 0.25, stem: true })
      ride(m, sway, () => { m.bind(0.03, 0.2); mobiusStrip(ctx.fork('m0'), m, fs[0], rs[0], Wl, { ...lo, phase: 0.2, sway: 0, tone: 0.22, stem: true }) })
      ride(m, p => [...sway(p), hold[0]], () => {
        fs.slice(1).forEach((f, i) => { m.bind(clamp(f.o[1] / H) * 0.3, 0.2); mobiusStrip(ctx.fork('m' + (i + 1)), m, f, rs[i + 1], Wl, { ...lo, phase: 0.2, sway: 0, tone: 0.34 + i * 0.12 }) })
      })
    } else if (plan === 'wreath') {
      // A globe of Möbius meridians on a stalk: every band springs from the stalk top and they cross again at a lit bud above.
      const lean = rng.range(0, 0.22), axis = norm([Math.cos(a0) * lean, 1, Math.sin(a0) * lean]), R = H * 0.24
      const top = [Math.cos(a0) * H * 0.04, H * 0.5, Math.sin(a0) * H * 0.04], pole = mad(top, axis, R * 2)
      stalk(ctx, m, curve([[0, 0, 0], [top[0] * 0.4, top[1] * 0.5, top[2] * 0.4], mad(top, axis, -H * 0.06), top], ctx.k(16, 8)), H * 0.022, H * 0.014, { f0: 0, f1: 0.35, ph: 0.15, dark: 0.75, glow: 0.3 })
      const k = clamp(Math.round(n * 0.55), 3, 5)
      ride(m, p => [H * 0.07, clamp(dist(p, top) / (R * 2.2)), 0.2, top], () => {
        calyx(ctx, m, frame(top, axis), H * 0.07, { n: 5, len: 0.9, width: 0.26, flare: 0.8, dark: 0.75, glow: 0.3 })
        for (let i = 0; i < k; i++) {
          const az = a0 + i / k * Math.PI + rng.range(-0.1, 0.1), f = frame(top, axis, [Math.cos(az), 0, Math.sin(az)])
          m.bind(0.35, 0.2); mobiusStrip(ctx.fork('w' + i), m, f, R, W * 0.82, { ...so, wide: rng.range(0.62, 0.92), tall: 1.0, pinch: 0.15, anchor: 'base', phase: 0.2, sway: 0, tone: 0.25 + (i / k) * 0.3 })
        }
        m.at(); turned(m, mad(pole, axis, -W * 0.82 * R * 0.9), axis, W * 0.82 * R * 0.62, PROFILES.ball, { sides: ctx.sides(10), paint: v => m.skin(0.8, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.6 + 0.4 * v) * lit) })
      })
      // Small leaf loops at the foot, stems that wave together by height.
      ride(m, p => [H * 0.03, clamp(p[1] / (H * 0.35)), 0.6], () => {
        for (let i = 0; i < 4; i++) {
          const a = a0 + i / 4 * TAU + 0.4, y = norm([Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75])
          m.bind(0.05, i / 4); mobiusStrip(ctx.fork('b' + i), m, frame([Math.cos(a) * H * 0.02, H * 0.004, Math.sin(a) * H * 0.02], y), H * 0.16, W, { ...so, wide: 0.56, tall: 1.0, phase: 0.6, sway: 0, stem: true })
        }
      })
    } else if (plan === 'spiral') {
      const top = H * 0.84, r0 = H * 0.022, Ns = ctx.k(24, 10), pts = Array.from({ length: Ns + 1 }, (_, j) => {
        const t = j / Ns, a = a0 + t * 2.4
        return [Math.cos(a) * H * 0.04 * t, t * top, Math.sin(a) * H * 0.04 * t]
      })
      stalk(ctx, m, pts, r0, r0 * 0.42, { f0: 0, f1: 0.45, ph: 0.15, dark: 0.8, glow: 0.35 })
      // Leaves that overlap up the stalk: stems round their midlines, all swinging by height, so crossings hold.
      const k = clamp(n, 4, 8)
      ride(m, p => [H * 0.07, clamp(p[1] / H), 0.15], () => {
        for (let i = 0; i < k; i++) {
          const t = mix(0.12, 0.98, i / Math.max(1, k - 1)), p = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]
          const a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)], tilt = mix(0.85, 0.15, t)
          const dir = norm(add(UP, mul(out, tilt))), f = frame(p, dir, out), R = H * mix(0.24, 0.13, t) * rng.range(0.9, 1.1)
          m.bind(t * 0.45, 0.15)
          mobiusStrip(ctx.fork('s' + i), m, f, R, W * 0.95, { ...so, wide: 0.58, tall: 1.0, phase: 0.15, sway: 0, tone: 0.2 + t * 0.45, stem: true })
        }
      })
    } else {
      // Meadow rosette of tall arched Möbius leaves rising from a glowing sheath cushion. They cross one another, so they are
      // stems round their midlines that swing together by height: they wave and swell, and crossings hold.
      ride(m, p => [H * 0.1, clamp(p[1] / H), a0 / TAU], () => {
        calyx(ctx, m, frame([0, 0, 0], UP), H * 0.1, { n: 6, len: 0.7, width: 0.28, flare: 0.75, dark: 0.68, glow: 0.25, stem: true })
        for (let i = 0; i < n; i++) {
          const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)]
          const tilt = mix(0.14, 0.82 * g.spread + 0.15, q), dir = norm(add(UP, mul(out, tilt)))
          const R = H * mix(0.46, 0.25, q) * rng.range(0.86, 1.1), base = [out[0] * q * H * 0.05, H * 0.006, out[2] * q * H * 0.05]
          m.bind(0.06, a / TAU)
          mobiusStrip(ctx.fork('r' + i), m, frame(base, dir, [-out[2], 0, out[0]]), R, W, { ...so, wide: mix(0.5, 0.68, q), tall: 1.0, phase: a / TAU, sway: 0, tone: 0.2 + q * 0.4, stem: true })
        }
        // Slender lit stamen filaments rising from the rosette heart.
        for (let i = 0; i < 4; i++) {
          const a = a0 + i / 4 * TAU + 0.3, L = H * rng.range(0.32, 0.52)
          m.bind(0.08, i / 4); const from = m.n
          stemmed(m, from, arm(ctx, m, [Math.cos(a) * H * 0.02, H * 0.004, Math.sin(a) * H * 0.02], norm([Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28]), L, H * 0.005, { kind: 'thread', phase: i / 4, goal: norm([Math.cos(a) * 0.45, 0.85, Math.sin(a) * 0.45]), pull: 1.1, sway: 0.32 }))
        }
      })
    }
    m.at()
  },
})

// 3. KLEINPODS (klein)
defineFamily({
  id: 'klein', poster: 103, name: 'Kleinpods', habitat: 'bloom',
  echo: 'pitcher plants and lantern orchids',
  about: 'Glass-walled seed pods shaped as Klein bottles: the swan neck arches over, plunges straight back through the belly wall and opens at the base, while seeds glow inside.',
  height: [0.5, 3.2], skins: { plain: 4, mottled: 2, marbled: 1 }, roots: { web: 2, sprawl: 1, none: 1 },
  nouns: ['pod', 'flask', 'vessel', 'bottle', 'ampoule', 'jug'],
  genes: {
    arms: [1, 5, 3, 'Pods', 'shape'], girth: [0.01, 0.02], tipSize: [0.85, 1.25], spread: [0.25, 0.9],
    run: [0.55, 1], dots: [0.2, 0.7], spark: [0.2, 0.65], signal: [0.2, 0.55], train: [2, 4.5],
    beat: [0.15, 0.45], tempo: [0.15, 0.4], breath: [0.2, 0.55], restless: [0.15, 0.5],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ nodding: 3, bouquet: 2.6, lantern: 2.4, twin: 2 }))
    const po = ctx.once('pod', r => ({
      tall: r.range(1.08, 1.34), belly: r.range(0.5, 0.64), neck: r.range(0.11, 0.15),
      mouth: r.range(0.22, 0.29), reach: r.range(0.88, 1.06), ribs: r.int(6, 11),
    }))
    const r0 = clamp(H * g.girth, H * 0.008, H * 0.032), a0 = rng.range(0, TAU), sz = clamp(g.tipSize, 0.7, 1.3), lo = ctx.once('leaf', leafShape)
    roots(ctx, m, foot(r0 * 2))

    // A standing pod lets a drop hang from its lip.
    const addPod = (f, R, ph, id, hold, hang = false) => kleinPod(ctx.fork('kp' + id), m, f, R, { ...po, phase: ph, hold, drop: hang ? 0 : (f.o[1] - H * 0.05) / R })
    // Glass must not run through glass: a pod is placed only where it, and its stalk, keep clear of every pod and stalk so far.
    // Stalks and leaves are kept as dense lines with their radius.
    const pods = [], canes = [], gap = H * 0.03, line = (pts, r) => ({ pts: even(pts, Math.max(4, Math.ceil(pts.reduce((l, p, i) => l + (i ? dist(p, pts[i - 1]) : 0), 0) / (H * 0.01)))), r })
    const far = (A, B, d) => A.every(p => B.every(q => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 > d * d))
    const clear = (cloud, cane) => pods.every(P => far(cloud, P, gap) && (!cane || far(cane.pts, P, gap + cane.r))) && canes.every(C => far(cloud, C.pts, gap + C.r))
    const hint = ph => [Math.cos(a0 + ph * TAU), 0, Math.sin(a0 + ph * TAU)]

    if (plan === 'lantern') {
      const w = H * clamp(g.girth * 1.4, 0.016, 0.032), B = bough(ctx, m, { span: mix(0.36, 0.52, g.spread), girth: w / H })
      const k = clamp(Math.round(g.arms), 2, 4)
      canes.push(line(B.pts, w))
      straps(ctx, m, B.at(0), 5, H * 0.22, H * 0.026, 0.1)
      for (let i = 0; i < k; i++) {
        const t = mix(0.38, 0.92, k > 1 ? i / (k - 1) : 0.65), hook = B.at(t)
        let R = Math.min(H * mix(0.21, 0.14, i / k) * sz, Math.max(H * 0.08, (hook[1] - H * 0.14) / (po.tall * 1.68)))
        const cord = Math.min(hook[1] - R * po.tall * 1.65 - H * 0.05, H * rng.range(0.1, 0.2))
        if (cord < gap + w * 1.3) continue
        const podTop = [hook[0], hook[1] - cord, hook[2]], ph = i / k, dir = norm([rng.range(-0.18, 0.18), -1, rng.range(-0.18, 0.18)])
        let f = frame(podTop, dir, hint(ph)), cloud = kleinCloud(f, R, po)
        for (let n = 0; n < 4 && !clear(cloud); n++) { R *= 0.85; cloud = kleinCloud(f, R, po) }
        if (!clear(cloud)) continue
        pods.push(cloud)
        // Cord and pod hang from the hook as one thing, every point swinging by how far below it lies.
        ride(m, p => [H * 0.08, clamp((hook[1] - p[1]) / (cord + R * po.tall * 1.5)), ph, hook], () => {
          m.at().bind(t * 0.35, ph)
          tube(m, [hook, lerp(hook, podTop, 0.5), podTop], { keepRoot: true, sides: 5, cap: 'round', radius: () => r0 * 0.25, paint: s => m.skin(0.6, 0.7).ink(pal.threadAt(s)).glow(pal.glow, 0.4 * lit) })
          addPod(f, R, ph, i, r0 * 0.25, true)
        })
      }
    } else if (plan === 'twin') {
      const base = [0, H * 0.24, 0], R = H * 0.31 * sz
      stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.12, 0], base], ctx.k(14, 6)), r0 * 1.6, r0 * 1.2, { f0: 0, f1: 0.14, ph: 0.1, dark: 0.85 })
      straps(ctx, m, [0, 0, 0], 7, H * 0.26, H * 0.032, 0.2)
      // Two pods leaning apart, pushed further out until their glass is clear of each other.
      let spread = 0.56, F
      for (let n = 0; n < 8; n++) {
        F = [-1, 1].map(sgn => { const out = [Math.cos(a0) * sgn, 0, Math.sin(a0) * sgn], top = add(base, add(mul(out, R * spread), [0, H * 0.14, 0])); return { sgn, out, top, f: frame(top, norm(add(UP, mul(out, 0.22 + n * 0.04))), out), R: R * (sgn > 0 ? 1 : 0.84) } })
        if (pods.length = 0, pods.push(kleinCloud(F[0].f, F[0].R, { ...po, drop: (F[0].top[1] - H * 0.05) / F[0].R })), clear(kleinCloud(F[1].f, F[1].R, { ...po, drop: (F[1].top[1] - H * 0.05) / F[1].R }))) break
        spread += 0.12
      }
      for (const { sgn, out, top, f, R: Rp } of F) {
        stalk(ctx, m, curve([base, add(lerp(base, top, 0.5), [0, H * 0.04, 0]), mad(top, f.y, -Rp * 0.12), top], ctx.k(12, 6)), r0 * 0.9, r0 * 0.55, { f0: 0.14, f1: 0.28, ph: sgn > 0 ? 0.2 : 0.7, flare: 0.1, inside: r0 * 1.3 })
        m.bind(0.28, sgn > 0 ? 0.2 : 0.7); addPod(f, Rp, sgn > 0 ? 0.2 : 0.7, 'tw' + sgn, r0 * 0.55)
      }
    } else {
      const k = plan === 'nodding' ? clamp(Math.round(g.arms * 0.6), 1, 3) : clamp(Math.round(g.arms), 3, 5)
      straps(ctx, m, [0, 0, 0], rng.int(5, 8), H * rng.range(0.2, 0.32), H * 0.028, 0.1)
      for (let i = 0; i < k; i++) {
        const q = k > 1 ? i / (k - 1) : 0, R0 = H * mix(0.29, 0.16, q) * sz / Math.max(1, k ** 0.22), h0 = H * mix(0.56, 0.32, q) * rng.range(0.9, 1.06), j0 = rng.range(0.2, 0.45)
        let put = null
        for (let n = 0; n < 12 && !put; n++) {
          // Each try turns further round, reaches further out and shrinks a little.
          const a = a0 + i * GOLDEN + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.55, out = [Math.cos(a), 0, Math.sin(a)], R = R0 * 0.93 ** n, h = h0 * (1 + (n % 3 - 1) * 0.08)
          const sp = H * g.spread * mix(0.08, 0.34, q) + H * 0.04 * n, top = [out[0] * sp, h, out[2] * sp], dir = norm(add(UP, mul(out, j0 + n * 0.03)))
          const pts = curve([[out[0] * r0, 0, out[2] * r0], [out[0] * sp * 0.35, h * 0.45, out[2] * sp * 0.35], [out[0] * sp * 0.8, h * 0.84, out[2] * sp * 0.8], mad(top, dir, -R * 0.12), top], ctx.k(18, 8))
          const f = frame(top, dir, hint(a / TAU)), cloud = kleinCloud(f, R, { ...po, drop: (top[1] - H * 0.05) / R })
          if (clear(cloud, line(pts.slice(2), r0))) put = { a, out, R, h, pts, f, cloud }
        }
        if (!put) continue
        const { a, out, R, pts, f, cloud } = put; pods.push(cloud); canes.push(line(pts.slice(2), r0))
        stalk(ctx, m, pts, r0 * mix(1.15, 0.75, q), r0 * 0.48, { f0: 0, f1: 0.42, ph: a / TAU, dark: 0.82 })
        if (plan === 'bouquet') {
          // A leaf grows from the stalk where it stays clear of every pod; if there is no such place it is left off.
          const L = H * 0.13, side = [-out[2], 0, out[0]]
          for (const [t, s2] of [[0.55, 1], [0.42, 1], [0.42, -1], [0.3, 1], [0.3, -1], [0.66, -1]]) {
            const mid = pts[Math.floor(pts.length * t)], y = norm(add(mul(add(out, mul(side, (1 - s2) * 0.9)), 1), [0, 0.6, 0])), z = norm(cross(y, side)), x = cross(y, z)
            const blade = []; for (let v = 0.2; v <= 1.15; v += 0.1) for (const w of [-0.3, 0, 0.3]) blade.push(add(mid, add(mul(y, v * L), mul(x, w * L))))
            if (!pods.every(P => far(blade, P, gap))) continue
            m.bind(0.22, a / TAU); leaf(ctx, m, { o: mid, y, z, x }, L, lo, { phase: a / TAU, stalk: 0.02 }); canes.push({ pts: blade, r: 0 }); break
          }
        }
        m.bind(0.42, a / TAU); addPod(f, R, a / TAU, i, r0 * 0.48)
      }
    }
    m.at()
  },
})

// 4. KNOTVINES (knotvine)
defineFamily({
  id: 'knotvine', poster: 104, name: 'Knotvines', habitat: 'thicket',
  echo: 'strangler vines and briar tangles',
  about: 'Vines that tie themselves into exact torus knots and trefoils suspended in the air between dark woody stalks. Pulses of light chase each other endlessly round the crossings.',
  height: [1, 5.5], skins: { plain: 3, banded: 2, mottled: 2 }, roots: { sprawl: 2, loops: 2, web: 1 },
  nouns: ['knot', 'trefoil', 'braid', 'tangle', 'snare', 'loom'],
  genes: {
    girth: [0.015, 0.028], spread: [0.3, 1], tendrils: [4, 12],
    run: [0.65, 1], dots: [0.3, 0.85], ring: [0.2, 0.6], signal: [0.25, 0.7], train: [2, 5], sharp: [0.4, 0.85],
    breath: [0.2, 0.55], restless: [0.2, 0.6], shy: [-0.2, 0.6], veins: [0.2, 0.6],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ cradle: 3, bridge: 2.5, tower: 2.5, gate: 2 }))
    const ko = ctx.once('knot', r => {
      const [p, q] = r.weighted({ '2,3': 4, '3,2': 2, '2,5': 3, '3,4': 2, '3,5': 1.5, '2,7': 1.2 }).split(',').map(Number)
      return { p, q, ratio: r.range(0.38, 0.48), ribs: r.int(3, 6), leafO: leafShape(r) }
    })
    const w = clamp(H * g.girth, H * 0.012, H * 0.036), a0 = rng.range(0, TAU)
    roots(ctx, m, foot(w * 2.5))

    const uprightFrame = (c, az, tilt) => {
      // Axis f.y nearly horizontal so the torus knot stands vertically facing the viewer.
      const y = norm([Math.sin(az) * Math.cos(tilt), Math.sin(tilt), Math.cos(az) * Math.cos(tilt)])
      const x = norm(cross(UP, y)), z = cross(x, y)
      return { o: c, x, y, z }
    }
    const grab = (pts, dir) => {
      let best = 0, bs = -1e9
      for (let i = 0; i < pts.length; i++) { const s = dot(pts[i], dir); if (s > bs) { bs = s; best = i } }
      return { p: pts[best], tan: norm(sub(pts[(best + 1) % pts.length], pts[(best - 1 + pts.length) % pts.length])) }
    }
    // A tie from a post to the knot: a stem round its path, closed inside both, that swings only in its middle.
    const tie = (a, b, fB, ph, r, amp, sag = 0) => {
      const path = even(curve([a, add(lerp(a, b, 0.5), [0, -sag, 0]), b], ctx.k(12, 6))), from = m.n
      m.at().bind(fB, ph); tube(m, path, { keepRoot: true, sides: 6, cap: 'none', radius: t => r * Math.sqrt(smooth(0, 0.12, t) * smooth(1, 0.88, t)), paint: t => m.flex(amp, Math.sin(Math.PI * t), ph).skin(0.45, 0.6).ink(pal.stemAt(0.2 + t * 0.5)).glow(pal.glow, 0.45 * lit) })
      stemmed(m, from, path)
    }
    const knotAt = (c, R, az, tilt, ph, bindF, vw) => {
      const f = uprightFrame(c, az, tilt), N = ctx.k(Math.min(220, (ko.p + ko.q) * 28), 64)
      const pts = torusKnotPts(ko.p, ko.q, R, R * ko.ratio, N, f)
      knotVine(ctx.fork('kv' + Math.round(ph * 99)), m, pts, vw, { ribs: ko.ribs, phase: ph, tendrils: clamp(Math.round(g.tendrils * 0.6), 2, 10), leaves: 6, leafO: ko.leafO, bind: [bindF, ph] })
      return pts
    }

    if (plan === 'gate') {
      const span = H * mix(0.34, 0.46, g.spread), top = H * 0.94, X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
      const archPts = []
      for (const s of [-1, 1]) {
        const pts = curve([mul(X, s * span), add(mul(X, s * span * 1.06), [0, top * 0.48, 0]), add(mul(X, s * span * 0.6), [0, top * 0.88, 0]), add(mul(Z, s * w * 1.2), [0, top, 0])], ctx.k(24, 10))
        stalk(ctx, m, pts, w * 1.45, w * 0.72, { f0: 0, f1: 0.35, ph: s > 0 ? 0.1 : 0.6, dark: 0.6, glow: 0.15 })
        archPts.push(pts)
      }
      const c = [0, H * 0.52, 0], R = span * 0.58, pts = knotAt(c, R, a0 + Math.PI * 0.5, rng.range(-0.22, 0.22), 0.2, 0.28, w * 0.9)
      for (let i = 0; i < 4; i++) {
        const s = i < 2 ? -1 : 1, a = (i % 2 ? 0.5 : -0.5) * 1.1, dir = norm(add(mul(X, s), [0, a, 0]))
        const k = grab(pts, dir), target = archPts[s < 0 ? 0 : 1][Math.round((i % 2 ? 0.72 : 0.42) * (archPts[0].length - 1))]
        tie(target, k.p, 0.28, i * 0.25, w * 0.42, H * 0.02)
        clasp(ctx, m, k.p, k.tan, w * 0.95, [0.28, 0.2])
      }
    } else if (plan === 'bridge') {
      const span = H * mix(0.34, 0.46, g.spread), X = [Math.cos(a0), 0, Math.sin(a0)], posts = []
      for (const s of [-1, 1]) {
        const pts = curve([mul(X, s * span), add(mul(X, s * span * 1.08), [0, H * 0.46, 0]), add(mul(X, s * span * 0.92), [0, H * 0.94, 0])], ctx.k(20, 9))
        stalk(ctx, m, pts, w * 1.35, w * 0.45, { f0: 0, f1: 0.4, ph: s > 0 ? 0.15 : 0.65, dark: 0.62, glow: 0.2 })
        posts.push(pts)
      }
      const k1 = knotAt(add(mul(X, span * 0.16), [0, H * 0.66, 0]), span * 0.4, a0 + Math.PI * 0.5, 0.16, 0.2, 0.3, w * 0.85)
      const k2 = knotAt(add(mul(X, -span * 0.26), [0, H * 0.32, 0]), span * 0.24, a0 + 1.1, -0.25, 0.65, 0.18, w * 0.62)
      for (const [knot, fB, tP] of [[k1, 0.3, 0.68], [k2, 0.18, 0.34]]) for (const s of [-1, 1]) {
        const g0 = grab(knot, mul(X, s)), anchor = posts[s < 0 ? 0 : 1][Math.round(tP * (posts[0].length - 1))]
        tie(anchor, g0.p, fB, s > 0 ? 0.2 : 0.7, w * 0.42, H * 0.03, H * 0.03)
        clasp(ctx, m, g0.p, g0.tan, w * 0.85, [fB, 0.2])
      }
    } else if (plan === 'tower') {
      const tiers = rng.int(2, 3), kList = []
      for (let j = 0; j < tiers; j++) {
        const t = (j + 0.5) / tiers, y = H * mix(0.39, 0.8, tiers > 1 ? j / (tiers - 1) : 0.5), R = H * mix(0.22, 0.14, t)
        kList.push({ y, R, pts: knotAt([0, y, 0], R, a0 + j * 1.1, rng.range(-0.35, 0.35), j / tiers, 0.15 + t * 0.35, w * mix(0.95, 0.68, t)) })
      }
      for (let i = 0; i < 3; i++) {
        const a = a0 + i / 3 * TAU, out = [Math.cos(a), 0, Math.sin(a)], ctrl = [mul(out, H * 0.24)]
        for (const k of kList) { const g0 = grab(k.pts, out); ctrl.push(g0.p); clasp(ctx, m, g0.p, g0.tan, w * 0.85, [0.3, i / 3]) }
        ctrl.push(add(ctrl[ctrl.length - 1], add(mul(out, H * 0.04), [0, H * 0.1, 0])))
        stalk(ctx, m, curve(ctrl, ctx.k(28, 12)), w * 1.25, w * 0.35, { f0: 0, f1: 0.48, ph: i / 3, dark: 0.6, glow: 0.2 })
      }
    } else {
      // Cradle: 3 or 4 gnarled thicket stalks curving round to suspend one large upright knot.
      const c = [0, H * 0.58, 0], R = H * 0.27, pts = knotAt(c, R, a0, rng.range(-0.28, 0.28), 0.2, 0.3, w)
      const nSt = rng.int(3, 4)
      for (let i = 0; i < nSt; i++) {
        const a = a0 + i / nSt * TAU + 0.3, out = [Math.cos(a), 0, Math.sin(a)], g0 = grab(pts, norm(add(out, [0, -0.35, 0])))
        const pPts = curve([mul(out, R * 0.85), add(mul(out, R * 1.2), [0, c[1] * 0.45, 0]), add(lerp(mul(out, R * 1.1), g0.p, 0.6), [0, c[1] * 0.18, 0]), g0.p], ctx.k(20, 9))
        stalk(ctx, m, pPts, w * 1.3, w * 0.52, { f0: 0, f1: 0.3, ph: i / nSt, dark: 0.62, glow: 0.2 })
        clasp(ctx, m, g0.p, g0.tan, w * 1.05, [0.3, i / nSt])
      }
    }
    m.at()
  },
})

// 5. TOROIDS (toroid)
defineFamily({
  id: 'toroid', poster: 105, name: 'Toroids', habitat: 'rot',
  echo: 'puffballs and stinkhorn rings',
  about: 'A muscular stalk ending in a fat ribbed torus that seems to turn slowly inside out round its ring, drawing streams of glowing spores through its central hole.',
  height: [0.6, 3.8], skins: { plain: 3, mottled: 3, marbled: 2 }, roots: { web: 3, sprawl: 2, loops: 1 },
  nouns: ['ring', 'torus', 'gullet', 'vortex', 'donut', 'halo'],
  genes: {
    arms: [1, 4, 2, 'Rings', 'shape'], girth: [0.032, 0.056], fat: [0.42, 0.6, 0.5, 'Ring thickness', 'shape'],
    breath: [0.35, 0.8], beat: [0.45, 0.9], tempo: [0.14, 0.35], run: [0.65, 1], dots: [0.35, 0.85],
    signal: [0.22, 0.55], train: [2.22, 2.23], sharp: [0.3, 0.7], restless: [0.2, 0.6], throb: [0.1, 0.4],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ tilted: 3, cluster: 2.5, double: 2.2, arch: 2.2 }))
    const to = ctx.once('torus', r => ({ ribs: r.int(10, 18), twist: r.pick([-4, -3, -2, 2, 3, 4]) }))
    const r0 = clamp(H * g.girth, H * 0.02, H * 0.07), fat = clamp(g.fat, 0.38, 0.62), a0 = rng.range(-0.6, 1.4)
    roots(ctx, m, foot(r0 * 1.6))

    // Right-handed frame where f.y is the hole axis and -f.x is the exact bottom of the torus ring.
    const tFrame = (c, az, el) => {
      const y = norm([Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)])
      const z = norm(cross(UP, y)), x = cross(y, z)
      return { o: c, x, y, z }
    }
    // A torus on one stalk is one body that beats about the stalk's end, inside the bottom of its ring, stretching up through it.
    const onStalk = (f, R, r, id, ph, o = {}) => evTorus(ctx.fork(id), m, f, R, r, { ...to, ...o, phase: ph, pivot: [mad(f.o, f.x, -(R + r)), f.x], saddles: [Math.PI] })
    const bottom = (f, R, r) => mad(f.o, f.x, -(R + r * 0.45))
    // The stalk's last stretch runs straight up the ring's axis, so it meets the skin only where it enters.
    const approach = (f, R, r) => { const bot = bottom(f, R, r); return [mad(bot, f.x, -(r * 0.55 + R * 0.45)), mad(bot, f.x, -(r * 0.55 + R * 0.15)), bot] }
    // A beating ring draws its skin in towards its axis, so the stalk narrows to a slim neck where it enters.
    const neck = Math.min(r0 * 0.5, H * 0.026)

    if (plan === 'arch') {
      // Held by two legs, the ring swells about its own tube instead of beating, so neither leg slides on it.
      const R = H * 0.27, r = R * fat, c = [0, Math.max(R + r + H * 0.18, H * 0.56), 0], f = tFrame(c, a0, rng.range(0.08, 0.24)), saddles = []
      for (const s of [-1, 1]) {
        const footP = [f.z[0] * s * R * 1.15, 0, f.z[2] * s * R * 1.15]
        const join = add(c, add(mul(f.z, s * (R + r * 0.4)), mul(f.x, -R * 0.35)))
        stalk(ctx, m, curve([footP, add(lerp(footP, join, 0.5), mul(f.z, s * R * 0.2)), join], ctx.k(18, 8)), r0 * 1.1, r0 * 0.72, { f0: 0, f1: 0.22, ph: 0.2 })
        saddles.push(Math.atan2(s * (R + r * 0.4), -R * 0.35))
      }
      m.bind(0.22, 0.2); evTorus(ctx.fork('t0'), m, f, R, r, { ...to, phase: 0.2, stem: true, saddles })
    } else if (plan === 'double') {
      // Two rings on branches of one stalk. The upper one swings further round and out until each ring is clear of the other
      // and of the other's branch.
      const R1 = H * 0.21, r1 = R1 * fat, R2 = H * 0.14, r2 = R2 * fat, forkP = [0, H * 0.12, 0], el1 = rng.range(0.22, 0.52), el2 = rng.range(0.2, 0.55), far = (A, B, d) => A.every(p => B.every(q => dist(p, q) > d))
      const branch = (f, R, r) => { const bot = bottom(f, R, r); return curve([forkP, lerp(forkP, bot, 0.5), ...approach(f, R, r)], ctx.k(16, 7)) }
      const own = (cl, f, R, r) => { const j = mad(f.o, f.x, -(R + r)); return cl.filter(p => dist(p, j) > r * 0.8) }, trunk = even([[0, 0, 0], forkP], 12)
      let f1, f2, b1, b2
      for (let n = 0; n < 14; n++) {
        // The lower ring stands well above the fork, so its branch rises into it instead of dipping along its skin.
        const d1 = H * 0.24 * (1 + n * 0.06), c1 = [Math.cos(a0) * d1, Math.max(R1 + r1 + forkP[1] + H * 0.1, H * 0.48) + n * H * 0.012, Math.sin(a0) * d1]
        const a = a0 + Math.PI + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.3, d = H * 0.24 * (1 + n * 0.08), c2 = [Math.cos(a) * d, Math.max(R2 + r2 + H * 0.42, H * 0.8) + n * H * 0.01, Math.sin(a) * d]
        f1 = tFrame(c1, a0 + 0.35, el1); f2 = tFrame(c2, a - 0.35 - Math.PI, el2); b1 = branch(f1, R1, r1); b2 = branch(f2, R2, r2)
        // Each ring must keep clear of everything that is not its own joint: the other ring, the trunk and both branches.
        const cl1 = torusCloud(f1, R1, r1), cl2 = torusCloud(f2, R2, r2), canes = [...even(b1, 30), ...even(b2, 30), ...trunk]
        if (far(cl1, cl2, H * 0.03) && far(own(cl1, f1, R1, r1), canes, H * 0.03 + r0) && far(own(cl2, f2, R2, r2), canes, H * 0.03 + r0)) break
      }
      stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.1, 0], forkP], ctx.k(10, 5)), r0 * 1.35, r0 * 1.05, { f0: 0, f1: 0.1, ph: 0.1 })
      for (const [fi, Ri, ri, ph, bf, b] of [[f1, R1, r1, 0.2, 0.26, b1], [f2, R2, r2, 0.7, 0.36, b2]]) {
        stalk(ctx, m, b, r0 * 0.85, neck, { f0: 0.1, f1: bf, ph, flare: 0.1, inside: r0 * 1.2 })
        m.bind(bf, ph); onStalk(fi, Ri, ri, 'td' + Math.round(ph * 10), ph, { spores: 28, streams: 10 })
      }
    } else {
      const k = plan === 'tilted' ? 1 : clamp(Math.round(g.arms), 2, 4), rings = [], canes = [], far = (A, B, d) => A.every(p => B.every(q => dist(p, q) > d))
      for (let i = 0; i < k; i++) {
        const q = k > 1 ? i / (k - 1) : 0, R0 = H * mix(0.24, 0.14, q) * (k === 1 ? 1.12 : 0.95), el = rng.range(0.18, 0.56)
        let put = null
        // In a cluster each ring turns further round and reaches further out until it is clear of the rings before it.
        for (let n = 0; n < 10 && !put; n++) {
          const a = a0 + i * GOLDEN + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.5, R = R0 * 0.94 ** n, r = R * fat
          const off = k === 1 ? 0 : H * mix(0.18, 0.36, q) * (1 + n * 0.1), c = [Math.cos(a) * off, Math.max(R + r + H * 0.15, H * mix(0.64, 0.38, q)), Math.sin(a) * off]
          const f = tFrame(c, a + 0.4, el), cl = torusCloud(f, R, r), bot = bottom(f, R, r), base = [Math.cos(a) * off * 0.4, 0, Math.sin(a) * off * 0.4]
          const pts = curve([base, add(lerp(base, bot, 0.52), mul(f.z, H * 0.05 * (i % 2 ? 1 : -1))), ...approach(f, R, r)], ctx.k(20, 8)), cane = even(pts, 40)
          if (rings.every(o => far(o, cl, H * 0.03) && far(o, cane, H * 0.03 + r0)) && canes.every(c2 => far(c2, cl, H * 0.03 + r0))) put = { a, R, r, f, cl, pts, cane }
        }
        if (!put) continue
        const { a, R, r, f, cl, pts, cane } = put; rings.push(cl); canes.push(cane)
        stalk(ctx, m, pts, r0 * mix(1.2, 0.75, q), neck * mix(1, 0.85, q), { f0: 0, f1: 0.28, ph: a / TAU })
        m.bind(0.28, a / TAU); onStalk(f, R, r, 't' + i, a / TAU, { spores: k > 1 ? 26 : 46, streams: k > 1 ? 9 : 15 })
      }
    }
    m.at()
  },
})

// 6. CROCHETLEAVES (hyperleaf)
defineFamily({
  id: 'hyperleaf', poster: 106, name: 'Crochetleaves', habitat: 'reef', water: true,
  echo: 'lettuce corals, sea slugs and ruffled kelp',
  about: 'Leaves of hyperbolic surface whose perimeter grows faster than their radius, buckling into cascade after cascade of translucent reef ruffles towards a blazing lit edge.',
  height: [0.4, 2.8], skins: { plain: 4, mottled: 2, marbled: 1 }, roots: { web: 2, loops: 2, none: 1 },
  nouns: ['ruffle', 'frill', 'crochet', 'lettuce', 'skirt', 'coral'],
  genes: {
    arms: [3, 7, 5, 'Leaves', 'shape'], spread: [0.3, 1], ruffle: [0.18, 0.42, 0.3, 'Hyperbolic curl', 'shape'],
    wave: [0.55, 1], ring: [0.45, 1], run: [0.3, 0.8], veins: [0.35, 0.85], signal: [0.15, 0.4], train: [1.5, 3.5],
    restless: [0.3, 0.9], breath: [0.15, 0.5], beat: [0.1, 0.35], tempo: [0.1, 0.28],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ rosette: 3, kelp: 2.5, chalice: 2.5, spiral: 2.2 }))
    const ho = ctx.once('hyp', r => ({ n1: r.int(4, 7), depth: clamp(g.ruffle, 0.16, 0.44), curl: r.range(0.2, 0.5) }))
    const a0 = rng.range(0, TAU), n = Math.max(3, Math.round(g.arms)), colony = plan === 'rosette' || plan === 'kelp'
    // Fleshy holdfast mound anchoring the reef base. A colony that beats as one body has it for its only root, beating with it;
    // a single stalk stands in it among roots, and it swells up out of the ground under each point.
    const holdfast = (t0 = m.solid.length) => {
      m.at().root([0, 0, 0], UP, false).bind(0, 0)
      surface(m, ctx.k(24, 10), ctx.k(8, 4), (u, v) => {
        const a = u * TAU, q = 1 - v, r = H * 0.11 * q * (1 + 0.18 * Math.sin(a * 5 + a0))
        return [Math.cos(a) * r, H * 0.055 * Math.sin(v * Math.PI * 0.5), Math.sin(a) * r]
      }, { loop: true, paint: (u, v, p) => m.root([p[0], 0, p[2]], UP, false).flex(0).skin(0.45, 0.6).ink(ctx.mark(pal.stemAt(0.1 + v * 0.25), p, 0.1), 0.6 + 0.4 * v).glow() })
      seal(m, t0) // its underside, seen from below
    }
    if (!colony) { roots(ctx, m, foot(H * 0.12)); holdfast() }

    if (plan === 'chalice') {
      // Two nested cups and their threads grow from the stalk top as one body that beats about it.
      const top = [0, H * 0.34, 0], R = H * 0.48, w1 = H * 0.032
      stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.03, H * 0.17, Math.sin(a0) * H * 0.03], top], ctx.k(14, 6)), H * 0.065, w1, { f0: 0, f1: 0.18, ph: 0.1 })
      ride(m, p => [R * 0.3, clamp(dist(p, top) / (R * 1.1)), 0.1, top], () => {
        m.bind(0.18, 0.1)
        hyperBlade(ctx.fork('ch0'), m, frame(top, norm([Math.cos(a0) * 0.22, 1, Math.sin(a0) * 0.22])), R, { ...ho, full: true, cup: 0.92, depth: ho.depth * 1.15, phase: 0.1, sway: 0.3, bind: [0.18, 0.1], hole: w1 * 0.85 / R })
        hyperBlade(ctx.fork('ch1'), m, frame(top, UP), R * 0.56, { ...ho, full: true, cup: 1.05, depth: ho.depth * 0.95, phase: 0.5, tone: 0.42, sway: 0.24, bind: [0.18, 0.5], hole: w1 * 0.85 / (R * 0.56) })
        const nf = ctx.count(12) + 4
        for (let i = 0; i < nf; i++) {
          const a = i / nf * TAU + a0, d = norm([Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45]), t0 = m.solid.length
          m.at().bind(0.18, a / TAU)
          arm(ctx, m, add(top, [Math.cos(a) * w1 * 0.6, w1 * 0.5, Math.sin(a) * w1 * 0.6]), d, H * rng.range(0.32, 0.58), H * 0.008, { kind: i % 3 ? 'thread' : 'bead', phase: a / TAU, goal: norm(add(UP, mul(ctx.drift, 0.6))), pull: 1.4 })
          seal(m, t0)
        }
      })
    } else if (plan === 'spiral') {
      // A reef ribbon spiralling up its stalk with three octaves of edge ruffles. It is a stem round the stalk: each point
      // swells about the stalk's axis at its height, and the current moves it by height, so its turns never slide.
      const topY = H * 0.92, turns = rng.range(2.2, 3.5), m1 = Math.round(turns * 5), m2 = m1 * 2 + 1, m3 = m2 * 2 + 1, w0 = H * 0.045, w1 = H * 0.014
      stalk(ctx, m, [[0, 0, 0], [0, topY * 0.5, 0], [0, topY, 0]], w0, w1, { f0: 0, f1: 0.4, ph: 0.15 })
      const nu = ctx.k(260, 90), nv = ctx.k(16, 7), R0 = H * mix(0.28, 0.42, g.spread), seed = rng.range(0, 99), keep = q => smooth(5, 8, nu / turns / q)
      const yIn = u => H * 0.08 + u * (topY - H * 0.12), rIn = u => mix(w0, w1, (yIn(u) / topY) ** 0.85) * 0.75
      ride(m, p => [R0 * 0.45, clamp(p[1] / H), 0.15], () => {
        m.at()
        surface(m, nu, nv, (u, v) => {
          const a = a0 + u * turns * TAU, env = Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92)) ** 0.55 * (1.12 - u * 0.45)
          const b1 = Math.sin(u * m1 * TAU + seed) * smooth(0.1, 0.65, v) ** 1.4
          const b2 = Math.sin(u * m2 * TAU + seed * 1.6) * smooth(0.35, 0.85, v) ** 1.8 * 0.55 * keep(m2)
          const b3 = Math.sin(u * m3 * TAU + seed * 2.4) * smooth(0.6, 1, v) ** 2.1 * 0.3 * keep(m3)
          const buck = (b1 + b2 + b3) * R0 * ho.depth * 1.15 * env
          const r = rIn(u) + v * R0 * env * (1 - clamp((buck / R0) ** 2 * 1.2, 0, 0.22))
          const y = Math.max(H * 0.03, yIn(u) + v * R0 * 0.25 * env + buck * smooth(0, 0.3, v))
          return [Math.cos(a) * r, y, Math.sin(a) * r]
        }, {
          thin: true, paint: (u, v, p) => {
            const margin = smooth(0.82, 1, v), vein = Math.abs(Math.sin(u * m2 * Math.PI)) ** 18 * (0.3 + 0.7 * v)
            const c = pal.leafAt(clamp(0.2 + u * 0.35 + v * 0.4)).map((x, i) => mix(x, pal.disc[i], margin * 0.65))
            m.root([0, yIn(u), 0], UP, false).bind(yIn(u) / topY * 0.4, 0.15).skin(0.9, 0.7, 0.25).ink(ctx.mark(c, p, u), 0.55 + 0.45 * v).glow(v > 0.92 ? pal.glow2 : pal.glow, clamp(margin * 0.88 + vein * 0.42) * lit)
          },
        })
      })
    } else if (plan === 'kelp') {
      // Stipes and their fronds cross in the current, so the bed is one body that beats about the holdfast, and the current
      // moves every point by its height: fronds never slide through each other or through a stipe.
      const stems = clamp(Math.round(n * 0.65), 2, 4)
      ride(m, p => [H * 0.14, clamp(p[1] / H), 0.3, [0, 0, 0]], () => {
        holdfast()
        for (let i = 0; i < stems; i++) {
          const a = a0 + i / stems * TAU, out = [Math.cos(a), 0, Math.sin(a)], h = H * mix(0.95, 0.68, i / stems)
          const pts = curve([[out[0] * H * 0.04, 0, out[2] * H * 0.04], add([out[0] * H * 0.12, h * 0.38, out[2] * H * 0.12], mul(ctx.drift, H * 0.06)), add([out[0] * H * 0.18, h * 0.74, out[2] * H * 0.18], mul(ctx.drift, H * 0.14)), add([out[0] * H * 0.14, h, out[2] * H * 0.14], mul(ctx.drift, H * 0.22))], ctx.k(20, 9))
          stalk(ctx, m, pts, H * 0.02, H * 0.008, { f0: 0, f1: 0.5, ph: i / stems })
          const P = even(pts, pts.length - 1), nb = rng.int(3, 5)
          for (let j = 0; j < nb; j++) {
            const t = mix(0.36, 0.96, j / Math.max(1, nb - 1)), p = P[Math.round(t * (P.length - 1))]
            const ba = a + j * GOLDEN, side = norm(add([Math.cos(ba), 0.35, Math.sin(ba)], mul(ctx.drift, 0.5)))
            m.bind(t * 0.5, i / stems)
            hyperBlade(ctx.fork(`kb${i}_${j}`), m, frame(p, UP, side), H * mix(0.28, 0.18, t), { ...ho, full: false, span: Math.PI * 1.15, cup: 0.35, curl: 0.18, phase: ba / TAU, tone: 0.2 + t * 0.35, sway: 0.35, bind: [t * 0.5, i / stems] })
          }
        }
      })
    } else {
      // Reef rosette colony of overlapping tilted hyperbolic lettuce discs: one body that beats about the holdfast, moved by
      // the current according to height, so overlapping ruffles move as one.
      const k = clamp(n, 3, 6)
      ride(m, p => [H * 0.12, clamp(p[1] / H), 0.3, [0, 0, 0]], () => {
        holdfast()
        for (let i = 0; i < k; i++) {
          const q = i ? Math.sqrt(i / k) : 0, a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)]
          const R = H * mix(0.38, 0.22, q) * (0.85 + 0.3 * g.spread), h = H * mix(0.36, 0.24, q) + R * 0.42
          const top = [out[0] * H * 0.22 * q * g.spread, h, out[2] * H * 0.22 * q * g.spread], w1 = H * 0.022
          stalk(ctx, m, curve([[out[0] * H * 0.04, 0, out[2] * H * 0.04], lerp([0, 0, 0], top, 0.55), top], ctx.k(12, 6)), H * 0.036 * (1 - q * 0.3), w1, { f0: 0, f1: 0.16, ph: a / TAU })
          const up = norm(add(UP, mul(out, 0.24 + q * 0.36)))
          hyperBlade(ctx.fork('hr' + i), m, frame(top, up), R, { ...ho, full: true, cup: mix(0.62, 0.45, q), curl: 0.16, phase: a / TAU, tone: 0.22 + q * 0.3, sway: 0.28, bind: [0.16, a / TAU] })
        }
      })
    }
    m.at()
  },
})

// 7. SPIROGRAPHS (spirograph)
defineFamily({
  id: 'spirograph', poster: 107, name: 'Spirographs', habitat: 'bloom',
  echo: 'passion flowers, asters and starburst lilies',
  about: 'Flowers whose petals trace exact hypotrochoids and epitrochoids: many-looped stars of thin lit line weaving over and under themselves round a glowing stamen heart.',
  height: [0.4, 2.4], skins: { plain: 5, spotted: 1, mottled: 1 }, roots: { web: 2, none: 2 },
  nouns: ['star', 'wheel', 'rosette', 'loom', 'filigree', 'spiro'],
  genes: {
    arms: [2, 6, 4, 'Flowers', 'shape'], girth: [0.008, 0.016], tipSize: [0.85, 1.25], spread: [0.25, 0.9],
    run: [0.55, 1], dots: [0.4, 0.95], ring: [0.3, 0.8], spark: [0.15, 0.5], signal: [0.3, 0.8], train: [2.5, 6], sharp: [0.5, 0.95],
    beat: [0.1, 0.35], restless: [0.2, 0.6], wave: [0.25, 0.7], tempo: [0.15, 0.4],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ bouquet: 3, solitary: 2.5, tier: 2.2, spray: 2.3 }))
    const so = ctx.once('spiro', r => {
      const [p, q, q2] = r.pick([[5, 2, 1], [7, 2, 3], [7, 3, 2], [8, 3, 1], [9, 2, 4], [9, 4, 2], [11, 3, 2], [11, 4, 3], [12, 5, 1]])
      return {
        p, q, q2, epi: r.chance(0.45), k: r.chance(0.5) ? r.range(0.48, 0.78) : r.range(1.25, 1.62),
        cup: r.range(0.16, 0.34), double: plan === 'solitary' || r.chance(0.58), veil: r.chance(0.6), line: r.range(0.017, 0.028),
        k2: r.range(0.55, 0.78),
      }
    })
    const r0 = clamp(H * g.girth, H * 0.006, H * 0.025), a0 = rng.range(-0.5, 1.5), sz = clamp(g.tipSize, 0.7, 1.3)
    roots(ctx, m, foot(r0 * 2.2))
    straps(ctx, m, [0, 0, 0], rng.int(5, 9), H * rng.range(0.22, 0.34), H * 0.016, 0.1)

    // A head is placed only where its disc keeps clear of every head and stalk so far.
    const heads = [], canes = [], gap = H * 0.025, far = (A, B, d) => A.every(p => B.every(q => dist(p, q) > d))
    const clear = (cl, own) => heads.every(h => far(cl, h, gap)) && canes.every(c => far(cl.filter(p => !own || dist(p, own) > H * 0.06), c.pts, gap + c.r))
    if (plan === 'solitary') {
      const R = H * 0.39 * sz, c = [Math.cos(a0) * H * 0.06, Math.max(R * 1.15, H * 0.64), Math.sin(a0) * H * 0.06]
      const face = norm([Math.sin(a0) * 0.72, 0.68, Math.cos(a0) * 0.72]), back = mad(c, face, -R * 0.3)
      const pts = curve([[0, 0, 0], [back[0] * 0.3, back[1] * 0.36, back[2] * 0.3], [back[0] * 0.85 - face[0] * H * 0.1, back[1] * 0.76, back[2] * 0.85 - face[2] * H * 0.1], back, c], ctx.k(24, 10))
      stalk(ctx, m, pts, r0 * 1.25, r0 * 0.65, { f0: 0, f1: 0.42, ph: 0.15, dark: 0.78, glow: 0.3 })
      m.bind(0.42, 0.15); spiroHead(ctx.fork('sp0'), m, frame(c, face), R, { ...so, hold: r0 * 0.65 })
    } else if (plan === 'tier') {
      // Heads stacked up one stalk, which runs on through the receptacle of each.
      const levels = rng.int(2, 3), topY = H * 0.88, lean = [Math.sin(a0) * 0.28, 1, Math.cos(a0) * 0.28], up = norm(lean)
      const pts = curve([[0, 0, 0], mul(up, topY * 0.5), mul(up, topY)], ctx.k(20, 8)), P = even(pts, pts.length - 1)
      stalk(ctx, m, pts, r0 * 1.2, r0 * 0.5, { f0: 0, f1: 0.45, ph: 0.2, dark: 0.78, glow: 0.35 })
      for (let j = 0; j < levels; j++) {
        const t = mix(0.42, 0.98, levels > 1 ? j / (levels - 1) : 1), p = P[Math.round(t * (P.length - 1))]
        const R = H * mix(0.32, 0.18, j / Math.max(1, levels - 1)) * sz
        m.bind(t * 0.45, j / levels)
        spiroHead(ctx.fork('st' + j), m, frame(p, up), R, { ...so, double: j === 0 && so.double, phase: j / levels, hold: mix(r0 * 1.2, r0 * 0.5, t ** 0.85) })
      }
    } else if (plan === 'spray') {
      const k = clamp(Math.round(g.arms) + 1, 4, 6), span = H * mix(0.32, 0.52, g.spread), X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
      const pts = curve([[0, 0, 0], add(mul(X, span * 0.15), [0, H * 0.42, 0]), add(mul(X, span * 0.55), [0, H * 0.84, 0]), add(mul(X, span), [0, H * 0.92, 0]), add(mul(X, span * 1.24), [0, H * 0.72, 0])], ctx.k(30, 12)), P = even(pts, pts.length - 1)
      stalk(ctx, m, pts, r0 * 1.15, r0 * 0.35, { f0: 0, f1: 0.55, ph: 0.15, dark: 0.8, glow: 0.3 })
      canes.push({ pts: even(pts, 60), r: r0 * 1.15 })
      for (let i = 0; i < k; i++) {
        let put = null
        // Each try reaches further out on its pedicel, turns further round and shrinks a little.
        for (let n = 0; n < 10 && !put; n++) {
          const t = mix(0.38, 0.95, i / (k - 1)), p = P[Math.round(t * (P.length - 1))], s2 = i % 2 ? 1 : -1, tw = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.3
          const side = norm(add(mul(Z, s2 * 0.85 * Math.cos(tw)), add(mul(X, 0.3 + s2 * Math.sin(tw) * 0.6), [0, 0.45 + n * 0.04, 0]))), R = H * mix(0.21, 0.11, i / (k - 1)) * sz * 0.94 ** n
          const headP = mad(p, side, R * (0.55 + n * 0.12)), f = frame(headP, side), cl = spiroCloud(f, R, so.cup)
          if (clear(cl, p)) put = { t, p, side, R, headP, f, cl }
        }
        if (!put) continue
        const { t, p, side, R, headP, f, cl } = put; heads.push(cl)
        // The pedicel is a stem that grows out of the main stalk.
        stalk(ctx, m, [p, lerp(p, headP, 0.5), headP], r0 * 0.42, r0 * 0.36, { f0: t * 0.55, f1: t * 0.55 + 0.05, ph: 0.15, dark: 0.85, glow: 0.25, flare: 0, ribs: 0, sides: 6, inside: r0 * 0.5 })
        m.bind(t * 0.55, i / k); spiroHead(ctx.fork('sy' + i), m, f, R, { ...so, double: i < 2 && so.double, phase: i / k, hold: r0 * 0.36 })
      }
    } else {
      // Bouquet of staggered arching stalks each bearing a tilted spirograph star.
      const k = clamp(Math.round(g.arms), 2, 5)
      for (let i = 0; i < k; i++) {
        const q = k > 1 ? i / (k - 1) : 0, R0 = H * mix(0.26, 0.16, q) * sz / Math.max(1, k ** 0.22), h0 = H * mix(0.84, 0.48, q) * rng.range(0.92, 1.06), tilt0 = rng.range(0.65, 1.05)
        let put = null
        for (let n = 0; n < 12 && !put; n++) {
          const a = a0 + i * GOLDEN + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.45, out = [Math.cos(a), 0, Math.sin(a)], R = R0 * 0.94 ** n
          const h = h0 * (1 + (n % 3 - 1) * 0.07), sp = H * g.spread * mix(0.08, 0.34, q) + H * 0.035 * n, top = [out[0] * sp, h, out[2] * sp], face = norm(add(UP, mul(out, tilt0 + n * 0.05)))
          const pts = curve([[out[0] * r0, 0, out[2] * r0], [out[0] * sp * 0.35, h * 0.45, out[2] * sp * 0.35], [out[0] * sp * 0.82, h * 0.84, out[2] * sp * 0.82], mad(top, face, -R * 0.2), top], ctx.k(18, 8))
          const f = frame(top, face), cl = spiroCloud(f, R, so.cup), cane = { pts: even(pts, 30).slice(3), r: r0 }
          if (clear(cl, top) && heads.every(hd => far(cane.pts, hd, gap + r0))) put = { a, R, pts, f, cl, cane }
        }
        if (!put) continue
        const { a, R, pts, f, cl, cane } = put; heads.push(cl); canes.push(cane)
        stalk(ctx, m, pts, r0 * mix(1.1, 0.72, q), r0 * 0.45, { f0: 0, f1: 0.45, ph: a / TAU, dark: 0.8 })
        m.bind(0.45, a / TAU)
        spiroHead(ctx.fork('sb' + i), m, f, R, { ...so, double: i < 2 && so.double, phase: a / TAU, hold: r0 * 0.45 })
      }
    }
    m.at()
  },
})

// 8. PENROSE ROSETTES (penrose)
defineFamily({
  id: 'penrose', poster: 108, name: 'Penrose rosettes', habitat: 'dryland',
  echo: 'stonecrops, echeverias and agaves',
  about: 'Ground rosettes tiled from exact fat and thin Penrose rhombs that never repeat. Plump succulent pads and glowing star-crested diamonds fit together over a desert dome with sap-lit seams.',
  height: [0.3, 1.5], skins: { plain: 4, spotted: 2, mottled: 1 }, roots: { web: 2, sprawl: 1, none: 1 },
  nouns: ['rosette', 'mosaic', 'tile', 'rhomb', 'agave', 'tessera'],
  genes: {
    spread: [0.55, 1.15, 0.85, 'Width', 'shape'], dome: [0.38, 0.75, 0.55, 'Dome', 'shape'],
    spark: [0.35, 0.9], ring: [0.3, 0.85], run: [0.2, 0.65], signal: [0.15, 0.45], train: [1.5, 4], sharp: [0.35, 0.8],
    breath: [0.1, 0.4], beat: [0.05, 0.25], tempo: [0.1, 0.3], restless: [0, 0.2], wave: [0.15, 0.5],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H, lit } = ctx
    const plan = ctx.once('plan', r => r.weighted({ rosette: 3, tiered: 2.5, blooming: 2.6, patch: 2.2 }))
    const po = ctx.once('pen', r => ({ spines: r.chance(0.55), rot: r.range(0, TAU), depth: plan === 'patch' ? 4 : r.weighted({ 3: 3, 4: 1.5 }) }))
    const R = H * mix(0.55, 0.95, clamp(g.spread, 0.4, 1.3)), domeH = H * clamp(g.dome, 0.3, 0.85)
    roots(ctx, m, foot(R * 0.42))

    // The whole rosette is ground: bed and tiles swell up out of the earth under each point and the wind ripples them by their
    // distance from the middle, one law for all, so nothing slides.
    const wind = p => [H * 0.02, clamp(Math.hypot(p[0], p[2]) / R), po.rot / TAU]
    // Closed fleshy desert dome underneath the tiles so glowing seams shine between every rhomb; sealed underneath.
    // reach(u): how far out it spreads in each direction, u 0..1 round, as a flat skirt past the dome under tiles that overhang it.
    const bed = (rad, h, y0 = 0, bump = 0, reach = () => 0) => {
      const f = (x, z) => {
        const q = clamp(Math.hypot(x, z) / rad)
        return Math.max(0.004, y0 + h * (1 - q * q) ** 0.68 + bump * noise(x / rad * 3, z / rad * 3, po.rot) * (1 - q))
      }
      m.at().bind(0, 0); const t0 = m.solid.length, r0 = rad * 0.98, nv = ctx.k(16, 7), sk = 3 / nv
      surface(m, ctx.k(48, 20), nv, (u, v) => {
        const a = u * TAU, out = Math.max(reach(u), r0), r = v < sk ? mix(out, r0, v / sk) : (1 - v) / (1 - sk) * r0, x = Math.cos(a) * r, z = Math.sin(a) * r
        return [x, v === 0 ? Math.max(0, y0) : f(x, z), z]
      }, {
        loop: true, paint: (u, v, p) => { const [a, al, ph] = wind(p); m.root([p[0], 0, p[2]], UP, false).flex(a, al, ph).skin(0.35, 0.55).ink(pal.stemAt(0.06 + v * 0.16), 0.5 + 0.5 * v).glow(pal.glow, (0.28 + 0.22 * v) * lit) },
      })
      seal(m, t0)
      return f
    }
    // A bed and its tiles: the bed spreads under every tile, so those that overhang its dome rest on its skirt.
    const tiled = (rhombs, sc, rad, h, y0, bump, { spineAt = 0.7, ...o }) => {
      const bins = new Float64Array(48)
      for (const rh of rhombs) for (const [x, z] of rh.v) { const b = Math.floor(((Math.atan2(z, x) / TAU + 1) % 1) * 48) % 48, r = Math.hypot(x, z) * sc * 1.04; for (const d of [-2, -1, 0, 1, 2]) bins[(b + d + 48) % 48] = Math.max(bins[(b + d + 48) % 48], r) }
      const by = bed(rad, h, y0, bump, u => { const x = u * 48, i = Math.floor(x) % 48; return mix(bins[i], bins[(i + 1) % 48], x - Math.floor(x)) })
      for (const rh of rhombs) penroseTile(ctx, m, rh, { scale: sc, gap: 0.92, bedY: by, wind, spine: po.spines && rh.q > spineAt, ...o })
      return by
    }

    if (plan === 'tiered') {
      // Three stepped aperiodic Penrose terraces seated cleanly into each other like a desert pagoda.
      const tiers = [
        { rad: R * 0.98, y0: 0, h: domeH * 0.55, depth: 3, crop: 0.96, rot: po.rot },
        { rad: R * 0.66, y0: domeH * 0.32, h: domeH * 0.44, depth: 3, crop: 0.86, rot: po.rot + Math.PI / 5 },
        { rad: R * 0.38, y0: domeH * 0.58, h: domeH * 0.34, depth: 2, crop: 0.92, rot: po.rot + Math.PI * 2 / 5 },
      ]
      for (const [ti, T] of tiers.entries()) {
        tiled(penroseRhombs(T.depth, 0, 0, T.crop, T.rot), T.rad / T.crop, T.rad, T.h, T.y0, 0, { thick: H * mix(0.11, 0.085, ti / 2), tilt: 0.18, spineAt: 0.72 })
      }
    } else if (plan === 'blooming') {
      const baseR = R * 0.84
      tiled(penroseRhombs(3, 0, 0, 0.95, po.rot), baseR / 0.95, baseR, domeH * 0.58, 0, 0, { thick: H * 0.1, tilt: 0.2 })
      // Slender dryland flower scapes crowned with 5-fold Penrose star blossoms (5 fat + 5 thin rhombs). Each blossom is one
      // body on its scape top, every petal swaying by its distance from the middle.
      const scapes = rng.int(1, 3), starRhombs = penroseRhombs(1, 0, 0, 0.99, po.rot)
      for (let i = 0; i < scapes; i++) {
        const a = po.rot + i * GOLDEN, h = H * mix(0.98, 0.74, i / scapes), rSc = baseR * (i ? 0.22 : 0.04)
        const top = [Math.cos(a) * (rSc + H * 0.12), h, Math.sin(a) * (rSc + H * 0.12)], up = norm([Math.cos(a) * 0.65, 1, Math.sin(a) * 0.65])
        const pts = curve([[Math.cos(a) * rSc, domeH * 0.45, Math.sin(a) * rSc], [Math.cos(a) * (rSc + H * 0.05), h * 0.72, Math.sin(a) * (rSc + H * 0.05)], mad(top, up, -H * 0.06), top], ctx.k(16, 7))
        stalk(ctx, m, pts, H * 0.022, H * 0.011, { f0: 0.05, f1: 0.42, ph: a / TAU, flare: 0.3 })
        const fStar = frame(top, up), bR = H * mix(0.24, 0.16, i / scapes), sw = pw => { const l = toLocal(fStar, pw, bR); return [bR * 0.14, clamp(Math.hypot(l[0], l[2])), a / TAU] }
        calyx(ctx, m, fStar, bR * 0.45, { n: 5, len: 0.75, width: 0.25, flare: 0.85, dark: 0.72, glow: 0.3, fit: sw })
        m.at(fStar, 1).bind(0.42, a / TAU)
        for (const rh of starRhombs) {
          const V = rh.v.map(([x, z]) => [x * bR, z * bR]), fat = rh.type === 1
          surface(m, ctx.k(6, 3), ctx.k(6, 3), (u, v) => {
            const w0 = (1 - u) * (1 - v), w1 = u * (1 - v), w2 = u * v, w3 = (1 - u) * v
            const x = w0 * V[0][0] + w1 * V[1][0] + w2 * V[2][0] + w3 * V[3][0]
            const z = w0 * V[0][1] + w1 * V[1][1] + w2 * V[2][1] + w3 * V[3][1]
            const r = Math.hypot(x, z) / bR, e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI)
            return [x, bR * (0.28 * r ** 1.4 + (fat ? 0.07 : 0.11) * e), z]
          }, {
            thin: true, paint: (u, v, pt) => {
              const e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI), k2 = (1 - Math.abs(u + v - 1)) ** 3
              m.flex(bR * 0.14, clamp(Math.hypot(pt[0], pt[2]) / bR), a / TAU).skin(0.85, 0.85, 0.3).ink(fat ? pal.discAt(0.35 + e * 0.55) : pal.tip).glow(fat ? pal.glow : pal.glow2, (fat ? 0.4 + e * 0.45 : 0.65 + k2 * 0.35) * lit)
            },
          })
        }
        m.at()
      }
    } else if (plan === 'patch') {
      // Off-center aperiodic patch proving the tiling never repeats, draped over an undulating mound.
      const shiftA = rng.range(0, TAU), shiftR = rng.range(0.2, 0.38), cropR = 0.52
      const ox = Math.cos(shiftA) * shiftR, oz = Math.sin(shiftA) * shiftR
      tiled(penroseRhombs(4, ox, oz, cropR, po.rot), R / cropR, R, domeH * 0.85, 0, H * 0.08, { thick: H * 0.11, tilt: 0.14, spineAt: 0.78 })
    } else {
      // Monumental 5-fold aperiodic desert dome rosette.
      const depth = po.depth, cropR = depth === 4 ? 0.72 : 0.95
      tiled(penroseRhombs(depth, 0, 0, cropR, po.rot), R / cropR, R, domeH * 0.92, 0, 0, { thick: H * (depth === 4 ? 0.095 : 0.12), tilt: 0.22, spineAt: 0.68 })
    }
    m.at()
  },
})
