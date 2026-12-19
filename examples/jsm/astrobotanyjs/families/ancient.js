// Families of team ancient: alien answers to ferns, clubmosses, liverworts, water ferns, mosses, vines and rock lichens.
import { defineFamily } from './registry.js'
import { add, clamp, cross, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { arm } from '../parts/arms.js'
import { ride } from '../parts/ride.js'
import { ball } from '../parts/swell.js'
import {
  antlerFrond, carpetBase, carpetBeadCluster, carpetClump, carpetCrust, carpetTrumpet, clubTuft,
  asStem, diamondTube, eggBeater, forkedWhorl, gemCup, holdfast, hornHost, miniCoralTuft, pixieCup,
  raftPad, renderHost, resurrectRosette, ruinHost, shieldFrond, sporeThread, starTuft,
  stigmariaRoots, stoneBoulder, stoneCrust, stoneCup, strobilus, thallusRibbon, vineLeaf,
  wortParasol,
} from '../parts/ancient.js'

// ============================================================================
// 1. HORNFERNS — shingled ribbed clasping shields round a trunk or floating stone,
//    pouring multi-forked felted edge-lit antlers out below and around them.
// ============================================================================
defineFamily({
  id: 'hornfern', poster: 401, name: 'Hornferns', habitat: 'sky', echo: 'staghorn ferns',
  about: 'Broad, veined, ribbed shield fronds overlapping like shingles round a weathered snag or floating stone, while felted, edge-lit forked antlers pour out below and around them.',
  height: [0.9, 5.2], skins: { plain: 3, mottled: 3, marbled: 2, banded: 1 }, nouns: ['horn', 'antler', 'shield', 'plume', 'crest'],
  genes: {
    arms: [5, 11, 8, 'Antlers', 'shape'], shields: [5, 9, 7, 'Shields', 'shape'], tiers: [2, 3],
    spread: [0.3, 0.9], droop: [0.4, 1], curl: [0.1, 0.8], felt: [0.3, 1, 0.75, 'Edge felt', 'cover'],
    tendrils: [4, 14], tendrilLength: [0.5, 1.3],
    breath: [0.15, 0.5], restless: [0.2, 0.7], shy: [0.2, 0.8], run: [0.4, 0.9], wave: [0.2, 0.6], signal: [0.15, 0.45], veins: [0.3, 0.8], tempo: [0.12, 0.3],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['snag', 'pillar', 'float', 'arch']))
    const S = hornHost(H, rng, kind), o = rng.range(0, 60)
    renderHost(ctx, m, S, { cell: H / (ctx.detail > 0.6 ? 52 : 24), o, wood: S.wood, cut: S.cut, strata: S.wood ? 0 : 0.5 })
    const lobes = ctx.once('lobes', r => r.int(4, 6)), nShields = Math.max(5, Math.round(g.shields))

    S.seats.forEach((seat, si) => {
      const yUp = seat.axis ?? [0, 1, 0]
      const rawZ = sub(seat.front ?? seat.d, mul(yUp, dot(seat.front ?? seat.d, yUp)))
      const zOut = len(rawZ) > 1e-4 ? norm(rawZ) : [1, 0, 0]
      const xSide = norm(cross(yUp, zOut))
      const hostR = seat.hostR ?? S.R * 0.85

      // Broad, veined, ribbed clasping shields shingled cleanly from oldest back-flanks to freshest front collar!
      const layerCount = si === 0 ? nShields : Math.max(4, Math.round(nShields * 0.72))
      for (let i = 0; i < layerCount; i++) {
        const age = 1 - i / Math.max(1, layerCount - 1)
        const sideSign = i % 2 === 0 ? 1 : -1
        const yawOff = i === layerCount - 1
          ? rng.range(-0.16, 0.16)
          : sideSign * mix(0.28, 1.92, age ** 0.95) + rng.range(-0.1, 0.1)
        const shZ = norm(add(mul(zOut, Math.cos(yawOff)), mul(xSide, Math.sin(yawOff))))
        const shX = norm(cross(yUp, shZ))
        // Step outward cleanly per shingle layer so every distinct frond margin overlaps without tangling.
        const wrapR = hostR + (1 - age) * seat.r * 0.18
        const yOff = (0.34 - age * 0.42) * seat.r * 0.22
        const off = add(mad(seat.center, shZ, wrapR), mul(yUp, yOff))
        const shSize = seat.r * mix(0.86, 1.16, age * 0.6 + (1 - age) * 0.4) * rng.range(0.92, 1.08)
        shieldFrond(ctx, m, { o: off, x: shX, y: yUp, z: shZ }, shSize, {
          age, lobes, wrapR, phase: (si * 0.31 + i / layerCount) % 1, heroVeins: i >= layerCount - 3,
        })
      }

      // Velvety mossy growing-heart cushion tucked under the lower front shingle cleft where antlers emerge.
      const bud = add(mad(seat.center, zOut, hostR + seat.r * 0.2), mul(yUp, -seat.r * 0.22))
      m.at().bind(0.05, si * 0.3)
      turned(m, bud, norm(add(zOut, [0, -0.35, 0])), seat.r * 0.13, PROFILES.bead, {
        sides: ctx.sides(8),
        paint: v => m.flex(0).skin(0.75, 0.22).ink(pal.stemAt(0.18 + v * 0.45), 0.48 + 0.52 * v).glow(pal.glow, v * 0.38 * ctx.lit),
      })

      // Multi-forked felted antler fronds pouring out BELOW and AROUND the shingled shield basket!
      const nAnt = Math.max(5, Math.round(g.arms * (si === 0 ? 1.15 : 0.68)))
      for (let i = 0; i < nAnt; i++) {
        const q = nAnt > 1 ? i / (nAnt - 1) * 2 - 1 : 0, aq = Math.abs(q)
        const az = q * mix(0.86, 1.38, g.spread) + rng.range(-0.1, 0.1)
        const radDir = norm(add(mul(zOut, Math.cos(az)), mul(xSide, Math.sin(az))))
        const tangDir = norm(cross(yUp, radDir))
        // Anchor antlers along a lower-and-flanking horseshoe tucked under the inner shield rim.
        const antRoot = add(
          mad(seat.center, radDir, hostR + seat.r * mix(0.2, 0.12, aq)),
          mul(yUp, -seat.r * mix(0.28, 0.12, aq) + rng.range(-0.04, 0.04) * seat.r),
        )
        const pitch = aq < 0.52
          ? mix(-0.36, -0.04, aq * 2) + rng.range(-0.12, 0.12)
          : mix(-0.16, 0.26, rng.next())
        const d = norm(add(radDir, mul(yUp, pitch)))
        const antL = Math.min(
          Math.max(H * 0.26, antRoot[1] * 1.18),
          H * mix(0.68, 0.44, aq * 0.65) * (si === 0 ? 1 : 0.72) * rng.range(0.86, 1.16),
        )
        const antW = seat.r * rng.range(0.16, 0.24)
        const antDepth = ctx.detail > 0.3 ? (g.tiers >= 3 || aq < 0.55 || i % 2 === 0 ? 3 : 2) : 2
        antlerFrond(ctx, m, antRoot, d, tangDir, antL, antW, {
          depth: antDepth, droop: g.droop, spread: g.spread, curl: g.curl, felt: g.felt,
          phase: (i / nAnt + si * 0.25) % 1,
        })
      }

      // Trailing mist-roots hanging beneath the nest (lush under floating stone or arch). Each grows out of the host itself,
      // and under a floating stone every other one hangs all the way down and moors it to the soil.
      const roots = Math.round(g.tendrils * (S.floating ? (si === 0 ? 1 : 0.45) : 0.45))
      for (let i = 0; i < roots; i++) {
        const a = i / Math.max(1, roots) * TAU + rng.range(-0.2, 0.2)
        const at = S.pull(S.floating
          ? [Math.cos(a) * S.R * 0.6, S.center[1] - S.R * 1.15, Math.sin(a) * S.R * 0.6]
          : add(mad(seat.center, zOut, hostR + seat.r * 0.08), add(mul(xSide, Math.cos(a) * seat.r * 0.36), mul(yUp, -seat.r * 0.42))))
        const base = mad(at.p, at.n, -H * (S.floating ? 0.02 : 0.008)), moor = S.floating && si === 0 && i % 2 === 0
        const maxDrop = Math.max(H * 0.08, base[1] - H * 0.04)
        const rLen = moor ? base[1] * 1.12 : Math.min(maxDrop, H * 0.44 * g.tendrilLength * rng.range(0.45, 1.05))
        m.at().bind(0.05, i / Math.max(1, roots))
        arm(ctx, m, base, norm([Math.cos(a) * 0.26, -1, Math.sin(a) * 0.26]), rLen, H * 0.0045, {
          kind: i % 3 === 0 ? 'bead' : 'thread', phase: a / TAU, pull: 2.6, wob: moor ? 0.12 : 0.22, sway: moor ? 0.03 : 0.24,
        })
      }
    })
    m.at()
  },
})

