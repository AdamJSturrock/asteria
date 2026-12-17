import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, positionGeometry, positionLocal, sin, smoothstep, uniform, vec3 } from 'three/tsl';

const tau = 2 * Math.PI;

// Model each colony once, including its holdfast. The glowing tissue has
// its own colour gradient, leaving the shaded skeleton visible between tips.
function colony( form, seed ) {

	const vertices = [], colours = [], light = [], indices = [];
	const colour = new THREE.Color();
	const point = ( x, y, z ) => new THREE.Vector3( x, y, z );
	const random = () => {

		seed = ( Math.imul( 1664525, seed ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	};

	function vertex( p, tint, glow = 0 ) {

		vertices.push( p.x, p.y, p.z );
		colour.setHex( tint );
		colours.push( colour.r, colour.g, colour.b );
		light.push( colour.r * glow, colour.g * glow, colour.b * glow );
		return vertices.length / 3 - 1;

	}

	function join( a, b, sides ) {

		for ( let j = 0; j < sides; j ++ ) {

			const k = ( j + 1 ) % sides;
			indices.push( a + j, a + k, b + j, b + j, a + k, b + k );

		}

	}

	// Sections of a tapering tube. Each ring lies across the local tangent.
	function branch( line, sides = 4 ) {

		let previous;
		const tangent = point( 0, 0, 0 ), across = point( 0, 0, 1 ), up = point( 0, 0, 0 );
		for ( let i = 0; i < line.length; i ++ ) {

			const [ centre, r, tint, glow ] = line[ i ];
			tangent.subVectors( line[ Math.min( line.length - 1, i + 1 ) ][ 0 ], line[ Math.max( 0, i - 1 ) ][ 0 ] ).normalize();
			if ( Math.abs( across.dot( tangent ) ) > 0.99 ) across.set( 1, 0, 0 );
			up.crossVectors( tangent, across ).normalize();
			across.crossVectors( up, tangent );
			const start = vertices.length / 3;
			for ( let j = 0; j < sides; j ++ ) {

				const angle = j * tau / sides;
				vertex( centre.clone().addScaledVector( across, r * Math.cos( angle ) ).addScaledVector( up, r * Math.sin( angle ) ), tint, glow );

			}

			if ( i ) join( previous, start, sides );
			previous = start;

		}

		for ( let j = 2; j < sides; j ++ ) indices.push( previous, previous + j - 1, previous + j );

	}

	function boulder( x, z, size, height ) {

		const sides = 7;
		let previous;
		for ( const [ y, r, tint ] of [[ - 1.2, 0.78, 0x122233 ], [ 0.2, 1, 0x354555 ], [ 0.76, 0.74, 0x46566a ], [ 1, 0.45, 0x789086 ]] ) {

			const start = vertices.length / 3;
			for ( let j = 0; j < sides; j ++ ) {

				const a = j * tau / sides + y * 0.23;
				const w = r * size * ( 0.81 + random() * 0.34 );
				vertex( point( x + w * Math.cos( a ), height * ( y + random() * 0.19 ), z + 0.79 * w * Math.sin( a ) ), tint );

			}

			if ( previous !== undefined ) join( start, previous, sides );
			previous = start;

		}

		for ( let j = 2; j < sides; j ++ ) indices.push( previous, previous + j, previous + j - 1 );

	}

	if ( form === 'Basalt' ) {

		boulder( 0, 0, 13, 16 );
		boulder( 8, - 3, 7, 8 );
		boulder( - 7, 3, 9, 6 );

	} else if ( form === 'Vent colony' ) {

		// Mineral chimneys carry pale tubeworms with red feeding plumes.
		// Bake the cluster once, including its irregular basalt footing.
		boulder( 0, 0, 9, 5 );
		for ( let i = 0; i < 5; i ++ ) {

			const a = i * 2.4;
			const h = i === 0 ? 28 : 7 + random() * 12;
			const r = i === 0 ? 0 : 5 + random() * 2;
			const at = ( t, drift ) => point( Math.cos( a ) * ( r + drift ), t * h, Math.sin( a ) * ( r + drift ) );
			branch( [
				[ at( - 0.28, 0 ), 3.9, 0x112532 ], [ at( 0.32, 0.7 ), 3.1, 0x233748 ],
				[ at( 0.73, 1.6 ), 1.8, 0x466168 ], [ at( 1, 1.2 ), 1.13, 0xaa986f ],
				[ at( 1, 1.2 ), 0.78, 0x15161f ]
			], 7 );
			for ( let j = 0; j < 4; j ++ ) {

				const base = at( 0.17 + random() * 0.5, 1 );
				const angle = a + j * 1.57;
				const tip = base.clone().add( point( Math.cos( angle ) * 3.9, 2 + 4 * random(), Math.sin( angle ) * 3.9 ) );
				branch( [[ base, 0.41, 0x503542 ], [ tip, 0.31, 0xd5dac1, 0.09 ],
					[ tip.clone().add( point( 0, 1.1, 0 ) ), 0.79, 0xe45232, 0.63 ],
					[ tip.clone().add( point( 0, 2, 0 ) ), 0.28, 0xff9f62, 1.12 ]], 4 );

			}

		}

	} else if ( form === 'Antlers' ) {

		function fork( root, azimuth, lean, length, depth ) {

			const end = root.clone().add( point( lean * Math.cos( azimuth ), 1, lean * Math.sin( azimuth ) ).normalize().multiplyScalar( length ) );
			const r = length * ( depth > 1 ? 0.2 : 0.145 );
			if ( depth === 0 ) {

				branch( [[ root, r, 0xcb3960, 0.15 ], [ end, r * 0.45, 0xffb473, 1.75 ]], 3 );
				return;

			}

			const tint = depth > 2 ? 0x84234c : 0xe95758;
			branch( [[ root, r * 1.24, tint, 0.035 ], [ end, r * 0.64, 0xff6658, 0.26 ]] );
			for ( let i = 0; i < 2; i ++ ) {

				fork( end, azimuth + ( i ? - 1 : 1 ) * ( 0.73 + random() ), 0.19 + random() * 1.56, length * ( 0.63 + random() * 0.22 ), depth - 1 );

			}

		}

		branch( [[ point( 0, - 4, 0 ), 4, 0x28273f ], [ point( 0, 3, 0 ), 2.6, 0x882948 ]], 6 );
		for ( let i = 0; i < 4; i ++ ) fork( point( 0, 2, 0 ), tau * i / 4, i / 2, 9 + 3 * random(), 3 );

	} else if ( form === 'Sea fan' ) {

		// Anastomosing veins reconnect on successive arcs of the fan.
		const base = point( 0, 3, 0 );
		branch( [[ point( 0, - 5, 0 ), 3.6, 0x392a51 ], [ base, 2, 0x882778 ]], 5 );
		let row = [ base ];
		for ( let k = 1; k <= 4; k ++ ) {

			const next = [];
			for ( let j = 0; j <= k * 3; j ++ ) {

				const t = j / ( k * 3 );
				const a = ( t - 0.5 ) * 2.17 + 0.12 * ( random() - 0.5 );
				const r = k * 5.4 + 2.8 * random();
				const p = point( Math.sin( a ) * r, 3 + Math.cos( a ) * r, Math.sin( t * 9 ) * k * 0.86 );
				const prev = row[ Math.round( t * ( row.length - 1 ) ) ];
				const size = 1.2 - 0.19 * k;
				const tint = k === 4 ? 0xff92df : 0xcc56e8;
				branch( [[ prev, size, 0x8e339f, 0.22 ], [ p, size * 0.7, tint, k === 4 ? 1.34 : 0.46 ]], 3 );
				if ( j && ( k === 4 || random() > 0.23 ) ) branch( [[ next[ j - 1 ], 0.32, 0xde49aa, 0.33 ], [ p, 0.33, tint, 0.57 ]], 3 );
				next.push( p );

			}

			row = next;

		}

	} else if ( form === 'Anemones' ) {

		for ( let i = 0; i < 11; i ++ ) {

			const a = i * 2.4, lean = 0.4 + i / 11;
			const h = 6 + random() * 8;
			const stem = ( r, t ) => point( Math.cos( a + t * 0.34 ) * r * lean, t * h, Math.sin( a + t * 0.34 ) * r * lean );
			branch( [[ stem( 2, - 0.32 ), 1.15, 0x184766 ], [ stem( 3.8, 0.42 ), 0.79, 0x09c1bd, 0.09 ],
				[ stem( 5.6, 0.87 ), 0.49, 0x41ffb2, 0.43 ], [ stem( 5.8, 0.96 ), 1, 0x76ffcf, 1.15 ], [ stem( 5.9, 1 ), 0.32, 0xdcffaa, 2.9 ]], 4 );

		}

	} else {

		// Undulating golden kelp. A twisted, folded blade catches the
		// submersible's lamps even when viewed almost edge on.
		for ( let i = 0; i < 7; i ++ ) {

			const a = i * 2.4, h = 36 + random() * 31;
			const reach = 4 + random() * 11;
			let previous;
			for ( let k = 0; k <= 10; k ++ ) {

				const t = k / 10;
				const phi = a + t * 3.8, w = 0.18 + 2.3 * Math.sin( Math.PI * t );
				const r = ( t + 0.17 ) * reach;
				const p = point( r * Math.cos( a ) + t * Math.sin( phi * 2 ) * 3, t * h - 3, r * Math.sin( a ) );
				const tint = k < 3 ? 0x194553 : k < 8 ? 0x26a584 : 0xd3c449;
				const edge = point( w * Math.cos( phi ), 0, w * Math.sin( phi ) );
				const start = vertex( p.clone().sub( edge ), tint, 0.045 );
				vertex( p.clone().add( point( 0.48 * edge.z, 0.5, - 0.48 * edge.x ) ), k < 4 ? 0x237269 : 0xffd479, t * 0.28 );
				vertex( p.clone().add( edge ), tint, 0.075 );
				if ( k ) {

					for ( let m = 0; m < 2; m ++ ) {

						const b = previous + m, c = start + m;
						indices.push( b, c, b + 1, b + 1, c, c + 1 );

					}

				}

				previous = start;

			}

		}

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( vertices, 3 ) );
	geometry.setAttribute( 'color', new THREE.Float32BufferAttribute( colours, 3 ) );
	geometry.setAttribute( 'radiance', new THREE.Float32BufferAttribute( light, 3 ) );
	geometry.setIndex( indices );
	geometry.computeVertexNormals();
	geometry.computeBoundingBox();
	return geometry;

}

export function createReef( { scene, terrain, planet, seed, radius, camera } ) {

	const group = new THREE.Group();
	group.name = 'Reef gardens';
	group.visible = false;
	scene.add( group );

	const time = uniform( 0 ), immersion = uniform( 0 );
	const ship = uniform( new THREE.Vector3() );
	const stride = 46, reach = 338;
	const cells = Math.ceil( reach / stride ) + 1;
	const capacity = ( 2 * cells + 1 ) ** 2;
	const batches = [];
	const ocean = planet.surface === 'ocean';

	function batch( form, motion ) {

		const geometry = colony( form, seed );
		const anchors = new THREE.InstancedBufferAttribute( new Float32Array( capacity * 4 ), 4 );
		geometry.setAttribute( 'reefAnchor', anchors.setUsage( THREE.DynamicDrawUsage ) );
		const material = new THREE.MeshLambertNodeMaterial( { vertexColors: true, side: THREE.DoubleSide } );
		const anchor = attribute( 'reefAnchor', 'vec4' );
		const root = anchor.xyz;
		const height = positionGeometry.y.max( 0 );
		const phase = time.add( root.x.mul( 0.084 ) ).add( root.z.mul( 0.12 ) );
		const drift = sin( phase.add( height.mul( 0.082 ) ) ).add( sin( phase.mul( 1.32 ).add( height.mul( 0.21 ) ) ).mul( 0.31 ) );
		const bend = drift.mul( height ).mul( motion );
		const delta = positionLocal.sub( root ).add( vec3( bend, 0, bend.mul( 0.37 ) ) );

		// Scale around the holdfast. Clear the swept hull only where a tall
		// colony reaches the keel, leaving the distant seafloor undisturbed.
		const horizontal = smoothstep( 116, 148, root.xz.sub( ship.xz ).length() );
		const vertical = smoothstep( 34, 62, ship.y.sub( root.y ).sub( anchor.w ) );
		const clearance = horizontal.max( vertical );
		const nearest = cameraPosition.y.sub( root.y ).clamp( 0, anchor.w );
		const distance = root.add( vec3( 0, nearest, 0 ) ).sub( cameraPosition ).length();
		const visibility = smoothstep( 238, reach, distance ).oneMinus().mul( immersion );
		material.positionNode = root.add( delta.mul( clearance.mul( visibility ) ) );
		material.emissiveNode = attribute( 'radiance', 'vec3' ).mul( sin( phase.mul( 0.71 ) ).mul( 0.14 ).add( 0.86 ) );

		const mesh = new THREE.InstancedMesh( geometry, material, capacity );
		mesh.name = form;
		mesh.count = 0;
		mesh.frustumCulled = false;
		mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
		batches.push( mesh );
		group.add( mesh );
		return mesh;

	}

	const rocks = batch( 'Basalt', 0 );
	const vents = batch( 'Vent colony', 0 );
	const antlers = batch( 'Antlers', 0.006 );
	const fans = batch( 'Sea fan', 0.026 );
	const anemones = batch( 'Anemones', 0.14 );
	const kelp = batch( 'Kelp', 0.096 );
	const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), colour = new THREE.Color();

	// One candidate of each type per cell. Absolute integer coordinates
	// keep the same colony in place when the camera crosses a cell boundary.
	function populate( i, j ) {

		let state = seed ^ Math.imul( i, 0x7feb352d ) ^ Math.imul( j, 0x846ca68b );
		function random() {

			state = Math.imul( state ^ ( state >>> 16 ), 0x45d9f3b ) + 0x9e3779b9 | 0;
			return ( state >>> 0 ) / 4294967296;

		}

		const x = ( i + random() * 0.86 - 0.43 ) * stride;
		const z = ( j + random() * 0.86 - 0.43 ) * stride;
		const vigour = random();
		if ( vigour < ( ocean ? 0.09 : 0.16 ) ) return;
		const size = 0.7 + vigour * 0.62;
		const rotation = random() * tau;
		const angle = rotation + random() * 0.9;
		const dx = 12 * Math.cos( angle ), dz = 12 * Math.sin( angle );
		const form = random();
		// Contiguous gardens alternate with exposed rock. The same field
		// groups deep colonies into vent fields along sections of the floor.
		const garden = 0.5 + 0.27 * Math.sin( x * 0.012 + z * 0.007 + seed % 137 ) +
			0.23 * Math.cos( z * 0.017 - x * 0.009 + seed % 401 );

		function place( mesh, px, pz, factor, yaw ) {

			// The camera stays within half a cell on either axis until the
			// next rebuild. The growth is fully collapsed outside this radius.
			if ( ( px - lastX * stride ) ** 2 + ( pz - lastZ * stride ) ** 2 > ( reach + stride * Math.SQRT1_2 ) ** 2 ) return;
			const y = terrain.heightAt( px, pz );
			const r2 = px * px + pz * pz;
			const depth = - r2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - r2 ) ) ) - y;
			// The visible band extends at most 85 metres above the bottom.
			// Cull entire gardens while swimming through open water.
			if ( depth < 8 || Math.abs( y - lastBand * 128 ) > reach + 64 + 85 ) return;
			const twilight = THREE.MathUtils.smoothstep( depth, 105, 340 );
			const deep = THREE.MathUtils.smoothstep( depth, 390, 1080 );
			if ( mesh === kelp ) {

				if ( twilight >= 1 || garden < 0.29 ) return;
				factor *= 1 - twilight;

			} else if ( mesh === antlers ) {

				if ( form < deep * garden * 0.47 ) mesh = vents;
				else if ( form < deep * 0.42 ) return;

			} else if ( mesh === fans ) {

				if ( form > 1 - deep * 0.32 ) return;

			} else if ( mesh === anemones ) {

				factor *= 0.53 + garden + 0.48 * deep;

			} else if ( mesh === rocks ) {

				factor *= 0.6 + 1.3 * deep + 0.6 * garden;

			}

			const crown = mesh.geometry.boundingBox.max.y;
			const sy = Math.min( size * factor, 85 / crown, ( depth - 4 ) / crown );
			const sx = Math.min( size * factor, sy * 1.67 );
			matrix.makeRotationY( yaw ).scale( scale.set( sx, sy, sx ) );
			matrix.setPosition( px, y - 0.45, pz );
			const index = mesh.count ++;
			mesh.setMatrixAt( index, matrix );
			mesh.geometry.attributes.reefAnchor.setXYZW( index, px, y - 0.45, pz, sy * crown );
			mesh.setColorAt( index, colour.setRGB( 0.77 + 0.45 * vigour, 0.69 + 0.68 * form, 1.26 - 0.39 * vigour ) );

		}

		if ( vigour > 0.32 ) place( rocks, x - dx, z - dz, 0.91, rotation );
		if ( form < 0.5 ) place( antlers, x, z, 1.08, rotation );
		else place( fans, x, z, 1.24, Math.sin( rotation ) * 1.04 );
		if ( vigour > 0.47 ) place( anemones, x + dx, z + dz, 0.94, - rotation );
		if ( random() > ( ocean ? 0.25 : 0.46 ) ) place( kelp, x + dz, z - dx, 0.98, angle );

	}

	let lastX = Infinity, lastZ = Infinity, lastBand = Infinity;
	function update( x, z, depth, seconds, craft = camera.position ) {

		group.visible = depth > 0;
		if ( ! group.visible ) return;
		time.value = seconds * 0.72;
		immersion.value = THREE.MathUtils.smoothstep( depth, 0, 4 );
		ship.value.copy( craft );

		const cx = Math.round( x / stride ), cz = Math.round( z / stride );
		const band = Math.round( camera.position.y / 128 );
		if ( cx === lastX && cz === lastZ && band === lastBand ) return;
		lastBand = band;
		lastX = cx;
		lastZ = cz;
		for ( const mesh of batches ) mesh.count = 0;
		for ( let j = - cells; j <= cells; j ++ ) {

			for ( let i = - cells; i <= cells; i ++ ) {

				if ( i * i + j * j <= cells * cells ) populate( cx + i, cz + j );

			}

		}

		for ( const mesh of batches ) {

			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = true;
			mesh.geometry.attributes.reefAnchor.needsUpdate = true;
			if ( mesh.instanceColor ) mesh.instanceColor.needsUpdate = true;

		}

	}

	function dispose() {

		group.removeFromParent();
		for ( const mesh of batches ) {

			mesh.dispose();
			mesh.geometry.dispose();
			mesh.material.dispose();

		}

	}

	return { update, dispose };

}
