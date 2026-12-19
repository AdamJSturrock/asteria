// Gravitational lens and accretion disc materials in TSL for WebGPURenderer.
// Schwarzschild null-geodesic integration, thin-lens Einstein deflection, Keplerian
// turbulent spiral disc and relativistic Doppler beaming.
//
// How holes stay locked to their stalks and heads:
// When a plant is grown, packLenses() (src/parts/singularity.js) records for each hole its rest
// centre, a second rest point on the head's rim, its anchor, and the host vertex's final motion
// attributes (pivot, pivot axis, part flag, ride/rise, bind, skin along). Every frame, before
// the four lens layers render, onBeforeRender on the first layer poses each hole's centre and
// rim point on the CPU via poseLens() (using src/motion.js directly against world, clock, and
// parent.userData.plant), scales the hole radius by the posed rim-to-centre ratio (times any
// createField instance scale), rotates the disc normal, and updates one shared dynamic
// InstancedInterleavedBuffer (aHole, aAxis) read by all four layers. A plant has only a handful
// of holes, so this touches a few points per frame with no per-frame wrapper allocations, and
// every createField copy follows its own instance matrix and local touch position.
import * as THREE from 'three/webgpu'
import {
  Break, Fn, If, Loop, abs, atan, attribute, cameraPosition, cameraProjectionMatrix,
  cameraViewMatrix, cameraWorldMatrix, clamp, cos, cross, dot, exp, float, floor,
  fract, length, log, max, min, mix, modelScale, modelWorldMatrix, modelWorldMatrixInverse,
  positionGeometry, positionView, positionWorld, pow, sin, smoothstep, sqrt,
  varyingProperty, vec2, vec3, vec4, viewportSharedTexture, viewportUV,
} from 'three/tsl'
import { CALM, recall, TEMPERAMENT } from '../motion.js'
import { poseLens, prepareLens } from '../parts/singularity.js'
import { clock, world } from './material.js'

const PI = 3.14159265
const TAU = 6.2831853
const B_CRIT = 2.5980762 // 3 * sqrt(3) / 2, critical impact parameter in Schwarzschild radii

// Zero-safe guards so no fragment can produce NaN on the GPU.
const safeSqrt = x => sqrt(x.max(1e-6))
const safePow = (x, e) => pow(x.max(1e-5), e)
const safeLog = x => log(x.max(1e-5))
const safeDiv = (a, b) => a.div(b.max(1e-5))
const safeAtan = (y, x) => atan(y, x.abs().max(1e-5).mul(x.lessThan(0).select(float(-1), float(1))))
const safeNorm = (v, fb) => { const l = length(v); return l.greaterThan(1e-5).select(v.div(l.max(1e-5)), fb) }

// Read CPU-posed hole centre, radius and disc normal from the shared instanced buffers.
function readHole() {
  const aHole = attribute('aHole', 'vec4')
  const aAxis = attribute('aAxis', 'vec4')
  const aLook = attribute('aLook', 'vec4')
  const centerLocal = aHole.xyz
  const rLocal = aHole.w.max(0)
  const axisLocal = safeNorm(aAxis.xyz, vec3(0, 1, 0))
  const centerWorld = modelWorldMatrix.mul(vec4(centerLocal, 1)).xyz
  const axisWorld = safeNorm(modelWorldMatrix.mul(vec4(axisLocal, 0)).xyz, vec3(0, 1, 0))
  const rWorld = rLocal.mul(modelScale.x.max(1e-4))
  return { centerLocal, centerWorld, axisLocal, axisWorld, rLocal, rWorld, aHole, aAxis, aLook }
}

// Smooth 2D value noise in pure TSL without polar seams or trig hash drift.
const hash2 = Fn(([p]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(0.1031))
  const d = dot(q, q.yzx.add(33.33))
  const r = q.add(d)
  return fract(r.x.add(r.y).mul(r.z))
})

const vNoise = Fn(([p]) => {
  const i = floor(p), f = fract(p)
  const u = f.mul(f).mul(float(3).sub(f.mul(2)))
  const a = hash2(i), b = hash2(i.add(vec2(1, 0)))
  const c = hash2(i.add(vec2(0, 1))), d = hash2(i.add(vec2(1, 1)))
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y)
})

// Unpack 24-bit RGB colour tint stored in a single float (0..16777215). Evaluated in vertex stage.
const unpackTint = Fn(([packed]) => {
  const p = packed.add(0.5).max(0)
  const b = floor(p.div(65536)).clamp(0, 255)
  const rem = p.sub(b.mul(65536))
  const g = floor(rem.div(256)).clamp(0, 255)
  const r = rem.sub(g.mul(256)).clamp(0, 255)
  return vec3(r, g, b).div(255)
})

