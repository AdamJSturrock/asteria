// Team kin2: whole new members for kin trees, larger than a cluster: plumes, rings of young, curtains, croziers, sails, webs.
import { add, clamp, cross, frame, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { blend, hex } from '../core/color.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { kinLeaf } from './kin-leaves.js'
import { FOLIAGE } from './kin-foliage.js'
import { around, burst, hang, pt } from './kin2.js'

/** A closed drop, point down the axis: beads at thread ends. */
export const DROP = [[0, 0], [0.5, 0.35], [0.9, 1.1], [0.85, 1.9], [0.4, 2.9], [0, 3.9]]

/**
 * A branched plume from a rosette's heart: an upright cream panicle on Earth; further gone it arches over like a sea pen, its
 * side branches strung with lit beads. o: { L length, up, a alien 0..1, phase, ink }.
 */
export function plume(ctx, m, q, { L, up = [0, 1, 0], a = 0, phase = 0, ink } = {}) {
  const pal = ctx.pal, rng = ctx.rng, N = ctx.k(10, 6), out = norm(add(up, mul(perp(up), 0.25))), pts = [], dirs = []
  let p = q.p, d = out
  for (let i = 0; i <= N; i++) { pts.push(p); dirs.push(d); p = mad(p, d, L / N); d = norm(steer(d, [0, -1, 0], (0.03 + 0.2 * a) * (i / N))) }
  const cream = ink ?? blend([0.85, 0.82, 0.68], pal.disc, a * 0.7), stem = blend([0.55, 0.6, 0.35], pal.stemAt(0.8), a)
  m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, up); m.held = true
  const sway = t => m.flex(L * (0.08 + 0.25 * a), t, phase)
  tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => t < 1e-6 ? 0 : L * 0.022 * (1.2 - t), paint: t => sway(t).skin(0.4, 0.5).ink(stem).glow(pal.glow, t * a * 0.4 * ctx.lit) })
  const side = ctx.count(Math.round(N * 2.4))
  for (let i = 0; i < side; i++) {
    const t = 0.25 + 0.72 * (i + 0.5) / side, j = Math.round(t * N), o = pts[j], k = dirs[j], x = perp(k), ang = i * 2.39996 + phase * 7, s = norm(add(add(mul(x, Math.cos(ang)), mul(cross(k, x), Math.sin(ang))), mul(k, 0.6))), l = L * (0.28 - 0.18 * t) * (1 + 0.4 * a), M = 4, br = []
    let e = o, g = s; for (let b = 0; b <= M; b++) { br.push(e); e = mad(e, g, l / M); g = norm(steer(g, [0, -1, 0], 0.12 * a)) }
    tube(m, br, { sides: 3, cap: 'point', radius: u => L * 0.007 * (u < 0.01 ? 0 : 1 - u * 0.6), paint: u => sway(t + (1 - t) * u * 0.6).skin(0.4, 0.5).ink(stem).glow() })
    for (let b = 1; b <= M; b++) { const u = b / M, c = br[b], r = L * (0.014 + 0.012 * a) * (1.1 - u * 0.4); sway(t + (1 - t) * u * 0.6); turned(m, c, g, r, PROFILES.ball, { sides: 5, paint: v => m.skin(0.6, 0.7).ink(blend(cream, pal.nubAt(0.4 + v * 0.6), a)).glow(pal.glow2, (b === M ? 0.9 : 0.25) * a * ctx.lit) }) }
  }
  m.held = false; m.at()
}

