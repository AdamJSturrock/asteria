// Iridescent families: Soapblooms, Opalferns, Shellbushes (beetleleaf).
import { add, clamp, cross, curve, dot, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { tune } from '../core/color.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { atPath, bubble, cleanPath, foot, groundRoots, holdPivot, iridRamp, limbGap, mixc, outDir, safeFrame, segDist, tint, UP } from './matterfam.js'

// ---------------------------------------------------------------------------
// 4. SOAPBLOOMS — flowers of soap film stretched on wire-thin 3D frames
// ---------------------------------------------------------------------------

/** Where a soap-film petal lies in its own frame, u across 0..1 and v along 0..1. At its edges the bulge vanishes, so it
 *  seals cleanly to the wire. */
function petalShape(L, W, shape, curl, twist, billow, seed) {
  const widthAt = s => {
    const k = clamp(s)
    if (shape === 'heart') return Math.sin(Math.PI * k) ** 0.62 * (0.68 + 0.52 * k) * (1 - 0.14 * smooth(0.84, 1, k))
    if (shape === 'lance') return Math.sin(Math.PI * k) ** 0.85 * (1.16 - 0.36 * k)
    if (shape === 'wing') return Math.sin(Math.PI * k) ** 0.56 * (0.94 + 0.24 * Math.sin(k * 5.2))
    return Math.sin(Math.PI * k) ** 0.52
  }
  return (u, v) => {
    const x = (u - 0.5) * 2, s = clamp(v), w = widthAt(s) * W * 0.5
    const arch = L * curl * (0.28 * s * s - 0.12 * Math.sin(Math.PI * s))
    const tw = x * w * twist * 0.65 * Math.sin(Math.PI * s)
    const sag = Math.sin(Math.PI * u) * Math.sin(Math.PI * s)
    const puff = L * 0.13 * sag * (billow + 0.24 * Math.sin(s * 6 + u * 5 + seed))
    const notch = shape === 'heart' ? -L * 0.07 * smooth(0.82, 1, s) * (1 - x * x) : 0
    return [x * w, s * L + notch, arch + tw + puff]
  }
}

/** One wire-framed soap-film petal grown along local +y of frame f, length L. */
function soapPetal(ctx, m, f, L, W, {
  shape = 'heart', curl = 0.6, twist = 0.35, billow = 0.7, wireR = 0.016,
  phase = 0, seed = 0, rainbow, filmOnly = false,
}) {
  const { pal } = ctx, nu = ctx.k(10, 5), nv = ctx.k(14, 7), point = petalShape(L, W, shape, curl, twist, billow, seed)
  const amp = L * 0.28
  m.at(f, 1)
  // Wire frame: one continuous closed 3D loop tracing right rail up, tip, and left rail back down.
  if (!filmOnly) {
    const nw = ctx.k(14, 7), pts = []
    for (let i = 0; i <= nw; i++) pts.push(point(1, i / nw))
    for (let i = nw - 1; i >= 0; i--) pts.push(point(0, i / nw))
    tube(m, cleanPath(pts), {
      keepRoot: true, sides: ctx.sides(5), cap: 'none',
      radius: t => {
        const s = 1 - Math.abs(t * 2 - 1)
        return L * wireR * (1.35 - 0.52 * Math.sin(Math.PI * s)) * (1 + 0.25 * Math.exp(-((s - 0.5) ** 2) * 40))
      },
      paint: t => {
        const s = 1 - Math.abs(t * 2 - 1)
        m.flex(amp, s, phase).skin(0.14, 0.96, 0.72)
          .ink(mixc(pal.stemAt(0.2 + s * 0.55), pal.rim, 0.28), 0.7 + 0.3 * s)
          .glow(pal.glow, (0.14 + 0.38 * smooth(0.5, 1, s)) * ctx.lit)
      },
    })
  }
  // Shimmering thin soap membrane stretched across the exact wire loop.
  surface(m, nu, nv, point, {
    glass: true,
    paint: (u, v, p) => {
      const x = (u - 0.5) * 2, edge = 1 - Math.sin(Math.PI * u) * Math.sin(Math.PI * v)
      const swirl = fbm(x * 2.1 + seed, v * 2.7, seed * 0.5, 3) * 1.4 + Math.hypot(x * 0.8, (v - 0.48) * 1.25) * 2.1
      const col = mixc(pal.discAt(clamp(0.35 + v * 0.5)), rainbow(swirl + phase * 0.4), 0.8)
      const shimmer = Math.sin(swirl * TAU) ** 8 * 0.16
      m.flex(amp, v, phase).skin(0.92 - edge * 0.14, 1, 1)
        .ink(col, 1)
        .glow(edge > 0.65 ? pal.glow2 : pal.glow, clamp(edge ** 3 * 0.52 + shimmer) * ctx.lit)
    },
  })
  m.at()
}

/** One complete soapbloom head: layered wire-film petals, shimmering heart, filaments and optional central bubble. */
function soapHead(ctx, m, f, R, opt, rainbow, flex, stemPh, more) {
  m.at().bind(flex, stemPh)
  // The whole flower is one part on the tip of its stem: it pulses shut and open as one, nothing slides over anything.
  holdPivot(m, f.o, f.y, () => { soapFlower(ctx, m, f, R, opt, rainbow, flex, stemPh); more?.() })
  m.at()
}

function soapFlower(ctx, m, f, R, opt, rainbow, flex, stemPh) {
  const { rng, pal } = ctx, n = opt.petals, whorls = opt.whorls
  // Sculpted dark metallic receptacle cup clasping the petal wires, closed below round the stem and over its heart.
  m.at(f, R)
  turned(m, [0, -0.14, 0], UP, 0.11, [[0, -0.2], [0.55, 0], [1.1, 0.65], [1.35, 1.3], [0.95, 1.7], [0.25, 1.85], [0, 1.9]], {
    sides: ctx.sides(10),
    paint: v => m.flex(0).skin(0.18, 0.9, 0.55).ink(pal.stemAt(0.15 + v * 0.55), 0.6 + 0.4 * v).glow(pal.glow, v ** 4 * 0.25 * ctx.lit),
  })
  m.at()

  // Whorls of soap-film petals on wire frames.
  for (let w = 0; w < whorls; w++) {
    const k = w === 0 ? n : Math.max(3, n - 1), tilt = mix(opt.open, opt.open * 0.58, w)
    const L = R * mix(1.05, 0.72, w), W = L * opt.wide * mix(1, 0.82, w)
    for (let i = 0; i < k; i++) {
      const a = (i + w * 0.5) / k * TAU + rng.range(-0.08, 0.08), ph = a / TAU
      const rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
      const dir = norm(add(mul(f.y, Math.cos(tilt)), mul(rad, Math.sin(tilt))))
      const pf = safeFrame(mad(f.o, rad, R * 0.07), dir, f.y)
      m.bind(flex, stemPh)
      soapPetal(ctx, m, pf, L * rng.range(0.92, 1.08), W * rng.range(0.92, 1.08), {
        shape: opt.shape, curl: opt.curl * (w ? -0.5 : 1), twist: opt.twist * (i % 2 ? 1 : -1),
        billow: opt.billow, wireR: 0.017, phase: ph, seed: i * 1.37 + w * 5.1 + opt.seed, rainbow,
      })
    }
  }

  // Spinneret heart: fine radiating metallic stamens tipped with luminous soap-pearls.
  const ns = ctx.count(opt.stamens)
  for (let i = 0; i < ns; i++) {
    const a = i / ns * TAU + 0.2, rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const L = R * rng.range(0.32, 0.56), pts = curve([
      mad(f.o, f.y, R * 0.04),
      add(mad(f.o, f.y, L * 0.58), mul(rad, L * 0.28)),
      add(mad(f.o, f.y, L * 0.92), mul(rad, L * 0.52)),
    ], ctx.k(8, 4))
    m.at().bind(flex, stemPh)
    tube(m, cleanPath(pts), {
      sides: 4, cap: 'none', radius: t => R * 0.0085 * (1.2 - t * 0.5),
      paint: t => m.flex(L * 0.3, t, a / TAU).skin(0.35, 0.9, 0.6).ink(pal.threadAt(0.2 + t * 0.7)).glow(pal.glow, t * 0.45 * ctx.lit),
    })
    const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2]))
    turned(m, e, d, R * 0.024, PROFILES.ball, {
      sides: ctx.sides(7),
      paint: () => m.flex(L * 0.3, 1, a / TAU).skin(0.65, 1, 0.85).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit),
    })
  }

  // Optional delicate soap-dome inflated right out of the spinneret heart.
  if (opt.centerBubble) {
    m.at().bind(flex, stemPh)
    bubble(ctx, m, mad(f.o, f.y, R * 0.22), R * 0.22, f.y, {
      tone: 0.65, soft: 0.93, pearl: 1, dent: 0.18, seed: opt.seed + 3.7, glow: 0.22, core: 'yolk', phase: 0.25, sway: 0.08, spec: rainbow,
    })
  }
}

