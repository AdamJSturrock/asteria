// Families of team groundcover: carpets that creep and fuse, reef flesh that opens and breathes, and plants that are only
// leaves. Bodies that lie on the ground or stack against each other share continuous stem or crown roots so nothing slips
// when the plant breathes, throbs, beats or sways.
import { defineFamily } from './registry.js'
import { add, clamp, cross, curve, dirToWorld, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU, toWorld } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ride } from '../parts/ride.js'
import { BACK, blade, cap, chains, colonise, faceFrame, frill, halfWidth, knot, leafUnit, lobe, midrib, pathLength, revolve, rooted, rosette, sampleGrid, seal, SHAPES, shield, stalk, tentacle, UP } from '../parts/groundcover.js'

const W = toWorld, D = dirToWorld
const radial = (f, a) => D(f, [Math.cos(a), 0, Math.sin(a)])
const around = (f, a) => D(f, [-Math.sin(a), 0, Math.cos(a)])

/** n petals round frame f (face +y), radius R: cup 0 flat .. 1.1 open chalice. Petals share the pivot/stem state already held. */
function corolla(ctx, m, f, R, { n = 6, cup = 0.4, w = 0.3, tone = 0, A = 0, al = [0, 1], ph = 0 } = {}) {
  const { pal } = ctx
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, rd = radial(f, a), tg = around(f, a)
    surface(m, ctx.k(6, 4), ctx.k(9, 5), (u, v) => {
      const x = (u - 0.5) * 2, r = R * (0.04 + 0.96 * v * Math.cos(cup * v)), y = R * 0.92 * v * Math.sin(cup * v), hw = R * w * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.7
      return add(add(mad(f.o, rd, r), mul(f.y, y + x * x * hw * 0.25)), mul(tg, x * hw))
    }, { thin: true, paint: (u, v, p) => { const x = Math.abs(u - 0.5) * 2; m.flex(A, mix(al[0], al[1], v), ph).skin(0.8, 0.6, 0.15).ink(ctx.mark(pal.discAt(clamp(0.1 + tone + v * 0.8)), p, v), 0.6 + 0.4 * v).glow(pal.glow, clamp((1 - smooth(0, 0.12, x)) * 0.45 * v + smooth(0.78, 1, v) * 0.55) * ctx.lit) } })
  }
}

/** Sculpted organic reef holdfast pad with scalloped clinging margin and optional curved buttress flanges. */
function holdfast(ctx, m, p, R, h, { n = 6, tone = 0.12, glow = 0.08, ph = 0, lobes = 0.24, flanges = false } = {}) {
  const { pal } = ctx, nu = ctx.k(32, 16), nvTop = 6, nv = nvTop + 2
  const sc = a => 1 + lobes * (0.62 * Math.sin(a * n + ph * 6) + 0.32 * Math.cos(a * Math.max(2, n - 2) - ph * 4) + 0.18 * Math.sin(a * (n + 3) + ph * 9))
  m.at()
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, j = Math.round(v * nv), rad = R * sc(a)
    if (j <= nvTop) {
      const q = j / nvTop, r = rad * q, rib = 1 + 0.12 * Math.cos(a * n + ph * 6) * q * (1 - q * 0.5)
      return [p[0] + Math.cos(a) * r, h * R * Math.cos(q * Math.PI * 0.5) ** 1.35 * rib, p[2] + Math.sin(a) * r]
    }
    if (j === nvTop + 1) return [p[0] + Math.cos(a) * rad * 0.5, 0, p[2] + Math.sin(a) * rad * 0.5]
    return [p[0], 0, p[2]]
  }, {
    loop: true, flip: true, paint: (u, v, q) => {
      const j = Math.round(v * nv), top = j <= nvTop ? 1 - j / nvTop : 0
      m.root([p[0], 0, p[2]], UP, false).bind(0, ph).flex(0, 0, ph).skin(0.45, 0.52).ink(ctx.mark(pal.stemAt(clamp(tone + top * 0.28)), q, 0.15), 0.52 + 0.48 * top).glow(pal.glow, glow * top * ctx.lit)
    },
  })
  if (flanges) {
    const k = Math.min(5, Math.max(3, Math.round(n * 0.75)))
    for (let i = 0; i < k; i++) {
      const a = i / k * TAU + ph * 5 + 0.3 * Math.sin(i * 2.7), rd = [Math.cos(a), 0, Math.sin(a)], tg = [-rd[2], 0, rd[0]]
      const l = R * (0.98 + 0.24 * Math.sin(i * 3.1 + ph * 9)), r0 = R * 0.16, bend = (i % 2 ? 1 : -1) * R * 0.16
      stalk(ctx, m, curve([
        [p[0] + rd[0] * R * 0.35, h * R * 0.55, p[2] + rd[2] * R * 0.35],
        [p[0] + rd[0] * l * 0.65 + tg[0] * bend, r0 * 0.52, p[2] + rd[2] * l * 0.65 + tg[2] * bend],
        [p[0] + rd[0] * l + tg[0] * bend * 1.3, r0 * 0.18, p[2] + rd[2] * l + tg[2] * bend * 1.3],
      ], 7), r0, r0 * 0.22, { f0: 0, f1: 0, ph, flare: 0.1, sides: 5, tone: [tone, tone + 0.18], glow: glow * 0.4, ground: false, soft: 0.42 })
    }
  }
}

// 1. NETCARPETS: threads that hunt over the ground for food and fuse where they meet.
defineFamily({
  id: 'netcarpet', name: 'Netcarpets', habitat: 'rot', echo: 'mycelium mats and slime moulds',
  about: 'A net of lit threads that creeps over the ground towards food, branching and fusing into loops. Where threads meet it swells into fruiting knots, and pulses of light run out along every strand from where it began.',
  height: [0.8, 2.4], skins: { plain: 3, mottled: 2, marbled: 2 }, nouns: ['net', 'mat', 'web', 'weft', 'lace', 'creep'],
  genes: {
    spread: [0.4, 1], knots: [0.3, 1, 0.6, 'Fruiting knots', 'shape'], fruit: [0.3, 1, 0.65, 'Fruit height', 'shape'],
    run: [0.75, 1], dots: [0.2, 0.7], signal: [0.3, 0.8], train: [2, 5], sharp: [0.45, 0.9], ring: [0, 0.3], breath: [0, 0.3], beat: [0, 0.25], restless: [0.1, 0.5], shy: [0.2, 0.9], sink: [0, 0.4],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ web: 3, fan: 2.5, ribbon: 2, islands: 2.5 }))
    const fk = ctx.once('fruit', r => r.weighted({ orbs: 2, stalks: 3, cups: 2, lanterns: 2 }))
    const R = H * 0.5, a0 = rng.range(0, TAU), ca = Math.cos(a0), sa = Math.sin(a0), o = rng.range(0, 50)
    const rot = (x, z) => [x * ca - z * sa, x * sa + z * ca], back = (x, z) => [x * ca + z * sa, -x * sa + z * ca]
    let inside, origins, extraFood = []
    if (plan === 'fan') {
      const w = 0.5 + 0.45 * g.spread; origins = [rot(-R * 0.95, 0)]
      inside = (x, z) => { const [u, v] = back(x, z), dx = u + R * 0.95, a = Math.atan2(v, dx); return dx > 0 && Math.abs(a) < w && Math.hypot(dx, v) < R * 1.95 * (0.85 + 0.15 * Math.sin(a * 6 + o)) }
    } else if (plan === 'ribbon') {
      const mid = u => R * 0.35 * Math.sin(u / R * 2.2 + o)
      origins = [rot(-R * 1.25, mid(-R * 1.25)), rot(R * 1.25, mid(R * 1.25))]
      inside = (x, z) => { const [u, v] = back(x, z); return Math.abs(u) < R * 1.3 && Math.abs(v - mid(u)) < R * (0.22 + 0.08 * Math.sin(u / R * 5 + o)) }
    } else if (plan === 'islands') {
      const k = rng.int(3, 4), C = Array.from({ length: k }, (_, i) => { const a = a0 + i / k * TAU + rng.range(-0.3, 0.3), d = R * rng.range(0.55, 0.85); return [Math.cos(a) * d, Math.sin(a) * d, R * rng.range(0.28, 0.42)] })
      const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) }
      origins = C.map(c => [c[0], c[1]])
      for (let i = 0; i < k; i++) {
        const A = C[i], B = C[(i + 1) % k]
        for (let s = 1; s <= 5; s++) extraFood.push([mix(A[0], B[0], s / 6), mix(A[1], B[1], s / 6)])
      }
      inside = (x, z) => C.some((c, i) => Math.hypot(x - c[0], z - c[1]) < c[2] || seg(x, z, c, C[(i + 1) % k]) < R * 0.065)
    } else {
      origins = [0, 1, 2].map(i => [Math.cos(a0 + i / 3 * TAU) * R * 0.3, Math.sin(a0 + i / 3 * TAU) * R * 0.3])
      inside = (x, z) => Math.hypot(x, z) < R * (1 + 0.25 * fbm(x / R * 1.6 + o, 0, z / R * 1.6, 3)) * (0.8 + 0.2 * g.spread)
    }
    const net = colonise(ctx.fork('net').rng, { inside, box: [-2 * R, -2 * R, 2 * R, 2 * R], origins, extraFood, step: R * 0.048, reach: R * 0.32, kill: R * 0.068, join: R * 0.16, food: 260 })
    const N = net.nodes, far = Math.max(...N.map(n => n.d)) || 1
    const rad = w => clamp(H * 0.0036 * w ** 0.42, H * 0.0026, H * 0.023), at = n => [n.p[0], rad(n.w) * 0.85, n.p[1]]
    const ink = w => () => lerp(pal.stemAt(0.45), pal.threadAt(0.2), smooth(28, 2, w))
    const thread = { f0: 0, f1: 0, flare: 0, sides: 6, ground: false, soft: 0.65, gloss: 0.68, glow: 0, base: 0.15, ridge: 0.86 }
    for (const c of chains(N)) {
      const n = c.length - 1, tip = !N[c[n]].kids.length, pts = curve(c.map(i => at(N[i])), Math.max(3, n * 2))
      const r = t => { const f = t * n, k = Math.min(n - 1, Math.floor(f)); return mix(rad(N[c[k]].w), rad(N[c[k + 1]].w), f - k) * (tip ? mix(1, 0.45, smooth(0.5, 1, t)) : 1) }
      stalk(ctx, m, pts, r, 0, { ...thread, cap: tip ? 'round' : 'none', run: t => mix(N[c[0]].d, N[c[n]].d, t) / far, ink: ink(N[c[1]].w) })
    }
    const fused = new Map()
    for (const [a, b] of net.joins) {
      const A = at(N[a]), B = at(N[b]), r = Math.min(rad(N[a].w), rad(N[b].w)) * 1.15, mid = lerp(A, B, 0.5)
      stalk(ctx, m, curve([A, [mid[0], mid[1] + r, mid[2]], B], 6), r, r, { ...thread, base: 0.34, cap: 'none', run: t => mix(N[a].d, N[b].d, t) / far, ink: ink(1) })
      fused.set(b, (fused.get(b) ?? 0) + 1)
    }
    const fr = ctx.fork('fruit').rng, dropP = rooted(PROFILES.drop, 0.45)
    const cupP = [[0, -0.14], [0.16, 0], [0.22, 0.65], [0.52, 1.15], [0.95, 1.65], [1.04, 1.82], [0.85, 1.78], [0.42, 1.4], [0, 1.22]]
    const lanP = [[0, -0.25], [0.3, 0], [0.78, 0.38], [1, 0.98], [0.84, 1.52], [0.34, 1.86], [0.12, 2.04], [0, 2.1]]
    // Fruiting organs on a knot share its ground-stem root [p[0], 0, p[2]] so clustered cups, orbs or lanterns never slip.
    const fruit = (p, s, ph, big) => {
      const n = big ? fr.int(4, 6) : fr.int(2, 3), gRoot = [p[0], 0, p[2]]
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU + fr.range(-0.3, 0.3), out = [Math.cos(a), 0, Math.sin(a)]
        const q = [p[0] + out[0] * s * (fk === 'orbs' ? 0.42 : 0.32), p[1], p[2] + out[2] * s * (fk === 'orbs' ? 0.42 : 0.32)]
        if (fk === 'stalks') {
          const lean = fr.range(0.14, 0.48), h = s * fr.range(2.8, 6.2) * g.fruit * (big ? 1.55 : 1), d = norm([out[0] * lean, 1, out[2] * lean]), r = s * 0.1
          const base = [q[0], Math.max(0.002, q[1] - s * 0.12), q[2]], pts = curve([base, mad(base, d, h * 0.5), add(mad(base, d, h), mul(out, h * 0.18))], 10), e = norm(sub(pts[10], pts[9]))
          stalk(ctx, m, pts, r, r * 0.58, { f0: 0, f1: 0.2, ph, flare: 0.3, sides: 6, tone: [0.4, 0.8], glow: 0.35, ground: false })
          m.at().root(pts[10], e, false).bind(0.2, ph); m.held = true
          turned(m, mad(pts[10], e, -r * 0.5), e, r * 1.75, dropP, { sides: ctx.sides(8), paint: v => m.flex(0, v, ph).skin(0.75, 0.85).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.45 + 0.55 * v) * ctx.lit) })
          m.held = false
        } else if (fk === 'orbs') {
          const k = s * mix(0.55, 0.3, i / Math.max(1, n - 1)) * (big ? 1.25 : 0.95) * fr.range(0.85, 1.1), d = norm([out[0] * 0.52, 1, out[2] * 0.52])
          const b = i === 0 && big ? [p[0], p[1] - k * 0.22, p[2]] : [q[0], q[1] - k * 0.24, q[2]], d0 = i === 0 && big ? UP : d
          m.at().root(gRoot, UP, false).bind(0, ph); m.held = true
          const t0 = m.solid.length
          tube(m, [b, mad(b, d0, k * 0.45), mad(b, d0, k * 0.85)], { sides: 5, cap: 'round', radius: () => k * 0.11, paint: t => m.flex(0, t * 0.5, ph).skin(0.6, 0.7).ink(pal.threadAt(t)).glow(pal.glow, 0.6 * ctx.lit) })
          seal(m, t0)
          turned(m, mad(b, d0, k * 0.52), d0, k * 0.4, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.flex(0, 0.5, ph).skin(0.6, 0.85).ink(pal.tip).glow(pal.glow2, 0.92 * ctx.lit) })
          m.glass(); turned(m, b, d0, k, PROFILES.ball, { sides: ctx.sides(12), paint: v => m.flex(0, v, ph).skin(0.88, 0.96, 0.38).ink(pal.nubAt(0.45 + v * 0.5)).glow(pal.glow, 0.11 * ctx.lit) }); m.glass(false)
          m.held = false
        } else if (fk === 'cups') {
          const k = s * mix(0.75, 0.42, i / Math.max(1, n - 1)) * (big ? 1.38 : 1), d = norm([out[0] * 0.45, 1, out[2] * 0.45])
          const baseC = [q[0], Math.max(0.002, q[1] - k * 0.22), q[2]]
          m.at().root(gRoot, UP, false).bind(0, ph); m.held = true
          turned(m, baseC, d, k, cupP, { sides: ctx.sides(14), section: (ang, v) => 1 + 0.16 * smooth(0.42, 0.9, v) * Math.sin(ang * 6 + i), paint: v => m.flex(k * 0.08, v, ph).skin(0.68, 0.72, 0.16).ink(v > 0.68 ? pal.discAt(clamp(1.65 - v)) : pal.backAt(clamp(0.25 + v * 0.6))).glow(pal.glow2, smooth(0.55, 1, v) * 0.9 * ctx.lit) })
          turned(m, mad(baseC, d, k * 1.12), d, k * 0.22, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.flex(k * 0.04, 0.5, ph).skin(0.75, 0.92).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
          m.held = false
        } else if (i < (big ? 3 : 1)) {
          const k = s * (big ? mix(1.25, 0.8, i / 2) : 0.95) * fr.range(0.85, 1.1), b = i ? [p[0] + out[0] * s * 0.55, p[1], p[2] + out[2] * s * 0.55] : p, b0 = [b[0], Math.max(0.002, b[1] - k * 0.15), b[2]]
          m.at().root(gRoot, UP, false).bind(0, ph); m.held = true
          const t0 = m.solid.length
          tube(m, [b0, [b[0], b[1] + k * 0.45, b[2]], [b[0], b[1] + k * 1.0, b[2]]], { sides: 5, cap: 'round', radius: () => k * 0.1, paint: t => m.flex(0, t * 0.5, ph).skin(0.6, 0.7).ink(pal.threadAt(t)).glow(pal.glow, 0.6 * ctx.lit) })
          seal(m, t0)
          turned(m, [b[0], b[1] + k * 0.72, b[2]], UP, k * 0.38, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.flex(0, 0.5, ph).skin(0.6, 0.85).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
          m.glass(); turned(m, b0, UP, k, lanP, { sides: ctx.sides(12), paint: v => m.flex(0, v, ph).skin(0.9, 0.95, 0.4).ink(pal.discAt(clamp(0.3 + v * 0.6))).glow(pal.glow, 0.1 * ctx.lit) }); m.glass(false)
          m.held = false
        }
      }
    }
    const sites = [...fused.keys(), ...N.map((n, i) => i).filter(i => N[i].kids.length > 1 && N[i].w > 6).sort((p, q) => N[q].w - N[p].w)], used = [], want = Math.round(3 + 12 * g.knots)
    for (const i of sites) {
      if (used.length >= want) break
      const p = at(N[i]); if (N[i].up < 0 || used.some(q => dist(q, p) < R * 0.24)) continue
      used.push(p); const s = rad(N[i].w) * 2.4 + H * 0.012
      knot(ctx, m, [p[0], 0, p[2]], s * 1.18, 0.44, { tone: 0.24, glow: 0.32, run: N[i].d / far, ribs: 8, ribDepth: 0.3 })
      fruit([p[0], s * 0.34, p[2]], s, N[i].d / far, false)
    }
    origins.forEach((q, i) => {
      const s = rad(N[i].w) * 2.8 + H * 0.02
      knot(ctx, m, [q[0], 0, q[1]], s * 1.24, 0.5, { tone: 0.2, glow: 0.4, ribs: 9, ribDepth: 0.3 })
      fruit([q[0], s * 0.4, q[1]], s * 1.1, 0, true)
    })
    m.at()
  },
})

