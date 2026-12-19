// Anatomy of team ancient: shields, antlers, diamond bark, spore cones, liverwort parasols, quilted pads, forked whorls, carpet flora, ruin hosts and resurrection rosettes.
import { add, clamp, cross, curve, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, smax, smin } from '../core/implicit.js'
import { STEMS } from './stems.js'
import { ORGANS } from './organs.js'

const cMix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const cMul = (c, k) => [c[0] * k, c[1] * k, c[2] * k]

/** Project a point onto an implicit surface f(x, y, z) = 0; returns { p, n } with unit normal. */
export function sdfPull(f, R) {
  const e = Math.max(1e-4, R * 0.012)
  const grad = p => {
    const g = [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]
    return len(g) > 1e-8 ? norm(g) : [0, 1, 0]
  }
  return p => {
    let q = p, n = [0, 1, 0]
    for (let i = 0; i < 5; i++) {
      n = grad(q)
      const d = clamp(f(q[0], q[1], q[2]), -R * 0.6, R * 0.6)
      q = mad(q, n, -d * 0.85)
    }
    return { p: q, n: grad(q) }
  }
}

/** Render a stone or deadwood host cleanly clipped at y = 0 (or floating when cut = false). */
export function renderHost(ctx, m, S, { cell, o = 0, wood = false, cut = true, strata = 0 } = {}) {
  const { pal, height: H } = ctx, dull = ctx.once('hostTint', r => r.range(0.35, 0.85))
  implicit(m.at(), {
    min: S.min, max: S.max, cell,
    near: (x, y, z, R) => {
      const d0 = cut ? Math.max(S.f(x, y, z), -y) : S.f(x, y, z)
      return d0 < R * 1.9 ? (X, Y, Z) => cut ? Math.max(S.f(X, Y, Z), -Y) : S.f(X, Y, Z) : null
    },
    write(x, y, z, nx, ny) {
      const n = wood ? fbm(x / H * 14 + o, y / H * 3.5, z / H * 14, 3) : fbm(x / H * 7 + o, y / H * (7 + strata * 12), z / H * 7, 4)
      const band = strata ? Math.sin(y / H * 26 + n * 4) * 0.04 * strata : 0
      const k = clamp(0.11 + 0.12 * (n + 0.5) + 0.045 * ny + band, 0.04, 0.34)
      const raw = wood ? [k * 1.15, k * 0.92, k * 0.74] : [k * 1.05, k * 1.01, k * 0.94]
      const c = raw.map((v, i) => mix(v, pal.base[i] * 0.85 + k * 0.35, 0.24 * dull))
      const ao = (0.5 + 0.5 * smooth(-0.8, 0.6, ny)) * (cut ? ctx.ground([x, y, z]) : 1)
      m.root([x, y, z], [0, 1, 0], false).bind(0, 0).flex(0).glow().skin(0.03, wood ? 0.14 : 0.18).ink(c, ao)
    },
  })
  m.at()
}

// ============================================================================
// HORNFERN: dead snag / floating stone hosts, clasping shields, forked antlers
// ============================================================================

/** Hosts for staghorn ferns: weathered snag, tall pillar trunk, craggy floating stone shard, or sweeping branch arch. */
export function hornHost(H, rng, kind) {
  const o = rng.range(0, 80), sgn = rng.sign()
  if (kind === 'float') {
    // Craggy, stratified, spire-like floating sky-stone (never a round potato lump!) with shields wrapping its waist.
    const cy = H * 0.65, R = H * rng.range(0.135, 0.165)
    const sx = rng.range(0.72, 0.92), sy = rng.range(1.24, 1.48), sz = rng.range(0.64, 0.84)
    const f = (x, y, z) => {
      const dy = (y - cy) / (R * sy)
      const taper = dy < 0 ? 1 - 0.36 * clamp(-dy) : 1 - 0.24 * clamp(dy)
      const q = (Math.hypot(x / (sx * taper), (y - cy) / sy, z / (sz * taper)) - R) * 0.72
      const strata = Math.sin((y - cy) / R * 7.8 + o) * R * 0.045
      const facet = fbm(x / R * 2.8 + o, y / R * 2.4, z / R * 2.8, 4) * R * 0.16
      return q + strata + facet
    }
    const pull = sdfPull(f, R), a0 = rng.range(-0.5, 0.5)
    const front = norm([Math.cos(a0), 0, Math.sin(a0)]), back = [-front[0], 0, -front[2]]
    const waistY = cy - R * 0.14, hostR = R * Math.max(sx, sz) * 0.88
    return {
      f, pull, floating: true, wood: false, cut: false, R,
      min: [-R * sx * 1.45, Math.max(0.05 * H, cy - R * sy * 1.45), -R * sz * 1.45],
      max: [R * sx * 1.45, cy + R * sy * 1.45, R * sz * 1.45],
      seats: [
        { center: [0, waistY, 0], axis: [0, 1, 0], front, hostR, p: pull(mad([0, waistY, 0], front, hostR * 1.2)).p, d: front, r: H * 0.205 },
        { center: [0, cy + R * 0.1, 0], axis: [0, 1, 0], front: back, hostR: hostR * 0.9, p: pull(mad([0, cy + R * 0.1, 0], back, hostR * 1.2)).p, d: back, r: H * 0.14 },
      ],
      center: [0, cy, 0],
    }
  }
  if (kind === 'arch') {
    const pts = curve([
      [sgn * -H * 0.26, 0, 0],
      [sgn * -H * 0.2, H * 0.38, H * 0.03],
      [0, H * 0.68, -H * 0.02],
      [sgn * H * 0.28, H * 0.84, H * 0.04],
      [sgn * H * 0.44, H * 0.8, H * 0.02],
    ], 10)
    const r0 = H * 0.072, segs = []
    for (let i = 1; i < pts.length; i++) {
      segs.push({
        a: pts[i - 1], b: pts[i], d: sub(pts[i], pts[i - 1]),
        r0: mix(r0 * 1.35, r0 * 0.44, (i - 1) / (pts.length - 1)),
        r1: mix(r0 * 1.35, r0 * 0.44, i / (pts.length - 1)),
      })
    }
    const f = (x, y, z) => {
      let d = 1e3
      for (const s of segs) {
        const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2], l2 = dot(s.d, s.d) || 1e-6
        const t = clamp((px * s.d[0] + py * s.d[1] + pz * s.d[2]) / l2)
        const e = Math.hypot(px - s.d[0] * t, py - s.d[1] * t, pz - s.d[2] * t) - mix(s.r0, s.r1, t)
        d = d > 900 ? e : smin(d, e, r0 * 0.45)
      }
      return d + fbm(x / H * 10 + o, y / H * 5, z / H * 10, 3) * H * 0.015
    }
    const pull = sdfPull(f, H * 0.12), elbow = pts[6], front = norm([sgn * 0.22, 0, 0.97])
    const hostR = r0 * 0.88
    return {
      f, pull, floating: false, wood: true, cut: true, R: r0 * 2.1,
      min: [-H * 0.56, 0, -H * 0.22], max: [H * 0.56, H * 0.98, H * 0.22],
      seats: [{ center: elbow, axis: [0, 1, 0], front, hostR, p: pull(mad(elbow, front, hostR * 1.3)).p, d: front, r: H * 0.19 }],
      center: elbow,
    }
  }
  // 'snag' or 'pillar': weathered trunk rising cleanly ABOVE the fern collar, with flared roots and an asymmetric broken stub.
  const tall = kind === 'pillar' ? 0.96 : 0.94, R = H * (kind === 'pillar' ? 0.088 : 0.078), lean = rng.range(-0.12, 0.12)
  const stubY = H * 0.72, stubDir = norm([sgn * 0.75, 0.55, rng.range(-0.35, 0.35)]), stubL = H * 0.2
  const cxAt = t => lean * H * t * t + Math.sin(t * 4.5 + o) * H * 0.026
  const czAt = t => Math.cos(t * 3.8 + o) * H * 0.022
  const radAt = t => R * (1.1 - t * 0.44 + 0.88 * Math.exp(-t * 14))
  const stubO = [cxAt(0.72), stubY, czAt(0.72)]
  const f = (x, y, z) => {
    const t = clamp(y / H), cx = cxAt(t), cz = czAt(t)
    const a = Math.atan2(z - cz, x - cx), rad = radAt(t) * (1 + 0.1 * Math.sin(a * 7 + t * 4))
    const top = H * (tall + 0.04 * Math.sin(a * 3 + o))
    let d = smax(Math.hypot(x - cx, z - cz) - rad, y - top, H * 0.02)
    if (kind === 'snag') {
      const px = x - stubO[0], py = y - stubO[1], pz = z - stubO[2]
      const u = clamp((px * stubDir[0] + py * stubDir[1] + pz * stubDir[2]) / stubL)
      const sb = Math.hypot(px - stubDir[0] * u * stubL, py - stubDir[1] * u * stubL, pz - stubDir[2] * u * stubL) - R * mix(0.55, 0.22, u)
      d = smin(d, sb, R * 0.35)
    }
    return d + fbm(x / H * 9 + o, y / H * 4, z / H * 9, 3) * H * 0.016
  }
  const pull = sdfPull(f, R * 1.4), a0 = rng.range(-0.6, 0.6)
  const mk = (yFrac, ang, sc) => {
    const c = [cxAt(yFrac), H * yFrac, czAt(yFrac)], front = [Math.cos(ang), 0, Math.sin(ang)], hostR = radAt(yFrac) * 1.04
    const q = pull(mad(c, front, hostR * 1.35))
    return { center: c, axis: [0, 1, 0], front, hostR, p: q.p, d: front, r: H * sc }
  }
  const seats = kind === 'pillar' ? [mk(0.66, a0, 0.185), mk(0.39, a0 + 2.45, 0.145)] : [mk(0.56, a0, 0.215)]
  return { f, pull, floating: false, wood: true, cut: true, R, min: [-H * 0.38, 0, -H * 0.34], max: [H * 0.38, H * 1.02, H * 0.34], seats, center: [0, H * 0.56, 0] }
}

/**
 * Clasping staghorn shield frond: broad, deeply lobed, strongly ribbed & veined shingle frond
 * wrapping cleanly around a trunk or floating stone of radius `wrapR`, with proud scalloped upper crown.
 */
