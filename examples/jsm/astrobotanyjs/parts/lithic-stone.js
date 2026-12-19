// Stone and mineral lithic families: Basaltpipes, Pumiceballs, Geyserhorns and Lichenrocks.
import { add, clamp, cross, curve, dist, GOLDEN, len, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { implicit, smax } from '../core/implicit.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { dropSpecks, even, foot, gasPlume, groundRoots, hexColumn, lithicPal, mixc, rigid, safeFrame, seal, stoneFlower, tint, UP } from './lithic.js'

// ---------------------------------------------------------------------------
// 5. BASALTPIPES — stepped clusters of crisp hexagonal basalt columns of many
//    heights, billowing vents of glowing gas surging from the active tops
// ---------------------------------------------------------------------------

/** Axial hex-grid position (q, r) in metres, rotated by a0. */
function hexPos(q, r, step, a0) {
  const x0 = step * (Math.sqrt(3) * q + Math.sqrt(3) * 0.5 * r)
  const z0 = step * 1.5 * r
  const ca = Math.cos(a0), sa = Math.sin(a0)
  return [x0 * ca - z0 * sa, 0, x0 * sa + z0 * ca]
}

export function buildBasaltpipe(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ organ: 3, amphitheatre: 2.8, fan: 2.8, twin: 2.4 }))
  const pal = lithicPal(ctx, 'basalt'), a0 = rng.range(0, TAU)
  const wantCols = clamp(Math.round(g.columns ?? 17), 10, 26)
  const step = clamp(H * g.girth * 0.72, H * 0.042, H * 0.095), colR = step * 0.89
  const activeShare = clamp(g.vents ?? 0.45, 0.25, 0.78), gasScale = clamp(g.plume ?? 1, 0.55, 1.5)
  const cols = [], hexTurn = a0 + Math.PI / 6
  let rootCenters = [{ p: [0, 0, 0], r: step * 1.35 }]

  if (plan === 'amphitheatre') {
    // Wide horseshoe basalt caldera stepping from low foreground causeway tiles up to soaring rear fumarole spires.
    const ring1 = [[0, 0]], ring2 = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
    const ring3 = [[2, 0], [2, -1], [2, -2], [1, -2], [0, -2], [-1, -1], [-2, 0], [-2, 1], [-2, 2], [-1, 2], [0, 2], [1, 1]]
    const all = [...ring1, ...ring2, ...ring3].slice(0, Math.min(19, wantCols))
    for (const [idx, [q, r]] of all.entries()) {
      const p = hexPos(q, r, step * 1.04, a0), d = Math.hypot(p[0], p[2]), ang = Math.atan2(p[2], p[0])
      const back = 0.5 + 0.5 * Math.cos(ang - a0)
      if (idx > 6 && back < 0.2) continue
      const h = idx === 0
        ? H * rng.range(0.16, 0.26)
        : H * mix(0.1, 0.96, back ** 1.35) * (d > step * 1.4 ? rng.range(0.7, 1.02) : rng.range(0.38, 0.68))
      const out = d > 1e-4 ? [p[0] / d, 0, p[2] / d] : [Math.cos(a0), 0, Math.sin(a0)]
      const tilt = d > step * 0.5 ? (0.04 + 0.16 * (h / H) * g.spread) : 0.02
      cols.push({
        p, r: colR * rng.range(0.94, 1.04), h: Math.max(H * 0.07, h),
        axis: norm(add(UP, mul(out, tilt))), active: idx === 0 || (h > H * 0.54 && rng.chance(activeShare + 0.18)),
        sides: idx % 5 === 0 ? 5 : 6, turn: hexTurn + rng.range(-0.04, 0.04),
      })
    }
  } else if (plan === 'fan') {
    // Dramatic radial basalt fan: hexagonal pillars splaying outward at geological cooling angles like a shattered lava rosette.
    const count = clamp(wantCols, 12, 20), X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    for (let i = 0; i < count; i++) {
      const u = i / Math.max(1, count - 1), row = (i % 3) - 1
      const spread = (u - 0.5) * 2
      const across = row * colR * 1.55, along = spread * colR * 3.4
      const p = [X[0] * along + Z[0] * across, 0, X[2] * along + Z[2] * across]
      const arch = Math.cos(spread * Math.PI * 0.44) ** 0.85 * (1 - Math.abs(row) * 0.26)
      const h = H * clamp(0.14 + arch * 0.84 * rng.range(0.82, 1.08), 0.09, 0.98)
      // Fan splay: outer pillars lean boldly outward in a dramatic sunburst crest.
      const tiltX = spread * mix(0.28, 0.52, g.spread), tiltZ = row * 0.14 * mix(0.5, 1.1, g.spread)
      const axis = norm(add(UP, add(mul(X, tiltX), mul(Z, tiltZ))))
      cols.push({
        p, r: colR * mix(0.84, 1.08, arch), h, axis,
        active: h > H * 0.55 && rng.chance(activeShare + 0.15), sides: i % 6 === 0 ? 5 : 6,
        turn: hexTurn + rng.range(-0.05, 0.05),
      })
    }
  } else if (plan === 'twin') {
    // Two bold asymmetric stepped basalt spire stacks linked by a low hexagonal causeway bridge.
    const sep = H * mix(0.28, 0.44, g.spread), X = [Math.cos(a0), 0, Math.sin(a0)]
    const centers = [
      { o: [-X[0] * sep * 0.48, 0, -X[2] * sep * 0.48], scale: 1.0 },
      { o: [X[0] * sep * 0.64, 0, X[2] * sep * 0.64], scale: rng.range(0.58, 0.74) },
    ]
    const cells2 = [[0, 0], [1, 0], [0, -1], [-1, 0], [-1, 1], [0, 1], [1, -1]]
    for (const [ci, C] of centers.entries()) {
      for (let i = 0; i < cells2.length; i++) {
        const [q, r] = cells2[i], off = hexPos(q, r, step * 1.02, a0 + ci * 0.3)
        const p = add(C.o, off), h = H * C.scale * (i === 0 ? 0.96 : mix(0.68, 0.16, (i - 1) / 6) * rng.range(0.84, 1.12))
        const d = len(off), out = d > 1e-4 ? mul(off, 1 / d) : UP
        cols.push({
          p, r: colR * (i === 0 ? 1.05 : rng.range(0.88, 1.0)), h: Math.max(H * 0.08, h),
          axis: norm(add(UP, mul(out, i ? 0.11 * g.spread : 0.04))),
          active: i === 0 || (i < 3 && rng.chance(activeShare)), sides: 6,
          turn: a0 + ci * 0.3 + Math.PI / 6 + rng.range(-0.03, 0.03),
        })
      }
    }
    for (let k = 1; k <= 4; k++) {
      const p = lerp(centers[0].o, centers[1].o, k / 5)
      cols.push({ p, r: colR * 0.94, h: H * rng.range(0.06, 0.15), axis: UP, active: false, sides: 6, turn: hexTurn })
    }
    rootCenters = centers.map(c => ({ p: c.o, r: step * 1.15 }))
  } else {
    // Organ: soaring asymmetric cathedral cluster stepping down steeply into a wide low causeway apron.
    const spiralHex = [[0, 0], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [2, 0], [1, 1], [0, 2], [-1, 2], [-2, 2], [-2, 1], [-2, 0], [-1, -1], [0, -2], [1, -2], [2, -2], [2, -1], [3, -1], [2, 1], [-1, 3], [-3, 1], [1, -3]]
    const peak = hexPos(0.45, -0.3, step, a0), n = Math.min(spiralHex.length, Math.max(15, wantCols))
    for (let i = 0; i < n; i++) {
      const [q, r] = spiralHex[i], p = hexPos(q, r, step * 1.01, a0), d = dist(p, peak)
      const falloff = Math.exp(-((d / (step * 2.15)) ** 1.6))
      const h = H * clamp((0.07 + 0.91 * falloff) * rng.range(0.74, 1.12), 0.07, 0.98)
      const out = Math.hypot(p[0], p[2]) > 1e-4 ? norm([p[0], 0, p[2]]) : [0, 0, 0]
      const tilt = clamp(Math.hypot(p[0], p[2]) / (step * 4.4), 0, 1) * 0.16 * g.spread
      cols.push({
        p, r: colR * rng.range(0.94, 1.04), h,
        axis: norm(add(UP, mul(out, tilt))),
        active: i === 0 || (h > H * 0.48 && rng.chance(activeShare)), sides: i % 7 === 0 ? 5 : 6,
        turn: hexTurn + rng.range(-0.03, 0.03),
      })
    }
  }

  // Ensure at least two active gas vents on every seed so the glowing gas plumes always read.
  const sorted = [...cols].sort((a, b) => b.h - a.h)
  for (let i = 0; i < Math.min(2, sorted.length); i++) sorted[i].active = true

  rootCenters.forEach((rc, i) => groundRoots(ctx, m, foot(rc.r, rc.p), {
    label: 'br' + i, share: rootCenters.length > 1 ? 0.55 : 1, stone: true, tone: pal.dark,
  }))
  const sink = Math.min(H * 0.018, colR * 0.25)
  cols.forEach((c, i) => {
    const joints = Math.max(2, Math.round(c.h / Math.max(0.09, c.r * 2.2)))
    const top = hexColumn(ctx, m, c.p, c.axis, c.r, c.h, {
      sides: c.sides, joints, active: c.active, seed: i * 3.7 + a0, pal, sink, tiltRim: rng.range(0.03, 0.13), turn: c.turn,
    })
    if (c.active) {
      const plumeH = clamp(c.r * rng.range(2.8, 4.8) * gasScale, H * 0.12, H * 0.48) + top.depth
      gasPlume(ctx.fork('gp' + i), m, mad(top.throat, top.axis, -top.depth * 0.06), top.axis, c.r * 0.88, plumeH, {
        pal, colorA: pal.gas, colorB: pal.hot, phase: i / cols.length, seed: i * 5.1 + a0,
        ribbons: 4, sway: 0.3, bend: 0.62, kind: 'gas',
      })
    }
  })
  m.at()
}

