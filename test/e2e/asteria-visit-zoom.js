// Pure maths and framing verification for black-hole and star-system visits.
// Reads the live functions directly from examples/webgpu_lights_galaxy.html.
// Run with: node --test test/e2e/asteria-visit-zoom.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const htmlPath = fileURLToPath( new URL( '../../examples/webgpu_lights_galaxy.html', import.meta.url ) );
const html = readFileSync( htmlPath, 'utf8' );
const scriptMatch = html.match( /<script type="module">([\s\S]*?)<\/script>/ );
assert( scriptMatch, 'module script block must exist in webgpu_lights_galaxy.html' );
const script = scriptMatch[ 1 ];

// Extract a top-level function declaration by name from the module script using
// brace matching so tests always exercise the exact implementation in the HTML.
function extractFunction( source, name ) {

	const re = new RegExp( `function\\s+${ name }\\s*\\(` );
	const match = re.exec( source );
	assert( match, `Could not locate function ${ name } in webgpu_lights_galaxy.html` );
	let i = source.indexOf( '{', match.index );
	assert( i >= 0, `Could not locate body of ${ name }` );
	let depth = 0;
	for ( ; i < source.length; i ++ ) {

		const ch = source[ i ];
		if ( ch === '{' ) depth ++;
		else if ( ch === '}' ) {

			depth --;
			if ( depth === 0 ) return source.slice( match.index, i + 1 );

		}

	}

	throw new Error( `Unbalanced braces in function ${ name }` );

}

function loadBlackHoleMath( state ) {

	const code = [
		'const solarHorizonKm = 2.953250076;',
		'const criticalImpact = 1.5 * Math.sqrt( 3 );',
		'const kmPerLightYear = 9460730472580.8;',
		'const turn = 2 * Math.PI;',
		extractFunction( script, 'horizonRadius' ),
		extractFunction( script, 'horizonPixels' ),
		extractFunction( script, 'horizonDistance' ),
		extractFunction( script, 'nucleusMinDistance' ),
		extractFunction( script, 'coreHalfHeight' ),
		extractFunction( script, 'coreDistance' ),
		extractFunction( script, 'binaryFor' ),
		'({ horizonRadius, horizonPixels, horizonDistance, nucleusMinDistance, coreHalfHeight, coreDistance, binaryFor, criticalImpact, solarHorizonKm, kmPerLightYear })'
	].join( '\n' );

	const context = vm.createContext( {
		Math,
		...state
	} );
	return vm.runInContext( code, context );

}

function smoothstep( edge0, edge1, x ) {

	const t = Math.max( 0, Math.min( 1, ( x - edge0 ) / ( edge1 - edge0 ) ) );
	return t * t * ( 3 - 2 * t );

}

// CPU mirror of nucleusTrace / nucleusDisc (without procedural noise) to measure
// the exact vertical radius of the shadow, photon ring and bright inner disc in
// shader R_s units across observer tilts.
function traceSingleProfile( b, dirY, tilt ) {

	const s = Math.sin( tilt );
	const c = Math.cos( tilt );
	const crossing = Math.atan2( s, - c * dirY );
	const pi = Math.PI;
	const h = 0.105;
	let prev = - Math.sin( h ) / b;
	let u = 0;
	let angle = 0;
	let captured = true;
	let hitFront = 0, hitBack = 0;
	for ( let i = 0; i < 68; i ++ ) {

		const nextU = 2 * u - prev + ( h * h ) * u * ( 1.5 * u - 1 );
		if ( crossing >= angle && crossing < angle + h ) hitFront = u + ( nextU - u ) * ( crossing - angle ) / h;
		if ( crossing + pi >= angle && crossing + pi < angle + h ) hitBack = u + ( nextU - u ) * ( crossing + pi - angle ) / h;
		if ( nextU <= 0 ) {

			captured = false;
			break;

		}

		if ( nextU >= 1 ) break;
		prev = u;
		u = nextU;
		angle += h;

	}

	function discRadiance( uHit ) {

		if ( uHit <= 0.042 || uHit > 0.4 ) return { light: 0, alpha: 0 };
		const r = 1 / uHit;
		const edge = smoothstep( 2.65, 3.26, r ) * ( 1 - smoothstep( 9, 23, r ) );
		const heat = 3 * uHit;
		// Mean strands (~0.86) * mean turbulence term (~1.2), Doppler neutral on vertical axis.
		const light = 2.8 * heat * heat * heat * 0.86 * 1.2 * edge;
		return { light, alpha: edge * Math.min( 0.96, heat * 2.4 ) };

	}

	const front = discRadiance( hitFront );
	const back = discRadiance( hitBack );
	const taper = 1 - smoothstep( 9, 25, b );
	const light = ( ( back.light * 0.68 ) * ( 1 - front.alpha ) + front.light ) * taper;
	return { captured, hitFront, hitBack, light };

}

