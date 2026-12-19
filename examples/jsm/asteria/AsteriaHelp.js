/**
 * Native help and settings dialog. Reads keyboard, gamepad and touch bindings
 * from AsteriaPilot.js and the page's aria-keyshortcuts attributes so the
 * listed controls never drift from the live bindings.
 */
import { PILOT_BINDINGS } from './AsteriaPilot.js';

const QUALITY_OPTIONS = [
	{ value: 'auto', label: 'Auto', note: 'Adjusts resolution automatically to keep frame rate steady.' },
	{ value: 'sharper', label: 'Sharper', note: 'Uses the full display pixel ratio for crisp detail.' },
	{ value: 'faster', label: 'Faster', note: 'Caps pixel ratio at 1 for smoother performance.' }
];

const SHORTCUT_GROUPS = {
	flight: [
		{ id: 'takeoff', label: 'Lift off when landed' },
		{ id: 'touchdown', label: 'Land on the surface' }
	],
	systems: [
		{ id: 'flight-camera', label: 'Switch cockpit or chase camera' },
		{ id: 'flight-look', label: 'Toggle free look' },
		{ id: 'flight-rear', label: 'Look back in space' },
		{ id: 'nozzles', label: 'Cycle engine tilt' },
		{ id: 'flight-chart', label: 'Open navigation chart' },
		{ id: 'flight-scan', label: 'Scan planet' },
		{ id: 'flight-vision', label: 'Toggle near-infrared vision' },
		{ id: 'planet-scan', label: 'Open planet scanner' },
		{ id: 'flight-low-orbit', label: 'Enter or release low orbit' },
		{ id: 'orbit', label: 'Return to orbit or exit flight' },
		{ id: 'hud-toggle', label: 'Show or hide HUD' },
		{ id: 'sound-toggle', label: 'Mute or enable sound' },
		{ id: 'flight-help-button', label: 'Open controls and settings' }
	],
	walk: [
		{ id: 'disembark', label: 'Exit ship' },
		{ id: 'board', label: 'Board ship' },
		{ id: 'shrink', label: 'Shrink into the ground' }
	],
	dive: [
		{ id: 'submerge', label: 'Dive underwater or surface' }
	],
	micro: [
		{ id: 'micro-down', label: 'Hold to shrink deeper' },
		{ id: 'micro-up', label: 'Hold to grow back' },
		{ id: 'micro-full', label: 'Return to full size' }
	],
	galaxy: [
		{ id: 'focus', label: 'Centre the selected star or galaxy' },
		{ id: 'cinematic', label: 'Toggle cinematic orbit' },
		{ id: 'planet-scan', label: 'Open planet scanner' },
		{ id: 'flight-vision', label: 'Toggle near-infrared vision' },
		{ id: 'hud-toggle', label: 'Show or hide HUD' },
		{ id: 'sound-toggle', label: 'Mute or enable sound' },
		{ id: 'skip-intro', label: 'Skip opening or clear selection' },
		{ id: 'galaxy-help', label: 'Open controls and settings' }
	]
};

const SECTION_TITLES = [
	[ 'flight', 'Flight' ],
	[ 'systems', 'Camera & systems' ],
	[ 'galaxy', 'Galaxy view' ],
	[ 'walk', 'Walking' ],
	[ 'dive', 'Diving' ],
	[ 'micro', 'Micro zoom' ]
];

