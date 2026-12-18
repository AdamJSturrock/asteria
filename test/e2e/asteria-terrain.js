// CPU regression checks. Run with node test/e2e/asteria-terrain.js.
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createGeography } from '../../examples/jsm/asteria/AsteriaGeography.js';
import { layersOf } from '../../examples/jsm/asteria/AsteriaGround.js';
import { MIDDLE, bakeGround, kinds } from '../../examples/jsm/asteria/AsteriaGroundBake.js';
import { createRelief } from '../../examples/jsm/asteria/AsteriaRelief.js';
import { createTerrain } from '../../examples/jsm/asteria/AsteriaTerrain.js';
import { createWater } from '../../examples/jsm/asteria/AsteriaWater.js';

const planet = { surface: 'earth', seed: 876, color: 0x688748 };
const radius = 6371000;
const surface = new Float32Array( 16 * 8 ).fill( 800 );
const albedo = { userData: {
	geography: { surface, pixels: new Uint8Array( surface.length * 4 ).fill( 180 ) },
	oceanMask: { image: { width: 16, height: 8, data: new Uint8Array( surface.length * 4 ) } }
} };

function frame( quaternion, natural = true, body = planet ) {

	const scene = new THREE.Scene();
	const geography = createGeography( { planet: body, radius, globe: { quaternion }, albedo } );
	const terrain = createTerrain( { planet: body, scene, radius, seed: body.seed, geography, natural } );
	const grids = scene.getObjectByName( 'Planet terrain' ).children;
	return { scene, terrain, geography, grids };

}

function seaHeight( terrain, x, z ) {

	const d = x * x + z * z;
	return terrain.heightAt( x, z ) + d / ( radius + Math.sqrt( radius * radius - d ) );

}

// Same site viewed from another heading. Include the north pole, where
// longitude is undefined, and two points straddling the map wrap.
const up = new THREE.Vector3( 0, 1, 0 );
const a = frame( new THREE.Quaternion() );
const b = frame( new THREE.Quaternion().setFromAxisAngle( up, Math.PI / 2 ) );
for ( const [ x, z ] of [[ 0, 0 ], [ 8, 3 ], [ 0, - 520 ], [ - 1200, 0.001 ], [ - 1200, - 0.001 ], [ 4000, 7200 ], [ 1900000, 4000 ]] ) {

	const h = seaHeight( a.terrain, x, z );
	// A level map has no mountains to place, only hills. Across 60,000 spots
	// they stay within 501 m of it, so 550 m would mean an invented landform.
	assert( Math.abs( h - 800 ) <= 550, 'No artificial beach, channel, shelf or flattening at range' );
	assert( Math.abs( h - seaHeight( b.terrain, z, - x ) ) < 1e-5, 'Relief rotated with the camera' );

}

assert.equal( a.terrain.landingMargin( 0, 0 ), Infinity );
assert( Math.abs( a.terrain.heightAt( - 1200, 0.001 ) - a.terrain.heightAt( - 1200, - 0.001 ) ) < 0.005 );
assert( Math.abs( a.terrain.heightAt( 0, 0 ) - a.terrain.heightAt( 40, 32 ) ) > 0.1, 'Missing local relief' );
b.terrain.dispose();

// Opposite meridians once formed a 160 m cliff across a 4 cm step.
// Vary both polar rows so a constant test map cannot mask the discontinuity.
const polar = {
	width: 4, height: 2, surface: Int16Array.of( 880, 720, 720, 880, 720, 880, 880, 720 ),
	pixels: new Uint8Array( 32 ), mask: new Uint8Array( 32 )
};
for ( let i = 0; i < polar.surface.length; i ++ ) polar.pixels[ i * 4 ] = polar.surface[ i ] - 720;
for ( const angle of [ 0, Math.PI ] ) {

	const quaternion = new THREE.Quaternion().setFromAxisAngle( new THREE.Vector3( 1, 0, 0 ), angle );
	const geography = createGeography( { planet, radius, globe: { quaternion }, albedo: { userData: { geography: { reference: polar } } } } );
	assert( Math.abs( geography.heightAt( 0, 0 ) - 800 ) < 1e-5, 'Incorrect polar mean' );
	assert( Math.abs( geography.heightAt( - 0.02, 0 ) - geography.heightAt( 0.02, 0 ) ) < 1e-5, 'Polar cliff' );
	const tint = x => geography.tint( x, 0, new THREE.Color() ).r;
	assert( Math.abs( tint( - 0.02 ) - tint( 0.02 ) ) < 1e-5, 'Polar colour seam' );

}

