// Succulent, carnivorous & fenestrated climber builders:
// padcactus (prickly pears), caudextree (jade & caudex succulents), greaseleaf (butterworts),
// trapspiral (rootless hovering corkscrew plants), splitvine (fenestrated Swiss-cheese climbers).
import {
  UP, DOWN, GOLDEN, TAU, add, aroundDir, aroundFrame, clamp, cross, curve, dot,
  faceFrame, flares, flatDir, foot, glassTube, glassTurned, groundRoots, headFlex, leafClear, leafFrame, len, lerp, lerp3, lod, mad,
  mix, mound, mul, noise, norm, packer, perp, PROFILES, rightFrame, rotate, safeNorm, seal,
  shade, shapedPetal, simpleLeaf, smooth, steer, sub, surface, toWorld, tube, turned, walk, wood,
} from './gaps-flora.js'

// ============================================================================
// 13. PADCACTI — articulated flat prickly-pear cladodes with spine-star areoles, fruits & desert blooms
// ============================================================================

/** Glowing pear-shaped prickly-pear fruit (tuna) with recessed glowing crater crown seated on a pad rim. */
function tunaFruit(ctx, m, o, dir, R, { bind = [0.2, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, f = rightFrame(o, dir), fx = headFlex(m, f.o, R, ph, 0.04, 1.9)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  turned(m, [0, -0.08, 0], UP, 1, [
    [0, 0], [0.42, 0.14], [0.76, 0.55], [0.98, 1.12], [0.88, 1.62], [0.64, 1.88], [0.44, 1.66], [0, 1.6],
  ], {
    sides: ctx.sides(10),
    paint: v => {
      const crater = smooth(0.75, 1, v)
      const c = lerp3(pal.discAt(clamp(0.28 + v * 0.6)), pal.tip, crater * 0.72)
      fx([0, -0.08 + v * 1.96, 0]); m.skin(0.55, 0.9, 0.2).ink(c, 0.58 + 0.42 * v)
        .glow(crater > 0.35 ? pal.glow2 : pal.glow, (0.2 + crater * 0.75) * lit)
    },
  })
  // Translucent glowing nectar pearl nestled inside the fruit crater!
  glassTurned(m, [0, 1.62, 0], UP, 0.36, PROFILES.ball, {
    sides: 6, paint: v => { fx([0, 1.62 + v * 0.36, 0]); m.skin(0.9, 1.0, 0.42).ink(pal.tip).glow(pal.glow2, (0.62 + 0.35 * v) * lit) },
  })
  m.at()
}

/** Silky pleated cupped prickly-pear desert flower with dense glowing stamen brush. */
function cactusFlower(ctx, m, o, dir, R, { bind = [0.3, 0], ph = 0 } = {}) {
  const { pal, rng, lit } = ctx, f = rightFrame(o, dir), pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.07, 1.35)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Green fleshy cup receptacle snug on f.o seating the bloom directly onto the cladode rim.
  turned(m, [0, -0.08, 0], UP, 0.42, [[0, 0], [0.68, 0.22], [1.0, 0.78], [0.88, 1.08], [0, 1.02]], {
    sides: ctx.sides(8), paint: v => { fx([0, -0.08 + v * 0.46, 0]); m.skin(0.45, 0.65).ink(pal.leafAt(0.25 + v * 0.35), 0.6 + 0.4 * v).glow() },
  })
  // 2 overlapping silky pleated tiers of radiant cactus petals.
  for (let tier = 0; tier < 2; tier++) {
    const n = tier === 0 ? 7 : 6, tilt = tier === 0 ? 1.02 : 0.62, pL = R * (tier === 0 ? 1.08 : 0.88)
    for (let i = 0; i < n; i++) {
      const a = (i + tier * 0.5) / n * TAU + ph * 3 + rng.range(-0.08, 0.08)
      shapedPetal(ctx, m, aroundFrame(f, a, tilt, R * 0.16, R * (0.22 + tier * 0.05)), pL, {
        width: 0.46, at: 0.68, claw: 0.12, cup: 0.42, reflex: tier === 0 ? 0.28 : 0.06, pleats: 5,
        nu: 6, nv: 7, phase: ph, pivot, flex: fx,
        paint: (s, v) => {
          const tip = smooth(0.62, 1, v), heart = 1 - smooth(0, 0.32, v)
          const c = lerp3(pal.discAt(clamp(0.18 + v * 0.72)), pal.tip, tip * 0.45 + heart * 0.35)
          m.skin(0.76, 0.78, 0.24).ink(c, 0.58 + 0.42 * v)
            .glow(heart > 0.3 ? pal.glow2 : pal.glow, clamp((0.2 + heart * 0.65 + tip * 0.42) * lit))
        },
      })
    }
  }
  // Dense luminous brush of upright desert-cactus stamens + starry green stigma lobe.
  const nSt = lod(ctx, 18, 8, 0.45)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  for (let i = 0; i < nSt; i++) {
    const q = Math.sqrt((i + 0.4) / nSt), a = i * GOLDEN, rB = mix(0.08, 0.32, q), hS = mix(0.68, 0.48, q)
    const p0 = [Math.cos(a) * rB * 0.6, 0.26, Math.sin(a) * rB * 0.6]
    const p1 = [Math.cos(a) * rB * 1.15, 0.26 + hS, Math.sin(a) * rB * 1.15]
    tube(m, [p0, p1], {
      keepRoot: true, sides: 3, cap: 'none', radius: () => 0.022,
      paint: (t, ang, p) => { fx(p); m.skin(0.7, 0.8).ink(pal.thread).glow(pal.glow, t * 0.5 * lit) },
    })
    turned(m, mad(p1, UP, -0.015), UP, 0.045, PROFILES.ball, {
      sides: 5, paint: () => { fx(p1); m.skin(0.8, 0.95, 0.25).ink(pal.tip).glow(pal.glow2, 0.92 * lit) },
    })
  }
  turned(m, [0, 0.25, 0], UP, 0.14, [[0.4, 0], [0.55, 2.2], [1.1, 3.1], [0.85, 3.6], [0, 3.7]], {
    sides: 6, paint: v => { fx([0, 0.25 + v * 0.52, 0]); m.skin(0.65, 0.85).ink(pal.leafAt(0.75)).glow(pal.glow, v * 0.65 * lit) },
  })
  m.at()
}

/** One flat articulated prickly-pear cladode paddle (part = 0 rooted to midplane so rims stay rock-solid on breath/throb). */
function cladodePad(ctx, m, base, dir, faceHint, L, W, thick, {
  fl0 = 0, fl1 = 0.25, ph0 = 0, drift = 0.04, woody = false, spineScale = 1, bunny = false,
} = {}) {
  const { pal, rng, lit } = ctx, f = leafFrame(base, dir, faceHint)
  const nu = ctx.k(16, 9), nv = ctx.k(13, 7)
  // Plump rounded obovate Opuntia paddle profile: sturdy articulated base join, broad rounded upper shoulders, smoothly closed.
  const padRad = h => {
    if (h <= 0 || h >= 1) return [0, 0]
    const b = clamp(h) * Math.PI
    const rw = Math.sin(b) ** 0.56 * (0.58 + 0.54 * smooth(0.12, 0.72, h)) * (W * 0.5)
    const rt = Math.sin(b) ** 0.72 * (1.14 - 0.32 * h) * (thick * 0.5)
    return [rw, rt]
  }
  const padLocal = (a, v) => {
    const b = v * Math.PI, h = (1 - Math.cos(b)) * 0.5
    const [rw, rt] = padRad(h)
    const y = -0.06 * L + h * L * 1.06
    const bump = 1 + 0.032 * Math.sin(a * 6 + h * 18) * Math.sin(b)
    return [Math.cos(a) * rw * bump, y, Math.sin(a) * rt * bump]
  }
  m.at().skin(woody ? 0.16 : 0.48, woody ? 0.32 : 0.72, woody ? 0 : 0.14)
  surface(m, nu, nv, (u, v) => {
    const lp = padLocal(u * TAU, v), wp = toWorld(f, lp)
    return [wp[0], Math.max(0, wp[1]), wp[2]]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, lp = padLocal(a, v), h = (1 - Math.cos(v * Math.PI)) * 0.5
      const rim = Math.abs(Math.cos(a)) ** 4
      const vein = Math.abs(Math.sin((h * 5 + Math.cos(a) * 2.5) * Math.PI)) ** 18 * (1 - rim * 0.5)
      const c = woody
        ? shade(pal.stemAt(clamp(0.08 + h * 0.32)), 0.72)
        : lerp3(pal.leafAt(clamp(0.16 + h * 0.52 + rim * 0.14)), pal.rim, rim * 0.24 + vein * 0.22)
      // Root each skin point to its projection on the flat pad midplane: swells in plumpness, zero slip at rim joints!
      const midP = toWorld(f, [lp[0], lp[1], 0])
      m.root([midP[0], Math.max(0, midP[1]), midP[2]], UP, false)
        .bind(mix(fl0, fl1, h), ph0 + drift * h).flex(0)
        .ink(ctx.mark(c, p, h), 0.55 + 0.45 * h)
        .glow(pal.glow, woody ? 0 : clamp(vein * 0.55 + rim * 0.25) * lit)
    },
  })

  // Diamond-grid fuzzy areoles studded with stiff glass-tipped bristling spines on BOTH faces (part = 1, flex(0) -> bristles!).
  if (!woody && ctx.detail > 0.22) {
    const rows = bunny ? 4 : 3, cols = 3
    const spLen = Math.max(L * 0.11, W * 0.17) * spineScale * (bunny ? 0.58 : 1.08)
    const fuzzR = spLen * (bunny ? 0.52 : 0.24)
    for (let r = 0; r < rows; r++) {
      const h = mix(0.24, 0.84, r / Math.max(1, rows - 1)), [rw, rt] = padRad(h)
      const nC = r % 2 === 0 ? cols : cols - 1
      for (let c = 0; c < nC; c++) {
        const sx = nC === 1 ? 0 : mix(-0.62, 0.62, c / (nC - 1))
        const fl = mix(fl0, fl1, h), ph = ph0 + drift * h
        for (const sg of [-1, 1]) {
          const zOff = sg * rt * Math.sqrt(Math.max(0.12, 1 - sx * sx)) * 0.94
          const lp = [sx * rw, -0.06 * L + h * L * 1.06, zOff]
          const wp = toWorld(f, lp)
          if (wp[1] < 0.01) continue
          const nrm = safeNorm(add(mul(f.z, sg), mul(f.x, sx * 0.28)), f.z)
          m.at(rightFrame(wp, nrm), fuzzR).bind(fl, ph)
          // Fuzzy glowing cushion pad at every areole.
          turned(m, [0, -0.18, 0], UP, 1, [[0, 0], [0.85, 0.25], [1, 0.62], [0.55, 0.9], [0, 0.95]], {
            sides: 4, paint: v => m.flex(0).skin(0.9, 0.28).ink(bunny ? pal.tip : pal.thread).glow(bunny ? pal.glow2 : pal.glow, (bunny ? 0.55 : 0.25) * v * lit),
          })
          // 3 stiff glass-tipped spines radiating from the areole cushion (part = 1, flex = 0 -> bristles on touch!).
          const nSp = 3
          const spA0 = rng.range(0, TAU)
          for (let k = 0; k < nSp; k++) {
            const sa = spA0 + k / nSp * TAU + rng.range(-0.25, 0.25)
            const tilt = bunny ? rng.range(0.25, 0.72) : rng.range(0.18, 0.85)
            const sd = safeNorm([Math.cos(sa) * Math.sin(tilt), Math.cos(tilt), Math.sin(sa) * Math.sin(tilt)], UP)
            turned(m, [0, 0.2, 0], sd, spLen / Math.max(fuzzR, 1e-4) * 0.25 * rng.range(0.75, 1.2), PROFILES.spine, {
              sides: 3, paint: v => m.flex(0).skin(0.62, 0.95, 0.22).ink(lerp3(pal.thread, pal.tip, v)).glow(pal.glow2, v * 0.68 * lit),
            })
          }
          m.at()
        }
      }
    }
  }
  const atRim = (rimT = 0) => {
    // rimT in [-1..1] sweeps right along the broad rounded upper paddle rim (0 = exact apex, +-1 = shoulders).
    const ar = Math.abs(rimT), h = clamp(0.955 - 0.31 * ar ** 1.35, 0.62, 0.955), [rw] = padRad(h)
    const lp = [Math.sign(rimT) * rw * 0.84, -0.06 * L + h * L * 1.04, 0]
    const wp = toWorld(f, lp)
    const ang = rimT * 1.08
    const out = safeNorm(add(mul(f.y, Math.cos(ang)), mul(f.x, Math.sin(ang))), f.y)
    return { p: wp, out, face: f.z, flex: mix(fl0, fl1, h), phase: ph0 + drift * h }
  }
  return { atRim, f }
}