/** A closed bud of folded film on a stem tip with no room to open. */
function soapBud(ctx, m, f, r, rainbow, flex, ph) {
  const { pal } = ctx
  m.at().bind(flex, ph)
  m.at(f, 1)
  turned(m, [0, -r * 0.4, 0], UP, r, [[0, 0], [0.7, 0.3], [1, 1], [0.85, 1.8], [0.45, 2.5], [0, 2.9]], {
    sides: ctx.sides(7), section: (t, v) => 1 + 0.12 * Math.cos(t * 5) * Math.sin(Math.PI * v),
    paint: v => m.flex(r * 0.4, v, ph).skin(0.5, 1, 0.9).ink(mixc(pal.stemAt(0.5), rainbow(v * 0.8 + ph), 0.6 * v), 0.7 + 0.3 * v).glow(pal.glow2, smooth(0.6, 1, v) * 0.6 * ctx.lit),
  })
  m.at()
}

export function buildSoapbloom(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['wand', 'bouquet', 'candelabra', 'nodding']))
  const rainbow = iridRamp(ctx, 'soap-irid', 145)
  const opt = ctx.once('soap', r => ({
    petals: clamp(Math.round(g.petals ?? 6), 4, 9),
    whorls: r.chance(0.55) ? 2 : 1,
    shape: r.pick(['heart', 'lance', 'wing', 'loop']),
    open: r.range(0.72, 1.25),
    wide: r.range(0.46, 0.82),
    curl: (g.curl ?? 0.6) * r.range(0.55, 1.2),
    twist: r.range(0.15, 0.65),
    billow: r.range(0.4, 1.05),
    stamens: r.int(7, 13),
    centerBubble: r.chance(0.55),
    seed: r.range(0, 50),
  }))

  const G = new Grower(rng), r0 = clamp(H * g.girth, H * 0.004, H * 0.014), a0 = rng.range(0, TAU)
  const heads = [], forks = []

  if (kind === 'wand') {
    const side = [-Math.sin(a0), 0, Math.cos(a0)]
    const l = G.limb([0, 0, 0], outDir(a0, 0.16), H * 0.84, { r0: r0 * 1.15, r1: r0 * 0.55, steps: 16, wander: 0.25, bend: [side, -0.42], flare: 0.5 })
    const e = l.nodes[l.nodes.length - 1]
    heads.push({ p: e.p, dir: steer(l.dir, UP, 0.35), R: H * 0.3 * (g.tipSize ?? 1), flex: 0.85, ph: 0.1, limb: l })
    // Side bud loops partway down the wand.
    for (let i = 0; i < 2; i++) {
      const f = G.at(l, 0.45 + i * 0.22), a = a0 + (i ? 2.2 : -2.1)
      const b = G.limb(f.p, outDir(a, 0.72), H * 0.18, { r0: f.r * 0.7, r1: f.r * 0.45, steps: 7, wander: 0.2, depth: 1, from: f })
      const be = b.nodes[b.nodes.length - 1]
      heads.push({ p: be.p, dir: steer(b.dir, UP, 0.4), R: H * (0.14 - i * 0.02) * (g.tipSize ?? 1), flex: 0.6, ph: 0.35 + i * 0.25, limb: b })
    }
  } else if (kind === 'bouquet') {
    const n = clamp(Math.round(g.arms ?? 4), 3, 6)
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.22, 0.22), q = i === 0 ? 0.15 : rng.range(0.32, 0.72) * g.spread
      const L = H * (i === 0 ? 0.86 : rng.range(0.56, 0.82))
      const l = G.limb([Math.cos(a) * r0 * 1.4, 0, Math.sin(a) * r0 * 1.4], outDir(a, q), L, { r0, r1: r0 * 0.52, steps: 14, wander: 0.32, rise: 0.25 })
      const e = l.nodes[l.nodes.length - 1]
      heads.push({ p: e.p, dir: steer(l.dir, UP, 0.45), R: H * mix(0.24, 0.16, i / n) * (g.tipSize ?? 1), flex: 0.8, ph: i / n, limb: l })
    }
  } else if (kind === 'candelabra') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.12), H * 0.34, { r0: r0 * 1.3, r1: r0 * 0.85, steps: 9, wander: 0.18, flare: 0.6, tip: false })
    const e0 = trunk.nodes[trunk.nodes.length - 1], n = clamp(Math.round(g.arms ?? 3), 2, 4)
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.2, 0.2), side = [-Math.sin(a), 0, Math.cos(a)]
      const b = G.limb(e0.p, outDir(a, 0.72 * g.spread + 0.22), H * rng.range(0.36, 0.54), { r0: e0.r * 0.75, r1: r0 * 0.45, steps: 12, wander: 0.22, bend: [side, 0.65], depth: 1, from: e0 })
      const be = b.nodes[b.nodes.length - 1]
      heads.push({ p: be.p, dir: steer(b.dir, UP, 0.55), R: H * 0.2 * (g.tipSize ?? 1), flex: 0.82, ph: i / n, limb: b })
      const fp = G.at(b, 0.45).p, fs = norm(cross(b.dir, UP)), sg = i % 2 ? 1 : -1
      forks.push({ f: safeFrame(fp, norm(add(mul(UP, 0.9), mul(fs, sg * 0.6))), b.dir), L: H * 0.12, ph: i / n, limb: b })
    }
    const top = G.limb(e0.p, UP, H * 0.48, { r0: e0.r * 0.8, r1: r0 * 0.5, steps: 11, wander: 0.16, depth: 1, from: e0 })
    const te = top.nodes[top.nodes.length - 1]
    heads.push({ p: te.p, dir: UP, R: H * 0.25 * (g.tipSize ?? 1), flex: 0.85, ph: 0.5, limb: top })
  } else {
    const n = clamp(Math.round(g.arms ?? 3), 2, 4)
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.25, 0.25), side = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * rng.range(0.88, 1.15)
      const l = G.limb([Math.cos(a) * r0 * 1.2, 0, Math.sin(a) * r0 * 1.2], outDir(a, 0.22), L, { r0, r1: r0 * 0.48, steps: 18, wander: 0.2, bend: [side, -1.7] })
      const e = l.nodes[l.nodes.length - 1]
      heads.push({ p: e.p, dir: steer(l.dir, [0, -1, 0], 0.5), R: H * 0.2 * (g.tipSize ?? 1), flex: 0.9, ph: i / n, hang: true, limb: l })
    }
  }

  const sk = G.done()
  // Each flower takes only the room it has: its petals, sampled where they will open, are shrunk clear of the other
  // flowers and of every stem, and a flower with no room stays a bud.
  const petalPts = (h, R) => {
    if (h.fork) return [0.4, 0.7, 1].map(t => mad(h.p, h.f.y, h.L * t))
    // The petals where soapFlower will put them, at their largest, curled and twisted either way.
    const f = safeFrame(h.p, h.dir), out = []
    for (let w = 0; w < opt.whorls; w++) {
      const k = w === 0 ? opt.petals : Math.max(3, opt.petals - 1), tilt = mix(opt.open, opt.open * 0.58, w), L = R * mix(1.05, 0.72, w) * 1.08, W = L * opt.wide * mix(1, 0.82, w) * 1.08
      for (let i = 0; i < k; i++) {
        const a = (i + w * 0.5) / k * TAU, rad = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
        const pf = safeFrame(mad(f.o, rad, R * 0.07), norm(add(mul(f.y, Math.cos(tilt)), mul(rad, Math.sin(tilt)))), f.y)
        const shape = petalShape(L, W, opt.shape, opt.curl * (w ? -0.5 : 1), opt.twist * (i % 2 ? 1 : -1), opt.billow + 0.24, 0)
        for (const v of [0.35, 0.65, 0.9, 1]) for (const u of [0, 0.5, 1]) { const q = shape(u, v); out.push(add(pf.o, add(mul(pf.x, q[0]), add(mul(pf.y, q[1]), mul(pf.z, q[2]))))) }
      }
    }
    if (h.hang) out.push([h.p[0], h.p[1] - R * 1.2, h.p[2]])
    return out
  }
  const gap = H * 0.015, taken = []
  for (const h of [...heads, ...forks.map(f => ({ ...f, p: f.f.o, R: f.L, fork: true }))].sort((a, b) => b.R - a.R)) {
    let R = h.R, pts = null
    for (let k = 0; k < 10; k++, R *= 0.88) {
      pts = petalPts(h, R)
      // Films billow and curl off the line through their wires, so the margin grows with the flower.
      const stems = sk.limbs.filter(l => l !== h.limb), mine = [{ nodes: h.limb.nodes.slice(0, -2) }], pad = gap + R * (h.fork ? 0.15 : 0.12)
      const tips = heads.filter(o => o !== h && !o.fork).map(o => o.p), bud = H * 0.045 // any other tip may end in a bud
      if (pts.every(q => limbGap(q, stems) > pad && limbGap(q, mine) > pad && taken.every(([o, r]) => len(sub(o, q)) > pad + r * 0.12) && tips.every(o => len(sub(o, q)) > pad + bud)) && (!h.hang || h.p[1] - R * 1.3 > H * 0.04)) break
      pts = null
    }
    h.bud = !pts || R < h.R * (h.fork ? 0.9 : 0.45)
    if (!h.bud) { h.R = R; taken.push(...pts.map(q => [q, R])) }
    if (h.fork) forks.find(f => f.f === h.f).skip = h.bud
  }
  const rootPts = groundRoots(ctx, m, sk)
  // Springy dark-iridescent wire stems.
  m.skin(0.18, 0.92, 0.52)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, {
      sides: l.depth ? 6 : 9, dense: 2.5,
      swell: (t, T) => 1 + 0.15 * Math.exp(-(((T * 6) % 1 - 0.5) ** 2) * 90),
      color: (t, T) => mixc(pal.stemAt(clamp(0.1 + T * 0.65)), pal.rim, 0.15 * T),
      glow: (t, T) => [pal.glow, smooth(0.65, 1, T) * 0.22 * ctx.lit],
    })
  }

  // Basal collar of small wire-framed film leaves at the foot.
  // A small glossy corm at the foot: the stems rise out of it and the basal leaves leave it.
  const rc = Math.max(r0 * 3, H * 0.022)
  m.at().bind(0.02, 0)
  turned(m, [0, -rc * 0.3, 0], UP, rc, [[0, 0], [0.75, 0.2], [1, 0.75], [0.9, 1.35], [0.45, 1.85], [0, 2]], {
    sides: ctx.sides(10), section: t => 1 + 0.08 * Math.cos(t * 6),
    paint: v => m.root([0, 0, 0], UP, false).flex(0).skin(0.2, 0.9, 0.5).ink(pal.stemAt(0.08 + v * 0.3), 0.6 + 0.4 * v).glow(pal.glow, v ** 3 * 0.2 * ctx.lit),
  })
  // They overlap at the foot, so they share one pivot there and close and open together, above the root net.
  const nb = rng.int(4, 7), lh = rc * 1.15
  m.bind(0.08, 0)
  holdPivot(m, [0, lh, 0], UP, () => {
    for (let i = 0; i < nb; i++) {
      // Turned to a gap between the stems, or left off if there is none.
      const L = H * rng.range(0.12, 0.22), W = H * rng.range(0.055, 0.09)
      for (let tries = 0; tries < 8; tries++) {
        const a = a0 + (i + rng.range(-0.3, 0.3)) / nb * TAU + tries * 0.9, dir = outDir(a, rng.range(0.65, 1.15)), base = [Math.cos(a) * rc * 0.5, lh, Math.sin(a) * rc * 0.5]
        const side = norm(cross(dir, UP)), clear = [0.15, 0.35, 0.6, 0.85, 1.05].every(t => [-0.5, 0, 0.5].every(x => limbGap(add(mad(base, dir, L * t), mul(side, x * W)), sk.limbs) > H * 0.02))
          && [0.2, 0.45, 0.7, 1].every(t => rootPts.every(q => len(sub(q, mad(base, dir, L * t))) > W * 0.6 + H * 0.02))
        if (!clear) continue
        soapPetal(ctx, m, safeFrame(base, dir, UP), L, W, {
          shape: 'lance', curl: 0.45, twist: 0.15, billow: 0.35, wireR: 0.026, phase: a / TAU, seed: i * 2.3, rainbow,
        })
        break
      }
    }
  })
  for (const fk of forks) {
    if (fk.skip) continue
    m.bind(0.45, fk.ph)
    soapPetal(ctx, m, fk.f, fk.L, fk.L * 0.65, { shape: 'loop', curl: 0.2, twist: 0.2, billow: 0.5, wireR: 0.022, phase: fk.ph, seed: fk.ph * 17, rainbow })
  }
  for (const h of heads) {
    const hf = safeFrame(h.p, h.dir)
    // Under a nodding bell a freshly blown bubble hangs by its crown from a fine thread, part of the flower.
    const drop = !h.hang || h.p[1] < H * 0.3 ? null : () => {
      const br = h.R * 0.24, top = [h.p[0], h.p[1] - Math.min(h.p[1] - H * 0.14 - br * 2, h.R * 0.75), h.p[2]], bp = [top[0], top[1] - br * 0.9, top[2]], dropL = h.p[1] - top[1]
      tube(m, [h.p, lerp(h.p, top, 0.5), top], {
        keepRoot: true, sides: 4, cap: 'round', radius: () => H * 0.002,
        paint: t => m.flex(dropL * 0.2, t * 0.5, h.ph).skin(0.6, 1, 0.8).ink(pal.thread).glow(pal.glow, 0.35 * ctx.lit),
      })
      bubble(ctx, m, bp, br, [0, -1, 0], { tone: 0.7, soft: 0.94, pearl: 1, dent: 0.1, seed: h.ph * 29, glow: 0.2, core: 'yolk', phase: h.ph, sway: dropL * 0.2 / br, spec: rainbow })
    }
    if (h.bud) { soapBud(ctx, m, hf, Math.max(h.limb.nodes[h.limb.nodes.length - 1].r * 2.4, H * 0.012), rainbow, h.flex, h.ph); continue }
    soapHead(ctx, m, hf, h.R, opt, rainbow, h.flex, h.ph, drop)
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 5. OPALFERNS — fronds of opal, iridescent from every side, rolling light
// ---------------------------------------------------------------------------

/** One curving opal fern frond with glossy dark rachis and paired play-of-color opal pinnae. */
function opalFrond(ctx, m, base, dir, L, W, {
  arch = 0.8, pairs = 12, lobes = 4, seed = 0, phase = 0, flex0 = 0.05, rainbow, palmate = false,
}) {
  const { rng, pal, height: H } = ctx, N = ctx.k(18, 8), black = ctx.once('opal-body', r => r.chance(0.45))
  const hl = Math.hypot(dir[0], dir[2]), out = hl > 1e-4 ? [dir[0] / hl, 0, dir[2] / hl] : [1, 0, 0], side = [-out[2], 0, out[0]], pts = []
  let p = base, d = norm(dir)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    p = mad(p, d, L / N)
    const bend = (0.35 + arch * 1.45 * (0.35 + 1.3 * t)) / N
    d = norm(rotate(d, side, -bend))
    if (p[1] < H * 0.03) p = [p[0], H * 0.03 + (H * 0.03 - p[1]) * 0.1, p[2]]
  }
  const clean = cleanPath(pts)
  // Dark lacquered rachis with a narrow rolling light-vein along its back.
  m.at().root(base, UP, true).bind(flex0, phase)
  tube(m, clean, {
    keepRoot: true, sides: ctx.sides(6), cap: 'point',
    radius: t => clamp(L * 0.011 * (1.3 - t * 0.92), H * 0.002, H * 0.025),
    paint: (t, a) => {
      const top = smooth(0.4, 0.95, Math.sin(a))
      m.flex(L * 0.22, t, phase).skin(0.22, 0.94, 0.48)
        .ink(mixc(pal.base, pal.stemAt(0.25 + t * 0.55), 0.4 + 0.6 * t), 0.65 + 0.35 * t)
        .glow(pal.glow, (0.28 + 0.52 * top) * smooth(0.05, 0.95, t) * ctx.lit)
    },
  })

  // Paired iridescent opal pinnae running from base to curling tip.
  const np = Math.max(4, ctx.count(pairs)), nu = ctx.k(5, 3), nv = ctx.k(7, 3)
  for (let i = 0; i < np; i++) {
    const f = mix(palmate ? 0.24 : 0.14, 0.95, i / Math.max(1, np - 1)), s0 = atPath(clean, f)
    const tq = s0.d, rawLat = sub(side, mul(tq, dot(side, tq))), lat0 = len(rawLat) > 1e-4 ? norm(rawLat) : perp(tq), nn = norm(cross(tq, lat0))
    const env = palmate ? Math.sin(Math.PI * clamp((f - 0.15) / 0.85)) ** 0.55 : Math.sin(Math.PI * clamp(f * 0.9 + 0.08)) ** 0.72 * (1.14 - 0.34 * f)
    const pinL = W * env * rng.range(0.92, 1.08), pinW = pinL * (palmate ? 0.36 : 0.32)
    if (pinL < H * 0.012) continue

    for (const sg of [-1, 1]) {
      const sweep = mix(0.45, 1.15, f)
      const pDir = norm(add(mul(lat0, sg), add(mul(tq, sweep), mul(nn, 0.18))))
      const pSide = norm(cross(pDir, nn)), pUp = cross(pSide, pDir)
      m.at().root(base, UP, true).bind(flex0, phase)
      surface(m, nu, nv, (u, v) => {
        const x = (u - 0.5) * 2
        const scall = 1 - 0.18 * Math.abs(Math.sin(v * Math.PI * lobes)) ** 3 * smooth(0.1, 0.9, v)
        const bw = pinW * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94)) ** 0.62 * scall
        const cup = (Math.abs(x) ** 1.6 * bw * 0.32) - v * v * pinL * 0.16
        const pt = add(s0.p, add(mul(pDir, v * pinL), add(mul(pSide, x * bw * 0.5), mul(pUp, cup))))
        return [pt[0], Math.max(H * 0.015, pt[1]), pt[2]]
      }, {
        thin: true,
        paint: (u, v, pp) => {
          const x = Math.abs(u - 0.5) * 2, along = clamp(f * 0.76 + v * 0.24)
          const mid = 1 - smooth(0, 0.16, x), edge = smooth(0.8, 1, x)
          const [c1, , cid] = cells(pp[0] / H * 16 + seed, pp[1] / H * 16, pp[2] / H * 16)
          const fire = smooth(0.44, 0.14, c1)
          const flash = rainbow(cid * 1.9 + along * 1.1 + x * 0.35 + seed * 0.2)
          const vein = Math.abs(Math.sin((v * lobes - x * 0.8) * Math.PI)) ** 14 * (1 - x * 0.4)
          // Milky opal shows its colour through a pale body; black opal burns its flashes out of a dark one.
          const opalBase = black ? mixc(pal.base, [0.015, 0.015, 0.025], 0.55) : mixc(pal.discAt(clamp(0.35 + f * 0.4 + v * 0.25)), pal.rim, 0.42)
          const col = black ? mixc(opalBase, tint(flash, 1.15), 0.18 + fire * 0.8) : mixc(opalBase, flash, 0.48 + fire * 0.46)
          const glow = clamp(black ? fire * 0.5 + vein * 0.25 + edge * 0.18 : mid * 0.3 + vein * 0.3 + edge * 0.3 + fire * 0.2) * ctx.lit
          m.flex(L * 0.24, along, phase).skin(black ? 0.22 : 0.58, 0.98, black ? 0.7 : 0.96)
            .ink(ctx.mark(col, pp, along), 0.72 + 0.28 * v)
            .glow(fire > 0.55 ? pal.glow2 : pal.glow, glow)
        },
      })
    }
  }
}

