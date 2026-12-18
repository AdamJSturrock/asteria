// Vertical logarithmic scale ruler running from the observable universe at the
// top down to the Planck length at the bottom. Stays slim along the right edge
// and widens on hover or focus to show unit labels, bands and landmarks.
import { HIGHEST, LOWEST, bands, formatLength, landmarks } from './AsteriaScale.js';

const SPAN = HIGHEST - LOWEST;

function clamp( value, min, max ) {

	return Math.max( min, Math.min( max, value ) );

}

function fractionOf( s ) {

	return clamp( ( HIGHEST - s ) / SPAN, 0, 1 );

}

// Keep decade tick labels short enough to sit beside the rail in one column.
function shortUnit( decade ) {

	const formatted = formatLength( Math.pow( 10, decade ) );
	return formatted.text
		.replace( /\.0+(?=\s|$)/, '' )
		.replace( /\s*billion light-years/, ' B ly' )
		.replace( /\s*million light-years/, ' M ly' )
		.replace( /\s*thousand light-years/, ' k ly' )
		.replace( /\s*light-years?/, ' ly' )
		.replace( /\s*Planck lengths?/, ' ℓP' );

}

// Spread crowded landmark captions slightly while keeping every dot at its true
// logarithmic position on the rail.
function spreadPositions( raw, minGap ) {

	const out = raw.slice();
	for ( let pass = 0; pass < 8; pass ++ ) {

		for ( let i = 1; i < out.length; i ++ ) {

			const gap = out[ i ] - out[ i - 1 ];
			if ( gap < minGap ) {

				const push = ( minGap - gap ) * 0.5;
				out[ i - 1 ] = Math.max( 0.015, out[ i - 1 ] - push );
				out[ i ] = Math.min( 0.985, out[ i ] + push );

			}

		}

	}

	return out;

}

