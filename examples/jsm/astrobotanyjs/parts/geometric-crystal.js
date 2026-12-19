// Crystal bodies: hopper cubes that grow on cubes.
import { add, clamp, dist, dot, frame, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, tube } from '../core/shapes.js'
import { box, chain, lathe, poly, square } from './geometric.js'
import { ROOTS } from './roots.js'

const UP = [0, 1, 0], frac = x => x - Math.floor(x)
const faceN = (q, f) => mul(q.ax[f >> 1], f & 1 ? -1 : 1)

/** The stepped pit on one face of a hopper, edge to middle: [r, h, crease, zone, step]. zone 0 rim, 1 riser, 2 tread, 3 floor. */
const pit = (steps, depth, rim) => {
  const out = [[1, 0, 1, 0, 0], [1 - rim, 0, 1, 0, 0]]; let r = 1 - rim
  for (let i = 1; i <= steps; i++) { const h = -depth * (i / steps) ** 0.85, r2 = r - (1 - rim) / (steps + 0.7); out.push([r, h, 1, 1, i], [r2, h, 1, i === steps ? 3 : 2, i]); r = r2 }
  out.push([0, out[out.length - 1][1], 0, 3, steps]); return out
}

/** One hopper cube q = { c, s, ax, from, up, level, used }: six stepped pits whose rims carry the light. */
function hopper(ctx, m, q, o, L) {
  const { pal } = ctx, t = q.level / Math.max(1, L), prof = pit(ctx.detail < 0.5 ? Math.min(2, o.steps) : o.steps, Math.min(0.78, o.depth * (0.85 + 0.25 * t)), o.rim), ring = square(ctx.detail < 0.5 ? 1 : 2), seed = q.c[0] * 7 + q.c[2] * 3
  for (let f = 0; f < 6; f++) {
    const n = faceN(q, f); if (q.buried && n[1] < -0.9) continue
    m.at(frame(mad(q.c, n, q.s), n, q.ax[((f >> 1) + 1) % 3]), q.s).anchor(q.from, q.up).bind(q.flex, q.phase).flex(0)
    lathe(m, ring, prof, {
      paint: (row, at, p) => {
        const [r, , , zone, i] = row, w = m.world(p), low = smooth(0, ctx.height * 0.15, w[1]), edge = zone === 0 ? smooth(1 - o.rim * 0.5, 1, r) : 0
        const band = pal.backAt(frac(0.1 + i * 0.27 + q.level * 0.13 + f * 0.04)), body = pal.stemAt(0.25 + t * 0.7)
        let c = zone === 0 ? body.map((x, k) => mix(x, pal.rim[k], edge * 0.8)) : band.map((x, k) => mix(body[k], x, 0.75) * (zone === 1 ? 0.55 : 0.95))
        c = c.map((x, k) => mix(pal.base[k], x, 0.35 + 0.65 * low) * (0.9 + 0.2 * fbm(w[0] * 4 + seed, w[1] * 4, w[2] * 4, 2)))
        m.ink(c, (zone === 0 ? 1 : 0.5 + 0.5 * r) * ctx.ground(w)).skin(0.04, 0.9, o.pearl * (zone === 0 ? 0.5 : 1))
        m.glow(zone === 3 ? pal.glow2 : pal.glow, (zone === 3 ? 0.65 : edge * 0.55) * ctx.lit)
      },
    })
  }
}

/** Little cubes crowding the upper edges of a big one, as pyrite grows on pyrite. */
function burrs(ctx, m, q, density) {
  const { rng, pal } = ctx
  for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
    const out = add(mul(q.ax[a], sa), mul(q.ax[b], sb)); if (out[1] < 0.2) continue
    const along = q.ax[3 - a - b], mid = mad(q.c, out, q.s), n = ctx.count(Math.round(density * (6 + 4 * out[1])))
    for (let i = 0; i < n; i++) {
      const k = q.s * rng.range(0.03, 0.075) * (rng.chance(0.12) ? 1.7 : 1), p = add(mad(mid, along, rng.range(-0.9, 0.9) * q.s), mul(norm(out), k * 0.1)), lit = rng.chance(0.18)
      m.at(frame(p, q.ax[rng.pick([a, b])], along), k).anchor(q.from, q.up).bind(q.flex, q.phase).flex(0).skin(0.05, 0.9, 0.9).ink(pal.nubAt(rng.range(0.3, 1))).glow(pal.glow2, (lit ? 0.85 : 0.05) * ctx.lit)
      box(m, [1, 1, 1], ctx.detail < 0.5 ? 0 : 0.18, null)
    }
  }
}

