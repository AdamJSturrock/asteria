// Families of team fungi2: rot-dwellers, honeycombs, jellies, trumpets, tufts, truffles, rings, parasols and starfalls.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, curve, dist, frame, GOLDEN, mad, mix, mul, sub, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { deepRoots } from '../parts/roots.js'
import {
  boleteBody, brainMass, darkFinger, deadBranch, earCup, foot, growCurve,
  morelCap, parasolCap, pleatedStem, ringMushroom, safeDir, safePath, scaleRgb,
  starfallEgg, truffleGlobe, trumpetVase, tuftCap, weepLump,
} from '../parts/fungi2.js'

defineFamily({
  id: 'honeymorel', poster: 701, name: 'Honeymorels', habitat: 'rot', echo: 'morels',
  about: 'Tall caps hollowed into a deep wandering honeycomb of thin crests. Something lit rests at the bottom of every pit above a hollow pleated stem.',
  height: [0.35, 2.4], skins: { plain: 3, mottled: 3, marbled: 1 }, roots: { web: 3, sprawl: 1, none: 1 },
  nouns: ['morel', 'comb', 'hive', 'lantern', 'sponge'],
  genes: {
    pits: [26, 68, 44, 'Pits', 'shape'], depth: [0.24, 0.44, 0.34, 'Pit depth', 'shape'],
    pleats: [7, 13, 9, 'Stem pleats', 'shape'], spread: [0.2, 0.9], lean: [0, 0.5],
    breath: [0.3, 0.75], tempo: [0.12, 0.32], spark: [0.35, 0.85], run: [0.25, 0.6], signal: [0.2, 0.55],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['spire', 'cluster', 'twin', 'lantern']))
    const shape = ctx.once('shape', r => r.pick(['cone', 'ovoid', 'lance']))
    const stretch = ctx.once('stretch', r => r.range(1.2, 1.85)), a0 = rng.range(0, TAU)
    const items = []
    if (kind === 'spire') {
      items.push({ p: [0, 0, 0], dir: [Math.cos(a0) * g.lean * 0.25, 1, Math.sin(a0) * g.lean * 0.25], h: H, capF: 0.58, rF: 0.22, hero: true })
      const kids = rng.int(1, 2)
      for (let i = 0; i < kids; i++) {
        const a = a0 + 1.8 + i * 2.4, d = H * rng.range(0.14, 0.24)
        items.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], dir: [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], h: H * rng.range(0.32, 0.52), capF: 0.56, rF: 0.24, hero: false })
      }
    } else if (kind === 'twin') {
      for (const s of [-1, 1]) {
        const a = a0 + (s < 0 ? 0 : Math.PI + rng.range(-0.4, 0.4)), d = H * 0.1
        items.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], dir: [Math.cos(a) * (0.28 + g.lean * 0.35), 1, Math.sin(a) * (0.28 + g.lean * 0.35)], h: H * (s < 0 ? 1 : rng.range(0.62, 0.84)), capF: 0.56, rF: s < 0 ? 0.21 : 0.23, hero: s < 0 })
      }
    } else if (kind === 'lantern') {
      items.push({ p: [0, 0, 0], dir: [Math.cos(a0) * g.lean * 0.2, 1, Math.sin(a0) * g.lean * 0.2], h: H * 0.94, capF: 0.64, rF: 0.3, hero: true })
      const a = a0 + 2.3, d = H * 0.24
      items.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], dir: [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], h: H * rng.range(0.34, 0.48), capF: 0.6, rF: 0.28, hero: false })
    } else {
      const n = rng.int(3, 5)
      for (let i = 0; i < n; i++) {
        const a = a0 + i * GOLDEN, q = i === 0 ? 0 : Math.sqrt(i / n), d = H * mix(0.02, 0.26 * (0.5 + g.spread * 0.6), q)
        items.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], dir: [Math.cos(a) * (0.1 + q * 0.48), 1, Math.sin(a) * (0.1 + q * 0.48)], h: H * (i === 0 ? 0.96 : mix(0.74, 0.36, q) * rng.range(0.85, 1.1)), capF: 0.56, rF: 0.22, hero: i === 0 })
      }
    }
    stock.roots(ctx, m, foot(H * 0.14))
    items.forEach((it, idx) => {
      const stemH = it.h * (1 - it.capF * 0.82), capH = it.h * it.capF, capR = it.h * it.rF
      const stemR = capR * mix(0.46, 0.64, rng.next()), flexMax = clamp(it.h / H * 0.52, 0.15, 0.6)
      const sp = growCurve(rng, it.p, safeDir(it.dir), stemH, { goal: safeDir(add([0, 1, 0], mul(it.dir, 0.2))), pull: 1.5, wander: 0.18, steps: ctx.k(16, 7), floor: 0 })
      pleatedStem(ctx, m, sp.pts, stemR * 1.18, stemR * 0.86, { pleats: Math.round(g.pleats), twist: rng.range(-0.6, 0.6), flare: 0.65, phase: idx * 0.23, flexMax })
      const capBase = mad(sp.top, sp.dir, -capH * 0.08), capF = frame(capBase, sp.dir)
      const pits = Math.max(14, Math.round(g.pits * (it.hero ? 1 : 0.45)))
      morelCap(ctx, m, capF, capR, capH, { pits, depth: g.depth, shape: kind === 'lantern' ? 'ovoid' : shape, stretch, bindFlex: flexMax, bindPhase: idx * 0.23, hero: it.hero })
    })
    m.at()
  },
})

