// The small parts matter adds: icicles, rime needles, lava drips, crystal clusters, bubbles, hanging drops.
// Each is written whole, then stick() gives every vertex it wrote the pivot, sway and ride of the one vertex it grows from,
// so it travels with that spot. A drop on a stem may also swing a little by itself, from 0 at its neck.
import { add, clamp, cross, dot, frame, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { turned } from '../core/shapes.js'

// Profiles grow along the direction given, from a closed point buried in the body, in units of the part's radius.
const NEEDLE = [[0, 0], [1, 0.5], [0.45, 2.4], [0, 4.2]]
const ICICLE = [[0, 0], [1, 0.4], [0.82, 1.5], [0.86, 2], [0.52, 3.4], [0.48, 3.9], [0.2, 5.6], [0, 7]]
const DRIP = [[0, 0], [0.75, 0.35], [0.46, 1.1], [0.52, 1.6], [0.86, 2.3], [0.96, 2.8], [0.7, 3.4], [0.28, 3.75], [0, 3.85]]
const DROP = [[0, 0], [0.4, 0.3], [0.17, 0.95], [0.22, 1.5], [0.78, 2.1], [1, 2.7], [0.8, 3.3], [0.38, 3.65], [0, 3.75]]
const BALL = [[0, -1], [0.71, -0.71], [1, 0], [0.71, 0.71], [0, 1]], BALL6 = [[0, -1], [0.5, -0.87], [0.87, -0.5], [1, 0], [0.87, 0.5], [0.5, 0.87], [0, 1]]
const DOWN = [0, -1, 0], UP = [0, 1, 0]

/** Every triangle of the plant as it stands, with an area table to pick points on its surface fairly. Long slivers are left out:
 *  their normals say little about the surface, and tools/joins.mjs cannot see what touches them. */
function surfaceOf(m, H) {
  const lists = [m.solid, m.veil, m.clear], T = (m.solid.length + m.veil.length + m.clear.length) / 3, tri = new Uint32Array(T * 3), kind = new Uint8Array(T), cdf = new Float64Array(T), P = m.posA, long = (H * 0.2) ** 2; let t = 0, sum = 0
  lists.forEach((L, k) => { for (let a = 0; a < L.length; a += 3, t++) {
    const A = L[a] * 3, B = L[a + 1] * 3, C = L[a + 2] * 3, ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2]
    const sliver = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, (ux - vx) ** 2 + (uy - vy) ** 2 + (uz - vz) ** 2) > long
    tri[t * 3] = L[a]; tri[t * 3 + 1] = L[a + 1]; tri[t * 3 + 2] = L[a + 2]; kind[t] = k; cdf[t] = sum += sliver ? 0 : Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2
  } })
  return { T, tri, kind, cdf, sum }
}
/** A point on the surface: { p, n, v host vertex, along, kind }. Thin surfaces turn their normal towards `face` (they show both sides). */
function pick(m, sf, rng, face) {
  const u = rng.next() * sf.sum; let lo = 0, hi = sf.T - 1; while (lo < hi) { const c = (lo + hi) >> 1; if (sf.cdf[c] < u) lo = c + 1; else hi = c }
  const t = lo, a = sf.tri[t * 3], b = sf.tri[t * 3 + 1], c = sf.tri[t * 3 + 2], r1 = Math.sqrt(rng.next()), r2 = rng.next(), w = [1 - r1, r1 * (1 - r2), r1 * r2], P = m.posA, N = m.norA, v = [a, b, c]
  const p = [0, 1, 2].map(k => P[a * 3 + k] * w[0] + P[b * 3 + k] * w[1] + P[c * 3 + k] * w[2]); let n = norm([0, 1, 2].map(k => N[a * 3 + k] * w[0] + N[b * 3 + k] * w[1] + N[c * 3 + k] * w[2]))
  if (sf.kind[t] === 1 && face && dot(n, face) < 0) n = mul(n, -1)
  // How far along its part the spot is: between the three corners when they otherwise move alike, so a part on a swinging arm swings
  // exactly as the skin under it does.
  const host = v[w[0] > w[1] ? (w[0] > w[2] ? 0 : 2) : (w[1] > w[2] ? 1 : 2)], R = m.rootA, B = m.bindA, S = m.skinA
  const skin = v.every(u => !R[u * 7 + 6] && (P[u * 3] - R[u * 7]) ** 2 + (P[u * 3 + 1] - R[u * 7 + 1]) ** 2 + (P[u * 3 + 2] - R[u * 7 + 2]) ** 2 < 1e-10)
  const sameBind = (i, j) => B[i * 4] === B[j * 4] && B[i * 4 + 1] === B[j * 4 + 1] && B[i * 4 + 2] === B[j * 4 + 2] && B[i * 4 + 3] === B[j * 4 + 3]
  const alike = (i, j) => { for (let k = 0; k < 7; k++) if (R[i * 7 + k] !== R[j * 7 + k]) return false; return sameBind(i, j) }
  const along = ((alike(a, b) && alike(a, c)) || (skin && sameBind(a, b) && sameBind(a, c))) ? S[a * 4 + 3] * w[0] + S[b * 4 + 3] * w[1] + S[c * 4 + 3] * w[2] : S[host * 4 + 3]
  return { p, n, v: host, along, kind: sf.kind[t], skin }
}
/** Give the vertices written since `from` the motion of the spot q grows from (its host vertex, at the spot's own along). swing > 0:
 *  a part hanging from a still stem also sways by itself, from 0 at the spot to its full swing at `length` away, with its own rhythm. */
