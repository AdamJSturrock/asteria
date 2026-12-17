// Local tangent frame, as in The Matrix. Bearings are meteorological
// degrees from north, X is east, Z is south. No remote weather feed.
export function windFromDegToAdvection( bearing, speed ) {

	const radians = bearing * Math.PI / 180;
	return { x: - Math.sin( radians ) * speed, z: Math.cos( radians ) * speed };

}

// Use the same moving air mass for cloud sampling, rain and the storm
// envelope. Keep front positions in metres at JS precision until sampling.
export function createWeather( seed ) {

	let state = seed >>> 0;
	function random() {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;
		return state / 4294967296;

	}

	const wind = windFromDegToAdvection( random() * 360, 7 + 8 * random() );
	const speed = Math.hypot( wind.x, wind.z );
	const phase = random() * 2 * Math.PI;
	const offset = random() * 6 + 1.5;
	const weather = { wind, storm: 0, swell: 0, flash: 0, cover: - 0.076, step };
	let last;

	function step( x, z, time, mode = 'auto' ) {

		const dt = last === undefined ? 0 : Math.max( 0, time - last );
		last = time;
		const east = x - wind.x * time;
		const south = z - wind.z * time;
		const along = ( east * wind.x + south * wind.z ) / speed;
		const across = ( east * wind.z - south * wind.x ) / speed;
		const front = Math.sin( - 1.15 - along / 780 + 0.52 * Math.sin( across / 970 + phase ) );
		const t = Math.min( 1, Math.max( 0, ( front - 0.55 ) / 0.43 ) );
		const target = mode === 'auto' ? t * t * ( 3 - 2 * t ) : Number( mode === 'storm' );

		// ProcThreeTree's two response times. Seas stay rough for a little
		// longer after the rain clears. These filters also smooth teleports.
		const air = - Math.expm1( - dt / 1.6 );
		weather.storm += ( target - weather.storm ) * air;
		weather.cover += ( ( mode === 'clear' ? - 0.41 : - 0.076 ) - weather.cover ) * air;
		weather.swell += ( target - weather.swell ) * - Math.expm1( - dt / 3.2 );
		weather.flash = Math.exp( - 45 * ( time % 9 - offset ) ** 2 );
		return weather;

	}

	return weather;

}