defineFamily({
  id: 'porecap', poster: 702, name: 'Porecaps', habitat: 'rot', echo: 'boletes',
  about: 'Heavy velvet domes on swollen netted stems. Thousands of fine tubes shine downwards beneath the cracked skin, and wherever the flesh is bruised it glows.',
  height: [0.3, 2.2], skins: { mottled: 3, plain: 3, marbled: 2 }, roots: { sprawl: 3, web: 2, none: 1 },
  nouns: ['bolete', 'cushion', 'velvet', 'bruise', 'pore'],
  genes: {
    cracks: [0.15, 1, 0.62, 'Skin cracks', 'shape'], belly: [0.35, 1.05, 0.68, 'Stem swell', 'shape'],
    spread: [0.25, 1], lean: [0, 0.55],
    breath: [0.35, 0.8], throb: [0.25, 0.65], tempo: [0.1, 0.26], run: [0.35, 0.8], veins: [0.3, 0.7],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['stout', 'pair', 'trio', 'broad']))
    const a0 = rng.range(0, TAU), netFreq = rng.range(5.5, 9.5)
    const list = []
    if (kind === 'stout') {
      list.push({ p: [0, 0, 0], lean: [Math.cos(a0) * g.lean * 0.35, 0, Math.sin(a0) * g.lean * 0.35], sh: H * 0.68, sr: H * 0.145, cr: H * 0.42, ch: H * 0.32, hero: true })
      const a = a0 + 2.2, d = H * 0.32
      list.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], lean: [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], sh: H * 0.28, sr: H * 0.08, cr: H * 0.18, ch: H * 0.16, hero: false })
    } else if (kind === 'broad') {
      list.push({ p: [0, 0, 0], lean: [Math.cos(a0) * g.lean * 0.3, 0, Math.sin(a0) * g.lean * 0.3], sh: H * 0.62, sr: H * 0.16, cr: H * 0.54, ch: H * 0.28, hero: true })
    } else if (kind === 'pair') {
      const d = H * 0.16
      list.push({ p: [Math.cos(a0) * d, 0, Math.sin(a0) * d], lean: [Math.cos(a0) * 0.42, 0, Math.sin(a0) * 0.42], sh: H * 0.72, sr: H * 0.125, cr: H * 0.38, ch: H * 0.27, hero: true })
      const a2 = a0 + Math.PI + rng.range(-0.4, 0.4)
      list.push({ p: [Math.cos(a2) * d * 1.1, 0, Math.sin(a2) * d * 1.1], lean: [Math.cos(a2) * 0.58, 0, Math.sin(a2) * 0.58], sh: H * 0.48, sr: H * 0.095, cr: H * 0.26, ch: H * 0.21, hero: false })
    } else {
      for (let i = 0; i < 3; i++) {
        const a = a0 + i * 2.1 + rng.range(-0.2, 0.2), s = [1, 0.68, 0.44][i], d = H * (i === 0 ? 0.05 : 0.24 * (0.6 + g.spread * 0.5))
        list.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], lean: [Math.cos(a) * (0.18 + i * 0.25), 0, Math.sin(a) * (0.18 + i * 0.25)], sh: H * 0.68 * s, sr: H * 0.125 * s, cr: H * 0.37 * s, ch: H * 0.27 * s, hero: i === 0 })
      }
    }
    stock.roots(ctx, m, foot(H * 0.18))
    list.forEach((b, i) => boleteBody(ctx, m, b.p, b.lean, b.sh, b.sr, b.cr, b.ch, { cracks: g.cracks * (kind === 'broad' ? 1.15 : 1), belly: g.belly, netFreq, flexMax: clamp(b.sh / H * 0.42), phase: i * 0.29, hero: b.hero }))
    m.at()
  },
})

defineFamily({
  id: 'earfold', poster: 701, name: 'Earfolds', habitat: 'rot', echo: 'wood ears and jelly ears',
  about: 'Thin veined gelatinous folds and cups crowding a dead branch. Clear at the margins and constantly trembling, with one great listening ear wider than the rest.',
  height: [0.6, 3.2], skins: { plain: 4, mottled: 2, marbled: 2 }, roots: { none: 1 },
  nouns: ['ear', 'fold', 'conch', 'jelly', 'listener'],
  genes: {
    folds: [14, 34, 22, 'Folds', 'shape'], lobes: [3, 7, 4, 'Lobes', 'shape'],
    veinCount: [6, 14, 9, 'Veins', 'shape'], curl: [0.2, 0.85, 0.48, 'Rim curl', 'shape'],
    restless: [0.8, 1.55], shy: [0.5, 1], wave: [0.4, 0.9], ring: [0.3, 0.8], veins: [0.5, 1], tempo: [0.35, 0.78],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const branchKind = ctx.once('branch', r => r.pick(['arch', 'fork', 'snag']))
    const b = deadBranch(ctx, m, { kind: branchKind, span: rng.range(0.42, 0.6), girth: rng.range(0.036, 0.056) })
    const lobes = Math.round(g.lobes), veins = Math.round(g.veinCount), nFolds = ctx.count(Math.round(g.folds))
    // One large listening fold perched prominently on the upper branch.
    const heroT = branchKind === 'snag' ? rng.range(0.62, 0.82) : rng.range(0.46, 0.68)
    const hSpot = b.at(0, heroT), heroR = H * rng.range(0.24, 0.35)
    const heroAim = safeDir(add([0.45, 0.55, 0.7], mul(hSpot.f.x, rng.range(-0.25, 0.25))))
    const heroPos = mad(hSpot.f.o, heroAim, hSpot.r * 0.78)
    earCup(ctx, m, frame(heroPos, heroAim), heroR, { lobes, veins: veins + 3, curl: g.curl, depth: rng.range(0.58, 0.88), phase: 0.15, bindFlex: hSpot.flex, bindPhase: 0.1, hero: true })
    // Crowds of smaller gelatinous folds and nested cups along the dead limb and stubs.
    for (let i = 0; i < nFolds; i++) {
      const li = i % 3 === 0 && b.limbs.length > 1 ? 1 + (i % (b.limbs.length - 1)) : 0
      const t = li === 0 ? rng.range(0.18, 0.92) : rng.range(0.18, 0.88)
      const spot = b.at(li, t), ang = i * GOLDEN + rng.range(-0.3, 0.3)
      const radDir = safeDir(add(mul(spot.f.x, Math.cos(ang)), mul(spot.f.z, Math.sin(ang))))
      const pos = mad(spot.f.o, radDir, spot.r * 0.82), r = H * mix(0.055, 0.15, Math.pow(rng.next(), 1.3))
      if (pos[1] < r + H * 0.04 || dist(pos, heroPos) < heroR * 0.38) continue
      const aim = safeDir(add(radDir, add([0, rng.range(0.15, 0.65), 0], mul(spot.f.y, rng.range(-0.2, 0.3)))))
      earCup(ctx, m, frame(pos, aim), r, { lobes: Math.max(3, lobes + rng.int(-1, 1)), veins: Math.max(5, veins - 2), curl: g.curl * rng.range(0.7, 1.3), depth: rng.range(0.4, 0.82), phase: (i / nFolds) % 1, bindFlex: spot.flex, bindPhase: 0.1, hero: false })
    }
    m.at()
  },
})

