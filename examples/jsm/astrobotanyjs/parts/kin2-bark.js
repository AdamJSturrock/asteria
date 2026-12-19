// Team kin2: what grows on, out of and off the bark of a kin tree. Every piece starts inside the bark it grows from.
import { add, clamp, cross, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { blend, hex } from '../core/color.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { around, boughs, hug, pt } from './kin2.js'
import { orb } from './kin2-fruit.js'

/** Limbs worth dressing: trunk, leaders and main limbs thicker than `min` of the height, each with a weight by its bark area. */
export function bigLimbs(T, H, min = 0.01, deep = 1) {
  return boughs(T).filter(l => l.depth === 0 || l.leader || (l.depth <= deep && l.nodes[0].r > H * min)).map(l => ({ l, w: l.nodes[0].r * l.nodes[l.nodes.length - 1].len }))
}
/** Pick a limb point by bark area: { q, l }. */
export function barkPoint(rng, list, t0 = 0.06, t1 = 0.9) {
  let s = rng.next() * list.reduce((a, b) => a + b.w, 0), e = list[0]
  for (const x of list) if ((s -= x.w) <= 0) { e = x; break }
  const deep = e.l.depth > 0 && !e.l.leader, t = rng.range(t0, deep ? Math.min(t1, 0.75) : t1)
  return { q: pt(e.l, t), l: e.l, t }
}

/**
 * Plates of bark that lift off the limb like wings: flush and dull on an Earthly tree, lifted, clear and veined further gone.
 * Each hangs from its top edge on the bark, curved round the limb, and flutters from there.
 */
export function flakes(ctx, m, T, A, sp, { count = 80, lift = 1, size = 1, rng = ctx.rng } = {}) {
  const pal = ctx.pal, H = ctx.height, list = bigLimbs(T, H, 0.008), n = ctx.count(count), earth = blend(hex(sp.colours[2]), [0.16, 0.13, 0.09], 0.5), pale = hex(sp.colours[3]), go = smooth(0.1, 0.8, A)
  for (let i = 0; i < n; i++) {
    const { q } = barkPoint(rng, list, 0.04, 0.92), a = rng.range(0, TAU), out = around(q, a), tan = cross(q.dir, out), R = q.r, h = Math.min(R * rng.range(1.4, 2.8) * (1 + 0.6 * A), H * 0.08) * size, w = Math.min(R * rng.range(1.3, 2.3), R * 2.8) * size
    const ang = (0.04 + 1.25 * A * lift) * rng.range(0.45, 1), curl = rng.range(0.1, 0.5) * A, base = mad(q.p, out, R * 0.93), ph = rng.next(), seed = rng.range(0, 9), fresh = rng.next()
    // Bark, not leaf: every vertex is rooted on the limb's axis level with it, so it breathes with the wood instead of sliding on it.
    m.bind(q.flex, q.phase); m.at()
    surface(m, ctx.k(6, 4), ctx.k(5, 3), (u, v) => {
      const X = (u - 0.5) * 2, round = Math.sin(Math.PI * (0.08 + 0.86 * v)) ** 0.55, wing = (0.3 + 0.7 * v ** 0.6) * Math.sin(Math.PI * (0.04 + 0.92 * v)) ** 0.25, edge = mix(round, wing, go) * (1 + 0.18 * Math.sin(v * 7 + seed) * Math.abs(X)), x = X * w * 0.5 * edge, phi = x / R
      const y = v * h, px = Math.sin(phi) * R, pz = (Math.cos(phi) - 1) * R, ly = y * Math.cos(ang), lz = pz + y * Math.sin(ang) + curl * v * v * h - R * 0.3 * (1 - v) ** 4 // the hinge sinks into the bark, deep enough for ribbed grooves
      return add(add(mad(base, tan, px), mul(q.dir, -ly)), mul(out, lz))
    }, { thin: true, paint: (u, v) => {
      const X = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin(X * 6 + v * 2 + seed)) ** 14 * smooth(0.1, 0.4, v), rim = smooth(0.75, 0.98, Math.max(v, X))
      const c = blend(blend(earth, pale, fresh * 0.45 + v * 0.15), blend(pal.discAt(clamp(0.3 + X * 0.3)), pal.rim, 0.25 + 0.55 * v), go)
      m.root(mad(q.p, q.dir, -v * h * Math.cos(ang)), q.dir, false).flex(h * (0.04 + 0.3 * A), v, ph).skin(mix(0.15, 0.9, go), mix(0.25, 0.7, go)).ink(c, 0.6 + 0.4 * v).glow(pal.glow, (vein * 0.8 + rim * 0.45) * go * ctx.lit)
    } })
  }
  m.at()
}

