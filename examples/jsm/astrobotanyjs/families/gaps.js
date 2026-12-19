// Families of team gaps. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { bough, ride } from '../parts/ride.js'
import { arm } from '../parts/arms.js'
import { GLASS, GLASS_KINDS, glassOptions } from '../parts/gaps-glass.js'
import { veil, veilShape } from '../parts/gaps-veil.js'
import { beadString, brush, drape, gradient, nightBud, nightFlower, pad, PERCHES, rope } from '../parts/gaps-dry.js'
import { implicit } from '../core/implicit.js'
import { eyeLeaf, flatStalk, heart, mop, paddle, palmLeaf, reed, strap } from '../parts/gaps-tall.js'
import { along, bark, blade, bladder, bladeShape, CUP, deadLimb, strand, tilt, wood } from '../parts/gaps.js'

defineFamily({
  id: 'beardmoss', poster: 22, name: 'Beardmosses', habitat: 'sky', echo: 'Spanish moss and old man’s beard', about: 'A dead bough hung with curtains of fine curling strands. They comb the air for drifting spores, and every spore they catch goes on glowing.',
  height: [2.2, 7], skins: { mottled: 3, plain: 2 }, nouns: ['beard', 'curtain', 'shroud', 'fleece', 'veil'],
  genes: { spread: [0.36, 0.6], girth: [0.024, 0.042], arms: [0, 5, 2, 'Dead limbs', 'shape'], coverDensity: [0.7, 1.4], tendrilLength: [0.35, 0.9], curl: [0.3, 1.4], motes: [0.2, 1, 0.6, 'Caught spores', 'cover'], restless: [0.3, 1], wave: [0.2, 0.6], dots: [0.4, 1], run: [0.2, 0.6], signal: [0.12, 0.35], train: [2, 5], sharp: [0.5, 1], spark: [0, 0.4], breath: [0, 0], beat: [0, 0] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, o = rng.range(0, 99), host = ctx.once('host', r => r.weighted({ arch: 3, snag: 3, leaner: 2, hoop: 1.2 })), w0 = H * g.girth, hosts = []
    const kind = ctx.once('beard', r => r.weighted({ curl: 3, beard: 3, lace: 2, tassel: 2 })), limb = (q, d, L, r0, droop = 0.1) => hosts.push(deadLimb(ctx, m, q.p, d, L, r0, { bind: [q.f, 0.1], tone: 0.05 + q.f, droop }))
    if (host === 'arch') { // the stock bough, with limbs thrown sideways so the curtains have depth
      const B = bough(ctx, m, { span: g.spread, girth: g.girth }), br = t => w0 * (1.3 - t * 1.15) * (1 + 0.9 * Math.exp(-t * 22)), top = Array.from({ length: 48 }, (_, i) => { const t = mix(0.26, 0.98, i / 47); return { p: B.at(t), r: br(t), f: t * 0.35 } }); hosts.push(top)
      for (let i = 0; i < Math.round(g.arms); i++) { const q = top[Math.round(rng.range(0.1, 0.85) * 47)]; limb(q, norm([rng.range(-0.3, 0.7), rng.range(0.15, 0.6), i % 2 ? 1 : -1]), H * rng.range(0.2, 0.4), q.r * rng.range(0.45, 0.65)) }
    } else if (host === 'snag') { // a dead tree: broken trunk, limbs that rise and hang
      const lean = rng.range(-0.2, 0.2), top = H * rng.range(0.55, 0.8), z = rng.range(-1, 1) * H * 0.04, pts = curve([[0, 0, 0], [lean * H * 0.08, top * 0.35, z * 0.3], [lean * H * 0.22, top * 0.7, z], [lean * H * 0.3, top, z * 0.5]], ctx.k(28, 10)), R = t => w0 * 0.85 * (1 - t * 0.55) * (1 + 1.5 * Math.exp(-t * 12)) * (1 - 0.75 * smooth(0.9, 1, t))
      const trunk = wood(ctx, m, pts, R, t => t * top / H * 0.3), n = 3 + Math.round(g.arms * 0.8), a0 = rng.range(0, TAU)
      for (let i = 0; i < n; i++) { const t = mix(0.45, 0.97, (i + rng.next()) / n), q = trunk[Math.round(t * (trunk.length - 1))], a = a0 + i * GOLDEN * 1.3; limb(q, norm([Math.cos(a), rng.range(0.05, 0.55), Math.sin(a)]), H * rng.range(0.28, 0.48) * (1.15 - t * 0.4), q.r * rng.range(0.55, 0.75), rng.range(0.04, 0.11)) }
    } else if (host === 'leaner') { // a fallen trunk caught at a slant: the curtain is a long triangle
      const s = H * g.spread, z = () => rng.range(-1, 1) * H * 0.06, pts = curve([[-s, 0, 0], [-s * 0.45, H * 0.4, z()], [s * 0.1, H * 0.72, z()], [s * 0.6, H * 0.92, z()], [s * 0.95, H * 0.97, z()]], ctx.k(40, 14)), R = t => w0 * (1.4 - t * 1.1) * (1 + 0.8 * Math.exp(-t * 18))
      const trunk = wood(ctx, m, pts, R, t => t * 0.35); hosts.push(trunk.slice(Math.round(trunk.length * 0.18)))
      for (let i = 0; i < Math.round(g.arms * 0.7) + 1; i++) { const q = trunk[Math.round(rng.range(0.4, 0.9) * (trunk.length - 1))]; limb(q, norm([rng.range(0, 0.6), rng.range(0.2, 0.7), i % 2 ? 1 : -1]), H * rng.range(0.18, 0.34), q.r * 0.55) }
    } else { // a dead vine that rose and coiled on itself: the curtains hang in a ring, like a tent
      const R = H * mix(0.2, 0.34, g.spread), y = H * rng.range(0.78, 0.9), a0 = rng.range(0, TAU), turn = rng.range(1, 1.35) * TAU, c = [R * Math.cos(a0), 0, R * Math.sin(a0)], bend = rng.range(0.15, 0.4) * R, tilt = rng.range(0.04, 0.12) * H, P = [c, [c[0] * 1.1 + bend * Math.sin(a0), y * 0.45, c[2] * 1.1 - bend * Math.cos(a0)], [c[0] * 0.95, y * 0.9, c[2] * 0.95]]
      for (let k = 1; k <= 9; k++) { const a = a0 + k / 9 * turn, q = R * (1 - k * 0.055) * (1 + 0.12 * Math.sin(k * 1.7 + o)); P.push([Math.cos(a) * q, y + Math.sin(a - a0) * tilt + Math.sin(k * 1.3 + o) * H * 0.03 - k * H * 0.012, Math.sin(a) * q]) }
      const pts = curve(P, ctx.k(70, 24)), RR = t => w0 * (0.85 - t * 0.55) * (1 + 1.1 * Math.exp(-t * 20)), ring = wood(ctx, m, pts, RR, t => Math.min(1, t * 2.5) * 0.3); hosts.push(ring.slice(Math.round(ring.length * 0.24)))
      for (let i = 0; i < Math.round(g.arms * 0.5); i++) { const q = ring[Math.round(rng.range(0.35, 0.9) * (ring.length - 1))]; limb(q, norm([q.p[0], R * 0.6, q.p[2]]), H * rng.range(0.15, 0.28), q.r * 0.55) }
    }
    // Lichen cups along the tops of the wood, crowded where it is oldest.
    const wooden = along(hosts)
    for (let i = 0, n = ctx.count(Math.round(46 * g.coverDensity)); i < n; i++) { const s = rng.next(); if (noise(s * 9 + o, 1, 2) < -0.1) continue; const q = wooden.pick(s), d = norm(add([0, 1, 0], mul(rng.dir(), 0.45))), k = q.r * rng.range(0.18, 0.36); m.at().bind(q.f, 0.1); m.root(q.p, [0, 1, 0]); m.held = true; turned(m, mad(q.p, d, q.r * 0.8), d, k, CUP, { sides: ctx.sides(7), paint: v => m.flex(0).skin(0.45, 0.5).ink(pal.nubAt(0.15 + v * 0.85), 0.5 + 0.5 * v).glow(pal.glow2, smooth(0.75, 1, v) * (v > 0.95 ? 0.9 : 0.3) * ctx.lit) }); m.held = false }
    const line = wooden, period = H * mix(0.12, 0.26, rng.next()), dens = s => smooth(0.3, 0.72, 0.5 + 0.6 * noise(s * line.total / period + o, 0.5, 0.3)), Lmax = H * g.tendrilLength
    const tone = s => 0.5 + 0.5 * noise(s * line.total / (period * 2.5) + o, 3.3, 1), color = k => t => { const a = pal.threadAt(clamp(0.05 + t * 0.95)), b = pal.discAt(clamp(0.25 + t * 0.75)); return a.map((x, i) => mix(x, b[i], k * 0.75) * (0.55 + 0.45 * smooth(0, 0.35, t))) }
    const site = () => { for (let tries = 0; tries < 14; tries++) { const s = rng.next(); if (rng.next() < 0.03 + 0.97 * dens(s)) return s } return rng.next() }
    const hang = (s, spread) => { const q = line.pick(s), x = perp(q.dir), a = rng.range(-1, 1); return { q, p: add(q.p, add(mul([x[0], 0, x[2]], q.r * a * spread), [0, -q.r * (0.8 - 0.3 * a * a), 0])) } }
    if (kind === 'tassel') { // bunches that gather into one lit knot each, like chandelier drops
      const n = ctx.count(Math.round(26 * g.coverDensity)) + 4
      for (let i = 0; i < n; i++) {
        const s = site(), k = dens(s), L = Math.min(Lmax * (0.35 + 0.65 * k) * rng.range(0.6, 1.1), line.pick(s).p[1] - H * 0.04); if (L < H * 0.05) continue
        const c = hang(s, 0), end = add(c.p, [rng.range(-1, 1) * L * 0.08, -L, rng.range(-1, 1) * L * 0.08]), ph = s * line.total / (H * 0.6), col = color(tone(s)), strands = rng.int(5, 11)
        // The strands of a tassel share one rhythm, so they stay gathered in the knot, which hangs on their ends.
        for (let j = 0; j < strands; j++) { const e = hang(clamp(s + rng.range(-1, 1) * period * 0.25 / line.total), 1.2); m.at().bind(e.q.f, 0.1); rng.range(-0.02, 0.02); strand(ctx, m, e.p, L, H * 0.0024, { kind: 'plain', end: mad(end, rng.dir(), L * 0.03), phase: ph, sway: 0.28, curl: g.curl, color: col, motes: rng.chance(g.motes * 0.5) ? 1 : 0 }) }
        m.at().bind(c.q.f, 0.1); m.root(end, [0, -1, 0]); m.held = true; const R = L * rng.range(0.035, 0.06)
        for (let j = 0; j < 5; j++) { const d = j ? norm(add([0, -1, 0], mul(rng.dir(), 0.8))) : [0, -1, 0]; turned(m, mad(end, d, R * (j ? 0.6 : 0)), d, R * (j ? 0.45 : 0.7), PROFILES.drop, { sides: ctx.sides(8), paint: v => m.flex(L * 0.28, 1, ph).skin(0.85, 0.95, 0.3).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.4 + 0.55 * v) * ctx.lit) }) }
        m.held = false
      }
    } else {
      const n = ctx.count(Math.round(560 * g.coverDensity * (kind === 'lace' ? 0.6 : kind === 'beard' ? 0.75 : 1)))
      for (let i = 0; i < n; i++) {
        const s = site(), k = dens(s), { q, p } = hang(s, 1), L = Math.min(Lmax * (0.12 + 0.88 * k ** 1.4) * rng.range(0.6, 1.05), p[1] - H * 0.03); if (L < H * 0.03) continue
        m.at().bind(q.f, 0.1)
        strand(ctx, m, p, L, H * mix(0.0018, 0.003, rng.next()), { kind, phase: s * line.total / (H * 0.6) + rng.range(-0.025, 0.025), sway: 0.3, curl: g.curl, color: color(tone(s)), glow: 0.25, motes: rng.chance(g.motes * 0.3) ? rng.int(1, 3) : 0, fork: kind === 'lace' ? rng.int(1, 2) : 0, dir: norm([rng.range(-0.08, 0.08), -1, rng.range(-0.08, 0.08)]) })
      }
    }
    m.at()
  },
})