// A desert that meets the sea stays sand to the water's edge, though the map
// there is mostly blue. Out in open ocean there is no land to copy.
{

	const width = 512, height = 256, pixels = new Uint8Array( width * height * 4 ), mask = new Uint8Array( width * height * 4 );
	for ( let i = 0; i < width * height; i ++ ) {

		// Columns run from longitude - 180. Land lies west of 1.5 degrees east.
		const x = i % width, wet = x > 258 ? 255 : x === 258 ? 128 : 0;
		const row = height - 1 - Math.floor( i / width );
		mask[ ( row * width + x ) * 4 ] = wet;
		pixels.set( wet === 255 ? [ 8, 40, 90, 255 ] : wet ? [ 100, 100, 100, 255 ] : [ 190, 160, 120, 255 ], i * 4 );

	}

	const reference = { width, height, surface: new Int16Array( width * height ), pixels, mask };
	const geography = createGeography( { planet, radius, globe: { quaternion: new THREE.Quaternion().setFromAxisAngle( new THREE.Vector3( 0, 0, 1 ), Math.PI / 2 ) }, albedo: { userData: { geography: { reference } } } } );
	const sand = new THREE.Color().setRGB( 190 / 255, 160 / 255, 120 / 255, THREE.SRGBColorSpace );
	const at = new THREE.Vector2(), found = new THREE.Color();
	let shores = 0, seas = 0;
	for ( let d = - 900000; d <= 900000; d += 20000 ) for ( const [ x, z ] of [[ d, 0 ], [ 0, d ]] ) {

		const sea = geography.seaAt( x, z );
		geography.uvAt( x, z, at );
		geography.landTint( x, z, found.setRGB( 0, 1, 0 ), 1 );
		assert( Number.isFinite( found.r + found.g + found.b ) );
		if ( at.x * width > 264 ) seas ++;
		else if ( at.x * width > 250 && at.x * width < 259 ) {

			if ( sea > 0.3 ) shores ++;
			assert( Math.abs( found.r - sand.r ) + Math.abs( found.g - sand.g ) + Math.abs( found.b - sand.b ) < 0.09, `Coast at ${ at.x * width } lost its sand: ${ found.toArray() }` );

		}

	}

	assert( shores > 0 && seas > 0, 'The test must cross a coast' );

}

// A living world reads its dry belts from the hue of the map: dust where
// the land is sand coloured, none where it is the colour of its leaves.
{

	const width = 512, height = 256, pixels = new Uint8Array( width * height * 4 ), mask = new Uint8Array( width * height * 4 );
	const leaf = 0x38524b;
	for ( let i = 0; i < width * height; i ++ ) {

		const west = i % width < 256, shade = 0.8 + 0.4 * ( i % 7 ) / 7;
		const [ r, g, b ] = west ? [ 211, 163, 105 ] : [ leaf >> 16, leaf >> 8 & 255, leaf & 255 ];
		pixels.set( [ r * shade, g * shade, b * shade, 255 ], i * 4 );

	}

	const reference = { width, height, surface: new Int16Array( width * height ).fill( 300 ), pixels, mask };
	const globe = { quaternion: new THREE.Quaternion().setFromAxisAngle( new THREE.Vector3( 0, 0, 1 ), Math.PI / 2 ) };
	const living = createGeography( { planet: { surface: 'ocean', color: '#808080', foliage: { orbit: leaf } }, radius, globe, albedo: { userData: { geography: { reference } } } } );
	const barren = createGeography( { planet: { surface: 'desert', color: '#808080' }, radius, globe, albedo: { userData: { geography: { reference } } } } );
	const at = new THREE.Vector2();
	let dry = 0, green = 0;
	for ( let d = - 900000; d <= 900000; d += 50000 ) {

		living.uvAt( 0, d, at );
		const u = at.x * width, value = living.drynessAt( 0, d );
		assert( value >= 0 && value <= 1 );
		if ( u < 254 ) assert( value > 0.85, `Sand read as ${ value }` ), dry ++;
		if ( u > 258 ) assert( value < 0.15, `Leaves read as ${ value }` ), green ++;
		assert.equal( barren.drynessAt( 0, d ), 0 );

	}

	assert( dry > 0 && green > 0, 'The test must cross from sand to leaves' );

}

