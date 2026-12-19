// Helixwoods: trunks that twine as double helices, braid, rise as arches that twist together, or throw loops through themselves,
// joined by rungs of membrane. Registers FORMS.helix, STEMS.twine, COVERS.rungs, ORGANS.corkscrew.
import { add, clamp, cross, dist, dot, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { capTips, limbPoints, rail, shade, stalk, UP } from './canopy.js'

/** A limb from explicit points: radius from r(v), one phase so twined strands sway together. */
function explicit(G, pts, r, { depth = 0, tip = true, phase = 0, base = 0 } = {}) {
  if (!depth && pts[0][1] < 0.01) pts = [add(pts[0], [0, -r(0) * 0.6, 0]), ...pts]
  const nodes = []; let len = base
  pts.forEach((p, i) => { if (i) len += dist(p, pts[i - 1]); nodes.push({ p, r: r(i / (pts.length - 1)), len, phase, u: i / (pts.length - 1) }) })
  const limb = { nodes, depth }; G.limbs.push(limb); limb.dir = norm(sub(pts[pts.length - 1], pts[pts.length - 2]))
  if (tip) G.tips.push({ limb, node: nodes[nodes.length - 1], p: pts[pts.length - 1], dir: limb.dir, r: nodes[nodes.length - 1].r, depth })
  return limb
}

/** Four ways to twine: a double or triple helix, an arch whose legs twist together, a trunk thrown in loops, a three-strand braid. Strands fatter than 3% of the height cannot twine. */
FORMS.helix = (rng, g) => {
  const G = new Grower(rng), H = g.height, r0 = H * Math.min(g.girth, 0.03), a0 = rng.range(0, TAU), plan = rng.weighted({ helix: 3, arch: 3, loop: 2, braid: 2 }), ph = rng.next(), N = 90
  const lean = [Math.cos(a0) * g.lean * 0.25, 0, Math.sin(a0) * g.lean * 0.25], rungs = [], drums = []
  const rad = (v, L) => r0 * (1 + 0.45 * Math.exp(-v * L / (r0 * 4))) * mix(1, 0.5, v)
  // The free ends splay outwards and curl up into the crown.
  const crown = (pts, out, L) => { let p = pts[pts.length - 1], d = norm(sub(p, pts[pts.length - 2])); const ax = norm(cross(d, out)), k = 14, bend = rng.range(0.6, 1.4); for (let i = 1; i <= k; i++) { d = norm(rotate(d, ax, -bend / k * (i < k * 0.6 ? 1 : -0.6))); p = mad(p, d, L / k); pts.push(p) } return pts }
  if (plan === 'helix' || plan === 'braid') {
    const n = plan === 'braid' ? 3 : rng.chance(0.3) ? 3 : 2, Rh = H * (plan === 'braid' ? rng.range(0.06, 0.1) : rng.range(0.08, 0.15)), turns = plan === 'braid' ? rng.range(2, 3.5) : rng.range(1, 2.4), hs = H * rng.range(0.68, 0.82), q = rng.range(0.8, 1.25), strands = []
    for (let s = 0; s < n; s++) {
      const pts = []
      for (let i = 0; i <= N; i++) {
        const v = i / N, y = v * hs, t = TAU * turns * v ** q + s / n * TAU, spread = 1 + 0.8 * Math.exp(-v * 9), rr = Rh * spread * mix(1, 0.75, v)
        const x = plan === 'braid' ? Math.sin(t) * rr : Math.cos(t + a0) * rr, z = plan === 'braid' ? Math.sin(2 * t) * rr * 0.5 : Math.sin(t + a0) * rr
        pts.push(add([x, y, z], mul(lean, y)))
      }
      const e = pts[pts.length - 1]; crown(pts, norm([e[0] - lean[0] * hs + 1e-4, 0, e[2] - lean[2] * hs]), H * rng.range(0.14, 0.24))
      strands.push(explicit(G, pts, v => rad(v, H), { phase: ph }))
    }
    for (let s = 0; s < n; s++) rungs.push({ a: strands[s], b: strands[(s + 1) % n], from: 0.12, to: 0.82 * N / (N + 14) })
  } else if (plan === 'arch') {
    const D = H * rng.range(0.35, 0.6), Ha = H * rng.range(0.38, 0.55), hs = H * rng.range(0.72, 0.85), vm = 0.55, rh = r0 * 1.4, turns = rng.range(1.5, 3), strands = []
    const ax = [Math.cos(a0), 0, Math.sin(a0)], cz = [-Math.sin(a0), 0, Math.cos(a0)]
    for (let s = 0; s < 2; s++) {
      const sg = s ? 1 : -1, foot = mul(ax, sg * D / 2), apex = [0, Ha, 0], ctrl = add(mul(ax, sg * D * rng.range(0.4, 0.6)), [0, Ha * rng.range(0.7, 1), 0]), pts = []
      for (let i = 0; i <= N; i++) {
        const v = i / N
        let c; if (v < vm) { const k = v / vm; c = add(add(mul(foot, (1 - k) ** 2), mul(ctrl, 2 * k * (1 - k))), mul(apex, k * k)) } else c = add(apex, [0, (v - vm) / (1 - vm) * (hs - Ha), 0])
        const t = s * Math.PI + TAU * turns * Math.max(0, v - vm) / (1 - vm), w = rh * smooth(vm * 0.75, vm, v)
        pts.push(add(add(c, add(mul(ax, Math.cos(t) * w), mul(cz, Math.sin(t) * w))), mul(lean, c[1])))
      }
      const e = pts[pts.length - 1]; crown(pts, norm(add(sub(e, pts[Math.round(N * 0.6)]), mul(ax, sg))), H * rng.range(0.14, 0.22))
      strands.push(explicit(G, pts, v => rad(v, H) * (v > vm ? 0.8 : 1), { phase: ph }))
    }
    rungs.push({ a: strands[0], b: strands[1], from: 0.3, to: 0.82 * N / (N + 14), mirror: true })
  } else { // loop: a trunk thrown round one or two vertical rings, drifting sideways so it passes beside itself
    const loops = rng.int(1, 2), plane = [Math.cos(a0), 0, Math.sin(a0)], side = [-Math.sin(a0), 0, Math.cos(a0)], hs = H * rng.range(0.75, 0.88), pts = [], marks = []
    let p = [0, 0, 0]; const climb = y => { const y0 = p[1], n = Math.max(2, Math.round((y - y0) / hs * N)); for (let i = 1; i <= n; i++) pts.push(p = [p[0], mix(y0, y, i / n), p[2]]) }
    pts.push(p)
    for (let k = 0; k < loops; k++) {
      // A second loop turns a quarter round and rides well above the first, so the pair never reads as a flat figure.
      const at = hs * (loops === 1 ? rng.range(0.3, 0.5) : k ? 0.68 : 0.24), R = H * rng.range(0.1, 0.16) * (k ? 0.7 : 1), dir = rng.sign(), drift = R * 0.5 * rng.sign(), pl = k ? side : plane, sd = k ? mul(plane, -1) : side
      climb(at); const o = p, C = sub(o, mul(pl, R * dir)), i0 = pts.length - 1
      for (let i = 1; i <= 44; i++) { const f = i / 44 * TAU; pts.push(p = add(add(C, add(mul(pl, Math.cos(f) * R * dir), [0, Math.sin(f) * R, 0])), mul(sd, drift * i / 44))) }
      marks.push({ i0, i1: pts.length - 1, R, side: sd })
    }
    climb(hs)
    const L0 = pts.map(q => add(q, mul(lean, q[1])))
    const trunk = explicit(G, L0, v => rad(v, H), { phase: ph, tip: false })
    for (const k of marks) drums.push({ limb: trunk, ...k })
    // Two to four arms leave the top and splay, so the crown is not one stalk.
    const e = L0[L0.length - 1], base = trunk.nodes[trunk.nodes.length - 1].len
    for (let i = 0, k = rng.int(2, 4); i < k; i++) { const d = norm([Math.cos(a0 + i / k * TAU), 1.4, Math.sin(a0 + i / k * TAU)]), q = crown([e, mad(e, d, H * 0.03)], norm([d[0], 0, d[2]]), H * rng.range(0.12, 0.2)); explicit(G, q, v => r0 * mix(0.55, 0.25, v), { depth: 1, phase: ph, base }) }
  }
  // Every free end forks into curling shoots, and short sprigs curl off the strands: the crown and its rhythm.
  for (const l of G.limbs.slice()) {
    const nodes = l.nodes, e = nodes[nodes.length - 1], d = l.dir
    if (l.depth === 0 && G.tips.some(t => t.limb === l)) {
      G.tips = G.tips.filter(t => t.limb !== l)
      for (let i = 0, k = rng.int(2, 3); i < k; i++) { const dd = norm(add(d, mul(rng.dir(), 0.8))), q = crown([e.p, mad(e.p, dd, H * 0.02)], norm([dd[0] + 1e-4, 0, dd[2]]), H * rng.range(0.08, 0.15)); explicit(G, q, v => e.r * mix(0.8, 0.35, v), { depth: 1, phase: ph, base: e.len }) }
    }
    if (l.depth === 0) for (let i = 0, k = Math.round(rng.range(2, 6) * (g.arms ?? 4) / 4); i < k; i++) {
      const j = Math.round(mix(0.35, 0.92, rng.next()) * (nodes.length - 1)), q0 = nodes[j], t0 = norm(sub(nodes[Math.min(nodes.length - 1, j + 1)].p, nodes[Math.max(0, j - 1)].p)), dd = norm(add(add(norm(cross(t0, rng.dir())), mul(UP, 0.6)), mul(t0, 0.2)))
      const q = crown([q0.p, mad(q0.p, dd, H * 0.015)], norm([dd[0] + 1e-4, 0, dd[2]]), H * rng.range(0.05, 0.1)); explicit(G, q, v => q0.r * mix(0.55, 0.25, v), { depth: 1, phase: ph, base: q0.len })
    }
  }
  capTips(G, rng)
  const sk = G.done(); sk.helix = plan; sk.rungs = rungs; sk.drums = drums
  return sk
}

/** Strands of twisted fibre, each fibre a fine ridge with its own shade. */
STEMS.twine = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, k = rng.int(9, 16), tw = rng.range(3, 8) * rng.sign()
  m.skin(0.25, 0.55)
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 1.2), len = rail(pts.map(q => q.p)).length, turns = tw * len / (ctx.height * 0.6)
    stalk(m.at(), pts.map(q => q.p), {
      sides: ctx.sides(l.depth ? 10 : 18), cap: 'round', radius: t => pts[Math.round(t * (pts.length - 1))].r,
      section: (a, t) => 1 + 0.07 * Math.cos(k * (a - turns * TAU * t)),
      paint: (t, a, p) => { const q = pts[Math.round(t * (pts.length - 1))], f = 0.5 + 0.5 * Math.cos(k * (a - turns * TAU * t)), c = pal.stemAt(q.t); m.bind(q.flex, q.phase).flex(0).glow(); m.ink(ctx.mark(c.map((x, i) => mix(x * 0.62, mix(x, pal.top[i], 0.3), f)), p, q.t), ctx.ground(p) * (0.65 + 0.35 * f)) },
    })
  }
}

