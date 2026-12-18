/**
 * Input for a first-person camera. Pass seconds to update() each frame,
 * including 'idle' when orbit controls own the canvas. Only yaw and pitch
 * are angular displacements. The caller integrates the other axes.
 */

export const STICK_DEADZONE = 0.13;
export const TRIGGER_DEADZONE = 0.04;
export const TAP_HOLD_MS = 50;

export const PILOT_BINDINGS = {
	keyboard: {
		flight: [
			{ keys: [ 'W', 'S' ], label: 'Thrust forward or reverse' },
			{ keys: [ 'A', 'D' ], label: 'Strafe left or right' },
			{ keys: [ 'Q', 'E' ], label: 'Roll left or right' },
			{ keys: [ 'Arrow keys' ], label: 'Turn and pitch' },
			{ keys: [ 'Drag' ], label: 'Steer or look around' },
			{ keys: [ 'Double-click' ], label: 'Lock pointer for mouse look' },
			{ keys: [ 'Space', 'X' ], label: 'Climb or descend' },
			{ keys: [ 'Shift' ], label: 'Boost' },
			{ keys: [ 'F' ], label: 'Brake' },
			{ keys: [ 'Scroll' ], label: 'Climb or descend' }
		],
		walk: [
			{ keys: [ 'W', 'A', 'S', 'D' ], label: 'Walk and strafe' },
			{ keys: [ 'Drag', 'Arrow keys' ], label: 'Look around' },
			{ keys: [ 'Shift' ], label: 'Run' },
			{ keys: [ 'Space' ], label: 'Jump' }
		],
		dive: [
			{ keys: [ 'W', 'S' ], label: 'Swim forward or reverse' },
			{ keys: [ 'Space', 'X' ], label: 'Rise or dive manually' },
			{ keys: [ 'Shift' ], label: 'Boost speed' },
			{ keys: [ 'F' ], label: 'Brake to a stop' }
		],
		micro: [
			{ keys: [ 'W', 'A', 'S', 'D' ], label: 'Drift across the sample' },
			{ keys: [ 'Drag', 'Arrow keys' ], label: 'Look around' },
			{ keys: [ 'Shift' ], label: 'Drift faster' },
			{ keys: [ 'Scroll' ], label: 'Zoom in or out' }
		]
	},
	gamepad: {
		flight: [
			{ keys: [ 'Left stick' ], label: 'Turn and pitch' },
			{ keys: [ 'Right stick' ], label: 'Look around' },
			{ keys: [ 'RT' ], label: 'Thrust forward' },
			{ keys: [ 'LT' ], label: 'Brake' },
			{ keys: [ 'A' ], label: 'Boost' },
			{ keys: [ 'RB', 'LB' ], label: 'Climb or descend' },
			{ keys: [ 'D-pad left', 'D-pad right' ], label: 'Roll left or right' },
			{ keys: [ 'Y' ], label: 'Switch camera' },
			{ keys: [ 'X' ], label: 'Land, take control or enter low orbit' },
			{ keys: [ 'B' ], label: 'Dive or surface' },
			{ keys: [ 'D-pad up' ], label: 'Tilt engines' },
			{ keys: [ 'D-pad down' ], label: 'Return to orbit or exit flight' },
			{ keys: [ 'R3' ], label: 'Toggle free look' },
			{ keys: [ 'View' ], label: 'Navigation chart' },
			{ keys: [ 'Menu' ], label: 'Controls and settings' }
		],
		walk: [
			{ keys: [ 'Left stick' ], label: 'Walk and strafe' },
			{ keys: [ 'Right stick' ], label: 'Look around' },
			{ keys: [ 'A' ], label: 'Run' },
			{ keys: [ 'RB' ], label: 'Jump or lift off' },
			{ keys: [ 'X' ], label: 'Exit or board ship' }
		],
		dive: [
			{ keys: [ 'B' ], label: 'Dive or surface' },
			{ keys: [ 'RB', 'LB' ], label: 'Rise or dive manually' },
			{ keys: [ 'RT', 'LT' ], label: 'Swim forward or brake' },
			{ keys: [ 'A' ], label: 'Boost speed' }
		],
		micro: [
			{ keys: [ 'Left stick' ], label: 'Drift across the sample' },
			{ keys: [ 'Right stick' ], label: 'Look around' },
			{ keys: [ 'A' ], label: 'Drift faster' },
			{ keys: [ 'B' ], label: 'Return to full size' }
		]
	},
	touch: {
		flight: [
			{ keys: [ 'Left stick' ], label: 'Turn and pitch' },
			{ keys: [ 'Right slider' ], label: 'Thrust forward' },
			{ keys: [ '↑', '↓' ], label: 'Climb or descend' },
			{ keys: [ 'Boost' ], label: 'Boost speed' },
			{ keys: [ 'Drag view' ], label: 'Look around or steer' }
		],
		walk: [
			{ keys: [ 'Left stick' ], label: 'Walk and strafe' },
			{ keys: [ 'Boost' ], label: 'Run' },
			{ keys: [ 'Drag view' ], label: 'Look around' }
		],
		dive: [
			{ keys: [ 'Left stick' ], label: 'Steer underwater' },
			{ keys: [ 'Right slider' ], label: 'Swim forward' },
			{ keys: [ '↑', '↓' ], label: 'Rise or dive manually' },
			{ keys: [ 'Boost' ], label: 'Boost speed' }
		],
		micro: [
			{ keys: [ 'Left stick' ], label: 'Drift across the sample' },
			{ keys: [ '▼', '▲' ], label: 'Hold to shrink or grow' },
			{ keys: [ 'Drag view' ], label: 'Look around' }
		]
	}
};

