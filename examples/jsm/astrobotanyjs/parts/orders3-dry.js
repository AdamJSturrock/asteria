// Dryland asterids: carrion stars on the ground beside their angular stems.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { implicit, smax } from '../core/implicit.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { along, around, droop, leafCloud, nodeAt, orb, out, quiet, room, roots, stalked, stemTube, twoFaced, UP } from './orders3.js'
import { leaf, leafShape } from './leaves.js'
import { limbTube } from './stems.js'

/** A fat stem with n angles, soft teeth along every angle, optionally wound into a spiral. Returns nothing; carries bind and pivot per ring. clear(p) is how far p is from the other stems. */
export function angular(ctx, m, limb, o, clear = () => 1e9) {
  const { pal, rng } = ctx, pts = curve(limb.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), ctx.k(Math.round(limb.nodes.length * 2.5), 8)), fs = frames(pts.map(p => p.slice(0, 3))), row = t => pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]
  const L = fs.length_, r0 = limb.nodes[0].r, teeth = Math.max(3, Math.round(L / (r0 * o.gap))), n = o.n
  const ang = a => Math.abs(Math.cos(a * n / 2)), bumpAt = t => Math.max(0, Math.sin(t * teeth * Math.PI)) ** 3
  const sec = (a, t) => (1 - o.concave * (1 - ang(a) ** 1.4)) * (1 + o.tooth * ang(a) ** 14 * bumpAt(t))
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(n * 9), twist: o.twist, radius: t => row(t)[3], section: sec, cap: 'round',
    paint: (t, a, p) => { const q = row(t), rib = ang(a - o.twist * t) ** 6, mott = fbm(p[0] * 30 + o.seed, p[1] * 30, p[2] * 30, 2); m.root(q.slice(0, 3), UP, false).bind(q[4], q[5]).flex(0).skin(0.35, 0.55).glow(pal.glow, rib * bumpAt(t) * 0.12 * ctx.lit).ink(ctx.mark(lerp(pal.stemAt(0.25 + q[6] * 0.65), pal.stemAt(0.02), smooth(0.05, 0.4, mott) * o.flush).map(x => x * (0.8 + 0.3 * rib)), p, q[6]), ctx.ground(p) * (0.75 + 0.25 * rib)) },
  })
  // A soft spine every half-wave along each angle, standing on the skin there: on a tooth where bumpAt peaks, flush on the rib between.
  // A spine that would press into a neighbouring stem or the ground is left off.
  for (let i = 0; (i + 0.5) / teeth < 0.95; i++) {
    const t0 = (i + 0.5) / teeth, j = fs.reduce((b, f, k) => Math.abs(f.t - t0) < Math.abs(fs[b].t - t0) ? k : b, 0), f = fs[j], t = f.t, q = pts[j], R = q[3] * (1 + o.tooth * bumpAt(t)) * 0.97
    for (let k = 0; k < n; k++) { const a = k / n * TAU + o.twist * t, s = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), p = mad(f.o, s, R), d = norm(add(s, mul(f.y, 0.7))); if (clear(mad(p, d, q[3] * 0.5)) < q[3] * 0.25 || Math.min(p[1], p[1] + d[1] * q[3] * 0.5) < q[3] * 0.1) continue; m.bind(q[4], q[5]); turned(m, p, d, q[3] * 0.12, PROFILES.spine, { sides: 4, paint: v => m.flex(0).skin(0.3, 0.4).ink(pal.nubAt(0.2 + v * 0.7), 0.7 + 0.3 * v).glow() }) }
  }
}

/** One plant's kind of star. */
export const starKind = r => ({
  n: r.pick([5, 5, 5, 5, 4, 6]), sinus: r.range(0.18, 0.42), point: r.range(1.3, 2.6), ring: r.range(0.14, 0.26), ringH: r.chance(0.6) ? r.range(0.04, 0.11) : 0.015, cup: r.range(0, 0.1),
  wrinkle: r.range(0.006, 0.02), freq: r.range(40, 90), fold: r.range(-0.12, 0.18), curl: r.range(-0.15, 0.25), droop: r.range(0.02, 0.12), mark: r.pick(['lines', 'spots', 'rings', 'lines']),
  hair: r.range(0.04, 0.12), fuzz: r.chance(0.6), seed: r.range(0, 99),
})

