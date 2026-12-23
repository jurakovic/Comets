// The orbit viewer's camera: its angles and zoom, and the orthographic projection that puts the
// scene on the canvas.
import { cosd, rev, sind, tand } from '../astro/math.js';

/**
 * a place in the scene: heliocentric, ecliptic of date, AU
 * @typedef {{ x: number, y: number, z: number }} ScenePoint
 */

/**
 * @typedef {object} Camera
 * @property {number} h the turn about the ecliptic pole, degrees in [0, 360)
 * @property {number} v the tilt, degrees in [0, 360): 0 looks straight down from the north
 *   ecliptic pole, 90 along the ecliptic
 * @property {number} zoom MIN_ZOOM to MAX_ZOOM
 */

/**
 * the scene as a camera sees it on a canvas
 * @typedef {object} Projection
 * @property {import('../astro/orbit-sampling.js').Matrix3} rotation from the scene's axes to the
 *   camera's: its rows point right and up on the canvas, and towards the viewer
 * @property {ScenePoint} target what the camera looks at, in the middle of the canvas
 * @property {number} halfWidth AU from the middle of the canvas to its sides
 * @property {number} halfHeight AU from the middle of the canvas to its top and bottom
 * @property {number} halfDepth AU before and behind the target within which nothing is clipped
 * @property {number} width of the canvas, CSS pixels
 * @property {number} height
 */

/**
 * a point of the scene on the canvas
 * @typedef {object} CanvasPoint
 * @property {number} x CSS pixels from the left
 * @property {number} y CSS pixels from the top
 * @property {number} depth AU from the target towards the viewer: the larger is the nearer
 */

export const MIN_ZOOM = 1.5;
export const MAX_ZOOM = 5000;

/** the camera the viewer opens with */
export const OPENING_CAMERA = Object.freeze({ h: 15, v: 70, zoom: 100 });

/** AU from the camera to its target at zoom 1; only the scale and the depth range come from it */
const DISTANCE = 1800;
/** half the field of view at that distance, degrees */
const HALF_FIELD = 22.5;
/** AU of depth beyond the camera's distance: orbits are drawn as far as 500 AU out */
const EXTRA_DEPTH = 500;

/**
 * an angle in [0, 360); taken twice, since rev rounds a tiny negative angle up to 360 itself
 * @param {number} angle degrees
 */
const wrap = angle => rev(rev(angle));

/**
 * the camera turned by angles, degrees
 * @param {Camera} camera
 * @param {number} dh
 * @param {number} dv
 * @returns {Camera}
 */
export function turnCamera({ h, v, zoom }, dh, dv) {
	return Object.freeze({ h: wrap(h + dh), v: wrap(v + dv), zoom });
}

/**
 * the camera zoomed by a factor, over 1 to zoom in, as far as the zoom goes
 * @param {Camera} camera
 * @param {number} factor
 * @returns {Camera}
 */
export function zoomCamera({ h, v, zoom }, factor) {
	return Object.freeze({ h, v, zoom: Math.min(Math.max(zoom * factor, MIN_ZOOM), MAX_ZOOM) });
}

/**
 * the projection of a camera on a canvas; it is orthographic, so the scale is the same at every
 * depth
 * @param {Camera} camera
 * @param {ScenePoint} target
 * @param {{ width: number, height: number }} size of the canvas, CSS pixels
 * @returns {Projection}
 */
export function cameraProjection({ h, v, zoom }, target, { width, height }) {
	const ch = cosd(h), sh = sind(h), cv = cosd(v), sv = sind(v);
	const distance = DISTANCE / zoom;
	const halfHeight = distance * tand(HALF_FIELD);
	return Object.freeze({
		rotation: Object.freeze(/** @type {const} */ ([
			ch, sh, 0,
			-cv * sh, cv * ch, sv,
			sv * sh, -sv * ch, cv
		])),
		target,
		// a canvas without a size is taken as square, as on the desktop
		halfWidth: halfHeight * (width > 0 && height > 0 ? width / height : 1),
		halfHeight,
		halfDepth: distance + EXTRA_DEPTH,
		width,
		height
	});
}

/**
 * where a point of the scene is on the canvas
 * @param {Projection} projection
 * @param {ScenePoint} point
 * @returns {CanvasPoint}
 */
export function project({ rotation, target, halfWidth, halfHeight, width, height }, point) {
	const x = point.x - target.x, y = point.y - target.y, z = point.z - target.z;
	const [rx, ry, rz, ux, uy, uz, tx, ty, tz] = rotation;
	return {
		x: ((rx * x + ry * y + rz * z) / halfWidth + 1) / 2 * width,
		y: (1 - (ux * x + uy * y + uz * z) / halfHeight) / 2 * height,
		depth: tx * x + ty * y + tz * z
	};
}
