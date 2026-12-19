import * as THREE from 'three/webgpu';
import {
	color, cos, Fn, mix, normalLocal, normalView, positionLocal, positionViewDirection,
	reflectVector, sin, smoothstep, uniform, uv, vec3
} from 'three/tsl';
import { createBridge } from './AsteriaCockpit.js';

// A four-metre repeating sheet, generated once on the CPU. Surface detail
// is in object space and follows the ship even when crossing sector origins.
let cachedSkin = null;

function buildSkinPixels() {

	if ( cachedSkin ) return cachedSkin;
	const size = 1024, length = size * size;
	const pigment = new Uint8ClampedArray( length );
	const relief = new Uint8ClampedArray( length );
	const finish = new Uint8ClampedArray( length );
	let state = 71923;
	function random() {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;
		return state / 4294967296;

	}

	function at( x, y ) {

		return ( y & 1023 ) * size + ( x & 1023 );

	}

	// Recessed seams with a small lip on each side, and slightly different
	// paint ages. Large panels are broken by clipped-corner service covers.
	function panel( x, y, w, h, cover ) {

		const base = 239 + random() * 14;
		const grain = 130 + random() * 70;
		for ( let v = 0; v < h; v ++ ) {

			for ( let u = 0; u < w; u ++ ) {

				const dx = Math.min( u, w - u - 1 );
				const dy = Math.min( v, h - v - 1 );
				const gap = cover ? Math.min( dx, dy, dx + dy - 11 ) : Math.min( dx, dy );
				if ( gap < 0 ) continue;
				const i = at( x + u, y + v );
				const dust = gap < 7 ? 7 - gap : 0;
				const paint = base + 7 * ( random() - .5 ) - dust * 2;
				pigment[ i ] = gap === 0 ? 100 : gap === 1 ? 182 : gap === 3 ? 255 : paint;
				relief[ i ] = gap === 0 ? 36 : gap === 1 ? 78 : gap === 2 ? 135 : 128;
				finish[ i ] = grain + 21 * random() + dust * 5;

			}

		}

		for ( const cx of [ x + 8, x + w - 10 ] ) {

			for ( const cy of [ y + 8, y + h - 10 ] ) {

				for ( let v = - 3; v <= 3; v ++ ) {

					for ( let u = - 3; u <= 3; u ++ ) {

						const r = u * u + v * v;
						if ( r > 9 ) continue;
						const i = at( cx + u, cy + v );
						pigment[ i ] = r > 5 || u === v ? 102 : 195;
						relief[ i ] = r > 5 ? 81 : 119;
						finish[ i ] = 117;

					}

				}

			}

		}

	}

	const seams = [
		[ 0, 198, 507, 764 ], [ 171, 118, 379, 714, 923 ], [ 376, 291, 435, 836 ],
		[ 460, 292, 436, 835 ], [ 742, 221, 719 ], [ 926, 177, 627, 808 ], [ 1024 ]
	];
	for ( let j = 0; j + 1 < seams.length; j ++ ) {

		const [ y, ...edges ] = seams[ j ];
		const h = seams[ j + 1 ][ 0 ] - y;
		let left = 0;
		for ( const right of [ ...edges, size ] ) {

			panel( left, y, right - left, h, false );
			left = right;

		}

	}

	panel( 255, 33, 183, 106, true );
	panel( 485, 527, 236, 137, true );
	panel( 812, 782, 145, 91, true );

	// Flush handles and maintenance markings on the removable covers.
	for ( const [ x, y ] of [[ 277, 73 ], [ 506, 578 ], [ 832, 813 ]] ) {

		for ( let row = 0; row < 3; row ++ ) {

			for ( let j = 0; j < 5; j ++ ) {

				for ( let k = 0; k < ( row === 0 ? 47 : 26 ); k ++ ) {

					const i = at( x + k, y + 9 * row + j );
					pigment[ i ] = row === 0 ? 78 : 173;
					relief[ i ] = row === 0 ? 54 : 128;

				}

			}

		}

	}

	// Directional rain streaks, hairline scratches and small edge chips.
	for ( let i = 0; i < 1850; i ++ ) {

		const x = random() * size, y = random() * size;
		const slope = random() * .5 - .25, n = 3 + 42 * random() ** 3;
		for ( let t = 0; t < n; t ++ ) {

			const k = at( x + t * slope, y + t );
			const mark = random() * ( 1 - t / n );
			if ( relief[ k ] !== 128 ) {

				pigment[ k ] = 247;
				finish[ k ] = 75;

			} else {

				pigment[ k ] -= 30 * mark;
				finish[ k ] -= 75 * mark;
				relief[ k ] -= 12 * mark;

			}

		}

	}

	const paint = new Uint8Array( length * 4 );
	const normals = new Uint8Array( length * 4 );
	// Store the roughness channel at half resolution, retaining the broad
	// variation between panels while filtering the fine scratches.
	const rough = new Uint8Array( length );
	for ( let i = 0; i < length; i ++ ) {

		const x = i % size, y = i >>> 10, offset = 4 * i;
		paint[ offset ] = paint[ offset + 1 ] = paint[ offset + 2 ] = pigment[ i ];
		paint[ offset + 3 ] = 255;
		normals[ offset ] = 128 + relief[ at( x - 1, y ) ] - relief[ at( x + 1, y ) ];
		normals[ offset + 1 ] = 128 + relief[ at( x, y - 1 ) ] - relief[ at( x, y + 1 ) ];
		normals[ offset + 2 ] = normals[ offset + 3 ] = 255;
		if ( ! ( ( x | y ) & 1 ) ) {

			rough[ y * 1024 + x * 2 + 1 ] = ( finish[ i ] + finish[ i + 1 ] + finish[ i + size ] + finish[ i + size + 1 ] ) / 4;

		}

	}

	cachedSkin = { size, paint, normals, rough };
	return cachedSkin;

}

function skin( geometry, material ) {

	const { size, paint, normals, rough } = buildSkinPixels();

	function texture( pixels, resolution ) {

		const map = new THREE.DataTexture( pixels, resolution, resolution );
		map.wrapS = map.wrapT = THREE.RepeatWrapping;
		map.magFilter = THREE.LinearFilter;
		map.minFilter = THREE.LinearMipmapLinearFilter;
		map.generateMipmaps = true;
		map.anisotropy = 4;
		map.needsUpdate = true;
		return map;

	}

	material.map = texture( paint, size );
	material.map.colorSpace = THREE.SRGBColorSpace;
	material.normalMap = texture( normals, size );
	material.normalScale.setScalar( .58 );
	material.roughnessMap = texture( rough, size / 2 );
	material.roughness = .74;

	const { position, normal } = geometry.attributes;
	const uv = new Float32Array( 2 * position.count );
	for ( let i = 0; i < position.count; i ++ ) {

		const x = position.getX( i ), y = position.getY( i ), z = position.getZ( i );
		const nx = Math.abs( normal.getX( i ) ), ny = Math.abs( normal.getY( i ) ), nz = Math.abs( normal.getZ( i ) );
		uv[ i * 2 ] = ( nx > Math.max( ny, nz ) ? z : x ) * .25 + .073;
		uv[ i * 2 + 1 ] = ( ny > Math.max( nx, nz ) ? z : y ) * .25 + .43;

	}

	geometry.setAttribute( 'uv', new THREE.BufferAttribute( uv, 2 ) );

}