function stick(m, q, from, swing = 0, length = 1, phase = 0) {
  const R = m.rootA, B = m.bindA, S = m.skinA, P = m.posA, v = q.v, p0 = q.p, own = swing > 0 && !R[v * 7 + 6] && !B[v * 4 + 2] && q.along < 0.004
  for (let i = from; i < m.n; i++) {
    if (q.skin) { R[i * 7] = P[i * 3]; R[i * 7 + 1] = P[i * 3 + 1]; R[i * 7 + 2] = P[i * 3 + 2]; R[i * 7 + 3] = 0; R[i * 7 + 4] = 1; R[i * 7 + 5] = 0; R[i * 7 + 6] = 0 }
    else for (let k = 0; k < 7; k++) R[i * 7 + k] = R[v * 7 + k]
    B[i * 4] = B[v * 4]; B[i * 4 + 1] = B[v * 4 + 1]
    if (own) { B[i * 4 + 2] = swing; S[i * 4 + 3] = clamp(Math.hypot(P[i * 3] - p0[0], P[i * 3 + 1] - p0[1], P[i * 3 + 2] - p0[2]) / length); B[i * 4 + 3] = phase }
    else { B[i * 4 + 2] = B[v * 4 + 2]; S[i * 4 + 3] = q.along; B[i * 4 + 3] = B[v * 4 + 3] }
  }
}
/** Cell offsets out to K cells, nearest shell first: [dx, dy, dz, shell]. */
const SHELLS = []
const shells = K => SHELLS[K] ??= Array.from({ length: K + 1 }, (_, k) => { const o = []; for (let dx = -k; dx <= k; dx++) for (let dy = -k; dy <= k; dy++) for (let dz = -k; dz <= k; dz++) if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) === k) o.push([dx, dy, dz, k]); return o }).flat()
/** Room round a spot. tools/tears.mjs compares every part vertex with the nearest vertex of another pivot, so matter keeps clear of
 *  whatever does not move as its host does: on a part, every other pivot; on a stem, other parts (stems are not compared with
 *  stems). Small and soft parts may lean on kin of their host (the other petals of one head: same sway, a pivot close by, as far
 *  along), which part only as the plant's own seams do. Crystals are big and rigid and never lean.
 *  fit(q, ext, gap) -> how far a part reaching ext from q.p must shrink to keep gap clear: 1 whole, 0 no room at all.
 *  Parts once placed join the map, so later ones keep clear of them too. Arrays are read fresh: the mesh grows as parts are added. */
