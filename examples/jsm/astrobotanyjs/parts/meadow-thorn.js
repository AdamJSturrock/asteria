// Thornknots: arching canes that tangle, weave into cages or twist into ropes, armed with grand thorns;
// the flowers grow inside, on short shoots, and glow out between the canes.
import { add, clamp, cross, dot, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { across, around, few, hold, lamina, out, seat, shade, soilGuard, stemTube, UP, walk } from './meadow.js'

/** A cane through given points, as a skeleton limb. */
function cane(G, rng, pts, r0, r1, { from, depth = 0 } = {}) {
  const ph = from?.phase ?? rng.next(), len0 = from?.len ?? 0; let L = 0
  // creeping canes run along the ground, not into it; an end that starts in the soil stays rooted there
  const nodes = pts.map((p, i) => { if (i) L += Math.hypot(...sub(p, pts[i - 1])); const end = (!i || i === pts.length - 1) && p[1] <= 0; return { p: [p[0], end ? p[1] : Math.max(p[1], r0 * 1.1), p[2]], len: len0 + L, phase: ph } })
  nodes.forEach(q => { q.r = mix(r0, r1, (q.len - len0) / (L || 1)) })
  const limb = { nodes, depth, cane: true }; limb.dir = norm(sub(nodes[nodes.length - 1].p, nodes[nodes.length - 2].p)); G.limbs.push(limb)
  return limb
}
// Short shoots inside the tangle, each ending in a flower.
function shoots(G, rng, g, n, R) {
  let top = 0; for (const l of G.limbs) for (const q of l.nodes) top = Math.max(top, q.p[1])
  for (let i = 0; i < n; i++) { const q = Math.sqrt(rng.next()) * R, a = rng.range(0, TAU); G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], out(a + Math.PI, rng.range(0.05, 0.4)), top * rng.range(0.35, 0.7), { r0: g.height * g.girth * 0.5, r1: g.height * g.girth * 0.3, steps: 5, wander: 0.4, rise: 0.4, depth: 1 }) }
}
// Short flowering laterals hung under the arching canes, so the flowers sit within the tangle.
function laterals(G, rng, g, n) {
  const canes = G.limbs.filter(l => l.cane)
  for (let i = 0; i < n; i++) { const c = canes[rng.int(0, canes.length - 1)], q = G.at(c, rng.range(0.25, 0.6)), inward = norm([-q.p[0], 0, -q.p[2]]); const low = q.p[1] < g.height * 0.3, l = G.limb(q.p, norm(add(add(inward, [0, low ? rng.range(0.2, 0.6) : rng.range(-0.6, 0.3), 0]), mul(rng.dir(), 0.4))), g.height * rng.range(0.1, 0.18), { r0: q.r * 0.55, r1: q.r * 0.35, steps: 4, wander: 0.3, depth: 1, from: q }); l.nodes.forEach((n, k) => { if (k) n.p[1] = Math.max(n.p[1], g.height * 0.12) }) } // its foot stays on the cane
}
const tangle = (G, info) => Object.assign(G.done(), { thorn: info })

