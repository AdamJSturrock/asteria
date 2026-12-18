// What a planet is made of, shown on the periodic table.
import { elementOf, elements, percent, richest } from './AsteriaElements.js';
import { emitters } from './AsteriaSmallBodies.js';

// Column and row of each element in the usual 18-column layout. The two long
// series sit in their own rows below.
function cellOf( number ) {

	if ( number >= 57 && number <= 71 ) return [ number - 54, 9 ];
	if ( number >= 89 && number <= 103 ) return [ number - 86, 10 ];
	const noble = [ 0, 2, 10, 18, 36, 54, 86, 118 ];
	const row = noble.findIndex( n => number <= n ), before = noble[ row - 1 ], at = number - before;
	if ( row === 1 ) return [ number === 1 ? 1 : 18, 1 ];
	if ( at <= 2 ) return [ at, row ];
	return [ 18 - ( noble[ row ] - number ), row ];

}

const styles = `
	#assay { width:min(820px,96vw); max-height:92dvh; box-sizing:border-box; padding:18px 22px 20px; overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; border:1px solid #85b3cb52; border-radius:20px; color:#e5f2ff; background:linear-gradient(150deg,#0f2134,#060d1a 54%); font:14px/1.45 system-ui; letter-spacing:normal; text-transform:none }
	#assay::backdrop { background:#01041096; backdrop-filter:blur(6px) }
	#assay .top { display:flex; align-items:start; gap:12px }
	#assay .top div { margin-right:auto; text-align:left }
	#assay h2 { margin:0; font:550 21px/1.25 system-ui; letter-spacing:-.4px }
	#assay h3 { margin:18px 0 7px; font:550 14px/1.3 system-ui }
	#assay p { margin:3px 0 0; color:#adc5de; font-size:13px }
	#assay .top button { width:44px; height:44px; flex:none; font-size:22px; color:#b8f5e8 }
	#assay dl { display:grid; grid-template-columns:repeat(auto-fit,minmax(104px,1fr)); gap:10px 16px; margin:14px 0 0 }
	#assay :is(dt,dd) { text-align:left; letter-spacing:normal; text-transform:none }
	#assay dt { color:#adc5de; font-size:12px }
	#assay dd { margin:1px 0 0; font-size:17px; font-variant-numeric:tabular-nums }
	#assay .bar { display:flex; height:12px; gap:2px; border-radius:6px; overflow:hidden }
	#assay .bar i { min-width:2px }
	#assay ul { display:flex; flex-wrap:wrap; gap:4px 16px; margin:8px 0 0; padding:0; list-style:none; font-size:13px; font-variant-numeric:tabular-nums }
	#assay li::before { content:""; display:inline-block; width:9px; height:9px; margin-right:6px; border-radius:3px; background:var(--c) }
	#assay .columns { display:grid; grid-template-columns:repeat(auto-fit,minmax(270px,1fr)); gap:0 28px }
	#assay .table { overflow-x:auto; scrollbar-width:thin; padding:2px }
	#assay .grid { display:grid; grid-template-columns:repeat(18,minmax(32px,1fr)); gap:3px; min-width:610px }
	#assay .grid button { aspect-ratio:1; min-width:0; padding:0; border:1px solid #9cc6e026; border-radius:5px; font:550 13px/1 system-ui; color:#dcecf8; background:color-mix(in srgb,#3fd6bd calc(var(--v)*100%),#0c1a2a) }
	#assay .grid button.none { color:#7f97ad; background:none }
	#assay .grid button.strong { color:#04201c }
	#assay .grid button:is(:hover,:focus-visible) { outline:2px solid #b8f5e8; outline-offset:0 }
	#assay .grid button[aria-pressed=true] { outline:2px solid #ffd58a; outline-offset:0 }
	#assay output { display:block; min-height:42px; margin-top:10px; font-size:13px; color:#cfe1f2 }
	#assay output b { color:#fff; font-weight:550 }
	#assay .kinds { margin:10px 0 0; display:grid; gap:6px }
	#assay .kinds div { display:grid; grid-template-columns:14px 1fr; gap:2px 9px; align-items:baseline; font-size:13px; color:#adc5de }
	#assay .kinds i { width:12px; height:12px; border-radius:50%; background:var(--c); align-self:center }
	#assay .kinds b { color:#e5f2ff; font-weight:550 }
	@media(max-width:600px) { #assay { padding:12px 14px } }
`;