// Temperature ramp from dull cherry red through molten amber to incandescent white-blue,
// gently modulated by an optional per-hole colour tint so multi-coloured fruit remain physical.
const discSpectrum = Fn(([localHeat, baseTemp, beta, tint]) => {
  const T = clamp(mix(float(0.06), float(0.68), baseTemp).add(localHeat.mul(mix(float(0.42), float(0.88), baseTemp))).add(beta.mul(0.45)), float(0), float(1.35))
  const c0 = vec3(0.42, 0.014, 0.008)
  const c1 = vec3(1.0, 0.14, 0.018)
  const c2 = vec3(1.0, 0.56, 0.15)
  const c3 = vec3(1.0, 0.94, 0.84)
  const c4 = vec3(0.52, 0.84, 1.0)
  const m1 = mix(c0, c1, smoothstep(0.0, 0.28, T))
  const m2 = mix(m1, c2, smoothstep(0.24, 0.58, T))
  const m3 = mix(m2, c3, smoothstep(0.54, 0.92, T))
  const bb = mix(m3, c4, smoothstep(0.86, 1.28, T))
  // Coloured holes keep white-hot cores and cool into their own saturated hue.
  const lum = dot(bb, vec3(0.28, 0.58, 0.14)).max(0.05)
  const dyed = mix(tint.mul(lum.mul(1.45)), bb.mul(0.65).add(tint.mul(0.45)), smoothstep(0.7, 1.25, T))
  const sat = max(tint.x, max(tint.y, tint.z)).sub(min(tint.x, min(tint.y, tint.z)))
  return mix(bb, dyed, smoothstep(0.04, 0.28, sat))
})

// Shared turbulent Keplerian accretion plasma.
// rNorm is distance in units of shadow radius; sideBeta > 0 means gas moves toward the viewer.
const accretionPlasma = Fn(([rNorm, az, sideBeta, baseTemp, spin, discOut, tint, seed, rIn]) => {
  const rSafe = rNorm.max(0.68)
  const radial = safeLog(rSafe)
  const spinSign = spin.lessThan(0).select(float(-1), float(1))
  const omega = safePow(rSafe, float(-1.35))
  const theta = az.sub(world.time.mul(spin).mul(1.55).mul(omega)).add(radial.mul(4.1).mul(spinSign)).add(seed)
  const flow = vec2(cos(theta), sin(theta))
  const n1 = vNoise(flow.mul(2.6).add(vec2(radial.mul(5.8), seed)))
  const n2 = vNoise(flow.mul(5.8).add(vec2(radial.mul(15.0), seed.mul(1.73))))
  const n3 = vNoise(flow.mul(13.0).add(vec2(radial.mul(34.0), seed.mul(2.41))))
  const turb = n1.mul(0.5).add(n2.mul(0.33)).add(n3.mul(0.17))
  const ripple = radial.add(turb.sub(0.5).mul(0.13))
  const bands = sin(ripple.mul(22.0)).mul(0.5).add(0.5).mul(0.55)
    .add(sin(ripple.mul(54.0).add(n2.mul(2.6))).mul(0.5).add(0.5).mul(0.35))
    .add(0.28)
  const inner = smoothstep(rIn, rIn.add(0.22), rNorm)
  const outer = float(1).sub(smoothstep(discOut.mul(0.5), discOut, rNorm))
  const edge = inner.mul(outer)
  const localHeat = safeDiv(float(1), safePow(rSafe, float(0.85))).min(1.25)
  const vOrb = safeSqrt(safeDiv(float(0.46), rSafe.mul(B_CRIT).sub(1.0).max(0.45)))
  const beta = clamp(sideBeta.mul(vOrb), float(-0.62), float(0.62))
  const beam = safePow(float(1).add(beta), float(2.4))
  const col = discSpectrum(localHeat, baseTemp, beta, tint)
  const glow = localHeat.mul(localHeat).mul(beam).mul(bands).mul(turb.mul(turb).mul(2.3).add(0.32)).mul(2.55)
  const alpha = edge.mul(turb.mul(0.52).add(0.4)).mul(localHeat.mul(0.85).add(0.3)).clamp(0, 0.86)
  return vec4(col.mul(glow), alpha)
})

// Deterministic orthonormal tangent perpendicular to a unit disc normal.
const discBasis = Fn(([N]) => {
  const ref = abs(N.y).lessThan(0.92).select(vec3(0, 1, 0), vec3(1, 0, 0))
  return safeNorm(cross(ref, N), vec3(1, 0, 0))
})

