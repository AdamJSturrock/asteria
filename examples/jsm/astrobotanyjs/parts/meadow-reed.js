// Pipereeds: stems built joint by joint, a toothed sheath at every node and something hung there:
// whorls of needles, umbrella discs or funnels. Spore cones of tiled shields, or umbels of rays, on top.
import { add, clamp, cross, dirToLocal, dot, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { around, DOWN, few, hold, out, shade, UP, walk } from './meadow.js'

/** One stem as a chain of internodes: short at the foot, long in the middle, short again under the head. Joints go into J. */
function jointed(G, rng, J, stem, p, d, L, { r0, r1, n, kink = 0, rise = 0.15, wander = 0.1, depth = 0, from, tip = true, curl = 0, side }) {
  const w = Array.from({ length: n }, (_, i) => 0.5 + Math.sin(Math.PI * Math.min(1, (i + 0.5) / n * 1.25)) ** 0.8), sum = w.reduce((a, b) => a + b, 0)
  const ax = side ?? around(d, rng.range(0, TAU)), limbs = []; let node = from, q = p, dir = norm(d)
  for (let i = 0; i < n; i++) {
    const limb = G.limb(q, dir, L * w[i] / sum, { r0: mix(r0, r1, i / n), r1: mix(r0, r1, (i + 0.85) / n), steps: 3, wander, rise, depth, from: node, tip: tip && i === n - 1, flare: !i && q[1] < 0.01 ? 0.7 : 0 })
    limb.seg = true; limb.last = i === n - 1; limbs.push(limb)
    if (i || q[1] > 0.01) J.push({ node: limb.nodes[0], dir, k: i / Math.max(1, n - 1), stem, depth })
    node = limb.nodes[limb.nodes.length - 1]; q = node.p; dir = limb.dir
    if (kink) dir = norm(rotate(dir, ax, kink * (i % 2 ? 1 : -1) * rng.range(0.7, 1.2)))
    if (curl) dir = norm(rotate(dir, ax, curl / n))
  }
  return limbs
}
const segs = H => Math.max(5, Math.round(H * 3.6 + 3.5))
const reed = (G, J) => Object.assign(G.done(), { joints: J })
Object.assign(FORMS, {
  /** A stand of culms from one creeping root, the tallest in the middle. */
  grove(rng, g) {
    const G = new Grower(rng), J = [], H = g.height, n = Math.max(3, Math.round(g.arms * 1.15)), r = H * g.girth
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3), h = H * mix(1, 0.4, q) * rng.range(0.8, 1.1); jointed(G, rng, J, i, [Math.cos(a) * q * r * 6, 0, Math.sin(a) * q * r * 6], out(a, q * mix(0.05, 0.4, g.spread)), h, { r0: r * mix(1, 0.7, q), r1: r * 0.45, n: segs(h), rise: 0.12 - g.droop * 0.4, curl: g.droop * 1.2 * q, side: [-Math.sin(a), 0, Math.cos(a)], wander: g.wander * 0.2 }) }
    return reed(G, J)
  },
  /** One leading stem, maybe a second or third: horsetail habit. */
  horsetail(rng, g) {
    const G = new Grower(rng), J = [], H = g.height, n = 1 + (rng.chance(0.4) ? rng.int(1, 2) : 0), r = H * g.girth
    for (let i = 0; i < n; i++) { const a = rng.range(0, TAU), h = H * (i ? rng.range(0.55, 0.8) : 1); jointed(G, rng, J, i, [Math.cos(a) * r * 3 * Math.sign(i), 0, Math.sin(a) * r * 3 * Math.sign(i)], out(a, i ? rng.range(0.1, 0.3) : g.lean * 0.15), h, { r0: r, r1: r * 0.55, n: segs(h) + 2, wander: g.wander * 0.15 }) }
    return reed(G, J)
  },
  /** A main stem that hands off pairs of side stems at its lower joints, each turning upward. */
  candelabra(rng, g) {
    const G = new Grower(rng), J = [], H = g.height, r = H * g.girth, n = segs(H) + 1, main = jointed(G, rng, J, 0, [0, 0, 0], out(rng.range(0, TAU), g.lean * 0.1), H, { r0: r, r1: r * 0.5, n, wander: 0.05 })
    const pairs = Math.max(1, Math.min(3, Math.round(g.arms / 2))), a0 = rng.range(0, TAU)
    for (let k = 0; k < pairs; k++) {
      const at = main[Math.round(mix(0.22, 0.6, pairs > 1 ? k / (pairs - 1) : 0.3) * (n - 1))], e = at.nodes[at.nodes.length - 1], left = H - e.p[1]
      for (const s of [0, Math.PI]) { const a = a0 + s + k * 1.3, side = [-Math.sin(a), 0, Math.cos(a)]; jointed(G, rng, J, 1 + k * 2 + (s ? 1 : 0), e.p, out(a, mix(1.35, 1.6, g.spread)), left * rng.range(0.85, 1.05) + H * 0.12 * g.spread, { r0: e.r * 0.8, r1: r * 0.35, n: Math.max(4, segs(left)), rise: 0.05, curl: 1.7, depth: 1, from: e, side, wander: 0.05 }) }
    }
    return reed(G, J)
  },
  /** Stems that turn at every joint, alternately left and right, like a stroke of lightning. */
  zigzag(rng, g) {
    const G = new Grower(rng), J = [], H = g.height, n = Math.max(1, Math.round(g.arms * 0.6)), r = H * g.girth
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rng.range(0, 1), q = n > 1 ? Math.sqrt((i + 0.5) / n) : 0, h = H * mix(1, 0.65, q); jointed(G, rng, J, i, [Math.cos(a) * q * r * 5, 0, Math.sin(a) * q * r * 5], out(a, q * 0.3), h, { r0: r, r1: r * 0.55, n: segs(h), kink: rng.range(0.25, 0.5), rise: 0.35, side: [-Math.sin(a), 0, Math.cos(a)], wander: 0.05 }) }
    return reed(G, J)
  },
})

