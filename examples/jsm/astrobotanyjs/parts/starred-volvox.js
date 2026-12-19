// Volvoxes: hollow glass spheres that roll slowly, laced with somatic cells and beating cilia, holding
// tethered hollow glass daughter spheres inside, and luminous granddaughter spheres inside those.
import { add, clamp, cross, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { mixc, seal, sealedTube, UP } from './starred.js'

/** Evenly spaced unit directions over a sphere via golden spiral. */
function fibSphere(n, a0 = 0) {
  const out = []
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), a = a0 + i * GOLDEN
    out.push([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  return out
}

/** Pack non-overlapping sub-spheres inside an outer sphere of radius outerR (centered at c). */
function packInside(rng, c, outerR, count, rMin, rMax, { bulgeDir = null, minWall = 0.08, existing = [], avoid = null } = {}) {
  const out = [...existing]
  for (let i = 0; i < count; i++) {
    const frac = i / Math.max(1, count - 1)
    let r = mix(rMax, rMin, frac ** 0.8) * rng.range(0.88, 1.12)
    let best = null, bestScore = -1e9
    for (let tries = 0; tries < 48; tries++) {
      const d = rng.dir(), maxDist = Math.max(0.01, outerR * (1 - minWall) - r)
      const q = rng.range(0.18, 1) ** 0.55 * maxDist
      let p = mad(c, d, q)
      if (bulgeDir) p = mad(p, bulgeDir, outerR * 0.12)
      const fromC = dist(p, c)
      if (fromC + r > outerR * (1 - minWall * 0.7)) {
        const shrink = (outerR * (1 - minWall * 0.7) - r) / (fromC || 1)
        if (shrink <= 0) continue
        p = mad(c, norm(sub(p, c)), Math.max(0, fromC * shrink))
      }
      if (avoid && dist(p, avoid.c) < avoid.r + r) continue
      let ok = true, minGap = 1e9
      for (const o of out) {
        const gap = dist(p, o.c) - (o.r + r)
        if (gap < outerR * 0.048) { ok = false; break }
        minGap = Math.min(minGap, gap)
      }
      if (!ok) continue
      const score = Math.min(minGap, outerR * 0.35) + dist(p, c) * 0.25
      if (score > bestScore) { bestScore = score; best = { c: p, r } }
    }
    if (!best && r > rMin * 0.72) {
      r *= 0.75
      for (let tries = 0; tries < 24; tries++) {
        const p = mad(c, rng.dir(), rng.range(0.2, 0.85) * Math.max(0.01, outerR * (1 - minWall) - r))
        if (avoid && dist(p, avoid.c) < avoid.r + r) continue
        if (out.every(o => dist(p, o.c) > o.r + r + outerR * 0.035)) { best = { c: p, r }; break }
      }
    }
    if (best) out.push(best)
  }
  return out.slice(existing.length)
}

/** Slender gelatinous cytoplasmic tether linking A to B with flared attachment pads (sealed at both ends). */
function tether(ctx, m, A, B, r, pivot, ph, glowAmt = 0.35) {
  const { pal, lit } = ctx
  const d = sub(B, A), L = len(d)
  if (L < 1e-5) return
  const dir = mul(d, 1 / L), side = perp(dir), bow = L * 0.08
  const pts = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5
    return mad(lerp(A, B, t), side, Math.sin(t * Math.PI) * bow)
  })
  m.at().root(pivot, UP, false).bind(0, 0.2)
  sealedTube(m, pts, {
    keepRoot: true, sides: 4, cap: 'none',
    radius: t => r * (0.75 + 0.9 * (Math.exp(-t * 10) + Math.exp(-(1 - t) * 10))),
    paint: t => m.flex(0, 0, ph).skin(0.82, 0.9, 0.25).ink(pal.threadAt(0.25 + 0.5 * Math.sin(t * Math.PI))).glow(pal.glow, glowAmt * (0.5 + 0.5 * Math.sin(t * Math.PI)) * lit),
  })
}

/** Point on a glassOrb shell (shared with breach-rim tether anchors so stretched threads meet the peeled rim exactly). */
function orbPoint(f, R, aspect, seed, breach, u, v) {
  const openLim = breach ? breach.cut : 1
  const flaps = breach ? breach.flaps : 0
  const a = u * TAU, b = v * openLim * Math.PI
  let r = R * Math.sin(b), y = -R * Math.cos(b) * aspect
  const w = 1 + 0.015 * Math.sin(a * 6 + seed) * Math.sin(b * 5)
  r *= w; y *= w
  if (breach && v > 0.72) {
    const s = smooth(0.72, 1, v)
    const petal = 0.55 + 0.45 * Math.cos(a * flaps + seed)
    r += s * s * R * (0.26 + 0.22 * petal)
    y -= s * s * R * (0.14 * petal)
  }
  return add(f.o, add(mul(f.x, Math.cos(a) * r), add(mul(f.y, y), mul(f.z, Math.sin(a) * r))))
}

