import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertClose } from '../../../helpers/vectors.js';
import { cameraProjection } from '../../../../app/js/core/orbit/camera.js';
import { axisLabels, axisLines, gridLines } from '../../../../app/js/core/orbit/grid.js';

const SUN = { x: 0, y: 0, z: 0 };

/**
 * on a canvas 800 px high: 53.65 px to an AU at zoom 100, 7.46 AU from the middle to the top
 * @param {number} h
 * @param {number} v
 * @param {number} zoom
 */
const view = (h, v, zoom) => cameraProjection({ h, v, zoom }, SUN, { width: 1200, height: 800 });

const TOP = view(0, 0, 100);

/** @type {Parameters<typeof gridLines>[1]} */
const OPTIONS = Object.freeze({ axes: false, axesLabels: false, grid: true, extent: 150 });

/** the grid's lines, of which there must be some @param {ReturnType<typeof view>} projection @param {Partial<typeof OPTIONS>} [options] */
function grid(projection, options) {
	const lines = gridLines(projection, { ...OPTIONS, ...options });
	assert.ok(lines);
	return lines;
}

/** where the grid's lines cross an axis, from above, where the perspective changes nothing @param {number} zoom @param {Partial<typeof OPTIONS>} options */
function places(zoom, options) {
	const { points } = grid(view(0, 0, zoom), options);
	// two lines at a time, four points
	return Array.from({ length: points.length / 12 }, (_, k) => points[12 * k + 1]);
}

/** the distance between the grid's lines @param {number} zoom @param {number} extent */
function step(zoom, extent) {
	const [first, second] = places(zoom, { extent });
	return Number((second - first).toPrecision(12));
}

/** @param {ReadonlyArray<number> | Float64Array} actual @param {ReadonlyArray<number>} expected @param {string} what */
function assertNumbers(actual, expected, what) {
	assert.equal(actual.length, expected.length, `${what}: how many`);
	expected.forEach((value, k) => assertClose(actual[k], value, 1e-9, `${what} ${k}`));
}

test('the axes from above: from the Sun to the extent, the negative ends first, each in its colour', () => {
	const lines = axisLines(TOP, { ...OPTIONS, axes: true, extent: 5 });
	const [olive, yellow] = ['#556B2F', '#FFFF00'];
	assert.deepEqual(lines.map(({ points, width, color }) => [[...points].slice(0, 3), [...points].slice(3), width, color]), [
		[[0, 0, 0], [-5, 0, 0], 1.5, olive],
		[[0, 0, 0], [0, -5, 0], 1.5, olive],
		[[0, 0, 0], [0, 0, -5], 1.5, olive],
		[[0, 0, 0], [5, 0, 0], 1.5, yellow],
		[[0, 0, 0], [0, 5, 0], 1.5, yellow],
		[[0, 0, 0], [0, 0, 5], 1.5, yellow]
	]);
	assert.deepEqual(axisLines(TOP, { ...OPTIONS, axes: false }), []);
	// an extent that is nothing is still one
	assert.equal(axisLines(TOP, { ...OPTIONS, axes: true, extent: 0 })[5].points[5], 0.01);
});

test('along the ecliptic, the near end of an axis is longer and the far one shorter, as strongly at any extent', () => {
	for (const extent of [5, 150]) {
		const tips = axisLines(view(0, 90, 100), { ...OPTIONS, axes: true, extent }).map(({ points }) => [...points].slice(3));
		// −Y is towards the viewer: 16/3 of the extent away, over 13/3 and 19/3
		assertNumbers(tips[1], [0, -extent * 16 / 13, 0], '−Y');
		assertNumbers(tips[4], [0, extent * 16 / 19, 0], '+Y');
		// neither nearer nor farther
		assertNumbers(tips[0], [-extent, 0, 0], '−X');
		assertNumbers(tips[3], [extent, 0, 0], '+X');
	}
	// the axis of the poles keeps its length even where an end is towards the viewer
	const tips = axisLines(view(0, 45, 100), { ...OPTIONS, axes: true }).map(({ points }) => [...points].slice(3));
	assert.deepEqual([tips[2], tips[5]], [[0, 0, -150], [0, 0, 150]]);
});

test('the axes\' names at their tips, with the axes only', () => {
	const options = { ...OPTIONS, axes: true, axesLabels: true, extent: 5 };
	const labels = axisLabels(view(90, 90, 100), options);
	assert.deepEqual(labels.map(({ text }) => text), [
		'Autumnal equinox', 'Winter solstice', 'South ecliptic pole', 'Vernal equinox', 'Summer solstice', 'North ecliptic pole'
	]);
	const { x, y, ...rest } = labels[4];
	assert.deepEqual(rest, { text: 'Summer solstice', align: 'left', font: 'axis', color: '#808080' });
	// seen from +X, +Y is right, +Z up and the equinoxes behind each other in the middle
	const reach = 5 * 400 / (18 * Math.tan(Math.PI / 8));
	assertNumbers([x, y], [600 + reach, 400], 'Summer solstice');
	assertNumbers([labels[5].x, labels[5].y], [600, 400 - reach], 'North ecliptic pole');
	assertNumbers([labels[0].x, labels[0].y, labels[3].x, labels[3].y], [600, 400, 600, 400], 'equinoxes');
	assert.deepEqual(axisLabels(TOP, { ...options, axesLabels: false }), []);
	assert.deepEqual(axisLabels(TOP, { ...options, axes: false }), []);
});