defineFamily({
  id: 'raftweed', poster: 25, name: 'Raftweeds', habitat: 'adrift', water: true, echo: 'sargassum', about: 'A raft of toothed blades held up by hundreds of gas floats. It rows itself with the arms beneath, and the floats breathe in turn so the raft never sinks.',
  height: [0.8, 6], skins: { plain: 3, mottled: 2, spotted: 1 }, nouns: ['raft', 'mat', 'drift', 'tangle', 'floe'],
  genes: { arms: [5, 9, 7, 'Main stems', 'shape'], spread: [0.3, 1], girth: [0.004, 0.008], coverDensity: [0.7, 1.3], tendrils: [8, 22], tendrilLength: [0.5, 1.2], hover: [0.5, 1], roam: [0.15, 0.5], roll: [0, 0], breath: [0.2, 0.7], beat: [0.25, 0.7], tempo: [0.15, 0.4], run: [0.3, 0.8], dots: [0, 0.6], restless: [0.4, 1.2], wave: [0.3, 0.8], signal: [0.15, 0.45] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ mat: 4, rope: 1, clump: 2, bouquet: 2 })), y0 = H * ({ bouquet: 0.56, clump: 0.66 }[kind] ?? 0.72), R = H * mix(0.3, 0.5, g.spread) * (kind === 'clump' ? 0.55 : 1), c = [0, y0, 0], o = rng.range(0, 99), keep = Math.max(0.12, ctx.detail)
    const leafO = ctx.once('leaf', bladeShape), leafL = H * ctx.once('leafSize', r => r.range(0.06, 0.12)), bl = ctx.once('bladder', r => ({ clear: r.chance(0.4), r: r.range(0.008, 0.014), per: r.int(1, 4), mucro: r.chance(0.6) })), dome = ctx.once('dome', r => r.range(0.08, 0.28)), A = H * 0.14, w0 = H * g.girth
    ctx.body = { c, r: R }
    const matAlong = p => 0.3 * clamp(dist(p, c) / R), phaseAt = p => Math.atan2(p[2], p[0]) / TAU * 0.5 + Math.hypot(p[0], p[2]) / R * 0.3, ripple = p => noise(p[0] / R * 3 + o, p[2] / R * 3, 0.5) * H * 0.06, under = [], from = m.n; let blades = 0, floats = 0
    const stem = (p, d, L, r, level, rise) => {
      const N = ctx.k(9, 5), pts = [p], dirs = [d]; let q = p, e = d
      for (let i = 1; i <= N; i++) {
        e = norm(add(e, mul(rng.dir(), 0.16))); if (rise) e = steer(e, [0, 1, 0], 0.12); q = mad(q, e, L / N)
        if (kind !== 'clump' && !rise) { q = [q[0], mix(q[1], y0 + (1 - clamp(Math.hypot(q[0], q[2]) / R) ** 2) * R * dome + ripple(q) - (i / N) ** 2 * L * 0.06, 0.6), q[2]]; e = norm([e[0], e[1] * 0.3, e[2]]) }
        pts.push(q); dirs.push(e)
      }
      m.root(p, d, false); m.held = true; tube(m, pts, { sides: ctx.sides(6), radius: s => r * (1 - s * 0.45) * (1 + 0.25 * Math.exp(-s * 10)), paint: s => m.skin(0.4, 0.65).ink(pal.stemAt(clamp(0.35 + level * 0.15 + s * 0.3)), 0.7).glow(pal.glow, ctx.veins * 0.4 * ctx.lit) }); m.held = false
      for (let j = 1; j <= N; j++) {
        const p = pts[j], e = dirs[j], up = kind === 'clump' ? norm(sub(p, c)) : rise ? norm([p[0] + 1e-3, 0, p[2]]) : [0, 1, 0], side = (j + level) % 2 ? 1 : -1, s = norm(rotate(e, up, side * rng.range(0.6, 1.1)))
        if (level === 0 && !rise && dist(p, c) < R * 0.6) under.push(p)
        if (j === N) { // fertile tips: warty little clubs
          if (rng.chance(0.6)) for (let k = 0; k < 3; k++) turned(m, p, norm(add(e, mul(rng.dir(), 0.7))), r * rng.range(0.9, 1.3), PROFILES.club, { sides: ctx.sides(5), section: (a, v) => 1 + 0.2 * Math.sin(a * 3 + v * 19), paint: v => m.skin(0.6, 0.6).ink(pal.nubAt(0.2 + v * 0.8)).glow(pal.glow2, v ** 2 * 0.8 * ctx.lit) })
          continue
        }
        if (level < 2 && j < N - 1 && rng.chance(level ? 0.2 : 0.4)) stem(p, s, L * rng.range(0.4, 0.62) * (1 - j / N * 0.4), r * 0.72, level + 1, false)
        else if (blades < ctx.count(640) && rng.chance(0.75 * keep * g.coverDensity)) { blades++; const y = norm(add(s, mul(up, rng.range(kind === 'clump' ? -0.1 : 0.25, 1)))), x = norm(cross(y, up)); blade(ctx, m, { o: p, y, x, z: cross(x, y) }, leafL * rng.range(0.7, 1.2) * (1 - level * 0.15), leafO, { tone: rng.range(-0.1, 0.12) }) }
        if (floats < ctx.count(420) && rng.chance(0.32 * keep * g.coverDensity)) for (let k = 0, n = rng.int(1, bl.per); k < n; k++, floats++) bladder(ctx, m, p, norm(add(mul(up, 0.7), mul(rng.dir(), 0.85))), H * bl.r * rng.range(0.7, 1.25), { clear: bl.clear && rng.chance(0.6), mucro: bl.mucro, tone: rng.range(0.3, 0.7) })
      }
    }
    m.at().bind(0, 0.2)
    ride(m, p => [A, matAlong(p), phaseAt(p)], () => {
      const n = Math.round(g.arms), a0 = rng.range(0, TAU)
      for (let i = 0; i < n; i++) {
        const a = kind === 'rope' ? (i % 2 ? 0 : Math.PI) + rng.range(-0.35, 0.35) : a0 + i / n * TAU + rng.range(-0.2, 0.2), d = kind === 'clump' ? norm(add(rng.dir(), [0, 0.3, 0])) : [Math.cos(a), 0, Math.sin(a)], L = R * (kind === 'rope' ? rng.range(1, 1.7) : kind === 'clump' ? rng.range(0.8, 1.1) : rng.range(0.75, 1.1))
        stem(mad(c, d, w0), d, L, w0, 0, false)
      }
      if (kind === 'bouquet') for (let i = 0, n = rng.int(3, 6); i < n; i++) { const a = i * GOLDEN + o; stem(c, norm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]), (H - y0) * rng.range(0.6, 0.95), w0 * 0.9, 1, true) }
    })
    // The holdfast it let go of: a claw of short roots under the middle.
    const hold = add(c, [0, -w0, 0]), hl = H * rng.range(0.07, 0.13)
    ride(m, p => [A, matAlong(hold) + 0.5 * clamp(dist(p, hold) / hl), phaseAt(hold)], () => { for (let i = 0, n = rng.int(6, 11); i < n; i++) { const a = i * GOLDEN + o, pts = []; let p = hold, d = norm([Math.cos(a), -0.6, Math.sin(a)]); for (let j = 0; j <= 8; j++) { pts.push(p); p = mad(p, d, hl / 8 * rng.range(0.7, 1.2)); d = norm(add(steer(d, [-Math.cos(a) * 0.6, -1, -Math.sin(a) * 0.6], 0.2), mul(rng.dir(), 0.15))) } m.root(hold, [0, -1, 0]); m.held = true; tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => w0 * 1.1 * (1 - t * 0.7) * (1 + 0.15 * Math.sin(t * 25)), paint: t => m.skin(0.3, 0.5).ink(pal.stemAt(0.08 + t * 0.25), 0.6).glow(pal.glow2, smooth(0.85, 1, t) * 0.7 * ctx.lit) }); m.held = false } })
    // Riding a swell: the raft tips, and the arms beneath still hang straight down from where their stems went.
    const tip = ctx.once('tip', r => r.range(0.12, 0.32) * r.sign()), axis = norm([Math.sin(o), 0, Math.cos(o)]); tilt(m, from, c, axis, tip); for (const [i, p] of under.entries()) under[i] = add(c, rotate(sub(p, c), axis, tip))
    // Arms beneath: they carry on the ripple of the mat point they hang from, then trail.
    const n = Math.round(g.tendrils), K = ctx.once('arms', r => [r.pick(['feather', 'fork', 'ribbon', 'bead']), r.pick(['thread', 'coil', 'club', 'bead'])])
    for (let i = 0; i < n && under.length; i++) {
      const p = add(under[Math.floor(rng.next() * under.length)], [0, -w0, 0]), big = i % 3 === 0, L = Math.min(y0 * 0.93, H * mix(0.3, 0.7, rng.next()) * g.tendrilLength * (big ? 1.2 : 0.8)), a0 = matAlong(p), ph = phaseAt(p)
      ride(m, q => [A * 1.4, a0 + (1 - a0) * clamp(dist(q, p) / L), ph], () => arm(ctx, m, p, norm([p[0] / R * 0.4, -1, p[2] / R * 0.4]), L, H * (big ? 0.007 : 0.0045), { kind: K[big ? 0 : 1], phase: ph, goal: norm([ctx.drift[0] * 0.25, -1, ctx.drift[2] * 0.25]), pull: 1.6, wob: 0.22 }))
    }
    m.at()
  },
})

