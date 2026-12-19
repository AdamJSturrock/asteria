// The mesh every part writes into. One vertex buffer, three index lists: solid, thin (petals, veils: drawn from both sides)
// and glass (jelly and clear skins: you see what is inside; skin's soft sets how clear it is).
//
// Brush state is sticky: set ink / glow / skin / bind / flex, then write vertices.
//   at(frame, scale)          local space of the part being written (organs grow along +y)
//   ink(rgb, ao)              linear colour and baked occlusion 0..1
//   glow(rgb, amount)         bioluminescence, amount 0..1
//   skin(soft, gloss, pearl)  soft: light passes through. gloss: wet highlight. pearl: iridescence
//   bind(flex, phase)         how far the stem this part sits on sways (0 rooted .. 1 crown) and its rhythm
//   root(point, axis, part)   the pivot a vertex grows from, opens round and shrinks back to. Set for you by at(frame), tube,
//                             turned and limbTube; call it yourself only for shapes written vertex by vertex. part: false for stems
//   flex(amount, along, phase) the part's own swing: how far its TIP may drift (local units), where this vertex is along it 0..1, rhythm 0..1
//   head(on)                  true: the parts that follow beat like a head wherever they are; false: they never beat; null: decide
//                             for me (a part sitting on a body beats, a long thin part rooted in the ground does not)
//   hyper(w, { at, slice, flat, eye }) the vertices that follow are points of a four-dimensional shape: w their fourth coordinate
//                             (local units), at the four-dimensional point they hang from (local), eye the distance of the eye along
//                             the fourth axis (metres, one per plant). Write positions through view4(). hyper(null) ends it
import { dirToWorld, toWorld } from './math.js'
import { ROLE } from '../motion.js'

const STRIDE = { pos: 3, nor: 3, ink: 4, glow: 4, skin: 4, bind: 4, root: 7, hyp: 5 }
const ID = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
/** Eigenvalues, largest first, of the symmetric matrix [[a, d, f], [d, b, e], [f, e, c]]: how far a cloud of points spreads each way. */
function spread(a, b, c, d, e, f) {
  const p1 = d * d + e * e + f * f, m = (a + b + c) / 3; if (p1 < 1e-30) return [a, b, c].sort((x, y) => y - x)
  const p = Math.sqrt(((a - m) ** 2 + (b - m) ** 2 + (c - m) ** 2 + 2 * p1) / 6), A = (a - m) / p, B = (b - m) / p, C = (c - m) / p, D = d / p, E = e / p, F = f / p
  const r = (A * (B * C - E * E) - D * (D * C - E * F) + F * (D * E - B * F)) / 2, phi = r <= -1 ? Math.PI / 3 : r >= 1 ? 0 : Math.acos(r) / 3
  const hi = m + 2 * p * Math.cos(phi), lo = m + 2 * p * Math.cos(phi + Math.PI * 2 / 3); return [hi, 3 * m - hi - lo, lo]
}

