// Headless unit tests for AsteriaPilot, AsteriaSound volume helpers and AsteriaHelp shortcuts.
// Run with: node --test test/e2e/asteria-pilot.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
	STICK_DEADZONE,
	TRIGGER_DEADZONE,
	TAP_HOLD_MS,
	PILOT_BINDINGS,
	responseCurve,
	shapeStick,
	shapeTrigger,
	isGamepadNeutral,
	createGamepadArmer,
	createKeyHold,
	readGamepad,
	createPilot
} from '../../examples/jsm/asteria/AsteriaPilot.js';
import { clampVolume, rampGain, createFlightAudio } from '../../examples/jsm/asteria/AsteriaSound.js';
import { formatShortcutTokens, readPageShortcuts, createHelp } from '../../examples/jsm/asteria/AsteriaHelp.js';

function near( actual, expected, tolerance = 1e-9, message = '' ) {

	assert( Math.abs( actual - expected ) <= tolerance, `${ message } expected ${ expected }, got ${ actual }` );

}

function makePad( { index = 0, axes = [ 0, 0, 0, 0 ], buttons = {} } = {} ) {

	const list = Array.from( { length: 16 }, () => ( { pressed: false, value: 0 } ) );
	for ( const [ i, spec ] of Object.entries( buttons ) ) {

		if ( typeof spec === 'boolean' ) list[ Number( i ) ] = { pressed: spec, value: spec ? 1 : 0 };
		else if ( typeof spec === 'number' ) list[ Number( i ) ] = { pressed: spec > 0.5, value: spec };
		else list[ Number( i ) ] = { pressed: Boolean( spec.pressed ), value: spec.value ?? ( spec.pressed ? 1 : 0 ) };

	}

	return { index, connected: true, mapping: 'standard', axes, buttons: list };

}

// Lightweight DOM stub so createPilot can be exercised end-to-end without a browser.
function createFakeTarget() {

	const map = new Map();
	return {
		style: {
			touchAction: '',
			setProperty( name, value ) {

				this[ name ] = value;

			}
		},
		dataset: {},
		hidden: false,
		disabled: false,
		attributes: new Map(),
		classes: new Set(),
		clicked: 0,
		rect: { left: 0, top: 0, width: 140, height: 140, bottom: 140, right: 140 },
		captures: new Set(),
		classList: {
			toggle( name, force ) {

				if ( force === undefined ) {

					if ( this._set.has( name ) ) this._set.delete( name );
					else this._set.add( name );

				} else if ( force ) this._set.add( name );
				else this._set.delete( name );

			},
			add( name ) {

				this._set.add( name );

			},
			remove( name ) {

				this._set.delete( name );

			},
			contains( name ) {

				return this._set.has( name );

			},
			_set: null
		},
		setAttribute( name, value ) {

			this.attributes.set( name, String( value ) );

		},
		getAttribute( name ) {

			return this.attributes.get( name ) ?? null;

		},
		getBoundingClientRect() {

			return this.rect;

		},
		setPointerCapture( id ) {

			this.captures.add( id );

		},
		hasPointerCapture( id ) {

			return this.captures.has( id );

		},
		releasePointerCapture( id ) {

			this.captures.delete( id );

		},
		click() {

			this.clicked ++;
			this.onclick?.();

		},
		closest() {

			return null;

		},
		querySelector() {

			return null;

		},
		addEventListener( type, fn, opts ) {

			if ( ! map.has( type ) ) map.set( type, [] );
			map.get( type ).push( fn );
			opts?.signal?.addEventListener( 'abort', () => {

				const list = map.get( type );
				if ( ! list ) return;
				const idx = list.indexOf( fn );
				if ( idx >= 0 ) list.splice( idx, 1 );

			} );

		},
		dispatch( type, event = {} ) {

			event.type = type;
			event.target ??= this;
			event.preventDefault ??= () => {

				event.defaultPrevented = true;

			};
			event.stopPropagation ??= () => {};
			event.stopImmediatePropagation ??= () => {

				event._stoppedImmediate = true;

			};
			if ( ( type === 'pointerup' || type === 'pointercancel' || type === 'lostpointercapture' ) && event.pointerId !== undefined ) {

				this.captures.delete( event.pointerId );

			}

			for ( const fn of [ ...( map.get( type ) || [] ) ] ) {

				fn( event );
				if ( event._stoppedImmediate ) break;

			}

		}
	};

}

function createFakeEnvironment( { coarse = false } = {} ) {

	const initTarget = target => {

		target.classList._set = target.classes;
		return target;

	};

	const view = initTarget( createFakeTarget() );
	view.matchMedia = query => ( {
		matches: query === '(pointer: coarse)' ? coarse : query === '(pointer: fine)' ? ! coarse : false
	} );

	const elements = new Map();
	const register = ( id, rect ) => {

		const el = initTarget( createFakeTarget() );
		el.id = id;
		if ( rect ) el.rect = rect;
		elements.set( id, el );
		return el;

	};

	const stick = register( 'touch-stick', { left: 20, top: 500, width: 140, height: 140, right: 160, bottom: 640 } );
	const thrust = register( 'touch-thrust', { left: 900, top: 480, width: 52, height: 156, right: 952, bottom: 636 } );
	const rise = register( 'rise' );
	const dive = register( 'dive' );
	const boost = register( 'touch-boost' );
	const hud = register( 'flight-hud' );
	hud.dataset.mode = 'flight';
	const cameraButton = register( 'flight-camera' );
	const touchdownButton = register( 'touchdown' );
	const manualButton = register( 'manual' );
	manualButton.hidden = true;
	const submergeButton = register( 'submerge' );
	const lookButton = register( 'flight-look' );
	lookButton.setAttribute( 'aria-pressed', 'false' );
	const orbitButton = register( 'orbit' );
	const lowOrbitButton = register( 'flight-low-orbit' );
	const chartButton = register( 'flight-chart' );
	const helpButton = register( 'flight-help-button' );

	const doc = initTarget( createFakeTarget() );
	doc.defaultView = view;
	doc.documentElement = { dataset: {} };
	doc.pointerLockElement = null;
	doc.openDialog = null;
	doc.getElementById = id => elements.get( id ) || null;
	doc.querySelector = selector => selector === 'dialog[open]' ? doc.openDialog : null;

	const canvas = initTarget( createFakeTarget() );
	canvas.ownerDocument = doc;
	canvas.rect = { left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700 };

	return {
		view, doc, canvas,
		elements: {
			stick, thrust, rise, dive, boost, hud, cameraButton, touchdownButton,
			manualButton, submergeButton, lookButton, orbitButton, lowOrbitButton, chartButton, helpButton
		}
	};

}