function clamp( value, min, max ) {

	return Math.max( min, Math.min( max, value ) );

}

// Cubic stick curve giving fine authority near centre and full rate at the edge.
export function responseCurve( n ) {

	if ( ! Number.isFinite( n ) || n === 0 ) return 0;
	const a = Math.min( 1, Math.abs( n ) );
	return Math.sign( n ) * a * ( 0.56 + 0.44 * a * a );

}

// Radial dead zone plus cubic response curve for 2D analogue and touch sticks.
export function shapeStick( x, y, deadzone = STICK_DEADZONE ) {

	if ( ! Number.isFinite( x ) || ! Number.isFinite( y ) ) return { x: 0, y: 0 };
	const length = Math.hypot( x, y );
	if ( length <= deadzone ) return { x: 0, y: 0 };
	const n = Math.min( 1, ( length - deadzone ) / ( 1 - deadzone ) );
	const gain = responseCurve( n ) / length;
	return { x: x * gain, y: y * gain };

}

// Linear trigger ramp past a small resting dead zone.
export function shapeTrigger( value, deadzone = TRIGGER_DEADZONE ) {

	if ( ! Number.isFinite( value ) || value <= deadzone ) return 0;
	return Math.min( 1, ( value - deadzone ) / ( 1 - deadzone ) );

}

function buttonValue( button ) {

	if ( ! button ) return 0;
	if ( typeof button.value === 'number' && Number.isFinite( button.value ) ) return button.value;
	return button.pressed ? 1 : 0;

}

function buttonPressed( button ) {

	return Boolean( button && ( button.pressed || buttonValue( button ) > 0.5 ) );

}

// A gamepad is neutral only when every stick, trigger and button is at rest.
export function isGamepadNeutral( pad, stickDeadzone = STICK_DEADZONE, triggerDeadzone = TRIGGER_DEADZONE ) {

	if ( ! pad ) return false;
	const axes = pad.axes || [];
	for ( let i = 0; i < axes.length; i ++ ) {

		const v = axes[ i ] ?? 0;
		if ( ! Number.isFinite( v ) ) return false;

	}

	// Check the two standard 2D stick pairs radially to match shapeStick().
	for ( let i = 0; i < Math.min( 4, axes.length ); i += 2 ) {

		const ax = axes[ i ] ?? 0;
		const ay = axes[ i + 1 ] ?? 0;
		if ( Math.hypot( ax, ay ) > stickDeadzone ) return false;

	}

	for ( let i = 4; i < axes.length; i ++ ) {

		if ( Math.abs( axes[ i ] ?? 0 ) > stickDeadzone ) return false;

	}

	const buttons = pad.buttons || [];
	for ( let i = 0; i < buttons.length; i ++ ) {

		const button = buttons[ i ];
		if ( ! button ) continue;
		if ( typeof button.value === 'number' && ! Number.isFinite( button.value ) ) return false;
		if ( button.pressed || buttonValue( button ) > triggerDeadzone ) return false;

	}

	return true;

}

// Ignore newly connected or refocused gamepads until they read neutral once.
export function createGamepadArmer( { stickDeadzone = STICK_DEADZONE, triggerDeadzone = TRIGGER_DEADZONE } = {} ) {

	const armed = new Map();

	function check( pad ) {

		if ( ! pad ) return false;
		const id = pad.index ?? 0;
		if ( armed.get( id ) === true ) return true;
		if ( isGamepadNeutral( pad, stickDeadzone, triggerDeadzone ) ) {

			armed.set( id, true );
			return true;

		}

		armed.set( id, false );
		return false;

	}

	function reset( index ) {

		if ( index === undefined ) armed.clear();
		else armed.delete( index );

	}

	function isArmed( index = 0 ) {

		return armed.get( index ) === true;

	}

	return { check, reset, isArmed };

}

// Keep quick key taps active for at least holdMs so no frame rate misses them,
// expiring as soon as either wall time or integrated simulation time elapses.
export function createKeyHold( { holdMs = TAP_HOLD_MS, now = () => performance.now() } = {} ) {

	const physical = new Set();
	const until = new Map();
	let simTime = 0;

	function press( code, time = now() ) {

		if ( ! physical.has( code ) ) {

			const prev = until.get( code );
			until.set( code, {
				wall: Math.max( prev?.wall ?? - Infinity, time + holdMs ),
				sim: Math.max( prev?.sim ?? - Infinity, simTime + holdMs )
			} );

		}

		physical.add( code );

	}

	function release( code ) {

		physical.delete( code );

	}

	function step( dtMs ) {

		if ( Number.isFinite( dtMs ) && dtMs > 0 ) simTime += dtMs;

	}

	function has( code, time = now() ) {

		if ( physical.has( code ) ) return true;
		const expiry = until.get( code );
		if ( expiry === undefined ) return false;
		if ( time < expiry.wall && simTime < expiry.sim ) return true;
		until.delete( code );
		return false;

	}

	function held( time = now() ) {

		const active = new Set( physical );
		for ( const [ code, expiry ] of until ) {

			if ( time < expiry.wall && simTime < expiry.sim ) active.add( code );
			else if ( ! physical.has( code ) ) until.delete( code );

		}

		return active;

	}

	function clear() {

		physical.clear();
		until.clear();

	}

	return { press, release, step, has, held, clear };

}

