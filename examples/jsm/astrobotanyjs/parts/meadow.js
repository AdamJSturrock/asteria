// Shared kit for the meadow families: walked curves, blades, leaves, and a build that still honours the genome's parts,
// so a cross that hands one of these families a foreign stem or head keeps working.
import { add, clamp, cross, curve, dist, dot, frame, lerp, mad, mix, mul, norm, rotate, sub, TAU } from '../core/math.js'
import { frames, surface, tube } from '../core/shapes.js'
import { FORMS } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { GROWTHS } from './growths.js'
import { ORGANS } from './organs.js'

export const UP = [0, 1, 0], DOWN = [0, -1, 0]
/** A count that shapes the silhouette: thinned far less than ctx.count() when detail drops. */
export const few = (ctx, n, keep = 0.45) => Math.max(1, Math.round(n * mix(keep, 1, clamp(ctx.detail))))
/** Heading at azimuth a, tilted e from the vertical. */
export const out = (a, e) => [Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)]
/** Horizontal unit vector square to azimuth a. */
export const across = a => [-Math.sin(a), 0, Math.cos(a)]
/** Walk n steps over length L from p along d; turn(t, d, p) returns the next heading. Points never sink below `ground`. */
export function walk(p, d, L, n, turn, ground = -1) {
  const pts = [p]; d = norm(d)
  for (let i = 1; i <= n; i++) {
    if (turn) d = norm(turn(i / n, d, p))
    p = mad(p, d, L / n)
    if (p[1] < ground) { p = [p[0], ground, p[2]]; d = norm([d[0], Math.max(0, d[1]), d[2]]) }
    pts.push(p)
  }
  return pts
}
/** Point and heading at fraction t of a polyline. */
export function along(pts, t) {
  const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i
  return { p: lerp(pts[i], pts[i + 1], u), d: norm(sub(pts[i + 1], pts[i])) }
}
/** Unit vector square to d, turned by angle a about it. */
export const around = (d, a, hint = UP) => { let x = cross(d, hint); if (dot(x, x) < 1e-6) x = cross(d, [1, 0, 0]); x = norm(x); return norm(add(mul(x, Math.cos(a)), mul(cross(d, x), Math.sin(a)))) }
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]

// Columns across a blade: narrow strips at the margins so a lit edge reads as a line, not a smear.
const ACROSS = { 2: [-1, 0, 1], 4: [-1, -0.82, 0, 0.82, 1], 6: [-1, -0.86, -0.45, 0, 0.45, 0.86, 1] }
/**
 * A blade or strap along a path. width(t) half width in metres, side: the across direction at the root (kept square to the path),
 * fold: V keel as a share of the half width (edges lift), cup: rounded section, twist: radians root to tip, cols 2 | 4 | 6.
 * paint(e, t, p, n, x) with e 0 on the midrib .. 1 at the margin, x -1..1 across. Returns its rows; rows.edge(t, x) finds a point on it.
 * stem: the blade is the plant's own body (a grass leaf from the soil), so it swells about its midrib like a stem and what
 * sits on it rides it; otherwise a loose blade is a part that grows from its foot.
 */
export function blade(m, pts, { width, side, fold = 0, cup = 0, twist = 0, cols = 4, paint, thin = true, wave, stem = false }) {
  const fs = frames(pts), X = ACROSS[cols]; let s = side
  if (!m.held && !stem) m.root(fs[0].o, fs[0].y)
  const rows = fs.map(f => { s = norm(sub(s, mul(f.y, dot(s, f.y)))); const w = twist ? rotate(s, f.y, twist * f.t) : s; return { o: f.o, w, n: cross(w, f.y), t: f.t, W: width(f.t) } })
  const nv = rows.length - 1
  rows.edge = (t, x) => { const r = rows[Math.round(clamp(t) * nv)], k = r.W * x, h = r.W * Math.abs(x) * fold; return { p: [r.o[0] + r.w[0] * k + r.n[0] * h, r.o[1] + r.w[1] * k + r.n[1] * h, r.o[2] + r.w[2] * k + r.n[2] * h], w: r.w, n: r.n } }
  surface(m, cols, nv, (u, v) => {
    const r = rows[Math.round(v * nv)], x = X[Math.round(u * cols)], k = r.W * x, h = r.W * (Math.abs(x) * fold + x * x * cup + (wave ? wave(x, r.t) : 0))
    return [r.o[0] + r.w[0] * k + r.n[0] * h, r.o[1] + r.w[1] * k + r.n[1] * h, r.o[2] + r.w[2] * k + r.n[2] * h]
  }, { thin, paint: (paint || stem) && ((u, v, p, n) => { const x = X[Math.round(u * cols)], j = Math.round(v * nv); if (stem) m.root(rows[j].o, fs[j].y, false); paint?.(Math.abs(x), rows[j].t, p, n, x) }) })
  return rows
}

/**
 * A leaf blade in frame f: grows along +y, across along x, its face towards +z. L length, W greatest half width (metres).
 * outline(v) half width 0..1 along the leaf, bend: midrib curl in radians (positive rolls the tip back over -z),
 * fold: V across, cup: rounded across, height(x, v): extra relief in units of W (quilting, ruffles, veins).
 * paint(x, v, p, n) with x -1..1 across.
 */
