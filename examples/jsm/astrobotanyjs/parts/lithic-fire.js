// Fire and metal lithic families: Magmalilies, Slagvines, Ironferns and Meteorblooms.
import { add, clamp, cross, curve, dist, dot, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU, toWorld } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { atPath, cleanPath, craterShell, even, foot, groundRoots, holdPivot, lavaDrip, limbGap, lithicPal, mixc, outDir, rigid, safeFrame, seal, sparkBurst, tint, UP } from './lithic.js'

// ---------------------------------------------------------------------------
// 1. MAGMALILIES — mirror-gloss black obsidian petals fractured by sharp
//    magma seams over blazing molten cores, with viscous lava drips hanging
//    from the recurved tips on stretched glowing necks
// ---------------------------------------------------------------------------

/** Fluted volcanic basalt stalk with razor-hot magma seams running up the grooves. */
function magmaStalk(ctx, m, pts, r0, r1, { f0 = 0, f1 = 0.2, ph = 0, ph0 = ph, ph1 = ph, pal, inside = 0, ribs = 6, sides = 10 } = {}) {
  const P = even(pts, Math.max(8, pts.length - 1)), fs = frames(P), N = P.length - 1
  const t0 = inside / (fs.length_ || 1), tri = m.solid.length
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap: 'round',
    radius: t => Math.max(ctx.height * 0.0025, mix(r0, r1, t ** 0.85) * (1 + 0.65 * Math.exp(-t * 13))) * (inside ? Math.sqrt(smooth(0, t0, t)) : 1),
    section: a => 1 - 0.14 * Math.abs(Math.cos(a * ribs * 0.5)) ** 2,
    paint: (t, a, p) => {
      const groove = Math.max(0, -Math.cos(a * ribs)) ** 8, hot = groove * smooth(0.28, 0.96, t)
      const rock = mixc(pal.stem, ctx.mark(pal.stem, p, t), 0.18)
      const col = mixc(rock, pal.lava, hot * 0.9)
      m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(mix(f0, f1, t), mix(ph0, ph1, t)).flex(0)
        .skin(0.04 + hot * 0.52, 0.55 + (1 - groove) * 0.35, 0.08)
        .ink(col, ctx.ground(p) * (0.65 + 0.35 * (1 - groove)))
        .glow(pal.lava, hot * 0.86 * ctx.lit)
    },
  })
  seal(m, tri)
}

/** Basal rosette of sharp curved black-obsidian dagger leaves framing the foot. */
function obsidianBlades(ctx, m, n, L, W, a0, pal) {
  const { rng, height: H } = ctx
  m.at().bind(0, 0)
  rigid(m, () => {
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.22, 0.22)
      const rad = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
      const len0 = L * rng.range(0.72, 1.18), w0 = W * rng.range(0.85, 1.15), arch = rng.range(0.45, 0.85)
      const nu = 8, nv = ctx.k(11, 6), base = [rad[0] * H * 0.014, -H * 0.006, rad[2] * H * 0.014]
      surface(m, nu, nv, (u, v) => {
        const ang = u * TAU, ca = Math.cos(ang), sa = Math.sin(ang)
        const s = v, env = s === 0 || s === 1 ? 0 : Math.sin(Math.PI * s) ** 0.6 * (1.15 - 0.55 * s)
        const r = s * len0 * (0.45 + 0.5 * arch), y = Math.sin(s * Math.PI * 0.68) * len0 * (0.85 - 0.32 * arch)
        const sp = [base[0] + rad[0] * r, Math.max(-H * 0.008, base[1] + y), base[2] + rad[2] * r]
        const tan = norm([rad[0] * (0.45 + 0.5 * arch), Math.cos(s * Math.PI * 0.68) * 0.68 * Math.PI * (0.85 - 0.32 * arch), rad[2] * (0.45 + 0.5 * arch)])
        const upP = norm(cross(side, tan)), hw = w0 * 0.5 * env, th = w0 * 0.16 * env
        return add(sp, add(mul(side, ca * hw), mul(upP, sa * th - Math.abs(ca) * th * 0.35)))
      }, {
        loop: true,
        paint: (u, v, p) => {
          const edge = Math.abs(Math.cos(u * TAU)), heat = smooth(0.32, 0, v) * smooth(0.65, 1, edge)
          const c = mixc(mixc(pal.glass, pal.sheen, edge * 0.45), pal.lava, heat * 0.82)
          m.flex(0).skin(0.02 + heat * 0.45, 0.98, 0.16).ink(c, ctx.ground(p)).glow(pal.lava, heat * 0.72 * ctx.lit)
        },
      })
    }
  }, 0, 0)
  m.at()
}

/**
 * One complete Magmalily bloom: sleek volcanic calyx, blazing molten core caldera,
 * curved obsidian stamens tipped with ember anthers, glossy jet-black obsidian petals
 * sliced by crisp jagged magma fractures, and chunky viscous lava drips hanging from the tips.
 */
function magmaHead(ctx, m, f, R, opt, pal, flex, stemPh, limbs = [], others = [], bladeGuard = null) {
  const { rng, height: H } = ctx, nP = opt.petals, ph0 = opt.phase ?? rng.next(), seed = opt.seed
  const amp = R * 0.042, dripLen = opt.dripLen
  m.at().bind(flex, stemPh)

  // One shared pivot at f.o where the stalk enters the calyx so petals, core and hanging drips move as one body.
  holdPivot(m, f.o, f.y, () => {
    m.at(f, R)
    // 1. Sleek fluted obsidian-basalt receptacle cup starting right at pivot f.o so beating never slips on the stalk.
    turned(m, [0, -0.02, 0], UP, 0.17, [[0, -0.06], [0.42, 0.06], [0.95, 0.55], [1.32, 1.05], [1.04, 1.42], [0.42, 1.5], [0, 1.5]], {
      sides: ctx.sides(12), section: t => 1 + 0.1 * Math.cos(t * nP),
      paint: v => {
        const hot = smooth(0.62, 1, v)
        m.flex(0).skin(0.04 + hot * 0.52, 0.72 + hot * 0.2, 0.1)
          .ink(mixc(pal.stem, pal.lava, hot * 0.8), 0.62 + 0.38 * v)
          .glow(pal.lava, hot * 0.8 * ctx.lit)
      },
    })
    // 2. Proud blazing molten caldera core dome sitting openly in the chalice heart.
    surface(m, ctx.k(24, 12), ctx.k(14, 7), (u, v) => {
      const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
      const rib = 1 + 0.07 * Math.sin(a * nP + seed) * sb
      const r = 0.27 * rib
      return [Math.cos(a) * sb * r, 0.22 - Math.cos(b) * r * 0.82, Math.sin(a) * sb * r]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const [c1, c2] = cells(p[0] * 14 + seed, p[1] * 14, p[2] * 14)
        const crack = smooth(0.16, 0.02, c2 - c1)
        const hot = clamp(0.55 + 0.45 * v + crack * 0.45)
        const crust = smooth(0.45, 0.1, v) * (1 - crack) * 0.55
        const col = mixc(mixc(pal.lava, pal.core, smooth(0.42, 0.92, hot)), pal.glass, crust)
        m.flex(0).skin(0.7 * (1 - crust) + 0.04, 0.9, 0.06).ink(col, 0.92 + 0.08 * hot)
          .glow(hot > 0.68 ? pal.core : pal.lava, clamp(hot * (1 - crust * 0.8)) * ctx.lit)
      },
    })
    // 3. Curved jet-black obsidian stamens arching from the molten core, tipped with blazing ember anthers.
    const ns = Math.max(5, Math.min(9, nP + 1))
    for (let i = 0; i < ns; i++) {
      const a = i / ns * TAU + seed * 0.7, sl = rng.range(0.46, 0.72), flare = rng.range(0.26, 0.44)
      const pts = curve([
        [Math.cos(a) * 0.08, 0.26, Math.sin(a) * 0.08],
        [Math.cos(a) * flare * 0.62, 0.26 + sl * 0.62, Math.sin(a) * flare * 0.62],
        [Math.cos(a) * flare, 0.26 + sl, Math.sin(a) * flare],
      ], ctx.k(8, 4))
      tube(m, pts, {
        keepRoot: true, sides: 4, cap: 'round', radius: t => mix(0.024, 0.011, t) * Math.sqrt(smooth(0, 0.08, t)),
        paint: t => m.flex(amp * 1.4 / R, t * 0.65, ph0 + i / ns).skin(0.12 + t * 0.55, 0.95, 0.1)
          .ink(mixc(pal.glass, pal.lava, smooth(0.4, 1, t) * 0.85), 0.78 + 0.22 * t)
          .glow(pal.lava, smooth(0.48, 1, t) * 0.8 * ctx.lit),
      })
      const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2]))
      turned(m, mad(e, d, -0.02), d, 0.046, PROFILES.drop, {
        sides: ctx.sides(6),
        paint: v => m.flex(amp * 1.4 / R, 0.65, ph0 + i / ns).skin(0.7, 0.95, 0.1).ink(mixc(pal.lava, pal.core, v), 1).glow(pal.core, (0.8 + 0.2 * v) * ctx.lit),
      })
    }

    // 4. Sculpted jet-black mirror-gloss obsidian petals fractured by razor-sharp glowing magma veins.
    const dripAnchors = []
    const nu = ctx.k(16, 8), nv = ctx.k(24, 10), whorls = opt.whorls
    for (let w = 0; w < whorls; w++) {
      const k = w === 0 ? nP : Math.max(3, nP - 1)
      const L = mix(1.08, 0.78, w), W = L * opt.wide * mix(1, 0.82, w)
      const open = mix(opt.open, opt.open * 0.55, w), recurve = mix(opt.recurve, opt.recurve * 0.48, w)
      for (let i = 0; i < k; i++) {
        const a = (i + w * 0.5) / k * TAU + seed + rng.range(-0.05, 0.05), pPh = (ph0 + a / TAU) % 1
        const rad = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
        const pL = L * rng.range(0.93, 1.07), pW = W * rng.range(0.92, 1.08), pSeed = seed + i * 2.37 + w * 7.1
        // Proud upward chalice rise that opens gracefully and recurves cleanly at the outer third.
        const spine = s => {
          const ang = mix(open * 0.25, open + recurve * s * s, s ** 0.95)
          const r = 0.16 + Math.sin(ang) * pL * s * 0.94
          const y = 0.14 + Math.cos(ang) * pL * s * 0.92 - Math.max(0, s - 0.68) ** 2 * recurve * pL * 0.36
          return [rad[0] * r, y, rad[2] * r]
        }
        const tanAt = s => {
          const p0 = spine(Math.max(0, s - 0.02)), p1 = spine(Math.min(1, s + 0.02)), d = sub(p1, p0)
          return len(d) > 1e-6 ? norm(d) : UP
        }
        const cw = mix(0.06, 0.11, opt.cracks)
        const ptAt = (u, v) => {
          const ang = u * TAU, ca = Math.cos(ang), sa = Math.sin(ang)
          const sp = spine(v), T = tanAt(v), upP = norm(cross(side, T))
          const env = v === 0 || v === 1 ? 0 : Math.sin(Math.PI * v) ** 0.55 * (1.18 - 0.44 * v)
          const hw = pW * 0.5 * env, th = pW * (0.12 - 0.05 * v) * env
          const keel = (sa < 0 ? 1.3 : 0.72) * (1 + 0.32 * (1 - Math.abs(ca)) ** 2)
          const cup = Math.abs(ca) ** 1.6 * hw * 0.28 * (1 - v * 0.35)
          const raw = add(sp, add(mul(side, ca * hw), mul(upP, sa * th * keel + cup)))
          // Sharp jagged fracture lines (midrib fault + branching lateral cracks + tip drip-channel) leaving ~80% mirror-black glass.
          const j1 = 0.13 * Math.sin(v * 11 + pSeed) + 0.05 * Math.cos(v * 23 - pSeed * 1.7)
          const dSpine = Math.abs(ca - j1)
          const spineCr = smooth(cw, cw * 0.18, dSpine) * smooth(0.02, 0.1, v) * (sa > -0.25 ? 1 : 0.45)
          const branch1 = v > 0.24 && v < 0.76
            ? smooth(cw * 0.9, cw * 0.15, Math.abs(ca - (0.04 + (v - 0.24) * 1.55) * (i % 2 ? 1 : -1) - 0.07 * Math.sin(v * 19 + pSeed))) * smooth(0.24, 0.3, v) * smooth(0.76, 0.66, v)
            : 0
          const branch2 = v > 0.46 && v < 0.92
            ? smooth(cw * 0.85, cw * 0.15, Math.abs(ca + (0.04 + (v - 0.46) * 1.45) * (i % 2 ? 1 : -1) + 0.06 * Math.cos(v * 21 + pSeed))) * smooth(0.46, 0.52, v) * smooth(0.92, 0.82, v)
            : 0
          const tipChannel = smooth(0.78, 0.98, v) * smooth(0.45, 0.05, Math.abs(ca))
          const cr = clamp(Math.max(spineCr, branch1 * 0.92, branch2 * 0.88, tipChannel * 0.9))
          const indent = -cr * th * 0.48 * sa
          return { p: mad(raw, upP, indent), cr, ca, sa }
        }
        surface(m, nu, nv, (u, v) => ptAt(u, v).p, {
          loop: true,
          paint: (u, v) => {
            const { cr, ca, sa } = ptAt(u, v)
            const baseHeat = smooth(0.26, 0.01, v) * (sa > 0 ? 0.95 : 0.38)
            const edgeShine = smooth(0.78, 1, Math.abs(ca))
            const hot = clamp(Math.max(cr, baseHeat))
            const lavaCol = mixc(pal.lava, pal.core, smooth(0.55, 0.98, hot))
            const glassCol = mixc(pal.glass, pal.sheen, edgeShine * 0.42 + (sa > 0 ? 0.08 : 0))
            const col = mixc(glassCol, lavaCol, smooth(0.22, 0.72, hot))
            // Petal swing runs 0..0.65 along the petal so a hanging drip continues smoothly 0.65..1.0.
            m.flex(amp / R, v * 0.65, pPh)
              .skin(0.02 + hot * 0.74, 0.99 - hot * 0.1, 0.14 * (1 - hot))
              .ink(col, 0.74 + 0.26 * smooth(0, 0.45, v) + hot * 0.26)
              .glow(hot > 0.7 ? pal.core : pal.lava, smooth(0.24, 0.9, hot) * 0.96 * ctx.lit)
          },
        })
        // Attach hanging lava drips at the recurved outer-whorl tips, joined smoothly into the glowing tip channel.
        if (w === 0) {
          const tipLocal = spine(0.93), tipW = toWorld(f, mul(tipLocal, R))
          dripAnchors.push({ p: tipW, ph: pPh, r: R * rng.range(0.044, 0.064) })
        }
      }
    }

    // 5. Chunky viscous lava drips hanging strictly downward in world space from the recurved obsidian tips.
    m.at()
    for (const d of dripAnchors) {
      const floorH = bladeGuard && Math.hypot(d.p[0], d.p[2]) < bladeGuard.r ? Math.max(H * 0.055, bladeGuard.h) : H * 0.055
      const room = d.p[1] - floorH
      if (room < H * 0.06) continue
      const want = Math.min(room, R * rng.range(0.36, 0.82) * dripLen)
      let L = want
      for (let s = 1; s <= 12; s++) {
        const q = [d.p[0], d.p[1] - want * s / 12, d.p[2]]
        const hitLimb = limbGap(q, limbs) < d.r * 2.0 + H * 0.018
        const hitHead = others.some(o => dist(q, o.f.o) < o.R * 1.08 + d.r * 2.2)
        if (hitLimb || hitHead) { L = Math.max(0, want * (s - 1) / 12 - d.r * 2); break }
      }
      if (L < H * 0.05) continue
      lavaDrip(ctx, m, d.p, L, d.r, {
        pal, amp, along0: 0.93 * 0.65, along1: 1.0, phase: d.ph, sides: 8,
      })
    }
  }, 1)
  m.at()
}

