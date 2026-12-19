// Anatomy for team fungi2: honeycombs, pores, jelly folds, weeping teeth, trumpets, tufts, truffles, dark clubs, rings, parasols, starfalls.
import { add, clamp, cross, curve, dist, frame, GOLDEN, len, mad, mix, mul, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, PointGrid, smax } from '../core/implicit.js'
import { blob } from './swell.js'

export const foot = r => ({ limbs: [{ nodes: [{ p: [0, 0, 0], r, t: 0, flex: 0, phase: 0 }, { p: [0, Math.max(0.01, r), 0], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }], tips: [] })
export const safeDir = (v, fb = [0, 1, 0]) => { const l = len(v); return l > 1e-6 ? mul(v, 1 / l) : fb }
export const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const scaleRgb = (c, s) => [c[0] * s, c[1] * s, c[2] * s]

/** Drop near-duplicate points so frames() never produces zero tangents. */
export function safePath(pts, eps = 1e-5) {
  const out = [pts[0]]
  for (let i = 1; i < pts.length; i++) if (dist(pts[i], out[out.length - 1]) > eps) out.push(pts[i])
  if (out.length < 2) out.push(add(out[0], [0, Math.max(eps * 10, 0.005), 0]))
  return out
}

/** Graceful curved stem path that stays above ground. */
export function growCurve(rng, base, dir, L, { goal = [0, 1, 0], pull = 1.4, wander = 0.25, steps = 12, floor = 0 } = {}) {
  const pts = [base], q = rng.range(0, TAU), f = rng.range(0.7, 1.5); let p = base, d = safeDir(dir)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    d = safeDir(add(steer(d, goal, pull / steps * (0.4 + t * 0.9)), [Math.cos(q + t * 5 * f) * wander * 0.35, 0, Math.sin(q + t * 5 * f) * wander * 0.35]))
    p = mad(p, d, L / steps)
    if (p[1] < floor) p = [p[0], floor, p[2]]
    pts.push(p)
  }
  const clean = safePath(pts), fs = frames(clean), last = clean[clean.length - 1], prev = clean[clean.length - 2]
  return { pts: clean, fs, top: last, dir: safeDir(sub(last, prev)) }
}

/**
 * Morel honeycomb cap built with implicit() and explicit wandering pit cells.
 * Every pit houses a lit spore-pearl or filament tuft on its floor.
 */
export function morelCap(ctx, m, f, capR, capH, { pits = 48, depth = 0.34, shape = 'cone', stretch = 1.45, bindFlex = 0.5, bindPhase = 0.1, hero = true } = {}) {
  const { rng, pal } = ctx, seed = rng.range(0, 99), h = capH * 0.5, ridges = rng.int(6, 11)
  const taper = yn => {
    const u = clamp((yn + 1) * 0.5)
    if (shape === 'cone') return mix(1.06, 0.24, Math.pow(u, 0.92))
    if (shape === 'lance') return mix(0.88, 0.16, Math.pow(u, 0.78)) * (1 + 0.18 * Math.sin(Math.PI * u))
    return (0.94 + 0.14 * Math.sin(Math.PI * u)) * mix(1.02, 0.48, u * u)
  }
  const envR = (yn, a) => capR * taper(yn) * Math.sqrt(Math.max(0.002, 1 - yn * yn * 0.995)) * (1 + 0.05 * Math.sin(a * ridges + yn * 2.5 + seed))
  const envD = (x, y, z) => {
    const yn = (y - h) / h, r = Math.hypot(x, z), a = Math.atan2(z, x)
    const rx = Math.max(capR * 0.16, capR * taper(clamp(yn, -1, 1)) * (1 + 0.05 * Math.sin(a * ridges + yn * 2.5 + seed)))
    const q = Math.hypot(r / rx, yn) - 1
    return q * Math.min(rx, h)
  }
  // Explicit pit cells distributed across the cap surface.
  const count = Math.max(14, Math.round(pits)), cellsList = [], gapEst = Math.sqrt(4 * Math.PI * capR * h / count) * 1.15
  const grid = new PointGrid(Math.max(gapEst * 1.15, capR * 0.25))
  for (let i = 0; i < count; i++) {
    const yn = mix(-0.82, 0.86, (i + 0.5) / count) + rng.range(-0.04, 0.04)
    const a = i * GOLDEN + rng.range(-0.22, 0.22), rr = envR(clamp(yn, -0.92, 0.92), a)
    const p = [Math.cos(a) * rr, h + clamp(yn, -0.92, 0.92) * h, Math.sin(a) * rr]
    const n = safeDir([Math.cos(a) * h, clamp(yn, -0.92, 0.92) * rr * 0.55, Math.sin(a) * h])
    const localGap = Math.max(gapEst * mix(1.12, 0.62, (yn + 1) * 0.5), capR * 0.16)
    const pitD = Math.min(capR * depth, rr * 0.46) * smooth(0.96, 0.62, Math.abs(yn))
    const entry = { p, n, yn, gap: localGap, pitD, a, id: i }
    cellsList.push(entry); grid.add(p, entry)
  }
  const div = hero ? (ctx.detail > 0.65 ? 18 : ctx.detail > 0.3 ? 11 : 7) : (ctx.detail > 0.65 ? 11 : 7)
  const cell = Math.max(capR / div, capR * 0.045), maxR = capR * 1.28, wFreq = 1.9 / Math.max(capR, 0.05)
  const warp = (x, y, z) => {
    const k = gapEst * 0.28
    return [x + noise(x * wFreq + seed, y * wFreq, z * wFreq) * k, y + noise(x * wFreq, y * wFreq + seed + 7, z * wFreq) * k * 0.7, z + noise(x * wFreq, y * wFreq, z * wFreq + seed + 19) * k]
  }
  const evalPit = (list, x, y, z) => {
    const [wx, wy, wz] = warp(x, y, z); let f1 = 1e9, f2 = 1e9, hit = null
    for (let i = 0; i < list.length; i++) {
      const e = list[i].data, dx = wx - e.p[0], dy = (wy - e.p[1]) / stretch, dz = wz - e.p[2], d = Math.hypot(dx, dy, dz)
      if (d < f1) { f2 = f1; f1 = d; hit = e } else if (d < f2) f2 = d
    }
    return { f1, f2, hit }
  }
  const fieldAt = (X, Y, Z) => { // the same field the cap is drawn from
    const d = envD(X, Y, Z), list = grid.near(X, Y, Z, gapEst * 2.4); if (!list.length) return d
    const { f1, f2, hit } = evalPit(list, X, Y, Z); if (!hit) return d
    const edge = (f2 - f1) * 0.5, cw = Math.max(hit.gap * 0.11, cell * 0.85)
    return d + hit.pitD * smooth(cw * 0.55, hit.gap * 0.36, edge) - Math.min(cell * 0.65, hit.gap * 0.08) * (1 - smooth(0, cw * 1.4, edge))
  }
  m.at(f, 1).bind(bindFlex, bindPhase)
  implicit(m, {
    min: [-maxR, -cell * 2, -maxR], max: [maxR, capH + cell * 2, maxR], cell,
    near(x, y, z, R) {
      const d0 = envD(x, y, z); if (d0 > R + cell * 3 || d0 < -(R + capR * depth + cell * 4)) return null
      const list = grid.near(x, y, z, R + gapEst * 2.4); if (!list.length) return null
      return (X, Y, Z) => {
        const d = envD(X, Y, Z); if (d > cell * 3) return d
        const { f1, f2, hit } = evalPit(list, X, Y, Z)
        if (!hit) return d
        const edge = (f2 - f1) * 0.5, cw = Math.max(hit.gap * 0.11, cell * 0.85)
        const carve = hit.pitD * smooth(cw * 0.55, hit.gap * 0.36, edge)
        const crest = Math.min(cell * 0.65, hit.gap * 0.08) * (1 - smooth(0, cw * 1.4, edge))
        return d + carve - crest
      }
    },
    write(x, y, z, nx, ny, nz) {
      const d = envD(x, y, z), u = clamp(y / capH), pitDepth = clamp(-d / Math.max(capR * depth * 0.85, 1e-4))
      const n = fbm(x * wFreq + seed, y * wFreq, z * wFreq, 2)
      const crestCol = pal.backAt(clamp(0.18 + u * 0.55 + n * 0.35)), pitCol = mixRgb(pal.throat, pal.discAt(0.25 + u * 0.4), 0.35)
      const rim = 1 - smooth(0, 0.22, pitDepth)
      const col = mixRgb(mixRgb(crestCol, pal.rim, rim * 0.24), pitCol, smooth(0.15, 0.85, pitDepth))
      m.root([0, 0, 0], [0, 1, 0], true).bind(bindFlex, bindPhase).flex(capH * 0.03, u, bindPhase + Math.atan2(z, x) / TAU * 0.15)
      m.skin(0.35 + pitDepth * 0.35, 0.22 + pitDepth * 0.45, 0)
      m.ink(ctx.mark(col, m.world([x, y, z]), u), 0.42 + 0.58 * (1 - pitDepth * 0.65))
      m.glow(pal.glow, Math.pow(pitDepth, 2.4) * 0.62 * ctx.lit)
    },
  })
  // Lit spore organ nested at the exact warped bottom of every pit.
  const organKind = ctx.once('morelOrgan', r => r.pick(['pearl', 'tuft', 'drop']))
  const maxLit = Math.min(cellsList.length, ctx.count(cellsList.length))
  for (let i = 0; i < maxLit; i++) {
    const e = cellsList[i]; if (Math.abs(e.yn) > 0.84 || e.pitD < capR * 0.08) continue
    const wOff = sub(warp(e.p[0], e.p[1], e.p[2]), e.p)
    // The floor of the pit, found along its normal in the field the cap is drawn from, and the organ set just into it.
    const c0 = mad(e.p, wOff, -0.75); let depthIn = -e.pitD * 0.4
    for (let k = 0; k <= 32; k++) { const sAt = -e.pitD * 1.6 + k / 32 * e.pitD * 2; if (fieldAt(...mad(c0, e.n, sAt)) >= 0) { depthIn = sAt; break } }
    const sz = Math.max(e.gap * 0.14, capR * 0.04), floorP = mad(c0, e.n, depthIn - sz * 0.35), ph = (e.id * 0.37) % 1
    if (organKind === 'tuft') {
      const b = perp(e.n), c = cross(e.n, b)
      for (let k = 0; k < 3; k++) {
        const ang = k * 2.09 + e.a, d = safeDir(add(e.n, add(mul(b, Math.cos(ang) * 0.45), mul(c, Math.sin(ang) * 0.45))))
        turned(m, floorP, d, sz * 0.55, PROFILES.club, { sides: 5, paint: v => m.bind(bindFlex, bindPhase).flex(sz * 1.4, v, ph).skin(0.75, 0.9).ink(pal.nubAt(0.35 + v * 0.65)).glow(v > 0.45 ? pal.glow2 : pal.glow, (0.35 + v * 0.65) * ctx.lit) })
      }
    } else {
      turned(m, floorP, e.n, sz * (organKind === 'drop' ? 0.62 : 0.78), organKind === 'drop' ? PROFILES.drop : PROFILES.bead, { sides: ctx.sides(7), paint: v => m.bind(bindFlex, bindPhase).flex(sz * 0.8, v, ph).skin(0.8, 0.95, 0.2).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.45 + v * 0.55) * ctx.lit) })
    }
  }
  m.at()
}

