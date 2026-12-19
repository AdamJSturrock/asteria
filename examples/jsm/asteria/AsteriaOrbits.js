// IAU 2012 B1 and 2015 B3. Match the mean Earth radius used by flight.
export const AU_KM = 149597870.7;
export const SOLAR_RADIUS_KM = 695700;
export const EARTH_RADIUS_KM = 6371;

export const REALISTIC_DAYS_PER_SECOND = 1 / 60;
export const SYSTEM_ORBIT_SECONDS = 45;
export const SYSTEM_MIN_DAYS_PER_SECOND = REALISTIC_DAYS_PER_SECOND;
export const SYSTEM_MAX_DAYS_PER_SECOND = 120;
export const SYSTEM_MIN_ORBIT_SECONDS = 6;
export const MOON_MIN_ORBIT_SECONDS = 3;

const turn = 2 * Math.PI;

// Selected satellites. Mean radius (km), sidereal period (days), semimajor axis (km).
// https://ssd.jpl.nasa.gov/sats/phys_par/ and https://ssd.jpl.nasa.gov/sats/elem/
const satellites = {
	Earth: [[ 'Moon', 1737.4, 27.322, 384400 ]],
	Mars: [
		[ 'Phobos', 11.08, 0.3187, 9375 ],
		[ 'Deimos', 6.2, 1.2625, 23457 ]
	],
	Jupiter: [
		[ 'Io', 1821.49, 1.769, 421800 ],
		[ 'Europa', 1560.8, 3.551, 671100 ],
		[ 'Ganymede', 2631.2, 7.155, 1070400 ],
		[ 'Callisto', 2410.3, 16.689, 1882700 ]
	],
	Saturn: [
		[ 'Enceladus', 252.1, 1.37, 238400 ],
		[ 'Rhea', 763.5, 4.518, 527200 ],
		[ 'Titan', 2574.76, 15.945, 1221900 ]
	],
	Uranus: [
		[ 'Titania', 788.9, 8.706, 436298 ],
		[ 'Oberon', 761.4, 13.463, 583511 ]
	],
	Neptune: [[ 'Triton', 1352.6, 5.877, 354800 ]]
};

export function solarMoons( name ) {

	return ( satellites[ name ] || [] ).map( ( [ name, radius, period, orbitKm ] ) => ( { name, radius, period, orbitKm } ) );

}

export function orbitalSpeedKmS( orbitKm, periodDays ) {

	return turn * orbitKm / ( 86400 * periodDays );

}

// One linear length conversion per system. Planet orbits are relative to the
// barycentre, satellite offsets and radii are expressed in parent planet radii.
// The clock may run faster than real time, with all periods measured in days.
export function scaleSystem( star, planets, binary, unitsPerKm = 1 / AU_KM ) {

	const radius = star.radius * SOLAR_RADIUS_KM * unitsPerKm;
	const unitsPerAU = AU_KM * unitsPerKm;
	let outerRadius = radius;
	let companion = null;
	if ( binary ) {

		const d = binary.separation * unitsPerAU;
		const secondaryD = d / ( 1 + binary.ratio );
		const primaryD = secondaryD * binary.ratio;
		// Use the same main-sequence mass-radius estimate as orbitalFamily.
		const size = radius * binary.ratio ** 0.8;
		companion = { ...binary, d, primaryD, secondaryD, size, rate: turn / binary.period };
		outerRadius = Math.max( primaryD + radius, secondaryD + size );

	}

	const bodies = planets.map( planet => {

		const radiusKm = planet.radius * EARTH_RADIUS_KM;
		const orbitKm = planet.orbit * AU_KM;
		const size = radiusKm * unitsPerKm;
		const d = planet.orbit * unitsPerAU;
		let reach = planet.rings ? 2.25 : 1;
		const moons = planet.moons.map( moon => {

			const d = moon.orbitKm / radiusKm;
			const size = moon.radius / radiusKm;
			const rate = ( moon.name === 'Triton' ? - turn : turn ) / moon.period;
			reach = Math.max( reach, d + size );
			return { ...moon, d, size, rate };

		} );
		outerRadius = Math.max( outerRadius, d + reach * size );
		return { d, size, orbitKm, rate: turn / planet.period, moons };

	} );
	return { radius, outerRadius, bodies, binary: companion };

}

// Circular mean orbits, with +Y as the north pole. The optional signed
// distance lets both stars share one phase on opposite sides of the barycentre.
export function positionAt( out, orbit, days, phase = 0, tilt = 0, distance = orbit.d ) {

	const angle = phase - orbit.rate * days;
	const x = distance * Math.cos( angle );
	return out.set( x * Math.cos( tilt ), x * Math.sin( tilt ), distance * Math.sin( angle ) );

}

