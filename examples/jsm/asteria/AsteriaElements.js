// The periodic table, and what a planet is made of.
//
// Columns: symbol, name, standard atomic weight (or the mass number of the
// longest-lived isotope), density in g/cm3, melting and boiling point in K,
// atoms per million silicon atoms in the young Solar System, and the
// temperature in K at which half of the element has condensed from a solar
// nebula at 1e-4 bar.
//
// Abundances and condensation temperatures: K. Lodders 2003, "Solar System
// Abundances and Condensation Temperatures of the Elements", ApJ 591, 1220,
// tables 2 and 8. Weights, densities, melting and boiling points: Wikipedia,
// "List of chemical elements". Values from fermium onwards are predictions.
const table = [
	[ 'H', 'Hydrogen', 1.008, 8.988e-05, 14.01, 20.28, 24310000000.0, null ],
	[ 'He', 'Helium', 4.0026, 0.0001785, null, 4.22, 2343000000.0, null ],
	[ 'Li', 'Lithium', 6.94, 0.534, 453.69, 1560, 55.47, 1142 ],
	[ 'Be', 'Beryllium', 9.0122, 1.85, 1560, 2742, 0.7374, 1452 ],
	[ 'B', 'Boron', 10.81, 2.34, 2349, 4200, 17.32, 908 ],
	[ 'C', 'Carbon', 12.011, 2.267, 4000, 4300, 7079000, 40 ],
	[ 'N', 'Nitrogen', 14.007, 0.0012506, 63.15, 77.36, 1950000, 123 ],
	[ 'O', 'Oxygen', 15.999, 0.001429, 54.36, 90.2, 14130000.0, 180 ],
	[ 'F', 'Fluorine', 18.998, 0.001696, 53.53, 85.03, 841.1, 734 ],
	[ 'Ne', 'Neon', 20.18, 0.0009002, 24.56, 27.07, 2148000, 9.1 ],
	[ 'Na', 'Sodium', 22.99, 0.968, 370.87, 1156, 57510, 958 ],
	[ 'Mg', 'Magnesium', 24.305, 1.738, 923, 1363, 1020000, 1336 ],
	[ 'Al', 'Aluminium', 26.982, 2.7, 933.47, 2792, 84100, 1653 ],
	[ 'Si', 'Silicon', 28.085, 2.329, 1687, 3538, 1000000, 1310 ],
	[ 'P', 'Phosphorus', 30.974, 1.823, 317.3, 550, 8373, 1229 ],
	[ 'S', 'Sulfur', 32.06, 2.07, 388.36, 717.87, 444900, 664 ],
	[ 'Cl', 'Chlorine', 35.45, 0.0032, 171.6, 239.11, 5237, 948 ],
	[ 'Ar', 'Argon', 39.95, 0.001784, 83.8, 87.3, 102500, 47 ],
	[ 'K', 'Potassium', 39.098, 0.89, 336.53, 1032, 3692, 1006 ],
	[ 'Ca', 'Calcium', 40.078, 1.55, 1115, 1757, 62870, 1517 ],
	[ 'Sc', 'Scandium', 44.956, 2.985, 1814, 3109, 34.2, 1659 ],
	[ 'Ti', 'Titanium', 47.867, 4.506, 1941, 3560, 2422, 1582 ],
	[ 'V', 'Vanadium', 50.942, 6.11, 2183, 3680, 288.4, 1429 ],
	[ 'Cr', 'Chromium', 51.996, 7.15, 2180, 2944, 12860, 1296 ],
	[ 'Mn', 'Manganese', 54.938, 7.21, 1519, 2334, 9168, 1158 ],
	[ 'Fe', 'Iron', 55.845, 7.874, 1811, 3134, 838000, 1334 ],
	[ 'Co', 'Cobalt', 58.933, 8.9, 1768, 3200, 2323, 1352 ],
	[ 'Ni', 'Nickel', 58.693, 8.908, 1728, 3186, 47800, 1353 ],
	[ 'Cu', 'Copper', 63.546, 8.96, 1357.77, 2835, 527, 1037 ],
	[ 'Zn', 'Zinc', 65.38, 7.14, 692.88, 1180, 1226, 726 ],
	[ 'Ga', 'Gallium', 69.723, 5.91, 302.91, 2673, 35.97, 968 ],
	[ 'Ge', 'Germanium', 72.63, 5.323, 1211.4, 3106, 120.6, 883 ],
	[ 'As', 'Arsenic', 74.922, 5.727, 1090, 887, 6.089, 1065 ],
	[ 'Se', 'Selenium', 78.971, 4.81, 453, 958, 65.79, 697 ],
	[ 'Br', 'Bromine', 79.904, 3.1028, 265.8, 332, 11.32, 546 ],
	[ 'Kr', 'Krypton', 83.798, 0.003749, 115.79, 119.93, 55.15, 52 ],
	[ 'Rb', 'Rubidium', 85.468, 1.532, 312.46, 961, 6.572, 800 ],
	[ 'Sr', 'Strontium', 87.62, 2.64, 1050, 1655, 23.64, 1464 ],
	[ 'Y', 'Yttrium', 88.906, 4.472, 1799, 3609, 4.608, 1659 ],
	[ 'Zr', 'Zirconium', 91.224, 6.52, 2128, 4682, 11.33, 1741 ],
	[ 'Nb', 'Niobium', 92.906, 8.57, 2750, 5017, 0.7554, 1559 ],
	[ 'Mo', 'Molybdenum', 95.95, 10.28, 2896, 4912, 2.601, 1590 ],
	[ 'Tc', 'Technetium', 97, 11, 2430, 4538, 0, null ],
	[ 'Ru', 'Ruthenium', 101.07, 12.45, 2607, 4423, 1.9, 1551 ],
	[ 'Rh', 'Rhodium', 102.91, 12.41, 2237, 3968, 0.3708, 1392 ],
	[ 'Pd', 'Palladium', 106.42, 12.023, 1828.05, 3236, 1.435, 1324 ],
	[ 'Ag', 'Silver', 107.87, 10.49, 1234.93, 2435, 0.4913, 996 ],
	[ 'Cd', 'Cadmium', 112.41, 8.65, 594.22, 1040, 1.584, 652 ],
	[ 'In', 'Indium', 114.82, 7.31, 429.75, 2345, 0.181, 536 ],
	[ 'Sn', 'Tin', 118.71, 7.265, 505.08, 2875, 3.733, 704 ],
	[ 'Sb', 'Antimony', 121.76, 6.697, 903.78, 1860, 0.3292, 979 ],
	[ 'Te', 'Tellurium', 127.6, 6.24, 722.66, 1261, 4.815, 709 ],
	[ 'I', 'Iodine', 126.9, 4.933, 386.85, 457.4, 0.9975, 535 ],
	[ 'Xe', 'Xenon', 131.29, 0.005894, 161.4, 165.03, 5.391, 68 ],
	[ 'Cs', 'Caesium', 132.91, 1.93, 301.59, 944, 0.3671, 799 ],
	[ 'Ba', 'Barium', 137.33, 3.51, 1000, 2170, 4.351, 1455 ],
	[ 'La', 'Lanthanum', 138.91, 6.162, 1193, 3737, 0.4405, 1578 ],
	[ 'Ce', 'Cerium', 140.12, 6.77, 1068, 3716, 1.169, 1478 ],
	[ 'Pr', 'Praseodymium', 140.91, 6.77, 1208, 3793, 0.1737, 1582 ],
	[ 'Nd', 'Neodymium', 144.24, 7.01, 1297, 3347, 0.8355, 1602 ],
	[ 'Pm', 'Promethium', 145, 7.26, 1315, 3273, 0, null ],
	[ 'Sm', 'Samarium', 150.36, 7.52, 1345, 2067, 0.2542, 1590 ],
	[ 'Eu', 'Europium', 151.96, 5.244, 1099, 1802, 0.09513, 1356 ],
	[ 'Gd', 'Gadolinium', 157.25, 7.9, 1585, 3546, 0.3321, 1659 ],
	[ 'Tb', 'Terbium', 158.93, 8.23, 1629, 3503, 0.05907, 1659 ],
	[ 'Dy', 'Dysprosium', 162.5, 8.54, 1680, 2840, 0.3862, 1659 ],
	[ 'Ho', 'Holmium', 164.93, 8.79, 1734, 2993, 0.08986, 1659 ],
	[ 'Er', 'Erbium', 167.26, 9.066, 1802, 3141, 0.2554, 1659 ],
	[ 'Tm', 'Thulium', 168.93, 9.32, 1818, 2223, 0.037, 1659 ],
	[ 'Yb', 'Ytterbium', 173.05, 6.9, 1097, 1469, 0.2484, 1487 ],
	[ 'Lu', 'Lutetium', 174.97, 9.841, 1925, 3675, 0.03572, 1659 ],
	[ 'Hf', 'Hafnium', 178.49, 13.31, 2506, 4876, 0.1699, 1684 ],
	[ 'Ta', 'Tantalum', 180.95, 16.69, 3290, 5731, 0.02099, 1573 ],
	[ 'W', 'Tungsten', 183.84, 19.25, 3695, 6203, 0.1277, 1789 ],
	[ 'Re', 'Rhenium', 186.2, 21.02, 3459, 5869, 0.05254, 1821 ],
	[ 'Os', 'Osmium', 190.23, 22.59, 3306, 5285, 0.6738, 1812 ],
	[ 'Ir', 'Iridium', 192.22, 22.56, 2719, 4701, 0.6448, 1603 ],
	[ 'Pt', 'Platinum', 195.08, 21.45, 2041.4, 4098, 1.357, 1408 ],
	[ 'Au', 'Gold', 196.97, 19.3, 1337.33, 3129, 0.1955, 1060 ],
	[ 'Hg', 'Mercury', 200.59, 13.534, 234.43, 629.88, 0.4128, 252 ],
	[ 'Tl', 'Thallium', 204.38, 11.85, 577, 1746, 0.1845, 532 ],
	[ 'Pb', 'Lead', 207.2, 11.34, 600.61, 2022, 3.258, 727 ],
	[ 'Bi', 'Bismuth', 208.98, 9.78, 544.7, 1837, 0.1388, 746 ],
	[ 'Po', 'Polonium', 209, 9.196, 527, 1235, 0, null ],
	[ 'At', 'Astatine', 210, 8.93, 575, 610, 0, null ],
	[ 'Rn', 'Radon', 222, 0.00973, 202, 211.3, 0, null ],
	[ 'Fr', 'Francium', 223, 2.48, 281, 890, 0, null ],
	[ 'Ra', 'Radium', 226, 5.5, 973, 2010, 0, null ],
	[ 'Ac', 'Actinium', 227, 10, 1323, 3471, 0, null ],
	[ 'Th', 'Thorium', 232.04, 11.7, 2115, 5061, 0.03512, 1659 ],
	[ 'Pa', 'Protactinium', 231.04, 15.37, 1841, 4300, 0, null ],
	[ 'U', 'Uranium', 238.03, 19.1, 1405.3, 4404, 0.009306, 1610 ],
	[ 'Np', 'Neptunium', 237, 20.45, 917, 4273, 0, null ],
	[ 'Pu', 'Plutonium', 244, 19.85, 912.5, 3501, 0, null ],
	[ 'Am', 'Americium', 243, 12, 1449, 2880, 0, null ],
	[ 'Cm', 'Curium', 247, 13.51, 1613, 3383, 0, null ],
	[ 'Bk', 'Berkelium', 247, 14.78, 1259, 2900, 0, null ],
	[ 'Cf', 'Californium', 251, 15.1, 1173, 1743, 0, null ],
	[ 'Es', 'Einsteinium', 252, 8.84, 1133, 1269, 0, null ],
	[ 'Fm', 'Fermium', 257, 9.7, 1125, null, 0, null ],
	[ 'Md', 'Mendelevium', 258, 10.3, 1100, null, 0, null ],
	[ 'No', 'Nobelium', 259, 9.9, 1100, null, 0, null ],
	[ 'Lr', 'Lawrencium', 266, 14.4, 1900, null, 0, null ],
	[ 'Rf', 'Rutherfordium', 267, 17, 2400, 5800, 0, null ],
	[ 'Db', 'Dubnium', 268, 21.6, null, null, 0, null ],
	[ 'Sg', 'Seaborgium', 267, 23.5, null, null, 0, null ],
	[ 'Bh', 'Bohrium', 270, 26.5, null, null, 0, null ],
	[ 'Hs', 'Hassium', 271, 28, null, null, 0, null ],
	[ 'Mt', 'Meitnerium', 278, 27.5, null, null, 0, null ],
	[ 'Ds', 'Darmstadtium', 281, 26.5, null, null, 0, null ],
	[ 'Rg', 'Roentgenium', 282, 23, null, null, 0, null ],
	[ 'Cn', 'Copernicium', 285, 14, 283, 340, 0, null ],
	[ 'Nh', 'Nihonium', 286, 16, 700, 1400, 0, null ],
	[ 'Fl', 'Flerovium', 289, 11.4, 284, null, 0, null ],
	[ 'Mc', 'Moscovium', 290, 13.5, 700, 1400, 0, null ],
	[ 'Lv', 'Livermorium', 293, 12.9, 700, 1100, 0, null ],
	[ 'Ts', 'Tennessine', 294, 7.2, 700, 883, 0, null ],
	[ 'Og', 'Oganesson', 294, 7, 325, 450, 0, null ]
];