/** Hollow pleated morel stem with longitudinal folds, fluted foot, and subtle mealy granules. */
export function pleatedStem(ctx, m, pts, r0, r1, { pleats = 9, twist = 0.6, flare = 0.65, phase = 0, flexMax = 0.55 } = {}) {
  const { rng, pal } = ctx, clean = safePath(pts), fs = frames(clean), N = clean.length - 1, seed = rng.range(0, 99)
  const nu = ctx.k(Math.max(36, pleats * 4), 16), nv = Math.max(8, N)
  const radAt = (v, a) => {
    const base = mix(r0, r1, Math.pow(clamp(v), 0.7)) * (1 + flare * Math.exp(-v * 9) + 0.14 * Math.sin(v * Math.PI))
    const p1 = Math.sin(a * pleats + v * twist * TAU + Math.sin(v * 7 + seed) * 0.45)
    const wrinkle = 0.032 * Math.sin(v * 28 + seed + Math.cos(a * 3))
    const cleft = Math.pow(Math.abs(Math.sin(a * Math.max(2, Math.floor(pleats * 0.4)) + seed)), 8) * (1 - v * 0.55)
    return Math.max(r1 * 0.28, base * (1 + 0.17 * p1 * (1 - v * 0.35) + wrinkle - 0.3 * cleft))
  }
  m.at()
  surface(m, nu, nv, (u, v) => {
    const j = Math.min(N, Math.round(v * N)), f = fs[j], a = u * TAU, r = radAt(v, a)
    return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))
  }, {
    loop: true,
    paint: (u, v, p) => {
      const j = Math.min(N, Math.round(v * N)), f = fs[j], a = u * TAU
      const cleft = Math.pow(Math.abs(Math.sin(a * Math.max(2, Math.floor(pleats * 0.4)) + seed)), 8) * (1 - v * 0.55)
      const pleat = 0.5 + 0.5 * Math.sin(a * pleats + v * twist * TAU + Math.sin(v * 7 + seed) * 0.45)
      const c = mixRgb(pal.stemAt(0.35 + v * 0.55), pal.rim, 0.35 + pleat * 0.25)
      const col = mixRgb(c, pal.base, cleft * 0.65)
      m.root(f.o, f.y, false).bind(v * flexMax, phase).flex(0).skin(0.42, 0.28)
      m.ink(ctx.mark(col, p, v), ctx.ground(p) * (0.62 + 0.38 * pleat) * (1 - cleft * 0.45))
      m.glow(pal.glow, cleft * smooth(0.15, 0.6, v) * 0.42 * ctx.lit)
    },
  })
  // Fine waxy granules scattered along the upper pleated stem.
  const nG = ctx.count(36)
  for (let i = 0; i < nG; i++) {
    const v = rng.range(0.15, 0.94), a = i * GOLDEN + rng.range(-0.3, 0.3), j = Math.min(N, Math.round(v * N)), f = fs[j], r = radAt(v, a)
    const dir = safeDir(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))), pos = mad(f.o, dir, r * 0.95)
    m.bind(v * flexMax, phase)
    turned(m, pos, dir, r1 * rng.range(0.06, 0.13), PROFILES.bead, { sides: 5, paint: t => m.flex(0).skin(0.45, 0.4).ink(pal.rim, 0.7 + 0.3 * t).glow() })
  }
  m.at()
}

/**
 * Heavy velvet bolete: swollen netted stem, cracked velvet dome, glowing bruises,
 * and hundreds of downward-shining pore tubes on the underside.
 */
export function boleteBody(ctx, m, base, leanDir, stemH, stemR, capR, capH, { cracks = 0.7, belly = 0.65, netFreq = 7, flexMax = 0.35, phase = 0, hero = true } = {}) {
  const { rng, pal } = ctx, seed = rng.range(0, 99)
  const sp = growCurve(rng, base, safeDir(add([0, 1, 0], mul(leanDir, 0.35))), stemH, { goal: safeDir(add([0, 1, 0], mul(leanDir, 0.15))), pull: 1.8, wander: 0.15, steps: ctx.k(18, 8) })
  const fs = sp.fs, N = sp.pts.length - 1
  const capF = frame(mad(sp.top, sp.dir, -capH * 0.08), safeDir(add(sp.dir, mul(leanDir, 0.12))))
  // Random bruise spots on both swollen stem belly and velvet cap margin.
  const bruises = Array.from({ length: rng.int(2, 4) }, (_, i) => {
    const a = i * GOLDEN + rng.range(0, TAU), onStem = i === 0
    return onStem ? { p: mad(fs[Math.round(N * 0.45)].o, [Math.cos(a), 0, Math.sin(a)], stemR * (1 + belly * 0.7)), r: stemR * rng.range(0.75, 1.35) }
      : { p: add(capF.o, add(mul(capF.x, Math.cos(a) * capR * 0.82), add(mul(capF.z, Math.sin(a) * capR * 0.82), mul(capF.y, capH * rng.range(0.1, 0.55))))), r: capR * rng.range(0.28, 0.52) }
  })
  const bruiseAt = p => {
    let b = 0
    for (const q of bruises) {
      const k = smooth(q.r, q.r * 0.12, dist(p, q.p))
      if (k > 0) b = Math.max(b, k * (0.65 + 0.35 * clamp(fbm(p[0] / q.r * 3 + seed, p[1] / q.r * 3, p[2] / q.r * 3, 2) + 0.5)))
    }
    return clamp(b)
  }
  // Swollen netted stem.
  const nuS = ctx.k(hero ? 44 : 28, 14), nvS = ctx.k(hero ? 32 : 18, 10)
  const netAt = (a, v) => {
    const [f1, f2] = cells(Math.cos(a) * netFreq * 0.45 + seed, v * netFreq * 1.15, Math.sin(a) * netFreq * 0.45)
    return (1 - smooth(0.02, 0.16, f2 - f1)) * smooth(0.08, 0.32, v)
  }
  m.at()
  surface(m, nuS, nvS, (u, v) => {
    const j = Math.min(N, Math.round(v * N)), f = fs[j], a = u * TAU, net = netAt(a, v)
    const bulge = 1 + belly * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(v), 0.72))), 1.35) + 0.32 * Math.exp(-v * 14) - 0.18 * smooth(0.78, 1, v)
    const r = stemR * bulge * (1 + 0.068 * net + 0.025 * noise(Math.cos(a) * 2 + seed, v * 4, Math.sin(a) * 2))
    return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))
  }, {
    loop: true,
    paint: (u, v, p) => {
      const j = Math.min(N, Math.round(v * N)), f = fs[j], a = u * TAU, net = netAt(a, v), br = bruiseAt(p)
      const baseCol = mixRgb(pal.stemAt(0.15 + v * 0.75), pal.rim, net * 0.55)
      const col = mixRgb(baseCol, pal.glow2, br * 0.72)
      m.root(f.o, f.y, false).bind(v * flexMax, phase).flex(0).skin(0.32 + br * 0.35, 0.25 + br * 0.5)
      m.ink(ctx.mark(col, p, v), ctx.ground(p) * (0.72 + 0.28 * net))
      m.glow(br > 0.12 ? pal.glow2 : pal.glow, clamp(br * 0.88 + net * 0.14) * ctx.lit)
    },
  })
  // Heavy velvet dome with cracked skin + spongy underside cushion.
  const nuC = ctx.k(hero ? 56 : 32, 18), A = ctx.k(8, 5), B = ctx.k(7, 4), C = ctx.k(hero ? 18 : 11, 7)
  const prof = [], stemJoin = stemR * 0.72
  for (let i = 0; i < A; i++) { const s = i / A; prof.push({ r: mix(stemJoin, capR * 0.91, s), y: -capH * 0.08 * (1 - s * 0.25) - capH * 0.05 * Math.sin(Math.PI * s), zone: 0, s }) }
  for (let i = 0; i <= B; i++) { const ang = -Math.PI * 0.5 + i / B * Math.PI; prof.push({ r: capR * 0.91 + Math.cos(ang) * capR * 0.095, y: capH * 0.045 + Math.sin(ang) * capH * 0.105, zone: 1, s: i / B }) }
  for (let i = 1; i <= C; i++) { const s = i / C, ang = s * Math.PI * 0.5; prof.push({ r: capR * 0.91 * Math.cos(ang), y: capH * (0.15 + 0.85 * Math.pow(Math.sin(ang), 0.78)), zone: 2, s }) }
  const crackFreq = rng.range(2.6, 4.6) / Math.max(capR, 0.05)
  const crackAt = (x, y, z) => {
    if (cracks <= 0.08) return 0
    const [f1, f2] = cells(x * crackFreq + seed, y * crackFreq, z * crackFreq)
    return (1 - smooth(0.015, 0.11 + 0.07 * cracks, f2 - f1)) * cracks
  }
  m.at(capF, 1).bind(flexMax, phase)
  surface(m, nuC, prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const asym = 1 + 0.055 * Math.sin(a * 2 + seed) + 0.03 * Math.cos(a * 3 - seed)
    let r = q.r * asym, y = q.y
    if (q.zone === 2) {
      const px = Math.cos(a) * r, pz = Math.sin(a) * r, cr = crackAt(px, y, pz) * smooth(0, 0.18, q.s) * smooth(1, 0.92, q.s)
      const lump = fbm(px / capR * 2.2 + seed, y / capR * 2.2, pz / capR * 2.2, 2) * capH * 0.06 * Math.sin(Math.PI * q.s)
      y += lump - cr * capH * 0.065; r -= cr * capR * 0.03
    } else if (q.zone === 0) {
      const [p1] = cells(Math.cos(a) * r / capR * 18 + seed, 0, Math.sin(a) * r / capR * 18)
      y += smooth(0.45, 0.1, p1) * capH * 0.018 * Math.sin(Math.PI * q.s)
    }
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], wp = m.world(p), br = bruiseAt(wp)
      m.bind(flexMax, phase).flex(capR * 0.04, q.zone === 2 ? 1 - q.s : q.s, phase)
      if (q.zone === 0) {
        const [p1] = cells(p[0] / capR * 22 + seed, 0, p[2] / capR * 22), pore = smooth(0.42, 0.12, p1)
        const c = mixRgb(pal.discAt(0.45 + q.s * 0.35), pal.throat, pore * 0.55)
        m.skin(0.65, 0.35).ink(mixRgb(c, pal.glow2, br * 0.6), 0.52 + 0.48 * (1 - pore * 0.6))
        m.glow(br > 0.2 ? pal.glow2 : pal.glow, clamp(0.28 + pore * 0.55 + br * 0.5) * ctx.lit)
      } else {
        const cr = q.zone === 2 ? crackAt(p[0], p[1], p[2]) * smooth(0, 0.15, q.s) : 0
        const n = fbm(p[0] / capR * 2.8 + seed, p[1] / capR * 2.8, p[2] / capR * 2.8, 3)
        const velvet = pal.backAt(clamp(0.18 + (q.zone === 2 ? q.s * 0.5 : 0.08) + n * 0.32))
        const flesh = mixRgb(pal.throat, pal.discAt(0.85), 0.5)
        const col = mixRgb(mixRgb(velvet, flesh, cr * 0.88), pal.glow2, br * 0.78)
        m.skin(0.46 + cr * 0.25, 0.13 + br * 0.55 + cr * 0.25)
        m.ink(ctx.mark(col, wp, 0.75), (0.68 + 0.32 * (q.zone === 2 ? q.s : 0.4)) * (1 - cr * 0.38))
        m.glow(br > 0.15 ? pal.glow2 : pal.glow, clamp(br * 0.88 + cr * 0.42) * ctx.lit)
      }
    },
  })
  // Fine pore tubes packing the underside, shining downwards.
  const nTubes = ctx.count(hero ? 240 : 85), tubeR = capR * (hero ? 0.028 : 0.042), tubeProf = [[0.82, 0], [0.95, 1.5], [1.05, 2.7], [0.68, 3.1], [0, 3.15]]
  m.at(capF, 1).bind(flexMax, phase)
  spiral(nTubes, (i, q, a) => {
    const r = mix(stemJoin * 1.12, capR * 0.88, q), asym = 1 + 0.055 * Math.sin(a * 2 + seed) + 0.03 * Math.cos(a * 3 - seed)
    const y0 = -capH * 0.08 * (1 - q * 0.7) - capH * 0.06 * Math.sin(Math.PI * q) + tubeR * 0.4
    const p = [Math.cos(a) * r * asym, y0, Math.sin(a) * r * asym], wp = m.world(p)
    if (wp[1] < tubeR * 3.8 + ctx.height * 0.01) return
    const br = bruiseAt(wp), dir = safeDir([Math.cos(a) * q * 0.16, -1, Math.sin(a) * q * 0.16])
    turned(m, p, dir, tubeR * rng.range(0.82, 1.18), tubeProf, {
      sides: 5,
      paint: v => m.bind(flexMax, phase).flex(tubeR * 0.8, v, a / TAU).skin(0.75, 0.45).ink(mixRgb(pal.discAt(0.45 + v * 0.5), pal.glow2, br * 0.55), 0.55 + 0.45 * v).glow(br > 0.2 ? pal.glow2 : pal.glow, (0.18 + Math.pow(v, 1.5) * 0.78) * ctx.lit),
    })
  })
  m.at()
}