// 2. GLOWMATS: a carpet of tiny rosettes heaped into waves.
defineFamily({
  id: 'mosscarpet', name: 'Glowmats', habitat: 'meadow', echo: 'cushion mosses and stonecrop mats',
  about: 'A living carpet of tiny lit rosettes that rolls over the ground in waves. Rosettes crowd and swell on the crests and shrink in the troughs, spore stalks stand up where the mat is oldest, and light runs across it like wind over grass.',
  height: [0.8, 2.2], skins: { plain: 3, mottled: 3, spotted: 1 }, nouns: ['mat', 'moss', 'carpet', 'tuft', 'cushion', 'pile'],
  genes: { coverDensity: [0.75, 1.25], swell: [0.4, 1, 0.7, 'Wave height', 'shape'], spores: [0, 1, 0.5, 'Spore stalks', 'shape'], run: [0.6, 1], signal: [0.15, 0.45], train: [1.5, 3.5], sharp: [0.2, 0.6], spark: [0, 0.5], restless: [0, 0.3], wave: [0.2, 0.7], breath: [0, 0.25], beat: [0, 0], shy: [0.2, 1], ripple: [0.3, 0.8] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, cd = clamp(g.coverDensity, 0.4, 1.35)
    const plan = ctx.once('plan', r => r.weighted({ dunes: 3, ripples: 2.5, cushions: 3, spiral: 2 }))
    const sh = ctx.once('outline', r => ({ k: r.int(2, 5), p: r.range(0, TAU), l: r.range(0.06, 0.15), tongue: r.chance(0.4) ? r.range(0.14, 0.26) : 0, n: r.int(5, 8), sharp: r.range(0.32, 0.85), rise: r.range(0.46, 0.86) }))
    const R = H * 0.5, a0 = rng.range(0, TAU), dir = [Math.cos(a0), Math.sin(a0)], o = rng.range(0, 50), A = R * mix(0.16, 0.26, g.swell)
    const edge = a => R * (1 + sh.l * Math.sin(a * sh.k + sh.p) + 0.1 * fbm(Math.cos(a) * 1.5 + o, 0, Math.sin(a) * 1.5, 3) + sh.tongue * Math.max(0, Math.cos(a - a0)) ** 3)
    const bumps = plan === 'cushions' ? Array.from({ length: rng.int(4, 7) }, () => { const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * R * 0.72; return [Math.cos(a) * d, Math.sin(a) * d, R * rng.range(0.22, 0.42), rng.range(0.7, 1.2)] }) : []
    const crest = (x, z) => {
      const n = fbm(x / R * 2 + o, 1, z / R * 2, 2), rr = Math.hypot(x, z) / R
      if (plan === 'dunes') return 0.5 + 0.5 * Math.sin((x * dir[0] + z * dir[1]) / R * 6.5 + n * 2.2)
      if (plan === 'ripples') return 0.5 + 0.5 * Math.cos(rr * 8.5 + n * 2)
      // Fade the spiral phase cleanly to zero at the centre pole so atan2(±0, ±0) can never tear the pole open.
      if (plan === 'spiral') return 0.5 + 0.5 * smooth(0, 0.22, rr) * Math.sin(rr * 7 - Math.atan2(z, x) * 3 + n * 2)
      let s = 0; for (const [bx, bz, br, bh] of bumps) s = Math.max(s, bh * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (br * br))); return clamp(s + n * 0.18)
    }
    const lift = (x, z, v) => smooth(1, 0.74, v) * (A * crest(x, z) + R * 0.072 * (1 - v * v) + R * 0.011 * (0.5 + 0.5 * fbm(x / R * 8.5 + o, 2, z / R * 8.5, 2)))
    const wave = (x, z) => plan === 'dunes' ? clamp(((x * dir[0] + z * dir[1]) / R + 1.5) / 3.0) : clamp(Math.hypot(x, z) / (R * 1.5))
    const spot = (a, v) => { if (v <= 0) return [0, lift(0, 0, 0), 0]; const r = v * edge(a), x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, lift(x, z, v), z] }
    // Precompute the exact top grid at a resolution fine enough that every triangle stays small and every rosette sits on real flesh.
    const nu = ctx.k(120, 96), nvTop = ctx.k(32, 22), nvBot = 4, nv = nvTop + nvBot, G = new Array((nvTop + 1) * nu)
    for (let j = 0; j <= nvTop; j++) for (let i = 0; i < nu; i++) G[j * nu + i] = spot(i / nu * TAU, j / nvTop)
    m.at()
    surface(m, nu, nv, (u, v) => {
      const i = Math.round(u * nu) % nu, j = Math.round(v * nv)
      if (j <= nvTop) return G[j * nu + i]
      if (j < nv) { const w = 1 - (j - nvTop) / nvBot, a = i / nu * TAU, r = edge(a) * w; return [Math.cos(a) * r, 0, Math.sin(a) * r] }
      return [0, 0, 0]
    }, {
      loop: true, flip: true, paint: (u, v, p) => {
        const j = Math.round(v * nv), c = crest(p[0], p[2])
        m.root([p[0], 0, p[2]], UP, false).bind(0, 0).flex(0, wave(p[0], p[2]), 0).skin(0.42, 0.16).ink(ctx.mark(pal.stemAt(clamp(0.12 + c * 0.32)), p, 0.3), j > nvTop ? 0.35 : 0.45 + 0.4 * c).glow(pal.glow, j > nvTop ? 0 : (1 - c) ** 3 * 0.16 * ctx.lit)
      },
    })
    // Every rosette and spore stalk shares the mat's ground-stem root [x, 0, z], so the whole living carpet breathes as one body.
    const matPt = (a, v) => sampleGrid(G, nu, nvTop, a / TAU, v)
    const matUp = (a, v) => { const e = 0.015, p = matPt(a, v), q = matPt(a + e, v), s = matPt(a, Math.min(1, v + e)); const cr = cross(sub(q, p), sub(s, p)); return Math.hypot(...cr) > 1e-6 ? norm(lerp(UP, norm(cr), 0.55)) : UP }
    const groundRoot = p => m.root([p[0], 0, p[2]], UP, false).bind(0, 0)
    const rr = ctx.fork('ros').rng, n = ctx.count(Math.round(310 * cd))
    const put = (a, v, s, c, eye, layers = null) => {
      const p = matPt(a, v), u = matUp(a, v)
      const f = frame(mad(p, u, -s * 0.04), u, [Math.cos(a), 0, Math.sin(a)])
      rosette(ctx, m, f, s, { n: sh.n, layers: layers ?? (s > R * 0.056 ? 2 : 1), rise: sh.rise, sharp: sh.sharp, tone: c * 0.32 - 0.1, phase: wave(p[0], p[2]), sway: 0.05, eye, hold: true, peg: true, rootAt: groundRoot })
    }
    for (let i = 0; i < n; i++) {
      const v = Math.sqrt((i + 0.5) / n) * 0.94, a = i * GOLDEN + rr.range(-0.2, 0.2), p = matPt(a, v), c = crest(p[0], p[2])
      put(a, v, R * 0.07 * (0.64 + 0.85 * c) * rr.range(0.84, 1.18) * (1 - 0.35 * smooth(0.8, 0.95, v)), c, rr.chance(0.32 + 0.48 * c) ? 0.92 : 0.22)
    }
    const tops = Array.from({ length: 180 }, () => { const a = rr.range(0, TAU), v = Math.sqrt(rr.next()) * 0.84, p = matPt(a, v); return { a, v, p, c: crest(p[0], p[2]) } }).sort((x, y) => y.c - x.c), big = []
    for (const t of tops) { if (big.length >= 5 + Math.round(5 * g.swell)) break; if (big.some(b => dist(b.p, t.p) < R * 0.26)) continue; big.push(t); put(t.a, t.v, R * rr.range(0.12, 0.165), 1, 1, 3) }
    const ns = Math.round(ctx.count(46) * g.spores), sr = ctx.fork('spore').rng, dropP = rooted(PROFILES.drop, 0.45)
    for (let i = 0, tries = 0; i < ns && tries < ns * 20 + 20; tries++) {
      const a = sr.range(0, TAU), v = Math.sqrt(sr.next()) * 0.84, b = matPt(a, v), c = crest(b[0], b[2]); if (c < 0.5) continue
      i++
      const h = R * sr.range(0.08, 0.18) * (0.65 + c), lean = norm([sr.range(-0.25, 0.25), 1, sr.range(-0.25, 0.25)]), base = [b[0], Math.max(0, b[1] - R * 0.03), b[2]], top = mad(b, lean, h)
      const pts = curve([base, b, mad(b, lean, h * 0.58), add(top, [lean[0] * h * 0.22, -h * 0.04, lean[2] * h * 0.22])], 10), e = norm(sub(pts[10], pts[9])), ph = wave(b[0], b[2]), sRoot = [b[0], 0, b[2]]
      m.at().root(sRoot, UP, false).bind(0, 0); m.held = true
      const t0 = m.solid.length
      tube(m, pts, { sides: ctx.sides(5), cap: 'round', radius: t => mix(R * 0.0045, R * 0.0025, t) * (1 + 0.6 * Math.exp(-t * 10)), paint: t => m.flex(h * 0.14, t * 0.9, ph).skin(0.45, 0.55).ink(pal.stemAt(clamp(0.5 + t * 0.35))).glow(pal.glow, smooth(0.45, 1, t) * 0.34 * ctx.lit) })
      seal(m, t0)
      turned(m, mad(pts[10], e, -R * 0.004), e, R * 0.009, dropP, { sides: ctx.sides(7), paint: q => m.flex(h * 0.14, mix(0.9, 1, q), ph).skin(0.7, 0.85).ink(pal.nubAt(0.4 + q * 0.6)).glow(pal.glow2, (0.45 + 0.55 * q) * ctx.lit) })
      m.held = false
    }
    m.at()
  },
})

// 3. RUNNERWEEDS: a mother plant walking out over the ground on runners.
defineFamily({
  id: 'runnerweed', name: 'Runnerweeds', habitat: 'meadow', echo: 'strawberry runners and spider plants',
  about: 'A mother rosette that throws lit runners out across the ground. Every node of a runner roots and raises a plantlet, smaller the further out it is, and the youngest tips lift and search for the next place to land.',
  height: [0.6, 1.8], skins: { plain: 3, mottled: 2, spotted: 2 }, nouns: ['runner', 'creeper', 'stolon', 'strider', 'walker'],
  genes: { arms: [3, 8, 5, 'Runners', 'shape'], spread: [0.5, 1], wander: [0.1, 0.8], tipSize: [0.8, 1.3], run: [0.6, 1], signal: [0.25, 0.7], train: [1.5, 4], dots: [0.2, 0.8], restless: [0.1, 0.5], breath: [0, 0.3], beat: [0, 0], shy: [0.1, 0.8] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, ts = clamp(g.tipSize, 0.6, 1.4)
    const plan = ctx.once('plan', r => r.weighted({ star: 3, chain: 2.5, branching: 2.5, spiral: 2 }))
    const lo = ctx.once('leaf', r => ({ shape: r.pick(['heart', 'round', 'kidney', 'lobed', 'fiddle', 'lance']), wide: r.range(0.82, 1.18), cup: r.range(0.12, 0.55), curl: r.range(-0.1, 0.42), arch: r.range(0.1, 0.45), veins: r.int(5, 8), depth: r.range(0.2, 0.42), lobes: r.int(2, 4), ruffle: r.range(0, 0.25), frills: r.int(3, 6), lit: r.range(0.55, 0.9) }))
    const spike = ctx.once('spike', r => r.weighted({ beads: 2.2, bells: 2.8, umbel: 2, none: 1.6 }))
    const R = H * 0.64 * mix(0.8, 1.18, g.spread), a0 = rng.range(0, TAU), S = H * 0.165 * ts, rr = H * 0.0066
    const dropP = rooted(PROFILES.drop, 0.55), bellP = [[0, -0.22], [0.14, 0], [0.46, 0.18], [0.72, 0.65], [0.95, 1.18], [1.05, 1.48], [0.92, 1.54], [0.62, 1.2], [0, 0.75]]
    // Each plantlet is stem-tissue rooted along its own vertical axis [p[0], y, p[2]] so leaves never beat against each other or the runner.
    const plantlet = (p, size, n, ph, age) => {
      const axisRoot = q => m.root([p[0], q[1], p[2]], UP, false).bind(0, ph)
      knot(ctx, m, p, size * 0.14, 0.65, { tone: 0.28, glow: 0.18, ribs: 5, bind: [0, ph] })
      for (let i = 0; i < 3; i++) {
        const a = ph * TAU + i / 3 * TAU + 0.4, d = [Math.cos(a), 0, Math.sin(a)], l = size * 0.34
        stalk(ctx, m, [[p[0], rr * 0.55, p[2]], [p[0] + d[0] * l * 0.5, rr * 0.28, p[2] + d[2] * l * 0.5], [p[0] + d[0] * l, rr * 0.1, p[2] + d[2] * l]], rr * 0.62, rr * 0.24, { f0: 0, f1: 0, ph, flare: 0, sides: 4, tone: [0.12, 0.35], ground: false, glow: 0, rootAt: (t, q) => [p[0], q[1], p[2]] })
      }
      for (let i = 0; i < n; i++) {
        const az = ph * TAU + i / n * TAU + rng.range(-0.14, 0.14), out = [Math.cos(az), 0, Math.sin(az)]
        const el = mix(1.12, 0.58, n > 1 ? i / (n - 1) : 0), Lp = size * rng.range(0.48, 0.78), L = size * mix(0.55, 0.82, age) * rng.range(0.86, 1.08)
        const end = [p[0] + out[0] * Lp * Math.cos(el), p[1] + Lp * Math.sin(el), p[2] + out[2] * Lp * Math.cos(el)], mid = [p[0] + out[0] * Lp * 0.22, p[1] + Lp * Math.sin(el) * 0.65, p[2] + out[2] * Lp * 0.22]
        m.at().root([p[0], 0, p[2]], UP, false).bind(0, ph)
        leafUnit(ctx, m, curve([p, mid, end], 6), L, { ...lo, arch: Math.min(lo.arch, (end[1] / L + 0.28) * 1.7) }, { face: UP, phase: ph, sway: 0.06, w: L * 0.032, nu: 10, nv: 14, turn: norm(add(out, [0, 0.38, 0])), hold: true, rootAt: axisRoot })
      }
    }
    const nr = plan === 'chain' ? rng.int(2, 3) : plan === 'star' ? clamp(Math.round(g.arms) + 1, 5, 8) : clamp(Math.round(g.arms), 3, 6)
    const nodes = plan === 'chain' ? rng.int(5, 7) : plan === 'star' ? rng.int(3, 4) : rng.int(3, 5), L0 = R / (nodes * 0.78)
    let made = 0
    const runner = (p0, h0, k, L1, ph, depth, f0) => {
      let p = p0, h = h0
      const path = [[p0[0], rr, p0[2]]], spots = []
      for (let j = 1; j <= k; j++) {
        const L = L1 * mix(1, 0.65, j / k); h += (plan === 'spiral' ? 0.38 : 0) + rng.range(-1, 1) * 0.45 * g.wander
        const q = [p[0] + Math.cos(h) * L, 0, p[2] + Math.sin(h) * L]
        for (let s = 1; s <= 6; s++) { const t = s / 6; path.push([mix(p[0], q[0], t), rr + Math.sin(Math.PI * t) * L * 0.14, mix(p[2], q[2], t)]) }
        spots.push({ q, j, h }); p = q
      }
      const tipEnd = [p[0] + Math.cos(h) * L1 * 0.32, L1 * 0.16, p[2] + Math.sin(h) * L1 * 0.32]
      path.push([mix(p[0], tipEnd[0], 0.55), rr + L1 * 0.045, mix(p[2], tipEnd[2], 0.55)], tipEnd)
      stalk(ctx, m, path, rr * (depth ? 0.8 : 1), rr * 0.52, { f0: 0, f1: 0, flare: 0, sides: 6, tone: [0.32, 0.68], ground: false, glow: 0, base: 0.2, ridge: 0.58, run: t => f0 + t * 0.5 })
      const e = norm(sub(tipEnd, path.at(-2)))
      m.at().root(tipEnd, e, false).bind(0, ph); m.held = true
      turned(m, mad(tipEnd, e, -rr * 0.4), e, rr * 1.75, dropP, { sides: ctx.sides(7), paint: v => m.flex(0, v, ph).skin(0.75, 0.88).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.5 + 0.5 * v) * ctx.lit) })
      m.held = false
      for (const { q, j, h: hh } of spots) {
        const age = 1 - j / (k + 1)
        plantlet(q, S * mix(0.36, 0.78, age) * (depth ? 0.78 : 1), Math.max(2, Math.round(2 + 3 * age)), (ph + j * 0.23) % 1, age)
        if (plan === 'branching' && depth === 0 && j < k && made < 5 && rng.chance(0.55)) { made++; runner(q, hh + rng.sign() * rng.range(0.75, 1.2), Math.max(2, k - j), L1 * 0.76, ph + 0.37, 1, f0 + 0.5 * j / k) }
      }
    }
    plantlet([0, 0, 0], S * 1.42, rng.int(7, 9), 0, 1)
    for (let i = 0; i < nr; i++) { const h = a0 + i / nr * TAU + rng.range(-0.22, 0.22); runner([Math.cos(h) * S * 0.1, 0, Math.sin(h) * S * 0.1], h, nodes, L0, i / nr, 0, 0) }
    // Gracefully arching flower stalk(s) with stem bracts and fuller glowing alien blossoms.
    if (spike !== 'none') {
      const nSpikes = spike === 'bells' && rng.chance(0.45) ? 2 : 1
      for (let sk = 0; sk < nSpikes; sk++) {
        const sa = a0 + 2 + sk * 2.5, sph = 0.3 + sk * 0.4, o = [Math.cos(sa), 0, Math.sin(sa)], hh = H * rng.range(0.48, 0.72) * (sk ? 0.72 : 1), sweep = spike === 'bells' ? 0.3 : 0.22
        const P = stalk(ctx, m, curve([[0, 0, 0], [o[0] * H * 0.03, hh * 0.38, o[2] * H * 0.03], [o[0] * H * (0.09 + sweep * 0.5), hh * 0.82, o[2] * H * (0.09 + sweep * 0.5)], [o[0] * H * (0.12 + sweep), hh - H * sweep * (spike === 'bells' ? 0.48 : 0.16), o[2] * H * (0.12 + sweep)]], 22), H * 0.014, H * 0.006, { f0: 0, f1: 0.45, ph: sph, ribs: 5, glow: 0.35, base: 0.12, tone: [0.15, 0.72] }), N = P.length - 1
        for (let b = 0; b < 2; b++) {
          const t = 0.3 + b * 0.2, j = Math.round(t * N), ax = norm(sub(P[j + 1], P[j - 1])), brD = norm(add(ax, mul(radial(frame(P[j], ax), b * 3.1 + sa), 0.75)))
          m.at().root(P[j], UP, false).bind(0.45 * t, sph)
          blade(ctx, m, faceFrame(P[j], brD, UP), H * 0.068, { shape: 'lance', wide: 0.72, cup: 0.35, lit: 0.55, tone: 0.1, pleat: 0 }, { phase: sph, sway: 0.04, hold: true, nu: 5, nv: 7 })
        }
        if (spike === 'umbel') {
          const b = P[N], eTip = norm(sub(P[N], P[N - 1])), umF = frame(b, eTip)
          m.at().root(b, UP, false).bind(0.45, sph); m.held = true
          turned(m, mad(b, eTip, -H * 0.008), eTip, H * 0.011, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.flex(0, 0, sph).skin(0.6, 0.8).ink(pal.stemAt(0.75)).glow(pal.glow, 0.45 * ctx.lit) })
          for (let k = 0; k < 4; k++) {
            const ka = k / 4 * TAU + sa, ky = norm(add(radial(umF, ka), mul(eTip, -0.35)))
            blade(ctx, m, faceFrame(mad(b, eTip, -H * 0.005), ky, mul(eTip, -1)), H * 0.046, { shape: 'lance', wide: 0.7, cup: 0.3, lit: 0.45, tone: 0, pleat: 0 }, { phase: sph, sway: 0.03, hold: true, nu: 4, nv: 6 })
          }
          const nu = 8
          for (let i = 0; i < nu; i++) {
            const inner = i < 2, a = (inner ? i * Math.PI : (i - 2) / (nu - 2) * TAU) + sa
            const d = norm(add(mul(radial(umF, a), inner ? 0.32 : 0.92), mul(eTip, inner ? 0.95 : 0.65))), L = H * (inner ? 0.078 : 0.095), e = mad(b, d, L), t0 = m.solid.length
            tube(m, [mad(b, d, -H * 0.003), mad(mad(b, d, L * 0.52), eTip, H * 0.018), e], { sides: 4, cap: 'round', radius: t => H * 0.0032 * (1 - t * 0.35), paint: () => m.flex(0, 0, sph).skin(0.5, 0.5).ink(pal.stemAt(0.7)).glow(pal.glow, 0.25 * ctx.lit) })
            seal(m, t0)
            turned(m, mad(e, d, -H * 0.006), d, H * 0.007, PROFILES.ball, { sides: 6, paint: () => m.flex(0, 0, sph).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) })
            rosette(ctx, m, frame(mad(e, d, -H * 0.004), d), H * (inner ? 0.04 : 0.036), { n: 5, layers: 2, rise: 0.68, sharp: 0.78, tone: 0.4, phase: sph, sway: 0.04, eye: 1, hold: true })
          }
          m.held = false
        } else for (let i = 0; i < 8; i++) {
          const t = mix(0.52, 0.96, i / 7), j = Math.min(N - 1, Math.round(t * N)), c = P[j], e = norm(sub(P[j + 1], P[j])), a = i * 2.4, rd = norm(add(D(frame(c, e), [Math.cos(a), 0, Math.sin(a)]), mul(e, 0.3)))
          m.at().root(c, UP, false).bind(0.45 * t, sph); m.held = true
          if (spike === 'beads') {
            turned(m, c, rd, H * 0.012 * (1.35 - t * 0.55), PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0, v, sph).skin(0.75, 0.92).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, (0.55 + 0.45 * v) * ctx.lit) })
          } else {
            const q = mad(c, rd, H * 0.038), down = norm([rd[0] * 0.25, -1, rd[2] * 0.25]), s = H * 0.025 * (1.25 - t * 0.4), t0 = m.solid.length
            tube(m, [c, mad(mad(c, rd, H * 0.024), UP, H * 0.008), q], { sides: 4, cap: 'round', radius: () => H * 0.0026, paint: () => m.flex(0, 0, sph).skin(0.5, 0.5).ink(pal.stemAt(0.7)).glow(pal.glow, 0.2 * ctx.lit) })
            seal(m, t0)
            turned(m, mad(q, down, -s * 0.14), down, s, bellP, { sides: ctx.sides(12), paint: v => m.flex(s * 0.16, Math.min(1, v * 1.4), sph).skin(0.82, 0.72, 0.2).ink(pal.discAt(clamp(0.2 + v * 0.7))).glow(pal.glow2, smooth(0.55, 1, v) * 0.88 * ctx.lit) })
          }
          m.held = false
        }
      }
    }
    m.at()
  },
})