// Re-enter at a new tangent origin. The site seed changes but the planet
// seed and every metre of relief at the shared location must survive.
const target = new THREE.Vector3( 154321, 0, - 29342 );
target.y = Math.sqrt( radius * radius - target.lengthSq() );
const centred = frame( new THREE.Quaternion().setFromUnitVectors( target.clone().normalize(), up ) );
assert.notEqual( centred.geography.seed, a.geography.seed );
assert( Math.abs( centred.terrain.heightAt( 0, 0 ) - seaHeight( a.terrain, target.x, target.z ) ) < 1e-5 );
centred.terrain.dispose();

for ( const height of [ - 1000, - 0.01, 0, 0.01, 170 ] ) {

	surface.fill( height );
	assert.equal( Math.sign( a.terrain.heightAt( 0, 0 ) ), Math.sign( height ), 'Coastline shifted' );

}

surface.fill( 800 );
// A pilot looking for somewhere to set down is offered dry, level ground.
const drop = ( x, z ) => {

	const heights = [];
	for ( let k = 0; k < 9; k ++ ) heights.push( a.terrain.heightAt( x + ( k % 3 - 1 ) * 56, z + ( Math.floor( k / 3 ) - 1 ) * 70 ) );
	return Math.max( ...heights ) - Math.min( ...heights );

};

for ( const [ x, z ] of [[ 0, 0 ], [ 5200, - 900 ], [ - 14000, 8000 ]] ) {

	const spot = a.terrain.levelNear( x, z );
	assert( Math.hypot( spot.x - x, spot.z - z ) <= 700 && drop( spot.x, spot.z ) <= drop( x, z ) + 0.1, 'Offered a worse landing spot' );

}

const spacing = g => g.attributes.position.getX( 1 ) - g.attributes.position.getX( 0 );
const activeGrids = () => a.grids.filter( mesh => mesh.visible ).map( mesh => mesh.geometry ).sort( ( l, r ) => spacing( l ) - spacing( r ) );
function checkSeams( x, z, altitude ) {

	a.terrain.update( x, z, altitude );
	const grids = activeGrids();
	assert( grids.length > 1 );
	for ( let i = 1; i < grids.length; i ++ ) {

		const child = grids[ i - 1 ], parent = grids[ i ];
		const p = child.attributes.position, q = parent.attributes.position;
		const row = Math.sqrt( p.count );
		const step = spacing( parent );
		assert.equal( step, 2 * spacing( child ) );
		for ( let j = 0; j < row; j += 2 ) {

			for ( const k of [ j, row * j, row * j + row - 1, row * ( row - 1 ) + j ] ) {

				const index = ( p.getX( k ) - q.getX( 0 ) ) / step + row * ( p.getZ( k ) - q.getZ( 0 ) ) / step;
				for ( const name of [ 'position', 'normal', 'color', 'uv', 'elevation' ] ) {

					const fine = child.attributes[ name ], coarse = parent.attributes[ name ];
					for ( let n = 0; n < fine.itemSize; n ++ ) {

						assert.equal( fine.array[ k * fine.itemSize + n ], coarse.array[ index * fine.itemSize + n ], name + ' seam' );

					}

				}

			}

		}

	}

	return spacing( grids[ 0 ] );

}

let tintAtOrigin = 0;
const { landTint } = a.geography;
a.geography.landTint = ( x, z, color, amount ) => {

	if ( x === 0 && z === 0 ) tintAtOrigin = amount;
	return landTint( x, z, color, amount );

};

checkSeams( 0, 0, 80000 );
assert( tintAtOrigin > 0.7, 'Missing orbital albedo at the landing point' );
checkSeams( 184.5, - 333.8, 901 );
checkSeams( 36000, 52000, 1600 );

// Compare a real mesh intersection on either side of a level retiring.
// Odd half-grid vertices must already lie on the coarser triangle.
function sample( meshes, x, z ) {

	const ray = new THREE.Raycaster( new THREE.Vector3( x, 10000, z ), new THREE.Vector3( 0, - 1, 0 ) );
	const hits = ray.intersectObjects( meshes.filter( mesh => mesh.visible ), false );
	assert( hits.length > 0, 'Hole in terrain mesh' );
	return hits[ 0 ].point.y;

}