defineFamily({
  id: 'planktide', poster: 11, name: 'Planktides', habitat: 'adrift', water: true, echo: 'plankton blooms', about: 'A cloud of glass seen far too close: discs, stars, chains and horns, each a living shell with a light inside. They drift apart and gather again, and wink to keep together.',
  height: [0.8, 5], skins: { plain: 1 }, nouns: ['bloom', 'cloud', 'shoal', 'swarm', 'drift'],
  genes: { arms: [20, 60, 36, 'Shells', 'shape'], spread: [0.4, 1], tipSize: [0.75, 1.35], hover: [0.6, 1], roam: [0.1, 0.4], roll: [0, 0], spin: [0, 0.06], beat: [0.15, 0.45], tempo: [0.1, 0.3], spark: [0.4, 1], run: [0, 0.3], ring: [0, 0.4], restless: [0.3, 1], dots: [0, 0], throb: [0, 0], breath: [0, 0], signal: [0.2, 0.6] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, c = [0, H * 0.55, 0], R = H * 0.4 * mix(0.75, 1.1, g.spread), o = rng.range(0, 99)
    ctx.body = { c, r: R }
    const cloud = ctx.once('cloud', r => r.weighted({ ball: 3, plume: 2, swirl: 2, drift: 2 })), dd = norm([Math.cos(o), 0.4, Math.sin(o)]), tiltK = norm([Math.cos(o + 1), 0, Math.sin(o + 1)])
    const kinds = ctx.once('mix', r => { const out = []; for (let n = r.int(2, 4); out.length < n;) { const k = r.pick(GLASS_KINDS); if (!out.includes(k)) out.push(k) } return Object.fromEntries(out.map((k, i) => [k, i ? 1 : 2.5])) })
    const place = () => {
      if (cloud === 'ball') return add(c, mul(norm(rng.dir()), R * rng.next() ** 0.5))
      if (cloud === 'plume') { const t = rng.next(), w = R * (0.3 + 0.55 * t); return [Math.sin(t * 3 + o) * R * 0.3 + rng.range(-1, 1) * w, H * (0.1 + 0.86 * t), Math.cos(t * 2 + o) * R * 0.2 + rng.range(-1, 1) * w] }
      if (cloud === 'swirl') { const arms = 3, t = rng.next() ** 0.8, a = rng.int(0, arms - 1) / arms * TAU + t * 4.2, q = R * (0.12 + 0.95 * t); return add(c, rotate([Math.cos(a) * q + rng.range(-1, 1) * R * 0.08, rng.range(-1, 1) * R * 0.14, Math.sin(a) * q + rng.range(-1, 1) * R * 0.08], tiltK, 0.55)) }
      const t = rng.next(); return add(add(c, mul(dd, (t - 0.5) * R * 2.3)), mul(rng.dir(), R * 0.28 * (0.3 + t)))
    }
    const forms = [], n = Math.round(g.arms), far = Math.round(n * mix(0.6, 1, clamp(ctx.detail * 1.4))) // far away the smallest shells are left out
    for (let i = 0; i < n; i++) {
      const s = H * 0.05 * g.tipSize * (i < 2 ? rng.range(2.3, 3) : i < 8 ? rng.range(1, 1.4) : rng.range(0.5, 0.9)) * Math.sqrt(36 / Math.max(20, n)); let p = null, z = s
      for (let k = 0; k < 60 && !p; k++) { z = s * (1 - k / 90); const q = place(); q[1] = Math.max(q[1], z * 1.8); if (forms.every(f => dist(f.p, q) > (f.s + z) * 1.3)) p = q }
      if (p) forms.push({ p, s: z, kind: rng.weighted(kinds) })
    }
    forms.length = Math.min(forms.length, far)
    // One colony: every shell keeps its own reach in the swell but all keep one rhythm, so the cloud stretches and gathers
    // without tearing the threads that tie it together.
    const beat = ctx.once('colony', r => r.next())
    for (const [i, f] of forms.entries()) { const ph = rng.next(), fr = frame(f.p, rng.dir(), rng.dir()); f.flex = rng.range(0.55, 1); m.at(fr, f.s).bind(f.flex, beat); GLASS[f.kind]({ ...ctx, rng: rng.fork('f' + i) }, m, ctx.once('o:' + f.kind, glassOptions), ph) }
    // Threads of living glass from heart to heart, the shortest that join them all, each a stem that eases from one shell's swell to the next.
    const inTree = forms.map((_, i) => i === 0), W = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, pal = ctx.pal
    for (let e = 1; e < forms.length; e++) {
      let best = 1e9, a = 0, b = 0
      for (let i = 0; i < forms.length; i++) if (inTree[i]) for (let j = 0; j < forms.length; j++) if (!inTree[j]) { const d = dist(forms[i].p, forms[j].p); if (d < best) { best = d; a = i; b = j } }
      inTree[b] = true
      const A = forms[a], B = forms[b], w = Math.min(A.s, B.s) * 0.06, bow = mul(norm(cross(sub(B.p, A.p), [0.3, 1, 0.2])), best * 0.08 * (e % 2 ? 1 : -1)), path = Array.from({ length: 11 }, (_, j) => { const t = j / 10; return add(add(A.p, mul(sub(B.p, A.p), t)), mul(bow, Math.sin(Math.PI * t))) })
      m.at(W).flex(0)
      tube(m, path, { sides: ctx.sides(4), cap: 'none', keepRoot: true, radius: t => w * (1 + 0.6 * Math.sin(Math.PI * t) ** 4), paint: t => m.root(path[Math.round(t * 10)], [0, 1, 0], false).bind(mix(A.flex, B.flex, t), beat).skin(0.8, 0.7, 0.3).ink(pal.threadAt(0.3 + 0.5 * Math.sin(Math.PI * t))).glow(pal.glow2, (0.15 + 0.35 * Math.sin(Math.PI * t) ** 8) * ctx.lit) })
    }
    m.at()
  },
})

