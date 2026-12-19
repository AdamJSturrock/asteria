// Fruit: universal fruit dials for any plant, plus registration of the 20 alien fruit families.
import { GENES } from '../families/registry.js'
import * as genome from '../genome.js'
import { FRUIT_KINDS, resolveFruitKind, runFruitPass } from './fruits-pass.js'
import { ripenessOf, seasonRipeness } from './fruits-core.js'
import '../families/fruits.js'

Object.assign(GENES, {
  fruit: [0, 1, 0, 'Fruit', 'fruit'],
  fruitKind: [0, 12, 0, 'Fruit kind', 'fruit'],
  ripeness: [0, 1, 0.65, 'Ripeness', 'fruit'],
  fruitSize: [0.4, 2, 1, 'Fruit size', 'fruit'],
})

export { FRUIT_KINDS, resolveFruitKind, ripenessOf, seasonRipeness }

/** Random species: most are fruitless, a few bear alien fruit of any kind. */
export const DRAWS = {
  fruit: r => r.chance(0.16) ? r.range(0.25, 1) : 0,
  fruitKind: r => r.int(1, 12),
  ripeness: r => r.range(0.15, 1),
  fruitSize: r => r.range(0.7, 1.35),
}
if (genome.TEMPER) Object.assign(genome.TEMPER, DRAWS)

/** Run once on every plant after its growth, roots and heads are built. Costs nothing when fruit is 0. */
export function fruits(ctx, m) {
  runFruitPass(ctx, m)
}