export function lamina(m, f, L, W, { outline, nu = 6, nv = 10, bend = 0, fold = 0, cup = 0, height, paint, thin = true, droop = 0 }) {
  const spine = [], step = L / nv; let y = 0, z = 0
  for (let j = 0; j <= nv; j++) { const v = j / nv, a = bend * v + droop * v * v; spine.push({ y, z, c: Math.cos(a), s: Math.sin(a) }); y += Math.cos(a) * step; z -= Math.sin(a) * step }
  const back = inside(m, f)
  const b = surface(m, nu, nv, (u, v) => {
    const q = spine[Math.round(v * nv)], x = u * 2 - 1, w = outline(v) * W, lift = W * (Math.abs(x) * fold + x * x * cup + (height ? height(x, v) : 0)) * Math.min(1, outline(v) * 3)
    return [x * w, q.y + q.s * lift, q.z + q.c * lift]
  }, { thin, paint: paint && ((u, v, p, n) => paint(u * 2 - 1, v, p, n)) })
  back()
  return b
}
/** Enter frame f inside whatever frame the mesh is in now (an organ's, say); returns a function that steps back out.
 *  Inside an organ the leaf keeps the organ's pivot, so the two beat and grow as one body. */
function inside(m, f) {
  const pf = m.f, pk = m.k, held = m.held, r = [...m.r], part = m.part
  m.at({ o: m.world(f.o), x: m.worldDir(f.x), y: m.worldDir(f.y), z: m.worldDir(f.z) }, pk)
  if (held) { m.r = [...r]; m.part = part } // a copy: at() writes the pivot in place
  return () => { m.at(pf, pk); if (held) { m.r = [...r]; m.part = part } }
}

/**
 * A palmate or fan leaf in frame f: radiates from f.o over +-spread radians about +y, face +z. R radius in metres.
 * edge(s) radius share at s -1..1 across (lobes, fingers, scallops), cup lifts the rim, wave ruffles it. paint(s, r, p, n).
 */
export function palm(m, f, R, { spread = 1, edge = () => 1, nu = 8, nv = 3, cup = 0, wave = 0, waves = 5, paint, thin = true }) {
  const back = inside(m, f)
  surface(m, nu, nv, (u, v) => { const s = u * 2 - 1, a = s * spread, r = R * v * edge(s), lift = R * v * v * (cup + wave * Math.sin(s * waves * Math.PI)); return [Math.sin(a) * r, Math.cos(a) * r, lift] }, { thin, paint: paint && ((u, v, p, n) => paint(u * 2 - 1, v, p, n)) })
  back()
}

/**
 * A grid sheet like surface(), but quads where mask(u, v) is true are left out: real holes, notches and sinuses.
 * pos(u, v) local point; paint(u, v, p, n). Always thin (drawn from both sides).
 */
export function sheet(m, nu, nv, pos, { mask, paint }) {
  const cols = nu + 1, P = [], N = []
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(pos(i / nu, j / nv))
  const at = (i, j) => P[clamp(j, 0, nv) * cols + clamp(i, 0, nu)]
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const n = cross(sub(at(i, j + 1), at(i, j - 1)), sub(at(i + 1, j), at(i - 1, j))), l = Math.hypot(...n); N.push(l > 1e-12 ? mul(n, 1 / l) : [0, 0, 1]) }
  // only the corners of kept quads are written: a point left alone inside a hole would be a loose speck of the plant
  const quads = [], used = new Int32Array(P.length).fill(-1)
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (mask?.((i + 0.5) / nu, (j + 0.5) / nv)) continue; const a = j * cols + i; quads.push(a); for (const k of [a, a + cols, a + cols + 1, a + 1]) used[k] = 0 }
  m.thin(true)
  for (let k = 0; k < P.length; k++) { if (used[k] < 0) continue; const p = P[k], n = N[k]; paint?.((k % cols) / nu, Math.floor(k / cols) / nv, p, n); used[k] = m.v(p[0], p[1], p[2], n[0], n[1], n[2]) }
  for (const a of quads) m.quad(used[a], used[a + cols], used[a + cols + 1], used[a + 1])
  m.thin(false)
}

/**
 * A limb's stem drawn exactly as limbTube draws it, but every ring pivots on its own centre and sways with its own spot, however
 * unevenly the limb's nodes are spaced (a coiled frond, a cane bent into a hoop). limbTube finds a ring's pivot by node count
 * rather than by length, so on such limbs the pivot sits off the ring and the stem lurches when it breathes, dragging
 * everything riding it. Options as limbTube: sides, dense, swell(t, T), color(t, T, a, p), glow(t, T, a, p) and tube's.
 * Returns the ring centres, so parts can be seated on a ring.
 */
