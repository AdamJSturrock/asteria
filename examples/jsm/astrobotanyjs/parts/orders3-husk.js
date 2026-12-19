// Lanternhusks: papery ribbed lanterns hanging from zigzag or arching stems. Old ones rot down to a lace of veins round the lit fruit.
import { clamp, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU, perp, add } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { surface, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { leafShape } from './leaves.js'
import { along, around, DOWN, droop, leafCloud, leafFrame, nodeAt, orb, out, room, roots, stalk, stalked, stalkPath, UP } from './orders3.js'
import { quiet } from './orders3.js'

/** One plant's kind of lantern. */
export const huskKind = r => ({
  n: r.pick([4, 5, 5, 5, 6]), len: r.range(1.25, 2.1), belly: r.range(0, 1), wing: r.chance(0.35) ? r.range(0.22, 0.4) : r.range(0.04, 0.14), sharp: r.range(4, 12),
  twist: r.chance(0.3) ? r.range(0.8, 2) * r.sign() : r.range(-0.2, 0.2), dip: r.range(0.08, 0.2), mouth: r.chance(0.3) ? r.range(0.16, 0.32) : 0, lobe: r.range(0.08, 0.22), net: r.range(1.3, 2.3), seed: r.range(0, 99),
})

/** A lantern hanging from top along dir, R its widest radius. ripe 0 green .. 1 paper; lace: rotted to its veins. */
export function husk(ctx, m, top, dir, R, o, { ripe = 1, lace = false, phase = 0, rot = 0.5 } = {}) {
  const { pal, rng } = ctx, n = o.n, Lh = o.len, k = mix(0.62, 1.05, o.belly), tw = o.twist, seed = o.seed + rng.range(0, 40), sway = 2.2, lit = ctx.lit
  const rib = (a, v) => Math.abs(Math.cos((a - tw * v) * n / 2))
  const prof = v => { const s = Math.sin(Math.PI * Math.min(0.9999, Math.max(0, v) ** k)) ** 0.8; return o.mouth ? mix(s, o.mouth, smooth(0.72, 1, v)) : s }
  const sec = (a, v) => 1 - o.wing * (1 - rib(a, v) ** o.sharp) + 0.022 * Math.abs(Math.cos((a - tw * v) * n)) ** 8
  const Y = (v, a) => Lh * v - o.dip * Lh * (v < 0.3 ? Math.sin(Math.PI * v / 0.3) : 0) + Lh * o.lobe * rib(a, v) ** 3 * smooth(0.8, 1, v) * (o.mouth ? 1 : 0.3)
  const vb = 0.5 ** (1 / k), fr = prof(vb) * (1 - o.wing * 0.8) * (lace ? 0.6 : 0.52) * mix(0.55, 1, ripe), fc = [0, Lh * vb * 1.02, 0]
  m.at(frame(top, dir, perp(dir)), R)
  // The fruit first: it is what shines through.
  orb(ctx, m, fc, fr, (u, v, p) => { const s = fbm(p[0] * 4 + seed, p[1] * 4, p[2] * 4, 2); m.flex(sway, 0.25 + 0.75 * vb, phase).skin(0.75, 0.9, 0.2).ink(lerp(pal.leafAt(0.5 + s * 0.3), lerp(pal.glow2, pal.tip, 0.4 + s * 0.4), ripe), 0.8 + 0.2 * v).glow(pal.glow2, smooth(0.35, 1, ripe) * (0.6 + 0.35 * v) * lit) }, { nu: 18, nv: 10, bump: (a, b) => 1 + 0.04 * Math.sin(a * 3 + seed) * Math.sin(b) })
  // The fruit hangs from the top of the lantern on a stalk of its own.
  tube(m, [[0, -0.02, 0], [0, fc[1] * 0.5, 0], [0, fc[1] - fr * 0.6, 0]], { sides: ctx.sides(5), cap: 'none', radius: t => 0.035 * (1.2 - t * 0.4), paint: t => m.flex(sway, 0.25 + 0.75 * vb * t, phase).skin(0.3, 0.4).ink(pal.stemAt(0.7 + t * 0.2), 0.7).glow() })
  // A little sepal collar where the stalk goes in.
  turned(m, [0, -0.06, 0], UP, 0.11, [[0.5, 0], [1, 0.4], [0.85, 1], [0.35, 1.5], [0, 1.6]], { sides: ctx.sides(7), paint: v => m.flex(sway, 0.25, phase).skin(0.3, 0.4).ink(pal.stemAt(0.7 + v * 0.2), 0.7).glow() })
  if (!lace) {
    surface(m, ctx.k(n * 10, 20), ctx.k(24, 10), (u, v) => { const a = u * TAU, r = prof(v) * sec(a, v); return [Math.cos(a) * r, Y(v, a), Math.sin(a) * r] }, {
      loop: true, glass: true, paint: (u, v, p) => {
        const a = u * TAU, vein = Math.max(rib(a, v) ** 40, 0.55 * Math.abs(Math.cos((a - tw * v) * n)) ** 40), [f1, f2] = cells(p[0] * o.net * 1.7 + seed, p[1] * o.net * 1.7, p[2] * o.net * 1.7), net = smooth(0.1, 0, f2 - f1) * smooth(0.04, 0.22, v) * ripe, w = Math.max(vein, net * 0.8)
        const c = lerp(pal.leafAt(0.25 + v * 0.45), lerp(pal.discAt(0.3 + v * 0.45), pal.backAt(0.5 + v * 0.45), 0.45), smooth(0.1, 0.8, ripe)).map((x, i) => mix(x, pal.top[i], w * 0.6) * (1 - 0.32 * w)), belly = smooth(0.18, 0.5, v) * (1 - smooth(0.82, 1, v))
        m.flex(sway, 0.25 + 0.75 * clamp(v), phase).ink(ctx.mark(c, m.world(p), 0.7), 0.6 + 0.4 * smooth(0, 0.3, v)).skin(0.5 + 0.35 * (1 - w), 0.3, 0.06).glow(pal.glow2, belly * (1 - w) * 0.3 * smooth(0.4, 1, ripe) * lit)
      },
    })
  } else {
    // Rotted: only the veins are left. Walls and holes are one distance field, so the net is melted, not stitched.
    const cell = ctx.detail > 0.75 ? 0.075 : ctx.detail > 0.4 ? 0.1 : 0.14, wall = Math.max(0.045, cell * 0.8), vw = Math.max(0.05, cell * 0.85), sc = o.net, top0 = mix(0.1, 0.22, rng.next()), keep = mix(-0.08, -0.42, rot)
    const field = (x, y, z) => {
      const rho = Math.hypot(x, z), a = Math.atan2(z, x), v = clamp(y / Lh), R0 = prof(v) * sec(a, v), shell = Math.max(Math.abs(rho - R0) * 0.85 - wall, -y - wall, y - Lh)
      if (shell > 0.25) return shell
      const [f1, f2] = cells(x * sc * 0.75 + seed, y * sc * 0.75, z * sc * 0.75), net = (f2 - f1) * 0.5 / (sc * 0.75) - vw, step = TAU / n, da = ((a - tw * v) % step + step) % step, ribd = rho * Math.min(da, step - da) - vw * 1.5
      const patch = (fbm(x * 1.1 + seed, y * 0.9, z * 1.1, 2) - keep) * 0.6
      return Math.max(shell, Math.min(net, ribd, y - Lh * top0, patch))
    }
    // Rot starts from the mouth: the top of the lantern, where the stalk goes in, stays whole paper down past the band the net keeps,
    // so the net hangs from it and no hole opens round the stalk.
    const capV = Math.min(0.4, top0 + 0.1)
    surface(m, ctx.k(n * 6, 12), ctx.k(6, 3), (u, v) => { const a = u * TAU, w = v * capV, r = prof(w) * sec(a, w) * 0.97; return [Math.cos(a) * r, Y(w, a), Math.sin(a) * r] }, {
      loop: true, thin: true, paint: (u, v, p) => { const c = lerp(lerp(pal.backAt(0.7), pal.thread, 0.4), pal.disc, 0.18); m.flex(sway, 0.25 + 0.75 * v * capV, phase).skin(0.4, 0.2).ink(ctx.mark(c, m.world(p), 0.8), 0.7 + 0.25 * v).glow() },
    })
    implicit(m, {
      min: [-1.25, -0.4, -1.25], max: [1.25, Lh + 0.1, 1.25], cell,
      near: (x, y, z, Q) => { const v = clamp(y / Lh), rho = Math.hypot(x, z); return Math.abs(rho - prof(v) * (1 - o.wing * 0.5)) < Q + 0.2 + o.wing ? field : null },
      write: (x, y, z, nx, ny, nz) => { const v = clamp(y / Lh), inner = clamp(-(x * nx + z * nz) / (Math.hypot(x, z) + 1e-4)), c = lerp(lerp(pal.backAt(0.7 + 0.3 * v), pal.thread, 0.4), pal.disc, 0.18); m.flex(sway, 0.25 + 0.75 * v, phase).skin(0.25, 0.2).ink(ctx.mark(c, m.world([x, y, z]), 0.8), 0.95 - inner * 0.4).glow(pal.glow2, inner * 0.22 * smooth(0.15, 0.5, v) * lit) },
    })
  }
  m.at()
}

/** Room a lantern of radius R hanging from top along dir takes up. */
const huskCloud = (top, dir, R, o) => { const k = mix(0.62, 1.05, o.belly), out = []; for (let j = 1; j <= 6; j++) { const v = j / 6.5, r = Math.sin(Math.PI * Math.min(0.9999, v ** k)) ** 0.8; out.push({ p: mad(top, dir, R * o.len * v), r: R * Math.max(0.25, r * (1 + o.wing * 0.3)) * 1.05, far: true }) } return out }

/** Lanternhusks: four ways of holding lanterns up. */
export function lanternhusk(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ arch: 3, zigzag: 3, stand: 2, crook: 2 })), o = ctx.once('husk', huskKind), shape = ctx.once('leaf', r => ({ ...leafShape(r), wide: r.range(0.55, 0.9), cup: r.range(-0.1, 0.25) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU), spots = [], Rh = H * g.husk
  if (plan === 'arch') for (let i = 0, n = g.arms + 2; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.25, 0.25); G.limb([Math.cos(a) * r0 * 2, 0, Math.sin(a) * r0 * 2], out(a, rng.range(0.08, 0.3)), H * rng.range(0.9, 1.3), { r0, r1: r0 * 0.35, steps: 18, wander: 0.1, curl: rng.range(1.8, 2.6), curlAxis: droop(a), flare: 0.5, depth: 1 }) }
  else if (plan === 'zigzag') {
    // Each stem ends in a lantern and two new stems carry on from beside it, so the plant zigzags as it forks.
    const top = g.tiers + 1, zig = (p, d, L, r, lv, from, roll) => { const l = G.limb(p, d, L * rng.range(0.85, 1.15), { r0: r, r1: r * 0.82, steps: 4, wander: 0.1, rise: lv ? -0.1 : 0.1, depth: lv + 1, from, tip: lv >= top }), e = l.nodes.at(-1); if (lv >= top) return; const ax = rotate(perp(l.dir), l.dir, roll); for (const s of [-1, 1]) zig(e.p, norm(rotate(l.dir, ax, s * rng.range(0.42, 0.7))), L * 0.84, r * 0.76, lv + 1, e, roll + 1.57 + rng.range(-0.4, 0.4)) }
    const n = rng.int(1, 3); for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; zig([Math.cos(a) * r0 * 2, 0, Math.sin(a) * r0 * 2], out(a, n > 1 ? 0.3 : 0.06), H * 0.28, r0 * 1.25, 0, undefined, a + 0.8) }
  } else if (plan === 'stand') {
    const trunk = G.limb([0, 0, 0], out(a0, 0.1), H * 0.55, { r0: r0 * 2.3, r1: r0 * 1.3, steps: 10, wander: 0.25, flare: 0.9, tip: false }), e = trunk.nodes.at(-1)
    for (let i = 0, n = g.arms + 2; i < n; i++) { const a = a0 + i * GOLDEN; G.limb(e.p, out(a, rng.range(0.45, 0.9)), H * rng.range(0.45, 0.7), { r0: r0 * 1.1, r1: r0 * 0.35, steps: 12, wander: 0.15, bend: [droop(a), rng.range(1.1, 1.9)], depth: 1, from: e }) }
  } else {
    // A tall stem that rises and hooks over like a lamp post, lanterns hanging along the hook; short spurs below.
    const lean = rng.range(0, 0.15), main = G.limb([0, 0, 0], out(a0, lean), H * 1.35, { r0: r0 * 1.8, r1: r0 * 0.45, steps: 22, wander: 0.08, curl: rng.range(2.6, 3.6), curlAxis: droop(a0), flare: 0.7, depth: 1 })
    for (let i = 0, n = rng.int(2, 4); i < n; i++) { const q = G.at(main, mix(0.25, 0.55, i / n)), a = a0 + Math.PI + rng.range(-1.6, 1.6); G.limb(q.p, out(a, rng.range(0.6, 0.9)), H * rng.range(0.25, 0.4), { r0: q.r * 0.6, r1: q.r * 0.2, steps: 8, wander: 0.1, bend: [droop(a), rng.range(0.8, 1.4)], depth: 2, from: q }) }
  }
  const sk = G.done()
  // Where the lanterns go: under arches and branches, at every fork of a zigzag, along the hook.
  for (const l of sk.limbs) {
    if (plan === 'zigzag') { if (l.depth > 1 && rng.chance(0.8)) spots.push({ q: nodeAt(l, 1), size: mix(1.2, 0.75, l.depth / (g.tiers + 2)), age: 1 - l.depth / (g.tiers + 3), l }); continue }
    if (!l.depth) continue
    const a = plan === 'crook' && l.depth === 1 ? 0.55 : plan === 'arch' ? 0.42 : 0.3
    along(l, a, 0.98, Rh * 2.3, (q, i, n) => (q.dir[1] < 0.7 || plan === 'stand') && rng.chance(0.88) && spots.push({ q, size: mix(1.2, 0.6, i / n) * rng.range(0.85, 1.1), age: 1 - i / n, l }))
  }
  // Lanterns first: each hangs on its stalk as one body and beats by itself, so it is turned round its branch, or hung shorter, until it
  // is clear of the stems and the lanterns already out; a lantern with no room is left off. Then the leaves fit round them.
  const space = room(H * 0.012).stems(sk.limbs), hung = []
  for (const s of spots) {
    const { q } = s, R = Rh * s.size, a0 = rng.range(0, TAU), L = R * rng.range(1, 1.8)
    find: for (const k of [1, 0.7]) for (const turn of [0, 1.1, -1.1, 2.2, -2.2, Math.PI]) {
      const side = around(q.dir, a0 + turn), from = mad(q.p, side, q.r * 0.7), d = norm(add(side, [0, -0.25, 0])), st = stalkPath(from, d, DOWN, L * k, 3.4), cloud = [...st.pts.slice(4).map(p => ({ p, r: R * 0.1, far: true })), ...huskCloud(st.end, st.dir, R, o)]
      if (!space.fits(cloud)) continue
      space.add(cloud); hung.push({ s, R, from, d, L: L * k }); break find
    }
  }
  roots(ctx, m, sk)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth > 1 ? 8 : 12, section: a => 1 - 0.08 * Math.abs(Math.cos(a * 2.5)) ** 2, color: (t, T, a) => ctx.pal.stemAt(T * 0.85).map(x => x * (0.85 + 0.15 * Math.abs(Math.cos(a * 2.5)))) })
  // Leaves, alternate: they frame the lanterns rather than hide them.
  for (const l of sk.limbs) along(l, 0.12, 0.95, H * 0.12 / Math.max(0.3, g.coverDensity), (q, i) => {
    if (!rng.chance(0.75)) return
    const size = H * g.leafSize * rng.range(0.7, 1.15), tone = rng.range(-0.1, 0.05)
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) { const s = around(q.dir, i * 2.4 + q.phase * 9 + turn), f = leafFrame(mad(q.p, s, q.r * 0.8), add(add(s, mul(q.dir, 0.5)), [0, 0.2, 0])), cloud = leafCloud(f, size, shape); if (!space.fits(cloud, l)) continue; space.add(cloud); m.at().bind(q.flex, q.phase); quiet(m, 0.35, () => stalked(ctx, m, f, size, shape, { phase: q.phase + i * 0.13, tone })); return }
  })
  let laced = 0
  for (const { s, R, from, d, L } of hung) {
    const { q } = s, ripe = clamp(g.ripe + s.age * 0.5 - 0.25 + rng.range(-0.25, 0.25)), lace = ripe > 0.6 && laced < 5 && rng.chance(g.rot), ph = q.phase + rng.range(0, 0.2)
    if (lace) laced++
    m.at().bind(q.flex, q.phase)
    const st = stalk(ctx, m, from, d, DOWN, L, R * 0.07, { sway: R * 2.2, phase: ph, turn: 3.4 })
    husk(ctx, m, st.end, st.dir, R, o, { ripe, lace, phase: ph, rot: g.rot })
  }
}
