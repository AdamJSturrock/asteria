// Rings and coils: tori that roll their light round themselves, exact helices.
import { add, clamp, cross, curve, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, frames, surface, tube, turned } from '../core/shapes.js'
import { lathe, poly, round } from './geometric.js'
import { stockRoots } from './geometric-crystal.js'

const UP = [0, 1, 0], frac = x => x - Math.floor(x)

/**
 * A ring of major radius 1 in the current frame, axis y. r: minor radius. o: { k (faces, 0 round), twist (turns of the section),
 * flutes, ribs, glass }. Light rolls from the outer equator over into the hole: along runs 0 outside to 1 inside, so a running wave,
 * or a heartbeat, travels the way a smoke ring turns. paint(U, V, p, inner) with U round the ring, V round the tube.
 */
export function torus(ctx, m, r, o, paint) {
  const ring = o.k >= 3 ? poly(o.k, Math.max(1, Math.round(6 / o.k))) : round(ctx.sides(o.sides ?? 18)), rows = ctx.k(o.rows ?? 72, 20), pts = Array.from({ length: ring.cols }, (_, i) => ring.at(i))
  const at = (U, a) => { const q = pts[Math.round(a * ring.cols) % ring.cols], t = (o.twist ?? 0) * U, c = Math.cos(t), s = Math.sin(t), x = q[0] * c - q[1] * s, y = q[0] * s + q[1] * c; return [x, y, q[2] + t] }
  surface(m, ring.cols, rows, (a, b) => {
    const U = b * TAU, [x, y, V] = at(U, a), k = r * (1 + (o.ribs ? o.ribs[1] * Math.abs(Math.cos(U * o.ribs[0] / 2)) ** 3 : 0) + (o.flutes ? o.flutes[1] * Math.cos(V * o.flutes[0]) : 0)), R = 1 + x * k
    return [Math.cos(U) * R, y * k, Math.sin(U) * R]
  }, { loop: true, flip: true, glass: !!o.glass, paint: (a, b, p) => { const U = b * TAU, [x, , V] = at(U, a); m.flex(0, (1 - x) / 2, U / TAU); paint(U, V, p, smooth(0.2, -0.9, x)) } })
}

/** Toruses: stalks crowned by rings that roll their light round themselves. */
export function toruswort(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('ring', r => r.pick(['torus', 'glass', 'gyro', 'toroid', 'stack', 'torus']))
  const o = ctx.once('rings', r => ({ minor: (kind === 'toroid' ? r.range(0.22, 0.34) : r.range(0.13, 0.3)) * (kind === 'gyro' ? 0.25 : 1), k: kind === 'toroid' ? r.pick([3, 4, 4, 5, 6]) : 0, twist: r.int(1, 3), flutes: r.int(8, 20), ribs: r.chance(0.6) ? r.int(16, 40) : 0, stripes: [r.int(2, 7), r.pick([1, 2, 3])], wheel: r.chance(0.45), spokes: r.int(3, 6), fringe: r.chance(0.75), gem: r.pick([4, 5, 6, 8]), beads: r.chance(0.55) ? r.int(70, 160) : 0, skin: r.pick(['plain', 'stripes', 'stripes']) }))
  const n = Math.max(kind === 'toroid' || kind === 'stack' ? 2 : 1, Math.round(g.arms)), R0 = H * 0.13 * g.tipSize / Math.max(1, Math.sqrt(n) * 0.6), heads = []
  stockRoots(ctx, m, H * 0.04)
  leaves(ctx, m, Math.round(g.leaves), H)
  for (let i = 0; i < n; i++) {
    // A stalk of stacked washers, leaning out of the rosette and back up.
    const a = i * GOLDEN + rng.range(-0.3, 0.3), q = n > 1 ? Math.sqrt((i + 0.5) / n) : 0, h = H * mix(1, 0.6, q) * rng.range(0.88, 1) - R0 * (o.wheel ? 2.1 : 0.9), out = [Math.cos(a), 0, Math.sin(a)]
    // Lean out until this crown clears the ones already grown.
    let lean = mix(0.08, 0.45, g.spread) * (0.3 + q); for (let k = 0; k < 6 && heads.some(e => Math.hypot(e[0] - out[0] * h * lean, e[1] - h, e[2] - out[2] * h * lean) < R0 * 2.3); k++) lean += 0.12
    heads.push([out[0] * h * lean, h, out[2] * h * lean])
    const pts = curve([[out[0] * H * 0.02, 0, out[2] * H * 0.02], add(mul(out, h * lean * 0.5), [0, h * 0.35, 0]), add(mul(out, h * lean * 0.85), [0, h * 0.7, 0]), add(mul(out, h * lean * (0.7 + rng.range(-0.2, 0.3))), [0, h, 0])], ctx.k(30, 12)), fs = frames(pts), tip = fs[fs.length - 1], w = H * g.girth * rng.range(0.85, 1.15), rings = rng.range(26, 46), ph = i / n
    m.at(); tube(m, fs, { keepRoot: true, sides: ctx.sides(12), radius: t => w * (1.25 - t * 0.45 + 0.6 * Math.exp(-t * 18)) * (1 + 0.12 * Math.abs(Math.sin(t * rings * Math.PI)) ** 0.3), paint: (t, an, p) => { const k = Math.abs(Math.sin(t * rings * Math.PI)) ** 0.3; m.root(pts[Math.round(t * (pts.length - 1))], UP, false).bind(t * 0.9, ph).flex(0).skin(0.3, 0.6).ink(ctx.mark(pal.stemAt(0.1 + t * 0.8).map(x => x * (0.7 + 0.35 * k)), p, t), ctx.ground(p)).glow(pal.glow, (1 - k) * 0.35 * t * ctx.lit) } })
    m.bind(0.9, ph)
    head(ctx, m, tip, R0 * rng.range(0.85, 1.15), kind, o, w, ph)
  }
  m.at()
}

