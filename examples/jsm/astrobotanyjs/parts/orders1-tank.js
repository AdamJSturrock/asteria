// Tankstars: rosettes whose overlapping leaf bases hold a lit pool, neon spikes of bracts, roots that trail in the air.
import { add, clamp, cross, curve, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cord, hold, mixc, pathAt, scale } from './orders1.js'

/**
 * A rosette of channelled leaves round axis `up` from c. R: longest leaf. o: { leaves, splay, droop, cup, base, tank, bands, blush, spots, curly, spines }.
 * Returns the pool's middle and radius. The pool is clear and lit, with motes drifting in it.
 */
export function rosette(ctx, m, c, up, R, o, { phase = 0, bf = 0 } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0), seed = rng.range(0, 40), tr = R * o.tank, n = o.leaves
  // Leaves, spines, pool and motes are one body, so a beat keeps the spines on and the motes in the pool. It pivots at the middle
  // of the pool, where a spike's foot is centred, so a spike breathing does not drag the rosette.
  hold(m, mad(c, up, tr * 1.25), up).bind(bf, phase)
  for (let i = 0; i < n; i++) {
    const age = 1 - i / (n - 1), a = i * GOLDEN + rng.range(-0.1, 0.1), out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), side = norm(cross(up, out)), L = R * mix(0.42, 1, age ** 0.7) * rng.range(0.88, 1.1)
    const el = mix(0.25, o.splay, age) + rng.range(-0.08, 0.08), N = ctx.k(16, 7), pts = [], dirs = [], curl = o.curly * rng.range(0.6, 1.4) * (rng.chance(0.5) ? 1 : -1); let p = add(c, mul(out, Math.max(tr * 0.3 * age, R * 0.05))) // the youngest still leave room for a spike
    for (let k = 0; k <= N; k++) { const v = k / N, f = mix(0.06, el, smooth(0.04, 0.38, v)) + o.droop * (0.3 + age) * smooth(0.4, 1, v) ** 1.3, d = norm(add(add(mul(up, Math.cos(f)), mul(out, Math.sin(f))), mul(side, curl * Math.sin(v * 5) * v))); pts.push(p); dirs.push(d); p = mad(p, d, L / N) }
    const ph = phase + a / TAU * 0.25, wb = R * o.base, wm = wb * 0.62
    surface(m, ctx.k(6, 3), N, (u, v) => {
      const k = Math.round(v * N), q = pts[k], d = dirs[k], s = norm(cross(d, cross(side, d))), nf = cross(d, s), x = (u - 0.5) * 2
      const w = mix(wb, wm, smooth(0, 0.3, v)) * (1 - smooth(0.55, 1, v) ** 1.4 * 0.96)
      return add(q, add(mul(s, x * w), mul(nf, (x * x - 0.35) * w * o.cup)))
    }, {
      thin: true, paint: (u, v, q) => {
        const x = Math.abs(u - 0.5) * 2, band = o.bands ? smooth(0.5, 0.95, Math.sin(v * o.bands * TAU + x * 0.6 + seed)) : 0, heart = (1 - smooth(0.08, 0.42, v)) * (1 - age * 0.7) * o.blush, edge = smooth(0.82, 1, x)
        let col = pal.leafAt(clamp(0.12 + v * 0.62 + age * 0.08)); col = mixc(col, pal.rim, band * 0.55 + edge * 0.25); col = mixc(col, pal.disc, heart)
        if (o.spots) { const [f1] = cells(q[0] / R * 9 + seed, q[1] / R * 9, q[2] / R * 9); col = mixc(col, scale(pal.base, 0.8), smooth(0.3, 0.12, f1) * 0.7) }
        m.flex(L * 0.1, v, ph).skin(0.5, 0.65, band * 0.3).ink(ctx.mark(col, q, 0.5), 0.45 + 0.55 * smooth(0, 0.4, v)).glow(pal.glow, (heart * 0.5 + (1 - smooth(0, 0.25, v)) * 0.35) * ctx.lit)
      },
    })
    if (o.spines) for (let k = 2; k < N - 1; k += 1) for (const sgn of [-1, 1]) { // hooked teeth along both margins
      const d = dirs[k], s = norm(cross(d, cross(side, d))), w = mix(wb, wm, smooth(0, 0.3, k / N)) * (1 - smooth(0.55, 1, k / N) ** 1.4 * 0.96), e = add(pts[k], mul(s, sgn * w))
      turned(m, e, norm(add(mul(s, sgn), mul(d, 0.6))), w * 0.12, PROFILES.spine, { sides: 3, paint: t => m.flex(L * 0.1, k / N, ph).ink(pal.nubAt(0.4 + t * 0.6)).glow() })
    }
  }
  // The pool: a clear lit meniscus between the inner leaf bases, motes drifting under it.
  const pc = mad(c, up, tr * 1.25), pr = tr * 0.95
  surface(m, ctx.k(24, 10), ctx.k(5, 3), (u, v) => { const a = u * TAU, q = add(mul(x0, Math.cos(a) * pr * v), mul(z0, Math.sin(a) * pr * v)); return add(add(pc, q), mul(up, -pr * 0.12 * (1 - v * v))) }, { loop: true, glass: true, paint: (u, v) => m.flex(0).skin(0.9, 1, 0.3).ink(mixc(pal.glow, pal.thread, 0.3), 0.9).glow(pal.glow, (0.65 + 0.35 * Math.sin(v * 14 + u * 6)) * ctx.lit) })
  for (let k = 0, km = ctx.count(9); k < km; k++) { const a = k * GOLDEN, q = Math.sqrt((k + 0.5) / km) * pr * 0.75; turned(m, add(add(pc, add(mul(x0, Math.cos(a) * q), mul(z0, Math.sin(a) * q))), mul(up, -pr * rng.range(0.15, 0.45))), up, pr * rng.range(0.05, 0.09), PROFILES.ball, { sides: 6, paint: () => m.flex(0).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }) }
  m.at(); return { p: pc, r: pr }
}