/** Closed unopened obsidian bud with sharp glowing magma seams. */
function magmaBud(ctx, m, f, r, pal, flex, stemPh, ph) {
  m.at(f, 1).bind(flex, stemPh)
  turned(m, [0, -r * 0.08, 0], UP, r, [[0, 0], [0.62, 0.25], [1.05, 1.15], [0.82, 2.2], [0.35, 3.1], [0, 3.65]], {
    sides: ctx.sides(10),
    section: (t, v) => 1 + 0.1 * Math.cos(t * 5 + v * 3) * Math.sin(Math.PI * v),
    paint: v => {
      const hot = smooth(0.6, 1, v)
      m.flex(r * 0.16, smooth(0.12, 1, v), ph).skin(0.03 + hot * 0.62, 0.98, 0.14)
        .ink(mixc(pal.glass, mixc(pal.lava, pal.core, hot), hot * 0.88), 0.72 + 0.28 * v)
        .glow(hot > 0.72 ? pal.core : pal.lava, hot * 0.92 * ctx.lit)
    },
  })
  m.at()
}

export function buildMagmalily(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ chalice: 3, cluster: 3, cascade: 2.5, candelabra: 2.5 }))
  const pal = lithicPal(ctx, 'obsidian')
  const opt = ctx.once('magmalily', r => ({
    petals: clamp(Math.round(g.petals ?? 6), 5, 8),
    whorls: r.chance(0.55) ? 2 : 1,
    wide: r.range(0.38, 0.56),
    open: r.range(0.58, 0.94),
    recurve: r.range(0.75, 1.22),
    cracks: clamp(g.cracks ?? 0.65, 0.3, 1),
    dripLen: clamp(g.drips ?? 1, 0.5, 1.5),
    seed: r.range(0, 60),
  }))
  const r0 = clamp(H * g.girth, H * 0.015, H * 0.042), a0 = rng.range(0, TAU), sz = clamp(g.tipSize ?? 1, 0.78, 1.32)
  const bladeL = H * rng.range(0.22, 0.34), bladeGuard = { r: bladeL * 1.08, h: bladeL * 0.74 + H * 0.04 }
  // Fused dark basalt foot boss anchors clustered stalks and sprawl roots cleanly into one volcanic crown.
  if (plan === 'cascade' || plan === 'cluster') {
    const br = r0 * 2.1, tri = m.solid.length
    m.at().bind(0, 0)
    rigid(m, () => {
      surface(m, ctx.k(16, 8), ctx.k(6, 4), (u, v) => {
        const a = u * TAU, q = 1 - v, r = v === 1 ? 0 : br * q * (1 + 0.12 * Math.sin(a * 5 + a0))
        return [Math.cos(a) * r, v === 0 ? -H * 0.012 : r0 * 1.15 * Math.sin(v * Math.PI * 0.5), Math.sin(a) * r]
      }, {
        loop: true,
        paint: (u, v, p) => m.flex(0).skin(0.04, 0.65, 0.08).ink(mixc(pal.stem, pal.sheen, v * 0.35), ctx.ground(p)).glow(),
      })
      seal(m, tri)
    }, 0, 0)
  }
  groundRoots(ctx, m, foot(r0 * 1.0), { stone: true, tone: pal.stem })
  obsidianBlades(ctx, m, rng.int(5, 8), bladeL, H * rng.range(0.04, 0.064), a0 + 0.4, pal)

  const heads = [], limbs = []
  const addLimb = pts => limbs.push({ nodes: pts.map((p, i) => ({ p, r: mix(r0, r0 * 0.5, i / Math.max(1, pts.length - 1)) })) })

  if (plan === 'chalice') {
    const R = H * 0.34 * sz, lean = rng.range(0.08, 0.22)
    const top = [Math.cos(a0) * H * lean, Math.max(R * 1.18, H * 0.66), Math.sin(a0) * H * lean]
    const dir = norm([Math.cos(a0) * 0.48, 0.88, Math.sin(a0) * 0.48])
    const pts = curve([[0, -H * 0.01, 0], [top[0] * 0.25, top[1] * 0.42, top[2] * 0.25], mad(top, dir, -R * 0.28), top], ctx.k(20, 10))
    magmaStalk(ctx, m, pts, r0 * 1.25, r0 * 0.58, { f0: 0, f1: 0.22, ph: 0.15, pal })
    addLimb(pts)
    heads.push({ f: safeFrame(top, dir), R, flex: 0.22, ph: 0.15 })
    const nb = rng.int(1, 2)
    for (let i = 0; i < nb; i++) {
      const t = 0.34 + i * 0.18, s0 = atPath(pts, t), a = a0 + (i ? 2.1 : -2.1)
      const bd = norm([Math.cos(a) * 0.72, 0.7, Math.sin(a) * 0.72]), bp = mad(s0.p, bd, H * rng.range(0.18, 0.28))
      const bpts = curve([s0.p, add(lerp(s0.p, bp, 0.5), [0, H * 0.03, 0]), bp], ctx.k(10, 5))
      const bPh = 0.15 + (i ? 0.08 : -0.08)
      magmaStalk(ctx, m, bpts, r0 * 0.6, r0 * 0.38, { f0: t * 0.22, f1: t * 0.22 + 0.08, ph0: 0.15, ph1: bPh, pal, inside: r0 * 0.8, sides: 7 })
      addLimb(bpts)
      magmaBud(ctx, m, safeFrame(bp, norm(add(bd, [0, 0.6, 0]))), r0 * 1.5, pal, t * 0.22 + 0.08, bPh, i * 0.3)
    }
  } else if (plan === 'cascade') {
    // Sweeping gracefully side-tilted lily stalks pouring long glowing magma drips from their recurved obsidian petals.
    const k = clamp(Math.round((g.arms ?? 3) * 0.75), 2, 3)
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, a = a0 + i / k * TAU + rng.range(-0.22, 0.22)
      const out = [Math.cos(a), 0, Math.sin(a)], h = H * mix(0.86, 0.62, q)
      const R = H * mix(0.24, 0.19, q) * sz, span = Math.max(H * mix(0.28, 0.42, g.spread), R * 1.25)
      const tip = [out[0] * span, Math.max(R * 1.65, h * 0.82), out[2] * span]
      const dir = norm([out[0] * 0.9, 0.22, out[2] * 0.9])
      const pts = curve([[out[0] * r0 * 0.8, -H * 0.01, out[2] * r0 * 0.8], [out[0] * span * 0.18, h * 0.54, out[2] * span * 0.18], [out[0] * span * 0.65, h * 0.96, out[2] * span * 0.65], mad(tip, dir, -R * 0.2), tip], ctx.k(22, 10))
      magmaStalk(ctx, m, pts, r0 * mix(1.1, 0.85, q), r0 * 0.48, { f0: 0, f1: 0.25, ph: i / k, pal })
      addLimb(pts)
      heads.push({ f: safeFrame(tip, dir), R, flex: 0.25, ph: i / k })
    }
  } else if (plan === 'candelabra') {
    const trunkH = H * 0.34, forkP = [0, trunkH, 0]
    const tpts = curve([[0, -H * 0.01, 0], [0, trunkH * 0.5, 0], forkP], ctx.k(10, 5))
    magmaStalk(ctx, m, tpts, r0 * 1.45, r0 * 1.05, { f0: 0, f1: 0.1, ph: 0.1, pal })
    addLimb(tpts)
    const k = clamp(Math.round(g.arms ?? 3), 3, 4)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.14, 0.14), out = [Math.cos(a), 0, Math.sin(a)]
      const R = H * mix(0.2, 0.16, i / k) * sz / (k >= 4 ? 1.12 : 1)
      const sp = Math.max(H * mix(0.28, 0.42, g.spread), R * (k >= 4 ? 1.68 : 1.42)), h = H * rng.range(0.62, 0.82)
      const top = [out[0] * sp, Math.max(R * 1.4, h), out[2] * sp], dir = norm([out[0] * 0.72, 0.69, out[2] * 0.72])
      const pts = curve([forkP, [out[0] * sp * 0.58, trunkH + (h - trunkH) * 0.36, out[2] * sp * 0.58], mad(top, dir, -R * 0.2), top], ctx.k(16, 7))
      const bPh = 0.1 + (i / k - 0.5) * 0.16
      magmaStalk(ctx, m, pts, r0 * 0.82, r0 * 0.48, { f0: 0.1, f1: 0.24, ph0: 0.1, ph1: bPh, pal, inside: r0 * 1.1 })
      addLimb(pts)
      heads.push({ f: safeFrame(top, dir), R, flex: 0.24, ph: bPh })
    }
    const ctop = [0, H * 0.9, 0], cpts = curve([forkP, [0, H * 0.62, 0], ctop], ctx.k(12, 6))
    magmaStalk(ctx, m, cpts, r0 * 0.75, r0 * 0.42, { f0: 0.1, f1: 0.22, ph0: 0.1, ph1: 0.14, pal, inside: r0 * 1.0 })
    addLimb(cpts)
    magmaBud(ctx, m, safeFrame(ctop, UP), r0 * 1.7, pal, 0.22, 0.14, 0.5)
  } else {
    const k = clamp(Math.round(g.arms ?? 4), 3, 5), placed = []
    for (let i = 0; i < k; i++) {
      const q = k > 1 ? i / (k - 1) : 0, R0 = H * mix(0.24, 0.15, q) * sz
      let put = null
      for (let tries = 0; tries < 12 && !put; tries++) {
        const a = a0 + i * GOLDEN + tries * 0.52, out = [Math.cos(a), 0, Math.sin(a)]
        const sp = H * (i === 0 ? 0.06 : mix(0.22, 0.44, q) * mix(0.78, 1.18, g.spread)) + tries * H * 0.032
        const R = R0 * 0.93 ** tries, h = Math.max(R * 1.4, H * mix(0.84, 0.46, q) * rng.range(0.92, 1.06))
        const top = [out[0] * sp, h, out[2] * sp]
        if (placed.every(o => dist(o.top, top) > (o.R + R) * 1.28)) put = { a, out, sp, R, h, top }
      }
      if (!put) continue
      placed.push(put)
      const { a, out, sp, R, h, top } = put, dir = norm([out[0] * (i ? 0.66 : 0.35), 0.82, out[2] * (i ? 0.66 : 0.35)])
      const pts = curve([[out[0] * r0 * 0.7, -H * 0.01, out[2] * r0 * 0.7], [out[0] * sp * 0.35, h * 0.48, out[2] * sp * 0.35], mad(top, dir, -R * 0.25), top], ctx.k(18, 8))
      magmaStalk(ctx, m, pts, r0 * mix(1.15, 0.78, q), r0 * 0.46, { f0: 0, f1: 0.24, ph: a / TAU, pal })
      addLimb(pts)
      heads.push({ f: safeFrame(top, dir), R, flex: 0.24, ph: a / TAU })
    }
  }

  heads.forEach((h, i) => magmaHead(ctx.fork('ml' + i), m, h.f, h.R, { ...opt, seed: opt.seed + i * 5.7, phase: h.ph }, pal, h.flex, h.ph, limbs, heads.filter((_, j) => j !== i), bladeGuard))
  m.at()
}