/** A cord over the ground from a to b, humped, lit pulses running from a to b. */
export function cord(ctx, m, a, b, w, { hump = 0.4, ph = 0, s0 = 0, s1 = 1, glow = 0.6 } = {}) {
  const pal = ctx.pal, N = ctx.k(12, 6), d = Math.hypot(b[0] - a[0], b[2] - a[2]), pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [mix(a[0], b[0], t) + Math.sin(t * 9 + ph * 7) * d * 0.04, w * 0.4 + Math.abs(Math.sin(t * Math.PI * (1 + Math.round(ph * 3)))) * w * hump * 6 * (1 - t * 0.5), mix(a[2], b[2], t) + Math.cos(t * 7 + ph * 5) * d * 0.04] })
  m.at(); tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => w * (1.2 - t * 0.6), paint: t => { const s = mix(s0, s1, t); m.root(pts[Math.round(t * N)], [0, 1, 0], false).bind(0, 0).flex(0, s, ph).skin(0.3, 0.5).ink(pal.stemAt(0.15 + 0.5 * t), 0.7).glow(pal.glow, glow * ctx.lit) } })
}

/** A young column standing on the ground: fibrous, with whorls of needle sprays; further gone it carries a lit head. */
export function sapling(ctx, m, base, h, { a = 0, ph = 0, lean = [0, 0, 0], bark, leaf, r = h * 0.04 } = {}) {
  const pal = ctx.pal, N = ctx.k(10, 6), pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return add(add(base, [0, h * t, 0]), mul(lean, h * t * t)) }), flex = t => 0.12 * t * t, ribs = 9
  m.at(); tube(m, pts, { sides: ctx.sides(9), keepRoot: true, cap: 'point', radius: t => r * (1 - t * 0.85) * (1 + 0.6 * Math.exp(-t * 12)), section: (q, t) => 1 - 0.1 * Math.abs(Math.cos(q * ribs / 2 + t * 3)) ** 2, paint: (t, q) => m.root(pts[Math.round(t * N)], [0, 1, 0], false).bind(flex(t), ph).flex(0).skin(0.2, 0.35).ink((bark ?? pal.stemAt(0.3)).map(x => x * (0.8 + 0.25 * Math.abs(Math.sin(q * ribs / 2)))), 0.7).glow(pal.glow, smooth(0.85, 1, Math.abs(Math.cos(q * ribs / 2))) * 0.3 * a * ctx.lit) })
  const whorls = 3 + Math.round(h / ctx.height * 12)
  for (let w = 0; w < whorls; w++) {
    const t = 0.35 + 0.6 * w / whorls, o = add(add(base, [0, h * t, 0]), mul(lean, h * t * t)), n = 4
    for (let i = 0; i < n; i++) { const g = i / n * TAU + w * 0.8 + ph * 6, d = norm([Math.cos(g), 0.15 - 0.2 * t, Math.sin(g)]), L = h * (0.32 - 0.25 * t); m.bind(flex(t), ph); kinLeaf(ctx, m, frame(o, d, [0, 1, 0]), L, { type: 'needle', colour: v => leaf(v), sway: L * 0.25, phase: ph + i * 0.1, pivot: o, axis: d, glow: 0.5 + a }) }
  }
  if (a > 0.4) { const top = pts[N]; m.bind(flex(1), ph); FOLIAGE[a > 0.7 ? 'anemone' : 'lantern'](ctx, m, frame(top, [0, 1, 0]), h * 0.18, { pivot: top, axis: [0, 1, 0], sway: h * 0.04, phase: ph }) }
  m.at()
}

/** Threads hanging in a curtain from limb point q, each ending in a lit bead. */
export function rain(ctx, m, q, drop, a, { phase = 0, w, seed } = {}) {
  const pal = ctx.pal, H = ctx.height
  hang(ctx, m, q, drop, (e, d) => { const r = (w ?? H * 0.0016) * (1.6 + 1.6 * a); turned(m, e, d, r, DROP, { sides: 5, paint: v => m.skin(0.7, 0.9).ink(pal.nubAt(0.5 + 0.5 * v)).glow(pal.glow2, (0.3 + 0.6 * a) * ctx.lit) }); return r * 3.9 }, { phase, seed, w: w ?? H * 0.0012, sway: 0.45, wob: seed === undefined ? 0.02 : 0.08, ink: t => blend(pal.stemAt(0.7), pal.threadAt(t), a) })
}

/**
 * A fan palm's leaf as a sail, along +y of frame f (face +z), `size` its radius: a pleated, split fan on Earth; further gone the
 * membrane clears between lit ribs that run on past the edge as fingers, each ending in a lit nub. o: { a, tone(v, x) leaf colour, dry, phase, pivot }.
 */