/** A cupped pointed bract in the plant's neon, lit at its tip. Writes in the current frame. */
function bract(ctx, m, p, d, side, L, w, { phase, amp, along, tone = 0 }) {
  const { pal } = ctx, n = cross(side, d)
  surface(m, ctx.k(5, 3), ctx.k(7, 4), (u, v) => { const x = (u - 0.5) * 2, wd = w * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.12)) ** 0.7 * (1 - v * 0.6), bend = v * v * 0.25 * L; return add(add(p, mul(d, v * L)), add(mul(side, x * wd), mul(n, x * x * wd * 0.6 + bend))) }, {
    thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2; m.flex(amp, along, phase).skin(0.55, 0.75, 0.15).ink(mixc(pal.discAt(clamp(0.45 + v * 0.4 + tone)), pal.rim, smooth(0.8, 1, x) * 0.5), 0.6 + 0.4 * v).glow(pal.glow2, (smooth(0.6, 1, v) * 0.55 + smooth(0.85, 1, x) * 0.3) * ctx.lit) },
  })
}

/** A neon flower spike rising from the pool. kind: torch (spiral cone of bracts), sword (two flat ranks), panicle (lit beads on side branches). */
export function spike(ctx, m, c, up, Hs, kind, { phase = 0, bf = 0 } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0), lean = add(mul(x0, rng.range(-1, 1) * 0.12), mul(z0, rng.range(-1, 1) * 0.12)), pts = curve([c, mad(c, up, Hs * 0.5), add(mad(c, up, Hs), mul(lean, Hs))], ctx.k(14, 6)), N = pts.length - 1, amp = Hs * 0.12
  const at = t => pts[Math.round(clamp(t) * N)], tan = t => norm(sub(at(t + 0.05), at(t - 0.05)))
  // The axis is a stem, so a beat never stretches the spike; each bract, with its bead, is a small body that beats on it.
  m.at().bind(bf, phase)
  cord(m, pts, t => Hs * 0.025 * (1.2 - 0.6 * t), { sides: ctx.sides(8), cap: 'round', paint: t => m.flex(amp, t, phase).skin(0.4, 0.6).ink(mixc(pal.leafAt(0.4), pal.disc, t), 0.7).glow(pal.glow, t * 0.2 * ctx.lit) })
  const on = (t, d) => hold(m, at(t), d)
  if (kind === 'torch') {
    const n = ctx.count(30) + 6
    for (let i = 0; i < n; i++) { const t = mix(0.35, 0.97, i / n), a = i * GOLDEN, d0 = tan(t), out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), k = Math.sin(Math.PI * mix(0.15, 1, (t - 0.35) / 0.62)) ** 0.6, d = norm(add(mul(d0, 1.1), mul(out, 0.6 + 0.4 * k))), side = norm(cross(d, out)); on(t, d); bract(ctx, m, at(t), d, side, Hs * 0.2 * (0.45 + 0.55 * k), Hs * 0.06 * (0.5 + 0.5 * k), { phase, amp, along: t, tone: -0.1 + t * 0.2 }) }
  } else if (kind === 'sword') {
    const n = ctx.count(18) + 6, plane = norm(cross(up, x0))
    for (let i = 0; i < n; i++) { const t = mix(0.4, 0.98, i / n), s = i % 2 ? 1 : -1, d0 = tan(t), k = 1 - (t - 0.4) / 0.58 * 0.5, d = norm(add(d0, mul(plane, s * 0.75))); on(t, d); bract(ctx, m, at(t), d, x0, Hs * 0.16 * k, Hs * 0.055 * k, { phase, amp, along: t }); if (i % 2 && rng.chance(0.7)) { m.flex(amp, t, phase); turned(m, mad(at(t), d, Hs * 0.13 * k), norm(add(d, d0)), Hs * 0.012, [[0.6, 0], [0.7, 3], [1.2, 4.4], [0, 5]], { sides: 6, paint: v => m.skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, v * 0.9 * ctx.lit) }) } }
  } else {
    const n = ctx.count(10) + 4
    for (let i = 0; i < n; i++) {
      const t = mix(0.4, 0.95, i / n), a = i * GOLDEN, out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), l = Hs * 0.22 * (1.1 - t * 0.6), b = [at(t)]; let q = at(t), d = norm(add(out, mul(up, 0.5)))
      for (let k = 0; k < 5; k++) { q = mad(q, d, l / 5); d = steer(d, up, 0.15); b.push(q) }
      cord(m, b, s => Hs * 0.008 * (1.2 - s * 0.7), { sides: ctx.sides(5), cap: 'round', paint: s => m.flex(amp, t, phase).skin(0.4, 0.6).ink(pal.discAt(0.5 + s * 0.3)).glow() })
      for (let k = 2; k <= 5; k++) { hold(m, b[k], norm(add(out, up))); turned(m, b[k], norm(add(out, up)), Hs * 0.02 * (0.7 + k * 0.1), PROFILES.ball, { sides: ctx.sides(7), paint: v => m.flex(amp, t, phase).skin(0.7, 0.95, 0.2).ink(mixc(pal.disc, pal.tip, v * 0.6)).glow(pal.glow2, (0.4 + 0.5 * v) * ctx.lit) }) }
      on(t, out); bract(ctx, m, at(t), norm(add(out, mul(up, 0.2))), norm(cross(out, up)), Hs * 0.08, Hs * 0.03, { phase, amp, along: t })
    }
  }
  m.at()
}