// 4. FAIRYRINGS: caps in rings round a dead heart.
defineFamily({
  id: 'ringfairy', name: 'Fairyrings', habitat: 'rot', echo: 'fairy ring mushrooms',
  about: 'Rings of lit caps that widen outward year by year from a dead, blackened centre. A glowing cord runs under each ring and joins every stalk, and the old inner rings stand dark and withered inside the young ones.',
  height: [0.8, 2.4], skins: { plain: 3, mottled: 2, spotted: 2 }, nouns: ['ring', 'circle', 'round', 'dance', 'cap', 'crown'],
  genes: { arms: [1, 3, 2, 'Rings', 'shape'], tipSize: [0.7, 1.3], spread: [0.3, 1], ring: [0.5, 1], run: [0.3, 0.8], signal: [0.3, 0.8], train: [1, 3], spark: [0.1, 0.5], breath: [0, 0.3], beat: [0, 0], shy: [0.2, 1], shut: [0, 0.5] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, ts = clamp(g.tipSize, 0.5, 1.4)
    const plan = ctx.once('plan', r => r.weighted({ single: 2, nested: 3, arc: 2.5, spiral: 2, oval: 2 }))
    const cs = ctx.once('cap', r => {
      const k = r.weighted({ bell: 2, parasol: 2.5, funnel: 2.5, cone: 2, plate: 2 })
      const base = {
        bell: { tall: 0.86, lip: 0.28, thick: 0.16, wave: 0.42, flute: 0.16, flutes: r.int(8, 14) },
        parasol: { tall: 0.24, umbo: 0.82, lip: 0.06, thick: 0.1, wave: 0.55, flute: 0.18, flutes: r.int(10, 16) },
        funnel: { tall: 0.04, dip: 0.92, lip: -0.45, thick: 0.12, wave: 0.7, flute: 0.16, flutes: r.int(8, 14) },
        cone: { tall: 1.32, lip: 0.08, thick: 0.2, wave: 0.35, flute: 0.18, flutes: r.int(7, 12) },
        plate: { tall: 0.12, wave: 1.05, thick: 0.08, lip: -0.14, flute: 0.2, flutes: r.int(8, 14) },
      }[k]
      return { k, ...base, waves: r.int(4, 8), gills: r.int(22, 36), veil: r.chance(0.58), stem: r.range(1.6, 2.9) * (k === 'cone' ? 1.2 : 1), lean: r.range(0.1, 0.34), cluster: r.range(0.18, 0.48), rim: r.range(0.38, 0.78) }
    })
    const R = H * 0.5 * mix(0.84, 1.16, g.spread), Rc0 = H * 0.05 * ts, a0 = rng.range(0, TAU), ex = plan === 'oval' ? rng.range(0.58, 0.76) : 1, cr = ctx.fork('ring').rng, spots = []
    if (plan === 'spiral') {
      for (let s = 0.28; s < 1 && spots.length < 52;) {
        const a = a0 + s * 3 * Math.PI, rc = Rc0 * mix(0.45, 1.12, s), x = Math.cos(a) * R * s, z = Math.sin(a) * R * s
        if (spots.every(q => Math.hypot(q.x - x, q.z - z) > (q.rc + rc) * 1.22)) spots.push({ x, z, rc, age: s, ph: s, ring: 0, a })
        s += rc * 3.1 / (R * (1 + s * 3 * Math.PI))
      }
    } else {
      const rings = plan === 'nested' ? clamp(Math.round(g.arms) + 1, 2, 3) : 1
      for (let i = 0; i < rings; i++) {
        const q = (i + 1) / rings, r = R * mix(0.44, 1, q), span = plan === 'arc' ? rng.range(1.1, 1.6) * Math.PI : TAU, rc = Rc0 * mix(0.55, 1.08, q), n = clamp(Math.floor(span * r * Math.sqrt(ex) / (rc * 3.3)), 5, 16)
        for (let j = 0; j < n; j++) {
          const a = a0 + (j + (span < TAU ? 0.5 : cr.range(-0.18, 0.18))) / n * span, rj = r * cr.range(0.92, 1.08), x = Math.cos(a) * rj, z = Math.sin(a) * rj * ex, rci = rc * cr.range(0.68, 1.22)
          if (spots.every(p => Math.hypot(p.x - x, p.z - z) > (p.rc + rci) * 1.22)) spots.push({ x, z, rc: rci, age: q, ph: j / n, ring: i, a })
        }
      }
    }
    const placed = []
    // Cap and hanging veil are stem-tissue rooted on the stalk apex so breathing, beating or swaying never parts or clips them.
    const mushroom = (x, z, rc, age, ph, hScale = 1) => {
      const out = norm([x, 0, z]), old = 1 - age, hs = rc * cs.stem * hScale * cr.range(0.88, 1.16), d = norm(add(UP, mul(out, cs.lean * (0.5 + age * 0.5) + old * 0.38))), rs = rc * 0.14, b = [x, 0, z], top = mad(b, d, hs)
      const pts = curve([b, add(mad(b, d, hs * 0.5), mul(out, -hs * cs.lean * 0.2)), top], 10), e = norm(sub(pts[10], pts[9]))
      const P = stalk(ctx, m, [...pts, mad(top, e, rc * cs.thick * 0.45)], rs * 1.25, rs * 0.85, { f0: 0, f1: 0.22, ph, flare: 0.7, sides: 8, tone: [0.15, 0.55], glow: 0.3 * age, dark: mix(0.45, 1, age) })
      const veil = cs.veil && age > 0.45, C = { ...cs, stem: rs * 0.8 / rc, tone: -0.15 * old, dark: mix(0.35, 1, age), glow: mix(0.12, 0.95, age), rim: cs.rim * age }
      if (veil && (cs.k === 'parasol' || cs.k === 'bell')) {
        const j = Math.round((P.length - 1) * 0.72), ax = norm(sub(P[j + 1], P[j - 1]))
        frill(ctx, m, frame(P[j], ax), rs * 0.7, rs * 2.0, { k: 6, amp: 0.18, droop: 0.45, rise: -0.1, tone: 0.35, phase: ph, sway: 0.06, glow: 0.38 * age, bind: [0.22 * 0.72, ph] })
      }
      m.at().root(top, e, false).bind(0.22, ph); m.held = true
      const pos = cap(ctx, m, frame(top, e, out), rc, C, { phase: ph, sway: 0.035, al: veil ? [0, 0.45] : [0, 1], hold: true })
      if (veil) for (let i = 0, n = ctx.count(7) + 2; i < n; i++) {
        const pBot = pos((i + 0.5) / n * TAU, 0.54), p = mad(pBot, UP, rc * cs.thick * 0.1), L = Math.min(rc * cr.range(0.45, 0.95), p[1] * 0.75)
        if (L > rc * 0.15) tentacle(ctx, m, p, [0, -1, 0], L, rc * 0.02, { hold: true, amp: rc * 0.035, al: [0.45, 1], phase: ph, curl: 0.1, knob: 2, sides: 4, seg: 6, glow: 0.85 })
      }
      m.held = false
      placed.push({ x, z, rc, hs })
    }
    let made = 0
    for (const s of spots) {
      mushroom(s.x, s.z, s.rc, s.age, s.ph, 1); made++
      if (made < 48 && cr.chance(cs.cluster)) {
        // Companion baby cap stands cleanly beside and below the primary cap so no two caps ever collide.
        const oa = s.a + cr.sign() * cr.range(0.9, 1.8), rc2 = s.rc * cr.range(0.42, 0.58), off = (s.rc + rc2) * 0.95
        const nx = s.x + Math.cos(oa) * off, nz = s.z + Math.sin(oa) * off
        if (placed.every(q => Math.hypot(q.x - nx, q.z - nz) > (q.rc + rc2) * 0.92 || q.hs > rc2 * cs.stem * 1.45)) { mushroom(nx, nz, rc2, s.age, s.ph + 0.2, 0.72); made++ }
      }
    }
    const cordR = H * 0.0052, cord = (list, closed) => {
      if (list.length < 3) return
      const pts = []
      for (let i = 0; i < list.length; i++) {
        const s = list[i], nxt = list[(i + 1) % list.length]
        pts.push([s.x, cordR * 0.48, s.z])
        if (closed || i < list.length - 1) {
          const mx = (s.x + nxt.x) * 0.5, mz = (s.z + nxt.z) * 0.5, w = 0.06 * Math.sin(i * 3.7 + a0)
          pts.push([mx * (1 + w), cordR * 0.45, mz * (1 + w)])
        }
      }
      if (closed) pts.push(pts[0])
      stalk(ctx, m, curve(pts, pts.length * 2), t => cordR * (0.78 + 0.34 * Math.sin(t * list.length * TAU) ** 2), 0, { f0: 0, f1: 0, flare: 0, sides: 5, ground: false, glow: 0, base: 0.3, ridge: 0.62, tone: [0.45, 0.65], run: t => t })
    }
    if (plan === 'spiral') cord(spots, false)
    else for (let i = 0; i < 3; i++) { const list = spots.filter(s => s.ring === i).sort((p, q) => p.a - q.a); if (list.length) cord(list, plan !== 'arc') }
    // The dead heart: a darkened ribbed husk, fallen stalks with withered caps and dying mycelial spokes reaching outward.
    knot(ctx, m, [0, 0, 0], R * 0.16, 0.34, { tone: 0.02, dark: 0.35, glow: 0.08, ribs: 7, ribDepth: 0.24 })
    for (let i = 0, n = rng.int(4, 7); i < n; i++) {
      const a = rng.range(0, TAU), d = [Math.cos(a), 0, Math.sin(a)], l = R * rng.range(0.15, 0.3), r = R * 0.012, s = R * 0.04
      stalk(ctx, m, [[d[0] * s, r * 0.45, d[2] * s], [d[0] * (s + l * 0.5) + d[2] * l * 0.08, r * 0.55, d[2] * (s + l * 0.5) - d[0] * l * 0.08], [d[0] * (s + l), r * 0.4, d[2] * (s + l)]], r, r * 0.6, { f0: 0, f1: 0, flare: 0, sides: 6, dark: 0.3, glow: 0, ground: false, soft: 0.1, gloss: 0.1, flat: 0.8 })
    }
    for (let i = 0, n = rng.int(2, 3); i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.35, 0.35), out = [Math.cos(a), 0, Math.sin(a)], rc = Rc0 * rng.range(0.55, 0.82), l = R * rng.range(0.14, 0.24), r = rc * 0.13
      const endY = rc * Math.max(0.55, (cs.tall ?? 0.45) * 0.68), end = [out[0] * l, endY, out[2] * l], dir = norm(add(mul(UP, 0.76), mul(out, 0.65)))
      const deadPts = curve([[out[0] * R * 0.04, 0, out[2] * R * 0.04], [out[0] * l * 0.55, r * 0.85, out[2] * l * 0.55], mad(end, dir, -rc * 0.25), end], 10)
      stalk(ctx, m, [...deadPts, mad(end, dir, rc * cs.thick * 0.4)], r * 1.1, r * 0.85, { f0: 0, f1: 0, flare: 0.2, sides: 6, dark: 0.32, glow: 0, ground: false, soft: 0.15, gloss: 0.15 })
      m.at().root(end, dir, false).bind(0, 0); m.held = true
      cap(ctx, m, frame(end, dir, out), rc, { ...cs, stem: 0.12, dark: 0.3, glow: 0.08, rim: 0, tone: -0.2 }, { sway: 0, hold: true })
      m.held = false
    }
    for (let i = 0, n = rng.int(4, 7); i < n; i++) {
      const a = rng.range(0, TAU), d = [Math.cos(a), 0, Math.sin(a)], l = R * rng.range(0.26, 0.52)
      stalk(ctx, m, curve([[d[0] * R * 0.04, H * 0.0014, d[2] * R * 0.04], [d[0] * l * 0.5 + d[2] * l * 0.15, H * 0.0014, d[2] * l * 0.5 - d[0] * l * 0.15], [d[0] * l, H * 0.0014, d[2] * l]], 10), H * 0.0028, H * 0.0016, { f0: 0, f1: 0, flare: 0, sides: 4, ground: false, glow: 0, base: 0.38, ridge: 0.4, tone: [0.5, 0.6], run: t => t * 0.5 })
    }
    m.at()
  },
})

// 5. FLUTEDANEMONES: a striped column opening into a fluted, tentacled disc.
defineFamily({
  id: 'flutedanemone', name: 'Flutedanemones', habitat: 'reef', water: true, echo: 'plumose and tube anemones',
  about: 'A fleshy column striped with light opens into a deeply fluted disc. Rings of curling tentacles stand on the flutes, a lit throat glows at the centre, and the whole crown leans and returns with the surge.',
  height: [0.4, 1.6], skins: { plain: 3, banded: 3, spotted: 1 }, nouns: ['anemone', 'flute', 'column', 'trumpet', 'polyp'],
  genes: { arms: [1, 6, 3, 'Columns', 'shape'], tendrils: [24, 56], tendrilLength: [0.5, 1.4], curl: [0.2, 1.1], flutes: [5, 11, 8, 'Flutes', 'shape'], ring: [0.3, 1], wave: [0.3, 0.9], signal: [-0.6, -0.15], beat: [0, 0.3], breath: [0.1, 0.5], restless: [0.2, 0.7], run: [0.2, 0.7], shy: [0.4, 1.2], shut: [0.3, 0.8], coil: [0.3, 0.8] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ solitary: 2.5, cluster: 3, trumpet: 2, twin: 2 }))
    const so = ctx.once('anem', r => ({ nf: Math.round(g.flutes), flare: r.range(0.3, 0.85), droop: r.range(0, 0.45), ruff: r.range(0.08, 0.2), inner: r.chance(0.6), stripe: r.range(0.3, 0.7), knob: r.range(1.4, 2.3), cdir: r.chance(0.65) ? -1 : 1 }))
    const a0 = rng.range(0, TAU), drift = ctx.drift
    const mouthP = [[0, -0.15], [1, 0], [1.04, 0.16], [0.82, 0.38], [0.42, 0.35], [0, 0.14]]
    // Disc, tentacles and mouth are stem-tissue rooted on the column apex with its bind, so column and crown breathe and sway as one.
    const crown = (f, rc, Rd, fb, ph, key, trumpet, seg = 10) => {
      const pr = ctx.fork(key).rng, nf = so.nf, Lt = Rd * mix(0.38, 0.88, g.tendrilLength / 1.4), T = Rd + Lt, A = T * 0.12, kd = Rd / T, lift = trumpet ? 1.25 : so.flare
      const dpos = (a, v) => { const r = mix(rc * 0.82, Rd, v) * (1 + so.ruff * v * v * Math.cos(a * nf)), y = Rd * (lift * 0.52 * v ** 1.4 - so.droop * 0.22 * v ** 3 + so.ruff * 1.35 * v * v * Math.sin(a * nf)); return W(f, [Math.cos(a) * r, y, Math.sin(a) * r]) }
      m.at().root(f.o, f.y, false).bind(fb, ph); m.held = true
      surface(m, ctx.k(nf * 10, 30), ctx.k(10, 5), (u, v) => dpos(u * TAU, v), { loop: true, thin: true, paint: (u, v, p) => { const a = u * TAU; m.flex(A, v * kd, ph).skin(0.72, 0.75, 0.22).ink(ctx.mark(pal.discAt(clamp(0.1 + v * 0.7 + 0.16 * Math.sin(a * nf))), p, v), 0.6 + 0.4 * v).glow(pal.glow, clamp((1 - smooth(0, 0.2, v)) * 0.85 + Math.abs(Math.cos(a * nf)) ** 14 * v * 0.45) * ctx.lit) } })
      const nt = ctx.count(Math.round(g.tendrils * clamp(Rd / (H * 0.26), 0.4, 1))) + 4
      for (let i = 0; i < nt; i++) {
        const a = (i + 0.5) / nt * TAU, b = dpos(a, 0.95), out = norm(sub(dpos(a, 1), dpos(a, 0.9))), tan = norm(sub(dpos(a + 0.02, 1), dpos(a - 0.02, 1)))
        // Outer tentacles always sweep cleanly outward/upward, clear of the inner ring.
        tentacle(ctx, m, b, out, Lt * pr.range(0.78, 1.08), Rd * 0.036, { hold: true, amp: A, al: [kd * 0.95, 1], phase: ph, curl: g.curl * (trumpet ? -0.55 : -0.45 * Math.abs(so.cdir)), bend: tan, knob: so.knob, tone: 0.12, glow: 0.68, sides: 6, seg })
      }
      if (so.inner) for (let i = 0, ni = Math.round(nt * 0.55); i < ni; i++) {
        const a = (i + 0.25) / ni * TAU, b = dpos(a, 0.48), up = norm(add(f.y, mul(norm(sub(dpos(a, 0.55), dpos(a, 0.45))), 0.42))), tan = norm(sub(dpos(a + 0.02, 0.48), dpos(a - 0.02, 0.48)))
        tentacle(ctx, m, b, up, Lt * 0.38, Rd * 0.026, { hold: true, amp: A, al: [kd * 0.48, kd * 0.48 + 0.38 * Lt / T], phase: ph, curl: 0.45, bend: tan, knob: 1.7, tone: 0.32, glow: 0.78, sides: 5, seg: Math.min(7, seg) })
      }
      turned(m, f.o, f.y, rc * 0.65, mouthP, { sides: ctx.sides(14), section: t => 1 + 0.24 * Math.cos(2 * t) + 0.14 * Math.cos(t * Math.max(6, nf)), paint: v => m.flex(A, 0, ph).skin(0.75, 0.88).ink(pal.throat).glow(pal.glow2, (0.45 + 0.55 * v) * ctx.lit) })
      m.held = false
    }
    const column = (base, top, rc, Rd, ph, key, trumpet = false, f0 = 0, pts0 = null, seg = 10) => {
      const side = norm([top[2] - base[2] + 0.01, 0, -(top[0] - base[0])]), sway = H * rng.range(-0.04, 0.04)
      const pts = pts0 ?? curve([base, add(lerp(base, top, 0.36), mad(mul(side, sway), drift, H * 0.018)), add(lerp(base, top, 0.72), mad(mul(side, -sway * 0.6), drift, H * 0.025)), top], 16)
      const rCol = t => rc * (trumpet ? mix(1.08, 0.78, t) : (0.94 + 0.14 * Math.sin(t * Math.PI) + 0.16 * smooth(0.76, 1, t)))
      const f1 = f0 + 0.28, P = stalk(ctx, m, pts, rCol, 0, { f0, f1, ph, ribs: so.nf * 2, deep: 0.14, stripe: so.stripe, flare: f0 ? 0.12 : 0.58, sides: 16, cap: 'none', tone: [0.1, 0.55], glow: 0.12, soft: 0.64, gloss: 0.75 })
      crown(frame(P.at(-1), norm(sub(P.at(-1), P.at(-2))), [Math.cos(ph * TAU), 0, Math.sin(ph * TAU)]), rCol(1), Rd, f1, ph, key, trumpet, seg)
    }
    const lean = () => norm([drift[0] * 0.24 + rng.range(-0.12, 0.12), 1, drift[2] * 0.24 + rng.range(-0.12, 0.12)])
    if (plan === 'cluster') {
      const k = clamp(Math.round(g.arms), 3, 5), placed = []
      holdfast(ctx, m, [0, 0, 0], H * 0.22, 0.34, { n: so.nf, tone: 0.14, ph: 0.2, lobes: 0.28, flanges: true })
      for (let i = 0; i < k; i++) {
        const a = a0 + i / k * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)], q = i / Math.max(1, k - 1)
        const b = [out[0] * H * 0.1, 0, out[2] * H * 0.1], h = H * mix(0.66, 0.36, q) * rng.range(0.9, 1.08), d = norm(add(lean(), mul(out, mix(0.45, 0.78, q))))
        const top = mad(b, d, h); let Rd = H * mix(0.155, 0.11, q)
        for (const q0 of placed) Rd = Math.min(Rd, Math.max(H * 0.072, (dist(top, q0.top) - q0.Rd * 1.8) / 1.85))
        placed.push({ top, Rd }); column(b, top, H * mix(0.056, 0.036, q), Rd, 0.2, 'c' + i, false, 0, null, k > 3 ? 8 : 10)
      }
    } else if (plan === 'twin') {
      const fork = [0, H * 0.26, 0], rc = H * 0.062
      holdfast(ctx, m, [0, 0, 0], rc * 2.5, 0.36, { n: so.nf, tone: 0.12, ph: 0.2, lobes: 0.28, flanges: true })
      stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.13, 0], fork], 8), rc * 1.38, rc * 1.2, { f0: 0, f1: 0.12, ph: 0.2, ribs: so.nf * 2, deep: 0.13, stripe: so.stripe, flare: 0.42, sides: 16, tone: [0.1, 0.35], glow: 0, soft: 0.6, gloss: 0.75 })
      for (const s of [-1, 1]) {
        const o = [Math.cos(a0) * s, 0, Math.sin(a0) * s], top = add(fork, add(mul(o, H * 0.28), [0, H * (s > 0 ? 0.38 : 0.26), 0]))
        column(fork, top, rc * 0.9, H * 0.16, 0.2, 't' + s, false, 0.12, curve([fork, add(fork, add(mul(o, H * 0.11), [0, H * 0.14, 0])), top], 12))
      }
    } else {
      const tr = plan === 'trumpet', h = H * (tr ? 0.66 : 0.58), rc = H * (tr ? 0.052 : 0.075)
      holdfast(ctx, m, [0, 0, 0], rc * 2.4, 0.35, { n: so.nf, tone: 0.12, ph: 0.2, lobes: 0.28, flanges: true })
      column([0, 0, 0], mul(lean(), h), rc, H * (tr ? 0.21 : 0.28), 0.2, 's', tr)
    }
    m.at()
  },
})

