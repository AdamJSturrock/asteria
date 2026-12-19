// Heads of the asterid orders: umbels of umbels on ribbed canes.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { leafShape } from './leaves.js'
import { along, around, droop, hasChild, leafCloud, leafFrame, nodeAt, orb, out, room, roots, stalked, UP } from './orders3.js'
import { ride } from './ride.js'
import { quiet } from './orders3.js'

/** A ribbed hollow cane with purple-spotted skin and a swollen sheath at every node. */
export function cane(ctx, m, limb, o) {
  const { pal } = ctx, k = limb.depth ? Math.max(6, Math.round(o.ribs * 0.6)) : o.ribs, L = limb.nodes.at(-1).len - limb.nodes[0].len, nodes = Math.max(1, Math.round(L / o.node))
  limbTube(ctx, m, limb, {
    sides: k * 3, dense: 3, section: a => 1 - 0.07 * Math.abs(Math.sin(a * k / 2)) ** 0.6,
    swell: (t, T) => 1 + 0.12 * Math.exp(-(((t * nodes) % 1 - 0.02) ** 2) * 900),
    color: (t, T, a, p) => { const c = pal.stemAt(0.2 + T * 0.7), rib = Math.abs(Math.cos(a * k / 2)) ** 4, [f1] = cells(p[0] * o.spot + o.seed, p[1] * o.spot * 0.5, p[2] * o.spot), sp = smooth(0.3, 0.15, f1) * o.spots * (1 - T * 0.6); return lerp(c.map(x => x * (0.82 + 0.25 * rib)), pal.throat, sp) },
  })
  // Sheaths: a sleeve at each node, slit and flared at the top.
  if (!limb.depth) for (let i = 1; i < nodes; i++) {
    const q = nodeAt(limb, i / nodes), f = frame(q.p, q.dir), h = q.r * o.sheath, s0 = q.r * 1.04
    // The sleeve is cane skin: each point pivots on the cane's centre line level with it, so it swells with the cane and stays put on it.
    m.at().bind(q.flex, q.phase)
    surface(m, ctx.k(16, 8), 5, (u, v) => { const a = u * TAU, slit = 0.5 + 0.5 * Math.cos(a - i * 2.4), r = s0 * (1 + v * 0.35 * (0.6 + slit)), y = v * h * (1 - 0.6 * slit); return add(f.o, add(add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)), mul(f.y, y))) }, { loop: true, thin: true, paint: (u, v, p) => m.root(mad(f.o, f.y, dot(sub(p, f.o), f.y)), f.y, false).flex(0).skin(0.45, 0.4).ink(lerp(pal.stemAt(0.5), pal.leafAt(0.4), v), 0.6 + 0.4 * v).glow() })
  }
}

/** A big divided leaf: an arching rachis with pairs of lobed leaflets. With a room (and the limb it grows from), it is drawn only if it fits. */
export function pinnate(ctx, m, p, d, L, shape, q, space, but, pairs = ctx.rng.int(3, 5)) {
  const { rng, pal } = ctx, N = ctx.k(10, 5), pts = []; let e = norm(d), at = p
  for (let i = 0; i <= N; i++) { pts.push(at); at = mad(at, e, L / N); e = norm(add(e, [0, -0.13, 0])) }
  const leaflets = []
  for (let i = 0; i <= pairs; i++) {
    const t = mix(0.3, 1, i / pairs), j = Math.round(t * N), dir = norm(sub(pts[Math.min(N, j + 1)], pts[Math.max(0, j - 1)])), side = norm(cross(dir, UP)), size = L * 0.34 * (1.1 - t * 0.45)
    for (const s of i === pairs ? [0] : [-1, 1]) leaflets.push({ f: leafFrame(pts[j], add(s ? norm(add(mul(side, s), mul(dir, 0.6))) : dir, [0, 0.1, 0])), size, t })
  }
  if (space) { const cloud = [...pts.slice(2).map(x => ({ p: x, r: L * 0.03, far: true })), ...leaflets.flatMap(l => leafCloud(l.f, l.size, shape))]; if (!space.fits(cloud, but)) return false; space.add(cloud) }
  // Rachis and leaflets are one body: they pivot together at its foot and swing by how far along the rachis they are, so no leaflet
  // slides off it when the leaf beats or sways.
  m.at().bind(q.flex, q.phase); m.root(p, d)
  const from = m.n, near = x => { let b = 0; for (let k = 1; k <= N; k++) if (dist(x, pts[k]) < dist(x, pts[b])) b = k; return b / N }
  ride(m, x => [L * 0.12, near(x), q.phase, p], () => {
    tube(m, pts, { sides: ctx.sides(5), cap: 'point', radius: t => L * 0.012 * (1.3 - t), paint: t => m.skin(0.4, 0.4).ink(pal.stemAt(0.5 + t * 0.4)).glow() })
    for (const l of leaflets) quiet(m, 0.35, () => stalked(ctx, m, l.f, l.size, shape, { phase: q.phase + l.t * 0.2, tone: -0.05 }))
  })
  const ax = norm(d); for (let i = from; i < m.n; i++) m.rootA.set(ax, i * 7 + 3)
  return true
}

