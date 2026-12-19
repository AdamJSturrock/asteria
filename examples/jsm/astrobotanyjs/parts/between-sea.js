// Builders for the sea-going families of team between: clamworts, frillbacks and starcreeps.
import { add, clamp, cross, curve, dot, frame, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField, PointGrid } from '../core/implicit.js'
import { crown, crownOptions } from './crown.js'
import { arm } from './arms.js'
import { centre, hold, knuckle, together } from './between.js'
import { ride } from './ride.js'

const UP = [0, 1, 0]

/** Clamworts: two fluted valves on a hinge, a ruffled lit mantle between them. They shut on the slow beat: quick to close, slow to open. */
export function clamwort(ctx, m) {
  const { rng, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['seated', 'stalked', 'cluster', 'fan', 'seated'])), look = ctx.once('clam', r => ({ ribs: r.int(7, 15), open: r.range(0.8, 1.35), deep: r.range(0.16, 0.26), waves: r.int(9, 16), spots: r.range(2.5, 4.5), pearls: r.int(1, 4), siphon: r.range(0.6, 1), mouth: crownOptions(r, ctx.g, { depth: 0.22, stalk: 0.82, lip: 0.24, centre: 'well', rim: 'bead', rimSize: 0.09, rimCover: 0.9, inner: 0, ruffle: 0.08, lobes: 0, ribs: 18, fill: 0, tendrils: r.int(0, 8), tendrilLength: 1.2, tendrilWidth: 0.05, glowAt: 'throat', clear: false }) })), a0 = rng.range(0, TAU)
  // A stalk comes in from behind the hinge and narrows to a neck there, so it meets the shell only where the shell barely moves as it shuts.
  const stalk = (pts, r0, r1, f1) => { const mid = centre(pts); m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(12), cap: 'round', radius: t => mix(r0, r1, t) * knuckle(t, 4, 0.18) * (1 + 0.7 * Math.exp(-t * 14)) * (1 - 0.5 * smooth(0.82, 1, t)), paint: (t, a, p) => m.root(mid(t), UP, false).bind(t * f1, 0.2).flex(0).skin(0.35, 0.5).ink(ctx.mark(pal.stemAt(0.05 + t * 0.55), p, t), ctx.ground(p)).glow(pal.glow, (0.5 + 0.5 * Math.sin(t * 40)) ** 8 * 0.3 * ctx.lit) }) }
  if (kind === 'seated' || kind === 'fan') {
    const Hm = H * (kind === 'fan' ? 0.78 : 0.62), O = [0, H * 0.05, 0], Z = [Math.cos(a0), 0, Math.sin(a0)], plan = Array.from({ length: rng.int(6, 10) }, () => [rng.range(0, TAU), Hm * rng.range(0.25, 0.5)])
    const tip = [-Math.sin(a0), 0, Math.cos(a0)], Y = norm(add(UP, mul(tip, rng.sign() * rng.range(0.45, 0.8)))), W = Hm * (kind === 'fan' ? 0.55 : rng.range(0.8, 1)), lk = kind === 'fan' ? { ...look, open: look.open * 0.7 } : look
    // It rests just clear of the floor on its threads, so the shell can shut without grinding through them.
    let lo = 1e9; for (const s of [-1, 1]) { const { P } = valve(O, Y, Z, Hm, W, lk, kind === 'fan', s); for (let i = 0; i <= 24; i++) for (let j = 0; j <= 8; j++) lo = Math.min(lo, P(i / 24 * Math.PI, j / 8, Hm * 0.07)[1]) }
    O[1] += Math.max(0, H * 0.018 - lo)
    byssus(ctx, m, O, plan, Hm)
    clam(ctx, m, O, Y, Z, Hm, W, lk, 0, kind === 'fan')
  } else if (kind === 'stalked') {
    const Hm = H * 0.42, h = H * rng.range(0.38, 0.5), b = rng.range(0.5, 1), O = [Math.cos(a0 + 1) * H * 0.06, h, Math.sin(a0 + 1) * H * 0.06], Y = norm(add(UP, mul([Math.cos(a0 + 1), 0, Math.sin(a0 + 1)], b)))
    stalk(curve([[0, 0, 0], [0, h * 0.5, 0], mad(O, Y, -Hm * 0.22), mad(O, Y, -Hm * 0.02)], 16), H * 0.05, H * 0.035, 0.3)
    clam(ctx, m, O, Y, norm(cross(Y, [-Math.sin(a0 + 1), 0, Math.cos(a0 + 1)])), Hm, Hm * rng.range(0.8, 1), look, 0.3, false)
  } else {
    const fork = [0, H * 0.26, 0], n = rng.int(2, 4); stalk(curve([[0, 0, 0], [H * 0.02, H * 0.13, 0], fork], 10), H * 0.05, H * 0.04, 0.15)
    for (let i = 0; i < n; i++) { const b = a0 + i / n * TAU + rng.range(-0.3, 0.3), out = [Math.cos(b), 0, Math.sin(b)], h = H * rng.range(0.3, 0.56), O = add([out[0] * H * 0.2, h, out[2] * H * 0.2], [0, 0, 0]), Y = norm(add(UP, mul(out, rng.range(0.6, 1.3)))), Hm = H * rng.range(0.26, 0.34); stalk(curve([fork, add(lerp(fork, mad(O, Y, -Hm * 0.25), 0.5), [0, H * 0.04, 0]), mad(O, Y, -Hm * 0.25), mad(O, Y, -Hm * 0.02)], 12), H * 0.03, H * 0.022, 0.35); clam(ctx.fork('c' + i), m, O, Y, norm(cross(Y, [-out[2], 0, out[0]])), Hm, Hm * rng.range(0.8, 1), look, 0.35, false) }
  }
  m.at()
}
/** Threads that tie a seated clam to the ground, one per [angle, length] of the plan. */
function byssus(ctx, m, O, plan, Hm) {
  const { pal } = ctx
  // Each drops steeply from the hinge and runs out along the floor, under the shell rather than against it.
  for (const [b, l] of plan) { const o = [Math.cos(b), 0, Math.sin(b)], pts = curve([O, add([O[0], O[1] * 0.3, O[2]], mul(o, l * 0.08)), add([O[0], Hm * 0.006, O[2]], mul(o, l * 0.45)), add([O[0], 0.002, O[2]], mul(o, l))], 12); m.at(); tube(m, pts, { keepRoot: true, sides: 4, cap: 'point', radius: t => Hm * 0.008 * (1.3 - t), paint: (t, a, p) => m.root(p, UP, false).bind(0, 0).flex(0).skin(0.5, 0.6).ink(pal.threadAt(0.2 + t * 0.6), 0.7).glow(pal.glow, t * 0.3 * ctx.lit) }) }
}
/** The shape of valve s (-1 or 1): f round from one end of the hinge to the other, v out from the hinge, off pushed along its normal. */
function valve(O, Y, Z, Hm, W, look, fan, s) {
  const D = Hm * look.deep, k = fan ? look.ribs + 6 : look.ribs, fl = fan ? 0.05 : 0.032, U = rotate(Y, Z, -s * look.open / 2), Nv = mul(norm(cross(U, Z)), s), shift = s > 0 ? 0 : Math.PI
  const rib = f => Math.sin(f * k + shift)
  return { U, Nv, rib, P: (f, v, off = 0) => { const r = rib(f), q = v * (1 + 0.05 * Math.abs(r) * v ** 4); return add(O, add(add(mul(Z, W * Math.cos(f) * q), mul(U, Hm * Math.sin(f) ** 0.85 * q)), mul(Nv, D * Math.sin(Math.PI * Math.min(1, v ** 0.8)) ** 0.8 * Math.sin(f) ** 0.5 + Hm * fl * r * v ** 1.3 + off))) } }
}
/** One clam: hinge at O along Z, gaping towards Y. Valve height Hm, half length W. It shuts as one body: every piece beats in the same phase. */
function clam(ctx, m, O, Y, Z, Hm, W, look, bind, fan) {
  const { rng, pal } = ctx, seed = rng.range(0, 99)
  m.at().bind(bind, 0.2).flex(0)
  hold(m, O, Y, () => together(m, () => {
    for (const s of [-1, 1]) {
      const { U, Nv, rib, P } = valve(O, Y, Z, Hm, W, look, fan, s)
      // The valve: growth lines across, ribs out from the hinge.
      surface(m, ctx.k(72, 28), ctx.k(26, 10), (u, v) => P(u * Math.PI, v), { thin: true, paint: (u, v, p) => { const f = u * Math.PI, r = rib(f), band = 0.5 + 0.5 * Math.sin(v * 40 + fbm(f * 2 + seed, v * 3, s, 2) * 4), c = pal.stemAt(clamp(0.2 + v * 0.6 + band * 0.12)).map((x, i) => mix(x, pal.rim[i], smooth(0.3, 1, r) * 0.3 + smooth(0.85, 1, v) * 0.4)); m.skin(0.15, 0.65, 0.2).ink(ctx.mark(c.map(x => x * (0.75 + 0.25 * band)), p, v), 0.5 + 0.5 * smooth(0, 0.5, v)).glow(pal.glow, smooth(0.96, 1, v) * 0.2 * ctx.lit) } })
      tube(m, Array.from({ length: ctx.k(60, 24) + 1 }, (_, i) => P(mix(0.03, 0.97, i / ctx.k(60, 24)) * Math.PI, 1)), { keepRoot: true, sides: ctx.sides(6), cap: 'round', radius: t => Hm * 0.02 * Math.sin(Math.PI * mix(0.03, 0.97, t)) ** 0.3, paint: () => m.skin(0.3, 0.8).ink(pal.rim).glow(pal.glow2, 0.25 * ctx.lit) })
      // The mantle: lines the valve and rolls out over its lip in a ruffle, spotted and shot with colour. Only the roll past the lip sways.
      const Q = (f, v) => { const over = Math.max(0, v - 1) / 0.16, ps = over * Math.PI * 0.85, ruff = Hm * 0.045 * Math.sin(f * look.waves + s * 2 + seed) * smooth(0.6, 1.16, v); return add(P(f, Math.min(v, 1), -Hm * 0.022), add(mul(U, Hm * 0.07 * Math.sin(ps) + ruff), mul(Nv, Hm * 0.07 * (1 - Math.cos(ps)) + ruff * 0.5))) }
      surface(m, ctx.k(64, 24), ctx.k(22, 9), (u, v) => Q(mix(0.05, 0.95, u) * Math.PI, mix(0.3, 1.16, v)), { thin: true, paint: (u, v, p) => { const f = mix(0.05, 0.95, u) * Math.PI, w = mix(0.3, 1.16, v), [c1] = cells(f * look.spots + seed, w * 2.6, s * 7), spot = smooth(0.42, 0.12, c1), streak = Math.abs(Math.sin(f * look.ribs * 0.5 + noise(f * 3, w * 3, seed) * 2)) ** 6, edge = smooth(0.95, 1.12, w); m.flex(Hm * 0.06, smooth(1, 1.14, w), f / Math.PI * 0.5 + (s > 0 ? 0 : 0.5)).skin(0.55, 0.95, 0.9).ink(pal.discAt(clamp(0.1 + w * 0.55 + streak * 0.25)).map((x, i) => mix(x * (0.75 + 0.35 * streak), pal.glow2[i], spot * 0.7))).glow(spot > 0.4 ? pal.glow2 : pal.glow, clamp(spot * 0.6 + edge * 0.35 + streak * 0.15) * ctx.lit) } })
      m.flex(0)
      for (let i = 0; i < look.pearls; i++) { if (!rng.chance(0.6)) continue; const r = Hm * rng.range(0.045, 0.08), c = mad(Q(Math.PI * rng.range(0.35, 0.65), rng.range(0.45, 0.8)), Nv, -r * 0.6); surface(m, ctx.k(20, 10), ctx.k(12, 6), (u, v) => { const a = u * TAU, b = v * Math.PI; return add(c, [Math.cos(a) * Math.sin(b) * r, -Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r]) }, { loop: true, paint: (u, v) => m.skin(0.05, 1, 1).ink(pal.discAt(0.85 + 0.15 * v)).glow(pal.glow2, 0.12 * ctx.lit) }) }
    }
    // The siphon rises from the hinge between the halves, a narrow neck that swells and opens in a ruffled lit mouth.
    const h = Hm * mix(0.32, 0.52, look.siphon), top = mad(O, Y, h), r = Hm * 0.095
    tube(m, curve([mad(O, Y, Hm * 0.01), add(mad(O, Y, h * 0.6), mul(Z, Hm * 0.04)), top], 12), { keepRoot: true, sides: ctx.sides(12), cap: 'none', radius: t => r * (1.35 - 0.45 * t + 0.08 * Math.sin(t * 26) + 0.35 * smooth(0.75, 1, t)) * smooth(0, 0.55, t) ** 0.5, paint: t => m.flex(0).skin(0.6, 0.8).ink(pal.backAt(0.3 + t * 0.6)).glow(pal.glow, smooth(0.6, 1, t) * 0.4 * ctx.lit) })
    crown({ ...ctx, rng: rng.fork('mouth') }, m, frame(top, Y), r * 1.9, look.mouth); m.at()
  }))
}