describe( 'dead zone and cubic response curve', () => {

	it( 'uses the 0.13 stick dead zone and n * (0.56 + 0.44 n^2) curve', () => {

		assert.equal( STICK_DEADZONE, 0.13 );
		assert.deepEqual( shapeStick( 0, 0 ), { x: 0, y: 0 } );
		assert.deepEqual( shapeStick( 0.13, 0 ), { x: 0, y: 0 } );
		assert.deepEqual( shapeStick( - 0.129, 0 ), { x: 0, y: 0 } );
		assert.deepEqual( shapeStick( 0.09, 0.09 ), { x: 0, y: 0 }, 'diagonal within radial dead zone stays zero' );

		near( responseCurve( 0 ), 0 );
		near( responseCurve( 0.5 ), 0.5 * ( 0.56 + 0.44 * 0.25 ) );
		near( responseCurve( 1 ), 1 );
		near( responseCurve( - 0.5 ), - 0.5 * ( 0.56 + 0.44 * 0.25 ) );

		// Midpoint past dead zone: n = (0.565 - 0.13) / 0.87 = 0.5 -> 0.335
		const mid = shapeStick( 0.565, 0 );
		near( mid.x, 0.335, 1e-9, 'half deflection X' );
		near( mid.y, 0 );

		// Full deflection clamps cleanly to unit magnitude even diagonally.
		const full = shapeStick( 1, 0 );
		near( full.x, 1 );
		near( full.y, 0 );

		const diag = shapeStick( 1, 1 );
		near( Math.hypot( diag.x, diag.y ), 1, 1e-9, 'diagonal clamped to unit circle' );
		near( diag.x, Math.SQRT1_2, 1e-9 );
		near( diag.y, Math.SQRT1_2, 1e-9 );

		assert.deepEqual( shapeStick( NaN, 0.5 ), { x: 0, y: 0 } );

	} );

	it( 'uses the 0.04 trigger dead zone', () => {

		assert.equal( TRIGGER_DEADZONE, 0.04 );
		assert.equal( shapeTrigger( 0 ), 0 );
		assert.equal( shapeTrigger( 0.04 ), 0 );
		assert.equal( shapeTrigger( - 0.5 ), 0 );
		assert.equal( shapeTrigger( NaN ), 0 );
		near( shapeTrigger( 0.52 ), 0.5, 1e-9 );
		near( shapeTrigger( 1 ), 1, 1e-9 );
		near( shapeTrigger( 1.5 ), 1, 1e-9 );

	} );

} );

describe( 'gamepad neutral arming', () => {

	it( 'ignores a gamepad until every stick, trigger and button reads neutral', () => {

		const armer = createGamepadArmer();
		const tiltedStick = makePad( { axes: [ 0.35, 0, 0, 0 ] } );
		const diagonalLeft = makePad( { axes: [ 0.1, - 0.1, 0, 0 ] } );
		const diagonalRight = makePad( { axes: [ 0, 0, 0.1, 0.1 ] } );
		const nanAxis = makePad( { axes: [ NaN, 0, 0, 0 ] } );
		const nanButton = makePad( { buttons: { 7: { pressed: false, value: NaN } } } );
		const pulledTrigger = makePad( { buttons: { 7: 0.2 } } );
		const heldButton = makePad( { buttons: { 0: true } } );
		const neutral = makePad( { axes: [ 0.08, - 0.08, 0.05, 0 ], buttons: { 7: 0.03 } } );

		assert.equal( isGamepadNeutral( tiltedStick ), false );
		assert.equal( isGamepadNeutral( diagonalLeft ), false, 'diagonal outside radial dead zone must not arm' );
		assert.equal( isGamepadNeutral( diagonalRight ), false, 'right-stick diagonal outside radial dead zone must not arm' );
		assert.equal( isGamepadNeutral( nanAxis ), false, 'non-finite axis must not arm' );
		assert.equal( isGamepadNeutral( nanButton ), false, 'non-finite trigger value must not arm' );
		assert.equal( isGamepadNeutral( pulledTrigger ), false );
		assert.equal( isGamepadNeutral( heldButton ), false );
		assert.equal( isGamepadNeutral( neutral ), true );

		assert.equal( armer.check( tiltedStick ), false );
		assert.equal( armer.check( pulledTrigger ), false );
		assert.equal( armer.check( heldButton ), false );
		assert.equal( armer.isArmed( 0 ), false );

		// One neutral reading arms the controller.
		assert.equal( armer.check( neutral ), true );
		assert.equal( armer.isArmed( 0 ), true );

		// Subsequent deflections pass through once armed.
		assert.equal( armer.check( tiltedStick ), true );

		// Resetting on blur or refocus disarms until neutral again.
		armer.reset();
		assert.equal( armer.isArmed( 0 ), false );
		assert.equal( armer.check( tiltedStick ), false );
		assert.equal( armer.check( neutral ), true );
		assert.equal( armer.isArmed( 0 ), true );

	} );

} );