// ============================================================================
// 2. CLUBTOWERS — coal-age giant clubmosses: diamond-scarred poles, forked grass crowns, huge cones (10-40 m)
// ============================================================================
defineFamily({
  id: 'clubtower', poster: 402, name: 'Clubtowers', habitat: 'canopy', echo: 'the giant clubmosses of the coal age',
  about: 'Colossal poles embossed in spiral diamond leaf-scars, rising from forked prop-roots into balanced Y-forked crowns of grass-like plumes and massive glowing spore cones.',
  height: [10, 40], stem: { diamond: 1 }, tip: { strobilus: 1 }, skins: { plain: 4, banded: 2, mottled: 2 }, nouns: ['tower', 'scale', 'mast', 'spire', 'column'],
  genes: {
    girth: [0.022, 0.045], tiers: [2, 3], spread: [0.35, 0.85], lean: [0, 0.22], wander: [0.06, 0.26],
    coneSize: [0.028, 0.052, 0.038, 'Cone size', 'tips'], leafCover: [0.6, 1.4, 1, 'Grass plumes', 'cover'],
    breath: [0.3, 0.75], tempo: [0.08, 0.2], run: [0.6, 1], train: [2.5, 5], signal: [0.15, 0.4], veins: [0.35, 0.85], spark: [0.15, 0.45], beat: [0, 0.2],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['dichotom', 'twinpole', 'candelabra', 'grove']))
    const G = new Grower(rng), rBase = H * g.girth * (kind === 'twinpole' ? 1.3 : 1)
    const cones = [], tufts = []
    const addDichotom = (fromNode, dir, L, rad, level, maxLevel, yaw0) => {
      const last = level >= maxLevel
      const splitAngle = mix(0.32, 0.68, g.spread) * (level === 0 ? 1 : 0.85) * rng.range(0.85, 1.15)
      const side = norm(rotate(perp(dir), dir, yaw0))
      for (const sg of [-1, 1]) {
        const d = norm(add(mul(dir, Math.cos(splitAngle)), mul(side, sg * Math.sin(splitAngle))))
        const segL = L * rng.range(0.86, 1.14), rNext = rad * (last ? 0.56 : 0.72)
        const limb = G.limb(fromNode.p, d, segL, {
          r0: rad * 0.92, r1: rNext, steps: last ? 6 : 8, wander: g.wander * 0.6,
          rise: last ? 0.55 : 0.38, depth: level + 1, from: fromNode, tip: last,
        })
        if (last || level >= maxLevel - 1) tufts.push(limb)
        const end = limb.nodes[limb.nodes.length - 1]
        if (last) {
          cones.push({ node: end, dir: limb.dir, r: rNext, hang: kind !== 'twinpole' || rng.chance(0.55) })
        } else {
          if (level === 0 && kind === 'candelabra') cones.push({ node: end, dir: limb.dir, r: rNext * 1.15, hang: true })
          addDichotom(end, limb.dir, L * 0.76, rNext, level + 1, maxLevel, yaw0 + Math.PI * 0.5 + rng.range(-0.25, 0.25))
        }
      }
    }
    const buildPole = (foot, leanDir, hPole, r0, forkFrac, maxLevel) => {
      const trunk = G.limb(foot, leanDir, hPole * forkFrac, {
        r0, r1: r0 * (kind === 'twinpole' ? 0.68 : 0.54), steps: 18, wander: g.wander * 0.3,
        flare: 0.95, rise: 0.25, depth: 0, tip: false,
      })
      const top = trunk.nodes[trunk.nodes.length - 1]
      if (kind === 'twinpole') {
        // Massive Sigillaria twin or triple club-heads.
        addDichotom(top, trunk.dir, hPole * (1 - forkFrac) * 0.95, top.r, 0, Math.min(1, g.tiers - 1), rng.range(0, TAU))
      } else {
        addDichotom(top, trunk.dir, hPole * (1 - forkFrac) * (maxLevel >= 2 ? 0.48 : 0.78), top.r, 0, maxLevel, rng.range(0, TAU))
      }
      if (kind === 'candelabra') {
        for (let i = 0; i < 3; i++) {
          const t = mix(0.48, 0.74, i / 2), f = G.at(trunk, t), a = i * GOLDEN + rng.range(0, 1)
          const armL = hPole * mix(0.16, 0.26, g.spread), outD = norm([Math.cos(a), 0.32, Math.sin(a)])
          const b = G.limb(f.p, outD, armL, { r0: f.r * 0.48, r1: f.r * 0.24, steps: 7, wander: g.wander * 0.4, rise: 0.75, depth: 1, from: f, tip: true })
          tufts.push(b)
          const e = b.nodes[b.nodes.length - 1]
          cones.push({ node: e, dir: b.dir, r: e.r * 1.35, hang: true })
        }
      }
    }
    if (kind === 'grove') {
      const poles = rng.int(2, 3)
      for (let i = 0; i < poles; i++) {
        const a = i / poles * TAU + rng.range(-0.3, 0.3), sc = i === 0 ? 1 : rng.range(0.66, 0.86)
        const off = [Math.cos(a) * rBase * (i ? 1.4 : 0), 0, Math.sin(a) * rBase * (i ? 1.4 : 0)]
        buildPole(off, norm([Math.cos(a) * (0.04 + g.lean * 0.5), 1, Math.sin(a) * (0.04 + g.lean * 0.5)]), H * sc, rBase * sc * 0.86, rng.range(0.62, 0.72), 2)
      }
    } else {
      const la = rng.range(0, TAU)
      buildPole([0, 0, 0], norm([Math.cos(la) * g.lean * 0.28, 1, Math.sin(la) * g.lean * 0.28]), H, rBase, kind === 'twinpole' ? rng.range(0.74, 0.82) : rng.range(0.56, 0.66), g.tiers)
    }
    const sk = G.done()
    // Dichotomous horizontal Stigmaria prop-roots.
    stigmariaRoots(ctx, m, rBase, H)
    // Diamond-scarred scale-tree bark on every pole and fork.
    const scales = rng.int(10, 15)
    for (const l of sk.limbs) {
      diamondTube(ctx, m, l, {
        sides: l.depth === 0 ? 30 : l.depth === 1 ? 16 : 10,
        dense: l.depth === 0 ? 7 : 3,
        scaleCount: l.depth === 0 ? scales : Math.max(6, Math.round(scales * 0.6)),
        glowScars: l.depth === 0 ? 0.65 : 0.45,
      })
    }
    // Dense grass-like linear microphyll leaf plumes along upper forks and terminal clubs.
    const tuftDensity = g.leafCover * Math.min(1, 10 / Math.max(4, tufts.length))
    for (const l of tufts) {
      clubTuft(ctx, m, l, {
        leafLen: H * (kind === 'twinpole' ? 0.095 : 0.068),
        leafWidth: H * (kind === 'twinpole' ? 0.0085 : 0.0062),
        density: tuftDensity,
        from: l.depth <= 1 ? 0.4 : 0.1,
      })
    }
    // Huge overlapping-scale coal-age spore cones (strobili) dangling from crown forks and tips.
    const maxCones = Math.min(cones.length, ctx.detail > 0.3 ? 14 : 6)
    const step = Math.max(1, Math.floor(cones.length / Math.max(1, maxCones)))
    for (let i = 0; i < cones.length; i += step) {
      const c = cones[i], coneR = Math.max(c.r * 1.45, H * g.coneSize * rng.range(0.82, 1.18))
      m.at().bind(c.node.flex, c.node.phase)
      strobilus(ctx, m, frame(c.node.p, c.dir), coneR, {
        hang: c.hang, length: rng.range(2.6, 3.8), phase: i / Math.max(1, cones.length),
      })
    }
    m.at()
  },
})