export function shieldFrond(ctx, m, f, R, { age = 0.5, lobes = 5, wrapR = R * 0.65, phase = 0, heroVeins = false } = {}) {
  const { pal } = ctx, nL = Math.max(3, Math.round(lobes)), freq = nL * 1.8, asym = Math.sin(phase * 19.3) * 0.35
  const effR = Math.max(R * 0.32, wrapR)

  const pointAt = (u, v) => {
    const s = (u - 0.5) * 2, ang = s * Math.PI * 0.78
    const topMask = smooth(-0.18, 0.52, Math.cos(ang))
    const pWave = Math.cos(ang * freq + asym)
    const sWave = Math.cos(ang * freq * 2 + asym * 2)
    const lobeProf = 0.14 + 0.44 * ((0.5 + 0.5 * pWave) ** 1.3)
    const secScallop = 0.045 * Math.cos(ang * freq * 3 + asym * 2)
    const rEdge = (0.72 + 0.28 * Math.cos(ang * 0.65)) * (1 + topMask * (lobeProf + secScallop))
    const rad = R * mix(0.06, rEdge, v ** 0.92)
    const arcX = Math.sin(ang) * rad
    const yLocal = Math.cos(ang) * rad * 0.96 + 0.12 * R * v
    // Cylindrical wrap matching the host trunk/stone radius so overlapping shingles hug cleanly without clipping.
    const phi = clamp(arcX / effR, -1.68, 1.68)
    const nxC = Math.sin(phi), nzC = Math.cos(phi)
    const cx = effR * nxC, czWrap = effR * (nzC - 1)
    const crownFlare = R * 0.28 * topMask * (smooth(0.38, 1, v) ** 1.35)
    const lowHug = -R * 0.035 * smooth(-0.2, -0.75, Math.cos(ang)) * v
    // Bold sculpted 3D primary + forked secondary radial ribs!
    const rib1 = Math.max(0, pWave) ** 2 * Math.sin(Math.PI * clamp(v * 0.96))
    const rib2 = Math.max(0, sWave) ** 2 * smooth(0.32, 0.84, v) * (1 - smooth(0.92, 1, v))
    const ruff = Math.sin(ang * freq * 3 + asym * 2) * 0.018 * smooth(0.68, 1, v)
    const lift = crownFlare + lowHug + R * (0.048 * rib1 + 0.024 * rib2 + ruff)
    return [cx + nxC * lift, yLocal, czWrap + nzC * lift]
  }

  m.at(f, 1).bind(0, 0) // it sits on a rooted host: whatever grows from it beats and sways with the host
  surface(m, ctx.k(48, 22), ctx.k(20, 9), pointAt, {
    thin: true,
    paint: (u, v, p) => {
      const s = (u - 0.5) * 2, ang = s * Math.PI * 0.78, rim = smooth(0.84, 1, v)
      const topMask = smooth(-0.18, 0.52, Math.cos(ang))
      const pWave = Math.cos(ang * freq + asym)
      const sWave = Math.cos(ang * freq * 2 + asym * 2)
      const vein1 = Math.max(0, pWave) ** 14 * smooth(0.04, 0.36, v)
      const vein2 = Math.max(0, sWave) ** 14 * smooth(0.32, 0.72, v)
      const [f1, f2] = cells(p[0] / R * 7.2 + phase * 11, p[1] / R * 7.2, p[2] / R * 7.2)
      const retic = smooth(0.14, 0.02, f2 - f1) * smooth(0.18, 0.85, v) * 0.42
      const valley = 0.72 + 0.28 * (0.5 + 0.5 * pWave)
      const oldCol = cMix(pal.stemAt(clamp(0.18 + v * 0.48)), pal.backAt(clamp(0.22 + v * 0.48)), 0.45)
      const freshCol = pal.leafAt(clamp(0.14 + v * 0.68 - age * 0.2))
      const base = age > 0.58 ? oldCol : cMix(freshCol, oldCol, smooth(0.35, 0.62, age))
      const col = cMix(cMul(base, valley), pal.rim, clamp(rim * 0.58 + vein1 * 0.52 + vein2 * 0.34 + retic * 0.22))
      const lit = (vein1 * 0.58 + vein2 * 0.42 + retic * 0.28 + rim * topMask * 0.55) * (1 - age * 0.52)
      const ao = clamp((0.46 + 0.54 * smooth(0, 0.55, v)) * (0.74 + 0.26 * valley), 0.28, 1)
      // Pressed to its host, a shield is pinned where it lies (a stem rooted at each point): only its rim flutters, it never beats off the bark.
      m.root(p, [0, 1, 0], false).flex(R * 0.035, v, phase).skin(age > 0.58 ? 0.32 : 0.74, 0.24, age > 0.58 ? 0 : 0.04)
        .ink(ctx.mark(col, m.world(p), v), ao).glow(pal.glow, clamp(lit) * ctx.lit)
    },
  })

  // Physical 3D raised branching veins on younger front shields so ribs catch grazing light & glow crisply!
  if (heroVeins && ctx.detail > 0.35 && age < 0.68) {
    const vSteps = 7
    for (let k = -nL; k <= nL; k++) {
      const ang = (k * TAU - asym) / freq
      if (Math.abs(ang) > 1.88) continue
      const u = ang / (Math.PI * 0.78) * 0.5 + 0.5
      if (u < 0.06 || u > 0.94) continue
      const pts = []
      for (let j = 0; j <= vSteps; j++) {
        const vv = mix(0.08, 0.88, j / vSteps), pt = pointAt(u, vv)
        const nOut = norm([pt[0], 0, pt[2] + effR])
        pts.push([pt[0] + nOut[0] * R * 0.009, pt[1], pt[2] + nOut[2] * R * 0.009])
      }
      tube(m, pts, {
        keepRoot: true, sides: 4, cap: 'point',
        radius: t => R * mix(0.015, 0.003, t ** 0.85),
        paint: (t, a, p) => m.root(p, [0, 1, 0], false).flex(R * 0.035, mix(0.08, 0.88, t), phase).skin(0.68, 0.32)
          .ink(pal.rim, 0.75 + 0.25 * t).glow(pal.glow, (0.42 + 0.45 * t) * (1 - age * 0.45) * ctx.lit),
      })
      // Fork two slender secondary veinlets off mid-rib out toward adjacent sub-lobes.
      for (const sg of [-1, 1]) {
        const subPts = []
        for (let j = 0; j <= 4; j++) {
          const tt = j / 4, vv = mix(0.42, 0.86, tt), uu = clamp(u + sg * tt * (0.28 / nL), 0.05, 0.95)
          const pt = pointAt(uu, vv), nOut = norm([pt[0], 0, pt[2] + effR])
          subPts.push([pt[0] + nOut[0] * R * 0.007, pt[1], pt[2] + nOut[2] * R * 0.007])
        }
        tube(m, subPts, {
          keepRoot: true, sides: 3, cap: 'point',
          radius: t => R * mix(0.0085, 0.0022, t),
          paint: t => m.flex(R * 0.035, mix(0.42, 0.86, t), phase).skin(0.72, 0.3)
            .ink(pal.rim, 0.8).glow(pal.glow, (0.38 + 0.42 * t) * (1 - age * 0.45) * ctx.lit),
        })
      }
    }
  }
  m.at()
}

/**
 * Fleshy felted staghorn antler frond pouring out below and around the shield collar:
 * broad palmate-webbed forks (2-3 dichotomous tiers), sculpted mid-ribs, velvety matte felt and luminous lit edges.
 */
export function antlerFrond(ctx, m, rootP, dir, sideHint, L, W, { depth = 3, droop = 0.7, spread = 0.55, phase = 0, curl = 0.4, felt = 1 } = {}) {
  const { rng, pal, height: H } = ctx
  const drawBlade = (p0, d0, side0, lenSeg, w0, w1, along0, along1, level) => {
    const N = ctx.k(level === 0 ? 12 : level === 1 ? 9 : 7, 5), nu = ctx.k(10, 5), pts = []
    let p = p0, d = norm(d0), side = norm(sub(side0, mul(d, dot(side0, d))))
    if (len(side) < 1e-5) side = perp(d)
    const twist = rng.range(-0.38, 0.38) * (level + 1) * 0.42
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const s = norm(rotate(side, d, twist * t)), up = cross(s, d)
      pts.push({ p, d, s, up, t })
      p = mad(p, d, lenSeg / N)
      if (p[1] < H * 0.045) { p = [p[0], H * 0.045, p[2]]; d = norm([d[0], Math.max(0.18, d[1]), d[2]]) }
      const pullDown = droop * (0.42 + t * 0.85) + (level ? 0.22 : 0)
      const tipCurl = level >= depth - 1 ? curl * 0.48 * t : curl * 0.22 * t
      d = norm(add(steer(d, norm([d[0] * 0.55, -1, d[2] * 0.55]), pullDown / N * 1.45), add(mul(up, tipCurl / N), mul(rng.dir(), 0.05 / N))))
      side = norm(sub(side, mul(d, dot(side, d))))
      if (len(side) < 1e-5) side = perp(d)
    }
    const isTip = level >= depth
    m.at().root(rootP, [0, 1, 0], true); m.held = true
    surface(m, nu, N, (u, v) => {
      const q = pts[Math.round(v * N)], x = (u - 0.5) * 2, ax = Math.abs(x)
      // Broad webbed palmate flare leading smoothly into every dichotomous Y-fork!
      const flare = !isTip ? (smooth(0.52, 1, v) ** 1.25) * 0.62 : 0
      const taper = isTip ? Math.sqrt(Math.max(0.003, 1 - (smooth(0.68, 1, v) ** 2.1))) : 1
      const w = mix(w0, w1, v) * (1 + flare) * taper
      const midKeel = Math.exp(-x * x * 18) * 0.16
      const subRib = Math.exp(-((ax - 0.52) ** 2) * 32) * 0.065
      const cup = (ax * ax * 0.22 - midKeel + subRib) * w
      const ruff = Math.sin(v * 13 + phase * 11) * 0.055 * w * ax * ax
      return add(q.p, add(mul(q.s, x * w), mul(q.up, cup + ruff)))
    }, {
      thin: true,
      paint: (u, v, p) => {
        const x = Math.abs((u - 0.5) * 2), al = mix(along0, along1, v)
        const edge = smooth(0.68, 1, x), mid = 1 - smooth(0, 0.16, x)
        const feltDust = 0.5 + 0.5 * fbm(p[0] / H * 18, p[1] / H * 18, p[2] / H * 18, 2)
        const sori = isTip ? smooth(0.52, 0.94, v) * (1 - x * 0.45) : (!isTip ? smooth(0.72, 0.98, v) * (1 - x) * 0.45 : 0)
        const base = pal.leafAt(clamp(0.14 + al * 0.68))
        // Silvery velvety stellate felt dusting + bright edge highlight + warm fertile sori patches.
        const felted = cMix(base, pal.rim, clamp(felt * 0.22 * feltDust + edge * 0.78 + mid * 0.24))
        const col = cMix(felted, pal.tip, sori * 0.42)
        const glowAmt = clamp(edge * 0.88 + mid * 0.26 + sori * 0.68) * ctx.lit
        m.bind(0.06, phase).flex(L * 0.28, al, phase).skin(0.78, 0.16, 0.12)
          .ink(ctx.mark(col, p, al), 0.54 + 0.46 * al).glow(sori > 0.48 ? pal.glow2 : pal.glow, glowAmt)
      },
    })

    // Fine luminous velvety edge-felt cilia haloing BOTH margins of every antler fork!
    if (felt > 0.2 && ctx.detail > 0.25) {
      const k = ctx.count(isTip ? 11 : 8)
      for (let i = 1; i < k; i++) {
        const v = i / k, q = pts[Math.min(N, Math.round(v * N))], al = mix(along0, along1, v)
        const w = mix(w0, w1, v) * (isTip ? Math.sqrt(Math.max(0.05, 1 - (smooth(0.68, 1, v) ** 2))) : 1 + (smooth(0.52, 1, v) ** 1.25) * 0.58)
        for (const sg of [-1, 1]) {
          const ep = add(q.p, add(mul(q.s, sg * w * 0.96), mul(q.up, w * 0.18)))
          const ed = norm(add(mul(q.s, sg * 0.88), add(mul(q.d, 0.44), mul(q.up, 0.2))))
          turned(m, ep, ed, w * 0.068 * (0.7 + felt * 0.45), [[0.75, 0], [0.48, 2.4], [0, 4.8]], {
            sides: 3,
            paint: t => m.bind(0.06, phase).flex(L * 0.28, al, phase).skin(0.88, 0.14, 0.12)
              .ink(pal.rim, 0.85).glow(pal.glow, (0.4 + t * 0.58) * ctx.lit),
          })
        }
      }
    }
    m.held = false

    if (!isTip) {
      const end = pts[N], splitA = mix(0.28, 0.56, spread) * rng.range(0.84, 1.16)
      const mainSide = rng.sign()
      for (let k = 0; k < 2; k++) {
        const sg = k === 0 ? -1 : 1, isLonger = sg === mainSide
        const ang = sg * splitA * (isLonger ? 0.9 : 1.12)
        const childD = norm(add(mul(end.d, Math.cos(ang)), add(mul(end.s, Math.sin(ang)), mul(end.up, rng.range(-0.1, 0.14)))))
        const startP = add(mad(end.p, end.d, -w1 * 0.14), mul(end.s, sg * w1 * 0.44))
        const nextL = lenSeg * (isLonger ? rng.range(0.74, 0.9) : rng.range(0.58, 0.76))
        const nextDepth = !isLonger && level === 1 && depth >= 3 && rng.chance(0.42) ? level + 1 : depth
        const nextW0 = w1 * (isLonger ? 0.76 : 0.66), nextW1 = w1 * (level + 1 >= nextDepth ? 0.48 : 0.66)
        const nextAl1 = Math.min(1, along1 + (1 - along1) * (level + 1 >= nextDepth ? 1 : 0.52))
        drawBlade(startP, childD, end.s, nextL, nextW0, nextW1, along1, nextAl1, level + 1 > nextDepth ? depth : level + 1)
      }
    }
  }
  const seg0 = depth >= 3 ? L * 0.36 : L * 0.46
  drawBlade(rootP, dir, sideHint, seg0, W * 0.58, W, 0, depth >= 3 ? 0.34 : 0.44, 0)
  m.at()
}

// ============================================================================
// CLUBTOWER: diamond-scarred bark poles, stigmarian roots, microphylls, cones
// ============================================================================

