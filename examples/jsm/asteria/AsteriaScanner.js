import { elementOf, percent, richest } from './AsteriaElements.js';

// The scanner keeps catalogue addresses, never scene objects or GPU resources.
export function createPlanetScanner( open, read, navigate ) {

	const dialog = document.getElementById( 'planet-scanner' );
	const get = id => dialog.querySelector( '#' + id );
	const type = get( 'scan-type' ), rings = get( 'scan-rings' ), moons = get( 'scan-moons' );
	const local = get( 'scan-local' ), search = get( 'scan-search' ), element = get( 'scan-element' );
	element.add( new Option( 'Any element', '' ) );
	for ( const symbol of [ 'Al', 'Ca', 'C', 'Cr', 'Cu', 'Au', 'H', 'Fe', 'Mg', 'Ni', 'N', 'O', 'P', 'Pt', 'K', 'Si', 'Ag', 'Na', 'S', 'Ti', 'U' ] ) element.add( new Option( 'Rich in ' + elementOf[ symbol ].name.toLowerCase(), symbol ) );
	const list = get( 'scan-results' ), more = get( 'scan-more' );
	const next = get( 'scan-next' );
	const chunk = 256;
	let results = [], matches = [], shown = 0, page = 0;

	function draw() {

		const limit = Math.min( shown + 16, matches.length );
		for ( ; shown < limit; shown ++ ) {

			const result = matches[ shown ];
			const { planet, host, range, kind } = result;
			const row = document.createElement( 'button' );
			row.type = 'button';
			row.className = 'scan-target';
			row.dataset.surface = planet.surface;
			row.style.setProperty( '--tint', planet.color );
			row.innerHTML = '<i aria-hidden="true"></i><span><b></b><small></small></span><span><b></b><small></small></span><span aria-hidden="true">↗</span>';
			row.classList.toggle( 'ringed', planet.rings );
			const [ title, distance ] = row.querySelectorAll( 'b' );
			const [ details, where ] = row.querySelectorAll( 'small' );
			title.textContent = planet.name;
			const n = planet.moons.length;
			details.textContent = kind + ( planet.rings ? ' · Rings' : '' ) + ( n ? ' · ' + n + ( n === 1 ? ' moon' : ' moons' ) : '' );
			const [ first, second ] = element.value ? [ { symbol: element.value, share: planet.makeup[ element.value ] ?? 0 } ] : richest( planet.makeup, 2 );
			details.textContent += ' · ' + [ first, second ].filter( Boolean ).map( e => elementOf[ e.symbol ].name + ' ' + percent( e.share ) ).join( ', ' );
			distance.textContent = range;
			where.textContent = result.local ? host.name : host.type;
			row.title = 'Visit ' + planet.name + ' · ' + planet.radius.toFixed( 2 ) + ' Earth radii · ' + planet.gravity.toFixed( 2 ) + ' g · ' + planet.temperature + ' K';
			row.onclick = () => {

				dialog.close();
				navigate( result );

			};

			list.append( row );

		}

		more.hidden = shown >= matches.length;

	}

	function filter() {

		const query = search.value.trim().toLowerCase();
		matches = results.filter( ( { planet, kind, host, local: here } ) =>
			( ! local.checked || here ) && ( ! type.value || type.value === kind ) &&
			( ! rings.checked || planet.rings ) && ( ! moons.checked || planet.moons.length ) &&
			( ! query || ( planet.name + ' ' + host.type + ' ' + kind ).toLowerCase().includes( query ) ) );
		// Richest planets first. Otherwise keep them in order of distance.
		if ( element.value ) matches.sort( ( a, b ) => ( b.planet.makeup[ element.value ] ?? 0 ) - ( a.planet.makeup[ element.value ] ?? 0 ) );
		shown = 0;
		list.replaceChildren();
		list.parentElement.scrollTop = 0;
		get( 'scan-total' ).textContent = matches.length.toLocaleString() + ( matches.length === 1 ? ' match' : ' matches' );
		get( 'scan-empty' ).hidden = matches.length > 0;
		next.disabled = local.checked;
		draw();

	}

	function scan() {

		const data = read( page * chunk, chunk );
		results = data.worlds;
		get( 'scan-host' ).textContent = data.name + ' · ' + data.systems + ' systems';
		local.disabled = ! results.some( item => item.local );
		if ( local.disabled ) local.checked = false;
		next.hidden = data.last;
		const previous = type.value;
		type.replaceChildren( new Option( 'All planet types', '' ) );
		const kinds = new Set( results.map( item => item.kind ) );
		if ( previous ) kinds.add( previous );
		for ( const name of Array.from( kinds ).sort() ) type.add( new Option( name ) );
		type.value = previous;
		filter();

	}

	for ( const input of [ type, element, search, moons, rings, local ] ) input.oninput = filter;
	more.onclick = draw;
	next.onclick = () => {

		page ++;
		scan();

	};

	get( 'scan-clear' ).onclick = () => {

		search.value = type.value = element.value = '';
		local.checked = rings.checked = moons.checked = false;
		filter();

	};

	get( 'scan-close' ).onclick = () => dialog.close();
	dialog.onkeydown = event => event.stopPropagation();
	dialog.onclick = event => {

		if ( event.target === dialog ) dialog.close();

	};

	open.onclick = () => {

		if ( document.pointerLockElement ) document.exitPointerLock();
		page = 0;
		scan();
		dialog.showModal();

	};

	dialog.onclose = () => {

		results = matches = [];
		list.replaceChildren();

	};

}