// Each starts with a closed foot sunk into the back, so no open ring shows where it stands on the curve of the body.
const CLUB = [[0, -0.9], [0.4, -0.7], [0.4, 0], [0.32, 2], [0.42, 4], [0.85, 6], [1, 7.4], [0.82, 8.5], [0.35, 9.2], [0, 9.5]]
const HORN = [[0, -0.6], [0.55, -0.45], [0.55, 0], [0.45, 1], [0.62, 1.5], [0.45, 2], [0.62, 2.5], [0.45, 3], [0.55, 3.5], [0.3, 4.3], [0, 4.8]]
const WART = [[0, -0.5], [0.6, -0.4], ...PROFILES.nub]
/** Frillbacks: a slug that keeps the light it eats. A rippling skirt, rows of lit clubs, a rosette of feathers. It creeps about. */
export function frillback(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['elysia', 'aeolid', 'dorid', 'shaggy'])), K = { elysia: { skirt: 1.5, curl: 1.45, cer: 0.12, ros: 0.5, lift: 0.55, hump: 1 }, aeolid: { skirt: 0.35, curl: 0.5, cer: 1, ros: 0, lift: 0.3, hump: 1 }, dorid: { skirt: 1.2, curl: 0.35, cer: 0, ros: 1, lift: -0.15, hump: 1.6 }, shaggy: { skirt: 0.8, curl: 1.1, cer: 0.75, ros: 0.45, lift: 0.4, hump: 1.1 } }[kind]
  const L = H * 2 * g.long, W = L * rng.range(0.075, 0.1), hb = W * rng.range(0.75, 1) * K.hump, a0 = rng.range(0, TAU), ca = Math.cos(a0), sa = Math.sin(a0), bend = rng.range(-1, 1), wig = rng.range(0, 6), seed = rng.range(0, 99), lift = H * 0.004
  const rot = p => [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca], spine = s => rot([(s - 0.5) * L, 0, bend * L * 0.07 * Math.sin(s * Math.PI * 1.5 + wig)])
  const T = s => norm(sub(spine(s + 0.005), spine(s - 0.005))), S = s => norm(cross(UP, T(s))), w = s => W * Math.sin(Math.PI * clamp(s)) ** 0.45 * (1.1 - 0.5 * s), h = s => hb * Math.sin(Math.PI * clamp(s)) ** 0.5 * (1.05 - 0.4 * s)
  const top = (s, lat) => { const ww = w(s), a = Math.acos(clamp(lat / Math.max(ww, 1e-6), -1, 1)); return add(add(spine(s), mul(S(s), lat)), [0, h(s) * Math.sin(a) ** 0.75 + h(s) * 0.06 + lift, 0]) }
  ctx.body = { c: add(spine(0.5), [0, hb * 0.5, 0]), r: L * 0.5 }
  m.at().bind(0, 0)
  // The body: a soft low hull on a flat foot, a lit seam down the back.
  surface(m, ctx.k(40, 14), ctx.k(64, 22), (u, v) => { const a = u * TAU, ww = w(v), hh = h(v), y = a < Math.PI ? hh * Math.sin(a) ** 0.75 + hh * 0.06 : hh * 0.06 * (1 + Math.sin(a)); return add(add(spine(v), mul(S(v), Math.cos(a) * ww * (a < Math.PI ? 1 : 1.03))), [0, y + lift, 0]) }, { loop: true, flip: true, paint: (u, v, p) => { const a = u * TAU, back = a < Math.PI ? Math.sin(a) : 0, seam = Math.exp(-(((a - Math.PI / 2) / 0.13) ** 2)), [c1] = cells(v * 14 + seed, a * 2.2, 0.5), spot = smooth(0.3, 0.12, c1) * back; m.root(spine(v), UP, false).flex(0, 0.04, 0).skin(0.6, 0.85, 0.1).ink(ctx.mark(pal.stemAt(clamp(0.25 + back * 0.5)).map((c, i) => mix(mix(c, pal.disc[i], (1 - back) * 0.4), pal.tip[i], spot * 0.7)), p, v), 0.45 + 0.55 * back).glow(pal.glow, clamp(seam * 0.45 + spot * 0.4) * ctx.lit) } })
  // The skirt: one ruffled flap down each flank, rippling as the wave runs along it.
  const s0 = 0.12, s1 = 0.92, waves = rng.int(4, 8), veinN = rng.range(10, 18)
  for (const sg of [-1, 1]) {
    const att = s => top(s, sg * w(s) * 0.6), Ws = s => W * K.skirt * Math.sin(Math.PI * clamp((s - s0) / (s1 - s0))) ** 0.6 + W * 0.05, th0 = K.lift, Kc = Math.max(0.05, K.curl)
    const P = (s, r) => { const ws = Ws(s), th = th0 + Kc * r, lat = ws * (Math.sin(th) - Math.sin(th0)) / Kc, up = ws * (Math.cos(th0) - Math.cos(th)) / Kc, ruff = ws * 0.16 * r ** 2 * (Math.sin(s * waves * TAU + sg + seed) + 0.35 * Math.sin(s * waves * 2.3 * TAU + seed)), q = add(att(s), add(mul(S(s), sg * (lat - Math.sin(th) * ruff)), [0, up + Math.cos(th) * ruff, 0])); return [q[0], Math.max(lift, q[1]), q[2]] }
    surface(m, ctx.k(120, 36), ctx.k(10, 5), (v, r) => P(mix(s0, s1, v), r), { thin: true, paint: (v, r, p) => { const s = mix(s0, s1, v), vein = Math.abs(Math.sin((s * veinN + r * 0.8 + fbm(s * 6 + seed, r * 3, sg, 2) * 0.6) * Math.PI)) ** 18 * (1 - r * 0.4), edge = smooth(0.82, 1, r); const [c1] = cells(s * 22 + seed, r * 3, sg), dot = kind === 'elysia' || kind === 'shaggy' ? smooth(0.22, 0.08, c1) : 0; m.root(att(s), UP, true).flex(Ws(s) * 0.6, r, s * 2.5 + (sg > 0 ? 0 : 0.25)).skin(0.85, 0.6, 0.2).ink(ctx.mark(pal.leafAt(clamp(0.4 + r * 0.45)).map((c, i) => mix(mix(c * (1 - vein * 0.3), pal.rim[i], edge * 0.6 + vein * 0.25), pal.tip[i], dot * 0.8)), p, s), 0.55 + 0.45 * r).glow(dot > 0.3 ? pal.glow2 : pal.glow, clamp(vein * 0.45 + edge * 0.5 + dot * 0.6) * ctx.lit) } })
  }
  // Clubs down the back: clear stalks, coloured cores, lit tips.
  const n = ctx.count(Math.round(K.cer * g.arms)) + (K.cer ? 2 : 0), rows = kind === 'elysia' ? 1 : rng.int(2, 3)
  for (let i = 0; i < n; i++) { const s = mix(0.2, 0.84, (i + rng.next()) / n), sg = i % 2 ? 1 : -1, j = Math.floor(rng.next() * rows), lat = sg * w(s) * (0.2 + 0.25 * j), b = top(s, lat), d = norm(add(UP, add(mul(S(s), sg * (0.35 + j * 0.25)), mul(T(s), 0.35)))), Lc = H * (kind === 'elysia' ? 0.16 : 0.42) * rng.range(0.7, 1.1) * (1.15 - 0.6 * s) * (kind === 'shaggy' ? 1.3 : 1), ph = s * 2.5 + j * 0.1; turned(m, b, d, Lc / 9.5, CLUB, { sides: ctx.sides(7), paint: v0 => { const v = Math.max(0, (v0 * 9 - 2) / 7); m.bind(0, 0).flex(Lc * 0.45, v, ph).skin(0.85, 0.85, 0.15).ink(v < 0.3 ? pal.threadAt(0.2 + v) : v > 0.88 ? pal.tip : pal.discAt(clamp(0.15 + v * 0.7))).glow(v > 0.85 ? pal.glow2 : pal.glow, (v > 0.85 ? 0.9 : smooth(0.4, 0.8, v) * 0.35) * ctx.lit) } }) }
  // Dorids are warty: soft tubercles over the back, lit at their tips.
  if (kind === 'dorid') for (let i = 0, k = ctx.count(90); i < k; i++) { const s = rng.range(0.08, 0.95), lat = rng.range(-1, 1) * w(s) * 0.85, b = top(s, lat), d = norm(add(UP, mul(S(s), lat / Math.max(w(s), 1e-6) * 0.8))), z = W * rng.range(0.05, 0.11); turned(m, b, d, z, WART, { sides: 5, paint: v0 => { const v = Math.max(0, (v0 * 7 - 2) / 5); m.bind(0, 0).flex(0, 0.05, 0).skin(0.6, 0.7).ink(pal.nubAt(v * 0.9)).glow(pal.glow2, v ** 3 * 0.45 * ctx.lit) } }) }
  // A rosette of feathery gills near the rear.
  if (K.ros) { const sr = 0.78, base = add(spine(sr), [0, h(sr) * 1.02 + lift, 0]), nf = rng.int(6, 11), kindF = rng.pick(['feather', 'feather', 'fork']); for (let i = 0; i < nf; i++) { const b = i / nf * TAU, o = add(mul(S(sr), Math.cos(b)), mul(T(sr), Math.sin(b))), d = norm(add(UP, mul(o, 0.7))); m.bind(0, 0); arm(ctx, m, mad(base, o, W * 0.15), d, H * 0.34 * K.ros * rng.range(0.8, 1.15), H * 0.011, { kind: kindF, phase: b / TAU, goal: norm(add(d, add(mul(o, 0.8), [0, -0.2, 0]))), pull: 1.4, wob: 0.12, sway: 0.25 }) } }
  // Two ribbed horns to taste the water, low at the front.
  for (const sg of [-1, 1]) { const s = 0.09, b = top(s, sg * w(s) * 0.35), d = norm(add(UP, add(mul(T(s), -0.45), mul(S(s), sg * 0.35)))); turned(m, b, d, H * 0.034 * g.long, HORN, { sides: ctx.sides(7), paint: v0 => { const v = Math.max(0, (v0 * 10 - 2) / 8); m.bind(0, 0).flex(H * 0.03, v, sg * 0.1).skin(0.6, 0.7).ink(pal.nubAt(0.2 + v * 0.7)).glow(pal.glow2, v ** 4 * 0.7 * ctx.lit) } }) }
  m.at()
}

