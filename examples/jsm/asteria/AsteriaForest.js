// Asteria's distant forest: the tree field of AsteriaForestField fed with this
// planet's ground, woods and trees. It draws the woods from where the canopy
// ends (about 600 m) until each tree is under a pixel and has sunk into the
// colour of the ground beneath it.
//
// The terrain rings already hold the ground: height with the planet's
// curvature, colour, and the share of trees that can stand there (dryness,
// rivers, tree line and the landing pad included). They are copied to the GPU
// whenever a ring moves or the rivers wear the ground.
//
// ?forest=tint shows the planet without it, as before. ?forest=every searches
// every cell instead of blocks, for comparison.

import * as THREE from 'three/webgpu';
import {
	Fn, uniform, uniformArray, storage, int, uint, float, vec2, vec3, abs, max, min, clamp, ceil, floor, log2,
	select, mix, smoothstep
} from 'three/tsl';
import { CANOPY_FADE, CANOPY_RISE } from './AsteriaCanopy.js';
import { SPACING, cellRandom, createForestField } from './AsteriaForestField.js';

const ROW = 81, TEXELS = ROW * ROW, RINGS = 20;
/** The furthest tree, in metres. */
const REACH = 60000;

export function forestMode() {

	const value = typeof location === 'undefined' ? null : new URLSearchParams( location.search ).get( 'forest' );
	return value === 'tint' || value === 'every' ? value : 'field';

}