/** Tube sculpted with spiral coal-age diamond leaf-cushion scars and recessed lit vascular eyes. */
export function diamondTube(ctx, m, limb, { sides = 28, dense = 4, pitch = 1.35, scaleCount = 12, glowScars = 0.55, cap = true } = {}) {
  const { pal } = ctx
  const pts = curve(limb.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), Math.max(8, Math.round((limb.nodes.length - 1) * dense * ctx.fine)))
  const path = pts.map(p => p.slice(0, 3)), fs = frames(path)
  if (cap) {
    const e = fs[fs.length - 1], eq = pts[pts.length - 1], er = Math.max(1e-4, eq[3])
    for (const [dk, rk] of [[0.55, 0.8], [0.92, 0.38], [1, 0]]) {
      const o = mad(e.o, e.y, er * dk)
      fs.push({ ...e, o, t: 1 })
      pts.push([o[0], o[1], o[2], er * rk, eq[4], eq[5], eq[6]])
    }
  }
  const nv = fs.length - 1, nu = ctx.sides(sides)
  const totalL = fs.length_ || 1, rMid = Math.max(0.02, pts[nv >> 1][3] || 0.1)
  const rings = Math.max(8, Math.round(totalL / (rMid * TAU / scaleCount * pitch)))
  m.at(); const up = limb.dir ?? [0, 1, 0]
  surface(m, nu, nv, (u, v) => {
    const j = Math.round(v * nv), f = fs[j], q = pts[j], a = u * TAU, r0 = Math.max(0, q[3])
    const p1 = u * scaleCount + v * rings, p2 = u * scaleCount - v * rings
    const fp = p1 - Math.floor(p1), fq = p2 - Math.floor(p2)
    const bolster = Math.max(0, Math.sin(Math.PI * fp) * Math.sin(Math.PI * fq)) ** 0.62
    const cx = fp - 0.5, cy = fq - 0.5, scar = Math.exp(-(cx * cx + cy * cy) * 26)
    const r = r0 * (0.93 + 0.13 * bolster - 0.045 * scar)
    return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))
  }, {
    loop: true,
    paint: (u, v, p) => {
      const j = Math.round(v * nv), q = pts[j], T = q[6]
      const p1 = u * scaleCount + v * rings, p2 = u * scaleCount - v * rings
      const fp = p1 - Math.floor(p1), fq = p2 - Math.floor(p2)
      const bolster = Math.max(0, Math.sin(Math.PI * fp) * Math.sin(Math.PI * fq)) ** 0.65
      const cx = fp - 0.5, cy = fq - 0.5, scar = Math.exp(-(cx * cx + cy * cy) * 32)
      const groove = 1 - smooth(0.05, 0.34, bolster)
      const base = pal.stemAt(clamp(T * 1.05))
      const c = base.map((x, i) => mix(x * (0.58 + 0.48 * bolster), pal.rim[i], scar * 0.72) * (1 - groove * 0.42))
      const lit = scar * glowScars * (0.28 + 0.72 * smooth(0.25, 0.92, T))
      m.root([q[0], q[1], q[2]], up, false).bind(q[4], q[5]).flex(0).skin(0.2, 0.32).ink(ctx.mark(c, p, T), ctx.ground(p) * (0.65 + 0.35 * bolster)).glow(pal.glow, lit * ctx.lit)
    },
  })
  m.at()
}

/** Register diamond-scarred bark in STEMS so crossed species can inherit it. */
STEMS.diamond = (ctx, m, sk) => {
  const n = ctx.rng.int(9, 15)
  for (const l of sk.limbs) diamondTube(ctx, m, l, { sides: l.depth ? 14 : 28, dense: l.depth ? 3 : 5, scaleCount: l.depth ? Math.max(6, n >> 1) : n })
}

/** Giant overlapping-scale coal-age spore cone (strobilus) with glowing spore-chambers peeking between rows. */
export function strobilus(ctx, m, f, R, { hang = true, length = 3.2, phase = 0 } = {}) {
  const { pal, rng } = ctx
  const fr = hang ? frame(f.o, norm(add([0, -1, 0], mul(f.y, 0.2))), f.x) : f
  m.at(fr, R)
  // Glowing inner spore-core cylinder seen between every imbricate bract scale.
  surface(m, ctx.k(16, 8), ctx.k(14, 6), (u, v) => {
    const a = u * TAU, r = Math.sin(Math.PI * v) ** 0.55 * 0.62 * (1 - v * 0.18)
    return [Math.cos(a) * r, v * length, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v) => m.flex(length * 0.08, v, phase).skin(0.75, 0.7).ink(pal.throat, 0.7 + 0.3 * v).glow(pal.glow2, (0.45 + 0.5 * Math.sin(Math.PI * v)) * ctx.lit),
  })
  // Spiral phyllotactic overlapping bract-scales wrapping the cone.
  const rows = ctx.count(hang ? 68 : 54) + 14
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows, a = i * GOLDEN, rCore = Math.sin(Math.PI * (0.06 + t * 0.9)) ** 0.55 * 0.58 * (1 - t * 0.18)
    const sc = (0.3 + 0.24 * Math.sin(Math.PI * t)) * (1 - t * 0.25)
    const p = [Math.cos(a) * rCore, t * length, Math.sin(a) * rCore]
    const out = norm([Math.cos(a) * 0.78, 0.62 - t * 0.15, Math.sin(a) * 0.78])
    turned(m, p, out, sc, [[0, -0.25], [0.65, 0], [0.95, 0.55], [0.75, 1.15], [0.28, 1.75], [0, 2.2]], { // closed underneath, where it leaves the core
      sides: 4, section: ang => 0.45 + 0.75 * Math.abs(Math.cos(ang)),
      paint: v => {
        const c = pal.backAt(clamp(0.18 + t * 0.45 + v * 0.42))
        m.flex(length * 0.08, t, phase + a / TAU * 0.1).skin(0.35, 0.48).ink(c, 0.45 + 0.55 * v).glow(v > 0.7 ? pal.glow : pal.glow2, (v > 0.75 ? 0.55 : (1 - v) * 0.35) * ctx.lit)
      },
    })
  }
  // Glowing spore-drop tassel at cone tip.
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + rng.next()
    turned(m, [Math.cos(a) * 0.12, length * 0.97, Math.sin(a) * 0.12], norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), 0.11 * (1 - k * 0.12), PROFILES.drop, {
      sides: ctx.sides(6), paint: v => m.flex(length * 0.12, 1, phase).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit),
    })
  }
  m.at()
}

ORGANS.strobilus = (ctx, m, f, R) => strobilus(ctx, m, f, R * 0.52, { hang: ctx.rng.chance(0.65), length: ctx.rng.range(2.6, 3.8), phase: ctx.rng.next() })

/** Dense spiral plume of keeled linear grass-like microphyll leaves clothing a clubtower twig. */
export function clubTuft(ctx, m, limb, { leafLen, leafWidth, density = 1, from = 0.25 } = {}) {
  const { pal, rng } = ctx, fs = frames(limb.nodes.map(n => n.p))
  const n = ctx.count(Math.round(34 * density)) + 8, nv = ctx.detail > 0.3 ? 4 : 2
  m.at()
  for (let i = 0; i < n; i++) {
    const s = mix(from, 1, i / (n - 1)), fIdx = s * (fs.length - 1), j = Math.min(fs.length - 2, Math.floor(fIdx)), u = fIdx - j
    const nA = limb.nodes[j], nB = limb.nodes[j + 1], f = fs[j]
    const o = add(fs[j].o, mul(sub(fs[j + 1].o, fs[j].o), u)), r = mix(nA.r, nB.r, u)
    const flex = mix(nA.flex, nB.flex, u), ph = mix(nA.phase, nB.phase, u)
    const a = i * GOLDEN, out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const p0 = mad(o, out, r * 0.85), tilt = mix(0.82, 0.24, smooth(0.55, 1, s))
    const d0 = norm(add(mul(f.y, Math.cos(tilt)), mul(out, Math.sin(tilt))))
    const bladeL = leafLen * mix(1.05, 0.62, s) * rng.range(0.82, 1.18), bladeW = leafWidth * mix(1, 0.65, s)
    const side = norm(cross(d0, out)); if (len(side) < 1e-5) continue
    const arch = cross(side, d0), droop = rng.range(0.28, 0.65) * (1 - s * 0.45)
    m.root(p0, d0, true); m.held = true; m.bind(flex, ph)
    surface(m, 2, nv, (uu, vv) => {
      const x = (uu - 0.5) * 2, w = bladeW * (1 - vv ** 1.4) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.1 + vv * 0.9)))
      const bend = vv * vv * bladeL * droop, keel = (1 - Math.abs(x)) * bladeW * 0.38
      return add(add(p0, mul(d0, vv * bladeL)), add(mul(side, x * w), mul(arch, -bend + keel)))
    }, {
      thin: true,
      paint: (uu, vv) => {
        const c = pal.leafAt(clamp(0.18 + vv * 0.78)), keel = 1 - Math.abs((uu - 0.5) * 2)
        m.flex(bladeL * 0.25, vv, a / TAU).skin(0.68, 0.42).ink(c, 0.55 + 0.45 * vv).glow(pal.glow, (vv ** 3 * 0.65 + keel * smooth(0.5, 1, vv) * 0.35) * ctx.lit)
      },
    })
  }
  m.held = false; m.at()
}

/** Dichotomously forking horizontal coal-age Stigmaria roots studded with glowing rootlets. */
export function stigmariaRoots(ctx, m, baseR, H) {
  const { rng, pal } = ctx, n = rng.int(4, 6), reach = H * rng.range(0.14, 0.24)
  const grow = (p0, a, L, r, level, s0, ph) => {
    const N = ctx.k(10, 5), pts = []
    let p = p0, ang = a
    for (let i = 0; i <= N; i++) {
      const t = i / N, rad = mix(r, r * (level ? 0.22 : 0.62), t)
      const y = level === 0 ? Math.max(rad * 0.35, (1 - t) ** 1.8 * baseR * 1.15 + rad * 0.45) : Math.max(rad * 0.25, rad * 0.55 * (1 - t * 0.4))
      pts.push([p[0], y, p[2]])
      ang += rng.range(-0.14, 0.14)
      p = [p[0] + Math.cos(ang) * L / N, y, p[2] + Math.sin(ang) * L / N]
    }
    const s1 = Math.min(1, s0 + [0.4, 0.35, 0.25][level])
    m.at().root(pts[0], [0, 1, 0], false); m.held = true
    tube(m, pts, {
      keepRoot: true, sides: ctx.sides(level ? 7 : 11), cap: level ? 'point' : 'round',
      radius: t => mix(r, r * (level ? 0.18 : 0.65), t) * (1 + 0.08 * Math.sin(t * 28)),
      paint: (t, _, wp) => { const s = mix(s0, s1, t), c = pts[Math.min(N, Math.round(t * N))]; m.root(c, [0, 1, 0], false).bind(0, ph).flex(0, s, ph).skin(0.22, 0.36).ink(ctx.mark(pal.stemAt(0.06 + s * 0.42), wp, s), 0.5 + 0.5 * smooth(0, baseR * 0.5, wp[1])).glow(pal.glow, smooth(0.65, 1, s) * 0.35 * ctx.lit) },
    })
    m.held = false
    if (level < 2) {
      const end = pts[N]
      for (const sg of [-1, 1]) grow(end, ang + sg * rng.range(0.38, 0.62), L * rng.range(0.65, 0.85), r * 0.62, level + 1, s1, ph + sg * 0.07)
    }
  }
  const a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU + rng.range(-0.2, 0.2)
    grow([Math.cos(a) * baseR * 0.55, baseR * 0.9, Math.sin(a) * baseR * 0.55], a, reach * 0.55 * rng.range(0.85, 1.15), baseR * 0.48, 0, 0, i / n)
  }
}

// ============================================================================
// UMBRELLAWORT: dichotomous ground ribbons, palm-tree parasols, gem cups
// ============================================================================

/** Thick pillowed ground-hugging liverwort ribbon with midrib groove, air-pore quilting and wavy translucent edges. */
export function thallusRibbon(ctx, m, pts, W0, W1, T, { phase = 0, s0 = 0, s1 = 1, floor } = {}) {
  const { pal } = ctx, fs = frames(pts), nv = fs.length - 1, nu = ctx.k(16, 8)
  m.at()
  surface(m, nu, nv, (u, v) => {
    const j = Math.round(v * nv), f = fs[j], a = u * TAU, cx = Math.cos(a), sy = Math.sin(a)
    const notch = 1 - 0.16 * smooth(0.82, 1, v) * Math.exp(-cx * cx * 12)
    const endCap = Math.sin(Math.PI * v) ** 0.28
    const w = mix(W0, W1, v) * endCap * (1 + 0.14 * Math.sin(v * 18 + phase * 9))
    const thick = T * endCap * (0.65 + 0.35 * (1 - cx * cx)) * notch
    const up = [0, 1, 0], side = cross(f.y, up)
    const s = len(side) > 1e-4 ? norm(side) : f.x
    const groove = sy > 0 ? -0.32 * thick * Math.exp(-cx * cx * 14) : 0
    const waveEdge = Math.abs(cx) ** 2.2 * Math.sin(v * 20 + phase * 11) * T * 0.45 * endCap
    const xPos = cx * w, x = f.o[0] + s[0] * xPos, z = f.o[2] + s[2] * xPos, top = f.o[1] + (sy * 0.5 + 0.5) * thick + groove + waveEdge
    // Its underside follows the ground (floor) it lies on, so a lobe raised over another still rests on the earth.
    return [x, Math.max(0.002, floor && sy < 0 ? mix(top, Math.min(top, floor(x, z)), -sy) : top), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, cx = Math.cos(a), top = Math.sin(a) > 0, al = mix(s0, s1, v)
      const ax = Math.abs(cx), mid = top ? Math.exp(-cx * cx * 18) : 0, edge = smooth(0.75, 1, ax)
      const [f1, f2] = cells(p[0] / W1 * 3.8 + phase * 9, p[1] * 6, p[2] / W1 * 3.8)
      const pore = top ? smooth(0.24, 0.08, f1) * (1 - mid) * (1 - edge) : 0
      const rimCell = top ? smooth(0.18, 0.02, f2 - f1) * 0.35 : 0
      const base = pal.leafAt(clamp(0.16 + al * 0.58 + ax * 0.24))
      const c = base.map((x, i) => mix(x * (top ? 1 - rimCell * 0.35 : 0.48), pal.rim[i], edge * 0.55 + pore * 0.45))
      const lit = (mid * 0.42 + edge * 0.55 + pore * 0.6) * (top ? 1 : 0.1)
      // Lying on the ground it is grown as a stem pinned where it lies: it never beats across the earth or off what stands on it.
      m.root(p, [0, 1, 0], false).bind(0.04, phase).flex(T * 0.5, al, phase).skin(0.68, 0.52).ink(ctx.mark(c, p, al), top ? 0.65 + 0.35 * ax : 0.35).glow(pore > 0.35 ? pal.glow2 : pal.glow, clamp(lit) * ctx.lit)
    },
  })
  m.at()
}

