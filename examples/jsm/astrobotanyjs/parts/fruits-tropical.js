// Tropical & desert fruit families: banana (Archhands), pineapple (Crownbracts), coconut (Skyhusks), dragonfruit (Flamecales), durian (Thornvaults).
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import {
  barkLimbs, cleanPath, CLOSED_BALL, CLOSED_DROP, CLOSED_SEED, CLOSED_SPIKE, DOWN, foliageCanopy, foot, fruitFits,
  groundFeet, groundRoots, hangFruit, horizOut, leafRosette, limbOf, MeshGrid, mixc, nectarDrop, outDir, placePart,
  ripenessOf, ripeTone, safeFrame, seal, sealedTube, sitFruit, splitHull, stalkStart, tint, UP,
} from './fruits-core.js'

// ---------------------------------------------------------------------------
// 6. ARCHHANDS (fruitbanana) — giant banana herb, paddle leaves, tiered hands & glowing heart
// ---------------------------------------------------------------------------
function bananaFrond(ctx, m, base, az, L, W, flex, ph, seed) {
  const { pal, lit } = ctx, out = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)]
  const N = ctx.k(16, 8), pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, r = L * t * 0.94, y = L * (0.52 * Math.sin(t * Math.PI * 0.72) - 0.1 * t * t * t)
    pts.push(add(base, add(mul(out, r), [0, y, 0])))
  }
  const fs = frames(pts), at = t => fs[Math.round(clamp(t) * N)]
  // Stout midrib as stem (part = 0)
  m.at()
  sealedTube(m, pts, {
    sides: ctx.sides(6), keepRoot: true, cap: 'point',
    radius: t => W * 0.088 * (1.2 - t * 0.92),
    paint: t => { const f = at(t); m.root(f.o, UP, false).bind(flex, ph).flex(L * 0.14, t, ph).skin(0.45, 0.55).ink(pal.leafAt(0.18 + t * 0.45)).glow(pal.glow, t * 0.22 * lit) },
  })
  // Broad wind-split paddle blade as stem pivoted along the midrib so crossing fronds never slip
  const nu = ctx.k(8, 4), nv = ctx.k(18, 9)
  surface(m, nu, nv, (u, v) => {
    const f = at(v), s = (u - 0.5) * 2, ax = Math.abs(s)
    const env = smooth(0.08, 0.24, v) * Math.max(0, Math.sin(Math.PI * clamp((v - 0.04) / 0.96))) ** 0.52
    const slit = smooth(0.86, 0.99, Math.abs(Math.sin(v * 23 + seed * 7 + (s > 0 ? 0 : 1.7)))) * smooth(0.35, 0.95, ax)
    const w = W * 0.5 * env * (1 - slit * 0.58)
    const droop = -ax * ax * w * 0.32
    return add(f.o, add(mul(side, s * w), [0, droop, 0]))
  }, {
    thin: true,
    paint: (u, v, p) => {
      const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.18, x)
      const rib = Math.abs(Math.sin(v * 44)) ** 14 * (1 - x * 0.4)
      m.root(p, UP, false).bind(flex, ph).flex(L * 0.14, v, ph).skin(0.68, 0.65).ink(tint(pal.leafAt(clamp(0.16 + v * 0.48 + x * 0.14)), 0.82 + 0.18 * mid), 0.62 + 0.38 * v).glow(pal.glow, (mid * 0.32 + rib * 0.15) * lit)
    },
  })
}

function drawBananaFinger(ctx, m, o, outDir0, L, r, ripe, peeled, seed) {
  const { pal, lit } = ctx, N = ctx.k(10, 5), pts = []
  let p = o, d = norm(add(mul(outDir0, 0.96), [0, -0.32, 0]))
  for (let i = 0; i <= N; i++) {
    pts.push(p); p = mad(p, d, L / N)
    d = norm(steer(d, UP, 0.22 * (0.3 + i / N))) // bold upward banana crescent
  }
  const fs = frames(pts), t0 = m.solid.length
  tube(m, fs, {
    sides: ctx.sides(6), keepRoot: true, cap: 'point',
    radius: t => t < 0.01 ? 0 : r * Math.sin(Math.PI * clamp(0.08 + t * 0.9)) ** 0.48 * (1 - smooth(0.84, 1, t) * 0.6),
    section: a => 1 + 0.15 * Math.cos(a * 5), // crisp 5-angled banana cross-section
    paint: (t, a) => {
      const ridge = Math.max(0, Math.cos(a * 5)) ** 5
      const tipGlow = smooth(0.64, 1, t) * (peeled ? 0.92 : 0.4 * ripe)
      const col = mixc(ripeTone(pal, ripe, t, 0.58), pal.tip, peeled ? smooth(0.62, 0.9, t) * 0.85 : ridge * 0.3)
      m.skin(0.45 + ridge * 0.35, 0.85, 0.14).ink(col, 0.66 + 0.34 * t).glow(ridge > 0.38 ? pal.glow : pal.glow2, (ridge * 0.58 * ripe + tipGlow) * lit)
    },
  })
  seal(m, t0)
  // Ripest fingers peel back 3 curling glowing strips near the tip
  if (peeled) {
    const e = fs[Math.round(N * 0.7)]
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * TAU + seed, rad = add(mul(e.x, Math.cos(a)), mul(e.z, Math.sin(a))), side = cross(e.y, rad)
      surface(m, 2, 4, (u, v) => {
        const s = (u - 0.5) * 2, w = r * 0.72 * (1 - v * 0.5)
        const reach = r * (0.85 + v * 1.55), back = r * (v * 0.4 - v * v * 2.0)
        return add(e.o, add(mul(rad, reach), add(mul(e.y, back), mul(side, s * w))))
      }, {
        thin: true,
        paint: (u, v) => m.skin(0.62, 0.78).ink(mixc(ripeTone(pal, ripe, 0.7, 0.6), pal.tip, 0.4)).glow(pal.glow, v * 0.52 * lit),
      })
    }
  }
}