/** A tight opal fiddlehead crozier coiled at the heart of the fern. */
function opalCrozier(ctx, m, base, a, L, flex0, rainbow) {
  const { pal } = ctx, N = ctx.k(32, 14), out = [Math.cos(a), 0, Math.sin(a)], pts = []
  let p = base, d = norm([out[0] * 0.22, 1, out[2] * 0.22]), side = [-out[2], 0, out[0]]
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    const step = L / N * (1.25 - 0.85 * t)
    p = mad(p, d, step)
    if (t > 0.32) d = norm(rotate(d, side, -(t - 0.32) * 18 / N))
  }
  const clean = cleanPath(pts)
  m.at().root(base, UP, true).bind(flex0, a / TAU)
  tube(m, clean, {
    keepRoot: true, sides: ctx.sides(7), cap: 'round',
    radius: t => L * 0.028 * (1.25 - 0.72 * t) * (1 + 0.14 * Math.sin(t * 32)),
    paint: (t, ang) => {
      const col = mixc(pal.stemAt(0.2 + t * 0.7), rainbow(t * 1.8 + a * 0.3), smooth(0.3, 0.9, t) * 0.75)
      m.flex(L * 0.16, t, a / TAU).skin(0.5, 0.98, 0.92).ink(col, 0.65 + 0.35 * t).glow(t > 0.65 ? pal.glow2 : pal.glow, smooth(0.35, 1, t) * 0.8 * ctx.lit)
    },
  })
}

