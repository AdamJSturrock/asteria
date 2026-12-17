/**
 * Input for a first-person camera. Pass seconds to update() each frame,
 * including 'idle' when orbit controls own the canvas. Only yaw and pitch
 * are angular displacements. The caller integrates the other axes.
 */
export function createPilot( { canvas, onTap } ) {

	const doc = canvas.ownerDocument;
	const view = doc.defaultView;
	const listeners = new AbortController();
	const options = { capture: true, passive: false, signal: listeners.signal };
	const codes = new Set( [
		'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyF', 'KeyQ', 'KeyE', 'Space', 'KeyX',
		'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'
	] );
	const down = new Set();
	const axis = ( positive, negative ) => Number( down.has( positive ) ) - Number( down.has( negative ) );
	const ownsLock = () => doc.pointerLockElement === canvas;
	const writing = element => element?.isContentEditable || element?.closest?.( 'input,textarea,select,[role="textbox"],[role="slider"]' );

	let mode = 'idle', disposed = false, previousTouchAction;
	let stick, drag, stickX = 0, stickY = 0, boost = false;
	let yaw = 0, pitch = 0, locked = false;
	const pad = doc.createElement( 'div' );
	const thumb = doc.createElement( 'div' );
	pad.setAttribute( 'aria-hidden', 'true' );
	pad.style.cssText = 'position:fixed;z-index:2;pointer-events:none;border-radius:50%;background:#07162266;box-shadow:inset 0 0 0 1px #c3f9ff88';
	thumb.style.cssText = 'position:absolute;inset:33%;border-radius:50%;background:#b9f6eed9';
	pad.appendChild( thumb );

	function clearStick() {

		stick = null;
		stickX = stickY = 0;
		boost = false;
		pad.remove();

	}

	function reset() {

		down.clear();
		yaw = pitch = 0;
		for ( const pointer of [ stick, drag ] ) {

			if ( pointer && canvas.hasPointerCapture( pointer.id ) ) canvas.releasePointerCapture( pointer.id );

		}

		drag = null;
		clearStick();
		if ( ownsLock() ) doc.exitPointerLock();
		locked = false;

	}

	function keyDown( event ) {

		if ( mode === 'idle' || ! codes.has( event.code ) || event.isComposing || event.defaultPrevented ||
			event.ctrlKey || event.altKey || event.metaKey || writing( event.target ) || doc.querySelector( 'dialog[open]' ) ) return;

		down.add( event.code );
		if ( event.key !== 'Shift' ) event.preventDefault();

	}

	function look( dx, dy, sensitivity ) {

		yaw += dx * sensitivity;
		pitch -= dy * sensitivity;

	}

	function start( event ) {

		if ( mode === 'idle' || event.target !== canvas || event.button !== 0 || ownsLock() ) return;
		const rect = canvas.getBoundingClientRect();
		const x = event.clientX, y = event.clientY;
		const touch = event.pointerType === 'touch';
		const pointer = { id: event.pointerId, x, y, startX: x, startY: y };

		// Capture only gestures that begin on the scene. The HUD keeps its own input.
		if ( touch && x < rect.left + rect.width / 2 ) {

			if ( stick ) return;
			stick = pointer;
			const radius = Math.max( 36, Math.min( 64, Math.min( rect.width, rect.height ) * 0.12 ) );
			stick.radius = radius;
			pad.style.width = pad.style.height = 2 * radius + 'px';
			pad.style.left = x - radius + 'px';
			pad.style.top = y - radius + 'px';
			thumb.style.transform = '';
			thumb.style.background = '#b9f6eed9';
			doc.body.appendChild( pad );

		} else {

			if ( drag ) return;
			drag = pointer;
			drag.speed = touch ? 2.1 / Math.max( 280, Math.min( rect.width, rect.height ) ) : 0.003;

		}

		event.preventDefault();
		event.stopPropagation();
		canvas.setPointerCapture( event.pointerId );

	}

	function move( event ) {

		const id = event.pointerId;
		if ( stick?.id === id ) {

			const x = ( event.clientX - stick.x ) / stick.radius;
			const y = ( event.clientY - stick.y ) / stick.radius;
			const length = Math.hypot( x, y );
			const gain = Math.min( 1, Math.max( 0, ( length - 0.12 ) / 0.88 ) ) / ( length || 1 );
			stickX = x * gain;
			stickY = - y * gain;
			// Hysteresis lets the thumb rest near the boundary without changing speed.
			boost = length > ( boost ? 1.1 : 1.35 );
			thumb.style.background = boost ? '#ffd08b' : '#b9f6eed9';
			thumb.style.transform = 'translate(' + stickX * 100 + '%, ' + ( - stickY * 100 ) + '%)';

		} else if ( drag?.id === id && ! ownsLock() ) {

			look( event.clientX - drag.x, event.clientY - drag.y, drag.speed );
			drag.x = event.clientX;
			drag.y = event.clientY;

		} else {

			return;

		}

		event.stopPropagation();

	}

	function release( event ) {

		const pointer = event.pointerId === stick?.id ? stick : event.pointerId === drag?.id ? drag : null;
		if ( ! pointer ) return;
		if ( pointer === stick ) clearStick();
		else drag = null;
		if ( event.type === 'pointerup' && Math.hypot( event.clientX - pointer.startX, event.clientY - pointer.startY ) < 5 ) {

			onTap?.( event.clientX, event.clientY );

		}

		event.stopPropagation();

	}

	view.addEventListener( 'keydown', keyDown, options );
	view.addEventListener( 'keyup', event => down.delete( event.code ), options );
	view.addEventListener( 'pointerdown', start, options );
	view.addEventListener( 'pointermove', move, options );
	for ( const type of [ 'pointerup', 'pointercancel', 'lostpointercapture' ] ) view.addEventListener( type, release, options );
	view.addEventListener( 'blur', reset, { signal: listeners.signal } );
	doc.addEventListener( 'visibilitychange', reset, options );
	doc.addEventListener( 'focusin', event => {

		if ( writing( event.target ) ) reset();

	}, options );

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

	function update( dt, nextMode ) {

		const next = ! disposed && ( nextMode === 'flight' || nextMode === 'walk' ) ? nextMode : 'idle';
		if ( next !== mode ) {

			if ( mode === 'idle' ) previousTouchAction = canvas.style.touchAction;
			else reset();
			mode = next;
			canvas.style.touchAction = mode === 'idle' ? previousTouchAction : 'none';

		}

		const forward = axis( 'KeyW', 'KeyS' ) + stickY;
		const strafe = axis( 'KeyD', 'KeyA' ) + stickX;
		const length = Math.max( 1, Math.hypot( forward, strafe ) );
		const turn = Math.max( 0, Math.min( 0.1, dt ) ) * 1.65;
		const result = {
			yaw: yaw + turn * axis( 'ArrowRight', 'ArrowLeft' ),
			pitch: pitch + turn * axis( 'ArrowUp', 'ArrowDown' ),
			roll: mode === 'flight' ? axis( 'KeyE', 'KeyQ' ) : 0,
			forward: forward / length,
			strafe: strafe / length,
			lift: axis( 'Space', 'KeyX' ),
			brake: mode === 'flight' && down.has( 'KeyF' ),
			boost: boost || down.has( 'ShiftLeft' ) || down.has( 'ShiftRight' )
		};
		yaw = pitch = 0;
		return result;

	}

	function dispose() {

		disposed = true;
		update( 0, 'idle' );
		listeners.abort();

	}

	return { update, reset, dispose };

}
