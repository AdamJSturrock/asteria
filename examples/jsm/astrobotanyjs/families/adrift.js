// Families adrift: plants that let go of the ground. They float in air or water, roll, glide, spin, or travel as swarms.
import { defineFamily } from './registry.js'
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField, smax } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { arm, ARMS } from '../parts/arms.js'
import { crown, crownOptions } from '../parts/crown.js'
import { ball, blob, embryo, sphere } from '../parts/swell.js'
import { ride } from '../parts/ride.js'

const FLOAT = { hover: [0.5, 1], roam: [0.15, 0.6], roll: [0, 0] }
const tangent = (d, rng) => { const r = rng.dir(); return norm(sub(r, mul(d, dot(r, d)))) }

defineFamily({
  id: 'tumbler', poster: 303, name: 'Tumblers', habitat: 'adrift', echo: 'tumbleweeds', about: 'A cage of springs round a lit heart. It breaks from its root when the seed is ripe and rolls until it finds water.',
  height: [0.4, 3.2], skins: { plain: 3, banded: 2, spotted: 1 }, nouns: ['tumbler', 'roller', 'wheel', 'vagrant', 'burr'], headSize: 0.2,
  genes: { arms: [9, 22, 14, 'Ribs', 'shape'], tiers: [1, 2], curl: [0.4, 1.5], girth: [0.012, 0.026, 0.018, 'Rib width', 'shape'], core: [0.14, 0.34, 0.24, 'Heart size', 'shape'], coverDensity: [0.3, 1.2], roll: [0.35, 1], roam: [0.2, 0.8], breath: [0.2, 0.8], throb: [0, 0.6] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, R = H / 2, c = [0, R, 0], kind = ctx.once('kind', r => r.pick(['twig', 'hoops', 'spiral', 'burr'])), w = H * g.girth, n = Math.round(g.arms), heart = ctx.once('heart', r => r.pick(['clear', 'crown', 'burrs', 'clear']))
    ctx.body = { c, r: R * 0.97 }; m.at()
    // The cage and its heart move as one: every point swings more the further it is from the heart, in a rhythm that changes
    // smoothly round the ball, so ribs that cross, buds and the heart never slide over each other.
    const rhythm = p => clamp(0.5 + 0.4 * ((p[0] - c[0]) * 0.6 + (p[1] - c[1]) * 0.5 + (p[2] - c[2]) * 0.45) / R, 0.03, 0.97)
    ride(m, p => [H * 0.02, clamp(dist(p, c) / R), rhythm(p), c, 0, rhythm(p)], () => {
    const rib = (pts, r0, r1, ph, cap = 'round') => { m.root(c, [0, 1, 0]); m.held = true; tube(m, pts, { sides: ctx.sides(8), cap, radius: t => mix(r0, r1, t) * (1 + 0.1 * Math.sin(t * 50)), paint: (t, a, p) => { const k = clamp(dist(p, c) / R); m.bind(0, ph).flex(H * 0.02, k, ph).skin(0.3, 0.5).ink(ctx.mark(pal.stemAt(k), p, k), 0.5 + 0.5 * k).glow(pal.glow, k ** 3 * 0.5 * ctx.lit) } }); m.held = false }
    // A bud grows from a neck as thick as the rib under it, so it is dressed onto the rib rather than stuck through it. None
    // grow on the underside, pointing into the ground it rolls on.
    const bud = (p, d, ph, rr) => { if (p[1] < R * 0.3 && d[1] < -0.4) return; m.root(c, [0, 1, 0]); m.held = true; m.bind(0, ph).flex(H * 0.02, 1, ph); const k = R * rng.range(0.03, 0.055); turned(m, p, d, k, [[rr / k, -0.15], ...PROFILES[ctx.once('bud', r => r.pick(['ball', 'club', 'drop', 'crystal']))]], { sides: ctx.sides(7), paint: v => m.skin(0.7, 0.8).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, v * 0.85 * ctx.lit) }); m.held = false }
    const shell = p => mad(c, norm(sub(p, c)), R * 0.97), r = R * g.core, deep = r * { clear: 0.8, burrs: 0.65, crown: 0.35 }[heart], sr = ctx.fork('spokes').rng
    // Ribs start inside the heart, and spokes hold it wherever the ribs do not reach it.
    const spoke = (p, ph) => { const d = norm(sub(p, c)); rib(curve([mad(c, d, deep), add(mad(c, d, R * 0.6), mul(tangent(d, sr), R * 0.12)), p], 12), w * 0.5, w * 0.7, ph) }
    if (kind === 'twig' || kind === 'burr') sphere(n, (d0, i) => {
      const d = norm(add(d0, mul(rng.dir(), 0.2))), go = (p, e, L, r, level) => { const N = ctx.k(12, 6), pts = [p], t = tangent(e, rng); let q = p, v = e; for (let j = 1; j <= N; j++) { v = norm(add(v, mul(t, (kind === 'burr' ? 0.02 : 0.11) * g.curl * (j / N) * 2))); q = mad(q, v, L / N); if (dist(q, c) > R * 0.97) { q = shell(q); const o = norm(sub(q, c)); v = norm(sub(v, mul(o, Math.max(0, dot(v, o))))) } pts.push(q) } rib(pts, r, r * 0.35, i / n, 'point'); if (level < g.tiers) for (let k = 0; k < 2 + (kind === 'twig'); k++) { const j = Math.round(N * rng.range(0.35, 0.8)), o = norm(sub(pts[j], c)); go(pts[j], norm(add(mul(o, 0.6), tangent(o, rng))), L * 0.62, r * 0.6, level + 1) } if (kind === 'burr') { const h = norm(add(v, mul(t, 1.6))); rib([q, ...[mad(q, v, R * 0.05), mad(mad(q, v, R * 0.04), h, R * 0.07)].map(shell)], r * 0.4, r * 0.1, i / n, 'point') } bud(pts[N], v, i / n, r * 0.35) }
      go(mad(c, d, deep), d, R * (1.05 - g.core * 0.6) + r * 0.8 - deep, w, 0)
    })
    else if (kind === 'hoops') for (let i = 0; i < Math.round(n * 0.55) + 2; i++) { const k = norm(add(rng.dir(), [0, 0.2, 0])), x = perp(k), y = cross(k, x), wv = rng.int(2, 6), am = rng.range(0.02, 0.16), N = ctx.k(64, 26), pts = Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU; return shell(add(c, add(mul(x, Math.cos(a)), add(mul(y, Math.sin(a)), mul(k, am * Math.sin(a * wv)))))) }); rib(pts, w, w, i * 0.13, 'none'); for (let q = 0; q < 2; q++) { const p = pts[Math.round(N * (q + rng.next()) / 2)], d = norm(sub(p, c)); rib(curve([mad(c, d, deep), add(mad(c, d, R * 0.6), mul(tangent(d, rng), R * 0.12)), p], 12), w * 0.5, w * 0.7, i * 0.13); bud(p, d, i * 0.13, w) } }
    else for (let s = 0; s < Math.max(3, Math.round(n / 3)); s++) { const N = ctx.k(90, 34), tw = rng.range(1.6, 3.2), a0 = s / Math.max(3, Math.round(n / 3)) * TAU, pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N, b = t * Math.PI, a = a0 + t * tw * TAU * 0.6; return add(c, mul([Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)], R * 0.97)) }); rib(pts, w * 1.2, w * 1.2, s * 0.2); for (let j = 4; j < N; j += Math.max(2, Math.round(N / 14))) bud(pts[j], norm(sub(pts[j], c)), s * 0.2, w * 1.2); for (let q = 0; q < 2; q++) spoke(pts[Math.round(N * sr.range(0.25, 0.75))], s * 0.2) }
    if (kind === 'spiral') for (const k of [1, -1]) { m.root(c, [0, 1, 0]); m.held = true; turned(m, add(c, [0, k * R * 0.97 - w * 1.7, 0]), [0, 1, 0], w * 1.7, PROFILES.ball, { sides: ctx.sides(10), paint: v => m.skin(0.4, 0.6).ink(pal.stemAt(0.9)).glow(pal.glow, 0.3 * ctx.lit) }); m.held = false } // the springs gather in a knot at each pole
    if (heart === 'clear') { embryo(ctx, m, c, r * 0.85, rng.next(), 0.3, { hold: mad(c, [0, 1, 0], -r), axis: [0, 1, 0] }); ball(ctx, m, c, r, [0, 1, 0], { clear: true, glow: 0.5, tone: 0.6 }) } else if (heart === 'crown') { ball(ctx, m, c, r * 0.45, [0, 1, 0], { glow: 0.8, tone: 0.3 }); sphere(5, d => { m.at().bind(0, 0.2); crown({ ...ctx, rng }, m, frame(mad(c, d, r * 0.4), d), r * 0.8, ctx.once('crown', q => crownOptions(q, g, { tendrils: 5, tendrilLength: 1.6, clear: false, inner: 0, rimSize: 0.07 }))) }) } else { ball(ctx, m, c, r * 0.8, [0, 1, 0], { glow: 0.7 }); sphere(ctx.count(60), d => { m.at(); turned(m, mad(c, d, r * 0.75), d, r * 0.05, PROFILES.club, { sides: 6, paint: v => m.flex(r * 0.05, v, d[0]).skin(0.6, 0.7).ink(pal.nubAt(v)).glow(pal.glow2, v * 0.8 * ctx.lit) }) }) }
    })
    m.at()
  },
})