/** Root a vertex at p on the axis of the limb under it, level with it, so bark growths breathe with the wood (stem, not part). */
export const barkRoot = (m, q, p) => { const d = sub(p, q.p), s = d[0] * q.dir[0] + d[1] * q.dir[1] + d[2] * q.dir[2]; return m.root(mad(q.p, q.dir, s), q.dir, false).bind(q.flex, q.phase) }

/**
 * Thorns along the limbs: short and straight on Earth, long hooked claws further gone, banded, lit at the point, each curling
 * towards the end of its limb. o: { count, length (of height), hook }.
 */
export function claws(ctx, m, T, A, sp, { count = 60, length = 0.012, hook = 1, rng = ctx.rng, depth = 2 } = {}) {
  const pal = ctx.pal, H = ctx.height, list = boughs(T).filter(l => l.depth >= 1 && l.depth <= depth).map(l => ({ l, w: l.nodes[l.nodes.length - 1].len - l.nodes[0].len })), n = ctx.count(count), bark = blend(hex(sp.colours[2]), pal.stemAt(0.7), 0.3 + 0.6 * A), go = smooth(0.15, 0.8, A)
  if (!list.length) return
  for (let i = 0; i < n; i++) {
    const { q } = barkPoint(rng, list, 0.1, 0.95), out = around(q, rng.range(0, TAU)), L = H * length * rng.range(0.6, 1.2) * (1 + 1.8 * A), turn = (0.2 + 1.9 * go * hook) * rng.range(0.7, 1.1), N = ctx.k(7, 4), ph = rng.next()
    // Starts closed at the limb's axis; bone, not leaf, so every vertex is rooted there like the bark round it.
    const pts = [q.p]; let p = mad(q.p, out, q.r * 0.5)
    for (let j = 0; j <= N; j++) { const t = j / N, a = turn * t * t; pts.push(p); p = mad(mad(p, out, Math.cos(a) * L / N), q.dir, Math.sin(a) * L / N) }
    m.at()
    tube(m, pts, { sides: ctx.sides(5), cap: 'point', keepRoot: true, radius: t => t < 1e-6 ? 0 : Math.max(q.r * 0.7 * (1 - t) ** 2, L * 0.1 * (1 - t) ** 0.85), paint: t => { const band = go * smooth(0.6, 1, Math.sin(t * 22 + ph * 9)); m.root(q.p, out, false).bind(q.flex, q.phase).flex(L * 0.15 * go, t, ph).skin(0.3, 0.6).ink(blend(blend(bark, [0.8, 0.76, 0.66], smooth(0.3, 0.9, t) * 0.6), pal.nubAt(0.2 + 0.8 * t), go * smooth(0.15, 0.5, t)).map(x => x * (1 - band * 0.5)), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.7, 1, t) * go * ctx.lit) } })
  }
  m.at()
}

