// Seeded randomness. Fork by label so that adding a draw in one part never moves another part.
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0 }
export class Rng {
  constructor(seed = 1) { this.key = String(seed); this.a = hash(this.key); for (let i = 0; i < 3; i++) this.next() }
  next() { let t = this.a = this.a + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  range(a = 0, b = 1) { return a + (b - a) * this.next() }
  int(a, b) { return Math.floor(this.range(a, b + 1 - 1e-9)) }
  chance(p) { return this.next() < p }
  sign() { return this.next() < 0.5 ? -1 : 1 }
  gauss() { return (this.next() + this.next() + this.next() + this.next() - 2) * 0.866 }
  pick(list) { return list[Math.floor(this.next() * list.length)] }
  /** Pick a key of { name: weight }. */
  weighted(table) {
    if (typeof table === 'string') { this.next(); return table }
    const e = Object.entries(table); let r = this.next() * e.reduce((s, x) => s + x[1], 0)
    for (const [k, w] of e) if ((r -= w) <= 0) return k
    return e[e.length - 1][0]
  }
  dir() { const z = this.range(-1, 1), a = this.range(0, Math.PI * 2), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)] }
  fork(label) { return new Rng(this.key + '/' + label) }
}
