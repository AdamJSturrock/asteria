// Nested scales (miniature families 2-3 levels deep inside any organ socket) and three-tier epibiont stacks
// (host -> planet-suited epiphyte -> crust colony) available as dials on any family.
import {
  add, clamp, cross, curve, dirToWorld, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld,
} from '../core/math.js'
import { Rng } from '../core/rng.js'
import { fbm, noise } from '../core/noise.js'
import { paint, PALETTES } from '../core/palette.js'
import { PlantMesh } from '../core/mesh.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { FORMS } from '../core/skeleton.js'
import { FAMILIES, GENES } from '../families/registry.js'
import { resolve } from '../genome.js'
import { ORGANS } from './organs.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { GROWTHS } from './growths.js'
import { ROOTS } from './roots.js'
import { graftCollar, seal, shiftPal, stickToVertex, unifyStem, UP } from './structures-util.js'
import './colony.js'
import '../families/structures.js'

Object.assign(GENES, {
  nestDepth: [0, 3, 0, 'Nest depth', 'structure'],
  nestScale: [0.16, 0.42, 0.28, 'Nested scale', 'structure'],
  epibiont: [0, 1, 0, 'Epibionts', 'structure'],
})

const SKIP_FAMILIES = new Set(['russianforest', 'hosttower', 'flockweed', 'chainlord', 'spanbridge'])

// Single-centre, fast-building families suited for mounting as epiphytes on branch forks without scattered bases.
const EPIPHYTE_POOLS = {
  water: ['flutedanemone', 'hyperleaf', 'frothcoral'],
  frost: ['rimewood', 'opalfern', 'geodepod', 'mobius'],
  arid: ['lavaspine', 'foambush', 'geodepod', 'beetleleaf'],
  lush: ['opalfern', 'soapbloom', 'beetleleaf', 'mobius', 'klein', 'hyperleaf', 'bottlewood', 'plumepalm'],
}

// =================================================================================================
// 1. MINIATURE FAMILY BUILDER & STAMPER (grows any registered family into a socket at reduced detail)
// =================================================================================================

function makeSubContext(parentCtx, genome, family, detail, mesh) {
  const base = new Rng(`sub:${genome.family}:${genome.seed}`)
  const pal = parentCtx._subPal ?? paint(typeof genome.palette === 'string' ? PALETTES[genome.palette] : genome.palette, genome.hue)
  const H = genome.height, memo = new Map()
  const ctx = {
    genome, family, mesh, g: genome.genes, pal, detail, height: H, water: !!family.water,
    rng: base.fork('body'), drift: parentCtx.drift, lit: parentCtx.lit, veins: 0,
    fine: Math.max(0.32, Math.sqrt(detail)),
    k: (n, min = 3) => Math.max(min, Math.round(n * Math.max(0.28, Math.sqrt(detail)))),
    sides: n => Math.max(3, Math.round(n * Math.max(0.35, Math.sqrt(detail)))),
    count: n => Math.max(1, Math.round(n * Math.max(0.08, detail))),
    once(key, make) { if (!memo.has(key)) memo.set(key, make(base.fork('once:' + key))); return memo.get(key) },
    ground: p => 0.55 + 0.45 * smooth(0, H * 0.08, p[1]),
    mark: c => c,
    lenses: [],
    _nested: true,
    _epibiontDone: true,
    _nestDone: true,
    fork: label => ({ ...ctx, rng: base.fork(label) }),
  }
  return ctx
}

function stockSubBuild(ctx, m) {
  const formFn = FORMS[ctx.genome.form] ?? FORMS.vase
  const stemFn = STEMS[ctx.genome.stem] ?? STEMS.smooth
  const coverFn = COVERS[ctx.genome.cover] ?? COVERS.bare
  const growthFn = GROWTHS[ctx.genome.growth] ?? GROWTHS.none
  const tipFn = ORGANS[ctx.genome.tip] ?? ORGANS.crown
  const sk = formFn(ctx.fork('form').rng, { ...ctx.g, height: ctx.height })
  stemFn(ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); coverFn(ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); growthFn(ctx.fork('growth'), m, sk)
  const tips = [...sk.tips].sort((a, b) => b.r - a.r || b.p[1] - a.p[1])
  const n = Math.max(1, Math.round(tips.length * (ctx.g.tipCount ?? 1)))
  const R = ctx.height * (ctx.family.headSize ?? 0.12) * (ctx.g.tipSize ?? 1) / Math.max(1, Math.sqrt(n) * 0.42)
  const r = ctx.fork('heads').rng, kept = []
  for (const t of tips.slice(0, n)) if (!kept.some(q => dist(q.p, t.p) < R * (ctx.family.headGap ?? 0.95))) kept.push(t)
  kept.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); tipFn(ctx.fork('head' + i), m, frame(t.p, t.dir), R * r.range(0.75, 1.15), t) })
}

