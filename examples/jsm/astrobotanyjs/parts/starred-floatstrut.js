// Floatstruts: rigid bone-pale rods held apart in a cat's cradle of taut silk tendons, never touching each other.
// As tension waves climb the tower, the whole skeletal tensegrity frame expands and relaxes in unison.
import { add, clamp, cross, curve, dist, dot, frame, len, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU, toWorld } from '../core/math.js'
import { PROFILES, surface, turned } from '../core/shapes.js'
import { foot, groundedRoots, mixc, sealedTube, segDist, UP } from './starred.js'

/** Build one tensegrity twist-prism tier in local frame F (origin at tier bottom center, +y along tier axis). */
function prismTier(F, m, rBot, rTop, h, a0, dir, rStrut) {
  // Equilibrium twist angle for an m-strut tensegrity prism: PI/2 + PI/m.
  const twist = (Math.PI * 0.5 + Math.PI / m) * dir
  const B = [], T = [], struts = [], tendons = []
  for (let i = 0; i < m; i++) {
    const ab = a0 + i / m * TAU, at = ab + twist
    B.push(toWorld(F, [Math.cos(ab) * rBot, 0, Math.sin(ab) * rBot]))
    T.push(toWorld(F, [Math.cos(at) * rTop, h, Math.sin(at) * rTop]))
  }
  for (let i = 0; i < m; i++) {
    struts.push({ a: B[i], b: T[i], r: rStrut })
    // Bottom ring, top ring, and diagonal tension stay balancing each strut's outward torque.
    const next = (i + 1) % m, stay = (i + (dir > 0 ? 1 : m - 1)) % m
    tendons.push([B[i], B[next], 0.9], [T[i], T[next], 0.95], [T[i], B[stay], 1.05])
  }
  return { B, T, struts, tendons, m }
}

/** Build a 6-strut tensegrity icosahedron centered at F.o with golden-ratio proportions (no rods ever touch). */
function icosaCrown(F, R, rStrut) {
  const a = R, b = R * 0.618034
  const P = [
    [-a, b, 0], [a, b, 0], [-a, -b, 0], [a, -b, 0],
    [0, -a, b], [0, a, b], [0, -a, -b], [0, a, -b],
    [b, 0, -a], [b, 0, a], [-b, 0, -a], [-b, 0, a],
  ].map(p => toWorld(F, p))
  const struts = [
    { a: P[0], b: P[1], r: rStrut }, { a: P[2], b: P[3], r: rStrut },
    { a: P[4], b: P[5], r: rStrut }, { a: P[6], b: P[7], r: rStrut },
    { a: P[8], b: P[9], r: rStrut }, { a: P[10], b: P[11], r: rStrut },
  ]
  const tendons = [], edgeLen = dist(P[0], P[5])
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
    if ((i >> 1) === (j >> 1)) continue
    if (dist(P[i], P[j]) < edgeLen * 1.08) tendons.push([P[i], P[j], 1.0])
  }
  return { P, struts, tendons }
}

/** Verify every pair of struts stays clearly separated in open air (centerline gap >= (rA + rB) * margin). */
function strutsClear(struts, margin = 1.45) {
  for (let i = 0; i < struts.length; i++) for (let j = i + 1; j < struts.length; j++) {
    if (segDist(struts[i].a, struts[i].b, struts[j].a, struts[j].b) < (struts[i].r + struts[j].r) * margin) return false
  }
  return true
}

