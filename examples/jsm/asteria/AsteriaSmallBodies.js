// Asteroid belts and comets, made of the same elements as the planets.
//
// Belts lie where a giant planet's resonances kept rock from gathering into a
// planet. The Sun's main belt runs from Jupiter's 4:1 resonance to its 2:1,
// with the Kirkwood gaps at the resonances between, and its Trojans share
// Jupiter's orbit 60 degrees ahead and behind. Ice belts lie beyond the last
// planet, with a crowd at the 3:2 resonance, as Pluto does. Asteroid classes
// follow the Bus-DeMeo taxonomy: stony and enstatite rock close in,
// carbonaceous and primitive dark rock farther out, and metal and basalt from
// the cores and crusts of protoplanets broken apart.
//
// Comets keep the ices that froze where they formed. Their colours are what
// glows in them: diatomic carbon is green, cyanogen violet, amidogen amber,
// carbon monoxide ions blue, water ions orange, and sodium yellow. Dust shines
// by starlight. Mixing ratios relative to water follow Bockelée-Morvan and
// Biver 2017 (Phil. Trans. R. Soc. A 375, 20160252).
import { composeSmallBody, elementOf, richest, stellarChemistry } from './AsteriaElements.js';

const TURN = 2 * Math.PI, DEGREE = Math.PI / 180;
const SOLAR_AU = 0.00465047, YEAR = 365.256;

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );
const smooth = ( v, a, b ) => {

	const t = clamp( ( v - a ) / ( b - a ), 0, 1 );
	return t * t * ( 3 - 2 * t );

};