// 6. DISCANEMONES: flat discs furred with short tentacles.
defineFamily({
  id: 'discanemone', name: 'Discanemones', habitat: 'reef', water: true, echo: 'carpet anemones and mushroom corals',
  about: 'Flat discs pressed to the ground, furred with short bulbous tentacles in rings of colour round a lit mouth. The margins lift and ripple, and some discs stand on short stalks over the others like plates set out to dry.',
  height: [0.5, 1.6], skins: { plain: 3, banded: 2, spotted: 2 }, nouns: ['disc', 'carpet', 'plate', 'anemone', 'pad'],
  genes: { arms: [1, 6, 3, 'Discs', 'shape'], coverDensity: [0.7, 1.3], ring: [0.5, 1], signal: [-0.5, -0.1], train: [1.5, 3], run: [0.2, 0.6], spark: [0.1, 0.5], breath: [0, 0.3], beat: [0.1, 0.4], tempo: [0.1, 0.3], shy: [0.3, 1], shrink: [0.6, 1], restless: [0.1, 0.4] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, cd = clamp(g.coverDensity, 0.4, 1.35)
    const plan = ctx.once('plan', r => r.weighted({ carpet: 2.5, overlap: 3, pads: 2.5, lobed: 2 }))
    const dz = ctx.once('disc', r => ({ prof: r.pick(['bead', 'nub', 'club', 'bulb']), bands: r.int(3, 6), lit: r.range(0.5, 0.95), ruff: r.range(0.065, 0.12), nr: r.int(6, 14), len: r.range(0.056, 0.095) }))
    const PROF = rooted({ ...PROFILES, bulb: [[0.35, 0], [0.45, 1.15], [0.76, 1.85], [0.78, 2.48], [0.42, 2.98], [0, 3.15]] }[dz.prof], 0.95)
    const mouthP = [[0, -0.35], [1, 0], [1.06, 0.26], [0.78, 0.48], [0.36, 0.36], [0, 0.14]]
    // One watertight closed fleshy disc with grid triangles fine enough that every short tentacle anchors cleanly into its surface.
    const disc = (c, Rd, up, lobes, ph, key, fb = 0, single = false) => {
      const dr = ctx.fork(key).rng, f = frame(c, up, [Math.cos(ph * TAU), 0, Math.sin(ph * TAU)]), th = Rd * 0.115
      const rim = a => Rd * (1 + (lobes ? 0.19 * Math.cos(a * lobes) : 0) + 0.05 * Math.sin(a * 3 + ph * 9))
      const topY = (a, v) => Rd * (0.14 * (1 - v * v * 0.72) + dz.ruff * smooth(0.42, 1, v) * Math.sin(a * dz.nr + ph * 7) + 0.092 * v ** 3)
      const P = (a, v, y) => W(f, [Math.cos(a) * v * rim(a), y, Math.sin(a) * v * rim(a)])
      const nu = single ? ctx.k(108, 84) : ctx.k(68, 48), nvTop = single ? ctx.k(22, 16) : ctx.k(16, 10), nvBot = single ? ctx.k(16, 14) : ctx.k(12, 8), nv = nvTop + 1 + nvBot
      const Gtop = new Array((nvTop + 1) * nu)
      for (let j = 0; j <= nvTop; j++) for (let i = 0; i < nu; i++) { const a = i / nu * TAU, v = j / nvTop; Gtop[j * nu + i] = P(a, v, topY(a, v)) }
      m.at()
      surface(m, nu, nv, (u, v) => {
        const i = Math.round(u * nu) % nu, j = Math.round(v * nv), a = i / nu * TAU
        if (j <= nvTop) return Gtop[j * nu + i]
        if (j === nvTop + 1) return P(a, 1.015, topY(a, 1) - th * 0.26)
        const w = 1 - (j - nvTop - 1) / nvBot
        return P(a, w, topY(a, w) - th * (0.45 + 0.55 * (1 - w * w)))
      }, {
        loop: true, flip: true, paint: (u, v, p) => {
          const j = Math.round(v * nv), under = j > nvTop + 1, rv = under ? 1 - (j - nvTop - 1) / nvBot : Math.min(1, j / nvTop), a = u * TAU
          const stripe = 0.09 * Math.cos(a * dz.nr) * smooth(0.16, 0.88, rv)
          m.root(c, up, false).bind(fb, ph).flex(0, rv, ph).skin(0.64, 0.68, 0.16).ink(ctx.mark(under ? pal.backAt(clamp(0.24 + rv * 0.42)) : pal.discAt(clamp(0.14 + rv * 0.72 + stripe)), p, rv), 0.58 + 0.42 * rv).glow(pal.glow, under ? 0 : clamp((1 - smooth(0.05, 0.22, rv)) * 0.72 + smooth(0.86, 1, rv) * 0.48) * ctx.lit)
        },
      })
      // Tentacles and mouth share the disc's stem root and bind, and every tentacle embeds proportionally into the exact top triangle.
      m.at().root(c, up, false).bind(fb, ph); m.held = true
      const n = ctx.count(Math.round(440 * (Rd / (H * 0.4)) ** 2 * cd))
      for (let i = 0; i < n; i++) {
        const v = Math.sqrt((i + 0.5) / n) * 0.98, a = i * GOLDEN; if (v < 0.16) continue
        const band = Math.floor(v * dz.bands), alt = band % 2, edge = v > 0.84
        const surfP = sampleGrid(Gtop, nu, nvTop, a / TAU, v), d = norm(add(f.y, mul(radial(f, a), v * 0.52)))
        const s = Rd * dz.len * (0.76 + 0.48 * Math.sin(Math.PI * v)) * (edge ? 1.42 : alt ? 0.84 : 1.18) * dr.range(0.86, 1.14) * 0.46
        const p = mad(surfP, d, -s * 0.3)
        turned(m, p, d, s, PROF, { sides: ctx.sides(5), paint: q => m.flex(s * 1.1, q, ph + v * 0.4).skin(0.78, 0.8).ink(alt ? pal.nubAt(clamp(0.2 + q * 0.74)) : pal.discAt(clamp(0.36 + q * 0.54))).glow(pal.glow2, q > 0.45 && (alt || edge || band === dz.bands - 1) ? dz.lit * q * ctx.lit : 0) })
      }
      turned(m, mad(Gtop[0], f.y, -Rd * 0.025), f.y, Rd * 0.12, mouthP, { sides: ctx.sides(12), section: t => 1 + 0.36 * Math.cos(2 * t) + 0.12 * Math.cos(6 * t), paint: q => m.flex(0, q, ph).skin(0.72, 0.9).ink(pal.throat).glow(pal.glow2, (0.48 + 0.52 * q) * ctx.lit) })
      m.held = false
    }
    const sessile = (x, z, Rd, lobes, ph, key, single = false) => {
      // Short muscular pedal column entering squarely through the underside at +0.145*Rd into the closed disc lens.
      stalk(ctx, m, [[x, 0, z], [x, Rd * 0.08, z], [x, Rd * 0.145, z], [x, Rd * 0.22, z]], Rd * 0.58, Rd * 0.46, { f0: 0, f1: 0, ph, flare: 0.35, ribs: 10, deep: 0.08, sides: 16, cap: 'none', tone: [0.06, 0.28], glow: 0, soft: 0.58 })
      disc([x, Rd * 0.12, z], Rd, UP, lobes, ph, key, 0, single)
    }
    const a0 = rng.range(0, TAU)
    if (plan === 'carpet' || plan === 'lobed') sessile(0, 0, H * 0.42, plan === 'lobed' ? rng.int(3, 5) : 0, 0.1, 'd', true)
    else {
      const k = clamp(Math.round(g.arms), 3, 5), pads = plan === 'pads', placed = []
      holdfast(ctx, m, [0, 0, 0], H * 0.24, 0.22, { n: 7, tone: 0.1, glow: 0.05, ph: 0.1, lobes: 0.22 })
      for (let i = 0; i < k; i++) {
        const q = i / Math.max(1, k - 1), a = a0 + i / k * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)]
        const Rd = H * (pads ? mix(0.22, 0.135, q) : mix(0.26, 0.15, q))
        // Short fleshy reef pedestals with flared anemone waists so discs nestle in layered tiers, never perched on thin poles.
        const h = pads ? H * mix(0.08, 0.22, q) * rng.range(0.88, 1.12) : i === 0 ? 0 : H * mix(0.065, 0.15, q)
        const dd = i === 0 && !pads ? 0 : H * (pads ? mix(0.14, 0.34, q) : mix(0.22, 0.36, q))
        const tilt = pads ? Math.min(rng.range(0.1, 0.26), Math.max(0.04, (h - Rd * 0.05) / (Rd * 1.35))) : 0.1 * q
        const b = [out[0] * dd, 0, out[2] * dd], up = norm(add(UP, mul(out, tilt))), ph = i / k
        if (placed.some(p => Math.hypot(p.x - b[0], p.z - b[2]) < (p.Rd + Rd) * 0.8 && Math.abs(p.h - h) < H * 0.055)) continue
        placed.push({ x: b[0], z: b[2], Rd, h })
        if (h <= 0) { sessile(b[0], b[2], Rd, 0, ph, 'd' + i); continue }
        const fb = pads ? 0.16 : 0.06, top = [b[0] + out[0] * h * 0.06, h, b[2] + out[2] * h * 0.06]
        const c = mad(top, up, -Rd * 0.085)
        // Stalk passes cleanly through the disc underside (+0.025*Rd) and ends deep inside the lens (+0.085*Rd).
        const rCol = t => Rd * mix(0.46, 0.38, t) * (1 - 0.16 * Math.sin(Math.PI * t))
        stalk(ctx, m, curve([b, [b[0], h * 0.45, b[2]], mad(top, up, -Rd * 0.06), top], 14), rCol, 0, { f0: 0, f1: fb, ph, flare: 0.62, ribs: 8, deep: 0.07, sides: 14, cap: 'none', tone: [0.08, 0.44], glow: 0.1, soft: 0.62 })
        disc(c, Rd, up, 0, ph, 'd' + i, fb)
      }
    }
    m.at()
  },
})

// 7. ANEMONEBLOOMS: a flower whose petals run out into tentacles.
defineFamily({
  id: 'anemoneflower', name: 'Anemoneblooms', habitat: 'bloom', echo: 'windflowers and sea anemones',
  about: 'A flower that is also an anemone. Every petal runs out into soft lit tentacles, a ring of stinging stamens rises from the mouth at its heart, and the bloom feeds on what the wind brings it.',
  height: [0.4, 1.4], skins: { plain: 3, banded: 2, spotted: 2 }, nouns: ['bloom', 'windflower', 'star', 'cup', 'anemone'],
  genes: { arms: [1, 5, 2, 'Blooms', 'shape'], petals: [5, 11, 7, 'Petals', 'tips'], tendrilLength: [0.6, 1.5], curl: [0.3, 1.1], tipSize: [0.8, 1.3], ring: [0.3, 0.9], wave: [0.3, 0.8], restless: [0.3, 0.8], breath: [0, 0.35], beat: [0.1, 0.4], shy: [0.3, 1.2], shut: [0.3, 0.8], coil: [0.2, 0.7], run: [0.3, 0.8] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, ts = clamp(g.tipSize, 0.6, 1.4)
    const plan = ctx.once('plan', r => r.weighted({ single: 3, nodding: 2.5, umbel: 2, clump: 2.5 }))
    const bo = ctx.once('bloom', r => ({ style: r.weighted({ star: 3.5, chalice: 2.5, reflexed: 2 }), np: Math.round(g.petals), nf: r.int(2, 4), w: r.range(0.23, 0.34), stam: r.int(9, 16), knob: r.range(1.4, 2.3) }))
    const lo = ctx.once('leaf', r => ({ shape: r.pick(['lobed', 'lance', 'fiddle', 'arrow']), wide: r.range(0.7, 1.05), cup: r.range(0.1, 0.45), curl: r.range(0, 0.38), arch: r.range(0.28, 0.72), veins: r.int(5, 9), depth: r.range(0.25, 0.42), lobes: r.int(2, 4), lit: 0.5 }))
    const a0 = rng.range(0, TAU)
    // Closed fleshy calyx-receptacle enclosing the stalk end so the bloom can never float or show an open ring.
    const recepP = [[0, -0.95], [0.48, -0.55], [0.95, 0], [1.06, 0.24], [0.85, 0.5], [0.44, 0.62], [0, 0.54]]
    const bloom = (f, R, fb, ph, key) => {
      const br = ctx.fork(key).rng, Lp = R * 0.64, Lt = R * 0.68 * g.tendrilLength, T = Lp + Lt, A = T * 0.14, kp = Lp / T
      // Open alien silhouettes: starry wide petals, graceful open chalice, or dramatic reflexed sweep — never a shut ball.
      const cupK = { star: 0.32, chalice: 0.72, reflexed: -0.4 }[bo.style]
      m.at().root(f.o, f.y, false).bind(fb, ph); m.held = true
      turned(m, f.o, f.y, R * 0.145, recepP, { sides: ctx.sides(12), section: t => 1 + 0.14 * Math.cos(t * bo.np), paint: v => m.flex(A, 0, ph).skin(0.68, 0.88).ink(v < 0.38 ? pal.stemAt(0.55) : pal.throat).glow(pal.glow2, smooth(0.35, 1, v) * 0.9 * ctx.lit) })
      for (let i = 0; i < 5; i++) {
        const a = (i + 0.5) / 5 * TAU, y = norm(add(radial(f, a), mul(f.y, -0.45)))
        blade(ctx, m, faceFrame(mad(f.o, f.y, -R * 0.04), y, mul(f.y, -1)), R * 0.36, { shape: 'lance', wide: 0.85, cup: 0.35, lit: 0.25, tone: -0.1, pleat: 0 }, { phase: ph, amp: A, al: [0, 0.2], hold: true, nu: 4, nv: 6 })
      }
      for (let i = 0; i < bo.np; i++) {
        const a = i / bo.np * TAU + br.range(-0.08, 0.08), rd = radial(f, a), tg = around(f, a)
        const pp = (x, v) => {
          const ang = cupK * (bo.style === 'chalice' ? v * (1.26 - 0.6 * v) : v)
          const r = R * 0.02 + Lp * v * Math.cos(ang), y = Lp * v * Math.sin(ang) + R * 0.03
          const hw = R * bo.w * Math.sin(Math.PI * clamp(0.1 + v * 0.84)) ** 0.65 * (1 - 0.12 * v), dy = x * x * hw * 0.28 * (bo.style === 'chalice' ? -1 : 1)
          return add(add(mad(f.o, rd, r), mul(f.y, y + dy)), mul(tg, x * hw))
        }
        surface(m, ctx.k(8, 4), ctx.k(12, 6), (u, v) => pp((u - 0.5) * 2, v), { thin: true, paint: (u, v, p) => { const x = Math.abs(u - 0.5) * 2; m.flex(A, v * kp, ph).skin(0.84, 0.62, 0.18).ink(ctx.mark(pal.discAt(clamp(0.12 + v * 0.76 + x * 0.1)), p, v), 0.6 + 0.4 * v).glow(pal.glow, clamp((1 - smooth(0, 0.15, x)) * 0.64 * v + smooth(0.8, 1, v) * 0.58) * ctx.lit) } })
        for (let j = 0; j < bo.nf; j++) {
          const x = bo.nf > 1 ? (j / (bo.nf - 1) - 0.5) * 1.2 : 0, b = pp(x, 0.91), d = norm(sub(pp(x, 1), pp(x, 0.86)))
          tentacle(ctx, m, b, d, Lt * br.range(0.82, 1.15), R * 0.035, { hold: true, amp: A, al: [kp * 0.91, 1], phase: ph, curl: (bo.style === 'reflexed' ? -0.82 : 0.42) * g.curl, bend: tg, knob: bo.knob, tone: 0.3, glow: 0.82, sides: 5, seg: 10 })
        }
      }
      for (let i = 0; i < bo.stam; i++) {
        const a = (i + 0.5) / bo.stam * TAU, b = mad(mad(f.o, radial(f, a), R * 0.07), f.y, R * 0.04), d = norm(add(f.y, mul(radial(f, a), 0.46)))
        tentacle(ctx, m, b, d, R * br.range(0.28, 0.44), R * 0.018, { hold: true, amp: A, al: [0.03, 0.03 + 0.34 * kp], phase: ph, curl: 0.35, bend: around(f, a), knob: 2.2, tone: 0.5, glow: 0.92, sides: 5, seg: 6 })
      }
      m.held = false
    }
    const stem = (pts, R, ph, key, f0 = 0, r = H * 0.013) => {
      const f1 = f0 + 0.42, P = stalk(ctx, m, pts, r, r * 0.64, { f0, f1, ph, ribs: 5, glow: 0.22, tone: [0.1, 0.7] })
      bloom(frame(P.at(-1), norm(sub(P.at(-1), P.at(-2))), [Math.cos(ph * TAU), 0, Math.sin(ph * TAU)]), R, f1, ph, key)
      return P
    }
    // Basal rosette leaves are stem-tissue rooted on the central vertical axis [0, y, 0] so they never beat against the stalk.
    const axisRoot = q => m.root([0, q[1], 0], UP, false).bind(0, 0.2)
    for (let i = 0, n = rng.int(4, 6), Ls = H * 0.27; i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.14, 0.14), out = [Math.cos(a), 0, Math.sin(a)], el = rng.range(0.45, 0.8), Lp = Ls * 0.36
      const end = [out[0] * Lp * Math.cos(el), Lp * Math.sin(el), out[2] * Lp * Math.cos(el)]
      m.at().root([0, 0, 0], UP, false).bind(0, 0.2)
      leafUnit(ctx, m, curve([[0, 0, 0], [end[0] * 0.4, end[1] * 0.7, end[2] * 0.4], end], 6), Ls * rng.range(0.82, 1.08), lo, { face: UP, phase: 0.2, sway: 0.07, w: H * 0.0075, nu: 12, nv: 18, turn: norm(add(out, [0, 0.38, 0])), hold: true, rootAt: axisRoot })
    }
    const R = H * 0.2 * ts, o = [Math.cos(a0 + 1), 0, Math.sin(a0 + 1)]
    if (plan === 'nodding') {
      stem(curve([[0, 0, 0], [0, H * 0.42, 0], add(mul(o, H * 0.1), [0, H * 0.76, 0]), add(mul(o, H * 0.24), [0, H * 0.8, 0]), add(mul(o, H * 0.32), [0, H * 0.66, 0])], 20), R * 1.08, 0.2, 'b')
    } else if (plan === 'umbel') {
      const P = stalk(ctx, m, curve([[0, 0, 0], [o[0] * H * 0.03, H * 0.3, o[2] * H * 0.03], [0, H * 0.56, 0]], 16), H * 0.015, H * 0.011, { f0: 0, f1: 0.28, ph: 0.2, ribs: 5, glow: 0.22, tone: [0.1, 0.6] }), top = P.at(-1)
      m.at().root(top, UP, false).bind(0.28, 0.2); m.held = true
      for (let i = 0; i < 4; i++) { const a = a0 + (i + 0.5) / 4 * TAU, rd = [Math.cos(a), 0, Math.sin(a)], y = norm(add(rd, [0, 0.38, 0])); blade(ctx, m, faceFrame(top, y, UP), H * 0.09, { shape: 'lance', wide: 0.85, cup: 0.3, arch: 0.45, lit: 0.35, tone: -0.08, pleat: 0 }, { phase: 0.2, sway: 0.05, hold: true, nu: 5, nv: 7 }) }
      m.held = false
      for (let i = 0, k = rng.int(3, 4); i < k; i++) {
        const a = a0 + i / k * TAU, d = norm([Math.cos(a) * 0.95, 1.05, Math.sin(a) * 0.95]), L = H * rng.range(0.24, 0.32)
        stem(curve([top, mad(top, d, L * 0.55), add(mad(top, d, L), [0, L * 0.14, 0])], 10), R * 0.64, 0.2, 'u' + i, 0.28, H * 0.008)
      }
    } else if (plan === 'clump') {
      for (let i = 0, k = clamp(Math.round(g.arms), 2, 4); i < k; i++) {
        const a = a0 + i / k * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], h = H * mix(0.82, 0.48, i / Math.max(1, k - 1)), b = mul(out, H * 0.025)
        // Gently S-curved stems so blooms open proudly with graceful organic sweep and clear air between neighbors.
        stem(curve([b, add(add(mul(out, H * 0.06), mul(side, H * 0.035 * (i % 2 ? 1 : -1))), [0, h * 0.44, 0]), add(mul(out, H * 0.21), [0, h * 0.84, 0]), add(mul(out, H * 0.27), [0, h, 0])], 16), R * mix(0.92, 0.7, i / Math.max(1, k - 1)), 0.2, 'c' + i)
      }
    } else {
      stem(curve([[0, 0, 0], [o[0] * H * 0.04, H * 0.38, o[2] * H * 0.04], [-o[0] * H * 0.01, H * 0.68, -o[2] * H * 0.01], add(mul(o, H * 0.04), [0, H * 0.82, 0])], 18), R, 0.2, 'b')
    }
    m.at()
  },
})

