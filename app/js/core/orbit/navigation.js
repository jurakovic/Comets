// How the pointer, the wheel and the keys held down move the orbit viewer's camera.
import { turnCamera, zoomCamera } from './camera.js';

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

/** degrees a second a held key turns or tilts the camera by, and what one zooms by in a second */
const HELD_TURN = 60;
const HELD_ZOOM = 2.5;
/** the most of a frame's time that counts, ms: a stall costs movement, never a jump */
const LONGEST_FRAME = 100;

/**
 * which way a held key moves the camera: 1 or -1 for its turn, its tilt or its zoom, 0 for the others
 * @typedef {{ h: number, v: number, zoom: number }} CameraMove
 */

/** @param {number} h @param {number} v @param {number} zoom @returns {CameraMove} */
const move = (h, v, zoom) => Object.freeze({ h, v, zoom });

export const CAMERA_MOVES = Object.freeze({
	left: move(1, 0, 0), right: move(-1, 0, 0), up: move(0, 1, 0), down: move(0, -1, 0), in: move(0, 0, 1), out: move(0, 0, -1)
});

/**
 * the camera after a frame with keys held, which move it together; two keys of the same move count
 * once, and opposite ones cancel out
 * @param {Camera} camera
 * @param {Iterable<CameraMove>} moves of CAMERA_MOVES
 * @param {number} elapsed since the frame before, ms
 * @returns {Camera}
 */
export function moveCamera(camera, moves, elapsed) {
	const seconds = Math.min(elapsed, LONGEST_FRAME) / 1000;
	let [h, v, zoom] = [0, 0, 0];
	for (const held of new Set(moves)) {
		h += held.h;
		v += held.v;
		zoom += held.zoom;
	}
	return zoomCamera(turnCamera(camera, h * HELD_TURN * seconds, v * HELD_TURN * seconds), HELD_ZOOM ** (zoom * seconds));
}
