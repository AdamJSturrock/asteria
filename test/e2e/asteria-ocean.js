import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import {
	BEER_LAMBERT_ABSORPTION, CASCADE_CUTS, CASCADE_LENGTHS, GRAVITY, OCEAN_CASCADES,
	OCEAN_GRID_SIZE, OCEAN_LOG2_SIZE, beerLambertTransmittance, bitReverse7, coxMunkAlpha,
	createOceanWaves, directionalSpread, dispersionOmega, jonswapParams, jonswapSpectrum,
	refractionDepthWeight
} from '../../examples/jsm/asteria/AsteriaOceanWaves.js';

test( 'JONSWAP spectrum, dispersion and directional spreading obey physical limits', () => {

	// Long gravity wave vs short capillary wave dispersion.
	const kLong = 0.05;
	assert( Math.abs( dispersionOmega( kLong ) - Math.sqrt( GRAVITY * kLong ) ) < 1e-4 );
	const kShort = 300;
	const gravityOnly = Math.sqrt( GRAVITY * kShort );
	assert( dispersionOmega( kShort ) > gravityOnly * 1.25, 'capillary term stiffens short waves' );

	// Higher wind and longer fetch shift the JONSWAP peak to lower frequency (longer waves).
	const calm = jonswapParams( 5, 100 );
	const gale = jonswapParams( 16, 100 );
	const longFetch = jonswapParams( 9, 800 );
	const shortFetch = jonswapParams( 9, 50 );
	assert( gale.peakOmega < calm.peakOmega );
	assert( longFetch.peakOmega < shortFetch.peakOmega );

	// Spectrum peaks near peakOmega and falls off on both sides.
	const peak = jonswapSpectrum( calm.peakOmega, 1, calm.alpha, calm.peakOmega, 3.3 );
	const low = jonswapSpectrum( calm.peakOmega * 0.5, 1, calm.alpha, calm.peakOmega, 3.3 );
	const high = jonswapSpectrum( calm.peakOmega * 2.5, 1, calm.alpha, calm.peakOmega, 3.3 );
	assert( peak > low * 10 && peak > high * 10 );
	assert.equal( jonswapSpectrum( 0, 1, calm.alpha, calm.peakOmega ), 0 );
	assert.equal( jonswapSpectrum( calm.peakOmega, 0, calm.alpha, calm.peakOmega ), 0 );

	// Pure cosine-2s directional spreading peaks along wind angle and integrates to 1 over [0, 2pi).
	const angle = 0.7;
	const steps = 1024;
	const dTheta = ( Math.PI * 2 ) / steps;
	let integral = 0;
	const atPeak = directionalSpread( angle, calm.peakOmega, angle, calm.peakOmega, 1.0, 0.25 );
	const crossWind = directionalSpread( angle + Math.PI / 2, calm.peakOmega, angle, calm.peakOmega, 1.0, 0.25 );
	for ( let i = 0; i < steps; i ++ ) {

		const v = directionalSpread( i * dTheta, calm.peakOmega, angle, calm.peakOmega, 1.0, 0.25 );
		assert( v >= 0 );
		integral += v * dTheta;

	}

	assert( atPeak > crossWind * 3 );
	assert( Math.abs( integral - 1 ) < 0.03, `directional integral ${ integral } drifted from 1` );

} );

test( '3-cascade tile lengths and wavenumber cuts partition the spectrum cleanly', () => {

	assert.equal( OCEAN_CASCADES, 3 );
	assert.equal( CASCADE_LENGTHS.length, 3 );
	assert.equal( CASCADE_CUTS.length, 2 );
	assert( CASCADE_LENGTHS[ 0 ] > CASCADE_LENGTHS[ 1 ] && CASCADE_LENGTHS[ 1 ] > CASCADE_LENGTHS[ 2 ] );
	assert( CASCADE_CUTS[ 0 ] > 0 && CASCADE_CUTS[ 1 ] > CASCADE_CUTS[ 0 ] );

	// Each cut lies safely below the coarse cascade Nyquist and above the fine cascade fundamental.
	for ( let c = 0; c < 2; c ++ ) {

		const nyquistCoarse = ( Math.PI * OCEAN_GRID_SIZE ) / CASCADE_LENGTHS[ c ];
		const fundamentalFine = ( 2 * Math.PI ) / CASCADE_LENGTHS[ c + 1 ];
		assert( CASCADE_CUTS[ c ] < nyquistCoarse * 0.85 );
		assert( CASCADE_CUTS[ c ] > fundamentalFine * 3 );

	}

} );