export function sail(ctx, m, f, size, { a = 0, tone, dry = false, phase = 0, pivot, ribs } = {}) {
  const pal = ctx.pal, n = ribs ?? ctx.k(18, 10), span = 3.1 + 0.5 * a, R = 0.75, cup = dry ? -0.1 : 0.08, go = dry ? 0 : smooth(0.15, 0.8, a)
  const edge = phi => R * (1 - (0.08 + 0.3 * go) * (0.5 + 0.5 * Math.cos(phi / span * n * TAU))), dryC = [0.32, 0.22, 0.12]
  m.at(f, size); if (pivot) m.anchor(pivot, f.y)
  const col = (v, x) => { const c = tone ? tone(v, x) : pal.leafAt(0.3 + v * 0.5); return dry ? blend(c, dryC, 0.8) : blend(c, pal.discAt(0.3 + v * 0.6), go * 0.6) }
  surface(m, n * 2, ctx.k(4, 3), (u, v) => { const phi = (u - 0.5) * span, r = 0.01 + edge(phi) * v, x = Math.sin(phi) * r, y = 0.01 + Math.cos(phi) * r; return [x, y, cup * r * r * 1.5 + Math.cos(phi / span * n * TAU) * 0.035 * v - (dry ? v * v * 0.25 : 0)] },
    { thin: true, paint: (u, v) => { const phi = (u - 0.5) * span, rib = Math.abs(Math.cos(phi / span * n * TAU / 2)) ** 14; m.flex(0.08 + 0.1 * a, v, phase).skin(dry ? 0.2 : mix(0.6, 0.95, go), dry ? 0.15 : 0.55).ink(col(v, Math.sin(phi)), 0.6 + 0.4 * v).glow(pal.glow, dry ? 0 : (rib * (0.1 + 0.8 * go) + smooth(0.9, 1, v) * go * 0.3) * ctx.lit * 0.6) } })
  if (go > 0.15) for (let i = 0; i <= n; i++) {
    const phi = (i / n - 0.5) * span, L = R * (1 + 0.45 * go), N = 4, pts = Array.from({ length: N + 1 }, (_, j) => { const t = 0.55 + 0.45 * j / N, r = L * t; return [Math.sin(phi) * r, 0.01 + Math.cos(phi) * r, cup * r * r * 1.5 - (t - 0.55) * (t - 0.55) * 0.6 * go] })
    tube(m, pts, { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : 0.012 * (1 - t * 0.5), paint: t => m.flex(0.08 + 0.1 * a, 0.7 + 0.3 * t, phase).skin(0.6, 0.6).ink(pal.threadAt(t)).glow(pal.glow, t * 0.4 * go * ctx.lit) })
    m.flex(0.18, 1, phase); turned(m, pts[N], norm(sub(pts[N], pts[N - 1])), 0.018 + 0.012 * go, PROFILES.ball, { sides: 4, paint: () => m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.85 * go * ctx.lit) })
  }
  m.at()
}

/**
 * A spur shoot: a short ringed stub on the limb, rooted in it, with a whorl of fan leaves at its end and, on some trees, a pair of
 * seeds on a forked stalk. o: { leaf(v) colour, alien, amount (leaf genes), seeds, a, phase }.
 */
