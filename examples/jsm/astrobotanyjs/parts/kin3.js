// Kin3: Earth species grown by the kin engine (src/kin/), then each given organs of its own that turn alien with the dial.
// kin3(species, spec) makes the family. grow3() runs the engine's tree and bark, then the leaves here, then the spec's organs:
//   leaf   { fn, size, up, swap: [from, to, most] }  what the leaves turn into, on a share of the shoots that rises with alien
//   marks  [{ fn, at: 'shoot' | 'hang' | 'end' | 'blade', share or n, size, dir: 'up' | 'down' | 'out', swap }]  the species' own sign
//          (flower, fruit, cone, pod): Earthly at alien 0, its own creature at 1. A mark with swap takes the place of the shoot's leaves.
//   tree(K) bends the skeleton first; wood(K) replaces the engine's bark; bark(K) grows things on it; extra(K) anything else.
//   once(rng) -> options drawn once per plant, as K.o, so every organ on one tree matches and seeds differ in body.
// Organs share the foliage library's signature: (ctx, mesh, frame, size, o), grow along +y of the frame, size in metres.
// o: { pivot, axis, sway, phase, along0, tone 0..1, A alien 0..1, K the plant }.
import { FAMILIES } from '../families/registry.js'
import { add, clamp, cross, dist, frame, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { blend, hex, ramp } from '../core/color.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { defineKin, SHAPES } from '../kin/build.js'
import { SPECIES } from '../kin/species.js'
import { growTree, plan } from '../kin/tree.js'
import { BARKS, barkTree } from '../kin/bark.js'
import { kinLeaf, LEAF_ALIENS, LEAF_TYPES } from './kin-leaves.js'
import { limbTube } from './stems.js'
import { PointGrid } from '../core/implicit.js'

export const pick = (n, v) => clamp(Math.floor(v ?? 0), 0, n - 1)

/** Make a species a kin3 family: the engine's genes and words, this file's build. */
export function kin3(species, S) {
  // defineKin lays any genes given to it over its own whole, so ours go on afterwards.
  const f = defineKin(species, { name: S.name, about: S.about, nouns: S.nouns, ...(S.height ? { height: S.height } : {}) })
  const fam = FAMILIES.get(f.id); Object.assign(fam.genes, S.live, S.genes); fam.build = (ctx, m) => grow3(ctx, m, SPECIES[species], S); return fam
}

/** Leaf, flower and bark colours: the species' own drifting to the palette as it turns alien. */
function colours(ctx, sp, A) {
  const pal = ctx.pal, k = 0.25 + 0.7 * A, leaf = hex(sp.colours[0]), tip = hex(sp.colours[1])
  return { leaf: ramp([blend(leaf.map(x => x * 0.6), pal.stem, k), blend(leaf, pal.top, k), blend(blend(leaf, tip, 0.5), pal.disc, k), blend(tip, pal.rim, k)]), flower: blend(tip, pal.disc, 0.15 + 0.7 * A), tip, bark: hex(sp.colours[2]), young: hex(sp.colours[3]), green: leaf }
}

export function grow3(ctx, m, sp, S) {
  const g = ctx.g, A = clamp(g.alien ?? 0), H = ctx.height
  const p = plan(sp, { height: H, girth: g.girth, spread: g.spread, droop: g.droop, lean: g.lean, flare: (g.flare ?? sp.flare / 1.3) * 1.3, branches: (g.arms ?? 7) / 7, forks: (g.tiers ?? 2) / 2, wander: (g.wander ?? 0.4) / 0.4, density: g.coverDensity ?? 1, alien: A, coil: g.kinCoil ?? 0.5, yaw: ctx.fork('yaw').rng.range(0, TAU) })
  const T = growTree(ctx.fork('tree').rng, p, { sprays: ctx.count(S.sprays ?? 300), blades: ctx.count(1700), limbs: ctx.count(600) })
  const K = { ctx, m, T, sp, S, A, H, pal: ctx.pal, C: colours(ctx, sp, A), rng: ctx.fork('kin3').rng }
  K.o = S.once ? ctx.once('kin3', r => S.once(r, A, K)) : {}
  S.tree?.(K)
  // Neighbouring wood keeps one rhythm: each point's phase follows where it is, so limbs and leaves that touch do not slide past each other.
  const rhythm = q => clamp(0.5 + (q[0] * 0.21 + q[2] * 0.17 + q[1] * 0.12) / H, 0.02, 0.98)
  for (const l of T.limbs) for (const n of l.nodes) n.phase = rhythm(n.p)
  for (const s of [...T.sprays, ...T.blades, ...T.hangs]) s.at.phase = rhythm(s.at.p)
  // Every stretch of wood as a segment filed by its middle: where big organs may not go, and where a stem's pivot belongs.
  K.grid = new PointGrid(H * 0.06); const seg = (a, b, r, l) => K.grid.add(mul(add(a, b), 0.5), { a, b, r, l })
  for (const l of T.limbs) for (let i = 1; i < l.nodes.length; i++) seg(l.nodes[i - 1].p, l.nodes[i].p, Math.max(l.nodes[i - 1].r, l.nodes[i].r), l)
  const n0 = m.n
  if (S.wood) S.wood(K); else barkTree(ctx, m, T, { sp, alien: A, bark: pick(BARKS.length, g.kinBark) })
  homeStems(K, n0)
  m.at().flex(0).glow(); S.bark?.(K)
  // Organs on the limb ends are placed first, so the shoots round them can make room.
  K.ends = (S.marks ?? []).filter(k => k.at === 'end').flatMap(mk => ends(K, mk))
  m.at().flex(0).glow(); leaves(K)
  for (const mk of S.marks ?? []) { m.at().flex(0).glow(); if (mk.at === 'hang') hangs(K, mk) }
  for (const q of K.ends) { m.at().flex(0).glow(); call(K, q.mk.fn, frame(q.e.p, q.d), q.size, { flex: q.e.flex, phase: q.e.phase }, q.r) }
  m.at().flex(0).glow(); S.extra?.(K)
  m.at().flex(0).glow()
}

/**
 * The engine's glass and lattice limbs look up each ring's pivot by how far along their winding vessels it is, which on a flared trunk can
 * land metres away; a stem vertex whose pivot strays is put back on the nearest limb axis, so what rides the bark does not slide on it.
 */
function homeStems(K, n0) {
  const { m, H } = K, P = m.posA, R = m.rootA
  for (let v = n0; v < m.n; v++) {
    const j = v * 3, k = v * 7; if (R[k + 6]) continue
    const p = [P[j], P[j + 1], P[j + 2]], d = Math.hypot(p[0] - R[k], p[1] - R[k + 1], p[2] - R[k + 2]); if (d < H * 0.012) continue
    let best = d * 0.7, at = null, ax = null
    for (const e of K.grid.near(p[0], p[1], p[2], Math.min(d, H * 0.08))) { const n = e.data, ab = sub(n.b, n.a), t = clamp(((p[0] - n.a[0]) * ab[0] + (p[1] - n.a[1]) * ab[1] + (p[2] - n.a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)), q = mad(n.a, ab, t), e2 = dist(q, p); if (e2 < best) { best = e2; at = q; ax = norm(ab) } }
    if (at) { R[k] = at[0]; R[k + 1] = at[1]; R[k + 2] = at[2]; R[k + 3] = ax[0]; R[k + 4] = ax[1]; R[k + 5] = ax[2] }
  }
}

// Vertices of each leaf type at full detail, to keep the leaf count inside the budget.
const COST = { simple: 27, lobed: 33, toothed: 33, palmate: 52, compound: 81, pinnate: 90, needle: 42, scale: 24, frond: 30, blade: 18, peltate: 71, heart: 61, fan: 51 }
const DIRS = { up: [0, 1, 0], down: [0, -1, 0] }
/** The direction an organ grows in, from the shoot's own direction. */
const aim = (dir, how, lift = 0.5) => how === 'out' || !how ? norm(add(dir, [0, lift, 0])) : norm(add(mul(dir, 0.35), DIRS[how]))
const call = (K, fn, f, size, at, r, extra = {}) => { const m = K.m, mark = [m.n, m.solid.length, m.veil.length, m.clear.length]; m.bind(at.flex, at.phase); fn(K.ctx, m, f, size, { pivot: f.o, axis: f.y, sway: size * 0.15, phase: at.phase + r, tone: r, A: K.A, K, ...extra }); m.at(); feet(m, mark, f.o) }
/**
 * Every separate piece an organ wrote (a petal, a feeler, a nub) swings and opens from its own foot, the point of it nearest the organ's
 * root, instead of from the organ's root: so a big organ beats and closes piece by piece and nothing it touches slides through it.
 */
export function feet(m, [n0, s0, v0, c0], root) {
  const n = m.n - n0; if (n <= 0) return
  const up = new Int32Array(n).map((_, i) => i), find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }, join = (a, b) => { a = find(a - n0); b = find(b - n0); if (a !== b) up[a] = b }
  for (const [list, from] of [[m.solid, s0], [m.veil, v0], [m.clear, c0]]) for (let t = from; t < list.length; t += 3) { join(list[t], list[t + 1]); join(list[t], list[t + 2]) }
  const P = m.posA, R = m.rootA, best = new Map()
  for (let i = 0; i < n; i++) { const g = find(i), j = (n0 + i) * 3, d = (P[j] - root[0]) ** 2 + (P[j + 1] - root[1]) ** 2 + (P[j + 2] - root[2]) ** 2; let b = best.get(g); if (!b) best.set(g, b = { d: 1e18, at: 0, c: [0, 0, 0], k: 0 }); if (d < b.d) { b.d = d; b.at = n0 + i } b.c[0] += P[j]; b.c[1] += P[j + 1]; b.c[2] += P[j + 2]; b.k++ }
  for (const b of best.values()) { const j = b.at * 3; b.p = [P[j], P[j + 1], P[j + 2]]; b.ax = norm(sub(mul(b.c, 1 / b.k), b.p)) }
  for (let i = 0; i < n; i++) { const b = best.get(find(i)), j = (n0 + i) * 7; if (R[j + 6] === 0) continue; R[j] = b.p[0]; R[j + 1] = b.p[1]; R[j + 2] = b.p[2]; R[j + 3] = b.ax[0]; R[j + 4] = b.ax[1]; R[j + 5] = b.ax[2] }
}

/** Room for an organ of radius R round c: no other limb passes through it (its own limb may, near its foot). Keeps big organs off the wood they would slide through. */
function roomy(K, c, R, own, foot) {
  for (const e of K.grid.near(c[0], c[1], c[2], R + K.H * 0.06)) {
    const n = e.data, ab = sub(n.b, n.a), t = clamp(((c[0] - n.a[0]) * ab[0] + (c[1] - n.a[1]) * ab[1] + (c[2] - n.a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)), q = mad(n.a, ab, t)
    if (n.l === own && dist(q, foot) < R * 1.3) continue
    if (dist(q, c) - n.r < R * 0.6) return false
  }
  return true
}
/** Shoots: a twig and a few leaves each, standing in for the many; a share given to the species' marks and to what replaces leaves.
 *  Decided first and drawn after, so the leaves round a big organ can make room for it. */
function leaves(K) {
  const { ctx, m, T, sp, S, A, H, C } = K, g = ctx.g, rng = ctx.fork('leaves3').rng, draw = ctx.fork('leafdraw').rng, scale = H / 10, pal = ctx.pal
  const [own, width] = SHAPES[sp.shape] ?? ['simple', 1], type = LEAF_TYPES[pick(LEAF_TYPES.length, g.leafType ?? LEAF_TYPES.indexOf(own))]
  const alien = LEAF_ALIENS[pick(LEAF_ALIENS.length, g.leafAlien)], amount = clamp(A * (0.5 + (g.leafAmount ?? 0.5)) * 1.1)
  const [s0, s1, most] = S.leaf?.swap ?? [0.2, 0.9, 0.75], swap = S.leaf ? smooth(s0, s1, A) * most : 0
  // Shoot marks are sized against the whole tree (k.size of its height), so they stay a texture; only the big ones need clear air.
  const shootMarks = (S.marks ?? []).filter(k => k.at === 'shoot').map(k => ({ ...k, p: typeof k.share === 'function' ? k.share(A, K) : k.share ?? 0.12, left: ctx.count(k.most ?? 70), k: H * (k.size ?? 0.015) * (1 + (k.grow ?? 0.8) * A) }))
  const leafScale = (g.leafScale ?? 1) * (g.coverLength ?? 1), tipSize = g.tipSize ?? 1, twig = blend(C.young, pal.stemAt(0.8), 0.3 + 0.6 * A)
  const trim = clamp(300 / Math.max(1, T.sprays.length * 4 + T.blades.length), 0.1, 1)
  const per = Math.max(1, Math.min(4, Math.round(ctx.count(4) * clamp(40 / (COST[type] ?? 40), 0.4, 1.2)))), fill = 17 * (sp.density ?? 1) * T.boost / per, grow = Math.min(3.2, Math.sqrt(fill) * 0.6) * leafScale
  const opts = (phase, extra) => ({ type, alien, amount, width, extra: trim, colour: (v, x) => C.leaf(clamp(0.15 + v * 0.55 + Math.abs(x) * 0.2 + extra.tone)), phase, glow: 0.55 + 0.55 * A, ...extra })
  const placed = K.placed = K.ends.map(q => ({ p: q.c, s: q.reach * 0.5, clear: true })), plans = []
  for (const s of T.sprays) {
    const o = s.at.p, L = s.len, dir = norm(s.step), r = rng.next(), thin = rng.next(), sw0 = rng.next(), unit = Math.min(Math.max(L, H * 0.02), H * 0.05) * tipSize
    let left = r, plan = null
    for (const k of shootMarks) {
      if (left < k.p) {
        const sz = k.k * tipSize * (0.85 + 0.3 * r), d = aim(dir, k.dir, k.lift), R = sz * (k.span ?? 1.5) * 0.5, c = mad(o, d, R), clear = k.swap !== false
        const big = R >= H * 0.06 // small organs may crowd; big ones need clear air
        if (k.left > 0 && !placed.some(q => dist(q.p, c) < (q.s + R) * (k.gap ?? (big ? 0.9 : 0.55))) && (!big || roomy(K, c, R, s.at.limb, o))) { k.left--; placed.push({ p: c, s: R, clear }); plan = { s, k, f: frame(o, d, dir), sz, r, keep: !clear } }
        break
      }
      left -= k.p
    }
    if (!plan && thin < (S.thin ?? 0.6) * smooth(0.3, 1, A)) continue // further gone, the crown opens: fewer leaves, the organs carry it
    plans.push(plan ?? (S.leaf && sw0 < swap ? { s, swap: true, f: frame(o, aim(dir, S.leaf.dir, S.leaf.up ?? 0.5), dir), sz: Math.min(unit * (S.leaf.size ?? 0.6), H * (S.leaf.most ?? 0.032)), r } : { s }))
  }
  for (const q of plans) {
    const { s } = q, o = s.at.p, L = s.len, dir = norm(s.step)
    if (q.k) { call(K, q.k.fn, q.f, q.sz, s.at, q.r); if (!q.keep) continue }
    else if (placed.some(pl => pl.clear && dist(pl.p, o) < pl.s * 1.15)) continue // room round the organs
    else if (q.swap) { call(K, S.leaf.fn, q.f, q.sz, s.at, q.r); continue }
    // The twig arches out and falls as far as the species lets it; each leaf grows from its own point on it.
    const out = [s.step[0], 0, s.step[2]], mid = add(mad(o, out, 0.55), [0, Math.max(0, s.step[1]) * 0.5 + L * 0.08, 0]), e = mad(o, s.step, 1); e[1] = Math.max(e[1], H * 0.03)
    const bez = t => add(add(mul(o, (1 - t) ** 2), mul(mid, 2 * t * (1 - t))), mul(e, t * t)), w = Math.max(H * 0.0008, Math.min(L * 0.012, H * 0.0028)), f0 = s.at.flex, f1 = Math.min(1, f0 + L / T.length)
    const twigNodes = [0, 0.25, 0.5, 0.75, 1].map(t => ({ p: bez(t), r: w * (1 - t * 0.6), flex: mix(f0, f1, t), phase: s.at.phase, t: mix(f0, f1, t) }))
    twigNodes.unshift({ ...twigNodes[0], p: mad(o, dir, -w * 1.5), r: w * 0.04 }) // closed at its foot, inside the limb
    m.skin(0.3, 0.4); limbTube(ctx, m, { nodes: twigNodes, dir }, { sides: 3, dense: 1, cap: 'point', color: () => twig })
    const ph0 = draw.next() * TAU, n = s.tuft ? per + 2 : per
    for (let i = 0; i < n; i++) {
      const t = 0.3 + 0.7 * (i + 0.5) / n, p = bez(t), a = (sp.conifer || type === 'needle' ? i * 2.39996 : i * Math.PI) + ph0 + (draw.next() - 0.5) * 0.4, tan = norm(sub(bez(Math.min(1, t + 0.05)), bez(t - 0.05)))
      const ax = norm(add([Math.cos(a), (draw.next() * 2 - 1) * 0.74 + 0.39 - T.plan.droop, Math.sin(a)], mul(tan, sp.weep ? 1.15 : 0.47)))
      const size = Math.min(sp.leaf * scale * grow, H * 0.03) * (0.85 + 0.3 * draw.next())
      m.bind(mix(f0, f1, t), s.at.phase); kinLeaf(ctx, m, frame(p, ax, [-Math.sin(a), 0, Math.cos(a)]), size, opts(s.at.phase + i * 0.17, { sway: size * 0.2, tone: (draw.next() - 0.5) * 0.15 }))
    }
  }
  // Leaves with their own direction: pinnae, swords, fans. Every so often one is the species' blade mark or what replaces leaves.
  const bladeMark = (S.marks ?? []).find(k => k.at === 'blade'), every = swap ? Math.max(4, Math.round(12 / swap)) : 0, markEvery = bladeMark ? Math.max(3, Math.round(1 / (typeof bladeMark.share === 'function' ? bladeMark.share(A, K) : bladeMark.share ?? 0.1))) : 0
  T.blades.forEach((b, i) => {
    const btype = b.kind === 'frond' ? 'frond' : b.kind === 'fan' ? 'fan' : b.kind === 'paddle' ? 'simple' : type === own ? 'blade' : type
    m.bind(b.at.flex, b.at.phase)
    if (markEvery && i % markEvery === 1 && !b.dry) return call(K, bladeMark.fn, frame(b.at.p, norm(add(b.dir, [0, bladeMark.lift ?? 0.3, 0])), b.side), b.size * (bladeMark.size ?? 0.4), b.at, (i * 0.618) % 1)
    if (every && i % every === 0 && !b.dry && S.leaf) return call(K, S.leaf.fn, frame(b.at.p, norm(add(b.dir, [0, S.leaf.up ?? 0.3, 0])), b.side), b.size * (S.leaf.size ?? 0.6) * 0.6, b.at, (i * 0.618) % 1)
    const n0 = m.n
    kinLeaf(ctx, m, frame(b.at.p, b.dir, b.side), b.size * (b.kind === 'fan' || b.kind === 'paddle' ? 1 : leafScale), {
      ...opts(b.at.phase + (i * 0.37) % 1, { pivot: b.at.p, axis: b.dir, sway: b.size * 0.22, tone: (b.u ?? 0.5) * 0.15 - 0.05 }), type: btype, width: (b.width ?? 1) * (btype === 'blade' ? width : 1), dry: b.dry,
    })
    // A blade held stiff on its midrib, like a stem: it sways but does not squeeze, so blades that cross in a rosette or frond stay crossed.
    for (let v = n0, P = m.posA, R = m.rootA; v < m.n; v++) { const j = v * 3, k = v * 7, h = (P[j] - b.at.p[0]) * b.dir[0] + (P[j + 1] - b.at.p[1]) * b.dir[1] + (P[j + 2] - b.at.p[2]) * b.dir[2]; for (let c = 0; c < 3; c++) { R[k + c] = b.at.p[c] + b.dir[c] * h; R[k + 3 + c] = b.dir[c] } R[k + 6] = 0 }
  })
}

/** Things that hang under the limbs on a thread: the organ shares the thread's pivot and runs on from where it ends. */
function hangs(K, mk) {
  const { ctx, m, T, A, H } = K, rng = ctx.fork('hang3').rng, share = typeof mk.share === 'function' ? mk.share(A, K) : mk.share ?? 0.5
  for (const s of T.hangs) {
    if (s.aerial || s.crozier || rng.next() > share) continue
    const o = s.at.p, drop = Math.min(H * (mk.drop ?? 0.03) * (0.6 + 0.8 * rng.next()) * (1 + 0.6 * A), (o[1] - H * 0.06) * 0.7)
    if (drop < H * 0.004) continue
    const size = H * (mk.size ?? 0.03) * (ctx.g.tipSize ?? 1), r = rng.next(), down = [0, -1, 0], w = Math.max(H * 0.0012, size * 0.04), ph = s.at.phase + r
    if (!roomy(K, add(o, [0, -(drop + size * 0.5), 0]), drop * 0.5 + size * 0.6, s.at.limb, o)) continue // hang only into free air
    m.bind(s.at.flex, s.at.phase); m.at(); m.anchor(o, down)
    const pts = Array.from({ length: 5 }, (_, i) => add(o, [Math.sin(i * 1.7 + r * 9) * drop * 0.04 * Math.sin(i / 4 * Math.PI), -drop * i / 4, 0]))
    tube(m, pts, { sides: 3, radius: t => w * (1 - t * 0.4), cap: 'point', keepRoot: true, paint: t => m.flex(drop + size * 0.3, t * 0.6, ph).skin(0.4, 0.4).ink(ctx.pal.threadAt(t * 0.5)).glow(ctx.pal.glow, 0.15 * A * t * ctx.lit) })
    const mark = [m.n, m.solid.length, m.veil.length, m.clear.length]
    mk.fn(ctx, m, frame(pts[4], down, [Math.cos(r * TAU), 0, Math.sin(r * TAU)]), size, { pivot: o, axis: down, sway: drop + size * 0.3, along0: 0.6, phase: ph, tone: r, A, K })
    m.at(); feet(m, mark, o)
  }
}

/** Where organs sit on the ends of limbs: the highest first, as many as the dial asks, none crowding another. */
function ends(K, mk) {
  const { ctx, m, T, A, H } = K, rng = ctx.fork('ends3').rng, [lo, hi] = mk.n ?? [2, 10], want = Math.round(ctx.count(mix(lo, hi, typeof mk.rise === 'number' ? A ** mk.rise : A)))
  const depth = mk.depth ?? 2, pool = T.limbs.filter(l => !l.kind && l.depth >= 1 && l.depth <= depth && l.nodes.length > 2).sort((a, b) => b.nodes[b.nodes.length - 1].p[1] - a.nodes[a.nodes.length - 1].p[1])
  const n = Math.min(want, pool.length), out = [], span = mk.span ?? 1.5, mine = K.ends ?? []
  for (let i = 0; i < n; i++) {
    // Organs face out of the crown, into the free air round it.
    const l = pool[Math.floor(i * pool.length / n)], e = l.nodes[l.nodes.length - 1], r = rng.next(), rad = Math.hypot(e.p[0], e.p[2]) > H * 0.02 ? norm([e.p[0], 0, e.p[2]]) : l.dir, out0 = add(mul(rad, 0.8), mul(l.dir, 0.6))
    const d = mk.dir === 'down' ? norm(add(out0, [0, -1.6, 0])) : mk.dir === 'out' ? norm(add(out0, [0, 0.4, 0])) : norm(add(out0, [0, 1.3, 0]))
    const big = Array.isArray(mk.size) ? mix(mk.size[0], mk.size[1], A) : mk.size ?? 0.035, size = H * big * (ctx.g.tipSize ?? 1) * (0.8 + 0.4 * r) * (i < n * 0.35 ? 1.15 : 0.9), c = mad(e.p, d, size * span * 0.5)
    if ([...mine, ...out].some(q => dist(q.c, c) < (q.size * q.span + size * span) * 0.55) || !roomy(K, c, size * span * 0.5, l, e.p)) continue
    out.push({ mk, e, d, size, r, c, span, reach: size * span })
  }
  return out
}

// ---------- The kit organs are drawn with. Everything below works in the part's own units, after begin(). ----------

/** Start a part: its own frame and scale, and the pivot it swings and opens from. */
export const begin = (m, f, size, o = {}) => { m.at(f, size); m.anchor(o.pivot ?? f.o, o.axis ?? f.y) }
/** The part's own swing at `along` 0 (root) .. 1 (far end), on top of where it starts on a longer part. */
export const sw = (m, o, size, along) => m.flex((o.sway ?? size * 0.3) / size, (o.along0 ?? 0) + (1 - (o.along0 ?? 0)) * clamp(along), o.phase ?? 0)
/** A sub-frame inside the part, as local origin and axis: a petal, a trumpet, a pod on a cluster. */
export const local = (o, y, hint) => frame(o, y, hint)
export const L = (f, p) => add(f.o, add(add(mul(f.x, p[0]), mul(f.y, p[1])), mul(f.z, p[2])))

/** A turned body about the axis of sub-frame f. prof(v) -> [r, y], start and end at r 0 to close it. paint(v, u, p). */
export function lathe(ctx, m, f, nu, nv, prof, paint, { section, glass = false, thin = false, twist = 0 } = {}) {
  const U = ctx.k(nu, 5), V = ctx.k(nv, 4), P = Array.from({ length: V + 1 }, (_, j) => prof(j / V))
  surface(m, U, V, (u, v) => { const [r, y] = P[Math.round(v * V)], a = u * TAU + twist * v, k = r * (section ? section(a, v) : 1); return L(f, [Math.cos(a) * k, y, Math.sin(a) * k]) }, { loop: true, glass, thin, paint: (u, v, p) => paint(v, u, p) })
}
/** The part's own axis as a sub-frame. */
export const AXIS = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
/** Points of a soft arm from p along d: curling about `side` by `curl` turns, falling by `droop`, wandering by `wob`. */
export function arc(p, d, len, { n = 8, curl = 0, side, droop = 0, wob = 0, seed = 0, lift = 0 } = {}) {
  let e = norm(d), q = p; const ax = side ?? perp(e), pts = [p]
  for (let i = 1; i <= n; i++) { const t = i / n; e = norm(add(rotate(e, ax, curl * TAU / n * (0.3 + 1.4 * t)), [Math.sin(seed + t * 6.1) * wob / n, (lift - droop) / n, Math.cos(seed * 1.7 + t * 4.3) * wob / n])); q = mad(q, e, len / n); pts.push(q) }
  return pts
}
/** A tapering arm along local points, closed at its root, swelling into a lit bead at its end unless bead is 0. One piece, so the bead never slides off. */
export function arm3(ctx, m, o, size, pts, w, { a0 = 0, a1 = 1, ink, glow = 1, bead = 1.9, sides = 5, skin = [0.65, 0.6], tipInk, beads = 0 } = {}) {
  const pal = ctx.pal, tip = bead ? 0.9 : 2, k = bead ? Math.max(0.04, w * bead / Math.max(1e-6, pathLength(pts))) : 0
  pts = [mad(pts[0], norm(sub(pts[1], pts[0])), -w * 0.5), ...pts] // closed at its root
  tube(m, pts, { sides: ctx.sides(sides), cap: 'round', radius: t => t ? w * (1.15 - t * 0.8) + (bead ? w * bead * Math.exp(-(((t - 1 + k) / k) ** 2)) : 0) + (beads ? w * 1.4 * Math.max(0, Math.sin(t * beads * Math.PI)) ** 8 * smooth(0.15, 0.3, t) : 0) : 0, paint: t => {
    sw(m, o, size, mix(a0, a1, t)); const end = bead ? smooth(1 - 2.2 * k, 1 - k, t) : 0, b = beads ? Math.max(0, Math.sin(t * beads * Math.PI)) ** 8 : 0
    m.skin(mix(skin[0], 0.8, end), mix(skin[1], 0.9, end)).ink(end > 0.5 ? tipInk ?? pal.tip : ink ? ink(t) : pal.threadAt(t)).glow(end > 0.5 || b > 0.5 ? pal.glow2 : pal.glow, Math.max(end * 0.9, b * 0.7, 0.04 + 0.4 * t ** 3) * glow * ctx.lit)
  } })
}
const pathLength = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); return s }
/** A petal from the axis of sub-frame f at angle a: half-width w(v), radius out r(v), height y(v); cup bends it across, ruffle waves its edge. */
export function petal(ctx, m, f, a, { r, y, w, cup = 0, ruffle = 0, waves = 4, nu = 3, nv = 6, tilt = 0 }, paint) {
  const c = Math.cos(a), s = Math.sin(a)
  surface(m, ctx.k(nu, 2), ctx.k(nv, 3), (u, v) => { const x = u * 2 - 1, W = w(v), R = r(v) - cup * x * x * W * 0.5 * Math.cos(tilt), Y = y(v) + cup * x * x * W + ruffle * Math.sin(v * waves * TAU + x * 2) * Math.abs(x) ** 1.5 * v; return L(f, [c * R - s * x * W, Y, s * R + c * x * W]) }, { thin: true, paint: (u, v, p) => paint(u, v, p) })
}
/** A stalk or thread along local points, closed at both ends. w(t) its radius. */
export function rod(ctx, m, pts, w, paint, { sides = 4, cap = 'round' } = {}) {
  const start = mad(pts[0], norm(sub(pts[1], pts[0])), -w(0) * 0.6)
  tube(m, [start, ...pts], { sides: ctx.sides(sides), cap, radius: t => t ? w(t) : 0, paint })
}
/** Turned profiles closed at their foot, so nothing sitting on a part leaves a ring open. */
const shut = p => [[0, p[0][1] - 0.04], ...p]
export const SHUT = { nub: shut(PROFILES.nub), bead: shut(PROFILES.bead), spine: shut(PROFILES.spine), drop: shut(PROFILES.drop), club: shut(PROFILES.club), crystal: shut(PROFILES.crystal), ball: PROFILES.ball }
/** Small turned things (nubs, beads, spines) at local points p along local directions d. */
export function studs(ctx, m, list, prof, paint, sides = 5) { list.forEach((q, i) => turned(m, q.p, q.d, q.s, prof, { sides: ctx.sides(sides), paint: v => paint(v, i, q) })) }

/** Earth colour drifting to a palette colour by the dial. */
export const toward = (earth, palC, A, from = 0.15, span = 0.75) => blend(earth, palC, from + span * A)
export { hex, blend, ramp }
