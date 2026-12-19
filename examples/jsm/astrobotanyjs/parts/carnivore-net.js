// Netvines: lianas that hang sticky nets of beaded light between their branches: sagging hammocks, orb webs in the forks,
// curtains of glue threads. A net is held at more than one point, so it is not a part that squeezes round a pivot: every thread
// and bead keeps its own centre as its root (it only billows, and curls in at a touch), and all the vine sways as one.
import { add, clamp, cross, curve, dist, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, tube, turned } from '../core/shapes.js'
import { stalk } from './carnivore.js'

const UP = [0, 1, 0], F = 0.3, PH = 0.2

/** A glue thread along pts, beaded, billowing by amp; along(t) where each point sits in the net's swing. */
function strand(ctx, m, pts, w, amp, along, { beads = 0, bead = w * 3.6, ph = 0 } = {}) {
  const { pal, rng } = ctx, lit = ctx.lit, fs = frames(pts), at = t => fs[Math.round(clamp(t) * (fs.length - 1))].o
  m.at(); tube(m, fs, { keepRoot: true, sides: 3, cap: 'round', radius: t => t > 0 ? w : 0, paint: t => { m.root(at(t), UP, false).bind(F, PH).flex(amp, along(t), ph).skin(0.8, 0.8).ink(pal.threadAt(0.3 + 0.4 * along(t)).map((c, i) => mix(c, pal.glow[i], 0.35))).glow(pal.glow, (0.3 + 0.35 * along(t)) * lit) } })
  for (let i = 0; i < beads; i++) {
    const j = Math.round((i + 0.5 + rng.range(-0.3, 0.3)) / beads * (fs.length - 1)), f = fs[Math.max(0, Math.min(fs.length - 1, j))], t = f.t, k = bead * rng.range(0.6, 1.4), big = rng.chance(0.15)
    m.root(f.o, UP, false).bind(F, PH).flex(amp, along(t), ph); turned(m, mad(f.o, f.y, -k * (big ? 1.6 : 1)), f.y, k * (big ? 1.6 : 1), PROFILES.ball, { sides: ctx.sides(big ? 8 : 6), paint: () => m.root(f.o, UP, false).bind(F, PH).flex(amp, along(t), ph).skin(0.9, 1, 0.3).ink(big ? pal.tip : pal.nubAt(0.5 + 0.5 * along(t)).map((c, i2) => mix(c, pal.glow2[i2], 0.4))).glow(big ? pal.glow2 : pal.glow, (big ? 0.95 : 0.7) * lit) })
  }
}

/** A hammock: a sagging sheet of warp and weft between two lines of anchors, beaded where they cross. */
function hammock(ctx, m, A, B, sag, o, ph) {
  const n = A.length, nj = ctx.k(9, 5), H = ctx.height, w = H * 0.0022, amp = sag * 0.5, P = (i, j) => { const s = j / nj; return add(lerp(A[i], B[i], s), [0, -sag * Math.sin(Math.PI * s) * (0.75 + 0.25 * Math.sin(Math.PI * i / (n - 1))), 0]) }
  for (let i = 0; i < n; i++) strand(ctx, m, Array.from({ length: nj + 1 }, (_, j) => P(i, j)), w, amp, t => Math.sin(Math.PI * t), { beads: Math.round(o.beads * 0.7), ph })
  for (let j = 1; j < nj; j++) { const s = Math.sin(Math.PI * j / nj); strand(ctx, m, curve(Array.from({ length: n }, (_, i) => P(i, j)), ctx.k(n * 3, 8)), w * 0.8, amp, () => s, { beads: Math.round(o.beads * 0.5), ph }) }
}

/** An orb web: radials from a hub out to anchors, and a sticky spiral wound over them. */
function orb(ctx, m, c, anchors, o, ph) {
  const H = ctx.height, w = H * 0.0015, R = Math.max(...anchors.map(a => dist(a, c))), amp = R * 0.25, k = anchors.length, spokes = []
  for (let i = 0; i < o.spokes; i++) { const f = i / o.spokes * k, a = anchors[Math.floor(f) % k], b = anchors[(Math.floor(f) + 1) % k], e = lerp(a, b, f % 1); spokes.push(e); strand(ctx, m, [c, lerp(c, e, 0.5), e], w, amp, t => 1 - t, { beads: 2, ph }) }
  const turns = o.turns, N = ctx.k(o.spokes * turns * 3, 30), pts = [], al = []
  for (let i = 0; i <= N; i++) { const t = i / N, f = t * turns * o.spokes, a = spokes[Math.floor(f) % o.spokes], b = spokes[(Math.floor(f) + 1) % o.spokes], r = mix(0.15, 0.92, t); pts.push(lerp(c, lerp(a, b, f % 1), r)); al.push(1 - r) }
  strand(ctx, m, pts, w * 0.8, amp, t => al[Math.round(t * N)], { beads: Math.round(o.beads * turns * 1.5), ph })
  m.at(); m.root(c, UP, false).bind(F, PH).flex(amp, 1, ph); turned(m, mad(c, UP, -H * 0.012), UP, H * 0.012, PROFILES.ball, { sides: ctx.sides(9), paint: () => m.root(c, UP, false).bind(F, PH).flex(amp, 1, ph).skin(0.9, 1, 0.3).ink(ctx.pal.tip).glow(ctx.pal.glow2, ctx.lit) })
}

