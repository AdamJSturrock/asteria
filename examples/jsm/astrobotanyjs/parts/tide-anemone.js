// Anemones: a muscular ribbed column on a gripping foot, an oral disc, and whorls of arms that live in the current.
import { add, clamp, cross, curve, dirToLocal, GOLDEN, mad, mix, mul, norm, rotate, smooth, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { COVERS, onStems } from './covers.js'
import { ORGANS } from './organs.js'
import { bump, floorOf, headScale, mixc, out, shade, streamPath, UP } from './tide-kit.js'

export const ANEMONE_PLANS = { solitary: 3.4, cluster: 2.6, carpet: 1.3, tube: 1.6, tower: 1.5 }

/** One or many polyps. Each tip carries R, the radius of its disc. */
FORMS.polyps = (rng, g) => {
  const H = g.height, plan = g.plan ?? rng.weighted(ANEMONE_PLANS), G = new Grower(rng), girth = g.girth ?? 0.09, ts = g.tipSize ?? 1, foot = g.flare ?? 0.6
  const one = (p, az, tilt, L, rc, R, { waist = 0.12, top = 0.25, back = 0.6 } = {}) => {
    const side = [-Math.sin(az), 0, Math.cos(az)], l = G.limb(p, out(az, tilt), L, { r0: rc, r1: rc, steps: 16, wander: (g.wander ?? 0.2) * 0.4, bend: [side, -tilt * back], depth: 0 })
    const pf = 0.25 + foot * 0.65
    for (const n of l.nodes) { const u = n.u; n.r = rc * (1 + pf * Math.exp(-u * L / (rc * 0.9))) * (1 - waist * Math.sin(Math.PI * u) ** 1.5) * (1 + top * smooth(0.55, 1, u)) }
    const t = G.tips[G.tips.length - 1]; t.r = l.nodes[l.nodes.length - 1].r; t.R = Math.max(R, t.r * 1.25)
  }
  const az = rng.range(0, TAU), lean = (g.lean ?? 0.2) * 0.5
  if (plan === 'cluster') {
    const n = rng.int(3, 6)
    for (let i = 0; i < n; i++) {
      const a = az + i * GOLDEN + rng.range(-0.3, 0.3), k = i ? rng.range(0.5, 0.95) : 1, rc = H * girth * 0.55 * mix(0.7, 1, k), d = i ? rng.range(0.4, 1) * H * 0.06 : 0
      one([Math.cos(a) * d, 0, Math.sin(a) * d], a, i ? rng.range(0.25, 0.65) : lean, H * mix(0.18, 0.42, k), rc, rc * rng.range(1.7, 2.4) * ts, { back: rng.range(0.4, 0.9) })
    }
  } else if (plan === 'carpet') one([0, 0, 0], az, lean * 0.3, H * rng.range(0.035, 0.06), H * girth * 2.2, H * rng.range(0.4, 0.52) * ts, { waist: 0, top: 0.3 })
  else if (plan === 'tube') one([0, 0, 0], az, lean, H * rng.range(0.42, 0.62), H * girth * 0.38, H * girth * 0.38 * rng.range(2, 2.8) * ts, { waist: -0.05, top: 0.1 })
  else if (plan === 'tower') one([0, 0, 0], az, lean, H * rng.range(0.36, 0.5), H * girth * 0.72, H * rng.range(0.19, 0.26) * ts, { waist: 0.18, top: 0.35 })
  else { const L = H * rng.range(0.22, 0.42), rc = H * girth; one([0, 0, 0], az, lean, L, rc, Math.max(rc * rng.range(1.7, 2.6), H * 0.2) * ts, { waist: rng.range(0, 0.25), top: rng.range(0.1, 0.5) }) }
  // Clonal buds: small daughters thrown from the side of a tall column.
  if ((plan === 'solitary' || plan === 'tower') && rng.chance(0.4)) {
    const main = G.limbs[0], k = rng.int(2, 4)
    for (let i = 0; i < k; i++) {
      const q = G.at(main, rng.range(0.25, 0.7)), a = rng.range(0, TAU), side = [Math.cos(a), 0, Math.sin(a)], L = main.nodes[main.nodes.length - 1].len * rng.range(0.32, 0.5), rc = q.r * rng.range(0.3, 0.42)
      const l = G.limb(mad(q.p, side, -q.r * 0.3), norm(add(side, [0, 0.8, 0])), L, { r0: rc * 2.1, r1: rc, steps: 9, rise: 2.4, depth: 1, from: q, taper: 0.3 })
      const t = G.tips[G.tips.length - 1]; t.r = l.nodes[l.nodes.length - 1].r; t.R = rc * rng.range(1.8, 2.4)
    }
  }
  const sk = G.done(); sk.plan = plan; return sk
}

/** A muscular column: fine flutes, ring wrinkles, a scalloped foot. On a tube-anemone it is a papery sheath instead. */
STEMS.column = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal
  if (sk.plan === 'tube') return sheath(ctx, m, sk)
  const ribs = rng.int(18, 40), deep = rng.range(0.035, 0.09), rings = rng.range(26, 60), stripes = rng.chance(0.55) ? rng.int(3, 6) : 0, lobes = rng.int(7, 13), o = rng.range(0, 50)
  m.skin(0.45, 0.55)
  // Rings crowd on the flared foot, half as far apart where it is twice as wide as the waist, so neighbouring rings never swell
  // far apart as a breath climbs from the ground. Above the waist they keep their spacing.
  const graded = l => {
    const s = curve(l.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), (l.nodes.length - 1) * 3), w = s.reduce((b, q, j) => q[3] < s[b][3] ? j : b, 0), out = [s[0]]
    for (let j = 1, acc = 0; j < s.length; j++) if ((acc += j < w ? s[j][3] / s[w][3] : 1) >= 3 - 1e-6 || j === s.length - 1) { out.push(s[j]); acc -= 3 }
    return { ...l, nodes: out.map(q => ({ p: q.slice(0, 3), r: q[3], flex: q[4], phase: q[5], t: q[6] })) }
  }
  for (const l0 of sk.limbs) {
    const thin = l0.nodes[0].r < ctx.height * 0.02, l = thin ? l0 : graded(l0), many = Math.min(1, Math.sqrt(6 / sk.limbs.length)), k = thin ? 8 : Math.max(8, Math.round((l.depth ? ribs >> 1 : ribs) * many)), grounded = l.nodes[0].p[1] < 0.02 * ctx.height, L = l0.nodes[l0.nodes.length - 1].len - l0.nodes[0].len, r0 = l.nodes[0].r
    const footT = grounded ? Math.min(0.25, r0 * 0.6 / L) : 0, dense = thin ? 2 : 3, section = (a, t) => (1 - deep * Math.abs(Math.sin(a * k / 2)) ** 0.8) * (footT ? 1 + 0.14 * Math.sin(a * lobes + o) * smooth(footT, 0, t) : 1)
    limbTube(ctx, m, l, {
      sides: k * 3, dense,
      section,
      swell: (t, T) => 1 + 0.022 * Math.sin(T * rings + Math.sin(T * 7) * 2) * smooth(0.05, 0.3, t),
      color: (t, T, a) => {
        const g = Math.abs(Math.sin(a * k / 2)) ** 0.8, s = stripes ? smooth(0.55, 0.95, Math.cos(a * stripes + o)) : 0
        return shade(mixc(pal.stemAt(T), pal.rim, s * 0.35 * smooth(0.2, 0.8, T)), 1 - g * 0.32)
      },
    })
    // The pedal disc: the foot is closed underneath, lobes and ribs and all, in the same frame the column was drawn in. It moves as
    // the foot ring does (same pivot, axis and bind), or it would sway and breathe like the crown and slide out from under it.
    if (grounded) {
      const f = frames(curve(l.nodes.map(n => n.p), Math.max(4, Math.round((l.nodes.length - 1) * dense * ctx.fine))))[0], R0 = r0 * (1 + 0.022 * Math.sin(Math.sin(0) * 2)), n0 = l.nodes[0]
      surface(m, ctx.sides(k * 3), 1, (u, v) => { const a = u * TAU, q = R0 * section(a, 0) * (1 - v); return add(f.o, add(mul(f.x, Math.cos(a) * q), mul(f.z, Math.sin(a) * q))) }, { loop: true, flip: true, paint: () => m.root(f.o, l.dir ?? UP, false).bind(n0.flex, n0.phase).flex(0).ink(shade(pal.stemAt(0), 0.6), 0.4) })
    }
  }
}