// All dimensions in metres. The skids sit on Y=0 and the bow points down -Z.
export function createShip() {

	const group = new THREE.Group();
	group.name = 'Asteria · Survey skiff';

	// Bake hard edges and panel colours into one buffer per finish.
	const batches = [];
	function batch( name, material, instances = 1 ) {

		const positions = [], colors = [];
		const rgb = new THREE.Color();
		const geometry = new THREE.BufferGeometry();
		const mesh = instances === 1 ? new THREE.Mesh( geometry, material ) : new THREE.InstancedMesh( geometry, material, instances );
		mesh.name = name;
		group.add( mesh );
		batches.push( { mesh, geometry, positions, colors } );

		function face( color, ...points ) {

			rgb.set( color );
			for ( let i = 2; i < points.length; i ++ ) {

				positions.push( ...points[ 0 ], ...points[ i - 1 ], ...points[ i ] );
				for ( let j = 0; j < 3; j ++ ) colors.push( rgb.r, rgb.g, rgb.b );

			}

		}

		return { face, mesh };

	}

	const heatUniform = uniform( 0 );
	const clockUniform = uniform( 0 );
	const flowUniform = uniform( new THREE.Vector3( 0, 0, - 1 ) );

	// Glowing red-orange reentry heating along the silhouette edges and windward
	// surfaces of the hull, flickering with turbulent plasma as the ship burns
	// down through an atmosphere.
	function reentryEmissive( rimBoost = 1 ) {

		return Fn( () => {

			const h = heatUniform;
			const rim = normalView.dot( positionViewDirection ).abs().oneMinus().clamp();
			const windward = normalLocal.dot( flowUniform ).clamp( 0, 1 );
			// Swept leading-edge profile (nose at z=-7, wingtips at |x|=5.5, z=+3).
			const edgeZ = positionLocal.x.abs().mul( 1.55 ).sub( 7.2 );
			const leading = smoothstep( 2.8, - 0.6, positionLocal.z.sub( edgeZ ) );
			const stream = positionLocal.z.mul( 1.9 ).sub( clockUniform.mul( 22 ) );
			const waveA = sin( stream.add( positionLocal.x.mul( 3.1 ) ) );
			const waveB = cos( stream.mul( 1.6 ).sub( positionLocal.y.mul( 4.3 ) ).add( clockUniform.mul( 7 ) ) );
			const flicker = waveA.mul( waveB ).mul( 0.24 ).add( 0.88 );
			const edgeGlow = rim.pow( 2.2 ).mul( 0.85 * rimBoost ).mul( leading.mul( 0.65 ).add( 0.35 ) );
			const faceGlow = windward.pow( 1.6 ).mul( leading.mul( 0.8 ).add( 0.25 ) ).mul( 0.95 );
			const intensity = edgeGlow.add( faceGlow ).mul( flicker ).mul( h );
			const crimson = vec3( 2.35, 0.14, 0.015 );
			const orangeHot = vec3( 3.9, 0.88, 0.12 );
			const core = mix( crimson, orangeHot, smoothstep( 0.25, 0.95, windward.mul( h ).add( rim.mul( h ).mul( 0.35 ) ) ) );
			return core.mul( intensity );

		} )();

	}

	const shell = ( glow = false ) => {

		if ( ! glow ) return new THREE.MeshStandardMaterial( { vertexColors: true, roughness: 0.48, metalness: 0.33 } );
		const material = new THREE.MeshStandardNodeMaterial( { vertexColors: true, roughness: 0.48, metalness: 0.33 } );
		material.emissiveNode = reentryEmissive( 1.15 );
		return material;

	};

	const lamp = () => new THREE.MeshBasicMaterial( { vertexColors: true } );
	const hull = batch( 'Ceramic armour and titanium frame', shell( true ) );
	// A single outer skin. Reflect the sky band at grazing angles and let
	// the actual sun and rim lights glint off each facet.
	const coating = new THREE.MeshStandardNodeMaterial( {
		vertexColors: true, roughness: 0.16, metalness: 0.18, transparent: true, depthWrite: false
	} );
	const grazing = normalView.dot( positionViewDirection ).abs().oneMinus().clamp().pow( 4 );
	const horizon = reflectVector.y.abs().mul( - 12 ).exp();
	coating.opacityNode = grazing.mul( 0.57 ).add( 0.143 );
	coating.emissiveNode = color( 0x83d7ff ).mul( horizon.mul( 0.52 ).add( grazing.mul( 0.33 ) ) )
		.add( vec3( 2.4, 0.28, 0.03 ).mul( grazing.mul( 1.4 ).add( 0.12 ) ).mul( heatUniform ) );
	const glass = batch( 'Polarised canopy', coating );
	const bridge = createBridge();
	group.add( bridge );
	const gear = batch( 'Landing struts', shell() );
	const lights = batch( 'Navigation and cabin lights', lamp() );
	const drive = batch( 'Ion cores', lamp() );
	const retro = batch( 'Reverse thruster cores', lamp() );
	const rotatorMat = new THREE.MeshStandardNodeMaterial( { vertexColors: true, roughness: .32, metalness: .57 } );
	rotatorMat.emissiveNode = reentryEmissive( 0.9 );
	const rotator = batch( 'Vectoring nacelles', rotatorMat );
	const blades = batch( 'Counter-rotating turbines', shell(), 2 );
	// Local pivot and half-spacing are shared with AsteriaVTOL.
	const pivotY = 1.57, pivotZ = 5.75, spacing = 2.39;

	const white = 0xe0e7e5, pearl = 0xb1c3cc, steel = 0x657d8e, dark = 0x273641, carbon = 0x101b27;
	const teal = 0x137a83, orange = 0xf49632, ice = 0x68eeff, amber = 0xffb34a;

	// Join convex cross sections ordered counterclockwise when seen from aft.
	function loft( target, color, rings, caps = true ) {

		const first = rings[ 0 ];
		if ( caps ) target.face( color, ...first.slice().reverse() );
		for ( let k = 1; k < rings.length; k ++ ) {

			const a = rings[ k - 1 ], b = rings[ k ];
			for ( let i = 0; i < a.length; i ++ ) {

				const j = ( i + 1 ) % a.length;
				target.face( color, a[ i ], a[ j ], b[ j ], b[ i ] );

			}

		}

		if ( caps ) target.face( color, ...rings[ rings.length - 1 ] );

	}

	function body( target, color, x, sections ) {

		const bevel = [[ .7, 1 ], [ - .7, 1 ], [ - 1, .42 ], [ - 1, - .48 ], [ - .66, - 1 ], [ .66, - 1 ], [ 1, - .48 ], [ 1, .42 ]];
		loft( target, color, sections.map( ( [ z, y, width, height ] ) =>
			bevel.map( ( [ u, v ] ) => [ x + width * u, y + height * v, z ] ) ) );

	}

	// Revolve a section about a local axis. Each station specifies radius,
	// axial position and, for the rotor, the sweep angle of the blade.
	function turn( target, color, map, profile, count = 24, coverage = 1 ) {

		const step = Math.PI * 2 / count;
		for ( let i = 0; i < count; i ++ ) {

			const start = i * step, end = start + step * coverage;
			let previousA, previousB;
			for ( const [ r, d, sweep = 0 ] of profile ) {

				const a = map( Math.cos( start + sweep ) * r, Math.sin( start + sweep ) * r, d );
				const b = map( Math.cos( end + sweep ) * r, Math.sin( end + sweep ) * r, d );
				if ( previousA ) target.face( color, previousA, previousB, b, a );
				previousA = a;
				previousB = b;

			}

		}

	}

	// Both turbines share their geometry. The blades sweep across the outer
	// annulus of the light source without obscuring its white-hot centre.
	const turbine = ( u, v, d ) => [ u, v, d ];
	turn( blades, steel, turbine, [[ .554, 1.12 ], [ .465, 1.134, .09 ], [ .345, 1.147, .255 ]], 12, .48 );
	turn( blades, carbon, turbine, [[ .359, 1.145 ], [ .323, 1.161 ], [ .288, 1.145 ]] );
	turn( blades, orange, turbine, [[ .55, 1.126 ], [ .507, 1.137, .045 ]], 12, .38 );

	function plate( target, color, path, thickness ) {

		const [ a, b, c ] = path.map( p => new THREE.Vector3( ...p ) );
		const half = new THREE.Vector3( ...thickness ).multiplyScalar( 0.5 );
		if ( b.sub( a ).cross( c.sub( a ) ).dot( half ) < 0 ) path.reverse();
		loft( target, color, [ - 1, 1 ].map( d => path.map( p =>
			new THREE.Vector3( ...p ).addScaledVector( half, d ).toArray() ) ) );

	}

	function box( target, color, x, y, z, w, h, l ) {

		const corners = [[ 1, 1 ], [ - 1, 1 ], [ - 1, - 1 ], [ 1, - 1 ]];
		loft( target, color, [ z - l / 2, z + l / 2 ].map( depth =>
			corners.map( ( [ u, v ] ) => [ x + u * w / 2, y + v * h / 2, depth ] ) ) );

	}

	// Faceted keel, glazed flight deck and transverse canopy seals.
	body( hull, dark, 0, [
		[ - 7, 1.51, .22, .14 ], [ - 4.8, 1.51, .94, .45 ], [ - 1.4, 1.52, 1.32, .78 ],
		[ 2.8, 1.53, 1.46, .84 ], [ 5.42, 1.56, .94, .5 ]
	] );
	body( hull, white, 0, [[ - 6.94, 1.59, .25, .12 ], [ - 5.05, 1.74, .87, .32 ], [ - 4.3, 1.77, .96, .34 ]] );
	body( hull, teal, 0, [[ - 6.64, 1.68, .077, .067 ], [ - 4.74, 2, .18, .1 ]] );
	// Open sections join the windscreen to the aft bulkhead. An arch is
	// made from narrow perimeter members, never a solid transverse cap.
	const windows = [
		[ - 4.7, 0.665, 2.075, 2.13 ], [ - 3.89, 0.775, 2.105, 2.642 ],
		[ - 3.22, 0.83, 2.155, 2.945 ], [ - 1.96, 0.87, 2.218, 3.045 ],
		[ - 1.17, 0.936, 2.27, 2.884 ]
	].map( ( [ z, w, y, top ] ) => {

		const hip = y + ( top - y ) * 0.58;
		return [[ w, y, z ], [ 0.93 * w, hip, z ], [ 0.64 * w, top, z ],
			[ - 0.64 * w, top, z ], [ - 0.93 * w, hip, z ], [ - w, y, z ]];

	} );

	function spar( finish, tint, a, b, width ) {

		const direction = new THREE.Vector3().subVectors( new THREE.Vector3( ...b ), new THREE.Vector3( ...a ) ).normalize();
		const axis = new THREE.Vector3( 0, 1, 0 );
		if ( Math.abs( direction.y ) > 0.9 ) axis.set( 1, 0, 0 );
		const u = axis.cross( direction ).normalize();
		const v = new THREE.Vector3().crossVectors( direction, u );
		loft( finish, tint, [ a, b ].map( point => Array.from( { length: 8 }, ( _, i ) => {

			const angle = i * Math.PI / 4;
			return new THREE.Vector3( ...point ).addScaledVector( u, width * Math.cos( angle ) )
				.addScaledVector( v, width * Math.sin( angle ) ).toArray();

		} ) ) );

	}

	for ( let j = 0; j < windows.length; j ++ ) {

		const section = windows[ j ];
		for ( let i = 0; i < section.length; i ++ ) {

			const a = section[ i ], b = section[ i + 1 ];
			if ( b && j !== 1 ) spar( hull, j === 2 ? carbon : pearl, a, b, j === 2 ? 0.023 : 0.041 );
			if ( ! j ) continue;
			const prev = windows[ j - 1 ];
			if ( b ) glass.face( i === 2 ? 0x397e9b : 0x2b6989, prev[ i ], prev[ i + 1 ], b, a );
			const sill = i === 0 || i === 5;
			spar( hull, sill ? pearl : carbon, prev[ i ], a, sill ? 0.041 : 0.014 );

		}

	}

	// Raised command dais, two aft workstations, lit steps and wiring
	// trunks. The three chairs and switch banks sit on top of these levels.
	body( hull, carbon, 0, [[ - 4.5, 2.08, 0.536, 0.052 ], [ - 4, 2.19, 0.662, 0.149 ],
		[ - 3.18, 2.243, 0.754, 0.179 ], [ - 1.17, 2.352, 0.858, 0.141 ]] );
	box( hull, dark, 0, 2.355, - 3.687, 0.451, 0.166, 0.55 );
	box( hull, dark, 0, 2.455, - 2.69, 1.104, 0.201, 0.814 );
	for ( let i = 0; i < 5; i ++ ) {

		const y = 2.463 + i * 0.019;
		const z = - 3.343 + i * 0.055;
		box( hull, steel, 0, y - 0.026, z, 0.233, 0.051, 0.055 );
		box( lights, ice, 0, y, z - 0.021, 0.162, 0.004, 0.006 );

	}

	for ( const s of [ - 1, 1 ] ) {

		body( hull, steel, s * 0.505, [[ - 4.26, 2.208, 0.051, 0.031 ],
			[ - 3.55, 2.353, 0.128, 0.102 ], [ - 3.126, 2.4, 0.132, 0.115 ]] );
		for ( let i = 0; i < 7; i ++ ) {

			const y = 2.366 + i * 0.021;
			const z = - 3.81 + i * 0.094;
			box( hull, carbon, s * 0.506, y, z, 0.172, 0.069, 0.078 );
			box( lights, i % 3 ? ice : amber, s * 0.506, y + 0.035, z, 0.121, 0.004, 0.008 );

		}

		box( hull, dark, s * 0.622, 2.44, - 1.872, 0.207, 0.664, 1.37 );
		box( lights, ice, s * 0.622, 2.774, - 1.874, 0.016, 0.009, 1.227 );
		for ( let j = 0; j < 4; j ++ ) {

			const z = - 1.34 - j * 0.275;
			box( hull, steel, s * 0.61, 2.771, z, 0.153, 0.028, 0.121 );
			box( lights, amber, s * 0.612, 2.789, z, 0.075, 0.008, 0.014 );

		}

		// Twin cheek fairings with recessed landing lights and vent louvres.
		body( hull, steel, s * 0.394, [[ - 6.35, 1.562, 0.063, 0.096 ],
			[ - 5.44, 1.673, 0.158, 0.191 ], [ - 4.74, 1.774, 0.19, 0.194 ]] );
		box( hull, carbon, s * 0.399, 1.571, - 6.36, 0.118, 0.102, 0.038 );
		box( lights, ice, s * 0.399, 1.58, - 6.383, 0.093, 0.034, 0.009 );
		for ( let j = 0; j < 5; j ++ ) {

			const z = - 5.64 + 0.127 * j;
			const y = 1.959 + j * 0.024;
			box( hull, carbon, s * 0.354, y, z, 0.225, 0.041, 0.074 );
			box( hull, steel, s * 0.354, y + 0.024, z, 0.19, 0.015, 0.033 );

		}

	}

	body( hull, white, 0, [[ - 1.18, 2.17, 1, .72 ], [ .46, 2.1, 1.32, .59 ], [ 3.3, 1.98, 1.44, .55 ], [ 4.95, 1.8, .97, .38 ]] );
	body( hull, dark, 0, [[ - .93, 2.79, .28, .12 ], [ 3.68, 2.49, .51, .18 ]] );
	body( hull, teal, 0, [[ - .72, 2.86, .19, .07 ], [ 1.24, 2.74, .28, .076 ]] );
	for ( let j = 0; j < 8; j ++ ) box( hull, steel, 0, 2.79 - j * .013, 1.49 + j * .24, .61, .08, .12 );

	// Flight deck leads through a pressure door in the aft bulkhead.
	box( hull, dark, 0, 2.516, - 1.719, 1.061, 0.08, 1.147 );
	for ( const offset of [ 0, - 0.29, 0.29 ] ) {

		const z = offset ? - 2.84 : - 3.85;
		const y = offset ? 2.556 : 2.438;
		body( hull, steel, offset, [[ z - 0.069, y + 0.036, 0.122, 0.038 ],
			[ z, y + 0.043, 0.176, 0.048 ], [ z + 0.041, y + 0.041, 0.181, 0.043 ]] );
		body( hull, carbon, offset, [[ z - 0.059, y + 0.066, 0.128, 0.015 ],
			[ z + 0.031, y + 0.079, 0.171, 0.014 ]] );
		box( lights, ice, offset, y + 0.072, z - 0.061, 0.216, 0.006, 0.006 );
		for ( const s of [ - 1, 1 ] ) {

			for ( let i = 0; i < 3; i ++ ) {

				box( lights, i === 2 ? amber : ice, offset + s * ( 0.047 + i * 0.028 ), y + 0.084, z - 0.044, 0.021, 0.003, 0.013 );

			}

		}

	}

	body( hull, carbon, 0, [[ - 1.315, 2.674, 0.218, 0.203 ], [ - 1.16, 2.666, 0.241, 0.215 ]] );
	box( lights, ice, 0, 2.814, - 1.321, 0.241, 0.009, 0.008 );
	for ( const s of [ - 1, 1 ] ) {

		body( hull, steel, 0.057 * s, [[ - 1.337, 2.636, 0.055, 0.129 ], [ - 1.314, 2.636, 0.055, 0.129 ]] );
		box( hull, carbon, s * 0.057, 2.688, - 1.339, 0.069, 0.071, 0.009 );
		box( lights, amber, s * 0.157, 2.639, - 1.322, 0.014, 0.045, 0.012 );
		box( hull, dark, s * 0.369, 2.708, - 1.241, 0.267, 0.376, 0.144 );
		for ( let i = 0; i < 3; i ++ ) {

			const y = 2.598 + i * 0.092;
			box( hull, carbon, s * 0.368, y, - 1.32, 0.222, 0.086, 0.024 );
			box( lights, i ? 0x16667b : amber, s * 0.353, y + 0.017, - 1.334, 0.123, 0.008, 0.005 );

		}

		// Low rails flanking the steps, equipment bays and navigation screens.
		for ( const z of [ - 3.452, - 3.658 ] ) box( hull, pearl, s * 0.192, 2.486, z, 0.008, 0.099, 0.008 );
		box( hull, steel, s * 0.192, 2.535, - 3.555, 0.011, 0.011, 0.221 );
		box( lights, ice, s * 0.212, 2.439, - 3.674, 0.005, 0.003, 0.479 );
		box( lights, ice, s * 0.521, 2.557, - 2.742, 0.005, 0.003, 0.67 );
		for ( let k = 0; k < 3; k ++ ) {

			const x = s * ( k === 0 ? 0.131 : 0.29 + ( k === 1 ? - 0.131 : 0.131 ) );
			const y = k === 0 ? 2.537 : 2.655;
			const z = k === 0 ? - 3.822 : - 2.812;
			box( hull, steel, x, y - 0.044, z, 0.05, 0.081, 0.01 );
			box( hull, steel, x, y, z - 0.008, 0.079, 0.053, 0.008 );
			box( lights, 0x229caf, x, y - 0.008, z - 0.014, 0.052, 0.007, 0.004 );
			box( hull, carbon, x, y, z, 0.102, 0.075, 0.012 );
			box( lights, 0x146883, x, y, z + 0.007, 0.086, 0.056, 0.002 );
			for ( let j = 0; j < 4; j ++ ) {

				box( lights, j === 3 ? amber : ice, x, y + ( j - 1.5 ) * 0.011, z + 0.01, 0.032 + j * 0.008, 0.003, 0.002 );

			}

		}

		for ( let j = 0; j < 5; j ++ ) {

			const z = - 3.021 + j * 0.149;
			box( hull, steel, s * 0.55, 2.491, z, 0.026, 0.091, 0.125 );
			box( lights, j === 1 ? amber : ice, s * 0.565, 2.517, z, 0.003, 0.006, 0.085 );

		}

	}

	// Rear service airlock.
	body( hull, steel, 0, [[ 5.37, 1.56, .7, .47 ], [ 5.53, 1.56, .62, .42 ]] );
	box( hull, dark, 0, 1.56, 5.54, .89, .65, .04 );
	box( lights, amber, 0, 1.81, 5.57, .49, .045, .025 );
	for ( let i = 0; i < 3; i ++ ) box( hull, steel, 0, 1.35 + i * .1, 5.57, .72, .034, .025 );

	for ( const side of [ - 1, 1 ] ) {

		const panel = ( color, points, y, thickness ) => plate( hull, color,
			points.map( ( [ x, z ] ) => [ side * x, y + .045 * x, z ] ), [ 0, thickness, 0 ] );
		// The dark structural spar shows through gaps between the top skins.
		panel( dark, [[ .75, - 4 ], [ 5.52, 3 ], [ 5.46, 4.92 ], [ 1, 4.48 ]], 1.5, .25 );
		panel( pearl, [[ .91, - 3.53 ], [ 2.65, - .97 ], [ 2.48, 3.77 ], [ .97, 3.75 ]], 1.65, .085 );
		panel( white, [[ 2.58, - 1.17 ], [ 4.75, 2.04 ], [ 4.75, 4.33 ], [ 2.58, 4.04 ]], 1.63, .09 );
		panel( teal, [[ 4.79, 2.13 ], [ 5.3, 2.86 ], [ 5.29, 4.44 ], [ 4.79, 4.36 ]], 1.63, .088 );
		panel( orange, [[ 4.46, 1.66 ], [ 4.66, 1.96 ], [ 4.66, 4.32 ], [ 4.46, 4.29 ]], 1.687, .024 );
		panel( steel, [[ 3.05, 4.15 ], [ 4.61, 4.37 ], [ 4.61, 4.76 ], [ 3.05, 4.6 ]], 1.62, .07 );
		panel( pearl, [[ 3.16, .23 ], [ 4.21, 1.78 ], [ 4.21, 2.17 ], [ 3.16, 1.07 ]], 1.69, .025 );
		for ( let i = 0; i < 4; i ++ ) box( hull, dark, 3.77 * side, 1.87, 3.15 + i * .17, .82, .051, .083 );
		body( hull, steel, 5.42 * side, [[ 2.98, 1.74, .05, .06 ], [ 4.14, 1.88, .11, .24 ], [ 5.15, 2, .065, .13 ]] );
		box( lights, side > 0 ? ice : amber, 5.42 * side, 2.01, 5.16, .13, .13, .06 );

		// Side rails, cabin windows and access panel seams.
		body( hull, pearl, side * .88, [[ - 4.84, 1.64, .09, .21 ], [ - 1.2, 1.74, .49, .51 ], [ 1, 1.71, .56, .58 ]] );
		body( hull, white, side * .98, [[ - 4.48, 1.88, .08, .075 ], [ - 1.32, 2, .34, .22 ], [ .18, 2.17, .39, .23 ]] );
		box( lights, ice, 1.31 * side, 1.92, - 1.08, .079, .058, 1.04 );
		box( hull, carbon, 1.35 * side, 1.93, 1.62, .25, .5, 3.13 );
		for ( let i = 0; i < 5; i ++ ) box( lights, amber, 1.48 * side, 2.05, .4 + i * .55, .025, .17, .31 );

		// Twin engine pods with canted tail fins and recessed, luminous throats.
		const x = side * spacing;
		body( hull, dark, x, [[ - 1.66, 1.51, .19, .27 ], [ .31, 1.55, .72, .7 ], [ 4.61, 1.57, .79, .79 ], [ 5.08, 1.57, .65, .6 ]] );
		// Forward-facing retro-thruster shroud and glowing core on each pod bow and wingtip pylon.
		const retroAxis = ( u, v, d ) => [ x + u, 1.51 + v, - 1.68 - d ];
		turn( hull, carbon, retroAxis, [[ .28, - .04 ], [ .26, .2 ], [ .21, .26 ], [ .16, .24 ], [ .15, .04 ]], 16 );
		turn( hull, steel, retroAxis, [[ .29, .02 ], [ .275, .18 ], [ .235, .24 ]], 12, .85 );
		turn( hull, orange, retroAxis, [[ .285, .12 ], [ .28, .17 ]], 12, .85 );
		turn( retro, 0x55dfff, retroAxis, [[ .155, .2 ], [ .13, .1 ], [ .01, .1 ]], 16 );
		turn( retro, 0xd1fcff, retroAxis, [[ .11, .14 ], [ .01, .14 ]], 16 );
		const tipRetro = ( u, v, d ) => [ side * 5.35 + u, 1.74 + v, 2.98 - d ];
		turn( hull, carbon, tipRetro, [[ .17, - .04 ], [ .16, .14 ], [ .13, .18 ], [ .1, .16 ], [ .09, .02 ]], 12 );
		turn( hull, orange, tipRetro, [[ .175, .08 ], [ .17, .12 ]], 12, .85 );
		turn( retro, 0x55dfff, tipRetro, [[ .1, .14 ], [ .08, .06 ], [ .01, .06 ]], 12 );
		turn( retro, 0xd1fcff, tipRetro, [[ .065, .09 ], [ .01, .09 ]], 12 );
		body( hull, white, x, [[ - 1.5, 1.61, .26, .22 ], [ .53, 1.9, .77, .59 ], [ 1.4, 1.92, .77, .59 ]] );
		body( hull, teal, x, [[ 1.42, 1.91, .77, .59 ], [ 1.92, 1.91, .78, .61 ]] );
		body( hull, orange, x, [[ 1.96, 1.97, .75, .55 ], [ 2.08, 1.97, .75, .55 ]] );
		body( hull, pearl, x, [[ 2.13, 1.92, .79, .59 ], [ 4.84, 1.86, .81, .53 ], [ 5.14, 1.82, .67, .46 ]] );
		const fin = ( tint, path, w ) => plate( hull, tint, path.map( ( [ y, z ] ) =>
			[ side * ( 2.57 + .47 * ( y - 2 ) ), y, z ] ), [ w, 0, 0 ] );
		fin( white, [[ 2.26, 2.13 ], [ 3.81, 5.06 ], [ 3.81, 5.83 ], [ 2.26, 5.22 ]], .12 );
		fin( teal, [[ 2.46, 2.89 ], [ 3.57, 5.03 ], [ 3.57, 5.68 ], [ 2.46, 5.16 ]], .14 );
		fin( orange, [[ 3.59, 4.68 ], [ 3.74, 4.98 ], [ 3.74, 5.76 ], [ 3.59, 5.7 ]], .15 );
		for ( let i = 0; i < 3; i ++ ) fin( white, [[ 2.71, 4.02 + i * .24 ], [ 3, 4.27 + i * .24 ], [ 3, 4.39 + i * .24 ], [ 2.71, 4.14 + i * .24 ]], .16 );
		box( lights, ice, side * 3.42, 3.81, 5.56, .111, .048, .27 );
		for ( let i = 0; i < 5; i ++ ) box( hull, dark, x - .21 * side, 2.54 - i * .014, .78 + i * .23, .39, .06, .11 );

		// Recessed lift fans under the forward pods. The exhaust system adds
		// the gas inside the clear aperture, at the same plane as the lip.
		const lift = ( u, v, d ) => [ x + u, .7 - d, .16 + v ];
		turn( hull, dark, lift, [[ .63, - .42 ], [ .62, - .14 ], [ .54, 0 ], [ .39, 0 ], [ .39, - .24 ]] );
		turn( hull, steel, lift, [[ .63, - .18 ], [ .552, - .013 ], [ .51, .012 ], [ .455, .012 ]], 12, .86 );
		turn( lights, ice, lift, [[ .438, .004 ], [ .41, .004 ]] );

		// A fork on either side of the spherical joint leaves the outlet
		// free to swing down. Its pivot bearings remain fixed to the ship.
		for ( const branch of [ - 1, 1 ] ) {

			const rail = x + branch * .85;
			body( hull, steel, rail, [[ 3.86, 1.65, .055, .24 ], [ 4.86, 1.6, .18, .59 ], [ 5.84, 1.57, .12, .4 ], [ 6.19, 1.57, .09, .19 ]] );
			body( hull, pearl, rail, [[ 4.14, 1.92, .062, .09 ], [ 4.89, 1.98, .187, .22 ], [ 5.67, 1.81, .12, .18 ]] );
			const bearing = ( u, v, d ) => [ x + branch * d, pivotY + u, pivotZ + branch * v ];
			turn( hull, carbon, bearing, [[ .1, .58 ], [ .27, .69 ], [ .33, .99 ], [ .28, 1.02 ], [ .02, 1.02 ]] );
			turn( hull, orange, bearing, [[ .267, 1.028 ], [ .196, 1.028 ]], 8, .86 );
			turn( hull, steel, bearing, [[ .15, 1.025 ], [ .12, 1.07 ], [ .01, 1.07 ]], 8 );

		}

		// The nozzles and drive share one pivot across the two pods. The
		// stacks are hollow so the collars reveal the light of the inner bell.
		const axis = ( u, v, d ) => [ x + u, v, d ];
		turn( rotator, dark, axis, [[ .015, - .74 ], [ .4, - .63 ], [ .61, - .41 ], [ .705, - .12 ], [ .71, .42 ], [ .64, .92 ]] );
		turn( rotator, steel, axis, [[ .65, - .4 ], [ .735, - .12 ], [ .725, .32 ]], 16, .89 );
		turn( rotator, orange, axis, [[ .737, .23 ], [ .737, .32 ]] );
		turn( rotator, carbon, axis, [[ .705, .35 ], [ .809, .44 ], [ .78, .62 ], [ .67, .68 ], [ .73, 1.14 ], [ .595, 1.14 ], [ .5, .82 ]] );
		turn( rotator, steel, axis, [[ .804, .41 ], [ .846, .46 ], [ .82, .585 ], [ .74, .63 ]], 16, .79 );
		turn( rotator, pearl, axis, [[ .698, .71 ], [ .765, .89 ], [ .75, 1.14 ], [ .697, 1.18 ], [ .637, 1.18 ], [ .604, 1.126 ]], 16, .9 );
		turn( rotator, teal, axis, [[ .768, .925 ], [ .769, .994 ]], 16, .9 );
		turn( drive, ice, axis, [[ .72, .643 ], [ .701, .688 ]] );
		turn( drive, 0x416dff, axis, [[ .589, 1.13 ], [ .514, .93 ], [ .01, .93 ]] );
		turn( drive, 0x55dfff, axis, [[ .56, 1.05 ], [ .5, 1.069 ], [ .3, 1.069 ]] );
		turn( drive, 0xd1fcff, axis, [[ .304, 1.075 ], [ .24, 1.106 ], [ .012, 1.106 ]] );
		turn( drive, 0x87faff, axis, [[ .616, 1.155 ], [ .59, 1.155 ]], 8, .84 );

		// Angled trailing-edge flaps and illuminated wing fences break up
		// the outline against the sky from the chase camera.
		body( hull, dark, side * 5.23, [[ 3.1, 1.72, .12, .09 ], [ 4.75, 1.57, .19, .32 ], [ 5.9, 1.23, .089, .16 ]] );
		body( hull, teal, side * 5.23, [[ 4.53, 1.69, .205, .195 ], [ 5.78, 1.3, .11, .13 ]] );
		body( hull, white, side * 5.23, [[ 5.37, 1.36, .15, .24 ], [ 5.64, 1.32, .134, .207 ]] );
		box( lights, side > 0 ? ice : amber, side * 5.23, 1.245, 5.91, .125, .126, .055 );
		for ( let i = 0; i < 3; i ++ ) {

			const p = 3.61 + i * .487;
			body( hull, steel, side * p, [[ 4.27, 1.72, .19, .12 ], [ 4.8, 1.71, .235, .128 ], [ 5.49 - i * .12, 1.56, .201, .045 ]] );
			box( lights, ice, side * p, 1.565, 5.5 - i * .12, .286, .036, .02 );

		}

	}

	// Paint the registration on the wing skins. The strokes use the same
	// finish and texture projection as the surrounding ceramic.
	function mark( color, surface, points ) {

		const vertices = points.map( ( [ x, z ] ) => [ x, surface( x, z ), z ] );
		const [ a, b, c ] = points;
		if ( ( b[ 0 ] - a[ 0 ] ) * ( c[ 1 ] - a[ 1 ] ) > ( c[ 0 ] - a[ 0 ] ) * ( b[ 1 ] - a[ 1 ] ) ) vertices.reverse();
		hull.face( color, ...vertices );

	}

	const wing = x => 1.701 + .045 * Math.abs( x );
	const glyphs = {
		A: [[ 0, 6, 1.7, 0, 2.3, 0, 4, 6 ], [ .8, 3.8, 3.2, 3.8 ]],
		S: [[ 4, 0, 0, 0, 0, 3, 4, 3, 4, 6, 0, 6 ]],
		T: [[ 0, 0, 4, 0 ], [ 2, 0, 2, 6 ]],
		E: [[ 4, 0, 0, 0, 0, 6, 4, 6 ], [ 0, 3, 3.4, 3 ]],
		R: [[ 0, 6, 0, 0, 4, 0, 4, 3, 0, 3 ], [ 1.7, 3, 4, 6 ]],
		I: [[ 2, 0, 2, 6 ]],
		0: [[ 1, 0, 3, 0, 4, 1, 4, 5, 3, 6, 1, 6, 0, 5, 0, 1, 1, 0 ]],
		7: [[ 0, 0, 4, 0, 1, 6 ]]
	};
	function stencil( text, x, z, unit ) {

		for ( const letter of text ) {

			for ( const path of glyphs[ letter ] ) {

				for ( let i = 2; i < path.length; i += 2 ) {

					const ax = x + unit * path[ i - 2 ], az = z + unit * path[ i - 1 ];
					const bx = x + unit * path[ i ], bz = z + unit * path[ i + 1 ];
					const angle = Math.atan2( bz - az, bx - ax );
					const dx = unit * .46 * Math.sin( angle ), dz = unit * .46 * Math.cos( angle );
					mark( carbon, wing, [[ ax + dx, az - dz ], [ bx + dx, bz - dz ], [ bx - dx, bz + dz ], [ ax - dx, az + dz ]] );

				}

			}

			x += unit * 6;

		}

	}

	stencil( 'ASTERIA', - 4.38, 2.65, .028 );
	stencil( '07', 3.54, 2.39, .082 );
	mark( teal, wing, [[ - 4.39, 2.45 ], [ - 3.48, 2.45 ], [ - 3.58, 2.55 ], [ - 4.39, 2.55 ]] );
	mark( orange, wing, [[ - 3.42, 2.45 ], [ - 3.24, 2.45 ], [ - 3.34, 2.55 ], [ - 3.52, 2.55 ]] );

	// Split chevron insignia on the inclined aft service cover.
	const cover = ( x, z ) => 2.538 - .35 * ( z - 3.3 ) / 1.65;
	for ( const s of [ - 1, 1 ] ) {

		mark( teal, cover, [[ 0, 3.83 ], [ .56 * s, 4.73 ], [ .14 * s, 4.47 ]] );
		mark( orange, cover, [[ .16 * s, 4.55 ], [ .48 * s, 4.75 ], [ .17 * s, 4.71 ]] );
		for ( let i = 0; i < 4; i ++ ) {

			const y = 1.29 + .145 * i;
			const tape = [[ .46 * s, y, 5.537 ], [ .53 * s, y + .045, 5.537 ],
				[ .53 * s, y + .112, 5.537 ], [ .46 * s, y + .067, 5.537 ]];
			if ( s < 0 ) tape.reverse();
			hull.face( orange, ...tape );

		}

	}

	for ( const [ x, z ] of [[ 0, - 3.8 ], [ - 2.39, 3.14 ], [ 2.39, 3.14 ]] ) {

		box( gear, dark, x, .08, z, .7, .16, .99 );
		box( gear, pearl, x, .19, z, .53, .11, .79 );
		box( gear, steel, x, .66, z, .18, .86, .18 );
		box( gear, carbon, x, .94, z, .29, .63, .29 );
		box( gear, orange, x, .65, z, .32, .105, .32 );
		for ( const d of [ - 1, 1 ] ) plate( gear, steel, [
			[ x, .18, z + d * .31 ], [ x, .18, z + d * .47 ], [ x, .8, z + d * .14 ], [ x, .8, z ]
		], [ .1, 0, 0 ] );

	}

	for ( const { mesh, geometry, positions, colors } of batches ) {

		geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
		geometry.setAttribute( 'color', new THREE.Float32BufferAttribute( colors, 3 ) );
		geometry.computeVertexNormals();
		mesh.castShadow = mesh.receiveShadow = mesh === hull.mesh || mesh === gear.mesh || mesh === rotator.mesh;
		positions.length = colors.length = 0;

	}

	skin( hull.mesh.geometry, hull.mesh.material );
	lights.mesh.material.color.setScalar( 2.4 );
	retro.mesh.material.color.setScalar( 0.18 );

	// Volumetric glowing red-orange plasma sheath and burning embers peeling off
	// the nose, swept wing leading edges and wingtips during atmospheric descent.
	const plasmaGroup = new THREE.Group();
	plasmaGroup.name = 'Reentry plasma';
	plasmaGroup.visible = false;
	plasmaGroup.renderOrder = 9;
	group.add( plasmaGroup );

	const spine = [
		[ - 5.55, 1.48, 5.55, - 0.96, - 0.14, 0.25 ],
		[ - 5.68, 1.72, 3.05, - 0.94, 0.05, - 0.34 ],
		[ - 4.35, 1.68, 0.85, - 0.86, 0.04, - 0.51 ],
		[ - 2.65, 1.57, - 1.85, - 0.82, 0.02, - 0.57 ],
		[ - 1.12, 1.55, - 4.25, - 0.78, 0.01, - 0.62 ],
		[ - 0.48, 1.54, - 6.25, - 0.54, 0.0, - 0.84 ],
		[ 0, 1.53, - 7.38, 0, - 0.04, - 1 ],
		[ 0.48, 1.54, - 6.25, 0.54, 0.0, - 0.84 ],
		[ 1.12, 1.55, - 4.25, 0.78, 0.01, - 0.62 ],
		[ 2.65, 1.57, - 1.85, 0.82, 0.02, - 0.57 ],
		[ 4.35, 1.68, 0.85, 0.86, 0.04, - 0.51 ],
		[ 5.68, 1.72, 3.05, 0.94, 0.05, - 0.34 ],
		[ 5.55, 1.48, 5.55, 0.96, - 0.14, 0.25 ]
	];

	function buildReentrySheath() {

		const positions = [], uvs = [], indices = [];
		const rings = [
			[ 0.02, 0, 0, 0 ],
			[ 0.42, 0.2, 0.58, 0.28 ],
			[ 0.96, 0.46, 1.95, 0.65 ],
			[ 1.62, 0.78, 3.85, 1 ]
		];

		function addSkirt( liftSign ) {

			const base = positions.length / 3;
			const cols = spine.length;
			for ( let r = 0; r < rings.length; r ++ ) {

				const [ out, liftY, trailZ, u ] = rings[ r ];
				for ( let c = 0; c < cols; c ++ ) {

					const [ px, py, pz, ox, oy, oz ] = spine[ c ];
					const v = c / ( cols - 1 );
					const noseWeight = 1 - Math.abs( v * 2 - 1 );
					const flare = out * ( 0.72 + 0.58 * noseWeight );
					const aft = trailZ * ( 0.85 + 0.4 * noseWeight );
					const dy = liftSign * liftY * ( 0.85 + 0.35 * noseWeight );
					positions.push( px + ox * flare, py + oy * flare + dy, pz + oz * flare * 0.4 + aft );
					uvs.push( u, v );

				}

			}

			for ( let r = 0; r < rings.length - 1; r ++ ) {

				for ( let c = 0; c < cols - 1; c ++ ) {

					const a = base + r * cols + c;
					const b = a + 1;
					const d = a + cols;
					const e = d + 1;
					indices.push( a, b, e, a, e, d );

				}

			}

		}

		// Upper and lower burning plasma skirts flare off the swept edges.
		addSkirt( 1 );
		addSkirt( - 0.85 );

		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
		geometry.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
		geometry.setIndex( indices );
		geometry.computeVertexNormals();
		return geometry;

	}

	const sheathMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
	} );
	sheathMat.colorNode = Fn( () => {

		const st = uv();
		const u = st.x;
		const v = st.y;
		// Flowing turbulent plasma streaming backward from the leading edge (u=0 -> 1).
		const flow = u.mul( 11 ).sub( clockUniform.mul( 24 ) );
		const gust = sin( flow.add( v.mul( 27 ) ) ).mul( 0.5 ).add( 0.5 );
		const lick = cos( flow.mul( 1.73 ).sub( v.mul( 53 ) ).add( clockUniform.mul( 9 ) ) ).mul( 0.5 ).add( 0.5 );
		const wisps = gust.mul( 0.6 ).add( lick.mul( 0.4 ) );
		const reach = heatUniform.mul( 0.62 ).add( 0.38 );
		const entry = smoothstep( 0, 0.14, u );
		const tail = smoothstep( reach, 0.12, u.add( wisps.sub( 0.5 ).mul( 0.34 ) ) );
		const tips = smoothstep( 0, 0.08, v ).mul( smoothstep( 1, 0.92, v ) );
		const band = entry.mul( tail ).mul( tips );
		const red = vec3( 2.85, 0.09, 0.01 );
		const orangeHot = vec3( 3.6, 0.62, 0.07 );
		const whiteHot = vec3( 3.8, 1.55, 0.42 );
		const flame = mix( red, orangeHot, smoothstep( 0.62, 0.05, u ).mul( 0.68 ).add( wisps.mul( 0.32 ) ) );
		const hotCore = mix( flame, whiteHot, smoothstep( 0.3, 0.04, u ).mul( smoothstep( 0.48, 0.95, heatUniform ) ).mul( 0.5 ) );
		return hotCore.mul( band ).mul( heatUniform.pow( 1.1 ) ).mul( 1.28 );

	} )();
	const reentrySheath = new THREE.Mesh( buildReentrySheath(), sheathMat );
	reentrySheath.name = 'Reentry plasma sheath';
	reentrySheath.renderOrder = 9;
	plasmaGroup.add( reentrySheath );

	// Streaming glowing red-orange embers peeling off the burning edges.
	const emberGeo = new THREE.PlaneGeometry( 0.14, 1.35 );
	const emberMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
	} );
	emberMat.colorNode = Fn( () => {

		const st = uv();
		const radial = st.x.sub( 0.5 ).mul( 2 ).abs().oneMinus().clamp().pow( 2.2 );
		const lengthFade = smoothstep( 0, 0.25, st.y ).mul( smoothstep( 1, 0.15, st.y ) );
		const tint = mix( vec3( 2.4, 0.15, 0.015 ), vec3( 3.6, 1.15, 0.22 ), smoothstep( 0.3, 0.95, st.y ) );
		return tint.mul( radial ).mul( lengthFade ).mul( heatUniform );

	} )();
	const emberCount = 72;
	const reentryEmbers = new THREE.InstancedMesh( emberGeo, emberMat, emberCount );
	reentryEmbers.name = 'Reentry embers';
	reentryEmbers.frustumCulled = false;
	reentryEmbers.renderOrder = 9;
	reentryEmbers.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
	plasmaGroup.add( reentryEmbers );

	const emberMatrix = new THREE.Matrix4();
	const emberPos = new THREE.Vector3();
	const emberQuat = new THREE.Quaternion();
	const emberScale = new THREE.Vector3();
	const emberDir = new THREE.Vector3( 0, 0, 1 );
	const emberUp = new THREE.Vector3( 0, 1, 0 );

	function updateEmbers( time, level ) {

		emberDir.copy( flowUniform.value ).negate();
		if ( emberDir.lengthSq() < 1e-4 ) emberDir.set( 0, 0, 1 );
		else emberDir.normalize();
		emberQuat.setFromUnitVectors( emberUp, emberDir );

		for ( let i = 0; i < emberCount; i ++ ) {

			const age = THREE.MathUtils.euclideanModulo( time * ( 1.9 + ( i % 7 ) * 0.24 ) + i * 0.61803, 1 );
			const s = ( ( i * 0.371 + 0.05 ) % 1 ) * ( spine.length - 1 );
			const idx = Math.min( spine.length - 2, Math.floor( s ) );
			const f = s - idx;
			const a = spine[ idx ], b = spine[ idx + 1 ];
			const px = THREE.MathUtils.lerp( a[ 0 ], b[ 0 ], f );
			const py = THREE.MathUtils.lerp( a[ 1 ], b[ 1 ], f );
			const pz = THREE.MathUtils.lerp( a[ 2 ], b[ 2 ], f );
			const ox = THREE.MathUtils.lerp( a[ 3 ], b[ 3 ], f );
			const oy = THREE.MathUtils.lerp( a[ 4 ], b[ 4 ], f );
			const travel = ( 0.35 + age * ( 5.5 + 5.5 * level ) );
			const spread = ( 0.12 + 0.95 * age ) * ( 0.7 + 0.3 * Math.sin( i * 4.1 ) );
			const wobble = Math.sin( time * 17 + i * 2.3 ) * 0.22 * age;
			emberPos.set(
				px + ox * spread + wobble,
				py + oy * spread + Math.cos( time * 13 + i * 1.9 ) * 0.25 * age + 0.12 * age,
				pz
			).addScaledVector( emberDir, travel );
			const fade = Math.sin( age * Math.PI );
			const w = ( 0.65 + ( i % 5 ) * 0.18 ) * fade;
			const l = ( 0.55 + 1.45 * level ) * ( 0.6 + 0.6 * age ) * fade;
			emberScale.set( w, Math.max( 0.001, l ), 1 );
			emberMatrix.compose( emberPos, emberQuat, emberScale );
			reentryEmbers.setMatrixAt( i, emberMatrix );

		}

		reentryEmbers.instanceMatrix.needsUpdate = true;

	}

	const joint = new THREE.Group();
	joint.name = 'Asteria · Engine gimbal';
	joint.position.set( 0, pivotY, pivotZ );
	joint.add( rotator.mesh, drive.mesh, blades.mesh );
	group.add( joint );
	blades.mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
	const bearingMatrix = new THREE.Matrix4();
	const cool = new THREE.Color( 0xeaffff ), hot = new THREE.Color( 0xff7632 );
	let extension = 0, elapsed = 0, spin = 0, rpm = 0, tilt = 0;

	function update( dt, { time, thrust = 0, reverse = 0, heat = 0, flow = null, landed = false, gear: deployment = landed, hover = deployment } = {} ) {

		elapsed = time ?? elapsed + dt;
		const target = THREE.MathUtils.clamp( Number( deployment ), 0, 1 );
		extension = THREE.MathUtils.damp( extension, target, 7, dt );
		if ( Math.abs( extension - target ) < .001 ) extension = target;
		gear.mesh.visible = extension > .025;
		gear.mesh.scale.y = Math.max( extension, .001 );
		gear.mesh.position.y = 1.24 * ( 1 - extension );

		const power = THREE.MathUtils.clamp( thrust, 0, 1 );
		const retroPower = THREE.MathUtils.clamp( reverse, 0, 1 );
		const burn = THREE.MathUtils.clamp( heat, 0, 1 );
		heatUniform.value = burn;
		clockUniform.value = elapsed;
		if ( flow ) flowUniform.value.copy( flow );
		else flowUniform.value.set( 0, 0, - 1 );

		// A quarter-turn redirects +Z exhaust towards the ground. The
		// particle layer samples the damped angle after this step.
		const setpoint = THREE.MathUtils.clamp( Number( hover ), 0, 1 );
		tilt = THREE.MathUtils.damp( tilt, setpoint, 5, dt );
		if ( Math.abs( tilt - setpoint ) < .001 ) tilt = setpoint;
		joint.rotation.x = tilt * Math.PI / 2;

		// Keep the blade frequency below the aliasing limit at 30 fps.
		rpm = THREE.MathUtils.damp( rpm, landed ? 0 : 7 + 54 * Math.max( power, retroPower * 0.5 ), 3, dt );
		spin = ( spin + dt * rpm * Math.PI / 30 ) % ( 2 * Math.PI );
		for ( let i = 0; i < 2; i ++ ) {

			const side = i * 2 - 1;
			bearingMatrix.makeRotationZ( spin * side ).setPosition( side * spacing, 0, 0 );
			blades.mesh.setMatrixAt( i, bearingMatrix );

		}

		blades.mesh.instanceMatrix.needsUpdate = true;

		const pulse = 1 + .04 * Math.sin( 19 * elapsed ) + .025 * Math.sin( 31 * elapsed );
		const brightness = ( landed ? .42 : 1.57 + power * 3.6 ) * pulse;
		drive.mesh.material.color.copy( cool ).lerp( hot, burn ).multiplyScalar( brightness );

		const retroBrightness = ( landed ? 0.08 : 0.22 + retroPower * 4.4 ) * pulse;
		retro.mesh.material.color.copy( cool ).lerp( hot, burn ).multiplyScalar( retroBrightness );

		plasmaGroup.visible = ! landed && burn > 0.015;
		if ( plasmaGroup.visible ) {

			// Tilt the plasma sheath subtly away from the incoming airflow.
			const tiltX = THREE.MathUtils.clamp( - flowUniform.value.y * 0.22, - 0.25, 0.25 );
			const tiltY = THREE.MathUtils.clamp( flowUniform.value.x * 0.22, - 0.25, 0.25 );
			reentrySheath.rotation.set( tiltX, tiltY, 0 );
			updateEmbers( elapsed, burn );

		}

	}

	function dispose() {

		group.removeFromParent();
		blades.mesh.dispose();
		bridge.geometry.dispose();
		bridge.material.dispose();
		bridge.dispose();
		reentrySheath.geometry.dispose();
		sheathMat.dispose();
		emberGeo.dispose();
		emberMat.dispose();
		reentryEmbers.dispose();
		hull.mesh.material.map.dispose();
		hull.mesh.material.normalMap.dispose();
		hull.mesh.material.roughnessMap.dispose();
		for ( const { mesh, geometry } of batches ) {

			geometry.dispose();
			mesh.material.dispose();

		}

		group.clear();

	}

	update( 0 );
	return {
		group, update, dispose,
		get engineAngle() {

			return joint.rotation.x;

		}
	};

}
