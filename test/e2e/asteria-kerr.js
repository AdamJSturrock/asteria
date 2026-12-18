// Verifies Carter-Mino Kerr geodesic ray-marching physics (a = 0 => b_crit = 3*sqrt(3) M,
// Bardeen Kerr D-shape at a = 0.9, singularity-free polar transit, signed inclination,
// multi-order photon rings), arrival framing (~12 deg elev, 12-15 deg roll),
// blackbody LUT and 3D turbulence volume.
// Run with: node --test test/e2e/asteria-kerr.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const htmlPath = fileURLToPath( new URL( '../../examples/webgpu_lights_galaxy.html', import.meta.url ) );
const html = readFileSync( htmlPath, 'utf8' );
const scriptMatch = html.match( /<script type="module">([\s\S]*?)<\/script>/ );
assert( scriptMatch, 'module script block must exist' );
const script = scriptMatch[ 1 ];

function extractFunction( source, name ) {

	const re = new RegExp( `function\\s+${ name }\\s*\\(` );
	const match = re.exec( source );
	assert( match, `Could not locate function ${ name }` );
	let i = source.indexOf( '{', match.index );
	let depth = 0;
	for ( ; i < source.length; i ++ ) {

		if ( source[ i ] === '{' ) depth ++;
		else if ( source[ i ] === '}' ) {

			depth --;
			if ( depth === 0 ) return source.slice( match.index, i + 1 );

		}

	}

	throw new Error( `Unbalanced braces in ${ name }` );

}

// Exact CPU mirror of the WGSL Carter-Mino inverse-radius polynomial RK4 integrator
// & ZAMO tetrad in examples/webgpu_lights_galaxy.html (kerrPolyStep, kerrTraceRay).
function uPotential( u, c2, K, a ) {

	const a2 = a * a;
	return ( 1 + c2 * u * u ) ** 2 - ( 1 - 2 * u + a2 * u * u ) * K * u * u;

}

function polarPotential( mu, Q_C, Lz, a ) {

	const a2 = a * a;
	const m2 = mu * mu;
	return Q_C - ( Q_C + Lz * Lz - a2 ) * m2 - a2 * m2 * m2;

}

function kerrPolyStep( s, dtau, cU1, cU2, cU3, cMu1, cMu3 ) {

	const f = v => [ v[ 1 ], ( ( cU3 * v[ 0 ] + cU2 ) * v[ 0 ] + cU1 ) * v[ 0 ], v[ 3 ], ( cMu1 + cMu3 * v[ 2 ] * v[ 2 ] ) * v[ 2 ] ];
	const k1 = f( s );
	const s2 = s.map( ( v, i ) => v + 0.5 * dtau * k1[ i ] );
	const k2 = f( s2 );
	const s3 = s.map( ( v, i ) => v + 0.5 * dtau * k2[ i ] );
	const k3 = f( s3 );
	const s4 = s.map( ( v, i ) => v + dtau * k3[ i ] );
	const k4 = f( s4 );
	return s.map( ( v, i ) => v + ( dtau / 6 ) * ( k1[ i ] + 2 * k2[ i ] + 2 * k3[ i ] + k4[ i ] ) );

}