defineFamily({
  id: 'skybell', poster: 303, name: 'Skybells', habitat: 'adrift', echo: 'nothing: a flower that became a jellyfish', about: 'A clear bell that swims through the air by squeezing. Its roots let go long ago and now hang below it, tasting the wind.',
  height: [2, 18], skins: { plain: 4, spotted: 2, marbled: 1 }, nouns: ['bell', 'medusa', 'lantern', 'veil', 'cloud'],
  genes: { depth: [0.45, 1.25, 0.8, 'Bell depth', 'shape'], ribs: [6, 22, 12, 'Ribs', 'shape'], scallop: [0, 1, 0.4, 'Scallops', 'shape'], tendrils: [12, 40], tendrilLength: [0.9, 2.6], veils: [3, 9, 5, 'Veils', 'shape'], garden: [0, 1, 0.5, 'Garden on top', 'shape'], ...FLOAT, beat: [0.6, 1], tempo: [0.2, 0.45], ring: [0.2, 1], shy: [0.1, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, len = 0.74, R = H * 0.19 / Math.max(0.75, g.depth * 0.8), top = H, D = R * g.depth * 1.25, rib = Math.round(g.ribs), kind = ctx.once('kind', r => r.pick(['single', 'double', 'single', 'lobed'])), thin = rng.range(0, 99), lobes = rng.int(3, 5)
    ctx.body = { c: [0, top - D, 0], r: R * 1.4 }
    const prof = (v, s = 1) => [Math.sin(v * 1.72) ** 0.85 * (1 + 0.16 * smooth(0.75, 1, v)) * R * s, -(1 - Math.cos(v * 1.5)) * D * s], apex = [0, top, 0]
    const bell = (s, y, glass, tone) => surface(m.at().root(apex, [0, 1, 0]), ctx.k(Math.max(60, rib * 4), 26), ctx.k(26, 10), (u, v) => { const a = u * TAU, [r, h] = prof(v, s), k = 1 + (kind === 'lobed' ? 0.2 * Math.cos(a * lobes) * smooth(0.1, 0.9, v) : 0) + 0.03 * Math.abs(Math.cos(a * rib / 2)) ** 4, sc = g.scallop * 0.16 * R * s * smooth(0.8, 1, v) * Math.abs(Math.sin(a * rib / 2)); return [Math.cos(a) * r * k, y + h - sc, Math.sin(a) * r * k] }, { loop: true, glass, thin: !glass, paint: (u, v, p) => { const a = u * TAU, q = Math.abs(Math.cos(a * rib / 2)) ** 18, net = smooth(0.62, 0.95, v) * Math.abs(Math.sin(a * rib * 1.5 + v * 26)) ** 12; m.held = true; m.bind(0, 0.1).flex(0, 0, u).skin(0.92 - q * 0.4, 0.95, 0.35).ink(ctx.mark(pal.discAt(clamp(tone + v * 0.5)), p, 0.5)).glow(pal.glow, clamp(q * 0.55 + net * 0.4 + smooth(0.96, 1, v) * 0.8) * ctx.lit) } })
    // Inside first: four horseshoes of light and a stalk.
    m.at().root(apex, [0, 1, 0]); m.held = true; const lam = rng.int(3, 6)
    // Each horseshoe hangs from the stalk on a lit radial canal.
    for (let i = 0; i < lam; i++) { const a = i / lam * TAU, o = [Math.cos(a) * R * 0.42, top - D * 0.42, Math.sin(a) * R * 0.42], x = [Math.cos(a), 0, Math.sin(a)], z = [-x[2], 0, x[0]]; tube(m, Array.from({ length: 22 }, (_, j) => { const t = (j / 21 - 0.5) * 4.6; return add(o, add(mul(x, -Math.cos(t) * R * 0.16), add(mul(z, Math.sin(t) * R * 0.2), [0, Math.cos(t) * R * 0.05, 0]))) }), { sides: ctx.sides(8), radius: t => R * 0.035 * (1 + 0.25 * Math.sin(t * 46)), paint: t => m.bind(0, 0.1).flex(0, 0.3, i / lam).skin(0.6, 0.7).ink(pal.throat).glow(pal.glow2, 0.8 * ctx.lit) })
      tube(m, [[0, top - D * 0.42 + R * 0.05, 0], mad([0, top - D * 0.42 + R * 0.06, 0], x, R * 0.15), mad([0, top - D * 0.42 + R * 0.05, 0], x, R * 0.27)], { sides: ctx.sides(6), cap: 'none', radius: t => R * mix(0.03, 0.022, t), paint: t => m.bind(0, 0.1).flex(0, mix(0.13, 0.3, t), i / lam).skin(0.6, 0.7).ink(pal.throat).glow(pal.glow2, 0.6 * ctx.lit) }) }
    // The stalk hangs from the apex, closed there, and flares to follow the underside of the bell before it narrows.
    const under = y => { const v = Math.acos(clamp(1 - (top - y) / D, -1, 1)) / 1.5; return prof(Math.min(1, v))[0] }, drop = [0, 0.005, 0.015, 0.035, 0.07, 0.13, 0.25, 0.45, 0.7, 0.95]
    tube(m, drop.map(q => [0, top - D * q, 0]), { sides: ctx.sides(12), radius: t => Math.min(under(top - D * 0.95 * t) * 0.9, R * (0.2 - 0.12 * Math.sin(t * 3)) * (1 + 0.1 * Math.sin(t * 30))), paint: t => m.bind(0, 0.1).flex(0, t * 0.3, 0).skin(0.7, 0.7).ink(pal.discAt(0.2 + t * 0.5)).glow(pal.glow, 0.45 * ctx.lit) })
    const down = [0, -1, 0], L = H * len, kinds = ctx.once('arms', r => [r.pick(['ribbon', 'ribbon', 'feather', 'coil']), r.pick(['thread', 'bead', 'thread', 'fork']), r.pick(['bead', 'club', 'feather'])])
    for (let i = 0; i < g.veils; i++) { const a = i / g.veils * TAU + 0.3, p = [Math.cos(a) * R * 0.14, top - D * 0.9, Math.sin(a) * R * 0.14]; m.root(apex, [0, 1, 0]).bind(0, 0.1); arm(ctx, m, p, norm([Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4]), L * rng.range(0.6, 1) * Math.min(1, g.tendrilLength * 0.6), R * 0.035, { kind: kinds[0], phase: i / g.veils, hold: true, wob: 0.3 }) }
    const n = Math.round(g.tendrils); for (let i = 0; i < n; i++) { const a = i / n * TAU, [r, h] = prof(1), k = (kind === 'lobed' ? 1 + 0.2 * Math.cos(a * lobes) : 1) + 0.03 * Math.abs(Math.cos(a * rib / 2)) ** 4, p = [Math.cos(a) * r * k, top + h - g.scallop * 0.16 * R * Math.abs(Math.sin(a * rib / 2)), Math.sin(a) * r * k], big = i % 4 === 0; m.root(apex, [0, 1, 0]).bind(0, 0.1); arm(ctx, m, p, norm([Math.cos(a) * 0.9, -0.5, Math.sin(a) * 0.9]), Math.min(L * 1.02, L * rng.range(0.45, 0.8) * g.tendrilLength * (big ? 0.75 : 0.5)), R * (big ? 0.02 : 0.011), { kind: kinds[big ? 2 : 1], phase: i / n, pull: 3.4, hold: true }) }
    // A double bell's upper bell rests on the lower one.
    if (kind === 'double') { bell(0.52, top + D * 0.34, true, 0.15); bell(1, top, true, 0.3) } else bell(1, top, true, 0.3)
    m.held = false
    if (g.garden > 0.35) { const s = 0.1, k = Math.round(g.garden * 9); for (let i = 0; i < k; i++) { const q = Math.sqrt((i + 0.4) / k) * 0.5, a = i * GOLDEN, [r, h] = prof(q), p = [Math.cos(a) * r, top + h + (kind === 'double' ? D * 0.02 : 0), Math.sin(a) * r], d = norm([Math.cos(a) * q, 1, Math.sin(a) * q]); m.at().bind(0, 0.1); if (kind === 'double') break; const from = m.n; crown({ ...ctx, rng }, m, frame(p, d), R * s * rng.range(0.7, 1.5) * (1.3 - q), ctx.once('crown', o => crownOptions(o, g, { tendrils: 6, tendrilLength: 1.5, rimSize: 0.07, inner: 0, clear: false, ribs: 18 }))); for (let j = from; j < m.n; j++) { m.skinA[j * 4 + 3] *= 0.15; m.rootA.set([0, 1, 0], j * 7 + 3) } } } // they ride the bell and beat along its axis, not trail behind it
    m.at()
  },
})

defineFamily({
  id: 'allways', poster: 302, name: 'Allways', habitat: 'adrift', echo: 'radiolarians and sea urchins', water: true, about: 'No top, no bottom. A lit heart hangs in the middle of the water and reaches out in every direction at once.',
  height: [0.4, 7], skins: { plain: 3, banded: 2, mottled: 1 }, nouns: ['star', 'burst', 'sun', 'compass', 'nova'],
  genes: { arms: [14, 60, 32, 'Arms', 'shape'], core: [0.14, 0.32, 0.22, 'Heart size', 'shape'], long: [0.15, 0.6, 0.35, 'Long arms', 'shape'], wander: [0.1, 0.5], ...FLOAT, spin: [0.02, 0.2], wave: [0.5, 1], ring: [0.3, 1], breath: [0, 0.6], beat: [0, 0.5], throb: [0, 0.8], restless: [0.3, 1.6] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, R = H / 2, c = [0, R, 0], r = R * g.core, kind = ctx.once('shell', q => q.pick(['lattice', 'clear', 'spiky', 'crowns'])), K = ctx.once('arms', q => [q.pick(ARMS), q.pick(['thread', 'club', 'bead', 'fork'])]), w = R * rng.range(0.011, 0.02); ctx.body = { c, r: R }; m.at()
    // The heart is rigid and does not beat (it throbs and breathes like a trunk), so arms rooted in it, which do beat, never slide
    // over it as it drifts.
    const heart = m.n, seeds = []; ride(m, () => [0, 0.02, 0.2, c, 0, 0.2], () => {
      if (kind === 'clear') { embryo(ctx, m, c, r * 0.8, rng.next(), 0.4, { hold: mad(c, [0, 1, 0], -r), axis: [0, 1, 0] }); ball(ctx, m, c, r, [0, 1, 0], { clear: true, tone: 0.55, glow: 0.6, dent: 0 }) }
      else if (kind === 'lattice') { sphere(46, d => seeds.push(norm(add(d, mul(rng.dir(), 0.12))))); const th = r * 0.09; ball(ctx, m, c, r * 0.5, [0, 1, 0], { glow: 1, tone: 0.2, dent: 0 }); m.at(); sphere(ctx.count(10) + 4, d => tube(m, [mad(c, d, r * 0.4), mad(c, d, r * 0.8), mad(c, d, r * 1.18)], { sides: 5, cap: 'point', radius: t => r * mix(0.05, 0.025, t), paint: t => m.skin(0.6, 0.9, 0.4).ink(pal.nubAt(0.3 + t * 0.6)).glow(pal.glow2, (0.3 + t * 0.5) * ctx.lit) })); implicit(m, { min: c.map(v => v - r * 1.15), max: c.map(v => v + r * 1.15), cell: r / (ctx.detail > 0.5 ? 20 : 11), near: () => (x, y, z) => { const d = [x - c[0], y - c[1], z - c[2]], l = Math.hypot(...d) || 1, e = Math.abs(l - r) - th; if (e > r * 0.2) return e; let a = 9, b = 9; for (const s of seeds) { const q = Math.hypot(s[0] - d[0] / l, s[1] - d[1] / l, s[2] - d[2] / l); if (q < a) { b = a; a = q } else if (q < b) b = q } return smax(e, ((b - a) * 0.5 - 0.06) * r, th * 1.4) }, write: (x, y, z, nx, ny, nz) => { const o = norm(sub([x, y, z], c)), k = dot(o, [nx, ny, nz]); m.root(c, [0, 1, 0]).bind(0, 0.2).flex(0).skin(0.4, 0.6).ink(pal.backAt(clamp(0.45 + k * 0.4)), 0.65 + 0.35 * k).glow(pal.glow, (1 - smooth(-0.6, 0.4, k)) * 0.6 * ctx.lit) } }) }
      else { ball(ctx, m, c, r, [0, 1, 0], { tone: 0.35, glow: 0.5, dent: 0 }); m.at(); if (kind === 'spiky') sphere(ctx.count(150), d => turned(m, mad(c, d, r * 0.94), d, r * 0.06, PROFILES.crystal, { sides: 6, paint: v => m.bind(0, 0.2).flex(r * 0.02, v, Math.atan2(d[2], d[0]) / TAU).skin(0.6, 0.9, 0.4).ink(pal.nubAt(v)).glow(pal.glow2, v * 0.6 * ctx.lit) })); }
    }); for (let j = heart; j < m.n; j++) m.rootA[j * 7 + 6] = 0
    // Crowns keep their own pivots, but hardly trail, so their cups do not drag through the heart.
    if (kind === 'crowns') sphere(9, d => { m.at().bind(0, 0.2); const from = m.n; crown({ ...ctx, rng }, m, frame(mad(c, d, r * 0.75), d), r * 0.7, ctx.once('crown', q => crownOptions(q, g, { tendrils: 6, tendrilLength: 2, inner: 0, clear: false, rimSize: 0.06, ribs: 22 }))); for (let j = from; j < m.n; j++) m.skinA[j * 4 + 3] *= 0.3 })
    // Arms root in the heart; on a lattice each is moved off its hole onto the nearest bar.
    const bar = d => { for (let k = 0; k < 8; k++) { let a = 9, b = 9, s = d; for (const q of seeds) { const e = dist(q, d); if (e < a) { b = a; a = e; s = q } else if (e < b) b = e } if ((b - a) * 0.5 < 0.03) break; d = norm(add(d, mul(sub(d, s), 0.5))) } return d }
    const n = Math.round(g.arms); sphere(n, (d0, i) => { const e = norm(add(d0, mul(rng.dir(), 0.14))), d = kind === 'lattice' ? bar(e) : e, far = rng.chance(g.long), L = (R - r) * (far ? rng.range(0.85, 1.1) : rng.range(0.35, 0.6)); m.at().bind(0, 0.2); arm(ctx, m, mad(c, d, r * 0.96), d, L, w * (far ? 1.2 : 0.9), { kind: K[far ? 0 : 1], phase: Math.atan2(d[2], d[0]) / TAU + d[1] * 0.2, goal: norm(add(d, mul(rng.dir(), 0.5))), pull: 0.8, wob: g.wander * 0.7 }) }); m.at()
  },
})

defineFamily({
  id: 'skerry', poster: 303, name: 'Skerries', habitat: 'adrift', echo: 'nothing: a meadow that let go', about: 'A spongy island held up by gas-filled bladders, a garden on its back and a forest of lit roots beneath, looking for somewhere to land.',
  height: [3, 26], skins: { mottled: 3, plain: 2, marbled: 1 }, nouns: ['skerry', 'isle', 'holm', 'ark', 'raft'],
  genes: { arms: [5, 14, 9, 'Plants on top', 'shape'], spread: [0.3, 1], lift: [3, 10, 6, 'Bladders', 'shape'], tendrils: [12, 34], tendrilLength: [0.6, 1.2], holes: [0.2, 0.9], ...FLOAT, roam: [0.05, 0.25], hover: [0.25, 0.6], beat: [0, 0.4], run: [0.5, 1], dots: [0.2, 1], breath: [0, 0.4] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, R = H * mix(0.24, 0.36, g.spread), mid = H * 0.66, o = rng.range(0, 99), parts = [{ p: [0, mid, 0], r: R, s: [1, 0.34, 0.9] }]; ctx.body = { c: [0, mid, 0], r: R }
    for (let i = 0; i < 4; i++) { const a = i * GOLDEN + rng.next(), q = rng.range(0.45, 0.8) * R; parts.push({ p: [Math.cos(a) * q, mid + R * rng.range(-0.12, 0.14), Math.sin(a) * q], r: R * rng.range(0.3, 0.5), s: [1, rng.range(0.4, 0.75), 1] }) }
    const pore = g.holes, body = blob(parts, 0.5, (d, x, y, z) => { const under = smooth(mid + R * 0.12, mid - R * 0.1, y); return d + R * 0.07 * fbm(x / R * 2.4 + o, y / R * 2.4, z / R * 2.4, 3) + under * pore * R * 0.16 * smooth(0.02, 0.5, noise(x / R * 6 + o, y / R * 6, z / R * 6)) })
    implicit(m.at(), { ...body, cell: R / (ctx.detail > 0.6 ? 26 : 13), write(x, y, z, nx, ny) { const n = fbm(x / R * 3 + o, y / R * 3, z / R * 3, 3), up = smooth(-0.1, 0.6, ny), c = pal.stemAt(clamp(0.25 + n * 0.5 + (y - mid) / R)), top = pal.discAt(clamp(0.55 + n * 0.7)); m.root([0, mid, 0], [0, 1, 0], false).bind(0, 0.2).flex(0).skin(0.45, 0.45).ink(ctx.mark(c.map((v, i) => mix(v, top[i], up)), [x, y, z], 0.4), 0.45 + 0.55 * smooth(-1, 0.2, ny)).glow(pal.glow, (1 - up) * smooth(0.05, 0.4, -n) * 0.4 * ctx.lit) } })
    const topAt = (a, q) => body.pull([Math.cos(a) * q * R * 0.8, mid + R * 0.6, Math.sin(a) * q * R * 0.75]), botAt = (a, q) => body.pull([Math.cos(a) * q * R * 0.85, mid - R * 0.6, Math.sin(a) * q * R * 0.8]), opt = ctx.once('crown', r => crownOptions(r, g, { rimSize: 0.05, tendrils: 9, tendrilLength: 1.5 }))
    for (let i = 0; i < g.arms; i++) { const a = i * GOLDEN, q = Math.sqrt((i + 0.3) / g.arms), s = topAt(a, q), L = R * mix(0.95, 0.3, q) * rng.range(0.6, 1.2), d = norm(add([Math.cos(a) * q * 0.7, 1, Math.sin(a) * q * 0.7], mul(rng.dir(), 0.15))), pts = curve([mad(s.p, s.n, -R * 0.03), mad(s.p, d, L * 0.5), add(mad(s.p, d, L), mul(tangent(d, rng), L * 0.16))], ctx.k(14, 6)), e = norm(sub(pts[pts.length - 1], pts[pts.length - 2])); m.at().root(s.p, [0, 1, 0]); m.held = true; tube(m, pts, { sides: ctx.sides(9), radius: t => L * 0.06 * (1.3 - t * 0.7 + 0.8 * Math.exp(-t * 12)), paint: (t, b, p) => m.bind(0, 0.2).flex(L * 0.05, t, i * 0.17).skin(0.3, 0.5).ink(ctx.mark(pal.stemAt(0.3 + t * 0.7), p, t)).glow() }); m.held = false; m.bind(0, 0.2); crown({ ...ctx, rng }, m, frame(pts[pts.length - 1], e), R * mix(0.26, 0.12, q) * rng.range(0.8, 1.2), opt) }
    for (let i = 0, n = ctx.count(90); i < n; i++) { const s = topAt(rng.range(0, TAU), Math.sqrt(rng.next())); if (s.n[1] < 0.2) continue; m.at(); const k = R * 0.012 * rng.range(0.6, 1.5); turned(m, s.p, norm(add(s.n, mul(rng.dir(), 0.3))), k, PROFILES[rng.pick(['club', 'spine', 'nub'])], { sides: 5, paint: v => m.bind(0, 0.2).flex(k, v, i * 0.1).skin(0.6, 0.5).ink(pal.nubAt(v)).glow(pal.glow2, v * 0.6 * ctx.lit) }) }
    // Gas bladders hang only where the pull reached the porous underside, with their lit beads set into the skin round the root.
    for (let i = 0; i < g.lift; i++) { const a = i * GOLDEN + 0.7, s = botAt(a, rng.range(0.55, 1)), r = R * rng.range(0.14, 0.3); if (Math.abs(body.f(...s.p)) > R * 0.02) continue; m.at().bind(0, 0.2); for (let k = 0; k < 4; k++) turned(m, mad(s.p, norm(sub(rng.dir(), mul(s.n, 1.2))), r * 0.3), rng.dir(), r * 0.09, PROFILES.ball, { sides: 7, paint: () => m.flex(0).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }); ball(ctx, m, mad(s.p, s.n, r * 0.45), r, s.n, { clear: true, tone: 0.5, glow: 0.4, seed: i, dent: 0.06, from: s.p }) }
    const n = Math.round(g.tendrils), kinds = ctx.once('arms', r => [r.pick(['fork', 'feather', 'fork']), r.pick(['thread', 'bead', 'coil'])]); for (let i = 0; i < n; i++) { const a = i * GOLDEN, q = Math.sqrt((i + 0.5) / n) * 0.9, s = botAt(a, q); m.at().bind(0, 0.2); arm(ctx, m, s.p, norm(add(s.n, [0, -0.6, 0])), Math.min(s.p[1] * 0.96, H * 0.6 * g.tendrilLength * mix(1, 0.45, q) * rng.range(0.6, 1.1)), R * mix(0.03, 0.012, q), { kind: kinds[i % 3 ? 1 : 0], phase: a / TAU, sway: 0.16, wob: 0.26, ink: t => pal.stemAt(0.25 + t * 0.75) }) } m.at()
  },
})

defineFamily({
  id: 'kite', poster: 302, name: 'Kites', habitat: 'adrift', echo: 'gliding seeds of the Java cucumber', about: 'One leaf, spread like a manta and beating slowly. It never lands; it sows its seed from the tail.',
  height: [1.2, 10], skins: { plain: 2, spotted: 3, banded: 2, marbled: 1 }, nouns: ['kite', 'ray', 'glider', 'sail', 'wing'],
  genes: { span: [1.1, 2.4, 1.6, 'Wing span', 'shape'], ribs: [5, 14, 9, 'Ribs', 'shape'], sweepback: [0, 1, 0.5, 'Swept back', 'shape'], tendrils: [3, 11], tendrilLength: [0.8, 2.2], ...FLOAT, roam: [0.4, 1], wave: [0.8, 1], signal: [0.25, 0.5], ring: [0.2, 0.8], veins: [0.5, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, L = H * 0.55, W = L * g.span, y0 = H * 0.72, rib = Math.round(g.ribs), kind = ctx.once('kind', r => r.pick(['manta', 'moth', 'leaf', 'crescent'])), c = [0, y0, 0]; ctx.body = { c, r: W * 0.6 }; m.at().root(c, [0, 1, 0]); m.held = true
    const chord = x => kind === 'moth' ? (0.55 + 0.45 * Math.abs(Math.cos(x * 2.4))) * (1 - x ** 6) : kind === 'crescent' ? 0.42 * (1 - x ** 3) + 0.03 : kind === 'leaf' ? Math.sqrt(1 - x * x) * (1 - 0.1 * Math.cos(x * 14)) : (1 - x) ** 0.75 * 0.95 + 0.05 * (1 - x)
    const point = (u, v) => { const s = u < 0.5 ? -1 : 1, x = Math.abs(u - 0.5) * 2, k = chord(x), z = (v - 0.5) * L * k + x ** 1.6 * L * 0.55 * g.sweepback * (kind === 'crescent' ? 1.6 : 1), lift = Math.sin(x * 1.7) * W * 0.1 - (v - 0.4) ** 2 * L * k * 0.5, ruff = Math.sin(x * rib * TAU * 0.5) * L * 0.022 * smooth(0.3, 1, v); return [s * x * W, y0 + lift + ruff, z] }
    for (const dy of [0]) surface(m, ctx.k(96, 30), ctx.k(26, 10), point, { thin: true, paint: (u, v, p) => { const x = Math.abs(u - 0.5) * 2, r = Math.abs(Math.cos(x * rib * Math.PI)) ** 16, edge = Math.max(smooth(0.9, 1, v), smooth(0.94, 1, x)), eye = kind === 'moth' || kind === 'manta' ? smooth(0.16, 0.1, Math.hypot(x - 0.5, (v - 0.5) * 0.7)) : 0; m.bind(0, 0.2).flex(W * 0.24, x, v * 0.3 + x * 0.22).skin(0.95, 0.6, 0.15).ink(ctx.mark(pal.discAt(clamp(0.18 + x * 0.5 + v * 0.3)).map((q, i) => mix(q, pal.throat[i], eye * 0.8)), p, x), 1).glow(eye > 0.4 ? pal.glow2 : pal.glow, clamp(r * 0.4 + edge * 0.75 + eye * 0.5) * ctx.lit) } })
    const body = curve([[0, y0 + L * 0.01, -L * 0.5], [0, y0 + L * 0.05, -L * 0.2], [0, y0 + L * 0.03, L * 0.2], [0, y0, L * 0.56]], ctx.k(26, 10)); tube(m, body, { sides: ctx.sides(14), flat: 0.8, radius: t => L * 0.075 * Math.sin(Math.PI * (0.08 + t * 0.9)) ** 0.8 * (1 + 0.07 * Math.sin(t * 48)), paint: (t, a, p) => m.bind(0, 0.2).flex(0).skin(0.5, 0.6).ink(ctx.mark(pal.backAt(0.2 + t * 0.7), p, t)).glow(pal.glow, Math.max(0, Math.sin(a * 1)) ** 8 * 0.5 * ctx.lit) })
    // Lit beads hang from the underside of the body, which thins towards the tail.
    for (let i = 0; i < 9; i++) { const t = i / 8, j = Math.round(t * (body.length - 1) * 0.86 + 1), p = body[j], u = j / (body.length - 1), under = Math.min(L * 0.05, L * 0.075 * Math.sin(Math.PI * (0.08 + u * 0.9)) ** 0.8 * 0.55); m.flex(0); turned(m, add(p, [0, -under, 0]), [0, -1, 0], L * 0.02 * (1.3 - t * 0.6), PROFILES.ball, { sides: 9, paint: () => m.skin(0.8, 0.9).flex(0, 0, t).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) }
    m.held = false; const tail = body[body.length - 1], K = ctx.once('arms', r => [r.pick(['ribbon', 'feather', 'bead']), r.pick(['thread', 'club', 'coil'])]), n = Math.round(g.tendrils)
    // Tail arms share the body's axis, so those that leave the tail together beat together; arms off the wing's edge carry on the
    // wing's own swing and axis where they root, so the two move and trail alike as the kite drifts.
    for (let i = 0; i < n; i++) { const s = n > 1 ? i / (n - 1) * 2 - 1 : 0, x0 = i % 2 ? Math.abs(s) * 0.44 : 0, p = i % 2 ? point(0.5 + s * 0.22, 1) : tail, from = m.n; m.at().bind(0, 0.2).anchor(p, i % 2 ? [0, 1, 0] : [0, 0, 1]); arm(ctx, m, p, norm([s * 0.5, -0.1, 1]), L * 0.7 * g.tendrilLength * rng.range(0.7, 1.15), L * 0.014, { kind: K[i % 2], phase: i / n, goal: norm([s * 0.2, -0.45, 1]), pull: 1.2, wob: 0.22, hold: true }); for (let j = from; j < m.n; j++) { const a = m.skinA[j * 4 + 3], k = i % 2 ? smooth(0, 0.3, a) : 1; m.skinA[j * 4 + 3] = x0 + (1 - x0) * a; m.bindA[j * 4 + 2] = mix(W * 0.24, m.bindA[j * 4 + 2], k); m.bindA[j * 4 + 3] = mix(0.3 + x0 * 0.22, m.bindA[j * 4 + 3], k) } }
    for (const s of [-1, 1]) { m.at().bind(0, 0.2); arm(ctx, m, [s * L * 0.04, y0, -L * 0.48], norm([s * 0.6, 0.15, -1]), L * 0.5, L * 0.011, { kind: 'club', phase: 0.3 * s, goal: norm([s * 0.5, 0.6, -0.8]), pull: 1.6 }) } m.at()
  },
})

defineFamily({
  id: 'chainling', poster: 304, name: 'Chainlings', habitat: 'adrift', water: true, echo: 'nothing: siphonophores, grown not hatched', about: 'One plant or a hundred? Each link in the chain does one job: lift, light, feed, or sting. It can be longer than a whale.',
  height: [3, 30], skins: { plain: 1 }, nouns: ['chain', 'string', 'garland', 'rosary', 'line'],
  genes: { arms: [8, 22, 14, 'Links', 'shape'], curl: [0.2, 1.3], girth: [0.03, 0.06, 0.045, 'Link size', 'shape'], tendrils: [8, 28], tendrilLength: [0.5, 1.4], ...FLOAT, roam: [0.2, 0.7], beat: [0.5, 1], run: [0.6, 1], dots: [0, 0.8], train: [2, 6], signal: [0.3, 0.9] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, n = Math.round(g.arms), s = rng.range(0, 9), spiralR = H * 0.12 * g.curl, N = ctx.k(80, 30), line = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = s + t * 7 * g.curl, r = spiralR * smooth(0, 0.35, t) * (1 - t * 0.3); return [Math.cos(a) * r - Math.cos(s) * r * 0, H * 0.95 - t * H * 0.85, Math.sin(a) * r] }), fs = frames(line), at = t => fs[Math.round(clamp(t) * N)], amp = t => H * 0.22, u = H * g.girth; ctx.body = { c: [0, H * 0.55, 0], r: H * 0.3 }
    const set = t => m.bind(0, 0.2).flex(amp(t), t * 0.9, 0.3), unit = ctx.once('unit', r => r.pick(['bells', 'leaves', 'orbs', 'mixed'])), start = m.n
    m.at().root(line[0], [0, 1, 0]); m.held = true; tube(m, line, { sides: ctx.sides(8), cap: 'point', radius: t => u * 0.13 * (1.15 - t), paint: t => { set(t); m.skin(0.6, 0.7).ink(pal.threadAt(t * 0.8)).glow(pal.glow, 0.7 * ctx.lit) } })
    // Everything on the line shares its swing, so nothing comes loose.
    const ride = (p, t, fn) => { set(t); const real = m.flex.bind(m), A = amp(t); m.flex = () => { m.b[2] = A * m.k / m.k; m.s[3] = t * 0.9; m.b[3] = 0.3; return m }; fn(); m.flex = real }
    const glassBell = (p, d, r, t, tone) => { const rib = 8; ride(p, t, () => { m.at(frame(p, d), r); surface(m, ctx.k(30, 12), ctx.k(14, 7), (a, v) => { const b = a * TAU, q = Math.sin(v * 1.8) ** 0.8; return [Math.cos(b) * q, (1 - Math.cos(v * 1.7)) * 1.2, Math.sin(b) * q] }, { loop: true, glass: true, paint: (a, v) => { m.flex(); m.skin(0.92, 1, 0.4).ink(pal.discAt(tone)).glow(pal.glow, (Math.abs(Math.cos(a * TAU * rib / 2)) ** 16 * 0.5 + smooth(0.93, 1, v) * 0.7) * ctx.lit) } }) ; m.flex(); turned(m, [0, 0.25, 0], [0, 1, 0], 0.26, PROFILES.drop, { sides: ctx.sides(8), paint: () => { m.flex(); m.skin(0.7, 0.8).ink(pal.throat).glow(pal.glow2, 0.95 * ctx.lit) } }) }) }
    ride(line[0], 0, () => { const r = u * 1.5; embryoless(ctx, m, add(line[0], [0, r * 0.8, 0]), r) })
    for (let i = 0; i < n; i++) { const t = mix(0.04, 0.92, (i + 0.5) / n), f = at(t), k = u * mix(1.15, 0.45, t), what = unit === 'mixed' ? ['bells', 'orbs', 'leaves'][i % 3] : unit, pairs = t < 0.4 ? 2 : 1
      for (let q = 0; q < pairs; q++) { const a = i * GOLDEN + q * Math.PI, o = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))), p = mad(f.o, o, u * 0.12), d = norm(add(o, mul(f.y, -0.25)))
        if (what === 'bells') glassBell(p, d, k, t, 0.35 + t * 0.5)
        else if (what === 'orbs') ride(p, t, () => { m.at(); turned(m, p, d, k * 0.42, PROFILES.ball, { sides: ctx.sides(14), paint: v => { m.flex(); m.skin(0.8, 0.95, 0.3).ink(pal.discAt(0.4 + v * 0.5)).glow(i % 2 ? pal.glow : pal.glow2, (0.3 + v * 0.5) * ctx.lit) } }) })
        else ride(p, t, () => { m.at(frame(p, d, f.y), k * 1.5); surface(m, 8, 10, (x, v) => { const w = Math.sin(Math.PI * v) ** 0.7 * 0.36, e = (x - 0.5) * 2; return [e * w, v, -(e * e) * 0.14 + v * v * 0.35] }, { thin: true, paint: (x, v) => { m.flex(); const e = Math.abs(x - 0.5) * 2; m.skin(0.95, 0.6).ink(pal.leafAt(0.4 + v * 0.6)).glow(pal.glow, (smooth(0.85, 1, e) * 0.6 + (1 - smooth(0, 0.16, e)) * 0.6) * ctx.lit) } }) }) } }
    const K = ctx.once('arms', r => r.pick(['thread', 'bead', 'coil', 'fork'])), T = Math.round(g.tendrils); m.held = false
    for (let i = 0; i < T; i++) { const t = mix(0.3, 0.98, i / T), f = at(t), a = i * GOLDEN, o = norm(add(mul(f.x, Math.cos(a)), add(mul(f.z, Math.sin(a)), [0, -0.5, 0]))); tail(ctx, m, f.o, o, Math.min(f.o[1] * 0.9 + H * 0.05, H * 0.2 * g.tendrilLength * rng.range(0.6, 1.2)), u * 0.05, t * 0.9, amp(t), K) }
    // Everything hangs from the float at the head of the chain: one pivot, so links and tails never come away from the line.
    for (let i = start; i < m.n; i++) m.rootA.set([...line[0], 0, 1, 0, 1], i * 7)
    m.at()
  },
})
function embryoless(ctx, m, p, r) { // the float at the head of a chain: a gas bag with a lit crest
  const { pal } = ctx; m.at(frame(p, [0, 1, 0]), r)
  surface(m, ctx.k(34, 14), ctx.k(20, 9), (u, v) => { const a = u * TAU, b = v * Math.PI, q = Math.sin(b) * (0.75 + 0.12 * Math.cos(a * 6)); return [Math.cos(a) * q, -Math.cos(b) * 0.95, Math.sin(a) * q] }, { loop: true, glass: true, paint: (u, v) => { m.flex(); m.skin(0.9, 1, 0.5).ink(pal.discAt(0.3 + v * 0.6)).glow(pal.glow2, (smooth(0.8, 1, v) * 0.8 + Math.abs(Math.cos(u * TAU * 3)) ** 14 * 0.4) * ctx.lit) } }); m.at()
}
/** An arm on something that already swings: the swing carries on through it. */
function tail(ctx, m, p, d, L, w, t0, A, kind) {
  const { pal, rng } = ctx, N = ctx.k(16, 7), pts = [], q = rng.range(0, 6); for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, d, L / N); d = norm(add(steer(d, [0, -1, 0], 2 / N), [Math.cos(q + i * 0.6) * 0.1, 0, Math.sin(q + i * 0.6) * 0.1])) }
  m.at().root(pts[0], [0, -1, 0]); m.held = true; const set = t => m.bind(0, 0.2).flex(A, Math.min(1, t0 + t * (1 - t0) * 0.6 + t * 0.06), 0.3)
  tube(m, pts, { sides: 5, cap: 'point', radius: t => w * (1.2 - t * 0.9), paint: t => { set(t); m.skin(0.7, 0.6).ink(pal.threadAt(t)).glow(pal.glow, (0.2 + t * 0.3) * ctx.lit) } })
  const k = kind === 'bead' ? 6 : 1; for (let i = 0; i < k; i++) { const t = kind === 'bead' ? (i + 1) / k : 1, j = Math.round(t * N); set(t); turned(m, pts[j], [0, -1, 0], w * 2.1 * (1.2 - t * 0.4), PROFILES.ball, { sides: ctx.sides(7), paint: () => { set(t); m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) } }) } m.held = false
}

