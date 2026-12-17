import * as THREE from 'three/webgpu';
import { attribute, positionGeometry, positionLocal, sin, smoothstep, uniform, vec3 } from 'three/tsl';

const tau = Math.PI * 2;

// The fish face local +X. Rings of the fusiform body taper to a narrow
// caudal peduncle. Separate facets keep the dorsal and forked tail fins thin.
function swimmer( ray ) {

	const points = [], colors = [], indices = [];
	const color = new THREE.Color();
	function vertex( x, y, z, tint ) {

		points.push( x, y, z );
		color.setHex( tint ).toArray( colors, colors.length );
		return points.length / 3 - 1;

	}

	function strip( n, width ) {

		indices.push( n, n + 1, n + width, n + width, n + 1, n + width + 1 );

	}

	const shape = ray ? [
		[ - 0.95, 0.003, 0.003 ], [ - 0.29, 0.02, 0.019 ], [ - 0.12, 0.057, 0.135 ],
		[ 0.11, 0.076, 0.19 ], [ 0.27, 0.038, 0.115 ], [ 0.3, 0.01, 0.065 ]
	] : [
		[ - 0.41, 0.025, 0.014 ], [ - 0.28, 0.046, 0.03 ], [ - 0.09, 0.104, 0.066 ],
		[ 0.12, 0.126, 0.091 ], [ 0.28, 0.103, 0.074 ], [ 0.39, 0.067, 0.052 ], [ 0.48, 0.011, 0.009 ]
	];

	for ( let i = 0; i < shape.length; i ++ ) {

		const [ x, height, width ] = shape[ i ];
		for ( let j = 0; j <= 10; j ++ ) {

			const angle = tau * j / 10;
			const top = Math.cos( angle );
			const tint = top > 0.42 ? ( ray ? 0x234860 : 0x1d516b ) : top > 0 ? ( ray ? 0x367588 : 0x86d6e4 ) :
				top > - 0.6 ? 0xe3efed : 0xa3c6c9;
			const n = vertex( x, top * height, Math.sin( angle ) * width, tint );
			if ( i && j ) strip( n - 12, 11 );

		}

	}

	for ( const side of [ - 1, 1 ] ) {

		if ( ray ) {

			for ( let i = 0; i <= 8; i ++ ) {

				const t = i / 8;
				const leading = 0.24 - 0.36 * t ** 1.45;
				const chord = 0.49 * ( 1 - t ) ** 0.72;
				const z = side * ( 0.085 + t * 0.66 );
				for ( let j = 0; j <= 3; j ++ ) {

					const n = vertex( leading - chord * j / 3, 0.038 * Math.sin( j * Math.PI / 3 ) - t * t * 0.094, z,
						j === 0 || i > 6 ? 0x72b1b4 : 0x284863 );
					if ( i && j ) strip( n - 5, 4 );

				}

			}

		} else {

			const n = vertex( - 0.37, 0.02 * side, 0, 0x659eac );
			vertex( - 0.58, 0.144 * side, 0, 0x3082a5 );
			vertex( - 0.475, 0, 0, 0xa1c8cf );
			vertex( - 0.36, 0, 0, 0x397a89 );
			vertex( 0.24, - 0.012, side * 0.067, 0x346979 );
			vertex( 0.04, - 0.064, side * 0.165, 0x97bac1 );
			vertex( 0.09, - 0.035, side * 0.079, 0x4b7486 );
			indices.push( n, n + 1, n + 2, n, n + 2, n + 3, n + 4, n + 5, n + 6 );

		}

		const x = ray ? 0.239 : 0.34, z = ( ray ? 0.142 : 0.068 ) * side;
		const n = vertex( x, 0.037, z, 0x040e1c );
		vertex( x - 0.022, 0.018, z + 0.004 * side, 0x091522 );
		vertex( x, - 0.004, z, 0x071225 );
		vertex( x + 0.02, 0.018, z, 0x0a1625 );
		indices.push( n, n + 1, n + 2, n + 2, n + 3, n );

	}

	if ( ! ray ) {

		const n = vertex( - 0.16, 0.072, 0, 0x638b95 );
		vertex( 0.04, 0.19, 0, 0x306d85 );
		vertex( 0.095, 0.109, 0, 0x528fa0 );
		indices.push( n, n + 1, n + 2 );

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( points, 3 ) );
	geometry.setAttribute( 'color', new THREE.Float32BufferAttribute( colors, 3 ) );
	geometry.setIndex( indices );
	geometry.computeVertexNormals();
	return geometry;

}