/** Build any registered family into a standalone PlantMesh at reduced detail, sealed and budget-checked. */
export function buildSubPlant(parentCtx, familyId, seed, subDetail, { pal = null, maxTris = 5500, overrides = {} } = {}) {
  const family = FAMILIES.get(familyId)
  if (!family || SKIP_FAMILIES.has(familyId)) return null
  const partial = {
    family: familyId, seed,
    genes: { epibiont: 0, nestDepth: 0, holeCount: 0, deep: 0, ...(overrides.genes ?? {}) },
    ...overrides,
  }
  partial.roots = 'none'
  let genome
  try { genome = resolve(partial) } catch { return null }
  genome.genes.epibiont = 0; genome.genes.nestDepth = 0; genome.genes.holeCount = 0; genome.genes.deep = 0
  genome.roots = 'none'

  const sub = new PlantMesh()
  const subCtx = makeSubContext({ ...parentCtx, _subPal: pal }, genome, family, clamp(subDetail, 0.05, 0.45), sub)
  try {
    if (family.build) family.build(subCtx, sub)
    else stockSubBuild(subCtx, sub)
  } catch { return null }
  if (sub.n < 6 || sub.triangles < 4 || sub.triangles > maxTris) return null
  seal(sub, 0)

  const P = sub.posA, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < sub.n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    if (!Number.isFinite(x + y + z)) return null
    if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z
    if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z
  }
  const hSpan = Math.max(hi[1] - lo[1], 1e-4)
  const wSpan = Math.max(hi[0] - lo[0], hi[2] - lo[2], 1e-4)
  // Reject sub-plants with floating fragments so mounting them onto a host never introduces detached pieces.
  const up = new Int32Array(sub.n), used = new Uint8Array(sub.n)
  for (let i = 0; i < sub.n; i++) up[i] = i
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) up[rb] = ra }
  for (const L of [sub.solid, sub.veil, sub.clear]) {
    for (let t = 0; t < L.length; t += 3) {
      const a = L[t], b = L[t + 1], c = L[t + 2]
      used[a] = used[b] = used[c] = 1
      join(a, b); join(a, c)
    }
  }
  const eps = Math.max(hSpan, wSpan) * 0.03, eps2 = eps * eps
  const cells = new Map()
  const keyOf = (ix, iy, iz) => `${ix},${iy},${iz}`
  for (let i = 0; i < sub.n; i++) {
    if (!used[i]) continue
    const k = keyOf(Math.floor(P[i * 3] / eps), Math.floor(P[i * 3 + 1] / eps), Math.floor(P[i * 3 + 2] / eps))
    let bucket = cells.get(k)
    if (!bucket) cells.set(k, bucket = [])
    if (bucket.length < 64) bucket.push(i)
  }
  for (let i = 0; i < sub.n; i++) {
    if (!used[i]) continue
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    const ix = Math.floor(x / eps), iy = Math.floor(y / eps), iz = Math.floor(z / eps)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const bucket = cells.get(keyOf(ix + dx, iy + dy, iz + dz))
      if (!bucket) continue
      for (let q = 0; q < bucket.length; q++) {
        const j = bucket[q]
        if (find(i) === find(j)) continue
        const ux = P[j * 3] - x, uy = P[j * 3 + 1] - y, uz = P[j * 3 + 2] - z
        if (ux * ux + uy * uy + uz * uz <= eps2) join(i, j)
      }
    }
  }
  const compMinY = new Map()
  for (let i = 0; i < sub.n; i++) {
    if (!used[i]) continue
    const r = find(i), y = P[i * 3 + 1]
    const prev = compMinY.get(r)
    if (prev === undefined || y < prev) compMinY.set(r, y)
  }
  const baseLimit = lo[1] + hSpan * 0.06
  for (const minY of compMinY.values()) if (minY > baseLimit) return null
  const cx = (lo[0] + hi[0]) * 0.5, cz = (lo[2] + hi[2]) * 0.5
  let baseR = 0
  for (let i = 0; i < sub.n; i++) {
    if (P[i * 3 + 1] <= lo[1] + hSpan * 0.14) {
      const r = Math.hypot(P[i * 3] - cx, P[i * 3 + 2] - cz)
      if (r > baseR) baseR = r
    }
  }
  return { mesh: sub, genome, lo, hi, hSpan, wSpan, cx, cz, baseR }
}

/** Stamp a built sub-plant into mesh `m` at frame `f`, scaled to `targetHeight`. */
export function stampSubMesh(m, built, f, targetHeight, {
  sink = 0.07, glowBoost = 1, flex = 0, phase = 0, swing = 0, swayPhase = phase, pivot = f.o, pivAxis = f.y, part = 0,
} = {}) {
  const sub = built.mesh, scale = targetHeight / Math.max(built.hSpan, built.wSpan * 0.65, 1e-4)
  const base = m.n, P = sub.posA, N = sub.norA, I = sub.inkA, G = sub.glowA, S = sub.skinA
  const drop = targetHeight * sink, ax = norm(pivAxis)
  const maxReach = Math.max(targetHeight * 1.15, built.wSpan * scale * 0.7, 1e-4)
  const sp = swayPhase - Math.floor(swayPhase), ph = phase - Math.floor(phase)

  while (m.n + sub.n >= m.cap) m.grow()
  for (let i = 0; i < sub.n; i++) {
    const p3 = i * 3, p4 = i * 4
    const lx = (P[p3] - built.cx) * scale, ly = (P[p3 + 1] - built.lo[1]) * scale - drop, lz = (P[p3 + 2] - built.cz) * scale
    const wp = toWorld(f, [lx, ly, lz])
    const rawN = dirToWorld(f, [N[p3], N[p3 + 1], N[p3 + 2]])
    const wn = len(rawN) > 1e-6 ? norm(rawN) : UP
    const dst = base + i, d3 = dst * 3, d4 = dst * 4, d7 = dst * 7
    m.posA[d3] = wp[0]; m.posA[d3 + 1] = wp[1]; m.posA[d3 + 2] = wp[2]
    m.norA[d3] = wn[0]; m.norA[d3 + 1] = wn[1]; m.norA[d3 + 2] = wn[2]
    m.inkA[d4] = I[p4]; m.inkA[d4 + 1] = I[p4 + 1]; m.inkA[d4 + 2] = I[p4 + 2]; m.inkA[d4 + 3] = I[p4 + 3]
    m.glowA[d4] = G[p4]; m.glowA[d4 + 1] = G[p4 + 1]; m.glowA[d4 + 2] = G[p4 + 2]; m.glowA[d4 + 3] = clamp(G[p4 + 3] * glowBoost)
    m.skinA[d4] = S[p4]; m.skinA[d4 + 1] = S[p4 + 1]; m.skinA[d4 + 2] = S[p4 + 2]
    m.skinA[d4 + 3] = clamp(dist(wp, pivot) / maxReach, 0, 1)
    m.bindA[d4] = flex; m.bindA[d4 + 1] = ph; m.bindA[d4 + 2] = swing; m.bindA[d4 + 3] = sp
    m.rootA[d7] = part ? pivot[0] : wp[0]; m.rootA[d7 + 1] = part ? pivot[1] : wp[1]; m.rootA[d7 + 2] = part ? pivot[2] : wp[2]
    m.rootA[d7 + 3] = ax[0]; m.rootA[d7 + 4] = ax[1]; m.rootA[d7 + 5] = ax[2]; m.rootA[d7 + 6] = part
  }
  m.n = base + sub.n
  for (let i = 0; i < sub.solid.length; i++) m.solid.push(base + sub.solid[i])
  for (let i = 0; i < sub.veil.length; i++) m.veil.push(base + sub.veil[i])
  for (let i = 0; i < sub.clear.length; i++) m.clear.push(base + sub.clear[i])
  return { from: base, to: m.n, scale, baseR: built.baseR * scale }
}

// =================================================================================================
// 2. NESTED SCALES (recursive miniature trees / miniature families 2-3 levels deep in any socket)
// =================================================================================================