// 8. FILAMENTCUPS: cups rimmed with fine lit filaments.
defineFamily({
  id: 'filamentcup', name: 'Filamentcups', habitat: 'reef', water: true, echo: 'cup corals and feather-duster worms',
  about: 'Thin-walled cups on fleshy stalks, each rimmed with a fringe of fine lit filaments that comb the water. A pool of light sits in every cup, and the cups bud from one another or nest one inside the next.',
  height: [0.4, 1.4], skins: { plain: 3, banded: 2, marbled: 2 }, nouns: ['cup', 'goblet', 'chalice', 'fringe', 'urn'],
  genes: { coverDensity: [0.6, 1.35], tendrilLength: [0.55, 1.3], spread: [0.35, 1], run: [0.4, 0.9], dots: [0.3, 0.8], signal: [0.2, 0.6], ring: [0.3, 0.9], breath: [0, 0], beat: [0, 0], restless: [0.3, 0.85], shy: [0.4, 1.2], shrink: [0.5, 1], coil: [0.3, 0.8] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, cd = clamp(g.coverDensity, 0.4, 1.4)
    const plan = ctx.once('plan', r => r.weighted({ goblet: 2.5, cluster: 3, nested: 2, sessile: 2.5, budding: 2 }))
    const co = ctx.once('cup', r => ({ k: r.weighted({ goblet: 3, bowl: 2, trumpet: 2, barrel: 1.5 }), el: r.range(0.22, 1.05), wave: r.chance(0.5) ? r.range(0.28, 0.9) : 0, waves: r.int(4, 9), pool: r.chance(0.8), deep: r.range(0.8, 1.35), ribs: r.int(8, 14) }))
    // Closed thick-walled cup: bottom pole [0, -R*0.07] -> outer wall -> lip -> inner wall -> floor pole [0, floor].
    const NO = 14, mirror = j => j < NO ? j : j < NO + 2 ? NO - 1 : Math.max(0, 2 * NO - j)
    const prof = (R, D, rs) => {
      const w = R * 0.052, base = {
        goblet: [[rs, -R * 0.04], [rs * 1.6, D * 0.1], [R * 0.5, D * 0.38], [R * 0.86, D * 0.76], [R, D]],
        bowl: [[rs, -R * 0.04], [rs * 2, D * 0.08], [R * 0.7, D * 0.42], [R * 0.95, D * 0.82], [R, D]],
        trumpet: [[rs, -R * 0.04], [rs * 1.3, D * 0.25], [R * 0.4, D * 0.62], [R * 0.75, D * 0.9], [R * 1.05, D]],
        barrel: [[rs, -R * 0.04], [rs * 1.8, D * 0.06], [R * 0.95, D * 0.4], [R * 0.95, D * 0.8], [R * 0.78, D]],
      }[co.k]
      const out = [[0, -R * 0.07], ...curve(base, NO - 2)], top = out.at(-1), inn = out.slice(3, -1).reverse().map(([r, y]) => [Math.max(R * 0.02, r - w), y + w * 0.3])
      return [...out, [top[0] + w * 0.4, top[1] + w * 0.8], [top[0] - w * 0.5, top[1] + w], ...inn, [0, inn.at(-1)[1] - w * 0.2]]
    }
    // Each cup ring swells radially about its own height on the cup axis (part=0), and rim filaments share the rim's axis root.
    const cupAt = (f, R, fb, ph, key, rs, filScale = 1, minEl = 0) => {
      const cr = ctx.fork(key).rng, D = R * co.deep * (co.k === 'bowl' ? 0.62 : 1), P = prof(R, D, rs)
      const lift = (a, j) => co.wave ? co.wave * R * 0.075 * Math.sin(a * co.waves) * smooth(6, 13, mirror(j)) : 0
      const el = Math.max(co.el, minEl), curlOut = minEl > 0 ? -0.18 : -0.38
      m.at()
      revolve(m, f, P, ctx.k(36, 14), {
        shape: (a, v, j) => { const k = mirror(j) / (NO - 1); return [1 + (j < NO ? 0.032 * Math.cos(a * co.ribs) * smooth(0.1, 0.8, k) : 0), lift(a, j)] },
        paint: (a, v, p, j) => {
          const inner = j > NO + 1, k = mirror(j) / (NO - 1), rib = j < NO ? Math.abs(Math.cos(a * co.ribs * 0.5)) ** 10 * 0.22 : 0
          m.root(W(f, [0, P[j][1], 0]), f.y, false).bind(fb, ph).flex(0, 0, ph).skin(0.7, 0.8, 0.2).ink(ctx.mark(inner ? pal.discAt(clamp(k * 0.8)) : pal.backAt(clamp(0.2 + k * 0.7)), p, k), inner ? 0.45 + 0.55 * k : 0.85).glow(inner ? pal.glow2 : pal.glow, clamp(inner ? (1 - k) ** 2 * 0.85 : smooth(0.85, 1, k) * 0.45 + rib * k) * ctx.lit)
        },
      })
      if (co.pool) {
        const y = D * 0.55, q = P.slice(NO + 2).reduce((b, p) => Math.abs(p[1] - y) < Math.abs(b[1] - y) ? p : b), rr = q[0] * 1.04
        surface(m, ctx.k(24, 10), 3, (u, v) => W(f, [Math.cos(u * TAU) * rr * v, q[1], Math.sin(u * TAU) * rr * v]), { loop: true, glass: true, flip: true, paint: (u, v) => m.root(W(f, [0, q[1], 0]), f.y, false).bind(fb, ph).flex(0, 0, ph).skin(0.9, 0.95, 0.3).ink(pal.discAt(0.2)).glow(pal.glow2, (0.52 + 0.38 * (1 - v)) * ctx.lit) })
        const fy = P.at(-1)[1], pearlRoot = W(f, [0, fy, 0])
        m.at().root(pearlRoot, f.y, false).bind(fb, ph); m.held = true
        turned(m, W(f, [0, fy - R * 0.025, 0]), f.y, R * 0.14, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0, 0, ph).skin(0.7, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * ctx.lit) })
        m.held = false
      }
      const rim = P[NO], rimAxis = W(f, [0, rim[1], 0]), nf = ctx.count(Math.round(mix(26, 58, cd / 1.4) * clamp(R / (H * 0.2), 0.45, 1.02)))
      m.at().root(rimAxis, f.y, false).bind(fb, ph); m.held = true
      for (let i = 0; i < nf; i++) {
        const a = (i + cr.range(0, 0.5)) / nf * TAU, b = W(f, [Math.cos(a) * rim[0], rim[1] + lift(a, NO) - R * 0.015, Math.sin(a) * rim[0]])
        const d = norm(add(add(mul(radial(f, a), Math.cos(el)), mul(f.y, Math.sin(el))), mul(ctx.drift, 0.16)))
        tentacle(ctx, m, b, d, R * cr.range(0.55, 0.95) * g.tendrilLength * filScale, R * 0.012, { hold: true, phase: ph, curl: curlOut + cr.range(-0.14, 0.14), bend: around(f, a), knob: 2, tone: 0.4, glow: 0.92, sides: 4, seg: 7, sway: 0.14 })
      }
      const inn = P[NO + 1], innAxis = W(f, [0, inn[1], 0]), ni = Math.max(6, Math.round(nf * 0.36))
      m.root(innAxis, f.y, false)
      for (let i = 0; i < ni; i++) {
        const a = (i + 0.5) / ni * TAU, b = W(f, [Math.cos(a) * inn[0], inn[1] + lift(a, NO + 1) - R * 0.015, Math.sin(a) * inn[0]]), d = norm(add(mul(f.y, 0.9), mul(radial(f, a), 0.32)))
        tentacle(ctx, m, b, d, R * cr.range(0.24, 0.4) * g.tendrilLength * filScale, R * 0.009, { hold: true, phase: ph, curl: 0.35, bend: around(f, a), knob: 1.7, tone: 0.55, glow: 0.95, sides: 4, seg: 5, sway: 0.12 })
      }
      m.held = false
      return P
    }
    const a0 = rng.range(0, TAU)
    const stalked = (base, top, R, ph, key, { f0 = 0, r = R * 0.13, pts0 = null, jitter = 1, filScale = 1, minEl = 0, rootAt } = {}) => {
      const span = dist(base, top), j = Math.min(H * 0.028, span * 0.14) * jitter
      const pts = pts0 ?? curve([base, add(lerp(base, top, 0.5), [rng.range(-1, 1) * j, 0, rng.range(-1, 1) * j]), top], 12)
      const f1 = f0 + Math.min(0.26, span / H * 0.45)
      const P = stalk(ctx, m, pts, r * 1.18, r, { f0, f1, ph, flare: f0 ? 0.15 : 0.58, sides: 10, tone: [0.1, 0.6], glow: 0.15, soft: 0.6, rootAt })
      const f = frame(P.at(-1), norm(sub(P.at(-1), P.at(-2))), [Math.cos(ph * TAU), 0, Math.sin(ph * TAU)])
      return { f, P: cupAt(f, R, f1, ph, key, r, filScale, minEl), R, f1, ph }
    }
    if (plan === 'sessile') {
      // Tight upright reef colony of low-stalked cups nestled on a low encrusting cushion, facing skyward in varied sizes.
      const k = rng.int(5, 8), placed = []
      holdfast(ctx, m, [0, 0, 0], H * 0.34 * mix(0.82, 1.15, g.spread), 0.11, { n: 7, tone: 0.12, ph: 0.2, lobes: 0.18 })
      for (let i = 0; i < k; i++) {
        const q = i / Math.max(1, k - 1), a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)]
        const R = H * mix(0.175, 0.095, q), d = i === 0 ? 0 : H * mix(0.18, 0.34, Math.sqrt(q)) * mix(0.82, 1.12, g.spread)
        const b = [out[0] * d, 0, out[2] * d], h = R * rng.range(0.42, 0.95) + (i === 0 ? H * 0.07 : 0)
        if (placed.some(p => Math.hypot(p.x - b[0], p.z - b[2]) < (p.R + R) * 1.46)) continue
        placed.push({ x: b[0], z: b[2], R })
        const tilt = i === 0 ? 0.06 : 0.22, top = [b[0] + out[0] * h * tilt, h, b[2] + out[2] * h * tilt]
        stalked(b, top, R, 0.2, 's' + i, { r: R * 0.24, jitter: 0, filScale: 0.68, minEl: 0.56 })
      }
    } else if (plan === 'cluster') {
      const k = rng.int(4, 6), placed = []
      holdfast(ctx, m, [0, 0, 0], H * 0.16, 0.34, { n: 7, tone: 0.14, ph: 0.2, lobes: 0.24 })
      for (let i = 0; i < k; i++) {
        const q = i / Math.max(1, k - 1), a = a0 + i / k * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]]
        const R = H * mix(0.148, 0.085, q), h = H * mix(0.7, 0.3, q) * rng.range(0.9, 1.08), d = H * 0.09 * Math.sqrt(q + 0.1) * mix(0.8, 1.2, g.spread)
        const b = [out[0] * d, 0, out[2] * d], top = add(b, add(mul(out, h * 0.44), [0, h, 0]))
        if (placed.some(p => dist(p.top, top) < (p.R + R) * 1.8)) continue
        placed.push({ top, R })
        const pts = curve([b, add(add(b, mul(out, h * 0.1)), [side[0] * h * 0.05, h * 0.42, side[2] * h * 0.05]), add(b, add(mul(out, h * 0.36), [0, h * 0.82, 0])), top], 14)
        stalked(b, top, R, 0.2, 'c' + i, { pts0: pts, filScale: 0.74 })
      }
    } else if (plan === 'nested') {
      let c = stalked([0, 0, 0], [Math.cos(a0) * H * 0.04, H * 0.4, Math.sin(a0) * H * 0.04], H * 0.22, 0.2, 'n0', { filScale: 0.82 })
      for (let lv = 1; lv < 3; lv++) {
        const b = W(c.f, [0, c.P.at(-1)[1] - c.R * 0.02, 0]), R = c.R * 0.54
        c = stalked(b, mad(b, c.f.y, c.R * co.deep * 1.05 + R * 0.4), R, 0.2, 'n' + lv, { f0: c.f1, r: R * 0.13, jitter: 0.25, filScale: 0.76 })
      }
    } else if (plan === 'budding') {
      const bud = (c, depth) => {
        if (depth > 1) return
        const k = rng.int(2, 3), aBase = rng.range(0, TAU)
        for (let i = 0; i < k; i++) {
          const a = aBase + i / k * TAU + rng.range(-0.22, 0.22), pr = c.P[6]
          const b = W(c.f, [Math.cos(a) * pr[0] * 0.78, pr[1], Math.sin(a) * pr[0] * 0.78])
          const rawOut = radial(c.f, a), out = norm([rawOut[0], Math.max(0.05, rawOut[1]), rawOut[2]]), R = c.R * rng.range(0.46, 0.58)
          const top = add(b, add(mul(out, R * 2.1), mul(UP, R * 2.5))), parAxis = W(c.f, [0, pr[1], 0])
          const pts = curve([b, add(b, mul(out, R * 0.95)), add(b, add(mul(out, R * 1.8), mul(UP, R * 1.35))), top], 10)
          bud(stalked(b, top, R, c.ph, 'b' + depth + i, { f0: c.f1, r: R * 0.13, pts0: pts, filScale: 0.74, rootAt: (t, p) => lerp(parAxis, p, smooth(0, 0.35, t)) }), depth + 1)
        }
      }
      bud(stalked([0, 0, 0], [0, H * 0.38, 0], H * 0.2, 0.2, 'b', { filScale: 0.8 }), 0)
    } else stalked([0, 0, 0], [Math.cos(a0) * H * 0.08, H * 0.6, Math.sin(a0) * H * 0.08], H * 0.22, 0.2, 'g')
    m.at()
  },
})

// 9. CORALBLOOMS: a branching coral that flowers at every tip.
defineFamily({
  id: 'coralbloom', name: 'Coralblooms', habitat: 'reef', water: true, echo: 'branching corals and sea pinks',
  about: 'A branching coral, pitted with lit pores, whose every branch tip opens into a flower. The blooms stay open in the current and fold when touched, so a whole thicket can go dark at once.',
  height: [0.5, 1.8], skins: { plain: 3, mottled: 2, spotted: 2 }, nouns: ['coral', 'bloom', 'fan', 'antler', 'candelabra'],
  genes: { wander: [0.2, 0.8], tipSize: [0.8, 1.3], spread: [0.4, 1], dots: [0.25, 0.75], run: [0.3, 0.8], signal: [0.2, 0.6], spark: [0.2, 0.6], breath: [0, 0.2], beat: [0, 0], restless: [0.2, 0.6], shy: [0.4, 1.2], shut: [0.4, 0.8], whole: [0.2, 0.6] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, ts = clamp(g.tipSize, 0.6, 1.4)
    const plan = ctx.once('plan', r => r.weighted({ bush: 3, fan: 2.5, candelabra: 2, antler: 2 }))
    const fl = ctx.once('flower', r => ({ k: r.weighted({ star: 3, brush: 2, cup: 2, frill: 1.5 }), n: r.int(5, 9), knob: r.range(1.5, 2.3) }))
    const a0 = rng.range(0, TAU), plane = [-Math.sin(a0), 0, Math.cos(a0)], maxD = plan === 'bush' || plan === 'fan' ? 3 : 2, tips = [], ph = 0.2
    const calyxP = [[0, -0.35], [0.7, 0], [0.85, 0.45], [1.2, 0.95], [0.96, 1.08], [0.35, 0.72], [0, 0.6]]
    const coralliteP = rooted(PROFILES.bead, 0.4)
    const branch = (p, d, L, r, depth, f0) => {
      let e = norm(d), q = p; const pts = [p], segs = 12
      for (let i = 1; i <= segs; i++) {
        e = norm(add(e, add(mul(UP, plan === 'candelabra' ? 0.22 : 0.08), mul(rng.dir(), g.wander * 0.1))))
        if (plan === 'fan') e = norm(sub(e, mul(plane, dot(e, plane) * 0.82)))
        q = mad(q, e, L / segs); pts.push(q)
      }
      const f1 = f0 + 0.09 + depth * 0.035
      // Organic slightly nodular calcareous coral branches with raised glowing corallite buds along the flanks.
      const rFn = t => mix(r, r * 0.68, t ** 0.85) * (1 + 0.07 * Math.sin(t * 22 + depth * 3))
      const P = stalk(ctx, m, pts, rFn, 0, { f0, f1, ph, ribs: 6, deep: 0.06, flare: depth ? 0.15 : 0.55, sides: depth ? 8 : 12, tone: [0.12 + depth * 0.14, 0.32 + depth * 0.16], dots: g.dots * 0.85, glow: 0.05, flat: plan === 'antler' ? 0.64 : 1, soft: 0.32 })
      if (depth > 0 && depth <= 2) {
        const np = ctx.count(4), Np = P.length - 1
        for (let i = 0; i < np; i++) {
          const t = mix(0.22, 0.82, (i + 0.5) / np), j = Math.round(t * Np), ax = norm(sub(P[Math.min(Np, j + 1)], P[Math.max(0, j - 1)]))
          const a = i * GOLDEN + depth * 2, rd = radial(frame(P[j], ax), a), rp = rFn(t)
          m.at().root(P[j], UP, false).bind(mix(f0, f1, t), ph); m.held = true
          turned(m, mad(P[j], rd, rp * 0.78), rd, rp * 0.42, coralliteP, { sides: 5, paint: v => m.flex(0, v, ph).skin(0.55, 0.75).ink(pal.nubAt(0.35 + v * 0.6)).glow(pal.glow2, smooth(0.4, 1, v) * 0.85 * ctx.lit) })
          m.held = false
        }
      }
      if (depth >= maxD) { tips.push({ p: pts[segs], d: e, r: r * 0.68, f1 }); return }
      const k = plan === 'fan' || plan === 'antler' ? 2 : plan === 'candelabra' && depth === 0 ? rng.int(3, 5) : rng.int(2, 3)
      for (let c = 0; c < k; c++) {
        const t = plan === 'candelabra' && depth === 0 ? rng.range(0.76, 1) : c === 0 ? 1 : rng.range(0.45, 0.85)
        const j = Math.round(t * segs), rt = mix(r, r * 0.68, t ** 0.85) * 0.82
        let nd
        if (plan === 'fan' || plan === 'antler') nd = norm(add(rotate(e, plane, (c ? -1 : 1) * rng.range(0.4, 0.75) * (0.6 + g.spread * 0.6)), mul(plane, plan === 'antler' ? rng.range(-0.4, 0.4) : 0)))
        else if (plan === 'candelabra' && depth === 0) nd = norm([Math.cos(a0 + c / k * TAU), 0.3, Math.sin(a0 + c / k * TAU)])
        else nd = norm(add(e, add(mul(rng.dir(), 0.85 * (0.55 + g.spread * 0.6)), [0, 0.22, 0])))
        branch(pts[j], nd, L * rng.range(0.64, 0.8), rt, depth + 1, mix(f0, f1, t))
      }
    }
    const L0 = H * { bush: 0.26, fan: 0.28, candelabra: 0.2, antler: 0.34 }[plan], r0 = H * (plan === 'antler' ? 0.048 : 0.038)
    holdfast(ctx, m, [0, 0, 0], r0 * 2.8, 0.34, { n: 7, tone: 0.1, glow: 0.08, ph, lobes: 0.26, flanges: true })
    branch([0, 0, 0], norm([rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)]), L0, r0, 0, 0)
    // Size each tip bloom to fit clear of neighbors, and root it as stem-tissue on the branch tip so beating never slips.
    const Rf = H * 0.082 * ts, placed = []
    tips.forEach((t, i) => {
      let R = Rf * rng.range(0.82, 1.18)
      for (const q of placed) R = Math.min(R, Math.max(Rf * 0.42, (dist(t.p, q.p) - q.R) * 0.92))
      if (placed.some(q => dist(t.p, q.p) < (q.R + R) * 0.85)) return
      placed.push({ p: t.p, R })
      const f = frame(t.p, t.d, [Math.cos(i), 0, Math.sin(i)]), A = R * 0.14
      m.at().root(t.p, t.d, false).bind(t.f1, ph); m.held = true
      turned(m, mad(f.o, f.y, -t.r * 0.8), f.y, Math.max(t.r * 1.15, R * 0.2), calyxP, { sides: ctx.sides(8), section: a => 1 + 0.14 * Math.cos(a * 6), paint: v => m.flex(A, 0, ph).skin(0.35, 0.52).ink(pal.stemAt(clamp(0.42 + v * 0.38))).glow(pal.glow, smooth(0.45, 1, v) * 0.48 * ctx.lit) })
      if (fl.k === 'brush') {
        corolla(ctx, m, frame(mad(f.o, f.y, -R * 0.03), f.y, f.x), R * 0.72, { n: 6, cup: 0.24, w: 0.24, tone: 0.15, A, ph })
        for (let j = 0; j < 18; j++) { const th = Math.acos(1 - (j + 0.5) / 18 * 0.85), az = j * GOLDEN, dd = norm(add(mul(f.y, Math.cos(th)), mul(radial(f, az), Math.sin(th)))); tentacle(ctx, m, mad(f.o, dd, t.r * 0.35), dd, R * rng.range(0.75, 1.05), R * 0.048, { hold: true, amp: A, al: [0, 1], phase: ph, curl: 0.28, bend: around(f, az), knob: fl.knob, tone: 0.4, glow: 0.92, sides: 4, seg: 6 }) }
      } else if (fl.k === 'frill') surface(m, ctx.k(48, 16), ctx.k(6, 3), (u, v) => { const a = u * TAU, r = R * mix(0.06, 1, v), y = R * (0.34 * v + 0.16 * v ** 1.5 * Math.sin(a * 9)); return add(mad(f.o, radial(f, a), r), mul(f.y, y)) }, { loop: true, thin: true, paint: (u, v, p) => m.flex(A, v, ph).skin(0.82, 0.62, 0.18).ink(ctx.mark(pal.discAt(clamp(0.15 + v * 0.8)), p, v)).glow(pal.glow, clamp(0.18 + smooth(0.62, 1, v) * 0.78) * ctx.lit) })
      else {
        corolla(ctx, m, f, R, { n: fl.n, cup: fl.k === 'cup' ? 0.92 : 0.32, w: fl.k === 'cup' ? 0.4 : 0.27, A, ph })
        if (fl.k === 'star') corolla(ctx, m, frame(mad(f.o, f.y, R * 0.06), f.y, around(f, Math.PI / fl.n)), R * 0.65, { n: fl.n, cup: 0.68, w: 0.24, tone: 0.22, A, ph })
      }
      turned(m, f.o, f.y, Math.max(t.r * 1.05, R * 0.18), PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(A, 0, ph).skin(0.72, 0.92).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * ctx.lit) })
      m.held = false
    })
    m.at()
  },
})

