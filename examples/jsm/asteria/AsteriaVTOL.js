import * as THREE from 'three/webgpu';
import {
	cameraPosition, cos, Fn, Loop, mix, modelWorldMatrixInverse, normalView, positionGeometry, positionViewDirection,
	sin, smoothstep, uniform, uv, varying, vec3, vec4
} from 'three/tsl';

// Integrate the glowing gas inside a unit box along local +Z. The back
// faces give a single starting point even when looking straight up a jet.
function exhaust( clock, heat, power, immersion ) {

	const material = new THREE.MeshBasicNodeMaterial( {
		transparent: true, fog: false, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending
	} );
	const eye = varying( modelWorldMatrixInverse.mul( vec4( cameraPosition, 1 ) ).xyz );

	material.colorNode = Fn( () => {

		const start = positionGeometry;
		const ray = eye.sub( start );
		const direction = ray.normalize().toVar();
		const bounds = direction.add( 1e-7 ).sign().mul( vec3( 1, 1, 0.5 ) ).add( vec3( 0, 0, 0.5 ) );
		const distances = bounds.sub( start ).abs().div( direction.abs().max( 0.00001 ) );
		const path = distances.x.min( distances.y ).min( distances.z ).min( ray.length() ).toVar();
		const light = vec3( 0 ).toVar();
		const blue = mix( vec3( 0.045, 0.28, 1.05 ), vec3( 1.2, 0.16, 0.014 ), heat );
		const aqua = mix( vec3( 0.13, 1.1, 1.62 ), vec3( 1.65, 0.66, 0.09 ), heat );

		Loop( 12, ( { i } ) => {

			const p = start.add( direction.mul( path.mul( i.toFloat().add( 0.5 ) ).div( 12 ) ) ).toVar();
			const t = p.z;
			const curl = sin( t.mul( 18 ).sub( clock.mul( 13 ) ).add( p.y.mul( 6 ) ) );
			const eddy = cos( t.mul( 29 ).sub( clock.mul( 21 ) ).add( p.x.mul( 9 ) ) );
			const ripple = curl.mul( eddy ).mul( t ).toVar();
			// Compression cells form short white diamonds down the axis.
			const cell = cos( t.mul( 26 ).sub( ripple.mul( 1.8 ) ).sub( 0.55 ) ).mul( 0.5 ).add( 0.5 );
			const cone = t.mul( - 0.73 ).add( 1 ).add( ripple.mul( 0.13 ) );
			const radial = p.xy.dot( p.xy ).div( cone.pow2().max( 0.01 ) ).toVar();
			const core = radial.mul( cell.mul( - 22 ).add( 39 ) ).negate().exp();
			const halo = radial.mul( - 4.4 ).exp().mul( 0.46 );
			const tongue = radial.mul( - 12 ).exp().mul( cell.mul( 0.42 ).add( 0.52 ) );
			const tail = smoothstep( 0.08, 1, t.add( ripple.mul( 0.14 ) ) ).oneMinus();
			const white = core.mul( cell.mul( 1.33 ).add( 0.38 ) ).mul( t.oneMinus() );
			light.addAssign( blue.mul( halo ).add( aqua.mul( tongue ) ).add( white ).mul( tail ) );

		} );

		// In water, replace the hot core with a softer, blue-green wake.
		const water = vec3( 0.05, 0.36, 0.41 ).mul( light.b );
		return mix( light, water, immersion ).mul( path ).mul( power ).mul( 0.23 );

	} )();
	return material;

}

