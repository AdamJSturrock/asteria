// Ship the same unbundled import map in development and static deployments.
import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';

await rm( 'dist', { force: true, recursive: true } );
await mkdir( 'dist/build', { recursive: true } );
for ( const dir of [ 'jsm', 'models', 'textures', 'sounds' ] ) {

	await cp( 'examples/' + dir, 'dist/' + dir, { recursive: true } );

}

for ( const file of [ 'three.core.js', 'three.nodes.js', 'three.webgpu.js', 'three.tsl.js' ] ) {

	await cp( 'node_modules/three/build/' + file, 'dist/build/' + file );

}

const page = await readFile( 'examples/webgpu_lights_galaxy.html', 'utf8' );
await writeFile( 'dist/index.html', page.replaceAll( '../build/', './build/' ) );
await cp( 'LICENSE', 'dist/LICENSE' );
await cp( 'notices', 'dist/notices', { recursive: true } );
