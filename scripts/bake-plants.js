// Pack a set of ProcThreeTree models for Asteria's planets.
// node scripts/bake-plants.js <path to ProcThreeTree checkout>
// Writes examples/models/asteria/*.bin and the index beside them.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = resolve( process.argv[ 2 ] ?? '../ProcThreeTree' );
const { createMeshLOD, createTree } = await import( pathToFileURL( source + '/src/index.js' ).href );
const out = 'examples/models/asteria/';

// climate: the planets a model can grow on. role: how it is planted.
// height in metres. Trees keep their natural proportions.
const models = [
	[ 'tree', 'lush', 'Kapok', 17 ], [ 'tree', 'lush', 'Traveller’s Tree', 9 ], [ 'tree', 'lush', 'Tasmanian Tree Fern', 7 ],
	[ 'tree', 'lush', 'Indian Banyan', 12 ], [ 'tree', 'lush', 'Loop-root Mangrove', 8 ], [ 'tree', 'lush', 'Walking Palm', 14 ],
	[ 'tree', 'lush', 'Quindío Wax Palm', 19 ], [ 'tree', 'lush', 'Banana', 5 ],
	[ 'tree', 'dry', 'African Baobab', 13 ], [ 'tree', 'dry', 'Dragon\'s Blood Tree', 7.5 ], [ 'tree', 'dry', 'Flat-top Acacia', 9 ],
	[ 'tree', 'dry', 'Joshua Tree', 7 ], [ 'tree', 'dry', 'Quiver Tree', 6.5 ], [ 'tree', 'dry', 'Silk Floss Tree', 12 ],
	[ 'tree', 'dry', 'Saguaro', 8 ], [ 'tree', 'dry', 'Alluaudia ascendens', 9 ],
	[ 'tree', 'mild', 'Weeping Willow', 11 ], [ 'tree', 'mild', 'Jacaranda', 10 ], [ 'tree', 'mild', 'Golden Trumpet Tree', 9 ],
	[ 'tree', 'mild', 'Giant Sequoia', 24 ], [ 'tree', 'mild', 'Italian Cypress', 12 ], [ 'tree', 'mild', 'Rainbow Eucalyptus', 17 ],
	[ 'tree', 'mild', 'Japanese Maple', 6 ], [ 'tree', 'mild', 'Tree Wisteria', 8 ],
	[ 'tree', 'cold', 'Monkey Puzzle', 14 ], [ 'tree', 'cold', 'Blue Spruce', 14 ], [ 'tree', 'cold', 'European Larch', 14 ],
	[ 'tree', 'cold', 'Great Basin Bristlecone Pine', 7 ], [ 'tree', 'cold', 'Scots Pine', 13 ], [ 'tree', 'cold', 'Silver Birch', 11 ],
	[ 'herb', 'lush', 'Bird of Paradise', 1.6 ], [ 'herb', 'lush', 'Elephant Ear', 1.7 ], [ 'herb', 'lush', 'Giant Arrowhead', 1.5 ],
	[ 'herb', 'dry', 'Century Plant', 1.4 ], [ 'herb', 'dry', 'Puya clava-herculis', 2.1 ], [ 'herb', 'dry', 'Aloe Vera', 0.9 ],
	[ 'herb', 'mild', 'Golden Spindles', 1 ], [ 'herb', 'mild', 'Fly Agaric', 1.5 ], [ 'herb', 'mild', 'Giant Bromeliad', 1.5 ],
	[ 'herb', 'cold', 'Common Morel', 1.1 ], [ 'herb', 'cold', 'Common Puffball', 0.8 ], [ 'herb', 'cold', 'Amethyst Deceiver', 0.9 ],
	[ 'rock', 'any', 'Granite Boulder', 2.2 ], [ 'rock', 'any', 'Columnar Basalt', 3 ], [ 'rock', 'any', 'Slate Slab', 1.6 ],
	[ 'rock', 'any', 'River Basalt', 1 ], [ 'rock', 'any', 'Limestone Outcrop', 2.4 ], [ 'rock', 'any', 'Red Sandstone', 2.4 ]
];