// 10. SIPHONCOLONIES: clear bulbs budding from each other, breathing in turn.
defineFamily({
  id: 'siphoncolony', name: 'Siphoncolonies', habitat: 'reef', water: true, echo: 'sea squirts and salps',
  about: 'A colony of clear, bulbous siphons, each budding the next from its belly. Light glows in their guts, and a slow swell passes from the oldest to the youngest so the colony breathes in turn.',
  height: [0.4, 1.4], skins: { plain: 4, spotted: 2, marbled: 1 }, nouns: ['siphon', 'squirt', 'flask', 'colony', 'bottle'],
  genes: { breath: [0.5, 1], train: [1.5, 3], signal: [0.15, 0.4], tempo: [0.1, 0.3], run: [0.4, 0.9], ring: [0.2, 0.7], beat: [0.2, 0.6], restless: [0, 0.2], shy: [0.4, 1.2], shrink: [0.5, 1], whole: [0.3, 0.8], spread: [0.4, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ mound: 3, chain: 2.5, tower: 2, ring: 2 }))
    const so = ctx.once('siphon', r => ({ belly: r.range(0.84, 1.12), neck: r.range(0.3, 0.44), flare: r.range(0.46, 0.78), tall: r.range(1.65, 2.35), dF: r.range(0.045, 0.075), lip: r.range(0.55, 0.95), spout: r.chance(0.7), ribs: r.int(5, 9) }))
    const made = { n: 0 }, a0 = rng.range(0, TAU), maxD = { mound: 2, chain: 5, tower: 3, ring: 1 }[plan], ph = 0.25
    const lapP = rooted(PROFILES.bead, 0.4), placed = []
    // Every siphon stands upright or leans gently upward (axis.y >= 0.58) so colonies never plunge underground, and sibling buds
    // grow outward into open space so translucent flasks read individually instead of colliding into one lump.
    const siphon = (base, axis, Rs, fb, depth, key, ground, parentAxis = null, crawl = null) => {
      if (made.n++ >= 26) return
      axis = norm([axis[0], Math.max(0.62, axis[1]), axis[2]])
      const sr = ctx.fork(key).rng, Hs = Rs * so.tall, f = frame(base, axis, [Math.cos(a0), 0, Math.sin(a0)]), sink = ground ? 0.02 : 0.22
      const out = [[0, -Rs * sink], ...curve([[Rs * 0.36, -Rs * sink * 0.5], [Rs * 0.8 * so.belly, Hs * 0.16], [Rs * so.belly, Hs * 0.38], [Rs * 0.7, Hs * 0.64], [Rs * so.neck, Hs * 0.85], [Rs * so.flare, Hs]], 16)]
      const inner = curve([[Rs * so.flare * 0.86, Hs * 1.04], [Rs * so.neck * 0.72, Hs * 0.88], [Rs * 0.44, Hs * 0.7], [Rs * 0.02, Hs * 0.56]], 5)
      const P = [...out, [Rs * so.flare * 1.05, Hs * 1.03], ...inner.slice(0, -1), [0, Hs * 0.55]], no = out.length
      const rootAt = y => parentAxis ? lerp(parentAxis, W(f, [0, Math.max(0, y), 0]), smooth(0, Hs * 0.45, y)) : W(f, [0, Math.max(0, y), 0])
      placed.push({ c: W(f, [0, Hs * 0.45, 0]), r: Rs * so.belly })
      m.at()
      revolve(m, f, P, ctx.k(24, 10), {
        glass: true,
        shape: (a, v, j) => [j < no ? 1 + 0.045 * Math.cos(a * so.ribs) * smooth(0.08, 0.85, j / no) : 1, 0],
        paint: (a, v, p, j) => {
          const y = clamp(P[j][1] / Hs), lip = j >= no - 2 && j <= no + 1 ? 1 : 0, rib = Math.abs(Math.cos(a * so.ribs * 0.5)) ** 18 * 0.32 * y
          m.root(rootAt(P[j][1]), axis, false).bind(fb + so.dF * y, ph).flex(0, y, ph).skin(0.84, 0.95, 0.38).ink(ctx.mark(j > no ? pal.discAt(0.28) : pal.backAt(clamp(0.16 + y * 0.62)), p, y), 0.72 + 0.28 * y).glow(pal.glow, clamp(lip * so.lip + rib) * ctx.lit)
        },
      })
      const gutPts = Array.from({ length: 11 }, (_, j) => { const t = j / 10, y = mix(Rs * 0.04, Hs * 0.58, t), bend = Math.sin(t * Math.PI) * Rs * 0.14; return W(f, [bend, y, 0]) })
      m.at(); const t0 = m.solid.length
      tube(m, gutPts, {
        keepRoot: true, sides: ctx.sides(8), cap: 'round',
        radius: t => Rs * (0.14 + 0.3 * Math.sin(Math.PI * clamp(t * 1.05)) ** 1.3) * Math.sqrt(smooth(0, 0.1, t)),
        paint: t => { const y = mix(Rs * 0.04, Hs * 0.58, t), yn = clamp(y / Hs); m.root(rootAt(y), axis, false).bind(fb + so.dF * yn, ph).flex(0, yn, ph).skin(0.62, 0.86).ink(pal.nubAt(0.35 + 0.6 * Math.sin(Math.PI * t))).glow(pal.glow2, (0.55 + 0.45 * Math.sin(Math.PI * t)) * ctx.lit) },
      })
      seal(m, t0)
      if (so.spout && depth === 0) {
        const sa = sr.range(0, TAU), rd = radial(f, sa), ySp = Hs * 0.62, rSp = out.reduce((q, p) => Math.abs(p[1] - ySp) < Math.abs(q[1] - ySp) ? p : q)[0]
        const spBase = W(f, [Math.cos(sa) * rSp * 0.68, ySp, Math.sin(sa) * rSp * 0.68]), spDir = norm([rd[0] * 0.8, Math.max(0.5, rd[1] * 0.75 + axis[1] * 0.65), rd[2] * 0.8])
        const spF = frame(spBase, spDir, axis), spR = Rs * 0.36, spH = Rs * 0.72, spP = [[0, -spR * 0.35], [spR * 0.72, -spR * 0.25], [spR * 0.56, spH * 0.52], [spR * 0.84, spH], [spR * 0.56, spH * 0.96], [0, spH * 0.55]]
        const spOrigin = rootAt(ySp)
        m.at()
        revolve(m, spF, spP, ctx.k(12, 8), {
          glass: true, paint: (a, v, p, j) => {
            const yn = clamp(ySp / Hs + 0.15 * clamp(spP[j][1] / spH))
            m.root(lerp(spOrigin, W(spF, [0, Math.max(0, spP[j][1]), 0]), smooth(0, spH * 0.5, spP[j][1])), spDir, false).bind(fb + so.dF * yn, ph).flex(0, yn, ph).skin(0.84, 0.95, 0.36).ink(pal.backAt(0.5)).glow(pal.glow, (j === 3 ? 0.85 : 0.16) * ctx.lit)
          },
        })
      }
      // Oral lappets share the lip's stem root so breathing and beating never pull them from the rim.
      const nLip = 6, lipRoot = rootAt(Hs)
      m.at().root(lipRoot, axis, false).bind(fb + so.dF, ph); m.held = true
      for (let i = 0; i < nLip; i++) {
        const a = i / nLip * TAU, lp = W(f, [Math.cos(a) * Rs * so.flare * 0.96, Hs * 0.985, Math.sin(a) * Rs * so.flare * 0.96]), ld = norm(add(axis, mul(radial(f, a), 0.35)))
        turned(m, lp, ld, Rs * 0.085, lapP, { sides: 5, paint: v => m.flex(Rs * 0.04, v, ph).skin(0.75, 0.9).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.45 + 0.55 * v) * ctx.lit) })
      }
      m.held = false
      if (depth >= maxD) return
      const nb = plan === 'chain' ? 1 : plan === 'mound' ? (depth === 0 ? sr.int(2, 3) : 1) : sr.int(1, 2)
      const outCol = Math.hypot(base[0], base[2]) > H * 0.04 ? norm([base[0], 0, base[2]]) : [Math.cos(a0 + depth * 1.9), 0, Math.sin(a0 + depth * 1.9)]
      for (let b = 0; b < nb; b++) {
        const nextCrawl = crawl ? norm(rotate(crawl, UP, sr.range(-0.42, 0.42))) : null
        const hdir = plan === 'chain' ? nextCrawl : norm(rotate(outCol, UP, (b - (nb - 1) * 0.5) * 1.15 + sr.range(-0.35, 0.35)))
        const yb = Hs * (plan === 'chain' ? sr.range(0.18, 0.28) : plan === 'tower' ? sr.range(0.36, 0.56) : sr.range(0.24, 0.44))
        const rb = out.reduce((q, p) => Math.abs(p[1] - yb) < Math.abs(q[1] - yb) ? p : q)[0]
        const Rc = Rs * (plan === 'chain' ? sr.range(0.78, 0.92) : sr.range(0.56, 0.74))
        const parPt = W(f, [0, yb, 0])
        const cBase = plan === 'chain'
          ? [base[0] + hdir[0] * (rb + Rc * 0.62), 0, base[2] + hdir[2] * (rb + Rc * 0.62)]
          : [parPt[0] + hdir[0] * rb * 0.78, Math.max(Rc * 0.2, parPt[1]), parPt[2] + hdir[2] * rb * 0.78]
        const bax = norm(add(mul(hdir, plan === 'tower' ? 0.38 : plan === 'chain' ? 0.38 : 0.62), mul(UP, plan === 'tower' ? 1.05 : 0.88)))
        const testC = add(cBase, mul(bax, Rc * so.tall * 0.45))
        if (plan !== 'chain' && placed.some(q => dist(q.c, testC) < (q.r + Rc * so.belly) * 0.78)) continue
        if (plan === 'chain') {
          // Glowing stolon neck blends its stem root seamlessly from parent axis to child foot so breathing never slips.
          const jStart = [parPt[0] + hdir[0] * rb * 0.58, Math.max(Rc * 0.16, parPt[1]), parPt[2] + hdir[2] * rb * 0.58], pRoot = rootAt(yb)
          stalk(ctx, m, [jStart, lerp(jStart, [cBase[0], Rc * 0.14, cBase[2]], 0.5), [cBase[0], Rc * 0.14, cBase[2]]], Rc * 0.34, Rc * 0.28, { f0: fb + so.dF * yb / Hs, f1: fb + so.dF * yb / Hs, ph, flare: 0, sides: 7, ground: false, tone: [0.22, 0.45], glow: 0.32, soft: 0.65, rootAt: t => lerp(pRoot, cBase, t) })
        }
        siphon(cBase, bax, Rc, fb + so.dF * yb / Hs, depth + 1, key + b, plan === 'chain', plan === 'chain' ? null : rootAt(yb), nextCrawl)
      }
    }
    const Rs0 = H * 0.095
    if (plan === 'mound') {
      holdfast(ctx, m, [0, 0, 0], H * 0.27 * mix(0.82, 1.12, g.spread), 0.11, { n: 6, tone: 0.18, glow: 0.12, ph, lobes: 0.15 })
      siphon([0, 0, 0], norm([Math.cos(a0) * 0.1, 1, Math.sin(a0) * 0.1]), Rs0 * 1.24, 0, 0, 'm0', true)
      for (let i = 0, k = rng.int(4, 5); i < k; i++) {
        const a = a0 + i / k * TAU + rng.range(-0.18, 0.18), d = H * 0.2 * mix(0.82, 1.14, g.spread)
        siphon([Math.cos(a) * d, 0, Math.sin(a) * d], norm([Math.cos(a) * 0.42, 1, Math.sin(a) * 0.42]), Rs0 * rng.range(0.78, 0.98), 0, 0, 'm' + (i + 1), true)
      }
    } else if (plan === 'ring') {
      const k = rng.int(5, 7), dr = H * 0.27 * mix(0.84, 1.18, g.spread), ringPts = []
      for (let i = 0; i <= k; i++) { const a = a0 + (i % k) / k * TAU; ringPts.push([Math.cos(a) * dr, Rs0 * 0.16, Math.sin(a) * dr]) }
      stalk(ctx, m, curve(ringPts, k * 4), t => Rs0 * (0.2 + 0.14 * Math.cos(t * k * TAU) ** 2), 0, { f0: 0, f1: 0, ph, flare: 0, sides: 7, ground: false, tone: [0.18, 0.38], glow: 0.24, soft: 0.65 })
      for (let i = 0; i < k; i++) { const a = a0 + i / k * TAU; siphon([Math.cos(a) * dr, 0, Math.sin(a) * dr], norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), Rs0 * rng.range(0.72, 0.96), 0, 0, 'r' + i, true) }
    } else if (plan === 'chain') {
      const crawl = [Math.cos(a0), 0, Math.sin(a0)]
      siphon([-crawl[0] * H * 0.28, 0, -crawl[2] * H * 0.28], norm([crawl[0] * 0.25, 1, crawl[2] * 0.25]), Rs0 * 1.25, 0, 0, 'c', true, null, crawl)
    } else {
      holdfast(ctx, m, [0, 0, 0], Rs0 * 1.9, 0.15, { n: 6, tone: 0.16, glow: 0.12, ph, lobes: 0.18 })
      siphon([0, 0, 0], UP, Rs0 * 1.48, 0, 0, 't', true)
    }
    m.at()
  },
})

// 11. FRILLEDCOLUMNS: soft columns stacked with ruffled collars.
defineFamily({
  id: 'frilledcolumn', name: 'Frilledcolumns', habitat: 'reef', water: true, echo: 'tube worms and sea pens',
  about: 'Soft columns stacked with ruffled collars, widest at the foot or swelling in the middle like a spindle. The collars flutter at their edges while the columns lean together in the surge.',
  height: [0.6, 2], skins: { plain: 3, banded: 3, mottled: 1 }, nouns: ['column', 'pagoda', 'spire', 'collar', 'ruff'],
  genes: { arms: [3, 6, 4, 'Columns', 'shape'], spread: [0.35, 1], ring: [0.3, 1], wave: [0.3, 0.8], run: [0.3, 0.9], signal: [0.2, 0.6], breath: [0.1, 0.5], beat: [0, 0], restless: [0.1, 0.5], shy: [0.4, 1.2], shrink: [0.5, 1], sink: [0, 0.6] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ pagoda: 3, grove: 3, helix: 2.5, forked: 2 }))
    const fo = ctx.once('frill', r => ({ k: r.int(7, 13), amp: r.range(0.2, 0.38), droop: r.range(-0.08, 0.45), rise: r.range(-0.16, 0.26), n: r.int(6, 10), bulge: r.chance(0.38), glow: r.range(0.45, 0.9), turns: r.range(5.2, 7.6), crown: r.pick(['plume', 'rosette', 'pearls']) }))
    const a0 = rng.range(0, TAU), drift = ctx.drift, budP = rooted(PROFILES.drop, 0.4)
    const column = (pts, rc, ph, key, fb = 0) => {
      const cr = ctx.fork(key).rng, f1 = fb + 0.34, h = pathLength(pts), r0 = rc * 1.15, r1 = rc * 0.68
      const P = stalk(ctx, m, pts, r0, r1, { f0: fb, f1, ph, ribs: 6, deep: 0.09, stripe: 0.34, flare: fb ? 0.1 : 0.48, tone: [0.1, 0.62], glow: 0.12, soft: 0.55 })
      const N = P.length - 1, rAt = t => mix(r0, r1, t ** 0.85), wAt = t => h * 0.195 * (fo.bulge ? Math.sin(Math.PI * mix(0.12, 0.98, t)) : mix(1, 0.26, t))
      if (plan === 'helix') {
        const fs = frames(P), t0 = 0.1, t1 = 0.96, cycles = fo.turns * Math.round(fo.k * 0.85), nu = ctx.k(Math.round(cycles * 10), 84), nv = ctx.k(9, 4)
        const ampA = fo.amp * 1.35 * smooth(3.5, 8.5, nu / Math.max(1, cycles))
        m.at()
        surface(m, nu, nv, (u, v) => {
          const t = mix(t0, t1, u), F = fs[Math.min(N, Math.round(t * N))], th = u * fo.turns * TAU, w = wAt(t) * 1.15, r = mix(rAt(t) * 0.82, rAt(t) + w, v)
          const y = (fo.rise - fo.droop * v) * w * v + ampA * w * v ** 1.45 * Math.sin(u * cycles * TAU)
          return add(add(F.o, add(mul(F.x, Math.cos(th) * r), mul(F.z, Math.sin(th) * r))), mul(F.y, y))
        }, {
          thin: true, paint: (u, v) => {
            const t = mix(t0, t1, u), rib = Math.abs(Math.cos(u * cycles * TAU)) ** 12 * smooth(0.15, 0.9, v)
            m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(mix(fb, f1, t), ph).flex(wAt(t) * 0.18, v, ph + t * 0.3).skin(0.78, 0.6, 0.18).ink(pal.discAt(clamp(0.2 + t * 0.3 + v * 0.5 + rib * 0.14)), 0.55 + 0.45 * v).glow(pal.glow, clamp(smooth(0.8, 1, v) * fo.glow + rib * fo.glow * 0.5) * ctx.lit)
          },
        })
      } else for (let i = 0; i < fo.n; i++) {
        const t = mix(0.16, 0.92, i / Math.max(1, fo.n - 1)), j = Math.round(t * N), ax = norm(sub(P[Math.min(N, j + 1)], P[Math.max(0, j - 1)]))
        frill(ctx, m, frame(P[j], ax), rAt(t) * 0.82, rAt(t) + wAt(t) * cr.range(0.86, 1.08), { k: fo.k + (i % 2), amp: fo.amp, droop: fo.droop, rise: fo.rise, tone: 0.18 + t * 0.42, phase: ph + t * 0.25, sway: 0.15, glow: fo.glow, bind: [mix(fb, f1, t), ph], twist: i })
      }
      // Varied organic apical crowns: unfurling ruffled rosettes, flaring feathered plumes, or nestled spore pearls.
      const e = norm(sub(P[N], P[N - 1])), apexF = frame(P[N], e)
      for (let u = 0; u < (fo.crown === 'rosette' ? 3 : 2); u++) {
        const q = mix(0.93, 0.99, u / (fo.crown === 'rosette' ? 2 : 1)), j = Math.min(N, Math.round(q * N))
        frill(ctx, m, frame(P[j], e), r1 * 0.6, r1 * (2.5 - u * 0.58), { k: Math.max(5, Math.round(fo.k * 0.75)), amp: 0.26, droop: -0.22, rise: 0.52 + u * 0.18, tone: 0.58 + u * 0.14, phase: ph, sway: 0.1, glow: fo.glow * 1.1, bind: [mix(fb, f1, q), ph], twist: u * 2 })
      }
      m.at().root(P[N], e, false).bind(f1, ph); m.held = true
      turned(m, mad(P[N], e, -rc * 0.12), e, rc * 0.56, budP, { sides: ctx.sides(9), paint: v => m.flex(0, v, ph).skin(0.75, 0.88).ink(pal.nubAt(0.35 + v * 0.65)).glow(pal.glow2, (0.45 + 0.55 * v) * ctx.lit) })
      if (fo.crown === 'plume') {
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * TAU + ph * 6, d = norm(add(mul(e, 0.85), mul(radial(apexF, a), 0.72)))
          tentacle(ctx, m, mad(P[N], e, rc * 0.22), d, rc * 2.8, rc * 0.11, { hold: true, amp: rc * 0.8, al: [0, 1], phase: ph, curl: -0.45, bend: around(apexF, a), knob: 1.8, tone: 0.45, glow: 0.88, sides: 4, seg: 6 })
        }
      } else if (fo.crown === 'pearls') {
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * TAU + ph * 6, d = norm(add(e, mul(radial(apexF, a), 0.52)))
          turned(m, mad(mad(P[N], e, rc * 0.25), radial(apexF, a), rc * 0.32), d, rc * 0.42, PROFILES.ball, { sides: 7, paint: v => m.flex(0, v, ph).skin(0.78, 0.94).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * ctx.lit) })
        }
      }
      m.held = false
    }
    const rise = (b, h) => curve([b, add(b, [drift[0] * h * 0.06 + rng.range(-1, 1) * h * 0.035, h * 0.5, drift[2] * h * 0.06 + rng.range(-1, 1) * h * 0.035]), add(b, [drift[0] * h * 0.14, h, drift[2] * h * 0.14])], 16)
    if (plan === 'grove') {
      const k = clamp(Math.round(g.arms), 3, 6)
      holdfast(ctx, m, [0, 0, 0], H * 0.21, 0.28, { n: 7, tone: 0.14, ph: 0.2, lobes: 0.26, flanges: true })
      for (let i = 0; i < k; i++) {
        const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.5) / k), d = H * 0.22 * q * mix(0.78, 1.25, g.spread)
        const b = [Math.cos(a) * d, 0, Math.sin(a) * d], h = H * mix(0.95, 0.42, i / Math.max(1, k - 1)) * rng.range(0.88, 1.08)
        column(rise(b, h), H * mix(0.034, 0.022, i / Math.max(1, k - 1)), 0.2, 'g' + i)
      }
    } else if (plan === 'forked') {
      const fork = [0, H * 0.34, 0], rc = H * 0.05
      holdfast(ctx, m, [0, 0, 0], rc * 2.5, 0.32, { n: 6, tone: 0.12, ph: 0.2, lobes: 0.26, flanges: true })
      stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.17, 0], fork], 8), rc * 1.3, rc * 1.1, { f0: 0, f1: 0.12, ph: 0.2, ribs: 6, deep: 0.09, stripe: 0.34, flare: 0.45, tone: [0.1, 0.35], glow: 0 })
      for (let i = 0, k = rng.int(2, 3); i < k; i++) { const a = a0 + i / k * TAU, o = [Math.cos(a), 0, Math.sin(a)], top = add(fork, add(mul(o, H * 0.24), [0, H * 0.58, 0])); column(curve([fork, add(fork, add(mul(o, H * 0.1), [0, H * 0.16, 0])), top], 16), rc * 0.82, 0.2, 'f' + i, 0.12) }
    } else {
      holdfast(ctx, m, [0, 0, 0], H * 0.12, 0.32, { n: 6, tone: 0.12, ph: 0.2, lobes: 0.26, flanges: true })
      column(rise([0, 0, 0], H * 0.94), H * 0.05, 0.2, 'p')
    }
    m.at()
  },
})

