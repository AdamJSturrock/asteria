// Pure maths unit tests for the flight HUD instruments.
// Run with: node --test test/e2e/asteria-hud.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	altitudeTapeTicks,
	clampWaypoint,
	compassHeading,
	computeHudLayout,
	createFlightHud,
	formatAltitude,
	formatLocalTime,
	formatScaleKm,
	formatSpeed,
	formatStatusLine,
	formatTapeValue,
	keyHintsForMode,
	mapBakeLead,
	mapRadiusForAltitude,
	mapRebakeShare,
	projectPoint,
	reliefDrawTransform,
	rulerClearance,
	tapeStep,
	thrustShare,
	trailAlpha,
	updateTrail,
	worldToNorthUp
} from '../../examples/jsm/asteria/AsteriaFlightHud.js';

function near( actual, expected, slack = 1e-9, label = '' ) {

	assert( Math.abs( actual - expected ) <= slack, `${ label ? label + ': ' : '' }expected ${ expected }, got ${ actual }` );

}

describe( 'Altitude tape step and ticks', () => {

	it( 'uses 100 m below 1 km and 2 * 10^(floor(log10 h) - 1) at and above 1 km', () => {

		assert.equal( tapeStep( 0 ), 100 );
		assert.equal( tapeStep( 57 ), 100 );
		assert.equal( tapeStep( 999.9 ), 100 );
		assert.equal( tapeStep( - 42 ), 100 );

		assert.equal( tapeStep( 1000 ), 200 );
		assert.equal( tapeStep( 4321 ), 200 );
		assert.equal( tapeStep( 9999 ), 200 );
		assert.equal( tapeStep( 10000 ), 2000 );
		assert.equal( tapeStep( 85000 ), 2000 );
		assert.equal( tapeStep( 450000 ), 20000 );
		assert.equal( tapeStep( 1000000 ), 200000 );
		assert.equal( tapeStep( 1e9 ), 2e8 );

	} );

	it( 'produces about 7 evenly spaced non-negative ticks with units', () => {

		const mid = altitudeTapeTicks( 500, 7 );
		assert.equal( mid.step, 100 );
		assert.equal( mid.ticks.length, 7 );
		assert.deepEqual( mid.ticks.map( t => t.value ), [ 200, 300, 400, 500, 600, 700, 800 ] );
		near( mid.ticks[ 3 ].offset, 0 );
		near( mid.ticks[ 6 ].offset, 3 );
		assert.equal( mid.ticks[ 0 ].label, '200 m' );

		const low = altitudeTapeTicks( 57, 7 );
		assert.equal( low.step, 100 );
		assert.deepEqual( low.ticks.map( t => t.value ), [ 0, 100, 200, 300, 400 ] );
		assert( low.ticks.every( t => t.value >= 0 ), 'ticks never go below zero' );
		near( low.ticks[ 0 ].offset, - 0.57, 1e-12 );
		near( low.ticks[ 1 ].offset, 0.43, 1e-12 );
		assert.equal( low.ticks[ 2 ].label, '200 m' );

		const km = altitudeTapeTicks( 1500, 7 );
		assert.equal( km.step, 200 );
		assert.deepEqual( km.ticks.map( t => t.value ), [ 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200 ] );
		assert.equal( km.ticks[ 1 ].label, '1 km' );
		assert.equal( km.ticks[ 2 ].label, '1.2 km' );

		const orbit = altitudeTapeTicks( 440000, 7 );
		assert.equal( orbit.step, 20000 );
		assert.equal( orbit.ticks.length, 7 );
		assert.equal( orbit.ticks[ 0 ].label, '380 km' );
		assert.equal( orbit.ticks[ 6 ].label, '500 km' );

		const halfStep = altitudeTapeTicks( 450000, 7 );
		assert.equal( halfStep.step, 20000 );
		assert.equal( halfStep.ticks.length, 8 );
		assert.equal( halfStep.ticks[ 0 ].label, '380 km' );
		assert.equal( halfStep.ticks[ 7 ].label, '520 km' );
		near( halfStep.ticks[ 0 ].offset, - 3.5 );
		near( halfStep.ticks[ 7 ].offset, 3.5 );

	} );

	it( 'formats altitudes and tape values with units across scales', () => {

		assert.equal( formatAltitude( 57 ), '57 m' );
		assert.equal( formatAltitude( 1450 ), '1.5 km' );
		assert.equal( formatAltitude( 450000 ), '450 km' );
		assert.match( formatAltitude( 2e11 ), / AU$/ );
		assert.match( formatAltitude( 2e16 ), / ly$/ );
		assert.match( formatTapeValue( 2e22, 2e21 ), / Mly$/ );
		assert.match( formatTapeValue( 2e25, 2e24 ), / Gly$/ );

	} );

} );

describe( 'Local solar time and status line', () => {

	it( 'formats prograde and retrograde solar times and wraps cleanly at midnight', () => {

		assert.equal( formatLocalTime( 0, 0, 1 ), '12:00 local' );
		assert.equal( formatLocalTime( 0, Math.PI, 1 ), '00:00 local' );
		assert.equal( formatLocalTime( 0, Math.PI / 2, 1 ), '06:00 local' );
		assert.equal( formatLocalTime( 0, - Math.PI / 2, 1 ), '18:00 local' );

		// 16:06 is 4.1 hours past noon.
		const angle1606 = ( 4.1 / 12 ) * Math.PI;
		assert.equal( formatLocalTime( angle1606, 0, 1 ), '16:06 local' );

		// Retrograde planet: sun rises in the west and sets in the east.
		assert.equal( formatLocalTime( 0, Math.PI / 2, - 1 ), '18:00 local' );
		assert.equal( formatLocalTime( 0, - Math.PI / 2, - 1 ), '06:00 local' );

		// Rounding 23:59:59 must wrap to 00:00 rather than 24:00.
		const almostMidnight = Math.PI - 1e-5;
		assert.equal( formatLocalTime( almostMidnight, 0, 1 ), '00:00 local' );

		// Crossing the antimeridian preserves the exact hour angle.
		assert.equal( formatLocalTime( - Math.PI * 0.75, Math.PI * 0.75, 1 ), '18:00 local' );

		assert.equal( formatLocalTime( NaN, 0, 1 ), '' );

	} );

	it( 'composes bottom-left status lines for water, ground, depth and space', () => {

		assert.equal(
			formatStatusLine( { altitude: 57, depth: 0, overWater: true, solid: true, localTime: '16:06 local' } ),
			'57 m above water · 16:06 local'
		);
		assert.equal(
			formatStatusLine( { altitude: 140, depth: 0, overWater: false, solid: true, localTime: '09:15 local' } ),
			'140 m above ground · 09:15 local'
		);
		assert.equal(
			formatStatusLine( { altitude: 0, depth: 84, overWater: true, solid: true, localTime: '12:00 local' } ),
			'84 m depth · 12:00 local'
		);
		assert.equal(
			formatStatusLine( { altitude: 12000, depth: 0, overWater: false, solid: false, localTime: '14:30 local' } ),
			'12 km above clouds · 14:30 local'
		);
		assert.equal(
			formatStatusLine( { space: true, status: 'Circular orbit', detail: 'Orbital period · 93.6 min' } ),
			'Circular orbit · Orbital period · 93.6 min'
		);

	} );

} );