/** 13. PADCACTI — prickly-pear paddle cacti with bristling spine-star areoles, glowing tunas & silky blooms. */
export function buildPadcactus(ctx, m) {
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ tree: 3.2, bunny: 2.8, sprawl: 2.5, totem: 2.2 }))
  const a0 = rng.range(0, TAU), sz = clamp(g.tipSize, 0.78, 1.28)
  const padW = clamp(H * g.girth * 2.2, H * 0.14, H * 0.26), padL = padW * rng.range(1.22, 1.48)
  const bunny = plan === 'bunny', spScale = clamp(g.spines ?? 1, 0.6, 1.45)

  mound(ctx, m, H * 0.18, H * 0.18, H * 0.045, rng.range(0, 60), { tone: 0.12, glow: 0.12 })
  groundRoots(ctx, m, foot(H * 0.075))

  const crownPads = [], padSpace = packer(), crownSpace = packer()
  let padBudget = 24
  const growChain = (base, dir, face, L, W, lv, maxLv, fl0, ph0, parentIdx = -1) => {
    if (padBudget <= 0) return
    const center = mad(base, dir, L * 0.52), rad = Math.max(W, L) * 0.52
    if (!padSpace.fits(center, rad, lv > 0 ? 1.02 : 0.92, parentIdx)) return
    padBudget--
    const idx = padSpace.add(center, rad)
    const fl1 = clamp(fl0 + (1 - fl0) * (lv >= maxLv ? 0.55 : 0.26)), drift = rng.range(-0.04, 0.04)
    const thick = W * (lv === 0 && plan === 'tree' ? 0.52 : 0.22)
    const pad = cladodePad(ctx, m, base, dir, face, L, W, thick, {
      fl0, fl1, ph0, drift, woody: lv === 0 && plan === 'tree', spineScale: spScale, bunny,
    })
    if (lv >= maxLv || padBudget <= 0) { crownPads.push({ pad, idx }); return }
    const nChild = plan === 'totem' ? (lv === 0 ? 1 : lv === 1 ? 2 : rng.chance(0.55) ? 2 : 1)
      : lv === 0 ? (plan === 'tree' ? 2 : rng.int(2, 3))
      : rng.int(1, 2)
    let grew = 0
    for (let i = 0; i < nChild; i++) {
      const rimT = nChild === 1 ? rng.range(-0.22, 0.22) : mix(-0.72, 0.72, i / (nChild - 1)) + rng.range(-0.08, 0.08)
      const q = pad.atRim(rimT)
      const twist = plan === 'totem' ? rng.range(0.65, 1.25) : rng.range(-0.85, 0.85)
      const cFace = safeNorm(rotate(q.face, q.out, twist), q.face)
      const lift = plan === 'sprawl' ? 0.24 : plan === 'totem' ? 0.85 : 0.48
      const cDir = safeNorm(add(q.out, [0, lift, 0]), UP)
      if (q.p[1] < H * 0.05) continue
      const before = padSpace.items.length
      growChain(q.p, cDir, cFace, L * rng.range(0.78, 0.92), W * rng.range(0.8, 0.94), lv + 1, maxLv, q.flex, q.phase, idx)
      if (padSpace.items.length > before) grew++
    }
    if (!grew || (lv === maxLv - 1 && rng.chance(0.3))) crownPads.push({ pad, idx })
  }

  if (plan === 'bunny' || plan === 'sprawl') {
    const nBase = plan === 'bunny' ? rng.int(3, 4) : rng.int(2, 4)
    for (let i = 0; i < nBase; i++) {
      const a = a0 + i / nBase * TAU + rng.range(-0.2, 0.2), out = flatDir(a)
      const tilt = plan === 'sprawl' ? rng.range(0.62, 0.95) : rng.range(0.42, 0.68)
      const d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
      const p0 = [out[0] * H * 0.09, H * 0.025, out[2] * H * 0.09]
      growChain(p0, d, flatDir(a + Math.PI * 0.5 + rng.range(-0.35, 0.35)), padL * rng.range(0.85, 1.08), padW * rng.range(0.85, 1.06), 0, plan === 'bunny' ? 2 : 3, 0, i / nBase, -1)
    }
  } else {
    const d0 = safeNorm([rng.range(-0.12, 0.12), 1, rng.range(-0.12, 0.12)], UP)
    growChain([0, H * 0.02, 0], d0, flatDir(a0), padL * 1.15, padW * (plan === 'tree' ? 0.85 : 1.05), 0, plan === 'totem' ? 4 : 3, 0, 0, -1)
  }

  // Crown top paddles with cleanly spaced glowing prickly-pear tuna fruits and radiant silky desert blooms!
  for (let i = 0; i < crownPads.length; i++) {
    const { pad, idx } = crownPads[i], k = rng.chance(0.55) ? 1 : 2
    for (let j = 0; j < k; j++) {
      const q = pad.atRim(k === 1 ? 0 : mix(-0.52, 0.52, j / (k - 1)))
      const upDir = safeNorm(add(q.out, [0, 0.85, 0]), UP)
      const isFlower = (i + j) % 2 === 0
      const fR = H * 0.072 * sz * rng.range(0.86, 1.14), tR = H * 0.036 * sz * rng.range(0.85, 1.15)
      const headR = isFlower ? fR * 1.08 : tR * 1.15
      const hCenter = mad(q.p, upDir, isFlower ? fR * 0.52 : tR * 0.95)
      if (!crownSpace.fits(hCenter, headR, 1.12) || !padSpace.fits(hCenter, headR * 1.05, 1.04, idx)) continue
      crownSpace.add(hCenter, headR)
      if (isFlower) {
        cactusFlower(ctx, m, q.p, upDir, fR, { bind: [q.flex, q.phase], ph: q.phase })
      } else {
        tunaFruit(ctx, m, q.p, upDir, tR, { bind: [q.flex, q.phase], ph: q.phase })
      }
    }
  }
  m.at()
}

// ============================================================================
// 14. CAUDEXTREES — fat-trunked jade trees, desert-rose bottle caudices & cracked tortoise caudices
// ============================================================================

/** Plump closed glossy succulent coin-leaf (part = 0 rooted to midplane; sin(b) closes both poles cleanly). */
function coinLeaf(ctx, m, o, dir, faceHint, L, W, thick, { bind = [0.3, 0], ph = 0, tone = 0 } = {}) {
  const { pal, lit } = ctx, f = leafFrame(o, dir, faceHint)
  const nu = ctx.k(10, 6), nv = ctx.k(7, 4)
  m.at(f, 1).bind(bind[0], bind[1])
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, h = (1 - Math.cos(b)) * 0.5
    const sb = v <= 0 || v >= 1 ? 0 : Math.sin(b)
    const env = sb * (0.72 + 0.38 * smooth(0.15, 0.72, h))
    const rw = W * 0.5 * env, rt = thick * 0.5 * sb * (1.15 - 0.35 * h)
    const cup = 0.09 * W * Math.cos(a) * Math.cos(a) * sb
    return [Math.cos(a) * rw, -L * 0.08 + h * L * 1.08, Math.sin(a) * rt + cup]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const a = u * TAU, b = v * Math.PI, h = (1 - Math.cos(b)) * 0.5
      const cup = 0.09 * W * Math.cos(a) * Math.cos(a) * Math.sin(b)
      const edge = smooth(0.66, 1, Math.max(Math.abs(Math.cos(a)), h))
      const c = lerp3(pal.leafAt(clamp(0.16 + tone + h * 0.52)), pal.tip, edge * 0.58)
      m.root([p[0], p[1], cup], UP, false).flex(L * 0.04, smooth(0.08, 1, h), bind[1]).skin(0.56, 0.94, 0.18).ink(c, 0.58 + 0.42 * h)
        .glow(edge > 0.45 ? pal.glow2 : pal.glow, clamp(edge * 0.58 + 0.05) * lit)
    },
  })
  m.at()
}

/** Radiant 5-petal desert-rose (Adenium) pinwheel star-trumpet flower with blazing throat & hairy anthers. */
function adeniumFlower(ctx, m, o, dir, R, { bind = [0.3, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, f = rightFrame(o, dir), pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.06, 1.6)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Funnel trumpet throat tube snug on f.o extending cleanly through the petal base ring.
  turned(m, [0, -0.08, 0], UP, 1, [[0, 0], [0.16, 0.14], [0.25, 0.52], [0.36, 0.92], [0, 0.82]], {
    sides: ctx.sides(10),
    paint: v => {
      const c = lerp3(pal.discAt(0.12), pal.tip, smooth(0.35, 1, v) * 0.72)
      fx([0, -0.08 + v * 1.0, 0]); m.skin(0.75, 0.72, 0.2).ink(c, 0.6 + 0.4 * v).glow(pal.glow2, (0.25 + 0.65 * v) * lit)
    },
  })
  // 5 broad pinwheel-overlapping flared desert-rose petals fused seamlessly to the trumpet rim!
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + ph * 4
    shapedPetal(ctx, m, aroundFrame(f, a, 1.18, R * 0.26, R * 0.70, 0.22), R * 0.98, {
      width: 0.54, at: 0.64, claw: 0.16, cup: 0.22, reflex: 0.34, swirl: 0.24, nu: 6, nv: 7, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const edge = smooth(0.58, 1, Math.max(Math.abs(s), v)), throat = 1 - smooth(0, 0.35, v)
        const c = lerp3(pal.discAt(clamp(0.15 + v * 0.78)), pal.tip, edge * 0.48 + throat * 0.45)
        m.skin(0.78, 0.8, 0.22).ink(c, 0.6 + 0.4 * v)
          .glow(throat > 0.3 ? pal.glow2 : pal.glow, clamp(throat * 0.85 + edge * 0.62) * lit)
      },
    })
  }
  // 5 thread-tipped glowing central stamen filaments emerging from the trumpet throat.
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.3
    tube(m, [[Math.cos(a) * 0.06, 0.55, Math.sin(a) * 0.06], [Math.cos(a) * 0.12, 1.05, Math.sin(a) * 0.12]], {
      keepRoot: true, sides: 3, cap: 'point', radius: t => 0.025 * (1 - t * 0.6),
      paint: (t, ang, p) => { fx(p); m.skin(0.85, 0.9).ink(pal.tip).glow(pal.glow2, (0.55 + 0.42 * t) * lit) },
    })
  }
  m.at()
}