// Layer 1: Optical gravitational lens billboard at z = z_center.
// Bends everything behind the hole via viewportSharedTexture into an Einstein ring,
// and swallows the interior of the event horizon into pure black.
export function createLensMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide })
  const vCenter = varyingProperty('vec3', 'vLensCenter')
  const vRadius = varyingProperty('float', 'vLensRadius')
  const vLocal = varyingProperty('vec2', 'vLensLocal')

  m.positionNode = Fn(() => {
    const h = readHole()
    vCenter.assign(h.centerWorld)
    vRadius.assign(h.rWorld)
    vLocal.assign(positionGeometry.xy)
    const off = cameraWorldMatrix.mul(vec4(positionGeometry.x.mul(h.rWorld), positionGeometry.y.mul(h.rWorld), 0, 0)).xyz
    return modelWorldMatrixInverse.mul(vec4(h.centerWorld.add(off), 1)).xyz
  })()

  m.colorNode = Fn(() => {
    const rayDir = safeNorm(positionWorld.sub(cameraPosition), vec3(0, 0, -1))
    const toC = vCenter.sub(cameraPosition)
    const closest = toC.negate().add(rayDir.mul(dot(toC, rayDir)))
    const bNorm = safeDiv(length(closest), vRadius)
    const horizon = smoothstep(0.982, 1.014, bNorm)

    // Exact relative UV offset from the hole's projected center, independent of aspect or view offset.
    const cView = cameraViewMatrix.mul(vec4(vCenter, 1))
    const clipC = cameraProjectionMatrix.mul(cView)
    const clipP = cameraProjectionMatrix.mul(vec4(positionView, 1))
    const ndcC = clipC.xy.div(clipC.w.max(0.01))
    const ndcP = clipP.xy.div(clipP.w.max(0.01))
    const dUV = vec2(ndcP.x.sub(ndcC.x).mul(0.5), ndcC.y.sub(ndcP.y).mul(0.5)).clamp(vec2(-0.45), vec2(0.45))

    // Einstein thin-lens deflection profile, tapering cleanly to 0 at the billboard edge.
    const taper = float(1).sub(smoothstep(1.5, 2.98, bNorm))
    const pull = safeDiv(float(1.52), bNorm.mul(bNorm).add(0.26)).mul(taper)
    const sampleUV = viewportUV.sub(dUV.mul(pull)).clamp(vec2(0.002), vec2(0.998))
    const bg = viewportSharedTexture(sampleUV).rgb
    const einsteinBoost = float(1).add(exp(abs(bNorm.sub(1.04)).negate().mul(13.0)).mul(0.6))
    const lensed = bg.mul(einsteinBoost).mul(horizon)

    const isClay = world.view.equal(1), isOut = world.view.equal(3)
    const col = isClay.select(mix(vec3(0.04), bg, horizon), isOut.select(vec3(0), lensed))
    return vec4(col, 1)
  })()

  m.opacityNode = Fn(() => {
    const r = length(vLocal)
    const isOut = world.view.equal(3)
    const softEdge = float(1).sub(smoothstep(2.85, 3.15, r))
    const outMask = float(1).sub(smoothstep(0.98, 1.04, r))
    return isOut.select(outMask, softEdge).mul(vRadius.greaterThan(1e-5).select(float(1), float(0)))
  })()

  return m
}