/** One crown of rings on a stalk end f. */
function head(ctx, m, f, R, kind, o, w, ph) {
  const { rng, pal } = ctx, stripe = (U, V) => o.skin === 'stripes' ? 0.5 + 0.5 * Math.sin(U * o.stripes[0] * 2 + V * o.stripes[1]) : 0.5
  const skin = (U, V, p, inner, tone = 0) => { const s = stripe(U, V); m.skin(0.45, 0.75, 0.35).ink(pal.discAt(clamp(0.25 + tone + s * 0.45 + inner * 0.25)).map(x => x * (0.75 + 0.25 * s)), 0.55 + 0.45 * (1 - inner)).glow(inner > 0.5 ? pal.glow : pal.glow2, (inner * 0.75 + (s > 0.92 ? 0.25 : 0)) * ctx.lit) }
  if (kind === 'stack') { // halos threaded on the stalk's end, smaller as they climb
    const n = rng.int(3, 6)
    for (let j = 0; j < n; j++) { const s = R * mix(1, 0.45, j / n), c = mad(f.o, f.y, -R * 0.9 + j * R * 0.42); m.at(frame(c, f.y, f.x), s).anchor(f.o, f.y); torus(ctx, m, o.minor * 0.6, { ribs: o.ribs ? [o.ribs, 0.06] : 0 }, (U, V, p, inner) => skin(U, V, p, inner, j / n * 0.2)) }
    m.at(frame(mad(f.o, f.y, R * 0.8), f.y), R * 0.18).anchor(f.o, f.y); turned(m, [0, -0.4, 0], [0, 1, 0], 1, PROFILES.drop, { sides: ctx.sides(10), paint: v => m.flex(0, v, ph).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }); return m.at()
  }
  // The ring stands as a wheel on the stalk, or lies across it as a halo held by spokes.
  const wheel = o.wheel && kind !== 'gyro', side = perp(f.y), c = wheel ? mad(f.o, f.y, R * (1 + o.minor * 0.9)) : mad(f.o, f.y, R * 0.55), axis = wheel ? side : f.y, F = frame(c, axis, wheel ? f.y : f.x)
  if (wheel) { m.at(); tube(m, [mad(f.o, f.y, -w * 2), mad(f.o, f.y, R * o.minor * 0.5)], { sides: ctx.sides(12), radius: t => w * (1 + t * 1.6), cap: 'none', paint: t => m.root(f.o, f.y).bind(0.9, ph).flex(0).skin(0.4, 0.6).ink(pal.stemAt(0.9 + t * 0.1)).glow(pal.glow, t * 0.4 * ctx.lit) }) }
  else if (kind !== 'gyro') for (let j = 0; j < o.spokes; j++) { const a = j / o.spokes * TAU, e = add(c, add(mul(F.x, Math.cos(a) * R * (1 - o.minor * 0.6)), mul(F.z, Math.sin(a) * R * (1 - o.minor * 0.6)))); m.at(); tube(m, curve([f.o, mad(mad(f.o, f.y, R * 0.12), sub(e, c), 0.3), mad(e, f.y, -R * o.minor * 0.6)], 10), { sides: ctx.sides(6), radius: t => w * mix(0.7, 0.35, t), cap: 'none', paint: t => m.root(f.o, f.y).bind(0.9, ph).flex(0).skin(0.4, 0.6).ink(pal.stemAt(0.85 + t * 0.15)).glow(pal.glow, t * 0.5 * ctx.lit) }) }
  m.at(F, R).anchor(f.o, f.y)
  if (kind === 'gyro') { // nested hoops round a lit core, each on its own tilt
    const n = rng.int(2, 4) // a cut gem for a heart, lit from within
    lathe(m, poly(o.gem, 1, 0, 0.3, 0.3), [[0, -0.42], [1, -0.08, 1], [1, 0.08, 1], [0, 0.42]], { glass: true, paint: (row, at) => m.flex(0, 1, ph).skin(0.75, 1, 0.6).ink(pal.discAt(0.5 + at[3] * 0.4)).glow(pal.glow2, (0.25 + at[3] * 0.4) * ctx.lit) })
    turned(m, [0, -0.16, 0], [0, 1, 0], 0.16, PROFILES.ball, { sides: ctx.sides(10), paint: () => m.skin(0.6, 0.9).ink(pal.throat).glow(pal.glow2, 0.95 * ctx.lit) })
    for (let j = 0; j < n; j++) { const s = mix(1, 0.62, j / Math.max(1, n - 1)), t = rotate(UP, rotate([1, 0, 0], UP, j * 2.1), 0.5 + j * 0.7); m.at(frame(c, dirIn(F, t), F.x), R * s).anchor(f.o, f.y); torus(ctx, m, o.minor / s, { sides: 10, rows: 64 }, (U, V, p, inner) => skin(U, V, p, inner, j * 0.15)) }
    return m.at()
  }
  torus(ctx, m, o.minor, { k: o.k, twist: o.k ? o.twist * TAU / o.k : 0, glass: kind === 'glass', ribs: !o.k && o.ribs ? [o.ribs, 0.05] : 0, flutes: kind === 'torus' ? [o.flutes, 0.03] : 0 }, kind === 'glass' ? (U, V, p, inner) => m.skin(0.92 - inner * 0.2, 1, 0.4).ink(pal.discAt(0.4 + inner * 0.4)).glow(pal.glow, inner * 0.35 * ctx.lit) : skin)
  if (o.beads && kind !== 'glass') for (let j = 0, n = ctx.count(o.beads); j < n; j++) { // a crowded rim of nubs on the outer edge
    const U = j / n * TAU + rng.range(-0.01, 0.01), V = rng.range(-1.1, 1.1), k = o.minor * (o.k ? 1.05 : 1), d = [Math.cos(U) * Math.cos(V), Math.sin(V), Math.sin(U) * Math.cos(V)], p = [Math.cos(U) * (1 + Math.cos(V) * k * 0.97), Math.sin(V) * k * 0.97, Math.sin(U) * (1 + Math.cos(V) * k * 0.97)], s = o.minor * rng.range(0.06, 0.11)
    m.flex(s * 0.8, 0, frac(U / TAU * 4)); turned(m, p, d, s, PROFILES.nub, { sides: 5, paint: v => m.skin(0.5, 0.8, 0.3).ink(pal.nubAt(0.2 + v * 0.8)).glow(pal.glow2, v ** 2 * 0.5 * ctx.lit) })
  }
  if (kind === 'glass') { // a lit cord and beads of light inside the clear ring
    torus(ctx, m, o.minor * 0.18, { sides: 8, rows: 64 }, () => m.skin(0.6, 0.8).ink(pal.throat).glow(pal.glow2, 0.95 * ctx.lit))
    for (let j = 0, n = ctx.count(14); j < n; j++) { const U = j / n * TAU; m.flex(0, 0.5, j / n); turned(m, [Math.cos(U) * (1 + o.minor * 0.45), -o.minor * 0.12, Math.sin(U) * (1 + o.minor * 0.45)], [0, 1, 0], o.minor * 0.12, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) }
  }
  if (kind === 'torus' && o.fringe) { // a soap-film across the hole and hairs round its edge, lit at the tips
    const e = 1 - o.minor * 0.95
    surface(m, ctx.k(48, 16), ctx.k(8, 4), (u, v) => { const a = u * TAU, q = v * e; return [Math.cos(a) * q, 0.04 * Math.sin(a * 3) * v * v - 0.06 * (1 - v * v), Math.sin(a) * q] }, { loop: true, thin: true, paint: (u, v) => { const ripple = Math.abs(Math.sin(v * 9 * Math.PI)) ** 16 * v; m.flex(0, 1, u).skin(1, 0.95, 1).ink(pal.rim.map((x, k) => mix(x, pal.throat[k], 0.3 * (1 - v)))).glow(pal.glow, (ripple * 0.3 + smooth(0.85, 1, v) * 0.35) * ctx.lit) } })
    for (let j = 0, n = ctx.count(70); j < n; j++) { const U = j / n * TAU + rng.range(-0.03, 0.03), s = j % 2 ? 1 : -1, base = [Math.cos(U) * e, s * o.minor * 0.3, Math.sin(U) * e], d = norm([-Math.cos(U) * 0.6, s * 0.8, -Math.sin(U) * 0.6]), L = o.minor * rng.range(0.6, 1.3); turned(m, base, d, L * 0.06, [[1, 0], [0.6, 7], [0.4, 14], [1.3, 16], [0, 17.5]], { sides: 4, paint: v => m.flex(L * 0.4, 1, frac(U / TAU * 3)).skin(0.6, 0.6).ink(pal.threadAt(v)).glow(pal.glow2, v ** 3 * 0.9 * ctx.lit) }) }
  }
  m.at()
}
const dirIn = (F, t) => norm(add(mul(F.x, t[0]), add(mul(F.y, t[1]), mul(F.z, t[2]))))

