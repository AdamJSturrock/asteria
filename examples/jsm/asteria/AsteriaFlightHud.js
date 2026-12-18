// Flight HUD instruments: top-left compass minimap, right-edge altitude tape,
// bottom-left telemetry and thrust bar, bottom-centre key hints and screen-space
// outpost waypoint. Pure maths helpers are exported so Node tests can verify them
// without a browser or WebGPU.

const TAU = Math.PI * 2;
const LIGHT_YEAR = 9.46073e15;
const AU_METRES = 1.495978707e11;
const STYLE_ID = 'asteria-flight-hud-style';
const REPLACED_IDS = [ 'flight-status', 'flight-world', 'flight-radius', 'flight-map', 'instruments', 'pilot-hint' ];

// Overscan lets the cached relief scroll smoothly under the ship until the next
// sliced rebake completes, avoiding visible seams or frame spikes.
const MAP_TEX_SIZE = 128;
const MAP_OVERSCAN = 1.35;
const MAP_REBAKE_SHARE = 0.22;
const MAP_SLICE_ROWS = 8;
const TRAIL_MAX_AGE = 12;
const THRUST_SEGMENTS = 18;
const TAPE_STEP_PX = 28;
const MAP_RADII = [ 600, 1500, 3000, 6000, 12000, 25000, 50000, 100000, 180000 ];

function clamp( value, min, max ) {

	return Math.max( min, Math.min( max, value ) );

}

function smoothstep( x, edge0, edge1 ) {

	if ( edge1 <= edge0 ) return x >= edge1 ? 1 : 0;
	const t = clamp( ( x - edge0 ) / ( edge1 - edge0 ), 0, 1 );
	return t * t * ( 3 - 2 * t );

}

function trimDecimal( value, digits ) {

	return value.toFixed( digits ).replace( /\.0+$/, '' ).replace( /(\.\d*[1-9])0+$/, '$1' );

}

// --- Pure exported helpers ---

export function tapeStep( height ) {

	const h = Math.abs( Number( height ) || 0 );
	if ( h < 1000 ) return 100;
	return 2 * Math.pow( 10, Math.floor( Math.log10( h ) ) - 1 );

}