function initKerrRay( camPos, rayDir, a ) {

	const [ cx, cy, cz ] = camPos;
	const [ dx, dy, dz ] = rayDir;
	const r0 = Math.hypot( cx, cy, cz );
	const u0 = 1 / r0;
	const mu0 = Math.max( - 0.999998, Math.min( 0.999998, cy / r0 ) );
	const s0 = Math.max( Math.sqrt( Math.max( 0, 1 - mu0 * mu0 ) ), 1e-4 );
	const phi0 = ( cx * cx + cz * cz ) > 1e-12 ? Math.atan2( cx, cz ) : 0;
	const cp0 = Math.cos( phi0 ), sp0 = Math.sin( phi0 );

	const er = [ s0 * sp0, mu0, s0 * cp0 ];
	const eth = [ mu0 * sp0, - s0, mu0 * cp0 ];
	const ephi = [ cp0, 0, - sp0 ];

	const nr = dx * er[ 0 ] + dy * er[ 1 ] + dz * er[ 2 ];
	const nth = dx * eth[ 0 ] + dy * eth[ 1 ] + dz * eth[ 2 ];
	const nphi = dx * ephi[ 0 ] + dy * ephi[ 1 ] + dz * ephi[ 2 ];

	const a2 = a * a;
	const sigma0 = r0 * r0 + a2 * mu0 * mu0;
	const delta0 = Math.max( 1e-4, r0 * r0 - 2 * r0 + a2 );
	const A0 = ( r0 * r0 + a2 ) ** 2 - a2 * delta0 * s0 * s0;
	const alpha0 = Math.sqrt( sigma0 * delta0 / A0 );
	const omega0 = 2 * a * r0 / A0;
	const sqrtRatio = Math.sqrt( A0 / sigma0 );
	const sqrtGph = sqrtRatio * s0;

	const E0 = Math.max( 1e-4, alpha0 - omega0 * sqrtGph * nphi );
	const invE = 1 / E0;
	const Lz = - sqrtGph * nphi * invE;
	const lzOverS = - sqrtRatio * nphi * invE;
	const pth0 = - Math.sqrt( sigma0 ) * nth * invE;
	const Q_C = pth0 * pth0 + mu0 * mu0 * ( lzOverS * lzOverS - a2 );
	const K = Q_C + ( Lz - a ) ** 2;
	const vu0 = - ( Math.sqrt( sigma0 * delta0 ) * u0 * u0 ) * nr * invE;
	const vmu0 = s0 * pth0;
	return { u: u0, vu: vu0, mu: mu0, vmu: vmu0, phi: phi0, Lz, Q_C, K, r0 };

}

function kerrIsco( a ) {

	const a2 = a * a;
	const z1 = 1 + Math.cbrt( Math.max( 1e-6, 1 - a2 ) ) * ( Math.cbrt( 1 + a ) + Math.cbrt( Math.max( 1e-6, 1 - a ) ) );
	const z2 = Math.sqrt( 3 * a2 + z1 * z1 );
	return 3 + z2 - Math.sqrt( Math.max( 0, ( 3 - z1 ) * ( 3 + z1 + 2 * z2 ) ) );

}

function smoothstep( e0, e1, x ) {

	const t = Math.max( 0, Math.min( 1, ( x - e0 ) / ( e1 - e0 ) ) );
	return t * t * ( 3 - 2 * t );

}

function discScaleHeight( r, rIsco, rPlus ) {

	const flare = smoothstep( rPlus, 1.35 * rIsco, r );
	return ( 0.020 * r + 0.018 ) * flare + 0.016;

}