// ---------------------------------------------------------------------------
// 2. SLAGVINES ('thicket') — gnarled vines of fused furnace clinker & glassy
//    slag with barbed slag thorns and crawling trails of blazing molten beads
// ---------------------------------------------------------------------------

/** Pin a turned surface written since vertex `from` onto a vine centerline ring as part=0 so it never slips. */
function pinStem(m, from, o, flex, ph) {
  const R = m.rootA, B = m.bindA, p0 = ph - Math.floor(ph)
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = o[0]; R[j + 1] = o[1]; R[j + 2] = o[2]; R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
    B[i * 4] = flex; B[i * 4 + 1] = p0
  }
}

/** One chunky fused-clinker slag vine with angular welded slag lumps, thorns and crawling molten beads. */
function slagVineStrand(ctx, m, pts, r0, r1, {
  f0 = 0, f1 = 0.32, ph = 0, flexAt = null, phAt = null, pal, seed = 0, inside = false, beads = 16, tendrils = 3, thorns = 6,
} = {}) {
  const { rng, height: H } = ctx, P = even(pts, ctx.k(Math.max(16, pts.length), 8)), fs = frames(P), N = P.length - 1
  const tri = m.solid.length, k1 = rng.range(18, 28), k2 = rng.range(36, 54), tw = rng.range(2.6, 5.2) * rng.sign()
  const flOf = flexAt ?? (t => mix(f0, f1, t)), phOf = phAt ?? (() => ph)
  const radAt = t => {
    const base = mix(r0, r1, t ** 0.78)
    const clink = 1 + 0.28 * Math.sin(t * k1 + seed) + 0.18 * Math.sin(t * k2 + seed * 1.7) ** 3
    const enter = inside ? Math.sqrt(smooth(0, 0.08, t)) : 1
    return Math.max(H * 0.003, base * clink * enter)
  }
  const secAt = (a, t) => 1 + 0.24 * Math.cos(a * 4 + t * tw) + 0.15 * Math.abs(Math.sin(a * 3 - t * tw * 1.4 + seed))

  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(10), cap: 'round',
    radius: radAt, section: secAt,
    paint: (t, a, p) => {
      const idx = Math.min(N, Math.round(t * N)), o = P[idx], p0 = phOf(t)
      const groove = Math.max(0, -Math.cos(a * 4 + t * tw)) ** 5
      const pinch = Math.max(0, -Math.sin(t * k1 + seed)) ** 4
      const ridge = smooth(0.42, 0.95, Math.cos(a * 4 + t * tw))
      const n = fbm(p[0] / H * 18 + seed, p[1] / H * 18, p[2] / H * 18, 2)
      const heat = clamp(pinch * 0.52 + groove * smooth(0.32, 0.88, 0.5 + 0.5 * n) * 0.46)
      const bodyC = mixc(mixc(pal.char, pal.clinker, clamp(0.32 + n * 0.62)), pal.glass, ridge * 0.58)
      const marked = mixc(bodyC, ctx.mark(bodyC, p, t), 0.16)
      const col = mixc(marked, pal.bead, heat * 0.78)
      m.root(o, UP, false).bind(flOf(t), p0).flex(0, t, p0)
        .skin(0.03 + heat * 0.42, 0.2 + ridge * 0.72, ridge * 0.24)
        .ink(col, ctx.ground(p) * (0.52 + 0.48 * ridge))
        .glow(pal.bead, heat * 0.52 * ctx.lit)
    },
  })
  seal(m, tri)

  // Chunky angular furnace-clinker blocks welded onto vine knuckles (part=0 pinned to centerline).
  const nLumps = ctx.count(Math.max(5, Math.round(beads * 0.55)))
  const lumpProf = [[0, -0.55], [0.9, 0], [1.18, 0.5], [0.95, 1.05], [0.42, 1.48], [0, 1.62]]
  for (let i = 0; i < nLumps; i++) {
    const t = mix(0.08, 0.92, (i + rng.next() * 0.65) / nLumps), idx = Math.min(N, Math.round(t * N)), fr = fs[idx]
    const a = i * GOLDEN * 2 + seed, rv = radAt(t), out = add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a)))
    const p = mad(fr.o, out, rv * 0.55), sz = rv * rng.range(0.68, 1.15), fl = flOf(t), p0 = phOf(t), from = m.n
    const weldHot = i % 3 === 0
    m.at().bind(fl, p0).flex(0)
    turned(m, p, norm(add(out, mul(fr.y, rng.range(-0.35, 0.35)))), sz, lumpProf, {
      sides: 5,
      section: ang => 1 + 0.28 * Math.sin(ang * 3 + i * 2.1),
      paint: v => {
        const edge = smooth(0.45, 1, v), hot = weldHot ? smooth(0.28, 0, v) * 0.75 : 0
        const c = mixc(mixc(pal.char, pal.clinker, 0.3 + 0.55 * v), pal.bead, hot)
        m.skin(0.03 + hot * 0.4, 0.22 + edge * 0.58, 0.16).ink(c, 0.55 + 0.45 * v).glow(pal.bead, hot * 0.72 * ctx.lit)
      },
    })
    pinStem(m, from, fr.o, fl, p0)
  }

  // Sharp hooked black glassy slag-thorns bristling along outer ridges.
  const nTh = ctx.count(thorns)
  const thornProf = [[0, -0.4], [0.65, 0], [0.42, 1.1], [0.18, 2.3], [0, 3.2]]
  for (let i = 0; i < nTh; i++) {
    const t = mix(0.14, 0.9, (i + 0.3) / Math.max(1, nTh)), idx = Math.min(N, Math.round(t * N)), fr = fs[idx]
    const a = i * GOLDEN * 3.1 + seed + 0.8, rv = radAt(t), out = add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a)))
    const p = mad(fr.o, out, rv * 0.75), sz = clamp(rv * rng.range(0.42, 0.7), H * 0.005, H * 0.022)
    const fl = flOf(t), p0 = phOf(t), from = m.n
    m.at().bind(fl, p0).flex(0)
    turned(m, p, norm(add(mul(out, 0.82), mul(fr.y, 0.56))), sz, thornProf, {
      sides: 4,
      bend: v => mul(fr.y, -sz * 0.95 * v * v),
      paint: v => {
        const tip = smooth(0.65, 1, v)
        m.skin(0.03 + tip * 0.35, 0.92, 0.18).ink(mixc(pal.char, pal.bead, tip * 0.65), 0.7 + 0.3 * v).glow(pal.bead, tip * 0.55 * ctx.lit)
      },
    })
    pinStem(m, from, fr.o, fl, p0)
  }

  // Prominent crawling trails of glossy blazing molten beads marching in 3-bead convoys (fat white-hot head + orange body + trailing red drop).
  const nBeads = ctx.count(beads), trails = beads >= 12 ? 2 : 1
  const crawlProf = [[0, -0.45], [0.78, 0], [1.14, 0.55], [1.02, 1.3], [0.68, 1.95], [0, 2.35]]
  for (let tr = 0; tr < trails; tr++) {
    const startT = rng.range(0.08, 0.2), endT = rng.range(0.82, 0.96)
    const count = Math.max(4, Math.round(nBeads / trails)), aBase = tr * Math.PI + seed
    for (let i = 0; i < count; i++) {
      const q = i / Math.max(1, count - 1)
      // Group beads into clear crawling convoys of 3 (big lead + medium + small trailing wake bead).
      const grp = Math.floor(i / 3), slot = i % 3, nGrp = Math.max(1, Math.ceil(count / 3))
      const gT = mix(startT + 0.05, endT, nGrp > 1 ? grp / (nGrp - 1) : q)
      const t = clamp(gT - slot * 0.028, 0.05, 0.96)
      const idx = Math.min(N, Math.round(t * N)), fr = fs[idx], rv = radAt(t)
      const a = aBase + t * tw * 0.9, out = add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a)))
      const p = mad(fr.o, out, rv * 0.8), fl = flOf(t), p0 = phOf(t), from = m.n
      const pulse = slot === 0 ? 1.4 : slot === 1 ? 0.98 : 0.64
      const sz = clamp(rv * 0.56 * pulse, H * 0.008, H * 0.038)
      const dir = norm(add(mul(out, 0.42), mul(fr.y, 0.9)))
      m.at().bind(fl, p0)
      turned(m, p, dir, sz, crawlProf, {
        sides: ctx.sides(7),
        paint: v => {
          const hot = smooth(0.08, 0.8, v)
          const lead = slot === 0 ? 0.95 : slot === 1 ? 0.58 : 0.25
          m.flex(0, t, (tr * 0.37 + p0) % 1)
            .skin(0.45 + 0.5 * hot, 0.98, 0.1)
            .ink(mixc(pal.char, mixc(pal.bead, pal.hot, hot * lead), smooth(0.04, 0.4, v)), 0.9 + 0.1 * v)
            .glow(hot > 0.52 && slot === 0 ? pal.hot : pal.bead, (0.55 + 0.45 * hot) * ctx.lit)
        },
      })
      pinStem(m, from, fr.o, fl, p0)
    }
  }

  // Coiling black slag-wire tendrils shooting off outer curves with incandescent fused hook tips.
  const nT = Math.max(1, ctx.count(tendrils))
  for (let i = 0; i < nT; i++) {
    const t = mix(0.24, 0.88, (i + 0.45) / nT), idx = Math.min(N, Math.round(t * N)), fr = fs[idx]
    const a = i * GOLDEN + seed + 1.1, out = add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a)))
    const L = H * rng.range(0.12, 0.24), nt = ctx.k(13, 6), tpts = []
    let p = mad(fr.o, out, radAt(t) * 0.5), d = norm(add(mul(out, 0.86), add(mul(fr.y, 0.32), [0, 0.18, 0])))
    const ax = perp(d)
    for (let j = 0; j <= nt; j++) {
      const s = j / nt; tpts.push(p)
      p = mad(p, d, L / nt)
      d = norm(rotate(d, ax, (0.45 + s * 3.4) / nt))
      if (p[1] < H * 0.03) p = [p[0], H * 0.03, p[2]]
    }
    const fl = flOf(t), p0 = phOf(t)
    m.at().root(fr.o, UP, false).bind(fl, p0)
    tube(m, cleanPath(tpts), {
      keepRoot: true, sides: 5, cap: 'point',
      radius: s => Math.max(H * 0.002, r1 * 0.46 * (1.15 - s * 0.72)) * Math.sqrt(smooth(0, 0.08, s)),
      paint: s => {
        const tip = smooth(0.58, 1, s)
        m.flex(L * 0.14, s, p0 + i * 0.19).skin(0.06 + tip * 0.65, 0.88, 0.16)
          .ink(mixc(pal.char, mixc(pal.bead, pal.hot, tip), tip), 0.7 + 0.3 * s)
          .glow(tip > 0.72 ? pal.hot : pal.bead, tip * 0.94 * ctx.lit)
      },
    })
  }
  return P
}

