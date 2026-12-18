// Draw the paths a system's stars and planets trace through the galaxy, in
// the orbital scene, where one unit is one AU and the star sits at the origin.
//
// The star moves, so a planet never returns to where it was: its circle is
// drawn out into a corkscrew behind it, and a lone star leaves a straight
// wake. Each vertex is one moment in the past, placed on the GPU from its age,
// so the paths cost nothing to keep up to date as the orbital day advances.
import * as THREE from 'three/webgpu';
import { attribute, cos, float, mix, sin, uniform, vec3 } from 'three/tsl';
import { addLight } from './AsteriaBelts.js';
import { trailSamples, trailSpan } from './AsteriaDrift.js';

const TURN = 2 * Math.PI;

/**
 * paths: { name, d, rate, phase, colour, star } for each body, in AU, radians
 * a day and radians, as positionAt takes them. A star at the barycentre has
 * d = 0.
 */
export function createTrails( paths ) {

	const group = new THREE.Group();
	group.name = 'Galactic paths';
	group.visible = false;
	const plane = uniform( new THREE.Matrix3() );
	const drift = uniform( new THREE.Vector3() );
	const fade = uniform( 0 );
	const lines = paths.map( path => {

		const now = uniform( 0 ), span = uniform( 0 ), weight = uniform( 0 );
		const age = attribute( 'age', 'float' );
		const ago = age.mul( span );
		const angle = now.add( float( path.rate ).mul( ago ) );
		const local = vec3( cos( angle ).mul( path.d ), 0, sin( angle ).mul( path.d ) );
		const material = addLight( new THREE.LineBasicNodeMaterial() );
		material.positionNode = plane.mul( local ).sub( drift.mul( ago ) );
		// Brightest where the body is now, fading into the past.
		const tail = age.oneMinus().pow( 1.5 );
		// Each planet's own colour, a little stronger than its pale disc.
		const colour = uniform( new THREE.Color( path.colour ) );
		const grey = colour.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		material.colorNode = mix( vec3( grey ), colour, 1.5 ).max( 0 ).mul( tail.mul( weight ).mul( fade ) );
		const line = new THREE.Line( new THREE.BufferGeometry(), material );
		line.name = path.name + ' path';
		line.frustumCulled = false;
		line.renderOrder = 1;
		line.raycast = () => {};
		group.add( line );
		return { path, line, now, span, weight };

	} );

	return {
		group,

		/**
		 * Lay out each path for a wake lasting `days` days. Paths that would
		 * wind more than forty times keep only their last forty turns.
		 */
		configure( days ) {

			for ( const { path, line, span, weight } of lines ) {

				const period = path.rate ? TURN / Math.abs( path.rate ) : Infinity;
				const length = path.rate ? trailSpan( period, days ) : days;
				const count = path.rate ? trailSamples( period, length ) : 64;
				span.value = length;
				// Tight coils pile up into a glowing tube. Dim them to match.
				const turns = path.rate ? length / period : 1;
				weight.value = ( path.star ? 1.6 : 1.5 ) * Math.min( 1, Math.max( 0.22, 2.2 / Math.sqrt( turns ) ) );
				if ( line.geometry.attributes.age?.count === count ) continue;
				const ages = new Float32Array( count );
				for ( let i = 0; i < count; i ++ ) ages[ i ] = i / ( count - 1 );
				line.geometry.dispose();
				line.geometry = new THREE.BufferGeometry();
				line.geometry.setAttribute( 'position', new THREE.BufferAttribute( new Float32Array( count * 3 ), 3 ) );
				line.geometry.setAttribute( 'age', new THREE.BufferAttribute( ages, 1 ) );

			}

		},

		/**
		 * Advance to the orbital day. orientation turns the system's plane into
		 * the scene's axes; velocity is the star's, in AU a day.
		 */
		update( days, orientation, velocity ) {

			plane.value.copy( orientation );
			drift.value.copy( velocity );
			for ( const { path, now } of lines ) {

				const angle = path.phase - path.rate * days;
				now.value = angle - TURN * Math.floor( angle / TURN );

			}

		},

		/** How much of the paths to show, 0 to 1. */
		view( amount ) {

			fade.value = amount;
			group.visible = amount > 0;

		},

		dispose() {

			for ( const { line } of lines ) {

				line.geometry.dispose();
				line.material.dispose();

			}

		}
	};

}
