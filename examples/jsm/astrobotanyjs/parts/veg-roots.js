// Subterranean taproot and bulb vegetable families:
// carrot (crystal), beetroot (veins of light), radish, onion (nested glass), garlic (clove lanterns + coiled scape).
import { add, clamp, cross, curve, dirToWorld, dist, frame, GOLDEN, len, lerp, mad, mix, mul, norm, smooth, sub, table, TAU, toWorld } from '../core/math.js'
import { noise } from '../core/noise.js'
import { frames, PROFILES, surface, turned } from '../core/shapes.js'
import { cleanPath, glowHole, hash2, leafFrame, mixc, pinStill, ROOTED_BALL, ROOTED_CRYSTAL, rootHairs, rootSolid, sealedTube, seatOnGround, stalk, starFlower, tint, unifyMotion, UP, veinedLeaf } from './veg.js'

// ---- 6. CARROT (vegcarrot) — Crystal taproots & lacy fern-fronds ----

/** Faceted jewel-crystal carrot prism enclosing a blazing inner core, v = 0 tip UP to v = 1 crown. */
function crystalCarrot(ctx, m, F, L, R, { sides = 6, ph = 0, seed = 0, tone = 0, pulled = false } = {}) {
  const { pal, lit } = ctx, n = Math.max(5, Math.round(sides))
  const bend = v => [Math.sin(v * 2.1 + seed) * 0.035 * (1 - v), Math.cos(v * 1.9 + seed) * 0.03 * (1 - v)]
  const prof = v => {
    const step = 1 - 0.055 * Math.abs(Math.sin(v * 11 * Math.PI)) ** 10 * smooth(0.1, 0.85, v)
    const r = R / L * table([[0, 0], [0.06, 0.14], [0.25, 0.36], [0.55, 0.68], [0.82, 0.94], [0.92, 1.0], [0.97, 0.72], [1, 0]], v) * step
    return [r, -0.92 + v * 1.01]
  }
  // Inner blazing crystal core reaching from crystal tip to crown so it joins both shell and frond collar.
  rootSolid(ctx, m, F, L, {
    nu: n, nv: 14,
    prof: v => { const [r] = prof(v); return [r * 0.36, mix(-0.91, 0.085, v)] },
    bend,
    paint: (u, v, p, sp) => {
      const band = Math.abs(Math.sin(v * 14 * Math.PI)) ** 10
      m.root(sp, UP, false).bind(0, ph).flex(0, 1 - v, ph)
        .skin(0.72, 0.95, 0.35)
        .ink(mixc(pal.discAt(clamp(0.28 + tone + v * 0.42)), pal.tip, band * 0.5))
        .glow(v < 0.35 || band > 0.5 ? pal.glow2 : pal.glow, clamp(0.28 + band * 0.52 + smooth(0.35, 0, v) * 0.65) * lit)
    },
  })
  // Crisp flat-shaded jewel crystal prism facets with deep rich gemstone saturation and razor-bright bevel edges.
  const ang = Array.from({ length: n }, (_, i) => i / n * TAU + seed)
  const radScale = Array.from({ length: n }, (_, i) => 0.9 + 0.2 * hash2(i + 3, Math.round(seed * 17)))
  const nv = ctx.k(22, 10)
  m.at(F, L)
  for (let i = 0; i < n; i++) {
    const a0 = ang[i], a1 = ang[(i + 1) % n], rs0 = radScale[i], rs1 = radScale[(i + 1) % n]
    surface(m, 2, nv, (u, v) => {
      const [r0, y] = prof(v), [bx, bz] = bend(v)
      const x0 = Math.cos(a0) * r0 * rs0, z0 = Math.sin(a0) * r0 * rs0
      const x1 = Math.cos(a1) * r0 * rs1, z1 = Math.sin(a1) * r0 * rs1
      return [mix(x0, x1, u) + bx, y, mix(z0, z1, u) + bz]
    }, {
      glass: true,
      paint: (u, v, p) => {
        const [, y] = prof(v), [bx, bz] = bend(v)
        const edge = smooth(0.34, 0.5, Math.abs(u - 0.5)) ** 2
        const ring = Math.abs(Math.sin(v * 11 * Math.PI)) ** 14 * smooth(0.1, 0.85, v)
        const sh = 0.62 + 0.38 * Math.sin(i * 2.3 + seed)
        const gem = mixc(tint(pal.backAt(clamp(0.22 + tone + v * 0.32)), 0.78), pal.discAt(clamp(0.32 + tone + v * 0.42)), 0.58)
        const c = tint(mixc(gem, pal.tip, edge * 0.55 + ring * 0.38), sh)
        m.root([bx, y, bz], UP, false).bind(0, ph).flex(0, 1 - v, ph)
          .skin(0.56 - edge * 0.24 - ring * 0.16, 1, 0.62)
          .ink(c, 0.68 + 0.32 * v)
          .glow(v < 0.22 ? pal.glow2 : pal.glow, clamp(edge * 0.78 + ring * 0.62 + smooth(0.22, 0, v) * 0.82) * lit)
      },
    })
  }
  m.at()
  const hairs = []
  for (let i = 0; i < 16; i++) {
    const v = mix(0.1, 0.78, (i + 0.5) / 16), a = i * GOLDEN + seed, [r, y] = prof(v), [bx, bz] = bend(v)
    hairs.push({ p: [Math.cos(a) * r * 0.88 + bx, y, Math.sin(a) * r * 0.88 + bz], c: [bx, y, bz], d: norm([Math.cos(a), -0.3, Math.sin(a)]), v })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, lenScale: 0.12 })
  return toWorld(F, [0, 0.065 * L, 0])
}

/** Airy doubly-feathered lacy carrot fronds crowned with glint crystal tips. */
function carrotFronds(ctx, m, crownP, axis, H, { n = 7, seed = 0, pulled = false } = {}) {
  const { rng, pal, lit } = ctx, f0 = frame(crownP, axis)
  for (let i = 0; i < n; i++) {
    const a = pulled ? (i / Math.max(1, n - 1) - 0.5) * 1.4 : i * GOLDEN + seed
    const q = pulled ? 0.85 : Math.sqrt((i + 0.5) / n)
    const spread = pulled ? 0.42 : mix(0.24, 0.82, q)
    const localD = pulled ? norm([Math.sin(a) * 0.45, 1, 0.2]) : norm([Math.cos(a) * spread, 1, Math.sin(a) * spread])
    const d = norm(dirToWorld(f0, localD)), Lf = H * rng.range(0.58, 0.96) * (1.12 - q * 0.26) * (pulled ? 0.72 : 1)
    const N = ctx.k(10, 5), pts = []; let p = crownP, e = d
    for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, e, Lf / N); e = norm(add(e, [0, -(pulled ? 0.45 : 0.78) / N * (j / N), 0])) }
    const from = m.n, fs = frames(cleanPath(pts))
    sealedTube(m, fs, {
      sides: 4, cap: 'point', radius: t => H * 0.0085 * (1 - t * 0.65),
      paint: t => m.skin(0.55, 0.6).ink(pal.leafAt(clamp(0.2 + t * 0.55)), 0.65 + 0.35 * t).glow(pal.glow, t * 0.24 * lit),
    })
    const pairs = Math.max(3, Math.min(5, ctx.k(5, 3)))
    for (let j = 1; j <= pairs; j++) {
      const t = mix(0.26, 0.9, j / pairs), fr = fs[Math.round(t * N)]
      const side = len(cross(fr.y, UP)) > 1e-4 ? norm(cross(fr.y, UP)) : fr.x
      const pLen = Lf * 0.36 * (1.15 - t * 0.62)
      for (const s of [-1, 1]) {
        const sd = norm(add(mul(side, s * 0.85), add(mul(fr.y, 0.52), [0, 0.1, 0])))
        const sp = [fr.o, mad(fr.o, sd, pLen * 0.55), add(mad(fr.o, sd, pLen), [0, -pLen * 0.14, 0])]
        sealedTube(m, sp, { sides: 3, cap: 'point', radius: () => H * 0.0034, paint: () => m.skin(0.6, 0.5).ink(pal.leafAt(0.45 + t * 0.3)).glow() })
        for (let k = 0; k < 2; k++) {
          const lp = k ? sp[1] : lerp(sp[0], sp[1], 0.55)
          const ld = norm(add(sd, add(mul(UP, 0.25), mul(fr.y, k ? 0.5 : -0.45))))
          veinedLeaf(ctx, m, leafFrame(lp, ld, side), pLen * 0.58, pLen * 0.3, {
            shape: 'diamond', serr: 0.22, glowVein: 0.2, glowEdge: 0.38, droop: 0.22, nu: 3, nv: 4, seed: seed + i * 7 + j * 3 + k,
          })
        }
        if (j === pairs || j === 2) {
          turned(m, sp[2], sd, H * 0.0065, ROOTED_CRYSTAL, { sides: 4, paint: v => m.skin(0.8, 1, 0.5).ink(pal.tip).glow(pal.glow2, (0.45 + 0.55 * v) * lit) })
        }
      }
    }
    if (pulled) for (let k = from; k < m.n; k++) if (m.posA[k * 3 + 1] < 0.004 * H) m.posA[k * 3 + 1] = 0.004 * H
  }
}