/** A star lying face up on frame f, R its reach. Lobes keel, wrinkle across, curl at the tips; a raised ring round the corona; hairs along every edge. */
export function star(ctx, m, f, R, o, phase) {
  const { pal, rng } = ctx, n = o.n, lit = ctx.lit, step = TAU / n, seed = o.seed + rng.range(0, 20)
  const lobe = a => { const d = ((a % step) + step) % step, q = Math.abs(d - step / 2) / (step / 2); return 1 - q } // 1 at a lobe's middle, 0 at the sinus
  const edge = a => o.sinus + (1 - o.sinus) * lobe(a) ** o.point
  const H = (rho, a, v) => { const c = lobe(a); return o.ringH * Math.exp(-(((rho - o.ring) / 0.05) ** 2)) - o.cup * (1 - smooth(0, o.ring, rho)) + o.wrinkle * Math.sin(rho * o.freq) * smooth(o.ring + 0.03, o.ring + 0.12, rho) * (1 - v ** 6) + o.fold * (1 - c) * smooth(o.ring, 0.6, rho) * 0.3 + o.curl * smooth(0.55, 1, v) ** 2 * c - o.droop * smooth(0.3, 1, rho) }
  const pos = (u, v) => { const a = u * TAU, rho = v * edge(a); return [Math.cos(a) * rho, H(rho, a, v), Math.sin(a) * rho] }
  const at = (u, v) => clamp(v * edge(u * TAU))
  m.at(f, R).root([0, H(0, 0, 0), 0]) // the star dishes down by its cup: it pivots on its own middle, where the stalk ends
  twoFaced(m, ctx.k(n * 15, 40), ctx.k(26, 12), pos, 0.014,
    (u, v, p) => { const a = u * TAU, vein = Math.abs(Math.cos((a % step) / step * Math.PI * 6)) ** 12; m.flex(0.12, v, phase + a / TAU).skin(0.4, 0.3).ink(lerp(pal.backAt(0.2 + v * 0.6), pal.top, vein * 0.5), 0.5).glow() },
    (u, v, p) => { const a = u * TAU, rho = at(u, v), lines = o.mark === 'lines' ? smooth(0.1, 0.7, Math.sin(rho * o.freq * 0.45 + 1.2 + fbm(p[0] * 6 + seed, 0, p[2] * 6, 2) * 2)) : o.mark === 'rings' ? smooth(0.5, 1, Math.sin(rho * 26)) : smooth(0.36, 0.16, cells(p[0] * 8 + seed, p[1] * 8, p[2] * 8)[0]), mid = 1 - lobe(a)
      const c = lerp(lerp(pal.discAt(0.25 + rho * 0.7), pal.throat, smooth(o.ring + 0.05, o.ring - 0.05, rho) * 0.85), lerp(pal.throat, pal.base, 0.45), lines * 0.85 * smooth(o.ring, o.ring + 0.08, rho) * (0.4 + 0.6 * smooth(0.98, 0.6, rho)))
      m.flex(0.12, v, phase + a / TAU).skin(0.45, 0.55, 0.05).ink(ctx.mark(c, m.world(p), 0.7), 0.55 + 0.45 * smooth(0, 0.4, rho) - mid * 0.1).glow(pal.glow, (Math.exp(-(((rho - o.ring) / 0.04) ** 2)) * 0.5 + (1 - smooth(0, o.ring * 0.8, rho)) * 0.35) * lit) })
  // Corona: horns round a small dome, the lit heart of the star. The dome's open rim follows the cupped sheet just inside it, out of sight from below.
  surface(m, ctx.k(20, 10), 5, (u, v) => { const a = u * TAU, r0 = 0.11 * (1 + 0.25 * Math.abs(Math.cos(a * n / 2)) ** 4), r = r0 * Math.cos(v * Math.PI / 2); return [Math.cos(a) * r, H(r0, a, r0) - 0.004 + Math.sin(v * Math.PI / 2) * 0.06, Math.sin(a) * r] }, { loop: true, paint: () => m.flex(0.12, 0, phase).skin(0.5, 0.8).ink(pal.throat, 0.6).glow(pal.glow2, 0.55 * lit) })
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; turned(m, [Math.cos(a) * 0.07, H(0.07, a, 0.07) + 0.03, Math.sin(a) * 0.07], [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6], 0.03, PROFILES.club, { sides: 5, paint: v => m.flex(0.12, 0.05, phase + a / TAU).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, v * 0.9 * lit) }) }
  // Hairs: a fringe on every margin, and a fuzz over the ring.
  // Margin hairs stand on a column of the drawn sheet, just inside its edge: between columns the curve runs outside the drawn chord.
  const k = ctx.count(n * 34), nu = ctx.k(n * 15, 40)
  for (let i = 0; i < k; i++) {
    const u = Math.round((i + rng.next()) / k * nu) / nu, a = u * TAU, c = lobe(a); if (c > 0.97) continue
    const v = rng.range(0.15, 1) ** 0.6, p = pos(u, 0.985), w = pos(u + 0.004, 0.985), side = norm(sub(w, p)), outw = norm([Math.cos(a), 0, Math.sin(a)]), nrm = norm(cross(side, [0, 1, 0])), d = norm(add(add(mul(nrm, Math.sign(nrm[0] * outw[0] + nrm[2] * outw[2]) || 1), [0, 0.5, 0]), mul(rng.dir(), 0.3))), l = o.hair * rng.range(0.5, 1.3) * (0.4 + 0.6 * smooth(0, 0.6, at(u, 1)))
    turned(m, p, d, 0.006, [[1, 0], [0.6, l / 0.012], [0, l / 0.006]], { sides: 3, paint: q => m.flex(0.12, 1, phase + a / TAU).skin(0.6, 0.3).ink(pal.threadAt(0.3 + q * 0.7)).glow(pal.glow2, q ** 4 * 0.5 * lit) })
  }
  const nv = ctx.k(26, 12) // fuzz stands on grid points of the drawn sheet, between its faces, wherever the wrinkles fall
  if (o.fuzz) for (let i = 0, kk = ctx.count(160); i < kk; i++) { const u = Math.round(rng.next() * nu) / nu, a = u * TAU, rho = Math.round(clamp((o.ring + rng.gauss() * 0.06) / edge(a), 0.08, 0.85) * nv) / nv * edge(a), p = pos(u, rho / edge(a)), l = o.hair * rng.range(0.5, 1); turned(m, p, norm(add([0, 1, 0], mul(rng.dir(), 0.6))), 0.005, [[1, 0], [0.5, l / 0.01], [0, l / 0.005]], { sides: 3, paint: q => m.flex(0.12, clamp(rho), phase + a / TAU).ink(pal.threadAt(0.4 + q * 0.6)).glow(pal.glow, q ** 3 * 0.4 * lit) }) }
  m.at()
}

