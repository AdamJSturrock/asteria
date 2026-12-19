// Physical scale ladder, optical regimes, material structures and nuclear data
// for Asteria's shrink descent: from the observable universe down to the Planck
// length. Pure JavaScript, no three.js or DOM, so node can test it directly.
import { elements } from './AsteriaElements.js';

export const PLANCK = 1.616255e-35;
export const UNIVERSE = 8.8e26;
export const LOWEST = Math.log10( PLANCK );
export const HIGHEST = Math.log10( UNIVERSE );
export const FADE = 0.6;

const AU = 149597870700;
const LIGHT_YEAR = 9.4607304725808e15;

// SI submultiples down to quecto (1e-30, added in 2022). Below 1e-31 m we switch
// to multiples of the Planck length so the smallest scales stay legible.
const SI_SMALL = [
	[ 1e-3, 'mm' ],
	[ 1e-6, 'µm' ],
	[ 1e-9, 'nm' ],
	[ 1e-12, 'pm' ],
	[ 1e-15, 'fm' ],
	[ 1e-18, 'am' ],
	[ 1e-21, 'zm' ],
	[ 1e-24, 'ym' ],
	[ 1e-27, 'rm' ]
];

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );

function smooth( v, a, b ) {

	const t = clamp( ( v - a ) / ( b - a ), 0, 1 );
	return t * t * ( 3 - 2 * t );

}

// Repeatable PRNG seeded from any mix of numbers and strings.
function hashParts( parts ) {

	let h = 2166136261 >>> 0;
	for ( const part of parts ) {

		const s = String( part ?? '' );
		for ( let i = 0; i < s.length; i ++ ) {

			h = Math.imul( h ^ s.charCodeAt( i ), 16777619 ) >>> 0;

		}

		h = Math.imul( h ^ 0x9e3779b9, 0x85ebca6b ) >>> 0;

	}

	return h >>> 0;

}

