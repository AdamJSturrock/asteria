// Headless unit tests for AsteriaPilot, AsteriaSound volume helpers and AsteriaHelp shortcuts.
// Run with: node --test test/e2e/asteria-pilot.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
import { clampVolume, rampGain } from '../../examples/jsm/asteria/AsteriaSound.js';
import { formatShortcutTokens, readPageShortcuts } from '../../examples/jsm/asteria/AsteriaHelp.js';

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
			for ( const fn of [ ...( map.get( type ) || [] ) ] ) fn( event );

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
	const submergeButton = register( 'submerge' );
	const lookButton = register( 'flight-look' );
	lookButton.setAttribute( 'aria-pressed', 'false' );

	const doc = initTarget( createFakeTarget() );
	doc.defaultView = view;
	doc.documentElement = { dataset: {} };
	doc.pointerLockElement = null;
	doc.getElementById = id => elements.get( id ) || null;
	doc.querySelector = () => null;

	const canvas = initTarget( createFakeTarget() );
	canvas.ownerDocument = doc;
	canvas.rect = { left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700 };

	return {
		view, doc, canvas,
		elements: { stick, thrust, rise, dive, boost, hud, cameraButton, touchdownButton, submergeButton, lookButton }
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
		const pulledTrigger = makePad( { buttons: { 7: 0.2 } } );
		const heldButton = makePad( { buttons: { 0: true } } );
		const neutral = makePad( { axes: [ 0.1, - 0.1, 0.05, 0 ], buttons: { 7: 0.03 } } );

		assert.equal( isGamepadNeutral( tiltedStick ), false );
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

		const braking = readGamepad( makePad( { buttons: { 6: 0.5, 4: true } } ), 'flight' );
		assert.equal( braking.brake, true );
		assert.equal( braking.lift, - 1 );
		assert.equal( braking.codes.has( 'KeyF' ), true );
		assert.equal( braking.codes.has( 'KeyX' ), true );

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

	it( 'reads aria-keyshortcuts and pilot bindings without inventing keys', () => {

		assert.deepEqual( formatShortcutTokens( 'Shift+/' ), [ '?' ] );
		assert.deepEqual( formatShortcutTokens( 'O Escape' ), [ 'O', 'Esc' ] );
		assert( PILOT_BINDINGS.keyboard.flight.length > 0 );
		assert( PILOT_BINDINGS.gamepad.flight.length > 0 );
		assert( PILOT_BINDINGS.touch.flight.length > 0 );

		const fakeDoc = {
			querySelectorAll() {

				return [
					{ id: 'flight-camera', getAttribute: () => 'V' },
					{ id: 'orbit', getAttribute: () => 'O Escape' },
					{ id: 'flight-help-button', getAttribute: () => 'Shift+/' }
				];

			}
		};
		const shortcuts = readPageShortcuts( fakeDoc );
		assert.deepEqual( shortcuts.get( 'flight-camera' ), [ 'V' ] );
		assert.deepEqual( shortcuts.get( 'orbit' ), [ 'O', 'Esc' ] );
		assert.deepEqual( shortcuts.get( 'flight-help-button' ), [ '?' ] );

	} );

} );