Object.assign(FORMS, {
  /** A bramble fountain: canes rise, arch over and come down to root at their tips, crossing as they go. */
  bramble(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(7, Math.round(g.arms * 1.6)), r = H * g.girth
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rng.range(-0.3, 0.3), L = H * rng.range(1.3, 1.75), l = G.limb([Math.cos(a) * H * 0.04, 0, Math.sin(a) * H * 0.04], out(a, rng.range(0.02, 0.25)), L, { r0: r, r1: r * 0.35, steps: 16, wander: g.wander * 0.4, bend: [across(a), -mix(1.6, 2.15, rng.next()) * (0.85 + g.droop * 0.2)], tip: false })
      l.cane = true; l.nodes.forEach((q, k) => { if (k) q.p[1] = Math.max(q.p[1], q.r * 1.1) }) // rooted at its foot, arching clear of the soil after
    }
    laterals(G, rng, g, rng.int(6, 11))
    return tangle(G, { kind: 'bramble' })
  },
  /** A woven cage: canes cross over a hollow dome, half turning one way and half the other. */
  thorncage(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(10, Math.round(g.arms * 2)) & ~1, Rd = H * mix(0.45, 0.7, g.spread), r = H * g.girth, N = 22
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rng.range(-0.1, 0.1), dir = i % 2 ? 1 : -1, sweep = Math.PI * rng.range(0.55, 0.8), pts = []
      for (let j = 0; j <= N; j++) { const s = j / N, y = H * 0.95 * Math.sin(Math.PI * s) ** 0.8, rho = Rd * (0.4 + 0.6 * Math.abs(Math.cos(Math.PI * s))) * (1 + 0.06 * Math.sin(s * 9 + i)), ph = a + dir * sweep * s; pts.push([Math.cos(ph) * rho, y, Math.sin(ph) * rho]) }
      cane(G, rng, pts, r, r * 0.45)
    }
    shoots(G, rng, g, rng.int(5, 9), Rd * 0.45)
    return tangle(G, { kind: 'cage' })
  },
  /** A knot: canes wind round each other in a rope, then splay and arch at the top. */
  thornrope(rng, g) {
    const G = new Grower(rng), H = g.height, n = rng.int(3, 6), r = H * g.girth * 1.1, turns = rng.range(0.8, 1.8), hR = H * rng.range(0.4, 0.6), N = 18
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU, pts = []
      for (let j = 0; j <= N; j++) { const s = j / N, a = a0 + turns * TAU * s, rho = r * 1.6 + H * 0.015 * Math.sin(Math.PI * s); pts.push([Math.cos(a) * rho, hR * s, Math.sin(a) * rho]) }
      const c = cane(G, rng, pts, r, r * 0.8), e = c.nodes[c.nodes.length - 1], a = a0 + turns * TAU
      const l = G.limb(e.p, out(a, rng.range(0.4, 0.8)), H * rng.range(0.7, 1.1), { r0: e.r, r1: r * 0.3, steps: 12, wander: g.wander * 0.4, bend: [across(a), -rng.range(1.6, 2.6)], from: e, tip: false })
      l.cane = true; for (const q of l.nodes) q.p[1] = Math.max(q.p[1], q.r * 1.1)
    }
    shoots(G, rng, g, rng.int(4, 7), H * 0.2)
    return tangle(G, { kind: 'rope' })
  },
  /** A low tangle: many short canes looping over each other near the ground. */
  thornmat(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(6, Math.round(g.arms * 1.6)), r = H * g.girth * 0.8
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, TAU), q = rng.range(0, H * 0.3), L = H * rng.range(1, 1.6), l = G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], out(a + rng.range(-1, 1), rng.range(0.3, 0.8)), L, { r0: r, r1: r * 0.35, steps: 14, wander: g.wander, bend: [across(a), -rng.range(2.6, 3.4)], tip: false })
      l.cane = true; l.nodes.forEach((q2, k) => { if (k) q2.p[1] = Math.max(q2.p[1], q2.r * 1.1, H * 0.035 * Math.min(1, q2.len / (H * 0.1))) })
    }
    laterals(G, rng, g, rng.int(6, 10))
    return tangle(G, { kind: 'mat' })
  },
})

/** Canes: angled, glossy, with a waxy bloom; shoots are plain and green-dark. */
STEMS.cane = (ctx, m, sk) => {
  const { pal, rng } = ctx, k = rng.int(5, 6)
  for (const l of sk.limbs) {
    m.skin(0.25, 0.7)
    l.rings = stemTube(ctx, m, l, { sides: l.cane ? k * 2 : 6, dense: l.cane ? 3 : 2, cap: 'point', section: l.cane ? a => 1 - 0.1 * Math.abs(Math.sin(a * k / 2)) : undefined, color: (t, T, a) => { const c = pal.stemAt(clamp(0.1 + T * 0.8)); return l.cane ? shade(lerp(c, pal.rim, 0.12 * Math.abs(Math.cos(a * k / 2))), 0.85 + 0.25 * Math.abs(Math.cos(a * k / 2))) : c } })
  }
}

