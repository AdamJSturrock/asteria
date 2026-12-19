// Solids: the primal shapes grown as plants.
import { add, clamp, cross, curve, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, tube, turned } from '../core/shapes.js'
import { box, lathe, round, SOLIDS } from './geometric.js'
import { crown, crownOptions } from './crown.js'
import { embryo } from './swell.js'
import { stockRoots } from './geometric-crystal.js'
import { ride } from './ride.js'

const UP = [0, 1, 0], frac = x => x - Math.floor(x)
/** Extent of each solid below and above its middle along its own axis, in its radii. */
export const REACH = { sphere: [1, 1], cube: [0.8, 0.8], cone: [0.7, 1.1], cylinder: [0.9, 0.9], disc: [0.2, 0.2], bicone: [1.1, 1.1], dome: [0.25, 0.75] }
const e = 0.05, arc = (a0, a1, n, r = 1, y = 0) => Array.from({ length: n + 1 }, (_, i) => { const b = mix(a0, a1, i / n); return [Math.cos(b) * r, Math.sin(b) * r + y] })
const PROF = {
  sphere: arc(-Math.PI / 2, Math.PI / 2, 14).map(([r, h]) => [r, h, 0, Math.abs(h) < 0.08 ? 1 : 0]),
  cylinder: [[0, -0.9], [1 - e, -0.9, 1, 1], [1, -0.9 + e, 1, 1], [1, 0.9 - e, 1, 1], [1 - e, 0.9, 1, 1], [0, 0.9]],
  disc: [[0, -0.2], [1 - e, -0.2, 1, 1], [1, -0.2 + e, 1, 1], [1, 0.2 - e, 1, 1], [1 - e, 0.2, 1, 1], [0, 0.2]],
  cone: [[0, -0.7], [1 - e, -0.7, 1, 1], [1, -0.7 + e, 1, 1], [0, 1.1]],
  bicone: [[0, -1.1], [1, 0, 1, 1], [0, 1.1]],
  dome: [[0, -0.25], [1 - e, -0.25, 1, 1], ...arc(0, Math.PI / 2, 9, 1, -0.25).map(([r, h], i) => [r, h, i === 0 ? 1 : 0, i === 0 ? 1 : 0])],
}
/** One primal solid of radius 1 along +y of the current frame, middle at the origin. paint(edge 0..1, p, n). */
export function primal(ctx, m, kind, paint) {
  if (kind === 'cube') return box(m, [0.8, 0.8, 0.8], 0.06, (edge, q, p, n) => paint(edge, p, n), ctx.detail < 0.5 ? 1 : 2)
  lathe(m, round(ctx.sides(kind === 'sphere' ? 26 : 22)), PROF[kind], { paint: (q, at, p, n) => paint(q[3] ?? 0, p, n) })
}

/** A frame that stands a cube on one corner: its long diagonal upright, turned by yaw. */
const DIAG = norm([1, 1, 1]), TILT = norm(cross(DIAG, UP)), TILTA = Math.acos(DIAG[1])
const corner = (c, yaw) => { const r = v => rotate(rotate(v, TILT, TILTA), UP, yaw); return { o: c, x: r([1, 0, 0]), y: r([0, 1, 0]), z: r([0, 0, 1]) } }

