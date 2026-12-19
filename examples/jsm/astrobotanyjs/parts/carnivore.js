// The hunters' kit: jaws, teeth of light, lures and living stalks, shared by the carnivore families.
import { add, clamp, cross, curve, dot, len, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells } from '../core/noise.js'
import { lin2lab } from '../core/color.js'

// Two ways to hunt, as touch genes. A trap snaps shut on a touch and opens again slowly. A striker comes at you: negative
// shyness leans the whole body towards the hand. The motion law closes parts only for positive shyness, so each does one.
// Touch dials stay at 0.8 or under, as every species' do.
export const TRAP = { shy: [0.85, 1], whole: [0, 0.1], shut: [0.72, 0.8], snap: [0.9, 1], recover: [5, 12], duck: [0, 0.05], shrink: [0.1, 0.3], coil: [0, 0], sink: [0, 0], bristle: [0, 0.15], flash: [0.75, 1], ripple: [0.1, 0.35], sense: [0.55, 0.75], memory: [0, 0.15] }
export const STRIKE = { shy: [-1, -0.75], whole: [0.6, 0.8], duck: [0.9, 1], snap: [0.85, 1], recover: [1.5, 4], shrink: [0, 0.15], shut: [0, 0], coil: [0, 0], sink: [0, 0], bristle: [0, 0], flash: [0.6, 1], ripple: [0.2, 0.5], sense: [0.65, 0.9], memory: [0, 0.2] }

/** A frame whose +z runs along d (a midrib, the end of a stalk) and whose +y faces `up` as nearly as it can. */
export const aim = (o, d, up) => { d = norm(d); let y = sub(up, mul(d, dot(up, d))); y = len(y) < 1e-4 ? perp(d) : norm(y); return { o, x: cross(y, d), y, z: d } }

/** Of a list of palette colours, the one that stands furthest from c: the inside of a mouth must read against its outside. */
export const against = (c, list) => { const q = lin2lab(c), far = x => { const p = lin2lab(x); return Math.hypot((p[0] - q[0]) * 0.6, (p[1] - q[1]) * 2.4, (p[2] - q[2]) * 2.4) + Math.hypot(p[1], p[2]) * 1.5 }; return [...list].sort((a, b) => far(b) - far(a))[0] }

export const FANG = [[0, -0.3], [0.42, 0], [0.36, 1.1], [0.25, 2.4], [0.11, 3.7], [0, 4.6]]
export const LASH = [[0, -0.3], [0.32, 0], [0.22, 4], [0.13, 9], [0, 14]]
export const TOOTH = [[0, -0.35], [0.55, 0], [0.42, 2], [0.26, 5], [0.12, 8], [0, 10.5]]
export const DROP = [[0, -0.2], ...PROFILES.drop], CLUB = [[0, -0.2], ...PROFILES.club]
export const HAIR = [[0, -0.25], [0.3, 0], [0.16, 2.4], [0.36, 2.9], [0.3, 3.4], [0, 3.7]]

/**
 * A living stalk along pts: a stem, so it sways by bind() and carries whatever sits on it. r(t) radius, flex(t) its sway 0..1,
 * color(t, a, p), glow(t, a, p) -> [rgb, amount]. Returns the frames.
 */
export function stalk(ctx, m, pts, { r, flex = t => t, phase = 0, color, glow, sides = 10, section, cap = 'round', flat = 1, twist = 0, skin = [0.3, 0.45] }) {
  const fs = pts[0].o ? pts : frames(pts), at = t => fs[Math.round(clamp(t) * (fs.length - 1))].o
  m.at().skin(...skin)
  tube(m, fs, { keepRoot: true, sides: ctx.sides(sides), cap, flat, twist, section, radius: t => t > 0 ? r(t) : 0, paint: (t, a, p) => { m.root(at(t), [0, 1, 0], false).bind(flex(t), phase).flex(0); const g = glow?.(t, a, p); g ? m.glow(g[0], g[1] * ctx.lit) : m.glow(); m.ink(ctx.mark(color(t, a, p), p, t), ctx.ground(p)) } })
  return fs
}

