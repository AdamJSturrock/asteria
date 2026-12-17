// CPU regression checks. Run with node test/e2e/asteria-cosmos.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TODAY, END, ageToTrack, emissionAt, eventHorizonAt, expansionAt, fadingAt, hubbleRadiusAt, stellarFraction, trackToAge } from '../../examples/jsm/asteria/AsteriaCosmos.js';

const near = ( value, expected, tolerance, label ) => assert.ok( Math.abs( value - expected ) <= tolerance, `${ label }: ${ value } is not ${ expected } ± ${ tolerance }` );
const gly = 46.5;

test( 'expansion matches a flat matter and Lambda universe', () => {

	near( expansionAt( TODAY ), 1, 1e-12, 'today' );
	near( expansionAt( 30 ), 2.681, 0.002, '30 Gyr' );
	near( expansionAt( END ), 2525, 5, '150 Gyr' );

} );

test( 'horizons agree with the published distances', () => {

	// About 14.4 and 16.6 billion light-years in Planck cosmologies.
	near( hubbleRadiusAt( TODAY ) * gly, 14.4, 0.25, 'Hubble radius' );
	near( eventHorizonAt( TODAY ) * gly, 16.6, 0.25, 'event horizon' );

	// Reach shrinks as space empties, while the horizon's true size settles.
	const ages = [ 1, 5, 13.8, 30, 60, 100, 150 ];
	for ( let i = 1; i < ages.length; i ++ ) {

		assert.ok( eventHorizonAt( ages[ i ] ) < eventHorizonAt( ages[ i - 1 ] ) );
		assert.ok( eventHorizonAt( ages[ i ] ) * expansionAt( ages[ i ] ) > eventHorizonAt( ages[ i - 1 ] ) * expansionAt( ages[ i - 1 ] ) );

	}

	near( eventHorizonAt( 100 ) * gly * 1000, 119, 2, '100 Gyr reach in Mly' );
	near( eventHorizonAt( END ) * gly * 1000, 6.9, 0.2, '150 Gyr reach in Mly' );
	// In the far future the two horizons become one.
	near( eventHorizonAt( END ) / hubbleRadiusAt( END ), 1, 1e-3, 'horizons merge' );

} );

test( 'light that left outside the event horizon never arrives', () => {

	const horizon = eventHorizonAt( TODAY );
	const left = emissionAt( END, horizon * 0.98 ).age;
	assert.ok( left > TODAY, 'light from inside keeps arriving from after today' );
	assert.ok( emissionAt( END, horizon * 1.02 ).age < TODAY, 'only older light arrives from outside' );
	assert.equal( emissionAt( 1, 1 ).age, 0 );

} );

test( 'fading starts after today and empties the far future', () => {

	for ( const age of [ 0.5, 5, TODAY ] ) for ( const d of [ 0, 0.1, 0.6, 1 ] ) assert.equal( fadingAt( age, d, emissionAt( age, d ).redshift ), 1 );
	const distant = fadingAt( 100, 0.1, emissionAt( 100, 0.1 ).redshift );
	assert.ok( distant < 0.05, 'distant galaxies redden to black' );
	assert.equal( fadingAt( 100, 0, 0 ), 1 );

} );

test( 'stars thin out without vanishing', () => {

	assert.equal( stellarFraction( TODAY ), 1 );
	assert.equal( stellarFraction( 0.1 ), 0 );
	let previous = stellarFraction( 30 );
	for ( const age of [ 50, 80, 120, 150 ] ) {

		const value = stellarFraction( age );
		assert.ok( value < previous && value > 0.5, `${ age } Gyr: ${ value }` );
		previous = value;

	}

} );

test( 'timeline tracks round trip', () => {

	for ( const log of [ true, false ] ) {

		assert.equal( trackToAge( 0, log ), 0 );
		assert.equal( trackToAge( 1, log ), END );
		for ( const age of [ 0, 0.05, 0.1, 1, TODAY, 30, 100, END ] ) near( trackToAge( ageToTrack( age, log ), log ), age, 1e-9, 'round trip' );

	}

	// A tenfold step is the same length everywhere on the log track.
	near( ageToTrack( 10 ) - ageToTrack( 1 ), ageToTrack( 100 ) - ageToTrack( 10 ), 1e-12, 'even decades' );

} );