/** 14. CAUDEXTREES — fat-trunked jade trees, desert-rose caudices, tortoise-shell domes & spiny bottle succulents. */
export function buildCaudextree(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ jade: 3.4, adenium: 3.2, tortoise: 2.5, bottle: 2.2 }))
  const a0 = rng.range(0, TAU), sz = clamp(g.tipSize, 0.78, 1.3)

  if (plan === 'tortoise') {
    // Colossal cracked polygonal elephant-foot (Dioscorea) dome-caudex with glowing fissures + twining succulent heart-leaf vine!
    const R = H * mix(0.28, 0.44, g.spread), cH = H * rng.range(0.32, 0.44), seed = rng.range(0, 50)
    const tri0 = m.solid.length
    m.at().bind(0, 0).flex(0)
    const domeY = (a, q) => {
      const scute = Math.abs(Math.sin(a * 4.5 + seed + q * 2.5) * Math.sin(q * Math.PI * 3.5)) ** 0.65
      const shelf = 1 + 0.16 * scute * (1 - q * 0.2)
      return cH * Math.cos(q * Math.PI * 0.5) ** 0.72 * shelf
    }
    surface(m, ctx.k(48, 22), ctx.k(20, 9), (u, v) => {
      const a = u * TAU, q = 1 - v, wob = 1 + 0.1 * Math.sin(a * 5 + seed) + 0.06 * Math.cos(a * 3 - seed)
      const scute = Math.abs(Math.sin(a * 4.5 + seed + q * 2.5) * Math.sin(q * Math.PI * 3.5)) ** 0.52
      const rad = R * wob * q * (0.94 + 0.1 * scute * smooth(0.1, 0.8, q))
      return [Math.cos(a) * rad, q >= 0.999 ? 0 : Math.max(0, domeY(a, q)), Math.sin(a) * rad]
    }, {
      loop: true,
      paint: (u, v, p) => {
        const a = u * TAU, q = 1 - v
        const scute = Math.abs(Math.sin(a * 4.5 + seed + q * 2.5) * Math.sin(q * Math.PI * 3.5)) ** 0.65
        const crack = (1 - smooth(0.08, 0.36, scute)) * smooth(0.06, 0.25, v) * (1 - smooth(0.88, 1, v))
        const c = lerp3(shade(pal.stemAt(0.08 + scute * 0.28), 0.7), pal.rim, crack * 0.58)
        m.root([p[0], 0, p[2]], UP, false).skin(0.1 + crack * 0.55, 0.16 + crack * 0.76, crack * 0.22)
          .ink(ctx.mark(c, p, v), 0.42 + 0.58 * scute)
          .glow(pal.glow, crack * 0.88 * lit)
      },
    })
    seal(m, tri0)
    // Graceful twining herbaceous succulent vine rising out of the dome apex, hung with glossy heart-leaves & mini star blooms!
    const nVines = rng.int(1, 2), apexY = Math.max(cH * 0.85, domeY(0, 0.02)), vPlaced = packer(), vLeaves = [], vines = [], vAllPts = []
    for (let vi = 0; vi < nVines; vi++) {
      const vN = ctx.k(28, 12), vPts = [], turns = rng.range(1.4, 2.4) * (vi ? -1 : 1)
      for (let i = 0; i <= vN; i++) {
        const t = i / vN, ang = a0 + vi * Math.PI + t * turns * TAU
        const rad = H * (0.14 + vi * 0.03) * Math.sin(t * Math.PI * 0.92) ** 0.72 * (0.55 + 0.45 * g.spread)
        vPts.push([Math.cos(ang) * rad, apexY - H * 0.02 + (H - apexY) * (vi ? 0.84 : 0.96) * t, Math.sin(ang) * rad])
      }
      const vine = wood(ctx, m, vPts, t => H * 0.011 * (1.15 - t * 0.65), {
        sides: 6, bind: t => [clamp(t * 0.75), vi * 0.5], skin: [0.42, 0.65],
        color: t => pal.leafAt(0.18 + t * 0.52), cap: 'point',
      })
      vines.push(vine)
      for (let j = 1; j < vine.pts.length - 2; j += 2) vAllPts.push({ p: vine.pts[j], vine })
    }
    for (const vine of vines) {
      const tip = vine.at(1), fd = safeNorm(add(tip.dir, [0, 0.65, 0]), UP), fR = H * 0.065 * sz
      const ctr = mad(tip.p, fd, fR * 0.65)
      const clearV = vAllPts.every(q => q.vine === vine || (ctr[0] - q.p[0]) ** 2 + (ctr[1] - q.p[1]) ** 2 + (ctr[2] - q.p[2]) ** 2 > (fR * 1.35) ** 2)
      if (clearV && vPlaced.tryAdd(ctr, fR * 1.35, 1.06) >= 0) {
        adeniumFlower(ctx, m, tip.p, fd, fR, { bind: [tip.flex, tip.phase], ph: tip.phase })
      }
      const nLeaves = lod(ctx, 18, 9, 0.5)
      for (let k = 0; k < nLeaves; k++) {
        const t = mix(0.1, 0.82, k / Math.max(1, nLeaves - 1)), q = vine.at(t)
        const out = safeNorm([q.p[0] * 1.4 + Math.cos(k * GOLDEN) * 0.14, rng.range(-0.08, 0.36), q.p[2] * 1.4 + Math.sin(k * GOLDEN) * 0.14], flatDir(k * GOLDEN))
        vLeaves.push({ q, out, L: H * mix(0.115, 0.062, t), droop: rng.range(0.28, 0.52) })
      }
    }
    for (const vl of vLeaves) {
      if (!leafClear(vPlaced, vl.q.p, vl.out, UP, vl.L, vl.L * 0.92, H * 0.018)) continue
      simpleLeaf(ctx, m, vl.q.p, vl.out, UP, vl.L, vl.L * 0.92, {
        bind: [vl.q.flex, vl.q.phase], phase: vl.q.phase, gloss: 0.9, soft: 0.55, pearl: 0.18,
        heart: 0.9, rounded: 0.85, cup: 0.22, droop: vl.droop, edgeGlow: 0.4, veinGlow: 0.3, nu: 6, nv: 7,
      })
    }
    m.at(); return
  }

  // Jade bonsai tree, Desert-Rose bulbous Adenium, OR twin spiny-ringed Bottle caudex!
  const isJade = plan === 'jade', isBottle = plan === 'bottle'
  const rBase = clamp(H * g.girth * (isJade ? 1.05 : 1.75), H * 0.065, H * 0.19)
  const nTrunks = isBottle ? 2 : 1
  flares(ctx, m, [0, 0, 0], rBase * 0.92, isJade ? 6 : 7, { reach: [2.0, 3.6], skin: [0.25, 0.52], dark: 0.82, glow: 0.15 })
  groundRoots(ctx, m, foot(rBase * 0.85))

  const placed = packer(), allBranches = [], tipJobs = [], jadeLeafJobs = []
  for (let ti = 0; ti < nTrunks; ti++) {
    const ta = a0 + ti * Math.PI + rng.range(-0.3, 0.3)
    const offset = nTrunks > 1 ? [Math.cos(ta) * rBase * 1.24, 0, Math.sin(ta) * rBase * 1.24] : [0, 0, 0]
    const trunkH = H * (isJade ? rng.range(0.32, 0.44) : isBottle ? (ti === 0 ? rng.range(0.62, 0.76) : rng.range(0.48, 0.62)) : rng.range(0.36, 0.5))
    const lean = flatDir(ta + (isBottle ? 0.18 : 0.6)), leanK = isBottle ? (ti === 0 ? 0.18 : 0.28) : 0.1
    const tPts = Array.from({ length: ctx.k(16, 8) + 1 }, (_, i) => {
      const t = i / ctx.k(16, 8), s = Math.sin(t * Math.PI)
      return [offset[0] + lean[0] * H * leanK * t + Math.sin(t * 3 + ta) * rBase * 0.15 * s, trunkH * t, offset[2] + lean[2] * H * leanK * t]
    })
    const trunk = wood(ctx, m, tPts, t => {
      if (isJade) return rBase * (1.28 - t * 0.52) * (1 + 0.04 * Math.sin(t * 28))
      const belly = 1 + 0.58 * Math.sin(clamp(t * 1.15) * Math.PI) ** 1.15
      return rBase * belly * (1.05 - t * 0.62)
    }, {
      sides: 12, bind: t => [clamp(t * 0.12), ti * 0.5], skin: [0.34, 0.56, 0.08],
      color: t => lerp3(pal.stemAt(clamp(0.14 + t * 0.45)), pal.rim, (1 - t) * 0.12),
      glow: t => [pal.glow, (Math.sin(t * 32) > 0.85 ? 0.32 : 0.04) * lit],
    })
    allBranches.push(trunk)
    if (isBottle && ctx.detail > 0.3) {
      for (let r = 0; r < 5; r++) {
        const q = trunk.at(mix(0.24, 0.82, r / 4))
        for (let k = 0; k < 6; k++) {
          const sa = k / 6 * TAU + r * 0.5, o = trunk.out(q.t, sa, 0.94)
          m.at(rightFrame(o.p, o.n), H * 0.018).bind(o.flex, o.phase)
          turned(m, [0, 0, 0], UP, 1, PROFILES.spine, { sides: 3, paint: v => m.flex(0).skin(0.45, 0.85).ink(pal.thread).glow(pal.glow, v * 0.4 * lit) })
          m.at()
        }
      }
    }
    const top = trunk.at(0.95)
    const nArms = isBottle ? rng.int(2, 3) : Math.max(3, Math.round(clamp(g.arms, 3, 6)))
    const growLimb = (p, d, L, rad, lv, maxLv, fl0, ph0) => {
      const drift = rng.range(-0.05, 0.05), fl1 = clamp(fl0 + (1 - fl0) * (lv >= maxLv ? 0.55 : 0.3))
      const pts = walk(p, d, L, ctx.k(7, 4), (dir, t) => add(dir, [0, 0.35 * t / 7, 0]))
      const br = wood(ctx, m, pts, t => rad * (1.04 - t * 0.34) * (1 + 0.06 * Math.sin(t * 16)), {
        sides: 8, bind: t => [mix(fl0, fl1, t), ph0 + drift * t], skin: [0.36, 0.58],
        color: t => pal.stemAt(clamp(0.22 + lv * 0.18 + t * 0.28)), cap: 'round',
      })
      allBranches.push(br)
      if (isJade && lv >= maxLv - 1) jadeLeafJobs.push({ br, lv, maxLv, ph0 })
      if (lv >= maxLv) { tipJobs.push({ br, rad, ph0 }); return }
      const end = br.at(0.92), nSub = isJade ? rng.int(2, 3) : 2
      for (let j = 0; j < nSub; j++) {
        const sa = j / nSub * TAU + lv * 1.4 + rng.range(-0.35, 0.35)
        const out = aroundDir(end.dir, sa), sp = mix(0.45, 0.8, g.spread)
        const cd = safeNorm(add(mul(end.dir, Math.cos(sp)), mul(out, Math.sin(sp))), UP)
        growLimb(end.p, cd, L * rng.range(0.68, 0.84), rad * 0.72, lv + 1, maxLv, end.flex, end.phase)
      }
    }
    const maxLv = isJade ? (ctx.detail < 0.35 ? 1 : 2) : isBottle ? 0 : 1
    for (let i = 0; i < nArms; i++) {
      const a = ta + i / nArms * TAU + rng.range(-0.25, 0.25), out = flatDir(a)
      const tilt = isBottle ? rng.range(0.32, 0.62) : mix(0.44, 0.88, g.spread) * rng.range(0.84, 1.12)
      const d = safeNorm([out[0] * Math.sin(tilt), Math.cos(tilt), out[2] * Math.sin(tilt)], UP)
      const armL = H * (isJade ? rng.range(0.2, 0.3) : isBottle ? rng.range(0.14, 0.22) : rng.range(0.24, 0.36))
      growLimb(top.p, d, armL, top.r * (isJade ? 0.68 : 0.58), 0, maxLv, top.flex, top.phase)
    }
  }

  // Place ALL pinwheel desert-rose flowers FIRST with strict branch & neighbor clearance so nothing touches them during beat!
  const brPts = []
  for (const br of allBranches) for (let j = 1; j < br.pts.length; j += 2) brPts.push({ p: br.pts[j], br })
  const clearOfBranches = (c, rad, ownBr) => brPts.every(q => q.br === ownBr || (c[0] - q.p[0]) ** 2 + (c[1] - q.p[1]) ** 2 + (c[2] - q.p[2]) ** 2 > rad * rad)
  const floweredBr = new Set()
  for (const { br, rad } of tipJobs) {
    const end = br.at(1)
    if (!isJade) {
      const fd = safeNorm(add(end.dir, [0, 0.48, 0]), UP)
      const pedL = Math.max(rad * 1.55, H * 0.082), fp = mad(end.p, fd, pedL)
      let fR = H * 0.078 * sz * rng.range(0.86, 1.1)
      if (!placed.fits(mad(fp, fd, fR * 0.65), fR * 1.34, 1.05)) fR *= 0.8
      const ctr = mad(fp, fd, fR * 0.65)
      if (clearOfBranches(ctr, fR * 1.38, br) && placed.tryAdd(ctr, fR * 1.34, 1.04) >= 0) {
        const ped = wood(ctx, m, [end.p, fp], () => Math.max(H * 0.006, rad * 0.38), {
          sides: 5, cap: 'none', bind: t => [clamp(end.flex + t * 0.04), end.phase], color: () => pal.stemAt(0.55),
        })
        const tip = ped.at(1)
        adeniumFlower(ctx, m, tip.p, fd, fR, { bind: [tip.flex, tip.phase], ph: tip.phase })
        floweredBr.add(br)
      }
    } else if (rng.chance(0.36)) {
      const fd = safeNorm(add(end.dir, [0, 0.65, 0]), UP), fR = H * 0.042 * sz, fp = mad(end.p, fd, H * 0.068)
      const ctr = mad(fp, fd, fR * 0.65)
      if (clearOfBranches(ctr, fR * 1.4, br) && placed.tryAdd(ctr, fR * 1.36, 1.05) >= 0) {
        const ped = wood(ctx, m, [end.p, fp], () => Math.max(H * 0.005, rad * 0.35), {
          sides: 4, cap: 'none', bind: t => [clamp(end.flex + t * 0.03), end.phase], color: () => pal.stemAt(0.55),
        })
        const tip = ped.at(1)
        adeniumFlower(ctx, m, tip.p, fd, fR, { bind: [tip.flex, tip.phase], ph: tip.phase })
        floweredBr.add(br)
      }
    }
  }

  // Place ALL coin-leaves AFTER flowers, strictly checked clear of every beating flower!
  for (const { br, lv, maxLv, ph0 } of jadeLeafJobs) {
    const pairs = lv === maxLv ? 4 : 2, maxT = floweredBr.has(br) ? 0.8 : 0.96
    for (let k = 0; k < pairs; k++) {
      const t = mix(0.26, maxT, k / Math.max(1, pairs - 1)), q = br.at(t)
      const pairA = k * Math.PI * 0.5 + ph0 * 5
      for (const sg of [-1, 1]) {
        const side = aroundDir(q.dir, pairA + (sg < 0 ? Math.PI : 0))
        const lDir = safeNorm(add(mul(side, 0.84), mul(q.dir, 0.52)), side)
        const cL = H * mix(0.092, 0.066, lv / Math.max(1, maxLv)) * rng.range(0.86, 1.12)
        const origin = mad(q.p, side, q.r * 0.55)
        if (!leafClear(placed, origin, lDir, UP, cL, cL * 0.78, H * 0.022)) continue
        coinLeaf(ctx, m, origin, lDir, UP, cL, cL * 0.78, cL * 0.3, { bind: [q.flex, q.phase], ph: q.phase + k * 0.08 })
      }
    }
  }
  if (!isJade) {
    for (const { br, ph0 } of tipJobs) {
      const collar = br.at(0.72), nR = 6
      for (let k = 0; k < nR; k++) {
        const ra = k / nR * TAU + ph0 * 6, side = aroundDir(collar.dir, ra)
        const lDir = safeNorm(add(mul(side, 0.94), mul(collar.dir, -0.06)), side)
        const cL = H * rng.range(0.095, 0.125)
        if (!leafClear(placed, collar.p, lDir, UP, cL, cL * 0.44, H * 0.022)) continue
        coinLeaf(ctx, m, collar.p, lDir, UP, cL, cL * 0.44, cL * 0.14, { bind: [collar.flex, collar.phase], ph: collar.phase, tone: 0.08 })
      }
    }
  }
  m.at()
}