const STYLES = `
	#asteria-help {
		width: min(1060px, 94vw);
		max-height: 92dvh;
		margin: auto;
		padding: 0;
		border: 1px solid rgba(220, 236, 255, 0.24);
		border-radius: 18px;
		background: rgba(10, 18, 32, 0.84);
		color: #edf5ff;
		font: 13px/1.38 system-ui, -apple-system, sans-serif;
		font-variant-numeric: tabular-nums;
		box-shadow: 0 24px 80px rgba(0, 4, 14, 0.62);
		backdrop-filter: blur(22px);
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		color-scheme: dark;
	}
	#asteria-help::backdrop {
		background: rgba(2, 6, 16, 0.56);
		backdrop-filter: blur(8px);
	}
	#asteria-help :focus-visible {
		outline: 1.5px solid rgba(184, 245, 232, 0.68);
		outline-offset: 2px;
	}
	#asteria-help .ah-head {
		position: sticky;
		top: 0;
		z-index: 2;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 11px 16px 10px 20px;
		background: rgba(11, 20, 35, 0.9);
		border-bottom: 1px solid rgba(220, 236, 255, 0.14);
		backdrop-filter: blur(16px);
	}
	#asteria-help h2 {
		margin: 0;
		font: 450 17px/1.25 system-ui, -apple-system, sans-serif;
		letter-spacing: .01em;
		color: #f4f8ff;
	}
	#asteria-help .ah-close {
		flex: none;
		width: 32px;
		height: 32px;
		padding: 0;
		border: 1px solid rgba(220, 236, 255, 0.22);
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.06);
		color: rgba(235, 246, 255, 0.9);
		font: 19px/1 system-ui, sans-serif;
		cursor: pointer;
		touch-action: manipulation;
	}
	#asteria-help .ah-close:hover {
		background: rgba(255, 255, 255, 0.14);
		border-color: rgba(210, 248, 240, 0.52);
	}
	#asteria-help .ah-body {
		padding: 10px 20px 12px;
		display: grid;
		gap: 9px;
	}
	#asteria-help .ah-settings {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 8px 22px;
		padding: 9px 15px;
		border: 1px solid rgba(220, 236, 255, 0.15);
		border-radius: 13px;
		background: rgba(255, 255, 255, 0.035);
	}
	#asteria-help .ah-field {
		display: flex;
		flex-direction: column;
		gap: 3px;
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	#asteria-help .ah-label-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 10px;
		font-size: 12.5px;
		color: rgba(232, 243, 255, 0.9);
	}
	#asteria-help .ah-field legend {
		padding: 0;
		margin-bottom: 3px;
		font-size: 12.5px;
		color: rgba(232, 243, 255, 0.9);
	}
	#asteria-help .ah-volume-value {
		font: 500 12px ui-monospace, monospace;
		color: #b8f5e8;
	}
	#asteria-help input[type=range] {
		display: block;
		width: 100%;
		height: 24px;
		margin: 0;
		accent-color: #b8f5e8;
		cursor: pointer;
	}
	#asteria-help .ah-quality-group {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 3px;
		padding: 3px;
		border: 1px solid rgba(220, 236, 255, 0.18);
		border-radius: 10px;
		background: rgba(5, 11, 22, 0.48);
	}
	#asteria-help .ah-quality-option {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 28px;
		border-radius: 7px;
		font: 480 12px system-ui, sans-serif;
		color: rgba(215, 230, 248, 0.88);
		cursor: pointer;
		user-select: none;
		touch-action: manipulation;
	}
	#asteria-help .ah-quality-option input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	#asteria-help .ah-quality-option:has(input:checked) {
		background: rgba(194, 245, 235, 0.9);
		color: #05171a;
		font-weight: 550;
	}
	#asteria-help .ah-quality-option:has(input:focus-visible) {
		outline: 1.5px solid rgba(184, 245, 232, 0.72);
		outline-offset: 2px;
	}
	#asteria-help .ah-quality-option:hover:not(:has(input:checked)) {
		background: rgba(255, 255, 255, 0.08);
	}
	#asteria-help .ah-note {
		margin: 1px 0 0;
		font-size: 11px;
		line-height: 1.35;
		color: rgba(190, 212, 236, 0.78);
	}
	#asteria-help .ah-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	#asteria-help .ah-tab {
		min-height: 31px;
		min-width: 44px;
		padding: 0 13px;
		border: 1px solid rgba(220, 236, 255, 0.2);
		border-radius: 9px;
		background: rgba(255, 255, 255, 0.05);
		color: rgba(226, 238, 252, 0.88);
		font: 460 12px system-ui, sans-serif;
		cursor: pointer;
		touch-action: manipulation;
	}
	#asteria-help .ah-tab:hover {
		background: rgba(255, 255, 255, 0.11);
		border-color: rgba(210, 248, 240, 0.45);
	}
	#asteria-help .ah-tab[aria-selected=true] {
		background: rgba(194, 245, 235, 0.9);
		border-color: rgba(218, 255, 247, 0.92);
		color: #05171a;
		font-weight: 540;
	}
	#asteria-help .ah-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 9px 13px;
		align-items: stretch;
	}
	#asteria-help .ah-section {
		padding: 9px 13px;
		border: 1px solid rgba(220, 236, 255, 0.14);
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.032);
	}
	#asteria-help h3 {
		margin: 0 0 4px;
		font: 600 10px/1.3 ui-monospace, monospace;
		letter-spacing: .1em;
		text-transform: uppercase;
		color: rgba(184, 245, 232, 0.88);
	}
	#asteria-help table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}
	#asteria-help th, #asteria-help td {
		padding: 3.5px 0;
		border-top: 1px solid rgba(220, 236, 255, 0.085);
		vertical-align: middle;
	}
	#asteria-help tr:first-child :is(th, td) {
		border-top: 0;
	}
	#asteria-help th {
		text-align: left;
		font-weight: 400;
		color: rgba(232, 242, 255, 0.88);
		padding-right: 8px;
	}
	#asteria-help td {
		text-align: right;
		white-space: nowrap;
	}
	#asteria-help kbd {
		display: inline-block;
		padding: 1.5px 5.5px;
		margin-left: 3.5px;
		border: 1px solid rgba(220, 236, 255, 0.24);
		border-radius: 5px;
		background: rgba(255, 255, 255, 0.08);
		color: #edf6ff;
		font: 500 10px/1.35 ui-monospace, monospace;
	}
	#asteria-help kbd:first-child {
		margin-left: 0;
	}
	#asteria-help .ah-footer-note {
		margin: 0;
		font-size: 11.5px;
		color: rgba(184, 206, 230, 0.78);
	}
	@media (pointer: coarse) {
		#asteria-help .ah-close { width: 44px; height: 44px }
		#asteria-help input[type=range] { height: 44px }
		#asteria-help .ah-quality-option { min-height: 44px }
		#asteria-help .ah-tab { min-height: 44px }
	}
	@media (max-width: 960px) {
		#asteria-help { width: min(760px, 94vw) }
		#asteria-help .ah-grid { grid-template-columns: repeat(2, minmax(0, 1fr)) }
	}
	@media (max-width: 660px) {
		#asteria-help .ah-head { padding: 11px 14px 10px 16px }
		#asteria-help .ah-body { padding: 12px 14px 16px }
		#asteria-help .ah-grid { grid-template-columns: 1fr }
	}
	@media (prefers-reduced-motion: reduce) {
		#asteria-help, #asteria-help * {
			transition: none !important;
			animation: none !important;
		}
	}
`;

