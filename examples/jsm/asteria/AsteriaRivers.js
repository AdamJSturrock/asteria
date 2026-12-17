import * as THREE from 'three/webgpu';
import {
	Fn, If, Loop, attribute, cameraPosition, cos, float, fwidth, mix, positionWorld, sin, smoothstep, storage, texture, uint,
	uniform, vec2, vec3, vec4
} from 'three/tsl';
import { CHORDS, MAX_LINKS, MAX_NODES, carve, depthOf, surveyDrainage } from './AsteriaDrainage.js';
import { oceanColour } from './AsteriaWater.js';

// One survey covers 41 km. Its neighbours sit 20 km apart, so a pilot always
// has at least 10 km of finished valleys in every direction.
const CELLS = 512, SPACING = 80, STRIDE = 20000;
const HANDOVER = 13000;

const smooth = THREE.MathUtils.smoothstep;

/**
 * Valleys and rivers around the pilot. The survey belongs to the planet, not
 * to the flight: the same place is worn the same way on every visit.
 *
 * base( x, z ) returns the height of the untouched planet above the sea.
 * margin( x, z ) returns metres outside the prepared landing site.
 */
export function createBasin( { planet, radius, seed, natural, axes, base, margin } ) {

	const local = axes.clone().transpose();
	const point = new THREE.Vector3(), spot = new THREE.Vector3();
	const sag = ( x, z ) => {

		const d = x * x + z * z;
		return - d / ( radius + Math.sqrt( Math.max( 0, radius * radius - d ) ) );

	};

	// Surveys sit on a lattice fixed to the planet, one face of a cube at a
	// time. A prepared site follows its own frame, so its lattice does too.
	function anchorAt( x, z ) {

		if ( ! natural ) {

			const i = Math.round( x / STRIDE ), j = Math.round( z / STRIDE );
			return { key: 'site/' + i + '/' + j, i, j, face: 6, east: new THREE.Vector3( 1, 0, 0 ), south: new THREE.Vector3( 0, 0, 1 ), x: i * STRIDE, z: j * STRIDE };

		}

		point.set( x, radius + sag( x, z ), z ).applyMatrix3( axes );
		const size = [ Math.abs( point.x ), Math.abs( point.y ), Math.abs( point.z ) ];
		const axis = size[ 0 ] > size[ 1 ] && size[ 0 ] > size[ 2 ] ? 0 : size[ 1 ] > size[ 2 ] ? 1 : 2;
		const sign = Math.sign( point.getComponent( axis ) ) || 1;
		const u = ( axis + 1 ) % 3, v = ( axis + 2 ) % 3;
		const step = STRIDE / radius;
		const i = Math.round( Math.atan( point.getComponent( u ) / size[ axis ] ) / step );
		const j = Math.round( Math.atan( point.getComponent( v ) / size[ axis ] ) / step );
		const up = new THREE.Vector3().setComponent( axis, sign ).setComponent( u, Math.tan( i * step ) ).setComponent( v, Math.tan( j * step ) ).normalize();
		const east = new THREE.Vector3().setComponent( u, 1 );
		east.addScaledVector( up, - east.dot( up ) ).normalize();
		const south = new THREE.Vector3().crossVectors( east, up );
		const face = axis * 2 + ( sign > 0 ? 1 : 0 );
		// Both directions are stored in the tangent frame of this flight.
		return { key: face + '/' + i + '/' + j, i, j, face, up: up.applyMatrix3( local ), east: east.applyMatrix3( local ), south: south.applyMatrix3( local ) };

	}

	// Offsets in metres from the middle of a survey.
	function offsets( anchor, x, z, out ) {

		if ( ! natural ) return out.set( x - anchor.x, z - anchor.z );
		const { east, south } = anchor, y = radius + sag( x, z );
		return out.set( east.x * x + east.y * y + east.z * z, south.x * x + south.y * y + south.z * z );

	}

	const half = CELLS / 2;
	const place = new THREE.Vector2();

	function* build( anchor ) {

		const heights = new Float32Array( CELLS * CELLS );
		const guard = natural ? null : new Float32Array( CELLS * CELLS );
		for ( let j = 0; j < CELLS; j ++ ) {

			for ( let i = 0; i < CELLS; i ++ ) {

				const a = ( i - half ) * SPACING, b = ( j - half ) * SPACING;
				if ( natural ) {

					spot.copy( anchor.up ).multiplyScalar( Math.sqrt( radius * radius - a * a - b * b ) )
						.addScaledVector( anchor.east, a ).addScaledVector( anchor.south, b );

				} else spot.set( anchor.x + a, 0, anchor.z + b );
				const k = j * CELLS + i;
				// Round to a millimetre. The last bits of a height depend on the
				// direction of approach and must not decide where water turns.
				heights[ k ] = Math.round( base( spot.x, spot.z ) * 1000 ) / 1000;
				// The outpost and its ramp reach 45 m beyond the pad.
				if ( guard ) guard[ k ] = 1 - smooth( margin( spot.x, spot.z ), 95, 330 );

			}

			yield;

		}

		const key = Math.imul( anchor.i, 73856093 ) ^ Math.imul( anchor.j, 19349663 ) ^ Math.imul( anchor.face + 1, 83492791 );
		const survey = yield* surveyDrainage( { heights, n: CELLS, spacing: SPACING, guard, seed: ( natural ? planet.seed : seed ) ^ key } );
		survey.packed = pack( survey.rivers );
		return survey;

	}

	const starts = new THREE.StorageBufferAttribute( new Uint32Array( CELLS * CELLS + 1 ), 1 );
	const links = new THREE.StorageBufferAttribute( new Uint32Array( MAX_LINKS ), 1 );
	const curves = new THREE.StorageBufferAttribute( new Float32Array( MAX_NODES * 12 ), 4 );
	const uniforms = {
		east: uniform( new THREE.Vector3( 1, 0, 0 ) ), south: uniform( new THREE.Vector3( 0, 0, 1 ) ),
		offset: uniform( new THREE.Vector2() ), active: uniform( 0 )
	};

	let active = null, pending = null;

	function activate( { anchor, survey } ) {

		active = { anchor, survey };
		starts.array.set( survey.rivers.starts );
		links.array.set( survey.rivers.links.subarray( 0, MAX_LINKS ) );
		curves.array.set( survey.packed );
		starts.needsUpdate = links.needsUpdate = curves.needsUpdate = true;
		uniforms.east.value.copy( anchor.east );
		uniforms.south.value.copy( anchor.south );
		if ( natural ) uniforms.offset.value.set( anchor.east.y * radius, anchor.south.y * radius );
		else uniforms.offset.value.set( - anchor.x, - anchor.z );
		uniforms.active.value = 1;
		survey.packed = null;

	}

	// Run the survey for a few milliseconds of each frame. Returns true when
	// the ground has changed. Parked or walking, the ground stays as it is.
	function advance( x, z, height, dt, parked ) {

		if ( height > ( natural ? 14000 : 500000 ) ) return false;
		const away = active ? offsets( active.anchor, x, z, place ) : null;
		if ( ! active || Math.max( Math.abs( away.x ), Math.abs( away.y ) ) > HANDOVER ) {

			if ( active && height > 9000 ) return false;
			const anchor = anchorAt( x, z );
			if ( anchor.key !== active?.anchor.key && anchor.key !== pending?.anchor.key ) pending = { anchor, work: build( anchor ), survey: null };

		}

		if ( ! pending ) return false;
		// A prepared site must be complete before its pilot can see it.
		const now = ! natural && ! active && height < 5000;
		const deadline = performance.now() + THREE.MathUtils.clamp( dt * 260, 3, 9 );
		while ( ! pending.survey && ( now || performance.now() < deadline ) ) {

			const step = pending.work.next();
			if ( step.done ) pending.survey = step.value;

		}

		if ( ! pending.survey || parked && ( active || natural ) ) return false;
		activate( pending );
		pending = null;
		return true;

	}

	const cell = new THREE.Vector2();
	function shape( x, z, h, water ) {

		if ( water ) water.edge = water.valley = Infinity;
		if ( ! active ) return h;
		offsets( active.anchor, x, z, cell );
		return carve( active.survey, cell.x / SPACING + half, cell.y / SPACING + half, h, water );

	}

	function dispose() {

		active = pending = null;
		for ( const buffer of [ starts, links, curves ] ) buffer.dispose?.();

	}

	return { advance, shape, dispose, starts, links, curves, uniforms, get survey() {

		return active?.survey ?? null;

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
	const { east, south, offset, active } = basin.uniforms;
	const ground = positionWorld.xz;
	const d2 = ground.dot( ground );
	const drop = d2.negate().div( d2.negate().add( radius * radius ).max( 0 ).sqrt().add( radius ) );
	const here = vec3( ground.x, drop, ground.y );
	// Metres across the survey, then whole cells.
	const metres = vec2( here.dot( east ), here.dot( south ) ).add( offset ).toVar();
	const cell = metres.div( SPACING ).add( CELLS / 2 );
	const reach = nearestReach( basin, cell ).toVar();
	return basin.banks = { ground, metres, reach, edge: mix( 1000, reach.x, active ) };

}

// Paint running water and damp banks into the ground material.
export function applyRivers( material, basin, radius, { storm, light, ripples }, clock ) {

	const { east, south, active } = basin.uniforms;
	const { ground, metres, reach } = findBanks( basin, radius );
	const width = reach.y, fall = reach.z.max( 0 );
	const pixel = fwidth( ground ).length().max( 0.004 );
	// Bars and undercuts break up the bank. They stay put as water goes by.
	const bar = scale => texture( ripples, metres.mul( scale ) ).level( pixel.mul( scale * 128 ).max( 1 ).log2() ).b.sub( 0.502 );
	const edge = reach.x.add( bar( 0.0083 ).mul( width.mul( 0.11 ).min( 3.4 ) ) ).add( bar( 0.037 ).mul( width.mul( 0.05 ).min( 1.3 ) ) ).toVar();
	// A stream thinner than a pixel keeps its share of the colour.
	const share = width.add( 1.5 ).div( pixel ).clamp( 0, 1 );
	const sea = smoothstep( - 0.5, - 0.04, attribute( 'elevation', 'float' ) );
	const cover = smoothstep( pixel.mul( - 0.75 ), pixel.mul( 0.75 ), edge ).oneMinus().mul( share ).mul( sea ).mul( active );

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
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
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
	const damp = smoothstep( 0.2, 3.4, edge ).oneMinus().mul( sea ).mul( active ).mul( 0.46 );
	material.colorNode = material.colorNode.mul( mix( vec3( 1 ), vec3( 0.74, 0.69, 0.6 ), damp ) ).mul( opacity.oneMinus() );
	material.emissiveNode = mix( material.emissiveNode, water, opacity );
	// Wet stone shines.
	material.roughnessNode = mix( material.roughnessNode, 0.34, damp.mul( 1.9 ) );

}

export { depthOf };