/** Dead weathered wood branch (arch, fork, or snag) for epiphytic fungi. */
export function deadBranch(ctx, m, { kind = 'arch', span = 0.52, girth = 0.042 } = {}) {
  const { rng, pal, height: H } = ctx, s = H * span, w = H * girth, k = rng.range(-0.14, 0.14) * H, o = rng.range(0, 99)
  const mainCtrl = kind === 'fork'
    ? [[-s * 0.55, 0, 0], [-s * 0.42, H * 0.32, k * 0.3], [-s * 0.1, H * 0.62, k * 0.6], [s * 0.42, H * 0.84, -k * 0.2], [s * 0.82, H * 0.94, -k * 0.6]]
    : kind === 'snag'
      ? [[-s * 0.22, 0, 0], [-s * 0.15, H * 0.36, k * 0.3], [s * 0.04, H * 0.72, -k * 0.2], [s * 0.26, H * 0.96, -k * 0.5]]
      : [[-s, 0, 0], [-s * 0.94, H * 0.36, k * 0.4], [-s * 0.52, H * 0.78, k], [s * 0.05, H * 0.92, k * 0.35], [s * 0.62, H * 0.82, -k * 0.4], [s * 0.96, H * 0.64, -k * 0.8]]
  const mainPts = safePath(curve(mainCtrl, ctx.k(46, 18))), mainFs = frames(mainPts)
  const limbs = [{ pts: mainPts, fs: mainFs, r0: w, r1: w * 0.3, flex0: 0, flex1: 0.3 }]
  const addStub = (t0, dir, L, rScale) => {
    const f0 = mainFs[Math.min(mainFs.length - 1, Math.round(t0 * (mainFs.length - 1)))]
    const q1 = mad(f0.o, dir, L * 0.55), p1 = [q1[0], Math.max(H * 0.09, q1[1]), q1[2]]
    const q2 = mad(p1, safeDir(add(dir, [0, 0.25, 0])), L * 0.5), p2 = [q2[0], Math.max(H * 0.12, q2[1]), q2[2]]
    const pts = safePath(curve([f0.o, p1, p2], ctx.k(16, 7)))
    limbs.push({ pts, fs: frames(pts), r0: w * rScale, r1: w * rScale * 0.38, flex0: t0 * 0.3, flex1: t0 * 0.3 + 0.14 })
  }
  if (kind === 'fork') {
    const fM = mainFs[Math.round(mainFs.length * 0.52)]
    addStub(0.52, safeDir(add(mul(fM.x, 0.75), add(mul(fM.y, 0.65), mul(fM.z, 0.45)))), H * 0.44, 0.7)
    addStub(0.32, safeDir(add(mul(fM.x, -0.7), mul(fM.z, 0.7))), H * 0.22, 0.45)
  } else if (kind === 'snag') {
    addStub(0.45, safeDir([-0.8, 0.45, 0.5]), H * 0.32, 0.55)
    addStub(0.7, safeDir([0.65, 0.4, -0.6]), H * 0.26, 0.42)
  } else {
    addStub(0.38, safeDir([0.2, 0.75, 0.6]), H * 0.24, 0.48)
    addStub(0.68, safeDir([0.35, 0.55, -0.75]), H * 0.22, 0.4)
  }
  m.at()
  for (const l of limbs) {
    tube(m, l.pts, {
      keepRoot: true, sides: ctx.sides(14), cap: 'round',
      radius: t => mix(l.r0, l.r1, Math.pow(clamp(t), 0.85)) * (1 + (l === limbs[0] ? 0.75 * Math.exp(-t * 20) : 0)) * (1 + 0.08 * Math.sin(t * 32 + o)),
      section: (a, t) => 1 + 0.14 * Math.sin(a * 5 + t * 12 + o) + 0.07 * Math.cos(a * 9 - t * 18),
      paint: (t, a, p) => {
        const j = Math.min(l.pts.length - 1, Math.round(t * (l.pts.length - 1))), bark = fbm(p[0] / H * 9 + o, p[1] / H * 5, p[2] / H * 9, 3)
        const c = mixRgb(scaleRgb(pal.base, 0.85 + 0.45 * (bark + 0.5)), pal.stemAt(0.18 + t * 0.25), 0.32)
        m.root(l.pts[j], [0, 1, 0], false).bind(mix(l.flex0, l.flex1, t), 0.1).flex(0).skin(0.05, 0.22).ink(c, ctx.ground(p) * (0.52 + 0.48 * smooth(-0.6, 0.8, Math.sin(a)))).glow()
      },
    })
  }
  const at = (li, t) => {
    const l = limbs[li % limbs.length], j = Math.min(l.fs.length - 1, Math.round(clamp(t) * (l.fs.length - 1)))
    return { f: l.fs[j], r: mix(l.r0, l.r1, Math.pow(clamp(t), 0.85)), flex: mix(l.flex0, l.flex1, t) }
  }
  return { limbs, at }
}

/** Thin veined gelatinous ear fold / jelly cup: translucent dense base, clear trembling margin. */
export function earCup(ctx, m, f, R, { lobes = 4, veins = 9, curl = 0.45, depth = 0.65, phase = 0, bindFlex = 0.2, bindPhase = 0.1, hero = false } = {}) {
  const { rng, pal } = ctx, seed = rng.range(0, 99), ph = rng.range(0, TAU)
  const nu = ctx.k(hero ? 52 : 26, 14), nv = ctx.k(hero ? 22 : 11, 6)
  // Fleshy velvet attachment pad anchoring the ear to the bark.
  m.at(f, R).bind(bindFlex, bindPhase)
  turned(m, [0, -0.04, 0], [0, 1, 0], 0.12, [[0.9, 0], [1.05, 0.5], [0.7, 1.1], [0, 1.3]], { sides: 6, paint: v => m.flex(0).skin(0.35, 0.5).ink(pal.stemAt(0.2 + v * 0.4), 0.55 + 0.45 * v).glow() })
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, ecc = 0.64 + 0.36 * Math.sin(a) // smooth periodic eccentric conch: far listening rim reaches wider
    const lobe = 1 + 0.18 * Math.sin(a * lobes + ph) * Math.pow(v, 1.3) + 0.08 * Math.sin(a * (lobes * 2 + 1) + ph * 2) * v * v
    const v1 = Math.pow(Math.abs(Math.cos(a * veins * 0.5 + Math.sin(v * 5 + seed) * 0.42)), 12)
    const v2 = Math.pow(Math.abs(Math.cos(a * veins + v * 3.8 + seed)), 16) * smooth(0.28, 0.85, v)
    const vein = Math.max(v1, v2 * 0.72) * Math.sin(Math.PI * clamp(v * 0.92 + 0.04))
    const r = (0.05 + 0.95 * Math.pow(clamp(v), 0.82)) * ecc * lobe
    const cup = depth * (1 - Math.pow(1 - v, 1.65)) * (0.72 + 0.28 * ecc)
    const roll = curl * Math.pow(smooth(0.68, 1, v), 1.6) * (0.7 + 0.3 * Math.cos(a * lobes + ph))
    const wave = 0.11 * Math.sin(a * (lobes + 2) + ph) * Math.pow(v, 2.2) + vein * 0.045
    return [Math.cos(a) * (r + roll * 0.22), cup + wave - roll * 0.28, Math.sin(a) * (r + roll * 0.22)]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const a = u * TAU
      const v1 = Math.pow(Math.abs(Math.cos(a * veins * 0.5 + Math.sin(v * 5 + seed) * 0.42)), 14)
      const v2 = Math.pow(Math.abs(Math.cos(a * veins + v * 3.8 + seed)), 18) * smooth(0.28, 0.85, v)
      const vein = Math.max(v1, v2 * 0.75) * smooth(0.04, 0.25, v) * (1 - smooth(0.88, 1, v) * 0.5)
      const margin = smooth(0.62, 1, v), col = mixRgb(pal.backAt(clamp(0.16 + v * 0.65)), pal.rim, clamp(margin * 0.65 + vein * 0.55))
      m.bind(bindFlex, bindPhase).flex(0.28 * (hero ? 0.85 : 1.15), Math.pow(v, 0.85), phase + u * 0.2)
      // Dense rich jelly near base, clear trembling glass at the margins.
      m.skin(mix(0.24, 0.93, Math.pow(v, 1.15)) - vein * 0.32, 0.92, 0.14 + margin * 0.16)
      m.ink(ctx.mark(col, m.world(p), v), 0.72 + 0.28 * v)
      m.glow(vein > 0.35 ? pal.glow : pal.glow2, clamp(vein * 0.72 + Math.pow(margin, 2.8) * (hero ? 0.62 : 0.45)) * ctx.lit)
    },
  })
  m.at()
}

