// The crown: a cup, disc or trumpet with a thick lip that can grow nubs, a centre, and long tendrils that stream in the current.
// One builder covers anemone heads, coral polyps, trumpets, parasols and sea-lily cups, depending on its options.
import { add, clamp, dirToLocal, GOLDEN, mad, mix, mul, norm, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'

export const CENTRES = ['mouth', 'dome', 'pearl', 'tongues', 'pistil', 'well']
export const RIMS = ['nub', 'bead', 'spine', 'club', 'drop', 'crystal', 'bare']

/** Options drawn at random; a family or a gene can pin any of them. */
export const crownOptions = (rng, g = {}, pin = {}) => ({
  stalk: rng.range(0.06, 0.14), depth: rng.range(0.25, 1.1), bell: rng.range(1, 2.3), fill: rng.range(0, 0.6), lip: rng.range(0.05, 0.14),
  ruffle: rng.chance(0.5) ? rng.range(0.02, 0.22) : 0, waves: rng.int(3, 8), lobes: rng.chance(0.35) ? rng.int(3, 8) : 0, lobeDepth: rng.range(0.08, 0.35), ribs: rng.int(22, 46), ribDepth: rng.range(0.01, 0.03),
  centre: rng.pick(CENTRES), rim: rng.weighted({ nub: 4, bead: 3, spine: 2, club: 2, drop: 2, crystal: 1, bare: 1 }), rimSize: rng.range(0.022, 0.045) * (g.tipSize ?? 1), rimCover: (g.coverDensity ?? 1) * rng.range(0.6, 1.1), rimSpan: rng.range(0.5, 1), patch: rng.range(0, 0.9),
  inner: rng.chance(0.4) ? rng.int(14, 34) : 0, innerLength: rng.range(0.2, 0.5), tendrils: Math.round((g.tendrils ?? 14) * rng.range(0.7, 1.3)), tendrilLength: (g.tendrilLength ?? 1.4) * rng.range(0.8, 1.2), tendrilWidth: rng.range(0.012, 0.028), curl: g.curl ?? 0.6, clear: rng.chance(0.18), glowAt: rng.pick(['throat', 'rim', 'ribs', 'throat']), ...pin,
})

/** Draw a crown of radius R on frame f (grows along +y). */
export function crown(ctx, m, f, R, o) {
  const { rng, pal } = ctx, up = dirToLocal(f, [0, 1, 0]), drift = dirToLocal(f, ctx.drift), ph = rng.next(), seed = rng.range(0, 99), lit = ctx.lit
  const shape = s => [o.stalk + (1 - o.stalk) * s ** o.bell, o.depth * (1 - (1 - s) ** 1.6)], L = o.lip, span = 2.5
  const wall = 0.018, inside = r => { const s = clamp((r - o.stalk) / (1 - o.stalk)) ** (1 / o.bell); return mix(shape(s)[1] + wall + L * 0.4 * s, o.depth + L * 0.55, o.fill * smooth(0, 0.5, r)) }
  // Profile: outside of the cup, over the lip, then down the inside to the centre.
  const A = ctx.k(12, 6), B = ctx.k(8, 5), C = ctx.k(13, 6), prof = []
  for (let i = 0; i < A; i++) { const s = i / A, [r, h] = shape(s); prof.push({ r, h, s, zone: 0, z: s }) }
  for (let i = 0; i <= B; i++) { const a = -Math.PI / 2 + i / B * (Math.PI / 2 + 1.35); prof.push({ r: 1 + Math.cos(a) * L, h: o.depth + L + Math.sin(a) * L, s: 1, zone: 1, z: i / B }) }
  for (let i = 1; i <= C; i++) { const r = (1 - i / C) * (1 + Math.cos(1.35) * L); prof.push({ r, h: Math.max(inside(r), i < 3 ? mix(o.depth + L * 1.97, inside(r), smooth(0, 3, i)) : -9), s: clamp(r), zone: 2, z: r }) }
  const warp = (r, h, s, a) => { const k = s * s, e = o.lobes ? 1 + o.lobeDepth * k * (Math.abs(Math.cos(a * o.lobes / 2 + ph * 6)) ** 0.7 - 0.6) : 1; return [r * e, h + o.ruffle * s ** 2.4 * (Math.sin(a * o.waves + ph * 6) + 0.4 * Math.sin(a * (o.waves * 2 + 1) + ph * 9))] }
  const nu = ctx.k(Math.max(48, Math.min(96, o.ribs * 2)), 20)
  m.at(f, R).skin(0.75, 0.45).flex(0)
  surface(m, nu, prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, rib = Math.abs(Math.cos(a * o.ribs / 2)), mid = Math.sin(Math.PI * clamp(q.s))
    const [r, h] = warp(q.r, q.h + (q.zone === 0 ? -1 : q.zone === 2 ? 1 : 0) * o.ribDepth * rib * mid, q.s, a)
    return [Math.cos(a) * r, h, Math.sin(a) * r]
  }, {
    loop: true, glass: o.clear, paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, rib = Math.abs(Math.cos(a * o.ribs / 2)), cloud = fbm(p[0] * 2.2 + seed, p[1] * 2, p[2] * 2.2, 3)
      let c, ao = 1
      if (q.zone === 0) { c = pal.backAt(q.s + cloud * 0.25); ao = 0.72 + 0.28 * q.s; c = c.map(x => x * (0.72 + 0.4 * rib)) } else if (q.zone === 1) c = pal.discAt(0.85 + cloud * 0.5)
      else { c = pal.discAt(q.z * 0.95 + cloud * 0.22); c = c.map(x => x * (0.62 + 0.5 * rib * (0.4 + 0.6 * q.z) + 0.2 * (1 - q.z))); ao = 0.5 + 0.5 * smooth(0, 0.7, q.z + o.fill * 0.4) }
      m.ink(ctx.mark(c, m.world(p), 0.8), ao).skin(o.clear ? (q.zone === 1 ? 0.5 : 0.95 - rib ** 6 * 0.5) : q.zone === 1 ? 0.55 : 0.8, o.clear ? 0.95 : 0.5, o.clear ? 0.2 : 0)
      const g = o.glowAt === 'throat' ? (q.zone === 2 ? (1 - q.z) ** 2 : 0) : o.glowAt === 'rim' ? (q.zone === 1 ? 0.8 : 0) : q.zone !== 1 ? rib ** 8 * 0.7 : 0
      m.glow(pal.glow, g * lit)
    },
  })
  // A point on the lip: angle round the crown, angle round the lip.
  const lip = (a, b) => { const [r, h] = warp(1 + Math.cos(b) * L, o.depth + L + Math.sin(b) * L, 1, a); return { p: [Math.cos(a) * r, h, Math.sin(a) * r], n: [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)] } }

  if (o.rim !== 'bare') {
    const size = o.rimSize, n = ctx.count(Math.min(900, o.rimCover * 0.42 * (TAU * 2.4 * L * o.rimSpan + 0.35) / (size * size * 3.2))), prof2 = PROFILES[o.rim], long = { nub: 1, bead: 1, spine: 1.5, club: 1.3, drop: 1, crystal: 1 }[o.rim]
    m.skin(0.6, 0.55)
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN, b = mix(0.5 - o.rimSpan * span / 2, 0.5 + o.rimSpan * span / 2, rng.next()), w = 0.5 + 0.5 * noise(Math.cos(a) * 2.6 + seed, Math.sin(a) * 2.6, b * 0.8)
      if (w < o.patch * 0.42) continue
      const { p, n: nn } = lip(a, b), k = size * mix(0.65, 1.3, w) * rng.range(0.8, 1.2), d = norm(add(nn, mul(rng.dir(), 0.28)))
      const am = k * 0.9, pr = rng.next()
      turned(m, mad(p, nn, -k * 0.3), d, k, prof2, { sides: ctx.sides(6), paint: v => m.flex(am, v, a / TAU + pr * 0.1).ink(pal.nubAt(v * 0.9 + w * 0.2 - 0.05), 0.5 + 0.5 * v).glow(pal.glow2, v ** 2 * (o.glowAt === 'rim' ? 0.9 : 0.35) * lit) })
    }
  }

  // Centre.
  // A wide centre in a narrow throat sits as deep as it fits.
  const wide = { dome: 0.26, pearl: 0.25, mouth: 0.2 }[o.centre] ?? 0, fit = wide > o.stalk ? clamp((wide * 1.15 - o.stalk) / (1 - o.stalk)) ** (1 / o.bell) : 0, floor = Math.max(inside(0), wide ? shape(fit)[1] + wall : -9)
  m.skin(0.4, 0.6).flex(0)
  if (o.centre === 'dome') {
    const r = 0.2 + o.fill * 0.1; m.glow()
    surface(m, 18, 6, (u, v) => { const a = u * TAU, b = v * Math.PI / 2; return [Math.cos(a) * Math.cos(b) * r, floor + Math.sin(b) * r * 0.7, Math.sin(a) * Math.cos(b) * r] }, { loop: true, paint: () => m.ink(pal.throat, 0.6) })
    spiral(ctx.count(110), (i, q, a) => { const b = (1 - q) * Math.PI / 2 + 0.06, d = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; turned(m, [d[0] * r, floor + d[1] * r * 0.7, d[2] * r], d, r * 0.105, PROFILES.bead, { sides: 6, paint: v => m.ink(pal.nubAt(0.2 + v * 0.8), 0.5 + v * 0.5).glow(pal.glow, v * 0.5 * lit) }) })
  } else if (o.centre === 'pearl') {
    const r = rng.range(0.17, 0.27), k = rng.int(5, 11), tw = rng.range(1, 3.4); m.skin(0.05, 1, 1)
    surface(m, 40, 18, (u, v) => { const a = u * TAU, b = v * Math.PI, e = r * (1 + 0.05 * Math.sin(a * k + tw * Math.cos(b) * 2) * Math.sin(b)); return [Math.cos(a) * Math.sin(b) * e, floor + r * 0.7 - Math.cos(b) * e, Math.sin(a) * Math.sin(b) * e] }, { loop: true, paint: (u, v, p) => m.ink(pal.discAt(0.6 + 0.5 * fbm(p[0] * 7 + seed, p[1] * 7, p[2] * 7, 2)), 0.75 + 0.25 * v).glow(pal.glow, 0.12 * lit) })
  } else if (o.centre === 'pistil') {
    const h = rng.range(0.5, 1.1), k = rng.int(5, 12)
    tube(m, [[0, floor - 0.02, 0], [0, floor + h * 0.5, 0], [0, floor + h, 0]].map((p, i) => mad(p, up, i * 0.04)), { sides: 8, radius: t => mix(0.06, 0.03, t), paint: t => m.flex(0.06, t, ph).ink(pal.discAt(1 - t * 0.6), 0.7 + t * 0.3).glow(pal.glow, t * 0.5 * lit) })
    for (let i = 0; i < k; i++) { const a = i / k * TAU, e = [Math.cos(a) * 0.16, floor + h * 1.12, Math.sin(a) * 0.16]; tube(m, [[0, floor + h * 0.7, 0], [Math.cos(a) * 0.06, floor + h * 0.95, Math.sin(a) * 0.06], e], { sides: 5, radius: () => 0.011, cap: 'none', paint: t => m.flex(0.08, 0.7 + t * 0.3, ph).ink(pal.threadAt(t)) }); m.flex(0.08, 1, ph); turned(m, e, [0, 1, 0], 0.036, PROFILES.ball, { sides: 7, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.9 * lit) }) }
  } else if (o.centre === 'mouth') {
    const r = 0.17, sx = rng.range(0.35, 0.8)
    surface(m, 26, 9, (u, v) => { const a = u * TAU, b = v * TAU * 0.5 + Math.PI * 0.1, t = 0.055 * (1 + 0.3 * Math.sin(a * 9)); return [Math.cos(a) * (r * sx + Math.cos(b) * t), floor + Math.sin(b) * t * 1.6, Math.sin(a) * (r + Math.cos(b) * t)] }, { loop: true, flip: false, paint: (u, v) => m.ink(pal.discAt(0.15 + 0.8 * Math.sin(v * Math.PI)), 0.5 + 0.5 * Math.sin(v * Math.PI)).glow(pal.glow, (1 - v) * 0.3 * lit) })
    surface(m, 20, 3, (u, v) => { const a = u * TAU, q = 1 - v; return [Math.cos(a) * r * sx * q, floor - 0.05 * v + 0.012, Math.sin(a) * r * q] }, { loop: true, paint: () => m.ink(pal.base, 0.25).glow(pal.glow, 0.5 * lit) })
  }
  const inner = o.centre === 'tongues' ? Math.max(20, o.inner) : o.inner
  if (inner) { // a whorl of soft arms lying over the disc, each with its own restless curl
    const n = ctx.count(inner), rows = 2
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU * rows + rng.range(-0.1, 0.1), l = o.innerLength * rng.range(0.7, 1.25), r0 = mix(0.12, 0.3, (i % rows) / rows), side = rng.sign() * rng.range(0.3, 1.2), pts = [], pr = rng.next(); let d = norm([Math.cos(a) * 0.55, 0.9, Math.sin(a) * 0.55]), p = [Math.cos(a) * r0, inside(r0) - 0.01, Math.sin(a) * r0]
      for (let j = 0; j <= 8; j++) { pts.push(p); p = mad(p, d, l / 8); d = norm(add(d, [Math.cos(a + side * j / 8) * 0.22, -0.1 + (j > 5 ? 0.22 : 0), Math.sin(a + side * j / 8) * 0.22])) }
      tube(m, pts, { sides: ctx.sides(6), radius: t => mix(0.03, 0.013, t) * (1 + 0.5 * Math.exp(-((t - 0.97) ** 2) * 200)), paint: t => m.flex(l * 0.35, t, pr).skin(0.6, 0.6).ink(pal.threadAt(t * 0.9), 0.45 + 0.55 * t).glow(pal.glow, t ** 3 * 0.7 * lit) })
    }
  }
  if (o.tendrils) {
    const n = Math.max(3, o.tendrils), sky = ctx.water ? 0.75 : 0.25
    for (let i = 0; i < n; i++) {
      const a = (i + rng.range(-0.35, 0.35)) / n * TAU, b = rng.range(-0.3, 0.7), s = lip(a, b), l = o.tendrilLength * rng.range(0.55, 1.2), steps = ctx.k(22, 9), pts = [], pr = a / TAU + rng.range(-0.06, 0.06), w = rng.range(0.6, 1.5), q = rng.range(0, 6); let p = mad(s.p, s.n, -L * 0.25), d = s.n
      const goal = norm(add(mul(up, sky + rng.range(-0.25, 0.25)), add(mul(drift, ctx.water ? 0.55 : 0.3), mul(s.n, 0.25))))
      for (let j = 0; j <= steps; j++) {
        const t = j / steps; pts.push(p); p = mad(p, d, l / steps)
        const wob = Math.sin(t * 7 * w + q) * 0.16 * (0.3 + t)
        d = norm(add(steer(d, goal, 2.6 / steps * (0.4 + t) * (0.5 + o.curl)), [Math.cos(q) * wob, Math.sin(q * 1.7) * wob * 0.6, Math.sin(q) * wob]))
        if (t > 0.82) d = norm(add(d, mul(s.n, 0.5 * o.curl * (t - 0.82) * 5)))
      }
      tube(m, pts, { sides: ctx.sides(6), radius: t => o.tendrilWidth * (1.25 * (1 - t) ** 0.8 + 0.28 + 0.5 * Math.exp(-((t - 0.94) ** 2) * 500)), cap: 'point', paint: t => m.flex(l * 0.42, t, pr).skin(0.7, 0.5).ink(pal.threadAt(t), 0.65 + 0.35 * t).glow(pal.glow2, (t > 0.85 ? 0.9 : t * 0.15) * lit) })
    }
  }
  m.at()
}
