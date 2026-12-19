// Organs of the harsh families: stiff blades with toothed, lit margins, needles, stalks that act as stems, armoured trunks.
import { add, clamp, cross, dot, len, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { surface, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import './armour.js' // the armour genes, wherever the harsh families are loaded from

export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
/** Dry and dull: what a blade turns into when it dies on the plant. */
export const dry = c => { const l = (c[0] + c[1] + c[2]) / 3; return [l * 0.8 + 0.03, l * 0.72 + 0.025, l * 0.6 + 0.02] }
export const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/** Frames along a path that keep one side: x stays as near X0 as the path allows, z = x × y is the face. */
export function keel(path, X0) {
  const n = path.length - 1
  return path.map((p, i) => { const y = norm(sub(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)])); let x = sub(X0, mul(y, dot(X0, y))); x = len(x) < 1e-6 ? perp(y) : norm(x); return { o: p, x, y, z: cross(x, y) } })
}

/** A stem from a list of points: it sways, grows and breathes like any stem. r may be a function of t. Returns the limb. */
export function stalk(ctx, m, pts, { r0, r1 = r0, f0 = 0, f1 = 1, phase = 0, t0 = 0, t1 = 1, ...opts }) {
  const n = pts.length - 1, r = typeof r0 === 'function' ? r0 : t => mix(r0, r1, t)
  const limb = { nodes: pts.map((p, i) => ({ p, r: r(i / n), flex: typeof f0 === 'function' ? f0(i / n) : mix(f0, f1, i / n), phase, t: mix(t0, t1, i / n) })), depth: 0, dir: norm(sub(pts[n], pts[Math.max(0, n - 1)])) }
  limbTube(ctx, m, shut(ctx, limb), { sides: 10, dense: 1.6, ...opts })
  return limb
}
/** A limb that starts off the ground gets its foot rounded over, so no open ring shows where it leaves its parent. */
export function shut(ctx, limb) {
  const q = limb.nodes[0]; if (q.p[1] > ctx.height * 0.01 && limb.nodes.length > 1) limb.nodes.unshift({ ...q, p: mad(q.p, norm(sub(limb.nodes[1].p, q.p)), -q.r * 0.6), r: q.r * 0.004 })
  return limb
}

/** Old leaf bases in a diamond lattice, the way a palm or a cycad keeps its dead: section and colour for limbTube. len and r in metres. */
export function boots(ctx, L, r, k = 11) {
  const rows = L * k / (TAU * r) * 0.9, d = (a, t) => { const u = a / TAU * k + t * rows, w = a / TAU * k - t * rows; return Math.abs(u - Math.floor(u) - 0.5) + Math.abs(w - Math.floor(w) - 0.5) }
  return { section: (a, t) => 1 + 0.09 * (1 - d(a, t)) ** 2 - 0.03, color: (t, T, a) => { const q = d(a, t), c = ctx.pal.stemAt(T * 0.8); return mix3(c.map(x => x * 0.62), mix3(c, ctx.pal.rim, 0.12), smooth(0.3, 0.75, 1 - q)) } }
}

const TOOTH = [[0, -0.4], [0.55, 0], [0.42, 1], [0.2, 2.5], [0, 4]] // closed at the foot, sunk into what it stands on
/**
 * A stiff blade along a path (one row per point), X0 the way across it. The blade is built like a stem: each row thickens about its
 * own midline when the plant breathes, so it never shortens or slides. Teeth and needle are parts riding it, with the same swing. Options:
 *   width(v), thick(v) metres; fold: channel depth in widths (negative folds the other way); teeth per side, tooth: length in widths,
 *   hook 0..1 how far teeth curl (towards the foot low down, towards the tip higher up), turn: where they change over;
 *   needle: metres; sway: metres the tip may drift; phase; tone: colour shift; dead 0..1; glow: margin light; stripe: pale margin band.
 */