// ---------------------------------------------------------------------------
// 6. PUMICEBALLS — rough porous volcanic scoria/pumice spheres stacked on
//    faceted stone stalks, incandescent fire glowing deeply through the holes
// ---------------------------------------------------------------------------

/**
 * One perforated craggy volcanic pumice sphere with varied ragged 3D through-holes
 * carved via block-culled surface-nets over a blazing molten furnace core inside.
 */
function pumiceSphere(ctx, m, center, R, { pal, holes = 14, seed = 0, flex = 0, phase = 0, skipTop = false, skipDir = null } = {}) {
  const { rng, height: H, lit } = ctx, sy = 0.94
  const flAt = (x, y, z) => typeof flex === 'function' ? flex(x, y, z) : flex

  // 1. Inner blazing molten magma furnace core recessed cleanly behind the porous pumice wall so every tunnel reveals fire.
  const innerK = ctx.detail < 0.35 ? 0.68 : 0.74
  const coreR = ctx.detail < 0.35 ? R * 0.66 : R * 0.71
  m.at().bind(flAt(center[0], center[1], center[2]), phase)
  rigid(m, () => {
    surface(m, ctx.k(20, 10), ctx.k(12, 6), (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      const dx = Math.cos(a) * sb, dy = -Math.cos(b), dz = Math.sin(a) * sb
      const r = coreR * (1 + 0.04 * fbm(dx * 3 + seed, dy * 3, dz * 3, 2))
      return [center[0] + dx * r, center[1] + dy * r * sy, center[2] + dz * r]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const [c1, c2] = cells(p[0] / R * 4.8 + seed, p[1] / R * 4.8, p[2] / R * 4.8)
        const vein = smooth(0.24, 0.02, c2 - c1)
        const hot = clamp(0.48 + 0.52 * vein + 0.18 * Math.sin(v * Math.PI))
        const col = mixc(pal.fire, pal.hot, smooth(0.42, 0.94, hot))
        m.flex(0, v, phase).skin(0.82, 0.35, 0.04).ink(col, 1)
          .glow(hot > 0.68 ? pal.hot : pal.fire, (0.82 + 0.18 * hot) * lit)
      },
    })
  }, flex, phase)

  // 2. Real radial through-hole tunnels punching cleanly from outside through the pumice wall to the molten core,
  //    plus shallower volcanic gas vesicles (pits) across the matte scoria skin.
  const through = [], pits = []
  const addTunnel = (dir, hr) => {
    const sDir = [dir[0], dir[1] * sy, dir[2]]
    const a = mad(center, sDir, R * 0.54), b = mad(center, sDir, R * 1.16)
    const ab = sub(b, a), l2 = Math.max(1e-9, ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)
    through.push({ a, ab, l2, m: lerp(a, b, 0.5), r: hr, reach: Math.sqrt(l2) * 0.5 + hr * 1.05 })
  }
  const nh = clamp(Math.round(holes), 10, 20)
  for (let i = 0; i < nh; i++) {
    const y = 1 - (i + 0.5) / nh * 2, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + seed
    const d = norm([Math.cos(a) * rr + rng.range(-0.16, 0.16), y + rng.range(-0.14, 0.14), Math.sin(a) * rr + rng.range(-0.16, 0.16)])
    if (d[1] < -0.68 || (skipTop && d[1] > 0.7)) continue
    if (skipDir && d[0] * skipDir[0] + d[1] * skipDir[1] + d[2] * skipDir[2] > 0.72) continue
    const big = i % 3 === 0
    const hr = R * (big ? rng.range(0.18, 0.24) : rng.range(0.11, 0.16))
    const hc = mad(center, [d[0], d[1] * sy, d[2]], R * 0.88)
    if (through.some(o => dist(o.m, hc) < (o.r + hr) * 1.24)) continue
    addTunnel(d, hr)
    // Pair large pores with a slightly offset companion tunnel so vents read as ragged volcanic blowholes, not drilled circles.
    if (big) {
      const side = norm(cross(d, Math.abs(d[1]) < 0.8 ? UP : [1, 0, 0]))
      const d2 = norm(add(d, add(mul(side, rng.range(0.16, 0.24)), mul(cross(d, side), rng.range(-0.12, 0.12)))))
      addTunnel(d2, hr * rng.range(0.62, 0.76))
    }
  }
  for (let i = 0; i < 20; i++) {
    const y = 1 - (i + 0.5) / 20 * 2, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN * 1.7 + seed + 2
    const d = [Math.cos(a) * rr, y, Math.sin(a) * rr]
    if (d[1] < -0.76) continue
    pits.push({ c: mad(center, [d[0], d[1] * sy, d[2]], R * 1.05), r: R * rng.range(0.085, 0.155) })
  }

  // 3. Perforated craggy pumice shell via block-culled surface nets (matte rough volcanic scoria outside, heated fire-lit pores inside).
  const cell = Math.max(H * 0.0082, R / (ctx.detail > 0.7 ? 9.4 : ctx.detail > 0.35 ? 6.6 : 5.2))
  const pad = R * 1.15, lo = [center[0] - pad, Math.max(-H * 0.01, center[1] - pad * sy), center[2] - pad]
  const hi = [center[0] + pad, center[1] + pad * sy, center[2] + pad]
  const cutH = R * 0.1, cutP = R * 0.075, sH = R * 0.042, sP = R * 0.024, sShell = R * 0.036
  const cx = center[0], cy = center[1], cz = center[2], invSy = 1 / sy, invR = 1 / R

  const fromV = m.n, fromT = m.solid.length
  m.at().bind(flAt(cx, cy, cz), phase)
  implicit(m, {
    min: lo, max: hi, cell,
    near(x, y, z, Q) {
      const d = Math.hypot(x - cx, (y - cy) * invSy, z - cz), q = Q * invSy
      if (d - R * 1.18 >= q || d + q <= R * (innerK - 0.16)) return null
      // Pre-cull radial tunnels and pits to this 8x8x8 block so inner evaluation checks only 0–3 shapes.
      const lH = [], lP = []
      for (const h of through) if (Math.hypot(x - h.m[0], y - h.m[1], z - h.m[2]) < h.reach + Q + cutH) lH.push(h)
      for (const p of pits) if (Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) < p.r + Q + cutP) lP.push(p)
      return (px, py, pz) => {
        const dx = px - cx, dy = (py - cy) * invSy, dz = pz - cz
        const rad = Math.hypot(dx, dy, dz)
        if (rad > R * 1.18 + cell * 2) return rad - R
        const rough = Math.abs(rad - R) < R * 0.34 ? R * 0.064 * fbm(dx * invR * 3.8 + seed, dy * invR * 3.8, dz * invR * 3.8, 2) : 0
        let d0 = smax(rad - (R + rough), (R * innerK + rough * 0.45) - rad, sShell)
        for (let i = 0; i < lH.length; i++) {
          const h = lH[i], ex = px - h.a[0], ey = py - h.a[1], ez = pz - h.a[2]
          const t = clamp((ex * h.ab[0] + ey * h.ab[1] + ez * h.ab[2]) / h.l2)
          const hd = Math.hypot(ex - h.ab[0] * t, ey - h.ab[1] * t, ez - h.ab[2] * t) - h.r * (0.86 + 0.18 * t)
          if (hd < cutH) d0 = smax(d0, -hd, sH)
        }
        for (let i = 0; i < lP.length; i++) {
          const p = lP[i], hd = Math.hypot(px - p.c[0], py - p.c[1], pz - p.c[2]) - p.r
          if (hd < cutP) d0 = smax(d0, -hd, sP)
        }
        return d0
      }
    },
    write(x, y, z, nx, ny, nz) {
      const dx = x - cx, dy = (y - cy) * invSy, dz = z - cz
      const q = Math.hypot(dx, dy, dz) * invR
      const [c1] = cells(x * invR * 8.5 + seed, y * invR * 8.5, z * invR * 8.5)
      const microPit = smooth(0.38, 0.08, c1)
      const n = fbm(x * invR * 4.5 + seed, y * invR * 4.5, z * invR * 4.5, 2)
      // Dry matte porous volcanic scoria outside; furnace-lit orange-red glow along the inner tunnel walls.
      const inside = smooth(0.95, 0.76, q)
      const outerC = mixc(mixc(pal.ash, pal.pale, clamp(0.35 + n * 0.65 + 0.22 * ny)), pal.pit, microPit * 0.68)
      const rimC = mixc(pal.pit, mixc(pal.fire, pal.hot, smooth(0.55, 1, inside)), inside * 0.92)
      const col = mixc(outerC, rimC, smooth(0.08, 0.72, inside))
      const marked = mixc(col, ctx.mark(col, [x, y, z], clamp(y / H)), 0.16)
      m.root([x, y, z], UP, false).bind(flAt(x, y, z), phase).flex(0, clamp(y / H), phase)
        .skin(0.02 + inside * 0.48, 0.06 + inside * 0.12, 0)
        .ink(marked, ctx.ground([x, y, z]) * (0.52 + 0.48 * smooth(-0.7, 0.7, ny)) * (1 - microPit * 0.42))
        .glow(inside > 0.75 ? pal.hot : pal.fire, inside * inside * 0.92 * lit)
    },
  })
  dropSpecks(m, fromV, fromT, 20)
  m.at()
}