/** One plant's kind of umbel. */
export const umbelKind = r => ({ shape: r.weighted({ flat: 3, dome: 3, globe: 1.5, nest: 1.3, droop: 1.2 }), rays: r.int(16, 32), sub: r.int(9, 16), reach: r.range(1.1, 1.6), cup: r.range(0.9, 1.3), bracts: r.chance(0.6) ? r.int(6, 12) : 0, floret: r.range(1, 1.5), nests: r.range(0, 0.3), seeds: r.range(0, 0.35) })

/** Where ray k (0 middle .. 1 rim) at azimuth az of an umbel ends, and the point its curve passes on the way: [mid, end]. */
const rayEnd = (A, U, x, z, R, o, shape, k, az, wrap = 1) => {
  const rad = add(mul(x, Math.cos(az)), mul(z, Math.sin(az))), dirAt = t => norm(add(mul(U, Math.cos(t)), mul(rad, Math.sin(t)))), th = { flat: 1.2, dome: o.reach, globe: 2.7, nest: 1, droop: 2.4 }[shape] * wrap
  if (shape === 'flat') return [add(A, add(mul(U, R * 0.32), mul(rad, R * k * 0.45))), add(A, add(mul(U, R * (0.42 + 0.08 * (1 - k))), mul(rad, R * k)))]
  if (shape === 'nest') return [add(A, add(mul(U, R * 0.3), mul(rad, R * (0.5 + 0.45 * k)))), add(A, add(mul(U, R * (0.95 + 0.2 * (1 - k))), mul(rad, R * 0.3 * k)))]
  if (shape === 'droop') { const t = 0.9 + k * 1.5 * wrap; return [mad(A, dirAt(t * 0.45), R * 0.62), mad(A, dirAt(t), R)] }
  const t = k * th; return [mad(A, dirAt(t * 0.5), R * 0.52), mad(A, dirAt(t), R)]
}
/** Points over the umbellets of an umbel, for keeping other parts clear of it. */
export function umbelCloud(A, U, R, o, shape, wrap = 1) {
  const x = perp(U), z = cross(U, x), n = 30, r2 = R * (shape === 'globe' ? 2.6 : 1.7) / Math.sqrt(Math.max(6, o.rays)) * (shape === 'flat' ? 1.15 : 1), out = [{ p: mad(A, U, R * 0.15), r: R * 0.15, far: true }]
  for (let i = 0; i < n; i++) { const [mid, end] = rayEnd(A, U, x, z, R, o, shape, Math.sqrt((i + 0.5) / n), i * GOLDEN, wrap); out.push({ p: end, r: r2 * 1.15, far: true }, { p: mid, r: R * 0.03, far: true }) }
  return out
}

