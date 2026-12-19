// Families of team scrub: meadow grasses and thicket shrubs.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, rotate, steer, sub, TAU } from '../core/math.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import {
  antlerSkeleton, archBlade, combFlag, cupFloret, domeCushion, foot, fountainCane, glassBubble,
  lod, mound, peltCoat, pencilTree, quillHide, ribbonStem, sheath, silkyPlume, springStem, stemTube, swordFan, velvetAntlers,
} from '../parts/scrub.js'

const safeNorm = (v, fb = [0, 1, 0]) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-6 ? [v[0] / l, v[1] / l, v[2] / l] : fb }

// --- GRASSES (habitat: meadow) ---

defineFamily({
  id: 'featherreed', poster: 103, name: 'Featherreeds', habitat: 'meadow', echo: 'pampas grass',
  about: 'A fountain of fine arching blades, and out of its heart tall canes bearing great silky plumes that comb in the wind, every hair lit at its end.',
  height: [0.8, 3.8], skins: { plain: 4, banded: 1, mottled: 1 }, roots: { none: 1 },
  nouns: ['plume', 'reed', 'silk', 'tassel', 'pampas'],
  genes: {
    arms: [4, 11, 7, 'Plumes', 'shape'], blades: [26, 62, 42, 'Blades', 'shape'], spread: [0.25, 0.9],
    plume: [0.34, 0.56, 0.46, 'Plume length', 'tips'], hairs: [110, 210, 160, 'Plume silk', 'tips'],
    wind: [0.15, 0.85, 0.45, 'Wind comb', 'shape'],
    wave: [0.45, 0.95], run: [0.4, 0.9], signal: [0.25, 0.7], restless: [0.15, 0.5], breath: [0, 0.2], tempo: [0.15, 0.35],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['fountain', 'swept', 'tiered', 'crown']))
    const windA = rng.range(0, TAU), windDir = [Math.cos(windA), 0, Math.sin(windA)]
    const footR = H * mix(0.06, 0.12, g.spread)
    mound(ctx, m, footR * 1.4, footR * 1.4, footR * 0.45, rng.range(0, 60), { topTone: 0.14 })

    // Fountain of fine keeled arching blades framing the lower half.
    const nBlades = lod(ctx, Math.round(g.blades), 14, 0.44)
    for (let i = 0; i < nBlades; i++) {
      const q = Math.sqrt((i + 0.4) / nBlades), a = i * GOLDEN + rng.range(-0.12, 0.12)
      const base = [Math.cos(a) * q * footR, 0, Math.sin(a) * q * footR]
      const L = H * mix(0.68, 0.36, q) * rng.range(0.82, 1.15)
      const W = H * rng.range(0.011, 0.021) * mix(1.1, 0.75, q)
      archBlade(ctx, m, base, a, L, W, {
        pitch: mix(0.14, 0.82, q * g.spread), arch: mix(1.1, 2.2, q) * rng.range(0.85, 1.15),
        twist: rng.range(-0.4, 0.4), edgeGlow: 0.18, tipGlow: 0.28, ph: a / TAU,
        wind: kind === 'swept' ? windDir : null, nv: 9,
      })
    }

    // Tall sheathed culms bearing billowing silky plumes.
    const nPlumes = lod(ctx, Math.round(g.arms), 3, 0.48)
    for (let i = 0; i < nPlumes; i++) {
      const q = nPlumes > 1 ? Math.sqrt((i + 0.35) / nPlumes) : 0, a = i * GOLDEN + 0.7
      const base = [Math.cos(a) * q * footR * 0.65, 0, Math.sin(a) * q * footR * 0.65]
      const L = H * (kind === 'tiered' ? mix(1.06, 0.66, i / Math.max(1, nPlumes - 1)) : mix(1.04, 0.78, q)) * rng.range(0.9, 1.08)
      const arch = kind === 'crown' ? rng.range(1.1, 1.7) : kind === 'swept' ? rng.range(0.55, 1.0) : mix(0.32, 1.05, q * g.spread)
      silkyPlume(ctx, m, base, a, L, {
        arch, windDir, windPull: kind === 'swept' ? mix(0.65, 1.15, g.wind) : g.wind * 0.55,
        plumeFrac: g.plume * rng.range(0.88, 1.12), hairs: Math.round(g.hairs),
        plumeW: mix(0.13, 0.21, g.spread) * (kind === 'crown' ? 1.15 : 1), ph: i / nPlumes,
      })
    }
    m.at()
  },
})