/** A shut flower: a five-angled balloon with a pointed tip. */
export function balloon(ctx, m, f, R, o, phase) {
  const { pal } = ctx, n = o.n
  m.at(f, R)
  surface(m, ctx.k(n * 8, 20), ctx.k(14, 7), (u, v) => { const a = u * TAU, r = Math.sin(Math.PI * Math.min(1, v ** 0.8)) ** 0.9 * (1 - 0.22 * (1 - Math.abs(Math.cos(a * n / 2)) ** 1.5)) * 0.62; return [Math.cos(a) * r, v * 1.3, Math.sin(a) * r] }, { loop: true, paint: (u, v, p) => { const rib = Math.abs(Math.cos(u * TAU * n / 2)) ** 10; m.flex(0.1, v, phase).skin(0.55, 0.5).ink(ctx.mark(lerp(pal.backAt(0.3 + v * 0.5), pal.top, rib * 0.5), m.world(p), 0.6), 0.7 + 0.3 * v).glow(pal.glow, rib * v * 0.2 * ctx.lit) } })
  m.at()
}

/** Carrionstars: clumps, sprawls, giants and twisted columns, with stars laid out on the ground round them. */
export function carrionstar(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ clump: 3, sprawl: 2, giant: 1.5, twist: 2 })), so = ctx.once('star', starKind)
  const st = ctx.once('stem', r => ({ n: plan === 'twist' ? r.pick([5, 6]) : r.pick([4, 4, 4, 5]), concave: r.range(0.22, 0.4), tooth: r.range(0.3, 0.6), gap: r.range(1.1, 1.8), twist: plan === 'twist' ? r.range(1.6, 3.6) * r.sign() : r.range(-0.3, 0.3), flush: r.range(0.15, 0.6), seed: r.range(0, 99) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth * (plan === 'giant' ? 1.8 : 1), a0 = rng.range(0, TAU)
  const count = { clump: g.arms + 3, sprawl: g.arms, giant: rng.int(1, 3), twist: g.arms }[plan]
  for (let i = 0; i < count; i++) {
    const q = Math.sqrt((i + 0.5) / count), a = a0 + i * GOLDEN, p = [Math.cos(a) * q * r0 * Math.sqrt(count) * 1.1, 0, Math.sin(a) * q * r0 * Math.sqrt(count) * 1.1]
    if (plan === 'sprawl') { const l = G.limb(p, out(a, 1.42), H * rng.range(0.6, 1), { r0: r0 * rng.range(0.8, 1.1), r1: r0 * 0.7, steps: 12, wander: 0.4, curl: rng.range(0.8, 1.4), curlAxis: mul(droop(a), -1) }); for (const nd of l.nodes) nd.p[1] = Math.max(nd.p[1], nd.r * 0.85) }
    else G.limb(p, out(a, q * (plan === 'twist' ? 0.25 : 0.55) + 0.04), H * rng.range(0.5, 1) * (plan === 'giant' ? 1 : 1.05 - q * 0.35), { r0: r0 * rng.range(0.8, 1.15), r1: r0 * 0.78, steps: 10, wander: plan === 'twist' ? 0.1 : 0.3, rise: 0.25 })
  }
  const sk = G.done()
  roots(ctx, m, sk)
  // Distance to the bark of every stem but one, for spines and for laying stars clear of the clump.
  const bark = (p, but) => { let d = 1e9; for (const l of sk.limbs) if (l !== but) for (let i = 1; i < l.nodes.length; i++) { const a = l.nodes[i - 1], b = l.nodes[i], ab = sub(b.p, a.p), t = clamp(((p[0] - a.p[0]) * ab[0] + (p[1] - a.p[1]) * ab[1] + (p[2] - a.p[2]) * ab[2]) / ((ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2) || 1)); d = Math.min(d, Math.hypot(...sub(p, mad(a.p, ab, t))) - mix(a.r, b.r, t) * (1 + st.tooth)) } return d }
  for (const l of sk.limbs) angular(ctx, m, l, st, p => bark(p, l))
  // Stars and buds lie round the clump, each on a stalk from the foot of a stem.
  const nStar = plan === 'giant' ? 1 : Math.max(1, Math.round(g.stars)), nBud = rng.int(1, 3), Rs = H * g.star * (plan === 'giant' ? 1.5 : 1), reach = r0 * Math.sqrt(count) * 1.2
  // A star beats as wide as it is: laid against the stems or another star it would rub through them, so it is moved out until clear.
  const space = room(H * 0.015).stems(sk.limbs)
  for (let i = 0; i < nStar + nBud; i++) {
    const bud = i >= nStar, a = a0 + 0.5 + i * TAU / (nStar + nBud) + rng.range(-0.3, 0.3), R = bud ? Rs * rng.range(0.28, 0.42) : Rs * rng.range(0.75, 1.1), lean = rng.range(0.5, 1.05), ph = i / (nStar + nBud), radial = [Math.cos(a), 0, Math.sin(a)]
    const l = rng.pick(sk.limbs), q = nodeAt(l, 0.06), from = [q.p[0], q.r * 0.6, q.p[2]], tilt = norm(add(mul(UP, Math.cos(lean)), mul(radial, Math.sin(lean))))
    let d = reach + R * (bud ? 1.1 : Math.cos(lean) * 0.85 + 0.1), top, cloud
    for (let k = 0; k < 24; k++, d += R * 0.08) {
      top = bud ? [radial[0] * d, R * 0.4, radial[2] * d] : [radial[0] * d, R * (Math.sin(lean) * 0.92 + so.droop * 0.5 + 0.05), radial[2] * d]
      const f = bud ? frame(top, norm(add(radial, [0, 0.35, 0]))) : frame(top, tilt, [Math.cos(a + 1), 0, Math.sin(a + 1)]), x = perp(f.y), z = cross(f.y, x)
      cloud = []; for (let j = 0; j < 20; j++) { const b = j / 20 * TAU, e = add(mul(x, Math.cos(b)), mul(z, Math.sin(b))); if (bud) { for (const v of [0.4, 0.9]) cloud.push({ p: mad(mad(top, f.y, R * v), e, R * 0.62), r: R * 0.15, far: true }) } else for (const v of [0.35, 0.7, 1]) cloud.push({ p: mad(top, e, R * v * (so.sinus + 1) * 0.55 + R * v * 0.1), r: R * (0.08 + so.hair * 0.6), far: true }) }
      if (space.fits(cloud)) break
    }
    space.add(cloud)
    m.at().bind(0, ph)
    const end = bud ? top : mad(top, tilt, -so.cup * R) // a star's middle sits a cup below its frame: the stalk ends there, not through it
    stemTube(m, curve([from, [mix(from[0], end[0], 0.5), R * 0.25 + from[1], mix(from[2], end[2], 0.5)], end], ctx.k(10, 5)), { sides: ctx.sides(7), radius: t => r0 * 0.22 * (1.2 - t * 0.4), paint: t => m.flex(0).skin(0.35, 0.5).ink(ctx.pal.stemAt(0.3 + t * 0.4), 0.7).glow() })
    if (bud) balloon(ctx, m, frame(top, norm(add(radial, [0, 0.35, 0]))), R, so, ph)
    else star(ctx, m, frame(top, tilt, [Math.cos(a + 1), 0, Math.sin(a + 1)]), R, so, ph)
  }
}

/** One plant's kind of comb. */
export const combKind = r => ({ shape: r.weighted({ egg: 3, cylinder: 2, cone: 2, spindle: 2 }), len: r.range(1.7, 2.7), scales: r.int(240, 360), spine: r.range(0.8, 1.4), hook: r.range(0, 0.7), whips: r.int(5, 12), whipLen: r.range(0.9, 1.9), curl: r.range(-0.5, 1.3), cups: r.chance(0.75), ribs: r.int(4, 7) })

/** An armoured comb on frame f, R its waist: hooked scales by the golden angle, a band of open florets that lights it, whips round its foot. */
export function comb(ctx, m, f, R, o, band, phase, whip = 1) {
  const { pal, rng } = ctx, lit = ctx.lit, L = o.len, sway = 0.25
  const prof = v => ({ egg: Math.sin(Math.PI * Math.min(1, v ** 0.8)) ** 0.7, cylinder: smooth(0, 0.18, v) ** 0.5 * smooth(1, 0.8, v) ** 0.6, cone: (1 - v) ** 0.75 * smooth(0, 0.14, v) ** 0.5, spindle: Math.sin(Math.PI * v) ** 0.9 })[o.shape] * 0.72 + 0.08
  const light = v => Math.exp(-(((v - band) / 0.07) ** 2))
  m.at(f, R)
  // The body closes at both ends: into a point inside the stalk's tip below, and in a small dome on top, where an open ring showed its inside.
  surface(m, ctx.k(24, 12), ctx.k(16, 8) + 2, (u, v) => { const a = u * TAU, r = prof(v) * 0.85 * (1 - smooth(0.94, 1, v)) * smooth(0, 0.04, v) ** 0.5; return [Math.cos(a) * r, v * L + smooth(0.94, 1, v) * 0.04, Math.sin(a) * r] }, { loop: true, paint: (u, v) => m.flex(sway, v, phase).skin(0.3, 0.4).ink(pal.stemAt(0.3 + v * 0.3), 0.45).glow(pal.glow, light(v) * 0.4 * lit) })
  const N = Math.max(60, ctx.count(o.scales)), s = 1.6 / Math.sqrt(N) * Math.sqrt(L)
  for (let i = 0; i < N; i++) {
    const v = (i + 0.5) / N, a = i * GOLDEN, r = prof(v) * 0.85, dr = (prof(Math.min(1, v + 0.01)) - prof(Math.max(0, v - 0.01))) / 0.02 * 0.85, outw = [Math.cos(a), 0, Math.sin(a)], d = norm(add(mul(outw, 1), [0, 0.65 - dr * 0.35 / L, 0])), k = light(v), size = s * 0.32 * o.spine * (0.55 + 0.45 * prof(v))
    turned(m, [outw[0] * r, v * L, outw[2] * r], d, size, [[2.2, 0], [1.5, 0.45], [0.5, 1.5], [0.16, 2.8], [0, 4]], { sides: 5, bend: q => [0, -(q ** 3) * o.hook * size * 3, 0], paint: q => m.flex(sway, v, phase + a / TAU * 0.1).skin(0.25, 0.45).ink(lerp(lerp(pal.stemAt(0.55 + q * 0.3), pal.backAt(0.35 + q * 0.4), 0.5), pal.nubAt(0.8), k * q), 0.55 + 0.45 * q).glow(pal.glow2, k * q * 0.6 * lit) })
    if (k > 0.3) { const p = [outw[0] * r * 1.02, v * L + s * 0.1, outw[2] * r * 1.02]; turned(m, p, norm(add(outw, [0, 0.3, 0])), s * 0.16, [[0.6, 0], [0.7, 2], [1.4, 2.6], [0.6, 3], [0, 3.1]], { sides: 4, section: t => 0.6 + 0.4 * Math.abs(Math.cos(t * 2)), paint: q => m.flex(sway, v, phase).skin(0.6, 0.5).ink(pal.discAt(0.4 + q * 0.6)).glow(pal.glow2, q * 0.9 * lit) }) }
  }
  // Whips: long spiny bracts that leave the foot and curl up round the comb.
  for (let i = 0; i < o.whips; i++) {
    const a = (i + rng.range(-0.2, 0.2)) / o.whips * TAU, outw = [Math.cos(a), 0, Math.sin(a)], tang = [-Math.sin(a), 0, Math.cos(a)], l = L * o.whipLen * whip * rng.range(0.75, 1.15), Nw = ctx.k(14, 7), pts = []
    let p = [outw[0] * prof(0.04) * 0.8, 0.02 * L, outw[2] * prof(0.04) * 0.8]
    for (let j = 0; j <= Nw; j++) { const t = j / Nw, th = 0.25 + t * (1.2 + o.curl * 1.5), dd = rotate(outw, tang, th); pts.push(p); p = mad(p, dd, l / Nw) }
    tube(m, pts, { sides: ctx.sides(5), flat: 0.45, cap: 'point', radius: t => 0.075 * (1 - t * 0.85), paint: t => m.flex(sway * 1.6, t, phase + a / TAU).skin(0.3, 0.4).ink(pal.leafAt(0.25 + t * 0.45), 0.6 + 0.4 * t).glow() })
    for (let j = 2; j < Nw; j += 2) turned(m, pts[j], norm(add(outw, mul(rng.dir(), 0.4))), 0.02, PROFILES.spine, { sides: 3, paint: q => m.flex(sway * 1.6, j / Nw, phase + a / TAU).ink(pal.nubAt(0.4 + q * 0.5)).glow() })
  }
  m.at()
}

/** Room a comb on frame f takes up, with its scales and the whips round its foot (o, R as for comb). */
function combCloud(f, R, o, whip = 1) {
  const L = o.len, prof = v => ({ egg: Math.sin(Math.PI * Math.min(1, v ** 0.8)) ** 0.7, cylinder: smooth(0, 0.18, v) ** 0.5 * smooth(1, 0.8, v) ** 0.6, cone: (1 - v) ** 0.75 * smooth(0, 0.14, v) ** 0.5, spindle: Math.sin(Math.PI * v) ** 0.9 })[o.shape] * 0.72 + 0.08
  const W = (x, y, z) => add(add(add(f.o, mul(f.x, x * R)), mul(f.y, y * R)), mul(f.z, z * R)), out = []
  for (let j = 0; j <= 8; j++) { const v = j / 8; out.push({ p: W(0, v * L, 0), r: (prof(v) * 0.85 + 0.3 * o.spine) * R, far: true }) }
  for (let i = 0; i < o.whips; i++) { const a = i / o.whips * TAU, ow = [Math.cos(a), 0, Math.sin(a)], tg = [-Math.sin(a), 0, Math.cos(a)], l = L * o.whipLen * whip * 1.15; let p = [ow[0] * prof(0.04) * 0.8, 0.02 * L, ow[2] * prof(0.04) * 0.8]; for (let j = 0; j <= 7; j++) { const t = j / 7; if (j > 1) out.push({ p: W(...p), r: R * 0.12, far: true }); p = mad(p, rotate(ow, tg, 0.25 + t * (1.2 + o.curl * 1.5)), l / 7) } }
  return out
}

/** A leaf pair fused into a cup round the stem, holding a little water. */
function cup(ctx, m, q, R, shape, turn = 0) {
  const { pal } = ctx, f = frame(q.p, q.dir), h = R * 0.55, axis = p => m.root(mad(f.o, f.y, dot(sub(p, f.o), f.y)), f.y, false)
  // Cup and water are stem: each point pivots on the stem's centre line level with it, so they swell with the stem and stay on it.
  m.at().bind(q.flex, q.phase)
  surface(m, ctx.k(20, 10), 5, (u, v) => { const a = u * TAU, r = mix(q.r * 1.05, R, v), y = h * v * v; return add(f.o, add(add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)), mul(f.y, y))) }, { loop: true, thin: true, paint: (u, v, p) => axis(p).flex(0).skin(0.45, 0.5).ink(pal.leafAt(0.25 + v * 0.3), 0.55 + 0.45 * v).glow() })
  surface(m, ctx.k(16, 8), 2, (u, v) => { const a = u * TAU, r = mix(q.r * 1.05, R * 0.82, v); return add(f.o, add(add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)), mul(f.y, h * 0.62))) }, { loop: true, glass: true, flip: true, paint: (u, v, p) => axis(p).flex(0).skin(0.95, 1, 0.3).ink(lerp(pal.thread, pal.glow, 0.25)).glow(pal.glow, 0.15 * ctx.lit) })
  for (const s of [0, Math.PI]) { const side = around(q.dir, s + q.phase * 9 + turn), y = norm(add(side, mul(q.dir, 0.55))); quiet(m, 0.12, () => leaf(ctx, m, leafFrameAt(mad(mad(q.p, side, R * 0.9), q.dir, h), y), R * 4.6, shape, { phase: q.phase + s * 0.05, tone: -0.1, stalk: 0 })); m.at() }
}
const cupLeaves = (q, R, shape, turn) => [0, Math.PI].flatMap(s => { const side = around(q.dir, s + q.phase * 9 + turn); return leafCloud(leafFrameAt(mad(mad(q.p, side, R * 0.9), q.dir, R * 0.55), norm(add(side, mul(q.dir, 0.55)))), R * 4.6, shape, 0) })
const leafFrameAt = (o, y) => { let z = sub([0, 1, 0], mul(y, y[1])); z = norm(Math.hypot(...z) < 1e-4 ? perp(y) : z); return { o, y, z, x: cross(y, z) } }