export function createForest( { scene, camera, planet, radius, seed, terrain, sun, kinds, shares } ) {

	const mode = forestMode();
	if ( mode === 'tint' || ! camera || ! terrain?.rings ) return null;
	terrain.woods = true;
	const natural = terrain.landingMargin( 1e9, 1e9 ) === Infinity;
	const home = planet.surface === 'earth' && ! natural;

	// ------------------------------------------------- the rings, on the GPU

	// Per ring sample: world height, share of trees, ground colour (packed).
	const data = new Float32Array( RINGS * TEXELS * 4 );
	const buffer = new THREE.StorageBufferAttribute( data, 4 );
	const rings = storage( buffer, 'vec4', RINGS * TEXELS ).toReadOnly();
	// Per ring: its corner from the field's origin, and its spacing.
	const corners = uniformArray( Array.from( { length: RINGS }, () => new THREE.Vector4() ), 'vec4' );
	const span = uniform( new THREE.Vector2(), 'ivec2' );
	// The camera, from the field's origin, and how far up the rings blend.
	const view = uniform( new THREE.Vector3() );
	// The landing site, from the field's origin.
	const site = uniform( new THREE.Vector2() );
	const stamps = new Array( RINGS ).fill( - 1 );

	/** The ring that draws the ground at p: the finest that holds it. */
	const ringOf = ( p ) => {

		const d = max( abs( p.x.sub( view.x ) ), abs( p.y.sub( view.y ) ) );
		const k = clamp( int( ceil( log2( max( d, 1 ).div( 18 ) ) ) ), span.x, span.y ).toVar();
		const finer = max( k.sub( 1 ), span.x );
		const c = corners.element( finer );
		const reach = c.z.mul( ROW - 1 );
		const holds = p.x.greaterThan( c.x ).and( p.y.greaterThan( c.y ) ).and( p.x.lessThan( c.x.add( reach ) ) ).and( p.y.lessThan( c.y.add( reach ) ) );
		return select( holds.and( finer.lessThan( k ) ), finer, k );

	};

	/** A ring's triangles at p, as the terrain mesh draws them. */
	const ringAt = ( k, p ) => {

		const c = corners.element( k );
		const g = p.sub( c.xy ).div( c.z ).toVar();
		const i = clamp( floor( g ), 0, ROW - 2 ).toVar();
		const f = clamp( g.sub( i ), 0, 1 ).toVar();
		const first = uint( k ).mul( uint( TEXELS ) ).add( uint( i.y ).mul( uint( ROW ) ) ).add( uint( i.x ) ).toVar();
		const a = rings.element( first ), d = rings.element( first.add( uint( 1 ) ) );
		const b = rings.element( first.add( uint( ROW ) ) ), e = rings.element( first.add( uint( ROW + 1 ) ) );
		const lower = a.add( d.sub( a ).mul( f.x ) ).add( b.sub( a ).mul( f.y ) );
		const upper = e.add( b.sub( e ).mul( f.x.oneMinus() ) ).add( d.sub( e ).mul( f.y.oneMinus() ) );
		return select( f.x.add( f.y ).lessThanEqual( 1 ), lower, upper );

	};

	// Each tree reads its ground once, for both its height and its cover.
	const samples = new WeakMap();
	const sample = ( p ) => {

		if ( samples.has( p ) ) return samples.get( p );
		const k = ringOf( p ).toVar();
		const c = corners.element( k );
		// Rings blend into the next one out over their outer band, as they do on screen.
		const out = max( abs( p.x.sub( view.x ) ), max( abs( p.y.sub( view.y ) ), view.z ) );
		const blend = smoothstep( c.z.mul( 23 ), c.z.mul( 34 ), out ).mul( select( k.lessThan( span.y ), 1, 0 ) );
		const here = ringAt( k, p ), next = ringAt( min( k.add( 1 ), span.y ), p );
		const value = mix( here, next, blend ).toVar();
		samples.set( p, value );
		return value;

	};

	const groundAt = ( p ) => sample( p ).x;

	/** AsteriaFlora keeps the pad, the outpost, the path to it and two
	 *  clearings free of trees. Rings too coarse to show them need this. */
	const clear = ( p ) => {

		const q = p.sub( site ).toVar();
		let ok = float( 1 );
		if ( ! natural ) ok = select( max( abs( q.x ).sub( 56 ), abs( q.y ).sub( 70 ) ).lessThan( 15 ), 0, ok );
		if ( home ) ok = select( q.x.greaterThan( 51 ).and( q.x.lessThan( 104 ) ).and( q.y.greaterThan( - 57 ) ).and( q.y.lessThan( - 27 ) ), 0, ok );
		ok = select( q.y.lessThan( 0 ).and( q.y.greaterThan( - 100 ) ).and( abs( q.x ).lessThan( q.y.mul( - 0.26 ).add( 7 ) ) ), 0, ok );
		for ( const [ x, z ] of [ [ 73, - 12 ], [ 76, 12 ] ] ) {

			const o = q.sub( vec2( x, z ) );
			ok = select( o.dot( o ).lessThan( 64 ), 0, ok );

		}

		return ok;

	};

	const coverAt = ( p ) => sample( p ).y.mul( clear( p ) );

	const tintAt = Fn( ( [ p ] ) => {

		const k = ringOf( p );
		const c = corners.element( k );
		const i = clamp( floor( p.sub( c.xy ).div( c.z ).add( 0.5 ) ), 0, ROW - 1 );
		const packed = uint( rings.element( uint( k ).mul( uint( TEXELS ) ).add( uint( i.y ).mul( uint( ROW ) ) ).add( uint( i.x ) ) ).z );
		return vec3( float( packed.bitAnd( uint( 255 ) ) ), float( packed.shiftRight( uint( 8 ) ).bitAnd( uint( 255 ) ) ), float( packed.shiftRight( uint( 16 ) ) ) ).div( 255 );

	} );

	function upload( x0, z0 ) {

		const { levels, cells, sample: stride, clearance } = terrain.rings;
		let first = - 1, last = - 1;
		for ( let k = 0; k < Math.min( RINGS, levels.length ); k ++ ) {

			const level = levels[ k ];
			if ( ! level?.mesh.visible || ! ( level.step > 0 ) ) continue;
			if ( first < 0 ) first = k;
			last = k;
			corners.array[ k ].set( level.x - cells / 2 * level.step - x0, level.z - cells / 2 * level.step - z0, level.step, 0 );
			if ( stamps[ k ] === level.stamp ) continue;
			stamps[ k ] = level.stamp;
			const raw = level.samples, at = k * TEXELS * 4;
			for ( let t = 0; t < TEXELS; t ++ ) {

				const n = t * stride, o = at + t * 4;
				const byte = ( v ) => Math.max( 0, Math.min( 255, Math.round( v * 255 ) ) );
				data[ o ] = raw[ n ];
				data[ o + 1 ] = raw[ n + 13 ];
				data[ o + 2 ] = byte( raw[ n + 5 ] ) + byte( raw[ n + 6 ] ) * 256 + byte( raw[ n + 7 ] ) * 65536;
				data[ o + 3 ] = raw[ n + 1 ];

			}

			buffer.addUpdateRange( at, TEXELS * 4 );
			buffer.needsUpdate = true;

		}

		span.value.set( Math.max( 0, first ), Math.max( 0, last ) );
		view.value.z = clearance * ( 34 / 128 );
		return first >= 0;

	}

	// --------------------------------------------------------- the field

	const field = createForestField( { scene, camera, seed, kinds, shares, reach: REACH, groundAt, coverAt, tintAt } );
	field.cull = mode;
	field.group.visible = false;
	const heights = [];
	const handover = uniform( 0 );
	const observer = new THREE.Vector3();
	let near = CANOPY_FADE, far = 0, ready = false;

	/** One species, from the near woods' models and the canopy's crown. */
	function addKind( kind, { parts, proxy, map, geometry } ) {

		const box = new THREE.Box3();
		for ( const { geometry: g } of parts ) {

			g.computeBoundingBox();
			box.union( g.boundingBox );

		}

		const leaves = parts[ parts.length - 1 ].geometry.boundingBox;
		const height = box.max.y;
		const crown = { lo: leaves.min, hi: leaves.max };
		const colours = crownColours( proxy, crown );
		const card = { geometry, map, alphaTest: 0.32, side: THREE.DoubleSide, shadow: true };
		const cast = { geometry: shadowOf( crown, colours ), cast: true };
		field.setLadder( kind, { height, levels: [
			parts.map( ( { geometry: g, map: m, leaf } ) => ( { geometry: g, map: m, alphaTest: leaf ? 0.31 : 0, side: leaf ? THREE.DoubleSide : THREE.FrontSide } ) ),
			[ card, cast ], [ card, cast ],
			[ { geometry: hull( crown, colours, height, 1 ) }, cast ],
			[ { geometry: hull( crown, colours, height, 0 ) }, cast ]
		] } );
		heights[ kind ] = height;
		const known = heights.filter( Boolean );
		// A typical tree sets how far blocks merge; the tallest, how far a crown reaches.
		field.uniforms.tree.value = known.reduce( ( a, b ) => a + b, 0 ) / known.length * 0.83;
		field.uniforms.tallest.value = Math.max( ...known ) * 1.08;
		ready = true;

	}

	/** The canopy's share of a crown at range: while the field draws, each tree
	 *  passes from one to the other at a distance of its own within the
	 *  canopy's fade, so the two never show the same tree or leave a gap. */
	function canopy( root, range, growth ) {

		const i = int( floor( root.x.div( SPACING ).add( 0.5 ) ) ), j = int( floor( root.z.div( SPACING ).add( 0.5 ) ) );
		const keep = select( smoothstep( CANOPY_FADE[ 0 ], CANOPY_FADE[ 1 ], range ).lessThanEqual( cellRandom( seed >>> 0, i, j, 13 ) ), 1, 0 );
		return mix( growth, smoothstep( CANOPY_RISE[ 0 ], CANOPY_RISE[ 1 ], range ).mul( keep ), handover );

	}

	/** Where the near woods stand this frame: their observer, and whether they show. */
	function update( x, z, altitude ) {

		observer.set( x, terrain.heightAt( x, z ) + altitude, z );
		near = altitude < CANOPY_FADE[ 1 ] ? CANOPY_FADE : null;

	}

	const eye = new THREE.Vector3();
	let key = null, sky = null;
	/** The share of light left in a shadow: the open sky's, against the sun's and the sky's. */
	function shadeOf() {

		key ??= scene.children.find( ( o ) => o.isDirectionalLight && o.castShadow );
		sky ??= scene.children.find( ( o ) => o.isHemisphereLight );
		if ( ! key || ! sky || ! sun ) return 1;
		const direct = key.intensity * Math.max( 0, sun.y ), open = sky.intensity;
		return open + direct > 0 ? open / ( open + direct ) : 1;

	}

	/** How far a tree can still be seen: before the haze closes in, the ground
	 *  dissolves into the globe, or the widest merged crown sinks under a pixel. */
	function reachFrom( renderer, above ) {

		const fog = scene.fog?.isFogExp2 && scene.fog.density > 0 ? 2.2 / scene.fog.density : Infinity;
		const ground = 0.55 * Math.min( radius * 0.52, Math.max( 110000, 6 * above ) );
		const focal = field.uniforms.focal.value, tallest = field.uniforms.tallest.value;
		let d = 1000;
		for ( ; d < REACH; d *= 1.1 ) {

			const rise = Math.min( 1, above / d );
			if ( focal * tallest * ( Math.sqrt( 1 - rise * rise ) + rise * 16 * 0.6 ) / d < 0.6 ) break;

		}

		return Math.min( REACH, fog, ground, d );

	}

	/** Search for this frame's trees. cover: how much of the ground is drawn
	 *  rather than the globe, from 1 near the ground to 0 in orbit. */
	function frame( renderer, cover = 1 ) {

		const show = ready && cover > 0.35 && terrain.rings.levels.some( ( level ) => level?.mesh.visible );
		field.group.visible = show;
		handover.value = show && near ? 1 : 0;
		if ( ! show ) return;
		camera.updateMatrixWorld();
		eye.setFromMatrixPosition( camera.matrixWorld );
		const above = Math.max( 0, eye.y - terrain.heightAt( eye.x, eye.z ) );
		// Cell by cell, a wide reach would hold the GPU too long.
		far = Math.min( reachFrom( renderer, above ), mode === 'every' ? 40000 : Infinity );
		field.place( renderer, {
			observer, near, far,
			// Trees sink away as the ground dissolves into the globe from orbit.
			fade: THREE.MathUtils.smoothstep( cover, 0.35, 0.8 ),
			slack: 2 ** - 23 / camera.near,
			sun, shade: shadeOf(), fog: scene.fog?.isFogExp2 ? scene.fog.density : 0
		} );
		const { x: x0, z: z0 } = field.group.position;
		view.value.x = eye.x - x0;
		view.value.y = eye.z - z0;
		site.value.set( - x0, - z0 );
		if ( ! upload( x0, z0 ) ) {

			field.group.visible = false;
			return;

		}

		field.search( renderer );

	}

	return {
		mode, addKind, canopy, update, frame, field, kinds,
		/** Species whose models have arrived. */
		get species() {

			return heights.filter( Boolean ).length;

		},
		get far() {

			return far;

		},
		get searchMs() {

			return field.searchMs;

		},
		clearTimes: field.clearTimes,
		counts: ( renderer ) => field.readCounts( renderer ),
		/** Both searches must file the same trees. A wide reach would hold the
		 *  GPU too long cell by cell, so the check searches the nearer 40 km. */
		async check( renderer ) {

			const before = field.uniforms.far.value;
			const reach = Math.min( far, 40000 );
			field.place( renderer, { observer, near, far: reach, fade: field.uniforms.fade.value, slack: field.uniforms.slack.value } );
			const result = await field.check( renderer );
			field.place( renderer, { observer, near, far: before, fade: field.uniforms.fade.value, slack: field.uniforms.slack.value } );
			return result;

		},
		dispose() {

			field.dispose();
			buffer.dispose();

		}
	};

}