defineFamily({
  id: 'brainjelly', poster: 703, name: 'Brainjellies', habitat: 'rot', echo: 'witch’s butter',
  about: 'Wet, translucent, deeply folded lobes swelling out of cracked bark. Light pulses from deep inside the folds as the whole mass slowly breathes.',
  height: [0.3, 1.8], skins: { plain: 4, marbled: 2, mottled: 1 }, roots: { none: 1 },
  nouns: ['butter', 'jelly', 'lobe', 'fold', 'marrow'],
  genes: {
    folds: [4.2, 7.6, 5.6, 'Fold tightness', 'shape'], depth: [0.14, 0.27, 0.2, 'Fold depth', 'shape'],
    lobes: [4, 10, 7, 'Lobes', 'shape'], spread: [0.25, 1],
    breath: [0.65, 1], beat: [0.35, 0.75], throb: [0.2, 0.55], tempo: [0.08, 0.2], run: [0.3, 0.7],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['stump', 'log', 'slab', 'cleft']))
    const R = H * 0.36, nL = Math.round(g.lobes), a0 = rng.range(0, TAU), barkBalls = [], jellyBalls = []
    let heartPos = [0, H * 0.48, 0]
    if (kind === 'log') {
      const dx = Math.cos(a0), dz = Math.sin(a0)
      for (let i = -3; i <= 3; i++) barkBalls.push({ p: [dx * i * R * 0.52, R * 0.42, dz * i * R * 0.52], r: R * rng.range(0.56, 0.72), s: [1, 0.78, 1] })
      heartPos = [0, R * 0.92, 0]
      for (let i = 0; i < nL; i++) {
        const s = (i / Math.max(1, nL - 1) - 0.5) * 1.9
        jellyBalls.push({ p: [dx * s * R * 1.05 + rng.range(-0.2, 0.2) * R, R * (0.82 + rng.range(0.1, 0.62) * (1 - Math.abs(s) * 0.3)), dz * s * R * 1.05 + rng.range(-0.2, 0.2) * R], r: R * mix(0.62, 0.34, Math.abs(s) * 0.6) * rng.range(0.85, 1.15), s: [1.1, 0.92, 1.05] })
      }
    } else if (kind === 'slab') {
      for (let i = 0; i < 5; i++) barkBalls.push({ p: [-R * 0.35, R * (0.25 + i * 0.46), (i - 2) * R * 0.22], r: R * rng.range(0.52, 0.74), s: [0.55, 1.15, 1.2] })
      heartPos = [R * 0.25, H * 0.52, 0]
      for (let i = 0; i < nL; i++) {
        const t = i / Math.max(1, nL - 1)
        jellyBalls.push({ p: [R * (0.18 + rng.range(0.05, 0.55) * (1 - t * 0.35)), H * mix(0.22, 0.84, t), rng.range(-0.55, 0.55) * R], r: R * mix(0.58, 0.34, Math.abs(t - 0.5)) * rng.range(0.85, 1.15), s: [1.05, 0.9, 1.1] })
      }
    } else if (kind === 'cleft') {
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) barkBalls.push({ p: [s * R * (0.68 + i * 0.14), R * (0.3 + i * 0.45), rng.range(-0.2, 0.2) * R], r: R * rng.range(0.52, 0.68), s: [0.68, 1.1, 1.1] })
      heartPos = [0, H * 0.54, 0]
      for (let i = 0; i < nL; i++) {
        const a = i * GOLDEN, q = Math.sqrt((i + 0.3) / nL)
        jellyBalls.push({ p: [Math.cos(a) * q * R * 0.68, H * mix(0.68, 0.38, q) + rng.range(-0.08, 0.12) * H, Math.sin(a) * q * R * 0.85], r: R * mix(0.68, 0.36, q), s: [1.05, 0.95, 1.05] })
      }
    } else {
      // Cracked dead stump with folded jelly erupting over the top.
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + a0; barkBalls.push({ p: [Math.cos(a) * R * 0.46, R * (0.32 + (i % 2) * 0.35), Math.sin(a) * R * 0.46], r: R * rng.range(0.62, 0.8), s: [0.95, 1.15, 0.95] }) }
      heartPos = [0, H * 0.56, 0]
      for (let i = 0; i < nL; i++) {
        const a = i * GOLDEN + a0, q = Math.sqrt((i + 0.2) / nL)
        jellyBalls.push({ p: [Math.cos(a) * q * R * (0.85 * (0.6 + g.spread * 0.5)), H * mix(0.76, 0.44, q), Math.sin(a) * q * R * (0.85 * (0.6 + g.spread * 0.5))], r: R * mix(0.66, 0.34, q), s: [1.1, 0.88, 1.1] })
      }
    }
    brainMass(ctx, m, { barkBalls, jellyBalls, heartPos, R, foldFreq: g.folds, foldDepth: g.depth, seed: rng.range(1, 50) })
    m.at()
  },
})

defineFamily({
  id: 'weeptooth', poster: 702, name: 'Weepteeth', habitat: 'rot', echo: 'bleeding tooth fungus',
  about: 'Pale velvet cushions pitted with pores that sweat large lit drops. Short spines crowd underneath while every drop swells and shivers.',
  height: [0.22, 1.4], skins: { plain: 4, mottled: 2, spotted: 1 }, roots: { web: 2, sprawl: 1, none: 2 },
  nouns: ['weeper', 'tooth', 'bleeder', 'sweat', 'tear'],
  genes: {
    pores: [18, 44, 30, 'Sweat pores', 'shape'], teeth: [0.04, 0.085, 0.058, 'Tooth length', 'shape'],
    spread: [0.25, 1],
    beat: [0.55, 1], restless: [0.7, 1.4], tempo: [0.35, 0.75], spark: [0.4, 0.9], breath: [0.2, 0.5],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['fused', 'shelf', 'twin', 'mound']))
    const R = H * 0.42, a0 = rng.range(0, TAU), cushions = []
    if (kind === 'fused') {
      cushions.push({ p: [0, H * 0.62, 0], r: R * 1.02, flat: 0.52 })
      for (let i = 0; i < 2; i++) {
        const a = a0 + i * 2.5, d = R * 0.82
        cushions.push({ p: [Math.cos(a) * d, H * rng.range(0.46, 0.58), Math.sin(a) * d], r: R * rng.range(0.65, 0.82), flat: 0.55 })
      }
    } else if (kind === 'shelf') {
      for (let i = 0; i < 3; i++) {
        const a = a0 + i * 1.4, d = i * R * 0.55
        cushions.push({ p: [Math.cos(a) * d, H * mix(0.72, 0.38, i / 2), Math.sin(a) * d], r: R * mix(0.95, 0.6, i / 2), flat: 0.48 })
      }
    } else if (kind === 'twin') {
      cushions.push({ p: [-R * 0.25, H * 0.64, 0], r: R * 1.05, flat: 0.5 })
      cushions.push({ p: [R * 0.68, H * 0.44, R * 0.22], r: R * 0.7, flat: 0.56 })
    } else {
      const n = rng.int(4, 5)
      for (let i = 0; i < n; i++) {
        const a = a0 + i * GOLDEN, q = i === 0 ? 0 : Math.sqrt(i / n), d = R * q * (0.85 + g.spread * 0.55)
        cushions.push({ p: [Math.cos(a) * d, H * mix(0.66, 0.36, q), Math.sin(a) * d], r: R * mix(0.9, 0.54, q), flat: 0.54 })
      }
    }
    stock.roots(ctx, m, foot(R * 0.55))
    weepLump(ctx, m, cushions, R, { pores: Math.round(g.pores), toothLen: g.teeth, seed: rng.range(1, 50) })
    m.at()
  },
})