export function buildSlagvine(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ braid: 3, arch: 3, tangle: 2.5, trellis: 2.5 }))
  const pal = lithicPal(ctx, 'slag')
  const r0 = clamp(H * g.girth, H * 0.02, H * 0.046), a0 = rng.range(0, TAU)
  const beadCount = clamp(Math.round(g.beads ?? 18), 10, 28)

  if (plan === 'braid') {
    // 3 heavy clinker vines braiding into a gnarled rising column, then arching out and cascading down in sweeping briar whips.
    groundRoots(ctx, m, foot(r0 * 1.4), { stone: true, tone: pal.char })
    const strands = 3, turns = rng.range(1.4, 2.2), splitH = H * rng.range(0.58, 0.72), waist = r0 * 1.45
    const mainPaths = []
    for (let i = 0; i < strands; i++) {
      const ph = i / strands, nP = 28, ctrl = []
      for (let j = 0; j <= nP; j++) {
        const t = j / nP, ang = a0 + ph * TAU + Math.min(t, 0.68) * turns * TAU + Math.max(0, t - 0.68) * 1.4
        const sOut = smooth(0.62, 1, t)
        const rad = waist * (1.3 - 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.3))) + sOut * sOut * H * mix(0.32, 0.56, g.spread)
        const crest = splitH + Math.sin(sOut * Math.PI * 0.82) * (H - splitH) * 1.05 - sOut * sOut * H * 0.24
        const y = t < 0.62 ? mix(-H * 0.012, splitH, t / 0.62) : Math.max(H * 0.14, crest)
        ctrl.push([Math.cos(ang) * rad, y, Math.sin(ang) * rad])
      }
      mainPaths.push(slagVineStrand(ctx.fork('sv' + i), m, ctrl, r0 * 1.05, r0 * 0.32, {
        f0: 0, f1: 0.34, ph: 0.15, pal, seed: i * 4.3 + a0, beads: Math.round(beadCount * 1.15), tendrils: 4, thorns: 8,
      }))
    }
    // 3 lower/mid arching briar side-whips springing from the braided trunk to flesh out the thicket silhouette.
    for (let i = 0; i < 3; i++) {
      const t = 0.26 + i * 0.16, s0 = atPath(mainPaths[i % strands], t)
      const a = a0 + i * 2.15 + 0.6, out = [Math.cos(a), 0, Math.sin(a)], span = H * rng.range(0.28, 0.44)
      const endP = add(s0.p, [out[0] * span, H * rng.range(-0.08, 0.14), out[2] * span])
      endP[1] = Math.max(H * 0.16, endP[1])
      const midP = add(lerp(s0.p, endP, 0.52), [0, H * rng.range(0.16, 0.26), 0])
      slagVineStrand(ctx.fork('sw' + i), m, curve([s0.p, midP, endP], 14), r0 * 0.66, r0 * 0.24, {
        f0: t * 0.34, f1: t * 0.34 + 0.18, ph: 0.15, pal, seed: i * 8.1 + a0, inside: true, beads: Math.round(beadCount * 0.65), tendrils: 2, thorns: 5,
      })
    }
  } else if (plan === 'arch') {
    // Lush wild thicket bramble of 5-6 looping & plunging clinker runners linked by cross-arching whips.
    groundRoots(ctx, m, foot(r0 * 1.15), { stone: true, tone: pal.char })
    const k = clamp(Math.round(g.arms ?? 4) + 1, 4, 6)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.26, 0.26), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]]
      const span = H * mix(0.46, 0.84, g.spread) * rng.range(0.76, 1.12), h = H * rng.range(0.52, 0.98)
      const rootedEnd = i < k - 1 || rng.chance(0.55)
      const ctrl = rootedEnd
        ? [[out[0] * r0 * 1.1, -H * 0.012, out[2] * r0 * 1.1], add(mul(out, span * 0.2), [0, h * 0.78, 0]), add(add(mul(out, span * 0.55), mul(side, H * 0.1 * (i % 2 ? 1 : -1))), [0, h, 0]), add(mul(out, span * 0.88), [0, h * 0.46, 0]), [out[0] * span, -H * 0.012, out[2] * span]]
        : [[out[0] * r0 * 1.1, -H * 0.012, out[2] * r0 * 1.1], add(mul(out, span * 0.22), [0, h * 0.7, 0]), add(mul(out, span * 0.6), [0, h, 0]), add(add(mul(out, span * 0.94), mul(side, H * 0.1)), [0, h * 0.54, 0])]
      const archFlex = rootedEnd ? (t => Math.sin(Math.PI * t) * 0.18) : (t => t * 0.34)
      const P = slagVineStrand(ctx.fork('sa' + i), m, curve(ctrl, 22), r0 * 1.08, r0 * (rootedEnd ? 0.72 : 0.32), {
        flexAt: archFlex, ph: i / k, pal, seed: i * 6.1 + a0, beads: beadCount, tendrils: 3, thorns: 7,
      })
      const tMid = rng.range(0.32, 0.58), mid = atPath(P, tMid), sa = a + (i % 2 ? 1.2 : -1.2), sd = [Math.cos(sa), 0, Math.sin(sa)]
      const endP = add(mid.p, [sd[0] * H * 0.32, -mid.p[1] * 0.32 + H * 0.14, sd[2] * H * 0.32])
      endP[1] = Math.max(H * 0.12, endP[1])
      slagVineStrand(ctx.fork('sb' + i), m, curve([mid.p, add(lerp(mid.p, endP, 0.5), [0, H * 0.2, 0]), endP], 14), r0 * 0.64, r0 * 0.24, {
        f0: archFlex(tMid), f1: archFlex(tMid) + 0.16, ph: i / k, pal, seed: i * 9.3 + a0, inside: true, beads: Math.round(beadCount * 0.65), tendrils: 2, thorns: 4,
      })
    }
  } else if (plan === 'trellis') {
    // Organic Gothic slag archway: two buttressed clinker pillars curving toward a knotted crown, draped with sagging bead-laden vines.
    const span = H * mix(0.28, 0.44, g.spread), X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const posts = []
    for (const sg of [-1, 1]) {
      const h = H * (sg > 0 ? 0.96 : rng.range(0.82, 0.92))
      const footP = [X[0] * sg * span, 0, X[2] * sg * span]
      groundRoots(ctx, m, foot(r0 * 1.0, footP), { label: 'tr' + sg, share: 0.6, stone: true, tone: pal.char })
      const ctrl = [
        [footP[0], -H * 0.012, footP[2]],
        add(mul(X, sg * span * 1.05), add(mul(Z, sg * H * 0.04), [0, h * 0.42, 0])),
        add(mul(X, sg * span * 0.55), add(mul(Z, -sg * H * 0.04), [0, h * 0.82, 0])),
        add(mul(X, sg * span * 0.14), add(mul(Z, sg * H * 0.05), [0, h, 0])),
      ]
      posts.push(slagVineStrand(ctx.fork('tp' + sg), m, curve(ctrl, 20), r0 * 1.3, r0 * 0.42, {
        f0: 0, f1: 0.22, ph: 0.2, pal, seed: sg * 3.7 + a0, beads: Math.round(beadCount * 0.9), tendrils: 3, thorns: 7,
      }))
    }
    const bridges = rng.int(4, 5)
    for (let i = 0; i < bridges; i++) {
      const tA = mix(0.26, 0.9, i / Math.max(1, bridges - 1)), tB = clamp(tA + rng.range(-0.14, 0.14), 0.24, 0.92)
      const pA = atPath(posts[0], tA).p, pB = atPath(posts[1], tB).p
      const sag = dist(pA, pB) * rng.range(0.2, 0.36), bow = (i % 2 ? 1 : -1) * H * 0.09
      const mid = add(lerp(pA, pB, 0.5), add(mul(Z, bow), [0, -sag, 0]))
      mid[1] = Math.max(H * 0.14, mid[1])
      slagVineStrand(ctx.fork('tb' + i), m, curve([pA, mid, pB], 16), r0 * 0.68, r0 * 0.62, {
        f0: tA * 0.22, f1: tB * 0.22, ph: 0.2, pal, seed: i * 5.2 + a0, inside: true, beads: Math.round(beadCount * 0.95), tendrils: 2, thorns: 4,
      })
    }
  } else {
    // Tangle: gnarled forked clinker shrub wrapped by a climbing spiral slag creeper thick with crawling molten beads.
    groundRoots(ctx, m, foot(r0 * 1.15), { stone: true, tone: pal.char })
    const G = new Grower(rng)
    const roots = clamp(Math.round((g.arms ?? 4) * 0.65), 2, 3)
    const grow = (p, d, L, rad, level, from) => {
      const last = level >= 2
      const b = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: rad, r1: rad * (last ? 0.38 : 0.72), steps: 6, wander: 0.82, rise: 0.22, depth: level, from, tip: last })
      if (last) return
      const e = b.nodes[b.nodes.length - 1], n = level === 0 ? rng.int(2, 3) : (rng.chance(0.5) ? 3 : 2)
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, TAU), x = perp(b.dir), s = add(mul(x, Math.cos(a)), mul(cross(b.dir, x), Math.sin(a)))
        grow(e.p, norm(add(b.dir, mul(s, mix(0.58, 1.18, g.spread)))), L * 0.76, rad * 0.7, level + 1, e)
      }
    }
    for (let i = 0; i < roots; i++) {
      const a = a0 + i / roots * TAU + rng.range(-0.3, 0.3)
      grow([Math.cos(a) * r0, -H * 0.01, Math.sin(a) * r0], outDir(a, mix(0.3, 0.74, g.spread)), H * 0.36, r0 * 1.12, 0)
    }
    const sk = G.done()
    for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.08 && q.t > 0.2) q.p[1] = H * 0.08
    sk.limbs.forEach((l, li) => {
      const pts = l.nodes.map(q => q.p), n0 = l.nodes[0], n1 = l.nodes[l.nodes.length - 1]
      slagVineStrand(ctx.fork('st' + li), m, pts, n0.r, n1.r, {
        f0: n0.flex * 0.32, f1: n1.flex * 0.32, phAt: t => mix(n0.phase, n1.phase, t), pal, seed: li * 4.7 + a0,
        inside: l.depth > 0, beads: Math.max(5, Math.round(beadCount * (l.depth === 0 ? 0.72 : 0.45))), tendrils: l.depth >= 2 ? 2 : 0, thorns: l.depth === 0 ? 5 : 3,
      })
    })
    // Climbing spiral slag creeper winding up around the primary limb from the ground, laden with molten beads.
    const host = sk.limbs[0], hostPts = host.nodes.map(n => n.p), nC = 22, climb = []
    for (let j = 0; j <= nC; j++) {
      const t = j / nC, q = atPath(hostPts, t), a = a0 + t * TAU * 2.1
      const hr = mix(r0 * 2.0, r0 * 1.35, t) * (1 + 0.35 * Math.sin(t * Math.PI))
      const pt = [q.p[0] + Math.cos(a) * hr, j === 0 ? -H * 0.012 : Math.max(H * 0.06, q.p[1] + H * 0.16 * t * t), q.p[2] + Math.sin(a) * hr]
      climb.push(pt)
    }
    slagVineStrand(ctx.fork('sc0'), m, climb, r0 * 0.68, r0 * 0.28, {
      f0: 0, f1: 0.28, ph: host.nodes[0].phase, pal, seed: a0 + 19.3, beads: Math.round(beadCount * 0.9), tendrils: 2, thorns: 4,
    })
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 3. IRONFERNS ('meadow') — tall rusted wrought-iron fronds that unroll from
//    bold coiled iron fiddlehead scrolls, throwing fiery sparks at every tip
// ---------------------------------------------------------------------------