/** Liverwort palm-tree parasol: fluted stalk topped by either arched finger-rays with hanging spore curtains or a scalloped dish. */
export function wortParasol(ctx, m, baseP, tiltDir, stalkH, headR, { style = 'palm', rays = 9, phase = 0 } = {}) {
  const { pal, rng } = ctx, N = ctx.k(16, 7), rStalk = headR * 0.115
  const pts = []
  let p = baseP, d = norm(add([0, 1, 0], mul(tiltDir, 0.25)))
  for (let i = 0; i <= N; i++) {
    const t = i / N; pts.push(p); p = mad(p, d, stalkH / N)
    d = norm(steer(d, [0, 1, 0], 0.8 / N))
  }
  const top = pts[N], up = norm(sub(top, pts[N - 1]))
  m.at().root(baseP, [0, 1, 0], true); m.held = true
  // Fluted stalk with fuzzy basal sheath (stem pivot on axis so parasol stays locked across seasons). Its top moves with the head it carries.
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(12), cap: 'round',
    radius: t => rStalk * (1.1 - t * 0.28 + 0.7 * Math.exp(-t * 14) + 0.35 * smooth(0.86, 1, t)),
    section: a => 1 + 0.14 * Math.cos(a * 6),
    paint: (t, a, wp) => { const c = pts[Math.min(N, Math.round(t * N))]; m.root(c, up, false).bind(0.12, phase).flex(stalkH * 0.14, Math.min(1, t / 0.85), phase).skin(0.55, 0.42).ink(ctx.mark(pal.stemAt(0.2 + t * 0.72), wp, t), 0.55 + 0.45 * t).glow(pal.glow, (Math.max(0, Math.cos(a * 6)) ** 6 * 0.35 + smooth(0.82, 1, t) * 0.3) * ctx.lit) },
  })
  const f = frame(top, up); m.at(f, headR).bind(0.12, phase)
  // The head swings as the stalk's top does at its middle, and each ray takes up its own swing towards its tip.
  const swing = (t, ph = phase, more = 0) => m.flex(stalkH * (0.14 + 0.04 * smooth(0, 1, t) + more) / headR, 1, mix(phase, ph, smooth(0, 0.6, t)))
  // Central sculpted hub dome.
  surface(m, ctx.k(20, 10), ctx.k(8, 4), (u, v) => {
    const a = u * TAU, b = v * Math.PI * 0.5, r = Math.max(0, Math.cos(b)) * (0.38 + 0.06 * Math.cos(a * rays))
    return [Math.cos(a) * r, -0.05 + Math.sin(b) * 0.28, Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v) => swing(0).skin(0.65, 0.55).ink(pal.discAt(0.25 + v * 0.65), 0.65 + 0.35 * v).glow(pal.glow, (1 - v) * 0.45 * ctx.lit),
  })
  if (style === 'palm') {
    for (let i = 0; i < rays; i++) {
      const a = i / rays * TAU + rng.range(-0.04, 0.04), ca = Math.cos(a), sa = Math.sin(a), ph = a / TAU
      const nSeg = ctx.k(12, 6), rPts = Array.from({ length: nSeg + 1 }, (_, j) => {
        const t = j / nSeg, rad = 0.18 + t * 0.88, y = 0.14 + Math.sin(t * Math.PI * 0.78) * 0.22 - t ** 2.2 * 0.56
        return [ca * rad, y, sa * rad]
      })
      m.held = true
      tube(m, rPts, {
        keepRoot: true, sides: ctx.sides(7), flat: 0.55, cap: 'point',
        radius: t => mix(0.14, 0.045, t ** 0.75) * (1 + 0.14 * Math.sin(t * 22)),
        paint: t => swing(t, ph).skin(0.72, 0.55).ink(pal.discAt(clamp(0.28 + t * 0.72)), 0.6 + 0.4 * t).glow(pal.glow, smooth(0.45, 1, t) * 0.75 * ctx.lit),
      })
      // Translucent spore-curtain & glowing drops hanging under each palm finger.
      const sx = -sa, sz = ca
      surface(m, 2, nSeg, (uu, vv) => {
        const q = rPts[Math.round(vv * nSeg)], drop = uu * 0.28 * Math.sin(Math.PI * clamp(0.1 + vv * 0.85)) ** 0.7
        return [q[0] + sx * (uu - 0.5) * 0.04, q[1] - drop, q[2] + sz * (uu - 0.5) * 0.04]
      }, {
        thin: true,
        paint: (uu, vv) => swing(vv, ph, uu * 0.04 * smooth(0, 0.4, vv)).skin(0.92, 0.7).ink(pal.threadAt(uu)).glow(pal.glow2, (0.35 + uu * 0.6) * ctx.lit),
      })
      if (ctx.detail > 0.35) {
        const q = rPts[Math.round(nSeg * 0.65)]
        turned(m, [q[0], q[1] - 0.16, q[2]], [0, -1, 0], 0.055, PROFILES.drop, { sides: 5, paint: v => swing(0.65, ph, 0.04).skin(0.85, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
      }
    }
  } else {
    // Scalloped ribbed liverwort disc umbrella.
    const nu = ctx.k(Math.max(28, rays * 4), 16), nv = ctx.k(10, 5)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, lobe = 1 + 0.18 * Math.cos(a * rays) * smooth(0.2, 1, v)
      const r = v * lobe, ridge = 0.05 * Math.abs(Math.cos(a * rays / 2)) ** 6 * Math.sin(Math.PI * v)
      const y = 0.18 - v * v * 0.14 + 0.1 * smooth(0.75, 1, v) + ridge
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      loop: true, thin: true,
      paint: (u, v) => {
        const a = u * TAU, rib = Math.abs(Math.cos(a * rays / 2)) ** 12, rim = smooth(0.82, 1, v)
        swing(v).skin(0.76, 0.58).ink(pal.discAt(clamp(0.2 + v * 0.78)), 0.65 + 0.35 * v).glow(pal.glow, clamp(rib * 0.55 + rim * 0.8) * ctx.lit)
      },
    })
    // Glowing spore beads on the disc lobes.
    for (let i = 0; i < rays; i++) {
      const a = i / rays * TAU
      turned(m, [Math.cos(a) * 0.72, 0.16, Math.sin(a) * 0.72], [0, 1, 0], 0.065, PROFILES.bead, { sides: 6, paint: v => swing(0.72).skin(0.8, 0.85).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
    }
  }
  m.held = false; m.at()
}

/** Toothed splash-cup goblet brimming with a lit pool, glowing lens-shaped gemmae half sunk in it. A stiff cup among lobes that crowd it: it is
 *  grown as a stem pinned where it stands, so it sways but never pulses against the lobes it leans on. */
export function gemCup(ctx, m, p, up, R, { teeth = 14, discs = 10, phase = 0 } = {}) {
  const { pal, rng } = ctx, f = frame(p, up), wall = v => 0.12 + 0.9 * v ** 0.75 + 0.16 * smooth(0.75, 1, v) // a narrow foot, so the beat barely moves it where it stands
  m.at(f, R).bind(0.05, phase)
  // Sculpted flared goblet with toothed translucent rim.
  const nu = ctx.k(Math.max(24, teeth * 2), 14), nv = ctx.k(10, 5)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, r = wall(v)
    const tooth = Math.max(0, Math.cos(a * teeth)) ** 2 * 0.26 * smooth(0.68, 1, v)
    const h = v * 0.82 + tooth
    return [Math.cos(a) * r, h, Math.sin(a) * r]
  }, {
    loop: true, thin: true,
    paint: (u, v, q) => {
      const rim = smooth(0.74, 1, v), rib = Math.abs(Math.cos(u * TAU * teeth / 2)) ** 8
      m.root(q, [0, 1, 0], false).flex(0.08, v, phase).skin(0.82, 0.55).ink(pal.discAt(clamp(0.18 + v * 0.82)), 0.5 + 0.5 * v).glow(pal.glow, clamp(rim * 0.7 + rib * 0.25 + (1 - v) * 0.3) * ctx.lit)
    },
  })
  // The pool fills it half way and closes the bottom of the cup; its sides lie just inside the wall.
  const vp = 0.5, py = vp * 0.82, rows = [{ r: 0, y: -0.03 }, { r: 0.11, y: -0.015 }]
  for (let i = 1; i <= 4; i++) rows.push({ r: wall(vp * i / 4) - 0.012, y: py * i / 4 })
  rows.push({ r: (wall(vp) - 0.012) * 0.6, y: py + 0.025 }, { r: 0, y: py + 0.035 })
  surface(m, ctx.k(Math.max(20, teeth * 2), 10), rows.length - 1, (u, v) => { const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU; return [Math.cos(a) * q.r, q.y, Math.sin(a) * q.r] }, {
    loop: true, paint: (u, v, q) => m.root(q, [0, 1, 0], false).flex(0.08, clamp(q[1] / 0.82, 0, vp), phase).skin(0.85, 0.9, 0.3).ink(pal.discAt(0.85), 0.6).glow(pal.glow, 0.3 * ctx.lit),
  })
  // Heaped glowing lens-shaped gemmae, each sunk in the pool by part of its depth.
  const k = ctx.count(discs) + 3, top = wall(vp) - 0.012
  spiral(k, (i, q, a) => {
    const dr = R * rng.range(0.15, 0.22), s = dr / R, r = q * Math.max(0, top - s * 0.95)
    const dTilt = norm([Math.cos(a) * rng.range(0.2, 0.9), rng.range(0.5, 1), Math.sin(a) * rng.range(0.2, 0.9)]), c = dTilt[1], deep = s * Math.sqrt((1 - c * c) + (0.34 * c) ** 2)
    const y = py + 0.02 + deep * rng.range(0.15, 0.45)
    const gf = frame(add(p, add(mul(f.x, Math.cos(a) * r * R), add(mul(f.y, y * R), mul(f.z, Math.sin(a) * r * R)))), dTilt)
    m.at(gf, dr)
    surface(m, ctx.sides(10), 4, (uu, vv) => {
      const ang = uu * TAU, b = vv * Math.PI, notch = 1 - 0.16 * Math.exp(-(Math.cos(ang) ** 2) * 14)
      const rad = Math.sin(b) * notch
      return [Math.cos(ang) * rad, -Math.cos(b) * 0.34, Math.sin(ang) * rad]
    }, {
      loop: true,
      paint: (uu, vv, q) => m.root(q, [0, 1, 0], false).flex(0.08 / s, clamp(y / 0.82, 0, vp), phase).skin(0.8, 0.9, 0.35).ink(pal.tip, 0.75 + 0.25 * vv).glow(i % 3 ? pal.glow2 : pal.glow, (0.65 + 0.3 * Math.sin(vv * Math.PI)) * ctx.lit),
    })
  })
  m.at()
}

// ============================================================================
// RAFTFERN: quilted buoyant air-pads & Salvinia egg-beater trichome cages
// ============================================================================