defineFamily({
  id: 'deeptrumpet', poster: 704, name: 'Deeptrumpets', habitat: 'rot', echo: 'chanterelles and black trumpets',
  about: 'Crowded families of funnels that flow into their stems without a break. Forking ridges climb their flanks up to torn, rolled rims over glowing throats.',
  height: [0.3, 2], skins: { plain: 3, mottled: 2, banded: 1, marbled: 2 }, roots: { web: 2, sprawl: 1, none: 1 },
  nouns: ['trumpet', 'horn', 'chalice', 'flute', 'funnel'],
  genes: {
    arms: [5, 14, 9, 'Trumpets', 'shape'], ridges: [12, 26, 18, 'Ridges', 'shape'],
    tear: [0.25, 0.95, 0.58, 'Torn rims', 'shape'], curl: [0.15, 0.85, 0.45, 'Rim roll', 'shape'],
    spread: [0.3, 1],
    breath: [0.25, 0.6], wave: [0.3, 0.7], run: [0.45, 0.9], signal: [0.2, 0.5], veins: [0.35, 0.75],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['bouquet', 'horn', 'fan', 'spiral']))
    const flarePow = ctx.once('flare', r => r.range(1.65, 2.55)), lobes = ctx.once('lobes', r => r.int(4, 7))
    const throatDepth = ctx.once('throat', r => r.range(0.48, 0.78)), a0 = rng.range(0, TAU)
    const n = Math.min(kind === 'horn' ? 7 : 14, Math.max(4, Math.round(g.arms)))
    stock.roots(ctx, m, foot(H * 0.14))
    for (let i = 0; i < n; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / n), a = kind === 'fan' ? a0 + (i / Math.max(1, n - 1) - 0.5) * 2.1 : a0 + i * GOLDEN
      const rad = kind === 'spiral' ? H * mix(0.03, 0.34 * (0.5 + g.spread * 0.6), i / n) : H * q * (0.14 + g.spread * 0.2)
      const h = kind === 'spiral' ? H * mix(0.34, 0.98, i / Math.max(1, n - 1)) : H * mix(1, 0.38, Math.pow(q, 0.9)) * rng.range(0.85, 1.12)
      const base = [Math.cos(a) * rad, 0, Math.sin(a) * rad]
      const leanDir = kind === 'horn' ? [Math.cos(a0) * 0.52 + Math.cos(a) * 0.25, 1, Math.sin(a0) * 0.52 + Math.sin(a) * 0.25] : [Math.cos(a) * (0.12 + q * 0.62 * g.spread), 1, Math.sin(a) * (0.12 + q * 0.62 * g.spread)]
      const sp = growCurve(rng, base, safeDir(leanDir), h, { goal: safeDir(add([0, 1, 0], mul(leanDir, 0.24))), pull: 1.9, wander: 0.14, steps: ctx.k(14, 7), floor: 0 })
      const mouthR = h * mix(0.32, 0.44, rng.next()) * (kind === 'horn' ? 0.85 : 1), stemR = mouthR * rng.range(0.16, 0.26)
      trumpetVase(ctx, m, sp.pts, stemR, mouthR, { flarePow, ridges: Math.round(g.ridges), lobes, tear: g.tear, curl: g.curl, twist: rng.range(-0.55, 0.55), throatDepth, flexMax: clamp(h / H * 0.48), phase: i / n, hero: i < 3 })
    }
    m.at()
  },
})

defineFamily({
  id: 'tuftglow', poster: 702, name: 'Tuftglows', habitat: 'rot', echo: 'honey fungus and fairy inkcaps',
  about: 'A dense leaning tuft of caps of every age springing from a single knotted root, their stems curving for the light while a bright wave rolls across the crowd.',
  height: [0.35, 2.2], skins: { plain: 4, mottled: 2, banded: 1 }, roots: { web: 3, sprawl: 2 },
  nouns: ['tuft', 'crowd', 'flock', 'troop', 'cluster'],
  genes: {
    caps: [75, 180, 125, 'Caps', 'shape'], spread: [0.3, 1], lean: [0.1, 0.85],
    ring: [0.78, 1], run: [0, 0.18], wave: [0.25, 0.65], signal: [0.32, 0.72], breath: [0.12, 0.38],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['fountain', 'leaning', 'cascade', 'dome']))
    const style = ctx.once('style', r => r.pick(['bell', 'honey', 'parasol']))
    const ribs = ctx.once('ribs', r => r.int(11, 19)), waveA = rng.range(0, TAU), wx = Math.cos(waveA), wz = Math.sin(waveA)
    const leanA = rng.range(0, TAU), leanAmt = kind === 'leaning' ? mix(0.45, 0.9, g.lean) : g.lean * 0.35
    const n = ctx.count(Math.round(g.caps)), footR = H * 0.085
    // Shared gnarled root knot at the origin.
    stock.roots(ctx, m, foot(footR * 1.4))
    m.at()
    surface(m, ctx.k(20, 10), 8, (u, v) => {
      const a = u * TAU, b = v * Math.PI * 0.55, r = footR * 1.45 * Math.sin(b) * (1 + 0.18 * Math.sin(a * 5) + 0.12 * Math.cos(a * 3))
      return [Math.cos(a) * r, footR * 0.85 * Math.cos(b) * 0.75 + footR * 0.1, Math.sin(a) * r]
    }, { loop: true, flip: true, paint: (u, v, p) => m.root([0, 0, 0], [0, 1, 0], false).bind(0, 0).flex(0).skin(0.25, 0.35).ink(pal.stemAt(0.15 + (1 - v) * 0.25), ctx.ground(p)).glow() })
    // Hundreds of curving stems of all ages, phase stamped by horizontal position for a sweeping light wave.
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.4) / n), a = i * GOLDEN + rng.range(-0.18, 0.18)
      const age = clamp(kind === 'cascade' ? mix(1, 0.18, q) * rng.range(0.78, 1.15) : mix(0.98, 0.2, Math.pow(q, 1.15)) * rng.range(0.62, 1.25), 0.15, 1)
      const baseR = footR * (0.15 + q * 0.9), base = [Math.cos(a) * baseR, footR * 0.3 * (1 - q * 0.7), Math.sin(a) * baseR]
      const spreadK = kind === 'dome' ? 1.15 : kind === 'fountain' ? 1.35 : 1.05
      const out = safeDir([Math.cos(a) * q * spreadK * (0.55 + g.spread * 0.65) + Math.cos(leanA) * leanAmt, 0.92 - q * 0.38, Math.sin(a) * q * spreadK * (0.55 + g.spread * 0.65) + Math.sin(leanA) * leanAmt])
      const L = H * mix(0.95, 0.26, q * (kind === 'dome' ? 0.55 : 0.82)) * mix(0.42, 1.05, age) * rng.range(0.84, 1.14)
      const capR = H * mix(0.022, 0.088, Math.pow(age, 1.15)) * rng.range(0.82, 1.18)
      const estX = base[0] + out[0] * L * 0.62, estZ = base[2] + out[2] * L * 0.62
      const placePhase = (((estX * wx + estZ * wz) / (H * 0.95) + 0.5) % 1 + 1) % 1
      tuftCap(ctx, m, base, out, L, capR, age, style, { placePhase, bindPhase: (i * 0.07) % 1, ribs })
    }
    m.at()
  },
})

