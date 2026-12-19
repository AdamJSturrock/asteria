// What the ground is made of. Each planet gets up to six materials, baked on
// arrival and coloured from the planet itself, then blended per pixel.
//
// Original implementation. Ranking the materials, drawing the top two and
// interlocking them by height, with a larger turned copy to hide the repeats,
// follows the approach of SphereCraft's ground shader. No code was copied.
import * as THREE from 'three/webgpu';
import {
	Fn, If, attribute, cameraPosition, cos, dFdx, dFdy, float, floor, fract, fwidth, int, mix, normalLocal,
	positionWorld, property, select, sin, smoothstep, texture, transformNormalToView, uniformArray, vec2, vec3
} from 'three/tsl';
import { MIDDLE, TILE, bakeGround } from './AsteriaGroundBake.js';
import { EDGE, FAR } from './AsteriaWeathering.js';

// Every scale is TILE times a power of two, and every turn is a 3-4-5
// triangle. Coordinates may then drop this many metres without a seam.
export const PERIOD = 16384;

const shade = ( hex, gain = 1 ) => new THREE.Color( hex ).multiplyScalar( gain );
const blend = ( a, b, t ) => a.clone().lerp( b, t );
const brightness = ( { r, g, b } ) => Math.max( 0.004, 0.2126 * r + 0.7152 * g + 0.0722 * b );

/**
 * The materials of one planet, always in the same order: the main cover, its
 * patches, bedrock, broken stone, fine sand (or molten crust) and snow.
 *
 * color is the mean a distant pixel shows. follow is how far the regional
 * colour of the map replaces it. broad is the strength of the larger copy,
 * which must not show blades or leaves the size of a tree. rock and scree are the steepness, as one
 * minus the cosine of the slope, where bedrock and broken stone take over.
 * gain brightens the map of a very dark world by as much as its materials,
 * and gloss scales every roughness.
 */
export function layersOf( planet ) {

	const { surface, foliage } = planet;
	const own = new THREE.Color( planet.color || 0xa28470 );
	// Carbon is dark, but even soot returns enough light to walk by.
	const gain = Math.max( 1, 0.095 / brightness( own ) );
	own.multiplyScalar( gain );
	const layer = ( kind, color, follow, broad = 0.6 ) => ( { kind, color, follow, broad } );
	if ( surface === 'earth' || surface === 'ocean' ) {

		// Shaded leaves are darker than a lit lawn. Keep the hue, lift the rest.
		const leaf = shade( foliage?.meadow ?? 0x879346 );
		leaf.multiplyScalar( Math.max( 1, Math.min( 1.9, 0.15 / brightness( leaf ) ) ) );
		const tip = shade( foliage?.tip ?? 0xb6bf52 );
		return { rock: 0.17, scree: 0.11, list: [
			layer( 'turf', leaf, 1, 0.3 ),
			// Dead leaves keep some of the colour they had alive.
			layer( 'litter', blend( shade( 0x7d6448 ), tip, 0.22 ), 0.55, 0.25 ),
			layer( 'rock', shade( 0x776d62, 0.86 ), 0.22 ),
			layer( 'gravel', shade( 0x7d766a ), 0.2 ),
			layer( 'sand', shade( 0xcdb083 ), 0.25 ),
			layer( 'snow', shade( 0xeaf3fd, 0.98 ), 0 )
		] };

	}

	if ( surface === 'ice' ) return { rock: 0.2, scree: 0.14, list: [
		layer( 'snow', shade( 0xe9f4ff ), 0.14 ),
		layer( 'ice', shade( 0x6fb0d2 ), 0.2 ),
		layer( 'rock', shade( 0x64798d ), 0.15 ),
		layer( 'gravel', shade( 0x9cc0d6 ), 0.25 ),
		null, null
	] };

	if ( surface === 'lava' ) return { rock: 0.16, scree: 0.1, list: [
		layer( 'cinder', shade( 0x5d4f4b ), 0.2 ),
		layer( 'ropes', shade( 0x51463f ), 0.14 ),
		layer( 'rock', shade( 0x665852 ), 0.18 ),
		layer( 'gravel', shade( 0x584b47 ), 0.18 ),
		layer( 'crust', shade( 0x3b3330 ), 0 ),
		null
	] };

	// Bare worlds take every shade from the rock they are made of. A cold one
	// with air enough to carry it has frost on its summits.
	const dark = own.clone().multiplyScalar( 0.62 );
	const rime = ( planet.temperature ?? 300 ) < 255 && ( planet.air?.pressure ?? 0 ) > 1e-4 ? layer( 'snow', shade( 0xeef1f3 ), 0 ) : null;
	if ( surface === 'desert' || surface === 'cloud' ) return { gain, rock: 0.12, scree: 0.07, list: [
		layer( 'pavement', own, 0.9 ),
		layer( 'clay', blend( own, shade( 0xffe2b8 ), 0.12 ), 0.75 ),
		layer( 'rock', dark, 0.45 ),
		layer( 'gravel', own.clone().multiplyScalar( 0.74 ), 0.55 ),
		layer( 'sand', blend( own, shade( 0xffdfa3 ), 0.22 ), 0.6 ),
		rime
	] };

	// Soot and graphite keep their own grey, and shine a little where they lie.
	const soot = gain > 1.2, trust = soot ? 0.4 : 1;
	return { gain, gloss: soot ? 0.68 : 1, rock: 0.15, scree: 0.09, list: [
		layer( 'regolith', own, 0.9 * trust ),
		layer( 'pavement', own.clone().multiplyScalar( 0.84 ), 0.75 * trust ),
		layer( 'rock', dark, 0.5 * trust ),
		layer( 'gravel', own.clone().multiplyScalar( 0.78 ), 0.6 * trust ),
		null, rime
	] };

}