// Layer 2: Blazing photon ring + Schwarzschild gravitationally lensed upper and lower arcs
// of the far side of the accretion disc via Verlet null-geodesic integration.
// Uses MeshPhysicalNodeMaterial with zero diffuse/specular so emissiveNode feeds bloom.
export function createArcMaterial() {
  const m = new THREE.MeshPhysicalNodeMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
  })
  m.envMapIntensity = 0
  const vCenter = varyingProperty('vec3', 'vArcCenter')
  const vRadius = varyingProperty('float', 'vArcRadius')
  const vAxis = varyingProperty('vec3', 'vArcAxis')
  const vParams = varyingProperty('vec4', 'vArcParams') // (heat, spin, discOut, seed)
  const vTint = varyingProperty('vec3', 'vArcTint')
  const vLocal = varyingProperty('vec2', 'vArcLocal')

  m.positionNode = Fn(() => {
    const h = readHole()
    vCenter.assign(h.centerWorld)
    vRadius.assign(h.rWorld)
    vAxis.assign(h.axisWorld)
    vParams.assign(vec4(h.aLook.x, h.aLook.y, h.aAxis.w, h.aLook.w))
    vTint.assign(unpackTint(h.aLook.z))
    vLocal.assign(positionGeometry.xy)
    const off = cameraWorldMatrix.mul(vec4(positionGeometry.x.mul(h.rWorld), positionGeometry.y.mul(h.rWorld), 0, 0)).xyz
    return modelWorldMatrixInverse.mul(vec4(h.centerWorld.add(off), 1)).xyz
  })()

  m.colorNode = vec4(0, 0, 0, 1)
  m.roughnessNode = float(1)
  m.metalnessNode = float(0)
  m.specularIntensityNode = float(0)

  m.emissiveNode = Fn(() => {
    const hide = world.view.equal(1).or(world.view.equal(3)).or(vRadius.lessThanEqual(1e-5))
    const out = vec3(0).toVar()
    If(hide.not(), () => {
      const V = safeNorm(cameraPosition.sub(vCenter), vec3(0, 0, 1))
      const N = safeNorm(vAxis, vec3(0, 1, 0))
      const T = discBasis(N), B = safeNorm(cross(N, T), vec3(0, 0, 1))
      const dotVN = dot(V, N)
      const hemi = dotVN.greaterThanEqual(0).select(float(1), float(-1))
      const Nhemi = N.mul(hemi)
      const absVN = abs(dotVN)
      const s = clamp(absVN, float(0.03), float(0.996))
      const c = safeSqrt(float(1).sub(s.mul(s)))
      // Use unclamped absVN so viewing straight down the disc pole safely falls back to T.
      const U = safeNorm(Nhemi.sub(V.mul(absVN)), T)
      const R = safeNorm(cross(U, V), B)

      const rayDir = safeNorm(positionWorld.sub(cameraPosition), V.negate())
      const toC = vCenter.sub(cameraPosition)
      const closest = toC.negate().add(rayDir.mul(dot(toC, rayDir)))
      const bNorm = safeDiv(length(closest), vRadius)
      const bRs = bNorm.mul(B_CRIT)
      const D = safeNorm(closest, R)
      const dirX = dot(D, R), dirY = dot(D, U)

      const heat = vParams.x, spin = vParams.y, discOut = vParams.z, seed = vParams.w, tint = vTint
      const spinSign = spin.lessThan(0).select(float(-1), float(1))
      const sideBeta = hemi.negate().mul(spinSign).mul(dirX).mul(c)

      // Photon ring tightly hugging the pitch-black shadow, Doppler-brightened on the approaching limb.
      const ringDist = abs(bNorm.sub(1.012))
      const outsideShadow = smoothstep(0.978, 1.006, bNorm)
      const dopplerRing = clamp(float(0.86).add(sideBeta.mul(0.58)), float(0.38), float(1.65))
      const ringCore = exp(ringDist.negate().mul(44.0)).mul(2.05).mul(outsideShadow)
      const ringHalo = exp(ringDist.negate().mul(10.0)).mul(0.32).mul(smoothstep(0.985, 1.04, bNorm))
      const ringCol = discSpectrum(float(0.95), heat, sideBeta.mul(0.45), tint)
      const photon = ringCol.mul(dopplerRing).mul(ringCore.add(ringHalo))

      // Verlet null geodesic u'' + u = 1.5 u^2 for the lensed far-side upper & lower arcs.
      const lensedArc = vec3(0).toVar()
      If(bRs.greaterThan(2.5).and(bRs.lessThan(10.6)), () => {
        const crossing = safeAtan(s, c.negate().mul(dirY))
        const stepH = float(0.1), h2 = float(0.01)
        const prev = float(-Math.sin(0.1)).div(bRs.max(0.1)).toVar()
        const u = float(0).toVar(), ang = float(0).toVar()
        const hit1 = float(0).toVar(), hit2 = float(0).toVar()
        const c2 = crossing.add(PI)
        Loop(68, () => {
          const nextU = u.mul(2).sub(prev).add(h2.mul(u).mul(u.mul(1.5).sub(1)))
          If(crossing.greaterThanEqual(ang).and(crossing.lessThan(ang.add(stepH))), () => {
            hit1.assign(mix(u, nextU, crossing.sub(ang).div(stepH)))
          })
          If(c2.greaterThanEqual(ang).and(c2.lessThan(ang.add(stepH))), () => {
            hit2.assign(mix(u, nextU, c2.sub(ang).div(stepH)))
          })
          If(nextU.lessThanEqual(0).or(nextU.greaterThanEqual(1)), () => { Break() })
          prev.assign(u); u.assign(nextU); ang.addAssign(stepH)
        })

        // Exact 3D azimuth of the geodesic crossing on the disc plane matches Layer 4 seamlessly.
        const q1 = V.mul(cos(crossing)).add(D.mul(sin(crossing)))
        const az1 = safeAtan(dot(q1, B), dot(q1, T))
        const minU = safeDiv(float(1), discOut.mul(B_CRIT))

        // Upper far-side arch curving over the top of the black hole (hands off smoothly to Layer 4).
        If(hit1.greaterThan(minU).and(hit1.lessThan(0.62)), () => {
          const r1 = safeDiv(float(1), hit1.mul(B_CRIT))
          const p1 = accretionPlasma(r1, az1, sideBeta, heat, spin, discOut, tint, seed, float(0.64))
          const upperBoost = mix(float(2.35), float(1.0), smoothstep(2.05, 2.75, bNorm))
          const upperMask = smoothstep(-0.14, 0.16, dirY).mul(float(1).sub(smoothstep(2.65, 3.55, bNorm)))
          lensedArc.addAssign(p1.rgb.mul(p1.a).mul(upperMask).mul(upperBoost))
        })
        // Lower mirror arch curving under the bottom of the black hole and tight secondary photon ring.
        If(hit2.greaterThan(minU).and(hit2.lessThan(0.62)), () => {
          const r2 = safeDiv(float(1), hit2.mul(B_CRIT))
          const p2 = accretionPlasma(r2, az1.add(PI), sideBeta, heat, spin, discOut, tint, seed, float(0.64))
          const lowerBoost = mix(float(2.55), float(1.35), smoothstep(-0.18, 0.22, dirY))
          const lowerMask = float(1).sub(smoothstep(2.65, 3.55, bNorm))
          lensedArc.addAssign(p2.rgb.mul(p2.a).mul(lowerMask).mul(lowerBoost))
        })
      })

      const gain = mix(float(1), world.glow, float(0.45)).mul(world.light.max(0.25))
      const edgeFade = float(1).sub(smoothstep(3.55, 4.02, bNorm)).mul(float(1).sub(smoothstep(3.7, 4.1, length(vLocal))))
      out.assign(photon.add(lensedArc.mul(smoothstep(0.985, 1.015, bNorm))).mul(edgeFade).mul(gain))
    })
    return out
  })()

  return m
}