/** Architectural radiating crystal-lace umbel flower on a tall bolted carrot scape. */
function carrotUmbel(ctx, m, crownP, H, a0, ph) {
  const { pal, lit } = ctx, top = add(crownP, [Math.cos(a0) * H * 0.06, H * 0.95, Math.sin(a0) * H * 0.06])
  const st = stalk(ctx, m, curve([crownP, add(crownP, [0, H * 0.45, 0]), top], ctx.k(16, 7)), H * 0.015, H * 0.008, { f0: 0, f1: 0.42, ph0: ph, sides: 7, ribs: 6, flare: 0.2 })
  const R = H * 0.22, nRay = Math.max(8, ctx.count(14))
  for (let i = 0; i < nRay; i++) {
    const a = i / nRay * TAU + a0, q = i % 2 ? 1 : 0.58
    const d = norm([Math.cos(a) * 0.82 * q, 0.6 + (1 - q) * 0.4, Math.sin(a) * 0.82 * q])
    const end = mad(st.tip, d, R * mix(0.65, 1.05, q))
    sealedTube(m, [st.tip, add(lerp(st.tip, end, 0.5), [0, R * 0.14, 0]), end], { sides: 4, radius: () => H * 0.0036, paint: t => m.skin(0.55, 0.7).ink(pal.stemAt(0.7 + t * 0.3)).glow(pal.glow, t * 0.42 * lit) })
    for (let k = 0; k < 5; k++) {
      const ba = k / 5 * TAU + i, bd = norm([Math.cos(ba) * 0.5, 0.85, Math.sin(ba) * 0.5])
      const fp = mad(end, bd, R * 0.16)
      sealedTube(m, [end, fp], { sides: 3, radius: () => H * 0.0022, paint: () => m.skin(0.6, 0.7).ink(pal.threadAt(0.6)).glow() })
      turned(m, fp, bd, H * 0.012, ROOTED_CRYSTAL, { sides: 5, paint: v => m.skin(0.85, 1, 0.5).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * lit) })
    }
  }
}

export function vegcarrot(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ bed: 3, row: 2.5, umbel: 2.2, twin: 2.3 }))
  const facets = ctx.once('facets', r => r.pick([6, 6, 7, 8])), a0 = rng.range(0, TAU)
  const depth = H * 0.74 * Math.max(0.45, g.deep ?? 0.9), gap = H * mix(0.24, 0.36, g.spread)
  const n = plan === 'twin' ? rng.int(3, 4) : plan === 'umbel' ? rng.int(3, 4) : rng.int(4, 5)

  const spots = []
  for (let i = 0; i < n; i++) {
    const sc = i === 0 && (plan === 'umbel' || plan === 'twin') ? 1.15 : rng.range(0.76, 1.08)
    const L = depth * sc, R = L * rng.range(0.13, 0.18) * (g.tipSize ?? 1)
    if (plan === 'row') {
      spots.push({ p: [((i / Math.max(1, n - 1)) - 0.5) * gap * (n - 1) * 0.95, 0, rng.range(-0.18, 0.18) * gap], sc, L, R })
    } else if (i === 0 && (plan === 'umbel' || plan === 'twin')) {
      spots.push({ p: [0, 0, 0], sc, L, R })
    } else {
      let p = null
      for (let k = 0; k < 16; k++) {
        const a = a0 + i * GOLDEN + k * 0.45, r = gap * Math.sqrt(i + 0.5) * (0.78 + k * 0.08)
        const q = [Math.cos(a) * r, 0, Math.sin(a) * r]
        if (spots.every(o => dist(q, o.p) > (o.R + R) * 1.9 + H * 0.07)) { p = q; break }
      }
      if (p) spots.push({ p, sc, L, R })
    }
  }
  const nPull = rng.chance(0.6) ? 1 : 0
  const pulledSpot = nPull > 0 && spots.length > 1 ? spots.pop() : null
  spots.forEach((sp, i) => {
    if (plan === 'twin' && i === 0) {
      for (const s of [-1, 1]) {
        const F = frame([Math.cos(a0) * s * sp.R * 0.35, 0, Math.sin(a0) * s * sp.R * 0.35], norm([Math.cos(a0) * s * -0.22, 1, Math.sin(a0) * s * -0.22]))
        crystalCarrot(ctx, m, F, sp.L * (s > 0 ? 1.05 : 0.88), sp.R * 0.78, { sides: facets, ph: 0.1, seed: a0 + s * 2, tone: s * 0.05 })
      }
      carrotFronds(ctx, m, [0, 0.06 * sp.L, 0], UP, H * sp.sc * 0.86, { n: 9, seed: a0 })
    } else {
      const F = frame(sp.p, norm([rng.range(-0.07, 0.07), 1, rng.range(-0.07, 0.07)]))
      const crown = crystalCarrot(ctx, m, F, sp.L, sp.R, { sides: facets, ph: i * 0.14, seed: a0 + i * 2.3, tone: rng.range(-0.08, 0.08) })
      carrotFronds(ctx, m, crown, F.y, H * sp.sc * 0.78, { n: rng.int(5, 8), seed: a0 + i * 5 })
      if (plan === 'umbel' && i === 0) carrotUmbel(ctx, m, crown, H, a0, 0.15)
    }
  })
  unifyMotion(m, 0, H, { maxFlex: 0.38, maxAmp: 0.068, ph: 0.18 })

  // Place pulled crystal carrot well clear of all upright carrots so it never overlaps them.
  if (pulledSpot) {
    const sp = pulledSpot, dirA = Math.atan2(sp.p[2], sp.p[0]) || (a0 + 1.1)
    const holeP = [Math.cos(dirA) * Math.max(len(sp.p), H * 0.36), 0, Math.sin(dirA) * Math.max(len(sp.p), H * 0.36)]
    glowHole(ctx, m, holeP, sp.R * 1.25, 14)
    const sideA = dirA + 0.32, push = Math.max(sp.L * 0.72, H * 0.38)
    const pos = add(holeP, [Math.cos(sideA) * push, sp.R * 1.15, Math.sin(sideA) * push])
    const dir = norm([Math.cos(dirA + 1.5), 0.12, Math.sin(dirA + 1.5)])
    const F = frame(pos, dir, UP), from = m.n
    const crown = crystalCarrot(ctx, m, F, sp.L * 0.92, sp.R * 0.95, { sides: facets, ph: 0.5, seed: 35, pulled: true })
    const dy = seatOnGround(m, from, -0.002 * H)
    carrotFronds(ctx, m, [crown[0], crown[1] + dy, crown[2]], F.y, H * sp.sc * 0.68, { n: 7, seed: 42, pulled: true })
    pinStill(m, from, 0.5)
  }
}

