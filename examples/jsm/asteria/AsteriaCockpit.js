import * as THREE from 'three/webgpu';
import { createProjection } from './AsteriaHologram.js';

// A rigid flight deck with a separate eye transform for looking around.
// Bake the cabin lights into the bevels so the instruments remain readable
// even on the night side, without adding lights to the planet scene.
export function createCockpit( camera ) {

	const eye = new THREE.Group(), cabin = new THREE.Group();
	eye.name = 'Asteria · Flight deck';
	eye.visible = false;
	camera.add( eye );
	eye.add( cabin );

	const trim = new THREE.MeshBasicMaterial( { vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false } );
	const frame = new THREE.Mesh( new THREE.BufferGeometry(), trim );
	const canvas = document.createElement( 'canvas' );
	canvas.width = 840;
	canvas.height = 210;
	const ctx = canvas.getContext( '2d' );
	const map = new THREE.CanvasTexture( canvas );
	map.colorSpace = THREE.SRGBColorSpace;
	map.generateMipmaps = false;
	map.minFilter = THREE.LinearFilter;
	const display = new THREE.Mesh( new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial( {
		map, color: new THREE.Color( 2.8, 2.8, 2.8 ), toneMapped: false, fog: false
	} ) );
	frame.name = 'Canopy, consoles and switchgear';
	display.name = 'Flight instruments';
	cabin.add( frame, display );

	const build = instrumentDeck( frame, display );
	let aspect = 0, refresh = 0, projection;

	const attitude = new THREE.Quaternion(), delta = new THREE.Quaternion();
	const previous = new THREE.Quaternion(), look = new THREE.Euler( 0, 0, 0, 'YXZ' );
	const vertical = new THREE.Vector3();
	const reduced = matchMedia( '(prefers-reduced-motion: reduce)' );

	function reading( value, rate ) {

		const n = Math.abs( value );
		if ( n >= 9.46073e15 ) {

			const ly = n / 9.46073e15;
			const unit = ly >= 1e9 ? 1e9 : ly >= 1e6 ? 1e6 : 1;
			return Number( ( ly / unit ).toPrecision( 3 ) ) + ( unit === 1e9 ? ' Gly' : unit === 1e6 ? ' Mly' : ' ly' ) + ( rate ? '/s' : '' );

		}

		if ( n >= 1e10 ) return Number( ( n / 149597870700 ).toPrecision( 3 ) ) + ( rate ? ' AU/s' : ' AU' );
		if ( n >= 1e6 ) return Math.round( n / 1000 ).toLocaleString( 'en' ) + ( rate ? ' km/s' : ' km' );
		const i = Math.min( 4, Math.max( 0, Math.floor( Math.log10( n || 1 ) / 3 ) ) );
		const size = Number( ( value / 1000 ** i ).toPrecision( 3 ) );
		return size + ' ' + [ 'm', 'km', 'Mm', 'Gm', 'Tm' ][ i ] + ( rate ? '/s' : '' );

	}

	const glass = ctx.createLinearGradient( 0, 0, 0, 210 );
	glass.addColorStop( 0, '#163447' );
	glass.addColorStop( 0.52, '#061520' );
	glass.addColorStop( 1, '#06101a' );

	function draw( speed, altitude, thrust, heat, nav, reverse = 0 ) {

		const aqua = '#8cfff0', gold = heat > 0.8 ? '#ff7957' : '#ffbf71', amber = '#ffb34a';
		const reversing = reverse > 0.05;
		ctx.fillStyle = glass;
		ctx.fillRect( 0, 0, 840, 210 );
		ctx.textAlign = 'center';
		for ( let side = - 1; side <= 1; side += 2 ) {

			const left = side < 0;
			const x = 420 + side * 259;
			ctx.font = '600 27px monospace';
			ctx.fillStyle = '#bfdfec';
			ctx.fillText( left ? 'VELOCITY' : nav ? nav.label : altitude < 0 ? 'DEPTH' : 'ALTITUDE', x, 39 );
			ctx.fillStyle = '#f3ffff';
			ctx.font = 'bold 49px monospace';
			ctx.fillText( reading( left ? speed : Math.abs( altitude ), left ), x, 98, 296 );
			ctx.fillStyle = left ? ( reversing ? amber : aqua ) : gold;
			ctx.font = '600 26px monospace';
			if ( ! left && nav ) {

				ctx.fillText( nav.title.toUpperCase(), x, 143, 285 );
				ctx.font = '600 30px monospace';
				ctx.fillStyle = aqua;
				ctx.fillText( nav.detail, x, 184, 285 );
				continue;

			}

			ctx.fillText( left ? ( reversing ? 'REVERSE' : 'THRUST' ) : 'HEAT', x, 147 );
			const level = left ? ( reversing ? reverse : thrust ) : heat;
			const barColor = left ? ( reversing ? amber : aqua ) : gold;
			for ( let k = 0; k < 22; k ++ ) {

				ctx.fillStyle = k < Math.round( 22 * level ) ? barColor : '#213444';
				ctx.fillRect( x - 141 + k * 13, 161, 10, 23 );

			}

		}

		// Local vertical in ship space gives roll and pitch, independent of head turn.
		if ( nav ) vertical.copy( nav.up );
		else vertical.set( 0, 1, 0 );
		vertical.applyQuaternion( delta.copy( attitude ).invert() );
		ctx.save();
		ctx.translate( 420, 105 );
		for ( let i = 0; i < 48; i ++ ) {

			ctx.fillStyle = i % 4 ? '#427481' : aqua;
			ctx.fillRect( - 1, - 96, 3, i % 4 ? 5 : 10 );
			ctx.rotate( Math.PI / 24 );

		}

		ctx.save();
		ctx.beginPath();
		ctx.arc( 0, 0, 79, 0, 2 * Math.PI );
		ctx.clip();
		ctx.rotate( Math.atan2( vertical.x, vertical.y ) );
		ctx.translate( 0, - 85 * Math.asin( THREE.MathUtils.clamp( vertical.z, - 1, 1 ) ) );
		ctx.fillStyle = '#126178';
		ctx.fillRect( - 80, - 230, 160, 230 );
		ctx.fillStyle = '#593626';
		ctx.fillRect( - 80, 0, 160, 230 );
		ctx.fillStyle = '#bdebf4';
		for ( let j = - 8; j <= 8; j ++ ) {

			const len = j === 0 ? 80 : j % 2 ? 13 : 24;
			ctx.fillRect( - len, j * 15 - 1, len * 2, 2 );

		}

		ctx.restore();
		ctx.strokeStyle = '#011427';
		ctx.lineWidth = 11;
		ctx.beginPath();
		ctx.moveTo( - 58, 0 );
		ctx.lineTo( - 17, 0 );
		ctx.lineTo( 0, 11 );
		ctx.lineTo( 17, 0 );
		ctx.lineTo( 58, 0 );
		ctx.stroke();
		ctx.strokeStyle = '#ffe082';
		ctx.lineWidth = 6;
		ctx.stroke();
		ctx.restore();
		map.needsUpdate = true;

	}

	function update( dt, { active, heat = 0, thrust = 0, reverse = 0, speed = 0, altitude = 0, lookYaw = 0, lookPitch = 0, nav = null } ) {

		if ( ! active ) {

			eye.visible = false;
			refresh = 0;
			return;

		}

		if ( camera.aspect !== aspect ) {

			aspect = camera.aspect;
			build( aspect );

		}

		eye.quaternion.setFromEuler( look.set( lookPitch, - lookYaw, 0 ) ).invert();
		attitude.multiplyQuaternions( camera.quaternion, eye.quaternion );
		const factor = Math.tan( camera.getEffectiveFOV() * Math.PI / 360 );
		cabin.scale.set( factor, factor, 1 );

		// Eye travel, in deck space. A turn shifts nearby controls more than
		// distant canopy members. Keep the exterior camera and flight path intact.
		if ( ! eye.visible || reduced.matches ) {

			cabin.position.set( 0, 0, 0 );

		} else {

			delta.copy( previous ).invert().multiply( attitude );
			const rate = Math.sign( delta.w ) / Math.max( dt, 0.001 );
			const lean = Math.sin( lookYaw ) * - 0.065 - 0.023 * Math.tanh( delta.y * rate );
			const rise = - 0.036 * Math.sin( lookPitch ) + 0.018 * Math.tanh( delta.x * rate );
			cabin.position.x = THREE.MathUtils.damp( cabin.position.x, lean * factor, 9, dt );
			cabin.position.y = THREE.MathUtils.damp( cabin.position.y, rise * factor, 9, dt );
			cabin.position.z = THREE.MathUtils.damp( cabin.position.z, - 0.019 * thrust + 0.016 * reverse, 7, dt );

		}

		previous.copy( attitude );
		eye.visible = true;
		refresh -= dt;
		if ( refresh <= 0 ) {

			draw( speed, altitude, thrust, heat, nav, reverse );
			refresh = 1 / 15;

		}

	}

	function dispose() {

		projection?.dispose();
		eye.removeFromParent();
		frame.geometry.dispose();
		trim.dispose();
		display.geometry.dispose();
		display.material.dispose();
		map.dispose();

	}

	return { update, dispose, get projection() {

		return projection ??= createProjection( cabin, camera );

	} };

}

