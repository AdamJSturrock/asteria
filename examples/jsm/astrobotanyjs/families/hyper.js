// Families with a fourth dimension: slender stalks, each holding up a head that is a shape in four dimensions and turns
// through the fourth while it lives. What we see is its shadow in our space, so it turns inside out, swells from nothing,
// or rolls through itself. Heads in src/parts/hyper.js; the turn is turn4() in src/motion.js.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { frame, mix, norm, TAU } from '../core/math.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from '../parts/stems.js'
import { ORGANS } from '../parts/organs.js'
import '../parts/hyper.js'

const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/** One to four stalks from a flared foot, leaning apart, a four-dimensional head on each. */
function build(ctx, m) {
  const { rng, pal, height: H, g } = ctx, organ = ctx.family.organ, G = new Grower(rng), n = Math.max(1, Math.round(g.arms)), R = H * ctx.family.headSize * g.tipSize / Math.sqrt(n * 0.7 + 0.3)
  const a0 = rng.range(0, TAU), r0 = H * g.girth, main = G.limb([0, 0, 0], out(a0, g.lean * 0.4), H - R * 1.1, { r0, r1: r0 * 0.45, steps: 14, wander: g.wander * 0.5, flare: g.flare * 1.2, rise: 0.15, tip: true })
  // Side stalks lean out from the main one; a stalk whose head would crowd another head or stalk is grown again elsewhere, or left off.
  for (let i = 1; i < n; i++) for (let tries = 0; tries < 8; tries++) {
    const t = mix(0.25, 0.6, rng.next()), f = G.at(main, t), a = a0 + i / n * TAU + rng.range(-0.6, 0.6) + tries, L = (H - R * 1.1 - f.p[1]) * rng.range(0.6, 1)
    const l = G.limb(f.p, out(a, mix(0.5, 1.05, g.spread)), L, { r0: f.r * 0.7, r1: r0 * 0.35, steps: 10, wander: g.wander * 0.6, rise: 0.5, depth: 1, from: f, tip: true }), e = l.nodes[l.nodes.length - 1].p
    const near = q => Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2])
    const heads = G.tips.slice(0, -1).map(q => q.p), clear = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > R * 1.7
    if (heads.every(q => near(q) > R * 3.3) && G.limbs.slice(0, -1).every(o => o.nodes.every(q => clear(q.p, e))) && l.nodes.every(q => heads.every(h => clear(q.p, h)))) break
    G.limbs.pop(); G.tips.pop()
  }
  const sk = G.done()
  // Stalks darken at the foot and pale towards the head, with a lit thread spiralling up when the veins are lit.
  m.skin(0.35, 0.55)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 8 : 12, color: (t, T) => pal.stemAt(0.15 + 0.8 * T), glow: (t, T, a) => ctx.veins && Math.cos(a * 2 + T * 40) > 0.94 ? [pal.glow, 0.5 * ctx.lit * T] : null })
  stock.roots(ctx, m, sk)
  // Heads face along their stalk, so the stalk always comes into the heart from below; a ring tips further, so its hole shows.
  // The middle a head turns about sits a little beyond the stalk's tip, so the stalk ends in the heart's collar and what turns
  // stays clear of it.
  const tilt = ctx.family.tilt ?? 0
  sk.tips.forEach((t, i) => {
    const up = norm([t.dir[0] + Math.cos(a0) * tilt, t.dir[1], t.dir[2] + Math.sin(a0) * tilt]), r = R * rng.range(0.9, 1.1)
    m.bind(t.flex, t.phase).flex(0).glow(); ORGANS[organ](ctx.fork('head' + i), m, frame(t.p.map((v, k) => v + t.dir[k] * r * 0.3), up), r, t)
  })
}

// What every one of them shares: the turn through the fourth dimension is theirs alone, and they hum with light.
const hyperGenes = {
  hyper: [0.3, 0.85, 0.55, 'Turn through 4D', 'move'],
  arms: [1, 4, 2, 'Stalks', 'shape'], girth: [0.012, 0.022], tipSize: [0.85, 1.2], wander: [0.1, 0.5], lean: [0, 0.35], spread: [0.3, 0.9], flare: [0.3, 0.9],
  breath: [0.1, 0.4], beat: [0, 0.3], throb: [0, 0.15], restless: [0, 0.25], run: [0.3, 0.8], spark: [0.2, 0.7], ring: [0, 0.5], signal: [0.15, 0.4], veins: [0.2, 0.6], shy: [0.2, 0.8],
}
const base = { habitat: 'between', build, height: [1.2, 3.4], headSize: 0.2, roots: { loops: 1, none: 1 }, skins: { plain: 3, banded: 1, mottled: 1 } }

defineFamily({
  ...base, id: 'tesseroot', name: 'Tesseroots', organ: 'tesseract', tip: { tesseract: 1 }, echo: 'the honeycomb cells bees build, and frost on a window',
  about: 'A lit cube of struts on a stalk, with a smaller cube hung inside it. Slowly the inner cube swells out through the walls of the outer one while the outer folds in, and the whole head turns itself inside out without ever coming apart.',
  nouns: ['root', 'cube', 'lattice', 'frame', 'lantern', 'cage'], genes: { ...hyperGenes },
})

defineFamily({
  ...base, id: 'swellstar', name: 'Swellstars', organ: 'swellstar', tip: { swellstar: 1 }, headSize: 0.24, echo: 'puffball heads and the floating eggs of sea snails',
  about: 'A star of clear balls round a lit heart, each with a glowing core. One by one they shrink to a point and vanish, then swell back out of nowhere, core first: each is a bloom in four dimensions passing in and out of ours.',
  nouns: ['star', 'bloom', 'bubble', 'pearl', 'tide', 'eye'], genes: { ...hyperGenes, arms: [1, 3, 2, 'Stalks', 'shape'], hyper: [0.35, 0.9, 0.6, 'Turn through 4D', 'move'] },
})

defineFamily({
  ...base, id: 'cliffordine', name: 'Cliffordines', organ: 'clifford', tip: { clifford: 1 }, tilt: 0.2, echo: 'the rings of a smoke ring, and coiled sea grapes',
  about: 'A ring woven from strings of lit pearls, threaded on the stalk. As it turns it rolls through its own hole, the inside swelling outwards and the outside folding in, over and over, and the pearls flow along their strings as it goes.',
  nouns: ['ring', 'wreath', 'roll', 'loop', 'halo', 'coil'], genes: { ...hyperGenes, arms: [1, 3, 1.5, 'Stalks', 'shape'], hyper: [0.25, 0.7, 0.45, 'Turn through 4D', 'move'] },
})

defineFamily({
  ...base, id: 'linkwreath', name: 'Linkwreaths', organ: 'linkwreath', tip: { linkwreath: 1 }, echo: 'chainmail, and the rings of a puzzle that will not come apart',
  about: 'Rings of light hung on spokes from a lit heart, every ring passing through every other, though none of them touch. As the head turns they slide round and through each other like a living chain.',
  nouns: ['wreath', 'chain', 'link', 'knot', 'tangle', 'braid'], genes: { ...hyperGenes },
})