// ---- 7. BEETROOT (vegbeetroot) — Beetroots with veins of light ----

/** Deep crimson/obsidian bulbous beetroot webbed with raised bioluminescent vascular veins. */
function beetBody(ctx, m, F, L, R, { ph = 0, seed = 0, tone = 0, pulled = false } = {}) {
  const { pal, lit } = ctx
  const prof = v => {
    const r = R / L * table([[0, 0], [0.22, 0.07], [0.42, 0.24], [0.6, 0.86], [0.76, 1.02], [0.89, 0.82], [0.96, 0.36], [1, 0]], v)
    return [r, -0.84 + v * 1.04]
  }
  const bend = v => [Math.sin(v * 2.5 + seed) * 0.05 * (1 - v), Math.cos(v * 2.1 + seed) * 0.05 * (1 - v)]
  const veinField = (a, v) => {
    // Crisp branching electric light-veins etched across dark beet skin (fine sharp capillaries, not wide bands).
    const warp = Math.sin(v * 8.5 + seed) * 0.55 + Math.sin(a * 3 - v * 5) * 0.25
    const w1 = Math.abs(Math.sin(a * 5 + warp)) ** 24
    const w2 = Math.abs(Math.sin(a * 10 - v * 11 + seed * 1.7)) ** 28 * 0.82
    const w3 = Math.abs(Math.sin(a * 7 + v * 13 + seed * 0.9)) ** 30 * 0.65
    const ring = Math.abs(Math.sin(v * 18 + Math.cos(a * 4) * 0.4)) ** 24 * smooth(0.45, 0.88, v) * 0.58
    return clamp(Math.max(w1, w2, w3, ring))
  }
  rootSolid(ctx, m, F, L, {
    nu: 32, nv: 28, prof, bend,
    mod: (a, v, r) => r * (1 + 0.042 * veinField(a, v) + 0.024 * noise(Math.cos(a) * 3 + seed, v * 8, Math.sin(a) * 3)),
    paint: (u, v, p, sp) => {
      const a = u * TAU, vn = veinField(a, v), tipG = smooth(0.24, 0, v)
      // Deep velvet crimson/obsidian beet skin so fine electric veins blaze unmistakably day & night.
      const skin = tint(pal.backAt(clamp(0.05 + tone + v * 0.2)), 0.42)
      const col = mixc(skin, pal.rim, vn * 0.92)
      m.root(sp, UP, false).bind(0, ph).flex(0, 1 - v, ph)
        .skin(0.32 + vn * 0.55, 0.62 + vn * 0.34, vn * 0.22)
        .ink(ctx.mark(col, m.world(p), v), 0.5 + 0.5 * smooth(0.15, 0.85, v))
        .glow(vn > 0.45 ? pal.glow2 : pal.glow, clamp(vn * 1.0 + tipG * 0.65) * lit)
    },
  })
  const hairs = []
  for (let i = 0; i < 16; i++) {
    const v = mix(0.08, 0.48, (i + 0.5) / 16), a = i * GOLDEN + seed, [r, y] = prof(v), [bx, bz] = bend(v)
    hairs.push({ p: [Math.cos(a) * r * 0.9 + bx, y, Math.sin(a) * r * 0.9 + bz], c: [bx, y, bz], d: norm([Math.cos(a), -0.45, Math.sin(a)]), v })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, lenScale: 0.14 })
  return toWorld(F, [0, 0.175 * L, 0])
}

/** Lush rounded-heart glossy blistered beetroot/chard leaves with thick glowing midribs & lateral veins. */
function beetGreens(ctx, m, crownP, axis, H, { n = 7, seed = 0, pulled = false } = {}) {
  const { rng, pal, lit } = ctx, f0 = frame(crownP, axis)
  for (let i = 0; i < n; i++) {
    const a = pulled ? (i / Math.max(1, n - 1) - 0.5) * 1.5 : i * GOLDEN + seed
    const q = pulled ? 0.8 : Math.sqrt((i + 0.5) / n)
    const spread = pulled ? 0.45 : mix(0.24, 0.78, q)
    const localD = pulled ? norm([Math.sin(a) * 0.5, 1, 0.22]) : norm([Math.cos(a) * spread, 1.48, Math.sin(a) * spread])
    const d = norm(dirToWorld(f0, localD)), Ll = H * rng.range(0.68, 1.04) * (1.12 - q * 0.22) * (pulled ? 0.72 : 1)
    const pet = Ll * 0.42, endP = mad(crownP, d, pet), mid = add(lerp(crownP, endP, 0.5), [0, pet * 0.16, 0])
    const from = m.n
    sealedTube(m, [crownP, mid, endP], {
      sides: 6, radius: t => H * 0.018 * (1.2 - t * 0.45),
      paint: t => m.skin(0.65, 0.8).ink(pal.discAt(clamp(0.32 + t * 0.5))).glow(pal.glow, (0.48 + 0.36 * (1 - t)) * lit),
    })
    // Proud upright-cupping glossy chard/beetroot blades rising gracefully from glowing petioles.
    veinedLeaf(ctx, m, leafFrame(endP, norm(add(d, [0, -0.18, 0]))), Ll * 0.72, Ll * 0.54, {
      shape: 'heart', serr: 0, cup: 0.28, blister: 0.52, droop: pulled ? 0.16 : 0.38, veins: 7,
      glowVein: 0.76, glowEdge: 0.24, gloss: 0.84, veinCol: pal.glow, tone: rng.range(-0.1, 0.08), nu: 10, nv: 12, seed: seed + i * 3,
    })
    if (pulled) for (let k = from; k < m.n; k++) if (m.posA[k * 3 + 1] < 0.004 * H) m.posA[k * 3 + 1] = 0.004 * H
  }
}