/** The papery tube a tube-anemone lives in: ragged layers, fibres, mud at the foot. */
function sheath(ctx, m, sk) {
  const rng = ctx.rng, pal = ctx.pal, o = rng.range(0, 50), layers = rng.int(9, 16)
  m.skin(0.15, 0.2)
  for (const l of sk.limbs) {
    const dull = t => mixc(mixc(pal.base, pal.stem, 0.35 + 0.4 * t), [0.32, 0.28, 0.24], 0.35)
    limbTube(ctx, m, l, { sides: 28, dense: 3, section: (a, t) => 1 + 0.07 * fbm(Math.cos(a) * 2 + o, Math.sin(a) * 2, t * 14, 3), color: (t, T, a, p) => shade(dull(T), 0.75 + 0.3 * fbm(p[0] * 40, p[1] * 9, p[2] * 40, 2)) })
    // Ragged collars where old layers peel back.
    const fs = frames(l.nodes.map(n => n.p))
    for (let i = 0; i < layers; i++) {
      const t = mix(0.08, 0.97, (i + rng.range(0, 0.6)) / layers) ** 0.8, f = fs[Math.round(t * (fs.length - 1))], r = l.nodes[Math.round(t * (l.nodes.length - 1))].r, h = r * rng.range(0.6, 1.4), q = rng.range(0, 9)
      m.bind(l.nodes[Math.round(t * (l.nodes.length - 1))].flex, l.nodes[0].phase).flex(0)
      surface(m, ctx.k(24, 10), 3, (u, v) => {
        const a = u * TAU, rag = 1 + 0.25 * noise(Math.cos(a) * 3 + q, Math.sin(a) * 3, q) * v, rr = r * (0.97 + v * (0.18 + 0.12 * noise(a * 2 + q, 1, 1))) * rag, y = -v * h * 0.2 + h * v * 0.15
        return add(add(f.o, mul(f.y, y - h * 0.5 + v * h)), add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr)))
      }, { loop: true, thin: true, paint: (u, v) => m.ink(shade(dull(t), 0.7 + 0.35 * v), 0.6 + 0.4 * v).glow() })
    }
  }
}