function bananaBody(ctx, m, base, H, r0, az, bunchAz, ph) {
  const { rng, pal, lit } = ctx, hTrunk = H * 0.64
  const pts = curve([base, add(base, [Math.cos(az) * H * 0.03, hTrunk * 0.5, Math.sin(az) * H * 0.03]), add(base, [Math.cos(az) * H * 0.05, hTrunk, Math.sin(az) * H * 0.05])], ctx.k(12, 6))
  const top = pts[pts.length - 1]
  // Clasping leaf-sheath pseudostem (part = 0 stem)
  m.at()
  sealedTube(m, pts, {
    sides: ctx.sides(12), keepRoot: true,
    radius: t => r0 * mix(1.26, 0.68, t) * (1 + 0.08 * Math.sin(t * 26)),
    section: (a, t) => 1 + 0.05 * Math.sin(a * 5 + t * 6),
    paint: (t, a, p) => {
      const q = pts[Math.round(t * (pts.length - 1))], seam = smooth(0.85, 0.99, Math.abs(Math.sin(t * 18 + a * 0.5)))
      m.root(q, UP, false).bind(t * 0.25, ph).flex(0).skin(0.35, 0.5).ink(mixc(pal.stemAt(0.18 + t * 0.55), pal.leafAt(0.45), 0.45 + seam * 0.25), ctx.ground(p)).glow(pal.glow, seam * 0.22 * lit)
    },
  })
  // Spiral crown of giant split paddle leaves (leaving a generous clear bay above the hanging banana bunch)
  const nL = ctx.count(7) + 4
  for (let i = 0; i < nL; i++) {
    let a = az + i * GOLDEN + 0.5
    const da = ((a - bunchAz + Math.PI) % TAU + TAU) % TAU - Math.PI
    if (Math.abs(da) < 0.68) a += da >= 0 ? 0.72 : -0.72
    const l = H * rng.range(0.46, 0.64), w = l * rng.range(0.28, 0.36)
    bananaFrond(ctx, m, add(top, [0, -H * 0.03 * (i / nL), 0]), a, l, w, 0.28, (ph + i * 0.08) % 1, i * 1.3 + az)
  }
  // Arching banana fruiting rachis emerging from the crown top and plunging straight down
  const bOut = [Math.cos(bunchAz), 0, Math.sin(bunchAz)], reach = H * 0.3, drop = H * 0.54
  const rPts = curve([add(top, [0, -r0 * 0.3, 0]), add(top, add(mul(bOut, reach * 0.5), [0, H * 0.07, 0])), add(top, add(mul(bOut, reach), [0, -drop * 0.12, 0])), add(top, add(mul(bOut, reach * 1.04), [0, -drop, 0]))], ctx.k(18, 9))
  m.at()
  const rachisStart = m.n
  sealedTube(m, rPts, {
    sides: ctx.sides(7), keepRoot: true,
    radius: t => r0 * mix(0.28, 0.14, t),
    paint: t => { const q = rPts[Math.round(t * (rPts.length - 1))]; m.root(q, UP, false).bind(0.25 + t * 0.12, ph).flex(0).skin(0.35, 0.55).ink(pal.stemAt(0.4 + t * 0.45)).glow(pal.glow, t * 0.28 * lit) },
  })
  return { rPts, rachisStart, rachisEnd: m.n, r0, bunchAz, ph, H }
}

function bananaFruits(ctx, m, grid, info, ripe, sz, Hfull) {
  const { pal, lit } = ctx, { rPts, rachisStart, rachisEnd, r0, bunchAz, ph, H } = info
  // 5 chunky staggered tiers of crescent banana hands clustered along the arching rachis
  const hands = 5, fLen = H * 0.122 * sz, fRad = fLen * 0.195
  for (let h = 0; h < hands; h++) {
    const t = mix(0.2, 0.78, h / (hands - 1)), o = rPts[Math.round(t * (rPts.length - 1))]
    const aBase = bunchAz + (h % 2 ? 0.45 : -0.45), hDir = [Math.cos(aBase), 0, Math.sin(aBase)]
    const snap = grid.snapStem(mad(o, hDir, r0 * 0.28), Math.max(r0 * 2.5, Hfull * 0.05), rachisStart, rachisEnd)
    if (!snap) continue
    const hRipe = clamp(ripe + (0.45 - h / hands) * 0.32, 0.15, 1), count = Math.max(5, Math.round(mix(8, 5, h / hands)))
    const inP = stalkStart(snap, Hfull), collar = Math.min(Math.max(r0 * 0.75, Hfull * 0.024), Hfull * 0.028)
    for (const sc of [1, 0.82, 0.68]) {
      const fl = fLen * mix(1.06, 0.84, h / hands) * sc, fr = fRad * sc
      const ok = placePart(m, grid, snap.p, collar, Hfull * 0.0095, () => {
        sitFruit(m, snap.p, UP, snap.flex, snap.phase, () => {
          // Fleshy crown cushion joining the banana hand into the rachis
          sealedTube(m, [inP, snap.p, mad(snap.p, hDir, fr * 0.35)], { sides: 5, keepRoot: true, radius: () => fr * 0.74, paint: () => m.skin(0.35, 0.5).ink(pal.stemAt(0.55)).glow() })
          for (let k = 0; k < count; k++) {
            const ang = aBase + ((k / Math.max(1, count - 1)) - 0.5) * 1.85, dir = [Math.cos(ang), 0, Math.sin(ang)]
            const peeled = h < 2 && hRipe > 0.65 && k % 2 === 0
            drawBananaFinger(ctx, m, mad(snap.p, dir, fr * 0.32), dir, fl, fr, hRipe, peeled, h * 5 + k)
          }
        })
      }, Hfull * 0.03)
      if (ok) break
    }
  }
  // Iconic terminal teardrop purple-crimson banana flower heart hanging at the bottom of the rachis
  const tip = rPts[rPts.length - 1], heartR = H * 0.048 * sz
  const snap = grid.snapStem(tip, Math.max(r0 * 2.5, Hfull * 0.05), rachisStart, rachisEnd)
  if (!snap) return
  const inP = stalkStart(snap, Hfull)
  placePart(m, grid, snap.p, Math.min(Math.max(r0 * 0.65, Hfull * 0.022), Hfull * 0.026), Hfull * 0.0095, () => {
    hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, heartR * 3.6, Math.min(heartR * 0.7, Hfull * 0.03), ph + 0.3, () => {
      sealedTube(m, [inP, snap.p, add(snap.p, [0, -heartR * 0.35, 0])], { sides: 5, keepRoot: true, radius: () => r0 * 0.14, paint: () => m.skin(0.35, 0.5).ink(pal.stemAt(0.75)).glow() })
      m.at(safeFrame(add(snap.p, [0, -heartR * 1.5, 0]), UP), heartR).anchor(snap.p, DOWN)
      surface(m, ctx.k(14, 8), ctx.k(10, 5), (u, v) => {
        const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
        const scale = 1 + 0.09 * Math.cos(a * 6 + v * 12) * sb
        const r = sb * (0.96 - 0.38 * (1 - v)) * scale
        return [Math.cos(a) * r, -Math.cos(b) * 1.65, Math.sin(a) * r]
      }, {
        loop: true,
        paint: (u, v) => {
          const edge = smooth(0.62, 1, Math.abs(Math.cos(u * TAU * 3 + v * 6)))
          m.skin(0.55, 0.75, 0.15).ink(mixc(pal.throat, pal.disc, v * 0.55 + edge * 0.3)).glow(pal.glow2, (0.3 + edge * 0.42 + smooth(0.25, 0, v) * 0.58) * lit)
        },
      })
      nectarDrop(ctx, m, [0, -1.62, 0], DOWN, 0.26 * (0.4 + ripe * 0.6))
      m.at()
    })
  }, Hfull * 0.025)
}