// ============================================================================
// 3. UMBRELLAWORTS — lobed ground ribbons, palm-tree parasols, toothed gem cups full of lit discs
// ============================================================================
defineFamily({
  id: 'umbrellawort', poster: 403, name: 'Umbrellaworts', habitat: 'meadow', echo: 'liverworts',
  about: 'Fleshy forked ribbons spread flat over damp earth, raising fluted palm-tree parasols and toothed splash-cups brimming with glowing spore discs.',
  height: [0.22, 1.4], skins: { plain: 3, mottled: 3, spotted: 2 }, nouns: ['wort', 'parasol', 'chalice', 'thallus', 'shade'],
  genes: {
    arms: [4, 8, 6, 'Lobes', 'shape'], spread: [0.45, 1],
    parasols: [6, 14, 10, 'Parasols', 'tips'], cups: [5, 12, 8, 'Gem cups', 'tips'],
    rays: [7, 12, 9, 'Parasol rays', 'tips'],
    breath: [0.15, 0.45], beat: [0.2, 0.55], tempo: [0.15, 0.35], ring: [0.4, 0.9], spark: [0.4, 0.9], wave: [0.3, 0.7], signal: [0.2, 0.55], restless: [0.1, 0.4],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['rosette', 'cascade', 'fan', 'atoll']))
    const R = H * mix(0.62, 0.95, g.spread), thick = H * 0.048, ribbonW = H * 0.125
    const spots = [], ribbons = [], o = rng.range(0, 60)
    // Gentle organic ground-hummock height so overlapping lobes drape cleanly one above another.
    const hill = (x, z) => {
      const q = Math.hypot(x, z) / (R || 1)
      return kind === 'cascade' ? H * 0.18 * smooth(-0.6, 0.8, x / R) * (1 - smooth(0.95, 1.3, q)) : kind === 'atoll' ? H * 0.09 * Math.sin(clamp(q) * Math.PI) : H * 0.08 * (1 - clamp(q * q))
    }
    const floorAt = (x, z, layer) => Math.max(0.004 * H, hill(x, z) + layer * thick * 0.42 + noise(x / R * 4 + o, 0.5, z / R * 4) * thick * 0.35)
    const soil = () => -H * 0.003 // each lobe's underside comes down to the earth: no lobe hangs over the hummock in the air
    const growLobe = (p0, ang, L, w, level, s0, ph) => {
      const N = ctx.k(10, 5), pts = []
      let x = p0[0], z = p0[2], a = ang
      for (let i = 0; i <= N; i++) {
        const y = floorAt(x, z, level)
        pts.push([x, y, z])
        a += (kind === 'atoll' ? 0.38 / N : 0) + noise(x / R * 5 + o, level, z / R * 5) * 0.16
        x += Math.cos(a) * L / N; z += Math.sin(a) * L / N
      }
      const s1 = Math.min(1, s0 + (level === 0 ? 0.52 : 0.48))
      thallusRibbon(ctx, m, pts, w, w * (level ? 0.85 : 1.08), thick * (1 - level * 0.16), { phase: ph, s0, s1, floor: soil })
      const rb = { pts, w, ph, level }; ribbons.push(rb)
      // Candidate midrib anchors for parasols and gem cups.
      for (const frac of [0.35, 0.72, 0.92]) {
        const k = Math.min(N - 1, Math.round(frac * N)), v = k / N, q = pts[k], d = norm(sub(pts[k + 1], pts[Math.max(0, k - 1)])) // never the lobe's very tip
        // Just under the floor of the midrib groove, so a stalk or cup stands in the lobe.
        spots.push({ p: [q[0], q[1] + thick * (1 - level * 0.16) * Math.sin(Math.PI * v) ** 0.28 * 0.5, q[2]], dir: [d[0], 0, d[2]], level, frac, ph, rb, w: w * mix(1, level ? 0.85 : 1.08, v) * Math.sin(Math.PI * v) ** 0.28 })
      }
      if (level < 2) {
        const end = pts[N], split = rng.range(0.36, 0.58)
        for (const sg of [-1, 1]) growLobe(end, a + sg * split, L * rng.range(0.62, 0.82), w * 0.86, level + 1, s1, ph + sg * 0.08)
      }
    }
    const mainLobes = Math.round(g.arms), a0 = rng.range(0, TAU)
    for (let i = 0; i < mainLobes; i++) {
      const a = kind === 'fan' ? mix(-1.05, 1.05, i / Math.max(1, mainLobes - 1)) + a0 : a0 + i / mainLobes * TAU + rng.range(-0.18, 0.18)
      const startR = kind === 'atoll' ? R * 0.32 : R * 0.05
      growLobe([Math.cos(a) * startR, 0.01 * H, Math.sin(a) * startR], a + (kind === 'atoll' ? 0.55 : 0), R * 0.46 * rng.range(0.85, 1.15), ribbonW * rng.range(0.85, 1.15), 0, 0, i / mainLobes)
    }
    // Delicate translucent anchoring rhizoids peeking beneath outer ribbon rims.
    for (let i = 0; i < ribbons.length; i += 2) {
      // They leave from inside the lobe a little short of its tip, where it is still wide, not from the air beside it.
      const rb = ribbons[i], n = rb.pts.length - 1, end = rb.pts[n], prev = rb.pts[n - 1], inner = [prev[0], prev[1] + thick * 0.25, prev[2]]
      const dir = norm(sub(end, prev)), side = perp(dir)
      for (const sg of [-1, 1]) {
        const p0 = add(inner, mul(side, sg * rb.w * 0.4)), p1 = [p0[0] + dir[0] * rb.w * 0.35 + side[0] * sg * rb.w * 0.25, 0.003 * H, p0[2] + dir[2] * rb.w * 0.35 + side[2] * sg * rb.w * 0.25]
        m.at().bind(0.02, rb.ph)
        tube(m, [p0, [mix(p0[0], p1[0], 0.5), p0[1] * 0.5, mix(p0[2], p1[2], 0.5)], p1], {
          sides: 4, cap: 'point', radius: t => H * 0.006 * (1.2 - t),
          paint: t => m.flex(H * 0.02, t, rb.ph).skin(0.8, 0.5).ink(pal.threadAt(t)).glow(pal.glow, t * 0.35 * ctx.lit),
        })
      }
    }
    // Palm-tree parasols rising from the thallus notches.
    const used = [], heads = [], nParasols = Math.round(g.parasols), rayCount = Math.round(g.rays)
    const pStyle = ctx.once('parasol', r => r.pick(['palm', 'palm', 'mixed', 'disc']))
    for (let i = 0; i < nParasols && spots.length; i++) {
      const sp = spots[Math.floor(i / nParasols * spots.length)]
      if (used.some(u => dist(u, sp.p) < H * 0.14)) continue
      used.push(sp.p)
      const q = clamp(Math.hypot(sp.p[0], sp.p[2]) / R)
      let stalkH = H * mix(0.86, 0.44, q) * rng.range(0.82, 1.15)
      const headR = H * mix(0.22, 0.13, q) * rng.range(0.86, 1.16)
      // Heads never grow into each other: one that would drops beneath its neighbour, clear of its stalk, or is not grown.
      const top = h => [sp.p[0] + sp.dir[0] * h * 0.1, sp.p[1] + h, sp.p[2] + sp.dir[2] * h * 0.1]
      const clash = o => { const c = top(stalkH), dh = Math.hypot(c[0] - o.c[0], c[2] - o.c[2]); return dh < (headR + o.r) * 1.08 && Math.abs(c[1] - o.c[1]) < (headR + o.r) * 0.5 ? dh : -1 }
      for (const o of heads) { const dh = clash(o); if (dh < 0) continue; stalkH = dh < Math.max(headR, o.r) * 1.15 ? 0 : Math.min(stalkH, o.c[1] - (headR + o.r) * 0.5 - sp.p[1]) }
      if (stalkH < H * 0.12 || heads.some(o => clash(o) >= 0)) continue
      heads.push({ c: top(stalkH), r: headR })
      const style = pStyle === 'mixed' ? (i % 3 === 0 ? 'disc' : 'palm') : pStyle
      wortParasol(ctx, m, sp.p, sp.dir, stalkH, headR, { style, rays: rayCount, phase: i / nParasols })
    }
    // Toothed splash-cups brimming with tilted glowing gemmae discs along the midribs.
    const nCups = Math.round(g.cups), cups = []
    for (let i = 0; i < nCups && spots.length; i++) {
      const tilt = norm([rng.range(-0.15, 0.15), 1, rng.range(-0.15, 0.15)]), size = H * rng.range(0.065, 0.115), j0 = Math.floor(i * 1.618 * spots.length / nCups) + 1
      // On the midrib itself, its rim inside the lobe's raised margin, clear of every stalk, every other cup's rim and any lobe
      // lying across it: a crowded spot passes the cup on to the next.
      let sp, cupP, cupR
      for (let t = 0; t < spots.length && !sp; t++) {
        const s = spots[(j0 + t) % spots.length], r = Math.min(size, s.w * 0.8), p = s.p
        const over = ribbons.some(rb => rb !== s.rb && rb.pts.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < r * 0.8 + rb.w * 0.4))
        if (!over && !used.some(u => dist(u, p) < Math.max(H * 0.09, r * 1.3)) && !cups.some(c => dist(c.p, p) < (c.r + r) * 1.2)) { sp = s; cupP = p; cupR = r }
      }
      if (!sp) continue
      used.push(cupP); cups.push({ p: cupP, r: cupR })
      gemCup(ctx, m, cupP, tilt, cupR, {
        teeth: rng.int(11, 16), discs: rng.int(7, 13), phase: i / nCups,
      })
    }
    m.at()
  },
})

