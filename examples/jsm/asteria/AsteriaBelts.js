// Draw a system's asteroid belts and comets in the orbital scene, where one
// unit is one AU and +Y is north.
//
// Every asteroid follows its own Keplerian orbit, solved on the GPU each
// frame, so the inner belt overtakes the outer and the Trojans keep pace with
// their giant. Each is a point of reflected starlight in the colour of what
// it is made of. Faint wide dust follows the same orbits and gives the belt a
// glow. A comet is a coma round its nucleus with up to three tails: blue,
// orange or violet ions pointing straight away from the star, a curved fan of
// dust lagging along the orbit, and a thin yellow sodium tail close in.
import * as THREE from 'three/webgpu';
import {
	attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, exp, float, instanceIndex, instancedArray, max, mix,
	positionLocal, sin, smoothstep, uniform, uv, varying, vec3, vec4, wgslFn
} from 'three/tsl';
import { beltParticles, cometState } from './AsteriaSmallBodies.js';

// The same orbit as orbitPosition, on the GPU.
const keplerPosition = wgslFn( `
fn keplerPosition( shape: vec4<f32>, motion: vec4<f32>, days: f32 ) -> vec3<f32> {

	let a = shape.x;
	let e = shape.y;
	let turns = motion.y - days / motion.z;
	let m = 6.2831853 * ( turns - round( turns ) );
	var E = m + e * sin( m );
	for ( var k = 0; k < 5; k ++ ) {

		E = E - ( E - e * sin( E ) - m ) / ( 1.0 - e * cos( E ) );

	}

	let p = a * ( cos( E ) - e );
	let q = a * sqrt( 1.0 - e * e ) * sin( E );
	let co = cos( shape.w );
	let so = sin( shape.w );
	let cw = cos( motion.x );
	let sw = sin( motion.x );
	let ci = cos( shape.z );
	let si = sin( shape.z );
	let x = p * ( co * cw - so * sw * ci ) - q * ( co * sw + so * cw * ci );
	let y = p * ( so * cw + co * sw * ci ) + q * ( co * cw * ci - so * sw );
	let z = p * sw * si + q * cw * si;
	return vec3<f32>( x, z, y );

}
` );

// Add light without painting coverage into the orbital pass's alpha, which
// decides how much of the star field shows behind it.
export function addLight( material ) {

	material.transparent = true;
	material.depthWrite = false;
	material.blending = THREE.CustomBlending;
	material.blendSrc = THREE.SrcAlphaFactor;
	material.blendDst = THREE.OneFactor;
	material.blendSrcAlpha = THREE.ZeroFactor;
	material.blendDstAlpha = THREE.OneFactor;
	return material;

}

// One triangle round a unit disc.
function pointTriangle() {

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( [ - 1.732051, - 1, 0, 1.732051, - 1, 0, 0, 2, 0 ], 3 ) );
	geometry.setAttribute( 'uv', new THREE.Float32BufferAttribute( [ - 1.732051, - 1, 1.732051, - 1, 0, 2 ], 2 ) );
	return geometry;

}

// Show what each body is made of a little more strongly than the eye would.
const saturate = ( rgb, amount ) => {

	const grey = rgb.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
	return mix( vec3( grey ), rgb, amount ).max( 0 );

};

/**
 * Belts and comets for one system, from smallBodiesFor. focal: pixels per
 * unit of view depth, shared with the page. luminosity: the stars' light
 * relative to the Sun.
 */
