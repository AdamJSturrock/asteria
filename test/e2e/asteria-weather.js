import assert from 'node:assert/strict';
import test from 'node:test';
import { createWeather, windFromDegToAdvection } from '../../examples/jsm/asteria/AsteriaWeather.js';

test( 'wind moves south from north and east from west', () => {

	assert.equal( windFromDegToAdvection( 0, 12 ).z, 12 );
	assert.equal( windFromDegToAdvection( 270, 16 ).x, 16 );

} );

test( 'a seed and route reproduce moving weather, even over large coordinates', () => {

	function fly( seed ) {

		const climate = createWeather( seed );
		return Array.from( { length: 500 }, ( _, i ) => {

			const sample = climate.step( 1e6 + i * 42, 1e6 - i * 15, i * 0.5 );
			assert.ok( sample.swell >= 0 && sample.swell <= 1 && sample.storm >= 0 && sample.storm <= 1 );
			return sample.storm;

		} );

	}

	const a = fly( 42 );
	assert.ok( Math.max( ...a ) > 0.5 );
	assert.deepEqual( a, fly( 42 ) );
	assert.notDeepEqual( a, fly( 43 ) );

} );

test( 'water lags rain, independent of frame rate, and paused time holds both', () => {

	const a = createWeather( 9 ), b = createWeather( 9 );
	a.step( 0, 0, 0, 'storm' );
	a.step( 0, 0, 2, 'storm' );
	for ( let i = 0; i <= 120; i ++ ) b.step( 0, 0, i / 60, 'storm' );
	assert.ok( a.storm > a.swell && a.swell > 0 );
	assert.ok( Math.abs( a.swell - b.swell ) + Math.abs( a.storm - b.storm ) < 1e-12 );
	const frozen = a.swell;
	a.step( 800, 0, 2, 'clear' );
	assert.equal( a.swell, frozen );
	a.step( 800, 0, 8, 'clear' );
	assert.ok( a.storm < a.swell && a.swell < frozen );

} );
