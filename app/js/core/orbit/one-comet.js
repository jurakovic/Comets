// The picture of one comet's orbit: the orbit viewer's scene as it opens, over that comet alone, from as
// near as shows the comet and the Sun, at the date of a clock that ticks.
import { cosd } from '../astro/math.js';
import { DATE_GRAPH_LONG } from '../format/dates.js';
import { SUN_POSITION } from './bodies.js';
import { cameraProjection, OPENING_CAMERA, project, zoomCamera } from './camera.js';
import { dateText } from './info.js';
import { frameOf } from './scene.js';
import { OPENING_STATE } from './viewer.js';

/** @typedef {import('./bodies.js').BodiesAtDate} BodiesAtDate */
/** @typedef {import('./camera.js').Camera} Camera */

const MINUTE = 60_000;

/** how far from the middle of the canvas to its edges the comet may be as the picture opens: the rest is
 * room for its name */
const REACH = 0.7;
/** the farthest Mars gets from the Sun, AU */
const MARS_DISTANCE = 1.67;

/**
 * the date of the picture for a clock that ticks each second: its whole minute, so that the picture
 * changes once a minute
 * @param {number} instant UTC milliseconds
 * @returns {number}
 */
export function pictureDate(instant) {
	return Math.floor(instant / MINUTE) * MINUTE;
}

/**
 * the camera the picture opens with: at the viewer's angles, centred on the Sun, zoomed in until the
 * comet is as far from the middle as it may be, but no closer than shows all of Mars' orbit, nor
 * farther out than the zoom goes
 * @param {BodiesAtDate} bodies the comet alone
 * @param {{ width: number, height: number }} size of the canvas, CSS pixels
 * @returns {Camera}
 */
export function openingCamera({ comets: [{ position }] }, size) {
	// at zoom 1; whatever is on the canvas goes away from its middle as the zoom grows
	const projection = cameraProjection({ ...OPENING_CAMERA, zoom: 1 }, SUN_POSITION, size);
	const { x, y } = project(projection, position);
	const across = Math.max(Math.abs(2 * x / size.width - 1), MARS_DISTANCE / projection.halfWidth);
	const down = Math.max(Math.abs(2 * y / size.height - 1), MARS_DISTANCE * cosd(OPENING_CAMERA.v) / projection.halfHeight);
	return zoomCamera(OPENING_CAMERA, REACH / Math.max(across, down) / OPENING_CAMERA.zoom);
}

/**
 * the picture from a camera: the Sun, the planets with their names, the orbits the viewer opens with,
 * the comet with its orbit, name and marker, and the date to the minute
 * @param {BodiesAtDate} bodies the comet alone, at the date
 * @param {Camera} camera
 * @param {number} date UTC milliseconds
 * @param {{ width: number, height: number }} size of the canvas, CSS pixels
 * @returns {Readonly<import('./scene.js').OrbitFrame>}
 */
export function oneCometFrame(bodies, camera, date, size) {
	const state = { ...OPENING_STATE, multiple: false, selected: bodies.comets[0].comet, camera, date };
	return frameOf(state, bodies, size, [dateText(date, DATE_GRAPH_LONG, size)]);
}