/** Combheads: a candelabra, a single tall comb, or a clump; every stem prickled along its ribs. */
export function combhead(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ candelabra: 3, single: 2, clump: 2 })), o = ctx.once('comb', combKind), shape = ctx.once('leaf', r => ({ ...leafShape(r), wide: r.range(0.35, 0.55), lobes: 0, cup: r.range(0, 0.25) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU), heads = []
  if (plan === 'clump') for (let i = 0, n = rng.int(3, 6); i < n; i++) { const a = a0 + i * GOLDEN, q = Math.sqrt((i + 0.5) / n), l = G.limb([Math.cos(a) * q * r0 * 4, 0, Math.sin(a) * q * r0 * 4], out(a, q * 0.35 + 0.04), H * rng.range(0.55, 0.9), { r0, r1: r0 * 0.7, steps: 12, wander: 0.15, rise: 0.15 }); heads.push({ limb: l, size: rng.range(0.75, 1) }) }
  else { const main = G.limb([0, 0, 0], out(a0, rng.range(0, 0.08)), H * (plan === 'single' ? 0.82 : 0.78), { r0: r0 * 1.4, r1: r0 * 0.9, steps: 16, wander: 0.08 }); heads.push({ limb: main, size: plan === 'single' ? 1.35 : 1.1 }); if (plan === 'candelabra') for (let j = 0, rows = rng.int(1, 3); j < rows; j++) { const t = mix(0.45, 0.7, j / Math.max(1, rows - 1)), q = G.at(main, t); for (const s of [0, Math.PI]) { const a = a0 + s + j * 1.57; heads.push({ limb: G.limb(q.p, out(a, rng.range(0.45, 0.7)), H * rng.range(0.25, 0.38) * (1.1 - j * 0.2), { r0: q.r * 0.6, r1: q.r * 0.45, steps: 9, wander: 0.1, rise: 0.55, depth: 1, from: q }), size: rng.range(0.6, 0.8) }) } } }
  const sk = G.done()
  // Each comb is one body with its whips. The main comb keeps its size; another that would run into a comb already out, or another
  // stem, draws its whips in, then shrinks a little, or its stem is left out.
  const combAt = hd => { const q = nodeAt(hd.limb, 1), R = H * g.comb * hd.size; return combCloud(frame(mad(q.p, q.dir, -R * 0.1), q.dir), R, o, hd.whip) }, gap = H * 0.012, kept = []
  for (const hd of [...heads]) {
    const others = room(gap).stems(sk.limbs.filter(l => l !== hd.limb)); for (const e of kept) others.add(combAt(e))
    hd.whip = 1; while (kept.length && hd.whip > 0.4 && !others.fits(combAt(hd))) hd.whip *= 0.8
    let k = 0; for (; kept.length && k < 3 && !others.fits(combAt(hd)); k++) hd.size *= 0.85
    if (k === 3 && !others.fits(combAt(hd)) && kept.length) { sk.limbs.splice(sk.limbs.indexOf(hd.limb), 1); heads.splice(heads.indexOf(hd), 1); continue }
    kept.push(hd)
  }
  const space = room(gap).stems(sk.limbs); for (const hd of heads) space.add(combAt(hd))
  roots(ctx, m, sk)
  for (const l of sk.limbs) {
    const k = o.ribs
    limbTube(ctx, m, l, { sides: k * 4, section: a => 1 - 0.1 * Math.abs(Math.sin(a * k / 2)) ** 0.7, color: (t, T, a) => ctx.pal.stemAt(0.15 + T * 0.6).map(x => x * (0.8 + 0.25 * Math.abs(Math.cos(a * k / 2)) ** 3)) })
    const len = l.nodes.at(-1).len - l.nodes[0].len, n = ctx.count(Math.round(len / l.nodes[0].r * 3))
    for (let i = 0; i < n; i++) { const t = (i + rng.next()) / n * 0.92, q = nodeAt(l, t), a = Math.floor(rng.next() * k) / k * TAU, side = around(q.dir, a); m.at().bind(q.flex, q.phase); turned(m, mad(q.p, side, q.r * 0.95), norm(add(side, mul(q.dir, 0.6))), q.r * 0.16, PROFILES.spine, { sides: 3, paint: v => m.flex(0).skin(0.3, 0.4).ink(ctx.pal.nubAt(0.3 + v * 0.6), 0.7).glow() }) }
  }
  // Cups at the nodes of the main stems; plain leaf pairs where there is no cup.
  // Leaf pairs turn round the stem until they are clear of the combs, the other stems and the pairs below.
  for (const l of sk.limbs) if (!l.depth) along(l, 0.15, 0.62, H * 0.17, (q, i) => {
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.57]) {
      if (o.cups) { const cloud = cupLeaves(q, q.r * 3.8, shape, turn); if (!space.fits(cloud, l)) continue; space.add(cloud); cup(ctx, m, q, q.r * 3.8, shape, turn); return }
      const pair = [0, Math.PI].map(s => { const side = around(q.dir, s + i * 1.57 + turn); return leafFrameAt(mad(q.p, side, q.r), norm(add(side, mul(q.dir, 0.7)))) }), cloud = pair.flatMap(f => leafCloud(f, H * 0.18, shape))
      if (!space.fits(cloud, l)) continue
      space.add(cloud); m.at().bind(q.flex, q.phase); for (const f of pair) quiet(m, 0.12, () => stalked(ctx, m, f, H * 0.18, shape, { phase: q.phase, tone: -0.1 })); return
    }
  })
  heads.forEach((hd, i) => { const q = nodeAt(hd.limb, 1), R = H * g.comb * hd.size; m.at().bind(q.flex, q.phase); comb(ctx, m, frame(mad(q.p, q.dir, -R * 0.1), q.dir), R, o, clamp(rng.range(0.15, 0.85)), q.phase + i * 0.1, hd.whip) })
}