/** Grow one compact recursive miniature tree at frame `f` of height `H`, recursing down `depth` levels. */
function nestedTree(ctx, m, f, H, depth, maxDepth, opts) {
  if (depth > maxDepth || H < ctx.height * 0.006 || m.triangles > opts.budget) return
  const { rng, lit } = ctx
  const level = depth - 1
  const pal = opts.pals[Math.min(level, opts.pals.length - 1)]
  const style = opts.style
  const scaleStep = opts.scaleStep
  const sides = Math.max(3, Math.round(ctx.sides(level === 0 ? 7 : level === 1 ? 5 : 4)))
  const segs = Math.max(2, Math.round(ctx.k(level === 0 ? 7 : level === 1 ? 4 : 3, 2)))
  const r0 = H * (level === 0 ? 0.068 : level === 1 ? 0.088 : 0.105)
  const sink = -r0 * 1.15

  // Organic buttress rootlets at Level 1 hugging into the host bough tip (never a mechanical pipe flange).
  if (level === 0) {
    const nRoot = 4, r0A = rng.range(0, TAU)
    m.at(f, 1)
    for (let k = 0; k < nRoot; k++) {
      const a = r0A + k / nRoot * TAU + rng.range(-0.2, 0.2), ca = Math.cos(a), sa = Math.sin(a)
      const pts = [
        [ca * r0 * 0.45, r0 * 1.35, sa * r0 * 0.45],
        [ca * r0 * 1.12, r0 * 0.22, sa * r0 * 1.12],
        [ca * r0 * 1.25, -r0 * 0.85, sa * r0 * 1.25],
      ]
      const rt0 = m.solid.length
      tube(m, pts, {
        keepRoot: true, sides: 4, cap: 'point', radius: t => r0 * mix(0.46, 0.14, t),
        paint: t => m.skin(0.32, 0.48).ink(pal.stemAt(0.12 + t * 0.22).map(c => c * 0.62), 0.55 + 0.35 * (1 - t)).glow(),
      })
      seal(m, rt0)
    }
    m.at()
  }

  // Build miniature trunk with organic S-curve lean and smooth base flare.
  const splitFrac = style === 'umbrella' ? 0.56 : style === 'pagoda' ? 0.86 : style === 'bonsai' ? 0.54 : 0.44
  const trunkH = H * splitFrac
  const leanA = rng.range(0, TAU), leanAmt = style === 'bonsai' ? 0.28 : style === 'weeping' ? 0.16 : 0.11
  const leanV = add(mul(f.x, Math.cos(leanA) * leanAmt * trunkH), mul(f.z, Math.sin(leanA) * leanAmt * trunkH))
  const tPts = Array.from({ length: segs + 1 }, (_, i) => {
    const t = i / segs, s = Math.sin(t * Math.PI * 0.88)
    return add(mad(f.o, f.y, mix(sink, trunkH, t)), mul(leanV, s))
  })
  const t0 = m.solid.length
  m.at()
  tube(m, tPts, {
    keepRoot: true, sides, cap: 'round',
    radius: t => r0 * mix(1.0, style === 'pagoda' ? 0.24 : 0.48, t ** 0.85) * (1 + (level === 0 ? 0.62 : 0.38) * Math.exp(-t * 9)),
    paint: t => {
      const dark = mix(0.7, 1.0, level / Math.max(1, maxDepth - 1))
      m.skin(0.36 + level * 0.14, 0.54).ink(pal.stemAt(clamp(0.16 + t * 0.65)).map(c => c * dark), 0.6 + 0.4 * t)
        .glow(pal.glow, (level >= 1 ? 0.14 + t * 0.26 : t * 0.12) * lit)
    },
  })
  seal(m, t0)

  const trunkTop = tPts[tPts.length - 1]
  const trunkDir = norm(sub(trunkTop, tPts[Math.max(0, tPts.length - 2)]))

  const wantArms = level === 0 ? opts.arms1 : level === 1 ? opts.arms2 : opts.arms3
  const arms = Math.max(3, Math.round(wantArms * clamp(0.45 + ctx.detail * 0.55, 0.5, 1)))
  const a0 = rng.range(0, TAU)
  const childTips = []

  if (style === 'pagoda' && depth < maxDepth) {
    childTips.push({ p: trunkTop, dir: trunkDir, r: r0 * 0.24, scale: 0.72 })
  }

  for (let i = 0; i < arms; i++) {
    const q = arms > 1 ? i / (arms - 1) : 0.5
    const a = style === 'bonsai'
      ? a0 + (i - (arms - 1) * 0.5) * 0.95 + rng.range(-0.14, 0.14)
      : a0 + i / arms * TAU + rng.range(-0.18, 0.18)
    const radial = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const startT = style === 'pagoda' ? mix(0.36, 0.9, q) : style === 'bonsai' ? mix(0.44, 0.95, q) : mix(0.84, 1.0, (i % 2) * 0.5)
    const idx = clamp(Math.round(startT * (tPts.length - 1)), 1, tPts.length - 1)
    const startP = tPts[idx]
    const bLen = H * (style === 'umbrella' ? 0.46 : style === 'pagoda' ? mix(0.48, 0.22, q) : style === 'weeping' ? 0.54 : 0.48) * rng.range(0.85, 1.12)
    const spread = style === 'umbrella' ? 0.92 : style === 'pagoda' ? 0.94 : style === 'bonsai' ? 0.88 : 0.74
    const lift = style === 'weeping' ? 0.44 : style === 'umbrella' ? 0.44 : style === 'pagoda' ? 0.34 : 0.66
    const midP = add(startP, add(mul(radial, bLen * spread * 0.52), mul(f.y, bLen * lift * (style === 'weeping' ? 0.82 : 0.48))))
    const endP = add(startP, add(mul(radial, bLen * spread), mul(f.y, bLen * (style === 'weeping' ? 0.14 : lift))))
    const bSegs = Math.max(2, segs - 1)
    const bPts = curve([mad(startP, radial, -r0 * 0.2), midP, endP], bSegs)
    const bR0 = r0 * mix(0.52, 0.32, startT * 0.5), bR1 = bR0 * 0.36
    const bt0 = m.solid.length
    tube(m, bPts, {
      keepRoot: true, sides: Math.max(3, sides - 1), cap: 'round',
      radius: t => mix(bR0, bR1, t ** 0.85),
      paint: t => {
        m.skin(0.42 + level * 0.15, 0.58).ink(pal.stemAt(clamp(0.32 + t * 0.58)), 0.65 + 0.35 * t)
          .glow(level >= 1 ? pal.glow : pal.glow2, (level >= 1 ? 0.18 + t * 0.35 : smooth(0.55, 1, t) * 0.22) * lit)
      },
    })
    seal(m, bt0)
    const endDir = style === 'weeping'
      ? norm(add(f.y, mul(radial, 0.28)))
      : norm(add(sub(endP, bPts[bPts.length - 2]), mul(f.y, 0.72)))
    childTips.push({ p: endP, dir: endDir, r: bR1, scale: style === 'pagoda' ? mix(1.05, 0.65, q) : rng.range(0.86, 1.12) })
  }

  if (depth < maxDepth) {
    for (let i = 0; i < childTips.length; i++) {
      if (m.triangles > opts.budget) break
      const ct = childTips[i]
      nestedTree(ctx.fork('n' + depth + '_' + i), m, frame(ct.p, ct.dir), H * scaleStep * ct.scale, depth + 1, maxDepth, opts)
    }
  } else {
    // Deepest micro-treelets: lush glowing 3-frond miniature bonsai canopy parasols crowning every Level-3 twig!
    const leafPal = opts.pals[opts.pals.length - 1]
    for (let i = 0; i < childTips.length; i++) {
      const ct = childTips[i], rad = Math.max(ct.r * 3.8, H * 0.26)
      const cf = frame(mad(ct.p, ct.dir, -rad * 0.1), ct.dir), phi = a0 + i * GOLDEN
      m.at(cf, rad)
      // Tiny glowing central bud
      turned(m, [0, 0, 0], UP, 0.36, [[0, 0], [0.85, 0.45], [0, 1.1]], {
        sides: 4, paint: v => m.skin(0.75, 0.85, 0.25).ink(leafPal.tip).glow(leafPal.glow2, (0.45 + 0.55 * v) * lit),
      })
      // 3 radiating miniature translucent foliage fans forming a lush tiered micro-canopy
      for (let k = 0; k < 3; k++) {
        const ka = phi + k / 3 * TAU, ca = Math.cos(ka), sa = Math.sin(ka)
        surface(m, 2, 2, (u, v) => {
          const s = (u - 0.5) * 2
          const bw = 0.72 * Math.sin(Math.PI * clamp(0.14 + v * 0.86))
          const r = 0.08 + v * 1.18, y = 0.16 + v * 0.52 - v * v * 0.36 + (1 - Math.abs(s)) * 0.14 * v
          return [ca * r - sa * s * bw, y, sa * r + ca * s * bw]
        }, {
          thin: true, paint: (u, v) => {
            const rim = Math.max(smooth(0.65, 1, v), Math.abs(u - 0.5) * 2)
            m.skin(0.84, 0.62, 0.24).ink(leafPal.leafAt(clamp(0.28 + v * 0.68)), 0.65 + 0.35 * v)
              .glow(i % 2 ? leafPal.glow : leafPal.glow2, (0.28 + 0.58 * rim) * lit)
          },
        })
      }
      m.at()
    }
  }
}