/** Crescent leaves: half rings that spring from the foot and arch back to the ground. */
function leaves(ctx, m, n, H) {
  const { rng, pal } = ctx
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.25, 0.25), out = [Math.cos(a), 0, Math.sin(a)], rho = H * rng.range(0.1, 0.2), top = rng.range(2.2, 2.9), w = rho * rng.range(0.12, 0.2), N = ctx.k(24, 10)
    const pts = Array.from({ length: N + 1 }, (_, j) => { const th = j / N * top; return add(mul(out, rho * (1 - Math.cos(th)) + H * 0.015), [0, rho * Math.sin(th) * 1.3, 0]) })
    m.at(); tube(m, pts, { sides: ctx.sides(10), flat: 0.42, twist: 0, cap: 'point', radius: t => w * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)) ** 0.6, paint: (t, an, p) => { const mid = Math.abs(Math.cos(an)) ** 8; m.root(pts[0], UP).bind(0, i / n).flex(rho * 0.2, t, i / n).skin(0.55, 0.55).ink(ctx.mark(pal.leafAt(clamp(0.15 + t * 0.7)), p, t), 0.5 + 0.5 * smooth(0, rho * 0.4, p[1])).glow(pal.glow, mid * (0.25 + 0.5 * t) * ctx.lit) } })
  }
}