const threshold = a.terrain.heightAt( 0, 0 ) + 64;
assert.equal( checkSeams( 0, 0, threshold - 0.001 ), 0.5 );
const before = sample( a.grids, 0.5, 0.5 );
assert.equal( checkSeams( 0, 0, threshold + 0.001 ), 1 );
assert( Math.abs( before - sample( a.grids, 0.5, 0.5 ) ) < 1e-4 );

// At a high-altitude retirement, a projected spherical midpoint differs
// measurably from the UV interpolated along the parent's triangle edge.
const retirement = a.terrain.heightAt( 0, 0 ) + 65536;
assert.equal( checkSeams( 0, 0, retirement - 0.001 ), 512 );
const [ child, parent ] = activeGrids();
const fine = child.attributes.uv, coarse = parent.attributes.uv;
const row = Math.sqrt( fine.count );
const offset = ( row - 1 ) / 4;
for ( let j = 0; j < row; j ++ ) {

	for ( let i = 0; i < row; i ++ ) {

		const corner = ( offset + ( j >> 1 ) ) * row + offset + ( i >> 1 );
		const left = corner + ( i & 1 ), right = corner + ( j & 1 ) * row;
		const k = j * row + i;
		assert.equal( fine.getX( k ), Math.fround( ( coarse.getX( left ) + coarse.getX( right ) ) / 2 ), 'U shifted at retirement' );
		assert.equal( fine.getY( k ), Math.fround( ( coarse.getY( left ) + coarse.getY( right ) ) / 2 ), 'V shifted at retirement' );

	}

}

a.terrain.dispose();

// Newly added inner rings after full fade take the solid material at once,
// so adjacent rings never meet across an opaque-to-transparent seam.
{

	const descent = frame( new THREE.Quaternion() );
	descent.terrain.update( 0, 0, 12000 );
	descent.terrain.setFade( 1 );
	descent.terrain.update( 0, 0, descent.terrain.heightAt( 0, 0 ) + 300 );
	const shown = descent.grids.filter( mesh => mesh.visible );
	assert( shown.length > 1 );
	assert.equal( shown[ 0 ].material.transparent, false, 'New inner ring stayed transparent after descent' );
	assert( shown.every( mesh => mesh.material === shown[ 0 ].material ), 'Adjacent rings switched between solid and transparent' );
	descent.terrain.dispose();

}

// A two-millimetre crossing formerly moved this ridge by 118 metres.
const guided = frame( new THREE.Quaternion(), false );
guided.terrain.update( 255.999, 800, 12 );
const ridge = sample( guided.grids, - 2176, 2496 );
guided.terrain.update( 256.001, 800, 12 );
assert( Math.abs( ridge - sample( guided.grids, - 2176, 2496 ) ) < 0.01 );
assert( guided.terrain.heightAt( 0, 0 ) > 0 && guided.terrain.heightAt( 0, - 520 ) < - 155 );
guided.terrain.dispose();

// Start with an entirely flat ocean. Shelves, trenches and ridges must
// exist away from the scripted landing site and survive a change of frame.
const ocean = { ...planet, surface: 'ocean' };
const sea = frame( new THREE.Quaternion(), true, ocean );
for ( const h of [ - 32, - 0.5, 0, 2, 700 ] ) {

	surface.fill( h );
	assert.equal( sea.geography.heightAt( 0, 0 ), h, 'Ocean relief changed a coastline or island' );

}

surface.fill( - 3700 );
let shallow = Infinity, deep = 0, diveX, diveZ;
for ( let z = - 64000; z <= 64000; z += 2000 ) {

	for ( let x = - 64000; x <= 64000; x += 2000 ) {

		const depth = - seaHeight( sea.terrain, x, z );
		assert( depth > 0, 'Submerged shelf became land' );
		shallow = Math.min( shallow, depth );
		if ( depth > deep && Math.hypot( x, z ) > 18000 ) {

			deep = depth;
			diveX = x;
			diveZ = z;

		}

	}

}

assert( shallow < 180 && deep > 5000, 'Missing offshore shelf or trench' );
for ( const dx of [ - 52, 0, 52 ] ) {

	for ( const dz of [ - 52, 0, 52 ] ) {

		assert( seaHeight( sea.terrain, diveX + dx, diveZ + dz ) < - 155, 'Insufficient dive clearance' );

	}

}

