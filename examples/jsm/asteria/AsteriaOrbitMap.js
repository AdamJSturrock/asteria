/**
 * Optional top-down navigation aid. Only the orbit spacing in this panel is
 * schematic. The angles and AU readouts come from the current system.
 *
 * @param {HTMLButtonElement} button - The map toggle.
 * @param {Function} visit - Focus a planet by index.
 * @return {Object} Map update and dismissal methods.
 */
export function createOrbitMap( button, visit ) {

	const panel = document.createElement( 'section' );
	panel.id = 'asteria-orbits';
	panel.hidden = true;
	panel.setAttribute( 'aria-labelledby', 'orbit-map-title' );
	button.setAttribute( 'aria-controls', panel.id );
	button.setAttribute( 'aria-expanded', 'false' );

	const style = document.createElement( 'style' );
	style.textContent = `
		#asteria-orbits {
			position:fixed; top:max(68px,env(safe-area-inset-top)); left:3vw;
			width:min(444px,94vw); max-height:calc(100dvh - 88px); padding:12px;
			overflow:auto; overscroll-behavior:contain; pointer-events:auto;
			border:1px solid #a7ceef45; border-radius:20px; text-shadow:none;
			background:linear-gradient(130deg,#101e32fa,#060c18f5); text-align:left;
			color:#dee9fa; font:13px/1.4 system-ui,sans-serif;
		}
		#asteria-orbits .orbit-heading { display:flex; align-items:center; justify-content:space-between; gap:8px; padding-left:5px }
		#orbit-map-title { margin:0; font-size:16px; font-weight:500; color:#bcf8ee; overflow-wrap:anywhere }
		#asteria-orbits .orbit-dismiss { padding:0; font-size:21px; width:40px; height:40px; flex:none }
		#asteria-orbits .orbit-layout { display:grid; grid-template-columns:1fr 1fr; gap:8px; align-items:center; margin-top:8px }
		#asteria-orbits .orbit-field { position:relative; aspect-ratio:1; background:radial-gradient(circle,#fff6d1 0 3%,#ffbd6066 4%,transparent 16%) }
		#asteria-orbits .orbit-path { position:absolute; border:1px solid #a7ceef40; border-radius:50%; pointer-events:none }
		#asteria-orbits .orbit-dot { position:absolute; top:50%; left:100%; transform:translate(-50%,-50%); width:10px; height:10px; padding:0; pointer-events:auto; background:var(--tint) }
		#asteria-orbits .orbit-path.lit, #asteria-orbits .orbit-path:hover { border-color:#b8f5e8 }
		#asteria-orbits .orbit-path.lit button { box-shadow:0 0 0 2px #091327,0 0 0 3px #b8f5e8 }
		#asteria-orbits .orbit-key { display:grid; min-width:0; gap:2px }
		#asteria-orbits .orbit-row { display:flex; gap:7px; align-items:center; padding:5px 8px; min-width:0; min-height:34px; border-radius:11px; text-align:left }
		#asteria-orbits .orbit-row::before { content:''; width:10px; height:10px; flex:none; background:var(--tint); border-radius:50% }
		#asteria-orbits .orbit-row span { overflow-wrap:anywhere }
		#asteria-orbits .orbit-row span:last-child { margin-left:auto; flex:none; font:12px ui-monospace,monospace }
		#asteria-orbits button:focus-visible { outline:2px solid #b8f5e8; outline-offset:1px }
		@media (pointer:coarse) { #asteria-orbits .orbit-row { min-height:44px } }
		@media (max-width:460px) {
			#asteria-orbits { top:92px; max-height:calc(100dvh - 110px) }
			#asteria-orbits .orbit-layout { grid-template-columns:1fr }
			#asteria-orbits .orbit-field { width:min(60vw,30dvh); margin:auto }
			#asteria-orbits .orbit-key { grid-template-columns:repeat(2,minmax(0,1fr)) }
			#asteria-orbits .orbit-row { font-size:12px; gap:5px; padding:4px }
		}
		@media (max-height:480px) {
			#asteria-orbits { top:8px; width:min(444px,calc(94vw - 68px)); max-height:calc(100dvh - 16px) }
		}
	`;
	document.head.append( style );

	panel.innerHTML = `
		<div class="orbit-heading">
			<div>
				<h2 id="orbit-map-title"></h2>
				<div>Schematic spacing · Orbital radius in AU</div>
			</div>
			<button type="button" class="orbit-dismiss" aria-label="Dismiss orbit map">×</button>
		</div>
		<div class="orbit-layout">
			<div class="orbit-field"></div>
			<div class="orbit-key"></div>
		</div>`;
	button.closest( '#system-panel' ).append( panel );
	const field = panel.querySelector( '.orbit-field' );
	const key = panel.querySelector( '.orbit-key' );
	const dismiss = panel.querySelector( '.orbit-dismiss' );
	const title = panel.querySelector( 'h2' );
	const format = new Intl.NumberFormat( 'en', { maximumSignificantDigits: 4 } );
	const entries = [];
	let current = null;
	let selected = - 1;

	function close() {

		if ( panel.hidden ) return;
		button.setAttribute( 'aria-expanded', 'false' );
		if ( panel.contains( document.activeElement ) ) button.focus();
		panel.hidden = true;

	}

	function populate() {

		const { bodies, star } = current;
		title.textContent = star.name + ' · Orbit map';
		field.replaceChildren();
		key.replaceChildren();
		entries.length = 0;
		for ( const [ index, body ] of bodies.entries() ) {

			const { name, orbit, color } = body.planet;
			const ring = document.createElement( 'div' );
			ring.className = 'orbit-path';
			ring.style.inset = 45 - 41 * ( index + 1 ) / bodies.length + '%';
			const dot = document.createElement( 'button' );
			dot.type = 'button';
			dot.tabIndex = - 1;
			dot.className = 'orbit-dot';
			dot.title = name;
			dot.setAttribute( 'aria-label', name );
			dot.style.setProperty( '--tint', color );
			ring.append( dot );
			field.append( ring );

			const row = document.createElement( 'button' );
			row.type = 'button';
			row.className = 'orbit-row';
			row.style.setProperty( '--tint', color );
			const label = document.createElement( 'span' );
			label.textContent = name;
			const distance = document.createElement( 'span' );
			distance.textContent = format.format( orbit );
			row.append( label, distance );
			row.setAttribute( 'aria-label', name + ', ' + distance.textContent + ' AU' );
			key.append( row );
			row.onfocus = row.onpointerenter = () => ring.classList.add( 'lit' );
			row.onblur = row.onpointerleave = () => ring.classList.toggle( 'lit', selected === index );
			row.onclick = dot.onclick = () => {

				close();
				visit( index );

			};

			entries.push( { ring, row, angle: null } );

		}

		selected = - 2;

	}

	function update( system ) {

		if ( current !== system ) {

			close();
			current = system;
			entries.length = 0;
			field.replaceChildren();
			key.replaceChildren();

		}

		if ( panel.hidden ) return;
		for ( let i = 0; i < entries.length; i ++ ) {

			const entry = entries[ i ];
			const { x, z } = system.bodies[ i ].plane ?? system.bodies[ i ].mesh.position;
			const angle = Math.round( Math.atan2( z, x ) * 1000 );
			if ( angle !== entry.angle ) {

				entry.angle = angle;
				entry.ring.style.transform = 'rotate(' + angle / 1000 + 'rad)';

			}

			if ( selected !== system.selected ) {

				entry.ring.classList.toggle( 'lit', i === system.selected );
				entry.row.setAttribute( 'aria-pressed', i === system.selected );

			}

		}

		selected = system.selected;

	}

	dismiss.onclick = close;
	button.onclick = () => {

		if ( ! current || ! panel.hidden ) return close();
		populate();
		panel.hidden = false;
		button.setAttribute( 'aria-expanded', 'true' );
		update( current );
		dismiss.focus();

	};

	document.addEventListener( 'pointerdown', event => {

		if ( ! panel.hidden && ! panel.contains( event.target ) && ! button.contains( event.target ) ) close();

	} );
	document.addEventListener( 'keydown', event => {

		if ( ! panel.hidden && event.key === 'Escape' ) {

			event.stopPropagation();
			close();

		}

	} );

	return { update, close };

}