/** A path that leaves p along d and bends towards goal by `pull` over its length, with a lazy wobble. */
export function walk(ctx, p, d, L, { goal = [0, 1, 0], pull = 1, wob = 0.1, n = 16, turn } = {}) {
  const pts = [], q = ctx.rng.range(0, TAU), f = ctx.rng.range(0.6, 1.5); let e = norm(d)
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(p); p = mad(p, e, L / n); e = norm(add(add(e, mul(sub(goal, mul(e, dot(goal, e))), pull / n)), [Math.cos(q + t * 6 * f) * wob / n * 3, Math.sin(q * 1.3 + t * 4 * f) * wob / n * 2, Math.sin(q + t * 6 * f) * wob / n * 3])); if (turn) e = turn(e, t) }
  return pts
}

/** A bait grown from p along d in the current frame. kind: bulb | pearls | tuft | star. set(v) puts the swing for along v on the brush. */
export function lure(ctx, m, p, d, s, kind, set = () => m.flex(0), long = 1) {
  const { pal } = ctx, lit = ctx.lit, x = perp(d), z = cross(d, x), h = s * 2.2 * long, top = mad(p, d, h)
  const path = curve([p, add(mad(p, d, h * 0.45), mul(x, s * 0.22)), add(mad(p, d, h * 0.8), mul(x, -s * 0.12)), top], ctx.k(10, 5))
  tube(m, path, { sides: ctx.sides(6), radius: t => t > 0 ? s * 0.11 * (1.25 - t * 0.55) : 0, paint: t => { set(t); m.skin(0.6, 0.7).ink(pal.threadAt(t * 0.7), 0.7 + 0.3 * t).glow(pal.glow, (0.15 + t * 0.4) * lit) } })
  const e = norm(sub(path[path.length - 1], path[path.length - 2])), bead = (q, dir, k, g, t) => turned(m, q, dir, k, PROFILES.ball, { sides: ctx.sides(9), paint: v => { set(t); m.skin(0.85, 1, 0.25).ink(pal.nubAt(0.5 + v * 0.5)).glow(g, (0.6 + 0.4 * v) * lit) } })
  if (kind === 'bulb') {
    set(1); turned(m, mad(top, e, -s * 0.15), e, s * 0.36, DROP, { sides: ctx.sides(10), paint: v => { set(1); m.skin(0.9, 1, 0.3).ink(pal.tip).glow(pal.glow2, (0.7 + 0.3 * v) * lit) } })
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, o = norm(add(mul(x, Math.cos(a)), add(mul(z, Math.sin(a)), mul(e, 0.35)))); turned(m, mad(top, e, s * 0.1), o, s * 0.05, LASH, { sides: 3, paint: v => { set(1); m.ink(pal.threadAt(0.4 + v * 0.6)).glow(pal.glow2, v * 0.8 * lit) } }) }
  } else if (kind === 'pearls') { for (let i = 0; i < 4; i++) { const t = 0.4 + i * 0.2, q = path[Math.round(t * (path.length - 1))]; bead(q, e, s * (0.13 + i * 0.05), i === 3 ? pal.glow2 : pal.glow, t) } }
  else if (kind === 'tuft') { for (let i = 0; i < 11; i++) { const a = i * 2.4, o = norm(add(mul(e, 1.1), add(mul(x, Math.cos(a) * 0.8), mul(z, Math.sin(a) * 0.8)))), L = s * (0.6 + 0.4 * ((i * 7) % 5) / 4); set(1); turned(m, top, o, L / 14, LASH, { sides: 3, paint: v => { set(1); m.skin(0.7, 0.7).ink(pal.threadAt(v)).glow(pal.glow2, v ** 2 * 0.9 * lit) } }); bead(mad(top, o, L * 0.98), o, s * 0.07, pal.glow2, 1) } }
  else { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, o = norm(add(mul(e, 0.3), add(mul(x, Math.cos(a)), mul(z, Math.sin(a))))); set(1); turned(m, top, o, s * 0.08, CLUB, { sides: ctx.sides(6), paint: v => { set(1); m.skin(0.8, 0.9).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, v ** 2 * lit) } }) } bead(top, e, s * 0.16, pal.glow2, 1) }
}