/** Knobbed burls low on the trunk, rooted in the wood; further gone their pores glow. */
export function burls(ctx, m, T, A, sp, { count = 8, size = 1, rng = ctx.rng, t1 = 0.3 } = {}) {
  const pal = ctx.pal, H = ctx.height, trunks = T.leaders, bark = blend(hex(sp.colours[2]), pal.stemAt(0.3), 0.25 + 0.6 * A), seed = rng.range(0, 50)
  for (let i = 0; i < ctx.count(count); i++) {
    const l = trunks[i % trunks.length], q = pt(l, rng.range(0.02, t1) ** 1.3), out = around(q, rng.range(0, TAU)), R = q.r * rng.range(0.35, 0.7) * size, c = mad(q.p, out, q.r * 0.85), tan = cross(q.dir, out), s = rng.range(0, 9)
    m.at()
    surface(m, ctx.k(12, 7), ctx.k(8, 5), (u, v) => {
      const a = u * TAU, b = v * Math.PI, k = 1 + 0.25 * Math.sin(a * 5 + s) * Math.sin(b * 3 + s) + 0.12 * Math.sin(a * 11 + b * 7), d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]
      return add(c, add(add(mul(tan, d[0] * R * k), mul(q.dir, d[1] * R * 0.8 * k)), mul(out, (d[2] * 0.55 - 0.15) * R * k)))
    }, { loop: true, paint: (u, v, p) => { const pore = smooth(0.82, 1, Math.sin(u * 37 + seed) * Math.sin(v * 23 + seed)); barkRoot(m, q, p).flex(0).skin(0.2, 0.35).ink(bark.map(x => x * (0.75 + 0.35 * v) * (1 - pore * 0.5)), 0.6 + 0.4 * v).glow(pal.glow2, pore * smooth(0.2, 0.7, A) * 0.9 * ctx.lit) } })
  }
}

/** Strands that wind round a trunk like a braid, rooted in it; the seams between them glow like iron in a forge further gone. */
export function braid(ctx, m, l, A, sp, { n = 4, turns = 1.6, t1 = 0.92, ember } = {}) {
  const pal = ctx.pal, N = ctx.k(30, 12), qs = Array.from({ length: N + 1 }, (_, i) => pt(l, t1 * i / N)), fs = frames(qs.map(q => q.p)), bark = blend(hex(sp.colours[2]), pal.stemAt(0.25), 0.2 + 0.6 * A), hot = ember ?? pal.glow2
  for (let k = 0; k < n; k++) {
    const path = qs.map((q, i) => { const a = k / n * TAU + turns * TAU * i / N, f = fs[i], r = q.r * 0.82; return { p: add(q.p, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))), q } })
    hug(ctx, m, path, t => t < 1e-6 ? 0 : qs[Math.round(t * N)].r * (0.5 - 0.1 * t) * (1 + 0.08 * Math.sin(t * 40 + k)), (t, p, s, a) => m.skin(0.2, 0.45).ink(ctx.mark(bark.map(x => x * (0.75 + 0.3 * Math.abs(Math.cos(a)))), p, t), ctx.ground(p)).glow(hot, smooth(0.55, 0.95, Math.abs(Math.sin(a))) * (0.08 + 0.8 * smooth(0.2, 0.8, A)) * ctx.lit), { sides: 7 })
  }
}

/** Paired thorns at a node, rooted in the wood; further gone a hollow gall swells between them, lit through its holes. */
export function thornPair(ctx, m, q, out, L, A, { ink, gall = 1, phase = 0 } = {}) {
  const pal = ctx.pal, tan = cross(q.dir, out), white = ink ?? [0.85, 0.83, 0.76], go = smooth(0.15, 0.8, A)
  m.at(); m.root(q.p, out, false).bind(q.flex, q.phase).flex(0); m.held = true
  for (const s of [-1, 1]) { const d = norm(add(add(mul(out, 0.75), mul(tan, s * 0.62)), mul(q.dir, 0.25))); turned(m, mad(q.p, d, q.r * 0.6), d, L * 0.25, [[0, -0.2], [0.5, 0], [0.34, 1.2], [0.17, 2.6], [0, 4]], { sides: 5, paint: v => m.skin(0.4, 0.7, go * 0.4).ink(blend(white, pal.nubAt(0.4 + 0.6 * v), go * 0.6)).glow(pal.glow, v ** 3 * go * 0.8 * ctx.lit) }) }
  m.held = false
  const R = L * 0.22 * go * gall
  if (R > q.r * 0.3) { m.at(); m.root(q.p, out, false); orb(ctx, m, mad(q.p, out, q.r * 0.7 + R * 0.7), R, { ink: v => blend(white, pal.discAt(0.3 + v * 0.4), 0.5), pits: 0.9, glow: 0.2, seed: phase * 20, stretch: 1.15, up: out }) }
}