export function vegbeetroot(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ clump: 3, giant: 2.5, row: 2.2, bolted: 2.3 }))
  const a0 = rng.range(0, TAU), depth = H * 0.6 * Math.max(0.45, g.deep ?? 0.85)
  const n = plan === 'giant' ? 3 : plan === 'row' ? rng.int(4, 5) : rng.int(3, 5)

  // Space beet bulbs cleanly so globes never fuse together.
  const spots = []
  for (let i = 0; i < n; i++) {
    const sc = i === 0 && (plan === 'giant' || plan === 'bolted') ? (plan === 'giant' ? 1.24 : 1.05) : rng.range(0.72, 0.98)
    const L = depth * sc, R = L * rng.range(0.32, 0.42) * (g.tipSize ?? 1)
    if (plan === 'row') {
      const step = Math.max(H * mix(0.32, 0.44, g.spread), R * 2.5)
      spots.push({ p: [((i / Math.max(1, n - 1)) - 0.5) * step * (n - 1), 0, rng.range(-0.14, 0.14) * step], sc, L, R })
    } else if (i === 0 && (plan === 'giant' || plan === 'bolted')) {
      spots.push({ p: [0, 0, 0], sc, L, R })
    } else {
      let p = null
      for (let k = 0; k < 16; k++) {
        const a = a0 + i * GOLDEN + k * 0.45, r = (H * mix(0.28, 0.42, g.spread) + R) * Math.sqrt(i + 0.5) * (0.72 + k * 0.08)
        const q = [Math.cos(a) * r, 0, Math.sin(a) * r]
        if (spots.every(o => dist(q, o.p) > (o.R + R) * 1.38)) { p = q; break }
      }
      if (p) spots.push({ p, sc, L, R })
    }
  }
  const nPull = rng.chance(0.58) ? 1 : 0
  const pulledSpot = nPull > 0 && spots.length > 1 ? spots.pop() : null
  spots.forEach((sp, i) => {
    const F = frame(sp.p, norm([rng.range(-0.07, 0.07), 1, rng.range(-0.07, 0.07)]))
    const crown = beetBody(ctx, m, F, sp.L, sp.R, { ph: i * 0.16, seed: a0 + i * 2.9, tone: rng.range(-0.06, 0.08) })
    beetGreens(ctx, m, crown, F.y, H * sp.sc * 0.76, { n: rng.int(6, 9), seed: a0 + i * 4 })
    if (plan === 'bolted' && i === 0) {
      const st = stalk(ctx, m, curve([crown, add(crown, [0, H * 0.5, 0]), add(crown, [Math.cos(a0) * H * 0.1, H * 1.05, Math.sin(a0) * H * 0.1])], ctx.k(16, 7)),
        H * 0.017, H * 0.005, { f0: 0, f1: 0.42, ph0: 0.15, sides: 6, ribs: 5, glow: t => [pal.glow, 0.45 * t] })
      for (let k = 0; k < 12; k++) {
        const t = mix(0.45, 0.98, k / 11), nd = st.at(t), fa = a0 + k * GOLDEN
        const fd = norm([Math.cos(fa) * 0.7, 0.5, Math.sin(fa) * 0.7])
        turned(m, nd.p, fd, H * 0.018 * (1.2 - t * 0.4), ROOTED_BALL, { sides: 6, paint: v => m.skin(0.7, 0.9).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.4 + 0.6 * v) * lit) })
      }
    }
  })
  unifyMotion(m, 0, H, { maxFlex: 0.34, maxAmp: 0.065, ph: 0.16 })

  if (pulledSpot) {
    const sp = pulledSpot, dirA = Math.atan2(sp.p[2], sp.p[0]) || (a0 + 1.5)
    const holeP = sp.p
    glowHole(ctx, m, holeP, sp.R * 0.95, 24)
    const sideA = dirA + 0.3, push = Math.max(sp.R * 2.8, sp.L * 0.65, H * 0.32)
    let pos = add(holeP, [Math.cos(sideA) * push, sp.R * 1.15, Math.sin(sideA) * push])
    if (spots.some(o => Math.hypot(pos[0] - o.p[0], pos[2] - o.p[2]) < (o.R + sp.R) * 1.75)) {
      pos = add(holeP, [Math.cos(dirA) * push * 1.3, sp.R * 1.15, Math.sin(dirA) * push * 1.3])
    }
    // Orient pulled beetroot/radish broadside so its iconic silhouette and tail always read cleanly.
    const dir = norm([Math.cos(dirA + 1.55), 0.14, Math.sin(dirA + 1.55)])
    const F = frame(pos, dir, UP), from = m.n
    const crown = beetBody(ctx, m, F, sp.L * 0.92, sp.R * 0.94, { ph: 0.45, seed: 62, pulled: true })
    const dy = seatOnGround(m, from, -0.002 * H)
    beetGreens(ctx, m, [crown[0], crown[1] + dy, crown[2]], F.y, H * sp.sc * 0.58, { n: 5, seed: 67, pulled: true })
    pinStill(m, from, 0.45)
  }
}

// ---- 8. RADISH (vegradish) — Bi-tone ember/star radishes ----

/** Plump round globe OR icicle bi-tone radish bulb: deep saturated shoulder grading sharply to incandescent tip. */
function radishBulb(ctx, m, F, L, R, { icicle = false, ph = 0, seed = 0, tone = 0, pulled = false } = {}) {
  const { pal, lit } = ctx
  const prof = v => {
    // Globe radish: crisp round-to-ovoid sphere (v = 0.34..0.94) tapering cleanly into a delicate rat-tail taproot.
    const r = R / L * (icicle
      ? table([[0, 0], [0.16, 0.16], [0.42, 0.54], [0.7, 0.88], [0.88, 1.0], [0.96, 0.58], [1, 0]], v)
      : table([[0, 0], [0.22, 0.05], [0.34, 0.16], [0.48, 0.72], [0.64, 1.0], [0.8, 0.96], [0.92, 0.64], [0.97, 0.28], [1, 0]], v))
    return [r, icicle ? -0.92 + v * 1.04 : -0.84 + v * 1.08]
  }
  const bend = v => [Math.sin(v * 2.4 + seed) * 0.04 * (1 - v), Math.cos(v * 2 + seed) * 0.04 * (1 - v)]
  rootSolid(ctx, m, F, L, {
    nu: 24, nv: 26, prof, bend,
    mod: (a, v, r) => r * (icicle ? 1 + 0.05 * Math.sin(a * 3 + v * 14 + seed) * Math.sin(Math.PI * v) : 1 + 0.025 * noise(Math.cos(a) * 3 + seed, v * 9, Math.sin(a) * 3)),
    paint: (u, v, p, sp) => {
      const a = u * TAU
      const cut = icicle ? smooth(0.45, 0.74, v) : smooth(0.46, 0.66, v)
      const hot = 1 - cut
      const swirl = icicle ? Math.abs(Math.sin(a * 3 + v * 14 + seed)) ** 10 * 0.5 : 0
      const topCol = mixc(tint(pal.backAt(clamp(0.12 + tone + v * 0.26)), 0.58), tint(pal.discAt(clamp(0.28 + tone + v * 0.34)), 0.84), 0.62)
      const col = mixc(pal.tip, topCol, cut)
      m.root(sp, UP, false).bind(0, ph).flex(0, 1 - v, ph)
        .skin(0.55 + hot * 0.35, 0.88, 0.16)
        .ink(ctx.mark(col, m.world(p), v), 0.65 + 0.35 * v)
        .glow(hot > 0.45 ? pal.glow2 : pal.glow, clamp(hot * 0.94 + swirl) * lit)
    },
  })
  const hairs = []
  for (let i = 0; i < 12; i++) {
    const v = mix(0.06, 0.4, (i + 0.5) / 12), a = i * GOLDEN + seed, [r, y] = prof(v), [bx, bz] = bend(v)
    hairs.push({ p: [Math.cos(a) * r * 0.9 + bx, y, Math.sin(a) * r * 0.9 + bz], c: [bx, y, bz], d: norm([Math.cos(a), -0.45, Math.sin(a)]), v })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, lenScale: 0.14 })
  return toWorld(F, [0, (icicle ? 0.1 : 0.22) * L, 0])
}

/** Crisp serrated lyre-lobed radish rosette. */
function radishTops(ctx, m, crownP, axis, H, { n = 6, seed = 0, pulled = false } = {}) {
  const { rng, pal } = ctx, f0 = frame(crownP, axis)
  for (let i = 0; i < n; i++) {
    const a = pulled ? (i / Math.max(1, n - 1) - 0.5) * 1.4 : i * GOLDEN + seed
    const q = pulled ? 0.8 : Math.sqrt((i + 0.5) / n)
    const spread = pulled ? 0.45 : mix(0.34, 0.96, q)
    const localD = pulled ? norm([Math.sin(a) * 0.5, 1, 0.22]) : norm([Math.cos(a) * spread, 1, Math.sin(a) * spread])
    const d = norm(dirToWorld(f0, localD)), Ll = H * rng.range(0.54, 0.88) * (1.1 - q * 0.26) * (pulled ? 0.72 : 1)
    const pet = Ll * 0.22, endP = mad(crownP, d, pet)
    const from = m.n
    sealedTube(m, [crownP, endP], { sides: 4, radius: t => H * 0.015 * (1 - t * 0.4), paint: () => m.skin(0.5, 0.55).ink(pal.leafAt(0.28)).glow() })
    veinedLeaf(ctx, m, leafFrame(endP, d), Ll * 0.88, Ll * 0.48, {
      shape: 'lyre', serr: 0.15, cup: 0.2, droop: pulled ? 0.12 : 0.44, veins: 6, glowVein: 0.3, glowEdge: 0.44, gloss: 0.45, tone: rng.range(-0.08, 0.1), nu: 7, nv: 10, seed: seed + i * 3,
    })
    if (pulled) for (let k = from; k < m.n; k++) if (m.posA[k * 3 + 1] < 0.004 * H) m.posA[k * 3 + 1] = 0.004 * H
  }
}