defineFamily({
  id: 'veilcorals', poster: 16, name: 'Redveils', habitat: 'reef', water: true, echo: 'red seaweeds', about: 'Sheets so thin the light comes through them, deep in the middle and lit at every edge, rising in tongues like a fire under water. Light runs up the veins and round the margins as they ripple.',
  height: [0.4, 2.6], skins: { plain: 3, mottled: 1 }, nouns: ['veil', 'flame', 'frond', 'ribbon', 'tongue'],
  palettes: ['Ember reef', 'Blood moon', 'Bruised plum', 'Coral noon', 'Night orchid', 'Ultraviolet', 'Mango shade', 'Royal rot', 'Salt rose', 'Cobalt fire', 'Void bloom', 'Deep lagoon', 'Kelp forge', 'Copper dusk'],
  genes: { arms: [6, 16, 10, 'Blades', 'shape'], spread: [0.3, 1], tipSize: [0.75, 1.3], coverDensity: [0.5, 1.3], restless: [0.2, 0.7], wave: [0.3, 0.9], ring: [0.3, 0.9], run: [0.2, 0.6], veins: [0.5, 1], breath: [0, 0.3], beat: [0, 0], signal: [0.15, 0.45], sharp: [0.3, 0.8] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ tuft: 3, tree: 2, carpet: 2, tower: 2 })), o = ctx.once('veil', veilShape), kinds = ctx.once('kinds', r => { const a = r.weighted({ flame: 3, ribbon: 2, feather: 2, fan: 2 }); return [a, r.chance(0.4) ? r.pick(['flame', 'ribbon', 'feather', 'fan']) : a] }), seed = rng.range(0, 99)
    m.at().bind(0, 0)
    const holdfast = (p, r) => { m.root(p, [0, 1, 0], false); m.held = true; surface(m, ctx.k(20, 10), ctx.k(6, 4), (u, v) => { const a = u * TAU, k = r * (1.1 - v * 0.75) * (1 + 0.25 * fbm(Math.cos(a) * 2 + seed, v * 2, Math.sin(a) * 2, 2)); return [p[0] + Math.cos(a) * k, p[1] + Math.sin(v * Math.PI / 2) * r * 0.6 - r * 0.1, p[2] + Math.sin(a) * k] }, { loop: true, paint: (u, v) => m.flex(0).skin(0.3, 0.6).ink(pal.stemAt(0.05 + v * 0.3), 0.45 + 0.4 * v).glow() })
      surface(m, ctx.k(20, 10), 1, (u, v) => { const a = u * TAU, k = r * 1.1 * (1 + 0.25 * fbm(Math.cos(a) * 2 + seed, 0, Math.sin(a) * 2, 2)) * (1 - v); return [p[0] + Math.cos(a) * k, p[1] - r * 0.1, p[2] + Math.sin(a) * k] }, { loop: true, flip: true, paint: () => m.ink(pal.stemAt(0.05), 0.4) }); m.held = false } // closed underneath
    // A stipe carries on the swing and rhythm of what it grows from (a0, ph0) and ends in its own.
    const stipe = (p, d, L, r, A, ph, s1 = 0.12, a0 = 0, ph0 = ph) => { const pts = []; let q = p, e = d; for (let i = 0; i <= 8; i++) { pts.push(q); q = mad(q, e, L / 8); e = norm(add(steer(e, [0, 1, 0], 0.06), mul(rng.dir(), 0.06))) } m.root(p, [0, 1, 0], false); m.held = true; tube(m, pts, { sides: ctx.sides(7), radius: t => r * (1.3 - t * 0.5), paint: t => m.flex(A, mix(a0, s1, t), mix(ph0, ph, t)).skin(0.5, 0.6).ink(pal.stemAt(0.15 + t * 0.4), 0.6 + 0.4 * t).glow(pal.glow, t * 0.2 * ctx.lit) }); m.held = false; return { p: pts[8], d: e } }
    const size = (kind, L) => L * g.tipSize * { flame: 0.3, ribbon: 0.34, feather: 1, fan: 1 }[kind], kids = kind => kind === 'flame' || kind === 'ribbon' ? Math.round(rng.range(0.6, 3.6) * g.coverDensity) : 0
    const blade = (p, d, L, A, ph, i, t0 = 0.12, span = 0.88, ph0 = ph) => { const kind = kinds[i % 3 ? 0 : 1], l = kind === 'fan' ? L * 0.62 : kind === 'feather' ? L * 0.9 : L; return veil(ctx, m, p, d, l, size(kind, l), o, { kind, A, t0, span, ph, ph0, kids: kids(kind), tone: rng.range(-0.08, 0.08) }) }
    if (plan === 'tuft' || plan === 'carpet') {
      const feet = plan === 'tuft' ? [[0, 0, 0]] : Array.from({ length: rng.int(3, 6) }, (_, i) => { const a = i * GOLDEN + seed, q = H * 0.5 * g.spread * Math.sqrt((i + 0.5) / 5); return [Math.cos(a) * q, 0, Math.sin(a) * q] })
      for (const [k, f] of feet.entries()) { // fans are wide, so fewer of them
        const n = Math.round((plan === 'tuft' ? g.arms : rng.int(3, 6)) * (kinds[0] === 'fan' ? 0.55 : 1)), Lf = H * (plan === 'tuft' ? rng.range(0.75, 0.95) : rng.range(0.45, 0.9)); holdfast(f, H * 0.03)
        for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3) + k, ph = a / TAU, A = Lf * 0.4, s = stipe(add(f, [0, H * 0.01, 0]), norm([Math.cos(a) * g.spread * 0.7, 1, Math.sin(a) * g.spread * 0.7]), H * rng.range(0.03, 0.09), H * 0.006, A, ph); blade(s.p, s.d, Lf * rng.range(0.65, 1), A, ph, i + k) }
      }
    } else if (plan === 'tree') { // a stalk that forks, a veil at every fork's end
      holdfast([0, 0, 0], H * 0.035); const A = H * 0.35, trunk = stipe([0, H * 0.01, 0], norm([rng.range(-0.2, 0.2), 1, rng.range(-0.2, 0.2)]), H * rng.range(0.22, 0.38), H * 0.011, A, 0.1, 0.18), n = rng.int(2, 4), a0 = rng.range(0, TAU)
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, ph = a / TAU, b = stipe(trunk.p, norm([Math.cos(a), 0.9, Math.sin(a)]), H * rng.range(0.08, 0.16), H * 0.007, A, ph, 0.3, 0.18, 0.1), m2 = rng.int(2, 4); for (let j = 0; j < m2; j++) blade(b.p, norm(add(add(b.d, [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6]), mul(rng.dir(), 0.3))), H * rng.range(0.4, 0.58), A, ph + j * 0.03, i + j, 0.3, 0.7, ph) }
    } else { // a tower: each veil throws the next tier from its tip
      holdfast([0, 0, 0], H * 0.03); const A = H * 0.4, s = stipe([0, H * 0.01, 0], [0, 1, 0], H * 0.06, H * 0.008, A, 0.1); let tips = [{ ...s, L: H * 0.38, ph: 0.1 }], tier = 0
      while (tips.length && tier < 3) { const next = [], t0 = 0.12 + tier * 0.29; for (const [i, t] of tips.entries()) { const n = tier ? 2 : rng.int(2, 3); for (let j = 0; j < n; j++) { const a = (j / n + i * 0.37 + tier * 0.21) * TAU, ph = a / TAU, d = norm(add(t.d, mul([Math.cos(a), 0.15, Math.sin(a)], 0.55))), pts = blade(t.p, d, t.L * rng.range(0.85, 1.05), A, ph, i + j + tier, t0, 0.29, t.ph); if (pts && tier < 2) next.push({ p: pts[pts.length - 1], d: norm(sub(pts[pts.length - 1], pts[pts.length - 2])), L: t.L * 0.72, ph }) } } tips = next.slice(0, 4); tier++ }
    }
    m.at()
  },
})