/** A curtain: glue threads hanging from points along a branch, longest in the middle. */
function curtain(ctx, m, tops, L, o, ph) {
  const H = ctx.height, w = H * 0.0017
  tops.forEach((p, i) => { const l = Math.min(p[1] - H * 0.04, L * (0.45 + 0.55 * Math.sin(Math.PI * (i + 0.5) / tops.length)) * ctx.rng.range(0.7, 1.1)); if (l < H * 0.05) return; const q = ctx.rng.range(0, TAU), pts = Array.from({ length: 10 }, (_, j) => { const t = j / 9; return add(p, [Math.cos(q) * l * 0.04 * t, -l * t, Math.sin(q) * l * 0.04 * t]) }); strand(ctx, m, pts, w, l * 0.25, t => t, { beads: Math.max(2, Math.round(o.beads * l / H * 2)), bead: w * 3, ph: ph + i * 0.03 }) })
}

export function netvine(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ arch: 3, fork: 3, dome: 2, gate: 2 })), a0 = rng.range(0, TAU), dx = [Math.cos(a0), 0, Math.sin(a0)], dz = [-dx[2], 0, dx[0]]
  const o = ctx.once('net', r => ({ twist: r.range(40, 90), beads: r.int(8, 15), spokes: r.int(9, 16), turns: r.range(3, 6) })), w0 = H * g.girth
  // A liana: rises from the ground and sways as one with the rest; both ends rooted when it comes down again.
  const vine = (ctrl, r0, rooted = false) => { const pts = curve(ctrl, ctx.k(40, 16)), fs = frames(pts), fl = t => F * smooth(0, 0.2, t) * (rooted ? smooth(1, 0.8, t) : 1); stalk(ctx, m, pts, { section: (a, t) => 1 + 0.14 * Math.sin(a * 3 + t * o.twist),  r: t => r0 * (rooted ? 1 - 0.3 * Math.sin(Math.PI * t) : 1 - 0.55 * t) * (1 + 0.5 * Math.exp(-t * 14) + (rooted ? 0.5 * Math.exp(-(1 - t) * 14) : 0)) * (1 + 0.08 * Math.sin(t * 60)), flex: t => F * smooth(0, 0.2, t) * (rooted ? smooth(1, 0.8, t) : 1), phase: PH, sides: 10, color: (t, a) => pal.stemAt(0.1 + 0.7 * Math.sin(Math.PI * Math.min(1, t * (rooted ? 1 : 0.5)))).map(c => c * (0.6 + 0.4 * (0.5 + 0.5 * Math.sin(a * 3 + t * o.twist)))), glow: (t, a) => [pal.glow, smooth(0.9, 1, Math.sin(a * 3 + t * o.twist + 1.6)) * 0.35], skin: [0.25, 0.4] }); tendrils(fs, r0, fl); return { pts, at: t => fs[Math.round(clamp(t) * (fs.length - 1))].o } }
  // Coiled tendrils off the vine, as the vine itself: they keep their own centre and sway with it.
  const tendrils = (fs, r0, fl) => { for (let i = 0, n = ctx.count(9); i < n; i++) { const t = rng.range(0.15, 0.9), f = fs[Math.round(t * (fs.length - 1))], a = rng.range(0, TAU), side = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))), L = H * rng.range(0.05, 0.1), N = ctx.k(20, 10), k = norm(cross(side, f.y)), pts = Array.from({ length: N + 1 }, (_, j) => { const u = j / N, b = u * u * TAU * 1.6, r = L * 0.25 * (1 - u * 0.6); return add(mad(f.o, side, r0 * 0.5 + L * u * 0.6), add(mul(side, Math.sin(b) * r * u), mul(k, (1 - Math.cos(b)) * r * u))) }), ft = fl(t)
    const fs2 = frames(pts); m.at(); tube(m, fs2, { keepRoot: true, sides: 4, cap: 'round', radius: u => u > 0 ? r0 * 0.22 * (1 - u * 0.7) : 0, paint: u => { m.root(fs2[Math.round(u * N)].o, UP, false).bind(ft, PH).flex(L * 0.3, u, i * 0.1).skin(0.4, 0.5).ink(pal.stemAt(0.5 + 0.4 * u)).glow(pal.glow, u ** 3 * 0.5 * ctx.lit) } }) } }
  const span = (v, t0, t1, n) => Array.from({ length: n }, (_, i) => v.at(mix(t0, t1, i / (n - 1))))
  if (plan === 'arch') {
    // One great arch rooted at both ends; curtains under its crown and webs in its shoulders.
    const s = H * mix(0.5, 0.8, g.spread), v = vine([mul(dx, -s), add(mul(dx, -s * 0.95), [0, H * 0.5, 0]), add(mul(dx, -s * 0.5), [0, H * 0.95, 0]), add(mul(dx, s * 0.2), [0, H, 0]), add(mul(dx, s * 0.8), [0, H * 0.6, 0]), add(mul(dx, s), [0, 0, 0])], w0, true)
    curtain(ctx, m, span(v, 0.38, 0.68, ctx.count(14) + 4), H * 0.75, o, 0)
    const inner = add(mul(dx, -s * 0.55), [0, H * 0.45, 0]); orb(ctx, m, inner, [v.at(0.12), v.at(0.22), v.at(0.3), add(mul(dx, -s * 0.2), [0, 0.02 * H, 0])].map((p, i) => i < 3 ? p : p), o, 0.3)
  } else if (plan === 'fork') {
    // A stem that forks into two or three arms; an orb web spun in every crotch.
    const k = rng.int(2, 3), trunk = vine([[0, 0, 0], [0, H * 0.2, 0], add([0, H * 0.4, 0], mul(dx, H * 0.03))], w0 * 1.3), top = trunk.at(1), arms = []
    for (let i = 0; i < k; i++) { const a = (i / (k - 1 || 1) - 0.5) * 1.9 * g.spread + rng.range(-0.1, 0.1), d = norm(add(mul(dx, Math.sin(a)), mul(UP, Math.cos(a)))), side = mul(dz, rng.range(-0.15, 0.15) * H); arms.push(vine([top, add(add(top, mul(d, H * 0.3)), side), add(add(top, mul(d, H * 0.6)), add(side, [0, -H * 0.02, 0]))], w0)) }
    for (let i = 0; i + 1 < k; i++) { const A = arms[i], B = arms[i + 1], c = mul(add(add(A.at(0.55), B.at(0.55)), top), 1 / 3), anchors = [A.at(0.25), A.at(0.6), A.at(0.92), B.at(0.92), B.at(0.6), B.at(0.25)]; orb(ctx, m, add(c, [0, H * 0.06, 0]), anchors, o, i * 0.2) }
    curtain(ctx, m, span(arms[0], 0.6, 1, ctx.count(5) + 2), H * 0.35, o, 0.5); curtain(ctx, m, span(arms[k - 1], 0.6, 1, ctx.count(5) + 2), H * 0.35, o, 0.7)
  } else if (plan === 'dome') {
    // Lianas rising round a circle and bowing in over the middle; a hammock slung between each pair.
    const k = rng.int(3, 5), R = H * mix(0.45, 0.75, g.spread), vs = []
    for (let i = 0; i < k; i++) { const a = a0 + i / k * TAU, s = [Math.cos(a), 0, Math.sin(a)], tw = [-s[2], 0, s[0]]; vs.push(vine([mul(s, R), add(mul(s, R * 1.05), [0, H * 0.45, 0]), add(add(mul(s, R * 0.75), mul(tw, R * 0.15)), [0, H * 0.85, 0]), add(add(mul(s, R * 0.2), mul(tw, R * 0.2)), [0, H, 0])], w0)) }
    for (let i = 0; i < k; i++) { const A = vs[i], B = vs[(i + 1) % k], n = ctx.k(7, 4); hammock(ctx, m, span(A, 0.35, 0.75, n), span(B, 0.35, 0.75, n), H * rng.range(0.1, 0.2), o, i / k) }
  } else {
    // A gate: two legs and a beam between them, a long curtain hanging from the beam and a hammock under it.
    const s = H * mix(0.45, 0.75, g.spread), L = vine([mul(dx, -s), add(mul(dx, -s * 1.02), [0, H * 0.5, 0]), add(mul(dx, -s * 0.8), [0, H * 0.92, 0]), add(mul(dx, -s * 0.3), [0, H, 0]), add(mul(dx, s * 0.3), [0, H * 0.97, 0]), add(mul(dx, s * 0.8), [0, H * 0.9, 0]), add(mul(dx, s * 1.02), [0, H * 0.45, 0]), mul(dx, s)], w0, true)
    curtain(ctx, m, span(L, 0.3, 0.7, ctx.count(18) + 5), H * 0.85, o, 0)
    const low = vine([add(mul(dx, -s * 0.6), mul(dz, H * 0.3)), add(add(mul(dx, -s * 0.5), mul(dz, H * 0.32)), [0, H * 0.35, 0]), add(add(mul(dx, s * 0.5), mul(dz, H * 0.32)), [0, H * 0.4, 0]), add(mul(dx, s * 0.6), mul(dz, H * 0.3))], w0 * 0.7, true)
    hammock(ctx, m, span(L, 0.25, 0.4, 5), span(low, 0.25, 0.4, 5), H * 0.08, o, 0.4)
  }
}