export function buildBanana(ctx, m) {
  ctx.fruited = true
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ arch: 3, clump: 2.6, twin: 2.2, tall: 2 }))
  const r0 = clamp(H * g.girth, H * 0.035, H * 0.072), ripe = ripenessOf(ctx, 0.78), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), feet = [], stems = []

  // Pass 1: build all pseudostems, paddle fronds, arching rachises and roots before placing any fruit hands
  if (plan === 'clump') {
    feet.push({ p: [0, 0, 0], r: r0 * 1.6 })
    stems.push({ info: bananaBody(ctx, m, [0, 0, 0], H, r0, a0, a0, 0.1), ripe, sz })
    for (let i = 0; i < 2; i++) {
      const a = a0 + 2.2 + i * 2.1, d = r0 * 3.8, p = [Math.cos(a) * d, 0, Math.sin(a) * d]
      feet.push({ p, r: r0 * 1.1 })
      stems.push({ info: bananaBody(ctx, m, p, H * rng.range(0.62, 0.78), r0 * 0.75, a, a, 0.4 + i * 0.3), ripe: clamp(ripe - 0.12, 0.2, 1), sz: sz * 0.88 })
    }
  } else if (plan === 'twin') {
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI + rng.range(-0.25, 0.25), d = r0 * 2.8, p = [Math.cos(a) * d, 0, Math.sin(a) * d]
      feet.push({ p, r: r0 * (i ? 1.2 : 1.5) })
      stems.push({ info: bananaBody(ctx, m, p, H * (i ? 0.84 : 1), r0 * (i ? 0.85 : 1), a, a, 0.15 + i * 0.5), ripe, sz })
    }
  } else {
    feet.push({ p: [0, 0, 0], r: r0 * 1.8 })
    stems.push({ info: bananaBody(ctx, m, [0, 0, 0], H * (plan === 'tall' ? 1.06 : 0.96), r0, a0, a0 + 0.3, 0.1), ripe, sz: sz * (plan === 'tall' ? 1.08 : 1) })
  }
  groundRoots(ctx, m, foot(r0 * 1.8), { feet })
  const grid = new MeshGrid(m, H)
  // Pass 2: place all banana hands & flower hearts clear of every frond, trunk and sibling hand
  for (const s of stems) bananaFruits(ctx, m, grid, s.info, s.ripe, s.sz, H)
  m.at()
}

// ---------------------------------------------------------------------------
// 7. CROWNBRACTS (fruitpineapple) — sword rosette, crisp diamond-armoured pineapple & bold crown tuft
// ---------------------------------------------------------------------------
function swordLeaf(ctx, m, base, az, tilt, L, W, flex, ph, asStem, pin) {
  const { pal, lit } = ctx, out = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)]
  const N = ctx.k(10, 5), pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, r = L * Math.sin(tilt) * t + L * 0.22 * t * t
    const y = Math.max(0.004, L * Math.cos(tilt) * t - L * 0.34 * t * t * Math.sin(tilt))
    pts.push(add(base, add(mul(out, r), [0, y, 0])))
  }
  const at = v => pts[Math.min(N, Math.round(clamp(v) * N))]
  m.at()
  if (pin) m.anchor(pin[0], pin[1])
  surface(m, 4, N, (u, v) => {
    const p = at(v), s = (u - 0.5) * 2, ax = Math.abs(s)
    const saw = 1 + 0.16 * Math.sin(v * 38) * smooth(0.1, 0.85, v)
    const w = W * 0.5 * (1 - v ** 1.45) * (0.65 + 0.35 * Math.sin(Math.PI * Math.min(1, v * 1.15))) * saw
    return add(p, add(mul(side, s * w), [0, ax * ax * w * 0.42, 0]))
  }, {
    thin: true,
    paint: (u, v, p) => {
      const x = Math.abs(u - 0.5) * 2, edge = smooth(0.76, 1, x)
      if (asStem) m.root(p, UP, false).bind(flex, ph)
      m.flex(asStem ? L * 0.08 : 0, v, ph).skin(0.45, 0.65).ink(mixc(pal.leafAt(clamp(0.14 + v * 0.52)), pal.rim, edge * 0.4), 0.6 + 0.4 * v).glow(pal.glow, (edge * 0.28 + smooth(0.84, 1, v) * 0.45) * lit)
    },
  })
}

function drawPineappleHead(ctx, m, base, axis, R, ripe, ph, flex) {
  const { pal, lit } = ctx, f = safeFrame(base, axis), H = R * 2.55
  sitFruit(m, base, axis, flex, ph, () => {
    m.at(f, R).anchor(base, axis)
    // Crisp diamond-eyed Fibonacci pineapple body (distinct intersecting diamond grid, lit ONLY in fissures & center eye-lenses!)
    const nu = ctx.k(46, 18), nv = ctx.k(26, 12), eyesU = 6, eyesV = 7
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      const d1 = Math.abs(Math.sin(a * eyesU + v * eyesV * Math.PI)), d2 = Math.abs(Math.sin(a * eyesU - v * eyesV * Math.PI))
      const cell = Math.min(d1, d2), dome = cell ** 0.65
      const r = (0.82 + 0.24 * dome) * (0.94 + 0.14 * Math.sin(b) ** 0.6)
      return [Math.cos(a) * sb * r, 1.24 - Math.cos(b) * 1.28, Math.sin(a) * sb * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const a = u * TAU, d1 = Math.abs(Math.sin(a * eyesU + v * eyesV * Math.PI)), d2 = Math.abs(Math.sin(a * eyesU - v * eyesV * Math.PI))
        const cell = Math.min(d1, d2), fissure = smooth(0.24, 0.02, cell), lens = smooth(0.76, 0.96, d1 * d2)
        const baseCol = ripeTone(pal, ripe, 1 - v * 0.85, cell * 0.8)
        const col = mixc(mixc(baseCol, pal.tip, lens * 0.78), pal.throat, fissure * 0.75)
        m.skin(0.32 + lens * 0.55, 0.72, 0.22).ink(col, 0.55 + 0.45 * smooth(0, 0.7, v)).glow(lens > 0.35 ? pal.glow2 : pal.glow, (fissure * (0.28 + ripe * 0.68) + lens * (0.4 + ripe * 0.55)) * lit)
      },
    })
    // Pointed curved scale-bracts rising out of the diamond eyes along Fibonacci spirals
    const nBr = ctx.count(36) + 16
    for (let i = 0; i < nBr; i++) {
      const t = mix(0.14, 0.88, (i + 0.5) / nBr), a = i * GOLDEN, b = t * Math.PI, r = Math.sin(b) * 0.94
      const p = [Math.cos(a) * r, 1.24 - Math.cos(b) * 1.28, Math.sin(a) * r]
      const dir = norm([Math.cos(a) * 0.72, 0.82, Math.sin(a) * 0.72])
      turned(m, mad(p, dir, -0.06), dir, 0.14, CLOSED_SPIKE, {
        sides: 3, paint: v => m.skin(0.38, 0.65).ink(mixc(pal.leafAt(0.35), pal.tip, v)).glow(pal.glow, v * v * (0.32 + ripe * 0.52) * lit),
      })
    }
    // Bold spiky crown tuft of sword leaves bursting from the top of the pineapple (sharing its pivot!)
    const crownTop = mad(base, f.y, H * 0.96), nC = ctx.count(16) + 10
    for (let i = 0; i < nC; i++) {
      const q = i / nC, a = i * GOLDEN, tilt = mix(0.14, 1.15, q), L = R * mix(1.9, 0.88, q)
      swordLeaf(ctx, m, crownTop, a, tilt, L, R * 0.34, flex, ph, false, [base, axis])
    }
    m.at()
  })
}