defineFamily({
  id: 'beadweed', poster: 24, name: 'Beadweeds', habitat: 'dryland', echo: 'string-of-pearls succulents', about: 'Strings of fat beads that pour over a stone, or over a bowl woven from their own roots. Every bead has a clear window at its tip, and at dusk light drips down the strings through them.',
  height: [0.5, 2.2], skins: { plain: 3, mottled: 2, spotted: 1 }, nouns: ['pearl', 'rosary', 'string', 'cascade', 'necklace'],
  genes: { arms: [22, 60, 36, 'Strings', 'shape'], tipSize: [0.75, 1.3], tendrilLength: [0.6, 1.4], curl: [0.3, 1.2], blooms: [0, 6, 2, 'Flowers', 'tips'], run: [0.5, 1], dots: [0.3, 0.9], signal: [0.2, 0.5], train: [3, 7], sharp: [0.4, 0.9], breath: [0.1, 0.5], restless: [0.1, 0.4], beat: [0, 0.25], tempo: [0.15, 0.4] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, host = ctx.once('host', r => r.weighted({ stone: 3, bowl: 3, cairn: 2 })), o = rng.range(0, 99), S = PERCHES[host](H, rng, o), bead = ctx.once('bead', r => ({ kind: r.weighted({ pearl: 4, tear: 2, banana: 2, coin: 1 }), r: r.range(0.017, 0.026), window: r.range(0.74, 0.88) })), dull = ctx.once('dull', r => r.range(0.15, 0.4))
    // The host is cut a little below the ground, so its flat foot sits in the soil however coarse the grid that draws it.
    const cell = H / (ctx.detail > 0.6 ? 66 : 36)
    implicit(m.at(), { min: [S.min[0], -cell * 1.5, S.min[2]], max: S.max, cell, near: (x, y, z, R) => Math.abs(S.f(x, y, z)) < R * 1.6 ? (X, Y, Z) => Math.max(S.skin(X, Y, Z), -Y - cell * 0.6) : null, write(x, y, z, nx, ny) {
      const n = fbm(x / H * 8 + o, y / H * 8, z / H * 8, 3), p = [x, y, z]; m.root(p, [0, 1, 0], false).bind(0, 0).flex(0) // the host never moves
      if (S.woven) { const groove = smooth(-H * 0.004, H * 0.006, S.skin(x, y, z) - S.f(x, y, z)), c = bark(ctx, pal.stemAt(clamp(0.1 + y / H * 0.35 + n * 0.25)), [x, y, z], 0, 0, groove); m.skin(0.2, 0.25).ink(c.map(k => k * (0.6 + 0.5 * (n + 0.5))), (0.5 + 0.5 * smooth(-0.6, 0.6, ny)) * (1 - groove * 0.3)).glow(pal.glow, smooth(0.15, 0.4, -n) * 0.25 * ctx.lit) }
      else { const k = 0.11 + 0.12 * (n + 0.5) + 0.05 * ny, lichen = smooth(0.18, 0.3, fbm(x / H * 20 + o, y / H * 20, z / H * 20, 2)) * smooth(0, 0.6, ny); m.skin(0.02, 0.15).glow().ink([k * 1.04, k, k * 0.92].map((v, i) => mix(mix(v, pal.base[i] + k * 0.3, dull), pal.rim[i] * 0.6, lichen * 0.5)), 0.5 + 0.5 * smooth(-0.8, 0.6, ny)) }
    } })
    // Strings lie on their host, beads resting on its skin, not hovering a bead's width above it.
    const r = H * bead.r * g.tipSize, step = r * 2.05, gap = r * 0.6, c = S.crown[0], onto = q => { for (let i = 0; i < 5; i++) { const nn = gradient(S.f, q, r * 0.3); q = mad(q, nn, gap - S.f(...q)) } return q }
    const n = ctx.count(Math.round(g.arms * 0.7)) + Math.round(g.arms * 0.3), Rc = host === 'bowl' ? Math.hypot(S.max[0], 0) / 1.3 : H * 0.12, o2 = { ...bead, r }
    m.at().bind(0, 0)
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN + rng.range(-0.2, 0.2), q = host === 'bowl' ? rng.range(0.5, 0.85) : Math.sqrt((i + 0.5) / n), start = onto([c[0] + Math.cos(a) * q * Rc, S.top + gap * 2, c[2] + Math.sin(a) * q * Rc]), L = H * rng.range(0.45, 1.35) * g.tendrilLength
      beadString(ctx, m, drape(S.f, start, [Math.cos(a), 0, Math.sin(a)], L, step, gap, rng, { curl: g.curl }), o2, { phase: a / TAU, A: H * 0.14 })
    }
    // Young strings stand up in the crown before they are heavy enough to fall.
    for (let i = 0, k = ctx.count(14) + 3; i < k; i++) { const a = i * GOLDEN * 1.7 + o, q = Math.sqrt(rng.next()) * Rc * 0.6, base = onto([c[0] + Math.cos(a) * q, S.top + gap * 2, c[2] + Math.sin(a) * q]), out = [Math.cos(a), 0, Math.sin(a)], pts = []; for (let j = 0, nb = rng.int(3, 6); j < nb; j++) { const t = j / 5, p = add(base, add(mul(out, t * step * 2.4), [0, Math.sin(t * 2.2) * step * 2.2, 0])); pts.push({ p, n: norm(add([0, 1, 0], mul(out, 0.6))), free: 0 }) } beadString(ctx, m, pts, { ...o2, r: r * 0.8 }, { phase: a / TAU, A: 0 }) }
    for (let i = 0; i < Math.round(g.blooms); i++) { const a = i * GOLDEN * 2.3 + o, q = rng.range(0.2, 0.8) * Rc, p = onto([c[0] + Math.cos(a) * q, S.top + gap * 2, c[2] + Math.sin(a) * q]); brush(ctx, m, p, norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), H * rng.range(0.12, 0.24), H * 0.04, a / TAU) }
    m.at()
  },
})