/** Joints of any skeleton: the form's own, or evenly spaced along foreign limbs. */
function jointsOf(ctx, sk) {
  if (sk.joints) return sk.joints
  const J = [], step = ctx.height * 0.09
  sk.limbs.forEach((l, s) => { const fs = frames(l.nodes.map(n => n.p)), L = fs.length_, n = Math.floor(L / step); for (let i = 1; i <= n; i++) { const f = i * step / L * (fs.length - 1), j = Math.min(fs.length - 2, Math.floor(f)), u = f - j, a = l.nodes[j], b = l.nodes[j + 1]; J.push({ node: { p: lerp(a.p, b.p, u), r: mix(a.r, b.r, u), flex: mix(a.flex, b.flex, u), phase: mix(a.phase, b.phase, u), t: mix(a.t, b.t, u) }, dir: fs[j].y, k: i / (n + 1), stem: s, depth: l.depth }) } })
  return J
}

/** Glossy internodes, faintly fluted, swelling into each node, a lit ring where they meet. */
STEMS.pipe = (ctx, m, sk) => {
  const { rng, pal, lit } = ctx, sides = ctx.detail > 0.4 ? 12 : 10, ribs = 6, ring = rng.chance(0.65) ? rng.range(0.4, 0.9) : 0, dark = rng.range(0.45, 0.75), teeth = rng.int(7, 14), J = jointsOf(ctx, sk)
  m.skin(0.35, 0.75)
  for (const l of sk.limbs) {
    const u0 = l.seg ? 0.07 : 0
    limbTube(ctx, m, l, {
      sides, dense: l.seg ? 3 : 2, cap: l.seg && !l.last ? 'none' : 'round',
      swell: l.seg ? t => 0.94 + 0.16 * Math.exp(-((t - u0) ** 2) * 220) + 0.1 * Math.exp(-((1 - t) ** 2) * 160) : undefined,
      color: (t, T, a) => { const c = pal.stemAt(T), e = l.seg ? Math.exp(-((t - u0) ** 2) * 300) : 0, f = l.seg ? Math.exp(-((1 - t) ** 2) * 120) : 0; return shade(lerp(c, pal.rim, e * 0.7), 1 - f * (1 - dark) - 0.12 * Math.abs(Math.cos(a * ribs / 2)) ** 3) },
      glow: l.seg && ring ? t => [pal.glow, Math.exp(-((t - u0) ** 2) * 900) * ring * lit] : undefined,
    })
  }
  // Toothed sheaths: a short collar round each joint, its rim cut into points.
  for (const j of J) {
    const q = j.node, f = { o: q.p, y: j.dir, x: around(j.dir, 0), z: null }; f.z = cross(f.x, f.y)
    const r = q.r * 1.12, h = q.r * mix(1.1, 1.8, rng.next()), N = 2 * Math.max(3, Math.round(teeth * mix(0.4, 1, ctx.detail)))
    // the sheath is part of the stem: it swells with it round the same axis, so the stem never bulges through it
    m.at().bind(q.flex, q.phase).flex(0).skin(0.5, 0.5)
    surface(m, N, ctx.detail > 0.4 ? 3 : 2, (u, v) => { const a = u * TAU, tooth = u * N % 2 < 1 ? 0 : 1, y = v < 0.5 ? mix(-0.15, 0.55, v * 2) * h : h * (0.55 + (v - 0.5) * 2 * (0.45 + 0.7 * tooth)), rr = r * (1 + 0.25 * smooth(0, h * 1.4, y)); return add(add(q.p, mul(j.dir, y)), add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr))) }, {
      loop: true, thin: true, paint: (u, v, p) => m.root(mad(q.p, j.dir, dot(sub(p, q.p), j.dir)), j.dir, false).ink(lerp(pal.stemAt(clamp(q.t ?? 0.5)), pal.base, smooth(0.5, 1, v) * 0.45), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.9 && u * N % 2 >= 1 ? 0.5 * lit : 0),
    })
  }
  m.at()
}

