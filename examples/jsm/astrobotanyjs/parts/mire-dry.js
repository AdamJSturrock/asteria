// Dryland: ribbed columns furred with spine stars, flowers from their crowns; perfect rosettes of fat leaves.
import { add, clamp, cross, curve, frame, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { flat, KINDS, limbOf, out, UP, walk } from './mire.js'

const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** Stones round the foot: the plant sits in grit, not on a plate. */
export function gravel(ctx, m, r, n = 40) {
  const { rng, pal } = ctx, grit = [0.16, 0.14, 0.12]
  m.at().bind(0, 0).flex(0).glow().skin(0.05, 0.12)
  for (let i = 0, N = ctx.count(n); i < N; i++) {
    const a = rng.range(0, TAU), q = mix(0.25, 1, Math.sqrt(rng.next())), k = r * rng.range(0.025, 0.07) * (1.2 - q * 0.5), c = pal.base.map((x, j) => mix(x, grit[j], 0.92) * rng.range(0.75, 1.25))
    turned(m, [Math.cos(a) * q * r, -k * 0.04, Math.sin(a) * q * r], norm(add(UP, mul(rng.dir(), 0.3))), k, [[0, 0], [0.9, 0.08], [1, 0.3], [0.75, 0.6], [0, 0.68]], { sides: 6, section: t => 1 + 0.25 * Math.cos(t * 2 + i), paint: v => m.ink(c, 0.5 + 0.5 * v) })
  }
}

// ---------------------------------------------------------------- ribcolumns

const NEEDLE = [[1, 0], [0.55, 10], [0, 25]]
export const spineSet = ctx => ctx.once('spines', rng => ({ n: rng.int(4, 8), central: rng.int(1, 3), long: rng.range(0.7, 1.5), col: rng.weighted({ pale: 3, gold: 2, dark: 2 }), wool: rng.range(0.6, 1.3), glow: rng.range(0.15, 0.4), curve: rng.range(-0.3, 0.5) }))
const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }
/** A spine star on a rib: a woolly cushion, radial spines lying flat, a few centrals standing out. n out of the skin, up along the rib.
 *  axis: the point of the column's axis beside it; the star is then part of the column's skin and swells with it. */
export function areole(ctx, m, p, n, up, S, size, axis) {
  if (axis) m.at(WORLD).root(axis, UP, false)
  const { pal, rng, lit } = ctx, side = norm(cross(n, up)), along = cross(side, n), root = S.col === 'pale' ? pal.thread : S.col === 'gold' ? pal.rim : pal.base, end = S.col === 'dark' ? pal.tip : S.col === 'gold' ? pal.disc : pal.tip
  turned(m, mad(p, n, -size * 0.4), n, size, [[1, 0], [1.15, 0.35], [0.8, 0.65], [0, 0.8]], { sides: 5, paint: v => m.skin(0.55, 0.05).ink(pal.thread.map(c => c * (0.75 + 0.25 * v)), 0.7 + 0.3 * v).glow(pal.glow2, v * S.glow * lit) })
  for (let i = 0; i < S.n; i++) { const b = i / S.n * TAU + rng.range(-0.25, 0.25), d = norm(add(mul(n, 0.3), add(mul(side, Math.cos(b)), mul(along, Math.sin(b))))), L = size * 5 * S.long * rng.range(0.6, 1.1); turned(m, p, d, L / 25, NEEDLE, { sides: 3, bend: v => mul(n, -L * S.curve * 0.3 * v * v), paint: v => m.skin(0.2, 0.3).ink(root.map((c, j) => mix(c, end[j], v)), 0.75 + 0.25 * v).glow() }) }
  for (let i = 0; i < S.central; i++) { const d = norm(add(add(n, mul(rng.dir(), 0.3)), mul(along, 0.25))), L = size * 8 * S.long * rng.range(0.7, 1.1); turned(m, p, d, L / 25, NEEDLE, { sides: 3, bend: v => mul(along, -L * S.curve * v * v), paint: v => m.skin(0.2, 0.35).ink(root.map((c, j) => mix(c * 0.8, end[j], v)), 0.8 + 0.2 * v).glow(pal.glow2, v > 0.9 ? S.glow * lit : 0) }) }
}

export const columnOptions = rng => ({ ribs: rng.int(7, 15), depth: rng.range(0.14, 0.3), twist: rng.chance(0.5) ? rng.range(0.8, 2.6) * rng.sign() : rng.range(-0.25, 0.25), sharp: rng.range(0.5, 1.2), gap: rng.range(0.28, 0.45), wax: rng.range(0, 0.35), valley: rng.pick(['disc', 'throat', 'top', 'base']), crest: rng.chance(0.4) ? rng.range(0.8, 1.3) : 0 })
/**
 * Ribbed columns: each limb a fluted body with a domed crown, ribs that may twist, and a spine star at every node of every rib.
 * limb.ribs and limb.beads (segments pinched at joints) are read when a form sets them.
 */