defineFamily({
  id: 'spongecactus', poster: 26, name: 'Coilcacti', habitat: 'dryland', echo: 'night-blooming cacti', about: 'Flat jointed pads and ribbed ropes that coil over the sand like sleeping snakes. At dusk every areole lights, and once a year one enormous flower opens for a single night.',
  height: [0.6, 3.2], skins: { plain: 2, mottled: 2, spotted: 2 }, nouns: ['coil', 'paddle', 'nightbloom', 'queen', 'serpent'],
  genes: { arms: [5, 16, 10, 'Pads', 'shape'], spread: [0.3, 1], tendrils: [0, 5, 2, 'Ropes', 'shape'], girth: [0.016, 0.028], tipSize: [0.85, 1.3], buds: [0, 2, 1, 'Buds', 'tips'], spark: [0.4, 0.9], run: [0.1, 0.4], dots: [0, 0], breath: [0.2, 0.6], beat: [0.15, 0.4], tempo: [0.06, 0.18], restless: [0.1, 0.4], wave: [0, 0.4], shy: [0.3, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ pads: 3, ropes: 2.5, tower: 1.3, fan: 2 })), o = rng.range(0, 99), ratio = ctx.once('ratio', r => r.range(0.55, 0.8)), pads = [], budget = Math.round(g.arms), deep = plan === 'tower' ? 6 : plan === 'ropes' ? 1 : 4
    const make = (o2, y, x) => { y = norm(y); x = norm(sub(x, mul(y, dot(x, y)))); return { o: o2, y, x, z: cross(x, y) } }
    const grow = (f, l, depth, ph) => {
      if (pads.length >= budget) return
      const S = pad(ctx, m, f, l, l * ratio, l * 0.12, { bind: [clamp(f.o[1] / H) * 0.22, ph], rows: Math.max(4, Math.round(7 * ctx.fine)), tone: rng.range(-0.06, 0.06), spines: plan === 'fan' ? 4 : 3 }); pads.push({ S, f, l, ph, depth })
      if (depth >= deep) return
      const kids = plan === 'tower' ? 1 : rng.int(1, depth ? 3 : 2)
      for (let k = 0; k < kids; k++) {
        const s = kids === 1 ? rng.range(-0.35, 0.35) : (k / (kids - 1) * 2 - 1) * rng.range(0.55, 0.85), v = 0.72 + 0.22 * (1 - Math.abs(s)), p = add(add(f.o, mul(f.y, S.along(v))), mul(f.x, s * S.hw(v) * 0.85))
        const y = norm(add(add(f.y, mul(f.x, s * 1.3 * g.spread)), [0, plan === 'fan' ? 0 : 0.35, 0])), rot = plan === 'fan' ? 0 : plan === 'tower' ? Math.PI / 2 : rng.range(-1.3, 1.3)
        const c = make(p, y, f.x); grow({ ...c, x: rotate(c.x, c.y, rot), z: rotate(c.z, c.y, rot) }, l * rng.range(0.76, 0.94), depth + 1, ph + 0.13 * (k + 1))
      }
    }
    m.at()
    const l0 = H * { pads: 0.3, ropes: 0.22, tower: 0.21, fan: 0.32 }[plan], a0 = rng.range(0, TAU)
    const bases = plan === 'pads' ? rng.int(1, 2) : plan === 'ropes' ? rng.int(2, 3) : 1
    for (let i = 0; i < bases; i++) { const a = a0 + i * 2.3, lean = plan === 'ropes' ? 0.9 : plan === 'tower' ? 0.08 : 0.3 * (i ? 1 : 0.4), p = [Math.cos(a) * l0 * 0.15 * i, -l0 * 0.04, Math.sin(a) * l0 * 0.15 * i]; grow(make(p, [Math.cos(a) * lean, 1, Math.sin(a) * lean], [-Math.sin(a), 0, Math.cos(a)]), l0 * (i ? 0.85 : 1), 0, i * 0.3) }
    // Ropes: coil over the ground, climb the pads, or loop out and back. Where they lie they are still; where they arch they sway.
    const rr = H * g.girth, nr = plan === 'ropes' ? rng.int(3, 6) : Math.round(g.tendrils), topPad = pads.reduce((a, b) => (b.f.o[1] + b.l > a.f.o[1] + a.l ? b : a), pads[0]), ends = []
    for (let i = 0; i < nr; i++) {
      const a = a0 + i * GOLDEN + 0.5, N = ctx.k(70, 24), kind = plan === 'tower' && i === 0 ? 'helix' : plan === 'ropes' ? (i < 3 ? 'serpent' : 'coil') : rng.weighted({ coil: 2, loop: 2, serpent: 1 }), turns = rng.range(0.4, 1.1) * rng.sign(), R0 = l0 * 0.25, Rm = H * rng.range(0.2, 0.45) * g.spread + H * 0.1, hump = rng.range(0.08, 0.22) * H, rise = H * rng.range(0.5, 0.85) * (i ? 0.8 : 1), arches = rng.int(1, 3), pts = []
      for (let j = 0; j <= N; j++) {
        const t = j / N, y0 = rr * mix(0.25, 1, smooth(0, 0.08, t))
        if (kind === 'helix') { const top = topPad.f.o[1] + topPad.l * 0.8, b = a + t * turns * 3 * TAU; pts.push([Math.cos(b) * (l0 * ratio * 0.62 + rr * 2), y0 + t * top, Math.sin(b) * (l0 * ratio * 0.62 + rr * 2)]) }
        else if (kind === 'coil') { const b = a + t * turns * TAU, q = R0 + t * Rm; pts.push([Math.cos(b) * q, y0 + Math.max(0, Math.sin(t * arches * Math.PI)) ** 1.5 * hump + smooth(0.85, 1, t) * hump * 0.8, Math.sin(b) * q]) }
        else if (kind === 'serpent') { const b = a + t * turns * 2.2, q = R0 + Rm * 0.7 * Math.sin(Math.min(1, t * 1.6) * Math.PI) ** 0.7 * (1 - t * 0.5), up = smooth(0.18, 0.75, t); pts.push([Math.cos(b) * q, y0 + up * rise - smooth(0.8, 1, t) * rise * 0.12 + Math.sin(t * 9) * rr * 2 * up, Math.sin(b) * q]) }
        else { const q = R0 + t * Rm, b = a + t * turns * 0.6; pts.push([Math.cos(b) * q, y0 + Math.sin(Math.min(1, t * 1.2) * Math.PI) * H * 0.3 * (1 - t * 0.5) + smooth(0.9, 1, t) * hump, Math.sin(b) * q]) }
      }
      const line = curve(pts, N), free = t => { const p = line[Math.round(t * N)]; return clamp((p[1] - rr * 2) / (H * 0.25)) }
      rope(ctx, m, line, rr * rng.range(0.85, 1.15), { ribs: ctx.once('ribs', r => r.int(3, 6)), A: H * 0.06, phase: a / TAU, free, tone: rng.range(-0.05, 0.05) }); ends.push({ p: line[N], d: norm(sub(line[N], line[N - 3])), ph: a / TAU, kind })
    }
    // One enormous flower, from the highest pad or the end of a rope that lifted, and a bud or two still shut.
    const R = H * 0.19 * g.tipSize, rim = (P, s) => { const v = 0.93, p = add(add(P.f.o, mul(P.f.y, P.S.along(v))), mul(P.f.x, s * P.S.hw(v) * 0.6)); return { p, d: norm(add(add(P.f.y, [0, 0.8, 0]), mul(P.f.z, 0.45))) } }, rope0 = plan === 'ropes' && ends.filter(e => e.kind === 'serpent').sort((a, b) => b.p[1] - a.p[1])[0]
    const at = rope0 ? { p: rope0.p, d: norm(add(rope0.d, [0, 1.2, 0])) } : rim(topPad, rng.range(-0.3, 0.3))
    m.bind(clamp(at.p[1] / H) * 0.22, topPad.ph); nightFlower(ctx, m, at.p, at.d, R, 0.2)
    const others = pads.filter(p => p !== topPad).sort((a, b) => b.f.o[1] - a.f.o[1])
    for (let i = 0; i < Math.round(g.buds) && i < others.length; i++) { const q = rim(others[i], rng.range(-0.5, 0.5)); m.bind(clamp(q.p[1] / H) * 0.22, others[i].ph); nightBud(ctx, m, q.p, q.d, R * rng.range(0.5, 0.8), 0.3 + i * 0.2) }
    m.at()
  },
})