/** Draw one hollow glass sphere (or ruptured cup with curling translucent petals if breach is set). */
function glassOrb(ctx, m, c, R, pivot, { nu = 36, nv = 22, soft = 0.98, tone = 0.45, rich = 0, glow = 0.22, faceGlow = 0.15, glowCol, seed = 0, aspect = 1, axis = UP, breach = null, bulge = null } = {}) {
  const { pal, lit } = ctx
  const f = frame(c, axis), gCol = glowCol ?? pal.glow

  const pt = (u, v) => {
    const p = orbPoint(f, R, aspect, seed, breach, u, v)
    if (bulge) {
      for (const d of bulge) {
        const dd = dist(p, d.c)
        if (dd < d.r * 1.35) {
          const push = smooth(d.r * 1.35, d.r * 0.9, dd) * R * 0.06
          const out = norm(sub(p, c))
          p[0] += out[0] * push; p[1] += out[1] * push; p[2] += out[2] * push
        }
      }
    }
    return p
  }

  m.at().root(pivot, UP, false).bind(0, 0.2)
  surface(m, nu, nv, pt, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const a = u * TAU
      const rim = breach ? smooth(0.84, 1, v) : 0
      const net = Math.abs(Math.sin(a * 8 + v * 12 + seed) * Math.sin(a * 8 - v * 12 + seed)) ** 10
      const baseC = pal.discAt(clamp(tone + v * 0.26 + net * 0.12))
      const c0 = rich > 0 ? mixc(baseC, pal.backAt(clamp(tone + 0.1)), rich) : baseC
      m.flex(0, 0, (u + seed) % 1).skin(clamp(soft - net * 0.14 - rim * 0.16, 0.55, 0.99), 1, 0.36).ink(ctx.mark(c0, p, v), 1).glow(gCol, clamp(glow * (faceGlow + (1 - faceGlow) * net) + rim * 0.44) * lit)
    },
  })
}