// Layer 3: Invisible depth-only event horizon sphere drawn after the lens billboards so the
// real 3D flat accretion disc passes cleanly in front of the sphere and hides behind it.
function createOccluderMaterial() {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, colorWrite: false, depthWrite: true, depthTest: true })
  m.positionNode = Fn(() => {
    const h = readHole()
    return h.centerLocal.add(positionGeometry.mul(h.rLocal))
  })()
  m.colorNode = vec4(0, 0, 0, 0)
  return m
}

// Layer 4: Real 3D flat accretion disc in the hole's tilted equatorial plane.
export function createDiscMaterial() {
  const m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide })
  m.envMapIntensity = 0
  const vCenter = varyingProperty('vec3', 'vDiscCenter')
  const vRadius = varyingProperty('float', 'vDiscRadius')
  const vParams = varyingProperty('vec4', 'vDiscParams') // (heat, spin, discOut, seed)
  const vTint = varyingProperty('vec3', 'vDiscTint')
  const vPlane = varyingProperty('vec3', 'vDiscPlane')   // (cos a, sin a, rNorm)
  const vVelWorld = varyingProperty('vec3', 'vDiscVel')

  m.positionNode = Fn(() => {
    const h = readHole()
    const Tlocal = discBasis(h.axisLocal), Blocal = safeNorm(cross(h.axisLocal, Tlocal), vec3(0, 0, 1))
    const spinSignV = h.aLook.y.lessThan(0).select(float(-1), float(1))
    // Orbital tangent vector in local space: (-sin(a) T + cos(a) B) * sign(spin).
    const velLocal = Tlocal.mul(positionGeometry.y.negate()).add(Blocal.mul(positionGeometry.x)).mul(spinSignV)
    const rNormV = mix(float(1.04), h.aAxis.w, positionGeometry.z)
    vCenter.assign(h.centerWorld)
    vRadius.assign(h.rWorld)
    vParams.assign(vec4(h.aLook.x, h.aLook.y, h.aAxis.w, h.aLook.w))
    vTint.assign(unpackTint(h.aLook.z))
    vPlane.assign(vec3(positionGeometry.x, positionGeometry.y, rNormV))
    vVelWorld.assign(safeNorm(modelWorldMatrix.mul(vec4(velLocal, 0)).xyz, vec3(1, 0, 0)))
    const r = rNormV.mul(h.rLocal)
    const off = Tlocal.mul(positionGeometry.x.mul(r)).add(Blocal.mul(positionGeometry.y.mul(r)))
    return h.centerLocal.add(off)
  })()

  m.colorNode = vec4(0, 0, 0, 1)
  m.roughnessNode = float(1)
  m.metalnessNode = float(0)
  m.specularIntensityNode = float(0)

  const evalDisc = Fn(() => {
    const V = safeNorm(cameraPosition.sub(positionWorld), vec3(0, 0, 1))
    const sideBeta = dot(safeNorm(vVelWorld, vec3(1, 0, 0)), V)
    const az = safeAtan(vPlane.y, vPlane.x)
    const plasma = accretionPlasma(vPlane.z, az, sideBeta, vParams.x, vParams.y, vParams.z, vTint, vParams.w, float(1.02))
    // Hand off the far side inside the strong-lensing zone smoothly to Layer 2's bent geodesic arc.
    // Under NormalBlending (emissive * alpha), scaling alpha by farHandOff conserves total brightness 1:1 with Layer 2.
    const Vc = safeNorm(cameraPosition.sub(vCenter), vec3(0, 0, 1))
    const zRel = dot(positionWorld.sub(vCenter), Vc).div(vRadius.max(1e-4))
    const toC = vCenter.sub(cameraPosition)
    const rayDir = safeNorm(positionWorld.sub(cameraPosition), Vc.negate())
    const bNorm = safeDiv(length(toC.negate().add(rayDir.mul(dot(toC, rayDir)))), vRadius)
    const farHandOff = mix(smoothstep(2.65, 3.55, bNorm), float(1), smoothstep(-0.22, 0.16, zRel))
    const gain = mix(float(1), world.glow, float(0.45)).mul(world.light.max(0.25))
    return vec4(plasma.rgb.mul(gain), plasma.a.mul(farHandOff))
  })

  const d = evalDisc()
  const showColor = world.view.notEqual(1).and(world.view.notEqual(3)).and(vRadius.greaterThan(1e-5))
  const hideAlpha = world.view.equal(3).or(vRadius.lessThanEqual(1e-5))
  m.emissiveNode = showColor.select(d.rgb, vec3(0))
  m.opacityNode = hideAlpha.select(float(0), world.view.equal(1).select(d.a.mul(0.35), d.a))

  return m
}