defineFamily({
  id: 'rootlode', poster: 703, name: 'Rootlodes', habitat: 'rot', echo: 'truffles',
  about: 'Mostly hidden underground: warted globes slung in a lit web of deep threads, one split open to show its glowing marbling, with tiny antennae tasting the air above.',
  height: [0.45, 2.4], skins: { marbled: 3, mottled: 2, plain: 2 }, roots: { web: 3, none: 1 },
  nouns: ['truffle', 'lode', 'tuber', 'geode', 'clod'],
  genes: {
    globes: [4, 8, 6, 'Globes', 'shape'], warts: [5.5, 10, 7.5, 'Wart fineness', 'shape'],
    antennae: [5, 14, 9, 'Soil antennae', 'shape'], deep: [0.85, 1.4],
    run: [0.6, 1], dots: [0.4, 0.9], train: [2.5, 5.5], signal: [0.25, 0.65], breath: [0.25, 0.6], restless: [0.5, 1.2],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['clutch', 'mother', 'chain', 'nest']))
    const nG = Math.round(g.globes), a0 = rng.range(0, TAU), globes = []
    const D = H * 0.68 * g.deep
    // Hero split truffle positioned prominently below the soil facing the viewer.
    const heroR = H * (kind === 'mother' ? 0.24 : 0.185)
    const heroP = kind === 'chain' ? [H * 0.08, -D * 0.28, H * 0.1] : [H * 0.06, -D * 0.42, H * 0.08]
    globes.push({ p: heroP, r: heroR, split: true })
    for (let i = 1; i < nG; i++) {
      const a = a0 + i * GOLDEN, r = H * mix(0.145, 0.072, i / nG) * rng.range(0.85, 1.15)
      let p
      if (kind === 'chain') { const t = i / nG; p = [Math.cos(a0 + t * 2.4) * H * 0.24 * t, -D * mix(0.24, 0.92, t), Math.sin(a0 + t * 2.4) * H * 0.24 * t] }
      else if (kind === 'nest') { p = [Math.cos(a) * H * rng.range(0.22, 0.48), -D * rng.range(0.2, 0.56), Math.sin(a) * H * rng.range(0.22, 0.48)] }
      else { p = [Math.cos(a) * H * rng.range(0.2, 0.44), -D * rng.range(0.24, 0.82), Math.sin(a) * H * rng.range(0.2, 0.44)] }
      // Nudge clear of earlier globes so the split hero stays unobstructed.
      for (const prev of globes) { const d = dist(p, prev.p), need = (prev.r + r) * (prev.split ? 1.55 : 1.15); if (d < need) p = mad(prev.p, safeDir(sub(p, prev.p), [Math.cos(a), -0.4, Math.sin(a)]), need) }
      if (p[1] > -r * 1.15) p = [p[0], -r * 1.15, p[2]]
      globes.push({ p, r, split: false })
    }
    // Deep branching lit root network below y = 0.
    deepRoots(ctx.fork('deep'), m, foot(H * 0.12), [0, H * 0.01, 0])
    // Glowing mycelial cords stitching every globe together and up to the soil crown.
    const soilHub = [0, H * 0.01, 0]
    m.at()
    globes.forEach((gb, i) => {
      const target = i === 0 ? soilHub : globes[i > 2 && rng.chance(0.5) ? i - 1 : 0].p
      const mid = add(mul(add(gb.p, target), 0.5), [rng.range(-0.08, 0.08) * H, rng.range(-0.06, 0.04) * H, rng.range(-0.08, 0.08) * H])
      const pts = safePath(curve([target, mid, gb.p], ctx.k(12, 6)))
      // Cords are grown as stems round their own line: they swell, but never stretch through the soil or the truffles they join.
      tube(m, pts, { sides: ctx.sides(6), cap: 'none', keepRoot: true, radius: t => H * 0.011 * (1.2 - 0.35 * Math.sin(Math.PI * t)), paint: t => m.root(pts[Math.round(t * (pts.length - 1))], [0, 1, 0], false).bind(0, 0).flex(0, t, i / nG).skin(0.6, 0.7).ink(pal.threadAt(0.2 + t * 0.7)).glow(pal.glow, (0.52 + 0.38 * t) * ctx.lit) })
      if (i > 0) {
        const upPts = safePath(curve([gb.p, [gb.p[0] * 0.65, gb.p[1] * 0.5, gb.p[2] * 0.65], [gb.p[0] * 0.45, H * 0.01, gb.p[2] * 0.45]], ctx.k(10, 5)))
        tube(m, upPts, { sides: 5, cap: 'point', keepRoot: true, radius: t => H * 0.0065 * (1.1 - t * 0.5), paint: t => m.root(upPts[Math.round(t * (upPts.length - 1))], [0, 1, 0], false).bind(0, 0).flex(0, t, (i + 0.5) / nG).skin(0.6, 0.6).ink(pal.threadAt(t)).glow(pal.glow, (0.35 + 0.45 * t) * ctx.lit) })
      }
      truffleGlobe(ctx, m, gb.p, gb.r, { warts: g.warts, split: gb.split, splitDir: [0.46 + rng.range(-0.1, 0.1), 0.24, 0.85], seed: i + rng.range(1, 30), phase: i / nG })
    })
    // Thin soil-line crust pad and quivering sensing antennae above y = 0.
    m.at()
    surface(m, ctx.k(24, 12), 5, (u, v) => {
      const a = u * TAU, r = H * 0.26 * v * (1 + 0.2 * Math.sin(a * 5 + a0))
      return [Math.cos(a) * r, H * 0.025 * (1 - v * v) + 0.004 * H * noise(Math.cos(a) * 4, 1, Math.sin(a) * 4), Math.sin(a) * r]
    }, { loop: true, flip: true, paint: (u, v, p) => m.root([0, 0, 0], [0, 1, 0], false).bind(0, 0).flex(0).skin(0.2, 0.25).ink(pal.stemAt(0.15 + (1 - v) * 0.25), 0.65).glow(pal.glow, (1 - v) * 0.25 * ctx.lit) })
    const nAnt = Math.round(g.antennae)
    for (let i = 0; i < nAnt; i++) {
      const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.3) / nAnt), r0 = H * 0.22 * q
      const base = [Math.cos(a) * r0, H * 0.015, Math.sin(a) * r0]
      const L = H * mix(0.46, 0.22, q) * rng.range(0.8, 1.18), w = H * 0.0075
      const sp = growCurve(rng, base, safeDir([Math.cos(a) * (0.2 + q * 0.55), 1, Math.sin(a) * (0.2 + q * 0.55)]), L, { goal: [Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35], pull: 1.1, wander: 0.32, steps: ctx.k(12, 6), floor: H * 0.01 })
      m.root(base, sp.fs[0].y, true); m.held = true // the antenna, its drop and its side shoots move as one
      tube(m, sp.pts, { sides: 5, cap: 'point', keepRoot: true, radius: t => w * (1.25 - t * 0.85), paint: t => m.bind(0.1, i / nAnt).flex(L * 0.35, t, i / nAnt).skin(0.65, 0.7).ink(pal.threadAt(0.2 + t * 0.8)).glow(pal.glow, (0.25 + t * 0.55) * ctx.lit) })
      m.bind(0.1, i / nAnt)
      turned(m, sp.top, sp.dir, w * 2.2, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.flex(L * 0.35, 1, i / nAnt).skin(0.85, 0.95).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * ctx.lit) })
      if (i % 2 === 0) for (const s of [-1, 1]) {
        const fMid = sp.fs[Math.round(sp.fs.length * 0.68)], sideD = safeDir(add(mul(fMid.y, 0.7), mul(fMid.x, s * 0.72)))
        turned(m, fMid.o, sideD, w * 1.15, [[0.8, 0], [0.45, 4], [1.1, 6.2], [0, 7.2]], { sides: 5, paint: v => m.flex(L * 0.35, 0.68, i / nAnt).skin(0.8, 0.9).ink(pal.nubAt(v)).glow(pal.glow2, v * 0.85 * ctx.lit) })
      }
      m.held = false
    }
    m.at()
  },
})