export function stemTube(ctx, m, l, { sides = 10, dense = 2, swell, color, glow, ...opts } = {}) {
  const pts = curve(l.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), Math.max(4, Math.round((l.nodes.length - 1) * dense * ctx.fine)))
  const look = (t, k) => { const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return mix(pts[i][k], pts[i + 1][k], f - i) } // limbTube's own mapping
  const fs = frames(pts.map(p => p.slice(0, 3))), row = new Map(fs.map((f, i) => [f.t, i])), at = t => row.get(t) ?? fs.length - 1
  m.at()
  tube(m, fs, {
    sides: ctx.sides(sides), cap: 'round', keepRoot: true, ...opts,
    radius: t => look(t, 3) * (swell ? swell(t, look(t, 6)) : 1),
    paint: (t, a, p) => { const i = at(t), T = look(t, 6); m.root(fs[i].o, fs[i].y, false).bind(pts[i][4], pts[i][5]).flex(0); const g = glow?.(t, T, a, p); g ? m.glow(g[0], g[1]) : m.glow(); m.ink(ctx.mark(color ? color(t, T, a, p) : ctx.pal.stemAt(T), p, T), ctx.ground(p)) },
  })
  return fs.map(f => f.o)
}
/** The ring centre nearest p, so a part set there rides that ring (stems remember their rings in limb.rings). */
export const seat = (l, p) => { if (!l.rings) return p; let best = Infinity, at = p; for (const o of l.rings) { const d = dist(o, p); if (d < best) { best = d; at = o } } return at }

/**
 * A far twig: a thin stem through the limb's own nodes, ending in a point. It bends where the limb bends, so leaves and fruit
 * set on the nodes stay on it, and it swells about its axis like any stem. color(T) per ring, ao baked occlusion.
 */
export function spine(ctx, m, l, color, { sides = 3, ao = 0.8 } = {}) {
  const N = l.nodes, n = N.length - 1, at = t => { const f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)); return [N[i], N[i + 1], f - i] }
  m.at() // closed at its foot too: it starts as a point inside the limb it grows from
  tube(m, [N[0].p, lerp(N[0].p, N[1].p, 0.15), ...N.slice(1).map(q => q.p)], {
    sides, cap: 'point', keepRoot: true, radius: t => { const [a, b, u] = at(t); return mix(a.r, b.r, u) * Math.min(1, t * n / 0.15) },
    paint: (t, ang, p) => { const [a, b, u] = at(t); m.root(lerp(a.p, b.p, u), UP, false).bind(mix(a.flex, b.flex, u), (u < 0.5 ? a : b).phase).flex(0).glow().ink(color(mix(a.t, b.t, u)), ao * ctx.ground(p)) },
  })
}

/** Draw several pieces (a leaf and its leaflets) as one part pivoting at world point p, heading axis, so they beat, open and
 *  close as one. Points are then given relative to p: returns that conversion. Step out with m.at(). */
export function hold(m, p, axis) { m.at({ o: p, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }).root([0, 0, 0], norm(axis)); return q => sub(q, p) }

/** A guard for points written in the mesh's current frame: anything that would sink below world height gy is lifted to it. */
export function soilGuard(m, gy) {
  const f = m.f, k = m.k, up = [f.x[1], f.y[1], f.z[1]], l2 = up[0] ** 2 + up[1] ** 2 + up[2] ** 2
  return p => { const wy = f.o[1] + k * (f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2]); return wy >= gy || l2 < 1e-9 ? p : add(p, mul(up, (gy - wy) / (k * l2))) }
}

/** Heads at the skeleton's tips, largest stems first; `gap` in head radii keeps them out of each other. */
export function heads(ctx, m, sk, { gap = 0.6, size = 1, mix: shuffle = false, most } = {}) {
  // `most` caps the count by detail; fewer heads come out larger, so a cloud of them keeps its mass far away
  const tips = [...sk.tips].sort((a, b) => b.r - a.r || b.p[1] - a.p[1]), n = Math.max(1, Math.min(most ? Math.round(most(ctx.detail)) : 1e9, Math.round(tips.length * (ctx.g.tipCount ?? 1))))
  const R = size * ctx.height * ctx.family.headSize * (ctx.g.tipSize ?? 1) / Math.max(1, Math.sqrt(n) * 0.42), r = ctx.fork('heads').rng, kept = []
  // fruit on a bush should spread over all of it, not crowd the thickest branch: shuffle before choosing
  if (shuffle) { const o = ctx.fork('order').rng; for (let i = tips.length - 1; i > 0; i--) { const j = Math.floor(o.next() * (i + 1)); [tips[i], tips[j]] = [tips[j], tips[i]] } }
  for (const t of tips.slice(0, n)) if (!kept.some(q => dist(q.p, t.p) < R * gap)) kept.push(t)
  kept.forEach((t, i) => { m.at().bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('head' + i), m, frame(t.p, t.dir), R * r.range(0.8, 1.15), t) })
  m.at()
}

/** The meadow build: skeleton from the genome's form, the family's own body, then the genome's stem, cover, growth and heads. */
export const meadowBuild = (body, { before, after, gap, size, mix, most } = {}) => (ctx, m) => {
  const sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height })
  before?.(ctx.fork('before'), m, sk)
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); body?.(ctx.fork('body'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk, { gap, size, mix, most })
  m.at().flex(0).glow(); after?.(ctx.fork('after'), m, sk)
  m.at()
}
export { TAU }