/** Average colours of the canopy's crown picture, seen from the side and from
 *  above, and how much of the crown's outline the leaves fill. */
function crownColours( proxy, crown ) {

	const { pixels, width } = proxy, tile = width / 2;
	const average = ( ox, oy, rows ) => {

		const sum = [ 0, 0, 0 ];
		let n = 0, all = 0;
		for ( let j = oy + rows[ 0 ]; j < oy + rows[ 1 ]; j ++ ) for ( let i = ox + 2; i < ox + tile - 2; i ++ ) {

			all ++;
			const p = ( i + j * width ) * 4;
			if ( pixels[ p + 3 ] < 128 ) continue;
			n ++;
			for ( let c = 0; c < 3; c ++ ) sum[ c ] += pixels[ p + c ] / 255;

		}

		return { colour: n ? sum.map( ( v ) => v / n ) : [ 0.05, 0.08, 0.03 ], fill: all ? n / all : 0.5 };

	};

	// The side pictures run from a metre below the root to the crown's top.
	const row = ( y ) => Math.round( 2 + ( y + 1 ) / ( crown.hi.y + 1 ) * ( tile - 4 ) );
	const rows = [ row( crown.lo.y ), Math.max( row( crown.lo.y ) + 1, row( crown.hi.y ) ) ];
	const side = average( 0, 0, rows ), other = average( tile, 0, rows ), top = average( 0, tile, [ 2, tile - 2 ] );
	return {
		side: side.colour.map( ( v, c ) => ( v + other.colour[ c ] ) / 2 ),
		top: top.colour,
		fill: ( side.fill + other.fill ) / 2
	};

}