/** Dots of glue or gland on a wet inner face: 0..1 at point p. */
export const glands = (p, k, seed) => smooth(0.27, 0.12, cells(p[0] * k + seed, p[1] * k, p[2] * k)[0])

/**
 * Two hinged lobes on a midrib, drawn in the current frame: the hinge runs from the origin along +z, the mouth opens towards +y.
 * gape: how far each lobe stands from the mouth axis (radians). Everything is drawn round the frame's one pivot, so a touch
 * (shut) squeezes the lobes together across the mouth axis and the trap snaps.
 * o: { long, wide, cup, curl, ruffle, waves, th, keel, teeth, tooth, bend, veins, hairs, seed, lure }
 */
export function bilobe(ctx, m, o, gape, { set = () => m.flex(0), bait = o.lure, ph = 0, inside, outside } = {}) {
  const { pal } = ctx, lit = ctx.lit, L = o.long, sin = Math.sin, cos = Math.cos
  const W = v => sin(Math.PI * clamp(v)) ** 0.5 * (1 + 0.12 * sin(TAU * v - 0.8)) * o.wide
  const lobe = s => ({ e: [s * sin(gape), cos(gape), 0], n: [-s * cos(gape), sin(gape), 0] })
  const P = (s, v, x, face) => {
    const w = W(v), { e, n } = lobe(s), end = sin(Math.PI * clamp(v)), tk = (o.th * (1 - 0.55 * x) * Math.sqrt(end) + 0.01 * end ** 0.3) * (1 + o.cup)
    const rib = (face < 0 ? -1 : 0.4) * tk * 0.35 * smooth(0.82, 1, Math.abs(sin(Math.PI * (v * o.veins + x * 0.6)))) * smooth(0.08, 0.3, x) * (1 - x)
    const off = -o.cup * w * sin(Math.PI * x) ** 0.9 + o.curl * w * smooth(0.55, 1, x) ** 2 + o.ruffle * w * x ** 3 * sin(v * o.waves * TAU + s) + face * tk / 2 + rib, d = x * w, keel = -o.keel * end * (1 - x) ** 3
    return [e[0] * d + n[0] * off, e[1] * d + n[1] * off + keel, v * L]
  }
  // One closed skin: outside of lobe A, outside of B, inside of B, inside of A.
  const k = ctx.k(10, 4), nu = 4 * k, nv = ctx.k(26, 9), seg = u => { const j = Math.round(u * nu) % nu, g = (j / k) | 0, e = (1 - cos(Math.PI * (j % k) / k)) / 2; return g === 0 ? [1, 1 - e, -1] : g === 1 ? [-1, e, -1] : g === 2 ? [-1, 1 - e, 1] : [1, e, 1] }
  const inC = inside ?? ctx.once('maw', () => against(pal.leafAt(0.2), [pal.throat, pal.glow, pal.disc, pal.tip, pal.glow2])), outC = outside ?? ((x, v) => pal.leafAt(0.04 + 0.32 * x).map((c, i) => mix(c, inC[i] * 0.8, smooth(0.8, 1, x) * 0.6)))
  surface(m, nu, nv, (u, v) => { const [s, x, face] = seg(u); return P(s, v, x, face) }, {
    loop: true, paint: (u, v, p) => {
      const [, x, face] = seg(u), w = m.world(p), vein = smooth(0.86, 1, Math.abs(sin(Math.PI * (v * o.veins + x * 0.6)))) * smooth(0.05, 0.3, x); set()
      if (face < 0) m.skin(0.45, 0.4).ink(ctx.mark(outC(x, v).map(c => c * (1 - 0.3 * vein)), w, 0.8), 0.5 + 0.5 * x).glow(pal.glow, vein * smooth(0.6, 1, x) * 0.15 * lit)
      else {
        const band = smooth(0.82, 0.97, x), dot = glands(p, 5.5, o.seed) * (1 - band), c = inC.map((q, i) => mix(mix(q * (0.3 + 0.7 * x), pal.tip[i], dot * 0.6), pal.rim[i], band * 0.7))
        m.skin(0.75, 0.9).ink(c, 0.35 + 0.65 * x).glow(band > 0.3 ? pal.glow2 : pal.glow, clamp(band * 0.75 + dot * 0.55 + vein * 0.35 + (1 - x) * 0.15) * lit)
      }
    },
  })
  // Teeth of light on both rims, one lobe's between the other's so a shut trap interlocks.
  for (const s of [1, -1]) {
    const n = Math.max(5, Math.round(o.teeth * clamp(0.35 + ctx.detail, 0, 1))), { n: nn } = lobe(s)
    for (let i = 0; i < n; i++) {
      const v = mix(0.08, 0.92, (i + (s > 0 ? 0.25 : 0.75)) / n), q = P(s, v, 0.96, 0), dir = norm(add(sub(P(s, v, 1, 0), P(s, v, 0.88, 0)), [0, 0, (v - 0.5) * 0.12])), l = o.tooth * (0.4 + 0.6 * sin(Math.PI * v)) * (i % 2 ? 0.62 : 1), pr = ph + v * 0.3
      turned(m, q, dir, l / 10.5, TOOTH, { sides: ctx.sides(5), bend: t => mul(nn, l * o.bend * t * t), paint: t => { m.flex(l * 0.15, t, pr).skin(0.55, 0.9, 0.2).ink(pal.nubAt(0.2 + 0.8 * t), 0.55 + 0.45 * t).glow(pal.glow2, (t ** 2 * 0.9 + 0.08) * lit) } })
    }
    // Trigger hairs on the inner face.
    for (let i = 0; i < o.hairs; i++) { const v = mix(0.3, 0.72, (i + 0.5) / o.hairs), x = 0.35 + 0.2 * sin(i * 2.7 + o.seed); turned(m, P(s, v, x, 1), norm(add(nn, [0, 0.2, 0])), 0.04, HAIR, { sides: 4, paint: t => { set(); m.ink(pal.nubAt(0.5 + 0.5 * t), 0.7).glow(pal.glow2, t > 0.7 ? 0.9 * lit : 0) } }) }
  }
  if (bait) lure(ctx, m, P(1, 0.5, 0, 1), [0, 1, 0], 0.16 * o.wide, bait, t => m.flex(0.12, t, ph))
  return P
}