/** An umbel of umbels at A, opening along U, R its reach. shape: flat, dome, globe, nest, droop; seed: florets gone to flat seeds. */
export function umbel(ctx, m, A, U, R, o, { shape = o.shape, seed = false, phase = 0, centre = false, wrap = 1 } = {}) {
  const { rng, pal } = ctx, lit = ctx.lit, x = perp(U), z = cross(U, x), n1 = Math.max(6, ctx.count(o.rays)), n2 = Math.max(4, ctx.count(o.sub)), a0 = rng.range(0, TAU)
  // Umbellets are sized by the plant's full count of rays, so an umbel keeps its reach at any detail and only draws fewer of them.
  const r2 = R * (shape === 'globe' ? 2.6 : 1.7) / Math.sqrt(Math.max(6, o.rays)) * (shape === 'flat' ? 1.15 : 1), fl = R * 0.022 * o.floret, sway = R * 0.3
  // The whole umbel is one body pivoting on the cane's tip, florets and seeds included; its rhythm drifts smoothly round it, so
  // neighbouring umbellets beat and sway together and never pass through each other.
  m.root(A, U); const held = m.held; m.held = true
  for (let i = 0; i < n1; i++) {
    const k = Math.sqrt((i + 0.5) / n1), az = a0 + i * GOLDEN, rad = add(mul(x, Math.cos(az)), mul(z, Math.sin(az))), ph = phase + 0.05 * Math.sin(az), [mid, end] = rayEnd(A, U, x, z, R, o, shape, k, az, wrap)
    const pts = curve([A, mid, end], ctx.k(8, 4)), D0 = norm(sub(end, pts.at(-2))), D = shape === 'nest' ? norm(add(mul(U, 0.35), mul(rad, -0.9))) : D0
    tube(m, pts, { sides: ctx.sides(4), cap: 'none', keepRoot: true, radius: t => R * 0.011 * (1.15 - t * 0.5), paint: t => m.flex(sway, t * 0.7, ph).skin(0.4, 0.5).ink(pal.stemAt(0.65 + t * 0.3), 0.7 + 0.3 * t).glow(pal.glow, t * 0.15 * lit) })
    // The umbellet: a small umbel of its own at the ray's end.
    const ux = perp(D), uz = cross(D, ux), b0 = rng.range(0, TAU)
    for (let j = 0; j < n2; j++) {
      const kk = Math.sqrt((j + 0.5) / n2), b = b0 + j * GOLDEN, t = kk * (shape === 'globe' ? 1.5 : 1.05) * o.cup, d = norm(add(mul(D, Math.cos(t)), mul(add(mul(ux, Math.cos(b)), mul(uz, Math.sin(b))), Math.sin(t)))), e = mad(end, d, r2 * (0.85 + 0.15 * (1 - kk)))
      tube(m, [end, mad(end, d, r2 * 0.5), e], { sides: 3, cap: 'none', keepRoot: true, radius: () => R * 0.0045, paint: s => m.flex(sway, 0.7 + s * 0.3, ph).ink(pal.stemAt(0.85 + s * 0.15)).glow() })
      if (seed) turned(m, e, d, fl * 1.3, [[0.3, 0], [1, 0.4], [0.9, 1.4], [0, 1.9]], { sides: 4, section: a => 0.25 + 0.75 * Math.abs(Math.cos(a)), paint: v => m.flex(sway, 1, ph).skin(0.25, 0.3).ink(pal.backAt(0.3 + v * 0.4), 0.7 + 0.3 * v).glow() })
      else turned(m, e, d, fl, [[0.3, 0], [1, 0.25], [0.85, 0.55], [0.3, 0.75], [0, 0.8]], { sides: 5, section: a => 0.62 + 0.38 * Math.abs(Math.cos(a * 2.5)), paint: v => m.flex(sway, 1, ph).skin(0.6, 0.5).ink(pal.nubAt(0.35 + v * 0.65), 0.75 + 0.25 * v).glow(pal.glow2, v * 0.5 * lit) })
    }
  }
  // The dark middle floret stands on a ray of its own.
  if (centre && !seed && shape !== 'nest') { const c = shape === 'flat' ? mad(A, U, R * 0.5) : mad(A, U, R * 1.02 * Math.min(1, wrap + 0.1)); tube(m, [A, mad(A, U, dist(A, c) * 0.5), c], { sides: ctx.sides(4), cap: 'none', keepRoot: true, radius: t => R * 0.011 * (1.15 - t * 0.5), paint: t => m.flex(sway, t * 0.9, phase).skin(0.4, 0.5).ink(pal.stemAt(0.65 + t * 0.3), 0.7 + 0.3 * t).glow() }); turned(m, mad(c, U, -fl * 0.6), U, fl * 2.6, PROFILES.ball, { sides: 7, paint: v => m.flex(sway, 0.9, phase).skin(0.5, 0.8).ink(pal.throat, 0.6 + 0.4 * v).glow(pal.glow, 0.8 * lit) }) }
  // Bracts: forked filaments under the umbel.
  for (let i = 0; i < o.bracts; i++) { const az = a0 + i / o.bracts * TAU, rad = add(mul(x, Math.cos(az)), mul(z, Math.sin(az))), e = add(A, add(mul(rad, R * 0.38), mul(U, -R * 0.12))), f = mad(A, rad, R * 0.2); tube(m, [A, f, e], { sides: 3, cap: 'point', keepRoot: true, radius: t => R * 0.007 * (1.2 - t), paint: t => m.flex(sway, t * 0.4, phase).ink(pal.leafAt(0.3 + t * 0.4)).glow() }); for (const s of [-1, 1]) tube(m, [f, add(f, add(mul(rad, R * 0.12), mul(cross(rad, U), s * R * 0.08)))], { sides: 3, cap: 'point', keepRoot: true, radius: t => R * 0.005 * (1.2 - t), paint: t => m.flex(sway, 0.2 + t * 0.2, phase).ink(pal.leafAt(0.4 + t * 0.4)).glow() }) }
  // A closed nest keeps a clutch of lit seeds.
  // A closed nest keeps a clutch of lit seeds, each on a short thread from a column up its middle.
  if (shape === 'nest') {
    tube(m, [A, mad(A, U, R * 0.35), mad(A, U, R * 0.72)], { sides: ctx.sides(5), cap: 'round', keepRoot: true, radius: t => R * 0.014 * (1.2 - t * 0.5), paint: t => m.flex(sway, t * 0.6, phase).skin(0.4, 0.5).ink(pal.stemAt(0.6 + t * 0.3), 0.7 + 0.3 * t).glow() })
    for (let i = 0, n = rng.int(3, 6); i < n; i++) {
      const c = add(mad(A, U, R * rng.range(0.45, 0.65)), mul(rng.dir(), R * 0.12)), h = clamp(dot(sub(c, A), U), R * 0.2, R * 0.7), base = mad(A, U, h), rs = R * rng.range(0.06, 0.09)
      tube(m, [base, c], { sides: 3, cap: 'none', keepRoot: true, radius: () => R * 0.006, paint: t => m.flex(sway, mix(h / R * 0.83, 0.6, t), phase).ink(pal.stemAt(0.85)).glow() })
      orb(ctx, m, c, rs, (u, v) => m.flex(sway, 0.6, phase).skin(0.8, 0.9, 0.3).ink(pal.tip).glow(pal.glow2, (0.6 + 0.35 * v) * lit), { nu: 12, nv: 7, s: [1, 1.25, 1] })
    }
  }
  m.held = held
}