describe( '50 ms minimum key tap hold', () => {

	it( 'holds short taps for 50 ms and releases long holds immediately', () => {

		assert.equal( TAP_HOLD_MS, 50 );
		let now = 1000;
		const hold = createKeyHold( { now: () => now } );

		// Quick 10 ms tap stays active until 1050 ms.
		hold.press( 'KeyW' );
		now = 1010;
		hold.release( 'KeyW' );
		assert.equal( hold.has( 'KeyW' ), true );
		assert.equal( hold.held().has( 'KeyW' ), true );

		now = 1049;
		assert.equal( hold.has( 'KeyW' ), true );
		assert.equal( hold.held().has( 'KeyW' ), true );

		now = 1050;
		assert.equal( hold.has( 'KeyW' ), false );
		assert.equal( hold.held().has( 'KeyW' ), false );

		// Normal hold longer than 50 ms ends immediately on keyup.
		hold.press( 'Space' );
		now = 1200;
		assert.equal( hold.has( 'Space' ), true );
		hold.release( 'Space' );
		assert.equal( hold.has( 'Space' ), false );

		// Clear drops active tap holds right away.
		hold.press( 'KeyF' );
		now = 1210;
		hold.release( 'KeyF' );
		assert.equal( hold.has( 'KeyF' ), true );
		hold.clear();
		assert.equal( hold.has( 'KeyF' ), false );

	} );

	it( 'expires tap holds in simulated time even when wall clock barely advances', () => {

		const hold = createKeyHold( { now: () => 1000 } );

		// A quick tap stays active until 50 ms of simulated time has stepped.
		hold.press( 'ArrowUp' );
		hold.release( 'ArrowUp' );
		assert.equal( hold.has( 'ArrowUp' ), true );
		hold.step( 40 );
		assert.equal( hold.has( 'ArrowUp' ), true );
		hold.step( 10 );
		assert.equal( hold.has( 'ArrowUp' ), false );
		assert.equal( hold.held().has( 'ArrowUp' ), false );

		// A key held through >= 50 ms of simulated time ends immediately on release.
		hold.press( 'ArrowUp' );
		hold.step( 850 );
		assert.equal( hold.has( 'ArrowUp' ), true );
		hold.release( 'ArrowUp' );
		assert.equal( hold.has( 'ArrowUp' ), false );

	} );

} );

describe( 'gamepad mapping and held() codes', () => {

	it( 'maps standard gamepad inputs to flight controls and equivalent key codes', () => {

		const pad = makePad( {
			axes: [ 0.75, - 0.5, 0, 0 ],
			buttons: { 0: true, 5: true, 7: 0.8, 14: true }
		} );
		const state = readGamepad( pad, 'flight' );
		assert( state.left.x > 0 );
		assert( state.left.y < 0 );
		assert( state.thrust > 0 );
		assert.equal( state.boost, true );
		assert.equal( state.lift, 1 );
		assert.equal( state.roll, - 1 );
		assert.equal( state.brake, false );

		for ( const code of [ 'ArrowRight', 'ArrowUp', 'KeyW', 'ShiftLeft', 'Space', 'KeyQ' ] ) {

			assert.equal( state.codes.has( code ), true, 'expected code ' + code );

		}

		const braking = readGamepad( makePad( { buttons: { 6: 0.5, 4: true, 9: true } } ), 'flight' );
		assert.equal( braking.brake, true );
		assert.equal( braking.lift, - 1 );
		assert.equal( braking.codes.has( 'KeyF' ), true );
		assert.equal( braking.codes.has( 'KeyX' ), true );
		assert.equal( braking.codes.has( 'Question' ), true );
		assert.equal( braking.codes.has( 'Slash' ), false );

	} );

	it( 'maps left stick to WASD movement in walk mode', () => {

		const pad = makePad( { axes: [ - 0.8, - 0.6, 0.5, 0 ] } );
		const state = readGamepad( pad, 'walk' );
		assert.equal( state.codes.has( 'KeyA' ), true );
		assert.equal( state.codes.has( 'KeyW' ), true );
		assert.equal( state.codes.has( 'ArrowRight' ), true );
		assert.equal( state.brake, false );
		assert.equal( state.roll, 0 );

	} );

} );

