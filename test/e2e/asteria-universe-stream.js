// Regression tests for AsteriaUniverseStream (in-thread macrotask queue).
// Run with: node --test test/e2e/asteria-universe-stream.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOME_CELL, generateCell, packCell } from '../../examples/jsm/asteria/AsteriaUniverse.js';
import { UniverseStream } from '../../examples/jsm/asteria/AsteriaUniverseStream.js';

function bytesOf( view ) {

	return new Uint8Array( view.buffer, view.byteOffset, view.byteLength );

}

function assertCellDataEqual( actual, expected, label ) {

	assert.equal( actual.cell, expected.cell, `${ label }: cell mismatch` );
	assert.deepEqual( actual.coords, expected.coords, `${ label }: coords mismatch` );
	assert.deepEqual( actual.originKly, expected.originKly, `${ label }: originKly mismatch` );
	assert.equal( actual.count, expected.count, `${ label }: count mismatch` );
	assert.equal( actual.totalCount, expected.totalCount, `${ label }: totalCount mismatch` );
	assert.equal( actual.isFull, expected.isFull, `${ label }: isFull mismatch` );

	assert.deepEqual( bytesOf( actual.positions ), bytesOf( expected.positions ), `${ label }: positions bytes mismatch` );
	assert.deepEqual( bytesOf( actual.colors ), bytesOf( expected.colors ), `${ label }: colors bytes mismatch` );
	assert.deepEqual( actual.cellGlow, expected.cellGlow, `${ label }: cellGlow mismatch` );

	assert.ok( actual.anchors && expected.anchors, `${ label }: missing anchors` );
	assert.equal( actual.anchors.grid, expected.anchors.grid, `${ label }: anchors.grid mismatch` );
	assert.equal( actual.anchors.count, expected.anchors.count, `${ label }: anchors.count mismatch` );
	assert.deepEqual( bytesOf( actual.anchors.positions ), bytesOf( expected.anchors.positions ), `${ label }: anchors.positions mismatch` );
	assert.deepEqual( bytesOf( actual.anchors.rgb ), bytesOf( expected.anchors.rgb ), `${ label }: anchors.rgb mismatch` );
	assert.deepEqual( bytesOf( actual.anchors.unresolvedRgb ), bytesOf( expected.anchors.unresolvedRgb ), `${ label }: anchors.unresolvedRgb mismatch` );
	assert.deepEqual( bytesOf( actual.anchors.counts ), bytesOf( expected.anchors.counts ), `${ label }: anchors.counts mismatch` );
	assert.deepEqual( bytesOf( actual.anchors.unresolvedCounts ), bytesOf( expected.anchors.unresolvedCounts ), `${ label }: anchors.unresolvedCounts mismatch` );
	assert.deepEqual( bytesOf( actual.anchors.indices ), bytesOf( expected.anchors.indices ), `${ label }: anchors.indices mismatch` );

}

test( 'stream results are byte-identical to generateCell across cells, limits, and seeds', async () => {

	const stream = new UniverseStream( { seed: 0, worker: false } );
	try {

		const cases = [
			{ cell: HOME_CELL, limit: 1000 },
			{ cell: packCell( 2, - 3, 1 ), limit: 500 },
			{ cell: packCell( - 4, 3, 2 ), limit: 20000 }, // exercises Path 2 truncation
			{ cell: packCell( 66, 0, 0 ), limit: 500 },
			{ cell: packCell( 66, 0, 0 ), limit: undefined } // full boundary cell
		];

		for ( const { cell, limit } of cases ) {

			const streamed = await stream.request( cell, limit );
			const direct = generateCell( cell, { seed: 0, limit } );
			assertCellDataEqual( streamed, direct, `cell ${ cell } limit ${ limit }` );

		}

		assert.equal( stream.pending, 0 );

	} finally {

		stream.dispose();

	}

	// Default worker: true falls back cleanly to in-thread execution in Node (where Worker is undefined).
	const altStream = new UniverseStream( { seed: 'Lyra-9' } );
	try {

		const cell = packCell( 3, - 2, 5 );
		const streamed = await altStream.request( cell, 750 );
		const direct = generateCell( cell, { seed: 'Lyra-9', limit: 750 } );
		assertCellDataEqual( streamed, direct, 'alt seed fallback' );
		assert.equal( altStream.pending, 0 );

	} finally {

		altStream.dispose();

	}

} );