/** Draw one rigid bone-pale fluted strut with flared tendon-socket collars and glowing tension pearls at aerial ends. */
function drawStrut(ctx, m, a, b, r, ribs, motion, idx, groundCut) {
  const { pal, lit } = ctx
  const d = sub(b, a), L = len(d); if (L < 1e-5) return
  const dir = mul(d, 1 / L), N = ctx.k(12, 6)
  // Pale ivory-bone timber with subtle dark mid-waist and warm bright epiphysis knuckles.
  const boneMid = mixc(pal.stemAt(0.76), pal.thread, 0.58)
  const boneEnd = mixc(pal.rim, pal.thread, 0.76)
  const collarCol = mixc(pal.base, pal.stemAt(0.2), 0.45)

  const pts = Array.from({ length: N + 1 }, (_, i) => lerp(a, b, i / N))
  m.at()
  sealedTube(m, pts, {
    keepRoot: true, sides: ctx.sides(12), cap: 'round',
    radius: t => {
      const ends = Math.exp(-t * 10) + Math.exp(-(1 - t) * 10)
      const waist = 0.78 + 0.14 * Math.sin(t * Math.PI) ** 2
      return r * (waist + 0.42 * ends)
    },
    section: (ang, t) => 1 - 0.09 * Math.abs(Math.cos(ang * ribs * 0.5)) ** 2 * Math.sin(t * Math.PI),
    paint: (t, ang, p) => {
      const ends = smooth(0.82, 1, Math.abs(t - 0.5) * 2)
      const flute = Math.abs(Math.cos(ang * ribs * 0.5)) ** 4 * Math.sin(t * Math.PI)
      let col = mixc(boneMid, boneEnd, ends * 0.72 + (1 - flute) * 0.16)
      const uBand = ((Math.abs(t - 0.5) * 2) - 0.89) / 0.055
      const band = Math.exp(-uBand * uBand)
      col = mixc(col, collarCol, band * 0.8)
      motion(p, t, idx * 0.13)
      m.skin(0.16, 0.46, 0.06).ink(ctx.mark(col, p, t), 0.74 + 0.26 * (1 - flute * 0.6) * ctx.ground(p)).glow(pal.glow, band * 0.34 * lit)
    },
  })

  // Dressed end-caps: dark flared lashing ferrule + glowing tension-node pearl at each aerial rod end.
  for (const [end, outDir] of [[a, mul(dir, -1)], [b, dir]]) {
    if (end[1] < groundCut) continue
    const pr = r * 0.76
    m.at(); motion(end, 1, idx * 0.13); m.held = true
    turned(m, mad(end, outDir, r * 0.32), outDir, pr, [[0, -0.35], [1.12, -0.15], [1.18, 0.2], [0.72, 0.65], [0, 0.98]], {
      sides: ctx.sides(8),
      paint: v => {
        motion(mad(end, outDir, r * (0.32 + v * 0.7)), 1, idx * 0.13)
        m.skin(0.65, 0.92, 0.32).ink(v < 0.4 ? collarCol : pal.tip).glow(pal.glow2, smooth(0.3, 1, v) * 0.88 * lit)
      },
    })
    m.held = false
  }
}

/** Draw one taut luminous silk tension tendon from A to B with flared lashed collars gripping both sockets. */
function drawTendon(ctx, m, a, b, r, motion, idx, glowBoost = 1) {
  const { pal, lit } = ctx
  const d = sub(b, a), L = len(d); if (L < 1e-5) return
  const N = ctx.k(8, 4), pts = Array.from({ length: N + 1 }, (_, i) => lerp(a, b, i / N))
  m.at()
  sealedTube(m, pts, {
    keepRoot: true, sides: ctx.sides(5), cap: 'none',
    radius: t => r * (0.88 + 1.15 * (Math.exp(-t * 16) + Math.exp(-(1 - t) * 16))),
    paint: (t, ang, p) => {
      const ends = Math.exp(-t * 10) + Math.exp(-(1 - t) * 10)
      motion(p, t, (idx * 0.09) % 1)
      m.skin(0.78, 0.84, 0.24).ink(pal.threadAt(0.2 + 0.6 * Math.sin(t * Math.PI))).glow(ends > 0.32 ? pal.glow2 : pal.glow, clamp((0.42 + ends * 0.52) * glowBoost) * lit)
    },
  })
}