/** Umbelcages: a giant with satellites, a meadow of canes, a candelabra, a cluster of globes. */
export function umbelcage(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ giant: 2, meadow: 3, candelabra: 2, globes: 1.5 })), o = ctx.once('umbel', umbelKind), shape = ctx.once('leaf', r => ({ ...leafShape(r), lobes: r.int(2, 5), wide: r.range(0.6, 1) }))
  if (plan === 'globes' && o.shape !== 'nest') o.shape = rng.chance(0.7) ? 'globe' : 'dome'
  const cn = ctx.once('cane', r => ({ ribs: r.int(12, 22), node: H * r.range(0.14, 0.24), sheath: r.range(2, 4), spot: 1 / (H * 0.02), spots: r.chance(0.6) ? r.range(0.4, 0.9) : 0, seed: r.range(0, 90) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU), heads = []
  if (plan === 'giant' || plan === 'candelabra') {
    const main = G.limb([0, 0, 0], out(a0, rng.range(0, 0.1)), H * (plan === 'giant' ? 0.8 : 0.85), { r0: r0 * 1.5, r1: r0 * 0.7, steps: 16, wander: 0.1, flare: 0.6 })
    heads.push({ limb: main, R: H * g.umbel * (plan === 'giant' ? 1.6 : 1.05), centre: true })
    const rows = plan === 'giant' ? 1 : rng.int(2, 3)
    for (let j = 0; j < rows; j++) { const t = plan === 'giant' ? rng.range(0.6, 0.75) : mix(0.4, 0.75, j / Math.max(1, rows - 1)), n = plan === 'giant' ? rng.int(2, 4) : rng.int(2, 3); for (let i = 0; i < n; i++) { const q = G.at(main, t + rng.range(-0.03, 0.03)), a = a0 + i / n * TAU + j * 1.1; heads.push({ limb: G.limb(q.p, out(a, rng.range(0.45, 0.75)), H * rng.range(0.2, 0.32) * (plan === 'giant' ? 1.2 : 1), { r0: q.r * 0.45, r1: q.r * 0.3, steps: 8, wander: 0.15, rise: 0.5, depth: 1, from: q }), R: H * g.umbel * rng.range(0.55, 0.75) }) } }
  } else for (let i = 0, n = rng.int(3, 7); i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN; heads.push({ limb: G.limb([Math.cos(a) * q * r0 * 4, 0, Math.sin(a) * q * r0 * 4], out(a, q * 0.3 + 0.03), H * rng.range(0.55, 1), { r0: r0 * rng.range(0.7, 1), r1: r0 * 0.55, steps: 14, wander: 0.15, rise: 0.1 }), R: H * g.umbel * rng.range(0.75, 1.1) }) }
  const sk = G.done()
  // Umbels beat as one body each: one that would run into another umbel or another cane grows smaller, or its cane is left out.
  for (const h of heads) h.sh = o.shape !== 'nest' && rng.chance(o.nests) ? 'nest' : o.shape
  const cloudOf = h => { const q = nodeAt(h.limb, 1); return umbelCloud(q.p, q.dir, h.R, o, h.sh, h.wrap) }, space = room(H * 0.012).stems(sk.limbs)
  // An umbel that wraps down round its own cane closes its wrap until the umbellets clear the cane below its tip.
  for (const h of heads) { h.wrap = 1; const q = nodeAt(h.limb, 1), own = room(H * 0.012).stems([{ nodes: h.limb.nodes.filter(nd => dist(nd.p, q.p) > h.R * 0.3) }]); while (h.wrap > 0.6 && !own.fits(cloudOf(h).slice(1).filter((_, j) => j % 2 === 0))) h.wrap *= 0.92 }
  // The main umbel, then the tallest, keep their size: a later cane that runs through an umbel already out is left out, and a later
  // umbel shrinks a little to clear the others, or its cane is left out too.
  const order = [heads[0], ...heads.slice(1).sort((p, q) => nodeAt(q.limb, 1).p[1] - nodeAt(p.limb, 1).p[1])], kept = [], gap = H * 0.012
  const parent = h => hasChild(sk.limbs, h.limb), drop = h => { sk.limbs.splice(sk.limbs.indexOf(h.limb), 1); heads.splice(heads.indexOf(h), 1) }
  for (const h of order) {
    if (kept.length && !parent(h) && kept.some(e => !room(gap).stems([h.limb]).fits(cloudOf(e)))) { drop(h); continue }
    const others = room(gap).stems(kept.map(e => e.limb)); for (const e of kept) others.add(cloudOf(e))
    let k = 0; for (; kept.length && k < 3 && !others.fits(cloudOf(h)); k++) h.R *= 0.84
    if (k === 3 && !others.fits(cloudOf(h)) && !parent(h)) { drop(h); continue }
    kept.push(h)
  }
  for (const h of heads) space.add(cloudOf(h))
  roots(ctx, m, sk)
  for (const l of sk.limbs) cane(ctx, m, l, cn)
  // Leaves: a few divided ones from the ground and from the lower nodes of the main canes, each turned or shortened until it fits.
  const fit = (p, dir, L, q, but) => { const pairs = rng.int(3, 5); for (const s of [1, 0.8, 0.62]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4]) if (pinnate(ctx, m, p, dir(turn), L * s, shape, q, space, but, pairs)) return }
  for (let i = 0, n = plan === 'globes' ? 2 : rng.int(3, 5); i < n; i++) { const a = a0 + i * GOLDEN * 1.3 + 0.7, tilt = rng.range(0.7, 1.1); fit([Math.cos(a) * r0, H * 0.01, Math.sin(a) * r0], turn => out(a + turn, tilt), H * rng.range(0.28, 0.42), { flex: 0, phase: i / n }) }
  for (const l of sk.limbs) if (!l.depth) for (let i = 0, n = rng.int(0, 2); i < n; i++) { const q = nodeAt(l, rng.range(0.2, 0.45)), a = rng.range(0, TAU); fit(q.p, turn => norm(add(around(q.dir, a + turn), mul(q.dir, 0.5))), H * rng.range(0.2, 0.3), q, l) }
  heads.forEach((h, i) => {
    const q = nodeAt(h.limb, 1), sh = h.sh
    m.at().bind(q.flex, q.phase)
    umbel(ctx, m, q.p, q.dir, h.R, o, { shape: sh, seed: sh !== 'nest' && !h.centre && rng.chance(o.seeds), phase: q.phase + i * 0.1, centre: h.centre || plan === 'meadow', wrap: h.wrap })
  })
}