// 12. BOWLCORALS: wide ridged bowls with polyps in the furrows.
defineFamily({
  id: 'bowlcoral', name: 'Bowlcorals', habitat: 'reef', water: true, echo: 'cup and plate corals',
  about: 'Wide shallow bowls of ridged coral on short feet, the ridges running out from the centre like the gills of a cap. Lit polyps sit in every furrow, and some bowls are stacked into tiers or tilted to the light.',
  height: [0.5, 1.6], skins: { plain: 3, mottled: 2, banded: 2 }, nouns: ['bowl', 'plate', 'dish', 'tier', 'coral'],
  genes: { spread: [0.3, 1], coverDensity: [0.6, 1.3], dots: [0.2, 0.7], ring: [0.3, 1], spark: [0.2, 0.7], signal: [-0.5, -0.1], run: [0.2, 0.6], breath: [0, 0], beat: [0, 0], restless: [0, 0.3], shy: [0.3, 1], shrink: [0.6, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, cd = clamp(g.coverDensity, 0.4, 1.35)
    const plan = ctx.once('plan', r => r.weighted({ single: 2.5, tiers: 3, cluster: 2.5, goblet: 2 }))
    const bo = ctx.once('bowl', r => ({ k: r.int(16, 30), depth: r.range(0.18, 0.4), wave: r.chance(0.55) ? r.range(0.3, 0.95) : 0, waves: r.int(3, 7), ridge: r.range(0.024, 0.048), polyp: r.pick(['nub', 'bead', 'club']) }))
    const polypP = rooted(PROFILES[bo.polyp], 0.55)
    // Closed coral bowl profile: bottom pole [0, -R*0.06] -> outer curve (1..13) -> lip (14) -> inner curve (15..25) -> floor pole (26).
    const mir = j => j <= 13 ? j : j === 14 ? 13 : Math.max(0, 27 - j)
    const bowl = (f, R, fb, ph, key, rs, deep = 1) => {
      const br = ctx.fork(key).rng, D = R * bo.depth * deep, th = R * 0.062, w = R * 0.045
      const out = [[0, -R * 0.06], ...curve([[rs, -R * 0.03], [rs * 1.8, D * 0.12], [R * 0.5, D * 0.45], [R * 0.85, D * 0.82], [R, D]], 12)]
      const inn = out.slice(2, -1).reverse().map(([r, y]) => [Math.max(0, r - th * 0.6), y + th])
      const P = [...out, [R + w * 0.3, D + w * 0.7], ...inn, [0, inn.at(-1)[1] + th * 0.1]]
      const crest = (a, j) => Math.abs(Math.cos(a * bo.k / 2 + 0.25 * Math.sin(mir(j) * 0.9))) ** 3
      const lift = (a, j) => (bo.wave ? bo.wave * R * 0.07 * Math.sin(a * bo.waves) * smooth(7, 13, mir(j)) : 0) + (j > 14 ? bo.ridge * R * crest(a, j) * smooth(2, 5, mir(j)) : 0)
      const radMod = (a, j) => 1 + 0.025 * crest(a, j) * smooth(10, 13, mir(j))
      m.at()
      revolve(m, f, P, ctx.k(Math.max(64, bo.k * 4), 32), {
        shape: (a, v, j) => [radMod(a, j), lift(a, j)],
        paint: (a, v, p, j) => {
          const inner = j > 14, lip = j === 13 || j === 14, k = mir(j) / 13, c = crest(a, j)
          // Glowing rim scallops and faint underside radial veins let the coral silhouette shine clearly at night.
          const gl = lip ? (0.45 + 0.5 * c) : inner ? (1 - c) * 0.35 + c * smooth(0.7, 1, k) * 0.65 : c * smooth(0.25, 1, k) * 0.3
          m.root(f.o, f.y, false).bind(fb, ph).flex(0, k, ph).skin(0.36, 0.5).ink(ctx.mark(inner ? pal.discAt(clamp(0.18 + k * 0.52 + c * 0.28)) : pal.backAt(clamp(0.15 + k * 0.6)), p, k), inner ? 0.5 + 0.5 * c : 0.75).glow(lip ? pal.glow2 : pal.glow, clamp(gl) * ctx.lit)
        },
      })
      m.at().root(f.o, f.y, false).bind(fb, ph); m.held = true
      for (let q = 0; q < bo.k; q++) for (let r = 3; r <= 11; r += 2) {
        if (!br.chance(0.56 * cd)) continue
        const j = 27 - r, a = ((2 * q + 1) * Math.PI - 0.5 * Math.sin(r * 0.9)) / bo.k, [pr, py] = P[j], rm = radMod(a, j)
        const p = W(f, [Math.cos(a) * pr * rm, py + lift(a, j) - R * 0.008, Math.sin(a) * pr * rm]), d = norm(add(f.y, mul(radial(f, a), -0.25 + r * 0.035))), s = R * 0.023 * br.range(0.85, 1.35)
        turned(m, p, d, s, polypP, { sides: ctx.sides(5), paint: v => m.flex(s * 0.7, v, ph + a / TAU * 0.3).skin(0.72, 0.85).ink(pal.nubAt(clamp(0.25 + v * 0.7))).glow(pal.glow2, smooth(0.32, 1, v) * 0.96 * ctx.lit) })
      }
      m.held = false
      return P
    }
    const a0 = rng.range(0, TAU)
    const footed = (base, top, R, ph, key, f0 = 0, deep = 1, pts0 = null) => {
      const rs = R * 0.13, pts = pts0 ?? curve([base, lerp(base, top, 0.5), top], 10)
      if (!f0) holdfast(ctx, m, [base[0], 0, base[2]], rs * 2.4, 0.22, { n: 7, tone: 0.08, glow: 0.06, ph, lobes: 0.24 })
      const P = stalk(ctx, m, pts, rs * 1.35, rs, { f0, f1: f0 + 0.18, ph, ribs: 9, deep: 0.1, flare: f0 ? 0.1 : 0.65, sides: 12, tone: [0.1, 0.45], glow: 0.14, dots: 0.45 })
      const f = frame(P.at(-1), norm(sub(P.at(-1), P.at(-2))), [Math.cos(a0), 0, Math.sin(a0)])
      return { f, P: bowl(f, R, f0 + 0.18, ph, key, rs, deep), f1: f0 + 0.18, R }
    }
    if (plan === 'tiers') {
      let c = footed([0, 0, 0], [0, H * 0.2, 0], H * 0.45 * mix(0.8, 1.1, g.spread), 0.2, 't0')
      for (let i = 1, n = rng.int(2, 4); i < n; i++) { const b = W(c.f, [0, c.P.at(-1)[1] - c.R * 0.03, 0]), R = c.R * rng.range(0.6, 0.75); c = footed(b, mad(b, c.f.y, H * rng.range(0.12, 0.2)), R, 0.2, 't' + i, c.f1) }
    } else if (plan === 'cluster') {
      for (let i = 0, k = rng.int(3, 5); i < k; i++) {
        const a = a0 + i / k * TAU + rng.range(-0.25, 0.25), out = [Math.cos(a), 0, Math.sin(a)], h = H * mix(0.12, 0.44, (i * 0.618) % 1), R = H * rng.range(0.18, 0.26), b = mul(out, H * 0.06), top = add(mul(out, H * 0.14 + h * 0.34), [0, h, 0])
        footed(b, top, R, i / k, 'c' + i, 0, 1, curve([b, add(mul(out, H * 0.09), [0, h * 0.6, 0]), top, add(top, mul(norm(add(UP, mul(out, 0.5))), R * 0.05))], 10))
      }
    } else if (plan === 'goblet') footed([0, 0, 0], [0, H * 0.5, 0], H * 0.3, 0.2, 'g', 0, 1.85)
    else footed([0, 0, 0], [Math.cos(a0) * H * 0.03, H * 0.18, Math.sin(a0) * H * 0.03], H * 0.48 * mix(0.8, 1.1, g.spread), 0.2, 's')
    m.at()
  },
})

// 13. PETALFUNGI: rosettes of fleshy petal brackets.
defineFamily({
  id: 'petalfungus', name: 'Petalfungi', habitat: 'rot', echo: 'cauliflower fungus and rosette polypores',
  about: 'Fungi grown as layered rosettes of fleshy, petal-like brackets, lit gills glowing under every lobe. They spread on the ground, stack up a stalk in tiers or climb a dead stump in shelves.',
  height: [0.4, 1.4], skins: { plain: 2, mottled: 3, banded: 2 }, nouns: ['rosette', 'shelf', 'bracket', 'frill', 'cap'],
  genes: { spread: [0.4, 1], arms: [3, 5, 4, 'Rosettes', 'shape'], spark: [0.1, 0.5], run: [0.2, 0.6], signal: [0.1, 0.4], breath: [0, 0.3], beat: [0, 0], restless: [0, 0.2], shy: [0.2, 0.9], shut: [0.2, 0.7] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ rosette: 3, tiered: 2.5, stump: 2.5, cluster: 2 }))
    const po = ctx.once('petal', r => ({ waves: r.int(2, 4), amp: r.range(0.18, 0.34), up: r.range(0.08, 0.38), droop: r.range(0.08, 0.32), thick: r.range(0.12, 0.22), w: r.range(0.42, 0.64), layers: r.int(3, 4) }))
    const a0 = rng.range(0, TAU)
    // Every lobe in a whorl is stem-tissue rooted along the whorl's central hub axis (or stump axis), so stacked overlapping petals never slip.
    const whorl = (c, axis, R, layers, key, { side = null, bind = [0, 0], coreR = R * 0.14, axisOrigin = null } = {}) => {
      const wr = ctx.fork(key).rng, f = frame(c, axis, [Math.cos(a0), 0, Math.sin(a0)]), stepH = R * 0.075
      const hubBase = axisOrigin ?? c, hubAxis = axisOrigin ? UP : f.y
      const hubRoot = q => { const h = dot(sub(q, hubBase), hubAxis); m.root(mad(hubBase, hubAxis, h), hubAxis, false) }
      if (!side) {
        const hubTop = mad(c, f.y, stepH * Math.max(0, layers - 1) + coreR * 0.55)
        stalk(ctx, m, [mad(c, f.y, -coreR * 0.6), lerp(c, hubTop, 0.5), hubTop], coreR, coreR * 0.45, { f0: bind[0], f1: bind[0], ph: bind[1], flare: 0.15, sides: 8, tone: [0.15, 0.4], glow: 0.1, ground: false })
      }
      for (let l = 0; l < layers; l++) {
        const q = layers > 1 ? l / (layers - 1) : 0, n = Math.round(mix(9, 5, q)), L = R * mix(1, 0.46, q), el = mix(0.12, 0.84, q)
        const baseC = side ? add(c, [0, stepH * l, 0]) : mad(c, f.y, stepH * l)
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + l * 0.78 + wr.range(-0.24, 0.24), rd = radial(f, a); if (side && dot(rd, side) < -0.15) continue
          const d = norm(add(mul(rd, Math.cos(el)), mul(f.y, Math.sin(el)))), p = side ? mad(baseC, rd, R * 0.015) : mad(baseC, rd, coreR * mix(0.32, 0.16, q)), Ll = L * wr.range(0.76, 1.2)
          const droop = clamp(d[1] + po.up * f.y[1] + p[1] / Ll - po.amp * po.w - 0.08, 0, po.droop)
          m.at().root(c, f.y, false)
          lobe(ctx, m, p, d, f.y, Ll, L * po.w * wr.range(0.78, 1.18), { thick: po.thick, waves: po.waves, amp: po.amp, up: po.up, droop, fan: 0.75, phase: bind[1], sway: 0.04, tone: q * 0.28 + wr.range(-0.08, 0.08), glow: 0.74, hold: true, rootAt: hubRoot, bind })
        }
      }
    }
    const R0 = H * 0.36 * mix(0.82, 1.15, g.spread)
    if (plan === 'rosette') {
      holdfast(ctx, m, [0, 0, 0], R0 * 0.42, 0.35, { n: 7, tone: 0.14, ph: 0, lobes: 0.28 })
      stalk(ctx, m, [[0, 0, 0], [0, R0 * 0.1, 0], [0, R0 * 0.18, 0]], R0 * 0.25, R0 * 0.22, { f0: 0, f1: 0, flare: 0.3, sides: 10, tone: [0.15, 0.35], glow: 0.05 })
      whorl([0, R0 * 0.16, 0], UP, R0, po.layers + 1, 'r', { bind: [0, 0], coreR: R0 * 0.22 })
    } else if (plan === 'tiered') {
      const sDir = [Math.cos(a0), 0, Math.sin(a0)], sSide = [-sDir[2], 0, sDir[0]]
      holdfast(ctx, m, [0, 0, 0], H * 0.13, 0.32, { n: 6, tone: 0.1, ph: 0.2, lobes: 0.28 })
      const P = stalk(ctx, m, curve([[0, 0, 0], add(mul(sDir, H * 0.05), [0, H * 0.28, 0]), add(mul(sSide, H * 0.05), [0, H * 0.58, 0]), add(mul(sDir, -H * 0.03), [0, H * 0.84, 0])], 18), H * 0.044, H * 0.022, { f0: 0, f1: 0.28, ph: 0.2, ribs: 8, deep: 0.15, flare: 0.72, tone: [0.08, 0.48], glow: 0.1 }), N = P.length - 1
      for (let i = 0, k = rng.int(3, 4); i < k; i++) {
        const t = mix(0.2, 0.96, i / (k - 1)), j = Math.round(t * N)
        whorl(P[j], norm(sub(P[Math.min(N, j + 1)], P[Math.max(0, j - 1)])), R0 * mix(0.9, 0.46, t), 2, 't' + i, { bind: [0.28 * t, 0.2], coreR: H * mix(0.038, 0.025, t) })
      }
      for (let i = 0; i < 5; i++) {
        const t = mix(0.14, 0.84, (i + 0.5) / 5), j = Math.round(t * N), a = a0 + i * GOLDEN, rd = [Math.cos(a), 0, Math.sin(a)]
        whorl(mad(P[j], rd, H * 0.018), norm(add(UP, mul(rd, 0.3))), R0 * 0.38, 1, 'm' + i, { side: rd, bind: [0.28 * t, 0.2], axisOrigin: P[j] })
      }
    } else if (plan === 'stump') {
      // Weathered, gnarled crooked rotting snag with irregular splintered crown and dense overlapping fungal shelves.
      const h = H * rng.range(0.48, 0.68), rs = H * 0.105, leanA = a0 + 1.1, lx = Math.cos(leanA), lz = Math.sin(leanA)
      const stumpPts = curve([[0, 0, 0], [lx * rs * 0.32, h * 0.34, lz * rs * 0.32], [-lz * rs * 0.28, h * 0.7, lx * rs * 0.28], [lx * rs * 0.18, h, -lz * rs * 0.12]], 14)
      const rSnag = t => rs * mix(1.22, 0.64, t ** 0.9) * (1 + 0.12 * Math.sin(t * 14 + a0))
      const P = stalk(ctx, m, stumpPts, rSnag, 0, { f0: 0, f1: 0, ribs: 9, deep: 0.26, flare: 0.68, cap: 'none', dark: 0.34, tone: [0.04, 0.22], glow: 0, soft: 0.08, gloss: 0.12 }), N = P.length - 1
      holdfast(ctx, m, [0, 0, 0], rs * 2.3, 0.32, { n: 7, tone: 0.04, glow: 0, ph: 0, lobes: 0.3, flanges: true })
      // Jagged broken wood splinters crowning the rotting snag top so it never looks flat-cut.
      const topP = P[N], topE = norm(sub(P[N], P[N - 1])), topR = rSnag(1)
      for (let i = 0; i < 6; i++) {
        const a = a0 + i / 6 * TAU + rng.range(-0.25, 0.25), rd = [Math.cos(a), 0, Math.sin(a)], spH = topR * rng.range(0.65, 1.55)
        const base = add(mad(topP, rd, topR * 0.42), mul(topE, -topR * 0.45)), tip = add(mad(topP, rd, topR * 0.52), mul(topE, spH))
        stalk(ctx, m, [base, lerp(base, tip, 0.5), tip], topR * 0.34, topR * 0.06, { f0: 0, f1: 0, flare: 0, sides: 5, cap: 'point', dark: 0.3, tone: [0.03, 0.18], glow: 0, ground: false, soft: 0.08, gloss: 0.1 })
      }
      for (let i = 0, k = rng.int(6, 9); i < k; i++) { const t = mix(0.16, 0.88, i / (k - 1)), j = Math.round(t * N), a = a0 + i * 2.1, rd = [Math.cos(a), 0, Math.sin(a)]; whorl(mad(P[j], rd, rSnag(t) * 0.55), norm(add(UP, mul(rd, 0.32))), R0 * rng.range(0.45, 0.68), 2, 's' + i, { side: rd, bind: [0, 0], axisOrigin: [0, 0, 0] }) }
      whorl(topP, UP, R0 * 0.56, 2, 'top', { bind: [0, 0], coreR: topR * 0.55, axisOrigin: [0, 0, 0] })
    } else {
      holdfast(ctx, m, [0, 0, 0], H * 0.14, 0.28, { n: 6, tone: 0.12, ph: 0.2, lobes: 0.28 })
      for (let i = 0, k = clamp(Math.round(g.arms), 3, 5); i < k; i++) {
        const a = a0 + i / k * TAU + rng.range(-0.2, 0.2), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], h = H * mix(0.44, 0.18, i / Math.max(1, k - 1)), top = add(mul(out, H * rng.range(0.16, 0.26)), [0, h, 0])
        const P = stalk(ctx, m, curve([mul(out, H * 0.02), add(add(mul(out, H * 0.07), mul(side, H * 0.03 * (i % 2 ? 1 : -1))), [0, h * 0.5, 0]), top], 12), H * 0.03, H * 0.018, { f0: 0, f1: 0.18, ph: 0.2, ribs: 6, deep: 0.12, flare: 0.55, tone: [0.1, 0.45], glow: 0.1 })
        whorl(P.at(-1), norm(add(UP, mul(out, 0.36))), R0 * rng.range(0.48, 0.62), 3, 'c' + i, { bind: [0.18, 0.2], coreR: H * 0.026 })
      }
    }
    m.at()
  },
})

// 14. ONELEAVES: the whole plant is one leaf.
defineFamily({
  id: 'oneleaf', name: 'Oneleaves', habitat: 'canopy', echo: 'elephant ears and giant rhubarb',
  about: 'A single colossal leaf on one stalk, veined with light and curling at its edges. It hangs like a banner, opens like an umbrella or arches over the ground like a hood, and it is the whole plant.',
  height: [1.5, 5], skins: { plain: 3, mottled: 2, banded: 2, marbled: 2 }, nouns: ['leaf', 'ear', 'banner', 'sail', 'hood', 'frond'],
  genes: { girth: [0.018, 0.035], tipSize: [0.85, 1.2], veins: [0.5, 1], run: [0.4, 0.9], signal: [0.15, 0.5], train: [1, 3], restless: [0.1, 0.5], breath: [0, 0.3], beat: [0, 0], shy: [0.2, 1], coil: [0.2, 0.8], duck: [0.5, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, ts = clamp(g.tipSize, 0.6, 1.3)
    const plan = ctx.once('plan', r => r.weighted({ banner: 3, umbrella: 2, hood: 2.5, cradle: 2, sail: 2 }))
    const lo = ctx.once('leaf', r => ({ shape: r.pick(['heart', 'arrow', 'lance', 'kidney', 'fiddle', 'lobed', 'round']), wide: r.range(0.85, 1.28), cup: r.range(0, 0.5), curl: r.range(0.14, 0.72), arch: r.range(0.1, 0.58), tip: r.range(-0.3, 0.58), ruffle: r.range(0, 0.45), frills: r.int(4, 8), wave: r.range(-0.55, 0.55), veins: r.int(8, 14), slant: r.range(0.55, 1.2), depth: r.range(0.24, 0.42), lobes: r.int(2, 4), lit: 0.65 + 0.35 * g.veins, soft: r.range(0.72, 0.92), pleat: 0.018 }))
    const a0 = rng.range(0, TAU), out = [Math.cos(a0), 0, Math.sin(a0)], r0 = H * g.girth, L = H * 0.62 * ts, ph = 0.2, sk = { f0: 0, f1: 0.42, ph, ribs: 6, glow: 0.24, tone: [0.08, 0.72] }, back = BACK[lo.shape] ?? 0
    const beadP = rooted(PROFILES.bead, 0.35), dropP = rooted(PROFILES.drop, 0.45)
    // Basal sheaths and root buttresses are stem-tissue rooted on the stalk axis so they never beat against the foot.
    const footRoot = p => m.root([0, p[1], 0], UP, false).bind(0, ph)
    holdfast(ctx, m, [0, 0, 0], r0 * 2.5, 0.22, { n: 5, tone: 0.08, glow: 0.04, ph, lobes: 0.26, flanges: true })
    for (let i = 0; i < 4; i++) {
      const a = a0 + i / 4 * TAU + 0.5, rd = [Math.cos(a), 0, Math.sin(a)], y = norm(add(UP, mul(rd, 0.3)))
      m.at().root([0, 0, 0], UP, false).bind(0, ph)
      blade(ctx, m, faceFrame(mul(rd, r0 * 0.6), y, mul(rd, -1)), H * rng.range(0.09, 0.16), { shape: 'sword', wide: 2.1, wrap: 2.8, cup: 0.22, lit: 0.38, tone: -0.1, pleat: 0 }, { phase: ph, sway: 0.02, hold: true, nu: 6, nv: 9, rootAt: footRoot })
    }
    const dewP = [[0, -0.35], [0.22, 0], [0.52, 0.55], [0.9, 1.35], [0.96, 1.95], [0.74, 2.55], [0.36, 3.05], [0, 3.35]]
    const leafAt = (pts, y, face, o, len = L, dew = false) => {
      const P = stalk(ctx, m, pts, r0, r0 * 0.56, sk), tip = P.at(-1), f = faceFrame(tip, y, face), A = len * 0.07
      m.at().root(tip, f.y, false).bind(0.42, ph); m.held = true
      const pos = blade(ctx, m, f, len, o, { phase: ph, amp: A, nu: 44, nv: 60, hold: true })
      turned(m, mad(tip, f.y, -r0 * 0.75), f.y, r0 * 0.82, beadP, { sides: ctx.sides(10), paint: () => m.flex(A, 0, ph).skin(0.5, 0.65).ink(pal.stemAt(0.75)).glow(pal.glow, 0.38 * ctx.lit) })
      midrib(ctx, m, pos, r0 * 0.56, { amp: A, phase: ph, glow: 0.85, n: 20 })
      if (dew) {
        const apex = pos(0, 1)
        if (apex[1] > r0 * 3.5 + H * 0.04) turned(m, mad(apex, [0, -1, 0], -r0 * 0.15), [0, -1, 0], r0 * 0.72, dewP, { sides: ctx.sides(12), paint: v => m.flex(A, 1, ph).skin(0.86, 0.98, 0.38).ink(pal.tip).glow(pal.glow2, (0.6 + 0.4 * v) * ctx.lit) })
      }
      m.held = false
    }
    if (plan === 'umbrella') {
      const P = stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.35, 0], [out[0] * H * 0.05, H * 0.72, out[2] * H * 0.05]], 16), r0, r0 * 0.6, sk), top = P.at(-1), f = frame(mad(top, UP, r0 * 0.55), norm(add(UP, mul(out, 0.15))), out)
      m.at().root(top, UP, false).bind(0.42, ph); m.held = true
      const pos = shield(ctx, m, f, L * 0.72, { ...lo, arch: 0.25 + lo.arch * 0.48, cup: lo.cup * 0.4, curl: lo.curl * 0.6 - 0.18, lobes: lo.shape === 'lobed' ? lo.lobes + 4 : 0, veins: lo.veins + 4 }, { phase: ph, sway: 0.07, hold: true })
      turned(m, mad(top, UP, -r0 * 0.45), UP, r0 * 0.85, beadP, { sides: ctx.sides(10), paint: () => m.flex(0, 0, ph).skin(0.5, 0.65).ink(pal.stemAt(0.75)).glow(pal.glow2, 0.55 * ctx.lit) })
      // Glowing marginal dew beads round the peltate umbrella rim.
      for (let i = 0, nb = lo.veins + 4; i < nb; i++) {
        const a = i / nb * TAU, ep = pos(a, 0.99)
        if (ep[1] > H * 0.12) turned(m, mad(ep, [0, -1, 0], -r0 * 0.08), [0, -1, 0], r0 * 0.38, dropP, { sides: 6, paint: v => m.flex(L * 0.72 * 0.07, 1, ph).skin(0.85, 0.96, 0.3).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * ctx.lit) })
      }
      m.held = false
    } else if (plan === 'banner') leafAt(curve([[0, 0, 0], [out[0] * H * 0.02, H * 0.4, out[2] * H * 0.02], add(mul(out, H * 0.12), [0, H * 0.78, 0])], 18), norm(add(mul(out, 0.7), [0, -0.45, 0])), norm(add(UP, mul(out, 0.6))), lo, L, true)
    else if (plan === 'hood') leafAt(curve([[0, 0, 0], [0, H * 0.45, 0], add(mul(out, H * 0.08), [0, H * 0.7, 0]), add(mul(out, H * 0.2), [0, H * 0.7, 0])], 18), norm(add(out, [0, 0.1, 0])), [0, -1, 0], { ...lo, arch: -(0.5 + lo.arch), cup: 0.5 + lo.cup, tip: Math.abs(lo.tip) }, L, true)
    else if (plan === 'cradle') {
      const y0 = Math.max(H * 0.25, back * L * 0.96 + H * 0.04)
      leafAt(curve([[0, 0, 0], [0, y0 * 0.55, 0], add(mul(out, H * 0.05), [0, y0, 0])], 10), norm(add(UP, mul(out, 0.45))), norm(add(mul(out, -1), [0, 0.4, 0])), { ...lo, cup: 0.7 + lo.cup, arch: 0, tip: -0.3 - Math.abs(lo.tip) })
    } else {
      const len = L * 1.38, y0 = Math.max(H * 0.12, back * len * 1.06)
      leafAt(curve([[0, 0, 0], [out[0] * H * 0.015, y0 * 0.5, out[2] * H * 0.015], [out[0] * H * 0.03, y0, out[2] * H * 0.03]], 8), norm(add(UP, mul(out, 0.18))), out, { ...lo, wave: lo.wave < 0 ? -0.8 : 0.8, arch: lo.arch * 0.4, cup: lo.cup * 0.5 }, len)
    }
    m.at()
  },
})