export function createSmallBodies( bodies, { focal, luminosity, sunColour, quality = 1 } ) {

	const { system } = bodies;
	const group = new THREE.Group();
	group.name = 'Small bodies';
	const days = uniform( 0 );
	const light = uniform( new THREE.Vector3() );
	const sun = uniform( new THREE.Color( sunColour ) );
	const beltFade = uniform( 1 );
	const stores = [], meshes = [];
	const store = ( array, type ) => {

		const node = instancedArray( array, type );
		stores.push( node );
		return node.toReadOnly().element( instanceIndex );

	};

	// Starlight on the body, compressed more than the planets' lighting so
	// the cold outer belts stay visible.
	const starlight = centre => {

		const r = centre.sub( light ).length().max( 1e-4 );
		return sun.mul( float( luminosity ).div( r.mul( r ) ).pow( 0.16 ).clamp( 0.4, 2 ) );

	};

	for ( const belt of bodies.belts ) {

		const scale = belt.kind === 'trojan' ? 0.22 : belt.kind === 'ice' ? 0.7 : 1;
		const count = Math.round( ( 9000 + 15000 * Math.min( 1, Math.log10( belt.bodies + 1 ) / 7 ) ) * scale * quality );
		const data = beltParticles( belt, system, count );
		const reach = Math.sqrt( belt.inner * belt.outer );

		// Points of light, a pixel or two across wherever the camera is.
		{

			const shape = store( data.orbit, 'vec4' ), motion = store( data.motion, 'vec4' ), colour = store( data.colour, 'vec4' );
			const centre = keplerPosition( shape, motion, days );
			const view = cameraViewMatrix.mul( vec4( centre, 1 ) ).xyz;
			const distance = view.length();
			const pixel = view.z.negate().max( 1e-9 ).div( focal );
			// From far away the belt is a band of overlapping points. Share a
			// steady brightness between them, until each stands on its own.
			// Judge the crowd from no nearer than a third of the way to the
			// star, so outlying bodies near the camera do not speckle the view.
			const spread = focal.mul( reach ).div( max( distance, cameraPosition.sub( light ).length().mul( 0.35 ) ) );
			const crowd = float( count * 2 * reach / ( 2 * Math.PI * Math.max( belt.outer - belt.inner, reach * 0.12 ) ) ).div( spread.mul( spread ) );
			const share = float( 0.5 ).div( crowd ).min( 1 );
			const size = motion.w.sqrt().mul( 0.55 ).add( 0.9 ).mul( share.oneMinus().mul( 0.25 ).oneMinus() );
			const material = addLight( new THREE.MeshBasicNodeMaterial() );
			material.positionNode = centre.add( cameraWorldMatrix.mul( vec4( positionLocal, 0 ) ).xyz.mul( pixel.mul( size ) ) );
			// Metal ones glint as they tumble.
			const glint = colour.w.mul( sin( days.mul( 2.1 ).add( motion.y.mul( 913 ) ) ).max( 0 ).pow( 24 ) ).mul( 5 ).add( 1 );
			const energy = varying( saturate( colour.rgb, 1.6 ).mul( starlight( centre ) ).mul( share ).mul( glint ).mul( motion.w.pow( 0.35 ) ).mul( beltFade ).mul( 1.3 ) );
			const r = uv().dot( uv() );
			material.colorNode = energy.mul( r.mul( - 2.6 ).exp() );
			const mesh = new THREE.Mesh( pointTriangle(), material );
			mesh.count = count;
			mesh.frustumCulled = false;
			mesh.renderOrder = 3;
			mesh.name = belt.name;
			mesh.raycast = () => {};
			meshes.push( mesh );

		}

		// Wide, faint dust on the same orbits.
		{

			const n = data.haze.orbit.length / 4;
			const shape = store( data.haze.orbit, 'vec4' ), motion = store( data.haze.motion, 'vec4' ), colour = store( data.haze.colour, 'vec4' );
			const centre = keplerPosition( shape, motion, days );
			const radius = motion.w;
			const distance = centre.sub( cameraPosition ).length();
			const material = addLight( new THREE.MeshBasicNodeMaterial() );
			material.positionNode = centre.add( cameraWorldMatrix.mul( vec4( positionLocal, 0 ) ).xyz.mul( radius ) );
			// Fade a cloud out from inside it, rather than fill the screen.
			const inside = smoothstep( radius.mul( 0.4 ), radius.mul( 2.5 ), distance );
			const strength = belt.kind === 'ice' ? 0.07 : belt.kind === 'trojan' ? 0.03 : 0.045;
			const energy = varying( saturate( colour.rgb, 1.6 ).mul( starlight( centre ) ).mul( inside ).mul( beltFade ).mul( strength ) );
			const r = uv().dot( uv() );
			material.colorNode = energy.mul( r.mul( - 1.6 ).exp() );
			const mesh = new THREE.Mesh( pointTriangle(), material );
			mesh.count = n;
			mesh.frustumCulled = false;
			mesh.renderOrder = 2;
			mesh.name = belt.name + ' dust';
			mesh.raycast = () => {};
			meshes.push( mesh );

		}

	}

	const comets = bodies.comets.map( comet => createComet( comet, { focal, sun, days } ) );
	for ( const mesh of meshes ) group.add( mesh );
	for ( const comet of comets ) group.add( comet.group );

	return {
		group, belts: bodies.belts, comets: bodies.comets,

		/** Move everything to the orbital day, with the star's light at origin. */
		update( day, origin ) {

			days.value = day;
			light.value.copy( origin );
			for ( const comet of comets ) comet.update( day, origin );

		},

		/** fade: how much of the belts to show, 0 to 1. Comets always shine. */
		view( fade ) {

			beltFade.value = fade;
			for ( const mesh of meshes ) mesh.visible = fade > 0.002;

		},

		/** How a comet stands today, for describing it. */
		stateOf( index ) {

			return comets[ index ]?.state;

		},

		dispose() {

			for ( const mesh of meshes ) {

				mesh.geometry.dispose();
				mesh.material.dispose();

			}

			for ( const comet of comets ) comet.dispose();
			for ( const node of stores ) node.value.dispose?.();
			group.removeFromParent();

		}

	};

}