defineFamily({
  id: 'bladefan', poster: 105, name: 'Bladefans', habitat: 'meadow', echo: 'irises and flax',
  about: 'Flat fans of sword leaves folded at the base like a hand of cards. Edges and midribs run with light, and the outer blades split or scroll at the tip.',
  height: [0.35, 2.4], skins: { plain: 3, banded: 2, marbled: 2 }, roots: { none: 1 },
  nouns: ['fan', 'sword', 'flag', 'iris', 'blade'],
  genes: {
    arms: [3, 7, 5, 'Fans', 'shape'], blades: [5, 11, 7, 'Leaves per fan', 'shape'],
    girth: [0.055, 0.11, 0.08, 'Blade width', 'shape'], spread: [0.4, 0.95],
    split: [0.15, 0.75, 0.4, 'Split tips', 'shape'], curl: [0.2, 1.1],
    run: [0.5, 1], veins: [0.4, 0.9], signal: [0.2, 0.6], sharp: [0.5, 0.9], breath: [0.05, 0.25], shy: [0.1, 0.5],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['rosette', 'rank', 'splay', 'twisted']))
    const nFans = lod(ctx, Math.round(g.arms), 2, 0.55)
    const clumpR = H * mix(0.08, 0.18, g.spread), a0 = rng.range(0, TAU)
    mound(ctx, m, clumpR * 1.45, clumpR * (kind === 'rank' ? 0.85 : 1.35), H * 0.06, rng.range(0, 60), { topTone: 0.18 })

    for (let i = 0; i < nFans; i++) {
      const f = nFans > 1 ? i / (nFans - 1) - 0.5 : 0
      let base, yaw, tilt
      if (kind === 'rank') {
        const ax = [Math.cos(a0), 0, Math.sin(a0)], az = [-ax[2], 0, ax[0]]
        base = add(mul(az, f * clumpR * 2.1), mul(ax, rng.range(-0.2, 0.2) * clumpR))
        yaw = a0 + rng.range(-0.22, 0.22)
        tilt = f * 0.24 + rng.range(-0.08, 0.08)
      } else {
        const a = a0 + (i / nFans) * TAU + rng.range(-0.2, 0.2)
        const rad = i === 0 && nFans > 3 ? clumpR * 0.18 : clumpR * rng.range(0.55, 1.0)
        base = [Math.cos(a) * rad, 0, Math.sin(a) * rad]
        yaw = a + Math.PI * 0.5 + rng.range(-0.32, 0.32)
        tilt = kind === 'splay' ? rng.range(0.14, 0.36) * (i === 0 ? 0.2 : 1) : rng.range(-0.14, 0.22)
      }
      const scale = H * (i === 0 ? 1.0 : rng.range(0.74, 0.98))
      swordFan(ctx, m, base, yaw, tilt, scale, {
        blades: Math.round(g.blades), width: g.girth * (kind === 'twisted' ? 0.82 : 1),
        fanSpread: mix(0.42, 0.96, g.spread) * (kind === 'splay' ? 1.15 : 1),
        splitChance: kind === 'twisted' ? clamp(g.split * 1.35) : g.split,
        curlAmt: kind === 'twisted' ? g.curl * 1.35 : g.curl,
        bud: i < 2 && rng.chance(0.62), ph: i / nFans,
      })
    }
    m.at()
  },
})

defineFamily({
  id: 'bubblegrass', poster: 108, name: 'Bubblegrasses', habitat: 'meadow', echo: 'quaking grass',
  about: 'Hair-thin stems hung with trembling clear bubbles, each holding a lit seed inside. They quiver in the smallest draught and wink out of step.',
  height: [0.25, 2.2], skins: { plain: 4, spotted: 1 }, roots: { none: 1 },
  nouns: ['quaker', 'dew', 'bubble', 'lantern', 'shiver'],
  genes: {
    arms: [5, 13, 8, 'Stems', 'shape'], bubbles: [18, 48, 30, 'Bubbles', 'tips'],
    girth: [0.032, 0.068, 0.048, 'Bubble size', 'tips'], spread: [0.3, 0.95], droop: [0.2, 0.85],
    spark: [0.75, 1], restless: [0.35, 0.9], signal: [0.35, 0.9], beat: [0.15, 0.5], tempo: [0.3, 0.7], run: [0, 0.2],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['panicle', 'chandelier', 'cloud', 'droop']))
    const ribs = ctx.once('ribs', r => r.int(6, 11)), footR = H * 0.08
    mound(ctx, m, footR * 1.35, footR * 1.35, footR * 0.45, rng.range(0, 60), { topTone: 0.18 })

    // Delicate fine blades framing the base.
    const nBlades = lod(ctx, 26, 10, 0.42)
    for (let i = 0; i < nBlades; i++) {
      const q = Math.sqrt((i + 0.3) / nBlades), a = i * GOLDEN
      archBlade(ctx, m, [Math.cos(a) * q * footR, 0, Math.sin(a) * q * footR], a, H * mix(0.46, 0.24, q) * rng.range(0.8, 1.15), H * rng.range(0.008, 0.015), {
        pitch: mix(0.22, 0.88, q * g.spread), arch: mix(1.0, 1.9, q), tipGlow: 0.32, ph: a / TAU, nv: 7,
      })
    }

    // Hair-thin curving stems and side capillary panicles.
    const nStems = lod(ctx, Math.round(g.arms), 4, 0.48)
    const anchors = []
    for (let i = 0; i < nStems; i++) {
      const q = Math.sqrt((i + 0.35) / nStems), a = i * GOLDEN + rng.range(-0.18, 0.18)
      const base = [Math.cos(a) * q * footR * 0.7, 0, Math.sin(a) * q * footR * 0.7]
      const out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
      const L = H * (kind === 'cloud' ? rng.range(0.55, 1.02) : mix(1.04, 0.68, q) * rng.range(0.88, 1.08))
      const arch = kind === 'droop' ? mix(1.4, 2.2, g.droop) : kind === 'chandelier' ? mix(1.1, 1.8, g.droop) : mix(0.55, 1.35, g.droop)
      const N = ctx.k(14, 7), pts = []; let p = base, d = norm([out[0] * mix(0.12, 0.45, q * g.spread), 1, out[2] * mix(0.12, 0.45, q * g.spread)])
      for (let j = 0; j <= N; j++) {
        const t = j / N
        pts.push(p)
        p = mad(p, d, L / N)
        if (p[1] < 0.3 * H && j > 2) { p = [p[0], 0.3 * H, p[2]]; d = safeNorm([d[0], 0.14, d[2]], out) }
        d = rotate(d, side, -(arch * (0.35 + 1.15 * t)) / N)
        d = safeNorm(add(d, mul(rng.dir(), 0.07 / N)), out)
      }
      const r0 = Math.max(H * 0.0028, L * 0.005), ph = i / nStems
      sheath(ctx, m, base, [0, 1, 0], r0 * 1.6, L * 0.1, ph)
      stemTube(m, pts, {
        sides: ctx.sides(5), cap: 'point', radius: t => r0 * (1.2 - 0.75 * t ** 0.8),
        paint: (t, ang, pt) => m.bind(t * 0.92, ph).flex(0).skin(0.45, 0.55).ink(pal.stemAt(clamp(0.15 + t * 0.85)), ctx.ground(pt)).glow(pal.glow, t * 0.2 * ctx.lit),
      })
      m.held = false

      // Fine capillary side twigs for airy panicle & cloud forms.
      const twigs = kind === 'panicle' || kind === 'cloud' ? rng.int(1, 2) : kind === 'chandelier' ? 1 : 0
      for (let k = 0; k < twigs; k++) {
        const t = rng.range(0.45, 0.82), idx = Math.min(N, Math.round(t * N)), p0 = pts[idx]
        const ta = a + rng.sign() * rng.range(0.6, 1.6), td = norm([Math.cos(ta) * 0.85, rng.range(0.2, 0.6), Math.sin(ta) * 0.85])
        const tL = L * rng.range(0.16, 0.28), pMid = mad(p0, td, tL * 0.55), pEnd = [pMid[0] + td[0] * tL * 0.45, Math.max(0.32 * H, pMid[1] - tL * 0.1), pMid[2] + td[2] * tL * 0.45]
        stemTube(m, [p0, pMid, pEnd], {
          sides: 4, cap: 'point', radius: u => r0 * 0.55 * (1 - u * 0.5),
          paint: u => m.bind(clamp(t * 0.92 + u * 0.08), ph).flex(0).skin(0.5, 0.5).ink(pal.threadAt(0.2 + u * 0.6)).glow(pal.glow, 0.2 * ctx.lit),
        })
        m.held = false
        anchors.push({ p: pEnd, flex: clamp(t * 0.92 + 0.08), stemPh: ph, size: 0.92 })
      }
      // Hang points along the upper arching culm.
      const stops = kind === 'chandelier' ? [0.55, 0.7, 0.84, 0.98] : kind === 'droop' ? [0.65, 0.82, 0.98] : [0.72, 0.96]
      for (const st of stops) {
        const idx = Math.min(N, Math.round(st * N))
        anchors.push({ p: pts[idx], flex: st * 0.92, stemPh: ph, size: mix(1.12, 0.78, (st - 0.5) * 2) })
      }
    }

    const totalB = lod(ctx, Math.round(g.bubbles), 10, 0.42)
    for (let i = 0; i < totalB; i++) {
      const a = anchors[i % anchors.length]
      const jitter = i >= anchors.length ? mul(rng.dir(), H * 0.03) : [0, 0, 0]
      const pt = [a.p[0] + jitter[0], Math.max(0.3 * H, a.p[1] + Math.abs(jitter[1]) * 0.4), a.p[2] + jitter[2]]
      const R = H * g.girth * a.size * rng.range(0.7, 1.25) * (kind === 'droop' ? 1.2 : 1)
      const hang = H * rng.range(0.06, 0.16) * (kind === 'chandelier' ? 1.25 : 1)
      // Distinct golden-ratio phase per bubble so every seed winks out of step.
      const winkPh = ((i * GOLDEN) / TAU) % 1
      glassBubble(ctx, m, pt, a.flex, a.stemPh, hang, R, winkPh, { ribs, twin: kind === 'droop' && rng.chance(0.45) })
    }
    m.at()
  },
})