describe( 'Waypoint projection and edge clamping', () => {

	it( 'keeps visible points unclamped and clamps off-screen points onto the padded edge', () => {

		const inside = clampWaypoint( { x: 420, y: 260, behind: false }, 1000, 600, 40 );
		assert.equal( inside.clamped, false );
		assert.equal( inside.behind, false );
		assert.equal( inside.x, 420 );
		assert.equal( inside.y, 260 );

		const right = clampWaypoint( { x: 1400, y: 300, behind: false }, 1000, 600, 40 );
		assert.equal( right.clamped, true );
		assert.equal( right.behind, false );
		near( right.x, 960 );
		near( right.y, 300 );
		near( right.angle, 0 );

		const topLeft = clampWaypoint( { x: - 500, y: - 300, behind: false }, 1000, 600, 50 );
		assert.equal( topLeft.clamped, true );
		assert( topLeft.x >= 50 - 1e-9 && topLeft.x <= 950 + 1e-9 );
		assert( topLeft.y >= 50 - 1e-9 && topLeft.y <= 550 + 1e-9 );
		assert( Math.abs( topLeft.x - 50 ) < 1e-6 || Math.abs( topLeft.y - 50 ) < 1e-6 );
		near( topLeft.angle, Math.atan2( - 600, - 1000 ) );

	} );

	it( 'always clamps points behind the camera and preserves side direction continuously', () => {

		const directlyBehind = clampWaypoint( { x: 500, y: 300, dirX: 0, dirY: 0, behind: true }, 1000, 600, 48 );
		assert.equal( directlyBehind.clamped, true );
		assert.equal( directlyBehind.behind, true );
		near( directlyBehind.x, 500 );
		near( directlyBehind.y, 552 );
		near( directlyBehind.angle, Math.PI / 2 );

		// Simple right-handed perspective matrix looking down -Z (fov 90 deg, aspect 16:9).
		const aspect = 16 / 9;
		const nearZ = 1, farZ = 1000;
		const vp = [
			1 / aspect, 0, 0, 0,
			0, 1, 0, 0,
			0, 0, - ( farZ + nearZ ) / ( farZ - nearZ ), - 1,
			0, 0, - 2 * farZ * nearZ / ( farZ - nearZ ), 0
		];

		const frontCentre = projectPoint( vp, { x: 0, y: 0, z: - 50 }, 1280, 720 );
		assert.equal( frontCentre.behind, false );
		near( frontCentre.x, 640 );
		near( frontCentre.y, 360 );

		// Target moving from slightly in front-right across z=0 to behind-right stays on right edge.
		const frontRight = clampWaypoint( projectPoint( vp, { x: 100, y: 0, z: - 1 }, 1280, 720 ), 1280, 720, 48 );
		const planeRight = clampWaypoint( projectPoint( vp, { x: 100, y: 0, z: 0 }, 1280, 720 ), 1280, 720, 48 );
		const backRight = clampWaypoint( projectPoint( vp, { x: 100, y: 0, z: 1 }, 1280, 720 ), 1280, 720, 48 );

		assert.equal( frontRight.behind, false );
		assert.equal( planeRight.behind, true );
		assert.equal( backRight.behind, true );
		near( frontRight.x, 1232 );
		near( planeRight.x, 1232 );
		near( backRight.x, 1232 );
		near( backRight.angle, 0 );

	} );

} );

describe( 'Minimap trail fading and navigation helpers', () => {

	it( 'fades trail alpha monotonically from 1 at 0 s to 0 at 12 s', () => {

		assert.equal( trailAlpha( 0, 12 ), 1 );
		assert.equal( trailAlpha( - 2, 12 ), 1 );
		assert.equal( trailAlpha( 12, 12 ), 0 );
		assert.equal( trailAlpha( 20, 12 ), 0 );

		let prev = 1;
		for ( let t = 1; t <= 12; t ++ ) {

			const a = trailAlpha( t, 12 );
			assert( a < prev, `alpha at ${ t } s should decrease` );
			prev = a;

		}

	} );

	it( 'prunes samples older than 12 s and resets when simulation time rewinds', () => {

		const points = [];
		for ( let t = 0; t <= 15; t ++ ) {

			updateTrail( points, { x: t * 20, z: 0, t }, 12, 2 );

		}

		assert( points.length > 0 );
		assert( points.every( p => 15 - p.t <= 12 ), 'all remaining samples are within 12 s' );
		assert.equal( points[ 0 ].t, 3 );
		assert.equal( points[ points.length - 1 ].t, 15 );

		// Rewinding simulation time starts a fresh trail.
		updateTrail( points, { x: 0, z: 0, t: 0.5 }, 12, 2 );
		assert.equal( points.length, 1 );
		assert.equal( points[ 0 ].t, 0.5 );

	} );

	it( 'rotates tangent-plane coordinates into north-up minimap space', () => {

		const atZero = worldToNorthUp( 85, - 42, 0 );
		near( atZero.east, 85 );
		near( atZero.north, 42 );

		// When north points along +X (northYaw = +pi/2), +X is north and +Z is east.
		const turned = worldToNorthUp( 100, 25, Math.PI / 2 );
		near( turned.north, 100 );
		near( turned.east, 25 );

		assert.equal( compassHeading( 0 ), '000°' );
		assert.equal( compassHeading( Math.PI / 2 ), '090°' );
		assert.equal( compassHeading( - Math.PI / 2 ), '270°' );
		assert.equal( compassHeading( 246 * Math.PI / 180 ), '246°' );

	} );

	it( 'formats speed, thrust share, minimap scale and key hints cleanly', () => {

		assert.equal( formatSpeed( 0, false ), '0 m/s' );
		assert.equal( formatSpeed( 3.2, false ), '3.2 m/s' );
		assert.equal( formatSpeed( 320, false ), '320 m/s' );
		assert.equal( formatSpeed( 7640, true ), '7.64 km/s' );
		assert.equal( formatSpeed( 0, true ), '0 km/s' );

		near( thrustShare( 160, 320 ), 0.5 );
		assert.equal( thrustShare( 500, 320 ), 1 );
		assert.equal( thrustShare( - 10, 320 ), 0 );
		assert.equal( thrustShare( 100, 0 ), 0 );

		assert.equal( mapRadiusForAltitude( 0, 'walk', 6371000 ), 600 );
		assert.equal( mapRadiusForAltitude( 50, 'flight', 6371000 ), 1500 );
		assert.equal( mapRadiusForAltitude( 200, 'flight', 6371000, 1500 ), 1500 );
		assert( mapRadiusForAltitude( 20000, 'flight', 6371000 ) > 20000 );
		assert.equal( formatScaleKm( 1500 ), '1.5 km' );
		assert.equal( formatScaleKm( 12000 ), '12 km' );

		for ( const mode of [ 'flight', 'diving', 'walk', 'landed', 'space', 'micro', 'entry', 'approach', 'landing', 'ascent' ] ) {

			const hints = keyHintsForMode( mode, { canLand: true, canDive: true, canShrink: true, canCamera: true, canFreeLook: true, canNavChart: true } );
			const last = hints[ hints.length - 1 ];
			assert.equal( last.label, 'Help', `${ mode } hints should end with Help` );
			assert.equal( last.keys[ 0 ].label, '?', `${ mode } Help hint should show ?` );
			assert.deepEqual( last.keys[ 0 ].codes, [ 'Question' ], `${ mode } Help keycap should map only to Question` );
			for ( const hint of hints ) {

				assert( ! hint.label.includes( '—' ), `no em dashes in ${ mode } hints` );

			}

		}

		for ( const mode of [ 'flight', 'diving', 'space', 'walk', 'micro' ] ) {

			const hints = keyHintsForMode( mode, {} );
			const ad = hints.find( h => h.keys.some( k => k.label === 'A' ) );
			assert( ad, `${ mode } should include A/D hint` );
			assert.equal( ad.label, 'Strafe', `${ mode } should label A/D as Strafe to match AsteriaPilot.js` );

		}

	} );

} );

