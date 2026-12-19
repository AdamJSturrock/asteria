// Colours are mixed in OKLab so ramps stay vivid. Meshes store linear RGB.
import { clamp, mix } from './math.js'
export const oklch = (L, C, h) => lab2lin([L, C * Math.cos(h * Math.PI / 180), C * Math.sin(h * Math.PI / 180)])
export function lab2lin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(x => clamp(x))
}
export function lin2lab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
export const hex = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
export const toHex = c => '#' + c.map(x => { x = clamp(x); x = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055; return Math.round(x * 255).toString(16).padStart(2, '0') }).join('')
export const blend = (a, b, t) => { const p = lin2lab(a), q = lin2lab(b); return lab2lin([mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]) }
/** Shift lightness, chroma (multiplier) and hue (degrees). */
export const tune = (c, dL = 0, kC = 1, dh = 0) => { const [L, a, b] = lin2lab(c), C = Math.hypot(a, b) * kC, h = Math.atan2(b, a) * 180 / Math.PI + dh; return oklch(clamp(L + dL), C, h) }
/** ramp([c0, c1, ...]) -> t => colour. Precomputed, cheap to call per vertex. */
export function ramp(stops) {
  const n = 48, t = new Float32Array((n + 1) * 3), m = stops.length - 1
  for (let i = 0; i <= n; i++) { const f = Math.min(i / n * m, m - 1e-6), k = Math.max(0, Math.floor(f)); t.set(m ? blend(stops[k], stops[k + 1], f - k) : stops[0], i * 3) }
  return x => { const f = clamp(x) * n, k = Math.min(n - 1, Math.floor(f)), u = f - k, j = k * 3; return [t[j] + (t[j + 3] - t[j]) * u, t[j + 1] + (t[j + 4] - t[j + 1]) * u, t[j + 2] + (t[j + 5] - t[j + 2]) * u] }
}
