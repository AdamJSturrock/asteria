import * as THREE from 'three/webgpu';

// Mount the projector on the coaming. Markers, paths and the selection
// ring share one deck transform, so all of them move with the pilot's head.
export function createProjection( cabin, camera ) {

	const base = new THREE.Group(), globe = new THREE.Group();
	base.name = 'Navigation projector';
	base.visible = false;
	cabin.add( base );
	base.add( globe );
	globe.position.set( 0, 0, - 0.73 );

	const aqua = 0x91fff3, gold = 0xffbf64;
	const matrix = new THREE.Matrix4(), tint = new THREE.Color(), point = new THREE.Vector3();
	const material = { fog: false, toneMapped: false };
	const glow = { ...material, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
	const lens = new THREE.Mesh( new THREE.TorusGeometry( 0.069, 0.003, 6, 48 ), new THREE.MeshBasicMaterial( { ...glow, color: aqua } ) );
	lens.position.set( 0, - 0.383, - 0.73 );
	lens.material.color.multiplyScalar( 4 );
	lens.rotation.x = Math.PI / 2;
	base.add( lens );

	const beam = new THREE.CylinderGeometry( 0.22, 0.065, 0.4, 36, 1, true );
	const light = [], vertices = beam.getAttribute( 'position' );
	for ( let i = 0; i < vertices.count; i ++ ) {

		const strength = vertices.getY( i ) < 0 ? 1 : 0;
		light.push( 0.12 * strength, 0.96 * strength, strength );

	}

	beam.setAttribute( 'color', new THREE.Float32BufferAttribute( light, 3 ) );
	const projection = new THREE.Mesh( beam, new THREE.MeshBasicMaterial( { ...glow, vertexColors: true, opacity: 0.26 } ) );
	projection.position.set( 0, - 0.183, - 0.73 );
	base.add( projection );

	// One draw per layer for the entire star chart. The rim catches
	// light even on the small silhouettes at the back of the volume.
	const sphere = new THREE.SphereGeometry( 1, 20, 14 );
	const normals = sphere.getAttribute( 'normal' ), shades = [];
	for ( let i = 0; i < normals.count; i ++ ) {

		const key = normals.getY( i ) - 0.5 * normals.getX( i );
		const k = 0.5 + 1.2 * Math.max( 0, key ) + 2.6 * ( 1 - Math.abs( normals.getZ( i ) ) ) ** 3;
		shades.push( k, k, k );

	}

	sphere.setAttribute( 'color', new THREE.Float32BufferAttribute( shades, 3 ) );
	const bodies = new THREE.InstancedMesh( sphere, new THREE.MeshBasicMaterial( { ...material, vertexColors: true } ), 32 );
	const halos = new THREE.InstancedMesh( sphere, new THREE.MeshBasicMaterial( { ...glow, opacity: 0.18 } ), 32 );
	const target = new THREE.Mesh( new THREE.RingGeometry( 0.9, 1, 48 ), new THREE.MeshBasicMaterial( { ...glow, color: gold, side: THREE.DoubleSide } ) );
	const paths = new THREE.BufferGeometry();
	const positions = new THREE.BufferAttribute( new Float32Array( 4096 * 3 ), 3 ).setUsage( THREE.DynamicDrawUsage );
	const colors = new THREE.BufferAttribute( new Float32Array( positions.array.length ), 3 ).setUsage( THREE.DynamicDrawUsage );
	paths.setAttribute( 'position', positions );
	paths.setAttribute( 'color', colors );
	const traces = new THREE.LineSegments( paths, new THREE.LineBasicMaterial( { ...glow, vertexColors: true, opacity: 0.66 } ) );
	globe.add( bodies, halos, traces );
	target.material.color.multiplyScalar( 6 );
	base.add( target );
	bodies.frustumCulled = halos.frustumCulled = traces.frustumCulled = false;

	let cursor = 0;
	function vertex( x, y, z ) {

		positions.setXYZ( cursor, x, y, z );
		colors.setXYZ( cursor ++, tint.r, tint.g, tint.b );

	}

	function orbit( x, y, z, r, segments, tilt = 0 ) {

		let a = x + r, b = y, c = z;
		for ( let i = 1; i <= segments; i ++ ) {

			vertex( a, b, c );
			const t = 2 * Math.PI * i / segments;
			a = x + r * Math.cos( t );
			b = y + r * Math.sin( t ) * Math.sin( tilt );
			c = z + r * Math.sin( t ) * Math.cos( tilt );
			vertex( a, b, c );

		}

	}

	function marker( index, x, y, z, r, color, selected ) {

		tint.set( color ).multiplyScalar( selected ? 6 : 3.8 );
		matrix.makeScale( r, r, r ).setPosition( x, y, z );
		bodies.setMatrixAt( index, matrix );
		bodies.setColorAt( index, tint );
		const size = r * ( selected ? 2.4 : 1.85 );
		matrix.makeScale( size, size, size ).setPosition( x, y, z );
		halos.setMatrixAt( index, matrix );
		halos.setColorAt( index, tint );

	}

	function update( chart, active, yaw, tilt, bounds, projected, compact, pilot, nose ) {

		const { items, mode, lines } = chart;
		const system = mode === 'system';
		const flat = system && Math.abs( Math.sin( tilt ) ) < 0.74 && ! compact;
		const radius = 0.73 * Math.min( flat ? 0.43 : 0.35, Math.min( bounds.width, bounds.height * ( flat ? 1.2 : 1 ) ) / innerHeight * 0.86 );
		// The small repeater sits on the starboard bank. Expanding it
		// moves the volume onto the central projector for plotting.
		globe.position.x = 0.73 * ( 2 * ( bounds.left + bounds.width / 2 ) - innerWidth ) / innerHeight;
		globe.position.y = 0.73 * ( 1 - ( 2 * bounds.top + bounds.height ) / innerHeight );
		lens.position.x = projection.position.x = globe.position.x;
		lens.scale.setScalar( compact ? 0.62 : 1 );
		const rise = globe.position.y - lens.position.y;
		projection.scale.set( radius / 0.25, rise / 0.4, radius / 0.25 );
		projection.position.y = lens.position.y + rise / 2;
		globe.scale.set( radius, radius, radius * cabin.scale.y );
		globe.rotation.set( tilt, yaw, 0 );
		globe.updateWorldMatrix( true, false );
		matrix.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse ).multiply( globe.matrixWorld );
		// Project the actual 3D centres for pointer picking and labels. This
		// includes head bob, free look and the current lens, even in portrait.
		function project( position, v ) {

			point.copy( position ).applyMatrix4( matrix );
			v.x = ( 1 + point.x ) * innerWidth / 2 - bounds.left;
			v.y = ( 1 - point.y ) * innerHeight / 2 - bounds.top;
			v.k = 1 - point.z;

		}

		project( chart.ship, pilot );
		project( chart.ship.clone().addScaledVector( chart.forward, 0.1 ), nose );
		projected.length = items.length;
		for ( let i = 0; i < items.length; i ++ ) {

			const v = projected[ i ] ||= {};
			v.item = items[ i ];
			project( v.item, v );

		}

		cursor = 0;
		if ( system ) marker( 0, 0, 0, 0, 0.061, chart.color || aqua, true );
		tint.set( aqua ).multiplyScalar( mode === 'web' ? 2.6 : 0.8 );
		orbit( 0, 0, 0, 1.03, 96 );
		if ( lines ) {

			for ( const l of lines ) {

				vertex( l[ 0 ], l[ 1 ], l[ 2 ] );
				vertex( l[ 3 ], l[ 4 ], l[ 5 ] );

			}

		}

		target.visible = !! active;
		for ( let i = 0; i < items.length; i ++ ) {

			const item = items[ i ];
			const { x, y, z } = item;
			const selected = item === active;
			const size = system ? 0.023 + Math.min( 0.025, 0.008 * Math.sqrt( item.size ) ) : selected ? 0.032 : 0.021;
			const r = compact ? 1.4 * size : size;
			marker( system ? i + 1 : i, x, y, z, r, item.color || aqua, selected );
			tint.set( selected ? gold : aqua ).multiplyScalar( selected ? 7.2 : 2.1 );
			if ( system ) {

				orbit( 0, 0, 0, Math.hypot( x, z ), 80 );
				if ( item.rings ) orbit( x, y, z, 1.6 * r, 28, 0.36 );

			}

			if ( selected ) {

				target.position.copy( item ).applyMatrix4( globe.matrix );
				target.scale.setScalar( radius * ( r + 0.046 ) );

			}

		}

		for ( const group of [ bodies, halos ] ) {

			group.count = items.length + Number( system );
			group.instanceMatrix.needsUpdate = group.instanceColor.needsUpdate = true;

		}

		paths.setDrawRange( 0, cursor );
		positions.needsUpdate = colors.needsUpdate = true;

	}

	function dispose() {

		base.removeFromParent();
		for ( const mesh of [ lens, projection, bodies, halos, target, traces ] ) {

			mesh.material.dispose();
			if ( mesh !== halos ) mesh.geometry.dispose();
			if ( mesh.isInstancedMesh ) mesh.dispose();

		}

	}

	return { base, update, dispose };

}