defineFamily({
  id: 'corkrush', poster: 109, name: 'Corkrushes', habitat: 'meadow', echo: 'corkscrew rush',
  about: 'A wild clump of stems wound into springs, some tight as watch coils and others pulled loose, with electric pulses climbing every spiral.',
  height: [0.25, 2.2], skins: { plain: 3, banded: 2, spotted: 1 }, roots: { none: 1 },
  nouns: ['coil', 'rush', 'spring', 'twist', 'helix'],
  genes: {
    arms: [14, 34, 24, 'Coils', 'shape'], girth: [0.009, 0.02, 0.014, 'Stem width', 'shape'],
    tight: [0.2, 1, 0.6, 'Tightness', 'shape'], spread: [0.2, 0.95], curl: [0.4, 1.4],
    run: [0.7, 1], dots: [0.3, 0.8], signal: [0.4, 1.1], train: [2.5, 6], sharp: [0.55, 0.95], breath: [0.25, 0.7], restless: [0.1, 0.4],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['tussock', 'medusa', 'spire', 'sprawl']))
    const footR = H * mix(0.07, 0.15, g.spread)
    mound(ctx, m, footR * 1.35, footR * 1.35, footR * 0.42, rng.range(0, 60), { topTone: 0.15 })

    const n = lod(ctx, Math.round(g.arms), 9, 0.45)
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.35) / n), a = i * GOLDEN + rng.range(-0.14, 0.14)
      const base = [Math.cos(a) * q * footR, 0, Math.sin(a) * q * footR]
      const tightOne = rng.chance(g.tight)
      const sizeMix = rng.range(0.36, 1.05) * mix(1.06, 0.72, q)
      const L = H * sizeMix
      const tilt = kind === 'spire' ? q * 0.25 : kind === 'sprawl' ? mix(0.35, 1.15, q) : kind === 'medusa' ? (q < 0.45 ? 0.18 : mix(0.5, 1.05, q)) : q * mix(0.28, 0.92, g.spread)
      const dir = norm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)])
      const turns = tightOne ? rng.range(2.8, 5.2) * (0.65 + g.curl * 0.35) : rng.range(1.1, 2.5) * (0.6 + g.curl * 0.35)
      const coilR = L * (tightOne ? rng.range(0.045, 0.085) : rng.range(0.08, 0.16)) * (0.65 + g.spread * 0.45)
      const arch = kind === 'sprawl' ? rng.range(0.55, 1.15) : kind === 'spire' ? rng.range(-0.1, 0.22) : rng.range(0.12, 0.62)
      springStem(ctx, m, base, dir, L, {
        r0: H * g.girth * mix(0.6, 1.25, sizeMix), coilR, turns: clamp(turns, 1.1, 5.4),
        tighten: rng.range(-0.6, 0.85), arch, ph: i / n, hand: rng.sign(),
      })
    }
    m.at()
  },
})