test('the grid from above: a line each way at every step, from edge to edge', () => {
	const { points, color, width } = grid(TOP, { extent: 10 });
	assert.deepEqual([color, width], ['#1E2864', 1]);
	assert.equal(points.length, 21 * 2 * 2 * 3);
	assert.deepEqual([...points.slice(0, 12)], [-10, -10, 0, 10, -10, 0, -10, -10, 0, -10, 10, 0]);
	assert.deepEqual([...points.slice(-12)], [-10, 10, 0, 10, 10, 0, 10, -10, 0, 10, 10, 0]);
	assert.equal(gridLines(TOP, { ...OPTIONS, grid: false }), null);
});

test('the lines through the Sun give way to the axes', () => {
	assert.deepEqual(places(100, { extent: 9 }), [-9, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
	assert.deepEqual(places(100, { extent: 9, axes: true }), [-9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
	// also where rounding leaves the middle line a hair off the Sun: −0.3 + 3 · 0.1 is not 0
	const near = (/** @type {boolean} */ axes) => places(1000, { extent: 0.3, axes }).filter(u => Math.abs(u) < 1e-6);
	assert.deepEqual(near(false).map(u => u !== 0), [true]);
	assert.deepEqual(near(true), []);
});

test('the grid\'s step: about 50 px between lines at the zoom, within the steps there are', () => {
	assert.deepEqual([1.5, 5, 10, 20, 50, 100, 200, 500, 1000, 5000].map(zoom => step(zoom, 150)), [25, 10, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.1]);
});

test('a small grid takes finer steps, up to 9 cells to an edge or 15 px between lines', () => {
	assert.equal(step(100, 9), 1);
	assert.equal(step(100, 8), 0.5);
	// 2 AU are 21 px and 1 AU 11 px
	assert.equal(step(20, 5), 2);
	// an extent that is not a whole number of steps: from its edge on
	assert.deepEqual(places(20, { extent: 5 }), [-5, -3, -1, 1, 3, 5]);
});

test('a tilt widens the step, but no farther than one that foreshortens the lines to 0.15', () => {
	/** the lines each way at a zoom that gives 0.5 AU from above @param {number} v */
	const lines = v => grid(view(0, v, 200)).points.length / 12;
	assert.equal(lines(0), 601);
	// foreshortened to 0.34: 1.4 AU for 50 px, so every 2 AU
	assert.equal(lines(70), 151);
	// to 0.09, taken as 0.15: 3.1 AU, so every 5 AU, where 5.3 AU would give every 10
	assert.equal(lines(85), 61);
});

test('the grid tilted: each point farther out on the viewer\'s side, by its depth', () => {
	const { points } = grid(view(15, 70, 100), {});
	const [sv, sh, ch] = [Math.sin(70 * Math.PI / 180), Math.sin(Math.PI / 12), Math.cos(Math.PI / 12)];
	const at = (/** @type {number} */ x, /** @type {number} */ y) => {
		const f = 800 / (800 - sv * (x * sh - y * ch));
		return [f * x, f * y, 0];
	};
	assertNumbers(points.slice(0, 12), [...at(-150, -150), ...at(150, -150), ...at(-150, -150), ...at(-150, 150)], 'the first lines');
	assert.ok(points[1] < -150 && points[10] < 150);
	assertNumbers(points.slice(12 * 7, 12 * 8), [...at(-150, -115), ...at(150, -115), ...at(-115, -150), ...at(-115, 150)], 'the eighth lines');
});

test('the grid fades as the view comes near the ecliptic, and is gone along it', () => {
	const alpha = (/** @type {number} */ v) => gridLines(view(15, v, 200), OPTIONS)?.alpha ?? null;
	assert.deepEqual([0, 70, 110, 180, 290].map(alpha), [1, 1, 1, 1, 1]);
	assertClose(alpha(80) ?? 0, 0.548765, 1e-6, 'at 80°');
	assertClose(alpha(100) ?? 0, 0.548765, 1e-6, 'at 100°');
	assertClose(alpha(89) ?? 0, 0.017485, 1e-6, 'at 89°');
	assert.deepEqual([89.5, 90, 270].map(alpha), [null, null, null]);
});

test('a grid small on the canvas fades less, and one that fits not at all', () => {
	const alpha = (/** @type {number} */ zoom, /** @type {number} */ extent) => gridLines(view(15, 90, zoom), { ...OPTIONS, extent })?.alpha ?? null;
	// 53.65 px to an AU, between 5 and 70
	assertClose(alpha(100, 150) ?? 0, 0.251551, 1e-6, 'zoom 100');
	assertClose(alpha(10, 150) ?? 0, 0.994386, 1e-6, 'zoom 10');
	assert.equal(alpha(9, 150), 1);
	assert.equal(alpha(140, 150), null);
	// the extent counts as much as the zoom
	assertClose(alpha(3000, 5) ?? 0, 0.251551, 1e-6, 'extent 5');
	assert.equal(alpha(100, 7), 1);
	assert.equal(alpha(5000, 0.2), 1);
});

test('a faded grid does not hide what is behind it', () => {
	assert.equal(grid(view(15, 70, 200)).writesDepth, true);
	assert.equal(grid(view(15, 90, 10)).writesDepth, true);
	assert.equal(grid(view(15, 80, 200)).writesDepth, false);
	assert.equal(grid(view(15, 90, 11)).writesDepth, false);
});
