// Team kin2's toolkit. A kin family here is the shared engine's Earth tree (src/kin/) plus an anatomy of its own:
// kin2(species, { build, morph }) regrows the very skeleton the engine grows, so what the family adds sits on the same limbs,
// and morph(rng, genes) picks a body plan per seed (clumps, props, weeping, tiers) by laying overrides on the species.
import { FAMILIES } from '../families/registry.js'
import { add, clamp, cross, frame, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { blend, hex, ramp } from '../core/color.js'
import { surface, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { kinLeaf, LEAF_ALIENS, LEAF_TYPES } from './kin-leaves.js'
import { buildKin, defineKin, SHAPES } from '../kin/build.js'
import { SPECIES } from '../kin/species.js'
import { growTree, plan } from '../kin/tree.js'
import { barkTree, BARKS } from '../kin/bark.js'

/** Grow the skeleton exactly as buildKin does (same plan, same forks of the seed), so both see one tree. */
export function tree(ctx, sp, A) {
  const g = ctx.g, H = ctx.height
  const p = plan(sp, { height: H, girth: g.girth, spread: g.spread, droop: g.droop, lean: g.lean, flare: (g.flare ?? sp.flare / 1.3) * 1.3, branches: (g.arms ?? 7) / 7, forks: (g.tiers ?? 2) / 2, wander: (g.wander ?? 0.4) / 0.4, density: g.coverDensity ?? 1, alien: A, coil: g.kinCoil ?? 0.5, yaw: ctx.fork('yaw').rng.range(0, TAU) })
  return growTree(ctx.fork('tree').rng, p, { sprays: ctx.count(300), blades: ctx.count(1700), limbs: ctx.count(600) })
}

/**
 * A species as a family of team kin2. o: defineKin's { name, about, nouns, genes, height, habitat } plus
 * build(ctx, mesh, k) with k = { T skeleton, A alien 0..1, sp species as morphed, look, H, rng, earth() the engine's tree,
 * wood(skip) bark only, leaves(opts) leaves only }, and morph(rng, genes) -> { sp: overrides, g: gene overrides, ... }.
 */
export function kin2(species, { build, morph, genes, ...extra }) {
  // defineKin lets extra.genes replace its whole gene table, so the family's own genes are laid over the stored table here instead.
  // Eye-spots are left out of the leaf dial: no eyes on these trees.
  const f = defineKin(species, extra), fam = FAMILIES.get(f.id), sp0 = SPECIES[species]
  fam.genes = { ...fam.genes, leafAlien: [0, 6.99], ...genes }
  fam.build = (ctx, m) => {
    const look = morph ? ctx.once('look', r => morph(r, ctx.g)) : {}, sp = { ...sp0, ...look.sp }
    // The engine's lattice bark divides by the closed point at a leader's foot (radius 0), so clumped trees take ribs instead.
    const fix = sp.clump && Math.floor(ctx.g.kinBark ?? 0) === 1 ? { kinBark: 2.5 } : null
    const c = look.g || fix ? { ...ctx, g: { ...ctx.g, ...look.g, ...fix } } : ctx, A = clamp(c.g.alien ?? 0)
    const T = tree(c, sp, A); drawn(c, T, A)
    const k = { T, A, sp, look, H: ctx.height, rng: ctx.fork('kin2').rng, earth: () => buildKin(c, m, sp), wood: skip => wood(c, m, T, sp, A, skip), leaves: o => leaves(c, m, T, sp, A, o) }
    build(c, m, k)
    m.at().flex(0).glow()
  }
  return fam
}

/**
 * Another, smaller tree of the same species standing at `off`: a clone from a shared root, or a sprout. It has its own seed and
 * a share of the leaf budget. o: { height metres, off [x, 0, z], key, budget 0..1 }.
 */
export function clone(ctx, m, sp, A, { height, off, key = 'clone', budget = 0.35 }) {
  const c = { ...ctx, height, count: n => ctx.count(n * budget), fork: l => ctx.fork(key + l) }, T = tree(c, sp, A), move = q => { q.p = add(q.p, off) }
  for (const l of T.limbs) for (const n of l.nodes) move(n)
  for (const list of [T.sprays, T.blades, T.hangs]) for (const s of list) move(s.at)
  drawn(c, T, A); wood(c, m, T, sp, A); leaves(c, m, T, sp, A)
  return T
}

/** Every limb in bark, as the engine draws it, leaving out those skip(limb) names. */
export function wood(ctx, m, T, sp, A, skip) { barkTree(ctx, m, skip ? { ...T, limbs: T.limbs.filter(l => !skip(l)) } : T, { sp, alien: A, bark: clamp(Math.floor(ctx.g.kinBark ?? 0), 0, BARKS.length - 1) }) }

/**
 * Where along each limb the engine puts the rings of its bark (src/kin/bark.js samples them so), kept as limb.ts. The bark is
 * straight between rings, so on a thin twig with three rings what grows from it must sit on those chords, not on the curve.
 */
export function drawn(ctx, T, A) {
  const H = ctx.height, many = T.limbs.length > 420
  for (const l of T.limbs) {
    const big = l.depth === 0 || l.leader, R0 = l.nodes[0].r, tiny = R0 < H * 0.0035, soft = l.kind === 'rachis' || l.kind === 'petiole'
    let sides, dense
    if (soft) { sides = 6; dense = 0.8 } else if (l.kind === 'scaly') { sides = l.depth === 1 ? 10 : many ? 3 : 5; dense = l.depth === 1 ? 2 : many ? 0.6 : 1.4 }
    else { sides = big ? 22 : l.kind === 'root' ? 9 : l.depth === 1 ? (R0 > H * 0.01 ? 12 : 8) : tiny || many ? 3 : 5; dense = (big ? 1.4 : l.depth >= 2 ? (tiny || many ? 0.7 : 1) : 1.1) * (l.depth === 1 ? 1 + 1.2 * smooth(0.3, 1, A) : 1) }
    const n = Math.max(sides <= 3 && !l.kids ? 2 : 4, Math.round((l.nodes.length - 1) * dense * ctx.fine)), kids = (l.kids ?? []).filter(t => t > 0.004 && t < 0.996)
    l.ts = [...Array.from({ length: n + 1 }, (_, k) => k / n).filter(t => !kids.some(c => Math.abs(c - t) < 0.3 / n)), ...kids].sort((a, b) => a - b)
  }
}

/** A point at fraction t along a limb, on its bark's axis as drawn (see drawn()): { p, r, flex, phase, t, dir, limb, u }. */
export function pt(l, t) {
  t = clamp(t)
  if (l.ts) { const ts = l.ts; let i = 0; while (i < ts.length - 2 && ts[i + 1] < t) i++; const a = onCurve(l, ts[i]), b = onCurve(l, ts[i + 1]), u = clamp((t - ts[i]) / (ts[i + 1] - ts[i] || 1)); return { p: add(mul(a.p, 1 - u), mul(b.p, u)), r: mix(a.r, b.r, u), flex: mix(a.flex, b.flex, u), phase: mix(a.phase, b.phase, u), t: mix(a.t, b.t, u), dir: norm(sub(b.p, a.p)), limb: l, u: t } }
  return onCurve(l, t)
}
/** A point at fraction t along a limb's Catmull-Rom curve through its nodes. */
function onCurve(l, t) {
  const n = l.nodes, x = clamp(t) * (n.length - 1), i = Math.min(n.length - 2, Math.floor(x)), u = x - i, a = n[Math.max(0, i - 1)].p, b = n[i], c = n[i + 1], d = n[Math.min(n.length - 1, i + 2)].p
  const p = [0, 1, 2].map(j => 0.5 * (2 * b.p[j] + (c.p[j] - a[j]) * u + (2 * a[j] - 5 * b.p[j] + 4 * c.p[j] - d[j]) * u * u + (3 * b.p[j] - a[j] - 3 * c.p[j] + d[j]) * u * u * u))
  return { p, r: mix(b.r, c.r, u), flex: mix(b.flex ?? 0, c.flex ?? 0, u), phase: mix(b.phase, c.phase, u), t: mix(b.t ?? 0, c.t ?? 0, u), dir: norm(sub(c.p, b.p)), limb: l, u: clamp(t) }
}
/** Unit vector out of the bark at angle a round a limb point. */
export const around = (q, a) => { const x = perp(q.dir), z = cross(q.dir, x); return norm(add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))) }
/** Limbs of the crown (no roots, rachises or stalks), deepest first or by depth. */
export const boughs = (T, depth) => T.limbs.filter(l => !l.kind && (depth === undefined || l.depth === depth))

