// A comet's orbit beside its details: the orbit viewer's canvas over that comet alone, which the pointer
// turns and zooms, with a link to the Orbit viewer over it. What it shows is core/orbit/one-comet.js.
// INTERNALS.md, Views.
import { bodiesOver } from '../../../core/orbit/bodies.js';
import { OPENING_CAMERA, zoomCamera } from '../../../core/orbit/camera.js';
import { dragCamera } from '../../../core/orbit/navigation.js';
import { oneCometFrame, openingCamera, pictureDate } from '../../../core/orbit/one-comet.js';
import { instantToJd } from '../../../core/time/julian.js';
import { el } from '../../dom.js';
import { createOrbitCanvas } from '../orbit/orbit-canvas.js';
import { followPointer } from '../orbit/pointer-input.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../core/orbit/camera.js').Camera} Camera */

/**
 * @typedef {object} CometOrbit
 * @property {HTMLElement} element fills the box its owner gives it
 * @property {(comet: Comet | null) => void} show another comet's orbit, from the camera it opens with;
 *   the same record keeps the user's
 * @property {(instant: number) => void} setDate the date of a clock, which may tick: the picture is
 *   drawn again once its minute changes
 */

/**
 * @param {string} viewer the Orbit viewer's route
 * @returns {CometOrbit}
 */
export function createCometOrbit(viewer) {
	/** @type {Comet | null} */
	let comet = null;
	/** the date of the picture; null until the clock has given one @type {number | null} */
	let date = null;
	/** the camera once the user has turned or zoomed it; null for the one the picture opens with, which
	 * goes with the date and the canvas' size @type {Camera | null} */
	let moved = null;
	/** the last frame's camera @type {Camera} */
	let shown = OPENING_CAMERA;
	/** where the bodies of the last frame were @type {import('../../../core/orbit/bodies.js').BodiesAtDate | null} */
	let bodies = null;

	const canvas = createOrbitCanvas(size => {
		if (!comet || date === null) return null;
		bodies = bodiesOver(bodies, [comet], instantToJd(date));
		shown = moved ?? openingCamera(bodies, size);
		return oneCometFrame(bodies, shown, date, size);
	}, { label: 'Orbit', keys: false });

	/** @param {Camera | null} camera the user's, or null for the one the picture opens with */
	function look(camera) {
		moved = camera;
		canvas.draw();
	}

	if (canvas.interactive) {
		followPointer(canvas.element, {
			onDrag: (dx, dy) => look(dragCamera(shown, dx, dy)),
			onZoom: factor => look(zoomCamera(shown, factor)),
			onClick() {},
			onDoubleClick: () => look(null)
		});
	}

	return Object.freeze({
		element: el('section', { class: 'comet-orbit', 'aria-label': 'Orbit' },
			canvas.element, el('a', { class: 'button comet-orbit__viewer', href: viewer }, 'Orbit viewer')),
		show(/** @type {Comet | null} */ next) {
			if (next === comet) return;
			comet = next;
			canvas.setOrbits(comet ? [comet] : []);
			look(null);
		},
		setDate(/** @type {number} */ instant) {
			const next = pictureDate(instant);
			if (next === date) return;
			date = next;
			canvas.draw();
		}
	});
}
