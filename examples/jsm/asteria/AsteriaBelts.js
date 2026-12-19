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
//
// Up close, a belt becomes a swarm of tumbling 3D rocks round one large body,
// and a comet's coma thins to show its dark, two-lobed nucleus.
//
// Everything is laid out in the system's own plane. The group is turned to
// face the way the system does in its galaxy, so the camera is brought into
// that plane each frame, and light directions turned back out of it.
import * as THREE from 'three/webgpu';
import {
	attribute, cameraViewMatrix, exp, float, hash, instanceIndex, instancedArray, max, mix,
	mx_noise_float, normalView, positionLocal, positionView, sin, smoothstep, uniform, uv, varying, vec3, vec4, wgslFn
} from 'three/tsl';
import { ImprovedNoise } from '../math/ImprovedNoise.js';
import { SLAB_HALF, beltAnchor, beltParticles, cometState, rockAt, rockField } from './AsteriaSmallBodies.js';

const AU_KM = 149597870.7, TURN = 2 * Math.PI;
const north = new THREE.Vector3( 0, 1, 0 );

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

function seeded( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

const perlin = new ImprovedNoise();

/**
 * A lumpy, cratered body of unit size. lobes makes a contact binary, the
 * peanut shape of many comet nuclei. Vertices are shared, so the shading is
 * smooth across faces.
 */
export function rockGeometry( seed, detail, { lobes = false, roughness = 0.32, craters = 14, round = 0 } = {} ) {

	const random = seeded( seed );
	const offset = [ random() * 97, random() * 97, random() * 97 ];
	// Bodies hundreds of km across are pulled round by their own gravity.
	roughness *= 1 - 0.7 * round;
	const stretch = ( lobes ? [ 1, 0.72, 0.66 ] : [ 1, 0.68 + 0.3 * random(), 0.5 + 0.35 * random() ] ).map( k => k + ( 1 - k ) * round );
	const pits = Array.from( { length: craters }, () => {

		const d = new THREE.Vector3( random() * 2 - 1, random() * 2 - 1, random() * 2 - 1 ).normalize();
		return { d, size: 0.06 + 0.4 * random() ** 2.5, depth: 0.05 + 0.1 * random() };

	} );
	// Two overlapping spheres: the far side of a ray from the centre.
	const lobe = ( dir, cx, r ) => {

		const b = dir.x * cx, c = cx * cx - r * r;
		const disc = b * b - c;
		return disc > 0 ? b + Math.sqrt( disc ) : 0;

	};

	const icosa = new THREE.IcosahedronGeometry( 1, detail );
	const source = icosa.getAttribute( 'position' );
	const keys = new Map(), positions = [], index = [];
	const dir = new THREE.Vector3();
	for ( let i = 0; i < source.count; i ++ ) {

		dir.fromBufferAttribute( source, i ).normalize();
		const key = Math.round( dir.x * 1e5 ) + ',' + Math.round( dir.y * 1e5 ) + ',' + Math.round( dir.z * 1e5 );
		let k = keys.get( key );
		if ( k === undefined ) {

			let r = lobes ? Math.max( lobe( dir, 0.42, 0.62 ), lobe( dir, - 0.5, 0.48 ) ) : 1;
			const [ x, y, z ] = [ dir.x * 1.6 + offset[ 0 ], dir.y * 1.6 + offset[ 1 ], dir.z * 1.6 + offset[ 2 ] ];
			r *= 1 + roughness * ( 0.6 * perlin.noise( x, y, z ) + 0.3 * perlin.noise( x * 2.7, y * 2.7, z * 2.7 ) + 0.14 * perlin.noise( x * 7, y * 7, z * 7 ) + 0.06 * perlin.noise( x * 17, y * 17, z * 17 ) );
			// Bowl-shaped craters with raised rims, deeper for larger ones.
			for ( const pit of pits ) {

				const t = Math.acos( THREE.MathUtils.clamp( dir.dot( pit.d ), - 1, 1 ) ) / pit.size;
				const depth = pit.depth * Math.sqrt( pit.size / 0.3 );
				if ( t < 1 ) r -= depth * ( 1 - t * t ) ** 0.8;
				else if ( t < 1.4 ) r += depth * 0.3 * Math.sin( Math.PI * ( t - 1 ) / 0.4 );

			}

			k = positions.length / 3;
			keys.set( key, k );
			positions.push( dir.x * r * stretch[ 0 ], dir.y * r * stretch[ 1 ], dir.z * r * stretch[ 2 ] );

		}

		index.push( k );

	}

	icosa.dispose();
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
	geometry.setIndex( index );
	geometry.computeVertexNormals();
	geometry.computeBoundingSphere();
	return geometry;

}

/**
 * Bare rock in starlight. albedo: linear colour whose brightness is the
 * share of light it reflects. light: direction to the star in world space.
 * Each instance of a swarm gets its own shade. fill: light from all round,
 * such as sunlight scattered off the ring a chunk sits in. lift: 0 to 1, how
 * far towards the paler rock and field light of Stylised belts.
 */
export function rockMaterial( albedo, light, sunlight, instanced = false, fill = null, lift = null, lifted = null ) {

	const material = new THREE.MeshBasicNodeMaterial();
	const toStar = cameraViewMatrix.mul( vec4( light, 0 ) ).xyz.normalize();
	const lit = normalView.dot( toStar ).max( 0 );
	// Patches of fresher and darker ground, and fine grain.
	const mottle = mx_noise_float( positionLocal.mul( 2.3 ) ).mul( 0.5 ).add( mx_noise_float( positionLocal.mul( 9 ) ).mul( 0.16 ) ).add( mx_noise_float( positionLocal.mul( 40 ) ).mul( 0.08 ) ).add( 1 );
	const shade = instanced ? hash( instanceIndex ).mul( 0.4 ).add( 0.8 ) : float( 1 );
	// A uniform, not vec3(): vec3 of a Color reads as black in this build.
	let tone = uniform( albedo ), around = fill ?? vec3( 0.03, 0.04, 0.055 ), glow = float( 0 ), sun = float( 2.4 );
	if ( lift ) {

		tone = mix( tone, uniform( lifted ?? albedo.clone().multiplyScalar( 1.3 ).addScalar( 0.06 ) ), lift );
		around = mix( around, sunlight.mul( vec3( 0.55, 0.65, 0.85 ) ).mul( 0.22 ).add( vec3( 0.01, 0.012, 0.016 ) ), lift );
		// Backlit, dust on the rim glows on the star's side, as on the crowded
		// field's rocks.
		const view = positionView.normalize();
		glow = normalView.dot( view.negate() ).max( 0 ).oneMinus().pow( 3 ).mul( view.dot( toStar ).max( 0 ).pow( 2 ) ).mul( smoothstep( - 0.3, 0.6, normalView.dot( toStar ) ) ).mul( lift ).mul( 0.9 );
		// Sunlit faces brighter, as on the field's rocks.
		sun = mix( sun, float( 3.6 ), lift );

	}

	material.colorNode = tone.mul( mottle ).mul( shade ).mul( sunlight.mul( lit.mul( sun ).add( glow ) ).add( around ) );
	return material;

}

const boost = ( rgb, amount ) => {

	const grey = 0.2126 * rgb[ 0 ] + 0.7152 * rgb[ 1 ] + 0.0722 * rgb[ 2 ];
	return new THREE.Color().setRGB( ...rgb.map( c => Math.max( 0, grey + ( c - grey ) * amount ) ) );

};

// Starlight on a body d AU from its star, compressed like the belts' points
// so the cold outer bodies stay visible.
const starlightAt = ( out, irradiance, luminosity, d, floor = 0.4 ) => out.copy( irradiance ).multiplyScalar( THREE.MathUtils.clamp( ( luminosity / ( d * d ) ) ** 0.16, floor, 2 ) );

/**
 * The close view of a belt: its largest nearby body, and a swarm of rocks of
 * the belt's own kinds round it, in a frame that orbits with them.
 */
function createField( belt, anchor, { luminosity, irradiance, quality, tilt, styled } ) {

	const data = rockField( belt, quality > 0.6 ? 1400 : 600 );
	// Stylised rock, paler and with a dark belt brightened to a set average,
	// as in the crowded field round it.
	const paler = family => {

		const c = boost( family.surface.rgb, 1.1 ).multiplyScalar( 1.3 ).addScalar( 0.06 );
		const grey = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
		return c.setRGB( grey + ( c.r - grey ) * 0.45, grey + ( c.g - grey ) * 0.45, grey + ( c.b - grey ) * 0.45 );

	};
	let mean = 0;
	for ( const family of belt.families ) {

		const { r, g, b } = paler( family );
		mean += ( 0.2126 * r + 0.7152 * g + 0.0722 * b ) * family.share;

	}

	const lifted = family => paler( family ).multiplyScalar( Math.max( 1, 0.3 / Math.max( mean, 1e-3 ) ) );
	const { hero } = data;
	const group = new THREE.Group();
	group.name = belt.name + ' up close';
	group.visible = false;
	const toStar = new THREE.Vector3( 1, 0, 0 ); // in the plane
	const light = uniform( new THREE.Vector3( 1, 0, 0 ) ); // in the galaxy, for shading
	const sunlight = uniform( new THREE.Color() );
	const km = 1 / AU_KM;
	const shapes = [ 0, 1, 2, 3 ].map( i => rockGeometry( hero.seed + 17 + i * 101, 2, { craters: 6 } ) );
	const heroMesh = new THREE.Mesh( rockGeometry( hero.seed, quality > 0.6 ? 6 : 5, { craters: 60, roughness: 0.3, round: THREE.MathUtils.smoothstep( hero.radius, 120, 320 ) } ),
		rockMaterial( boost( hero.family.surface.rgb, 1.1 ), light, sunlight, false, null, styled, lifted( hero.family ) ) );
	heroMesh.name = 'A ' + Math.round( hero.radius * 2 ) + ' km ' + hero.family.name.toLowerCase() + ' body';
	heroMesh.scale.setScalar( hero.radius * km );
	heroMesh.raycast = () => {};
	group.add( heroMesh );

	// One batch per kind of rock and shape, so each kind keeps its colour.
	const batches = new Map();
	for ( const rock of data.rocks ) {

		const key = rock.family.id + rock.shape;
		if ( ! batches.has( key ) ) batches.set( key, { rocks: [], family: rock.family, shape: rock.shape } );
		batches.get( key ).rocks.push( rock );

	}

	const meshes = [ ...batches.values() ].map( batch => {

		const mesh = new THREE.InstancedMesh( shapes[ batch.shape ], rockMaterial( boost( batch.family.surface.rgb, 1.1 ), light, sunlight, true, null, styled, lifted( batch.family ) ), batch.rocks.length );
		mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
		mesh.frustumCulled = false;
		mesh.raycast = () => {};
		mesh.rocks = batch.rocks;
		group.add( mesh );
		return mesh;

	} );

	const n = TURN / anchor.period;
	const radial = new THREE.Vector3(), along = new THREE.Vector3(), basis = new THREE.Matrix4();
	const matrix = new THREE.Matrix4(), spin = new THREE.Quaternion(), axis = new THREE.Vector3(), offset = new THREE.Vector3(), size = new THREE.Vector3();
	const at = { x: 0, y: 0, z: 0, fade: 1 };
	// World positions and radii in AU, for the camera's near plane.
	const placed = new Float64Array( data.rocks.length * 4 );
	let day = 0, count = 0;

	function place( days ) {

		const theta = TURN * anchor.phase - n * days;
		radial.set( Math.cos( theta ), 0, Math.sin( theta ) );
		along.set( Math.sin( theta ), 0, - Math.cos( theta ) );
		group.position.copy( radial ).multiplyScalar( anchor.a );
		basis.makeBasis( radial, along, north );
		group.quaternion.setFromRotationMatrix( basis );

	}

	return {
		group, hero, anchor,
		// What hides rock behind it: the large body and its swarm.
		occluders: [ heroMesh, ...meshes ],
		update( days, origin ) {

			day = days;
			place( days );
			toStar.subVectors( origin, group.position ).normalize();
			light.value.copy( toStar ).applyQuaternion( tilt );
			// Stylised belts keep the far ones lit, as the crowded field round them is.
			starlightAt( sunlight.value, irradiance, luminosity, origin.distanceTo( group.position ), styled.value > 0.5 ? 0.7 : 0.4 );
			heroMesh.rotation.set( 0.4, TURN * days * 24 / ( 5 + 9 * ( hero.seed % 997 ) / 997 ), 0.2 );

		},
		// Only lay out the swarm when the camera is close enough to see it.
		view( eye, fade ) {

			group.visible = fade > 0.002 && eye.distanceTo( group.position ) < 0.004;
			count = 0;
			if ( ! group.visible ) return;
			const flat = styled.value > 0.5 ? Math.min( 1, SLAB_HALF * 0.0008 / data.height ) : 1;
			for ( const mesh of meshes ) {

				mesh.rocks.forEach( ( rock, i ) => {

					rockAt( rock, n, day, data, at );
					// In Stylised belts the swarm lies in the thin layer of the field.
					offset.set( at.x * km, at.y * km, at.z * km * flat );
					spin.setFromAxisAngle( axis.fromArray( rock.axis ), rock.turn + rock.spin * day );
					size.setScalar( rock.radius * km * at.fade );
					matrix.compose( offset, spin, size );
					mesh.setMatrixAt( i, matrix );
					offset.applyQuaternion( group.quaternion ).add( group.position );
					placed.set( [ offset.x, offset.y, offset.z, rock.radius * km * at.fade ], count * 4 );
					count ++;

				} );
				mesh.instanceMatrix.needsUpdate = true;

			}

		},
		clearance( eye ) {

			if ( ! group.visible ) return Infinity;
			let nearest = eye.distanceTo( group.position ) - hero.radius * km * 1.3;
			for ( let i = 0; i < count; i ++ ) {

				const dx = eye.x - placed[ i * 4 ], dy = eye.y - placed[ i * 4 + 1 ], dz = eye.z - placed[ i * 4 + 2 ];
				nearest = Math.min( nearest, Math.sqrt( dx * dx + dy * dy + dz * dz ) - placed[ i * 4 + 3 ] * 1.6 );

			}

			return nearest;

		},
		// The large body lit from the side, so its craters cast shadows. up:
		// the camera's up, in the plane's frame, if known.
		side( up ) {

			const flat = toStar.clone().multiplyScalar( 0.45 ).addScaledVector( along, 0.85 );
			if ( styled.value <= 0.5 ) return flat.addScaledVector( north, 0.3 ).normalize();
			// In Stylised belts, arrive level with the field's thin layer, just
			// under its top, so the view runs along it to a sharp horizon. Facing
			// along the camera's up as it lies in the plane keeps that horizon
			// level, from the sunward side.
			const lying = up ? up.clone().addScaledVector( north, - up.dot( north ) ) : flat;
			if ( lying.lengthSq() > 1e-4 ) flat.copy( lying ).multiplyScalar( lying.dot( toStar ) < 0 ? - 1 : 1 );
			return flat.normalize().addScaledVector( north, 0.995 * SLAB_HALF / ( hero.radius * 7000 ) ).normalize();

		},
		dispose() {

			group.removeFromParent();
			heroMesh.geometry.dispose();
			heroMesh.material.dispose();
			for ( const shape of shapes ) shape.dispose();
			for ( const mesh of meshes ) {

				mesh.material.dispose();
				mesh.dispose();

			}

		}

	};

}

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
	// 1 for Stylised belts, which read more clearly from afar; 0 for Realistic.
	const styled = uniform( 1 );
	// The camera in the system's plane, and its axes there for billboards.
	const eye = uniform( new THREE.Vector3() ), billboard = uniform( new THREE.Matrix3() );
	const inverse = new THREE.Quaternion(), turned = new THREE.Quaternion(), rotation = new THREE.Matrix4();
	const toPlane = ( v, out = new THREE.Vector3() ) => out.copy( v ).applyQuaternion( inverse.copy( group.quaternion ).invert() );
	const toGalaxy = ( v, out = new THREE.Vector3() ) => out.copy( v ).applyQuaternion( group.quaternion );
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
			const distance = centre.sub( eye ).length().max( 1e-12 );
			const pixel = distance.div( focal );
			// From far away the belt is a band of overlapping points. Share a
			// steady brightness between them, until each stands on its own.
			// Judge the crowd from no nearer than a third of the way to the
			// star, so outlying bodies near the camera do not speckle the view.
			const spread = focal.mul( reach ).div( max( distance, eye.sub( light ).length().mul( 0.35 ) ) );
			const crowd = float( count * 2 * reach / ( 2 * Math.PI * Math.max( belt.outer - belt.inner, reach * 0.12 ) ) ).div( spread.mul( spread ) );
			const share = float( 0.5 ).div( crowd ).min( 1 );
			const size = motion.w.sqrt().mul( 0.55 ).add( 0.9 ).mul( share.oneMinus().mul( 0.25 ).oneMinus() );
			const material = addLight( new THREE.MeshBasicNodeMaterial() );
			material.positionNode = centre.add( billboard.mul( positionLocal ).mul( pixel.mul( size ) ) );
			// Metal ones glint as they tumble.
			const glint = colour.w.mul( sin( days.mul( 2.1 ).add( motion.y.mul( 913 ) ) ).max( 0 ).pow( 24 ) ).mul( 5 ).add( 1 );
			// Stylised belts shine a little more, most of all close to the camera.
			const lift = styled.mul( smoothstep( reach * 0.2, reach * 2, distance ).oneMinus().mul( 1.5 ).add( 0.12 ) ).add( 1 );
			const energy = varying( saturate( colour.rgb, 1.6 ).mul( starlight( centre ) ).mul( share ).mul( glint ).mul( motion.w.pow( 0.35 ) ).mul( beltFade ).mul( lift ).mul( 1.3 ) );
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
			const distance = centre.sub( eye ).length();
			const material = addLight( new THREE.MeshBasicNodeMaterial() );
			material.positionNode = centre.add( billboard.mul( positionLocal ).mul( radius ) );
			// Fade a cloud out from inside it, rather than fill the screen.
			const inside = smoothstep( radius.mul( 0.4 ), radius.mul( 2.5 ), distance );
			const strength = belt.kind === 'ice' ? 0.07 : belt.kind === 'trojan' ? 0.03 : 0.045;
			// In Stylised belts the dust glows more from nearby, so the belt
			// reads as a band from just outside it. The whole system stays calm.
			const thick = styled.mul( smoothstep( reach * 0.3, reach * 2.5, distance ).oneMinus().mul( 1.1 ).add( 0.2 ) ).add( 1 );
			const energy = varying( saturate( colour.rgb, 1.6 ).mul( starlight( centre ) ).mul( inside ).mul( beltFade ).mul( thick ).mul( strength ) );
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

	const irradiance = new THREE.Color( sunColour );
	const tilt = group.quaternion;
	const comets = bodies.comets.map( comet => createComet( comet, { focal, sun, days, irradiance, luminosity, eye, billboard, tilt } ) );
	bodies.comets.forEach( ( comet, i ) => comet.now = comets[ i ].state );
	let field = null;
	for ( const mesh of meshes ) group.add( mesh );
	for ( const comet of comets ) group.add( comet.group );

	return {
		group, belts: bodies.belts, comets: bodies.comets,

		/** 'stylised' or 'realistic'. */
		style( mode ) {

			styled.value = mode === 'realistic' ? 0 : 1;

		},

		/** Move everything to the orbital day, with the star's light at origin. */
		update( day, origin ) {

			days.value = day;
			light.value.copy( origin );
			for ( const comet of comets ) comet.update( day, origin );
			field?.update( day, origin );

		},

		/**
		 * fade: how much of the belts to show, 0 to 1. Comets always shine.
		 * camera: the orbital camera, in AU, which decides whether to lay out
		 * a swarm.
		 */
		view( fade, camera ) {

			beltFade.value = fade;
			for ( const mesh of meshes ) mesh.visible = fade > 0.002;
			if ( ! camera ) return;
			toPlane( camera.position, eye.value );
			turned.copy( group.quaternion ).invert().multiply( camera.quaternion );
			billboard.value.setFromMatrix4( rotation.makeRotationFromQuaternion( turned ) );
			field?.view( eye.value, fade );
			for ( const comet of comets ) comet.view( eye.value );

		},

		/**
		 * Something for the camera to fly to and follow: a comet's nucleus, or
		 * a point that orbits inside a belt, on the side nearer the eye.
		 * position is live; view and near are distances in AU.
		 */
		target( kind, index, camera ) {

			const at = new THREE.Vector3();
			if ( kind === 'comet' ) {

				const comet = comets[ index ], body = bodies.comets[ index ];
				return {
					kind, index, body, name: body.name, track: true,
					get position() {

						return toGalaxy( comet.group.position, at );

					},
					get view() {

						const { state } = comet;
						return state.glow > 0.015 ? Math.max( state.ion, state.dust, state.coma * 30 ) * 0.85 : body.radius / AU_KM * 12;

					},
					near: body.radius / AU_KM * 1.15,
					side: () => toGalaxy( comet.side() )
				};

			}

			const belt = bodies.belts[ index ];
			if ( field?.belt !== belt ) {

				field?.dispose();
				const seen = toPlane( camera );
				field = createField( belt, beltAnchor( belt, system, days.value, Math.atan2( seen.z, seen.x ) ), { luminosity, irradiance, quality, tilt, styled } );
				field.belt = belt;
				field.update( days.value, light.value );
				group.add( field.group );

			}

			const { hero } = field, own = field;
			return {
				kind, index, body: belt, name: belt.name, track: true, hero, occluders: own.occluders,
				get position() {

					return toGalaxy( own.group.position, at );

				},
				view: hero.radius / AU_KM * 7, near: hero.radius / AU_KM * 1.25,
				side: up => toGalaxy( own.side( up && up.clone().applyQuaternion( group.quaternion.clone().invert() ) ) )
			};

		},

		/**
		 * The belt a point (AU) is inside, with its rock's colours and shares
		 * there, or null. Trojans only count near their Lagrange points.
		 */
		beltAt( point ) {

			const seen = toPlane( point );
			const r = Math.hypot( seen.x, seen.z );
			for ( const belt of bodies.belts ) {

				if ( r < belt.inner || r > belt.outer || Math.abs( seen.y ) > 0.2 * r ) continue;
				if ( belt.kind === 'trojan' ) {

					const lead = Math.atan2( seen.z, seen.x ) - ( TURN * belt.phase - TURN / belt.giantPeriod * days.value );
					if ( Math.abs( Math.abs( Math.atan2( Math.sin( lead ), Math.cos( lead ) ) ) - Math.PI / 3 ) > 0.45 ) continue;

				}

				const shares = belt.shares( system.blackbody( r ) );
				return {
					belt, plane: group.quaternion,
					// The material turns once in this many days: a Trojan cloud with its giant.
					period: belt.kind === 'trojan' ? belt.giantPeriod : system.period( Math.sqrt( belt.inner * belt.outer ) ),
					kinds: Object.entries( shares ).map( ( [ id, share ] ) => ( { share, rgb: boost( belt.kinds[ id ].surface.rgb, 1.1 ).toArray(), metal: belt.kinds[ id ].surface.metal ?? 0 } ) ),
					// The belt view's large body and swarm, which hide rock behind them.
					occluders: field?.belt === belt ? field.occluders : null
				};

			}

			return null;

		},

		/**
		 * The nearest rock or ice belt that a point (AU) is just outside, as
		 * beltAt gives it, or null, for its haze to show from outside.
		 */
		beltNear( point ) {

			const seen = toPlane( point );
			const r = Math.hypot( seen.x, seen.z );
			let best = null, nearest = Infinity;
			for ( const belt of bodies.belts ) {

				if ( belt.kind === 'trojan' ) continue;
				const width = belt.outer - belt.inner;
				const beyond = Math.hypot( Math.max( 0, belt.inner - r, r - belt.outer ), Math.max( 0, Math.abs( seen.y ) - 0.2 * r ) );
				if ( beyond < width * 1.5 && beyond < nearest ) {

					nearest = beyond;
					best = belt;

				}

			}

			if ( ! best ) return null;
			const middle = Math.sqrt( best.inner * best.outer );
			const shares = best.shares( system.blackbody( middle ) );
			return {
				belt: best, plane: group.quaternion, period: system.period( middle ), occluders: field?.belt === best ? field.occluders : null,
				kinds: Object.entries( shares ).map( ( [ id, share ] ) => ( { share, rgb: boost( best.kinds[ id ].surface.rgb, 1.1 ).toArray(), metal: best.kinds[ id ].surface.metal ?? 0 } ) )
			};

		},

		/** Distance in AU from point to the nearest rock or nucleus surface. */
		clearance( point ) {

			const seen = toPlane( point );
			let nearest = field ? field.clearance( seen ) : Infinity;
			for ( const comet of comets ) nearest = Math.min( nearest, comet.clearance( seen ) );
			return nearest;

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
			field?.dispose();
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

// Ribbons from seven vents on the nucleus, each from the surface outwards.
function jetGeometry( seed ) {

	const random = seeded( seed ^ 0x51ed );
	const position = [], along = [], across = [], vent = [], index = [];
	const steps = 20;
	for ( let j = 0; j < 7; j ++ ) {

		const d = new THREE.Vector3( random() * 2 - 1, random() * 2 - 1, random() * 2 - 1 ).normalize();
		const start = position.length / 3;
		for ( let i = 0; i <= steps; i ++ ) {

			for ( const side of [ - 1, 1 ] ) {

				position.push( 0, 0, 0 );
				along.push( ( i / steps ) ** 1.4 );
				across.push( side );
				vent.push( d.x, d.y, d.z );

			}

			if ( i < steps ) {

				const a = start + i * 2;
				index.push( a, a + 1, a + 2, a + 1, a + 3, a + 2 );

			}

		}

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( position, 3 ) );
	geometry.setAttribute( 'along', new THREE.Float32BufferAttribute( along, 1 ) );
	geometry.setAttribute( 'across', new THREE.Float32BufferAttribute( across, 1 ) );
	geometry.setAttribute( 'vent', new THREE.Float32BufferAttribute( vent, 3 ) );
	geometry.setIndex( index );
	return geometry;

}

function createComet( comet, { focal, sun, days, irradiance, luminosity, eye: camera, billboard, tilt } ) {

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
		const eye = camera.sub( nucleus.add( offset ) );
		const sideways = tangent.cross( eye.normalize() ).normalize();
		const spread = isDust.select( float( 0.34 ), isIon.select( float( 0.07 ), float( 0.025 ) ) );
		const width = length.mul( spread ).mul( s.pow( 0.75 ).mul( 0.92 ).add( 0.08 ) );
		const pixel = eye.length().div( focal );
		const drawn = max( width, pixel.mul( 1.6 ) );
		tails.material.positionNode = offset.add( sideways.mul( side ).mul( drawn ) );
		// A thin tail spread over more pixels shines less per pixel. From
		// inside a tail it fades, rather than paint over the whole view.
		const thin = varying( width.div( drawn ).sqrt().mul( smoothstep( width.mul( 0.4 ), width.mul( 4 ), eye.length() ) ) );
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

		const distance = camera.sub( nucleus ).length();
		const pixel = distance.div( focal );
		// The gas glows well beyond the dust, so the head takes its colour.
		const drawn = max( coma.mul( 4 ), pixel.mul( 7 ) );
		head.material.positionNode = billboard.mul( positionLocal ).mul( drawn );
		const resolved = varying( coma.mul( 4 ).div( drawn ).clamp( 0.15, 1 ) );
		// Inside the coma it thins to a haze. Once the nucleus itself is a few
		// pixels across, the bright point at its heart gives way to it.
		const inside = varying( smoothstep( coma.mul( 0.2 ), coma.mul( 3 ), distance ).max( 0.05 ) );
		const hidden = varying( smoothstep( 0.6, 3, float( comet.radius / AU_KM ).div( pixel ) ).oneMinus() );
		const r = uv().dot( uv() );
		const halo = comaColour.mul( gas ).mul( r.mul( - 2.4 ).exp() ).mul( 1.3 ).add( dustColour.mul( sun ).mul( dustiness ).mul( r.mul( - 10 ).exp() ).mul( 0.35 ) );
		const core = vec3( 1, 0.97, 0.9 ).mul( sun ).mul( r.mul( - 70 ).div( resolved ).exp() ).mul( 1.4 ).mul( hidden );
		head.material.colorNode = halo.mul( inside ).add( core ).mul( glow ).mul( resolved.sqrt() ).mul( 0.8 );

	}

	head.frustumCulled = false;
	head.renderOrder = 5;
	head.raycast = () => {};

	// The nucleus: dark as soot, with two lobes like 67P.
	const toStar = uniform( new THREE.Vector3( - 1, 0, 0 ) ), sunlight = uniform( new THREE.Color() );
	const seed = Math.floor( comet.orbit.node * 1e6 + comet.orbit.perihelion * 1e3 );
	const dark = comet.glow.dust.map( c => c * 0.055 );
	const body = new THREE.Mesh( rockGeometry( seed, 4, { lobes: true, craters: 9, roughness: 0.22 } ), rockMaterial( new THREE.Color().setRGB( ...dark ), toStar, sunlight ) );
	body.scale.setScalar( comet.radius / AU_KM );
	body.raycast = () => {};
	group.add( tails, head, body );

	// Jets of gas and dust from vents on the sunlit side, bent back by
	// starlight. They live in the nucleus's own frame, in units of its radius,
	// so they turn with it, and switch on as each vent rotates into the light.
	const eyeLocal = uniform( new THREE.Vector3( 0, 0, 100 ) ), awayLocal = uniform( new THREE.Vector3( 1, 0, 0 ) ), jetPower = uniform( 0 );
	const jets = new THREE.Mesh( jetGeometry( seed ), addLight( new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } ) ) );
	{

		const vent = attribute( 'vent', 'vec3' ), s = attribute( 'along', 'float' ), side = attribute( 'across', 'float' );
		const reach = float( 24 );
		const p = vent.mul( 1.05 ).add( vent.mul( reach ).mul( s ) ).add( awayLocal.mul( reach ).mul( 0.75 ).mul( s.mul( s ) ) );
		const tangent = vent.add( awayLocal.mul( 1.5 ).mul( s ) ).normalize();
		const sideways = tangent.cross( eyeLocal.sub( p ).normalize() ).normalize();
		jets.material.positionNode = p.add( sideways.mul( side ).mul( s.mul( 1.6 ).add( 0.14 ) ) );
		const sunny = vent.dot( awayLocal.negate() ).max( 0 ).pow( 1.5 );
		const energy = varying( dustColour.mul( sun ).mul( 0.7 ).add( comaColour.mul( 0.3 ) ).mul( sunny ).mul( jetPower ) );
		const along = varying( s ), across = varying( side );
		jets.material.colorNode = energy.mul( exp( across.mul( across ).mul( - 2.5 ) ) ).mul( smoothstep( 0, 0.04, along ) ).mul( exp( along.mul( - 3 ) ) ).mul( along.oneMinus() ).mul( 1.6 );

	}

	jets.frustumCulled = false;
	jets.renderOrder = 6;
	jets.raycast = () => {};
	body.add( jets );
	const inverse = new THREE.Quaternion();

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
			tails.visible = head.visible = state.glow > 0.015;
			toStar.value.copy( away.value ).negate().applyQuaternion( tilt );
			starlightAt( sunlight.value, irradiance, luminosity, state.r );
			body.rotation.set( 0.5, TURN * day * 24 / 12.4, 0.3 );
			awayLocal.value.copy( away.value ).applyQuaternion( inverse.copy( body.quaternion ).invert() );

		},
		// Jets show once the nucleus is a few pixels across.
		view( eye ) {

			const radius = comet.radius / AU_KM;
			const distance = eye.distanceTo( group.position );
			eyeLocal.value.subVectors( eye, group.position ).applyQuaternion( inverse.copy( body.quaternion ).invert() ).divideScalar( radius );
			const pixels = radius * focal.value / Math.max( distance, 1e-12 );
			jetPower.value = Math.min( 1, state.glow / 2 ) * THREE.MathUtils.smoothstep( pixels, 2, 10 );
			jets.visible = jetPower.value > 0.001;

		},
		// Side on to the tail, a little from the north.
		side() {

			const across = new THREE.Vector3().crossVectors( away.value, north );
			if ( across.lengthSq() < 1e-6 ) across.set( 1, 0, 0 );
			return across.normalize().addScaledVector( north, 0.3 ).addScaledVector( away.value, - 0.25 ).normalize();

		},
		clearance( eye ) {

			return eye.distanceTo( group.position ) - comet.radius / AU_KM * 1.6;

		},
		dispose() {

			for ( const mesh of [ tails, head, body, jets ] ) {

				mesh.geometry.dispose();
				mesh.material.dispose();

			}

		}

	};

}