/** Primals: spheres, cubes, cones and cylinders threaded on stalks, balanced in cairns, hung in mobiles, held up in umbels. */
export function orbfield(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['threaded', 'cairn', 'mobile', 'umbel', 'threaded']))
  const words = ctx.once('words', r => { const all = ['sphere', 'cube', 'cone', 'cylinder', 'disc', 'bicone']; const w = [r.pick(['sphere', 'sphere', 'cube'])]; while (w.length < r.int(2, 4)) { const k = r.pick(all); if (!w.includes(k)) w.push(k) } return w })
  const look = ctx.once('look', r => ({ glass: r.chance(0.4), gloss: r.range(0.3, 0.9), pearl: r.chance(0.4) ? r.range(0.3, 0.8) : 0, tones: [r.next(), r.next(), r.next()] }))
  // Two hue families and an accent, one per kind of solid; seams carry the light.
  const tone = (k, t) => { const i = words.indexOf(k) % 3, x = clamp(look.tones[i] * 0.5 + t * 0.5); return i === 0 ? pal.discAt(x) : i === 1 ? pal.backAt(x) : pal.nubAt(0.3 + x * 0.7) }
  const solid = (k, f, s, t, flexAt, glowing = 0) => {
    const c = tone(words.includes(k) ? k : words[0], t), clear = k === 'sphere' && look.glass && glowing >= 0 && rng.chance(0.5)
    if (clear) { m.at(f, s * 0.42); flexAt(); primal(ctx, m, 'sphere', () => m.skin(0.6, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit)) }
    m.at(f, s); flexAt()
    if (clear) lathe(m, round(ctx.sides(26)), PROF.sphere, { glass: true, paint: (q, at, p, n) => m.skin(0.9, 1, 0.4).ink(c).glow(pal.glow, smooth(0.5, 1, q[3] ?? 0) * 0.5 * ctx.lit) })
    else primal(ctx, m, k, (edge, p, n) => m.skin(0.25, look.gloss, look.pearl).ink(c.map(x => x * (0.75 + 0.3 * (n[1] * 0.5 + 0.5))), 0.7 + 0.3 * (n[1] * 0.5 + 0.5)).glow(edge > 0.5 ? pal.glow : pal.glow2, (edge * 0.45 + Math.max(0, glowing)) * ctx.lit))
    m.at()
  }
  const stalk = (pts, w, ph, t0 = 0, t1 = 1) => { m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(8), radius: t => w * (1.2 - t * 0.5), paint: (t, a, p) => m.root(pts[Math.round(t * (pts.length - 1))], UP, false).bind(mix(t0, t1, t), ph).flex(0).skin(0.3, 0.5).ink(ctx.mark(pal.stemAt(0.1 + mix(t0, t1, t) * 0.8), p, t), ctx.ground(p)).glow(pal.glow, 0.15 * t * ctx.lit) }) }
  stockRoots(ctx, m, H * 0.05)
  // Shoots: young cones and domes breaking the ground round the foot.
  for (let i = 0, n = rng.int(3, 8); i < n; i++) { const a = i * GOLDEN + rng.range(0, 1), q = H * rng.range(0.06, 0.22), s = H * rng.range(0.018, 0.04), k = rng.pick(['cone', 'dome', 'sphere', words[0]]); solid(k, frame([Math.cos(a) * q, s * (k === 'dome' ? 0.2 : 0.55), Math.sin(a) * q], norm(add(UP, mul([Math.cos(a), 0, Math.sin(a)], rng.range(0, 0.4))))), s, 0.35, () => m.bind(0.02, 0).flex(0), -1) }
  if (kind === 'threaded' || kind === 'umbel') {
    const placed = []
    const n = Math.max(2, Math.min(5, Math.round(kind === 'umbel' ? g.arms * 0.5 : g.arms * 0.7)))
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rng.range(-0.3, 0.3), q = n > 1 ? Math.sqrt((i + 0.5) / n) : 0, h = H * mix(1, 0.55, q) * rng.range(0.85, 1) * (kind === 'umbel' ? 0.82 : 1), out = [Math.cos(a), 0, Math.sin(a)], lean = mix(0.05, 0.4, g.spread) * (0.25 + q), ph = i / n
      const pts = curve([mul(out, H * 0.02), add(mul(out, h * lean * 0.4), [0, h * 0.4, 0]), add(mul(out, h * lean), [0, h, 0])], ctx.k(26, 10)), fs = frames(pts), w = H * g.girth
      stalk(pts, w, ph)
      if (kind === 'threaded') { // beads of every shape, threaded where the stalk passes through their middles
        let t = rng.range(0.32, 0.5); const k0 = rng.int(0, 9)
        for (let j = 0; t < 0.97; j++) {
          const s = H * g.size * (0.5 + 0.9 * Math.sin(Math.PI * t)) * rng.range(0.8, 1.15), k = words[(k0 + j) % words.length], f = fs[Math.round(t * (fs.length - 1))], spin = frame(f.o, f.y, rotate(f.x, f.y, rng.range(0, TAU)))
          if (!placed.some(e => Math.hypot(e[0] - f.o[0], e[1] - f.o[1], e[2] - f.o[2]) < (e[3] + s) * 0.85)) { solid(k, spin, s, t, () => m.anchor(f.o, f.y).bind(t, ph).flex(0, 0, ph), t > 0.85 ? 0.3 : 0); placed.push([...f.o, s]) }
          t += (s * (REACH[k][1] + 0.9)) / h + rng.range(0.02, 0.08)
        }
      } else { // an umbel: spokes out of the stalk's end, a solid on each, a lit one in the middle
        const e = fs[fs.length - 1], m0 = rng.int(9, 18), r = H * rng.range(0.12, 0.2) * g.size / 0.05, k = words[1 % words.length]
        solid(words[0], frame(e.o, e.y), H * g.size * 0.7, 1, () => m.anchor(e.o, e.y).bind(1, ph).flex(0), 0.4)
        for (let j = 0; j < m0; j++) { const b = j * GOLDEN, up = 1 - (j + 0.5) / m0 * 1.2, d = norm(add(mul(e.y, up + 0.35), add(mul(e.x, Math.cos(b)), mul(e.z, Math.sin(b))))), tip = mad(e.o, d, r * rng.range(0.8, 1.1)); m.at(); tube(m, [e.o, mad(e.o, d, r * 0.5), tip], { sides: ctx.sides(5), cap: 'none', radius: () => w * 0.35, paint: s => m.anchor(e.o, e.y).bind(1, ph).flex(r * 0.15, s, ph + j * 0.04).skin(0.4, 0.5).ink(pal.stemAt(0.85 + s * 0.15)).glow(pal.glow, s * 0.3 * ctx.lit) }); solid(k, frame(tip, d), H * g.size * rng.range(0.28, 0.42), 0.9, () => m.anchor(e.o, e.y).bind(1, ph).flex(r * 0.15, 1, ph + j * 0.04)) }
      }
    }
  } else if (kind === 'cairn') { // stacks of solids balanced on points, corners and rims
    const n = Math.max(1, Math.round(g.arms * 0.35))
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rng.range(-0.4, 0.4), q = n > 1 ? H * rng.range(0.12, 0.25) : 0, ph = i / n, top = H * (i ? rng.range(0.55, 0.85) : 1); let y = 0, x = Math.cos(a) * q, z = Math.sin(a) * q, s = H * g.size * rng.range(1.2, 1.6), j = 0
      const stack = []
      while (y < top * 0.9 && j < 11) {
        const k = j ? rng.pick(words.concat(['cone', 'cube'])) : rng.pick(['cylinder', 'cube', 'sphere', 'dome']), pose = k === 'cube' && j && rng.chance(0.6) ? 'corner' : k === 'cone' && j && rng.chance(0.7) ? 'tip' : k === 'cylinder' && j && rng.chance(0.4) ? 'lying' : 'up'
        const [lo, hi] = pose === 'corner' ? [1.386, 1.386] : pose === 'tip' ? [1.1, 0.7] : pose === 'lying' ? [1, 1] : REACH[k]
        const d = pose === 'corner' ? norm([1, 1, 1]) : pose === 'tip' ? [0, -1, 0] : pose === 'lying' ? rotate([1, 0, 0], UP, rng.range(0, TAU)) : UP
        y += lo * s; stack.push({ k, c: [x, y, z], d, s, t: y / top, pose }); y += hi * s; s *= rng.range(0.74, 0.94); x += rng.range(-0.3, 0.3) * s; z += rng.range(-0.3, 0.3) * s; j++
      }
      const sc = top / Math.max(y, 1e-6)
      stack.forEach((e, j) => { const c = mul(e.c, sc), s = e.s * sc, F = e.pose === 'corner' ? corner(c, a) : frame(c, e.d); solid(e.k, F, s, e.t, () => m.anchor([c[0], c[1] - s, c[2]], UP).bind(e.t * 0.3, ph).flex(0), j === stack.length - 1 ? 0.6 : 0) })
    }
  } else { // a mobile: a stalk holds beams, each balanced on a thread, each end carrying a solid or another beam
    const top = H * rng.range(0.82, 0.95), pts = curve([[0, 0, 0], [H * 0.03, top * 0.5, 0], [0, top, 0]], ctx.k(20, 8)), w = H * g.girth * 1.3
    stalk(pts, w, 0.2, 0, 0.4)
    const beam = (p, L, level, ph, pivot) => {
      const a = rng.range(0, TAU), x = [Math.cos(a), 0, Math.sin(a)], k = mix(0.35, 0.65, rng.next()), A = mad(p, x, -L * k), B = mad(p, x, L * (1 - k)), amp = H * 0.06 * (level + 1)
      ride(m, q => [amp * clamp((p[1] - q[1] + L * 0.3) / (L * 1.6)) + amp * 0.3, 1, ph, pivot], () => {
        m.at(); tube(m, [A, p, B], { sides: ctx.sides(8), radius: () => w * 0.7, paint: () => m.skin(0.4, 0.6).ink(pal.stemAt(0.7)).glow(pal.glow, 0.15 * ctx.lit) })
        solid('sphere', frame(p, UP), w * 1.4, 0.5, () => m.flex(0), 0.5)
        for (const [end, wt] of [[A, 1 - k], [B, k]]) {
          const drop = H * rng.range(0.05, 0.12) * (level ? 1 : 1.5), q = mad(end, UP, -drop)
          m.at(); tube(m, [end, q], { sides: 4, cap: 'none', radius: () => w * 0.15, paint: () => m.skin(0.5, 0.4).ink(pal.threadAt(0.5)).glow() })
          if (level < g.depth - 1 && rng.chance(0.8)) beam(q, L * rng.range(0.45, 0.65), level + 1, frac(ph + 0.37 * (level + 1) + wt), q)
          else { const kk = rng.pick(words), s = H * g.size * rng.range(1.3, 2.1) * (1.2 - level * 0.25); solid(kk, frame(mad(q, UP, -s * REACH[kk][1]), UP, rotate([1, 0, 0], UP, rng.range(0, TAU))), s, 0.6 + level * 0.15, () => m.flex(0), rng.chance(0.3) ? 0.45 : 0) }
        }
      })
    }
    beam(pts[pts.length - 1], H * rng.range(0.38, 0.55), 0, rng.next(), pts[pts.length - 1])
  }
  m.at()
}

