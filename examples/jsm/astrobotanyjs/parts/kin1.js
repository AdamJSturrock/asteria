// Team kin1's engine: Earth trees from the kin engine (src/kin/, docs/KIN.md), each with an alien twin of its own anatomy.
// The Earth tree grows as the kin engine grows it. As the dial `alien` turns, the species' own anatomy takes over:
//   S.organ(ctx, m, spray, K, o)  grows where a shoot of leaves was: a share S.base on Earth (flowers), rising to S.share over S.swap = [from, to]
//   S.blade(ctx, m, blade, K, i)  replaces a palm leaflet, frond or fan; returns true when it drew something itself
//   S.wood(ctx, m, K)             draws the limbs it wants (put them in K.skip); the rest keep their bark
//   S.hang(ctx, m, place, K, r)   hangs from the limbs; S.aerial for aerial roots
//   S.extra(ctx, m, K)            anything else: a crown, a skirt, fallen fruit
// K = { A alien 0..1, T the tree (src/kin/tree.js), sp species, H height, C colours, rng }. Every part binds to the limb it grows
// from and pivots where it grows, so wind, beats, seasons and touch move it with its limb.
import { FAMILIES } from '../families/registry.js'
import { add, clamp, curve, frame, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { blend, hex, ramp } from '../core/color.js'
import { frames, surface, tube } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { kinLeaf, LEAF_ALIENS, LEAF_TYPES, WORLD } from './kin-leaves.js'
import { SPECIES, kinId } from '../kin/species.js'
import { growTree, plan } from '../kin/tree.js'
import { BARKS, barkTree } from '../kin/bark.js'
import { defineKin, SHAPES } from '../kin/build.js'

export { WORLD }
export const pick = (n, v) => clamp(Math.floor(v ?? 0), 0, n - 1)
// Vertices of each leaf type at full detail, to keep the leaf count inside the budget.
// The leaf library's eye-spot leaf reads as eyes on a tree: these families take the veined leaf instead.
const NOEYES = a => a === 'eyed' ? 'veined' : a
const COST = { simple: 27, lobed: 33, toothed: 33, palmate: 52, compound: 81, pinnate: 90, needle: 42, scale: 24, frond: 30, blade: 18, peltate: 71, heart: 61, fan: 51 }

/** Make a species a family with defineKin's genes and words, grown by grow1 with the alien twin S. */
// defineKin spreads `extra` over the family after building its genes, so genes passed there would replace them all: lay them over instead.
export function kin1(species, { genes, ...extra }, S = {}) {
  defineKin(species, extra)
  const f = FAMILIES.get(kinId(species)), sp = SPECIES[species]
  f.genes = { ...f.genes, ...genes }; f.build = (ctx, m) => grow1(ctx, m, sp, S)
  return f
}

/** The species' Earth tree as the kin engine plans it, with the genome's dials laid over. S.bend scales the engine's own alien bends (0.6 by default: the twin's own anatomy carries it, and full curls kink short twigs). */
export function tree1(ctx, sp, A, S = {}) {
  const g = ctx.g
  const p = plan(S.plan ? S.plan(sp, A, ctx) : sp, { height: ctx.height, girth: g.girth, spread: g.spread, droop: g.droop, lean: g.lean, flare: (g.flare ?? sp.flare / 1.3) * 1.3, branches: (g.arms ?? 7) / 7, forks: (g.tiers ?? 2) / 2, wander: (g.wander ?? 0.4) / 0.4, density: g.coverDensity ?? 1, alien: A * (S.bend ?? 0.6), coil: g.kinCoil ?? 0.5, yaw: ctx.fork('yaw').rng.range(0, TAU) })
  return growTree(ctx.fork('tree').rng, p, { sprays: ctx.count(S.sprays ?? 300), blades: ctx.count(S.blades ?? 1700), limbs: ctx.count(600) })
}

export function grow1(ctx, m, sp, S) {
  const A = clamp(ctx.g.alien ?? 0), T = tree1(ctx, sp, A, S)
  const K = { A, T, sp, H: ctx.height, C: colours(ctx, sp, A), skip: new Set(), rng: ctx.fork('kin1').rng }
  S.shape?.(ctx, K)
  m.at().flex(0).glow(); S.wood?.(ctx, m, K)
  const bark = S.bark ? S.bark(ctx, K) : pick(BARKS.length, ctx.g.kinBark); if (BARKS[bark] === 'glass' || BARKS[bark] === 'lattice') clearLimbs(ctx, m, K, BARKS[bark])
  m.at().flex(0).glow(); barkTree(ctx, m, K.skip.size ? { ...T, limbs: T.limbs.filter(l => !K.skip.has(l)) } : T, { sp, alien: A, bark })
  foliage(ctx, m, K, S)
  hanging(ctx, m, K, S)
  m.at().flex(0).glow(); S.extra?.(ctx, m, K)
  m.at().flex(0).glow()
}

// The engine's glass and lattice limbs (src/kin/bark.js) pivot each vessel or strand by its own length along a helix, which runs
// ahead of the limb's rows, so under a breath they slide off the limb. These draw the same limbs with every ring pivoting on its row.
function clearLimbs(ctx, m, K, kind) {
  const { A, T, sp } = K; if (smooth(0.12, 0.6, A) <= 0.5) return
  const pal = ctx.pal, earth = hex(sp.colours[2]), young = hex(sp.colours[3]), tint = 0.22 + 0.7 * A
  const woodAt = (T0, depth) => { const c = blend(depth >= 2 ? blend(earth, young, 0.5) : earth, pal.stemAt(T0), tint); return c.map(x => x * (0.55 + 0.45 * smooth(0, 0.25, T0))) }
  for (const l of T.limbs) {
    if (K.skip.has(l) || l.kind) continue
    const big = l.depth === 0 || l.leader; if (kind === 'glass' ? !(big || l.depth === 1) : !big) continue
    K.skip.add(l); (kind === 'glass' ? glassLimb : latticeLimb)(ctx, m, l, woodAt)
  }
}
const indexer = fs => { const map = new Map(fs.map((f, i) => [f.t, i])); return t => map.get(t) ?? Math.round(t * (fs.length - 1)) }
/** Rows along a limb [x, y, z, r, flex, phase, t], with a closed point hidden in the parent at its foot. */
function rows(ctx, l, dense) {
  const pts = curve(l.nodes.map(q => [...q.p, q.r, q.flex ?? 0, q.phase, q.t ?? 0]), Math.max(4, Math.round((l.nodes.length - 1) * dense * ctx.fine)))
  if (l.from) { const a = pts[0], b = pts[1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, k = a[3] * 0.6 / d; pts.unshift([a[0] - (b[0] - a[0]) * k, a[1] - (b[1] - a[1]) * k, a[2] - (b[2] - a[2]) * k, 0, ...a.slice(4)]) }
  return pts
}
const helix = (fs, raw, i, n, turn, k) => frames(fs.map((f, j) => { const a = i / n * TAU + turn(f), r = raw[j][3] * k; return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }))
/** A clear limb: lit vessels wind up inside a glass skin. */
function glassLimb(ctx, m, l, woodAt) {
  const raw = rows(ctx, l, 1.2), fs = frames(raw.map(q => q.slice(0, 3))), N = raw.length - 1, up = l.dir ?? [0, 1, 0], n = l.depth ? 2 : 3, pal = ctx.pal
  for (let i = 0; i < n; i++) { const path = helix(fs, raw, i, n, f => 1.5 * f.t * TAU, 0.45), at = indexer(path); tube(m.at(), path, { keepRoot: true, sides: ctx.sides(5), radius: t => raw[at(t)][3] * 0.16, cap: 'point', paint: t => { const q = raw[at(t)]; m.skin(0.5, 0.7).root(q, up, false).bind(q[4], q[5]).flex(0).ink(pal.discAt(0.3 + 0.6 * q[6])).glow(i % 2 ? pal.glow2 : pal.glow, 0.8 * ctx.lit) } }) }
  surface(m.at(), ctx.sides(l.depth ? 10 : 18), N, (u, v) => { const j = Math.round(v * N), f = fs[j], a = u * TAU, r = raw[j][3] * (1 + 0.04 * Math.sin(a * 5 + v * 9)); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) },
    { loop: true, glass: true, paint: (u, v, p) => { const q = raw[Math.round(v * N)]; m.skin(0.85, 0.95, 0.15).root(q, up, false).bind(q[4], q[5]).flex(0).glow().ink(woodAt(q[6], l.depth).map((x, i) => mix(x, pal.rim[i], 0.5)), ctx.ground(p)) } })
}
/** A net of strands crossing round a dim lit core. */
function latticeLimb(ctx, m, l, woodAt) {
  const raw = rows(ctx, l, 1.6), fs = frames(raw.map(q => q.slice(0, 3))), at0 = indexer(fs), up = l.dir ?? [0, 1, 0], n = l.depth === 0 ? 6 : 4, L = fs.length_, r0 = raw.find(q => q[3] > 0)[3], pal = ctx.pal
  tube(m.at(), fs, { keepRoot: true, sides: ctx.sides(8), radius: t => raw[at0(t)][3] * 0.5, paint: t => { const q = raw[at0(t)]; m.skin(0.6, 0.6).root(q, up, false).bind(q[4], q[5]).flex(0).ink(pal.discAt(0.3 + 0.5 * q[6])).glow(pal.glow, 0.55 * ctx.lit) } })
  for (const dir of [-1, 1]) for (let i = 0; i < n; i++) { const path = helix(fs, raw, i, n, f => dir * f.t * L / (r0 * 3.2), 0.92), at = indexer(path); tube(m, path, { keepRoot: true, sides: ctx.sides(5), radius: t => raw[at(t)][3] * 0.16, cap: 'point', paint: (t, a, p) => { const q = raw[at(t)]; m.skin(0.2, 0.45).root(q, up, false).bind(q[4], q[5]).flex(0).ink(woodAt(q[6], l.depth), ctx.ground(p)).glow(pal.glow, 0.08 * ctx.lit) } }) }
}

/** The species' own colours drifting to the palette as it turns alien. */
export function colours(ctx, sp, A) {
  const pal = ctx.pal, k = 0.25 + 0.7 * A, leaf = hex(sp.colours[0]), tip = hex(sp.colours[1])
  return {
    k, leaf, tip, ramp: ramp([blend(leaf.map(x => x * 0.6), pal.stem, k), blend(leaf, pal.top, k), blend(blend(leaf, tip, 0.5), pal.disc, k), blend(tip, pal.rim, k)]),
    flower: blend(tip, pal.disc, 0.2 + 0.6 * A), twig: blend(hex(sp.colours[3]), pal.stemAt(0.8), 0.3 + 0.6 * A), bark: blend(hex(sp.colours[2]), pal.stemAt(0.4), 0.22 + 0.7 * A),
    /** One of the species' colours (hex) drifting to a palette colour. */ own: (c, to, more = 0) => blend(hex(c), to, clamp(k + more)),
  }
}

function foliage(ctx, m, K, S) {
  const { A, T, sp, H, C } = K, g = ctx.g, rng = ctx.fork('leaves').rng
  const [own, width] = SHAPES[sp.shape] ?? ['simple', 1], type = LEAF_TYPES[pick(LEAF_TYPES.length, g.leafType ?? LEAF_TYPES.indexOf(own))]
  const alien = NOEYES(LEAF_ALIENS[pick(LEAF_ALIENS.length, g.leafAlien)]), amount = clamp(A * (0.5 + (g.leafAmount ?? 0.5)) * 1.1)
  const swap = S.organ ? mix(S.base ?? 0, 1, smooth(...(S.swap ?? [0.12, 0.72]), A)) * (S.share ?? 1) : 0, leafScale = (g.leafScale ?? 1) * (g.coverLength ?? 1), trim = clamp(300 / Math.max(1, T.sprays.length * 4 + T.blades.length), 0.1, 1)
  Object.assign(K, { type, width, own, leafScale })
  K.leaf = (phase, sway, tone = 0, over) => ({ type, alien, amount, width, extra: trim, colour: (v, x) => C.ramp(clamp(0.15 + v * 0.55 + Math.abs(x) * 0.2 + tone)), sway, phase, glow: 0.55 + 0.55 * A, ...over })
  const per = Math.max(1, Math.min(4, Math.round(ctx.count(4) * clamp(40 / (COST[type] ?? 40), 0.4, 1.2)))), fill = 17 * (sp.density ?? 1) * T.boost / per
  K.grow = Math.min(3.2, Math.sqrt(fill) * 0.6) * leafScale; K.per = per
  /** How many Earth leaves a shoot keeps beside its organ: all of them on Earth, `to` of them at the far end of the dial. */
  K.keep = (to = 0.4) => Math.max(1, Math.round(per * mix(1, to, A)))
  T.sprays.forEach((s, i) => {
    const r = rng.next(); m.at().bind(s.at.flex, s.at.phase).flex(0).glow()
    if (r < swap) { S.organ(ctx, m, s, K, { i, r: r / swap }); return }
    const tw = twig(ctx, m, s, K); if (!S.leaves?.(ctx, m, s, K, tw, rng)) leavesOn(ctx, m, s, K, tw, per, rng)
  })
  T.blades.forEach((b, i) => { m.at().bind(b.at.flex, b.at.phase).flex(0).glow(); if (!S.blade?.(ctx, m, b, K, i)) bladeLeaf(ctx, m, b, K, i) })
}

/** A shoot's twig: a stem that arches out and falls as far as the species lets it. Returns { bez(t), f0, f1, e, w }. */
export function twig(ctx, m, s, K) {
  const { T, H } = K, o = s.at.p, L = s.len, out = [s.step[0], 0, s.step[2]], mid = add(mad(o, out, 0.55), [0, Math.max(0, s.step[1]) * 0.5 + L * 0.08, 0]), e = mad(o, s.step, 1); e[1] = Math.max(e[1], H * 0.03)
  const bez = t => add(add(mul(o, (1 - t) ** 2), mul(mid, 2 * t * (1 - t))), mul(e, t * t)), w = Math.max(H * 8e-4, Math.min(L * 0.012, H * 0.0028)), f0 = s.at.flex, f1 = Math.min(1, f0 + L / T.length)
  m.skin(0.3, 0.4); limbTube(ctx, m, { nodes: [0, 0.25, 0.5, 0.75, 1].map(t => ({ p: bez(t), r: w * (1 - t * 0.6), flex: mix(f0, f1, t), phase: s.at.phase, t: mix(f0, f1, t) })), dir: norm(s.step) }, { sides: 3, dense: 1, cap: 'point', swell: t => root0(t, 14), color: () => K.C.twig })
  return { bez, f0, f1, e, w }
}

/** Earth leaves along a twig, each standing in for the many the source recipe hangs there. */
export function leavesOn(ctx, m, s, K, tw, n, rng, over) {
  const { sp, H, T } = K, ph0 = rng.next() * TAU, scale = H / 10; if (s.tuft) n += 2
  for (let i = 0; i < n; i++) {
    const t = 0.3 + 0.7 * (i + 0.5) / n, q = tw.bez(t), a = (sp.conifer || K.type === 'needle' ? i * 2.39996 : i * Math.PI) + ph0 + (rng.next() - 0.5) * 0.4, tan = norm(sub(tw.bez(Math.min(1, t + 0.05)), tw.bez(t - 0.05)))
    const ax = norm(add([Math.cos(a), (rng.next() * 2 - 1) * 0.74 + 0.39 - T.plan.droop, Math.sin(a)], mul(tan, sp.weep ? 1.15 : 0.47)))
    const size = Math.min(sp.leaf * scale * K.grow, H * (K.type === 'needle' ? 0.05 : 0.034)) * (0.85 + 0.3 * rng.next())
    m.bind(mix(tw.f0, tw.f1, t), s.at.phase); kinLeaf(ctx, m, frame(q, ax, [-Math.sin(a), 0, Math.cos(a)]), size, K.leaf(s.at.phase + i * 0.17, size * 0.3, (rng.next() - 0.5) * 0.15, over))
  }
}

/** A leaf with its own direction (pinna, sword, fan, paddle) as the Earth tree has it. */
export function bladeLeaf(ctx, m, b, K, i, over) {
  const t = b.kind === 'frond' ? (K.type === K.own ? 'frond' : K.type) : b.kind === 'fan' ? 'fan' : b.kind === 'paddle' ? 'simple' : K.type === K.own ? 'blade' : K.type, big = b.kind === 'fan' || b.kind === 'paddle'
  kinLeaf(ctx, m, frame(b.at.p, b.dir, b.side), b.size * (big ? 1 : K.leafScale), { ...K.leaf(b.at.phase + (i * 0.37) % 1, b.size * (big ? 0.12 : 0.22), (b.u ?? 0.5) * 0.15 - 0.05, { pivot: b.at.p, axis: b.dir }), type: t, width: (b.width ?? 1) * (b.kind === 'paddle' ? 0.6 : t === 'blade' ? K.width : 1), dry: b.dry, cup: b.kind === 'fan' ? 0.05 : undefined, ...over })
}

function hanging(ctx, m, K, S) {
  const rng = ctx.fork('hang').rng
  K.T.hangs.forEach((s, i) => {
    const r = rng.next(); m.at().bind(s.at.flex, s.at.phase).flex(0).glow()
    if (s.aerial) { S.aerial ? S.aerial(ctx, m, s, K, r) : thread(ctx, m, s.at, Math.min(s.drop, s.at.p[1] * 0.9), K.H * 0.0035, 0.5 * K.A); return }
    if (!s.crozier) S.hang?.(ctx, m, s, K, r, i)
  })
  m.at()
}

/** A thread hanging from a place on a limb (at: { p, flex, phase }), its far end free to swing. Returns its points. */
export function thread(ctx, m, at, drop, w, light = 0.3, { wob = 0.03, ink = ctx.pal.threadAt } = {}) {
  const o = at.p, n = ctx.k(6, 3), pts = Array.from({ length: n + 1 }, (_, i) => add(o, [Math.sin(i * 1.7 + at.phase * 9) * drop * wob * i / n, -drop * i / n, Math.cos(i * 1.3) * drop * wob * i / n])) // starts on its limb
  m.bind(at.flex, at.phase); m.at(WORLD); m.anchor(o, [0, -1, 0])
  tube(m, pts, { sides: 3, radius: t => w * (1 - t * 0.5) * root0(t), cap: 'point', paint: t => m.flex(drop * 0.35, t * 0.7, at.phase).skin(0.5, 0.5).ink(ink(t)).glow(ctx.pal.glow, (0.04 + light * t ** 3) * ctx.lit) })
  m.at(); return pts
}

/** A turned body about +y in the part's own units: profile [[radius, height], ...], paint(v, u, p) per vertex. */
export function lathe(m, profile, nu, opts, paint) {
  const n = profile.length - 1
  surface(m, nu, n, (u, v) => { const [r, y] = profile[Math.round(v * n)], a = u * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r] }, { loop: true, ...opts, paint: (u, v, p) => paint(v, u, p) })
}

