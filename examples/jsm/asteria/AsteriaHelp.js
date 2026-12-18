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
		{ id: 'touchdown', label: 'Land on the surface' },
		{ id: 'flight-camera', label: 'Switch cockpit or chase camera' },
		{ id: 'flight-look', label: 'Toggle free look' },
		{ id: 'flight-rear', label: 'Look back in space' },
		{ id: 'nozzles', label: 'Cycle engine tilt' },
		{ id: 'flight-chart', label: 'Open navigation chart' },
		{ id: 'flight-vision', label: 'Toggle near-infrared vision' },
		{ id: 'planet-scan', label: 'Open planet scanner' },
		{ id: 'flight-low-orbit', label: 'Enter or release low orbit' },
		{ id: 'orbit', label: 'Return to orbit or exit flight' },
		{ id: 'hud-toggle', label: 'Show or hide HUD' },
		{ id: 'sound-toggle', label: 'Mute or enable sound' },
		{ id: 'flight-help-button', label: 'Open controls and settings' }
	],
	walk: [
		{ id: 'disembark', label: 'Exit ship when landed' },
		{ id: 'board', label: 'Board ship on foot' },
		{ id: 'shrink', label: 'Shrink into the ground when landed' }
	],
	dive: [
		{ id: 'submerge', label: 'Dive underwater or surface' }
	],
	micro: [
		{ id: 'shrink', label: 'Shrink into the ground' },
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
	[ 'walk', 'Walking' ],
	[ 'dive', 'Diving' ],
	[ 'micro', 'Micro zoom' ],
	[ 'galaxy', 'Galaxy view' ]
];

const STYLES = `
	#asteria-help {
		width: min(740px, 94vw);
		max-height: 88dvh;
		margin: auto;
		padding: 0;
		border: 1px solid #a7ceef4d;
		border-radius: 20px;
		background: linear-gradient(145deg, #0e1d32f2, #060d1af5);
		color: #edf5ff;
		font: 14px/1.45 system-ui, sans-serif;
		font-variant-numeric: tabular-nums;
		box-shadow: 0 22px 80px #000b;
		backdrop-filter: blur(18px);
		overflow: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		color-scheme: dark;
	}
	#asteria-help::backdrop {
		background: #0104109e;
		backdrop-filter: blur(6px);
	}
	#asteria-help :focus-visible {
		outline: 2px solid #b8f5e8;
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
		padding: 14px 18px 12px 22px;
		background: #0d1c30f2;
		border-bottom: 1px solid #a7ceef2e;
		backdrop-filter: blur(12px);
	}
	#asteria-help h2 {
		margin: 0;
		font: 500 19px/1.25 system-ui, sans-serif;
		letter-spacing: .01em;
		color: #f4f8ff;
	}
	#asteria-help .ah-close {
		flex: none;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid #a7ceef38;
		border-radius: 50%;
		background: #0b1628b8;
		color: #b8f5e8;
		font: 22px/1 system-ui, sans-serif;
		cursor: pointer;
		touch-action: manipulation;
	}
	#asteria-help .ah-close:hover {
		background: #173046;
		border-color: #9fffed;
	}
	#asteria-help .ah-body {
		padding: 16px 22px 22px;
		display: grid;
		gap: 18px;
	}
	#asteria-help .ah-settings {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
		gap: 14px 20px;
		padding: 14px 16px;
		border: 1px solid #a7ceef2e;
		border-radius: 16px;
		background: #09142699;
	}
	#asteria-help .ah-field {
		display: flex;
		flex-direction: column;
		gap: 6px;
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
		font-size: 13px;
		color: #dce9fa;
	}
	#asteria-help .ah-field legend {
		padding: 0;
		margin-bottom: 6px;
		font-size: 13px;
		color: #dce9fa;
	}
	#asteria-help .ah-volume-value {
		font: 500 12px ui-monospace, monospace;
		color: #b8f5e8;
	}
	#asteria-help input[type=range] {
		display: block;
		width: 100%;
		height: 44px;
		margin: 0;
		accent-color: #b8f5e8;
		cursor: pointer;
	}
	#asteria-help .ah-quality-group {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
		padding: 3px;
		border: 1px solid #a7ceef36;
		border-radius: 14px;
		background: #060f1ec2;
	}
	#asteria-help .ah-quality-option {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		border-radius: 10px;
		font: 500 13px system-ui, sans-serif;
		color: #cfe0f5;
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
		background: #b8f5e8;
		color: #05171a;
	}
	#asteria-help .ah-quality-option:has(input:focus-visible) {
		outline: 2px solid #b8f5e8;
		outline-offset: 2px;
	}
	#asteria-help .ah-quality-option:hover:not(:has(input:checked)) {
		background: #93aecc26;
	}
	#asteria-help .ah-note {
		margin: 2px 0 0;
		font-size: 12px;
		line-height: 1.4;
		color: #a6bcd6;
	}
	#asteria-help .ah-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	#asteria-help .ah-tab {
		min-height: 44px;
		min-width: 44px;
		padding: 0 16px;
		border: 1px solid #a7ceef38;
		border-radius: 22px;
		background: #091426b8;
		color: #d6e4f7;
		font: 500 13px system-ui, sans-serif;
		cursor: pointer;
		touch-action: manipulation;
	}
	#asteria-help .ah-tab:hover {
		background: #14263dd4;
		border-color: #9fffed;
	}
	#asteria-help .ah-tab[aria-selected=true] {
		background: #b8f5e8;
		border-color: #b8f5e8;
		color: #05171a;
	}
	#asteria-help .ah-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: 14px 22px;
	}
	#asteria-help .ah-section {
		padding: 12px 14px;
		border: 1px solid #a7ceef26;
		border-radius: 14px;
		background: #08122490;
	}
	#asteria-help h3 {
		margin: 0 0 8px;
		font: 600 11px/1.3 ui-monospace, monospace;
		letter-spacing: .09em;
		text-transform: uppercase;
		color: #9de7dc;
	}
	#asteria-help table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}
	#asteria-help th, #asteria-help td {
		padding: 6px 0;
		border-top: 1px solid #c3e2f51c;
		vertical-align: middle;
	}
	#asteria-help tr:first-child :is(th, td) {
		border-top: 0;
	}
	#asteria-help th {
		text-align: left;
		font-weight: 400;
		color: #dce9fa;
		padding-right: 10px;
	}
	#asteria-help td {
		text-align: right;
		white-space: nowrap;
	}
	#asteria-help kbd {
		display: inline-block;
		padding: 2px 7px;
		margin-left: 4px;
		border: 1px solid #a7ceef44;
		border-radius: 6px;
		background: #0c1b33d6;
		color: #b8f5e8;
		font: 500 11px/1.35 ui-monospace, monospace;
	}
	#asteria-help kbd:first-child {
		margin-left: 0;
	}
	#asteria-help .ah-footer-note {
		margin: 0;
		font-size: 12px;
		color: #9cb4cf;
	}
	@media (max-width: 600px) {
		#asteria-help .ah-head { padding: 12px 14px 10px 16px }
		#asteria-help .ah-body { padding: 12px 14px 18px }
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
		if ( ( event.key === '?' || ( event.code === 'Slash' && event.shiftKey ) ) && ! event.repeat &&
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

		const question = event.key === '?' || ( event.code === 'Slash' && event.shiftKey );
		if ( ! question || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ) return;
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

	return { open, close, toggle, refresh: renderControls, dialog, dispose };

}