export function blade(ctx, m, path, X0, o) {
  const { pal } = ctx, fs = keel(path, X0), n = fs.length - 1, dead = o.dead ?? 0, lit = ctx.lit * (1 - dead), fold = o.fold ?? 0, sw = o.sway ?? 0, ph = o.phase ?? 0, fl = m.b[0], fp = m.b[1]
  // Rows, closed at both ends by a collapsed ring just beyond the first and last points.
  const rows = [{ f: { ...fs[0], o: mad(fs[0].o, fs[0].y, -o.width(0) * 0.25) }, k: 0, v: 0 }, ...fs.map((f, i) => ({ f, k: 1, v: i / n })), { f: { ...fs[n], o: mad(fs[n].o, fs[n].y, o.width(1) * 0.3) }, k: 0, v: 1 }], R = rows.length - 1
  m.at()
  surface(m, ctx.sides(o.sides ?? 12), R, (u, v) => { const q = rows[Math.round(v * R)], f = q.f, a = u * TAU, w = o.width(q.v) * q.k, x = Math.cos(a), z = Math.sin(a) * o.thick(q.v) * q.k + fold * w * x * x; return add(f.o, add(mul(f.x, x * w), mul(f.z, z))) }, {
    loop: true, paint: (u, v, p) => {
      const q = rows[Math.round(v * R)], t = q.v, x = Math.abs(Math.cos(u * TAU)), up = Math.sin(u * TAU) > 0, edge = smooth(0.8, 1, x), band = smooth(0.6, 0.8, x) * (o.stripe ?? 0)
      let c = mix3(pal.leafAt(clamp(0.1 + t * 0.62 + (o.tone ?? 0))), pal.rim, band * 0.75); if (!up) c = c.map(k => k * 0.6); if (dead) c = mix3(c, mix3(dry(c), dry(pal.base), 0.55), dead)
      m.root(q.f.o, q.f.y, false).bind(fl, fp).flex(sw, t, ph).skin(0.25, up ? 0.75 : 0.4, 0.05).ink(ctx.mark(c, p, t), 0.45 + 0.55 * smooth(0, 0.3, t)).glow(pal.glow, edge * (0.2 + 0.8 * t) * (o.glow ?? 0.6) * lit)
    },
  })
  const nt = Math.round(o.teeth ?? 0), T = o.tooth ?? 0.25, hook = o.hook ?? 0.6, turn = o.turn ?? 0.35
  for (const s of [-1, 1]) for (let k = 0; k < nt; k++) {
    const v = mix(0.07, 0.93, (k + 0.5 + s * 0.22) / nt), f = fs[Math.round(v * n)], w = o.width(v), L = w * T * (1.15 - v * 0.4), way = v < turn ? -1 : 1
    const p = add(f.o, add(mul(f.x, s * w * 0.94), mul(f.z, fold * w))), d = norm(add(mul(f.x, s), mul(f.y, way * 0.45))), hk = mul(f.y, way * L * hook * 0.7)
    pin(m, f.o, f.y).bind(fl, fp).flex(sw, v, ph); turned(m, p, d, L / 4, TOOTH, { sides: ctx.sides(4), bend: q => mul(hk, q * q), paint: q => m.skin(0.2, 0.85).ink(dead ? dry(pal.base) : mix3(pal.base, pal.tip, q * q), 0.55 + 0.45 * q).glow(pal.glow2, smooth(0.55, 1, q) * 0.9 * lit) })
  }
  if (o.needle) { const f = fs[n], w = o.width(1), k = o.needle / w; pin(m, f.o, f.y).bind(fl, fp).flex(sw, 1, ph); turned(m, mad(f.o, f.y, -w * 0.4), f.y, w, [[0, -0.6], [1, 0], [0.8, k * 0.15], [0.42, k * 0.5], [0.14, k * 0.85], [0, k]], { sides: ctx.sides(6), paint: q => m.skin(0.15, 0.9).ink(dead ? dry(pal.base) : mix3(pal.base, pal.tip, smooth(0.3, 1, q)), 0.6 + 0.4 * q).glow(pal.glow2, smooth(0.75, 1, q) * lit) }) }
  m.at()
}
/** Fix what comes next to the stem row whose midline passes through p: it thickens and sways with that row and never slides. */
export const pin = (m, p, axis = [0, 1, 0]) => { m.at().root(p, axis, false); m.held = true; return m }
/** The same, after the fact: every vertex written since `from` takes the stem row at p as its pivot. */
export const fix = (m, from, p, axis = [0, 1, 0]) => { for (let i = from; i < m.n; i++) { const j = i * 7; m.rootA[j] = p[0]; m.rootA[j + 1] = p[1]; m.rootA[j + 2] = p[2]; m.rootA[j + 3] = axis[0]; m.rootA[j + 4] = axis[1]; m.rootA[j + 5] = axis[2]; m.rootA[j + 6] = 0 } }

