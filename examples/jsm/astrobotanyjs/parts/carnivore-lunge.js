// Lungers: long ringed necks coiled on a knot of root, each rearing a head whose mouth is a crown of hooked spines round a lit gullet.
// The necks are soft parts, so the heads search by themselves (restless) and lean in at a hand (negative shyness).
import { add, clamp, cross, curve, dist, frame, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { blob } from './swell.js'
import { FANG, glands } from './carnivore.js'

const UP = [0, 1, 0]
// Head profile in head radii, along the mouth axis: the outside, over a rolled lip, down the gullet to the axis.
const HEAD = [[0, -0.45], [0.32, -0.4], [0.52, -0.22], [0.62, 0], [0.86, 0.3], [1, 0.65], [0.97, 0.95], [0.86, 1.18], [0.84, 1.28], [0.78, 1.34], [0.71, 1.3], [0.66, 1.18], [0.56, 1], [0.42, 0.82], [0.22, 0.68], [0, 0.62]]

/** One head on frame f (mouth along +y), radius rh. set() puts the neck tip's swing on the brush. */
export function strikeHead(ctx, m, f, rh, o, set) {
  const { pal } = ctx, lit = ctx.lit, n = HEAD.length - 1, k = o.spines
  m.at(f, rh)
  surface(m, ctx.k(o.spines * 6, 24), n, (u, v) => { const j = Math.round(v * n), [r, h] = HEAD[j], a = u * TAU, lobe = j >= 4 && j <= 9 ? 1 + 0.1 * Math.cos(a * k) : 1, rib = 1 + 0.035 * Math.abs(Math.cos(a * o.ribs / 2)) * (j < 6 ? 1 : -0.5); return [Math.cos(a) * r * lobe * rib, h, Math.sin(a) * r * lobe * rib] }, {
    loop: true, paint: (u, v, p) => {
      const j = Math.round(v * n), inside = j > 7, deep = inside ? (j - 7) / (n - 7) : 0, rib = Math.abs(Math.cos(u * TAU * o.ribs / 2)) ** 6; set()
      if (!inside) m.skin(0.4, 0.6).ink(ctx.mark(pal.backAt(clamp(0.15 + v * 1.3)).map(c => c * (0.75 + 0.25 * rib)), m.world(p), 0.9), 0.5 + 0.5 * v).glow(pal.glow, j >= 6 ? 0.25 * lit : 0)
      else m.skin(0.75, 0.9).ink(pal.discAt(1 - deep * 0.8).map((c, i) => mix(c, pal.throat[i], deep * 0.6) * (0.6 + 0.4 * rib)), 0.4 + 0.4 * (1 - deep)).glow(deep > 0.5 ? pal.glow2 : pal.glow, (0.3 + 0.7 * deep) * (0.6 + 0.4 * rib) * lit)
    },
  })
  // The jaws: hooked spines round the lip, standing out and curling back in over the gullet.
  for (let i = 0; i < k; i++) {
    const a = i / k * TAU, rad = [Math.cos(a), 0, Math.sin(a)], L = o.spine * (i % 2 && o.alt ? 0.65 : 1), d = norm(add(mul(rad, Math.sin(o.spread)), mul(UP, Math.cos(o.spread)))), base = [rad[0] * 0.8, 1.24, rad[2] * 0.8]
    turned(m, base, d, L / 4.6, FANG, { sides: ctx.sides(7), bend: t => add(mul(rad, -L * o.hook * t * t), mul(UP, L * 0.1 * t)), paint: t => { set(); m.skin(0.55, 0.85, 0.15).ink(pal.nubAt(0.15 + 0.85 * t), 0.55 + 0.45 * t).glow(pal.glow2, (t ** 3 * 0.95 + 0.05) * lit) } })
  }
  // Rows of small teeth down the gullet, raked inwards.
  for (let row = 0; row < 2; row++) for (let i = 0, q = ctx.count(o.teeth); i < q; i++) {
    const a = (i + row * 0.5) / q * TAU, rad = [Math.cos(a), 0, Math.sin(a)], h = 1.16 - row * 0.2, r = (row ? 0.56 : 0.66) * 0.97
    turned(m, [rad[0] * r, h, rad[2] * r], norm(add(mul(rad, -0.75), [0, -0.55, 0])), 0.06, FANG, { sides: 4, paint: t => { set(); m.skin(0.5, 0.9).ink(pal.nubAt(0.4 + 0.6 * t)).glow(pal.glow2, t * 0.6 * lit) } })
  }
  // A veined collar flaring behind the jaws, open underneath.
  if (o.hood) surface(m, ctx.k(26, 12), ctx.k(10, 5), (u, v) => {
    const th = (u - 0.5) * 3.6, w = 0.55 + 0.45 * Math.cos(th * 0.85), R = 0.95 + o.hood * v ** 1.4 * w * (1 + 0.08 * Math.sin(u * 22)), y = 0.45 + (0.9 + 0.3 * o.hood) * v
    return [Math.cos(th) * R, y, Math.sin(th) * R]
  }, { thin: true, paint: (u, v) => { const th = (u - 0.5) * 3.6, vein = Math.abs(Math.cos(th * 7)) ** 14 * smooth(0.1, 0.5, v), edge = smooth(0.85, 1, v); set(); m.skin(0.9, 0.6).ink(pal.discAt(0.3 + 0.6 * v).map((c, i) => mix(c, pal.throat[i], vein * 0.6)), 0.55 + 0.45 * v).glow(edge > vein ? pal.glow2 : pal.glow, clamp(vein * 0.5 + edge * 0.6) * lit) } })
  m.at()
}

export function lunger(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ cobra: 3, nest: 2, crook: 2, fan: 2 })), a0 = rng.range(0, TAU), seed = rng.range(0, 99)
  const o = ctx.once('head', r => ({ spines: r.int(5, 9), spine: r.range(1.9, 3.1), spread: r.range(0.6, 1.15), hook: r.range(0.4, 0.85), alt: r.chance(0.4), teeth: r.int(10, 18), ribs: r.int(10, 22), hood: r.chance(0.5) ? r.range(0.8, 1.8) : 0, rings: r.range(60, 120) }))
  const n = plan === 'cobra' ? Math.min(3, Math.round(g.arms)) : plan === 'crook' ? Math.min(2, Math.round(g.arms)) : plan === 'nest' ? Math.max(4, Math.round(g.arms)) : Math.max(3, Math.round(g.arms)), rN = H * g.girth * (plan === 'nest' ? 0.75 : 1)
  // The knot: a few lumps of root, half buried, that every neck comes out of.
  const rb = rN * mix(3, 4.6, n / 7), lumps = [{ p: [0, rb * 0.25, 0], r: rb, s: [1, 0.6, 1] }]
  for (let i = 0; i < 4; i++) { const a = a0 + i * 2.1, q = rb * rng.range(0.5, 0.9); lumps.push({ p: [Math.cos(a) * q, rb * 0.15, Math.sin(a) * q], r: rb * rng.range(0.35, 0.6), s: [1, 0.75, 1] }) }
  const knot = blob(lumps, 0.6, (d, x, y, z) => d + rb * 0.08 * fbm(x / rb * 2.5 + seed, y / rb * 2.5, z / rb * 2.5, 3))
  implicit(m.at(), { ...knot, cell: rb / (ctx.detail > 0.6 ? 11 : 6), write(x, y, z, nx, ny) { const k = fbm(x / rb * 3 + seed, y / rb * 3, z / rb * 3, 3); m.root([x * 0.6, 0, z * 0.6], UP, false).bind(0, 0).flex(0).skin(0.5, 0.75).ink(ctx.mark(pal.stemAt(clamp(0.05 + k * 0.4 + y / rb * 0.2)), [x, y, z], 0.1), 0.4 + 0.5 * smooth(-0.6, 0.8, ny)).glow(pal.glow, smooth(0.2, 0.45, -k) * 0.3 * ctx.lit) } })

  const coils = []
  for (let i = 0; i < n; i++) {
    const spanA = plan === 'fan' ? 2.6 : TAU, a = a0 + (plan === 'fan' ? (i / Math.max(1, n - 1) - 0.5) * spanA : (i + rng.range(-0.15, 0.15)) / n * TAU), out = [Math.cos(a), 0, Math.sin(a)], s = knot.pull([out[0] * rb * 1.2, rb * 0.5, out[2] * rb * 1.2])
    const coiled = plan === 'cobra' || plan === 'nest', ctrl = [mad(s.p, s.n, -rN * 0.6)], rise = H * (plan === 'nest' ? rng.range(0.3, 0.55) : plan === 'fan' ? rng.range(0.6, 0.95) : rng.range(0.75, 0.95)) - rN
    let last = s.p, head = out
    if (coiled) {
      // A loose coil lying on the ground beside the knot, spiralling in, then the neck rears out of it.
      const rc = Math.min(rise * 0.35, (rb + rN * 3) * Math.sin(Math.PI / n) * 0.8 + rN * 1.5), C = mad([s.p[0], 0, s.p[2]], out, rc + rN), turns = rng.range(0.8, 1.4), dir = rng.sign(), th0 = Math.atan2(-out[2], -out[0]), M = Math.round(turns * 8)
      for (let j = 1; j <= M; j++) { const th = th0 + dir * turns * TAU * j / M, r = rc * (1 - 0.35 * j / M); ctrl.push([C[0] + Math.cos(th) * r, rN * (0.95 + 0.2 * j / M), C[2] + Math.sin(th) * r]) }
      last = ctrl[ctrl.length - 1]; const th = th0 + dir * turns * TAU; head = norm(add(mul([-Math.sin(th) * dir, 0, Math.cos(th) * dir], 0.3), mul(norm(sub(last, [0, last[1], 0])), 0.7)))
      coils.push({ C, r: rc })
    }
    // Rear up: an S in the plane of `head` and up, ending with the mouth pointed forward and down.
    const S = plan === 'crook' ? [[0.1, 0.3], [0.16, 0.62], [0.12, 0.9], [0.3, 1.04], [0.46, 0.9], [0.46, 0.72]] : plan === 'fan' ? [[0.2, 0.22], [0.32, 0.5], [0.26, 0.76], [0.36, 0.95], [0.56, 1]] : [[0.26, 0.12], [0.3, 0.4], [0.1, 0.66], [0.06, 0.88], [0.3, 1], [0.52, 0.94]]
    const lean = rng.range(0.85, 1.15), wob = mul(cross(head, UP), rise * rng.range(-0.12, 0.12))
    for (const [fw, h] of S) ctrl.push(add(add(last, mul(head, fw * rise * lean)), add([0, h * rise, 0], mul(wob, Math.sin(h * 3)))))
    const pts = curve(ctrl, ctx.k(coiled ? 60 : 36, 16)), fs = frames(pts), total = fs.length_
    let coilLen = 0; if (coiled) { const j = pts.reduce((b, p, q) => dist(p, last) < dist(pts[b], last) ? q : b, 0); coilLen = fs[j].t }
    // The neck is a stem, so a hand draws the whole of it in (negative shyness, whole), and it carries a swing of its own, so
    // the head searches. The head and the crest share that swing, along 1 at the head.
    const amp = rise * 0.32, ph = i / n + rng.range(0, 0.1), along = t => smooth(coilLen, 1, t) ** 1.15, set = t => m.bind(along(t) * 0.95, ph).flex(amp, along(t), ph)
    const R = t => rN * (1.45 - 0.8 * smooth(0, 0.75, t) + 0.4 * smooth(0.72, 0.97, t) - 0.2 * smooth(0.97, 1, t)), at = t => fs[Math.round(clamp(t) * (fs.length - 1))].o
    m.at(); tube(m, fs, { keepRoot: true, sides: ctx.sides(14), cap: 'round', radius: t => t > 0 ? R(t) * (1 + 0.55 * Math.exp(-t * total / rN * 0.6)) * (1 + 0.12 * smooth(-0.4, 1, Math.sin(t * o.rings)) - 0.04) : 0,
      paint: (t, a, p) => { m.root(at(t), UP, false); set(t); const band = smooth(-0.2, 1, Math.sin(t * o.rings)), line = Math.max(0, Math.cos(a)) ** 30, belly = Math.max(0, -Math.cos(a)); m.skin(0.4, 0.45).ink(ctx.mark(pal.stemAt(0.1 + 0.85 * t).map((c, j) => mix(c * (0.5 + 0.5 * band), pal.rim[j], belly * 0.25)), p, t), ctx.ground(p) * (0.7 + 0.3 * band)).glow(pal.glow, line * 0.8 * smooth(0, 0.3, t) * ctx.lit) } })
    // A crest of small hooked bristles down its back, raked towards the knot.
    for (let j = 2, q = fs.length - 3; j < q; j += Math.max(1, Math.round(fs.length / ctx.count(26)))) { const f = fs[j], t = f.t, r = R(t), back = mul(f.x, -1); m.at().root(f.o, UP, false); m.held = true; set(t); turned(m, mad(f.o, back, r * 0.85), norm(add(back, mul(f.y, -0.6))), r * 0.16, FANG, { sides: 4, paint: v => { set(t); m.skin(0.5, 0.7).ink(pal.nubAt(0.2 + 0.7 * v), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.6 * ctx.lit) } }) }
    m.held = false
    const e = fs[fs.length - 1], dir = norm(sub(pts[pts.length - 1], pts[pts.length - 3])), rh = rN * 2.7 * g.tipSize
    strikeHead(ctx, m, frame(mad(e.o, dir, rN * 0.15), dir, UP), rh, o, () => m.bind(0.95, ph).flex(amp / rh, 1, ph))
  }
}