export function createScaleRuler( host = document.body ) {

	const doc = host.ownerDocument || document;
	const coarse = () => typeof matchMedia === 'function' && matchMedia( '(pointer: coarse)' ).matches;
	const root = doc.createElement( 'aside' );
	root.id = 'scale-ruler';
	root.className = 'scale-ruler';
	root.setAttribute( 'aria-label', 'Scale ruler' );

	const track = doc.createElement( 'div' );
	track.className = 'sr-track';
	root.append( track );

	const rail = doc.createElement( 'div' );
	rail.className = 'sr-rail';
	rail.setAttribute( 'aria-hidden', 'true' );
	track.append( rail );

	// Bands (visible light rainbow, unexplored hatched zone, etc.).
	const bandLayer = doc.createElement( 'div' );
	bandLayer.className = 'sr-bands';
	bandLayer.setAttribute( 'aria-hidden', 'true' );
	for ( const band of bands ) {

		const hi = Math.max( band.top, band.bottom );
		const lo = Math.min( band.top, band.bottom );
		const top = fractionOf( hi ) * 100;
		const bottom = fractionOf( lo ) * 100;
		const node = doc.createElement( 'div' );
		node.className = 'sr-band sr-band-' + band.id;
		node.style.top = top.toFixed( 3 ) + '%';
		node.style.height = Math.max( 0.65, bottom - top ).toFixed( 3 ) + '%';
		node.title = band.label;
		if ( hi - lo >= 4 ) {

			const caption = doc.createElement( 'span' );
			caption.className = 'sr-band-label';
			caption.textContent = band.label;
			node.append( caption );

		}

		bandLayer.append( node );

	}

	track.append( bandLayer );

	// Ticks at every decade, with unit labels every third decade.
	const tickLayer = doc.createElement( 'div' );
	tickLayer.className = 'sr-ticks';
	tickLayer.setAttribute( 'aria-hidden', 'true' );
	const topDecade = Math.floor( HIGHEST );
	const bottomDecade = Math.ceil( LOWEST );
	for ( let d = topDecade; d >= bottomDecade; d -- ) {

		const major = d % 3 === 0;
		const tick = doc.createElement( 'div' );
		tick.className = major ? 'sr-tick sr-major' : 'sr-tick';
		tick.style.top = ( fractionOf( d ) * 100 ).toFixed( 3 ) + '%';
		if ( major ) {

			const unit = doc.createElement( 'span' );
			unit.className = 'sr-unit';
			unit.textContent = shortUnit( d );
			tick.append( unit );

		}

		tickLayer.append( tick );

	}

	track.append( tickLayer );

	// Landmarks: clickable dots at exact log positions, captions spaced softly.
	const landmarkLayer = doc.createElement( 'div' );
	landmarkLayer.className = 'sr-landmarks';
	const sorted = landmarks.map( item => {

		const s = Math.log10( item.metres );
		return { ...item, s, frac: fractionOf( s ) };

	} ).sort( ( a, b ) => a.frac - b.frac );
	const captionFracs = spreadPositions( sorted.map( item => item.frac ), 0.023 );
	const pickListeners = new Set();

	function emitPick( s, landmark ) {

		for ( const fn of pickListeners ) fn( s, landmark );

	}

	sorted.forEach( ( item, index ) => {

		const sizeText = formatLength( item.metres ).text;
		const button = doc.createElement( 'button' );
		button.type = 'button';
		button.className = 'sr-landmark' + ( item.id === 'human' ? ' sr-human' : '' );
		button.dataset.id = item.id;
		button.dataset.s = item.s.toFixed( 3 );
		button.style.top = ( item.frac * 100 ).toFixed( 3 ) + '%';
		button.setAttribute( 'aria-label', item.label + ' · ' + sizeText );
		button.title = item.label + ' (' + sizeText + ')';

		const label = doc.createElement( 'span' );
		label.className = 'sr-label';
		label.textContent = item.label;
		const shift = captionFracs[ index ] - item.frac;
		if ( Math.abs( shift ) > 0.0005 ) {

			label.style.setProperty( '--sr-shift', ( shift * 520 ).toFixed( 1 ) + 'px' );

		}

		const dot = doc.createElement( 'span' );
		dot.className = 'sr-dot';
		dot.setAttribute( 'aria-hidden', 'true' );
		button.append( label, dot );

		button.addEventListener( 'click', event => {

			event.stopPropagation();
			if ( coarse() && ! root.classList.contains( 'expanded' ) ) {

				root.classList.add( 'expanded' );
				return;

			}

			root.classList.remove( 'expanded' );
			emitPick( item.s, { id: item.id, label: item.label, metres: item.metres, s: item.s } );

		} );

		landmarkLayer.append( button );

	} );

	track.append( landmarkLayer );

	// Current view-width marker and readout pill.
	const marker = doc.createElement( 'div' );
	marker.className = 'sr-marker';
	marker.setAttribute( 'aria-live', 'off' );
	const readout = doc.createElement( 'span' );
	readout.className = 'sr-readout';
	const pointer = doc.createElement( 'span' );
	pointer.className = 'sr-pointer';
	pointer.setAttribute( 'aria-hidden', 'true' );
	marker.append( readout, pointer );
	track.append( marker );

	// Clicking directly on the rail travels to that scale.
	track.addEventListener( 'click', event => {

		if ( event.target.closest( '.sr-landmark' ) ) return;
		if ( coarse() && ! root.classList.contains( 'expanded' ) ) {

			root.classList.add( 'expanded' );
			return;

		}

		const rect = track.getBoundingClientRect();
		if ( rect.height <= 0 ) return;
		const frac = clamp( ( event.clientY - rect.top ) / rect.height, 0, 1 );
		const s = HIGHEST - frac * SPAN;
		root.classList.remove( 'expanded' );
		emitPick( s, null );

	} );

	// Keep drags and wheel scrolls on the ruler from reaching the 3D canvas.
	const stop = event => event.stopPropagation();
	root.addEventListener( 'pointerdown', stop );
	root.addEventListener( 'wheel', stop, { passive: true } );

	const collapseOutside = event => {

		if ( root.classList.contains( 'expanded' ) && ! root.contains( event.target ) ) {

			root.classList.remove( 'expanded' );

		}

	};

	doc.addEventListener( 'pointerdown', collapseOutside, true );

	host.append( root );

	let lastS = NaN;
	let lastText = '';

	function set( s ) {

		if ( ! Number.isFinite( s ) ) return;
		const clamped = clamp( s, LOWEST, HIGHEST );
		if ( Math.abs( clamped - lastS ) < 0.0004 ) return;
		lastS = clamped;
		const pct = fractionOf( clamped ) * 100;
		marker.style.top = pct.toFixed( 3 ) + '%';
		root.dataset.scale = clamped.toFixed( 3 );
		const formatted = formatLength( Math.pow( 10, clamped ) );
		const text = formatted.text;
		if ( text !== lastText ) {

			lastText = text;
			readout.textContent = text;
			readout.title = formatted.alt ? text + ' (' + formatted.alt + ')' : text;

		}

	}

	function onPick( fn ) {

		if ( typeof fn !== 'function' ) return () => {};
		pickListeners.add( fn );
		return () => pickListeners.delete( fn );

	}

	function dispose() {

		doc.removeEventListener( 'pointerdown', collapseOutside, true );
		pickListeners.clear();
		root.remove();

	}

	return {
		set,
		onPick,
		dispose,
		element: root,
		get hidden() {

			return root.hidden;

		},
		set hidden( value ) {

			root.hidden = Boolean( value );

		}
	};

}