export function createVTOL( group ) {

	const joint = group.getObjectByName( 'Asteria · Engine gimbal' );
	const root = new THREE.Group();
	root.name = 'Vectored lift';
	group.add( root );

	const clock = uniform( 0 ), heat = uniform( 0 );
	const lift = uniform( 0 ), main = uniform( 0 ), retro = uniform( 0 );
	const box = new THREE.BoxGeometry( 2, 2, 1 ).translate( 0, 0, 0.5 );
	const immersion = uniform( 0 );
	const front = exhaust( clock, heat, lift, immersion );
	const rear = exhaust( clock, heat, main, immersion );
	const reverseExhaust = exhaust( clock, heat, retro, immersion );
	const ports = new THREE.InstancedMesh( new THREE.CircleGeometry( 0.38, 32 ).rotateX( Math.PI / 2 ), new THREE.MeshBasicMaterial(), 2 );
	ports.name = 'Lift cores';
	ports.visible = false;
	root.add( ports );

	const frame = new THREE.Object3D();
	const jets = [], impacts = [];
	for ( let i = 0; i < 8; i ++ ) {

		const jet = new THREE.Mesh( box, i < 2 ? front : i < 4 ? rear : reverseExhaust );
		jet.name = i < 2 ? 'Forward lift jet' : i < 4 ? 'Vectoring exhaust' : 'Reverse thruster';
		jet.visible = false;
		const side = i % 2 ? 1 : - 1;
		if ( i < 4 ) {

			jet.position.set( side * 2.39, 0.693, 0.16 );
			if ( i < 2 ) ports.setMatrixAt( i, frame.matrix.makeTranslation( jet.position.x, 0.695, 0.16 ) );
			impacts.push( new THREE.Vector3() );

		} else if ( i < 6 ) {

			jet.position.set( side * 2.39, 1.58, - 1.94 );
			jet.rotation.y = Math.PI - side * 0.38;

		} else {

			jet.position.set( side * 5.35, 1.74, 2.82 );
			jet.rotation.y = Math.PI - side * 0.24;

		}

		root.add( jet );
		jets.push( jet );

	}

	// Tumbling, broken-edged veils of dust or spray. Highlight the inner
	// edges with scattered engine light where the jet meets the surface.
	const mist = new THREE.MeshBasicNodeMaterial( {
		transparent: true, depthWrite: false, side: THREE.DoubleSide
	} );
	mist.forceSinglePass = true;
	const p = uv().sub( 0.5 ).mul( 2 );
	const curl = sin( p.x.mul( 9 ).add( clock.mul( 2 ) ) ).mul( cos( p.y.mul( 11 ).sub( clock.mul( 3 ) ) ) );
	const radius = p.length().add( curl.mul( 0.123 ) );
	const opacity = uniform( 0 );
	const tint = uniform( new THREE.Color() );
	mist.opacityNode = opacity.mul( smoothstep( 0, 0.95, radius ).oneMinus() );
	mist.colorNode = tint.mul( curl.mul( 0.16 ).add( 0.91 ) ).add( vec3( 0.05, 0.21, 0.39 ).mul( uv().y.oneMinus() ) );
	const wash = new THREE.InstancedMesh( new THREE.PlaneGeometry( 2, 2 ), mist, 64 );
	wash.name = 'Ground wash';
	wash.frustumCulled = wash.visible = false;
	root.add( wash );

	// A thin Fresnel rim catches the sky while the interior transmits
	// the darker water. All four outlets share a single instance buffer.
	const film = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false } );
	const rim = normalView.dot( positionViewDirection ).abs().oneMinus().max( 0 );
	const glint = normalView.dot( vec3( - 0.36, 0.61, 0.706 ) ).max( 0 ).pow( 18 );
	film.colorNode = vec3( 0.18, 0.58, 0.7 ).add( rim.mul( 0.46 ) ).add( glint.mul( 1.5 ) );
	film.opacityNode = rim.pow( 1.4 ).mul( 0.85 ).add( glint.mul( 0.7 ) ).add( 0.085 ).min( 1 ).mul( immersion );
	const bubbles = new THREE.InstancedMesh( new THREE.SphereGeometry( 1, 8, 6 ), film, 144 );
	bubbles.name = 'Propulsion bubbles';
	bubbles.frustumCulled = bubbles.visible = false;
	bubbles.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
	root.add( bubbles );
	const buoyancy = new THREE.Vector3();
	const rotation = new THREE.Quaternion();
	const scale = new THREE.Vector3();
	const direction = new THREE.Vector3();
	const weights = new Float32Array( 4 );
	const { clamp, damp, smoothstep: ramp, euclideanModulo } = THREE.MathUtils;

	function updateBubbles( time ) {

		// Water slows the initial jet, then buoyancy bends the trail upwards
		// in world space even when the pilot rolls or vectors the engines.
		buoyancy.set( 0, 1, 0 ).applyQuaternion( rotation );
		let count = 0;
		for ( let i = 0; i < bubbles.instanceMatrix.count; i ++ ) {

			const slot = i % 8;
			const jet = jets[ slot ];
			if ( ! jet.visible ) continue;
			const strength = slot < 2 ? lift.value : slot < 4 ? main.value : retro.value;
			const seed = i * 2.39996;
			const age = euclideanModulo( time * ( 0.71 + i % 7 * 0.058 ) + i * 0.61803, 1 );
			const spread = ( 0.17 + 0.69 * age ) * ( 0.75 + 0.25 * Math.sin( seed * 3 ) );
			const angle = seed + 0.7 * Math.sin( 5 * age + seed );
			const travel = ( 0.2 + 2.6 * age * ( 2 - age ) ) * jet.scale.z;
			const size = 0.0001 + ( 0.018 + 0.044 * ( i % 11 ) / 10 ) * Math.sin( Math.PI * age ) * Math.sqrt( strength );
			frame.position.set( Math.cos( angle ) * spread, Math.sin( angle ) * spread, travel )
				.applyQuaternion( jet.quaternion ).add( jet.position ).addScaledVector( buoyancy, 1.8 * age * age );
			frame.matrix.makeScale( size, size * 0.91, size ).setPosition( frame.position );
			bubbles.setMatrixAt( count ++, frame.matrix );

		}

		bubbles.count = count;
		bubbles.instanceMatrix.needsUpdate = true;

	}

	function update( dt, {
		time, altitude, power, wet, thrust = 0, reverse = 0, heat: temperature = 0, landed = false,
		engineAngle = joint?.rotation.x ?? Math.PI / 2, submergence = 0
	} ) {

		const water = clamp( submergence, 0, 1 );
		immersion.value = water;

		const angle = clamp( engineAngle, 0, Math.PI / 2 );
		const vertical = Math.sin( angle );
		const horizontal = Math.cos( angle );
		const clearance = altitude / Math.max( 0.0001, group.getWorldScale( scale ).y );
		const active = landed ? 0 : Math.max( water, ramp( clearance, 0, 0.08 ) );
		const hover = clamp( power, 0, 1 ) * active;
		const cruise = clamp( thrust, 0, 1 ) * active;
		const braking = clamp( reverse, 0, 1 ) * active;
		const contact = ( 1 - ramp( clearance, 0.6, 8 ) ) * ( 1 - ramp( water, 0, 0.65 ) );
		lift.value = damp( lift.value, hover, 11, dt );
		main.value = damp( main.value, Math.max( hover * vertical, cruise ), 14, dt );
		retro.value = damp( retro.value, braking, 16, dt );
		heat.value = damp( heat.value, clamp( temperature, 0, 1 ) * ( 1 - water ), 7, dt );
		clock.value = time;
		ports.visible = lift.value > 0.005;
		ports.material.color.setRGB( 1.5, 3.6, 4.2 ).multiplyScalar( lift.value * ( 1 - 0.72 * water ) );

		// The ship may be banked. Project each actual outlet along its
		// thrust axis onto the tangent plane under the landing gear.
		group.getWorldQuaternion( rotation );
		let haze = 0;
		for ( let i = 0; i < 4; i ++ ) {

			const jet = jets[ i ];
			const aft = i >= 2;
			const level = aft ? main.value : lift.value;
			if ( aft ) {

				jet.position.y = 1.57 - 1.18 * vertical;
				jet.position.z = 5.75 + 1.18 * horizontal;

			}

			jet.rotation.x = aft ? angle : Math.PI / 2;
			direction.set( 0, 0, 1 ).applyQuaternion( jet.quaternion ).applyQuaternion( rotation );
			const point = impacts[ i ].copy( jet.position ).applyQuaternion( rotation );
			const down = - direction.y;
			const distance = Math.max( 0.02, clearance + point.y ) / Math.max( 0.01, down );
			const pulse = 1 + 0.04 * Math.sin( 24 * time + i ) + 0.033 * Math.cos( 41 * time + 4 * i );
			const length = ( aft ? 0.74 + level * 6.5 : 0.48 + level * 3.9 ) * pulse;
			const width = ( aft ? 1.16 : 0.78 ) * ( 0.76 + 0.24 * level );
			jet.visible = level > 0.005;
			const airLength = down > 0 ? Math.min( length, distance * 1.28 ) : length;
			const wakeLength = ( aft ? 1.42 : 0.81 ) * ( 0.42 + level * 0.58 ) * pulse;
			jet.scale.set( width, width, THREE.MathUtils.lerp( airLength, wakeLength, water ) );

			// Bound the remaining spray while the nozzle tilts past the horizon.
			point.addScaledVector( direction, Math.min( distance, 14 ) );
			const pressure = level * contact * ramp( down, 0.28, 0.89 );
			weights[ i ] = damp( weights[ i ], pressure, 6, dt );
			haze = Math.max( haze, weights[ i ] );

		}

		// Forward-facing retro-thrusters on the twin pod bows and wingtip pylons.
		for ( let i = 4; i < 8; i ++ ) {

			const jet = jets[ i ];
			const inner = i < 6;
			const level = retro.value;
			const pulse = 1 + 0.05 * Math.sin( 27 * time + i ) + 0.035 * Math.cos( 43 * time + 3 * i );
			const airLength = ( inner ? 1.1 + level * 6.4 : 0.85 + level * 4.8 ) * pulse;
			const wakeLength = ( inner ? 1.35 : 1.0 ) * ( 0.42 + level * 0.58 ) * pulse;
			const width = ( inner ? 0.92 : 0.72 ) * ( 0.74 + 0.26 * level );
			jet.visible = level > 0.005;
			jet.scale.set( width, width, THREE.MathUtils.lerp( airLength, wakeLength, water ) );

		}

		rotation.invert();
		wash.visible = haze > 0.006 && contact > 0;
		bubbles.visible = water > 0.002 && ( ports.visible || jets[ 2 ].visible || jets[ 4 ].visible );
		if ( bubbles.visible ) updateBubbles( time );
		if ( ! wash.visible ) return;

		wash.quaternion.copy( rotation );
		wash.position.set( 0, - clearance, 0 ).applyQuaternion( rotation );
		tint.value.setHex( wet ? 0xb3d5e9 : 0xcfb498 );
		opacity.value = haze * contact * ( wet ? 0.36 : 0.23 );

		for ( let i = 0; i < wash.count; i ++ ) {

			const j = i % 4;
			const point = impacts[ j ];
			const age = euclideanModulo( time * ( 0.88 + 0.063 * ( i % 5 ) ) + i * 0.618, 1 );
			const a = i * 2.399 + 0.25 * time;
			const r = 0.26 + age * ( 3.6 + clearance * 0.29 );
			const size = 0.001 + weights[ j ] / haze * ( 0.72 + age * 1.74 ) * Math.sin( age * Math.PI );
			frame.position.set( point.x + Math.sin( a ) * r, 0.09 + age * age * ( wet ? 1.12 : 0.7 ), point.z + Math.cos( a ) * r );
			frame.rotation.set( - 1.2 + age * 0.76, a, Math.sin( i ) * 0.22, 'YXZ' );
			frame.scale.set( size, size * 0.52, 1 );
			frame.updateMatrix();
			wash.setMatrixAt( i, frame.matrix );

		}

		wash.instanceMatrix.needsUpdate = true;

	}

	function dispose() {

		root.removeFromParent();
		box.dispose();
		front.dispose();
		rear.dispose();
		reverseExhaust.dispose();
		for ( const mesh of [ ports, wash, bubbles ] ) {

			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.dispose();

		}

	}

	return { update, dispose };

}