// ============================================================================
// 15. GREASELEAVES — sticky wet dewy butterwort rosettes with spurred violet-like blooms
// ============================================================================

/** Bilateral 5-lobed spurred butterwort (Pinguicula) blossom with bearded glowing palate & clear glass rear spur. */
function butterwortFlower(ctx, m, o, face, R, { bind = [0.6, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, f = faceFrame(o, face, UP), pivot = [f.o, f.y], fx = headFlex(m, f.o, R, ph, 0.06, 1.35)
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  // Small 5-sepal dark calyx tucked gently forward around the corolla base so no sepal pokes back into the scape.
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.3
    shapedPetal(ctx, m, aroundFrame(f, a, 1.14, R * 0.11, R * 0.02), R * 0.36, {
      width: 0.24, at: 0.35, claw: 0.1, cup: 0.45, point: 1, nu: 3, nv: 3, phase: ph, pivot, flex: fx,
      paint: (s, v) => m.skin(0.4, 0.65).ink(pal.leafAt(0.16 + v * 0.28), 0.55 + 0.45 * v).glow(),
    })
  }
  // Delicate slender translucent glass nectar spur sweeping gracefully downward (+f.z) and gently back, clear of the forward-hooked scape!
  m.at(f, R).bind(bind[0], bind[1]).anchor(f.o, f.y)
  const spL = 0.62, spPts = Array.from({ length: 8 }, (_, j) => {
    const t = j / 7
    return [0, -0.02 - t * spL * 0.36, 0.05 + t * spL * 0.72 + t * t * spL * 0.2]
  })
  const capPts = Array.from({ length: 7 }, (_, j) => {
    const t = j / 6 * 0.85
    return [0, -0.01 - t * spL * 0.36, 0.05 + t * spL * 0.72 + t * t * spL * 0.2]
  })
  tube(m, capPts, {
    keepRoot: true, sides: 4, cap: 'round', radius: () => 0.012,
    paint: (t, ang, p) => { fx(p); m.skin(0.85, 0.95).ink(pal.threadAt(t)).glow(pal.glow2, (0.35 + 0.5 * t) * lit) },
  })
  turned(m, capPts[6], DOWN, 0.034, PROFILES.ball, {
    sides: 5, paint: () => { fx(capPts[6]); m.skin(0.9, 1, 0.3).ink(pal.tip).glow(pal.glow2, 0.9 * lit) },
  })
  glassTube(m, spPts, {
    keepRoot: true, sides: ctx.sides(7), cap: 'round',
    radius: t => mix(0.115, 0.028, t ** 0.82),
    paint: (t, ang, p) => { fx(p); m.skin(0.84, 0.94, 0.36).ink(lerp3(pal.discAt(0.24), pal.throat, 0.45)).glow(pal.glow, (0.2 + 0.42 * t) * lit) },
  })
  // Luminous cupped throat tube connecting spur to the 5 open corolla lobes.
  turned(m, [0, -0.05, 0], UP, 1, [[0, 0], [0.22, 0.08], [0.28, 0.36], [0, 0.32]], {
    sides: 8, paint: v => { fx([0, -0.05 + v * 0.38, 0]); m.skin(0.8, 0.85).ink(pal.tip).glow(pal.glow2, (0.45 + 0.5 * v) * lit) },
  })
  // Bilateral 2-up + 3-down butterwort corolla lobes!
  const lobes = [
    { a: -Math.PI * 0.5 - 0.42, tilt: 1.05, l: 0.86, w: 0.44, down: false }, // upper left
    { a: -Math.PI * 0.5 + 0.42, tilt: 1.05, l: 0.86, w: 0.44, down: false }, // upper right
    { a: Math.PI * 0.5 - 0.88, tilt: 1.18, l: 0.96, w: 0.46, down: true },   // lateral left
    { a: Math.PI * 0.5 + 0.88, tilt: 1.18, l: 0.96, w: 0.46, down: true },   // lateral right
    { a: Math.PI * 0.5, tilt: 1.24, l: 1.14, w: 0.54, down: true, mid: true }, // broad lower lip
  ]
  for (let i = 0; i < lobes.length; i++) {
    const lb = lobes[i]
    shapedPetal(ctx, m, aroundFrame(f, lb.a, lb.tilt, R * 0.18, R * 0.24), R * lb.l, {
      width: lb.w, at: 0.65, claw: 0.14, cup: lb.mid ? 0.18 : 0.24, reflex: 0.22, notch: lb.mid ? 0.08 : 0,
      nu: 6, nv: 7, phase: ph, pivot, flex: fx,
      paint: (s, v) => {
        const throat = (1 - smooth(0, 0.45, v)) * (1 - Math.abs(s) * 0.6)
        const veins = Math.abs(Math.sin(s * 9)) ** 10 * (1 - smooth(0.1, 0.72, v)) * (lb.down ? 1 : 0.4)
        const rim = smooth(0.75, 1, Math.max(Math.abs(s), v))
        const c = lerp3(pal.discAt(clamp(0.18 + v * 0.72)), pal.tip, throat * 0.75 + veins * 0.4)
        m.skin(0.8, 0.84, 0.26).ink(c, 0.6 + 0.4 * v)
          .glow(throat > 0.25 ? pal.glow2 : pal.glow, clamp(throat * 0.9 + veins * 0.55 + rim * 0.35) * lit)
      },
    })
  }
  m.at()
}

/** One glistening sticky fleshy butterwort rosette (Pinguicula), part = 0 midplane so ground-hugging leaves never slip. */
function greaseRosette(ctx, m, center, up, R, { nLeaves = 11, thick = 0.08, mexican = false, drips = false, ph0 = 0 } = {}) {
  const { pal, rng, lit } = ctx, rf = rightFrame(center, up)
  const nu = ctx.k(10, 6), nv = ctx.k(8, 4), a0 = rng.range(0, TAU)
  for (let i = 0; i < nLeaves; i++) {
    const q = i / Math.max(1, nLeaves - 1), a = a0 + i * GOLDEN
    const out = safeNorm(add(mul(rf.x, Math.cos(a)), mul(rf.z, Math.sin(a))), rf.x)
    const lift = mexican ? mix(0.62, 0.14, q) : mix(0.28, 0.04, q)
    const lDir = safeNorm(add(out, mul(rf.y, lift)), out)
    const lL = R * mix(0.58, 1.08, q) * rng.range(0.92, 1.1)
    const lW = lL * (mexican ? 0.64 : 0.56), lT = lL * thick * (mexican ? 1.4 : 1.0)
    const lf = leafFrame(center, lDir, rf.y)
    m.at().bind(0, ph0); m.held = true
    const leafParts = (ang, v) => {
      const b = v * Math.PI, h = (1 - Math.cos(b)) * 0.5, sb = v <= 0 || v >= 1 ? 0 : Math.sin(b)
      const env = sb * (0.7 + 0.44 * smooth(0.14, 0.66, h))
      const rw = lW * 0.5 * env, rt = lT * 0.5 * sb
      const cx = Math.cos(ang), sz = Math.sin(ang)
      const marginCurl = 0.16 * lW * cx * cx * sb * smooth(0.08, 0.68, h)
      const arch = -0.14 * lL * h * h
      return { lp: [cx * rw, h * lL, sz * rt + marginCurl + arch], mid: [cx * rw, h * lL, marginCurl + arch], h }
    }
    surface(m, nu, nv, (u, v) => {
      const wp = toWorld(lf, leafParts(u * TAU, v).lp)
      return [wp[0], Math.max(0.002, wp[1]), wp[2]]
    }, {
      loop: true,
      paint: (u, v) => {
        const ang = u * TAU, { mid, h } = leafParts(ang, v)
        const mw = toWorld(lf, mid)
        const margin = smooth(0.68, 1, Math.abs(Math.cos(ang)))
        const blush = mexican ? smooth(0.38, 1, h) * 0.48 : margin * 0.35
        const c = lerp3(pal.leafAt(clamp(0.18 + h * 0.54)), pal.rim, blush)
        m.root([mw[0], Math.max(0.002, mw[1]), mw[2]], UP, false)
          .flex(lL * 0.032, smooth(0.22, 1, h), ph0).skin(0.66, 0.96, 0.28).ink(c, 0.58 + 0.42 * h)
          .glow(margin > 0.4 ? pal.glow2 : pal.glow, clamp((0.1 + margin * 0.52 + blush * 0.22) * (0.4 + 0.6 * h)) * lit)
      },
    })
    // Fine sparkling mucilage dew micro-beads dotted across the upper sticky flypaper face, locked to the leaf midplane!
    if (ctx.detail > 0.25) {
      const nDew = lod(ctx, 9, 4, 0.45)
      for (let d = 0; d < nDew; d++) {
        const dh = mix(0.22, 0.88, (d + 0.5) / nDew), ds = rng.range(-0.62, 0.62)
        const ang = Math.acos(clamp(ds, -0.95, 0.95))
        const { lp, mid } = leafParts(ang, Math.acos(1 - 2 * dh) / Math.PI)
        const wp = toWorld(lf, lp), mw = toWorld(lf, mid)
        if (wp[1] < 0.006) continue
        const dewR = lW * rng.range(0.026, 0.044)
        m.root([mw[0], Math.max(0.002, mw[1]), mw[2]], UP, false)
        glassTurned(m, mad(wp, lf.z, -dewR * 0.25), lf.z, dewR, PROFILES.ball, {
          sides: 5, paint: () => m.flex(lL * 0.032, smooth(0.22, 1, dh), ph0).skin(0.95, 1.0, 0.48).ink(pal.tip).glow(pal.glow2, 0.82 * lit),
        })
      }
    }
    // Dripping clear glass mucilage teardrop off lower cliff-bank leaf tips!
    if (drips && q > 0.45 && i % 2 === 0) {
      const { lp, mid } = leafParts(Math.PI * 0.5, 0.94)
      const tipW = toWorld(lf, lp), mw = toWorld(lf, mid)
      if (tipW[1] > R * 0.22) {
        m.root([mw[0], Math.max(0.002, mw[1]), mw[2]], UP, false)
        glassTurned(m, mad(tipW, DOWN, -R * 0.03), DOWN, R * 0.065, PROFILES.drop, {
          sides: 6, paint: v => m.flex(lL * 0.032, 1, ph0).skin(0.96, 1.0, 0.48).ink(pal.rim).glow(pal.glow2, (0.45 + 0.5 * v) * lit),
        })
      }
    }
    m.held = false; m.at()
  }
}

/** 15. GREASELEAVES — sticky glistening butterwort rosettes sending up slender scapes of spurred violet blooms. */
export function buildGreaseleaf(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ single: 3.4, colony: 3, mexican: 2.6, cliff: 2.2 }))
  const a0 = rng.range(0, TAU), sz = clamp(g.tipSize, 0.78, 1.32)
  const rosR = H * mix(0.28, 0.42, g.spread), mexican = plan === 'mexican', cliff = plan === 'cliff'

  // Dark matte rugged bog-earth cushion or seep-bank mound grounded cleanly at y = 0 so glistening pale rosettes pop!
  const baseM = mound(ctx, m, rosR * (plan === 'colony' ? 1.32 : 0.96), rosR * (plan === 'colony' ? 1.32 : 0.96), H * (cliff ? 0.32 : 0.052), rng.range(0, 60), {
    tone: 0.04, dark: 0.34, skin: [0.16, 0.08, 0], glow: 0.06,
  })
  const centres = []
  if (plan === 'colony') {
    const nR = rng.int(3, 4)
    for (let i = 0; i < nR; i++) {
      const a = a0 + i / nR * TAU, d = i ? rosR * rng.range(0.52, 0.76) : 0
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d, y = Math.max(H * 0.004, baseM.yAt(cx, cz) * 0.88)
      centres.push({ p: [cx, y, cz], up: UP, r: rosR * (i ? 0.66 : 0.84) })
    }
  } else if (cliff) {
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i - 1) * 0.9, rr = rosR * (i === 1 ? 0.28 : 0.52)
      const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, y = Math.max(H * 0.02, baseM.yAt(cx, cz) * 0.9)
      const up = safeNorm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], UP)
      centres.push({ p: [cx, y, cz], up, r: rosR * (i === 1 ? 0.84 : 0.62) })
    }
  } else {
    centres.push({ p: [0, Math.max(H * 0.006, baseM.yAt(0, 0) * 0.88), 0], up: UP, r: rosR })
  }

  for (let i = 0; i < centres.length; i++) {
    const c = centres[i]
    greaseRosette(ctx, m, c.p, c.up, c.r, {
      nLeaves: mexican ? 16 : 13, thick: mexican ? 0.11 : 0.078, mexican, drips: cliff, ph0: 0,
    })
  }

  // Graceful hair-thin arching flower scapes hooking cleanly forward so the rear glass nectar spur never touches the stem!
  const placed = packer(), scapePts = []
  const nScapes = Math.max(2, Math.round(clamp(g.arms, 3, 6) * (plan === 'colony' ? 1.1 : mexican ? 0.65 : 0.85)))
  const rScape = clamp(H * g.girth * 0.55, H * 0.0045, H * 0.011)
  const scapeClear = (pt, rad) => scapePts.every(q => (pt[0] - q[0]) ** 2 + (pt[1] - q[1]) ** 2 + (pt[2] - q[2]) ** 2 > rad * rad)
  for (let i = 0; i < nScapes; i++) {
    const c = centres[i % centres.length], a = a0 + i / nScapes * TAU + rng.range(-0.18, 0.18), out = flatDir(a), ph = i / nScapes
    const sH = H * mix(0.98, 0.62, i / Math.max(1, nScapes)) * rng.range(0.88, 1.06)
    let bR = H * (mexican ? 0.135 : 0.102) * sz * rng.range(0.88, 1.1)
    const reach = Math.max(H * rng.range(0.18, 0.3) * (0.55 + 0.45 * g.spread), bR * 1.15)
    const hookFwd = Math.max(bR * 0.85, H * 0.075)
    const p0 = [c.p[0], Math.max(0, c.p[1] - H * 0.012), c.p[2]]
    const p1 = [p0[0] + out[0] * reach * 0.25, p0[1] + sH * 0.54, p0[2] + out[2] * reach * 0.25]
    const p2 = [p0[0] + out[0] * (reach - hookFwd * 0.25), p0[1] + sH * 0.96, p0[2] + out[2] * (reach - hookFwd * 0.25)]
    const p3 = [p0[0] + out[0] * (reach + hookFwd * 0.45), p0[1] + sH * 0.99, p0[2] + out[2] * (reach + hookFwd * 0.45)]
    const p4 = [p0[0] + out[0] * (reach + hookFwd), p0[1] + sH * 0.91, p0[2] + out[2] * (reach + hookFwd)]
    const face = safeNorm(add(out, [0, 0.06, 0]), out)
    const ctr = mad(p4, face, bR * 0.22), spurCtr = add(p4, add(mul(face, -bR * 0.15), [0, -bR * 0.34, 0]))
    const pts = curve([p0, p1, p2, p3, p4], ctx.k(18, 9))
    if (!placed.fits(ctr, bR * 1.24, 1.04)) bR *= 0.82
    if (!scapeClear(ctr, bR * 1.18) || !scapeClear(spurCtr, bR * 0.42)) continue
    if (!pts.slice(1, -2).every(pt => placed.fits(pt, rScape * 3, 1.0))) continue
    if (placed.tryAdd(ctr, bR * 1.24, 1.04) < 0) continue
    const sc = wood(ctx, m, pts, t => rScape * (1.2 - t * 0.5), {
      sides: 6, cap: 'none', bind: t => [clamp(t * 0.82), ph], skin: [0.55, 0.82, 0.15],
      color: t => pal.stemAt(clamp(0.18 + t * 0.65)), glow: t => [pal.glow, t * 0.25 * lit],
    })
    for (let j = 2; j < sc.pts.length - 3; j += 2) scapePts.push(sc.pts[j])
    const tip = sc.at(1)
    butterwortFlower(ctx, m, tip.p, face, bR, { bind: [tip.flex, tip.phase], ph })
  }
  m.at()
}