defineFamily({
  id: 'lanternreed', poster: 27, name: 'Lanternreeds', habitat: 'meadow', echo: 'cattails and papyrus', about: 'Tall reeds that sway together. Some carry a velvet club that glows like an ember from inside; others open a mop of fine rays that closes and opens again, like a jellyfish swimming in the air.',
  height: [1, 4.5], skins: { plain: 3, mottled: 1 }, nouns: ['reed', 'lantern', 'torch', 'mop', 'rush'],
  genes: { arms: [5, 16, 9, 'Stems', 'shape'], spread: [0.2, 1], girth: [0.005, 0.01], tipSize: [0.8, 1.3], coverDensity: [0.4, 1.3], tendrils: [50, 140, 90, 'Rays per mop', 'tips'], beat: [0.2, 0.6], tempo: [0.12, 0.35], wave: [0.3, 0.8], restless: [0.2, 0.7], run: [0.4, 0.9], signal: [0.2, 0.6], throb: [0, 0.35], spark: [0, 0.4], sharp: [0.3, 0.8], breath: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ cattail: 3, papyrus: 2, mixed: 3, bursting: 1.5 })), layout = ctx.once('layout', r => r.weighted({ clump: 3, line: 2, fan: 2 })), mopKind = ctx.once('mop', r => r.weighted({ umbrella: 3, fountain: 2, globe: 1 })), o = rng.range(0, 99), n = Math.round(g.arms), feet = [], a0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n
      if (layout === 'clump') { const a = i * GOLDEN + o, q = H * 0.12 * g.spread * Math.sqrt(s); feet.push({ p: [Math.cos(a) * q, 0, Math.sin(a) * q], d: norm([Math.cos(a) * Math.sqrt(s) * 0.25, 1, Math.sin(a) * Math.sqrt(s) * 0.25]), mid: 1 - Math.sqrt(s) }) }
      else if (layout === 'line') { const x = (s - 0.5) * H * 0.6 * g.spread, z = Math.sin(s * 5 + o) * H * 0.05; feet.push({ p: [Math.cos(a0) * x - Math.sin(a0) * z, 0, Math.sin(a0) * x + Math.cos(a0) * z], d: norm([rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)]), mid: 1 - Math.abs(s - 0.5) * 2 }) }
      else { const b = a0 + (s - 0.5) * 2.4 * g.spread + rng.range(-0.1, 0.1), lean = 0.15 + Math.abs(s - 0.5) * 0.9; feet.push({ p: [Math.cos(b) * H * 0.02, 0, Math.sin(b) * H * 0.02], d: norm([Math.cos(b) * lean, 1, Math.sin(b) * lean]), mid: 1 - Math.abs(s - 0.5) * 2 }) }
    }
    // The rhizome: a knotted cord along the ground joining the feet, half sunk.
    const order = [...feet].sort((a, b) => Math.atan2(a.p[2], a.p[0]) - Math.atan2(b.p[2], b.p[0]))
    m.at().bind(0, 0); m.root([0, 0, 0], [0, 1, 0], false); m.held = true
    for (const f of layout === 'line' ? [feet[0]] : feet) { const pts = layout === 'line' ? feet.map(q => [q.p[0], H * 0.004, q.p[2]]) : [[0, H * 0.003, 0], [f.p[0] * 0.5, H * 0.006, f.p[2] * 0.5], [f.p[0], H * 0.004, f.p[2]]]; if (pts.length < 2 || Math.hypot(f.p[0], f.p[2]) < H * 0.01 && layout !== 'line') continue; tube(m, curve(pts, ctx.k(layout === 'line' ? 30 : 6, 4)), { sides: ctx.sides(7), radius: t => H * g.girth * 1.6 * (1 + 0.25 * Math.sin(t * 40)), paint: (t, a, p) => m.flex(0).skin(0.3, 0.4).ink(pal.stemAt(0.05 + 0.1 * Math.sin(t * 9)), 0.5).glow(pal.glow, 0.15 * ctx.lit) }) }
    m.held = false
    const leafy = kind !== 'papyrus'
    for (const [i, f] of feet.entries()) {
      const ph = Math.atan2(f.p[2], f.p[0]) / TAU + i * 0.03, L = H * mix(0.72, 1, f.mid) * rng.range(0.88, 1.04), isMop = kind === 'papyrus' ? rng.chance(0.92) : kind === 'mixed' ? i % 2 === 1 : rng.chance(0.15), t0 = rng.range(0.5, 0.64)
      const club = isMop ? null : { t0, t1: t0 + rng.range(0.17, 0.27), r: H * 0.03 * g.tipSize * rng.range(0.8, 1.2) }
      m.at(); const R = reed(ctx, m, f.p, f.d, L, H * g.girth * (isMop && kind === 'papyrus' ? 1.3 : 1), { ph, club, tri: kind === 'papyrus' || (isMop && rng.chance(0.6)), bend: rng.range(0.2, 0.6), sway: mix(0.6, 1, L / H), burst: kind === 'bursting' && club && rng.chance(0.7) })
      if (isMop) { m.bind(...R.bindAt(1)); mop(ctx, m, R.top, R.dir, H * 0.095 * g.tipSize * rng.range(0.75, 1.2), { kind: mopKind, n: g.tendrils, ph, w: H * 0.0022, bracts: kind === 'papyrus' ? rng.int(3, 6) : 0 }) }
      // At the foot: a sheath, and for the leafy kinds a fan of straps.
      // The sheath is a stem round the reed's foot, each ring about its own height on it: as a part it stretched on every beat.
      const SH = [[1, 0], [1.1, 4], [0.9, 9], [0.6, 14], [0, 16]], sk = H * g.girth * 2.2
      m.at().bind(0, 0); m.root(f.p, [0, 1, 0], false); m.held = true; turned(m, f.p, f.d, sk, SH, { sides: ctx.sides(8), paint: v => m.root(mad(f.p, f.d, SH[Math.round(v * 4)][1] * sk), [0, 1, 0], false).flex(0).skin(0.3, 0.3).ink(pal.backAt(0.05 + v * 0.3).map(x => x * 0.7), 0.5 + 0.5 * v).glow() }); m.held = false
      if (leafy) for (let k = 0, nl = Math.round(rng.range(1, 3) * g.coverDensity); k < nl; k++) { const a = rng.range(0, TAU); strap(ctx, m, f.p, [Math.cos(a), 0, Math.sin(a)], H * rng.range(0.25, 0.55), H * rng.range(0.008, 0.014), { ph: ph + k * 0.1, arch: rng.range(0.3, 1) }) }
    }
    m.at()
  },
})

