// Team kin2: flowers and catkins for kin trees. Each is drawn round a pivot it shares with the twig or bark it grows from.
import { add, clamp, cross, frame, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { blend } from '../core/color.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ride } from './ride.js'

/**
 * A pea flower along +y of frame f, `size` long: a banner thrown back, two wings and a keel. a: how far gone, the keel lit and
 * curled into a hook. o: { ink rgb, phase, sway metres, along0 }.
 */
export function pea(ctx, m, f, size, a, { ink, phase = 0, sway, along0 = 0 } = {}) {
  const pal = ctx.pal, c = ink ?? pal.disc, s = sway ?? size * 0.3, go = smooth(0.2, 0.9, a)
  m.at(f, size)
  const fl = v => m.flex(s / size, along0 + (1 - along0) * v, phase)
  const petal = (pos, glowAt) => surface(m, 2, 3, pos, { thin: true, paint: (u, v) => fl(0.3 + 0.7 * v).skin(0.8, 0.45).ink(blend(c, pal.rim, v * 0.35 + (glowAt ? 0 : 0.1)), 0.65 + 0.35 * v).glow(pal.glow2, (glowAt ? glowAt(u, v) : 0) * ctx.lit) })
  tube(m, [[0, 0, 0], [0, 0.2, 0.02], [0, 0.32, 0]], { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : 0.03, paint: t => fl(t * 0.3).skin(0.4, 0.4).ink(pal.stemAt(0.7)).glow() })
  petal((u, v) => { const x = (u - 0.5) * 0.7 * Math.sin(Math.PI * Math.min(1, 0.15 + v)) ** 0.5, b = 0.6 + v * 1.1; return [x, 0.3 + Math.cos(b) * v * 0.5, Math.sin(b) * v * 0.5 + Math.abs(x) * 0.3] })
  for (const sd of [-1, 1]) petal((u, v) => [sd * (0.06 + u * 0.18 + v * 0.1), 0.32 + v * 0.42, -0.04 - v * 0.08 + u * 0.06])
  petal((u, v) => { const x = (u - 0.5) * 0.16 * (1 - v * 0.6), k = go * 1.4 * v * v; return [x, 0.32 + v * 0.5 * Math.cos(k), -0.08 - Math.abs(x) * 0.6 - v * 0.5 * Math.sin(k) * 0.6] }, (u, v) => v * v * go * 0.9)
  m.at()
}

/** A polyp: a soft club with a ring of short lit arms round its mouth, along +y of f. For flowers that turned into animals. */
export function polyp(ctx, m, f, size, a, { phase = 0, arms = 7, ink } = {}) {
  const pal = ctx.pal, c = ink ?? pal.disc
  m.at(f, size)
  turned(m, [0, 0, 0], [0, 1, 0], 1, [[0, 0], [0.09, 0.05], [0.07, 0.3], [0.13, 0.55], [0.15, 0.68], [0.07, 0.72], [0, 0.7]], { sides: ctx.sides(8), paint: v => m.flex(0.12, v * 0.6, phase).skin(0.75, 0.6).ink(blend(c, pal.discAt(0.3 + v * 0.6), 0.25 * v), 0.6 + 0.4 * v).glow(pal.glow, v * 0.25 * ctx.lit) })
  for (let i = 0; i < arms; i++) { const g = i / arms * TAU, N = 5, pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N, r = 0.12 + t * 0.28, y = 0.68 + Math.sin(t * 2.4) * 0.22 - t * t * 0.1; return [Math.cos(g) * r, y, Math.sin(g) * r] })
    tube(m, pts, { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : 0.025 * (1 - t * 0.6), paint: t => m.flex(0.25, 0.6 + 0.4 * t, phase + i * 0.05).skin(0.7, 0.5).ink(blend(c, pal.threadAt(t), 0.4 + 0.6 * t)).glow(pal.glow2, t * t * (0.3 + 0.6 * a) * ctx.lit) }) }
  m.at()
}