defineFamily({
  id: 'pelt', poster: 112, name: 'Pelts', habitat: 'meadow', echo: 'turf; nothing: an animal’s coat, rooted',
  about: 'A sculpted hummock dressed like a beast’s hide: dense velvet underfur and longer silky guard hairs arranged in crisp partings, whorls and a crown, two-tone striped or rosetted along the whorls, rippling with sweeping waves of stroking light.',
  height: [0.15, 0.75], skins: { plain: 4, mottled: 1 }, roots: { none: 1 },
  nouns: ['pelt', 'coat', 'hide', 'turf', 'fleece'],
  genes: {
    blades: [2800, 4800, 3800, 'Fur density', 'cover'], spread: [0.25, 1],
    mound: [0.35, 0.95, 0.65, 'Hummock', 'shape'], scale: [0.75, 1.55, 1.1, 'Pattern scale', 'cover'],
    swirl: [0.55, 1.4, 0.95, 'Whorl swirl', 'shape'],
    wave: [0.82, 1], ring: [0.88, 1], signal: [0.42, 0.78], run: [0, 0.08], restless: [0.05, 0.22], shy: [0.35, 0.85],
  },
  build(ctx, m) {
    const { g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['whorls', 'parting', 'drift', 'tufted']))
    const coat = ctx.once('coat', r => r.pick(['stripes', 'rosettes', 'dapple', 'chevron']))
    const patchR = H * mix(0.88, 1.48, g.spread), patchH = H * mix(0.56, 0.94, g.mound)
    peltCoat(ctx, m, patchR, patchH, { kind, coat, blades: Math.round(g.blades), coatScale: g.scale, swirl: g.swirl })
    m.at()
  },
})

defineFamily({
  id: 'combgrass', poster: 114, name: 'Combgrasses', habitat: 'meadow', echo: 'grama grass and wheat',
  about: 'Slender jointed stems bearing one-sided combs of lit teeth held out like flags, all turned the exact same way as if listening for one wind.',
  height: [0.3, 2.5], skins: { plain: 3, banded: 2 }, roots: { none: 1 },
  nouns: ['comb', 'flag', 'rake', 'grama', 'vane'],
  genes: {
    arms: [6, 15, 10, 'Stems', 'shape'], combs: [1, 3, 2, 'Combs per stem', 'tips'],
    teeth: [12, 24, 17, 'Teeth per comb', 'tips'], spread: [0.2, 0.85], curl: [0.2, 1.1],
    wave: [0.5, 1], ring: [0.4, 0.9], run: [0.4, 0.8], signal: [0.3, 0.8], train: [2, 5], restless: [0.1, 0.35],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['banner', 'ladder', 'sickle', 'tuft']))
    const upTeeth = ctx.once('side', r => r.chance(0.32))
    const windA = rng.range(0, TAU), windDir = [Math.cos(windA), 0, Math.sin(windA)]
    const footR = H * 0.09
    mound(ctx, m, footR * 1.3, footR * 1.3, footR * 0.4, rng.range(0, 60), { topTone: 0.16 })

    // Narrow arching basal blades.
    const nBlades = lod(ctx, 22, 8, 0.42)
    for (let i = 0; i < nBlades; i++) {
      const q = Math.sqrt((i + 0.3) / nBlades), a = i * GOLDEN
      archBlade(ctx, m, [Math.cos(a) * q * footR, 0, Math.sin(a) * q * footR], a, H * mix(0.45, 0.24, q) * rng.range(0.8, 1.15), H * rng.range(0.01, 0.018), {
        pitch: mix(0.18, 0.78, q * g.spread), arch: mix(1.0, 1.85, q), edgeGlow: 0.22, ph: a / TAU, wind: windDir, nv: 7,
      })
    }

    const stemCount = kind === 'ladder' ? Math.round(g.arms * 0.72) : Math.round(g.arms)
    const nStems = lod(ctx, stemCount, 4, 0.48)
    for (let i = 0; i < nStems; i++) {
      const q = nStems > 1 ? Math.sqrt((i + 0.3) / nStems) : 0, a = i * GOLDEN + 0.4
      const base = [Math.cos(a) * q * footR * 0.75, 0, Math.sin(a) * q * footR * 0.75]
      const L = H * (kind === 'tuft' ? rng.range(0.48, 1.0) : mix(1.04, 0.66, q) * rng.range(0.9, 1.08))
      const N = ctx.k(14, 7), pts = []; let p = base
      let d = norm([Math.cos(a) * q * g.spread * 0.35 + windDir[0] * 0.12, 1, Math.sin(a) * q * g.spread * 0.35 + windDir[2] * 0.12])
      for (let j = 0; j <= N; j++) {
        const t = j / N
        pts.push(p)
        p = mad(p, d, L / N)
        d = safeNorm(steer(d, norm([windDir[0] * 0.42, 0.9, windDir[2] * 0.42]), 0.45 * t / N), [0, 1, 0])
      }
      const r0 = Math.max(H * 0.004, L * 0.0085), ph = i / nStems
      sheath(ctx, m, base, [0, 1, 0], r0 * 1.5, L * 0.12, ph)
      stemTube(m, pts, {
        sides: ctx.sides(5), cap: 'point',
        radius: t => r0 * (1.15 - 0.72 * t ** 0.8) * (1 + 0.2 * Math.exp(-(((t * 3) % 1 - 0.5) ** 2) * 80)),
        paint: (t, ang, pt) => m.bind(t * 0.9, ph).flex(0).skin(0.4, 0.55).ink(ctx.mark(pal.stemAt(clamp(0.12 + t * 0.85)), pt, t), ctx.ground(pt)).glow(pal.glow, t * 0.22 * ctx.lit),
      })
      m.held = false

      // Attach 1-3 combs per culm, every single one pointing strictly along windDir.
      const nCombs = kind === 'banner' ? 1 : kind === 'ladder' ? Math.max(2, Math.round(g.combs)) : kind === 'sickle' ? rng.int(1, 2) : Math.min(2, Math.round(g.combs))
      for (let c = 0; c < nCombs; c++) {
        const frac = nCombs === 1 ? 0.95 : mix(0.52, 0.97, c / (nCombs - 1))
        const idx = Math.min(N, Math.round(frac * N)), sDir = safeNorm(sub(pts[Math.min(N, idx + 1)], pts[Math.max(0, idx - 1)]), [0, 1, 0])
        const flagL = H * (kind === 'sickle' ? rng.range(0.32, 0.48) : kind === 'banner' ? rng.range(0.28, 0.42) : rng.range(0.2, 0.32)) * mix(1.1, 0.78, c / Math.max(1, nCombs))
        combFlag(ctx, m, pts[idx], sDir, windDir, flagL, {
          teeth: Math.round(g.teeth * (kind === 'sickle' ? 1.15 : 1)),
          toothLen: kind === 'sickle' ? 0.34 : 0.26, upTeeth,
          bow: (kind === 'sickle' ? 0.9 : 0.28) * g.curl, stemFlex: frac * 0.9, stemPh: ph, combPh: ph + c * 0.11,
        })
      }
    }
    m.at()
  },
})