defineFamily({
  id: 'fingerdark', poster: 701, name: 'Fingerdarks', habitat: 'rot', echo: 'dead man’s fingers and earth tongues',
  about: 'Knuckled clubs and forked digits pushing up in leaning groups, charcoal velvet below and dusted with pale lit tips.',
  height: [0.28, 1.8], skins: { plain: 4, mottled: 3, banded: 1 }, roots: { sprawl: 2, web: 2, none: 1 },
  nouns: ['finger', 'knuckle', 'tongue', 'club', 'hand'],
  genes: {
    digits: [5, 14, 9, 'Digits', 'shape'], forks: [0.15, 0.85, 0.45, 'Forking', 'shape'],
    knuckles: [2, 5, 3, 'Knuckles', 'shape'], lean: [0.15, 0.75],
    shy: [-0.85, -0.2], restless: [0.22, 0.65], breath: [0.3, 0.72], run: [0.4, 0.85], signal: [0.15, 0.42], tempo: [0.12, 0.28],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['hand', 'bundle', 'tongues', 'antler']))
    const a0 = rng.range(0, TAU), n = kind === 'antler' ? Math.min(7, Math.round(g.digits)) : Math.round(g.digits)
    const leanGoal = safeDir([Math.cos(a0) * g.lean * 0.55, 1, Math.sin(a0) * g.lean * 0.55])
    const flat = kind === 'tongues' ? rng.range(0.36, 0.56) : 1
    // Dark stromatic base crust fusing the erupting fingers.
    stock.roots(ctx, m, foot(H * 0.14))
    m.at()
    surface(m, ctx.k(24, 12), 7, (u, v) => {
      const a = u * TAU, b = v * Math.PI * 0.5, r = H * 0.19 * Math.sin(b) * (1 + 0.2 * Math.sin(a * 5 + a0))
      return [Math.cos(a) * r, H * 0.08 * Math.cos(b) + H * 0.005, Math.sin(a) * r]
    }, { loop: true, flip: true, paint: (u, v, p) => m.root([0, 0, 0], [0, 1, 0], false).bind(0, 0).flex(0).skin(0.18, 0.2).ink(scaleRgb(pal.base, 0.55), ctx.ground(p)).glow() })
    for (let i = 0; i < n; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / n), a = kind === 'hand' ? a0 + (i / Math.max(1, n - 1) - 0.5) * 2.4 : a0 + i * GOLDEN
      const spreadR = H * mix(0.02, kind === 'hand' ? 0.14 : 0.17, q)
      const base = [Math.cos(a) * spreadR, H * 0.01, Math.sin(a) * spreadR]
      const L = H * mix(0.98, 0.44, Math.pow(q, 0.9)) * rng.range(0.82, 1.12)
      const r0 = H * (kind === 'tongues' ? rng.range(0.048, 0.072) : kind === 'antler' ? rng.range(0.032, 0.05) : rng.range(0.044, 0.068)) * mix(1.08, 0.72, q)
      // Outer digits splay slightly at the foot, then curve back together toward leanGoal.
      const startD = safeDir(add([Math.cos(a) * q * 0.42, 1, Math.sin(a) * q * 0.42], mul(leanGoal, 0.35)))
      const goalD = safeDir(add(leanGoal, [-Math.cos(a) * q * 0.16, 0.25, -Math.sin(a) * q * 0.16]))
      const shouldFork = kind === 'antler' ? rng.chance(0.85) : kind === 'tongues' ? rng.chance(g.forks * 0.4) : rng.chance(g.forks * 0.65)
      darkFinger(ctx, m, base, startD, L, r0, { knuckles: Math.round(g.knuckles), flat, fork: shouldFork, leanTo: goalD, seed: i + rng.range(1, 40), phase: i / n })
    }
    m.at()
  },
})