// Time-lapse rate in orbital days per real second for viewing a system from
// orbit. Scales from the innermost planet so it completes one orbit in about
// 45 seconds, clamped so ultra-short planets or close binaries do not strobe
// and systems with only giant outer planets still visibly move.
export function systemTimeRate( periods, binaryPeriod = 0 ) {

	let inner = Infinity;
	for ( const period of periods ) {

		if ( period > 0 && period < inner ) inner = period;

	}

	if ( ! Number.isFinite( inner ) ) return REALISTIC_DAYS_PER_SECOND;
	const target = inner / SYSTEM_ORBIT_SECONDS;
	const clamped = Math.min( SYSTEM_MAX_DAYS_PER_SECOND, Math.max( SYSTEM_MIN_DAYS_PER_SECOND, target ) );
	const fastest = binaryPeriod > 0 ? Math.min( inner, binaryPeriod ) : inner;
	return Math.min( clamped, fastest / SYSTEM_MIN_ORBIT_SECONDS );

}

// Advance a moon's drawn orbital days, capping its angular speed so short-period
// moons never alias into flicker during a system time-lapse.
export function advanceMoonDays( moonDays, deltaDays, period, dt, minOrbitSeconds = MOON_MIN_ORBIT_SECONDS ) {

	if ( deltaDays === 0 ) return moonDays;
	if ( ! ( dt > 0 ) || ! ( period > 0 ) ) return moonDays + deltaDays;
	const maxStep = period / minOrbitSeconds * dt;
	return moonDays + Math.sign( deltaDays ) * Math.min( Math.abs( deltaDays ), maxStep );

}

function smooth( x, edge0, edge1 ) {

	const t = Math.max( 0, Math.min( 1, ( x - edge0 ) / ( edge1 - edge0 ) ) );
	return t * t * ( 3 - 2 * t );

}

// Zoom-scaled orbital time rate (days per real second) for Stylised orbit view.
// Close-up planet/moon inspection slows down to a calm ~75 s rotation so globes
// never blur, moon-system distances glide moons gracefully, and zooming out to
// inner/outer planetary orbits scales by Kepler's third law so whichever orbits
// fill the viewport visibly move without inner planets strobing.
export function zoomSystemTimeRate( {
	cameraDistAU,
	starMass = 1,
	innerPeriod = 0,
	baseRate = REALISTIC_DAYS_PER_SECOND,
	bodyRadiusAU = 0,
	spinDays = 0,
	planetMass = 0,
	isMoon = false,
	moonPeriod = 0
} ) {

	const distAU = Math.max( 1e-8, cameraDistAU );
	const viewOrbitAU = Math.max( 1e-6, distAU / 3.25 );
	const mass = Math.max( 0.08, starMass );
	const keplerPeriod = 365.256 * Math.sqrt( viewOrbitAU ** 3 / mass );
	const keplerRate = keplerPeriod / 55;
	const maxRate = innerPeriod > 0 ?
		Math.min( SYSTEM_MAX_DAYS_PER_SECOND, Math.max( baseRate, innerPeriod / 2.5 ) ) :
		SYSTEM_MAX_DAYS_PER_SECOND;
	const systemRate = Math.min( maxRate, Math.max( 0.002, keplerRate ) );

	if ( ! ( bodyRadiusAU > 0 ) ) return systemRate;

	const bodyRatio = Math.max( 1, distAU / bodyRadiusAU );
	let closeRate;
	if ( isMoon ) {

		closeRate = moonPeriod > 0 ? Math.min( moonPeriod / 90, 0.015 ) : 0.01;

	} else {

		const spin = Math.abs( spinDays ) || 1;
		const limbEase = 0.4 + 0.6 * smooth( bodyRatio, 2.6, 5 );
		closeRate = Math.min( 0.03, Math.max( 0.002, spin / 75 ) ) * limbEase;

	}

	// Between close-up planet inspection and solar-orbit scale, Kepler's third
	// law around the planet sets a natural moon-system pace (e.g. Earth-Moon,
	// Galilean moons) so satellites visibly orbit when framed around their host.
	let moonRate = 0;
	if ( ! isMoon && planetMass > 0 ) {

		const viewMoonKm = viewOrbitAU * AU_KM;
		const moonKepler = 27.322 * Math.sqrt( ( viewMoonKm / 384400 ) ** 3 / planetMass );
		// Fade out once far beyond typical satellite systems so solar Kepler rules.
		const hillFade = 1 - smooth( Math.log10( Math.max( 1e-6, distAU ) ), - 1.5, - 0.5 );
		moonRate = Math.min( 0.8, moonKepler / 55 ) * hillFade;

	}

	const logRatio = Math.log10( bodyRatio );
	const blend = smooth( logRatio, 1.0, 2.48 );
	const farRate = Math.min( maxRate, Math.max( closeRate, systemRate, moonRate ) );
	return closeRate * ( farRate / closeRate ) ** blend;

}