const FIB = [3, 5, 8, 13, 21, 34, 55, 89]
/** One plant's kind of head. */
export const headKind = r => ({ shape: r.weighted({ flat: 2, dome: 2, sunk: 2, saddle: 1.5, cone: 1, double: 1.3 }), depth: r.range(0.1, 0.3), rays: r.chance(0.65) ? r.int(13, 30) : 0, ray: r.range(0.35, 0.75), rayW: r.range(0.7, 1.1), rayDroop: r.range(-0.15, 0.55), bracts: r.int(34, 70), spiny: r.range(0, 1), front: r.range(0.25, 0.7), N: r.int(450, 800), cup: r.range(0.3, 0.55) })

/** A head on frame f, R its disc radius: florets by the golden angle, so two families of spirals turn against each other. Buds in the middle, a lit front of open florets, ripe seeds outside it. */
export function sunHead(ctx, m, f, R, o, shape, phase) {
  const { rng, pal } = ctx, lit = ctx.lit, d = o.depth, seed = rng.range(0, 50), sad = rng.sign()
  const h = (x, z) => { const r2 = x * x + z * z; return shape === 'dome' ? d * (1 - r2) : shape === 'sunk' ? -d * (1 - r2) + d * 0.3 * r2 * r2 : shape === 'saddle' ? d * 1.4 * (x * x - z * z) * sad : shape === 'cone' ? d * 2.2 * (1 - Math.sqrt(r2)) : 0.03 * (1 - r2) }
  const nrm = (x, z) => { const e = 0.01; return norm([-(h(x + e, z) - h(x - e, z)) / (2 * e), 1, -(h(x, z + e) - h(x, z - e)) / (2 * e)]) }
  const rim = a => h(Math.cos(a), Math.sin(a))
  // The head pivots where it sits on its stalk (0.9 of the cup below its middle), so it beats away from the stalk, not along it.
  m.at(f, R).root([0, -o.cup * 0.9, 0])
  // The back: a closed bowl from under the stalk's tip to the rim, scaled with bracts; the stalk runs into it.
  surface(m, ctx.k(36, 16), ctx.k(9, 5), (u, v) => { const a = u * TAU, r = 1.02 * Math.sin(v * Math.PI / 2), y = mix(-o.cup, rim(a) - 0.02, v ** 1.6); return [Math.cos(a) * r, y, Math.sin(a) * r] }, { loop: true, paint: (u, v) => m.flex(0.06, v * 0.5, phase).skin(0.3, 0.4).ink(pal.stemAt(0.55 + v * 0.3), 0.55 + 0.45 * v).glow() })
  surface(m, ctx.k(36, 16), ctx.k(8, 4), (u, v) => { const a = u * TAU, r = v * 1.01; return [Math.cos(a) * r, h(Math.cos(a) * r, Math.sin(a) * r) - 0.012, Math.sin(a) * r] }, { loop: true, flip: true, paint: () => m.flex(0.06, 0.5, phase).skin(0.3, 0.4).ink(pal.base, 0.4).glow() })
  const bn = ctx.count(o.bracts)
  for (let i = 0; i < bn; i++) {
    const k = (i + 0.5) / bn, a = i * GOLDEN + seed, r = mix(0.2, 1, k ** 0.8), y = mix(-o.cup, rim(a) - 0.04, k ** 1.6), out = norm([Math.cos(a), mix(-0.9, 0.25 - o.spiny * 0.4, k), Math.sin(a)]), L = mix(0.1, 0.2 + o.spiny * 0.16, k)
    turned(m, [Math.cos(a) * r, y, Math.sin(a) * r], out, L / 3.4, [[0.9, 0], [1.3, 0.8], [0.9, 1.8], [0.3, 2.8], [0, 3.4 + o.spiny * 2]], { sides: 4, section: t => 0.22 + 0.78 * Math.abs(Math.cos(t)), paint: v => m.flex(0.06, 0.4 + k * 0.1, phase).skin(0.3, 0.45).ink(lerp(pal.leafAt(0.25 + k * 0.4), pal.nubAt(0.5), v * o.spiny * 0.6), 0.55 + 0.45 * v).glow() })
  }
  // Florets.
  const N = Math.max(80, ctx.count(o.N)), sp = 1.77 / Math.sqrt(N), Fb = FIB.find(x => x >= Math.sqrt(N) * 1.25) ?? 89, Fa = FIB[FIB.indexOf(Fb) - 1], front = o.front
  for (let i = 0; i < N; i++) {
    const r = Math.sqrt((i + 0.5) / N), a = i * GOLDEN + seed, x = Math.cos(a) * r, z = Math.sin(a) * r, n = nrm(x, z), p = [x, h(x, z), z], s = sp * 0.56
    const zone = r < front - 0.07 ? 0 : r < front + 0.07 ? 1 : 2, A = (i % Fa) % 4 === 0, B = (i % Fb) % 4 === 0, ph = phase + (i % Fa) / Fa
    if (zone === 0) turned(m, p, n, s * mix(0.7, 1, r / front), [[0.9, 0], [1, 0.45], [0.65, 1], [0, 1.15]], { sides: 5, paint: v => m.flex(0.06, r * 0.5, ph).skin(0.5, 0.7).ink(lerp(pal.throat, pal.nubAt(0.2), r / front * 0.4 + (A ? 0.3 : 0)), 0.5 + 0.5 * v).glow(pal.glow, v * (A || B ? 0.3 : 0.05) * lit) })
    else if (zone === 1) turned(m, p, n, s, [[0.75, 0], [0.8, 1.2], [1.05, 1.7], [0.6, 2], [0, 2.05]], { sides: 5, section: t => 0.7 + 0.3 * Math.abs(Math.cos(t * 2.5)), paint: v => m.flex(0.06, r * 0.5, ph).skin(0.6, 0.5).ink(pal.nubAt(0.45 + v * 0.55), 0.6 + 0.4 * v).glow(pal.glow2, v * v * 0.85 * lit) })
    else turned(m, p, n, s * 1.05, [[1, 0], [1, 0.6], [0.85, 0.9], [0, 1]], { sides: 6, paint: v => m.flex(0.06, r * 0.5, ph).skin(0.25, 0.6).ink(lerp(pal.stemAt(0.15 + v * 0.3), pal.backAt(0.6), (A ? 0.55 : 0) + (B ? 0.3 : 0)), 0.55 + 0.45 * v).glow() })
  }
  // Rays: one or two rows of straps round the rim.
  const nr = o.rays
  for (let row = 0; row < (nr ? 2 : 0); row++) for (let i = 0; i < nr; i++) {
    const a = (i + row * 0.5) / nr * TAU + seed, w = TAU / nr * 0.62 * o.rayW, L = o.ray * (row ? 0.85 : 1) * rng.range(0.85, 1.1), y0 = rim(a) - row * 0.03, dr = o.rayDroop + row * 0.15
    surface(m, 4, ctx.k(9, 5), (u, v) => { const x = (u - 0.5) * 2, b = a + x * w * 0.5 * (1 - v * 0.2) * Math.sin(Math.PI * Math.min(1, 0.25 + v)) ** 0.5, r = 0.95 + v * L, y = y0 - dr * v * v * L - 0.05 * x * x * v; return [Math.cos(b) * r, y, Math.sin(b) * r] }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin(x * 4)) ** 8; m.flex(0.12, 0.5 + v * 0.5, phase + a / TAU).skin(0.7, 0.4).ink(lerp(pal.discAt(0.35 + v * 0.6), pal.rim, smooth(0.8, 1, v) * 0.4).map(c => c * (1 - vein * 0.15)), 0.6 + 0.4 * v).glow(pal.glow, (1 - x) * smooth(0.6, 1, v) * 0.2 * lit) } })
  }
  m.at()
}