/** Suspended glowing seed-lantern cradled inside a hollow tensegrity bay by radiating silk tension cables. */
function drawHeart(ctx, m, c, hr, motion) {
  const { pal, lit } = ctx
  m.at(); motion(c, 0.5, 0.5); m.held = true
  // Faceted glowing inner seed-crystal.
  turned(m, mad(c, UP, -hr * 1.1), UP, hr, [[0, 0], [0.72, 0.32], [1.02, 1.05], [0.68, 1.78], [0, 2.2]], {
    sides: ctx.sides(10),
    paint: v => {
      motion([c[0], c[1] + (v - 0.5) * hr * 2, c[2]], 0.5, 0.5)
      m.skin(0.82, 0.96, 0.42).ink(mixc(pal.disc, pal.tip, 0.45 + 0.5 * Math.sin(v * Math.PI))).glow(pal.glow2, (0.7 + 0.3 * Math.sin(v * Math.PI)) * lit)
    },
  })
  m.held = false
  // Translucent ribbed glass husk enclosing the glowing core.
  m.at()
  surface(m, ctx.k(18, 8), ctx.k(12, 6), (u, v) => {
    const a = u * TAU, b = v * Math.PI, rr = hr * 1.48 * Math.sin(b) * (1 + 0.07 * Math.cos(a * 6))
    return [c[0] + Math.cos(a) * rr, c[1] - Math.cos(b) * hr * 1.65, c[2] + Math.sin(a) * rr]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      const rib = Math.abs(Math.cos(u * TAU * 3)) ** 14
      motion(p, 0.5, 0.5)
      m.skin(0.95 - rib * 0.3, 1, 0.35).ink(pal.discAt(0.45 + v * 0.4), 1).glow(pal.glow, rib * 0.5 * lit)
    },
  })
}

/** Small botanical air-leaf tuft sprouting cleanly outward from an upper strut socket. */
function strutLeaves(ctx, m, o, outDir, size, motion, ph) {
  const { rng, pal, lit } = ctx
  const n = rng.int(3, 5), f = frame(o, outDir)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.18, 0.18)
    const dir = norm(add(mul(f.y, 0.68), add(mul(f.x, Math.cos(a) * 0.8), mul(f.z, Math.sin(a) * 0.8))))
    const cr = cross(dir, UP), side = len(cr) > 0.08 ? norm(cr) : perp(dir), up = cross(side, dir)
    const L = size * rng.range(0.75, 1.15), W = L * rng.range(0.18, 0.26)
    m.at()
    surface(m, ctx.k(4, 2), ctx.k(8, 4), (u, v) => {
      const s = (u - 0.5) * 2
      const bw = W * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.7
      const arch = Math.sin(v * Math.PI * 0.8) * L * 0.14 - v * v * L * 0.12
      return add(o, add(mul(dir, v * L), add(mul(side, s * bw * 0.5), mul(up, arch + Math.abs(s) * bw * 0.18))))
    }, {
      thin: true,
      paint: (u, v, p) => {
        const s = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.16, s), edge = smooth(0.82, 1, s)
        // Base (v = 0) matches the socket motion identically (zero slip); tip flutters softly.
        motion(o, v, ph, L * 0.13)
        m.skin(0.78, 0.55, 0.1).ink(ctx.mark(pal.leafAt(clamp(0.22 + v * 0.65)), p, v), 0.65 + 0.35 * v).glow(pal.glow, clamp(mid * 0.45 + edge * 0.35) * lit)
      },
    })
  }
}

/** Dark clawed anchor bollard gripping the ground beneath each base strut or counterweight guy-anchor. */
function groundClaw(ctx, m, p, out, r, motion) {
  const { pal, lit } = ctx
  const o = norm([out[0], 0, out[2]]), side = [-o[2], 0, o[0]]
  m.at(); motion([p[0], 0, p[2]], 0, 0); m.held = true
  turned(m, [p[0], 0, p[2]], UP, r * 1.32, [[0, 0], [1.28, 0], [1.14, 0.55], [0.92, 1.15], [0.55, 1.55], [0, 1.72]], {
    sides: ctx.sides(8),
    paint: v => {
      motion([p[0], v * r * 1.7, p[2]], 0, 0)
      m.skin(0.2, 0.42).ink(pal.stemAt(0.08 + v * 0.24), 0.65 + 0.35 * v).glow(pal.glow, smooth(0.68, 1, v) * 0.36 * lit)
    },
  })
  m.held = false
  for (let k = -1; k <= 1; k++) {
    const d = norm(add(o, mul(side, k * 0.65))), l = r * 4.4
    const pts = curve([[p[0], r * 1.15, p[2]], [p[0] + d[0] * l * 0.48, r * 0.92, p[2] + d[2] * l * 0.48], [p[0] + d[0] * l, r * 0.22, p[2] + d[2] * l]], 6)
    m.at()
    sealedTube(m, pts, {
      keepRoot: true, sides: 6, cap: 'point',
      radius: t => r * (0.95 - 0.78 * t),
      paint: (t, a, q) => {
        motion(q, 0, 0)
        m.skin(0.18, 0.38).ink(ctx.mark(pal.stemAt(0.06 + t * 0.18), q, 0.05), ctx.ground(q)).glow(pal.glow, smooth(0.68, 1, t) * 0.28 * lit)
      },
    })
  }
}