export function buildPineapple(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ single: 2.4, cluster: 3, tall: 2.2, twin: 2.5 }))
  const ripe = ripenessOf(ctx, 0.82), sz = clamp(g.fruitSize ?? 1, 0.55, 1.6), a0 = rng.range(0, TAU), feet = [], heads = []

  const rosetteBody = (center, scale, ph) => {
    feet.push({ p: center, r: H * 0.1 * scale })
    const n = ctx.count(22) + 12, stalkH = H * (plan === 'tall' ? 0.34 : 0.24) * scale, fruitR = H * 0.16 * scale * sz
    const leafScale = plan === 'cluster' || plan === 'twin' ? 0.78 : 1
    // Flared basal sword-leaf rosette built as part = 0 stems, staying cleanly clear of every pineapple belly
    for (let i = 0; i < n; i++) {
      const q = i / n, a = a0 + i * GOLDEN, tilt = mix(0.66, 1.42, q), L = H * mix(0.42, 0.66, q) * scale * leafScale * rng.range(0.88, 1.12)
      swordLeaf(ctx, m, add(center, [Math.cos(a) * H * 0.03 * scale, H * 0.01, Math.sin(a) * H * 0.03 * scale]), a, tilt, L, H * 0.072 * scale, 0.06, (ph + i * 0.04) % 1, true, null)
    }
    const top = add(center, [0, stalkH, 0])
    m.at()
    sealedTube(m, [center, add(center, [0, stalkH * 0.5, 0]), top], {
      sides: ctx.sides(8), keepRoot: true,
      radius: t => H * 0.05 * scale * (1.18 - t * 0.16),
      paint: t => m.root([center[0], center[1] + stalkH * t, center[2]], UP, false).bind(t * 0.12, ph).flex(0).skin(0.35, 0.45).ink(pal.leafAt(0.18 + t * 0.25)).glow(),
    })
    heads.push({ top, axis: norm([rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)]), fruitR, ph })
  }

  if (plan === 'cluster') {
    rosetteBody([0, 0, 0], 1, 0.1)
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * 2.8 + 0.7, d = H * 0.68
      rosetteBody([Math.cos(a) * d, 0, Math.sin(a) * d], rng.range(0.55, 0.68), 0.4 + i * 0.3)
    }
  } else if (plan === 'twin') {
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI, d = H * 0.42
      rosetteBody([Math.cos(a) * d, 0, Math.sin(a) * d], i ? 0.78 : 0.96, 0.15 + i * 0.45)
    }
  } else {
    rosetteBody([0, 0, 0], 1, 0.1)
  }
  groundRoots(ctx, m, foot(H * 0.12), { feet })
  for (const h of heads) drawPineappleHead(ctx, m, h.top, h.axis, h.fruitR, ripe, h.ph, 0.12)
  m.at()
}

// ---------------------------------------------------------------------------
// 8. SKYHUSKS (fruitcoconut) — curved ringed palm, arching feather fronds & glowing-eyed coconuts
// ---------------------------------------------------------------------------
function palmFrond(ctx, m, crown, az, L, flex, ph, droop, scale = 1) {
  const { pal, lit } = ctx, out = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)]
  const N = ctx.k(13, 7), pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, r = L * t * 0.94, y = L * (0.46 * Math.sin(t * Math.PI * 0.72) - droop * t * t)
    pts.push(add(crown, add(mul(out, r), [0, y, 0])))
  }
  const fs = frames(pts), at = t => fs[Math.round(clamp(t) * N)]
  m.at()
  sealedTube(m, pts, {
    sides: ctx.sides(5), keepRoot: true, cap: 'point',
    radius: t => L * 0.015 * (1.2 - t * 0.85),
    paint: t => { const f = at(t); m.root(f.o, UP, false).bind(flex, ph).flex(L * 0.12, t, ph).skin(0.35, 0.45).ink(pal.stemAt(0.45 + t * 0.45)).glow() },
  })
  // Pinnate feather leaflets along both sides of the rachis, pivoted on the rachis as stems so fronds never slip
  const pairs = Math.max(7, Math.round((ctx.count(13) + 7) * scale))
  for (let i = 1; i <= pairs; i++) {
    const t = mix(0.14, 0.96, i / pairs), f = at(t), env = Math.sin(Math.PI * t) ** 0.55
    const lLen = L * 0.26 * env, lW = L * 0.022
    for (const sg of [-1, 1]) {
      const ld = norm(add(mul(side, sg * 0.82), add(mul(f.y, 0.42), [0, -0.42, 0]))), sSide = cross(ld, UP)
      surface(m, 2, 3, (u, v) => {
        const sx = (u - 0.5) * 2, w = lW * Math.sin(Math.PI * (0.1 + v * 0.9)) ** 0.7 * (1 - v * 0.4)
        return add(f.o, add(mul(ld, v * lLen), add(mul(sSide, sx * w), [0, -v * v * lLen * 0.28, 0])))
      }, {
        thin: true,
        paint: (u, v, p) => m.root(p, UP, false).bind(flex, ph).flex(L * 0.12, t, ph).skin(0.62, 0.58).ink(pal.leafAt(clamp(0.16 + t * 0.4 + v * 0.28)), 0.65 + 0.35 * v).glow(pal.glow, smooth(0.68, 1, v) * 0.2 * lit),
      })
    }
  }
}

function drawSkyCoconut(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, open = smooth(0.4, 1, ripe), nu = ctx.k(18, 9), nv = ctx.k(12, 6)
  // Unmistakable 3-sided rounded-triangular coconut husk with 3 glowing "eyes" near the lower end
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const tri = 1 + 0.12 * Math.cos(a * 3 + seed) * sb
    const ridge = Math.abs(Math.sin(a * 1.5 + seed * 0.5)) ** 10 * open * sb
    const k = tri * (1 - ridge * 0.12)
    return [Math.cos(a) * sb * k * 0.92, -Math.cos(b) * 1.24, Math.sin(a) * sb * k * 0.92]
  }, {
    loop: true,
    paint: (u, v) => {
      const a = u * TAU, b = v * Math.PI
      const seam = Math.abs(Math.sin(a * 1.5 + seed * 0.5)) ** 14 * open * Math.sin(b)
      let eye = 0
      for (let e = 0; e < 3; e++) {
        const ea = e / 3 * TAU + seed, da = Math.abs(((a - ea + Math.PI) % TAU + TAU) % TAU - Math.PI)
        eye = Math.max(eye, Math.exp(-((da * 3.6) ** 2 + ((v - 0.22) * 8.5) ** 2)))
      }
      const husk = mixc(pal.stemAt(0.28 + v * 0.35), ripeTone(pal, ripe, v, 0.4), 0.55)
      const col = mixc(mixc(husk, pal.rim, seam * 0.7), pal.tip, eye * (0.45 + open * 0.55))
      m.skin(0.22 + (eye + seam) * 0.65, 0.4 + eye * 0.55, 0.15).ink(col, 0.55 + 0.45 * v).glow(eye > 0.3 ? pal.glow2 : pal.glow, clamp(eye * (0.5 + open * 0.5) + seam * 0.78) * lit)
    },
  })
}