// --- Lightweight mock DOM and Canvas 2D for createFlightHud integration tests ---

function createMockHudEnv( { width = 1600, height = 900, dpr = 1, controlsRect = null } = {} ) {

	const listeners = new Map();
	const observers = [];
	const canvases = [];
	const stats = {
		layoutReads: 0,
		shadowBlurNonZero: 0
	};

	function addListener( map, type, fn, opts ) {

		if ( ! map.has( type ) ) map.set( type, new Set() );
		map.get( type ).add( fn );
		opts?.signal?.addEventListener( 'abort', () => map.get( type )?.delete( fn ) );

	}

	function dispatch( map, type, event ) {

		for ( const fn of [ ...( map.get( type ) || [] ) ] ) fn( event );

	}

	function createMockContext( canvas ) {

		const ops = [];
		let shadowBlurVal = 0;
		const ctx = {
			canvas,
			ops,
			fillStyle: '',
			strokeStyle: '',
			lineWidth: 1,
			lineCap: 'butt',
			lineJoin: 'miter',
			font: '',
			textAlign: 'start',
			textBaseline: 'alphabetic',
			shadowColor: '',
			get shadowBlur() { return shadowBlurVal; },
			set shadowBlur( v ) {

				shadowBlurVal = v;
				if ( v > 0 ) stats.shadowBlurNonZero ++;

			},
			setTransform( ...a ) { ops.push( [ 'setTransform', ...a ] ); },
			clearRect( ...a ) { ops.push( [ 'clearRect', ...a ] ); },
			save() { ops.push( [ 'save' ] ); },
			restore() { ops.push( [ 'restore' ] ); },
			translate( x, y ) { ops.push( [ 'translate', x, y ] ); },
			rotate( angle ) { ops.push( [ 'rotate', angle ] ); },
			beginPath() { ops.push( [ 'beginPath' ] ); },
			closePath() { ops.push( [ 'closePath' ] ); },
			moveTo( x, y ) { ops.push( [ 'moveTo', x, y ] ); },
			lineTo( x, y ) { ops.push( [ 'lineTo', x, y ] ); },
			arc( ...a ) { ops.push( [ 'arc', ...a ] ); },
			clip() { ops.push( [ 'clip' ] ); },
			fillRect( ...a ) { ops.push( [ 'fillRect', ...a ] ); },
			fill() { ops.push( [ 'fill' ] ); },
			stroke() { ops.push( [ 'stroke' ] ); },
			setLineDash( d ) { ops.push( [ 'setLineDash', d ] ); },
			drawImage( ...a ) { ops.push( [ 'drawImage', ...a ] ); },
			fillText( ...a ) { ops.push( [ 'fillText', ...a ] ); },
			strokeText( ...a ) { ops.push( [ 'strokeText', ...a ] ); },
			createRadialGradient( ...a ) {

				ops.push( [ 'createRadialGradient', ...a ] );
				return { addColorStop() {} };

			},
			createLinearGradient( ...a ) {

				ops.push( [ 'createLinearGradient', ...a ] );
				return { addColorStop() {} };

			},
			createImageData( w, h ) {

				return { width: w, height: h, data: new Uint8ClampedArray( w * h * 4 ) };

			},
			putImageData( img, dx, dy, dirtyX, dirtyY, dirtyW, dirtyH ) {

				ops.push( [ 'putImageData', dx, dy, dirtyX, dirtyY, dirtyW, dirtyH ] );

			}
		};
		return ctx;

	}

	function createClassList() {

		const set = new Set();
		return {
			writes: 0,
			add( ...names ) { this.writes ++; for ( const n of names ) set.add( n ); },
			remove( ...names ) { this.writes ++; for ( const n of names ) set.delete( n ); },
			toggle( name, force ) {

				this.writes ++;
				if ( force === undefined ) {

					if ( set.has( name ) ) { set.delete( name ); return false; }
					set.add( name );
					return true;

				}

				if ( force ) set.add( name );
				else set.delete( name );
				return Boolean( force );

			},
			contains( name ) { return set.has( name ); }
		};

	}

	function createStyle() {

		const props = new Map();
		let transformVal = '';
		let opacityVal = '';
		let displayVal = '';
		return {
			writes: 0,
			props,
			get transform() { return transformVal; },
			set transform( v ) { this.writes ++; transformVal = v; },
			get opacity() { return opacityVal; },
			set opacity( v ) { this.writes ++; opacityVal = v; },
			get display() { return displayVal; },
			set display( v ) { this.writes ++; displayVal = v; },
			setProperty( k, v ) { this.writes ++; props.set( k, v ); },
			getPropertyValue( k ) { return props.get( k ) || ''; }
		};

	}

	const byId = new Map();
	const docListeners = new Map();

	function makeElement( tag ) {

		let textVal = '';
		let hiddenVal = false;
		const attrs = new Map();
		const el = {
			tagName: tag.toUpperCase(),
			id: '',
			className: '',
			classList: createClassList(),
			style: createStyle(),
			dataset: {},
			children: [],
			parentNode: null,
			ownerDocument: null,
			width: 0,
			height: 0,
			writes: { text: 0, hidden: 0 },
			get textContent() { return textVal; },
			set textContent( v ) { this.writes.text ++; textVal = String( v ); },
			get hidden() { return hiddenVal; },
			set hidden( v ) { this.writes.hidden ++; hiddenVal = Boolean( v ); },
			get clientWidth() { stats.layoutReads ++; return 180; },
			get clientHeight() { stats.layoutReads ++; return 180; },
			get offsetWidth() { stats.layoutReads ++; return 180; },
			setAttribute( k, v ) { attrs.set( k, String( v ) ); },
			getAttribute( k ) { return attrs.get( k ) ?? null; },
			appendChild( child ) {

				child.parentNode = this;
				this.children.push( child );
				return child;

			},
			append( ...nodes ) { for ( const n of nodes ) this.appendChild( n ); },
			replaceChildren( ...nodes ) {

				this.children = [];
				for ( const n of nodes ) this.appendChild( n );

			},
			remove() {

				if ( ! this.parentNode ) return;
				const idx = this.parentNode.children.indexOf( this );
				if ( idx >= 0 ) this.parentNode.children.splice( idx, 1 );
				this.parentNode = null;

			},
			querySelector( sel ) {

				if ( sel === '.wp-diamond' ) return this._wpDiamond || ( this._wpDiamond = makeElement( 'path' ) );
				if ( sel === '.wp-arrow' ) return this._wpArrow || ( this._wpArrow = makeElement( 'path' ) );
				return findInTree( this, sel );

			},
			querySelectorAll( sel ) {

				return findAllInTree( this, sel );

			},
			closest() { return null; }
		};

		if ( tag === 'canvas' ) {

			el._ctx = createMockContext( el );
			el.getContext = () => el._ctx;
			canvases.push( el );

		}

		el.ownerDocument = doc;
		return el;

	}

	function matchesSimple( node, sel ) {

		if ( sel.startsWith( '.' ) ) {

			const cls = sel.slice( 1 );
			return node.className.split( /\s+/ ).includes( cls ) || node.classList.contains( cls );

		}

		if ( sel.startsWith( '#' ) ) return node.id === sel.slice( 1 );
		return node.tagName === sel.toUpperCase();

	}

	function findInTree( node, sel ) {

		for ( const child of node.children ) {

			if ( matchesSimple( child, sel ) ) return child;
			const found = findInTree( child, sel );
			if ( found ) return found;

		}

		return null;

	}

	function findAllInTree( node, sel, out = [] ) {

		for ( const child of node.children ) {

			if ( matchesSimple( child, sel ) ) out.push( child );
			findAllInTree( child, sel, out );

		}

		return out;

	}

	class MockResizeObserver {

		constructor( cb ) {

			this.cb = cb;
			this.targets = new Set();
			observers.push( this );

		}

		observe( target ) { this.targets.add( target ); }
		unobserve( target ) { this.targets.delete( target ); }
		disconnect() { this.targets.clear(); }
		trigger( target, width, height = width ) {

			if ( ! this.targets.has( target ) ) return;
			this.cb( [ {
				target,
				borderBoxSize: [ { inlineSize: width, blockSize: height } ],
				contentRect: { width, height }
			} ] );

		}

	}

	const view = {
		innerWidth: width,
		innerHeight: height,
		devicePixelRatio: dpr,
		ResizeObserver: MockResizeObserver,
		addEventListener: ( type, fn, opts ) => addListener( listeners, type, fn, opts ),
		dispatch: ( type, event ) => dispatch( listeners, type, event )
	};

	let rulerReadout = null;
	const doc = {
		defaultView: view,
		documentElement: { dataset: {} },
		head: null,
		createElement: tag => makeElement( tag ),
		getElementById: id => byId.get( id ) || null,
		querySelector: sel => sel === '#scale-ruler .sr-readout' ? rulerReadout : null,
		addEventListener: ( type, fn, opts ) => addListener( docListeners, type, fn, opts ),
		dispatch: ( type, event ) => dispatch( docListeners, type, event )
	};
	doc.head = makeElement( 'head' );
	rulerReadout = makeElement( 'span' );
	rulerReadout.className = 'sr-readout';
	const controlsEl = makeElement( 'div' );
	controlsEl.id = 'flight-controls';
	controlsEl.getBoundingClientRect = () => controlsRect || { left: width - 520, top: height - 110, right: width - 66, bottom: height - 16, width: 454, height: 94 };
	byId.set( 'flight-controls', controlsEl );
	const root = makeElement( 'aside' );
	root.id = 'flight-hud';
	byId.set( 'flight-hud', root );

	return {
		doc, view, root, controlsEl, rulerReadout, observers, canvases, stats,
		findAll: sel => findAllInTree( root, sel ),
		find: sel => findInTree( root, sel ),
		triggerResize( target, w, h ) {

			for ( const obs of observers ) obs.trigger( target, w, h );

		}
	};

}