/** The square a tree's shadow is drawn from: its corners hold the crown's
 *  radius, as wide as the leaves fill, and the height of its middle. */
function shadowOf( crown, colours ) {

	const scale = Math.sqrt( THREE.MathUtils.clamp( colours.fill / ( Math.PI / 4 ), 0.3, 1 ) );
	const r = ( crown.hi.x - crown.lo.x + crown.hi.z - crown.lo.z ) / 4 * scale;
	const y = ( Math.max( 0, crown.lo.y ) + crown.hi.y ) / 2;
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( [ - r, y, - r, r, y, - r, r, y, r, - r, y, r ], 3 ) );
	geometry.setIndex( new THREE.BufferAttribute( new Uint32Array( [ 0, 2, 1, 0, 3, 2 ] ), 1 ) );
	return geometry;

}

/** A crown's stand-in: detail 1 is a trunk and a rounded crown, detail 0 a
 *  low dome. Both fill as much of the outline as the leaves do. */
function hull( crown, colours, height, detail ) {

	const positions = [], normals = [], colors = [], index = [];
	const vertex = ( p, n, c ) => {

		positions.push( ...p );
		normals.push( ...n );
		colors.push( ...c );
		return positions.length / 3 - 1;

	};

	const cx = ( crown.lo.x + crown.hi.x ) / 2, cz = ( crown.lo.z + crown.hi.z ) / 2;
	const y0 = Math.max( 0, crown.lo.y ), y1 = crown.hi.y;
	// An ellipse fills pi / 4 of its box; shrink it to the leaves' share.
	const scale = Math.sqrt( THREE.MathUtils.clamp( colours.fill / ( Math.PI / 4 ), 0.3, 1 ) );
	const rx = ( crown.hi.x - crown.lo.x ) / 2 * scale, rz = ( crown.hi.z - crown.lo.z ) / 2 * scale;
	const ry = ( y1 - y0 ) / 2 * Math.sqrt( scale ), cy = ( y0 + y1 ) / 2;
	// Leaves shade one another: darker low in the crown than at its top.
	const shade = ( up ) => colours.side.map( ( v, c ) => THREE.MathUtils.lerp( v * 0.45, colours.top[ c ] * 0.65, THREE.MathUtils.clamp( up * 0.5 + 0.5, 0, 1 ) ) );
	if ( detail === 1 ) {

		// Three-sided trunk from the root to the crown.
		const bark = [ 0.07, 0.05, 0.035 ], r = Math.max( 0.12, height * 0.012 ), first = positions.length / 3;
		for ( let i = 0; i < 3; i ++ ) {

			const a = i / 3 * Math.PI * 2, n = [ Math.cos( a ), 0, - Math.sin( a ) ];
			vertex( [ n[ 0 ] * r, 0, n[ 2 ] * r ], n, bark );
			vertex( [ n[ 0 ] * r * 0.6, cy, n[ 2 ] * r * 0.6 ], n, bark );

		}

		for ( let i = 0; i < 3; i ++ ) {

			const p = first + i * 2, q = first + ( ( i + 1 ) % 3 ) * 2;
			index.push( p, p + 1, q, q, p + 1, q + 1 );

		}

		const rows = 3, sides = 6, start = positions.length / 3;
		for ( let j = 0; j <= rows; j ++ ) {

			const v = j / rows * Math.PI;
			for ( let i = 0; i < sides; i ++ ) {

				const a = ( i / sides ) * Math.PI * 2 + ( j % 2 ) * ( Math.PI / sides );
				const n = [ Math.sin( v ) * Math.cos( a ), Math.cos( v ), Math.sin( v ) * Math.sin( a ) ];
				vertex( [ cx + n[ 0 ] * rx, cy + n[ 1 ] * ry, cz + n[ 2 ] * rz ], n, shade( n[ 1 ] ) );

			}

		}

		for ( let j = 0; j < rows; j ++ ) for ( let i = 0; i < sides; i ++ ) {

			const a = start + j * sides + i, b = start + j * sides + ( i + 1 ) % sides;
			if ( j > 0 ) index.push( a, b, a + sides );
			if ( j < rows - 1 ) index.push( b, b + sides, a + sides );

		}

	} else {

		// Five sides: a ring at the crown's foot, a shoulder, and the top.
		const sides = 5, base = y0 + ( y1 - y0 ) * 0.15, shoulder = y0 + ( y1 - y0 ) * 0.62;
		const ring = ( y, f, up ) => {

			const start = positions.length / 3;
			for ( let i = 0; i < sides; i ++ ) {

				const a = i / sides * Math.PI * 2, n = [ Math.cos( a ) * ( 1 - up ), up, Math.sin( a ) * ( 1 - up ) ];
				const l = Math.hypot( ...n );
				vertex( [ cx + Math.cos( a ) * rx * f, y, cz + Math.sin( a ) * rz * f ], n.map( ( v ) => v / l ), shade( up * 2 - 1 ) );

			}

			return start;

		};

		const low = ring( base, 1, 0.25 ), high = ring( shoulder, 0.82, 0.6 );
		const tip = vertex( [ cx, y1, cz ], [ 0, 1, 0 ], shade( 1 ) );
		for ( let i = 0; i < sides; i ++ ) {

			const n = ( i + 1 ) % sides;
			index.push( low + i, high + i, low + n, low + n, high + i, high + n, high + i, tip, high + n );

		}

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
	geometry.setAttribute( 'normal', new THREE.Float32BufferAttribute( normals, 3 ) );
	geometry.setAttribute( 'color', new THREE.Float32BufferAttribute( colors, 3 ) );
	geometry.setIndex( new THREE.BufferAttribute( new Uint32Array( index ), 1 ) );
	return geometry;

}