// ============================================================================
// 16. TRAPSPIRALS — ROOTLESS HOVERING corkscrew plants (Genlisea) with Y-forked glass-ribbon traps
// ============================================================================

/** One hanging Y-forked corkscrew trap: stalk -> swollen glowing glass utricle -> twin counter-twisting spiral ribbons!
 *  Built as stem surfaces (part = 0) round their local axis so dangling double-helices trail and sway with zero beat slip. */
function corkscrewTrap(ctx, m, hubP, dropL, R, { turns = 3.2, ph = 0, utricleScale = 1, wide = 1, outDir = [1, 0, 0], splayOut = 0 } = {}) {
  const { pal, lit } = ctx, sway = ctx.height * 0.055
  const side = safeNorm([-outDir[2], 0, outDir[0]], [1, 0, 0]), ax = safeNorm([outDir[0], 0, outDir[2]], [0, 0, 1])
  const floorY = ctx.height * 0.045
  const maxDrop = Math.max(ctx.height * 0.18, hubP[1] - floorY), L = Math.min(dropL, maxDrop)
  const uR = R * 1.65 * utricleScale
  const utTopY = hubP[1] - L * 0.15
  const utLen = Math.min(L * 0.20, uR * 2.2)
  const utBotY = utTopY - utLen
  const forkY = Math.min(utBotY - L * 0.07, hubP[1] - L * 0.42)
  const axisAt = y => {
    const f = clamp((hubP[1] - y) / L)
    return [hubP[0] + outDir[0] * splayOut * f, y, hubP[2] + outDir[2] * splayOut * f]
  }
  const pFork = axisAt(forkY), alOf = y => clamp((hubP[1] - y) / Math.max(ctx.height * 0.56, 1e-4))

  // 1. Continuous central glowing digestion axis from hub underside through utricle core down to the Y-fork.
  const utMidY = (utTopY + utBotY) * 0.5
  const coreR = Math.min(uR * 0.46, utLen * 0.28)
  const spPts = Array.from({ length: 13 }, (_, j) => axisAt(mix(hubP[1] + R * 0.55, forkY, j / 12)))
  m.at().bind(0, ph); m.held = true
  tube(m, spPts, {
    keepRoot: true, sides: 6, cap: 'round',
    radius: t => {
      const y = mix(hubP[1] + R * 0.55, forkY, t)
      const inCore = Math.exp(-(((y - utMidY) / Math.max(utLen * 0.26, 1e-4)) ** 2))
      return R * 0.36 + (coreR - R * 0.36) * inCore
    },
    paint: (t, a, p) => {
      const inCore = Math.exp(-(((p[1] - utMidY) / Math.max(utLen * 0.3, 1e-4)) ** 2))
      m.root(axisAt(p[1]), UP, false).flex(sway, alOf(p[1]), ph).skin(0.78 + inCore * 0.1, 0.92, 0.28)
        .ink(lerp3(pal.rim, pal.tip, inCore))
        .glow(inCore > 0.35 ? pal.glow2 : pal.glow, (0.28 + inCore * 0.68) * lit)
    },
  })
  // 2. Swollen translucent glass digestion utricle sheathing the blazing inner core (part = 0 round local axis).
  surface(m, ctx.sides(10), 7, (u, v) => {
    const a = u * TAU, b = v * Math.PI, rr = v <= 0 || v >= 1 ? 0 : uR * Math.sin(b) ** 0.88
    const y = mix(utTopY, utBotY, (1 - Math.cos(b)) * 0.5), c = axisAt(y)
    return [c[0] + Math.cos(a) * rr, y, c[2] + Math.sin(a) * rr]
  }, {
    loop: true, glass: true,
    paint: (u, v, p) => {
      m.root(axisAt(p[1]), UP, false).flex(sway, alOf(p[1]), ph).skin(0.88, 1.0, 0.46)
        .ink(lerp3(pal.rim, pal.discAt(0.75), 0.45)).glow(pal.glow, (0.35 + 0.45 * Math.sin(v * Math.PI)) * lit)
    },
  })
  // 3. Signature Y-bifurcation into TWO tangentially splayed counter-twisting helical corkscrew ribbons!
  const nv = ctx.k(28, 12), nu = 4
  const armLen = Math.max(ctx.height * 0.08, forkY - Math.max(floorY, hubP[1] - L)), armSpread = R * 2.65 * wide
  for (const sg of [-1, 1]) {
    surface(m, nu, nv, (u, v) => {
      const cy = Math.max(floorY, pFork[1] - armLen * v), baseC = axisAt(cy)
      const sp = sg * armSpread * Math.sin(clamp(v * 1.35) * Math.PI * 0.5) * (1 - v * 0.2)
      const cx = baseC[0] + side[0] * sp + ax[0] * Math.sin(v * 3.5 + sg) * R * 0.36 * v
      const cz = baseC[2] + side[2] * sp + ax[2] * Math.sin(v * 3.5 + sg) * R * 0.36 * v
      const coilR = R * mix(0.32, 0.94 * wide, smooth(0, 0.14, v)) * mix(1.0, 0.36, smooth(0.14, 1, v))
      const ang = sg * v * turns * TAU + (u - 0.5) * Math.PI * 1.18
      const tooth = (u < 0.08 || u > 0.92) ? (1 + 0.26 * Math.sin(v * turns * 8 * TAU) * smooth(0.08, 0.2, v)) : 1
      return [cx + Math.cos(ang) * coilR * tooth, cy, cz + Math.sin(ang) * coilR * tooth]
    }, {
      thin: true,
      paint: (u, v, p) => {
        const edge = smooth(0.65, 1, Math.abs((u - 0.5) * 2))
        const c = lerp3(pal.rim, pal.tip, edge * 0.65 + v * 0.3)
        m.root(p, UP, false).flex(sway, alOf(p[1]), ph).skin(0.84, 0.96, 0.42).ink(c, 0.62 + 0.38 * v)
          .glow(edge > 0.4 ? pal.glow2 : pal.glow, clamp(0.28 + edge * 0.68 + v * 0.22) * lit)
      },
    })
  }
  m.held = false; m.at()
}