/** Closed pillowed water-repelling pad with quilted blisters, rolled rim and hydrophobic pearlescence. Returns crest points for egg-beater hairs. */
export function raftPad(ctx, m, center, dir, Rx, Rz, thick, { quilts = 6, cup = 0.18, phase = 0, hairs = true } = {}) {
  const { pal, rng } = ctx, f = frame(center, [0, 1, 0], dir)
  const nu = ctx.k(24, 10), nv = ctx.k(14, 7)
  m.at(f, 1).bind(0, phase)
  const padPos = (u, v) => {
    const a = u * TAU, ca = Math.cos(a), sa = Math.sin(a), b = v * Math.PI
    const r = Math.sin(b), top = v > 0.5
    // Heart-kidney outline with mild wavy margin.
    const heart = 1 - 0.18 * Math.exp(-((a - Math.PI) ** 2) * 3.5) + 0.05 * Math.sin(a * quilts)
    const x = ca * r * Rx * heart, z = sa * r * Rz * heart
    const blister = top ? Math.max(0, Math.sin(r * quilts * 2.4 + 0.4) * Math.cos(a * quilts)) * thick * 0.42 * smooth(0.55, 0.85, v) : 0
    const rimRoll = Math.exp(-((v - 0.52) ** 2) * 48) * thick * 0.28
    const dish = top ? (r * r) * thick * cup : 0
    const y = -Math.cos(b) * thick * (top ? 0.55 : 0.95) + blister + rimRoll + dish
    return [x, y, z]
  }
  surface(m, nu, nv, padPos, {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, r = Math.sin(v * Math.PI), top = v > 0.5
      const qVal = top ? Math.max(0, Math.sin(r * quilts * 2.4 + 0.4) * Math.cos(a * quilts)) : 0
      const rim = Math.exp(-((v - 0.52) ** 2) * 36)
      const base = top ? pal.leafAt(clamp(0.22 + r * 0.45 + qVal * 0.35)) : pal.stemAt(clamp(0.12 + r * 0.45))
      const c = base.map((k, i) => mix(k, pal.rim[i], rim * 0.6 + qVal * 0.22))
      // A floating leaf pinned where it lies: it never beats across its neighbours or out from under what grows on it.
      m.root(p, [0, 1, 0], false).flex(0, 0, phase).skin(top ? 0.58 : 0.45, top ? 0.42 : 0.65, top ? 0.45 : 0.1).ink(ctx.mark(c, m.world(p), r), top ? 0.68 + 0.32 * qVal : 0.45 + 0.35 * r).glow(pal.glow, (rim * 0.55 + qVal * 0.28) * ctx.lit)
    },
  })
  // Collect upper-surface blister crests for egg-beater hairs.
  const spots = []
  if (hairs) {
    const count = ctx.count(12) + 3
    spiral(count, (i, q, a) => {
      if (q > 0.88) return
      const v = mix(0.94, 0.58, q), lp = padPos(a / TAU % 1, v)
      spots.push({ p: m.world(lp), up: norm([Math.cos(a) * q * 0.2, 1, Math.sin(a) * q * 0.2]), h: thick * rng.range(1.15, 2.0) * (1.15 - q * 0.4), ph: phase + i * 0.07 })
    })
  }
  m.at()
  return spots
}

/** Salvinia egg-beater trichome: 4 slender arching ribs rejoining at a luminous hydrophobic crown bead. */
export function eggBeater(ctx, m, p, up, h0, phase) {
  // The foot is sunk into the pad, so it stands in it however coarsely the pad is drawn.
  const sink = h0 * 0.25, h = h0 + sink, { pal } = ctx, f = frame(mad(p, up, -sink), up), w = h * 0.34, ribW = h * 0.045
  m.at(f, 1).bind(0, phase)
  const ribs = ctx.detail > 0.35 ? 4 : 3, nv = ctx.detail > 0.35 ? 5 : 3
  for (let i = 0; i < ribs; i++) {
    const a = i / ribs * TAU, ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca
    surface(m, 1, nv, (u, v) => {
      const s = (u - 0.5) * 2, bulge = Math.sin(Math.PI * smooth(0.18, 1, v)) ** 0.78 * w
      const r = v < 0.18 ? ribW * 0.8 : bulge, y = v * h
      return [ca * r + tx * s * ribW, y, sa * r + tz * s * ribW]
    }, {
      thin: true,
      paint: (_, v) => m.flex(h * 0.18, v * 0.12, phase).skin(0.75, 0.65, 0.5).ink(pal.threadAt(v)).glow(pal.glow, (0.2 + v * 0.45) * ctx.lit),
    })
  }
  // Joined luminous crown bead at apex (trapping air).
  turned(m, [0, h * 0.94, 0], [0, 1, 0], h * 0.12, PROFILES.bead, {
    sides: ctx.sides(6), paint: v => m.flex(h * 0.18, 0.12, phase).skin(0.85, 0.95, 0.5).ink(pal.tip).glow(pal.glow2, (0.55 + 0.4 * v) * ctx.lit),
  })
  m.at()
}

// ============================================================================
// COMBWEED: bottle-brush whorls of forked streaming needles
// ============================================================================

/** One nodal whorl of Y-forked and 4-tined comb-needles streaming in the current, plus optional buoyancy pearl. */
export function forkedWhorl(ctx, m, f, rStem, L, count, { flex = 0.5, phase = 0, sweep = 0.55, doubleFork = true, pearl = false, alongNode = 0.5 } = {}) {
  const { pal, rng } = ctx, n = Math.max(4, count), w0 = L * 0.042, drift = ctx.drift
  m.at().bind(flex, phase)
  const tine = (p0, d0, segL, wStart, wEnd, al0, al1, ph, bright) => {
    const nv = ctx.detail > 0.35 ? 3 : 2, side = perp(d0)
    // Every tine of a whorl grows from the node itself, so forks never ride a neighbouring stem: the whorl moves as one.
    m.anchor(f.o, f.y); m.held = true
    surface(m, 1, nv, (u, v) => {
      const s = (u - 0.5) * 2, w = mix(wStart, wEnd, v)
      const q = mad(p0, d0, v * segL), bend = mul(drift, v * v * segL * 0.14)
      return add(add(q, bend), mul(side, s * w))
    }, {
      thin: true,
      paint: (_, v) => {
        const al = mix(al0, al1, v)
        m.flex(L * 0.5, al, ph).skin(0.84, 0.62).ink(pal.leafAt(clamp(0.18 + al * 0.78)), 0.65 + 0.35 * al).glow(bright && v > 0.6 ? pal.glow2 : pal.glow, (0.12 + al ** 2.2 * (bright ? 0.85 : 0.55)) * ctx.lit)
      },
    })
    m.held = false
  }
  for (let i = 0; i < n; i++) {
    const a = (i + rng.range(-0.18, 0.18)) / n * TAU, ph = a / TAU + alongNode * 0.3
    const radDir = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const p0 = mad(f.o, radDir, rStem * 0.85)
    const d0 = norm(add(mul(radDir, 1), add(mul(f.y, sweep), mul(drift, 0.25))))
    const l1 = L * 0.42 * rng.range(0.85, 1.15), p1 = mad(p0, d0, l1)
    tine(p0, d0, l1, w0, w0 * 0.68, 0, 0.42, ph, false)
    const sp = cross(d0, f.y), sAx = len(sp) > 1e-4 ? norm(sp) : perp(d0)
    for (const s1 of [-1, 1]) {
      const d1 = norm(add(mul(d0, 0.84), add(mul(sAx, s1 * 0.52), mul(f.y, 0.16))))
      const l2 = L * (doubleFork ? 0.32 : 0.58) * rng.range(0.85, 1.15), p2 = mad(p1, d1, l2)
      tine(p1, d1, l2, w0 * 0.68, w0 * (doubleFork ? 0.44 : 0.08), 0.42, doubleFork ? 0.72 : 1, ph, !doubleFork)
      if (doubleFork && ctx.detail > 0.35) {
        for (const s2 of [-1, 1]) {
          const d2 = norm(add(mul(d1, 0.86), add(mul(sAx, s2 * 0.42), mul(f.y, 0.2))))
          tine(p2, d2, L * 0.3 * rng.range(0.8, 1.15), w0 * 0.42, w0 * 0.06, 0.72, 1, ph, true)
        }
      }
    }
  }
  if (pearl) {
    const a = rng.range(0, TAU), out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    m.anchor(f.o, f.y); m.held = true
    turned(m, mad(f.o, out, rStem * 1.1), norm(add(out, f.y)), L * 0.085, PROFILES.ball, {
      sides: ctx.sides(7), paint: v => m.flex(L * 0.18, 0.25, phase).skin(0.9, 0.95, 0.4).ink(pal.tip).glow(pal.glow2, (0.45 + 0.5 * v) * ctx.lit),
    })
    m.held = false
  }
  m.at()
}

// ============================================================================
// GLOWCARPET: miniature alien ecosystem — pillowed multi-hued velvet moss turf,
// scattered edge clumps, crusts, stars, stalked cups, trumpets, bead clusters & winking threads
// (strictly < 4,000 triangles at detail 0.2!)
// ============================================================================

/** Make what was just written (from vertex `from` on) a stem round the line pts: each vertex swells about the nearest point of
 *  its own line, so a hanging cord sways and swells but never stretches along itself when the plant beats. */
export function asStem(m, from, pts) {
  for (let i = from; i < m.n; i++) {
    const x = m.posA[i * 3], y = m.posA[i * 3 + 1], z = m.posA[i * 3 + 2]; let b = pts[0], d = Infinity
    for (const q of pts) { const e = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (e < d) { d = e; b = q } }
    m.rootA.set([b[0], b[1], b[2], 0, 1, 0, 0], i * 7)
  }
}

/** Height of a round ground surface as it is drawn (nu x nv grid, u round, v from its rim to its middle, outline rim(a), height h),
 *  not as the smooth field it samples: what stands on it stands on the triangles you see. */
export const asDrawn = (cx, cz, nu, nv, rim, h) => (x, z) => {
  const dx = x - cx, dz = z - cz, a = Math.atan2(dz, dx), q = Math.hypot(dx, dz) / (rim(a) || 1)
  if (q >= 1) return h(x, z)
  const I0 = Math.floor((a < 0 ? a + TAU : a) / TAU * nu), J0 = Math.min(nv - 1, Math.floor((1 - q) * nv))
  const at = (I, J) => { const b = (((I % nu) + nu) % nu) / nu * TAU, r = (1 - J / nv) * rim(b), X = cx + Math.cos(b) * r, Z = cz + Math.sin(b) * r; return [X, h(X, Z), Z] }
  // The triangle that really holds (x, z), searched in the cell the outline suggests and its neighbours, as the surface splits each cell.
  const inside = (A, B, C) => { const d = (B[2] - C[2]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[2] - C[2]); if (Math.abs(d) < 1e-16) return null; const l1 = ((B[2] - C[2]) * (x - C[0]) + (C[0] - B[0]) * (z - C[2])) / d, l2 = ((C[2] - A[2]) * (x - C[0]) + (A[0] - C[0]) * (z - C[2])) / d, l3 = 1 - l1 - l2; return l1 > -1e-6 && l2 > -1e-6 && l3 > -1e-6 ? l1 * A[1] + l2 * B[1] + l3 * C[1] : null }
  for (const dj of [0, -1, 1]) for (const di of [0, -1, 1]) {
    const I = I0 + di, J = J0 + dj; if (J < 0 || J >= nv) continue
    const A = at(I, J), B = at(I + 1, J), C = at(I + 1, J + 1), D = at(I, J + 1), y = inside(A, D, C) ?? inside(A, C, B)
    if (y !== null) return y
  }
  return h(x, z)
}

/** Deeply lobed, multi-hued velvet moss cushion base (180 tris at detail <= 0.3). */
export function carpetBase(ctx, m, R, moundH, kind, seed) {
  const { pal } = ctx, lo = ctx.detail <= 0.3
  const nu = lo ? 40 : ctx.k(48, 40), nv = lo ? 9 : ctx.k(14, 9) // fine enough that what stands on it never floats over a long facet
  // Deep irregular peninsulas & coves so the patch never reads as a round coaster!
  const edgeR = a => R * (0.86 + 0.19 * Math.sin(a * 3 + seed) + 0.11 * Math.cos(a * 5 - seed * 1.6) + 0.06 * Math.sin(a * 8 + seed * 2.1))
  const heightAt = (x, z) => {
    const a = Math.atan2(z, x), er = edgeR(a), q = Math.hypot(x, z) / (er || 1)
    if (q >= 1) return 0.002
    const edgeFall = smooth(1, 0.68, q)
    const base = kind === 'fairyring' ? moundH * (0.42 + 0.65 * (Math.sin(clamp(q) * Math.PI) ** 1.05)) : moundH * (1.05 - q * q * 0.68)
    const pillows = (0.5 + 0.5 * fbm(x / R * 3.6 + seed, 0.7, z / R * 3.6, 3)) * moundH * 0.92
    const bumps = (0.5 + 0.5 * noise(x / R * 10 + seed, 1.3, z / R * 10)) * moundH * 0.28
    return Math.max(0.002, (base + pillows + bumps) * edgeFall + 0.002)
  }
  m.at().root([0, 0, 0], [0, 1, 0], false); m.held = true
  // v = 0 outer rim -> v = 1 center => cross(dv, du) points UPWARD (+Y)!
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, r = q * edgeR(a), x = Math.cos(a) * r, z = Math.sin(a) * r
    return [x, heightAt(x, z), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = 1 - v
      const n1 = fbm(p[0] / R * 4.2 + seed, 0.5, p[2] / R * 4.2, 3)
      const n2 = fbm(p[0] / R * 7.5 - seed, 1.9, p[2] / R * 7.5, 2)
      const [f1, f2] = cells(p[0] / R * 6.5 + seed, 0.4, p[2] / R * 6.5)
      const seam = smooth(0.14, 0.02, f2 - f1)
      const dotGlow = smooth(0.18, 0.04, f1) * smooth(0.95, 0.65, q)
      // Multi-colour mottled velvet turf (deep base/stem pillows + top + throat + disc patches — never flat white!).
      const mossCore = cMix(pal.base, pal.stem, clamp(0.38 + (1 - q * 0.4) * 0.45 + n1 * 0.4))
      const patchTop = cMix(mossCore, pal.top, smooth(-0.08, 0.42, n1) * 0.72)
      const patchAccent = cMix(patchTop, pal.throat, smooth(0.16, 0.52, n2) * 0.48)
      const col = cMix(cMul(patchAccent, 1 - seam * 0.36), pal.disc, smooth(0.28, 0.65, n1 - n2 * 0.5) * 0.36)
      const ao = clamp((0.36 + 0.64 * smooth(0, moundH * 0.65, p[1])) * (1 - seam * 0.35), 0.22, 1)
      m.root([p[0], 0, p[2]], [0, 1, 0], false).bind(0, 0.1).flex(0).skin(0.58, 0.22)
        .ink(ctx.mark(col, p, 1 - q), ao)
        .glow(n2 > 0.05 ? pal.glow2 : pal.glow, clamp(dotGlow * 0.72 + seam * 0.16) * ctx.lit)
    },
  })
  // A flat underside, so the patch is closed seen from below.
  surface(m, nu, 1, (u, v) => { const a = u * TAU, r = (1 - v) * edgeR(a); return [Math.cos(a) * r, 0.002, Math.sin(a) * r] }, { loop: true, flip: true, paint: (u, v, p) => m.root([p[0], 0, p[2]], [0, 1, 0], false).ink(pal.base, 0.3).glow() })
  m.held = false; m.at()
  return { heightAt, edgeR, meshAt: asDrawn(0, 0, nu, nv, edgeR, heightAt) }
}