/** Craggy faceted stone stalk with rocky basal footing and flared stone socket collar cradling a pumice sphere. */
function stoneStalk(ctx, m, pts, r0, r1, pal, { flex = 0, phase = 0, collarAt = null, collarDir = UP, collarR = 0, footPlinth = false, endPlinth = false } = {}) {
  const P = even(pts, Math.max(8, pts.length - 1)), tri = m.solid.length
  const f0 = typeof flex === 'function' ? flex(P[0][0], P[0][1], P[0][2]) : flex
  m.at().bind(f0, phase)
  rigid(m, () => {
    tube(m, P, {
      keepRoot: true, sides: 12, facets: 6, cap: 'round',
      radius: t => mix(r0, r1, t ** 0.8) * (1 + 0.5 * Math.exp(-t * 12) + 0.18 * smooth(0.78, 1, t) + 0.08 * Math.sin(t * 22)),
      section: (a, t) => 1 + 0.09 * Math.cos(a * 6 + t * 4),
      paint: (t, a, p) => {
        const flute = 0.5 + 0.5 * Math.cos(a * 6 + t * 4)
        const heat = smooth(0.76, 1, t) * (1 - flute) * 0.52
        const rock = mixc(pal.pit, pal.ash, 0.28 + flute * 0.48 + t * 0.16)
        const c = mixc(mixc(rock, ctx.mark(rock, p, t), 0.15), pal.fire, heat)
        m.flex(0).skin(0.02 + heat * 0.35, 0.12, 0).ink(c, ctx.ground(p) * (0.58 + 0.42 * flute)).glow(pal.fire, heat * 0.65 * ctx.lit)
      },
    })
    seal(m, tri)
    // Craggy angular stone plinth anchoring grounded stalk feet solidly into the earth.
    const plinth = (at, rad) => {
      turned(m, [at[0], -ctx.height * 0.012, at[2]], UP, rad, [[0, 0], [1.45, 0.04], [1.35, 0.36], [1.05, 0.72], [0.65, 1.05], [0, 1.15]], {
        sides: 6, section: a => 1 + 0.16 * Math.sin(a * 3 + at[0] * 7),
        paint: v => m.flex(0).skin(0.02, 0.1, 0).ink(mixc(pal.pit, pal.ash, 0.22 + 0.5 * v), 0.55 + 0.45 * v).glow(),
      })
    }
    if (footPlinth) plinth(P[0], r0 * 1.25)
    if (endPlinth) plinth(P[P.length - 1], r1 * 1.25)
    if (collarAt && collarR > 0) {
      const f = safeFrame(collarAt, collarDir)
      m.at(f, collarR)
      turned(m, [0, -0.35, 0], UP, 1, [[0, 0], [0.64, 0.08], [0.94, 0.45], [1.16, 0.85], [0.96, 1.02], [0.45, 0.65], [0, 0.55]], {
        sides: 8, section: a => 1 + 0.11 * Math.cos(a * 6),
        paint: v => {
          const rim = smooth(0.55, 0.88, v)
          m.flex(0).skin(0.03, 0.14, 0).ink(mixc(pal.pit, pal.ash, 0.25 + 0.48 * rim), 0.6 + 0.4 * rim).glow(pal.fire, smooth(0.75, 1, v) * 0.42 * ctx.lit)
        },
      })
      m.at()
    }
  }, flex, phase)
  m.at()
}