/** What hangs at the joints. */
export function reedJoints(ctx, m, sk) {
  const { rng, pal, lit, height: H } = ctx, J = jointsOf(ctx, sk)
  const o = ctx.once('pipereed', r => ({
    kind: r.weighted({ whorl: 4, umbrella: 3, funnel: 2, corona: 2 }), shape: r.pick(['tree', 'spindle', 'top', 'even']), lift: r.range(-0.5, 0.7), sag: r.range(0, 1.2), needles: r.int(8, 16),
    reach: r.range(0.09, 0.17), droop: r.range(-0.1, 0.75), ribs: r.int(7, 16), scallop: r.range(0.04, 0.3), every: r.chance(0.3) ? 2 : 1, tipBead: r.chance(0.5), cup: r.range(0.15, 0.5),
  }))
  // A plant of one or two stems wears its ornaments at every joint and larger, so it is never a bare stick.
  const stems = new Set(J.map(j => j.stem)).size, sparse = stems <= 2, big = sparse ? 1.35 : 1
  // Far away, a plant of many joints dresses only some of them; the rhythm still reads.
  const every = Math.max(sparse ? 1 : o.every, ctx.detail < 0.45 ? Math.ceil(J.length / 26) : 1)
  const scale = k => ({ tree: 1.05 - k * 0.75, spindle: 0.35 + Math.sin(Math.PI * k) * 0.8, top: sparse ? 0.3 + 0.7 * k : smooth(0.25, 0.75, k), even: 0.8 }[o.shape]) * big
  J.forEach((j, idx) => {
    const s = scale(j.k) * (j.depth ? 0.7 : 1); if (s < 0.08 || idx % every) return
    const q = j.node, ph = rng.next(), d = j.dir, a0 = rng.range(0, TAU)
    m.at().bind(q.flex, q.phase)
    if (o.kind === 'whorl') {
      const n = few(ctx, o.needles, 0.3), L = H * o.reach * s
      for (let i = 0; i < n; i++) {
        const side = around(d, a0 + i / n * TAU), start = norm(add(side, mul(d, o.lift))), l = L * rng.range(0.85, 1.1)
        const pts = walk(mad(q.p, side, q.r * 0.9), start, l, ctx.k(6, 3), (t, dd) => steer(dd, DOWN, o.sag * 0.12 * t)), loc = hold(m, pts[0], start)
        m.skin(0.5, 0.5); tube(m, pts.map(loc), { sides: ctx.sides(4), radius: t => H * 0.0035 * (1 - t * 0.7), cap: o.tipBead ? 'none' : 'point', paint: t => m.flex(l * 0.35, t, ph).ink(pal.leafAt(0.15 + t * 0.7), 0.6 + 0.4 * t).glow(pal.glow, t ** 6 * 0.4 * lit) })
        if (o.tipBead) { m.skin(0.6, 0.8, 0.3); turned(m, loc(pts[pts.length - 1]), norm(walkDir(pts)), H * 0.004, PROFILES.bead, { sides: ctx.sides(5), paint: v => m.flex(l * 0.35, 1, ph).ink(pal.nubAt(0.5 + 0.5 * v)).glow(pal.glow2, v * 0.8 * lit) }) }
      }
    } else if (o.kind === 'umbrella') {
      const R = H * o.reach * 0.75 * s, f = { x: around(d, a0) }; f.z = cross(f.x, d); const nu = ctx.k(Math.max(24, o.ribs * 3), 12), nv = ctx.k(5, 3)
      m.root(q.p, d).skin(0.85, 0.55, 0.1) // the disc pivots on its joint
      surface(m, nu, nv, (u, v) => { const a = u * TAU, rib = Math.abs(Math.cos(a * o.ribs / 2)), r = mix(q.r * 1.3, R * (1 - o.scallop * (1 - rib ** 0.5)), v), y = -o.droop * R * v * v + R * 0.04 * rib * v + q.r * 0.6; return add(add(q.p, mul(d, y)), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }, {
        loop: true, thin: true, paint: (u, v) => { const rib = Math.abs(Math.cos(u * TAU * o.ribs / 2)) ** 10; m.flex(R * 0.3, v, ph).ink(shade(lerp(pal.backAt(0.1 + v * 0.5), pal.discAt(0.5 + v * 0.45), v * v), 0.7 + 0.45 * rib), 0.5 + 0.5 * v).glow(pal.glow, (rib * 0.3 + smooth(0.85, 1, v) * 0.35) * lit * v) },
      })
    } else if (o.kind === 'funnel') {
      const R = H * o.reach * 0.5 * s, h = R * mix(0.6, 1.4, o.cup), f = { x: around(d, a0) }; f.z = cross(f.x, d); const nu = ctx.k(28, 12)
      m.root(q.p, d).skin(0.7, 0.6)
      surface(m, nu, ctx.k(5, 3), (u, v) => { const a = u * TAU, r = mix(q.r * 1.2, R, v ** 1.6) * (1 + 0.06 * Math.sin(a * o.ribs) * v), y = h * v + q.r; return add(add(q.p, mul(d, y)), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }, {
        loop: true, thin: true, paint: (u, v) => m.flex(R * 0.2, v, ph).ink(pal.backAt(v), 0.5 + 0.5 * v).glow(pal.glow2, smooth(0.85, 1, v) * 0.55 * lit),
      })
    } else { // a corona: short clubs that leave the joint level and turn up, each lit at its knob
      const n = few(ctx, Math.round(o.needles * 0.7), 0.4), L = H * o.reach * 0.4 * s
      for (let i = 0; i < n; i++) {
        const side = around(d, a0 + i / n * TAU), l = L * rng.range(0.8, 1.15), pts = walk(mad(q.p, side, q.r * 0.9), norm(add(side, mul(d, -0.1))), l, ctx.k(5, 3), (t, dd) => steer(dd, d, 0.35)), loc = hold(m, pts[0], sub(pts[1], pts[0]))
        m.skin(0.5, 0.6); tube(m, pts.map(loc), { sides: ctx.sides(5), radius: t => Math.max(q.r * 0.22, H * 0.003) * (1 - t * 0.3), cap: 'none', paint: t => m.flex(l * 0.25, t, ph).ink(pal.leafAt(0.25 + t * 0.6), 0.6 + 0.4 * t).glow() })
        m.skin(0.6, 0.85, 0.4); turned(m, loc(pts[pts.length - 1]), norm(walkDir(pts)), Math.max(q.r * 0.32, H * 0.0045), ctx.detail > 0.4 ? PROFILES.ball : [[0.6, 0], [1, 0.8], [0, 1.9]], { sides: ctx.sides(6), paint: v => m.flex(l * 0.25, 1, ph).ink(pal.nubAt(0.4 + 0.6 * v)).glow(pal.glow2, v * 0.8 * lit) })
      }
    }
  })
  m.at()
}
const walkDir = pts => add(pts[pts.length - 1], mul(pts[pts.length - 2], -1))

Object.assign(ORGANS, {
  /** A spore cone: a spindle tiled with six-sided shields, light leaking from the seams between them. */
  sporecone(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('sporecone', r => ({ len: r.range(2, 3.4), fat: r.range(0.5, 0.75), plates: r.int(40, 80), point: r.range(0.1, 0.5), stalk: r.range(0.3, 0.9) }))
    const L = o.len, W = o.fat, y0 = o.stalk, prof = y => W * Math.sin(Math.PI * clamp(y / L)) ** mix(0.5, 0.9, o.point) * (1 - 0.25 * clamp(y / L) ** 2), ph = rng.next()
    m.at(f, R).skin(0.4, 0.6)
    tube(m, [[0, -0.1, 0], [0, y0 * 0.5, 0], [0, y0, 0]], { sides: ctx.sides(7), radius: t => mix(0.16, 0.2, t), cap: 'none', paint: t => m.flex(L * 0.06, t * 0.2, ph).ink(pal.stemAt(0.9), 0.7).glow() })
    turned(m, [0, y0 - 0.05, 0], UP, 1, [[0.18, 0], [0.32, 0.06], [0.3, 0.12], [0.2, 0.14], [0, 0.14]], { sides: ctx.sides(10), paint: v => m.ink(pal.rim, 0.8).glow() })
    // the dark core shows between the shields and carries the light
    surface(m, ctx.k(16, 6), ctx.k(14, 5), (u, v) => { const a = u * TAU, y = v * L, r = prof(y) * 0.86; return [Math.cos(a) * r, y0 + y, Math.sin(a) * r] }, { loop: true, paint: (u, v) => m.flex(L * 0.06, 0.2 + v * 0.1, ph).ink(pal.base, 0.4).glow(pal.glow, 0.85 * lit) })
    const n = few(ctx, o.plates, 0.25), area = TAU * W * L * 0.64, size = Math.sqrt(area / n) * 0.6, plate = ctx.detail > 0.4 ? [[0.95, 0], [1, 0.12], [0.94, 0.3], [0.62, 0.42], [0, 0.46]] : [[1, 0], [0.9, 0.32], [0, 0.46]]
    m.skin(0.3, 0.7, 0.15)
    for (let i = 0; i < n; i++) {
      const v = mix(0.05, 0.95, (i + 0.5) / n), y = v * L, a = i * GOLDEN, r = prof(y) * 0.86, dr = (prof(y + 0.01) - prof(y - 0.01)) / 0.02, nn = norm([Math.cos(a), -dr, Math.sin(a)]), k = size * (0.55 + 0.45 * Math.sin(Math.PI * v) ** 0.5)
      turned(m, [Math.cos(a) * r, y0 + y, Math.sin(a) * r], nn, k, plate, { sides: 6, paint: w => m.flex(L * 0.06, 0.2 + v * 0.1, ph).ink(pal.nubAt(0.15 + 0.6 * w + v * 0.2), 0.55 + 0.45 * w).glow() })
    }
    m.at()
  },
  /** An umbel: a burst of fine rays, each ending in a three-forked tip. */
  rayumbel(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('rayumbel', r => ({ rays: r.int(24, 50), len: r.range(2.2, 3.6), open: r.range(1.2, 1.9), sag: r.range(0.1, 0.6), fork: r.chance(0.6) }))
    const n = few(ctx, o.rays, 0.3), fine = ctx.detail > 0.4, gv = dirToLocal(f, DOWN), ph = rng.next()
    m.at(f, R).skin(0.5, 0.5)
    turned(m, [0, -0.2, 0], UP, 1, [[0.12, 0], [0.22, 0.12], [0.3, 0.3], [0.18, 0.42], [0, 0.46]], { sides: ctx.sides(8), paint: v => m.flex(0).ink(pal.stemAt(0.85 + v * 0.15), 0.7).glow() })
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN, e = q * o.open, l = o.len * rng.range(0.8, 1.1) * (1 - 0.25 * q), pr = ph + rng.range(-0.05, 0.05)
      const pts = walk([0, 0.15, 0], out(a, e), l, ctx.k(7, 3), (t, d) => steer(d, gv, o.sag * 0.15 * t))
      tube(m, pts, { sides: 3, radius: t => 0.035 * (1 - t * 0.5), cap: 'none', paint: t => m.flex(l * 0.3, t * 0.85, pr).ink(pal.leafAt(0.3 + t * 0.6), 0.6 + 0.4 * t).glow() })
      const e2 = pts[pts.length - 1], d2 = norm(walkDir(pts))
      if (o.fork && fine) for (let k = 0; k < 3; k++) turned(m, e2, norm(add(d2, mul(around(d2, k / 3 * TAU + a), 0.9))), 0.03, [[1, 0], [0.6, 5], [0, 10]], { sides: 3, paint: v => m.flex(l * 0.3, 0.85 + v * 0.15, pr).ink(pal.threadAt(0.4 + v * 0.6)).glow(pal.glow2, v ** 3 * 0.8 * lit) })
      else turned(m, e2, d2, 0.07, fine ? PROFILES.bead : [[0.5, 0], [1, 0.9], [0, 1.85]], { sides: fine ? 5 : 3, paint: v => m.flex(l * 0.3, 0.9, pr).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, v * 0.8 * lit) })
    }
    m.at()
  },
})