defineFamily({
  id: 'inkpalm', poster: 13, name: 'Fanmasts', habitat: 'canopy', echo: 'traveller’s palm and fan palms', about: 'A bare mast holding one gigantic fan of split leaves, all in one plane like a peacock’s tail. Where each leaf meets its stalk a heart of light beats, and the whole fan opens and closes with it.',
  height: [3, 14], skins: { plain: 3, mottled: 2 }, nouns: ['mast', 'fan', 'tail', 'peacock', 'palm'],
  genes: { arms: [9, 22, 14, 'Leaves', 'shape'], spread: [0.7, 1.5], girth: [0.02, 0.04], lean: [0, 0.35], tipSize: [0.85, 1.2], coverDensity: [0, 1], beat: [0.1, 0.35], tempo: [0.05, 0.15], run: [0.5, 1], signal: [0.15, 0.4], wave: [0.2, 0.6], ring: [0, 0.5], spark: [0, 0.3], restless: [0.1, 0.4], breath: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('leaf', r => r.weighted({ paddle: 3, palmate: 3, eye: 1.6 })), plan = ctx.once('plan', r => r.weighted({ single: 4, cluster: 2 })), o = rng.range(0, 99), face = 0.5 + rng.range(-0.6, 0.6)
    const masts = plan === 'single' ? [{ b: [0, 0, 0], k: 1, f: face }] : Array.from({ length: rng.int(2, 3) }, (_, i) => ({ b: i ? [Math.cos(o + i * 2.4) * H * 0.12, 0, Math.sin(o + i * 2.4) * H * 0.12] : [0, 0, 0], k: [1, 0.72, 0.55][i], f: face + (i ? rng.range(-0.5, 0.5) : 0) }))
    for (const [mi, M] of masts.entries()) {
      const h = H * M.k * rng.range(0.42, 0.6), r0 = H * g.girth * Math.sqrt(M.k), lean = g.lean * (mi ? 1.5 : 1), la = o + mi * 2, ph0 = mi * 0.31, rings = Math.round(h / (r0 * 0.8))
      const trunk = curve([M.b, add(M.b, [Math.cos(la) * lean * h * 0.08, h * 0.35, Math.sin(la) * lean * h * 0.08]), add(M.b, [Math.cos(la) * lean * h * 0.25, h * 0.7, Math.sin(la) * lean * h * 0.25]), add(M.b, [Math.cos(la) * lean * h * 0.3, h, Math.sin(la) * lean * h * 0.3])], ctx.k(36, 12)), T = trunk[trunk.length - 1], top = h / H * 0.4
      // Each ring of the mast swells about its own point of the axis (found by length: curve() spaces points unevenly), so
      // leaves hanging beside it stay where they touch it.
      const Ls = [0]; for (let i = 1; i < trunk.length; i++) Ls.push(Ls[i - 1] + dist(trunk[i], trunk[i - 1]))
      const axis = t => { let i = 0; while (i < trunk.length - 1 && Ls[i + 1] / Ls.at(-1) <= t + 1e-9) i++; return trunk[i] }
      const rad = t => r0 * (1 - t * 0.25) * (1 + 1.1 * Math.exp(-t * 16)) * (1 + 0.07 * smooth(-0.3, 1, Math.sin(t * rings * TAU))) * (1 + 0.25 * smooth(0.85, 1, t)), f0 = frames(trunk)[0]
      m.at(); m.root(M.b, [0, 1, 0], false); m.held = true
      surface(m, ctx.sides(14), 1, (u, v) => { const a = u * TAU, k = rad(0) * (1 - v); return add(f0.o, add(mul(f0.x, Math.cos(a) * k), mul(f0.z, Math.sin(a) * k))) }, { loop: true, flip: true, paint: () => m.bind(0, ph0).flex(0).ink(pal.stemAt(0.05).map(x => x * 0.5), 0.4).glow() }) // closed underneath
      tube(m, trunk, { sides: ctx.sides(14), cap: 'round', radius: rad, paint: (t, a, p) => { const ring = smooth(0.4, 1, Math.sin(t * rings * TAU)); m.root(axis(t), [0, 1, 0], false).bind(t * top, ph0).flex(0).skin(0.15, 0.3).ink(ctx.mark(pal.stemAt(clamp(0.1 + t * 0.6)).map(x => x * (0.65 + 0.35 * ring)), p, t), 0.5 + 0.5 * smooth(0, 0.1, t)).glow(pal.glow, (1 - ring) * smooth(0.6, 1, t) * 0.12 * ctx.lit) } })
      for (let i = 0, nr = rng.int(6, 10); i < nr; i++) { const a = i / nr * TAU + o + rng.range(-0.2, 0.2), d = norm([Math.cos(a), -0.55, Math.sin(a)]), b = add(M.b, [Math.cos(a) * r0 * 1.1, r0 * rng.range(0.5, 1.1), Math.sin(a) * r0 * 1.1]); tube(m, [b, mad(b, d, r0 * 0.9), mad(mad(b, d, r0 * 1.6), [0, -1, 0], r0 * 0.6)], { sides: ctx.sides(6), cap: 'point', radius: t => r0 * 0.3 * (1 - t * 0.5), paint: t => m.root(M.b, [0, 1, 0], false).bind(0, 0).flex(0).skin(0.15, 0.3).ink(pal.stemAt(0.08), 0.5).glow() }) }
      m.held = false
      // The fan: every leaf in one plane, the oldest lowest and furthest out.
      const n = [Math.sin(M.f), 0, Math.cos(M.f)], side = norm(cross([0, 1, 0], n)), P = Math.round(g.arms * (kind === 'eye' ? 1.6 : 1) * (mi ? 0.75 : 1)), reach = (H * M.k - h) * 0.95, Th = g.spread, A = reach * 0.18
      m.bind(top, ph0)
      for (let i = 0; i < P; i++) {
        const th = P > 1 ? (i / (P - 1) * 2 - 1) * Th : 0, old = Math.abs(th) / Math.max(0.1, Th), ph = ph0 + i / P, e0 = norm(add(mul([0, 1, 0], Math.cos(th)), mul(side, Math.sin(th)))), Lp = reach * { paddle: 0.5, palmate: 0.6, eye: 0.8 }[kind] * mix(1, 0.86, old) * rng.range(0.94, 1.04), base = add(T, [0, -old * r0 * 1.5, 0])
        const pts = [], wob = rng.range(-1, 1) * 0.012; let q = base, e = e0; for (let j = 0; j <= 10; j++) { pts.push(q); q = mad(q, e, Lp / 10); e = norm(add(steer(e, [0, -1, 0], 0.025 * Math.abs(Math.sin(th)) * (1 + old)), mul(side, wob))) }
        const end = pts[10], ed = norm(sub(pts[10], pts[9])), fx = v => m.flex(A, v, ph)
        m.root(base, e0); m.held = true
        flatStalk(ctx, m, pts, n, v => r0 * (0.95 * (1 - smooth(0, 0.28, v)) + 0.18) * (kind === 'eye' ? 0.6 : 1), v => r0 * 0.2 * (1.2 - v * 0.6), (v, a, p) => { fx(v * 0.5); const ridge = Math.abs(Math.sin(a)); m.skin(0.3, 0.45).ink(pal.stemAt(clamp(0.45 + v * 0.45)).map(x => x * (0.75 + 0.25 * ridge)), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.8, 1, v) * 0.3 * ctx.lit) })
        heart(ctx, m, end, ed, r0 * (kind === 'eye' ? 0.32 : 0.45), () => fx(0.5))
        const fl = v => fx(v), L = reach * g.tipSize
        if (kind === 'paddle') paddle(ctx, m, end, ed, n, L * 0.5 * rng.range(0.9, 1.05), L * 0.15, { strips: ctx.k(16, 7), torn: 0.25 + old * 0.4, flex: fl, tone: rng.range(-0.05, 0.05) - old * 0.08 })
        else if (kind === 'palmate') palmLeaf(ctx, m, end, ed, n, L * 0.4, { segs: Math.round(ctx.k(30, 12)), spread: rng.range(1.2, 1.5), flex: fl, tone: -old * 0.08 })
        else eyeLeaf(ctx, m, end, ed, n, L * 0.2, L * 0.06, { flex: fl })
        m.held = false
      }
      m.root(T, [0, 1, 0]); m.held = true; heart(ctx, m, add(T, [0, r0 * 0.2, 0]), [0, 1, 0], r0 * 0.85, () => m.flex(0)); m.held = false
      // A skirt of dead leaves under the crown, and strings of lit fruit hanging among the stalks.
      if (g.coverDensity > 0.4) for (let i = 0, k = ctx.count(Math.round(50 * g.coverDensity)) + 6; i < k; i++) { const a = i * GOLDEN + o, dy = r0 * rng.range(0.5, 2), rr = rad(1 - dy / h) * 0.85, p = add(T, [Math.cos(a) * rr, -dy, Math.sin(a) * rr]); m.at().bind(top, ph0); strand(ctx, m, p, H * M.k * rng.range(0.05, 0.14) * g.coverDensity, H * 0.004, { kind: 'plain', curl: 0.5, sway: 0.15, phase: ph0 + a / TAU * 0.2, dir: norm([Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35]), glow: 0, color: t => { const c = pal.leafAt(0.25), l = (c[0] + c[1] + c[2]) / 3; return [l * 1.15, l, l * 0.75].map(x => x * (0.55 + 0.35 * t)) } }) }
      for (let i = 0, k = rng.int(0, 3); i < k; i++) { const a = rng.range(0, TAU), d = norm([Math.cos(a) * n[0] * 0 + side[0] * rng.range(-0.6, 0.6), -0.5, side[2] * rng.range(-0.6, 0.6)]), pts = []; let q = add(T, [0, -r0, 0]), e = norm(add(d, n.map(x => x * rng.range(-0.4, 0.4)))); for (let j = 0; j <= 8; j++) { pts.push(q); q = mad(q, e, H * M.k * 0.02); e = steer(e, [0, -1, 0], 0.15) } m.at().bind(top, ph0); m.root(pts[0], e); m.held = true; tube(m, pts, { sides: ctx.sides(5), radius: t => r0 * 0.12 * (1 - t * 0.5), paint: t => m.flex(H * 0.02, t, a / TAU).skin(0.3, 0.4).ink(pal.stemAt(0.5)).glow() }); for (let j = 2; j <= 8; j++) for (let b = 0; b < 3; b++) turned(m, mad(pts[j], rng.dir(), r0 * 0.25), rng.dir(), r0 * 0.16, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.flex(H * 0.02, j / 8, a / TAU).skin(0.7, 0.9).ink(pal.nubAt(0.6)).glow(pal.glow2, 0.75 * ctx.lit) }); m.held = false }
    }
    m.at()
  },
})
