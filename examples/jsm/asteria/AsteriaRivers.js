import * as THREE from 'three/webgpu';
import {
	Fn, If, Loop, attribute, cameraPosition, cos, float, fwidth, max, mix, normalWorld, positionWorld, sin, smoothstep, storage, texture, uint,
	uniform, vec2, vec3, vec4
} from 'three/tsl';
import { CHORDS, MAX_LINKS, MAX_NODES, depthOf } from './AsteriaDrainage.js';
import { CELLS, SPACING, STEP, createSurveys } from './AsteriaSurveys.js';
import { oceanColour } from './AsteriaWater.js';

/**
 * Valleys and rivers around the pilot. The surveys belong to the planet, not
 * to the flight: the same place is worn the same way on every visit, and
 * neighbouring surveys agree where they meet (see AsteriaSurveys.js).
 *
 * base( x, z ) returns the height of the untouched planet above the sea.
 * margin( x, z ) returns metres outside the prepared landing site.
 * wear says how the planet wears down (AsteriaWear.js).
 */
export function createBasin( { planet, radius, seed, natural, axes, base, margin, wear, frost } ) {

	const local = axes.clone().transpose();
	const vector = new THREE.Vector3();
	// A place in the flight's frame, on the sphere, in metres from the
	// planet's centre along the planet's own axes. And back again.
	function toPlanet( x, z, out ) {

		vector.set( x, Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) ), z ).applyMatrix3( axes );
		out[ 0 ] = vector.x;
		out[ 1 ] = vector.y;
		out[ 2 ] = vector.z;
		return out;

	}

	function toFlight( p, out ) {

		vector.set( p[ 0 ], p[ 1 ], p[ 2 ] ).applyMatrix3( local );
		out[ 0 ] = vector.x;
		out[ 1 ] = vector.z;
		return out;

	}

	const surveys = createSurveys( { radius, natural, seed: ( natural ? planet.seed ?? seed : seed ) >>> 0, base, margin, toPlanet, toFlight, wear, frost } );

	const starts = new THREE.StorageBufferAttribute( new Uint32Array( CELLS * CELLS + 1 ), 1 );
	const links = new THREE.StorageBufferAttribute( new Uint32Array( MAX_LINKS ), 1 );
	const curves = new THREE.StorageBufferAttribute( new Float32Array( MAX_NODES * 12 ), 4 );
	// The survey on show, as the shader finds it: its centre in the flight's
	// frame, the axes of its cube face, and the angle of one cell.
	const uniforms = {
		east: uniform( new THREE.Vector3( 1, 0, 0 ) ), south: uniform( new THREE.Vector3( 0, 0, 1 ) ),
		centre: uniform( new THREE.Vector3() ), axis: uniform( new THREE.Vector3( 0, 1, 0 ) ),
		across: uniform( new THREE.Vector3( 1, 0, 0 ) ), down: uniform( new THREE.Vector3( 0, 0, 1 ) ),
		face: uniform( new THREE.Vector4( radius, 0, 0, radius / SPACING ) ), active: uniform( 0 )
	};

	let shown = null;
	const point = [ 0, 0, 0 ];
	function show( entry ) {

		shown = entry;
		const { survey, face, i, j } = entry;
		survey.packed ??= pack( survey.rivers );
		starts.array.set( survey.rivers.starts );
		links.array.set( survey.rivers.links.subarray( 0, MAX_LINKS ) );
		curves.array.set( survey.packed );
		starts.needsUpdate = links.needsUpdate = curves.needsUpdate = true;
		surveys.lattice.point( face, i * STEP, j * STEP, point );
		if ( natural ) {

			const axis = face >> 1, sign = face & 1 ? 1 : - 1;
			const row = k => new THREE.Vector3( axes.elements[ k ], axes.elements[ k + 3 ], axes.elements[ k + 6 ] );
			const middle = new THREE.Vector3( ...point ).applyMatrix3( local );
			uniforms.centre.value.copy( middle ).y -= radius;
			uniforms.axis.value.copy( row( axis ) ).multiplyScalar( sign );
			uniforms.across.value.copy( row( ( axis + 1 ) % 3 ) );
			uniforms.down.value.copy( row( ( axis + 2 ) % 3 ) );
			const size = sign * point[ axis ];
			uniforms.face.value.set( size, point[ ( axis + 1 ) % 3 ] / size, point[ ( axis + 2 ) % 3 ] / size, 1 / surveys.lattice.angle );
			// Ripples lean along the grid, laid flat at the survey's centre.
			const up = middle.normalize();
			for ( const [ name, from ] of [ [ 'east', uniforms.across ], [ 'south', uniforms.down ] ] ) {

				const direction = uniforms[ name ].value.copy( from.value );
				direction.addScaledVector( up, - direction.dot( up ) ).normalize();

			}

		} else uniforms.centre.value.set( point[ 0 ], 0, point[ 2 ] );
		uniforms.active.value = 1;

	}

	// Run survey work for a few milliseconds of each frame. Returns true when
	// the ground has changed. Parked or walking, the ground stays as it is.
	function advance( x, z, height, dt, parked ) {

		const changed = surveys.advance( x, z, height, dt, parked );
		const owner = surveys.focus( x, z );
		if ( owner && owner !== shown && owner.survey ) show( owner );
		return changed;

	}

	function shape( x, z, h, water, limit ) {

		return surveys.shape( x, z, h, water, limit );

	}

	// Cells of the survey on show under a place in the flight's frame.
	function cellOf( here ) {

		const { centre } = uniforms;
		if ( ! natural ) return vec2( here.x.sub( centre.x ), here.z.sub( centre.z ) ).div( SPACING ).add( CELLS / 2 );
		const { axis, across, down, face } = uniforms;
		// Angles from the survey's centre, worked out from small offsets so
		// that 32-bit floats keep their precision a whole planet away.
		const d = here.sub( centre ).toVar();
		const out = d.dot( axis ).toVar(), size = face.x.add( out );
		const tu = d.dot( across ).sub( face.y.mul( out ) ).div( size ), tv = d.dot( down ).sub( face.z.mul( out ) ).div( size );
		const u = tu.div( face.y.mul( face.y ).add( 1 ).add( face.y.mul( tu ) ) ).atan();
		const v = tv.div( face.z.mul( face.z ).add( 1 ).add( face.z.mul( tv ) ) ).atan();
		return vec2( u, v ).mul( face.w ).add( CELLS / 2 );

	}

	function dispose() {

		shown = null;
		surveys.dispose();
		for ( const buffer of [ starts, links, curves ] ) buffer.dispose?.();

	}

	return { advance, shape, cellOf, dispose, starts, links, curves, uniforms, surveys, natural, get survey() {

		return shown?.survey ?? null;

	} };

}