/** Cubeblooms: hopper cubes grown on hopper cubes at right angles, as bismuth does, with cubelet arms that taste the air. */
export function cubebloom(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['tower', 'candelabra', 'druse', 'candelabra', 'stair']))
  const o = ctx.once('hopper', r => ({ steps: r.int(3, 6), depth: r.range(0.35, 0.75) * g.pits, rim: r.range(0.06, 0.12), twin: r.chance(g.twin), pearl: r.range(0.2, 0.55), embed: r.range(0.06, 0.2), spiral: r.range(0.25, 0.6) * r.sign() }))
  const yaw = rng.range(0, TAU), ax0 = [[1, 0, 0], UP, [0, 0, 1]].map(a => rotate(a, UP, yaw))
  const root = { c: [0, 0.45, 0], s: 1, ax: ax0, from: [0, 0, 0], up: UP, level: 0, used: new Set([3]), buried: true }, cubes = [root]
  const upFace = q => { let f = 2, b = -2; for (let i = 0; i < 6; i++) { const y = faceN(q, i)[1]; if (y > b) { b = y; f = i } } return f }
  // A new cube on face f of q, slid along the face by (u, v) of the room there; null where it would bury another.
  const cap = Math.round(mix(12, 28, g.cubes)), place = (q, f, sc, u = 0, v = 0, hang = 0) => {
    if (q.used.has(f) || cubes.length >= cap) return null
    const nrm = faceN(q, f), ua = q.ax[((f >> 1) + 1) % 3], va = q.ax[((f >> 1) + 2) % 3], room = Math.max(0, q.s - sc) * 0.9 + hang * q.s
    const c = add(mad(q.c, nrm, q.s + sc * (1 - 2 * o.embed)), add(mul(ua, u * room), mul(va, v * room)))
    if (cubes.some(e => e !== q && dist(e.c, c) < (e.s + sc) * 0.72) || c[1] - sc < 0.05) return null
    const ax = o.twin && rng.chance(0.4) ? q.ax.map(a => rotate(a, nrm, rng.chance(0.5) ? Math.PI / 4 : rng.range(-0.4, 0.4))) : q.ax
    q.used.add(f); const kid = { c, s: sc, ax, from: mad(q.c, nrm, q.s * 0.9), up: nrm, level: q.level + 1, used: new Set([f ^ 1]) }; cubes.push(kid); return kid
  }
  // A column climbs face over face, each cube a little smaller and turned along a spiral; side runs leave it at right angles and climb again.
  const column = (q, n, shrink, branch, depth, step = 0.5, hang = 0) => {
    let a = rng.range(0, TAU), turn = o.spiral * 2.4
    for (let i = 0; i < n; i++) {
      // Side runs first: out at a right angle, one or two cubes, then up again.
      if (depth < 2 && i < n - 1) for (let k = 0; k < 2; k++) {
        if (!rng.chance(branch)) continue
        const f = rng.pick([0, 1, 4, 5].map(j => (j + upFace(q) - 2 + 6) % 6).filter(j => Math.abs(faceN(q, j)[1]) < 0.5)); if (f === undefined) continue
        let b = place(q, f, q.s * rng.range(0.58, 0.78), rng.range(-0.3, 0.3), rng.range(-0.8, 0.1))
        if (b && rng.chance(0.55)) b = place(b, f, b.s * 0.88, 0, rng.range(-0.4, 0.4)) ?? b
        if (b) column(b, Math.max(1, n - i - rng.int(1, 2)), shrink, branch * 0.45, depth + 1, step)
      }
      a += turn; const next = place(q, upFace(q), q.s * rng.range(...shrink), Math.cos(a) * step, Math.sin(a) * step, hang)
      if (!next) break; q = next
    }
  }
  if (kind === 'tower') column(root, rng.int(5, 8), [0.7, 0.84], 0.22, 0)
  else if (kind === 'candelabra') column(root, rng.int(3, 5), [0.78, 0.9], 0.8, 0, 0.3)
  else if (kind === 'stair') { root.s = 0.8; root.c = [0, 0.36, 0]; column(root, rng.int(8, 12), [0.86, 0.94], 0.1, 0, 0.75, 0.42) } // a square spiral that climbs round empty air
  else { // a druse: columns of every height, each from its own buried foot
    root.s = 0.75; root.c = [0, 0.3, 0]; column(root, rng.int(3, 5), [0.74, 0.86], 0.2, 1)
    for (let i = 0, n = rng.int(3, 5); i < n; i++) { const a = yaw + i / n * TAU + rng.range(-0.3, 0.3), q = rng.range(1.15, 1.6), s = rng.range(0.4, 0.62), c = [Math.cos(a) * q, s * 0.4, Math.sin(a) * q]; if (cubes.some(e => dist(e.c, c) < (e.s + s) * 0.72)) continue; const b = { c, s, ax: ax0.map(v => rotate(v, UP, rng.chance(0.3) ? Math.PI / 4 : 0)), from: [c[0], 0, c[2]], up: UP, level: 0, used: new Set([3]), buried: true }; cubes.push(b); column(b, rng.int(1, 4), [0.7, 0.85], 0.15, 1) }
  }
  // Offsets round the foot: young cubes half in the ground.
  for (let i = 0, n = rng.int(2, 5); i < n; i++) { const a = yaw + i * 2.4 + rng.range(-0.4, 0.4), q = rng.range(1.6, 2.6), s = rng.range(0.14, 0.3), side = [Math.cos(a), 0, Math.sin(a)], ax = [[1, 0, 0], UP, [0, 0, 1]].map(v => rotate(rotate(v, UP, rng.range(0, TAU)), side, rng.range(-0.3, 0.3))); cubes.push({ c: [Math.cos(a) * q, s * 0.4, Math.sin(a) * q], s, ax, from: [Math.cos(a) * q, 0, Math.sin(a) * q], up: UP, level: 1, used: new Set([3]), buried: true }) }
  // Fit the colony to the plant's height.
  const top = Math.max(...cubes.map(q => q.c[1] + q.s * (Math.abs(q.ax[0][1]) + Math.abs(q.ax[1][1]) + Math.abs(q.ax[2][1])))), k = H / top, L = Math.max(...cubes.map(q => q.level))
  for (const q of cubes) { q.c = mul(q.c, k); q.s *= k; q.from = mul(q.from, k); q.flex = 0.08 + 0.8 * q.level / Math.max(1, L); q.phase = frac(q.c[0] * 0.13 + q.c[2] * 0.17) }
  stockRoots(ctx, m, root.s)
  for (const q of cubes) { hopper(ctx, m, q, o, L); if (q.s > root.s * 0.3) burrs(ctx, m, q, g.burrs) }
  // Arms of cubelets from the open pits at the top, curling out like a sea lily's, and searching.
  const tops = cubes.filter(q => q.level > 0 && !q.buried).map(q => ({ q, f: upFace(q) })).filter(e => !e.q.used.has(e.f)).sort((a, b) => b.q.c[1] + b.q.s - a.q.c[1] - a.q.s).slice(0, Math.max(1, Math.round(g.crowns)))
  tops.forEach(({ q, f }, j) => {
    // The highest pit wears a fountain of long arms; the others a few short ones.
    const n = faceN(q, f), p0 = mad(q.c, n, q.s * (1 - o.depth * 0.9)), main = j === 0, arms = ctx.count(Math.round(g.tendrils * (main ? 1.5 : 0.6))), w = Math.max(q.s * 0.07, H * (main ? 0.009 : 0.007))
    for (let i = 0; i < arms; i++) {
      const a = i / arms * TAU + rng.range(-0.2, 0.2), side = rotate(q.ax[((f >> 1) + 1) % 3], n, a), Lr = Math.max(q.s * 2.4, H * (main ? 0.3 : 0.16)) * rng.range(0.7, 1.15) * g.tendrilLength, N = Math.max(6, Math.round(Lr / (w * 2.5) * Math.min(1, ctx.detail * 2))), pts = []
      let p = add(p0, mul(side, q.s * 0.1)), d = norm(add(n, mul(side, rng.range(0.25, 0.7)))); const curl = rng.range(1.8, 3.6) * g.curl * (main ? 1.3 : 1), axis = rotate(side, n, Math.PI / 2)
      for (let s = 0; s <= N; s++) { pts.push(p); p = mad(p, d, Lr / N); d = norm(rotate(d, axis, -curl / N * (0.2 + 1.6 * s / N))) }
      const ph = frac(j * 0.31 + i / arms)
      chain(ctx, m, pts, t => w * mix(1, 0.45, t) * (t > 0.96 ? 1.7 : 1), 'cube', { root: p0, axis: n, amp: Lr * 0.3, phase: ph, ink: t => m.bind(q.flex, q.phase).skin(0.1, 0.85, o.pearl).ink(t > 0.96 ? pal.tip : pal.nubAt(0.1 + t * 0.7)).glow(t > 0.96 ? pal.glow2 : pal.glow, (t > 0.96 ? 0.95 : 0.06 + t * 0.2) * ctx.lit) })
    }
  })
  m.at()
}