/** A lure hung on a beaded thread from p (current frame), falling towards `down`: closed at its root, its bait lit. */
export function dangle(ctx, m, p, down, L, w, { phase = 0, beads = 6, sway = 0.3, kind = 'drop' } = {}) {
  const { pal, rng } = ctx, lit = ctx.lit, N = ctx.k(16, 7), pts = [], q = rng.range(0, TAU); let e = norm(add(down, [Math.cos(q) * 0.15, 0, Math.sin(q) * 0.15])), at = p
  for (let i = 0; i <= N; i++) { pts.push(at); at = mad(at, e, L / N); e = norm(add(e, mul(down, 0.5 / N * 3))) }
  const set = t => m.flex(L * sway, t, phase)
  tube(m, pts, { sides: ctx.sides(5), cap: 'round', radius: t => t > 0 ? w * (1.2 - 0.5 * t) : 0, paint: t => { set(t); m.skin(0.6, 0.6).ink(pal.threadAt(t), 0.7 + 0.3 * t).glow(pal.glow, (0.15 + 0.3 * t) * lit) } })
  for (let i = 1; i <= beads; i++) { const t = i / (beads + 1), j = Math.round(t * N); set(t); turned(m, pts[j], down, w * mix(1.6, 2.4, t), PROFILES.ball, { sides: ctx.sides(7), paint: () => { set(t); m.skin(0.8, 0.95).ink(pal.nubAt(0.4 + 0.6 * t)).glow(i % 2 ? pal.glow : pal.glow2, (0.35 + 0.5 * t) * lit) } }) }
  set(1); turned(m, pts[N], down, w * 3.2, kind === 'drop' ? DROP : PROFILES.ball, { sides: ctx.sides(9), paint: () => { set(1); m.skin(0.85, 1, 0.3).ink(pal.tip).glow(pal.glow2, 0.95 * lit) } })
  return pts
}