/** Cracked bark host + glowing inner heart + deeply folded translucent brain-jelly mass. */
export function brainMass(ctx, m, { barkBalls, jellyBalls, heartPos, R, foldFreq = 5.5, foldDepth = 0.2, seed = 1 }) {
  const { pal, height: H } = ctx, o = seed * 17.3
  const bBody = blob(barkBalls, 0.38, (d, x, y, z) => {
    const a = Math.atan2(z, x)
    const fissure = Math.pow(Math.abs(Math.sin(a * 9 + fbm(x / R * 2.5 + o, y / R * 1.4, z / R * 2.5, 2) * 3.6)), 5)
    // Carve a rough split cleft where the jelly swells out.
    const split = Math.exp(-Math.pow((x - heartPos[0]) / (R * 0.36), 2)) * smooth(heartPos[1] - R * 0.6, heartPos[1] + R * 0.3, y)
    return d + R * (0.055 * fissure + 0.04 * fbm(x / R * 4 + o, y / R * 2.2, z / R * 4, 3) + 0.22 * split)
  })
  const bCell = Math.max(R / (ctx.detail > 0.6 ? 16 : ctx.detail > 0.3 ? 10 : 7), H * 0.014)
  m.at()
  implicit(m, {
    ...bBody, min: [bBody.min[0] - R * 0.15, 0, bBody.min[2] - R * 0.15], max: [bBody.max[0] + R * 0.15, bBody.max[1] + R * 0.12, bBody.max[2] + R * 0.15], cell: bCell,
    write(x, y, z, nx, ny) {
      const k = fbm(x / R * 5 + o, y / R * 2.5, z / R * 5, 3), nearHeart = smooth(R * 1.15, R * 0.32, dist([x, y, z], heartPos))
      const c = mixRgb(scaleRgb(pal.base, 0.72 + 0.55 * (k + 0.5)), pal.stemAt(0.2), 0.25)
      m.root([x * 0.5, Math.min(y, R * 0.4), z * 0.5], [0, 1, 0], false).bind(0.03, 0.1).flex(0).skin(0.04, 0.18)
      m.ink(c, ctx.ground([x, y, z]) * (0.45 + 0.55 * smooth(-0.7, 0.7, ny)))
      m.glow(pal.glow, nearHeart * smooth(-0.1, 0.5, -k) * 0.38 * ctx.lit)
    },
  })
  // Lit solid inner heart and glowing core nodules visible through the translucent jelly, grown like the jelly round them so they swell together.
  m.at().bind(0.08, 0.2)
  const coreN = Math.min(jellyBalls.length, 5)
  for (let i = 0; i < coreN; i++) {
    const jb = jellyBalls[i], cr = jb.r * 0.44
    const c = [jb.p[0], Math.max(cr * 0.5, jb.p[1] - cr * 0.8), jb.p[2]]
    turned(m, c, safeDir(sub(jb.p, heartPos)), cr, PROFILES.ball, {
      sides: ctx.sides(10),
      paint: v => m.root([c[0] * 0.5, Math.min(c[1], R * 0.4), c[2] * 0.5], [0, 1, 0], false).bind(0.03, 0.1).flex(0).skin(0.75, 0.9).ink(pal.throat).glow(i % 2 ? pal.glow : pal.glow2, (0.65 + 0.35 * v) * ctx.lit),
    })
    // A lit vein from each nodule down into the nearest lobe of bark, so it hangs in the jelly on something.
    const o = mad(c, safeDir(sub(jb.p, heartPos)), cr), to = barkBalls.reduce((b, k) => dist(k.p, o) < dist(b.p, o) ? k : b).p, mid = [mix(o[0], to[0], 0.5), mix(o[1], to[1], 0.5) - cr * 0.3, mix(o[2], to[2], 0.5)]
    tube(m, [o, mid, to], { sides: 5, cap: 'round', keepRoot: true, radius: t => cr * mix(0.2, 0.32, t), paint: (t, a, p) => m.root([p[0] * 0.5, Math.min(p[1], R * 0.4), p[2] * 0.5], [0, 1, 0], false).bind(0.03, 0.1).flex(0).skin(0.7, 0.85).ink(pal.throat).glow(pal.glow, (0.5 - t * 0.3) * ctx.lit) })
  }
  // Deeply folded wet translucent jelly outer mass (glass implicit).
  const kf = foldFreq / Math.max(R, 0.05), wf = kf * 0.38
  const gyroid = (x, y, z) => {
    const wx = x * kf + fbm(x * wf + o, y * wf, z * wf, 2) * 1.55
    const wy = y * kf + fbm(x * wf, y * wf + o + 11, z * wf, 2) * 1.55
    const wz = z * kf + fbm(x * wf, y * wf, z * wf + o + 23, 2) * 1.55
    return Math.sin(wx) * Math.cos(wy) + Math.sin(wy) * Math.cos(wz) + Math.sin(wz) * Math.cos(wx)
  }
  const jBody = blob(jellyBalls, 0.55, (d, x, y, z) => {
    const g = gyroid(x, y, z), fold = Math.sqrt(g * g + 0.09) - 0.58
    return d + R * foldDepth * fold * smooth(R * 0.9, -R * 0.15, d)
  })
  const jCell = Math.max(R / (ctx.detail > 0.65 ? 21 : ctx.detail > 0.3 ? 12 : 8), H * 0.011)
  m.at().glass(true)
  implicit(m, {
    ...jBody, min: [jBody.min[0] - R * 0.25, 0, jBody.min[2] - R * 0.25], max: [jBody.max[0] + R * 0.25, jBody.max[1] + R * 0.25, jBody.max[2] + R * 0.25], cell: jCell,
    write(x, y, z, nx, ny) {
      const g = gyroid(x, y, z), absG = Math.abs(g)
      // Gyroid zeros (absG near 0) push outward into rounded crests; large absG carves deep glowing sulci.
      const crest = 1 - smooth(0.12, 0.88, absG), sulcus = smooth(0.22, 1.05, absG)
      const t = clamp((y - heartPos[1] + R) / (R * 2.2))
      const col = mixRgb(pal.discAt(clamp(0.18 + crest * 0.65 + t * 0.18)), pal.rim, crest * 0.32)
      m.root([x * 0.5, Math.min(y, R * 0.4), z * 0.5], [0, 1, 0], false).bind(0.03, 0.1).flex(R * 0.03, crest, 0.2) // grown like the bark it lies on: they swell together
      m.skin(mix(0.45, 0.84, sulcus), 0.98, 0.18)
      m.ink(ctx.mark(col, [x, y, z], t), 0.65 + 0.35 * smooth(-0.6, 0.8, ny))
      m.glow(sulcus > 0.45 ? pal.glow : pal.glow2, clamp(sulcus * 0.82 + 0.14) * ctx.lit)
    },
  })
  m.glass(false).at()
}

/** Pale matte-velvet fused cushion lumps sweating large lit drops with short teeth below. */
export function weepLump(ctx, m, cushions, R, { pores = 32, toothLen = 0.055, seed = 1 } = {}) {
  const { rng, pal, height: H } = ctx, o = seed * 13.7
  const balls = []
  for (const c of cushions) {
    balls.push({ p: c.p, r: c.r, s: [1.18, c.flat, 1.12] })
    // Corky tapered foot beneath each cushion.
    balls.push({ p: [c.p[0], c.p[1] * 0.45, c.p[2]], r: c.r * 0.56, s: [0.82, 1.15, 0.82] })
    balls.push({ p: [c.p[0], c.r * 0.18, c.p[2]], r: c.r * 0.46, s: [1.05, 0.65, 1.05] })
  }
  const baseBody = blob(balls, 0.46, (d, x, y, z) => d + R * 0.055 * fbm(x / R * 3.1 + o, y / R * 3.1, z / R * 3.1, 3))
  // Sample explicit sweat pore positions across the upper velvet surfaces.
  const poreList = [], rimDrops = []
  const per = Math.max(4, Math.round(pores / cushions.length))
  for (const c of cushions) {
    spiral(per, (i, q, a) => {
      const rr = q * c.r * 0.92, probe = [c.p[0] + Math.cos(a) * rr, c.p[1] + c.r * 1.4, c.p[2] + Math.sin(a) * rr]
      const hit = baseBody.pull(probe)
      if (!hit || hit.n[1] < 0.25 || hit.p[1] < H * 0.12) return
      const dr = c.r * mix(0.14, 0.055, q) * rng.range(0.7, 1.35)
      if (Math.abs(baseBody.f(...hit.p)) > R * 0.01 || poreList.some(e => dist(e.p, hit.p) < (e.dr + dr) * 1.15)) return // only on the body itself
      poreList.push({ p: hit.p, n: safeDir(hit.n), dr, q, ph: (i * 0.31 + a / TAU) % 1 })
    }, rng.range(0, TAU))
    // A few heavy drops swelling off the rolled velvet rim.
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + rng.range(0, TAU), probe = [c.p[0] + Math.cos(a) * c.r * 1.45, c.p[1] + c.r * 0.05, c.p[2] + Math.sin(a) * c.r * 1.45]
      const hit = baseBody.pull(probe); if (hit && hit.p[1] > H * 0.16 && Math.abs(baseBody.f(...hit.p)) < R * 0.01) rimDrops.push({ p: hit.p, n: safeDir(add(hit.n, [0, -0.5, 0])), dr: c.r * rng.range(0.08, 0.13), ph: rng.next() })
    }
  }
  const pGrid = new PointGrid(Math.max(R * 0.35, 0.05))
  for (const e of poreList) pGrid.add(e.p, e)
  const cell = Math.max(R / (ctx.detail > 0.65 ? 18 : ctx.detail > 0.3 ? 11 : 7), H * 0.012)
  m.at()
  implicit(m, {
    min: [baseBody.min[0] - R * 0.15, 0, baseBody.min[2] - R * 0.15], max: [baseBody.max[0] + R * 0.15, baseBody.max[1] + R * 0.18, baseBody.max[2] + R * 0.15], cell,
    near(x, y, z, Q) {
      const fn = baseBody.near(x, y, z, Q); if (!fn) return null
      const nearP = pGrid.near(x, y, z, Q + R * 0.35)
      if (!nearP.length) return fn
      return (X, Y, Z) => {
        let d = fn(X, Y, Z); if (d > cell * 3) return d
        for (let i = 0; i < nearP.length; i++) {
          const e = nearP[i].data, dimple = e.dr * 0.72 - dist([X, Y, Z], mad(e.p, e.n, e.dr * 0.22))
          if (dimple > -e.dr) d = smax(d, dimple, e.dr * 0.38)
        }
        return d
      }
    },
    write(x, y, z, nx, ny) {
      const up = smooth(-0.15, 0.55, ny), n = fbm(x / R * 4 + o, y / R * 4, z / R * 4, 3)
      let poreGlow = 0
      for (const e of poreList) { const k = smooth(e.dr * 1.35, e.dr * 0.3, dist([x, y, z], e.p)); if (k > poreGlow) poreGlow = k }
      const paleVelvet = mixRgb(pal.discAt(clamp(0.62 + n * 0.25)), pal.thread, 0.58)
      const corkFoot = pal.stemAt(clamp(0.18 + y / H * 0.55 + n * 0.25))
      const col = mixRgb(mixRgb(corkFoot, paleVelvet, up), pal.throat, poreGlow * 0.75)
      m.root([0, Math.min(y, R * 0.5), 0], [0, 1, 0], false).bind(clamp(y / H * 0.2), 0.1).flex(0)
      m.skin(0.52 * up + 0.22 * (1 - up), 0.11 + poreGlow * 0.45)
      m.ink(ctx.mark(col, [x, y, z], y / H), ctx.ground([x, y, z]) * (0.52 + 0.48 * smooth(-0.8, 0.6, ny)) * (1 - poreGlow * 0.32))
      m.glow(pal.glow2, poreGlow * 0.45 * ctx.lit)
    },
  })
  // Large lit jewel drops swelling out of every pore and quivering.
  const drawDrop = (p, n, dr, ph, droop = false) => {
    const f = frame(mad(p, n, -dr * 0.45), droop ? safeDir(add(n, [0, -0.7, 0])) : n) // seated in its pore
    const nu = ctx.k(14, 7), nv = ctx.k(9, 5)
    m.at(f, dr).bind(0.15, ph)
    // Bright glowing inner nectar core.
    // Rooted through the drop's foot into the body.
    turned(m, [0, -0.12, 0], [0, 1, 0], 0.58, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0.32, v, ph).skin(0.8, 1).ink(pal.throat).glow(pal.glow2, (0.72 + 0.28 * v) * ctx.lit) })
    // Plump glossy translucent outer droplet skin.
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, stretch = droop ? 1.48 : 0.92 + 0.16 * v
      const r = Math.sin(b) * (droop ? mix(0.65, 1.05, Math.sin(b * 0.7)) : 1.04)
      return [Math.cos(a) * r, (1 - Math.cos(b)) * 0.86 * stretch, Math.sin(a) * r]
    }, {
      loop: true, glass: true,
      paint: (u, v) => m.bind(0.15, ph).flex(0.42, v, ph).skin(0.34, 1, 0.22).ink(mixRgb(pal.throat, pal.glow2, 0.55 + v * 0.35)).glow(pal.glow2, (0.45 + v * 0.45) * ctx.lit),
    })
    m.at()
  }
  for (const e of poreList) drawDrop(e.p, e.n, e.dr, e.ph, false)
  for (const e of rimDrops) drawDrop(e.p, e.n, e.dr, e.ph, true)
  // Short downward-pointing teeth crowding the sloping undersides.
  const toothProf = [[0.56, 0], [0.42, 1.3], [0.22, 2.5], [0, 3.6]], tSz = H * toothLen * 0.26
  const perTeeth = ctx.count(Math.round(240 / Math.max(1, cushions.length * 0.7)))
  m.at()
  for (const c of cushions) {
    spiral(perTeeth, (i, q, a) => {
      const rr = mix(c.r * 0.52, c.r * 1.12, q)
      const probe = [c.p[0] + Math.cos(a) * rr, c.p[1] - c.r * 0.55, c.p[2] + Math.sin(a) * rr]
      const hit = baseBody.pull(probe)
      if (!hit || hit.n[1] > -0.14 || hit.p[1] < tSz * 4.2 + H * 0.015 || Math.abs(baseBody.f(...hit.p)) > R * 0.01) return // only on the body itself
      const sz = tSz * mix(1.15, 0.62, q) * rng.range(0.8, 1.2)
      m.bind(clamp(hit.p[1] / H * 0.18), a / TAU)
      turned(m, mad(hit.p, hit.n, -sz * 0.25), safeDir([hit.n[0] * 0.15, -1, hit.n[2] * 0.15]), sz, toothProf, {
        sides: 5,
        paint: v => m.flex(sz * 0.45, v, a / TAU).skin(0.55, 0.35).ink(pal.nubAt(0.25 + v * 0.75), 0.52 + 0.48 * v).glow(pal.glow, Math.pow(v, 1.8) * 0.52 * ctx.lit),
      })
    }, rng.range(0, TAU))
  }
  m.at()
}