import { implicit, smin } from '../core/implicit.js'
/**
 * Curved claws melted into one lattice wherever they cross: list of { pts, r(t) }. sway(p) -> [flex, phase] for any point, so the
 * whole lattice moves as one body; ink(p, t, n) -> [colour, glow amount]. cell is the size of the grid it is grown on.
 */
export function lattice(ctx, m, list, { cell, blend = 0.7, sway, ink }) {
  const S = []
  for (const c of list) { const n = c.pts.length - 1; for (let i = 1; i <= n; i++) { const a = c.pts[i - 1], d = sub(c.pts[i], a), l2 = dot(d, d) || 1e-12, ra = Math.max(c.r((i - 1) / n), cell * 0.72), rb = Math.max(c.r(i / n), cell * 0.72); S.push({ a, d, l2, ra, rb, t0: (i - 1) / n, t1: i / n, c: mad(a, d, 0.5), h: Math.sqrt(l2) / 2 + Math.max(ra, rb) }) } }
  const R = S.reduce((q, s) => Math.max(q, s.ra, s.rb), 0), lo = [0, 1, 2].map(k => S.reduce((q, s) => Math.min(q, s.a[k], s.a[k] + s.d[k]), 1e9) - R * 2), hi = [0, 1, 2].map(k => S.reduce((q, s) => Math.max(q, s.a[k], s.a[k] + s.d[k]), -1e9) + R * 2)
  lo[1] = Math.max(lo[1], -cell)
  const one = (s, x, y, z) => { const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2], t = clamp((px * s.d[0] + py * s.d[1] + pz * s.d[2]) / s.l2); s.u = t; return Math.hypot(px - s.d[0] * t, py - s.d[1] * t, pz - s.d[2] * t) - mix(s.ra, s.rb, t) }
  // Segments on a coarse grid, so each block of the field only looks at the claws near it.
  const G = Math.max(cell * 8, S.reduce((q, s) => Math.max(q, s.h), 0)), grid = new Map(), key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791), stamp = new Int32Array(S.length); let tick = 0
  S.forEach((s, n) => { const e = s.h + R * blend; for (let i = Math.floor((s.c[0] - e) / G); i <= Math.floor((s.c[0] + e) / G); i++) for (let j = Math.floor((s.c[1] - e) / G); j <= Math.floor((s.c[1] + e) / G); j++) for (let k = Math.floor((s.c[2] - e) / G); k <= Math.floor((s.c[2] + e) / G); k++) { const q = key(i, j, k); (grid.get(q) ?? grid.set(q, []).get(q)).push(n) } })
  const gather = (x, y, z, Q) => { const out = []; tick++; for (let i = Math.floor((x - Q) / G); i <= Math.floor((x + Q) / G); i++) for (let j = Math.floor((y - Q) / G); j <= Math.floor((y + Q) / G); j++) for (let k = Math.floor((z - Q) / G); k <= Math.floor((z + Q) / G); k++) for (const n of grid.get(key(i, j, k)) ?? []) { if (stamp[n] === tick) continue; stamp[n] = tick; const s = S[n]; if (Math.hypot(s.c[0] - x, s.c[1] - y, s.c[2] - z) - s.h < Q + R * blend) out.push(s) } return out }
  const field = l => (x, y, z) => { let d = 1e3; for (const s of l) d = smin(d, one(s, x, y, z), blend * (s.ra + s.rb) * 0.5 + 1e-6); return Math.max(d, -y) }
  implicit(m.at(), {
    min: lo, max: hi, cell, near: (x, y, z, Q) => { const l = gather(x, y, z, Q); return l.length ? field(l) : null },
    write(x, y, z, nx, ny, nz) {
      const p = [x, y, z]; let best = 1e9, bs = null, u = 0; for (const s of gather(x, y, z, cell * 2)) { const e = one(s, x, y, z); if (e < best) { best = e; bs = s; u = s.u } }
      const t = bs ? mix(bs.t0, bs.t1, u) : 0, axis = bs ? mad(bs.a, bs.d, u) : p, [fl, ph] = sway(p), [c, gl] = ink(p, t, [nx, ny, nz])
      m.root(axis, [0, 1, 0], false).bind(fl, ph).flex(0).skin(0.2, 0.6).ink(ctx.mark(c, p, t), ctx.ground(p)).glow(ctx.pal.glow, gl)
    },
  })
}