export function spur(ctx, m, q, out, L, { leaf, alien = 'none', amount = 0, seeds = false, a = 0, phase = 0, fans = 4, seed } = {}) {
  const pal = ctx.pal, d = norm(add(out, mul(q.dir, 0.6))), tip = mad(q.p, d, q.r + L * 0.42), base = q.p
  m.at(); tube(m, [base, mad(q.p, d, q.r * 0.8), tip], { sides: ctx.sides(6), keepRoot: true, cap: 'round', radius: t => t < 1e-6 ? 0 : Math.max(q.r * 0.5, L * 0.065) * (1 + 0.18 * Math.abs(Math.sin(t * 14))), paint: t => m.root(q.p, d, false).bind(q.flex, q.phase).flex(0).skin(0.2, 0.4).ink(pal.stemAt(0.5 + t * 0.3).map(x => x * (0.8 + 0.2 * Math.abs(Math.sin(t * 14)))), 0.7).glow(pal.glow, smooth(0.7, 1, t) * a * 0.5 * ctx.lit) })
  for (let i = 0; i < fans; i++) { const g = i / fans * TAU + phase * 7, side = perp(d), u = norm(add(add(mul(side, Math.cos(g)), mul(cross(d, side), Math.sin(g))), mul(d, 0.9))), s = L * (0.85 + 0.3 * Math.sin(i * 2.1)); m.bind(q.flex, q.phase); kinLeaf(ctx, m, frame(tip, u, cross(u, d)), s, { type: 'fan', alien, amount, colour: (v, x) => leaf(clamp(0.2 + v * 0.6 + Math.abs(x) * 0.2)), sway: s * 0.25, phase: phase + i * 0.13, pivot: tip, axis: u, glow: 0.5 + a }) }
  if (seeds) for (const s of [-1, 1]) {
    const side = perp(d), e = mad(mad(tip, side, s * L * 0.18), d, L * 0.3), c = seed ?? [0.89, 0.6, 0.1]
    m.bind(q.flex, q.phase); m.at(); m.anchor(tip, d); m.held = true
    tube(m, [tip, mad(tip, d, L * 0.15), e], { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : L * 0.015, paint: t => m.flex(L * 0.1, t, phase).skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() })
    m.flex(L * 0.1, 1, phase); turned(m, mad(e, d, -L * 0.02), d, L * 0.07, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.skin(a > 0.5 ? 0.9 : 0.5, 0.8, a * 0.3).ink(blend(c, pal.tip, a * 0.6).map(x => x * (0.75 + 0.25 * v))).glow(pal.glow2, (0.1 + 0.8 * a) * ctx.lit) })
    m.held = false
  }
  m.at()
}

/** A foxtail: a long brush of short needles all round the last stretch of a limb, from its end back along t0..1. */
export function foxtail(ctx, m, l, a, { t0 = 0.55, leaf, phase = 0, length } = {}) {
  const pal = ctx.pal, n = ctx.count(28), Lb = length ?? l.nodes[0].r * 3
  for (let i = 0; i < n; i++) {
    const t = t0 + (1 - t0) * i / n, q = pt(l, t), g = i * 2.39996 + phase * 9, x = perp(q.dir), d = norm(add(add(mul(x, Math.cos(g)), mul(cross(q.dir, x), Math.sin(g))), mul(q.dir, 0.55)))
    m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, d); m.held = true
    turned(m, q.p, d, Lb / 12, [[0, -0.5], [0.6, 0], [0.4, 6], [0, 12]], { sides: 3, paint: v => m.flex(Lb * 0.15, v, phase).skin(0.4, 0.5).ink(leaf ? leaf(0.3 + 0.6 * v) : pal.leafAt(0.3 + 0.6 * v)).glow(pal.glow, v ** 4 * (0.1 + 0.8 * a) * ctx.lit) })
    m.held = false
  }
  m.at()
}