/** One plant's kind of strapling. */
export const strapKind = r => ({ plan: r.weighted({ old: 3, young: 1.5, streamer: 2.5, ringlet: 2 }), twist: r.range(1, 4), cup: r.range(0.1, 0.5), wander: r.range(0.6, 1.6), cones: r.int(2, 5), scales: r.int(36, 60), crack: r.range(0.5, 1), seed: r.range(0, 90) })

/** A cone of light: overlapping scales by the golden angle round a lit core. */
function lampCone(ctx, m, p, d, s, o, phase, sway, along = 1) {
  const { pal } = ctx, lit = ctx.lit
  m.at(frame(p, d), s)
  orb(ctx, m, [0, 1, 0], 0.5, (u, v) => m.flex(sway / s, along, phase).skin(0.6, 0.6).ink(pal.throat, 0.5).glow(pal.glow2, 0.8 * lit), { s: [1, 2, 1], nu: 10, nv: 7 })
  const N = ctx.count(o.scales)
  for (let i = 0; i < N; i++) { const v = (i + 0.5) / N, a = i * GOLDEN, y = 0.05 + v * 1.9, r = 0.5 * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.7, outw = [Math.cos(a), 0, Math.sin(a)]; turned(m, [outw[0] * r * 0.8, y, outw[2] * r * 0.8], norm(add(outw, [0, 1.1, 0])), 0.13, [[0.3, 0], [1, 0.35], [1.1, 0.9], [0.5, 1.4], [0, 1.5]], { sides: 4, section: t => 0.35 + 0.65 * Math.abs(Math.cos(t)), paint: q => m.flex(sway / s, along, phase).skin(0.4, 0.55).ink(lerp(pal.discAt(0.35 + v * 0.4), pal.rim, q * 0.5), 0.55 + 0.45 * q).glow(pal.glow2, (1 - q) * 0.4 * lit) }) }
  m.at()
}