export function buildOpalfern(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['shuttle', 'cascade', 'tree', 'fan']))
  const rainbow = iridRamp(ctx, 'opal-irid', 150), a0 = rng.range(0, TAU)
  const nFronds = clamp(Math.round(g.arms ?? 10), 5, 16), pairs = clamp(Math.round(g.pairs ?? 13), 7, 19)
  const lobes = ctx.once('lobes', r => r.int(3, 6)), arch = g.arch ?? 0.8

  let crownBase = [0, H * 0.03, 0], flex0 = 0.04

  // Short armored fern-trunk for tree form, or dark scaly rhizome dome for ground rosettes.
  if (kind === 'tree') {
    const th = H * rng.range(0.32, 0.46), tr = H * rng.range(0.045, 0.07)
    const G = new Grower(rng)
    G.limb([0, 0, 0], outDir(a0, rng.range(0.04, 0.18)), th, { r0: tr * 1.15, r1: tr * 0.85, steps: 10, wander: 0.18, flare: 0.7 })
    const sk = G.done()
    m.skin(0.2, 0.75, 0.35)
    limbTube(ctx, m, sk.limbs[0], {
      sides: 12, dense: 3,
      section: (a, t) => 1 + 0.14 * Math.abs(Math.sin(a * 4 + t * 18)),
      color: (t, T) => tint(pal.stemAt(0.08 + T * 0.4), 0.75),
    })
    // The crown sits on the dome that caps the trunk, so where it leaves the trunk is right at its pivot.
    crownBase = mad(sk.tips[0].p, sk.tips[0].dir, sk.tips[0].r * 0.85); flex0 = 0.25
    groundRoots(ctx, m, sk)
  } else groundRoots(ctx, m, foot(H * 0.065)) // out of the rhizome dome, not beside it

  // Everything above the roots is one part pivoting on the crown: when it beats the whole fern draws in and rises,
  // in winter it dies back to its heart, and no frond slides through the next.
  m.at().bind(flex0, 0)
  holdPivot(m, crownBase, UP, () => {
    if (kind !== 'tree') {
      const hr = H * 0.075
      m.at(safeFrame([0, hr * 0.45, 0], UP), hr)
      surface(m, ctx.k(18, 8), ctx.k(10, 5), (u, v) => {
        const a = u * TAU, b = v * Math.PI, k = 1 + 0.12 * Math.sin(a * 7 + v * 8) * Math.sin(b)
        return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * 0.65, Math.sin(a) * Math.sin(b) * k]
      }, {
        loop: true,
        paint: (u, v) => m.flex(0).skin(0.2, 0.65, 0.25).ink(pal.base, 0.6 + 0.4 * v).glow(),
      })
      m.at()
    }
    opalCrown(ctx, m, { kind, crownBase, flex0, rainbow, a0, nFronds, pairs, lobes, arch })
  })
  m.at()
}