function traceKerrGeodesic( camPos, rayDir, a, maxSteps = 72, useSlabStep = false ) {

	const a2 = a * a;
	const rPlus = 1 + Math.sqrt( Math.max( 0, 1 - a2 ) );
	const uPlus = 1 / rPlus;
	const rIsco = kerrIsco( a );
	const rOut = 22.0;
	const init = initKerrRay( camPos, rayDir, a );
	const { Lz, Q_C, K } = init;
	const c2 = a2 - a * Lz;
	const cU1 = 2 * c2 - K;
	const cU2 = 3 * K;
	const cU3 = 2 * ( c2 * c2 - a2 * K );
	const cMu1 = - ( Q_C + Lz * Lz - a2 );
	const cMu3 = - 2 * a2;

	let st = [ init.u, init.vu, init.mu, init.vmu ];
	let phi = init.phi;
	const errR0 = Math.abs( st[ 1 ] * st[ 1 ] - uPotential( st[ 0 ], c2, K, a ) );
	const errMu0 = Math.abs( st[ 3 ] * st[ 3 ] - polarPotential( st[ 2 ], Q_C, Lz, a ) );
	const invSqrtK = 1 / Math.max( Math.sqrt( Math.max( K, 1 ) ), 1 );
	const dtauOuter = Math.min( 0.075, 0.19 * invSqrtK );
	const dtauInner = Math.min( 0.062, 0.175 * invSqrtK );
	const uEscape = 1 / Math.max( init.r0 * 1.05, rOut + 4.5 );

	let captured = false;
	let crossings = 0;
	let stepsUsed = 0;
	let nearSteps = 0;
	let minR = init.r0;
	let maxUErr = errR0;
	let maxMuErr = errMu0;

	for ( let step = 0; step < maxSteps; step ++ ) {

		stepsUsed = step + 1;
		const u = st[ 0 ];
		if ( u >= uPlus * 0.98 ) {

			captured = true;
			break;

		}

		if ( u <= 0 || ( u < uEscape && st[ 1 ] < 0 ) ) break;

		const r = 1 / Math.max( u, 1e-6 );
		const mu = st[ 2 ];
		const yCurr = r * mu;
		const H = discScaleHeight( r, rIsco, rPlus );
		let dtau = r > rOut + 2 ? dtauOuter : dtauInner;
		if ( useSlabStep && r <= rOut + 2 && Math.abs( yCurr ) < 2.8 * H ) {

			const dydtau = Math.abs( r * st[ 3 ] - mu * st[ 1 ] * r * r );
			const vertStep = 0.65 * H / Math.max( dydtau, 1e-4 );
			const horizStep = Math.max( 0.32 * u, 0.125 ) * u;
			dtau = Math.min( dtau, Math.max( 8e-5, Math.min( vertStep, horizStep ) ) );

		}

		const nextSt = kerrPolyStep( st, dtau, cU1, cU2, cU3, cMu1, cMu3 );
		const uNext = nextSt[ 0 ];
		const muNext = Math.max( - 1, Math.min( 1, nextSt[ 2 ] ) );
		if ( uNext <= 0 ) break;

		const uMid = 0.5 * ( u + uNext );
		const rMid = 1 / Math.max( uMid, 1e-6 );
		const muMid = 0.5 * ( mu + muNext );
		const deltaMid = Math.max( 1e-3, rMid * rMid - 2 * rMid + a2 );
		const s2Mid = Math.max( 1 - muMid * muMid, 1e-3 );
		let dphiStep = - dtau * ( a * ( 2 * rMid - a * Lz ) / deltaMid + Lz / s2Mid );
		if ( s2Mid < 0.02 ) dphiStep = Math.max( - 1.5, Math.min( 1.5, dphiStep ) );
		phi += dphiStep;

		if ( rMid < 5.5 && rMid > rPlus * 1.15 ) nearSteps ++;
		const crossed = ( mu > 1e-5 && muNext <= 0 ) || ( mu < - 1e-5 && muNext >= 0 );
		if ( crossed && rMid > rPlus * 1.02 && rMid < rOut * 1.15 ) crossings ++;
		st = [ uNext, nextSt[ 1 ], muNext, nextSt[ 3 ] ];
		const rNext = 1 / Math.max( uNext, 1e-6 );
		if ( rNext < minR ) minR = rNext;
		maxUErr = Math.max( maxUErr, Math.abs( st[ 1 ] * st[ 1 ] - uPotential( st[ 0 ], c2, K, a ) ) );
		maxMuErr = Math.max( maxMuErr, Math.abs( st[ 3 ] * st[ 3 ] - polarPotential( st[ 2 ], Q_C, Lz, a ) ) );

	}

	if ( st[ 0 ] >= uPlus * 0.96 || ( st[ 0 ] > 0.24 && st[ 1 ] >= 0 ) ) captured = true;
	const needAA = ( crossings >= 3 ) || ( captured && ( crossings >= 2 || nearSteps >= 12 ) ) || ( ! captured && crossings === 2 && nearSteps >= 14 );
	return { captured, crossings, stepsUsed, nearSteps, needAA, minR, errR0, errMu0, maxUErr, maxMuErr, K, Lz, r: 1 / Math.max( st[ 0 ], 1e-6 ), mu: st[ 2 ], phi };

}

