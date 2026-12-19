// Body-plan grammar: a weighted rewrite grammar (Plant -> Axis | Colony | Carpet | Nest; Crown -> Whorl | Umbel | Tiers | Fork | Nested | Plume)
// whose leaves are the existing part registries. Every seed expands a parse tree into a connected, grounded skeleton.
import { Rng } from '../core/rng.js'
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, steer, TAU } from '../core/math.js'
import { inventPalette, PALETTES } from '../core/palette.js'
import { Grower } from '../core/skeleton.js'
import { resolve, SKINS } from '../genome.js'
import { clampGenesFor, deriveCtx, runSafeSlots, SAFE_PARTS, sanitiseSkeleton } from './chimera.js'
import { describeName } from './names.js'

const ORGANS_POOL = SAFE_PARTS.tip.filter(k => k !== 'none')
const STEMS_WEIGHTS = { smooth: 3, ribbed: 3, jointed: 2, strands: 2, lattice: 2, flesh: 2, glass: 2, scaled: 1.5, whip: 2, cords: 1.5, fluted: 2, sinew: 2, mast: 1.5, plated: 1.5, twine: 2, ringed: 2, roots: 1.5 }
const COVERS_WEIGHTS = { bare: 5, beads: 3, baubles: 2.5, cilia: 2, spines: 2.5, tendrils: 2.5, buds: 1.5, curtain: 1.5, whorls: 1.5, scaleblades: 1, rungs: 2 }
const GROWTHS_WEIGHTS = { none: 6, tubes: 1.5, streamers: 2.5, plumes: 2 }
const ROOTS_WEIGHTS = { web: 3, sprawl: 3, stilts: 2, buttress: 2, loops: 2, none: 1 }

/** Weighted grammar rules exposed for inspection, expansion and recombination. */
export const GRAMMAR = {
  Plant: { Axis: 3.4, Colony: 2.3, Carpet: 1.6, Nest: 1.8 },
  Crown: { Whorl: 2.8, Umbel: 2.4, Tiers: 2.2, Fork: 2.0, Nested: 1.9, Plume: 1.5 },
}

const outDir = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/** Expand a Crown production at recursion depth (Nested only fires at depth 0 so trees stay bounded). */
function expandCrown(rng, depth = 0) {
  const weights = depth < 1 ? GRAMMAR.Crown : { Whorl: 3, Umbel: 2.6, Tiers: 1.6, Fork: 1.8, Plume: 1.6 }
  const op = rng.weighted(weights)
  const organ = rng.pick(ORGANS_POOL)
  const nested = depth > 0
  if (op === 'Whorl') return { op, n: nested ? rng.int(3, 5) : rng.int(4, 7), tilt: +rng.range(0.45, 1.1).toFixed(2), droop: +rng.range(-0.28, 0.4).toFixed(2) || 0, organ }
  if (op === 'Umbel') return { op, n: nested ? rng.int(4, 6) : rng.int(5, 8), dome: +rng.range(0.35, 0.9).toFixed(2), organ }
  if (op === 'Tiers') return { op, levels: nested ? 2 : rng.int(2, 3), per: nested ? rng.int(3, 4) : rng.int(3, 5), organ }
  if (op === 'Fork') return { op, ways: nested ? 2 : rng.chance(0.35) ? 3 : 2, depth: nested ? 1 : rng.int(1, 2), spread: +rng.range(0.45, 0.95).toFixed(2), organ }
  if (op === 'Nested') return { op, n: rng.int(3, 4), scale: +rng.range(0.34, 0.44).toFixed(2), sub: expandCrown(rng.fork('sub'), depth + 1) }
  return { op: 'Plume', organ, growth: rng.weighted({ streamers: 3, plumes: 3, tubes: 2, none: 1 }) }
}

