// Aquatic, seaweed and coral families for team gaps-other:
// 1. Bulbdrifts (water-hyacinths)       2. Vaultpads (giant-water-platters)
// 3. Jadefrills (green-seaweeds)        4. Blisterwracks (wracks-rockweeds)
// 5. Chalktufts (coralline-algae)       6. Wireplumes (black-corals)
// 7. Discpolyps (mushroom-corals-zoanthids)
import { add, clamp, cross, curve, dist, dot, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface } from '../core/shapes.js'
import { ride } from './ride.js'
import {
  atPath, closedBlob, closedRingTube, cleanPath, even, foot, glassTube, groundRoots, growCurve,
  hang, holdPivot, leafBlade, leafFrame, level, liftY, mixc, onSide, onTip, outDir,
  rigid, rockMound, safeFrame, seal, solidTube, solidTurned, stalk, tint, UP,
} from './gaps-other.js'

// ---------------------------------------------------------------------------
// 1. BULBDRIFTS (water-hyacinths) — swollen floating air-bulbs, orchid spikes
// ---------------------------------------------------------------------------

/** One orchid-like 6-petal water-hyacinth floret with a glowing banner eye-spot. */
function hyacinthFloret(ctx, m, base, dir, R, ph) {
  const { pal, lit } = ctx, f = safeFrame(base, dir, UP)
  m.at(f, R)
  solidTurned(m, [0, -0.18, 0], UP, 0.16, [[0, -0.2], [0.55, 0], [0.95, 0.9], [0.75, 1.4], [0, 1.45]], {
    sides: ctx.sides(6),
    paint: v => m.flex(0).skin(0.7, 0.55).ink(pal.discAt(0.25 + v * 0.35), 0.7 + 0.3 * v).glow(pal.glow, v * 0.25 * lit),
  })
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, banner = i === 0, ca = Math.cos(a), sa = Math.sin(a)
    const w0 = banner ? 0.54 : 0.4, L0 = banner ? 1.15 : 0.95
    surface(m, ctx.k(5, 3), ctx.k(7, 4), (u, v) => {
      const s = (u - 0.5) * 2, w = w0 * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.65
      const r = 0.08 + v * L0 * 0.92, y = 0.12 + v * 0.55 - v * v * 0.25 + s * s * w * 0.28
      return [ca * r - sa * s * w * 0.5, y, sa * r + ca * s * w * 0.5]
    }, {
      thin: true,
      paint: (u, v) => {
        const s = Math.abs(u - 0.5) * 2
        const eye = banner ? smooth(0.42, 0.08, Math.hypot(s * 0.85, (v - 0.52) * 1.35)) : 0
        const halo = banner ? smooth(0.6, 0.22, Math.hypot(s * 0.8, (v - 0.52) * 1.2)) * (1 - eye) : 0
        let c = pal.discAt(clamp(0.32 + v * 0.5 + s * 0.12))
        if (halo > 0.05) c = mixc(c, pal.throat, halo * 0.8)
        if (eye > 0.05) c = mixc(c, pal.tip, eye * 0.95)
        m.flex(0.08, v, ph).skin(0.84, 0.5, 0.12).ink(c, 0.72 + 0.28 * v)
          .glow(eye > 0.2 ? pal.glow2 : pal.glow, clamp(eye * 1.0 + smooth(0.35, 0, v) * 0.42 + smooth(0.76, 1, s) * 0.25) * lit)
      },
    })
  }
  for (let k = 0; k < 3; k++) {
    const a = (k - 1) * 0.45, d = norm([Math.cos(a) * 0.35, 0.9, Math.sin(a) * 0.35])
    solidTurned(m, [0, 0.1, 0], d, 0.06, [[0.5, 0], [0.4, 4.5], [1, 5.8], [0, 6.6]], {
      sides: 4,
      paint: v => m.flex(0.1, v, ph).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, (0.45 + 0.55 * v) * lit),
    })
  }
  m.at()
}

/** One floating water-hyacinth rosette: spongy crown, swollen glassy air-bulb petioles, waxy spoons, spike, feathery roots. */
function hyacinthRosette(ctx, m, center, scale, {
  leaves = 9, spikes = 1, bulbScale = 1, rootLen = 0.36, rootCount = 14,
  matCenter, matR, amp, seed = 0,
} = {}) {
  const { rng, pal, lit, height: H } = ctx
  const R = H * 0.24 * scale, y0 = center[1], cr = R * 0.26
  const matAlong = p => 0.28 * clamp(dist(p, matCenter) / Math.max(0.05, matR))
  const phAt = p => ((Math.atan2(p[2], p[0]) / TAU * 0.4 + dist(p, matCenter) / Math.max(0.05, matR) * 0.25) % 1 + 1) % 1
  const crownPh = phAt(center)

  // Submerged spongy rhizome crown hub where every petiole, stolon, spike and root joins.
  m.at().bind(0, 0.2)
  ride(m, p => [amp, matAlong(p), phAt(p)], () => {
    m.at(safeFrame(center, UP), cr); m.part = 0
    closedBlob(m, ctx.k(16, 8), ctx.k(9, 5), (a, b, dx, dy, dz) => {
      const wob = 1 + 0.12 * Math.sin(a * 5 + seed) * Math.sin(b)
      return [dx * wob, dy * 0.55, dz * wob]
    }, {
      paint: (u, v) => m.root([0, 0, 0], UP, false).skin(0.35, 0.55).ink(pal.stemAt(0.15 + v * 0.3), 0.6 + 0.4 * v).glow(pal.glow, (1 - v) * 0.2 * lit),
    })
    m.at()

    // Swollen air-filled float petioles radiating around the crown, each rising into a glossy cupped blade.
    for (let i = 0; i < leaves; i++) {
      const q = (i + 0.5) / leaves, a = i * GOLDEN + seed
      const out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]]
      const tilt = mix(0.28, 1.05, q), Lpet = R * mix(0.68, 1.12, q) * rng.range(0.88, 1.12)
      const baseP = add(center, [out[0] * cr * 0.55, cr * 0.05, out[2] * cr * 0.55])
      const bulbMid = add(baseP, add(mul(out, Lpet * 0.42 * Math.sin(tilt)), [0, Lpet * 0.34 * Math.cos(tilt) + R * 0.06, 0]))
      const neckTop = add(baseP, add(mul(out, Lpet * 0.92 * Math.sin(tilt)), [0, Lpet * 0.88 * Math.cos(tilt) + R * 0.12, 0]))
      const petPts = cleanPath(curve([baseP, bulbMid, lerp(bulbMid, neckTop, 0.6), neckTop], ctx.k(20, 10)))
      const bRad = R * mix(0.12, 0.19, q) * bulbScale * rng.range(0.85, 1.15)
      const clearBulb = i % 2 === 0

      // Glowing gas-spiral filament anchored directly inside the translucent air-bladder (zero floating!).
      if (clearBulb) {
        const fs = frames(petPts), innerPts = []
        const ni = ctx.k(16, 8)
        for (let j = 0; j <= ni; j++) {
          const t = j / ni * 0.72, fi = fs[Math.min(fs.length - 1, Math.round(t * (fs.length - 1)))]
          const env = Math.sin(Math.PI * clamp(t / 0.72)) ** 0.8, ga = t * TAU * 2.4 + a
          innerPts.push(add(fi.o, add(mul(fi.x, Math.cos(ga) * bRad * 0.44 * env), mul(fi.z, Math.sin(ga) * bRad * 0.44 * env))))
        }
        solidTube(m, cleanPath(innerPts), {
          keepRoot: true, sides: 5, cap: 'round',
          radius: t => bRad * 0.14 * (1 - t * 0.3),
          paint: t => m.root(innerPts[Math.min(innerPts.length - 1, Math.round(t * (innerPts.length - 1)))], UP, false)
            .skin(0.75, 0.9).ink(pal.tip).glow(pal.glow2, (0.58 + 0.42 * Math.sin(Math.PI * t)) * lit),
        })
      }

      // The unmistakable swollen pear/teardrop air-filled petiole float.
      const radFn = t => {
        const puff = Math.exp(-(((t - 0.3) / 0.24) ** 2))
        return Math.max(R * 0.022, R * 0.042 * (1 - t * 0.45) + bRad * puff)
      }
      const fs = frames(petPts)
      const paintBulb = (t, ang, p) => {
        const puff = Math.exp(-(((t - 0.3) / 0.24) ** 2))
        const vein = Math.abs(Math.cos(ang * 4)) ** 10
        const col = mixc(pal.leafAt(clamp(0.18 + t * 0.42)), pal.discAt(0.45 + puff * 0.35), puff * 0.45)
        m.root(fs[Math.min(fs.length - 1, Math.round(t * (fs.length - 1)))].o, UP, false)
          .skin(clearBulb ? 0.86 - vein * 0.3 : 0.62, 0.92, clearBulb ? 0.28 : 0.08)
          .ink(col, 0.7 + 0.3 * t)
          .glow(pal.glow, (puff * (clearBulb ? 0.16 : 0.32) + vein * 0.18) * lit)
      }
      if (clearBulb) glassTube(m, fs, { keepRoot: true, sides: ctx.sides(14), cap: 'round', radius: radFn, paint: paintBulb })
      else solidTube(m, fs, { keepRoot: true, sides: ctx.sides(14), cap: 'round', radius: radFn, paint: paintBulb })

      // Glossy rounded spoon/heart leaf blade flaring upward from the neck top (part=0 round its midline).
      const bladeDir = norm(add(mul(out, 0.76), [0, 0.68 - q * 0.32, 0]))
      const bladeL = R * mix(0.58, 0.84, q) * rng.range(0.88, 1.12)
      const bf = leafFrame(mad(neckTop, bladeDir, -R * 0.02), bladeDir)
      leafBlade(ctx, m, bf, bladeL, bladeL * rng.range(0.86, 1.08), {
        shape: 'spoon', cup: 0.32, curl: 0.26, gloss: 0.92, soft: 0.55,
        tone: 0.06 + (i % 3) * 0.04, veinGlow: 0.22, edgeGlow: 0.18, flex: 0, nu: 8, nv: 10, stem: true,
      })
    }

    // Towering hyacinth flower spikes rising out of the center of the rosette.
    for (let s = 0; s < spikes; s++) {
      const sa = seed + s * 2.2, lean = spikes > 1 ? 0.18 : 0.07
      const spH = H * (s === 0 ? 0.52 : 0.38) * scale * rng.range(0.9, 1.08)
      const spPath = growCurve(rng, add(center, [Math.cos(sa) * cr * 0.25, 0, Math.sin(sa) * cr * 0.25]), norm([Math.cos(sa) * lean, 1, Math.sin(sa) * lean]), spH, { goal: UP, pull: 1.5, wander: 0.12, steps: ctx.k(12, 6), floor: null })
      const st = stalk(ctx, m, spPath.pts, R * 0.055, R * 0.026, { f0: 0, f1: 0, ph: crownPh, sides: 7, flare: 0.25, gloss: 0.72, glow: 0.22 })
      // Sheathing spathe bract partway up the spike stalk (part=0 round its midline).
      const br = st.at(0.42), bf = leafFrame(br.o, norm(add(br.y, mul(br.x, 0.55))))
      leafBlade(ctx, m, bf, spH * 0.2, spH * 0.075, { shape: 'lance', cup: 0.48, curl: 0.12, gloss: 0.7, flex: 0, nu: 4, nv: 6, stem: true })

      // Dense spiral of glowing orchid-like hyacinth florets on the upper half of the spike (part=0 so overlapping florets never beat apart!).
      const nf = Math.max(6, ctx.count(s === 0 ? 12 : 8))
      for (let k = 0; k < nf; k++) {
        const t = mix(0.46, 0.96, k / Math.max(1, nf - 1)), q = st.at(t), fa = k * GOLDEN + sa
        const rad = add(mul(q.x, Math.cos(fa)), mul(q.z, Math.sin(fa)))
        const fDir = norm(add(mul(rad, 0.85), mul(q.y, 0.45))), fR = spH * mix(0.18, 0.105, k / nf)
        holdPivot(m, q.o, UP, () => hyacinthFloret(ctx, m, q.o, fDir, fR, (fa % TAU + TAU) % TAU / TAU), 0)
      }
      // Graceful slender terminal bud.
      holdPivot(m, st.top, UP, () => {
        m.at(safeFrame(st.top, st.dir), spH * 0.036)
        solidTurned(m, [0, 0, 0], UP, 1, PROFILES.drop, {
          sides: 7,
          paint: v => m.flex(0).skin(0.8, 0.7).ink(pal.discAt(0.4 + v * 0.5)).glow(pal.glow2, (0.3 + 0.6 * v) * lit),
        })
        m.at()
      }, 0)
    }
  })

  // Dangling curtain of feathery blue-black submerged water roots hanging strictly above y = 0.03 * H.
  const nr = ctx.count(rootCount), a0 = matAlong(center)
  for (let i = 0; i < nr; i++) {
    const a = i * GOLDEN + seed, q = Math.sqrt((i + 0.4) / nr)
    const start = add(center, [Math.cos(a) * cr * 0.85 * q, -cr * 0.3, Math.sin(a) * cr * 0.85 * q])
    const maxDrop = Math.max(H * 0.06, start[1] - H * 0.04)
    const L = Math.min(maxDrop, H * rootLen * scale * mix(1.05, 0.55, q) * rng.range(0.75, 1.15))
    if (L < H * 0.05) continue
    const N = ctx.k(12, 6), pts = []; let p = start, d = norm([Math.cos(a) * 0.22 * q, -1, Math.sin(a) * 0.22 * q])
    for (let j = 0; j <= N; j++) {
      pts.push(liftY(p, H * 0.035))
      p = mad(p, d, L / N)
      d = norm(add(steer(d, norm([ctx.drift[0] * 0.25, -1, ctx.drift[2] * 0.25]), 0.16), [Math.cos(a + j) * 0.08, 0, Math.sin(a + j) * 0.08]))
    }
    const clean = cleanPath(pts), rw = H * 0.0042 * scale * (1 - q * 0.25)
    m.at().bind(0, 0.2)
    ride(m, pt => [amp * 1.35, clamp(a0 + (1 - a0) * clamp(dist(pt, start) / Math.max(1e-4, L))), crownPh], () => {
      solidTube(m, clean, {
        keepRoot: true, sides: 4, cap: 'point',
        radius: t => rw * (1.2 - t * 0.75),
        paint: t => m.root(clean[Math.min(clean.length - 1, Math.round(t * (clean.length - 1)))], UP, false)
          .skin(0.55, 0.5).ink(mixc(pal.base, pal.throat, 0.35 + t * 0.45), 0.5 + 0.5 * t)
          .glow(pal.glow, smooth(0.65, 1, t) * 0.65 * lit),
      })
      if (i % 2 === 0) {
        const nh = ctx.count(7)
        for (let h = 0; h < nh; h++) {
          const t = mix(0.2, 0.9, h / Math.max(1, nh - 1)), s0 = atPath(clean, t)
          const ha = a + h * 1.9, hd = norm([Math.cos(ha), -0.45, Math.sin(ha)])
          solidTurned(m, s0.p, hd, rw * 0.55, [[1, 0], [0.6, 5], [0, 12]], {
            sides: 3,
            paint: v => m.root(s0.p, UP, false).skin(0.7, 0.4).ink(pal.threadAt(0.25 + v * 0.65)).glow(pal.glow, v * 0.4 * lit),
          })
        }
      }
    })
  }
}