/**
 * Single continuous seamless chanterelle / black-trumpet vase flowing into its stem:
 * forking decurrent ridges on the outside, torn & rolled rim, deep hollow glowing throat.
 */
export function trumpetVase(ctx, m, pts, stemR, mouthR, { flarePow = 2.1, ridges = 18, lobes = 5, tear = 0.55, curl = 0.4, twist = 0.45, throatDepth = 0.62, flexMax = 0.45, phase = 0, hero = true } = {}) {
  const { rng, pal } = ctx, clean = safePath(pts), fs = frames(clean), N = clean.length - 1, seed = rng.range(0, 99), ph = rng.range(0, TAU)
  const A = ctx.k(hero ? 16 : 10, 7), B = ctx.k(hero ? 7 : 5, 4), C = ctx.k(hero ? 12 : 7, 5)
  const prof = [], lip = mouthR * (0.075 + 0.075 * curl)
  for (let i = 0; i < A; i++) { const s = i / A; prof.push({ t: s, r: mix(stemR, mouthR, Math.pow(s, flarePow)), off: 0, zone: 0, s }) }
  for (let i = 0; i <= B; i++) {
    const w = i / B, ang = -Math.PI * 0.5 + w * Math.PI * 1.35
    prof.push({ t: 1, r: mouthR + Math.cos(ang) * lip, off: lip + Math.sin(ang) * lip, zone: 1, s: w })
  }
  const innerTopR = mouthR + Math.cos(0.85 * Math.PI) * lip, innerTopOff = lip + Math.sin(0.85 * Math.PI) * lip
  for (let i = 1; i <= C; i++) {
    const w = i / C, t = mix(1, clamp(1 - throatDepth, 0.24, 0.74), Math.pow(w, 0.9))
    const outerAtT = mix(stemR, mouthR, Math.pow(t, flarePow))
    const r = i === C ? 0 : Math.min(innerTopR * (1 - w), outerAtT * mix(0.8, 0.42, w) * (1 - Math.pow(w, 3)))
    prof.push({ t, r, off: innerTopOff * Math.pow(1 - w, 2.2), zone: 2, s: w })
  }
  const nu = ctx.k(hero ? Math.max(54, ridges * 3) : Math.max(30, ridges * 2), 18)
  const splits = Math.max(3, lobes - 1)
  const rimWarp = (a, w) => {
    const l1 = Math.sin(a * lobes + ph) * 0.22 + Math.sin(a * (lobes * 2 - 1) - ph) * 0.09
    const notch = Math.pow(Math.abs(Math.sin(a * splits * 0.5 + ph * 1.3)), 7) * 0.28 * tear
    const lift = (Math.cos(a * lobes + ph) * 0.16 - notch * 0.75) * mouthR * w
    return { rMul: Math.max(0.55, 1 + tear * (l1 - notch * 0.45) * w), lift }
  }
  const ridgeAt = (a, s) => {
    const q = a * ridges * 0.5 + twist * s * 3.2
    const r1 = Math.pow(Math.abs(Math.cos(q)), 3.2)
    const r2 = smooth(0.24, 0.56, s) * Math.pow(Math.abs(Math.cos(q * 2 + Math.sin(a * 3 + seed) * 0.32)), 3.8)
    const r3 = smooth(0.54, 0.86, s) * Math.pow(Math.abs(Math.cos(q * 4 + 0.5)), 4.5) * 0.62
    const crossV = smooth(0.35, 0.85, s) * Math.pow(Math.sin(s * 26 + a * ridges * 0.5), 2) * 0.18
    return clamp(Math.max(r1, r2 * 0.84, r3) + crossV) * smooth(0.08, 0.26, s)
  }
  const atSpine = t => {
    const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, a = fs[i], b = fs[i + 1]
    return { o: [mix(a.o[0], b.o[0], u), mix(a.o[1], b.o[1], u), mix(a.o[2], b.o[2], u)], x: safeDir(add(mul(a.x, 1 - u), mul(b.x, u))), y: safeDir(add(mul(a.y, 1 - u), mul(b.y, u))), z: safeDir(add(mul(a.z, 1 - u), mul(b.z, u))) }
  }
  const footP = clean[0], topF = fs[N]
  m.at()
  surface(m, nu, prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, sp = atSpine(q.t)
    const w = q.zone === 0 ? Math.pow(q.s, 1.65) : q.zone === 1 ? 1 : Math.pow(1 - q.s, 1.4)
    const { rMul, lift } = rimWarp(a, w)
    const rd = q.zone === 0 ? ridgeAt(a, q.s) * mouthR * 0.058 : q.zone === 1 ? ridgeAt(a, 1) * mouthR * 0.03 * (1 - q.s) : 0
    const rr = Math.max(0, q.r * rMul + rd)
    const p = add(mad(sp.o, sp.y, q.off + lift), add(mul(sp.x, Math.cos(a) * rr), mul(sp.z, Math.sin(a) * rr)))
    return [p[0], Math.max(0, p[1]), p[2]]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, sp = atSpine(q.t)
      const rd = q.zone === 0 ? ridgeAt(a, q.s) : q.zone === 1 ? ridgeAt(a, 1) * (1 - q.s) : 0
      const isStem = q.zone === 0 && q.s < 0.35
      m.root(isStem ? sp.o : footP, topF.y, !isStem).bind(q.t * flexMax, phase)
      m.flex(mouthR * 0.16, q.zone === 0 ? Math.pow(q.s, 1.8) : q.zone === 1 ? 1 : 1 - q.s * 0.8, a / TAU)
      if (q.zone === 0) {
        const baseC = pal.backAt(clamp(0.1 + q.s * 0.78)), c = mixRgb(scaleRgb(baseC, 0.72), pal.discAt(0.45 + q.s * 0.5), rd * 0.78)
        m.skin(0.42 + rd * 0.2, 0.34).ink(ctx.mark(c, p, q.s), ctx.ground(p) * (0.62 + 0.38 * rd))
        m.glow(pal.glow, rd * rd * smooth(0.22, 0.9, q.s) * 0.48 * ctx.lit)
      } else if (q.zone === 1) {
        m.skin(0.65, 0.42).ink(ctx.mark(pal.discAt(0.75 + q.s * 0.25), p, 0.9), 0.92)
        m.glow(pal.glow, (0.28 + 0.38 * Math.sin(Math.PI * q.s)) * ctx.lit)
      } else {
        const deep = smooth(0.45, 1, q.s), c = mixRgb(pal.discAt(0.65 * (1 - q.s)), pal.throat, 0.35 + deep * 0.65)
        m.skin(0.55, 0.25).ink(ctx.mark(c, p, 1 - q.s * 0.5), 0.38 + 0.55 * (1 - q.s))
        m.glow(pal.glow2, Math.pow(deep, 1.8) * 0.88 * ctx.lit)
      }
    },
  })
  m.at()
}

/** One small curved phototropic mushroom in a dense tuft, with spatial wave phase for ring glow. */
export function tuftCap(ctx, m, base, outDir, L, capR, age, style, { placePhase = 0, bindPhase = 0, ribs = 14 } = {}) {
  const { rng, pal, height: H } = ctx
  const steps = age > 0.65 ? ctx.k(9, 5) : ctx.k(6, 4)
  const sp = growCurve(rng, base, outDir, L, { goal: safeDir(add([0, 1, 0], mul(outDir, 0.14))), pull: mix(1.9, 2.7, age), wander: 0.14, steps, floor: 0 })
  const stemR = Math.max(H * 0.004, capR * mix(0.26, 0.14, age)), flexTop = clamp(L / H * 0.72, 0.1, 0.85)
  m.at()
  tube(m, sp.pts, {
    keepRoot: true, sides: age > 0.7 ? ctx.sides(6) : 5, cap: 'none',
    radius: t => stemR * (1.28 - 0.42 * t + 0.45 * Math.exp(-t * 14)),
    paint: (t, a, p) => {
      const j = Math.min(sp.pts.length - 1, Math.round(t * (sp.pts.length - 1)))
      m.root(sp.pts[j], sp.fs[j].y, false).bind(t * flexTop, bindPhase).flex(L * 0.08, t, placePhase)
      m.skin(0.5, 0.45).ink(pal.stemAt(0.2 + t * 0.75), ctx.ground(p) * (0.65 + 0.35 * t))
      m.glow(pal.glow, smooth(0.55, 1, t) * 0.35 * ctx.lit)
    },
  })
  const capF = frame(mad(sp.top, sp.dir, -capR * 0.12), safeDir(add(sp.dir, [0, 0.65, 0])))
  const nu = age > 0.72 ? ctx.k(16, 8) : age > 0.4 ? ctx.k(11, 7) : ctx.k(8, 6)
  const open = smooth(0.2, 0.95, age), hCap = capR * mix(1.55, style === 'bell' ? 0.88 : style === 'parasol' ? 0.55 : 0.72, open)
  const paraLift = style === 'parasol' && age > 0.7 ? 0.22 : 0
  const nU = 3, nT = age > 0.72 ? 5 : 4, prof = []
  for (let i = 0; i < nU; i++) { const s = i / nU; prof.push({ r: mix(stemR * 0.7, capR, s), y: mix(hCap * 0.25, hCap * paraLift, s), under: true, s }) }
  for (let i = 0; i <= nT; i++) {
    const s = i / nT, ang = s * Math.PI * 0.5, flare = paraLift * Math.pow(1 - s, 2.2)
    prof.push({ r: capR * Math.cos(ang), y: hCap * (Math.pow(Math.sin(ang), style === 'bell' ? 0.65 : 0.82) + flare), under: false, s })
  }
  m.at(capF, 1).bind(flexTop, bindPhase)
  surface(m, nu, prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const pleat = Math.sin(a * ribs) * 0.055 * open * (q.under ? q.s : 1 - q.s)
    const r = Math.max(0, q.r * (1 + (q.under ? 0 : pleat)))
    return [Math.cos(a) * r, q.y - (q.under ? pleat * capR * 0.4 : 0), Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
      const stripe = 0.5 + 0.5 * Math.sin(a * ribs), edge = q.under ? smooth(0.55, 1, q.s) : 1 - smooth(0, 0.38, q.s)
      const c = q.under ? pal.discAt(0.35 + q.s * 0.55) : mixRgb(pal.backAt(clamp(0.2 + q.s * 0.55)), pal.rim, edge * 0.5 + stripe * 0.2)
      m.bind(flexTop, bindPhase).flex(mix(L * 0.08, capR * 0.45, q.under ? q.s : 1 - q.s), 1, placePhase) // swings as the stalk's top does, more towards its rim
      m.skin(q.under ? 0.82 : 0.68, 0.45).ink(c, q.under ? 0.6 + 0.4 * q.s : 0.72 + 0.28 * q.s)
      m.glow(q.under ? pal.glow : pal.glow2, clamp((q.under ? 0.62 + q.s * 0.32 : edge * 0.78 + (1 - open) * 0.38) * (0.75 + 0.25 * stripe)) * ctx.lit)
    },
  })
  m.at()
}