test( 'priority order is honoured and setPriority reorders pending requests', async () => {

	const stream = new UniverseStream( { seed: 0, worker: false } );
	try {

		const c0 = packCell( 1, 0, 0 );
		const c1 = packCell( 0, 1, 0 );
		const c2 = packCell( 0, 0, 1 );
		const c3 = packCell( - 1, 0, 0 );

		const order = [];
		const pendingAfterFirst = [];

		const p0 = stream.request( c0, 200, 1 ).then( d => { order.push( d.cell ); pendingAfterFirst.push( stream.pending ); return d; } );
		const p1 = stream.request( c1, 200, 10 ).then( d => { order.push( d.cell ); return d; } );
		const p2 = stream.request( c2, 200, 5 ).then( d => { order.push( d.cell ); return d; } );
		const p3 = stream.request( c3, 200, 10 ).then( d => { order.push( d.cell ); return d; } );

		assert.equal( stream.pending, 4 );

		// Promote c0 from lowest priority (1) to highest (20).
		stream.setPriority( c0, 20 );

		await Promise.all( [ p0, p1, p2, p3 ] );

		// Order: c0 (20), c1 (10, queued before c3), c3 (10), c2 (5).
		assert.deepEqual( order, [ c0, c1, c3, c2 ] );
		// One request per macrotask: after c0 resolves, the other 3 are still queued.
		assert.equal( pendingAfterFirst[ 0 ], 3 );
		assert.equal( stream.pending, 0 );

		// Mid-stream reprioritisation between macrotasks.
		const midOrder = [];
		const a = packCell( 2, 0, 0 );
		const b = packCell( 0, 2, 0 );
		const c = packCell( 0, 0, 2 );

		const pa = stream.request( a, 200, 10 ).then( d => {

			midOrder.push( d.cell );
			stream.setPriority( b, 100 );
			return d;

		} );
		const pb = stream.request( b, 200, 1 ).then( d => { midOrder.push( d.cell ); return d; } );
		const pc = stream.request( c, 200, 5 ).then( d => { midOrder.push( d.cell ); return d; } );

		await Promise.all( [ pa, pb, pc ] );
		assert.deepEqual( midOrder, [ a, b, c ] );
		assert.equal( stream.pending, 0 );

	} finally {

		stream.dispose();

	}

} );

test( 'cancel drops pending requests with { cancelled: true } and dispose cancels remaining queue', async () => {

	const stream = new UniverseStream( { seed: 0, worker: false } );
	try {

		const c1 = packCell( 1, 1, 0 );
		const c2 = packCell( 1, - 1, 0 );
		const c3 = packCell( - 1, 1, 0 );

		const p1 = stream.request( c1, 200, 10 );
		const p2 = stream.request( c2, 200, 5 );
		const p3 = stream.request( c3, 200, 1 );
		assert.equal( stream.pending, 3 );

		stream.cancel( c2 );
		const p2Check = assert.rejects( p2, { cancelled: true } );
		assert.equal( stream.pending, 2 );

		// Cancelling an absent cell is a safe no-op.
		stream.cancel( packCell( 9, 9, 9 ) );
		assert.equal( stream.pending, 2 );

		const [ d1, d3 ] = await Promise.all( [ p1, p3 ] );
		await p2Check;
		assert.equal( d1.cell, c1 );
		assert.equal( d3.cell, c3 );
		assert.equal( stream.pending, 0 );

		// Mid-stream cancel inside an earlier request's continuation.
		let pLateCheck = null;
		const pEarly = stream.request( c1, 200, 10 ).then( d => {

			stream.cancel( c3 );
			pLateCheck = assert.rejects( pLate, { cancelled: true } );
			return d;

		} );
		const pLate = stream.request( c3, 200, 1 );
		const dEarly = await pEarly;
		assert.equal( dEarly.cell, c1 );
		assert.ok( pLateCheck );
		await pLateCheck;
		assert.equal( stream.pending, 0 );

	} finally {

		stream.dispose();

	}

	// dispose() rejects all queued requests with { cancelled: true } and rejects subsequent requests.
	const disposedStream = new UniverseStream( { seed: 0, worker: false } );
	const pa = disposedStream.request( packCell( 2, 2, 0 ), 200, 5 );
	const pb = disposedStream.request( packCell( 2, - 2, 0 ), 200, 1 );
	assert.equal( disposedStream.pending, 2 );

	disposedStream.dispose();
	assert.equal( disposedStream.pending, 0 );

	const checks = [
		assert.rejects( pa, { cancelled: true } ),
		assert.rejects( pb, { cancelled: true } ),
		assert.rejects( disposedStream.request( HOME_CELL, 100 ), { cancelled: true } )
	];
	await Promise.all( checks );

} );

test( 'a larger-limit re-request replaces a pending smaller one without downgrading smaller re-requests', async () => {

	const stream = new UniverseStream( { seed: 0, worker: false } );
	try {

		const cell = packCell( - 2, 3, - 1 );
		const pSmall = stream.request( cell, 200, 5 );
		assert.equal( stream.pending, 1 );

		const pLarge = stream.request( cell, 1200, 5 );
		const pSmallCheck = assert.rejects( pSmall, { cancelled: true } );
		assert.equal( stream.pending, 1 );

		const largeData = await pLarge;
		await pSmallCheck;
		assert.equal( largeData.count, 1200 );
		assertCellDataEqual( largeData, generateCell( cell, { seed: 0, limit: 1200 } ), 'replaced larger limit' );
		assert.equal( stream.pending, 0 );

		// Re-requesting with a smaller or equal limit while pending does not downgrade the larger request.
		const other = packCell( 4, - 1, 2 );
		const pBig = stream.request( other, 1000, 2 );
		const pSmaller = stream.request( other, 300, 8 );
		assert.equal( stream.pending, 1 );

		const [ rBig, rSmaller ] = await Promise.all( [ pBig, pSmaller ] );
		assert.equal( rBig.count, 1000 );
		assert.equal( rSmaller.count, 1000 );
		assertCellDataEqual( rBig, generateCell( other, { seed: 0, limit: 1000 } ), 'kept larger limit' );
		assert.equal( stream.pending, 0 );

	} finally {

		stream.dispose();

	}

} );