/** Expand a full Plant parse tree from a seed. */
export function expandGrammar(seed = 1, depth = 0) {
  const rng = new Rng(`grammar:${seed}:${depth}`)
  const weights = depth === 0 ? GRAMMAR.Plant : { Axis: 1 }
  const op = rng.weighted(weights)
  if (op === 'Colony') {
    return { op, n: rng.int(3, 5), layout: rng.pick(['ring', 'cluster', 'arc']), spread: +rng.range(0.35, 0.9).toFixed(2), crown: expandCrown(rng.fork('crown'), depth + 1) }
  }
  if (op === 'Carpet') {
    return { op, runners: rng.int(4, 6), shoots: rng.int(2, 3), organ: rng.pick(ORGANS_POOL), tipOrgan: rng.pick(ORGANS_POOL) }
  }
  if (op === 'Nest') {
    return { op, ribs: rng.int(5, 7), arch: +rng.range(0.45, 0.95).toFixed(2), rimOrgan: rng.chance(0.55) ? rng.pick(ORGANS_POOL) : 'none', inner: expandGrammar(seed * 31 + 7, depth + 1) }
  }
  return { op: 'Axis', lean: +rng.range(0, 0.45).toFixed(2) || 0, trunkFrac: +rng.range(0.42, 0.68).toFixed(2), crown: expandCrown(rng.fork('crown'), depth) }
}

/** Compact readable formula for a parse tree, e.g. 'Nest(6) -> Axis -> Nested(3, Umbel(6, lantern))'. */
export function formatTree(node) {
  if (!node) return ''
  if (node.op === 'Axis') return `Axis -> ${formatTree(node.crown)}`
  if (node.op === 'Colony') return `Colony(${node.n}, ${node.layout}) -> ${formatTree(node.crown)}`
  if (node.op === 'Carpet') return `Carpet(${node.runners}, ${node.organ})`
  if (node.op === 'Nest') return `Nest(${node.ribs}) -> ${formatTree(node.inner)}`
  if (node.op === 'Nested') return `Nested(${node.n}, ${formatTree(node.sub)})`
  if (node.op === 'Tiers') return `Tiers(${node.levels}x${node.per}, ${node.organ})`
  if (node.op === 'Fork') return `Fork(${node.ways}^${node.depth}, ${node.organ})`
  if (node.op === 'Plume') return `Plume(${node.organ})`
  return `${node.op}(${node.n}, ${node.organ})`
}

/** Find the primary organ leaf of a parse tree so genome.tip reflects the tree accurately. */
function primaryOrgan(node) {
  if (!node) return 'crown'
  if (node.organ) return node.organ
  if (node.crown) return primaryOrgan(node.crown)
  if (node.inner) return primaryOrgan(node.inner)
  if (node.sub) return primaryOrgan(node.sub)
  return 'crown'
}

/** Subtree crossover: replace treeA's crown or inner subtree with treeB's. */
export function crossTrees(treeA, treeB, seed = 1) {
  const rng = new Rng(`xtree:${seed}`), a = structuredClone(treeA), b = structuredClone(treeB)
  const getCrown = t => t.crown ?? (t.inner ? getCrown(t.inner) : null)
  const cB = getCrown(b)
  if (cB && a.crown) { a.crown = cB; return a }
  if (cB && a.inner?.crown) { a.inner.crown = cB; return a }
  return rng.chance(0.5) ? a : b
}

/** Mutate one node or leaf of a parse tree. */
export function mutateTree(tree, seed = 1) {
  const rng = new Rng(`mtree:${seed}`), t = structuredClone(tree)
  if (t.crown && rng.chance(0.5)) t.crown = expandCrown(rng, 0)
  else if (t.inner?.crown && rng.chance(0.5)) t.inner.crown = expandCrown(rng, 1)
  else if (t.organ) t.organ = rng.pick(ORGANS_POOL)
  else return expandGrammar(seed)
  return t
}