export function buildBulbdrift(ctx, m) {
  const { rng, g, pal, lit, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ raft: 3, single: 2.5, chain: 2.2, lantern: 2.3 }))
  const y0 = H * 0.46, a0 = rng.range(0, TAU), spread = H * mix(0.28, 0.46, g.spread ?? 0.55)
  const amp = H * 0.1, rosettes = []

  if (plan === 'single') {
    rosettes.push({ c: [0, y0, 0], s: 1.18, leaves: Math.round(g.arms ?? 10) + 2, spikes: 2, parent: -1 })
  } else if (plan === 'lantern') {
    rosettes.push({ c: [0, y0, 0], s: 1.1, leaves: Math.round(g.arms ?? 10), spikes: 3, parent: -1 })
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI + rng.range(-0.4, 0.4), d = spread * 0.85
      rosettes.push({ c: [Math.cos(a) * d, y0 - H * 0.02, Math.sin(a) * d], s: 0.64, leaves: 6, spikes: 0, parent: 0 })
    }
  } else if (plan === 'chain') {
    const k = rng.int(3, 4)
    for (let i = 0; i < k; i++) {
      const t = (i / (k - 1) - 0.5) * 1.9, x = Math.cos(a0) * t * spread * 0.9, z = Math.sin(a0) * t * spread * 0.9 + Math.sin(i * 1.7) * spread * 0.18
      rosettes.push({ c: [x, y0 + Math.sin(i * 1.4) * H * 0.025, z], s: i === 1 ? 1.05 : mix(0.82, 0.58, Math.abs(t) * 0.6), leaves: i === 1 ? 9 : 6, spikes: i < 2 ? 1 : 0, parent: i - 1 })
    }
  } else {
    rosettes.push({ c: [0, y0, 0], s: 1.05, leaves: Math.round(g.arms ?? 9), spikes: rng.int(1, 2), parent: -1 })
    const kids = rng.int(3, 4)
    for (let i = 0; i < kids; i++) {
      const a = a0 + i / kids * TAU + rng.range(-0.25, 0.25), d = spread * rng.range(0.75, 1.08)
      rosettes.push({ c: [Math.cos(a) * d, y0 - H * rng.range(0.01, 0.03), Math.sin(a) * d], s: rng.range(0.54, 0.72), leaves: rng.int(5, 7), spikes: i === 0 ? 1 : 0, parent: 0 })
    }
  }

  const matCenter = [0, y0, 0], matR = Math.max(H * 0.35, ...rosettes.map(r => dist(r.c, matCenter) + H * 0.22 * r.s))
  ctx.body = { c: matCenter, r: matR }
  const matAlong = p => 0.28 * clamp(dist(p, matCenter) / matR)
  const phAt = p => ((Math.atan2(p[2], p[0]) / TAU * 0.4 + dist(p, matCenter) / matR * 0.25) % 1 + 1) % 1

  // Connect every daughter rosette to its parent via a glowing arched stolon runner so the raft is one body.
  m.at().bind(0, 0.2)
  ride(m, p => [amp, matAlong(p), phAt(p)], () => {
    for (const r of rosettes) {
      if (r.parent < 0) continue
      const A = rosettes[r.parent].c, B = r.c
      const mid = add(lerp(A, B, 0.5), [0, H * 0.035, 0])
      const pts = cleanPath(curve([A, mid, B], ctx.k(10, 5)))
      solidTube(m, pts, {
        keepRoot: true, sides: ctx.sides(6), cap: 'round',
        radius: t => H * 0.012 * (1 - 0.25 * Math.sin(Math.PI * t)),
        paint: t => m.root(pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))], UP, false)
          .skin(0.5, 0.7).ink(pal.stemAt(0.35 + 0.3 * Math.sin(Math.PI * t)), 0.8)
          .glow(pal.glow, (0.25 + 0.35 * Math.sin(Math.PI * t)) * lit),
      })
    }
  })

  const bulbScale = plan === 'lantern' ? 1.38 : clamp(g.bulbs ?? 1, 0.75, 1.35)
  rosettes.forEach((r, i) => hyacinthRosette(ctx.fork('hr' + i), m, r.c, r.s, {
    leaves: r.leaves, spikes: r.spikes, bulbScale, rootLen: 0.38, rootCount: r.s > 0.9 ? 16 : 8,
    matCenter, matR, amp, seed: a0 + i * 2.7,
  }))
  m.at()
}

// ---------------------------------------------------------------------------
// 2. VAULTPADS (giant-water-platters) — Victoria lily trays, cathedral ribs
// ---------------------------------------------------------------------------

/** One colossal Victoria platter: quilted rimmed tray, twin drainage notches, cathedral-vault underside ribs & spines. */
function victoriaPlatter(ctx, m, hub, tiltDir, R, {
  rimH = 0.16, ribs = 14, rings = 3, flex = 0.12, phase = 0, young = false, seed = 0,
} = {}) {
  const { pal, lit } = ctx, f = safeFrame(hub, tiltDir)
  const rWall = R * 0.92, wallH = R * rimH * (young ? 1.45 : 1)
  const nu = ctx.k(Math.max(48, ribs * 4), 24), nFloor = ctx.k(12, 6), nRim = ctx.k(6, 4)
  const nv = nFloor + nRim

  // Two opposite drainage slits notched crisply into the vertical wall.
  const notchAt = a => {
    const d1 = Math.abs(Math.atan2(Math.sin(a - seed), Math.cos(a - seed)))
    const d2 = Math.abs(Math.atan2(Math.sin(a - seed - Math.PI), Math.cos(a - seed - Math.PI)))
    return Math.max(smooth(0.11, 0.015, d1), smooth(0.11, 0.015, d2))
  }
  const ribMask = (a, q) => Math.abs(Math.cos(a * ribs * 0.5)) ** 10 * smooth(0.06, 0.25, q)
  const ringMask = q => {
    let best = 0
    for (let k = 1; k <= rings; k++) best = Math.max(best, Math.exp(-(((q - k / (rings + 0.5)) / 0.032) ** 2)))
    return best
  }

  m.at().bind(flex, phase)
  holdPivot(m, hub, f.y, () => {
    m.at(f, 1)
    // 1. Quilted platter floor rising cleanly into the vertical stadium wall (thin two-sided).
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, j = v * nv
      let r, y
      if (j <= nFloor) {
        const q = j / nFloor
        r = R * 0.02 + (rWall - R * 0.02) * q
        const quilt = Math.sin(q * rings * Math.PI * 2) * Math.cos(a * ribs) * R * 0.008 * smooth(0.15, 0.85, q)
        const dish = (young ? R * 0.14 : R * 0.035) * q * q
        y = dish + quilt
      } else {
        const s = (j - nFloor) / nRim, notch = notchAt(a)
        const hEff = wallH * (1 - notch * 0.72)
        // Slight roll out at the base corner, vertical wall, rolled rim lip at the top.
        r = rWall + R * 0.03 * Math.sin(s * Math.PI * 0.7) + R * 0.025 * smooth(0.7, 1, s)
        y = (young ? R * 0.14 : R * 0.035) + hEff * Math.sin(s * Math.PI * 0.52)
      }
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      loop: true, thin: true,
      paint: (u, v, p) => {
        const a = u * TAU, j = v * nv, isWall = j > nFloor
        const q = isWall ? 1 : j / nFloor, wallS = isWall ? (j - nFloor) / nRim : 0
        const rv = ribMask(a, q), rg = ringMask(q), net = clamp(rv + rg * 0.8)
        const n = fbm(p[0] / R * 3.5 + seed, p[2] / R * 3.5, 1, 2)
        const floorCol = mixc(pal.leafAt(clamp(0.16 + q * 0.34 + n * 0.14)), pal.rim, net * 0.42)
        const wallCol = mixc(pal.throat, pal.discAt(0.45 + wallS * 0.45), 0.35 + wallS * 0.5)
        const c = isWall ? mixc(floorCol, wallCol, smooth(0, 0.35, wallS)) : floorCol
        const rimCrest = isWall ? smooth(0.75, 1, wallS) : 0
        m.flex(R * 0.05, q, phase).skin(isWall ? 0.55 : 0.65, isWall ? 0.72 : 0.55, 0.08)
          .ink(ctx.mark(c, m.world(p), q), 0.58 + 0.42 * smooth(0, 0.3, q))
          .glow(rimCrest > 0.4 ? pal.glow2 : pal.glow, clamp(net * 0.42 + rimCrest * 0.78) * lit)
      },
    })

    // 2. Central structural underside boss hub where the stalk enters and all cathedral ribs radiate.
    solidTurned(m, [0, -R * 0.11, 0], UP, R * 0.11, [[0, 0], [0.65, 0.18], [1.1, 0.55], [1.2, 0.95], [0, 1.05]], {
      sides: ctx.sides(12),
      paint: v => m.flex(0).skin(0.35, 0.55).ink(pal.stemAt(0.2 + v * 0.45), 0.6 + 0.4 * v).glow(pal.glow, (1 - v) * 0.35 * lit),
    })

    // 3. Radial cathedral-vault girder ribs spanning the underside from hub to rim wall!
    const nr = ctx.k(ribs, 8), nSeg = ctx.k(10, 5)
    for (let i = 0; i < nr; i++) {
      const a = i / nr * TAU, ca = Math.cos(a), sa = Math.sin(a)
      const pts = []
      for (let k = 0; k <= nSeg; k++) {
        const q = k / nSeg, r = mix(R * 0.04, rWall * 1.01, q)
        const dish = (young ? R * 0.14 : R * 0.035) * q * q
        const depth = R * 0.075 * (1 - q * 0.68) * (0.85 + 0.15 * Math.cos(q * rings * TAU))
        pts.push([ca * r, dish - depth * 0.52, sa * r])
      }
      solidTube(m, cleanPath(pts), {
        keepRoot: true, sides: 5, cap: 'round', flat: 0.58,
        radius: t => R * 0.036 * (1.2 - t * 0.78),
        paint: t => m.flex(R * 0.05, t, phase).skin(0.42, 0.52)
          .ink(mixc(pal.throat, pal.backAt(0.2 + t * 0.45), 0.45), 0.55 + 0.45 * t)
          .glow(pal.glow, (0.28 + 0.42 * (1 - t * 0.5)) * lit),
      })
    }

    // 4. Concentric cross-bracing cathedral ring girders beneath the floor (seamless welded loops!).
    const nRingPts = ctx.k(32, 16)
    for (let k = 1; k <= rings; k++) {
      const q = k / (rings + 0.45), rr = rWall * q
      const dish = (young ? R * 0.14 : R * 0.035) * q * q, depth = R * 0.032 * (1.15 - q * 0.45)
      const rPts = Array.from({ length: nRingPts }, (_, i) => {
        const a = i / nRingPts * TAU
        return [Math.cos(a) * rr, dish - depth * 0.6, Math.sin(a) * rr]
      })
      closedRingTube(m, rPts, {
        sides: 4,
        radius: () => R * 0.017 * (1.15 - q * 0.45),
        paint: () => m.flex(R * 0.05, q, phase).skin(0.45, 0.55)
          .ink(mixc(pal.throat, pal.stemAt(0.35), 0.4), 0.65)
          .glow(pal.glow, 0.45 * lit),
      })
    }

    // 5. Defensive thorn-studs ringing the exterior upturned rim wall.
    const nSp = ctx.count(22)
    for (let i = 0; i < nSp; i++) {
      const a = i / nSp * TAU + seed * 0.5
      if (notchAt(a) > 0.3) continue
      const spDir = norm([Math.cos(a), 0.12, Math.sin(a)])
      const spP = [Math.cos(a) * (rWall + R * 0.015), (young ? R * 0.14 : R * 0.035) + wallH * 0.55, Math.sin(a) * (rWall + R * 0.015)]
      solidTurned(m, spP, spDir, R * 0.014, [[0.8, -0.3], [0.65, 0], [0.3, 1.5], [0, 3.2]], {
        sides: 4,
        paint: v => m.flex(R * 0.05, 1, phase).skin(0.35, 0.7).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, v * 0.5 * lit),
      })
    }
    m.at()
  }, 1)
}