describe( 'Minimap relief transform, rebake pacing, caching and planet switch', () => {

	it( 'maps baked world landmarks to exact north-up pixels under combined move and northYaw drift', () => {

		const mapRadius = 1500;
		const discRadius = 87;
		const overscan = 1.8;
		const cases = [
			{ anchor: { x: 0, z: 0, northYaw: 0, radius: mapRadius }, state: { x: 50, z: 0, northYaw: Math.PI / 2 }, landmark: { x: 0, z: - 100 } },
			{ anchor: { x: 400, z: - 300, northYaw: - 0.6, radius: mapRadius }, state: { x: 750, z: 120, northYaw: 1.15 }, landmark: { x: 1050, z: - 480 } },
			{ anchor: { x: - 200, z: 500, northYaw: 3.1, radius: mapRadius }, state: { x: - 120, z: 620, northYaw: - 3.05 }, landmark: { x: 300, z: 900 } }
		];

		for ( const { anchor, state, landmark } of cases ) {

			// Landmark coordinate inside the baked texture (centered at anchor, north = anchor.northYaw).
			const baked = worldToNorthUp( landmark.x - anchor.x, landmark.z - anchor.z, anchor.northYaw );
			const cx = ( baked.east / mapRadius ) * discRadius;
			const cy = - ( baked.north / mapRadius ) * discRadius;

			// Apply canvas transform: translate(offsetX, offsetY) then rotate(rotation).
			const xf = reliefDrawTransform( state, anchor, mapRadius, discRadius, overscan );
			const cosR = Math.cos( xf.rotation );
			const sinR = Math.sin( xf.rotation );
			const drawnX = xf.offsetX + cx * cosR - cy * sinR;
			const drawnY = xf.offsetY + cx * sinR + cy * cosR;

			// Ground-truth pixel directly from worldToNorthUp in the ship's current frame.
			const expected = worldToNorthUp( landmark.x - state.x, landmark.z - state.z, state.northYaw );
			const expectedX = ( expected.east / mapRadius ) * discRadius;
			const expectedY = - ( expected.north / mapRadius ) * discRadius;

			near( drawnX, expectedX, 1e-9, 'landmark X' );
			near( drawnY, expectedY, 1e-9, 'landmark Y' );

		}

	} );

	it( 'scales rebake share and forward lead to make high-speed rebakes rarer without clipping overscan', () => {

		const lowShare = mapRebakeShare( 0, 1500 );
		const boostShare = mapRebakeShare( 792, 1500 );
		assert( lowShare >= 0.4, 'stationary share should be at least 0.40 with 1.8x overscan' );
		assert( boostShare > lowShare, 'boost speed should delay rebake share further' );
		assert( boostShare > 0.5, 'boost share should be > 0.50 (vs old 0.22)' );

		// Even during a 16-frame bake at 60 fps (~0.27 s), travel stays well inside 0.80 overscan margin.
		const travelDuringBake = ( 792 / 1500 ) * ( 16 / 60 );
		assert( boostShare + travelDuringBake < 0.8, 'rebake must finish before hitting overscan edge' );

		// Forward lead stays zero when stationary and bounded at speed.
		assert.equal( mapBakeLead( 0, 1500 ), 0 );
		const lead = mapBakeLead( 792, 1500 );
		assert( lead > 150 && lead <= 1500 * 0.25 );

	} );

	it( 'avoids layout reads, clears relief on planet change, caches static bezel, draws one trail path, and avoids shadowBlur', () => {

		const env = createMockHudEnv( { width: 1600, height: 900, dpr: 2 } );
		const hud = createFlightHud( { root: env.root, pilot: { held: () => new Set(), device: () => 'keyboard' } } );
		hud.show( true );

		const mapFrame = env.find( '.fhud-map-frame' );
		const mapCanvas = env.find( '.fhud-map-canvas' );
		const mapCtx = mapCanvas._ctx;
		// Offscreen canvases created in order: mapCanvas, frontCanvas, backCanvas, overlayCanvas.
		const [ , frontCanvas, backCanvas, overlayCanvas ] = env.canvases;

		env.triggerResize( mapFrame, 180, 180 );
		assert.equal( env.stats.layoutReads, 0 );

		const planetA = { id: 'earth' };
		const planetB = { id: 'mars' };
		let sampleCalls = 0;
		const makeSampler = elev => ( {
			wet: false,
			surface: 'rock',
			baseRgb: [ 140, 120, 110 ],
			revision: 1,
			heightAt() { sampleCalls ++; return elev; }
		} );
		const samplerA = makeSampler( 250 );
		const samplerB = makeSampler( 900 );

		// Run 25 frames on Planet A while moving so trail builds up and initial bake finishes.
		for ( let f = 0; f < 25; f ++ ) {

			hud.update( {
				mode: 'flight',
				space: false,
				hasGround: true,
				worldKey: planetA,
				worldName: 'Earth',
				altitude: 200,
				depth: 0,
				speed: 180,
				topSpeed: 320,
				time: f * 0.1,
				x: f * 18,
				z: - f * 6,
				northYaw: f * 0.002,
				bearing: 0.4,
				planetRadius: 6371000,
				sunUp: 0.8,
				sunEast: 0.5,
				sunNorth: 0.2,
				sampler: samplerA
			} );

		}

		// Zero layout reads during update() frames, and zero shadowBlur ever.
		assert.equal( env.stats.layoutReads, 0, 'update() must never read layout properties' );
		assert.equal( env.stats.shadowBlurNonZero, 0, 'minimap must never use shadowBlur' );
		assert.equal( mapCanvas.width, 360 );

		// Static overlay built only once while size, DPR and mapRadius stayed constant.
		const overlayClears = overlayCanvas._ctx.ops.filter( op => op[ 0 ] === 'clearRect' ).length;
		assert.equal( overlayClears, 1, 'static bezel overlay should be cached across frames' );

		// Inspect the last frame on mapCtx: translate comes before rotate for relief,
		// zero per-frame radial gradients or fillText, and trail uses a single stroke.
		mapCtx.ops.length = 0;
		hud.update( {
			mode: 'flight',
			space: false,
			hasGround: true,
			worldKey: planetA,
			worldName: 'Earth',
			altitude: 200,
			depth: 0,
			speed: 180,
			topSpeed: 320,
			time: 2.6,
			x: 470,
			z: - 160,
			northYaw: 0.05,
			bearing: 0.4,
			planetRadius: 6371000,
			sunUp: 0.8,
			sunEast: 0.5,
			sunNorth: 0.2,
			sampler: samplerA
		} );

		assert.equal( mapCtx.ops.filter( op => op[ 0 ] === 'createRadialGradient' ).length, 0, 'vignette gradient should come from cached overlay' );
		assert.equal( mapCtx.ops.filter( op => op[ 0 ] === 'fillText' ).length, 0, 'N and scale text should come from cached overlay' );

		// Verify relief transform order: translate before rotate, rotation === anchor.northYaw - state.northYaw.
		const reliefDrawIdx = mapCtx.ops.findIndex( op => op[ 0 ] === 'drawImage' && ( op[ 1 ] === frontCanvas || op[ 1 ] === backCanvas ) );
		assert( reliefDrawIdx >= 2, 'relief canvas should be drawn' );
		assert.equal( mapCtx.ops[ reliefDrawIdx - 2 ][ 0 ], 'translate', 'translate must precede rotate for relief' );
		assert.equal( mapCtx.ops[ reliefDrawIdx - 1 ][ 0 ], 'rotate', 'rotate must follow translate for relief' );
		near( mapCtx.ops[ reliefDrawIdx - 1 ][ 1 ], 0 - 0.05, 1e-9, 'relief rotation should be anchor.northYaw - state.northYaw' );

		// With 26 trail points, total strokes on mapCtx should be tiny (1 trail + 1 heading guide + 1 ship triangle = 3).
		const strokeCount = mapCtx.ops.filter( op => op[ 0 ] === 'stroke' ).length;
		assert( strokeCount <= 4, `expected single-path trail (<= 4 total strokes), got ${ strokeCount }` );

		// Switching to Planet B must clear the front/back relief canvases before progressive sweep begins.
		frontCanvas._ctx.ops.length = 0;
		backCanvas._ctx.ops.length = 0;
		hud.update( {
			mode: 'flight',
			space: false,
			hasGround: true,
			worldKey: planetB,
			worldName: 'Mars',
			altitude: 200,
			depth: 0,
			speed: 0,
			topSpeed: 320,
			time: 2.7,
			x: 0,
			z: 0,
			northYaw: 0,
			bearing: 0,
			planetRadius: 3390000,
			sunUp: 0.8,
			sunEast: 0.5,
			sunNorth: 0.2,
			sampler: samplerB
		} );

		const clearedFront = frontCanvas._ctx.ops.some( op => op[ 0 ] === 'clearRect' && op[ 3 ] === 128 && op[ 4 ] === 128 );
		const clearedBack = backCanvas._ctx.ops.some( op => op[ 0 ] === 'clearRect' && op[ 3 ] === 128 && op[ 4 ] === 128 );
		assert( clearedFront && clearedBack, 'planet switch must clear cached relief canvases' );

		// Verify high-speed boost (792 m/s at 200 m altitude, mapRadius 1500 m) bakes far less than half of frames.
		// Finish initial Mars bake first (15 remaining frames), then measure 120 frames (2 s at 60 fps).
		for ( let f = 0; f < 15; f ++ ) {

			hud.update( {
				mode: 'flight', space: false, hasGround: true, worldKey: planetB, worldName: 'Mars',
				altitude: 200, depth: 0, speed: 0, topSpeed: 792, time: 3 + f * 0.016,
				x: 0, z: 0, northYaw: 0, bearing: 0, planetRadius: 3390000,
				sunUp: 0.8, sunEast: 0.5, sunNorth: 0.2, sampler: samplerB
			} );

		}

		let bakingFrames = 0;
		for ( let f = 0; f < 120; f ++ ) {

			const before = sampleCalls;
			const t = 4 + ( f + 1 ) / 60;
			hud.update( {
				mode: 'flight', space: false, hasGround: true, worldKey: planetB, worldName: 'Mars',
				altitude: 200, depth: 0, speed: 792, topSpeed: 792, boost: true, time: t,
				x: ( f + 1 ) * ( 792 / 60 ), z: 0, northYaw: 0, bearing: Math.PI / 2, planetRadius: 3390000,
				sunUp: 0.8, sunEast: 0.5, sunNorth: 0.2, sampler: samplerB
			} );
			if ( sampleCalls > before ) bakingFrames ++;

		}

		assert( bakingFrames <= 40, `expected <= 40 baking frames out of 120 at 792 m/s boost, got ${ bakingFrames }` );
		hud.dispose();

	} );

} );