/**
 * Mount a 2- or 3-level nested miniature plant at organ socket `f` of radius `R`.
 * Uses stem-coupled motion (`unifyStem`, part = 0) so levels 1, 2, 3 never tear or slip during beating or breathing.
 */
export function nestedOrgan(ctx, m, f, R, opts = {}) {
  const from = m.n
  const stemFlex = opts.flex ?? m.b[0], stemPhase = opts.phase ?? m.b[1]
  const depth = clamp(Math.round(opts.depth ?? ctx.g.nestDepth ?? 2), 1, 3)
  const scaleStep = clamp(opts.scale ?? ctx.g.nestScale ?? 0.3, 0.18, 0.42)
  const budget = opts.budget ?? Math.min(114000, Math.round(98000 * Math.max(0.25, ctx.detail)))
  const pal = opts.pal ?? ctx.pal
  const hueStep = opts.hueStep ?? ctx.once('nestHue', r => r.sign() * r.range(26, 52))
  const pals = [
    shiftPal(pal, hueStep * 0.55, 0.03, 1.08),
    shiftPal(pal, hueStep * 1.25, 0.08, 1.16),
    shiftPal(pal, hueStep * 1.95, 0.14, 1.24),
  ]
  const style = opts.style ?? ctx.once('nestStyle', r => r.pick(['vase', 'umbrella', 'pagoda', 'weeping', 'bonsai']))
  const offset = opts.offset ?? [0, 0, 0]

  if (opts.useFamily && depth <= 2 && m.triangles < budget - 3500) {
    const built = buildSubPlant(ctx, opts.useFamily, Math.floor(ctx.rng.next() * 9999) + 1, ctx.detail * 0.28, {
      pal: pals[0], maxTris: 3600,
    })
    if (built && built.baseR / Math.max(built.hSpan, 1e-4) < 0.55) {
      graftCollar(ctx, m, f, Math.max(R * 0.22, built.baseR * (R * 1.5 / built.hSpan) * 1.15), R * 0.16, { pal: pals[0], sides: 7, rootlets: 3 })
      stampSubMesh(m, built, f, R * 1.55, { flex: stemFlex, phase: stemPhase, swing: R * 0.12, pivot: f.o, pivAxis: f.y, part: 0 })
      unifyStem(m, from, f.o, f.y, { flex: stemFlex, phase: stemPhase, swing: R * 0.12, span: R * 1.75, swayPhase: stemPhase, offset })
      m.at()
      return
    }
  }

  const miniH = R * (opts.tall ?? 1.58)
  nestedTree(ctx, m, f, miniH, 1, depth, {
    style, scaleStep, pals, budget,
    arms1: opts.arms1 ?? 5, arms2: opts.arms2 ?? 4, arms3: opts.arms3 ?? 3,
  })
  unifyStem(m, from, f.o, f.y, {
    flex: stemFlex, phase: stemPhase, swing: R * 0.12, span: miniH * 1.35, swayPhase: stemPhase, offset,
  })
  m.at()
}

// Register universal nested organ so any family or genome with tip: 'nested' grows nested miniature plants.
ORGANS.nested = (ctx, m, f, R, tip) => {
  ctx._nestDone = true
  const depth = Math.max(2, Math.round(ctx.g.nestDepth || 2))
  nestedOrgan(ctx, m, f, R, { depth, scale: ctx.g.nestScale ?? 0.3, tip })
}