const colours = {
	core: '#d98a5b', rock: '#9c8f86', water: '#4fa8e0', gas: '#e8d7a6',
	'N₂': '#5d8fd6', 'O₂': '#7fd6e8', 'CO₂': '#c9a06a', 'CH₄': '#46c2a4', 'H₂': '#e8d7a6', 'He': '#f3b98d', 'H₂O': '#4fa8e0', 'NH₃': '#b7a3e6', 'Ar': '#8f86c9', 'SO₂': '#e2cf57', 'Na': '#ffb54d', 'SiO': '#a89f98',
	'CO': '#8fb0ff', 'CH₃OH': '#c7a6e0', 'H₂S': '#d8c45a', 'C₂H₆': '#7fd69a', 'HCN': '#9a86e6', 'C₂H₂': '#5fd67a'
};
const layerNames = { core: 'Metal core', rock: 'Rock', water: 'Water and ice', gas: 'Hydrogen and helium' };

function bar( parts ) {

	const shown = parts.filter( part => part.share > 0.00005 );
	return '<div class="bar">' + shown.map( p => `<i style="flex:${ Math.max( p.share, 0.004 ) };background:${ p.colour }"></i>` ).join( '' ) + '</div><ul>' +
		shown.map( p => `<li style="--c:${ p.colour }">${ p.name } ${ percent( p.share ) }</li>` ).join( '' ) + '</ul>';

}

function pressureOf( air ) {

	if ( air.pressure === null ) return 'No solid ground';
	if ( air.trace || air.pressure < 1e-9 ) return 'Almost none';
	const p = air.pressure;
	return p >= 10 ? p.toFixed( 0 ) + ' bar' : p >= 0.1 ? p.toFixed( 2 ) + ' bar' : p >= 1e-4 ? ( p * 1000 ).toPrecision( 2 ) + ' mbar' : ( p * 1e5 ).toPrecision( 2 ) + ' Pa';

}