// ============================================================================
// 4. RAFTFERNS — quilted water-repelling pads, egg-beater hairs, long lit hanging roots (raised so roots show!)
// ============================================================================
defineFamily({
  id: 'raftfern', poster: 404, name: 'Raftferns', habitat: 'reef', water: false, echo: 'floating ferns',
  about: 'A buoyant island of quilted, water-repelling pads bristling with egg-beater hairs that trap a silver film of air, while long luminous feather-roots drift underneath.',
  height: [0.45, 2.4], skins: { plain: 3, mottled: 3, spotted: 2 }, nouns: ['raft', 'pad', 'float', 'carpet', 'drift'],
  genes: {
    pads: [9, 20, 14, 'Pads', 'shape'], spread: [0.35, 1], quilts: [5, 9, 7, 'Quilting', 'shape'],
    tendrils: [16, 32], tendrilLength: [0.65, 1.3],
    hover: [0.3, 0.7], roam: [0.05, 0.22], roll: [0, 0], spin: [0, 0.05],
    breath: [0.1, 0.4], run: [0.5, 1], dots: [0.3, 0.8], spark: [0.3, 0.7], signal: [0.2, 0.5], restless: [0.15, 0.5],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['archipelago', 'chain', 'lilypad', 'atoll']))
    const raftY = H * 0.64, R = H * mix(0.42, 0.68, g.spread), nPads = Math.round(g.pads), quilts = Math.round(g.quilts)
    ctx.body = { c: [0, raftY, 0], r: R * 1.15 }
    const pads = []
    if (kind === 'chain') {
      // Paired Salvinia pads along a sinusoidal floating stolon.
      const pairs = Math.max(4, Math.round(nPads / 2)), spine = []
      for (let i = 0; i < pairs; i++) {
        const t = i / (pairs - 1), x = (t - 0.5) * R * 2.1, z = Math.sin(t * 4.5) * R * 0.32
        const sc = 0.65 + 0.55 * Math.sin(Math.PI * (0.15 + t * 0.78)), rx = R * 0.28 * sc
        spine.push([x, raftY - rx * 0.14, z])
        for (const sg of [-1, 1]) {
          const dir = norm([0.3, 0, sg]), c = [x + rng.range(-0.04, 0.04) * R, raftY + rng.range(-0.015, 0.02) * H, z + sg * rx * 0.92]
          pads.push({ c, dir, rx, rz: rx * 0.84, th: rx * 0.26, q: Math.abs(t - 0.5) * 1.8 })
        }
      }
      m.at().root(spine[0], [0, 1, 0], false); m.held = true
      tube(m, spine, { keepRoot: true, sides: ctx.sides(8), radius: t => R * 0.032 * (1.1 - t * 0.3), paint: t => { const sp = spine[Math.min(spine.length - 1, Math.round(t * (spine.length - 1)))]; m.root(sp, [0, 1, 0], false).bind(0, 0.1).flex(0, 0, 0.1).skin(0.5, 0.6).ink(pal.stemAt(0.2 + t * 0.6)).glow(pal.glow, 0.2 * ctx.lit) } })
      m.held = false
    } else if (kind === 'atoll') {
      for (let i = 0; i < nPads; i++) {
        const a = i / nPads * TAU + rng.range(-0.08, 0.08), ringR = R * (0.58 + (i % 2) * 0.18)
        const rx = R * rng.range(0.22, 0.31)
        pads.push({ c: [Math.cos(a) * ringR, raftY + (i % 2) * H * 0.018, Math.sin(a) * ringR], dir: [Math.cos(a), 0, Math.sin(a)], rx, rz: rx * 0.86, th: rx * 0.28, q: 0.65 })
      }
      // Translucent floating gas-bladders glowing in the central lagoon eye (ride along at along = 0), each tethered to the
      // nearest pad of the ring by a stolon, so the raft stays one piece.
      const eye = []
      for (let i = 0; i < 5; i++) {
        const a = i * GOLDEN, q = Math.sqrt((i + 0.3) / 5) * R * 0.32, xz = [Math.cos(a) * q, Math.sin(a) * q], ph = i * 0.2
        let br = R * rng.range(0.09, 0.14); for (const e of eye) br = Math.min(br, (Math.hypot(xz[0] - e.c[0], xz[1] - e.c[2]) - e.r) * 0.8) // never into each other
        for (const d of pads) br = Math.min(br, (Math.hypot(xz[0] - d.c[0], xz[1] - d.c[2]) - Math.max(d.rx, d.rz) * 1.05) * 0.85) // nor into the ring
        if (br < R * 0.04) continue
        const c = [xz[0], raftY + br * 0.2, xz[1]]; eye.push({ c, r: br })
        m.at().bind(0, ph)
        ride(m, () => [0, 0, ph], () => ball(ctx, m, c, br, [0, 1, 0], { clear: true, tone: 0.6, glow: 0.65, seed: i * 0.3 }))
        const pd = pads.reduce((b, d) => Math.hypot(d.c[0] - c[0], d.c[2] - c[2]) < Math.hypot(b.c[0] - c[0], b.c[2] - c[2]) ? d : b), e = [pd.c[0], pd.c[1] - pd.th * 0.5, pd.c[2]]
        const link = [c, [mix(c[0], e[0], 0.5), Math.min(c[1], e[1]) - br * 0.5, mix(c[2], e[2], 0.5)], e]
        m.at()
        tube(m, link, { keepRoot: true, sides: 5, cap: 'none', radius: () => R * 0.02, paint: t => m.root(link[Math.min(2, Math.round(t * 2))], [0, 1, 0], false).bind(0, 0.1).flex(0, 0, 0.1).skin(0.5, 0.6).ink(pal.stemAt(0.2 + t * 0.5)).glow(pal.glow, 0.25 * ctx.lit) })
      }
    } else {
      // 'archipelago' or 'lilypad': golden-spiral rosette of shingled buoyant air-pads.
      spiral(nPads, (i, q, a) => {
        const spreadR = kind === 'lilypad' ? R * 0.78 : R * 0.96
        const rx = R * mix(0.36, 0.19, q) * rng.range(0.88, 1.14)
        const c = [Math.cos(a) * q * spreadR, raftY + (1 - q) * H * 0.045 + rng.range(-0.01, 0.015) * H, Math.sin(a) * q * spreadR]
        pads.push({ c, dir: [Math.cos(a), 0, Math.sin(a)], rx, rz: rx * (kind === 'lilypad' ? 0.95 : 0.82), th: rx * 0.28, q })
      })
    }
    // Render quilted pads, linking stolons and egg-beater trichome cages.
    const hairSpots = []
    pads.forEach((pd, i) => {
      const spots = raftPad(ctx, m, pd.c, pd.dir, pd.rx, pd.rz, pd.th, {
        quilts, cup: kind === 'lilypad' ? 0.34 : 0.18, phase: i / Math.max(1, pads.length),
      })
      for (const s of spots) hairSpots.push(s)
      if (i > 0 && kind !== 'chain') {
        const prev = pads[Math.max(0, i - 2)]
        const link = [[prev.c[0], prev.c[1] - prev.th * 0.6, prev.c[2]], [mix(prev.c[0], pd.c[0], 0.5), raftY - pd.th * 1.1, mix(prev.c[2], pd.c[2], 0.5)], [pd.c[0], pd.c[1] - pd.th * 0.6, pd.c[2]]]
        m.at().root(link[0], [0, 1, 0], false); m.held = true
        tube(m, link, {
          keepRoot: true, sides: 5, cap: 'none', radius: () => R * 0.022,
          paint: t => m.root(link[Math.min(2, Math.round(t * 2))], [0, 1, 0], false).bind(0, 0.1).flex(0, 0, 0.1).skin(0.5, 0.6).ink(pal.stemAt(0.2 + t * 0.5)).glow(pal.glow, 0.25 * ctx.lit),
        })
        m.held = false
      }
    })
    // Arched 4-ribbed egg-beater hairs across the pad crests.
    const maxHairs = ctx.count(115) + 12, hStep = Math.max(1, Math.floor(hairSpots.length / maxHairs))
    for (let i = 0; i < hairSpots.length; i += hStep) {
      const s = hairSpots[i]
      eggBeater(ctx, m, s.p, s.up, s.h, s.ph)
    }
    // Translucent buoyancy sporocarps clustered under the central pads (locked to raft motion via ride).
    const nPods = ctx.count(7) + 2
    for (let i = 0; i < nPods; i++) {
      const pd = pads[i % pads.length], rPod = pd.rx * rng.range(0.16, 0.26), ph = i / nPods
      m.at().bind(0, ph)
      ride(m, () => [0, 0, ph], () => ball(ctx, m, [pd.c[0] + rng.range(-0.15, 0.15) * pd.rx, pd.c[1] - pd.th * 1.15 - rPod * 0.4, pd.c[2] + rng.range(-0.15, 0.15) * pd.rz], rPod, [0, -1, 0], {
        clear: true, tone: 0.55, glow: 0.6, seed: i * 0.41, dent: 0.05,
      }))
    }
    // Long luminous submerged feather-roots hanging cleanly above y = 0.03 * H.
    const nRoots = Math.round(g.tendrils), kinds = ctx.once('roots', r => [r.pick(['feather', 'fork', 'feather']), r.pick(['bead', 'thread', 'coil'])])
    for (let i = 0; i < nRoots; i++) {
      const pd = pads[i % pads.length]
      const a = i * GOLDEN, ox = Math.cos(a) * pd.rx * 0.6, oz = Math.sin(a) * pd.rz * 0.6 // out from the pods under the middle
      const rootP = [pd.c[0] + ox, pd.c[1] - pd.th * 0.72, pd.c[2] + oz] // just inside the pad's underside, so it grows out of it
      const maxLen = Math.max(H * 0.12, rootP[1] - H * 0.1) // the raft hovers: its roots and the drops at their tips stay clear of the ground
      const taper = mix(1, 0.42, clamp(pd.q))
      const L = Math.min(maxLen, H * 0.58 * g.tendrilLength * taper * rng.range(0.7, 1.12))
      m.at().bind(0, i / nRoots)
      arm(ctx, m, rootP, norm([ox * 0.4, -1, oz * 0.4]), L, H * (i % 3 === 0 ? 0.011 : 0.0065), {
        kind: kinds[i % 3 === 0 ? 0 : 1], phase: i / nRoots, goal: [0, -1, 0], pull: 2.8, wob: 0.2, sway: 0.22,
        ink: t => pal.threadAt(clamp(0.15 + t * 0.85)),
      })
    }
    m.at()
  },
})