/** A cluster of flowers on the bark or a twig at limb point q, facing out: peas on Earth, polyps among them further gone. */
export function cluster(ctx, m, q, out, size, a, { n = 5, ink, phase = 0, rng = ctx.rng } = {}) {
  m.bind(q.flex, q.phase)
  for (let i = 0; i < n; i++) {
    const d = norm(add(add(out, mul(rng.dir(), 0.7)), [0, 0.25, 0])), p = mad(q.p, out, q.r * 0.8), s = size * rng.range(0.75, 1.15)
    const f = frame(p, d, cross(d, [0, 1, 0])); m.at(); m.anchor(q.p, out)
    if (rng.next() < smooth(0.35, 0.95, a)) polyp(ctx, m, { ...f }, s * 1.3, a, { phase: phase + i * 0.1, ink }); else pea(ctx, m, f, s, a, { ink, phase: phase + i * 0.1, sway: s * 0.25 })
  }
  m.at()
}

/** A clear bell opening along -y of its own axis at c, radius r, with a lit clapper: what a raceme's flowers become. */
export function bell(ctx, m, c, d, r, a, { phase = 0, along = 1, sway = 0, ink } = {}) {
  const pal = ctx.pal, f = frame(c, d), k = ctx.k(9, 6), prof = [[0, 0], [0.25, -0.05], [0.42, -0.35], [0.5, -0.8], [0.68, -1.1], [0.72, -1.18]]
  const to = (x, y, z) => add(c, add(add(mul(f.x, x * r), mul(f.y, -y * r)), mul(f.z, z * r)))
  surface(m, k, prof.length - 1, (u, v) => { const [q, y] = prof[Math.round(v * (prof.length - 1))], g = u * TAU, w = 1 + 0.06 * Math.sin(g * 5) * v; return to(Math.cos(g) * q * w, y, Math.sin(g) * q * w) }, { loop: true, thin: true, paint: (u, v) => m.flex(sway, along, phase).skin(0.9, 0.9, 0.3).ink(blend(ink ?? pal.disc, pal.rim, v * 0.5)).glow(pal.glow, (smooth(0.8, 1, v) * 0.6 + 0.08) * a * ctx.lit) })
  m.flex(sway, along, phase); turned(m, to(0, 0.2, 0), f.y.map(x => -x), r * 0.16, PROFILES.ball, { sides: 5, paint: () => m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, (0.2 + 0.75 * a) * ctx.lit) })
}

/**
 * A raceme hanging from limb point q: a curving thread with flowers along it, largest at the top. Pea flowers on Earth; further gone
 * clear bells with lit clappers, on a longer chain. The thread and its flowers swing as one from q.
 */
export function raceme(ctx, m, q, L, a, { ink, n = 9, phase = 0, curl = 0 } = {}) {
  const pal = ctx.pal, N = ctx.k(10, 5), w = ctx.height * 0.0014, pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return add(q.p, [Math.sin(t * 2 + phase * 9) * L * 0.06 * t + curl * Math.sin(t * 9) * L * 0.05 * t, -L * t, Math.cos(t * 1.7 + phase * 5) * L * 0.06 * t]) }), at = t => { const f = t * N, i = Math.min(N - 1, Math.floor(f)); return add(mul(pts[i], 1 - (f - i)), mul(pts[i + 1], f - i)) }
  m.bind(q.flex, q.phase)
  ride(m, p => [L * 0.4, clamp((q.p[1] - p[1]) / L), q.phase + phase, q.p], () => {
    m.at(); m.anchor(q.p, [0, -1, 0]); m.held = true
    tube(m, pts, { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : w * (1 - t * 0.5), paint: t => m.skin(0.4, 0.4).ink(blend(pal.stemAt(0.7), pal.threadAt(t), a)).glow(pal.glow, t * a * 0.3 * ctx.lit) })
    const k = ctx.count(n)
    for (let i = 0; i < k; i++) {
      const t = 0.12 + 0.86 * (i + 0.5) / k, c = at(t), s = L * 0.15 * (1.15 - t * 0.6), g = i * 2.4 + phase * 7, out = norm([Math.cos(g), -0.35, Math.sin(g)])
      if (a > 0.45 && (i + Math.round(phase * 10)) % 3 !== 1) { m.held = true; bell(ctx, m, add(c, mul(out, s * 0.3)), norm(add(out, [0, 1.6, 0])), s * 0.45, a, { phase, ink }) }
      else { m.held = false; pea(ctx, m, frame(c, out, [0, 1, 0]), s, a, { ink, phase: phase + i * 0.05 }); m.at(); m.anchor(q.p, [0, -1, 0]); m.held = true }
    }
    m.held = false; m.at()
  })
}