test( 'radix-2 128-point iFFT butterfly layout matches exact inverse DFT', () => {

	const N = OCEAN_GRID_SIZE;
	assert.equal( N, 128 );

	// Verify 7-bit reversal bijection over 0..127.
	const seen = new Set();
	for ( let i = 0; i < N; i ++ ) seen.add( bitReverse7( i ) );
	assert.equal( seen.size, N );

	// Run the exact 7-stage radix-2 iFFT butterfly from AsteriaOceanWaves.js on synthetic data.
	const inputRe = new Float64Array( N );
	const inputIm = new Float64Array( N );
	for ( let k = 0; k < N; k ++ ) {

		inputRe[ k ] = Math.sin( k * 0.37 + 0.5 ) * Math.exp( - ( ( k - 64 ) ** 2 ) / 600 );
		inputIm[ k ] = Math.cos( k * 0.21 - 0.3 ) * Math.exp( - ( ( k - 64 ) ** 2 ) / 700 );

	}

	const smRe = new Float64Array( N );
	const smIm = new Float64Array( N );
	for ( let i = 0; i < N; i ++ ) {

		const r = bitReverse7( i );
		smRe[ r ] = inputRe[ i ];
		smIm[ r ] = inputIm[ i ];

	}

	for ( let s = 0; s < OCEAN_LOG2_SIZE; s ++ ) {

		const half = 1 << s;
		const nextRe = new Float64Array( N );
		const nextIm = new Float64Array( N );
		for ( let tid = 0; tid < N / 2; tid ++ ) {

			const k = tid & ( half - 1 );
			const evenIdx = ( ( tid >> s ) << ( s + 1 ) ) + k;
			const oddIdx = evenIdx + half;
			const ang = ( Math.PI * k ) / half;
			const wr = Math.cos( ang ), wi = Math.sin( ang );
			const or = wr * smRe[ oddIdx ] - wi * smIm[ oddIdx ];
			const oi = wr * smIm[ oddIdx ] + wi * smRe[ oddIdx ];
			nextRe[ evenIdx ] = smRe[ evenIdx ] + or;
			nextIm[ evenIdx ] = smIm[ evenIdx ] + oi;
			nextRe[ oddIdx ] = smRe[ evenIdx ] - or;
			nextIm[ oddIdx ] = smIm[ evenIdx ] - oi;

		}

		smRe.set( nextRe );
		smIm.set( nextIm );

	}

	// Compare against brute-force unnormalised inverse DFT sum_k X[k] e^{+i 2pi k n / N}.
	let maxErr = 0;
	for ( let n = 0; n < N; n += 5 ) {

		let refRe = 0, refIm = 0;
		for ( let k = 0; k < N; k ++ ) {

			const ang = ( 2 * Math.PI * k * n ) / N;
			const c = Math.cos( ang ), s = Math.sin( ang );
			refRe += inputRe[ k ] * c - inputIm[ k ] * s;
			refIm += inputRe[ k ] * s + inputIm[ k ] * c;

		}

		maxErr = Math.max( maxErr, Math.hypot( smRe[ n ] - refRe, smIm[ n ] - refIm ) );

	}

	assert( maxErr < 1e-10, `radix-2 iFFT error ${ maxErr } exceeded tolerance` );

} );

test( 'Beer-Lambert absorption attenuates red first, then green, then blue', () => {

	const surface = beerLambertTransmittance( 0 );
	assert.deepEqual( surface, [ 1, 1, 1 ] );

	const shallow = beerLambertTransmittance( 2.5 );
	assert( shallow[ 0 ] < shallow[ 1 ] && shallow[ 1 ] < shallow[ 2 ] );
	assert( shallow[ 0 ] < 0.35 && shallow[ 2 ] > 0.82 );

	const mid = beerLambertTransmittance( 10 );
	assert( mid[ 0 ] < 0.02 && mid[ 1 ] > 0.2 && mid[ 2 ] > 0.5 );

	const deep = beerLambertTransmittance( 80 );
	assert( deep[ 0 ] < 1e-6 && deep[ 1 ] < 1e-3 && deep[ 2 ] < 0.02 );
	assert( BEER_LAMBERT_ABSORPTION[ 0 ] > BEER_LAMBERT_ABSORPTION[ 1 ] );
	assert( BEER_LAMBERT_ABSORPTION[ 1 ] > BEER_LAMBERT_ABSORPTION[ 2 ] );

} );

test( 'refraction depth-error rejection blocks above-water foreground rocks and depth jumps', () => {

	assert.equal( refractionDepthWeight( 25, 29, 18, 4 ), 0 );
	assert.equal( refractionDepthWeight( 25, 29, 25.01, 4 ), 0 );
	assert.equal( refractionDepthWeight( 25, 29, 29.1, 4 ), 1 );
	assert.equal( refractionDepthWeight( 25, 27, 45, 2 ), 0 );

} );

test( 'Cox-Munk + LEAN roughness increases smoothly with wind and unresolved variance', () => {

	const calmNear = coxMunkAlpha( 6, 0.03, 0, 0 );
	const calmFar = coxMunkAlpha( 6, 0.03, 0.03, 0 );
	const stormFar = coxMunkAlpha( 18, 0.03, 0.03, 0 );
	assert( calmFar > calmNear );
	assert( stormFar > calmFar );
	const orbitFloor = coxMunkAlpha( 10, 0, 0, 0, 0 );
	assert( Math.abs( orbitFloor - Math.sqrt( 0.003 + 0.00512 * 10 ) ) < 1e-6 );
	assert( coxMunkAlpha( 100, 0, 2, 1 ) <= Math.sqrt( 0.48 ) + 1e-6 );

} );

test( 'createOceanWaves initializes cleanly and exposes half-float array textures', () => {

	const waves = createOceanWaves( 42 );
	assert.equal( waves.dispTex.isStorageTexture, true );
	assert.equal( waves.dispTex.isArrayTexture, true );
	assert.equal( waves.dispTex.type, THREE.HalfFloatType );
	assert.equal( waves.dispTex.generateMipmaps, false );
	assert.equal( waves.dispTex.image.width, OCEAN_GRID_SIZE );
	assert.equal( waves.dispTex.image.depth, OCEAN_CASCADES );
	assert.equal( waves.slopeTex.type, THREE.HalfFloatType );
	assert.equal( waves.slopeTex.generateMipmaps, true );
	assert.equal( waves.slopeTex.mipmapsAutoUpdate, false );
	waves.step( null, 1.5, 0.2, 0.016 );
	waves.dispose();

} );