export function vegradish(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ bunch: 3, icicle: 2.5, ring: 2.2, scattered: 2.3 }))
  const icicle = plan === 'icicle', a0 = rng.range(0, TAU)
  const depth = H * (icicle ? 0.78 : 0.62) * Math.max(0.45, g.deep ?? 0.85)
  const n = plan === 'bunch' ? rng.int(4, 6) : rng.int(4, 6), gap = H * mix(0.24, 0.38, g.spread)

  // Space radishes cleanly apart so round bulbs never meld into a single cloud.
  const spots = []
  for (let i = 0; i < n; i++) {
    const sc = rng.range(0.76, 1.08), L = depth * sc
    const R = L * (icicle ? rng.range(0.18, 0.24) : rng.range(0.27, 0.34)) * (g.tipSize ?? 1)
    if (plan === 'ring') {
      const a = a0 + i / n * TAU, r = Math.max(gap * 1.1, R * 1.45 / Math.sin(Math.PI / Math.max(3, n)))
      spots.push({ p: [Math.cos(a) * r, 0, Math.sin(a) * r], sc, L, R })
    } else {
      let p = null
      for (let k = 0; k < 16; k++) {
        const a = a0 + i * GOLDEN + k * 0.45, r = (gap * 0.7 + R) * Math.sqrt(i + 0.4) * (0.72 + k * 0.08)
        const q = [Math.cos(a) * r, 0, Math.sin(a) * r]
        if (spots.every(o => dist(q, o.p) > (o.R + R) * 1.35)) { p = q; break }
      }
      if (p) spots.push({ p, sc, L, R })
    }
  }
  if (plan === 'ring') {
    const st = stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.52, 0], [Math.cos(a0) * H * 0.06, H * 1.05, Math.sin(a0) * H * 0.06]], ctx.k(14, 6)),
      H * 0.014, H * 0.005, { f0: 0, f1: 0.42, ph0: 0.15, sides: 6, flare: 0.25 })
    for (let k = 0; k < 8; k++) {
      const t = mix(0.52, 1, k / 7), nd = st.at(t), fa = a0 + k * GOLDEN
      const fd = norm([Math.cos(fa) * 0.7, 0.7, Math.sin(fa) * 0.7]), ped = H * 0.07, fp = mad(nd.p, fd, ped)
      sealedTube(m, [nd.p, fp], { sides: 3, radius: () => H * 0.0035, paint: () => m.skin(0.5, 0.5).ink(pal.stemAt(0.7)).glow() })
      starFlower(ctx, m, frame(fp, fd), H * rng.range(0.045, 0.068), { petals: 4, cup: 0.16, reflex: 0.12, glow: 0.88, cone: true, seed: k })
    }
  }
  const nPull = plan === 'scattered' ? 2 : rng.chance(0.55) ? 1 : 0
  const pulledList = []
  while (pulledList.length < nPull && spots.length > 2) pulledList.push(spots.pop())
  spots.forEach((sp, i) => {
    const F = frame(sp.p, norm([rng.range(-0.07, 0.07), 1, rng.range(-0.07, 0.07)]))
    const crown = radishBulb(ctx, m, F, sp.L, sp.R, { icicle, ph: i * 0.13, seed: a0 + i * 2.1, tone: rng.range(-0.08, 0.08) })
    radishTops(ctx, m, crown, F.y, H * sp.sc * 0.72, { n: rng.int(6, 8), seed: a0 + i * 3 })
  })
  unifyMotion(m, 0, H, { maxFlex: 0.34, maxAmp: 0.065, ph: 0.16 })

  pulledList.forEach((sp, i) => {
    const dirA = Math.atan2(sp.p[2], sp.p[0]) || (a0 + i * 1.8)
    glowHole(ctx, m, sp.p, sp.R * 1.0, 30 + i)
    const sideA = dirA + 0.3, push = Math.max(sp.R * 2.8, sp.L * 0.62, H * 0.3)
    let pos = add(sp.p, [Math.cos(sideA) * push, sp.R * 1.1, Math.sin(sideA) * push])
    if (spots.some(o => Math.hypot(pos[0] - o.p[0], pos[2] - o.p[2]) < (o.R + sp.R) * 1.75)) {
      pos = add(sp.p, [Math.cos(dirA) * push * 1.3, sp.R * 1.1, Math.sin(dirA) * push * 1.3])
    }
    // Orient pulled beetroot/radish broadside so its iconic silhouette and tail always read cleanly.
    const dir = norm([Math.cos(dirA + 1.55), 0.14, Math.sin(dirA + 1.55)])
    const F = frame(pos, dir, UP), from = m.n
    const crown = radishBulb(ctx, m, F, sp.L * 0.92, sp.R * 0.94, { icicle, ph: 0.4 + i * 0.15, seed: 50 + i * 4, pulled: true })
    const dy = seatOnGround(m, from, -0.002 * H)
    radishTops(ctx, m, [crown[0], crown[1] + dy, crown[2]], F.y, H * sp.sc * 0.56, { n: 5, seed: 55 + i * 3, pulled: true })
    pinStill(m, from, 0.4 + i * 0.15)
  })
}

// ---- 9. ONION (vegonion) — Nested translucent glass onion bulbs & firework umbels ----

/** Concentric 3-layer translucent glass onion bulb with meridian ribs and glowing root beard. */
function glassOnion(ctx, m, F, L, R, { ph = 0, seed = 0, tone = 0, pulled = false } = {}) {
  const { pal, lit } = ctx
  const prof = v => {
    const r = R / L * table([[0, 0], [0.05, 0.3], [0.18, 0.82], [0.42, 1.02], [0.68, 0.8], [0.85, 0.34], [0.95, 0.22], [1, 0]], v)
    return [r, -0.58 + v * 1.0]
  }
  rootSolid(ctx, m, F, L, {
    nu: 16, nv: 6,
    prof: v => [R / L * 0.34 * Math.sin(v * Math.PI) ** 0.5, -0.58 + v * 0.14],
    paint: (u, v, p, sp) => m.root(sp, UP, false).bind(0, ph).flex(0, 0.05, ph).skin(0.4, 0.5).ink(pal.stemAt(0.25), 0.65).glow(pal.glow, 0.25 * lit),
  })
  rootSolid(ctx, m, F, L, {
    nu: 14, nv: 12,
    prof: v => { const [r] = prof(v); return [r * 0.38, -0.55 + v * 0.78] },
    paint: (u, v, p, sp) => m.root(sp, UP, false).bind(0, ph).flex(0, v, ph)
      .skin(0.85, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.72 + 0.28 * Math.sin(v * Math.PI)) * lit),
  })
  rootSolid(ctx, m, F, L, {
    nu: 20, nv: 16, glass: true,
    prof: v => { const [r] = prof(v); return [r * 0.7, -0.56 + v * 0.88] },
    mod: (a, v, r) => r * (1 + 0.025 * Math.abs(Math.cos(a * 6))),
    paint: (u, v, p, sp) => {
      const mer = Math.abs(Math.cos(u * TAU * 6)) ** 14
      m.root(sp, UP, false).bind(0, ph).flex(0, v, ph)
        .skin(0.84 - mer * 0.25, 0.95, 0.55)
        .ink(pal.discAt(clamp(0.32 + tone + v * 0.45)), 1)
        .glow(pal.glow, clamp(0.28 + mer * 0.55) * lit)
    },
  })
  rootSolid(ctx, m, F, L, {
    nu: 28, nv: 22, glass: true,
    prof,
    mod: (a, v, r) => r * (1 + 0.03 * Math.abs(Math.cos(a * 7 + seed)) + 0.018 * noise(Math.cos(a) * 3 + seed, v * 7, Math.sin(a) * 3)),
    paint: (u, v, p, sp) => {
      const mer = Math.abs(Math.cos(u * TAU * 7 + seed)) ** 18
      const col = mixc(pal.backAt(clamp(0.36 + tone + v * 0.3)), pal.rim, mer * 0.6)
      m.root(sp, UP, false).bind(0, ph).flex(0, v, ph)
        .skin(0.88 - mer * 0.35, 0.96, 0.42)
        .ink(ctx.mark(col, m.world(p), v), 0.75 + 0.25 * v)
        .glow(pal.glow, clamp(mer * 0.55 + smooth(0.12, 0, v) * 0.4) * lit)
    },
  })
  const hairs = []
  for (let i = 0; i < 20; i++) {
    const a = i * GOLDEN + seed, q = Math.sqrt((i + 0.5) / 20), r = (R / L) * 0.26 * q
    hairs.push({ p: [Math.cos(a) * r, -0.56, Math.sin(a) * r], c: [0, -0.56, 0], d: norm([Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35]), v: 0.05 })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, thick: 0.005, lenScale: 0.28 })
  return toWorld(F, [0, 0.34 * L, 0])
}