export function floatstrut(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ tower: 3.4, pavilion: 2.8, arch: 2.6, twin: 2.2 }))
  const ribs = ctx.once('ribs', r => r.int(6, 10))
  const a0 = rng.range(0, TAU)
  const rBase = H * clamp(g.girth ?? 0.012, 0.0085, 0.0165)
  const rTendon = Math.max(H * 0.0038, rBase * 0.28)
  const yFloor = rBase * 1.15 // grounded strut sockets seat cleanly inside dark bollards above y = 0

  const allStruts = [], allTendons = [], leafSockets = [], groundAnchors = [], hearts = []

  // Shared zero-slip motion law: pinned flat on y = 0, expanding and relaxing smoothly as breath/throb waves climb.
  const motion = (p, along = 0, ph = 0.2, ownAmp = 0) => {
    const h = clamp(p[1] / H), s = smooth(0, H * 0.13, p[1])
    m.root([p[0] * (1 - s), 0, p[2] * (1 - s)], UP, false)
    m.bind(h * 0.42, 0.2)
    m.flex(ownAmp, along, ph)
  }

  /** Stack `nTiers` counter-twisting tensegrity prisms, guaranteeing every rod clears every other rod in open air. */
  const buildTower = (basePos, hTot, R0, nTiers, sidesM, lean = 0, leanDir = [1, 0, 0], yaw0 = a0) => {
    const tiers = []
    let y = yFloor, r = R0, curA = yaw0
    const stepH = (hTot - yFloor) / (0.84 * nTiers + 0.16)
    const minFactor = sidesM >= 5 ? 12.2 : sidesM === 4 ? 9.2 : 9.8

    for (let k = 0; k < nTiers; k++) {
      const f = k / Math.max(1, nTiers - 1)
      const rS = rBase * mix(1.02, 0.62, f)
      const rMin = rS * minFactor
      const rBot = Math.max(k === 0 ? r : r * 0.78, rMin)
      const rTop = Math.max(r * mix(0.88, 0.74, f), rMin)
      const h = Math.max(stepH * mix(1.06, 0.88, f), rBot * 1.12)
      const y0 = k === 0 ? yFloor : y - Math.min(stepH * 0.18, h * 0.2)
      const dir = k % 2 ? -1 : 1
      const frac = clamp(y0 / hTot)
      const off = mul(leanDir, lean * frac ** 1.35 * hTot)
      const up = norm(add(UP, mul(leanDir, lean * frac * 0.72)))

      let tier = null
      for (let attempt = 0; attempt < 16; attempt++) {
        const lift = k === 0 ? 0 : attempt * h * 0.068
        const yaw = curA + (attempt > 6 ? (attempt - 6) * 0.18 : 0)
        const scaleR = attempt > 10 ? 1 + (attempt - 10) * 0.05 : 1
        const F = frame(add(basePos, [off[0], y0 + lift, off[2]]), up, [Math.cos(yaw), 0, Math.sin(yaw)])
        const cand = prismTier(F, sidesM, rBot * scaleR, rTop * scaleR, h, yaw, dir, rS)
        if (strutsClear([...allStruts, ...cand.struts], 1.45)) {
          tier = cand; y = y0 + lift + h; break
        }
      }
      if (!tier) break
      tiers.push(tier)
      allStruts.push(...tier.struts)
      allTendons.push(...tier.tendons)
      if (k === 0) for (const bp of tier.B) groundAnchors.push(bp)
      if (k > 0) {
        const prev = tiers[k - 1]
        for (let i = 0; i < sidesM; i++) {
          const iNext = (i + 1) % sidesM
          // Sling tendons suspending this tier's floating lower ring from the top ring of the tier below.
          allTendons.push([prev.T[i], tier.B[i], 1.2], [prev.T[iNext], tier.B[i], 1.15])
          // Vertical-envelope tie cables bracing the upper tier cleanly into the cat's-cradle.
          const nearTop = [...tier.T].sort((u, v) => dist(u, prev.T[i]) - dist(v, prev.T[i]))[0]
          const nearBot = [...prev.B].sort((u, v) => dist(u, tier.B[i]) - dist(v, tier.B[i]))[0]
          allTendons.push([prev.T[i], nearTop, 0.95], [tier.B[i], nearBot, 0.8])
        }
      }
      const prevTwist = (Math.PI * 0.5 + Math.PI / sidesM) * dir
      curA += prevTwist + Math.PI / sidesM
      r = rTop * 0.96
    }

    for (const ti of tiers.slice(-2)) for (const tp of ti.T) {
      const c = [basePos[0], tp[1], basePos[2]]
      leafSockets.push({ p: tp, out: norm(add(sub(tp, c), [0, H * 0.06, 0])), sz: H * 0.072 })
    }
    return tiers
  }

  if (plan === 'pavilion') {
    // Broad 4-strut splayed tensegrity base suspending a floating 6-strut golden-ratio icosahedron aloft.
    const Rbase = Math.max(H * mix(0.27, 0.36, g.spread ?? 0.55), rBase * 10.5)
    const baseH = H * 0.4
    const F0 = frame([0, yFloor, 0], UP, [Math.cos(a0), 0, Math.sin(a0)])
    const base = prismTier(F0, 4, Rbase, Rbase * 0.86, baseH, a0, 1, rBase * 1.02)
    allStruts.push(...base.struts); allTendons.push(...base.tendons)
    for (const bp of base.B) groundAnchors.push(bp)

    const Rico = Math.max(H * rng.range(0.22, 0.28), rBase * 9.8)
    let cy = yFloor + baseH + Rico * 0.82, ico = null
    for (let attempt = 0; attempt < 14; attempt++) {
      const yTry = cy + attempt * H * 0.032
      const Fc = frame([0, yTry, 0], norm([Math.cos(a0) * 0.16, 1, Math.sin(a0) * 0.16]), [Math.cos(a0 + 0.4), 0, Math.sin(a0 + 0.4)])
      const cand = icosaCrown(Fc, Rico, rBase * 0.78)
      if (strutsClear([...allStruts, ...cand.struts], 1.45)) { ico = cand; cy = yTry; break }
    }
    if (ico) {
      allStruts.push(...ico.struts); allTendons.push(...ico.tendons)
      const lowVerts = [...ico.P].sort((u, v) => u[1] - v[1]).slice(0, 6)
      for (const lv of lowVerts) {
        const nearTop = [...base.T].sort((u, v) => dist(u, lv) - dist(v, lv)).slice(0, 2)
        for (const nt of nearTop) allTendons.push([nt, lv, 1.2])
      }
      for (const bt of base.T) {
        const nearIco = [...ico.P].sort((u, v) => dist(u, bt) - dist(v, bt)).slice(0, 2)
        for (const np of nearIco) allTendons.push([bt, np, 0.95])
      }
      const heartC = [0, cy, 0]
      for (let i = 0; i < 6; i++) allTendons.push([heartC, lerp(ico.struts[i].a, ico.struts[i].b, 0.5), 1.25])
      hearts.push({ c: heartC, r: Rico * 0.17 })
      for (const hv of [...ico.P].sort((u, v) => v[1] - u[1]).slice(0, 5)) {
        leafSockets.push({ p: hv, out: norm(sub(hv, heartC)), sz: H * 0.08 })
      }
    }
  } else if (plan === 'arch') {
    // Sweeping cantilevered crane-spine of 3-strut tensegrity bays braced by dramatic rear counterweight guy-tendons.
    const leanDir = [Math.cos(a0), 0, Math.sin(a0)]
    const tiers = buildTower([0, 0, 0], H * 0.94, Math.max(H * mix(0.2, 0.27, g.spread ?? 0.55), rBase * 10.5), clamp(Math.round(g.bays ?? 4), 3, 5), 3, rng.range(0.3, 0.45), leanDir, a0)
    if (tiers.length >= 2) {
      const anchorP = add(mul(leanDir, -H * 0.38), [0, yFloor, 0])
      groundAnchors.push(anchorP)
      for (let k = 1; k < tiers.length; k++) {
        const back = [...tiers[k].T].sort((u, v) => dot(u, leanDir) - dot(v, leanDir))[0]
        allTendons.push([anchorP, back, 1.25])
      }
      for (const bp of tiers[0].B) allTendons.push([anchorP, bp, 0.85])
      // Suspend a glowing seed-heart inside the crowning overhanging bay if there is clean room.
      const top = tiers[tiers.length - 1]
      const cTop = top.B.concat(top.T).reduce((s, q) => add(s, q), [0, 0, 0]).map(v => v / (top.m * 2))
      const room = Math.min(...allStruts.map(s => segDist(cTop, cTop, s.a, s.b) - s.r))
      if (room > H * 0.036) {
        for (const q of top.T) allTendons.push([cTop, q, 1.15])
        for (const q of top.B) allTendons.push([cTop, q, 1.0])
        hearts.push({ c: cTop, r: Math.min(H * 0.038, room * 0.44) })
      }
    }
  } else if (plan === 'twin') {
    // Twin coupled tensegrity masts bridged across open air by floating horizontal pale struts in a cat's-cradle.
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const rT1 = Math.max(H * 0.165, rBase * 10.2), rT2 = Math.max(H * 0.148, rBase * 10.2)
    const sep = Math.max(H * mix(0.29, 0.39, g.spread ?? 0.55), rT1 + rT2 + H * 0.08)
    const t1 = buildTower(mul(X, -sep), H * 0.96, rT1, clamp(Math.round(g.bays ?? 4), 3, 4), 3, 0.05, X, a0)
    const t2 = buildTower(mul(X, sep), H * rng.range(0.7, 0.84), rT2, 3, 3, -0.05, X, a0 + 0.7)
    // Only suspend bridge rods when BOTH towers exist and carry enough sockets to sling both ends cleanly.
    if (t1.length > 0 && t2.length > 0) {
      const nodes1 = t1.flatMap(t => [...t.B, ...t.T]), nodes2 = t2.flatMap(t => [...t.B, ...t.T])
      const maxSpan = Math.max(H * 0.08, sep - Math.max(rT1, rT2) * 0.85)
      for (let li = 0; li < 2; li++) {
        const bl = Math.min(sep * rng.range(0.46, 0.64), maxSpan)
        if (bl < H * 0.07) continue
        const tilt = (li % 2 ? 1 : -1) * 0.16
        for (let shift = 0; shift < 5; shift++) {
          const by = H * (li === 0 ? 0.42 : 0.66) + (shift % 2 ? 1 : -1) * Math.ceil(shift / 2) * H * 0.035
          const ba = add(mul(X, -bl), add([0, by - bl * tilt, 0], mul(Z, (li % 2 ? 1 : -1) * H * 0.035)))
          const bb = add(mul(X, bl), add([0, by + bl * tilt, 0], mul(Z, (li % 2 ? -1 : 1) * H * 0.035)))
          const cand = { a: ba, b: bb, r: rBase * 0.78 }
          if (!strutsClear([...allStruts, cand], 1.45)) continue
          allStruts.push(cand)
          const nearA = [...nodes1].sort((u, v) => dist(u, ba) - dist(v, ba)).slice(0, 3)
          const nearB = [...nodes2].sort((u, v) => dist(u, bb) - dist(v, bb)).slice(0, 3)
          for (const q of nearA) allTendons.push([ba, q, 1.2])
          for (const q of nearB) allTendons.push([bb, q, 1.2])
          break
        }
      }
    }
  } else {
    // Classic tapering multi-tier tensegrity spire (3-, 4-, or 5-strut prisms, 3 to 5 stacked bays).
    const sidesM = Number(rng.weighted({ 3: 3, 4: 2.5, 5: 1.2 }))
    const nTiers = clamp(Math.round(g.bays ?? 4), 3, 5)
    const R0 = Math.max(H * mix(0.21, 0.3, g.spread ?? 0.55), rBase * (sidesM >= 5 ? 12.6 : 10.4))
    const tiers = buildTower([0, 0, 0], H * 0.96, R0, nTiers, sidesM, rng.range(0.02, 0.09), [Math.cos(a0), 0, Math.sin(a0)], a0)
    if (tiers.length >= 2) {
      // Cradle a luminous seed-heart inside a hollow bay where rods clear it cleanly.
      const bay = tiers[tiers.length - 1]
      const cBay = bay.B.concat(bay.T).reduce((s, q) => add(s, q), [0, 0, 0]).map(v => v / (bay.m * 2))
      const room = Math.min(...allStruts.map(s => segDist(cBay, cBay, s.a, s.b) - s.r))
      if (room > H * 0.036) {
        for (const q of bay.T) allTendons.push([cBay, q, 1.15])
        for (const q of bay.B) allTendons.push([cBay, q, 1.0])
        hearts.push({ c: cBay, r: Math.min(H * 0.04, room * 0.44) })
      }
    }
  }

  // Grounded roots & dark tension-claws gripping the earth beneath every grounded base socket.
  const X = [Math.cos(a0), 0, Math.sin(a0)]
  const rT1 = Math.max(H * 0.165, rBase * 10.2), rT2 = Math.max(H * 0.148, rBase * 10.2)
  const twinSep = Math.max(H * mix(0.29, 0.39, g.spread ?? 0.55), rT1 + rT2 + H * 0.08)
  const rootHubs = plan === 'twin' ? [mul(X, -twinSep), mul(X, twinSep)] : [[0, 0, 0]]
  rootHubs.forEach((hub, hi) => {
    groundedRoots(ctx.fork('r' + hi), m, foot(H * (plan === 'twin' ? 0.04 : 0.055), hub))
    // Low dark central boss anchoring the basal spreader cables cleanly to y = 0 even when roots is 'none'.
    m.at(); motion([hub[0], 0, hub[2]], 0, 0); m.held = true
    turned(m, [hub[0], 0, hub[2]], UP, rBase * 1.45, [[0, 0], [1.4, 0], [1.2, 0.45], [0.7, 0.9], [0, 1.1]], {
      sides: ctx.sides(8),
      paint: v => { motion([hub[0], v * rBase * 1.4, hub[2]], 0, 0); m.skin(0.2, 0.4).ink(ctx.pal.stemAt(0.06 + v * 0.2), 0.65 + 0.35 * v).glow(ctx.pal.glow, smooth(0.7, 1, v) * 0.28 * ctx.lit) },
    })
    m.held = false
  })
  for (const gp of groundAnchors) {
    const hub = rootHubs.reduce((best, h) => dist(h, gp) < dist(best, gp) ? h : best, rootHubs[0])
    const out = len([gp[0] - hub[0], 0, gp[2] - hub[2]]) > 1e-4 ? norm([gp[0] - hub[0], 0, gp[2] - hub[2]]) : [1, 0, 0]
    groundClaw(ctx, m, gp, out, rBase * 0.96, motion)
    if (dist(hub, gp) > rBase * 2) allTendons.push([[hub[0], yFloor * 0.65, hub[2]], [gp[0], yFloor, gp[2]], 0.78])
  }

  // Render every rigid bone-pale strut, sealed and cleanly separated in open air.
  allStruts.forEach((s, i) => drawStrut(ctx, m, s.a, s.b, s.r, ribs, motion, i, yFloor * 1.45))
  // Render every taut luminous silk tension tendon (sealed at both ends).
  allTendons.forEach(([a, b, gb], i) => drawTendon(ctx, m, a, b, rTendon, motion, i, gb))
  // Render suspended glowing seed-hearts cradled in the hollow bays.
  for (const h of hearts) drawHeart(ctx, m, h.c, h.r, motion)
  // Sparse living air-leaf tufts on the upper strut sockets.
  leafSockets.slice(0, ctx.count(10) + 3).forEach((s, i) => strutLeaves(ctx, m, s.p, s.out, s.sz, motion, (i * 0.17) % 1))
  m.at()
}