/** Sticky warts in rows up the column, small at the waist and crowding under the disc. */
COVERS.verrucae = (ctx, m, sk) => {
  const pal = ctx.pal, rng = ctx.rng, rows = rng.int(14, 26), from = rng.range(0.3, 0.6), dens = ctx.g.coverDensity ?? 1, use = sk.limbs.filter(l => l.depth <= 1 && l.nodes[0].r > ctx.height * 0.02)
  // Rows of warts cost by length over size; thin the rows evenly when a plant has much more stem than a column.
  const est = use.reduce((a, l) => a + rows * (l.nodes[l.nodes.length - 1].len - l.nodes[0].len) * (1 - from) / (l.nodes[0].r * 0.14), 0), keep = Math.min(1, ctx.count(700 * dens) / Math.max(1, est))
  m.at().skin(0.5, 0.75)
  for (const l of use) {
    const fs = frames(l.nodes.map(n => n.p)), N = l.nodes.length - 1, at = t => { const f = t * N, i = Math.min(N - 1, Math.floor(f)); return [l.nodes[i], l.nodes[i + 1], f - i] }
    for (let j = 0; j < rows; j++) {
      if (rng.next() > (0.55 + dens * 0.3) * keep) continue
      let t = from + rng.range(0, 0.05)
      while (t < 0.97) {
        const [a, b, u] = at(t), r = mix(a.r, b.r, u), f = fs[Math.round(t * N)], k = r * mix(0.035, 0.075, smooth(from, 1, t)), ang = (j + (Math.round(t * 40) % 2) * 0.5) / rows * TAU
        const n = add(mul(f.x, Math.cos(ang)), mul(f.z, Math.sin(ang)))
        m.bind(mix(a.flex, b.flex, u), a.phase).flex(0)
        turned(m, mad(f.o, n, r * 0.95), n, k, [[1, 0], [1.05, 0.3], [0.8, 0.7], [0.3, 0.95], [0, 1]], { sides: ctx.sides(6), paint: v => m.ink(mixc(pal.stemAt(t), pal.tip, v * 0.6), 0.7 + 0.3 * v).glow(pal.glow2, v > 0.7 ? 0.2 * ctx.lit : 0) })
        t += k * 2.6 / (fs.length_ || 1)
      }
    }
  }
}