// Two ends and a control point, both widths, then the fall at both ends.
// Neighbouring links share the fall at their common end, so white water
// builds up and dies away along the river.
function pack( { count, px, py, bend, next, trunk, width, level } ) {

	const data = new Float32Array( count * 12 );
	const fall = k => {

		const j = k < 0 ? - 1 : next[ k ];
		if ( j < 0 ) return 0;
		return ( level[ k ] - level[ j ] ) / ( Math.max( 0.2, Math.hypot( px[ j ] - px[ k ], py[ j ] - py[ k ] ) ) * SPACING );

	};

	const at = k => trunk[ k ] < 0 ? fall( k ) : ( fall( k ) + fall( trunk[ k ] ) ) / 2;
	for ( let k = 0; k < count; k ++ ) {

		const j = next[ k ] < 0 ? k : next[ k ];
		data.set( [
			px[ k ], py[ k ], 2 * bend[ k * 2 ] - ( px[ k ] + px[ j ] ) / 2, 2 * bend[ k * 2 + 1 ] - ( py[ k ] + py[ j ] ) / 2,
			px[ j ], py[ j ], width[ k ], width[ j ],
			at( k ), at( j ), 0, 0
		], k * 12 );

	}

	return data;

}

// Find the nearest reach for each pixel of ground, rather than laying a strip
// of water over it. Banks stay exact at any distance and cannot flicker
// against the terrain. x: metres outside the water, y: width, z: fall,
// w: direction of flow.
function nearestReach( { starts, links, curves }, cell ) {

	const first = storage( starts, 'uint', CELLS * CELLS + 1 ).toReadOnly();
	const list = storage( links, 'uint', MAX_LINKS ).toReadOnly();
	const curve = storage( curves, 'vec4', MAX_NODES * 3 ).toReadOnly();

	return Fn( () => {

		const result = vec4( 1000, 1, 0, 0 ).toVar();
		const p = cell.toVar();
		const inside = p.x.greaterThan( 1 ).and( p.y.greaterThan( 1 ) ).and( p.x.lessThan( CELLS - 2 ) ).and( p.y.lessThan( CELLS - 2 ) );
		If( inside, () => {

			const index = uint( p.y.add( 0.5 ).floor() ).mul( CELLS ).add( uint( p.x.add( 0.5 ).floor() ) ).toVar();
			const begin = first.element( index ).toVar(), end = first.element( index.add( 1 ) ).min( MAX_LINKS ).toVar();
			Loop( { start: begin, end, type: 'uint', condition: '<' }, ( { i } ) => {

				const id = list.element( i ).mul( 3 ).toVar();
				const head = curve.element( id ).toVar(), tail = curve.element( id.add( 1 ) ).toVar();
				const a = head.xy, m = head.zw, b = tail.xy;
				const from = vec2( a ).toVar();
				for ( let s = 1; s <= CHORDS; s ++ ) {

					const t = s / CHORDS;
					const to = a.mul( ( 1 - t ) ** 2 ).add( m.mul( 2 * t * ( 1 - t ) ) ).add( b.mul( t * t ) ).toVar();
					const run = to.sub( from ).toVar(), offset = p.sub( from ).toVar();
					const along = offset.dot( run ).div( run.dot( run ).max( 1e-9 ) ).clamp( 0, 1 ).toVar();
					const u = along.add( s - 1 ).div( CHORDS ).toVar();
					const width = mix( tail.z, tail.w, u ).toVar();
					const edge = offset.sub( run.mul( along ) ).length().mul( SPACING ).sub( width.mul( 0.5 ) ).toVar();
					If( edge.lessThan( result.x ), () => {

						// The tangent of the curve turns smoothly along the link.
						const heading = mix( m.sub( a ), b.sub( m ), u );
						const drop = curve.element( id.add( 2 ) ).xy;
						result.assign( vec4( edge, width, mix( drop.x, drop.y, u ), heading.y.atan( heading.x ) ) );

					} );
					from.assign( to );

				}

			} );

		} );
		return result;

	} )();

}