/** Thorns along every cane, and a few leaves of three leaflets. */
export function thornArmour(ctx, m, sk) {
  const { rng, pal, lit, height: H } = ctx
  const o = ctx.once('thornknot', r => ({ kind: r.weighted({ hook: 3, spike: 2, crown: 2 }), size: r.range(0.8, 1.3), gap: r.range(5, 9), leaves: r.chance(0.7), leaf: r.range(0.8, 1.2), tipGlow: r.chance(0.5) }))
  const canes = sk.limbs.filter(l => l.cane), far = ctx.detail < 0.4, thin = mix(3.3, 1, clamp(ctx.detail * 1.3))
  for (const l of canes) {
    const N = l.nodes; let s = 0, acc = 0, i = 1, k = 0
    const L = N[N.length - 1].len - N[0].len, step = N[0].r * o.gap * (o.kind === 'crown' ? 0.45 : 1) * thin, prof = o.kind === 'spike' ? [[1, 0], [0.45, 2], [0.15, 5], [0, 7]] : o.kind === 'crown' ? [[1, 0], [0.5, 1.2], [0, 2.4]] : [[1, 0], [0.55, 0.8], [0.25, 1.8], [0, 3]]
    for (s = step * 0.5; s < L * 0.95; s += step * rng.range(0.8, 1.2)) {
      while (i < N.length - 1 && N[i].len - N[0].len < s) i++
      // seated on a ring of the cane, so the thorn swells out with the cane exactly where it stands
      const a = N[i - 1], b = N[i], u = clamp((s - (a.len - N[0].len)) / ((b.len - a.len) || 1)), p = seat(l, lerp(a.p, b.p, u)), d = norm(sub(b.p, a.p)), r = mix(a.r, b.r, u)
      const per = o.kind === 'spike' ? 2 : o.kind === 'crown' ? (far ? 2 : 4) : 1
      m.at().bind(a.flex, a.phase).flex(0).skin(0.2, 0.75)
      for (let j = 0; j < per; j++) {
        const ang = k * GOLDEN + j / per * TAU, n = around(d, ang), size = r * o.size * (o.kind === 'hook' ? 1.7 : o.kind === 'spike' ? 0.85 : 0.8) * mix(1.3, 1, s / L) * Math.sqrt(thin)
        let dir = norm(add(n, mul(d, o.kind === 'hook' ? -0.35 : o.kind === 'spike' ? 0.15 : 0)))
        if (p[1] + dir[1] * size * 7 < 0) dir = norm([dir[0], Math.abs(dir[1]), dir[2]]) // a thorn on a cane lying low points away from the ground
        // the thorn's foot dips into the cane as a closed point, so no hollow shows where a big thorn stands off its cane;
        // w is where a ring sits along the thorn itself, as before the foot was added
        const n0 = prof.length, w = v => Math.max(0, (v * n0 - 1) / (n0 - 1))
        turned(m, mad(p, n, r * 0.7), dir, size, [[0, -r * 0.35 / size], ...prof], { sides: far ? 3 : 4, section: o.kind === 'hook' ? t => 0.5 + 0.5 * Math.abs(Math.cos(t)) : undefined, bend: o.kind === 'hook' ? v => mul(d, -size * 1.6 * w(v) ** 2) : undefined, paint: q => { const v = w(q); m.ink(lerp(pal.stemAt(clamp(0.5 + v * 0.3)), pal.rim, smooth(0.5, 1, v) * 0.7), 0.7 + 0.3 * v).glow(pal.glow2, o.tipGlow && v > 0.8 ? 0.6 * lit : 0) } })
      }
      k++
    }
    // leaves of three leaflets, few, on the outer half
    if (!o.leaves) continue
    const nl = far ? 2 : few(ctx, 5, 0.4)
    for (let j = 0; j < nl; j++) {
      const t = mix(0.4, 0.9, (j + rng.next()) / nl), f = t * (N.length - 1), ii = Math.min(N.length - 2, Math.floor(f)), q = N[ii], p = seat(l, lerp(N[ii].p, N[ii + 1].p, f - ii)), d = norm(sub(N[ii + 1].p, N[ii].p)), n0 = around(d, j * 2.4 + rng.next()), n = p[1] < H * 0.15 ? norm([n0[0], Math.abs(n0[1]) + 0.3, n0[2]]) : n0, sz = H * 0.05 * o.leaf * (far ? 1.4 : 1), ph = rng.next()
      const stalk = mad(p, norm(add(n, mul(d, 0.4))), sz * 0.6)
      // the stalk and its three leaflets are one leaf: they beat and close together on the cane
      m.at().bind(q.flex, q.phase); const loc = hold(m, p, sub(stalk, p)); m.skin(0.45, 0.6)
      tube(m, [p, stalk].map(loc), { sides: 3, radius: () => q.r * 0.25, cap: 'round', paint: () => m.flex(0).ink(pal.stemAt(0.6)).glow() })
      for (let w = 0; w < 3; w++) {
        const y = norm(add(n, add(mul(d, 0.5 + (w - 1) * -0.1), mul(cross(n, d), (w - 1) * 0.9)))), x = norm(cross(y, UP)), z = cross(x, y)
        lamina(m, { o: loc(stalk), x, y, z: dot(z, UP) < 0 ? mul(z, -1) : z }, sz * (w === 1 ? 1.1 : 0.85), sz * 0.38, { outline: v => Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.12)) ** 0.7 * (1 + 0.08 * Math.sin(v * 30)), nu: far ? 2 : 4, nv: far ? 2 : 5, fold: 0.25, bend: 0.3, paint: (xx, v) => m.flex(sz * 0.5, v, ph).ink(shade(pal.leafAt(clamp(0.2 + v * 0.45)), 0.75 + 0.3 * Math.abs(xx)), 0.6 + 0.4 * v).glow() })
      }
    }
  }
  m.at()
}