const limits = { tree: 2500, herb: 760, rock: 420 };
// A light crown keeps few of its leaves. Enlarge each remaining spray about
// its own centre, so the tree casts the same shade as the full model.
const spread = {
	'Kapok': 1.5, 'Indian Banyan': 1.5, 'Loop-root Mangrove': 1.3, 'African Baobab': 1.25, 'Dragon\'s Blood Tree': 1.9,
	'Silk Floss Tree': 1.35, 'Weeping Willow': 1.7, 'Jacaranda': 1.3, 'Golden Trumpet Tree': 1.35, 'Giant Sequoia': 2.1,
	'Italian Cypress': 2.2, 'Rainbow Eucalyptus': 1.4, 'Japanese Maple': 1.3, 'Tree Wisteria': 1.5, 'Monkey Puzzle': 1.1,
	'Blue Spruce': 2.1, 'European Larch': 1.5, 'Scots Pine': 1.6, 'Silver Birch': 1.4, 'Great Basin Bristlecone Pine': 1.2
};

function enlarge( geometry, amount ) {

	const index = geometry.index.array, { position } = geometry.attributes;
	const parent = Int32Array.from( { length: position.count }, ( _, i ) => i );
	const root = i => {

		while ( parent[ i ] !== i ) i = parent[ i ] = parent[ parent[ i ] ];
		return i;

	};

	for ( let i = 0; i < index.length; i += 3 ) for ( const j of [ 1, 2 ] ) parent[ root( index[ i + j ] ) ] = root( index[ i ] );
	const sums = new Map();
	for ( let i = 0; i < position.count; i ++ ) {

		const sum = sums.get( root( i ) ) ?? sums.set( root( i ), [ 0, 0, 0, 0 ] ).get( root( i ) );
		for ( let c = 0; c < 3; c ++ ) sum[ c ] += position.getComponent( i, c );
		sum[ 3 ] ++;

	}

	for ( let i = 0; i < position.count; i ++ ) {

		const sum = sums.get( root( i ) );
		for ( let c = 0; c < 3; c ++ ) {

			const middle = sum[ c ] / sum[ 3 ];
			position.setComponent( i, c, middle + ( position.getComponent( i, c ) - middle ) * amount );

		}

	}

}

const id = name => name.normalize( 'NFD' ).replace( /[^a-zA-Z ]/g, '' ).trim().toLowerCase().replaceAll( ' ', '-' );

// Average a square map down to n texels, weighting colour by coverage.
function shrink( image, n ) {

	const step = image.width / n, result = new Float32Array( n * n * 4 );
	for ( let j = 0; j < n; j ++ ) {

		for ( let i = 0; i < n; i ++ ) {

			let alpha = 0;
			const sum = [ 0, 0, 0 ], x0 = Math.floor( i * step ), y0 = Math.floor( j * step );
			const x1 = Math.max( x0 + 1, Math.floor( ( i + 1 ) * step ) ), y1 = Math.max( y0 + 1, Math.floor( ( j + 1 ) * step ) );
			for ( let y = y0; y < y1; y ++ ) for ( let x = x0; x < x1; x ++ ) {

				const k = ( y * image.width + x ) * 4, a = image.data[ k + 3 ] / 255 + 1e-4;
				alpha += a;
				for ( let c = 0; c < 3; c ++ ) sum[ c ] += image.data[ k + c ] * a;

			}

			const k = ( j * n + i ) * 4;
			for ( let c = 0; c < 3; c ++ ) result[ k + c ] = sum[ c ] / alpha;
			result[ k + 3 ] = 255 * alpha / ( ( x1 - x0 ) * ( y1 - y0 ) );

		}

	}

	return result;

}