// The last planet's squares stay ready for a quick return.
let cache = null;

function textures( kinds, size, seed ) {

	const key = [ ...kinds, size, seed ].join();
	if ( cache?.key === key ) {

		cache.users ++;
		return cache;

	}

	if ( cache && cache.users === 0 ) cache.free();
	const depth = kinds.length, bytes = size * size * 4;
	const make = fill => {

		const data = new Uint8Array( bytes * depth );
		new Uint32Array( data.buffer ).fill( fill );
		const map = new THREE.DataArrayTexture( data, size, size, depth );
		map.wrapS = map.wrapT = THREE.RepeatWrapping;
		map.minFilter = THREE.LinearMipmapLinearFilter;
		map.magFilter = THREE.LinearFilter;
		map.generateMipmaps = true;
		map.anisotropy = 4;
		map.needsUpdate = true;
		return map;

	};

	// Plain until the bake arrives. The mean colour is already right.
	const colour = make( 0x80a2a2a2 ), normal = make( 0x00e68080 );
	colour.colorSpace = THREE.SRGBColorSpace;
	const steep = uniformArray( kinds.map( () => 0 ), 'float' );
	const set = { key, colour, normal, steep, users: 1, ready: null, free: null };
	let seen = false;
	colour.onUpdate = () => seen = true;
	const queue = [];
	let worker = null, finish;
	set.ready = new Promise( resolve => finish = resolve );
	function store( { layer, colour: a, normal: b, steep: s } ) {

		colour.image.data.set( a, layer * bytes );
		normal.image.data.set( b, layer * bytes );
		// The first upload has to carry every layer.
		if ( seen ) {

			colour.addLayerUpdate( layer );
			normal.addLayerUpdate( layer );

		}

		colour.needsUpdate = normal.needsUpdate = true;
		steep.array[ layer ] = s;
		set.done = ( set.done ?? 0 ) + 1;
		if ( set.done === depth ) {

			worker?.terminate();
			worker = null;
			finish();

		}

	}

	// Upload one layer a frame, so no single frame pays for the whole set.
	set.update = () => {

		if ( queue.length ) store( queue.shift() );

	};

	set.bake = () => {

		for ( const [ layer, kind ] of kinds.entries() ) store( { layer, ...bakeGround( kind, size, seed ) } );

	};

	set.free = () => {

		worker?.terminate();
		colour.dispose();
		normal.dispose();
		if ( cache === set ) cache = null;

	};

	if ( typeof Worker !== 'undefined' ) {

		worker = new Worker( new URL( './AsteriaGroundBake.js', import.meta.url ), { type: 'module' } );
		worker.onmessage = ( { data } ) => queue.push( data );
		worker.onerror = event => {

			// Draw plain ground rather than none, but say why.
			console.warn( 'Asteria ground: bake failed', event.message );
			finish();

		};

		worker.postMessage( { list: kinds, size, seed } );

	}

	cache = set;
	return set;

}