const SURVEY_FOV_DEG = 41;
const FOCAL_Y = 1 / Math.tan( SURVEY_FOV_DEG * Math.PI / 360 ); // projectionMatrix.elements[ 5 ]

function makeDefaultEnv( { currentGalaxy = 0, diameterMap = { 0: 100 }, mass = 4e6, aspect = 16 / 9, nearbyBinary = - 1, regionId = 0 } = {} ) {

	const diameterOf = id => diameterMap[ id ] ?? 100;
	const scaleFactor = { value: 216 / diameterOf( currentGalaxy ) };
	const atlasHash = x => {

		x = Math.imul( x ^ ( x >>> 16 ), 0x7feb352d );
		x = Math.imul( x ^ ( x >>> 15 ), 0x846ca68b );
		return ( x ^ ( x >>> 16 ) ) >>> 0;

	};

	const regionSalt = atlasHash( regionId );
	const localHash = id => ! regionId && id === 0 ? 0 : atlasHash( id ^ regionSalt );
	// The page identifies galaxies by grid address; in this test ids are
	// indices in the current cell, and the Milky Way is index 0 of cell 0.
	const galaxyCell = () => regionId;
	const galaxyIndex = id => id;
	const isMilkyWay = id => ! regionId && id === 0;
	const galaxySeed = id => isMilkyWay( id ) ? 0 : atlasHash( id ^ regionSalt );
	const surveyHash = atlasHash;

	const camera = {
		aspect,
		projectionMatrix: { elements: [ FOCAL_Y / aspect, 0, 0, 0, 0, FOCAL_Y ] }
	};

	return {
		currentGalaxy,
		currentStats: { mass },
		scaleFactor,
		diameterOf,
		camera,
		nearbyBinary,
		regionId,
		localHash,
		isMilkyWay,
		galaxySeed,
		surveyHash,
		galaxyCell,
		galaxyIndex,
		homeDestinations: {}
	};

}