const STYLES = { taper: 2, bulb: 3, fork: 2, bead: 2.2, spiral: 2, ribbon: 1.4, plume: 1.6 }
/** Options drawn once per plant; plans and families pin what they need. */
export const anemoneOptions = (rng, g = {}, plan, pin = {}, heads = 1) => {
  const arm = rng.weighted(STYLES), many = { bulb: 0.62, ribbon: 0.6, fork: 0.6, spiral: 0.7, bead: 0.75, plume: 0.7 }[arm] ?? 1
  const o = {
    arm, n: Math.round((g.tendrils ?? 14) * rng.range(9, 14) * many), length: (g.tendrilLength ?? 1.2) * rng.range(0.55, 1.25), width: rng.range(0.03, 0.045) * (arm === 'bulb' ? 1.45 : arm === 'plume' ? 0.8 : 1),
    whorls: rng.int(2, 6), lay: rng.chance(0.6) ? 'whorl' : 'spiral', inner: rng.range(0.28, 0.55), outerLong: rng.chance(0.65),
    cup: rng.range(-0.04, 0.16), lip: rng.range(0.04, 0.07), drop: rng.range(0.08, 0.2), neck: rng.range(0, 0.06), bell: rng.range(1.3, 2.2),
    lobes: rng.chance(0.25) ? rng.int(3, 6) : 0, lobeDepth: rng.range(0.08, 0.22), ruffle: rng.chance(0.35) ? rng.range(0.03, 0.12) : 0, waves: rng.int(5, 10),
    stripes: rng.int(10, 30), acro: rng.chance(0.5) ? rng.int(1, 3) : 0, acroSize: rng.range(0.032, 0.05), banded: rng.chance(0.3) ? rng.int(3, 7) : 0, twoTone: rng.chance(0.5),
    sky: rng.range(0.25, 0.8), current: rng.range(0.35, 0.85), spread: rng.range(0.3, 0.9), sag: rng.range(0.1, 0.5), tilt0: rng.range(0.15, 0.5), tilt1: rng.range(1, 1.5), swirl: rng.chance(0.3) ? rng.range(0.25, 0.7) * rng.sign() : 0,
    curl: (g.curl ?? 0.6) * rng.range(-0.6, 1.8), pull: rng.range(1.4, 2.8), wob: rng.range(0.08, 0.2), mouth: rng.range(0.1, 0.15), slit: rng.range(0.45, 0.85), labial: 0, labialLength: 0.3, deep: rng.range(0, 0.7),
  }
  if (plan === 'carpet') Object.assign(o, { arm: rng.pick(['stub', 'stub', 'bulb', 'bead']), n: Math.round((g.tendrils ?? 14) * rng.range(14, 20)), length: rng.range(0.1, 0.17), width: rng.range(0.022, 0.03), drop: 0.05, margin: 0.03, inner: rng.range(0.2, 0.32), ruffle: rng.range(0.06, 0.13), waves: rng.int(5, 9), lobes: 0, cup: 0.04, sky: 0.15, current: 0.1, spread: 0.1, tilt0: 0.05, tilt1: 0.3, lay: 'spiral', acro: 0, curl: rng.range(-0.3, 0.6), swirl: 0, sag: 0 })
  if (plan === 'tower') Object.assign(o, { arm: rng.pick(['plume', 'taper', 'taper', 'fork']), n: Math.round((g.tendrils ?? 14) * rng.range(9, 13)), length: rng.range(0.3, 0.55), width: rng.range(0.016, 0.022), inner: rng.range(0.55, 0.72), lobes: rng.int(3, 6), lobeDepth: rng.range(0.22, 0.42), ruffle: rng.range(0.1, 0.22), waves: rng.int(4, 8), cup: rng.range(0.02, 0.1), lay: 'spiral', sky: rng.range(0.4, 0.8) })
  if (plan === 'tube') Object.assign(o, { arm: rng.pick(['taper', 'taper', 'ribbon', 'bead']), n: Math.round((g.tendrils ?? 14) * rng.range(3, 5)), length: (g.tendrilLength ?? 1.2) * rng.range(1.7, 2.7), width: rng.range(0.024, 0.034), inner: 0.86, whorls: rng.int(1, 2), lay: 'whorl', labial: rng.int(30, 60), labialLength: rng.range(0.25, 0.45), sky: rng.range(0.2, 0.55), current: rng.range(0.6, 1), sag: rng.range(0.2, 0.5), tilt1: rng.range(1.1, 1.5), acro: 0, lobes: 0, ruffle: 0, curl: rng.range(0, 0.8) })
  if (heads > 1) o.n = Math.max(40, Math.round(o.n * 1.6 / heads))
  return Object.assign(o, pin)
}