describe( 'Altitude tape caching and Help keycap highlighting', () => {

	it( 'skips altitude tape DOM writes when reading and depth state have not changed', () => {

		const env = createMockHudEnv();
		const hud = createFlightHud( { root: env.root, pilot: { held: () => new Set(), device: () => 'keyboard' } } );
		hud.show( true );

		const state = {
			mode: 'flight', space: false, hasGround: false, worldName: 'Earth',
			altitude: 250, depth: 0, speed: 0, topSpeed: 320, time: 1
		};
		hud.update( state );

		const ticks = env.findAll( '.fhud-alt-tick' );
		const labels = env.findAll( '.fhud-alt-tick-label' );
		const totalWrites = () => ticks.reduce( ( s, n ) => s + n.style.writes + n.writes.hidden + n.classList.writes, 0 ) +
			labels.reduce( ( s, n ) => s + n.writes.text + n.style.writes, 0 );

		const afterFirst = totalWrites();
		assert( afterFirst > 0, 'first update should populate tape ticks' );

		for ( let i = 0; i < 10; i ++ ) hud.update( { ...state, time: 2 + i } );
		assert.equal( totalWrites(), afterFirst, 'stationary frames must not rewrite altitude tape DOM nodes' );

		hud.update( { ...state, altitude: 275, time: 20 } );
		assert( totalWrites() > afterFirst, 'changing altitude must update tape ticks' );

		const beforeDepth = totalWrites();
		hud.update( { ...state, altitude: 0, depth: 45, time: 21 } );
		assert( totalWrites() > beforeDepth, 'switching to underwater depth must update tape ticks' );
		assert.equal( env.find( '.fhud-alt-label' ).textContent, 'Depth' );

		hud.dispose();

	} );

	it( 'lights the ? Help keycap only for Question and never for unshifted Slash', () => {

		const env = createMockHudEnv();
		const pilotCodes = new Set();
		const hud = createFlightHud( { root: env.root, pilot: { held: () => pilotCodes, device: () => 'keyboard' } } );
		hud.show( true );

		const baseState = {
			mode: 'flight', space: false, hasGround: false, worldName: 'Earth',
			altitude: 100, depth: 0, speed: 0, topSpeed: 320, time: 1
		};
		hud.update( baseState );

		const kbds = env.findAll( '.fhud-kbd' );
		const helpKbd = kbds.find( el => el.textContent === '?' );
		assert( helpKbd, 'Help keycap should be rendered' );
		assert.equal( helpKbd.classList.contains( 'active' ), false );

		// Unshifted '/' must never light '?'.
		env.view.dispatch( 'keydown', { key: '/', code: 'Slash', shiftKey: false } );
		hud.update( baseState );
		assert.equal( helpKbd.classList.contains( 'active' ), false, 'unshifted / must not light Help keycap' );
		env.view.dispatch( 'keyup', { key: '/', code: 'Slash', shiftKey: false } );

		// Even if pilot.held() reports raw 'Slash', '?' must stay unlit.
		pilotCodes.add( 'Slash' );
		hud.update( baseState );
		assert.equal( helpKbd.classList.contains( 'active' ), false, 'raw Slash in pilot.held() must not light Help keycap' );
		pilotCodes.clear();

		// '?' (Question) via keyboard lights the Help keycap, including on ISO layouts where '?' is not Slash.
		env.view.dispatch( 'keydown', { key: '?', code: 'Minus', shiftKey: true } );
		hud.update( baseState );
		assert.equal( helpKbd.classList.contains( 'active' ), true, '? keydown should light Help keycap' );

		// Releasing Shift before the ISO '?' key sends a non-'?' key on keyup; Help keycap must still clear.
		env.view.dispatch( 'keyup', { key: 'ß', code: 'Minus', shiftKey: false } );
		hud.update( baseState );
		assert.equal( helpKbd.classList.contains( 'active' ), false, 'ISO keyup must clear Help keycap' );

		// 'Question' from pilot.held() also lights the Help keycap.
		pilotCodes.add( 'Question' );
		hud.update( baseState );
		assert.equal( helpKbd.classList.contains( 'active' ), true, 'Question in pilot.held() should light Help keycap' );
		pilotCodes.clear();
		hud.update( baseState );
		assert.equal( helpKbd.classList.contains( 'active' ), false );

		hud.dispose();

	} );

} );