// =================================================================================================
// 3. THREE-TIER EPIBIONTS (Host -> Planet-Suited Epiphyte -> Crust Colony)
// =================================================================================================

/** Choose a Tier 2 epiphyte family (from FAMILIES) and Tier 3 crust morphology suited to this planet. */
export function pickPlanetGuests(ctx) {
  const w = ctx.genome.world?.finish ?? {}
  const water = ctx.water || ctx.family?.habitat === 'reef'
  const cold = (w.frost ?? 0) > 0.32
  const arid = (w.dust ?? 0) > 0.24 || (w.ember ?? 0) > 0.24 || ctx.family?.habitat === 'dryland'
  const rng = ctx.fork('guests').rng

  const poolKey = water ? 'water' : cold ? 'frost' : arid ? 'arid' : 'lush'
  const avail = EPIPHYTE_POOLS[poolKey].filter(id => FAMILIES.has(id) && id !== ctx.genome.family && !SKIP_FAMILIES.has(id))
  const fallback = [...FAMILIES.keys()].filter(id => id !== ctx.genome.family && !SKIP_FAMILIES.has(id) && FAMILIES.get(id).habitat !== 'adrift')
  const pool = avail.length ? avail : fallback

  const epiA = pool.length ? rng.pick(pool) : null
  const epiB = pool.length > 1 ? rng.pick(pool.filter(x => x !== epiA)) : epiA

  const crustKind = water ? 'polyp' : cold ? 'rime' : arid ? 'ember' : rng.pick(['lichen', 'moss'])
  const epiShift = rng.sign() * rng.range(72, 132)
  const crustShift = -Math.sign(epiShift) * rng.range(78, 138)
  return {
    poolKey,
    epiphytes: [epiA, epiB].filter(Boolean),
    crustKind,
    epiPal: shiftPal(ctx.pal, epiShift, 0.04, 1.15),
    epiPal2: shiftPal(ctx.pal, epiShift * 0.65, 0.06, 1.12),
    crustPal: shiftPal(ctx.pal, crustShift, 0.1, 1.26),
  }
}

/** Lush botanical epiphyte builder (bromeliad urn-rosette, staghorn antler-fronds, or epiphytic orchid spray). */
function buildBespokeEpiphyte(ctx, m, f, size, pal, kind) {
  const { rng, lit } = ctx
  const a0 = rng.range(0, TAU)
  m.at(f, size)

  // Compact fleshy basal pseudobulb anchoring inside the mossy pocket
  turned(m, [0, -0.04, 0], UP, 0.17, [[0, 0], [0.85, 0.28], [1, 0.82], [0.55, 1.25], [0, 1.38]], {
    sides: ctx.sides(8),
    paint: v => m.skin(0.48, 0.62).ink(pal.stemAt(0.2 + v * 0.55), 0.55 + 0.45 * v).glow(pal.glow, v * 0.3 * lit),
  })

  if (kind === 'staghorn') {
    // Broad arching fluted staghorn fronds radiating out like glowing elk-antlers
    const n = ctx.k(8, 5)
    for (let i = 0; i < n; i++) {
      const q = i / n, a = a0 + i * GOLDEN, ca = Math.cos(a), sa = Math.sin(a)
      const l = mix(0.72, 1.15, q) * rng.range(0.88, 1.12), w = mix(0.2, 0.28, 1 - q)
      const flare = mix(0.35, 0.95, q)
      surface(m, ctx.k(5, 3), ctx.k(9, 5), (u, v) => {
        const s = (u - 0.5) * 2
        const fork = 1 + 0.38 * smooth(0.55, 1, v) * Math.abs(Math.sin(s * Math.PI))
        const bw = w * Math.sin(Math.PI * clamp(0.06 + v * 0.94)) ** 0.65 * fork
        const rad = 0.06 + v * l * flare
        const y = v * l * (1.08 - flare * 0.56) - v * v * l * 0.34 + Math.abs(s) * bw * 0.2
        return [ca * rad - sa * s * bw, y, sa * rad + ca * s * bw]
      }, {
        thin: true, paint: (u, v) => {
          const edge = Math.abs(u - 0.5) * 2
          m.skin(0.76, 0.58, 0.22).ink(pal.leafAt(clamp(0.2 + v * 0.68)), 0.55 + 0.45 * v)
            .glow(pal.glow, (smooth(0.76, 1, edge) * 0.42 + smooth(0.72, 1, v) * 0.48) * lit)
        },
      })
    }
  } else if (kind === 'orchid') {
    // Rosette of curved glossy strap-leaves + graceful arching spray of glowing lantern-blossoms
    for (let i = 0; i < 6; i++) {
      const a = a0 + i / 6 * TAU + rng.range(-0.2, 0.2), ca = Math.cos(a), sa = Math.sin(a)
      surface(m, 3, 6, (u, v) => {
        const s = (u - 0.5) * 2, bw = 0.15 * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.75
        const rad = 0.06 + v * 0.68, y = 0.08 + v * 0.38 - v * v * 0.32
        return [ca * rad - sa * s * bw, y, sa * rad + ca * s * bw]
      }, {
        thin: true, paint: (u, v) => m.skin(0.68, 0.72, 0.16).ink(pal.leafAt(0.18 + v * 0.55), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.75, 1, v) * 0.3 * lit),
      })
    }
    const dirA = a0 + 0.4, ca = Math.cos(dirA), sa = Math.sin(dirA)
    const spPts = curve([[0, 0.06, 0], [ca * 0.12, 0.55, sa * 0.12], [ca * 0.38, 0.96, sa * 0.38], [ca * 0.62, 0.84, sa * 0.62]], 9)
    const t0 = m.solid.length
    tube(m, spPts, {
      keepRoot: true, sides: 5, cap: 'point', radius: t => mix(0.052, 0.022, t),
      paint: t => m.skin(0.5, 0.68).ink(pal.stemAt(0.3 + t * 0.6)).glow(pal.glow, 0.32 * lit),
    })
    seal(m, t0)
    for (let k = 0; k < 4; k++) {
      const p = spPts[Math.min(spPts.length - 1, 4 + k)]
      const bDir = norm([ca * 0.5 + Math.cos(a0 + k * 2) * 0.4, 0.6, sa * 0.5 + Math.sin(a0 + k * 2) * 0.4])
      turned(m, p, bDir, 0.18 * mix(1.1, 0.72, k / 3), [[0, 0], [0.45, 0.25], [1, 0.85], [0.75, 1.15], [0, 0.75]], {
        sides: 6, section: a => 1 + 0.22 * Math.cos(a * 3),
        paint: v => m.skin(0.78, 0.88, 0.32).ink(pal.discAt(0.3 + v * 0.7)).glow(pal.glow2, (0.42 + 0.55 * v) * lit),
      })
    }
  } else {
    // Bromeliad rosette: rich swirling urn of arched leaves + luminous central torch-spike
    const n = ctx.k(11, 6)
    for (let i = 0; i < n; i++) {
      const q = i / n, a = a0 + i * GOLDEN, ca = Math.cos(a), sa = Math.sin(a)
      const l = mix(0.62, 1.05, q) * rng.range(0.86, 1.12), w = mix(0.14, 0.22, 1 - q), flare = mix(0.26, 0.92, q)
      surface(m, ctx.k(4, 2), ctx.k(8, 4), (u, v) => {
        const s = (u - 0.5) * 2
        const bw = w * Math.sin(Math.PI * clamp(0.06 + v * 0.94)) ** 0.72
        const rad = 0.08 + v * l * flare
        const y = v * l * (1.06 - flare * 0.52) - v * v * l * 0.28 + Math.abs(s) * bw * 0.24
        return [ca * rad - sa * s * bw, y, sa * rad + ca * s * bw]
      }, {
        thin: true, paint: (u, v) => {
          const edge = Math.abs(u - 0.5) * 2
          m.skin(0.74, 0.62, 0.2).ink(pal.leafAt(clamp(0.18 + v * 0.68)), 0.55 + 0.45 * v)
            .glow(pal.glow, (smooth(0.76, 1, edge) * 0.44 + (1 - smooth(0, 0.18, edge)) * 0.34) * v * lit)
        },
      })
    }
    const spH = 1.08, spPts = [[0, 0.04, 0], [0.04, spH * 0.52, 0.03], [0.02, spH, -0.02]]
    const t0 = m.solid.length
    tube(m, spPts, {
      keepRoot: true, sides: 5, cap: 'round', radius: t => mix(0.055, 0.025, t),
      paint: t => m.skin(0.5, 0.7).ink(pal.discAt(0.3 + t * 0.6)).glow(pal.glow2, (0.3 + t * 0.5) * lit),
    })
    seal(m, t0)
    for (let k = 0; k < 5; k++) {
      const a = a0 + k * GOLDEN, p = lerp(spPts[1], spPts[2], k / 4)
      turned(m, p, norm([Math.cos(a), 0.5, Math.sin(a)]), 0.088, [[0, 0], ...PROFILES.drop], {
        sides: 6, paint: v => m.skin(0.75, 0.88).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.45 + 0.55 * v) * lit),
      })
    }
  }
  m.at()
}