STEMS.columnar = (ctx, m, sk) => {
  const { pal, rng } = ctx, o = ctx.once('column', columnOptions), S = spineSet(ctx)
  const lens = sk.limbs.map(l => { let L = 0; for (let i = 1; i < l.nodes.length; i++) L += Math.hypot(...sub(l.nodes[i].p, l.nodes[i - 1].p)); return L })
  // Areoles are budgeted over the whole plant so a big clump does not drown in spines.
  const want = sk.limbs.reduce((s, l, i) => s + lens[i] * (l.ribs ?? o.ribs) / (l.nodes[0].r * o.gap), 0), spread = Math.max(1, want / ctx.count(850))
  sk.limbs.forEach((l, li) => {
    const n = l.ribs ?? o.ribs, L = lens[li], pts = curve(l.nodes.map(q => [...q.p, q.r, q.flex ?? 0, q.phase, q.t ?? 0]), Math.min(80, Math.max(ctx.k(24, 10), ctx.k(Math.round(5 * L / l.nodes.at(-1).r))))), fs = frames(pts.map(p => p.slice(0, 3)))
    const q = t => pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))], end = l.nodes.at(-1).r, dome = l.depth && !l.tipped ? 0 : end
    const bead = t => l.beads ? 0.5 + 0.5 * Math.sin(Math.PI * clamp(t * l.beads % 1)) ** 0.55 : 1
    const R = t => { const s = t * L, d = dome ? clamp((s - (L - dome)) / dome) : 0; return Math.max(end * 0.03, q(t)[3] * bead(t) * Math.sqrt(1 - d * d) * (1 + 0.25 * Math.exp(-s / (l.nodes[0].r * 0.8)) * (l.depth ? 0 : 1))) }
    const tw = o.twist * L / (l.nodes[0].r * 12), rib = a => Math.abs(Math.cos(a * n / 2)) ** o.sharp, fan = l.crest ?? (dome && !l.beads && rng.chance(l.depth ? 0.18 : 0.5) ? o.crest : 0), cr = t => fan * smooth(0.45, 0.95, t), wave = (a, t) => 1 + cr(t) * (2.6 * Math.abs(Math.cos(a)) ** 1.2 - 0.6) * (1 + 0.18 * Math.sin(a * 6 + t * 11))
    const valley = pal[o.valley]
    // A column is a stem, each ring about the point of the axis it belongs to: a part this tall would stretch on every beat.
    const axis = t => { let i = 0; while (i < fs.length - 1 && fs[i + 1].t <= t + 1e-9) i++; return fs[i].o }
    m.at()
    tube(m, fs, {
      sides: ctx.sides(Math.min(84, n * 4)), twist: tw, cap: 'point', keepRoot: true, radius: R, section: (a, t) => (1 - o.depth + o.depth * rib(a)) * wave(a, t),
      paint: (t, a, p) => { m.root(axis(t), UP, false); const c = q(t), k = rib(a), base = pal.stemAt(mix(0.25, 0.85, c[6])), crest = base.map((x, i) => mix(x, pal.top[i], 0.35)); m.bind(c[4], c[5]).flex(0).skin(0.12, 0.18 + o.wax * 0.3, o.wax).glow(); m.ink(ctx.mark(base.map((x, i) => mix(mix(valley[i] * 0.8, x, smooth(0.15, 0.7, k)), crest[i], k ** 6 * 0.6)), p, c[6]), ctx.ground(p) * (0.6 + 0.4 * k)) },
    })
    // Closed underneath where it stands on the ground, ribs and all.
    if (!l.depth) { const f0 = fs[0]; surface(m, ctx.sides(Math.min(84, n * 4)), 1, (u, v) => { const a = u * TAU, k = R(0) * (1 - o.depth + o.depth * rib(a)) * wave(a, 0) * v; return add(f0.o, add(mul(f0.x, Math.cos(a) * k), mul(f0.z, Math.sin(a) * k))) }, { loop: true, paint: () => m.root(f0.o, UP, false).ink(pal.stemAt(0.1), 0.4) }) }
    // Spine stars ride the rib crests, staggered rib to rib, all the way over the dome.
    const step = l.nodes[0].r * o.gap * spread
    for (let j = 0; j < n; j++) {
      for (let s = step * (0.6 + (j % 2) * 0.5); s < L - step * 0.2; s += step * mix(1, 0.6, clamp((s - (L - dome)) / Math.max(dome, 1e-6)))) {
        const t = s / L, i = Math.min(fs.length - 2, Math.round(t * (fs.length - 1))), f = fs[i], a = j / n * TAU + tw * t, rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), r = R(t) * wave(j / n * TAU, t), dr = (R(Math.min(1, t + 0.01)) - R(Math.max(0, t - 0.01))) / (0.02 * L)
        if (r < end * 0.08) continue
        const nn = norm(add(rad, mul(f.y, -dr))), c = q(t); m.bind(c[4], c[5]).flex(0)
        areole(ctx, m, add(f.o, mul(rad, r)), nn, f.y, S, Math.min(R(t) * 0.09, step * 0.26) * S.wool, f.o)
      }
    }
    // A woolly crown where the column is still growing.
    if (dome) { const e = fs.at(-1), c = q(1); m.at(WORLD).root(e.o, UP, false).bind(c[4], c[5]).flex(0); turned(m, mad(e.o, e.y, -end * 0.12), e.y, end * 0.3, [[1, 0], [1.1, 0.3], [0.7, 0.55], [0, 0.6]], { sides: 8, paint: v => m.skin(0.6, 0.05).ink(pal.thread, 0.8).glow(pal.glow2, v * S.glow * ctx.lit) }) }
  })
  m.at()
}