export function createShoals( { scene, terrain, planet, seed, radius, camera, natural } ) {

	if ( ! terrain || ! [ 'earth', 'ocean' ].includes( planet.surface ) ) return { update() {}, dispose() {} };

	const clock = uniform( 0 );
	const darkness = uniform( 0 );
	const alien = planet.name !== 'Earth';
	function batch( ray, limit ) {

		const geometry = swimmer( ray );
		const material = new THREE.MeshPhysicalNodeMaterial( {
			side: THREE.DoubleSide, vertexColors: true, metalness: ray ? 0.12 : 0.36, roughness: ray ? 0.46 : 0.31,
			iridescence: alien ? 0.32 : 0, iridescenceIOR: 1.38
		} );
		const data = new THREE.InstancedBufferAttribute( new Float32Array( limit * 4 ), 4 ).setUsage( THREE.DynamicDrawUsage );
		geometry.setAttribute( 'swim', data );
		const swim = attribute( 'swim', 'vec4' );
		const tip = positionGeometry.z.abs();
		const aft = smoothstep( 0, 0.62, positionGeometry.x.negate().add( 0.11 ) );
		const beat = clock.mul( ray ? 2.25 : 9 ).add( swim.w );
		const tail = sin( beat.sub( aft.mul( 2.3 ) ) ).mul( aft.pow2() ).mul( ray ? 0.036 : 0.12 );
		const flap = ray ? sin( beat.sub( tip.mul( 2.8 ) ) ).mul( tip.pow2() ).mul( swim.z ).mul( 0.56 ) : 0;
		material.positionNode = positionLocal.add( vec3( tail.mul( swim.x ), flap, tail.mul( swim.y ) ) );
		// Photophores follow the sides of the body and the leading edges
		// of the wings. Brightness rises as the overhead light drops away.
		const accent = alien && ( seed & 4 ) ? vec3( 0.42, 0.35, 0.94 ) : vec3( 0.08, 0.72, 0.84 );
		const band = ray ? smoothstep( 0.44, 0.74, tip ) :
			smoothstep( 0.012, 0.049, positionGeometry.y.abs() ).oneMinus().mul( smoothstep( 0.027, 0.055, tip ) );
		const pulse = sin( clock.mul( 1.3 ).add( swim.w ).add( positionGeometry.x.mul( 9 ) ) ).mul( 0.26 ).add( 0.74 );
		material.emissiveNode = attribute( 'color', 'vec3' ).mul( vec3( 0.046, 0.12, 0.15 ) )
			.add( accent.mul( band.mul( pulse ).mul( darkness ) ) );
		const mesh = new THREE.InstancedMesh( geometry, material, limit );
		mesh.name = ray ? 'Pelagic gliders' : 'Silver shoals';
		mesh.frustumCulled = false;
		mesh.count = 0;
		mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
		scene.add( mesh );
		return mesh;

	}

	const fish = batch( false, 840 ), rays = batch( true, 48 );
	const batches = [ fish, rays ];
	const forward = new THREE.Vector3(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
	const color = new THREE.Color(), angles = new THREE.Euler( 0, 0, 0, 'YXZ' );
	const smooth = THREE.MathUtils.smoothstep;
	let state;
	function random() {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;
		return state / 4294967296;

	}

	function update( x, z, depth, time, craftPosition ) {

		clock.value = time;
		fish.count = rays.count = 0;
		if ( depth <= 0 ) return;
		camera.getWorldDirection( forward );
		const y = camera.position.y;
		const immersion = smooth( depth, 0, 6 );
		darkness.value = smooth( depth, 95, 560 );

		// Every shoal follows a closed, world-anchored path. Re-entering a
		// cell reproduces its fish at the current time, independent of travel.
		function school( cx, cz, level, ray, size ) {

			const mesh = ray ? rays : fish;
			const deep = smooth( level, 300, 1100 );
			const count = ray ? 2 + Math.floor( random() * 2 ) : Math.round( ( 14 + random() * 15 ) * ( 1 - 0.57 * deep ) );
			const phase = random() * tau;
			const rate = ( ray ? 0.112 : 0.174 ) * ( 1 - 0.36 * deep ) * ( random() < 0.5 ? - 1 : 1 );
			const cycle = time * rate + phase;
			const heading = cycle + Math.sign( rate ) * Math.PI / 2;
			const dx = Math.cos( heading ), dz = Math.sin( heading );
			const ax = cx + 18 * Math.cos( cycle ), az = cz + 18 * Math.sin( cycle );
			const layer = level + 4 * Math.sin( cycle * 1.33 );
			const away = ( ax - x ) * forward.x + ( az - z ) * forward.z + ( depth - layer ) * forward.y;
			if ( away < - 36 || ( ax - x ) ** 2 + ( az - z ) ** 2 > 285 ** 2 ) return;
			for ( let i = 0; i < count && mesh.count < mesh.instanceMatrix.count; i ++ ) {

				const t = random() * tau;
				const along = ( random() - 0.5 ) * 37;
				const across = ( random() - 0.5 ) * 21 + 1.9 * Math.sin( cycle + t );
				const px = ax + dx * along - dz * across, pz = az + dz * along + dx * across;
				const d2 = px * px + pz * pz;
				const sea = - d2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - d2 ) ) );
				const py = sea - layer + ( random() - 0.5 ) * 11 + 1.7 * Math.sin( time * 0.57 + t );
				// Follow the tangent of this swimmer's path, including the
				// sideways motion of the formation as it banks around a turn.
				const cruise = 18 * Math.abs( rate ) - across * rate;
				const lateral = rate * ( along + 1.9 * Math.cos( cycle + t ) );
				const rise = 0.969 * Math.cos( time * 0.57 + t ) - 5.32 * rate * Math.cos( cycle * 1.33 );
				const length = size * ( 0.72 + random() * 0.54 ) * ( 1 + deep * ( ray ? 0.65 : 0.16 ) );
				const distance = Math.hypot( px - x, py - y, pz - z );
				let fade = immersion * smooth( distance, ray ? 11 : 4, ray ? 30 : 14 ) * ( 1 - smooth( distance, 165, 250 ) );
				if ( craftPosition ) {

					const d = Math.hypot( px - craftPosition.x, ( py - craftPosition.y - 18 ) * 2.3, pz - craftPosition.z );
					fade *= smooth( d, 75, 111 );

				}

				if ( fade <= 0 ) continue;
				const floor = terrain.heightAt( px, pz );
				fade *= smooth( Math.min( py - floor, sea - py ), ray ? 12 : 5, ray ? 24 : 12 );
				if ( fade <= 0 ) continue;
				const n = mesh.count ++, span = length * fade;
				const angle = heading + Math.atan2( lateral, cruise );
				angles.set( 0, - angle, Math.atan2( rise, Math.hypot( cruise, lateral ) ) );
				matrix.makeRotationFromEuler( angles ).scale( scale.setScalar( span ) ).setPosition( px, py, pz );
				mesh.setMatrixAt( n, matrix );
				mesh.geometry.attributes.swim.setXYZW( n, - Math.sin( angle ) * span, Math.cos( angle ) * span, span, t );
				color.setRGB( 0.75 + t * 0.055, 0.88 + 0.095 * Math.cos( t ), 0.98 );
				mesh.setColorAt( n, color );

			}

		}

		// Two schools and a pair of gliders frame the sheltered dive channel.
		if ( ! natural ) {

			state = seed ^ 0x91b73;
			school( - 61, - 422, 137, false, 2.35 );
			state = seed ^ 0x3ed21;
			school( 74, - 467, 186, false, 3.15 );
			state = seed ^ 0x71837;
			school( - 72, - 486, 178, true, 7.8 );

		}

		const u = Math.floor( x / 147 ), v = Math.floor( z / 147 ), w = Math.floor( depth / 127 );
		for ( let j = v - 2; j <= v + 2; j ++ ) {

			for ( let i = u - 2; i <= u + 2; i ++ ) {

				for ( let k = Math.max( 0, w - 2 ); k <= w + 2; k ++ ) {

					state = seed ^ Math.imul( i, 0x7feb352d ) ^ Math.imul( j, 0x846ca68b ) ^ Math.imul( k, 0x9e3779b9 );
					const px = ( i + 0.25 + random() * 0.5 ) * 147;
					const pz = ( j + 0.25 + random() * 0.5 ) * 147;
					const layer = ( k + 0.21 + random() * 0.58 ) * 127;
					const ray = random() < 0.17;
					school( px, pz, layer, ray, ray ? 6 + random() * 2 : 1.2 + 2 * random() );

				}

			}

		}

		for ( const mesh of batches ) {

			if ( ! mesh.count ) continue;
			mesh.instanceMatrix.needsUpdate = true;
			mesh.instanceColor.needsUpdate = true;
			mesh.geometry.attributes.swim.needsUpdate = true;

		}

	}

	function dispose() {

		for ( const mesh of batches ) {

			mesh.removeFromParent();
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.dispose();

		}

	}

	return { update, dispose };

}