/** Build one Tier 3 crust colony patch directly onto a Tier 2 epiphyte surface spot. */
function buildCrustPatch(ctx, m, spot, size, kind, pal) {
  const { rng, lit } = ctx
  const f = frame(mad(spot.p, spot.n, -size * 0.14), spot.n)
  m.at(f, size)

  if (kind === 'lichen') {
    const tiers = 2, nLobes = rng.int(5, 8), ph = rng.range(0, TAU)
    for (let t = 0; t < tiers; t++) {
      const s = t === 0 ? 1 : 0.62, yOff = t * 0.2
      surface(m, ctx.k(14, 8), 4, (u, v) => {
        const a = u * TAU, b = v * Math.PI
        const lobe = 1 + 0.26 * Math.sin(a * nLobes + ph + t)
        const r = Math.sin(b) * s * lobe
        const y = yOff + (1 - Math.cos(b)) * 0.18 * s + (v > 0.4 && v < 0.75 ? 0.06 * Math.sin(a * nLobes + ph) : 0)
        return [Math.cos(a) * r, y, Math.sin(a) * r]
      }, {
        loop: true, paint: (u, v) => {
          const rim = smooth(0.3, 0.58, v) * smooth(0.9, 0.58, v)
          m.skin(0.58, 0.48, 0.14).ink(pal.discAt(clamp(0.2 + rim * 0.75 + t * 0.2)), 0.6 + 0.4 * rim)
            .glow(pal.glow, rim * 0.85 * lit)
        },
      })
    }
  } else if (kind === 'moss') {
    surface(m, ctx.k(12, 8), 4, (u, v) => {
      const a = u * TAU, b = v * Math.PI
      const r = Math.sin(b) * (1 + 0.16 * Math.cos(a * 5))
      return [Math.cos(a) * r, (1 - Math.cos(b)) * 0.36, Math.sin(a) * r]
    }, {
      loop: true, paint: (u, v) => m.skin(0.75, 0.28).ink(pal.leafAt(clamp(0.28 + (1 - Math.abs(v - 0.5) * 2) * 0.6)), 0.55 + 0.45 * Math.sin(v * Math.PI)).glow(pal.glow, 0.28 * lit),
    })
    for (let k = 0; k < 4; k++) {
      const a = k * GOLDEN, q = 0.22 + (k / 4) * 0.46
      const baseP = [Math.cos(a) * q, 0.34, Math.sin(a) * q]
      const dir = norm([Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25])
      turned(m, baseP, dir, 0.28, [[0, 0], ...PROFILES.club], {
        sides: 5, paint: v => m.skin(0.72, 0.82).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, smooth(0.4, 1, v) * 0.92 * lit),
      })
    }
  } else if (kind === 'polyp') {
    surface(m, 10, 4, (u, v) => {
      const a = u * TAU, b = v * Math.PI, r = Math.sin(b) * 0.95
      return [Math.cos(a) * r, (1 - Math.cos(b)) * 0.28, Math.sin(a) * r]
    }, {
      loop: true, paint: (u, v) => m.skin(0.65, 0.85, 0.3).ink(pal.stemAt(0.35 + v * 0.4)).glow(pal.glow, 0.35 * lit),
    })
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.4, d = k === 0 ? 0 : 0.45
      turned(m, [Math.cos(a) * d, 0.22, Math.sin(a) * d], norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), 0.35, [[0, 0], [0.55, 0.25], [0.9, 0.9], [0.6, 1.15], [0, 0.85]], {
        sides: 6, paint: v => m.skin(0.78, 0.9, 0.35).ink(pal.discAt(0.3 + v * 0.7)).glow(pal.glow2, (0.4 + 0.6 * v) * lit),
      })
    }
  } else if (kind === 'rime') {
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * TAU, dir = norm([Math.cos(a) * 0.65, 0.75, Math.sin(a) * 0.65])
      turned(m, [0, 0.05, 0], dir, 0.42 * (k === 0 ? 1.25 : 0.9), [[0, 0], ...PROFILES.crystal], {
        sides: 4, paint: v => m.skin(0.45, 0.98, 0.55).ink(pal.discAt(0.45 + v * 0.55)).glow(pal.glow, (0.38 + 0.6 * v) * lit),
      })
    }
  } else {
    surface(m, 10, 4, (u, v) => {
      const a = u * TAU, b = v * Math.PI, r = Math.sin(b) * (1 + 0.18 * Math.cos(a * 4))
      return [Math.cos(a) * r, (1 - Math.cos(b)) * 0.26, Math.sin(a) * r]
    }, {
      loop: true, paint: (u, v) => m.skin(0.25, 0.65, 0.15).ink(pal.base.map(c => c * 0.55 + 0.04)).glow(pal.glow, smooth(0.35, 0.65, v) * 0.8 * lit),
    })
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1, d = 0.34
      turned(m, [Math.cos(a) * d, 0.24, Math.sin(a) * d], UP, 0.28, PROFILES.ball, {
        sides: 6, paint: v => m.skin(0.5, 0.9).ink(pal.tip).glow(pal.glow2, 0.94 * lit),
      })
    }
  }
  m.at()
}