/** One suspended emerald Genlisea rosette hub (solid cushion + spoon leaves + upright spurred blooms). */
function spiralRosette(ctx, m, hubP, R, scapeH, { nLeaves = 10, nScapes = 2, ph0 = 0, sz = 1, placed } = {}) {
  const { pal, rng, lit } = ctx, a0 = rng.range(0, TAU)
  // Compact buoyant mossy rhizome hub (stem part = 0 matching stolons & scapes so leaves and traps anchor solidly!).
  m.at().root(hubP, UP, false).bind(0, ph0); m.held = true
  turned(m, mad(hubP, UP, -R * 0.16), UP, R * 0.36, [[0, 0], [0.88, 0.25], [1.05, 0.65], [0.82, 1.05], [0, 1.18]], {
    sides: ctx.sides(8), paint: v => m.flex(0).skin(0.55, 0.62).ink(pal.stemAt(0.18 + v * 0.35), 0.6 + 0.4 * v).glow(pal.glow, 0.2 * lit),
  })
  m.held = false; m.at()
  // Emerald rosette of spoon-shaped leaves radiating out from the floating hub.
  for (let i = 0; i < nLeaves; i++) {
    const q = i / Math.max(1, nLeaves - 1), a = a0 + i * GOLDEN, out = flatDir(a)
    const lDir = safeNorm([out[0], mix(0.62, 0.14, q), out[2]], out)
    const lL = R * mix(0.62, 1.05, q) * rng.range(0.9, 1.1)
    coinLeaf(ctx, m, hubP, lDir, UP, lL, lL * 0.42, lL * 0.13, { bind: [0, ph0], ph: ph0 })
  }
  // Slender gracefully curved flower scapes bearing cleanly spaced spurred Genlisea blossoms above the hovering rosette!
  for (let i = 0; i < nScapes; i++) {
    const a = a0 + i / Math.max(1, nScapes) * TAU + 0.6, out = flatDir(a), ph = ph0
    const bR = ctx.height * 0.072 * sz, hS = scapeH * rng.range(0.84, 1.12), reach = Math.max(R * rng.range(0.42, 0.68), bR * 1.15)
    const p1 = [hubP[0] + out[0] * reach * 0.28, hubP[1] + hS * 0.54, hubP[2] + out[2] * reach * 0.28]
    const p2 = [hubP[0] + out[0] * reach * 0.78, hubP[1] + hS * 0.96, hubP[2] + out[2] * reach * 0.78]
    const p3 = [hubP[0] + out[0] * (reach * 1.15 + bR * 0.35), hubP[1] + hS * 0.99, hubP[2] + out[2] * (reach * 1.15 + bR * 0.35)]
    const p4 = [hubP[0] + out[0] * (reach * 1.3 + bR * 0.72), hubP[1] + hS * 0.91, hubP[2] + out[2] * (reach * 1.3 + bR * 0.72)]
    const face = safeNorm(add(out, [0, 0.1, 0]), out)
    if (placed && placed.tryAdd(mad(p4, face, bR * 0.22), bR * 1.24, 1.06) < 0) continue
    const sc = wood(ctx, m, curve([hubP, p1, p2, p3, p4], ctx.k(16, 8)), t => Math.max(ctx.height * 0.004, R * 0.042 * (1.15 - t * 0.45)), {
      sides: 5, cap: 'none', bind: () => [0, ph], skin: [0.5, 0.72],
      color: t => pal.stemAt(0.25 + t * 0.6), glow: t => [pal.glow, t * 0.28 * lit],
    })
    const tip = sc.at(1)
    butterwortFlower(ctx, m, tip.p, face, bR, { bind: [tip.flex, tip.phase], ph })
  }
}