/** A whole anemone head on frame f: collar, oral disc with a mouth, acrorhagi, whorls of arms. R is the disc radius. */
export function anemoneHead(ctx, m, f, R, tip, o) {
  const { rng, pal } = ctx, lit = ctx.lit, up = dirToLocal(f, UP), drift = dirToLocal(f, ctx.drift), ph = rng.next(), seed = rng.range(0, 99), hs = headScale(ctx, R, o.own), fine = Math.sqrt(hs), floor = floorOf(f, R)
  const c = clamp((tip?.r ?? R * 0.5) / R * 1.04, 0.15, 0.92), L = o.lip, rm = o.mouth, hM = o.margin ?? Math.max(0.1, c * 0.9) + o.neck, hT = hM + 2 * L, hC = Math.max(c + 0.05, hT - o.cup)
  const discH = r => hC + (hT - hC) * clamp((r - rm) / (1 - rm)) ** 1.6
  const fl = o.flutes ?? 28, warp = (r, h, a, collar = 0) => {
    r *= 1 - collar * 0.035 * Math.abs(Math.sin(a * fl / 2)) ** 0.8
    const x = clamp((r - rm) / (1 - rm)), e = o.lobes ? 1 + o.lobeDepth * x * x * (Math.abs(Math.cos(a * o.lobes / 2 + ph * 6)) ** 0.7 - 0.6) : 1
    const y = h + o.ruffle * x ** 2.2 * (Math.sin(a * o.waves + ph * 6) + 0.4 * Math.sin(a * (o.waves * 2 + 1) + ph * 9)), s = mix(o.slit, 1, smooth(rm * 0.4, rm * 2.6, r))
    return [Math.cos(a) * r * e * s, y, Math.sin(a) * r * e]
  }
  // Profile: collar up from the column, over the margin, across the disc, over the lips and down the throat.
  const A = ctx.k(10 * fine, 4), B = ctx.k(8 * fine, 3), C = ctx.k(12 * fine, 4), E = ctx.k(8 * fine, 3), prof = []
  for (let i = 0; i < A; i++) { const s = i / A; prof.push({ r: c + (1 - c) * s ** o.bell, h: -o.drop + (hM + o.drop) * (1 - (1 - s) ** 1.5), z: 0, s }) }
  for (let i = 0; i <= B; i++) { const a = -Math.PI / 2 + i / B * Math.PI; prof.push({ r: 1 + Math.cos(a) * L, h: hM + L + Math.sin(a) * L, z: 1, s: i / B }) }
  for (let i = 1; i <= C; i++) { const r = mix(1, rm * 1.3, i / C); prof.push({ r, h: discH(r), z: 2, s: r }) }
  for (let i = 1; i <= E; i++) { const s = i / E, r = rm * 1.3 * (1 - s) ** 0.8; prof.push({ r, h: hC + 0.05 * Math.sin(Math.PI * Math.min(1, s * 1.6)) - 0.08 * smooth(0.6, 1, s), z: 3, s }) }
  m.at(f, R).flex(0)
  const nu = ctx.k(96 * fine, 16)
  surface(m, nu, prof.length - 1, (u, v) => { const q = prof[Math.round(v * (prof.length - 1))]; return warp(q.r, q.h, u * TAU, q.z === 0 ? 1 - q.s : 0) }, {
    loop: true, paint: (u, v, p) => {
      const q = prof[Math.round(v * (prof.length - 1))], a = u * TAU, cl = fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 2), st = Math.abs(Math.cos(a * o.stripes / 2 + cl))
      let col, ao = 1, g = 0
      if (q.z === 0) { col = shade(mixc(pal.stemAt(1), pal.backAt(0.5 + q.s * 0.4), smooth(0.3, 1, q.s)), 1 - 0.3 * (1 - q.s) * Math.abs(Math.sin(a * fl / 2)) ** 0.8); ao = 0.75 + 0.25 * q.s }
      else if (q.z === 1) col = mixc(pal.backAt(0.9), pal.discAt(0.95 + cl * 0.2), q.s)
      else if (q.z === 2) { const x = (q.s - rm) / (1 - rm); col = mixc(pal.discAt(0.25 + x * 0.6 + cl * 0.2), pal.rim, smooth(0.6, 1, st) * 0.45 * (o.twoTone ? 1 : 0.4)); col = shade(col, 0.7 + 0.3 * st); ao = 0.75 + 0.25 * x }
      else { col = mixc(pal.throat, shade(pal.base, 0.6), q.s ** 2); ao = 1 - q.s * 0.6; g = (1 - Math.abs(Math.cos(a))) ** 6 * 0.7 + q.s * 0.3 }
      m.ink(ctx.mark(col, m.world(p), 0.9), ao).skin(q.z === 0 ? 0.45 : 0.6, 0.55).glow(pal.glow, g * lit)
    },
  })
  const disc = (r, a) => { const p = warp(r, discH(r), a), e = 0.01, pr = warp(r + e, discH(r + e), a), pa = warp(r, discH(r), a + e / Math.max(r, 0.1)), n = norm(cross(sub3(pa, p), sub3(pr, p))); return { p, n: n[1] < 0 ? mul(n, -1) : n } }
  const lipAt = (a, b) => { const p = warp(1 + Math.cos(b) * L, hM + L + Math.sin(b) * L, a); return { p, n: norm([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]) } }

  // Acrorhagi: a dense rim of beads round the margin, below the arms.
  if (o.acro) {
    const k = o.acroSize, per = Math.round(TAU / (k * 1.9)), n = ctx.count(per * o.acro)
    m.skin(0.55, 0.7)
    for (let i = 0; i < n; i++) {
      const a = i / per * TAU + (Math.floor(i / per) % 2) * Math.PI / per, b = mix(-0.6, 0.35, (Math.floor(i / per) + 0.5) / o.acro) + rng.range(-0.08, 0.08), s = lipAt(a, b), kk = k * rng.range(0.75, 1.2) * (0.8 + 0.3 * noise(a * 2 + seed, 0, 0))
      turned(m, mad(s.p, s.n, -kk * 0.4), s.n, kk, PROFILES.bead, { sides: ctx.sides(7), paint: v => m.ink(pal.nubAt(0.25 + v * 0.75), 0.55 + 0.45 * v).glow(pal.glow2, v ** 3 * 0.45 * lit) })
    }
  }

  // Arms, whorl by whorl (or on a pinwheel), each with its own life.
  const n = ctx.count(o.n * hs), spots = []
  if (o.lay === 'spiral') for (let i = 0; i < n; i++) spots.push({ r: mix(o.inner, 0.95, Math.sqrt((i + 0.5) / n)), a: i * GOLDEN + ph * TAU, k: 0 })
  else {
    const W = o.whorls, wsum = Array.from({ length: W }, (_, k) => mix(0.95, o.inner, W > 1 ? k / (W - 1) : 0)).reduce((s, r) => s + r, 0)
    for (let k = 0; k < W; k++) { const r = mix(0.95, o.inner, W > 1 ? k / (W - 1) : 0), nk = Math.max(3, Math.round(n * r / wsum)); for (let i = 0; i < nk; i++) spots.push({ r, a: (i + (k % 2) * 0.5) / nk * TAU + ph * TAU, k }) }
  }
  for (const s of spots) arm(ctx, m, o, s, disc(s.r, s.a), { up, drift, lit, R, floor })
  if (o.labial) { const k = ctx.count(o.labial); for (let i = 0; i < k; i++) { const a = i / k * TAU + ph, r = rm * rng.range(1.5, 2.6); arm(ctx, m, { ...o, arm: 'taper', length: o.labialLength, width: o.width * 0.7, sky: 0.9, current: 0.2, spread: 0.2, tilt0: 0.1, tilt1: 0.4, curl: 1.2, sag: 0, banded: 0 }, { r, a, k: 1, inner: true }, disc(r, a), { up, drift, lit, R, floor }) } }
  m.at()
}
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