const dive = new THREE.Vector3( diveX, Math.sqrt( radius ** 2 - diveX ** 2 - diveZ ** 2 ), diveZ );
const revisit = frame( new THREE.Quaternion().setFromUnitVectors( dive.normalize(), up ), true, ocean );
assert( Math.abs( revisit.terrain.heightAt( 0, 0 ) + deep ) < 1e-5, 'Trench moved on re-entry' );
// From altitude, only the terrain should draw the distant ocean. Its
// culling bounds must still contain sea level above the deepest trench.
const water = createWater( { scene: revisit.scene, radius, seed: ocean.seed, sun: up, terrain: revisit.terrain } );
const waves = revisit.scene.getObjectByName( 'Ocean waves' );
revisit.terrain.update( 0, 0, 2000 );
water.update( 0, 0, 2000, 0 );
water.setFade( 1 );
assert.equal( waves.visible, false, 'Overlapping ocean meshes at flight altitude' );
const inner = revisit.grids.find( mesh => mesh?.visible );
assert( inner.geometry.boundingSphere.containsPoint( new THREE.Vector3() ), 'Sea surface outside terrain bounds' );

revisit.terrain.update( 0, 0, 0 );
water.update( 0, 0, 0, 0.1 );
water.setFade( 1 );
assert.equal( waves.visible, true, 'Missing waves when returning to the sea' );
assert( Math.abs( sample( revisit.grids, 0, 0 ) + deep ) < 0.001, 'Seabed mesh and collision disagree' );
water.dispose();
const alternate = frame( new THREE.Quaternion(), true, { ...ocean, seed: 1987 } );
assert.notEqual( alternate.geography.heightAt( diveX, diveZ ), sea.geography.heightAt( diveX, diveZ ), 'Planet seed ignored' );
const earth = frame( new THREE.Quaternion() );
assert.equal( earth.geography.heightAt( diveX, diveZ ), - 3700, 'Earth bathymetry was modified' );
for ( const world of [ sea, revisit, alternate, earth ] ) world.terrain.dispose();

// Ranges stand where the map is high, plains lie where it is low, and no
// band of relief may move a coast. Check every kind of world in both frames.
for ( const surface of [ 'earth', 'ocean', 'desert', 'ice', 'lava', 'rock' ] ) {

	const { raise } = createRelief( { surface, seed: 4021, low: 400, high: 2400 } );
	const reach = mapped => {

		let least = Infinity, most = - Infinity;
		for ( let i = 0; i < 4000; i ++ ) {

			const y = 1 - 2 * ( i + 0.5 ) / 4000, q = Math.sqrt( 1 - y * y ), turn = i * 2.399963;
			const h = raise( radius * q * Math.cos( turn ), radius * y, radius * q * Math.sin( turn ), mapped );
			least = Math.min( least, h );
			most = Math.max( most, h );

		}

		return [ least, most ];

	};

	const [ bottom, top ] = reach( 2600 ), [ floor, rise ] = reach( 120 );
	assert( top - bottom > 1200, 'No mountains in the highlands of ' + surface );
	assert( rise - floor < 420 && rise - floor > 60, 'Plains are not plains on ' + surface + ': ' + ( rise - floor ) );
	assert( reach( 0.5 )[ 0 ] > 0 && reach( 8 )[ 0 ] > 0, 'Relief sank a coast' );
	if ( surface === 'earth' || surface === 'ocean' ) assert( reach( - 0.5 )[ 1 ] < 0 && reach( - 900 )[ 1 ] < 0, 'Relief raised the sea floor into the air' );
	assert.equal( raise( radius, 0, 0, 0 ), 0 );
	// Walk over a pole and along a meridian in 5 cm steps.
	let last;
	for ( let i = - 400; i < 400; i ++ ) {

		const h = raise( i * 0.05, Math.sqrt( radius * radius - ( i * 0.05 ) ** 2 ), 0.0001 * Math.sign( i ), 2000 );
		if ( last !== undefined ) assert( Math.abs( h - last ) < 0.2, 'A step of ' + Math.abs( h - last ) + ' m at the pole' );
		last = h;

	}

	// No cliffs where one cell of craters, cracks or ledges meets the next.
	for ( let i = 0; i < 1500; i ++ ) {

		const turn = i * 2.399963, y = 1 - 2 * ( i + 0.5 ) / 1500, q = Math.sqrt( 1 - y * y );
		let before;
		for ( let d = 0; d < 240; d += 12 ) {

			const at = turn + d / radius / Math.max( 0.05, q ), step = raise( radius * q * Math.cos( at ), radius * y, radius * q * Math.sin( at ), 1500 );
			if ( before !== undefined ) assert( Math.abs( step - before ) < 12 * 6, 'A cliff of ' + Math.abs( step - before ) + ' m on ' + surface );
			before = step;

		}

		const near = raise( radius * q * Math.cos( turn ) + 0.01, radius * y, radius * q * Math.sin( turn ), 1500 );
		assert( Math.abs( near - raise( radius * q * Math.cos( turn ), radius * y, radius * q * Math.sin( turn ), 1500 ) ) < 0.1, 'Ground torn on ' + surface );

	}

	// Rings that leave out fine bands stay close to the ground they simplify.
	for ( let i = 0; i < 300; i ++ ) {

		const turn = i * 1.7, at = [ radius * Math.cos( turn ) * 0.8, radius * 0.6, radius * Math.sin( turn ) * 0.8, 2000 ];
		assert( Math.abs( raise( ...at, 64 ) - raise( ...at ) ) < 64, 'Coarse ground strays too far' );

	}

}