// Decode a standard-mapped gamepad snapshot into control values and equivalent key codes.
export function readGamepad( pad, mode = 'flight' ) {

	const axes = pad?.axes || [];
	const buttons = pad?.buttons || [];
	const left = shapeStick( axes[ 0 ] ?? 0, axes[ 1 ] ?? 0 );
	const right = shapeStick( axes[ 2 ] ?? 0, axes[ 3 ] ?? 0 );
	const thrust = shapeTrigger( buttonValue( buttons[ 7 ] ) );
	const brakeAmount = shapeTrigger( buttonValue( buttons[ 6 ] ) );
	const boost = buttonPressed( buttons[ 0 ] );
	const b = buttonPressed( buttons[ 1 ] );
	const x = buttonPressed( buttons[ 2 ] );
	const y = buttonPressed( buttons[ 3 ] );
	const descend = buttonPressed( buttons[ 4 ] );
	const climb = buttonPressed( buttons[ 5 ] );
	const viewButton = buttonPressed( buttons[ 8 ] );
	const menuButton = buttonPressed( buttons[ 9 ] );
	const r3 = buttonPressed( buttons[ 11 ] );
	const dpadUp = buttonPressed( buttons[ 12 ] );
	const dpadDown = buttonPressed( buttons[ 13 ] );
	const rollLeft = buttonPressed( buttons[ 14 ] );
	const rollRight = buttonPressed( buttons[ 15 ] );
	const flight = mode === 'flight';
	const brake = flight && brakeAmount > 0;
	const lift = Number( climb ) - Number( descend );
	const roll = flight ? Number( rollRight ) - Number( rollLeft ) : 0;

	const codes = new Set();
	if ( flight ) {

		if ( left.x < 0 ) codes.add( 'ArrowLeft' );
		else if ( left.x > 0 ) codes.add( 'ArrowRight' );
		if ( left.y < 0 ) codes.add( 'ArrowUp' );
		else if ( left.y > 0 ) codes.add( 'ArrowDown' );
		if ( thrust > 0 ) codes.add( 'KeyW' );
		if ( brake ) codes.add( 'KeyF' );
		if ( rollLeft ) codes.add( 'KeyQ' );
		if ( rollRight ) codes.add( 'KeyE' );

	} else {

		if ( left.x < 0 ) codes.add( 'KeyA' );
		else if ( left.x > 0 ) codes.add( 'KeyD' );
		if ( left.y < 0 || thrust > 0 ) codes.add( 'KeyW' );
		else if ( left.y > 0 ) codes.add( 'KeyS' );

	}

	if ( right.x < 0 ) codes.add( 'ArrowLeft' );
	else if ( right.x > 0 ) codes.add( 'ArrowRight' );
	if ( right.y < 0 ) codes.add( 'ArrowUp' );
	else if ( right.y > 0 ) codes.add( 'ArrowDown' );
	if ( boost ) codes.add( 'ShiftLeft' );
	if ( climb ) codes.add( 'Space' );
	if ( descend ) codes.add( 'KeyX' );
	if ( y ) codes.add( 'KeyV' );
	if ( x ) codes.add( flight ? 'KeyL' : 'KeyE' );
	if ( b ) codes.add( 'KeyB' );
	if ( viewButton ) codes.add( 'KeyN' );
	if ( menuButton ) codes.add( 'Question' );
	if ( r3 ) codes.add( 'KeyC' );
	if ( dpadUp ) codes.add( 'KeyT' );
	if ( dpadDown ) codes.add( 'KeyO' );

	const pressed = {
		a: boost, b, x, y, lb: descend, rb: climb,
		view: viewButton, menu: menuButton, r3,
		dpadUp, dpadDown, dpadLeft: rollLeft, dpadRight: rollRight
	};
	const active = left.x !== 0 || left.y !== 0 || right.x !== 0 || right.y !== 0 ||
		thrust > 0 || brakeAmount > 0 || Object.values( pressed ).some( Boolean );

	return { left, right, thrust, brake, boost, lift, roll, pressed, codes, active };

}