function stream( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

// The same hash of a star's address that seeds its planets.
export function addressHash( star ) {

	const key = String( star.key ?? star.name );
	let state = 2166136261;
	for ( let i = 0; i < key.length; i ++ ) state = Math.imul( state ^ key.charCodeAt( i ), 16777619 );
	return state >>> 0;

}

// Colour in linear light. Swatches are sRGB.
const toLinear = c => c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
const toSRGB = c => c <= 0.0031308 ? c * 12.92 : 1.055 * c ** ( 1 / 2.4 ) - 0.055;
const luminance = ( [ r, g, b ] ) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const hexOf = rgb => '#' + rgb.map( c => Math.round( clamp( toSRGB( c ), 0, 1 ) * 255 ).toString( 16 ).padStart( 2, '0' ) ).join( '' );

function linear( hex ) {

	const n = parseInt( hex.slice( 1 ), 16 );
	return [ n >> 16 & 255, n >> 8 & 255, n & 255 ].map( c => toLinear( c / 255 ) );

}

// A colour to show on a dark panel, with the hue of rgb and a readable lightness.
function swatchOf( rgb ) {

	const scale = ( 0.3 / Math.max( 1e-4, luminance( rgb ) ) ) ** 0.7;
	const lifted = rgb.map( c => c * scale );
	const peak = Math.max( ...lifted );
	return hexOf( peak > 1 ? lifted.map( c => c / peak ) : lifted );

}

// What each material looks like in full sunlight. The brightness of each
// colour is its albedo, the share of light it sends back.
const pigments = Object.fromEntries( Object.entries( {
	silicate: [ '#8b7c69', 0.22 ], // olivine and pyroxene, reddened by space weathering
	rust: [ '#8f4a2c', 0.15 ], // iron oxides in the rock
	magnetite: [ '#2e2c2b', 0.05 ], // iron oxidised by water, in primitive rock
	metal: [ '#a3a6aa', 0.17 ], // nickel-iron
	carbon: [ '#27282a', 0.035 ], // tar and soot
	carbide: [ '#2b3440', 0.07 ], // silicon carbide and graphite
	calcium: [ '#ddd6c9', 0.45 ], // feldspar and calcium-aluminium minerals
	sulfur: [ '#cdb247', 0.45 ], // troilite and sulfur
	ice: [ '#e3edf6', 0.72 ],
	tholin: [ '#a8552f', 0.13 ], // tar cooked from methane by starlight
	frost: [ '#f3e8e3', 0.88 ] // fresh nitrogen and methane frost
} ).map( ( [ name, [ hex, albedo ] ] ) => {

	const rgb = linear( hex ), scale = albedo / luminance( rgb );
	return [ name, rgb.map( c => c * scale ) ];

} ) );

/**
 * Colour and albedo of bare ground made of matter. Dark materials cover far
 * more of the light than their mass, so a few percent of carbon darkens rock
 * to soot, as in carbonaceous asteroids. Water shows as ice only where it is
 * cold enough to stay on the surface; warmer, it is bound in dark clay.
 */
export function surfaceOf( matter, { tholin = 0, frost = 0, reduced = false, oxidised = false, temperature = 40 } = {} ) {

	const m = matter.mass, { core: metal, water: ice } = matter.layers;
	const carbide = matter.carbide ?? 0;
	// Water altered the metal grains of primitive rock to magnetite.
	const oxide = Math.max( 0, ( m.Fe ?? 0 ) - metal * ( oxidised ? 0 : 0.9 ) ) * ( reduced ? 0.08 : 1 );
	const soot = Math.max( 0, ( m.C ?? 0 ) - ( matter.iceCarbon ?? 0 ) );
	const frozen = 1 - smooth( temperature, 70, 110 );
	const weights = {
		silicate: 0.3 * ( 1 - ice ), rust: oxidised ? 0 : oxide * 1.8, magnetite: oxidised ? oxide * 1.8 : 0, metal: oxidised ? 0 : metal * 1.3,
		carbon: soot * 60 * ( 1 - carbide ), carbide: carbide * 1.6,
		calcium: ( ( m.Ca ?? 0 ) + ( m.Al ?? 0 ) ) * 2.6 + ( reduced ? 0.3 : 0 ),
		sulfur: ( m.S ?? 0 ) * 2.2, ice: ice * 2.4 * frozen, tholin, frost
	};
	let total = 0;
	const rgb = [ 0, 0, 0 ];
	for ( const name in weights ) {

		total += weights[ name ];
		for ( let k = 0; k < 3; k ++ ) rgb[ k ] += weights[ name ] * pigments[ name ][ k ];

	}

	for ( let k = 0; k < 3; k ++ ) rgb[ k ] /= total;
	return { rgb, albedo: luminance( rgb ), metal: weights.metal / total, swatch: swatchOf( rgb ) };

}

// Asteroid and ice-body classes. Each recipe condenses the class from its
// star's elements at the temperature where it formed.
const classes = {
	E: { name: 'Enstatite', about: 'Pale rock that formed with no oxygen to spare', make: T => ( { blackbody: T + 60, volatiles: 0.02, core: 1.15 } ), look: { reduced: true } },
	S: { name: 'Stony', about: 'Olivine and pyroxene with grains of nickel-iron', make: T => ( { blackbody: T, volatiles: 0.12 } ) },
	V: { name: 'Basaltic', about: 'Lava crust of a protoplanet whose iron sank to its core', make: T => ( { blackbody: T, volatiles: 0.1, core: 0.03 } ) },
	M: { name: 'Metallic', about: 'Nickel-iron from the core of a shattered protoplanet', make: T => ( { blackbody: T, volatiles: 0.05, core: 60 } ) },
	C: { name: 'Carbonaceous', about: 'Clay, tar and minerals that hold water', make: T => ( { blackbody: Math.min( T, 175 ), volatiles: 0.55, water: 0.08, organics: 0.03 } ), look: { oxidised: true } },
	D: { name: 'Primitive dark', about: 'Reddened tar and ice from the cold outer disc', make: T => ( { blackbody: Math.min( T, 120 ), volatiles: 0.8, water: 0.18, organics: 0.07 } ), look: { tholin: 0.12, oxidised: true } },
	I: { name: 'Water ice', about: 'Dirty water ice with a little dust', make: T => ( { blackbody: Math.min( T, 90 ), volatiles: 0.9, water: 0.5, organics: 0.015 } ) },
	R: { name: 'Ultra-red', about: 'Ice crusted with tholins, tar that starlight cooks from methane', make: T => ( { blackbody: Math.min( T, 60 ), volatiles: 0.9, water: 0.4, organics: 0.05 } ), look: { tholin: 2.6 } },
	N: { name: 'Frosted', about: 'Fresh nitrogen and methane frost on a large ice world', make: T => ( { blackbody: Math.min( T, 45 ), volatiles: 1, water: 0.35, organics: 0.01 } ), look: { frost: 1.6 } }
};

// Share of each class in a belt at temperature T. The Sun's belt changes
// from stony to carbonaceous near 2.7 AU, where a black sphere is 170 K.
function sharesAt( T, kind, chemistry, shattered ) {

	if ( kind === 'ice' ) return { I: 0.3, R: 0.1 + 0.42 * smooth( - T, - 70, - 35 ), D: 0.16, N: 0.05 * smooth( - T, - 50, - 32 ) };
	if ( kind === 'trojan' ) return { D: 0.6 * smooth( - T, - 190, - 110 ) + 0.05, C: 0.28, S: 0.12 * smooth( T, 140, 200 ) + 0.03, M: 0.03 };
	const warm = smooth( T, 150, 190 ), broken = shattered ? 4 : 1;
	return {
		E: 0.05 * smooth( T, 185, 240 ), S: 0.62 * warm + 0.06, V: 0.035 * broken * warm,
		M: 0.035 * 10 ** chemistry.metals * broken, C: 0.7 * ( 1 - warm ) + 0.06, D: 0.18 * smooth( - T, - 150, - 115 )
	};

}

function classAt( shares, u ) {

	let total = 0;
	for ( const id in shares ) total += shares[ id ];
	let sum = 0;
	for ( const id in shares ) {

		sum += shares[ id ] / total;
		if ( u < sum ) return id;

	}

	return Object.keys( shares ).at( - 1 );

}

function mixMakeup( parts ) {

	const makeup = {}, layers = { core: 0, rock: 0, water: 0, gas: 0 };
	let total = 0;
	for ( const { share, matter } of parts ) {

		total += share;
		for ( const key in matter.mass ) makeup[ key ] = ( makeup[ key ] ?? 0 ) + share * matter.mass[ key ];
		for ( const key in layers ) layers[ key ] += share * matter.layers[ key ];

	}

	for ( const key in makeup ) makeup[ key ] /= total;
	for ( const key in layers ) layers[ key ] /= total;
	return { makeup, layers };

}

// The platinum metals and gold follow iron into a core, so a shard of one
// holds far more of them than ordinary rock. Largest by mass first.
const precious = [ 'Pt', 'Ru', 'Pd', 'Os', 'Ir', 'Rh', 'Au', 'Re' ];
const preciousIn = ( makeup, count = 3 ) => precious.filter( s => makeup[ s ] ).sort( ( a, b ) => makeup[ b ] - makeup[ a ] ).slice( 0, count );

const rayleigh = ( random, sigma ) => sigma * Math.sqrt( - 2 * Math.log( 1 - random() * 0.999999 ) );
const gauss = random => Math.sqrt( - 2 * Math.log( 1 - random() * 0.999999 ) ) * Math.cos( TURN * random() );

/**
 * Where a star's asteroid belts and comets are, and what they are made of.
 *
 * planets: from the system generator, with orbit (AU), mass (Earths), period
 * (days) and seed. mass: the stars' combined mass in Suns. separation: the
 * binary's separation in AU, if any.
 */
export function smallBodiesFor( star, planets, { mass = Math.max( 0.01, star.mass ), separation = 0 } = {} ) {

	const sol = star.name === 'Sol';
	const hash = addressHash( star );
	const chemistry = sol ? { metals: 0, carbon: 0.5 } : stellarChemistry( hash );
	// A separate stream, so the planets keep the draws they always had.
	const random = stream( hash ^ 0x5bd1e995 );
	const size = star.radius * SOLAR_AU;
	const lightScale = star.radius * ( star.temperature / 5772 ) ** 2;
	const system = {
		star, mass, chemistry, lightScale, snow: 2.7 * lightScale,
		blackbody: a => star.temperature * Math.sqrt( size / ( 2 * a ) ),
		period: a => YEAR * Math.sqrt( a ** 3 / mass )
	};
	const clear = Math.max( 3 * separation, 2.5 * size );
	const belts = [];
	const ordered = [ ...planets ].sort( ( a, b ) => a.orbit - b.orbit );
	const giants = ordered.filter( p => p.mass >= 15 );

	// A rocky belt inside the first giant past the inner system, cleared of
	// any planet already there.
	const giant = giants.find( p => p.orbit > 0.4 * system.snow );
	if ( giant && ( sol || random() < 0.82 ) ) {

		let inner = Math.max( clear, giant.orbit * 0.3969 ), outer = giant.orbit * 0.63;
		for ( const p of ordered ) {

			if ( p === giant || p.orbit > giant.orbit ) continue;
			if ( p.orbit * 1.3 > inner && p.orbit / 1.3 < outer ) {

				if ( p.orbit < ( inner + outer ) / 2 ) inner = p.orbit * 1.3;
				else outer = p.orbit / 1.3;

			}

		}

		if ( outer > inner * 1.18 ) belts.push( makeBelt( system, random, { kind: 'rock', inner, outer, giant, sol } ) );

	}

	// Trojans gather 60 degrees ahead of and behind the largest giants.
	for ( const p of giants.slice( 0, 2 ) ) {

		if ( sol ? p.name !== 'Jupiter' : random() > 0.55 ) continue;
		belts.push( makeBelt( system, random, { kind: 'trojan', inner: p.orbit * 0.94, outer: p.orbit * 1.06, giant: p, sol } ) );

	}

	// A cold belt beyond the last planet, held in place by it.
	const last = ordered.at( - 1 );
	if ( last ) {

		const shepherd = last.mass >= 10;
		const inner = last.orbit * ( shepherd ? 1.27 : 1.4 + 0.2 * random() );
		const outer = last.orbit * ( shepherd ? 1.62 : 2 + 0.5 * random() );
		if ( ( sol || random() < ( shepherd ? 0.8 : 0.45 ) ) && outer < 2000 && inner > clear ) {

			belts.push( makeBelt( system, random, { kind: system.blackbody( inner ) < 110 ? 'ice' : 'rock', inner, outer, giant: last, outermost: true, sol } ) );

		}

	}

	// Without a giant, rubble can still survive in a wide gap between planets.
	if ( ! giant && ! sol ) {

		for ( let i = 1; i < ordered.length; i ++ ) {

			const a = ordered[ i - 1 ].orbit, b = ordered[ i ].orbit;
			if ( b / a > 2.7 && a * 1.35 > clear && random() < 0.3 ) {

				belts.push( makeBelt( system, random, { kind: 'rock', inner: a * 1.35, outer: b / 1.35, giant: null, sol } ) );
				break;

			}

		}

	}

	belts.sort( ( a, b ) => a.inner - b.inner );
	const comets = sol ? solComets( system ) : makeComets( system, random, ordered, giants, belts );
	return { belts, comets, chemistry, system };

}

const solBelts = {
	rock: { name: 'Main belt', mass: 4e-4, largest: 'Ceres, 940 km across' },
	trojan: { name: 'Jupiter trojans', mass: 2e-5, largest: 'Hektor, 225 km across' },
	ice: { name: 'Kuiper belt', mass: 0.02, largest: 'Pluto, 2,377 km across' }
};

function makeBelt( system, random, { kind, inner, outer, giant, outermost = false, sol } ) {

	const { chemistry } = system;
	const hot = system.blackbody( inner ), cold = system.blackbody( outer );
	const shattered = kind === 'rock' && random() < 0.12;
	// Belt masses in Earths. The Sun's main belt is 4e-4, its Kuiper belt about 0.02.
	const massDraw = random();
	let mass = kind === 'ice' ? 0.004 * 40 ** massDraw : kind === 'trojan' ? 4e-6 * 30 ** massDraw : 3e-5 * 300 ** massDraw;
	const known = sol && solBelts[ kind ];
	if ( known ) mass = known.mass;
	const middle = Math.sqrt( inner * outer ), T = system.blackbody( middle );

	// Condense each class once, at the middle of the belt.
	const shares = sharesAt( T, kind, chemistry, shattered );
	const kinds = {};
	for ( const id in shares ) {

		const recipe = classes[ id ];
		const matter = composeSmallBody( { ...recipe.make( T ), chemistry } );
		const surface = surfaceOf( matter, { ...recipe.look, temperature: T } );
		let name = recipe.name;
		if ( matter.carbide > 0.5 && ( id === 'S' || id === 'E' || id === 'V' ) ) name = 'Carbide';
		kinds[ id ] = { id, name, about: name === 'Carbide' ? 'Silicon carbide and graphite, with diamond grit' : recipe.about, matter, surface, rich: id === 'M' ? preciousIn( matter.mass ) : [] };

	}

	// Average the shares across the belt's temperatures.
	const average = {};
	for ( let i = 0; i < 9; i ++ ) {

		const s = sharesAt( system.blackbody( inner * ( outer / inner ) ** ( ( i + 0.5 ) / 9 ) ), kind, chemistry, shattered );
		let total = 0;
		for ( const id in s ) total += s[ id ];
		for ( const id in s ) average[ id ] = ( average[ id ] ?? 0 ) + s[ id ] / total / 9;

	}

	const families = Object.keys( average ).filter( id => average[ id ] > 0.004 ).map( id => ( { ...kinds[ id ], share: average[ id ] } ) ).sort( ( a, b ) => b.share - a.share );
	const { makeup, layers } = mixMakeup( families.map( f => ( { share: f.share, matter: f.matter } ) ) );
	// Bodies wider than 1 km. The Sun's main belt holds over a million.
	const bodies = Math.round( 1.3e6 * ( mass / 4e-4 ) ** 0.85 * ( kind === 'ice' ? 0.4 : 1 ) );
	const largest = known ? known.largest : Math.round( ( kind === 'ice' ? 2300 : 940 ) * ( mass / ( kind === 'ice' ? 0.02 : 4e-4 ) ) ** 0.33 ).toLocaleString( 'en' ) + ' km across';
	const giantName = giant?.name;
	let name = known ? known.name : kind === 'trojan' ? giantName + ' trojans' : kind === 'ice' ? 'Ice belt' : outermost ? 'Outer belt' : shattered ? 'Shattered belt' : 'Asteroid belt';
	if ( ! known && kind === 'rock' && families[ 0 ]?.name === 'Carbide' ) name = 'Carbide belt';
	const gaps = [];
	if ( kind === 'rock' && giant && ! outermost ) {

		// Kirkwood gaps at the 3:1, 5:2 and 7:3 resonances.
		for ( const [ p, q, width ] of [ [ 3, 1, 0.0085 ], [ 5, 2, 0.006 ], [ 7, 3, 0.004 ] ] ) {

			const a = giant.orbit * ( q / p ) ** ( 2 / 3 );
			if ( a > inner && a < outer ) gaps.push( { a, width: width * giant.orbit } );

		}

	}

	return {
		name, kind, inner, outer, mass, bodies, largest, shattered, giant: giantName ?? null,
		phase: giant ? giant.seed / 4294967296 : 0, giantPeriod: giant?.period ?? 0, giantOrbit: giant?.orbit ?? 0,
		temperature: [ Math.round( hot ), Math.round( cold ) ], gaps, families, makeup, layers,
		seed: Math.floor( random() * 4294967296 ), shares: ( temperature ) => sharesAt( temperature, kind, chemistry, shattered ),
		kinds
	};

}

/**
 * Orbits and colours for drawing a belt. Each vec4 slot is
 * orbit: a (AU), e, inclination, node. motion: argument of periapsis, phase
 * (turns), period (days), size weight. colour: linear reflectance and metal.
 * Haze is wide, faint dust that follows the same orbits.
 */
export function beltParticles( belt, system, count ) {

	const random = stream( belt.seed );
	const { inner, outer, kind, gaps } = belt;
	const orbit = new Float32Array( count * 4 ), motion = new Float32Array( count * 4 ), colour = new Float32Array( count * 4 );
	const hazeCount = Math.round( count / 14 );
	const haze = { orbit: new Float32Array( hazeCount * 4 ), motion: new Float32Array( hazeCount * 4 ), colour: new Float32Array( hazeCount * 4 ) };
	const width = outer - inner;

	const place = () => {

		let a, e, i, period = null, phase = random();
		if ( kind === 'trojan' ) {

			a = belt.giantOrbit * ( 1 + 0.018 * gauss( random ) );
			e = rayleigh( random, 0.06 );
			i = rayleigh( random, 11 * DEGREE );
			// Locked to the giant's period, leading or trailing by 60 degrees.
			period = belt.giantPeriod;
			phase = belt.phase + ( random() < 0.5 ? 1 : - 1 ) / 6 + 0.045 * gauss( random );

		} else if ( kind === 'ice' ) {

			const u = random();
			if ( u < 0.27 ) {

				// Resonant bodies at 3:2, like Pluto, on eccentric orbits.
				a = belt.giantOrbit * 1.3104 * ( 1 + 0.006 * gauss( random ) );
				e = 0.08 + 0.2 * random();
				i = rayleigh( random, 10 * DEGREE );

			} else if ( u < 0.82 ) {

				a = inner + width * ( 0.38 + 0.62 * random() );
				e = rayleigh( random, 0.05 );
				i = rayleigh( random, ( random() < 0.5 ? 2 : 14 ) * DEGREE );

			} else {

				// Scattered by the last planet onto long, tilted orbits.
				a = inner * ( 1 + 0.9 * random() ** 1.5 );
				e = 0.12 + 0.22 * random();
				i = rayleigh( random, 18 * DEGREE );

			}

		} else {

			for ( let tries = 0; tries < 12; tries ++ ) {

				// Soft edges, and fewer bodies in each resonance gap.
				a = inner + width * ( random() + random() * 0.08 - 0.04 );
				let keep = smooth( a, inner - width * 0.04, inner + width * 0.06 ) * ( 1 - smooth( a, outer - width * 0.06, outer + width * 0.04 ) );
				for ( const gap of gaps ) keep *= 1 - 0.94 * Math.exp( - ( ( ( a - gap.a ) / gap.width ) ** 2 ) );
				if ( random() < keep ) break;

			}

			e = rayleigh( random, 0.09 );
			i = rayleigh( random, 7.5 * DEGREE );

		}

		return { a, e: Math.min( e, 0.6 ), i, node: random() * TURN, peri: random() * TURN, phase, period: period ?? system.period( a ) };

	};

	for ( let n = 0; n < count; n ++ ) {

		const o = place();
		const T = system.blackbody( o.a );
		const kindOf = belt.kinds[ classAt( belt.shares( T ), random() ) ];
		// Sizes follow a collisional cascade: many small bodies, few large.
		const sizeWeight = Math.min( 6, random() ** - 0.4 );
		const shade = 0.75 + 0.5 * random();
		const tint = 0.06 * gauss( random );
		const [ r, g, b ] = kindOf.surface.rgb;
		orbit.set( [ o.a, o.e, o.i, o.node ], n * 4 );
		motion.set( [ o.peri, o.phase, o.period, sizeWeight ], n * 4 );
		colour.set( [ r * shade * ( 1 + tint ), g * shade, b * shade * ( 1 - tint ), kindOf.surface.metal ], n * 4 );

	}

	for ( let n = 0; n < hazeCount; n ++ ) {

		const o = place();
		const T = system.blackbody( o.a );
		const s = belt.shares( T );
		let total = 0;
		const rgb = [ 0, 0, 0 ];
		for ( const id in s ) {

			total += s[ id ];
			belt.kinds[ id ].surface.rgb.forEach( ( c, k ) => rgb[ k ] += c * s[ id ] );

		}

		haze.orbit.set( [ o.a, o.e * 0.6, o.i * 0.7, o.node ], n * 4 );
		haze.motion.set( [ o.peri, o.phase, o.period, ( 0.08 + 0.1 * random() ) * ( kind === 'trojan' ? belt.giantOrbit * 0.06 : Math.max( width * 0.25, o.a * 0.06 ) ) ], n * 4 );
		haze.colour.set( [ rgb[ 0 ] / total, rgb[ 1 ] / total, rgb[ 2 ] / total, 0 ], n * 4 );

	}

	return { orbit, motion, colour, haze };

}

/**
 * Position on a Keplerian orbit, in the scene's axes: +Y is north and the
 * planets circle the XZ plane, in the same sense as positionAt.
 */
export function orbitPosition( out, { a, e, inclination, node, perihelion, phase, period }, days ) {

	const M = TURN * ( phase - days / period );
	const m = M - TURN * Math.round( M / TURN );
	// Danby's starting guess converges even close to a parabola.
	let E = m + 0.85 * e * Math.sign( Math.sin( m ) );
	for ( let k = 0; k < 12; k ++ ) {

		const step = ( E - e * Math.sin( E ) - m ) / ( 1 - e * Math.cos( E ) );
		E -= step;
		if ( Math.abs( step ) < 1e-12 ) break;

	}

	const p = a * ( Math.cos( E ) - e ), q = a * Math.sqrt( 1 - e * e ) * Math.sin( E );
	const co = Math.cos( node ), so = Math.sin( node ), cw = Math.cos( perihelion ), sw = Math.sin( perihelion );
	const ci = Math.cos( inclination ), si = Math.sin( inclination );
	const x = p * ( co * cw - so * sw * ci ) - q * ( co * sw + so * cw * ci );
	const y = p * ( so * cw + co * sw * ci ) + q * ( co * cw * ci - so * sw );
	const z = p * sw * si + q * cw * si;
	return out.set( x, z, y );

}

// Molecules in comet ice: formula, and the temperature in K below which each
// stays frozen in a young disc (Yamamoto 1985). Shares are by number,
// relative to water, in a typical comet.
const molecules = {
	'H₂O': [ { H: 2, O: 1 }, 152, 1 ],
	'CO₂': [ { C: 1, O: 2 }, 72, 0.12 ],
	'CO': [ { C: 1, O: 1 }, 25, 0.1 ],
	'CH₃OH': [ { C: 1, H: 4, O: 1 }, 99, 0.025 ],
	'H₂S': [ { H: 2, S: 1 }, 57, 0.012 ],
	'NH₃': [ { N: 1, H: 3 }, 78, 0.006 ],
	'CH₄': [ { C: 1, H: 4 }, 31, 0.008 ],
	'C₂H₆': [ { C: 2, H: 6 }, 45, 0.006 ],
	'HCN': [ { H: 1, C: 1, N: 1 }, 95, 0.002 ],
	'C₂H₂': [ { C: 2, H: 2 }, 57, 0.002 ],
	'N₂': [ { N: 2 }, 22, 0.002 ]
};
const carbonBearing = new Set( [ 'CO₂', 'CO', 'CH₃OH', 'CH₄', 'C₂H₆', 'HCN', 'C₂H₂' ] );

// What glows, its colour in linear light, and what to call it.
export const emitters = {
	C2: { rgb: [ 0.16, 1, 0.3 ], name: 'diatomic carbon (C₂)', hue: 'Green' },
	CN: { rgb: [ 0.42, 0.3, 1 ], name: 'cyanogen (CN)', hue: 'Violet' },
	NH2: { rgb: [ 1, 0.6, 0.2 ], name: 'amidogen (NH₂)', hue: 'Amber' },
	O: { rgb: [ 1, 0.2, 0.15 ], name: 'oxygen atoms', hue: 'Red' },
	COp: { rgb: [ 0.18, 0.42, 1 ], name: 'carbon monoxide ions (CO⁺)', hue: 'Blue' },
	N2p: { rgb: [ 0.34, 0.3, 1 ], name: 'nitrogen ions (N₂⁺)', hue: 'Deep blue' },
	H2Op: { rgb: [ 1, 0.48, 0.28 ], name: 'water ions (H₂O⁺)', hue: 'Orange' },
	Na: { rgb: [ 1, 0.7, 0.14 ], name: 'sodium atoms (Na)', hue: 'Yellow' },
	dust: { rgb: [ 1, 0.92, 0.8 ], name: 'starlight on dust', hue: 'White' }
};

function mixLight( parts ) {

	const rgb = [ 0, 0, 0 ];
	let total = 0;
	for ( const [ id, strength ] of parts ) {

		total += strength;
		emitters[ id ].rgb.forEach( ( c, k ) => rgb[ k ] += c * strength );

	}

	return rgb.map( c => c / Math.max( 1e-9, total ) );

}

/**
 * A comet's ices, dust and glow. formed: temperature in K where it froze.
 * overrides: measured shares for named comets.
 */
function makeComet( system, random, { name, kind, orbit, radius, formed, dustToIce = null, ices = {} } ) {

	const { chemistry } = system;
	const carbon = ( chemistry.carbon / 0.5 ) ** 1.5;
	// Hypervolatiles survive warmer births trapped in amorphous ice.
	const shares = {};
	const coDominated = formed < 40 && random() < 0.06;
	for ( const [ molecule, [ , freezes, typical ] ] of Object.entries( molecules ) ) {

		const kept = 0.15 + 0.85 * ( 1 - smooth( formed, freezes - 6, freezes + 10 ) );
		const spread = Math.exp( 0.7 * gauss( random ) );
		shares[ molecule ] = ices[ molecule ] ?? typical * kept * spread * ( carbonBearing.has( molecule ) ? carbon : 1 );

	}

	// A few comets are nearly all carbon monoxide and nitrogen, like C/2016 R2.
	if ( coDominated && ! ices[ 'H₂O' ] ) {

		shares[ 'H₂O' ] = 0.01;
		shares.CO = 1;
		shares[ 'N₂' ] = 0.08;

	}

	const dust = dustToIce ?? ( 0.4 + 2.6 * random() ** 1.5 ) * 10 ** ( chemistry.metals * 0.5 );
	// Rosetta found 67P's dust nearly half tar by mass.
	const grains = composeSmallBody( { blackbody: Math.min( formed + 60, 160 ), volatiles: 0.8, organics: 0.4, chemistry } );
	grains.layers.water = 0;

	// Elements by mass: ice, then dust.
	const makeup = {};
	let iceMass = 0;
	for ( const [ molecule, share ] of Object.entries( shares ) ) {

		const formula = molecules[ molecule ][ 0 ];
		for ( const symbol in formula ) {

			const m = share * formula[ symbol ] * elementOf[ symbol ].weight;
			makeup[ symbol ] = ( makeup[ symbol ] ?? 0 ) + m;
			iceMass += m;

		}

	}

	for ( const symbol in makeup ) makeup[ symbol ] /= iceMass * ( 1 + dust );
	for ( const symbol in grains.mass ) makeup[ symbol ] = ( makeup[ symbol ] ?? 0 ) + grains.mass[ symbol ] * dust / ( 1 + dust );
	const layers = { core: grains.layers.core * dust / ( 1 + dust ), rock: ( 1 - grains.layers.core ) * dust / ( 1 + dust ), water: 1 / ( 1 + dust ), gas: 0 };

	// Brightness of each band in visible light, scaled to a typical comet.
	const total = Object.values( shares ).reduce( ( a, b ) => a + b, 0 );
	const per = molecule => shares[ molecule ] / total;
	const coma = {
		C2: ( 3 * per( 'C₂H₂' ) + per( 'C₂H₆' ) ) / 0.011,
		CN: 0.2 * per( 'HCN' ) / 0.0017,
		NH2: 0.25 * per( 'NH₃' ) / 0.005,
		O: 0.15 * ( per( 'H₂O' ) + 0.5 * per( 'CO₂' ) ) / 0.78,
		dust: 0.42 * dust
	};
	const ion = {
		COp: ( per( 'CO' ) + 0.5 * per( 'CO₂' ) ) / 0.13,
		N2p: 0.7 * per( 'N₂' ) / 0.0016,
		H2Op: 0.2 * per( 'H₂O' ) / 0.78
	};
	const sodium = grains.mass.Na ?? 0;
	const surface = surfaceOf( grains, { temperature: 300 } );
	const glowOf = parts => Object.entries( parts ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ][ 0 ];
	const comaLight = glowOf( coma ), ionLight = glowOf( ion );
	const ices_ = Object.entries( shares ).map( ( [ name, share ] ) => ( { name, share: share / total } ) ).sort( ( a, b ) => b.share - a.share );
	return {
		name, kind, orbit, radius, formed: Math.round( formed ), dustToIce: dust, ices: ices_, makeup, layers,
		q: orbit.a * ( 1 - orbit.e ), Q: orbit.a * ( 1 + orbit.e ), period: orbit.period,
		glow: {
			coma: mixLight( Object.entries( coma ) ), ion: mixLight( Object.entries( ion ) ),
			dust: surface.rgb.map( c => c / Math.max( ...surface.rgb ) ),
			gas: coma.C2 + coma.CN + coma.NH2 + coma.O, dustiness: coma.dust, sodium: sodium / 0.004,
			comaLight, ionLight
		},
		// Water drives activity inside the snow line. Carbon monoxide and
		// nitrogen wake a comet much farther out, more faintly.
		reach: { water: system.snow * 1.15 * Math.sqrt( per( 'H₂O' ) + 0.05 ), volatile: system.snow * 4 * ( per( 'CO' ) + per( 'N₂' ) + 0.3 * per( 'CO₂' ) ) ** 0.5 },
		light: system.lightScale
	};

}

// Orbits of named comets: perihelion (AU), eccentricity, inclination, node and
// argument of perihelion (degrees), period (years), nucleus radius (km).
// JPL Small-Body Database, rounded. Halley reaches perihelion on day 0.
function solComets( system ) {

	const random = stream( 0x50c0 );
	return [
		[ '1P/Halley', 'Halley-type', 0.586, 0.967, 162.2, 59.4, 112.2, 75.3, 5.5, 0, 45, 0.9, { CO: 0.04, 'CO₂': 0.03 } ],
		[ '2P/Encke', 'Jupiter-family', 0.336, 0.848, 11.8, 334.6, 186.5, 3.3, 2.4, 0.31, 50, 0.3, {} ],
		[ '67P/Churyumov–Gerasimenko', 'Jupiter-family', 1.21, 0.649, 3.9, 36.3, 22.1, 6.44, 2, 0.62, 40, 2.4, { 'CO₂': 0.12, CO: 0.03 } ],
		[ 'C/1995 O1 Hale–Bopp', 'Long-period', 0.914, 0.995, 89.4, 282.5, 130.6, 2530, 30, 0.9995, 70, 3, { CO: 0.21, 'CO₂': 0.06 } ],
		[ '109P/Swift–Tuttle', 'Halley-type', 0.96, 0.963, 113.5, 139.4, 153, 133, 13, 0.42, 60, 1.4, {} ]
	].map( ( [ name, kind, q, e, i, node, peri, years, radius, phase, formed, dustToIce, ices ] ) => {

		const a = q / ( 1 - e );
		const orbit = { a, e, inclination: i * DEGREE, node: node * DEGREE, perihelion: peri * DEGREE, phase, period: years * YEAR };
		return makeComet( system, random, { name, kind, orbit, radius, formed, dustToIce, ices } );

	} );

}

function makeComets( system, random, planets, giants, belts ) {

	const { star, lightScale, snow } = system;
	const evolved = star.radius < 0.04 || star.radius >= 10;
	const count = Math.floor( ( evolved ? 2.5 : 5.5 ) * random() ** 1.2 ) + ( evolved ? 0 : 1 );
	const outer = belts.find( b => b.kind === 'ice' ) ?? null;
	const reach = Math.max( planets.at( - 1 )?.orbit ?? snow, snow * 4 );
	const comets = [];
	let periodic = 0, passing = 0;
	for ( let n = 0; n < count; n ++ ) {

		const roll = random();
		let kind = roll < 0.45 ? 'Jupiter-family' : roll < 0.65 ? 'Halley-type' : roll < 0.95 ? 'Long-period' : 'Sungrazer';
		const giant = giants.length ? giants[ Math.floor( random() * giants.length ) ] : null;
		if ( kind === 'Jupiter-family' && ! giant ) kind = 'Long-period';
		let q, a, inclination, formed;
		if ( kind === 'Jupiter-family' ) {

			// Captured from the ice belt, with aphelion near the giant.
			const Q = giant.orbit * ( 0.85 + 0.35 * random() );
			q = Math.min( snow * ( 0.2 + 0.5 * random() ), Q * 0.55 );
			a = ( q + Q ) / 2;
			inclination = rayleigh( random, 9 * DEGREE );
			formed = outer ? system.blackbody( Math.sqrt( outer.inner * outer.outer ) ) : system.blackbody( reach * 1.5 );

		} else if ( kind === 'Halley-type' ) {

			const years = 20 + 180 * random();
			a = Math.cbrt( years ** 2 * system.mass );
			q = snow * ( 0.1 + 0.45 * random() );
			inclination = Math.acos( 1 - 2 * random() );
			formed = system.blackbody( reach * ( 0.3 + 0.7 * random() ) );

		} else if ( kind === 'Long-period' ) {

			a = reach * ( 6 + 30 * random() );
			q = snow * ( 0.12 + 0.7 * random() );
			inclination = Math.acos( 1 - 2 * random() );
			formed = system.blackbody( reach * ( 0.2 + 0.8 * random() ) );

		} else {

			// Grazes the star, a few of its own radii from its surface.
			a = reach * ( 3 + 6 * random() );
			q = star.radius * SOLAR_AU * ( 1.6 + 1.6 * random() );
			inclination = ( 125 + 30 * random() ) * DEGREE;
			formed = system.blackbody( reach * ( 0.3 + 0.7 * random() ) );

		}

		a = Math.max( a, q * 1.05 );
		const e = 1 - q / a;
		const period = YEAR * Math.sqrt( a ** 3 / system.mass );
		// The first comet is near perihelion when the system opens.
		const phase = n === 0 ? ( - 0.035 + 0.085 * random() ) * Math.min( period, 1000 ) / period : random();
		const orbit = { a, e, inclination, node: random() * TURN, perihelion: random() * TURN, phase, period };
		const radius = 0.6 + 14 * random() ** 3;
		const once = kind === 'Long-period' || kind === 'Sungrazer';
		const name = once ? 'C/' + star.name + ' ' + String.fromCharCode( 65 + passing ++ ) : ++ periodic + 'P/' + star.name;
		comets.push( makeComet( system, random, { name, kind, orbit, radius, formed: clamp( formed, 18, 150 ) } ) );

	}

	return comets;

}

/**
 * Where a comet is on day days, and how strongly it glows. light: the star's
 * position, from which its distance is measured. Tail lengths are in AU.
 */
export function cometState( comet, days, light, out ) {

	orbitPosition( out.position, comet.orbit, days );
	const r = Math.max( 1e-4, out.position.distanceTo( light ) );
	const { water, volatile } = comet.reach;
	const wake = ( reach, power ) => smooth( reach / r, 0.55, 1.25 ) * ( reach / r ) ** power;
	const activity = wake( water, 2 ) + 0.25 * wake( volatile, 1.5 );
	const size = Math.sqrt( comet.radius / 5 );
	// Brightness rises with activity, far more slowly than the gas does.
	const glow = Math.min( 9, Math.sqrt( activity ) * size );
	const scale = Math.sqrt( comet.light );
	out.r = r;
	out.activity = activity;
	out.glow = glow;
	out.coma = 0.00045 * scale * Math.min( 6, glow ) ** 0.8;
	out.ion = Math.min( 2.2 * r, 0.09 * scale * glow * ( 0.6 + 0.4 * comet.glow.gas / ( comet.glow.gas + comet.glow.dustiness ) ) );
	out.dust = Math.min( 1.6 * r, 0.07 * scale * glow * ( 0.3 + comet.glow.dustiness ) ** 0.6 );
	// Sodium boils off dust grains only close to the star.
	out.sodium = Math.min( 1.2 * r, 0.05 * scale * glow ) * smooth( 0.75 * comet.light / r, 0.9, 1.6 ) * Math.min( 2, comet.glow.sodium );
	return out;

}

/** Elements by mass, largest first, for a belt or comet. */
export function smallBodySummary( body, count = 5 ) {

	return richest( body.makeup, count );

}

// A close view inside a belt. Real neighbours are millions of km apart, so
// this is a dense swarm, like the young family of a recent collision, round
// one large body and scaled to it. Units are km in a frame that orbits with
// it: x out from the star, y along the orbit, z north.

/**
 * The large body at the centre of a belt's close view, and the rocks round it.
 * Each rock drifts by Hill's equations: a guiding centre offset radially by
 * delta slides along the orbit at -1.5 n delta, plus a small epicycle and a
 * vertical bob.
 */
export function rockField( belt, count = 900 ) {

	const random = stream( belt.seed ^ 0x2f6b1c3d );
	const pick = () => {

		const u = random();
		let sum = 0;
		for ( const family of belt.families ) {

			sum += family.share;
			if ( u < sum ) return family;

		}

		return belt.families[ 0 ];

	};

	const ice = belt.kind === 'ice', trojan = belt.kind === 'trojan';
	const heroFamily = pick();
	const hero = {
		family: heroFamily, seed: Math.floor( random() * 4294967296 ),
		radius: ice ? 40 + 260 * random() ** 2 : trojan ? 20 + 130 * random() ** 2 : 15 + 100 * random() ** 2
	};
	const scale = hero.radius / 60;
	const width = 2200 * scale, length = 2200 * scale, height = 800 * scale;
	const rocks = [];
	for ( let i = 0; i < count; i ++ ) {

		// Mostly small, a few a fifth the size of the large body.
		const radius = scale * Math.min( 24, 1.4 * ( 1 - random() ) ** - 0.6 );
		const epicycle = width * 0.12 * random();
		// Crowd towards the large body, as fragments of it would.
		const u = 2 * random() - 1;
		let delta = Math.sign( u ) * Math.abs( u ) ** 1.8 * width * 0.88;
		// Keep every orbit clear of the large body.
		const clear = epicycle + hero.radius * 3 + radius;
		if ( Math.abs( delta ) < clear ) delta = Math.sign( delta || 1 ) * ( clear + random() * width * 0.1 );
		const v = 2 * random() - 1;
		const axis = [ gauss( random ), gauss( random ), gauss( random ) ];
		const norm = Math.hypot( ...axis ) || 1;
		rocks.push( {
			family: pick(), radius, delta, along: Math.sign( v ) * Math.abs( v ) ** 1.7 * length, epicycle, phase: random() * TURN,
			bob: height * ( 0.15 + 0.85 * random() ), bobPhase: random() * TURN,
			axis: axis.map( c => c / norm ), spin: TURN * 24 / ( 2 + 20 * random() ** 2 ), turn: random() * TURN,
			shade: 0.8 + 0.4 * random(), shape: Math.floor( random() * 4 )
		} );

	}

	return { hero, rocks, width, length, height };

}

/**
 * Where a rock is on day days, in km from the large body. n is the orbit's
 * mean motion in radians a day. Rocks that drift past the end of the field
 * come back in at the other; fade says how far they are from that seam.
 */
export function rockAt( rock, n, days, field, out ) {

	const t = n * days + rock.phase;
	const along = rock.along - 1.5 * n * rock.delta * days - 2 * rock.epicycle * Math.sin( t );
	const span = 2 * field.length;
	const y = along - span * Math.floor( ( along + field.length ) / span );
	out.x = rock.delta + rock.epicycle * Math.cos( t );
	out.y = y;
	out.z = rock.bob * Math.cos( n * days + rock.bobPhase );
	out.fade = smooth( field.length - Math.abs( y ), 0, field.length * 0.15 );
	return out;

}

/**
 * A point that orbits inside a belt, for the camera to follow: on its
 * middle orbit, or at a giant's Lagrange point for Trojans. towards: the
 * angle round the star that the point should be at on day days.
 */
export function beltAnchor( belt, system, days, towards ) {

	if ( belt.kind === 'trojan' ) {

		const period = belt.giantPeriod, rate = TURN / period;
		// Choose whichever Lagrange point is nearer the given angle.
		const angle = s => TURN * ( belt.phase + s / 6 ) - rate * days;
		const gap = s => Math.abs( Math.atan2( Math.sin( angle( s ) - towards ), Math.cos( angle( s ) - towards ) ) );
		const side = gap( 1 ) <= gap( - 1 ) ? 1 : - 1;
		return { a: belt.giantOrbit, period, phase: belt.phase + side / 6 };

	}

	const a = Math.sqrt( belt.inner * belt.outer );
	const period = system.period( a );
	return { a, period, phase: ( towards + TURN * days / period ) / TURN };

}

// Debris close to the camera: the cells and sources that AsteriaDebris draws.
const AU_M = 149597870700;

/**
 * How full a planetary ring is at r planet radii, 0 to 1, and how icy. The
 * same bands as the painted ring, gaps included, fully resolved.
 */
export function ringBand( r ) {

	const fine = Math.sin( 96 * r + 1.4 * Math.sin( 27 * r ) ) * 0.12 + Math.sin( 267 * r ) * 0.055;
	const belt = smooth( r, 1.23, 1.53 ) * ( 1 - smooth( r, 2.16, 2.24 ) );
	const gap = smooth( Math.abs( r - 1.91 ), 0.019, 0.048 );
	const outer = smooth( Math.abs( r - 2.12 ), 0.002, 0.014 );
	const ice = clamp( 0.54 + 0.35 * Math.sin( 17 * r ) + fine, 0, 1 );
	return { density: clamp( belt * gap * outer * ( 0.83 + fine + 0.095 * Math.sin( 21 * r ) ), 0, 1 ), ice };

}

function cellSeed( i, j, k, seed ) {

	let h = Math.imul( i | 0, 0x8da6b343 ) ^ Math.imul( j | 0, 0xd8163841 ) ^ Math.imul( k | 0, 0xcb1ab31f ) ^ seed;
	h = Math.imul( h ^ h >>> 15, 0x2c1b3c6d );
	h = Math.imul( h ^ h >>> 12, 0x297a2d39 );
	return ( h ^ h >>> 15 ) >>> 0;

}

/**
 * Lay out the bodies round local, the eye in a source's frame in metres.
 * Returns each as [ palette index, x, y, z, radius, seed ] relative to the
 * corner of the eye's cell.
 */
export function debrisCells( source, local ) {

	const { cell, reach, flat } = source;
	const ci = Math.floor( local.x / cell ), cj = Math.floor( local.z / cell ), ck = flat ? 0 : Math.floor( local.y / cell );
	const span = Math.ceil( reach / cell );
	const bodies = [];
	for ( let di = - span; di <= span; di ++ ) for ( let dj = - span; dj <= span; dj ++ ) for ( let dk = flat ? 0 : - span; dk <= ( flat ? 0 : span ); dk ++ ) {

		const x0 = ( ci + di ) * cell, z0 = ( cj + dj ) * cell, y0 = flat ? 0 : ( ck + dk ) * cell;
		const dx = x0 + cell / 2 - local.x, dz = z0 + cell / 2 - local.z, dy = flat ? 0 : y0 + cell / 2 - local.y;
		if ( dx * dx + dy * dy + dz * dz > ( reach + cell ) ** 2 ) continue;
		const random = stream( cellSeed( ci + di, cj + dj, ck + dk, source.seed ) );
		const here = source.at( x0 + cell / 2, y0 + cell / 2, z0 + cell / 2 );
		const count = Math.floor( here.count + random() );
		for ( let n = 0; n < count; n ++ ) {

			const x = x0 + random() * cell, z = z0 + random() * cell;
			const y = flat ? ( 2 * random() - 1 ) * source.half : y0 + random() * cell;
			const radius = source.size( random() );
			const pick = here.pick( random() );
			bodies.push( [ pick, x - ci * cell, y - ck * cell, z - cj * cell, radius, Math.floor( random() * 4294967296 ) ] );

		}

	}

	return { bodies, corner: { x: ci * cell, y: ck * cell, z: cj * cell }, key: ci + ',' + cj + ',' + ck };

}

/** A planet's ring as a debris source. ring: its tint (linear rgb), opacity and temperature. */
export function ringSource( { key, seed, radius, tint, opacity, temperature } ) {

	const icy = temperature < 200;
	// Bright water ice, ice dusted with the ring's own colour, and darker grit.
	const cream = [ 1, 0.86, 0.67 ];
	const mixTo = ( t, k ) => tint.map( ( c, i ) => c + ( cream[ i ] - c ) * t );
	const palette = icy ? [ mixTo( 0.85, 0 ).map( c => c * 0.62 ), mixTo( 0.4, 0 ).map( c => c * 0.42 ), tint.map( c => c * 0.16 ) ] :
		[ [ 0.2, 0.18, 0.16 ], [ 0.12, 0.1, 0.09 ], tint.map( c => c * 0.2 ) ];
	const cell = 250;
	return {
		key, seed, palette, cell, reach: 2000, half: 30, flat: true, unit: radius, glow: 0.35,
		inside: local => {

			const r = Math.hypot( local.x, local.z ) / radius;
			return r > 1.18 && r < 2.3 && Math.abs( local.y ) < 2000;

		},
		at( x, y, z ) {

			const band = ringBand( Math.hypot( x, z ) / radius );
			const full = 12 * Math.min( 1, 0.35 + opacity );
			return {
				count: full * band.density,
				pick: u => u < band.ice * 0.8 ? 0 : u < 0.93 ? 1 : 2
			};

		},
		// Mostly a metre or two, many the size of a car, a few of a house.
		size: u => Math.min( 30, 0.8 * ( 1 - u ) ** - 0.7 )
	};

}

/**
 * An asteroid belt as a debris source, in its system's plane with AU as the
 * unit. kinds: colours and shares of its rock where the eye is.
 */
export function beltSource( { key, seed, inner, outer, thickness, kinds } ) {

	let total = 0;
	for ( const kind of kinds ) total += kind.share;
	return {
		key, seed, palette: kinds.map( kind => kind.rgb ), cell: 42000, reach: 190000, flat: false, unit: AU_M,
		inside: local => {

			const r = Math.hypot( local.x, local.z ) / AU_M;
			return r > inner && r < outer && Math.abs( local.y ) < thickness * r * AU_M;

		},
		at: () => ( {
			count: 2.2,
			pick: u => {

				let sum = 0;
				for ( let i = 0; i < kinds.length; i ++ ) {

					sum += kinds[ i ].share / total;
					if ( u < sum ) return i;

				}

				return kinds.length - 1;

			}
		} ),
		// From boulders to bodies a few km across.
		size: u => Math.min( 3200, 25 * ( 1 - u ) ** - 0.72 )
	};

}

// Stylised belts. Real belts are nearly empty, so Realistic keeps the sparse
// field above. Stylised fills a belt you fly into with rock from pebbles to
// kilometre bodies, crowded like a planet's rings seen from inside.
export const BELT_MODES = [ 'stylised', 'realistic' ];

// Nine size levels, each four times the last, from pebbles a few cm across to
// bodies of a few km. Within a level, sizes follow a steep power law: the
// number larger than r falls as r^-3, as in a collisional cascade.
const DENSE_STEP = 4, DENSE_SLOPE = 3, DENSE_SMALLEST = 0.012;
// Each level is laid out in cells 48 of its smallest bodies across, out to 10
// cells from the camera's cell. A body at the edge of its level's reach is a
// few pixels across, so every level fills the view to the same depth in
// pixels and a field looks alike at any scale. The levels are crowded and
// short-sighted: near and middling rocks pack the view, and beyond their
// reach the haze stands in for the rest.
export const DENSE_CELL = 48, DENSE_SPAN = 10;
// How much of the sky each level covers at average density. Boulders from
// house to hill size crowd the view most, so large rocks fill the near
// field, with fewer pebbles and kilometre bodies.
const DENSE_COVER = [ 0.026, 0.031, 0.041, 0.048, 0.06, 0.066, 0.049, 0.027, 0.013 ];
// Drifts hold up to this many times the average.
export const CLUMP_PEAK = 2.7;
// A real belt is far thicker than the eye can see across. Stylised gathers
// the field round you into a thin, bright layer on the belt's plane: this
// half-thickness in metres, with soft faces, and this much more crowded
// inside. Seen along the layer it closes into a sheet that ends at a sharp
// horizon; seen across it, it is mostly black space between rocks.
export const SLAB_HALF = 4000, SLAB_EDGE = 0.025, SLAB_CROWD = 12;
// The haze of unresolved rock: e-foldings straight through the layer.
export const SLAB_DEPTH = 0.08;
/** How full the layer is at height y (m) above the belt's plane, 0 to 1. */
export const slabProfile = y => 1 - smooth( Math.abs( y ), SLAB_HALF * ( 1 - SLAB_EDGE ), SLAB_HALF );
// Mean of r² for the power law above, in units of a level's smallest radius.
const MEAN_AREA = DENSE_SLOPE / ( DENSE_SLOPE - 2 ) * ( 1 - DENSE_STEP ** ( 2 - DENSE_SLOPE ) ) / ( 1 - DENSE_STEP ** - DENSE_SLOPE );
const GOLDEN = 0x9e3779b9;

/** The k-th number of stream( seed ), without running through the others. */
export function streamAt( seed, k ) {

	const state = ( seed + Math.imul( k + 1, GOLDEN ) ) >>> 0;
	let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
	x = Math.imul( x ^ x >>> 15, 0x846ca68b );
	return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

}

/** A body's radius in metres, from a uniform number u, within its level. */
export function denseSize( level, u ) {

	return level.radius * ( 1 - u * ( 1 - DENSE_STEP ** - DENSE_SLOPE ) ) ** ( - 1 / DENSE_SLOPE );

}

/** The size levels: smallest radius, cell size (m), mean bodies per cell, slots and reach. */
export function denseLevels( seed = 0 ) {

	return DENSE_COVER.map( ( cover, index ) => {

		const radius = DENSE_SMALLEST * DENSE_STEP ** index, cell = DENSE_CELL * radius;
		// Cover = density × mean cross-section × reach.
		const mean = cover * DENSE_CELL * DENSE_CELL / ( Math.PI * DENSE_SPAN * MEAN_AREA );
		return {
			index, radius, top: radius * DENSE_STEP, cell, mean, cover,
			slots: Math.ceil( mean * crowding( CLUMP_PEAK ) * SLAB_CROWD ), reach: DENSE_SPAN * cell,
			seed: cellSeed( index, 0x51, 0x2b, seed ) // each level its own field
		};

	} );

}

// Smooth noise between hashed lattice corners, 0 to 1.
function latticeNoise( seed, x, y, z ) {

	const i = Math.floor( x ), j = Math.floor( y ), k = Math.floor( z );
	const fx = x - i, fy = y - j, fz = z - k;
	const u = fx * fx * ( 3 - 2 * fx ), v = fy * fy * ( 3 - 2 * fy ), w = fz * fz * ( 3 - 2 * fz );
	const at = ( a, b, c ) => cellSeed( i + a, j + b, k + c, seed ) / 4294967296;
	const lerp = ( a, b, t ) => a + ( b - a ) * t;
	return lerp(
		lerp( lerp( at( 0, 0, 0 ), at( 1, 0, 0 ), u ), lerp( at( 0, 1, 0 ), at( 1, 1, 0 ), u ), v ),
		lerp( lerp( at( 0, 0, 1 ), at( 1, 0, 1 ), u ), lerp( at( 0, 1, 1 ), at( 1, 1, 1 ), u ), v ), w );

}

// Drifts six km across, with finer ones on turned axes so the lattice never shows.
export const CLUMP_SCALES = [ 6000, 1700 ];
export const CLUMP_TURN = [ 0.36, 0.48, - 0.8, - 0.8, 0.6, 0, 0.48, 0.64, 0.6 ];
const turnAxes = ( x, y, z ) => [
	CLUMP_TURN[ 0 ] * x + CLUMP_TURN[ 1 ] * y + CLUMP_TURN[ 2 ] * z,
	CLUMP_TURN[ 3 ] * x + CLUMP_TURN[ 4 ] * y + CLUMP_TURN[ 5 ] * z,
	CLUMP_TURN[ 6 ] * x + CLUMP_TURN[ 7 ] * y + CLUMP_TURN[ 8 ] * z
];

// Open lanes where the noise is low, drifts where it is high. The gain
// brings the average back to 1.
export const CLUMP_GAIN = 2.7;
export const clumpShape = n => Math.min( CLUMP_PEAK, CLUMP_GAIN * smooth( n, 0.3, 0.74 ) ** 1.5 );
// The crowded layer keeps this share of its average even in an open lane,
// so drifts stand out without leaving the view bare.
export const LANE_FILL = 0.5;
/** How crowded the layer is, from the drifts' density, averaging 1. */
export const crowding = clump => LANE_FILL + ( 1 - LANE_FILL ) * clump;

/** How crowded the field is at x, y, z (m, in the field's frame), relative to its average. */
export function clumpDensity( seed, x, y, z ) {

	const [ u, v, w ] = turnAxes( x, y, z );
	const a = latticeNoise( seed, x / CLUMP_SCALES[ 0 ], y / CLUMP_SCALES[ 0 ], z / CLUMP_SCALES[ 0 ] );
	const b = latticeNoise( seed ^ 0x5bd1e995, u / CLUMP_SCALES[ 1 ], v / CLUMP_SCALES[ 1 ], w / CLUMP_SCALES[ 1 ] );
	return clumpShape( 0.62 * a + 0.38 * b );

}

// Cells this much smaller than the finest drifts take one density for all
// their bodies, worked out at their middle.
export const SHARED_CELL = CLUMP_SCALES[ 1 ] / 4;

/**
 * The bodies of one cell of one level, as [ kind, x, y, z, radius, shade,
 * qx, qy, qz, qw ] with x, y, z in metres in the field's frame. kinds:
 * cumulative shares, last 1. thin: the share of bodies drawn, 0 to 1.
 */
export function denseCell( source, level, i, j, k, { thin = 1 } = {} ) {

	const seed = cellSeed( i, j, k, level.seed ), bodies = [];
	const { cell, slots, mean } = level;
	const shared = cell < SHARED_CELL ? clumpDensity( source.seed, ( i + 0.5 ) * cell, ( j + 0.5 ) * cell, ( k + 0.5 ) * cell ) : null;
	for ( let s = 0; s < slots; s ++ ) {

		const r = n => streamAt( seed, s * 16 + n );
		const x = ( i + r( 0 ) ) * cell, y = ( j + r( 1 ) ) * cell, z = ( k + r( 2 ) ) * cell;
		// Each slot holds a body with the chance that keeps the density.
		const density = crowding( shared ?? clumpDensity( source.seed, x, y, z ) ) * source.fullness * slabProfile( y ) * SLAB_CROWD;
		if ( r( 3 ) * slots >= mean * density || r( 4 ) >= thin ) continue;
		const u = r( 6 );
		let kind = 0;
		while ( kind < source.cumulative.length - 1 && u >= source.cumulative[ kind ] ) kind ++;
		// A uniformly random turn (Shoemake).
		const a = r( 8 ), b = 2 * Math.PI * r( 9 ), c = 2 * Math.PI * r( 10 );
		const p = Math.sqrt( 1 - a ), q = Math.sqrt( a );
		bodies.push( [ kind, x, y, z, denseSize( level, r( 5 ) ), 0.8 + 0.4 * r( 7 ), p * Math.sin( b ), p * Math.cos( b ), q * Math.sin( c ), q * Math.cos( c ) ] );

	}

	return bodies;

}

/**
 * A belt in Stylised mode. Its frame turns with the belt's material, once
 * per period days, so a camera that follows the belt sees the field hold
 * still. Positions in that frame are metres; the plane's are AU.
 */
export function denseBeltSource( { key, seed, belt, kinds, period, thickness = 0.2 } ) {

	const { inner, outer, kind, gaps = [] } = belt;
	const width = outer - inner;
	const levels = denseLevels( seed );

	// Spread of the belt above its plane, as a share of the distance from the star.
	const height = kind === 'trojan' ? 0.19 : kind === 'ice' ? 0.15 : 0.13;
	const source = {
		key, seed, levels, palette: [], cumulative: [], period, kind, inner, outer, height, thickness,
		giantOrbit: belt.giantOrbit, phase: belt.phase, fullness: 1,

		/** Take the colours and shares of the belt's kinds of rock, up to eight. */
		mix( kinds ) {

			const palette = kinds.slice( 0, 8 );
			let total = 0, sum = 0;
			for ( const k of palette ) total += k.share;
			this.palette = palette.map( k => k.rgb );
			this.metal = palette.map( k => k.metal ?? 0 );
			this.cumulative = palette.map( ( k, i ) => i === palette.length - 1 ? 1 : sum += k.share / total );

		},

		/** The frame's turn on day days, radians round +Y in the sense of atan2( z, x ). */
		angle: days => - 2 * Math.PI * ( ( days / period ) % 1 ),

		/** A point in the belt's plane (AU) in the turning frame on day days, into out. */
		toFrame( x, y, z, days, out = {} ) {

			const angle = this.angle( days ), cos = Math.cos( angle ), sin = Math.sin( angle );
			out.x = x * cos + z * sin;
			out.y = y;
			out.z = z * cos - x * sin;
			return out;

		},

		inside: ( x, y, z ) => {

			const r = Math.hypot( x, z );
			return r > inner && r < outer && Math.abs( y ) < thickness * r;

		},

		/** How full the belt is at a point in its plane (AU), 0 to 1, on day days. */
		profile( x, y, z, days ) {

			const r = Math.hypot( x, z );
			if ( r <= inner || r >= outer ) return 0;
			let full = 1 - smooth( Math.abs( y ) / r, thickness * 0.7, thickness );
			if ( kind === 'trojan' ) {

				// A cloud round each Lagrange point, 60 degrees from the giant.
				const giant = 2 * Math.PI * ( belt.phase - days / belt.giantPeriod );
				const lead = Math.atan2( z, x ) - giant;
				const off = Math.abs( Math.abs( Math.atan2( Math.sin( lead ), Math.cos( lead ) ) ) - Math.PI / 3 );
				full *= Math.exp( - 0.5 * ( off / 0.28 ) ** 2 ) * Math.exp( - 0.5 * ( ( r - belt.giantOrbit ) / ( 0.07 * belt.giantOrbit ) ) ** 2 );

			} else {

				full *= smooth( r, inner, inner + width * 0.06 ) * ( 1 - smooth( r, outer - width * 0.06, outer ) );
				// The Kirkwood gaps are nearly empty.
				for ( const gap of gaps ) full *= 1 - 0.94 * Math.exp( - ( ( ( r - gap.a ) / gap.width ) ** 2 ) );

			}

			return full * Math.exp( - 0.5 * ( y / ( height * r ) ) ** 2 );

		},

		/**
		 * How strongly the belt's haze shows from a point in its plane (AU), 0
		 * to 1, on day days. It carries on past a belt's edges and fades over
		 * a belt's width or so, so the belt reads as a band from just outside.
		 * A Trojan cloud's haze stays within the cloud.
		 */
		haze( x, y, z, days ) {

			const r = Math.hypot( x, z );
			if ( kind === 'trojan' ) {

				const giant = 2 * Math.PI * ( belt.phase - days / belt.giantPeriod );
				const lead = Math.atan2( z, x ) - giant;
				const off = Math.abs( Math.abs( Math.atan2( Math.sin( lead ), Math.cos( lead ) ) ) - Math.PI / 3 );
				if ( ! this.inside( x, y, z ) ) return 0;
				return smooth( r, inner, inner + width * 0.06 ) * ( 1 - smooth( r, outer - width * 0.06, outer ) ) * ( 1 - smooth( Math.abs( y ) / r, thickness * 0.7, thickness ) ) * ( 1 - smooth( off, 0.3, 0.45 ) );

			}

			const beyond = Math.hypot( Math.max( 0, inner - r, r - outer ), Math.max( 0, Math.abs( y ) - thickness * r ) );
			return 1 - smooth( beyond, width * 0.15, width * 1.5 );

		}

	};
	source.mix( kinds );
	source.slab = SLAB_HALF;
	// Haze per metre of layer.
	source.slabFog = SLAB_DEPTH / ( 2 * SLAB_HALF );
	return source;

}

/**
 * Metres of the layer a ray passes through, from eye (x, z in AU in the
 * turning frame; y in metres above the plane) in the unit direction dir, out
 * to limit metres: inside the layer's faces and over the belt's ring.
 */
export function slabPath( source, eye, dir, limit = Infinity ) {

	const half = source.slab;
	let t0 = 0, t1 = limit;
	if ( Math.abs( dir.y ) < 1e-12 ) {

		if ( Math.abs( eye.y ) >= half ) return 0;

	} else {

		const a = ( half - eye.y ) / dir.y, b = ( - half - eye.y ) / dir.y;
		t0 = Math.max( t0, Math.min( a, b ) );
		t1 = Math.min( t1, Math.max( a, b ) );

	}

	if ( t1 <= t0 ) return 0;
	// Where the ray is within radius R of the star, in metres along it.
	const within = R => {

		const A = dir.x * dir.x + dir.z * dir.z, B = 2 * ( eye.x * dir.x + eye.z * dir.z ), C = eye.x * eye.x + eye.z * eye.z - R * R;
		if ( A < 1e-12 ) return C < 0 ? [ - Infinity, Infinity ] : null;
		const disc = B * B - 4 * A * C;
		if ( disc <= 0 ) return null;
		const q = Math.sqrt( disc );
		return [ ( - B - q ) / ( 2 * A ) * AU_M, ( - B + q ) / ( 2 * A ) * AU_M ];

	};

	const outer = within( source.outer ), inner = within( source.inner );
	if ( ! outer ) return 0;
	const o0 = Math.max( t0, outer[ 0 ] ), o1 = Math.min( t1, outer[ 1 ] );
	if ( o1 <= o0 ) return 0;
	const hole = inner ? Math.max( 0, Math.min( o1, inner[ 1 ] ) - Math.max( o0, inner[ 0 ] ) ) : 0;
	return o1 - o0 - hole;

}