function palmBody(ctx, m, footP, H, r0, az, lean, ph, sc = 1) {
  const { rng, pal, lit } = ctx, N = ctx.k(20, 10), pts = []
  const out = [Math.cos(az), 0, Math.sin(az)]
  for (let i = 0; i <= N; i++) {
    const t = i / N, arch = Math.sin(t * Math.PI * 0.85) * H * lean * 0.26 + t * t * H * lean * 0.14
    pts.push(add(footP, add(mul(out, arch), [0, t * H * 0.88, 0])))
  }
  const crown = pts[N], topDir = norm(sub(crown, pts[N - 1]))
  // Curved ringed palm trunk (part = 0 stem)
  m.at()
  const trunkStart = m.n
  sealedTube(m, pts, {
    sides: ctx.sides(12), keepRoot: true,
    radius: t => r0 * mix(1.5, 0.52, t ** 0.7) * (1 + 0.07 * Math.sin(t * 78)),
    paint: (t, a, p) => {
      const q = pts[Math.round(t * N)], ring = smooth(0.75, 1, Math.sin(t * 78))
      m.root(q, UP, false).bind(t * 0.55, ph).flex(0).skin(0.22, 0.35).ink(ctx.mark(mixc(pal.stemAt(0.12 + t * 0.65), pal.rim, ring * 0.24), p, t), ctx.ground(p)).glow(pal.glow, ring * 0.16 * lit)
    },
  })
  const trunkEnd = m.n
  // Arching crown of pinnate feather fronds
  const nF = Math.max(7, Math.round((ctx.count(9) + 5) * (0.65 + 0.35 * sc)))
  for (let i = 0; i < nF; i++) {
    const a = az + i * GOLDEN, upper = i < nF * 0.45
    palmFrond(ctx, m, add(crown, [0, upper ? r0 * 0.22 : 0, 0]), a, H * rng.range(0.32, 0.44), 0.55, (ph + i * 0.07) % 1, upper ? 0.08 : 0.24, 0.7 + 0.3 * sc)
  }
  const under = mad(crown, topDir, -r0 * 1.45)
  return { under, topDir, r0, az, ph, H, trunkStart, trunkEnd }
}

function palmCoconuts(ctx, m, grid, info, ripe, sz, Hfull) {
  const { rng, pal, lit } = ctx, { under, topDir, r0, az, ph, H, trunkStart, trunkEnd } = info
  const nC = ctx.count(6) + 5, R = H * 0.048 * sz, tf = safeFrame(under, topDir)
  // Place each coconut on its own snapped bark mount, validated against every frond, trunk and sibling coconut
  for (let i = 0; i < nC; i++) {
    const row = i < 5 ? 0 : 1, a = az + i * GOLDEN
    const sideDir = norm(add(mul(tf.x, Math.cos(a)), mul(tf.z, Math.sin(a))))
    const mountGuess = add(mad(under, sideDir, r0 * 0.58), mul(tf.y, -row * R * 1.35))
    const snap = grid.snapStem(mountGuess, Math.max(r0 * 3, Hfull * 0.05), trunkStart, trunkEnd)
    if (!snap) continue
    const cRipe = clamp(ripe + rng.range(-0.22, 0.18), 0.15, 1), open = smooth(0.4, 1, cRipe)
    const dropLen = i % 2 === 0 ? rng.range(1.1, 2.2) : 0, inP = stalkStart(snap, Hfull)
    const collar = Math.min(Math.max(r0 * 0.9, Hfull * 0.024), Hfull * 0.028)
    for (const push of [1.05, 1.38]) {
      const c = add(mad(snap.p, sideDir, R * (row ? 1.55 : 1.3) * push), [0, -R * (1.28 + row * 0.78), 0])
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, R * 1.02)
      const ok = placePart(m, grid, snap.p, collar, Hfull * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, R * (3.2 + dropLen), Math.min(R * 0.85, Hfull * 0.036), (ph + i * 0.11) % 1, () => {
          sealedTube(m, [inP, snap.p, lerp(snap.p, top, 0.5), top], { sides: 5, keepRoot: true, radius: () => R * 0.14, paint: () => m.skin(0.25, 0.35).ink(pal.stemAt(0.6)).glow() })
          m.at(safeFrame(c, dirUp), R).anchor(snap.p, DOWN)
          drawSkyCoconut(ctx, m, cRipe, i * 2.3 + az)
          m.at()
          // Glowing milky nectar thread hanging straight down under gravity from the bottom of the coconut!
          if (open > 0.35 && dropLen > 0.4) {
            const d0 = add(c, [0, -R * 0.88, 0]), dEnd = add(c, [0, -R * (1.15 + dropLen), 0])
            sealedTube(m, [d0, lerp(d0, dEnd, 0.5), dEnd], {
              sides: 4, keepRoot: true, radius: t => R * 0.048 * (1.2 - t * 0.58),
              paint: t => m.skin(0.85, 0.95).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * t) * open * lit),
            })
            nectarDrop(ctx, m, dEnd, DOWN, R * 0.2 * open)
          }
        })
      }, Hfull * 0.05)
      if (ok) break
    }
  }
}

export function buildCoconut(ctx, m) {
  ctx.fruited = true
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ leaning: 3, twin: 2.4, grove: 2.2, tall: 2 }))
  const r0 = clamp(H * g.girth, H * 0.018, H * 0.036), ripe = ripenessOf(ctx, 0.8), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), feet = [], palms = []

  // Pass 1: build all palm trunks, fronds and roots first so no palm's fronds ever intersect a sibling's coconuts
  if (plan === 'twin') {
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI + rng.range(-0.3, 0.3), p = [Math.cos(a) * r0 * 3.0, 0, Math.sin(a) * r0 * 3.0]
      feet.push({ p, r: r0 * (i ? 1.5 : 1.8) })
      palms.push({ info: palmBody(ctx, m, p, H * (i ? 0.82 : 1), r0 * (i ? 0.86 : 1), a, rng.range(0.45, 0.85), 0.1 + i * 0.5, i ? 0.8 : 1), sz })
    }
  } else if (plan === 'grove') {
    for (let i = 0; i < 3; i++) {
      const a = a0 + i / 3 * TAU + rng.range(-0.22, 0.22), sc = [1, 0.78, 0.62][i], p = [Math.cos(a) * r0 * 4.6, 0, Math.sin(a) * r0 * 4.6]
      feet.push({ p, r: r0 * 1.4 * sc })
      palms.push({ info: palmBody(ctx, m, p, H * sc, r0 * (0.75 + sc * 0.25), a, rng.range(0.45, 0.9), i / 3, sc), sz: sz * (0.8 + sc * 0.2) })
    }
  } else {
    feet.push({ p: [0, 0, 0], r: r0 * 2.2 })
    palms.push({ info: palmBody(ctx, m, [0, 0, 0], H, r0, a0, plan === 'tall' ? rng.range(0.15, 0.35) : rng.range(0.55, 0.95), 0.1, 1), sz })
  }
  groundRoots(ctx, m, foot(r0 * 2.2), { feet })
  const grid = new MeshGrid(m, H)
  // Pass 2: hang coconuts cleanly beneath each crown
  for (const p of palms) palmCoconuts(ctx, m, grid, p.info, ripe, p.sz, H)
  m.at()
}