describe( 'HUD layout clearance across all required viewports', () => {

	function overlaps( a, b ) {

		return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

	}

	function boxFromRight( vw, right, width, top, height ) {

		return { left: vw - right - width, right: vw - right, top, bottom: top + height };

	}

	it( 'keeps altitude tape >= 12 px left of #scale-ruler and .sr-readout at every scale', () => {

		for ( const [ vw, rulerRight, anchorToReadout ] of [ [ 1600, 10, 49 ], [ 1080, 10, 49 ], [ 844, 10, 49 ], [ 390, 6, 39 ] ] ) {

			for ( const readoutWidth of [ 0, 52, 79, 106, 170 ] ) {

				const clear = rulerClearance( readoutWidth, vw );
				const altRight = rulerRight + clear;
				const rulerLeftFromRight = rulerRight + ( vw <= 720 ? 38 : 44 );
				const readoutLeftFromRight = rulerRight + anchorToReadout + readoutWidth;
				assert( altRight >= rulerLeftFromRight + 12, `vw=${ vw } readout=${ readoutWidth } must clear ruler by >=12 px` );
				if ( readoutWidth > 0 ) {

					assert( altRight >= readoutLeftFromRight + 12, `vw=${ vw } readout=${ readoutWidth } must clear readout by >=12 px` );

				}

			}

		}

	} );

	it( 'prevents overlaps across 390x844, 844x390, 1080x680 and 1600x900 for desktop and touch', () => {

		const scenarios = [
			{
				name: '1600x900 desktop planetary',
				vw: 1600, vh: 900, isTouch: false, readoutWidth: 80,
				controls: { left: 880, top: 790, right: 1534, bottom: 884, width: 654, height: 94 }
			},
			{
				name: '1600x900 desktop cosmic space',
				vw: 1600, vh: 900, isTouch: false, readoutWidth: 170,
				controls: { left: 950, top: 790, right: 1534, bottom: 884, width: 584, height: 94 }
			},
			{
				name: '1080x680 desktop wide 2-row controls',
				vw: 1080, vh: 680, isTouch: false, readoutWidth: 80,
				controls: { left: 360, top: 570, right: 1014, bottom: 664, width: 654, height: 94 }
			},
			{
				name: '1080x680 desktop narrow controls',
				vw: 1080, vh: 680, isTouch: false, readoutWidth: 80,
				controls: { left: 740, top: 616, right: 1014, bottom: 664, width: 274, height: 48 }
			},
			{
				name: '844x390 landscape non-touch wide controls',
				vw: 844, vh: 390, isTouch: false, readoutWidth: 80,
				controls: { left: 200, top: 280, right: 778, bottom: 374, width: 578, height: 94 }
			},
			{
				name: '844x390 landscape touch',
				vw: 844, vh: 390, isTouch: true, readoutWidth: 80,
				controls: { left: 160, top: 324, right: 690, bottom: 372, width: 530, height: 48 }
			},
			{
				name: '390x844 portrait non-touch scrollable strip',
				vw: 390, vh: 844, isTouch: false, readoutWidth: 70,
				controls: { left: 12, top: 786, right: 332, bottom: 832, width: 320, height: 46 }
			},
			{
				name: '390x844 portrait touch scrollable strip',
				vw: 390, vh: 844, isTouch: true, readoutWidth: 70,
				controls: { left: 12, top: 604, right: 332, bottom: 650, width: 320, height: 46 }
			}
		];

		for ( const s of scenarios ) {

			const layout = computeHudLayout( {
				viewportWidth: s.vw,
				viewportHeight: s.vh,
				readoutWidth: s.readoutWidth,
				controlsRect: s.controls,
				isTouch: s.isTouch
			} );

			const narrow = s.vw <= 720;
			const short = s.vh <= 480;
			const compact = narrow || s.vh <= 560;

			// Exact CSS boxes from webgpu_lights_galaxy.html and AsteriaFlightHud.js.
			const rulerRight = narrow ? 6 : 10;
			const rulerWidth = narrow ? 38 : 44;
			const rulerTop = narrow ? 144 : s.vh <= 650 ? 130 : 178;
			const rulerBottom = s.vh - ( s.isTouch ? 196 : 164 );
			const rulerBox = boxFromRight( s.vw, rulerRight, rulerWidth, rulerTop, Math.max( 60, rulerBottom - rulerTop ) );

			const readoutRightFromEdge = rulerRight + ( narrow ? 39 : 49 );
			const readoutBox = boxFromRight( s.vw, readoutRightFromEdge, s.readoutWidth, rulerTop + 40, 21 );

			const altHeight = short ? 120 : narrow ? 152 : compact ? 156 : 210;
			const altWidth = short ? 80 : narrow ? 82 : compact ? 84 : 92;
			const altCenterY = short ? s.vh * 0.42 : narrow ? s.vh * 0.38 : s.vh * 0.5;
			const altBox = boxFromRight( s.vw, layout.altRight, altWidth, altCenterY - altHeight * 0.5, altHeight );

			// Altitude tape must be >= 12 px clear of both ruler and readout and stay inside viewport.
			assert( altBox.left >= 0, `${ s.name }: altitude tape stays on-screen` );
			assert( rulerBox.left - altBox.right >= 12, `${ s.name }: altitude tape >= 12 px left of ruler` );
			assert( readoutBox.left - altBox.right >= 12, `${ s.name }: altitude tape >= 12 px left of readout` );

			const mapSize = short ? 100 : compact ? 132 : 180;
			const mapTop = short ? 10 : compact ? 12 : 20;
			const mapLeft = compact ? 14 : 24;
			const mapBox = { left: mapLeft, right: mapLeft + mapSize, top: mapTop, bottom: mapTop + mapSize + 12 };

			const statusLeft = compact ? 14 : 24;
			const statusWidth = compact ? 210 : 236;
			const statusHeight = short ? 66 : compact ? 88 : 102;
			const cssStatusBase = short ? ( s.vw <= 780 ? 74 : 12 ) : s.vw <= 780 ? 80 : 20;
			const cssTouchLift = short ? 152 : s.vw <= 780 ? 264 : 240;
			const statusBottomOffset = Math.max( s.isTouch ? cssTouchLift : cssStatusBase, layout.statusMinBottom );
			const statusBox = {
				left: statusLeft,
				right: statusLeft + statusWidth,
				top: s.vh - statusBottomOffset - statusHeight,
				bottom: s.vh - statusBottomOffset
			};

			const boxes = [
				[ 'ruler', rulerBox ],
				[ 'readout', readoutBox ],
				[ 'alt', altBox ],
				[ 'map', mapBox ],
				[ 'status', statusBox ],
				[ 'controls', s.controls ]
			];

			if ( layout.showHints ) {

				const hintsHeight = layout.hintsMaxWidth >= 600 ? 34 : 58;
				const hintsWidth = Math.min( layout.hintsMaxWidth, 616 );
				const availStart = layout.hintsLeft;
				const availEnd = s.vw - layout.hintsRight;
				const cx = ( availStart + availEnd ) * 0.5;
				const hintsBox = {
					left: cx - hintsWidth * 0.5,
					right: cx + hintsWidth * 0.5,
					top: s.vh - layout.hintsBottom - hintsHeight,
					bottom: s.vh - layout.hintsBottom
				};
				assert( hintsBox.left >= layout.hintsLeft - 1e-6, `${ s.name }: hints inside left bound` );
				assert( hintsBox.right <= s.vw - layout.hintsRight + 1e-6, `${ s.name }: hints inside right bound` );
				boxes.push( [ 'hints', hintsBox ] );

			}

			if ( s.isTouch ) {

				const stickSize = short ? 124 : 144;
				const stickBottom = short ? 10 : 18;
				boxes.push( [ 'touchStick', { left: 18, right: 18 + stickSize, top: s.vh - stickBottom - stickSize, bottom: s.vh - stickBottom } ] );

			}

			for ( let i = 0; i < boxes.length; i ++ ) {

				for ( let j = i + 1; j < boxes.length; j ++ ) {

					const [ nameA, boxA ] = boxes[ i ];
					const [ nameB, boxB ] = boxes[ j ];
					// Skip ruler vs readout (readout is attached to ruler).
					if ( ( nameA === 'ruler' && nameB === 'readout' ) || ( nameA === 'readout' && nameB === 'ruler' ) ) continue;
					assert( ! overlaps( boxA, boxB ), `${ s.name }: ${ nameA } ${ JSON.stringify( boxA ) } must not overlap ${ nameB } ${ JSON.stringify( boxB ) }` );

				}

			}

		}

	} );

	it( 'updates HUD clearance CSS variables via ResizeObserver without per-frame layout reads', () => {

		const env = createMockHudEnv( {
			width: 1080,
			height: 680,
			controlsRect: { left: 380, top: 570, right: 1014, bottom: 664, width: 634, height: 94 }
		} );
		const hud = createFlightHud( { root: env.root, pilot: { held: () => new Set(), device: () => 'keyboard' } } );
		hud.show( true );

		const altEl = env.find( '.fhud-alt' );
		const hintsEl = env.find( '.fhud-hints' );

		// Wide readout ("93 billion light-years") widens --fhud-ruler-clear automatically.
		env.triggerResize( env.rulerReadout, 170, 21 );
		assert.equal( altEl.style.getPropertyValue( '--fhud-ruler-clear' ), '240px' );

		// Wide controls at 1080x680 lift key hints above #flight-controls.
		env.triggerResize( env.controlsEl, 634, 94 );
		assert.equal( hintsEl.style.getPropertyValue( '--fhud-hints-bottom' ), '122px' );
		assert.equal( env.stats.layoutReads, 0 );

		hud.dispose();

	} );

	it( 'creates the docked #flight-scan button with radar sweep, visibility rules and K hint', () => {

		const env = createMockHudEnv();
		let pendingTimer = null;
		let reducedMotion = false;
		env.view.matchMedia = query => ( { matches: query.includes( 'prefers-reduced-motion' ) && reducedMotion } );
		env.view.setTimeout = ( fn, ms ) => {

			pendingTimer = { fn, ms };
			return 1;

		};

		env.view.clearTimeout = () => { pendingTimer = null; };

		const hud = createFlightHud( { root: env.root, pilot: { held: () => new Set(), device: () => 'keyboard' } } );
		hud.show( true );

		const scanBtn = env.find( '#flight-scan' );
		const scanDock = env.find( '.fhud-scan-dock' );
		assert( scanBtn, '#flight-scan button should exist' );
		assert( scanDock, '.fhud-scan-dock container should exist' );
		assert.equal( scanBtn.id, 'flight-scan' );
		assert.equal( scanBtn.type, 'button' );
		assert.equal( scanBtn.getAttribute( 'aria-haspopup' ), 'dialog' );
		assert.equal( scanBtn.getAttribute( 'aria-label' ), 'Scan planet' );
		assert.equal( scanBtn.title, 'Scan planet (K)' );
		assert.equal( scanBtn.getAttribute( 'aria-keyshortcuts' ), 'K' );
		assert.match( scanBtn.innerHTML, /<svg / );

		const sampler = { wet: false, surface: 'rock', baseRgb: [ 120, 110, 100 ], revision: 1, heightAt: () => 0 };
		const base = {
			mode: 'flight', space: false, hasGround: true, worldKey: 'earth', worldName: 'Earth',
			altitude: 200, depth: 0, speed: 50, topSpeed: 320, time: 1,
			x: 0, z: 0, northYaw: 0, bearing: 0, planetRadius: 6371000,
			sunUp: 0.8, sunEast: 0.5, sunNorth: 0.2, sampler
		};

		// Visible in flight, ascent and space; hidden in micro and when no dial is showing.
		hud.update( base );
		assert.equal( scanDock.hidden, false, 'scan dock shows when minimap shows in flight' );
		hud.update( { ...base, mode: 'ascent', time: 2 } );
		assert.equal( scanDock.hidden, false, 'scan dock stays visible in ascent mode' );
		hud.update( { ...base, mode: 'space', space: true, hasGround: false, sampler: null, time: 3 } );
		assert.equal( scanDock.hidden, false, 'scan dock shows on the compact space chart' );
		hud.update( { ...base, mode: 'micro', hasGround: false, sampler: null, time: 4 } );
		assert.equal( scanDock.hidden, true, 'scan dock hides in micro mode' );
		hud.update( { ...base, mode: 'flight', hasGround: false, sampler: null, time: 5 } );
		assert.equal( scanDock.hidden, true, 'scan dock hides when minimap and chart are both hidden' );
		env.root.classList.add( 'chart-open' );
		hud.update( { ...base, mode: 'flight', hasGround: false, sampler: null, time: 6 } );
		assert.equal( scanDock.hidden, false, 'scan dock shows when nav chart is swapped in' );
		env.root.classList.remove( 'chart-open' );

		// Sweep runs ~700 ms then invokes callback and cleans up.
		hud.update( { ...base, time: 7 } );
		let opened = 0;
		scanBtn._sweep( () => opened ++ );
		assert.equal( scanDock.classList.contains( 'scanning' ), true );
		assert.equal( pendingTimer?.ms, 700 );
		assert.equal( opened, 0 );
		pendingTimer.fn();
		assert.equal( scanDock.classList.contains( 'scanning' ), false );
		assert.equal( opened, 1 );

		// Reduced motion skips the sweep and opens immediately.
		reducedMotion = true;
		pendingTimer = null;
		scanBtn._sweep( () => opened ++ );
		assert.equal( scanDock.classList.contains( 'scanning' ), false );
		assert.equal( pendingTimer, null );
		assert.equal( opened, 2 );

		// Key hint includes K Scan planet when canScan is set.
		const ascentHints = keyHintsForMode( 'ascent', { canScan: true } );
		const scanHint = ascentHints.find( h => h.label === 'Scan planet' );
		assert( scanHint, 'ascent hints should include Scan planet' );
		assert.deepEqual( scanHint.keys, [ { label: 'K', codes: [ 'KeyK' ] } ] );

		hud.dispose();

	} );

} );