/** Gracefully curving hollow tubular onion shoots + towering spherical firework allium flower. */
function onionShoots(ctx, m, crownP, axis, H, { n = 6, bloom = false, ph = 0, seed = 0, pulled = false } = {}) {
  const { rng, pal, lit } = ctx, f0 = frame(crownP, axis)
  for (let i = 0; i < n; i++) {
    const a = pulled ? (i / Math.max(1, n - 1) - 0.5) * 1.2 : i * GOLDEN + seed
    const q = pulled ? 0.8 : Math.sqrt((i + 0.5) / n)
    const spread = pulled ? 0.38 : mix(0.14, 0.56, q)
    const localD = pulled ? norm([Math.sin(a) * 0.35, 1, 0.18]) : norm([Math.cos(a) * spread, 1, Math.sin(a) * spread])
    const d = norm(dirToWorld(f0, localD)), L = H * rng.range(0.56, 0.94) * (1.06 - q * 0.24) * (pulled ? 0.78 : 1)
    const outRad = norm([d[0], 0, d[2]])
    const N = ctx.k(14, 5), pts = []; let p = crownP, e = d
    for (let j = 0; j <= N; j++) {
      const f = j / N
      pts.push(p); p = mad(p, e, L / N)
      e = norm(add(e, [outRad[0] * (pulled ? 0.1 : 0.42 * q) / N, -(pulled ? 0.48 : 1.18 + q * 0.55) / N * f, outRad[2] * (pulled ? 0.1 : 0.42 * q) / N]))
    }
    const from = m.n
    sealedTube(m, pts, {
      sides: ctx.sides(7), cap: 'point',
      radius: t => H * 0.019 * (1.1 - t * 0.8),
      paint: t => {
        const ring = Math.abs(Math.sin(t * 28 + seed)) ** 26
        m.skin(0.68, 0.85, 0.12).ink(pal.leafAt(clamp(0.22 + t * 0.62)), 0.6 + 0.4 * t).glow(pal.glow, (ring * 0.55 + t ** 3 * 0.35) * lit)
      },
    })
    if (pulled) for (let k = from; k < m.n; k++) if (m.posA[k * 3 + 1] < 0.004 * H) m.posA[k * 3 + 1] = 0.004 * H
  }
  if (bloom && !pulled) {
    const sh = H * rng.range(0.95, 1.15), top = add(crownP, [Math.cos(seed) * H * 0.06, sh, Math.sin(seed) * H * 0.06])
    const st = stalk(ctx, m, curve([crownP, add(crownP, [Math.cos(seed) * H * 0.02, sh * 0.5, Math.sin(seed) * H * 0.02]), top], ctx.k(16, 7)),
      H * 0.02, H * 0.012, {
        f0: 0, f1: 0.42, ph0: ph, sides: 8, flare: 0,
        radius: t => H * mix(0.018, 0.011, t) * (1 + 0.45 * Math.exp(-((t - 0.24) ** 2) * 35)),
        glow: t => [pal.glow, 0.3 * Math.exp(-((t - 0.24) ** 2) * 35)],
      })
    const R = H * rng.range(0.11, 0.16), nf = Math.max(24, ctx.count(52))
    turned(m, mad(st.tip, st.dir, -R * 0.12), st.dir, R * 0.16, PROFILES.ball, { sides: 7, paint: () => m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.85 * lit) })
    for (let i = 0; i < nf; i++) {
      const y = 1 - (i + 0.5) / nf * 1.85, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + seed
      const dd = [Math.cos(a) * r, y, Math.sin(a) * r], fp = mad(st.tip, dd, R * 0.88)
      sealedTube(m, [st.tip, fp], { sides: 3, cap: 'round', radius: () => H * 0.0018, paint: t => m.skin(0.6, 0.7).ink(pal.threadAt(0.3 + t * 0.6)).glow(pal.glow, t * 0.35 * lit) })
      turned(m, fp, dd, R * 0.085, [[0, -0.2], [0.3, 0], [1, 0.55], [0.65, 1.3], [0, 1.6]], {
        sides: 5, paint: v => m.skin(0.82, 0.9, 0.3).ink(pal.discAt(0.45 + v * 0.55)).glow(i % 2 ? pal.glow2 : pal.glow, (0.45 + 0.55 * v) * lit),
      })
    }
  }
}

export function vegonion(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ blooming: 3, shallot: 2.5, giant: 2.2, harvest: 2.3 }))
  const a0 = rng.range(0, TAU), depth = H * 0.42 * Math.max(0.45, g.deep ?? 0.8)
  const n = plan === 'giant' ? 1 : plan === 'shallot' ? rng.int(4, 5) : rng.int(3, 5)
  const gap = H * mix(0.2, 0.34, g.spread)

  const spots = []
  for (let i = 0; i < n; i++) {
    const sc = i === 0 && (plan === 'giant' || plan === 'blooming') ? (plan === 'giant' ? 1.42 : 1.12) : rng.range(0.74, 1.0)
    const L = depth * sc, R = L * rng.range(0.42, 0.52) * (g.tipSize ?? 1)
    if (i === 0 && (plan === 'giant' || plan === 'blooming')) { spots.push({ p: [0, 0, 0], sc, L, R }); continue }
    let p = null
    for (let k = 0; k < 16; k++) {
      const a = a0 + i * GOLDEN + k * 0.45, r = (gap * 0.72 + R) * Math.sqrt(i + 0.4) * (0.72 + k * 0.08)
      const q = [Math.cos(a) * r, 0, Math.sin(a) * r]
      if (spots.every(o => dist(q, o.p) > (o.R + R) * 1.24)) { p = q; break }
    }
    if (p) spots.push({ p, sc, L, R })
  }
  const nPull = plan === 'harvest' ? 2 : plan === 'giant' ? 0 : rng.chance(0.5) ? 1 : 0
  const pulledList = []
  while (pulledList.length < nPull && spots.length > 1) pulledList.push(spots.pop())

  spots.forEach((sp, i) => {
    const F = frame(sp.p, norm([rng.range(-0.06, 0.06), 1, rng.range(-0.06, 0.06)]))
    const crown = glassOnion(ctx, m, F, sp.L, sp.R, { ph: i * 0.16, seed: a0 + i * 2.3, tone: rng.range(-0.08, 0.08) })
    onionShoots(ctx, m, crown, F.y, H * sp.sc * 0.72, { n: rng.int(5, 8), bloom: plan === 'blooming' ? i < 2 : i === 0 && rng.chance(0.45), ph: 0.15, seed: a0 + i * 3 })
  })
  unifyMotion(m, 0, H, { maxFlex: 0.36, maxAmp: 0.068, ph: 0.16 })

  pulledList.forEach((sp, i) => {
    const dirA = Math.atan2(sp.p[2], sp.p[0]) || (a0 + i * 1.9)
    glowHole(ctx, m, sp.p, sp.R * 0.95, 40 + i)
    const sideA = dirA + 0.3, push = Math.max(sp.R * 2.8, H * 0.32)
    let pos = add(sp.p, [Math.cos(sideA) * push, sp.R * 1.1, Math.sin(sideA) * push])
    if (spots.some(o => Math.hypot(pos[0] - o.p[0], pos[2] - o.p[2]) < (o.R + sp.R) * 1.75)) {
      pos = add(sp.p, [Math.cos(dirA) * push * 1.3, sp.R * 1.1, Math.sin(dirA) * push * 1.3])
    }
    // Orient pulled glass onion broadside so its glowing concentric layers and shoots face the viewer cleanly.
    const dir = norm([Math.cos(dirA + 1.55), 0.15, Math.sin(dirA + 1.55)])
    const F = frame(pos, dir, UP), from = m.n
    const crown = glassOnion(ctx, m, F, sp.L * 0.9, sp.R * 0.92, { ph: 0.45 + i * 0.15, seed: 70 + i * 3, pulled: true })
    const dy = seatOnGround(m, from, -0.002 * H)
    onionShoots(ctx, m, [crown[0], crown[1] + dy, crown[2]], F.y, H * sp.sc * 0.62, { n: 5, bloom: false, ph: 0.45 + i * 0.15, seed: 75 + i * 2, pulled: true })
    pinStill(m, from, 0.45 + i * 0.15)
  })
}