// ============================================================================
// 5. COMBWEEDS — underwater bottle-brush stems of forked needles streaming in the current
// ============================================================================
defineFamily({
  id: 'combweed', poster: 405, name: 'Combweeds', habitat: 'reef', water: true, echo: 'hornwort and milfoil',
  about: 'Supple jointed stems anchored on the reef floor and combed downstream by the surge, ringed from foot to bud in whorls of translucent forked needles.',
  height: [0.8, 5.2], skins: { plain: 4, banded: 3, spotted: 1 }, nouns: ['comb', 'plume', 'brush', 'weed', 'foxtail'],
  genes: {
    arms: [5, 11, 8, 'Stems', 'shape'], whorls: [12, 26, 18, 'Whorls', 'cover'],
    spread: [0.25, 0.9], needleLen: [0.07, 0.16, 0.11, 'Needle reach', 'cover'], girth: [0.008, 0.018],
    wave: [0.5, 1], run: [0.6, 1], ring: [0.3, 0.8], dots: [0.2, 0.7], signal: [0.2, 0.6], train: [2, 5], restless: [0.2, 0.6], breath: [0.1, 0.35], shy: [0.2, 0.9],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['plume', 'cascade', 'ribbon', 'candelabra']))
    const drift = ctx.drift, nStems = Math.round(g.arms), r0 = H * g.girth, stems = []
    // Anchoring rhizome / holdfast at y = 0.
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + rng.range(-0.25, 0.25), L = H * rng.range(0.08, 0.16)
      m.at().bind(0, i / 6)
      tube(m, [[0, r0 * 0.6, 0], [Math.cos(a) * L * 0.5, r0 * 1.1, Math.sin(a) * L * 0.5], [Math.cos(a) * L, r0 * 0.2, Math.sin(a) * L]], {
        sides: 6, cap: 'point', radius: t => r0 * 1.2 * (1.1 - t * 0.85),
        paint: t => m.flex(0).skin(0.45, 0.55).ink(pal.stemAt(0.1 + t * 0.3), 0.65).glow(pal.glow, t * 0.25 * ctx.lit),
      })
    }
    const growStem = (p0, d0, L, rad, flex0, ph, depth) => {
      const N = ctx.k(22, 9), pts = [], flexes = []
      let p = p0, d = norm(d0)
      const flowPull = kind === 'ribbon' ? 2.4 : kind === 'candelabra' ? 0.55 : 1.35, q = rng.range(0, TAU)
      for (let i = 0; i <= N; i++) {
        const t = i / N
        pts.push(p); flexes.push(clamp(mix(flex0, 1, t)))
        p = mad(p, d, L / N)
        if (p[1] < H * 0.03) p = [p[0], H * 0.03, p[2]]
        const swayGoal = norm(add(mul(drift, flowPull), [0, kind === 'ribbon' ? 0.28 : 1.05, 0]))
        d = norm(add(steer(d, swayGoal, (1.4 + t) / N), [Math.cos(q + t * 6) * 0.12 / N, 0, Math.sin(q + t * 6) * 0.12 / N]))
      }
      stems.push({ pts, flexes, r: rad, ph, depth, L })
      if (kind === 'cascade' && depth < 1) {
        for (let k = 0; k < 2; k++) {
          const j = Math.round(N * rng.range(0.36, 0.66)), a = rng.range(0, TAU)
          const bDir = norm(add(sub(pts[Math.min(N, j + 1)], pts[j]), add(mul(drift, 0.35), [Math.cos(a) * 0.45, 0.35, Math.sin(a) * 0.45])))
          growStem(pts[j], bDir, L * rng.range(0.52, 0.72), rad * 0.74, flexes[j], ph + 0.15 * (k + 1), depth + 1)
        }
      }
    }
    const baseCount = kind === 'cascade' ? Math.max(3, Math.round(nStems * 0.55)) : nStems
    for (let i = 0; i < baseCount; i++) {
      const a = i * GOLDEN + rng.range(-0.2, 0.2), q = Math.sqrt((i + 0.4) / baseCount)
      // Every stem stands in the soil, not just above it.
      const foot = kind === 'ribbon' ? [Math.cos(a) * q * H * 0.14 - drift[0] * H * 0.25, -r0 * 0.3, Math.sin(a) * q * H * 0.14 - drift[2] * H * 0.25] : [Math.cos(a) * q * H * 0.09, -r0 * 0.3, Math.sin(a) * q * H * 0.09]
      const lean = q * mix(0.25, 0.85, g.spread)
      const d0 = norm(add([Math.cos(a) * lean, 1, Math.sin(a) * lean], mul(drift, kind === 'ribbon' ? 0.9 : 0.25)))
      growStem(foot, d0, H * mix(1.06, 0.62, q) * rng.range(0.84, 1.15), r0 * mix(1.15, 0.75, q), 0, i / baseCount, 0)
    }
    const perStem = Math.max(6, Math.round(g.whorls * (ctx.detail > 0.35 ? 1 : 0.45) * (kind === 'candelabra' ? 0.65 : 1)))
    const needleBase = ctx.detail > 0.35 ? (kind === 'candelabra' ? 9 : 7) : 5
    for (const st of stems) {
      const fs = frames(st.pts), N = fs.length - 1
      m.at().root(st.pts[0], [0, 1, 0], false); m.held = true
      tube(m, fs, {
        keepRoot: true, sides: ctx.sides(8), cap: 'point',
        radius: t => st.r * (1.1 - t * 0.48) * (1 + 0.24 * Math.abs(Math.sin(t * perStem * Math.PI)) ** 8),
        paint: (t, _, wp) => {
          const j = Math.min(N, Math.round(t * N)), fl = st.flexes[j]
          m.root(fs[j].o, [0, 1, 0], false).bind(fl, st.ph).flex(0).skin(0.75, 0.7).ink(ctx.mark(pal.stemAt(0.15 + t * 0.82), wp, t), ctx.ground(wp)).glow(pal.glow, (0.18 + Math.abs(Math.sin(t * perStem * Math.PI)) ** 10 * 0.45) * ctx.lit)
        },
      })
      m.held = false
      for (let i = 0; i < perStem; i++) {
        // Pack whorls closer near the growing foxtail tip!
        const raw = (i + 0.5) / perStem, t = mix(0.1, 0.99, 1 - (1 - raw) ** 1.32)
        const j = Math.min(N, Math.round(t * N)), f = fs[j], fl = st.flexes[j]
        const env = Math.sin(Math.PI * clamp(0.14 + t * 0.84)) ** 0.55 * (1 + 0.25 * smooth(0.8, 0.96, t))
        const nL = H * g.needleLen * env * (st.depth ? 0.78 : 1) * (kind === 'candelabra' ? 1.25 : 1)
        const sweep = mix(0.35, 1.35, smooth(0.65, 1, t))
        forkedWhorl(ctx, m, f, st.r * (1.1 - t * 0.45), nL, needleBase, {
          flex: fl, phase: st.ph, sweep, doubleFork: t > 0.2 && t < 0.92, pearl: i % 5 === 3 && t > 0.35, alongNode: t,
        })
      }
    }
    m.at()
  },
})