// 15. LEAFHANDS: a handful of huge leaves, no two alike.
defineFamily({
  id: 'leafhand', name: 'Leafhands', habitat: 'meadow', echo: 'hostas and taro clumps',
  about: 'A handful of huge leaves from one crown, no two the same shape: a heart beside a sword beside a fan. They stand like a spread hand, cup like a bowl or splay out over the grass.',
  height: [0.6, 2], skins: { plain: 3, mottled: 2, banded: 2 }, nouns: ['hand', 'clump', 'leaf', 'fan', 'palm'],
  genes: { leaves: [4, 7, 5, 'Leaves', 'shape'], spread: [0.4, 1], tipSize: [0.85, 1.2], veins: [0.3, 0.9], run: [0.3, 0.8], signal: [0.15, 0.5], restless: [0.1, 0.5], breath: [0, 0.3], beat: [0, 0], shy: [0.2, 1], coil: [0.2, 0.7] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, ts = clamp(g.tipSize, 0.6, 1.3)
    const plan = ctx.once('plan', r => r.weighted({ fan: 3, cup: 2.5, splay: 2.5, reach: 2 }))
    const shapes = ctx.once('shapes', r => { const s = SHAPES.slice(); for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(r.next() * (i + 1)); [s[i], s[j]] = [s[j], s[i]] } return s })
    const n = clamp(Math.round(g.leaves), 4, 7), a0 = rng.range(0, TAU), X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const shootP = rooted(PROFILES.drop, 0.45)
    // One coherent living crown about [0, 0, 0]: breathing, throbbing, beating and swaying move smoothly by height so nothing ever slips.
    ride(m, p => [H * 0.08, clamp(p[1] / H), 0.2, [0, 0, 0], 0, 0.2], () => {
      knot(ctx, m, [0, 0, 0], H * 0.086, 0.66, { tone: 0.1, glow: 0.05, ribs: 7, ribDepth: 0.28 })
      for (let i = 0; i < 6; i++) {
        const a = a0 + i / 6 * TAU + 0.3, rd = [Math.cos(a), 0, Math.sin(a)], y = norm(add(UP, mul(rd, 0.42)))
        blade(ctx, m, faceFrame(mul(rd, H * 0.036), y, mul(rd, -1)), H * rng.range(0.09, 0.15), { shape: 'lance', wide: 1.45, wrap: 2.3, cup: 0.3, lit: 0.28, tone: -0.14, pleat: 0 }, { phase: 0.2, sway: 0.04, nu: 6, nv: 8 })
      }
      for (let i = 0; i < 3; i++) {
        const a = a0 + i / 3 * TAU + 0.8, d = norm([Math.cos(a) * 0.26, 1, Math.sin(a) * 0.26])
        turned(m.at(), [Math.cos(a) * H * 0.015, H * 0.03, Math.sin(a) * H * 0.015], d, H * 0.022, shootP, { sides: ctx.sides(7), paint: v => m.flex(H * 0.015, v, 0.2).skin(0.7, 0.82).ink(pal.leafAt(0.45 + v * 0.45)).glow(pal.glow2, smooth(0.35, 1, v) * 0.72 * ctx.lit) })
      }
      for (let i = 0; i < n; i++) {
        const q = n > 1 ? i / (n - 1) : 0.5, lr = ctx.fork('l' + i).rng, sh = shapes[i]
        const o = { shape: sh, wide: lr.range(0.78, 1.18), cup: lr.range(0.05, 0.52), curl: lr.range(-0.15, 0.52), arch: lr.range(0.08, 0.5), tip: lr.range(-0.25, 0.45), ruffle: lr.chance(0.45) ? lr.range(0.14, 0.36) : 0, frills: lr.int(3, 6), wave: lr.range(-0.35, 0.35), veins: lr.int(6, 11), slant: lr.range(0.5, 1.1), depth: lr.range(0.22, 0.4), lobes: lr.int(2, 4), lit: 0.45 + 0.5 * g.veins, tone: lr.range(-0.1, 0.15), pleat: 0.014 }
        const L = H * lr.range(0.42, 0.6) * ts * (sh === 'sword' ? 1.28 : sh === 'round' || sh === 'kidney' ? 0.82 : 1)
        let dir, face, Lp
        if (plan === 'fan') {
          // Generous angular spread and gentle Z-stagger let every unique blade silhouette read cleanly side by side.
          const outK = Math.abs(q - 0.5) * 2, th = mix(-1, 1, q) * 0.86 * (0.72 + 0.28 * g.spread), stag = (i % 2 ? 1 : -1) * 0.22
          dir = norm(add(add(mul(UP, Math.cos(th)), mul(X, Math.sin(th))), mul(Z, stag))); face = norm(add(Z, mul(UP, 0.36 * outK))); Lp = H * mix(0.24, 0.38, 1 - outK * 0.55)
        } else if (plan === 'cup') {
          const a = a0 + i / n * TAU, rd = [Math.cos(a), 0, Math.sin(a)]
          dir = norm(add(UP, mul(rd, 0.62))); face = mul(rd, -1); Lp = H * lr.range(0.18, 0.3); o.tip = -Math.abs(o.tip) - 0.25; o.arch = 0
        } else if (plan === 'splay') {
          const a = a0 + i / n * TAU + lr.range(-0.14, 0.14), rd = [Math.cos(a), 0, Math.sin(a)]
          dir = norm(add(UP, mul(rd, 1.22))); face = UP; Lp = H * lr.range(0.18, 0.32); o.arch = Math.min(0.75, 0.32 + o.arch)
        } else {
          const a = a0 + (q - 0.5) * 1.65, rd = [Math.cos(a), 0, Math.sin(a)]
          dir = norm(add(UP, mul(rd, mix(0.42, 1.25, q)))); face = UP; Lp = H * mix(0.32, 0.18, q)
        }
        const b = mad([0, H * 0.025, 0], dir, H * 0.02)
        leafUnit(ctx, m, curve([b, mad(b, dir, Lp * 0.5), mad(b, dir, Lp)], 8), L, o, { face, phase: 0.2, sway: 0.08, w: H * 0.011, nu: 28, nv: 44, rib: true })
      }
    })
    m.at()
  },
})

// 16. LEAFSWARMS: a rootless flock of leaves on lit threads.
defineFamily({
  id: 'leafswarm', name: 'Leafswarms', habitat: 'adrift', echo: 'falling leaves and starling flocks',
  about: 'A rootless colony of leaves joined by fine lit threads into one body. It drifts and wanders, turning together like a flock, and light runs out from the seed at its heart along every thread.',
  height: [1, 3], skins: { plain: 3, mottled: 2, banded: 1 }, nouns: ['swarm', 'flock', 'drift', 'murmur', 'school'],
  genes: { leaves: [12, 30, 20, 'Leaves', 'shape'], hover: [0.5, 1], roam: [0.3, 0.9], roll: [0, 0], spin: [0, 0.25], restless: [0.3, 0.9], run: [0.5, 1], dots: [0.3, 0.8], signal: [0.3, 0.8], train: [1.5, 4], shy: [0.3, 1.2], whole: [0.3, 0.8], breath: [0, 0.2], beat: [0, 0] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ cloud: 3, stream: 2.5, vee: 2, ring: 2, sheet: 2 }))
    const lo = ctx.once('leaf', r => ({ shape: r.pick(['lance', 'heart', 'round', 'fiddle', 'arrow', 'kidney', 'lobed']), wide: r.range(0.76, 1.15), cup: r.range(0.08, 0.42), curl: r.range(-0.18, 0.34), arch: r.range(-0.25, 0.35), tip: r.range(-0.25, 0.35), veins: r.int(5, 8), lit: r.range(0.65, 1), ruffle: r.range(0, 0.22), frills: r.int(3, 5), depth: 0.32, lobes: 3, pleat: 0.01 }))
    const n = clamp(Math.round(g.leaves), 8, 32), c = [0, H * 0.6, 0], a0 = rng.range(0, TAU), head = [Math.cos(a0), 0, Math.sin(a0)], side = [-head[2], 0, head[0]], o = rng.range(0, 9)
    const at = (u, s, y) => add(c, add(mul(head, u * H), add(mul(side, s * H), [0, y * H, 0])))
    const pts = [], meta = []
    for (let tries = 0; pts.length < n && tries < n * 60; tries++) {
      let p, fly = head, rank = 0.5
      if (plan === 'stream') {
        const u = rng.range(-1, 1); p = at(u * 0.45, 0.16 * Math.sin(u * 4 + o) + rng.range(-0.06, 0.06), 0.06 * Math.sin(u * 6) + rng.range(-0.05, 0.05))
        fly = norm(add(head, mul(side, 0.64 * Math.cos(u * 4 + o)))); rank = 0.5 + 0.5 * u
      } else if (plan === 'vee') {
        const k = rng.next(), s = rng.sign(); p = at(0.3 - k * 0.5, s * k * 0.4 + rng.range(-0.03, 0.03), rng.range(-0.05, 0.05) + k * 0.05)
        fly = norm(add(head, mul(side, s * 0.22))); rank = 1 - k
      } else if (plan === 'ring') {
        const a = rng.range(0, TAU); p = at(Math.cos(a) * 0.33 + rng.range(-0.04, 0.04), Math.sin(a) * 0.33 + rng.range(-0.04, 0.04), 0.08 * Math.sin(a * 2 + o) + rng.range(-0.03, 0.03))
        fly = norm(add(mul(head, -Math.sin(a)), mul(side, Math.cos(a)))); rank = 0.5 + 0.3 * Math.sin(a * 2 + o)
      } else if (plan === 'sheet') {
        const u = rng.range(-1, 1), s = rng.range(-1, 1); p = at(u * 0.4, s * 0.3, -0.1 * (u * u + s * s) + rng.range(-0.03, 0.03))
        fly = norm(add(head, [0, -0.2 * u, 0])); rank = 0.5 + 0.4 * u
      } else {
        const d = rng.dir(), r = Math.cbrt(rng.next()); p = at(d[0] * r * 0.42, d[2] * r * 0.3, d[1] * r * 0.22)
        rank = 0.5 + 0.4 * d[0] * r
      }
      if (dist(c, p) > H * 0.09 && pts.every(q => dist(q, p) > H * 0.09)) { pts.push(p); meta.push({ fly, rank }) }
    }
    const nodes = [c, ...pts], used = new Set([0]), edges = [], best = nodes.map(p => [dist(p, c), 0])
    while (used.size < nodes.length) {
      let k = -1; for (let i = 1; i < nodes.length; i++) if (!used.has(i) && (k < 0 || best[i][0] < best[k][0])) k = i
      used.add(k); edges.push([best[k][1], k])
      for (let i = 1; i < nodes.length; i++) if (!used.has(i)) { const d = dist(nodes[i], nodes[k]); if (d < best[i][0]) best[i] = [d, k] }
    }
    for (let i = 1, extra = 0; i < nodes.length && extra < 4; i++) {
      let k = -1, bd = Infinity
      for (let j = 1; j < nodes.length; j++) { if (j === i || edges.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) continue; const d = dist(nodes[i], nodes[j]); if (d < bd) { bd = d; k = j } }
      if (k > 0 && bd < H * 0.22 && rng.chance(0.3)) { edges.push([i, k]); extra++ }
    }
    const Rb = Math.max(H * 0.2, ...pts.map(p => dist(p, c))) + H * 0.18, A = H * 0.035
    ctx.body = { c, r: Rb }
    const al = p => clamp(dist(p, c) / Rb), phs = p => 0.5 + 0.35 * dot(sub(p, c), head) / Rb + 0.15 * dot(sub(p, c), side) / Rb
    ride(m, p => [A, al(p), phs(p), c, 0, phs(p)], () => {
      for (const [a, b] of edges) {
        const P0 = nodes[a], P1 = nodes[b], sag = dist(P0, P1) * 0.09, t0 = m.solid.length
        const q1 = add(lerp(P0, P1, 0.34), [0, -sag * 0.85, 0]), q2 = add(lerp(P0, P1, 0.66), [0, -sag * 0.85, 0])
        m.at(); tube(m, curve([P0, q1, q2, P1], 10), { sides: 4, cap: 'round', radius: () => H * 0.002, paint: t => m.skin(0.65, 0.72).ink(pal.threadAt(0.3 + 0.4 * t)).glow(pal.glow, 0.58 * ctx.lit) })
        seal(m, t0)
      }
      for (const p of pts) turned(m.at(), mad(p, UP, -H * 0.0042), UP, H * 0.0042, PROFILES.ball, { sides: 6, paint: () => m.skin(0.65, 0.85).ink(pal.nubAt(0.6)).glow(pal.glow2, 0.72 * ctx.lit) })
      turned(m.at(), mad(c, UP, -H * 0.017), UP, H * 0.017, PROFILES.ball, { sides: ctx.sides(10), paint: () => m.skin(0.6, 0.85).ink(pal.tip).glow(pal.glow2, 0.96 * ctx.lit) })
      for (let i = 0; i < 6; i++) {
        const a = a0 + i / 6 * TAU + 0.4, d = norm([Math.cos(a), 0.22 * (i % 2 ? 1 : -1), Math.sin(a)])
        blade(ctx, m, faceFrame(c, d, UP), H * 0.088, { shape: 'lance', wide: 0.58, cup: 0.25, lit: 0.92, tone: 0.22, pleat: 0 }, { phase: phs(c), sway: 0, nu: 6, nv: 9 })
      }
      m.at(); m.glass(); turned(m, mad(c, UP, -H * 0.036), UP, H * 0.036, PROFILES.ball, { sides: ctx.sides(12), paint: v => m.skin(0.9, 0.95, 0.42).ink(pal.discAt(clamp(0.3 + v * 0.5))).glow(pal.glow, 0.22 * ctx.lit) }); m.glass(false)
    })
    pts.forEach((p, i) => {
      const lr = ctx.fork('lf' + i).rng, { fly, rank } = meta[i], bank = dot(sub(p, c), side) / Rb * 0.55
      const y = norm(add(fly, [lr.range(-0.2, 0.2), lr.range(-0.14, 0.14), lr.range(-0.2, 0.2)])), face = norm(add(UP, mul(side, bank + lr.range(-0.25, 0.25))))
      const L = H * mix(0.1, 0.175, clamp(rank)) * lr.range(0.86, 1.1), Lp = L * 0.22, b = mad(p, y, Lp), a0l = al(p), a1 = Math.min(1, a0l + 0.38), am = mix(a0l, a1, Lp / (Lp + L)), ph = phs(p)
      m.at().root(c, UP).bind(0, ph); m.held = true
      const t0 = m.solid.length
      tube(m, [p, mad(p, y, Lp * 0.5), b], { sides: 4, cap: 'round', radius: t => H * 0.003 * (1.2 - 0.5 * t), paint: t => m.flex(A, mix(a0l, am, t), ph).skin(0.5, 0.5).ink(pal.stemAt(0.6)).glow(pal.glow, 0.35 * ctx.lit) })
      seal(m, t0)
      blade(ctx, m, faceFrame(mad(b, y, -H * 0.003), y, face), L, { ...lo, tone: lr.range(-0.1, 0.15) }, { phase: ph, amp: A, al: [am, a1], hold: true, nu: 16, nv: 24 })
      // Delicate trailing drift silk off the rear-most leaves of the flock, sharing exact motion at p.
      if (rank < 0.35 && i % 2 === 0) tentacle(ctx, m, p, norm(add(mul(fly, -1), [0, -0.25, 0])), L * 0.72, H * 0.0018, { hold: true, amp: A, al: [a0l, Math.min(1, a0l + 0.45)], phase: ph, curl: 0.2, knob: 1.5, tone: 0.5, glow: 0.75, sides: 4, seg: 6 })
      m.held = false
    })
    m.at()
  },
})

// 17. LEAFTOWERS: leaves wrapped edge to edge into a spiral tower.
defineFamily({
  id: 'leaftower', name: 'Leaftowers', habitat: 'thicket', echo: 'spiral gingers and aloes',
  about: 'Leaves stacked edge to edge into a tall spiral, each wrapped round the core so no stem shows. The tower tapers to a lit bud, swells like a spindle or twists as it climbs, and the leaf tips curl out like flames.',
  height: [1.5, 4.5], skins: { plain: 3, banded: 2, mottled: 2 }, nouns: ['tower', 'spire', 'spiral', 'torch', 'column'],
  genes: { leaves: [16, 34, 24, 'Leaves', 'shape'], spread: [0.3, 1], curl: [0, 1], veins: [0.3, 0.9], run: [0.4, 0.9], signal: [0.2, 0.6], train: [1.5, 4], restless: [0, 0.3], breath: [0, 0.3], beat: [0, 0], shy: [0.2, 1], whole: [0.2, 0.7] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const plan = ctx.once('plan', r => r.weighted({ spire: 3, column: 2.5, twisted: 2.2, double: 2, bulb: 2.2 }))
    const lo = ctx.once('leaf', r => ({ shape: r.pick(['lance', 'heart', 'round', 'kidney', 'fiddle']), cup: r.range(0, 0.25), ruffle: r.range(0, 0.32), frills: r.int(3, 6), veins: r.int(6, 10), slant: r.range(0.5, 1), lit: 0.45 + 0.5 * g.veins, soft: r.range(0.62, 0.86), step: r.range(0.3, 0.42), pleat: 0.011 }))
    const Ht = H * 0.9, n = clamp(Math.round(g.leaves), 14, 36), R0 = H * mix(0.11, 0.19, g.spread), core = R0 * 0.28, a0 = rng.range(0, TAU)
    const lean = plan === 'twisted' ? rng.range(0.22, 0.38) : rng.range(0, 0.05), bx = Math.cos(a0) * lean * H, bz = Math.sin(a0) * lean * H, sw = plan === 'twisted' ? -0.78 : 0.4
    const budP = rooted(PROFILES.drop, 0.45)
    knot(ctx, m, [0, 0, 0], core * 1.9, 0.34, { tone: 0.1, ribs: 6, ribDepth: 0.22 })
    const P = stalk(ctx, m, curve([[0, 0, 0], [bx * 0.18, Ht * 0.33, bz * 0.18], [bx * sw, Ht * 0.66, bz * sw], [bx, Ht, bz]], 28), core, core * 0.42, { f0: 0, f1: 0.38, ph: 0.2, flare: 0.35, glow: 0, tone: [0.15, 0.45] }), N = P.length - 1, fs = frames(P)
    // Distinct architectural profiles across the 5 body plans.
    const rad = s => R0 * { spire: 1.32 - 1.04 * s, column: 0.92 + 0.08 * Math.sin(s * Math.PI), twisted: 1.12 - 0.68 * s, double: 1.06 - 0.56 * s, bulb: 0.46 + 1.06 * Math.sin(Math.PI * mix(0.05, 0.95, s)) }[plan]
    const step = plan === 'double' ? Math.PI : TAU * lo.step * (plan === 'twisted' ? 1.25 : 1), ref = halfWidth(lo.shape, 0.5, lo)
    // Every leaf is stem-tissue rooted on the hidden core centerline at its vertex height, so wrapped layers breathe and sway together with zero slip.
    const coreRoot = p => {
      const s = clamp(p[1] / Ht), f = s * N, j = Math.min(N - 1, Math.floor(f))
      m.root(lerp(P[j], P[j + 1], f - j), UP, false).bind(0.38 * s, 0.2)
    }
    // Basal skirt leaves flare gently outward to anchor the tower cleanly on the ground instead of balancing on a narrow foot.
    for (let i = 0; i < 6; i++) {
      const th = a0 + i / 6 * TAU, rd = norm(add(mul(fs[0].x, Math.cos(th)), mul(fs[0].z, Math.sin(th))))
      const y = norm(add(mul(UP, 0.58), mul(rd, 0.82))), L = Ht * 0.24
      m.at().root(P[0], UP, false).bind(0, 0.2)
      blade(ctx, m, faceFrame(mad([0, H * 0.008, 0], rd, core * 0.65), y, mul(rd, -1)), L, { ...lo, wide: 1.38, backScale: 0, wrap: Math.min(2.2, L / Math.max(rad(0) * 1.15, H * 0.05)), tip: -(0.18 + 0.36 * g.curl), arch: 0.22, tone: -0.12 }, { phase: 0.2, sway: 0.03, hold: true, nu: 14, nv: 18, rootAt: coreRoot })
    }
    for (let i = 0; i < n; i++) {
      const s = mix(0.02, 0.93, (i / (n - 1)) ** 1.08), F = fs[Math.round(s * N)], th = a0 + i * step + (plan === 'double' ? Math.floor(i / 2) * 0.35 : 0)
      const rd = norm(add(mul(F.x, Math.cos(th)), mul(F.z, Math.sin(th)))), L = Ht * 0.31 * (1 - 0.42 * s), cr = core * mix(1, 0.42, s)
      const tilt = Math.asin(clamp((rad(s) - cr) / L, 0.08, 0.85)) + 0.26 * smooth(0.14, 0, s), y = norm(add(mul(F.y, Math.cos(tilt)), mul(rd, Math.sin(tilt))))
      const rm = cr + L * 0.5 * Math.sin(tilt), arc = (plan === 'double' ? Math.PI * 1.18 : step * 1.32) * rad(s) / 2, wide = clamp(arc / L / ref, 0.55, 2.55)
      m.at().root(F.o, UP, false).bind(0.38 * s, 0.2)
      blade(ctx, m, faceFrame(mad(F.o, rd, cr * 0.65), y, mul(rd, -1)), L, { ...lo, wide, backScale: smooth(0.04, 0.2, s), wrap: Math.min(3.8, L / Math.max(rm, H * 0.02)), tip: -(0.28 + 0.78 * g.curl) * (plan === 'column' ? 1.45 : 1), arch: 0, tone: plan === 'double' ? (i % 2 ? 0.16 : -0.1) : s * 0.22 }, { phase: 0.2, sway: 0.035, hold: true, nu: 18, nv: 24, rootAt: coreRoot })
    }
    const e = norm(sub(P[N], P[N - 1])), apexF = frame(P[N], e)
    m.at().root(P[N], e, false).bind(0.38, 0.2); m.held = true
    turned(m, mad(P[N], e, -core * 0.3), e, Math.max(core * 0.94, H * 0.016), budP, { sides: ctx.sides(10), paint: v => m.flex(0, v, 0.2).skin(0.7, 0.86).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.4 + 0.6 * v) * ctx.lit) })
    for (let i = 0; i < 4; i++) {
      const a = a0 + i / 4 * TAU, rd = radial(apexF, a), y = norm(add(e, mul(rd, 0.24)))
      blade(ctx, m, faceFrame(mad(P[N], rd, core * 0.26), y, mul(rd, -1)), Math.max(core * 2.9, H * 0.058), { shape: 'lance', wide: 0.85, cup: 0.35, tip: -0.35, lit: 0.92, tone: 0.32, pleat: 0 }, { phase: 0.2, sway: 0.03, hold: true, nu: 6, nv: 8 })
    }
    m.held = false
    m.at()
  },
})
