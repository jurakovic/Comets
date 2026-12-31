// The orbit viewer's scene: all that is drawn for a state of the viewer on a canvas of a size.
import { bodyDots } from './bodies.js';
import { cameraProjection } from './camera.js';
import { centerPosition } from './center.js';
import { axisLabels, axisLines, gridLines } from './grid.js';
import { infoTexts } from './info.js';
import { bodyLabels } from './labels.js';
import { cometMarkers } from './markers.js';
import { cometOrbits, planetOrbits } from './orbits.js';

/**
 * what is drawn at one moment under the texts: the grid, the orbits and the axes in this order, of
 * which the later shows at the same depth, then the dots and the markers together, by the depth of
 * their bodies
 * @typedef {object} OrbitScene
 * @property {number} jd
 * @property {import('./camera.js').Projection} projection
 * @property {import('./grid.js').GridLines | null} grid
 * @property {ReadonlyArray<import('./orbits.js').PlanetOrbit>} planetOrbits
 * @property {ReadonlyArray<import('./orbits.js').CometOrbit>} cometOrbits
 * @property {ReadonlyArray<import('./grid.js').Lines>} axes
 * @property {ReadonlyArray<import('./bodies.js').Dot>} dots
 * @property {ReadonlyArray<import('./markers.js').Marker>} markers
 */

/**
 * the scene with the texts over it, in drawing order: the names of the axes' ends, the bodies' names,
 * the info texts
 * @typedef {OrbitScene & { texts: ReadonlyArray<import('./labels.js').SceneText> }} OrbitFrame
 */

/**
 * what of the viewer's state a scene is drawn for: its comets are the bodies'
 * @typedef {Omit<import('./viewer.js').ViewerState, 'list' | 'comets'>} SceneState
 */

/**
 * @param {SceneState} state
 * @param {import('./bodies.js').BodiesAtDate} bodies at the state's sceneDate, the comets loaded
 * @param {{ width: number, height: number }} size of the canvas, CSS pixels
 * @param {ReadonlyArray<import('./labels.js').SceneText>} [info] the texts at the canvas' edges, where
 *   they are not the viewer's
 * @returns {Readonly<OrbitFrame>}
 */
export function frameOf(state, bodies, size, info = infoTexts(bodies, size, state)) {
	const projection = cameraProjection(state.camera, centerPosition(state.center, bodies), size);
	const options = { ...state, zoom: state.camera.zoom };
	return Object.freeze({
		jd: bodies.jd,
		projection,
		grid: gridLines(projection, state),
		planetOrbits: planetOrbits(options),
		cometOrbits: cometOrbits(bodies, state),
		axes: axisLines(projection, state),
		dots: bodyDots(bodies, options),
		markers: cometMarkers(bodies, state),
		texts: Object.freeze([
			...axisLabels(projection, state),
			...bodyLabels(bodies, projection, options),
			...info
		])
	});
}
