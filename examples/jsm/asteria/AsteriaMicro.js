// Combines the procedural micro layers from ground scale down to the Planck
// length into one Three.js scene. Scale stays in JavaScript as a log10 view
// width; each layer only ever sees local coordinates near unit scale.
import * as THREE from 'three/webgpu';
import { FADE, HIGHEST, LOWEST, colourAt, descent, materials } from './AsteriaScale.js';
import { createLightLayers } from './AsteriaMicroLight.js';
import { createMatterLayers } from './AsteriaMicroMatter.js';
import { elements } from './AsteriaElements.js';

const { clamp, smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3( 0, 1, 0 );
const DEFAULT_SUN = new THREE.Vector3( 0.45, 0.82, 0.35 ).normalize();
const DEFAULT_SUN_COLOUR = new THREE.Color( 0xfff0d7 );
const SEM_BACKDROP = new THREE.Color( 0x05070b );
const QUANTUM_BACKDROP = new THREE.Color( 0x020307 );
const WHITE = new THREE.Color( 0xffffff );

const ATOM_LAYERS = new Set( [ 'atom', 'electron-cloud', 'nucleus' ] );
const NUCLEON_LAYERS = new Set( [ 'nucleon', 'quark' ] );

// Full weight inside [ bottom, top ], smoothly fading over FADE decades on
// each side so neighbouring layers always overlap without a dark seam.
function layerWeight( s, top, bottom, id ) {

	const above = 1 - smoothstep( s, top, top + FADE );
	const below = id === 'planck' || bottom <= LOWEST + 0.05 ? 1 : smoothstep( s, bottom - FADE, bottom );
	return above * below;

}

function describeAtom( Z, A, fallbackSymbol = '', fallbackName = '' ) {

	const entry = elements[ Z - 1 ];
	return {
		Z,
		A: A ?? Math.round( entry?.weight ?? Z * 2 ),
		symbol: fallbackSymbol || entry?.symbol || '',
		name: fallbackName || entry?.name || ''
	};

}

function describeNucleon( Z, A, fallbackSymbol = '', fallbackName = '' ) {

	const proton = Z > 0;
	return {
		Z: proton ? 1 : 0,
		A: A ?? 1,
		symbol: fallbackSymbol || ( proton ? 'p' : 'n' ),
		name: fallbackName || ( proton ? 'Proton' : 'Neutron' )
	};

}

export function createMicro( renderer ) {

	const scene = new THREE.Scene();
	scene.name = 'Micro descent';
	const camera = new THREE.PerspectiveCamera( 65, 1, 0.002, 200 );

	const keyLight = new THREE.DirectionalLight( 0xfff0d7, 2.2 );
	keyLight.position.copy( DEFAULT_SUN ).multiplyScalar( 10 );
	const fillLight = new THREE.HemisphereLight( 0xddeeff, 0x3a3844, 0.85 );
	scene.add( keyLight, fillLight );

	// Pre-allocated scratch objects so draw() never allocates per frame.
	const sunVec = DEFAULT_SUN.clone();
	const sunColor = DEFAULT_SUN_COLOUR.clone();
	const upVec = UP.clone();
	const toMicroUp = new THREE.Quaternion();
	const euler = new THREE.Euler( 0, 0, 0, 'YXZ' );
	const siteBackdrop = new THREE.Color( 0x262420 );
	const backdrop = new THREE.Color( 0x05070b );
	const layerFrame = {
		s: 0.5,
		dt: 0,
		time: 0,
		weight: 0,
		colour: colourAt( 0.5 ),
		pan: { x: 0, z: 0 },
		sun: sunVec,
		sunColour: sunColor,
		camera
	};

	let entries = null;
	let currentSite = null;
	let currentPlan = null;
	let scale = 0.5;
	let opaqueTop = 0.3;
	let compiled = false;
	let compilePromise = null;
	let hasDrawn = false;
	let lastExternalPan = null;

	let atomTarget = describeAtom( 8, 16, 'O', 'Oxygen' );
	let nucleonTarget = describeNucleon( 1, 1, 'p', 'Proton' );

	function isOpaque() {

		return Boolean( entries && scale <= opaqueTop );

	}

	function setScale( next ) {

		if ( ! Number.isFinite( next ) ) return;
		scale = clamp( next, LOWEST, HIGHEST );

	}

	// Build a shallow plan variant when pick() steers the dive toward another
	// atom or nucleon, updating only deeper layers that are still hidden.
	function propagateTarget( layerSet, nextTarget ) {

		if ( ! entries || ! currentPlan || ! currentSite ) return;
		const steps = currentPlan.steps ? currentPlan.steps.map( step =>
			layerSet.has( step.id ) ? { ...step, ...nextTarget } : step
		) : [];
		const nextPlan = { ...currentPlan, steps, target: { Z: nextTarget.Z, A: nextTarget.A } };
		if ( layerSet === ATOM_LAYERS ) currentPlan = nextPlan;

		for ( const entry of entries ) {

			if ( ! layerSet.has( entry.layer.id ) || entry.wasVisible ) continue;
			entry.layer.setSite( currentSite, nextPlan );

		}

	}

	function activeStep() {

		const steps = currentPlan?.steps;
		if ( ! steps?.length ) return null;
		for ( const step of steps ) {

			if ( scale <= step.top && scale >= step.bottom ) return step;

		}

		return scale > steps[ 0 ].top ? steps[ 0 ] : steps[ steps.length - 1 ];

	}

	function updateBackdrop( col ) {

		// Darken the site's ground colour behind the light-microscope layers,
		// then crossfade to dark SEM grey and near-black below visible light.
		const [ kr, kg, kb ] = col.keep;
		backdrop.setRGB(
			siteBackdrop.r * kr,
			siteBackdrop.g * kg,
			siteBackdrop.b * kb
		);
		backdrop.lerp( SEM_BACKDROP, col.grey );
		const deep = Math.max( col.labels, smoothstep( - scale, 6.2, 8.2 ) );
		backdrop.lerp( QUANTUM_BACKDROP, deep );

	}

	function syncLighting( col ) {

		keyLight.position.copy( sunVec ).multiplyScalar( 10 );
		// Keep starlight tints in true-colour views, then settle to neutral
		// white once colour becomes SEM greyscale or scientific labels.
		const neutral = Math.max( col.grey, col.labels );
		keyLight.color.copy( sunColor ).lerp( WHITE, neutral );
		keyLight.intensity = 2.2 * ( 1 - 0.35 * neutral );
		fillLight.intensity = 0.85 * ( 1 - 0.3 * neutral );

	}

	function prepare( site ) {

		currentSite = site;
		currentPlan = descent( site );

		const atomStep = currentPlan.steps?.find( step => step.id === 'atom' );
		const initialZ = currentPlan.target?.Z ?? atomStep?.Z ?? 8;
		const initialA = currentPlan.target?.A ?? atomStep?.A;
		atomTarget = describeAtom( initialZ, initialA, atomStep?.symbol, atomStep?.name );
		nucleonTarget = describeNucleon( 1, 1, 'p', 'Proton' );

		const baseHex = site?.groundColour || materials?.[ currentPlan.material ]?.colour || '#666055';
		siteBackdrop.set( baseHex ).multiplyScalar( 0.35 );

		if ( ! entries ) {

			const built = [
				...createLightLayers( { site, plan: currentPlan } ),
				...createMatterLayers( { site, plan: currentPlan } )
			];
			entries = built.map( layer => {

				scene.add( layer.group );
				return {
					layer,
					pan: { x: 0, z: 0 },
					wasVisible: false
				};

			} );

		}

		const surfaceEntry = entries.find( e => e.layer.id === 'surface' );
		const surfaceTop = surfaceEntry?.layer.top ?? 0.5;
		opaqueTop = Math.min( 0.3, surfaceTop );

		for ( const entry of entries ) {

			entry.pan.x = 0;
			entry.pan.z = 0;
			entry.wasVisible = false;
			entry.layer.setSite( site, currentPlan );

		}

		lastExternalPan = null;
		hasDrawn = false;

		if ( compiled || ! renderer?.compileAsync ) return Promise.resolve();
		if ( compilePromise ) return compilePromise;

		// Prime every layer with finite uniforms and keep all groups visible
		// while compileAsync walks the scene so no shader compiles on Shrink.
		camera.aspect = renderer.domElement ? renderer.domElement.width / Math.max( 1, renderer.domElement.height ) : 1;
		camera.position.set( 0, 0.7, 0.7 );
		camera.lookAt( 0, 0, 0 );
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();

		for ( const entry of entries ) {

			const { layer } = entry;
			const mid = Number.isFinite( layer.unitLog ) ? layer.unitLog : ( layer.top + layer.bottom ) * 0.5;
			layer.group.visible = true;
			layer.group.scale.setScalar( 1 );
			layerFrame.s = mid;
			layerFrame.dt = 0;
			layerFrame.time = 0;
			layerFrame.weight = 1;
			layerFrame.colour = colourAt( mid );
			layerFrame.pan = entry.pan;
			layerFrame.sun = sunVec;
			layerFrame.sunColour = sunColor;
			layerFrame.camera = camera;
			layer.update( layerFrame );

		}

		scene.updateMatrixWorld( true );

		compilePromise = Promise.resolve( renderer.compileAsync( scene, camera ) ).then( () => {

			compiled = true;

		} ).finally( () => {

			compilePromise = null;
			if ( ! hasDrawn && entries ) {

				for ( const entry of entries ) entry.layer.group.visible = false;

			}

		} );
		return compilePromise;

	}

	function draw( targetRenderer, frame = {} ) {

		if ( ! entries ) return;
		const activeRenderer = targetRenderer || renderer;
		if ( ! activeRenderer ) return;

		hasDrawn = true;
		if ( Number.isFinite( frame.s ) ) setScale( frame.s );

		const dt = frame.dt ?? 0;
		const time = frame.time ?? 0;
		const col = colourAt( scale );

		// Turn the planet's sun direction into micro scene space (+Y up at site).
		const hasUp = Boolean( frame.up );
		if ( hasUp ) {

			upVec.copy( frame.up ).normalize();
			toMicroUp.setFromUnitVectors( upVec, UP );

		}

		if ( frame.sun ) {

			sunVec.copy( frame.sun );
			if ( hasUp ) sunVec.applyQuaternion( toMicroUp );
			sunVec.normalize();

		} else {

			sunVec.copy( DEFAULT_SUN );

		}

		if ( frame.sunColour ) sunColor.copy( frame.sunColour );
		else sunColor.copy( DEFAULT_SUN_COLOUR );

		syncLighting( col );

		// Keep one micro-scene unit equal to the view width at the origin.
		const dom = activeRenderer.domElement;
		const aspect = frame.camera?.aspect ?? ( dom ? dom.width / Math.max( 1, dom.height ) : camera.aspect );
		camera.aspect = Math.max( 0.25, aspect );
		if ( Number.isFinite( frame.fov ) ) camera.fov = frame.fov;
		else if ( Number.isFinite( frame.camera?.fov ) ) camera.fov = frame.camera.fov;

		const halfFov = THREE.MathUtils.degToRad( camera.fov * 0.5 );
		const viewDistance = 1 / ( 2 * Math.tan( halfFov ) * camera.aspect );

		const sourceQuat = frame.quaternion || frame.camera?.quaternion;
		if ( sourceQuat ) {

			camera.quaternion.copy( sourceQuat );
			if ( hasUp ) camera.quaternion.premultiply( toMicroUp );
			camera.position.set( 0, 0, viewDistance ).applyQuaternion( camera.quaternion );

		} else if ( Number.isFinite( frame.yaw ) || Number.isFinite( frame.pitch ) ) {

			euler.set( frame.pitch ?? - 1.0, - ( frame.yaw ?? 0 ), 0, 'YXZ' );
			camera.quaternion.setFromEuler( euler );
			camera.position.set( 0, 0, viewDistance ).applyQuaternion( camera.quaternion );

		}

		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();

		// Pan delta in view widths for this frame.
		let driftX = 0, driftZ = 0;
		if ( frame.drift ) {

			driftX = frame.drift.x ?? 0;
			driftZ = frame.drift.z ?? 0;

		} else if ( frame.pan ) {

			if ( lastExternalPan ) {

				driftX = ( frame.pan.x ?? 0 ) - lastExternalPan.x;
				driftZ = ( frame.pan.z ?? 0 ) - lastExternalPan.z;

			} else {

				lastExternalPan = { x: 0, z: 0 };

			}

			lastExternalPan.x = frame.pan.x ?? 0;
			lastExternalPan.z = frame.pan.z ?? 0;

		}

		let visibleCount = 0;

		for ( const entry of entries ) {

			const { layer } = entry;
			const weight = layerWeight( scale, layer.top, layer.bottom, layer.id );
			if ( weight <= 0 ) {

				layer.group.visible = false;
				entry.wasVisible = false;
				continue;

			}

			visibleCount ++;
			layer.group.visible = true;

			// Anchor each layer's local pan when it fades in so GPU numbers
			// stay near zero regardless of how far the player drifted earlier.
			if ( ! entry.wasVisible ) {

				entry.pan.x = 0;
				entry.pan.z = 0;
				entry.wasVisible = true;

			}

			if ( driftX !== 0 || driftZ !== 0 ) {

				const unitsPerView = Math.pow( 10, scale - layer.unitLog );
				entry.pan.x += driftX * unitsPerView;
				entry.pan.z += driftZ * unitsPerView;

			}

			layer.group.scale.setScalar( Math.pow( 10, layer.unitLog - scale ) );

			layerFrame.s = scale;
			layerFrame.dt = dt;
			layerFrame.time = time;
			layerFrame.weight = weight;
			layerFrame.colour = col;
			layerFrame.pan = entry.pan;
			layerFrame.sun = sunVec;
			layerFrame.sunColour = sunColor;
			layerFrame.camera = camera;

			layer.update( layerFrame );

			if ( typeof layer.pick === 'function' && weight > 0.35 ) {

				const picked = layer.pick( layerFrame );
				if ( picked && Number.isFinite( picked.Z ) ) {

					if ( layer.id === 'nucleus' ) {

						const next = describeNucleon( picked.Z, picked.A, picked.symbol, picked.name );
						if ( next.Z !== nucleonTarget.Z || next.A !== nucleonTarget.A ) {

							nucleonTarget = next;
							propagateTarget( NUCLEON_LAYERS, next );

						}

					} else {

						const next = describeAtom( picked.Z, picked.A, picked.symbol, picked.name );
						if ( next.Z !== atomTarget.Z || next.A !== atomTarget.A ) {

							atomTarget = next;
							propagateTarget( ATOM_LAYERS, next );

						}

					}

				}

			}

		}

		const opaque = isOpaque();
		if ( ! opaque && visibleCount === 0 ) return;

		const previousAutoClear = activeRenderer.autoClear;
		if ( opaque ) {

			updateBackdrop( col );
			scene.background = backdrop;
			activeRenderer.autoClear = true;
			try {

				activeRenderer.render( scene, camera );

			} finally {

				activeRenderer.autoClear = previousAutoClear;

			}

		} else {

			scene.background = null;
			activeRenderer.autoClear = false;
			try {

				activeRenderer.clearDepth();
				activeRenderer.render( scene, camera );

			} finally {

				activeRenderer.autoClear = previousAutoClear;

			}

		}

	}

	function dispose() {

		if ( entries ) {

			for ( const { layer } of entries ) {

				layer.group.removeFromParent();
				layer.dispose();

			}

			entries = null;

		}

		scene.clear();
		compiled = false;
		compilePromise = null;
		hasDrawn = false;
		currentSite = null;
		currentPlan = null;

	}

	return {
		prepare,
		draw,
		setScale,
		camera,
		scene,
		dispose,
		get s() {

			return scale;

		},
		set s( value ) {

			setScale( value );

		},
		get opaque() {

			return isOpaque();

		},
		get target() {

			return scale < - 14.2 ? nucleonTarget : atomTarget;

		},
		get atom() {

			return atomTarget;

		},
		get plan() {

			return currentPlan;

		},
		get step() {

			return activeStep();

		}
	};

}
