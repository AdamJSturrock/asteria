// genome -> mesh data. No three.js here: runs in node, in workers and in the browser.
import { Rng } from './core/rng.js'
import { clamp, dist, frame, mix, smooth } from './core/math.js'
import { blend } from './core/color.js'
import { cells, fbm } from './core/noise.js'
import { paint, PALETTES } from './core/palette.js'
import { PlantMesh } from './core/mesh.js'
import { FORMS } from './core/skeleton.js'
import { FAMILIES } from './families/registry.js'
import { STEMS } from './parts/stems.js'
import { COVERS } from './parts/covers.js'
import { GROWTHS } from './parts/growths.js'
import { deepRoots, ROOTS } from './parts/roots.js'
import { ORGANS } from './parts/organs.js'
import { resolve } from './genome.js'
import { armour } from './parts/armour.js'
import { fruits } from './parts/fruits.js'
import { lifestage } from './parts/lifestage.js'
import { matter } from './parts/matter.js'
import { packLenses, sproutSingularities } from './parts/singularity.js'
import { ROLE } from './motion.js'
import { turing } from './parts/turing.js'
import { hookPhyllo } from './parts/phyllo.js'
import { growStructures } from './parts/nest.js'

/** Vertex-level markings. c linear colour, p world point, t along the plant. */
const MARKS = {
  plain: () => c => c,
  mottled: (o, pal, H) => (c, p) => { const n = fbm(p[0] * 9 / H + o, p[1] * 9 / H, p[2] * 9 / H, 3); return blendIn(c, pal.rim, clamp(n * 1.1) * 0.45, clamp(-n) * 0.45) },
  banded: (o, pal, H) => (c, p, t) => { const b = Math.sin(t * 46 + fbm(p[0] * 5 / H + o, p[1] * 5 / H, p[2] * 5 / H, 2) * 5); return blendIn(c, pal.rim, smooth(0.35, 0.9, b) * 0.5, smooth(0.5, 1, -b) * 0.3) },
  spotted: (o, pal, H) => (c, p) => { const [a] = cells(p[0] * 26 / H + o, p[1] * 26 / H, p[2] * 26 / H); return blendIn(c, pal.tip, smooth(0.34, 0.2, a) * 0.75, 0) },
  marbled: (o, pal, H) => (c, p) => { const v = Math.abs(fbm(p[0] * 6 / H + o, p[1] * 4 / H, p[2] * 6 / H, 4)); return blendIn(c, pal.disc, smooth(0.09, 0, v) * 0.6, smooth(0.2, 0.45, v) * 0.25) },
}
const blendIn = (c, to, k, dark) => [0, 1, 2].map(i => (c[i] + (to[i] - c[i]) * k) * (1 - dark))

/** Everything a part needs to know about the plant it is on. */
function context(genome, family, detail, mesh) {
  const base = new Rng(`grow:${genome.family}:${genome.seed}`), pal = paint(typeof genome.palette === 'string' ? PALETTES[genome.palette] : genome.palette, genome.hue), memo = new Map(), H = genome.height, skin = base.fork('skin')
  const ctx = {
    genome, family, mesh, g: genome.genes, pal, detail, height: H, water: !!family.water, rng: base.fork('body'),
    /** Where the current pushes, world space. Rest poses lean this way a little. */
    drift: [Math.cos(0.4), 0.12, Math.sin(0.4)],
    /** Strength of bioluminescence for this species, 0.35..1. */
    lit: base.fork('lit').range(0.35, 1) * (genome.world?.lit ?? 1), veins: base.fork('veins').chance(0.4) ? 0.6 : 0,
    fine: Math.max(0.45, Math.sqrt(detail)),
    /** Scale a segment count by detail. */ k: (n, min = 3) => Math.max(min, Math.round(n * Math.max(0.4, Math.sqrt(detail)))),
    /** Scale the sides of a tube by detail. */ sides: n => Math.max(3, Math.round(n * Math.max(0.5, Math.sqrt(detail)))),
    /** Scale how many small parts are made. */ count: n => Math.max(1, Math.round(n * Math.max(0.12, detail))),
    /** Draw options once per plant and share them between its organs. */ once(key, make) { if (!memo.has(key)) memo.set(key, make(base.fork('once:' + key))); return memo.get(key) },
    /** Occlusion where the plant meets the ground. */ ground: p => 0.5 + 0.5 * smooth(0, H * 0.06, p[1]),
    mark: MARKS[genome.skin](skin.range(0, 99), pal, H),
    lenses: [],
    fork: label => ({ ...ctx, rng: base.fork(label) }),
  }
  return ctx
}

/** The stock build, also usable from a family's own build(). */
export const stock = {
  skeleton: ctx => FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height }),
  stem: (ctx, m, sk) => STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk),
  cover: (ctx, m, sk) => { m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk) },
  growth: (ctx, m, sk) => { m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk) },
  roots: (ctx, m, sk) => { m.at().flex(0).glow(); ROOTS[ctx.genome.roots](ctx.fork('roots'), m, sk); if (ctx.g.deep) deepRoots(ctx.fork('deep'), m.at().flex(0).glow(), sk) },
  heads(ctx, m, sk) {
    const tips = [...sk.tips].sort((a, b) => b.r - a.r || b.p[1] - a.p[1]), n = Math.max(1, Math.round(tips.length * (ctx.g.tipCount ?? 1))), R = ctx.height * ctx.family.headSize * (ctx.g.tipSize ?? 1) / Math.max(1, Math.sqrt(n) * 0.42), r = ctx.fork('heads').rng
    // Heads that would sit inside a neighbour are left off, largest stems first.
    const kept = []; for (const t of tips.slice(0, n)) if (!kept.some(q => dist(q.p, t.p) < R * (ctx.family.headGap ?? 0.95))) kept.push(t)
    const from = m.n
    kept.forEach((t, i) => { m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[ctx.genome.tip](ctx.fork('head' + i), m, frame(t.p, t.dir), R * r.range(0.75, 1.15), t) })
    if (m.n > from) m.markRole(from, ctx.genome.tip === 'beads' ? ROLE.SPORE : ROLE.FLOWER)
  },
}