/** Underground warted truffle globe; when split is true, builds two hinged halves revealing luminous marbled gleba. */
export function truffleGlobe(ctx, m, c, R, { warts = 7.5, split = false, splitDir = [0.45, 0.25, 0.85], seed = 1, phase = 0 } = {}) {
  const { rng, pal } = ctx, o = seed * 19.1, dir = safeDir(splitDir)
  const wartAt = d => {
    const [f1, f2] = cells(d[0] * warts + o, d[1] * warts, d[2] * warts)
    const pyr = Math.pow(Math.max(0, 1 - f1 * 1.42), 1.25) * smooth(0.02, 0.16, f2 - f1)
    const seam = 1 - smooth(0.01, 0.14, f2 - f1)
    return { pyr, seam }
  }
  const marbleAt = p => {
    const s = 4.4 / Math.max(R, 0.05)
    const w1 = fbm(p[0] * s + o, p[1] * s, p[2] * s, 3)
    const w2 = fbm(p[0] * s + w1 * 1.85 + 11, p[1] * s + w1 * 1.85, p[2] * s + 5, 3)
    const v1 = smooth(0.16, 0.018, Math.abs(w2))
    const v2 = smooth(0.11, 0.012, Math.abs(fbm(p[0] * s * 2 + w1 * 2.1, p[1] * s * 2, p[2] * s * 2, 2)))
    return clamp(v1 + v2 * 0.58)
  }
  if (!split) {
    const nu = ctx.k(34, 14), nv = ctx.k(20, 9), f = frame(c, [0, 1, 0])
    m.at(f, R).bind(0.04, phase)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]
      const { pyr } = wartAt(d), lump = 1 + 0.14 * fbm(d[0] * 2.2 + o, d[1] * 2.2, d[2] * 2.2, 2)
      const k = lump * (0.94 + 0.13 * pyr)
      return [d[0] * k, d[1] * k * 0.9, d[2] * k]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const d = safeDir(p), { pyr, seam } = wartAt(d)
        const c0 = mixRgb(scaleRgb(pal.base, 0.75 + 0.5 * pyr), pal.stemAt(0.28), 0.35 + pyr * 0.25)
        m.bind(0.04, phase).flex(0.02, v, phase).skin(0.2, 0.34).ink(mixRgb(c0, pal.rim, seam * 0.35), 0.52 + 0.48 * pyr)
        m.glow(pal.glow, seam * 0.42 * ctx.lit)
      },
    })
    m.at(); return
  }
  // Two hinged warted halves swung open like a book toward splitDir to display both marbled cut faces.
  const baseF = frame(c, dir), hingeAxis = baseF.z, openAng = rng.range(0.92, 1.24)
  const hingeP = mad(c, baseF.y, -R * 0.82), nu = ctx.k(42, 16), A = ctx.k(13, 6), B = ctx.k(10, 5)
  const centres = []
  for (const sgn of [-1, 1]) {
    // Rotate cut face normal (-sgn * baseF.x) around baseF.z by (-sgn * openAng) so both cut faces open toward +baseF.y (dir).
    const rotA = -sgn * openAng
    const cutN = safeDir(rotate(mul(baseF.x, -sgn), hingeAxis, rotA))
    const halfC = mad(hingeP, safeDir(rotate(baseF.y, hingeAxis, rotA)), R * 0.82)
    centres.push({ c: halfC, n: cutN })
    const halfF = frame(halfC, cutN, hingeAxis)
    m.at(halfF, R).anchor(hingeP, baseF.y).bind(0.04, phase) // both halves pivot on the hinge: they beat together and never part there
    surface(m, nu, A + B, (u, v) => {
      const a = u * TAU, k = v * (A + B)
      if (k <= A) {
        const s = k / A, b = s * Math.PI * 0.5, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]
        const { pyr } = wartAt(d), lump = 1 + 0.11 * fbm(d[0] * 2.1 + o, d[1] * 2.1, d[2] * 2.1, 2)
        const r = lump * (0.94 + 0.13 * pyr)
        return [d[0] * r, d[1] * r, d[2] * r]
      }
      const s = (k - A) / B, r0 = 1 - s, dEdge = [Math.cos(a), 0, Math.sin(a)]
      const { pyr } = wartAt(dEdge), lump = 1 + 0.11 * fbm(dEdge[0] * 2.1 + o, 0, dEdge[2] * 2.1, 2)
      const rr = r0 * lump * mix(0.98, 0.94 + 0.13 * pyr, r0 * r0)
      const ripple = 0.028 * fbm(Math.cos(a) * r0 * 3 + o, 0.3, Math.sin(a) * r0 * 3, 2) * (1 - r0 * r0)
      return [Math.cos(a) * rr, ripple, Math.sin(a) * rr]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const cut = v * (A + B) > A
        m.bind(0.04, phase).flex(0.02, cut ? 0.8 : 0.3, phase)
        if (!cut) {
          const d = safeDir(p), { pyr, seam } = wartAt(d)
          const c0 = mixRgb(scaleRgb(pal.base, 0.78 + 0.45 * pyr), pal.stemAt(0.28), 0.35 + pyr * 0.25)
          m.skin(0.2, 0.34).ink(mixRgb(c0, pal.rim, seam * 0.35), 0.55 + 0.45 * pyr).glow(pal.glow, seam * 0.38 * ctx.lit)
        } else {
          const wp = [p[0] * R, p[1] * R, p[2] * R], mb = marbleAt(wp), rimFade = smooth(0.98, 0.82, Math.hypot(p[0], p[2]))
          const darkFlesh = mixRgb(scaleRgb(pal.base, 0.85), pal.backAt(0.16), 0.55)
          const veinCol = mixRgb(pal.discAt(0.85), pal.thread, 0.62)
          m.skin(0.45 + mb * 0.35, 0.55 + mb * 0.35).ink(mixRgb(darkFlesh, veinCol, mb * rimFade), 0.72 + 0.28 * mb)
          m.glow(pal.glow2, mb * rimFade * 0.88 * ctx.lit)
        }
      },
    })
  }
  // Fine glowing mycelial threads stretching across the open marbled V-cleft.
  m.at().bind(0.04, phase)
  for (let i = 0; i < 7; i++) {
    const zOff = (i / 6 - 0.5) * R * 1.1, dOff = rng.range(-0.35, 0.35) * R
    const pA = add(centres[0].c, add(mul(hingeAxis, zOff), mul(baseF.y, dOff * 0.35)))
    const pB = add(centres[1].c, add(mul(hingeAxis, zOff), mul(baseF.y, dOff * 0.35)))
    const mid = mad(mul(add(pA, pB), 0.5), baseF.y, -R * rng.range(0.08, 0.24))
    tube(m, safePath(curve([pA, mid, pB], 7)), { sides: 5, keepRoot: true, radius: t => R * 0.014 * (1.2 - 0.5 * Math.sin(Math.PI * t)), paint: t => m.root(hingeP, baseF.y, true).bind(0.04, phase).flex(R * 0.05, Math.sin(Math.PI * t), i * 0.17).skin(0.75, 0.8).ink(pal.threadAt(t)).glow(pal.glow2, 0.85 * ctx.lit) })
  }
  m.at()
}

/** Dark velvet knuckled digit / earth-tongue club with pale glowing tip and optional fork. */
export function darkFinger(ctx, m, base, dir, L, r0, { knuckles = 3, flat = 1, fork = false, leanTo = [0, 1, 0], seed = 1, phase = 0, depth = 0, bind0 = 0 } = {}) {
  const { rng, pal, height: H } = ctx, o = seed * 11.3
  const sp = growCurve(rng, base, dir, L, { goal: leanTo, pull: 1.5, wander: 0.28, steps: ctx.k(18, 9), floor: 0 })
  const fs = sp.fs, N = sp.pts.length - 1, nu = ctx.k(depth ? 16 : 24, 10), nv = Math.max(10, N)
  const kPos = Array.from({ length: knuckles }, (_, i) => mix(0.22, 0.78, (i + rng.range(0.2, 0.8)) / Math.max(1, knuckles)))
  const radAt = t => {
    const swell = 0.72 + 0.52 * Math.pow(Math.sin(Math.PI * clamp(t * 0.88 + 0.08)), 0.75)
    let kn = 1; for (const kp of kPos) kn += 0.22 * Math.exp(-Math.pow((t - kp) * 7.5, 2))
    const tipCap = Math.sqrt(Math.max(0, 1 - Math.pow(smooth(0.86, 1, t), 2.2)))
    return r0 * swell * kn * tipCap
  }
  const flexMax = clamp(bind0 + L / H * 0.52, 0.15, 0.78)
  m.at()
  surface(m, nu, nv, (u, v) => {
    const j = Math.min(N, Math.round(v * N)), f = fs[j], a = u * TAU
    const r = radAt(v) * (1 + 0.06 * Math.sin(a * 5 + v * 10 + o) + 0.04 * noise(Math.cos(a) * 3 + o, v * 8, Math.sin(a) * 3))
    const groove = flat < 0.8 ? 1 - 0.24 * Math.pow(Math.cos(a), 6) * Math.sin(Math.PI * v) : 1
    const c = Math.cos(a) * r * groove, s = Math.sin(a) * r * flat
    const p = add(f.o, add(mul(f.x, c), mul(f.z, s)))
    return [p[0], Math.max(0, p[1]), p[2]]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const j = Math.min(N, Math.round(v * N)), f = fs[j]
      const tip = smooth(0.72, 0.96, v), [c1] = cells(p[0] / r0 * 4.5 + o, p[1] / r0 * 4.5, p[2] / r0 * 4.5)
      const pore = smooth(0.28, 0.1, c1) * smooth(0.32, 0.78, v)
      const darkVelvet = mixRgb(scaleRgb(pal.base, 0.42 + 0.35 * v), scaleRgb(pal.stemAt(0.22 + v * 0.3), 0.55), 0.45)
      const paleTip = mixRgb(pal.rim, pal.thread, 0.62)
      const col = mixRgb(darkVelvet, paleTip, Math.pow(tip, 1.35))
      m.root(f.o, f.y, true).bind(mix(bind0, flexMax, v), phase).flex(L * 0.08, v, phase)
      m.skin(0.32 + tip * 0.45, 0.12 + tip * 0.22).ink(ctx.mark(col, p, v), ctx.ground(p) * (0.55 + 0.45 * v))
      m.glow(tip > 0.35 ? pal.glow : pal.glow2, clamp(Math.pow(tip, 1.8) * 0.92 + pore * 0.55) * ctx.lit)
    },
  })
  if (fork && depth < 1) {
    const ft = rng.range(0.52, 0.72), fj = Math.round(N * ft), fNode = fs[fj], sgn = rng.sign()
    const forkDir = safeDir(add(mul(fNode.y, 0.76), add(mul(fNode.x, sgn * 0.52), mul(fNode.z, rng.range(-0.35, 0.35)))))
    darkFinger(ctx, m, mad(fNode.o, fNode.y, -r0 * 0.3), forkDir, L * rng.range(0.36, 0.54), r0 * 0.72, { knuckles: 2, flat, fork: false, leanTo, seed: seed + 3.7, phase, depth: depth + 1, bind0: mix(bind0, flexMax, ft) })
  }
  m.at()
}