/** Flowers from the crown of a column: funnels of glossy petals on scaly tubes, ringed round the shoulder of the dome. */
ORGANS.cactusbloom = (ctx, m, f, R, tip) => {
  const o = ctx.once('cbloom', rng => ({ n: rng.int(1, 5), petals: rng.int(14, 24), long: rng.range(0.9, 1.6), tube: rng.range(0.3, 1.3), open: rng.range(0.4, 1), size: rng.range(0.45, 0.75) })), { rng, pal, lit } = ctx
  // Flowers stand on the dome itself (radius tip.r round its centre), sunk to the bottom of the rib valleys, never above them.
  const dome = tip?.r || R, sink = 1 - ctx.once('column', columnOptions).depth * 0.9
  const centre = mad(f.o, f.y, -dome), big = R > ctx.height * 0.12, n = Math.max(1, Math.round((o.n + (big ? 4 : 0)) * clamp(ctx.detail * 1.6, 0.35, 1)))
  for (let k = 0; k < n; k++) {
    const al = (k + rng.range(-0.2, 0.2)) / n * TAU, th = n > 1 ? rng.range(0.45, 0.75) * (big ? 0.7 : 1) : rng.range(0, 0.2), dir = norm(add(mul(f.y, Math.cos(th)), mul(add(mul(f.x, Math.cos(al)), mul(f.z, Math.sin(al))), Math.sin(th))))
    bloom(ctx, m, frame(mad(centre, dir, dome * sink), norm(add(dir, mul(f.y, 0.6)))), R * o.size * (big ? 0.42 : 1) * rng.range(0.8, 1.15), o)
  }
  m.at()
}
function bloom(ctx, m, F, R, o) {
  const { pal, rng, lit } = ctx, T = o.tube, ph = rng.next(), k = ctx.k(8, 4)
  m.at(F, R).skin(0.65, 0.5)
  turned(m, [0, -0.1, 0], UP, 0.32, [[0.7, 0], [0.8, T * 0.4 / 0.32], [1.1, T / 0.32 + 0.3]], { sides: ctx.sides(10), paint: v => m.flex(0.04, v * 0.3, ph).ink(pal.stemAt(0.6 + 0.3 * v), 0.6 + 0.4 * v).glow() })
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, h = T * (0.2 + 0.13 * i); turned(m, [Math.cos(a) * 0.3, h, Math.sin(a) * 0.3], norm([Math.cos(a), 1.2, Math.sin(a)]), 0.05, PROFILES.spine, { sides: 3, paint: () => m.ink(pal.backAt(0.4)).glow() }) }
  const petal = (b, w0, spine, color, glowAt) => { const r = [Math.cos(b), 0, Math.sin(b)], s = [-Math.sin(b), 0, Math.cos(b)]; surface(m, 5, k, (u, v) => { const x = (u * 2 - 1) * w0 * Math.sin(Math.PI * (0.05 + 0.95 * v) ** 0.65) ** 0.8, [rr, hh] = spine(v); return add(add(mul(r, rr - 0.12 * x * x / w0), mul(s, x)), [0, hh + 0.08 * x * x / w0, 0]) }, { thin: true, paint: (u, v) => m.flex(0.12, 0.4 + 0.6 * v, ph).ink(color(u, v), 0.55 + 0.45 * v).glow(pal.glow, glowAt(v) * lit) }) }
  const np = Math.max(8, Math.round(o.petals * clamp(ctx.detail * 1.5, 0.4, 1))), n2 = Math.round(np * 0.5), L = o.long, op = o.open
  for (let i = 0; i < n2; i++) petal(i / n2 * TAU + 0.3, 0.22, v => [0.3 + v * L * mix(0.55, 1, op), T + v * L * mix(0.8, 0.45, op) - v * v * 0.25 * op], (u, v) => pal.backAt(0.35 + 0.55 * v), () => 0)
  for (let i = 0; i < np - n2; i++) petal((i + 0.5) / (np - n2) * TAU, 0.2, v => [0.26 + v * L * mix(0.4, 0.85, op), T + v * L * mix(0.95, 0.6, op)], (u, v) => pal.discAt(0.3 + 0.7 * v).map(c => c * (0.88 + 0.12 * Math.cos((u - 0.5) * 16))), v => (1 - v) ** 3 * 0.35)
  for (let i = 0, n = ctx.detail < 0.3 ? 0 : ctx.count(30); i < n; i++) { const a = i * GOLDEN, rr = 0.06 + 0.16 * ((i * 7) % 5) / 5, top = T + 0.35 + 0.25 * rng.next(); tube(m, [[Math.cos(a) * rr, T * 0.6, Math.sin(a) * rr], [Math.cos(a) * rr * 1.6, top, Math.sin(a) * rr * 1.6]], { sides: 3, radius: () => 0.012, cap: 'none', paint: t => m.flex(0.1, 0.5 + 0.5 * t, ph).ink(pal.threadAt(t)).glow() }); turned(m, [Math.cos(a) * rr * 1.6, top, Math.sin(a) * rr * 1.6], UP, 0.025, PROFILES.ball, { sides: 4, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.3 * lit) }) }
  const sty = T + 0.55; tube(m, [[0, T * 0.5, 0], [0, sty, 0]], { sides: 5, radius: () => 0.03, cap: 'none', paint: t => m.flex(0.1, 0.5 + 0.5 * t, ph).ink(pal.discAt(0.2)).glow() })
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; turned(m, [0, sty, 0], norm([Math.cos(a), 0.6, Math.sin(a)]), 0.02, [[1, 0], [1.2, 4], [0, 6]], { sides: 3, paint: () => m.flex(0.1, 1, ph).ink(pal.glow2).glow(pal.glow2, 0.7 * lit) }) }
}