/** A living band that winds up a limb over dead wood, rooted in it, lit pulses running up it. */
export function strip(ctx, m, l, A, { turns = 0.8, a0 = 0, t1 = 0.95, ink, w = 0.32 } = {}) {
  const pal = ctx.pal, N = ctx.k(28, 10), qs = Array.from({ length: N + 1 }, (_, i) => pt(l, t1 * i / N)), fs = frames(qs.map(q => q.p)), live = ink ?? [0.42, 0.2, 0.1]
  const path = qs.map((q, i) => { const a = a0 + turns * TAU * i / N, f = fs[i], r = q.r * 0.92; return { p: add(q.p, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))), q } })
  hug(ctx, m, path, t => t < 1e-6 ? 0 : qs[Math.round(t * N)].r * w * (1 + 0.15 * Math.sin(t * 31)), (t, p, s, a) => m.flex(0, t, 0).skin(0.35, 0.6).ink(blend(live, pal.discAt(0.3 + 0.4 * t), 0.15 + 0.6 * A), 0.8).glow(pal.glow2, (0.12 + 0.75 * smooth(0.15, 0.7, A)) * smooth(0.2, 0.8, Math.abs(Math.cos(a))) * ctx.lit), { sides: 6 })
}

/** Knuckles on a root: swollen joints rooted in it, a lit band round each further gone, so a stilt reads as a jointed leg. */
export function knuckles(ctx, m, l, A, { every = 0.16, ink } = {}) {
  const pal = ctx.pal, bark = ink ?? pal.stemAt(0.3)
  for (let t = every * 0.6; t < 0.92; t += every) {
    const q = pt(l, t), R = q.r * 1.35, n = ctx.k(10, 6)
    m.at()
    turned(m, mad(q.p, q.dir, -R * 0.7), q.dir, R, [[0, -0.15], [0.6, 0], [0.9, 0.25], [1, 0.55], [0.9, 0.85], [0.6, 1.1], [0, 1.25]], { sides: ctx.sides(n), paint: v => { const band = smooth(0.35, 0.5, v) * smooth(0.75, 0.6, v); m.root(q.p, q.dir, false).bind(q.flex, q.phase).flex(0, t, 0).skin(0.3, 0.55).ink(blend(bark, pal.nubAt(0.5), band * 0.5 * A), 0.7).glow(pal.glow2, band * smooth(0.2, 0.7, A) * 0.9 * ctx.lit) } })
  }
}

/**
 * A strip of bark that peels off a trunk at fraction t of limb l: it lies on the bark for a third of its length, rooted there,
 * then comes away and hangs, twisting. L its length, w its width, metres.
 */
export function ribbon(ctx, m, l, t, L, w, A, { ink, phase = 0, a0 = 0, twist = 2 } = {}) {
  const pal = ctx.pal, N = ctx.k(16, 8), peel = 0.35, len = l.nodes[l.nodes.length - 1].len - l.nodes[0].len, dt = L * peel / Math.max(len, 1e-3), q0 = pt(l, Math.max(0.01, t - dt)), out0 = around(q0, a0), tan0 = cross(q0.dir, out0), P0 = mad(q0.p, out0, q0.r * 1.01), go = smooth(0.1, 0.8, A)
  const at = v => {
    if (v <= peel) { const q = pt(l, Math.max(0.01, t - dt * v / peel)), o = around(q, a0); return { c: mad(q.p, o, q.r * 1.02), side: cross(q.dir, o), q } }
    const s = (v - peel) / (1 - peel), Lf = L * (1 - peel), c = add(add(mad(P0, out0, Lf * 0.3 * Math.sin(s * Math.PI / 2)), [0, -Lf * s * 0.95, 0]), mul(tan0, Math.sin(s * 3 + phase * 7) * Lf * 0.08))
    const g = twist * s * s, side = add(mul(tan0, Math.cos(g)), mul(out0, Math.sin(g))); return { c, side, s }
  }
  m.at()
  surface(m, 2, N, (u, v) => { const k = at(v), ww = w * (1 - 0.35 * smooth(peel, 1, v)); return mad(k.c, k.side, (u - 0.5) * ww) }, { thin: true, paint: (u, v) => {
    const k = at(v), edge = smooth(0.7, 1, Math.abs(u - 0.5) * 2)
    if (k.q) m.root(k.q.p, k.q.dir, false).bind(k.q.flex, k.q.phase).flex(0)
    else m.anchor(P0, [0, -1, 0]).bind(q0.flex, q0.phase).flex(L * (0.1 + 0.3 * A), k.s, phase)
    m.skin(mix(0.3, 0.85, go), 0.5).ink(blend(ink, pal.rim, edge * 0.3 * go), 0.7 + 0.3 * (1 - v)).glow(pal.glow, edge * go * 0.7 * ctx.lit)
  } })
}