/** Lush nocturnal Victoria water-platter bloom: 3 whorls of glowing cupped petals + golden stamen bowl. */
function platterBloom(ctx, m, base, dir, R, flex, phase) {
  const { pal, lit } = ctx, f = safeFrame(base, dir)
  m.at().bind(flex, phase)
  holdPivot(m, base, f.y, () => {
    m.at(f, R)
    solidTurned(m, [0, -0.22, 0], UP, 0.24, [[0, -0.2], [0.7, 0], [1.1, 0.55], [0.9, 1.05], [0, 1.1]], {
      sides: ctx.sides(8),
      paint: v => m.flex(0, 0, phase).skin(0.35, 0.55).ink(pal.stemAt(0.2 + v * 0.35), 0.6 + 0.4 * v).glow(),
    })
    for (let w = 0; w < 3; w++) {
      const n = [9, 8, 7][w], tilt = [1.18, 0.78, 0.4][w], pL = [1.0, 0.82, 0.62][w], pW = [0.36, 0.32, 0.26][w]
      for (let i = 0; i < n; i++) {
        const a = (i + w * 0.5) / n * TAU, ca = Math.cos(a), sa = Math.sin(a)
        surface(m, ctx.k(5, 3), ctx.k(8, 4), (u, v) => {
          const s = (u - 0.5) * 2, bw = pW * Math.sin(Math.PI * clamp(0.06 + v * 0.94)) ** 0.65
          const r = 0.08 + v * pL * Math.sin(tilt), y = 0.08 + v * pL * Math.cos(tilt) + Math.sin(v * Math.PI) * 0.08 + s * s * bw * 0.35
          return [ca * r - sa * s * bw * 0.5, y, sa * r + ca * s * bw * 0.5]
        }, {
          thin: true,
          paint: (u, v) => {
            const s = Math.abs(u - 0.5) * 2
            const c = mixc(pal.rim, pal.discAt(0.45 + w * 0.18 + v * 0.3), 0.3 + w * 0.25)
            m.flex(0.08, v, phase + a / TAU).skin(0.88, 0.5, 0.1).ink(c, 0.7 + 0.3 * v)
              .glow(w === 2 ? pal.glow2 : pal.glow, clamp((1 - v) * 0.35 + (w === 2 ? 0.45 : 0.15) + smooth(0.8, 1, s) * 0.2) * lit)
          },
        })
      }
    }
    solidTurned(m, [0, 0.08, 0], UP, 0.22, [[0, 0], [0.9, 0.2], [1.1, 0.65], [0.7, 0.95], [0, 0.85]], {
      sides: ctx.sides(8),
      paint: v => m.flex(0, 0, phase).skin(0.75, 0.85).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
    })
    m.at()
  }, 1)
}

export function buildVaultpad(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ royal: 3, terraced: 2.5, twin: 2.2, cluster: 2.3 }))
  const a0 = rng.range(0, TAU), ribs = Math.round(clamp(g.ribs ?? 14, 10, 20)), rimH = clamp(g.rim ?? 0.16, 0.11, 0.24)
  const sw = clamp(H * (g.girth ?? 0.025), H * 0.014, H * 0.045), spread = mix(0.65, 1.15, g.spread ?? 0.6)
  const pads = [], blooms = []

  // Grounded rhizome cushion at the pond bed.
  rockMound(ctx, m, [0, 0, 0], H * 0.18, H * 0.075, H * 0.18, { seed: a0, dark: 0.45 })
  groundRoots(ctx, m, foot(H * 0.16))

  if (plan === 'royal') {
    // One colossal level tray, one dramatically tilted tray showing cathedral-vault ribs, plus one smaller side cup — cleanly spaced!
    const R1 = H * 0.46 * spread, R2 = H * 0.34 * spread, R3 = H * 0.25 * spread
    pads.push({ c: [Math.cos(a0) * R1 * 0.68, H * 0.15, Math.sin(a0) * R1 * 0.68], R: R1, tilt: norm([Math.cos(a0) * 0.05, 1, Math.sin(a0) * 0.05]), young: false })
    pads.push({ c: [-Math.cos(a0) * (R1 * 0.42 + R2 * 0.92), H * 0.46, -Math.sin(a0) * (R1 * 0.42 + R2 * 0.92)], R: R2, tilt: norm([Math.cos(a0) * 0.66, 0.75, Math.sin(a0) * 0.66]), young: false })
    const a3 = a0 + 2.05, d3 = R1 * 0.75 + R3 * 1.15
    pads.push({ c: [Math.cos(a3) * d3, H * 0.21, Math.sin(a3) * d3], R: R3, tilt: norm([Math.cos(a3) * 0.22, 1, Math.sin(a3) * 0.22]), young: true })
    const ab1 = a0 - 1.85, ab2 = a0 - 2.45
    blooms.push({ c: [Math.cos(ab1) * (R1 * 0.55 + H * 0.22), H * 0.46, Math.sin(ab1) * (R1 * 0.55 + H * 0.22)], R: H * 0.17 * (g.tipSize ?? 1) })
    blooms.push({ c: [Math.cos(ab2) * (R1 * 0.72 + H * 0.26), H * 0.32, Math.sin(ab2) * (R1 * 0.72 + H * 0.26)], R: H * 0.125 * (g.tipSize ?? 1) })
  } else if (plan === 'terraced') {
    const n = 4
    for (let i = 0; i < n; i++) {
      const a = a0 + i * (TAU / n) + rng.range(-0.14, 0.14), q = i / (n - 1)
      const R = H * mix(0.42, 0.24, q) * spread, d = R * 1.15 + H * 0.12
      const y = H * mix(0.14, 0.44, q)
      const tilt = norm([Math.cos(a) * (i === n - 1 ? 0.58 : 0.14), 1, Math.sin(a) * (i === n - 1 ? 0.58 : 0.14)])
      pads.push({ c: [Math.cos(a) * d, y, Math.sin(a) * d], R, tilt, young: i === n - 1 })
    }
    blooms.push({ c: [0, H * 0.52, 0], R: H * 0.19 * (g.tipSize ?? 1) })
  } else if (plan === 'twin') {
    const R1 = H * 0.45 * spread, R2 = H * 0.39 * spread
    pads.push({ c: [Math.cos(a0) * (R1 * 0.92 + H * 0.06), H * 0.16, Math.sin(a0) * (R1 * 0.92 + H * 0.06)], R: R1, tilt: norm([Math.cos(a0) * 0.08, 1, Math.sin(a0) * 0.08]), young: false })
    pads.push({ c: [-Math.cos(a0) * (R2 * 0.85 + H * 0.08), H * 0.42, -Math.sin(a0) * (R2 * 0.85 + H * 0.08)], R: R2, tilt: norm([Math.cos(a0) * 0.68, 0.74, Math.sin(a0) * 0.68]), young: false })
    const ab = a0 + Math.PI * 0.5
    blooms.push({ c: [Math.cos(ab) * H * 0.22, H * 0.54, Math.sin(ab) * H * 0.22], R: H * 0.2 * (g.tipSize ?? 1) })
  } else {
    const n = 4
    for (let i = 0; i < n; i++) {
      const a = a0 + i * (TAU / n) + rng.range(-0.18, 0.18), q = i / (n - 1)
      const R = H * mix(0.38, 0.23, q) * spread, d = R * 1.18 + H * 0.11
      const y = H * (i === 1 ? 0.42 : mix(0.14, 0.26, q))
      const tilt = i === 1 ? norm([-Math.cos(a) * 0.62, 0.78, -Math.sin(a) * 0.62]) : norm([Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12])
      pads.push({ c: [Math.cos(a) * d, y, Math.sin(a) * d], R, tilt, young: i === n - 1 })
    }
    blooms.push({ c: [0, H * 0.46, 0], R: H * 0.17 * (g.tipSize ?? 1) })
  }

  // Enforce clean horizontal separation so no two platters clip and no bloom stalk pierces a platter.
  for (let i = 1; i < pads.length; i++) {
    for (let iter = 0; iter < 6; iter++) {
      for (let j = 0; j < i; j++) {
        const A = pads[i], B = pads[j]
        const dx = A.c[0] - B.c[0], dz = A.c[2] - B.c[2], hd = Math.hypot(dx, dz) || 1e-4
        const effR = (A.R * Math.max(0.72, A.tilt[1]) + B.R * Math.max(0.72, B.tilt[1])) * 1.02
        if (hd < effR && Math.abs(A.c[1] - B.c[1]) < (A.R + B.R) * 0.5) {
          const push = (effR - hd) + H * 0.02
          A.c = [A.c[0] + dx / hd * push, A.c[1], A.c[2] + dz / hd * push]
        }
      }
    }
    // Keep tilted platter rim strictly above ground.
  }
  for (const pd of pads) {
    const sinT = Math.hypot(pd.tilt[0], pd.tilt[2])
    pd.c[1] = Math.max(pd.c[1], pd.R * sinT + H * 0.06)
  }
  for (const bl of blooms) {
    for (let iter = 0; iter < 6; iter++) {
      for (const pd of pads) {
        const dx = bl.c[0] - pd.c[0], dz = bl.c[2] - pd.c[2], hd = Math.hypot(dx, dz) || 1e-4
        const clear = pd.R * 0.96 + bl.R * 0.55
        if (hd < clear && bl.c[1] > pd.c[1] - H * 0.05) {
          const dir = hd > 1e-3 ? [dx / hd, dz / hd] : [Math.cos(a0 + 1.2), Math.sin(a0 + 1.2)]
          bl.c = [pd.c[0] + dir[0] * (clear + H * 0.02), bl.c[1], pd.c[2] + dir[1] * (clear + H * 0.02)]
        }
      }
    }
  }

  // Stout curved stalks rising from the rhizome hub directly into each platter's underside center hub.
  pads.forEach((pd, i) => {
    const f1 = clamp(pd.c[1] / H * 0.22, 0.04, 0.22), ph = i / Math.max(1, pads.length)
    const mid = [pd.c[0] * 0.55, pd.c[1] * 0.42, pd.c[2] * 0.55]
    const approach = mad(pd.c, pd.tilt, -pd.R * 0.14)
    const pts = cleanPath(curve([[0, H * 0.01, 0], mid, approach, pd.c], ctx.k(16, 7)))
    stalk(ctx, m, pts, sw * 1.15, sw * 0.85, { f0: 0, f1, ph, sides: 8, ribs: 6, flare: 0.4, gloss: 0.6, glow: 0.25 })
    victoriaPlatter(ctx.fork('vp' + i), m, pd.c, pd.tilt, pd.R, {
      rimH, ribs: pd.R > H * 0.32 ? ribs : Math.max(8, Math.round(ribs * 0.75)),
      rings: pd.R > H * 0.32 ? 3 : 2, flex: f1, phase: ph, young: pd.young, seed: a0 + i * 2.3,
    })
  })

  blooms.forEach((bl, i) => {
    const f1 = clamp(bl.c[1] / H * 0.28, 0.08, 0.3), ph = 0.15 + i * 0.35
    // Route bloom stalk low along the pond floor before curving up outside every platter rim (never piercing a tray!).
    const midLow = [bl.c[0] * 0.62, H * 0.04, bl.c[2] * 0.62]
    const elbow = [bl.c[0] * 0.96, bl.c[1] * 0.36, bl.c[2] * 0.96]
    const pts = cleanPath(curve([[0, H * 0.01, 0], midLow, elbow, bl.c], ctx.k(14, 7)))
    const st = stalk(ctx, m, pts, sw * 0.75, sw * 0.48, { f0: 0, f1, ph, sides: 7, flare: 0.3, gloss: 0.65, glow: 0.2 })
    platterBloom(ctx.fork('vb' + i), m, bl.c, steer(st.dir, UP, 0.6), bl.R, f1, ph)
  })
  m.at()
}