describe( 'createPilot integration', () => {

	it( 'tracks held(), device(), dataset.input, tap hold, neutral arming and multi-touch pads', () => {

		let now = 500;
		let pads = [];
		const env = createFakeEnvironment();
		const pilot = createPilot( {
			canvas: env.canvas,
			now: () => now,
			getGamepads: () => pads
		} );

		assert.equal( pilot.device(), 'keyboard' );
		assert.equal( env.doc.documentElement.dataset.input, 'keyboard' );

		// Enter flight mode and tap W for 15 ms.
		pilot.update( 0.016, 'flight' );
		env.view.dispatch( 'keydown', { code: 'KeyW', key: 'w' } );
		now = 515;
		env.view.dispatch( 'keyup', { code: 'KeyW', key: 'w' } );
		assert.equal( pilot.held().has( 'KeyW' ), true );
		const tapped = pilot.update( 0.016, 'flight' );
		near( tapped.forward, 1 );

		now = 550;
		assert.equal( pilot.held().has( 'KeyW' ), false );
		near( pilot.update( 0.016, 'flight' ).forward, 0 );

		// Newly connected gamepad with tilted stick is ignored until neutral.
		pads = [ makePad( { axes: [ 0.6, 0, 0, 0 ], buttons: { 7: 0.9 } } ) ];
		const disarmed = pilot.update( 0.05, 'flight' );
		assert.equal( disarmed.yaw, 0 );
		assert.equal( disarmed.forward, 0 );
		assert.equal( pilot.held().has( 'KeyW' ), false );
		assert.equal( pilot.device(), 'keyboard' );

		// Once neutral, it arms; then thrust and buttons register and switch device to gamepad.
		pads = [ makePad() ];
		pilot.update( 0.05, 'flight' );
		pads = [ makePad( { axes: [ 0.565, 0, 0, 0 ], buttons: { 0: true, 3: true, 7: 1 } } ) ];
		const armed = pilot.update( 0.1, 'flight' );
		near( armed.yaw, 0.1 * 1.65 * 0.335, 1e-6 );
		near( armed.forward, 1 );
		assert.equal( armed.boost, true );
		assert.equal( pilot.held().has( 'KeyW' ), true );
		assert.equal( pilot.held().has( 'ShiftLeft' ), true );
		assert.equal( pilot.held().has( 'ArrowRight' ), true );
		assert.equal( pilot.device(), 'gamepad' );
		assert.equal( env.doc.documentElement.dataset.input, 'gamepad' );
		assert.equal( env.elements.cameraButton.clicked, 1, 'Y button triggers camera toggle once' );

		// Holding Y on the next frame must not re-trigger the camera toggle.
		pilot.update( 0.05, 'flight' );
		assert.equal( env.elements.cameraButton.clicked, 1 );

		// Refocus disarms the gamepad until it reads neutral again.
		env.view.dispatch( 'focus' );
		const refocused = pilot.update( 0.05, 'flight' );
		assert.equal( refocused.forward, 0 );
		assert.equal( refocused.yaw, 0 );

		// Two-thumb touch pads tracked by independent pointer IDs.
		pads = [];
		env.elements.stick.dispatch( 'pointerdown', { pointerId: 10, pointerType: 'touch', clientX: 140, clientY: 570 } );
		env.elements.thrust.dispatch( 'pointerdown', { pointerId: 11, pointerType: 'touch', clientX: 926, clientY: 500 } );
		env.elements.boost.dispatch( 'pointerdown', { pointerId: 12, pointerType: 'touch' } );
		assert.equal( pilot.device(), 'touch' );
		assert.equal( env.doc.documentElement.dataset.input, 'touch' );

		const touchFrame = pilot.update( 0.1, 'flight' );
		assert( touchFrame.yaw > 0, 'left touch stick steers right' );
		assert( touchFrame.forward > 0.7, 'right thrust slider provides forward thrust' );
		assert.equal( touchFrame.boost, true, 'boost button works alongside stick and slider' );
		assert.equal( pilot.held().has( 'ArrowRight' ), true );
		assert.equal( pilot.held().has( 'KeyW' ), true );
		assert.equal( pilot.held().has( 'ShiftLeft' ), true );

		// Lifting the thrust thumb leaves the left stick and boost active.
		env.elements.thrust.dispatch( 'pointerup', { pointerId: 11, pointerType: 'touch' } );
		const afterLift = pilot.update( 0.1, 'flight' );
		assert( afterLift.yaw > 0 );
		assert.equal( afterLift.forward, 0 );
		assert.equal( afterLift.boost, true );

		// Simultaneous rise + dive cancel out cleanly.
		env.elements.rise.dispatch( 'pointerdown', { pointerId: 13, pointerType: 'touch' } );
		env.elements.dive.dispatch( 'pointerdown', { pointerId: 14, pointerType: 'touch' } );
		assert.equal( pilot.update( 0.05, 'flight' ).lift, 0 );

		// Reset releases captures across every active touch control.
		pilot.reset();
		assert.equal( env.elements.stick.captures.size, 0 );
		assert.equal( env.elements.thrust.captures.size, 0 );
		assert.equal( env.elements.rise.captures.size, 0 );
		assert.equal( env.elements.dive.captures.size, 0 );
		assert.equal( env.elements.boost.captures.size, 0 );

		pilot.dispose();

	} );

	it( 'never carries a released key into the next benchmark step when wall clock is frozen', () => {

		const env = createFakeEnvironment();
		const pilot = createPilot( { canvas: env.canvas, now: () => 1000, getGamepads: () => [] } );
		pilot.update( 0, 'flight' );

		// Mirror test/e2e/asteria-flight.js: hold ArrowUp for 17 x 50 ms sim frames, release, step 4 x 40 ms, then climb.
		env.view.dispatch( 'keydown', { code: 'ArrowUp', key: 'ArrowUp' } );
		for ( let i = 0; i < 17; i ++ ) {

			assert( pilot.update( 0.05, 'flight' ).pitch > 0 );

		}

		env.view.dispatch( 'keyup', { code: 'ArrowUp', key: 'ArrowUp' } );
		for ( let i = 0; i < 4; i ++ ) {

			assert.equal( pilot.update( 0.04, 'flight' ).pitch, 0 );

		}

		env.view.dispatch( 'keydown', { code: 'Space', key: ' ' } );
		for ( let i = 0; i < 8; i ++ ) {

			const climb = pilot.update( 0.1, 'flight' );
			assert.equal( climb.pitch, 0 );
			assert.equal( climb.lift, 1 );

		}

		env.view.dispatch( 'keyup', { code: 'Space', key: ' ' } );
		assert.equal( pilot.update( 0.1, 'flight' ).lift, 0 );

		// A tap released before any frame still registers on the first 50 ms frame, then expires on the second.
		env.view.dispatch( 'keydown', { code: 'ArrowUp', key: 'ArrowUp' } );
		env.view.dispatch( 'keyup', { code: 'ArrowUp', key: 'ArrowUp' } );
		assert( pilot.update( 0.05, 'flight' ).pitch > 0 );
		assert.equal( pilot.update( 0.05, 'flight' ).pitch, 0 );

		pilot.dispose();

	} );

	it( 'resets holds, touch captures and gamepad arming on dialog open, close, focusin, blur and visibilitychange', () => {

		let pads = [ makePad() ];
		const env = createFakeEnvironment();
		const { lookButton, helpButton, rise, dive, boost, stick, thrust } = env.elements;
		lookButton.onclick = () => {

			const next = lookButton.getAttribute( 'aria-pressed' ) !== 'true';
			lookButton.setAttribute( 'aria-pressed', String( next ) );

		};

		helpButton.onclick = () => {

			env.doc.openDialog = { id: 'asteria-help' };

		};

		const pilot = createPilot( { canvas: env.canvas, now: () => 2000, getGamepads: () => pads } );
		pilot.update( 0.016, 'flight' );
		// Arm gamepad with neutral snapshot.
		pilot.update( 0.016, 'flight' );

		// Hold keyboard key, touch controls, and gamepad right-stick look.
		env.view.dispatch( 'keydown', { code: 'KeyW', key: 'w' } );
		stick.dispatch( 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 130, clientY: 570 } );
		thrust.dispatch( 'pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 926, clientY: 500 } );
		rise.dispatch( 'pointerdown', { pointerId: 3, pointerType: 'touch' } );
		boost.dispatch( 'pointerdown', { pointerId: 4, pointerType: 'touch' } );
		pads = [ makePad( { axes: [ 0, 0, 0.7, 0 ] } ) ];
		pilot.update( 0.05, 'flight' );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'true', 'right stick engaged temporary free look' );

		// Opening a modal dialog focuses its close button (non-writing target) -> focusin must reset & disarm.
		env.doc.openDialog = { id: 'asteria-help' };
		const closeButton = { tagName: 'BUTTON', closest: () => null };
		env.doc.dispatch( 'focusin', { target: closeButton } );

		assert.equal( pilot.held().size, 0 );
		assert.equal( stick.captures.size, 0 );
		assert.equal( thrust.captures.size, 0 );
		assert.equal( rise.captures.size, 0 );
		assert.equal( boost.captures.size, 0 );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'false', 'temporary free look released on dialog open' );

		// Close the dialog while stick is still deflected: close event keeps gamepad disarmed until neutral.
		env.doc.openDialog = null;
		env.doc.dispatch( 'close', { target: { tagName: 'DIALOG' } } );
		pads = [ makePad( { axes: [ 0.7, 0, 0, 0 ], buttons: { 7: 0.9 } } ) ];
		const stillDisarmed = pilot.update( 0.05, 'flight' );
		assert.equal( stillDisarmed.yaw, 0 );
		assert.equal( stillDisarmed.forward, 0 );

		// Neutral snapshot re-arms; pressing Menu opens dialog and returns early with zero input for that frame.
		pads = [ makePad() ];
		pilot.update( 0.05, 'flight' );
		pads = [ makePad( { axes: [ 0.8, 0, 0, 0 ], buttons: { 7: 1, 9: true } } ) ];
		const menuFrame = pilot.update( 0.05, 'flight' );
		assert.equal( helpButton.clicked, 1 );
		assert.equal( menuFrame.yaw, 0 );
		assert.equal( menuFrame.forward, 0 );
		assert.equal( pilot.held().size, 0 );

		// After closing, gamepad must be neutral again before arming.
		env.doc.openDialog = null;
		env.doc.dispatch( 'close' );
		pads = [ makePad( { axes: [ 0.8, 0, 0, 0 ], buttons: { 7: 1 } } ) ];
		assert.equal( pilot.update( 0.05, 'flight' ).forward, 0 );

		// Re-arm and verify blur + visibilitychange both reset keys, captures and gamepad arming.
		pads = [ makePad() ];
		pilot.update( 0.05, 'flight' );
		env.view.dispatch( 'keydown', { code: 'Space', key: ' ' } );
		dive.dispatch( 'pointerdown', { pointerId: 5, pointerType: 'touch' } );
		env.view.dispatch( 'blur' );
		assert.equal( pilot.held().size, 0 );
		assert.equal( dive.captures.size, 0 );
		pads = [ makePad( { axes: [ 0.7, 0, 0, 0 ] } ) ];
		assert.equal( pilot.update( 0.05, 'flight' ).yaw, 0, 'blur disarmed gamepad' );

		pads = [ makePad() ];
		pilot.update( 0.05, 'flight' );
		env.view.dispatch( 'keydown', { code: 'KeyW', key: 'w' } );
		env.doc.dispatch( 'visibilitychange' );
		assert.equal( pilot.held().size, 0 );
		pads = [ makePad( { axes: [ 0.7, 0, 0, 0 ] } ) ];
		assert.equal( pilot.update( 0.05, 'flight' ).yaw, 0, 'visibilitychange disarmed gamepad' );

		// Writing targets (textbox, slider, contenteditable) reset on focusin and block keyDown.
		for ( const target of [
			{ isContentEditable: true, closest: () => null },
			{ closest: sel => sel.includes( '[role="textbox"]' ) ? {} : null },
			{ closest: sel => sel.includes( '[role="slider"]' ) ? {} : null }
		] ) {

			env.view.dispatch( 'keydown', { code: 'KeyW', key: 'w' } );
			assert.equal( pilot.held().has( 'KeyW' ), true );
			env.doc.dispatch( 'focusin', { target } );
			assert.equal( pilot.held().size, 0 );
			env.view.dispatch( 'keydown', { code: 'KeyW', key: 'w', target } );
			assert.equal( pilot.held().has( 'KeyW' ), false );

		}

		pilot.dispose();

	} );

	it( 'isolates gamepad right stick from ship steering and releases free look on disconnect', () => {

		let pads = [ makePad() ];
		const env = createFakeEnvironment();
		const { lookButton } = env.elements;
		lookButton.onclick = () => {

			const next = lookButton.getAttribute( 'aria-pressed' ) !== 'true';
			lookButton.setAttribute( 'aria-pressed', String( next ) );

		};

		const pilot = createPilot( { canvas: env.canvas, now: () => 3000, getGamepads: () => pads } );
		pilot.update( 0.05, 'flight' );
		pilot.update( 0.05, 'flight' ); // arm

		// Right stick alone engages temporary Free Look and turns camera.
		pads = [ makePad( { axes: [ 0, 0, 0.565, 0 ] } ) ];
		const lookOnly = pilot.update( 0.1, 'flight' );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'true' );
		near( lookOnly.yaw, 0.1 * 1.65 * 0.335, 1e-6 );

		// Left + right stick together releases Free Look and steers strictly with left stick.
		pads = [ makePad( { axes: [ 0.565, 0, 0.565, - 0.565 ] } ) ];
		const bothSticks = pilot.update( 0.1, 'flight' );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'false' );
		near( bothSticks.yaw, 0.1 * 1.65 * 0.335, 1e-6, 'right stick must not double left-stick yaw' );
		near( bothSticks.pitch, 0, 1e-6, 'right stick must not pitch ship while steering with left stick' );

		// Right stick alone re-engages Free Look, then gamepad disconnect releases it.
		pads = [ makePad( { axes: [ 0, 0, 0.7, 0 ] } ) ];
		pilot.update( 0.05, 'flight' );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'true' );
		env.view.dispatch( 'gamepaddisconnected', { gamepad: { index: 0 } } );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'false', 'gamepaddisconnected releases free look' );

		// Also release when pads list suddenly becomes empty without an event.
		pads = [ makePad() ];
		pilot.update( 0.05, 'flight' );
		pads = [ makePad( { axes: [ 0, 0, 0.7, 0 ] } ) ];
		pilot.update( 0.05, 'flight' );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'true' );
		pads = [];
		pilot.update( 0.05, 'flight' );
		assert.equal( lookButton.getAttribute( 'aria-pressed' ), 'false', 'empty pads array releases free look' );

		pilot.dispose();

	} );

	it( 'polls gamepad buttons during autopilot phases without double-firing and exits space flight on D-pad down', () => {

		let pads = [ makePad() ];
		const env = createFakeEnvironment();
		const { hud, manualButton, touchdownButton, orbitButton, lowOrbitButton, chartButton } = env.elements;
		hud.hidden = false;
		hud.dataset.mode = 'entry';
		manualButton.hidden = false;
		touchdownButton.hidden = true;

		const pilot = createPilot( { canvas: env.canvas, now: () => 4000, getGamepads: () => pads } );

		// Clicking #manual switches to flight mode re-entrantly, as AsteriaFlight.manual() does.
		manualButton.onclick = () => {

			manualButton.hidden = true;
			touchdownButton.hidden = false;
			hud.dataset.mode = 'flight';
			pilot.update( 0, 'flight' );

		};

		// Neutral frame in entry mode arms gamepad while keeping axes zero.
		const idleArm = pilot.update( 0.05, 'entry' );
		assert.equal( idleArm.yaw, 0 );

		// X triggers #manual ("Take control") once and must not re-fire #touchdown on the same press.
		pads = [ makePad( { axes: [ 0.8, 0, 0, 0 ], buttons: { 2: true, 8: true } } ) ];
		const entryTakeover = pilot.update( 0.05, 'entry' );
		assert.equal( entryTakeover.yaw, 0, 'axes stay zero during entry frame' );
		assert.equal( manualButton.clicked, 1, 'X took control during entry' );
		assert.equal( touchdownButton.clicked, 0, 're-entrant switch must not immediately land' );
		assert.equal( chartButton.clicked, 1, 'View toggled nav chart during entry' );

		// Holding X on the first flight frame still must not trigger #touchdown.
		pilot.update( 0.05, 'flight' );
		assert.equal( touchdownButton.clicked, 0 );

		// In space mode, D-pad down triggers #orbit (Exit flight), never #flight-low-orbit.
		hud.dataset.mode = 'space';
		pads = [ makePad( { buttons: { 13: true } } ) ];
		pilot.update( 0.05, 'flight' );
		assert.equal( orbitButton.clicked, 1, 'D-pad down exits space flight via #orbit' );
		assert.equal( lowOrbitButton.clicked, 0, 'D-pad down must not trigger #flight-low-orbit' );

		// During ascent, View does not click hidden #flight-chart while D-pad down still works if #orbit is shown.
		hud.dataset.mode = 'ascent';
		chartButton.clicked = 0;
		pads = [ makePad( { buttons: { 8: true } } ) ];
		pilot.update( 0.05, 'ascent' );
		assert.equal( chartButton.clicked, 0 );

		pilot.dispose();

	} );

	it( 'matches ? by event.key for held() and supports keyboard control on #touch-thrust', () => {

		let now = 5000;
		const env = createFakeEnvironment( { coarse: true } );
		const { thrust } = env.elements;
		const pilot = createPilot( { canvas: env.canvas, now: () => now, getGamepads: () => [] } );
		pilot.update( 0.016, 'flight' );

		// Unshifted '/' and ISO Shift+Slash ('_') must not light Question or Slash.
		env.view.dispatch( 'keydown', { code: 'Slash', key: '/' } );
		assert.equal( pilot.held().has( 'Question' ), false );
		assert.equal( pilot.held().has( 'Slash' ), false );
		env.view.dispatch( 'keyup', { code: 'Slash', key: '/' } );

		env.view.dispatch( 'keydown', { code: 'Slash', key: '_', shiftKey: true } );
		assert.equal( pilot.held().has( 'Question' ), false );
		env.view.dispatch( 'keyup', { code: 'Slash', key: '_' } );

		// German ISO '?' on code Minus lights Question and releases even if Shift lifts first.
		env.view.dispatch( 'keydown', { code: 'Minus', key: '?', shiftKey: true } );
		assert.equal( pilot.held().has( 'Question' ), true );
		now = 5100;
		env.view.dispatch( 'keyup', { code: 'Minus', key: 'ß' } );
		assert.equal( pilot.held().has( 'Question' ), false );

		// Touch-thrust ARIA slider keyboard controls keep touch mode active and adjust thrust.
		env.elements.stick.dispatch( 'pointerdown', { pointerId: 20, pointerType: 'touch', clientX: 90, clientY: 570 } );
		env.elements.stick.dispatch( 'pointerup', { pointerId: 20, pointerType: 'touch' } );
		assert.equal( pilot.device(), 'touch' );

		env.view.dispatch( 'keydown', { code: 'ArrowUp', key: 'ArrowUp', target: thrust } );
		thrust.dispatch( 'keydown', { code: 'ArrowUp', key: 'ArrowUp' } );
		assert.equal( pilot.device(), 'touch', 'slider keys keep touch pads visible' );
		assert.equal( thrust.getAttribute( 'aria-valuenow' ), '10' );
		near( pilot.update( 0.05, 'flight' ).forward, 0.1 );

		thrust.dispatch( 'keydown', { code: 'PageUp', key: 'PageUp' } );
		assert.equal( thrust.getAttribute( 'aria-valuenow' ), '35' );
		thrust.dispatch( 'keydown', { code: 'End', key: 'End' } );
		assert.equal( thrust.getAttribute( 'aria-valuenow' ), '100' );
		thrust.dispatch( 'keydown', { code: 'ArrowDown', key: 'ArrowDown' } );
		assert.equal( thrust.getAttribute( 'aria-valuenow' ), '90' );
		thrust.dispatch( 'keydown', { code: 'Home', key: 'Home' } );
		assert.equal( thrust.getAttribute( 'aria-valuenow' ), '0' );

		thrust.dispatch( 'keydown', { code: 'End', key: 'End' } );
		thrust.dispatch( 'blur' );
		assert.equal( thrust.getAttribute( 'aria-valuenow' ), '0' );
		assert.equal( pilot.update( 0.05, 'flight' ).forward, 0 );

		pilot.dispose();

	} );

} );