// ---- 10. GARLIC (veggarlic) — Clove lanterns & 360-degree coiled scapes ----

/** Multi-clove glowing garlic bulb with solid central hardneck stem connecting basal plate to crown (zero floating!). */
function garlicBulb(ctx, m, F, L, R, { cloves = 8, open = false, ph = 0, seed = 0, pulled = false } = {}) {
  const { pal, lit } = ctx, rN = R / L
  // Basal disc holding all cloves and central hardneck stem tightly together (solid).
  rootSolid(ctx, m, F, L, {
    nu: 18, nv: 8,
    prof: v => [rN * 0.68 * Math.sin(v * Math.PI) ** 0.5, -0.48 + v * 0.18],
    paint: (u, v, p, sp) => m.root(sp, UP, false).bind(0, ph).flex(0, 0.05, ph).skin(0.35, 0.45).ink(pal.stemAt(0.25), 0.65).glow(),
  })
  // Solid central hardneck core rising straight from basal disc to crown so open bulbs never detach their top neck!
  rootSolid(ctx, m, F, L, {
    nu: 10, nv: 10,
    prof: v => [rN * 0.17 * Math.sin(Math.PI * clamp(0.06 + v * 0.92)) ** 0.25 * (v === 0 || v === 1 ? 0 : 1), -0.44 + v * 0.88],
    paint: (u, v, p, sp) => m.root(sp, UP, false).bind(0, ph).flex(0, v, ph).skin(0.55, 0.65).ink(pal.stemAt(clamp(0.3 + v * 0.45)), 0.72).glow(pal.glow, 0.25 * lit),
  })
  // Individual glowing crescent cloves packed in a ring around the central hardneck stem.
  m.at(F, L)
  for (let i = 0; i < cloves; i++) {
    const a = i / cloves * TAU + seed, ca = Math.cos(a), sa = Math.sin(a)
    const cPh = (ph + i / cloves) % 1
    // Keep clove splay cohesive so open garlic reads as a half-peeled glowing lotus hugging the central core.
    const splay = open ? 0.16 : 0.03
    const cw = rN * Math.min(0.46, TAU / cloves * 0.46), cd = rN * 0.34
    surface(m, ctx.k(10, 6), ctx.k(12, 6), (u, v) => {
      const b = u * TAU, cb = Math.cos(b), sb = Math.sin(b)
      const env = Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.96)) ** 0.62 * (1.08 - v * 0.22)
      const env0 = v === 0 || v === 1 ? 0 : env
      const radLoc = cb * cd * env0 * (cb > 0 ? 1.15 : 0.68)
      const tanLoc = sb * cw * env0
      const rMid = rN * (0.44 * (1 - v * 0.5) + splay * v * 0.85) + 0.14 * rN * Math.sin(v * Math.PI)
      const y = -0.44 + v * 0.86
      const rx = rMid + radLoc
      return [ca * rx - sa * tanLoc, y, sa * rx + ca * tanLoc]
    }, {
      loop: true,
      paint: (u, v) => {
        const y = -0.44 + v * 0.86, ridge = Math.max(0, Math.cos(u * TAU)) ** 2.5
        const col = mixc(tint(pal.backAt(clamp(0.16 + v * 0.45)), 0.72), pal.tip, ridge * 0.52)
        m.root([0, y, 0], UP, false).bind(0, cPh).flex(0, v, cPh)
          .skin(0.72, 0.88, 0.35)
          .ink(col, 0.52 + 0.48 * ridge)
          .glow(i % 2 ? pal.glow2 : pal.glow, clamp(0.24 + ridge * 0.52 + smooth(0.65, 1, v) * 0.42) * lit)
      },
    })
  }
  m.at()
  if (!open) {
    rootSolid(ctx, m, F, L, {
      nu: Math.max(24, cloves * 4), nv: 18, glass: true,
      prof: v => [rN * table([[0, 0], [0.06, 0.36], [0.22, 0.94], [0.46, 1.06], [0.72, 0.84], [0.88, 0.36], [0.96, 0.24], [1, 0]], v), -0.48 + v * 0.96],
      mod: (a, v, r) => r * (1 + 0.055 * Math.cos((a - seed) * cloves) * Math.sin(Math.PI * v)),
      paint: (u, v, p, sp) => {
        const valley = Math.max(0, -Math.cos((u * TAU - seed) * cloves)) ** 4
        m.root(sp, UP, false).bind(0, ph).flex(0, v, ph)
          .skin(0.9 - valley * 0.3, 0.9, 0.45)
          .ink(mixc(pal.rim, pal.backAt(0.5), valley * 0.5), 0.8 + 0.2 * v)
          .glow(pal.glow, valley * 0.4 * lit)
      },
    })
  }
  const hairs = []
  for (let i = 0; i < 18; i++) {
    const a = i * GOLDEN + seed, q = Math.sqrt((i + 0.5) / 18), r = rN * 0.45 * q
    hairs.push({ p: [Math.cos(a) * r, -0.46, Math.sin(a) * r], c: [0, -0.46, 0], d: norm([Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4]), v: 0.05 })
  }
  rootHairs(ctx, m, F, L, hairs, { ph, pulled, thick: 0.0045, lenScale: 0.24 })
  return toWorld(F, [0, 0.36 * L, 0])
}

