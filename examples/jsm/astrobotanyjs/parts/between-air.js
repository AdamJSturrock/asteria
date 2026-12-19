// Builders for the families of team between that live in the air: flocktrees and lureworts.
import { stock } from '../grow.js'
import { add, clamp, cross, curve, dot, frame, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { onStems } from './covers.js'
import { anchored, centre, hold } from './between.js'

const UP = [0, 1, 0]
const SEED = [[0, 0], [0.55, 0.35], [0.9, 1], [1, 1.8], [0.8, 2.8], [0.45, 3.6], [0, 4]]
const CHORD = { leaf: u => 0.75 * Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.95)) ** 0.7, moth: u => 0.95 * (1 - u ** 4) ** 0.6 * (1 - 0.38 * Math.exp(-(((u - 0.55) / 0.12) ** 2))) + 0.04, dart: u => 0.36 * (1 - u * u) ** 0.5 + 0.05, fan: u => (0.45 + 0.6 * Math.sin(Math.PI * u * 0.5) ** 0.8) * Math.sqrt(Math.max(0, 1 - u ** 8)) + 0.03 }

/** Flocktrees: bare branches whose leaves are perched things. Their paired wings beat out of step, and some have already lifted off. */
export function flocktree(ctx, m) {
  const { rng, g } = ctx, sk = stock.skeleton(ctx); stock.stem(ctx, m, sk); anchored(m, () => stock.roots(ctx, m, sk), ctx.height * 0.003)
  const W = ctx.once('wing', r => ({ kind: r.pick(['leaf', 'moth', 'dart', 'fan']), span: r.range(2.2, 3.4), sweep: r.range(0, 0.45), veins: r.int(5, 9), open: r.range(0.25, 1.05), tuft: r.chance(0.5) }))
  const spots = sk.tips.map(t => ({ p: t.p, f: t.flex, ph: t.phase }))
  onStems(ctx.fork('perch'), sk, ctx.count(g.flock), s => { if (s.n[1] > 0.25) spots.push({ p: mad(s.p, s.n, s.r * 0.15), f: s.flex, ph: s.phase }) }, { from: 0.4, minDepth: 1 })
  spots.forEach((s, i) => flit(ctx.fork('f' + i), m, s, W, rng.chance(g.lift), i))
  m.at()
}
/** One perched thing: a seed of a body gripping the twig, two veined wings in a V. Free ones hover nearby with their wings spread, still tied to the perch. */
function flit(ctx, m, s, W, free, i) {
  const { rng, pal } = ctx, H = ctx.height, sz = H * 0.022 * ctx.g.tipSize * rng.range(0.75, 1.25), ph = rng.next(), a = rng.range(0, TAU), hd = [Math.cos(a), 0, Math.sin(a)], side = cross(hd, UP)
  const c = free ? add(s.p, [rng.range(-1, 1) * H * 0.1, H * rng.range(0.04, 0.16), rng.range(-1, 1) * H * 0.1]) : add(s.p, [0, sz * 0.55, 0]), bl = sz * 2.1, br = sz * 0.5, fl = free ? H * 0.08 : 0, base = free ? 0.5 : 0
  m.at().bind(s.f, s.ph)
  // A lifted one flies on a fine lit thread from its perch: a stem, so it does not stretch on the beat, swinging as far as the flier does.
  if (free) { const end = add(c, [0, -br * 0.3, 0]), pts = curve([s.p, add(lerp(s.p, end, 0.5), [0, -dist3(s.p, end) * 0.08, 0]), end], 10), mid = centre(pts); tube(m, pts, { keepRoot: true, sides: 3, cap: 'none', radius: () => H * 0.0012, paint: t => m.root(mid(t), UP, false).flex(fl, t * base, ph).skin(0.6, 0.5).ink(pal.threadAt(0.4 + t * 0.4)).glow(pal.glow2, 0.35 * ctx.lit) }) }
  // Body, tuft, feet and wings are one creature: one pivot, at its feet or, for a flier, its middle.
  hold(m, free ? c : s.p, UP, () => {
    turned(m, mad(c, hd, -bl * 0.5), hd, br, SEED, { sides: ctx.sides(8), section: (t, v) => 1 - 0.12 * Math.max(0, -Math.sin(t)), paint: v => m.flex(fl, base, ph).skin(0.6, 0.8).ink(pal.backAt(clamp(0.25 + v * 0.6))).glow(pal.glow2, Math.sin(Math.PI * v) ** 2 * 0.5 * ctx.lit) })
    if (W.tuft) for (let k = 0; k < 5; k++) { const d = norm(add(hd, add(mul(UP, 0.4 + k * 0.1), mul(side, (k - 2) * 0.25)))); turned(m, mad(c, hd, bl * 0.42), d, sz * 0.04, [[1, 0], [0.6, 10], [0, 18]], { sides: 3, paint: v => m.flex(fl, base, ph).skin(0.6, 0.4).ink(pal.threadAt(v)).glow(pal.glow2, v ** 2 * 0.6 * ctx.lit) }) }
    if (!free) for (let k = 0; k < 3; k++) { const o = add(mad(c, hd, (k - 1) * bl * 0.22), [0, -br * 0.6, 0]); m.flex(0); tube(m, [o, add(lerp(o, s.p, 0.5), mul(side, (k % 2 ? 1 : -1) * sz * 0.15)), add(s.p, mul(hd, (k - 1) * sz * 0.2))], { sides: 3, cap: 'point', radius: t => sz * 0.06 * (1 - t * 0.6), paint: () => m.skin(0.3, 0.5).ink(pal.stemAt(0.6)).glow() }) }
    for (const sg of [-1, 1]) {
      const th = free ? rng.range(1.05, 1.45) : W.open * rng.range(0.55, 1.45), wd = norm(add(mul(UP, Math.cos(th)), mul(side, sg * Math.sin(th)))), nIn = mul(cross(hd, wd), -sg), span = sz * W.span * rng.range(0.9, 1.1), h0 = add(c, add([0, br * 0.45, 0], mul(side, sg * br * 0.25))), chord = CHORD[W.kind]
      surface(m, ctx.k(12, 5), ctx.k(9, 4), (u, v) => { const ch = chord(u) * span, x = (v - 0.5) * ch - W.sweep * u * u * span, cam = Math.sin(Math.PI * v) * ch * 0.07 + u * u * span * 0.05; return add(h0, add(mul(wd, u * span), add(mul(hd, x), mul(nIn, cam)))) }, {
        thin: true, paint: (u, v) => { const e = Math.abs(v - 0.5) * 2, vein = Math.abs(Math.sin((v - 0.5) * W.veins * Math.PI + u * 0.8)) ** 22 * (0.4 + 0.6 * u), cross2 = Math.abs(Math.sin(u * 5 * Math.PI)) ** 30 * 0.6, edge = Math.max(smooth(0.86, 1, u), smooth(0.82, 1, e)); m.flex(span * 1.1 + fl, base + (1 - base) * u, ph).skin(0.92, 0.5, 0.25).ink(pal.discAt(clamp(0.2 + u * 0.55 + e * 0.1)).map((x, k) => mix(mix(x, pal.throat[k], (1 - smooth(0, 0.35, u)) * 0.6) * (1 - vein * 0.5), pal.rim[k], edge * 0.7))).glow(pal.glow, clamp((vein + cross2) * 0.35 + edge * 0.45) * ctx.lit) },
      })
    }
  })
}
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const TOOTH = [[0, 0], [1, 0], [0.6, 4], [0.32, 8], [0, 11]]
/** Lureworts: a dark low rosette of toothed basins lit deep in the throat, and long arching rods carrying lamps that bob. */
export function lurewort(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['scoop', 'pitcher', 'trap', 'scoop'])), lamp = ctx.once('lamp', r => r.pick(['bulb', 'cluster', 'chain', 'tassel'])), n = rng.int(5, 9), R = H * 0.42 * g.spread, a0 = rng.range(0, TAU), seed = rng.range(0, 99), dark = rng.range(0.55, 0.8)
  const cs = (x, rx) => { if (kind === 'trap') { const al = 0.75; return [x * rx * Math.cos(al), Math.abs(x) * rx * Math.sin(al) - 0.12 * rx * Math.sin(Math.PI * Math.abs(x))] } const f = x * (kind === 'pitcher' ? 2.55 : 1.25); return [Math.sin(f) * rx, (1 - Math.cos(f)) * rx] }
  const O = [0, 0, 0]
  m.at().bind(0, 0)
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU + rng.range(-0.15, 0.15), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], Lb = R * rng.range(0.8, 1.1), ph = i / n, rise = kind === 'pitcher' ? rng.range(0.35, 0.6) : rng.range(0.16, 0.32), b0 = mul(out, H * 0.04)
    const rx = v => kind === 'pitcher' ? Lb * 0.17 * (0.45 + 0.55 * smooth(0, 0.5, v)) * (1 + 0.25 * smooth(0.85, 1, v)) : Lb * 0.3 * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.92)) ** 0.7 + Lb * 0.01
    const axis = v => add(b0, add(mul(out, v * Lb), [0, H * 0.012 + v * Lb * rise, 0])), P = (x, v) => { const [l, u] = cs(x, rx(v)); return add(axis(v), add(mul(side, l), [0, u, 0])) }
    // Every basin shares the rosette's pivot, so where neighbours overlap they beat as one body instead of passing through each other.
    const set = v => m.root(O, UP, true).flex(H * 0.025, v, ph)
    // The basin: dark and glossy, veined, lit deep in the throat.
    surface(m, ctx.k(24, 10), ctx.k(26, 10), (u, v) => P((u - 0.5) * 2, v), { thin: true, paint: (u, v, p) => { const x = Math.abs(u - 0.5) * 2, deep = (1 - x * x) ** 3 * Math.sin(Math.PI * Math.min(1, v * 1.1)), vein = Math.abs(Math.sin((u - 0.5) * 9 * Math.PI + v * 3)) ** 20, c = pal.stemAt(clamp(0.04 + v * 0.3 + x * 0.2)).map((q, k) => mix(q * (1 - dark * 0.75), pal.throat[k], deep ** 2 * 0.65)); set(v); m.skin(0.4, 0.9, 0.15).ink(ctx.mark(c.map(q => q * (1 - vein * 0.3)), p, v), 0.4 + 0.6 * x).glow(pal.glow, clamp(deep ** 2.5 * 0.95 + vein * deep * 0.25) * ctx.lit) } })
    // Teeth along both rims, curving in over the throat. Held, so they keep the basin's pivot and move with it.
    m.held = true
    for (const sg of [-1, 1]) { for (let j = 0, k = ctx.count(14) + 4; j < k; j++) { const v = mix(0.12, 0.97, j / (k - 1)), e = P(sg, v), inw = norm(add(mul(side, -sg * 0.9), [0, kind === 'pitcher' ? -0.8 : 0.55, 0])), l = rx(v) * (kind === 'trap' ? 0.9 : 0.5) * rng.range(0.8, 1.15); set(v); turned(m, e, norm(add(inw, [0, 0.5, 0])), l / 11, TOOTH, { sides: 4, bend: t => mul(inw, t * t * l * 0.35), paint: t => m.skin(0.4, 0.7).ink(pal.stemAt(0.3 + t * 0.5).map((q, k) => mix(q * (1 - dark * 0.5), pal.tip[k], t ** 3 * 0.6)), 0.6 + 0.4 * t).glow(pal.glow2, t ** 3 * 0.35 * ctx.lit) }) } tube(m, Array.from({ length: 21 }, (_, j) => P(sg, mix(0.05, 1, j / 20))), { keepRoot: true, sides: 5, cap: 'round', radius: t => (rx(mix(0.05, 1, t)) * 0.045 + H * 0.0015) * Math.min(1, t * 14), paint: t => { set(mix(0.05, 1, t)); m.skin(0.4, 0.9).ink(pal.stemAt(0.35).map(q => q * (1 - dark * 0.5))).glow(pal.glow2, 0.3 * ctx.lit) } }) }
    if (kind === 'pitcher') { const mo = Array.from({ length: 25 }, (_, j) => P(Math.cos(j / 24 * TAU) * 0.99, 1 - 0.02 * (1 + Math.sin(j / 24 * TAU)))); set(1); tube(m, mo, { keepRoot: true, sides: 6, cap: 'none', radius: () => rx(1) * 0.055, paint: () => m.skin(0.5, 0.9).ink(pal.stemAt(0.4).map(q => q * (1 - dark * 0.4))).glow(pal.glow2, 0.6 * ctx.lit) }) }
    m.held = false
  }
  // A dark boss in the middle, where the rods come from: closed underneath, sitting on the ground.
  m.root(O, UP, true).flex(0)
  surface(m, ctx.k(20, 10), ctx.k(10, 5), (u, v) => { const a = u * TAU, w = Math.max(0, (v - 0.2) / 0.8), r = H * 0.07 * (v < 0.2 ? v / 0.2 : Math.cos(w * Math.PI / 2)) * (1 + 0.1 * Math.sin(a * 7)); return [Math.cos(a) * r, H * 0.07 * Math.sin(w * Math.PI / 2), Math.sin(a) * r] }, { loop: true, paint: (u, v) => m.skin(0.3, 0.7).ink(pal.stemAt(0.1 + v * 0.2).map(q => q * 0.6)).glow() })
  // The rods: jointed, arching out over the rosette, each with a lamp hung at its end.
  const nr = Math.round(g.arms)
  for (let i = 0; i < nr; i++) {
    const a = a0 + (i + 0.5) / nr * TAU + rng.range(-0.4, 0.4), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], L = H * rng.range(0.85, 1.25) * (nr > 3 ? 0.85 : 1), turn = rng.range(2.1, 2.8), ph = rng.next(), pts = []
    let p = [out[0] * H * 0.02, H * 0.05, out[2] * H * 0.02], d = norm(add(UP, mul(out, 0.15)))
    for (let j = 0, N = ctx.k(30, 12); j <= N; j++) { pts.push(p); p = mad(p, d, L / N); d = norm(rotate(d, side, -turn / N * (0.35 + 1.3 * j / N))) }
    // A tip that would hang too low is raised along the rod, so its foot stays in the boss.
    const N = pts.length - 1, e = pts[N], dy = H * 0.22 - e[1]; if (dy > 0) pts.forEach((q, j) => { q[1] += dy * (j / N) ** 1.5 })
    // The rod is a stem, pivoting ring by ring: it sways and searches but does not stretch on the beat like a head would.
    const mid = centre(pts), tan = t => { const j = Math.min(N - 1, Math.round(t * N)); return norm(sub(pts[j + 1], pts[j])) }
    m.at().bind(0, 0); tube(m, pts, { keepRoot: true, sides: ctx.sides(7), cap: 'round', radius: t => H * 0.011 * (1.2 - t * 0.75) * knuck(t), paint: t => m.root(mid(t), tan(t), false).flex(L * 0.3, t, ph).skin(0.35, 0.7).ink(pal.stemAt(0.15 + t * 0.3).map(q => q * (1 - dark * 0.4))).glow(pal.glow, (0.5 + 0.5 * Math.sin(t * 9 * TAU)) ** 12 * 0.5 * ctx.lit) })
    // The whole lamp hangs from the rod tip by one pivot, so it bobs as one thing.
    hold(m, e, [0, -1, 0], () => lure(ctx, m, e, H, lamp, L * 0.3, ph))
  }
  m.at()
}
const knuck = t => 1 + 0.25 * Math.exp(-(((t * 9) % 1 - 0.5) ** 2) * 60)
/** A lamp hung from the end of a rod. It bobs with the rod tip. */
function lure(ctx, m, e, H, kind, amp, ph) {
  const { pal, rng } = ctx, r = H * rng.range(0.045, 0.07), set = () => m.flex(amp, 1, ph), drop = r * rng.range(1.2, 2.4), c = add(e, [0, -drop - r, 0])
  // The thread runs into the core of the lamp, so nothing hangs loose.
  set(); tube(m, [e, add(e, [0, -drop * 0.5, 0]), add(c, [0, r * 0.3, 0])], { sides: 4, cap: 'none', radius: () => H * 0.0025, paint: () => { set(); m.skin(0.5, 0.6).ink(pal.threadAt(0.5)).glow(pal.glow, 0.3 * ctx.lit) } })
  // A cluster: lit berries grown out of one core ball on the thread.
  if (kind === 'cluster') { set(); turned(m, add(c, [0, -r * 0.55, 0]), UP, r * 0.55, PROFILES.ball, { sides: ctx.sides(9), paint: () => { set(); m.skin(0.8, 0.95, 0.3).ink(pal.tip).glow(pal.glow, 0.95 * ctx.lit) } }); for (let k = 0; k < 5; k++) { const q = add(c, mul(rng.dir(), r * 0.45)); set(); turned(m, q, norm(sub(q, c)), r * 0.45, PROFILES.ball, { sides: ctx.sides(9), paint: v => { set(); m.skin(0.8, 0.95, 0.3).ink(pal.tip).glow(k % 2 ? pal.glow2 : pal.glow, 0.95 * ctx.lit) } }) } return }
  if (kind === 'chain') { let q = add(e, [0, -drop * 0.6, 0]); for (let k = 0; k < 6; k++) { const s = r * (0.35 + 0.12 * Math.sin(k * 1.7)) * (1 - k * 0.08); set(); turned(m, q, [0, -1, 0], s, PROFILES.ball, { sides: ctx.sides(8), paint: () => { set(); m.skin(0.8, 0.95, 0.3).ink(pal.tip).glow(k % 2 ? pal.glow : pal.glow2, 0.9 * ctx.lit) } }); q = add(q, [0, -s * 1.9, 0]) } return }
  // A clear bulb with a lit core, a frill round its waist and, for a tassel, threads below.
  set(); turned(m, add(c, [0, -r * 0.3, 0]), UP, r * 0.42, PROFILES.ball, { sides: ctx.sides(9), paint: () => { set(); m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 1 * ctx.lit) } })
  surface(m, ctx.k(20, 10), ctx.k(12, 6), (u, v) => { const a = u * TAU, b = v * Math.PI, k = r * (1 + 0.06 * Math.sin(a * 6)) * (1 - 0.15 * v); return add(c, [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * r * 1.15, Math.sin(a) * Math.sin(b) * k]) }, { loop: true, glass: true, paint: (u, v) => { set(); m.skin(0.95, 1, 0.4).ink(pal.discAt(0.5 + v * 0.3).map(q => q * 0.6)).glow(pal.glow, Math.abs(Math.cos(u * TAU * 3)) ** 16 * 0.4 * ctx.lit) } })
  if (kind === 'tassel') for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, o = [Math.cos(a), 0, Math.sin(a)], q = add(c, add(mul(o, r * 0.5), [0, -r * 0.95, 0])), l = r * rng.range(1.5, 3); set(); tube(m, [q, add(q, add(mul(o, l * 0.15), [0, -l * 0.5, 0])), add(q, add(mul(o, l * 0.2), [0, -l, 0]))], { sides: 3, cap: 'point', radius: t => r * 0.05 * (1.2 - t), paint: t => { set(); m.skin(0.7, 0.6).ink(pal.threadAt(t)).glow(pal.glow2, t ** 2 * 0.8 * ctx.lit) } }) }
}