/** One rusted forged-iron frond that unrolls to fraction `unroll` (0.32 bold scroll .. 1 full blade) with fiery sparks at tips. */
function ironFrond(ctx, m, base, dir, L, W, {
  arch = 0.85, unroll = 0.85, pairs = 12, rust = 0.55, seed = 0, phase = 0, flex0 = 0, pal, sparks = true,
} = {}) {
  const { rng, height: H } = ctx, N = ctx.k(30, 14)
  const hl = Math.hypot(dir[0], dir[2]), out = hl > 1e-4 ? [dir[0] / hl, 0, dir[2] / hl] : [1, 0, 0], side = [-out[2], 0, out[0]]
  const pts = []
  let p = base, d = norm(dir)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    pts.push(p)
    const coiled = smooth(unroll - 0.06, Math.min(1, unroll + 0.06), t)
    const cFrac = clamp((t - unroll) / Math.max(0.14, 1 - unroll))
    // Keep the coiled fiddlehead spiral wide enough to read boldly as a wrought-iron scroll in silhouette.
    const step = (L / N) * (1 - 0.42 * coiled * cFrac)
    p = mad(p, d, Math.max(L / N * 0.34, step))
    const bend = coiled > 0.02
      ? (0.28 + arch * 0.85 + coiled * (10.5 + 15.5 * cFrac)) / N
      : (0.16 + arch * 1.15 * (0.18 + 1.35 * t * t)) / N
    d = norm(rotate(d, side, -bend))
    if (p[1] < H * 0.03) p = [p[0], H * 0.03, p[2]]
  }
  const clean = cleanPath(pts), amp = L * 0.085
  // Keep along = 0 across the crown overlap (t <= 0.06) and saturate smoothly inside the tight scroll so iron curls move cleanly.
  const alongAt = t => smooth(0.06, Math.min(1, unroll + 0.18), t) * 0.82

  // 1. Forged squared wrought-iron rachis with deep rust patina and incandescent heated tip.
  m.at().bind(flex0, 0)
  tube(m, clean, {
    keepRoot: true, sides: 8, facets: 4, cap: 'point',
    radius: t => clamp(L * 0.016 * (1.28 - t * 0.78), H * 0.0028, H * 0.028) * Math.sqrt(smooth(0, 0.04, t)),
    paint: (t, a, wp) => {
      const rn = clamp(rust + 0.48 * fbm(wp[0] / H * 18 + seed, wp[1] / H * 18, wp[2] / H * 18, 2) - t * 0.18)
      const tipHot = smooth(0.8, 1, t)
      const metal = mixc(pal.steel, pal.iron, 0.25 + 0.6 * t)
      const rusted = mixc(metal, mixc(pal.rust, pal.ochre, smooth(0.48, 1, rn)), smooth(0.24, 0.76, rn))
      const col = mixc(mixc(rusted, ctx.mark(rusted, wp, t), 0.15), pal.ember, tipHot * 0.82)
      m.flex(amp, alongAt(t), phase).skin(0.04 + tipHot * 0.5, mix(0.84, 0.14, smooth(0.25, 0.78, rn)), 0.14 * (1 - rn))
        .ink(col, 0.62 + 0.38 * t)
        .glow(tipHot > 0.68 ? pal.spark : pal.ember, tipHot * 0.9 * ctx.lit)
    },
  })

  // 2. Paired serrated forged-iron pinnae unfurling along the unrolled portion of the rachis.
  const np = Math.max(4, ctx.count(Math.round(pairs * clamp(unroll * 1.06, 0.32, 1))))
  const nu = 4, nv = ctx.k(7, 4), maxF = Math.min(0.92, unroll + 0.03)
  for (let i = 0; i < np; i++) {
    const f = mix(0.14, maxF, i / Math.max(1, np - 1)), s0 = atPath(clean, f), aBase = alongAt(f)
    const tq = s0.d, rawLat = sub(side, mul(tq, dot(side, tq))), lat0 = len(rawLat) > 1e-4 ? norm(rawLat) : perp(tq), nn = norm(cross(tq, lat0))
    const unfurl = smooth(unroll + 0.04, unroll - 0.14, f)
    const env = Math.sin(Math.PI * clamp(f * 0.9 + 0.06)) ** 0.65 * (1.16 - 0.35 * f) * (0.25 + 0.75 * unfurl)
    const pinL = W * env * rng.range(0.9, 1.1), pinW = pinL * 0.29
    if (pinL < H * 0.015) continue

    for (const sg of [-1, 1]) {
      const sweep = mix(0.42, 1.02, f) + (1 - unfurl) * 0.48
      const pDir = norm(add(mul(lat0, sg), add(mul(tq, sweep), mul(nn, 0.2))))
      const pSide = norm(cross(pDir, nn)), pUp = cross(pSide, pDir)
      const ptAt = (u, v) => {
        const x = (u - 0.5) * 2
        const saw = 1 - 0.28 * Math.abs(Math.sin(v * Math.PI * 5)) ** 2 * smooth(0.1, 0.9, v)
        const bw = pinW * Math.sin(Math.PI * Math.min(1, 0.05 + v * 0.95)) ** 0.58 * saw
        const keel = (1 - Math.abs(x)) * bw * 0.3 - v * v * pinL * 0.16
        const pt = add(s0.p, add(mul(pDir, v * pinL), add(mul(pSide, x * bw * 0.5), mul(pUp, keel))))
        return [pt[0], Math.max(H * 0.02, pt[1]), pt[2]]
      }
      m.at().bind(flex0, 0)
      surface(m, nu, nv, ptAt, {
        thin: true,
        paint: (u, v, pp) => {
          const ax = Math.abs(u - 0.5) * 2, along = clamp(aBase + v * 0.18)
          const rn = clamp(rust + 0.52 * fbm(pp[0] / H * 22 + seed, pp[1] / H * 22, pp[2] / H * 22, 2) - (1 - ax) * 0.22 - smooth(0.84, 1, ax) * 0.28 - v * 0.12)
          const tipGlow = smooth(0.72, 1, v) * smooth(0.4, 0.92, f)
          const bareEdge = smooth(0.76, 1, ax) + smooth(0.24, 0, ax) * 0.85
          const metal = mixc(pal.steel, pal.iron, clamp(0.28 + 0.55 * bareEdge))
          const rusted = mixc(metal, mixc(pal.rust, pal.ochre, smooth(0.42, 1, rn)), smooth(0.28, 0.78, rn))
          const col = mixc(mixc(rusted, ctx.mark(rusted, pp, along), 0.14), pal.ember, tipGlow * 0.82)
          m.flex(amp, along, phase)
            .skin(0.04 + tipGlow * 0.48, mix(0.9, 0.12, smooth(0.26, 0.76, rn)), clamp(0.22 * (1 - rn)))
            .ink(col, 0.68 + 0.32 * v)
            .glow(tipGlow > 0.68 ? pal.spark : pal.ember, tipGlow * 0.85 * ctx.lit)
        },
      })
      // Crackling fiery forge spark bursts on the tips of select upper pinnae.
      if (sparks && i > np * 0.52 && i % 2 === 0 && pinL > H * 0.04) {
        const tipP = ptAt(0.5, 1)
        sparkBurst(ctx, m, tipP, pDir, H * rng.range(0.026, 0.044), {
          pal, amp, along: clamp(aBase + 0.18), phase, count: 5, seed: seed + i * 3.1 + sg,
        })
      }
    }
  }

  // 3. Dramatic fiery forge spark burst welded to the curling tip of every frond & fiddlehead.
  if (sparks) {
    const end = clean[clean.length - 1], endDir = norm(sub(end, clean[clean.length - 2]))
    const tight = unroll < 0.58
    const sDir = tight ? norm(add(mul(side, 0.7), add(mul(out, 0.45), [0, 0.55, 0]))) : endDir
    const sSize = H * (tight ? rng.range(0.038, 0.06) : rng.range(0.062, 0.104))
    sparkBurst(ctx, m, end, sDir, sSize, {
      pal, amp, along: alongAt(1), phase, count: tight ? rng.int(5, 7) : rng.int(8, 11), seed: seed + 13.7,
    })
  }
}