/** Build a playable genome directly from a seed via the weighted body-plan grammar. */
export function grammarPlant(seed = 1, opts = {}) {
  const rng = new Rng(`grammarPlant:${seed}`)
  const tree = opts.tree ?? expandGrammar(seed)
  const stem = opts.stem ?? rng.fork('stem').weighted(STEMS_WEIGHTS)
  const cover = opts.cover ?? rng.fork('cover').weighted(COVERS_WEIGHTS)
  const tip = primaryOrgan(tree)
  const plumeGrowth = tree.crown?.op === 'Plume' ? tree.crown.growth : null
  const growth = opts.growth ?? plumeGrowth ?? rng.fork('growth').weighted(GROWTHS_WEIGHTS)
  const roots = opts.roots ?? (tree.op === 'Carpet' ? rng.weighted({ web: 3, none: 2 }) : rng.fork('roots').weighted(ROOTS_WEIGHTS))
  const skin = opts.skin ?? rng.fork('skin').weighted(SKINS)

  const heightRange = tree.op === 'Carpet' ? [0.45, 1.4] : tree.op === 'Colony' ? [0.9, 3.8] : [1.4, 7.5]
  const height = +(opts.height ?? mix(heightRange[0], heightRange[1], rng.fork('height').next() ** 1.15)).toFixed(2)
  const pr = rng.fork('palette')
  const palette = opts.palette ?? (pr.chance(0.35) ? inventPalette(pr) : pr.pick(Object.keys(PALETTES)))
  const hue = (opts.hue ?? Math.round(rng.fork('hue').range(-14, 14))) || 0

  const genes = {
    girth: (stem === 'lattice' || stem === 'flesh' ? +rng.range(0.052, 0.085).toFixed(3) : +rng.range(0.024, 0.062).toFixed(3)) || 0.04,
    spread: +rng.range(0.35, 0.85).toFixed(3) || 0,
    wander: +rng.range(0.15, 0.55).toFixed(3) || 0,
    flare: +rng.range(0.35, 0.9).toFixed(3) || 0,
    lean: +rng.range(0, 0.4).toFixed(3) || 0,
    holes: +rng.range(0.28, 0.52).toFixed(3) || 0,
    tipSize: +rng.range(0.85, 1.2).toFixed(3) || 1,
    coverDensity: +rng.range(0.55, 1.05).toFixed(3) || 0.8,
    coverLength: +rng.range(0.7, 1.25).toFixed(3) || 1,
    hover: 0, roam: 0, roll: 0, spin: 0,
  }
  // Occasional distinctive accent dial so Surprise yields rich material, armour and angular variety.
  const accent = rng.fork('accent')
  if (accent.chance(0.32)) {
    const kind = accent.pick(['frost', 'molten', 'crystal', 'iridescence', 'bubbly', 'wet', 'thorns', 'angles', 'steps'])
    genes[kind] = +accent.range(0.42, 0.78).toFixed(3)
    if (kind === 'angles' || kind === 'steps') genes.square = +accent.range(0.4, 0.8).toFixed(3)
  }

  const partial = {
    family: 'grammar',
    seed,
    height,
    form: 'vase',
    stem, cover, tip, growth, roots, skin, palette, hue,
    genes: { ...genes, ...(opts.genes ?? {}) },
    grammar: { tree, formula: formatTree(tree) },
  }
  const out = resolve(partial)
  out.name = describeName(out)
  return out
}