/** Gracefully curving V-folded keeled garlic leaves + iconic 360-degree coiled hardneck scape & glowing bulbil spathe. */
function garlicTop(ctx, m, crownP, axis, H, { scape = true, ph = 0, seed = 0, pulled = false } = {}) {
  const { rng, pal, lit } = ctx, f0 = frame(crownP, axis), rankA = seed
  const nL = pulled ? 4 : rng.int(5, 7)
  const neckH = H * (pulled ? 0.14 : 0.24), neckTop = mad(crownP, axis, neckH)
  const neckS = stalk(ctx, m, [crownP, lerp(crownP, neckTop, 0.5), neckTop], H * 0.022, H * 0.014, { f0: 0, f1: pulled ? 0 : 0.14, ph0: ph, sides: 7, flare: 0.15 })
  for (let i = 0; i < nL; i++) {
    const t = mix(0.25, 0.98, i / Math.max(1, nL - 1)), nd = neckS.at(t), s = i % 2 ? 1 : -1
    const la = rankA + (s > 0 ? 0 : Math.PI) + rng.range(-0.14, 0.14)
    const localD = pulled ? norm([Math.cos(la) * 0.42, 0.9, Math.sin(la) * 0.42]) : norm([Math.cos(la) * mix(0.88, 0.34, t), 0.72 + t * 0.35, Math.sin(la) * mix(0.88, 0.34, t)])
    const d = norm(dirToWorld(f0, localD)), Ll = H * mix(0.54, 0.74, 1 - t * 0.36) * (pulled ? 0.68 : 1), W = H * 0.052
    const N = ctx.k(15, 6), pts = []; let p = nd.p, e = d
    const archPull = pulled ? 0.45 : mix(2.35, 1.35, t)
    for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, e, Ll / N); e = norm(add(e, [0, -archPull / N * (j / N), 0])) }
    const fs = frames(cleanPath(pts)), from = m.n
    surface(m, 4, N, (u, v) => {
      const fr = fs[Math.round(v * N)], x = (u - 0.5) * 2
      const w = W * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.14 + v * 0.86)) ** 0.5) * (1 - smooth(0.58, 1, v) * 0.94)
      const sd = len(cross(fr.y, UP)) > 1e-4 ? norm(cross(fr.y, UP)) : fr.x, nn = cross(sd, fr.y)
      return add(fr.o, add(mul(sd, x * w * 0.5), mul(nn, Math.abs(x) * w * 0.32)))
    }, {
      thin: true, paint: (u, v, wp) => {
        const ax = Math.abs(u - 0.5) * 2, keel = 1 - smooth(0, 0.2, ax), edge = smooth(0.8, 1, ax)
        m.root(wp, UP, false).skin(0.68, 0.58).ink(pal.leafAt(clamp(0.2 + v * 0.6 + ax * 0.1)), 0.6 + 0.4 * v).glow(pal.glow, clamp(keel * 0.44 + edge * 0.36) * lit)
      },
    })
    if (pulled) for (let k = from; k < m.n; k++) if (m.posA[k * 3 + 1] < 0.004 * H) m.posA[k * 3 + 1] = 0.004 * H
  }
  if (scape && !pulled) {
    const loopR = H * rng.range(0.088, 0.128), loopY = neckTop[1] + H * 0.26
    const X = [Math.cos(rankA + 0.4), 0, Math.sin(rankA + 0.4)], Z = [-X[2], 0, X[0]]
    const center = add([neckTop[0], loopY, neckTop[2]], mul(X, -loopR))
    const N = ctx.k(34, 14), pts = []
    for (let i = 0; i <= N; i++) {
      const t = i / N
      if (t < 0.26) {
        const u = t / 0.26
        pts.push([neckTop[0], mix(neckTop[1], loopY, u), neckTop[2]])
      } else if (t < 0.8) {
        const u = (t - 0.26) / 0.54, ang = u * TAU
        pts.push(add(center, add(mul(X, Math.cos(ang) * loopR), add(mul(UP, Math.sin(ang) * loopR), mul(Z, smooth(0, 1, u) * H * 0.055)))))
      } else {
        const u = (t - 0.8) / 0.2
        pts.push(add([neckTop[0], loopY + u * H * 0.26, neckTop[2]], add(mul(X, u * u * loopR * 0.45), mul(Z, H * 0.055))))
      }
    }
    const sc = stalk(ctx, m, pts, H * 0.015, H * 0.01, { f0: neckS.f1, f1: 0.44, ph0: ph, sides: 7, flare: 0, glow: t => [pal.glow, 0.36 * t] })
    turned(m, sc.tip, sc.dir, H * 0.024, [[0, -0.25], [0.45, 0], [1.15, 0.8], [1.25, 1.8], [0.65, 3.0], [0.22, 4.6], [0, 6.4]], {
      sides: ctx.sides(9), paint: v => m.skin(0.78, 0.85, 0.25).ink(pal.discAt(clamp(0.35 + v * 0.55))).glow(v < 0.45 ? pal.glow2 : pal.glow, (0.5 + 0.5 * Math.sin(v * Math.PI)) * lit),
    })
    const fSp = frame(mad(sc.tip, sc.dir, H * 0.036), sc.dir)
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU + seed, bd = norm(add(mul(fSp.x, Math.cos(a)), add(mul(fSp.z, Math.sin(a)), mul(sc.dir, 0.3))))
      turned(m, mad(fSp.o, bd, H * 0.014), bd, H * 0.014, ROOTED_BALL, { sides: 6, paint: v => m.skin(0.85, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.65 + 0.35 * v) * lit) })
    }
  }
}

export function veggarlic(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ hardneck: 3, braid: 2.5, open: 2.3, wild: 2.2 }))
  const a0 = rng.range(0, TAU), depth = H * 0.38 * Math.max(0.45, g.deep ?? 0.8)
  const n = plan === 'braid' ? rng.int(3, 4) : rng.int(2, 4), gap = H * mix(0.24, 0.36, g.spread)
  const cloves = Math.round(clamp(g.arms ?? 8, 6, 11))

  const spots = []
  for (let i = 0; i < n; i++) {
    const sc = i === 0 ? 1.12 : rng.range(0.78, 1.0), L = depth * sc, R = L * rng.range(0.42, 0.52) * (g.tipSize ?? 1)
    if (i === 0) { spots.push({ p: [0, 0, 0], sc, L, R }); continue }
    let p = null
    for (let k = 0; k < 16; k++) {
      const a = a0 + i * GOLDEN + k * 0.45, r = (gap * 0.72 + R) * Math.sqrt(i + 0.3) * (0.72 + k * 0.08)
      const q = [Math.cos(a) * r, 0, Math.sin(a) * r]
      if (spots.every(o => dist(q, o.p) > (o.R + R) * 1.28)) { p = q; break }
    }
    if (p) spots.push({ p, sc, L, R })
  }
  const nPull = rng.chance(0.55) ? 1 : 0
  const pulledSpot = nPull > 0 && spots.length > 1 ? spots.pop() : null

  spots.forEach((sp, i) => {
    const F = frame(sp.p, norm([rng.range(-0.06, 0.06), 1, rng.range(-0.06, 0.06)]))
    const crown = garlicBulb(ctx, m, F, sp.L, sp.R, { cloves, open: plan === 'open', ph: i * 0.2, seed: a0 + i * 2.1 })
    garlicTop(ctx, m, crown, F.y, H * sp.sc * 0.84, { scape: plan !== 'open' || i === 0, ph: 0.16, seed: a0 + i * 1.4 })
  })
  unifyMotion(m, 0, H, { maxFlex: 0.38, maxAmp: 0.068, ph: 0.16 })

  if (pulledSpot) {
    const sp = pulledSpot, dirA = Math.atan2(sp.p[2], sp.p[0]) || (a0 + 1.8)
    glowHole(ctx, m, sp.p, sp.R * 0.95, 52)
    const sideA = dirA + 0.3, push = Math.max(sp.R * 2.8, H * 0.32)
    let pos = add(sp.p, [Math.cos(sideA) * push, sp.R * 1.1, Math.sin(sideA) * push])
    if (spots.some(o => Math.hypot(pos[0] - o.p[0], pos[2] - o.p[2]) < (o.R + sp.R) * 1.75)) {
      pos = add(sp.p, [Math.cos(dirA) * push * 1.3, sp.R * 1.1, Math.sin(dirA) * push * 1.3])
    }
    const dir = norm([Math.cos(dirA + 1.5), 0.14, Math.sin(dirA + 1.5)])
    const F = frame(pos, dir, UP), from = m.n
    const crown = garlicBulb(ctx, m, F, sp.L * 0.92, sp.R * 0.94, { cloves, open: true, ph: 0.5, seed: 84, pulled: true })
    const dy = seatOnGround(m, from, -0.002 * H)
    garlicTop(ctx, m, [crown[0], crown[1] + dy, crown[2]], F.y, H * sp.sc * 0.54, { scape: false, ph: 0.5, seed: 88, pulled: true })
    pinStill(m, from, 0.5)
  }
}