/** The species' leaf colours drifting to the palette as the tree turns alien. */
export function leafTone(ctx, sp, A) {
  const pal = ctx.pal, k = 0.25 + 0.7 * A, leaf = hex(sp.colours[0]), tip = hex(sp.colours[1])
  return ramp([blend(leaf.map(x => x * 0.6), pal.stem, k), blend(leaf, pal.top, k), blend(blend(leaf, tip, 0.5), pal.disc, k), blend(tip, pal.rim, k)])
}
/** The species' flower or fruit colour, drifting to a palette colour. */
export const tint = (ctx, sp, A, i = 1, to = ctx.pal.disc) => blend(hex(sp.colours[i]), to, 0.15 + 0.7 * A)

/**
 * Leaves on every shoot and every single blade of T, for families that draw their own wood. swap(spray, i) and blade(b, i) may draw
 * something else there and return true. o: { per leaves a shoot, size, type, width }.
 */
export function leaves(ctx, m, T, sp, A, { swap, blade, per = 3, size = 1, type, width } = {}) {
  const g = ctx.g, H = ctx.height, rng = ctx.fork('k2leaf').rng, tone = leafTone(ctx, sp, A), [own, w0] = SHAPES[sp.shape] ?? ['simple', 1]
  const kind = type ?? LEAF_TYPES[clamp(Math.floor(g.leafType ?? LEAF_TYPES.indexOf(own)), 0, LEAF_TYPES.length - 1)], alien = LEAF_ALIENS[clamp(Math.floor(g.leafAlien ?? 0), 0, LEAF_ALIENS.length - 1)], amount = clamp(A * (0.5 + (g.leafAmount ?? 0.5)) * 1.1)
  const twig = blend(hex(sp.colours[3]), ctx.pal.stemAt(0.8), 0.3 + 0.6 * A), n = ctx.count(per), scale = (g.leafScale ?? 1) * (g.coverLength ?? 1) * size, trim = clamp(300 / Math.max(1, T.sprays.length * n + T.blades.length), 0.1, 1)
  const grow = Math.min(3.2, Math.sqrt(17 * (sp.density ?? 1) * T.boost / n) * 0.6) * scale
  const opts = (phase, sway, extra = {}) => ({ type: kind, alien, amount, width: width ?? w0, extra: trim, colour: (v, x) => tone(clamp(0.15 + v * 0.55 + Math.abs(x) * 0.2 + (extra.tone ?? 0))), sway, phase, glow: 0.55 + 0.55 * A, ...extra })
  T.sprays.forEach((s, i) => {
    if (swap?.(s, i)) return
    const o = s.at.p, L = s.len, e = mad(o, s.step, 1); e[1] = Math.max(e[1], H * 0.03)
    const mid = add(mad(o, [s.step[0], 0, s.step[2]], 0.55), [0, Math.max(0, s.step[1]) * 0.5 + L * 0.08, 0]), bez = t => add(add(mul(o, (1 - t) ** 2), mul(mid, 2 * t * (1 - t))), mul(e, t * t)), f0 = s.at.flex, f1 = Math.min(1, f0 + L / T.length), w = Math.max(H * 8e-4, Math.min(L * 0.012, H * 0.0028))
    m.skin(0.3, 0.4); limbTube(ctx, m, { nodes: [0, 0.33, 0.66, 1].map(t => ({ p: bez(t), r: w * (1 - t * 0.6), flex: mix(f0, f1, t), phase: s.at.phase, t: mix(f0, f1, t) })), dir: norm(s.step) }, { sides: 3, dense: 1, cap: 'point', color: () => twig })
    const ph = rng.next() * TAU
    for (let j = 0; j < n; j++) {
      const t = 0.3 + 0.7 * (j + 0.5) / n, q = bez(t), a = j * 2.39996 + ph, tan = norm(sub(bez(Math.min(1, t + 0.05)), bez(t - 0.05))), ax = norm(add([Math.cos(a), (rng.next() * 2 - 1) * 0.74 + 0.39 - T.plan.droop, Math.sin(a)], mul(tan, sp.weep ? 1.15 : 0.47)))
      const L2 = Math.min(sp.leaf * H / 10 * grow, H * (kind === 'needle' ? 0.05 : 0.034)) * (0.85 + 0.3 * rng.next())
      m.bind(mix(f0, f1, t), s.at.phase); kinLeaf(ctx, m, frame(q, ax, [-Math.sin(a), 0, Math.cos(a)]), L2, opts(s.at.phase + j * 0.17, L2 * 0.3, { tone: (rng.next() - 0.5) * 0.15 }))
    }
  })
  T.blades.forEach((b, i) => {
    m.bind(b.at.flex, b.at.phase); if (blade?.(b, i)) return
    const t = b.kind === 'frond' ? 'frond' : b.kind === 'fan' ? 'fan' : b.kind === 'paddle' ? 'simple' : kind === own ? 'blade' : kind, big = b.kind === 'fan' || b.kind === 'paddle'
    kinLeaf(ctx, m, frame(b.at.p, b.dir, b.side), b.size * (big ? 1 : scale), { ...opts(b.at.phase + (i * 0.37) % 1, b.size * (big ? 0.12 : 0.22), { pivot: b.at.p, axis: b.dir, tone: (b.u ?? 0.5) * 0.15 - 0.05 }), type: t, width: (b.width ?? 1) * (b.kind === 'paddle' ? 0.6 : t === 'blade' ? w0 : 1), dry: b.dry, cup: b.kind === 'fan' ? 0.05 : undefined })
  })
}