/** One cohesive mushroom in a fairy ring, with ringPhase = angle / TAU for travelling ring light. */
export function ringMushroom(ctx, m, base, outDir, scale, spec, { ringPhase = 0 } = {}) {
  const { rng, pal, height: H } = ctx
  const L = scale * spec.stemRatio, stemR = scale * spec.stemW, capR = scale * spec.capR, capH = capR * spec.capH
  const sp = growCurve(rng, base, safeDir(add([0, 1, 0], mul(outDir, spec.lean))), L, { goal: safeDir(add([0, 1, 0], mul(outDir, spec.lean * 0.35))), pull: 2.1, wander: 0.12, steps: ctx.k(10, 5), floor: 0 })
  const flexTop = clamp(L / H * 0.65, 0.12, 0.8)
  m.at()
  tube(m, sp.pts, {
    keepRoot: true, sides: ctx.sides(8), cap: 'none',
    radius: t => stemR * (1.32 - 0.45 * t + 0.5 * Math.exp(-t * 16)),
    paint: (t, a, p) => {
      const j = Math.min(sp.pts.length - 1, Math.round(t * (sp.pts.length - 1)))
      m.root(sp.pts[j], sp.fs[j].y, false).bind(t * flexTop, ringPhase).flex(L * 0.08, t, ringPhase)
      m.skin(0.45, 0.42).ink(pal.stemAt(0.18 + t * 0.72), ctx.ground(p) * (0.62 + 0.38 * t))
      m.glow(pal.glow, smooth(0.55, 1, t) * 0.36 * ctx.lit)
    },
  })
  const capF = frame(mad(sp.top, sp.dir, -capH * 0.12), safeDir(add(sp.dir, mul(outDir, 0.18))))
  const nu = ctx.k(spec.ribs * 2, 14), A = 5, B = 4, C = 8, prof = []
  for (let i = 0; i < A; i++) { const s = i / A; prof.push({ r: mix(stemR * 0.72, capR, s), y: mix(capH * 0.18, 0, s), zone: 0, s }) }
  for (let i = 0; i <= B; i++) { const w = i / B, ang = -Math.PI * 0.5 + w * Math.PI; prof.push({ r: capR + Math.cos(ang) * capR * 0.036, y: capR * 0.036 + Math.sin(ang) * capR * 0.036, zone: 1, s: w }) }
  for (let i = 1; i <= C; i++) {
    const s = i / C, ang = s * Math.PI * 0.5, lipBase = capR * 0.072 * (1 - s)
    const y = lipBase + (spec.arch === 'chalice' ? capH * (0.12 + 0.84 * Math.sin(ang) - 0.54 * Math.pow(s, 2.2))
      : spec.arch === 'parasol' ? capH * (Math.pow(Math.sin(ang), 1.45) + 0.24 * Math.pow(s, 5))
        : capH * Math.pow(Math.sin(ang), spec.arch === 'bell' ? 0.62 : 0.86))
    prof.push({ r: capR * Math.cos(ang), y, zone: 2, s })
  }
  const scFreq = Math.max(4, Math.round(spec.ribs * 0.5))
  m.at(capF, 1).bind(flexTop, ringPhase)
  surface(m, nu, prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const gill = q.zone === 0 ? Math.sin(a * spec.ribs) * capR * 0.032 * Math.sin(Math.PI * q.s) : 0
    const sc = q.zone === 1 ? Math.sin(a * scFreq) * capR * 0.03 * spec.scallop : 0
    return [Math.cos(a) * Math.max(0, q.r + sc), q.y - gill, Math.sin(a) * Math.max(0, q.r + sc)]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, gill = 0.5 + 0.5 * Math.sin(a * spec.ribs)
      m.bind(flexTop, ringPhase).flex(mix(L * 0.08, capR * 0.25, q.zone === 2 ? 1 - q.s : q.s), 1, ringPhase) // swings as the stalk's top does, more towards its rim
      if (q.zone === 0) {
        m.skin(0.75, 0.45).ink(pal.discAt(0.3 + q.s * 0.65), 0.52 + 0.48 * gill)
        m.glow(pal.glow, (0.38 + 0.52 * gill * (0.4 + 0.6 * q.s)) * ctx.lit)
      } else if (q.zone === 1) {
        m.skin(0.68, 0.5).ink(pal.rim, 0.92).glow(pal.glow2, 0.82 * ctx.lit)
      } else {
        const c = pal.backAt(clamp(0.18 + (1 - q.s) * 0.62))
        m.skin(0.45, 0.32).ink(ctx.mark(c, m.world(p), 1 - q.s), 0.68 + 0.32 * q.s)
        m.glow(pal.glow2, smooth(0.78, 1, q.s) * (spec.umboGlow ? 0.72 : 0.14) * ctx.lit)
      }
    },
  })
  m.at()
}

/**
 * Tall parasol mushroom: slender banded stem, bulbous foot, loose ruffled ring,
 * wide tilted scaled parasol cap with 3D peeling scales, and openwork diamond lace skirt.
 */
export function parasolCap(ctx, m, base, sailDir, stemH, stemR, capR, { ringAt = 0.72, scaleCount = 42, laceLen = 0.34, laceStrands = 12, bud = false, phase = 0, hero = true } = {}) {
  const { rng, pal, height: H } = ctx, seed = rng.range(0, 99)
  const sp = growCurve(rng, base, safeDir(add([0, 1, 0], mul(sailDir, 0.24))), stemH, { goal: safeDir(add([0, 1, 0], mul(sailDir, 0.08))), pull: 1.8, wander: 0.12, steps: ctx.k(20, 9), floor: 0 })
  const fs = sp.fs, N = sp.pts.length - 1, flexTop = clamp(stemH / H * 0.85, 0.25, 0.92)
  // Tall slender snakeskin-banded stem with bulbous basal foot.
  m.at()
  tube(m, sp.pts, {
    keepRoot: true, sides: ctx.sides(hero ? 11 : 7), cap: 'none',
    radius: t => stemR * (1.05 - 0.34 * t + 1.45 * Math.exp(-t * 22)),
    paint: (t, a, p) => {
      const j = Math.min(N, Math.round(t * N)), band = Math.sin(t * 48 + Math.sin(a * 3 + seed) * 1.4)
      const c = mixRgb(pal.stemAt(0.25 + t * 0.65), pal.base, smooth(0.25, 0.85, band) * 0.55)
      m.root(sp.pts[j], fs[j].y, false).bind(t * flexTop, phase).flex(0).skin(0.32, 0.38)
      m.ink(ctx.mark(c, p, t), ctx.ground(p)).glow()
    },
  })
  if (bud) {
    // Unopened drumstick parasol bud.
    const budF = frame(sp.top, safeDir(add(sp.dir, mul(sailDir, 0.25)))), bR = capR * 0.34
    m.at(budF, bR).bind(flexTop, phase)
    surface(m, ctx.k(22, 10), ctx.k(14, 7), (u, v) => {
      const a = u * TAU, b = v * Math.PI, r = Math.sin(b) * (0.72 + 0.14 * Math.sin(v * Math.PI))
      return [Math.cos(a) * r, (1 - Math.cos(b)) * 1.15 - 0.2, Math.sin(a) * r]
    }, { loop: true, paint: (u, v, p) => { const band = Math.sin(v * 20 + seed); m.bind(flexTop, phase).flex(0.1, v, phase).skin(0.42, 0.28).ink(mixRgb(pal.backAt(0.18 + v * 0.4), pal.rim, smooth(0.3, 0.9, -band) * 0.55), 0.6 + 0.4 * v).glow(pal.glow, (1 - smooth(0, 0.25, v)) * 0.45 * ctx.lit) } })
    m.at(); return
  }
  // Loose movable ruffled annulus ring encircling the slender stem.
  const rj = Math.min(N - 1, Math.max(2, Math.round(ringAt * N))), rF = fs[rj], ringFlex = ringAt * flexTop
  const ringR0 = stemR * 1.38, ringR1 = stemR * 3.1
  m.at(frame(rF.o, safeDir(add(rF.y, mul(sailDir, 0.22)))), 1).bind(ringFlex, phase)
  surface(m, ctx.k(28, 12), 7, (u, v) => {
    const a = u * TAU, w = Math.sin(v * Math.PI), rr = mix(ringR0, ringR1, w) * (1 + 0.14 * Math.sin(a * 7 + seed))
    const y = (v - 0.5) * stemR * 1.65 + Math.sin(a * 5 + seed) * stemR * 0.45 * w
    return [Math.cos(a) * rr, y, Math.sin(a) * rr]
  }, {
    loop: true, thin: true,
    paint: (u, v) => {
      const w = Math.max(0, Math.sin(v * Math.PI))
      m.bind(ringFlex, phase).flex(ringR1 * 0.28, w, u).skin(0.65, 0.35).ink(mixRgb(pal.discAt(0.55), pal.rim, w * 0.7), 0.72 + 0.28 * w).glow(pal.glow, Math.pow(w, 2.2) * 0.55 * ctx.lit)
    },
  })
  // Wide tilted parasol cap with dark central umbo and crisp underside gills.
  const capUp = safeDir(add([0, 1, 0], mul(sailDir, 0.46))), capF = frame(mad(sp.top, sp.dir, -capR * 0.04), capUp)
  const capH = capR * 0.36, ribs = rng.int(26, 40), nu = ctx.k(hero ? 52 : 30, 16)
  const A = ctx.k(7, 4), B = 4, C = ctx.k(hero ? 14 : 9, 6), prof = []
  for (let i = 0; i < A; i++) { const s = i / A; prof.push({ r: mix(stemR * 0.9, capR, s), y: mix(capH * 0.18, 0, s) - capH * 0.08 * Math.sin(Math.PI * s), zone: 0, s }) }
  for (let i = 0; i <= B; i++) { const w = i / B, ang = -Math.PI * 0.5 + w * Math.PI; prof.push({ r: capR + Math.cos(ang) * capR * 0.028, y: capR * 0.028 + Math.sin(ang) * capR * 0.028, zone: 1, s: w }) }
  for (let i = 1; i <= C; i++) {
    const s = i / C, r = capR * (1 - s), umbo = 0.42 * Math.exp(-Math.pow((1 - s) * 4.4, 2))
    const dome = 0.62 * Math.pow(Math.sin(s * Math.PI * 0.5), 0.82)
    prof.push({ r, y: capR * 0.056 * (1 - s) + capH * (dome + umbo), zone: 2, s })
  }
  m.at(capF, 1).bind(flexTop, phase)
  surface(m, nu, prof.length - 1, (u, v) => {
    const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU
    const gill = q.zone === 0 ? Math.sin(a * ribs) * capR * 0.018 * Math.sin(Math.PI * q.s) : 0
    const fl = q.zone === 2 ? Math.sin(a * 7 + seed) * capR * 0.018 * (1 - q.s) : Math.sin(a * 7 + seed) * capR * 0.018 * q.s
    return [Math.cos(a) * Math.max(0, q.r), q.y - gill + fl, Math.sin(a) * Math.max(0, q.r)]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, gill = 0.5 + 0.5 * Math.sin(a * ribs)
      m.bind(flexTop, phase).flex(capR * 0.2 * (q.zone === 2 ? 1 - q.s : q.s), 1, phase) // still where the stalk holds it, swinging towards its rim
      if (q.zone === 0) {
        m.skin(0.8, 0.35).ink(pal.discAt(0.45 + q.s * 0.45), 0.52 + 0.48 * gill)
        m.glow(pal.glow, (0.28 + 0.48 * gill * smooth(0.15, 0.9, q.s)) * ctx.lit)
      } else if (q.zone === 1) {
        m.skin(0.7, 0.4).ink(pal.rim, 0.92).glow(pal.glow2, 0.62 * ctx.lit)
      } else {
        const umbo = smooth(0.72, 0.95, q.s)
        const patch = smooth(0.12, 0.45, Math.sin((1 - q.s) * 20 + Math.sin(a * 6 + seed)))
        const pale = mixRgb(pal.discAt(0.75), pal.thread, 0.42), dark = pal.backAt(0.16)
        const c = mixRgb(pale, dark, clamp(umbo + patch * 0.42 * (1 - umbo)))
        m.skin(0.48, 0.22).ink(ctx.mark(c, m.world(p), 1 - q.s), 0.72 + 0.28 * q.s).glow()
      }
    },
  })
  // Concentric rings of raised 3D peeling scales across the parasol top.
  const nScales = ctx.count(hero ? scaleCount : Math.round(scaleCount * 0.5))
  for (let i = 0; i < nScales; i++) {
    const q = mix(0.24, 0.88, (i + 0.5) / nScales), a = i * GOLDEN + rng.range(-0.15, 0.15)
    const r0 = capR * q, sDom = 1 - q, y0 = capR * 0.056 * q + capH * (0.62 * Math.pow(Math.sin(sDom * Math.PI * 0.5), 0.82) + 0.42 * Math.exp(-Math.pow(q * 4.4, 2))) + Math.sin(a * 7 + seed) * capR * 0.018 * q
    const scW = capR * mix(0.13, 0.065, q), scL = scW * 1.15
    const out = [Math.cos(a), -0.22, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], upN = safeDir(cross(side, out))
    surface(m, 3, 3, (su, sv) => {
      const x = (su - 0.5) * 2, w = scW * Math.sin(Math.PI * Math.min(1, 0.18 + sv * 0.82))
      const lift = Math.pow(sv, 1.9) * scL * 0.34
      return add([Math.cos(a) * r0, y0 + capR * 0.006, Math.sin(a) * r0], add(mul(side, x * w * 0.5), add(mul(out, sv * scL), mul(upN, lift))))
    }, {
      thin: true,
      paint: (su, sv) => m.bind(flexTop, phase).flex(capR * 0.2, q, a / TAU).skin(0.35, 0.18).ink(mixRgb(pal.backAt(0.14), pal.rim, sv * 0.45), 0.65 + 0.35 * sv).glow(),
    })
  }
  // Openwork diamond-mesh lace skirt hanging below the parasol.
  const dropMax = Math.min(stemH * 0.72, H * laceLen), strands = Math.max(6, Math.round(laceStrands * (hero ? 1 : 0.7)))
  const laceSteps = ctx.k(14, 7), laceR0 = capR * 0.46, laceR1 = capR * 0.84, tw = 0.62
  const downDir = safeDir(add([0, -1, 0], mul(capUp, -0.35))), laceF = frame(mad(capF.o, capUp, -capH * 0.05), downDir)
  m.at(laceF, 1).bind(flexTop, phase)
  for (const dirSgn of [-1, 1]) {
    for (let i = 0; i < strands; i++) {
      const a0 = i / strands * TAU, pts = []
      for (let j = 0; j <= laceSteps; j++) {
        const t = j / laceSteps, a = a0 + dirSgn * t * tw * TAU
        const rr = mix(laceR0, laceR1, Math.pow(t, 0.72)) * (1 + 0.07 * Math.sin(a * strands * 0.5) * t)
        const p = [Math.cos(a) * rr, t * dropMax, Math.sin(a) * rr], wp = m.world(p)
        pts.push(wp[1] < H * 0.03 ? [p[0], Math.max(0.01, p[1] - (H * 0.03 - wp[1])), p[2]] : p)
      }
      tube(m, safePath(pts), {
        keepRoot: true, sides: 4, cap: 'none',
        radius: t => capR * 0.012 * (1.25 - t * 0.45) * (1 + 0.22 * Math.sin(t * 28)),
        paint: t => m.bind(flexTop, phase).flex(dropMax * 0.34, t, (a0 + dirSgn * t * tw * TAU) / TAU).skin(0.85, 0.55).ink(pal.threadAt(0.35 + t * 0.65), 0.72 + 0.28 * t).glow(pal.glow, (0.28 + t * 0.52) * ctx.lit),
      })
      if (dirSgn === 1) {
        const hemP = pts[pts.length - 1]
        turned(m, hemP, [0, 1, 0], capR * 0.024, PROFILES.drop, { sides: 5, paint: v => m.bind(flexTop, phase).flex(dropMax * 0.36, 1, (a0 + tw * TAU) / TAU).skin(0.85, 0.95).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * ctx.lit) })
      }
    }
  }
  // Delicate short ruffled translucent inner veil under the rim.
  surface(m, ctx.k(32, 14), 5, (u, v) => {
    const a = u * TAU, rr = mix(laceR0 * 0.82, laceR0 * 1.18, v) * (1 + 0.09 * Math.sin(a * strands + seed) * v)
    return [Math.cos(a) * rr, v * dropMax * 0.28, Math.sin(a) * rr]
  }, {
    loop: true, thin: true,
    paint: (u, v) => m.bind(flexTop, phase).flex(dropMax * 0.22, v, u).skin(0.92, 0.5).ink(pal.threadAt(0.4 + v * 0.6), 0.78 + 0.22 * v).glow(pal.glow, Math.pow(v, 1.8) * 0.55 * ctx.lit),
  })
  m.at()
}