/** Air roots and beards: thin wavy strands that hang and stream, lit at their ends. */
export function strands(ctx, m, starts, L, w, { phase = 0, bf = 0, wave = 1, beads = false } = {}) {
  const { pal, rng } = ctx
  starts.forEach(({ p, d }, i) => {
    const l = L * rng.range(0.55, 1.2), N = ctx.k(18, 8), pts = [], q = rng.range(0, 6), f = rng.range(0.7, 1.4); let s = p, e = norm(d)
    for (let k = 0; k <= N; k++) { const t = k / N; pts.push(s); s = mad(s, e, l / N); e = norm(add(steer(e, [ctx.drift[0] * 0.3, -1, ctx.drift[2] * 0.3], 2 / N), [Math.cos(q + t * 9 * f) * 0.12 * wave, 0, Math.sin(q + t * 7 * f) * 0.12 * wave])) }
    // A strand is a stem, so a beat never stretches it, and its beads are threaded on it rather than riding something else.
    m.at().bind(bf, phase)
    cord(m, pts, t => w * (1.2 - t * 0.8), { sides: ctx.sides(5), paint: t => m.flex(l * 0.4, t, phase + i * 0.07).skin(0.5, 0.5).ink(pal.threadAt(t * 0.9), 0.6 + 0.4 * t).glow(pal.glow, smooth(0.75, 1, t) * 0.6 * ctx.lit) })
    if (beads) for (let k = 3; k < N; k += 3) { hold(m, pts[k], [0, 1, 0], false); turned(m, mad(pts[k], norm(sub(pts[k + 1], pts[k - 1])), -w * 1.6), norm(sub(pts[k + 1], pts[k - 1])), w * 1.6, PROFILES.ball, { sides: 5, paint: () => m.flex(l * 0.4, k / N, phase + i * 0.07).skin(0.7, 0.9).ink(pal.nubAt(0.6)).glow(pal.glow2, 0.5 * ctx.lit) }) }
    m.at()
  })
}