function makeRandom( seed ) {

	let state = ( seed >>> 0 ) || 1;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

// Uniform random 3D rotation matrix (Arvo 1992) so packed molecules and nuclei
// have no preferred orientation.
function randomRotation( rng ) {

	const a = 2 * Math.PI * rng();
	const b = 2 * Math.PI * rng();
	const z = rng();
	const r = Math.sqrt( z );
	const vx = Math.sin( b ) * r;
	const vy = Math.cos( b ) * r;
	const vz = Math.sqrt( 1 - z );
	const ca = Math.cos( a ), sa = Math.sin( a );
	// Householder reflection of the z-rotation matrix gives a uniform SO(3) matrix.
	const st = vx * ca - vy * sa;
	const ct = vx * sa + vy * ca;
	return [
		2 * vx * st - ca, 2 * vx * ct - sa, 2 * vx * vz,
		2 * vy * st + sa, 2 * vy * ct - ca, 2 * vy * vz,
		2 * vz * st, 2 * vz * ct, 2 * vz * vz - 1
	];

}

function rotatePoint( m, x, y, z ) {

	return [
		m[ 0 ] * x + m[ 1 ] * y + m[ 2 ] * z,
		m[ 3 ] * x + m[ 4 ] * y + m[ 5 ] * z,
		m[ 6 ] * x + m[ 7 ] * y + m[ 8 ] * z
	];

}

// Format a positive number to three significant figures without trailing decimal
// zeros or scientific notation, adding commas to integer thousands.
function formatNumber( x ) {

	if ( ! Number.isFinite( x ) || x === 0 ) return '0';
	const rounded = Number( x.toPrecision( 3 ) );
	const abs = Math.abs( rounded );
	let str;
	if ( abs >= 1e-6 && abs < 1e21 ) {

		str = String( rounded );

	} else if ( abs < 1e-6 ) {

		const exp = Math.floor( Math.log10( abs ) );
		const decimals = Math.min( 20, Math.max( 0, 2 - exp ) );
		str = rounded.toFixed( decimals ).replace( /0+$/, '' ).replace( /\.$/, '' );

	} else {

		str = rounded.toExponential( 2 );

	}

	const parts = str.split( '.' );
	parts[ 0 ] = parts[ 0 ].replace( /\B(?=(\d{3})+(?!\d))/g, ',' );
	return parts.join( '.' );

}

/**
 * Human-readable length at any scale from the Planck length to the observable
 * universe, to three significant figures. Returns ångström as `alt` in the
 * atomic and molecular range (0.1 Å to 100 Å).
 */
export function formatLength( metres ) {

	if ( ! Number.isFinite( metres ) || metres <= 0 ) {

		return { value: '0', unit: 'm', text: '0 m', alt: null };

	}

	let value, unit;
	if ( metres < 1e-31 ) {

		value = formatNumber( metres / PLANCK );
		unit = value === '1' ? 'Planck length' : 'Planck lengths';

	} else if ( metres < 1 ) {

		let matched = false;
		for ( const [ scale, prefix ] of SI_SMALL ) {

			if ( metres >= scale ) {

				value = formatNumber( metres / scale );
				unit = prefix;
				matched = true;
				break;

			}

		}

		if ( ! matched ) {

			value = formatNumber( metres / 1e-30 );
			unit = 'qm';

		}

	} else if ( metres < 1e3 ) {

		value = formatNumber( metres );
		unit = 'm';

	} else if ( metres < 1e11 ) {

		value = formatNumber( metres / 1e3 );
		unit = 'km';

	} else if ( metres < 0.1 * LIGHT_YEAR ) {

		value = formatNumber( metres / AU );
		unit = 'AU';

	} else {

		const ly = metres / LIGHT_YEAR;
		if ( ly >= 1e12 ) {

			value = formatNumber( ly / 1e12 );
			unit = 'trillion light-years';

		} else if ( ly >= 1e9 ) {

			value = formatNumber( ly / 1e9 );
			unit = 'billion light-years';

		} else if ( ly >= 1e6 ) {

			value = formatNumber( ly / 1e6 );
			unit = 'million light-years';

		} else {

			value = formatNumber( ly );
			unit = value === '1' ? 'light-year' : 'light-years';

		}

	}

	const alt = metres >= 1e-11 && metres <= 1e-8 ? formatNumber( metres / 1e-10 ) + ' Å' : null;
	return { value, unit, text: value + ' ' + unit, alt };

}

// Physical scale landmarks, descending by size.
export const landmarks = [
	{ id: 'observable-universe', label: 'Observable universe', metres: UNIVERSE },
	{ id: 'cosmic-web', label: 'Cosmic web filament', metres: 2e24 },
	{ id: 'milky-way', label: 'Milky Way', metres: 1e21 },
	{ id: 'solar-system', label: 'Solar System', metres: 9e12 },
	{ id: 'sun', label: 'Sun', metres: 1.3927e9 },
	{ id: 'earth', label: 'Earth', metres: 1.2742e7 },
	{ id: 'mountain', label: 'Mountain', metres: 8849 },
	{ id: 'human', label: 'Human', metres: 1.7 },
	{ id: 'ant', label: 'Ant', metres: 5e-3 },
	{ id: 'sand-grain', label: 'Grain of sand', metres: 5e-4 },
	{ id: 'hair', label: 'Hair width', metres: 7e-5 },
	{ id: 'red-blood-cell', label: 'Red blood cell', metres: 7.5e-6 },
	{ id: 'bacterium', label: 'Bacterium', metres: 1e-6 },
	{ id: 'virus', label: 'Virus', metres: 1e-7 },
	{ id: 'dna', label: 'DNA width', metres: 2e-9 },
	{ id: 'water-molecule', label: 'Water molecule', metres: 2.75e-10 },
	{ id: 'atom', label: 'Atom', metres: 1e-10 },
	{ id: 'nucleus', label: 'Nucleus', metres: 6e-15 },
	{ id: 'proton', label: 'Proton', metres: 1.68e-15 },
	{ id: 'smallest-measured', label: 'Smallest measured', metres: 1e-19 },
	{ id: 'planck-length', label: 'Planck length', metres: PLANCK }
];

// Notable scale bands for the ruler, ascending in log10(metres).
export const bands = [
	{ id: 'planck', label: 'Planck scale', top: - 33, bottom: LOWEST },
	{ id: 'unexplored', label: 'Unexplored', top: - 19, bottom: - 33 },
	{ id: 'electron', label: 'Electron view', top: Math.log10( 3.8e-7 ), bottom: Math.log10( 2e-8 ) },
	{ id: 'visible-light', label: 'Visible light', top: Math.log10( 7.5e-7 ), bottom: Math.log10( 3.8e-7 ) }
];

const LOG_4UM = Math.log10( 4e-6 );
const LOG_3UM = Math.log10( 3e-6 );
const LOG_2_1UM = Math.log10( 2.1e-6 );
const LOG_1_5UM = Math.log10( 1.5e-6 );
const LOG_750NM = Math.log10( 7.5e-7 );
const LOG_530NM = Math.log10( 5.3e-7 );
const LOG_380NM = Math.log10( 3.8e-7 );
const LOG_20NM = Math.log10( 2e-8 );
const LOG_0_3FM = Math.log10( 3e-16 );

const REGIME_LABELS = {
	world: 'Seen by light',
	macro: 'Seen by light',
	microscope: 'Light microscope',
	drain: 'Near the limit of light',
	electron: 'Smaller than light: electron view',
	labels: 'Atoms: colours are labels',
	nuclear: 'Inside a nucleus',
	'colour-charge': 'Inside a proton',
	unexplored: 'Unexplored: nothing has measured this small',
	planck: 'Planck length'
};

/**
 * Optical and representational regime at log10(view width in metres).
 * Visible light fails red first, then green, then blue as the view narrows
 * past their wavelengths; below 380 nm the view is greyscale SEM until
 * convention colours fade in below 20 nm.
 */
export function colourAt( s ) {

	let regime;
	if ( s >= - 2 ) regime = 'world';
	else if ( s >= - 4 ) regime = 'macro';
	else if ( s >= LOG_4UM ) regime = 'microscope';
	else if ( s >= LOG_380NM ) regime = 'drain';
	else if ( s >= LOG_20NM ) regime = 'electron';
	else if ( s >= - 14 ) regime = 'labels';
	else if ( s >= LOG_0_3FM ) regime = 'nuclear';
	else if ( s >= - 19 ) regime = 'colour-charge';
	else if ( s >= - 33 ) regime = 'unexplored';
	else regime = 'planck';

	const r = smooth( s, LOG_750NM, LOG_3UM );
	const g = smooth( s, LOG_530NM, LOG_2_1UM );
	const b = smooth( s, LOG_380NM, LOG_1_5UM );

	// Greyscale rises smoothly as visible channels drain away, stays 1 through
	// the entire electron regime (380 nm to 20 nm), then yields to label colours.
	const sem = 1 - ( r + g + b ) / 3;
	const intoLabels = 1 - smooth( s, - 8.3, LOG_20NM );
	const grey = sem * ( 1 - intoLabels );
	// Convention colours stay active through atoms, nuclei and quarks, then fade
	// out below 1e-19 m where no measurement reaches.
	const labels = intoLabels * smooth( s, - 20.5, - 19 );

	// Shallow optical focus peaks in the macro and light-microscope range, then
	// disappears in the electron microscope.
	const depthOfField = ( 1 - smooth( s, - 2.3, - 1.5 ) ) * smooth( s, - 6.4, - 5.5 );

	return {
		regime,
		keep: [ r, g, b ],
		grey,
		labels,
		depthOfField,
		label: REGIME_LABELS[ regime ]
	};

}

// Most abundant naturally occurring isotope (or longest-lived if no stable
// isotope exists) for Z = 1..118.
const ISOTOPES = [
	// 1-10: H..Ne
	1, 4, 7, 9, 11, 12, 14, 16, 19, 20,
	// 11-20: Na..Ca
	23, 24, 27, 28, 31, 32, 35, 40, 39, 40,
	// 21-30: Sc..Zn
	45, 48, 51, 52, 55, 56, 59, 58, 63, 64,
	// 31-40: Ga..Zr
	69, 74, 75, 80, 79, 84, 85, 88, 89, 90,
	// 41-50: Nb..Sn
	93, 98, 98, 102, 103, 106, 107, 114, 115, 120,
	// 51-60: Sb..Nd
	121, 130, 127, 132, 133, 138, 139, 140, 141, 142,
	// 61-70: Pm..Yb
	145, 152, 153, 158, 159, 164, 165, 166, 169, 174,
	// 71-80: Lu..Hg
	175, 180, 181, 184, 187, 192, 193, 195, 197, 202,
	// 81-90: Tl..Th
	205, 208, 209, 209, 210, 222, 223, 226, 227, 232,
	// 91-100: Pa..Fm
	231, 238, 237, 244, 243, 247, 247, 251, 252, 257,
	// 101-110: Md..Ds
	258, 259, 266, 267, 268, 269, 270, 277, 278, 281,
	// 111-118: Rg..Og
	282, 285, 286, 289, 290, 293, 294, 294
];

// Empirical atomic radii in picometres (Slater 1964, filled with Clementi and
// Pyykko values for noble gases and transactinides), Z = 1..118.
const ATOM_RADII = [
	// 1-10
	25, 31, 145, 105, 85, 70, 65, 60, 50, 38,
	// 11-20
	180, 150, 125, 110, 100, 100, 100, 71, 220, 180,
	// 21-30
	160, 140, 135, 140, 140, 140, 135, 135, 135, 135,
	// 31-40
	130, 125, 115, 115, 115, 88, 235, 200, 180, 155,
	// 41-50
	145, 145, 135, 130, 135, 140, 160, 155, 155, 145,
	// 51-60
	145, 140, 140, 108, 260, 215, 195, 185, 185, 185,
	// 61-70
	185, 185, 185, 180, 175, 175, 175, 175, 175, 175,
	// 71-80
	175, 155, 145, 135, 135, 130, 135, 135, 135, 150,
	// 81-90
	190, 180, 160, 190, 127, 120, 260, 215, 195, 180,
	// 91-100
	180, 175, 175, 175, 175, 176, 176, 176, 176, 176,
	// 101-110
	176, 176, 176, 157, 149, 143, 141, 134, 129, 128,
	// 111-118
	121, 122, 136, 143, 162, 175, 165, 157
];

// Jmol CPK convention colours, Z = 1..118.
const CPK_COLOURS = [
	// 1-10: H..Ne
	'#ffffff', '#d9ffff', '#cc80ff', '#c2ff00', '#ffb5b5',
	'#909090', '#3050f8', '#ff0d0d', '#90e050', '#b3e3f5',
	// 11-20: Na..Ca
	'#ab5cf2', '#8aff00', '#bfa6a6', '#f0c8a0', '#ff8000',
	'#ffff30', '#1ff01f', '#80d1e3', '#8f40d4', '#3dff00',
	// 21-30: Sc..Zn
	'#e6e6e6', '#bfc2c7', '#a6a6ab', '#8a99c7', '#9c7ac7',
	'#e06633', '#f090a0', '#50d050', '#c88033', '#7d80b0',
	// 31-40: Ga..Zr
	'#c28f8f', '#668f8f', '#bd80e3', '#ffa100', '#a62929',
	'#5cb8d1', '#702eb0', '#00ff00', '#94ffff', '#94e0e0',
	// 41-50: Nb..Sn
	'#73c2c9', '#54b5b5', '#3b9e9e', '#248f8f', '#0a7d8c',
	'#006985', '#c0c0c0', '#ffd98f', '#a67573', '#668080',
	// 51-60: Sb..Nd
	'#9e63b5', '#d47a00', '#940094', '#429eb0', '#57178f',
	'#00c900', '#70d4ff', '#ffffc7', '#d9ffc7', '#c7ffc7',
	// 61-70: Pm..Yb
	'#a3ffc7', '#8fffc7', '#61ffc7', '#45ffc7', '#30ffc7',
	'#1fffc7', '#00ff9c', '#00e675', '#00d452', '#00bf38',
	// 71-80: Lu..Hg
	'#00ab24', '#4dc2ff', '#4da6ff', '#2194d6', '#267dab',
	'#266696', '#175487', '#d0d0e0', '#ffd123', '#b8b8d0',
	// 81-90: Tl..Th
	'#a6544d', '#575961', '#9e4fb5', '#ab5c00', '#754f45',
	'#428296', '#420066', '#007d00', '#70abfa', '#00baff',
	// 91-100: Pa..Fm
	'#00a1ff', '#008fff', '#0080ff', '#006bff', '#545cf2',
	'#785ce3', '#8a4fe3', '#a136d4', '#b31fd4', '#b31fba',
	// 101-110: Md..Ds
	'#b30da6', '#bd0d87', '#c70066', '#cc0059', '#d1004f',
	'#d90045', '#e00038', '#e6002e', '#eb0026', '#eb0026',
	// 111-118: Rg..Og
	'#eb0026', '#eb0026', '#eb0026', '#eb0026', '#eb0026',
	'#eb0026', '#eb0026', '#eb0026'
];

// Madelung (Aufbau) filling order: [ shellIndex (0-based), subshellCapacity ].
const AUFBAU = [
	[ 0, 2 ], [ 1, 2 ], [ 1, 6 ], [ 2, 2 ], [ 2, 6 ],
	[ 3, 2 ], [ 2, 10 ], [ 3, 6 ], [ 4, 2 ], [ 3, 10 ],
	[ 4, 6 ], [ 5, 2 ], [ 3, 14 ], [ 4, 10 ], [ 5, 6 ],
	[ 6, 2 ], [ 4, 14 ], [ 5, 10 ], [ 6, 6 ]
];

// Ground-state exceptions where half-filled or filled d/f subshells shift
// electrons between adjacent shells: Z -> [ fromShell, toShell, count ].
const SHELL_EXCEPTIONS = {
	24: [ 3, 2, 1 ], // Cr
	29: [ 3, 2, 1 ], // Cu
	41: [ 4, 3, 1 ], // Nb
	42: [ 4, 3, 1 ], // Mo
	44: [ 4, 3, 1 ], // Ru
	45: [ 4, 3, 1 ], // Rh
	46: [ 4, 3, 2 ], // Pd
	47: [ 4, 3, 1 ], // Ag
	57: [ 3, 4, 1 ], // La
	58: [ 3, 4, 1 ], // Ce
	64: [ 3, 4, 1 ], // Gd
	78: [ 5, 4, 1 ], // Pt
	79: [ 5, 4, 1 ], // Au
	89: [ 4, 5, 1 ], // Ac
	90: [ 4, 5, 2 ], // Th
	91: [ 4, 5, 1 ], // Pa
	92: [ 4, 5, 1 ], // U
	93: [ 4, 5, 1 ], // Np
	96: [ 4, 5, 1 ], // Cm
	103: [ 5, 6, 1 ] // Lr
};

function clampZ( Z ) {

	return clamp( Math.round( Z ), 1, 118 );

}

export function isotope( Z ) {

	return ISOTOPES[ clampZ( Z ) - 1 ];

}

export function atomRadius( Z ) {

	return ATOM_RADII[ clampZ( Z ) - 1 ];

}

export function cpk( Z ) {

	return CPK_COLOURS[ clampZ( Z ) - 1 ];

}

export function shells( Z ) {

	const z = clampZ( Z );
	const counts = [];
	let left = z;
	for ( const [ shell, cap ] of AUFBAU ) {

		if ( left <= 0 ) break;
		const take = Math.min( left, cap );
		counts[ shell ] = ( counts[ shell ] ?? 0 ) + take;
		left -= take;

	}

	const tweak = SHELL_EXCEPTIONS[ z ];
	if ( tweak ) {

		const [ from, to, move ] = tweak;
		counts[ from ] -= move;
		counts[ to ] = ( counts[ to ] ?? 0 ) + move;
		while ( counts.length > 0 && counts[ counts.length - 1 ] === 0 ) counts.pop();

	}

	return counts;

}

/**
 * Pack A nucleons (Z protons, A - Z neutrons) inside a sphere of radius
 * 1.2 fm * A^(1/3). No two nucleons sit closer than ~1.6 fm, and protons are
 * distributed evenly through the volume rather than clumped or pushed to the rim.
 */
export function nucleusLayout( Z, A, seed = 1 ) {

	const total = Math.max( 1, Math.round( A ?? isotope( Z ) ) );
	const protonCount = clamp( Math.round( Z ), 0, total );
	const rng = makeRandom( hashParts( [ 'nucleus', protonCount, total, seed ] ) );
	const positions = new Float32Array( total * 3 );
	const protons = new Uint8Array( total );

	if ( total === 1 ) {

		protons[ 0 ] = protonCount > 0 ? 1 : 0;
		return { positions, protons };

	}

	const radius = 1.2 * Math.cbrt( total );
	// FCC lattice with nearest-neighbour spacing 1.96 fm has equivalent sphere
	// radius ~1.083 * A^(1/3), leaving room for organic jitter while staying
	// strictly above the 1.6 fm hard-core separation.
	const spacing = 1.96;
	const a = spacing * Math.SQRT2;
	const n = Math.ceil( ( radius + a ) / a ) + 1;
	const basis = [ [ 0, 0, 0 ], [ 0.5, 0.5, 0 ], [ 0.5, 0, 0.5 ], [ 0, 0.5, 0.5 ] ];
	// Centering on a tetrahedral interstice gives a symmetric cluster for small A
	// (2 = dimer, 4 = tetrahedron, 16 = double shell).
	const ox = 0.25 * a;
	const oy = 0.25 * a;
	const oz = total === 2 ? 0 : 0.25 * a;

	const candidates = [];
	for ( let i = - n; i <= n; i ++ ) {

		for ( let j = - n; j <= n; j ++ ) {

			for ( let k = - n; k <= n; k ++ ) {

				for ( const [ bx, by, bz ] of basis ) {

					const x = ( i + bx ) * a - ox;
					const y = ( j + by ) * a - oy;
					const z = ( k + bz ) * a - oz;
					const d2 = x * x + y * y + z * z;
					candidates.push( { x, y, z, key: d2 + 1e-4 * rng() } );

				}

			}

		}

	}

	candidates.sort( ( p, q ) => p.key - q.key );
	const chosen = candidates.slice( 0, total );

	// Recenter the cluster on the origin, rotate randomly, and add small jitter
	// bounded to 0.11 fm so triangle inequality preserves >= 1.74 fm spacing.
	let cx = 0, cy = 0, cz = 0;
	for ( const p of chosen ) {

		cx += p.x;
		cy += p.y;
		cz += p.z;

	}

	cx /= total;
	cy /= total;
	cz /= total;
	const rot = randomRotation( rng );
	const pts = chosen.map( p => {

		const [ rx, ry, rz ] = rotatePoint( rot, p.x - cx, p.y - cy, p.z - cz );
		const jx = ( rng() * 2 - 1 ) * 0.11;
		const jy = ( rng() * 2 - 1 ) * 0.11;
		const jz = ( rng() * 2 - 1 ) * 0.11;
		const jLen = Math.hypot( jx, jy, jz );
		const jScale = jLen > 0.11 ? 0.11 / jLen : 1;
		return [ rx + jx * jScale, ry + jy * jScale, rz + jz * jScale ];

	} );

	// Gentle relaxation keeps every nucleon within R = 1.2 * A^(1/3) and every
	// pair separated by at least 1.66 fm.
	const minDist = 1.66;
	for ( let pass = 0; pass < 10; pass ++ ) {

		for ( let i = 0; i < total; i ++ ) {

			const p = pts[ i ];
			const r = Math.hypot( p[ 0 ], p[ 1 ], p[ 2 ] );
			if ( r > radius ) {

				const s = radius / r;
				p[ 0 ] *= s;
				p[ 1 ] *= s;
				p[ 2 ] *= s;

			}

		}

		for ( let i = 0; i < total; i ++ ) {

			for ( let j = i + 1; j < total; j ++ ) {

				const dx = pts[ j ][ 0 ] - pts[ i ][ 0 ];
				const dy = pts[ j ][ 1 ] - pts[ i ][ 1 ];
				const dz = pts[ j ][ 2 ] - pts[ i ][ 2 ];
				const d = Math.hypot( dx, dy, dz ) || 1e-6;
				if ( d < minDist ) {

					const push = 0.51 * ( minDist - d ) / d;
					pts[ i ][ 0 ] -= dx * push;
					pts[ i ][ 1 ] -= dy * push;
					pts[ i ][ 2 ] -= dz * push;
					pts[ j ][ 0 ] += dx * push;
					pts[ j ][ 1 ] += dy * push;
					pts[ j ][ 2 ] += dz * push;

				}

			}

		}

	}

	for ( let i = 0; i < total; i ++ ) {

		positions[ i * 3 ] = pts[ i ][ 0 ];
		positions[ i * 3 + 1 ] = pts[ i ][ 1 ];
		positions[ i * 3 + 2 ] = pts[ i ][ 2 ];

	}

	// Spread protons evenly across radial shells first, then swap only within
	// comparable radii to reduce proton-proton clumping without pushing them all
	// to the outer surface.
	const radii = pts.map( p => Math.hypot( p[ 0 ], p[ 1 ], p[ 2 ] ) );
	const order = Array.from( { length: total }, ( _, i ) => i ).sort( ( i, j ) => radii[ i ] - radii[ j ] );
	for ( let k = 0; k < total; k ++ ) {

		if ( Math.floor( ( k + 1 ) * protonCount / total ) > Math.floor( k * protonCount / total ) ) {

			protons[ order[ k ] ] = 1;

		}

	}

	if ( protonCount > 0 && protonCount < total ) {

		const energyAt = ( idx, skip ) => {

			let sum = 0;
			const p = pts[ idx ];
			for ( let k = 0; k < total; k ++ ) {

				if ( k === idx || k === skip || ! protons[ k ] ) continue;
				const dx = p[ 0 ] - pts[ k ][ 0 ];
				const dy = p[ 1 ] - pts[ k ][ 1 ];
				const dz = p[ 2 ] - pts[ k ][ 2 ];
				sum += 1 / ( dx * dx + dy * dy + dz * dz + 0.5 );

			}

			return sum;

		};

		// Repulsion alone walks protons out to the rim, but real nuclei carry a
		// neutron skin: on average protons sit no further out than neutrons.
		// Each swap may only spend what is left of that radial budget.
		let protonRadii = 0, allRadii = 0;
		for ( let k = 0; k < total; k ++ ) {

			allRadii += radii[ k ];
			if ( protons[ k ] ) protonRadii += radii[ k ];

		}

		const budget = protonCount * ( allRadii / total + 0.1 );

		for ( let pass = 0; pass < 4; pass ++ ) {

			let swapped = false;
			for ( let i = 0; i < total; i ++ ) {

				if ( ! protons[ i ] ) continue;
				const current = energyAt( i, - 1 );
				let best = - 1, bestGain = 1e-4;
				for ( let j = 0; j < total; j ++ ) {

					if ( protons[ j ] || Math.abs( radii[ i ] - radii[ j ] ) > 0.75 ) continue;
					if ( protonRadii - radii[ i ] + radii[ j ] > budget ) continue;
					const gain = current - energyAt( j, i );
					if ( gain > bestGain ) {

						bestGain = gain;
						best = j;

					}

				}

				if ( best >= 0 ) {

					protonRadii += radii[ best ] - radii[ i ];
					protons[ i ] = 0;
					protons[ best ] = 1;
					swapped = true;

				}

			}

			if ( ! swapped ) break;

		}

	}

	return { positions, protons };

}

export function quarks( kind ) {

	if ( kind === 'neutron' ) {

		return [
			{ flavour: 'u', charge: 2 / 3 },
			{ flavour: 'd', charge: - 1 / 3 },
			{ flavour: 'd', charge: - 1 / 3 }
		];

	}

	return [
		{ flavour: 'u', charge: 2 / 3 },
		{ flavour: 'u', charge: 2 / 3 },
		{ flavour: 'd', charge: - 1 / 3 }
	];

}

// Physical material catalog: bulk true colour, lattice class and formula unit.
export const materials = {
	quartz: {
		name: 'Quartz',
		formula: 'SiO₂',
		colour: '#d8cfc0',
		lattice: 'framework',
		atoms: [ { Z: 14, count: 1 }, { Z: 8, count: 2 } ]
	},
	feldspar: {
		name: 'Feldspar',
		formula: 'NaAlSi₃O₈',
		colour: '#d4c5b4',
		lattice: 'framework',
		atoms: [ { Z: 11, count: 1 }, { Z: 13, count: 1 }, { Z: 14, count: 3 }, { Z: 8, count: 8 } ]
	},
	olivine: {
		name: 'Olivine',
		formula: 'Mg₂SiO₄',
		colour: '#7b8c55',
		lattice: 'framework',
		atoms: [ { Z: 12, count: 2 }, { Z: 14, count: 1 }, { Z: 8, count: 4 } ]
	},
	'basalt-glass': {
		name: 'Basalt glass',
		formula: 'SiO₂·(Fe,Mg)O',
		colour: '#2e2c30',
		lattice: 'amorphous',
		atoms: [ { Z: 14, count: 2 }, { Z: 26, count: 1 }, { Z: 12, count: 1 }, { Z: 8, count: 6 } ]
	},
	hematite: {
		name: 'Hematite',
		formula: 'Fe₂O₃',
		colour: '#9e4b36',
		lattice: 'framework',
		atoms: [ { Z: 26, count: 2 }, { Z: 8, count: 3 } ]
	},
	calcite: {
		name: 'Calcite',
		formula: 'CaCO₃',
		colour: '#e4ddd2',
		lattice: 'framework',
		atoms: [ { Z: 20, count: 1 }, { Z: 6, count: 1 }, { Z: 8, count: 3 } ]
	},
	halite: {
		name: 'Halite',
		formula: 'NaCl',
		colour: '#e8e6e1',
		lattice: 'rocksalt',
		atoms: [ { Z: 11, count: 1 }, { Z: 17, count: 1 } ]
	},
	ice: {
		name: 'Water ice',
		formula: 'H₂O',
		colour: '#dcebf5',
		lattice: 'ice-ih',
		atoms: [ { Z: 1, count: 2 }, { Z: 8, count: 1 } ]
	},
	sulfur: {
		name: 'Sulfur',
		formula: 'S₈',
		colour: '#d4be46',
		lattice: 'rings',
		atoms: [ { Z: 16, count: 8 } ]
	},
	graphite: {
		name: 'Graphite',
		formula: 'C',
		colour: '#38383d',
		lattice: 'layers',
		atoms: [ { Z: 6, count: 1 } ]
	},
	iron: {
		name: 'Iron',
		formula: 'Fe',
		colour: '#7a787b',
		lattice: 'bcc',
		atoms: [ { Z: 26, count: 1 } ]
	},
	seawater: {
		name: 'Seawater',
		formula: 'H₂O',
		colour: '#285d7c',
		lattice: 'liquid',
		atoms: [ { Z: 1, count: 2 }, { Z: 8, count: 1 } ]
	},
	leaf: {
		name: 'Chlorophyll',
		formula: 'C₅₅H₇₂MgN₄O₅',
		colour: '#4b7a38',
		lattice: 'organic',
		atoms: [ { Z: 6, count: 55 }, { Z: 1, count: 72 }, { Z: 12, count: 1 }, { Z: 7, count: 4 }, { Z: 8, count: 5 } ]
	}
};

function isOxidising( air ) {

	if ( ! air ) return false;
	if ( air.oxidising !== undefined ) return Boolean( air.oxidising );
	if ( air.trace ) return false;
	const pressure = air.pressure ?? 1;
	if ( pressure < 1e-5 ) return false;
	if ( Array.isArray( air.mix ) ) {

		const share = name => air.mix.find( g => g.name === name )?.share ?? 0;
		// Methane, hydrogen or ammonia atmospheres strip oxygen from rock.
		if ( share( 'H₂' ) + share( 'CH₄' ) + share( 'NH₃' ) > 0.02 ) return false;
		return share( 'O₂' ) >= 0.0005 || share( 'CO₂' ) >= 0.1;

	}

	return ( air.O2 ?? 0 ) >= 0.0005 || ( air.CO2 ?? 0 ) >= 0.1;

}

function siteSeedParts( site ) {

	const parts = [ 'site', site.seed ?? 0, site.surface ?? '', site.biome ?? '' ];
	if ( site.x !== undefined || site.z !== undefined ) {

		parts.push( Math.round( ( site.x ?? 0 ) * 100 ), Math.round( ( site.z ?? 0 ) * 100 ) );

	}

	if ( site.position ) {

		const p = site.position;
		if ( Array.isArray( p ) ) {

			parts.push( Math.round( ( p[ 0 ] ?? 0 ) * 100 ), Math.round( ( p[ 1 ] ?? 0 ) * 100 ), Math.round( ( p[ 2 ] ?? 0 ) * 100 ) );

		} else {

			parts.push( Math.round( ( p.x ?? 0 ) * 100 ), Math.round( ( p.y ?? 0 ) * 100 ), Math.round( ( p.z ?? 0 ) * 100 ) );

		}

	}

	if ( site.lat !== undefined || site.lon !== undefined ) {

		parts.push( Math.round( ( site.lat ?? 0 ) * 1000 ), Math.round( ( site.lon ?? 0 ) * 1000 ) );

	}

	return parts;

}

function pickMaterial( site, rng ) {

	const surface = site.surface ?? 'rock';
	const biome = site.biome || (
		surface === 'ice' ? 'Snow' :
		surface === 'lava' ? 'Volcanic' :
		surface === 'desert' || surface === 'cloud' ? 'Desert' :
		surface === 'ocean' ? 'Ocean' : 'Rock'
	);
	const makeup = site.makeup ?? {};
	const layers = site.layers ?? {};
	const carbide = site.carbide ?? 0;
	const temperature = site.temperature ?? 288;
	const life = Boolean( site.life );
	const underwater = Boolean( site.underwater );

	if ( underwater || biome === 'Ocean' || biome === 'River' ) {

		const salt = biome === 'River' ? 0 : ( site.salt ?? 1 );
		return { material: 'seawater', salt, hot: false, biome };

	}

	if ( biome === 'Snow' ) return { material: 'ice', salt: 0, hot: false, biome };

	if ( biome === 'Volcanic' ) {

		return { material: 'basalt-glass', salt: 0, hot: surface === 'lava' || temperature > 700, biome };

	}

	if ( ( biome === 'Forest' || biome === 'Grassland' ) && life ) {

		return { material: 'leaf', salt: 0, hot: false, biome };

	}

	if ( biome === 'Beach' ) {

		if ( ( makeup.Ca ?? 0 ) > 0.035 ) return { material: 'calcite', salt: 0, hot: false, biome };
		// Shell sand (calcite) builds up on a share of beaches on living worlds,
		// while salt crusts (halite) form along dry shores of salty seas.
		const roll = rng();
		const saltySea = ( Boolean( site.wet ) || surface === 'earth' || surface === 'ocean' || ( layers.water ?? 0 ) > 1e-4 ) && ( site.salt ?? 1 ) > 0;
		const shellShare = life ? 0.35 : 0;
		const saltShare = saltySea && temperature >= 265 ? ( life ? 0.15 : 0.25 ) : 0;
		const material = roll < shellShare ? 'calcite' : roll < shellShare + saltShare ? 'halite' : 'quartz';
		return { material, salt: 0, hot: false, biome };

	}

	if ( biome === 'Desert' ) {

		// Salt pans (halite) form in desert basins on worlds with seas or enough
		// water to have held ancient lakes and seas (such as Mars).
		const hadWater = Boolean( site.wet ) || surface === 'earth' || surface === 'ocean' ||
			( ( layers.water ?? 0 ) > 1.2e-6 && surface !== 'cloud' && temperature < 500 );
		if ( hadWater && ( site.salt ?? 1 ) > 0 && rng() < 0.22 ) {

			return { material: 'halite', salt: 0, hot: false, biome };

		}

		const material = ( makeup.Fe ?? 0 ) >= 0.18 && isOxidising( site.air ) ? 'hematite' : 'quartz';
		return { material, salt: 0, hot: false, biome };

	}

	// Rock and any other barren biome: weight candidate minerals from the
	// planet's elemental makeup and layers, then draw deterministically.
	const weights = [];
	if ( carbide > 0.5 ) weights.push( [ 'graphite', 4 * carbide ] );
	if ( ( layers.core ?? 0 ) > 0.55 ) weights.push( [ 'iron', 4 * layers.core ] );
	if ( ( makeup.S ?? 0 ) > 0.04 ) weights.push( [ 'sulfur', 30 * makeup.S ] );
	const feld = ( makeup.Ca ?? 0 ) + ( makeup.Al ?? 0 ) + ( makeup.Na ?? 0 );
	const oliv = makeup.Mg ?? 0;
	const hem = ( makeup.Fe ?? 0 ) * ( isOxidising( site.air ) ? 1.2 : 0.45 );
	if ( feld > 0 ) weights.push( [ 'feldspar', feld * 6 ] );
	if ( oliv > 0 ) weights.push( [ 'olivine', oliv * 1.5 ] );
	if ( hem > 0 ) weights.push( [ 'hematite', hem ] );
	if ( ( makeup.Na ?? 0 ) > 0.01 && ( makeup.Cl ?? 0 ) > 0.01 ) {

		weights.push( [ 'halite', ( makeup.Na + makeup.Cl ) * 4 ] );

	}

	if ( weights.length === 0 ) {

		return { material: 'feldspar', salt: 0, hot: false, biome };

	}

	const total = weights.reduce( ( sum, entry ) => sum + entry[ 1 ], 0 );
	let pick = rng() * total;
	for ( const [ name, w ] of weights ) {

		pick -= w;
		if ( pick <= 0 ) return { material: name, salt: 0, hot: false, biome };

	}

	return { material: weights[ weights.length - 1 ][ 0 ], salt: 0, hot: false, biome };

}

// Most characteristic abundant atom to dive into for each material.
function targetElementFor( material, rng ) {

	switch ( material ) {

		case 'quartz': return 14; // Si
		case 'feldspar': return 14; // Si
		case 'olivine': return 12; // Mg
		case 'basalt-glass': return 14; // Si
		case 'hematite': return 26; // Fe
		case 'calcite': return 20; // Ca
		case 'halite': return rng() < 0.5 ? 11 : 17; // Na or Cl
		case 'ice': return 8; // O
		case 'sulfur': return 16; // S
		case 'graphite': return 6; // C
		case 'iron': return 26; // Fe
		case 'seawater': return 8; // O
		case 'leaf': return 12; // Mg in chlorophyll
		default: return 14;

	}

}

/**
 * Deterministic descent plan for one landing site: material, salinity, lava
 * heat, target atom, and the twelve ordered scale steps from the ground down
 * to the Planck length.
 */
export function descent( site = {} ) {

	const info = site ?? {};
	const rng = makeRandom( hashParts( siteSeedParts( info ) ) );
	const { material, salt, hot, biome } = pickMaterial( info, rng );
	const mat = materials[ material ];
	const Z = targetElementFor( material, rng );
	const A = isotope( Z );
	const el = elements[ Z - 1 ];
	const matName = material === 'seawater' && salt === 0 ? 'Freshwater' : mat.name;
	const matFormula = material === 'seawater' && salt > 0 ? 'H₂O · NaCl' : mat.formula;

	const surfaceLabel =
		material === 'seawater' ? ( salt === 0 ? 'River surface' : 'Sea surface' ) :
		material === 'ice' ? 'Snow and ice' :
		material === 'basalt-glass' ? ( hot ? 'Cooling lava crust' : 'Volcanic crust' ) :
		material === 'leaf' ? 'Leaves and ground' :
		material === 'halite' && biome === 'Desert' ? 'Salt pan' :
		material === 'halite' && biome === 'Beach' ? 'Salt crust' :
		material === 'calcite' && biome === 'Beach' && info.life ? 'Shell sand' :
		biome === 'Desert' || biome === 'Beach' ? 'Sand and pebbles' : 'Rock and grains';

	const grainLabel =
		material === 'seawater' ? 'Water droplet' :
		material === 'ice' ? 'Ice crystal' :
		material === 'leaf' ? 'Leaf surface' :
		material === 'basalt-glass' ? 'Volcanic glass' : matName + ' grain';

	const microscopeLabel =
		material === 'seawater' ? 'Plankton and diatoms' :
		material === 'leaf' ? 'Plant cell' :
		material === 'ice' ? 'Ice facets' :
		material === 'basalt-glass' ? 'Glass fractures' : matName + ' crystal';

	const nanoscaleLabel =
		material === 'seawater' ? 'Liquid water' :
		material === 'leaf' ? 'Chloroplast membrane' :
		material === 'basalt-glass' ? 'Amorphous silica' : matName + ' nanostructure';

	const atomMeta = { Z, A, symbol: el.symbol, name: el.name };

	const steps = [
		{ id: 'surface', top: 0.5, bottom: - 2, label: surfaceLabel },
		{ id: 'grain', top: - 2, bottom: - 4, label: grainLabel },
		{ id: 'microscope', top: - 4, bottom: - 6.3, label: microscopeLabel },
		{ id: 'nanoscale', top: - 6.3, bottom: - 8.3, label: nanoscaleLabel },
		{ id: 'molecule', top: - 8.3, bottom: - 9.3, label: matName, structure: mat.lattice, formula: matFormula, name: matName },
		{ id: 'atom', top: - 9.3, bottom: - 11.3, label: el.name + ' atom', ...atomMeta },
		{ id: 'electron-cloud', top: - 11.3, bottom: - 13.7, label: 'Electron cloud', ...atomMeta },
		{ id: 'nucleus', top: - 13.7, bottom: - 14.8, label: el.name + '-' + A + ' nucleus', ...atomMeta },
		{ id: 'nucleon', top: - 14.8, bottom: - 16.5, label: 'Proton', ...atomMeta },
		{ id: 'quark', top: - 16.5, bottom: - 19.5, label: 'Up quark', ...atomMeta },
		{ id: 'unexplored', top: - 19.5, bottom: - 33, label: 'Unexplored scale', ...atomMeta },
		{ id: 'planck', top: - 33, bottom: LOWEST, label: 'Planck length', ...atomMeta }
	];

	return {
		material,
		salt,
		hot,
		steps,
		target: { Z, A, symbol: el.symbol, name: el.name }
	};

}

// --- Crystal and molecular block generators (all coordinates in ångström) ---

function finalizeBlock( atoms, bondPairs ) {

	const n = atoms.length;
	let cx = 0, cy = 0, cz = 0;
	for ( const a of atoms ) {

		cx += a[ 0 ];
		cy += a[ 1 ];
		cz += a[ 2 ];

	}

	if ( n > 0 ) {

		cx /= n;
		cy /= n;
		cz /= n;

	}

	const positions = new Float32Array( n * 3 );
	const numbers = new Uint8Array( n );
	for ( let i = 0; i < n; i ++ ) {

		positions[ i * 3 ] = atoms[ i ][ 0 ] - cx;
		positions[ i * 3 + 1 ] = atoms[ i ][ 1 ] - cy;
		positions[ i * 3 + 2 ] = atoms[ i ][ 2 ] - cz;
		numbers[ i ] = atoms[ i ][ 3 ];

	}

	const bonds = new Uint32Array( bondPairs.length * 2 );
	for ( let i = 0; i < bondPairs.length; i ++ ) {

		const a = bondPairs[ i ][ 0 ], b = bondPairs[ i ][ 1 ];
		bonds[ i * 2 ] = a < b ? a : b;
		bonds[ i * 2 + 1 ] = a < b ? b : a;

	}

	return { positions, numbers, bonds };

}

function findBonds( atoms, rule ) {

	const pairs = [];
	const n = atoms.length;
	for ( let i = 0; i < n; i ++ ) {

		const a = atoms[ i ];
		for ( let j = i + 1; j < n; j ++ ) {

			const b = atoms[ j ];
			const dx = a[ 0 ] - b[ 0 ];
			const dy = a[ 1 ] - b[ 1 ];
			const dz = a[ 2 ] - b[ 2 ];
			const d2 = dx * dx + dy * dy + dz * dz;
			if ( rule( a[ 3 ], b[ 3 ], d2 ) ) pairs.push( [ i, j ] );

		}

	}

	return pairs;

}

// Sample a periodic lattice by generating enough cells around a seeded centre
// and taking the `count` nearest atoms.
function sampleCrystal( cellVectors, basis, count, rng, bondRule ) {

	const [ a1, a2, a3 ] = cellVectors;
	const vol = Math.abs(
		a1[ 0 ] * ( a2[ 1 ] * a3[ 2 ] - a2[ 2 ] * a3[ 1 ] ) +
		a1[ 1 ] * ( a2[ 2 ] * a3[ 0 ] - a2[ 0 ] * a3[ 2 ] ) +
		a1[ 2 ] * ( a2[ 0 ] * a3[ 1 ] - a2[ 1 ] * a3[ 0 ] )
	);
	const needVol = ( Math.max( count, basis.length ) / basis.length ) * vol;
	const radius = Math.cbrt( needVol / ( 4 * Math.PI / 3 ) );
	const l1 = Math.hypot( a1[ 0 ], a1[ 1 ], a1[ 2 ] );
	const l2 = Math.hypot( a2[ 0 ], a2[ 1 ], a2[ 2 ] );
	const l3 = Math.hypot( a3[ 0 ], a3[ 1 ], a3[ 2 ] );
	// Scale bounds slightly wider to allow for non-orthogonal hexagonal cells.
	const n1 = Math.max( 1, Math.ceil( radius * 1.6 / ( l1 * 0.85 ) ) + 1 );
	const n2 = Math.max( 1, Math.ceil( radius * 1.6 / ( l2 * 0.85 ) ) + 1 );
	const n3 = Math.max( 1, Math.ceil( radius * 1.6 / ( l3 * 0.85 ) ) + 1 );

	// Seeded fractional origin offset picks a deterministic local cut of the crystal.
	const fu = rng() - 0.5, fv = rng() - 0.5, fw = rng() - 0.5;
	const ox = fu * a1[ 0 ] + fv * a2[ 0 ] + fw * a3[ 0 ];
	const oy = fu * a1[ 1 ] + fv * a2[ 1 ] + fw * a3[ 1 ];
	const oz = fu * a1[ 2 ] + fv * a2[ 2 ] + fw * a3[ 2 ];

	const all = [];
	for ( let i = - n1; i <= n1; i ++ ) {

		for ( let j = - n2; j <= n2; j ++ ) {

			for ( let k = - n3; k <= n3; k ++ ) {

				for ( const [ u, v, w, Z ] of basis ) {

					const x = ( i + u ) * a1[ 0 ] + ( j + v ) * a2[ 0 ] + ( k + w ) * a3[ 0 ];
					const y = ( i + u ) * a1[ 1 ] + ( j + v ) * a2[ 1 ] + ( k + w ) * a3[ 1 ];
					const z = ( i + u ) * a1[ 2 ] + ( j + v ) * a2[ 2 ] + ( k + w ) * a3[ 2 ];
					const d2 = ( x - ox ) ** 2 + ( y - oy ) ** 2 + ( z - oz ) ** 2;
					all.push( [ x, y, z, Z, d2 ] );

				}

			}

		}

	}

	all.sort( ( p, q ) => p[ 4 ] - q[ 4 ] );
	const kept = all.slice( 0, Math.min( count, all.length ) );
	return finalizeBlock( kept, findBonds( kept, bondRule ) );

}

// Alpha-quartz (P3_2 2 1, a = 4.9134 Å, c = 5.4052 Å): corner-sharing SiO4
// tetrahedra with Si-O bonds of 1.604 Å and 1.613 Å (mean 1.609 Å).
function buildQuartz( count, rng ) {

	const a = 4.9134, c = 5.4052;
	const s3 = Math.sqrt( 3 );
	const cell = [ [ a, 0, 0 ], [ - 0.5 * a, 0.5 * s3 * a, 0 ], [ 0, 0, c ] ];
	const u = 0.4697, x = 0.4135, y = 0.2669, z = 0.1191;
	const basis = [
		// 3 Si
		[ u, 0, 0, 14 ],
		[ 0, u, 2 / 3, 14 ],
		[ 1 - u, 1 - u, 1 / 3, 14 ],
		// 6 O generated by 3_2 screw and 2-fold rotation about a1
		[ x, y, z, 8 ],
		[ 1 - y, x - y, z + 2 / 3, 8 ],
		[ 1 + y - x, 1 - x, z + 1 / 3, 8 ],
		[ x - y, 1 - y, 1 - z, 8 ],
		[ y, x, 2 / 3 - z, 8 ],
		[ 1 - x, 1 + y - x, 1 / 3 - z, 8 ]
	];
	const rule = ( z1, z2, d2 ) => ( ( z1 === 14 && z2 === 8 ) || ( z1 === 8 && z2 === 14 ) ) && d2 < 1.85 * 1.85;
	return sampleCrystal( cell, basis, count, rng, rule );

}

// Rock salt NaCl (Fm-3m, a = 5.64 Å): alternating Na and Cl with Na-Cl = 2.82 Å.
function buildHalite( count, rng ) {

	const a = 5.64;
	const cell = [ [ a, 0, 0 ], [ 0, a, 0 ], [ 0, 0, a ] ];
	const basis = [
		[ 0, 0, 0, 11 ], [ 0.5, 0.5, 0, 11 ], [ 0.5, 0, 0.5, 11 ], [ 0, 0.5, 0.5, 11 ],
		[ 0.5, 0, 0, 17 ], [ 0, 0.5, 0, 17 ], [ 0, 0, 0.5, 17 ], [ 0.5, 0.5, 0.5, 17 ]
	];
	const rule = ( z1, z2, d2 ) => ( ( z1 === 11 && z2 === 17 ) || ( z1 === 17 && z2 === 11 ) ) && d2 < 3.05 * 3.05;
	return sampleCrystal( cell, basis, count, rng, rule );

}

// Body-centred cubic alpha-iron (Im-3m, a = 2.87 Å): Fe-Fe = 2.485 Å.
function buildIron( count, rng ) {

	const a = 2.87;
	const cell = [ [ a, 0, 0 ], [ 0, a, 0 ], [ 0, 0, a ] ];
	const basis = [ [ 0, 0, 0, 26 ], [ 0.5, 0.5, 0.5, 26 ] ];
	const rule = ( z1, z2, d2 ) => d2 < 2.65 * 2.65;
	return sampleCrystal( cell, basis, count, rng, rule );

}

// Bernal AB graphite: hexagonal sheets with C-C = 1.42 Å and 3.35 Å layer spacing.
function buildGraphite( count, rng ) {

	const dCC = 1.42;
	const a = dCC * Math.sqrt( 3 );
	const c = 6.70;
	const cell = [ [ a, 0, 0 ], [ 0.5 * a, 0.5 * Math.sqrt( 3 ) * a, 0 ], [ 0, 0, c ] ];
	const basis = [
		[ 0, 0, 0, 6 ],
		[ 1 / 3, 1 / 3, 0, 6 ],
		[ 1 / 3, 1 / 3, 0.5, 6 ],
		[ 2 / 3, 2 / 3, 0.5, 6 ]
	];
	const rule = ( z1, z2, d2 ) => d2 < 1.62 * 1.62;
	return sampleCrystal( cell, basis, count, rng, rule );

}

// Hexagonal ice Ih (wurtzite O lattice, O-O = 2.76 Å, O-H = 0.96 Å) with
// proton disorder generated by directed loop flips that strictly preserve the
// Bernal-Fowler ice rules (two covalent H per O, one H per O-O edge).
function buildIce( count, rng ) {

	const dOO = 2.76, dOH = 0.96;
	const a = dOO * Math.sqrt( 8 / 3 );
	const c = dOO * ( 8 / 3 );
	const s3 = Math.sqrt( 3 );
	const nO = Math.max( 4, Math.round( count / 3 ) );
	const radius = Math.cbrt( nO * 32.4 / ( 4 * Math.PI / 3 ) );
	const nx = Math.max( 3, Math.ceil( radius * 2.8 / ( a * 0.866 ) ) );
	const ny = nx;
	const nz = Math.max( 3, Math.ceil( radius * 2.8 / c ) );

	const fracO = [
		[ 1 / 3, 2 / 3, 1 / 16 ],
		[ 1 / 3, 2 / 3, 7 / 16 ],
		[ 2 / 3, 1 / 3, 9 / 16 ],
		[ 2 / 3, 1 / 3, 15 / 16 ]
	];

	// Place the hexagonal basal plane in XZ with a gentle 22° tilt toward +Z so
	// the default micro view looks ~15° off the c-axis: open hexagonal rings read
	// immediately while the chair puckering and bilayer bridges stay clear in 3D.
	const tilt = 22 * Math.PI / 180;
	const ct = Math.cos( tilt ), st = Math.sin( tilt );
	const toCart = ( u, v, w ) => {

		const bx = ( u - 0.5 * v ) * a;
		const by = w * c;
		const bz = 0.5 * s3 * v * a;
		return [ bx, by * ct - bz * st, by * st + bz * ct ];

	};

	const wrap = ( i, m ) => ( ( i % m ) + m ) % m;
	const idxOf = ( ix, iy, iz, k ) => ( ( wrap( ix, nx ) * ny + wrap( iy, ny ) ) * nz + wrap( iz, nz ) ) * 4 + k;

	const totalO = nx * ny * nz * 4;
	const oPos = new Array( totalO );
	const out = Array.from( { length: totalO }, () => [] );
	const edges = [];

	function addEdge( from, to, du, dv, dw ) {

		const [ dx, dy, dz ] = toCart( du, dv, dw );
		const id = edges.length;
		edges.push( { from, to, dx, dy, dz } );
		out[ from ].push( id );

	}

	// Build a valid proton-ordered ice XI state first: every oxygen has exactly
	// two outgoing and two incoming tetrahedral hydrogen bonds.
	for ( let ix = 0; ix < nx; ix ++ ) {

		for ( let iy = 0; iy < ny; iy ++ ) {

			for ( let iz = 0; iz < nz; iz ++ ) {

				for ( let k = 0; k < 4; k ++ ) {

					const [ fu, fv, fw ] = fracO[ k ];
					oPos[ idxOf( ix, iy, iz, k ) ] = toCart( ix + fu, iy + fv, iz + fw );

				}

				const o1 = idxOf( ix, iy, iz, 0 );
				const o2 = idxOf( ix, iy, iz, 1 );
				const o3 = idxOf( ix, iy, iz, 2 );
				const o4 = idxOf( ix, iy, iz, 3 );
				addEdge( o1, o2, 0, 0, 3 / 8 );
				addEdge( o3, o4, 0, 0, 3 / 8 );
				addEdge( o2, o3, 1 / 3, - 1 / 3, 1 / 8 );
				addEdge( o2, idxOf( ix - 1, iy, iz, 2 ), - 2 / 3, - 1 / 3, 1 / 8 );
				addEdge( idxOf( ix, iy + 1, iz, 2 ), o2, - 1 / 3, - 2 / 3, - 1 / 8 );
				addEdge( o4, idxOf( ix, iy, iz + 1, 0 ), - 1 / 3, 1 / 3, 1 / 8 );
				addEdge( o4, idxOf( ix + 1, iy, iz + 1, 0 ), 2 / 3, 1 / 3, 1 / 8 );
				addEdge( idxOf( ix, iy - 1, iz + 1, 0 ), o4, 1 / 3, 2 / 3, - 1 / 8 );

			}

		}

	}

	// Randomise proton orientations by reversing closed directed loops (Barkema-
	// Newman algorithm), which leaves every oxygen's 2-in / 2-out rule intact.
	const flips = Math.min( 600, totalO * 3 );
	for ( let step = 0; step < flips; step ++ ) {

		let cur = Math.floor( rng() * totalO );
		const visited = new Map();
		const pathEdges = [];
		while ( ! visited.has( cur ) ) {

			visited.set( cur, pathEdges.length );
			const choices = out[ cur ];
			const eId = choices[ rng() < 0.5 ? 0 : 1 ];
			pathEdges.push( eId );
			cur = edges[ eId ].to;

		}

		const start = visited.get( cur );
		for ( let t = start; t < pathEdges.length; t ++ ) {

			const eId = pathEdges[ t ];
			const e = edges[ eId ];
			const u = e.from, w = e.to;
			const list = out[ u ];
			list.splice( list.indexOf( eId ), 1 );
			e.from = w;
			e.to = u;
			e.dx = - e.dx;
			e.dy = - e.dy;
			e.dz = - e.dz;
			out[ w ].push( eId );

		}

	}

	// Take the nO oxygens nearest the centre of the periodic supercell and attach
	// each oxygen's two covalently bonded hydrogens at exact O-H = 0.96 Å.
	const [ midX, midY, midZ ] = toCart( nx * 0.5, ny * 0.5, nz * 0.5 );
	const order = Array.from( { length: totalO }, ( _, i ) => i ).sort( ( i, j ) => {

		const aP = oPos[ i ], bP = oPos[ j ];
		const da = ( aP[ 0 ] - midX ) ** 2 + ( aP[ 1 ] - midY ) ** 2 + ( aP[ 2 ] - midZ ) ** 2;
		const db = ( bP[ 0 ] - midX ) ** 2 + ( bP[ 1 ] - midY ) ** 2 + ( bP[ 2 ] - midZ ) ** 2;
		return da - db;

	} );

	const atoms = [];
	const bondPairs = [];
	const scale = dOH / dOO;
	const chosenCount = Math.min( nO, totalO );
	for ( let i = 0; i < chosenCount; i ++ ) {

		const v = order[ i ];
		const [ ox, oy, oz ] = oPos[ v ];
		const oIndex = atoms.length;
		atoms.push( [ ox, oy, oz, 8 ] );
		for ( const eId of out[ v ] ) {

			const e = edges[ eId ];
			const hIndex = atoms.length;
			atoms.push( [ ox + e.dx * scale, oy + e.dy * scale, oz + e.dz * scale, 1 ] );
			bondPairs.push( [ oIndex, hIndex ] );

		}

	}

	return finalizeBlock( atoms, bondPairs );

}

// Cyclo-octasulfur S8 crown rings: S-S = 2.05 Å, S-S-S = 108°.
function buildSulfur( count, rng ) {

	const dSS = 2.05;
	const ringR = dSS * Math.SQRT2 * Math.sin( 54 * Math.PI / 180 );
	const ringH = 0.5 * Math.sqrt( dSS * dSS - 2 * ringR * ringR * ( 1 - Math.SQRT1_2 ) );
	const nRings = Math.max( 1, Math.round( count / 8 ) );
	// The micro camera looks down about 37° off vertical, from whatever
	// heading the ship landed on, so the crowns lie flat: from any heading
	// they read as rings only mildly foreshortened. Close-packed hexagonal
	// sheets keep every non-bonded S...S contact above van der Waals spacing
	// (> 3.4 Å), while staggered deeper sheets at 6 Å intervals show smaller
	// complete S8 crowns through the gaps without tangling into a mesh.
	const baseTilt = 0;
	const ct0 = Math.cos( baseTilt ), st0 = Math.sin( baseTilt );
	const cell = 8.3;
	const rowH = cell * Math.sqrt( 3 ) * 0.5;
	const sheetGap = 6.0;
	const sheets = 4;
	const perSheet = Math.ceil( nRings / sheets );
	const side = Math.ceil( Math.sqrt( perSheet ) / 2 ) + 2;
	const shifts = [ [ 0, 0 ], [ 1 / 3, 1 / 3 ], [ 2 / 3, 2 / 3 ], [ 0, 0 ] ];
	const centres = [];
	for ( let sheet = 0; sheet < sheets; sheet ++ ) {

		const list = [];
		const sx = shifts[ sheet ][ 0 ];
		const sy = shifts[ sheet ][ 1 ];
		for ( let iu = - side; iu <= side; iu ++ ) {

			for ( let iv = - side; iv <= side; iv ++ ) {

				const u = ( iu + sx + 0.5 * ( iv + sy ) ) * cell;
				const v = ( iv + sy ) * rowH;
				const w = - sheet * sheetGap;
				// In-plane axes (1, 0, 0) and (0, -sin, cos); sheet normal (0, cos, sin).
				const x = u;
				const y = - v * st0 + w * ct0;
				const z = v * ct0 + w * st0;
				list.push( [ x, y, z, u * u + v * v ] );

			}

		}

		list.sort( ( p, q ) => p[ 3 ] - q[ 3 ] );
		for ( let i = 0; i < perSheet && i < list.length; i ++ ) centres.push( list[ i ] );

	}

	const atoms = [];
	const bondPairs = [];
	for ( let r = 0; r < nRings && r < centres.length; r ++ ) {

		const [ cx, cy, cz ] = centres[ r ];
		const twist = rng() * Math.PI * 0.25;
		const tilt = baseTilt + ( rng() - 0.5 ) * 0.12;
		const ct = Math.cos( tilt ), st = Math.sin( tilt );
		const base = atoms.length;
		for ( let k = 0; k < 8; k ++ ) {

			const theta = k * Math.PI / 4 + twist;
			const lx = ringR * Math.cos( theta );
			const ly = ( k & 1 ? 1 : - 1 ) * ringH;
			const lz = ringR * Math.sin( theta );
			atoms.push( [ cx + lx, cy + ly * ct - lz * st, cz + ly * st + lz * ct, 16 ] );
			bondPairs.push( [ base + k, base + ( ( k + 1 ) % 8 ) ] );

		}

	}

	return finalizeBlock( atoms, bondPairs );

}

// Calcite CaCO3 (R-3c hexagonal cell, a = 4.99 Å, c = 17.06 Å): planar CO3
// triangles (C-O = 1.284 Å) alternating with Ca2+ ions (Ca-O = 2.36 Å).
function buildCalcite( count, rng ) {

	const a = 4.99, c = 17.06, dCO = 1.284;
	const s3 = Math.sqrt( 3 );
	// Orient the planar CO3 triangles nearly face-on to the default micro view
	// so carbonate triangles and alternating Ca layers both read sharply.
	const tilt = 18 * Math.PI / 180;
	const ct = Math.cos( tilt ), st = Math.sin( tilt );
	const orient = ( bx, by, bz ) => [ bx, by * ct - bz * st, by * st + bz * ct ];
	const toCart = ( u, v, w ) => orient( ( u - 0.5 * v ) * a, w * c, 0.5 * s3 * v * a );
	const shifts = [ [ 0, 0, 0 ], [ 2 / 3, 1 / 3, 1 / 3 ], [ 1 / 3, 2 / 3, 2 / 3 ] ];
	const nUnits = Math.max( 1, Math.round( count / 5 ) );
	const needVol = ( nUnits / 6 ) * ( a * a * 0.5 * s3 * c );
	const radius = Math.cbrt( needVol / ( 4 * Math.PI / 3 ) );
	const nxy = Math.max( 1, Math.ceil( radius * 1.6 / ( a * 0.85 ) ) + 1 );
	const nz = Math.max( 1, Math.ceil( radius * 1.4 / c ) + 1 );

	const [ ox, oy, oz ] = orient( ( rng() - 0.5 ) * a, ( rng() - 0.5 ) * c * 0.5, ( rng() - 0.5 ) * a );
	const groups = [];

	// Keep each CO3 triangle intact as a unit alongside its paired Ca ion.
	for ( let ix = - nxy; ix <= nxy; ix ++ ) {

		for ( let iy = - nxy; iy <= nxy; iy ++ ) {

			for ( let iz = - nz; iz <= nz; iz ++ ) {

				for ( const [ s0, s1, s2 ] of shifts ) {

					for ( const half of [ 0, 0.5 ] ) {

						const u = ix + s0, v = iy + s1, w = iz + s2 + half;
						const ca = toCart( u, v, w );
						const cxB = ( u - 0.5 * v ) * a;
						const cyB = ( w + 0.25 ) * c;
						const czB = 0.5 * s3 * v * a;
						const carb = orient( cxB, cyB, czB );
						const angle0 = half === 0 ? 0 : Math.PI / 3;
						const os = [ 0, 1, 2 ].map( k => {

							const ang = angle0 + k * 2 * Math.PI / 3;
							return orient( cxB + dCO * Math.cos( ang ), cyB, czB + dCO * Math.sin( ang ) );

						} );
						const mx = 0.5 * ( ca[ 0 ] + carb[ 0 ] );
						const my = 0.5 * ( ca[ 1 ] + carb[ 1 ] );
						const mz = 0.5 * ( ca[ 2 ] + carb[ 2 ] );
						const d2 = ( mx - ox ) ** 2 + ( my - oy ) ** 2 + ( mz - oz ) ** 2;
						groups.push( { ca, carb, os, d2 } );

					}

				}

			}

		}

	}

	groups.sort( ( p, q ) => p.d2 - q.d2 );
	const atoms = [];
	const bondPairs = [];
	for ( let g = 0; g < Math.min( nUnits, groups.length ); g ++ ) {

		const { ca, carb, os } = groups[ g ];
		atoms.push( [ ca[ 0 ], ca[ 1 ], ca[ 2 ], 20 ] );
		const cIdx = atoms.length;
		atoms.push( [ carb[ 0 ], carb[ 1 ], carb[ 2 ], 6 ] );
		for ( const o of os ) {

			const oIdx = atoms.length;
			atoms.push( [ o[ 0 ], o[ 1 ], o[ 2 ], 8 ] );
			bondPairs.push( [ cIdx, oIdx ] );

		}

	}

	return finalizeBlock( atoms, bondPairs );

}

// Hematite Fe2O3 (corundum R-3c, a = 5.038 Å, c = 13.772 Å): Fe-O = 1.95 Å and 2.12 Å.
function buildHematite( count, rng ) {

	const a = 5.038, c = 13.772, zFe = 0.3553, xO = 0.3059;
	const s3 = Math.sqrt( 3 );
	const cell = [ [ a, 0, 0 ], [ - 0.5 * a, 0.5 * s3 * a, 0 ], [ 0, 0, c ] ];
	const shifts = [ [ 0, 0, 0 ], [ 2 / 3, 1 / 3, 1 / 3 ], [ 1 / 3, 2 / 3, 2 / 3 ] ];
	const wrap1 = v => ( ( v % 1 ) + 1 ) % 1;
	const basis = [];
	for ( const [ s0, s1, s2 ] of shifts ) {

		for ( const zf of [ zFe, - zFe, 0.5 + zFe, 0.5 - zFe ] ) {

			basis.push( [ wrap1( s0 ), wrap1( s1 ), wrap1( s2 + zf ), 26 ] );

		}

		const za = wrap1( s2 + 0.25 ), zb = wrap1( s2 + 0.75 );
		basis.push( [ wrap1( s0 + xO ), wrap1( s1 ), za, 8 ] );
		basis.push( [ wrap1( s0 ), wrap1( s1 + xO ), za, 8 ] );
		basis.push( [ wrap1( s0 - xO ), wrap1( s1 - xO ), za, 8 ] );
		basis.push( [ wrap1( s0 - xO ), wrap1( s1 ), zb, 8 ] );
		basis.push( [ wrap1( s0 ), wrap1( s1 - xO ), zb, 8 ] );
		basis.push( [ wrap1( s0 + xO ), wrap1( s1 + xO ), zb, 8 ] );

	}

	const rule = ( z1, z2, d2 ) => ( ( z1 === 26 && z2 === 8 ) || ( z1 === 8 && z2 === 26 ) ) && d2 < 2.25 * 2.25;
	return sampleCrystal( cell, basis, count, rng, rule );

}

// Olivine / forsterite Mg2SiO4 (Pbnm orthorhombic, a = 4.756, b = 10.207, c = 5.980 Å):
// isolated SiO4 tetrahedra (Si-O 1.62-1.65 Å) linked by octahedral Mg2+ (Mg-O 2.05-2.18 Å).
function buildOlivine( count, rng ) {

	const cell = [ [ 4.756, 0, 0 ], [ 0, 10.207, 0 ], [ 0, 0, 5.980 ] ];
	const wrap1 = v => ( ( v % 1 ) + 1 ) % 1;
	const basis = [
		// Mg1 (4a)
		[ 0, 0, 0, 12 ], [ 0, 0, 0.5, 12 ], [ 0.5, 0.5, 0, 12 ], [ 0.5, 0.5, 0.5, 12 ]
	];
	const add4c = ( x, y, Z ) => {

		basis.push( [ wrap1( x ), wrap1( y ), 0.25, Z ] );
		basis.push( [ wrap1( - x ), wrap1( - y ), 0.75, Z ] );
		basis.push( [ wrap1( 0.5 - x ), wrap1( 0.5 + y ), 0.25, Z ] );
		basis.push( [ wrap1( 0.5 + x ), wrap1( 0.5 - y ), 0.75, Z ] );

	};

	add4c( 0.9915, 0.2774, 12 ); // Mg2
	add4c( 0.4262, 0.0940, 14 ); // Si
	add4c( 0.7657, 0.0913, 8 ); // O1
	add4c( 0.2215, 0.4474, 8 ); // O2
	// O3 (8d)
	const ox = 0.2777, oy = 0.1628, oz = 0.0331;
	const o3 = [
		[ ox, oy, oz ], [ ox, oy, 0.5 - oz ],
		[ - ox, - oy, - oz ], [ - ox, - oy, 0.5 + oz ],
		[ 0.5 - ox, 0.5 + oy, oz ], [ 0.5 - ox, 0.5 + oy, 0.5 - oz ],
		[ 0.5 + ox, 0.5 - oy, - oz ], [ 0.5 + ox, 0.5 - oy, 0.5 + oz ]
	];
	for ( const [ x, y, z ] of o3 ) basis.push( [ wrap1( x ), wrap1( y ), wrap1( z ), 8 ] );

	const rule = ( z1, z2, d2 ) => {

		if ( ( z1 === 14 && z2 === 8 ) || ( z1 === 8 && z2 === 14 ) ) return d2 < 1.85 * 1.85;
		if ( ( z1 === 12 && z2 === 8 ) || ( z1 === 8 && z2 === 12 ) ) return d2 < 2.25 * 2.25;
		return false;

	};

	return sampleCrystal( cell, basis, count, rng, rule );

}

// Feldspar (NaAlSi3O8): stuffed tetrahedral aluminosilicate framework with
// Loewenstein Al/Si ordering (no Al-O-Al links), T-O ≈ 1.64 Å, and Na+ in the cages.
function buildFeldspar( count, rng ) {

	const a = 7.575;
	const cell = [ [ a, 0, 0 ], [ 0, a, 0 ], [ 0, 0, a ] ];
	const subB = [ [ 0.25, 0.25, 0.25 ], [ 0.25, 0.75, 0.75 ], [ 0.75, 0.25, 0.75 ], [ 0.75, 0.75, 0.25 ] ];
	const basis = [
		// 2 Al + 6 Si = 2 * AlSi3
		[ 0, 0, 0, 13 ], [ 0.5, 0.5, 0, 13 ],
		[ 0.5, 0, 0.5, 14 ], [ 0, 0.5, 0.5, 14 ],
		...subB.map( p => [ p[ 0 ], p[ 1 ], p[ 2 ], 14 ] ),
		// 2 Na in the large framework cages
		[ 0.5, 0.5, 0.5, 11 ], [ 0.75, 0.75, 0.75, 11 ]
	];
	// 16 bridging oxygens on the 16 tetrahedral bonds between subB and the FCC sublattice.
	const shifts = [ [ - 0.125, - 0.125, - 0.125 ], [ 0.125, 0.125, - 0.125 ], [ 0.125, - 0.125, 0.125 ], [ - 0.125, 0.125, 0.125 ] ];
	const wrap1 = v => ( ( v % 1 ) + 1 ) % 1;
	for ( const [ bx, by, bz ] of subB ) {

		for ( const [ dx, dy, dz ] of shifts ) {

			basis.push( [ wrap1( bx + dx ), wrap1( by + dy ), wrap1( bz + dz ), 8 ] );

		}

	}

	const rule = ( z1, z2, d2 ) => {

		const isT = z => z === 14 || z === 13;
		return ( ( isT( z1 ) && z2 === 8 ) || ( z1 === 8 && isT( z2 ) ) ) && d2 < 1.85 * 1.85;

	};

	return sampleCrystal( cell, basis, count, rng, rule );

}

// Random point uniformly inside a sphere of radius R.
function randomInSphere( radius, rng ) {

	const u = Math.cbrt( rng() ) * radius;
	const cosT = 2 * rng() - 1;
	const sinT = Math.sqrt( Math.max( 0, 1 - cosT * cosT ) );
	const phi = 2 * Math.PI * rng();
	return [ u * sinT * Math.cos( phi ), u * sinT * Math.sin( phi ), u * cosT ];

}

// Amorphous basalt glass: disordered SiO4 network (Si-O = 1.62 Å) with
// network-modifying Fe and Mg cations packed at basalt density (~2.8 g/cm3).
function buildBasaltGlass( count, rng ) {

	const target = Math.max( 5, Math.round( count ) );
	const nSi = Math.max( 1, Math.round( target * 0.22 ) );
	const radius = Math.cbrt( target * 14.5 / ( 4 * Math.PI / 3 ) );
	const atoms = [];
	const bondPairs = [];
	const siBonds = [];

	// Place Si network formers with realistic Si-Si separation (>= 2.95 Å).
	for ( let i = 0; i < nSi; i ++ ) {

		let best = null, bestD2 = - 1;
		for ( let attempt = 0; attempt < 80; attempt ++ ) {

			const p = randomInSphere( radius * ( 1 + 0.01 * Math.floor( attempt / 25 ) ), rng );
			let minD2 = Infinity;
			for ( const a of atoms ) {

				const d2 = ( p[ 0 ] - a[ 0 ] ) ** 2 + ( p[ 1 ] - a[ 1 ] ) ** 2 + ( p[ 2 ] - a[ 2 ] ) ** 2;
				if ( d2 < minD2 ) minD2 = d2;

			}

			if ( minD2 >= 2.95 * 2.95 ) {

				best = p;
				break;

			}

			if ( minD2 > bestD2 ) {

				bestD2 = minD2;
				best = p;

			}

		}

		atoms.push( [ best[ 0 ], best[ 1 ], best[ 2 ], 14 ] );
		siBonds.push( [] );

	}

	const dSiO = 1.62;
	// Bridge neighbouring silicons with bent Si-O-Si oxygens at exact 1.62 Å.
	for ( let i = 0; i < nSi; i ++ ) {

		for ( let j = i + 1; j < nSi; j ++ ) {

			if ( siBonds[ i ].length >= 4 || siBonds[ j ].length >= 4 ) continue;
			const dx = atoms[ j ][ 0 ] - atoms[ i ][ 0 ];
			const dy = atoms[ j ][ 1 ] - atoms[ i ][ 1 ];
			const dz = atoms[ j ][ 2 ] - atoms[ i ][ 2 ];
			const d = Math.hypot( dx, dy, dz );
			if ( d < 2.6 || d > 3.22 ) continue;
			const half = 0.5 * d;
			const lift = Math.sqrt( Math.max( 0, dSiO * dSiO - half * half ) );
			// Build a deterministic unit vector perpendicular to the Si-Si axis.
			const ux = dx / d, uy = dy / d, uz = dz / d;
			const rx = Math.abs( ux ) < 0.8 ? 1 : 0, ry = Math.abs( ux ) < 0.8 ? 0 : 1;
			let px = uy * 0 - uz * ry, py = uz * rx - ux * 0, pz = ux * ry - uy * rx;
			const pLen = Math.hypot( px, py, pz ) || 1;
			px /= pLen;
			py /= pLen;
			pz /= pLen;
			const qx = uy * pz - uz * py, qy = uz * px - ux * pz, qz = ux * py - uy * px;
			const ang = 2 * Math.PI * rng();
			const ca = Math.cos( ang ), sa = Math.sin( ang );
			const ox = 0.5 * ( atoms[ i ][ 0 ] + atoms[ j ][ 0 ] ) + lift * ( px * ca + qx * sa );
			const oy = 0.5 * ( atoms[ i ][ 1 ] + atoms[ j ][ 1 ] ) + lift * ( py * ca + qy * sa );
			const oz = 0.5 * ( atoms[ i ][ 2 ] + atoms[ j ][ 2 ] ) + lift * ( pz * ca + qz * sa );

			let clear = true;
			for ( let k = nSi; k < atoms.length; k ++ ) {

				const o2 = ( ox - atoms[ k ][ 0 ] ) ** 2 + ( oy - atoms[ k ][ 1 ] ) ** 2 + ( oz - atoms[ k ][ 2 ] ) ** 2;
				if ( o2 < 2.15 * 2.15 ) {

					clear = false;
					break;

				}

			}

			if ( ! clear ) continue;
			const oIdx = atoms.length;
			atoms.push( [ ox, oy, oz, 8 ] );
			bondPairs.push( [ i, oIdx ], [ j, oIdx ] );
			siBonds[ i ].push( oIdx );
			siBonds[ j ].push( oIdx );

		}

	}

	// Complete each silicon up to four tetrahedral oxygens within the atom budget.
	const maxO = Math.max( atoms.length, Math.round( target * 0.80 ) );
	const tetDirs = [ [ 1, 1, 1 ], [ 1, - 1, - 1 ], [ - 1, 1, - 1 ], [ - 1, - 1, 1 ] ].map( v => v.map( c => c / Math.sqrt( 3 ) ) );
	for ( let i = 0; i < nSi && atoms.length < maxO; i ++ ) {

		const rot = randomRotation( rng );
		for ( const dir of tetDirs ) {

			if ( siBonds[ i ].length >= 4 || atoms.length >= maxO ) break;
			const [ vx, vy, vz ] = rotatePoint( rot, dir[ 0 ], dir[ 1 ], dir[ 2 ] );
			const ox = atoms[ i ][ 0 ] + vx * dSiO;
			const oy = atoms[ i ][ 1 ] + vy * dSiO;
			const oz = atoms[ i ][ 2 ] + vz * dSiO;
			let clear = true;
			for ( let k = 0; k < atoms.length; k ++ ) {

				if ( k === i ) continue;
				const minGap = atoms[ k ][ 3 ] === 8 ? 2.15 : 1.55;
				const d2 = ( ox - atoms[ k ][ 0 ] ) ** 2 + ( oy - atoms[ k ][ 1 ] ) ** 2 + ( oz - atoms[ k ][ 2 ] ) ** 2;
				if ( d2 < minGap * minGap ) {

					clear = false;
					break;

				}

			}

			if ( ! clear ) continue;
			const oIdx = atoms.length;
			atoms.push( [ ox, oy, oz, 8 ] );
			bondPairs.push( [ i, oIdx ] );
			siBonds[ i ].push( oIdx );

		}

	}

	// Fill remaining slots with alternating Fe and Mg cations in oxygen voids.
	const nCations = Math.max( 0, target - atoms.length );
	for ( let c = 0; c < nCations; c ++ ) {

		const Z = ( c & 1 ) === 0 ? 26 : 12;
		let best = null, bestScore = - 1;
		for ( let attempt = 0; attempt < 60; attempt ++ ) {

			const p = randomInSphere( radius * 1.1, rng );
			let minD2 = Infinity;
			for ( const a of atoms ) {

				const d2 = ( p[ 0 ] - a[ 0 ] ) ** 2 + ( p[ 1 ] - a[ 1 ] ) ** 2 + ( p[ 2 ] - a[ 2 ] ) ** 2;
				if ( d2 < minD2 ) minD2 = d2;

			}

			if ( minD2 >= 1.95 * 1.95 ) {

				best = p;
				break;

			}

			if ( minD2 > bestScore ) {

				bestScore = minD2;
				best = p;

			}

		}

		const cIdx = atoms.length;
		atoms.push( [ best[ 0 ], best[ 1 ], best[ 2 ], Z ] );
		for ( let k = nSi; k < cIdx; k ++ ) {

			if ( atoms[ k ][ 3 ] !== 8 ) continue;
			const d2 = ( best[ 0 ] - atoms[ k ][ 0 ] ) ** 2 + ( best[ 1 ] - atoms[ k ][ 1 ] ) ** 2 + ( best[ 2 ] - atoms[ k ][ 2 ] ) ** 2;
			if ( d2 < 2.35 * 2.35 ) bondPairs.push( [ k, cIdx ] );

		}

	}

	return finalizeBlock( atoms, bondPairs );

}

// Local hydrogen offsets for an H2O molecule (O-H = 0.96 Å, H-O-H = 104.5°).
const H2O_HALF = 52.25 * Math.PI / 180;
const H2O_HX = 0.96 * Math.sin( H2O_HALF );
const H2O_HY = 0.96 * Math.cos( H2O_HALF );

function addWaterMolecule( atoms, bondPairs, ox, oy, oz, rng ) {

	const rot = randomRotation( rng );
	const [ h1x, h1y, h1z ] = rotatePoint( rot, H2O_HX, H2O_HY, 0 );
	const [ h2x, h2y, h2z ] = rotatePoint( rot, - H2O_HX, H2O_HY, 0 );
	const oIdx = atoms.length;
	atoms.push( [ ox, oy, oz, 8 ] );
	atoms.push( [ ox + h1x, oy + h1y, oz + h1z, 1 ] );
	atoms.push( [ ox + h2x, oy + h2y, oz + h2z, 1 ] );
	bondPairs.push( [ oIdx, oIdx + 1 ], [ oIdx, oIdx + 2 ] );

}

// Liquid water at ~1 g/cm3 (30 Å3 per H2O) with Na+ and Cl- ions at about 1
// pair per 110 water molecules, scaled by `salt` (0 for freshwater).
function buildSeawater( count, rng, salt ) {

	const target = Math.max( 3, Math.round( count ) );
	const saltScale = Math.max( 0, salt );
	const approxWaters = Math.max( 1, Math.round( target / 3 ) );
	const nPairs = saltScale > 0 ? Math.round( ( approxWaters / 110 ) * saltScale ) : 0;
	const nWaters = Math.max( 1, Math.round( ( target - 2 * nPairs ) / 3 ) );
	const nSites = nWaters + 2 * nPairs;

	const volume = nWaters * 30.0 + nPairs * 48.0;
	const radius = Math.cbrt( volume / ( 4 * Math.PI / 3 ) );
	const minSep = 2.68;
	const sites = new Array( nSites ).fill( null );

	// At one pair per 110 waters a random ion would rarely land in the few
	// hundred cubic ångström the molecule view shows, so the first Na+ and
	// Cl- sit either side of the middle with a shell of water between them,
	// as solvent-separated ions do.
	const fixed = [];
	if ( nPairs > 0 ) {

		fixed[ 0 ] = [ 3.1, 0.4, 1.2 ];
		fixed[ nPairs ] = [ - 3.5, - 0.3, - 1.6 ];

	}

	fixed.forEach( ( p, i ) => {

		sites[ i ] = p;

	} );
	for ( let i = 0; i < nSites; i ++ ) {

		if ( fixed[ i ] ) continue;
		let best = null, bestD2 = - 1;
		for ( let attempt = 0; attempt < 60; attempt ++ ) {

			const p = randomInSphere( radius, rng );
			let minD2 = Infinity;
			for ( const s of sites ) {

				if ( ! s ) continue;
				const d2 = ( p[ 0 ] - s[ 0 ] ) ** 2 + ( p[ 1 ] - s[ 1 ] ) ** 2 + ( p[ 2 ] - s[ 2 ] ) ** 2;
				if ( d2 < minD2 ) minD2 = d2;

			}

			if ( minD2 >= minSep * minSep ) {

				best = p;
				break;

			}

			if ( minD2 > bestD2 ) {

				bestD2 = minD2;
				best = p;

			}

		}

		sites[ i ] = best;

	}

	// Short steric relaxation removes any close O-O or ion-O contacts.
	for ( let pass = 0; pass < 8; pass ++ ) {

		for ( let i = 0; i < nSites; i ++ ) {

			for ( let j = i + 1; j < nSites; j ++ ) {

				const dx = sites[ j ][ 0 ] - sites[ i ][ 0 ];
				const dy = sites[ j ][ 1 ] - sites[ i ][ 1 ];
				const dz = sites[ j ][ 2 ] - sites[ i ][ 2 ];
				const d = Math.hypot( dx, dy, dz ) || 1e-6;
				if ( d < minSep ) {

					const push = 0.51 * ( minSep - d ) / d;
					sites[ i ][ 0 ] -= dx * push;
					sites[ i ][ 1 ] -= dy * push;
					sites[ i ][ 2 ] -= dz * push;
					sites[ j ][ 0 ] += dx * push;
					sites[ j ][ 1 ] += dy * push;
					sites[ j ][ 2 ] += dz * push;

				}

			}

		}

	}

	const atoms = [];
	const bondPairs = [];
	for ( let i = 0; i < nPairs; i ++ ) {

		const s = sites[ i ];
		atoms.push( [ s[ 0 ], s[ 1 ], s[ 2 ], 11 ] ); // Na+

	}

	for ( let i = 0; i < nPairs; i ++ ) {

		const s = sites[ nPairs + i ];
		atoms.push( [ s[ 0 ], s[ 1 ], s[ 2 ], 17 ] ); // Cl-

	}

	for ( let i = 2 * nPairs; i < nSites; i ++ ) {

		const s = sites[ i ];
		addWaterMolecule( atoms, bondPairs, s[ 0 ], s[ 1 ], s[ 2 ], rng );

	}

	return finalizeBlock( atoms, bondPairs );

}

// Planar chlorophyll porphyrin core (4 pyrrole rings, 4 N round a central Mg:
// Mg-N 2.05 Å, N-C 1.37 Å, C-C 1.36-1.44 Å, C-H 1.08 Å) surrounded by waters.
function buildLeaf( count, rng ) {

	const atoms = [];
	const bondPairs = [];

	// Central magnesium at the origin.
	atoms.push( [ 0, 0, 0, 12 ] );

	const rot90 = ( x, y, q ) => {

		if ( q === 0 ) return [ x, y ];
		if ( q === 1 ) return [ - y, x ];
		if ( q === 2 ) return [ - x, - y ];
		return [ y, - x ];

	};

	const pyrroles = [];
	const mesos = [];

	for ( let q = 0; q < 4; q ++ ) {

		const addXY = ( x, y, Z ) => {

			const [ rx, ry ] = rot90( x, y, q );
			const idx = atoms.length;
			atoms.push( [ rx, ry, 0, Z ] );
			return idx;

		};

		const n = addXY( 2.05, 0, 7 );
		const ca1 = addXY( 2.86, 1.10, 6 );
		const ca2 = addXY( 2.86, - 1.10, 6 );
		const cb1 = addXY( 4.24, 0.68, 6 );
		const cb2 = addXY( 4.24, - 0.68, 6 );
		const hb1 = addXY( 5.22, 1.14, 1 );
		const hb2 = addXY( 5.22, - 1.14, 1 );
		const meso = addXY( 2.43, 2.43, 6 );
		const hm = addXY( 3.194, 3.194, 1 );

		bondPairs.push(
			[ 0, n ],
			[ n, ca1 ], [ n, ca2 ],
			[ ca1, cb1 ], [ ca2, cb2 ], [ cb1, cb2 ],
			[ cb1, hb1 ], [ cb2, hb2 ],
			[ meso, hm ]
		);

		pyrroles.push( { ca1, ca2 } );
		mesos.push( meso );

	}

	// Connect each methine (meso) bridge between neighbouring pyrrole rings.
	for ( let q = 0; q < 4; q ++ ) {

		const next = ( q + 1 ) % 4;
		bondPairs.push( [ pyrroles[ q ].ca1, mesos[ q ] ], [ mesos[ q ], pyrroles[ next ].ca2 ] );

	}

	// Surround the porphyrin disc with cellular water molecules.
	const nWaters = Math.max( 0, Math.round( ( count - atoms.length ) / 3 ) );
	const ringCount = atoms.length;
	const shellR = Math.max( 6.8, Math.cbrt( ( nWaters * 30 + 380 ) / ( 4 * Math.PI / 3 ) ) );
	const waterO = [];
	for ( let w = 0; w < nWaters; w ++ ) {

		let placed = null;
		for ( let attempt = 0; attempt < 80; attempt ++ ) {

			const p = randomInSphere( shellR * ( 1 + 0.02 * Math.floor( attempt / 30 ) ), rng );
			let clear = true;
			for ( let k = 0; k < ringCount; k ++ ) {

				const d2 = ( p[ 0 ] - atoms[ k ][ 0 ] ) ** 2 + ( p[ 1 ] - atoms[ k ][ 1 ] ) ** 2 + ( p[ 2 ] - atoms[ k ][ 2 ] ) ** 2;
				if ( d2 < 2.9 * 2.9 ) {

					clear = false;
					break;

				}

			}

			if ( ! clear ) continue;
			for ( const o of waterO ) {

				const d2 = ( p[ 0 ] - o[ 0 ] ) ** 2 + ( p[ 1 ] - o[ 1 ] ) ** 2 + ( p[ 2 ] - o[ 2 ] ) ** 2;
				if ( d2 < 2.75 * 2.75 ) {

					clear = false;
					break;

				}

			}

			if ( clear ) {

				placed = p;
				break;

			}

		}

		if ( placed ) {

			waterO.push( placed );
			addWaterMolecule( atoms, bondPairs, placed[ 0 ], placed[ 1 ], placed[ 2 ], rng );

		}

	}

	return finalizeBlock( atoms, bondPairs );

}

/**
 * Build a deterministic atomic block of `material` centred on the origin, in
 * ångström. `count` is the approximate number of atoms wanted; `salt` scales
 * the Na+/Cl- concentration in seawater (0 for freshwater).
 */
export function latticeBlock( material, count = 64, seed = 1, salt = 1 ) {

	const n = Math.max( 1, Math.round( count ?? 64 ) );
	const rng = makeRandom( hashParts( [ 'lattice', material ?? 'quartz', n, seed ?? 1, salt ] ) );

	switch ( material ) {

		case 'quartz': return buildQuartz( n, rng );
		case 'halite': return buildHalite( n, rng );
		case 'ice': return buildIce( n, rng );
		case 'iron': return buildIron( n, rng );
		case 'graphite': return buildGraphite( n, rng );
		case 'sulfur': return buildSulfur( n, rng );
		case 'calcite': return buildCalcite( n, rng );
		case 'hematite': return buildHematite( n, rng );
		case 'olivine': return buildOlivine( n, rng );
		case 'feldspar': return buildFeldspar( n, rng );
		case 'basalt-glass': return buildBasaltGlass( n, rng );
		case 'seawater': return buildSeawater( n, rng, salt );
		case 'leaf': return buildLeaf( n, rng );
		default: return buildQuartz( n, rng );

	}

}
