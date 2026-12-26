const { floor } = Math;
const lerp = ( a, b, t ) => a + ( b - a ) * t;

// Value noise that tiles, on a lattice of `cells` per axis, added into `out`.
export function addPeriodicOctave( out, size, cells, weight, random ) {

	const mask = cells - 1;
	const grid = Float32Array.from( { length: cells * cells * cells }, random );
	const invStep = cells / size;
	const fade = t => t * t * t * ( t * ( t * 6 - 15 ) + 10 );

	for ( let k = 0, i = 0; k < size; k ++ ) {

		const fz = k * invStep;
		const z0 = floor( fz ), z1 = ( z0 + 1 ) & mask, wz = fade( fz - z0 );
		const az = z0 * cells, bz = z1 * cells;
		for ( let j = 0; j < size; j ++ ) {

			const fy = j * invStep;
			const y0 = floor( fy ), y1 = ( y0 + 1 ) & mask, wy = fade( fy - y0 );
			const a0 = ( az + y0 ) * cells, a1 = ( az + y1 ) * cells;
			const b0 = ( bz + y0 ) * cells, b1 = ( bz + y1 ) * cells;
			for ( let h = 0; h < size; h ++ ) {

				const fx = h * invStep;
				const x0 = floor( fx ), x1 = ( x0 + 1 ) & mask, wx = fade( fx - x0 );
				const lo = lerp( lerp( grid[ a0 + x0 ], grid[ a0 + x1 ], wx ), lerp( grid[ a1 + x0 ], grid[ a1 + x1 ], wx ), wy );
				const hi = lerp( lerp( grid[ b0 + x0 ], grid[ b0 + x1 ], wx ), lerp( grid[ b1 + x0 ], grid[ b1 + x1 ], wx ), wy );
				out[ i ++ ] += weight * ( lerp( lo, hi, wz ) - 0.5 );

			}

		}

	}

}