/** Open the composition of current() from any of the buttons. */
export function createAssay( buttons, current ) {

	const style = document.createElement( 'style' );
	style.textContent = styles;
	const dialog = document.createElement( 'dialog' );
	dialog.id = 'assay';
	dialog.setAttribute( 'aria-labelledby', 'assay-title' );
	document.head.append( style );
	document.body.append( dialog );

	function detail( planet, element ) {

		const share = planet.makeup[ element.symbol ] ?? 0;
		const facts = [ 'Atomic number ' + element.number, 'weight ' + element.weight ];
		if ( element.density ) facts.push( ( element.density < 0.01 ? Number( ( element.density * 1000 ).toPrecision( 4 ) ) + ' g/L' : element.density + ' g/cm³' ) );
		if ( element.melting ) facts.push( 'melts at ' + Math.round( element.melting ).toLocaleString() + ' K' );
		if ( element.boiling ) facts.push( 'boils at ' + Math.round( element.boiling ).toLocaleString() + ' K' );
		const on = planet.families || planet.ices ? ' in ' : ' on ';
		return `<b>${ element.name }</b> · ${ share > 0 ? percent( share ) + ' of ' + planet.name : element.abundance ? 'Only traces' + on + planet.name : 'Not found in nature here' }<br>${ facts.join( ' · ' ) }`;

	}

	function open() {

		const planet = current();
		if ( ! planet?.makeup ) return;
		if ( planet.ices || planet.families ) return openBody( planet );
		if ( document.pointerLockElement ) document.exitPointerLock();
		const { air, layers, makeup, gravity } = planet;
		const solid = air.pressure !== null;
		const top = richest( makeup, 1 )[ 0 ];
		const facts = [
			[ 'Gravity', gravity.toFixed( 2 ) + ' g' ], [ 'Mass', planet.mass.toPrecision( 3 ) + ' Earths' ], [ 'Width', Math.round( planet.radius * 12742 ).toLocaleString() + ' km' ],
			[ 'Density', planet.density.toFixed( 2 ) + ' g/cm³' ], [ 'Escape speed', ( air.escape / 1000 ).toFixed( 1 ) + ' km/s' ]
		];
		if ( solid ) facts.push( [ 'Your jump', ( 16 / ( 2 * Math.min( 60, Math.max( 1, gravity * 9.81 ) ) ) ).toFixed( 1 ) + ' m' ], [ 'Air pressure', pressureOf( air ) ], [ 'Air', air.breathable ? 'Breathable' : 'Suit needed' ] );
		dialog.innerHTML = `
			<div class="top"><div><h2 id="assay-title"></h2><p></p></div><button aria-label="Close">×</button></div>
			<dl>${ facts.map( ( [ name, value ] ) => `<div><dt>${ name }</dt><dd>${ value }</dd></div>` ).join( '' ) }</dl>
			<div class="columns">
				<section><h3>Inside</h3>${ bar( Object.entries( layers ).map( ( [ key, share ] ) => ( { name: layerNames[ key ], share, colour: colours[ key ] } ) ) ) }</section>
				<section><h3>${ air.trace ? 'Stray atoms above the ground' : 'Atmosphere' }</h3>${ bar( air.mix.slice( 0, 6 ).map( ( { name, share } ) => ( { name, share, colour: colours[ name ] } ) ) ) }</section>
			</div>
			<h3>Elements by mass</h3>
			<div class="table"><div class="grid"></div></div>
			<output></output>`;
		dialog.querySelector( 'h2' ).textContent = planet.name;
		dialog.querySelector( 'p' ).textContent = planet.kind + ' · about ' + Math.round( planet.temperature ) + ' K · mostly ' + elementOf[ top.symbol ].name.toLowerCase();
		dialog.querySelector( '.top button' ).onclick = () => dialog.close();
		fillTable( planet );
		dialog.showModal();
		dialog.scrollTop = 0;

	}

	function fillTable( planet ) {

		const { makeup } = planet;
		const top = richest( makeup, 1 )[ 0 ];
		const grid = dialog.querySelector( '.grid' ), output = dialog.querySelector( 'output' );
		let chosen = null;
		const show = ( element, button ) => {

			chosen?.setAttribute( 'aria-pressed', 'false' );
			chosen = button;
			button.setAttribute( 'aria-pressed', 'true' );
			output.innerHTML = detail( planet, element );

		};

		for ( const element of elements ) {

			const share = makeup[ element.symbol ] ?? 0;
			const button = document.createElement( 'button' );
			const [ column, row ] = cellOf( element.number );
			// Shares span nine powers of ten, so shade by the logarithm.
			const value = share > 0 ? Math.max( 0.06, Math.min( 1, 1 + Math.log10( share ) / 9 ) ) : 0;
			button.type = 'button';
			button.textContent = element.symbol;
			button.style.cssText = `grid-area:${ row }/${ column };--v:${ ( value * value ).toFixed( 3 ) }`;
			button.className = value === 0 ? 'none' : value > 0.82 ? 'strong' : '';
			button.setAttribute( 'aria-label', element.name + ( share > 0 ? ', ' + percent( share ) : '' ) );
			button.onclick = button.onfocus = () => show( element, button );
			button.onpointerenter = event => event.pointerType === 'mouse' && show( element, button );
			grid.append( button );
			if ( element.symbol === top.symbol ) show( element, button );

		}

	}

	const AU = n => ( n >= 100 ? Math.round( n ).toLocaleString( 'en' ) : n.toPrecision( 3 ) ) + ' AU';
	const swatch = rgb => '#' + rgb.map( c => Math.round( 255 * Math.min( 1, Math.max( 0, c ) ) ** ( 1 / 2.2 ) ).toString( 16 ).padStart( 2, '0' ) ).join( '' );
	const massOf = earths => earths < 0.05 ? ( earths / 0.0123 ).toPrecision( 2 ) + ' Moons' : earths.toPrecision( 2 ) + ' Earths';
	const kinds = rows => '<div class="kinds">' + rows.map( ( [ colour, name, text ] ) => `<div><i style="--c:${ colour }"></i><span><b>${ name }</b> · ${ text }</span></div>` ).join( '' ) + '</div>';

	/** Show what an asteroid belt or comet is made of. state: a comet's state today. */
	function openBody( body, state = body.now ?? null ) {

		if ( document.pointerLockElement ) document.exitPointerLock();
		const comet = !! body.ices;
		const top = richest( body.makeup, 1 )[ 0 ];
		let facts, sections, about;
		if ( comet ) {

			const { glow } = body;
			const years = body.period / 365.256;
			const now = state?.r ?? null;
			const activity = state ? state.glow < 0.015 ? 'Dormant' : state.glow < 0.6 ? 'Stirring' : state.glow < 2.5 ? 'Active' : 'Blazing' : '—';
			facts = [
				[ 'Nucleus', ( body.radius * 2 ).toPrecision( 2 ) + ' km across' ], [ 'Closest to star', AU( body.q ) ], [ 'Farthest', AU( body.Q ) ],
				[ 'Orbit', years >= 2 ? Math.round( years ).toLocaleString( 'en' ) + ' years' : Math.round( body.period ) + ' days' ],
				[ 'Distance now', now === null ? '—' : AU( now ) ], [ 'Now', activity ], [ 'Dust to ice', body.dustToIce.toFixed( 1 ) + ' : 1' ]
			];
			const glowRows = [
				[ swatch( glow.coma ), 'Head', emitters[ glow.comaLight ].hue + ' from ' + emitters[ glow.comaLight ].name ],
				[ swatch( glow.ion ), 'Ion tail', emitters[ glow.ionLight ].hue + ' from ' + emitters[ glow.ionLight ].name + ', blown straight back by the stellar wind' ],
				[ swatch( glow.dust ), 'Dust tail', 'Starlight on grains of rock and tar, curving back along the orbit' ]
			];
			if ( glow.sodium > 0.4 ) glowRows.push( [ swatch( emitters.Na.rgb ), 'Sodium tail', 'Yellow from sodium atoms, close to the star only' ] );
			sections = `<section><h3>Ices</h3>${ bar( body.ices.slice( 0, 6 ).map( ( { name, share } ) => ( { name, share, colour: colours[ name ] ?? '#9fb3c8' } ) ) ) }</section>
				<section><h3>What glows</h3>${ kinds( glowRows ) }</section>`;
			about = body.kind + ' comet · froze at about ' + body.formed + ' K · mostly ' + elementOf[ top.symbol ].name.toLowerCase();

		} else {

			facts = [
				[ 'From the star', AU( body.inner ).replace( ' AU', '' ) + '–' + AU( body.outer ) ], [ 'Temperature', body.temperature[ 1 ] + '–' + body.temperature[ 0 ] + ' K' ],
				[ 'Bodies over 1 km', body.bodies >= 1e6 ? ( body.bodies / 1e6 ).toPrecision( 2 ) + ' million' : Math.round( body.bodies ).toLocaleString( 'en' ) ],
				[ 'All together', massOf( body.mass ) ], [ 'Largest', body.largest ]
			];
			if ( body.gaps.length ) facts.push( [ 'Gaps', body.gaps.map( gap => gap.a.toPrecision( 3 ) ).join( ', ' ) + ' AU' ] );
			const rows = body.families.map( family => [ family.surface.swatch, family.name + ' ' + percent( family.share ),
				family.about + ( family.rich.length ? ', rich in ' + family.rich.map( s => elementOf[ s ].name.toLowerCase() ).join( ', ' ) : '' ) + ' · reflects ' + Math.round( family.surface.albedo * 100 ) + '% of light' ] );
			sections = `<section><h3>Kinds of ${ body.kind === 'ice' ? 'body' : 'rock' }</h3>${ bar( body.families.map( f => ( { name: f.name, share: f.share, colour: f.surface.swatch } ) ) ) }${ kinds( rows ) }</section>
				<section><h3>Inside</h3>${ bar( Object.entries( body.layers ).map( ( [ key, share ] ) => ( { name: layerNames[ key ], share, colour: colours[ key ] } ) ) ) }</section>`;
			about = ( body.kind === 'trojan' ? 'Trojan asteroids sharing ' + body.giant + '’s orbit' : body.kind === 'ice' ? 'Belt of ice worlds' : body.shattered ? 'The rubble of a broken protoplanet' : 'Asteroid belt' ) +
				( body.giant && body.kind !== 'trojan' ? ' shaped by ' + body.giant : '' ) + ' · mostly ' + elementOf[ top.symbol ].name.toLowerCase();

		}

		dialog.innerHTML = `
			<div class="top"><div><h2 id="assay-title"></h2><p></p></div><button aria-label="Close">×</button></div>
			<dl>${ facts.map( ( [ name, value ] ) => `<div><dt>${ name }</dt><dd>${ value }</dd></div>` ).join( '' ) }</dl>
			<div class="columns">${ sections }</div>
			<h3>Elements by mass</h3>
			<div class="table"><div class="grid"></div></div>
			<output></output>`;
		dialog.querySelector( 'h2' ).textContent = body.name;
		dialog.querySelector( 'p' ).textContent = about;
		dialog.querySelector( '.top button' ).onclick = () => dialog.close();
		fillTable( body );
		dialog.showModal();
		dialog.scrollTop = 0;

	}

	for ( const button of buttons ) button.addEventListener( 'click', open );
	dialog.onkeydown = event => event.stopPropagation();
	dialog.onclick = event => {

		if ( event.target === dialog ) dialog.close();

	};

	return { open, openBody };

}