// A projected chart on the flight deck. The chart coordinates can be
// schematic. They are never used to steer the ship or position the eye.
export function createHologram( button, onVisit ) {

	const hud = document.getElementById( 'flight-hud' );
	const panel = document.createElement( 'section' );
	panel.id = 'flight-projection';
	panel.className = 'compact';
	panel.setAttribute( 'aria-label', 'Navigation projection' );
	button.setAttribute( 'aria-controls', panel.id );
	const icons = {
		auto: [ 'Automatic scale', 'M12 2v4m0 12v4M2 12h4m12 0h4M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M9 15l2-4 4-2-2 4z' ],
		world: [ 'World map', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3C6 7 6 17 12 21c6-4 6-14 0-18' ],
		local: [ 'Local terrain', 'M3 19 9 7l3 5 3-9 6 16ZM7 11l2 1 1-2m3 0 2 1 2-3' ],
		system: [ 'Planetary orbits', 'M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0M18 5c8 0 2 8-5 12S-2 18 5 11c2-2 5-4 7-5M6 9a2 2 0 1 0-4 0 2 2 0 1 0 4 0' ],
		stars: [ 'Nearby stars', 'M9 5l1.7 6.3L17 13l-6.3 1.7L9 21l-1.7-6.3L1 13l6.3-1.7ZM18 2v7m-3.5-3.5h7M19 16v5m-2.5-2.5h5' ],
		galaxies: [ 'Nearby galaxies', 'M2 12C2 4 15 1 18 8c3 7-9 12-11 5-1-4 5-7 7-4 2 3-1 5-3 4m11-1c0 8-13 11-16 4' ],
		web: [ 'Cosmic web', 'M5 7l6-3 7 4-1 8-6 4-7-5ZM5 7l6 5 7-4m-7 4v8M7 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0' ]
	};
	const expand = 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6';
	const shrink = 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6';
	function icon( key ) {

		const [ label, path ] = icons[ key ] || [ 'Expand navigation chart (N)', expand ];
		const action = key === 'expand' ? 'class="expand"' : 'data-scope="' + key + '"';
		return `<button ${action} type="button" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg></button>`;

	}

	panel.innerHTML = `
		<style>
			#flight-projection {position:absolute;left:50%;top:50%;width:min(65vh,55vw);transform:translate(-50%,-50%);pointer-events:none;user-select:none;color:#e6f4ff;--dial:40vh;--key:34px;z-index:3}
			#flight-hud:not([data-mode="space"]) #flight-projection.compact {display:none}
			#flight-projection.compact {left:max(24px,env(safe-area-inset-left));top:max(20px,env(safe-area-inset-top));width:180px;transform:none;display:flex;flex-direction:column;align-items:center;--dial:180px;--key:26px}
			#flight-projection canvas {display:block;position:static;width:100%;height:var(--dial);touch-action:none;pointer-events:auto;cursor:grab;background:radial-gradient(ellipse,#02122433,transparent 74%)}
			#flight-projection.compact canvas {border-radius:50%;background:rgba(10,18,32,0.44);box-shadow:0 8px 28px rgba(2,7,18,0.46),inset 0 0 0 1px rgba(220,238,255,0.3);backdrop-filter:blur(12px)}
			#flight-projection .scales {position:absolute;top:calc((var(--dial) + 20px)/2);transform:translateY(-50%);display:grid;gap:3px}
			#flight-projection .port {left:0}
			#flight-projection .starboard {right:0}
			#flight-projection.compact .scales {top:calc(var(--dial) / 2);gap:3px;padding:4px;background:rgba(10,18,32,0.44);border:1px solid rgba(220,236,255,0.2);backdrop-filter:blur(12px)}
			#flight-projection.compact .port {left:calc(100% + 10px);padding-right:2px;border-right:0;border-radius:12px 0 0 12px}
			#flight-projection.compact .starboard {left:calc(100% + var(--key) + 17px);right:auto;padding-left:2px;border-left:0;border-radius:0 12px 12px 0}
			#flight-projection button {display:grid;place-items:center;width:var(--key);height:var(--key);cursor:pointer;border-radius:50%;pointer-events:auto;touch-action:manipulation;background:rgba(10,18,32,0.52);color:rgba(226,240,255,0.88);border:1px solid rgba(215,235,255,0.24);padding:0;font-size:20px;backdrop-filter:blur(10px);transition:background .15s ease,border-color .15s ease,color .15s ease}
			#flight-projection.compact .scales button {border-radius:8px;background:transparent;border-color:transparent;backdrop-filter:none;color:rgba(224,238,255,0.78)}
			#flight-projection button svg {width:56%;height:56%}
			#flight-projection button:hover:not(:disabled),#flight-projection button:focus-visible,#flight-projection.compact .scales button:hover:not(:disabled),#flight-projection.compact .scales button:focus-visible {outline:1px solid #cefff3;background:rgba(20,42,64,0.78);color:#fff}
			#flight-projection button[aria-pressed=true],#flight-projection.compact .scales button[aria-pressed=true],#flight-projection button.plot {color:#05171a;background:rgba(194,245,235,0.92);border-color:rgba(218,255,247,0.94);box-shadow:0 0 10px rgba(184,245,232,0.26)}
			#flight-projection button:disabled {opacity:.32;cursor:default}
			#flight-projection .caption {display:block;text-align:center;color:#b3f7ed;text-transform:uppercase;letter-spacing:.1em;font:600 11px/20px ui-monospace,monospace;text-shadow:0 0 3px black,0 0 6px black}
			#flight-projection.compact .caption {order:2;margin-top:-11px;position:relative;z-index:2;display:inline-flex;align-items:baseline;gap:8px;padding:3px 11px;border-radius:8px;border:1px solid rgba(220,236,255,0.28);background:rgba(10,18,32,0.78);backdrop-filter:blur(12px);color:#b8f5e8;text-transform:none;letter-spacing:.01em;font:500 12px/1.3 system-ui,sans-serif;text-shadow:none;box-shadow:0 3px 12px rgba(2,7,18,0.45);max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
			#flight-projection .caption-deg {font:500 11px/1.3 ui-monospace,monospace;color:#f1f5fb}
			#flight-projection .actions {display:flex;gap:6px;align-items:center;justify-content:center;text-align:center;text-shadow:0 0 4px #000,0 0 7px #000}
			#flight-projection.compact .actions {display:none}
			#flight-projection .actions button {flex-shrink:0}
			#flight-projection .actions .plot {width:auto;max-width:40%;border-radius:22px;padding-inline:11px;font:600 12px system-ui}
			#flight-projection .actions .plot:hover {background:white}
			#flight-projection .target {min-width:0;flex:1}
			#flight-projection b,#flight-projection output {display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
			#flight-projection b {font-size:13px;color:#ffdd93}
			#flight-projection output {font:11px ui-monospace,monospace;margin-top:2px}
			@media(pointer:coarse){#flight-projection {--key:40px} #flight-projection.compact {--key:30px}}
			@media(max-width:720px),(max-height:560px) {
				#flight-projection.compact {left:max(14px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));width:132px;--dial:132px;--key:24px}
				#flight-projection.compact .port {left:calc(100% + 7px)}
				#flight-projection.compact .starboard {left:calc(100% + var(--key) + 14px)}
			}
			@media(max-width:780px) and (orientation:portrait) {
				#flight-projection {width:calc(100vw - 24px);top:55%;--dial:min(29vh,72vw)}
				#flight-projection.compact {left:max(14px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));width:132px;--dial:132px;--key:26px}
				#flight-lift {z-index:1}
				#flight-hud:has(#flight-projection:not(.compact)) #flight-lift {display:none}
				#flight-hud:has(#flight-projection:not(.compact)) #flight-deck {bottom:max(8px, env(safe-area-inset-bottom))}
			}
			@media(max-height:570px) and (orientation:landscape) {
				#flight-projection {width:min(56vw,400px);--dial:31vh;--key:35px}
				#flight-projection.compact {left:max(14px,env(safe-area-inset-left));top:max(10px,env(safe-area-inset-top));width:100px;--dial:100px;--key:22px}
				#flight-projection.compact .scales {gap:2px;padding:3px}
				#flight-projection.compact .port {left:calc(100% + 6px)}
				#flight-projection.compact .starboard {left:calc(100% + var(--key) + 12px)}
			}
		</style>
		<span class="caption"><span class="caption-name"></span><span class="caption-deg" hidden></span></span>
		<canvas aria-label="Navigation chart. The teal marker shows your ship. Tap to expand or drag to rotate."></canvas>
		<div class="scales port">${icon( 'auto' )}${icon( 'world' )}${icon( 'local' )}${icon( 'system' )}</div>
		<div class="scales starboard">${icon( 'stars' )}${icon( 'galaxies' )}${icon( 'web' )}${icon( 'expand' )}</div>
		<div class="actions">
			<button aria-label="Previous destination">‹</button>
			<div class="target" aria-live="polite"><b></b><output></output></div>
			<button aria-label="Next destination">›</button>
			<button class="plot">Plot course ↗</button>
		</div>`;
	hud.append( panel );
	const canvas = panel.querySelector( 'canvas' );
	const ctx = canvas.getContext( '2d' );
	const close = panel.querySelector( '.expand' );
	const [ back, next, plot ] = panel.querySelectorAll( '.actions button' );
	const heading = panel.querySelector( '.caption-name' ), headingDegEl = panel.querySelector( '.caption-deg' );
	const name = panel.querySelector( 'b' ), detail = panel.querySelector( 'output' );
	const scales = panel.querySelectorAll( '[data-scope]' );
	let scope = 'auto', zoom = 1;
	const projected = [];
	const pilot = {}, nose = {};
	const tau = Math.PI * 2;
	let data, chosen, drag, deck, expanded = false, yaw = 0.4, tilt = 0.63, last = 0;

	function toggle( open ) {

		if ( open && document.pointerLockElement ) document.exitPointerLock();
		expanded = open;
		panel.classList.toggle( 'compact', ! open );
		button.setAttribute( 'aria-expanded', String( open ) );
		button.setAttribute( 'aria-pressed', String( open ) );
		button.textContent = open ? 'Close chart' : 'Nav chart';
		close.querySelector( 'path' ).setAttribute( 'd', open ? shrink : expand );
		close.title = open ? 'Shrink navigation chart (N)' : 'Expand navigation chart (N)';
		close.setAttribute( 'aria-label', close.title );
		close.setAttribute( 'aria-expanded', String( open ) );
		drag = null;
		last = 0;

	}

	function select( key ) {

		scope = key;
		for ( const control of scales ) control.setAttribute( 'aria-pressed', String( control.dataset.scope === scope ) );
		zoom = 1;
		chosen = null;
		last = 0;

	}

	toggle( false );
	select( 'auto' );
	for ( const control of scales ) control.onclick = () => select( control.dataset.scope );
	button.onclick = close.onclick = () => toggle( ! expanded );
	plot.onclick = () => {

		if ( data?.observer ) return select( 'system' );
		if ( ! data?.items.some( item => item.id === chosen ) ) return;
		const id = chosen;
		toggle( false );
		onVisit( data.mode, id );

	};

	function step( delta ) {

		if ( data?.observer ) {

			zoom = THREE.MathUtils.clamp( zoom * 2 ** delta, 1 / 65536, 65536 );
			last = 0;
			return;

		}

		if ( ! data?.items.length ) return;
		const count = data.items.length;
		chosen = data.items[ ( data.items.findIndex( i => i.id === chosen ) + delta + count ) % count ].id;
		last = 0;

	}

	back.onclick = () => step( - 1 );
	next.onclick = () => step( 1 );
	canvas.onpointerdown = e => {

		if ( ! e.isPrimary || e.button !== 0 ) return;
		canvas.setPointerCapture( e.pointerId );
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, tilt, moved: false };

	};

	canvas.onpointermove = e => {

		if ( drag?.id !== e.pointerId ) return;
		const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
		if ( Math.hypot( dx, dy ) > 4 ) drag.moved = true;
		if ( ! drag.moved || data?.observer ) return;
		yaw = drag.yaw + dx * 0.012;
		tilt = Math.max( - 1.44, Math.min( 1.44, drag.tilt - dy * 0.012 ) );
		last = 0;

	};

	canvas.onpointerup = e => {

		if ( drag?.id !== e.pointerId || drag.moved ) return;
		const rect = canvas.getBoundingClientRect();
		let distance = e.pointerType === 'touch' ? 25 : 15;
		for ( const p of projected ) {

			const d = Math.hypot( p.x - e.clientX + rect.left, p.y - e.clientY + rect.top );
			if ( d < distance ) {

				chosen = p.item.id;
				distance = d;

			}

		}

		if ( ! expanded ) toggle( true );
		last = 0;

	};

	canvas.onlostpointercapture = () => drag = null;

	function update( chart, projection ) {

		if ( deck !== projection ) {

			if ( deck ) deck.base.visible = false;
			deck = projection;
			last = 0;

		}

		const closedInFlight = ! expanded && hud.dataset.mode !== 'space';
		const visible = ! hud.hidden && chart && ! document.body.classList.contains( 'clean' );
		if ( deck ) deck.base.visible = !! visible && ! closedInFlight && ! chart.observer;
		if ( ! visible ) return;
		if ( closedInFlight ) {

			// Keep dataset.chart current even while closed in planetary flight so
			// mode queries and transitions stay accurate without rendering pixels.
			if ( chart.observer ) {

				const { body, altitude } = chart.observer;
				const radius = body.planet.radius * 6371000;
				const altitudeRatio = Math.max( 0, altitude ) / radius;
				const auto = ( Math.max( 0, altitude ) + 420 ) * 5 * ( 1 + ( altitudeRatio * 52 ) ** 2 );
				const range = scope === 'world' ? radius : scope === 'local' ? Math.min( auto, radius * 0.05 ) : auto;
				const extent = THREE.MathUtils.clamp( Math.min( range, radius ) / zoom, 220, radius );
				panel.dataset.chart = extent < radius ? 'local' : 'world';

			} else {

				panel.dataset.chart = chart.mode;

			}

			return;

		}
		const now = performance.now();
		const refreshed = chart.ground?.pixels && chart.ground.pixels !== lastImage;
		if ( ! refreshed && last && now - last < ( expanded ? 33 : 60 ) && chart.mode === data?.mode ) return;
		last = now;
		if ( chart.mode !== data?.mode ) chosen = null;
		data = chart;
		const { items, mode, title, lines } = chart;
		const observer = chart.observer;
		for ( const control of scales ) {

			const key = control.dataset.scope;
			const disabled = key === 'system' ? ! chart.systemAvailable : ( key === 'world' || key === 'local' ) && ! chart.mapAvailable;
			if ( control.disabled !== disabled ) control.disabled = disabled;
			if ( disabled && scope === key ) select( 'auto' );

		}

		const system = mode === 'system';
		const active = items.find( item => item.id === chosen ) || items.find( item => item.selected ) || items[ 0 ];
		chosen = active?.id;
		const label = system ? 'Orbits' : mode === 'stars' ? 'Nearby stars' : mode === 'galaxies' ? 'Galaxies' : 'Cosmic web';
		const headingDeg = observer && ! expanded ? String( ( Math.round( THREE.MathUtils.radToDeg( observer.bearing ) ) + 360 ) % 360 ).padStart( 3, '0' ) + '°' : '';
		const caption = observer ? title : expanded ? label + ' · ' + title : label;
		if ( heading.textContent !== caption ) heading.textContent = caption;
		if ( headingDegEl.textContent !== headingDeg ) headingDegEl.textContent = headingDeg;
		if ( headingDegEl.hidden !== ! headingDeg ) headingDegEl.hidden = ! headingDeg;
		const target = observer ? title : active?.name || 'Scanning…';
		const distance = observer ? coordinate( observer.latitude, 'N', 'S' ) + ' · ' + coordinate( observer.longitude, 'E', 'W' ) : active?.detail || '';
		if ( name.textContent !== target ) name.textContent = target;
		if ( detail.textContent !== distance ) detail.textContent = distance;
		if ( ! observer ) {

			lastImage = lastMap = lastBed = null;
			panel.dataset.chart = mode;
			if ( next.disabled !== ( items.length < 2 ) || back.disabled !== next.disabled ) back.disabled = next.disabled = items.length < 2;

		}

		const action = observer ? 'Orbits' : 'Plot course ↗';
		if ( action !== plot.textContent ) {

			plot.textContent = action;
			back.textContent = observer ? '−' : '‹';
			next.textContent = observer ? '+' : '›';
			back.setAttribute( 'aria-label', observer ? 'Zoom out' : 'Previous destination' );
			next.setAttribute( 'aria-label', observer ? 'Zoom in' : 'Next destination' );

		}

		plot.disabled = ! observer && ! active;

		const w = canvas.clientWidth, h = canvas.clientHeight;
		if ( ! w || ! h ) return;
		const ratio = Math.min( devicePixelRatio, 2 );
		if ( canvas.width !== Math.round( w * ratio ) || canvas.height !== Math.round( h * ratio ) ) {

			canvas.width = Math.round( w * ratio );
			canvas.height = Math.round( h * ratio );

		}

		ctx.setTransform( ratio, 0, 0, ratio, 0, 0 );
		ctx.clearRect( 0, 0, w, h );
		if ( observer ) {

			projected.length = 0;
			drawMap( observer, chart.ground, w, h );
			return;

		}

		const amber = '#ffcf83';
		if ( deck ) {

			deck.update( chart, active, yaw, tilt, canvas.getBoundingClientRect(), projected, ! expanded, pilot, nose );

		} else {

			drawFlat( items, active, lines, system, w, h, amber );

		}

		projected.sort( ( a, b ) => a.k - b.k || Number( a.item === active ) - Number( b.item === active ) );
		const labels = [];
		for ( const v of projected ) {

			const isTarget = v.item === active;
			if ( ! deck ) drawMarker( v, isTarget, system, amber );
			if ( isTarget ) {

				labels.unshift( v );

			} else if ( labels.length < ( expanded ? 10 : 3 ) ) labels.push( v );

		}

		ctx.globalAlpha = 1;
		ctx.font = '500 11px ui-monospace,monospace';
		// Overlay the pilot in both views, outside the pickable destinations.
		// Project the nose as well so dragging the chart rotates the heading.
		const course = projected.find( v => v.item === active );
		ctx.save();
		if ( course ) {

			ctx.setLineDash( [ 3, 4 ] );
			ctx.strokeStyle = '#ffcf8399';
			ctx.beginPath();
			ctx.moveTo( pilot.x, pilot.y );
			ctx.lineTo( course.x, course.y );
			ctx.stroke();
			ctx.setLineDash( [] );

		}

		const dx = nose.x - pilot.x, dy = nose.y - pilot.y;
		ctx.translate( pilot.x, pilot.y );
		ctx.fillStyle = '#65ffeb';
		ctx.strokeStyle = '#011924';
		ctx.lineWidth = 2;
		ctx.beginPath();
		if ( Math.hypot( dx, dy ) < 0.5 ) {

			ctx.arc( 0, 0, 5, 0, tau );

		} else {

			ctx.rotate( Math.atan2( dy, dx ) );
			ctx.moveTo( 10, 0 );
			ctx.lineTo( - 7, 7 );
			ctx.lineTo( - 4, 0 );
			ctx.lineTo( - 7, - 7 );
			ctx.closePath();

		}

		ctx.stroke();
		ctx.fill();
		ctx.restore();
		const occupied = [ { left: pilot.x - 11, right: pilot.x + 11, y: pilot.y + 4 } ];
		ctx.shadowColor = '#011924';
		ctx.shadowBlur = 4;
		for ( const v of labels ) {

			const full = mode === 'stars' ? v.item.name.split( ' ' )[ 0 ] : v.item.name;
			const max = Math.max( 9, Math.floor( w / 18 ) );
			const text = full.length <= max ? full : full.slice( 0, max - 6 ) + '…' + full.slice( - 5 );
			const width = ctx.measureText( text ).width;
			const x = Math.max( 2, Math.min( w - width - 2, v.x - width / 2 ) );
			const y = v.y > 24 ? v.y - 14 : v.y + 22;
			if ( occupied.some( a => Math.abs( y - a.y ) < 14 && x < a.right && x + width > a.left ) ) continue;
			ctx.fillStyle = v.item === active ? amber : '#e3ffff';
			ctx.fillText( text, x, y, width );
			occupied.push( { left: x - 6, right: x + width + 6, y } );

		}

		ctx.shadowBlur = 0;

	}

	function coordinate( value, positive, negative ) {

		return Math.abs( THREE.MathUtils.radToDeg( value ) ).toFixed( 2 ) + '°' + ( value >= 0 ? positive : negative );

	}

	// Orthographic, centred on the sub-ship point. Inverse projection
	// wraps the antimeridian and keeps north up even near the poles.
	const atlas = document.createElement( 'canvas' );
	const terrain = atlas.getContext( '2d' );
	let raster, lastImage, lastMap, lastLat, lastLon, lastExtent, lastBed;

	function drawMap( observer, ground, w, h ) {

		const { body, latitude, longitude, altitude, bearing, bed, northYaw } = observer;
		const { planet, map } = body;
		const radius = planet.radius * 6371000;
		const altitudeRatio = Math.max( 0, altitude ) / radius;
		const auto = ( Math.max( 0, altitude ) + 420 ) * 5 * ( 1 + ( altitudeRatio * 52 ) ** 2 );
		const range = scope === 'world' ? radius : scope === 'local' ? Math.min( auto, radius * 0.05 ) : auto;
		const extent = THREE.MathUtils.clamp( Math.min( range, radius ) / zoom, 220, radius );
		const near = extent < radius;
		const patch = bed && extent <= Math.min( radius * 0.12, 245000 );
		const size = patch ? ( expanded ? 88 : 56 ) : expanded ? 220 : 128;
		const unit = extent / radius;
		const cx = w / 2, cy = h / 2;
		const r = expanded ? Math.min( h * 0.41, w * 0.35 ) : Math.min( h, w ) * 0.47;
		if ( atlas.width !== size ) {

			atlas.width = atlas.height = size;
			raster = terrain.createImageData( size, size );
			lastMap = null;

		}

		const cos = Math.cos( latitude ), sin = Math.sin( latitude );
		const distance = Math.hypot( latitude - lastLat, cos * ( longitude - lastLon ) );
		const geo = map.userData.geography;
		const source = ground?.pixels ? ground : geo.ground?.pixels ? geo.ground : map.image;
		const image = source.pixels || geo.pixels;
		if ( image !== lastImage || map !== lastMap || lastBed !== bed || distance > unit / size || Math.abs( extent / lastExtent - 1 ) > 0.014 ) {

			const { width, height } = source;
			const wet = planet.surface === 'earth' || planet.surface === 'ocean';
			const pixels = raster.data;
			const east = patch ? Math.cos( northYaw ) : 0, north = patch ? Math.sin( northYaw ) : 0;
			let previous = 0;
			for ( let j = 0, k = 0; j < size; j ++ ) {

				const v = ( 1 - ( 2 * j + 1 ) / size ) * unit;
				for ( let i = 0; i < size; i ++, k += 4 ) {

					const u = ( ( 2 * i + 1 ) / size - 1 ) * unit;
					const z = Math.sqrt( Math.max( 0, 1 - u * u - v * v ) );
					const lon = longitude + Math.atan2( u, z * cos - v * sin );
					const lat = Math.asin( Math.min( 1, Math.max( - 1, z * sin + v * cos ) ) );
					let gain = 0.76 + 0.46 * z;
					let ocean = false, level = 0;
					if ( patch ) {

						const x = observer.x + ( u * east + v * north ) * radius;
						const y = observer.z + ( u * north - v * east ) * radius;
						const d2 = x * x + y * y;
						level = bed( x, y ) + d2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - d2 ) ) );
						ocean = wet && level < 0;
						if ( i ) gain += THREE.MathUtils.clamp( ( level - previous ) * size / extent, - 0.34, 0.54 );
						previous = level;
						if ( Math.abs( level % 100 ) < 7 ) gain *= 0.79;

					}

					if ( ocean ) {

						const depth = 1 / ( 1 - level / 250 );
						pixels[ k ] = 7;
						pixels[ k + 1 ] = 54 + 95 * depth;
						pixels[ k + 2 ] = 84 + 95 * depth;

					} else {

						// Bilinear sampling with wrapping across the date line.
						const tx = ( 1.5 + lon / tau ) * width - 0.5;
						const ty = THREE.MathUtils.clamp( ( 0.5 - lat / Math.PI ) * height - 0.5, 0, height - 1 );
						const px = Math.floor( tx ), py = Math.floor( ty );
						const a = ( py * width + px % width ) * 4;
						const b = ( py * width + ( px + 1 ) % width ) * 4;
						const step = py === height - 1 ? 0 : width * 4;
						const fx = tx - px, fy = ty - py;
						for ( let c = 0; c < 3; c ++ ) {

							const top = image[ a + c ] * ( 1 - fx ) + image[ b + c ] * fx;
							const bottom = image[ a + step + c ] * ( 1 - fx ) + image[ b + step + c ] * fx;
							pixels[ k + c ] = ( c === 0 ? 12 : c === 1 ? 33 : 43 ) + gain * ( top + fy * ( bottom - top ) );

						}

					}

					pixels[ k + 3 ] = 255;

				}

			}

			terrain.putImageData( raster, 0, 0 );
			lastMap = map;
			lastImage = image;
			lastBed = bed;
			lastLat = latitude;
			lastLon = longitude;
			lastExtent = extent;

		}

		ctx.save();
		ctx.translate( cx, cy );
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.arc( 0, 0, r, 0, tau );
		ctx.fillStyle = '#071426';
		ctx.fill();
		ctx.save();
		ctx.clip();
		ctx.drawImage( atlas, - r, - r, 2 * r, 2 * r );
		ctx.strokeStyle = 'rgba( 226, 242, 255, 0.22 )';
		ctx.beginPath();
		ctx.arc( 0, 0, r * 0.54, 0, tau );
		ctx.stroke();
		ctx.restore();
		ctx.beginPath();
		ctx.arc( 0, 0, r, 0, tau );
		ctx.strokeStyle = expanded ? '#acfff0' : 'rgba( 222, 240, 255, 0.42 )';
		ctx.stroke();
		for ( let i = 0; i < 36; i ++ ) {

			ctx.rotate( tau / 36 );
			ctx.fillStyle = i % 9 === 0 ? 'rgba( 241, 245, 251, 0.85 )' : 'rgba( 206, 228, 248, 0.45 )';
			ctx.fillRect( - 0.5, - r + 1, 1, i % 9 === 0 ? 5 : i % 3 === 0 ? 3.5 : 2 );

		}

		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.lineJoin = 'round';
		ctx.strokeStyle = 'rgba( 2, 6, 14, 0.88 )';
		ctx.lineWidth = 2.6;
		ctx.fillStyle = '#f1f5fb';
		ctx.font = '600 11px system-ui, sans-serif';
		const heading = ( Math.round( THREE.MathUtils.radToDeg( bearing ) ) + 360 ) % 360;
		ctx.strokeText( 'N', 0, - r + 14 );
		ctx.fillText( 'N', 0, - r + 14 );
		if ( expanded ) {

			ctx.font = '500 11px ui-monospace, monospace';
			ctx.strokeText( String( heading ).padStart( 3, '0' ) + '°', 0, - r + 29 );
			ctx.fillText( String( heading ).padStart( 3, '0' ) + '°', 0, - r + 29 );

		}

		ctx.save();
		ctx.rotate( bearing );
		ctx.strokeStyle = 'rgba( 255, 224, 152, 0.65 )';
		ctx.lineWidth = 1;
		ctx.setLineDash( [ 3, 4 ] );
		ctx.beginPath();
		ctx.moveTo( 0, - 11 );
		ctx.lineTo( 0, - r * 0.62 );
		ctx.stroke();
		ctx.setLineDash( [] );
		ctx.beginPath();
		ctx.moveTo( 0, - 9 );
		ctx.lineTo( 6.5, 7 );
		ctx.lineTo( 0, 4 );
		ctx.lineTo( - 6.5, 7 );
		ctx.closePath();
		ctx.fillStyle = '#ffe291';
		ctx.fill();
		ctx.strokeStyle = '#081524';
		ctx.lineWidth = 1.4;
		ctx.stroke();
		ctx.restore();
		const metres = radius * Math.asin( 0.34 * unit ) * 2;
		const distanceLabel = metres >= 1000 ? Math.round( metres / 1000 ).toLocaleString( 'en-US' ) + ' km' : Math.round( metres ) + ' m';
		ctx.font = '500 10.5px ui-monospace, monospace';
		ctx.fillStyle = 'rgba( 236, 246, 255, 0.92 )';
		ctx.strokeText( distanceLabel, 0, expanded ? r - 21 : r - 22 );
		ctx.fillText( distanceLabel, 0, expanded ? r - 21 : r - 22 );
		if ( expanded ) {

			ctx.strokeStyle = 'rgba( 226, 242, 255, 0.55 )';
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.moveTo( - 0.3 * r, r - 14 );
			ctx.lineTo( - 0.3 * r, r - 10 );
			ctx.lineTo( 0.3 * r, r - 10 );
			ctx.lineTo( 0.3 * r, r - 14 );
			ctx.stroke();

		}

		ctx.restore();
		panel.dataset.chart = near ? 'local' : 'world';
		back.disabled = extent >= radius;
		next.disabled = extent <= 220;

	}

	function drawFlat( items, active, lines, system, w, h, amber ) {

		const cx = w / 2, cy = h * 0.46;
		const sy = Math.sin( yaw ), dy = Math.cos( yaw ), st = Math.sin( tilt ), dt = Math.cos( tilt );
		const scale = Math.min( w * 0.414, h * 0.4 / ( system ? Math.max( 0.52, Math.abs( st ) ) : 1 ) );
		function project( x, y, z, out ) {

			const d = z * dy - x * sy;
			out.k = 1 / ( 1 - ( y * st + d * dt ) * 0.19 );
			out.x = cx + ( x * dy + z * sy ) * scale * out.k;
			out.y = cy + ( d * st - y * dt ) * scale * out.k;

		}

		const p = {};
		function ring( radius, colour ) {

			ctx.strokeStyle = colour;
			ctx.beginPath();
			for ( let i = 0; i <= 80; i ++ ) {

				project( radius * Math.cos( tau * i / 80 ), 0, radius * Math.sin( tau * i / 80 ), p );
				ctx.lineTo( p.x, p.y );

			}

			ctx.stroke();

		}

		// Light rising from the emitter and the projected reference plane.
		ctx.save();
		ctx.translate( cx, h - 6 );
		ctx.scale( w * 0.45, h );
		const beam = ctx.createRadialGradient( 0, 0, 0, 0, 0, 1 );
		beam.addColorStop( 0, '#93fff75a' );
		beam.addColorStop( 0.14, '#37ddef22' );
		beam.addColorStop( 1, '#0f8bde00' );
		ctx.fillStyle = beam;
		ctx.beginPath();
		ctx.moveTo( - 0.16, 0 );
		ctx.lineTo( - 1, - 1 );
		ctx.lineTo( 1, - 1 );
		ctx.lineTo( 0.16, 0 );
		ctx.fill();
		ctx.restore();
		ctx.lineWidth = 1;
		ctx.strokeStyle = '#91fff7b3';
		ctx.beginPath();
		ctx.ellipse( cx, h - 6, w * 0.08, 2, 0, 0, tau );
		ctx.stroke();
		ctx.setLineDash( [ 2, 5 ] );
		ring( 1.04, '#9debed6b' );
		ctx.setLineDash( [] );
		if ( system ) {

			for ( const item of items ) ring( Math.hypot( item.x, item.z ), item === active ? '#ffcd868e' : '#80eaf952' );

		} else if ( lines?.length ) {

			ctx.strokeStyle = '#75ddff6b';
			ctx.beginPath();
			for ( const l of lines ) {

				project( l[ 0 ], l[ 1 ], l[ 2 ], p );
				ctx.moveTo( p.x, p.y );
				project( l[ 3 ], l[ 4 ], l[ 5 ], p );
				ctx.lineTo( p.x, p.y );

			}

			ctx.stroke();

		}

		if ( system ) {

			ctx.shadowColor = amber;
			ctx.shadowBlur = 14;
			ctx.fillStyle = '#edfffd';
			ctx.beginPath();
			ctx.arc( cx, cy, 4, 0, tau );
			ctx.fill();
			ctx.shadowBlur = 0;

		}

		const { ship, forward } = data;
		project( ship.x, ship.y, ship.z, pilot );
		project( ship.x + forward.x * 0.1, ship.y + forward.y * 0.1, ship.z + forward.z * 0.1, nose );
		projected.length = items.length;
		for ( let i = 0; i < items.length; i ++ ) {

			const v = projected[ i ] ||= {};
			v.item = items[ i ];
			project( v.item.x, v.item.y, v.item.z, v );

		}

	}

	function drawMarker( v, isTarget, system, amber ) {

		const colour = isTarget ? amber : v.item.color || '#85eafa';
		const size = ( system ? 3.8 : 2 ) * v.k + ( isTarget ? 1.5 : 0 );
		ctx.globalAlpha = isTarget ? 1 : Math.min( 1, v.k * v.k );
		ctx.fillStyle = colour;
		ctx.beginPath();
		ctx.arc( v.x, v.y, size * 1.95, 0, tau );
		ctx.globalAlpha *= 0.2;
		ctx.fill();
		ctx.globalAlpha *= 5;
		ctx.beginPath();
		ctx.arc( v.x, v.y, size, 0, tau );
		ctx.fill();
		if ( isTarget ) {

			ctx.strokeStyle = amber;
			ctx.beginPath();
			ctx.arc( v.x, v.y, size + 4, 0, tau );
			ctx.stroke();

		}

	}

	return { update, get scope() {

		return scope;

	} };

}