defineFamily({
  id: 'paraseed', poster: 303, name: 'Paraseeds', habitat: 'adrift', echo: 'dandelion clocks', about: 'A whole generation in the air at once. Each seed hangs from its own umbrella of hairs and blinks to the others so that none is lost.',
  height: [1.5, 9], skins: { plain: 1 }, nouns: ['seed', 'swarm', 'clock', 'wish', 'mote'],
  genes: { arms: [9, 34, 20, 'Seeds', 'shape'], spread: [0.3, 1], hairs: [14, 40, 26, 'Hairs', 'shape'], girth: [0.05, 0.12, 0.08, 'Seed size', 'shape'], ...FLOAT, roam: [0.3, 1], restless: [1, 2], spark: [0.5, 1], run: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, n = Math.round(g.arms), kind = ctx.once('kind', r => ({ top: r.pick(['hair', 'plume', 'sail']), cup: r.range(-0.2, 0.5), seed: r.pick(['drop', 'crystal', 'ball', 'club']) })), path = ctx.once('path', r => ({ a: r.range(0, 6), k: r.range(0.6, 1.8) })); ctx.body = { c: [0, H * 0.55, 0], r: H * 0.35 }
    // The whole generation holds together: each seed's tip is tied to the next by a fine lit thread with a drop of dew at its
    // lowest point, and the swarm takes one motion from where each point is, so the threads never tear while it pulses and searches.
    const c = ctx.body.c, tips = [], rhythm = p => clamp(0.5 + 0.42 * ((p[1] - c[1]) * 1.3 + (p[0] + p[2]) * 0.45) / H, 0.03, 0.97)
    ride(m, p => [H * 0.12, 1, rhythm(p), c, 0, rhythm(p)], () => {
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = path.a + t * 5 * path.k, W = H * mix(0.1, 0.42, g.spread) * (0.35 + t), p = [Math.cos(a) * W * 0.5 + rng.range(-1, 1) * W * 0.5, H * mix(0.12, 0.96, t), Math.sin(a) * W * 0.5 + rng.range(-1, 1) * W * 0.5], r = H * g.girth * mix(0.7, 1.15, rng.next()), up = norm(add([0, 1, 0], mul(rng.dir(), 0.3))), ph = rng.next(), f = frame(p, up), amp = H * 0.12 / r
        m.at(f, r).bind(0, ph); const set = () => m.flex(amp, 1, ph), stalk = 1.5; tips.push(mad(p, f.y, -r * (stalk + 0.08)))
        set(); tube(m, [[0, -stalk, 0], [0.03, -stalk * 0.5, 0.02], [0, 0, 0]], { sides: 5, cap: 'none', radius: () => 0.018, paint: s => { set(); m.skin(0.6, 0.5).ink(pal.threadAt(s)).glow(pal.glow, 0.25 * ctx.lit) } }); turned(m, [0, -stalk + 0.02, 0], [0, -1, 0], 0.14, PROFILES[kind.seed], { sides: ctx.sides(9), paint: v => { set(); m.skin(0.6, 0.8).ink(pal.nubAt(0.2 + v * 0.8)).glow(pal.glow2, 0.95 * ctx.lit) } })
        const h = ctx.count(g.hairs) + 6; if (kind.top === 'sail') surface(m, ctx.k(36, 16), ctx.k(9, 5), (u, v) => { const b = u * TAU, q = v * (1 + 0.1 * Math.cos(b * 8)); return [Math.cos(b) * q, kind.cup * q * q + 0.06 * Math.sin(b * 8) * v, Math.sin(b) * q] }, { loop: true, thin: true, paint: (u, v) => { set(); m.skin(1, 0.6).ink(pal.discAt(v)).glow(pal.glow, (Math.abs(Math.cos(u * TAU * 8)) ** 14 * 0.4 + smooth(0.9, 1, v) * 0.7) * ctx.lit) } })
        else for (let j = 0; j < h; j++) { const b = j / h * TAU * (kind.top === 'plume' ? 3 : 1), tier = kind.top === 'plume' ? (j % 3) * 0.22 : 0, d = norm([Math.cos(b), kind.cup + tier, Math.sin(b)]); turned(m, [0, tier * 0.5, 0], d, 0.012, [[1, 0], [0.7, 45], [0.4, 78], [0, 84]], { sides: 3, paint: v => { set(); m.skin(0.8, 0.4).ink(pal.threadAt(0.3 + v * 0.7)).glow(pal.glow, v * 0.5 * ctx.lit) } }); if (j % 2) for (const s of [-0.5, 0.5]) turned(m, add([0, tier * 0.5, 0], mul(d, 0.8)), norm(add(d, [Math.cos(b + 1.57) * s, 0.2, Math.sin(b + 1.57) * s])), 0.009, [[1, 0], [0, 26]], { sides: 3, paint: v => { set(); m.ink(pal.tip).glow(pal.glow2, v * 0.6 * ctx.lit) } }) } }
      m.at()
      for (let i = 0; i + 1 < tips.length; i++) { const A = tips[i], B = tips[i + 1], sag = dist(A, B) * 0.18, w = H * 0.0016, at = s => add(add(A, mul(sub(B, A), s)), [0, -sag * 4 * s * (1 - s), 0])
        tube(m, Array.from({ length: 9 }, (_, j) => at(j / 8)), { sides: 4, cap: 'none', radius: () => w, paint: s => m.skin(0.6, 0.5).ink(pal.threadAt(0.4 + s * 0.3)).glow(pal.glow, 0.3 * ctx.lit) })
        turned(m, at(0.5), [0, -1, 0], w * 2.6, PROFILES.drop, { sides: 5, paint: () => m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) }
    })
    m.at()
  },
})