/**
 * Something hanging from limb point q on a thread: the thread falls `drop` metres, then thing(end, down) draws what hangs.
 * The thread and its load swing as one from q (ride), so nothing slides off its stalk.
 */
export function hang(ctx, m, q, drop, thing, { w = ctx.height * 0.0016, phase = 0, sway = 0.35, wob = 0.03, ink, seed } = {}) {
  const pal = ctx.pal, n = ctx.k(6, 3), s = (seed ?? phase) * 9, pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return add(q.p, [Math.sin(t * 2.2 + s) * drop * wob * t, -drop * t, Math.cos(t * 1.7 + s) * drop * wob * t]) }), end = pts[n]
  let reach = drop
  m.bind(q.flex, q.phase)
  ride(m, p => { const k = clamp((q.p[1] - p[1]) / reach); return [reach * sway, k, q.phase + phase, q.p] }, () => {
    m.at(); m.anchor(q.p, [0, -1, 0]); m.held = true
    tube(m, pts, { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : w * (1 - t * 0.4), paint: t => m.skin(0.4, 0.4).ink(ink ? ink(t) : pal.threadAt(t * 0.6)).glow() })
    m.held = false; const r = thing(end, norm(sub(end, pts[n - 1]))); if (r) reach = drop + r
    m.held = false; m.at()
  })
  return end
}
/** A tube that hugs a limb like its bark does: every vertex breathes and sways with the limb point under it. path: [{ p, q }] q a limb point. */
export function hug(ctx, m, path, w, paint, { sides = 5, cap = 'point' } = {}) {
  m.at(); tube(m, path.map(s => s.p), { sides: ctx.sides(sides), keepRoot: true, cap, radius: typeof w === 'function' ? w : () => w, paint: (t, a, p) => { const s = path[Math.round(t * (path.length - 1))]; m.root(s.q.p, s.q.dir, false).bind(s.q.flex, s.q.phase).flex(0); paint(t, p, s, a) } })
}
/** A small part grown at limb point q, its pivot at q: fn() draws in world space. */
export function on(m, q, axis, fn) { m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, axis ?? q.dir); m.held = true; fn(); m.held = false; m.at() }