export function formatShortcutTokens( shortcut ) {

	if ( ! shortcut || typeof shortcut !== 'string' ) return [];
	return shortcut.trim().split( /\s+/ ).filter( Boolean ).map( token => {

		if ( token === 'Shift+/' || token === '?' ) return '?';
		if ( token === 'Escape' ) return 'Esc';
		if ( token === 'Space' ) return 'Space';
		return token;

	} );

}

// Collect shortcuts from elements carrying aria-keyshortcuts in the live document.
export function readPageShortcuts( doc ) {

	const byId = new Map();
	if ( ! doc?.querySelectorAll ) return byId;
	for ( const node of doc.querySelectorAll( '[aria-keyshortcuts]' ) ) {

		if ( ! node.id ) continue;
		const keys = formatShortcutTokens( node.getAttribute( 'aria-keyshortcuts' ) );
		if ( keys.length > 0 ) byId.set( node.id, keys );

	}

	return byId;

}

function appendKeys( cell, keys, doc ) {

	for ( const key of keys ) {

		const kbd = doc.createElement( 'kbd' );
		kbd.textContent = key;
		cell.append( kbd );

	}

}

function mergeRows( rows ) {

	const merged = [];
	const indexByKey = new Map();
	for ( const row of rows ) {

		const sig = row.keys.join( '+' );
		const existing = indexByKey.get( sig );
		if ( existing !== undefined ) {

			const prev = merged[ existing ];
			if ( ! prev.label.includes( row.label ) ) {

				prev.label = prev.label + ' / ' + row.label[ 0 ].toLowerCase() + row.label.slice( 1 );

			}

		} else {

			indexByKey.set( sig, merged.length );
			merged.push( { keys: row.keys, label: row.label } );

		}

	}

	return merged;

}

