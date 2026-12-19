// Team tide: soft bodies that stream. Each family's parts live in their own file and register themselves here.
import { FORMS } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { GROWTHS } from './growths.js'
import { heads } from './tide-kit.js'
import { ANEMONE_PLANS, anemoneOptions } from './tide-anemone.js'
import { holdfast, kelpOptions } from './tide-kelp.js'
import { lilyOptions, radix } from './tide-lily.js'
import { penOptions } from './tide-pen.js'
import { softOptions } from './tide-softree.js'
import { bellOptions } from './tide-bell.js'
import { bedOptions } from './tide-ribbon.js'

/** The stock order of work, with tips that carry their own head size and plan-aware head options. */
export function buildAnemone(ctx, m) {
  const sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height })
  ctx.once('anemone', rng => ({ ...anemoneOptions(rng, ctx.g, ANEMONE_PLANS[sk.plan] ? sk.plan : undefined, ctx.family.anemone, sk.tips.length), own: ctx.genome.form === 'polyps' }))
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk)
}

/** Kelps: options first, so the form, stem, cover and tips all agree on the plan; the holdfast under kelp forms. */
export function buildKelp(ctx, m) {
  const o = ctx.once('kelp', rng => kelpOptions(rng, ctx.g)), sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, kelp: o, k: ctx.k })
  if (sk.feet) holdfast(ctx.fork('holdfast'), m, sk.feet, sk.Rh)
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk, { gap: 0 })
}

/** Sea lilies: options pin the plan for form and crowns alike; roots crawl from every stalk foot. */
export function buildLily(ctx, m) {
  const o = ctx.once('lily', rng => lilyOptions(rng, ctx.g)), sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, lily: o, k: ctx.k })
  if (sk.feet) radix(ctx.fork('radix'), m, sk.feet, sk.limbs[0].nodes[0].r * 0.6)
  o.crowns = sk.tips.length; o.own = ctx.genome.form === 'lily'
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk, { gap: 0.6 })
}

/** Sea pens: one set of options shared by the quills, their leaves and their tips. */
export function buildPen(ctx, m) {
  const o = ctx.once('pen', rng => penOptions(rng, ctx.g)), sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, pen: o, k: ctx.k })
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk, { gap: 0 })
}

/** Soft trees: blossoms thin out as their number grows, so a bushy tree stays within budget. */
export function buildSoft(ctx, m) {
  const o = ctx.once('soft', rng => softOptions(rng, ctx.g)), sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, soft: o, k: ctx.k })
  o.crowd = sk.tips.length; o.own = true
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk, { gap: 0.5 })
}

/** Veil bells: the plan decides whether bells hang from arched stalks or stand up as goblets. */
export function buildBell(ctx, m) {
  const o = ctx.once('bell', rng => bellOptions(rng, ctx.g)), sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, bell: o, k: ctx.k })
  o.own = ctx.genome.form === 'veil'
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk, { gap: 0.8 })
}

/** Ribbon beds: runners first, then shoots along them, flowering spikes on some growing ends. */
export function buildBed(ctx, m) {
  const o = ctx.once('bed', rng => bedOptions(rng, ctx.g)), sk = FORMS[ctx.genome.form](ctx.fork('form').rng, { ...ctx.g, height: ctx.height, bed: o, k: ctx.k })
  STEMS[ctx.genome.stem](ctx.fork('stem'), m, sk)
  m.at().flex(0).glow(); COVERS[ctx.genome.cover](ctx.fork('cover'), m, sk)
  m.at().flex(0).glow(); GROWTHS[ctx.genome.growth](ctx.fork('growth'), m, sk)
  heads(ctx, m, sk)
}