const SEGMENTS = 48;

// Three ribbons, each a strip of quads from the nucleus outwards: dust, ions,
// sodium.
function tailGeometry() {

	const position = [], along = [], across = [], kind = [], index = [];
	for ( let tail = 0; tail < 3; tail ++ ) {

		const start = position.length / 3;
		for ( let i = 0; i <= SEGMENTS; i ++ ) {

			const s = ( i / SEGMENTS ) ** 1.6;
			for ( const side of [ - 1, 1 ] ) {

				position.push( 0, 0, 0 );
				along.push( s );
				across.push( side );
				kind.push( tail );

			}

			if ( i < SEGMENTS ) {

				const a = start + i * 2;
				index.push( a, a + 1, a + 2, a + 1, a + 3, a + 2 );

			}

		}

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( position, 3 ) );
	geometry.setAttribute( 'along', new THREE.Float32BufferAttribute( along, 1 ) );
	geometry.setAttribute( 'across', new THREE.Float32BufferAttribute( across, 1 ) );
	geometry.setAttribute( 'tail', new THREE.Float32BufferAttribute( kind, 1 ) );
	geometry.setIndex( index );
	return geometry;

}

function createComet( comet, { focal, sun, days } ) {

	const group = new THREE.Group();
	group.name = comet.name;
	const away = uniform( new THREE.Vector3( 1, 0, 0 ) ); // from the star
	const trail = uniform( new THREE.Vector3( 0, 0, 1 ) ); // opposite the motion
	const lengths = uniform( new THREE.Vector3() ); // dust, ions, sodium in AU
	const nucleus = uniform( new THREE.Vector3() );
	const glow = uniform( 0 );
	const coma = uniform( 0 );
	const tint = ( rgb, amount = 1 ) => uniform( new THREE.Color().setRGB( ...rgb.map( c => c * amount ) ) );
	const dustColour = tint( comet.glow.dust ), ionColour = tint( comet.glow.ion ), sodiumColour = tint( [ 1, 0.7, 0.14 ] );
	const comaColour = tint( comet.glow.coma );
	const dustiness = float( Math.min( 2.5, 0.35 + comet.glow.dustiness ) ), gas = float( Math.min( 2.5, 0.4 + comet.glow.gas * 0.5 ) );

	// Tails: billboarded ribbons that widen away from the nucleus.
	const tails = new THREE.Mesh( tailGeometry(), addLight( new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } ) ) );
	{

		const s = attribute( 'along', 'float' ), side = attribute( 'across', 'float' ), kind = attribute( 'tail', 'float' );
		const isDust = kind.lessThan( 0.5 ), isIon = kind.greaterThan( 0.5 ).and( kind.lessThan( 1.5 ) );
		const length = isDust.select( lengths.x, isIon.select( lengths.y, lengths.z ) );
		// Dust lags behind along the orbit as light pressure pushes it out.
		const bend = isDust.select( float( 0.55 ), isIon.select( float( 0.04 ), float( 0.1 ) ) );
		const offset = away.mul( s ).add( trail.mul( bend.mul( s ).mul( s ) ) ).mul( length );
		const tangent = away.add( trail.mul( bend.mul( s ).mul( 2 ) ) ).normalize();
		const eye = cameraPosition.sub( nucleus.add( offset ) );
		const sideways = tangent.cross( eye.normalize() ).normalize();
		const spread = isDust.select( float( 0.34 ), isIon.select( float( 0.07 ), float( 0.025 ) ) );
		const width = length.mul( spread ).mul( s.pow( 0.75 ).mul( 0.92 ).add( 0.08 ) );
		const pixel = eye.length().div( focal );
		const drawn = max( width, pixel.mul( 1.6 ) );
		tails.material.positionNode = offset.add( sideways.mul( side ).mul( drawn ) );
		// A thin tail spread over more pixels shines less per pixel.
		const thin = varying( width.div( drawn ).sqrt() );
		const colour = isDust.select( dustColour.mul( sun ).mul( dustiness ), isIon.select( ionColour.mul( gas ).mul( 1.3 ), sodiumColour.mul( 1.4 ) ) );
		const fall = isDust.select( float( 2.2 ), isIon.select( float( 2.8 ), float( 3.5 ) ) );
		const energy = varying( colour.mul( glow ).mul( length.greaterThan( 1e-6 ).select( 1, 0 ) ) );
		const along = varying( s ), across = varying( side ), ion = varying( isIon.select( 1, 0 ) ), falloff = varying( fall );
		// Rays streak the ion tail and drift outwards over time.
		const rays = sin( across.mul( 11 ).add( along.mul( 3 ) ) ).mul( sin( along.mul( 23 ).sub( days.mul( 0.7 ) ).add( across.mul( 4 ) ) ) ).mul( 0.35 ).mul( ion ).add( 1 );
		const profile = exp( across.mul( across ).mul( - 2.6 ) );
		const fade = smoothstep( 0, 0.03, along ).mul( exp( along.mul( falloff ).negate() ) ).mul( along.oneMinus().pow( 1.5 ) );
		tails.material.colorNode = energy.mul( profile ).mul( fade ).mul( rays ).mul( thin ).mul( 0.55 );

	}

	tails.frustumCulled = false;
	tails.renderOrder = 4;
	tails.raycast = () => {};

	// The coma, with a bright false nucleus at its heart.
	const head = new THREE.Mesh( pointTriangle(), addLight( new THREE.MeshBasicNodeMaterial() ) );
	{

		const pixel = cameraPosition.sub( nucleus ).length().div( focal );
		// The gas glows well beyond the dust, so the head takes its colour.
		const drawn = max( coma.mul( 4 ), pixel.mul( 7 ) );
		head.material.positionNode = cameraWorldMatrix.mul( vec4( positionLocal, 0 ) ).xyz.mul( drawn );
		const resolved = varying( coma.mul( 4 ).div( drawn ).clamp( 0.15, 1 ) );
		const r = uv().dot( uv() );
		const halo = comaColour.mul( gas ).mul( r.mul( - 2.4 ).exp() ).mul( 1.3 ).add( dustColour.mul( sun ).mul( dustiness ).mul( r.mul( - 10 ).exp() ).mul( 0.35 ) );
		const core = vec3( 1, 0.97, 0.9 ).mul( sun ).mul( r.mul( - 70 ).div( resolved ).exp() ).mul( 1.4 );
		head.material.colorNode = halo.add( core ).mul( glow ).mul( resolved.sqrt() ).mul( 0.8 );

	}

	head.frustumCulled = false;
	head.renderOrder = 5;
	head.raycast = () => {};
	group.add( tails, head );

	const state = { position: new THREE.Vector3(), r: 0, activity: 0, glow: 0, coma: 0, ion: 0, dust: 0, sodium: 0 };
	const ahead = { position: new THREE.Vector3() };
	const step = Math.min( 2, comet.period / 400 );

	return {
		group, state,
		update( day, origin ) {

			cometState( comet, day, origin, state );
			cometState( comet, day + step, origin, ahead );
			group.position.copy( state.position );
			nucleus.value.copy( state.position );
			away.value.subVectors( state.position, origin ).normalize();
			trail.value.subVectors( state.position, ahead.position ).normalize();
			lengths.value.set( state.dust, state.ion, state.sodium );
			glow.value = state.glow;
			coma.value = state.coma;
			group.visible = state.glow > 0.015;

		},
		dispose() {

			for ( const mesh of [ tails, head ] ) {

				mesh.geometry.dispose();
				mesh.material.dispose();

			}

		}

	};

}