defineFamily({
  id: 'ringwalk', poster: 704, name: 'Ringwalks', habitat: 'rot', echo: 'fairy rings',
  about: 'A walking ring or spiral of mushrooms of one kind, largest on the advancing edge. Braided glowing threads join every stalk beneath the ground while light orbits the ring.',
  height: [0.4, 2.2], skins: { plain: 3, mottled: 2, banded: 2 }, roots: { none: 1 },
  nouns: ['ring', 'circle', 'march', 'dance', 'round'],
  genes: {
    caps: [14, 28, 20, 'Mushrooms', 'shape'], spread: [0.45, 1], deep: [0.18, 0.36],
    ring: [0.85, 1], run: [0, 0.12], wave: [0.35, 0.85], signal: [0.35, 0.82], breath: [0.15, 0.45],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['ring', 'spiral', 'double', 'horseshoe']))
    const spec = ctx.once('mush', r => ({
      arch: r.pick(['bell', 'parasol', 'chalice', 'dome']),
      stemRatio: r.range(0.66, 0.84), stemW: r.range(0.036, 0.056),
      capR: r.range(0.22, 0.34), capH: r.range(0.38, 0.82),
      ribs: r.int(16, 28), scallop: r.range(0.2, 0.8), lean: r.range(0.16, 0.42), umboGlow: r.chance(0.55),
    }))
    const n = Math.round(g.caps), ringR = H * mix(0.42, 0.72, g.spread), a0 = rng.range(0, TAU), depthY = -H * 0.14 * (g.deep / 0.25)
    const turns = rng.range(1.4, 2.05), arc = TAU * rng.range(0.68, 0.84), nodes = []
    if (kind === 'spiral') {
      for (let i = 0; i < n; i++) {
        const t = i / Math.max(1, n - 1), a = a0 + t * turns * TAU, rr = ringR * mix(0.18, 1.05, Math.pow(t, 0.82))
        nodes.push({ p: [Math.cos(a) * rr, 0, Math.sin(a) * rr], a, out: [Math.cos(a), 0, Math.sin(a)], scale: H * mix(0.28, 1.02, Math.pow(t, 0.85)) * rng.range(0.9, 1.1), phase: t })
      }
    } else if (kind === 'double') {
      const nOut = Math.round(n * 0.62), nIn = n - nOut
      for (let i = 0; i < nOut; i++) {
        const a = a0 + i / nOut * TAU + rng.range(-0.08, 0.08), rr = ringR * rng.range(0.92, 1.08)
        nodes.push({ p: [Math.cos(a) * rr, 0, Math.sin(a) * rr], a, out: [Math.cos(a), 0, Math.sin(a)], scale: H * rng.range(0.76, 1.04), phase: i / nOut })
      }
      for (let i = 0; i < nIn; i++) {
        const a = a0 + (i + 0.5) / nIn * TAU + rng.range(-0.1, 0.1), rr = ringR * rng.range(0.52, 0.68)
        nodes.push({ p: [Math.cos(a) * rr, 0, Math.sin(a) * rr], a, out: [Math.cos(a), 0, Math.sin(a)], scale: H * rng.range(0.32, 0.56), phase: ((i + 0.5) / nIn) % 1 })
      }
    } else if (kind === 'horseshoe') {
      for (let i = 0; i < n; i++) {
        const t = i / Math.max(1, n - 1), a = a0 + t * arc, rr = ringR * (0.85 + 0.25 * Math.sin(Math.PI * t))
        const front = Math.max(0, Math.sin(Math.PI * t))
        nodes.push({ p: [Math.cos(a) * rr, 0, Math.sin(a) * rr], a, out: [Math.cos(a), 0, Math.sin(a)], scale: H * mix(0.34, 1.04, Math.pow(front, 0.72)) * rng.range(0.9, 1.1), phase: t })
      }
    } else {
      // Classic fairy ring: elders walking outward, smaller younger buds just inside the ring.
      const nOut = Math.round(n * 0.68), nIn = n - nOut
      for (let i = 0; i < nOut; i++) {
        const a = a0 + i / nOut * TAU + rng.range(-0.08, 0.08), rr = ringR * rng.range(0.92, 1.08)
        nodes.push({ p: [Math.cos(a) * rr, 0, Math.sin(a) * rr], a, out: [Math.cos(a), 0, Math.sin(a)], scale: H * rng.range(0.78, 1.05), phase: i / nOut })
      }
      for (let i = 0; i < nIn; i++) {
        const a = a0 + (i + 0.4) / nIn * TAU, rr = ringR * rng.range(0.7, 0.85)
        nodes.push({ p: [Math.cos(a) * rr, 0, Math.sin(a) * rr], a, out: [Math.cos(a), 0, Math.sin(a)], scale: H * rng.range(0.32, 0.58), phase: ((i + 0.4) / nIn) % 1 })
      }
    }
    // Mushrooms of one coherent species marching around the ring/spiral.
    // A mushroom whose cap would grow into a neighbour's is made smaller until it stands clear beneath it, or is not grown.
    const grown = [], capOf = q => { const L = q.scale * spec.stemRatio, r = q.scale * spec.capR; return { c: add(q.p, [q.out[0] * spec.lean * L * 0.5, L, q.out[2] * spec.lean * L * 0.5]), r, h: r * spec.capH } }
    for (const q of nodes) {
      const clash = () => { const a = capOf(q); return grown.some(b => Math.hypot(a.c[0] - b.c[0], a.c[2] - b.c[2]) < (a.r + b.r) * 1.05 && Math.abs(a.c[1] - b.c[1]) < (a.h + b.h) * 0.9 + (a.r + b.r) * 0.15) }
      while (clash() && q.scale > H * 0.22) q.scale *= 0.85
      if (clash()) continue
      grown.push(capOf(q))
      ringMushroom(ctx, m, q.p, q.out, q.scale, spec, { ringPhase: ((q.phase % 1) + 1) % 1 })
    }
    // Braided underground glowing ring threads joining every mushroom foot below y = 0.
    const N = ctx.k(64, 24), closed = kind === 'ring' || kind === 'double'
    const ringPts = (rScale, yOff, wob) => Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, a = kind === 'spiral' ? a0 + t * turns * TAU : kind === 'horseshoe' ? a0 + t * arc : a0 + t * TAU
      const baseR = kind === 'spiral' ? ringR * mix(0.18, 1.05, Math.pow(t, 0.82)) : kind === 'horseshoe' ? ringR * (0.85 + 0.25 * Math.sin(Math.PI * t)) : ringR
      const rr = baseR * rScale * (1 + 0.05 * Math.sin(t * 24 + wob))
      return [Math.cos(a) * rr, yOff + Math.sin(t * 18 + wob) * H * 0.022, Math.sin(a) * rr]
    })
    m.at()
    const braids = kind === 'double' ? [[0.6, 0.72, 0.7], [0.92, 0.85, 2.1], [1.03, 1.05, 4.2]] : [[0.84, 0.62, 0], [0.96, 0.88, 2.1], [1.04, 1.08, 4.2]]
    for (let s = 0; s < braids.length; s++) {
      const [rs, yd, wb] = braids[s], pts = safePath(ringPts(rs, depthY * yd, wb))
      // Threads under the soil are stems round their own line: they swell, but never stretch round the ring.
      tube(m, pts, {
        sides: ctx.sides(6), cap: closed ? 'none' : 'point', keepRoot: true,
        radius: t => H * (s === 1 ? 0.014 : 0.0085) * (1 + 0.18 * Math.sin(t * 42 + s)),
        paint: t => m.root(pts[Math.round(t * (pts.length - 1))], [0, 1, 0], false).bind(0, 0).flex(0, t, 0).skin(0.65, 0.75).ink(pal.threadAt(0.25 + 0.6 * (s / 2))).glow(s === 1 ? pal.glow2 : pal.glow, (s === 1 ? 0.9 : 0.65) * ctx.lit),
      })
    }
    // Feeder roots rising from the glowing underground ring straight into each mushroom base, plus advancing outward hyphae.
    for (const q of nodes) {
      const ph = ((q.phase % 1) + 1) % 1, under = [q.p[0] * 0.96, depthY * 0.85, q.p[2] * 0.96]
      const feed = safePath(curve([under, [q.p[0] * 0.98, depthY * 0.4, q.p[2] * 0.98], [q.p[0], H * 0.015, q.p[2]]], 6))
      tube(m, feed, { sides: 5, cap: 'none', keepRoot: true, radius: t => H * 0.009 * (1.2 - t * 0.3), paint: t => m.root(feed[Math.round(t * (feed.length - 1))], [0, 1, 0], false).bind(0, 0).flex(0, t, ph).skin(0.65, 0.7).ink(pal.threadAt(t)).glow(pal.glow, (0.55 + 0.35 * t) * ctx.lit) })
      if (q.scale > H * 0.65) {
        const outTip = add(under, [q.out[0] * ringR * rng.range(0.24, 0.45), rng.range(-0.04, 0.03) * H, q.out[2] * ringR * rng.range(0.24, 0.45)])
        const mid = mad(mul(add(under, outTip), 0.5), [-q.out[2], 0.15, q.out[0]], H * rng.range(-0.05, 0.05))
        const hPts = safePath(curve([under, mid, outTip], 7))
        tube(m, hPts, { sides: 4, cap: 'point', keepRoot: true, radius: t => H * 0.0065 * (1.1 - t * 0.85), paint: t => m.root(hPts[Math.round(t * (hPts.length - 1))], [0, 1, 0], false).bind(0, 0).flex(0, t, ph).skin(0.65, 0.7).ink(pal.threadAt(t)).glow(pal.glow, (0.4 + 0.45 * t) * ctx.lit) })
        m.root(outTip, [0, 1, 0], false); m.held = true
        turned(m, outTip, safeDir(sub(outTip, mid)), H * 0.016, PROFILES.ball, { sides: 6, paint: v => m.bind(0, 0).flex(0, 1, ph).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.92 * ctx.lit) })
        m.held = false
      }
    }
    m.at()
  },
})