// --- SHRUBS (habitat: thicket) ---

defineFamily({
  id: 'domescrub', poster: 204, name: 'Domescrubs', habitat: 'thicket', echo: 'cushion plants and yareta',
  about: 'Hard swelling domes melted together like a cloud or a brain, packed shoulder to shoulder with tiny rosettes while light leaks out of the cracks between.',
  height: [0.2, 2.2], skins: { plain: 3, mottled: 3, marbled: 2 }, roots: { none: 3, sprawl: 2 },
  nouns: ['dome', 'yareta', 'cushion', 'boss', 'brain'],
  genes: {
    arms: [5, 12, 8, 'Domes', 'shape'], spread: [0.3, 1],
    cracks: [0.4, 1.2, 0.8, 'Fissure depth', 'shape'], rosettes: [260, 620, 440, 'Rosettes', 'cover'],
    rootCount: [3, 5], rootReach: [0.4, 0.8],
    breath: [0.35, 0.85], throb: [0.25, 0.7], tempo: [0.1, 0.28], run: [0.3, 0.8], spark: [0.2, 0.6], signal: [0.15, 0.45],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['cloud', 'brain', 'terrace', 'cluster']))
    const petals = ctx.once('petals', r => r.pick([5, 6]))
    const n = Math.round(g.arms), W = H * mix(0.55, 1.15, g.spread), a0 = rng.range(0, TAU), balls = []

    if (kind === 'brain') {
      const mainR = H * rng.range(0.52, 0.68)
      balls.push({ p: [0, mainR * 0.48, 0], r: mainR, s: [1.18, 0.82, 1.05] })
      const lobes = rng.int(2, 4)
      for (let i = 0; i < lobes; i++) {
        const a = a0 + (i / lobes) * TAU + rng.range(-0.3, 0.3), r = mainR * rng.range(0.45, 0.68)
        balls.push({ p: [Math.cos(a) * mainR * 0.78, r * 0.45, Math.sin(a) * mainR * 0.72], r, s: [1.1, 0.78, 1.05] })
      }
    } else if (kind === 'terrace') {
      const dx = Math.cos(a0), dz = Math.sin(a0)
      for (let i = 0; i < n; i++) {
        const t = i / Math.max(1, n - 1), r = H * mix(0.24, 0.44, t) * rng.range(0.85, 1.15)
        balls.push({ p: [dx * (t - 0.5) * W * 1.8 + rng.range(-0.18, 0.18) * W, r * mix(0.45, 1.1, t), dz * (t - 0.5) * W * 1.8 + rng.range(-0.18, 0.18) * W], r, s: [1.15, 0.68, 1.1] })
      }
    } else if (kind === 'cluster') {
      for (let i = 0; i < n; i++) {
        const q = Math.sqrt((i + 0.35) / n), a = a0 + i * GOLDEN
        const r = H * mix(0.44, 0.2, q) * rng.range(0.82, 1.18)
        balls.push({ p: [Math.cos(a) * q * W * 1.1, r * mix(0.55, 0.38, q), Math.sin(a) * q * W * 1.1], r, s: [1.08, rng.range(0.7, 0.95), 1.05] })
      }
    } else {
      const R0 = H * rng.range(0.42, 0.54)
      balls.push({ p: [0, R0 * 0.85, 0], r: R0, s: [1.08, 0.9, 1.02] })
      for (let i = 1; i < n; i++) {
        const q = Math.sqrt(i / n), a = a0 + i * GOLDEN, r = R0 * mix(0.75, 0.38, q) * rng.range(0.82, 1.15)
        balls.push({ p: [Math.cos(a) * W * q * 0.95, r * mix(0.95, 0.45, q), Math.sin(a) * W * q * 0.95], r, s: [1.05, rng.range(0.72, 0.96), 1.05] })
      }
    }

    stock.roots(ctx, m, foot(W * 0.38))
    domeCushion(ctx, m, balls, H, { kind, cracks: g.cracks, rosettes: Math.round(g.rosettes), petals })
    m.at()
  },
})

defineFamily({
  id: 'antlerbush', poster: 206, name: 'Antlershrubs', habitat: 'thicket', echo: 'staghorn sumac',
  about: 'A rounded, open shrub of velvet antlers springing from one knotted base, each forking three or four times under a visible backlit nap into plump, swollen lit tips.',
  height: [0.5, 3.8], skins: { plain: 3, mottled: 3, marbled: 1 }, roots: { sprawl: 3, none: 2 },
  nouns: ['antler', 'stag', 'velvet', 'rack', 'horn'],
  genes: {
    girth: [0.022, 0.04, 0.03, 'Antler thickness', 'shape'], arms: [10, 30, 18, 'Racks', 'shape'],
    tiers: [3, 4, 3, 'Forks', 'shape'], spread: [0.45, 0.95], droop: [-0.35, 0.2], wander: [0.15, 0.5], lean: [0, 0.3],
    nap: [0.85, 1.45, 1.15, 'Velvet nap', 'cover'], rootCount: [3, 6], rootReach: [0.5, 0.9],
    breath: [0.35, 0.8], run: [0.55, 1], veins: [0.35, 0.85], signal: [0.18, 0.5], tempo: [0.12, 0.3], shy: [0.2, 0.6],
  },
  build(ctx, m) {
    const { g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['stag', 'candelabra', 'palmate', 'thicket']))
    const sk = antlerSkeleton(ctx.fork('form').rng, g, H, kind)
    velvetAntlers(ctx, m, sk, kind)
    stock.roots(ctx, m, foot(sk.burlR ?? H * g.girth * 2.2))
    m.at()
  },
})