// ---------------------------------------------------------------------------
// 3. JADEFRILLS (green-seaweeds) — sea lettuce sheets, mermaid's wineglass, velvet horn
// ---------------------------------------------------------------------------

/** One translucent silky ruffled sea-lettuce (Ulva) sheet rising from a holdfast point. */
function seaLettuceSheet(ctx, m, base, dir, L, W, { waves = 2.8, ruffle = 0.26, phase = 0, seed = 0, tone = 0 } = {}) {
  const { pal, lit } = ctx, N = ctx.k(46, 20), nu = ctx.k(16, 7)
  const sp = growCurve(ctx.rng, base, dir, L, { goal: norm(add(UP, mul(ctx.drift, 0.55))), pull: 1.05, wander: 0.22, steps: N, floor: ctx.height * 0.025 })
  const fs = sp.fs, nn = fs.length - 1
  m.at().bind(0, phase)
  surface(m, nu, nn, (u, v) => {
    const j = Math.round(v * nn), f = fs[j], x = (u - 0.5) * 2, ax = Math.abs(x)
    // Smooth rounded Ulva sheet silhouette with gentle silky flowing ruffles (zero jagged aliasing!).
    const tipFade = Math.sin(Math.PI * clamp(0.04 + v * 0.96)) ** 0.62
    const w = W * tipFade * (0.42 + 0.72 * Math.sqrt(v))
    const frill1 = Math.sin(v * waves * TAU + (x > 0 ? 0 : 1.5) + seed) * ax ** 1.45 * w * ruffle * 0.56
    const frill2 = Math.sin(v * (waves * 1.65) * TAU + x * 2.2 + seed * 1.7) * ax ** 2.0 * w * ruffle * 0.24
    const cup = ax * ax * w * 0.16
    return add(f.o, add(mul(f.x, x * w * 0.5), mul(f.z, frill1 + frill2 + cup)))
  }, {
    thin: true,
    paint: (u, v, p) => {
      const j = Math.round(v * nn), ax = Math.abs(u - 0.5) * 2, edge = smooth(0.76, 1, ax)
      const [c1, c2] = cells(p[0] / Math.max(0.05, L) * 14 + seed, p[1] / Math.max(0.05, L) * 14, p[2] / Math.max(0.05, L) * 14)
      const cellWall = smooth(0.14, 0.02, c2 - c1)
      const c = mixc(pal.leafAt(clamp(0.28 + tone + v * 0.45 + ax * 0.18)), pal.rim, clamp(edge * 0.38 + cellWall * 0.28))
      m.root(fs[j].o, UP, false).flex(L * 0.22, v, phase)
        .skin(0.92, 0.65, 0.14).ink(ctx.mark(c, p, v), 0.62 + 0.38 * v)
        .glow(edge > 0.45 ? pal.glow2 : pal.glow, clamp(edge * 0.58 + cellWall * 0.35 * v) * lit)
    },
  })
  m.at()
}

/** One mermaid's wineglass (Acetabularia): slender green stalk + rayed translucent parasol saucer. */
function wineglassParasol(ctx, m, base, dir, L, cupR, { rays = 20, phase = 0, seed = 0 } = {}) {
  const { pal, lit, height: H } = ctx
  const sp = growCurve(ctx.rng, base, dir, L, { goal: norm(add(UP, mul(ctx.drift, 0.3))), pull: 1.4, wander: 0.14, steps: ctx.k(12, 6), floor: H * 0.02 })
  const flex1 = clamp(L / H * 0.55, 0.15, 0.55)
  const st = stalk(ctx, m, sp.pts, Math.max(H * 0.005, cupR * 0.085), Math.max(H * 0.003, cupR * 0.05), {
    f0: 0, f1: flex1, ph: phase, sides: 6, flare: 0.4, soft: 0.72, gloss: 0.75, glow: 0.35,
  })
  const f = safeFrame(st.top, steer(st.dir, UP, 0.55))
  m.at().bind(flex1, phase)
  holdPivot(m, st.top, f.y, () => {
    m.at(f, cupR)
    // Rayed translucent Acetabularia parasol saucer made of fused radial chambers.
    const nu = ctx.k(Math.max(36, rays * 3), 18), nv = ctx.k(10, 5)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, ray = Math.abs(Math.cos(a * rays * 0.5))
      const scall = 1 - 0.11 * (1 - ray ** 0.7) * smooth(0.5, 1, v)
      const r = mix(0.04, 1.0, v) * scall
      const cup = 0.28 * v * v - 0.06 * smooth(0.85, 1, v) + 0.055 * ray * Math.sin(v * Math.PI)
      return [Math.cos(a) * r, cup, Math.sin(a) * r]
    }, {
      loop: true, thin: true,
      paint: (u, v, p) => {
        const a = u * TAU, ray = Math.abs(Math.cos(a * rays * 0.5))
        const groove = (1 - ray) ** 3, rim = smooth(0.78, 1, v), core = smooth(0.26, 0.06, v)
        const c = mixc(pal.leafAt(clamp(0.32 + v * 0.45)), pal.discAt(0.6 + v * 0.35), 0.3 + rim * 0.35)
        // Ramp along cleanly from 0 outside the corona ring so hub and spore beads never slip apart.
        m.flex(0.14, smooth(0.22, 1, v), phase).skin(0.9, 0.78, 0.22)
          .ink(mixc(c, pal.rim, groove * 0.35 + rim * 0.3), 0.65 + 0.35 * v)
          .glow(core > 0.3 ? pal.glow2 : pal.glow, clamp(core * 0.85 + rim * 0.52 + (1 - groove) * 0.15 * v) * lit)
      },
    })
    // Tiny glowing corona ring of spore beads around the parasol hub (along=0 matching hub!).
    const nc = Math.min(12, Math.round(rays * 0.5))
    for (let i = 0; i < nc; i++) {
      const a = i / nc * TAU + seed
      solidTurned(m, [Math.cos(a) * 0.16, 0.02, Math.sin(a) * 0.16], norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), 0.055, PROFILES.bead, {
        sides: 5,
        paint: v => m.flex(0, 0, phase).skin(0.75, 0.9).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * lit),
      })
    }
    m.at()
  }, 1)
}

/** Dichotomous velvety green spongy finger (Codium velvet horn). */
function velvetHorn(ctx, m, base, dir, L, r0, depth, maxD, f0, ph) {
  const { rng, pal, lit, height: H } = ctx
  const sp = growCurve(rng, base, dir, L, { goal: norm(add(UP, mul(ctx.drift, 0.35))), pull: 0.9, wander: 0.22, steps: ctx.k(8, 4), floor: H * 0.03 })
  const f1 = clamp(f0 + L / H * 0.45, 0, 0.8)
  const st = stalk(ctx, m, sp.pts, r0, r0 * (depth >= maxD ? 0.92 : 0.88), {
    f0, f1, ph, sides: 8, flare: depth === 0 ? 0.35 : 0, soft: 0.68, gloss: 0.35,
    color: t => mixc(pal.leafAt(clamp(0.16 + depth * 0.14 + t * 0.25)), pal.stemAt(0.35), 0.3),
    glow: t => smooth(0.5, 1, t) * (depth >= maxD ? 0.52 : 0.18),
  })
  if (depth >= maxD) {
    // Soft glowing velvet fuzz halo around the blunt spongy finger tip.
    const nh = ctx.count(7), f = safeFrame(st.top, st.dir)
    m.at().bind(f1, ph)
    holdPivot(m, st.top, st.dir, () => {
      for (let i = 0; i < nh; i++) {
        const a = i * GOLDEN, d = norm(add(mul(f.y, 0.7), add(mul(f.x, Math.cos(a) * 0.75), mul(f.z, Math.sin(a) * 0.75))))
        solidTurned(m, mad(st.top, d, r0 * 0.62), d, r0 * 0.16, [[1, 0], [0.6, 2.5], [0, 5.2]], {
          sides: 3,
          paint: v => m.flex(r0 * 1.1, v, ph).skin(0.8, 0.4).ink(pal.rim).glow(pal.glow, v * 0.75 * lit),
        })
      }
    }, 0)
    return
  }
  const side = perp(st.dir), ax = norm(add(side, mul(cross(st.dir, side), rng.range(-0.6, 0.6))))
  for (const sg of [-1, 1]) {
    const nd = norm(rotate(st.dir, ax, sg * rng.range(0.38, 0.62)))
    // Keep parent ph unchanged across forks so ocean surge never shears a fork joint!
    velvetHorn(ctx, m, mad(st.top, st.dir, -r0 * 0.3), nd, L * rng.range(0.74, 0.9), r0 * 0.88, depth + 1, maxD, f1, ph)
  }
}