// Where each pixel of ground lies on the survey, and its nearest river.
export function findBanks( basin, radius ) {

	if ( basin.banks ) return basin.banks;
	const { active } = basin.uniforms;
	const ground = positionWorld.xz;
	const d2 = ground.dot( ground );
	const drop = d2.negate().div( d2.negate().add( radius * radius ).max( 0 ).sqrt().add( radius ) );
	const here = vec3( ground.x, drop, ground.y );
	// Whole cells across the survey, then metres from its centre.
	const cell = basin.cellOf( here ).toVar();
	const offsetCells = cell.sub( CELLS / 2 ).abs();
	const reachCells = max( offsetCells.x, offsetCells.y );
	// Keep each survey's painted water inside its own owned ground (with a soft
	// fade across the border band) so it never paints across another survey's hills.
	const ownerFade = basin.natural
		? smoothstep( STEP * 0.5 + 14, STEP * 0.5 - 14, reachCells )
		: smoothstep( CELLS * 0.5 - 4, CELLS * 0.5 - 24, reachCells );
	const metres = cell.sub( CELLS / 2 ).mul( SPACING ).toVar();
	const reach = nearestReach( basin, cell ).toVar();
	return basin.banks = { ground, metres, reach, ownerFade, edge: mix( 1000, reach.x, active.mul( ownerFade ) ) };

}