/** Scribbles: meandering, doubling-back lines raised on the bark, rooted in it, as insect larvae leave on a gum; further gone they glow. */
export function scribble(ctx, m, l, A, { t0 = 0.1, span = 0.25, a0 = 0, ink, rng = ctx.rng } = {}) {
  const pal = ctx.pal, N = ctx.k(40, 16), k = rng.range(4, 9), sweep = rng.range(0.6, 1.6) * rng.sign(), path = []
  for (let i = 0; i <= N; i++) { const s = i / N, t = clamp(t0 + span * s + 0.035 * Math.sin(s * Math.PI * k), 0.02, 0.95), q = pt(l, t), a = a0 + sweep * s + 0.3 * Math.sin(s * Math.PI * k * 0.5); path.push({ p: mad(q.p, around(q, a), q.r * 1.0), q }) }
  hug(ctx, m, path, t => t < 1e-6 ? 0 : path[Math.round(t * N)].q.r * 0.07, (t, p, s) => m.flex(0, t, a0).skin(0.3, 0.5).ink(blend(ink ?? [0.35, 0.22, 0.1], pal.discAt(0.4 + 0.5 * t), 0.6 * A), 0.8).glow(pal.glow, (0.05 + 0.85 * smooth(0.15, 0.7, A)) * ctx.lit), { sides: 4 })
}

/** Sap vessels that run down a trunk from where a limb leaves it, winding, rooted in the bark, glowing amber further gone. */
export function sap(ctx, m, l, t1, A, { a0 = 0, ink, rng = ctx.rng } = {}) {
  const pal = ctx.pal, N = ctx.k(24, 10), wind = rng.range(-1.2, 1.2), path = []
  for (let i = 0; i <= N; i++) { const s = i / N, t = t1 * (1 - s) + 0.02 * s, q = pt(l, t), a = a0 + wind * s + 0.15 * Math.sin(s * 17); path.push({ p: mad(q.p, around(q, a), q.r * 0.97), q }) }
  hug(ctx, m, path, t => t < 1e-6 ? 0 : path[Math.round(t * N)].q.r * (0.09 + 0.05 * Math.sin(t * 23)), (t, p) => m.flex(0, t, a0).skin(0.6, 0.85).ink(blend(ink ?? [0.55, 0.3, 0.06], pal.discAt(0.5), 0.4 * A), 0.85).glow(pal.glow2, (0.1 + 0.75 * smooth(0.15, 0.7, A)) * ctx.lit), { sides: 5 })
}

/** Corky wings: two thin wavy fins along a twig, rooted in it; their edges light up further gone. */
export function corkwings(ctx, m, l, A, { a0 = 0, ink, t0 = 0.12, t1 = 0.85 } = {}) {
  const pal = ctx.pal, nu = ctx.k(10, 5), go = smooth(0.15, 0.8, A)
  for (const s of [0, Math.PI]) {
    m.at()
    surface(m, nu, 2, (u, v) => { const t = mix(t0, t1, u), q = pt(l, t), o = around(q, a0 + s), h = q.r * (0.9 + 0.8 * go) * Math.sin(Math.PI * u) ** 0.6 * (1 + 0.25 * Math.sin(u * 23)); return mad(q.p, o, q.r * 0.9 + h * v) },
      { thin: true, paint: (u, v) => { const q = pt(l, mix(t0, t1, u)); m.root(q.p, q.dir, false).bind(q.flex, q.phase).flex(0).skin(0.25, 0.3).ink(blend(ink ?? [0.4, 0.3, 0.2], pal.discAt(0.4 + 0.4 * v), go * 0.5), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.7, 1, v) * go * 0.8 * ctx.lit) } })
  }
}