/** 16. TRAPSPIRALS — rootless hovering corkscrew plants with emerald rosettes, glowing utricles & Y-forked spiral traps. */
export function buildTrapspiral(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ chandelier: 3.4, colony: 2.8, helix: 2.6, lantern: 2.2 }))
  const raftY = H * 0.6, rosR = H * mix(0.18, 0.28, g.spread), sz = clamp(g.tipSize, 0.8, 1.28)
  ctx.body = { c: [0, raftY, 0], r: rosR * 1.3 }

  const hubs = [], placed = packer()
  if (plan === 'colony') {
    const a0 = rng.range(0, TAU)
    hubs.push({ p: [0, raftY, 0], r: rosR * 0.88 })
    for (let i = 0; i < 2; i++) {
      const a = a0 + i * Math.PI + rng.range(-0.35, 0.35), d = rosR * rng.range(1.25, 1.55)
      const hp = [Math.cos(a) * d, raftY + rng.range(-0.04, 0.05) * H, Math.sin(a) * d]
      hubs.push({ p: hp, r: rosR * rng.range(0.68, 0.8) })
      // Living stolon bridge linking satellite rosettes cleanly into ONE contiguous mesh!
      const mid = add(lerp(hubs[0].p, hp, 0.5), [0, -H * 0.03, 0])
      wood(ctx, m, [hubs[0].p, mid, hp], () => H * 0.011, {
        sides: 6, bind: () => [0, 0], skin: [0.45, 0.68],
        color: () => pal.stemAt(0.32), glow: () => [pal.glow, 0.25 * lit],
      })
    }
  } else {
    hubs.push({ p: [0, raftY, 0], r: rosR })
  }

  for (let hi = 0; hi < hubs.length; hi++) {
    const hub = hubs[hi], ph0 = 0
    spiralRosette(ctx, m, hub.p, hub.r, H * (plan === 'colony' ? 0.34 : 0.38), {
      nLeaves: plan === 'colony' ? 8 : 11, nScapes: plan === 'helix' ? 1 : (hi === 0 ? 2 : 1), ph0, sz, placed,
    })
    // Cleanly spaced chandelier ring of dangling Y-forked corkscrew traps descending from the rosette hub underside!
    const nTraps = plan === 'helix' ? 4 : plan === 'colony' ? 3 : Math.min(6, Math.max(4, Math.round(clamp(g.arms, 4, 6))))
    for (let i = 0; i < nTraps; i++) {
      const a = i / nTraps * TAU + hi * 1.1 + rng.range(-0.12, 0.12), outDir = flatDir(a)
      const rr = hub.r * rng.range(0.2, 0.28)
      const attach = [hub.p[0] + outDir[0] * rr, hub.p[1], hub.p[2] + outDir[2] * rr]
      const dropL = H * mix(0.54, 0.38, i / Math.max(1, nTraps)) * rng.range(0.9, 1.06)
      const trapR = H * (plan === 'helix' ? 0.022 : 0.015) * rng.range(0.88, 1.14)
      corkscrewTrap(ctx, m, attach, dropL, trapR, {
        turns: plan === 'helix' ? rng.range(3.6, 4.8) : rng.range(2.6, 3.8),
        ph: ph0,
        utricleScale: plan === 'lantern' ? 1.55 : 1.0,
        wide: plan === 'helix' ? 1.4 : 1.0,
        outDir, splayOut: hub.r * (plan === 'colony' ? 0.32 : 0.52),
      })
    }
  }
  m.at()
}

// ============================================================================
// 17. SPLITVINES — fenestrated Swiss-cheese climbing vines (Monstera) with TRUE open holes & splits
// ============================================================================

/** One giant glossy heart-shaped Monstera leaf with REAL open-air oval fenestration windows & deep finger splits!
 *  Built as stem surfaces (part = 0) riding its petiole's bind so giant overlapping leaves sway without beating slip. */
function monsteraLeaf(ctx, m, petEnd, dir, faceHint, L, W, {
  lobes = 5, holes = 3, bind = [0.25, 0], ph = 0, droop = 0.38,
} = {}) {
  const { pal, lit } = ctx, f = leafFrame(petEnd, dir, faceHint)
  const sw = L * 0.11
  // Single smooth continuous 3D heart-leaf surface evaluated by every blade patch so seams meet seamlessly!
  const halfW = sy => Math.sin(Math.PI * clamp(0.06 + sy * 0.94)) ** 0.56 * (1 + 0.4 * Math.exp(-(((sy - 0.24) / 0.22) ** 2))) * (1 - sy ** 3.4 * 0.92)
  const blade = (sx, sy) => {
    const ax = Math.abs(sx), hw = W * 0.5 * halfW(sy)
    const x = sx * hw
    const y = (sy - 0.15 * (1 - sy) * (1 - sy) * ax ** 0.85) * L
    const arch = -droop * L * sy * sy + 0.12 * W * (ax * ax - 0.25 * Math.exp(-ax * ax * 10))
    return [x, y, arch]
  }
  const paintBlade = (sx, sy, holeRim, p) => {
    const ax = Math.abs(sx), mid = 1 - smooth(0, 0.16, ax), edge = smooth(0.82, 1, ax)
    const vein = Math.abs(Math.sin((sy * lobes - ax * 0.45) * Math.PI)) ** 18 * (1 - ax * 0.3)
    const c = lerp3(pal.leafAt(clamp(0.1 + sy * 0.52 + ax * 0.16)), pal.rim, holeRim * 0.42 + edge * 0.22)
    m.root(p, UP, false).flex(sw, sy, ph).skin(0.42, 0.92, 0.18).ink(c, 0.55 + 0.45 * sy)
      .glow(holeRim > 0.3 ? pal.glow2 : pal.glow, clamp(mid * 0.36 + vein * 0.4 + holeRim * 0.78 + edge * 0.25) * lit)
  }

  m.at(f, 1).bind(bind[0], bind[1])
  // 1. Tapering 3D glossy midrib spine tube along the leaf centerline.
  const ribPts = Array.from({ length: 7 }, (_, i) => blade(0, i / 6 * 0.94))
  tube(m, ribPts, {
    keepRoot: true, sides: 5, cap: 'point', radius: t => Math.max(L * 0.008, L * 0.024 * (1 - t * 0.78)),
    paint: (t, a, p) => m.root(p, UP, false).flex(sw, t * 0.94, ph).skin(0.38, 0.88).ink(pal.leafAt(0.28 + t * 0.45)).glow(pal.glow, 0.35 * lit),
  })
  // 2. Central spine lamina strip (sx in [-0.22..+0.22], sy in [0..1]).
  surface(m, 3, ctx.k(12, 6), (u, v) => blade(mix(-0.22, 0.22, u), v), {
    thin: true, paint: (u, v, p) => paintBlade(mix(-0.22, 0.22, u), v, smooth(0.75, 1, Math.abs(u - 0.5) * 2) * 0.45, p),
  })
  // 3. Basal heart ears (sy in [0..0.15]) and terminal drip-tip hood (sy in [0.85..1.0]).
  for (const sg of [-1, 1]) {
    surface(m, 4, 3, (u, v) => blade(sg * mix(0.2, 1, u), v * 0.15), {
      thin: true, paint: (u, v, p) => paintBlade(sg * mix(0.2, 1, u), v * 0.15, smooth(0.75, 1, v) * 0.5, p),
    })
    surface(m, 4, 3, (u, v) => blade(sg * mix(0.2, 1, u), mix(0.85, 1, v)), {
      thin: true, paint: (u, v, p) => paintBlade(sg * mix(0.2, 1, u), mix(0.85, 1, v), (1 - smooth(0, 0.25, v)) * 0.5, p),
    })
    // 4. Curved lateral finger-lobes separated by REAL OPEN AIR GAPS + outer margin bridges creating TRUE OPEN HOLES!
    const ySpan = 0.70, step = ySpan / lobes, stag = sg < 0 ? 0.025 : 0
    const tiltOf = q => 0.055 * clamp((q - 0.2) / 0.8) ** 1.2
    const hasBridge = idx => idx >= 0 && idx + 1 < lobes && (idx < holes - 1 || (holes >= 2 && idx === (sg < 0 ? 1 : 2)))
    for (let k = 0; k < lobes; k++) {
      const yA = clamp(0.15 + k * step + stag, 0.15, 0.82)
      const yB = clamp(yA + step * 0.54, yA + 0.05, 0.85)
      const bridge = hasBridge(k), prevBridge = hasBridge(k - 1)
      // Lateral finger ribbon curving smoothly forward; round free split corners while keeping bridged seams flush!
      surface(m, 5, 3, (u, v) => {
        const freeCorner = (v > 0.5 && !bridge) || (v < 0.5 && !prevBridge)
        const edgeRound = freeCorner ? 1 - 0.08 * ((v - 0.5) * 2) ** 4 * smooth(0.68, 1, u) : 1
        const q = mix(0.2, edgeRound, u), sy = clamp(mix(yA, yB, v) + tiltOf(q), 0.06, 0.96)
        return blade(sg * q, sy)
      }, {
        thin: true,
        paint: (u, v, p) => {
          const q = mix(0.2, 1, u), sy = clamp(mix(yA, yB, v) + tiltOf(q), 0.06, 0.96)
          const rim = smooth(0.68, 1, Math.abs(v - 0.5) * 2) * smooth(0.1, 0.35, u)
          paintBlade(sg * q, sy, rim, p)
        },
      })
      // Outer margin bridge closing selected gaps on the outer edge [0.66..1.0] -> GENUINE OVAL FENESTRATION WINDOW!
      const nextYA = k + 1 < lobes ? clamp(0.15 + (k + 1) * step + stag, 0.15, 0.85) : 0.85
      if (bridge && nextYA > yB + 0.02) {
        surface(m, 3, 4, (u, v) => {
          const inner = 0.65 + 0.11 * Math.sin(v * Math.PI) // rounded oval inner window wall!
          const q = mix(inner, 1.0, u), sy = clamp(mix(yB - 0.008, nextYA + 0.008, v) + tiltOf(q), 0.08, 0.96)
          return blade(sg * q, sy)
        }, {
          thin: true,
          paint: (u, v, p) => {
            const q = mix(0.7, 1.0, u), sy = clamp(mix(yB, nextYA, v) + tiltOf(q), 0.08, 0.96)
            paintBlade(sg * q, sy, 1 - smooth(0, 0.42, u), p)
          },
        })
      }
    }
  }
  m.at()
}

/** Hooded glowing Monstera spathe-and-spadix inflorescence seated on a climbing vine node. */
function monsteraSpathe(ctx, m, o, dir, L, { bind = [0.25, 0], ph = 0 } = {}) {
  const { pal, lit } = ctx, f = rightFrame(o, dir), pivot = [f.o, f.y], fx = headFlex(m, f.o, L, ph, 0.05, 1.1)
  // Solid peduncle collar snug on f.o anchoring both spathe hood and spadix cob seamlessly.
  m.at(f, L).bind(bind[0], bind[1]).anchor(f.o, f.y)
  turned(m, [0, -0.06, 0], UP, 0.15, [[0, 0], [0.85, 0.25], [1.05, 0.85], [0.95, 1.35], [0, 1.45]], {
    sides: 7, paint: v => { fx([0, -0.06 + v * 0.24, 0]); m.skin(0.4, 0.65).ink(pal.leafAt(0.2 + v * 0.35)).glow() },
  })
  // Boat-hooded creamy translucent spathe wrapping around the central cob.
  shapedPetal(ctx, m, f, L, {
    width: 0.52, at: 0.52, claw: 0.12, cup: 1.55, reflex: -0.18, point: 1, nu: 8, nv: 9, phase: ph, pivot, flex: fx,
    paint: (s, v) => {
      const edge = smooth(0.65, 1, Math.abs(s))
      const c = lerp3(pal.rim, pal.discAt(0.75), 0.35 + v * 0.4)
      m.skin(0.82, 0.78, 0.25).ink(c, 0.58 + 0.42 * v).glow(pal.glow, (0.25 + edge * 0.45 + v * 0.22) * lit)
    },
  })
  // Textured glowing corn-cob spadix rooted inside the peduncle collar and hooded spathe!
  m.at(f, L).bind(bind[0], bind[1]).anchor(f.o, f.y)
  turned(m, [0, -0.04, 0.04], UP, 0.16, [[0, 0], [0.82, 0.4], [1.0, 2.2], [0.92, 3.8], [0.55, 4.4], [0, 4.6]], {
    sides: ctx.sides(10),
    section: (a, v) => 1 + 0.07 * Math.sin(a * 8) * Math.sin(v * 22),
    paint: v => { fx([0, -0.04 + v * 0.74, 0.04]); m.skin(0.78, 0.85, 0.25).ink(lerp3(pal.tip, pal.discAt(0.72), 0.35)).glow(pal.glow2, (0.55 + 0.42 * v) * lit) },
  })
  m.at()
}