// Unturned and turned copies of one place. The 3-4-5 triangle keeps both on
// the same lattice.
const turned = p => vec2( p.x.mul( 0.8 ).add( p.y.mul( 0.6 ) ), p.y.mul( 0.8 ).sub( p.x.mul( 0.6 ) ) );
const back = s => vec2( s.x.mul( 0.8 ).sub( s.y.mul( 0.6 ) ), s.y.mul( 0.8 ).add( s.x.mul( 0.6 ) ) );

// Sin-free 2D hash and smooth value noise in -0.5..0.5, steady across
// planet-sized coordinates with no trig banding or tile repeats.
const hash12 = p => {

	const q = fract( vec3( p.x, p.y, p.x ).mul( vec3( 0.1031, 0.1030, 0.0973 ) ) ).toVar();
	const s = q.add( q.dot( vec3( q.y, q.z, q.x ).add( 33.33 ) ) ).toVar();
	return fract( s.x.add( s.y ).mul( s.z ) );

};

const vnoise = p => {

	const q = p.toVar();
	const i = floor( q ).toVar(), f = fract( q ).toVar();
	const u = f.mul( f ).mul( f.mul( - 2 ).add( 3 ) ).toVar();
	const a = hash12( i ), b = hash12( i.add( vec2( 1, 0 ) ) );
	const c = hash12( i.add( vec2( 0, 1 ) ) ), d = hash12( i.add( vec2( 1, 1 ) ) );
	return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ).sub( 0.5 );

};

// Distinct orthonormal turns so procedural snow octaves share no grid axes.
const spin = ( p, c, s ) => vec2( p.x.mul( c ).add( p.y.mul( s ) ), p.y.mul( c ).sub( p.x.mul( s ) ) );

/**
 * Attributes read from the terrain mesh:
 *   uv         metres across the ground along east and south
 *   elevation  metres above the sea
 *   color      regional colour, and in alpha how much of it is patches
 *   cover      extra bedrock, broken stone, fine sand or melt, and snow
 */