/** The family's roots round a foot of radius r. */
export function stockRoots(ctx, m, r) {
  const sk = { limbs: [{ nodes: [{ p: [0, 0, 0], r, t: 0, flex: 0, phase: 0 }, { p: [0, r, 0], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }], tips: [] }
  m.at().flex(0).glow(); ROOTS[ctx.genome.roots]?.(ctx.fork('roots'), m, sk)
}

/** Prismreeds: hexagonal columns of many heights, packed like basalt, each a telescope of segments that slide, its top lit. */
export function prismreed(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['causeway', 'horsetail', 'organ', 'causeway', 'horsetail']))
  const o = ctx.once('prism', r => ({ k: r.weighted({ 6: 6, 5: 1, 7: 1 }), seg: r.range(0.06, 0.11), whorl: r.int(8, 14), slope: r.range(-0.6, 0.9), cone: r.chance(0.6) }))
  const k = +o.k, R = H * g.girth * (kind === 'horsetail' ? 0.55 : 1), step = R * Math.sqrt(3) * (kind === 'causeway' ? 1.02 : kind === 'organ' ? 1.25 : rng.range(2.4, 3.4)), cols = []
  // Columns on a hex grid, rings out from the middle; heights fall away from it, with a lean to one side.
  const rings = Math.max(1, Math.round(g.cluster)), lean = rng.range(0, TAU)
  for (let q = -rings; q <= rings; q++) for (let r = -rings; r <= rings; r++) {
    const s = -q - r; if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) > rings) continue
    if (kind !== 'causeway' && rng.chance(0.35)) continue
    const x = step * (q + r * 0.5), z = step * r * Math.sqrt(3) / 2, d = Math.hypot(x, z) / (step * rings + 1e-6), side = (x * Math.cos(lean) + z * Math.sin(lean)) / (step * rings + 1e-6)
    const h = H * clamp(1 - d * 0.55 + side * o.slope * 0.25 + rng.range(-0.18, 0.12), 0.15, 1) * (kind === 'organ' ? mix(1, 0.45, Math.abs(Math.sin(Math.atan2(z, x) * 1.5))) : 1)
    const j = kind === 'horsetail' ? [rng.range(-0.3, 0.3) * step, rng.range(-0.3, 0.3) * step] : [0, 0]
    cols.push({ c: [x + j[0], 0, z + j[1]], h, r: R * rng.range(0.85, 1.12) * (kind === 'organ' ? 1 : 1 - d * 0.2), turn: kind === 'causeway' ? 0 : rng.range(0, TAU), tilt: kind === 'horsetail' ? rng.range(0, 0.12) : rng.range(0, 0.03), ta: rng.range(0, TAU) })
  }
  stockRoots(ctx, m, step * rings * 0.7)
  cols.forEach((col, ci) => {
    const n = Math.max(2, Math.round(col.h / (H * o.seg * (kind === 'horsetail' ? 1 : 2.2)))), ax = norm([Math.cos(col.ta) * col.tilt, 1, Math.sin(col.ta) * col.tilt]), ph = frac(ci * 0.37), ring = poly(k, 1, col.turn)
    let y = 0, r = col.r
    for (let i = 0; i < n; i++) {
      // A segment rides inside the one below it, a little narrower, with a sheath where it leaves.
      const L = col.h / n * (i === 0 ? 1.15 : rng.range(0.85, 1.1)), base = mad(col.c, ax, y), t = (y + L) / H, last = i === n - 1, r1 = r * (kind === 'horsetail' ? 0.97 : 0.985), lip = r * 0.06
      m.at(frame(base, ax, [1, 0, 0]), 1).bind(clamp(y / H) * 0.6, ph).flex(0)
      const top = last ? (kind === 'organ' ? [[r1 * 0.78, L - lip * 0.2, 1, 3], [r1 * 0.72, L - r1 * 1.4, 1, 4], [0, L - r1 * 1.5, 0, 4]] : [[r1 * 0.8, L + lip * 0.4, 1, 3], [r1 * 0.55, L - lip * 1.5, 1, 3], [0, L - lip * 1.2, 0, 3]]) : [[r1 * 0.94, L, 1, 1]]
      lathe(m, ring, [...(ctx.detail < 0.5 ? [[0, 0, 0, 0], [r, 0, 1, 1]] : [[0, 0, 0, 0], [r, 0, 1, 1], [r * 1.015, lip, 1, 1], [r1, lip * 2, 1, 0], [r1, L - lip, 1, 0]]), [r1 * (last ? 1 : 0.97), L, 1, 2], ...top], {
        paint: (q, at, p) => { const z = q[3], c = pal.stemAt(clamp(0.08 + t * 0.85)), edge = 0; m.skin(0.2, 0.7, 0.15).ink(z >= 3 ? pal.discAt(z === 4 ? 0.1 : 0.6) : ctx.mark(c.map((x, i) => mix(x, pal.rim[i], z === 1 ? 0.35 : 0)), m.world(p), t), ctx.ground(m.world(p)) * (z === 4 ? 0.5 : 1)).glow(z >= 3 ? pal.glow2 : pal.glow, (z === 3 ? 1 : z === 4 ? 0.8 : z === 1 ? 0.3 : 0) * ctx.lit) },
      })
      // Horsetail whorls: fine needles round each joint.
      if (kind === 'horsetail' && i > 0 && i < n - 1) for (let w = 0, nw = ctx.count(o.whorl); w < nw; w++) { const a = w / nw * TAU + i * 0.3, d = norm(add(add(mul(frame(base, ax).x, Math.cos(a)), mul(frame(base, ax).z, Math.sin(a))), mul(ax, 0.5))), Ln = H * rng.range(0.06, 0.12) * (1.2 - t * 0.6), p0 = mad(base, d, r * 0.9); m.at().root(base, ax).bind(clamp(y / H) * 0.6, ph); m.held = true; tube(m, [p0, mad(mad(p0, d, Ln * 0.6), ax, -Ln * 0.05), mad(mad(p0, d, Ln), ax, -Ln * 0.25)], { sides: 3, cap: 'point', radius: s => R * 0.07 * (1 - s * 0.6), paint: s => m.flex(Ln * 0.3, s, ph + w / nw).skin(0.5, 0.5).ink(pal.leafAt(0.3 + s * 0.6)).glow(pal.glow, s ** 3 * 0.4 * ctx.lit) }); m.held = false }
      y += L * 0.97; r = r1
    }
    // A horsetail's fertile cone: hexagonal scales round a lit core.
    if (kind === 'horsetail' && o.cone && rng.chance(0.6)) { const tip = mad(col.c, ax, y), rr = r * 1.5, nz = ctx.count(30), F = frame(tip, ax); m.at().bind(clamp(y / H) * 0.6, ph); for (let z = 0; z < nz; z++) { const a = z * GOLDEN, v = (z + 0.5) / nz, rad = rr * Math.sin(Math.PI * (0.15 + v * 0.8)), p = add(mad(tip, ax, rr * 3 * v), add(mul(F.x, Math.cos(a) * rad), mul(F.z, Math.sin(a) * rad))), d = norm(sub(p, mad(tip, ax, rr * 3 * v))); m.at(frame(p, d, ax), rr * 0.32).anchor(tip, ax).flex(0); lathe(m, poly(6, 1), [[0, -0.3], [1, -0.3, 1, 1], [0.8, 0.25, 1, 1], [0, 0.35]], { paint: (q) => m.skin(0.3, 0.7, 0.2).ink(pal.nubAt(0.3 + v * 0.6)).glow(pal.glow2, (q[3] ? 0.5 : 0.15) * ctx.lit) }) } }
  })
  m.at()
}