// Body plans. Tips are crowns that carry flowers: size is the column's radius there.
const tipAt = (G, l, size) => { const e = l.nodes.at(-1); G.tips.push({ limb: l, node: e, p: e.p, dir: l.dir, r: e.r, depth: l.depth, size: size ?? e.r }); l.tipped = true }
/** A trunk that throws arms out sideways, each turning up into its own column. */
FORMS.cactusCandelabra = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a0 = rng.range(0, TAU), side = [-Math.sin(a0), 0, Math.cos(a0)]
  const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.15), H, { r0: r, r1: r * 0.86, steps: 14, wander: g.wander * 0.12, bend: [side, rng.range(-0.12, 0.12)], tip: false }); tipAt(G, trunk)
  const n = Math.max(0, Math.round(g.arms * rng.range(0.3, 0.6)))
  for (let i = 0; i < n; i++) {
    const t = mix(0.28, 0.68, (i + rng.next()) / Math.max(1, n)), f = G.at(trunk, t), a = a0 + i * GOLDEN * 1.3 + rng.range(-0.3, 0.3), ra = r * rng.range(0.62, 0.82), L = H * rng.range(0.3, 0.55) * (1.1 - t * 0.5), reach = r * rng.range(1.6, 2.8)
    const p0 = mad(f.p, flat(a), r * 0.3), elbow = mad(mad(f.p, flat(a), r + reach), UP, ra * 0.4), pts = curve([p0, mad(mad(f.p, flat(a), r * 0.6 + reach * 0.5), UP, -ra * 0.2), elbow, mad(elbow, UP, ra * 1.6), mad(mad(elbow, UP, L), flat(a), rng.range(-0.2, 0.4) * ra)], 20)
    const arm = limbOf(G, pts, ra, ra * 0.9, { from: f, depth: 1 }); tipAt(G, arm)
  }
  return G.done()
}
/** Many columns from one foot, like pipes of an organ, each a little bowed and its own height. */
FORMS.cactusOrgan = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.3)), r = H * g.girth * 0.65, a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, foot = [Math.cos(a) * q * r * Math.sqrt(n) * 0.95, 0, Math.sin(a) * q * r * Math.sqrt(n) * 0.95], L = H * mix(1, 0.45, q) * rng.range(0.8, 1.1), lean = q * mix(0.15, 0.45, g.spread)
    const r0 = r * rng.range(0.85, 1.1), pts = [foot, ...walk([foot[0], r0 * 1.3, foot[2]], out(a, lean + 0.3 * q), L - r0 * 1.3, 12, (d, t) => add(d, [0, 0.06 + 0.05 * t, 0]))], l = limbOf(G, pts, r0, r * 0.85)
    tipAt(G, l)
  }
  return G.done()
}
/** One great ribbed barrel, or a mother with pups huddled at her foot. */
FORMS.cactusBarrel = (rng, g) => {
  const G = new Grower(rng), H = g.height, R = H * 0.3, n = rng.chance(0.5) ? 1 : rng.int(2, 6), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const k = i ? rng.range(0.3, 0.6) : 1, r = R * k, a = a0 + i * GOLDEN * 1.6, d = i ? R * (0.95 + 0.25 * k) : 0, foot = [Math.cos(a) * d, -r * 0.04, Math.sin(a) * d], L = r * rng.range(1.4, 2.2)
    const l = limbOf(G, [foot, ...walk([foot[0], r * 0.35, foot[2]], out(a, i ? rng.range(0.12, 0.35) : 0), L - r * 0.35, 10)], r * 0.82, r * 0.9, { ribs: Math.round(rng.range(14, 26) * (0.7 + 0.3 * k)) })
    for (const nd of l.nodes) nd.r *= 1 + 0.32 * Math.sin(Math.PI * clamp(nd.u * 1.05)) ** 1.2
    tipAt(G, l, r * 0.85)
  }
  return G.done()
}
/** Round segments budding one from another, forking at the joints: a chain of green lanterns. */
FORMS.cactusChain = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 0.9, a0 = rng.range(0, TAU), seg = r * rng.range(2.6, 3.6)
  const grow = (p, d, segs, rad, lv, from) => {
    const L = seg * segs * (rad / r), pts = walk(p, d, L, segs * 6, (dd, t) => add(dd, [0, 0.025, 0])), l = limbOf(G, pts, rad, rad * 0.92, { from, depth: lv, beads: segs, ribs: rng.int(5, 9) })
    tipAt(G, l, rad * 0.9)
    if (lv < 2) for (let i = 0, k = rng.int(1, 2); i < k; i++) { const t = (rng.int(1, segs - 1) + 0) / segs, nd = l.nodes[Math.round(t * (l.nodes.length - 1))], a = a0 + rng.range(0, TAU); grow(nd.p, norm(add(out(a, rng.range(0.6, 1.1)), mul(d, 0.3))), Math.max(2, segs - rng.int(1, 2)), rad * 0.82, lv + 1, nd) }
  }
  for (let i = 0, k = rng.int(1, 3); i < k; i++) grow([0, 0, 0], out(a0 + i / k * TAU, k > 1 ? 0.35 : 0.08), rng.int(3, 5), r, 0)
  return G.done()
}