const rungOptions = rng => ({ kind: rng.weighted({ membrane: 5, rods: 2, web: 2 }), every: rng.range(0.025, 0.05), width: rng.range(0.5, 0.9), sag: rng.range(0.25, 0.6), billow: rng.range(0, 0.18), veins: rng.int(5, 12) })

/** Rungs between strands: veined membranes with scalloped edges, beaded rods, or fans of thread; drumskins fill the loops. Works on any skeleton by pairing limbs that pass close. */
COVERS.rungs = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, H = ctx.height, o = ctx.once('rungs', rungOptions), lit = ctx.lit, pairs = []
  const P = new Map(), get = l => { if (!P.has(l)) P.set(l, limbPoints(ctx, l, 1.5)); return P.get(l) }
  if (sk.rungs?.length || sk.drums?.length) {
    for (const r of sk.rungs ?? []) {
      const A = get(r.a), B = get(r.b), n = Math.max(2, Math.round((r.to - r.from) * rail(A.map(q => q.p)).length / (H * o.every)))
      for (let i = 0; i < n; i++) { const t = mix(r.from, r.to, (i + 0.5) / n), qa = A[Math.round(t * (A.length - 1))], qb = B[Math.round(t * (B.length - 1))]; pairs.push([qa, qb, A, B, t]) }
    }
  } else { // any other skeleton: rungs where two limbs run near each other
    const ls = sk.limbs.filter(l => l.nodes.length > 2)
    for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
      const A = get(ls[i]), B = get(ls[j])
      for (let k = 2; k < A.length - 1; k += 2) { let best = null, bd = 1e9; for (const q of B) { const d = dist(q.p, A[k].p); if (d < bd) { bd = d; best = q } } if (bd > (A[k].r + best.r) * 3 && bd < H * 0.22 && best !== B[0] && pairs.length < 120) pairs.push([A[k], best, A, B, k / A.length]) }
    }
  }
  m.at()
  for (const [qa, qb] of pairs) {
    const span = sub(qb.p, qa.p), L = Math.hypot(...span); if (L < 1e-3 || L > H * 0.4) continue
    const x = mul(span, 1 / L), up0 = Math.abs(x[1]) > 0.96 ? perp(x) : norm(sub(UP, mul(x, x[1]))), nrm = norm(cross(x, up0)), w = Math.min(L * o.width, H * 0.08), ph = qa.phase
    // A rung lives as a stem whose pivot runs from one strand's centre to the other's: each end swells with its own strand.
    const bindAt = u => m.bind(mix(qa.flex, qb.flex, u), mix(qa.phase, qb.phase, u)).root(lerp(qa.p, qb.p, u), x, false)
    const pa = mad(qa.p, x, qa.r * 0.6), pb = mad(qb.p, x, -qb.r * 0.6)
    if (o.kind === 'membrane') {
      const seed = rng.range(0, 99)
      surface(m, ctx.k(10, 4), ctx.k(6, 3), (u, v) => {
        const s = (v - 0.5) * 2, half = w * 0.5 * (1 - o.sag * Math.sin(Math.PI * u)) * (1 - 0.15 * Math.abs(Math.sin(u * Math.PI * 3)) * Math.abs(s))
        return add(add(lerp(pa, pb, u), mul(up0, s * half)), mul(nrm, o.billow * L * Math.sin(Math.PI * u) * (1 - s * s * 0.5)))
      }, { thin: true, paint: (u, v, p) => { const s = (v - 0.5) * 2, vein = Math.abs(Math.cos((s * 0.5 + u * 0.15) * o.veins * Math.PI)) ** 16, edge = smooth(0.7, 1, Math.abs(s)), cl = fbm(p[0] / H * 30 + seed, p[1] / H * 30, p[2] / H * 30, 2); bindAt(u); m.flex(0).skin(0.92, 0.45).ink(pal.discAt(0.45 + 0.35 * cl + edge * 0.3).map((c, i) => mix(c, pal.rim[i], vein * 0.5)), 0.7 + 0.3 * edge).glow(pal.glow, (vein * 0.3 + edge * 0.08) * lit) } })
    } else if (o.kind === 'rods') {
      tube(m, [pa, lerp(pa, pb, 0.5), pb], { sides: ctx.sides(6), radius: () => Math.min(qa.r, qb.r) * 0.32, cap: 'none', keepRoot: true, paint: (t) => { bindAt(t); m.flex(0).skin(0.4, 0.6).glow().ink(pal.stemAt(0.85), 0.8) } })
      for (let k = 1, nb = Math.max(1, Math.round(L / (H * 0.03))); k <= nb; k++) { const u = k / (nb + 1); bindAt(u); m.flex(0); turned(m, add(lerp(pa, pb, u), mul(up0, -Math.min(qa.r, qb.r) * 0.3)), up0, Math.min(qa.r, qb.r) * 0.55, PROFILES.ball, { sides: ctx.sides(7), paint: v => m.skin(0.7, 0.8).ink(pal.nubAt(0.4 + v * 0.6), 0.7 + 0.3 * v).glow(pal.glow2, (k % 2 ? 0.55 : 0.15) * lit) }) }
    } else {
      const wWeb = sk.rungs?.length ? w : Math.min(w, Math.min(qa.r, qb.r) * 0.9)
      for (let k = 0, nt = rng.int(3, 6); k < nt; k++) { const off = (k / (nt - 1) - 0.5) * wWeb, a = mad(pa, up0, off * 0.3), b = mad(pb, up0, off), mid = add(lerp(a, b, 0.5), mul(up0, -L * 0.06)); tube(m, [a, mid, b], { sides: 3, radius: () => H * 0.0012, cap: 'none', keepRoot: true, paint: t => { bindAt(t); m.flex(L * 0.03, Math.sin(Math.PI * t), ph).skin(0.5, 0.5).ink(pal.threadAt(0.3 + t * 0.5), 0.8).glow(pal.glow2, 0.15 * lit) } }) }
    }
  }
  // Drumskins across the loops, veined from the centre.
  for (const d of sk.drums ?? []) {
    const ring0 = d.limb.nodes.slice(d.i0, d.i1 + 1); if (ring0.length < 6) continue
    const c = ring0.reduce((s, q) => add(s, mul(q.p, 1 / ring0.length)), [0, 0, 0]), seed = rng.range(0, 99)
    // The loop drifts sideways to pass itself; the skin is stretched flat across its mean plane so it closes.
    const ring = ring0.map(q => ({ ...q, p: mad(q.p, d.side, -dot(sub(q.p, c), d.side)) }))
    surface(m, ctx.k(48, 16), ctx.k(8, 4), (u, v) => { const q = ring[Math.round(u * (ring.length - 1)) % (ring.length - 1)]; return lerp(c, mad(q.p, norm(sub(c, q.p)), q.r * 0.5), v) }, { thin: true, loop: true, paint: (u, v, p) => { const q = ring[Math.round(u * (ring.length - 1)) % (ring.length - 1)], vein = Math.abs(Math.cos(u * TAU * o.veins)) ** 14 * smooth(0.1, 0.5, v), cl = fbm(p[0] / H * 25 + seed, p[1] / H * 25, p[2] / H * 25, 2); m.bind(q.flex * v, q.phase).root(lerp(c, q.p, v), d.side, false).flex(0).skin(0.92, 0.5).ink(pal.discAt(0.3 + 0.5 * v + cl * 0.3).map((x, i) => mix(mix(pal.throat[i], x, smooth(0, 0.45, v)), pal.rim[i], vein * 0.6)), 0.75 + 0.25 * v).glow(pal.glow, (vein * 0.45 + smooth(0.25, 0, v) * 0.6) * lit) } })
  }
}