// Shared unit geometries and singleton materials so all plants in a scene share 4 GPU pipelines.
let shared
function resources() {
  if (shared) return shared
  // Circular polygon billboards avoid square corner overdraw: 3.2 for lens bend, 4.2 for wide lensed arches.
  const makeBill = (seg, rad) => {
    const bPos = [0, 0, 0], bNor = [0, 0, 1], bIdx = []
    for (let i = 0; i <= seg; i++) { const a = i / seg * TAU; bPos.push(Math.cos(a) * rad, Math.sin(a) * rad, 0); bNor.push(0, 0, 1) }
    for (let i = 1; i <= seg; i++) bIdx.push(0, i, i + 1)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(bNor, 3))
    g.setIndex(bIdx)
    return g
  }
  const bill = makeBill(20, 3.2)
  const arcBill = makeBill(24, 4.2)

  // Unit annulus storing (cos a, sin a, radialT 0..1) so any outer radius uses one geometry.
  const aSeg = 48, aRings = 8, dPos = [], dNor = [], dIdx = []
  for (let j = 0; j <= aRings; j++) {
    const t = j / aRings
    for (let i = 0; i <= aSeg; i++) { const a = i / aSeg * TAU; dPos.push(Math.cos(a), Math.sin(a), t); dNor.push(0, 1, 0) }
  }
  const stride = aSeg + 1
  for (let j = 0; j < aRings; j++) for (let i = 0; i < aSeg; i++) {
    const a = j * stride + i, b = a + 1, c = b + stride, d = a + stride
    dIdx.push(a, b, c, a, c, d)
  }
  const disc = new THREE.BufferGeometry()
  disc.setAttribute('position', new THREE.Float32BufferAttribute(dPos, 3))
  disc.setAttribute('normal', new THREE.Float32BufferAttribute(dNor, 3))
  disc.setIndex(dIdx)

  const occluder = new THREE.SphereGeometry(0.96, 20, 14)
  shared = {
    bill, arcBill, disc, occluder,
    lensMat: createLensMaterial(),
    arcMat: createArcMaterial(),
    occMat: createOccluderMaterial(),
    discMat: createDiscMaterial(),
  }
  return shared
}

const packTint = t => {
  const c = v => Math.max(0, Math.min(255, Math.round(v * 255)))
  return c(t?.[0] ?? 1) + c(t?.[1] ?? 1) * 256 + c(t?.[2] ?? 1) * 65536
}

// Scratch state reused every frame so CPU hole posing does not allocate.
const _who = { ...CALM }
const _env = { water: 0, strength: 1, dir: 0.4, speed: 1 }
const _yr = { flush: 0, bloom: 1, spore: 0, dormant: 0, foliage: 1, fruit: 1, ripe: 0.18, puff: 1, open: 1 }
const _touch = { active: false, tx: 0, ty: 0, tz: 0, w: 0, began: -1e4, ended: 1e9, feel: 1, touches: 0 }
const _state = { time: 0, age: 1, open: 1, yr: _yr, alive: 1, env: _env, free: 1, follow: false, felt: null, touch: _touch }
const _ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const _out = { p: [0, 0, 0], anchor: null, axis: [0, 1, 0], r: 0, scale: 1 }
const _invWorld = new THREE.Matrix4()
const _touchLocal = new THREE.Vector3()