// ---------------------------------------------------------------- rosettes

const TYPES = {
  agave: { n: [18, 34], wide: [0.14, 0.2], thick: [0.45, 0.6], channel: 0.45, lift: [0.15, 1.3], curl: [-0.25, 0.15], teeth: [8, 16], tooth: 0.07, spine: 0.7, shape: 'lance', inner: 0.3, mast: 'panicle', wax: [0.25, 0.55] },
  aloe: { n: [14, 26], wide: [0.08, 0.12], thick: [0.5, 0.65], channel: 0.5, lift: [0.3, 1.2], curl: [-1, -0.45], teeth: [10, 18], tooth: 0.045, spine: 0, shape: 'lance', inner: 0.3, mast: 'raceme', wax: [0, 0.2] },
  echeveria: { n: [30, 60], wide: [0.22, 0.3], thick: [0.3, 0.42], channel: 0.15, lift: [0.25, 1.35], curl: [0.25, 0.75], teeth: [0, 0], spine: 0.12, shape: 'spoon', inner: 0.22, mast: 'arch', wax: [0.35, 0.7] },
  haworthia: { n: [14, 28], wide: [0.2, 0.27], thick: [0.55, 0.75], channel: 0.05, lift: [0.65, 1.4], curl: [-0.15, 0.3], teeth: [0, 0], spine: 0, shape: 'wedge', inner: 0.35, mast: 'arch', wax: [0, 0.1], window: 1 },
  aeon: { n: [40, 80], wide: [0.24, 0.32], thick: [0.12, 0.18], channel: 0.1, lift: [0.12, 1.3], curl: [0, 0.4], teeth: [0, 0], spine: 0, shape: 'spoon', inner: 0.18, mast: 'panicle', wax: [0, 0.15] },
}
const SHAPES = {
  lance: v => (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, v * 1.25 + 0.1)) ** 0.5) * (1 - v ** 2.2),
  spoon: v => Math.sin(Math.PI * (0.12 + 0.88 * v) ** 1.6) ** 0.5,
  wedge: v => (1 - v ** 1.5) ** 0.9 * (0.75 + 0.25 * Math.sin(Math.PI * v)) + 0.02,
}
export const rosetteOptions = (rng, plan) => {
  const type = rng.weighted(plan === 'rosetteTree' ? { aeon: 3, echeveria: 1 } : plan === 'rosetteClump' ? { echeveria: 3, haworthia: 2, aeon: 1, aloe: 0.5 } : plan === 'rosetteTower' ? { echeveria: 2, haworthia: 1, aeon: 1 } : { agave: 3, aloe: 2, echeveria: 2, haworthia: 1 }), T = TYPES[type], r = a => rng.range(a[0], a[1])
  return { type, ...T, n: rng.int(...T.n), wide: r(T.wide), thick: r(T.thick), lift0: T.lift[0] + rng.range(-0.1, 0.15), lift1: T.lift[1], curl: r(T.curl), teeth: rng.int(...T.teeth), wax: r(T.wax), angle: rng.chance(0.2) ? TAU * 2 / 5 + rng.range(0.03, 0.08) : GOLDEN, band: rng.chance(0.35), fleck: rng.chance(type === 'aloe' ? 0.75 : 0.2), blush: rng.range(0, type === 'echeveria' ? 0.9 : 0.4), mastH: rng.range(2.4, 5), seed: rng.range(0, 99) }
}
/** One fat leaf along pts: a lens cross-section with a channelled top and a keeled back, side its fixed width axis. youth 0 outer .. 1 inner. */
export function fatLeaf(ctx, m, pts, side, W, o, youth, fx, fine = 1) {
  const { pal, lit } = ctx, n = pts.length - 1, sh = SHAPES[o.shape], fs = pts.map((p, i) => { const T = norm(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)])); return { p, T, N: norm(cross(side, T)) } })
  const at = v => { const f = clamp(v) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, a = fs[i], b = fs[i + 1]; return { p: lerp3(a.p, b.p, u), T: norm(lerp3(a.T, b.T, u)), N: norm(lerp3(a.N, b.N, u)) } }
  const w = v => W * sh(v), th = v => W * o.thick * (1 - 0.55 * v) * (o.shape === 'spoon' ? 1 - v ** 4 : 1) + W * 0.02
  const P = (u, v) => { const a = u * TAU, s = Math.sin(a), f = at(v), x = w(v) * Math.cos(a), z = s > 0 ? th(v) * 0.55 * s ** 0.7 - o.channel * w(v) * 0.3 * s * s : -th(v) * (-s) ** 0.7; return add(add(f.p, mul(side, x)), mul(f.N, z)) }
  const young = pal.top, tipC = pal[o.blush > 0.5 ? 'throat' : 'rim']
  surface(m, ctx.sides(Math.round(12 * fine)), ctx.k(Math.round(12 * fine), 5), P, {
    loop: true, paint: (u, v, p) => {
      const a = u * TAU, s = Math.sin(a), edge = Math.abs(Math.cos(a)), top = s > 0, [f1] = cells(p[0] * 30 + o.seed, p[1] * 30, p[2] * 30)
      let c = pal.leafAt(0.2 + 0.55 * v).map((q, i) => mix(q, young[i], youth * 0.3) * (top ? 1 : 0.78))
      if (o.band) c = c.map((q, i) => mix(q, pal.rim[i], smooth(0.75, 0.95, edge) * 0.7))
      if (o.fleck || (o.window && !top)) c = c.map((q, i) => mix(q, pal.thread[i], smooth(0.16, 0.1, f1) * 0.8))
      c = c.map((q, i) => mix(q, tipC[i], o.blush * smooth(0.55, 1, v * 0.6 + edge * 0.5) * 0.85))
      const win = o.window && top ? smooth(0.5, 0.8, v) : 0, vein = win * smooth(0.85, 1, Math.abs(Math.cos(a * 7)))
      if (win) c = c.map((q, i) => mix(q, pal.thread[i], win * 0.55) * (1 - vein * 0.5))
      fx(v); m.skin(0.15 + win * 0.75, 0.2 + win * 0.6, o.wax * 0.6).ink(ctx.mark(c, p, 0.5), 0.45 + 0.55 * Math.min(1, v + 0.3 + youth * 0.3)).glow(pal.glow, win * (1 - vein) * 0.3 * lit)
    },
  })
  for (let j = 0; j < o.teeth; j++) for (const sx of [-1, 1]) {
    const v = mix(0.12, 0.9, (j + (sx > 0 ? 0.3 : 0.8)) / o.teeth), f = at(v), L = W * o.tooth * (1.2 - v * 0.5) * 6
    turned(m, add(f.p, mul(side, sx * w(v) * 0.97)), norm(add(add(mul(side, sx), mul(f.T, 0.55)), mul(f.N, 0.15))), L / 25, NEEDLE, { sides: 3, bend: q => mul(f.T, L * 0.3 * q * q), paint: q => { fx(v); m.skin(0.1, 0.4).ink(pal.base.map((x, i) => mix(x, pal.tip[i], q * 0.6)), 0.8).glow() } })
  }
  if (o.spine) { const f = at(1); turned(m, mad(f.p, f.T, -W * 0.05), f.T, W * o.spine / 25 * 6, NEEDLE, { sides: 4, paint: q => { fx(1); m.skin(0.1, 0.5).ink(pal.base.map((x, i) => mix(x, pal.tip[i], q * 0.4)), 0.8).glow() } }) }
}

