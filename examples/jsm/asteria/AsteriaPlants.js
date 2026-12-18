// Which plants and stones a planet has, what colour its leaves are, and how
// to unpack the models. The models come from ProcThreeTree (MIT) and are
// packed by scripts/bake-plants.js.
import * as THREE from 'three/webgpu';

const root = new URL( '../../models/asteria/', import.meta.url );

function stream( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

const hsl = ( h, s, l ) => new THREE.Color().setHSL( h - Math.floor( h ), s, l, THREE.SRGBColorSpace ).getHex();

/**
 * One palette for a planet's living things, shared by its map from orbit, the
 * ground under the pilot and every leaf. Leaves evolve to use the light they
 * get: under a red dwarf they absorb nearly all of it and look dark violet or
 * wine red, under a hot white star they throw the excess blue back.
 */
export function foliageOf( seed, starTemperature = 5772 ) {

	const random = stream( seed ^ 0x3c6ef372 );
	const choice = random(), drift = ( random() - 0.5 ) * 0.05, depth = random(), vivid = random();
	const families = starTemperature < 4000 ? [ [ 0.79, 0.34 ], [ 0.95, 0.4 ], [ 0.47, 0.26 ], [ 0.06, 0.42 ], [ 0.31, 0.25 ] ] :
		starTemperature < 5300 ? [ [ 0.08, 0.5 ], [ 0.22, 0.38 ], [ 0.99, 0.4 ], [ 0.31, 0.34 ], [ 0.42, 0.32 ] ] :
			starTemperature < 6600 ? [ [ 0.3, 0.36 ], [ 0.25, 0.4 ], [ 0.4, 0.36 ], [ 0.34, 0.32 ], [ 0.13, 0.5 ] ] :
				[ [ 0.5, 0.42 ], [ 0.58, 0.4 ], [ 0.14, 0.55 ], [ 0.43, 0.4 ], [ 0.9, 0.36 ] ];
	const [ base, s ] = families[ Math.min( families.length - 1, Math.floor( choice * families.length ) ) ];
	const h = base + drift, strong = s * ( 0.85 + 0.4 * vivid );
	const dim = starTemperature < 4000 ? 0.8 : 1;
	// Petals and caps sit across the wheel, where they stand out to anything
	// that has evolved to look for them.
	const accent = h + 0.36 + 0.28 * random();
	return {
		hue: h, accent: accent - Math.floor( accent ),
		leaf: hsl( h, strong, ( 0.3 + 0.1 * depth ) * dim ),
		orbit: hsl( h, strong * 0.72, 0.34 * dim ),
		meadow: hsl( h - 0.05, strong * 0.56, 0.43 * dim ), shade: hsl( h + 0.02, strong * 0.66, 0.25 * dim ), lush: hsl( h + 0.01, strong * 0.85, 0.27 * dim ),
		blade: hsl( h, strong * 0.85, 0.25 * dim ), tip: hsl( h - 0.08, strong * 0.85, 0.54 * dim ), petal: hsl( accent, 0.62, 0.66 )
	};

}

const library = {
	tree: {
		lush: [ 'kapok', 'travellers-tree', 'tasmanian-tree-fern', 'indian-banyan', 'looproot-mangrove', 'walking-palm', 'quindio-wax-palm', 'banana' ],
		dry: [ 'african-baobab', 'dragons-blood-tree', 'flattop-acacia', 'joshua-tree', 'quiver-tree', 'silk-floss-tree', 'saguaro', 'alluaudia-ascendens' ],
		mild: [ 'weeping-willow', 'jacaranda', 'golden-trumpet-tree', 'giant-sequoia', 'italian-cypress', 'rainbow-eucalyptus', 'japanese-maple', 'tree-wisteria' ],
		cold: [ 'monkey-puzzle', 'blue-spruce', 'european-larch', 'scots-pine', 'great-basin-bristlecone-pine', 'silver-birch' ]
	},
	herb: {
		lush: [ 'bird-of-paradise', 'elephant-ear', 'giant-arrowhead', 'fly-agaric', 'giant-bromeliad' ],
		dry: [ 'century-plant', 'puya-clavaherculis', 'aloe-vera', 'golden-spindles' ],
		mild: [ 'golden-spindles', 'fly-agaric', 'giant-bromeliad', 'amethyst-deceiver', 'bird-of-paradise' ],
		cold: [ 'common-morel', 'common-puffball', 'amethyst-deceiver', 'puya-clavaherculis' ]
	}
};

const neighbours = { lush: 'mild', dry: 'mild', mild: 'lush', cold: 'mild' };

function draw( random, list, count ) {

	const pool = [ ...list ], result = [];
	while ( result.length < count && pool.length ) result.push( pool.splice( Math.floor( random() * pool.length ), 1 )[ 0 ] );
	return result;

}

// The same planet always returns the same list. The first tree is the most
// common one. A guest from a neighbouring climate keeps the set from looking
// like a single garden.
export function plantsOf( planet ) {

	const random = stream( planet.seed ^ 0x51ed270b );
	const temperature = planet.temperature ?? 270;
	const roll = random();
	const climate = temperature < 252 ? 'cold' : temperature < 272 ? ( roll < 0.3 ? 'cold' : 'mild' ) :
		temperature < 290 ? ( roll < 0.5 ? 'mild' : roll < 0.8 ? 'lush' : 'dry' ) : roll < 0.52 ? 'dry' : 'lush';
	const guest = neighbours[ climate ];
	return {
		climate,
		trees: [ ...draw( random, library.tree[ climate ], 4 ), ...draw( random, library.tree[ guest ], 1 ) ],
		herbs: draw( random, library.herb[ climate ], 4 )
	};

}

export function stonesOf( planet ) {

	const random = stream( planet.seed ^ 0x1f83d9ab );
	const lists = {
		lava: [ 'columnar-basalt', 'river-basalt' ], desert: [ 'red-sandstone', 'limestone-outcrop', 'slate-slab' ],
		ice: [ 'slate-slab', 'granite-boulder', 'river-basalt' ], cloud: [ 'river-basalt', 'slate-slab' ]
	};
	return draw( random, lists[ planet.surface ] ?? [ 'granite-boulder', 'columnar-basalt', 'limestone-outcrop', 'river-basalt', 'slate-slab' ], 3 );

}

const packs = new Map();

// Each file is fetched once per page. Several landings share the bytes.
export function loadPlant( id ) {

	if ( ! packs.has( id ) ) {

		const request = fetch( new URL( id + '.bin', root ) ).then( response => {

			if ( ! response.ok ) throw Error( 'Plant model ' + id + ' returned ' + response.status );
			return response.arrayBuffer();

		} );
		request.catch( () => packs.delete( id ) );
		packs.set( id, request );

	}

	return packs.get( id );

}

const tone = new THREE.Color(), green = { h: 0, s: 0, l: 0 };

// Move greens to the planet's leaf colour and bright petals to its accent.
// Bark, soil and stone keep their natural colours.
function adapt( r, g, b, foliage, out ) {

	tone.setRGB( r, g, b, THREE.SRGBColorSpace ).getHSL( green, THREE.SRGBColorSpace );
	const { h, s, l } = green;
	if ( foliage && s > 0.12 && h > 0.13 && h < 0.55 ) {

		tone.setHex( foliage.leaf ).getHSL( green, THREE.SRGBColorSpace );
		// Keep the shading drawn into the leaf, and a little of its own hue.
		const own = THREE.MathUtils.clamp( h - 0.32, - 0.14, 0.14 ) * 0.45;
		tone.setHSL( ( green.h + own + 1 ) % 1, Math.min( 0.85, green.s * ( 0.6 + 0.8 * s ) + 0.06 ), Math.min( 0.8, l * ( 0.95 + green.l ) + 0.02 ), THREE.SRGBColorSpace );

	} else if ( foliage && s > 0.42 && l > 0.2 ) {

		tone.setHSL( ( foliage.accent + ( h - 0.5 ) * 0.12 + 1 ) % 1, s * 0.58, l, THREE.SRGBColorSpace );

	}

	return out.setRGB( tone.r, tone.g, tone.b );

}

/**
 * Unpack one model into its wood and leaf meshes.
 * foliage recolours living surfaces. Leave it out for stone.
 */
export function unpackPlant( buffer, foliage = null ) {

	const head = new Uint32Array( buffer, 0, 5 ), color = new THREE.Color(), parts = [];
	for ( let p = 0, at = 20; p < head[ 0 ]; at += head[ 1 + p * 2 ], p ++ ) {

		const view = new DataView( buffer, at, 24 );
		const side = view.getUint16( 0, true ), count = view.getUint16( 2, true ), elements = view.getUint32( 4, true );
		const range = [ 8, 12, 16, 20 ].map( o => view.getFloat32( o, true ) );
		// A slice realigns the 16-bit words, wherever the part begins.
		const body = new Uint16Array( buffer.slice( at + 24, at + 24 + 2 * ( side * side + count * 6 + elements ) ) );
		const leaf = head[ 2 + p * 2 ] === 1;

		const pixels = new Uint8Array( side * side * 4 );
		const known = new Map();
		for ( let i = 0; i < side * side; i ++ ) {

			const texel = body[ i ], key = texel >> 4;
			let rgb = known.get( key );
			if ( rgb === undefined ) {

				adapt( ( key >> 8 ) / 15, ( key >> 4 & 15 ) / 15, ( key & 15 ) / 15, side > 1 ? foliage : null, color );
				known.set( key, rgb = color.getHex( THREE.SRGBColorSpace ) );

			}

			pixels[ i * 4 ] = rgb >> 16;
			pixels[ i * 4 + 1 ] = rgb >> 8 & 255;
			pixels[ i * 4 + 2 ] = rgb & 255;
			pixels[ i * 4 + 3 ] = ( texel & 15 ) * 17;

		}

		const map = new THREE.DataTexture( pixels, side, side );
		map.wrapS = map.wrapT = THREE.RepeatWrapping;
		map.colorSpace = THREE.SRGBColorSpace;
		map.magFilter = THREE.LinearFilter;
		map.minFilter = THREE.LinearMipmapLinearFilter;
		map.generateMipmaps = map.needsUpdate = true;

		const position = new Float32Array( count * 3 ), uv = new Float32Array( count * 2 ), shade = new Float32Array( count * 3 );
		for ( let i = 0; i < count; i ++ ) {

			const k = side * side + i * 5;
			for ( let c = 0; c < 3; c ++ ) position[ i * 3 + c ] = ( body[ k + c ] << 16 >> 16 ) / 1000;
			uv[ i * 2 ] = range[ 0 ] + range[ 1 ] * body[ k + 3 ] / 65535;
			uv[ i * 2 + 1 ] = range[ 2 ] + range[ 3 ] * body[ k + 4 ] / 65535;
			const t = body[ side * side + count * 5 + i ];
			// A model without a texture carries its colours in the vertices.
			adapt( ( t >> 11 ) / 31, ( t >> 5 & 63 ) / 63, ( t & 31 ) / 31, side === 1 ? foliage : null, color ).toArray( shade, i * 3 );

		}

		const geometry = new THREE.BufferGeometry();
		geometry.setIndex( new THREE.BufferAttribute( body.slice( side * side + count * 6 ), 1 ) );
		geometry.setAttribute( 'position', new THREE.BufferAttribute( position, 3 ) );
		geometry.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );
		geometry.setAttribute( 'color', new THREE.BufferAttribute( shade, 3 ) );
		geometry.computeVertexNormals();
		parts.push( { geometry, map, leaf } );

	}

	return parts;

}