/** The world's weather on a finished plant: frost on what faces up, dust and soot from the ground, embers in the shadows, a wet or mineral shine. */
function weather(m, w, H) {
  const P = m.posA, N = m.norA, I = m.inkA, S = m.skinA, G = m.glowA, ice = [0.86, 0.93, 1], dust = [0.42, 0.33, 0.25], ember = [1, 0.42, 0.08]
  for (let i = 0; i < m.n; i++) {
    const up = N[i * 3 + 1], low = 1 - smooth(0, H * 0.35, P[i * 3 + 1]), j = i * 4
    const frost = w.frost * smooth(0.25, 0.85, up) * (0.6 + 0.4 * Math.sin(P[i * 3] * 41 + P[i * 3 + 2] * 37) ** 2), dirt = w.dust * (low * 0.7 + smooth(0.4, 1, up) * 0.3), soot = w.soot * low
    for (let k = 0; k < 3; k++) I[j + k] = (I[j + k] * (1 - frost) + ice[k] * frost) * (1 - dirt * 0.5) + dust[k] * dirt * 0.5 * (1 - frost)
    for (let k = 0; k < 3; k++) I[j + k] *= 1 - soot * 0.75
    if (w.salt) { const s = w.salt * smooth(0.6, 1, Math.sin(P[i * 3] * 90) * Math.sin(P[i * 3 + 2] * 83)) * low; for (let k = 0; k < 3; k++) I[j + k] = I[j + k] * (1 - s) + 0.92 * s }
    // Embers burn where it is dark and low, so the plant looks as if it grew out of the heat.
    const burn = w.ember * low * smooth(0.25, 0, I[j] + I[j + 1] + I[j + 2]); if (burn > G[j + 3] * 0.5) { G[j] = ember[0]; G[j + 1] = ember[1]; G[j + 2] = ember[2]; G[j + 3] = Math.max(G[j + 3], burn) }
    S[j + 1] = clamp(S[j + 1] + w.gloss + frost * 0.35 - dirt * 0.5); S[j + 2] = clamp(S[j + 2] + w.pearl); S[j] = clamp(S[j] - dirt * 0.3)
  }
}

/** Middle, radius and private number (0..6.28) of the whole plant, for anything that moves it about. */
const body = (d, ctx) => ({ c: [(d.min[0] + d.max[0]) / 2, (d.min[1] + d.max[1]) / 2, (d.min[2] + d.max[2]) / 2], r: Math.max(d.max[0] - d.min[0], d.max[1] - d.min[1], d.max[2] - d.min[2]) / 2, ...ctx.body, s: new Rng('body:' + ctx.genome.seed).range(0, 6.28) })

/** Where the plant's own light comes from, as one lamp: { p, color, power, spread }. Hang a point light there at night. */
function lamp(d) {
  const p = [0, 0, 0], c = [0, 0, 0]; let w = 0
  for (let i = 0; i < d.count; i += 3) { const a = d.glow[i * 4 + 3] / 255; if (!a) continue; w += a; for (let k = 0; k < 3; k++) { p[k] += a * d.position[i * 3 + k]; c[k] += a * (d.glow[i * 4 + k] / 255) ** 2 } }
  return w ? { p: p.map(x => x / w), color: c.map(x => x / w), power: Math.min(1, w * 3 / d.count * 4), spread: d.height } : null
}

/** grow(genome, { detail }) -> { genome, position, normal, ink, glow, skin, bind, index, ... }. detail 1 hero, 0.5 game, 0.2 field, 0.05 far. */
export function grow(partial, { detail = 1 } = {}) {
  hookPhyllo()
  const genome = resolve(partial), family = FAMILIES.get(genome.family), m = new PlantMesh(), ctx = context(genome, family, detail, m)
  if (family.build) family.build(ctx, m)
  else { const sk = stock.skeleton(ctx); stock.stem(ctx, m, sk); stock.cover(ctx, m, sk); stock.growth(ctx, m, sk); stock.roots(ctx, m, sk); stock.heads(ctx, m, sk) }
  armour(ctx, m)
  const st = ctx.g.stage ?? 0.4, fruitBoost = st > 0.5 && st < 0.72 && !(ctx.g.fruit > 0) ? smooth(0.5, 0.58, st) * (1 - smooth(0.65, 0.72, st)) * 0.55 : 0
  const fruitFrom = m.n
  fruits(fruitBoost > 0 ? { ...ctx, g: { ...ctx.g, fruit: fruitBoost } } : ctx, m)
  if (m.n > fruitFrom) m.markRole(fruitFrom, ROLE.FRUIT)
  if (genome.world?.finish) weather(m, genome.world.finish, genome.height)
  matter(ctx, m) // what it is made of: lava, frost, crystal, sheen, bubbles, wet (src/parts/matter.js). Keep it after any armour pass
  sproutSingularities(ctx, m)
  growStructures(ctx, m)
  turing(ctx, m) // Turing reaction-diffusion pelt and X-ray skin pass (src/parts/turing.js)
  lifestage(ctx, m) // life stage, death, relic crust, fallen topple and GPU leaf-fall pool
  const d = m.finish(); return Object.assign(d, { genome, water: !!family.water, lamp: lamp(d), vein: ctx.pal.glow, body: body(d, ctx), lenses: packLenses(d, ctx.lenses) })
}