function roomOf(m, H) {
  const id = [], keys = new Map(), cell = H * 0.03, grid = new Map(), key3 = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0
  // A cell keeps its part and stem vertices apart, and knows when they all share one pivot, so a search skips what cannot matter.
  const put = i => { const P = m.posA, h = key3(Math.floor(P[i * 3] / cell), Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell)); let c = grid.get(h); if (!c) grid.set(h, c = { own: id[i], mixed: false, part: [], stem: [] }); else if (c.own !== id[i]) c.mixed = true; (m.rootA[i * 7 + 6] ? c.part : c.stem).push(i) }
  const R0 = m.rootA, same = (i, j) => { for (let k = 0; k < 7; k++) if (R0[i * 7 + k] !== R0[j * 7 + k]) return false; return true }
  for (let i = 0; i < m.n; i++) { if (i && same(i, i - 1)) id[i] = id[i - 1]; else { const k = Array.prototype.join.call(R0.subarray(i * 7, i * 7 + 7)); id[i] = keys.get(k) ?? keys.set(k, keys.size).get(k) } put(i) }
  return {
    fit(q, ext, gap, lean = true, least = 0.45) {
      const P = m.posA, R = m.rootA, B = m.bindA, S = m.skinA, v = q.v, part = R[v * 7 + 6], me = id[v], f0 = B[v * 4], h0 = B[v * 4 + 1], a0 = S[v * 4 + 3], close = (H * 0.015) ** 2, reach = ext + gap, K = Math.ceil(reach / cell), cx = Math.floor(q.p[0] / cell), cy = Math.floor(q.p[1] / cell), cz = Math.floor(q.p[2] / cell), x = q.p[0], y = q.p[1], z = q.p[2]
      let best = reach, k = 0
      // Kin: sways with the host, pivots close by and sits as far along, so the two beat and breathe alike.
      const skinOf = o => (P[o * 3] - R[o * 7]) ** 2 + (P[o * 3 + 1] - R[o * 7 + 1]) ** 2 + (P[o * 3 + 2] - R[o * 7 + 2]) ** 2 < 1e-10
      const kin = o => B[o * 4] === f0 && B[o * 4 + 1] === h0 && R[o * 7 + 6] === part && Math.abs(S[o * 4 + 3] - a0) < 0.25 && (R[o * 7] - R[v * 7]) ** 2 + (R[o * 7 + 1] - R[v * 7 + 1]) ** 2 + (R[o * 7 + 2] - R[v * 7 + 2]) ** 2 < close
      // On a stem, skip vertices of the same stem (same phase, nearby flex, same kind) but keep clear of other stems (e.g. kelp fronds on a stipe).
      const sameStem = o => q.skin ? skinOf(o) : (!skinOf(o) && Math.abs(B[o * 4 + 2] - B[v * 4 + 2]) < 1e-4 && Math.abs(B[o * 4 + 1] - h0) < 0.01 && Math.abs(B[o * 4] - f0) < 0.12)
      const near = (list, stemCheck = false) => { for (let j = 0; j < list.length; j++) { const o = list[j]; if (id[o] === me || (lean && kin(o)) || (stemCheck && sameStem(o))) continue; const e = Math.hypot(P[o * 3] - x, P[o * 3 + 1] - y, P[o * 3 + 2] - z); if (e < best) best = e } }
      for (const [dx, dy, dz, s] of shells(K)) {
        if (s > k) { if (best <= k * cell) break; k = s }
        const cl = grid.get(key3(cx + dx, cy + dy, cz + dz)); if (!cl || (!cl.mixed && cl.own === me)) continue
        near(cl.part); near(cl.stem, !part)
      }
      const f = (best - gap) / ext; return f >= 1 ? 1 : f >= least ? f : 0
    },
    add(from, v) { for (let i = from; i < m.n; i++) { id[i] = id[v]; put(i) } },
  }
}
/** A crystal written facet by facet, so each face catches the light alone: s sides, a point (tip > 0) or a flat top. */
function gem(m, o, y, r, L, { sides = 6, tip = 1.1, flat = 1, twist = 0, paint }) {
  const f = frame(o, y), x = rotate(f.x, f.y, twist), z = cross(x, f.y), top = mad(o, f.y, L), apex = mad(o, f.y, L + r * tip)
  const ring = h => Array.from({ length: sides }, (_, i) => { const a = i / sides * TAU; return mad(mad(h, x, Math.cos(a) * r), z, Math.sin(a) * r * flat) }), lo = ring(o), hi = ring(top)
  const face = (pts, k) => { const nn = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), out = dot(nn, sub(pts[0], o)) < 0 ? mul(nn, -1) : nn; paint(k); const at = pts.map(p => m.v(p[0], p[1], p[2], out[0], out[1], out[2])); for (let i = 1; i < at.length - 1; i++) m.tri(at[0], at[i], at[i + 1]) }
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; face([lo[i], lo[j], hi[j], hi[i]], 0); if (tip > 0) face([hi[i], hi[j], apex], 1) }
  if (tip <= 0) face(hi, 1)
  face(lo.slice().reverse(), 0)
}