// The in-cabin camera and external bridge share instrument panels, switchgear,
// seat and controls. Outside, the ship supplies the arches and transparent roof.
function instrumentDeck( frame, display ) {

	const black = 0x070b11, graphite = 0x1e2936, steel = 0x445568, satin = 0x8294a2;
	const teal = 0x215066, cyan = 0x83fff3, amber = 0xffaa53;

	return function build( width ) {

		const xyz = [], colors = [], indices = [];
		const col = new THREE.Color(), p = new THREE.Vector3();
		const origin = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), front = new THREE.Vector3();

		// Local mounting plane of each bank. Positive depth is towards the pilot.
		function mount( x, y, z, yaw, pitch, roll = 0 ) {

			origin.set( x, y, z );
			const rotation = new THREE.Euler( pitch, yaw, roll, 'YXZ' );
			right.set( 1, 0, 0 ).applyEuler( rotation );
			up.set( 0, 1, 0 ).applyEuler( rotation );
			front.set( 0, 0, 1 ).applyEuler( rotation );

		}

		function vertex( x, y, z, color, light = 1 ) {

			p.copy( origin ).addScaledVector( right, x ).addScaledVector( up, y ).addScaledVector( front, z );
			xyz.push( p.x, p.y, p.z );
			col.set( color ).multiplyScalar( light );
			colors.push( col.r, col.g, col.b );

		}

		function quad( a, b, c, d ) {

			indices.push( a, b, c, a, c, d );

		}

		// Machined plate with an extruded edge, chamfer and a recessed seam.
		function plate( x, y, z, w, h, depth, color, radius = 0.006, luminous = false ) {

			// At hull viewing distances individual switches and tick marks
			// occupy a fraction of a pixel. Keep their illuminated faces.
			if ( ! display && ( luminous || Math.min( w, h ) < 0.058 ) ) {

				const at = xyz.length / 3;
				vertex( x - w / 2, y - h / 2, z, color );
				vertex( x + w / 2, y - h / 2, z, color );
				vertex( x + w / 2, y + h / 2, z, color );
				vertex( x - w / 2, y + h / 2, z, color );
				quad( at, at + 1, at + 2, at + 3 );
				return;

			}

			const r = Math.min( radius, w / 2, h / 2 );
			const bevel = Math.min( r * 0.6, depth * 0.44 );
			const segments = r > 0.009 ? 5 : 2;
			const n = segments * 4;
			const start = xyz.length / 3;
			for ( let layer = 0; layer < 3; layer ++ ) {

				for ( let i = 0; i < n; i ++ ) {

					const corner = Math.floor( i / segments );
					const a = ( corner + i % segments / ( segments - 1 ) ) * Math.PI / 2;
					const u = Math.cos( a ), v = Math.sin( a );
					const size = layer === 2 ? r - bevel : r;
					const dx = ( corner === 0 || corner === 3 ? 1 : - 1 ) * ( w / 2 - r ) + u * size;
					const dy = ( corner < 2 ? 1 : - 1 ) * ( h / 2 - r ) + v * size;
					const lit = Math.max( 0, 0.85 * v - 0.45 * u );
					const light = layer === 0 ? 0.19 : layer === 1 ? 0.27 + lit * 2.4 : 0.82 + dy / h * 0.5;
					vertex( x + dx, y + dy, z - ( layer === 0 ? depth : layer === 1 ? bevel : 0 ), color, luminous ? 1 : light );
					const at = start + n * layer;
					const j = ( i + 1 ) % n;
					if ( layer ) quad( at + i - n, at + j - n, at + j, at + i );
					if ( layer === 2 && i > 1 ) indices.push( at, at + i - 1, at + i );

				}

			}

		}

		function strip( x, y, z, w, h, color ) {

			plate( x, y, z, w, h, 0.002, color, 0.001, true );

		}

		function dial( x, y, radius, color ) {

			const r = radius;
			plate( x, y, 0.009, 2.45 * r, 2.45 * r, 0.012, black, r * 1.3 );
			plate( x, y, 0.024, 2 * r, 2 * r, 0.017, satin, r );
			plate( x, y, 0.028, 1.66 * r, 1.66 * r, 0.009, graphite, r );
			for ( let i = - 8; i <= 8; i ++ ) {

				const a = i * 0.32;
				strip( x + 1.11 * r * Math.sin( a ), y + 1.11 * r * Math.cos( a ), 0.01, 0.002, 0.003, i < 3 ? color : steel );

			}

			strip( x, y + r * 0.47, 0.029, 0.003, r * 0.55, color );

		}

		// Tubular canopy members follow a full 3D path past both shoulders.
		function rail( path, r, color, luminous = false ) {

			const tangent = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
			const start = xyz.length / 3;
			for ( let i = 0; i < path.length; i ++ ) {

				const centre = path[ i ];
				tangent.subVectors( path[ Math.min( i + 1, path.length - 1 ) ], path[ Math.max( 0, i - 1 ) ] ).normalize();
				if ( i === 0 ) {

					a.set( 0, 1, 0 );
					if ( Math.abs( tangent.y ) > 0.95 ) a.set( 1, 0, 0 );

				}

				b.crossVectors( tangent, a ).normalize();
				a.crossVectors( b, tangent );
				for ( let k = 0; k < 12; k ++ ) {

					const u = Math.cos( k * Math.PI / 6 ), v = Math.sin( k * Math.PI / 6 );
					p.copy( centre ).addScaledVector( a, r * u ).addScaledVector( b, r * v );
					xyz.push( p.x, p.y, p.z );
					const key = Math.max( 0, u * a.y + v * b.y + 0.24 * ( u * a.z + v * b.z ) );
					col.set( color ).multiplyScalar( luminous ? 1 : 0.26 + key + 1.5 * key ** 8 );
					colors.push( col.r, col.g, col.b );
					const j = start + 12 * i;
					const next = ( k + 1 ) % 12;
					if ( i ) quad( j + k - 12, j + next - 12, j + next, j + k );

				}

			}

		}

		const w = Math.min( 0.43, width * 0.56 );
		const h = w / 4;
		const y = - 0.682 + h * 1.16;
		const pitch = - 0.28;
		const rim = w + 0.061;
		mount( 0, y, - 0.72, 0, pitch );
		if ( display ) {

			display.position.copy( origin ).addScaledVector( front, 0.002 );
			display.rotation.x = pitch;
			display.scale.set( 2 * w, 2 * h, 1 );

		} else {

			// A low-detail backlit repeater at exterior viewing distances.
			strip( 0, 0, 0.003, w * 2, h * 2, teal );
			for ( const s of [ - 1, 1 ] ) {

				for ( let i = 0; i < 3; i ++ ) strip( s * 0.263, i * 0.061 - 0.061, 0.005, 0.185 - 0.025 * i, 0.017, s < 0 ? cyan : amber );

			}

			dial( 0, 0, 0.082, cyan );

		}

		plate( 0, - 0.26, - 0.19, 2.34, 0.71, 0.28, graphite, 0.085 );
		plate( 0, - 0.11, - 0.035, rim * 2 + 0.052, 2 * h + 0.31, 0.27, steel, 0.055 );
		plate( 0, - 0.08, - 0.01, rim * 2 + 0.026, 2 * h + 0.222, 0.05, graphite, 0.028 );
		plate( 0, 0, 0.001, w * 2 + 0.017, 2 * h + 0.02, 0.024, black, 0.009 );
		plate( 0, h + 0.029, 0.024, 2 * rim + 0.018, 0.032, 0.128, black, 0.012 );
		strip( 0, h + 0.022, 0.025, w * 1.87, 0.002, teal );
		plate( 0, - h - 0.051, 0.01, 2 * w, 0.058, 0.03, black );
		for ( let i = - 4; i <= 4; i ++ ) {

			plate( i * w / 5, - h - 0.05, 0.021, w / 6, 0.036, 0.013, steel );
			strip( i * w / 5, - h - 0.043, 0.022, w / 14, 0.003, i === 1 ? amber : cyan );

		}

		for ( const s of [ - 1, 1 ] ) {

			mount( 0, y, - 0.72, 0, pitch );
			dial( s * ( w + 0.032 ), 0, 0.019, cyan );
			for ( let i = 0; i < 3; i ++ ) strip( s * ( w + 0.031 ), 0.033 + i * 0.006, - 0.007, 0.019, 0.003, i ? teal : amber );

			const v = ( x, y, z ) => new THREE.Vector3( x * s, y, z );
			if ( display ) {

				const post = THREE.MathUtils.clamp( 0.88 * width, 0.48, 1.51 );
				const arch = [
					v( post * 0.83, - 0.68, - 0.85 ), v( post, - 0.35, - 1.01 ), v( post * 1.11, 0.32, - 1.1 ),
					v( post * 0.95, 0.78, - 1.17 ), v( post * 0.64, 1.12, - 1.22 ), v( 0, 1.32, - 1.25 )
				];
				const offset = ( dx, dy, dz ) => arch.map( pt => pt.clone().add( v( dx, dy, dz ) ) );
				rail( arch, 0.065, graphite );
				rail( offset( - 0.045, - 0.038, - 0.021 ), 0.022, satin );
				rail( offset( 0, 0, 0.049 ), 0.034, steel );
				rail( offset( - 0.024, - 0.011, 0.071 ), 0.006, teal );
				rail( offset( - 0.024, - 0.011, 0.076 ), 0.002, cyan, true );
				const lintel = [ arch[ 3 ], v( 1.55, 0.93, - 0.67 ), v( 1.57, 1.02, 0.1 ), v( 1.36, 0.95, 0.82 ) ];
				rail( lintel, 0.066, steel );
				rail( lintel.map( pt => pt.clone().add( v( - 0.05, - 0.05, 0 ) ) ), 0.021, graphite );
				rail( [ v( 1.22, - 0.56, 0.42 ), v( 1.56, 0.1, 0.32 ), lintel[ 2 ] ], 0.085, graphite );
				rail( [ arch[ 1 ], v( 1.36, - 0.38, - 0.52 ), v( 1.38, - 0.36, 0.71 ) ], 0.081, graphite );
				rail( [ arch[ 1 ], v( 1.35, - 0.294, - 0.52 ), v( 1.37, - 0.27, 0.71 ) ], 0.018, satin );

			}

			// Inboard angled switch panel, then the horizontal side console.
			mount( s * ( rim + 0.275 ), - 0.52, - 0.707, - s * 0.39, - 0.51, s * 0.19 );
			plate( 0, - 0.17, - 0.024, 0.628, 0.681, 0.26, graphite, 0.061 );
			plate( 0, 0, - 0.004, 0.6, 0.285, 0.072, steel, 0.024 );
			plate( 0, 0, 0, 0.583, 0.265, 0.021, graphite, 0.019 );
			plate( 0, 0.096, 0.013, 0.602, 0.055, 0.07, black, 0.017 );
			for ( let i = - 4; i <= 4; i ++ ) {

				const x = i * 0.057;
				const color = i === s * 3 ? amber : cyan;
				strip( x, 0.098, 0.014, 0.042, 0.006, i % 3 ? teal : color );
				plate( x, 0.016, 0.006, 0.049, 0.087, 0.01, black );
				plate( x, 0.016, 0.023, 0.038, 0.068, 0.02, steel, 0.007 );
				plate( x, 0.013, 0.025, 0.031, 0.043, 0.006, graphite );
				strip( x, 0.008, 0.026, 0.019, 0.005, i % 3 ? color : teal );
				if ( i % 3 === 0 ) dial( x, - 0.078, 0.029, color );
				else for ( let j = 0; j < 5; j ++ ) strip( x, - 0.097 + j * 0.011, 0.003, 0.035, 0.006, j < 2 ? teal : black );

			}

			mount( 1.195 * s, - 0.876, 0, - s * Math.PI / 2, 0 );
			plate( 0, 0, 0, 1.91, 1.08, 0.27, graphite, 0.08 );
			mount( s * 1.016, - 0.59, - 0.025, - s * Math.PI / 2, - 1.08 );
			plate( 0, - 0.1, - 0.037, 1.46, 0.66, 0.24, black, 0.05 );
			for ( let bank = - 1; bank <= 1; bank ++ ) {

				const x = bank * 0.44;
				plate( x, 0, - 0.015, 0.42, 0.377, 0.08, steel, 0.027 );
				plate( x, 0, 0, 0.402, 0.35, 0.018, graphite, 0.017 );
				dial( x - 0.098, 0.02, 0.061, bank ? amber : cyan );
				for ( let i = 0; i < 4; i ++ ) {

					const dx = x + 0.025 + i * 0.043;
					plate( dx, 0.025, 0.005, 0.03, 0.23, 0.01, black );
					plate( dx, 0.055 * Math.cos( bank + i ), 0.029, 0.035, 0.053, 0.027, satin );
					strip( dx, - 0.13, 0.004, 0.024, 0.011, i === 2 ? amber : cyan );

				}

			}

			rail( [ v( 0.72, - 0.88, - 0.48 ), v( 0.72, - 0.67, - 0.38 ), v( 0.72, - 0.67, 0.15 ), v( 0.72, - 0.87, 0.24 ) ], 0.027, satin );

		}

		mount( 0, - 1.18, 0, 0, - Math.PI / 2 );
		plate( 0, 0, 0, 2.6, 2.25, 0.13, black, 0.045 );
		mount( 0, - 1.015, - 0.87, 0, 0 );
		plate( 0, 0, 0, 2.27, 0.55, 0.15, black, 0.025 );
		for ( const s of [ - 1, 1 ] ) {

			mount( s * 0.21, - 1.077, - 0.644, 0, - 0.72 );
			plate( 0, 0, 0, 0.287, 0.233, 0.084, steel, 0.031 );
			for ( let i = - 3; i <= 3; i ++ ) plate( 0, i * 0.029, 0.009, 0.241, 0.019, 0.012, graphite );
			mount( s * 0.807, - 0.981, 0, - s * Math.PI / 2, 0 );
			plate( 0, 0, 0, 1.79, 0.51, 0.23, graphite, 0.035 );
			strip( 0, 0.077, 0.002, 1.45, 0.006, teal );

		}

		// Upholstered bucket seat, side bolsters, harness and hand controls.
		mount( 0, - 0.28, 0.31, Math.PI, - 0.14 );
		plate( 0, 0, 0, 0.81, 1.08, 0.17, satin, 0.11 );
		for ( const s of [ - 1, 1 ] ) {

			plate( s * 0.349, - 0.14, 0.119, 0.122, 0.784, 0.135, 0xb46936, 0.054 );
			plate( s * 0.349, - 0.145, 0.161, 0.101, 0.643, 0.106, graphite, 0.041 );

		}

		plate( 0, 0.32, 0.067, 0.54, 0.35, 0.1, 0xb46936, 0.07 );
		plate( 0, 0.32, 0.081, 0.43, 0.245, 0.028, graphite, 0.04 );
		for ( let i = 0; i < 5; i ++ ) plate( 0, 0.064 - i * 0.123, 0.076, 0.58, 0.117, 0.095, graphite, 0.026 );
		mount( 0, - 0.74, - 0.09, 0, - Math.PI / 2 );
		plate( 0, 0, 0, 0.78, 0.73, 0.47, steel, 0.095 );
		plate( 0, 0, 0.067, 0.68, 0.68, 0.085, graphite, 0.085 );
		for ( const s of [ - 1, 1 ] ) {

			const x = s * 0.48;
			mount( x, - 0.49, - 0.08, 0, - Math.PI / 2 );
			plate( 0, 0, 0, 0.167, 0.67, 0.32, graphite, 0.037 );
			plate( 0, 0.199, 0.021, 0.145, 0.212, 0.035, steel, 0.028 );
			strip( 0, 0.116, 0.023, 0.096, 0.019, cyan );
			const v = ( y, z ) => new THREE.Vector3( x, y, z );
			rail( [ v( - 0.48, - 0.28 ), v( - 0.35, - 0.31 ), v( - 0.26, - 0.26 ) ], 0.042, black );
			mount( x, - 0.266, - 0.26, 0, - 0.6 );
			plate( 0, 0, 0, s < 0 ? 0.19 : 0.104, 0.089, 0.108, steel, 0.025 );
			strip( 0, 0, 0.004, 0.048, 0.023, s < 0 ? amber : cyan );
			rail( [ new THREE.Vector3( s * 0.25, - 0.102, 0.195 ),
				new THREE.Vector3( s * 0.177, - 0.524, 0.157 ), new THREE.Vector3( s * 0.118, - 0.667, - 0.12 ) ], 0.032, 0xdd7731 );

		}

		frame.geometry.dispose();
		frame.geometry = new THREE.BufferGeometry();
		frame.geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( xyz, 3 ) );
		frame.geometry.setAttribute( 'color', new THREE.Float32BufferAttribute( colors, 3 ) );
		frame.geometry.setIndex( indices );

	};

}

// Mount each station on the same stepped deck as the ship's exterior shell.
// The units below are the unscaled hull dimensions, ten metres per unit.
export function createBridge() {

	const material = new THREE.MeshBasicMaterial( { vertexColors: true, side: THREE.DoubleSide, toneMapped: false } );
	const seats = new THREE.InstancedMesh( new THREE.BufferGeometry(), material, 3 );
	seats.name = 'Bridge · pilot, navigation and engineering';
	instrumentDeck( seats, null )( 1.6 );
	const placement = new THREE.Matrix4();
	for ( let index = 0; index < 3; index ++ ) {

		const side = [ 0, - 1, 1 ][ index ];
		placement.makeScale( 0.11, 0.112, 0.117 );
		placement.setPosition( side * 0.29, side ? 2.688 : 2.57, side ? - 2.67 : - 3.68 );
		seats.setMatrixAt( index, placement );

	}

	return seats;

}