defineFamily({
  id: 'ribbonbush', poster: 208, name: 'Ribbonbushes', habitat: 'thicket', echo: 'tapeworm plant and winged spindle',
  about: 'Truly flat, thin ribbons that twist slowly and fork cleanly in plane, notched at regular steps along every lit margin with glossy beads and small flowers seated in the notches.',
  height: [0.4, 3.4], skins: { plain: 3, banded: 2, marbled: 2 }, roots: { none: 3, sprawl: 2 },
  nouns: ['ribbon', 'tape', 'wing', 'strap', 'notch'],
  genes: {
    arms: [4, 8, 6, 'Ribbons', 'shape'], girth: [0.036, 0.068, 0.05, 'Wing width', 'shape'],
    twist: [0.65, 2.2, 1.35, 'Ribbon twist', 'shape'], notches: [5, 10, 7, 'Notches', 'shape'],
    spread: [0.38, 0.95], droop: [-0.2, 0.55], rootCount: [3, 5], rootReach: [0.5, 0.9],
    run: [0.5, 1], dots: [0.3, 0.8], spark: [0.25, 0.65], signal: [0.25, 0.7], train: [2, 5], restless: [0.1, 0.35], veins: [0.2, 0.6],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['fountain', 'candelabra', 'tangle', 'tiered']))
    const floretKind = ctx.once('floret', r => r.pick(['star', 'bell']))
    const altNotch = ctx.once('altNotch', r => r.chance(0.72))
    const coreR0 = H * 0.0046, wingW0 = H * g.girth, a0 = rng.range(0, TAU)
    mound(ctx, m, H * 0.048, H * 0.048, H * 0.024, rng.range(0, 60), { topTone: 0.14 })
    stock.roots(ctx, m, foot(H * 0.042))

    const maxRibbons = lod(ctx, Math.round(g.arms * 5.2), 12, 0.42)
    const queue = [], ribbons = []
    const rootCount = kind === 'tiered' ? rng.int(2, 3) : Math.round(g.arms)
    for (let i = 0; i < rootCount; i++) {
      const a = a0 + (i / rootCount) * TAU + rng.range(-0.22, 0.22)
      const tilt = kind === 'tiered' ? rng.range(0.08, 0.22) : mix(0.16, 0.66, g.spread) * rng.range(0.78, 1.14)
      const d = norm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)])
      const initX = [-Math.sin(a), 0, Math.cos(a)]
      const baseL = kind === 'tiered' ? rng.range(0.78, 0.98) : kind === 'candelabra' ? rng.range(0.38, 0.5) : rng.range(0.46, 0.62)
      queue.push({
        p: [Math.cos(a) * H * 0.026, 0, Math.sin(a) * H * 0.026],
        d, initX, L: H * baseL,
        coreR: coreR0, wingW: wingW0 * rng.range(0.88, 1.12),
        depth: 0, flex0: 0, ph: i / Math.max(1, rootCount),
        twistSign: i % 2 ? 1 : -1, startTaper: 0.3,
      })
    }

    let head = 0
    while (head < queue.length && ribbons.length < maxRibbons) {
      const r = queue[head++]
      const maxDepth = kind === 'tiered' ? 1 : 2
      const remainingSlots = maxRibbons - (ribbons.length + 1) - (queue.length - head)
      const willApicalFork = kind !== 'tiered' && r.depth < maxDepth && remainingSlots >= 2
      const segPts = []; let p = r.p, d = r.d
      const ax = safeNorm(cross([0, 1, 0], d), perp(d)), N = 8
      const arch = kind === 'fountain' ? (0.48 + g.droop * 0.85) : kind === 'candelabra' ? (-0.18 + g.droop * 0.28) : kind === 'tangle' ? (0.28 + g.droop * 0.45) : 0.12
      for (let i = 0; i <= N; i++) {
        const t = i / N
        segPts.push(p)
        p = mad(p, d, r.L / N)
        if (p[1] < 0.05 * H && i > 0) { p = [p[0], 0.05 * H, p[2]]; d = safeNorm([d[0], 0.24, d[2]], [0, 1, 0]) }
        d = rotate(d, ax, arch * (0.4 + 0.9 * t) / N)
        if (kind === 'tangle') d = rotate(d, [0, 1, 0], 0.48 * r.twistSign / N)
        d = safeNorm(add(d, mul(rng.dir(), 0.09 / N)), [0, 1, 0])
      }
      const flex1 = clamp(r.flex0 + (1 - r.flex0) * (r.depth >= maxDepth ? 1 : 0.48))
      const notchCount = Math.max(3, Math.round(g.notches * (r.depth === 0 ? 1 : r.depth === 1 ? 0.72 : 0.52)))
      const twAmt = g.twist * (kind === 'tangle' ? 1.15 : 1) * (r.depth === 0 ? 1 : 0.72) * r.twistSign
      const notches = ribbonStem(ctx, m, segPts, r.flex0, flex1, r.ph, {
        coreR: r.coreR, wingW: r.wingW, twist: twAmt, notchCount,
        tipCap: !willApicalFork, initX: r.initX, altNotch, startTaper: r.startTaper, forkEnd: willApicalFork, midStart: r.midStart ?? null,
      })
      const usedNotches = new Set()

      if (willApicalFork && notches.end) {
        // Clean coplanar dichotomous Y-fork splitting straight out of the ribbon's own plane.
        const end = notches.end
        for (const s of [-1, 1]) {
          const ang = mix(0.32, 0.54, g.spread) * rng.range(0.88, 1.12)
          let cd = safeNorm(add(add(mul(end.dir, Math.cos(ang)), mul(end.rx, s * Math.sin(ang))), mul(end.rz, s * 0.06)))
          if (cd[1] < 0.1 && end.p[1] < 0.42 * H) cd = safeNorm([cd[0], 0.28, cd[2]], [0, 1, 0])
          const childStart = mad(mad(end.p, end.rx, s * end.w * 0.34), end.dir, -end.w * 0.06)
          queue.push({
            p: childStart, d: cd, initX: end.rx, midStart: end.p,
            L: r.L * rng.range(0.68, 0.85), coreR: r.coreR * 0.78, wingW: r.wingW * 0.76,
            depth: r.depth + 1, flex0: end.flex, ph: r.ph, twistSign: s, startTaper: 0.9,
          })
        }
      } else if (kind === 'tiered' && r.depth < maxDepth && notches.length && remainingSlots > 0) {
        // Clean in-plane lateral ribbons budding cleanly out of alternating marginal notches.
        const forks = Math.min(remainingSlots, Math.max(3, Math.round(g.arms * 0.9)))
        for (let k = 0; k < forks; k++) {
          const ni = Math.min(notches.length - 1, Math.floor(((k + 0.5) / forks) * notches.length))
          if (usedNotches.has(ni)) continue
          usedNotches.add(ni)
          const pickN = notches[ni]
          const cd = safeNorm(add(mul(pickN.out, mix(0.58, 0.84, g.spread)), mul(pickN.up, 0.58)))
          queue.push({
            p: mad(pickN.p, pickN.out, -pickN.w * 0.08), d: cd, initX: pickN.up,
            L: r.L * rng.range(0.36, 0.54), coreR: r.coreR * 0.74, wingW: r.wingW * 0.74,
            depth: r.depth + 1, flex0: pickN.flex, ph: r.ph, twistSign: k % 2 ? 1 : -1, startTaper: 0.22,
          })
        }
      }
      ribbons.push({ ...r, notches, usedNotches })
    }

    // Seat small glowing flowers and glossy bead clusters neatly inside the crisp marginal notches.
    const skip = ctx.detail < 0.35 ? 2 : 1
    let idx = 0
    for (const r of ribbons) {
      for (let ni = 0; ni < r.notches.length; ni++) {
        if (r.usedNotches.has(ni)) continue
        if ((idx++) % skip) continue
        const nt = r.notches[ni]
        const sz = clamp(nt.w * rng.range(0.3, 0.44), H * 0.011, H * 0.024) * mix(1.25, 1, ctx.detail)
        const dir = safeNorm(add(add(mul(nt.out, 0.86), mul(nt.up, 0.32)), mul(nt.face, idx % 2 ? 0.16 : -0.16)))
        const seat = mad(nt.p, nt.out, -sz * 0.12)
        if (idx % 2 === 0) {
          cupFloret(ctx, m, seat, dir, sz * 1.05, floretKind, nt.flex, nt.stemPh, nt.ownPh)
          m.at().root(seat, dir, true); m.held = true
          turned(m, seat, dir, sz * 0.22, PROFILES.ball, {
            sides: ctx.sides(6),
            paint: v => m.bind(nt.flex, nt.stemPh).flex(sz * 0.18, v, nt.ownPh).skin(0.78, 0.94, 0.25).ink(pal.tip).glow(pal.glow2, 0.94 * ctx.lit),
          })
          m.held = false
        } else {
          // Glossy glowing central jewel bead flanked by two tiny companion beads nestled in the notch.
          m.at().root(seat, dir, true); m.held = true
          turned(m, seat, dir, sz * 0.36, PROFILES.bead, {
            sides: ctx.sides(7),
            paint: v => m.bind(nt.flex, nt.stemPh).flex(sz * 0.2, v, nt.ownPh).skin(0.75, 0.96, 0.32).ink(pal.nubAt(0.35 + v * 0.65)).glow(pal.glow2, (0.55 + 0.42 * v) * ctx.lit),
          })
          for (const s of [-1, 1]) {
            const bp = mad(seat, nt.up, s * sz * 0.34)
            const bd = safeNorm(add(dir, mul(nt.up, s * 0.42)))
            m.root(bp, bd, true)
            turned(m, bp, bd, sz * 0.21, PROFILES.ball, {
              sides: ctx.sides(5),
              paint: v => m.bind(nt.flex, nt.stemPh).flex(sz * 0.18, v, nt.ownPh + s * 0.08).skin(0.78, 0.95, 0.28).ink(pal.nubAt(0.45 + v * 0.55)).glow(pal.glow, (0.42 + 0.45 * v) * ctx.lit),
            })
          }
          m.held = false
        }
      }
    }
    m.at()
  },
})