// Preserve onBeforeRender and no-op raycast across plant.clone() / PlantLOD.clone().
class LensMesh extends THREE.Mesh {
  raycast() {}
  updateMatrixWorld(force) {
    super.updateMatrixWorld(force)
    if (this._lensDetach && this.parent && this.parent !== this._lensOwner) this._lensDetach(this.parent)
  }
  copy(source, recursive) {
    super.copy(source, recursive)
    this.onBeforeRender = source.onBeforeRender
    this._lensOwner = source._lensOwner
    this._lensDetach = source._lensDetach
    return this
  }
}

// Update the shared per-instance buffer (aHole, aAxis) from the host plant's live motion state.
function syncLenses(parent, prepared, poseArr, poseBuf, matrices) {
  const info = parent?.userData?.plant
  if (!info) return
  for (let i = 0; i < TEMPERAMENT.length; i++) {
    const k = TEMPERAMENT[i]
    _who[k] = info[k] ?? CALM[k]
  }
  const t = clock.t
  const med = world.medium.value
  _env.water = med < 0 ? (info.water ?? 0) : med
  _env.strength = world.strength.value
  _env.dir = world.direction.value
  _env.speed = 1

  _state.time = t
  const stageVal = info.stage ?? info.genome?.genes?.stage ?? 0.4
  const fallenVal = info.fallen ?? info.genome?.genes?.fallen ?? 0
  const deadAmt = Math.max(_ss(0.72, 0.86, stageVal), _ss(0.3, 0.9, fallenVal))
  _state.alive = 1 - deadAmt
  _state.age = world.age.value * (info.age ?? 1) * (0.24 + 0.76 * _ss(0, 0.35, stageVal))
  _state.open = world.open.value
  const sA = world.seasonA.value, sB = world.seasonB.value
  _yr.flush = sA.x; _yr.bloom = sA.y; _yr.spore = sA.z; _yr.dormant = sA.w
  _yr.foliage = sB.x; _yr.fruit = sB.y; _yr.ripe = sB.z; _yr.puff = sB.w; _yr.open = _state.open
  _state.free = world.free.value

  const wt = world.touch.value
  const hasTouch = wt.w > 0
  _touch.active = hasTouch
  if (hasTouch) {
    const e = parent.matrixWorld.elements
    const scaleX = Math.hypot(e[0], e[1], e[2]) || 1
    _invWorld.copy(parent.matrixWorld).invert()
    _touchLocal.set(wt.x, wt.y, wt.z).applyMatrix4(_invWorld)
    _touch.tx = _touchLocal.x
    _touch.ty = _touchLocal.y
    _touch.tz = _touchLocal.z
    _touch.w = wt.w
    _touch.began = world.touchTime.value.x
    _touch.ended = world.touchTime.value.y
    _touch.feel = world.feel.value / scaleX
    _touch.touches = recall(info, t)
  }

  // Prefer live InstancedMesh matrices so createField copies stay locked even if moved later.
  const instArr = parent.isInstancedMesh ? parent.instanceMatrix?.array : null
  const nCopies = instArr ? parent.count : (matrices?.length || 1)
  const nHoles = prepared.length
  const maxTotal = poseArr.length >> 3
  let k = 0

  for (let c = 0; c < nCopies; c++) {
    const mat = instArr ?? (matrices ? matrices[c].elements : null)
    const mo = instArr ? c * 16 : 0
    for (let i = 0; i < nHoles && k < maxTotal; i++, k++) {
      poseLens(prepared[i], info, _who, _state, mat, mo, _out)
      const o = k * 8
      poseArr[o] = _out.p[0]
      poseArr[o + 1] = _out.p[1]
      poseArr[o + 2] = _out.p[2]
      poseArr[o + 3] = _out.r
      poseArr[o + 4] = _out.axis[0]
      poseArr[o + 5] = _out.axis[1]
      poseArr[o + 6] = _out.axis[2]
    }
  }
  for (; k < maxTotal; k++) poseArr[k * 8 + 3] = 0
  poseBuf.needsUpdate = true
}

/**
 * Attach gravitational-lens and accretion-disc child meshes to a plant (or instanced field).
 * All holes across all field copies pack into 4 shared instanced draw calls posed on the CPU
 * before render via src/motion.js so every pulse, sway, season, touch and wander stays exact.
 */
