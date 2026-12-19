// Leaves. One wobbly outline is drawn per plant from a few widths, left and right by themselves, and every leaf shares it.
import { clamp, mix, smooth, TAU } from '../core/math.js'
import { surface } from '../core/shapes.js'

export const leafShape = r => { const n = 5, side = () => Array.from({ length: n }, (_, i) => r.range(0.35, 1) * Math.sin(Math.PI * (i + 0.8) / (n + 0.6))); const left = side(), twin = r.chance(0.6); return { left, right: twin ? left : side(), wide: r.range(0.3, 0.85), lobes: r.chance(0.4) ? r.int(2, 5) : 0, cup: r.range(-0.25, 0.4), curl: r.range(-0.5, 0.9), veins: r.int(4, 9), hole: r.chance(0.25), soft: r.range(0.6, 0.95) } }
const width = (w, v) => { const f = clamp(v) * (w.length + 1), i = Math.floor(f), a = i === 0 ? 0 : w[i - 1] ?? 0, b = w[i] ?? 0, t = f - i; return mix(a, b, t * t * (3 - 2 * t)) }
/** Grows along +y of the frame, face towards +z. size is its length. */
export function leaf(ctx, m, f, size, o, { phase = 0, tone = 0, stalk = 0.15 } = {}) {
  const { pal } = ctx; m.at(f, size)
  surface(m, ctx.k(12, 6), ctx.k(14, 6), (u, v) => { const x = (u - 0.5) * 2, w = width(x < 0 ? o.left : o.right, v) * o.wide * 0.5 * (o.lobes ? 1 - 0.38 * Math.abs(Math.sin(v * Math.PI * o.lobes)) ** 3 : 1) + 0.012, k = x * w; return [k, stalk + v, Math.abs(x) ** 1.6 * w * o.cup * 2 + o.curl * v * v * 0.4 + 0.015 * Math.sin(v * o.veins * 6.28 + Math.abs(x) * 3)] }, {
    thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.14, x), rib = Math.abs(Math.sin((v * o.veins - x * 0.9) * Math.PI)) ** 14 * (1 - x * 0.5), edge = smooth(0.82, 1, x); m.flex(0.14, v, phase).skin(o.soft, 0.55).ink(ctx.mark(pal.leafAt(clamp(0.2 + tone + v * 0.45 + x * 0.25)), [f.o[0] + x * 0.1, f.o[1] + v * 0.1, f.o[2]], 0.5), 0.75 + 0.25 * v).glow(pal.glow, clamp(mid * 0.55 + rib * 0.4 + edge * 0.35) * ctx.lit) },
  })
}