/** A rosette: leaves on the golden angle (or a five-row spiral), old ones low and long, young ones small and upright at the heart. Grows along +y. */
ORGANS.rosette = (ctx, m, f, R, tip) => {
  const o = ctx.once('rosette', rng => rosetteOptions(rng, ctx.genome.form)), { rng } = ctx, n = Math.max(6, Math.round(o.n * (tip?.youth ? mix(1, 0.55, tip.youth) : 1) * mix(0.5, 1, clamp(ctx.detail * 1.4)))), ph = rng.next(), fine = clamp(R / (ctx.height * 0.3), 0.45, 1)
  m.at(f, R)
  for (let i = 0; i < n; i++) {
    const k = i / n, th = i * o.angle + rng.range(-0.03, 0.03), L = mix(1, o.inner, k ** 0.85), e0 = mix(o.lift0, o.lift1, k ** 0.8), rad = [Math.cos(th), 0, Math.sin(th)], side = [-Math.sin(th), 0, Math.cos(th)]
    const pts = []; let p = add(mul(rad, 0.05 * (1 - k)), [0, 0.12 * k ** 1.5 * (1 + o.thick), 0])
    const keel = R * (L * o.wide * (o.thick * 0.7 + Math.sqrt(Math.max(0, 1 - f.y[1] ** 2))) + 0.01), wy = q => f.o[1] + R * (f.x[1] * q[0] + f.y[1] * q[1] + f.z[1] * q[2])
    // Leaves that bow down rest on the ground instead of passing through it.
    for (let j = 0; j <= 10; j++) { const y = wy(p); pts.push(y < keel && f.y[1] > 0.3 ? [p[0], p[1] + (keel - y) / (R * f.y[1]), p[2]] : p); const e = e0 + o.curl * (j / 10) * (1 - 0.6 * k); p = add(p, add(mul(rad, Math.cos(e) * L / 10), [0, Math.sin(e) * L / 10, 0])) }
    fatLeaf(ctx, m, pts, side, L * o.wide, o, k, v => m.flex(0.035 * L, v, ph + i * 0.13), fine * (0.7 + 0.3 * L))
  }
  if (tip?.mast ?? rng.chance(0.25)) mast(ctx, m, o, ph)
  m.at()
}
const TUBE = [[0.3, 0], [0.42, 1.5], [0.5, 3], [0.66, 4], [0.5, 4.3], [0, 4.4]]
/** A flower mast from the heart of the rosette: a branched candelabra of upright tufts, or spikes of hanging tubes. */
function mast(ctx, m, o, ph) {
  const { rng, pal, lit } = ctx, arch = o.mast === 'arch', Hm = arch ? o.mastH * 0.4 : o.mastH, lean = arch ? rng.range(0.6, 1.1) : rng.range(0, 0.15), a0 = rng.range(0, TAU), d0 = [Math.cos(a0), 0, Math.sin(a0)]
  // The mast is a stalk several times the rosette's width: a stem that bends, not a part that would stretch on every beat.
  const pts = curve([[0, 0.05, 0], mad([0, Hm * 0.4, 0], d0, Hm * lean * 0.15), mad([0, Hm * (arch ? 0.75 : 0.85), 0], d0, Hm * lean * 0.5), mad([0, Hm * (arch ? 0.7 : 1), 0], d0, Hm * lean * 0.9)], 18), sw = Hm * 0.07
  const fs = frames(pts), at = t => fs[Math.min(fs.length - 1, Math.round(t * (fs.length - 1)))], rad = t => (arch ? 0.025 : 0.06) * (1.2 - 0.7 * t)
  tube(m, pts, { sides: ctx.sides(8), radius: rad, cap: 'round', keepRoot: true, paint: t => m.root(at(t).o, UP, false).flex(sw, t, ph).skin(0.2, 0.3).ink(pal.leafAt(0.3 + 0.5 * t), 0.6 + 0.4 * t).glow() })
  // Spines, branches and flowers are part of the mast, rooted on it, so they go where it goes.
  for (let t = 0.12; t < 0.6; t += 0.07) { const f = at(t), a = t * 31; m.root(f.o, UP, false); turned(m, f.o, norm(add(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), mul(f.y, 1.4))), arch ? 0.012 : 0.03, PROFILES.spine, { sides: 3, paint: () => m.flex(sw, t, ph).ink(pal.backAt(0.4)).glow() }) }
  const flower = (p, d, s, t, open, r = at(t).o) => (m.root(r, UP, false), turned(m, p, d, s, TUBE, { sides: ctx.sides(6), paint: v => m.flex(sw, t, ph).skin(0.5, 0.45).ink(pal.discAt(mix(0.05, open ? 0.95 : 0.6, v)).map((c, i) => mix(c, pal.throat[i], (1 - v) * 0.5)), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.85 && open ? 0.5 * lit : 0) }))
  if (o.mast === 'panicle') {
    const k = ctx.count(rng.int(6, 11))
    for (let i = 0; i < k; i++) {
      const t = mix(0.55, 0.97, i / k), f = at(t), a = i * GOLDEN, d = norm(add(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), mul(f.y, 0.25))), L = Hm * 0.2 * (1.1 - t * 0.6), e = add(mad(f.o, d, L), [0, L * 0.25, 0])
      const br = [f.o, mad(f.o, d, L * 0.55), e]
      tube(m, br, { sides: 4, radius: () => 0.018, cap: 'round', keepRoot: true, paint: u => m.root(u < 0.5 ? lerp3(br[0], br[1], u * 2) : lerp3(br[1], br[2], u * 2 - 1), d, false).flex(sw, t, ph).ink(pal.leafAt(0.6)).glow() })
      // The tuft stands on the end of its branch.
      for (let j = 0, nf = ctx.count(12); j < nf; j++) { const b = j * GOLDEN, q = Math.sqrt((j + 0.5) / nf), dd = norm([Math.cos(b) * q, 1.1 - q * 0.4, Math.sin(b) * q]); flower(mad(e, dd, 0.004), dd, 0.04, t, true, e) }
    }
  } else {
    const nf = ctx.count(arch ? 18 : 46)
    for (let j = 0; j < nf; j++) { const q = j / nf, t = mix(arch ? 0.55 : 0.66, 0.99, q), f = at(t), a = j * GOLDEN, out2 = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), open = q < 0.7, d = norm(add(mul(out2, 0.6), mul(UP, open ? -0.9 : 0.6))); flower(mad(f.o, out2, rad(t) * 0.7), d, (arch ? 0.035 : 0.055) * (open ? 1 : 0.7), t, open) }
  }
}

