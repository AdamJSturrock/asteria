// Families of team kin2: thirty-one of Earth's hand-tuned trees (docs/KIN.md, list "kin2"), each grown by the kin engine and then
// given an anatomy of its own. The 'alien' gene runs each from a lit Earth tree (0) to nothing on Earth (1); morph() gives each seed a body plan.
import { blend, hex } from '../core/color.js'
import { add, clamp, frame, mad, mul, norm, TAU } from '../core/math.js'
import { LEAF_ALIENS } from '../parts/kin-leaves.js'
import { around, burst, clone, hang, hug, kin2, leafTone, on, pt, stalk, tint } from '../parts/kin2.js'
import { barkPoint, bigLimbs, braid, burls, claws, corkwings, flakes, knuckles, ribbon, sap, scribble, strip, thornPair } from '../parts/kin2-bark.js'
import { barrel, bunch, drip, grapes, orb, propagule, samara, scaleball, seedball } from '../parts/kin2-fruit.js'
import { bract, cord, cup, foxtail, koru, plume, rain, sail, sapling, spur, stubs, web } from '../parts/kin2-form.js'
import { catkin, cluster, flame, raceme } from '../parts/kin2-bloom.js'
import { arm } from '../parts/arms.js'
import { STEMS } from '../parts/stems.js'
import { cross, dot, perp, smooth } from '../core/math.js'

/** Every n-th shoot, at most `most` of them. */
/** The leaf dial of a plant as kinLeaf options. */
const leafDial = (ctx, A) => ({ alien: LEAF_ALIENS[clamp(Math.floor(ctx.g.leafAlien ?? 0), 0, LEAF_ALIENS.length - 1)], amount: clamp(A * (0.5 + (ctx.g.leafAmount ?? 0.5)) * 1.1) })
/** Limbs of depth lo..hi as weighted bark lists for barkPoint. */
const twigs = (T, lo = 1, hi = 2) => T.limbs.filter(l => !l.kind && l.depth >= lo && l.depth <= hi).map(l => ({ l, w: l.nodes[l.nodes.length - 1].len - l.nodes[0].len }))
const some = (list, most) => { const n = Math.max(1, Math.round(most)), out = []; if (!list.length) return out; for (let i = 0; i < Math.min(n, list.length); i++) out.push(list[Math.floor(i * list.length / Math.min(n, list.length))]); return out }