// ---------------------------------------------------------------------------
// 9. FLAMECALES (fruitdragonfruit) — 3-winged cactus fountain & glowing flame-scaled dragonfruits
// ---------------------------------------------------------------------------
function drawDragonfruit(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, split = smooth(0.54, 1, ripe), nu = ctx.k(22, 10), nv = ctx.k(12, 6)
  // Oval crimson/magenta body; ripest fruits split open on the outward face (+y) to expose starry white flesh + black seeds
  if (split > 0.28) {
    splitHull(m, nu, nv, 4, 8, {
      openAngle: mix(0.5, 1.12, split), thick: 0.16, stretch: 1.26,
      paint: ({ zone, s, a, p }) => {
        if (zone === 0) m.skin(0.42, 0.78, 0.12).ink(ripeTone(pal, ripe, s, 0.5 + 0.5 * Math.cos(a + seed)), 0.62 + 0.38 * s).glow(pal.glow, 0.12 * ripe * lit)
        else if (zone === 1) m.skin(0.65, 0.85).ink(mixc(pal.disc, pal.tip, s)).glow(pal.glow, 0.42 * lit)
        else {
          // Starry glowing opalescent-white flesh speckled with jet-black dragonfruit seeds
          const [c1] = cells(p[0] * 11 + seed * 7, p[1] * 11, p[2] * 11), blackSeed = smooth(0.24, 0.1, c1)
          const flesh = mixc(pal.tip, [0.96, 0.98, 1], 0.7)
          m.skin(0.88 * (1 - blackSeed), 0.95, 0.2).ink(mixc(flesh, [0.02, 0.02, 0.03], blackSeed), 0.9).glow(pal.glow2, (1 - blackSeed) * 0.88 * split * lit)
        }
      },
    })
    // Crisp 3D glossy jet-black dragonfruit seed beads nestled across the glowing white starry interior!
    const nSeeds = ctx.count(14) + 10, openA = mix(0.5, 1.12, split), rIn = 0.82
    for (let i = 0; i < nSeeds; i++) {
      const q = Math.sqrt((i + 0.35) / nSeeds), a = i * GOLDEN + seed * 7
      const phi = q * clamp((Math.PI - openA) * 0.84, 0.35, Math.PI - 0.55)
      const p = [Math.cos(a) * Math.sin(phi) * rIn, -Math.cos(phi) * rIn * 1.26, Math.sin(a) * Math.sin(phi) * rIn]
      const dir = norm([-p[0] * 0.5, 0.88 - p[1] * 0.3, -p[2] * 0.5])
      turned(m, mad(p, dir, -0.02), dir, 0.058, CLOSED_SEED, { sides: 4, paint: () => m.skin(0.08, 0.98).ink([0.02, 0.02, 0.03]).glow() })
    }
  } else {
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      return [Math.cos(a) * sb * 0.96, -Math.cos(b) * 1.26, Math.sin(a) * sb * 0.96]
    }, {
      loop: true,
      paint: (u, v) => m.skin(0.42, 0.78, 0.12).ink(ripeTone(pal, ripe, v, 0.5 + 0.5 * Math.cos(u * TAU + seed)), 0.6 + 0.4 * v).glow(pal.glow, 0.12 * ripe * lit),
    })
  }
  // Sweeping upturned flame-scales flaring off the skin with blazing neon-green/cyan curling tips!
  const nS = ctx.count(20) + 14
  for (let i = 0; i < nS; i++) {
    const t = mix(0.12, 0.86, (i + 0.5) / nS), a = i * GOLDEN + seed * 3, b = t * Math.PI
    if (split > 0.28 && t > 0.58) continue // keep the starry split mouth clear
    const r0 = Math.sin(b) * 0.9, y0 = -Math.cos(b) * 1.22, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    const L = 0.84 * (0.72 + 0.46 * Math.sin(b))
    surface(m, 3, 5, (u, v) => {
      const s = (u - 0.5) * 2, w = 0.3 * Math.sin(Math.PI * (0.1 + v * 0.88)) ** 0.7 * (1 - v * 0.45)
      const reach = r0 + v * L * 0.64 + v * v * L * 0.28, lift = y0 + v * L * 0.74 - v * v * L * 0.16
      return [out[0] * reach + side[0] * s * w, lift, out[2] * reach + side[2] * s * w]
    }, {
      thin: true,
      paint: (u, v) => {
        const tip = smooth(0.42, 1, v)
        const col = mixc(ripeTone(pal, ripe, t, 0.6), pal.leafAt(0.75), tip * 0.88)
        m.skin(0.55 + tip * 0.3, 0.75).ink(col, 0.65 + 0.35 * v).glow(pal.glow, (0.1 + tip * 0.85) * lit)
      },
    })
  }
  // Nectar drip anchored straight onto the solid bottom hull rim (never floating in the open mouth!)
  if (split > 0.32) nectarDrop(ctx, m, [0, -0.1, 0.9], [0, 0, 1], 0.16 * split)
}