// ============================================================================
// 6. GLOWCARPETS — miniature multi-flora alien world breaking into scattered clumps
//    at the edges, lit dots everywhere at night (strictly < 4k tris at detail 0.2!)
// ============================================================================
defineFamily({
  id: 'glowcarpet', poster: 406, name: 'Glowcarpets', habitat: 'meadow', echo: 'mosses and lichens',
  about: 'A whole tiny world: a multi-coloured velvet patch of stalked cups, star rosettes, little trumpets, bead clusters, ruffled crusts and winking spore threads breaking into scattered clumps at the edges.',
  height: [0.85, 1.35], skins: { mottled: 4, plain: 2, spotted: 3 }, nouns: ['carpet', 'moss', 'turf', 'felt', 'sward'],
  genes: {
    cups: [12, 24, 18, 'Pixie cups', 'tips'], stars: [55, 95, 75, 'Star tufts', 'cover'],
    threads: [36, 70, 52, 'Spore threads', 'tips'], mound: [0.06, 0.15, 0.1, 'Pillow depth', 'shape'],
    spark: [0.6, 1], dots: [0.4, 0.9], ring: [0.2, 0.6], signal: [0.18, 0.5], breath: [0.1, 0.35], restless: [0.1, 0.4], veins: [0.3, 0.8],
  },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, lo = ctx.detail <= 0.3
    const kind = ctx.once('kind', r => r.pick(['velvet', 'goblet', 'fairyring', 'terraced']))
    const R = H * 0.48, moundH = H * g.mound, seed = rng.range(0, 80)

    // 1. Irregular multi-hued velvety moss cushion base (180 tris in lo).
    // Everything stands just under the carpet as it is drawn, not on the smooth field it samples.
    const { edgeR, meshAt } = carpetBase(ctx, m, R, moundH, kind, seed), heightAt = (x, z) => meshAt(x, z) - H * 0.0025

    // 2. Scattered satellite clumps breaking up the outer perimeter (6 * 28 = 168 tris in lo).
    const nClumps = lo ? 6 : rng.int(10, 14), clumps = []
    for (let i = 0; i < nClumps; i++) {
      const a = i / nClumps * TAU + seed * 0.3 + rng.range(-0.26, 0.26)
      const distR = edgeR(a) * rng.range(0.94, 1.34)
      const cr = R * rng.range(0.11, 0.21), ch = moundH * rng.range(0.52, 0.95)
      clumps.push(carpetClump(ctx, m, Math.cos(a) * distR, Math.sin(a) * distR, cr, ch, seed + i * 4.3, lo))
    }

    const spotOn = (q, a) => {
      const er = edgeR(a), r = q * er * 0.88, x = Math.cos(a) * r, z = Math.sin(a) * r, y = heightAt(x, z)
      return { p: [x, y, z], up: norm([rng.range(-0.18, 0.18), 1, rng.range(-0.18, 0.18)]), q, a }
    }
    const spotOnClump = (cl, radFrac = 0.55) => {
      const a = rng.range(0, TAU), r = cl.r * rng.range(0.08, radFrac)
      const x = cl.cx + Math.cos(a) * r, z = cl.cz + Math.sin(a) * r
      return { p: [x, cl.heightAt(x, z) - H * 0.0025, z], up: norm([rng.range(-0.22, 0.22), 1, rng.range(-0.22, 0.22)]) }
    }

    // 3. Ruffled foliose lichen crusts with glowing apothecium dots (5 * 52 = 260 tris in lo).
    const nCrusts = lo ? 5 : (kind === 'terraced' || kind === 'goblet' ? 10 : 8)
    for (let i = 0; i < nCrusts; i++) {
      const a = i * GOLDEN + seed, q = kind === 'fairyring' ? rng.range(0.4, 0.7) : Math.sqrt((i + 0.25) / nCrusts) * 0.68
      const er = edgeR(a), cx = Math.cos(a) * q * er * 0.86, cz = Math.sin(a) * q * er * 0.86
      carpetCrust(ctx, m, cx, cz, R * rng.range(0.16, 0.28), heightAt, rng.int(5, 8), seed + i * 3.1, lo)
    }

    // 4. Dense overlapping multi-hued star-moss rosettes hiding the soil + populating edge clumps (42 * 10 = 420 tris in lo).
    const nStarsMain = lo ? 30 : Math.round(g.stars * (kind === 'velvet' ? 1.25 : 1.05))
    spiral(nStarsMain, (i, q, a) => {
      if (kind === 'fairyring' && q < 0.26) return
      const s = spotOn(q, a + rng.range(-0.16, 0.16))
      starTuft(ctx, m, s.p, s.up, H * rng.range(0.036, 0.064) * (1.14 - q * 0.34), (i / nStarsMain) % 1, lo, i % 3 === 0 ? 1 : 0)
    })
    const starsPerClump = lo ? 2 : 3
    for (let ci = 0; ci < clumps.length; ci++) {
      for (let k = 0; k < starsPerClump; k++) {
        const s = spotOnClump(clumps[ci], 0.68)
        starTuft(ctx, m, s.p, s.up, H * rng.range(0.028, 0.05), (ci * 0.17 + k * 0.29) % 1, lo, (ci + k) % 2)
      }
    }

    // 5. Stalked pixie-cup goblets in lively clusters + edge clumps (9 * 52 = 468 tris in lo).
    const nCups = lo ? 9 : Math.round(g.cups * (kind === 'goblet' ? 1.35 : 0.95))
    const cupClusters = Array.from({ length: 3 }, (_, i) => {
      const a = i * 2.1 + seed, r = edgeR(a) * rng.range(0.22, 0.58)
      return [Math.cos(a) * r, Math.sin(a) * r]
    })
    for (let i = 0; i < nCups; i++) {
      let p, up
      if (i >= nCups - (lo ? 2 : 4)) {
        const s = spotOnClump(clumps[i % clumps.length], 0.5)
        p = s.p; up = s.up
      } else {
        const cl = cupClusters[i % cupClusters.length], ang = rng.range(0, TAU), d = rng.range(0, R * 0.22)
        const x = cl[0] + Math.cos(ang) * d, z = cl[1] + Math.sin(ang) * d
        if (Math.hypot(x, z) > edgeR(Math.atan2(z, x)) * 0.86) continue
        p = [x, heightAt(x, z), z]; up = norm([rng.range(-0.22, 0.22), 1, rng.range(-0.22, 0.22)])
      }
      const cupR = H * rng.range(0.02, 0.038), cupH = cupR * rng.range(1.9, 2.8)
      pixieCup(ctx, m, p, up, cupR, cupH, (i / nCups) % 1, lo)
    }

    // 6. Curved little alien trumpets grouped across pillows & outer clumps (9 * 48 = 432 tris in lo).
    const nTrumpets = lo ? 9 : Math.round(g.cups * 1.05)
    const trClusters = Array.from({ length: 3 }, (_, i) => {
      const a = i * 2.1 + seed + 1.05, r = edgeR(a) * rng.range(0.24, 0.62)
      return [Math.cos(a) * r, Math.sin(a) * r]
    })
    for (let i = 0; i < nTrumpets; i++) {
      let p, up
      if (i >= nTrumpets - (lo ? 2 : 4)) {
        const s = spotOnClump(clumps[(i + 2) % clumps.length], 0.52)
        p = s.p; up = s.up
      } else {
        const cl = trClusters[i % trClusters.length], ang = rng.range(0, TAU), d = rng.range(0, R * 0.2)
        const x = cl[0] + Math.cos(ang) * d, z = cl[1] + Math.sin(ang) * d
        if (Math.hypot(x, z) > edgeR(Math.atan2(z, x)) * 0.86) continue
        p = [x, heightAt(x, z), z]; up = norm([rng.range(-0.2, 0.2), 1, rng.range(-0.2, 0.2)])
      }
      const trR = H * rng.range(0.02, 0.036), trH = trR * rng.range(2.2, 3.4)
      carpetTrumpet(ctx, m, p, up, trR, trH, (i / nTrumpets + 0.37) % 1, lo)
    }

    // 7. Glossy glowing alien bead clusters nestled in hollows & outer clumps (9 * 60 = 540 tris in lo).
    const nBeads = lo ? 9 : Math.round(14 + g.cups * 0.35)
    for (let i = 0; i < nBeads; i++) {
      let s
      if (i >= nBeads - (lo ? 3 : 5)) {
        s = spotOnClump(clumps[(i + 1) % clumps.length], 0.48)
      } else {
        const a = i * GOLDEN + seed + 2.4, q = Math.sqrt((i + 0.35) / Math.max(1, nBeads - 3)) * 0.82
        s = spotOn(q, a)
      }
      carpetBeadCluster(ctx, m, s.p, s.up, H * rng.range(0.024, 0.044), (i / nBeads + 0.53) % 1, lo)
    }

    // 8. Winking nodding glowing spore-threads everywhere over patch & clumps (24 * 20 = 480 tris in lo).
    const nThreadsMain = lo ? 18 : Math.round(g.threads * (kind === 'velvet' ? 1.15 : 0.92))
    spiral(nThreadsMain, (i, q, a) => {
      const qq = kind === 'fairyring' ? mix(0.35, 0.88, q) : q * 0.92
      const s = spotOn(qq, a + rng.range(-0.22, 0.22))
      sporeThread(ctx, m, s.p, s.up, H * rng.range(0.09, 0.23) * (1.16 - qq * 0.36), (i / nThreadsMain) % 1, lo)
    })
    const nThreadsEdge = lo ? 6 : clumps.length * 2
    for (let i = 0; i < nThreadsEdge; i++) {
      const s = spotOnClump(clumps[i % clumps.length], 0.58)
      sporeThread(ctx, m, s.p, s.up, H * rng.range(0.075, 0.16), (i / nThreadsEdge + 0.41) % 1, lo)
    }

    // 9. Miniature branching reindeer-lichen coral tufts for silhouette variety (7 * 36 = 252 tris in lo).
    const nTufts = lo ? 7 : (kind === 'fairyring' ? 18 : 14)
    for (let i = 0; i < nTufts; i++) {
      const a = i * GOLDEN + 1.1, q = kind === 'fairyring' ? rng.range(0.42, 0.82) : Math.sqrt((i + 0.4) / nTufts) * 0.8
      const s = spotOn(q, a)
      miniCoralTuft(ctx, m, s.p, s.up, H * rng.range(0.045, 0.095), (i / nTufts) % 1, lo)
    }
    m.at()
  },
})

