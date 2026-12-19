// Module Web Worker for AsteriaUniverse cell streaming.
// Receives { id, cell, limit, seed } and replies with { id, data } where data
// matches generateCell( cell, { seed, limit } ), transferring all typed-array
// backing buffers zero-copy.
import { generateCell } from './AsteriaUniverse.js';

function collectTransferables( data ) {

	const buffers = [];
	const seen = new Set();
	const add = view => {

		if ( view && view.buffer instanceof ArrayBuffer && ! seen.has( view.buffer ) ) {

			seen.add( view.buffer );
			buffers.push( view.buffer );

		}

	};

	add( data.positions );
	add( data.colors );

	if ( data.anchors ) {

		add( data.anchors.positions );
		add( data.anchors.rgb );
		add( data.anchors.unresolvedRgb );
		add( data.anchors.counts );
		add( data.anchors.unresolvedCounts );
		add( data.anchors.indices );

	}

	return buffers;

}

self.onmessage = event => {

	const { id, cell, limit, seed } = event.data;
	try {

		const data = generateCell( cell, { seed, limit } );
		self.postMessage( { id, data }, collectTransferables( data ) );

	} catch ( error ) {

		self.postMessage( { id, error: error instanceof Error ? error.message : String( error ) } );

	}

};
