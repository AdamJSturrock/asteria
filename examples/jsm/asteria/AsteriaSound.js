// A short stereo bed combining three decorrelated time scales. The two
// filtered voices play it at different rates, with the surf offset in time.
function makeAir( context ) {

	const buffer = context.createBuffer( 2, 96000, 24000 );
	let seed = 3412;

	for ( let channel = 0; channel < 2; channel ++ ) {

		const samples = buffer.getChannelData( channel );
		let rumble = 0, wind = 0;

		for ( let i = 0; i < samples.length; i ++ ) {

			seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
			const white = seed / 2147483648 - 1;
			rumble = rumble * .996 + white * .018;
			wind = wind * .89 + white * .072;
			samples[ i ] = rumble + wind + white * .15;

		}

		// Crossfade the last 80 ms with the region just before the loop start.
		for ( let i = 0; i < 1920; i ++ ) {

			const j = samples.length - 1920 + i;
			samples[ j ] += ( samples[ i ] - samples[ j ] ) * i / 1920;

		}

	}

	return buffer;

}

function voices( context, output, buffer, now ) {

	const mix = context.createGain();
	mix.connect( output );
	const sources = [];

	function voice( type, rate ) {

		const gain = context.createGain();
		gain.gain.value = 0;
		gain.connect( mix );
		const source = rate ? context.createBufferSource() : context.createOscillator();
		let frequency;

		if ( rate ) {

			const filter = context.createBiquadFilter();
			filter.type = type;
			filter.Q.value = .65;
			frequency = filter.frequency;
			source.buffer = buffer;
			source.playbackRate.value = rate;
			source.loop = true;
			source.loopStart = .08;
			source.connect( filter );
			filter.connect( gain );
			source.start( now, rate );

		} else {

			source.type = type;
			frequency = source.frequency;
			source.connect( gain );
			source.start( now );

		}

		sources.push( source );

		return ( t, hz, level ) => {

			frequency.setTargetAtTime( hz, t, .095 );
			gain.gain.setTargetAtTime( level, t, .073 );

		};

	}

	function release( t, onEnded ) {

		// Schedule the entire tail on the audio clock, even if this is the last frame.
		mix.gain.setTargetAtTime( 0, t, .057 );
		sources[ 0 ].onended = () => {

			mix.disconnect();
			onEnded?.();

		};
		for ( const source of sources ) source.stop( t + .42 );

	}

	return {
		bass: voice( 'sine' ),
		drive: voice( 'triangle' ),
		harmonic: voice( 'sine' ),
		air: voice( 'lowpass', .86 ),
		foam: voice( 'bandpass', 1.07 ),
		release
	};

}

// The same short falling fifth punctuates arrival even when flight ends immediately.
function arrival( context, output, t ) {

	const pulse = context.createOscillator();
	const gain = context.createGain();
	pulse.frequency.value = 154;
	pulse.frequency.exponentialRampToValueAtTime( 102, t + .065 );
	pulse.frequency.exponentialRampToValueAtTime( 38, t + .34 );
	gain.gain.value = 0;
	gain.gain.linearRampToValueAtTime( .064, t + .023 );
	gain.gain.exponentialRampToValueAtTime( .0001, t + .48 );
	pulse.connect( gain );
	gain.connect( output );
	pulse.onended = () => gain.disconnect();
	pulse.start( t );
	pulse.stop( t + .5 );

}

export const VOLUME_RAMP_SECONDS = 0.04;

// Parse and clamp a master volume ratio in [0, 1].
export function clampVolume( value, fallback = 1 ) {

	if ( value === null || value === undefined || value === '' ) return fallback;
	const n = Number( value );
	if ( ! Number.isFinite( n ) ) return fallback;
	return Math.max( 0, Math.min( 1, n ) );

}

// Smoothly ramp an AudioParam toward target so slider drags never click.
export function rampGain( param, target, now, seconds = VOLUME_RAMP_SECONDS ) {

	if ( ! param ) return;
	const level = clampVolume( target, 0 );
	param.cancelScheduledValues?.( now );
	if ( typeof param.setTargetAtTime === 'function' ) {

		param.setTargetAtTime( level, now, Math.max( 0.004, seconds / 3 ) );

	} else if ( typeof param.linearRampToValueAtTime === 'function' ) {

		param.linearRampToValueAtTime( level, now + Math.max( 0, seconds ) );

	} else {

		param.value = level;

	}

}