const PRICKLE = [[0, -0.35], [1, 0], [0.78, 0.55], [0.45, 1.35], [0.17, 2.4], [0, 3.4]]
/**
 * A clear thorn on a stem row: broad foot stretched along the stem, raked back, with a lit thread inside that catches the light.
 * p on the skin, n out of it, tan up the stem, s its size, axis the row's midline point (it is fixed to that row).
 */
export function glassThorn(ctx, m, p, n, tan, s, axis, { hook = 0.6, fl = 0, ph = 0, tone = 0.5 } = {}) {
  const { pal } = ctx, d = norm(add(n, mul(tan, 0.15 - hook * 0.35))), x = perp(d), z = cross(x, d), a0 = Math.atan2(dot(tan, z), dot(tan, x)), back = mul(tan, -s * hook * 1.3)
  const shape = { sides: ctx.sides(6), section: (a, v) => 1 + 0.9 * (1 - v) ** 2 * Math.cos(a - a0) ** 2, bend: v => mul(back, v * v) }
  pin(m, axis, tan).bind(fl, ph).flex(0); m.glass()
  turned(m, mad(p, n, -s * 0.25), d, s, PRICKLE, { ...shape, paint: v => m.skin(0.88, 1, 0.35).ink(mix3(pal.discAt(tone), pal.rim, v)).glow(pal.glow, smooth(0.85, 1, v) * 0.35 * ctx.lit) })
  m.glass(false); turned(m, mad(p, n, -s * 0.1), d, s * 0.16, [[0, 0], [1, 0.5], [0.7, 8], [0, 15]], { sides: 3, bend: v => mul(back, v * v * 0.85), paint: v => m.skin(0.6, 0.9).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * ctx.lit) })
  m.at()
}

/** A five-part star flower, cupped, with lit filaments. Grows along d from p, radius r. */
export function blossom(ctx, m, p, d, r, ph, petals = 5) {
  const { pal } = ctx, f = { o: p, y: d, x: perp(d), z: cross(perp(d), d) }, b = m.b.slice()
  m.at(f, r).root([0, 0, 0], [0, 1, 0], false).flex(0); m.b[0] = b[0]; m.b[1] = b[1]; m.held = true // fixed to the stalk end it opens on
  for (let i = 0; i < petals; i++) { const a = i / petals * TAU; surface(m, ctx.k(7, 4), ctx.k(6, 4), (u, v) => { const w = (u - 0.5) * 2 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.12)) * 0.5, q = v * 0.95, ca = Math.cos(a), sa = Math.sin(a), lift = v * v * 0.45 + Math.abs(w) * 0.2; return [ca * q - sa * w, lift + 0.05, sa * q + ca * w] }, { thin: true, paint: (u, v) => m.flex(0.12, v, ph + i * 0.05).skin(0.92, 0.5).ink(pal.discAt(0.55 + v * 0.45)).glow(pal.glow, (1 - v) ** 3 * 0.4 * ctx.lit) }) }
  for (let i = 0; i < 9; i++) { const a = i * 2.4, e = norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]); turned(m, [0, 0.02, 0], e, 0.025, [[0, 0], [1, 0.5], [0.6, 9], [1.6, 11], [0, 13]], { sides: 3, paint: v => m.flex(0.06, v, ph).skin(0.6, 0.7).ink(pal.tip).glow(pal.glow2, v * v * 0.9 * ctx.lit) }) }
  m.held = false; m.at()
}

