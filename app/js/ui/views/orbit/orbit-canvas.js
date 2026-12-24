// The orbit viewer's canvas: the scene its owner gives, drawn in the screen's own pixels and again
// when its size or the device pixel ratio changes, or a message where the browser cannot draw it.
// INTERNALS.md, How the UI is written.
import { followSize } from '../../device-pixels.js';
import { el } from '../../dom.js';
import { createWebGlRenderer } from './webgl-renderer.js';

/**
 * it lives as long as the page, as the views do
 * @typedef {object} OrbitCanvas
 * @property {HTMLElement} element fills the box its owner gives it
 * @property {(comets: ReadonlyArray<import('../../../core/comets/comet.js').Comet>) => void} setOrbits
 *   the comets loaded, before a frame has the orbit of one
 * @property {() => void} draw asks for the frame and draws it, at once; nothing while hidden, since
 *   the canvas draws itself when it shows
 */

/** what shows in the canvas' place without WebGL2 */
const NO_WEBGL2 = 'The orbit viewer needs WebGL2, which this browser does not support or has turned off.';

/**
 * @param {(size: { width: number, height: number }) => import('./webgl-renderer.js').OrbitFrame} frameAt
 *   the frame to draw on a canvas of a size in CSS pixels
 * @returns {OrbitCanvas}
 */
export function createOrbitCanvas(frameAt) {
	const canvas = el('canvas', { class: 'orbit-canvas__canvas', role: 'img', 'aria-label': 'Orbit viewer' });
	const renderer = createWebGlRenderer(canvas, draw);
	if (!renderer) {
		return {
			element: el('div', { class: 'orbit-canvas' }, el('p', { class: 'orbit-canvas__message' }, NO_WEBGL2)),
			setOrbits() {},
			draw() {}
		};
	}
	const element = el('div', { class: 'orbit-canvas' }, canvas);
	const { resize, setOrbits, draw: drawFrame } = renderer;
	/** the canvas' in CSS pixels; null while it is hidden @type {{ width: number, height: number } | null} */
	let size = null;

	function draw() {
		if (size) drawFrame(frameAt(size));
	}

	followSize(element, changed => {
		size = resize(changed);
		draw();
	});
	return { element, setOrbits, draw };
}