export function buildJadefrill(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ tidepool: 2.8, lettuce: 2.8, wineglass: 2.6, velvethorn: 2.6 }))
  const a0 = rng.range(0, TAU), spread = mix(0.45, 1.0, g.spread ?? 0.65)
  const rock = rockMound(ctx, m, [0, 0, 0], H * 0.24, H * 0.11, H * 0.22, { seed: a0, dark: 0.42, glow: 0.12 })

  if (plan === 'lettuce' || plan === 'tidepool') {
    const nS = Math.max(4, Math.round((g.arms ?? 9) * (plan === 'tidepool' ? 0.65 : 1.05)))
    // Overlapping sea-lettuce sheets wave together by height in one coherent tidal surge so crossings never slip.
    ride(m, p => [H * 0.2, clamp(p[1] / H), 0.2], () => {
      for (let i = 0; i < nS; i++) {
        const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.3) / nS) * 0.72, spot = rock.topAt(a, q)
        const L = H * mix(0.92, 0.54, q) * rng.range(0.84, 1.12), W = L * rng.range(0.36, 0.6) * spread
        const dir = norm(add(spot.n, [Math.cos(a) * 0.55 * spread, 0.85, Math.sin(a) * 0.55 * spread]))
        seaLettuceSheet(ctx.fork('ul' + i), m, mad(spot.p, spot.n, -H * 0.015), dir, L, W, {
          waves: rng.range(2.2, 3.6), ruffle: clamp(g.ruffle ?? 0.3, 0.18, 0.42), phase: 0.2, seed: a + i * 1.7, tone: rng.range(-0.08, 0.1),
        })
      }
    })
    const nW = plan === 'tidepool' ? Math.max(6, Math.round((g.arms ?? 10) * 0.9)) : rng.int(3, 6)
    for (let i = 0; i < nW; i++) {
      const a = a0 + i * GOLDEN + 1.2, q = rng.range(0.25, 0.88), spot = rock.topAt(a, q)
      const L = H * (plan === 'tidepool' ? rng.range(0.32, 0.74) : rng.range(0.2, 0.42))
      wineglassParasol(ctx.fork('wg' + i), m, mad(spot.p, spot.n, -H * 0.01), norm(add(spot.n, [Math.cos(a) * 0.35, 1.1, Math.sin(a) * 0.35])), L, H * rng.range(0.065, 0.125) * (g.tipSize ?? 1), {
        rays: rng.int(16, 26), phase: 0.2, seed: i * 1.3,
      })
    }
  } else if (plan === 'wineglass') {
    const nW = clamp(Math.round((g.arms ?? 10) * 1.6), 10, 22)
    for (let i = 0; i < nW; i++) {
      const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.25) / nW) * 0.85, spot = rock.topAt(a, q)
      const L = H * mix(0.95, 0.32, q) * rng.range(0.84, 1.12)
      const cupR = H * mix(0.145, 0.072, q) * (g.tipSize ?? 1) * rng.range(0.85, 1.15)
      wineglassParasol(ctx.fork('wg' + i), m, mad(spot.p, spot.n, -H * 0.01), norm(add(spot.n, [Math.cos(a) * q * 0.7 * spread, 1.25, Math.sin(a) * q * 0.7 * spread])), L, cupR, {
        rays: rng.int(18, 28), phase: 0.2, seed: a0 + i * 2.1,
      })
    }
    for (let i = 0; i < 3; i++) {
      const a = a0 + i / 3 * TAU + 0.6, spot = rock.topAt(a, 0.75)
      seaLettuceSheet(ctx.fork('ub' + i), m, mad(spot.p, spot.n, -H * 0.01), norm(add(spot.n, [Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8])), H * 0.28, H * 0.16, { waves: 2.4, ruffle: 0.26, phase: 0.2, seed: i * 3 })
    }
  } else {
    const nH = rng.int(4, 6), r0 = clamp(H * (g.girth ?? 0.034), H * 0.022, H * 0.048)
    for (let i = 0; i < nH; i++) {
      const a = a0 + i / nH * TAU + rng.range(-0.25, 0.25), spot = rock.topAt(a, 0.45)
      velvetHorn(ctx.fork('vh' + i), m, mad(spot.p, spot.n, -H * 0.015), norm(add(spot.n, [Math.cos(a) * 0.45 * spread, 1, Math.sin(a) * 0.45 * spread])), H * 0.34 * rng.range(0.85, 1.15), r0, 0, 2, 0.04, 0.2)
    }
    for (let i = 0; i < 4; i++) {
      const a = a0 + i * 1.57 + 0.4, spot = rock.topAt(a, 0.8)
      seaLettuceSheet(ctx.fork('ul' + i), m, mad(spot.p, spot.n, -H * 0.01), norm(add(spot.n, [Math.cos(a) * 0.8, 0.6, Math.sin(a) * 0.8])), H * 0.32, H * 0.16, { waves: 2.6, ruffle: 0.28, phase: 0.2, seed: i * 2 })
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 4. BLISTERWRACKS (wracks-rockweeds) — forked leathery ribbons, paired blisters
// ---------------------------------------------------------------------------

/** One forked leathery wrack strap with solid central midrib, paired gas air-blisters, and warty glowing tip pods. */
function wrackBranch(ctx, m, base, dir, L, W, depth, maxD, t0, tSpan, { knotted = false, serr = 0, ph = 0, A = 0.2, seed = 0 } = {}) {
  const { rng, pal, lit, height: H } = ctx
  const N = ctx.k(10, 5), sp = growCurve(rng, base, dir, L, { goal: norm(add(mul(ctx.drift, 0.85), [0, depth === 0 ? 1.05 : 0.42, 0])), pull: 1.25, wander: 0.22, steps: N, floor: H * 0.03 })
  const fs = sp.fs, nn = fs.length - 1, midR = Math.max(H * 0.004, W * (knotted ? 0.18 : 0.12))
  const along = s => clamp(t0 + s * tSpan)

  // 1. Solid raised central midrib (part=0, continuous along and bind so forks never tear; faint continuous night vein).
  m.at()
  solidTube(m, fs, {
    keepRoot: true, sides: ctx.sides(6), cap: 'round',
    radius: s => midR * (1.15 - s * 0.25),
    paint: s => {
      const al = along(s), fi = fs[Math.min(nn, Math.round(s * nn))]
      m.root(fi.o, UP, false).bind(al * 0.42, ph).flex(A, al, ph).skin(0.32, 0.72)
        .ink(pal.stemAt(clamp(0.12 + al * 0.58)), ctx.ground(fi.o)).glow(pal.glow, (0.2 + 0.22 * al) * lit)
    },
  })

  // 2. Tough leathery flat ribbon wings straddling the midrib.
  if (!knotted || depth > 0) {
    surface(m, ctx.k(6, 4), nn, (u, v) => {
      const f = fs[Math.round(v * nn)], x = (u - 0.5) * 2, ax = Math.abs(x)
      const saw = serr ? 1 - serr * (1 - ((v * 6) % 1)) * smooth(0.1, 0.25, v) : 1
      const env = (0.85 + 0.32 * Math.sin(Math.PI * v)) * saw
      const hw = W * 0.56 * env * (knotted ? 0.55 : 1)
      const wave = Math.sin(v * 6 + seed + x) * hw * 0.14 * ax
      return add(f.o, add(mul(f.x, x * hw), mul(f.z, wave + ax * midR * 0.3)))
    }, {
      thin: true,
      paint: (u, v, p) => {
        const j = Math.round(v * nn), al = along(v), ax = Math.abs(u - 0.5) * 2
        const c = pal.leafAt(clamp(0.12 + al * 0.52 + ax * 0.12))
        m.root(fs[j].o, UP, false).bind(al * 0.42, ph).flex(A, al, ph)
          .skin(0.45, 0.75, 0.08).ink(ctx.mark(c, p, al), 0.58 + 0.42 * al)
          .glow(pal.glow, (0.06 + smooth(0.8, 1, ax) * 0.22) * lit)
      },
    })
  }

  // 3. Unmistakable PAIRED gas air-blisters (Fucus) or inline egg bladders (Ascophyllum), embedded right onto the strap!
  const bStops = knotted ? [0.38, 0.78] : [0.54]
  for (const s of bStops) {
    const j = Math.min(nn, Math.round(s * nn)), f = fs[j], al = along(s)
    const br = W * (knotted ? 0.42 : 0.25) * rng.range(0.88, 1.15)
    const pairs = knotted ? [0] : [-1, 1]
    for (const sg of pairs) {
      const cen = add(f.o, mul(f.x, sg * W * 0.24))
      m.at(safeFrame(cen, f.y, f.x), br); m.part = 0
      closedBlob(m, ctx.k(10, 6), ctx.k(7, 4), (a, b, dx, dy, dz) => {
        const wob = 1 + 0.04 * Math.sin(a * 3 + seed)
        return [dx * wob * 0.85, dy * 1.18, dz * wob * 0.72]
      }, {
        paint: (u, v) => {
          m.anchor(f.o, UP); m.part = 0
          m.bind(al * 0.42, ph).flex(A / br, al, ph)
            .skin(0.72, 0.92, 0.18).ink(mixc(pal.discAt(0.45 + v * 0.4), pal.leafAt(0.5), 0.35), 0.72 + 0.28 * v)
            .glow(pal.glow2, (0.32 + 0.48 * Math.sin(Math.PI * v)) * lit)
        },
      })
      m.at()
    }
  }

  // 4. Swollen warty glowing fertile receptacles at tips, else fork into two daughter ribbons.
  const tipF = fs[nn], tipAl = along(1)
  if (depth >= maxD) {
    for (const sg of [-1, 1]) {
      const rDir = norm(add(mul(tipF.y, 0.85), mul(tipF.x, sg * 0.42)))
      const rLen = W * rng.range(1.1, 1.55), rRad = W * 0.26
      const rCen = mad(tipF.o, rDir, rLen * 0.46)
      m.at(safeFrame(rCen, rDir, tipF.z), 1); m.part = 0
      closedBlob(m, ctx.k(10, 6), ctx.k(8, 5), (a, b, dx, dy, dz) => {
        const wart = 1 + 0.12 * Math.sin(a * 6 + seed) * Math.sin(b * 6)
        return [dx * rRad * wart, dy * rLen * 0.55, dz * rRad * 0.58 * wart]
      }, {
        paint: (u, v) => {
          const a = u * TAU, b = v * Math.PI, wart = smooth(0.3, 0.9, Math.sin(a * 6 + seed) * Math.sin(b * 6))
          m.anchor(tipF.o, UP); m.part = 0
          m.bind(tipAl * 0.42, ph).flex(A, tipAl, ph)
            .skin(0.68, 0.88, 0.15).ink(mixc(pal.discAt(0.55 + v * 0.35), pal.tip, wart * 0.65), 0.7 + 0.3 * v)
            .glow(pal.glow2, clamp(0.28 + wart * 0.72) * lit)
        },
      })
      m.at()
    }
    return
  }

  const nextSpan = tSpan * 0.76
  for (const sg of [-1, 1]) {
    const forkDir = norm(add(mul(tipF.y, 0.82), add(mul(tipF.x, sg * rng.range(0.45, 0.72)), mul(tipF.z, rng.range(-0.22, 0.22)))))
    wrackBranch(ctx, m, mad(tipF.o, tipF.y, -midR * 0.5), forkDir, L * rng.range(0.76, 0.92), W * 0.88, depth + 1, maxD, tipAl, nextSpan, {
      knotted, serr, ph, A, seed: seed + sg * 1.9 + depth,
    })
  }
}

export function buildBlisterwrack(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cascade: 3, knotted: 2.5, bush: 2.5, twin: 2 }))
  const a0 = rng.range(0, TAU), knotted = plan === 'knotted', serr = plan === 'bush' ? 0.24 : 0.06
  const stones = plan === 'twin' ? [[-H * 0.16, 0, -H * 0.08], [H * 0.18, 0, H * 0.1]] : [[0, 0, 0]]
  const nFronds = clamp(Math.round(g.arms ?? 5), 3, 7)

  stones.forEach((sc, si) => {
    const rock = rockMound(ctx, m, sc, H * (si ? 0.16 : 0.22), H * (si ? 0.08 : 0.11), H * (si ? 0.15 : 0.2), { seed: a0 + si * 5, dark: 0.4 })
    const count = plan === 'twin' ? Math.max(2, Math.round(nFronds * 0.6)) : nFronds
    for (let i = 0; i < count; i++) {
      const a = a0 + i / count * TAU + si * 1.2 + rng.range(-0.25, 0.25), spot = rock.topAt(a, 0.35 + (i % 2) * 0.3)
      // Conical disc holdfast hugging the rock.
      m.at().bind(0, 0).flex(0)
      solidTurned(m, mad(spot.p, spot.n, -H * 0.006), spot.n, H * 0.025, [[1.35, 0], [0.9, 0.45], [0.42, 1.1], [0, 1.4]], {
        sides: 7,
        paint: v => m.root(spot.p, UP, false).skin(0.25, 0.55).ink(pal.stemAt(0.1 + v * 0.25), 0.6 + 0.4 * v).glow(),
      })
      const L0 = H * (knotted ? 0.42 : 0.34) * rng.range(0.84, 1.12), W0 = H * clamp(g.width ?? 0.068, 0.048, 0.09)
      const dir = norm(add(spot.n, [Math.cos(a) * 0.5 * (g.spread ?? 0.6), 0.9, Math.sin(a) * 0.5 * (g.spread ?? 0.6)]))
      wrackBranch(ctx.fork(`wb${si}_${i}`), m, mad(spot.p, spot.n, H * 0.01), dir, L0, W0, 0, knotted ? 2 : 3, 0, 0.36, {
        knotted, serr, ph: (a / TAU + si * 0.3) % 1, A: H * 0.26, seed: a + i * 2.1,
      })
    }
  })
  m.at()
}

// ---------------------------------------------------------------------------
// 5. CHALKTUFTS (coralline-algae) — pink calcified crusts & jointed coin chains
// ---------------------------------------------------------------------------