/** A floating length of dead branch, grey and lichened, a snag or two. Returns its points. */
export function driftwood(ctx, m, c, S, r) {
  const { pal, rng } = ctx, a = rng.range(0, TAU), ax = [Math.cos(a), 0, Math.sin(a)], k = rng.range(-0.25, 0.25), pts = curve([mad(c, ax, -S), add(mad(c, ax, -S * 0.4), [0, S * 0.12, k * S]), add(mad(c, ax, S * 0.3), [0, S * 0.08, -k * S * 0.5]), add(mad(c, ax, S), [0, -S * 0.1, 0])], ctx.k(26, 10)), seed = rng.range(0, 40)
  const grey = (p, t) => { const n = fbm(p[0] / r + seed, p[1] / r, p[2] / r, 3), [f1] = cells(p[0] / r * 1.4 + seed, p[1] / r * 1.4, p[2] / r * 1.4), base = mixc(mixc(pal.stemAt(0.15), [0.2, 0.18, 0.16], 0.6), [0.42, 0.4, 0.36], 0.3 + n * 0.5); return mixc(base, pal.rim, smooth(0.25, 0.1, f1) * 0.5) }
  // Each ring swells about its own middle: pivoted all at c, the whole branch would swell outwards from the middle of the plant.
  const wood = (P, r0, r1) => { const at = pathAt(P); return tube(m, P, { keepRoot: true, sides: ctx.sides(10), cap: 'point', radius: t => t ? mix(r0, r1, t) * (1 + 0.12 * Math.sin(t * 23 + seed)) * (0.55 + 0.45 * smooth(0, 0.03, t)) : 0, section: (q, t) => 1 + 0.1 * Math.sin(q * 5 + t * 9), paint: (t, q, p) => m.root(at(t), [0, 1, 0], false).bind(0, 0).flex(0).skin(0.05, 0.2).glow().ink(grey(p, t), 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(q))) }) }
  m.at(); wood([mad(pts[0], norm(sub(pts[0], pts[1])), r * 0.5), ...pts], r, r * 0.4) // the broken end is closed in a blunt stub
  for (let i = 0, n = rng.int(1, 3); i < n; i++) { const s = pts[Math.round(rng.range(0.2, 0.8) * (pts.length - 1))], d = norm(add([rng.range(-1, 1), rng.range(-0.2, 0.9), rng.range(-1, 1)], [0, 0, 0])), l = S * rng.range(0.15, 0.4); wood(curve([s, mad(s, d, l * 0.5), add(mad(s, d, l), [0, l * 0.1, 0])], ctx.k(8, 4)), r * 0.55, r * 0.15) }
  return pts
}

/** Roots that clasp a branch: short curls round it from the rosette's foot. */
export function clasp(ctx, m, from, pts, r) {
  const { pal, rng } = ctx; let best = 0, bd = 1e9
  pts.forEach((p, i) => { const d = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]); if (d < bd) { bd = d; best = i } })
  const q = pts[best], t = norm(sub(pts[Math.min(pts.length - 1, best + 1)], pts[Math.max(0, best - 1)])), x = perp(t), z = cross(t, x)
  m.at()
  for (let i = 0, n = rng.int(4, 8); i < n; i++) { const a0 = rng.range(0, TAU), off = rng.range(-1, 1) * r * 3, P = Array.from({ length: 9 }, (_, k) => { const a = a0 + k / 8 * rng.range(2.5, 4.5), rr = r * 1.15; return add(mad(q, t, off + k * r * 0.15), add(mul(x, Math.cos(a) * rr), mul(z, Math.sin(a) * rr))) }); P.unshift(from); cord(m, P, s => r * 0.16 * (1 - s * 0.6), { sides: ctx.sides(5), paint: () => m.bind(0, 0).flex(0).skin(0.3, 0.5).ink(pal.threadAt(0.1)).glow() }) }
}

/** The heart of a colony: a nest of old roots wound round each other, the pups growing out of it. */
export function knot(ctx, m, c, r) {
  const { pal, rng } = ctx
  m.at()
  for (let i = 0, n = ctx.count(22) + 6; i < n; i++) {
    const ax = rng.dir(), x = perp(ax), z = cross(ax, x), a0 = rng.range(0, TAU), turn = rng.range(3, 6), rr = r * rng.range(0.55, 1), w = r * rng.range(0.08, 0.15)
    const P = Array.from({ length: 15 }, (_, k) => { const a = a0 + k / 14 * turn, s = rr * (1 + 0.15 * Math.sin(k * 1.3)); return add(c, add(mul(x, Math.cos(a) * s), add(mul(z, Math.sin(a) * s), mul(ax, (k / 14 - 0.5) * r * 0.6)))) })
    const at = pathAt(P)
    tube(m, P, { keepRoot: true, sides: ctx.sides(6), cap: 'point', radius: t => w * (1 - 0.7 * Math.abs(t - 0.5) * 2) + w * 0.2, paint: (t, a, p) => m.root(at(t), [0, 1, 0], false).bind(0, 0).flex(0).skin(0.3, 0.5).glow(pal.glow, smooth(0.3, 0, Math.abs(t - 0.5)) * 0.15 * ctx.lit).ink(mixc(pal.stemAt(0.15 + t * 0.3), pal.threadAt(0.1), 0.4), 0.55 + 0.45 * smooth(-1, 1, (p[1] - c[1]) / r)) })
  }
}