/** Detached pillowed satellite clump breaking up the edges of a glowcarpet (28 tris at detail <= 0.3). */
export function carpetClump(ctx, m, cx, cz, r, h, seed, lo) {
  const { pal } = ctx, nu = lo ? 7 : 14, nv = lo ? 2 : 5
  const lobe = a => 1 + 0.22 * Math.sin(a * 3 + seed) + 0.11 * Math.cos(a * 5 - seed)
  const heightAt = (x, z) => {
    const dx = x - cx, dz = z - cz, a = Math.atan2(dz, dx), q = Math.hypot(dx, dz) / (r * lobe(a) || 1)
    if (q >= 1) return 0.002
    return Math.max(0.002, h * (1 - q * q) * smooth(1, 0.55, q) + 0.002)
  }
  const morph = Math.sin(seed * 7.1) > 0
  m.at().root([cx, 0, cz], [0, 1, 0], false); m.held = true
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, rad = q * r * lobe(a), x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad
    return [x, heightAt(x, z), z]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = 1 - v
      const base = morph ? cMix(pal.base, pal.top, 0.35 + (1 - q) * 0.55) : cMix(pal.stem, pal.throat, 0.32 + (1 - q) * 0.35)
      const col = cMix(base, pal.disc, smooth(0.45, 0, q) * 0.35)
      m.root([p[0], 0, p[2]], [0, 1, 0], false).bind(0, seed * 0.13).flex(0).skin(0.56, 0.24) // swells up from the soil like the carpet
        .ink(ctx.mark(col, p, 1 - q), 0.42 + 0.58 * (1 - q))
        .glow(morph ? pal.glow : pal.glow2, smooth(0.28, 0, q) * 0.45 * ctx.lit)
    },
  })
  surface(m, nu, 1, (u, v) => { const a = u * TAU, q = (1 - v) * r * lobe(a); return [cx + Math.cos(a) * q, 0.002, cz + Math.sin(a) * q] }, { loop: true, flip: true, paint: (u, v, p) => m.root([p[0], 0, p[2]], [0, 1, 0], false).ink(pal.base, 0.3).glow() })
  m.held = false; m.at()
  return { heightAt: asDrawn(cx, cz, nu, nv, a => r * lobe(a), heightAt), cx, cz, r }
}

/** Overlapping ruffled foliose lichen crust plate with contrasting glowing apothecium dot(s) (52 tris at detail <= 0.3). */
export function carpetCrust(ctx, m, cx, cz, R, heightAt, lobes, seed, lo) {
  const { pal } = ctx, nu = lo ? 9 : 20, nv = lo ? 2 : 6
  const yC = heightAt(cx, cz)
  m.at().root([cx, yC, cz], [0, 1, 0], true); m.held = true
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, sc = 1 + 0.28 * Math.sin(a * lobes + seed) * smooth(0.2, 1, q)
    const r = q * R * sc, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
    const lift = smooth(0.55, 1, q) * R * 0.22 * (0.62 + 0.38 * Math.sin(a * lobes + seed))
    return [x, heightAt(x, z) + 0.004 + lift, z]
  }, {
    loop: true, thin: true,
    paint: (u, v, p) => {
      const q = 1 - v, rim = smooth(0.72, 1, q)
      const body = cMix(pal.top, pal.disc, 0.3 + q * 0.65)
      const c = cMix(body, pal.rim, rim * 0.55)
      m.root([p[0], 0, p[2]], [0, 1, 0], false).bind(0, seed * 0.1).flex(R * 0.06, q, seed * 0.1).skin(0.62, 0.42) // swells with the moss it lies on; its rim lifts
        .ink(ctx.mark(c, p, q), 0.56 + 0.44 * q).glow(pal.glow, rim * 0.62 * ctx.lit)
    },
  })
  // Glowing saucer apothecia fruiting dot(s) in contrasting accent hue atop the lichen crust!
  const dots = lo ? 1 : 3
  for (let i = 0; i < dots; i++) {
    const a = i * GOLDEN + seed, rr = i === 0 ? R * 0.14 : R * 0.42
    const dx = cx + Math.cos(a) * rr, dz = cz + Math.sin(a) * rr, dy = heightAt(dx, dz) + 0.005
    turned(m, [dx, dy, dz], [0, 1, 0], R * (i === 0 ? 0.18 : 0.13), [[0.9, 0], [0.65, 0.5], [0, 0.85]], {
      sides: lo ? 4 : 6,
      paint: v => m.bind(0, seed * 0.1 + i * 0.17).flex(0).skin(0.75, 0.85)
        .ink(cMix(pal.throat, pal.tip, v * 0.65)).glow(pal.glow2, (0.55 + 0.4 * v) * ctx.lit),
    })
  }
  m.held = false; m.at()
}

/** Stalked pixie-cup lichen goblet in contrasting accent colours with glowing rim/basin gems (52 tris at detail <= 0.3). */
export function pixieCup(ctx, m, p, up, r, h, phase, lo) {
  const { pal } = ctx, f = frame(p, up)
  m.at(f, 1).bind(0, phase)
  const nu = lo ? 6 : 12, nv = lo ? 3 : 6
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU
    // Slender stalk (v 0..0.42) flaring smoothly into a sculpted goblet bowl (v 0.42..1).
    const flare = smooth(0.32, 1, v) ** 1.35
    const rad = r * (0.22 + 0.82 * flare + 0.09 * Math.sin(a * 6) * flare)
    return [Math.cos(a) * rad, v * h, Math.sin(a) * rad]
  }, {
    loop: true, thin: true,
    paint: (u, v) => {
      const cup = smooth(0.36, 1, v), rim = smooth(0.76, 1, v)
      const col = cMix(cMix(pal.stem, pal.throat, cup * 0.7), pal.disc, smooth(0.55, 1, v) * 0.72)
      m.flex(h * 0.12, v, phase).skin(0.72, 0.48)
        .ink(cMix(col, pal.rim, rim * 0.45), 0.48 + 0.52 * v)
        .glow(rim > 0.45 ? pal.glow2 : pal.glow, (rim * 0.82 + (1 - v) * 0.1) * ctx.lit)
    },
  })
  if (lo) {
    // Wide enough to rest against the bowl where its widest girth meets it.
    turned(m, [0, h * 0.72 - r * 0.4, 0], [0, 1, 0], r * 0.72, [[0.4, 0], [0.95, 0.55], [0, 1.1]], {
      sides: 4, paint: () => m.flex(h * 0.12, 1, phase).skin(0.82, 0.9, 0.3).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit),
    })
  } else {
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU
      turned(m, [Math.cos(a) * r * 0.98, h * 0.95, Math.sin(a) * r * 0.98], [Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22], r * 0.21, PROFILES.bead, {
        sides: 5, paint: v => m.flex(h * 0.14, 1, (phase + i / 6) % 1).skin(0.82, 0.9, 0.3).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * ctx.lit),
      })
    }
  }
  m.at()
}

/** Curved flared alien horn-trumpet nestled in the carpet with glowing open mouth (48 tris at detail <= 0.3). */
export function carpetTrumpet(ctx, m, p, up, r, h, phase, lo) {
  const { pal, rng } = ctx, f = frame(p, up)
  const bendA = rng.range(0, TAU), ca = Math.cos(bendA), sa = Math.sin(bendA)
  const bend = h * rng.range(0.32, 0.52)
  const nu = lo ? 6 : 10, nv = lo ? 4 : 8
  m.at(f, 1).bind(0, phase)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU
    // Spine arches upward then sweeps sideways into an oblique flared trumpet bell.
    const cx = ca * bend * (v ** 1.75), cy = h * (v * 0.95 - 0.12 * v * v), cz = sa * bend * (v ** 1.75)
    // Tangent along spine -> local frame tilted toward bell mouth.
    const tx = ca * bend * 1.75 * (v ** 0.75 + 1e-4), ty = h * (0.95 - 0.24 * v), tz = sa * bend * 1.75 * (v ** 0.75 + 1e-4)
    const tl = Math.hypot(tx, ty, tz) || 1
    const nx = -sa, nz = ca // perpendicular sideways
    const bx = -ca * ty / tl, by = (ca * tx + sa * tz) / tl, bz = -sa * ty / tl
    const flare = 0.22 + 0.92 * (v ** 2.15)
    const ruff = lo ? 1 : 1 + 0.12 * Math.sin(a * 5 + phase * 12) * smooth(0.55, 1, v)
    const rad = r * flare * ruff
    const c = Math.cos(a) * rad, s = Math.sin(a) * rad
    return [cx + nx * c + bx * s, cy + by * s, cz + nz * c + bz * s]
  }, {
    loop: true, thin: true,
    paint: (u, v) => {
      const bell = smooth(0.45, 1, v), mouth = smooth(0.75, 1, v)
      const col = cMix(cMix(pal.throat, pal.top, 0.38), pal.disc, bell * 0.72)
      m.flex(h * 0.18, v, phase).skin(0.74, 0.55, 0.12)
        .ink(cMix(col, pal.tip, mouth * 0.58), 0.48 + 0.52 * v)
        .glow(mouth > 0.4 ? pal.glow2 : pal.glow, clamp(bell * 0.25 + mouth * 0.75) * ctx.lit)
    },
  })
  m.at()
}

/** Tight cluster of glistening wet glowing alien berry/spore beads (60 tris at detail <= 0.3). */
export function carpetBeadCluster(ctx, m, p, up, r, phase, lo) {
  const { pal, rng } = ctx, f = frame(p, up), count = lo ? 3 : rng.int(5, 7)
  const prof = lo ? [[0.45, 0], [1.0, 0.65], [0, 1.45]] : PROFILES.ball
  const sides = lo ? 5 : 7
  m.at(f, 1).bind(0, phase)
  for (let i = 0; i < count; i++) {
    const a = i * GOLDEN + phase * 9, q = i === 0 ? 0.15 : Math.sqrt((i + 0.2) / count) * 0.95
    const bs = r * mix(0.62, 0.38, i / count) * rng.range(0.85, 1.15)
    const bp = [Math.cos(a) * q * r * 0.85, bs * 0.12, Math.sin(a) * q * r * 0.85]
    const bd = norm([Math.cos(a) * q * 0.45, 1, Math.sin(a) * q * 0.45])
    const hot = i % 2 === 0
    turned(m, bp, bd, bs, prof, {
      sides,
      paint: v => m.flex(bs * 0.15, v, (phase + i * 0.13) % 1).skin(0.76, 0.96, 0.42)
        .ink(cMix(hot ? pal.throat : pal.disc, pal.tip, 0.35 + v * 0.6), 0.6 + 0.4 * v)
        .glow(hot ? pal.glow2 : pal.glow, (0.45 + 0.55 * v) * ctx.lit),
    })
  }
  m.at()
}

/** Crisp multi-hued star-moss rosette (5 pointed leaves in lo = 10 tris; 7 arched leaves + center gem in full detail). */
export function starTuft(ctx, m, p, up, r, phase, lo, morph = 0) {
  const { pal } = ctx, f = frame(mad(p, up, -r * 0.12), up), petals = lo ? 5 : 7, nv = lo ? 1 : 2 // petals start a little above the foot
  const cRoot = morph ? cMix(pal.stem, pal.throat, 0.55) : pal.stem
  const cMid = morph ? pal.disc : pal.top
  const cTip = morph ? pal.rim : pal.disc
  const gCol = morph ? pal.glow2 : pal.glow
  m.at(f, r).bind(0, phase)
  for (let i = 0; i < petals; i++) {
    const a = i / petals * TAU + phase * 6, ca = Math.cos(a), sa = Math.sin(a), sx = -sa, sz = ca
    surface(m, 1, nv, (u, v) => {
      const s = (u - 0.5) * 2
      const w = lo ? 0.38 * (1 - v * 0.86) : Math.sin(Math.PI * (0.14 + v * 0.82)) * 0.36
      const rad = 0.06 + v * 0.98, y = 0.1 + v * 0.44 - v * v * 0.26
      return [ca * rad + sx * s * w, y, sa * rad + sz * s * w]
    }, {
      thin: true,
      paint: (_, v) => {
        const col = v < 0.5 ? cMix(cRoot, cMid, v * 2) : cMix(cMid, cTip, (v - 0.5) * 2)
        m.flex(0.14, v, (phase + i / petals) % 1).skin(0.74, 0.36)
          .ink(col, 0.54 + 0.46 * v)
          .glow(gCol, ((1 - v) * 0.72 + smooth(0.78, 1, v) * 0.32) * ctx.lit)
      },
    })
  }
  if (!lo) {
    turned(m, [0, 0.12, 0], [0, 1, 0], 0.16, PROFILES.bead, {
      sides: 5, paint: v => m.flex(0.05, 0.2, phase).skin(0.85, 0.9, 0.3).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * ctx.lit),
    })
  }
  m.at()
}