export function buildPumiceball(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cairn: 3.2, candelabra: 2.8, clump: 2.6, arch: 2.2 }))
  const pal = lithicPal(ctx, 'pumice'), a0 = rng.range(0, TAU)
  const holes = clamp(Math.round(g.holes * 10 + 10), 10, 20), sz = clamp(g.tipSize ?? 1, 0.78, 1.3)
  const sr = clamp(H * g.girth, H * 0.028, H * 0.066)
  const flexOf = (x, y) => clamp(y / H) * 0.032

  if (plan === 'cairn') {
    // Tall balanced volcanic cairn of 3–4 graduated craggy pumice spheres stacked on faceted stone stalks.
    groundRoots(ctx, m, foot(sr * 1.4), { stone: true, tone: pal.pit })
    const tiers = clamp(Math.round(g.arms ?? 4), 3, 4)
    const R0 = H * mix(0.2, 0.16, (tiers - 3) / 2) * sz
    let curY = H * 0.14, curX = 0, curZ = 0, prevR = 0
    for (let i = 0; i < tiers; i++) {
      const q = i / Math.max(1, tiers - 1), R = R0 * mix(1.06, 0.54, q) * rng.range(0.92, 1.08)
      const driftA = a0 + i * 2.1, off = i === 0 ? 0 : R * rng.range(0.18, 0.36)
      const nx = curX + Math.cos(driftA) * off, nz = curZ + Math.sin(driftA) * off
      const neckH = i === 0 ? curY : prevR * 0.86 + R * 0.84 + H * rng.range(0.05, 0.09)
      const startP = i === 0 ? [0, -H * 0.015, 0] : [curX, curY + prevR * 0.58, curZ]
      const c = [nx, i === 0 ? curY + R * 0.85 : curY + neckH, nz]
      const colAt = [nx, c[1] - R * 0.82, nz]
      const stalkPts = curve([startP, lerp(startP, colAt, 0.5), [nx, c[1] - R * 0.32, nz]], 8)
      stoneStalk(ctx, m, stalkPts, sr * mix(1.25, 0.65, q), sr * mix(0.92, 0.52, q), pal, {
        flex: flexOf, phase: 0.1, collarAt: colAt, collarDir: norm(sub(c, startP)), collarR: R * 0.44, footPlinth: i === 0,
      })
      const sideBud = i === 0 && rng.chance(0.8)
      const ba = a0 + Math.PI * 0.75, budDir = norm([Math.cos(ba) * 0.85, 0.52, Math.sin(ba) * 0.85])
      pumiceSphere(ctx.fork('pb' + i), m, c, R, { pal, holes, seed: i * 4.7 + a0, flex: flexOf, phase: 0.1, skipTop: i < tiers - 1, skipDir: sideBud ? budDir : null })
      if (sideBud) {
        const br = R * rng.range(0.48, 0.62)
        const bc = mad(c, budDir, R + br + H * 0.055), bCol = mad(bc, budDir, -br * 0.8)
        stoneStalk(ctx, m, [c, lerp(c, bCol, 0.5), mad(bc, budDir, -br * 0.25)], sr * 0.62, sr * 0.44, pal, {
          flex: flexOf, phase: 0.1, collarAt: bCol, collarDir: budDir, collarR: br * 0.44,
        })
        pumiceSphere(ctx.fork('pbs'), m, bc, br, { pal, holes: Math.max(10, holes - 3), seed: a0 + 19, flex: flexOf, phase: 0.1 })
      }
      curX = nx; curY = c[1]; curZ = nz; prevR = R
    }
  } else if (plan === 'candelabra') {
    groundRoots(ctx, m, foot(sr * 1.4), { stone: true, tone: pal.pit })
    const trunkH = H * 0.34, forkP = [0, trunkH, 0]
    stoneStalk(ctx, m, [[0, -H * 0.015, 0], [0, trunkH * 0.5, 0], forkP], sr * 1.4, sr * 1.05, pal, { flex: flexOf, phase: 0.1, footPlinth: true })
    const k = clamp(Math.round(g.arms ?? 3), 3, 4)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.2, 0.2), out = [Math.cos(a), 0, Math.sin(a)]
      const sp = H * mix(0.22, 0.36, g.spread), R = H * mix(0.16, 0.12, i / k) * sz
      const c = [out[0] * sp, H * rng.range(0.56, 0.78), out[2] * sp], colAt = [c[0], c[1] - R * 0.82, c[2]]
      const pts = curve([forkP, [out[0] * sp * 0.55, trunkH + (c[1] - trunkH) * 0.3, out[2] * sp * 0.55], colAt, [c[0], c[1] - R * 0.3, c[2]]], 10)
      stoneStalk(ctx, m, pts, sr * 0.88, sr * 0.58, pal, { flex: flexOf, phase: 0.1, collarAt: colAt, collarDir: UP, collarR: R * 0.45 })
      const stack = i === 0
      pumiceSphere(ctx.fork('pc' + i), m, c, R, { pal, holes, seed: i * 5.3 + a0, flex: flexOf, phase: 0.1, skipTop: stack })
      if (stack) {
        const R2 = R * 0.62, c2 = [c[0] + out[0] * R * 0.2, c[1] + R * 0.9 + R2 * 0.85 + H * 0.05, c[2] + out[2] * R * 0.2]
        const col2 = [c2[0], c2[1] - R2 * 0.82, c2[2]]
        stoneStalk(ctx, m, [[c[0], c[1] + R * 0.55, c[2]], col2, [c2[0], c2[1] - R2 * 0.3, c2[2]]], sr * 0.5, sr * 0.4, pal, { flex: flexOf, phase: 0.1, collarAt: col2, collarDir: UP, collarR: R2 * 0.45 })
        pumiceSphere(ctx.fork('pcTop'), m, c2, R2, { pal, holes: Math.max(10, holes - 3), seed: a0 + 27, flex: flexOf, phase: 0.1 })
      }
    }
  } else if (plan === 'arch') {
    // Rugged volcanic stone arch anchored on twin craggy rock plinths, carrying 4 graduated glowing pumice spheres.
    const span = H * mix(0.38, 0.54, g.spread), hMax = H * 0.48, X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    for (const sg of [-1, 1]) {
      groundRoots(ctx, m, foot(sr * 1.15, [X[0] * sg * span, 0, X[2] * sg * span]), { label: 'pr' + sg, share: 0.55, stone: true, tone: pal.pit })
    }
    const archPts = curve([
      [-X[0] * span, -H * 0.015, -X[2] * span],
      add(mul(X, -span * 0.56), [0, hMax * 0.86, 0]),
      add(mul(Z, H * 0.06), [0, hMax, 0]),
      add(mul(X, span * 0.58), [0, hMax * 0.78, 0]),
      [X[0] * span, -H * 0.015, X[2] * span],
    ], 18)
    stoneStalk(ctx, m, archPts, sr * 1.2, sr * 1.05, pal, { flex: flexOf, phase: 0.1, footPlinth: true, endPlinth: true })
    const k = 4
    for (let i = 0; i < k; i++) {
      const t = mix(0.22, 0.78, i / (k - 1)), bp = archPts[Math.round(t * (archPts.length - 1))]
      const R = H * mix(0.11, 0.18, Math.sin(Math.PI * t)) * sz
      const pedH = H * rng.range(0.08, 0.16), c = [bp[0], bp[1] + pedH + R * 0.85, bp[2]]
      const colAt = [bp[0], c[1] - R * 0.8, bp[2]]
      stoneStalk(ctx, m, [[bp[0], bp[1] - sr * 0.2, bp[2]], colAt, [bp[0], c[1] - R * 0.25, bp[2]]], sr * 0.72, sr * 0.54, pal, {
        flex: flexOf, phase: 0.1, collarAt: colAt, collarDir: UP, collarR: R * 0.46,
      })
      pumiceSphere(ctx.fork('pa' + i), m, c, R, { pal, holes, seed: i * 4.1 + a0, flex: flexOf, phase: 0.1 })
    }
  } else {
    groundRoots(ctx, m, foot(sr * 1.6), { stone: true, tone: pal.pit })
    const k = clamp(Math.round(g.arms ?? 4) + 1, 4, 5), placed = []
    for (let i = 0; i < k; i++) {
      const q = i / Math.max(1, k - 1), R = H * (i === 0 ? 0.18 : mix(0.15, 0.10, q)) * sz
      let put = null
      for (let tries = 0; tries < 10 && !put; tries++) {
        const a = a0 + i * GOLDEN + tries * 0.45, sp = i === 0 ? H * 0.03 : H * mix(0.18, 0.38, q) * mix(0.75, 1.15, g.spread) + tries * H * 0.03
        const h = H * (i === 0 ? 0.62 : mix(0.54, 0.26, q) * rng.range(0.88, 1.12))
        const c = [Math.cos(a) * sp, Math.max(R * 1.45, h), Math.sin(a) * sp]
        if (placed.every(o => dist(o.c, c) > o.R + R + H * 0.045)) put = { a, sp, c, R }
      }
      if (!put) continue
      placed.push(put)
      const { a, sp, c } = put, base = [Math.cos(a) * sp * 0.35, -H * 0.015, Math.sin(a) * sp * 0.35]
      const colAt = [c[0], c[1] - R * 0.82, c[2]]
      stoneStalk(ctx, m, curve([base, lerp(base, colAt, 0.5), [c[0], c[1] - R * 0.3, c[2]]], 10), sr * mix(1.15, 0.72, q), sr * 0.56, pal, {
        flex: flexOf, phase: 0.1, collarAt: colAt, collarDir: UP, collarR: R * 0.44, footPlinth: i < 2,
      })
      pumiceSphere(ctx.fork('pl' + i), m, c, R, { pal, holes, seed: i * 5.9 + a0, flex: flexOf, phase: 0.1, skipTop: i === 0 })
      if (i === 0) {
        const R2 = R * 0.58, c2 = [c[0] + Math.cos(a0) * R * 0.15, c[1] + R * 0.9 + R2 * 0.85 + H * 0.045, c[2] + Math.sin(a0) * R * 0.15]
        const col2 = [c2[0], c2[1] - R2 * 0.8, c2[2]]
        stoneStalk(ctx, m, [[c[0], c[1] + R * 0.55, c[2]], col2, [c2[0], c2[1] - R2 * 0.3, c2[2]]], sr * 0.5, sr * 0.38, pal, { flex: flexOf, phase: 0.1, collarAt: col2, collarDir: UP, collarR: R2 * 0.45 })
        pumiceSphere(ctx.fork('plTop'), m, c2, R2, { pal, holes: Math.max(10, holes - 3), seed: a0 + 31, flex: flexOf, phase: 0.1 })
      }
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 7. GEYSERHORNS — sweeping curved horn-shaped stone with organic fluted
//    travertine mineral terraces, pulsing steam light rising out of the mouth
// ---------------------------------------------------------------------------

/**
 * One watertight curved horn-shaped stone with deeply sculpted scalloped travertine terraces,
 * rounded fluted dripstone rimstone cascades hugging its belly, and a billowing luminous steam plume.
 */
function geyserHorn(ctx, m, pts, r0, rMouth, { pal, tiers = 8, shelf = 0.28, seed = 0, steamScale = 1, phase = 0 } = {}) {
  const { rng, height: H, lit } = ctx
  const P = even(pts, ctx.k(Math.max(66, tiers * 8), 22)), fs = frames(P), N = P.length - 1
  const mouthF = fs[N], rimW = rMouth * 0.2, rIn = rMouth * 0.7
  // Closed profile: bottom pole -> sweeping tapered-then-flared horn -> thick scalloped lip -> glowing deep throat -> floor pole.
  const rows = []
  rows.push({ f: { ...fs[0], o: [fs[0].o[0], Math.min(-H * 0.014, fs[0].o[1]), fs[0].o[2]] }, r: 0, zone: 0, s: 0 })
  for (let i = 0; i <= N; i++) {
    const s = i / N
    // True curved horn profile: broad grounded foot -> pinched expressive waist -> bold flared trumpet bell.
    const bell = mix(r0, rMouth, s ** 1.35) * (1 + 0.52 * Math.exp(-s * 10) - 0.24 * Math.sin(Math.PI * s) + 0.3 * smooth(0.72, 1, s))
    rows.push({ f: fs[i], r: bell, zone: 1, s })
  }
  rows.push({ f: { ...mouthF, o: mad(mouthF.o, mouthF.y, rimW * 0.55) }, r: rMouth * 1.24, zone: 2, s: 0.35 })
  rows.push({ f: { ...mouthF, o: mad(mouthF.o, mouthF.y, rimW * 0.85) }, r: rMouth * 1.02, zone: 2, s: 0.7 })
  rows.push({ f: { ...mouthF, o: mad(mouthF.o, mouthF.y, rimW * 0.4) }, r: rIn, zone: 2, s: 1 })
  for (let k = 1; k <= 4; k++) {
    const u = k / 4, idx = Math.max(2, Math.round(N * (1 - u * 0.34))), fr = fs[idx]
    rows.push({ f: fr, r: k === 4 ? 0 : rIn * mix(0.88, 0.32, u), zone: 3, s: u })
  }

  const nu = ctx.k(42, 18), nv = rows.length - 1, scallops = 7 + (Math.floor(seed * 3) % 4)
  const ptAt = (u, v) => {
    const row = rows[Math.round(v * nv)], a = u * TAU, fr = row.f
    const dir = add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a)))
    let rad = row.r, flatTop = 0, undercut = 0, bandId = 0, fluteV = 0
    if (row.zone === 1 && row.r > 0) {
      // Sculpted rounded travertine rimstone terraces with vertically fluted dripstone curtains beneath each lip.
      const env = smooth(0.04, 0.14, row.s) * smooth(0.98, 0.86, row.s)
      const hStep = row.s * tiers + 0.18 * Math.sin(a * 2 + seed)
      bandId = Math.floor(hStep)
      const ph = hStep - bandId
      const jut = ph < 0.76 ? (ph / 0.76) ** 1.65 : smooth(1, 0.76, ph) ** 0.75
      flatTop = smooth(0.72, 0.86, ph) * smooth(1, 0.92, ph)
      undercut = smooth(0.36, 0.02, ph)
      const sc = 0.76 + 0.24 * Math.sin(a * scallops + bandId * 1.7 + seed) ** 2
      fluteV = (0.5 + 0.5 * Math.cos(a * scallops * 3 + seed)) * (1 - flatTop)
      const drip = 1 + 0.075 * (fluteV - 0.5) * (0.4 + 0.6 * jut)
      rad = row.r * (drip + shelf * 1.15 * env * jut * sc)
    } else if (row.zone === 2) {
      rad = row.r * (1 + 0.055 * Math.sin(a * scallops + seed))
    }
    return { p: mad(fr.o, dir, rad), row, flatTop, undercut, bandId, fluteV }
  }

  m.at().bind(0, 0)
  rigid(m, () => {
    surface(m, nu, nv, (u, v) => ptAt(u, v).p, {
      loop: true,
      paint: (u, v) => {
        const { p, row, flatTop, undercut, bandId, fluteV } = ptAt(u, v)
        const n = fbm(p[0] / H * 10 + seed, p[1] / H * 10, p[2] / H * 10, 2)
        if (row.zone === 3) {
          const deep = smooth(0.05, 0.95, row.s)
          const c = mixc(pal.sinter, mixc(pal.steam, pal.hot, deep), 0.35 + 0.65 * deep)
          m.flex(0).skin(0.68, 0.55, 0.1).ink(c, 0.55 + 0.45 * deep).glow(deep > 0.5 ? pal.hot : pal.steam, (0.48 + 0.52 * deep) * lit)
        } else if (row.zone === 2) {
          const inner = smooth(0.3, 1, row.s)
          const c = mixc(pal.shelf, mixc(pal.steam, pal.hot, inner), inner * 0.72)
          m.flex(0).skin(0.18 + inner * 0.52, 0.78, 0.14).ink(c, 0.85 + 0.15 * row.s).glow(pal.steam, inner * 0.76 * lit)
        } else {
          // Layered mineral bands: warm cream travertine lips, ochre/amber sinter curtains, shadowed dark wet rock undercuts.
          const bandTone = 0.5 + 0.5 * Math.sin(bandId * 2.3 + seed)
          const rockC = mixc(pal.rock, pal.sinter, clamp(0.24 + row.s * 0.52 + n * 0.3 + fluteV * 0.15))
          const banded = mixc(rockC, pal.band, bandTone * 0.52 * smooth(0.08, 0.82, row.s))
          const col = mixc(tint(banded, 1 - undercut * 0.48), pal.shelf, flatTop * 0.85)
          const marked = mixc(col, ctx.mark(col, p, row.s), 0.2)
          const wetGlow = flatTop * smooth(0.42, 0.95, row.s) * 0.36
          m.flex(0).skin(0.04 + flatTop * 0.16, 0.18 + flatTop * 0.72, flatTop * 0.14)
            .ink(marked, ctx.ground(p) * (0.58 + 0.42 * (1 - undercut * 0.72)))
            .glow(pal.steam, wetGlow * lit)
        }
      },
    })
  }, 0, 0)

  // Organic thick fluted travertine rimstone terrace basins cascading smoothly down the horn belly (no flat spiky discs).
  const nBasins = Math.max(3, Math.round(tiers * 0.55))
  m.at().bind(0, 0)
  rigid(m, () => {
    for (let k = 0; k < nBasins; k++) {
      const s = mix(0.12, 0.74, k / Math.max(1, nBasins - 1))
      const idx = Math.round(s * N), fr = fs[idx]
      const rHorn = mix(r0, rMouth, s ** 1.35) * (1 + 0.45 * Math.exp(-s * 10) - 0.2 * Math.sin(Math.PI * s))
      const shelfR = rHorn * mix(1.38, 1.18, s) * (1 + shelf * 0.35), depth = Math.max(H * 0.032, rHorn * 0.62)
      const cy = Math.max(H * 0.015 + depth * 0.92, fr.o[1])
      // Bias cascading rimstone pools subtly toward the horn's outer lean so terraces step visibly down its flank.
      const hXZ = Math.hypot(fr.y[0], fr.y[2]), bx = hXZ > 0.05 ? fr.y[0] / hXZ * rHorn * 0.16 : 0, bz = hXZ > 0.05 ? fr.y[2] / hXZ * rHorn * 0.16 : 0
      // Deep rounded overhanging dripstone bowl profile: thick curved fluted underside -> rounded rim -> shallow mineral pool top.
      const bowlProf = [
        [0, -depth], [0.58, -depth * 0.88], [0.86, -depth * 0.52], [0.99, -depth * 0.14],
        [1.0, depth * 0.08], [0.91, depth * 0.18], [0.62, depth * 0.09], [0, depth * 0.07],
      ]
      const nuS = ctx.k(32, 14), nvS = bowlProf.length - 1, lobes = 5 + (k % 3)
      surface(m, nuS, nvS, (u, v) => {
        const a = u * TAU, q = bowlProf[Math.round(v * nvS)]
        const lob = 1 + 0.08 * Math.sin(a * lobes + seed + k * 2.1)
        const flute = v < 0.58 ? 1 + 0.055 * Math.cos(a * lobes * 3 + seed) * smooth(0, 0.35, v) : 1
        const rad = q[0] * shelfR * (q[0] > 0.4 ? lob * flute : 1)
        return [fr.o[0] + bx + Math.cos(a) * rad, Math.max(-H * 0.012, cy + q[1]), fr.o[2] + bz + Math.sin(a) * rad]
      }, {
        loop: true,
        paint: (u, v, p) => {
          const top = v > 0.54 && v < 0.9, rim = Math.abs(v - 0.62) < 0.12, pool = v > 0.68 && v < 0.95
          const fluteShade = 0.78 + 0.22 * Math.cos(u * TAU * lobes * 3 + seed)
          const underC = tint(mixc(pal.rock, mixc(pal.sinter, pal.band, (k % 2) * 0.45), 0.35 + v * 0.55), fluteShade * (0.65 + 0.35 * v))
          const topC = mixc(pal.shelf, pal.band, rim ? 0.36 : 0.14)
          m.flex(0).skin(pool ? 0.38 : 0.05, top ? 0.88 : 0.2, pool ? 0.16 : 0)
            .ink(top ? topC : underC, top ? 0.92 : 0.55 + 0.35 * v)
            .glow(pal.steam, (pool ? 0.46 : rim ? 0.22 : 0) * smooth(0.08, 0.85, s) * lit)
        },
      })
    }
  }, 0, 0)

  // Pulsing billowing steam light plume anchored deep inside the glowing throat floor.
  const throatIdx = Math.max(2, Math.round(N * (1 - 0.34))), throatP = mad(fs[throatIdx].o, mouthF.y, -rMouth * 0.08)
  const plumeL = clamp(rMouth * rng.range(2.8, 4.6) * steamScale, H * 0.2, H * 0.58) + dist(throatP, mouthF.o)
  gasPlume(ctx.fork('gs' + Math.round(seed * 10)), m, throatP, mouthF.y, rMouth * 0.92, plumeL, {
    pal, colorA: pal.steam, colorB: pal.hot, phase, seed: seed + 7.1, ribbons: 4, sway: 0.28, bend: 0.42, kind: 'steam',
  })
}