defineFamily({
  id: 'sailcap', poster: 703, name: 'Sailcaps', habitat: 'rot', echo: 'parasol mushrooms',
  about: 'Impossibly tall thin stems carrying loose rings and wide scaled parasols that tilt and turn together like sails, draped beneath in delicate skirts of lace.',
  height: [0.9, 4.2], skins: { plain: 3, mottled: 2, banded: 3 }, roots: { web: 2, sprawl: 1, none: 2 },
  nouns: ['parasol', 'sail', 'canopy', 'lace', 'shade'],
  genes: {
    scales: [24, 56, 40, 'Cap scales', 'shape'], lace: [0.18, 0.46, 0.32, 'Lace skirt', 'shape'],
    lean: [0.15, 0.65], spread: [0.25, 0.9],
    wave: [0.55, 1], ring: [0.4, 0.85], restless: [0.35, 0.85], breath: [0.15, 0.4], signal: [0.25, 0.6],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['trio', 'solo', 'grove', 'lean']))
    const sailA = ctx.once('sail', r => r.range(0, TAU)), sailAmt = mix(0.24, 0.56, g.lean)
    const sailDir = safeDir([Math.cos(sailA) * sailAmt, 0.15, Math.sin(sailA) * sailAmt])
    const laceStrands = ctx.once('strands', r => r.int(10, 16)), list = []
    if (kind === 'solo') {
      list.push({ p: [0, 0, 0], sh: H * 0.92, sr: H * 0.015, cr: H * 0.34, bud: false, hero: true })
      const a = sailA + 2.2, d = H * 0.09
      list.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], sh: H * 0.38, sr: H * 0.011, cr: H * 0.22, bud: true, hero: false })
    } else if (kind === 'trio') {
      list.push({ p: [0, 0, 0], sh: H * 0.94, sr: H * 0.0145, cr: H * 0.31, bud: false, hero: true })
      for (const s of [-1, 1]) {
        const a = sailA + s * 1.9 + rng.range(-0.3, 0.3), d = H * rng.range(0.11, 0.19)
        list.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], sh: H * (s < 0 ? 0.72 : 0.54), sr: H * 0.012, cr: H * (s < 0 ? 0.25 : 0.2), bud: false, hero: false })
      }
    } else if (kind === 'lean') {
      const n = rng.int(2, 3)
      for (let i = 0; i < n; i++) {
        const a = sailA + Math.PI + (i - 1) * 0.85, d = H * i * 0.08
        list.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], sh: H * mix(0.96, 0.58, i / n), sr: H * 0.013, cr: H * mix(0.32, 0.21, i / n), bud: false, hero: i === 0 })
      }
    } else {
      const n = rng.int(4, 6)
      for (let i = 0; i < n; i++) {
        const a = sailA + i * GOLDEN, q = i === 0 ? 0 : Math.sqrt(i / n), d = H * q * (0.14 + g.spread * 0.16)
        const bud = i === n - 1 && rng.chance(0.65)
        list.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], sh: H * mix(0.95, 0.36, q) * rng.range(0.88, 1.08), sr: H * mix(0.014, 0.01, q), cr: H * mix(0.28, 0.16, q), bud, hero: i === 0 })
      }
    }
    stock.roots(ctx, m, foot(H * 0.08))
    list.forEach((it, i) => parasolCap(ctx, m, it.p, sailDir, it.sh, it.sr, it.cr, {
      ringAt: rng.range(0.62, 0.8), scaleCount: Math.round(g.scales), laceLen: g.lace, laceStrands, bud: it.bud, phase: i * 0.19, hero: it.hero,
    }))
    m.at()
  },
})

defineFamily({
  id: 'starfall', poster: 703, name: 'Starfalls', habitat: 'rot', echo: 'devil’s fingers and earthstars',
  about: 'Swollen eggs that split along a lit seam and fling out long arched arms studded with glowing beads. Several stages grow together while one egg still waits to break.',
  height: [0.35, 2], skins: { plain: 3, mottled: 3, spotted: 2 }, roots: { web: 3, sprawl: 2, none: 1 },
  nouns: ['star', 'claw', 'egg', 'cage', 'burst'],
  genes: {
    arms: [4, 8, 6, 'Arched arms', 'shape'], spread: [0.35, 1],
    armReach: [2.4, 4.2, 3.3, 'Arm reach', 'shape'],
    restless: [0.45, 1.1], wave: [0.4, 0.9], ring: [0.4, 0.85], throb: [0.3, 0.7], tempo: [0.18, 0.42], beat: [0.25, 0.65], run: [0.4, 0.85],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['clutch', 'bloom', 'arch', 'crown']))
    const nArms = Math.round(g.arms), a0 = rng.range(0, TAU), baseR = H * 0.155
    const group = []
    if (kind === 'bloom') {
      group.push({ p: [0, 0, 0], r: baseR * 1.18, stage: 2, arms: nArms, len: g.armReach * 1.05 })
      // One intact lit-seam egg and one emerging cage nestled beside the adult.
      group.push({ p: [Math.cos(a0) * baseR * 2.1, 0, Math.sin(a0) * baseR * 2.1], r: baseR * 0.86, stage: 0, arms: nArms, len: g.armReach })
      group.push({ p: [Math.cos(a0 + 2.3) * baseR * 2.3, 0, Math.sin(a0 + 2.3) * baseR * 2.3], r: baseR * 0.82, stage: 1, arms: Math.max(4, nArms - 1), len: g.armReach * 0.88 })
    } else if (kind === 'arch') {
      group.push({ p: [-baseR * 0.85, 0, 0], r: baseR * 1.05, stage: 2, arms: nArms, len: g.armReach })
      group.push({ p: [baseR * 1.1, 0, baseR * 0.7], r: baseR * 0.94, stage: 1, arms: nArms, len: g.armReach * 0.95 })
      group.push({ p: [baseR * 0.4, 0, -baseR * 1.6], r: baseR * 0.84, stage: 0, arms: nArms, len: g.armReach })
      group.push({ p: [-baseR * 1.5, 0, baseR * 1.4], r: baseR * 0.62, stage: 0, arms: nArms, len: g.armReach })
    } else if (kind === 'crown') {
      group.push({ p: [0, 0, 0], r: baseR * 1.12, stage: 2, arms: Math.min(8, nArms + 1), len: g.armReach * 1.1 })
      for (let i = 0; i < 3; i++) {
        const a = a0 + i * 2.1, d = baseR * rng.range(1.9, 2.6)
        group.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], r: baseR * rng.range(0.68, 0.88), stage: i === 0 ? 0 : i === 1 ? 1 : 2, arms: Math.max(4, nArms - 1), len: g.armReach * 0.78 })
      }
    } else {
      // Clutch of all stages: unfurled adult, hatching cage, young unfurled, intact egg with lit seam.
      group.push({ p: [0, 0, 0], r: baseR * 1.1, stage: 2, arms: nArms, len: g.armReach })
      group.push({ p: [Math.cos(a0) * baseR * 2.0, 0, Math.sin(a0) * baseR * 2.0], r: baseR * 0.88, stage: 1, arms: Math.max(4, nArms - 1), len: g.armReach * 0.86 })
      group.push({ p: [Math.cos(a0 + 2.2) * baseR * 1.85, 0, Math.sin(a0 + 2.2) * baseR * 1.85], r: baseR * 0.82, stage: 0, arms: nArms, len: g.armReach })
      if (rng.chance(0.65)) group.push({ p: [Math.cos(a0 + 4.3) * baseR * 2.4, 0, Math.sin(a0 + 4.3) * baseR * 2.4], r: baseR * 0.72, stage: 2, arms: Math.max(4, nArms - 2), len: g.armReach * 0.72 })
    }
    stock.roots(ctx, m, foot(baseR * 1.1))
    group.forEach((it, i) => starfallEgg(ctx, m, it.p, it.r, { stage: it.stage, nArms: it.arms, armLen: it.len, spread: g.spread, seed: i + rng.range(1, 40), phase: i * 0.27 }))
    m.at()
  },
})