export const elements = table.map( ( [ symbol, name, weight, density, melting, boiling, abundance, condenses ], i ) =>
	( { number: i + 1, symbol, name, weight, density, melting, boiling, abundance, condenses } ) );
export const elementOf = Object.fromEntries( elements.map( e => [ e.symbol, e ] ) );

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );
const smooth = ( v, a, b ) => {

	const t = clamp( ( v - a ) / ( b - a ), 0, 1 );
	return t * t * ( 3 - 2 * t );

};

// Mean density of the Earth in g/cm3, and the gas constant in J/(mol K).
const EARTH = 5.514, GAS = 8.314;
const ESCAPE = 11186;

// These follow iron into the core. Everything else that condenses stays in
// the rock, or on top of it.
const coreBound = new Set( [ 'Fe', 'Ni', 'Co', 'Ru', 'Rh', 'Pd', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Mo', 'W', 'Ge', 'As', 'Sb', 'Cu', 'Ag', 'Sn', 'Te', 'Se', 'P' ] );
// Oxygen atoms bound by each atom in common minerals.
const oxides = { Mg: 1, Si: 2, Al: 1.5, Ca: 1, Na: 0.5, K: 0.5, Ti: 2, Cr: 1.5, Mn: 1, P: 2.5 };
const unbound = new Set( [ 'H', 'He', 'C', 'N', 'O', 'Ne', 'Ar', 'Kr', 'Xe' ] );

function stream( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

/** Metals and carbon in a star's birth cloud, shared by all its planets. */
export function stellarChemistry( key ) {

	const random = stream( key ^ 0x2545f491 );
	const metals = - 0.04 + 0.42 * ( random() + random() + random() - 1.5 );
	// Most stars hold about half as much carbon as oxygen. Past 0.8 there is
	// no oxygen left over for rock, and planets form from carbides instead.
	const carbon = 0.36 + 0.3 * random() + 0.4 * random() ** 9;
	return { metals, carbon };

}

/**
 * Share of a planet's mass that arrives as water.
 *
 * volatiles: 0 to 1, how much ice was scattered onto this orbit.
 * blackbody: temperature of a black sphere there, in K.
 */
export function waterShare( volatiles, blackbody ) {

	const steps = [ [ 0, 1e-8 ], [ 0.18, 1e-6 ], [ 0.28, 1.5e-4 ], [ 0.71, 0.012 ], [ 1, 0.34 ] ];
	let share = steps[ 4 ][ 1 ];
	for ( let i = 1; i < steps.length; i ++ ) {

		const [ a, low ] = steps[ i - 1 ], [ b, high ] = steps[ i ];
		if ( volatiles > b ) continue;
		share = low * ( high / low ) ** ( ( volatiles - a ) / ( b - a ) );
		break;

	}

	// Beyond the snow line ice condenses in place. Close in, starlight splits
	// the steam and the hydrogen escapes.
	const ice = 0.1 + 0.46 * volatiles;
	const cold = 1 - smooth( blackbody, 150, 205 ), hot = smooth( blackbody, 400, 760 );
	return ( share + ( ice - share ) * cold ) * ( 1 - hot ) + 1e-9;

}

// Self-compression relative to the same material at zero pressure. Fitted to
// the Moon, Mars, Venus, the Earth and a 1.5 Earth radii silicate planet.
const squeeze = radius => {

	const x = radius ** 3;
	return 1 + 0.5 * x / ( 1 + 0.35 * x );

};

// Condense a rocky or icy planet out of its star's elements.
function condense( { blackbody, volatiles, core, water, chemistry } ) {

	// Planet-building discs were hotter than starlight alone makes a planet
	// today. 1150 K at the Earth's distance reproduces its missing sodium.
	// Closer in, some planets formed hot enough to miss most of their iron.
	const heat = blackbody < 279 ? Math.max( 130, 1150 * ( blackbody / 279 ) ** 3.7 ) :
		Math.min( 1400, 1150 + ( blackbody - 279 ) * ( 0.08 + 0.24 * ( 1 - volatiles ) ) );
	const late = 0.003 + 0.03 * volatiles ** 2;
	const mass = {};
	let metal = 0, rock = 0, oxygen = 0;
	const rusted = 0.1 + 0.2 * smooth( - blackbody, - 320, - 160 ) + 0.06 * volatiles;
	const carbide = smooth( chemistry.carbon, 0.78, 0.96 );
	for ( const { symbol, weight, abundance, condenses } of elements ) {

		if ( ! abundance || unbound.has( symbol ) ) continue;
		const kept = 1 / ( 1 + Math.exp( ( heat - condenses ) / 58 ) ) * ( 1 - late ) + late;
		let m = abundance * kept * weight;
		if ( symbol === 'Fe' ) {

			oxygen += rusted * abundance * kept;
			rock += rusted * m;
			m *= rusted + ( 1 - rusted ) * core;
			metal += m - rusted * abundance * kept * weight;

		} else if ( coreBound.has( symbol ) ) {

			m *= core;
			metal += m;

		} else {

			rock += m;
			oxygen += ( oxides[ symbol ] ?? 0 ) * abundance * kept * ( 1 - 0.85 * carbide );

		}

		mass[ symbol ] = m;

	}

	// A little carbon dissolves into any planet. Around a carbon-rich star it
	// takes the place of oxygen, as silicon carbide, graphite and diamond.
	const solid = metal + rock;
	mass.C = solid * ( 0.0006 + 0.006 * volatiles + 0.17 * carbide );
	mass.N = solid * ( 2e-6 + 4e-5 * volatiles );
	mass.O = oxygen * 15.999;
	rock += mass.O + mass.C + mass.N;
	// Ice from far out carries ammonia, methane and carbon dioxide with it.
	const dry = metal + rock, ice = dry * water / ( 1 - water );
	const frost = ice * 0.16 * ( 1 - smooth( blackbody, 70, 175 ) );
	mass.H = ( ice - frost ) * 0.1119 + frost * 0.14;
	mass.O += ( ice - frost ) * 0.8881 + frost * 0.36;
	mass.C += frost * 0.36;
	mass.N += frost * 0.14;
	const total = dry + ice;
	for ( const key in mass ) mass[ key ] /= total;
	const layers = { core: metal / total, rock: rock / total, water: ice / total, gas: 0 };
	// Core metal carries sulfur and other light elements. Deep water is hot,
	// dense ice rather than the kind that floats.
	const loose = 1 / ( layers.core / 7.35 + layers.rock / ( 3.3 - 0.45 * carbide ) + layers.water / 1.25 );
	return { mass, layers, loose, carbide };

}

// Tar in the darkest meteorites and comet dust, by mass: insoluble organic
// matter, about C100 H70 N3 O12 S2 (Sephton 2002, Nat. Prod. Rep. 19, 292).
const tar = { C: 0.76, H: 0.05, O: 0.12, N: 0.03, S: 0.04 };

/**
 * An asteroid or comet, condensed like a planet but never squeezed.
 *
 * core scales the metal it kept: well above 1 for a shard of a broken core,
 * near 0 for crust whose iron sank away. water is its share of ice by mass,
 * and organics its share of tar.
 */
export function composeSmallBody( { blackbody, volatiles, core = 1, water = 0, organics = 0, chemistry } ) {

	const matter = condense( { blackbody, volatiles, core, water, chemistry } );
	const { mass, layers } = matter;
	// Carbon frozen as methane and carbon dioxide, rather than in rock or tar.
	matter.iceCarbon = layers.water * 0.16 * 0.36 * ( 1 - smooth( blackbody, 70, 175 ) ) * ( 1 - organics );
	if ( organics > 0 ) {

		for ( const key in mass ) mass[ key ] *= 1 - organics;
		for ( const key in tar ) mass[ key ] = ( mass[ key ] ?? 0 ) + organics * tar[ key ];
		for ( const key in layers ) layers[ key ] *= 1 - organics;
		layers.rock += organics;

	}

	return matter;

}

// A giant is the gas it swept up, over a core of rock and ice.
function envelope( { gas, water, blackbody, chemistry } ) {

	const seed = condense( { blackbody: Math.min( blackbody, 230 ), volatiles: 0.6, core: 1, water: 0.02, chemistry } );
	const rock = Math.max( 0.01, 1 - gas - water ), mass = {};
	for ( const key in seed.mass ) mass[ key ] = seed.mass[ key ] * rock;
	const metals = 10 ** chemistry.metals;
	mass.H = ( mass.H ?? 0 ) + gas * 0.738 + water * 0.12;
	mass.He = gas * 0.249;
	mass.O = ( mass.O ?? 0 ) + water * 0.66 + gas * 0.006 * metals;
	mass.C = ( mass.C ?? 0 ) + water * 0.16 + gas * 0.0035 * metals * ( chemistry.carbon / 0.5 );
	mass.N = ( mass.N ?? 0 ) + water * 0.06 + gas * 0.001 * metals;
	mass.Ne = gas * 0.0018;
	mass.Ar = gas * 0.0001;
	const total = Object.values( mass ).reduce( ( a, b ) => a + b, 0 );
	for ( const key in mass ) mass[ key ] /= total;
	return { mass, layers: { core: rock * seed.layers.core, rock: rock * ( 1 - seed.layers.core ), water, gas }, carbide: 0 };

}

const gases = { 'H₂': 2, 'He': 4, 'CH₄': 16, 'NH₃': 17, 'H₂O': 18, 'Na': 23, 'N₂': 28, 'O₂': 32, 'Ar': 40, 'CO₂': 44, 'SiO': 44, 'SO₂': 64 };
// Each of these freezes out of a thin atmosphere below this temperature in K.
const freezes = { 'H₂O': 215, 'NH₃': 150, 'CO₂': 148, 'SO₂': 160, 'CH₄': 62, 'N₂': 38, 'Ar': 40, 'O₂': 40 };

/**
 * The air a planet can hold on to. A gas survives for billions of years only
 * if the planet's escape speed is about six times the speed of its molecules
 * in the hot, thin air at the top.
 */
export function airOf( { surface, radius, mass, temperature, layers, carbide, seed, life } ) {

	const random = stream( seed ^ 0x6a09e667 );
	const escape = ESCAPE * Math.sqrt( mass / radius );
	const giant = surface === 'gas' || surface === 'neptune';
	const top = temperature * ( giant ? 3 : 3.9 );
	const methane = random(), sulphur = random(), depth = random(), share = random();
	// Some plants split water and release oxygen. Others, like the Earth's
	// purple bacteria, never do, and methane builds up instead.
	const oxygenic = life && random() > 0.3;
	const amounts = {};
	let pressure = 1;
	if ( surface === 'gas' ) Object.assign( amounts, { 'H₂': 0.86, 'He': 0.12 + 0.03 * share, 'CH₄': temperature < 900 ? 0.002 + 0.004 * methane : 0, 'NH₃': temperature < 250 ? 0.0003 : 0, 'H₂O': temperature > 250 ? 0.002 : 0 } );
	else if ( surface === 'neptune' ) Object.assign( amounts, { 'H₂': 0.79, 'He': 0.16 + 0.03 * share, 'CH₄': temperature < 900 ? 0.012 + 0.03 * methane : 0.0002, 'NH₃': 0.0004, 'H₂O': temperature > 250 ? 0.03 : 0 } );
	else if ( surface === 'cloud' ) {

		Object.assign( amounts, { 'CO₂': 0.965, 'N₂': 0.02 + 0.05 * share, 'SO₂': 0.0002 + 0.03 * sulphur ** 4, 'H₂O': 0.00002, 'Ar': 0.00007 } );
		pressure = 18 + 130 * depth * mass;

	} else if ( surface === 'earth' || surface === 'ocean' ) {

		// Open water draws carbon dioxide down into limestone. Plants put the
		// oxygen there. Little of it would last a million years without them.
		Object.assign( amounts, {
			'N₂': 0.68 + 0.2 * share, 'O₂': oxygenic ? 0.09 + 0.24 * depth : 0.0002, 'Ar': 0.004 + 0.012 * sulphur, 'H₂O': 0.004 + 0.02 * smooth( temperature, 240, 320 ),
			'CO₂': 0.0003 + 0.06 * share ** 8 + 0.02 * smooth( - temperature, - 262, - 236 ), 'CH₄': oxygenic ? 0.000002 + 0.0005 * methane ** 3 : 0.002 + 0.04 * methane ** 2
		} );
		pressure = ( 0.45 + 1.5 * depth * share + 0.3 * methane ) * Math.min( 2.4, mass / radius ** 2 );

	} else if ( surface === 'desert' ) {

		Object.assign( amounts, { 'CO₂': 0.5 + 0.46 * share, 'N₂': 0.03 + 0.44 * ( 1 - share ), 'Ar': 0.02, 'O₂': 0.001, 'SO₂': 0.02 * sulphur ** 5, 'H₂O': 0.0003 } );
		pressure = 0.006 * 140 ** depth * mass;

	} else if ( surface === 'ice' ) {

		Object.assign( amounts, { 'N₂': 0.95, 'CH₄': 0.006 + 0.09 * methane ** 2, 'Ar': 0.004, 'O₂': 0.01 * share, 'CO₂': 0.02 } );
		pressure = 0.00002 * 60000 ** ( depth * 0.95 ) * mass;

	} else if ( surface === 'lava' ) {

		Object.assign( amounts, { 'Na': 0.5 + 0.3 * share, 'O₂': 0.2, 'SiO': 0.12 + 0.2 * methane, 'SO₂': 0.3 * sulphur ** 2 } );
		pressure = 0.002 + 0.05 * depth;

	} else {

		Object.assign( amounts, { 'Na': 0.3, 'O₂': 0.4, 'He': 0.1, 'Ar': 0.2 } );
		pressure = 1e-14;

	}

	let total = 0;
	const held = {};
	for ( const [ name, weight ] of Object.entries( gases ) ) {

		if ( ! amounts[ name ] ) continue;
		const speed = Math.sqrt( 3 * GAS * top / ( weight / 1000 ) );
		held[ name ] = smooth( escape / speed, 4.2, 6.4 );
		const frozen = giant || ! freezes[ name ] ? 1 : smooth( temperature, freezes[ name ] - 14, freezes[ name ] + 4 );
		// An airless world still shows the atoms knocked loose by its star.
		amounts[ name ] *= surface === 'rock' || surface === 'lava' ? 1 : Math.max( 1e-9, held[ name ] * frozen );
		total += amounts[ name ];

	}

	if ( ! giant && surface !== 'rock' ) pressure *= Math.max( 1e-4, Math.min( 1, total ) );
	const mix = Object.entries( amounts ).map( ( [ name, n ] ) => ( { name, share: n / total } ) ).filter( g => g.share > 1e-7 ).sort( ( a, b ) => b.share - a.share );
	const part = name => ( mix.find( g => g.name === name )?.share ?? 0 ) * pressure;
	return {
		mix, pressure: giant ? null : pressure, escape,
		breathable: ! giant && part( 'O₂' ) > 0.12 && part( 'O₂' ) < 0.5 && part( 'CO₂' ) < 0.01 && part( 'SO₂' ) < 1e-5 && pressure < 4,
		trace: surface === 'rock'
	};

}

function blend( a, b, t ) {

	let out = 0;
	for ( const s of [ 16, 8, 0 ] ) out |= Math.round( ( a >> s & 255 ) * ( 1 - t ) + ( b >> s & 255 ) * t ) << s;
	return out;

}

/**
 * Colour of the daytime sky overhead and at the horizon, and of the thin rim
 * of air seen from space. Clear gas scatters blue, methane swallows red, and
 * dust, sulfur and haze each paint their own colour over both.
 */
export function skyOf( { surface, temperature }, air, starTemperature = 5772 ) {

	const share = name => air.mix.find( g => g.name === name )?.share ?? 0;
	let zenith = 0x2065b2, horizon = 0xb5d6ee, rim = 0x66b8ff;
	const tint = ( a, b, c, amount ) => {

		const t = clamp( amount, 0, 1 );
		zenith = blend( zenith, a, t );
		horizon = blend( horizon, b, t );
		rim = blend( rim, c, t );

	};

	const giant = surface === 'gas' || surface === 'neptune';
	// A red dwarf has little blue to scatter. A white star has plenty.
	tint( 0x55607c, 0xe9cdb0, 0xb7a9b4, 0.62 * smooth( - starTemperature, - 5200, - 2900 ) );
	tint( 0x1746c4, 0xa9cdfb, 0x5c9dff, 0.6 * smooth( starTemperature, 6500, 10500 ) );
	if ( ! giant ) tint( 0x14807c, 0xb4e6d4, 0x58dcc4, 0.85 * smooth( Math.sqrt( share( 'CH₄' ) ), 0.04, 0.2 ) );
	// Cold methane turns to orange smog in ultraviolet light, as on Titan.
	if ( ! giant && temperature < 150 ) tint( 0x8a5420, 0xe3ab62, 0xf0a552, smooth( share( 'CH₄' ) * Math.min( 1, air.pressure * 3 ), 0.002, 0.03 ) );
	if ( surface === 'desert' ) tint( 0x8a6459, 0xf1bd8e, 0xffa776, 0.95 * smooth( Math.log10( air.pressure ), - 3.2, - 1.6 ) );
	if ( surface === 'cloud' ) tint( 0x8a6459, 0xf1bd8e, 0xffdfad, 0.9 );
	tint( 0x7d7226, 0xeade8a, 0xf3e27c, smooth( share( 'SO₂' ) * Math.min( 1, air.pressure ), 0.0005, 0.02 ) );
	if ( surface === 'lava' ) tint( 0x8a4a22, 0xffb45e, 0xffa54a, 0.95 );
	if ( surface === 'gas' ) tint( 0x8a6459, 0xf1bd8e, 0xffe5bf, 1 );
	return { zenith, horizon, rim };

}

// Everything below the crust changes the look of bare ground a little.
export function groundOf( color, { mass, layers, carbide } ) {

	let hex = parseInt( color.slice( 1 ), 16 );
	hex = blend( hex, 0x2c2b30, 0.9 * smooth( carbide, 0.15, 0.6 ) );
	hex = blend( hex, 0x8d4a32, 0.5 * smooth( layers.core, 0.42, 0.72 ) );
	hex = blend( hex, 0xe6ddd0, 0.6 * smooth( ( mass.Ca ?? 0 ) + ( mass.Al ?? 0 ), 0.07, 0.2 ) );
	hex = blend( hex, 0xc9b04a, 0.45 * smooth( mass.S ?? 0, 0.045, 0.08 ) );
	return '#' + hex.toString( 16 ).padStart( 6, '0' );

}

// A name for what makes this planet unusual, or nothing.
function family( surface, { mass, layers, carbide } ) {

	if ( surface === 'ocean' ) return layers.water > 0.1 ? 'Deep ocean world' : null;
	const place = { rock: 'world', desert: 'desert world', lava: 'lava world', ice: 'ice world' }[ surface ];
	if ( ! place ) return null;
	if ( carbide > 0.5 ) return 'Carbon ' + place;
	if ( layers.core > 0.4 ) return 'Iron ' + place;
	if ( ( mass.Ca ?? 0 ) + ( mass.Al ?? 0 ) > 0.08 ) return 'Calcium ' + place;
	return null;

}

/**
 * Work out one planet from its star and orbit.
 *
 * bulk and volatiles are the planet's two draws, 0 to 1: how much metal
 * impacts left it with, and how much ice reached it. density is only given
 * for giants, whose mass is already known.
 */
export function composePlanet( { surface, radius, blackbody, temperature, volatiles, bulk, chemistry, seed, starTemperature, life, density = null } ) {

	let matter, ratio = density;
	if ( surface === 'gas' || surface === 'neptune' ) {

		// Denser giants of the same size hold less gas and more ice.
		const gas = surface === 'gas' ? clamp( 0.97 - 0.25 * ( density - 0.1 ), 0.78, 0.975 ) : clamp( 0.34 - 0.36 * density, 0.015, 0.3 );
		matter = envelope( { gas, water: surface === 'gas' ? ( 1 - gas ) * 0.4 : ( 1 - gas ) * 0.62, blackbody, chemistry } );

	} else {

		const water = surface === 'rock' || surface === 'lava' ? Math.min( 1e-6, waterShare( volatiles, blackbody ) ) : waterShare( volatiles, blackbody );
		matter = condense( { blackbody, volatiles, core: 2 ** ( ( bulk - 0.43 ) * 2.3 ), water, chemistry } );
		ratio = matter.loose * squeeze( radius ) / EARTH;

	}

	return describe( { surface, radius, mass: ratio * radius ** 3, temperature, seed, starTemperature, life }, matter );

}

function describe( planet, matter ) {

	const { radius, mass, surface, temperature, seed, starTemperature, life } = planet;
	const air = airOf( { surface, radius, mass, temperature, layers: matter.layers, carbide: matter.carbide, seed, life } );
	return {
		mass, gravity: mass / radius ** 2, density: EARTH * mass / radius ** 3,
		makeup: matter.mass, layers: matter.layers, carbide: matter.carbide, family: family( surface, matter ),
		air, sky: skyOf( planet, air, starTemperature )
	};

}

/**
 * A planet whose mass and size have been measured. Find the core that gives
 * it that density, then read off the rest.
 */
export function inferPlanet( { surface, radius, mass, blackbody, temperature, volatiles, seed, life, air } ) {

	const chemistry = { metals: 0, carbon: 0.5 }, target = EARTH * mass / radius ** 3;
	let matter;
	if ( surface === 'gas' || surface === 'neptune' ) {

		const gas = surface === 'gas' ? 0.9 : 0.12;
		matter = envelope( { gas, water: surface === 'gas' ? 0.04 : 0.65, blackbody, chemistry } );

	} else {

		let low = 0.05, high = 12;
		for ( let i = 0; i < 40; i ++ ) {

			const core = Math.sqrt( low * high );
			matter = condense( { blackbody, volatiles, core, water: waterShare( volatiles, blackbody ), chemistry } );
			if ( matter.loose * squeeze( radius ) < target ) low = core;
			else high = core;

		}

	}

	const result = describe( { surface, radius, mass, temperature, seed, starTemperature: 5772, life }, matter );
	if ( air ) {

		result.air = { ...result.air, ...air };
		result.sky = skyOf( { surface, temperature }, result.air );

	}

	return result;

}

/** Elements by share of mass, largest first. */
export function richest( makeup, count = 8 ) {

	return Object.entries( makeup ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, count ).map( ( [ symbol, share ] ) => ( { symbol, share } ) );

}

export function percent( share ) {

	const p = share * 100;
	return p >= 10 ? p.toFixed( 0 ) + '%' : p >= 1 ? p.toFixed( 1 ) + '%' : p >= 0.01 ? p.toFixed( 2 ) + '%' : ( p * 10000 >= 1 ? ( p * 10000 ).toFixed( 0 ) + ' ppm' : ( p * 1e7 ).toFixed( p * 1e7 >= 1 ? 0 : 2 ) + ' ppb' );

}