/** A point at fraction t of a limb, interpolated between its nodes: { p, r, flex, phase, dir }. */
export function limbAt(l, t) {
  const n = l.nodes, x = clamp(t) * (n.length - 1), i = Math.min(n.length - 2, Math.floor(x)), u = x - i, a = n[i], b = n[i + 1]
  return { p: lerp3(a.p, b.p, u), r: mix(a.r, b.r, u), flex: mix(a.flex ?? 0, b.flex ?? 0, u), phase: mix(a.phase, b.phase, u), dir: norm(sub(b.p, a.p)), t: mix(a.t ?? 0, b.t ?? 0, u) }
}
/** The trunk's axis and radius at height y (for things wrapped round the foot of a tree). */
export function trunkAt(T, y) {
  const n = T.trunk.nodes; let i = 0; while (i < n.length - 2 && n[i + 1].p[1] < y) i++
  const a = n[i], b = n[i + 1], u = clamp((y - a.p[1]) / Math.max(1e-6, b.p[1] - a.p[1]))
  return { p: [mix(a.p[0], b.p[0], u), y, mix(a.p[2], b.p[2], u)], r: mix(a.r, b.r, u), flex: mix(a.flex ?? 0, b.flex ?? 0, u), phase: a.phase }
}
/** A frame at p whose +y points along dir and whose +x lies level, so a face (+z) looks up as far as it can. */
export const level = (p, dir) => { const y = norm(dir), x = Math.abs(y[1]) > 0.98 ? [1, 0, 0] : norm([-y[2], 0, y[0]]); return frame(p, y, x) }
/** Where a spray's organ points: out along the shoot, lifted by `up`. */
export const aim = (s, up = 0.4) => norm(add(norm(s.step), [0, up, 0]))
export const ease = smooth
/** A radius multiplier that closes a tube at its foot: 0 at t = 0, full by t = 1 / k. */
export const root0 = (t, k = 10) => Math.min(1, t * k) ** 0.5
/** Turned profiles closed at both ends, so thousands of small parts leave no open rims. */
export const P0 = {
  ball: [[0, 0], [0.6, 0.15], [0.95, 0.6], [1, 1], [0.8, 1.6], [0.42, 1.9], [0, 2]], bead: [[0, 0], [0.86, 0.35], [1, 0.95], [0.72, 1.55], [0, 1.85]],
  nub: [[0, 0], [0.62, 0.3], [0.62, 0.8], [0.85, 1.5], [0.8, 2.1], [0.4, 2.6], [0, 2.75]], spine: [[0, 0], [0.5, 0.15], [0.32, 1.3], [0.14, 2.7], [0, 4]],
  drop: [[0, 0], [0.5, 0.5], [0.9, 1.2], [0.8, 1.9], [0.35, 2.9], [0, 3.9]], club: [[0, 0], [0.22, 0.1], [0.18, 1.4], [0.24, 2.4], [0.7, 3], [0.72, 3.6], [0, 4.1]],
}
/** A point at fraction v along a polyline. */
export const along = (pts, v) => { const f = clamp(v) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return lerp3(pts[i], pts[i + 1], f - i) }
export const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