// Molten ground follows the map from orbit, row for row.
{

	const lake = { width: 4, height: 2, surface: new Int16Array( 8 ).fill( 500 ), pixels: new Uint8Array( 32 ), mask: new Uint8Array( 32 ) };
	// North row of the map, longitude texel 2. Masks are stored south row first.
	lake.mask[ ( 4 + 2 ) * 4 + 1 ] = 255;
	const body = { ...planet, surface: 'lava' };
	const geography = createGeography( { planet: body, radius, globe: { quaternion: new THREE.Quaternion() }, albedo: { userData: { geography: { reference: lake } } } } );
	let hottest = 0, north = 0;
	const uv = new THREE.Vector2();
	for ( let i = 0; i < 2000; i ++ ) {

		const x = 4e6 * Math.sin( i * 12.9 ), z = 4e6 * Math.cos( i * 4.1 );
		const glow = geography.glowAt( x, z );
		assert( glow >= 0 && glow <= 1 );
		if ( glow <= hottest ) continue;
		hottest = glow;
		geography.uvAt( x, z, uv );
		north = uv.y;

	}

	assert( hottest > 0.4 && north > 0.5, 'The lava lake is not where the map shows it' );

}

// Each baked square keeps the colour it was given, seen from far away, and
// tiles without a seam.
for ( const kind of kinds ) {

	const n = 64, { colour, normal, steep } = bakeGround( kind, n, 11 );
	const mean = new THREE.Color( 0 ), texel = new THREE.Color();
	for ( let k = 0; k < n * n; k ++ ) mean.add( texel.setRGB( colour[ k * 4 ] / 255, colour[ k * 4 + 1 ] / 255, colour[ k * 4 + 2 ] / 255, THREE.SRGBColorSpace ) );
	mean.multiplyScalar( 1 / n / n / MIDDLE );
	for ( const c of mean.toArray() ) assert( Math.abs( c - 1 ) < 0.012, 'Distant ' + kind + ' changes colour: ' + c );
	assert( steep > 0 && normal.some( v => v !== 128 ), 'No surface detail in ' + kind );
	let inside = 0, across = 0;
	for ( let k = 0; k < n; k ++ ) {

		inside += Math.abs( colour[ ( k * n + 30 ) * 4 + 3 ] - colour[ ( k * n + 31 ) * 4 + 3 ] );
		across += Math.abs( colour[ k * n * 4 + 3 ] - colour[ ( k * n + n - 1 ) * 4 + 3 ] );

	}

	assert( across < inside * 2.2 + 200, 'A seam in ' + kind );

}

// The ground takes its colours from the planet, not from a fixed palette.
const wine = layersOf( { surface: 'earth', foliage: { meadow: 0x7a2f45, tip: 0xc07a8c } } ).list;
assert( wine[ 0 ].color.r > 2 * wine[ 0 ].color.g && wine[ 0 ].follow === 1, 'A wine-red world turned green' );
const carbon = layersOf( { surface: 'rock', color: '#2c2b30' } ).list;
assert( Math.max( ...carbon.filter( Boolean ).map( layer => Math.max( ...layer.color.toArray() ) ) ) < 0.13, 'A carbon world turned pale' );

console.log( 'Asteria terrain: planet-fixed relief, oceans, coastlines, guided landing and LOD seams passed.' );