/** Somatic cell beads, sweeping cilia, and sealed geodesic cytoplasmic bridges hugging a sphere wall. */
function cellNet(ctx, m, c, R, nCells, pivot, { seed = 0, aspect = 1, axis = UP, breach = null, cilia = 0, glowAmt = 0.45, tone = 0.5, bulge = null, beadScale = 0.032, outer = false } = {}) {
  const { pal, lit, rng } = ctx, f = frame(c, axis)
  const dirs = fibSphere(nCells, seed), pts = [], keptDirs = []
  const cutCos = breach ? -Math.cos(breach.cut * Math.PI) : 2

  for (const d of dirs) {
    if (breach && d[1] > cutCos - 0.12) continue
    let p = add(f.o, add(mul(f.x, d[0] * R), add(mul(f.y, d[1] * R * aspect), mul(f.z, d[2] * R))))
    if (bulge) {
      for (const b of bulge) {
        const dd = dist(p, b.c)
        if (dd < b.r * 1.35) p = mad(p, norm(sub(p, c)), smooth(b.r * 1.35, b.r * 0.9, dd) * R * 0.06)
      }
    }
    pts.push(p); keptDirs.push(norm(sub(p, c)))
  }

  // Draw somatic cell beads + beating cilia, then seal every cilium base ring in one clean pass.
  const beadR = R * beadScale
  const lens = [[0, -0.35], [0.75, -0.25], [1, 0], [0.85, 0.4], [0.4, 0.65], [0, 0.75]]
  const tCilia = m.solid.length
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], out = keptDirs[i], ph = ((Math.atan2(out[2], out[0]) / TAU + 1) % 1)
    const eyespot = (i % 5 === 0) || (aspect > 1.05 && dot(out, axis) > 0.65 && i % 2 === 0)
    m.at().root(pivot, UP, false).bind(0, 0.2); m.held = true
    turned(m, p, out, beadR * (eyespot ? 1.28 : 0.95), lens, {
      sides: ctx.sides(6),
      paint: v => {
        const base = outer
          ? mixc(pal.stemAt(0.38), pal.discAt(clamp(tone + v * 0.3)), 0.62)
          : mixc(pal.backAt(clamp(tone)), pal.discAt(clamp(tone + v * 0.35)), 0.65)
        m.flex(0, 0, ph).skin(0.62, 0.94, 0.32).ink(eyespot ? pal.tip : base).glow(eyespot ? pal.glow2 : pal.glow, (eyespot ? 0.88 : glowAmt) * lit)
      },
    })
    if (cilia > 0) {
      const cr = cross(UP, out), tan = len(cr) > 0.05 ? norm(cr) : perp(out), upTan = norm(cross(out, tan))
      const polarBoost = aspect > 1.05 ? mix(1.45, 0.55, smooth(-0.6, 0.7, dot(out, axis))) : 1
      const cLen = cilia * polarBoost * rng.range(0.82, 1.22)
      const pairs = ctx.detail > 0.45 ? 2 : 1
      for (let s = 0; s < pairs; s++) {
        const sgn = s === 0 ? 1 : -1
        const cDir = norm(add(mul(out, 0.68), add(mul(tan, 0.55), mul(upTan, sgn * 0.34))))
        const cPts = Array.from({ length: 5 }, (_, j) => {
          const t = j / 4, curl = t * t * cLen * 0.32
          return add(mad(p, cDir, t * cLen), add(mul(tan, curl), mul(upTan, sgn * t * cLen * 0.14)))
        })
        tube(m, cPts, {
          keepRoot: true, sides: 3, cap: 'point',
          radius: t => beadR * 0.22 * (1.1 - 0.85 * t),
          paint: t => m.flex(cLen * 0.55, t, ph).skin(0.85, 0.8, 0.2).ink(pal.threadAt(0.3 + t * 0.65)).glow(pal.glow, t * 0.46 * lit),
        })
      }
    }
    m.held = false
  }
  seal(m, tCilia)

  // Delicate geodesic cytoplasmic bridges linking neighboring somatic cells (sealed in one batch pass).
  const maxChord = R * Math.sqrt(4 * Math.PI / Math.max(6, nCells)) * 1.28 * Math.max(1, aspect)
  const wBridge = Math.max(beadR * 0.14, R * 0.0031)
  const drawn = new Set(), tNet = m.solid.length
  m.at().root(pivot, UP, false).bind(0, 0.2); m.held = true
  for (let i = 0; i < pts.length; i++) {
    let links = 0
    for (let j = i + 1; j < pts.length; j++) {
      const d = dist(pts[i], pts[j])
      if (d > maxChord || d < 1e-5) continue
      const key = i * 2048 + j
      if (drawn.has(key)) continue
      drawn.add(key); links++
      const mid = lerp(pts[i], pts[j], 0.5), midR = (dist(pts[i], c) + dist(pts[j], c)) * 0.5
      const bowed = mad(c, norm(sub(mid, c)), midR * 0.996)
      const ph = ((i * 0.07 + j * 0.03) % 1)
      tube(m, [pts[i], bowed, pts[j]], {
        keepRoot: true, sides: 3, cap: 'none',
        radius: t => wBridge * (1.15 - 0.35 * Math.sin(t * Math.PI)),
        paint: t => {
          const strand = mixc(pal.stemAt(0.5), pal.threadAt(0.25 + 0.5 * Math.sin(t * Math.PI)), 0.5)
          m.flex(0, 0, ph).skin(0.75, 0.85, 0.18).ink(strand).glow(pal.glow, glowAmt * 0.48 * lit)
        },
      })
      if (links >= 6) break
    }
  }
  seal(m, tNet)
  m.held = false; m.at()
  return pts
}