export function formatAltitude( metres ) {

	const m = Math.max( 0, Number( metres ) || 0 );
	if ( m >= 1e9 * LIGHT_YEAR ) return ( m / ( 1e9 * LIGHT_YEAR ) ).toFixed( 2 ) + ' Gly';
	if ( m >= 1e6 * LIGHT_YEAR ) return ( m / ( 1e6 * LIGHT_YEAR ) ).toFixed( 2 ) + ' Mly';
	if ( m >= LIGHT_YEAR ) return ( m / LIGHT_YEAR ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' ly';
	if ( m > 1e11 ) return ( m / AU_METRES ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' AU';
	if ( m >= 100000 ) return Math.round( m / 1000 ).toLocaleString( 'en' ) + ' km';
	if ( m >= 1000 ) return ( m / 1000 ).toLocaleString( 'en', { maximumFractionDigits: 1 } ) + ' km';
	return Math.round( m ) + ' m';

}

export function formatTapeValue( metres, step = tapeStep( metres ) ) {

	const m = Math.max( 0, Number( metres ) || 0 );
	if ( m >= 1e9 * LIGHT_YEAR ) return trimDecimal( m / ( 1e9 * LIGHT_YEAR ), 2 ) + ' Gly';
	if ( m >= 1e6 * LIGHT_YEAR ) return trimDecimal( m / ( 1e6 * LIGHT_YEAR ), 2 ) + ' Mly';
	if ( m >= LIGHT_YEAR ) return ( m / LIGHT_YEAR ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' ly';
	if ( m > 1e11 ) return ( m / AU_METRES ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' AU';
	if ( m >= 1000 ) {

		if ( step < 1000 ) return trimDecimal( m / 1000, 1 ) + ' km';
		return Math.round( m / 1000 ).toLocaleString( 'en' ) + ' km';

	}

	return Math.round( m ) + ' m';

}

export function altitudeTapeTicks( height, count = 7 ) {

	const value = Math.max( 0, Number( height ) || 0 );
	const step = tapeStep( value );
	const half = count * 0.5;
	const minIndex = Math.max( 0, Math.ceil( value / step - half ) );
	const maxIndex = Math.floor( value / step + half );
	const ticks = [];

	for ( let index = minIndex; index <= maxIndex; index ++ ) {

		const tickValue = index * step;
		ticks.push( {
			value: tickValue,
			offset: ( tickValue - value ) / step,
			major: index % 2 === 0,
			label: formatTapeValue( tickValue, step )
		} );

	}

	return { step, ticks };

}

export function formatSpeed( metresPerSecond, inSpace = false ) {

	const v = Math.max( 0, Number( metresPerSecond ) || 0 );
	if ( inSpace ) {

		if ( v >= 1e9 * LIGHT_YEAR ) return ( v / ( 1e9 * LIGHT_YEAR ) ).toFixed( 2 ) + ' Gly/s';
		if ( v >= 1e6 * LIGHT_YEAR ) return ( v / ( 1e6 * LIGHT_YEAR ) ).toFixed( 2 ) + ' Mly/s';
		if ( v >= LIGHT_YEAR ) return ( v / LIGHT_YEAR ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' ly/s';
		if ( v > 1e11 ) return ( v / AU_METRES ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' AU/s';
		const kms = v / 1000;
		if ( kms === 0 ) return '0 km/s';
		if ( kms < 10 ) return kms.toFixed( 2 ) + ' km/s';
		if ( kms < 100 ) return kms.toFixed( 1 ) + ' km/s';
		return Math.round( kms ).toLocaleString( 'en' ) + ' km/s';

	}

	if ( v >= 1000 ) return ( v / 1000 ).toLocaleString( 'en', { maximumFractionDigits: 1 } ) + ' km/s';
	if ( v > 0 && v < 10 ) return v.toFixed( 1 ) + ' m/s';
	return Math.round( v ) + ' m/s';

}

export function thrustShare( speed, topSpeed ) {

	if ( ! Number.isFinite( topSpeed ) || topSpeed <= 0 ) return 0;
	return clamp( ( Number( speed ) || 0 ) / topSpeed, 0, 1 );

}

// Planet local solar time from observer longitude and subsolar longitude (both
// radians, positive east). Prograde spin > 0 brings sunrise in the east (06:00).
export function formatLocalTime( observerLon, sunLon, spin = 1 ) {

	if ( ! Number.isFinite( observerLon ) || ! Number.isFinite( sunLon ) ) return '';
	const sign = spin < 0 ? - 1 : 1;
	const hourAngle = sign * ( observerLon - sunLon );
	const hours = 12 + hourAngle * ( 12 / Math.PI );
	const totalMinutes = ( ( Math.round( hours * 60 ) % 1440 ) + 1440 ) % 1440;
	const hh = String( Math.floor( totalMinutes / 60 ) ).padStart( 2, '0' );
	const mm = String( totalMinutes % 60 ).padStart( 2, '0' );
	return hh + ':' + mm + ' local';

}

export function formatStatusLine( { altitude = 0, depth = 0, overWater = false, solid = true, localTime = '', space = false, status = '', detail = '' } = {} ) {

	if ( space ) {

		return [ status, detail ].filter( Boolean ).join( ' · ' );

	}

	const heightText = depth > 0 ? formatAltitude( depth ) + ' depth' :
		overWater ? formatAltitude( altitude ) + ' above water' :
			solid === false ? formatAltitude( altitude ) + ' above clouds' :
				formatAltitude( altitude ) + ' above ground';
	return localTime ? heightText + ' · ' + localTime : heightText;

}

export function formatScaleKm( metres ) {

	const km = Math.max( 0, Number( metres ) || 0 ) / 1000;
	return km < 10 ? km.toFixed( 1 ) + ' km' : Math.round( km ).toLocaleString( 'en' ) + ' km';

}

export function compassHeading( bearingRadians ) {

	const deg = ( ( Math.round( ( Number( bearingRadians ) || 0 ) * 180 / Math.PI ) % 360 ) + 360 ) % 360;
	return String( deg ).padStart( 3, '0' ) + '°';

}

export function worldToNorthUp( dx, dz, northYaw ) {

	const c = Math.cos( northYaw );
	const s = Math.sin( northYaw );
	return {
		east: dx * c + dz * s,
		north: dx * s - dz * c
	};

}

export function mapRadiusForAltitude( altitude, mode = 'flight', planetRadius = 6371000, currentRadius = 0 ) {

	const cap = Math.max( 600, ( planetRadius || 6371000 ) * 0.14 );
	if ( mode === 'walk' ) return Math.min( 600, cap );
	const desired = clamp( 1400 + Math.max( 0, Number( altitude ) || 0 ) * 3.6, 1500, cap );
	if ( currentRadius > 0 && currentRadius !== 600 && desired >= currentRadius * 0.68 && desired <= currentRadius * 1.45 ) {

		return currentRadius;

	}

	let best = MAP_RADII[ 1 ];
	let bestDiff = Infinity;
	for ( const candidate of MAP_RADII ) {

		if ( candidate < 1500 || candidate > cap ) continue;
		const diff = Math.abs( Math.log( candidate / desired ) );
		if ( diff < bestDiff ) {

			bestDiff = diff;
			best = candidate;

		}

	}

	return Math.min( best, cap );

}

// Project a 3D world point through a column-major 4x4 view-projection matrix.
// Preserves lateral direction continuously when the point passes behind the camera.
export function projectPoint( viewProj, point, width, height ) {

	const x = point.x, y = point.y, z = point.z;
	const cx = viewProj[ 0 ] * x + viewProj[ 4 ] * y + viewProj[ 8 ] * z + viewProj[ 12 ];
	const cy = viewProj[ 1 ] * x + viewProj[ 5 ] * y + viewProj[ 9 ] * z + viewProj[ 13 ];
	const cw = viewProj[ 3 ] * x + viewProj[ 7 ] * y + viewProj[ 11 ] * z + viewProj[ 15 ];
	const halfW = width * 0.5;
	const halfH = height * 0.5;

	if ( cw <= 1e-6 ) {

		const dirX = cx * halfW;
		const dirY = - cy * halfH;
		return { x: halfW + dirX, y: halfH + dirY, dirX, dirY, behind: true };

	}

	const sx = ( cx / cw * 0.5 + 0.5 ) * width;
	const sy = ( 0.5 - cy / cw * 0.5 ) * height;
	return { x: sx, y: sy, dirX: sx - halfW, dirY: sy - halfH, behind: false };

}

export function clampWaypoint( projected, width, height, margin = 48 ) {

	const cx = width * 0.5;
	const cy = height * 0.5;
	const maxX = Math.max( 1, cx - margin );
	const maxY = Math.max( 1, cy - margin );
	const behind = Boolean( projected.behind );

	if ( ! behind && Math.abs( projected.x - cx ) <= maxX && Math.abs( projected.y - cy ) <= maxY ) {

		return { x: projected.x, y: projected.y, clamped: false, behind: false, angle: 0 };

	}

	const dx = Number.isFinite( projected.dirX ) ? projected.dirX : projected.x - cx;
	const dy = Number.isFinite( projected.dirY ) ? projected.dirY : projected.y - cy;
	const length = Math.hypot( dx, dy );
	// Directly behind the eye points downward at the bottom edge.
	const ux = length > 1e-9 ? dx / length : 0;
	const uy = length > 1e-9 ? dy / length : 1;
	const tx = Math.abs( ux ) > 1e-9 ? maxX / Math.abs( ux ) : Infinity;
	const ty = Math.abs( uy ) > 1e-9 ? maxY / Math.abs( uy ) : Infinity;
	const t = Math.min( tx, ty );

	return {
		x: cx + ux * t,
		y: cy + uy * t,
		clamped: true,
		behind,
		angle: Math.atan2( uy, ux )
	};

}

export function trailAlpha( age, maxAge = TRAIL_MAX_AGE ) {

	if ( ! Number.isFinite( age ) || maxAge <= 0 || age >= maxAge ) return 0;
	if ( age <= 0 ) return 1;
	const t = 1 - age / maxAge;
	return t * Math.sqrt( t );

}

export function updateTrail( points, sample, maxAge = TRAIL_MAX_AGE, minSpacing = 1.5 ) {

	if ( points.length > 0 && sample.t < points[ points.length - 1 ].t ) {

		points.length = 0;

	}

	while ( points.length > 0 && sample.t - points[ 0 ].t > maxAge ) {

		points.shift();

	}

	const last = points[ points.length - 1 ];
	if ( ! last || Math.hypot( sample.x - last.x, sample.z - last.z ) >= minSpacing || sample.t - last.t >= 0.4 ) {

		points.push( { x: sample.x, z: sample.z, t: sample.t } );
		if ( points.length > 240 ) points.shift();

	}

	return points;

}

export function keyHintsForMode( mode, flags = {} ) {

	const hints = [];
	const push = ( keys, label, secondary = false ) => hints.push( { keys, label, secondary } );
	const arrows = [
		{ label: '←', codes: [ 'ArrowLeft' ] },
		{ label: '↑', codes: [ 'ArrowUp' ] },
		{ label: '↓', codes: [ 'ArrowDown' ] },
		{ label: '→', codes: [ 'ArrowRight' ] }
	];

	const allowCamera = flags.canCamera !== false;
	const allowFreeLook = flags.canFreeLook !== false;
	const allowNavChart = flags.canNavChart !== false;

	if ( mode === 'walk' ) {

		push( [ { label: 'W', codes: [ 'KeyW' ] }, { label: 'S', codes: [ 'KeyS' ] } ], 'Move' );
		push( [ { label: 'A', codes: [ 'KeyA' ] }, { label: 'D', codes: [ 'KeyD' ] } ], 'Strafe' );
		push( arrows, 'Look' );
		push( [ { label: 'Space', codes: [ 'Space' ] } ], 'Jump' );
		push( [ { label: 'Shift', codes: [ 'ShiftLeft', 'ShiftRight' ] } ], 'Run' );
		push( [ { label: 'E', codes: [ 'KeyE' ] } ], 'Board', true );
		if ( allowNavChart ) push( [ { label: 'N', codes: [ 'KeyN' ] } ], 'Nav chart', true );

	} else if ( mode === 'landed' ) {

		push( [ { label: 'Space', codes: [ 'Space' ] } ], 'Lift off' );
		push( arrows, 'Look' );
		push( [ { label: 'E', codes: [ 'KeyE' ] } ], 'Walk' );
		if ( flags.canShrink ) push( [ { label: 'Z', codes: [ 'KeyZ' ] } ], 'Shrink' );
		if ( flags.canDive ) push( [ { label: 'B', codes: [ 'KeyB' ] } ], 'Dive', true );
		if ( allowCamera ) push( [ { label: 'V', codes: [ 'KeyV' ] } ], 'Camera', true );
		if ( allowFreeLook ) push( [ { label: 'C', codes: [ 'KeyC' ] } ], 'Free look', true );
		if ( allowNavChart ) push( [ { label: 'N', codes: [ 'KeyN' ] } ], 'Nav chart', true );

	} else if ( mode === 'micro' ) {

		push( [ { label: 'Z', codes: [ 'KeyZ' ] }, { label: 'X', codes: [ 'KeyX' ] } ], 'Shrink / grow' );
		push( [ { label: 'W', codes: [ 'KeyW' ] }, { label: 'S', codes: [ 'KeyS' ] } ], 'Drift' );
		push( [ { label: 'A', codes: [ 'KeyA' ] }, { label: 'D', codes: [ 'KeyD' ] } ], 'Strafe' );
		push( arrows, 'Look', true );
		push( [ { label: 'G', codes: [ 'KeyG' ] } ], 'Full size' );

	} else if ( mode === 'diving' ) {

		push( [ { label: 'W', codes: [ 'KeyW' ] }, { label: 'S', codes: [ 'KeyS' ] } ], 'Thrust' );
		push( [ { label: 'A', codes: [ 'KeyA' ] }, { label: 'D', codes: [ 'KeyD' ] } ], 'Turn' );
		push( arrows, 'Steer' );
		push( [ { label: 'Space', codes: [ 'Space' ] }, { label: 'X', codes: [ 'KeyX' ] } ], 'Climb / descend' );
		push( [ { label: 'Shift', codes: [ 'ShiftLeft', 'ShiftRight' ] } ], 'Boost' );
		if ( allowCamera ) push( [ { label: 'V', codes: [ 'KeyV' ] } ], 'Camera', true );
		if ( allowFreeLook ) push( [ { label: 'C', codes: [ 'KeyC' ] } ], 'Free look', true );
		if ( flags.canDive !== false ) push( [ { label: 'B', codes: [ 'KeyB' ] } ], 'Surface', true );
		if ( allowNavChart ) push( [ { label: 'N', codes: [ 'KeyN' ] } ], 'Nav chart', true );

	} else if ( mode === 'space' ) {

		push( [ { label: 'W', codes: [ 'KeyW' ] }, { label: 'S', codes: [ 'KeyS' ] } ], 'Thrust' );
		push( [ { label: 'A', codes: [ 'KeyA' ] }, { label: 'D', codes: [ 'KeyD' ] } ], 'Turn' );
		push( arrows, 'Steer' );
		push( [ { label: 'Space', codes: [ 'Space' ] }, { label: 'X', codes: [ 'KeyX' ] } ], 'Climb / descend' );
		push( [ { label: 'Shift', codes: [ 'ShiftLeft', 'ShiftRight' ] } ], 'Boost' );
		if ( allowCamera ) push( [ { label: 'V', codes: [ 'KeyV' ] } ], 'Camera', true );
		if ( allowFreeLook ) push( [ { label: 'C', codes: [ 'KeyC' ] } ], 'Free look', true );
		if ( allowNavChart ) push( [ { label: 'N', codes: [ 'KeyN' ] } ], 'Nav chart', true );

	} else if ( mode === 'entry' || mode === 'approach' || mode === 'landing' || mode === 'ascent' ) {

		if ( flags.canCamera ) push( [ { label: 'V', codes: [ 'KeyV' ] } ], 'Camera' );
		if ( flags.canNavChart ) push( [ { label: 'N', codes: [ 'KeyN' ] } ], 'Nav chart' );

	} else {

		// Default: flight near a planet.
		push( [ { label: 'W', codes: [ 'KeyW' ] }, { label: 'S', codes: [ 'KeyS' ] } ], 'Thrust' );
		push( [ { label: 'A', codes: [ 'KeyA' ] }, { label: 'D', codes: [ 'KeyD' ] } ], 'Turn' );
		push( arrows, 'Steer' );
		push( [ { label: 'Space', codes: [ 'Space' ] }, { label: 'X', codes: [ 'KeyX' ] } ], 'Climb / descend' );
		push( [ { label: 'Shift', codes: [ 'ShiftLeft', 'ShiftRight' ] } ], 'Boost' );
		if ( allowCamera ) push( [ { label: 'V', codes: [ 'KeyV' ] } ], 'Camera', true );
		if ( allowFreeLook ) push( [ { label: 'C', codes: [ 'KeyC' ] } ], 'Free look', true );
		if ( flags.canLand ) push( [ { label: 'L', codes: [ 'KeyL' ] } ], 'Land', true );
		if ( flags.canDive ) push( [ { label: 'B', codes: [ 'KeyB' ] } ], 'Dive', true );
		if ( allowNavChart ) push( [ { label: 'N', codes: [ 'KeyN' ] } ], 'Nav chart', true );

	}

	push( [ { label: '?', codes: [ 'Question', 'Slash' ] } ], 'Help' );
	return hints;

}

// --- Stylesheet injected once ---

const HUD_CSS = `
.hud-replaced {
	position: absolute !important;
	width: 1px !important;
	height: 1px !important;
	padding: 0 !important;
	margin: -1px !important;
	overflow: hidden !important;
	clip: rect( 0, 0, 0, 0 ) !important;
	clip-path: inset( 50% ) !important;
	white-space: nowrap !important;
	border: 0 !important;
	pointer-events: none !important;
}

.fhud-root {
	position: fixed;
	inset: 0;
	pointer-events: none;
	user-select: none;
	color: var( --hud-ink, #f1f5fb );
	font-family: var( --hud-font, system-ui, sans-serif );
	font-variant-numeric: tabular-nums;
	z-index: 1;
}
.fhud-root[hidden] { display: none !important; }

/* Top-left compass minimap */
.fhud-map {
	position: absolute;
	top: max( 20px, env( safe-area-inset-top ) );
	left: max( 24px, env( safe-area-inset-left ) );
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 0;
}
.fhud-map[hidden] { display: none; }
.fhud-map-frame {
	position: relative;
	width: 180px;
	height: 180px;
	border-radius: 50%;
	box-shadow: 0 6px 24px rgba( 2, 7, 18, 0.48 ), inset 0 0 0 1px rgba( 210, 232, 250, 0.28 );
	background: rgba( 8, 16, 30, 0.56 );
	backdrop-filter: blur( 10px );
}
.fhud-map-canvas {
	display: block;
	width: 100%;
	height: 100%;
	border-radius: 50%;
}
.fhud-map-caption {
	margin-top: -10px;
	position: relative;
	z-index: 2;
	display: inline-flex;
	align-items: baseline;
	gap: 8px;
	padding: 3px 11px;
	border-radius: 999px;
	border: 1px solid rgba( 186, 218, 244, 0.28 );
	background: rgba( 8, 16, 30, 0.78 );
	backdrop-filter: blur( 12px );
	font-size: 12px;
	line-height: 1.3;
	letter-spacing: 0.01em;
	text-shadow: none;
	box-shadow: 0 3px 12px rgba( 2, 7, 18, 0.45 );
}
.fhud-map-world {
	font-weight: 500;
	color: var( --hud-accent, #b8f5e8 );
	max-width: 120px;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.fhud-map-heading {
	font-family: var( --hud-mono, ui-monospace, monospace );
	font-size: 11px;
	color: var( --hud-ink, #f1f5fb );
}

/* Right-edge altitude tape */
.fhud-alt {
	position: absolute;
	top: 50%;
	right: calc( max( 14px, env( safe-area-inset-right ) ) + 54px );
	transform: translateY( -50% );
	display: flex;
	align-items: center;
	gap: 0;
}
.fhud-alt[hidden] { display: none; }
.fhud-alt-box {
	position: relative;
	padding: 7px 12px 8px;
	min-width: 82px;
	text-align: right;
	border-radius: 10px;
	border: 1px solid rgba( 186, 218, 244, 0.28 );
	background: rgba( 8, 16, 30, 0.62 );
	backdrop-filter: blur( 14px );
	box-shadow: 0 4px 18px rgba( 2, 7, 18, 0.36 );
	text-shadow: none;
}
.fhud-alt-box::after {
	content: '';
	position: absolute;
	right: -7px;
	top: 50%;
	width: 7px;
	height: 1.5px;
	transform: translateY( -50% );
	background: var( --hud-accent, #b8f5e8 );
	box-shadow: 0 0 6px rgba( 184, 245, 232, 0.6 );
}
.fhud-alt-label {
	display: block;
	font-size: 10px;
	font-weight: 500;
	letter-spacing: 0.04em;
	color: var( --hud-muted, #a2b3cc );
	line-height: 1.2;
}
.fhud-alt-value {
	display: block;
	margin-top: 2px;
	font-size: 16px;
	font-weight: 550;
	color: var( --hud-ink, #f1f5fb );
	white-space: nowrap;
	line-height: 1.15;
}
.fhud-alt-tape {
	position: relative;
	width: 68px;
	height: 210px;
	overflow: hidden;
	margin-left: 6px;
	-webkit-mask-image: linear-gradient( to bottom, transparent, #000 22%, #000 78%, transparent );
	mask-image: linear-gradient( to bottom, transparent, #000 22%, #000 78%, transparent );
}
.fhud-alt-rail {
	position: absolute;
	right: 0;
	top: 0;
	bottom: 0;
	width: 1px;
	background: rgba( 205, 228, 248, 0.26 );
}
.fhud-alt-ticks {
	position: absolute;
	inset: 0;
}
.fhud-alt-tick {
	position: absolute;
	right: 0;
	top: 50%;
	display: flex;
	align-items: center;
	justify-content: flex-end;
	gap: 6px;
	white-space: nowrap;
	will-change: transform;
}
.fhud-alt-tick-label {
	font-family: var( --hud-mono, ui-monospace, monospace );
	font-size: 10px;
	color: rgba( 235, 245, 255, 0.82 );
	text-shadow: 0 1px 4px rgba( 2, 6, 14, 0.9 );
	transition: opacity 0.12s ease;
}
.fhud-alt-tick-mark {
	display: block;
	height: 1px;
	width: 8px;
	background: rgba( 212, 232, 250, 0.48 );
}
.fhud-alt-tick.major .fhud-alt-tick-mark {
	width: 14px;
	background: rgba( 238, 248, 255, 0.85 );
}

/* Bottom-left world, status, speed and thrust block */
.fhud-status-block {
	position: absolute;
	left: max( 24px, env( safe-area-inset-left ) );
	bottom: max( 20px, env( safe-area-inset-bottom ) );
	width: 236px;
	max-width: calc( 100vw - 48px );
	transition: bottom 0.2s ease;
}
.fhud-status-block.touch-lifted {
	bottom: calc( max( 20px, env( safe-area-inset-bottom ) ) + 220px );
}
.fhud-heat {
	margin-bottom: 10px;
	padding: 5px 10px 6px;
	border-radius: 8px;
	border: 1px solid rgba( 255, 190, 120, 0.34 );
	background: rgba( 24, 12, 10, 0.56 );
	backdrop-filter: blur( 10px );
	text-shadow: none;
}
.fhud-heat[hidden] { display: none; }
.fhud-heat-label {
	display: block;
	font-size: 11px;
	color: #ffd39c;
	margin-bottom: 4px;
}
.fhud-heat-track {
	display: block;
	height: 3px;
	border-radius: 3px;
	background: rgba( 255, 200, 150, 0.16 );
	overflow: hidden;
}
.fhud-heat-fill {
	display: block;
	width: 100%;
	height: 100%;
	transform-origin: 0 50%;
	background: linear-gradient( 90deg, #ffe694, #ff7521, #ff3229 );
	box-shadow: 0 0 8px rgba( 255, 121, 47, 0.7 );
}
.fhud-world-name {
	font-size: 28px;
	font-weight: 560;
	letter-spacing: 0.01em;
	line-height: 1.1;
	color: var( --hud-ink, #f1f5fb );
	text-shadow: 0 2px 12px rgba( 2, 6, 14, 0.78 );
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.fhud-subline {
	margin-top: 4px;
	font-size: 12px;
	font-weight: 400;
	line-height: 1.35;
	color: rgba( 226, 238, 252, 0.88 );
	text-shadow: 0 1px 6px rgba( 2, 6, 14, 0.85 );
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}
.fhud-speed-row {
	margin-top: 12px;
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 10px;
}
.fhud-speed-value {
	font-size: 23px;
	font-weight: 550;
	line-height: 1.1;
	color: var( --hud-ink, #f1f5fb );
	text-shadow: 0 2px 10px rgba( 2, 6, 14, 0.78 );
	white-space: nowrap;
}
.fhud-thrust-label {
	font-size: 11px;
	font-weight: 500;
	color: #9ec8f2;
	text-shadow: 0 1px 5px rgba( 2, 6, 14, 0.85 );
	white-space: nowrap;
}
.fhud-thrust-label.boost {
	color: var( --hud-accent, #b8f5e8 );
}
.fhud-thrust-bar {
	margin-top: 6px;
	display: grid;
	grid-template-columns: repeat( ${THRUST_SEGMENTS}, 1fr );
	gap: 2.5px;
	height: 5px;
}
.fhud-thrust-bar[hidden] { display: none; }
.fhud-thrust-seg {
	border-radius: 2px;
	background: rgba( 186, 214, 240, 0.2 );
	transition: background-color 0.08s ease;
}
.fhud-thrust-seg.lit {
	background: #84baf0;
	box-shadow: 0 0 6px rgba( 132, 186, 240, 0.35 );
}
.fhud-thrust-bar.boost .fhud-thrust-seg.lit {
	background: var( --hud-accent, #b8f5e8 );
	box-shadow: 0 0 8px rgba( 184, 245, 232, 0.55 );
}

/* Bottom-centre key hints, bounded between bottom-left telemetry and bottom-right controls */
.fhud-hints {
	position: absolute;
	left: 274px;
	right: calc( min( 460px, 42vw ) + 30px );
	bottom: max( 20px, env( safe-area-inset-bottom ) );
	margin-inline: auto;
	width: fit-content;
	max-width: min( 680px, calc( 100vw - 274px - min( 460px, 42vw ) - 30px ) );
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: center;
	gap: 5px 11px;
	padding: 6px 12px;
	border-radius: 12px;
	border: 1px solid rgba( 186, 218, 244, 0.16 );
	background: rgba( 8, 16, 30, 0.44 );
	backdrop-filter: blur( 12px );
	text-shadow: none;
}
.fhud-hints[hidden] { display: none !important; }
.fhud-hint-group {
	display: inline-flex;
	align-items: center;
	gap: 3px;
	white-space: nowrap;
}
.fhud-kbd {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	min-width: 20px;
	height: 20px;
	padding: 0 5px;
	border-radius: 5px;
	border: 1px solid rgba( 206, 228, 248, 0.34 );
	background: rgba( 12, 22, 38, 0.72 );
	color: var( --hud-ink, #f1f5fb );
	font-family: var( --hud-mono, ui-monospace, monospace );
	font-size: 10px;
	font-weight: 500;
	line-height: 1;
	transition: background-color 0.08s ease, border-color 0.08s ease, color 0.08s ease;
}
.fhud-kbd.active {
	background: var( --hud-accent, #b8f5e8 );
	border-color: var( --hud-accent, #b8f5e8 );
	color: #05171a;
	box-shadow: 0 0 10px rgba( 184, 245, 232, 0.55 );
}
.fhud-hint-label {
	margin-left: 3px;
	font-size: 11px;
	color: rgba( 224, 236, 250, 0.86 );
}

/* Outpost waypoint marker */
.fhud-waypoint {
	position: absolute;
	top: 0;
	left: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 4px;
	will-change: transform;
}
.fhud-waypoint[hidden] { display: none; }
.fhud-waypoint-icon {
	width: 20px;
	height: 20px;
	display: grid;
	place-items: center;
	filter: drop-shadow( 0 1px 4px rgba( 2, 6, 14, 0.9 ) );
}
.fhud-waypoint-icon svg {
	width: 18px;
	height: 18px;
	display: block;
}
.fhud-waypoint-tag {
	padding: 2px 7px;
	border-radius: 999px;
	border: 1px solid rgba( 255, 208, 139, 0.36 );
	background: rgba( 8, 16, 30, 0.68 );
	backdrop-filter: blur( 8px );
	font-size: 11px;
	line-height: 1.25;
	color: #ffe3b8;
	white-space: nowrap;
	text-shadow: none;
}

/* Touch layout contract: hide key hints and lift bottom-left 220 px above touch pads */
:root[data-input="touch"] .fhud-hints {
	display: none !important;
}
:root[data-input="touch"] .fhud-status-block {
	bottom: calc( max( 20px, env( safe-area-inset-bottom ) ) + 220px );
}
@media ( pointer: coarse ) {
	:root:not( [data-input="keyboard"] ):not( [data-input="gamepad"] ) .fhud-hints {
		display: none !important;
	}
	:root:not( [data-input="keyboard"] ):not( [data-input="gamepad"] ) .fhud-status-block {
		bottom: calc( max( 20px, env( safe-area-inset-bottom ) ) + 220px );
	}
}

/* Responsive compactness so screen zones never overlap */
@media ( max-width: 1320px ) {
	.fhud-hints {
		gap: 4px 8px;
		padding: 5px 9px;
	}
	.fhud-hint-group.secondary {
		display: none;
	}
}
@media ( max-width: 940px ) {
	.fhud-hints {
		display: none;
	}
}
@media ( max-width: 720px ), ( max-height: 560px ) {
	.fhud-map {
		top: max( 12px, env( safe-area-inset-top ) );
		left: max( 14px, env( safe-area-inset-left ) );
	}
	.fhud-map-frame {
		width: 132px;
		height: 132px;
	}
	.fhud-alt {
		right: calc( max( 6px, env( safe-area-inset-right ) ) + 44px );
	}
	.fhud-alt-tape {
		height: 164px;
		width: 56px;
	}
	.fhud-alt-box {
		min-width: 68px;
		padding: 5px 9px 6px;
	}
	.fhud-alt-value {
		font-size: 14px;
	}
	.fhud-status-block {
		left: max( 14px, env( safe-area-inset-left ) );
		bottom: max( 14px, env( safe-area-inset-bottom ) );
		width: 210px;
	}
	.fhud-world-name {
		font-size: 22px;
	}
	.fhud-speed-value {
		font-size: 19px;
	}
}

@media ( prefers-reduced-motion: reduce ) {
	.fhud-root, .fhud-root * {
		transition: none !important;
		animation: none !important;
	}
}
`;

// --- Minimap relief colour helper ---

function shadeTerrainPixel( pixels, offset, elevation, slope, wet, surface, rgb, contourStep ) {

	if ( wet && elevation < 0 ) {

		const depth = - elevation;
		const shallow = 1 / ( 1 + depth / 180 );
		const foam = depth < 3.5 ? ( 1 - depth / 3.5 ) * 0.28 : 0;
		const shade = 0.92 + 0.14 * slope;
		pixels[ offset ] = clamp( Math.round( ( 24 + 54 * shallow + 90 * foam ) * shade ), 0, 255 );
		pixels[ offset + 1 ] = clamp( Math.round( ( 56 + 78 * shallow + 92 * foam ) * shade ), 0, 255 );
		pixels[ offset + 2 ] = clamp( Math.round( ( 84 + 78 * shallow + 72 * foam ) * shade ), 0, 255 );
		pixels[ offset + 3 ] = 255;
		return;

	}

	let r = rgb[ 0 ], g = rgb[ 1 ], b = rgb[ 2 ];
	// Lift muted orbital albedos toward a calm, bright cartographic surface so
	// relief and dark markers stay legible across every planet type.
	if ( surface === 'earth' || surface === 'ocean' ) {

		const beach = elevation < 5 ? 1 - elevation / 5 : 0;
		const peak = smoothstep( elevation, 550, 2200 );
		r = r * 0.62 + 88 + beach * 36 + peak * 76;
		g = g * 0.62 + 94 + beach * 30 + peak * 74;
		b = b * 0.62 + 82 + beach * 12 + peak * 82;

	} else if ( surface === 'ice' ) {

		r = r * 0.45 + 112;
		g = g * 0.45 + 126;
		b = b * 0.45 + 140;

	} else if ( surface === 'lava' ) {

		const ember = smoothstep( - elevation, - 20, 120 );
		r = r * 0.55 + 62 + ember * 90;
		g = g * 0.55 + 46 + ember * 24;
		b = b * 0.55 + 44;

	} else {

		const highland = smoothstep( elevation, 200, 2400 );
		r = r * 0.6 + 74 + highland * 36;
		g = g * 0.6 + 70 + highland * 34;
		b = b * 0.6 + 66 + highland * 34;

	}

	let light = 0.88 + 0.28 * slope;
	if ( contourStep > 0 ) {

		const mod = ( ( elevation % contourStep ) + contourStep ) % contourStep;
		if ( mod < Math.max( 3, contourStep * 0.045 ) ) light *= 0.9;

	}

	pixels[ offset ] = clamp( Math.round( r * light ), 0, 255 );
	pixels[ offset + 1 ] = clamp( Math.round( g * light ), 0, 255 );
	pixels[ offset + 2 ] = clamp( Math.round( b * light ), 0, 255 );
	pixels[ offset + 3 ] = 255;

}

function contourStepForRadius( mapRadius ) {

	if ( mapRadius <= 4000 ) return 100;
	if ( mapRadius <= 15000 ) return 250;
	return 500;

}

// --- HUD factory ---

export function createFlightHud( { root, pilot } ) {

	const doc = root.ownerDocument;
	const view = doc.defaultView;
	const listeners = new AbortController();

	if ( ! doc.getElementById( STYLE_ID ) ) {

		const style = doc.createElement( 'style' );
		style.id = STYLE_ID;
		style.textContent = HUD_CSS;
		doc.head.appendChild( style );

	}

	// Keep the original elements in the DOM with live text for e2e tests and
	// screen readers, hiding only the ones these instruments visually replace.
	const replaced = [];
	for ( const id of REPLACED_IDS ) {

		const node = doc.getElementById( id );
		if ( node ) {

			node.classList.add( 'hud-replaced' );
			replaced.push( node );

		}

	}

	// Local fallback key tracker so keycaps still light when pilot.held is absent
	// or when mode action shortcuts (V, C, L, B, Z, N, G, ?) are pressed.
	const localHeld = new Set();
	const writing = element => element?.isContentEditable || element?.closest?.( 'input,textarea,select,[role="textbox"],[role="slider"]' );

	view.addEventListener( 'keydown', event => {

		if ( event.ctrlKey || event.altKey || event.metaKey || writing( event.target ) || doc.querySelector( 'dialog[open]' ) ) return;
		if ( event.key === '?' ) localHeld.add( 'Question' );
		else if ( event.code && event.code !== 'Slash' ) localHeld.add( event.code );

	}, { capture: true, signal: listeners.signal } );

	view.addEventListener( 'keyup', event => {

		if ( event.key === '?' || event.code === 'Slash' ) localHeld.delete( 'Question' );
		if ( event.code ) localHeld.delete( event.code );

	}, { capture: true, signal: listeners.signal } );

	const clearHeld = () => localHeld.clear();
	view.addEventListener( 'blur', clearHeld, { signal: listeners.signal } );
	doc.addEventListener( 'visibilitychange', clearHeld, { signal: listeners.signal } );

	// Build DOM container inside root (#flight-hud).
	const container = doc.createElement( 'div' );
	container.className = 'fhud-root';
	container.hidden = true;

	// 1. Top-left compass minimap.
	const mapSection = doc.createElement( 'section' );
	mapSection.className = 'fhud-map';
	mapSection.setAttribute( 'aria-label', 'Compass minimap' );
	const mapFrame = doc.createElement( 'div' );
	mapFrame.className = 'fhud-map-frame';
	const mapCanvas = doc.createElement( 'canvas' );
	mapCanvas.className = 'fhud-map-canvas';
	mapCanvas.setAttribute( 'aria-hidden', 'true' );
	mapFrame.appendChild( mapCanvas );
	const mapCaption = doc.createElement( 'div' );
	mapCaption.className = 'fhud-map-caption';
	const mapWorldEl = doc.createElement( 'span' );
	mapWorldEl.className = 'fhud-map-world';
	const mapHeadingEl = doc.createElement( 'span' );
	mapHeadingEl.className = 'fhud-map-heading';
	mapCaption.append( mapWorldEl, mapHeadingEl );
	mapSection.append( mapFrame, mapCaption );

	// 2. Right-edge altitude tape.
	const altSection = doc.createElement( 'section' );
	altSection.className = 'fhud-alt';
	altSection.setAttribute( 'aria-label', 'Altitude tape' );
	const altBox = doc.createElement( 'div' );
	altBox.className = 'fhud-alt-box';
	const altLabelEl = doc.createElement( 'span' );
	altLabelEl.className = 'fhud-alt-label';
	altLabelEl.textContent = 'Altitude';
	const altValueEl = doc.createElement( 'span' );
	altValueEl.className = 'fhud-alt-value';
	altBox.append( altLabelEl, altValueEl );
	const altTape = doc.createElement( 'div' );
	altTape.className = 'fhud-alt-tape';
	altTape.setAttribute( 'aria-hidden', 'true' );
	const altRail = doc.createElement( 'div' );
	altRail.className = 'fhud-alt-rail';
	const altTicksEl = doc.createElement( 'div' );
	altTicksEl.className = 'fhud-alt-ticks';
	altTape.append( altRail, altTicksEl );
	altSection.append( altBox, altTape );

	// Pre-allocate tick nodes so scrolling never creates DOM nodes per frame.
	const tickPool = [];
	for ( let i = 0; i < 11; i ++ ) {

		const row = doc.createElement( 'div' );
		row.className = 'fhud-alt-tick';
		const label = doc.createElement( 'span' );
		label.className = 'fhud-alt-tick-label';
		const mark = doc.createElement( 'span' );
		mark.className = 'fhud-alt-tick-mark';
		row.append( label, mark );
		altTicksEl.appendChild( row );
		tickPool.push( { row, label, mark } );

	}

	// 3. Bottom-left world, status line, speed and thrust bar.
	const statusSection = doc.createElement( 'section' );
	statusSection.className = 'fhud-status-block';
	statusSection.setAttribute( 'aria-label', 'Flight telemetry' );

	const heatBox = doc.createElement( 'div' );
	heatBox.className = 'fhud-heat';
	heatBox.hidden = true;
	const heatLabel = doc.createElement( 'span' );
	heatLabel.className = 'fhud-heat-label';
	heatLabel.textContent = 'Atmospheric heating';
	const heatTrack = doc.createElement( 'span' );
	heatTrack.className = 'fhud-heat-track';
	const heatFill = doc.createElement( 'span' );
	heatFill.className = 'fhud-heat-fill';
	heatTrack.appendChild( heatFill );
	heatBox.append( heatLabel, heatTrack );

	const worldNameEl = doc.createElement( 'div' );
	worldNameEl.className = 'fhud-world-name';
	const sublineEl = doc.createElement( 'div' );
	sublineEl.className = 'fhud-subline';
	const speedRow = doc.createElement( 'div' );
	speedRow.className = 'fhud-speed-row';
	const speedValueEl = doc.createElement( 'span' );
	speedValueEl.className = 'fhud-speed-value';
	const thrustLabelEl = doc.createElement( 'span' );
	thrustLabelEl.className = 'fhud-thrust-label';
	speedRow.append( speedValueEl, thrustLabelEl );

	const thrustBar = doc.createElement( 'div' );
	thrustBar.className = 'fhud-thrust-bar';
	thrustBar.setAttribute( 'aria-hidden', 'true' );
	const thrustSegments = [];
	for ( let i = 0; i < THRUST_SEGMENTS; i ++ ) {

		const seg = doc.createElement( 'span' );
		seg.className = 'fhud-thrust-seg';
		thrustBar.appendChild( seg );
		thrustSegments.push( seg );

	}

	statusSection.append( heatBox, worldNameEl, sublineEl, speedRow, thrustBar );

	// 4. Bottom-centre key hints.
	const hintsSection = doc.createElement( 'section' );
	hintsSection.className = 'fhud-hints';
	hintsSection.setAttribute( 'aria-label', 'Key hints' );

	// 5. Outpost waypoint marker.
	const waypointEl = doc.createElement( 'div' );
	waypointEl.className = 'fhud-waypoint';
	waypointEl.setAttribute( 'aria-label', 'Outpost waypoint' );
	waypointEl.hidden = true;
	const waypointIcon = doc.createElement( 'div' );
	waypointIcon.className = 'fhud-waypoint-icon';
	waypointIcon.setAttribute( 'aria-hidden', 'true' );
	waypointIcon.innerHTML =
		'<svg viewBox="0 0 20 20" fill="none">' +
			'<path class="wp-diamond" d="M10 3 L17 10 L10 17 L3 10 Z" fill="#ffd08b38" stroke="#ffd08b" stroke-width="1.6"/>' +
			'<path class="wp-arrow" d="M4 4 L16 10 L4 16 L7.2 10 Z" fill="#ffd08b" stroke="#061220" stroke-width="1" style="display:none"/>' +
		'</svg>';
	const wpDiamond = waypointIcon.querySelector( '.wp-diamond' );
	const wpArrow = waypointIcon.querySelector( '.wp-arrow' );
	const waypointTag = doc.createElement( 'span' );
	waypointTag.className = 'fhud-waypoint-tag';
	waypointEl.append( waypointIcon, waypointTag );

	container.append( mapSection, altSection, statusSection, hintsSection, waypointEl );
	root.appendChild( container );

	// Minimap canvas contexts and double-buffered sliced relief cache.
	const mapCtx = mapCanvas.getContext( '2d' );
	let frontCanvas = doc.createElement( 'canvas' );
	let backCanvas = doc.createElement( 'canvas' );
	frontCanvas.width = frontCanvas.height = MAP_TEX_SIZE;
	backCanvas.width = backCanvas.height = MAP_TEX_SIZE;
	let frontCtx = frontCanvas.getContext( '2d' );
	let backCtx = backCanvas.getContext( '2d' );
	let backImage = backCtx.createImageData( MAP_TEX_SIZE, MAP_TEX_SIZE );
	let frontAnchor = null;
	let bakeJob = null;
	let currentMapRadius = 0;
	let lastWorldKey = null;
	const trail = [];
	const rgbScratch = [ 128, 128, 128 ];

	// Cached DOM state to skip redundant text/attribute writes.
	let hintSignature = '';
	let keycapNodes = [];
	let lastLitSegments = - 1;
	let lastBoost = false;
	let lastAltLabel = '';
	let lastAltValue = '';
	let lastWorldName = '';
	let lastSubline = '';
	let lastSpeedValue = '';
	let lastThrustLabel = '';
	let lastHeading = '';
	let lastMapWorld = '';
	let lastWaypointTag = '';

	function resetMapState() {

		frontAnchor = null;
		bakeJob = null;
		currentMapRadius = 0;
		trail.length = 0;

	}

	function rebuildHints( mode, flags ) {

		const sig = mode + ':' + Number( !! flags.canLand ) + Number( !! flags.canDive ) +
			Number( !! flags.canShrink ) + Number( !! flags.canCamera ) +
			Number( !! flags.canFreeLook ) + Number( !! flags.canNavChart );
		if ( sig === hintSignature ) return;
		hintSignature = sig;
		hintsSection.replaceChildren();
		keycapNodes = [];

		const groups = keyHintsForMode( mode, flags );
		for ( const group of groups ) {

			const wrap = doc.createElement( 'span' );
			wrap.className = group.secondary ? 'fhud-hint-group secondary' : 'fhud-hint-group';
			for ( const key of group.keys ) {

				const kbd = doc.createElement( 'kbd' );
				kbd.className = 'fhud-kbd';
				kbd.textContent = key.label;
				wrap.appendChild( kbd );
				keycapNodes.push( { el: kbd, codes: key.codes, active: false } );

			}

			const caption = doc.createElement( 'span' );
			caption.className = 'fhud-hint-label';
			caption.textContent = group.label;
			wrap.appendChild( caption );
			hintsSection.appendChild( wrap );

		}

	}

	function updateKeyHighlights() {

		const pilotHeld = pilot?.held?.();
		for ( const entry of keycapNodes ) {

			let isHeld = false;
			for ( const code of entry.codes ) {

				if ( localHeld.has( code ) || pilotHeld?.has?.( code ) ) {

					isHeld = true;
					break;

				}

			}

			if ( isHeld !== entry.active ) {

				entry.active = isHeld;
				entry.el.classList.toggle( 'active', isHeld );

			}

		}

	}

	function updateAltitudeTape( state ) {

		if ( state.hideAltitudeTape ) {

			altSection.hidden = true;
			return;

		}

		altSection.hidden = false;
		const underwater = state.depth > 0;
		const reading = underwater ? state.depth : state.altitude;
		const label = underwater ? 'Depth' : ( state.altitudeLabel || 'Altitude' );
		if ( label !== lastAltLabel ) {

			lastAltLabel = label;
			altLabelEl.textContent = label;

		}

		const formatted = formatAltitude( reading );
		if ( formatted !== lastAltValue ) {

			lastAltValue = formatted;
			altValueEl.textContent = formatted;

		}

		const { ticks } = altitudeTapeTicks( reading, 7 );
		for ( let i = 0; i < tickPool.length; i ++ ) {

			const slot = tickPool[ i ];
			const tick = ticks[ i ];
			if ( ! tick ) {

				slot.row.hidden = true;
				continue;

			}

			slot.row.hidden = false;
			// Underwater depth grows downward so the surface (0 m) stays above.
			const yPx = ( underwater ? tick.offset : - tick.offset ) * TAPE_STEP_PX;
			slot.row.style.transform = 'translateY(calc(-50% + ' + yPx.toFixed( 1 ) + 'px))';
			slot.row.classList.toggle( 'major', tick.major );
			const showLabel = tick.major;
			slot.label.textContent = showLabel ? tick.label : '';
			// Soften labels directly alongside the readout box so numbers stay clear.
			slot.label.style.opacity = showLabel && Math.abs( yPx ) < 16 ? '0.28' : '1';

		}

	}

	function updateBottomLeft( state ) {

		const name = state.worldName || '';
		if ( name !== lastWorldName ) {

			lastWorldName = name;
			worldNameEl.textContent = name;

		}

		const subline = state.subline !== undefined ? state.subline : formatStatusLine( {
			altitude: state.altitude,
			depth: state.depth,
			overWater: state.overWater,
			solid: state.solid,
			localTime: state.localTime,
			space: state.space,
			status: state.status,
			detail: state.detail
		} );
		if ( subline !== lastSubline ) {

			lastSubline = subline;
			sublineEl.textContent = subline;

		}

		const speedText = state.speedText !== undefined ? state.speedText : formatSpeed( state.speed, state.space );
		if ( speedText !== lastSpeedValue ) {

			lastSpeedValue = speedText;
			speedValueEl.textContent = speedText;

		}

		const showBar = state.mode !== 'micro';
		thrustBar.hidden = ! showBar;
		if ( ! showBar ) {

			lastLitSegments = - 1;
			lastBoost = false;
			thrustBar.classList.remove( 'boost' );
			const microLabel = state.speedLabel || 'View';
			if ( microLabel !== lastThrustLabel ) {

				lastThrustLabel = microLabel;
				thrustLabelEl.textContent = microLabel;
				thrustLabelEl.classList.remove( 'boost' );

			}

		} else {

			const share = state.thrustShare !== undefined ? clamp( state.thrustShare, 0, 1 ) : thrustShare( state.speed, state.topSpeed );
			const boosting = Boolean( state.boost );
			const pct = Math.round( share * 100 );
			const label = ( boosting ? 'Boost ' : 'Thrust ' ) + pct + '%';
			if ( label !== lastThrustLabel || boosting !== lastBoost ) {

				lastThrustLabel = label;
				thrustLabelEl.textContent = label;
				thrustLabelEl.classList.toggle( 'boost', boosting );

			}

			const lit = Math.round( share * THRUST_SEGMENTS );
			if ( lit !== lastLitSegments || boosting !== lastBoost ) {

				lastLitSegments = lit;
				lastBoost = boosting;
				thrustBar.classList.toggle( 'boost', boosting );
				for ( let i = 0; i < THRUST_SEGMENTS; i ++ ) {

					thrustSegments[ i ].classList.toggle( 'lit', i < lit );

				}

			}

		}

		const showHeat = ( state.heat || 0 ) >= 0.02;
		heatBox.hidden = ! showHeat;
		if ( showHeat ) {

			heatFill.style.transform = 'scaleX(' + clamp( state.heat, 0, 1 ).toFixed( 3 ) + ')';

		}

	}

	function startReliefBake( state, radius ) {

		const { sampler } = state;
		bakeJob = {
			x: state.x,
			z: state.z,
			northYaw: state.northYaw,
			radius,
			worldKey: state.worldKey,
			revision: sampler.revision ?? 0,
			row: 0,
			prevRow: new Float32Array( MAP_TEX_SIZE )
		};

	}

	function stepReliefBake( sampler ) {

		if ( ! bakeJob || ! sampler ) return;
		const { x: cx, z: cz, northYaw, radius, prevRow } = bakeJob;
		const overscanRadius = radius * MAP_OVERSCAN;
		const cosN = Math.cos( northYaw );
		const sinN = Math.sin( northYaw );
		const pixelMetres = 2 * overscanRadius / MAP_TEX_SIZE;
		const contourStep = contourStepForRadius( radius );
		const pixels = backImage.data;
		const endRow = Math.min( MAP_TEX_SIZE, bakeJob.row + MAP_SLICE_ROWS );
		const base = sampler.baseRgb;

		for ( let j = bakeJob.row; j < endRow; j ++ ) {

			const v = 1 - ( 2 * j + 1 ) / MAP_TEX_SIZE;
			const north = v * overscanRadius;
			let leftH = 0;
			let hasLeft = false;

			for ( let i = 0; i < MAP_TEX_SIZE; i ++ ) {

				const offset = ( j * MAP_TEX_SIZE + i ) * 4;
				const u = ( 2 * i + 1 ) / MAP_TEX_SIZE - 1;
				if ( u * u + v * v > 1.06 ) {

					pixels[ offset ] = 8;
					pixels[ offset + 1 ] = 18;
					pixels[ offset + 2 ] = 32;
					pixels[ offset + 3 ] = 255;
					hasLeft = false;
					continue;

				}

				const east = u * overscanRadius;
				const wx = cx + east * cosN + north * sinN;
				const wz = cz + east * sinN - north * cosN;
				const h = sampler.heightAt( wx, wz );
				const dx = hasLeft ? h - leftH : 0;
				const dy = j > 0 ? h - prevRow[ i ] : 0;
				const slope = clamp( ( - dx * 0.72 - dy * 0.72 ) / Math.max( 4, pixelMetres * 0.58 ), - 1, 1 );
				leftH = h;
				hasLeft = true;
				prevRow[ i ] = h;

				if ( sampler.tintAt ) {

					sampler.tintAt( wx, wz, rgbScratch );

				} else {

					rgbScratch[ 0 ] = base[ 0 ];
					rgbScratch[ 1 ] = base[ 1 ];
					rgbScratch[ 2 ] = base[ 2 ];

				}

				shadeTerrainPixel( pixels, offset, h, slope, sampler.wet, sampler.surface, rgbScratch, contourStep );

			}

		}

		bakeJob.row = endRow;

		// Before the first complete frame is ready, paint completed rows onto the
		// visible buffer so relief sweeps in progressively without waiting.
		if ( ! frontAnchor ) {

			frontCtx.putImageData( backImage, 0, 0, 0, 0, MAP_TEX_SIZE, endRow );

		}

		if ( bakeJob.row >= MAP_TEX_SIZE ) {

			backCtx.putImageData( backImage, 0, 0 );
			const swapCanvas = frontCanvas;
			frontCanvas = backCanvas;
			backCanvas = swapCanvas;
			const swapCtx = frontCtx;
			frontCtx = backCtx;
			backCtx = swapCtx;
			frontAnchor = {
				x: bakeJob.x,
				z: bakeJob.z,
				northYaw: bakeJob.northYaw,
				radius: bakeJob.radius,
				worldKey: bakeJob.worldKey,
				revision: bakeJob.revision
			};
			bakeJob = null;

		}

	}

	function drawTerminator( ctx, r, state, mapRadius ) {

		const sunUp = state.sunUp;
		const sunEast = state.sunEast;
		const sunNorth = state.sunNorth;
		const planetRadius = state.planetRadius || 6371000;
		if ( ! Number.isFinite( sunUp ) || ! Number.isFinite( sunEast ) || ! Number.isFinite( sunNorth ) ) return;

		const horiz = Math.hypot( sunEast, sunNorth );
		const deltaMu = horiz * mapRadius / planetRadius;

		// Smooth night shade from day (mu >= 0.08) through twilight (0) to night (-0.08).
		const nightAlpha = mu => 0.54 * ( 1 - smoothstep( mu, - 0.09, 0.08 ) );

		if ( horiz < 1e-4 || deltaMu < 1e-4 ) {

			const alpha = nightAlpha( sunUp );
			if ( alpha > 0.005 ) {

				ctx.fillStyle = 'rgba( 4, 10, 24, ' + alpha.toFixed( 3 ) + ' )';
				ctx.fillRect( - r, - r, 2 * r, 2 * r );

			}

			return;

		}

		const ux = sunEast / horiz;
		const uy = - sunNorth / horiz;
		const grad = ctx.createLinearGradient( - ux * r, - uy * r, ux * r, uy * r );
		const stops = 6;
		for ( let i = 0; i <= stops; i ++ ) {

			const t = i / stops;
			const mu = sunUp + ( t * 2 - 1 ) * deltaMu;
			const alpha = nightAlpha( mu );
			// Soft warm twilight tint right along the terminator band.
			const q = mu / 0.045;
			const twilight = Math.exp( - q * q ) * 0.14;
			const red = Math.round( 4 + twilight * 210 );
			const green = Math.round( 10 + twilight * 92 );
			const blue = Math.round( 24 + twilight * 36 );
			grad.addColorStop( t, 'rgba(' + red + ',' + green + ',' + blue + ',' + ( alpha + twilight ).toFixed( 3 ) + ')' );

		}

		ctx.fillStyle = grad;
		ctx.fillRect( - r, - r, 2 * r, 2 * r );

		// When the terminator line crosses the visible disc, mark mu = 0 softly.
		const terminatorDist = - ( sunUp / deltaMu ) * r;
		if ( Math.abs( terminatorDist ) <= r ) {

			const px = ux * terminatorDist;
			const py = uy * terminatorDist;
			const tx = - uy * r;
			const ty = ux * r;
			ctx.save();
			ctx.strokeStyle = 'rgba( 255, 206, 138, 0.48 )';
			ctx.lineWidth = 1.25;
			ctx.setLineDash( [ 4, 4 ] );
			ctx.beginPath();
			ctx.moveTo( px - tx, py - ty );
			ctx.lineTo( px + tx, py + ty );
			ctx.stroke();
			ctx.restore();

		}

	}

	function updateMinimap( state ) {

		if ( state.space || ! state.hasGround || state.mode === 'micro' || ! state.sampler ) {

			mapSection.hidden = true;
			return;

		}

		mapSection.hidden = false;

		if ( state.worldKey !== lastWorldKey ) {

			lastWorldKey = state.worldKey;
			resetMapState();

		}

		const desiredRadius = mapRadiusForAltitude( state.altitude, state.mode, state.planetRadius, currentMapRadius );
		currentMapRadius = desiredRadius;

		// Update trail history (12 s rolling window).
		updateTrail( trail, { x: state.x, z: state.z, t: state.time }, TRAIL_MAX_AGE, state.mode === 'walk' ? 0.5 : 2 );

		// Trigger a sliced rebake only after significant travel, scale change, or terrain update.
		const revision = state.sampler.revision ?? 0;
		const needsBake = ! frontAnchor ||
			frontAnchor.worldKey !== state.worldKey ||
			frontAnchor.revision !== revision ||
			frontAnchor.radius !== desiredRadius ||
			Math.hypot( state.x - frontAnchor.x, state.z - frontAnchor.z ) >= desiredRadius * MAP_REBAKE_SHARE ||
			Math.abs( state.northYaw - frontAnchor.northYaw ) > 0.08;

		if ( needsBake && ! bakeJob ) {

			startReliefBake( state, desiredRadius );

		} else if ( bakeJob && ( bakeJob.worldKey !== state.worldKey || bakeJob.radius !== desiredRadius ) ) {

			startReliefBake( state, desiredRadius );

		}

		stepReliefBake( state.sampler );

		// Caption under the compass circle: world name and heading in degrees.
		const headingText = compassHeading( state.bearing );
		if ( headingText !== lastHeading ) {

			lastHeading = headingText;
			mapHeadingEl.textContent = headingText;

		}

		const worldText = state.worldName || '';
		if ( worldText !== lastMapWorld ) {

			lastMapWorld = worldText;
			mapWorldEl.textContent = worldText;

		}

		// Sync canvas resolution with CSS size and DPR.
		const cssSize = mapFrame.clientWidth || 180;
		const dpr = Math.min( view.devicePixelRatio || 1, 2 );
		const targetPixels = Math.round( cssSize * dpr );
		if ( mapCanvas.width !== targetPixels || mapCanvas.height !== targetPixels ) {

			mapCanvas.width = mapCanvas.height = targetPixels;

		}

		const ctx = mapCtx;
		const cx = cssSize * 0.5;
		const cy = cssSize * 0.5;
		const r = cx - 3;
		const mapRadius = frontAnchor ? frontAnchor.radius : desiredRadius;

		ctx.setTransform( dpr, 0, 0, dpr, 0, 0 );
		ctx.clearRect( 0, 0, cssSize, cssSize );

		ctx.save();
		ctx.translate( cx, cy );

		// Clipped map interior.
		ctx.save();
		ctx.beginPath();
		ctx.arc( 0, 0, r, 0, TAU );
		ctx.clip();

		ctx.fillStyle = '#0a1626';
		ctx.fillRect( - r, - r, 2 * r, 2 * r );

		if ( frontAnchor ) {

			const shift = worldToNorthUp( state.x - frontAnchor.x, state.z - frontAnchor.z, state.northYaw );
			const drawRadius = r * MAP_OVERSCAN * ( frontAnchor.radius / mapRadius );
			const offsetX = - ( shift.east / mapRadius ) * r;
			const offsetY = ( shift.north / mapRadius ) * r;
			ctx.save();
			ctx.rotate( state.northYaw - frontAnchor.northYaw );
			ctx.drawImage( frontCanvas, offsetX - drawRadius, offsetY - drawRadius, drawRadius * 2, drawRadius * 2 );
			ctx.restore();

		} else if ( bakeJob && bakeJob.row > 0 ) {

			const shift = worldToNorthUp( state.x - bakeJob.x, state.z - bakeJob.z, state.northYaw );
			const drawRadius = r * MAP_OVERSCAN;
			const offsetX = - ( shift.east / mapRadius ) * r;
			const offsetY = ( shift.north / mapRadius ) * r;
			ctx.save();
			ctx.rotate( state.northYaw - bakeJob.northYaw );
			ctx.drawImage( frontCanvas, offsetX - drawRadius, offsetY - drawRadius, drawRadius * 2, drawRadius * 2 );
			ctx.restore();

		}

		// Day/night shading and terminator line from sun direction.
		drawTerminator( ctx, r, state, mapRadius );

		// Soft edge vignette inside the glass bezel for tick legibility.
		const vignette = ctx.createRadialGradient( 0, 0, r * 0.62, 0, 0, r );
		vignette.addColorStop( 0, 'rgba( 4, 10, 20, 0 )' );
		vignette.addColorStop( 1, 'rgba( 4, 10, 20, 0.34 )' );
		ctx.fillStyle = vignette;
		ctx.fillRect( - r, - r, 2 * r, 2 * r );

		// Subtle range ring at half radius.
		ctx.strokeStyle = 'rgba( 226, 242, 255, 0.18 )';
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.arc( 0, 0, r * 0.5, 0, TAU );
		ctx.stroke();

		// Fading 12 s flight trail.
		if ( trail.length >= 1 ) {

			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.lineWidth = 2;
			let prevX = null, prevY = null, prevT = 0;

			for ( let i = 0; i <= trail.length; i ++ ) {

				const isShip = i === trail.length;
				let px = 0, py = 0, pt = state.time;
				if ( ! isShip ) {

					const sample = trail[ i ];
					const rel = worldToNorthUp( sample.x - state.x, sample.z - state.z, state.northYaw );
					px = ( rel.east / mapRadius ) * r;
					py = - ( rel.north / mapRadius ) * r;
					pt = sample.t;

				}

				if ( prevX !== null ) {

					const alpha = trailAlpha( state.time - 0.5 * ( prevT + pt ), TRAIL_MAX_AGE );
					if ( alpha > 0.01 ) {

						ctx.strokeStyle = 'rgba( 184, 245, 232, ' + ( alpha * 0.85 ).toFixed( 3 ) + ' )';
						ctx.beginPath();
						ctx.moveTo( prevX, prevY );
						ctx.lineTo( px, py );
						ctx.stroke();

					}

				}

				prevX = px;
				prevY = py;
				prevT = pt;

			}

		}

		// Outpost marker on the minimap (clamped to inner rim when outside map radius).
		if ( state.outpost ) {

			const rel = worldToNorthUp( state.outpost.x - state.x, state.outpost.z - state.z, state.northYaw );
			let ox = ( rel.east / mapRadius ) * r;
			let oy = - ( rel.north / mapRadius ) * r;
			const distPx = Math.hypot( ox, oy );
			const rim = r - 9;
			const clamped = distPx > rim;
			if ( clamped ) {

				ox = ox / distPx * rim;
				oy = oy / distPx * rim;

			}

			ctx.save();
			ctx.translate( ox, oy );
			ctx.fillStyle = '#ffd08b';
			ctx.strokeStyle = '#071321';
			ctx.lineWidth = 1.5;
			if ( clamped ) {

				ctx.rotate( Math.atan2( oy, ox ) );
				ctx.beginPath();
				ctx.moveTo( 5, 0 );
				ctx.lineTo( - 3.5, 3.8 );
				ctx.lineTo( - 1.5, 0 );
				ctx.lineTo( - 3.5, - 3.8 );
				ctx.closePath();

			} else {

				ctx.beginPath();
				ctx.moveTo( 0, - 5 );
				ctx.lineTo( 4.5, 0 );
				ctx.lineTo( 0, 5 );
				ctx.lineTo( - 4.5, 0 );
				ctx.closePath();

			}

			ctx.fill();
			ctx.stroke();
			ctx.restore();

		}

		// Subtle heading guide line ahead of the ship and centre heading triangle.
		ctx.save();
		ctx.rotate( state.bearing );
		ctx.strokeStyle = 'rgba( 255, 224, 152, 0.55 )';
		ctx.lineWidth = 1;
		ctx.beginPath();
		ctx.moveTo( 0, - 11 );
		ctx.lineTo( 0, - r * 0.42 );
		ctx.stroke();

		ctx.beginPath();
		ctx.moveTo( 0, - 9 );
		ctx.lineTo( 6.5, 7 );
		ctx.lineTo( 0, 4 );
		ctx.lineTo( - 6.5, 7 );
		ctx.closePath();
		ctx.fillStyle = '#081524';
		ctx.fill();
		ctx.strokeStyle = '#f1f5fb';
		ctx.lineWidth = 1.6;
		ctx.stroke();
		ctx.restore();

		// Compass perimeter ticks and North marker.
		for ( let i = 0; i < 36; i ++ ) {

			const angle = i * TAU / 36;
			const cardinal = i % 9 === 0;
			const major = i % 3 === 0;
			const len = cardinal ? 6 : major ? 4 : 2.5;
			ctx.save();
			ctx.rotate( angle );
			ctx.strokeStyle = cardinal ? 'rgba( 241, 245, 251, 0.82 )' : 'rgba( 206, 228, 248, 0.36 )';
			ctx.lineWidth = cardinal ? 1.4 : 1;
			ctx.beginPath();
			ctx.moveTo( 0, - r + 1 );
			ctx.lineTo( 0, - r + 1 + len );
			ctx.stroke();
			ctx.restore();

		}

		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.font = '600 11px system-ui, sans-serif';
		ctx.fillStyle = '#f1f5fb';
		ctx.shadowColor = 'rgba( 2, 6, 14, 0.9 )';
		ctx.shadowBlur = 4;
		ctx.fillText( 'N', 0, - r + 15 );

		// Scale label in km near the bottom inside the compass ring.
		ctx.font = '500 11px ui-monospace, monospace';
		ctx.fillStyle = 'rgba( 236, 246, 255, 0.9 )';
		ctx.fillText( formatScaleKm( mapRadius ), 0, r - 18 );
		ctx.shadowBlur = 0;

		ctx.restore(); // end circle clip

		// Subtle sun bearing indicator on the outer ring.
		if ( Number.isFinite( state.sunEast ) && Number.isFinite( state.sunNorth ) ) {

			const horiz = Math.hypot( state.sunEast, state.sunNorth );
			if ( horiz > 0.05 ) {

				const sx = ( state.sunEast / horiz ) * ( r - 1 );
				const sy = - ( state.sunNorth / horiz ) * ( r - 1 );
				ctx.beginPath();
				ctx.arc( sx, sy, 2.7, 0, TAU );
				ctx.fillStyle = state.sunUp > - 0.05 ? '#ffd68a' : 'rgba( 150, 180, 215, 0.55 )';
				ctx.fill();

			}

		}

		ctx.restore();

	}

	function updateWaypoint( state ) {

		if ( state.space || ! state.outpost || ! state.viewProj || state.mode === 'micro' || state.mode === 'ascent' ) {

			waypointEl.hidden = true;
			return;

		}

		const width = view.innerWidth || root.clientWidth || 1;
		const height = view.innerHeight || root.clientHeight || 1;
		const projected = projectPoint( state.viewProj, state.outpost, width, height );
		const margin = width < 720 ? 38 : 54;
		const placed = clampWaypoint( projected, width, height, margin );

		waypointEl.hidden = false;
		waypointEl.style.transform = 'translate(' + placed.x.toFixed( 1 ) + 'px, ' + placed.y.toFixed( 1 ) + 'px) translate(-50%, -50%)';
		wpDiamond.style.display = placed.clamped ? 'none' : '';
		wpArrow.style.display = placed.clamped ? '' : 'none';
		waypointIcon.style.transform = placed.clamped ? 'rotate(' + placed.angle.toFixed( 4 ) + 'rad)' : '';

		const distLabel = formatAltitude( state.outpostDistance ?? 0 );
		const tagText = placed.behind ? 'Behind · ' + distLabel :
			placed.clamped ? distLabel : 'Outpost · ' + distLabel;
		if ( tagText !== lastWaypointTag ) {

			lastWaypointTag = tagText;
			waypointTag.textContent = tagText;

		}

	}

	function update( state ) {

		if ( ! state ) return;
		const inputDevice = doc.documentElement.dataset.input || pilot?.device?.() || '';
		const isTouch = inputDevice === 'touch';
		statusSection.classList.toggle( 'touch-lifted', isTouch );
		hintsSection.hidden = isTouch;

		updateAltitudeTape( state );
		updateBottomLeft( state );
		updateMinimap( state );
		updateWaypoint( state );

		if ( ! isTouch ) {

			rebuildHints( state.mode || 'flight', state );
			updateKeyHighlights();

		}

	}

	function show( visible ) {

		container.hidden = ! visible;
		if ( ! visible ) {

			resetMapState();
			clearHeld();
			waypointEl.hidden = true;

		}

	}

	function dispose() {

		listeners.abort();
		for ( const node of replaced ) node.classList.remove( 'hud-replaced' );
		container.remove();
		resetMapState();

	}

	return { update, show, dispose };

}