export function buildIronfern(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ shuttlecock: 3, scrolls: 3.2, fountain: 2.4, pedestal: 2.4 }))
  const pal = lithicPal(ctx, 'iron'), a0 = rng.range(0, TAU)
  const nFronds = clamp(Math.round(g.arms ?? 10), 6, 14), pairs = clamp(Math.round(g.pairs ?? 12), 7, 15)
  const rust = clamp(g.rust ?? 0.55, 0.25, 0.92), arch = clamp(g.arch ?? 0.8, 0.4, 1.25)

  let crownBase = [0, H * 0.025, 0], flex0 = 0
  if (plan === 'pedestal') {
    // Forged iron-plated tree-fern pedestal trunk with overlapping rusted iron scale plates (rigid against beat/breath).
    const th = H * rng.range(0.32, 0.44), tr = H * rng.range(0.048, 0.068)
    const G = new Grower(rng)
    G.limb([0, -H * 0.01, 0], outDir(a0, rng.range(0.04, 0.14)), th, { r0: tr * 1.24, r1: tr * 0.88, steps: 10, wander: 0.14, flare: 0.8 })
    const sk = G.done(), pts = even(sk.limbs[0].nodes.map(q => q.p), 14), tri = m.solid.length
    m.at()
    rigid(m, () => {
      tube(m, pts, {
        keepRoot: true, sides: 12, facets: 6, cap: 'round',
        radius: t => mix(tr * 1.24, tr * 0.86, t) * (1 + 0.1 * Math.sin(t * 36)),
        paint: (t, a, p) => {
          const rn = clamp(rust + 0.42 * fbm(p[0] / H * 18 + a0, p[1] / H * 18, p[2] / H * 18, 2))
          const ringSeam = Math.max(0, -Math.sin(t * 36)) ** 4
          const c = mixc(pal.steel, mixc(pal.rust, pal.ochre, rn), smooth(0.22, 0.78, rn + ringSeam * 0.35))
          m.bind(t * 0.1, 0).flex(0).skin(0.03, mix(0.82, 0.14, rn), 0.14).ink(c, ctx.ground(p) * (1 - ringSeam * 0.35)).glow()
        },
      })
      seal(m, tri)
      // Overlapping dark forged iron scale-plates cladding the pedestal trunk.
      const nSc = 18
      for (let i = 0; i < nSc; i++) {
        const t = mix(0.14, 0.88, i / (nSc - 1)), s0 = atPath(pts, t), a = i * GOLDEN + a0
        const out = [Math.cos(a), 0, Math.sin(a)], rT = mix(tr * 1.15, tr * 0.86, t)
        const p = mad(s0.p, out, rT * 0.72)
        m.bind(t * 0.1, 0).flex(0)
        turned(m, p, norm(add(mul(out, 0.55), [0, 0.84, 0])), tr * 0.38, [[0, -0.3], [0.85, 0], [0.7, 0.9], [0, 1.55]], {
          sides: 4,
          paint: v => m.skin(0.03, 0.65 - v * 0.3, 0.14).ink(mixc(pal.steel, pal.rust, clamp(rust * 0.6 + v * 0.45)), 0.6 + 0.4 * v).glow(),
        })
      }
    })
    crownBase = mad(sk.tips[0].p, sk.tips[0].dir, sk.tips[0].r * 0.18); flex0 = 0.1
    groundRoots(ctx, m, sk, { stone: true, tone: pal.steel })
  } else {
    groundRoots(ctx, m, foot(H * 0.085), { stone: true, tone: pal.steel })
    const hr = H * 0.085
    m.at(safeFrame([0, hr * 0.32, 0], UP), hr).bind(0, 0)
    rigid(m, () => {
      surface(m, ctx.k(16, 8), ctx.k(10, 5), (u, v) => {
        const a = u * TAU, b = v * Math.PI, k = 1 + 0.14 * Math.sin(a * 6 + v * 7) * Math.sin(b)
        return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * 0.62, Math.sin(a) * Math.sin(b) * k]
      }, {
        loop: true,
        paint: (u, v) => m.flex(0).skin(0.04, 0.58, 0.12).ink(mixc(pal.steel, pal.rust, 0.3 + 0.35 * v), 0.58 + 0.42 * v).glow(),
      })
    }, 0, 0)
    m.at()
  }

  // Entire forged-iron crown is rigid against beating/breathing/throbbing (part=0, root=pos) while fronds sway smoothly with flex().
  m.at().bind(flex0, 0)
  rigid(m, () => {
    if (plan === 'pedestal') {
      const hr = H * 0.06
      m.at(safeFrame(crownBase, UP), hr)
      surface(m, ctx.k(14, 8), ctx.k(8, 4), (u, v) => {
        const a = u * TAU, b = v * Math.PI, k = 1 + 0.12 * Math.sin(a * 6 + v * 5) * Math.sin(b)
        return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b) * 0.68, Math.sin(a) * Math.sin(b) * k]
      }, {
        loop: true,
        paint: (u, v) => m.flex(0).skin(0.04, 0.58, 0.12).ink(mixc(pal.steel, pal.rust, 0.3 + 0.35 * v), 0.58 + 0.42 * v).glow(),
      })
      m.at()
    }
    const frondLen = H * (plan === 'pedestal' ? 0.72 : 1.05)
    for (let i = 0; i < nFronds; i++) {
      const q = Math.sqrt((i + 0.35) / nFronds)
      const a = plan === 'fountain' ? a0 + (i / Math.max(1, nFronds - 1) - 0.5) * 2.5 + rng.range(-0.14, 0.14) : a0 + i * GOLDEN
      // Tall regal shuttlecock vase angles so fronds soar proudly upward before arching out and coiling.
      const tilt = plan === 'scrolls'
        ? mix(0.08, 0.52 * g.spread + 0.12, q)
        : plan === 'fountain'
          ? mix(0.14, 0.68, q)
          : mix(0.1, 0.58 * g.spread + 0.14, q)
      // Inner fronds stand tall as dramatic coiled wrought-iron fiddlehead scrolls; outer fronds unfurl into arched rusted blades.
      const unroll = plan === 'scrolls'
        ? (q < 0.55 ? rng.range(0.36, 0.58) : rng.range(0.62, 0.84))
        : q < 0.34 ? rng.range(0.34, 0.52) : q < 0.62 ? rng.range(0.66, 0.84) : rng.range(0.86, 1.0)
      const L = frondLen * (plan === 'scrolls' && q < 0.5 ? rng.range(0.82, 1.08) : mix(0.72, 1.06, Math.min(1, q * 1.15))) * rng.range(0.9, 1.08)
      const W = L * rng.range(0.18, 0.25)
      const start = add(crownBase, [Math.cos(a) * H * 0.02 * q, 0, Math.sin(a) * H * 0.02 * q])
      ironFrond(ctx.fork('if' + i), m, start, outDir(a, tilt), L, W, {
        arch: arch * mix(0.55, 1.08, q), unroll, pairs, rust: clamp(rust + (q - 0.45) * 0.28),
        seed: i * 2.7 + a0, phase: a / TAU, flex0, pal, sparks: true,
      })
    }
  }, flex0, 0)
  m.at()
}