/** Pick well-spaced surface sites on newly written Tier 2 epiphyte vertices [start..end) and grow Tier 3 crusts on them. */
function mountCrustsOnRange(ctx, m, start, end, epiSize, crustKind, crustPal, maxPatches = 7) {
  if (end - start < 12) return
  const rng = ctx.fork('crust').rng, P = m.posA, N = m.norA
  let minY = 1e9, maxY = -1e9
  for (let i = start; i < end; i++) { const y = P[i * 3 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y }
  const spanY = Math.max(maxY - minY, 1e-4)

  const spots = [], want = Math.max(3, Math.round(maxPatches * clamp(0.4 + ctx.detail * 0.6, 0.4, 1)))
  const minGap = epiSize * 0.25
  const tries = want * 28
  for (let t = 0; t < tries && spots.length < want; t++) {
    const i = rng.int(start, end - 1)
    const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
    const relY = (p[1] - minY) / spanY
    if (relY < 0.15 || relY > 0.9) continue
    let n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]
    if (len(n) < 0.2) continue
    n = norm(n)
    if (n[1] < -0.15) continue
    if (spots.some(s => dist(s.p, p) < minGap)) continue
    spots.push({ p, n })
  }
  const crustR = clamp(epiSize * 0.165, ctx.height * 0.011, ctx.height * 0.048)
  for (let k = 0; k < spots.length; k++) {
    buildCrustPatch(ctx.fork('c' + k), m, spots[k], crustR * rng.range(0.78, 1.24), crustKind, crustPal)
  }
}

/**
 * Mount Tier 2 epiphytes + Tier 3 crusts at a list of host fork/ledge sites:
 * site = { p, center?, up, r, flex, phase, size?, hostV? }.
 * Uses stem-coupled motion (`unifyStem`, part = 0) matched to the host's breathing offset so nothing ever slips.
 */
export function mountThreeTiers(ctx, m, sites, opts = {}) {
  if (!sites.length) return
  const guests = opts.guests ?? pickPlanetGuests(ctx)
  const rng = ctx.fork('tiers').rng
  const H = ctx.height
  const budget = opts.budget ?? Math.min(112000, Math.round(98000 * Math.max(0.28, ctx.detail)))
  const epiDetail = clamp(ctx.detail * 0.32, 0.09, 0.36)
  const cache = new Map()
  const bespokeKinds = ['rosette', 'staghorn', 'orchid']

  for (let i = 0; i < sites.length; i++) {
    if (m.triangles > budget - 1800) break
    const s = sites[i]
    const epiSize = s.size ?? clamp(H * rng.range(0.16, 0.24), H * 0.1, H * 0.28)
    const epiPal = i % 2 === 0 ? guests.epiPal : guests.epiPal2
    const famId = guests.epiphytes.length ? guests.epiphytes[i % guests.epiphytes.length] : null
    const up = norm(s.up ?? UP)
    const f = frame(s.p, up)
    const from = m.n

    let built = null
    if (famId) {
      const ck = `${famId}:${i % 2}`
      if (!cache.has(ck)) {
        const sub = buildSubPlant(ctx, famId, ctx.genome.seed * 17 + 31 + i * 7, epiDetail, {
          pal: epiPal, maxTris: Math.min(4800, Math.max(1200, Math.floor((budget - m.triangles) / Math.max(1, sites.length - i)))),
        })
        cache.set(ck, sub && sub.baseR / Math.max(sub.hSpan, 1e-4) < 0.42 ? sub : null)
      }
      built = cache.get(ck)
    }

    // Dark mossy bark-pocket hugging the fork with fine clasping rootlets (bridges multi-stem bases cleanly)
    const baseRad = built ? Math.max(epiSize * 0.19, (built.baseR / Math.max(built.hSpan, built.wSpan * 0.65, 1e-4)) * epiSize * 1.28) : epiSize * 0.21
    const collarR = clamp(baseRad, Math.max(s.r ?? H * 0.015, H * 0.014), epiSize * 0.48)
    graftCollar(ctx, m, f, collarR, collarR * 0.56, {
      pal: ctx.pal, dark: 0.42, glow: 0.06, ribs: 7, sides: 8, sink: 0.34, rootlets: 4,
    })

    // Tier 2: Epiphyte plant (mix stamped registered families + sculpted botanical epiphytes)
    const epiStart = m.n
    if (built && m.triangles + built.mesh.triangles < budget - 800) {
      const rotA = rng.range(0, TAU)
      const rf = { o: f.o, x: rotate(f.x, f.y, rotA), y: f.y, z: rotate(f.z, f.y, rotA) }
      stampSubMesh(m, built, rf, epiSize, { sink: 0.05, flex: s.flex, phase: s.phase, pivot: s.p, pivAxis: up, part: 0 })
    } else {
      buildBespokeEpiphyte(ctx.fork('be' + i), m, f, epiSize, epiPal, bespokeKinds[i % bespokeKinds.length])
    }
    const epiEnd = m.n

    // Tier 3: Luminous crust colonies growing directly on the Tier 2 epiphyte's stems & flanks
    if (m.triangles < budget - 400) {
      mountCrustsOnRange(ctx.fork('cr' + i), m, epiStart, epiEnd, epiSize, guests.crustKind, guests.crustPal, opts.crustCount ?? 7)
    }

    // Compute exact host breathing offset so Tier 1 + Tier 2 + Tier 3 move together with 0% beating slip.
    if (s.hostV !== undefined && m.rootA[s.hostV * 7 + 6]) {
      stickToVertex(m, s.hostV, from)
    } else {
      let off = [0, 0, 0]
      if (s.center) {
        off = sub(s.p, s.center)
      } else if (s.hostV !== undefined) {
        const v3 = s.hostV * 3, v7 = s.hostV * 7
        off = [m.posA[v3] - m.rootA[v7], m.posA[v3 + 1] - m.rootA[v7 + 1], m.posA[v3 + 2] - m.rootA[v7 + 2]]
      }
      const ol = len(off)
      if (ol > 1e-5) off = mul(off, Math.min(ol, H * 0.058) * 0.85 / ol)
      unifyStem(m, from, s.p, up, {
        flex: s.flex ?? 0.25, phase: s.phase ?? 0.2,
        swing: epiSize * 0.075, span: epiSize * 1.35, swayPhase: s.phase ?? 0.2, offset: off,
      })
    }
  }
  m.at()
}

