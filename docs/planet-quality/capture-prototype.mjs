// Capture the one-planet prototype at the audit's altitudes, with GPU timings.
//
//   node docs/planet-quality/capture-prototype.mjs [--only terra,rust]
//
// Needs a WebGPU browser. GPU timings are only fair when nothing else is using the GPU.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = resolve( fileURLToPath( new URL( '../../', import.meta.url ) ) );
const out = join( root, 'docs/planet-quality/captures/prototype/' );
const only = process.argv.includes( '--only' ) ? process.argv[ process.argv.indexOf( '--only' ) + 1 ].split( ',' ) : null;

// One coast, range or crater field on each world. Found with the CPU height function.
export const sites = {
	terra: { lat: - 28.033, lon: - 130.840, heading: 45, sun: [ - 11.2, - 185.8 ] },
	rust: { lat: 43.404, lon: 130.919, heading: 0, sun: [ 17.4, 75.9 ] },
	selene: { lat: 26.874, lon: - 43.902, heading: 270, sun: [ 10.7, - 98.9 ] },
	rime: { lat: - 36.370, lon: 153.107, heading: 0, sun: [ - 14.5, 98.1 ] }
};

// Altitudes in metres above the ground and camera pitch in degrees, as in the audit.
export const stages = [
	[ 'space', 0, - 90 ], [ 'orbit', 450000, - 30 ], [ '100km', 100000, - 22 ], [ '30km', 30000, - 18 ],
	[ '10km', 10000, - 15 ], [ '3km', 3000, - 13 ], [ '300m', 300, - 9 ], [ 'ground', 1.7, 2 ]
];

const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer( ( request, response ) => {

	const file = resolve( root, '.' + decodeURIComponent( new URL( request.url, 'http://localhost' ).pathname ) );
	if ( ! file.startsWith( root ) || ! existsSync( file ) || statSync( file ).isDirectory() ) return response.writeHead( 404 ).end();
	response.writeHead( 200, { 'content-type': types[ extname( file ) ] || 'application/octet-stream' } );
	createReadStream( file ).pipe( response );

} );
await new Promise( done => server.listen( 0, '127.0.0.1', done ) );
await mkdir( out, { recursive: true } );
const browser = await puppeteer.launch( { channel: process.env.CHROME_BIN ? undefined : 'chrome', executablePath: process.env.CHROME_BIN, headless: true, args: [ '--enable-unsafe-webgpu', '--enable-webgpu-developer-features' ] } );
const report = existsSync( out + 'prototype.json' ) ? JSON.parse( await readFile( out + 'prototype.json', 'utf8' ) ) : {};

try {

	const page = await browser.newPage();
	await page.setViewport( { width: 1440, height: 900 } );
	page.on( 'pageerror', error => console.error( 'PAGE', error.message.slice( 0, 400 ) ) );
	for ( const [ name, site ] of Object.entries( sites ) ) {

		if ( only && ! only.includes( name ) ) continue;
		await page.goto( `http://127.0.0.1:${ server.address().port }/examples/webgpu_planet_tiles.html?benchmark&clean&world=${ name }` );
		await page.waitForFunction( () => !! window.proto, { timeout: 120000 } );
		const result = report[ name ] = { stages: {} };
		for ( const [ stage, altitude, pitch ] of stages ) {

			result.stages[ stage ] = await page.evaluate( async ( site, altitude, pitch ) => {

				const p = window.proto;
				Object.assign( p.pose, { lat: site.lat, lon: site.lon, heading: altitude ? site.heading : 0, pitch, sunLat: site.sun[ 0 ], sunLon: site.sun[ 1 ] + ( altitude ? 0 : 20 ),
					agl: altitude > 0, altitude: altitude || 1.8 * p.world.radius, fov: altitude ? 60 : 45 } );
				await p.settle();
				const t = await p.profile();
				p.render();
				await p.renderer.backend.device.queue.onSubmittedWorkDone();
				return t;

			}, site, altitude, pitch );
			await page.screenshot( { path: out + name + '-' + stage + '.jpg', type: 'jpeg', quality: 80 } );

		}

		result.verify = await page.evaluate( async () => [ await window.proto.verify( 6 ), await window.proto.verify( 12 ), await window.proto.verify() ] );
		await writeFile( out + 'prototype.json', JSON.stringify( report, null, '\t' ) );
		console.log( name, JSON.stringify( result.verify ) );

	}

	// One picture of every world at every altitude.
	const names = Object.keys( sites ).filter( name => existsSync( out + name + '-ground.jpg' ) );
	const cells = await Promise.all( names.flatMap( name => stages.map( async ( [ stage ] ) =>
		`<img src="data:image/jpeg;base64,${ ( await readFile( out + name + '-' + stage + '.jpg' ) ).toString( 'base64' ) }">` ) ) );
	await page.setViewport( { width: 2400, height: 40 + names.length * 190 } );
	await page.setContent( `<style>body{margin:0;background:#0b0f14;color:#cdd8e4;font:15px system-ui}div{display:grid;grid-template-columns:repeat(8,300px)}b{padding:9px;font-weight:500}img{width:298px;height:188px}</style>
		<div>${ stages.map( ( [ stage ] ) => `<b>${ stage }</b>` ).join( '' ) }${ cells.join( '' ) }</div>` );
	await page.screenshot( { path: out + '../prototype-grid.jpg', type: 'jpeg', quality: 82 } );

} finally {

	await browser.close();
	server.close();

}