// ---------------------------------------------------------------------------
// 4. METEORBLOOMS — dark deeply-cratered iron-nickel meteorite cracked open,
//    a vivid blazing flower of licking fire grown straight out of the crack
// ---------------------------------------------------------------------------

/** Generate well-spaced deep circular impact craters (regmaglypts) over a meteorite shell. */
function makeCraters(rng, count, seed) {
  const out = []
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + 0.5) / count * 1.9, r2 = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + seed
    const d = norm([Math.cos(a) * r2 + rng.range(-0.18, 0.18), y + rng.range(-0.15, 0.15), Math.sin(a) * r2 + rng.range(-0.18, 0.18)])
    const big = i < Math.max(4, Math.round(count * 0.28))
    out.push({ d, r: big ? rng.range(0.28, 0.44) : rng.range(0.16, 0.27), depth: big ? rng.range(0.14, 0.22) : rng.range(0.08, 0.14) })
  }
  return out
}

/**
 * A vivid botanical flower of living fire erupting cleanly from the meteorite crack.
 * Rises narrow through the crack throat to stay clear of the rigid iron rims (zero slip),
 * then flares into 3 layered whorls of vivid crimson-orange-gold licking flame petals,
 * translucent fire-haze veils, and blazing ember stamens.
 */
function fireFlower(ctx, m, base, axis, R, { pal, petals = 8, seed = 0, phase = 0, depth = 0.22 } = {}) {
  const { rng, lit } = ctx, f = safeFrame(base, axis)

  // Blazing molten hearth dome sealing the crack floor right up to the fire flower's pivot at y = 0 (zero slip on beat).
  m.at(f, R).bind(0, 0)
  rigid(m, () => {
    surface(m, ctx.k(20, 10), ctx.k(10, 5), (u, v) => {
      const a = u * TAU, b = v * Math.PI, r = 0.2 * (1 + 0.08 * Math.sin(a * 5 + seed))
      const y = mix(-depth, 0.012, 0.5 - 0.5 * Math.cos(b))
      return [Math.cos(a) * Math.sin(b) * r, y, Math.sin(a) * Math.sin(b) * r]
    }, {
      loop: true,
      paint: (u, v) => {
        const hot = 0.4 + 0.6 * v
        m.flex(0).skin(0.68, 0.45, 0.05).ink(mixc(pal.fire, pal.white, hot * 0.72), 1).glow(hot > 0.72 ? pal.white : pal.flame, (0.72 + 0.28 * hot) * lit)
      },
    })
  }, 0, 0)

  // Whole fire bloom pivots as one fiery body at base (clear of the rigid iron rims).
  m.at().bind(0, phase)
  holdPivot(m, base, f.y, () => {
    m.at(f, R)
    // 1. Three whorls of rich, vivid crimson-orange-gold licking flame petals flaring cleanly above the cracked jaws.
    const nu = ctx.k(8, 5), nv = ctx.k(18, 8)
    const whorlCfg = [
      { k: petals, L: 1.14, W: 0.44, flareOut: 0.76, rise: 0.84, droop: 0.22 },
      { k: Math.max(5, petals - 1), L: 1.02, W: 0.36, flareOut: 0.46, rise: 1.02, droop: 0.12 },
      { k: Math.max(4, petals - 3), L: 0.76, W: 0.26, flareOut: 0.24, rise: 1.08, droop: 0.05 },
    ]
    for (let w = 0; w < 3; w++) {
      const cfg = whorlCfg[w]
      for (let i = 0; i < cfg.k; i++) {
        const a = (i + w * 0.42) / cfg.k * TAU + seed + rng.range(-0.07, 0.07), pPh = (phase + a / TAU) % 1
        const rad = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
        const pL = cfg.L * rng.range(0.88, 1.14), pW = cfg.W * rng.range(0.88, 1.12), lick = rng.range(2.4, 4.0)
        surface(m, nu, nv, (u, v) => {
          const x = (u - 0.5) * 2, ax = Math.abs(x)
          // Rise narrowly up through the cleft (v < 0.28), then flare dramatically outward above the meteorite rim.
          const throat = smooth(0, 0.3, v), spreadV = smooth(0.22, 0.92, v)
          const env = v === 0 || v === 1 ? 0 : Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) ** 0.58 * (1 - 0.3 * v)
          const tongue = 1 + 0.28 * Math.sin(v * lick * Math.PI + i * 1.4) * smooth(0.26, 0.92, v) * ax
          const bw = pW * 0.5 * env * (0.1 + 0.9 * throat) * tongue
          const twist = Math.sin(v * Math.PI * 1.7 + i * 1.5 + seed) * 0.2 * spreadV
          const r = spreadV ** 1.18 * pL * cfg.flareOut + Math.sin(v * Math.PI * 1.3) * 0.05 * throat
          const tipLift = Math.max(0, v - 0.78) ** 2 * pL * 0.45
          const y = v * pL * cfg.rise - Math.max(0, v - 0.55) ** 2 * pL * cfg.droop + tipLift + ax * ax * bw * 0.22
          const cup = (1 - ax * ax) * bw * 0.34
          return [
            rad[0] * (r + cup) + side[0] * (x * bw + twist * pW),
            y,
            rad[2] * (r + cup) + side[2] * (x * bw + twist * pW),
          ]
        }, {
          thin: true,
          paint: (u, v) => {
            const ax = Math.abs(u - 0.5) * 2
            const vein = (1 - smooth(0, 0.24, ax)) * 0.72 + smooth(0.75, 1, ax) * 0.35
            const heat = clamp((1 - v * 0.65) * 0.82 + vein * 0.38 - w * 0.04)
            // Rich vivid fire ramp: white-hot core only at deep heart -> fiery gold -> tangerine -> deep crimson-red licking tips.
            const c = v < 0.18
              ? mixc(pal.white, pal.flame, v / 0.18)
              : v < 0.55
                ? mixc(pal.flame, pal.fire, (v - 0.18) / 0.37 * (0.55 + 0.45 * ax))
                : mixc(pal.fire, pal.deep, smooth(0.55, 0.96, v) * (0.45 + 0.55 * ax))
            m.flex(0.22, smooth(0.08, 1, v), pPh).skin(0.72 + 0.16 * (1 - v), 0.32, 0.06).ink(c, 1)
              .glow(heat > 0.78 ? pal.white : heat > 0.44 ? pal.flame : pal.fire, clamp(0.45 + 0.55 * heat) * lit)
          },
        })
      }
    }

    // 2. Translucent rising fire-haze veils curling above the outer flame petals.
    const nv2 = ctx.k(12, 6), nVeil = 4
    for (let i = 0; i < nVeil; i++) {
      const a0 = i / nVeil * TAU + seed + 0.35, pPh = (phase + i / nVeil) % 1
      surface(m, 5, nv2, (u, v) => {
        const x = (u - 0.5) * 2, a = a0 + v * 1.55 * (i % 2 ? 1 : -1)
        const r = smooth(0.22, 0.84, v) * 0.48 * (1 - v * 0.18), w = 0.24 * Math.sin(Math.PI * v) ** 0.6 * smooth(0, 0.24, v)
        const rad = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
        return [rad[0] * r + side[0] * x * w, v * 1.32, rad[2] * r + side[2] * x * w]
      }, {
        glass: true,
        paint: (u, v) => {
          const mid = 1 - Math.abs(u - 0.5) * 2, fade = Math.sin(Math.PI * v) ** 0.55 * smooth(1, 0.55, v)
          m.flex(0.3, smooth(0.08, 1, v), pPh).skin(0.95 - mid * fade * 0.14, 0.22, 0.12)
            .ink(mixc(pal.deep, pal.flame, (1 - v) * 0.85), 1)
            .glow(v < 0.35 ? pal.flame : pal.fire, clamp(fade * (0.35 + 0.55 * mid)) * lit)
        },
      })
    }

    // 3. Crown of arching blazing ember stamens + twisted incandescent central flame-pistil spire.
    const ns = ctx.count(10) + 4
    for (let i = 0; i < ns; i++) {
      const a = i * GOLDEN + seed, fl = rng.range(0.24, 0.48), h = rng.range(0.58, 1.02), pPh = (phase + i / ns) % 1
      const pts = curve([
        [0, 0, 0],
        [Math.cos(a) * fl * 0.26, h * 0.52, Math.sin(a) * fl * 0.26],
        [Math.cos(a) * fl, h, Math.sin(a) * fl],
      ], ctx.k(8, 4))
      tube(m, pts, {
        keepRoot: true, sides: 4, cap: 'point', radius: t => mix(0.022, 0.008, t) * Math.sqrt(smooth(0, 0.08, t)),
        paint: t => m.flex(0.24, smooth(0.08, 1, t), pPh).skin(0.75, 0.5, 0.05).ink(mixc(pal.white, pal.fire, t * 0.85), 1).glow(t < 0.35 ? pal.white : pal.flame, (0.72 + 0.28 * (1 - t)) * lit),
      })
      const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2]))
      turned(m, mad(e, d, -0.02), d, 0.042, PROFILES.drop, {
        sides: 6,
        paint: v => m.flex(0.24, 1, pPh).skin(0.8, 0.7, 0.05).ink(mixc(pal.flame, pal.white, v), 1).glow(pal.white, 0.98 * lit),
      })
    }
    const spPts = Array.from({ length: 12 }, (_, i) => {
      const t = i / 11, a = t * 5.2 + seed, r = 0.065 * Math.sin(t * Math.PI)
      return [Math.cos(a) * r, t * 1.18, Math.sin(a) * r]
    })
    tube(m, spPts, {
      keepRoot: true, sides: 6, cap: 'point', radius: t => 0.044 * (1 - t * 0.85) * Math.sqrt(smooth(0, 0.08, t)),
      paint: t => m.flex(0.2, smooth(0.08, 1, t), phase).skin(0.85, 0.4, 0.05).ink(mixc(pal.white, pal.flame, t * 0.78), 1).glow(t < 0.5 ? pal.white : pal.flame, 0.96 * lit),
    })
  }, 1)
  m.at()
}