/** A thin stalk from a to b, closed at both ends, swinging `sway` metres at b. Draw inside on() so it shares a pivot. */
export function stalk(ctx, m, a, b, w, sway = 0, phase = 0) {
  const mid = add(mul(add(a, b), 0.5), [0, Math.hypot(b[0] - a[0], b[2] - a[2]) * 0.15, 0])
  tube(m, [a, mid, b], { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : w * (1 - t * 0.4), paint: t => m.flex(sway, t, phase).skin(0.3, 0.4).ink(ctx.pal.stemAt(0.7 + t * 0.2)).glow() })
}

/** Radiating filaments round a point, each ending in a lit bead: wattle balls, pompoms, stamen brushes. o: { n, len, w, spread 0..1 (1 a full ball), up, ink, tipInk, glow, sway, phase, along0 } */
export function burst(ctx, m, c, R, o = {}) {
  const pal = ctx.pal, n = o.n ?? ctx.count(40), up = o.up ?? [0, 1, 0], x = perp(up), z = cross(up, x), spread = o.spread ?? 1, rng = ctx.rng
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * (1 + spread), s = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = norm(add(add(mul(x, Math.cos(a) * s), mul(z, Math.sin(a) * s)), mul(up, y))), l = R * (o.len ?? 1) * (0.75 + 0.35 * rng.next())
    const bend = o.curl ? mul(norm(add(up, [0, -1.5, 0])), o.curl * l) : [0, 0, 0], e = add(mad(c, d, l), bend), mid = mad(c, d, l * 0.55)
    tube(m, [mad(c, d, R * 0.05), mid, e], { sides: 3, cap: 'point', radius: t => (o.w ?? R * 0.03) * (t < 0.01 ? 0 : 1 - t * 0.6), paint: t => m.flex(R * (o.sway ?? 0.3), (o.along0 ?? 0) + (1 - (o.along0 ?? 0)) * t, (o.phase ?? 0) + i * 0.01).skin(0.6, 0.5).ink(o.ink ? o.ink(t) : pal.threadAt(t)).glow(pal.glow, t * 0.15 * ctx.lit) })
    m.flex(R * (o.sway ?? 0.3), 1, (o.phase ?? 0) + i * 0.01); turned(m, e, norm(sub(e, mid)), (o.w ?? R * 0.03) * (o.tip ?? 1.8), [[0, 0], [0.9, 0.4], [1, 1.1], [0, 1.9]], { sides: 4, paint: () => m.skin(0.7, 0.8).ink(o.tipInk ?? pal.tip).glow(pal.glow2, (o.glow ?? 0.7) * ctx.lit) })
  }
}
export { clamp, smooth }