/** Find upward-facing stem fork/ledge sites on ANY finished mesh `m` (works for all 330 families). */
function findHostForks(m, H, rng, want) {
  const P = m.posA, N = m.norA, R = m.rootA, B = m.bindA, n = m.n
  if (n < 12) return []
  const cands = [], step = Math.max(1, Math.floor(n / 2200))
  for (let i = 0; i < n; i += step) {
    if (R[i * 7 + 6] !== 0 || B[i * 4 + 2] > 1e-4) continue
    const y = P[i * 3 + 1]
    if (y < H * 0.2 || y > H * 0.86) continue
    const ny = N[i * 3 + 1]
    if (ny < 0.22) continue
    const x = P[i * 3], z = P[i * 3 + 2]
    const rx = R[i * 7], ry = R[i * 7 + 1], rz = R[i * 7 + 2]
    const r = Math.hypot(x - rx, y - ry, z - rz)
    if (r < H * 0.01) continue
    cands.push({ i, p: [x, y, z], n: norm([N[i * 3], ny, N[i * 3 + 2]]), r, flex: B[i * 4], phase: B[i * 4 + 1], score: ny * 0.6 + Math.min(1, r / (H * 0.06)) * 0.4 + rng.next() * 0.35 })
  }
  cands.sort((a, b) => b.score - a.score)
  const sites = [], minGap = H * 0.2
  for (const c of cands) {
    if (sites.length >= want) break
    if (sites.some(s => dist(s.p, c.p) < minGap)) continue
    const up = norm(add(mul(c.n, 0.55), mul(UP, 0.85)))
    sites.push({ p: c.p, up, r: c.r, flex: c.flex, phase: c.phase, hostV: c.i })
  }
  return sites
}

/** Find upper stem tips on any mesh `m` when the global `nestDepth` dial is raised on a non-nested family. */
function findUpperTips(m, H, rng, want) {
  const P = m.posA, N = m.norA, R = m.rootA, B = m.bindA, n = m.n
  if (n < 12) return []
  const cands = [], step = Math.max(1, Math.floor(n / 1800))
  for (let i = 0; i < n; i += step) {
    if (R[i * 7 + 6] !== 0 || B[i * 4 + 2] > 1e-4) continue
    const y = P[i * 3 + 1]
    if (y < H * 0.42) continue
    const ny = N[i * 3 + 1]
    if (ny < 0.3) continue
    const p = [P[i * 3], y, P[i * 3 + 2]]
    const off = [p[0] - R[i * 7], p[1] - R[i * 7 + 1], p[2] - R[i * 7 + 2]]
    cands.push({ p, up: norm(add(UP, [N[i * 3] * 0.5, 0.5, N[i * 3 + 2] * 0.5])), flex: B[i * 4], phase: B[i * 4 + 1], off, score: y / H + rng.next() * 0.3 })
  }
  cands.sort((a, b) => b.score - a.score)
  const out = [], minGap = H * 0.22
  for (const c of cands) {
    if (out.length >= want) break
    if (out.some(s => dist(s.p, c.p) < minGap)) continue
    out.push(c)
  }
  return out
}

/**
 * Global post-build hook called once from src/grow.js.
 * Zero cost when epibiont == 0 and nestDepth == 0.
 */
export function growStructures(ctx, m) {
  if (ctx._nested || m.n < 12) return
  const epi = clamp(ctx.g.epibiont ?? 0)
  if (epi >= 0.05 && !ctx._epibiontDone && m.triangles < 105000) {
    ctx._epibiontDone = true
    const want = Math.max(1, Math.round(mix(2, 7, epi) * clamp(0.4 + ctx.detail * 0.6, 0.4, 1)))
    const sites = findHostForks(m, ctx.height, ctx.fork('epi-sites').rng, want)
    if (sites.length) mountThreeTiers(ctx, m, sites)
  }
  const nd = Math.round(clamp(ctx.g.nestDepth ?? 0, 0, 3))
  if (nd >= 1 && !ctx._nestDone && ctx.genome.tip !== 'nested' && m.triangles < 95000) {
    ctx._nestDone = true
    const want = Math.max(2, Math.round(5 * clamp(0.4 + ctx.detail * 0.6, 0.4, 1)))
    const tips = findUpperTips(m, ctx.height, ctx.fork('nest-sites').rng, want)
    const R = ctx.height * 0.14
    for (let i = 0; i < tips.length; i++) {
      if (m.triangles > 105000) break
      const t = tips[i]
      m.bind(t.flex, t.phase)
      nestedOrgan(ctx.fork('gn' + i), m, frame(t.p, t.up), R, {
        depth: nd, scale: ctx.g.nestScale ?? 0.28, flex: t.flex, phase: t.phase, offset: mul(t.off, 0.85),
      })
    }
  }
}