export function createGround( { planet, radius, east, south, beds = 0 } ) {

	const { list, rock, scree, gain = 1, gloss: sheen = 1 } = layersOf( planet );
	const lava = planet.surface === 'lava', wet = planet.surface === 'earth' || planet.surface === 'ocean';
	const kinds = [ ...new Set( list.filter( Boolean ).map( layer => layer.kind ) ), 'relief' ];
	const relief = kinds.length - 1, crust = kinds.indexOf( 'crust' );
	const compact = typeof innerWidth !== 'undefined' && ( innerWidth < 800 || matchMedia( '(pointer: coarse)' ).matches );
	const set = textures( kinds, compact ? 512 : 1024, planet.seed >>> 0 );
	const { steep } = set;
	const slots = uniformArray( list.map( layer => Math.max( 0, kinds.indexOf( layer?.kind ) ) ), 'int' );
	const means = uniformArray( list.map( layer => layer ? new THREE.Vector4( layer.color.r, layer.color.g, layer.color.b, layer.follow ) : new THREE.Vector4() ), 'vec4' );
	const broads = uniformArray( list.map( layer => layer?.broad ?? 0 ), 'float' );
	const normal = property( 'vec3', 'GroundNormal' ), rough = property( 'float', 'GroundRoughness' ), glow = property( 'vec3', 'GroundGlow' );
	const sandOut = property( 'float', 'GroundSand' ), grainOut = property( 'float', 'GroundGrain' );

	// bank: metres outside the nearest river, or nothing on a dry world.
	function apply( material, bank = null ) {

		material.colorNode = Fn( () => {

			const place = attribute( 'uv', 'vec2' ).toVar(), height = attribute( 'elevation', 'float' );
			const region = attribute( 'color', 'vec4' ).toVar(), cover = attribute( 'cover', 'vec4' ).toVar();
			const px = dFdx( place ).toVar(), py = dFdy( place ).toVar(), hx = dFdx( height ).toVar(), hy = dFdy( height ).toVar();
			// Metres of ground under one pixel.
			const pixel = px.length().max( py.length() ).toVar();
			const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize().toVar();
			const n = normalLocal.normalize().toVar();
			// Axes of the ground coordinates, laid flat at this spot.
			const a = vec3( east ).sub( up.mul( up.dot( vec3( east ) ) ) ).normalize().toVar();
			const b = vec3( south ).sub( up.mul( up.dot( vec3( south ) ) ) ).normalize().toVar();

			const read = ( map, p, dx, dy, scale, layer ) => texture( map, p.mul( scale ) ).depth( layer ).grad( dx.mul( scale ), dy.mul( scale ) );
			const slope = s => s.rg.sub( 0.50196 ).mul( 2 );

			// Hills finer than the mesh. Each scale starts where the triangles
			// grow too large to carry it, at about a 28th of the distance.
			const place2 = turned( place ).toVar(), px2 = turned( px ), py2 = turned( py );
			const hill = 1 / ( TILE * 64 ), ridge = 1 / ( TILE * 512 );
			// The same square also serves as noise. Its height is stored by
			// rank, so every value from 0 to 1 is equally common.
			const near = read( set.colour, place, px, py, 1 / ( TILE * 32 ), int( relief ) ).toVar();
			const far = read( set.colour, place2, px2, py2, 1 / ( TILE * 256 ), int( relief ) ).toVar();
			// Drop each square before its repeats shrink to a few pixels.
			const close = smoothstep( 1.4, 5, pixel ).oneMinus().toVar();
			const middle = smoothstep( 4, 14, pixel ).oneMinus().toVar();
			// Non-repeating warped noise for material breakup so tiled relief
			// channels never stamp a pale lace net or grid across hills.
			const bWarp = vec2( vnoise( spin( place, 0.8, 0.6 ).div( 137 ) ), vnoise( spin( place, - 0.6, 0.8 ).div( 137 ).add( vec2( 17.3, - 9.1 ) ) ) ).mul( 28 ).toVar();
			const noisePos = place.add( bWarp ).toVar();
			const bFar = vnoise( spin( noisePos, 0.92, 0.39 ).div( 190 ) ).mul( middle ).toVar();
			const bMid = vnoise( spin( noisePos, - 0.38, 0.925 ).div( 47 ) ).mul( close ).toVar();
			const bFine = vnoise( spin( noisePos, 0.93, - 0.368 ).div( 13 ) ).mul( smoothstep( 0.5, 2.2, pixel ).oneMinus() ).toVar();
			const grain = bMid.mul( 0.62 ).add( bFine.mul( 0.38 ) ).toVar();
			// Strong in some places and weak in others, or the repeats line up.
			const macroMod = vnoise( spin( place, 0.6, - 0.8 ).div( 5100 ) ).mul( 0.75 ).add( 0.8 ).toVar();
			const spur = back( slope( read( set.normal, place2, px2, py2, hill, int( relief ) ) ) )
				.mul( smoothstep( 0.2, 1.1, pixel ).mul( smoothstep( 2, 5, pixel ).oneMinus() ).mul( far.a.mul( 1.1 ).add( 0.1 ) ) );
			const range = slope( read( set.normal, place, px, py, ridge, int( relief ) ) ).mul( smoothstep( 2.5, 8, pixel ).mul( smoothstep( 16, 36, pixel ).oneMinus() ).mul( far.a.oneMinus().mul( 0.6 ).add( 0.5 ) ) )
				.add( back( slope( read( set.normal, place2, px2, py2, 1 / ( TILE * 1024 ), int( relief ) ) ) ).mul( smoothstep( 9, 24, pixel ) ).mul( macroMod ) );
			const flat = n.dot( up ).toVar();
			// Keep mild relief on wet flats without tiling flat desert plains from 10 km.
			const flatFloor = wet ? 0.16 : 0.06;
			const bold = smoothstep( 0.002, 0.08, flat.oneMinus() ).mul( 1 - flatFloor ).add( flatFloor );
			const fold = spur.mul( 0.5 ).mul( bold ).add( range.mul( 0.75 ).mul( bold.mul( 0.88 ) ) ).mul( steep.element( int( relief ) ) ).toVar();
			const hills = a.mul( fold.x ).add( b.mul( fold.y ) ).toVar();
			const wide = n.sub( hills.sub( n.mul( n.dot( hills ) ) ) ).normalize().toVar();
			const lean = wide.dot( up ).oneMinus().toVar();

			const share = [];
			const patches = smoothstep( 0.41, 0.67, bFar.mul( 0.42 ).add( grain.mul( 0.14 ) ).add( region.a ) );
			const bare = smoothstep( rock * 0.72, rock * 1.25, lean.add( cover.x ).add( grain.mul( rock * 0.5 ) ) );
			const broken = smoothstep( 0.35, 0.65, cover.y.add( grain.mul( 0.42 ) ) ).max( smoothstep( scree * 0.6, scree * 1.4, lean.add( grain.mul( scree * 0.8 ) ) ).mul( 0.62 ) ).toVar();
			// Washed stone along the water, thinning out once it is under a pixel.
			if ( bank ) broken.assign( broken.max( smoothstep( 1.2, 5, bank.add( grain.mul( 2.6 ) ) ).oneMinus().mul( float( 5 ).div( pixel.max( 5 ) ) ) ) );
			const sand = list[ 4 ] ? smoothstep( 0.3, 0.7, cover.z.add( grain.mul( 0.45 ) ) ) : float( 0 );
			const snow = float( 0 ).toVar();
			if ( list[ 5 ] ) {

				// Irregular multi-scale drifts in hollows, bare crests and
				// streaks down the fall line, with no cosine lattice or tile grid.
				If( cover.w.greaterThan( 0.002 ), () => {

					const fall = vec2( n.dot( a ), n.dot( b ) ).toVar();
					const down = fall.div( fall.length().max( 1e-4 ) ).toVar();
					const slope = smoothstep( 0.03, 0.18, lean ).toVar();
					const w1 = smoothstep( 18, 48, pixel ).oneMinus().toVar();
					const w2 = smoothstep( 5.5, 16, pixel ).oneMinus().toVar();
					const w3 = smoothstep( 1.4, 4.2, pixel ).oneMinus().toVar();
					const drift = vnoise( spin( noisePos, 0.92, 0.39 ).div( 95 ) ).mul( 0.24 ).mul( w1 );
					// Average samples along the fall line to form natural snow chutes
					// without grid-aligned waves or swirl on curved hills.
					const step2 = down.mul( slope.mul( 11 ) ).toVar();
					const m0 = vnoise( spin( noisePos.sub( step2.mul( 2 ) ), - 0.38, 0.925 ).div( 22 ) );
					const m1 = vnoise( spin( noisePos.sub( step2 ), - 0.38, 0.925 ).div( 22 ) );
					const m2 = vnoise( spin( noisePos, - 0.38, 0.925 ).div( 22 ) );
					const m3 = vnoise( spin( noisePos.add( step2 ), - 0.38, 0.925 ).div( 22 ) );
					const m4 = vnoise( spin( noisePos.add( step2.mul( 2 ) ), - 0.38, 0.925 ).div( 22 ) );
					const mid = m0.add( m1 ).add( m2 ).add( m3 ).add( m4 ).mul( mix( 0.08, 0.135, slope ) ).mul( w2 ).toVar();
					const step3 = down.mul( slope.mul( 5 ) ).toVar();
					const f0 = vnoise( spin( noisePos.sub( step3.mul( 1.5 ) ), 0.93, - 0.368 ).div( 8.5 ) );
					const f1 = vnoise( spin( noisePos.sub( step3.mul( 0.5 ) ), 0.93, - 0.368 ).div( 8.5 ) );
					const f2 = vnoise( spin( noisePos.add( step3.mul( 0.5 ) ), 0.93, - 0.368 ).div( 8.5 ) );
					const f3 = vnoise( spin( noisePos.add( step3.mul( 1.5 ) ), 0.93, - 0.368 ).div( 8.5 ) );
					const fine = f0.add( f1 ).add( f2 ).add( f3 ).mul( mix( 0.065, 0.115, slope ) ).mul( w3 ).toVar();
					const streaks = mid.add( fine ).toVar();
					const away = positionWorld.xz.sub( cameraPosition.xz ).length();
					const spread = float( 600 ).div( away.max( 1 ) ).min( 1 ).oneMinus().mul( FAR )
						.add( w1.oneMinus().mul( 0.06 ) )
						.add( w2.oneMinus().mul( 0.12 ) )
						.add( w3.oneMinus().mul( 0.07 ) )
						.min( EDGE[ 0 ] - 0.005 );
					// Steep chutes hold snow longer than the bare ribs between them.
					const shed = smoothstep( 0.16, 0.34, lean.sub( streaks.mul( 0.18 ) ) ).oneMinus();
					snow.assign( smoothstep( spread.negate().add( EDGE[ 0 ] ), spread.add( EDGE[ 1 ] ), cover.w.add( drift ).add( streaks ) ).mul( shed ) );

				} );

			}

			// Each cover lies over the ones before it. The shares add up to one.
			let rest = float( 1 );
			for ( const [ i, c ] of [ [ 5, snow ], [ 2, bare ], [ 4, sand ], [ 3, broken ], [ 1, patches ] ] ) {

				const s = c.toVar();
				share[ i ] = rest.mul( s ).toVar();
				rest = rest.mul( s.oneMinus() ).toVar();

			}

			share[ 0 ] = rest;
			const first = float( - 1 ).toVar(), second = float( - 1 ).toVar(), third = float( 0 ).toVar();
			const one = int( 0 ).toVar(), two = int( 0 ).toVar();
			for ( let i = 0; i < 6; i ++ ) {

				if ( ! list[ i ] ) continue;
				const w = share[ i ];
				If( w.greaterThan( first ), () => {

					third.assign( second ); second.assign( first ); first.assign( w );
					two.assign( one ); one.assign( int( i ) );

				} ).ElseIf( w.greaterThan( second ), () => {

					third.assign( second ); second.assign( w ); two.assign( int( i ) );

				} ).Else( () => {

					third.assign( third.max( w ) );

				} );

			}

			// The runner-up fades out before a third can take its place.
			const lead = first.sub( third ), chase = second.sub( third ).max( 0 );
			const share2 = chase.div( lead.add( chase ).max( 1e-5 ) ).toVar();

			// Steep ground is drawn from the side it faces. A ragged border
			// hides the change of direction.
			const fx = n.dot( a ).abs(), fy = n.dot( b ).abs();
			const side = flat.oneMinus().add( grain.mul( 0.1 ) ).greaterThan( 0.22 ).toVar();
			const alongX = fx.greaterThan( fy.add( grain.mul( 0.2 ) ) ).toVar();
			const q = select( side, vec2( select( alongX, place.y, place.x ), height ), place ).toVar();
			const qx = select( side, vec2( select( alongX, px.y, px.x ), hx ), px ).toVar();
			const qy = select( side, vec2( select( alongX, py.y, py.x ), hy ), py ).toVar();
			const u = select( side, select( alongX, b, a ), a ).toVar(), v = select( side, up, b ).toVar();

			const body = vec3( 0 ).toVar(), tilt = vec2( 0 ).toVar(), gloss = float( 0 ).toVar(), crack = float( 0 ).toVar();
			const fine = 1 / TILE, broad = 1 / ( TILE * 16 );
			// Each copy bows out while its square still covers enough pixels to
			// hide that it repeats. The next one up carries on from there.
			const sharp = smoothstep( 0.05, 0.2, pixel ).oneMinus().toVar();
			const coarse = smoothstep( 0.6, 2, pixel ).oneMinus().mul( far.a.mul( 0.9 ).add( 0.5 ) ).toVar();
			const q2 = turned( q ).toVar(), qx2 = turned( qx ).toVar(), qy2 = turned( qy ).toVar();
			function sample( id ) {

				const layer = slots.element( id ).toVar();
				const c = read( set.colour, q, qx, qy, fine, layer ).toVar(), d = read( set.colour, q2, qx2, qy2, broad, layer ).toVar();
				const e = read( set.normal, q, qx, qy, fine, layer ).toVar(), f = read( set.normal, q2, qx2, qy2, broad, layer ).toVar();
				const mean = means.element( id ).toVar(), large = broads.element( id ).mul( coarse ).toVar();
				// Under the sea the regional colour already is the bed.
				const follow = wet ? mix( 1, mean.w, smoothstep( - 4, - 0.5, height ) ) : mean.w;
				const tone = mix( vec3( 1 ), c.rgb.div( MIDDLE ), sharp ).mul( mix( vec3( 1 ), d.rgb.div( MIDDLE ), large ) );
				return {
					body: mix( mean.rgb, region.rgb, follow ).mul( tone ).toVar(),
					tilt: slope( e ).mul( sharp ).add( back( slope( f ) ).mul( large ) ).mul( steep.element( layer ) ).toVar(),
					gloss: mix( e.b, f.b, 0.3 ).toVar(), height: c.a.mul( 0.72 ).add( d.a.mul( 0.28 ) ).toVar(),
					crack: e.a.add( f.a.mul( 0.8 ) ).toVar()
				};

			}

			const top = sample( one );
			body.assign( top.body );
			tilt.assign( top.tilt );
			gloss.assign( top.gloss );
			const reliefH = top.height.toVar();
			if ( lava ) crack.assign( select( one.equal( int( 4 ) ), top.crack, 0 ) );
			If( share2.greaterThan( 0.004 ), () => {

				// Whichever stands higher shows first. Fade height-interlocking out
				// from the air so repeating tile heights never pattern distant borders.
				const next = sample( two );
				const soft = mix( 0.2, 0.75, smoothstep( 0.01, 0.2, pixel ) );
				const interlock = smoothstep( 0.2, 1.2, pixel ).oneMinus().mul( 0.95 );
				const m = share2.mul( 2 ).sub( 1 ).mul( soft.add( 1 ) ).add( next.height.sub( top.height ).mul( interlock ) ).div( soft.mul( 2 ) ).add( 0.5 ).clamp( 0, 1 ).toVar();
				body.assign( mix( top.body, next.body, m ) );
				tilt.assign( mix( top.tilt, next.tilt, m ) );
				gloss.assign( mix( top.gloss, next.gloss, m ) );
				reliefH.assign( mix( top.height, next.height, m ) );
				if ( lava ) crack.assign( select( two.equal( int( 4 ) ), next.crack.mul( m ), crack.mul( m.oneMinus() ) ) );

			} );

			// Ground seen from far off is never one even colour.
			const cloud = mix( vec3( 1 ), near.rgb.div( MIDDLE ), close.mul( 0.18 ) ).mul( mix( vec3( 1 ), far.rgb.div( MIDDLE ), middle.mul( 0.32 ) ) );
			const grade = hills.add( u.mul( tilt.x ) ).add( v.mul( tilt.y ) ).toVar();
			const groundNormal = n.sub( grade.sub( n.mul( n.dot( grade ) ) ) ).normalize().toVar();
			if ( beds > 0 ) {

				// Stratified rock on canyon walls and cliffs: alternating iron-stained
				// shale and paler caprock bands, plus stepped bench normals so hard
				// ledges catch the sun and cast dark bands across the risers below.
				const vp = fwidth( height ).max( 0.002 ).toVar();
				const dip = vnoise( place.div( 640 ) ).mul( 14 ).add( vnoise( place.div( 170 ) ).mul( 3.5 ) );
				const sh = height.add( dip ).toVar();
				const phase0 = ( ( ( planet.seed ?? 0 ) >>> 0 ) % 997 ) * 0.37;
				const band = ( metres, colourGain, ledgeGain, skew, offset ) => {

					const lp = sh.div( metres ).add( phase0 + offset );
					const ba = lp.mul( 6.283185 ).add( sin( lp.mul( 1.37 + skew ) ).mul( 1.7 ) ).toVar();
					const s1 = sin( ba ).toVar(), c1 = cos( ba ).toVar();
					// Second harmonic sharpens hard caprock shelves and dark recessed seams, zero-mean.
					const s2 = s1.mul( c1 ).mul( 2 ), c2 = c1.mul( c1 ).mul( 2 ).sub( 1 );
					const vis = smoothstep( 0.16, 0.48, vp.div( metres ) ).oneMinus().toVar();
					return {
						c: s1.add( c2.mul( 0.35 ) ).mul( colourGain ).mul( vis ),
						s: c1.add( s2.mul( 0.45 ) ).mul( ledgeGain ).mul( vis )
					};

				};

				const b0 = band( 58, 0.24, 0.28, 0, 0 );
				const b1 = band( 18, 0.19, 0.3, 0.29, 1.7 );
				const b2 = band( 5.2, 0.12, 0.22, 0.51, 3.1 );
				const b3 = band( 1.5, 0.07, 0.12, 0.73, 4.9 );
				const colSum = b0.c.add( b1.c ).add( b2.c ).add( b3.c ).toVar();
				const shelfSum = b0.s.add( b1.s ).add( b2.s ).add( b3.s ).toVar();
				const bareRock = list[ 5 ] ? snow.oneMinus() : float( 1 );
				const wallMask = smoothstep( 0.045, 0.2, lean ).mul( beds ).mul( bareRock ).toVar();
				const ledgeMask = smoothstep( 0.075, 0.23, lean ).mul( beds ).mul( bareRock );
				const tone = vec3( 1 ).add( vec3( 1, 1.12, 1.32 ).mul( colSum ).mul( wallMask ) ).clamp( vec3( 0.42 ), vec3( 1.52 ) );
				body.assign( body.mul( tone ) );
				// Recessed shale bands stay dustier while proud caprock shelves catch slightly more sheen.
				gloss.assign( gloss.sub( colSum.mul( wallMask ).mul( 0.08 ) ).clamp( 0.25, 0.98 ) );
				const slopeVec = up.sub( n.mul( flat ) ).toVar();
				const uphill = slopeVec.div( slopeVec.length().max( 1e-4 ) );
				const tiltBench = shelfSum.mul( ledgeMask ).clamp( - 0.58, 0.58 );
				groundNormal.assign( groundNormal.add( uphill.mul( tiltBench ) ).normalize() );

			}

			normal.assign( groundNormal );
			rough.assign( gloss.mul( sheen ) );
			if ( wet ) {

				sandOut.assign( share[ 4 ] );
				grainOut.assign( mix( near.a, reliefH, sharp ) );

			}
			if ( lava ) {

				// The same crust again at 100 m, 1.6 km and 6.5 km, so a lake seen
				// from the air still shows plates and rifts. Each gives way to the
				// next before it repeats. Slow noise from the mesh leaves some
				// parts of the lake open and lets others skin over.
				const crusts = ( p, dx, dy, scale ) => read( set.normal, p, dx, dy, 1 / ( TILE * scale ), int( crust ) ).a;
				const lake = smoothstep( 0.1, 0.75, cover.z ).toVar();
				const open = smoothstep( 0.3, 0.8, region.a.add( far.a.sub( 0.5 ).mul( middle ).mul( 0.5 ) ) ).mul( 0.8 ).add( 0.2 ).toVar();
				const plates = crusts( place2, px2, py2, 32 ).mul( smoothstep( 0.08, 0.6, pixel ).mul( smoothstep( 1.6, 4.5, pixel ).oneMinus() ) );
				const rifts = crusts( place, px, py, 512 ).mul( smoothstep( 0.4, 3, pixel ).mul( smoothstep( 14, 34, pixel ).oneMinus() ) );
				const seas = crusts( place2, px2, py2, 2048 ).mul( smoothstep( 8, 26, pixel ) );
				// From the air the same light comes from fewer, wider openings.
				const melt = crack.mul( mix( 1, 0.3, smoothstep( 0.15, 1.5, pixel ) ) ).add( plates.mul( 0.6 ) ).add( rifts.mul( 0.8 ) ).add( seas ).mul( open ).mul( lake ).toVar();
				// Hottest and brightest in the middle of an open crack.
				glow.assign( mix( vec3( 1.6, 0.25, 0.028 ), vec3( 4.2, 1.45, 0.22 ), smoothstep( 0.25, 0.95, melt ) ).mul( melt ) );

			}

			return body.mul( cloud );

		} )();
		material.normalNode = transformNormalToView( normal );
		material.roughnessNode = rough;
		if ( lava ) material.emissiveNode = glow;

	}

	function dispose() {

		set.users --;
		if ( set.users > 0 ) return;
		// Keep one finished set for the next landing on this planet.
		if ( cache !== set || set.done !== kinds.length ) set.free();

	}

	// Upload this frame's layer even while no ground is drawn yet, so the
	// bake reaches the GPU during the approach, a layer a frame.
	function prepare( renderer ) {

		set.update();
		renderer.initTexture?.( set.colour );
		renderer.initTexture?.( set.normal );

	}

	return { apply, dispose, layers: list, gain, normal, sand: sandOut, grain: grainOut, update: set.update, prepare, bake: set.bake, ready: set.ready };

}