/** A web of membrane between two neighbouring arms a and b of a tier, from t0 out to t1 along both, sagging, its edge scalloped. */
export function web(ctx, m, a, b, t0, t1, A, { tone, phase = 0 } = {}) {
  const pal = ctx.pal, nu = ctx.k(8, 5), nv = ctx.k(6, 4), go = smooth(0.1, 0.8, A)
  const at = (u, v) => { const t = mix(t0, t1 * (1 - 0.28 * Math.sin(Math.PI * u) * v), v), qa = pt(a, t), qb = pt(b, t), chord = add(mul(qa.p, 1 - u), mul(qb.p, u)); return { qa, qb, chord, sag: Math.sin(Math.PI * u) * Math.hypot(...sub(qa.p, qb.p)) * (0.1 + 0.08 * v) } }
  m.at()
  surface(m, nu, nv, (u, v) => { const w = at(u, v); return add(w.chord, [0, -w.sag, 0]) }, { thin: true, paint: (u, v) => {
    // Rooted on the chord between the two arms, so its edges move exactly as the arms they lie on.
    const w = at(u, v), rib = Math.abs(Math.sin(u * Math.PI * 5)) ** 16, edge = smooth(0.82, 1, v)
    m.root(w.chord, [0, 1, 0], false).bind(mix(w.qa.flex, w.qb.flex, u), mix(w.qa.phase, w.qb.phase, u)).flex(0, v, phase).skin(0.92, 0.7, 0.2).ink(blend(tone ? tone(0.4 + 0.4 * v) : pal.leafAt(0.5), pal.discAt(0.3 + 0.6 * v), go * 0.7), 0.7 + 0.3 * v).glow(pal.glow, (rib * 0.6 + edge * 0.5) * go * ctx.lit)
  } })
}

/**
 * A crozier: a furred stalk that rises from base along up and rolls into a tightening spiral towards side. Silver-brown and furred
 * on Earth; further gone the coil is lit from inside and it lifts and uncurls a little as light rings round the crown.
 */
export function koru(ctx, m, base, up, side, L, a, { ink, phase = 0, turns = 2.4 } = {}) {
  const pal = ctx.pal, R0 = L * 0.24, P1 = mad(base, up, L * 0.45), C = mad(P1, side, R0), N = ctx.k(30, 14), pts = [], fur = ink ?? [0.55, 0.5, 0.42]
  for (let i = 0; i <= N; i++) { const s = i / N; if (s < 0.25) { pts.push(add(mul(base, 1 - s / 0.25), mul(P1, s / 0.25))); continue } const th = (s - 0.25) / 0.75 * turns * Math.PI, R = R0 * Math.exp(-0.22 * th); pts.push(add(C, add(mul(side, -Math.cos(th) * R), mul(up, Math.sin(th) * R)))) }
  m.at(); m.anchor(base, up); m.held = true
  tube(m, pts, { sides: ctx.sides(7), cap: 'round', radius: t => t < 1e-6 ? 0 : L * (0.055 - 0.035 * t), paint: t => m.flex(L * (0.06 + 0.12 * a), t, phase).skin(0.45, 0.5).ink(blend(fur, pal.discAt(0.3 + 0.6 * t), 0.2 + 0.6 * a).map(x => x * (0.8 + 0.2 * t)), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.5, 1, t) * (0.05 + 0.85 * a) * ctx.lit) })
  const n = ctx.count(24)
  for (let i = 0; i < n; i++) { const t = 0.1 + 0.8 * i / n, j = Math.round(t * N), d = norm(sub(pts[Math.min(N, j + 1)], pts[Math.max(0, j - 1)])), o = norm(add(perp(d), mul(cross(d, perp(d)), Math.sin(i * 2.4)))); m.flex(L * (0.06 + 0.12 * a), t, phase); turned(m, mad(pts[j], o, L * 0.02), norm(add(o, mul(d, -0.4))), L * 0.012, [[0, 0], [0.6, 0.2], [0.3, 1.6], [0, 2.6]], { sides: 3, paint: v => m.skin(0.5, 0.4).ink(blend(fur, pal.threadAt(v), a * 0.7)).glow(pal.glow, v * a * 0.5 * ctx.lit) }) }
  m.held = false; m.at()
}