defineFamily({
  id: 'fountainbush', poster: 210, name: 'Fountainbushes', habitat: 'thicket', echo: 'broom and bridal wreath',
  about: 'Dozens of supple canes rising together and pouring over like water, sleeved from root to tip in tiny lit blossoms.',
  height: [0.6, 4.0], skins: { plain: 4, mottled: 1 }, roots: { none: 3, sprawl: 2 },
  nouns: ['fountain', 'cascade', 'broom', 'wreath', 'pour'],
  genes: {
    arms: [16, 36, 26, 'Canes', 'shape'], blossoms: [24, 48, 36, 'Blossoms per cane', 'cover'],
    spread: [0.3, 0.95], droop: [0.25, 0.95], tipSize: [0.7, 1.35],
    rootCount: [3, 5], rootReach: [0.5, 0.9],
    run: [0.65, 1], dots: [0.3, 0.7], wave: [0.25, 0.7], signal: [0.3, 0.85], train: [2, 5], restless: [0.1, 0.3],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['bridal', 'windswept', 'tiered', 'whip']))
    const floretKind = ctx.once('floret', r => r.pick(['star', 'bell', 'plume']))
    const windA = rng.range(0, TAU), windDir = [Math.cos(windA), 0, Math.sin(windA)]
    const footR = H * 0.08
    mound(ctx, m, footR * 1.45, footR * 1.45, footR * 0.55, rng.range(0, 60), { topTone: 0.14 })
    stock.roots(ctx, m, foot(footR))

    const n = lod(ctx, Math.round(g.arms), 12, 0.44)
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.35) / n), a = i * GOLDEN + rng.range(-0.12, 0.12)
      const base = [Math.cos(a) * q * footR * 0.85, 0, Math.sin(a) * q * footR * 0.85]
      const inner = kind === 'tiered' && i < n * 0.4
      const L = H * (inner ? rng.range(1.22, 1.46) : kind === 'whip' ? rng.range(0.92, 1.24) : mix(1.38, 0.96, q) * rng.range(0.88, 1.12))
      const tilt = inner ? mix(0.1, 0.28, q) : kind === 'whip' ? mix(0.14, 0.48, q * g.spread) : mix(0.16, 0.65, q * g.spread)
      const arch = kind === 'whip' ? mix(0.95, 1.65, g.droop) : mix(1.65, 2.7, g.droop) * mix(0.82, 1.18, q)
      fountainCane(ctx, m, base, a, L, {
        tilt, arch, windDir: kind === 'windswept' ? windDir : null, windPull: kind === 'windswept' ? 0.72 : 0,
        blossoms: Math.round(g.blossoms), floretKind,
        blossomSize: 0.028 * g.tipSize, ph: a / TAU,
      })
    }
    m.at()
  },
})