/** Build one complete mother sphere with nested daughters and granddaughters (drawn inside-out for glass). */
function buildColony(ctx, m, c, R, pivot, { nDaughters, aspect = 1, axis = UP, breach = null, escaping = null, seed = 0, avoid = null, bulgeDir = null } = {}) {
  const { rng, pal, lit } = ctx
  const f = frame(c, axis)
  const bDir = bulgeDir ?? (aspect > 1.05 ? mul(axis, -1) : null)
  const daughters = packInside(rng, c, R * 0.91, nDaughters, R * 0.2, R * 0.34, { bulgeDir: bDir, minWall: 0.1, avoid })
  if (escaping) daughters.push(escaping)

  const allGrands = daughters.map(d => {
    const ng = clamp(Math.round(mix(2, 5, d.r / (R * 0.34))), 2, 5)
    return packInside(rng, d.c, d.r * 0.88, ng, d.r * 0.22, d.r * 0.34, { minWall: 0.12 })
  })

  const nMotherCells = ctx.count(Math.round(mix(56, 92, clamp(R / (ctx.height * 0.5), 0.5, 1)))) + 16

  // === PASS 1: GRANDDAUGHTERS (vivid glowing cores + tethers + inner glass shells FIRST in m.clear) ===
  daughters.forEach((d, di) => {
    allGrands[di].forEach((gd, gi) => {
      const ph = ((di * 0.23 + gi * 0.17) % 1)
      m.at().root(pivot, UP, false).bind(0, 0.2); m.held = true
      const coreR = gd.r * 0.48
      turned(m, mad(gd.c, UP, -coreR), UP, coreR, PROFILES.ball, {
        sides: ctx.sides(8),
        paint: v => m.flex(0, 0, ph).skin(0.8, 0.98, 0.45).ink(mixc(pal.rim, pal.tip, 0.5 + 0.5 * v)).glow(pal.glow2, (0.78 + 0.22 * v) * lit),
      })
      const nSub = ctx.detail > 0.35 ? 6 : 3
      for (const sd of fibSphere(nSub, seed + di * 11 + gi * 5)) {
        const sp = mad(gd.c, sd, gd.r * 0.94)
        turned(m, sp, sd, gd.r * 0.15, PROFILES.ball, {
          sides: 5,
          paint: () => m.flex(0, 0, ph).skin(0.72, 0.95, 0.3).ink(pal.backAt(0.55)).glow(pal.glow2, 0.72 * lit),
        })
      }
      m.held = false
      const toWall = dist(gd.c, d.c) > 1e-4 ? norm(sub(gd.c, d.c)) : fibSphere(6, seed + di + gi)[0]
      tether(ctx, m, gd.c, mad(d.c, toWall, d.r * 0.96), Math.max(gd.r * 0.045, R * 0.0028), pivot, ph, 0.55)
      if (gi === 0 && dist(gd.c, d.c) > gd.r * 0.3) {
        tether(ctx, m, gd.c, mad(d.c, mul(toWall, -1), d.r * 0.95), Math.max(gd.r * 0.036, R * 0.0024), pivot, ph + 0.2, 0.35)
      }
      glassOrb(ctx, m, gd.c, gd.r, pivot, {
        nu: ctx.k(16, 8), nv: ctx.k(10, 6), soft: 0.86, tone: 0.7, rich: 0.28, glow: 0.46, faceGlow: 0.35, glowCol: pal.glow2, seed: seed + di * 7 + gi,
      })
    })
  })

  // === PASS 2: DAUGHTERS (richer jewel-tinted cell webs + tethers + daughter glass shells SECOND in m.clear) ===
  daughters.forEach((d, di) => {
    const ph = (di / Math.max(1, daughters.length)) % 1
    const nDCells = ctx.count(Math.round(mix(14, 24, d.r / (R * 0.34)))) + 8
    cellNet(ctx, m, d.c, d.r, nDCells, pivot, {
      seed: seed + di * 13.7, glowAmt: 0.58, tone: 0.45, beadScale: 0.06,
    })
    const isEscaping = escaping && d === escaping
    const nTethers = isEscaping ? 4 : 3
    for (let k = 0; k < nTethers; k++) {
      let motherWall
      if (isEscaping && breach) {
        const uRim = (k / nTethers + seed * 0.13) % 1
        motherWall = orbPoint(f, R, aspect, seed, breach, uRim, 0.9)
      } else {
        const baseD = dist(d.c, c) > R * 0.08 ? norm(sub(d.c, c)) : fibSphere(3, seed + di)[k]
        const side = perp(baseD), side2 = cross(baseD, side), a = k / nTethers * TAU + di
        let anchorDir = norm(add(mul(baseD, 0.8), add(mul(side, Math.cos(a) * 0.72), mul(side2, Math.sin(a) * 0.72))))
        if (breach && dot(anchorDir, axis) > -Math.cos(breach.cut * Math.PI) - 0.15) {
          anchorDir = norm(add(anchorDir, mul(axis, -1.2)))
        }
        motherWall = add(f.o, add(mul(f.x, dot(anchorDir, f.x) * R * 0.98), add(mul(f.y, dot(anchorDir, f.y) * R * aspect * 0.98), mul(f.z, dot(anchorDir, f.z) * R * 0.98))))
      }
      const toMother = norm(sub(motherWall, d.c))
      tether(ctx, m, mad(d.c, toMother, d.r * 0.95), motherWall, Math.max(R * 0.0046, d.r * 0.02), pivot, ph + k * 0.11, isEscaping ? 0.65 : 0.36)
    }
    glassOrb(ctx, m, d.c, d.r, pivot, {
      nu: ctx.k(24, 12), nv: ctx.k(14, 8), soft: 0.9, tone: 0.42, rich: 0.36, glow: 0.28, faceGlow: 0.22, glowCol: pal.glow, seed: seed + di * 5.1,
    })
  })

  // === PASS 3: MOTHER SPHERE (crisp ultra-clear outer glass shell LAST in m.clear so daughters shine through) ===
  const bulge = aspect > 1.05 ? daughters.filter(d => d !== escaping) : null
  cellNet(ctx, m, c, R, nMotherCells, pivot, {
    seed, aspect, axis, breach, cilia: R * mix(0.11, 0.18, ctx.g.cilia ?? 0.5), glowAmt: 0.42, tone: 0.25, bulge, beadScale: 0.028, outer: true,
  })
  glassOrb(ctx, m, c, R, pivot, {
    nu: ctx.k(42, 18), nv: ctx.k(24, 12), soft: 0.99, tone: 0.26, rich: 0.12, glow: 0.16, faceGlow: 0.08, glowCol: pal.glow, seed, aspect, axis, breach, bulge,
  })
}