// Paint running water and damp banks into the ground material.
export function applyRivers( material, basin, radius, { storm, light, ripples }, clock ) {

	const { east, south, active } = basin.uniforms;
	const { ground, metres, reach, ownerFade } = findBanks( basin, radius );
	const width = reach.y, fall = reach.z.max( 0 );
	const pixel = fwidth( ground ).length().max( 0.004 );
	// Bars and undercuts break up the bank. They stay put as water goes by.
	const bar = scale => texture( ripples, metres.mul( scale ) ).level( pixel.mul( scale * 128 ).max( 1 ).log2() ).b.sub( 0.502 );
	const edge = reach.x.add( bar( 0.0083 ).mul( width.mul( 0.11 ).min( 3.4 ) ) ).add( bar( 0.037 ).mul( width.mul( 0.05 ).min( 1.3 ) ) ).toVar();
	// A stream thinner than a pixel keeps its share of the colour.
	const share = width.add( 1.5 ).div( pixel ).clamp( 0, 1 );
	const sea = smoothstep( - 0.5, - 0.04, attribute( 'elevation', 'float' ) );
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
	// Water rests in valley bottoms and gentle rapids; never paint water onto steep cliff faces.
	const valleyFloor = smoothstep( 0.72, 0.90, normalWorld.normalize().dot( up ) );
	const cover = smoothstep( pixel.mul( - 0.75 ), pixel.mul( 0.75 ), edge ).oneMinus().mul( share ).mul( sea ).mul( active ).mul( ownerFade ).mul( valleyFloor );

	const across = edge.mul( 2 ).div( width ).add( 1 ).clamp( 0, 1 );
	const depth = across.mul( across ).oneMinus().mul( width.mul( 0.052 ).add( 0.5 ) );
	const heading = vec2( cos( reach.w ), sin( reach.w ) );
	const rapid = smoothstep( 0.03, 0.17, fall );
	// Friction holds back the water along both banks.
	const speed = fall.mul( 24 ).add( 0.75 ).min( 4.6 ).mul( across.mul( across ).mul( 0.6 ).oneMinus() );
	const flow = heading.mul( speed );

	// Carry the ripples downstream in two overlapping phases, so a bend never
	// stretches the pattern for longer than three seconds.
	const beat = clock.mul( 0.34 );
	const one = beat.fract(), two = beat.add( 0.5 ).fract();
	const weight = one.mul( 2 ).sub( 1 ).abs();
	function ripple( scale ) {

		const lod = pixel.mul( scale * 128 ).max( 1 ).log2();
		const at = phase => texture( ripples, metres.sub( flow.mul( phase.sub( 0.5 ).div( 0.34 ) ) ).mul( scale ) ).level( lod ).rgb.sub( 0.502 );
		return mix( at( one ), at( two ).add( 0 ), weight );

	}

	const broad = ripple( 0.043 ), fine = ripple( 0.19 );
	const slope = broad.xy.mul( 0.2 ).add( fine.xy.mul( 0.34 ) ).mul( rapid.mul( 1.5 ).add( 0.8 ) );
	const tilt = east.mul( slope.x ).add( south.mul( slope.y ) );
	const normal = up.sub( vec3( tilt.x, 0, tilt.z ) ).normalize();
	const eye = cameraPosition.sub( positionWorld );
	// Fresh water carries silt and leaf stain. It is greener than the sea,
	// and dark over a deep bed, so most of its brightness is reflected sky.
	const shallows = depth.mul( - 0.95 ).exp();
	const tint = mix( vec3( 0.012, 0.052, 0.05 ), vec3( 0.082, 0.15, 0.098 ), shallows );
	const surface = oceanColour( shallows, normal, up, light, eye.normalize(), eye, storm, float( 0 ), tint );
	const grain = broad.z.mul( 0.6 ).add( fine.z );
	const churn = smoothstep( mix( 0.46, - 0.2, rapid ), mix( 0.66, 0.25, rapid ), grain ).mul( rapid.mul( 0.9 ).add( 0.1 ) );
	const lap = smoothstep( - 0.55, - 0.05, edge ).mul( 0.24 );
	const sunUp = smoothstep( - 0.06, 0.21, light.dot( up ) );
	const water = mix( surface, vec3( 0.84, 0.93, 0.92 ), churn.max( lap ) ).mul( sunUp.mul( 0.93 ).add( 0.07 ) );

	// Clear shallows show the bed. Foam and a low viewing angle hide it.
	const facing = normal.dot( eye.normalize() ).clamp( 0, 1 );
	const body = depth.mul( - 2.3 ).exp().mul( 0.78 ).mul( facing ).mul( churn.oneMinus() ).oneMinus();
	const opacity = cover.mul( body );
	const damp = smoothstep( 0.2, 3.4, edge ).oneMinus().mul( sea ).mul( active ).mul( ownerFade ).mul( valleyFloor ).mul( 0.46 );
	material.colorNode = material.colorNode.mul( mix( vec3( 1 ), vec3( 0.74, 0.69, 0.6 ), damp ) ).mul( opacity.oneMinus() );
	material.emissiveNode = mix( material.emissiveNode, water, opacity );
	// Wet stone shines.
	material.roughnessNode = mix( material.roughnessNode, 0.34, damp.mul( 1.9 ) );

}

export { depthOf };