export function buildDragonfruit(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ fountain: 3, arch: 2.4, column: 2.4, sprawl: 2.4 }))
  const r0 = clamp(H * g.girth, H * 0.024, H * 0.052), ripe = ripenessOf(ctx, 0.82), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), arms = clamp(Math.round(g.arms ?? 8), 5, 11)
  const cactusLimbs = []

  if (plan === 'fountain' || plan === 'column') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.1), H * (plan === 'column' ? 0.9 : 0.62), { r0: r0 * 1.45, r1: r0 * 0.88, steps: 12, wander: 0.22, flare: 0.95, tip: false })
    const top = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < arms; i++) {
      const a = a0 + i / arms * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      const from = plan === 'column' ? G.at(trunk, mix(0.36, 0.96, i / arms)) : top
      const L = H * rng.range(0.52, 0.78)
      cactusLimbs.push(G.limb(from.p, outDir(a, 0.55), L, { r0: r0 * 0.86, r1: r0 * 0.5, steps: 12, wander: 0.24, bend: [mul(side, -1), 1.82], depth: 1, from, tip: true }))
    }
  } else if (plan === 'arch') {
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], span = H * 0.42
      const pts = curve([mul(out, span), add(mul(out, span * 0.94), add(mul(side, (i ? 1 : -1) * H * 0.04), [0, H * 0.54, 0])), add(mul(out, span * 0.25), [0, H * 0.9, 0]), [0, H * 0.88, 0]], 14)
      const host = limbOf(G, pts, r0 * 1.15, r0 * 0.65, 0, null, false, 0.95)
      cactusLimbs.push(host)
      for (let k = 0; k < 4; k++) {
        const nd = G.at(host, mix(0.36, 0.94, k / 3)), az = a + (k % 2 ? 1.15 : -1.15)
        const s = [-Math.sin(az), 0, Math.cos(az)]
        cactusLimbs.push(G.limb(nd.p, outDir(az, 0.72), H * rng.range(0.38, 0.6), { r0: r0 * 0.78, r1: r0 * 0.46, steps: 10, wander: 0.26, bend: [mul(s, -1), 1.52], depth: 1, from: nd, tip: true }))
      }
    }
  } else {
    for (let i = 0; i < arms; i++) {
      const a = a0 + i / arms * TAU + rng.range(-0.22, 0.22), side = [-Math.sin(a), 0, Math.cos(a)]
      cactusLimbs.push(G.limb([Math.cos(a) * r0, 0, Math.sin(a) * r0], outDir(a, rng.range(0.28, 0.62)), H * rng.range(0.65, 1.05), { r0: r0 * 0.9, r1: r0 * 0.52, steps: 14, wander: 0.26, bend: [mul(side, -1), 1.42], flare: 0.75, depth: 0, tip: true }))
    }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })

  // Woody support post (if any) + unmistakable 3-winged scalloped triangular dragonfruit cactus stems!
  const stemStart = m.n
  for (const l of sk.limbs) {
    if (!cactusLimbs.includes(l)) { barkLimbs(ctx, m, [l], { ribs: 6, dark: 0.65, glow: 0.08 }); continue }
    const t0 = m.solid.length
    m.skin(0.32, 0.55)
    limbTube(ctx, m, l, {
      sides: 15, dense: 3,
      section: (a, t) => (0.66 + 0.46 * Math.max(0, Math.cos(a * 3)) ** 1.3) * (1 + 0.16 * Math.sin(t * 28)),
      color: (t, T, a) => {
        const wing = Math.max(0, Math.cos(a * 3)) ** 3
        return mixc(pal.leafAt(clamp(0.16 + T * 0.36)), pal.rim, wing * 0.32)
      },
      glow: (t, T, a) => [pal.glow, Math.max(0, Math.cos(a * 3)) ** 6 * smooth(0.5, 1, Math.sin(t * 28)) * 0.42 * ctx.lit],
    })
    seal(m, t0)
  }
  const stemEnd = m.n
  const grid = new MeshGrid(m, H)

  // Vivid flame-scaled dragonfruits perched cleanly outside the 3-winged cactus arms
  const R0 = H * 0.074 * sz, placed = [], want = clamp(Math.round((g.crop ?? 11) * Math.max(0.4, ctx.detail)), 5, 16)
  const spots = []
  for (const l of cactusLimbs) {
    for (const frac of [0.46, 0.72, 0.96]) {
      const nd = l.nodes[Math.min(l.nodes.length - 1, Math.round(frac * (l.nodes.length - 1)))]
      if (nd.p[1] > H * 0.2) spots.push({ nd, limb: l, score: rng.next() + frac * 0.45 })
    }
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const ph = rng.next(), hDir = horizOut(nd.p, ph * TAU), out = norm([hDir[0], -0.08, hDir[2]])
    const snap = grid.snapStem(mad(nd.p, out, nd.r * 1.25), Math.max(nd.r * 3.5, H * 0.06), stemStart, stemEnd)
    if (!snap) continue
    const fRipe = clamp(ripe + rng.range(-0.22, 0.18), 0.2, 1), inP = stalkStart(snap, H)
    const collar = Math.min(Math.max(nd.r * 0.85, H * 0.024), H * 0.028)
    for (const sc of [1, 0.8]) {
      const r = R0 * sc * rng.range(0.82, 1.16), ax = norm(add(mul(out, 0.94), [0, 0.14, 0]))
      const c = mad(snap.p, ax, r * 1.62)
      if (!fruitFits(c, r * 1.5, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r * 1.2 })) continue
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        sitFruit(m, snap.p, ax, snap.flex, snap.phase, () => {
          sealedTube(m, [inP, snap.p, mad(c, mul(ax, -1), r * 0.85)], { sides: 5, keepRoot: true, radius: t => r * mix(0.2, 0.24, t), paint: () => m.skin(0.35, 0.5).ink(pal.leafAt(0.35)).glow() })
          m.at(safeFrame(c, ax), r).anchor(snap.p, ax)
          drawDragonfruit(ctx, m, fRipe, ph * 19)
          m.at()
        })
      }, H * 0.03)
      if (ok) { placed.push({ c, r: r * 1.5 }); break }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 10. THORNVAULTS (fruitdurian) — buttressed rainforest giant with fiercely spiked ramiflorous durians
// ---------------------------------------------------------------------------
function drawSpikedDurian(ctx, m, ripe, seed) {
  const { pal, lit } = ctx, split = smooth(0.54, 1, ripe), nu = ctx.k(24, 10), nv = ctx.k(14, 7)
  // Heavy 5-lobed ovoid shell that cleaves along its 5 sutures when dead ripe, bulging with luminous custard arils
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const suture = Math.abs(Math.cos(a * 2.5)) ** 14 * sb * split
    const lobe = 1 + 0.06 * Math.cos(a * 5) * sb
    const r = lobe * (1 - suture * 0.28)
    return [Math.cos(a) * sb * r * 0.94, -Math.cos(b) * 1.24, Math.sin(a) * sb * r * 0.94]
  }, {
    loop: true,
    paint: (u, v) => {
      const a = u * TAU, suture = Math.abs(Math.cos(a * 2.5)) ** 16 * Math.sin(v * Math.PI) * split
      const shell = mixc(pal.leafAt(0.24 + v * 0.24), ripeTone(pal, ripe, v, 0.45), 0.45)
      m.skin(0.2 + suture * 0.65, 0.35 + suture * 0.5).ink(mixc(shell, pal.tip, suture * 0.9), 0.55 + 0.45 * v).glow(pal.glow2, suture * 0.95 * lit)
    },
  })
  // Rows of thick pyramidal 4-sided durian thorns all over the armoured shell, ember-lit at every warning tip!
  const nSp = ctx.count(50) + 24
  for (let i = 0; i < nSp; i++) {
    const t = mix(0.12, 0.88, (i + 0.5) / nSp), a = i * GOLDEN + seed * 3, b = t * Math.PI, sb = Math.sin(b)
    if (split > 0.35 && Math.abs(Math.cos(a * 2.5)) > 0.94) continue
    const p = [Math.cos(a) * sb * 0.88, -Math.cos(b) * 1.18, Math.sin(a) * sb * 0.88], dir = norm([Math.cos(a) * sb, -Math.cos(b) * 0.78, Math.sin(a) * sb])
    turned(m, p, dir, 0.185 * (0.75 + 0.35 * sb), CLOSED_SPIKE, {
      sides: 4,
      paint: v => {
        const tip = smooth(0.52, 1, v)
        m.skin(0.18 + tip * 0.5, 0.45 + tip * 0.45).ink(mixc(pal.leafAt(0.3), pal.rim, tip * 0.75), 0.6 + 0.4 * v).glow(pal.glow, tip * (0.25 + ripe * 0.65) * lit)
      },
    })
  }
  // Luminous golden-custard aril lobes bulging out of the cracked sutures on the ripest durians
  if (split > 0.3) {
    for (let s = 0; s < 5; s++) {
      const a = s / 5 * TAU
      for (let k = 0; k < 2; k++) {
        const y = mix(-0.42, 0.38, k), p = [Math.cos(a) * 0.76, y, Math.sin(a) * 0.76], dir = [Math.cos(a), 0, Math.sin(a)]
        turned(m, p, dir, 0.24 * split, CLOSED_BALL, {
          sides: 5, paint: v => m.skin(0.85, 0.95, 0.15).ink(mixc(pal.disc, pal.tip, 0.5 + 0.5 * v)).glow(pal.glow2, (0.68 + 0.32 * v) * split * lit),
        })
      }
    }
    nectarDrop(ctx, m, [0, -1.2, 0], DOWN, 0.18 * split)
  }
}