/** Grow a Crown subtree onto an axis limb's end (or along it for Tiers), tagging tips with organ & scale. */
function growCrown(G, rng, crown, axisLimb, fromNode, axisDir, L, rad, g, scale = 1, depth = 1) {
  const tag = (organ, sc = 1) => { const t = G.tips[G.tips.length - 1]; if (t) { t.organ = organ; t.scale = scale * sc } }
  const a0 = rng.range(0, TAU)
  const localOut = (dir, az, tilt) => {
    const x = perp(dir), z = cross(dir, x)
    const side = norm(add(mul(x, Math.cos(az)), mul(z, Math.sin(az))))
    return norm(add(mul(dir, Math.cos(tilt)), mul(side, Math.sin(tilt))))
  }

  if (crown.op === 'Plume') {
    const t = G.tips.find(q => q.limb === axisLimb)
    if (t) { t.organ = crown.organ; t.scale = scale * 1.25 }
    else G.tips.push({ limb: axisLimb, node: fromNode, p: fromNode.p, dir: axisDir, r: fromNode.r, depth, organ: crown.organ, scale: scale * 1.25 })
    return
  }

  if (crown.op === 'Whorl') {
    G.bare(axisLimb)
    const n = Math.max(3, Math.round(crown.n * (scale < 0.6 ? 0.7 : 1)))
    for (let i = 0; i < n; i++) {
      const az = a0 + i / n * TAU + rng.range(-0.18, 0.18)
      const d = localOut(axisDir, az, crown.tilt * rng.range(0.85, 1.12))
      const armL = L * rng.range(0.75, 1.12)
      G.limb(fromNode.p, d, armL, { r0: rad * 0.72, r1: rad * 0.24, steps: 8, wander: g.wander * 0.5, rise: 0.34 - crown.droop * 0.65, depth, from: fromNode })
      tag(crown.organ, 0.92)
    }
    return
  }

  if (crown.op === 'Umbel') {
    G.bare(axisLimb)
    const n = Math.max(4, Math.round(crown.n * (scale < 0.6 ? 0.7 : 1)))
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.5) / n), az = a0 + i * GOLDEN
      const tilt = mix(0.12, 0.95 * crown.dome + 0.25, q)
      const d = localOut(axisDir, az, tilt)
      const armL = L * mix(1.05, 0.78, q) * rng.range(0.88, 1.08)
      G.limb(fromNode.p, d, armL, { r0: rad * 0.52, r1: rad * 0.2, steps: 7, wander: g.wander * 0.3, rise: 0.45, depth, from: fromNode })
      tag(crown.organ, 0.78)
    }
    return
  }

  if (crown.op === 'Tiers') {
    const levels = Math.max(2, crown.levels - (scale < 0.6 ? 1 : 0))
    const per = Math.max(3, Math.round(crown.per * (scale < 0.6 ? 0.75 : 1)))
    for (let j = 0; j < levels; j++) {
      const frac = mix(0.46, 0.95, j / Math.max(1, levels - 1))
      const q = G.at(axisLimb, frac), az0 = a0 + j * GOLDEN
      const tierL = L * mix(1.0, 0.48, j / Math.max(1, levels - 1))
      for (let i = 0; i < per; i++) {
        const az = az0 + i / per * TAU + rng.range(-0.15, 0.15)
        const d = localOut(q.dir, az, 1.05)
        G.limb(q.p, d, tierL * rng.range(0.85, 1.12), { r0: q.r * 0.58, r1: q.r * 0.2, steps: 7, wander: g.wander * 0.35, rise: 0.32, depth, from: q })
        tag(crown.organ, mix(0.88, 0.65, j / Math.max(1, levels - 1)))
      }
    }
    const topTip = G.tips.find(q => q.limb === axisLimb)
    if (topTip) { topTip.organ = crown.organ; topTip.scale = scale * 0.95 }
    return
  }

  if (crown.op === 'Fork') {
    G.bare(axisLimb)
    const maxD = Math.max(1, crown.depth - (scale < 0.6 ? 1 : 0))
    const go = (from, dir, len, r, lv) => {
      const k = lv === 0 ? crown.ways : 2, az0 = rng.range(0, TAU)
      for (let i = 0; i < k; i++) {
        const az = az0 + i / k * TAU + rng.range(-0.25, 0.25)
        const d = localOut(dir, az, mix(0.32, 0.72, crown.spread) * rng.range(0.8, 1.15))
        const last = lv >= maxD - 1
        const l = G.limb(from.p, d, len * rng.range(0.8, 1.12), { r0: r * 0.82, r1: r * (last ? 0.3 : 0.62), steps: 7, wander: g.wander * 0.45, rise: 0.3, depth: depth + lv, from, tip: last })
        if (last) tag(crown.organ, 0.85)
        else go(l.nodes[l.nodes.length - 1], l.dir, len * 0.72, r * 0.62, lv + 1)
      }
    }
    go(fromNode, axisDir, L * 0.78, rad, 0)
    return
  }

  if (crown.op === 'Nested') {
    G.bare(axisLimb)
    const n = Math.max(2, Math.min(4, crown.n))
    for (let i = 0; i < n; i++) {
      const az = a0 + i / n * TAU + rng.range(-0.2, 0.2)
      const d = localOut(axisDir, az, rng.range(0.45, 0.82))
      const arm = G.limb(fromNode.p, d, L * 0.78 * rng.range(0.85, 1.1), { r0: rad * 0.74, r1: rad * 0.42, steps: 8, wander: g.wander * 0.4, rise: 0.35, depth, from: fromNode, tip: true })
      const end = arm.nodes[arm.nodes.length - 1]
      growCrown(G, rng.fork('nest' + i), crown.sub, arm, end, arm.dir, L * crown.scale, end.r, g, scale * 0.62, depth + 1)
    }
  }
}