/** Leaves stacked up a stem in pairs at right angles, or on the spiral: a tower of rosette. */
KINDS.leafy = (ctx, m, l) => {
  const o = ctx.once('rosette', rng => rosetteOptions(rng, ctx.genome.form)), { rng, pal } = ctx, nodes = l.nodes, N = nodes.length, L0 = l.leaf, pairs = l.pairs, n = Math.round(l.count)
  // The stem the leaves are stacked on, so the tower is one plant and not leaves hanging round an empty axis.
  m.skin(0.2, 0.3); limbTube(ctx, m, l, { sides: 10, dense: 2, color: (t, T) => pal.leafAt(0.15 + 0.3 * t) })
  const W = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }
  for (let i = 0; i < n; i++) {
    const k = i / n, j = Math.min(N - 2, Math.floor(k * (N - 1))), u = k * (N - 1) - j, a = nodes[j], b = nodes[j + 1], c = lerp3(a.p, b.p, u), r = mix(a.r, b.r, u), T = norm(sub(b.p, a.p)), x0 = norm(cross(T, [0.3, 0, 1])), z0 = cross(x0, T)
    for (let q = 0; q < (pairs ? 2 : 1); q++) {
      const th = pairs ? Math.floor(i) * Math.PI / 2 + q * Math.PI : i * GOLDEN, rad = add(mul(x0, Math.cos(th)), mul(z0, Math.sin(th))), side = cross(T, rad), Lk = L0 * mix(1, 0.3, k ** 1.4), e0 = mix(o.lift0 + 0.2, 1.1, k ** 1.2)
      const pts = []; let p = mad(c, rad, r * 0.6)
      for (let s = 0; s <= 8; s++) { pts.push(p); const e = e0 + o.curl * 0.6 * s / 8; p = add(p, add(mul(rad, Math.cos(e) * Lk / 8), mul(T, Math.sin(e) * Lk / 8))) }
      const fl = mix(a.flex ?? 0, b.flex ?? 0, u), ph = a.phase
      // Each leaf is part of the stem it grows from: a stem rooted at its node, so it breathes with it.
      m.at(W).root(c, T, false)
      fatLeaf(ctx, m, pts, side, Lk * o.wide * (pairs ? 1.5 : 1), o, k, v => m.bind(fl, ph).flex(0.03 * Lk, v, ph + i * 0.1))
    }
  }
  m.at().bind(nodes.at(-1).flex ?? 1, nodes[0].phase).flex(0)
}