export function buildGeyserhorn(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cornucopia: 3, twin: 2.8, spiral: 2.6, cluster: 2.4 }))
  const pal = lithicPal(ctx, 'geyser'), a0 = rng.range(0, TAU)
  const tiers = clamp(Math.round(g.terraces ?? 8), 6, 12), shelf = clamp(g.shelf ?? 0.28, 0.16, 0.42)
  const steamScale = clamp(g.steam ?? 1, 0.6, 1.55)
  const r0 = clamp(H * g.girth, H * 0.085, H * 0.18)

  // Broad rounded stepped travertine sinter mound anchoring the horn(s) solidly into the ground.
  const baseR = r0 * (plan === 'cluster' ? 2.5 : plan === 'twin' ? 2.2 : 1.8)
  m.at().bind(0, 0)
  rigid(m, () => {
    const nu = ctx.k(32, 14), nv = ctx.k(10, 5), tri = m.solid.length
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, q = 1 - v
      const lob = 1 + 0.12 * Math.sin(a * 5 + a0) + 0.06 * Math.cos(a * 9 - a0)
      const stepY = Math.floor(v * 3) / 3 * 0.3 + v * 0.7
      const r = v === 1 ? 0 : baseR * q * lob
      const y = v === 0 ? -H * 0.015 : H * 0.11 * stepY
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const ledge = smooth(0.68, 0.94, (v * 3) % 1)
        const c = mixc(mixc(pal.rock, pal.sinter, 0.35 + v * 0.5), pal.shelf, ledge * 0.72)
        m.flex(0).skin(0.05, 0.2 + ledge * 0.58, 0).ink(c, ctx.ground(p)).glow()
      },
    })
    seal(m, tri)
  }, 0, 0)
  groundRoots(ctx, m, foot(baseR * 0.78), { stone: true, tone: pal.rock })

  const hornPts = (start, a, reach, h, bend, twist = 0) => {
    const X = [Math.cos(a), 0, Math.sin(a)], Z = [-X[2], 0, X[0]]
    return curve([
      [start[0], -H * 0.015, start[2]],
      add(start, add(mul(X, reach * 0.1), [0, h * 0.32, 0])),
      add(start, add(add(mul(X, reach * 0.58), mul(Z, reach * twist * 0.5)), [0, h * 0.68, 0])),
      add(start, add(add(mul(X, reach * (1.02 + bend * 0.24)), mul(Z, reach * twist)), [0, h * (0.98 - bend * 0.16), 0])),
    ], 22)
  }

  if (plan === 'twin') {
    const X = [Math.cos(a0), 0, Math.sin(a0)]
    const p1 = hornPts([-X[0] * r0 * 0.5, 0, -X[2] * r0 * 0.5], a0 + Math.PI, H * mix(0.32, 0.48, g.spread), H * 0.78, 0.26, 0.14)
    const p2 = hornPts([X[0] * r0 * 0.55, 0, X[2] * r0 * 0.55], a0 + 0.35, H * mix(0.26, 0.42, g.spread), H * rng.range(0.5, 0.64), 0.36, -0.18)
    geyserHorn(ctx, m, p1, r0 * 1.05, r0 * 1.24, { pal, tiers, shelf, seed: a0, steamScale, phase: 0.1 })
    geyserHorn(ctx, m, p2, r0 * 0.82, r0 * 0.96, { pal, tiers: Math.max(5, tiers - 2), shelf, seed: a0 + 4.3, steamScale: steamScale * 0.82, phase: 0.55 })
  } else if (plan === 'spiral') {
    // Bold sweeping helical ram's-horn travertine arch whose flared mouth opens cleanly skyward for the steam plume.
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]], R = H * 0.4, sr = Math.min(r0, H * 0.125)
    const pts = Array.from({ length: 24 }, (_, i) => {
      const t = i / 23, ang = mix(-0.12, 1.72, t)
      const rx = (1 - Math.cos(ang)) * R * 0.82 - Math.max(0, t - 0.55) ** 2 * R * 0.45
      const ry = Math.sin(ang) * R * 0.92 + t * H * 0.48
      const rz = Math.sin(t * Math.PI) * R * 0.46
      return [X[0] * rx + Z[0] * rz, i === 0 ? -H * 0.015 : Math.max(H * 0.02, ry), X[2] * rx + Z[2] * rz]
    })
    geyserHorn(ctx, m, pts, sr * 1.15, sr * 1.12, { pal, tiers: tiers + 2, shelf: shelf * 1.05, seed: a0, steamScale, phase: 0.2 })
  } else if (plan === 'cluster') {
    const k = clamp(Math.round(g.arms ?? 3), 3, 4)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.22, 0.22), q = i / Math.max(1, k - 1)
      const off = i === 0 ? 0 : r0 * rng.range(0.88, 1.38)
      const start = [Math.cos(a) * off, 0, Math.sin(a) * off]
      const h = H * (i === 0 ? 0.76 : mix(0.6, 0.36, q) * rng.range(0.88, 1.1))
      const pts = hornPts(start, a, H * mix(0.22, 0.38, g.spread) * (i ? 1 : 0.78), h, rng.range(0.18, 0.44), (i % 2 ? 1 : -1) * 0.14)
      geyserHorn(ctx, m, pts, r0 * mix(1.05, 0.68, q), r0 * mix(1.18, 0.82, q), {
        pal, tiers: Math.max(5, tiers - (i ? 2 : 0)), shelf, seed: a0 + i * 3.7, steamScale: steamScale * (i ? 0.78 : 1), phase: i / k,
      })
    }
  } else {
    // Cornucopia: one grand sweeping curved travertine horn + 1–2 baby bud-horns steaming beside its terraced foot.
    const pts = hornPts([0, 0, 0], a0, H * mix(0.34, 0.54, g.spread), H * 0.78, rng.range(0.24, 0.5), rng.range(-0.18, 0.18))
    geyserHorn(ctx, m, pts, r0 * 1.2, r0 * 1.38, { pal, tiers, shelf, seed: a0, steamScale, phase: 0.15 })
    const buds = rng.int(1, 2)
    for (let i = 0; i < buds; i++) {
      const a = a0 + Math.PI + (i ? 0.85 : -0.85), d = r0 * rng.range(1.1, 1.45)
      const bpts = hornPts([Math.cos(a) * d, 0, Math.sin(a) * d], a, H * 0.18, H * rng.range(0.24, 0.36), 0.32, 0.1)
      geyserHorn(ctx, m, bpts, r0 * 0.56, r0 * 0.68, {
        pal, tiers: 5, shelf: shelf * 0.85, seed: a0 + (i + 1) * 6.3, steamScale: steamScale * 0.65, phase: 0.45 + i * 0.25,
      })
    }
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 8. LICHENROCKS ('rot') — sharp angular cleaved boulders crusted with lit
//    map-lichens, layered foliose rosettes and hero chiseled stone flowers
// ---------------------------------------------------------------------------

/** Build a sharp, angular cleaved-granite boulder shape so lichen mats and stone flowers seat flush on it. */
function makeBoulderShape(rng, rx, ry, rz, seed) {
  // 10–12 crisp cleavage planes carve flat angular rock faces and weathered edges while keeping the underside full for grounding.
  const planes = Array.from({ length: rng.int(10, 12) }, (_, i) => {
    const a = i * GOLDEN + seed, y = rng.range(-0.22, 0.92), rr = Math.sqrt(Math.max(0.05, 1 - y * y))
    return { n: norm([Math.cos(a) * rr, y, Math.sin(a) * rr]), cut: rng.range(0.66, 0.86) }
  })
  return (dx, dy, dz) => {
    let k = 1.0
    for (const pl of planes) {
      const d = dx * pl.n[0] + dy * pl.n[1] + dz * pl.n[2]
      if (d > pl.cut) k = Math.min(k, (pl.cut + (d - pl.cut) * 0.12) / d)
    }
    const n1 = fbm(dx * 2.8 + seed, dy * 2.8, dz * 2.8, 3)
    const ridge = (1 - Math.abs(n1)) * 0.085
    const strata = 0.048 * Math.sin(dy * 11 + seed + n1 * 2.4)
    const s = k * (0.94 + strata + ridge)
    return [dx * rx * s, dy * ry * s, dz * rz * s]
  }
}

/** Draw one sharp-cleaved dark weathered boulder crusted with restrained luminous map-lichen colonies. */
function drawBoulder(ctx, m, center, rx, ry, rz, { pal, lichenAmt = 0.55, seed = 0, flatBottom = true, rot = 0 } = {}) {
  const { rng, height: H, lit } = ctx, shape = makeBoulderShape(rng, rx, ry, rz, seed)
  const ca = Math.cos(rot), sa = Math.sin(rot)
  const spinXZ = p => [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca]
  // Guarantee grounded boulders sink firmly below y = 0 regardless of random cleavage planes.
  if (flatBottom) {
    let low = shape(0, -1, 0)[1]
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU, s = shape(Math.cos(a) * 0.55, -0.835, Math.sin(a) * 0.55)[1]
      if (s < low) low = s
    }
    if (center[1] + low > -H * 0.014) center = [center[0], -low - H * 0.014, center[2]]
  }
  const nu = ctx.k(38, 16), nv = ctx.k(24, 11)
  const ptAt = (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const dx = Math.cos(a) * sb, dy = -Math.cos(b), dz = Math.sin(a) * sb
    const p = spinXZ(shape(dx, dy, dz))
    const wy = center[1] + p[1]
    return [center[0] + p[0], flatBottom ? Math.max(-H * 0.015, wy) : wy, center[2] + p[2]]
  }
  m.at().bind(0, 0)
  rigid(m, () => {
    surface(m, nu, nv, ptAt, {
      loop: true,
      paint: (u, v, p, n) => {
        const sc = Math.max(rx, ry, rz)
        const fn = fbm(p[0] / sc * 3.8 + seed, p[1] / sc * 3.8, p[2] / sc * 3.8, 3)
        const [c1, c2] = cells(p[0] / sc * 6.5 + seed, p[1] / sc * 6.5, p[2] / sc * 6.5)
        // High-contrast map-lichen crust on ~22–34% of upper faces: dark mossy interior + crisp glowing scalloped margin.
        const field = fn + 0.28 * n[1] - 0.22 + (lichenAmt - 0.5) * 0.36
        const patch = smooth(0.24, 0.34, field) * smooth(-0.15, 0.3, n[1])
        const rim = smooth(0.21, 0.3, field) * smooth(0.44, 0.28, field)
        const vein = smooth(0.11, 0.02, c2 - c1) * patch
        const rock = mixc(pal.slate, pal.stone, clamp(0.32 + fn * 0.65 + smooth(0.45, 0.92, n[1]) * 0.22))
        const rockPal = mixc(rock, pal.pale, smooth(0.65, 0.96, n[1]) * 0.24)
        const rockMarked = mixc(rockPal, ctx.mark(rockPal, p, clamp(p[1] / H)), 0.14)
        const lich = mixc(tint(pal.lichen, 0.72), pal.margin, clamp(rim * 1.5 + vein * 0.85))
        const col = mixc(rockMarked, lich, patch * 0.94)
        const glowAmt = clamp(rim * 0.96 + vein * 0.68 + patch * 0.14) * lit
        m.flex(0).skin(0.02 + patch * 0.28, 0.08 + rim * 0.22, 0)
          .ink(col, ctx.ground(p) * (0.52 + 0.48 * smooth(-0.7, 0.65, n[1])))
          .glow(rim > 0.35 ? pal.glow2 : pal.glow, glowAmt)
      },
    })
  }, 0, 0)
  return {
    center, rx, ry, rz, rot,
    onSurface(dir) {
      const d = norm(dir)
      const lx = d[0] * ca + d[2] * sa, lz = -d[0] * sa + d[2] * ca
      const off = spinXZ(shape(lx, d[1], lz))
      return { p: add(center, off), n: d }
    },
    inside(p) {
      const dx = p[0] - center[0], dy = p[1] - center[1], dz = p[2] - center[2]
      const lx = dx * ca + dz * sa, lz = -dx * sa + dz * ca
      return Math.hypot(lx / rx, dy / ry, lz / rz)
    },
  }
}