defineFamily({
  id: 'whirligig', poster: 301, name: 'Whirligigs', habitat: 'adrift', echo: 'maple and sycamore keys', about: 'Clear blades round a lit hub. It climbs on warm air, spinning, and hangs its pods over whatever looks fertile.',
  height: [0.8, 7], skins: { plain: 3, spotted: 1, banded: 2 }, nouns: ['rotor', 'key', 'whirl', 'spinner', 'vane'],
  genes: { arms: [3, 9, 5, 'Blades', 'shape'], tiers: [1, 3], pitch: [0.15, 0.6, 0.35, 'Pitch', 'shape'], taper: [0, 1, 0.5, 'Blade shape', 'shape'], tendrils: [3, 14], tendrilLength: [0.5, 1.4], ...FLOAT, spin: [0.3, 1], ring: [0.3, 1], run: [0, 0.6] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, R = H * 0.42, y0 = H * 0.7, n = Math.round(g.arms), tiers = Math.round(g.tiers), vein = rng.int(5, 11), c = [0, y0, 0]; ctx.body = { c, r: R }
    const rotor = m.n; for (let j = 0; j < tiers; j++) { const r = R * (1 - j * 0.26), y = y0 + j * R * 0.3, s = j % 2 ? -1 : 1; for (let i = 0; i < n; i++) { const a = (i + j * 0.5) / n * TAU, x = [Math.cos(a), 0, Math.sin(a)], z = [-Math.sin(a), 0, Math.cos(a)]; m.at().root([0, y, 0], [0, 1, 0]); m.held = true
      surface(m, ctx.k(12, 6), ctx.k(26, 10), (u, v) => { const w = r * 0.34 * (mix(Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.95)) ** 0.7, smooth(0, 0.8, v) * Math.sqrt(Math.max(0, 1 - v ** 8)), g.taper) * 0.92 + 0.07), q = (u - 0.35) * w, tw = g.pitch * s * (1.3 - v * 0.8), d = r * (0.06 + v * 0.94); return [x[0] * d + z[0] * (q * Math.cos(tw) + v * v * r * 0.2 * s), y + q * Math.sin(tw) + v * v * r * 0.22 - Math.sin(u * Math.PI) * w * 0.06, x[2] * d + z[2] * (q * Math.cos(tw) + v * v * r * 0.2 * s)] }, { glass: true, paint: (u, v, p) => { const lead = smooth(0.12, 0, u), k = Math.abs(Math.sin((v * vein + u * 3) * Math.PI)) ** 18; m.bind(0, 0.2).flex(r * 0.1, v, i / n).skin(0.9 - k * 0.5 - lead * 0.6, 0.9, 0.35).ink(ctx.mark(pal.discAt(clamp(0.25 + v * 0.7)), p, v)).glow(pal.glow, clamp(lead * 0.5 + k * 0.35 + smooth(0.94, 1, v) * 0.8) * ctx.lit) } }) ; m.held = false } }
    m.at().root(c, [0, 1, 0]); m.held = true; const hub = curve([[0, y0 + (tiers - 1) * R * 0.3 + R * 0.16, 0], [0, y0, 0], [0, y0 - R * 0.3, 0]], ctx.k(22, 9)); tube(m, hub, { sides: ctx.sides(14), radius: t => R * 0.085 * smooth(-0.02, 0.16, t) * (1 + 0.5 * Math.sin(t * Math.PI)) * (1 + 0.12 * Math.sin(t * 40)), paint: t => m.bind(0, 0.2).flex(0, 0, 0).skin(0.5, 0.7).ink(pal.backAt(0.2 + t * 0.7)).glow(pal.glow, 0.25 * ctx.lit) }); m.held = false
    // The pod is rigid on the hub, so arms rooted in it never slide over it as the rotor drifts; blades, hub and pod share one pivot.
    const pod = [0, y0 - R * 0.46, 0]; ride(m, () => [0, 0.02, 0.2, c, 0, 0.2], () => { embryo(ctx, m, pod, R * 0.17, rng.next(), 0.2, { hold: mad(pod, [0, 1, 0], R * 0.22), axis: [0, -1, 0] }); ball(ctx, m, pod, R * 0.22, [0, -1, 0], { clear: true, tone: 0.5, glow: 0.5, dent: -0.2 }) })
    for (let i = rotor; i < m.n; i++) if (m.rootA[i * 7 + 6]) m.rootA.set([...c, 0, 1, 0], i * 7)
    // Arms curl down close along the pod before they leave it, so they swing (and trail) little until they are clear of it.
    const T = Math.round(g.tendrils), K = ctx.once('arms', r => r.pick(['bead', 'thread', 'club', 'coil'])); for (let i = 0; i < T; i++) { const a = i / T * TAU, d = [Math.cos(a), -0.5, Math.sin(a)]; m.at().bind(0, 0.2); const from = m.n; arm(ctx, m, add(pod, mul(norm(d), R * 0.2)), norm(d), Math.min(pod[1] * 0.95, H * 0.36 * g.tendrilLength * rng.range(0.7, 1.1)), R * 0.014, { kind: K, phase: a / TAU, pull: 2 }); for (let k = from; k < m.n; k++) m.skinA[k * 4 + 3] **= 1.6 } m.at()
  },
})