Object.assign(ORGANS, {
  /** A five-petalled flower of veined, light-passing petals round a lit boss of stamens. */
  thornrose(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('thornrose', r => ({ petals: r.pick([5, 5, 6, 7]), cup: r.range(0.15, 0.6), notch: r.range(0, 0.25), stamens: r.int(14, 26), ruffle: r.range(0, 0.12) })), ph = rng.next(), k = o.petals
    m.at(f, R).skin(0.4, 0.5)
    // the receptacle narrows round the shoot and is closed on top, so nothing shows through between the petals
    turned(m, [0, -0.25, 0], UP, 1, [[0, 0], [0.1, 0.02], [0.16, 0.12], [0.26, 0.24], [0.2, 0.3], [0, 0.31]], { sides: ctx.sides(8), paint: () => m.flex(0).ink(pal.stemAt(0.8), 0.7).glow() })
    const nu = ctx.k(6, 3), nv = ctx.k(6, 3), soil = soilGuard(m, ctx.height * 0.005)
    for (let i = 0; i < k; i++) {
      const a0 = i / k * TAU + rng.range(-0.08, 0.08), span = TAU / k * 0.62
      m.skin(0.85, 0.45, 0.1)
      surface(m, nu, nv, (u, v) => { const x = u * 2 - 1, w = Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.15)) ** 0.6 * (1 - o.notch * Math.exp(-x * x * 20) * v ** 4), a = a0 + x * span * w, r = 0.1 + v * 0.95, y = o.cup * v * v + o.ruffle * Math.sin(x * 6 + i) * v * v; return soil([Math.cos(a) * r, y, Math.sin(a) * r]) }, {
        thin: true, paint: (u, v) => { const x = u * 2 - 1, vein = Math.abs(Math.cos(x * 5)) ** 12; m.flex(0.35, v * 0.5, ph).ink(shade(pal.discAt(0.15 + v * 0.8), 0.8 + 0.3 * vein), 0.55 + 0.45 * v).glow(pal.glow, (1 - v) ** 2 * 0.4 * lit) },
      })
    }
    m.skin(0.4, 0.6); turned(m, [0, 0.02, 0], UP, 0.13, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0).ink(pal.throat, 0.6).glow(pal.glow2, 0.8 * lit) })
    const n = few(ctx, o.stamens, 0.4)
    for (let i = 0; i < n; i++) { const a = i * GOLDEN, d = norm([Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7]); turned(m, [Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12], d, 0.02, [[1, 0], [0.6, 10], [2.2, 11.5], [0, 13]], { sides: 3, paint: v => m.flex(0.35, 0.2 + v * 0.1, ph).ink(v > 0.85 ? pal.tip : pal.threadAt(v)).glow(pal.glow2, smooth(0.8, 1, v) * 0.9 * lit) }) }
    m.at()
  },
  /** A hanging lantern: a nodding bell lit from within, a clapper of stamens below its mouth. */
  thornlantern(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('thornlantern', r => ({ len: r.range(1.1, 1.7), flare: r.range(0.2, 0.6), lobes: r.int(4, 6) })), ph = rng.next()
    // a lantern low in the tangle hangs shorter, so it never reaches the soil
    const room = clamp((f.o[1] / R - 0.3) / (0.9 + o.len * 1.1), 0.3, 1), gv = [dot(f.x, [0, -1, 0]), dot(f.y, [0, -1, 0]), dot(f.z, [0, -1, 0])], arc = walk([0, 0, 0], UP, 0.9 * room, ctx.k(5, 3), (t, d) => add(d, mul(gv, 0.6 * room))), e = arc[arc.length - 1], d = norm(sub(e, arc[arc.length - 2]))
    m.at(f, R).skin(0.4, 0.5)
    tube(m, arc, { sides: ctx.sides(4), radius: () => 0.04, cap: 'none', paint: t => m.flex(0.6, t * 0.5, ph).ink(pal.stemAt(0.8)).glow() })
    // the bell has a roof where its stalk enters and is seen from inside too, so looking up into it shows its lit inner face
    const L = o.len * room, prof = [[0, 0], [0.08, 0], [0.32, 0.12], [0.42, 0.45], [0.44, 0.8], [0.44 + o.flare * 0.5, 1]].map(([r, h]) => [r, h * L])
    m.skin(0.85, 0.5, 0.1).thin()
    turned(m, e, d, 1, prof, { sides: ctx.sides(10), section: (a, v) => 1 + 0.12 * Math.cos(a * o.lobes) * v, paint: v => m.flex(0.6, 0.5 + v * 0.2, ph).ink(lerp(pal.backAt(v), pal.disc, 0.4), 0.6 + 0.4 * v).glow(pal.glow, (0.35 + 0.5 * v) * lit) })
    m.thin(false)
    // the clapper: stamens hang from the bell's roof and reach out below its mouth
    const reach = L * 0.6 + 0.65
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, s = mad(e, around(d, a), 0.03); turned(m, s, norm(add(d, mul(around(d, a), 0.08))), 1, [[0.025, 0], [0.015, reach - 0.1], [0.06, reach - 0.05], [0, reach]], { sides: 3, paint: v => m.flex(0.6, 0.75, ph).ink(v > 0.85 ? pal.tip : pal.threadAt(v)).glow(pal.glow2, smooth(0.8, 1, v) * 0.9 * lit) }) }
    m.at()
  },
  /** A corona: a ring of long lit filaments over a flat star of narrow petals. */
  thorncorona(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('thorncorona', r => ({ petals: r.int(8, 12), fil: r.int(30, 60), curl: r.range(0.2, 0.8) })), ph = rng.next()
    m.at(f, R).skin(0.6, 0.45)
    for (let i = 0; i < o.petals; i++) { const a = i / o.petals * TAU, y = [Math.cos(a), 0.15, Math.sin(a)], x = norm(cross(y, UP)); lamina(m, { o: [0, 0.03, 0], x, y: norm(y), z: cross(x, norm(y)) }, 1, 0.13, { outline: v => Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.5, nu: 2, nv: ctx.k(5, 3), bend: -0.3, paint: (xx, v) => m.flex(0.3, v * 0.4, ph).ink(pal.discAt(0.3 + v * 0.65), 0.6 + 0.4 * v).glow() }) }
    const n = few(ctx, o.fil, 0.35); m.skin(0.6, 0.4)
    for (let i = 0; i < n; i++) { const a = i / n * TAU, d = norm([Math.cos(a), 0.6, Math.sin(a)]), pts = walk([Math.cos(a) * 0.15, 0.08, Math.sin(a) * 0.15], d, 0.75, ctx.k(5, 3), (t, dd) => add(dd, mul([Math.cos(a), -1, Math.sin(a)], o.curl * 0.25 * t))); tube(m, pts, { sides: 3, radius: t => 0.018 * (1 - t * 0.5), cap: 'point', paint: t => m.flex(0.3, 0.3 + t * 0.4, ph).ink(pal.threadAt(t)).glow(pal.glow2, t ** 3 * 0.9 * lit) }) }
    m.skin(0.4, 0.6); turned(m, [0, 0, 0], UP, 0.16, [[0, 0], [0.6, 0], [1, 0.5], [0.8, 1.2], [0.3, 1.8], [0, 2]], { sides: ctx.sides(8), paint: v => m.flex(0.3, 0.3, ph).ink(pal.throat, 0.7).glow(pal.glow, 0.8 * lit) })
    m.at()
  },
})