export function createHelp( { onVolume, onQuality, getVolume, getQuality, onOpen, doc = document } = {} ) {

	const view = doc.defaultView || window;
	const listeners = new AbortController();

	if ( ! doc.getElementById( 'asteria-help-styles' ) ) {

		const style = doc.createElement( 'style' );
		style.id = 'asteria-help-styles';
		style.textContent = STYLES;
		doc.head.append( style );

	}

	const dialog = doc.createElement( 'dialog' );
	dialog.id = 'asteria-help';
	dialog.setAttribute( 'aria-labelledby', 'asteria-help-title' );
	dialog.setAttribute( 'closedby', 'any' );

	const head = doc.createElement( 'div' );
	head.className = 'ah-head';
	const title = doc.createElement( 'h2' );
	title.id = 'asteria-help-title';
	title.textContent = 'Controls and settings';
	const closeButton = doc.createElement( 'button' );
	closeButton.type = 'button';
	closeButton.className = 'ah-close';
	closeButton.setAttribute( 'aria-label', 'Close controls and settings' );
	closeButton.title = 'Close (Esc)';
	closeButton.textContent = '×';
	head.append( title, closeButton );

	const body = doc.createElement( 'div' );
	body.className = 'ah-body';

	// Settings panel: master volume (0 to 100%) and graphics quality (Auto, Sharper, Faster).
	const settings = doc.createElement( 'div' );
	settings.className = 'ah-settings';

	const volumeField = doc.createElement( 'div' );
	volumeField.className = 'ah-field';
	const volumeRow = doc.createElement( 'label' );
	volumeRow.className = 'ah-label-row';
	volumeRow.htmlFor = 'asteria-help-volume';
	const volumeCaption = doc.createElement( 'span' );
	volumeCaption.textContent = 'Volume';
	const volumeOutput = doc.createElement( 'output' );
	volumeOutput.className = 'ah-volume-value';
	volumeOutput.htmlFor = 'asteria-help-volume';
	volumeRow.append( volumeCaption, volumeOutput );

	const volumeSlider = doc.createElement( 'input' );
	volumeSlider.id = 'asteria-help-volume';
	volumeSlider.type = 'range';
	volumeSlider.min = '0';
	volumeSlider.max = '100';
	volumeSlider.step = '1';
	volumeSlider.setAttribute( 'aria-label', 'Master volume' );
	const volumeHint = doc.createElement( 'p' );
	volumeHint.className = 'ah-note';
	volumeHint.textContent = 'Sets the master level for music and flight audio.';
	volumeField.append( volumeRow, volumeSlider, volumeHint );

	const qualityField = doc.createElement( 'fieldset' );
	qualityField.className = 'ah-field';
	const qualityLegend = doc.createElement( 'legend' );
	qualityLegend.textContent = 'Quality';
	const qualityGroup = doc.createElement( 'div' );
	qualityGroup.className = 'ah-quality-group';
	const qualityNote = doc.createElement( 'p' );
	qualityNote.id = 'asteria-help-quality-note';
	qualityNote.className = 'ah-note';

	const qualityRadios = new Map();
	for ( const option of QUALITY_OPTIONS ) {

		const label = doc.createElement( 'label' );
		label.className = 'ah-quality-option';
		const radio = doc.createElement( 'input' );
		radio.type = 'radio';
		radio.name = 'asteria-quality';
		radio.value = option.value;
		radio.setAttribute( 'aria-describedby', qualityNote.id );
		radio.addEventListener( 'change', () => {

			if ( ! radio.checked ) return;
			updateQualityNote( option.value );
			onQuality?.( option.value );

		}, { signal: listeners.signal } );
		const text = doc.createElement( 'span' );
		text.textContent = option.label;
		label.append( radio, text );
		qualityGroup.append( label );
		qualityRadios.set( option.value, radio );

	}

	qualityField.append( qualityLegend, qualityGroup, qualityNote );
	settings.append( volumeField, qualityField );

	// Input device selector tabs (Keyboard, Gamepad, Touch).
	const tabs = doc.createElement( 'div' );
	tabs.className = 'ah-tabs';
	tabs.setAttribute( 'role', 'tablist' );
	tabs.setAttribute( 'aria-label', 'Input device controls' );
	const tabDefs = [
		[ 'keyboard', 'Keyboard and mouse' ],
		[ 'gamepad', 'Gamepad' ],
		[ 'touch', 'Touch pads' ]
	];
	let activeTab = 'keyboard';
	const tabButtons = new Map();

	const grid = doc.createElement( 'div' );
	grid.className = 'ah-grid';
	grid.setAttribute( 'role', 'tabpanel' );

	const footerNote = doc.createElement( 'p' );
	footerNote.className = 'ah-footer-note';

	for ( const [ key, label ] of tabDefs ) {

		const button = doc.createElement( 'button' );
		button.type = 'button';
		button.className = 'ah-tab';
		button.setAttribute( 'role', 'tab' );
		button.setAttribute( 'aria-selected', String( key === activeTab ) );
		button.textContent = label;
		button.addEventListener( 'click', () => {

			activeTab = key;
			renderControls();

		}, { signal: listeners.signal } );
		tabs.append( button );
		tabButtons.set( key, button );

	}

	body.append( settings, tabs, grid, footerNote );
	dialog.append( head, body );
	doc.body.append( dialog );

	function updateVolumeDisplay( percent ) {

		const rounded = Math.round( Math.max( 0, Math.min( 100, percent ) ) );
		volumeSlider.value = String( rounded );
		volumeOutput.textContent = rounded + '%';
		volumeSlider.setAttribute( 'aria-valuetext', rounded + '%' );

	}

	function updateQualityNote( value ) {

		const match = QUALITY_OPTIONS.find( item => item.value === value ) || QUALITY_OPTIONS[ 0 ];
		qualityNote.textContent = match.note;

	}

	function syncSettings() {

		const vol = typeof getVolume === 'function' ? getVolume() : 1;
		updateVolumeDisplay( ( Number.isFinite( vol ) ? vol : 1 ) * 100 );
		const currentQuality = typeof getQuality === 'function' ? getQuality() : 'auto';
		const resolved = qualityRadios.has( currentQuality ) ? currentQuality : 'auto';
		for ( const [ value, radio ] of qualityRadios ) radio.checked = value === resolved;
		updateQualityNote( resolved );

	}

	function buildKeyboardSection( sectionId, pageShortcuts ) {

		const rows = [];
		const pilotRows = PILOT_BINDINGS.keyboard[ sectionId ] || [];
		for ( const entry of pilotRows ) rows.push( { keys: entry.keys, label: entry.label } );

		if ( sectionId === 'galaxy' ) {

			rows.push( { keys: [ 'Drag' ], label: 'Orbit the view' } );
			rows.push( { keys: [ 'Scroll' ], label: 'Zoom in or out' } );
			rows.push( { keys: [ 'Click' ], label: 'Inspect a star, planet or galaxy' } );

		}

		for ( const item of SHORTCUT_GROUPS[ sectionId ] || [] ) {

			const keys = pageShortcuts.get( item.id );
			if ( ! keys ) continue;
			rows.push( { keys, label: item.label } );

		}

		return mergeRows( rows );

	}

	function renderControls() {

		for ( const [ key, button ] of tabButtons ) {

			button.setAttribute( 'aria-selected', String( key === activeTab ) );

		}

		grid.replaceChildren();
		const pageShortcuts = readPageShortcuts( doc );

		for ( const [ sectionId, heading ] of SECTION_TITLES ) {

			const rows = activeTab === 'keyboard'
				? buildKeyboardSection( sectionId, pageShortcuts )
				: ( PILOT_BINDINGS[ activeTab ]?.[ sectionId ] || [] );
			if ( rows.length === 0 ) continue;

			const card = doc.createElement( 'section' );
			card.className = 'ah-section';
			const h3 = doc.createElement( 'h3' );
			h3.textContent = heading;
			const table = doc.createElement( 'table' );
			const tbody = doc.createElement( 'tbody' );

			for ( const row of rows ) {

				const tr = doc.createElement( 'tr' );
				const th = doc.createElement( 'th' );
				th.scope = 'row';
				th.textContent = row.label;
				const td = doc.createElement( 'td' );
				appendKeys( td, row.keys, doc );
				tr.append( th, td );
				tbody.append( tr );

			}

			table.append( tbody );
			card.append( h3, table );
			grid.append( card );

		}

		if ( activeTab === 'gamepad' ) {

			footerNote.textContent = 'Newly connected or refocused controllers wait until sticks and triggers rest at neutral before arming.';

		} else if ( activeTab === 'touch' ) {

			footerNote.textContent = 'Each pad tracks its own finger so both thumbs work together. Drag the open view to look around.';

		} else {

			footerNote.textContent = 'Press ? to toggle this panel, or Esc to close it.';

		}

	}

	volumeSlider.addEventListener( 'input', () => {

		const percent = volumeSlider.valueAsNumber;
		updateVolumeDisplay( percent );
		onVolume?.( percent / 100 );

	}, { signal: listeners.signal } );

	closeButton.addEventListener( 'click', () => close(), { signal: listeners.signal } );

	dialog.addEventListener( 'keydown', event => {

		event.stopPropagation();
		if ( event.key === '?' && ! event.repeat &&
			! event.ctrlKey && ! event.metaKey && ! event.altKey ) {

			event.preventDefault();
			close();

		}

	}, { signal: listeners.signal } );

	dialog.addEventListener( 'click', event => {

		if ( event.target !== dialog ) return;
		const box = dialog.getBoundingClientRect();
		if ( event.clientX < box.left || event.clientX > box.right ||
			event.clientY < box.top || event.clientY > box.bottom ) {

			close();

		}

	}, { signal: listeners.signal } );

	function isWriting( target ) {

		return Boolean( target?.isContentEditable || target?.closest?.( 'input,textarea,select,[role="textbox"]' ) );

	}

	view.addEventListener( 'keydown', event => {

		if ( event.key !== '?' || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ) return;
		if ( isWriting( event.target ) ) return;
		if ( doc.body?.classList?.contains( 'intro' ) ) return;
		const launchScreen = doc.getElementById?.( 'begin' );
		if ( launchScreen && ! launchScreen.hidden ) return;

		if ( dialog.open ) {

			event.preventDefault();
			event.stopImmediatePropagation();
			close();
			return;

		}

		if ( doc.querySelector?.( 'dialog[open]' ) ) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		open();

	}, { capture: true, signal: listeners.signal } );

	function open() {

		if ( dialog.open ) return;
		if ( doc.pointerLockElement ) doc.exitPointerLock?.();
		onOpen?.();
		const detected = doc.documentElement?.dataset?.input;
		activeTab = tabButtons.has( detected ) ? detected : 'keyboard';
		syncSettings();
		renderControls();
		dialog.showModal();
		dialog.scrollTop = 0;

	}

	function close() {

		if ( dialog.open ) dialog.close();

	}

	function toggle() {

		if ( dialog.open ) close();
		else open();

	}

	function dispose() {

		close();
		listeners.abort();
		dialog.remove();

	}

	return { open, close, toggle, sync: syncSettings, refresh: renderControls, dialog, dispose };

}