/** Multi-layered ruffled 3D foliose lichen cluster hugging a boulder face with curled lit lace margins & spore cups. */
function lichenRosette(ctx, m, boulder, dir, R, { pal, seed = 0 } = {}) {
  const { lit } = ctx, s = boulder.onSurface(dir), f = safeFrame(s.p, s.n)
  const lobes = 7 + (Math.floor(seed * 7) % 4)
  m.at().bind(0, 0)
  rigid(m, () => {
    // Two overlapping concentric deeply ruffled foliose lichen tiers conforming to the angular rock face.
    for (let tier = 0; tier < 2; tier++) {
      const tr = R * (tier === 0 ? 1 : 0.62), tLobes = tier === 0 ? lobes : Math.max(5, lobes - 2)
      const lift = tier === 0 ? 0 : R * 0.065, nu = ctx.k(tier === 0 ? 32 : 22, 12), nv = ctx.k(6, 3)
      surface(m, nu, nv, (u, v) => {
        const a = u * TAU + tier * 0.55
        const lob = 0.68 + 0.32 * Math.abs(Math.sin(a * tLobes * 0.5 + seed)) ** 0.72 + 0.12 * Math.cos(a * tLobes * 1.5 - seed)
        const r = v * tr * lob
        const wOff = add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))
        const projDir = norm(sub(add(s.p, wOff), boulder.center))
        const surf = boulder.onSurface(projDir).p
        const curl = Math.sin(a * tLobes + seed) * tr * 0.1 * smooth(0.4, 1, v) + smooth(0.6, 1, v) * tr * 0.16
        return mad(surf, projDir, mix(-tr * 0.08, tr * 0.07, v) + lift * smooth(0.18, 0.85, v) + curl)
      }, {
        loop: true, thin: true,
        paint: (u, v) => {
          const edge = smooth(0.58, 1, v), lobePeak = Math.abs(Math.sin(u * TAU * tLobes * 0.5 + seed))
          const c = mixc(tint(pal.lichen, tier ? 1.05 : 0.85), pal.margin, clamp(edge * 0.9 + lobePeak * 0.25))
          m.flex(0).skin(0.52, 0.28, 0.08).ink(c, 0.68 + 0.32 * v).glow(edge > 0.45 ? pal.glow2 : pal.glow, (0.22 + 0.76 * edge) * lit)
        },
      })
    }
    // Clustered tiny glowing apothecia fruiting cups nestled in the rosette heart.
    for (let i = 0; i < 5; i++) {
      const a = i * GOLDEN + seed, q = i === 0 ? 0 : R * mix(0.2, 0.34, i / 4)
      const raw = add(s.p, add(mul(f.x, Math.cos(a) * q), mul(f.z, Math.sin(a) * q)))
      const proj = boulder.onSurface(sub(raw, boulder.center)), cr = R * (i === 0 ? 0.15 : 0.095)
      const cp = mad(proj.p, proj.n, -cr * 0.2)
      turned(m, cp, proj.n, cr, [[0, -0.3], [0.42, 0], [0.95, 0.45], [1.1, 0.82], [0.74, 0.94], [0.35, 0.64], [0, 0.58]], {
        sides: ctx.sides(7),
        paint: v => {
          const cup = smooth(0.55, 1, v)
          m.flex(0).skin(0.62, 0.5, 0.1).ink(mixc(pal.lichen, pal.margin, cup), 0.76 + 0.24 * cup).glow(pal.glow2, (0.45 + 0.55 * cup) * lit)
        },
      })
    }
  }, 0, 0)
  m.at()
}