// ============================================================================
// 7. WALLVINES — climbers over broken arches/walls: anastomosing net, light-turned leaves, racing lit veins
// ============================================================================
defineFamily({
  id: 'ruinvine', poster: 407, name: 'Ruinvines', habitat: 'sky', echo: 'ivies and climbing figs',
  about: 'A living net over fallen stone. Clinging stems fork and fuse back into loops, turning veined leaves toward the sky while light races through every closed ring.',
  height: [1.8, 9], skins: { plain: 4, mottled: 2, spotted: 2 }, nouns: ['vine', 'ivy', 'creeper', 'net', 'veil'],
  genes: {
    arms: [4, 9, 6, 'Main stems', 'shape'], reachUp: [0.6, 1, 0.84, 'Climb', 'shape'], girth: [0.006, 0.013, 0.009, 'Stem width', 'shape'],
    coverDensity: [0.6, 1.4], leafSize: [0.055, 0.125, 0.085, 'Leaf size', 'cover'], curtains: [2, 8, 5, 'Curtains', 'tips'],
    run: [0.7, 1], dots: [0.4, 0.9], train: [3, 6], signal: [0.3, 0.75], sharp: [0.45, 0.85], veins: [0.4, 0.9], wave: [0.2, 0.6], breath: [0.1, 0.35], restless: [0.1, 0.35],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['arch', 'wall', 'lintel', 'alcove']))
    const S = ruinHost(H, rng, kind), o = rng.range(0, 60)
    renderHost(ctx, m, S, { cell: H / (ctx.detail > 0.6 ? 68 : 34), o, wood: false, cut: true, strata: 0.35 })
    const r0 = H * g.girth, cords = [], laid = [], knots = []
    const crawl = (p0, d0, L, r, along0, level, ph) => {
      const steps = ctx.k(Math.round(L / H * 40), 8), pts = [], path = []
      let q = S.pull(p0), d = norm(sub(d0, mul(q.n, dot(d0, q.n)))), met = false
      if (len(d) < 1e-4) d = perp(q.n)
      for (let i = 0; i <= steps; i++) {
        pts.push(mad(q.p, q.n, r * 0.55)); path.push(q)
        const upBias = level === 0 ? 0.24 * g.reachUp : 0.1 * g.reachUp
        d = norm(add(add(d, mul(rng.dir(), 0.28)), [0, upBias, 0]))
        d = sub(d, mul(q.n, dot(d, q.n)))
        if (len(d) < 1e-4) d = perp(q.n); else d = norm(d)
        const next = S.pull(mad(q.p, d, L / steps))
        if (dist(next.p, q.p) < L / steps * 0.24 || next.p[1] < H * 0.01) break
        q = next
        // Anastomosis: when close to an older stem on a different branch, lean over and rejoin into a glowing knot.
        if (i > 3 && level > 0) {
          const hit = laid.find(c => Math.abs(c.ph - ph) > 0.05 && dist(c.p, q.p) < r * 6.5)
          if (hit) { pts.push(hit.p); path.push({ p: hit.p, n: q.n }); knots.push({ p: hit.p, n: q.n, r: r * 1.6, ph }); met = true; break }
        }
      }
      if (pts.length < 4) return
      const end = Math.min(1, along0 + L / H * 0.52)
      m.at().root(pts[0], [0, 1, 0], false); m.held = true
      tube(m, pts, {
        keepRoot: true, sides: ctx.sides(7), cap: met ? 'round' : 'point',
        radius: t => r * (met ? 1.05 - t * 0.15 : 1.08 - t * 0.72) * (1 + 0.12 * Math.sin(t * 36)),
        paint: (t, a) => {
          const s = mix(along0, end, t), dorsal = Math.max(0, Math.cos(a)) ** 4, cPt = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]
          m.root(cPt, [0, 1, 0], false).bind(0, ph).flex(0, s, ph).skin(0.42, 0.55).ink(pal.stemAt(clamp(0.18 + s * 0.76)), 0.78).glow(pal.glow, (0.35 + dorsal * 0.58) * ctx.lit)
        },
      })
      m.held = false
      // Clinging rootlet holdfasts gripping the stone along primary stems.
      if (level <= 1 && ctx.detail > 0.35) {
        for (let i = 3; i < path.length - 1; i += 6) {
          const dir = norm(sub(path[i].p, path[i - 1].p))
          holdfast(ctx, m, path[i].p, path[i].n, dir, r * 1.15, ph)
        }
      }
      pts.forEach((p, idx) => { if (idx % 2 === 0) laid.push({ p, ph }) })
      cords.push({ path, pts, along0, end, ph, level })
      if (level < 3) {
        const kids = rng.int(1, 2) + (level === 0 && rng.chance(0.45) ? 1 : 0)
        for (let k = 0; k < kids; k++) {
          const idx = Math.floor(rng.range(0.24, 0.92) * (path.length - 1)), s = path[idx]
          const prev = path[Math.max(0, idx - 1)], dir = norm(sub(s.p, prev.p))
          const side = rotate(dir, s.n, rng.sign() * rng.range(0.52, 1.18))
          crawl(s.p, side, L * rng.range(0.48, 0.76), r * 0.7, mix(along0, end, idx / path.length), level + 1, ph + 0.17 * (k + 1))
        }
      }
    }
    const nMain = Math.round(g.arms)
    for (let i = 0; i < nMain; i++) {
      const f = S.starts[i % S.starts.length]
      crawl(add(f, [rng.range(-0.03, 0.03) * H, rng.range(0, 0.02) * H, rng.range(-0.03, 0.03) * H]), [rng.range(-0.45, 0.45), 1, rng.range(-0.45, 0.45)], H * 1.15 * g.reachUp, r0, 0, 0, i / nMain)
    }
    // Anastomosing cross-bridges joining parallel runners into closed glowing loops across the stone.
    const maxBridges = ctx.count(10) + 2
    let bridged = 0
    for (let i = 0; i < cords.length && bridged < maxBridges; i++) {
      const ca = cords[i]; if (ca.path.length < 5) continue
      const sa = ca.path[Math.floor(rng.range(0.25, 0.85) * (ca.path.length - 1))]
      for (let j = i + 1; j < cords.length && bridged < maxBridges; j++) {
        const cb = cords[j]; if (Math.abs(ca.ph - cb.ph) < 0.05) continue
        const sb = cb.path.find(q => { const d = dist(sa.p, q.p); return d > H * 0.06 && d < H * 0.17 })
        if (!sb) continue
        const brPts = Array.from({ length: 7 }, (_, b) => { const h = S.pull(lerp(sa.p, sb.p, b / 6)); return mad(h.p, h.n, r0 * 0.48) })
        if (brPts.some((p, k) => k && dist(p, brPts[k - 1]) < 1e-4)) continue
        const bPh = (ca.ph + cb.ph) * 0.5
        m.at().root(brPts[0], [0, 1, 0], false); m.held = true
        tube(m, brPts, {
          keepRoot: true, sides: ctx.sides(6), cap: 'round', radius: () => r0 * 0.55,
          paint: t => { const s = mix(ca.along0, cb.end, t), cPt = brPts[Math.min(6, Math.round(t * 6))]; m.root(cPt, [0, 1, 0], false).bind(0, bPh).flex(0, s, bPh).skin(0.45, 0.6).ink(pal.stemAt(0.35 + s * 0.6)).glow(pal.glow, 0.75 * ctx.lit) },
        })
        m.held = false
        knots.push({ p: brPts[0], n: sa.n, r: r0 * 1.1, ph: ca.ph }, { p: brPts[6], n: sb.n, r: r0 * 1.1, ph: cb.ph })
        bridged++; break
      }
    }
    // Glowing swollen anastomosis junction knots + tiny fig-berry jewels where stems rejoined.
    for (const k of knots.slice(0, ctx.count(18) + 3)) {
      m.at().bind(0, k.ph)
      turned(m, k.p, k.n, k.r * 1.15, PROFILES.bead, { sides: ctx.sides(7), paint: v => m.flex(0).skin(0.7, 0.85).ink(pal.tip).glow(pal.glow2, (0.5 + 0.45 * v) * ctx.lit) })
    }
    // Sculpted veined ivy/fig leaves turned toward the light.
    if (cords.length) {
      const leafStyle = ctx.once('leafStyle', r => ({ lobes: r.pick([3, 5, 0, 3]), wide: r.range(0.68, 1.08), cup: r.range(0.14, 0.38), curl: r.range(-0.22, 0.35), veins: r.int(4, 8) }))
      const lightDir = norm([0.16, 0.84, 0.42])
      const total = cords.reduce((s, c) => s + c.path.length, 0), want = ctx.count(Math.min(340, total * 0.72 * g.coverDensity))
      const stride = Math.max(1, Math.round(total / Math.max(1, want)))
      let idx = 0
      for (const c of cords) for (let i = 2; i < c.path.length; i++) {
        if (idx++ % stride) continue
        const s = c.path[i], prev = c.path[i - 1], stemD = norm(sub(s.p, prev.p))
        const lat = cross(s.n, stemD), latN = len(lat) > 1e-4 ? norm(lat) : perp(s.n)
        const sideSign = idx % 2 ? 1 : -1
        // Blade faces lightDir blended with outward stone normal so leaves shingle toward the light without clipping stone.
        const face = norm(add(mul(s.n, 0.65), mul(lightDir, 0.55)))
        const growY = norm(add(sub(add(mul(latN, sideSign * 0.85), add(mul(stemD, 0.42), [0, 0.25, 0])), mul(face, dot(add(mul(latN, sideSign * 0.85), mul(stemD, 0.42)), face) * 0.7)), mul(s.n, 0.22))) // standing a little off the wall, so a curved stone does not catch its tip
        const z = norm(sub(face, mul(growY, dot(face, growY)))), x = cross(growY, z)
        if (len(x) < 1e-4) continue
        const sz = H * g.leafSize * rng.range(0.68, 1.18) * (1.14 - c.level * 0.14)
        m.bind(0, c.ph)
        // From the cord's own centreline: the blade begins 0.12 of its size out, so it is set back to begin inside the cord.
        vineLeaf(ctx, m, { o: mad(c.pts[Math.min(i, c.pts.length - 1)], growY, -sz * 0.1), x: norm(x), y: growY, z }, sz, leafStyle, { phase: c.ph + i * 0.03, tone: rng.range(-0.08, 0.14) })
      }
    }
    // Delicate hanging vine curtains draping down across arch openings and broken stone edges.
    const nCurt = Math.round(g.curtains)
    for (let i = 0; i < nCurt; i++) {
      const dz = S.dropZones[i % S.dropZones.length]
      const anchor = S.pull(add(dz, [rng.range(-0.08, 0.08) * H, rng.range(-0.04, 0.06) * H, rng.range(-0.05, 0.05) * H]))
      if (anchor.p[1] < H * 0.22) continue
      const maxL = Math.max(H * 0.12, anchor.p[1] - H * 0.05)
      const cLen = Math.min(maxL, H * rng.range(0.24, 0.48))
      m.at().bind(0, i / Math.max(1, nCurt))
      const from = m.n, line = arm(ctx, m, mad(anchor.p, anchor.n, r0), norm([anchor.n[0] * 0.35, -1, anchor.n[2] * 0.35]), cLen, r0 * 0.58, {
        kind: i % 2 ? 'bead' : 'thread', phase: i / Math.max(1, nCurt), goal: [0, -1, 0], pull: 3.2, wob: 0.18, sway: 0.24,
      })
      asStem(m, from, line) // it hangs: sways and swells, never stretches down the wall
    }
    m.at()
  },
})