export function volvox(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ whole: 3.2, splitting: 2.8, twin: 2.2, polar: 2.4 }))
  const nDaughters = clamp(Math.round(g.daughters ?? 5), 3, 7)
  const seed = rng.range(0, 90), a0 = rng.range(0, TAU)

  if (plan === 'twin') {
    const R1 = H * 0.33, R2 = R1 * rng.range(0.76, 0.9), sep = (R1 + R2) * 0.94
    const dir = norm([Math.cos(a0), rng.range(-0.18, 0.22), Math.sin(a0)])
    const midY = Math.max(R1, R2) * 1.18 + Math.abs(dir[1]) * sep * 0.5
    const C = [0, midY, 0]
    const c1 = mad(C, dir, -sep * 0.48), c2 = mad(C, dir, sep * 0.52)
    ctx.body = { c: C, r: R1 * 1.15 }
    const fW = frame(lerp(c1, c2, 0.5), dir), waistR = Math.min(R1, R2) * 0.36
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + seed
      const off = add(mul(fW.x, Math.cos(a) * waistR), mul(fW.z, Math.sin(a) * waistR))
      tether(ctx, m, add(c1, add(mul(dir, R1 * 0.78), off)), add(c2, add(mul(dir, -R2 * 0.78), off)), R1 * 0.015, C, i / 8, 0.48)
    }
    buildColony(ctx.fork('m1'), m, c1, R1, C, { nDaughters: Math.max(3, Math.ceil(nDaughters * 0.6)), seed, avoid: { c: c2, r: R2 * 1.02 }, bulgeDir: mul(dir, -1) })
    buildColony(ctx.fork('m2'), m, c2, R2, C, { nDaughters: Math.max(2, Math.floor(nDaughters * 0.55)), seed: seed + 31, avoid: { c: c1, r: R1 * 1.02 }, bulgeDir: dir })
  } else if (plan === 'splitting') {
    // Rupturing mother sphere peeled open into glassy petals as a mature daughter rolls visibly free on stretched tethers.
    const R = H * 0.41, C = [0, R * 1.16, 0]
    ctx.body = { c: C, r: R * 1.12 }
    const az = rng.range(-0.55, 1.05) + (rng.chance(0.5) ? 0 : Math.PI * 0.55)
    const axis = norm([Math.cos(az) * 0.82, rng.range(0.35, 0.58), Math.sin(az) * 0.82])
    const escR = R * rng.range(0.28, 0.35)
    const escC = mad(C, axis, R * 0.94 + escR * 0.62)
    buildColony(ctx.fork('m0'), m, C, R, C, {
      nDaughters: Math.max(3, nDaughters - 1),
      axis,
      breach: { cut: rng.range(0.68, 0.76), flaps: rng.int(5, 7) },
      escaping: { c: escC, r: escR },
      seed,
    })
  } else if (plan === 'polar') {
    const R = H * 0.41, aspect = rng.range(1.12, 1.24), C = [0, R * aspect * 1.15, 0]
    ctx.body = { c: C, r: R * aspect }
    const axis = norm([Math.cos(a0) * 0.45, 0.85, Math.sin(a0) * 0.45])
    buildColony(ctx.fork('m0'), m, C, R, C, { nDaughters, aspect, axis, seed })
  } else {
    const R = H * 0.44, C = [0, R * 1.16, 0]
    ctx.body = { c: C, r: R }
    buildColony(ctx.fork('m0'), m, C, R, C, { nDaughters, seed })
  }
  m.at()
}
