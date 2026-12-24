// The orbit viewer's axes and the grid in the ecliptic plane. The view is orthographic, so to show
// their depth they get a perspective of their own; the bodies and the orbits do not, so the grid
// is a cue to depth and direction, not a ruler.
import { roundEven } from '../../lib/math.js';
import { project } from './camera.js';

/** @typedef {import('./camera.js').Projection} Projection */
/** @typedef {import('./camera.js').ScenePoint} ScenePoint */

/**
 * what is shown of them
 * @typedef {object} GridOptions
 * @property {boolean} axes
 * @property {boolean} axesLabels which show only with the axes
 * @property {boolean} grid
 * @property {number} extent AU from the Sun to the ends of the axes and to the grid's edges
 */

/**
 * straight lines of one colour
 * @typedef {object} Lines
 * @property {Float64Array} points x, y, z of both ends of each line in turn, AU
 * @property {number} width CSS pixels
 * @property {string} color `#RRGGBB`
 */

/**
 * the grid's lines
 * @typedef {Lines & { alpha: number, writesDepth: boolean }} GridLines
 *   alpha: how opaque they are, over 0 to 1;
 *   writesDepth: whether they hide what is behind them, which a faded grid must not
 */

/** what the extent's field takes, AU */
export const EXTENT_RANGE = Object.freeze({ min: 1, max: 150, decimals: 0 });

/** the least extent, AU, as on the desktop, so that the axes and the grid always have a length */
const MIN_EXTENT = 0.01;

/**
 * the perspective of the axes and the grid: the factor by which a point of the ecliptic plane is
 * drawn farther from the Sun, over 1 on the viewer's side of it and under 1 beyond. The plane is
 * seen from a distance that goes with the extent, so it is equally strong at every extent
 * @param {Projection} projection
 * @param {number} extent AU
 * @returns {(x: number, y: number) => number}
 */
function perspective({ rotation }, extent) {
	const distance = extent * 800 / 150;
	const [towardsX, towardsY] = rotation.slice(6);
	return (x, y) => distance / Math.max(1, distance - (towardsX * x + towardsY * y));
}

const NEGATIVE_COLOR = '#556B2F';
const POSITIVE_COLOR = '#FFFF00';
const AXIS_WIDTH = 1.5;
const AXIS_LABEL_COLOR = '#808080';

/** the axes from the Sun, as unit vectors in drawing order */
const AXES = Object.freeze([
	{ x: -1, y: 0, z: 0, label: 'Autumnal equinox', color: NEGATIVE_COLOR },
	{ x: 0, y: -1, z: 0, label: 'Winter solstice', color: NEGATIVE_COLOR },
	{ x: 0, y: 0, z: -1, label: 'South ecliptic pole', color: NEGATIVE_COLOR },
	{ x: 1, y: 0, z: 0, label: 'Vernal equinox', color: POSITIVE_COLOR },
	{ x: 0, y: 1, z: 0, label: 'Summer solstice', color: POSITIVE_COLOR },
	{ x: 0, y: 0, z: 1, label: 'North ecliptic pole', color: POSITIVE_COLOR }
]);

/**
 * the axes with the places of their tips; the perspective is the ecliptic plane's, so the axis of
 * the poles keeps its length
 * @param {Projection} projection
 * @param {number} extent AU
 * @returns {ReadonlyArray<{ tip: ScenePoint, label: string, color: string }>}
 */
function axesWithTips(projection, extent) {
	const length = Math.max(MIN_EXTENT, extent);
	const factor = perspective(projection, length);
	return AXES.map(({ x, y, z, label, color }) => {
		const reach = z === 0 ? length * factor(x * length, y * length) : length;
		return { tip: { x: x * reach, y: y * reach, z: z * reach }, label, color };
	});
}

/**
 * the axes' lines, one each, in drawing order; none while the axes are off
 * @param {Projection} projection
 * @param {GridOptions} options
 * @returns {ReadonlyArray<Lines>}
 */
export function axisLines(projection, { axes, extent }) {
	if (!axes) return [];
	return Object.freeze(axesWithTips(projection, extent).map(({ tip, color }) => Object.freeze({
		points: Float64Array.of(0, 0, 0, tip.x, tip.y, tip.z),
		width: AXIS_WIDTH,
		color
	})));
}

