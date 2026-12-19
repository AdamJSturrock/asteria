// Undergrowth and loose stone around the pilot, on every world with ground.
import * as THREE from 'three/webgpu';
import { attribute, mix, normalLocal, positionGeometry, positionLocal, sin, smoothstep, texture, transformNormalToView, uniform, uv, vec3 } from 'three/tsl';
import { crownNormals, hash } from './AsteriaCanopy.js';
import { layersOf } from './AsteriaGround.js';
import { loadPlant, plantsOf, stonesOf, unpackPlant } from './AsteriaPlants.js';

const tau = Math.PI * 2;

export function createScatter( { scene, planet, seed, terrain, alien = false } ) {

	const wet = planet.surface === 'earth' || planet.surface === 'ocean';
	const group = new THREE.Group();
	group.name = 'Undergrowth and stones';
	scene.add( group );
	const observer = uniform( new THREE.Vector3() ), focus = uniform( new THREE.Vector3() ), breeze = uniform( 0 );
	const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), tip = new THREE.Euler();
	const place = new THREE.Vector3(), scale = new THREE.Vector3(), color = new THREE.Color();
	// Loose stones broke off the bedrock, so they share its colour.
	const { color: ground } = layersOf( planet ).list[ 3 ];
	let disposed = false;

	// Stones thin out with distance, so their cells can be wider apart.
	const layers = [ { step: 7.5, reach: 210, limit: 620, stone: true, salt: 31, models: [], ids: stonesOf( planet ) } ];
	if ( ! alien && wet && planet.foliage ) layers.push( { step: 3.4, reach: 140, limit: 760, stone: false, salt: 57, models: [], ids: plantsOf( planet ).herbs } );

	// Average brightness of one model, from a sample of its texture and shades.
	function brightness( geometry, map ) {

		const { data } = map.image, shades = geometry.attributes.color.array, step = 4 * Math.max( 1, Math.floor( data.length / 4096 ) );
		const sum = new THREE.Color( 0 ), shade = new THREE.Color( 0 );
		let n = 0;
		for ( let i = 0; i < data.length; i += step, n ++ ) sum.add( color.setRGB( data[ i ] / 255, data[ i + 1 ] / 255, data[ i + 2 ] / 255, THREE.SRGBColorSpace ) );
		for ( let i = 0; i < shades.length; i += 3 ) shade.add( color.fromArray( shades, i ) );
		sum.multiply( shade ).multiplyScalar( 3 / n / shades.length );
		return Math.max( 0.004, 0.2126 * sum.r + 0.7152 * sum.g + 0.0722 * sum.b );

	}

	function addModel( layer, buffer ) {

		const meshes = unpackPlant( buffer, layer.stone ? null : planet.foliage ).map( ( { geometry, map, leaf } ) => {

			const material = new THREE.MeshLambertNodeMaterial( { map, vertexColors: true, side: layer.stone ? THREE.FrontSide : THREE.DoubleSide, alphaTest: leaf && map.image.width > 1 ? 0.31 : 0 } );
			if ( layer.stone ) {

				// Keep the grain of the model and a hint of its hue.
				const own = texture( map, uv() ).rgb.mul( attribute( 'color', 'vec3' ) ).div( brightness( geometry, map ) );
				material.vertexColors = false;
				material.colorNode = mix( vec3( own.dot( vec3( 0.2126, 0.7152, 0.0722 ) ) ), own, 0.25 ).clamp( 0.35, 2 );

			} else {

				crownNormals( geometry );
				material.normalNode = transformNormalToView( normalLocal ).normalize();

			}

			const height = positionGeometry.y.max( 0 );
			// Sink into the ground at the edge of the layer instead of popping.
			const dist = positionLocal.sub( observer ).length().min( positionLocal.sub( focus ).length() );
			const sunk = smoothstep( layer.reach * 0.75, layer.reach * 0.97, dist ).mul( height.add( 0.8 ) ).mul( 2 );
			const sway = layer.stone ? 0 : sin( positionLocal.x.mul( 0.5 ).add( positionLocal.z.mul( 0.3 ) ).add( breeze ) ).mul( height ).mul( 0.035 );
			material.positionNode = positionLocal.add( vec3( sway, sunk.negate(), 0 ) );
			const mesh = new THREE.InstancedMesh( geometry, material, layer.limit );
			mesh.name = layer.stone ? 'Stones' : 'Undergrowth';
			mesh.count = 0;
			mesh.frustumCulled = false;
			mesh.castShadow = mesh.receiveShadow = true;
			mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
			mesh.setColorAt( 0, color.setRGB( 1, 1, 1 ) );
			group.add( mesh );
			return mesh;

		} );
		layer.models.push( meshes );
		layer.x = Infinity;

	}

	const queue = [];
	for ( const layer of layers ) {

		layer.x = layer.z = Infinity;
		for ( const id of layer.ids ) {

			loadPlant( id ).then( buffer => {

				if ( ! disposed ) queue.push( [ layer, buffer ] );

			}, error => console.warn( 'Scatter model unavailable', error.message ) );

		}

	}

	function rebuild( layer, x, z ) {

		const { step, reach, models, stone, salt, limit } = layer;
		const n = Math.ceil( reach / step ), cx = Math.round( x / step ), cz = Math.round( z / step );
		for ( const meshes of models ) for ( const mesh of meshes ) mesh.count = 0;
		for ( let j = cz - n; j <= cz + n; j ++ ) {

			for ( let i = cx - n; i <= cx + n; i ++ ) {

				const px = ( i + 0.9 * ( hash( seed, i, j, salt ) - 0.5 ) ) * step, pz = ( j + 0.9 * ( hash( seed, i, j, salt + 1 ) - 0.5 ) ) * step;
				if ( ( px - x ) ** 2 + ( pz - z ) ** 2 > reach * reach || terrain.landingMargin( px, pz ) < 5 && px * px + pz * pz < 46 * 46 ) continue;
				const chance = hash( seed, i, j, salt + 2 );
				// Cheap rules first. Most cells stay empty.
				if ( chance > ( stone ? 0.62 : 0.42 ) ) continue;
				const biome = terrain.biomeAt( px, pz );
				const river = wet ? terrain.riverAt( px, pz ) : Infinity;
				// Plants share a species across a patch a few strides wide.
				const patch = hash( seed, i >> 2, j >> 2, salt + 3 );
				let keep, size;
				if ( stone ) {

					if ( biome === 'Ocean' || river < - 4 ) continue;
					// Floods leave cobbles along a river, and frost breaks rock
					// from bare slopes. Meadows keep only a few.
					keep = river < 9 ? 0.6 : biome === 'Forest' || biome === 'Grassland' ? 0.035 + 0.1 * Number( patch > 0.82 ) : biome === 'Beach' ? 0.05 : 0.3;
					size = 0.13 + 0.95 * hash( seed, i, j, salt + 4 ) ** 5 + 0.2 * patch;
					if ( river < 9 ) size *= 0.5;

				} else {

					if ( biome !== 'Forest' && biome !== 'Grassland' ) continue;
					if ( patch > 0.62 ) continue;
					keep = biome === 'Forest' ? 0.42 : 0.17 * ( 1 - 0.6 * ( terrain.drynessAt?.( px, pz ) ?? 0 ) );
					size = 0.6 + 0.75 * hash( seed, i, j, salt + 4 );

				}

				if ( chance > keep ) continue;
				const kind = models[ Math.floor( ( stone ? hash( seed, i, j, salt + 5 ) : patch / 0.62 ) * layer.ids.length * 0.9999 ) ];
				if ( ! kind || kind[ 0 ].count >= limit ) continue;
				const y = terrain.heightAt( px, pz );
				tip.set( stone ? 0.5 * ( hash( seed, i, j, salt + 6 ) - 0.5 ) : 0, hash( seed, i, j, salt + 7 ) * tau, stone ? 0.5 * ( hash( seed, i, j, salt + 8 ) - 0.5 ) : 0 );
				place.set( px, y - ( stone ? 0.34 * size : 0.04 ), pz );
				matrix.compose( place, turn.setFromEuler( tip ), scale.setScalar( size ) );
				const light = 0.78 + 0.4 * hash( seed, i, j, salt + 9 );
				if ( stone ) color.copy( ground ).multiplyScalar( light );
				else color.setScalar( light );
				for ( const mesh of kind ) {

					mesh.setMatrixAt( mesh.count, matrix );
					mesh.setColorAt( mesh.count ++, color );

				}

			}

		}

		for ( const meshes of models ) for ( const mesh of meshes ) {

			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;

		}

		layer.x = x;
		layer.z = z;

	}

	let revision = terrain.revision;
	function update( x, z, altitude, time, craft = null ) {

		// Unpacking takes a few milliseconds. One model per frame is enough.
		if ( queue.length ) addModel( ...queue.shift() );
		group.visible = altitude < 320;
		if ( ! group.visible ) return;
		if ( revision !== terrain.revision ) {

			revision = terrain.revision;
			for ( const layer of layers ) layer.x = Infinity;

		}

		const fx = craft ? craft.x : x, fz = craft ? craft.z : z;
		breeze.value = time * 1.3;
		observer.value.set( x, terrain.heightAt( x, z ) + altitude, z );
		focus.value.set( fx, terrain.heightAt( fx, fz ) + altitude, fz );
		// At most one layer is planted again in a frame.
		for ( const layer of layers ) {

			if ( ! layer.models.length || ( layer.x - fx ) ** 2 + ( layer.z - fz ) ** 2 < ( layer.reach * 0.06 ) ** 2 ) continue;
			rebuild( layer, fx, fz );
			break;

		}

	}

	function dispose() {

		disposed = true;
		group.removeFromParent();
		for ( const { models } of layers ) for ( const meshes of models ) for ( const mesh of meshes ) {

			mesh.geometry.dispose();
			mesh.material.map.dispose();
			mesh.material.dispose();
			mesh.dispose();

		}

	}

	return { update, dispose };

}