describe( 'Black hole Synge framing and exact inverse', () => {

	it( 'horizonDistance is the exact inverse of horizonPixels across all scales and FOVs', () => {

		const env = makeDefaultEnv();
		const bh = loadBlackHoleMath( env );
		const rs = bh.horizonRadius( 0, 4e6 );
		const height = 1080;

		for ( const fov of [ 30, 41, 55, 70 ] ) {

			const fy = 1 / Math.tan( fov * Math.PI / 360 );
			const focalPx = ( height / 2 ) * fy;
			for ( const halfHeight of [ 3.5, 4.5, 5.25, 7.5, 12, 30 ] ) {

				const d = bh.horizonDistance( rs, fy, halfHeight );
				assert( d > 1.5 * rs, 'distance must stay outside photon sphere' );
				const radiusPx = bh.horizonPixels( focalPx, rs, d );
				const screenHalfHeightInRs = ( height / 2 ) / radiusPx;
				assert(
					Math.abs( screenHalfHeightInRs - halfHeight ) < 1e-11,
					`fov=${ fov } halfHeight=${ halfHeight }: got ${ screenHalfHeightInRs }`
				);

			}

		}

	} );

	it( 'frames a single black hole so its shadow fills two thirds of the screen height and the inner disc most of it', () => {

		const height = 1080;
		const env = makeDefaultEnv( { aspect: 16 / 9 } );
		const bh = loadBlackHoleMath( env );
		const rs = bh.horizonRadius( 0, 4e6 );
		const d = bh.coreDistance( 0, 4e6 );
		const dInRs = d / rs;
		const focalPx = ( height / 2 ) * FOCAL_Y;
		const radiusPx = bh.horizonPixels( focalPx, rs, d );

		// Shadow + photon ring (b_crit = 2.598 R_s) fill two thirds of the screen
		// height; the shader's inner-disc peak radius (3.3 R_s) reaches ~84%.
		const shadowHeightFrac = ( 2 * bh.criticalImpact * radiusPx ) / height;
		const innerPeakHeightFrac = ( 2 * 3.3 * radiusPx ) / height;
		assert( Math.abs( shadowHeightFrac - 0.66 ) < 1e-11, `shadow height fraction ${ shadowHeightFrac }` );
		assert( innerPeakHeightFrac > 0.8 && innerPeakHeightFrac < 0.9, `inner disc peak fraction ${ innerPeakHeightFrac }` );

		// Measure the actual vertical span of shadow + photon ring + bright inner disc
		// (>= 50% of inner-disc peak radiance) from the shader's own geodesic loop.
		const peakLight = traceSingleProfile( 3.92, 0, Math.PI / 2 ).light;
		for ( const [ label, tilt ] of [ [ 'edge-on', 0.03 ], [ '15 deg', 0.26 ], [ 'survey 40 deg', 0.69 ] ] ) {

			let topB = bh.criticalImpact;
			let botB = bh.criticalImpact;
			for ( let b = 2.6; b <= 9; b += 0.02 ) {

				if ( traceSingleProfile( b, 1, tilt ).light >= peakLight * 0.5 ) topB = b;
				if ( traceSingleProfile( b, - 1, tilt ).light >= peakLight * 0.5 ) botB = b;

			}

			const innerFrac = ( ( topB + botB ) * radiusPx ) / height;
			assert(
				innerFrac >= 0.75 && innerFrac <= 1.0,
				`${ label }: shadow+inner-disc fills ${ ( innerFrac * 100 ).toFixed( 1 ) }% of screen height (top=${ topB.toFixed( 2 ) }, bot=${ botB.toFixed( 2 ) } R_s, d=${ dInRs.toFixed( 2 ) } R_s)`
			);

		}

		// Substantially closer than the old 7.5 * fy = 20.06 R_s framing.
		const oldDInRs = 7.5 * FOCAL_Y;
		assert( dInRs < oldDInRs * 0.75, `new distance ${ dInRs.toFixed( 2 ) } R_s should be well below old ${ oldDInRs.toFixed( 2 ) } R_s` );

		// A portrait viewport fits the shadow to two thirds of the screen width.
		const portraitEnv = makeDefaultEnv( { aspect: 390 / 844 } );
		const bhP = loadBlackHoleMath( portraitEnv );
		const dP = bhP.coreDistance( 0, 4e6 );
		const radiusPxP = bhP.horizonPixels( ( 844 / 2 ) * FOCAL_Y, rs, dP );
		const shadowWidthFrac = ( 2 * bhP.criticalImpact * radiusPxP ) / 390;
		assert( Math.abs( shadowWidthFrac - 0.66 ) < 1e-9, `portrait width fraction ${ shadowWidthFrac }` );

	} );

	it( 'frames binary black holes closely across viewports without clipping or clamping magnification', () => {

		// Galaxy 11502 is always a binary black hole in Asteria.
		const mass = 1.5e10;
		for ( const [ label, aspect ] of [ [ '16:9', 16 / 9 ], [ '16:10', 1100 / 690 ], [ '4:3', 4 / 3 ], [ '21:9', 21 / 9 ], [ 'portrait', 390 / 844 ] ] ) {

			const env = makeDefaultEnv( { currentGalaxy: 11502, diameterMap: { 11502: 500 }, mass, aspect } );
			const bh = loadBlackHoleMath( env );
			const bin = bh.binaryFor( 11502, mass );
			assert( bin, 'galaxy 11502 must have a binary black hole' );

			const rs = bh.horizonRadius( 11502, mass );
			const d = bh.coreDistance( 11502, mass );
			const dInRs = d / rs;
			const height = 1000;
			const width = height * aspect;
			const radiusPx = bh.horizonPixels( ( height / 2 ) * FOCAL_Y, rs, d );

			const primary = bin.primary / mass;
			const secondary = 1 - primary;
			const maxHorizReach = primary * bin.separation + 3.3 * secondary;
			const reachWidthFrac = ( 2 * maxHorizReach * radiusPx ) / width;
			assert( reachWidthFrac <= 0.80, `${ label }: binary horizontal reach ${ reachWidthFrac.toFixed( 3 ) } must stay inside viewport` );
			assert( reachWidthFrac >= 0.45, `${ label }: binary horizontal reach ${ reachWidthFrac.toFixed( 3 ) } should fill frame well` );

			// Perspective depth factor 1 - primary * dz stays above the 0.5 clamp at arrival.
			const minDepthFactor = 1 - primary * bin.separation / dInRs;
			assert( minDepthFactor > 0.5, `${ label }: binary depth factor ${ minDepthFactor.toFixed( 3 ) } > 0.5` );

			// Much closer than old binary formula on desktop viewports.
			if ( aspect >= 1.3 ) {

				const oldHalfWidth = bin.separation * primary + 5;
				const oldDInRs = oldHalfWidth * FOCAL_Y;
				assert( dInRs < oldDInRs * 0.72, `${ label }: new binary ${ dInRs.toFixed( 1 ) } R_s vs old ${ oldDInRs.toFixed( 1 ) } R_s` );

			}

		}

	} );

	it( 'allows scrolling down to 3 R_s for both single and binary black holes with finite shader inputs', () => {

		for ( const [ id, mass, diam ] of [ [ 0, 4e6, 100 ], [ 11502, 1.5e10, 500 ] ] ) {

			const env = makeDefaultEnv( { currentGalaxy: id, diameterMap: { [ id ]: diam }, mass } );
			const bh = loadBlackHoleMath( env );
			const rs = bh.horizonRadius( id, mass );
			const minD = bh.nucleusMinDistance( id, mass );
			const coreD = bh.coreDistance( id, mass );

			assert.equal( minD, 3 * rs );
			assert( minD > 1.5 * rs, 'minDistance must stay safely outside photon sphere' );
			assert( minD < coreD, 'minDistance must let the user scroll closer than arrival distance' );

			const px = bh.horizonPixels( 540 * FOCAL_Y, rs, minD );
			assert( Number.isFinite( px ) && px > 0, 'horizonPixels must remain finite at minDistance' );

		}

	} );

	it( 'does not double-convert coreDistance when travelling to a black hole in another galaxy', () => {

		// Start in galaxy 0 with an edited diameter (widthScale = 1.4 -> 140 kly),
		// travel to galaxy 11502 (500 kly) and to a dwarf spiral (25 kly).
		for ( const [ target, targetDiam, targetMass ] of [ [ 11502, 500, 1.5e10 ], [ 68254, 25, 2e5 ] ] ) {

			const diameterMap = { 0: 140, [ target ]: targetDiam };
			const envStart = makeDefaultEnv( { currentGalaxy: 0, diameterMap, mass: 4e6 } );
			const bhStart = loadBlackHoleMath( envStart );

			// Exact formula used in #destinations onchange (webgpu_lights_galaxy.html).
			const initialJourneyEnd = bhStart.coreDistance( target, targetMass ) * diameterMap[ target ] / diameterMap[ 0 ];

			// At progress === 0.38, advanceJourney switches to `target` and multiplies
			// journey.end by ratio = newScale / previousScale.
			const previousScale = envStart.scaleFactor.value;
			const newScale = 216 / diameterMap[ target ];
			const ratio = newScale / previousScale;
			const arrivedDistance = initialJourneyEnd * ratio;

			// Compare against coreDistance computed directly inside the target galaxy.
			const envTarget = makeDefaultEnv( { currentGalaxy: target, diameterMap, mass: targetMass } );
			const bhTarget = loadBlackHoleMath( envTarget );
			const expectedDistance = bhTarget.coreDistance( target, targetMass );

			assert(
				Math.abs( arrivedDistance - expectedDistance ) <= expectedDistance * 1e-12,
				`target=${ target }: arrived ${ arrivedDistance } vs expected ${ expectedDistance }`
			);

		}

	} );

} );