// ============================================================================
// 8. STONEBLOOMS — desert boulders with resurrection rosettes (curled shut or opened), crusts & cups
// ============================================================================
defineFamily({
  id: 'stonebloom', poster: 408, name: 'Stoneblooms', habitat: 'dryland', echo: 'lichens and resurrection plants',
  about: 'Rosettes, crusts and spore goblets clinging to desert stone. In drought the rosettes curl tight into armored cages; when moisture arrives they unfurl and light up the rock.',
  height: [0.5, 2.8], skins: { plain: 3, mottled: 3, spotted: 2, marbled: 1 }, nouns: ['bloom', 'stone', 'rose', 'crust', 'urn'],
  genes: {
    open: [0, 1, 0.55, 'Opened', 'shape'], rosettes: [3, 7, 5, 'Rosettes', 'shape'],
    crusts: [4, 9, 6, 'Lichen crusts', 'cover'], cups: [3, 8, 5, 'Spore cups', 'tips'],
    breath: [0.1, 0.4], beat: [0.15, 0.5], tempo: [0.08, 0.22], ring: [0.35, 0.85], spark: [0.3, 0.8], wave: [0.25, 0.65], signal: [0.12, 0.35], shy: [0.5, 1],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx
    const kind = ctx.once('kind', r => r.pick(['dome', 'crag', 'split', 'shelf']))
    const S = stoneBoulder(H, rng, kind), R = S.R
    renderHost(ctx, m, S, { cell: R / (ctx.detail > 0.6 ? 19 : 10), o: S.o, wood: false, cut: true, strata: 0.65 })
    const placed = []
    // Pick well-distributed upward- and shoulder-facing points on the boulder skin.
    const findSpot = (ang, elev, minGap, minY = H * 0.08, minNy = 0.08, any = true) => {
      for (let t = 0; t < 30; t++) {
        const a = ang + t * 0.45, q = elev + (t % 12) * 0.04 + Math.floor(t / 12) * 0.13
        const guess = [Math.cos(a) * R * 1.45 * Math.sin(q), R * (0.45 + 1.35 * Math.cos(q)), Math.sin(a) * R * 1.45 * Math.sin(q)]
        const hit = S.pull(guess)
        if (hit.p[1] < minY || hit.n[1] < minNy || Math.abs(S.f(...hit.p)) > R * 0.01) continue // only points truly on the stone
        if (!placed.some(u => dist(u.p, hit.p) < minGap + u.r)) return hit // clear of what is already there and of its reach
      }
      return any ? S.pull([Math.cos(ang) * R * 0.4, R * 1.8, Math.sin(ang) * R * 0.4]) : null // on the stone, never lifted off it; or nowhere if it must keep clear
    }
    // 1. Lobed boulder-hugging lichen crusts with contrasting glowing apothecia discs.
    const nCrusts = Math.round(g.crusts)
    for (let i = 0; i < nCrusts; i++) {
      const a = i * GOLDEN + S.o, hit = findSpot(a, rng.range(0.35, 1.15), R * 0.22)
      stoneCrust(ctx, m, hit.p, hit.n, R * rng.range(0.24, 0.42), S.pull, { lobes: rng.int(5, 9), phase: i / nCrusts })
    }
    // 2. Resurrection plant rosettes: hero + satellite rosettes responding to g.open (0 curled shut .. 1 wide open).
    const nRos = Math.round(g.rosettes)
    for (let i = 0; i < nRos; i++) {
      const isHero = i === 0
      const hit = isHero ? findSpot(rng.range(0, TAU), 0.16, R * 0.1, H * 0.22, 0.35) : findSpot(i * GOLDEN + 0.5, rng.range(0.32, 0.92), R * 0.34, H * 0.16, 0.22, false)
      const rosR = R * (isHero ? rng.range(0.38, 0.48) : rng.range(0.18, 0.3)), localOpen = clamp(g.open + rng.range(-0.14, 0.14))
      if (!hit) continue
      placed.push({ p: hit.p, r: rosR * 1.2 })
      resurrectRosette(ctx, m, mad(hit.p, hit.n, -R * 0.015), hit.n, rosR, localOpen, { // its heart sunk in the stone, so it sits on it
        fronds: isHero ? 34 : 22, phase: i / nRos,
      })
    }
    // 3. Corrugated desert spore cups filled with glossy glowing spore-eggs on shoulders and ledges.
    const nCups = Math.round(g.cups)
    for (let i = 0; i < nCups; i++) {
      const hit = findSpot(i * GOLDEN + 2.2, rng.range(0.45, 1.05), R * 0.18, H * 0.12, 0.15, false), cupR = R * rng.range(0.085, 0.145)
      if (!hit) continue
      const up = norm(add(hit.n, [0, 0.65, 0]))
      placed.push({ p: hit.p, r: cupR * 1.2 })
      stoneCup(ctx, m, mad(hit.p, hit.n, -R * 0.01), up, cupR, g.open, { phase: i / nCups })
    }
    // On split boulders, a few fine glowing mineral-lichen veins trace out of the central fissure.
    if (kind === 'split') {
      for (let i = 0; i < 4; i++) {
        const z = mix(-R * 0.65, R * 0.65, i / 3), pts = []
        for (let j = 0; j <= 8; j++) {
          const t = j / 8, h = S.pull([Math.sin(z / R * 2.5 + S.o) * -R * 0.1 + (i % 2 ? 1 : -1) * R * 0.15 * t, R * (0.28 + t * 0.62), z + t * R * 0.12])
          pts.push(mad(h.p, h.n, R * 0.015))
        }
        m.at().root(pts[0], [0, 1, 0], false); m.held = true
        tube(m, pts, { keepRoot: true, sides: 5, cap: 'point', radius: t => R * 0.016 * (1.2 - t * 0.7), paint: t => { const cPt = pts[Math.min(8, Math.round(t * 8))]; m.root(cPt, [0, 1, 0], false).bind(0, i * 0.25).flex(0).skin(0.6, 0.7).ink(pal.rim).glow(pal.glow, (0.4 + 0.55 * g.open) * (1 - t * 0.3) * ctx.lit) } })
        m.held = false
      }
    }
    m.at()
  },
})