export function buildDurian(ctx, m) {
  ctx.fruited = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ buttress: 3, vase: 2.5, tiered: 2.2, twin: 2 }))
  const r0 = clamp(H * g.girth, H * 0.036, H * 0.072), ripe = ripenessOf(ctx, 0.8), sz = clamp(g.fruitSize ?? 1, 0.55, 1.7)
  const a0 = rng.range(0, TAU), G = new Grower(rng), boughs = [], twigs = []
  const arms = clamp(Math.round(g.arms ?? 6), 4, 9)

  const addTree = (footP, hScale, trunkR, az) => {
    const trunk = G.limb(footP, outDir(az, 0.12), H * hScale * (plan === 'vase' ? 0.52 : 0.88), { r0: trunkR, r1: trunkR * (plan === 'vase' ? 0.62 : 0.24), steps: 14, wander: 0.18, flare: 1.25, tip: plan !== 'vase' })
    const tiers = plan === 'tiered' ? 4 : plan === 'vase' ? 1 : 3
    for (let j = 0; j < tiers; j++) {
      const v = plan === 'vase' ? 1 : mix(0.46, 0.92, j / Math.max(1, tiers - 1)), nd = G.at(trunk, v)
      const n = plan === 'vase' ? arms : Math.max(3, Math.round(arms * mix(0.8, 0.45, j / tiers)))
      for (let i = 0; i < n; i++) {
        const a = az + j * 1.1 + i / n * TAU + rng.range(-0.2, 0.2), L = H * hScale * (plan === 'vase' ? rng.range(0.46, 0.58) : mix(0.46, 0.24, j / Math.max(1, tiers)) * rng.range(0.85, 1.12))
        const b = G.limb(nd.p, outDir(a, plan === 'vase' ? 1.14 : 1.38), L, { r0: nd.r * 0.58, r1: nd.r * 0.16, steps: 9, wander: 0.22, rise: plan === 'vase' ? 0.16 : -0.08, depth: 1, from: nd, tip: true })
        boughs.push(b)
        for (let k = 0; k < 2; k++) {
          const q = G.at(b, mix(0.55, 0.9, k)), tw = G.limb(q.p, outDir(a + (k ? 0.65 : -0.65), 1.2), L * 0.4, { r0: q.r * 0.6, r1: H * 0.004, steps: 5, wander: 0.25, rise: 0.15, depth: 2, from: q, tip: true })
          twigs.push(tw)
        }
      }
    }
  }
  if (plan === 'twin') {
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI
      addTree([Math.cos(a) * r0 * 1.2, 0, Math.sin(a) * r0 * 1.2], i ? 0.84 : 1, r0 * (i ? 0.82 : 1), a)
    }
  } else addTree([0, 0, 0], 1, r0, a0)

  const sk = G.done()
  groundRoots(ctx, m, sk, { feet: groundFeet(sk, H) })
  const stemStart = m.n
  barkLimbs(ctx, m, sk.limbs, { ribs: 8, dark: 0.8, glow: 0.12 })
  const stemEnd = m.n

  const leafL = H * 0.084, leafW = leafL * 0.38
  foliageCanopy(ctx, m, twigs, leafL, leafW, { per: 4, curl: 0.4, glow: 0.08 })
  const grid = new MeshGrid(m, H)

  // Ramiflory: heavy spiked durians hanging straight from the thick inner/mid undersides of the boughs!
  const want = clamp(Math.round((g.crop ?? 12) * Math.max(0.4, ctx.detail)), 5, 18)
  const R0 = H * 0.048 * sz, placed = [], spots = []
  for (const b of boughs) {
    for (let j = 1; j < b.nodes.length - 1; j++) {
      const nd = b.nodes[j]
      if (nd.p[1] > H * 0.3) spots.push({ nd, limb: b, score: rng.next() + (1 - j / b.nodes.length) * 0.35 })
    }
  }
  for (const tw of twigs) {
    const nd = tw.nodes[Math.floor(tw.nodes.length * 0.5)]
    if (nd && nd.p[1] > H * 0.3) spots.push({ nd, limb: tw, score: rng.next() * 0.6 })
  }
  spots.sort((a, b) => b.score - a.score)
  for (const { nd, limb } of spots) {
    if (placed.length >= want) break
    const snap = grid.snapStem(mad(nd.p, DOWN, nd.r), Math.max(nd.r * 3, H * 0.05), stemStart, stemEnd)
    if (!snap) continue
    const ph = rng.next(), fRipe = clamp(ripe + rng.range(-0.22, 0.18), 0.2, 1), inP = stalkStart(snap, H)
    for (const [sc, slMul] of [[1, 1], [1, 1.45], [0.82, 1.25]]) {
      const r = R0 * sc * rng.range(0.86, 1.15), sl = r * rng.range(0.75, 1.35) * slMul, bound = r * 1.55
      const c = add(snap.p, [0, -(sl + r * 1.25), 0])
      if (!fruitFits(c, bound, placed, sk.limbs, H, { skipLimb: limb, skipP: snap.p, skipR: nd.r * 2.5 + r * 1.2 })) continue
      const dirUp = norm(sub(snap.p, c)), top = mad(c, dirUp, r * 1.12)
      const collar = Math.min(Math.max(r * 0.52, H * 0.022), H * 0.028)
      const ok = placePart(m, grid, snap.p, collar, H * 0.0095, () => {
        hangFruit(m, snap.p, DOWN, snap.flex, snap.phase, sl + r * 2.8, Math.min((sl + r * 2.4) * 0.24, H * 0.035), ph, () => {
          sealedTube(m, [inP, snap.p, top], { sides: 5, keepRoot: true, radius: t => r * mix(0.14, 0.11, t), paint: () => m.skin(0.22, 0.35).ink(pal.stemAt(0.55)).glow() })
          m.at(safeFrame(c, dirUp), r).anchor(snap.p, DOWN)
          drawSpikedDurian(ctx, m, fRipe, ph * 17)
          m.at()
        })
      }, H * 0.03)
      if (ok) { placed.push({ c, r: bound }); break }
    }
  }
  m.at()
}