defineFamily({
  id: 'quillbush', poster: 212, name: 'Quillbushes', habitat: 'thicket', echo: 'porcupine grass; nothing: a hunched hide of quills',
  about: 'A low crouched body bristling with banded quills that lie sleek when left alone and snap upright when touched, over a warm lit underfur.',
  height: [0.25, 1.8], skins: { plain: 3, mottled: 2, banded: 2 }, roots: { none: 1 },
  nouns: ['quill', 'urchin', 'spine', 'bristle', 'porcupine'],
  genes: {
    quills: [65, 130, 95, 'Quills', 'cover'], flatten: [0.42, 0.74, 0.58, 'Rest angle', 'shape'],
    bands: [3, 8, 5, 'Quill bands', 'cover'], fur: [650, 1300, 950, 'Underfur', 'cover'], spread: [0.3, 0.95],
    shy: [0.92, 1], breath: [0.35, 0.8], throb: [0.15, 0.5], tempo: [0.15, 0.4], restless: [0.05, 0.25], run: [0.2, 0.6], spark: [0.2, 0.6],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['hunch', 'rosette', 'ridge', 'twin']))
    const W = H * mix(0.42, 0.78, g.spread), a0 = rng.range(0, TAU), dx = Math.cos(a0), dz = Math.sin(a0), parts = []

    if (kind === 'ridge') {
      for (let i = 0; i < 4; i++) {
        const t = i / 3 - 0.5, r = H * mix(0.24, 0.36, 1 - Math.abs(t) * 1.4)
        parts.push({ p: [dx * t * W * 2.0 - dz * Math.sin(t * 4) * W * 0.25, r * 0.68, dz * t * W * 2.0 + dx * Math.sin(t * 4) * W * 0.25], r, s: [1.05, 0.88, 1.05] })
      }
    } else if (kind === 'twin') {
      const count = rng.int(2, 3)
      for (let i = 0; i < count; i++) {
        const a = a0 + (i / count) * TAU, r = H * (i === 0 ? 0.36 : rng.range(0.24, 0.31))
        parts.push({ p: [Math.cos(a) * W * 0.72, r * 0.62, Math.sin(a) * W * 0.72], r, s: [1.12, 0.76, 1.02] })
      }
    } else if (kind === 'rosette') {
      const r0 = H * 0.36
      parts.push({ p: [0, r0 * 0.52, 0], r: r0, s: [1.35, 0.68, 1.35] })
      for (let i = 0; i < 4; i++) {
        const a = a0 + i * Math.PI * 0.5, r = r0 * 0.56
        parts.push({ p: [Math.cos(a) * r0 * 0.85, r * 0.5, Math.sin(a) * r0 * 0.85], r, s: [1.1, 0.7, 1.1] })
      }
    } else {
      const r0 = H * 0.4
      parts.push({ p: [0, r0 * 0.68, 0], r: r0, s: [1.18, 0.82, 0.96] })
      parts.push({ p: [dx * r0 * 0.78, r0 * 0.44, dz * r0 * 0.78], r: r0 * 0.64, s: [1.05, 0.74, 0.92] })
      parts.push({ p: [-dx * r0 * 0.72, r0 * 0.52, -dz * r0 * 0.72], r: r0 * 0.72, s: [1.1, 0.8, 0.96] })
    }

    quillHide(ctx, m, parts, H, { kind, quills: Math.round(g.quills), flatten: g.flatten, bands: Math.round(g.bands), fur: Math.round(g.fur) })
    m.at()
  },
})

defineFamily({
  id: 'pencilbush', poster: 215, name: 'Pencilbushes', habitat: 'thicket', echo: 'pencil tree and samphire',
  about: 'Smooth jointed translucent fingers forking again and again. Every joint is a lit ring, and every growing tip flushes another colour.',
  height: [0.35, 3.8], skins: { plain: 4, mottled: 1, banded: 1 }, roots: { none: 3, sprawl: 2, loops: 1 },
  nouns: ['pencil', 'samphire', 'finger', 'joint', 'glasswort'],
  genes: {
    segments: [56, 120, 86, 'Joints', 'shape'], girth: [0.022, 0.044, 0.032, 'Finger girth', 'shape'],
    spread: [0.35, 0.95], droop: [-0.25, 0.5], rootCount: [3, 5], rootReach: [0.5, 0.9],
    run: [0.6, 1], dots: [0.3, 0.8], breath: [0.25, 0.65], signal: [0.25, 0.7], train: [2.5, 6], sharp: [0.5, 0.9], tempo: [0.15, 0.35],
  },
  build(ctx, m) {
    const { g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['coral', 'samphire', 'candelabra', 'cascading']))
    pencilTree(ctx, m, H, { kind, segments: Math.round(g.segments), spread: g.spread, girth: g.girth, droop: g.droop })
    stock.roots(ctx, m, foot(H * g.girth * 1.5))
    m.at()
  },
})