/** The bases of fallen fronds left on a trunk, spiralling up it, rooted in the bark. */
export function stubs(ctx, m, l, A, { n = 40, t0 = 0.08, t1 = 0.9, ink } = {}) {
  const pal = ctx.pal, k = ctx.count(n)
  for (let i = 0; i < k; i++) {
    const t = t0 + (t1 - t0) * i / k, q = pt(l, t), o = around(q, i * 2.39996), d = norm(add(o, mul(q.dir, 0.7))), R = q.r * 0.55
    m.at(); m.root(q.p, q.dir, false).bind(q.flex, q.phase).flex(0); m.held = true
    turned(m, mad(q.p, o, q.r * 0.6), d, R, [[0, 0], [0.9, 0.1], [0.8, 0.8], [0.45, 1.3], [0, 1.45]], { sides: 5, section: g => 1 + 0.5 * Math.abs(Math.cos(g)), paint: v => m.skin(0.2, 0.3).ink(blend(ink ?? pal.stemAt(0.3), pal.discAt(0.4), 0.3 * A * v).map(x => x * (0.7 + 0.35 * v)), 0.6 + 0.4 * v).glow(pal.glow, v ** 3 * A * 0.4 * ctx.lit) })
    m.held = false
  }
  m.at()
}

/** A clear cup round the foot of a leaf stalk at q, along d, holding lit water: where a traveller's tree keeps its rain. */
export function cup(ctx, m, q, d, R, a, { phase = 0 } = {}) {
  const pal = ctx.pal, f = { o: q.p, ...frame(q.p, d) }, k = ctx.k(12, 8), prof = [[0.35, -0.3], [0.8, 0], [1, 0.6], [1.05, 1.3], [1.15, 1.6]], to = (x, y, z) => add(q.p, add(add(mul(f.x, x * R), mul(f.y, y * R)), mul(f.z, z * R)))
  m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, d); m.held = true
  surface(m, k, prof.length - 1, (u, v) => { const [r, y] = prof[Math.round(v * (prof.length - 1))], g = u * TAU; return to(Math.cos(g) * r, y, Math.sin(g) * r) }, { loop: true, glass: true, paint: (u, v) => m.flex(R * 0.1, v, phase).skin(0.9, 1, 0.3).ink(pal.discAt(0.5 + 0.4 * v)).glow(pal.glow, smooth(0.8, 1, v) * 0.3 * ctx.lit) })
  surface(m, k, 2, (u, v) => { const g = u * TAU, r = v * 1.02; return to(Math.cos(g) * r, 1.1 + 0.02 * Math.sin(g * 3), Math.sin(g) * r) }, { loop: true, thin: true, paint: (u, v) => m.flex(R * 0.1, 0.8, phase).skin(0.8, 1, 0.4).ink(pal.rim).glow(pal.glow, (0.25 + 0.6 * a) * (1 - v * 0.5) * ctx.lit) })
  m.held = false; m.at()
}

/** A boat-shaped bract from limb point q along d, L long, holding a row of lit blue seeds. */
export function bract(ctx, m, q, d, L, a, { seeds = 6, blue = [0.15, 0.35, 0.9], ink, phase = 0 } = {}) {
  const pal = ctx.pal, x = perp(d), z = cross(d, x), go = smooth(0.1, 0.8, a)
  m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, d); m.held = true
  surface(m, ctx.k(6, 4), ctx.k(6, 4), (u, v) => { const g = (u - 0.5) * Math.PI * 1.3, w = L * 0.14 * Math.sin(Math.PI * Math.min(1, 0.05 + v)) ** 0.6; return add(mad(q.p, d, v * L), add(mul(x, Math.sin(g) * w), mul(z, -Math.cos(g) * w + v * v * L * 0.15))) },
    { thin: true, paint: (u, v) => m.flex(L * 0.12, v, phase).skin(0.5, 0.5).ink(blend(ink ?? [0.4, 0.45, 0.25], pal.discAt(0.3 + 0.5 * v), go * 0.6), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.85, 1, Math.abs(u - 0.5) * 2) * go * 0.4 * ctx.lit) })
  for (let i = 0; i < seeds; i++) { const v = 0.25 + 0.65 * i / seeds; m.flex(L * 0.12, v, phase); turned(m, add(mad(q.p, d, v * L), mul(z, -L * 0.07 + v * v * L * 0.15)), z, L * 0.045, PROFILES.ball, { sides: 6, paint: () => m.skin(0.6, 0.9, 0.3).ink(blend(blue, pal.glow, 0.3 * a)).glow(pal.glow, (0.15 + 0.75 * a) * ctx.lit) }) }
  m.held = false; m.at()
}