function opalCrown(ctx, m, { kind, crownBase, flex0, rainbow, a0, nFronds, pairs, lobes, arch }) {
  const { rng, g, pal, height: H } = ctx
  const frondLen = H * (kind === 'tree' ? 0.68 : 0.92)
  if (kind === 'fan') {
    const nFans = clamp(Math.round(nFronds * 0.45), 3, 6)
    for (let i = 0; i < nFans; i++) {
      const a = a0 + i / nFans * TAU + rng.range(-0.22, 0.22), q = (i + 0.5) / nFans
      const stipeL = H * mix(0.45, 0.26, q * 0.6), top = add(crownBase, mul(outDir(a, 0.25 + q * 0.4), stipeL))
      m.at().bind(flex0, a / TAU)
      tube(m, cleanPath(curve([crownBase, lerp(crownBase, top, 0.55), top], ctx.k(9, 5))), {
        sides: 6, cap: 'round', radius: t => H * 0.008 * (1.2 - 0.5 * t),
        paint: t => m.flex(stipeL * 0.15, t, a / TAU).skin(0.2, 0.92, 0.5).ink(pal.base).glow(pal.glow, t * 0.3 * ctx.lit),
      })
      const fingers = rng.int(3, 5)
      for (let k = 0; k < fingers; k++) {
        const spreadA = a + (k - (fingers - 1) / 2) * 0.46
        opalFrond(ctx, m, top, outDir(spreadA, 0.45 + Math.abs(k - (fingers - 1) / 2) * 0.22),
          frondLen * 0.56 * rng.range(0.85, 1.1), H * 0.14, {
            arch: arch * 0.85, pairs: Math.round(pairs * 0.65), lobes, seed: i * 3.1 + k * 1.7, phase: (a + k * 0.15) / TAU, flex0: flex0 + 0.15, rainbow, palmate: true,
          })
      }
    }
  } else {
    for (let i = 0; i < nFronds; i++) {
      const q = Math.sqrt((i + 0.45) / nFronds)
      const a = kind === 'cascade' ? a0 + (i / Math.max(1, nFronds - 1) - 0.5) * 2.5 + rng.range(-0.14, 0.14) : a0 + i * GOLDEN
      const tilt = kind === 'cascade' ? mix(0.18, 1.08, q) : mix(0.22, 0.92 * g.spread + 0.15, q)
      const L = frondLen * mix(1.06, 0.68, q) * rng.range(0.86, 1.12), W = L * rng.range(0.2, 0.3)
      const start = add(crownBase, [Math.cos(a) * H * 0.025 * q, 0, Math.sin(a) * H * 0.025 * q])
      opalFrond(ctx, m, start, outDir(a, tilt), L, W, {
        arch: arch * mix(0.75, 1.25, q), pairs, lobes, seed: i * 1.93, phase: a / TAU, flex0, rainbow,
      })
    }
  }

  // Coiled glowing opal fiddleheads nested in the center.
  const nc = clamp(Math.round(g.croziers ?? 3), 2, 5)
  for (let i = 0; i < nc; i++) {
    const a = a0 + i * GOLDEN + 0.5
    opalCrozier(ctx, m, crownBase, a, H * rng.range(0.24, 0.42), flex0, rainbow)
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 6. SHELLBUSHES (beetleleaf) — metallic green-violet beetle shells clicking
// ---------------------------------------------------------------------------

/** Metallic green-violet beetle carapace ramp, anchored to the plant's palette. */
function beetlePalette(ctx) {
  return ctx.once('beetle-col', r => {
    const p = ctx.pal, k = ctx.genome.world ? 0.22 : 0.62, dh = ctx.genome.hue ?? 0
    const emerald = tune([0.04, 0.54, 0.32], 0, 1, dh * 0.8 + r.range(-14, 14))
    const teal = tune([0.05, 0.46, 0.56], 0, 1, dh * 0.8 + r.range(-12, 12))
    const violet = tune([0.38, 0.07, 0.64], 0, 1, dh * 0.8 + r.range(-14, 14))
    const deep = mixc(p.base, [0.02, 0.08, 0.09], 0.55)
    return {
      dark: deep,
      green: mixc(p.leafAt(0.55), emerald, k),
      teal: mixc(p.discAt(0.5), teal, k),
      violet: mixc(p.backAt(0.35), violet, k),
      under: mixc(p.throat, p.stemAt(0.45), 0.5),
    }
  })
}

/**
 * A hinged pair of thick domed beetle-shell wing-cases (elytra) with a glowing inner wing between them.
 * Pivots about `p` along `dir` so `beat` (quick squeeze, slow release) and `shy` click the pair shut and open.
 */
function elytronPair(ctx, m, p, dir, upHint, L, open, flex, stemPh, ph, col) {
  const { pal } = ctx, f = safeFrame(p, dir, upHint)
  const W = L * 0.42, arch = W * 0.52, nu = ctx.k(10, 6), nv = ctx.k(8, 5), ribs = 7
  m.at().bind(flex, stemPh)
  holdPivot(m, p, f.y, () => {
    // Scutellum hinge-clasp where the pair joins the twig.
    m.at(f, 1)
    turned(m, [0, -L * 0.04, 0], UP, L * 0.11, [[0, -0.6], [0.85, 0], [1.05, 0.45], [0.7, 1.05], [0, 1.5]], {
      sides: 5,
      paint: v => m.flex(0).skin(0.08, 0.95, 0.85).ink(mixc(col.dark, col.violet, 0.45 + 0.35 * v), 0.7 + 0.3 * v).glow(),
    })

    // Inner glowing soft wing/gland tucked between the shells — exposed when clicked open.
    if (open > 0.14) {
      const iw = W * clamp(open * 0.9, 0.15, 0.75)
      surface(m, 4, ctx.k(6, 3), (u, v) => {
        const x = (u - 0.5) * 2, w = iw * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.7
        return [x * w * 0.55, L * (0.06 + v * 0.78), L * 0.05 * Math.sin(Math.PI * v) + Math.abs(x) * w * 0.25]
      }, {
        thin: true,
        paint: (u, v) => {
          const mid = 1 - smooth(0, 0.25, Math.abs(u - 0.5) * 2)
          m.flex(L * 0.1, v, ph).skin(0.85, 0.75, 0.35)
            .ink(pal.discAt(0.35 + 0.6 * v), 0.9)
            .glow(mid > 0.4 ? pal.glow2 : pal.glow, clamp((0.35 + 0.65 * v) * smooth(0.14, 0.45, open)) * ctx.lit)
        },
      })
    }

    // Left and right closed, vaulted, striated metallic beetle wing-cases.
    for (const sg of [-1, 1]) {
      const ang = sg * (0.08 + open * 0.68), ca = Math.cos(ang), sa = Math.sin(ang)
      const tiltOut = -sg * (0.1 + open * 0.36), ct = Math.cos(tiltOut), st = Math.sin(tiltOut)
      surface(m, nu, nv, (u, v) => {
        const a = u * TAU, sa0 = Math.sin(a), ca0 = Math.cos(a)
        const env = Math.sin(Math.PI * clamp(v)) ** 0.54 * (1.12 - 0.34 * v)
        const hw = W * 0.5 * env, dome = arch * env * (sa0 >= 0 ? Math.pow(sa0, 0.72) : sa0 * 0.22)
        const stria = sa0 > 0 ? 1 + 0.045 * Math.cos(ca0 * ribs * Math.PI) * sa0 : 1
        // Shift shell so its inner suture meets the hinge line when closed.
        const lx = (ca0 * hw + sg * hw * 0.92) * stria, ly = v * L, lz = dome * stria + L * 0.04 * Math.sin(Math.PI * v)
        // Swing open around hinge and lift slightly like scarab elytra parting over the inner wing.
        const rx = lx * ca + ly * sa, ry = -lx * sa + ly * ca
        const wx = rx * ct + lz * st, wz = -rx * st + lz * ct
        return [wx, ry, wz]
      }, {
        loop: true,
        paint: (u, v) => {
          const a = u * TAU, top = Math.sin(a) > 0, ca0 = Math.cos(a)
          const groove = top ? Math.abs(Math.sin(ca0 * ribs * Math.PI)) ** 6 : 0
          const sweep = clamp(0.5 + 0.5 * (ca0 * sg * 0.6 + (v - 0.45) * 1.1))
          const cTop = mixc(mixc(col.violet, col.green, smooth(0.15, 0.72, sweep)), col.teal, smooth(0.65, 1, sweep))
          const c = top ? tint(cTop, 0.85 + 0.18 * (1 - groove)) : col.under
          const seamGlow = !top || Math.abs(ca0 + sg) < 0.28 ? smooth(0.25, 0.9, v) * smooth(0.25, 0.7, open) * 0.22 : 0
          m.flex(L * 0.12, v, ph).skin(top ? 0.06 : 0.22, top ? 1 : 0.7, top ? 1 : 0.35)
            .ink(c, top ? 0.78 + 0.22 * v : 0.55)
            .glow(pal.glow, seamGlow * ctx.lit)
        },
      })
    }
    m.at()
  }, 1)
}

export function buildBeetleleaf(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['dome', 'tiered', 'fountain', 'gnarl']))
  const col = beetlePalette(ctx), G = new Grower(rng), r0 = clamp(H * g.girth, H * 0.01, H * 0.04)
  const a0 = rng.range(0, TAU), arms = clamp(Math.round(g.arms ?? 6), 4, 10)
  const leafL = H * clamp(g.leafSize ?? 0.13, 0.08, 0.22), baseOpen = clamp(g.openness ?? 0.55, 0.15, 0.95)

  if (kind === 'dome') {
    const grow = (p, d, L, rad, level, from) => {
      const last = level >= Math.min(2, Math.round(g.tiers ?? 2))
      const b = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: rad, r1: rad * (last ? 0.45 : 0.7), steps: 6, wander: 0.48, rise: 0.18, depth: level, from, flare: level ? 0 : 0.65, tip: last })
      if (last) return
      const e = b.nodes[b.nodes.length - 1], n = rng.int(2, 3)
      for (let i = 0; i < n; i++) {
        const az = a0 + i / n * TAU + rng.range(-0.35, 0.35), x = perp(b.dir), s = add(mul(x, Math.cos(az)), mul(cross(b.dir, x), Math.sin(az)))
        grow(e.p, norm(add(b.dir, mul(s, mix(0.55, 1.15, g.spread)))), L * 0.72, rad * 0.68, level + 1, e)
      }
    }
    for (let i = 0; i < Math.max(3, Math.round(arms * 0.7)); i++) {
      const a = a0 + i / Math.max(3, Math.round(arms * 0.7)) * TAU + rng.range(-0.25, 0.25)
      grow([Math.cos(a) * r0, 0, Math.sin(a) * r0], outDir(a, mix(0.35, 0.85, g.spread)), H * 0.34, r0, 0)
    }
  } else if (kind === 'tiered') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.12), H * 0.88, { r0: r0 * 1.25, r1: r0 * 0.28, steps: 14, wander: 0.28, flare: 0.9 })
    const tiers = rng.int(3, 4)
    for (let t = 0; t < tiers; t++) {
      const f = G.at(trunk, mix(0.32, 0.92, t / (tiers - 1))), n = Math.max(3, Math.round(arms * mix(0.85, 0.5, t / tiers)))
      for (let i = 0; i < n; i++) {
        const a = a0 + t * 0.9 + i / n * TAU + rng.range(-0.2, 0.2)
        G.limb(f.p, outDir(a, 1.15), H * mix(0.45, 0.22, t / tiers) * mix(0.7, 1.15, g.spread), { r0: f.r * 0.65, r1: r0 * 0.24, steps: 7, wander: 0.26, rise: 0.15, depth: 1, from: f })
      }
    }
  } else if (kind === 'fountain') {
    for (let i = 0; i < arms; i++) {
      const a = a0 + i / arms * TAU + rng.range(-0.2, 0.2), side = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * rng.range(0.72, 1.05)
      G.limb([Math.cos(a) * r0 * 1.5, 0, Math.sin(a) * r0 * 1.5], outDir(a, 0.1 + g.spread * 0.3), L, { r0: r0 * 0.85, r1: r0 * 0.3, steps: 13, wander: 0.22, bend: [side, -0.85], flare: 0.5 })
    }
  } else {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.38), H * 0.46, { r0: r0 * 1.4, r1: r0 * 0.72, steps: 10, wander: 0.72, flare: 1.1, tip: false })
    const e0 = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < Math.max(3, Math.round(arms * 0.75)); i++) {
      const a = a0 + i * GOLDEN, b = G.limb(e0.p, outDir(a, rng.range(0.45, 1.1)), H * rng.range(0.32, 0.56), { r0: e0.r * 0.78, r1: r0 * 0.28, steps: 8, wander: 0.65, rise: 0.2, depth: 1, from: e0 })
      const q = G.at(b, 0.58)
      G.limb(q.p, outDir(a + rng.sign() * 0.9, rng.range(0.4, 0.9)), H * 0.24, { r0: q.r * 0.75, r1: r0 * 0.22, steps: 6, wander: 0.5, depth: 2, from: q })
    }
  }

  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.08 && q.t > 0.2) q.p = [q.p[0], H * 0.08, q.p[2]]
  const rootPts = groundRoots(ctx, m, sk)

  // Jointed chitinous branches with raised insect-leg knuckles.
  m.skin(0.1, 0.85, 0.42)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, {
      sides: l.depth ? 7 : 11, dense: 2.5,
      swell: (t, T) => 1 + 0.24 * Math.exp(-(((T * 9) % 1 - 0.5) ** 2) * 75),
      color: (t, T) => mixc(col.dark, col.violet, 0.25 * T),
    })
  }

  // Hinged shell pairs along every branch and in rosettes at the tips. Each one beats about its own hinge, so it is only
  // placed where its opened wings keep clear of every other pair and of every branch but its own twig.
  const maxPairs = ctx.count(68), nodes = []
  for (const l of sk.limbs) {
    const start = l.depth === 0 && kind === 'tiered' ? Math.floor(l.nodes.length * 0.35) : 2
    for (let i = start; i < l.nodes.length; i++) {
      const q = l.nodes[i], prev = l.nodes[Math.max(0, i - 1)]
      if (q.p[1] < H * 0.1) continue
      const d0 = sub(q.p, prev.p)
      nodes.push({ p: q.p, dir: len(d0) > 1e-5 ? norm(d0) : UP, r: q.r, flex: q.flex, phase: q.phase, t: q.t, tip: i === l.nodes.length - 1, limb: l })
    }
  }
  const gap = H * 0.012, cell = leafL * 1.2, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
  const put = ([q, r]) => { const k = key(...q); (grid.get(k) ?? grid.set(k, []).get(k)).push([q, r]) }
  const clearOf = (q, w) => { const [x, y, z] = q.map(v => Math.floor(v / cell)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const [o, r] of grid.get(`${x + i},${y + j},${z + k}`) ?? []) if (len(sub(o, q)) <= r + w + gap) return false; return true }
  const segs = sk.limbs.flatMap(l => l.nodes.slice(1).map((b, k) => ({ l, a: l.nodes[k].p, b: b.p, r: Math.max(b.r, l.nodes[k].r) })))
  const segGap = (q, list) => { let d = 1e9; for (const g of list) d = Math.min(d, segDist(q, g.a, g.b) - g.r); return d }
  const rootTop = rootPts.reduce((t, q) => Math.max(t, q[1]), -1)
  const wings = (p, out, L, open) => {
    const f = safeFrame(p, out, UP), W = L * 0.42, pts = []
    for (const sg of [-1, 1]) {
      const ang = sg * (0.08 + open * 0.68), ca = Math.cos(ang), sa = Math.sin(ang), tl = -sg * (0.1 + open * 0.36)
      for (const v of [0.3, 0.6, 0.85, 1]) for (const e of [0.92, 1.85]) {
        const env = Math.sin(Math.PI * Math.min(v, 0.97)) ** 0.54, lx = sg * W * 0.5 * e * env, ly = v * L, rx = lx * ca + ly * sa, ry = -lx * sa + ly * ca
        pts.push([add(add(p, mul(f.x, rx * Math.cos(tl))), add(mul(f.y, ry), mul(f.z, -rx * Math.sin(tl) + W * 0.2 * env))), W * (0.15 + 0.62 * env)])
      }
    }
    return pts
  }
  // Tips first, then every node round the twig; where a full shell has no room a smaller one may.
  let made = 0
  const order = [...nodes.keys()].sort((i, j) => (nodes[j].tip - nodes[i].tip) || (i - j))
  for (const idx of order) {
    if (made >= maxPairs) break
    const nd = nodes[idx], k = nd.tip ? 3 : 4, close = segs.filter(g => segDist(nd.p, g.a, g.b) - g.r < leafL * 1.6 + gap)
    const near = close.filter(g => g.l !== nd.limb), mine = close.filter(g => g.l === nd.limb)
    for (let j = 0; j < k; j++) {
      const a = idx * GOLDEN + j * (TAU / k), side = perp(nd.dir), s2 = cross(nd.dir, side)
      const rad = add(mul(side, Math.cos(a)), mul(s2, Math.sin(a)))
      const out = norm(add(mul(rad, nd.tip ? 0.75 : 1), add(mul(nd.dir, nd.tip ? 0.5 : 0.3), [0, 0.22, 0])))
      const open = clamp(baseOpen + rng.range(-0.42, 0.35) - (nd.tip ? 0.18 : 0), 0.04, 0.95), p = mad(nd.p, rad, nd.r * 0.85)
      for (const shrink of [1, 0.75, 0.55]) {
        const sz = leafL * mix(1.08, 0.68, nd.t * 0.6) * rng.range(0.82, 1.18) * shrink, pts = wings(p, out, sz, open)
        const ok = pts.every(([q, w]) => clearOf(q, w) && segGap(q, near) > w + gap && (len(sub(q, p)) < sz * 0.5 || segGap(q, mine) > w + gap) && (q[1] - w - gap * 2 > rootTop || rootPts.every(o => len(sub(o, q)) > w + gap * 2)))
        if (!ok) continue
        pts.forEach(put)
        elytronPair(ctx, m, p, out, UP, sz, open, nd.flex, nd.phase, (a % TAU + TAU) % TAU / TAU, col)
        made++
        break
      }
    }
  }
  m.at()
}