export function attachLenses(parent, lenses, matrices = null) {
  if (!lenses?.length) return null
  const R = resources(), prepared = lenses.map(prepareLens)
  const copies = matrices?.length ? matrices : [null], total = prepared.length * copies.length
  const poseArr = new Float32Array(total * 8), lookArr = new Float32Array(total * 4)

  // Seed initial rest pose (including createField matrices) before the first rendered frame.
  let k = 0
  for (const mat of copies) {
    const e = mat?.elements
    const instScale = e ? Math.hypot(e[0], e[1], e[2]) : 1
    for (const h of prepared) {
      const o = k * 8, l = k * 4
      let px = h.p[0], py = h.p[1], pz = h.p[2]
      let ax = h.axis[0], ay = h.axis[1], az = h.axis[2]
      if (e) {
        const cx = px, cy = py, cz = pz
        px = e[0] * cx + e[4] * cy + e[8] * cz + e[12]
        py = e[1] * cx + e[5] * cy + e[9] * cz + e[13]
        pz = e[2] * cx + e[6] * cy + e[10] * cz + e[14]
        const tx = e[0] * ax + e[4] * ay + e[8] * az
        const ty = e[1] * ax + e[5] * ay + e[9] * az
        const tz = e[2] * ax + e[6] * ay + e[10] * az
        const al = Math.hypot(tx, ty, tz) || 1
        ax = tx / al; ay = ty / al; az = tz / al
      }
      poseArr[o] = px; poseArr[o + 1] = py; poseArr[o + 2] = pz; poseArr[o + 3] = h.r * instScale
      poseArr[o + 4] = ax; poseArr[o + 5] = ay; poseArr[o + 6] = az; poseArr[o + 7] = h.discOut
      lookArr[l] = h.heat; lookArr[l + 1] = h.spin; lookArr[l + 2] = packTint(h.tint); lookArr[l + 3] = h.seed
      k++
    }
  }

  const poseBuf = new THREE.InstancedInterleavedBuffer(poseArr, 8, 1).setUsage(THREE.DynamicDrawUsage)
  const lookBuf = new THREE.InstancedBufferAttribute(lookArr, 4)
  const make = (base, mat, order, name) => {
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.attributes.position)
    if (base.attributes.normal) g.setAttribute('normal', base.attributes.normal)
    g.setAttribute('aHole', new THREE.InterleavedBufferAttribute(poseBuf, 4, 0, false))
    g.setAttribute('aAxis', new THREE.InterleavedBufferAttribute(poseBuf, 4, 4, false))
    g.setAttribute('aLook', lookBuf)
    g.instanceCount = total
    const mesh = new LensMesh(g, mat)
    mesh.name = name; mesh.renderOrder = order; mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = false
    parent.add(mesh)
    return mesh
  }

  const lens = make(R.bill, R.lensMat, 1, 'singularity-lens')
  const arc = make(R.arcBill, R.arcMat, 2, 'singularity-arc')
  const occ = make(R.occluder, R.occMat, 3, 'singularity-horizon')
  const disc = make(R.disc, R.discMat, 4, 'singularity-disc')

  const bindLens = (mesh, owner, arr, buf) => {
    const detach = p => {
      // A cloned plant (e.g. PlantLOD.clone) needs its own dynamic buffer so WebGPU writes never collide.
      const nextArr = new Float32Array(arr)
      const nextBuf = new THREE.InstancedInterleavedBuffer(nextArr, 8, 1).setUsage(THREE.DynamicDrawUsage)
      const aHole = new THREE.InterleavedBufferAttribute(nextBuf, 4, 0, false)
      const aAxis = new THREE.InterleavedBufferAttribute(nextBuf, 4, 4, false)
      let first = null
      for (const ch of p.children) {
        if (!(ch instanceof LensMesh)) continue
        const ng = new THREE.InstancedBufferGeometry()
        ng.index = ch.geometry.index
        ng.setAttribute('position', ch.geometry.attributes.position)
        if (ch.geometry.attributes.normal) ng.setAttribute('normal', ch.geometry.attributes.normal)
        ng.setAttribute('aHole', aHole)
        ng.setAttribute('aAxis', aAxis)
        ng.setAttribute('aLook', lookBuf)
        ng.instanceCount = total
        ch.geometry = ng
        if (ch.name === 'singularity-lens') first = ch
      }
      if (first) bindLens(first, p, nextArr, nextBuf)
      return { nextArr, nextBuf }
    }
    mesh._lensOwner = owner
    mesh._lensDetach = detach
    mesh.onBeforeRender = function () {
      const p = this.parent
      if (!p) return
      if (p !== owner) {
        const { nextArr, nextBuf } = detach(p)
        syncLenses(p, prepared, nextArr, nextBuf, matrices)
        return
      }
      syncLenses(p, prepared, arr, buf, matrices)
    }
  }

  // Layer 1 renders after the opaque / renderOrder-0 plant mesh (so clock.t is current) and before Layers 2-4.
  bindLens(lens, parent, poseArr, poseBuf)

  return [lens, arc, occ, disc]
}
