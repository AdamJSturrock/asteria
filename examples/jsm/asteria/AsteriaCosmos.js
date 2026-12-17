// Illustrative flat matter + Lambda model. Ages are in billions of years (Gyr)
// and comoving distances are fractions of today's observable radius. Radiation
// is omitted, so the very early universe is an approximation.

export const TODAY = 13.8;
export const END = 150;

const rate = 200; // samples per Gyr
const steps = END * rate;
const matter = 0.315;
const ratio = Math.sqrt( ( 1 - matter ) / matter );
const k = Math.asinh( ratio ) / TODAY;
const eta = new Float64Array( steps + 1 );
const living = new Float64Array( steps + 1 );

function bounded( value, limit ) {

	return Math.max( 0, Math.min( limit, value || 0 ) );

}

// Size of the universe relative to today.
export function expansionAt( age ) {

	return ( Math.sinh( k * bounded( age, END ) ) / ratio ) ** ( 2 / 3 );

}

let longLived = 0, shortLived = 0;
const fast = Math.exp( - 1 / rate );
for ( let i = 1; i <= steps; i ++ ) {

	// Integrate conformal time dt/a(t) in u = cbrt(t) to avoid the
	// singularity at zero. The time grid has one sample every 5 Myr.
	const left = Math.cbrt( ( i - 1 ) / rate ), right = Math.cbrt( i / rate );
	const u = ( left + right ) / 2;
	eta[ i ] = eta[ i - 1 ] + ( right - left ) * 3 * u * u / expansionAt( u ** 3 );

	// Madau & Dickinson (2014), eq. 15, used as a relative birth rate.
	// Extrapolate beyond today. The cutoff and the two survival times
	// are illustrative, not an observed census of individual stars.
	const t = ( i - 0.5 ) / rate;
	const x = 1 / expansionAt( t );
	const births = t < 0.15 ? 0 : x ** 2.7 / ( 1 + ( x / 2.9 ) ** 5.6 );
	// Once the Sun-like stars have gone, the survivors are red dwarfs. Each
	// later generation lasts longer, so the death rate keeps falling.
	const survival = 100 + 8 * Math.max( 0, t - 30 );
	longLived = longLived * Math.exp( - 1 / ( rate * survival ) ) + 0.9 * births;
	shortLived = shortLived * fast + 0.1 * births;
	living[ i ] = longLived + shortLived;

}

const observable = eta[ Math.round( TODAY * rate ) ];
// Beyond the table the expansion is exponential and the integral is exact.
const forever = eta[ steps ] + 1.5 / ( k * expansionAt( END ) );

export function stellarFraction( age ) {

	const index = bounded( age, END ) * rate;
	const i = Math.min( Math.floor( index ), steps - 1 );
	return ( living[ i ] + ( index - i ) * ( living[ i + 1 ] - living[ i ] ) ) / living[ Math.round( TODAY * rate ) ];

}

function conformal( age ) {

	const i = Math.min( Math.floor( age * rate ), steps - 1 );
	const start = Math.cbrt( i );
	const f = ( Math.cbrt( age * rate ) - start ) / ( Math.cbrt( i + 1 ) - start );
	return eta[ i ] + f * ( eta[ i + 1 ] - eta[ i ] );

}

// When the light now arriving from a comoving distance set out.
export function emissionAt( age, distance ) {

	const now = bounded( age, END );
	const range = bounded( distance, 1 );
	if ( range === 0 ) return { age: now, redshift: 0 };
	const target = conformal( now ) - range * observable;

	// Zero age signals no arriving light. Keep redshift finite for display.
	if ( target <= 0 ) return { age: 0, redshift: 1100 };

	let lo = 0, hi = steps;
	while ( hi - lo > 1 ) {

		const mid = ( lo + hi ) >>> 1;
		if ( eta[ mid ] < target ) lo = mid;
		else hi = mid;

	}

	const f = ( target - eta[ lo ] ) / ( eta[ hi ] - eta[ lo ] );
	const u = Math.cbrt( lo );
	const t = Math.min( now, ( u + f * ( Math.cbrt( hi ) - u ) ) ** 3 / rate );
	const redshift = bounded( expansionAt( now ) / expansionAt( t ) - 1, 1100 );
	return { age: t, redshift };

}

// The comoving distance light leaving here at this age can ever cover. Equally,
// nothing that happens further away from now on can ever be seen from here.
export function eventHorizonAt( age ) {

	return ( forever - conformal( bounded( age, END ) ) ) / observable;

}

// Where space recedes at the speed of light: c / H, as a comoving distance.
export function hubbleRadiusAt( age ) {

	const t = Math.max( 0.001, bounded( age, END ) );
	return 1.5 * Math.tanh( k * t ) / ( k * expansionAt( t ) * observable );

}

// Redshift beyond what the same place shows today drains its light. Today's
// sky, and every earlier one, keeps its full exposure.
export function fadingAt( age, distance, redshift ) {

	if ( age <= TODAY ) return 1;
	return Math.min( 1, ( 1 + emissionAt( TODAY, distance ).redshift ) / ( 1 + redshift ) );

}

// The log track has one equal step per tenfold age. A short linear run joins
// its first tick to the Big Bang, which a logarithm can never reach.
const FIRST = 0.1, LEAD = 0.04;
const decades = Math.log10( END / FIRST );

export function ageToTrack( age, log = true ) {

	const t = bounded( age, END );
	if ( ! log ) return t / END;
	return t < FIRST ? LEAD * t / FIRST : LEAD + ( 1 - LEAD ) * Math.log10( t / FIRST ) / decades;

}

export function trackToAge( position, log = true ) {

	const p = bounded( position, 1 );
	if ( ! log ) return p * END;
	return p < LEAD ? FIRST * p / LEAD : Math.min( END, FIRST * 10 ** ( decades * ( p - LEAD ) / ( 1 - LEAD ) ) );

}