describe( 'Star system visit and black-hole minDistance wiring', () => {

	it( 'routes lockOn straight into enterSystem without stopping at 0.13 units', () => {

		const lockOnSrc = extractFunction( script, 'lockOn' );
		assert.match( lockOnSrc, /enterSystem\s*\(/, 'lockOn must delegate to enterSystem()' );
		assert( ! lockOnSrc.includes( '0.13' ), 'lockOn must no longer stop at 0.13 scene units' );

		const visitSrc = extractFunction( script, 'visitTarget' );
		assert.match( visitSrc, /lockOn\s*\(/, 'visitTarget keeps calling lockOn for stars' );
		assert.match( visitSrc, /travel\s*\(\s*false,\s*pick\.galaxy\s*\)/, 'galaxy travel stays unchanged' );

		const surveySrc = extractFunction( script, 'surveyAt' );
		assert.match( surveySrc, /const same =/, 'clicking an already-selected star enters its system' );
		assert.match( surveySrc, /if\s*\(\s*enter\s*\)\s*return enterSystem\s*\(/, 'cruising and repeat-clicking enter the system' );

		const enterSrc = extractFunction( script, 'enterSystem' );
		assert.match( enterSrc, /beginDolly\s*\(\s*systemDistance\s*\(\s*\),\s*direct\s*\)/, 'enterSystem dollies to systemDistance()' );

		assert.match( script, /el\(\s*'explore-system'\s*\)\.onclick\s*=\s*\(\)\s*=>\s*enterSystem\(\)/, 'Explore system button keeps working' );

	} );

	it( 'updates controls.minDistance on black-hole arrival and in updateLens', () => {

		const approachSrc = extractFunction( script, 'approachNucleus' );
		assert.match( approachSrc, /controls\.minDistance\s*=\s*nucleusMinDistance\(\)/, 'approachNucleus updates minDistance at arrival (covers immediate / reduced-motion visits)' );

		const lensSrc = extractFunction( script, 'updateLens' );
		assert.match( lensSrc, /nucleusMinDistance\s*\(/, 'updateLens uses nucleusMinDistance()' );
		assert( ! lensSrc.includes( '11 * rs' ), 'old 11 * rs clamp is removed' );

	} );

	it( 'parses the entire module script of webgpu_lights_galaxy.html with zero syntax errors', () => {

		const withoutImports = script.replace( /^\s*import[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '' );
		assert.doesNotThrow( () => new vm.Script( `async () => {\n${ withoutImports }\n}` ) );

	} );

} );