/** Grow the parts. Budget: a share of the plant's own triangles, nearly nothing below detail 0.3, never past the 320k limit. */
export function addParts(ctx, m, d, s) {
  const T0 = m.triangles, share = clamp((ctx.detail - 0.15) / 0.75) ** 1.3, budget = Math.max(0, Math.min(T0 * 0.13 * share, 318000 - T0)); if (budget < 30) return
  const water = ctx.water, want = { frost: d.frost, molten: d.molten * 0.6, crystal: d.crystal * 0.8, bubbly: d.bubbly, wet: water ? 0 : d.wet * 0.6 }, total = Math.max(1, Object.values(want).reduce((a, b) => a + b, 0))
  const H = ctx.height, sf = surfaceOf(m, H), P = m.posA, R = m.rootA, S = m.skinA, B = m.bindA, rng = ctx.fork('matter:parts').rng, lo = Math.max(3, ctx.sides(5)), o = s.o
  if (!(sf.sum > 0)) return
  const tipOf = v => R[v * 7 + 6] ? S[v * 4 + 3] : B[v * 4] * B[v * 4]
  // Size of the body at a vertex: a stem's own radius, else a share of the plant. Parts never outgrow what they sit on by much.
  const girth = v => R[v * 7 + 6] ? H * 0.012 : clamp(Math.hypot(P[v * 3] - R[v * 7], P[v * 3 + 1] - R[v * 7 + 1], P[v * 3 + 2] - R[v * 7 + 2]), H * 0.003, H * 0.05)
  const patch = (p, k) => smooth(-0.1, 0.35, noise(p[0] * k / H + o[0], p[1] * k / H + o[1], p[2] * k / H + o[2]))
  /** Place parts until `tris` are spent: weight(sample) 0..1 says how welcome a part is there, make(sample) writes it (or nothing).
   *  A part that would overrun its share is taken back, so a small plant gets few parts or none rather than one too many, and a
   *  crowded plant gives up early: after many spots without room, the rest will not have any either. */
  const scatter = (tris, face, weight, make) => {
    const end = m.triangles + tris; let placed = 0, failed = 0
    for (let tries = 0; m.triangles < end && tries < tris * 2 + 100 && failed < 60 + placed * 3; tries++) {
      const q = pick(m, sf, rng, face); if (rng.next() > weight(q)) continue
      const from = m.n, lens = [m.solid.length, m.veil.length, m.clear.length]; make(q, from)
      if (m.n === from) { failed++; continue }
      if (m.triangles > end) { m.n = from; m.solid.length = lens[0]; m.veil.length = lens[1]; m.clear.length = lens[2]; break }
      room.add(from, q.v); placed++
    }
  }
  const allot = k => budget * want[k] / total, room = roomOf(m, H), gap = H * 0.009, most = H * 0.075, fit = (q, ext, lean, least) => ext > most ? room.fit(q, most, gap, lean, least) * most / ext : room.fit(q, ext, gap, lean, least) // nothing reaches past 7.5% of the plant, so a search stays near
  m.at()

  if (want.frost) {
    const wind = norm([ctx.drift[0], 0, ctx.drift[2]]), into = mul(wind, -1), size = H * (0.002 + 0.003 * d.frost)
    // Rime needles: feathers of ice that grow into the wind from windward faces and edges.
    m.thin(false); scatter(allot('frost') * 0.22, into, q => smooth(-0.1, 0.7, dot(q.n, into)) * (0.45 + 0.55 * Math.max(q.kind === 1 ? 1 : 0, tipOf(q.v))) * patch(q.p, 7), (q, from) => {
      const dir = norm(add(add(mul(q.n, 0.55), mul(into, 0.9)), [rng.range(-0.25, 0.25), rng.range(-0.1, 0.3), rng.range(-0.25, 0.25)])), k0 = size * rng.range(0.6, 1.4), k = k0 * fit(q, k0 * 4.3); if (!k) return
      turned(m, mad(q.p, q.n, -k * 0.3), dir, k, NEEDLE, { sides: 3, paint: v => m.ink(RIME_TIP(v), 0.85 + v * 0.15).skin(0.45, 0.25, 0.08).glow() }); stick(m, q, from)
    })
    // Icicles: hang from undersides, longest from the tips, clear ice with rime at the root.
    m.glass(true); scatter(allot('frost') * 0.78, DOWN, q => smooth(-0.15, -0.75, q.n[1]) * (0.3 + 0.7 * tipOf(q.v)) * (q.p[1] > H * 0.12 ? 1 : 0), (q, from) => {
      const r0 = Math.min(Math.max(girth(q.v), H * 0.004) * 1.2, H * (0.004 + 0.01 * d.frost)) * rng.range(0.5, 1.2), r = Math.min(r0 * fit(q, r0 * 7.1), (q.p[1] - H * 0.02) / 7.2); if (r < r0 * 0.45) return
      turned(m, mad(q.p, UP, r * 0.4), norm([rng.range(-0.06, 0.06), -1, rng.range(-0.06, 0.06)]), r, ICICLE, { sides: lo, paint: v => m.ink(v < 0.15 ? [0.86, 0.92, 1] : [0.66, 0.82, 0.97], 1).skin(0.55 + v * 0.3, 1, 0.12).glow() }); stick(m, q, from)
    }); m.glass(false)
  }

  if (want.molten) {
    // Lava drips: a crust neck and a bulb of glowing lava, hanging from undersides near the tips.
    scatter(allot('molten'), DOWN, q => smooth(-0.1, -0.7, q.n[1]) * (0.25 + 0.75 * tipOf(q.v)) * (q.p[1] > H * 0.1 ? 1 : 0) * smooth(0.1, 0.4, d.molten * 2.6 - q.p[1] / H * 0.9), (q, from) => {
      const r0 = Math.min(Math.max(girth(q.v), H * 0.004) * 1.2, H * (0.005 + 0.008 * d.molten)) * rng.range(0.6, 1.2), r = Math.min(r0 * fit(q, r0 * 4), (q.p[1] - H * 0.02) / 4); if (r < r0 * 0.45) return
      turned(m, mad(q.p, UP, r * 0.35), DOWN, r, DRIP, { sides: Math.max(lo, ctx.sides(6)), paint: v => { const hot = smooth(0.25, 0.65, v); m.ink(mixc(s.crust, s.lava, hot), 1).skin(0.1, 0.25 + hot * 0.45, 0).glow(s.lava, hot * 0.95) } })
      stick(m, q, from, r * 1.2, r * 3.85, rng.next())
    })
  }

  if (want.crystal) {
    // Crystal clusters near joints (where parts meet what they grow from, as close as there is room), at tips, in patches over the
    // body and in a druse round the foot.
    const habit = s.habit, gl = ctx.fork('matter:gem').rng.chance(0.4) ? ctx.lit * 0.15 : 0
    m.glass(true); scatter(allot('crystal'), null, q => { const v = q.v, a = S[v * 4 + 3]; return Math.max(R[v * 7 + 6] ? smooth(0.15, 0, a) + smooth(0.88, 1, a) * 0.5 : smooth(0.08, 0, q.p[1] / H) * 0.8 + smooth(0.85, 1, B[v * 4]) * 0.4, 0.4 * patch(q.p, 3)) }, (q, from) => {
      const g = girth(q.v), b0 = H * (0.03 + 0.07 * d.crystal) * clamp(g / (H * 0.012), 0.6, 1.3) * rng.range(0.6, 1.15), base = b0 * fit(q, b0 * 1.35, false, 0.3); if (!base) return
      const axis = R[q.v * 7 + 6] ? norm([R[q.v * 7 + 3], R[q.v * 7 + 4], R[q.v * 7 + 5]]) : q.n, up = norm(add(q.n, mul(axis, 0.35))), count = rng.int(3, habit === 'cube' ? 5 : 7)
      for (let c = 0; c < count; c++) {
        const L = base * (c ? rng.range(0.35, 0.85) : 1), dir = norm(add(up, mul(rng.dir(), c ? 0.6 : 0.2))), r = L * (habit === 'needle' ? 0.11 : habit === 'cube' ? 0.42 : 0.26) * rng.range(0.8, 1.2), shade = rng.range(0.75, 1.2)
        const opts = habit === 'cube' ? { sides: 4, tip: 0, flat: 1 } : habit === 'blade' ? { sides: 4, tip: 1.6, flat: 0.35 } : { sides: 6, tip: 1.2, flat: 1 }
        gem(m, mad(q.p, dir, -r * (q.kind === 1 ? 0.15 : 0.6)), dir, r, habit === 'cube' ? r * 1.4 : L, { ...opts, twist: rng.range(0, TAU), paint: k => m.ink(s.gem.map(x => clamp(x * shade * (k ? 1.15 : 1))), 1).skin(0.35, 1, 0.25).glow(s.gem, k ? gl : 0) })
      }
      stick(m, q, from)
    }); m.glass(false)
  }

  if (want.bubbly) {
    // Bubbles: clusters on the surface (foam, spawn with an egg in each, or a few big soap bubbles), bubbles clinging inside clear
    // parts, and froth round the foot. Each sits half sunk in what it grows on, so it touches.
    const kind3 = s.foam, rs = { foam: [0.005, 0.011], spawn: [0.008, 0.016], soap: [0.014, 0.035] }[kind3].map(x => x * H * (0.7 + d.bubbly * 0.5)), sides = ctx.detail > 0.6 ? 7 : 5, prof = ctx.detail > 0.6 ? BALL6 : BALL
    const bubble = (q, from, r0, film, egg) => {
      if (!q.skin && !R[q.v * 7 + 6]) r0 = Math.min(r0, Math.max(girth(q.v) * 1.5, H * 0.008))
      if (egg) r0 = Math.min(r0, H * 0.014)
      const r = r0 * fit(q, r0 * 1.9); if (!r) return
      const c = mad(q.p, q.n, r * (q.kind === 1 ? 0.8 : 0.45)) // half sunk in flesh, only just touching a petal so it does not show through
      turned(m, c, q.n, r, prof, { sides, paint: () => m.ink(film, 1).skin(kind3 === 'soap' ? 0.95 : 0.88, 1, kind3 === 'soap' ? 0.9 : 0.35).glow() })
      if (egg) { m.glass(false); turned(m, c, q.n, r * 0.32, BALL, { sides: 4, paint: () => m.ink(ctx.pal.base.map(x => x * 0.6), 0.7).skin(0.3, 0.6).glow(ctx.pal.glow2, 0.35 * ctx.lit) }); m.glass(true) }
      stick(m, q, from)
    }
    const hasGlass = m.clear.length > 0, inner = hasGlass ? 0.18 : 0
    m.glass(true); scatter(allot('bubbly') * (0.8 - inner), UP, q => patch(q.p, 4.5) * (0.35 + 0.65 * smooth(-0.4, 0.6, q.n[1])) * (q.kind === 2 ? 0.3 : 1), (q, from) => bubble(q, from, rng.range(...rs) * (rng.chance(0.15) ? 1.6 : 1), s.film, kind3 === 'spawn'))
    if (inner) scatter(allot('bubbly') * inner, null, q => q.kind === 2 ? 1 : 0, (q, from) => { const r0 = H * rng.range(0.002, 0.005), r = r0 * fit(q, r0 * 2); if (!r) return; turned(m, mad(q.p, q.n, -r * 0.8), q.n, r, BALL, { sides: 5, paint: () => m.ink([0.92, 0.96, 1], 1).skin(0.55, 1, 0.4).glow() }); stick(m, q, from) })
    scatter(allot('bubbly') * 0.2, UP, q => q.p[1] < H * 0.05 && q.p[1] > 0 ? 1 : 0, (q, from) => bubble(q, from, H * rng.range(0.0025, 0.006), [0.9, 0.93, 0.95], false))
    m.glass(false)
  }

  if (want.wet) {
    // Drops: gather on undersides near the tips and hang by a neck, swaying a little on their own.
    m.glass(true); scatter(allot('wet'), DOWN, q => smooth(-0.1, -0.8, q.n[1]) * (0.2 + 0.8 * tipOf(q.v)) * (q.p[1] > H * 0.08 ? 1 : 0), (q, from) => {
      const r0 = Math.min(Math.max(girth(q.v), H * 0.004), H * (0.003 + 0.006 * d.wet)) * rng.range(0.6, 1.25), r = Math.min(r0 * fit(q, r0 * 3.9), (q.p[1] - H * 0.02) / 3.9); if (r < r0 * 0.45) return
      turned(m, mad(q.p, UP, r * 0.3), DOWN, r, DROP, { sides: lo, paint: v => m.ink(mixc(s.film, [0.8, 0.9, 0.97], 0.6), 1).skin(0.86, 1, 0.08).glow() })
      stick(m, q, from, r * 1.4, r * 3.75, rng.next())
    }); m.glass(false)
  }
}
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
const RIME_TIP = v => mixc([0.74, 0.84, 0.94], [0.95, 0.98, 1], v)