// RGB444 with four bits of coverage, millimetre positions, 12-bit UVs across
// the mesh's own range, an RGB565 vertex colour and a 16-bit index.
function pack( geometry, image, size ) {

	const { position, uv, color } = geometry.attributes, index = geometry.index.array;
	const used = new Map(), order = [];
	const ids = new Uint16Array( index.length );
	index.forEach( ( v, i ) => {

		if ( ! used.has( v ) ) {

			used.set( v, order.length );
			order.push( v );

		}

		ids[ i ] = used.get( v );

	} );
	const texture = shrink( image, size );
	let u0 = Infinity, u1 = - Infinity, v0 = Infinity, v1 = - Infinity;
	for ( const v of order ) {

		u0 = Math.min( u0, uv.getX( v ) );
		u1 = Math.max( u1, uv.getX( v ) );
		v0 = Math.min( v0, uv.getY( v ) );
		v1 = Math.max( v1, uv.getY( v ) );

	}

	const shade = color ? Math.max( ...order.map( v => Math.max( color.getX( v ), color.getY( v ), color.getZ( v ) ) ), 1e-3 ) : 1;
	const head = new DataView( new ArrayBuffer( 24 ) );
	head.setUint16( 0, size, true );
	head.setUint16( 2, order.length, true );
	head.setUint32( 4, ids.length, true );
	[ u0, u1 - u0 || 1, v0, v1 - v0 || 1 ].forEach( ( v, i ) => head.setFloat32( 8 + i * 4, v, true ) );
	const body = new Uint16Array( size * size + order.length * 5 );
	for ( let i = 0; i < size * size; i ++ ) {

		const q = c => Math.max( 0, Math.min( 15, Math.round( texture[ i * 4 + c ] / 17 ) ) );
		body[ i ] = q( 0 ) << 12 | q( 1 ) << 8 | q( 2 ) << 4 | q( 3 );

	}

	const tone = new Uint16Array( order.length );
	order.forEach( ( v, i ) => {

		const at = size * size + i * 5;
		for ( let c = 0; c < 3; c ++ ) body[ at + c ] = Math.round( position.getComponent( v, c ) * 1000 ) & 65535;
		body[ at + 3 ] = Math.round( 65535 * ( uv.getX( v ) - u0 ) / ( u1 - u0 || 1 ) );
		body[ at + 4 ] = Math.round( 65535 * ( uv.getY( v ) - v0 ) / ( v1 - v0 || 1 ) );
		// The models work in linear light. Store display values, where 5 or 6
		// bits are spaced as the eye sees them.
		const tint = c => color ? Math.max( 0, Math.min( 1, color.getComponent( v, c ) / shade ) ) ** ( 1 / 2.2 ) : 1;
		tone[ i ] = Math.round( tint( 0 ) * 31 ) << 11 | Math.round( tint( 1 ) * 63 ) << 5 | Math.round( tint( 2 ) * 31 );

	} );
	return Buffer.concat( [ head, body, tone, ids ].map( a => Buffer.from( a.buffer, a.byteOffset ?? 0, a.byteLength ) ) );

}

await mkdir( out, { recursive: true } );
const index = [];
for ( const [ role, climate, species, height ] of models ) {

	const tree = createTree( { species, seed: 734, height, detail: 'balanced', resolution: 256 } );
	const full = tree.stats.triangles, limit = limits[ role ];
	let mesh = tree, factor = Math.min( 1, limit / full );
	for ( let i = 0; i < 12 && full > limit; i ++ ) {

		mesh = createMeshLOD( tree, factor );
		if ( mesh.stats.triangles <= limit * 1.06 ) break;
		factor *= Math.max( 0.5, limit / mesh.stats.triangles );

	}

	const parts = [], extent = [];
	for ( const [ i, child ] of mesh.children.entries() ) {

		if ( ! child.geometry.index?.count ) continue;
		const maps = tree.maps[ i ? 'leaf' : 'bark' ].albedo.image;
		if ( i && spread[ species ] ) enlarge( child.geometry, spread[ species ] );
		child.geometry.computeBoundingBox();
		extent.push( child.geometry.boundingBox );
		parts.push( { leaf: i, data: pack( child.geometry, maps, maps.width === 1 ? 1 : i || role === 'rock' ? 128 : 64 ) } );

	}

	const name = id( species ), file = out + name + '.bin';
	// The map of parts is three words: how many, then the size of each.
	const head = new Uint32Array( [ parts.length, parts[ 0 ].data.length, parts[ 0 ].leaf, parts[ 1 ]?.data.length ?? 0, parts[ 1 ]?.leaf ?? 0 ] );
	const data = Buffer.concat( [ Buffer.from( head.buffer ), ...parts.map( p => p.data ) ] );
	await writeFile( file, data );
	const span = Math.max( ...extent.map( b => Math.max( b.max.x - b.min.x, b.max.z - b.min.z ) ) );
	const top = Math.max( ...extent.map( b => b.max.y ) );
	index.push( { id: name, role, climate, species, height: + top.toFixed( 2 ), span: + span.toFixed( 2 ) } );
	console.log( name.padEnd( 30 ), String( full ).padStart( 7 ), '->', String( mesh.stats.triangles ).padStart( 5 ), 'tris', ( data.length / 1024 ).toFixed( 0 ) + ' KB', top.toFixed( 1 ) + ' m' );

}

await writeFile( out + 'plants.json', JSON.stringify( index, null, '\t' ) + '\n' );
