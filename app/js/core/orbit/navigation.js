// How the pointer and the wheel move the orbit viewer's camera.
import { turnCamera } from './camera.js';

/** @typedef {import('./camera.js').Camera} Camera */

/** degrees the camera turns and tilts for each CSS pixel of a drag */
const DRAG_TURN = 0.5;
const DRAG_TILT = 0.4;

/** what a notch of the wheel zooms by, and the pixels it is worth where the wheel moves in pixels */
const NOTCH_ZOOM = 1.15;
const NOTCH_PIXELS = 100;

/**
 * the camera after a drag, which the scene follows
 * @param {Camera} camera
 * @param {number} dx CSS pixels to the right
 * @param {number} dy CSS pixels down
 * @returns {Camera}
 */
export function dragCamera(camera, dx, dy) {
	return turnCamera(camera, -dx * DRAG_TURN, -dy * DRAG_TILT);
}

/**
 * what a turn of the wheel zooms by
 * @param {number} delta the wheel event's, over 0 towards the user, which zooms out
 * @param {boolean} inPixels whether the delta is in pixels, as fine as a touchpad has it; otherwise an
 *   event is a notch, whatever its lines or pages
 * @returns {number} the factor of zoomCamera
 */
export function wheelZoom(delta, inPixels) {
	return NOTCH_ZOOM ** -(inPixels ? delta / NOTCH_PIXELS : Math.sign(delta));
}