/**
 * the names of the axes' ends, each with its top left corner at its tip; none while the axes or
 * their labels are off
 * @param {Projection} projection
 * @param {GridOptions} options
 * @returns {ReadonlyArray<import('./labels.js').SceneText>}
 */
export function axisLabels(projection, { axes, axesLabels, extent }) {
	if (!axes || !axesLabels) return [];
	return Object.freeze(axesWithTips(projection, extent).map(({ tip, label }) => {
		const { x, y } = project(projection, tip);
		return Object.freeze({ text: label, x, y, align: /** @type {const} */ ('left'), font: /** @type {const} */ ('axis'), color: AXIS_LABEL_COLOR });
	}));
}

const GRID_COLOR = '#1E2864';
const GRID_WIDTH = 1;
/** the distances between the grid's lines there are, AU */
const STEPS = Object.freeze([0.1, 0.2, 0.5, 1, 2, 5, 10, 25]);

/**
 * the distance between the grid's lines, AU: the finest step that keeps them 50 px apart as the
 * tilt foreshortens them, or the coarsest there is, then finer ones while the grid has fewer than
 * 9 cells from the Sun to an edge and the lines stay 15 px apart, the tilt left out
 * @param {number} extent AU
 * @param {number} scale CSS pixels in an AU
 * @param {number} steepness how steeply the view looks at the ecliptic: 1 from a pole, 0 along it
 * @returns {number}
 */
function gridStep(extent, scale, steepness) {
	const ideal = 50 / (scale * Math.max(0.15, steepness));
	let k = STEPS.findIndex(step => step >= ideal);
	if (k < 0) k = STEPS.length - 1;
	while (k > 0 && extent / STEPS[k] < 9 && STEPS[k - 1] * scale >= 15) k -= 1;
	return STEPS[k];
}

/**
 * how opaque the grid is, 0 to 1: it fades out over the last 15° or so before the view is along
 * the ecliptic, where its lines run together, but less so the smaller it is on the canvas, and not
 * at all while it fits from top to bottom
 * @param {number} extent AU
 * @param {number} scale CSS pixels in an AU
 * @param {number} steepness as gridStep takes it
 * @param {number} halfHeight the projection's
 * @returns {number}
 */
function gridAlpha(extent, scale, steepness, halfHeight) {
	const tilted = Math.min(1, steepness * 3.86) ** 1.5;
	const large = halfHeight >= extent ? 0 : Math.min(Math.max((scale * extent / 150 - 5) / 65, 0), 1);
	return tilted + (1 - tilted) * (1 - large);
}

/**
 * the grid's lines; null while it is off or has faded out
 * @param {Projection} projection
 * @param {GridOptions} options
 * @returns {GridLines | null}
 */
export function gridLines(projection, { grid, axes, extent: wanted }) {
	if (!grid) return null;
	const { rotation, height, halfHeight } = projection;
	const extent = Math.max(MIN_EXTENT, wanted);
	const scale = height / (2 * halfHeight);
	const steepness = Math.abs(rotation[8]);
	const alpha = gridAlpha(extent, scale, steepness, halfHeight);
	if (alpha < 0.01) return null;

	const step = gridStep(extent, scale, steepness);
	const factor = perspective(projection, extent);
	/** @type {number[]} */
	const points = [];
	/** @param {number} x @param {number} y */
	const add = (x, y) => {
		const f = factor(x, y);
		points.push(f * x, f * y, 0);
	};
	const last = roundEven(2 * extent / step);
	for (let k = 0; k <= last; k++) {
		const u = -extent + k * step;
		// the lines through the Sun lie on the axes and would flicker with them
		if (axes && Math.abs(u) < 0.001 * step) continue;
		add(-extent, u);
		add(extent, u);
		add(u, -extent);
		add(u, extent);
	}
	return Object.freeze({ points: Float64Array.from(points), width: GRID_WIDTH, color: GRID_COLOR, alpha, writesDepth: alpha >= 0.99 });
}