const sq = (c, e) => Math.sign(c) * Math.abs(c) ** e
/**
 * One armour plate lying on a stem: a thick shield with rounded, bevelled edges, wrapped round a stem of radius `bend`, its lower
 * edge (+Y) standing proud like a roof tile. o centre, X across, Y down the stem, N out. Closed. paint(top 0..1, rim 0..1, y -1..1).
 */
export function slab(ctx, m, o, X, Y, N, w, l, th, bend, paint, { lift = 1.2, corner = 0.55 } = {}) {
  surface(m, ctx.k(12, 6), ctx.k(8, 5), (u, v) => {
    const a = u * TAU, b = v * Math.PI, e = Math.sin(b) ** 0.3, x = sq(Math.cos(a), corner) * e * w * 0.5, y = sq(Math.sin(a), corner) * e * l * 0.5 * (1 + 0.18 * Math.max(0, Math.sin(a)) ** 6)
    const z = sq(Math.cos(b), 0.35) * th * 0.5 - x * x / (2 * bend) + smooth(-0.8, 1, y / (l * 0.5)) * th * lift - th * 0.25
    return add(o, add(mul(X, x), add(mul(Y, y), mul(N, z))))
  }, { loop: true, paint: (u, v) => paint(Math.cos(v * Math.PI) * 0.5 + 0.5, Math.sin(v * Math.PI), Math.sin(u * TAU)) })
}

/**
 * A thin, keeled grass blade whose edges are a saw: the outline itself is toothed, every tooth leaning towards the tip with a lit
 * point. Built like a stem, row by row, so it never slides on what it grows from. o: width(v), teeth (along the whole blade),
 * tooth (depth in widths), fold, sway, phase, tone, glow.
 */
export function sawBlade(ctx, m, path, X0, o) {
  const { pal } = ctx, fs = keel(path, X0), n = fs.length - 1, fl = m.b[0], fp = m.b[1], T = o.tooth ?? 0.35, nt = o.teeth ?? 20, fold = o.fold ?? 0.35
  const saw = v => { const q = v * nt; return (q - Math.floor(q)) ** 2.5 * smooth(0.04, 0.12, v) * (1 - smooth(0.9, 1, v)) }
  m.at()
  surface(m, ctx.k(4, 2), n, (u, v) => { const f = fs[Math.round(v * n)], x = (u - 0.5) * 2, w = o.width(v) * (1 + T * saw(v) * Math.abs(x) ** 3); return add(f.o, add(mul(f.x, x * w), mul(f.z, Math.abs(x) * w * fold))) }, {
    thin: true, paint: (u, v, p) => { const f = fs[Math.round(v * n)], x = Math.abs(u - 0.5) * 2, edge = smooth(0.7, 1, x), tooth = edge * smooth(0.55, 1, saw(v)); m.root(f.o, f.y, false).bind(fl, fp).flex(o.sway ?? 0, v, o.phase ?? 0).skin(0.55, 0.6).ink(ctx.mark(mix3(pal.leafAt(clamp(0.12 + v * 0.7 + (o.tone ?? 0))), pal.rim, edge * 0.4), p, v), 0.4 + 0.6 * smooth(0, 0.35, v)).glow(tooth > 0.3 ? pal.glow2 : pal.glow, (tooth * 0.95 + (1 - smooth(0, 0.15, x)) * 0.12) * (o.glow ?? 1) * ctx.lit) },
  })
}

/**
 * A caltrop burr: a ridged woody core with four spikes along the corners of a tetrahedron, so whichever way it lands one points
 * up, and every point is lit. c centre, s core radius, up the spike that points skywards, spin round it. Fixed to `axis`.
 */