/** 17. SPLITVINES — fenestrated Swiss-cheese climbing vines (Monstera) with true open holes, aerial roots & spathes. */
export function buildSplitvine(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ totem: 3.4, arch: 2.6, clump: 2.6, pillar: 2.4 }))
  const a0 = rng.range(0, TAU), sz = clamp(g.tipSize, 0.82, 1.3)
  const rVine = clamp(H * g.girth, H * 0.015, H * 0.032)

  // Helper: grow a jointed Monstera leaf petiole + perforated leaf + ground-reaching aerial root from a vine node!
  const addNode = (q, out, lScale, { holes = 3, lobes = 5, dropRoot = true, spathe = false, ph = 0 } = {}) => {
    const petL = H * rng.range(0.16, 0.26) * lScale
    const pDir = safeNorm(add(mul(out, 0.86), [0, rng.range(0.32, 0.65), 0]), out)
    const pMid = add(mad(q.p, pDir, petL * 0.55), [0, petL * 0.14, 0])
    const pEnd = mad(q.p, pDir, petL)
    const pet = wood(ctx, m, [q.p, pMid, pEnd], t => rVine * mix(0.55, 0.3, t), {
      sides: 6, cap: 'round', closeBase: false, bind: t => [clamp(q.flex + t * 0.18), q.phase], skin: [0.42, 0.72],
      color: t => pal.leafAt(0.18 + t * 0.42),
    })
    const pe = pet.at(1), leafL = H * rng.range(0.3, 0.44) * lScale * sz, leafW = leafL * rng.range(0.78, 0.96)
    const lDir = safeNorm(add(mul(out, 0.84), [0, -0.44, 0]), out)
    monsteraLeaf(ctx, m, pe.p, lDir, UP, leafL, leafW, {
      lobes, holes, bind: [pe.flex, pe.phase], ph, droop: rng.range(0.42, 0.6),
    })
    if (spathe) {
      const sideS = safeNorm([-out[2], 0, out[0]], [1, 0, 0])
      const spDir = safeNorm(add(add(mul(out, 0.72), mul(sideS, 0.58)), [0, 0.55, 0]), UP)
      const spEnd = mad(q.p, spDir, H * 0.1)
      const ped = wood(ctx, m, [q.p, mad(q.p, spDir, H * 0.05), spEnd], t => rVine * mix(0.45, 0.32, t), {
        sides: 5, cap: 'none', bind: t => [clamp(q.flex + t * 0.08), q.phase], color: () => pal.leafAt(0.32),
      })
      const spe = ped.at(1)
      monsteraSpathe(ctx, m, spe.p, safeNorm(add(mul(out, 0.42), [0, 0.92, 0]), UP), H * 0.16 * sz, { bind: [spe.flex, spe.phase], ph })
    }
    // Corded pale aerial root descending cleanly from the vine node to anchor solidly on y = 0!
    if (dropRoot && q.p[1] > H * 0.14) {
      const rOut = flatDir(Math.atan2(out[2], out[0]) + rng.range(-0.7, 0.7))
      const gX = q.p[0] + rOut[0] * H * rng.range(0.06, 0.16), gZ = q.p[2] + rOut[2] * H * rng.range(0.06, 0.16)
      const rPts = curve([
        q.p,
        [mix(q.p[0], gX, 0.35) + rOut[0] * H * 0.03, q.p[1] * 0.68, mix(q.p[2], gZ, 0.35) + rOut[2] * H * 0.03],
        [mix(q.p[0], gX, 0.75) - rOut[0] * H * 0.02, q.p[1] * 0.3, mix(q.p[2], gZ, 0.75) - rOut[2] * H * 0.02],
        [gX, 0, gZ],
      ], ctx.k(12, 6))
      wood(ctx, m, rPts, t => rVine * mix(0.34, 0.22, t), {
        sides: 5, cap: 'none', closeBase: true, bind: t => [q.flex * (1 - t), q.phase], skin: [0.35, 0.48],
        color: t => lerp3(pal.stemAt(0.45), pal.thread, 0.45 + t * 0.25),
        glow: t => [pal.glow, 0.18 * (1 - t) * lit],
      })
    }
  }

  if (plan === 'clump') {
    // Self-supporting bush-monstera standing on arched aerial prop-roots fanning colossal split leaves in all directions!
    mound(ctx, m, H * 0.22, H * 0.22, H * 0.055, rng.range(0, 50), { tone: 0.12, glow: 0.14 })
    const nStems = rng.int(3, 4)
    for (let s = 0; s < nStems; s++) {
      const a = a0 + s / nStems * TAU + rng.range(-0.3, 0.3), out = flatDir(a), ph = s / nStems
      const sH = H * rng.range(0.32, 0.52), reach = H * rng.range(0.08, 0.18)
      const st = wood(ctx, m, curve([[0, 0, 0], [out[0] * reach * 0.45, sH * 0.5, out[2] * reach * 0.45], [out[0] * reach, sH, out[2] * reach]], ctx.k(10, 5)),
        t => rVine * (1.25 - t * 0.25) * (1 + 0.08 * Math.sin(t * 24)), {
          sides: 8, bind: t => [clamp(t * 0.32), ph], skin: [0.4, 0.65], color: t => pal.leafAt(0.14 + t * 0.4), cap: 'round',
        })
      const nL = rng.int(2, 3)
      for (let k = 0; k < nL; k++) {
        const q = st.at(mix(0.45, 0.96, k / Math.max(1, nL - 1)))
        const la = a + (k - (nL - 1) * 0.5) * 0.85
        addNode(q, flatDir(la), mix(0.82, 1.18, k / Math.max(1, nL - 1)), {
          lobes: k >= nL - 1 ? 5 : 4, holes: k >= nL - 1 ? 3 : 2, dropRoot: k === 0, spathe: s === 0 && k === nL - 1, ph: (ph + k * 0.17) % 1,
        })
      }
    }
    m.at(); return
  }

  // Gnarled fluted weathered deadwood Totem snag, mossy Arch, OR tapered weathered Pillar gripped by a jointed climbing vine!
  const isArch = plan === 'arch', isPillar = plan === 'pillar'
  const rHost = H * (isPillar ? 0.064 : 0.052), span = H * 0.36
  const hPts = isArch
    ? curve([[-span, 0, 0], [-span * 0.88, H * 0.56, H * 0.04], [0, H * 0.88, 0], [span * 0.85, H * 0.62, -H * 0.04], [span, 0, 0]], ctx.k(24, 10))
    : Array.from({ length: ctx.k(18, 8) + 1 }, (_, i) => {
        const t = i / ctx.k(18, 8), w = Math.min(1, t * 3)
        return [Math.sin(t * (isPillar ? 1.8 : 2.6) + a0) * H * (isPillar ? 0.02 : 0.045) * w, H * 0.92 * t, Math.cos(t * 2 + a0) * H * (isPillar ? 0.02 : 0.04) * w]
      })
  const hostBind = ht => isArch ? [Math.sin(ht * Math.PI) * 0.06, 0] : [ht * 0.12, 0]
  if (isArch) {
    flares(ctx, m, hPts[0], rHost * 1.1, 4, { reach: [2.0, 3.0], dark: 0.4 })
    flares(ctx, m, hPts[hPts.length - 1], rHost * 1.1, 4, { reach: [2.0, 3.0], dark: 0.4 })
  } else {
    flares(ctx, m, [0, 0, 0], rHost * 1.15, 5, { reach: [2.0, 3.2], dark: 0.4 })
  }
  const host = wood(ctx, m, hPts, t => rHost * (isArch ? 1.05 - 0.25 * Math.sin(t * Math.PI) : isPillar ? 1.12 - t * 0.42 : 1.18 - t * 0.46) * (1 + (isArch ? 0 : 0.45 * Math.exp(-t * 14))), {
    sides: 11, section: (a, t) => 1 + 0.14 * Math.sin(a * 5 + t * 8) + 0.06 * Math.cos(a * 3 - t * 5),
    bind: hostBind, skin: [0.12, 0.2],
    color: t => shade(isPillar ? lerp3(pal.base, pal.leafAt(0.14), 0.32) : pal.base, 0.34 + t * 0.16),
    cap: 'round',
  })
  if (!isArch && !isPillar) {
    // Gnarled broken side-stub branch so the deadwood totem reads as natural jungle timber instead of a stake.
    const stQ = host.at(rng.range(0.55, 0.72)), stD = safeNorm(add(flatDir(a0 + 2.1), [0, 0.65, 0]), UP)
    wood(ctx, m, [stQ.p, mad(stQ.p, stD, H * 0.08), mad(stQ.p, safeNorm(add(stD, [0, 0.25, 0]), UP), H * 0.16)], t => stQ.r * (0.68 - t * 0.3), {
      sides: 7, section: (a, t) => 1 + 0.14 * Math.sin(a * 5 + t * 8), bind: () => hostBind(0.65),
      skin: [0.12, 0.2], color: t => shade(pal.base, 0.36 + t * 0.14), cap: 'round',
    })
  }

  // Climbing jointed Monstera vine rising cleanly from y = 0 and locked tightly to the host's sway!
  const vN = ctx.k(32, 14), vPts = [], turns = isArch ? 1.1 : rng.range(1.3, 2.2), maxHt = isArch ? 0.92 : 0.92
  for (let i = 0; i <= vN; i++) {
    const t = i / vN, ht = mix(0.0, maxHt, t), q = host.at(ht)
    const ang = a0 + t * turns * TAU, rad = q.r * 0.92 + rVine * 0.45
    const vp = add(q.p, add(mul(q.x, Math.cos(ang) * rad), mul(q.z, Math.sin(ang) * rad)))
    vPts.push(i === 0 ? [vp[0], 0, vp[2]] : vp)
  }
  const vine = wood(ctx, m, vPts, t => rVine * (1.12 - t * 0.25) * (1 + 0.1 * Math.sin(t * 36)), {
    sides: 7, cap: 'round', bind: t => hostBind(t * maxHt), skin: [0.4, 0.68],
    color: t => pal.leafAt(0.16 + t * 0.48), glow: t => [pal.glow, Math.max(0, Math.sin(t * 36)) ** 8 * 0.45 * lit],
  })

  // Giant fenestrated Swiss-cheese leaves fanning out from alternating vine nodes + aerial roots + hooded spathe!
  const nLeaves = lod(ctx, Math.round(clamp(g.arms, 7, 12) + (isArch ? 3 : 0)), 6, 0.5)
  for (let i = 0; i < nLeaves; i++) {
    const t = mix(0.14, 0.94, i / Math.max(1, nLeaves - 1)), q = vine.at(t)
    const out = isArch
      ? safeNorm(add(flatDir(a0 + i * GOLDEN), [0, 0.22, 0]), UP)
      : safeNorm([q.p[0], 0.15, q.p[2]], flatDir(a0 + i * GOLDEN))
    const mature = smooth(0.22, 0.82, t)
    addNode(q, out, mix(0.78, 1.18, mature), {
      lobes: mature > 0.45 ? 5 : 4,
      holes: mature > 0.55 ? 4 : mature > 0.2 ? 3 : 2,
      dropRoot: i % 2 === 0,
      spathe: (isPillar || plan === 'totem') && i === nLeaves - 2,
      ph: i / nLeaves,
    })
  }
  m.at()
}
