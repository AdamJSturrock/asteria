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

	const { id, planet, seed, tall = 5, low = 4, details = [ 0.28, 0.14 ] } = data;
	activeId = id;

	try {

		const w = worldOf( planet );
		// Over-sample slightly and deduplicate by family so each exoplanet hosts
		// genuinely varied botanical families (canopy trees, shrubs, groundcover).
		const spec = fieldSpecies( w, { seed, tall: tall + 2, low: low + 2, variants: 1 } );
		const seen = new Set();
		const pickUnique = ( list, max ) => {

			const out = [];
			for ( const s of list ) {

				const fam = s.genome?.family ?? '';
				if ( fam && seen.has( fam ) ) continue;
				if ( fam ) seen.add( fam );
				out.push( s );
				if ( out.length >= max ) break;

			}

			return out.length ? out : list.slice( 0, max );

		};

		const tallPicked = pickUnique( spec.tall, tall );
		const lowPicked = pickUnique( spec.low, low );
		const plan = [
			...tallPicked.map( ( s, i ) => ( { role: 'tall', order: i, share: s.share, genome: s.genome } ) ),
			...lowPicked.map( ( s, i ) => ( { role: 'low', order: i, share: s.share, genome: s.genome } ) )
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