/** One stony chalky fan/coin calcified segment (Halimeda / Corallina) grown along +y of f from hinge base. */
function calcifiedPlate(ctx, m, f, W, L, thick, { flex = 0.08, al = 0.2, A = 0.05, ph = 0, lobes = 3, seed = 0 } = {}) {
  const { pal, lit } = ctx, nu = ctx.k(12, 6), nv = ctx.k(6, 4)
  const colBody = mixc(pal.discAt(0.48), pal.rim, 0.28)
  const colEdge = mixc(pal.rim, [1, 1, 1], 0.55)
  m.at(f, 1); m.part = 0
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), cb = Math.cos(b)
    // Fan/heart silhouette widest near the upper rim, flattened along z into a stony biscuit plate.
    const y0 = (1 - cb) * 0.5 // 0 at hinge base -> 1 at top margin
    const fan = 0.32 + 0.85 * Math.sin(Math.PI * clamp(y0 ** 0.72)) + 0.14 * Math.sin(a * lobes) * y0
    const scall = 1 + 0.06 * Math.cos(a * lobes + seed) * sb
    const x = Math.cos(a) * sb * W * 0.5 * fan * scall
    const y = y0 * L * (1 + 0.06 * Math.cos(a * 2) * y0)
    const z = Math.sin(a) * sb * thick * (1.15 - 0.35 * y0)
    return [x, y, z]
  }, {
    loop: true,
    paint: (u, v) => {
      const y0 = (1 - Math.cos(v * Math.PI)) * 0.5
      const ring = Math.abs(Math.sin(y0 * Math.PI * 3.5)) ** 10
      const margin = smooth(0.76, 0.98, y0)
      const c = mixc(mixc(colBody, pal.backAt(0.3 + y0 * 0.4), 0.35), colEdge, clamp(margin * 0.85 + ring * 0.22))
      m.root([0, 0, 0], UP, false).bind(flex, ph).flex(A, al, ph)
        .skin(0.22, 0.28, 0.06).ink(c, 0.62 + 0.38 * y0)
        .glow(margin > 0.4 ? pal.glow2 : pal.glow, clamp(margin * 0.58 + ring * 0.15) * lit)
    },
  })
  m.at()
}

/** Recursive chain of calcified coin/fan plates linked by glowing flexible living hinges. */
function coinChain(ctx, m, base, dir, W, L, thick, step, maxSteps, { A = 0.07, ph = 0, lobes = 3, seed = 0, feathery = false } = {}) {
  const { rng, pal, lit } = ctx
  const al = clamp(step / Math.max(1, maxSteps)), fl = al * 0.25
  const f = safeFrame(base, dir, [Math.cos(seed), 0, Math.sin(seed)])
  // Glowing living hinge joint embedded in both parent and current plate.
  const hLen = L * 0.22, hR = thick * 0.65
  m.at().bind(fl, ph)
  solidTube(m, [mad(base, f.y, -hLen * 0.7), base, mad(base, f.y, hLen * 0.85)], {
    keepRoot: true, sides: 5, cap: 'round',
    radius: () => hR,
    paint: () => m.root(base, UP, false).bind(fl, ph).flex(A, al, ph).skin(0.65, 0.75).ink(pal.throat).glow(pal.glow, 0.72 * lit),
  })
  const plateStart = mad(base, f.y, hLen * 0.45)
  calcifiedPlate(ctx, m, safeFrame(plateStart, f.y, f.x), W, L, thick, { flex: fl, al, A, ph, lobes, seed })
  if (step >= maxSteps) return

  const top = mad(plateStart, f.y, L * 0.92)
  const forks = feathery ? (step < maxSteps ? 3 : 0) : (step > 0 && rng.chance(0.48) ? 2 : 1)
  for (let k = 0; k < forks; k++) {
    const isSide = feathery && forks === 3 && k !== 1
    const spreadA = forks === 1 ? rng.range(-0.18, 0.18) : (k / (forks - 1) - 0.5) * (feathery ? 1.45 : 0.95)
    const offset = forks === 1 ? [0, 0, 0] : mul(f.x, (k / (forks - 1) - 0.5) * W * 0.52)
    const nextDir = norm(add(mul(f.y, isSide ? 0.55 : 0.86), add(mul(f.x, Math.sin(spreadA) * 0.82), mul(f.z, rng.range(-0.2, 0.2)))))
    const scale = isSide ? 0.65 : rng.range(0.84, 0.96)
    coinChain(ctx, m, add(top, offset), nextDir, W * scale, L * scale, thick * 0.92, step + 1, isSide ? Math.min(maxSteps, step + 2) : maxSteps, {
      A, ph, lobes, seed: seed + k * 1.4 + 0.7, feathery: feathery && !isSide,
    })
  }
}

/** Smooth scalloped encrusting stony coralline terrace shelf hugging the base rock with white chalky growing margins. */
function crustTerrace(ctx, m, center, R, thick, seed) {
  const { pal, lit } = ctx, nu = ctx.k(38, 16), nv = ctx.k(10, 5)
  m.at().bind(0, 0).flex(0)
  rigid(m, () => {
    const pt = (u, v) => {
      const a = u * TAU, wob = 1 + 0.13 * Math.sin(a * 4 + seed) + 0.06 * Math.cos(a * 7 + seed * 1.7)
      const r = R * v * wob, wave = Math.sin(a * 4 + seed) * thick * 0.45 * v * v
      // Curve gently downward as the crust drapes over the boulder so edges hug rather than jut flat.
      const drape = -R * 0.1 * v * v
      const y = Math.max(0.004, center[1] + wave + thick * (1 - 0.55 * v) + drape)
      return [center[0] + Math.cos(a) * r, y, center[2] + Math.sin(a) * r]
    }
    surface(m, nu, nv, pt, {
      loop: true, thin: true,
      paint: (u, v) => {
        const rim = smooth(0.74, 0.98, v), ring = Math.abs(Math.sin(v * Math.PI * 4)) ** 10
        const c = mixc(mixc(pal.discAt(0.38 + v * 0.3), pal.stemAt(0.5), 0.25), mixc(pal.rim, [1, 1, 1], 0.6), clamp(rim * 0.85 + ring * 0.25))
        m.skin(0.18, 0.25).ink(c, 0.65 + 0.35 * v).glow(rim > 0.4 ? pal.glow2 : pal.glow, clamp(rim * 0.65 + ring * 0.15) * lit)
      },
    })
  })
}

/** Gnarled dichotomous calcified maerl coral-weed twig with lumpy chalky pale growing tips. */
function maerlBranch(ctx, m, base, dir, L, r0, depth, maxD, f0, ph, seed) {
  const { rng, pal, lit } = ctx
  const sp = growCurve(rng, base, dir, L, { goal: norm(add(dir, [0, 0.35, 0])), pull: 0.45, wander: 0.32, steps: 6, floor: 0.01 })
  const f1 = clamp(f0 + 0.05, 0, 0.2)
  const st = stalk(ctx, m, sp.pts, r0, r0 * (depth >= maxD ? 0.72 : 0.76), {
    f0, f1, ph, sides: 7, soft: 0.22, gloss: 0.26,
    swell: t => 0.92 + 0.16 * Math.sin(t * Math.PI * 3 + seed) ** 2,
    color: t => mixc(pal.discAt(0.38 + depth * 0.14 + t * 0.22), mixc(pal.rim, [1, 1, 1], 0.5), smooth(0.65, 1, t) * (depth >= maxD ? 0.82 : 0.35)),
    glow: t => smooth(0.65, 1, t) * (depth >= maxD ? 0.62 : 0.24),
  })
  if (depth >= maxD) return
  const side = perp(st.dir), ax = norm(add(side, mul(cross(st.dir, side), rng.range(-0.6, 0.6))))
  const n = depth === 0 ? 2 : (rng.chance(0.45) ? 3 : 2)
  for (let k = 0; k < n; k++) {
    const ang = n === 2 ? (k ? 1 : -1) * rng.range(0.42, 0.68) : (k - 1) * 0.58
    const nd = norm(rotate(st.dir, ax, ang))
    maerlBranch(ctx, m, mad(st.top, st.dir, -r0 * 0.4), nd, L * rng.range(0.64, 0.84), r0 * 0.74, depth + 1, maxD, f1, ph, seed + k * 1.7)
  }
}

export function buildChalktuft(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ halimeda: 3, terrace: 2.5, corallina: 2.5, maerl: 2.2 }))
  const a0 = rng.range(0, TAU), spread = mix(0.5, 1.0, g.spread ?? 0.65)
  const rock = rockMound(ctx, m, [0, 0, 0], H * 0.28, H * 0.14, H * 0.26, { seed: a0, dark: 0.55, tintCol: mixc(pal.stemAt(0.25), pal.discAt(0.35), 0.45) })

  // Layered encrusting pink coralline stone shelves cementing the base.
  const nTerr = plan === 'terrace' ? rng.int(5, 7) : rng.int(2, 4)
  for (let i = 0; i < nTerr; i++) {
    const a = a0 + i * GOLDEN, q = i === 0 ? 0.15 : rng.range(0.35, 0.78), sp = rock.topAt(a, q)
    crustTerrace(ctx, m, [sp.p[0], Math.max(H * 0.015, sp.p[1] - H * 0.006), sp.p[2]], H * (plan === 'terrace' ? mix(0.36, 0.16, i / nTerr) : mix(0.22, 0.12, i / nTerr)), H * 0.018, a + i * 2)
  }

  if (plan === 'maerl') {
    // Knobby calcified maerl cushion: 3-stage branching chalky pink coral-weed antlers interlocking in a reef dome.
    const nM = clamp(Math.round((g.arms ?? 9) * 1.15), 8, 13)
    for (let i = 0; i < nM; i++) {
      const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.3) / nM) * 0.82, sp = rock.topAt(a, q)
      const L = H * mix(0.26, 0.15, q), r0 = H * mix(0.032, 0.02, q)
      const dir = norm(add(sp.n, [Math.cos(a) * 0.42 * spread, 0.85, Math.sin(a) * 0.42 * spread]))
      maerlBranch(ctx, m, mad(sp.p, sp.n, -H * 0.01), dir, L, r0, 0, 2, 0, (a / TAU) % 1, a + i * 1.7)
    }
  } else {
    const feathery = plan === 'corallina'
    const nC = clamp(Math.round((g.arms ?? 7) * (plan === 'terrace' ? 0.6 : feathery ? 0.95 : 0.85)), 4, 8)
    const maxSteps = feathery ? 4 : plan === 'terrace' ? 3 : 4
    for (let i = 0; i < nC; i++) {
      const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.25) / nC) * 0.75, sp = rock.topAt(a, q)
      const dir = norm(add(sp.n, [Math.cos(a) * (0.25 + q * 0.65 * spread), 1.05, Math.sin(a) * (0.25 + q * 0.65 * spread)]))
      const segW = H * (feathery ? 0.055 : 0.115) * mix(1.08, 0.72, q), segL = segW * (feathery ? 1.45 : 0.95)
      coinChain(ctx.fork('cc' + i), m, mad(sp.p, sp.n, -H * 0.01), dir, segW, segL, segW * 0.16, 0, maxSteps, {
        A: H * 0.07, ph: a / TAU, lobes: feathery ? 2 : rng.int(3, 5), seed: a + i * 1.9, feathery,
      })
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 6. WIREPLUMES (black-corals) — pitch-black thorny corkscrews, glowing polyps
// ---------------------------------------------------------------------------

/** One tiny luminous six-tentacle black-coral star polyp perched directly on the jet-black axis. */
function coralStarPolyp(ctx, m, base, normal, R, flex, stemPh, ph) {
  const { pal, lit } = ctx, f = safeFrame(base, normal)
  m.at().bind(flex, stemPh)
  holdPivot(m, base, f.y, () => {
    m.at(f, R)
    solidTurned(m, [0, -0.18, 0], UP, 0.36, [[0, 0], [0.85, 0.35], [1, 1.1], [0.7, 1.45], [0, 1.35]], {
      sides: 6,
      paint: v => m.flex(0, 0, ph).skin(0.75, 0.8).ink(pal.discAt(0.45 + v * 0.5)).glow(pal.glow, (0.45 + 0.45 * v) * lit),
    })
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, d = norm([Math.cos(a) * 0.95, 0.68, Math.sin(a) * 0.95])
      solidTurned(m, [Math.cos(a) * 0.2, 0.42, Math.sin(a) * 0.2], d, 0.13, [[0.85, 0], [0.55, 3.8], [0, 7.2]], {
        sides: 4,
        paint: v => m.flex(0.45, v, ph + i * 0.1).skin(0.85, 0.75).ink(pal.threadAt(0.3 + v * 0.7)).glow(v > 0.5 ? pal.glow2 : pal.glow, (0.35 + 0.65 * v) * lit),
      })
    }
    m.at()
  }, 1)
}

