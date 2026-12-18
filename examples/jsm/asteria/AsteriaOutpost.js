import * as THREE from 'three/webgpu';

export const OUTPOST = Object.freeze( { x: 85, z: - 42 } );

export function createOutpost( { scene, planet, seed, sun, terrain, natural } ) {

	if ( natural || planet.name !== 'Earth' && planet.surface !== 'earth' ) {

		return { position: null, heightAt: () => - Infinity, resolve: p => p, update() {}, dispose() {} };

	}

	const { x: east, z: north } = OUTPOST;
	const base = ( x, z ) => terrain.heightAt( east + x, north + z );
	let deck = 1.5;

	for ( let x = - 15; x <= 15; x ++ ) {

		for ( let z = - 11; z <= 11; z ++ ) deck = Math.max( deck, base( x, z ) + 0.5 );

	}

	const group = new THREE.Group();
	group.position.set( east, deck, north );
	const solids = [];
	let state = seed >>> 0;

	function random() {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;
		return state / 4294967296;

	}

	const steel = 0x314252, trim = 0x182738, shell = 0xe0dfd3;
	const accent = random() > 0.5 ? 0xe07835 : 0x258998;
	const ice = 0x80fff7, amber = 0xffba65;
	const box = new THREE.BoxGeometry();
	const drum = new THREE.CylinderGeometry( 1, 1, 1, 32 );
	const metal = new THREE.MeshStandardMaterial( { roughness: 0.61, metalness: 0.23 } );
	const lamp = new THREE.MeshBasicMaterial();
	const signal = new THREE.MeshBasicMaterial();
	const batches = [];
	const part = new THREE.Object3D();

	function batch( geometry, material ) {

		const items = [];
		batches.push( { geometry, material, items } );
		return ( color, x, y, z, w, h, d, yaw = 0, slope = 0 ) => {

			part.position.set( x, y, z );
			part.rotation.set( 0, yaw, slope );
			part.scale.set( w, h, d );
			part.updateMatrix();
			items.push( [ part.matrix.clone(), new THREE.Color( color ) ] );

		};

	}

	const slab = batch( box, metal ), glow = batch( box, lamp );
	const cylinder = batch( drum, metal ), ring = batch( drum, lamp ), beacon = batch( drum, signal );

	// Level pier, west approach and inlaid runway lights.
	slab( steel, 0, - 0.31, 0, 30, 0.54, 22 );
	for ( let x = - 14; x <= 14; x += 2 ) {

		slab( 0x667782, x, - 0.04, 0, 1.97, 0.08, 22 );
		for ( const side of [ - 1, 1 ] ) glow( ice, x, 0.007, side * 1.84, 1.5, 0.02, 0.075 );

	}

	for ( let x = - 14; x <= 14; x += 7 ) {

		for ( const z of [ - 10, 0, 10 ] ) {

			const h = deck - base( x, z ) + 1;
			cylinder( steel, x, - h / 2, z, 0.52, h, 0.52 );

		}

	}

	const foot = base( - 30, 0 ) - 0.08;
	const rise = deck - foot, angle = Math.atan2( rise, 15 ), length = Math.hypot( rise, 15 );
	slab( steel, - 22.5, - rise / 2 - 0.1 / Math.cos( angle ), 0, length, 0.2, 4, 0, angle );
	for ( const side of [ - 1, 1 ] ) {

		for ( let i = 0; i <= 5; i ++ ) slab( steel, - 30 + i * 3, rise * ( i / 5 - 1 ) + 0.5, 1.94 * side, 0.1, 1, 0.1 );
		slab( accent, - 22.5, 1 - rise / 2, 1.94 * side, length, 0.12, 0.12, 0, angle );
		glow( amber, - 22.5, 1.07 - rise / 2, 1.94 * side, length, 0.03, 0.07, 0, angle );

	}

	// Prefabricated quarters face the central promenade.
	function habitat( x, side ) {

		const z = side * ( 6 + random() );
		const floors = random() < 0.4 ? 2 : 1;
		const h = floors * 3.35;
		solids.push( { x, z, w: 3.14, d: 2.65, h: h + 1 } );
		slab( shell, x, h / 2, z, 6, h, 5 );
		for ( let i = 0; i < floors; i ++ ) {

			const y = i * 3.35;
			slab( trim, x, y + 1.84, z, 6.08, 1.32, 5.08 );
			slab( steel, x, y + 3.23, z, 6.26, 0.28, 5.28 );
			for ( const s of [ - 1, 1 ] ) {

				for ( let j = - 2; j <= 2; j ++ ) {

					const color = random() < 0.4 ? amber : ice;
					if ( j !== 0 || i > 0 ) glow( color, x + j, y + 1.84, z + s * 2.55, 0.85, 0.94, 0.03 );
					if ( random() > 0.2 ) glow( color, x + s * 3.05, y + 1.84, z + j * 0.86, 0.03, 0.94, 0.7 );

				}

				slab( accent, x + s * 2.8, y + 1.55, z, 0.26, 3.1, 5.22 );

			}

		}

		slab( trim, x, 1.22, z - side * 2.58, 1.58, 2.44, 0.1 );
		slab( steel, x, 1.13, z - side * 2.64, 1.31, 2.26, 0.05 );
		glow( ice, x, 2.38, z - side * 2.64, 1.42, 0.06, 0.06 );
		slab( steel, x + 1, h + 0.32, z, 2, 0.64, 1.5 );
		for ( let i = 0; i < 6; i ++ ) slab( trim, x + 0.25 + i * 0.3, h + 0.67, z, 0.14, 0.1, 1.32 );

	}

	for ( const side of [ - 1, 1 ] ) {

		habitat( - 10 + random(), side );
		habitat( - 2 + random(), side );

	}

	function tower( x, z, h, r ) {

		const tube = ( draw, color, y, width, height ) => draw( color, x, y, z, width, height, width );
		solids.push( { x, z, w: r + 0.41, d: r + 0.41, h: h + 5 } );
		tube( cylinder, trim, h / 2, r, h );
		tube( cylinder, steel, 1, r + 0.38, 2 );
		for ( let y = 3; y < h - 2; y += 3 ) {

			tube( cylinder, shell, y - 0.2, r + 0.12, 1.42 );
			tube( ring, ice, y + 0.55, r + 0.1, 0.08 );
			for ( let j = 0; j < 24; j ++ ) {

				if ( random() < 0.24 ) continue;
				const a = Math.PI * j / 12;
				glow( random() < 0.16 ? amber : ice, x + r * Math.sin( a ), y + 1.34, z + r * Math.cos( a ), r * 0.17, 0.84, 0.07, a );

			}

		}

		for ( let i = 0; i < 6; i ++ ) {

			const a = i * Math.PI / 3;
			slab( steel, x + r * Math.sin( a ), h / 2, z + r * Math.cos( a ), 0.28, h, 0.48, a );

		}

		tube( cylinder, accent, h - 0.6, r + 0.23, 1.1 );
		tube( ring, ice, h, r + 0.2, 0.18 );
		tube( cylinder, steel, h + 0.64, r * 0.72, 1.1 );
		tube( cylinder, trim, h + 2.85, 0.1, 3.4 );
		tube( beacon, 0xff4222, h + 4.7, 0.26, 0.45 );

	}

	tower( 8, - 6, 27 + 3 * Math.floor( random() * 3 ), 3.05 );
	tower( 11, 6, 12, 2 );
	for ( const x of [ - 14, 3 ] ) {

		const light = new THREE.PointLight( 0xffdfae, 1, 11 );
		light.position.set( x, 3.4, 0 );
		group.add( light );
		slab( steel, x, 2, 2.36, 0.12, 4, 0.12 );
		slab( steel, x, 4, 1.28, 0.32, 0.14, 2.46 );
		glow( amber, x, 3.88, 0.82, 0.25, 0.11, 1.5 );

	}

	for ( const { geometry, material, items } of batches ) {

		const mesh = new THREE.InstancedMesh( geometry, material, items.length );
		items.forEach( ( [ matrix, color ], i ) => {

			mesh.setMatrixAt( i, matrix );
			mesh.setColorAt( i, color );

		} );
		mesh.computeBoundingSphere();
		group.add( mesh );

	}

	function heightAt( x, z ) {

		x -= east;
		z -= north;
		if ( Math.abs( x ) <= 15 && Math.abs( z ) <= 11 ) return deck;
		if ( x < - 15 && x >= - 30 && Math.abs( z ) <= 2 ) return foot + rise * ( x + 30 ) / 15;
		return - Infinity;

	}

	function resolve( p, clearance = 0.38 ) {

		for ( const s of solids ) {

			if ( p.y >= deck + s.h ) continue;
			const dx = p.x - east - s.x, dz = p.z - north - s.z;
			const u = s.w + clearance - Math.abs( dx ), v = s.d + clearance - Math.abs( dz );
			if ( u <= 0 || v <= 0 ) continue;
			if ( u < v ) p.x += dx < 0 ? - u : u;
			else p.z += dz < 0 ? - v : v;

		}

		return p;

	}

	function update( x, z, altitude, time ) {

		// The lamps stay in the scene and go dark when far. Adding or removing a
		// light rebuilds the shader of everything lit, which froze the descent.
		const near = Math.abs( altitude ) < 6000 && Math.hypot( x - east, z - north ) < 6000;
		const night = 1 - THREE.MathUtils.smoothstep( sun.y, - 0.12, 0.25 );
		for ( const child of group.children ) {

			if ( child.isPointLight ) child.intensity = near ? 9 + 60 * night : 0;
			else child.visible = near;

		}

		if ( ! near ) return;
		lamp.color.setScalar( 1.12 + night * 0.65 );
		signal.color.setScalar( 0.6 + 7 * Math.pow( Math.max( 0, Math.cos( time * 4 ) ), 12 ) );

	}

	function dispose() {

		group.removeFromParent();
		for ( const child of group.children ) child.dispose();
		for ( const resource of [ box, drum, metal, lamp, signal ] ) resource.dispose();

	}

	scene.add( group );
	return { position: group.position, heightAt, resolve, update, dispose };

}