export function createPilot( { canvas, onTap, now, getGamepads } ) {

	const doc = canvas.ownerDocument;
	const view = doc.defaultView;
	const clock = now || ( () => ( view?.performance || performance ).now() );
	const readPads = getGamepads || ( () => view?.navigator?.getGamepads?.() || [] );
	const listeners = new AbortController();
	const options = { capture: true, passive: false, signal: listeners.signal };
	const padOptions = { passive: false, signal: listeners.signal };
	const movementCodes = new Set( [
		'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyF', 'KeyQ', 'KeyE', 'Space', 'KeyX',
		'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'
	] );
	const actionCodes = new Set( [
		'KeyV', 'KeyL', 'KeyB', 'KeyC', 'KeyR', 'KeyT', 'KeyO', 'KeyN', 'KeyI', 'KeyZ', 'KeyG', 'KeyH', 'KeyP', 'KeyM'
	] );
	const questionCodes = new Set();
	const thrustSliderKeys = new Set( [
		'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'
	] );
	const movementHold = createKeyHold( { holdMs: TAP_HOLD_MS, now: clock } );
	const actionHold = createKeyHold( { holdMs: TAP_HOLD_MS, now: clock } );
	const armer = createGamepadArmer();
	const axis = ( positive, negative, time ) => Number( movementHold.has( positive, time ) ) - Number( movementHold.has( negative, time ) );
	const ownsLock = () => doc.pointerLockElement === canvas;
	const writing = element => element?.isContentEditable || element?.closest?.( 'input,textarea,select,[role="textbox"],[role="slider"]' );
	const dialogOpen = () => Boolean( doc.querySelector?.( 'dialog[open]' ) );

	const coarsePointer = typeof view?.matchMedia === 'function' &&
		view.matchMedia( '(pointer: coarse)' ).matches && ! view.matchMedia( '(pointer: fine)' ).matches;
	let inputDevice = coarsePointer ? 'touch' : 'keyboard';
	let lastTouchTime = - Infinity;

	function setDevice( next ) {

		if ( next !== 'keyboard' && next !== 'touch' && next !== 'gamepad' ) return;
		inputDevice = next;
		if ( doc?.documentElement && doc.documentElement.dataset.input !== next ) {

			doc.documentElement.dataset.input = next;

		}

	}

	setDevice( inputDevice );

	let mode = 'idle', disposed = false, previousTouchAction;
	let drag = null, yaw = 0, pitch = 0, locked = false;

	// Fixed touch pad state, tracked independently per pointer ID so two thumbs work together.
	const stickEl = doc.getElementById?.( 'touch-stick' ) || null;
	const stickThumbEl = stickEl?.querySelector?.( '.touch-stick-thumb' ) || null;
	const thrustEl = doc.getElementById?.( 'touch-thrust' ) || null;
	const thrustTrackEl = thrustEl?.querySelector?.( '.touch-thrust-track' ) || null;
	const thrustFillEl = thrustEl?.querySelector?.( '.touch-thrust-fill' ) || null;
	const thrustLabelEl = thrustEl?.querySelector?.( '.touch-thrust-label' ) || null;
	const riseEl = doc.getElementById?.( 'rise' ) || null;
	const diveEl = doc.getElementById?.( 'dive' ) || null;
	const boostEl = doc.getElementById?.( 'touch-boost' ) || null;

	let stickPointerId = null, stickX = 0, stickY = 0;
	let thrustPointerId = null, touchThrust = 0;
	const risePointers = new Set();
	const divePointers = new Set();
	const boostPointers = new Set();

	const gamepadHeld = new Set();
	const previousPadButtons = new Map();
	let rightStickLook = false;
	let pollingGamepads = false;

	function updateStickVisual( rawX, rawY, radius ) {

		if ( ! stickThumbEl ) return;
		const len = Math.hypot( rawX, rawY );
		const scale = len > 1 ? 1 / len : 1;
		const px = rawX * scale * radius;
		const py = rawY * scale * radius;
		stickThumbEl.style.transform = 'translate(' + px.toFixed( 1 ) + 'px, ' + py.toFixed( 1 ) + 'px)';
		stickEl?.classList.toggle( 'active', stickPointerId !== null );

	}

	function updateThrustVisual() {

		if ( ! thrustEl ) return;
		const pct = Math.round( touchThrust * 100 );
		thrustEl.style.setProperty( '--thrust', touchThrust.toFixed( 3 ) );
		if ( thrustFillEl ) thrustFillEl.style.height = pct + '%';
		if ( thrustLabelEl ) thrustLabelEl.textContent = pct + '%';
		thrustEl.setAttribute( 'aria-valuenow', String( pct ) );
		thrustEl.setAttribute( 'aria-valuetext', pct + '%' );
		thrustEl.classList.toggle( 'active', thrustPointerId !== null );

	}

	function releaseRightStickLook() {

		if ( ! rightStickLook ) return;
		rightStickLook = false;
		const lookButton = doc.getElementById?.( 'flight-look' );
		if ( lookButton && ! lookButton.hidden && lookButton.getAttribute( 'aria-pressed' ) === 'true' ) {

			lookButton.click();

		}

	}

	function releaseCapture( el, id ) {

		if ( id === null || id === undefined || ! el ) return;
		try {

			if ( el.hasPointerCapture?.( id ) ) el.releasePointerCapture( id );

		} catch { /* Ignore capture release failures on synthetic events. */ }

	}

	function clearTouchPads() {

		const stickId = stickPointerId;
		const thrustId = thrustPointerId;
		const riseIds = [ ...risePointers ];
		const diveIds = [ ...divePointers ];
		const boostIds = [ ...boostPointers ];

		stickPointerId = null;
		stickX = stickY = 0;
		updateStickVisual( 0, 0, 0 );

		thrustPointerId = null;
		touchThrust = 0;
		updateThrustVisual();

		risePointers.clear();
		divePointers.clear();
		boostPointers.clear();
		riseEl?.classList.remove( 'active' );
		diveEl?.classList.remove( 'active' );
		if ( boostEl ) {

			boostEl.classList.remove( 'active' );
			boostEl.setAttribute( 'aria-pressed', 'false' );

		}

		releaseCapture( stickEl, stickId );
		releaseCapture( thrustEl, thrustId );
		for ( const id of riseIds ) releaseCapture( riseEl, id );
		for ( const id of diveIds ) releaseCapture( diveEl, id );
		for ( const id of boostIds ) releaseCapture( boostEl, id );

	}

	function disarmGamepads() {

		armer.reset();
		gamepadHeld.clear();
		previousPadButtons.clear();
		releaseRightStickLook();

	}

	function reset() {

		movementHold.clear();
		actionHold.clear();
		questionCodes.clear();
		disarmGamepads();
		yaw = pitch = 0;
		const dragId = drag?.id ?? null;
		drag = null;
		releaseCapture( canvas, dragId );
		clearTouchPads();
		if ( ownsLock() ) doc.exitPointerLock?.();
		locked = false;

	}

	function keyDown( event ) {

		const sliderKey = thrustEl && event.target === thrustEl && thrustSliderKeys.has( event.key );
		if ( ! event.isComposing && ! sliderKey ) setDevice( 'keyboard' );
		if ( mode === 'idle' || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
			writing( event.target ) || dialogOpen() ) return;

		const time = clock();
		if ( movementCodes.has( event.code ) ) {

			if ( event.defaultPrevented ) return;
			movementHold.press( event.code, time );
			if ( event.key !== 'Shift' && event.code !== 'ShiftLeft' && event.code !== 'ShiftRight' ) event.preventDefault();

		} else if ( event.key === '?' ) {

			actionHold.press( 'Question', time );
			if ( event.code ) questionCodes.add( event.code );

		} else if ( actionCodes.has( event.code ) ) {

			actionHold.press( event.code, time );

		}

	}

	function keyUp( event ) {

		movementHold.release( event.code );
		actionHold.release( event.code );
		if ( event.key === '?' || ( event.code && questionCodes.delete( event.code ) ) ) {

			actionHold.release( 'Question' );

		}

	}

	function look( dx, dy, sensitivity ) {

		yaw += dx * sensitivity;
		pitch -= dy * sensitivity;

	}

	function trackPointerDevice( event ) {

		if ( event.pointerType === 'touch' ) {

			lastTouchTime = clock();
			setDevice( 'touch' );

		} else if ( event.pointerType === 'mouse' && clock() - lastTouchTime > 600 ) {

			setDevice( 'keyboard' );

		}

	}

	function start( event ) {

		trackPointerDevice( event );
		if ( mode === 'idle' || event.target !== canvas || event.button !== 0 || ownsLock() ) return;
		if ( drag ) return;
		const rect = canvas.getBoundingClientRect();
		const x = event.clientX, y = event.clientY;
		const touch = event.pointerType === 'touch';
		drag = {
			id: event.pointerId, x, y, startX: x, startY: y,
			speed: touch ? 2.1 / Math.max( 280, Math.min( rect.width, rect.height ) ) : 0.003
		};
		event.preventDefault();
		event.stopPropagation();
		try {

			canvas.setPointerCapture?.( event.pointerId );

		} catch { /* Synthetic pointer events may not have an active capture target. */ }

	}

	function move( event ) {

		if ( drag?.id !== event.pointerId || ownsLock() ) return;
		look( event.clientX - drag.x, event.clientY - drag.y, drag.speed );
		drag.x = event.clientX;
		drag.y = event.clientY;
		event.stopPropagation();

	}

	function release( event ) {

		if ( ! drag || event.pointerId !== drag.id ) return;
		const pointer = drag;
		drag = null;
		if ( event.type === 'pointerup' && Math.hypot( event.clientX - pointer.startX, event.clientY - pointer.startY ) < 5 ) {

			onTap?.( event.clientX, event.clientY );

		}

		event.stopPropagation();

	}

	// Fixed left touch stick: same 0.13 dead zone and cubic response as the gamepad stick.
	function sampleTouchStick( event ) {

		const rect = stickEl.getBoundingClientRect();
		const cx = rect.left + rect.width / 2;
		const cy = rect.top + rect.height / 2;
		const radius = Math.max( 20, Math.min( rect.width, rect.height ) * 0.36 );
		const rawX = ( event.clientX - cx ) / radius;
		const rawY = ( event.clientY - cy ) / radius;
		const shaped = shapeStick( rawX, rawY, STICK_DEADZONE );
		stickX = shaped.x;
		stickY = shaped.y;
		updateStickVisual( rawX, rawY, radius );

	}

	if ( stickEl ) {

		stickEl.addEventListener( 'pointerdown', event => {

			if ( mode === 'idle' || dialogOpen() || stickPointerId !== null ) return;
			trackPointerDevice( event );
			stickPointerId = event.pointerId;
			try {

				stickEl.setPointerCapture?.( event.pointerId );

			} catch { /* Ignore capture failures on synthetic events. */ }

			sampleTouchStick( event );
			event.preventDefault();
			event.stopPropagation();

		}, padOptions );

		stickEl.addEventListener( 'pointermove', event => {

			if ( event.pointerId !== stickPointerId ) return;
			sampleTouchStick( event );
			event.preventDefault();
			event.stopPropagation();

		}, padOptions );

		const endStick = event => {

			if ( event.pointerId !== stickPointerId ) return;
			stickPointerId = null;
			stickX = stickY = 0;
			updateStickVisual( 0, 0, 0 );
			event.stopPropagation();

		};

		for ( const type of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) {

			stickEl.addEventListener( type, endStick, padOptions );

		}

	}

	// Fixed right vertical thrust slider: bottom is 0%, top is 100%, springs back on release.
	function sampleTouchThrust( event ) {

		const rect = ( thrustTrackEl || thrustEl ).getBoundingClientRect();
		if ( rect.height <= 0 ) return;
		const raw = clamp( ( rect.bottom - event.clientY ) / rect.height, 0, 1 );
		touchThrust = shapeTrigger( raw, TRIGGER_DEADZONE );
		updateThrustVisual();

	}

	if ( thrustEl ) {

		thrustEl.addEventListener( 'pointerdown', event => {

			if ( mode === 'idle' || dialogOpen() || thrustPointerId !== null ) return;
			trackPointerDevice( event );
			thrustPointerId = event.pointerId;
			try {

				thrustEl.setPointerCapture?.( event.pointerId );

			} catch { /* Ignore capture failures on synthetic events. */ }

			sampleTouchThrust( event );
			event.preventDefault();
			event.stopPropagation();

		}, padOptions );

		thrustEl.addEventListener( 'pointermove', event => {

			if ( event.pointerId !== thrustPointerId ) return;
			sampleTouchThrust( event );
			event.preventDefault();
			event.stopPropagation();

		}, padOptions );

		const endThrust = event => {

			if ( event.pointerId !== thrustPointerId ) return;
			thrustPointerId = null;
			touchThrust = 0;
			updateThrustVisual();
			event.stopPropagation();

		};

		for ( const type of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) {

			thrustEl.addEventListener( type, endThrust, padOptions );

		}

		// Keyboard support for ARIA role="slider" on #touch-thrust.
		thrustEl.addEventListener( 'keydown', event => {

			if ( mode === 'idle' || dialogOpen() ) return;
			let next = null;
			if ( event.key === 'ArrowUp' || event.key === 'ArrowRight' ) next = touchThrust + 0.1;
			else if ( event.key === 'ArrowDown' || event.key === 'ArrowLeft' ) next = touchThrust - 0.1;
			else if ( event.key === 'PageUp' ) next = touchThrust + 0.25;
			else if ( event.key === 'PageDown' ) next = touchThrust - 0.25;
			else if ( event.key === 'Home' ) next = 0;
			else if ( event.key === 'End' ) next = 1;
			if ( next === null ) return;
			touchThrust = clamp( Math.round( next * 100 ) / 100, 0, 1 );
			updateThrustVisual();
			event.preventDefault();
			event.stopPropagation();

		}, padOptions );

		thrustEl.addEventListener( 'blur', () => {

			if ( thrustPointerId === null && touchThrust !== 0 ) {

				touchThrust = 0;
				updateThrustVisual();

			}

		}, { signal: listeners.signal } );

	}

	function bindHoldButton( button, pointers, togglePressed = false ) {

		if ( ! button ) return;
		button.addEventListener( 'pointerdown', event => {

			if ( mode === 'idle' || dialogOpen() ) return;
			trackPointerDevice( event );
			pointers.add( event.pointerId );
			button.classList.add( 'active' );
			if ( togglePressed ) button.setAttribute( 'aria-pressed', 'true' );
			try {

				button.setPointerCapture?.( event.pointerId );

			} catch { /* Ignore capture failures on synthetic events. */ }

			event.preventDefault();
			event.stopPropagation();

		}, padOptions );

		const end = event => {

			if ( ! pointers.delete( event.pointerId ) ) return;
			if ( pointers.size === 0 ) {

				button.classList.remove( 'active' );
				if ( togglePressed ) button.setAttribute( 'aria-pressed', 'false' );

			}

			event.stopPropagation();

		};

		for ( const type of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) {

			button.addEventListener( type, end, padOptions );

		}

	}

	bindHoldButton( riseEl, risePointers );
	bindHoldButton( diveEl, divePointers );
	bindHoldButton( boostEl, boostPointers, true );

	function triggerControl( ...ids ) {

		for ( const id of ids ) {

			const control = doc.getElementById?.( id );
			if ( control && ! control.hidden && ! control.disabled ) {

				control.click();
				return true;

			}

		}

		return false;

	}

	function pollGamepads() {

		if ( pollingGamepads ) return null;
		pollingGamepads = true;
		try {

			gamepadHeld.clear();
			if ( dialogOpen() ) return null;
			const pads = readPads();
			if ( ! pads || ! pads.length ) {

				releaseRightStickLook();
				return null;

			}

			let combined = null;
			const hudMode = doc.getElementById?.( 'flight-hud' )?.dataset?.mode || mode;
			const padMode = mode === 'walk' ? 'walk' : 'flight';

			for ( const pad of pads ) {

				if ( ! pad || pad.connected === false ) continue;
				if ( ! armer.check( pad ) ) continue;

				const state = readGamepad( pad, padMode );
				const index = pad.index ?? 0;
				const prev = previousPadButtons.get( index ) || {};
				const edge = name => state.pressed[ name ] && ! prev[ name ];

				// Record button state before firing controls so re-entrant mode switches cannot double-fire.
				previousPadButtons.set( index, state.pressed );

				if ( state.active ) setDevice( 'gamepad' );
				for ( const code of state.codes ) gamepadHeld.add( code );

				if ( edge( 'menu' ) ) triggerControl( 'flight-help-button', 'galaxy-help' );
				if ( dialogOpen() ) {

					reset();
					return null;

				}

				if ( edge( 'y' ) ) triggerControl( 'flight-camera' );
				if ( edge( 'x' ) ) triggerControl( 'manual', 'touchdown', 'disembark', 'board', 'flight-low-orbit' );
				if ( edge( 'b' ) ) triggerControl( 'submerge', 'micro-full', 'manual' );
				if ( edge( 'rb' ) && hudMode === 'landed' ) triggerControl( 'takeoff' );
				if ( edge( 'view' ) && hudMode !== 'ascent' ) triggerControl( 'flight-chart' );
				if ( edge( 'r3' ) ) {

					rightStickLook = false;
					triggerControl( 'flight-look' );

				}

				if ( edge( 'dpadUp' ) ) triggerControl( 'nozzles' );
				if ( edge( 'dpadDown' ) ) triggerControl( 'orbit' );

				if ( dialogOpen() ) {

					reset();
					return null;

				}

				if ( ! combined ) {

					combined = {
						leftX: state.left.x, leftY: state.left.y,
						rightX: state.right.x, rightY: state.right.y,
						thrust: state.thrust, brake: state.brake, boost: state.boost,
						lift: state.lift, roll: state.roll
					};

				} else {

					combined.leftX = clamp( combined.leftX + state.left.x, - 1, 1 );
					combined.leftY = clamp( combined.leftY + state.left.y, - 1, 1 );
					combined.rightX = clamp( combined.rightX + state.right.x, - 1, 1 );
					combined.rightY = clamp( combined.rightY + state.right.y, - 1, 1 );
					combined.thrust = Math.min( 1, combined.thrust + state.thrust );
					combined.brake = combined.brake || state.brake;
					combined.boost = combined.boost || state.boost;
					combined.lift = clamp( combined.lift + state.lift, - 1, 1 );
					combined.roll = clamp( combined.roll + state.roll, - 1, 1 );

				}

			}

			// Deflecting only the right stick during flight engages temporary free look so the camera orbits cleanly.
			if ( mode === 'flight' && hudMode !== 'landed' ) {

				const rightActive = Boolean( combined && ( combined.rightX !== 0 || combined.rightY !== 0 ) );
				const leftActive = Boolean( combined && ( combined.leftX !== 0 || combined.leftY !== 0 ) );
				const lookButton = doc.getElementById?.( 'flight-look' );
				const rearButton = doc.getElementById?.( 'flight-rear' );
				if ( rightActive && ! leftActive && ! rightStickLook && lookButton && ! lookButton.hidden &&
					lookButton.getAttribute( 'aria-pressed' ) === 'false' && rearButton?.getAttribute( 'aria-pressed' ) !== 'true' ) {

					rightStickLook = true;
					lookButton.click();

				} else if ( rightStickLook && ( ! rightActive || leftActive ) ) {

					releaseRightStickLook();

				}

			} else if ( rightStickLook ) {

				releaseRightStickLook();

			}

			return combined;

		} finally {

			pollingGamepads = false;

		}

	}

	view.addEventListener( 'keydown', keyDown, options );
	view.addEventListener( 'keyup', keyUp, options );
	view.addEventListener( 'pointerdown', start, options );
	view.addEventListener( 'pointermove', move, options );
	for ( const type of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) view.addEventListener( type, release, options );
	view.addEventListener( 'blur', () => {

		reset();

	}, { signal: listeners.signal } );
	view.addEventListener( 'focus', disarmGamepads, { signal: listeners.signal } );
	view.addEventListener( 'gamepadconnected', event => {

		armer.reset( event.gamepad?.index );
		if ( event.gamepad ) previousPadButtons.delete( event.gamepad.index );

	}, { signal: listeners.signal } );
	view.addEventListener( 'gamepaddisconnected', event => {

		armer.reset( event.gamepad?.index );
		if ( event.gamepad ) previousPadButtons.delete( event.gamepad.index );
		gamepadHeld.clear();
		releaseRightStickLook();

	}, { signal: listeners.signal } );
	doc.addEventListener( 'visibilitychange', () => {

		reset();

	}, options );
	doc.addEventListener( 'focusin', event => {

		if ( writing( event.target ) || dialogOpen() ) reset();

	}, options );
	doc.addEventListener( 'close', () => {

		reset();

	}, { capture: true, signal: listeners.signal } );

	// Mouse lock is optional. A rejected or unsupported request leaves drag active.
	canvas.addEventListener( 'dblclick', event => {

		if ( mode === 'idle' || ownsLock() || event.sourceCapabilities?.firesTouchEvents ) return;
		try {

			canvas.requestPointerLock?.()?.catch( () => {} );

		} catch { /* Pointer lock can be unavailable in embedded views. */ }

	}, options );
	doc.addEventListener( 'pointerlockchange', () => {

		if ( ownsLock() && ( mode === 'idle' || disposed ) ) doc.exitPointerLock();
		if ( locked && ! ownsLock() ) reset();
		locked = ownsLock();

	}, options );
	doc.addEventListener( 'mousemove', event => {

		if ( mode !== 'idle' && ownsLock() ) look( event.movementX, event.movementY, 0.0023 );

	}, options );

	function held() {

		const time = clock();
		const active = movementHold.held( time );
		for ( const code of actionHold.held( time ) ) active.add( code );
		for ( const code of gamepadHeld ) active.add( code );

		if ( mode === 'flight' ) {

			if ( stickX < 0 ) active.add( 'ArrowLeft' );
			else if ( stickX > 0 ) active.add( 'ArrowRight' );
			if ( stickY < 0 ) active.add( 'ArrowUp' );
			else if ( stickY > 0 ) active.add( 'ArrowDown' );
			if ( touchThrust > 0 ) active.add( 'KeyW' );

		} else if ( mode === 'walk' ) {

			if ( stickX < 0 ) active.add( 'KeyA' );
			else if ( stickX > 0 ) active.add( 'KeyD' );
			if ( stickY < 0 ) active.add( 'KeyW' );
			else if ( stickY > 0 ) active.add( 'KeyS' );

		}

		if ( risePointers.size > 0 ) active.add( 'Space' );
		if ( divePointers.size > 0 ) active.add( 'KeyX' );
		if ( boostPointers.size > 0 ) active.add( 'ShiftLeft' );
		return active;

	}

	function device() {

		return inputDevice;

	}

	function update( dt, nextMode ) {

		const next = ! disposed && ( nextMode === 'flight' || nextMode === 'walk' ) ? nextMode : 'idle';
		if ( next !== mode ) {

			if ( mode === 'idle' ) previousTouchAction = canvas.style.touchAction;
			else reset();
			mode = next;
			canvas.style.touchAction = mode === 'idle' ? previousTouchAction : 'none';

		}

		if ( dialogOpen() ) {

			reset();
			return { yaw: 0, pitch: 0, roll: 0, forward: 0, strafe: 0, lift: 0, brake: false, boost: false };

		}

		if ( mode === 'idle' ) {

			yaw = pitch = 0;
			const hudEl = doc.getElementById?.( 'flight-hud' );
			if ( ! disposed && hudEl && ! hudEl.hidden ) pollGamepads();
			else {

				gamepadHeld.clear();
				releaseRightStickLook();

			}

			return { yaw: 0, pitch: 0, roll: 0, forward: 0, strafe: 0, lift: 0, brake: false, boost: false };

		}

		const time = clock();
		const gp = pollGamepads();
		if ( dialogOpen() ) {

			reset();
			return { yaw: 0, pitch: 0, roll: 0, forward: 0, strafe: 0, lift: 0, brake: false, boost: false };

		}

		const turn = Math.max( 0, Math.min( 0.1, dt ) ) * 1.65;
		const flight = mode === 'flight';
		const hudMode = doc.getElementById?.( 'flight-hud' )?.dataset?.mode || mode;
		const lookActive = rightStickLook || hudMode === 'landed' ||
			doc.getElementById?.( 'flight-look' )?.getAttribute( 'aria-pressed' ) === 'true';

		const gpYaw = gp ? ( flight ? gp.leftX + ( lookActive ? gp.rightX : 0 ) : gp.rightX ) : 0;
		const gpPitch = gp ? ( flight ? - gp.leftY - ( lookActive ? gp.rightY : 0 ) : - gp.rightY ) : 0;
		const touchYaw = flight ? stickX : 0;
		const touchPitch = flight ? - stickY : 0;

		const forward = axis( 'KeyW', 'KeyS', time ) +
			( flight ? touchThrust : - stickY ) +
			( gp ? ( flight ? gp.thrust : - gp.leftY + gp.thrust ) : 0 );
		const strafe = axis( 'KeyD', 'KeyA', time ) +
			( flight ? 0 : stickX ) +
			( gp && ! flight ? gp.leftX : 0 );
		const length = Math.max( 1, Math.hypot( forward, strafe ) );
		const touchLiftAxis = Number( risePointers.size > 0 ) - Number( divePointers.size > 0 );
		const result = {
			yaw: yaw + turn * ( axis( 'ArrowRight', 'ArrowLeft', time ) + touchYaw + gpYaw ),
			pitch: pitch + turn * ( axis( 'ArrowUp', 'ArrowDown', time ) + touchPitch + gpPitch ),
			roll: flight ? clamp( axis( 'KeyE', 'KeyQ', time ) + ( gp?.roll || 0 ), - 1, 1 ) : 0,
			forward: forward / length,
			strafe: strafe / length,
			lift: clamp( axis( 'Space', 'KeyX', time ) + touchLiftAxis + ( gp?.lift || 0 ), - 1, 1 ),
			brake: flight && ( movementHold.has( 'KeyF', time ) || Boolean( gp?.brake ) ),
			boost: movementHold.has( 'ShiftLeft', time ) || movementHold.has( 'ShiftRight', time ) ||
				boostPointers.size > 0 || Boolean( gp?.boost )
		};
		yaw = pitch = 0;
		const dtMs = Number.isFinite( dt ) && dt > 0 ? dt * 1000 : 0;
		movementHold.step( dtMs );
		actionHold.step( dtMs );
		return result;

	}

	function dispose() {

		disposed = true;
		update( 0, 'idle' );
		disarmGamepads();
		listeners.abort();

	}

	return { update, reset, dispose, held, device };

}
