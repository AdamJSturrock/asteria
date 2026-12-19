// Grows AstrobotanyJS species and LOD ladders off the main thread for Asteria.
import '../astrobotanyjs/index.js';
import { worldOf } from '../astrobotanyjs/planet.js';
import { fieldSpecies, ladder } from '../astrobotanyjs/ladder.js';

function collectBuffers( levels ) {

	const set = new Set();
	for ( const d of levels ) {

		for ( const key of [ 'position', 'normal', 'ink', 'glow', 'skin', 'bind', 'root', 'ride', 'rise', 'hyper', 'index' ] ) {

			if ( d[ key ]?.buffer ) set.add( d[ key ].buffer );

		}

	}

	return [ ...set ];

}

let activeId = 0;

onmessage = ( { data } ) => {

	if ( data.kind === 'cancel' ) {

		if ( data.id === activeId ) activeId = 0;
		return;

	}

	const { id, planet, seed, tall = 4, low = 3, details = [ 0.28, 0.14 ] } = data;
	activeId = id;

	try {

		const w = worldOf( planet );
		const spec = fieldSpecies( w, { seed, tall, low, variants: 1 } );
		const plan = [
			...spec.tall.map( ( s, i ) => ( { role: 'tall', order: i, share: s.share, genome: s.genome } ) ),
			...spec.low.map( ( s, i ) => ( { role: 'low', order: i, share: s.share, genome: s.genome } ) )
		];

		postMessage( { id, kind: 'plan', total: plan.length, pigments: w.pigments, tallCount: spec.tall.length, lowCount: spec.low.length } );

		for ( const item of plan ) {

			if ( activeId !== id ) return;
			const built = ladder( item.genome, { details } );
			// Send near (0), mid (1), and hull (3) to keep transfer lean.
			const levels = [ built.levels[ 0 ], built.levels[ 1 ], built.levels[ 3 ] ];
			const payload = {
				id, kind: 'species', role: item.role, order: item.order, share: item.share,
				height: built.height, width: built.width, strays: built.strays,
				water: Boolean( built.levels[ 0 ].water ),
				genome: built.genome, levels
			};
			postMessage( payload, collectBuffers( levels ) );

		}

		if ( activeId === id ) postMessage( { id, kind: 'done' } );

	} catch ( error ) {

		postMessage( { id, kind: 'error', error: String( error?.stack ?? error ) } );

	}

};