/** A corkscrew tip: fine strands twisting into a tightening drill round a lit bead. */
ORGANS.corkscrew = (ctx, m, f, R) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('corkscrew', r => ({ n: r.int(2, 4), turns: r.range(1.5, 3.5), long: r.range(2.5, 4.5), open: r.range(0.4, 0.8) })), ph = rng.next()
  m.at(f, R)
  for (let s = 0; s < o.n; s++) {
    const pts = []
    for (let i = 0; i <= 30; i++) { const v = i / 30, a = s / o.n * TAU + v * o.turns * TAU, r = o.open * Math.sin(Math.PI * Math.min(1, v * 1.15)) * (1 - v * 0.4); pts.push([Math.cos(a) * r, v * o.long, Math.sin(a) * r]) }
    tube(m, pts, { sides: ctx.sides(5), radius: t => 0.09 * (1 - t * 0.6), cap: 'round', paint: t => m.flex(o.long * 0.3, t, ph).skin(0.55, 0.55).ink(pal.leafAt(0.3 + t * 0.6), 0.6 + 0.4 * t).glow(pal.glow, t ** 3 * 0.4 * ctx.lit) })
  }
  // The bead stands on a fine stalk from the tip, so it never floats inside the spiral.
  tube(m, [[0, 0, 0], [0, o.long * 0.21, 0], [0, o.long * 0.43, 0]], { sides: ctx.sides(5), radius: t => mix(0.06, 0.035, t), cap: 'none', paint: t => m.flex(o.long * 0.3, t * 0.55, ph).skin(0.5, 0.5).ink(pal.leafAt(0.3 + t * 0.3), 0.7).glow() })
  m.flex(o.long * 0.3, 0.55, ph); turned(m, [0, o.long * 0.42, 0], [0, 1, 0], 0.22, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.skin(0.8, 0.8).ink(pal.tip, 0.85).glow(pal.glow2, 0.9 * ctx.lit) })
  m.at()
}