/** A geodesic sphere: the icosahedron's faces cut into f x f triangles and pushed out to the unit sphere. { V, T, E }. */
const GEO = new Map()
export function geodesic(f) {
  if (GEO.has(f)) return GEO.get(f)
  const S = SOLIDS.icosa, V = [], key = new Map(), T = [], E = new Map()
  const vid = p => { const q = norm(p), k = q.map(x => Math.round(x * 1e5)).join(); if (!key.has(k)) { key.set(k, V.length); V.push(q) } return key.get(k) }
  for (const [a, b, c] of S.F) {
    const A = S.V[a], B = S.V[b], C = S.V[c], P = (i, j) => vid(add(A, add(mul(sub(B, A), i / f), mul(sub(C, A), j / f))))
    for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) { T.push([P(i, j), P(i + 1, j), P(i, j + 1)]); if (i + j < f - 1) T.push([P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]) }
  }
  for (const t of T) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], id = a < b ? a + ',' + b : b + ',' + a; E.set(id, [Math.min(a, b), Math.max(a, b)]) }
  const g = { V, T, E: [...E.values()] }; GEO.set(f, g); return g
}

/** One geodesic shell of radius R about c, cut flat below `cut` (-1 keeps it whole). Struts, lit nodes, glass panels, some open. */
function shell(ctx, m, c, R, o, { cut = -1, spin = 0, root, flex, ph, tone = 0 }) {
  const { rng, pal } = ctx, G = geodesic(o.freq), P = G.V.map(v => add(c, mul(rotate(v, UP, spin), R))), keep = i => G.V[i][1] >= cut - 1e-6, w = R * o.strut
  for (const [a, b] of G.E) { if (!keep(a) || !keep(b)) continue; m.at().anchor(root, UP); m.held = true; tube(m, [P[a], P[b]], { sides: ctx.sides(6), cap: 'none', radius: () => w, paint: s => m.bind(flex, ph).flex(0, 0.5, ph).skin(0.3, 0.8, 0.3).ink(pal.stemAt(0.45 + tone * 0.4)).glow(pal.glow, 0.14 * ctx.lit) }); m.held = false }
  G.V.forEach((v, i) => { if (!keep(i)) return; const d = rotate(v, UP, spin); m.at().anchor(root, UP).bind(flex, ph).flex(0); m.held = true; turned(m, mad(P[i], d, -w * 1.7), d, w * 1.7, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.skin(0.5, 0.9, 0.4).ink(pal.nubAt(0.6 + tone * 0.3)).glow(pal.glow2, 0.4 * ctx.lit) }); m.held = false })
  for (const t of G.T) {
    if (!t.every(keep) || !rng.chance(o.panels)) continue
    let q = t.map(i => P[i]); const cc = mul(add(add(q[0], q[1]), q[2]), 1 / 3); q = q.map(p => lerp(cc, p, 0.9))
    if (rng.chance(o.hatch)) { const e = rng.int(0, 2), A = q[e], B = q[(e + 1) % 3], ax = norm(sub(B, A)), out = norm(sub(cc, c)), turn = rng.range(0.5, 1.3), s = dot(cross(ax, sub(cc, A)), out) > 0 ? -1 : 1; q = q.map(p => add(A, rotate(sub(p, A), ax, s * turn))) }
    const n = norm(cross(sub(q[1], q[0]), sub(q[2], q[0]))), up = dot(n, sub(cc, c)) > 0 ? 1 : -1
    m.at().anchor(root, UP).bind(flex, ph); m.glass(); const base = m.n
    for (let k = 0; k < 4; k++) { const p = k < 3 ? q[k] : mul(add(add(q[0], q[1]), q[2]), 1 / 3), edge = k < 3 ? 1 : 0; m.root(root, UP, true).flex(R * 0.02, edge, ph).skin(0.88 - edge * 0.3, 1, 0.45).ink(pal.discAt(clamp(0.35 + tone * 0.3 + edge * 0.2))).glow(pal.glow, edge * 0.2 * ctx.lit); m.v(p[0], p[1], p[2], n[0] * up, n[1] * up, n[2] * up) }
    for (let k = 0; k < 3; k++) up > 0 ? m.tri(base + 3, base + k, base + (k + 1) % 3) : m.tri(base + 3, base + (k + 1) % 3, base + k)
    m.glass(false)
  }
}