/** Craggy shattered impact-crater rubble ring of angular iron-slag shards grounding a meteorite cleanly in the earth. */
function impactRubble(ctx, m, center, R, pal, seed) {
  const { rng, height: H, lit } = ctx
  m.at().bind(0, 0)
  rigid(m, () => {
    // Low fused dark slag mound wedged directly beneath the meteorite base.
    const nu = ctx.k(24, 12), nv = ctx.k(6, 4), tri = m.solid.length
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU, q = 1 - v
      const grit = 1 + 0.14 * fbm(Math.cos(a) * 3 + seed, Math.sin(a) * 3, seed, 2)
      const r = v === 1 ? 0 : R * q * 0.98 * grit
      const y = v === 0 ? -Math.min(H * 0.015, R * 0.04) : R * 0.24 * Math.sin(v * Math.PI * 0.5)
      return [center[0] + Math.cos(a) * r, y, center[2] + Math.sin(a) * r]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const hot = smooth(0.65, 1, v)
        m.flex(0).skin(0.03 + hot * 0.45, 0.35, 0.14)
          .ink(mixc(pal.crust, mixc(pal.iron, pal.fire, hot * 0.8), 0.2 + 0.65 * v), ctx.ground(p))
          .glow(pal.fire, hot * 0.7 * lit)
      },
    })
    seal(m, tri)
    // 7–9 jagged tilted angular meteorite-ejecta iron shards wedged round the impact pit rim.
    const nShards = rng.int(7, 9)
    const shardProf = [[0, -0.35], [0.95, 0], [1.05, 0.55], [0.72, 1.25], [0.22, 1.75], [0, 1.95]]
    for (let i = 0; i < nShards; i++) {
      const a = i / nShards * TAU + seed + rng.range(-0.22, 0.22)
      const rad = R * rng.range(0.68, 0.96), sz = R * rng.range(0.16, 0.28)
      const p = [center[0] + Math.cos(a) * rad, -H * 0.008, center[2] + Math.sin(a) * rad]
      const dir = norm([Math.cos(a) * rng.range(0.45, 0.95), rng.range(0.55, 0.95), Math.sin(a) * rng.range(0.45, 0.95)])
      turned(m, p, dir, sz, shardProf, {
        sides: 5,
        section: ang => 1 + 0.26 * Math.sin(ang * 3 + i * 2.1 + seed),
        paint: v => {
          const rim = smooth(0.55, 1, v)
          m.flex(0).skin(0.03, 0.48 + rim * 0.32, 0.2).ink(mixc(pal.crust, pal.iron, 0.22 + 0.58 * rim), 0.55 + 0.45 * v).glow()
        },
      })
    }
  }, 0, 0)
  m.at()
}

export function buildMeteorbloom(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ cloven: 3, shattered: 2.8, impact: 2.6, twin: 2.2 }))
  const pal = lithicPal(ctx, 'meteor'), a0 = rng.range(0, TAU)
  const petals = clamp(Math.round(g.petals ?? 8), 5, 11), split = clamp(g.split ?? 0.65, 0.35, 1)
  const bloomSz = clamp(g.tipSize ?? 1, 0.78, 1.32)
  const craters = ctx.once('craters', r => makeCraters(r, clamp(Math.round(g.craters ?? 18), 12, 26), a0))

  const sit = 0.86
  if (plan === 'cloven') {
    // Two heavy blackened cratered iron meteorite halves cleaved apart, a blazing fire flower surging from the jagged cleft.
    const R = H * rng.range(0.3, 0.36), sep = R * mix(0.54, 0.72, split), X = [Math.cos(a0), 0, Math.sin(a0)]
    impactRubble(ctx, m, [0, 0, 0], R * 1.25, pal, a0)
    groundRoots(ctx, m, foot(R * 0.58), { stone: true, tone: pal.crust })
    for (const sg of [-1, 1]) {
      const r = R * (sg > 0 ? 1 : 0.92), c = [X[0] * sg * sep, r * sit, X[2] * sg * sep]
      const openDir = norm([-X[0] * sg * 0.72, 0.7, -X[2] * sg * 0.72])
      craterShell(ctx, m, c, openDir, r, {
        openAngle: 1.36, thick: 0.3, craters, seed: a0 + (sg > 0 ? 1.2 : 4.8), pal, stretch: [0.96, 1.04, 0.9],
      })
    }
    const fR = H * 0.58 * bloomSz
    fireFlower(ctx.fork('mf0'), m, [0, R * 0.56, 0], UP, fR, {
      pal, petals, seed: a0, phase: 0.15, depth: R * 0.48 / fR,
    })
  } else if (plan === 'shattered') {
    // 3–4 splayed heavy cratered iron chunks blasted outward around a central blazing impact caldera.
    const nLobes = rng.int(3, 4), R = H * rng.range(0.26, 0.32), sep = R * mix(0.6, 0.8, split)
    impactRubble(ctx, m, [0, 0, 0], R * 1.35, pal, a0)
    groundRoots(ctx, m, foot(R * 0.6), { stone: true, tone: pal.crust })
    for (let i = 0; i < nLobes; i++) {
      const a = a0 + i / nLobes * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)]
      const r = R * rng.range(0.84, 1.06), c = [out[0] * sep, r * sit, out[2] * sep]
      const openDir = norm([-out[0] * 0.65, 0.76, -out[2] * 0.65])
      craterShell(ctx, m, c, openDir, r, {
        openAngle: 1.42, thick: 0.28, craters, seed: a0 + i * 3.1, pal, stretch: [0.92, 1.05, 0.94],
      })
    }
    const fR = H * 0.62 * bloomSz
    fireFlower(ctx.fork('mf0'), m, [0, R * 0.54, 0], UP, fR, {
      pal, petals: petals + 1, seed: a0, phase: 0.2, depth: R * 0.46 / fR,
    })
  } else if (plan === 'impact') {
    // One massive heavy iron meteorite embedded at impact angle, cracked cleanly open on its tilted shoulder.
    const R = H * rng.range(0.36, 0.43), out = [Math.cos(a0), 0, Math.sin(a0)]
    const c = [-out[0] * R * 0.1, R * sit, -out[2] * R * 0.1]
    const openDir = norm([out[0] * 0.44, 0.9, out[2] * 0.44])
    impactRubble(ctx, m, [c[0], 0, c[2]], R * 1.2, pal, a0)
    groundRoots(ctx, m, foot(R * 0.6, [c[0], 0, c[2]]), { stone: true, tone: pal.crust })
    craterShell(ctx, m, c, openDir, R, {
      openAngle: mix(1.06, 1.26, split), thick: 0.3, craters, seed: a0 + 2.5, pal, stretch: [1.02, 1.04, 0.92],
    })
    const fR = H * 0.56 * bloomSz
    fireFlower(ctx.fork('mf0'), m, mad(c, openDir, R * 0.24), openDir, fR, {
      pal, petals, seed: a0 + 1, phase: 0.1, depth: R * 0.98 / fR,
    })
  } else {
    // Twin: one primary cracked iron meteorite + one smaller fused companion beside it, both blooming with vivid fire.
    const R1 = H * 0.31, R2 = R1 * rng.range(0.58, 0.72), X = [Math.cos(a0), 0, Math.sin(a0)]
    const c1 = [-X[0] * R1 * 0.48, R1 * sit, -X[2] * R1 * 0.48], c2 = [X[0] * (R1 + R2) * 0.85, R2 * sit, X[2] * (R1 + R2) * 0.85]
    impactRubble(ctx, m, [c1[0], 0, c1[2]], R1 * 1.16, pal, a0)
    impactRubble(ctx, m, [c2[0], 0, c2[2]], R2 * 1.16, pal, a0 + 3)
    groundRoots(ctx, m, foot(R1 * 0.58, [c1[0], 0, c1[2]]), { stone: true, tone: pal.crust })
    const d1 = norm([-X[0] * 0.32, 0.95, -X[2] * 0.32]), d2 = norm([X[0] * 0.46, 0.89, X[2] * 0.46])
    craterShell(ctx, m, c1, d1, R1, { openAngle: 1.2, thick: 0.29, craters, seed: a0, pal, stretch: [1, 1.04, 0.94] })
    craterShell(ctx, m, c2, d2, R2, { openAngle: 1.16, thick: 0.29, craters, seed: a0 + 7.1, pal, stretch: [1, 1.04, 0.94] })
    const fR1 = H * 0.54 * bloomSz, fR2 = H * 0.34 * bloomSz
    fireFlower(ctx.fork('mf0'), m, mad(c1, d1, R1 * 0.22), d1, fR1, { pal, petals, seed: a0, phase: 0.1, depth: R1 * 0.96 / fR1 })
    fireFlower(ctx.fork('mf1'), m, mad(c2, d2, R2 * 0.22), d2, fR2, { pal, petals: Math.max(5, petals - 2), seed: a0 + 4, phase: 0.55, depth: R2 * 0.96 / fR2 })
  }
  m.at()
}