/** Points over a head that sunHead draws on frame f (R its radius): back, face, rays and outer bracts, so other parts keep clear of it. */
export function headCloud(f, R, o, shape) {
  const d = o.depth, out = [], P = (x, y, z, r) => out.push({ p: add(add(add(f.o, mul(f.x, x * R)), mul(f.y, y * R)), mul(f.z, z * R)), r: r * R, far: true })
  const hs = (x, z) => { const r2 = x * x + z * z; return shape === 'dome' ? [d * (1 - r2)] : shape === 'sunk' ? [-d * (1 - r2) + d * 0.3 * r2 * r2] : shape === 'saddle' ? [d * 1.4 * (x * x - z * z), -d * 1.4 * (x * x - z * z)] : shape === 'cone' ? [d * 2.2 * (1 - Math.sqrt(r2))] : shape === 'double' ? [d * (1 - r2), -d * (1 - r2)] : [0.03 * (1 - r2)] }
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * TAU, c = Math.cos(a), s = Math.sin(a)
    for (const rim of hs(c, s)) {
      for (const v of [0.3, 0.55, 0.8, 1]) { const r = 1.02 * Math.sin(v * Math.PI / 2); P(c * r, mix(-o.cup, rim - 0.02, v ** 1.6), s * r, 0.1) }
      for (const k of [0.35, 0.7]) for (const y of hs(c * k, s * k)) P(c * k, y + 0.06, s * k, 0.1)
      if (o.rays) for (const row of [0, 1]) for (const v of [0.5, 1]) { const L = o.ray * (row ? 0.85 : 1) * 1.1, r = 0.95 + v * L; P(c * r, rim - row * 0.03 - (o.rayDroop + row * 0.15) * v * v * L, s * r, 0.13) }
      const L = (0.2 + o.spiny * 0.16) * (1 + o.spiny * 0.6), e = norm([c, 0.25 - o.spiny * 0.4, s]); for (const t of [0.5, 1]) P(c + e[0] * L * t, rim - 0.04 + e[1] * L * t, s + e[2] * L * t, 0.08)
    }
  }
  return out
}