/** Geodomes: plants that grow geodesic shells of struts and lit panels round something growing inside. */
export function geodome(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['dome', 'pods', 'bubbles', 'dome']))
  const o = ctx.once('dome', r => ({ freq: r.pick([2, 3, 3]), strut: r.range(0.012, 0.022), panels: r.range(0.25, 0.6), hatch: r.range(0.08, 0.3), inside: r.pick(['crown', 'embryo', 'sprout', 'crown']) }))
  const shells = []
  if (kind === 'dome') { // a great dome on the ground, younger domes budding round it
    const cut = -rng.range(0.3, 0.55), R = H / (1 - cut); shells.push({ c: [0, -R * cut, 0], R, cut, flex: 0.1 })
    for (let i = 0, n = rng.int(2, 5); i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), r = R * rng.range(0.2, 0.38), d = R * Math.sqrt(1 - cut * cut) + r * 0.4; shells.push({ c: [Math.cos(a) * d, -r * cut, Math.sin(a) * d], R: r, cut, flex: 0.2 }) }
  } else if (kind === 'pods') { // whole shells held up on stalks like seed heads
    const n = rng.int(2, 5)
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rng.range(-0.3, 0.3), q = n > 1 ? Math.sqrt((i + 0.5) / n) : 0, R = H * rng.range(0.11, 0.17) * (1.1 - q * 0.3), h = H - R - rng.range(0, 0.35) * H * q, out = [Math.cos(a), 0, Math.sin(a)], top = add(mul(out, H * 0.28 * q), [0, h, 0]), pts = curve([mul(out, H * 0.02), add(mul(out, H * 0.12 * q), [0, h * 0.5, 0]), mad(top, UP, -R * 0.95)], ctx.k(20, 8)), w = H * 0.012
      m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(9), radius: t => w * (1.2 - t * 0.4) * (1 + 1.2 * smooth(0.85, 1, t)), paint: (t, an, p) => m.root(pts[Math.round(t * (pts.length - 1))], UP, false).bind(t * 0.8, i / n).flex(0).skin(0.3, 0.6).ink(ctx.mark(pal.stemAt(0.1 + t * 0.8), p, t), ctx.ground(p)).glow(pal.glow, t * 0.25 * ctx.lit) })
      shells.push({ c: top, R, cut: -1, flex: 0.8, stem: pts[pts.length - 1] }) }
  } else { // a froth of whole shells, the smallest on top
    for (let i = 0, n = rng.int(4, 8); i < n && shells.length < 9; i++) { const R = H * rng.range(0.14, 0.3) * (1 - i * 0.06); let best = null; for (let k = 0; k < 20; k++) { const a = rng.range(0, TAU), q = rng.range(0, H * 0.35), y = rng.range(R * 0.7, H - R), c = [Math.cos(a) * q, y, Math.sin(a) * q]; const over = shells.reduce((s, e) => s + Math.max(0, e.R + R - Math.hypot(...sub(e.c, c)) - R * 0.15), 0), rest = shells.length ? Math.min(...shells.map(e => Math.abs(Math.hypot(...sub(e.c, c)) - (e.R + R) * 0.92))) : Math.abs(y - R * 0.75); const sc = over * 4 + rest + y * 0.05; if (!best || sc < best.sc) best = { c, sc } } shells.push({ c: best.c, R, cut: -1, flex: 0.2 + 0.6 * best.c[1] / H }) }
  }
  stockRoots(ctx, m, H * 0.12)
  shells.forEach((s, i) => {
    const ph = frac(i * 0.31), root = s.stem ?? [s.c[0], Math.max(0, s.c[1] - s.R), s.c[2]], floor = s.cut > -1 ? 0 : s.c[1] - s.R * 0.6
    shell(ctx, m, s.c, s.R, o, { cut: s.cut, spin: rng.range(0, TAU), root, flex: s.flex, ph, tone: i / shells.length })
    // What grows inside.
    if (s.R < H * 0.08) return
    const base = [s.c[0], floor, s.c[2]], h = (s.c[1] + s.R * 0.55) - floor
    if (o.inside === 'embryo') { m.at().bind(s.flex, ph); embryo(ctx, m, s.c, s.R * 0.45, rng.next(), ph) }
    else { const pts = curve([base, add(base, [s.R * 0.08, h * 0.5, 0]), add(base, [0, h, 0])], 10); m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(7), radius: t => s.R * 0.035 * (1.2 - t * 0.5), paint: t => m.root(base, UP, true).bind(s.flex, ph).flex(s.R * 0.05, t, ph).skin(0.4, 0.6).ink(pal.leafAt(0.2 + t * 0.6)).glow(pal.glow, t * 0.3 * ctx.lit) })
      if (o.inside === 'sprout') for (let k = 0; k < 7; k++) { const t = 0.3 + k * 0.1, p = pts[Math.round(t * 10)], a = k * 2.4, d = norm([Math.cos(a), 0.6, Math.sin(a)]); m.at().anchor(base, UP).bind(s.flex, ph); m.held = true; tube(m, [p, mad(p, d, s.R * 0.2), mad(mad(p, d, s.R * 0.32), UP, -s.R * 0.06)], { sides: 4, cap: 'point', radius: q => s.R * 0.03 * Math.sin(Math.PI * Math.min(1, q + 0.1)), flat: 0.35, paint: q => m.flex(s.R * 0.08, q, ph + k * 0.1).skin(0.6, 0.5).ink(pal.leafAt(0.4 + q * 0.5)).glow(pal.glow2, q ** 2 * 0.6 * ctx.lit) }); m.held = false }
      m.at().bind(s.flex, ph); crown({ ...ctx, rng: rng.fork('in' + i) }, m, frame(pts[10], UP), s.R * (o.inside === 'sprout' ? 0.14 : 0.34), ctx.once('crowns', r => crownOptions(r, { ...g, tendrils: 9, tendrilLength: 1.2 }, { rimSize: 0.06, rimCover: 0.6, inner: 0, clear: false, ribs: 18 }))) }
  })
  m.at()
}