function norm3( x, y, z ) {

	const l = Math.hypot( x, y, z );
	return [ x / l, y / l, z / l ];

}

function cameraRayAt( rObs, elevRad, tanX, tanY ) {

	const ce = Math.cos( elevRad ), se = Math.sin( elevRad );
	const camPos = [ 0, rObs * se, rObs * ce ];
	const forward = [ 0, - se, - ce ];
	const right = [ 1, 0, 0 ];
	const up = [ 0, ce, - se ];
	const rayDir = norm3(
		forward[ 0 ] + tanX * right[ 0 ] + tanY * up[ 0 ],
		forward[ 1 ] + tanX * right[ 1 ] + tanY * up[ 1 ],
		forward[ 2 ] + tanX * right[ 2 ] + tanY * up[ 2 ]
	);
	return { camPos, rayDir };

}

describe( 'Kerr geodesic ray-marcher and relativistic radiative transfer', () => {

	it( 'satisfies radial and polar Carter-Mino invariants across spins, distances and signed inclinations', () => {

		for ( const a of [ 0, 0.5, 0.9 ] ) {

			for ( const rObs of [ 6, 15, 30, 100 ] ) {

				for ( const elevDeg of [ - 30, 0, 12, 60 ] ) {

					const { camPos, rayDir } = cameraRayAt( rObs, elevDeg * Math.PI / 180, - 0.14, 0.08 );
					const res = traceKerrGeodesic( camPos, rayDir, a );
					assert( res.errR0 < 1e-11, `a=${ a } r=${ rObs } el=${ elevDeg }: errR0=${ res.errR0 }` );
					assert( res.errMu0 < 1e-11, `a=${ a } r=${ rObs } el=${ elevDeg }: errMu0=${ res.errMu0 }` );
					assert( res.maxMuErr / Math.max( 1, res.K ) < 1e-4, `a=${ a } r=${ rObs } el=${ elevDeg }: relMuErr=${ res.maxMuErr / Math.max( 1, res.K ) }` );

				}

			}

		}

	} );

	it( 'reproduces b_crit = 3*sqrt(3) M at a = 0 across observer distances and inclinations', () => {

		const bCritExact = 3 * Math.sqrt( 3 ); // 5.196152422706632

		for ( const rObs of [ 6, 30, 100, 1000 ] ) {

			for ( const elevDeg of [ 0, 15, 45 ] ) {

				let lo = 0.0;
				let hi = rObs <= 8 ? 2.5 : 15 / rObs;
				for ( let iter = 0; iter < 36; iter ++ ) {

					const mid = 0.5 * ( lo + hi );
					const { camPos, rayDir } = cameraRayAt( rObs, elevDeg * Math.PI / 180, - mid, 0 );
					if ( traceKerrGeodesic( camPos, rayDir, 0 ).captured ) lo = mid;
					else hi = mid;

				}

				const tanPsi = 0.5 * ( lo + hi );
				const sinPsi = tanPsi / Math.sqrt( 1 + tanPsi * tanPsi );
				const bCritMeasured = rObs * sinPsi / Math.sqrt( 1 - 2 / rObs );
				const relErr = Math.abs( bCritMeasured - bCritExact ) / bCritExact;
				assert(
					relErr < 1e-3,
					`a=0 rObs=${ rObs } elev=${ elevDeg }deg: measured b_crit=${ bCritMeasured.toFixed( 5 ) } M vs exact ${ bCritExact.toFixed( 5 ) } M (err=${ ( relErr * 100 ).toFixed( 3 ) }%)`
				);

			}

		}

	} );

	it( 'produces the asymmetric Bardeen Kerr D-shape shadow at a = 0.9 (flattened left prograde limb)', () => {

		const a = 0.9;
		const rObs = 200;
		const rPhPro = 2 * ( 1 + Math.cos( ( 2 / 3 ) * Math.acos( - a ) ) );
		const rPhRet = 2 * ( 1 + Math.cos( ( 2 / 3 ) * Math.acos( a ) ) );
		const bProExact = - ( rPhPro * rPhPro * ( rPhPro - 3 ) + a * a * ( rPhPro + 1 ) ) / ( a * ( rPhPro - 1 ) );
		const bRetExact = - ( rPhRet * rPhRet * ( rPhRet - 3 ) + a * a * ( rPhRet + 1 ) ) / ( a * ( rPhRet - 1 ) );

		function findShadowEdge( signX ) {

			let lo = 0, hi = 10 / rObs;
			for ( let iter = 0; iter < 34; iter ++ ) {

				const mid = 0.5 * ( lo + hi );
				const { camPos, rayDir } = cameraRayAt( rObs, 0, signX * mid, 0 );
				if ( traceKerrGeodesic( camPos, rayDir, a ).captured ) lo = mid;
				else hi = mid;

			}

			const tanPsi = 0.5 * ( lo + hi );
			const { camPos, rayDir } = cameraRayAt( rObs, 0, signX * tanPsi, 0 );
			return initKerrRay( camPos, rayDir, a ).Lz;

		}

		const bLeft = findShadowEdge( - 1 );
		const bRight = findShadowEdge( + 1 );
		assert( Math.abs( bLeft - bProExact ) / bProExact < 0.01, `prograde edge ${ bLeft.toFixed( 3 ) } vs exact ${ bProExact.toFixed( 3 ) }` );
		assert( Math.abs( bRight - bRetExact ) / Math.abs( bRetExact ) < 0.01, `retrograde edge ${ bRight.toFixed( 3 ) } vs exact ${ bRetExact.toFixed( 3 ) }` );
		assert( Math.abs( bLeft ) < Math.abs( bRight ) * 0.5, 'prograde left edge must be dramatically flattened relative to retrograde right edge' );

	} );

	it( 'passes smoothly over the polar axis (Lz ~ 0) with zero singularity or seam discontinuity', () => {

		const a = 0.9, rObs = 30;
		const samples = [];
		for ( const tanX of [ - 0.002, - 0.0005, 0, 0.0005, 0.002 ] ) {

			const { camPos, rayDir } = cameraRayAt( rObs, 30 * Math.PI / 180, tanX, 0.25 );
			const res = traceKerrGeodesic( camPos, rayDir, a );
			assert( Number.isFinite( res.minR ) && Number.isFinite( res.mu ) && res.maxMuErr < 1e-2, `polar transit tanX=${ tanX } unstable` );
			samples.push( res.minR );

		}

		// Adjacent rays across the polar meridian must vary smoothly without a seam jump.
		for ( let i = 1; i < samples.length; i ++ ) {

			assert( Math.abs( samples[ i ] - samples[ i - 1 ] ) < 0.05, `polar seam discontinuity: ${ samples }` );

		}

	} );

	it( 'handles signed inclination smoothly (no abs(tilt)) and produces natural multi-order photon rings', () => {

		const a = 0.9, rObs = 30;
		const pos = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 15 * Math.PI / 180, - 0.1, 0.19 ) ), a );
		const neg = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, - 15 * Math.PI / 180, - 0.1, - 0.19 ) ), a );
		const sameSide = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, - 15 * Math.PI / 180, - 0.1, 0.19 ) ), a );
		assert( Math.abs( pos.minR - neg.minR ) < 1e-6, 'signed +15/-15 mirror symmetry must hold' );
		assert( Math.abs( pos.mu + neg.mu ) < 1e-5, 'mirrored inclinations must have negated final mu' );
		assert( Math.abs( pos.minR - sameSide.minR ) > 0.05 || pos.crossings !== sameSide.crossings, 'negative inclination must not fold back to positive via abs(tilt)' );

		const top = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 0, - 0.05, 0.22 ) ), a );
		const bot = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 0, - 0.05, - 0.22 ) ), a );
		assert( Math.abs( top.minR - bot.minR ) < 1e-6 && top.crossings === bot.crossings, '0 deg edge-on must be vertically symmetric' );

		// Multi-order equatorial crossings (n=0, n=1, n>=2) emerge naturally just outside the critical curve.
		let lo = 0.05, hi = 0.25;
		for ( let iter = 0; iter < 32; iter ++ ) {

			const mid = 0.5 * ( lo + hi );
			const { camPos, rayDir } = cameraRayAt( rObs, 12 * Math.PI / 180, 0, mid );
			if ( traceKerrGeodesic( camPos, rayDir, a ).captured ) lo = mid;
			else hi = mid;

		}

		const critical = hi;
		const n1 = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 12 * Math.PI / 180, 0, critical + 0.002 ) ), a, 72, true );
		const n2 = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 12 * Math.PI / 180, 0, critical + 0.0001 ) ), a, 72, true );
		assert( ! n1.captured && n1.crossings >= 2, `expected n=1 crossing (>= 2), got ${ n1.crossings }` );
		assert( ! n2.captured && n2.crossings >= 3, `expected n>=2 photon-ring crossing (>= 3), got ${ n2.crossings }` );

		// Edge-on horizontal rays through the front disc must reach the horizon cleanly inside 72 steps
		// (no right-shadow step-exhaustion notch) and exact mu=0 must not trigger spurious crossings.
		for ( const tanX of [ - 0.05, 0.0, 0.08, 0.16, 0.20 ] ) {

			const edge = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 0, tanX, 0 ) ), a, 72, true );
			assert( edge.captured, `edge-on shadow ray tanX=${ tanX } must be captured (r=${ edge.r.toFixed( 2 ) }, steps=${ edge.stepsUsed })` );
			assert( edge.stepsUsed < 50, `edge-on shadow ray tanX=${ tanX } took too many steps: ${ edge.stepsUsed }` );
			assert.equal( edge.crossings, 0, `exact equatorial ray tanX=${ tanX } must not log false crossings` );

		}

		// Verify adaptive AA triggers only on a small critical-rim fraction (< 8%) across a 16x9 arrival grid.
		let aaCount = 0, totalRays = 0, stepSum = 0;
		for ( let j = 0; j < 27; j ++ ) {

			const tanY = ( ( j + 0.5 ) / 27 * 2 - 1 ) * 0.37;
			for ( let i = 0; i < 48; i ++ ) {

				const tanX = ( ( i + 0.5 ) / 48 * 2 - 1 ) * 0.66;
				const tr = traceKerrGeodesic( ...Object.values( cameraRayAt( rObs, 12 * Math.PI / 180, tanX, tanY ) ), a, 72, true );
				totalRays ++;
				stepSum += tr.stepsUsed;
				if ( tr.needAA ) aaCount ++;

			}

		}

		const aaFrac = aaCount / totalRays;
		const avgSteps = stepSum / totalRays;
		assert( aaFrac > 0.005 && aaFrac < 0.08, `AA fraction should be narrow critical rim (0.5%-8%), got ${ ( aaFrac * 100 ).toFixed( 2 ) }%` );
		assert( avgSteps < 28, `average step count across arrival frame should be low (< 28), got ${ avgSteps.toFixed( 1 ) }` );

	} );

	it( 'frames black-hole arrival at ~12 degrees above the disc plane with an intentional 12-15 degree roll', () => {

		class Vec3 {

			constructor( x = 0, y = 0, z = 0 ) { this.x = x; this.y = y; this.z = z; }
			set( x, y, z ) { this.x = x; this.y = y; this.z = z; return this; }
			clone() { return new Vec3( this.x, this.y, this.z ); }
			negate() { this.x = - this.x; this.y = - this.y; this.z = - this.z; return this; }
			lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
			normalize() { const l = Math.sqrt( this.lengthSq() ) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
			multiplyScalar( s ) { this.x *= s; this.y *= s; this.z *= s; return this; }
			addScaledVector( v, s ) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
			dot( v ) { return this.x * v.x + this.y * v.y + this.z * v.z; }
			crossVectors( a, b ) {

				return this.set( a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x );

			}

		}

		const fakeThree = { Vector3: Vec3, MathUtils: { degToRad: d => d * Math.PI / 180 } };
		const code = extractFunction( script, 'nucleusArrivalFrame' ) + '\n(nucleusArrivalFrame)';
		const frameFn = vm.runInContext( code, vm.createContext( { THREE: fakeThree, Math } ) );

		for ( const from of [ new Vec3( 0.09, 0.64, 0.77 ), new Vec3( - 0.5, - 0.8, 0.3 ), new Vec3( 0, 1, 0 ) ] ) {

			const { goalDir, goalUp } = frameFn( from );
			const elevDeg = Math.asin( goalDir.y ) * 180 / Math.PI;
			assert( Math.abs( elevDeg - 12 ) < 0.5, `expected ~12 deg elevation, got ${ elevDeg.toFixed( 2 ) }` );
			// Roll angle between camera up and level up (disc normal projected onto screen plane).
			const forward = goalDir.clone().negate();
			const discNormal = new Vec3( 0, 1, 0 );
			const levelRight = new Vec3().crossVectors( forward, discNormal ).normalize();
			const levelUp = new Vec3().crossVectors( levelRight, forward ).normalize();
			const rollDeg = Math.atan2( goalUp.dot( levelRight ), goalUp.dot( levelUp ) ) * 180 / Math.PI;
			assert( rollDeg >= 12 && rollDeg <= 15, `expected 12-15 deg roll, got ${ rollDeg.toFixed( 2 ) }` );

		}

	} );

	it( 'wires Kerr spin, blackbody LUT, 3D volumetric noise and removes veil/strands/abs(tilt) in live HTML', () => {

		const spinMatch = script.match( /const\s+KERR_SPIN\s*=\s*([0-9.]+)/ );
		assert( spinMatch, 'KERR_SPIN constant must exist' );
		const spin = Number( spinMatch[ 1 ] );
		assert( spin >= 0.85 && spin <= 0.96, `KERR_SPIN=${ spin } should be about 0.9` );

		const lensStart = script.indexOf( 'const nucleusLens = wgslFn(' );
		const lensEnd = script.indexOf( 'const nucleusBend = wgslFn(', lensStart );
		assert( lensStart > 0 && lensEnd > lensStart, 'nucleusLens WGSL block must exist' );
		const wgsl = script.slice( lensStart, lensEnd );
		assert( ! wgsl.includes( 'abs(tilt)' ), 'signed inclination must not use abs(tilt)' );
		assert( ! wgsl.includes( 'veil' ), 'fake shadow veil must be removed' );
		assert( ! wgsl.includes( 'strands' ), '1D strands grooves must be removed' );
		assert( ! wgsl.includes( '5.88' ), 'hardcoded 5.88 exposure boost must be removed' );
		assert( ! wgsl.includes( '-0.115' ), 'hardcoded shader roll must be removed' );
		assert( wgsl.includes( 'pow(g, 3.5)' ), 'exact filmic g^3.5 weighting must be present' );
		assert( wgsl.includes( 'pageThorneTemp' ) && wgsl.includes( 'frequencyShift' ), 'Page-Thorne and exact g must be present' );

		const halfToFloat = h => {

			const s = ( h >> 15 ) & 1, e = ( h >> 10 ) & 31, f = h & 1023;
			if ( e === 0 ) return ( s ? - 1 : 1 ) * 2 ** - 14 * ( f / 1024 );
			return ( s ? - 1 : 1 ) * 2 ** ( e - 15 ) * ( 1 + f / 1024 );

		};

		const floatToHalf = v => {

			const buf = new ArrayBuffer( 4 );
			const f32 = new Float32Array( buf ), u32 = new Uint32Array( buf );
			f32[ 0 ] = v;
			const x = u32[ 0 ];
			const s = ( x >>> 16 ) & 0x8000;
			const e = ( ( x >>> 23 ) & 0xff ) - 127 + 15;
			const m = ( x >>> 13 ) & 0x3ff;
			if ( e <= 0 ) return s;
			if ( e >= 31 ) return s | 0x7c00;
			return s | ( e << 10 ) | m;

		};

		const fakeThree = {
			DataUtils: { toHalfFloat: floatToHalf },
			DataTexture: class { constructor( data, w, h ) { this.data = data; this.width = w; this.height = h; } },
			Data3DTexture: class { constructor( data, w, h, d ) { this.data = data; this.width = w; this.height = h; this.depth = d; } },
			RGBAFormat: 1, HalfFloatType: 2, LinearFilter: 3, ClampToEdgeWrapping: 4, RepeatWrapping: 5
		};

		const code = [
			extractFunction( script, 'createBlackbodyLUT' ),
			extractFunction( script, 'createDiscNoise3D' ),
			'({ bb: createBlackbodyLUT(), vol: createDiscNoise3D() })'
		].join( '\n' );
		const { bb, vol } = vm.runInContext( code, vm.createContext( { THREE: fakeThree, Math, Uint16Array, Uint8Array, Float32Array } ) );

		assert.equal( bb.width, 256 );
		const rgbAt = i => [ halfToFloat( bb.data[ i * 4 ] ), halfToFloat( bb.data[ i * 4 + 1 ] ), halfToFloat( bb.data[ i * 4 + 2 ] ) ];
		const cool = rgbAt( 0 );
		const mid = rgbAt( Math.round( 255 * Math.log( 6500 / 800 ) / Math.log( 30000 / 800 ) ) );
		const hot = rgbAt( 255 );
		assert( cool[ 0 ] > cool[ 1 ] * 10 && cool[ 2 ] < 0.05, `800 K should be deep red: ${ cool }` );
		assert( Math.abs( mid[ 0 ] - 1 ) < 0.12 && Math.abs( mid[ 1 ] - 1 ) < 0.12 && Math.abs( mid[ 2 ] - 1 ) < 0.15, `6500 K should be near white: ${ mid }` );
		assert( hot[ 2 ] > hot[ 1 ] && hot[ 1 ] > hot[ 0 ] && hot[ 0 ] > 0.45, `30000 K should be restrained pale ice-blue: ${ hot }` );
		for ( const idx of [ 0, 64, 128, 192, 255 ] ) {

			const [ r, g, b ] = rgbAt( idx );
			const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
			assert( Math.abs( lum - 1 ) < 0.02, `LUT texel ${ idx } should have unit luminance, got ${ lum }` );

		}

		assert.equal( vol.width, 64 );
		assert.equal( vol.data.length, 64 * 64 * 64 * 4 );
		for ( let c = 0; c < 4; c ++ ) {

			let min = 255, max = 0;
			for ( let i = c; i < vol.data.length; i += 4 ) {

				if ( vol.data[ i ] < min ) min = vol.data[ i ];
				if ( vol.data[ i ] > max ) max = vol.data[ i ];

			}

			assert( max - min > 180, `3D noise channel ${ c } should span wide contrast [${ min }, ${ max }]` );

		}

	} );

} );