/** A coil of wire round a path: helix(path, radius(t), turns, phase) -> points, with the path's own frames so it follows any curve. */
export function helix(path, radius, turns, phase = 0) {
  const fs = frames(path); return fs.map(f => { const a = turns * TAU * f.t + phase, r = radius(f.t); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) })
}

/** Coilspires: a trunk of perfect coils, two or three strands or one great corkscrew, and beads of light that ride them. */
export function coilspire(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('coil', r => r.pick(['dna', 'braid', 'cone', 'corkscrew']))
  const o = ctx.once('coils', r => ({ square: r.chance(0.3) ? r.range(0.6, 1) : 0, rungs: r.int(5, 9), spring: r.range(0.012, 0.024), drop: r.pick(['drop', 'ball', 'crystal']) }))
  const n = { dna: 2, braid: 3, cone: rng.int(2, 3), corkscrew: 1 }[kind], top = H * (kind === 'cone' ? 0.96 : rng.range(0.55, 0.7)), R0 = H * g.girth * { dna: 1, braid: 0.7, cone: 3.2, corkscrew: 2 }[kind], turns = g.turns * { dna: 1, braid: 1.6, cone: 1.2, corkscrew: 0.7 }[kind]
  const lean = rng.range(0, 0.1) * H, la = rng.range(0, TAU), axis = t => [Math.cos(la) * lean * Math.sin(t * 2.4), t * top, Math.sin(la) * lean * Math.sin(t * 2.4)]
  const radius = t => (kind === 'cone' ? R0 * (1 - t * 0.9) : R0 * (1 - t * 0.3)) * (1 + (R0 > H * 0.07 ? 0.25 : 1.4) * Math.exp(-t * 16)), w0 = H * g.thick, N = ctx.k(Math.round(60 * turns), 50), ph0 = rng.next()
  m.angular = o.square ? { square: o.square, facets: 0 } : null
  stockRoots(ctx, m, R0 * 1.5)
  const strands = []
  for (let i = 0; i < n; i++) {
    const ph = i / n * TAU, pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N, a = turns * TAU * t + ph, c = axis(t), r = radius(t); return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r] }); strands.push(pts)
    m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(10), radius: t => w0 * (1.3 - t * 0.6) * (1 + 0.8 * Math.exp(-t * 20)), paint: (t, an, p) => m.root(axis(t), UP, false).bind(t * 0.75, ph0).flex(0).skin(0.35, 0.75, 0.25).ink(ctx.mark(pal.stemAt(0.08 + t * 0.85), p, t), ctx.ground(p)).glow(pal.glow, (0.12 + 0.2 * t) * ctx.lit) })
    for (let j = 0, k = ctx.count(Math.round(g.beads * (n > 2 ? 0.5 : 1))); j < k; j++) { const t = mix(0.12, 0.98, (j + 0.5) / k), q = Math.round(t * N), d = norm(sub(pts[Math.min(N, q + 1)], pts[Math.max(0, q - 1)])), s = w0 * (1.3 - t * 0.6) * rng.range(1.25, 1.6); m.at().bind(t * 0.75, ph0).flex(0); turned(m, mad(pts[q], d, -s * 0.95), d, s, PROFILES.ball, { sides: ctx.sides(9), paint: () => m.skin(0.7, 0.95, 0.4).ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) }) }
  }
  m.angular = null
  if (kind === 'corkscrew') { m.at(); tube(m, Array.from({ length: 25 }, (_, j) => axis(j / 24)), { keepRoot: true, sides: ctx.sides(8), radius: t => w0 * 0.55 * (1.2 - t * 0.6), paint: (t, an, p) => m.root(axis(t), UP, false).bind(t * 0.75, ph0).flex(0).skin(0.6, 0.8).ink(pal.discAt(0.3 + t * 0.6)).glow(pal.glow, 0.6 * ctx.lit) }) }
  if (kind === 'dna') for (let j = 0, k = Math.round(o.rungs * g.turns); j < k; j++) { // rungs across the double coil, a light at each middle
    const t = mix(0.14, 0.97, (j + 0.5) / k), q = Math.round(t * N), a = strands[0][q], b = strands[1][q], mid = lerp2(a, b)
    m.at(); tube(m, [a, mid, b], { sides: ctx.sides(6), cap: 'none', radius: () => w0 * 0.42, paint: (s, an, p) => m.root(axis(t), UP, false).bind(t * 0.75, ph0).flex(0).skin(0.5, 0.7).ink(pal.discAt(0.3 + Math.abs(s - 0.5))).glow(pal.glow, (1 - Math.abs(s - 0.5) * 2) * 0.6 * ctx.lit) })
    m.at().bind(t * 0.75, ph0); turned(m, mad(mid, UP, -w0 * 1.1), UP, w0 * 1.1, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
  }
  const end = axis(1), springs = Math.round(g.arms), drop = (p, d, s, amp, t, ph) => { m.flex(amp, 1, ph); turned(m, mad(p, d, -s * 0.4), d, s, PROFILES[o.drop], { sides: ctx.sides(8), paint: () => m.skin(0.7, 0.95, 0.4).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }) }
  // A spring: a fine coil round an arching path, hung with a lit drop.
  const spring = (path, r, L, ph, root, t0 = 0.75) => {
    const turns = L / (r * 3.2), pts = helix(curve(path, Math.max(24, Math.round(turns * 12 * ctx.fine))), t => r * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, 0.15 + t))), turns, ph * TAU)
    m.at().anchor(root, UP); m.held = true
    tube(m, pts, { sides: ctx.sides(6), radius: t => H * o.spring * 0.28 * (1.2 - t * 0.5), paint: t => m.bind(t0, ph0).flex(L * 0.3, t, ph).skin(0.5, 0.7).ink(pal.threadAt(t * 0.9)).glow(pal.glow, (0.15 + 0.35 * t) * ctx.lit) })
    drop(path[path.length - 1], norm(sub(path[path.length - 1], path[path.length - 2])), H * o.spring * 0.9, L * 0.3, 1, ph); m.held = false
  }
  if (kind === 'dna' || kind === 'corkscrew') for (let i = 0; i < springs; i++) { // a weeping crown of springs
    const a = i / springs * TAU + rng.range(-0.2, 0.2), out = [Math.cos(a), 0, Math.sin(a)], L = H * rng.range(0.35, 0.6) * g.reach, s = mad(end, out, R0 * 0.4)
    const path = curve([s, add(mad(s, out, L * 0.25), [0, L * 0.3, 0]), add(mad(s, out, L * 0.5), [0, L * 0.15, 0]), add(mad(s, out, L * 0.62), [0, -L * 0.35, 0])], ctx.k(36, 14))
    m.at(); tube(m, path.slice(0, Math.round(path.length * 0.35)), { keepRoot: true, sides: ctx.sides(7), radius: t => w0 * mix(0.8, 0.35, t), cap: 'none', paint: t => m.root(end, UP, false).bind(0.75 + t * 0.1, ph0).flex(0).skin(0.4, 0.7).ink(pal.stemAt(0.9)).glow(pal.glow, 0.2 * ctx.lit) })
    spring(path, H * o.spring * mix(1.2, 2, rng.next()), L, i / springs, end)
  }
  else if (kind === 'braid') for (let i = 0; i < 3; i++) { // the braid comes apart into three croziers, and smaller ones between
    for (const big of [1, 0.45, 0.45]) {
      const a = i / 3 * TAU + (big < 1 ? rng.range(-0.9, 0.9) : 0) + ph0 * TAU, out = [Math.cos(a), 0, Math.sin(a)], S = H * 0.17 * big * g.reach * rng.range(0.85, 1.15), c = add(mad(end, out, S * 1.1), [0, S * (big < 1 ? 0.2 : 0.75), 0]), M = ctx.k(60, 24)
      const pts = [end, ...Array.from({ length: M + 1 }, (_, j) => { const s = j / M, ang = Math.PI * 1.1 - s * Math.PI * 3.6, r = S * Math.exp(-s * 2.2); return add(c, add(mul(out, Math.cos(ang) * r), [0, Math.sin(ang) * r, 0])) })]
      m.at().anchor(end, UP); m.held = true
      tube(m, pts, { sides: ctx.sides(9), radius: t => w0 * big * mix(1.1, 0.35, t), paint: t => m.bind(0.75, ph0).flex(S * 0.25, t, i / 3 + big).skin(0.4, 0.75, 0.25).ink(pal.stemAt(0.85 + t * 0.15).map((x, k) => mix(x, pal.disc[k], t))).glow(pal.glow, smooth(0.6, 1, t) * 0.8 * ctx.lit) })
      drop(pts[pts.length - 1], norm(sub(pts[pts.length - 1], pts[pts.length - 2])), w0 * big * 1.4, S * 0.25, 1, i / 3 + big); m.held = false
    }
  }
  else for (let j = 0, k = ctx.count(Math.round(springs * 3.5)); j < k; j++) { // pendant springs from every turn of the cone
    const t = mix(0.1, 0.85, (j + rng.next()) / k), q = Math.round(t * N), p = strands[j % n][q], L = H * rng.range(0.1, 0.24) * (1.2 - t * 0.6) * g.reach
    spring([p, mad(p, UP, -L * 0.5), mad(p, UP, -L)], H * o.spring * 0.8, L, rng.next(), p, t * 0.75)
  }
  if (kind === 'cone') { m.at(); const tip = Array.from({ length: 30 }, (_, j) => { const t = j / 29, a = t * 9, r = H * 0.012 * (1 - t); return add(end, [Math.cos(a) * r, t * H * 0.06, Math.sin(a) * r]) }); tube(m, tip, { keepRoot: true, sides: 6, cap: 'point', radius: t => w0 * 0.5 * (1 - t), paint: t => m.root(end, UP, false).bind(0.8, ph0).flex(0).ink(pal.rim).glow(pal.glow2, t * ctx.lit) }) }
  m.at()
}
const lerp2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