// Body plans: tips are rosettes facing up; size is the rosette's radius.
const rosetteTip = (G, l, size, extra = {}) => { const e = l.nodes.at(-1); G.tips.push({ limb: l, node: e, p: e.p, dir: norm(add(l.dir, [0, 2, 0])), r: e.r, depth: l.depth, size, ...extra }) }
/** One great rosette, sometimes towering into a mast, with pups crowding its skirt. */
FORMS.rosetteSingle = (rng, g) => {
  const G = new Grower(rng), H = g.height, R = H * 0.5, a0 = rng.range(0, TAU)
  rosetteTip(G, limbOf(G, [[0, -0.02 * R, 0], [0, 0.01 * R, 0]], R * 0.1, R * 0.1, { kind: 'socket' }), R, { mast: rng.chance(0.5) })
  for (let i = 0, k = rng.chance(0.6) ? rng.int(1, 6) : 0; i < k; i++) { const a = a0 + i * GOLDEN * 1.7, d = R * rng.range(0.85, 1.25), p = [Math.cos(a) * d, 0, Math.sin(a) * d], s0 = [Math.cos(a) * R * 0.3, 0, Math.sin(a) * R * 0.3], l = limbOf(G, [s0, mad(lerp3(s0, p, 0.5), UP, R * 0.03), p], R * 0.03, R * 0.02, { kind: 'runner' }); G.tips.push({ limb: l, node: l.nodes.at(-1), p, dir: out(a, 0.35), r: 0, depth: 1, size: R * rng.range(0.22, 0.4), youth: rng.range(0.3, 0.8), mast: false }) }
  // Runners lie on the ground: they and the pups on them barely sway, though they are the plant's longest limbs.
  const sk = G.done(); for (const l of sk.limbs) if (l.kind === 'runner') for (const n of l.nodes) n.flex *= 0.1
  for (const t of sk.tips) t.flex = t.node.flex
  return sk
}
/** Rosettes packed in a mound, big at the heart and young round the edge, some lifted on short stems. */
FORMS.rosetteClump = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.2)), a0 = rng.range(0, TAU), Rm = H * 0.25
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, R = Rm * mix(1.1, 0.5, q) * rng.range(0.85, 1.1), d = q * Rm * Math.sqrt(n) * 0.72, rise = (1 - q) ** 2 * Rm * rng.range(0.1, 0.7)
    const foot = [Math.cos(a) * d, 0, Math.sin(a) * d], l = limbOf(G, walk(foot, out(a, q * 0.5), rise + Rm * 0.03, 4), R * 0.12, R * 0.1, { kind: 'vine' })
    rosetteTip(G, l, R, { youth: q * 0.6, mast: i < 2 && rng.chance(0.35) })
    G.tips.at(-1).dir = norm(add(out(a, q * 0.8), [0, 0.2, 0]))
  }
  return G.done()
}
/** A branching succulent tree with a rosette at the end of every branch. */
FORMS.rosetteTree = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a0 = rng.range(0, TAU), levels = rng.int(2, 3)
  const grow = (p, d, L, rad, lv, from) => {
    const l = G.limb(p, d, L, { r0: rad, r1: rad * 0.8, steps: 8, wander: g.wander * 0.6, rise: 0.4, depth: lv, from, tip: false }); l.kind = 'vine'
    if (lv >= levels) return rosetteTip(G, l, H * rng.range(0.15, 0.22) * (1 - lv * 0.12), { mast: rng.chance(0.05) })
    const e = l.nodes.at(-1), k = lv === 0 ? rng.int(2, 4) : rng.chance(0.4) ? 3 : 2
    for (let i = 0; i < k; i++) grow(e.p, norm(add(l.dir, mul(out(a0 + i / k * TAU + lv + rng.range(-0.4, 0.4), 1.4), mix(0.7, 1.3, g.spread)))), L * 0.72, rad * 0.72, lv + 1, e)
  }
  grow([0, 0, 0], out(a0, g.lean * 0.3), H * (levels > 1 ? 0.38 : 0.5), r, 0)
  return G.done()
}
/** Towers of leaves stacked in crossed pairs or on the spiral, shrinking as they rise. */
FORMS.rosetteTower = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = rng.int(1, 4), a0 = rng.range(0, TAU), pairs = rng.chance(0.55)
  for (let i = 0; i < n; i++) { const a = a0 + i * GOLDEN * 1.3, d = i ? H * rng.range(0.15, 0.3) : 0, L = H * (i ? rng.range(0.45, 0.75) : 1), l = limbOf(G, walk([Math.cos(a) * d, 0, Math.sin(a) * d], out(a, i ? 0.25 : 0.04), L, 10, (dd, t) => add(dd, [0, 0.03, 0])), H * 0.025, H * 0.012, { kind: 'leafy', leaf: H * 0.22 * (i ? 0.8 : 1), pairs, count: (pairs ? 0.55 : 1) * rng.range(22, 34) * (i ? 0.7 : 1) }) }
  return G.done()
}