/**
 * Starfall (devil's fingers / earthstar) at three stages:
 * stage 0: intact swollen egg with a bright glowing split seam
 * stage 1: torn volva cup with arched beaded arms still curving together into a cage
 * stage 2: fully unfurled star of long grooved arched arms studded with lit beads
 */
export function starfallEgg(ctx, m, base, R, { stage = 2, nArms = 6, armLen = 3.2, spread = 0.8, seed = 1, phase = 0 } = {}) {
  const { rng, pal, height: H } = ctx, o = seed * 15.7, f0 = frame(base, [0, 1, 0])
  if (stage === 0) {
    // Intact egg with a carved, branching, pulsing glowing split seam.
    const seams = rng.int(3, 5), nu = ctx.k(36, 16), nv = ctx.k(22, 10)
    const seamAt = (a, v) => {
      const top = smooth(0.42, 0.98, v), jag = Math.sin(v * 22 + o) * 0.14 + Math.cos(v * 37 - o) * 0.06
      const lines = Math.pow(Math.max(0, Math.cos((a + jag) * seams)), 18) * smooth(0.32, 0.65, v)
      return clamp(Math.max(lines, smooth(0.88, 1, v) * 0.95) * top)
    }
    m.at(f0, R).bind(0.06, phase)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, b = v * Math.PI, sm = seamAt(a, v)
      const egg = (0.86 + 0.18 * Math.sin(b * 0.85)) * (1 - 0.08 * Math.pow(v, 2))
      const r = Math.sin(b) * egg * (1 - 0.11 * sm + 0.025 * fbm(Math.cos(a) * 3 + o, v * 3, Math.sin(a) * 3, 2))
      const y = (1 - Math.cos(b)) * 1.05 * (1 - 0.05 * sm)
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const a = u * TAU, sm = seamAt(a, v), vein = Math.pow(Math.abs(Math.sin(a * seams * 2 + Math.sin(v * 9 + o) * 0.6)), 14) * smooth(0.1, 0.85, v)
        const shell = mixRgb(pal.backAt(clamp(0.45 + v * 0.42)), pal.rim, 0.35 + vein * 0.25)
        const col = mixRgb(shell, pal.throat, sm * 0.92)
        m.bind(0.06, phase).flex(0.03, v, phase).skin(0.32 + sm * 0.5, 0.38 + sm * 0.5)
        m.ink(ctx.mark(col, m.world(p), v), 0.58 + 0.42 * v)
        m.glow(sm > 0.35 ? pal.glow2 : pal.glow, clamp(sm * 0.98 + vein * 0.28) * ctx.lit)
      },
    })
    m.at(); return
  }
  // Torn ragged leathery volva cup at the foot of stages 1 & 2.
  const lobes = Math.max(4, Math.min(7, nArms)), nuV = ctx.k(36, 16), nvV = ctx.k(12, 6)
  m.at(f0, R).bind(0.06, phase)
  surface(m, nuV, nvV, (u, v) => {
    const a = u * TAU, tear = Math.sin(a * lobes + o) * 0.5 + 0.5
    const peel = Math.pow(smooth(0.35, 1, v), 1.5) * (0.45 + 0.55 * tear) * (stage === 2 ? 1.15 : 0.65)
    const r = (0.28 + 0.72 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.55)) * (1 + peel * 0.68)
    const y = v * 1.18 * (0.72 + 0.28 * tear) - peel * 0.38
    return [Math.cos(a) * r, Math.max(-0.02, y), Math.sin(a) * r] // its torn foot in the soil, not just above it
  }, {
    loop: true, thin: true,
    paint: (u, v, p) => {
      const c = mixRgb(pal.stemAt(0.2 + v * 0.55), pal.rim, smooth(0.65, 1, v) * 0.45)
      m.bind(0.06, phase).flex(0.05, v, phase).skin(0.38, 0.55).ink(ctx.mark(c, m.world(p), v), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.75, 1, v) * 0.3 * ctx.lit)
    },
  })
  // Glistening wet gelatinous spore heart deep inside the torn volva cup.
  turned(m, [0, -0.02, 0], [0, 1, 0], 0.42, PROFILES.ball, { sides: ctx.sides(10), paint: v => m.bind(0.06, phase).flex(0.03, v, phase).skin(0.7, 0.98, 0.2).ink(pal.throat).glow(pal.glow, (0.35 + 0.55 * v) * ctx.lit) })
  m.at()
  // Long grooved arching arms studded with lit spore beads.
  const L = R * armLen, armW = R * mix(0.24, 0.16, clamp((nArms - 4) / 4)), steps = ctx.k(20, 9), a0 = rng.range(0, TAU)
  for (let i = 0; i < nArms; i++) {
    const a = a0 + i / nArms * TAU + rng.range(-0.14, 0.14), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    const p0 = add(base, [Math.cos(a) * R * 0.26, R * 0.35, Math.sin(a) * R * 0.26]), pts = [], armPh = ((i / nArms) + phase) % 1
    let p = p0, d = safeDir(add([0, 1, 0], mul(out, stage === 1 ? 0.42 : 0.35 + spread * 0.25)))
    const curlTotal = stage === 1 ? -1.45 : mix(1.35, 2.35, spread) * rng.range(0.88, 1.12)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      pts.push([p[0], Math.max(H * 0.025, p[1]), p[2]])
      const bendRate = stage === 1
        ? (t < 0.45 ? 1.5 : -2.6) / steps // arches out then curves back in like a lantern cage
        : (curlTotal * (0.45 + t * 1.1) - (t > 0.78 ? 1.8 * (t - 0.78) * 4 : 0)) / steps // sweeps high then arches out & flips tip up
      d = safeDir(rotate(d, side, -bendRate))
      d = safeDir(add(d, mul(side, Math.sin(t * 5 + o + i) * 0.08)))
      p = mad(p, d, L / steps)
    }
    const clean = safePath(pts), N = clean.length - 1
    // Build explicit frames whose +x always faces the inner/upper face of the arch.
    let totalL = 0; const acc = [0]
    for (let j = 1; j <= N; j++) acc.push(totalL += dist(clean[j], clean[j - 1]))
    const armFs = clean.map((pt, j) => {
      const y = safeDir(sub(clean[Math.min(N, j + 1)], clean[Math.max(0, j - 1)]))
      const x = safeDir(cross(side, y)), z = safeDir(cross(x, y))
      return { o: pt, x, y, z, t: totalL > 1e-6 ? acc[j] / totalL : 0 }
    })
    m.at().root(p0, out, true); m.held = true
    tube(m, armFs, {
      keepRoot: true, sides: ctx.sides(10), cap: 'point', flat: 0.72,
      radius: t => armW * (1.15 - 0.82 * Math.pow(t, 0.78)) * (1 + 0.09 * Math.sin(t * 28 + i)),
      section: (ang, t) => 1 - 0.26 * Math.pow(Math.max(0, Math.cos(ang)), 4) * Math.sin(Math.PI * t), // inner longitudinal furrow
      paint: (t, ang, pt) => {
        const inner = smooth(-0.2, 0.65, Math.cos(ang))
        const col = mixRgb(pal.backAt(0.18 + t * 0.65), pal.discAt(0.25 + t * 0.7), inner * 0.85)
        m.bind(0.08, phase).flex(L * 0.24, t, armPh).skin(0.55 + inner * 0.25, 0.55 + inner * 0.35)
        m.ink(ctx.mark(col, pt, t), 0.55 + 0.45 * t).glow(pal.glow, (inner * 0.38 + Math.pow(t, 3) * 0.45) * ctx.lit)
      },
    })
    // Two staggered rows of glistening lit beads studding the inner face of every arm.
    const nBeads = ctx.count(stage === 1 ? 10 : 16)
    for (let k = 0; k < nBeads; k++) {
      const t = mix(0.14, 0.94, k / Math.max(1, nBeads - 1)), j = Math.min(N, Math.round(t * N)), f = armFs[j]
      const rA = armW * (1.15 - 0.82 * Math.pow(t, 0.78)), sgn = k % 2 ? 1 : -1
      const inDir = safeDir(add(mul(f.x, 0.84), mul(f.z, sgn * 0.46)))
      const bp = mad(f.o, inDir, rA * 0.42), bSz = armW * mix(0.46, 0.22, t) * rng.range(0.82, 1.2) // inside the furrowed, flattened face, so each bead grows out of it
      turned(m, bp, inDir, bSz, PROFILES.bead, {
        sides: ctx.sides(7),
        paint: v => m.bind(0.08, phase).flex(L * 0.24, t, armPh).skin(0.82, 0.98, 0.25).ink(pal.nubAt(0.35 + v * 0.65), 0.6 + 0.4 * v).glow(k % 3 === 0 ? pal.glow : pal.glow2, (0.45 + 0.55 * v) * ctx.lit),
      })
    }
    // Gleaming tip drop at the slender arm end.
    turned(m, clean[N], armFs[N].y, armW * 0.22, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.bind(0.08, phase).flex(L * 0.24, 1, armPh).skin(0.85, 1).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
    m.held = false
  }
  m.at()
}