/** Arching moss sporophyte hair-stalk tipped with a bright winking nodding glowing spore capsule (20 tris at detail <= 0.3). */
export function sporeThread(ctx, m, p, up, h, phase, lo) {
  const { pal, rng } = ctx, lean = rng.range(0, TAU), tilt = h * rng.range(0.16, 0.38)
  const mid = [p[0] + Math.cos(lean) * tilt * 0.45, p[1] + h * 0.62, p[2] + Math.sin(lean) * tilt * 0.45]
  const tip = [p[0] + Math.cos(lean) * tilt, p[1] + h, p[2] + Math.sin(lean) * tilt]
  m.at().root(p, up, true); m.held = true; m.bind(0, phase)
  if (lo) {
    const sx = -Math.sin(lean), sz = Math.cos(lean), w = h * 0.02
    surface(m, 1, 2, (u, v) => {
      const s = (u - 0.5) * 2, q = v < 0.5 ? add(mul(p, 1 - v * 2), mul(mid, v * 2)) : add(mul(mid, 2 - v * 2), mul(tip, v * 2 - 1))
      return [q[0] + sx * s * w, q[1], q[2] + sz * s * w]
    }, { thin: true, paint: (_, v) => m.flex(h * 0.3, v, phase).skin(0.7, 0.5).ink(cMix(pal.top, pal.thread, v)).glow(pal.glow, v * 0.32 * ctx.lit) })
    turned(m, tip, norm([Math.cos(lean) * 0.6, 0.5, Math.sin(lean) * 0.6]), h * 0.072, [[0.35, 0], [0.95, 0.85], [0, 1.9]], {
      sides: 4, paint: v => m.flex(h * 0.3, 1, phase).skin(0.88, 0.94, 0.3).ink(pal.tip).glow(pal.glow2, (0.72 + 0.28 * v) * ctx.lit),
    })
  } else {
    tube(m, [p, mid, tip], {
      keepRoot: true, sides: 4, cap: 'none', radius: t => h * 0.015 * (1.2 - t * 0.4),
      paint: t => m.flex(h * 0.32, t, phase).skin(0.65, 0.5).ink(cMix(pal.top, pal.thread, t)).glow(pal.glow, t * 0.3 * ctx.lit),
    })
    turned(m, tip, norm([Math.cos(lean) * 0.7, 0.45, Math.sin(lean) * 0.7]), h * 0.06, PROFILES.drop, {
      sides: 6, paint: v => m.flex(h * 0.32, 1, phase).skin(0.88, 0.94, 0.32).ink(pal.tip).glow(pal.glow2, (0.7 + 0.3 * v) * ctx.lit),
    })
  }
  m.held = false; m.at()
}

/** Miniature branching reindeer-lichen coral tuft for micro-ecosystem variety (36 tris at detail <= 0.3). */
export function miniCoralTuft(ctx, m, p, up, h, phase, lo) {
  const { pal } = ctx
  m.at().root(p, up, true); m.held = true; m.bind(0, phase)
  if (lo) {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + phase * 6, d = norm([Math.cos(a) * 0.52, 1, Math.sin(a) * 0.52])
      turned(m, p, d, h * 0.11, [[0.8, 0], [0.45, 4.8], [0, 9.2]], {
        sides: 3, paint: v => m.flex(h * 0.16, v, (phase + i * 0.13) % 1).skin(0.65, 0.4)
          .ink(cMix(pal.disc, pal.rim, v * 0.75), 0.55 + 0.45 * v).glow(pal.glow, (v ** 2) * 0.75 * ctx.lit),
      })
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + phase * 6, d1 = norm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55])
      const mid = mad(p, d1, h * 0.52)
      for (const sg of [-1, 1]) {
        const d2 = norm(add(d1, [Math.cos(a + sg * 0.8) * 0.45, 0.3, Math.sin(a + sg * 0.8) * 0.45])), tip = mad(mid, d2, h * 0.48)
        tube(m, [p, mid, tip], {
          keepRoot: true, sides: 5, cap: 'point', radius: t => h * 0.072 * (1.1 - t * 0.75),
          paint: t => m.flex(h * 0.16, t, (phase + i * 0.1) % 1).skin(0.65, 0.4)
            .ink(cMix(pal.disc, pal.rim, t * 0.75), 0.55 + 0.45 * t).glow(pal.glow, (t ** 2) * 0.75 * ctx.lit),
        })
      }
    }
  }
  m.held = false; m.at()
}

// ============================================================================
// WALLVINE: smooth architectural ruin hosts, veined ivy/fig leaves, holdfasts
// ============================================================================

/** Smooth architectural stone ruins for wallvines (zero discontinuous SDF cuts, zero floating fragments). */
export function ruinHost(H, rng, kind) {
  const o = rng.range(0, 60)
  const rough = (x, y, z, amp = 0.022) => fbm(x / H * 6 + o, y / H * 6, z / H * 6, 4) * H * amp
  if (kind === 'wall') {
    const W = H * 0.48, T = H * 0.09, winR = H * 0.14, winY = H * 0.36
    const f = (x, y, z) => {
      const top = H * (0.8 + 0.13 * Math.sin(x / W * 1.4 + o) - 0.14 * (x / W) * 0.6 + 0.045 * Math.cos(x / W * 5))
      const box = smax(Math.max(Math.abs(x) - W, Math.abs(z) - T), y - top, H * 0.025)
      // Smooth arched window tunnel through the lower wall.
      const wy = Math.max(0, y - winY), win = Math.hypot(x, wy) - winR
      const cut = smax(box, -Math.max(win, -(y - H * 0.16)), H * 0.02)
      return cut + rough(x, y, z, 0.02)
    }
    const pull = sdfPull(f, H * 0.14)
    return {
      f, pull, min: [-W * 1.22, 0, -T * 2.2], max: [W * 1.22, H * 1.04, T * 2.2],
      starts: [[-W * 0.85, H * 0.02, T], [-W * 0.28, H * 0.02, -T], [W * 0.35, H * 0.02, T], [W * 0.8, H * 0.02, -T], [0, H * 0.02, T]],
      dropZones: [[0, winY + winR * 0.9, 0], [-W * 0.5, H * 0.72, 0], [W * 0.45, H * 0.65, 0]],
    }
  }
  if (kind === 'lintel') {
    const W = H * 0.34, pr = H * 0.088, topY = H * 0.82, tilt = rng.range(-0.08, 0.08)
    const f = (x, y, z) => {
      const pL = smax(Math.max(Math.abs(x + W) - pr, Math.abs(z) - pr * 1.05), y - topY, H * 0.02)
      const pR = smax(Math.max(Math.abs(x - W) - pr, Math.abs(z) - pr * 1.05), y - topY * 0.98, H * 0.02)
      const ly = y - (topY + pr * 0.45 + x * tilt)
      const beam = Math.max(Math.abs(x) - (W + pr * 1.45), Math.abs(ly) - pr * 0.78, Math.abs(z) - pr * 1.15)
      return smin(Math.min(pL, pR), beam, H * 0.025) + rough(x, y, z, 0.022)
    }
    const pull = sdfPull(f, H * 0.14)
    return {
      f, pull, min: [-(W + pr * 2), 0, -pr * 2], max: [W + pr * 2, H * 1.04, pr * 2],
      starts: [[-W, H * 0.02, pr], [-W - pr, H * 0.02, 0], [W, H * 0.02, -pr], [W + pr, H * 0.02, 0], [W, H * 0.02, pr]],
      dropZones: [[0, topY - pr * 0.3, 0], [-W * 0.45, topY - pr * 0.3, 0], [W * 0.45, topY - pr * 0.3, 0]],
    }
  }
  if (kind === 'alcove') {
    const R = H * 0.36, T = H * 0.078
    const f = (x, y, z) => {
      const ang = Math.atan2(z, x), top = H * (0.72 + 0.2 * Math.sin(ang * 1.5 + 0.8) + 0.06 * Math.cos(ang * 5))
      const ring = Math.abs(Math.hypot(x, z) - R) - T
      const openFront = z - R * 0.22
      return smax(smax(ring, openFront, H * 0.03), y - top, H * 0.03) + rough(x, y, z, 0.02)
    }
    const pull = sdfPull(f, H * 0.14)
    return {
      f, pull, min: [-R * 1.32, 0, -R * 1.32], max: [R * 1.32, H * 1.02, R * 0.45],
      starts: [[-R, H * 0.02, 0], [-R * 0.65, H * 0.02, -R * 0.72], [0, H * 0.02, -R], [R * 0.68, H * 0.02, -R * 0.7], [R, H * 0.02, 0]],
      dropZones: [[0, H * 0.82, -R], [-R * 0.6, H * 0.72, -R * 0.7], [R * 0.6, H * 0.68, -R * 0.7]],
    }
  }
  // 'arch': classic stone archway, optionally broken smoothly by carving a sphere gap cleanly wider than the arch rib.
  const W = H * 0.35, T = H * 0.088, springY = H * 0.56, broken = rng.chance(0.55)
  const cutA = rng.range(0.32, 0.78), bx = Math.cos(cutA) * W, by = springY + Math.sin(cutA) * W, br = T * 2.25
  const f = (x, y, z) => {
    const q = y < springY ? Math.abs(Math.abs(x) - W) : Math.abs(Math.hypot(x, y - springY) - W)
    const arch = Math.max(q - T, Math.abs(z) - T * 1.1)
    const d = broken ? smax(arch, -(Math.hypot(x - bx, y - by, z * 0.4) - br), H * 0.02) : arch
    return d + rough(x, y, z, 0.02)
  }
  const pull = sdfPull(f, H * 0.14)
  return {
    f, pull, min: [-W - T * 1.8, 0, -T * 2.1], max: [W + T * 1.8, springY + W + T * 1.8, T * 2.1],
    starts: [[-W - T, H * 0.02, 0], [-W, H * 0.02, T], [W + T, H * 0.02, 0], [W, H * 0.02, -T], [-W, H * 0.02, -T]],
    dropZones: [[0, springY + W - T, 0], [-W * 0.45, springY + W * 0.75, 0]],
  }
}

/** Custom sculpted ivy / climbing-fig leaf with palmate lobes, raised geometry veins and glowing vein network. */
export function vineLeaf(ctx, m, f, size, style, { phase = 0, tone = 0 } = {}) {
  const { pal } = ctx, lobes = style.lobes, wide = style.wide, cup = style.cup
  const nu = ctx.k(8, 4), nv = ctx.k(8, 4)
  m.at(f, size)
  surface(m, nu, nv, (u, v) => {
    const x = (u - 0.5) * 2, ax = Math.abs(x)
    const baseHeart = Math.sin(Math.PI * clamp(0.05 + v * 0.95)) ** 0.65 * (1.15 - v * 0.35)
    const lobeMod = lobes === 3 ? 1 + 0.32 * Math.exp(-((v - 0.45) ** 2) * 18) * ax : lobes === 5 ? 1 + 0.36 * Math.sin(v * Math.PI * 2.5) ** 2 * ax : 1
    const w = wide * 0.52 * baseHeart * lobeMod * (1 - smooth(0.86, 1, v) * 0.85) + 0.015
    const y = 0.12 + v - 0.12 * (1 - v) * ax * ax
    const palmVein = Math.exp(-x * x * 24) * 0.05 + Math.exp(-((ax - v * 0.72) ** 2) * 40) * 0.035 * smooth(0.1, 0.7, v)
    const z = ax * ax * w * cup + v * v * style.curl * 0.24 + palmVein
    return [x * w, y, z]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const x = Math.abs((u - 0.5) * 2)
      const mid = 1 - smooth(0, 0.14, x)
      const palm = Math.exp(-((x - v * 0.72) ** 2) * 55) * smooth(0.08, 0.85, v) * 0.85
      const rib = Math.abs(Math.sin((v * style.veins - x * 0.85) * Math.PI)) ** 16 * (1 - x * 0.55) * 0.6
      const edge = smooth(0.84, 1, x) * 0.45
      const veinGlow = clamp(mid * 0.78 + palm * 0.65 + rib * 0.45 + edge * 0.3)
      const c = pal.leafAt(clamp(0.16 + tone + v * 0.52 + x * 0.22))
      m.flex(0.14, v, phase).skin(0.76, 0.52).ink(ctx.mark(c, m.world(p), v), 0.68 + 0.32 * v).glow(pal.glow, veinGlow * ctx.lit)
    },
  })
  m.at()
}

