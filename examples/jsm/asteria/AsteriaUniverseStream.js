// Priority-queued asynchronous cell streamer for AsteriaUniverse.
// Runs generateCell() in a dedicated module Web Worker (one request in flight
// at a time, transferring typed arrays zero-copy) or in-thread one request per
// macrotask (setTimeout 0) when Worker is unavailable (Node) or worker: false.
import { generateCell } from './AsteriaUniverse.js';

export class UniverseStream {

	constructor( { seed = 0, worker = true } = {} ) {

		this._seed = seed;
		this._queue = new Map();
		this._inFlight = null;
		this._nextId = 0;
		this._nextSeq = 0;
		this._timer = null;
		this._pumpScheduled = false;
		this._disposed = false;
		this._worker = null;

		if ( worker && typeof Worker !== 'undefined' ) {

			const w = new Worker( new URL( './AsteriaUniverseWorker.js', import.meta.url ), { type: 'module' } );
			w.onmessage = event => this._onWorkerMessage( event );
			w.onerror = event => this._onWorkerError( event );
			this._worker = w;

		}

	}

	request( cell, limit, priority = 0 ) {

		if ( this._disposed ) {

			return Promise.reject( { cancelled: true } );

		}

		const normLimit = limit === undefined ? Infinity : Math.max( 0, Math.floor( limit ) );
		const hasPriority = arguments.length >= 3 && arguments[ 2 ] !== undefined;
		const effPriority = priority;

		return new Promise( ( resolve, reject ) => {

			const waiter = { resolve, reject };
			const existing = this._queue.get( cell );

			if ( existing ) {

				if ( normLimit > existing.limit ) {

					// Larger limit replaces the pending smaller request.
					const oldWaiters = existing.waiters;
					const nextPriority = hasPriority ? effPriority : existing.priority;
					this._queue.set( cell, {
						cell,
						limit: normLimit,
						priority: nextPriority,
						seq: ++ this._nextSeq,
						waiters: [ waiter ]
					} );
					for ( let i = 0; i < oldWaiters.length; i ++ ) oldWaiters[ i ].reject( { cancelled: true } );

				} else {

					if ( hasPriority && effPriority > existing.priority ) existing.priority = effPriority;
					existing.waiters.push( waiter );

				}

			} else {

				this._queue.set( cell, {
					cell,
					limit: normLimit,
					priority: effPriority,
					seq: ++ this._nextSeq,
					waiters: [ waiter ]
				} );

			}

			this._schedulePump();

		} );

	}

	setPriority( cell, priority ) {

		if ( this._disposed ) return;
		const entry = this._queue.get( cell );
		if ( entry ) entry.priority = priority;

	}

	cancel( cell ) {

		const entry = this._queue.get( cell );
		if ( entry ) {

			this._queue.delete( cell );
			for ( let i = 0; i < entry.waiters.length; i ++ ) entry.waiters[ i ].reject( { cancelled: true } );

		}

		if ( this._inFlight && this._inFlight.cell === cell && ! this._inFlight.cancelled ) {

			this._inFlight.cancelled = true;
			const waiters = this._inFlight.waiters;
			this._inFlight.waiters = [];
			for ( let i = 0; i < waiters.length; i ++ ) waiters[ i ].reject( { cancelled: true } );

		}

		if ( this._queue.size === 0 && this._timer !== null ) {

			clearTimeout( this._timer );
			this._timer = null;

		}

	}

	get pending() {

		return this._queue.size;

	}

	dispose() {

		if ( this._disposed ) return;
		this._disposed = true;

		if ( this._timer !== null ) {

			clearTimeout( this._timer );
			this._timer = null;

		}

		const pendingEntries = Array.from( this._queue.values() );
		this._queue.clear();
		for ( let i = 0; i < pendingEntries.length; i ++ ) {

			const waiters = pendingEntries[ i ].waiters;
			for ( let j = 0; j < waiters.length; j ++ ) waiters[ j ].reject( { cancelled: true } );

		}

		if ( this._inFlight ) {

			const active = this._inFlight;
			this._inFlight = null;
			if ( ! active.cancelled ) {

				active.cancelled = true;
				for ( let i = 0; i < active.waiters.length; i ++ ) active.waiters[ i ].reject( { cancelled: true } );

			}

		}

		if ( this._worker ) {

			this._worker.onmessage = null;
			this._worker.onerror = null;
			this._worker.terminate();
			this._worker = null;

		}

	}

	_pickNext() {

		let best = null;
		for ( const entry of this._queue.values() ) {

			if ( ! best || entry.priority > best.priority || ( entry.priority === best.priority && entry.seq < best.seq ) ) {

				best = entry;

			}

		}

		return best;

	}

	_schedulePump() {

		if ( this._disposed || this._inFlight || this._queue.size === 0 ) return;

		if ( this._worker ) {

			if ( ! this._pumpScheduled ) {

				this._pumpScheduled = true;
				queueMicrotask( () => {

					this._pumpScheduled = false;
					this._pump();

				} );

			}

		} else if ( this._timer === null ) {

			this._timer = setTimeout( () => {

				this._timer = null;
				this._pump();

			}, 0 );

		}

	}

	_pump() {

		if ( this._disposed || this._inFlight || this._queue.size === 0 ) return;
		const entry = this._pickNext();
		if ( ! entry ) return;
		this._queue.delete( entry.cell );

		if ( this._worker ) {

			const id = ++ this._nextId;
			this._inFlight = {
				id,
				cell: entry.cell,
				limit: entry.limit,
				waiters: entry.waiters,
				cancelled: false
			};
			this._worker.postMessage( { id, cell: entry.cell, limit: entry.limit, seed: this._seed } );

		} else {

			try {

				const data = generateCell( entry.cell, { seed: this._seed, limit: entry.limit } );
				for ( let i = 0; i < entry.waiters.length; i ++ ) entry.waiters[ i ].resolve( data );

			} catch ( error ) {

				for ( let i = 0; i < entry.waiters.length; i ++ ) entry.waiters[ i ].reject( error );

			}

			if ( this._queue.size > 0 && ! this._disposed ) this._schedulePump();

		}

	}

	_onWorkerMessage( event ) {

		const { id, data, error } = event.data;
		const active = this._inFlight;
		if ( ! active || active.id !== id ) return;
		this._inFlight = null;

		if ( ! active.cancelled && ! this._disposed ) {

			if ( error !== undefined ) {

				const err = new Error( error );
				for ( let i = 0; i < active.waiters.length; i ++ ) active.waiters[ i ].reject( err );

			} else {

				for ( let i = 0; i < active.waiters.length; i ++ ) active.waiters[ i ].resolve( data );

			}

		}

		if ( this._queue.size > 0 && ! this._disposed ) this._schedulePump();

	}

	_onWorkerError( event ) {

		const active = this._inFlight;
		this._inFlight = null;

		if ( active && ! active.cancelled && ! this._disposed ) {

			const msg = event && event.message ? event.message : 'AsteriaUniverseWorker error';
			const err = event && event.error ? event.error : new Error( msg );
			for ( let i = 0; i < active.waiters.length; i ++ ) active.waiters[ i ].reject( err );

		}

		if ( this._queue.size > 0 && ! this._disposed ) this._schedulePump();

	}

}