/** A number for grid cell (x, y, z). */
const hash = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0
/** Distance from p to the segment ab. */
const toSeg = (p, a, b) => { const d = sub(b, a), u = clamp(dot(sub(p, a), d) / (dot(d, d) || 1e-9)); return Math.hypot(...sub(p, mad(a, d, u))) }

const FOOT = [[0, -0.3], [0.5, 0], [0.34, 3], [0.34, 6], [0.95, 7], [0.85, 8], [0, 8.4]]
/** Starcreeps: thick arms over the ground, studded above, fringed with lit tube feet, tips lifting as the wave goes round; a garden on the disc. */
export function starcreep(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['star', 'brittle', 'sunflower', 'basket', 'star'])), K = { star: { n: [5, 7], r0: 0.13, L: 1, Rd: 0.22, curl: 0.6 }, brittle: { n: [5, 6], r0: 0.05, L: 1.5, Rd: 0.17, curl: 1.4 }, sunflower: { n: [9, 11], r0: 0.075, L: 0.85, Rd: 0.3, curl: 0.5 }, basket: { n: [5, 5], r0: 0.07, L: 1.1, Rd: 0.2, curl: 1.1 } }[kind]
  const n = rng.int(...K.n), r0 = H * K.r0 * g.girth, L = H * K.L * g.long, Rd = H * K.Rd, hd = Rd * 0.45, a0 = rng.range(0, TAU), seed = rng.range(0, 99), limbs = [], arms = []
  // The flesh is sampled on a grid: an arm thinner than one cell breaks into beads, leaving its studs and feet on nothing, so no arm is.
  const thin = Math.min(r0, Rd * 0.5), cell = thin / (ctx.detail > 0.6 ? 3.2 : 2.2)
  // The skeleton: a squat disc and its arms, lying low, tips curling up and back.
  limbs.push({ nodes: [{ p: [0, 0, 0], r: Rd, t: 0, flex: 0, phase: 0 }, { p: [0, hd, 0], r: Rd * 0.85, t: 0, flex: 0, phase: 0 }], depth: 0 })
  const grow = (o, start, len, rr0, t0, ph, lat, depth) => {
    const N = 12, side = [-o[2], 0, o[0]], tc = rng.range(0.6, 0.75), curl = K.curl * g.curl * rng.range(0.8, 1.2), wig = rng.range(0, 6), nodes = []
    for (let i = 0; i <= N; i++) { const t = i / N, T = t0 + (1 - t0) * t, r = Math.max(rr0 * (1 - 0.82 * t ** 0.85) + H * 0.006, cell * 0.95), c = Math.max(0, (t - tc) / (1 - tc)), p = add(start, add(mul(o, len * t - len * 0.2 * c ** 3 * curl), add(mul(side, len * lat * Math.sin(t * Math.PI * 2 + wig) * t), [0, r * 0.25 + Math.min(len * 0.34 * curl, H * 0.38) * c * c, 0]))); nodes.push({ p, r, t: T, flex: T, phase: ph }) }
    limbs.push({ nodes, depth }); arms.push({ nodes, o, side, ph, len, depth })
    if (kind === 'basket' && depth < 1) { const i = Math.round(N * rng.range(0.4, 0.55)), q = nodes[i]; nodes.length = i + 1; arms[arms.length - 1].cut = true; for (const s of [-1, 1]) { const b = Math.atan2(o[2], o[0]) + s * rng.range(0.35, 0.6); grow([Math.cos(b), 0, Math.sin(b)], q.p, len * (1 - i / N) * 1.1, q.r * 1.05, q.t, ph + s * 0.02, lat * 0.6, depth + 1) } }
  }
  for (let i = 0; i < n; i++) { const b = a0 + i / n * TAU + rng.range(-0.08, 0.08), o = [Math.cos(b), 0, Math.sin(b)]; grow(o, mul(o, Rd * 0.3), L * rng.range(0.85, 1.1), r0, 0, i / n, kind === 'brittle' ? 0.08 : 0.03, 0) }
  ctx.body = { c: [0, hd * 0.5, 0], r: Rd + L }
  const field = limbField({ limbs }, { blend: 0.9 }), amp = L * 0.3, where = nearest(limbs, L / 10 + r0 * 1.8), flesh = p => { const w = where(...p); return [amp, clamp((w.t - 0.22) / 0.78), w.phase] }, deep = thin * 0.8
  // The flesh swells about a point a fixed depth under its own skin, so it breathes evenly, with no seam where an arm leaves the disc.
  const f0 = m.n
  implicit(m.at(), { min: field.min, max: field.max, cell, near: field.near, write(x, y, z, nx, ny, nz) { const w = where(x, y, z), p = [x, y, z], along = clamp((w.t - 0.22) / 0.78), sideLit = Math.exp(-ny * ny * 10) * smooth(0.15, 0.3, w.t), k = fbm(x / r0 * 1.5 + seed, y / r0 * 1.5, z / r0 * 1.5, 2); m.root([x - nx * deep, y - ny * deep, z - nz * deep], UP, false).bind(0, 0).flex(amp, along, w.phase).skin(0.45, 0.6).ink(ctx.mark(pal.stemAt(clamp(0.25 + w.t * 0.6 + k * 0.3)).map((c, i) => mix(c, pal.disc[i], (1 - smooth(-0.2, 0.6, ny)) * 0.5)), p, w.t), 0.5 + 0.5 * smooth(-0.5, 0.7, ny)).glow(pal.glow, clamp(sideLit * 0.45 + smooth(0.85, 1, w.t) * 0.4) * ctx.lit) } })
  // Studs along the tops of the arms and over the disc; a fringe of lit tube feet down both sides. Top and sides turn with the arm as it
  // curls, so on an upturned tip a stud still stands out of the skin rather than along the arm inside it. Each is rooted just under the
  // skin of the blended flesh, found along its own line, not under the bare arm's: where an arm swells into the disc, a stud rooted deep
  // would beat and breathe about a point far from where it leaves the skin. It stands at least half a grid cell under the skin, since a
  // coarse grid draws a thin arm a little inside its true surface, and is that much longer. Each vertex sways with the flesh beside it,
  // a foot reaches and draws back along itself on the beat, and none reaches into a neighbouring arm.
  const depth = p => { const f = field.near(p[0], p[1], p[2], cell * 8); return f ? f(p[0], p[1], p[2]) : 1e3 }
  // How far along d from o the skin lies, within reach. The limbs near the ray are gathered once and the march reuses them.
  const skinAt = (o, d, reach) => { const f = field.near(o[0], o[1], o[2], reach + cell * 8), at = t => { const p = mad(o, d, t); return f ? f(p[0], p[1], p[2]) : 1e3 }; let a = 0, b = cell * 0.5; while (at(b) < 0 && b < reach) { a = b; b += cell * 0.5 } for (let k = 0; k < 6; k++) { const c = (a + b) / 2; if (at(c) < 0) a = c; else b = c } return (a + b) / 2 }
  const stud = ctx.once('stud', r => r.pick(['nub', 'spine', 'bead', 'crystal'])), STUD = [[0, -0.3], ...PROFILES[stud]], spots = []
  // A stud or foot vertex swings as the flesh vertex nearest it does. Along changes fast across a thin curled tip, so working it out
  // afresh at each stud vertex would set a stud's foot swinging a little apart from the skin it stands in.
  const skinGrid = new Map(), sc = cell * 1.5, P = m.posA
  for (let i = f0; i < m.n; i++) { const k = hash(Math.floor(P[i * 3] / sc), Math.floor(P[i * 3 + 1] / sc), Math.floor(P[i * 3 + 2] / sc)), l = skinGrid.get(k); l ? l.push(i) : skinGrid.set(k, [i]) }
  const skinOf = p => {
    const cx = Math.floor(p[0] / sc), cy = Math.floor(p[1] / sc), cz = Math.floor(p[2] / sc); let best = Infinity, j = -1
    for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) { const l = skinGrid.get(hash(cx + dx, cy + dy, cz + dz)); if (l) for (const i of l) { const d = (P[i * 3] - p[0]) ** 2 + (P[i * 3 + 1] - p[1]) ** 2 + (P[i * 3 + 2] - p[2]) ** 2; if (d < best) { best = d; j = i } } }
    return j < 0 ? flesh(p) : [m.bindA[j * 4 + 2], m.skinA[j * 4 + 3], m.bindA[j * 4 + 3]]
  }
  ride(m, skinOf, () => { for (const a of arms) {
    const N = a.nodes.length - 1
    for (let i = 2; i <= N; i++) { const q = a.nodes[i], t = q.t, along = clamp((t - 0.22) / 0.78), pd = norm(sub(a.nodes[Math.min(N, i + 1)].p, a.nodes[i - 1].p)), top = norm(cross(a.side, pd)), sd = norm(cross(top, pd))
      for (const f of [0, -0.75, 0.75]) { if (f && (i % 2 || ctx.detail < 0.5 || a.depth)) continue; if (!rng.chance(a.depth ? 0.4 : 0.85) || (ctx.detail < 0.5 && i % 2)) continue; const d = norm(add(mul(top, Math.cos(f)), mul(sd, Math.sin(f)))), sink = Math.max(q.r * 0.08, cell * 0.5), b = mad(q.p, d, skinAt(q.p, d, q.r * 2.5) - sink), z = q.r * (f ? 0.16 : 0.24) + sink / PROFILES[stud].at(-1)[1]; if (where(...mad(b, d, z * PROFILES[stud].at(-1)[1])).phase !== a.ph) continue; spots.push([b, mad(b, d, z * PROFILES[stud].at(-1)[1]), z]); hold(m, b, UP, () => turned(m, b, d, z, STUD, { sides: 5, paint: v => { m.bind(0, 0).skin(0.4, 0.7).ink(pal.nubAt(0.2 + v * 0.75), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.35 * ctx.lit) } })) }
      if (t < 0.12 || a.depth > 1 || (a.depth && i % 2) || (ctx.detail < 0.5 && i % 2)) continue
      const nf = ctx.count(3)
      for (const s of [-1, 1]) for (let k = 0; k < nf; k++) { const off = (k + rng.next()) / nf, qq = lerp(q.p, a.nodes[i - 1].p, off), rr = mix(q.r, a.nodes[i - 1].r, off), d = norm(add(mul(sd, s), mul(top, -0.25 + rng.range(-0.2, 0.3)))), o = mad(qq, top, -rr * 0.05), e = mul(sd, s), sink = Math.max(rr * 0.2, cell * 0.5), b = mad(o, e, skinAt(o, e, rr * 2.5) - sink), z = rr * rng.range(0.07, 0.11) + sink / 8.4; if (where(...mad(b, d, z * 8.4)).phase !== a.ph) continue; hold(m, b, d, () => turned(m, b, d, z, FOOT, { sides: 5, paint: v => { m.bind(0, 0).skin(0.75, 0.8).ink(v > 0.8 ? pal.tip : pal.threadAt(0.2 + v * 0.6)).glow(pal.glow2, (v > 0.8 ? 0.85 : 0.08) * ctx.lit) } })) }
    }
  } })
  // The garden on the disc: a few small crowns on short stalks, the tallest in the middle. A stalk is a stem that bends in the water from
  // its foot and carries its crown: it does not stretch on the beat, and as the star walks it and its crown trail together, not apart.
  // Crowns sway and trail on their own, so one whose tendrils would reach into another's cup tries another spot, and is left out if none is clear.
  const opt = ctx.once('crown', r => crownOptions(r, g, { tendrils: r.int(5, 10), tendrilLength: 1.4, rimSize: 0.06, inner: 0, clear: false, ribs: 18 })), nc = kind === 'brittle' ? 1 : rng.int(2, 6), taken = new Set(), gap = H * 0.012, stalks = []
  const at = (i, k) => Math.floor(m.posA[i * 3 + k] / gap), clear = from => { for (let i = from; i < m.n; i++) if (taken.has(hash(at(i, 0), at(i, 1), at(i, 2)))) return false; return true }
  const take = from => { for (let i = from; i < m.n; i++) for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) taken.add(hash(at(i, 0) + dx, at(i, 1) + dy, at(i, 2) + dz)) }
  for (let i = 0; i < nc; i++) for (let k = 0; k < 3; k++) {
    const from = m.n, lists = [m.solid.length, m.veil.length, m.clear.length], q = i ? Math.sqrt(i / nc) * 0.6 * (1 + k * 0.15) : 0, b = i * 2.39996 + seed + k * 1.1, base = [Math.cos(b) * Rd * q, hd + Rd * 0.72 * (1 - q * q * 0.6), Math.sin(b) * Rd * q], h = H * (i ? rng.range(0.12, 0.28) : rng.range(0.25, 0.45)) * (1 - k * 0.15), d = norm(add(UP, [Math.cos(b) * q * 0.8, 0, Math.sin(b) * q * 0.8])), top = add(mad(base, d, h), [rng.range(-1, 1) * h * 0.1, 0, rng.range(-1, 1) * h * 0.1]), ph = i / nc, pts = curve([add(base, [0, -Rd * 0.1, 0]), mad(base, d, h * 0.5), top], 8), mid = centre(pts)
    m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(8), radius: t => H * 0.018 * (1.3 - t * 0.5) * (i ? 0.8 : 1), paint: t => m.root(mid(t), d, false).bind(t * 0.9, ph).flex(0).skin(0.5, 0.6).ink(pal.stemAt(0.5 + t * 0.4)).glow(pal.glow, t * 0.2 * ctx.lit) }); m.bind(0.9, ph).flex(0); crown({ ...ctx, rng: rng.fork('g' + i) }, m, frame(top, norm(sub(top, base))), H * (i ? 0.07 : 0.11) * g.tipSize, opt); m.at()
    if (clear(from)) { take(from); stalks.push([pts, H * 0.018 * 1.3 * (i ? 0.8 : 1)]); break }
    m.n = from; m.solid.length = lists[0]; m.veil.length = lists[1]; m.clear.length = lists[2]
  }
  // Studs in rings over the disc, standing as deep in it as the arms' studs do in them. None crowds a garden stalk's foot: a stud rides
  // the nearest stem, and one that took a stalk for its body would swell with the stalk rather than the disc it sits in. Nor does one stand
  // where an arm swells up round its flank or against an arm's stud: it beats about its own foot, and would rub against them.
  const len = PROFILES[stud].at(-1)[1]
  for (let i = 0, k = ctx.count(36); i < k; i++) {
    const q = Math.sqrt((i + 0.5) / k), b = i * 2.39996, d = norm([Math.cos(b) * q, 1 - q * 0.55, Math.sin(b) * q]), o = [0, hd * 0.55, 0], c = mad(o, d, skinAt(o, d, Rd * 2) - cell * 0.6), z = Rd * 0.06 + cell * 0.6 / len, u = norm(cross(d, UP)), v = cross(u, d)
    if (q < 0.3 || stalks.some(([pts, r]) => pts.some((p, j) => j && toSeg(c, pts[j - 1], p) < r + Rd * 0.08 + cell))) continue
    if ([0.35, 0.7].some(f => [u, v, mul(u, -1), mul(v, -1)].some(w => depth(mad(mad(c, d, z * len * f), w, z * 1.2)) < 0)) || spots.some(([p0, p1, z1]) => [0, 0.5, 1].some(f => toSeg(mad(c, d, z * len * f), p0, p1) < z + z1 + cell * 0.5))) continue
    hold(m, c, UP, () => turned(m, c, d, z, STUD, { sides: 5, paint: v => m.bind(0, 0).flex(0).skin(0.4, 0.7).ink(pal.nubAt(0.2 + v * 0.75), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.35 * ctx.lit) }))
  }
  m.at()
}

/** The closest limb to a point, found through a hash of segment middles (the first limb, the disc, is always tried). { t, phase, axis }. */
function nearest(limbs, reach) {
  const grid = new PointGrid(reach), segs = []
  limbs.forEach((l, k) => { for (let i = 1; i < l.nodes.length; i++) { const a = l.nodes[i - 1], b = l.nodes[i], d = sub(b.p, a.p), s = { a, b, d, l2: dot(d, d) || 1e-9 }; if (k) grid.add(mad(a.p, d, 0.5), s); else segs.push(s) } })
  return (x, y, z) => {
    let best = 1e9, o = null
    for (const s of [...segs, ...grid.near(x, y, z, reach * 1.5).map(e => e.data)]) { const px = x - s.a.p[0], py = y - s.a.p[1], pz = z - s.a.p[2], u = clamp((px * s.d[0] + py * s.d[1] + pz * s.d[2]) / s.l2), e = Math.hypot(px - s.d[0] * u, py - s.d[1] * u, pz - s.d[2] * u) - mix(s.a.r, s.b.r, u); if (e < best) { best = e; o = { t: mix(s.a.t, s.b.t, u), phase: s.a.phase, axis: mad(s.a.p, s.d, u) } } }
    return o
  }
}