export class PlantMesh {
  constructor() {
    this.n = 0; this.cap = 4096
    for (const k in STRIDE) this[k + 'A'] = new Float32Array(this.cap * STRIDE[k])
    this.roleA = new Int8Array(this.cap).fill(-1); this.rootMeta = []; this.fallMeta = []
    this.solid = []; this.veil = []; this.clear = []; this.list = this.solid
    this.f = ID; this.k = 1
    this.c = [1, 1, 1, 1]; this.g = [0, 0, 0, 0]; this.s = [0.3, 0.4, 0, 0]; this.b = [0, 0, 0, 0]; this.r = [0, 0, 0, 0, 1, 0]; this.held = false; this.part = 0
    this.mood = 1; this.h4 = null; this.eye4 = 0; this.hyped = false
  }
  at(f = ID, scale = 1) { this.f = f; this.k = scale; this.held = f !== ID; return this.held ? this.root([0, 0, 0], [0, 1, 0], true) : (this.r = [0, 0, 0, 0, 1, 0], this.part = 0, this) }
  root(p, axis = [0, 1, 0], part = true) { const f = this.f, w = toWorld(f, [p[0] * this.k, p[1] * this.k, p[2] * this.k]), a = dirToWorld(f, axis), r = this.r; r[0] = w[0]; r[1] = w[1]; r[2] = w[2]; r[3] = a[0]; r[4] = a[1]; r[5] = a[2]; this.part = part ? 1 : 0; return this }
  ink(c, ao = 1) { const t = this.c; t[0] = c[0]; t[1] = c[1]; t[2] = c[2]; t[3] = ao; return this }
  glow(c, amount) { const t = this.g; if (!c || !amount) { t[3] = 0; return this } t[0] = c[0]; t[1] = c[1]; t[2] = c[2]; t[3] = amount; return this }
  skin(soft = 0.3, gloss = 0.4, pearl = 0) { const t = this.s; t[0] = soft; t[1] = gloss; t[2] = pearl; return this }
  bind(flex, phase) { this.b[0] = flex; this.b[1] = phase - Math.floor(phase); return this }
  flex(amount = 0, along = 0, phase = 0) { this.b[2] = amount * this.k; this.s[3] = along; this.b[3] = phase - Math.floor(phase); return this }
  thin(on = true) { this.list = on ? this.veil : this.solid; return this }
  glass(on = true) { this.list = on ? this.clear : this.solid; return this }
  /** Parts that follow: true beat like a head wherever they are, false never beat, null decided in finish(). Sticky. */
  head(on = true) { this.mood = on === true ? 2 : on === false ? 3 : 1; return this }
  /** Tag vertices [from, to) with an explicit organ role (ROLE.*). */
  markRole(from, role, to = this.n) { for (let i = Math.max(0, from), e = Math.min(to, this.n); i < e; i++) this.roleA[i] = role; return this }
  /** Tag vertices [from, to) as roots growing outward from foot (or trunk join when stilt is true), never swaying. */
  markRoot(from, foot, stilt = false, to = this.n) { if (to > from) { this.rootMeta.push({ from, to, foot: [foot[0], foot[1], foot[2]], stilt }); this.markRole(from, ROLE.ROOT, to) } return this }
  /** Register an animated falling-leaf vertex range { from, to, launch, land, slot, phase, speed, seed, birth }. */
  markFall(meta) { if (meta.to > meta.from) { this.fallMeta.push(meta); this.markRole(meta.from, ROLE.FALL, meta.to) } return this }
  /** Four-dimensional vertices from here on (see the header). slice: seen as slices (a ball turning out of our space shrinks to
   *  a point); flat: rigid, seen straight on without perspective (to hold sliced things); else rigid in perspective. Sticky;
   *  hyper(null) ends it. The eye is kept once given. */
  hyper(w, { at = null, slice = false, flat = false, eye } = {}) { if (eye) this.eye4 = eye; this.h4 = w === null || w === false ? null : { w: w * this.k, at: at && this.world(at), mode: slice ? 2 : flat ? 3 : 1 }; return this }
  /** Where a four-dimensional point (local units, fourth coordinate w) is seen at rest: perspective from the eye. Write that. */
  view4(p, w) { const e = this.eye4 / this.k, s = e > 0 ? e / Math.max(e - w, e * 0.2) : 1; return [p[0] * s, p[1] * s, p[2] * s] }
  /** Pivot given in world space, for a part drawn in its own frame but hung from somewhere else. */
  anchor(p, axis) { const r = this.r; r[0] = p[0]; r[1] = p[1]; r[2] = p[2]; r[3] = axis[0]; r[4] = axis[1]; r[5] = axis[2]; this.part = 1; return this }
  grow() {
    this.cap *= 2
    for (const k in STRIDE) { const a = new Float32Array(this.cap * STRIDE[k]); a.set(this[k + 'A']); this[k + 'A'] = a }
    const ra = new Int8Array(this.cap).fill(-1); ra.set(this.roleA); this.roleA = ra
  }
  /** Write a vertex in local space; returns its index. */
  v(x, y, z, nx, ny, nz) {
    if (this.n === this.cap) this.grow()
    const i = this.n++, f = this.f, k = this.k, p = i * 3, q = i * 4
    x *= k; y *= k; z *= k
    this.posA[p] = f.o[0] + f.x[0] * x + f.y[0] * y + f.z[0] * z; this.posA[p + 1] = f.o[1] + f.x[1] * x + f.y[1] * y + f.z[1] * z; this.posA[p + 2] = f.o[2] + f.x[2] * x + f.y[2] * y + f.z[2] * z
    this.norA[p] = f.x[0] * nx + f.y[0] * ny + f.z[0] * nz; this.norA[p + 1] = f.x[1] * nx + f.y[1] * ny + f.z[1] * nz; this.norA[p + 2] = f.x[2] * nx + f.y[2] * ny + f.z[2] * nz
    this.rootA.set(this.r, i * 7); this.rootA[i * 7 + 6] = this.part && this.mood; this.roleA[i] = -1
    if (this.h4) { const h = this.h4, a = h.at ?? [this.posA[p], this.posA[p + 1], this.posA[p + 2]], j = i * 5; for (let c = 0; c < 3; c++) this.hypA[j + c] = a[c] - this.posA[p + c]; this.hypA[j + 3] = h.w; this.hypA[j + 4] = h.mode; this.hyped = true }
    this.inkA.set(this.c, q); this.glowA.set(this.g, q); this.skinA.set(this.s, q); this.bindA.set(this.b, q)
    return i
  }
  tri(a, b, c) { this.list.push(a, b, c); return this }
  quad(a, b, c, d) { this.list.push(a, b, c, a, c, d); return this }
  world(p) { return toWorld(this.f, [p[0] * this.k, p[1] * this.k, p[2] * this.k]) }
  worldDir(v) { return dirToWorld(this.f, v) }
  get triangles() { return (this.solid.length + this.veil.length + this.clear.length) / 3 }
  /** Plain typed arrays, ready for a worker, three.js or the offline renderer. */
  finish() {
    const n = this.n, lo = n ? [1e9, 1e9, 1e9] : [0, 0, 0], hi = n ? [-1e9, -1e9, -1e9] : [0, 0, 0]
    for (let i = 0; i < n * 3; i++) { const a = i % 3, v = this.posA[i]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v }
    const height = Math.max(hi[1], 0.01), reach = height * 0.5
    const u8 = (a, m) => { const o = new Uint8Array(m); for (let i = 0; i < m; i++) { const x = a[i]; o[i] = x <= 0 ? 0 : x >= 1 ? 255 : x * 255 + 0.5 } return o }
    // Linear colour in 8 bits bands in the darks, so it is stored as its square root and squared in the material.
    const ink = new Float32Array(n * 4), glow = new Float32Array(n * 4), bind = new Uint16Array(n * 4)
    for (let i = 0; i < n * 4; i++) {
      const a = i & 3
      ink[i] = a < 3 ? Math.sqrt(Math.max(0, this.inkA[i])) : this.inkA[i]
      glow[i] = a < 3 ? Math.sqrt(Math.max(0, this.glowA[i])) : this.glowA[i]
    }
    const P = this.posA, R = this.rootA, B = this.bindA, S = this.skinA, G = this.glowA, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v))
    // Track which draw list each vertex belongs to, for organ role classification and leaf re-pivoting.
    const inSolid = new Uint8Array(n), inVeil = new Uint8Array(n), inClear = new Uint8Array(n)
    for (let t = 0; t < this.solid.length; t++) inSolid[this.solid[t]] = 1
    for (let t = 0; t < this.veil.length; t++) inVeil[this.veil[t]] = 1
    for (let t = 0; t < this.clear.length; t++) inClear[this.clear[t]] = 1
    // Explicit roots recorded by src/parts/roots.js (preserved even if a custom helper overwrote rootA afterward).
    const stiltV = new Uint8Array(n)
    for (const rm of this.rootMeta) {
      const end = Math.min(rm.to, n), fy = rm.stilt ? rm.foot[1] : 0
      for (let i = Math.max(0, rm.from); i < end; i++) {
        this.roleA[i] = ROLE.ROOT
        const j = i * 7; R[j] = rm.foot[0]; R[j + 1] = fy; R[j + 2] = rm.foot[2]; R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
        if (rm.stilt) stiltV[i] = 1; else B[i * 4] = 0
      }
    }
    // Pivot as a point in the plant's box, and its axis folded into one 16-bit number: sign bit is stem or part.
    const root = new Int16Array(n * 4), box = Math.max(0.01, Math.max(hi[0], -lo[0], hi[1], -lo[1], hi[2], -lo[2]) * 1.02)
    const pack = i => {
      const j = i * 7, x = R[j + 3], y = R[j + 4], z = R[j + 5], l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / l, v = z / l
      if (y < 0) { const a = u; u = (1 - Math.abs(v)) * (a < 0 ? -1 : 1); v = (1 - Math.abs(a)) * (v < 0 ? -1 : 1) }
      for (let k = 0; k < 3; k++) root[i * 4 + k] = Math.max(-32767, Math.min(32767, Math.round(R[j + k] / box * 32767)))
      const code = Math.round((u * 0.5 + 0.5) * 127) * 256 + Math.round((v * 0.5 + 0.5) * 255); root[i * 4 + 3] = R[j + 6] ? Math.max(1, code) : -Math.max(1, code)
    }
    for (let i = 0; i < n; i++) pack(i)
    // What each piece sits on. side and tall split the pivot's offset from the body under it into girth and length shares.
    // ride.w packs the ridden body's flex and birth (and beat low bits when riding a part); rise.w packs still, quiet, role,
    // vertex birth (separate from sway flex) and extra bits (beat high bits / parent shed flag / leaf-fall slot).
    const ride = new Int16Array(n * 4), rise = new Int16Array(n * 4), tol = height * 0.1, cell = height * 0.02, floor = height * 0.002
    const q = v => Math.max(-32767, Math.min(32767, Math.round(v / box * 32767)))
    const key3 = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0
    const hash = (list, size) => {
      const N = list.length, T = 1 << Math.ceil(Math.log2(Math.max(16, N * 2))), mask = T - 1, start = new Int32Array(T + 1), order = new Int32Array(N), slot = new Int32Array(N)
      for (let k = 0; k < N; k++) { const i = list[k], h = key3(Math.floor(P[i * 3] / size), Math.floor(P[i * 3 + 1] / size), Math.floor(P[i * 3 + 2] / size)) & mask; slot[k] = h; start[h + 1]++ }
      for (let b = 0; b < T; b++) start[b + 1] += start[b]
      const fill = start.slice(0, T); for (let k = 0; k < N; k++) order[fill[slot[k]]++] = list[k]
      return { start, order, mask, size }
    }
    // Part vertices group by their packed pivot; animated falling-leaf vertices stay outside the riding graph.
    const stemList = [], partList = [], groupOf = new Array(n), groups = [], byPoint = new Map()
    for (let i = 0; i < n; i++) {
      if (this.roleA[i] === ROLE.FALL) continue
      if (!R[i * 7 + 6]) { stemList.push(i); continue }
      partList.push(i)
      const k = ((root[i * 4] + 32768) * 65536 + root[i * 4 + 1] + 32768) * 65536 + root[i * 4 + 2] + 32768, w = root[i * 4 + 3]; let list = byPoint.get(k), g = list?.find(e => e.w === w)
      if (!g) { g = { first: i, verts: [], w, parentAt: -1 }; groups.push(g); list ? list.push(g) : byPoint.set(k, [g]) } groupOf[i] = g; g.verts.push(i)
    }
    const stems = hash(stemList, cell), parts = hash(partList, cell)
    // Stem pieces: the stem vertices of one surface.
    const span = new Int32Array(n), pieceOf = new Int32Array(n).fill(-1), pieces = []; for (let i = 0; i < n; i++) span[i] = i
    for (const L of [this.solid, this.veil, this.clear]) for (let t = 0; t < L.length; t += 3) {
      const a = L[t], b = L[t + 1], c = L[t + 2]
      if (this.roleA[a] === ROLE.FALL || (R[a * 7 + 6] && R[b * 7 + 6] && R[c * 7 + 6])) continue
      const loI = Math.min(a, b, c), hiI = Math.max(a, b, c); if (hiI > span[loI]) span[loI] = hiI
    }
    for (let i = 0, end = -1, k = -1; i < n; i++) {
      if (i > end) k = -1; if (span[i] > end) end = span[i]
      if (R[i * 7 + 6] || this.roleA[i] === ROLE.FALL) continue
      if (k < 0) { k = pieces.length; pieces.push({ id: k, first: i, verts: [], low: 1, parentAt: -1 }) }
      pieceOf[i] = k; pieces[k].verts.push(i); if (B[i * 4] < pieces[k].low) pieces[k].low = B[i * 4]
    }
    const small = height * 0.006; let fine = null
    const fineGrid = () => fine ??= hash(stemList, small)
    const nearest = ({ start, order, mask, size }, x, y, z, ok, reach = tol, prefer = null) => {
      const cx = Math.floor(x / size), cy = Math.floor(y / size), cz = Math.floor(z / size), shells = Math.ceil(reach / size), R2 = reach * reach; let best = R2, at = -1
      for (let k = 0; k <= shells; k++) {
        for (let dx = -k; dx <= k; dx++) for (let dy = -k; dy <= k; dy++) for (let dz = -k; dz <= k; dz += Math.abs(dx) === k || Math.abs(dy) === k ? 1 : 2 * k || 1) {
          const h = key3(cx + dx, cy + dy, cz + dz) & mask
          for (let j = start[h], e = start[h + 1]; j < e; j++) { const s = order[j]; let d = (P[s * 3] - x) ** 2 + (P[s * 3 + 1] - y) ** 2 + (P[s * 3 + 2] - z) ** 2; if (prefer && best > 0 && d < R2 && prefer(s)) d = 0; if (d < best && ok(s)) { best = d; at = s } }
        }
        if (at >= 0 && (prefer ? best === 0 : Math.sqrt(best) <= k * size)) break
      }
      return at
    }
    const stillOf = g => {
      if (g.still !== undefined) return g.still
      const mood = R[g.first * 7 + 6], j = g.first * 7; if (mood !== 1) return g.still = mood === 3
      let L = 0, m = [0, 0, 0], c = [0, 0, 0, 0, 0, 0]; const N = g.verts.length
      for (const i of g.verts) { L = Math.max(L, Math.hypot(P[i * 3] - R[j], P[i * 3 + 1] - R[j + 1], P[i * 3 + 2] - R[j + 2])); for (let k = 0; k < 3; k++) m[k] += P[i * 3 + k] / N }
      if (L < height * 0.12) return g.still = false
      for (const i of g.verts) { const x = P[i * 3] - m[0], y = P[i * 3 + 1] - m[1], z = P[i * 3 + 2] - m[2]; c[0] += x * x; c[1] += y * y; c[2] += z * z; c[3] += x * y; c[4] += y * z; c[5] += x * z }
      const [hiS, mid] = spread(...c); return g.still = mid < hiS * 0.05
    }
    const beatOf = (at, sway) => ((sway[1] - S[at * 4 + 3] * 0.22 - sway[0] * 0.15) % 1 + 1) % 1
    const split = (o, at) => { const t = at * 7, ax = [R[t + 3], R[t + 4], R[t + 5]], l = Math.hypot(...ax) || 1, h = (o[0] * ax[0] + o[1] * ax[1] + o[2] * ax[2]) / l, tall = ax.map(v => v / l * h); return [o.map((v, c) => v - tall[c]), tall] }
    const far = r => Math.hypot(...r.side) + Math.hypot(...r.tall)
    // Whether a stem piece has more than one pivot (a centre-line tube or skin-rooted surface, not one body swelling about a single point).
    const multiPivot = s => s.line ??= s.verts.some(i => R[i * 7] !== R[s.first * 7] || R[i * 7 + 1] !== R[s.first * 7 + 1] || R[i * 7 + 2] !== R[s.first * 7 + 2])
    const onto = (at, o, busy, whole = false) => {
      if (!R[at * 7 + 6]) {
        const body = pieces[pieceOf[at]], deep = solveStem(body, busy), sway = [B[at * 4], B[at * 4 + 1]], t = at * 7
        // A stem vertex rooted on its own skin (P === R) does not swell about its pivot; on a centre-line stem (one pivot per ring),
        // an offset along the limb between rings is not swelling either, only the radial share along P - R.
        const ux = P[at * 3] - R[t], uy = P[at * 3 + 1] - R[t + 1], uz = P[at * 3 + 2] - R[t + 2], thick = Math.hypot(ux, uy, uz), ol = Math.hypot(...o)
        let d = o
        if (thick < floor * 0.05) d = [0, 0, 0]
        else if (ol > 0 && multiPivot(body) && !whole) { const proj = o[0] * ux + o[1] * uy + o[2] * uz; if (Math.abs(proj) < ol * thick * 0.7 || ol > thick * 1.15) { const k = Math.max(-1.5, Math.min(1.5, proj / (thick * thick))); d = [ux * k, uy * k, uz * k] } }
        return deep && (deep.stem || far(deep) > Math.hypot(...d))
          ? { side: d.map((v, c) => v + deep.side[c]), tall: deep.tall, stem: deep.stem, flex: deep.flex, beat: deep.beat, quiet: deep.quiet, sway, bodyAt: deep.bodyAt }
          : { side: d, tall: [0, 0, 0], stem: true, flex: sway[0], beat: 0, quiet: false, sway, bodyAt: at }
      }
      const body = groupOf[at], deep = solve(body, busy), sway = deep ? deep.sway : [B[at * 4], B[at * 4 + 1]], [side, tall] = split(o, at)
      return deep && far(deep) > Math.hypot(...o)
        ? { side: side.map((v, c) => v + deep.side[c]), tall: tall.map((v, c) => v + deep.tall[c]), stem: deep.stem, flex: deep.flex, beat: deep.beat, quiet: deep.quiet, sway, bodyAt: deep.bodyAt }
        : { side, tall, stem: false, flex: sway[0], beat: beatOf(at, sway), quiet: stillOf(body), sway, bodyAt: at }
    }
    const solve = (g, busy) => {
      if (g.done !== undefined) return g.done
      if (busy.has(g)) return null
      busy.add(g); g.done = null
      const j = g.first * 7, x = R[j], y = R[j + 1], z = R[j + 2]
      if (y > floor) {
        let at = nearest(stems, x, y, z, s => this.roleA[s] !== ROLE.ROOT || stiltV[s])
        if (at < 0) at = nearest(parts, x, y, z, s => s < g.first && groupOf[s] !== g)
        if (at < 0) at = nearest(parts, x, y, z, s => groupOf[s] !== g)
        if (at >= 0) {
          g.parentAt = at
          if (!R[at * 7 + 6]) solveStem(pieces[pieceOf[at]], busy)
          const t = at * 7; g.done = onto(at, [x - R[t], y - R[t + 1], z - R[t + 2]], busy)
          if (B[at * 4 + 2] > 0 && g.verts.every(i => !B[i * 4 + 2])) g.done.swing = [B[at * 4 + 2], S[at * 4 + 3], B[at * 4 + 3]]
        }
      }
      busy.delete(g); return g.done
    }
    const solveStem = (s, busy) => {
      if (s.done !== undefined) return s.done
      if (busy.has(s)) return null
      busy.add(s); s.done = null
      // Grounded roots grow directly from their foot and ride nothing; stilts attach to the trunk at their upper pivot.
      if (this.roleA[s.first] === ROLE.ROOT) {
        if (stiltV[s.first]) {
          const j = s.first * 7, x = R[j], y = R[j + 1], z = R[j + 2]
          const at = nearest(stems, x, y, z, v => pieceOf[v] !== s.id && this.roleA[v] !== ROLE.ROOT && !busy.has(pieces[pieceOf[v]]), tol)
          if (at >= 0) {
            s.parentAt = at; solveStem(pieces[pieceOf[at]], busy)
            const t = at * 7, r = onto(at, [x - R[t], y - R[t + 1], z - R[t + 2]], busy)
            if (far(r) > height * 0.005) s.done = r
          }
        }
        busy.delete(s); return s.done
      }
      const base = []; let low = Infinity; for (const i of s.verts) if (B[i * 4] <= s.low + 0.02) { if (base.length < 6) base.push(i); if (P[i * 3 + 1] < low) low = P[i * 3 + 1] }
      if (low > height * 0.01) {
        let best = Infinity, at = -1, from = -1
        const look = (grid, ok, list, reach) => { for (const c of list) { const a = nearest(grid, P[c * 3], P[c * 3 + 1], P[c * 3 + 2], ok, Math.min(reach, Math.sqrt(best))); if (a < 0) continue; const d = (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2; if (d < best) { best = d; at = a; from = c } } return at >= 0 }
        const other = v => pieceOf[v] !== s.id && !busy.has(pieces[pieceOf[v]]) && this.roleA[v] !== ROLE.ROOT, below = v => other(v) && B[v * 4] <= s.low + 0.005, any = v => !busy.has(groupOf[v]) && stillOf(groupOf[v]), one = base.slice(0, 1)
        let mx = 0, my = 0, mz = 0; for (const i of base) { mx += P[i * 3]; my += P[i * 3 + 1]; mz += P[i * 3 + 2] }
        mx /= base.length; my /= base.length; mz /= base.length
        const c0 = base[0] * 7, r0 = Math.hypot(R[c0] - P[base[0] * 3], R[c0 + 1] - P[base[0] * 3 + 1], R[c0 + 2] - P[base[0] * 3 + 2])
        const own = r0 <= height * 0.05 && (multiPivot(s) || Math.hypot(mx - R[c0], my - R[c0 + 1], mz - R[c0 + 2]) < r0 * 0.75)
        if (own) { const x = R[c0], y = R[c0 + 1], z = R[c0 + 2], reach = Math.min(tol, Math.max(r0 * 4, cell)), pick = (grid, ok, prefer) => { const a = nearest(grid, x, y, z, ok, reach, prefer); if (a >= 0) { at = a; from = base[0]; best = 0 } return a >= 0 }, same = v => Math.abs(R[v * 7] - x) + Math.abs(R[v * 7 + 1] - y) + Math.abs(R[v * 7 + 2] - z) < floor * 0.05; pick(stems, below, same) || pick(stems, other) || pick(parts, any) }
        else look(fineGrid(), below, base, small * 2) || look(parts, any, base, cell) || look(stems, below, one, tol) || look(stems, other, one, tol) || look(parts, any, one, tol)
        if (at >= 0) {
          s.parentAt = at
          const t = at * 7, c = from * 7, j = s.first * 7
          if (R[t + 6]) solve(groupOf[at], busy); else solveStem(pieces[pieceOf[at]], busy)
          const at3 = [P[at * 3], P[at * 3 + 1], P[at * 3 + 2]], thick = Math.hypot(at3[0] - R[t], at3[1] - R[t + 1], at3[2] - R[t + 2]), body = !R[t + 6] && pieces[pieceOf[at]], dp = Math.hypot(R[j] - R[t], R[j + 1] - R[t + 1], R[j + 2] - R[t + 2])
          const smallV = verts => verts.every(i => Math.hypot(P[i * 3] - at3[0], P[i * 3 + 1] - at3[1], P[i * 3 + 2] - at3[2]) <= thick)
          const keep = body && !body.moved && (dp < thick * 0.25 || dp < floor * 0.05) && smallV(s.verts) && (dp < thick * 0.25 && (body.thick ??= solid(body.verts)) || dp < floor * 0.05 && (Math.abs(B[s.first * 4] - B[at * 4]) < 0.005 && Math.abs(B[s.first * 4 + 1] - B[at * 4 + 1]) < 0.005 || smallV(body.verts) && nearest(stems, P[from * 3], P[from * 3 + 1], P[from * 3 + 2], v => spot(v) === spot(s.first) && (pieces[pieceOf[v]].thick ??= solid(pieces[pieceOf[v]].verts)), cell) >= 0))
          if (best <= cell * cell && !keep && Math.hypot(R[c] - P[from * 3], R[c + 1] - P[from * 3 + 1], R[c + 2] - P[from * 3 + 2]) > height * 0.05 && s.verts.every(i => R[i * 7] === R[j] && R[i * 7 + 1] === R[j + 1] && R[i * 7 + 2] === R[j + 2])) {
            const a = R[t + 6] ? [R[t + 3], R[t + 4], R[t + 5]] : [0, 0, 0], l = Math.hypot(...a) || 1, h = ((P[from * 3] - R[t]) * a[0] + (P[from * 3 + 1] - R[t + 1]) * a[1] + (P[from * 3 + 2] - R[t + 2]) * a[2]) / (l * l)
            for (const i of s.verts) { for (let k = 0; k < 3; k++) R[i * 7 + k] = R[t + k] + a[k] * h; for (let k = 3; k < 6; k++) R[i * 7 + k] = R[t + k] }
            s.moved = true
          }
          if (!s.moved && !R[t + 6] && s.verts.every(i => Math.abs(R[i * 7] - R[t]) + Math.abs(R[i * 7 + 1] - R[t + 1]) + Math.abs(R[i * 7 + 2] - R[t + 2]) < floor * 0.05)) s.keepHost = true
          {
            const whole = !s.moved && !keep && Math.hypot(R[c] - R[t], R[c + 1] - R[t + 1], R[c + 2] - R[t + 2]) > thick * 1.15 && s.verts.every(i => R[i * 7] === R[j] && R[i * 7 + 1] === R[j + 1] && R[i * 7 + 2] === R[j + 2])
            const r = onto(at, [R[c] - R[t], R[c + 1] - R[t + 1], R[c + 2] - R[t + 2]], busy, whole), f0 = B[from * 4], df = r.sway[0] - f0, dph = r.sway[1] - B[from * 4 + 1]; if (!r.stem) r.grows = true
            if (Math.abs(dph) > 0.01 && Math.abs(dph) < 0.2 && s.verts.every(i => B[i * 4 + 1] + dph >= 0 && B[i * 4 + 1] + dph < 1)) for (const i of s.verts) B[i * 4 + 1] += dph
            if (Math.abs(df) > 0.02 && Math.abs(df) < 0.15) for (const i of s.verts) B[i * 4] = f0 < 1 ? clamp(r.sway[0] + (B[i * 4] - f0) * (1 - r.sway[0]) / (1 - f0)) : r.sway[0]
            if (Math.hypot(...r.side) + Math.hypot(...r.tall) > height * 0.005) s.done = r
          }
        }
      }
      // Small stick-on pieces (matter crystals/drops, relic crust) planted low or on a root copy their host vertex's pivot.
      if (s.parentAt < 0 && s.verts.length <= 400) {
        const j = s.first * 7
        if (s.verts.every(i => Math.abs(R[i * 7] - R[j]) + Math.abs(R[i * 7 + 1] - R[j + 1]) + Math.abs(R[i * 7 + 2] - R[j + 2]) < floor * 0.05)) {
          const host = nearest(stems, P[s.first * 3], P[s.first * 3 + 1], P[s.first * 3 + 2], v => v < s.first && pieceOf[v] !== s.id && Math.abs(R[v * 7] - R[j]) + Math.abs(R[v * 7 + 1] - R[j + 1]) + Math.abs(R[v * 7 + 2] - R[j + 2]) < floor * 0.05, cell * 1.5)
          if (host >= 0) {
            s.parentAt = host; s.keepHost = true
            const p = pieces[pieceOf[host]]
            if (!busy.has(p)) s.done = solveStem(p, busy)
          }
        }
      }
      busy.delete(s); return s.done
    }
    const solid = verts => {
      const v0 = verts[0] * 7, N = this.norA; let out = 0
      if (verts.some(i => R[i * 7] !== R[v0] || R[i * 7 + 1] !== R[v0 + 1] || R[i * 7 + 2] !== R[v0 + 2])) return true
      for (const i of verts) if (N[i * 3] * (P[i * 3] - R[v0]) + N[i * 3 + 1] * (P[i * 3 + 1] - R[v0 + 1]) + N[i * 3 + 2] * (P[i * 3 + 2] - R[v0 + 2]) > 0) out++
      return out >= verts.length * 0.9
    }
    const spot = i => ((q(R[i * 7]) + 32768) * 65536 + q(R[i * 7 + 1]) + 32768) * 65536 + q(R[i * 7 + 2]) + 32768
    for (const s of pieces) { solveStem(s, new Set()); if (s.moved) { pack(s.verts[0]); for (const i of s.verts) root.set(root.subarray(s.verts[0] * 4, s.verts[0] * 4 + 4), i * 4) } }
    for (const g of groups) {
      const r = solve(g, new Set())
      if (r) for (const i of g.verts) { B[i * 4] = r.sway[0]; B[i * 4 + 1] = r.sway[1]; if (r.swing) { B[i * 4 + 2] = r.swing[0]; S[i * 4 + 3] = r.swing[1]; B[i * 4 + 3] = r.swing[2] } }
    }
    // Classify organ roles per piece/group so age, seasons and death act cleanly on every family without editing family files.
    const role = new Uint8Array(n), ridden = new Set()
    for (const s of pieces) if (s.done && s.done.bodyAt >= 0 && R[s.done.bodyAt * 7 + 6]) ridden.add(groupOf[s.done.bodyAt])
    for (const g of groups) if (g.done && g.done.bodyAt >= 0 && R[g.done.bodyAt * 7 + 6]) ridden.add(groupOf[g.done.bodyAt])
    let thinPartGroups = 0
    for (const g of groups) {
      if (this.roleA[g.first] >= 0 || ridden.has(g)) continue
      let vc = 0, cc = 0; for (const i of g.verts) { if (inVeil[i]) vc++; if (inClear[i]) cc++ }
      if (vc >= g.verts.length * 0.35 && cc === 0) thinPartGroups++
    }
    for (const s of pieces) {
      // Explicit root range (also catches seal() cap center vertices appended onto the same root piece).
      let rootV = -1
      for (const i of s.verts) if (this.roleA[i] === ROLE.ROOT) { rootV = i; break }
      if (rootV >= 0) {
        const isStilt = !!stiltV[rootV], rj = rootV * 7
        s.role = ROLE.ROOT; s.stilt = isStilt
        for (const i of s.verts) {
          role[i] = ROLE.ROOT
          if (this.roleA[i] !== ROLE.ROOT) {
            const j = i * 7; for (let k = 0; k < 7; k++) R[j + k] = R[rj + k]
            if (isStilt) stiltV[i] = 1; else B[i * 4] = 0
            pack(i)
          }
        }
        continue
      }
      const ex = this.roleA[s.first]
      if (ex >= 0) { s.role = ex; s.stilt = false; for (const i of s.verts) role[i] = ex; continue }
      if (s.keepHost) continue // inherit host piece's role in the second pass below
      let minY = 1e9, maxY = -1e9, maxF = 0, minH = 1e9, maxH = 0, vc = 0, sc = 0, cc = 0, fx = 0, fz = 0
      for (const i of s.verts) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], h = Math.hypot(x, z)
        if (y < minY) minY = y; if (y > maxY) maxY = y; if (B[i * 4] > maxF) maxF = B[i * 4]
        if (h < minH) { minH = h; fx = x; fz = z } if (h > maxH) maxH = h
        if (inVeil[i]) vc++; if (inSolid[i]) sc++; if (inClear[i]) cc++
      }
      let rKind = ROLE.STEM
      if (maxY < height * 0.12 && minY < -height * 0.025) {
        rKind = ROLE.TUBER
      } else if (maxF <= 0.005 && minY >= -height * 0.02 && minY < height * 0.025 && maxY < height * 0.18 && minH < height * 0.2 && maxH > Math.max(maxY * 1.4, height * 0.075) && vc === 0 && cc === 0) {
        rKind = ROLE.ROOT
      } else if (vc >= s.verts.length * 0.5 && sc === 0 && cc === 0 && minY >= -height * 0.01) {
        rKind = ROLE.LEAF
      }
      s.role = rKind
      if (rKind === ROLE.ROOT) {
        // Auto-detected above-ground root flare: pivot at foot on y = 0, zero sway, horizontal along 0..1 from trunk outward.
        const ox = minH < height * 0.08 ? 0 : fx, oz = minH < height * 0.08 ? 0 : fz
        let dMin = 1e9, dMax = 0, hasAl = false
        for (const i of s.verts) { const d = Math.hypot(P[i * 3] - ox, P[i * 3 + 2] - oz); if (d < dMin) dMin = d; if (d > dMax) dMax = d; if (S[i * 4 + 3] > 0.01) hasAl = true }
        const spanD = Math.max(1e-4, dMax - dMin)
        for (const i of s.verts) {
          const j = i * 7; R[j] = ox; R[j + 1] = 0; R[j + 2] = oz; R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0; B[i * 4] = 0
          if (!hasAl) S[i * 4 + 3] = clamp((Math.hypot(P[i * 3] - ox, P[i * 3 + 2] - oz) - dMin) / spanD)
          pack(i)
        }
        s.done = null; s.stilt = false
      }
      for (const i of s.verts) role[i] = rKind
    }
    // Stick-on stem pieces (matter crystals/bubbles/icicles, relic moss/fungi) inherit their host surface's role.
    for (const s of pieces) {
      if (s.role !== undefined) continue
      const p = s.parentAt >= 0 ? pieces[pieceOf[s.parentAt]] : null
      s.role = p?.role ?? ROLE.STEM; s.stilt = !!p?.stilt
      if (s.role === ROLE.ROOT && s.parentAt >= 0) {
        const rj = s.parentAt * 7
        for (const i of s.verts) {
          for (let k = 0; k < 7; k++) R[i * 7 + k] = R[rj + k]
          if (!s.stilt) B[i * 4] = 0
          if (S[i * 4 + 3] === 0 && S[s.parentAt * 4 + 3] > 0) S[i * 4 + 3] = S[s.parentAt * 4 + 3]
          pack(i)
        }
        s.done = p.done
      }
      for (const i of s.verts) role[i] = s.role
    }
    for (const g of groups) {
      const ex = this.roleA[g.first]
      if (ex >= 0) { g.role = ex; for (const i of g.verts) role[i] = ex; continue }
      let vc = 0, cc = 0, softSum = 0, glowSum = 0, maxR = 0, minY = 1e9, maxY = -1e9
      const rj = g.first * 7, rx = R[rj], ry = R[rj + 1], rz = R[rj + 2]
      for (const i of g.verts) {
        if (inVeil[i]) vc++; if (inClear[i]) cc++
        softSum += S[i * 4]; glowSum += G[i * 4 + 3]
        const y = P[i * 3 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y
        const d = Math.hypot(P[i * 3] - rx, y - ry, P[i * 3 + 2] - rz); if (d > maxR) maxR = d
      }
      const len = g.verts.length || 1, avgSoft = softSum / len, avgGlow = glowSum / len, quiet = stillOf(g), host = ridden.has(g)
      let rKind = ROLE.STEM
      if (maxY < height * 0.12 && minY < -height * 0.025) rKind = ROLE.TUBER
      else if (vc >= len * 0.35 && cc === 0 && !host) rKind = thinPartGroups <= 12 && (avgSoft >= 0.74 || avgGlow >= 0.35) ? ROLE.FLOWER : ROLE.LEAF
      else if (maxR < height * 0.045 && vc === 0 && avgGlow >= 0.48 && !quiet && !host) rKind = ROLE.SPORE
      else if (!quiet || cc > 0) rKind = ROLE.FLOWER
      g.role = rKind
      for (const i of g.verts) role[i] = rKind
    }
    // Monotonic graph-distance birth separate from sway flex: stems lead, branches follow, leaves/flowers/fruit come after what
    // they sit on, roots grow outward from their foot, tubers swell late, and nothing exists in mid-air before its parent.
    const isFree = lo[1] > height * 0.02, groundY = isFree ? -1e9 : height * 0.008
    let anchorPiece = null, anchorGroup = null
    if (isFree) {
      for (const s of pieces) if (s.role !== ROLE.ROOT && (!anchorPiece || s.verts.length > anchorPiece.verts.length)) anchorPiece = s
      if (!anchorPiece) for (const g of groups) if (!anchorGroup || g.verts.length > anchorGroup.verts.length) anchorGroup = g
    }
    // Build CSR vertex adjacency across triangles for shortest-path growth along every stem surface.
    const deg = new Int32Array(n)
    for (const L of [this.solid, this.veil, this.clear]) for (let t = 0; t < L.length; t += 3) {
      const a = L[t], b = L[t + 1], c = L[t + 2]; if (this.roleA[a] === ROLE.FALL) continue
      deg[a] += 2; deg[b] += 2; deg[c] += 2
    }
    const adjHead = new Int32Array(n + 1); for (let i = 0; i < n; i++) adjHead[i + 1] = adjHead[i] + deg[i]
    const adjList = new Int32Array(adjHead[n]), adjPos = adjHead.slice(0, n)
    for (const L of [this.solid, this.veil, this.clear]) for (let t = 0; t < L.length; t += 3) {
      const a = L[t], b = L[t + 1], c = L[t + 2]; if (this.roleA[a] === ROLE.FALL) continue
      adjList[adjPos[a]++] = b; adjList[adjPos[a]++] = c
      adjList[adjPos[b]++] = a; adjList[adjPos[b]++] = c
      adjList[adjPos[c]++] = a; adjList[adjPos[c]++] = b
    }
    // Coarse spatial hash for fallback parent lookup (4 shells max instead of 23).
    const coarse = height * 0.12; let cStems = null, cParts = null
    const findSupport = (x, y, z, skipPiece, skipGroup) => {
      const rBig = height * 0.45, okS = v => pieceOf[v] !== skipPiece && role[v] !== ROLE.ROOT && role[v] !== ROLE.TUBER
      const okP = v => groupOf[v] !== skipGroup && role[v] !== ROLE.ROOT && role[v] !== ROLE.TUBER
      let at = nearest(cStems ??= hash(stemList, coarse), x, y, z, v => okS(v) && P[v * 3 + 1] <= y + height * 0.02, rBig)
      if (at < 0) at = nearest(cParts ??= hash(partList, coarse), x, y, z, v => okP(v) && P[v * 3 + 1] <= y + height * 0.02, rBig)
      if (at < 0) at = nearest(cStems, x, y, z, okS, rBig)
      if (at < 0) at = nearest(cParts, x, y, z, okP, rBig)
      return at
    }
    const birth = new Float32Array(n), distA = new Float64Array(n), predA = new Int32Array(n), settled = new Int32Array(n); let stamp = 0
    const hV = [], hD = []
    const hPush = (v, d) => {
      let i = hV.length; hV.push(v); hD.push(d)
      while (i > 0) { const p = (i - 1) >> 1; if (hD[p] <= d) break; hV[i] = hV[p]; hD[i] = hD[p]; i = p }
      hV[i] = v; hD[i] = d
    }
    const hPop = () => {
      const v = hV[0], d = hD[0], lv = hV.pop(), ld = hD.pop(), len = hV.length
      if (len) {
        let i = 0
        while (true) {
          let l = i * 2 + 1, r = l + 1, m = i
          if (l < len && hD[l] < ld) m = l
          if (r < len && hD[r] < (m === i ? ld : hD[m])) m = r
          if (m === i) break
          hV[i] = hV[m]; hD[i] = hD[m]; i = m
        }
        hV[i] = lv; hD[i] = ld
      }
      return [v, d]
    }
    const birthOf = (v, vis) => {
      if (v < 0 || v >= n) return 0
      if (!R[v * 7 + 6]) {
        const s = pieces[pieceOf[v]]
        if (s && !s.birthDone) { if (vis.has(s)) return clamp((P[v * 3 + 1] - lo[1]) / height * 0.48, 0.08, 0.65); computeStemBirth(s, vis) }
      } else {
        const g = groupOf[v]
        if (g && !g.birthDone) { if (vis.has(g)) return clamp((P[v * 3 + 1] - lo[1]) / height * 0.48, 0.08, 0.65); computePartBirth(g, vis) }
      }
      return birth[v]
    }
    const computeStemBirth = (s, vis) => {
      if (s.birthDone || vis.has(s)) return
      vis.add(s)
      if (s.keepHost && s.parentAt >= 0) {
        const hb = birthOf(s.parentAt, vis)
        for (const i of s.verts) birth[i] = hb
        s.birthDone = true; vis.delete(s); return
      }
      if (s.role === ROLE.ROOT) {
        let rs = 0.02
        if (s.stilt) {
          const fy = R[s.first * 7 + 1]
          rs = s.parentAt >= 0 ? Math.min(0.85, birthOf(s.parentAt, vis) + 0.02) : clamp((fy - lo[1]) / height * 0.45, 0.05, 0.42)
        }
        for (const i of s.verts) birth[i] = rs
        s.birthDone = true; vis.delete(s); return
      }
      if (s.role === ROLE.TUBER) { for (const i of s.verts) birth[i] = 0.08; s.birthDone = true; vis.delete(s); return }
      let minY = 1e9, lowV = s.verts[0], minF = 1e9, lowFV = s.verts[0]
      for (const i of s.verts) { const y = P[i * 3 + 1]; if (y < minY) { minY = y; lowV = i } if (B[i * 4] < minF) { minF = B[i * 4]; lowFV = i } }
      const grounded = (!isFree && minY <= groundY) || s === anchorPiece
      let baseB = 0
      if (!grounded) {
        if (s.parentAt < 0) {
          // Sample along the piece to find its actual support contact even when flex is flat.
          const step = Math.max(1, Math.floor(s.verts.length / 16)); let bestD = 1e9, bestAt = -1
          for (let k = 0; k < s.verts.length; k += step) {
            const u = s.verts[k], at = findSupport(P[u * 3], P[u * 3 + 1], P[u * 3 + 2], s.id, null)
            if (at < 0) continue
            const d = Math.hypot(P[at * 3] - P[u * 3], P[at * 3 + 1] - P[u * 3 + 1], P[at * 3 + 2] - P[u * 3 + 2])
            if (d < bestD) { bestD = d; bestAt = at }
          }
          s.parentAt = bestAt >= 0 ? bestAt : findSupport(P[lowV * 3], P[lowV * 3 + 1], P[lowV * 3 + 2], s.id, null)
        }
        baseB = s.parentAt >= 0 ? Math.min(0.92, birthOf(s.parentAt, vis)) : clamp((minY - lo[1]) / height * 0.48, 0.04, 0.62)
      }
      // Shortest-path distance from anchor vertices along triangles of this piece (Float64 + settled stamp prevents loops).
      for (const i of s.verts) { distA[i] = 1e9; predA[i] = -1 }
      hV.length = 0; hD.length = 0
      if (!isFree && minY <= groundY) {
        for (const i of s.verts) if (P[i * 3 + 1] <= groundY) { distA[i] = 0; hPush(i, 0) }
      } else if (s === anchorPiece) {
        distA[lowFV] = 0; hPush(lowFV, 0)
      } else if (s.parentAt >= 0) {
        const px = P[s.parentAt * 3], py = P[s.parentAt * 3 + 1], pz = P[s.parentAt * 3 + 2]
        let dMin = 1e9
        for (const i of s.verts) { const d = Math.hypot(P[i * 3] - px, P[i * 3 + 1] - py, P[i * 3 + 2] - pz); if (d < dMin) dMin = d }
        const thr = Math.max(dMin * 1.35 + height * 0.005, height * 0.02)
        for (const i of s.verts) if (Math.hypot(P[i * 3] - px, P[i * 3 + 1] - py, P[i * 3 + 2] - pz) <= thr) { distA[i] = 0; hPush(i, 0) }
      }
      if (!hV.length) { distA[lowV] = 0; hPush(lowV, 0) }
      const order = [], st = ++stamp
      while (hV.length) {
        const [u, du] = hPop()
        if (settled[u] === st) continue
        settled[u] = st; order.push(u)
        const ux = P[u * 3], uy = P[u * 3 + 1], uz = P[u * 3 + 2]
        for (let e = adjHead[u], ee = adjHead[u + 1]; e < ee; e++) {
          const v = adjList[e]; if (pieceOf[v] !== s.id || settled[v] === st) continue
          const nd = du + Math.hypot(P[v * 3] - ux, P[v * 3 + 1] - uy, P[v * 3 + 2] - uz)
          if (nd < distA[v]) { distA[v] = nd; predA[v] = u; hPush(v, nd) }
        }
      }
      let maxD = height * 0.05
      for (const i of order) if (distA[i] > maxD) maxD = distA[i]
      // Any sub-island disconnected in triangles falls back to Euclidean distance from lowV.
      if (order.length < s.verts.length) {
        const lx = P[lowV * 3], ly = P[lowV * 3 + 1], lz = P[lowV * 3 + 2]
        for (const i of s.verts) if (distA[i] >= 1e8) { distA[i] = Math.hypot(P[i * 3] - lx, P[i * 3 + 1] - ly, P[i * 3 + 2] - lz); if (distA[i] > maxD) maxD = distA[i]; order.push(i) }
      }
      const spanB = s.role === ROLE.LEAF ? clamp(maxD / height * 0.22, 0.01, Math.max(0.01, 0.92 - baseB)) : clamp(maxD / height * 0.45, 0.02, Math.max(0.02, 0.92 - baseB))
      // Walk in Dijkstra order so birth is strictly monotonic along every triangle path and >= flex (keeps raster.mjs in step).
      for (const i of order) {
        const gb = clamp(baseB + (distA[i] / maxD) * spanB, baseB, 0.94), pr = predA[i]
        birth[i] = clamp(Math.max(gb, B[i * 4], pr >= 0 ? birth[pr] : baseB), 0, 0.94)
      }
      s.birthDone = true; vis.delete(s)
    }
    const computePartBirth = (g, vis) => {
      if (g.birthDone || vis.has(g)) return
      vis.add(g)
      let b = 0.08
      if (g.role !== ROLE.TUBER) {
        const j = g.first * 7, px = R[j], py = R[j + 1], pz = R[j + 2]
        let minY = py; for (const i of g.verts) if (P[i * 3 + 1] < minY) minY = P[i * 3 + 1]
        const grounded = (!isFree && minY <= groundY) || g === anchorGroup
        if (!grounded && g.parentAt < 0) g.parentAt = findSupport(px, py, pz, -1, g)
        const parentB = grounded ? 0 : g.parentAt >= 0 ? birthOf(g.parentAt, vis) : clamp((py - lo[1]) / height * 0.48, 0.05, 0.62)
        // Role growth delay: stems lead -> leaves follow -> flowers/heads -> spores -> fruit last.
        const off = g.role === ROLE.FRUIT ? 0.11 : g.role === ROLE.SPORE ? 0.08 : g.role === ROLE.FLOWER ? 0.06 : g.role === ROLE.LEAF ? 0.04 : 0.01
        b = clamp(Math.max(parentB + off, B[g.first * 4]), 0, 0.96)
      }
      for (const i of g.verts) birth[i] = b
      g.birthDone = true; vis.delete(g)
    }
    // Parents before children: a deep chain of stem pieces (nests, structures) would otherwise recurse past the stack.
    const depthOf = new Map(), parentPiece = s => { const v = s.parentAt; return v >= 0 && v < n && !R[v * 7 + 6] ? pieces[pieceOf[v]] : null }
    for (const s of pieces) {
      const chain = []; let c = s
      while (c && !depthOf.has(c) && !chain.includes(c) && chain.length < 100000) { chain.push(c); c = parentPiece(c) }
      let d = c && depthOf.has(c) ? depthOf.get(c) + 1 : 0
      for (let i = chain.length - 1; i >= 0; i--) depthOf.set(chain[i], d++)
    }
    for (const s of [...pieces].sort((a, b) => depthOf.get(a) - depthOf.get(b))) computeStemBirth(s, new Set())
    for (const g of groups) computePartBirth(g, new Set())
    // Pack ride & rise Int16 channels: zero new vertex buffers.
    const packRise = (still, quiet, rl, b, extra) => {
      const b7 = Math.round(clamp(b) * 127), ex = Math.max(0, Math.min(14, Math.round(extra)))
      const code = (ex << 12) | (b7 << 5) | ((rl & 7) << 2) | ((quiet ? 1 : 0) << 1) | (still ? 1 : 0)
      return code > 32767 ? code - 65535 : code
    }
    const put = (verts, r, still = false) => {
      if (!r) {
        for (const i of verts) rise[i * 4 + 3] = packRise(still, 0, role[i], birth[i], 0)
        return
      }
      const rBirth = r.bodyAt >= 0 ? birth[r.bodyAt] : r.flex
      let rideW, extra = 0
      if (r.stem) {
        rideW = Math.round(clamp(rBirth) * 127) * 256 + Math.round(clamp(r.flex) * 254) + 1
      } else {
        const bRole = r.bodyAt >= 0 ? role[r.bodyAt] : 0, pSheds = bRole === ROLE.LEAF || bRole === ROLE.FRUIT ? 1 : 0
        const beat9 = Math.round(clamp(r.beat) * 447), beatLo = beat9 % 64, beatHi = Math.min(6, Math.floor(beat9 / 64))
        rideW = -(Math.round(clamp(r.flex) * 6) * 4096 + Math.round(clamp(rBirth) * 63) * 64 + beatLo + 1)
        extra = pSheds * 7 + beatHi
      }
      const sideQ = r.side.map(q), tallQ = r.tall.map(q), st = still || r.grows ? 1 : 0, qt = r.quiet ? 1 : 0
      for (const i of verts) {
        const j = i * 4
        ride[j] = sideQ[0]; ride[j + 1] = sideQ[1]; ride[j + 2] = sideQ[2]; ride[j + 3] = rideW
        rise[j] = tallQ[0]; rise[j + 1] = tallQ[1]; rise[j + 2] = tallQ[2]; rise[j + 3] = packRise(st, qt, role[i], birth[i], extra)
      }
    }
    for (const s of pieces) put(s.verts, s.done, !!s.moved || s.role === ROLE.ROOT)
    for (const g of groups) put(g.verts, g.done, stillOf(g))
    for (let i = 0; i < n * 4; i++) bind[i] = Math.max(0, Math.min(65535, ((i & 3) === 2 ? B[i] / reach : B[i]) * 65535))
    // Pack animated GPU falling-leaf pool (launch in root.xyz, land in rise.xyz, slot in rise.w extra, phase/speed/seed in bind).
    for (const fm of this.fallMeta) {
      const end = Math.min(fm.to, n), laQ = fm.launch.map(q), ldQ = fm.land.map(q)
      const rw = packRise(1, 0, ROLE.FALL, fm.birth, Math.round(clamp(fm.slot) * 14))
      const b0 = Math.round(clamp(fm.birth) * 65535), b1 = Math.round(clamp(fm.phase) * 65535), b2 = Math.round(clamp(fm.speed) * 65535), b3 = Math.round(clamp(fm.seed) * 65535)
      for (let i = Math.max(0, fm.from); i < end; i++) {
        const j = i * 4
        root[j] = laQ[0]; root[j + 1] = laQ[1]; root[j + 2] = laQ[2]; root[j + 3] = 1
        ride[j] = 0; ride[j + 1] = 0; ride[j + 2] = 0; ride[j + 3] = 0
        rise[j] = ldQ[0]; rise[j + 1] = ldQ[1]; rise[j + 2] = ldQ[2]; rise[j + 3] = rw
        bind[j] = b0; bind[j + 1] = b1; bind[j + 2] = b2; bind[j + 3] = b3
      }
    }
    // Four-dimensional vertices: the offset to their anchor, and their fourth coordinate packed over the mode (1 perspective, 2 slices, 3 flat).
    let hyper = null
    if (this.hyped) { hyper = new Int16Array(n * 4); const H4 = this.hypA; for (let i = 0; i < n; i++) { const j = i * 5, mode = H4[j + 4]; if (!mode) continue; for (let c = 0; c < 3; c++) hyper[i * 4 + c] = q(H4[j + c]); hyper[i * 4 + 3] = Math.max(-8191, Math.min(8191, Math.round(H4[j + 3] / box * 8191))) * 4 + mode } }
    const a = this.solid.length, b = this.veil.length, index = new Uint32Array(a + b + this.clear.length); index.set(this.solid); index.set(this.veil, a); index.set(this.clear, a + b)
    return { count: n, position: this.posA.slice(0, n * 3), normal: this.norA.slice(0, n * 3), ink: u8(ink, n * 4), glow: u8(glow, n * 4), skin: u8(this.skinA, n * 4), bind, root, ride, rise, hyper, eye: this.hyped ? this.eye4 || height : 0, box, index, solidCount: a, thinCount: b, glassCount: this.clear.length, min: lo, max: hi, height, reach, triangles: index.length / 3 }
  }
}