export function burr(ctx, m, c, s, up, spin, axis, { fl = 0, ph = 0, long = 1.7, extra = 3 } = {}) {
  const { pal } = ctx, x0 = perp(up), z0 = cross(up, x0), dirs = [up]
  for (let i = 0; i < 3; i++) { const a = spin + i / 3 * TAU; dirs.push(norm(add(mul(up, -1 / 3), mul(add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), Math.sqrt(8) / 3)))) }
  pin(m, axis).bind(fl, ph).flex(0)
  surface(m, ctx.k(14, 7), ctx.k(9, 5), (u, v) => { const a = u * TAU, b = v * Math.PI, d = add(add(mul(x0, Math.cos(a) * Math.sin(b)), mul(z0, Math.sin(a) * Math.sin(b))), mul(up, -Math.cos(b))), lump = dirs.reduce((q, e) => Math.max(q, dot(d, e)), -1), k = s * (0.82 + 0.28 * lump ** 3 + 0.05 * Math.sin(a * 7 + b * 5) * Math.sin(b)); return add(c, mul(d, k)) }, { loop: true, paint: (u, v) => m.skin(0.25, 0.5).glow().ink(mix3(pal.stemAt(0.12), pal.stemAt(0.5), 0.5 + 0.5 * Math.sin(u * TAU * 7) * Math.sin(v * Math.PI * 4)), 0.7) })
  const spikes = dirs.map(d => ({ d, l: s * long, w: s * 0.36 }))
  for (let i = 0; i < extra; i++) { const d = norm(add(dirs[(i + 1) % 4], mul(dirs[(i + 2) % 4], 0.8))); spikes.push({ d, l: s * 0.7, w: s * 0.18 }) }
  for (const k of spikes) { const q = k.l / k.w; turned(m, mad(c, k.d, s * 0.5), k.d, k.w, [[0, -0.6], [1, 0], [0.7, q * 0.3], [0.32, q * 0.7], [0, q]], { sides: ctx.sides(6), bend: v => mul(up, k.l * 0.06 * v * v), paint: v => m.skin(0.2, 0.8).ink(mix3(pal.stemAt(0.2), pal.tip, smooth(0.45, 1, v) ** 1.5)).glow(pal.glow2, smooth(0.86, 1, v) * 0.75 * ctx.lit) }) }
  m.held = false
  return dirs
}

/**
 * A long venomous needle: banded, tapering to a burning point, a few reversed barbs below the tip. It sways from its foot, tip
 * last, and the barbs share its pivot and its swing. goal: where the current bends it.
 */
export function needle(ctx, m, p, d, L, w, { phase = 0, bands = 9, sway = 0.3, barbs = 3, bend = 0.15, goal = null } = {}) {
  const { pal } = ctx, N = ctx.k(14, 6), pts = [mad(p, d, -w * 1.2)]; let e = d, q = p
  for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, L / N); if (goal) e = norm(add(e, mul(goal, bend / N))) }
  const amp = L * sway, band = t => Math.sin(t * bands * Math.PI) ** 2
  m.at().flex(0)
  tube(m, pts, { sides: ctx.sides(5), cap: 'point', radius: t => t < 0.01 ? 0 : w * ((1 - t) ** 0.85 * (1 + 0.6 * Math.exp(-t * 25)) + 0.02), paint: t => m.flex(amp, t, phase).skin(0.45, 0.85, 0.1).ink(mix3(mix3(pal.base, pal.stemAt(0.5), 0.5), mix3(pal.rim, pal.tip, t), band(t) * 0.85)).glow(t > 0.82 ? pal.glow2 : pal.glow, (smooth(0.82, 1, t) + band(t) * smooth(0.3, 0.8, t) * 0.12) * ctx.lit) })
  m.held = true
  for (let i = 0; i < barbs; i++) { const t = mix(0.78, 0.9, i / Math.max(1, barbs - 1)), j = Math.round(t * N) + 1, at = pts[j], dir = norm(sub(pts[j + 1], at)), x = perp(dir), a = i * 2.4, out2 = norm(add(add(mul(x, Math.cos(a)), mul(cross(dir, x), Math.sin(a))), mul(dir, -1.1))); m.flex(amp, t, phase); turned(m, at, out2, w * 0.12, [[0, -0.5], [1, 0], [0.5, 2.5], [0, 5]], { sides: 3, paint: v => m.skin(0.3, 0.8).ink(pal.tip).glow(pal.glow2, v * 0.8 * ctx.lit) }) }
  m.held = false; m.at()
}