/** A catkin hanging from q: a string of overlapping scales, swinging and curling; further gone the scales are lit beads. */
export function catkin(ctx, m, q, L, a, { ink, phase = 0, curl = 0.3 } = {}) {
  const pal = ctx.pal, N = ctx.k(12, 6), pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, c = curl * (0.3 + a) * t * t; return add(q.p, [Math.sin(c * 4 + phase * 9) * L * 0.25 * c, -L * t * (1 - c * 0.3), Math.cos(c * 4 + phase * 9) * L * 0.25 * c]) }), c0 = ink ?? pal.stemAt(0.7)
  m.bind(q.flex, q.phase)
  ride(m, p => [L * 0.5, clamp((q.p[1] - p[1]) / L), q.phase + phase, q.p], () => {
    m.at(); m.anchor(q.p, [0, -1, 0]); m.held = true
    const n = ctx.count(14)
    tube(m, pts, { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : L * 0.03, paint: t => m.skin(0.4, 0.4).ink(c0).glow() })
    for (let i = 0; i < n; i++) { const t = 0.08 + 0.9 * i / n, f = t * N, j = Math.min(N - 1, Math.floor(f)), c = add(mul(pts[j], 1 - (f - j)), mul(pts[j + 1], f - j)), d = norm(sub(pts[j], pts[j + 1])), r = L * (0.065 + 0.03 * a) * Math.sin(Math.PI * (0.15 + 0.8 * t)) ** 0.5
      turned(m, mad(c, d, -r * 0.6), d, r, [[0, -0.1], [0.4, 0], [1, 0.5], [0.9, 1.2], [0, 1.5]], { sides: 5, paint: v => m.skin(0.5 + 0.3 * a, 0.6).ink(blend(c0, pal.nubAt(0.3 + 0.7 * t), 0.3 + 0.6 * a).map(x => x * (0.75 + 0.25 * v))).glow(pal.glow2, (i % 3 === 0 ? 0.9 : 0.2) * a * ctx.lit) }) }
    m.held = false; m.at()
  })
}

/** A flame-shaped sheath at the end of an upright shoot: a twisted, three-lobed clear membrane round a lit core. */
export function flame(ctx, m, q, d, L, a, { phase = 0, ink } = {}) {
  const pal = ctx.pal, f = frame(mad(q.p, d, -L * 0.04), d), nu = ctx.k(14, 8), nv = ctx.k(9, 5), tw = 1.4 + phase * 2
  m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, d); m.held = true
  const to = (x, y, z) => add(f.o, add(add(mul(f.x, x), mul(f.y, y)), mul(f.z, z)))
  turned(m, f.o, d, L, [[0, 0], [0.05, 0.15], [0.08, 0.45], [0.05, 0.7], [0, 0.8]], { sides: 5, paint: v => m.flex(L * 0.2, v, phase).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, (0.3 + 0.6 * a) * ctx.lit) })
  surface(m, nu, nv, (u, v) => { const g = u * TAU + tw * v * v, r = L * 0.2 * Math.sin(Math.PI * Math.min(1, v * 1.05)) ** 0.8 * (1 - 0.6 * v) * (1 + 0.35 * Math.cos(g * 3)), y = L * v * 1.05; return to(Math.cos(g) * r, y, Math.sin(g) * r) },
    { loop: true, glass: true, paint: (u, v) => m.flex(L * 0.3, v, phase).skin(0.92, 0.9, 0.3).ink(blend(ink ?? pal.disc, pal.rim, v * 0.6)).glow(pal.glow, (0.05 + smooth(0.6, 1, Math.abs(Math.cos((u * TAU + tw * v * v) * 1.5))) * 0.4) * a * ctx.lit) })
  m.held = false; m.at()
}