export function buildLichenrock(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ monolith: 2.8, cairn: 3, dolmen: 2.8, outcrop: 2.6 }))
  const pal = lithicPal(ctx, 'lichen'), a0 = rng.range(0, TAU)
  const lichAmt = clamp(g.lichen ?? 0.6, 0.28, 0.95), flowerWant = clamp(Math.round(g.flowers ?? 6), 4, 9)
  const sz = clamp(g.tipSize ?? 1, 0.8, 1.32)
  const boulders = []

  if (plan === 'monolith') {
    // Craggy cleaved granite standing slab flanked by 2–3 sharp wedged angular shoulder stones.
    const rx = H * rng.range(0.32, 0.4), ry = H * rng.range(0.46, 0.54), rz = H * rng.range(0.22, 0.28)
    boulders.push(drawBoulder(ctx, m, [0, ry * 0.74, 0], rx, ry, rz, { pal, lichenAmt: lichAmt, seed: a0, rot: a0 }))
    for (let i = 0; i < 3; i++) {
      const a = a0 + i * 2.1 + 0.4, r = H * rng.range(0.18, 0.26), d = rx * rng.range(0.74, 1.04)
      boulders.push(drawBoulder(ctx, m, [Math.cos(a) * d, r * 0.62, Math.sin(a) * d], r * 1.18, r * 0.82, r * 0.92, { pal, lichenAmt: lichAmt, seed: a0 + (i + 1) * 4.7, rot: a }))
    }
    groundRoots(ctx, m, foot(rx * 0.95), { stone: true, tone: pal.slate })
  } else if (plan === 'cairn') {
    const layers = rng.int(3, 4)
    let cx = 0, cz = 0
    for (let i = 0; i < layers; i++) {
      const q = i / Math.max(1, layers - 1)
      const rx = H * mix(0.38, 0.17, q) * rng.range(0.9, 1.1), ry = H * mix(0.21, 0.15, q) * rng.range(0.88, 1.1), rz = rx * rng.range(0.82, 1.05)
      let cy = ry * 0.72
      if (i > 0) {
        const a = a0 + i * 2.2, off = rx * rng.range(0.1, 0.22)
        cx += Math.cos(a) * off; cz += Math.sin(a) * off
        const prevTop = boulders[i - 1].onSurface([0, 1, 0]).p[1]
        cy = prevTop + ry * 0.48
      }
      boulders.push(drawBoulder(ctx, m, [cx, cy, cz], rx, ry, rz, { pal, lichenAmt: lichAmt, seed: a0 + i * 5.3, flatBottom: i === 0, rot: a0 + i * 1.1 }))
    }
    groundRoots(ctx, m, foot(boulders[0].rx * 0.85), { stone: true, tone: pal.slate })
  } else if (plan === 'dolmen') {
    const X = [Math.cos(a0), 0, Math.sin(a0)], sep = H * mix(0.24, 0.34, g.spread)
    const hBase = H * rng.range(0.46, 0.56), rBase = H * rng.range(0.22, 0.28)
    for (const sg of [-1, 1]) {
      const h = hBase * (sg > 0 ? 1 : rng.range(0.92, 1.0))
      boulders.push(drawBoulder(ctx, m, [X[0] * sg * sep, h * 0.52, X[2] * sg * sep], rBase, h * 0.62, rBase * 0.92, {
        pal, lichenAmt: lichAmt, seed: a0 + (sg > 0 ? 1.5 : 6.1), rot: a0,
      }))
      groundRoots(ctx, m, foot(rBase * 0.72, [X[0] * sg * sep, 0, X[2] * sg * sep]), { label: 'dr' + sg, share: 0.55, stone: true, tone: pal.slate })
    }
    const capRx = sep + rBase * 1.15, capRy = H * rng.range(0.15, 0.22), capRz = H * rng.range(0.26, 0.36)
    const seatY = Math.min(boulders[0].onSurface([0, 1, 0]).p[1], boulders[1].onSurface([0, 1, 0]).p[1])
    const capY = seatY + capRy * 0.38
    boulders.push(drawBoulder(ctx, m, [0, capY, 0], capRx, capRy, capRz, { pal, lichenAmt: lichAmt * 1.15, seed: a0 + 11.4, flatBottom: false, rot: a0 }))
  } else {
    const nb = rng.int(4, 6)
    for (let i = 0; i < nb; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / nb), a = a0 + i * GOLDEN
      const r = H * (i === 0 ? 0.34 : mix(0.28, 0.16, q)) * rng.range(0.88, 1.12)
      const d = i === 0 ? 0 : H * mix(0.22, 0.5, q) * mix(0.75, 1.15, g.spread)
      boulders.push(drawBoulder(ctx, m, [Math.cos(a) * d, r * 0.64, Math.sin(a) * d], r * 1.12, r * rng.range(0.72, 1.08), r * 0.96, {
        pal, lichenAmt: lichAmt, seed: a0 + i * 4.1, rot: a,
      }))
    }
    groundRoots(ctx, m, foot(H * 0.36), { stone: true, tone: pal.slate })
  }

  // Crust the upper faces and brows of the boulders with layered 3D glowing foliose lichen rosettes.
  const nLichen = ctx.count(clamp(Math.round(lichAmt * 9 + 4), 4, 13)), lichPlaced = []
  for (let i = 0; i < nLichen; i++) {
    const b = boulders[i % boulders.length]
    for (let tries = 0; tries < 8; tries++) {
      const a = a0 + i * GOLDEN + tries * 0.7, elev = rng.range(0.24, 0.9), rr = Math.sqrt(Math.max(0.05, 1 - elev * elev))
      const d = norm([Math.cos(a) * rr, elev, Math.sin(a) * rr]), s = b.onSurface(d)
      if (s.p[1] < H * 0.08) continue
      const lr = Math.min(b.rx, b.ry, b.rz) * rng.range(0.36, 0.6)
      if (boulders.some(o => o !== b && o.inside(s.p) < 0.96)) continue
      if (lichPlaced.some(q => dist(q.p, s.p) < (q.r + lr) * 0.78)) continue
      lichPlaced.push({ p: s.p, r: lr })
      lichenRosette(ctx, m, b, d, lr, { pal, seed: i * 3.1 + a0 })
      break
    }
  }

  // Prominent hero & companion chiseled stone flowers blooming from top ledges and crevices across every boulder.
  const flowersPlaced = []
  for (let i = 0; i < flowerWant; i++) {
    const b = boulders[(i === 0 ? boulders.length - 1 : i) % boulders.length]
    const hero = i < Math.max(2, Math.round(flowerWant * 0.42))
    const fR = H * (hero ? rng.range(0.14, 0.2) : rng.range(0.08, 0.13)) * sz
    for (let tries = 0; tries < 14; tries++) {
      const a = a0 + i * GOLDEN * 1.4 + tries * 0.65, elev = rng.range(0.44, 0.98), rr = Math.sqrt(Math.max(0.02, 1 - elev * elev))
      const d = norm([Math.cos(a) * rr, elev, Math.sin(a) * rr]), s = b.onSurface(d)
      if (s.p[1] < H * 0.12) continue
      if (boulders.some(o => o !== b && o.inside(s.p) < 1.04)) continue
      if (flowersPlaced.some(q => dist(q.p, s.p) < (q.r + fR) * 1.08)) continue
      flowersPlaced.push({ p: s.p, r: fR })
      stoneFlower(ctx, m, mad(s.p, s.n, -fR * 0.04), norm(add(s.n, [0, 0.55, 0])), fR, {
        pal, whorls: hero ? 3 : 2, petals: hero ? 8 : 6, seed: i * 4.3 + a0,
      })
      break
    }
  }
  m.at()
}