/** Draw one jet-black thorny antipatharian wire/whip studded with spines and glowing star polyps. */
function blackWire(ctx, m, pts, r0, r1, { f0 = 0, flexMax = 0.6, ph = 0, polyps = 36, thorns = 28, polypSize = 1, spiralOut = null } = {}) {
  const { rng, pal, lit } = ctx
  const black = mixc([0.014, 0.013, 0.018], pal.base, 0.12)
  const st = stalk(ctx, m, pts, r0, r1, {
    f0, f1: flexMax, ph, sides: 8, flare: f0 > 0 ? 0.1 : 0.45, soft: 0.05, gloss: 0.96, pearl: 0.24,
    color: t => mixc(black, pal.stemAt(0.22), t * 0.12), glow: 0,
  })
  // Tiny glossy jet-black spines bristling along the skeleton.
  const nT = ctx.count(thorns)
  for (let i = 0; i < nT; i++) {
    const t = mix(0.08, 0.96, (i + 0.4) / nT), q = st.at(t), a = i * GOLDEN
    const out = norm(add(mul(q.x, Math.cos(a)), mul(q.z, Math.sin(a))))
    const dir = norm(add(mul(out, 0.9), mul(q.y, 0.45)))
    m.at().bind(q.flex, ph)
    holdPivot(m, q.o, dir, () => {
      solidTurned(m, mad(q.o, out, q.r * 0.6), dir, q.r * 0.48, [[0.8, -0.3], [0.65, 0], [0.28, 1.8], [0, 3.4]], {
        sides: 4,
        paint: v => m.flex(0, 0, ph).skin(0.05, 0.95, 0.25).ink(black, 0.7 + 0.3 * v).glow(),
      })
    }, 1)
  }
  // Luminous star polyps lined cleanly along the outer curve of the black wire.
  const nP = ctx.count(polyps)
  for (let i = 0; i < nP; i++) {
    const t = mix(0.12, 0.98, (i + 0.5) / nP), q = st.at(t)
    const out = spiralOut ? norm(spiralOut(q.o, q)) : norm(add(mul(q.x, Math.cos(i * 1.15)), mul(q.z, Math.sin(i * 1.15))))
    const pR = Math.max(ctx.height * 0.011, q.r * 2.1) * polypSize * mix(1.1, 0.65, t)
    coralStarPolyp(ctx, m, mad(q.o, out, q.r * 0.72), out, pR, q.flex, ph, (ph + t * 1.5) % 1)
  }
  return st
}

export function buildWireplume(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ corkscrew: 3.2, whip: 2.5, plume: 2.5, helixpair: 2.2 }))
  const a0 = rng.range(0, TAU), r0 = clamp(H * (g.girth ?? 0.012), H * 0.007, H * 0.024)
  const turns = clamp(g.turns ?? 3.2, 1.8, 5.2), polypSize = clamp(g.tipSize ?? 1, 0.75, 1.35)
  const rock = rockMound(ctx, m, [0, 0, 0], H * 0.22, H * 0.1, H * 0.2, { seed: a0, dark: 0.35 })

  const coilPts = (base, R, height, nTurns, phaseA, lean) => {
    const N = ctx.k(Math.round(nTurns * 20), 28), out = []
    for (let i = 0; i <= N; i++) {
      const t = i / N, env = smooth(0, 0.2, t) * (1 - 0.42 * t ** 1.3)
      const a = phaseA + t * nTurns * TAU, rad = R * env
      out.push([base[0] + Math.cos(a) * rad + lean[0] * t * height, base[1] + t * height, base[2] + Math.sin(a) * rad + lean[2] * t * height])
    }
    return cleanPath(out)
  }

  if (plan === 'corkscrew') {
    const n = rng.int(1, 3)
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 2.3, spot = rock.topAt(a, i ? 0.55 : 0.15)
      const h = H * (i === 0 ? 0.95 : rng.range(0.55, 0.78)), coilR = H * mix(0.14, 0.24, g.spread ?? 0.55) * (i ? 0.75 : 1)
      const base = mad(spot.p, spot.n, -H * 0.015), pts = coilPts(base, coilR, h, turns * (i ? 0.85 : 1), a, [Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16])
      blackWire(ctx.fork('cw' + i), m, pts, r0 * (i ? 0.8 : 1.1), r0 * 0.25, {
        flexMax: 0.65, ph: i * 0.28, polyps: i === 0 ? 46 : 26, thorns: i === 0 ? 34 : 18, polypSize,
        spiralOut: p => [p[0] - base[0], 0.25, p[2] - base[2]],
      })
    }
  } else if (plan === 'helixpair') {
    const coilR = H * mix(0.12, 0.2, g.spread ?? 0.55)
    for (let k = 0; k < 2; k++) {
      const spot = rock.topAt(a0 + k * Math.PI, 0.28)
      const pts = coilPts(mad(spot.p, spot.n, -H * 0.015), coilR, H * (k ? 0.88 : 0.96), turns, a0 + k * Math.PI, [ctx.drift[0] * 0.15, 0, ctx.drift[2] * 0.15])
      blackWire(ctx.fork('hp' + k), m, pts, r0, r0 * 0.24, {
        flexMax: 0.65, ph: k * 0.5, polyps: 40, thorns: 28, polypSize,
        spiralOut: p => [p[0], 0.25, p[2]],
      })
    }
  } else if (plan === 'whip') {
    const nw = clamp(Math.round(g.arms ?? 6), 4, 9)
    for (let i = 0; i < nw; i++) {
      const a = a0 + i / nw * TAU + rng.range(-0.2, 0.2), spot = rock.topAt(a, 0.45), L = H * rng.range(0.68, 1.02)
      const N = ctx.k(28, 12), pts = []; let p = mad(spot.p, spot.n, -H * 0.012)
      let d = norm([Math.cos(a) * 0.35 * (g.spread ?? 0.6), 1, Math.sin(a) * 0.35 * (g.spread ?? 0.6)])
      const side = [-Math.sin(a), 0, Math.cos(a)]
      for (let j = 0; j <= N; j++) {
        const t = j / N; pts.push(p)
        p = mad(p, d, L / N)
        d = norm(rotate(steer(d, norm(add(ctx.drift, [0, 0.6, 0])), 0.08), side, -smooth(0.58, 1, t) * 5.8 / N))
      }
      blackWire(ctx.fork('wh' + i), m, pts, r0 * 0.85, r0 * 0.2, {
        flexMax: 0.72, ph: i / nw, polyps: 22, thorns: 16, polypSize: polypSize * 0.85,
      })
    }
  } else {
    // Sweeping organic black tree-coral plume fan curving gently with feathered secondary pinnules.
    const mainL = H * 0.92, spot = rock.topAt(a0, 0.15)
    const leanD = norm([Math.cos(a0) * 0.22, 1, Math.sin(a0) * 0.22])
    const trunk = growCurve(rng, mad(spot.p, spot.n, -H * 0.015), leanD, mainL, { goal: norm(add(mul(ctx.drift, 0.65), [0, 0.85, 0])), pull: 1.15, wander: 0.24, steps: ctx.k(20, 10), floor: H * 0.04 })
    const st = blackWire(ctx.fork('pl0'), m, trunk.pts, r0 * 1.15, r0 * 0.22, { flexMax: 0.55, ph: 0.1, polyps: 22, thorns: 24, polypSize: polypSize * 0.85 })
    const fanX = [Math.cos(a0 + 1.57), 0, Math.sin(a0 + 1.57)], fanZ = [-fanX[2], 0, fanX[0]]
    const nB = clamp(Math.round((g.arms ?? 7) * 1.6), 8, 16)
    for (let i = 0; i < nB; i++) {
      const t = mix(0.2, 0.94, i / Math.max(1, nB - 1)), q = st.at(t), sg = i % 2 ? 1 : -1
      const bL = H * mix(0.46, 0.15, Math.abs(t - 0.48) * 1.55) * mix(0.75, 1.15, g.spread ?? 0.6)
      const bDir = norm(add(mul(fanX, sg * 0.88), add(mul(q.y, 0.45), mul(fanZ, rng.range(-0.22, 0.22)))))
      const bGoal = norm(add(mul(fanX, sg * 0.65), add([0, 0.72, 0], mul(ctx.drift, 0.3))))
      const bp = growCurve(rng, q.o, bDir, bL, { goal: bGoal, pull: 1.3, wander: 0.22, steps: ctx.k(11, 6), floor: H * 0.06 })
      const bst = blackWire(ctx.fork('pb' + i), m, bp.pts, q.r * 0.68, r0 * 0.14, {
        f0: q.flex, flexMax: clamp(q.flex + 0.2, 0.2, 0.75), ph: 0.1, polyps: 11, thorns: 8, polypSize: polypSize * 0.72,
      })
      // Fine curving secondary pinnules feathering off the larger primary plumes (inherit exact parent flex & phase!).
      if (bL > H * 0.24) {
        for (let k = 0; k < 2; k++) {
          const sq = bst.at(k ? 0.62 : 0.36), ssg = (i + k) % 2 ? 1 : -1
          const sd = norm(add(mul(bst.dir, 0.55), add(mul(fanX, sg * 0.55), [0, ssg * 0.35 + 0.45, 0])))
          const sp2 = growCurve(rng, sq.o, sd, bL * 0.42, { goal: UP, pull: 0.8, wander: 0.18, steps: 6, floor: H * 0.08 })
          blackWire(ctx.fork(`ps${i}_${k}`), m, sp2.pts, sq.r * 0.65, r0 * 0.1, {
            f0: sq.flex, flexMax: clamp(sq.flex + 0.15, 0.25, 0.8), ph: 0.1, polyps: 6, thorns: 3, polypSize: polypSize * 0.6,
          })
        }
      }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 7. DISCPOLYPS (mushroom-corals-zoanthids) — Fungia ridged discs & Zoanthus buttons
// ---------------------------------------------------------------------------

/** One solitary stony plate mushroom coral (Fungia): sleek arched saucer carved with razor radial septa, glowing slit mouth & grounded calcareous foot. */
function fungiaDisc(ctx, m, center, tiltDir, Rx, Rz, thick, { septa = 36, tentacles = 34, seed = 0, phase = 0, footTo = null } = {}) {
  const { rng, pal, lit } = ctx
  // Keep tilt gentle enough that the rim stays cleanly above y = 0 without lifting the disc off its rock.
  const raw = norm(tiltDir), hLen = Math.hypot(raw[0], raw[2]), maxSin = 0.24
  const tUnit = hLen > maxSin ? norm([raw[0] / hLen * maxSin, Math.sqrt(1 - maxSin * maxSin), raw[2] / hLen * maxSin]) : raw
  const sinT = Math.hypot(tUnit[0], tUnit[2])
  const safeC = [center[0], Math.max(center[1], Math.max(Rx, Rz) * sinT + 0.002), center[2]]
  const f = safeFrame(safeC, tUnit)
  const nu = ctx.k(Math.max(52, septa * 2), 24), nv = ctx.k(18, 9)

  const discPts = (u, v) => {
    const a = u * TAU, b = v * Math.PI // 0 bottom pole -> PI/2 sharp rim -> PI top central mouth
    const sb = Math.sin(b), cb = Math.cos(b), top = cb < 0
    const q = sb
    const s1 = Math.abs(Math.cos(a * septa * 0.5)), s2 = Math.abs(Math.cos(a * septa))
    const topFade = smooth(0, -0.14, cb)
    // Crisp radial septal blades fanning from the central oval slit mouth across a low arched lenticular saucer.
    const ridge = (s1 ** 5 * 0.34 + s2 ** 7 * 0.14) * smooth(0.08, 0.96, q) * topFade
    const mouth = topFade * smooth(0.32, 0.04, Math.hypot(Math.cos(a) * q * 0.48, Math.sin(a) * q * 1.48))
    const tooth = 0.038 * Math.sin(q * 28 + seed) * (s1 ** 5) * topFade
    // Sleek low lenticular dome tapering smoothly to a crisp scalloped margin (never a steep vertical cake!).
    const baseY = top ? (0.06 + 0.94 * Math.pow(-cb, 1.5)) * thick : (1 - cb) * 0.06 * thick
    const y = Math.max(0, baseY + (ridge + tooth - mouth * 0.26) * thick)
    const rScale = 1 + 0.042 * Math.sin(a * septa) * smooth(0.62, 1, q)
    return [Math.cos(a) * q * Rx * rScale, y, Math.sin(a) * q * Rz * rScale]
  }

  m.at().bind(0, phase).flex(0)
  rigid(m, () => {
    // Solid stony calcareous attachment foot anchoring the disc underside firmly into its rock or floor (zero floating!).
    const anchor = footTo ?? [safeC[0], 0, safeC[2]]
    const topPin = mad(safeC, f.y, thick * 0.48)
    solidTube(m, cleanPath([anchor, lerp(anchor, topPin, 0.5), topPin]), {
      keepRoot: true, sides: 8, cap: 'round',
      radius: t => Math.min(Rx, Rz) * mix(0.46, 0.34, t),
      paint: t => m.skin(0.16, 0.28).ink(tint(pal.stemAt(0.2 + t * 0.25), 0.72), 0.55 + 0.35 * t).glow(),
    })

    m.at(f, 1)
    surface(m, nu, nv, discPts, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), top = Math.cos(b) < 0
        const s1 = Math.abs(Math.cos(a * septa * 0.5)) ** 4
        const mouth = top ? smooth(0.34, 0.05, Math.hypot(Math.cos(a) * sb * 0.48, Math.sin(a) * sb * 1.48)) : 0
        const rim = smooth(0.74, 0.98, sb)
        const baseC = top ? mixc(pal.backAt(clamp(0.16 + sb * 0.48)), pal.discAt(0.55 + sb * 0.35), s1 * 0.72) : tint(pal.stemAt(0.24), 0.72)
        const c = mixc(mixc(baseC, pal.throat, mouth * 0.85), pal.rim, rim * 0.48 * (top ? 1 : 0))
        m.skin(0.24 + mouth * 0.52, 0.44 + s1 * 0.3, 0.08).ink(c, top ? 0.58 + 0.42 * s1 : 0.48)
          .glow(mouth > 0.35 ? pal.glow2 : pal.glow, top ? clamp(mouth * 0.95 + s1 * rim * 0.55 + s1 * 0.22) * lit : 0)
      },
    })
    m.at()
  })

  // Lush translucent beaded feeding tentacles embedded directly into the exact top surface (part=0 -> 0% beating slip, 0 floating!).
  const nt = ctx.count(tentacles), Ravg = (Rx + Rz) * 0.5
  m.at().bind(0, phase)
  for (let i = 0; i < nt; i++) {
    const a = i * GOLDEN + seed, q = mix(0.22, 0.84, Math.sqrt((i + 0.4) / nt))
    const vTop = 1 - Math.asin(clamp(q, 0.02, 0.98)) / Math.PI
    const locP = discPts(((a % TAU) + TAU) % TAU / TAU, vTop)
    const wp = add(safeC, add(mul(f.x, locP[0]), add(mul(f.y, locP[1]), mul(f.z, locP[2]))))
    const dir = norm(add(mul(f.y, 0.92), add(mul(f.x, Math.cos(a) * 0.42), mul(f.z, Math.sin(a) * 0.42))))
    const tL = Ravg * rng.range(0.18, 0.32), embed = Math.min(thick * 0.22, Math.max(thick * 0.06, locP[1] * 0.55))
    solidTurned(m, mad(wp, f.y, -embed), dir, tL * 0.13, [[0.9, 0], [0.65, 3.8], [1.05, 6.2], [0, 7.6]], {
      sides: 5,
      paint: v => m.root(wp, UP, false).bind(0, phase).flex(tL * 0.45, smooth(0.2, 1, v), (phase + a / TAU) % 1)
        .skin(0.85, 0.78).ink(pal.threadAt(0.25 + v * 0.7)).glow(pal.glow2, v ** 1.6 * 0.88 * lit),
    })
  }
}