kin2('American Sycamore', {
  name: 'Ghostplanes', nouns: ['plane', 'ghost', 'moth', 'pale', 'giant'],
  about: 'A vast pale trunk whose bark falls away in plates, and seed balls on long stalks, as a sycamore stands by a river. Turned alien, the plates lift off the wood like moth wings, clear and veined with light, and flutter by themselves; the seed balls become clear globes with something curled inside, ringed with lit spines.',
  genes: { breath: [0.1, 0.4], restless: [0.3, 1], run: [0.3, 0.8], signal: [0.15, 0.5], veins: [0.1, 0.4] },
  morph: r => ({ sp: { clump: r.chance(0.35) ? 'twin' : undefined, buttress: r.chance(0.5) ? r.range(0.3, 0.8) : 0, lean: r.range(0, 0.06) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    flakes(ctx, m, T, A, sp, { count: 150 + 150 * A, rng: rng.fork('flakes') })
    const r = rng.fork('balls'), list = [...T.hangs.filter(h => !h.aerial), ...T.sprays.filter((s, i) => i % 9 === 0)], n = Math.min(list.length, Math.round(ctx.count(18 + 24 * A)))
    for (let i = 0; i < n; i++) { const s = list[Math.floor(i * list.length / n)], q = s.at; if (q.p[1] < H * 0.25) continue; seedball(ctx, m, q, H * r.range(0.022, 0.045) * (1 + 0.7 * A), H * r.range(0.012, 0.017) * (1 + 0.5 * A), A, { phase: r.next(), earth: blend(hex('#6b5232'), hex(sp.colours[2]), 0.2) }) }
  },
})

kin2('Argan Tree', {
  name: 'Clawgnarls', nouns: ['claw', 'gnarl', 'thorn', 'knot', 'grip'],
  about: 'A low, wide dome of crooked, thorny wood on a gnarled trunk, hung with small olive-like fruit, as an argan holds on in dry hills. Further gone, every thorn grows into a banded, hooked claw lit at the point, the claws flinch when touched, and the fruit turn clear, each with a lit coil inside.',
  genes: { shy: [0.6, 1.5], restless: [0, 0.3], spark: [0.2, 0.7], breath: [0, 0.3], veins: [0, 0.3] },
  morph: r => ({ sp: { clump: r.chance(0.45) ? 'mountain' : undefined, lean: r.range(0, 0.08), stem: r.range(0.42, 0.68) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    claws(ctx, m, T, A, sp, { count: 80 + 170 * A, length: 0.03, rng: rng.fork('claws') })
    const r = rng.fork('fruit'), fruit = blend(hex('#c4b24c'), ctx.pal.tip, 0.2 + 0.6 * A)
    for (const s of some(T.hangs.filter(s => !s.aerial && s.at.p[1] > H * 0.2), ctx.count(8 + 16 * A))) bunch(ctx, m, s.at, A, { n: r.int(2, 5), R: H * r.range(0.008, 0.012) * (1 + 0.5 * A), drop: H * 0.014, ink: fruit, phase: r.next() })
  },
})

kin2('Cabbage Tree', {
  name: 'Plumewands', nouns: ['plume', 'wand', 'tuft', 'feather', 'sword'],
  about: 'A forked trunk with a tuft of long swords at the end of every branch and great branched sprays of cream flowers rising from the tufts, as a cabbage tree stands in a swamp. Turned alien, the sprays arch over like sea pens, strung with lit beads, and wave together as a ring of light goes round each tuft.',
  genes: { wave: [0.4, 1], ring: [0.3, 0.9], tempo: [0.15, 0.35], arms: [2, 12], breath: [0, 0.4] },
  morph: r => ({ sp: { stem: r.range(0.45, 0.85) } }),
  build(ctx, m, k) {
    const { T, A, rng, H } = k; k.earth()
    // Each plume leaves its branch just under the tuft and climbs out past the swords, as the flower sprays do.
    const r = rng.fork('plumes'), hearts = [...new Set(T.blades.filter(b => b.rosette).map(b => b.at))]
    hearts.forEach((h, i) => { if (r.next() > 0.55 + 0.35 * A || !h.limb) return; const q = pt(h.limb, 0.9), side = [q.dir[0] + r.range(-0.6, 0.6), 0, q.dir[2] + r.range(-0.6, 0.6)]; plume({ ...ctx, rng: r.fork('p' + i) }, m, q, { L: H * r.range(0.15, 0.21) * (1 + 0.3 * A), up: [side[0] * 1.1, 1, side[2] * 1.1], a: A, phase: r.next() }) })
  },
})

kin2('Coast Redwood', {
  name: 'Circlewardens', nouns: ['ring', 'warden', 'column', 'spire', 'elder'],
  about: 'A vast fibrous column with short drooping limbs, and round its foot a ring of young trees sprung from its burls, as redwoods stand in fog. Further gone, the burls glow at their pores, the young are joined to the old one by cords lit with pulses that run out from it, and each young tree carries a lit head.',
  genes: { breath: [0.2, 0.6], run: [0.5, 1], signal: [0.15, 0.45], train: [1, 3] },
  morph: r => ({ ring: r.chance(0.85) ? r.int(5, 11) : 0, gap: r.range(3, 6), part: r.chance(0.3) ? r.range(0.45, 0.75) : 1, lean: r.range(-0.6, 0.3), sp: { clump: r.chance(0.25) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    burls(ctx, m, T, A, sp, { count: 4 + 8 * A, rng: rng.fork('burls') })
    const r = rng.fork('ring'), R0 = T.trunk.nodes[0].r, D = R0 * look.gap + H * 0.03, yaw = r.range(0, TAU), bark = blend(hex(sp.colours[2]), ctx.pal.stemAt(0.3), 0.2 + 0.6 * A), leaf = leafTone(ctx, sp, A)
    for (let i = 0; i < look.ring; i++) {
      const a = yaw + (i + r.range(-0.3, 0.3)) / look.ring * TAU * look.part, d = D * r.range(0.85, 1.25), base = [Math.cos(a) * d, 0, Math.sin(a) * d], h = H * r.range(0.07, 0.2) * (1 + 0.3 * A), ph = r.next()
      sapling({ ...ctx, rng: r.fork('s' + i) }, m, base, h, { a: A, ph, lean: [-Math.cos(a) * look.lean * 0.3, 0, -Math.sin(a) * look.lean * 0.3], bark, leaf, r: Math.max(R0 * 0.12, h * 0.035) })
      cord(ctx, m, [Math.cos(a) * R0 * 0.7, 0, Math.sin(a) * R0 * 0.7], base, Math.max(R0 * 0.08, H * 0.002), { ph, glow: 0.15 + 0.6 * A, hump: 0.3 })
    }
  },
})

kin2('Deodar Cedar', {
  name: 'Curtaincedars', nouns: ['veil', 'rain', 'tier', 'cedar', 'curtain'],
  about: 'A broad cone of layered, drooping tiers with a nodding tip and barrel cones standing on the boughs, as a deodar grows on Himalayan slopes. Turned alien, every tier lets down a curtain of fine threads, each with a lit drop at its end, and light drips down them in beads; the cones glow between their scales.',
  genes: { dots: [0.4, 1], signal: [-0.6, -0.2], restless: [0.1, 0.5], breath: [0, 0.3] },
  morph: r => ({ sp: { tiers: r.int(3, 8) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const mains = T.limbs.filter(l => l.depth === 1 && !l.kind), r = rng.fork('veil'), cone = blend(hex('#7d8f86'), ctx.pal.stemAt(0.7), 0.3 + 0.5 * A)
    for (const l of some(mains, ctx.count(5 + 7 * (1 - A)))) barrel(ctx, m, pt(l, r.range(0.4, 0.8)), H * r.range(0.012, 0.018), A, { ink: cone, phase: r.next() })
    for (const l of mains) { const n = Math.round(ctx.count(2 + 12 * A)); for (let j = 0; j < n; j++) { const t = 0.35 + 0.65 * (j + r.next()) / n, q = pt(l, t); if (q.p[1] < H * 0.12) continue; rain(ctx, m, q, Math.min(q.p[1] * 0.7, H * (0.025 + 0.1 * A) * r.range(0.5, 1.2) * (0.6 + 0.4 * t)), A, { phase: r.next(), w: H * (0.0016 + 0.001 * A) }) } }
  },
})

kin2('Desert Ironwood', {
  name: 'Forgebraids', nouns: ['braid', 'forge', 'iron', 'ember', 'anvil'],
  about: 'A low, dense, crooked desert tree of very hard wood, its trunks twisted and its crown misted with small lilac pea flowers, as an ironwood grows in a dry wash. Further gone, the trunks wind into braids whose seams glow like iron in a forge and throb like a slow heart, and the flowers curl their keels into lit hooks or turn into soft polyps.',
  genes: { throb: [0.3, 0.8], tempo: [0.25, 0.6], spark: [0.2, 0.6], veins: [0.2, 0.5] },
  morph: r => ({ strands: r.int(3, 6), turns: r.range(0.8, 2.4), sp: { clump: r.chance(0.5) ? 'mountain' : undefined, lean: r.range(0, 0.1) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    for (const l of T.leaders) braid(ctx, m, l, A, sp, { n: look.strands, turns: look.turns * (l === T.trunk ? 1 : 0.6), t1: l === T.trunk ? 0.9 : 0.7 })
    const r = rng.fork('peas'), ink = tint(ctx, sp, A, 1, ctx.pal.disc)
    for (const s of some(T.sprays, ctx.count(30 + 40 * A))) cluster(ctx, m, s.at, norm(add(norm(s.step), [0, 0.6, 0])), H * r.range(0.01, 0.014), A, { n: r.int(3, 6), ink, phase: r.next(), rng: r })
  },
})

kin2('Doum Palm', {
  name: 'Forkfans', nouns: ['fork', 'fan', 'sail', 'doum', 'bough'],
  about: 'A palm that forks, and forks again, each arm ending in a crown of stiff pleated fans over hanging clusters of glossy fruit, as the doum palm grows along the Nile. Turned alien, every fan becomes a sail of clear membrane on lit ribs that run past its edge as fingers tipped with light, and the sails rise and fall as a ring of light goes round each crown.',
  genes: { wave: [0.3, 0.8], ring: [0.2, 0.7], breath: [0.1, 0.4], tempo: [0.15, 0.4] },
  morph: r => ({ sp: { skirt: r.chance(0.6) ? r.range(0.1, 0.35) : 0, lean: r.range(0, 0.1) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k, tone = leafTone(ctx, sp, A); k.wood()
    k.leaves({ blade: (b, i) => { if (b.kind !== 'fan') return false; sail(ctx, m, frame(b.at.p, b.dir, b.side), b.size, { a: A, tone: (v, x) => tone(clamp(0.15 + v * 0.55 + Math.abs(x) * 0.2)), dry: b.dry, phase: b.at.phase + i * 0.37, pivot: b.at.p }); return true } })
    const r = rng.fork('fruit'), fruit = tint(ctx, sp, A, 2, ctx.pal.tip)
    for (const l of T.leaders) bunch(ctx, m, pt(l, 0.9), A, { n: r.int(5, 9), R: H * r.range(0.014, 0.02), drop: H * 0.02, ink: fruit, phase: r.next(), stretch: 1.15 })
  },
})

kin2('Eastern Redbud', {
  name: 'Heartbuds', nouns: ['heart', 'bud', 'pulse', 'blush', 'beat'],
  about: 'A small, spreading tree whose bare zigzag twigs and even its trunk burst into clusters of magenta pea flowers before the heart-shaped leaves come, as a redbud does in spring. Further gone, the clusters on the bark become soft polyps with lit arms, and the whole tree beats like a heart, two knocks and a rest.',
  genes: { throb: [0.4, 0.9], tempo: [0.6, 1], spark: [0, 0.4], breath: [0, 0.3] },
  morph: r => ({ g: r.chance(0.25) ? { droop: r.range(0.55, 0.85) } : undefined, sp: { clump: r.chance(0.3) ? 'mountain' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    // The engine hangs its limb blossoms half a shoot off the limb with nothing to hold them: give each a stalk.
    for (const s of T.sprays) if (s.blossom) on(m, s.at, norm(s.step), () => stalk(ctx, m, s.at.p, mad(s.at.p, norm(s.step), s.len * 0.5), H * 0.0015))
    const r = rng.fork('buds'), list = bigLimbs(T, H, 0.004, 2), ink = tint(ctx, sp, A, 1, ctx.pal.disc)
    for (let i = 0, n = ctx.count(36 + 44 * A); i < n; i++) { const { q } = barkPoint(r, list, 0.08, 0.95); cluster(ctx, m, q, around(q, r.range(0, TAU)), H * r.range(0.018, 0.026), A, { n: r.int(3, 6), ink, phase: r.next(), rng: r }) }
  },
})

kin2('Fever Tree', {
  name: 'Whistlethorns', nouns: ['thorn', 'whistle', 'gall', 'flute', 'fever'],
  about: 'A tall, open, flat-topped tree with powdery yellow-green bark, paired white thorns and little golden puffball flowers, as the fever tree stands in a wet savanna. Turned alien, the thorns lengthen into glassy spikes and between each pair a hollow gall swells, lit through its holes, and the galls wink like flutes in the wind.',
  genes: { spark: [0.3, 0.8], ring: [0.2, 0.6], breath: [0, 0.3], veins: [0.3, 0.6] },
  morph: r => ({ sp: { umbrella: r.chance(0.4) || undefined, clump: r.chance(0.3) ? 'twin' : undefined, lean: r.range(0, 0.06) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('thorns'), list = twigs(T, 1, 2)
    for (let i = 0, n = ctx.count(60 + 110 * A); i < n; i++) { const { q } = barkPoint(r, list, 0.1, 0.95); thornPair(ctx, m, q, around(q, r.range(0, TAU)), Math.min(q.r * 22, H * r.range(0.015, 0.025) * (1 + 1.2 * A)), A, { gall: r.next() < 0.45 ? 1 : 0, phase: r.next() }) }
    const gold = tint(ctx, { colours: ['', '#f2d33c'] }, A, 1, ctx.pal.tip)
    // Each puffball on a stalk of its own, since the engine may have grown something else in place of that shoot's twig.
    for (const s of some(T.sprays, ctx.count(20 + 25 * A))) { const e = mad(s.at.p, s.step, 0.6), R = H * r.range(0.006, 0.009) * (1 + 0.6 * A); on(m, s.at, norm(s.step), () => { stalk(ctx, m, s.at.p, e, H * 0.0012, R * 0.3); burst(ctx, m, e, R, { n: ctx.count(16 + Math.round(16 * A)), w: R * 0.06, ink: t => gold.map(x => x * (0.7 + 0.3 * t)), tipInk: gold, glow: 0.2 + 0.6 * A, sway: 0.4, phase: r.next() }) }) }
  },
})

kin2('Ginkgo', {
  name: 'Fanspurs', nouns: ['fan', 'spur', 'gill', 'fossil', 'elder'],
  about: 'An upright, sparse tree whose fan-shaped leaves grow in tufts on short knobbed spurs along the limbs, and whose females hang pairs of orange seeds, as the ginkgo has done since before the flowers. Further gone, the fans clear and light along their veins and open and close on their spurs like gills, and the seeds glow from inside.',
  genes: { beat: [0.2, 0.6], tempo: [0.15, 0.4], breath: [0.1, 0.4], coverDensity: [0.5, 0.9] },
  morph: r => ({ female: r.chance(0.5), sp: { clump: r.chance(0.2) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    const r = rng.fork('spurs'), list = twigs(T, 1, 2), leaf = leafTone(ctx, sp, A), dial = leafDial(ctx, A)
    for (let i = 0, n = ctx.count(50 + 60 * A); i < n; i++) { const { q } = barkPoint(r, list, 0.15, 0.95); spur(ctx, m, q, around(q, r.range(0, TAU)), H * r.range(0.018, 0.026) * (1 + 0.4 * A), { leaf, ...dial, seeds: look.female && r.next() < 0.35, a: A, phase: r.next(), fans: r.int(3, 5) }) }
  },
})

kin2('Golden Chain Tree', {
  name: 'Chimechains', nouns: ['chain', 'chime', 'bell', 'string', 'rain'],
  about: 'A small, open tree hung in spring with long chains of yellow pea flowers, as the golden chain tree flowers in mountain woods. Turned alien, the chains lengthen and their flowers become clear bells with lit clappers, and a ring of light runs round them as they swing.',
  genes: { ring: [0.5, 1], dots: [0.2, 0.7], wave: [0.2, 0.6], tempo: [0.2, 0.5], leafScale: [0.55, 0.8] },
  morph: r => ({ g: r.chance(0.3) ? { droop: r.range(0.5, 0.85) } : undefined, sp: { racemes: false, clump: r.chance(0.25) ? 'mountain' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('chains'), ink = blend(hex(sp.colours[1]), ctx.pal.disc, 0.05 + 0.5 * A * A), list = [...T.hangs.filter(h => !h.aerial), ...T.sprays.filter((s, i) => i % 3 === 0)].filter(s => s.at.p[1] > H * 0.3)
    for (const s of some(list, ctx.count(40 + 30 * A))) raceme({ ...ctx, rng: r }, m, s.at, Math.min(s.at.p[1] * 0.6, H * r.range(0.1, 0.15) * (1 + 0.5 * A)), A, { ink, n: r.int(12, 16), phase: r.next(), curl: A })
  },
})

kin2('Golden Wattle', {
  name: 'Pollenclouds', nouns: ['cloud', 'pollen', 'puff', 'sun', 'wattle'],
  about: 'A bushy small tree of narrow, sickle-shaped leaves smothered in late winter by sprays of golden ball flowers, as wattles flower across dry hills. Further gone, every ball is a burst of lit filaments, the sprays swell into golden clouds, and the pollen winks on and off.',
  genes: { spark: [0.4, 0.9], breath: [0.1, 0.4], tempo: [0.2, 0.5], restless: [0.1, 0.5] },
  morph: r => ({ g: r.chance(0.3) ? { droop: r.range(0.6, 0.95) } : undefined, sp: { clump: r.chance(0.4) ? 'mountain' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('puffs'), gold = tint(ctx, sp, A, 1, ctx.pal.tip)
    for (const s of some(T.sprays, ctx.count(30 + 26 * A))) {
      const d = norm(s.step), e = mad(s.at.p, s.step, 0.75), n = r.int(3, 5), R = H * r.range(0.008, 0.012) * (1 + 0.6 * A), ph = r.next()
      on(m, s.at, d, () => { stalk(ctx, m, s.at.p, e, H * 0.0012, R * 0.3, ph); for (let i = 0; i < n; i++) { const c = mad(mad(s.at.p, s.step, 0.25 + 0.5 * (i + 0.5) / n), [0, 1, 0], R * 0.4); burst({ ...ctx, rng: r }, m, c, R * (1 - i * 0.08), { n: ctx.count(9 + Math.round(12 * A)), w: R * 0.05, len: 1 + 0.6 * A, ink: t => gold.map(x => x * (0.6 + 0.4 * t)), tipInk: gold, glow: 0.2 + 0.7 * A, sway: 0.35, phase: ph, along0: 0.3 }) } })
    }
  },
})

kin2('Great Basin Bristlecone Pine', {
  name: 'Agewrights', nouns: ['elder', 'wright', 'relic', 'vein', 'brush'],
  about: 'A squat, wind-carved tree of twisted silver deadwood, kept alive by one narrow strip of living bark, with bottlebrush tufts of needles at the ends of its limbs, as the bristlecones have stood for thousands of years. Further gone, the living strip winds round the dead wood as a lit vein whose pulse climbs slowly, and the brushes glow at their tips.',
  genes: { tempo: [0.05, 0.15], breath: [0.1, 0.3], run: [0.6, 1], signal: [0.08, 0.2], train: [1, 2] },
  morph: r => ({ strips: r.int(1, 2), turns: r.range(0.4, 1.3), g: r.chance(0.3) ? { lean: r.range(0.3, 0.55) } : undefined, sp: { colours: ['#1f4333', '#96ac66', '#b9b1a3', '#d6cfc2'] } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    const r = rng.fork('veins'), mains = T.limbs.filter(l => l.depth === 1 && !l.kind && l.nodes[0].r > H * 0.01)
    for (let i = 0; i < look.strips; i++) strip(ctx, m, T.trunk, A, { turns: look.turns, a0: i * Math.PI + r.next(), t1: 0.9 })
    for (const l of some(mains, 2)) strip(ctx, m, l, A, { turns: look.turns * 0.7, a0: r.range(0, TAU), t1: 0.8, w: 0.36 })
    const leaf = leafTone(ctx, sp, A)
    for (const l of some(T.limbs.filter(l => !l.kind && l.depth === 2 && l.nodes[l.nodes.length - 1].p[1] > H * 0.2), ctx.count(24 + 16 * A))) foxtail(ctx, m, l, A, { leaf, phase: r.next(), length: H * 0.02 })
  },
})

kin2('Indian Banyan', {
  name: 'Curtainhalls', nouns: ['hall', 'curtain', 'pillar', 'reacher', 'fig'],
  about: 'A vast spreading fig whose limbs let down roots through the air that thicken into new trunks, until one tree is a hall of pillars, as banyans spread over a village square. Turned alien, the hanging roots become restless feelers that search the air with lit tips, beaded or clubbed or coiled, and the pillars twist round themselves in cords.',
  genes: { restless: [1, 2], run: [0.4, 0.9], signal: [0.2, 0.5], breath: [0, 0.3] },
  morph: r => ({ kind: r.pick(['bead', 'club', 'coil', 'fork', 'thread']), sp: { lean: r.range(0, 0.05) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    const r = rng.fork('aerial'), list = twigs(T, 1, 1), kind = A < 0.3 ? 'thread' : look.kind
    for (let i = 0, n = ctx.count(30 + 60 * A); i < n; i++) { const { q } = barkPoint(r, list, 0.2, 0.92); if (q.p[1] < H * 0.2) continue; m.bind(q.flex, q.phase); arm({ ...ctx, rng: r }, m, q.p, norm([r.range(-0.2, 0.2), -1, r.range(-0.2, 0.2)]), q.p[1] * r.range(0.12, 0.42), H * r.range(0.002, 0.003) * (1 + 0.5 * A), { kind, phase: r.next(), goal: [0, -1, 0], pull: 3, wob: 0.1 + 0.25 * A, sway: 0.3 }) }
    m.held = false; m.at()
    if (A > 0.4) for (const l of T.roots.filter(l => l.kind === 'prop')) braid(ctx, m, l, A, sp, { n: 3, turns: 1.4, t1: 0.95 })
  },
})

kin2('Lombardy', {
  name: 'Candleflames', nouns: ['candle', 'flame', 'spire', 'column', 'wick'],
  about: 'A tall, narrow column of upright limbs, red catkins hanging in spring, as Lombardy poplars line a road. Further gone, every upright shoot ends in a clear, twisted flame of membrane round a lit core, and the flames flicker and lean by themselves, so the whole column burns.',
  genes: { restless: [0.6, 1.2], spark: [0.3, 0.8], tempo: [0.6, 1.2], breath: [0, 0.3] },
  morph: r => ({ sp: { clump: r.chance(0.25) ? 'twin' : undefined, lean: r.range(0, 0.04) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('flames'), ups = T.limbs.filter(l => !l.kind && l.depth === 2 && l.dir[1] > 0.35 && l.nodes[l.nodes.length - 1].p[1] > H * 0.3)
    if (A > 0.15) for (const l of some(ups, ctx.count(20 + 50 * A))) { const q = pt(l, 1); flame(ctx, m, q, norm(add(q.dir, [0, 1.5, 0])), H * r.range(0.04, 0.06) * (0.6 + 0.8 * A), A, { phase: r.next() }) }
    const red = blend(hex('#8f2a2a'), ctx.pal.disc, A * 0.6)
    for (const s of some(T.sprays.filter(s => s.at.p[1] > H * 0.25), ctx.count(30 * (1 - A)))) catkin(ctx, m, s.at, H * r.range(0.018, 0.028), A, { ink: red, phase: r.next() })
  },
})

kin2('Loop-root Mangrove', {
  name: 'Archwalkers', nouns: ['walker', 'arch', 'stilt', 'strider', 'dart'],
  about: 'A dense crown on a trunk held up by arching stilt roots that loop down into the mud, long green seedlings hanging from its twigs ready to drop, as mangroves stand in a tidal creek. Further gone, the stilts swell at knuckles ringed with light, so the tree seems to stand on jointed legs, and the hanging darts glow at their tips and twitch.',
  genes: { restless: [0.4, 1], run: [0.5, 1], breath: [0.1, 0.4], signal: [0.2, 0.5] },
  morph: r => ({ sp: { stem: r.range(0.6, 0.85), loops: r.chance(0.8) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const bark = blend(hex(sp.colours[2]), ctx.pal.stemAt(0.3), 0.3 + 0.6 * A)
    for (const l of T.roots.filter(l => l.nodes[0].p[1] > H * 0.05)) knuckles(ctx, m, l, A, { every: 0.14 + 0.06 * (l.depth - 1), ink: bark })
    const r = rng.fork('darts'), green = blend(hex('#3a5a1f'), ctx.pal.stemAt(0.8), 0.2 + 0.5 * A)
    for (const s of some(T.sprays.filter(s => s.at.p[1] > H * 0.3), ctx.count(16 + 30 * A))) propagule(ctx, m, s.at, H * r.range(0.05, 0.08) * (1 + 0.4 * A), A, { phase: r.next(), ink: green })
  },
})

kin2('Mediterranean Olive', {
  name: 'Hollowgnarls', nouns: ['gnarl', 'hollow', 'cage', 'elder', 'grove'],
  about: 'A low, wide crown of silver-backed leaves on a trunk that twists, splits and goes hollow with age, hung with small dark fruit, as olives stand in a grove a thousand years old. Turned alien, the old trunk wears away to a net of twisted strands round a lit core, and the fruit turn clear with a coil of light inside.',
  genes: { breath: [0.1, 0.4], tempo: [0.1, 0.3], veins: [0.3, 0.7], run: [0.2, 0.6] },
  morph: (r, g) => ({ hollow: r.next() < smooth(0.25, 0.7, g.alien ?? 0), holes: r.range(0.35, 0.9), sp: { clump: r.chance(0.3) ? 'mountain' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k
    if (look.hollow) {
      k.wood(l => l === T.trunk); k.leaves()
      STEMS.lattice({ ...ctx, detail: Math.min(ctx.detail, 0.6), rng: rng.fork('cage'), g: { ...ctx.g, holes: look.holes } }, m, { limbs: [T.trunk] }, { open: 1 }) // a coarser net keeps the cage inside the time budget
      const N = ctx.k(16, 8), core = Array.from({ length: N + 1 }, (_, i) => { const q = pt(T.trunk, 0.92 * i / N); return { p: q.p, q } })
      hug(ctx, m, core, t => t < 1e-6 ? 0 : core[Math.round(t * N)].q.r * 0.3, (t, p) => m.skin(0.6, 0.7).ink(ctx.pal.discAt(0.3 + 0.5 * t)).glow(ctx.pal.glow, (0.4 + 0.4 * A) * ctx.lit), { sides: 8 })
    } else k.earth()
    const r = rng.fork('olives'), dark = blend(hex('#3b2b3d'), ctx.pal.tip, 0.15 + 0.5 * A)
    for (const s of some(T.sprays.filter(s => s.at.p[1] > H * 0.25), ctx.count(18 + 22 * A))) bunch(ctx, m, s.at, A, { n: r.int(2, 4), R: H * r.range(0.007, 0.01) * (1 + 0.5 * A), drop: H * 0.01, ink: dark, phase: r.next() })
  },
})

kin2('Monkey Puzzle', {
  name: 'Scaleserpents', nouns: ['serpent', 'scale', 'puzzle', 'coil', 'crown'],
  about: 'Whorls of rope-like arms clad all round in hard, sharp scale leaves, turning up at their ends into a dome, with great round cones on the upper arms, as the monkey puzzle grows in the Andes. Further gone, the cones splay their scales round a clear lit heart, the arm tips open into lit stars, and waves of light ring each whorl as it lifts.',
  genes: { wave: [0.4, 0.9], ring: [0.3, 0.8], tempo: [0.1, 0.3], breath: [0, 0.3] },
  morph: r => ({ sp: { start: r.range(0.15, 0.55) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('cones'), arms = T.limbs.filter(l => l.depth === 1 && l.kind === 'scaly'), top = arms.filter(l => l.nodes[0].p[1] > H * 0.5), body = blend(hex('#56602a'), ctx.pal.stemAt(0.6), 0.2 + 0.5 * A)
    for (const l of some(top, ctx.count(5 + 7 * A))) { const q = pt(l, 1), R = H * r.range(0.018, 0.026) * (1 + 0.4 * A), up = norm(add(q.dir, [0, 0.8, 0])), c = mad(q.p, up, R * 0.7); m.bind(q.flex, q.phase); m.at(); m.root(q.p, up, false); m.held = true; scaleball({ ...ctx, rng: r }, m, c, R, A, { phase: r.next(), up, ink: body }); m.held = false; m.at() } // wood, not leaf: the cone breathes with its arm
    if (A > 0.4) for (const l of some(T.limbs.filter(l => l.depth === 2 && l.kind === 'scaly'), ctx.count(30 * A))) { const q = pt(l, 1), d = norm(add(q.dir, [0, 0.6, 0])); on(m, q, d, () => burst({ ...ctx, rng: r }, m, q.p, H * 0.012 * A, { n: 6, w: H * 0.0015, spread: 0.3, up: d, len: 1, tip: 2.2, glow: 0.9 * A, sway: 0.2, phase: r.next() })) }
  },
})

kin2('Norfolk Island Pine', {
  name: 'Tierwheels', nouns: ['wheel', 'tier', 'parasol', 'spoke', 'pagoda'],
  about: 'A tall, strictly symmetrical spire of flat tiers, five arms to each, their sprays held out like hands, as Norfolk Island pines stand along a windy shore. Turned alien, a membrane stretches between the arms of every tier so each becomes a lit wheel, veined like a bat wing, and rings of light run round them one tier at a time.',
  genes: { ring: [0.6, 1], wave: [0.2, 0.6], tempo: [0.15, 0.35], breath: [0, 0.3] },
  morph: r => ({ g: r.chance(0.35) ? { lean: r.range(0.08, 0.25) } : undefined, sp: { start: r.range(0.08, 0.3) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const arms = T.limbs.filter(l => l.depth === 1 && l.from?.limb === T.trunk), tone = leafTone(ctx, sp, A), r = rng.fork('webs')
    if (A > 0.12) for (let s = 0; s + 4 < arms.length; s += 5) for (let i = 0; i < 5; i++) web(ctx, m, arms[s + i], arms[s + (i + 1) % 5], 0.05, 0.2 + 0.65 * smooth(0.12, 1, A), A, { tone, phase: s / arms.length })
    if (A > 0.3) for (const l of arms) { const q = pt(l, 1); on(m, q, q.dir, () => burst({ ...ctx, rng: r }, m, q.p, H * 0.01 * A, { n: 5, w: H * 0.0012, spread: 0.2, up: q.dir, tip: 2.4, glow: 0.9, sway: 0.15, phase: r.next() })) }
  },
})

kin2('Pōhutukawa', {
  name: 'Cliffbrushes', nouns: ['brush', 'ember', 'cliff', 'beard', 'flare'],
  about: 'A broad, gnarled tree that clings to sea cliffs, its crown set alight at midsummer by crimson brushes of stamens and its limbs hung with beards of rusty aerial roots, as the pōhutukawa flowers on a northern coast. Further gone, every brush streams long crimson filaments tipped with lit pollen that search the air, and the beards glow at their ends.',
  genes: { restless: [0.5, 1], spark: [0.3, 0.7], run: [0.3, 0.7], breath: [0, 0.3] },
  morph: r => ({ sp: { push: r.chance(0.5) ? r.range(0.25, 0.6) : 0, clump: r.chance(0.4) ? 'mountain' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('brush'), red = blend(hex(sp.colours[1]), ctx.pal.disc, 0.1 + 0.6 * A), gold = blend(hex('#f5d04a'), ctx.pal.tip, 0.2 + 0.5 * A)
    for (const s of some(T.sprays.filter(s => s.at.p[1] > H * 0.3), ctx.count(22 + 22 * A))) {
      const e = mad(s.at.p, s.step, 0.7), n = r.int(3, 5), R = H * r.range(0.011, 0.015) * (1 + 1.1 * A), ph = r.next()
      on(m, s.at, norm(s.step), () => { for (let i = 0; i < n; i++) { const g = i * 2.4 + ph * 9, d = norm([Math.cos(g), 0.9, Math.sin(g)]), c = mad(e, d, R * 0.6); stalk(ctx, m, s.at.p, c, H * 0.0012, R * 0.2, ph); burst({ ...ctx, rng: r }, m, c, R, { n: ctx.count(14 + Math.round(8 * A)), w: R * 0.035, spread: 0.45, up: d, len: 1 + 0.6 * A, curl: 0.25 * A, ink: t => blend(red, ctx.pal.threadAt(t), 0.3 * A), tipInk: gold, glow: 0.3 + 0.6 * A, sway: 0.3 + 0.4 * A, phase: ph }) } })
    }
    const rust = t => blend(hex('#8a4a2a'), ctx.pal.threadAt(t), A), list = twigs(T, 1, 1)
    for (let i = 0, n = ctx.count(10 + 18 * A); i < n; i++) { const { q } = barkPoint(r, list, 0.2, 0.8); if (q.p[1] < H * 0.25) continue; const ph = r.next(); for (let j = 0; j < 4; j++) rain(ctx, m, q, Math.min(q.p[1] * 0.4, H * r.range(0.025, 0.06) * (1 + 0.5 * A)), A, { phase: ph, seed: r.next(), w: H * 0.001 }) } // a beard's threads swing as one
  },
})

kin2('Quaking Aspen', {
  name: 'Shiverclones', nouns: ['clone', 'shiver', 'quiver', 'stand', 'grove'],
  about: 'Slender white trunks whose round leaves tremble on flat stalks at the faintest air, and which are all one tree, risen from a single root, as an aspen stand covers a mountainside. Further gone, the stand is joined above ground by lit roots, the leaves turn to clear discs that wink as they shiver, and the whole clone trembles together.',
  genes: { restless: [1.2, 2], tempo: [0.8, 1.4], spark: [0.2, 0.6], breath: [0, 0.2] },
  morph: r => ({ clones: r.chance(0.85) ? r.int(2, 4) : 0, gap: r.range(0.12, 0.3), yaw: r.range(0, TAU) }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    const r = rng.fork('clones'), R0 = T.trunk.nodes[0].r
    for (let i = 0; i < look.clones; i++) {
      const a = look.yaw + (i + r.range(-0.3, 0.3)) / look.clones * TAU, d = H * look.gap * r.range(0.7, 1.3), off = [Math.cos(a) * d, 0, Math.sin(a) * d], h = H * r.range(0.45, 0.85)
      clone(ctx, m, sp, A, { height: h, off, key: 'clone' + i, budget: 0.22 })
      cord(ctx, m, [Math.cos(a) * R0 * 0.7, 0, Math.sin(a) * R0 * 0.7], off, Math.max(R0 * 0.25, H * 0.002), { ph: i / look.clones, glow: 0.1 + 0.6 * A, hump: 0.25 })
    }
  },
})

kin2('Rainbow Eucalyptus', {
  name: 'Prismbarks', nouns: ['prism', 'ribbon', 'streak', 'spectrum', 'peel'],
  about: 'A tall, clean-trunked rainforest gum whose bark peels in strips to show streaks of green, orange, purple and maroon, as rainbow eucalyptus grows in the tropics. Turned alien, the strips come away in long ribbons, each its own colour, that curl, twist and hang from the trunk with lit edges, and light runs up the streaks in waves.',
  genes: { run: [0.7, 1], signal: [0.3, 0.7], train: [2, 5], breath: [0, 0.3] },
  morph: r => ({ sp: { buttress: r.chance(0.4) ? r.range(0.3, 0.7) : 0, clump: r.chance(0.2) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('ribbons'), pal = ctx.pal, hues = ['#5f9a3a', '#d9822b', '#7a4a8a', '#8a2f2f', '#3f7f9a'].map(hex), to = [pal.disc, pal.rim, pal.top, pal.tip, pal.glow2]
    for (const l of T.leaders) for (let i = 0, n = ctx.count(8 + 30 * A); i < n; i++) { const j = r.int(0, 4), t = r.range(0.15, 0.7); ribbon(ctx, m, l, t, H * r.range(0.06, 0.16) * (0.4 + A), pt(l, t).r * r.range(0.8, 1.3), A, { ink: blend(hues[j], to[j], 0.6 * A), phase: r.next(), a0: r.range(0, TAU), twist: r.range(1, 3) }) }
  },
})

kin2('Red Maple', {
  name: 'Whirlmaples', nouns: ['whirl', 'wing', 'flutter', 'ember', 'maple'],
  about: 'A rounded tree of red-stalked, three-lobed leaves that flowers red before it leafs and then hangs bunches of red winged keys, as red maples colour a swamp edge. Further gone, the keys grow into clear, lit-veined wings that flutter by themselves on their threads, and sparks wink along the crown.',
  genes: { restless: [0.6, 1.4], spark: [0.2, 0.6], tempo: [0.4, 0.8] },
  morph: r => ({ sp: { clump: r.chance(0.25) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('keys'), red = blend(hex('#a8321e'), ctx.pal.disc, 0.2 + 0.5 * A)
    for (const s of some(T.sprays.filter(s => s.at.p[1] > H * 0.3), ctx.count(24 + 26 * A))) { const L = H * r.range(0.018, 0.026) * (1 + 0.7 * A), ph = r.next(); hang(ctx, m, s.at, H * 0.008, e => { for (let i = 0; i < 3; i++) { const g = i * 2.1 + ph * 9; samara(ctx, m, e, norm([Math.cos(g) * 0.6, -1, Math.sin(g) * 0.6]), L, A, { ink: red, phase: ph }) } return L }, { phase: ph }) }
  },
})

kin2('Sea Grape', {
  name: 'Tidegrapes', nouns: ['grape', 'tide', 'pearl', 'strand', 'shore'],
  about: 'A sprawling shore tree of big, round, leathery leaves veined in red, hung with long bunches of grapes, as sea grape leans over a beach. Turned alien, the bunches lengthen into strands of clear pearls, each with a coil of light inside, and the strands swell and pulse slowly like something breathing.',
  genes: { breath: [0.2, 0.6], beat: [0.1, 0.4], tempo: [0.2, 0.5] },
  morph: r => ({ sp: { push: r.chance(0.5) ? r.range(0.3, 0.7) : 0.3, clump: r.chance(0.4) ? 'mountain' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('grapes'), ink = blend(hex('#5b2a4a'), ctx.pal.tip, 0.2 + 0.5 * A), list = [...T.hangs.filter(h => !h.aerial), ...T.sprays.filter((s, i) => i % 4 === 0)].filter(s => s.at.p[1] > H * 0.25)
    for (const s of some(list, ctx.count(10 + 14 * A))) grapes(ctx, m, s.at, Math.min(s.at.p[1] * 0.6, H * (0.05 + 0.1 * A) * r.range(0.8, 1.2)), A, { ink, phase: r.next() })
  },
})

kin2('Siberian Fir', {
  name: 'Candlespires', nouns: ['candle', 'spire', 'resin', 'taper', 'fir'],
  about: 'A narrow, dense spire of soft needles with purple cones standing upright on its top boughs and resin blisters on its smooth bark, as Siberian firs stand in the taiga. Further gone, every upright cone burns: a clear flame opens on its tip, the resin blisters glow amber, and the candles flicker.',
  genes: { spark: [0.3, 0.8], breath: [0.1, 0.3], tempo: [0.2, 0.5] },
  morph: r => ({ g: r.chance(0.3) ? { droop: r.range(0.4, 0.7) } : undefined }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('candles'), purple = blend(hex('#4a3a6a'), ctx.pal.stemAt(0.7), 0.2 + 0.5 * A), up = [0, 1, 0]
    for (const l of some(T.limbs.filter(l => l.depth === 1 && !l.kind && l.nodes[0].p[1] > H * 0.55), ctx.count(8 + 12 * A))) {
      const q = pt(l, r.range(0.4, 0.8)), L = H * r.range(0.011, 0.016) * (1 + 0.5 * A), ph = r.next(); barrel(ctx, m, q, L, A, { ink: purple, phase: ph })
      if (A > 0.35) flame(ctx, m, { ...q, p: mad(q.p, up, q.r * 0.6 + L * 1.38) }, up, L * 1.3 * A, A, { phase: ph })
    }
    const amber = blend(hex('#c58a2a'), ctx.pal.tip, 0.3 * A)
    for (let i = 0, n = ctx.count(10 + 20 * A); i < n; i++) { const q = pt(T.trunk, r.range(0.05, 0.6)), o = around(q, r.range(0, TAU)); m.bind(q.flex, q.phase); m.at(); m.root(q.p, q.dir, false); orb(ctx, m, mad(q.p, o, q.r * 0.92), q.r * r.range(0.15, 0.28), { ink: v => amber.map(x => x * (0.7 + 0.3 * v)), glow: 0.1 + 0.8 * A, up: o, stretch: 1.4 }) }
  },
})

kin2('Silver Birch', {
  name: 'Catkinveils', nouns: ['catkin', 'veil', 'paper', 'tassel', 'birch'],
  about: 'A slender tree of white, papery bark marked with black, its fine twigs hanging and its catkins dangling in spring, as silver birches stand at the edge of a northern wood. Further gone, the paper curls lift off the bark in scrolls and the catkins lengthen into strings of lit beads that curl and search the air.',
  genes: { restless: [0.8, 1.5], wave: [0.2, 0.6], breath: [0, 0.3] },
  morph: r => ({ g: r.chance(0.4) ? { droop: r.range(0.6, 0.95) } : undefined, sp: { clump: r.chance(0.3) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    flakes(ctx, m, T, A, sp, { count: 20 + 60 * A, size: 0.6, lift: 0.7, rng: rng.fork('paper') })
    const r = rng.fork('catkins'), ink = blend(hex('#8a6a3a'), ctx.pal.stemAt(0.8), 0.3 * A)
    for (const s of some(T.sprays.filter(s => s.at.p[1] > H * 0.25), ctx.count(30 + 40 * A))) catkin(ctx, m, s.at, H * r.range(0.015, 0.025) * (1 + 1.2 * A), A, { ink, phase: r.next(), curl: 0.3 + 0.7 * A })
  },
})

kin2('Silver Tree Fern', {
  name: 'Moonkoru', nouns: ['koru', 'moon', 'frond', 'coil', 'silver'],
  about: 'A slender trunk of old frond bases under a spreading crown of fronds that are silver-white beneath, new fronds rising from the middle as tight furred coils, as the silver fern grows in a cloud forest. Turned alien, the coils grow large and lit from inside, the old frond bases on the trunk glow at their tips, and the crown lifts as a ring of light goes round it.',
  genes: { breath: [0.2, 0.5], wave: [0.3, 0.8], tempo: [0.15, 0.35] },
  morph: r => ({ korus: r.int(3, 7), yaw: r.range(0, TAU), g: r.chance(0.3) ? { lean: r.range(0.05, 0.15) } : undefined }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    stubs(ctx, m, T.trunk, A, { n: 30 + 30 * A, ink: blend(hex(sp.colours[2]), ctx.pal.stemAt(0.4), 0.2 + 0.6 * A) })
    const r = rng.fork('koru'), top = pt(T.trunk, 0.985), fur = blend(hex('#8a7d66'), ctx.pal.stemAt(0.7), 0.3 * A)
    for (let i = 0; i < look.korus; i++) { const g = look.yaw + i / look.korus * TAU, side = [Math.cos(g), 0, Math.sin(g)], up = norm(add(top.dir, mul(side, 0.18))); m.bind(top.flex, top.phase); koru(ctx, m, top.p, up, side, H * r.range(0.12, 0.17) * (1 + 0.5 * A), A, { ink: fur, phase: r.next() }) }
  },
})

kin2('Snow Gum', {
  name: 'Scribblegums', nouns: ['scribble', 'gum', 'snow', 'script', 'trail'],
  about: 'A crooked, many-stemmed mountain gum with smooth bark streaked cream, olive and red and written over with the meandering tracks of moth larvae, as snow gums stand above the snow line. Further gone, the scribbles stand out from the bark and glow, sparks run along them, and the fluffy flowers turn to lit puffs.',
  genes: { dots: [0.6, 1], signal: [0.2, 0.6], train: [2, 5], breath: [0, 0.3] },
  morph: r => ({ sp: { lean: r.range(0, 0.08) } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('scribble'), mains = [...T.leaders, ...T.limbs.filter(l => l.depth === 1 && !l.kind && !l.leader && l.nodes[0].r > H * 0.012)]
    for (const l of mains) for (let i = 0, n = ctx.count(l.leader || l === T.trunk ? 3 + 6 * A : 1 + 2 * A); i < n; i++) scribble(ctx, m, l, A, { t0: r.range(0.05, 0.7), span: r.range(0.1, 0.25), a0: r.range(0, TAU), rng: r })
    const cream = blend(hex('#efe6c8'), ctx.pal.tip, 0.4 * A)
    for (const s of some(T.sprays, ctx.count(15 + 15 * A))) { const e = mad(s.at.p, s.step, 0.6), R = H * r.range(0.006, 0.009) * (1 + 0.6 * A); on(m, s.at, norm(s.step), () => { stalk(ctx, m, s.at.p, e, H * 0.0012, R * 0.3); burst({ ...ctx, rng: r }, m, e, R, { n: ctx.count(12 + Math.round(10 * A)), w: R * 0.05, ink: t => cream, tipInk: cream, glow: 0.15 + 0.6 * A, sway: 0.3, phase: r.next() }) }) }
  },
})

kin2('Sugar Maple', {
  name: 'Syrupwoods', nouns: ['syrup', 'amber', 'sap', 'blaze', 'maple'],
  about: 'A dense, oval crown of five-lobed leaves that blaze orange in autumn on a shaggy trunk full of sweet sap, as sugar maples fill a northern wood. Further gone, the sap shows: amber vessels run down the trunk from every limb, clear amber drops hang from the boughs with lit beads inside, and the whole tree throbs slowly as the sap rises.',
  genes: { throb: [0.2, 0.6], run: [0.5, 1], signal: [-0.5, -0.2], tempo: [0.3, 0.6] },
  morph: r => ({ sp: { clump: r.chance(0.25) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('sap'), mains = T.limbs.filter(l => l.depth === 1 && !l.kind && l.from?.limb === T.trunk)
    for (const l of some(mains, ctx.count(4 + 8 * A))) { const q = pt(T.trunk, l.from.t), x = perp(q.dir), z = cross(q.dir, x); sap(ctx, m, T.trunk, l.from.t, A, { a0: Math.atan2(dot(l.dir, z), dot(l.dir, x)), rng: r }) }
    for (const l of some(mains, ctx.count(8 + 16 * A))) { const q = pt(l, r.range(0.2, 0.75)); if (q.p[1] < H * 0.25) continue; drip(ctx, m, q, H * r.range(0.008, 0.013) * (1 + 0.5 * A), A, { phase: r.next() }) }
  },
})

kin2('Sweetgum', {
  name: 'Lanternburrs', nouns: ['burr', 'lantern', 'star', 'gum', 'spike'],
  about: 'A pyramid of glossy star-shaped leaves on twigs edged with corky wings, hung all winter with spiky seed balls on long stalks, as the sweetgum grows in a southern swamp. Turned alien, every seed ball is a lantern lit through its many beaked holes, the corky wings glow along their edges, and the lanterns wink on and off as they swing.',
  genes: { spark: [0.4, 0.8], breath: [0.1, 0.4], tempo: [0.2, 0.5] },
  morph: r => ({ sp: { clump: r.chance(0.2) ? 'twin' : undefined } }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H } = k; k.earth()
    const r = rng.fork('burrs'), brown = blend(hex('#6a4a2a'), ctx.pal.discAt(0.4), 0.15 + 0.6 * A), list = [...T.hangs.filter(h => !h.aerial), ...T.sprays.filter((s, i) => i % 5 === 0)].filter(s => s.at.p[1] > H * 0.25)
    for (const s of some(list, ctx.count(16 + 20 * A))) { const R = H * r.range(0.01, 0.014) * (1 + 0.5 * A), seed = r.range(0, 50); hang(ctx, m, s.at, H * r.range(0.025, 0.045), (e, d) => { orb(ctx, m, mad(e, d, R), R, { ink: v => brown.map(x => x * (0.7 + 0.35 * v)), bumps: 1, pits: 0.4 + 0.6 * A, glow: 0.1 + 0.5 * A, seed, grain: 4 }); return R * 2 }, { phase: r.next() }) }
    const cork = blend(hex('#6b5440'), ctx.pal.stemAt(0.6), 0.3 * A)
    for (const l of some(T.limbs.filter(l => l.depth === 2 && !l.kind), ctx.count(10 + 20 * A))) corkwings(ctx, m, l, A, { a0: r.range(0, TAU), ink: cork })
  },
})

kin2('Traveller’s Tree', {
  name: 'Watercompasses', nouns: ['compass', 'fan', 'well', 'traveller', 'paddle'],
  about: 'One great fan of paddle leaves held flat in a single plane on a palm-like trunk, rain kept in the cups of the leaf stalks and bright blue seeds in its boat-shaped bracts, as the traveller\'s tree grows in Madagascar. Further gone, the cups turn clear and hold lit water, the seeds glow blue, a clump of young fans rises round it, and the fan opens and closes as a ring of light goes round.',
  genes: { wave: [0.5, 1], breath: [0.1, 0.4], ring: [0.3, 0.8], tempo: [0.15, 0.35], leafAlien: [0, 3.99] }, // the engine places beads and prisms flat on its curled paddles, so they float
  morph: r => ({ clones: r.chance(0.5) ? r.int(1, 3) : 0, yaw: r.range(0, TAU) }),
  build(ctx, m, k) {
    const { T, A, sp, rng, H, look } = k; k.earth()
    const r = rng.fork('wells')
    for (const l of T.limbs.filter(l => l.kind === 'petiole')) { const q = pt(l, 0.06); cup(ctx, m, q, q.dir, q.r * 2.4, A, { phase: r.next() }) }
    const top = pt(T.trunk, 0.95)
    for (let i = 0, n = r.int(2, 4); i < n; i++) { const g = r.range(0, TAU); bract(ctx, m, top, norm([Math.cos(g), 1.3, Math.sin(g)]), H * r.range(0.05, 0.08), A, { phase: r.next(), seeds: r.int(5, 8) }) }
    for (let i = 0; i < look.clones; i++) { const a = look.yaw + i * 2.2, d = H * r.range(0.18, 0.3); clone(ctx, m, sp, A, { height: H * r.range(0.35, 0.65), off: [Math.cos(a) * d, 0, Math.sin(a) * d], key: 'young' + i, budget: 0.5 }) }
  },
})