/** Tiny clinging rootlet holdfast pad anchoring a vine stem flush against stone. */
export function holdfast(ctx, m, p, n, dir, r, phase) {
  const { pal } = ctx, side = norm(cross(n, dir)), f = frame(mad(p, n, r * 0.12), n, side)
  m.at(f, r).bind(0, phase)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4 + 0.12) * TAU
    turned(m, [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3], norm([Math.cos(a) * 1.4, 0.25, Math.sin(a) * 1.4]), 0.45, [[0.6, 0], [0.4, 1.8], [0, 3.2]], {
      sides: 4, paint: v => m.flex(0).skin(0.3, 0.4).ink(pal.stemAt(0.15 + v * 0.3), 0.55).glow(pal.glow, (1 - v) * 0.3 * ctx.lit),
    })
  }
  m.at()
}

// ============================================================================
// STONEBLOOM: desert boulders, resurrection rosettes, crusts & desert cups
// ============================================================================

/** Sculpted desert boulders for stoneblooms: dome, crag, split monolith, or terraced shelf. */
export function stoneBoulder(H, rng, kind) {
  const o = rng.range(0, 80), R = H * rng.range(0.46, 0.56)
  let f, min, max
  if (kind === 'split') {
    const sx = 1.12, sy = 0.78, sz = 0.92, gap = R * 0.14
    f = (x, y, z) => {
      const cy = R * 0.42
      const base = (Math.hypot(x / sx, (y - cy) / sy, z / sz) - R) * 0.72
      const crack = -(Math.abs(x + Math.sin(z / R * 2.5 + o) * R * 0.12) - gap * smooth(R * 0.18, R * 0.95, y))
      const rock = smax(base, Math.min(crack, y - R * 0.22), R * 0.06)
      return rock + fbm(x / R * 3.2 + o, y / R * 4.5, z / R * 3.2, 4) * R * 0.1
    }
    min = [-R * sx * 1.3, 0, -R * sz * 1.3]; max = [R * sx * 1.3, R * 1.35, R * sz * 1.3]
  } else if (kind === 'crag') {
    const lean = rng.range(-0.18, 0.18)
    f = (x, y, z) => {
      const t = clamp(y / (R * 1.5)), cx = lean * R * t, cy = R * 0.58
      const base = (Math.hypot((x - cx) / 0.82, (y - cy) / 1.1, z / 0.74) - R * 0.92) * 0.72
      const strata = Math.sin(y / R * 9 + o) * R * 0.045
      return base + strata + fbm(x / R * 3 + o, y / R * 2.5, z / R * 3, 4) * R * 0.12
    }
    min = [-R * 1.15, 0, -R * 1.05]; max = [R * 1.15, R * 1.72, R * 1.05]
  } else if (kind === 'shelf') {
    const offX = R * 0.45 * rng.sign(), offZ = R * 0.24 * rng.sign()
    f = (x, y, z) => {
      const a = (Math.hypot(x / 1.25, (y - R * 0.26) / 0.55, z / 1.05) - R * 0.95) * 0.55
      const b = (Math.hypot((x - offX) / 0.82, (y - R * 0.62) / 0.52, (z - offZ) / 0.78) - R * 0.65) * 0.52
      return smin(a, b, R * 0.18) + fbm(x / R * 3.6 + o, y / R * 5, z / R * 3.6, 4) * R * 0.08
    }
    min = [-R * 1.45, 0, -R * 1.3]; max = [R * 1.45, R * 1.28, R * 1.3]
  } else {
    const sx = rng.range(0.95, 1.25), sy = rng.range(0.68, 0.92), sz = rng.range(0.85, 1.12)
    f = (x, y, z) => (Math.hypot(x / sx, (y - R * 0.36) / sy, z / sz) - R) * 0.68 + fbm(x / R * 3.2 + o, y / R * 3.8, z / R * 3.2, 4) * R * 0.11
    min = [-R * sx * 1.28, 0, -R * sz * 1.28]; max = [R * sx * 1.28, R * (0.4 + sy * 1.15), R * sz * 1.28]
  }
  return { f, pull: sdfPull(f, R), min, max, R, o }
}

/** Resurrection plant rosette: curls tight into an armored dry cage-ball at open = 0, unfurls wide and glowing at open = 1. */
export function resurrectRosette(ctx, m, p, n, R, open, { fronds = 28, phase = 0 } = {}) {
  const { pal, rng } = ctx, f = frame(p, n), k = ctx.count(fronds) + 6
  const nu = ctx.detail > 0.35 ? 6 : 4, nv = ctx.detail > 0.35 ? 11 : 6
  m.at(f, R).bind(0, phase)
  // Glowing dormant/awakened heart-eye at the rosette center.
  turned(m, [0, -0.04, 0], [0, 1, 0], 0.16 * (0.6 + 0.5 * open), PROFILES.bead, {
    sides: ctx.sides(8), paint: v => m.flex(0.03, v, phase).skin(0.7, 0.8).ink(pal.throat).glow(pal.glow2, (0.35 + 0.6 * open) * ctx.lit),
  })
  for (let i = 0; i < k; i++) {
    const q = Math.sqrt((i + 0.5) / k), a = i * GOLDEN + phase * 6, ca = Math.cos(a), sa = Math.sin(a), sx = -sa, sz = ca
    // Outer fronds open earlier than inner heart fronds; step-integrated arc curls cleanly into a cage dome when shut.
    const localOpen = clamp((open - (1 - q) * 0.34) / 0.66)
    const L = mix(0.55, 1.15, q) * rng.range(0.9, 1.1), W = mix(0.12, 0.22, q)
    const theta0 = mix(0.88 + q * 0.14, 1.02 + q * 0.44, localOpen)
    const totalTurn = mix(-2.25 * (1.08 - q * 0.16), mix(-0.12, 0.24, q), localOpen)
    const arc = []; let cr = q * 0.2 * (0.5 + 0.5 * open), cy = 0.03
    for (let j = 0; j <= nv; j++) {
      const v = j / nv, th = theta0 + totalTurn * (v ** 1.15), dr = Math.sin(th), dy = Math.cos(th)
      arc.push({ r: cr, y: cy, nr: -dy, ny: dr })
      cr = Math.max(0.015, cr + dr * (L / nv)); cy = Math.max(0.015, cy + dy * (L / nv))
    }
    surface(m, nu, nv, (u, v) => {
      const s = (u - 0.5) * 2, as = Math.abs(s), pt = arc[Math.round(v * nv)]
      const serrate = 1 + 0.24 * Math.abs(Math.sin(v * Math.PI * 6)) * smooth(0.15, 0.9, v)
      const w = W * Math.sin(Math.PI * clamp(0.08 + v * 0.9)) ** 0.72 * serrate
      const spoon = (as * as * 0.26 - (1 - as) * 0.14) * w
      const rad = pt.r + spoon * pt.nr, y = Math.max(0.01, pt.y + spoon * pt.ny)
      return [ca * rad + sx * s * w, y, sa * rad + sz * s * w]
    }, {
      thin: true,
      paint: (u, v) => {
        const as = Math.abs((u - 0.5) * 2), mid = 1 - smooth(0, 0.18, as), edge = smooth(0.75, 1, as)
        const dry = 1 - localOpen
        const fresh = pal.leafAt(clamp(0.18 + v * 0.75)), dryCol = pal.stemAt(clamp(0.08 + v * 0.45))
        const c = fresh.map((x, idx) => mix(x, dryCol[idx], dry * 0.72)).map((x, idx) => mix(x, pal.rim[idx], edge * 0.48))
        const lit = (mid * 0.65 + edge * 0.45) * (0.18 + 0.82 * localOpen) * smooth(0.08, 0.75, v)
        m.flex(0.12, v, a / TAU).skin(mix(0.25, 0.78, localOpen), mix(0.2, 0.55, localOpen)).ink(c, 0.45 + 0.55 * v).glow(mid > 0.5 ? pal.glow2 : pal.glow, lit * ctx.lit)
      },
    })
  }
  m.at()
}

/** Boulder-hugging lobed lichen crust with glowing growth margin and saucer apothecia discs. */
export function stoneCrust(ctx, m, p0, n0, R, pull, { lobes = 7, phase = 0 } = {}) {
  const { pal, rng } = ctx, f = frame(p0, n0), nu = ctx.k(24, 12), nv = ctx.k(7, 4), seed = phase * 33
  m.at().root(p0, n0, true); m.held = true; m.bind(0, phase)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, sc = 1 + 0.25 * Math.sin(a * lobes + seed) * smooth(0.2, 1, q) + 0.1 * Math.cos(a * (lobes * 2 - 1) - seed) * q
    const r = q * R * sc, guess = add(p0, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))
    const hit = pull(guess), curlLip = smooth(0.75, 1, q) * R * 0.09
    const pt = mad(hit.p, hit.n, R * 0.025 + curlLip)
    return [pt[0], Math.max(0.004, pt[1]), pt[2]]
  }, {
    loop: true, thin: true,
    paint: (u, v, wp) => {
      const q = 1 - v, rim = smooth(0.76, 1, q), [f1, f2] = cells(wp[0] / R * 5 + seed, wp[1] / R * 5, wp[2] / R * 5)
      const crack = smooth(0.14, 0.02, f2 - f1)
      const c = pal.discAt(clamp(0.16 + q * 0.76)).map((x, i) => mix(x * (1 - crack * 0.35), pal.rim[i], rim * 0.65))
      // Draped over the stone, it is pinned where it lies: it never beats across the rock or into its neighbours. Its rim lifts as one.
      m.root(wp, [0, 1, 0], false).flex(R * 0.03, q, phase).skin(0.45, 0.35).ink(ctx.mark(c, wp, q), 0.65 + 0.35 * q).glow(pal.glow, clamp(rim * 0.72 + crack * 0.25) * ctx.lit)
    },
  })
  // Tiny contrasting saucer-shaped apothecia fruiting discs studded across the crust.
  const k = ctx.count(7) + 2
  spiral(k, (i, q, a) => {
    if (q > 0.75) return
    const r = q * R * 0.72, hit = pull(add(p0, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))))
    if (hit.p[1] < 0.01) return
    const sz = R * rng.range(0.08, 0.15)
    turned(m, mad(hit.p, hit.n, R * 0.02), hit.n, sz, [[0.45, 0], [0.98, 0.32], [1, 0.54], [0.7, 0.62], [0, 0.58]], {
      sides: ctx.sides(7), paint: v => m.flex(0).skin(0.65, 0.78).ink(v > 0.6 ? pal.throat : pal.rim).glow(pal.glow2, (v > 0.55 ? 0.85 : 0.2) * ctx.lit),
    })
  })
  m.held = false; m.at()
}

/** Corrugated desert goblet cup cradling glossy glowing spore-eggs (bird's-nest / desert lichen cup). */
export function stoneCup(ctx, m, p, n, R, open, { phase = 0 } = {}) {
  const { pal, rng } = ctx, f = frame(p, n), ribs = 12
  m.at(f, R).bind(0, phase)
  const flare = mix(0.55, 1.18, open), hMax = mix(1.35, 1.05, open)
  surface(m, ctx.k(24, 12), ctx.k(10, 5), (u, v) => {
    const a = u * TAU, corr = 1 + 0.08 * Math.cos(a * ribs) * Math.sin(Math.PI * v)
    const r = (0.3 + v * 0.72 * flare - (1 - open) * 0.38 * smooth(0.68, 1, v)) * corr
    return [Math.cos(a) * r, v * hMax, Math.sin(a) * r]
  }, {
    loop: true, thin: true,
    paint: (u, v) => {
      const rib = Math.abs(Math.cos(u * TAU * ribs / 2)) ** 8, rim = smooth(0.8, 1, v)
      m.flex(0.08, v, u).skin(0.45, 0.38).ink(pal.backAt(clamp(0.15 + v * 0.8)), 0.5 + 0.5 * v).glow(pal.glow, (rim * 0.65 + rib * 0.25 * open) * ctx.lit)
    },
  })
  // Clutch of glossy glowing spore-eggs nestled inside the cup.
  const eggs = ctx.detail > 0.35 ? rng.int(3, 5) : 2
  for (let i = 0; i < eggs; i++) {
    const a = i / eggs * TAU + phase * 6, q = eggs > 1 ? 0.26 : 0
    turned(m, [Math.cos(a) * q, 0.28 + (i % 2) * 0.12, Math.sin(a) * q], norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), 0.24, PROFILES.ball, {
      sides: ctx.sides(8), paint: v => m.flex(0.04, 1, phase + i * 0.1).skin(0.75, 0.95, 0.45).ink(pal.tip).glow(pal.glow2, (0.55 + 0.4 * open) * ctx.lit),
    })
  }
  m.at()
}