/** One glowing zoanthid button polyp (stout fleshy stalk + closed flat bullseye target disc + radial marginal fringe). */
function zoanthidButton(ctx, m, base, dir, L, R, { open = 1, fringes = 18, ph = 0 } = {}) {
  const { pal, lit } = ctx
  const sp = cleanPath([base, mad(base, dir, L * 0.55), mad(base, dir, L)])
  const st = stalk(ctx, m, sp, R * 0.44, R * 0.52, {
    f0: 0, f1: 0.14, ph, sides: 8, flare: 0.25, soft: 0.55, gloss: 0.6,
    color: t => pal.stemAt(0.18 + t * 0.45), glow: 0,
  })
  const f = safeFrame(st.top, dir)
  m.at().bind(0.14, ph)
  holdPivot(m, st.top, f.y, () => {
    m.at(f, R)
    if (open < 0.25) {
      closedBlob(m, ctx.k(12, 7), ctx.k(8, 5), (a, b, dx, dy, dz) => [dx * 0.62, (dy + 1) * 0.48, dz * 0.62], {
        paint: (u, v) => m.flex(0, 0, ph).skin(0.6, 0.7).ink(pal.backAt(0.3 + v * 0.45), 0.65 + 0.35 * v).glow(pal.glow, smooth(0.75, 1, v) * 0.55 * lit),
      })
    } else {
      // Closed watertight bullseye oral disc (starts at r=0 bottom cap -> flared rim -> flat glowing disc -> slit mouth).
      const prof = [[0, -0.24], [0.48, -0.15], [0.76, 0.08], [1.0, 0.28], [0.98, 0.42], [0.78, 0.46], [0.42, 0.44], [0.14, 0.48], [0, 0.38]]
      const nv = prof.length - 1, nu = ctx.k(22, 10)
      surface(m, nu, nv, (u, v) => {
        const a = u * TAU, j = Math.round(v * nv), [rr, hh] = prof[j]
        return [Math.cos(a) * rr, hh, Math.sin(a) * rr]
      }, {
        loop: true,
        paint: (u, v) => {
          const j = Math.round(v * nv), r = prof[j][0], top = j >= 4
          const mouth = top && r < 0.22 ? 1 : 0
          const outerRing = top ? smooth(0.55, 0.85, r) * (1 - smooth(0.92, 1, r)) : 0
          const midBand = top ? smooth(0.24, 0.45, r) * (1 - smooth(0.55, 0.75, r)) : 0
          let c = top ? mixc(pal.throat, pal.discAt(0.75), outerRing) : pal.backAt(0.28 + v * 0.35)
          if (midBand > 0.1) c = mixc(c, pal.base, midBand * 0.55)
          if (mouth) c = pal.tip
          // along=0 on the sturdy disc so tentacle bases (v=0 -> along=0) never slip during beating or swaying!
          m.flex(0, 0, ph).skin(0.72, 0.78, 0.14).ink(c, top ? 0.85 : 0.6)
            .glow(mouth ? pal.glow2 : pal.glow, top ? clamp(mouth * 0.95 + outerRing * 0.85) * lit : 0)
        },
      })
      const nf = Math.max(8, ctx.count(fringes))
      for (let i = 0; i < nf; i++) {
        const a = i / nf * TAU, td = norm([Math.cos(a) * 0.95, 0.32 + (i % 2) * 0.22, Math.sin(a) * 0.95])
        solidTurned(m, [Math.cos(a) * 0.88, 0.36, Math.sin(a) * 0.88], td, 0.11, [[0.9, -0.2], [0.8, 0.4], [0.5, 2.5], [0, 4.4]], {
          sides: 4,
          paint: v => m.flex(0.16, v, (ph + a / TAU) % 1).skin(0.82, 0.75).ink(pal.nubAt(0.35 + v * 0.65)).glow(pal.glow2, (0.35 + 0.65 * v) * lit),
        })
      }
    }
    m.at()
  }, 1)
}

export function buildDiscpolyp(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ zoanthid: 3.2, fungia: 2.8, shelf: 2.6, colony: 2.2 }))
  const a0 = rng.range(0, TAU), spread = mix(0.55, 1.05, g.spread ?? 0.65)
  const septa = Math.round(clamp(g.septa ?? 36, 24, 48))

  if (plan === 'fungia') {
    // Sleek solitary free-living fluted mushroom coral saucer + 2 budding rim daughters resting solidly on a wide reef sand plinth.
    const Rx = H * 0.52 * spread, Rz = Rx * rng.range(0.78, 1.0), th = Rx * 0.3
    rockMound(ctx, m, [0, 0, 0], Rx * 1.38, th * 0.22, Rz * 1.38, { seed: a0, dark: 0.36 })
    fungiaDisc(ctx.fork('fg0'), m, [0, th * 0.14, 0], norm([Math.cos(a0) * 0.05, 1, Math.sin(a0) * 0.05]), Rx, Rz, th, {
      septa, tentacles: 38, seed: a0, phase: 0.1, footTo: [0, 0, 0],
    })
    for (let i = 0; i < 2; i++) {
      const a = a0 + 1.4 + i * 2.5, r = Rx * rng.range(0.32, 0.44), d = Rx * 0.78 + r * 0.22, dth = r * 0.34
      const c = [Math.cos(a) * d, th * 0.04, Math.sin(a) * d]
      fungiaDisc(ctx.fork('fgk' + i), m, c, norm([Math.cos(a) * 0.06, 1, Math.sin(a) * 0.06]), r, r * 0.92, dth, {
        septa: 24, tentacles: 16, seed: a + i, phase: 0.3 + i * 0.3, footTo: [c[0], 0, c[2]],
      })
    }
  } else if (plan === 'colony') {
    // Overlapping cluster of 4-5 fluted mushroom-coral saucers anchored by solid calcareous pedicels onto a reef plinth.
    const rock = rockMound(ctx, m, [0, 0, 0], H * 0.4, H * 0.24, H * 0.38, { seed: a0, dark: 0.45 })
    const nc = rng.int(4, 5)
    for (let i = 0; i < nc; i++) {
      const a = a0 + i * GOLDEN, q = i === 0 ? 0.1 : mix(0.32, 0.56, i / nc), sp = rock.topAt(a, q)
      const R = H * mix(0.36, 0.2, i / nc) * spread, th = R * 0.32
      const tilt = norm(add(sp.n, [Math.cos(a) * (i ? 0.14 : 0.05), 1.65, Math.sin(a) * (i ? 0.14 : 0.05)]))
      fungiaDisc(ctx.fork('fc' + i), m, mad(sp.p, sp.n, -th * 0.2), tilt, R, R * rng.range(0.82, 1.0), th, {
        septa: Math.max(24, septa - i * 3), tentacles: 16, seed: a + i * 2, phase: i / nc, footTo: [sp.p[0] * 0.7, 0, sp.p[2] * 0.7],
      })
    }
  } else if (plan === 'zoanthid') {
    const mat = rockMound(ctx, m, [0, 0, 0], H * 0.44 * spread, H * 0.24, H * 0.42 * spread, { seed: a0, dark: 0.55, tintCol: pal.stemAt(0.25), glow: 0.18 })
    const n = clamp(Math.round(g.polyps ?? 24), 16, 36), placed = []
    for (let i = 0; i < n; i++) {
      const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.35) / n) * 0.9, sp = mat.topAt(a, q)
      const bR = H * mix(0.105, 0.064, q) * (g.tipSize ?? 1) * rng.range(0.86, 1.12)
      const bL = H * mix(0.22, 0.1, q) * rng.range(0.84, 1.16)
      const dir = norm(add(sp.n, [0, 0.45, 0]))
      const top = mad(sp.p, dir, bL)
      if (placed.some(o => dist(o.top, top) < (o.bR + bR) * 1.24)) continue
      placed.push({ top, bR })
      zoanthidButton(ctx.fork('zb' + i), m, mad(sp.p, sp.n, -H * 0.015), dir, bL, bR, {
        open: i > n * 0.82 && rng.chance(0.6) ? 0.1 : 1, fringes: 16, ph: (a / TAU + q * 0.3) % 1,
      })
    }
  } else {
    const rock = rockMound(ctx, m, [0, 0, 0], H * 0.42 * spread, H * 0.24, H * 0.38 * spread, { seed: a0, dark: 0.45 })
    const topSpot = rock.topAt(a0, 0.12), fR = H * 0.32 * spread, fTh = fR * 0.32
    fungiaDisc(ctx.fork('sf0'), m, mad(topSpot.p, topSpot.n, -fTh * 0.18), norm([Math.cos(a0) * 0.16, 1, Math.sin(a0) * 0.16]), fR, fR * 0.86, fTh, {
      septa, tentacles: 20, seed: a0, phase: 0.1, footTo: [topSpot.p[0] * 0.6, 0, topSpot.p[2] * 0.6],
    })
    const nZ = clamp(Math.round((g.polyps ?? 22) * 0.85), 12, 22), placed = []
    for (let i = 0; i < nZ; i++) {
      const a = a0 + i * GOLDEN, q = mix(0.58, 0.92, (i + 0.5) / nZ), sp = rock.topAt(a, q)
      const bR = H * rng.range(0.065, 0.09) * (g.tipSize ?? 1), bL = H * rng.range(0.11, 0.18)
      const dir = norm(add(sp.n, [Math.cos(a) * 0.35, 0.45, Math.sin(a) * 0.35]))
      const top = mad(sp.p, dir, bL)
      if (placed.some(o => dist(o.top, top) < (o.bR + bR) * 1.24)) continue
      placed.push({ top, bR })
      zoanthidButton(ctx.fork('sz' + i), m, mad(sp.p, sp.n, -H * 0.015), dir, bL, bR, { open: i % 5 === 0 ? 0.1 : 1, fringes: 14, ph: a / TAU })
    }
  }
  m.at()
}