/** Compile a Plant parse tree into a connected, grounded skeleton. */
function compileTree(tree, rng, g, H) {
  const G = new Grower(rng, g), r0 = H * g.girth, a0 = rng.range(0, TAU)

  const growAxis = (origin, h, rad, lean, trunkFrac, crown, sc = 1, az = a0) => {
    const trunkL = h * trunkFrac
    const trunk = G.limb(origin, outDir(az, lean * 0.5), trunkL, { r0: rad, r1: rad * 0.62, steps: 14, wander: g.wander * 0.3, flare: g.flare * 0.8, rise: 0.25, depth: 0 })
    const top = trunk.nodes[trunk.nodes.length - 1]
    growCrown(G, rng.fork('cr'), crown, trunk, top, trunk.dir, h * (1 - trunkFrac) * 0.95, top.r, g, sc, 1)
    return trunk
  }

  if (tree.op === 'Colony') {
    const n = tree.n, R = H * mix(0.14, 0.3, tree.spread)
    // Central hub stalk so runners anchor every member into one connected organism on the ground.
    const hubR = r0 * 0.9
    growAxis([0, 0, 0], H * 0.95, hubR, g.lean * 0.2, 0.56, tree.crown, 0.9, a0)
    for (let i = 0; i < n - 1; i++) {
      const u = (i + 0.5) / Math.max(1, n - 1)
      const az = tree.layout === 'arc' ? a0 + (u - 0.5) * 2.2 : a0 + i * (tree.layout === 'ring' ? TAU / (n - 1) : GOLDEN)
      const distR = tree.layout === 'ring' ? R : R * Math.sqrt(u) * rng.range(0.75, 1.15)
      const foot = [Math.cos(az) * distR, 0, Math.sin(az) * distR]
      // Low connecting stolon along the soil from origin straight into each colony member's foot.
      const savedAng = G.ang; G.ang = null
      const stolon = G.limb([0, hubR * 0.45, 0], norm([Math.cos(az), 0, Math.sin(az)]), distR, { r0: hubR * 0.48, r1: hubR * 0.38, steps: 4, wander: 0, tip: false, depth: 1 })
      stolon.grounded = true
      G.ang = savedAng
      const sc = mix(0.82, 0.55, u) * rng.range(0.9, 1.08)
      growAxis(foot, H * sc, r0 * sc * 0.85, 0.25 + tree.spread * 0.25, 0.54, tree.crown, sc * 0.72, az)
    }
  } else if (tree.op === 'Carpet') {
    const runners = tree.runners, reach = H * mix(0.55, 0.95, g.spread), rw = Math.max(H * 0.022, r0 * 0.65)
    // Central focal stalk so the carpet has a clear visual anchor.
    const focal = G.limb([0, 0, 0], outDir(a0, 0.12), H * 0.85, { r0: rw * 1.25, r1: rw * 0.45, steps: 10, wander: g.wander * 0.3, flare: g.flare * 0.7 })
    const ft = G.tips[G.tips.length - 1]; if (ft) { ft.organ = tree.tipOrgan; ft.scale = 1.05 }
    for (let i = 0; i < runners; i++) {
      const az = a0 + i / runners * TAU + rng.range(-0.22, 0.22), L = reach * rng.range(0.75, 1.15)
      const savedAng = G.ang; G.ang = null
      const runner = G.limb([0, rw * 0.55, 0], norm([Math.cos(az), 0.04, Math.sin(az)]), L, { r0: rw * 0.85, r1: rw * 0.32, steps: 10, wander: 0.25, rise: -0.05, tip: false, depth: 1 })
      G.ang = savedAng
      runner.grounded = true
      for (const n of runner.nodes) n.p = [n.p[0], clamp(n.p[1], rw * 0.5, H * 0.14), n.p[2]]
      for (let j = 0; j < tree.shoots; j++) {
        const frac = mix(0.32, 0.95, (j + 0.5) / tree.shoots), q = G.at(runner, frac)
        const shL = H * mix(0.65, 0.4, frac) * rng.range(0.85, 1.12)
        const shoot = G.limb(q.p, norm([Math.cos(az) * 0.25, 1, Math.sin(az) * 0.25]), shL, { r0: q.r * 0.78, r1: q.r * 0.34, steps: 7, wander: g.wander * 0.4, rise: 0.65, depth: 1, from: q })
        shoot.fromGround = true
        const t = G.tips[G.tips.length - 1]; if (t) { t.organ = tree.organ; t.scale = mix(0.8, 0.55, frac) }
      }
    }
  } else if (tree.op === 'Nest') {
    const ribs = tree.ribs, ringR = H * mix(0.18, 0.32, g.spread), rw = r0 * 0.72
    // Inner sheltered focal plant grows first so sk.limbs[0] is the upright central trunk for roots and second growth.
    const inner = tree.inner ?? { op: 'Axis', lean: 0.1, trunkFrac: 0.54, crown: { op: 'Whorl', n: 4, tilt: 0.7, droop: 0, organ: 'lantern' } }
    growAxis([0, 0, 0], H * 0.82, r0 * 0.92, inner.lean ?? 0.12, inner.trunkFrac ?? 0.54, inner.crown ?? { op: 'Plume', organ: 'lantern' }, 0.84, a0 + 0.5)
    // Outer cradling cage ribs: curve out then curl back inward around the sheltered inner plant.
    for (let i = 0; i < ribs; i++) {
      const az = a0 + i / ribs * TAU + rng.range(-0.14, 0.14), side = [-Math.sin(az), 0, Math.cos(az)]
      const foot = [Math.cos(az) * ringR, 0, Math.sin(az) * ringR]
      const savedAng = G.ang; G.ang = null
      const stolon = G.limb([0, rw * 0.45, 0], norm([Math.cos(az), 0, Math.sin(az)]), ringR, { r0: rw * 0.55, r1: rw * 0.5, steps: 4, wander: 0, tip: false, depth: 1 })
      stolon.grounded = true
      G.ang = savedAng
      const rib = G.limb(foot, outDir(az, 0.58), H * rng.range(0.76, 0.96), { r0: rw, r1: rw * 0.26, steps: 14, wander: g.wander * 0.2, bend: [side, tree.arch * 1.15], rise: 0.18, flare: g.flare * 0.5, tip: tree.rimOrgan !== 'none', depth: 1 })
      if (tree.rimOrgan !== 'none') { const t = G.tips[G.tips.length - 1]; if (t) { t.organ = tree.rimOrgan; t.scale = 0.52 } }
      else G.bare(rib)
    }
  } else {
    growAxis([0, 0, 0], H, r0, tree.lean ?? g.lean, tree.trunkFrac ?? 0.55, tree.crown, 1, a0)
  }

  const sk = G.done()
  // Ground stolons stay pinned to the soil so wind never pulls them off colony/nest feet or carpet shoots.
  for (const l of sk.limbs) {
    if (l.grounded) for (const n of l.nodes) n.flex = 0
    else if (l.fromGround && l.nodes.length) {
      const base = l.nodes[0].len
      for (const n of l.nodes) n.flex = clamp((n.len - base) / sk.length)
    }
  }
  for (const t of sk.tips) if (t.node) t.flex = t.node.flex
  return sk
}

/** Build a grammar plant mesh inside grow(). */
export function buildGrammar(ctx, m) {
  const g = ctx.genome
  const tree = g.grammar?.tree ?? expandGrammar(g.seed)
  const normG = clampGenesFor('vase', g.stem, ctx.g, ctx.height)
  const sk = sanitiseSkeleton(compileTree(tree, ctx.fork('grammar').rng, normG, ctx.height), ctx.height, g.stem, false)
  const organMap = new Map()
  for (const t of sk.tips) if (t.organ) organMap.set(t, t.organ)
  const normCtx = deriveCtx(ctx, { g: normG })
  runSafeSlots(normCtx, m, sk, {
    form: 'vase',
    stem: g.stem,
    cover: g.cover,
    tip: g.tip,
    growth: g.growth,
    roots: g.roots,
    organMap,
  })
}