// Pass the soundtrack's master bus to inherit mute and visibility behaviour.
export function createFlightAudio( context, output = context.destination ) {

	const bus = context.createGain();
	bus.gain.value = 1;
	bus.connect( output );
	let buffer, active, disposed = false, armed = false, next = 0, volume = 1, releasing = 0;

	function disconnectBus() {

		if ( disposed && releasing === 0 ) bus.disconnect();

	}

	function releaseActive( now ) {

		if ( ! active ) return;
		const group = active;
		active = null;
		if ( context.state === 'running' ) {

			releasing ++;
			group.release( now, () => {

				releasing --;
				disconnectBus();

			} );

		} else if ( context.state !== 'closed' ) {

			group.release( now );

		}

	}

	function setVolume( level, seconds = VOLUME_RAMP_SECONDS ) {

		volume = clampVolume( level, volume );
		if ( disposed || context.state === 'closed' ) return volume;
		rampGain( bus.gain, volume, context.currentTime, seconds );
		return volume;

	}

	function getVolume() {

		return volume;

	}

	function update( {
		warp = 0, heat = 0, speed = 0, thrust = 0, reverse = 0, altitude = 0, mode = 'idle',
		storm = 0, wet = false, atmosphere = wet ? .58 : .25, submergence = 0
	} ) {

		if ( disposed || context.state === 'closed' ) return;
		if ( mode === 'idle' && warp <= 0 && ! active ) return;

		const now = context.currentTime;

		if ( warp > .64 ) armed = true;

		if ( armed && warp < .42 ) {

			armed = false;
			arrival( context, bus, now );

		}

		if ( mode === 'idle' && warp <= 0 ) {

			releaseActive( now );
			return;

		}

		if ( context.state !== 'running' || ( active && now < next ) ) return;
		next = now + 1 / 30;
		buffer ??= makeAir( context );
		active ??= voices( context, bus, buffer, now );

		const flight = mode === 'flight';
		const engine = flight ? thrust : 0;
		const retro = flight ? reverse : 0;
		const velocity = Math.min( 1, Math.log10( 1 + Math.abs( speed ) ) / 9 );
		const gust = .69 + .19 * Math.sin( now * .81 ) + .12 * Math.sin( now * 1.43 );
		const swell = .5 + .5 * Math.sin( now * 1.04 + .74 * Math.sin( now * .44 ) );
		const elevation = Math.max( 0, altitude );
		const air = Math.min( 1, atmosphere * 1.8 ) * Math.exp( - elevation / 4900 );
		const weather = air * ( .24 + .76 * storm ) * gust;
		const surf = wet ? Math.exp( - elevation / 46 ) * swell * swell : 0;
		const rush = flight ? Math.min( 1, Math.abs( speed ) / 430 ) * air : 0;
		// Reuse the existing voices. A lightly detuned second harmonic
		// beats against the drive as the wind and surf give way to water.
		const water = Math.max( 0, Math.min( 1, submergence ) );
		const dry = 1 - water;
		const hum = flight ? water * ( .012 + .022 * engine ) : 0;
		const pitch = ( 42 + 23 * engine + 14 * retro + 11 * velocity + 39 * warp ) * ( 1 - .18 * water );
		const harmonic = 3.01 * pitch * dry + ( 2.013 * pitch + .74 + .26 * swell ) * water;

		active.bass( now, pitch, ( flight ? .012 : 0 ) + .029 * engine + .025 * warp );
		active.drive( now, pitch * 2.013, ( .013 * engine + .011 * warp ) * ( 1 - .68 * water ) );
		active.harmonic( now, harmonic, .024 * warp * warp * dry + hum );
		active.air( now, 190 + ( 570 * weather + 1630 * warp + 2370 * heat + 520 * rush + 480 * retro ) * dry + 115 * engine * water,
			( .19 * weather + .076 * engine + .065 * retro + .15 * warp + .2 * heat + .12 * rush + .06 * surf ) * dry + .069 * water );
		active.foam( now, 510 + ( 1380 * swell + 1950 * heat + 1700 * warp + 620 * retro ) * dry + 210 * engine * water,
			( .083 * surf + .074 * weather * storm + .135 * heat + .045 * retro + .055 * warp ) * dry + hum * swell );

	}

	function dispose() {

		if ( disposed ) return;
		disposed = true;
		releaseActive( context.currentTime );
		disconnectBus();
		buffer = null;

	}

	return { update, setVolume, getVolume, dispose };

}