/** Spiralheads: one great nodding head, a branching plant of many, a stemless head in a rosette, or a twin head. */
export function spiralhead(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ tall: 3, branched: 2, ground: 1.5, twin: 1.5 })), o = ctx.once('head', headKind), shape = ctx.once('leaf', r => ({ ...leafShape(r), wide: r.range(0.9, 1.4), lobes: plan === 'ground' ? r.int(3, 6) : 0, cup: r.range(0, 0.3) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU), heads = []
  if (plan === 'tall') { const s = G.limb([0, 0, 0], out(a0, rng.range(0, 0.15)), H * 0.85, { r0: r0 * 1.4, r1: r0 * 0.8, steps: 16, wander: 0.15, curl: rng.range(0.6, 1.6), curlAxis: droop(a0), flare: 0.5 }); heads.push({ limb: s, R: H * g.head }) }
  else if (plan === 'twin') { const s = G.limb([0, 0, 0], out(a0, rng.range(0, 0.1)), H * 0.62, { r0: r0 * 1.5, r1: r0 * 1.1, steps: 12, wander: 0.12, flare: 0.5, tip: false }), e = s.nodes.at(-1); for (const k of [0, Math.PI]) { const a = a0 + k + 1.2; heads.push({ limb: G.limb(e.p, out(a, rng.range(0.45, 0.7)), H * rng.range(0.22, 0.32), { r0: e.r * 0.8, r1: e.r * 0.6, steps: 8, wander: 0.1, curl: rng.range(0.6, 1.2), curlAxis: droop(a), depth: 1, from: e }), R: H * g.head * 0.8 }) } }
  else if (plan === 'branched') { const s = G.limb([0, 0, 0], out(a0, 0.05), H * 0.8, { r0: r0 * 1.2, r1: r0 * 0.7, steps: 14, wander: 0.15, flare: 0.4 }); heads.push({ limb: s, R: H * g.head * 0.8 }); for (let i = 0, n = rng.int(3, 6); i < n; i++) { const q = G.at(s, mix(0.35, 0.8, i / n)), a = a0 + i * GOLDEN; heads.push({ limb: G.limb(q.p, out(a, rng.range(0.5, 0.9)), H * rng.range(0.2, 0.4), { r0: q.r * 0.55, r1: q.r * 0.4, steps: 8, wander: 0.2, curl: rng.range(0, 1), curlAxis: droop(a), depth: 1, from: q }), R: H * g.head * rng.range(0.35, 0.6) }) } }
  else heads.push({ limb: G.limb([0, 0, 0], out(a0, rng.range(0.3, 0.6)), H * 0.1, { r0: r0 * 2, r1: r0 * 2, steps: 3, wander: 0 }), R: H * g.head * 1.2, ground: true })
  const sk = G.done()
  // Heads as slabs round their axis: a side head that would run into one already out grows smaller, so no two rub when they beat.
  const slabOf = hd => { const q = nodeAt(hd.limb, 1), R = hd.R; return { c: mad(q.p, q.dir, R * o.cup * 0.9), n: q.dir, rho: (o.rays ? 0.95 + o.ray * 1.1 : 1.25) * R, lo: -(o.cup + 0.12 + (o.rays ? Math.max(0, o.rayDroop + 0.15) * o.ray : 0)) * R, hi: ((o.shape === 'cone' ? 2.2 : 1.4) * o.depth + 0.3) * R } }
  const inside = (p, b, gap) => { const d = sub(p, b.c), h = dot(d, b.n); return h > b.lo - gap && h < b.hi + gap && Math.hypot(...sub(d, mul(b.n, h))) < b.rho + gap }
  const rim = b => { const x = perp(b.n), z = cross(b.n, x), out = [b.c]; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, e = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))); for (const k of [0.2, 0.4, 0.6, 0.8, 1]) for (const h of [b.lo, 0, b.hi]) out.push(mad(mad(b.c, e, b.rho * k), b.n, h)) } return out }
  const cloudOf = hd => { const q = nodeAt(hd.limb, 1); return headCloud(frame(mad(q.p, q.dir, hd.R * o.cup * 0.9), q.dir), hd.R, o, o.shape) }
  const clash = (a, b) => rim(a).some(p => inside(p, b, H * 0.012)) || rim(b).some(p => inside(p, a, H * 0.012))
  for (let i = 1; i < heads.length; i++) { let k = 0; for (; k < 6 && heads.slice(0, i).some(h => clash(slabOf(heads[i]), slabOf(h))); k++) heads[i].R *= 0.82; if (k === 6 && heads[i].limb.depth) { sk.limbs.splice(sk.limbs.indexOf(heads[i].limb), 1); heads.splice(i--, 1) } } // a branch that ends inside another head is left out
  roots(ctx, m, sk)
  for (const l of sk.limbs) { limbTube(ctx, m, l, { sides: 12, color: (t, T) => ctx.pal.stemAt(0.2 + T * 0.7) }); if (!heads.find(h => h.ground && h.limb === l)) { const pts = l.nodes.map(n => n.p); m.at().bind(0.5, l.nodes[0].phase); hairsOn(ctx, m, l) } }
  // Leaves: big alternate hearts up the stems, or a flat spiny rosette.
  // A rosette lies on the ground in layers, so it moves as one body about its crown: no leaf slides through the one under it.
  // Under the low side of the head the leaves turn aside or stay short, so the head beats clear of them.
  if (plan === 'ground') {
    const L = H * g.leafSize * 1.2, space = room(H * 0.012).add(cloudOf(heads[0])), sh = { ...shape, wide: 0.55 }
    const put = (i, n, size) => { for (const s of [1, 0.75, 0.55, 0.4]) for (const turn of [0, 0.3, -0.3, 0.6, -0.6]) { const a = a0 + i * GOLDEN + turn, f = leafFrame([Math.cos(a) * r0, H * 0.01 + i * 0.002 * H, Math.sin(a) * r0], [Math.cos(a), 0.15 - i * 0.01, Math.sin(a)]); if (!space.fits(leafCloud(f, size * s, sh))) continue; m.at().bind(0, 0); quiet(m, 0.3, () => stalked(ctx, m, f, size * s, sh, { phase: i / n, tone: -0.3 })); return } }
    ride(m, p => [L * 0.04, Math.hypot(p[0], p[2]) / (L * 1.2), a0 / TAU, [0, H * 0.01, 0]], () => { for (let i = 0, n = rng.int(9, 14); i < n; i++) put(i, n, L * rng.range(0.8, 1.1)) })
  }
  else {
    // Each leaf turns round its stem, or shrinks, until it is clear of the heads, the other stems and the leaves already out.
    const space = room(H * 0.012).stems(sk.limbs)
    for (const hd of heads) space.add(cloudOf(hd))
    for (const l of sk.limbs) along(l, 0.08, 0.8, H * 0.1 / g.coverDensity, (q, i, k) => {
      for (const s of [1, 0.75, 0.55]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
        const side = around(q.dir, i * 2.4 + turn), f = leafFrame(mad(q.p, side, q.r), add(add(side, mul(q.dir, 0.35)), [0, -0.1, 0])), size = H * g.leafSize * mix(1.2, 0.6, i / k) * (l.depth ? 0.6 : 1) * s, cloud = leafCloud(f, size, shape, 0.3)
        if (!space.fits(cloud)) continue
        space.add(cloud); m.at().bind(q.flex, q.phase); quiet(m, 0.3, () => stalked(ctx, m, f, size, shape, { phase: q.phase + i * 0.1, tone: -0.08, stalk: 0.3 })); return
      }
    })
  }
  heads.forEach((hd, i) => {
    const q = nodeAt(hd.limb, 1), ph = q.phase + i * 0.13, sh = o.shape === 'double' && !hd.twin ? (rng.chance(0.5) ? 'dome' : 'sunk') : o.shape
    m.at().bind(q.flex, q.phase)
    if (sh === 'double') { const side = perp(q.dir); for (const s of [-1, 1]) { const dir = norm(add(q.dir, mul(side, s * 0.3))), c = mad(mad(q.p, side, s * hd.R * 0.6), q.dir, hd.R * 0.2); sunHead(ctx, m, frame(c, dir), hd.R * 0.8, o, s < 0 ? 'dome' : 'sunk', ph + s * 0.1) } }
    else sunHead(ctx, m, frame(mad(q.p, q.dir, hd.R * o.cup * 0.9), q.dir), hd.R, o, sh, ph)
  })
}
/** Stiff hairs up a stem. */
function hairsOn(ctx, m, l) {
  const { rng, pal } = ctx, N = l.nodes.length - 1, n = ctx.count(Math.round(l.nodes.at(-1).len / l.nodes[0].r * 4))
  for (let i = 0; i < n; i++) { const t = rng.next(), q = nodeAt(l, t), s = around(q.dir, rng.range(0, TAU)); m.bind(q.flex, q.phase); turned(m, mad(q.p, s, q.r * 0.95), norm(add(s, mul(q.dir, 0.5))), q.r * 0.06, [[1, 0], [0.5, 3], [0, 6]], { sides: 3, paint: v => m.flex(0).ink(pal.threadAt(0.2 + v * 0.6), 0.7 + 0.3 * v).glow() }) }
}