/** One arm in head space. */
function arm(ctx, m, o, s, base, { up, drift, lit, floor }) {
  const { rng, pal } = ctx, x = clamp((s.r - o.inner) / (0.95 - o.inner)), lf = s.inner ? 1 : o.outerLong ? mix(0.55, 1, x) : mix(1, 0.6, x)
  const len = o.length * lf * rng.range(0.82, 1.18) * (o.arm === 'stub' || o.arm === 'bulb' ? 0.75 + 0.5 * noise(Math.cos(s.a) * 2.5, Math.sin(s.a) * 2.5, s.r * 3) ** 2 + 0.25 : 1), w = o.width * mix(0.85, 1.12, lf) * rng.range(0.9, 1.1), oa = [Math.cos(s.a), 0, Math.sin(s.a)], ta = [-Math.sin(s.a), 0, Math.cos(s.a)]
  const tilt = mix(o.tilt0, o.tilt1, x) + rng.range(-0.12, 0.12), d0 = norm(add(add(mul(base.n, Math.cos(tilt)), mul(oa, Math.sin(tilt))), mul(ta, o.swirl)))
  const goal = norm(add(add(mul(up, o.sky * rng.range(0.7, 1.3)), mul(drift, o.current * (0.5 + len))), add(mul(oa, o.spread * (0.3 + x)), mul(up, -o.sag * len))))
  const style = o.arm, long = style === 'bead' || style === 'spiral' || style === 'ribbon', short = o.length < 0.25, steps = short ? ctx.k(style === 'bead' ? 10 : 7, 4) : ctx.k(long ? 24 : 15, 6), q = rng.range(0, 6), ph = s.a / TAU * 2 + s.k * 0.09 + rng.range(-0.04, 0.04)
  const curl = o.curl * rng.range(0.5, 1.3), axis = norm(cross(oa, up))
  const root = mad(base.p, base.n, -w * 0.6), sides = ctx.sides(style === 'stub' ? 7 : 6), amp = len * (style === 'stub' ? 0.25 : 0.45)
  const tone = o.twoTone && s.k % 2 ? 0.55 : 0, bands = o.banded
  const col = t => {
    let c = mixc(mixc(pal.threadAt(0.1 + t * 0.55), pal.discAt(0.55 + t * 0.35), tone), pal.leafAt(0.75), o.deep * (1 - t) ** 1.5)
    if (bands) c = mixc(c, shade(pal.rim, 0.55), smooth(0.6, 0.95, Math.sin(t * bands * Math.PI * 2)) * 0.6 * (1 - t))
    return c
  }
  const paint = (t, tipAt = 0.9, g = 0.6) => m.flex(amp, t, ph).skin(0.65, 0.55).ink(t > tipAt ? mixc(col(t), pal.tip, smooth(tipAt, 1, t)) : col(t), 0.45 + 0.55 * Math.min(1, t * 2.5)).glow(pal.glow2, smooth(tipAt - 0.05, 1, t) * g * lit)
  if (style === 'fork') {
    const split = rng.range(0.5, 0.68), main = streamPath(root, d0, len * split, { steps: Math.round(steps * split) + 2, goal, pull: o.pull, wob: o.wob, q, floor })
    tube(m, main, { sides, cap: 'none', radius: t => w * (1.05 - 0.3 * t), paint: t => paint(t * split, 2) })
    const e = main[main.length - 1], d = norm(add(e, mul(main[main.length - 2], -1))), k = rng.chance(0.3) ? 3 : 2, ax0 = norm(cross(d, rng.dir()))
    for (let i = 0; i < k; i++) {
      const dd = norm(add(d, mul(rotate(ax0, d, i / k * TAU), 0.75))), sub = streamPath(e, dd, len * (1 - split) * rng.range(0.9, 1.3), { steps: ctx.k(9, 4), goal, pull: o.pull, wob: o.wob, q: q + i, curl: curl * 0.7, curlAxis: axis, from: 0.3, floor })
      tube(m, sub, { sides: Math.max(3, sides - 1), cap: 'none', radius: t => w * (0.75 - 0.25 * t), paint: t => paint(split + (1 - split) * t, 0.85) })
      m.flex(amp, 1, ph); turned(m, sub[sub.length - 1], norm(add(sub[sub.length - 1], mul(sub[sub.length - 2], -1))), w * 0.9, PROFILES.ball, { sides: ctx.sides(6), paint: v => m.ink(mixc(col(1), pal.tip, 0.4 + v * 0.6), 0.85).glow(pal.glow2, 0.75 * lit) })
    }
    return
  }
  let pts = streamPath(root, d0, len, { steps, goal, pull: o.pull, wob: o.wob, q, curl, curlAxis: axis, floor })
  if (style === 'spiral') { const fs = frames(pts), turns = rng.range(1.8, 3.4) * (rng.chance(0.5) ? 1 : -1), hr = w * rng.range(1, 1.6); pts = fs.map(f => { const a = f.t * turns * TAU, r = hr * smooth(0, 0.15, f.t) * (1 - 0.4 * f.t); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }) }
  const radius = {
    taper: t => w * (1.1 - 0.75 * t ** 0.9),
    stub: t => w * (1.25 - 0.3 * t) * (1 + 0.25 * bump(t, 0.75, 0.2)),
    bulb: t => w * ((0.78 - 0.18 * t) + 0.95 * bump(t, 0.8, 0.11) - 0.18 * bump(t, 0.64, 0.05)),
    bead: t => w * (1 - 0.4 * t) * (0.55 + 0.6 * Math.abs(Math.sin(t * Math.PI * (5 + s.k % 3)))) ** 0.9,
    spiral: t => w * 0.72 * (1 - 0.45 * t),
    ribbon: t => w * 1.9 * (1 - 0.55 * t ** 1.4),
    plume: t => w * (1 - 0.6 * t),
  }[style] ?? (t => w * (1 - 0.7 * t))
  const flat = style === 'ribbon' ? 0.26 : 1, twist = style === 'ribbon' ? rng.range(4, 9) * rng.sign() : 0
  tube(m, pts, { sides: style === 'ribbon' ? Math.max(6, sides + 2) : sides, radius, flat, twist, section: style === 'ribbon' ? (a, t) => 1 + 0.12 * Math.sin(t * 38 + q) * Math.abs(Math.cos(a)) ** 4 : undefined, cap: 'round', paint: t => paint(t, style === 'bulb' ? 0.7 : style === 'stub' ? 0.6 : 0.88, style === 'bulb' || style === 'stub' ? 0.55 : 0.7) })
  if (style === 'plume') { // feathered: two ranks of fine pinnules
    const fs = frames(pts), k = ctx.count(8)
    for (let i = 0; i < k; i++) {
      // Each sways as the arm does where it sits: the tube's rings go by length along the arm (f.t), not by point count.
      const t = mix(0.2, 0.92, i / k), f = fs[Math.round(t * (fs.length - 1))], r = radius(t)
      for (const sd of [-1, 1]) { const d = norm(add(mul(f.x, sd), mul(f.y, 0.55))); m.flex(amp, f.t, ph); turned(m, mad(f.o, d, r * 0.5), d, r * 0.55, [[1, 0], [0.6, 3], [0, 6]], { sides: 3, paint: v => m.ink(mixc(col(f.t), pal.thread, v), 0.6 + 0.4 * v).glow(pal.glow2, v * 0.3 * lit) }) }
    }
  }
}

ORGANS.anemone = (ctx, m, f, R, tip) => anemoneHead(ctx, m, f, R, tip, ctx.once('anemone', rng => anemoneOptions(rng, ctx.g, undefined, ctx.family.anemone)))
