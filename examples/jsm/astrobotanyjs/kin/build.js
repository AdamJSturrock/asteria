// A kin tree from its genome: plan -> skeleton (src/kin/tree.js) -> bark (src/kin/bark.js) -> leaves or what replaces them
// (src/parts/kin-leaves.js, src/parts/kin-foliage.js) -> hanging things -> a few of the library's organs -> roots.
// Every part shares its pivot and sway with the limb it grows from, so touch, seasons, signals and the motion law all work on it.
// Derived in part from ProcThreeTree (MIT, see THIRD_PARTY.md): its leaf shapes, how leaves sit round a shoot, fruit and flower clusters.
import { GENES, defineFamily } from '../families/registry.js'
import { add, clamp, frame, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { blend, hex, ramp } from '../core/color.js'
import { surface, tube } from '../core/shapes.js'
import { ORGANS } from '../parts/organs.js'
import { limbTube } from '../parts/stems.js'
import { kinLeaf, LEAF_ALIENS, LEAF_TYPES, WORLD } from '../parts/kin-leaves.js'
import { FOLIAGE, FOLIAGE_KINDS } from '../parts/kin-foliage.js'
import '../parts/tide-anemone.js'
import { SPECIES, kinId } from './species.js'
import { growTree, plan } from './tree.js'
import { BARKS, barkTree } from './bark.js'

/** Genes of the alien dials. Families that do not set them keep the defaults, which change nothing. */
Object.assign(GENES, {
  alien: [0, 1, 0, 'Alien: 0 a lit but recognisable tree, 1 nothing on Earth looks like it', 'alien'],
  kinLeaves: [0, 8, 0, 'Leaves become: leaves, lanterns, beads, sacs, tendrils, crystals, frills, anemone crowns', 'alien'],
  kinBark: [0, 6, 0, 'Bark becomes: bark, lattice, ribs, glass, flesh, veins of light', 'alien'],
  kinHang: [0, 6, 0, 'Hanging: nothing, bead strings, tendrils, lanterns, fruit, veils', 'alien'],
  kinCoil: [0, 1, 0.5, 'Coil: how far limbs spiral as they turn alien', 'alien'],
})
export const HANGS = ['nothing', 'beads', 'tendrils', 'lanterns', 'fruit', 'veils']
// How big each replacement grows against the shoot it stands for.
// Vertices of each leaf type at full detail, to keep the leaf count inside the budget.
const COST = { simple: 27, lobed: 33, toothed: 33, palmate: 52, compound: 81, pinnate: 90, needle: 42, scale: 24, frond: 30, blade: 18, peltate: 71, heart: 61, fan: 51 }
const SIZE = { lantern: 0.42, sac: 0.48, beads: 0.62, tendril: 0.85, crystal: 0.55, frill: 0.62, anemone: 0.55 }
const pick = (n, v) => clamp(Math.floor(v ?? 0), 0, n - 1)

/** The source recipes' leaf shapes as our leaf types: [type, width]. */
export const SHAPES = {
  oak: ['lobed', 1], maple: ['palmate', 1], needle: ['needle', 1], pine: ['needle', 1], oval: ['simple', 0.9], lance: ['simple', 0.42], frond: ['blade', 1], compound: ['compound', 1],
  bloom: ['toothed', 0.85], palmate: ['palmate', 1], fan: ['fan', 1], scale: ['scale', 1], sword: ['blade', 1.4], flame: ['pinnate', 1], redbud: ['heart', 1], round: ['simple', 1.4],
  pleated: ['fan', 1], star: ['palmate', 1], magnolia: ['simple', 1.05], floss: ['palmate', 0.8], raceme: ['compound', 1], brush: ['simple', 0.55], silk: ['pinnate', 1], tulip: ['lobed', 1.1],
  fern: ['frond', 1], wattle: ['simple', 0.3], firebush: ['simple', 0.5], succulent: ['blade', 2], paddle: ['simple', 0.6], seagrape: ['heart', 1.2], rhododendron: ['simple', 0.5], apple: ['toothed', 0.8], citrus: ['simple', 0.8],
}
/** The species' leaf as an index into LEAF_TYPES, for a family to pin the gene leafType to. */
export const leafIndex = sp => LEAF_TYPES.indexOf(SHAPES[sp.shape]?.[0] ?? 'simple')

/** Grow species sp into the mesh. */
export function buildKin(ctx, m, sp) {
  const g = ctx.g, A = clamp(g.alien ?? 0), pal = ctx.pal, H = ctx.height, d = ctx.detail
  const p = plan(sp, { height: H, girth: g.girth, spread: g.spread, droop: g.droop, lean: g.lean, flare: (g.flare ?? sp.flare / 1.3) * 1.3, branches: (g.arms ?? 7) / 7, forks: (g.tiers ?? 2) / 2, wander: (g.wander ?? 0.4) / 0.4, density: g.coverDensity ?? 1, alien: A, coil: g.kinCoil ?? 0.5, yaw: ctx.fork('yaw').rng.range(0, TAU) })
  const T = growTree(ctx.fork('tree').rng, p, { sprays: ctx.count(300), blades: ctx.count(1700), limbs: ctx.count(600) })
  barkTree(ctx, m, T, { sp, alien: A, bark: pick(BARKS.length, g.kinBark) })
  foliage(ctx, m, T, sp, A)
  hanging(ctx, m, T, sp, A)
  accents(ctx, m, T, A)
  m.at().flex(0).glow()
}

/** Leaf colours: the species' own greens drifting to the palette as the tree turns alien. */
function leafColours(ctx, sp, A) {
  const pal = ctx.pal, k = 0.25 + 0.7 * A, leaf = hex(sp.colours[0]), tip = hex(sp.colours[1])
  return { ramp: ramp([blend(leaf.map(x => x * 0.6), pal.stem, k), blend(leaf, pal.top, k), blend(blend(leaf, tip, 0.5), pal.disc, k), blend(tip, pal.rim, k)]), flower: blend(tip, pal.disc, 0.2 + 0.6 * A), tip }
}

function foliage(ctx, m, T, sp, A) {
  const g = ctx.g, pal = ctx.pal, H = ctx.height, rng = ctx.fork('leaves').rng, C = leafColours(ctx, sp, A), scale = H / 10
  const [own, width] = SHAPES[sp.shape] ?? ['simple', 1], type = LEAF_TYPES[pick(LEAF_TYPES.length, g.leafType ?? LEAF_TYPES.indexOf(own))]
  const alien = LEAF_ALIENS[pick(LEAF_ALIENS.length, g.leafAlien)], amount = clamp(A * (0.5 + (g.leafAmount ?? 0.5)) * 1.1), kind = FOLIAGE_KINDS[pick(FOLIAGE_KINDS.length, g.kinLeaves)]
  const swap = kind === 'leaves' ? 0 : smooth(0.15, 0.8, A), organ = FOLIAGE[kind], tipSize = g.tipSize ?? 1, leafScale = (g.leafScale ?? 1) * (g.coverLength ?? 1)
  const twig = blend(hex(sp.colours[3]), pal.stemAt(0.8), 0.3 + 0.6 * A), flowering = sp.kind === 'flowering' || sp.shape === 'bloom', bloomy = sp.shape === 'bloom' ? 0.75 : flowering ? 0.35 : 0
  const leaves = T.sprays.length * 4 + T.blades.length, trim = clamp(300 / Math.max(1, leaves), 0.1, 1)
  const opts = (v0, v1, phase, extra) => ({ type, alien, amount, width, extra: trim, colour: (v, x) => C.ramp(clamp(0.15 + v * 0.55 + Math.abs(x) * 0.2 + extra.tone)), sway: extra.sway, phase, along0: v0, along1: v1, glow: 0.55 + 0.55 * A, ...extra })
  // Shoots: a twig, and along it a few leaves, each standing in for the many the source recipe hangs there.
  const per = Math.max(1, Math.min(4, Math.round(ctx.count(4) * clamp(40 / (COST[type] ?? 40), 0.4, 1.2)))), fill = 17 * (sp.density ?? 1) * T.boost / per
  const grow = Math.min(3.2, Math.sqrt(fill) * 0.6) * leafScale
  for (const s of T.sprays) {
    const o = s.at.p, L = s.len, dir = norm(s.step), r = rng.next(), bind = () => m.bind(s.at.flex, s.at.phase)
    if (s.blossom || (bloomy && r < bloomy && !swap)) { bind(); FOLIAGE.blossom(ctx, m, frame(mad(o, dir, L * 0.5), norm(add(dir, [0, 0.8, 0]))), L * 0.9 * grow * 0.5, { pivot: o, axis: dir, sway: L * 0.2, phase: s.at.phase, colour: C.flower }); if (s.blossom) continue }
    const hangs = sp.weep && s.step[1] < -0.3 * L // on a weeper the replacement hangs at the end of its drooping shoot
    if (rng.next() < swap && !hangs) { bind(); organ(ctx, m, frame(o, norm(add(dir, kind === 'lantern' || kind === 'sac' ? [0, -0.9, 0] : [0, 0.35, 0])), dir), Math.min(Math.max(L, H * 0.02) * SIZE[kind] * Math.min(1.6, Math.sqrt(T.boost)), H * 0.04) * tipSize, { pivot: o, axis: dir, sway: L * 0.3, phase: s.at.phase + r, tone: r }); continue }
    // The twig is a stem that arches out and falls as far as the species lets it; each leaf grows from its own point on it.
    const out = [s.step[0], 0, s.step[2]], mid = add(mad(o, out, 0.55), [0, Math.max(0, s.step[1]) * 0.5 + L * 0.08, 0]), e = mad(o, s.step, 1); e[1] = Math.max(e[1], H * 0.03)
    const bez = t => add(add(mul(o, (1 - t) ** 2), mul(mid, 2 * t * (1 - t))), mul(e, t * t)), w = Math.max(H * 0.0008, Math.min(L * 0.012, H * 0.0028)), f0 = s.at.flex, f1 = Math.min(1, f0 + L / T.length)
    const twigLimb = { nodes: [0, 0.25, 0.5, 0.75, 1].map(t => ({ p: bez(t), r: w * (1 - t * 0.6), flex: mix(f0, f1, t), phase: s.at.phase, t: mix(f0, f1, t) })), dir: dir }
    m.skin(0.3, 0.4); limbTube(ctx, m, twigLimb, { sides: 3, dense: 1, cap: 'point', color: () => twig })
    if (hangs && rng.next() < swap) { m.bind(f1, s.at.phase); organ(ctx, m, frame(e, [0, -1, 0]), Math.min(Math.max(L, H * 0.02) * SIZE[kind] * 0.6, H * 0.03) * tipSize, { sway: L * 0.2, phase: s.at.phase + r, tone: r }); continue }
    const ph0 = rng.next() * TAU, n = s.tuft ? per + 2 : per
    for (let i = 0; i < n; i++) {
      const t = 0.3 + 0.7 * (i + 0.5) / n, q = bez(t), a = (sp.conifer || type === 'needle' ? i * 2.39996 : i * Math.PI) + ph0 + (rng.next() - 0.5) * 0.4, tan = norm(sub(bez(Math.min(1, t + 0.05)), bez(t - 0.05)))
      const ax = norm(add([Math.cos(a), (rng.next() * 2 - 1) * 0.74 + 0.39 - T.plan.droop, Math.sin(a)], mul(tan, sp.weep ? 1.15 : 0.47)))
      const size = Math.min(sp.leaf * scale * grow, H * (type === 'needle' ? 0.05 : 0.034)) * (0.85 + 0.3 * rng.next())
      m.bind(mix(f0, f1, t), s.at.phase); kinLeaf(ctx, m, frame(q, ax, [-Math.sin(a), 0, Math.cos(a)]), size, opts(0, 1, s.at.phase + i * 0.17, { sway: size * 0.3, tone: (rng.next() - 0.5) * 0.15 }))
    }
  }
  // Leaves with their own direction: pinnae, swords, fans, paddles.
  const every = swap ? Math.max(4, Math.round(12 / swap)) : 0
  T.blades.forEach((b, i) => {
    const btype = b.kind === 'frond' ? (type === LEAF_TYPES[LEAF_TYPES.indexOf(own)] ? 'frond' : type) : b.kind === 'fan' ? 'fan' : b.kind === 'paddle' ? 'simple' : type === own ? 'blade' : type
    m.bind(b.at.flex, b.at.phase)
    if (every && i % every === 0 && !b.dry) { organ(ctx, m, frame(b.at.p, norm(add(b.dir, [0, kind === 'lantern' || kind === 'sac' ? -1.2 : 0.2, 0])), b.side), b.size * SIZE[kind] * tipSize, { pivot: b.at.p, axis: b.dir, sway: b.size * 0.2, phase: b.at.phase + i * 0.13, tone: (i * 0.618) % 1 }); return }
    kinLeaf(ctx, m, frame(b.at.p, b.dir, b.side), b.size * (b.kind === 'fan' || b.kind === 'paddle' ? 1 : leafScale), {
      ...opts(0, 1, b.at.phase + (i * 0.37) % 1, { pivot: b.at.p, axis: b.dir, sway: b.size * (b.kind === 'fan' || b.kind === 'paddle' ? 0.12 : 0.22), tone: (b.u ?? 0.5) * 0.15 - 0.05 }),
      type: btype, width: (b.width ?? 1) * (b.kind === 'paddle' ? 0.6 : btype === 'blade' ? width : 1), dry: b.dry, cup: b.kind === 'fan' ? 0.05 : undefined,
    })
  })
}

/** Things that hang: Earthly fruit and flower chains where the species has them, then whatever the dial grows. */
function hanging(ctx, m, T, sp, A) {
  const g = ctx.g, pal = ctx.pal, H = ctx.height, rng = ctx.fork('hang').rng, C = leafColours(ctx, sp, A), choice = HANGS[pick(HANGS.length, g.kinHang)]
  const earthly = sp.fruit ? 'fruit' : sp.racemes ? 'chain' : null, share = choice === 'nothing' ? 0 : smooth(0.1, 0.85, A) * (0.4 + 0.6 * clamp((g.hang ?? 0) * 0.5 + 0.5))
  for (const s of T.hangs) {
    const o = s.at.p, r = rng.next()
    if (s.aerial) { thread(ctx, m, s, Math.min(s.drop, o[1] * 0.9), H * 0.0035, A); continue }
    const what = r < share ? choice : earthly && r < 0.85 ? earthly : null; if (!what) continue
    const drop = Math.min(H * (what === 'fruit' ? 0.015 : what === 'veils' ? 0.1 : what === 'chain' ? 0.06 : 0.04 + 0.1 * rng.next()) * (1 + 0.5 * A), (o[1] - H * 0.08) * 0.8), end = add(o, [0, -drop, 0]), down = [0, -1, 0]
    if (drop < H * 0.005) continue
    m.bind(s.at.flex, s.at.phase)
    if (what === 'veils') { veil(ctx, m, s, drop, A); continue }
    if (what === 'chain') { // a raceme: a string of flowers hanging from the twig, as on a golden chain tree
      thread(ctx, m, s, drop, H * 0.002, A); for (let k = 0; k < 4; k++) { const q = add(o, [0, -drop * (0.3 + k * 0.2), 0]); m.bind(s.at.flex, s.at.phase); FOLIAGE.blossom(ctx, m, frame(q, down), H * 0.012, { pivot: o, axis: down, sway: drop * 0.3, phase: s.at.phase, along0: 0.3 + k * 0.17, colour: C.flower }) } continue
    }
    if (what !== 'fruit') thread(ctx, m, s, drop, H * 0.0018, A)
    m.bind(s.at.flex, s.at.phase)
    const size = H * (what === 'fruit' ? 0.022 : what === 'tendrils' ? 0.04 : 0.028), f = frame(what === 'fruit' ? o : end, down)
    const kind = what === 'beads' ? 'beads' : what === 'tendrils' ? 'tendril' : what === 'lanterns' ? 'lantern' : 'fruit'
    FOLIAGE[kind](ctx, m, f, size, { pivot: o, axis: down, sway: drop * 0.35 + size * 0.3, phase: s.at.phase + r, along0: what === 'fruit' ? 0 : 0.7, colour: what === 'fruit' ? blend(C.tip, pal.tip, 0.3 + 0.5 * A) : undefined, light: 0.15 + 0.7 * A })
  }
}
/** A hanging thread from a limb, its far end free to swing. */
function thread(ctx, m, s, drop, w, A) {
  const o = s.at.p, n = ctx.k(6, 3), pts = Array.from({ length: n + 1 }, (_, i) => add(o, [Math.sin(i * 1.7 + s.at.phase * 9) * drop * 0.03, -drop * i / n, Math.cos(i * 1.3) * drop * 0.03]))
  m.bind(s.at.flex, s.at.phase); m.at(WORLD); m.anchor(o, [0, -1, 0])
  tube(m, pts, { sides: 3, radius: t => w * (1 - t * 0.5), cap: 'point', paint: t => m.flex(drop * 0.35, t * 0.7, s.at.phase).skin(0.5, 0.5).ink(ctx.pal.threadAt(t)).glow(ctx.pal.glow, (0.05 + 0.5 * A * t ** 3) * ctx.lit) })
  m.at()
}
/** A torn membrane hanging like moss, lit along its lower edge. */
function veil(ctx, m, s, drop, A) {
  const o = s.at.p, a = s.at.phase * TAU, side = [Math.cos(a), 0, Math.sin(a)], w = drop * 0.35
  m.at(WORLD); m.anchor(o, [0, -1, 0])
  surfaceStrip(m, ctx.k(4, 2), ctx.k(5, 3), (u, v) => add(o, add(mul(side, (u - 0.5) * w * (1 + v * 0.6)), [Math.sin(v * 6 + u * 3) * drop * 0.05, -v * drop * (0.75 + 0.25 * Math.sin(u * 9 + a)), Math.cos(v * 5) * drop * 0.04])),
    (u, v) => m.flex(drop * 0.4, v * 0.8, s.at.phase + u * 0.2).skin(0.9, 0.4).ink(ctx.pal.discAt(0.2 + v * 0.6)).glow(ctx.pal.glow2, smooth(0.7, 1, v) * (0.3 + 0.5 * A) * ctx.lit))
  m.at()
}
const surfaceStrip = (m, nu, nv, pos, paint) => surface(m, nu, nv, pos, { thin: true, paint: (u, v) => paint(u, v) })

/** When the tree has gone far, a few of the library's own organs crown its main limbs. */
function accents(ctx, m, T, A) {
  if (A < 0.45) return
  const organ = ORGANS[ctx.genome.tip]; if (!organ || ctx.genome.tip === 'crown') return
  const H = ctx.height, ends = T.limbs.filter(l => l.depth === 1 && !l.kind).map(l => l.nodes[l.nodes.length - 1]).sort((a, b) => b.p[1] - a.p[1]), n = Math.min(ends.length, Math.round(2 + (A - 0.45) * 7))
  const small = { ...ctx, detail: Math.min(ctx.detail, 0.2), fine: 0.45, k: (k, lo = 3) => Math.max(lo, Math.round(k * 0.42)), sides: k => Math.max(3, Math.round(k * 0.5)), count: k => Math.max(1, Math.round(k * 0.15)) }
  for (let i = 0; i < n; i++) { const e = ends[Math.floor(i * ends.length / n)], dir = norm(add(sub(e.p, [0, e.p[1] * 0.3, 0]), [0, H * 0.4, 0])); m.bind(e.flex, e.phase).flex(0).glow(); organ({ ...small, rng: ctx.fork('accent' + i).rng }, m, frame(e.p, norm(add(norm(dir), [0, 0.6, 0]))), H * 0.035 * (ctx.g.tipSize ?? 1), { p: e.p, dir, flex: e.flex, phase: e.phase, r: e.r, depth: 1 }) }
  m.at()
}

/** Where each biome lives in the library. */
export const BIOMES = { temperate: 'canopy', boreal: 'canopy', montane: 'canopy', cloudforest: 'canopy', rainforest: 'canopy', tropical: 'canopy', coastal: 'thicket', mediterranean: 'thicket', orchard: 'thicket', alpine: 'thicket', savanna: 'dryland', desert: 'dryland', wetland: 'mire', mangrove: 'mire' }

/**
 * Make a species a family. Only the alien name and a line about it are needed; everything else comes from the species.
 * extra: { name (plural, alien), about, nouns, habitat, tips: { organ: weight } for the accents, height, genes }.
 */
export function defineKin(species, extra = {}) {
  const sp = SPECIES[species]; if (!sp) throw new Error(`No kin species "${species}"`)
  const s = (v, lo, hi, k = 0.25) => [clamp(v * (1 - k), lo, hi), clamp(v * (1 + k), lo, hi)], girth = sp.r / sp.h, leaf = leafIndex(sp)
  return defineFamily({
    id: kinId(species), habitat: BIOMES[sp.biome] ?? 'canopy', echo: `${species} (${sp.latin})`,
    height: [+(sp.h * 0.65).toFixed(1), +(sp.h * 1.3).toFixed(1)], tip: { lantern: 3, anemone: 2 },
    genes: {
      girth: s(girth, 0.01, 0.2, 0.2), spread: s(sp.spread, 0.05, 1, 0.3), droop: [clamp(sp.droop - 0.25, -1, 1), clamp(sp.droop + 0.3, -1, 1)], lean: [0, Math.max(0.12, sp.lean * 1.6)], flare: s(sp.flare / 1.3, 0, 1, 0.35),
      arms: [5.2, 8.8], tiers: [1.5, 2.5], wander: [0.2, 0.75], coverDensity: [0.75, 1.25], coverLength: [0.85, 1.2], tipSize: [0.75, 1.35], hang: [-0.6, 1],
      alien: [0, 1], kinLeaves: [0, 8], kinBark: [0, 6], kinHang: [0, 6], kinCoil: [0, 1], leafType: [leaf, leaf + 0.99], leafAlien: [0, 8], leafAmount: [0.2, 0.9], leafScale: [0.85, 1.2],
      ...extra.genes,
    },
    headSize: 0.04, skins: { plain: 4, mottled: 3, marbled: 1, spotted: 1 }, nouns: extra.nouns ?? ['wood', 'crown', 'bough'], ...extra, kin: species,
    build: (ctx, m) => buildKin(ctx, m, sp),
  })
}