/** Straplings: a cracked woody saucer, two leaves torn into ribbons, cones of light on forked stalks. */
export function strapling(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('strap', strapKind), plan = o.plan, a0 = rng.range(0, TAU), D = [Math.cos(a0), 0, Math.sin(a0)], long = [-Math.sin(a0), 0, Math.cos(a0)]
  const Rs = H * g.saucer * (plan === 'young' ? 0.6 : 1), Hs = Rs * 0.55, lit = ctx.lit
  // The saucer: wider along its long edges, dished on top, cracked into plates.
  const field = (x, y, z) => { const al = x * long[0] + z * long[2], ac = x * D[0] + z * D[2], rho = Math.hypot(al / 1.25, ac / 0.85), top = Hs - o.cup * Hs * (1 - Math.min(1, (rho / Rs) ** 2)), [f1, f2] = cells(x / Rs * 4 + o.seed, y / Rs * 4, z / Rs * 4), crack = smooth(0.12, 0, f2 - f1) * Rs * 0.05 * o.crack; return smax(smax(rho - Rs, y - top, Rs * 0.25), -y - Hs * 0.04, Rs * 0.1) + crack + fbm(x / Rs * 3 + o.seed, y / Rs * 3, z / Rs * 3, 3) * Rs * 0.04 }
  implicit(m.at(), { min: [-Rs * 1.4, -Hs * 0.1, -Rs * 1.4], max: [Rs * 1.4, Hs * 1.3, Rs * 1.4], cell: Rs / (ctx.detail > 0.6 ? 18 : 10), near: (x, y, z, Q) => { const al = x * long[0] + z * long[2], ac = x * D[0] + z * D[2], qd = Math.max(Math.hypot(al / 1.25, ac / 0.85) - Rs, y - Hs, -y - Hs * 0.04); return qd > Q + Rs * 0.15 ? null : qd < -(Q + Rs * 0.35) ? () => -Rs : field }, write: (x, y, z, nx, ny) => { const [f1, f2] = cells(x / Rs * 4 + o.seed, y / Rs * 4, z / Rs * 4), cr = smooth(0.1, 0, f2 - f1); m.root([0, 0, 0], [0, 1, 0], false).bind(0, 0).flex(0).skin(0.15, 0.25).ink(lerp(lerp([0.16, 0.12, 0.09], pal.base, 0.35), pal.stemAt(0.3), smooth(0.4, 1, ny) * 0.4).map(c => c * (1 - cr * 0.6)), ctx.ground([x, y, z]) * (1 - cr * 0.4)).glow(pal.glow, cr * smooth(0.5, 1, ny) * 0.25 * lit) } })
  // Two leaves, torn lengthwise into ribbons that wander, twist and curl at their dry ends.
  const n = plan === 'young' ? rng.int(1, 3) : Math.round(g.ribbons), L = H * g.reach * (plan === 'young' ? 0.6 : 1), W = Rs * 1.9
  for (const s of [-1, 1]) {
    const dir = mul(D, s), base = add(mul(dir, Rs * 0.82), [0, Hs * 0.35, 0])
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n - 0.5, w0 = W / n * 0.98, Lr = L * rng.range(0.6, 1.1) * (1 - Math.abs(k) * 0.4), N = ctx.k(60, 22), pts = [], q = rng.range(0, 99), spread = rng.range(0.4, 1) * k * 1.6, ph = (s + 1) / 4 + i / n * 0.4
      const lift = plan === 'streamer' && rng.chance(0.8) ? rng.range(0.15, 0.4) : 2, ring = plan === 'ringlet' ? rng.range(0.4, 0.7) : plan === 'old' && rng.chance(0.4) ? rng.range(0.65, 0.85) : 2
      let p = add(base, mul(long, k * W)), yaw = 0, curl = 0
      for (let j = 0; j <= N; j++) {
        const t = j / N; pts.push(p)
        yaw += (spread * 1.2 + (noise(q + t * 3, i, s) * o.wander)) / N * 2.2
        if (t > ring) curl += (9 + rng.range(0, 5)) / N
        const flat = norm(add(mul(dir, Math.cos(yaw)), mul(long, Math.sin(yaw)))), up = t > lift ? smooth(lift, lift + 0.2, t) * (2.2 - 1.6 * smooth(lift + 0.2, 1, t)) * (1 + 0.3 * Math.sin(t * 7 + q)) : t < 0.12 ? -0.35 : 0, hd = t > ring ? norm(add(mul(flat, Math.cos(curl)), [0, Math.sin(curl), 0])) : norm(add(add(flat, [0, up, 0]), mul(ctx.drift, t > lift ? 1.6 * smooth(lift, 1, t) : 0)))
        p = mad(p, hd, Lr / N); p = [p[0], Math.max(p[1], H * 0.004), p[2]]
        if (t <= Math.min(lift, ring) && t > 0.1) p = [p[0], H * 0.006 + Math.abs(Math.sin(t * 6 + q)) * w0 * (plan === 'old' ? 0.7 : 0.25), p[2]]
      }
      const tw = (t) => (t > lift ? (t - lift) * o.twist * 2 : 0) + (t > ring ? 1.5708 * smooth(ring, ring + 0.05, t) : 0) + Math.sin(t * 5 + q) * 0.15
      // A ribbon is built as a stem pivoting on its own centre line: it widens with the plant's breath and swings by itself, but never
      // beats, so ribbons lying on and beside one another never slide through each other. Over its first stretch the pivot blends into
      // the saucer's, so the foot swells with the rim it grows from. Its flex runs from foot to tip, so it grows out from the rim.
      m.at(); m.held = true
      surface(m, 4, N, (u, v) => { const j = Math.round(v * N), a = pts[Math.max(0, j - 1)], b = pts[Math.min(N, j + 1)], tg = norm(sub(b, a)), side0 = norm(cross([0, 1, 0], tg)), side = rotate(side0, tg, tw(v)), nrm = cross(tg, side), x = (u - 0.5) * 2, w = w0 * (1 - 0.55 * v) * (1 - 0.6 * smooth(0.88, 1, v)) * 0.5; return add(add(pts[j], mul(side, x * w)), mul(nrm, x * x * w * 0.35)) }, {
        thin: true, paint: (u, v) => { m.root(mul(pts[Math.round(v * N)], smooth(0, 0.15, v)), UP, false).bind(v * 0.9, ph); const x = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin(x * 9)) ** 6, dry = smooth(0.45, 0.95, v); m.flex(Lr * (v > lift ? 0.22 : 0.04), v, ph).skin(0.5, 0.45).ink(lerp(lerp(pal.leafAt(0.2 + v * 0.4), pal.backAt(0.25 + v * 0.3), dry * 0.85), pal.top, vein * 0.25).map(c => c * (0.82 + 0.18 * (1 - x))), 0.55 + 0.45 * smooth(0, 0.2, v)).glow(pal.glow, (1 - x) ** 6 * (1 - dry) * 0.3 * lit) },
      })
      m.held = false
    }
  }
  // Cones of light on forked stalks from the rim, kept from growing into one another.
  const cones = []
  for (let c = 0; c < o.cones; c++) {
    const a = a0 + Math.PI / 2 + (c % 2 ? Math.PI : 0) + rng.range(-0.6, 0.6), b = [Math.cos(a) * Rs * 0.8, Hs * 0.9, Math.sin(a) * Rs * 0.8], ph = c / o.cones, sway = H * 0.04
    // The stalks are stems on the saucer's own pivot, so saucer, stalks and the feet of the cones swell as one body; a stalk built as a
    // part beat by itself and its cone slid off the end. Each cone swings with the stalk where it sits.
    const fork = (p, d, l, r, lv) => {
      const near = dd => cones.some(c => dist(c.p, mad(p, dd, l + H * g.cone)) < (c.s + H * g.cone * 1.1) * 1.25 + H * 0.012)
      if (lv && near(d)) { const d2 = norm(add(d, mul(rng.dir(), 0.8))); if (near(d2)) return; d = d2 } const e = mad(p, d, l), mid = add(mad(p, d, l * 0.5), mul(rng.dir(), l * 0.08)); m.at(); m.root([0, 0, 0], UP, false); m.held = true; tube(m, [p, mid, e], { sides: ctx.sides(5), keepRoot: true, cap: 'round', radius: t => r * (1 - t * 0.3), paint: t => m.bind(0, 0).flex(sway, (lv + t) / 3, ph).skin(0.4, 0.5).ink(pal.stemAt(0.5 + lv * 0.15)).glow() }); m.held = false; if (lv >= 2 || (lv === 1 && rng.chance(0.4))) { const sz = H * g.cone * rng.range(0.7, 1.1); cones.push({ p: mad(e, d, sz), s: sz }); lampCone(ctx, m, e, d, sz, o, ph, sway, (lv + 1) / 3); return } for (const s of [-1, 1]) fork(e, norm(add(d, mul(around(d, rng.range(0, TAU)), 0.7 * s))), l * 0.75, r * 0.75, lv + 1) }
    fork(b, norm(add([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], mul(rng.dir(), 0.2))), H * rng.range(0.16, 0.26), H * 0.01, 0)
  }
}