describe( 'sound and help helpers', () => {

	it( 'clamps master volume and ramps gain cleanly', () => {

		assert.equal( clampVolume( null, 0.7 ), 0.7 );
		assert.equal( clampVolume( '', 0.7 ), 0.7 );
		assert.equal( clampVolume( - 0.5 ), 0 );
		assert.equal( clampVolume( 1.5 ), 1 );
		assert.equal( clampVolume( '0.45' ), 0.45 );

		const calls = [];
		const param = {
			cancelScheduledValues( t ) {

				calls.push( [ 'cancel', t ] );

			},
			setTargetAtTime( v, t, tau ) {

				calls.push( [ 'target', v, t, tau ] );

			}
		};
		rampGain( param, 0.6, 12.5, 0.045 );
		assert.equal( calls.length, 2 );
		assert.deepEqual( calls[ 0 ], [ 'cancel', 12.5 ] );
		assert.equal( calls[ 1 ][ 0 ], 'target' );
		near( calls[ 1 ][ 1 ], 0.6 );
		near( calls[ 1 ][ 2 ], 12.5 );
		near( calls[ 1 ][ 3 ], 0.015 );

	} );

	it( 'lets createFlightAudio.dispose() finish its fade tail before disconnecting bus', () => {

		const disconnected = [];
		const sources = [];
		const makeParam = () => ( {
			value: 1,
			cancelScheduledValues() {},
			setTargetAtTime() {},
			linearRampToValueAtTime() {},
			exponentialRampToValueAtTime() {}
		} );
		const makeNode = name => ( {
			name,
			gain: makeParam(),
			frequency: makeParam(),
			Q: makeParam(),
			playbackRate: makeParam(),
			connect() {},
			disconnect() {

				disconnected.push( name );

			},
			start() {},
			stop( t ) {

				this.stoppedAt = t;

			}
		} );

		let gainCount = 0;
		const context = {
			state: 'running',
			currentTime: 2.0,
			destination: makeNode( 'destination' ),
			createGain() {

				return makeNode( 'gain-' + ( gainCount ++ ) );

			},
			createBuffer( channels, length ) {

				return { getChannelData: () => new Float32Array( length ) };

			},
			createBufferSource() {

				const src = makeNode( 'buffer-' + sources.length );
				sources.push( src );
				return src;

			},
			createOscillator() {

				const src = makeNode( 'osc-' + sources.length );
				sources.push( src );
				return src;

			},
			createBiquadFilter() {

				return makeNode( 'filter' );

			}
		};

		// Active voices: dispose() keeps bus (gain-0) connected until sources[0].onended fires.
		const audio = createFlightAudio( context );
		audio.update( { mode: 'flight', speed: 120, thrust: 0.6, altitude: 200 } );
		assert( sources.length > 0 );

		audio.dispose();
		assert.equal( disconnected.includes( 'gain-0' ), false, 'bus must stay connected during fade tail' );
		near( sources[ 0 ].stoppedAt, 2.42, 1e-6 );
		assert.equal( typeof sources[ 0 ].onended, 'function' );

		sources[ 0 ].onended();
		assert.equal( disconnected.includes( 'gain-0' ), true, 'bus disconnects once fade tail finishes' );

		// Releasing via idle then disposing mid-tail also waits for onended before disconnecting bus.
		disconnected.length = 0;
		const midGainIndex = gainCount;
		const midSourceStart = sources.length;
		const midAudio = createFlightAudio( context );
		midAudio.update( { mode: 'flight', speed: 120, thrust: 0.6, altitude: 200 } );
		midAudio.update( { mode: 'idle', warp: 0 } );
		midAudio.dispose();
		assert.equal( disconnected.includes( 'gain-' + midGainIndex ), false, 'mid-release dispose waits for fade tail' );
		sources[ midSourceStart ].onended();
		assert.equal( disconnected.includes( 'gain-' + midGainIndex ), true, 'bus disconnects after mid-release tail ends' );

		// Idle audio with no active fade tail disconnects immediately on dispose().
		disconnected.length = 0;
		const idleGainIndex = gainCount;
		const idleAudio = createFlightAudio( context );
		idleAudio.dispose();
		assert.equal( disconnected.includes( 'gain-' + idleGainIndex ), true );

	} );

	it( 'reads real page aria-keyshortcuts from webgpu_lights_galaxy.html without inventing keys', () => {

		assert.deepEqual( formatShortcutTokens( 'Shift+/' ), [ '?' ] );
		assert.deepEqual( formatShortcutTokens( '?' ), [ '?' ] );
		assert.deepEqual( formatShortcutTokens( 'O Escape' ), [ 'O', 'Esc' ] );
		assert( PILOT_BINDINGS.keyboard.flight.length > 0 );
		assert( PILOT_BINDINGS.gamepad.flight.length > 0 );
		assert( PILOT_BINDINGS.touch.flight.length > 0 );

		const html = readFileSync( new URL( '../../examples/webgpu_lights_galaxy.html', import.meta.url ), 'utf8' );
		const nodes = [];
		const tagPattern = /<[^>]+aria-keyshortcuts="([^"]+)"[^>]*>/g;
		for ( const match of html.matchAll( tagPattern ) ) {

			const idMatch = match[ 0 ].match( /\bid="([^"]+)"/ );
			if ( ! idMatch ) continue;
			const value = match[ 1 ];
			nodes.push( { id: idMatch[ 1 ], getAttribute: name => name === 'aria-keyshortcuts' ? value : null } );

		}

		const shortcuts = readPageShortcuts( { querySelectorAll: () => nodes } );
		const expected = {
			'flight-chart': [ 'N' ],
			'flight-vision': [ 'I' ],
			'nozzles': [ 'T' ],
			'flight-help-button': [ '?' ],
			'disembark': [ 'E' ],
			'shrink': [ 'Z' ],
			'micro-down': [ 'Z' ],
			'micro-up': [ 'X' ],
			'micro-full': [ 'G' ],
			'board': [ 'E' ],
			'walk-jump': [ 'Space' ],
			'touchdown': [ 'L' ],
			'takeoff': [ 'Space' ],
			'flight-camera': [ 'V' ],
			'flight-look': [ 'C' ],
			'flight-rear': [ 'R' ],
			'submerge': [ 'B' ],
			'orbit': [ 'O', 'Esc' ],
			'planet-scan': [ 'P' ],
			'sound-toggle': [ 'M' ],
			'hud-toggle': [ 'H' ],
			'focus': [ 'F' ],
			'cinematic': [ 'C' ],
			'galaxy-help': [ '?' ],
			'skip-intro': [ 'Esc' ]
		};

		assert.equal( shortcuts.size, Object.keys( expected ).length, 'every HTML aria-keyshortcuts control is accounted for' );
		for ( const [ id, keys ] of Object.entries( expected ) ) {

			assert.deepEqual( shortcuts.get( id ), keys, 'shortcut mismatch for #' + id );

		}

	} );

	it( 'opens createHelp() on event.key === ?, ignores ISO Shift+Slash _, and syncs volume on mute', () => {

		const makeEl = tag => {

			const el = createFakeTarget();
			el.classList._set = el.classes;
			el.tagName = tag.toUpperCase();
			el.children = [];
			el.textContent = '';
			el.value = '';
			el.open = false;
			el.checked = false;
			el.append = ( ...items ) => {

				for ( const item of items ) el.children.push( item );

			};
			el.replaceChildren = ( ...items ) => {

				el.children = [ ...items ];

			};
			el.remove = () => {};
			el.showModal = () => {

				el.open = true;

			};
			el.close = () => {

				el.open = false;

			};
			Object.defineProperty( el, 'valueAsNumber', {
				get() {

					return Number( this.value );

				}
			} );
			return el;

		};

		const view = createFakeTarget();
		view.classList._set = view.classes;
		const head = makeEl( 'head' );
		const body = makeEl( 'body' );
		const doc = createFakeTarget();
		doc.classList._set = doc.classes;
		doc.defaultView = view;
		doc.documentElement = { dataset: { input: 'keyboard' } };
		doc.head = head;
		doc.body = body;
		doc.pointerLockElement = null;
		doc.createElement = tag => makeEl( tag );
		doc.getElementById = () => null;
		doc.querySelectorAll = () => [];
		doc.querySelector = sel => sel === 'dialog[open]' && help.dialog.open ? help.dialog : null;

		let muted = false;
		let volume = 0.75;
		let openedCount = 0;
		const help = createHelp( {
			doc,
			onVolume: level => {

				volume = level;
				muted = false;

			},
			getVolume: () => muted ? 0 : volume,
			getQuality: () => 'auto',
			onOpen: () => {

				openedCount ++;

			}
		} );

		// ISO Shift+Slash producing '_' must NOT open help.
		view.dispatch( 'keydown', { code: 'Slash', key: '_', shiftKey: true } );
		assert.equal( help.dialog.open, false );
		assert.equal( openedCount, 0 );

		// ISO '?' on Minus opens help and invokes onOpen.
		view.dispatch( 'keydown', { code: 'Minus', key: '?', shiftKey: true } );
		assert.equal( help.dialog.open, true );
		assert.equal( openedCount, 1 );

		// Find the volume slider and output inside the dialog tree.
		const walk = ( node, pred ) => {

			if ( pred( node ) ) return node;
			for ( const child of node.children || [] ) {

				const found = walk( child, pred );
				if ( found ) return found;

			}

			return null;

		};

		const slider = walk( help.dialog, n => n.id === 'asteria-help-volume' );
		const output = walk( help.dialog, n => n.className === 'ah-volume-value' );
		assert.equal( slider.value, '75' );
		assert.equal( output.textContent, '75%' );

		// External mute toggle + sync() keeps slider and output in step.
		muted = true;
		help.sync();
		assert.equal( slider.value, '0' );
		assert.equal( output.textContent, '0%' );

		muted = false;
		help.sync();
		assert.equal( slider.value, '75' );
		assert.equal( output.textContent, '75%' );

		// ISO Shift+Slash ('_') inside open dialog must NOT close it, while '?' DOES close it.
		help.dialog.dispatch( 'keydown', { code: 'Slash', key: '_', shiftKey: true } );
		assert.equal( help.dialog.open, true );
		help.dialog.dispatch( 'keydown', { code: 'Minus', key: '?', shiftKey: true } );
		assert.equal( help.dialog.open, false );

		help.dispose();

	} );

} );
