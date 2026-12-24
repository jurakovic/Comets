import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeClock } from '../../../helpers/fakes.js';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { VECTOR_NOW } from '../../../helpers/vectors.js';
import { DEFAULT_SORT } from '../../../../app/js/core/comets/sort.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { frameOf } from '../../../../app/js/core/orbit/scene.js';
import { advance, play, sceneDate, stop } from '../../../../app/js/core/orbit/simulation.js';
import {
	DISPLAY_OBJECTS, openViewer, selectComet, setCenter, setDate, setDateLimit, setMultiple, setOption, setShown, toggleMark
} from '../../../../app/js/core/orbit/viewer.js';
import { createObservationsService } from '../../../../app/js/services/observations.js';

/** @typedef {import('../../../../app/js/core/orbit/viewer.js').ViewerState} ViewerState */

const { value } = createObservationsService({ clock: createFakeClock(VECTOR_NOW), observer: () => ({ latitude: 0, longitude: 0 }) });
const SIZE = { width: 900, height: 600 };
const OPENED = openViewer({ comets: SAMPLE, filters: [], sort: DEFAULT_SORT }, value, VECTOR_NOW, instantToJd(VECTOR_NOW));
const BRIGHTEST = 'C/2026 T99 (Parabola Test)';
const HALLEY = SAMPLE.find(c => c.full === '1P/Halley') ?? null;

/** @param {ViewerState} state */
const scene = state => frameOf(state, bodiesAt(state.comets, instantToJd(sceneDate(state))), SIZE);
/** @param {ViewerState} state */
const texts = state => scene(state).texts.map(({ text }) => text);
/** the comets whose orbits are drawn, with their upper colour @param {ViewerState} state */
const orbitsOf = state => scene(state).cometOrbits.map(({ comet, colors }) => [comet.full, colors.upper]);

const PLANET_NAMES = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];

test('the opening scene', () => {
	const frame = scene(OPENED);
	assert.equal(frame.jd, 2461331.5);
	assert.deepEqual(frame.projection.target, { x: 0, y: 0, z: 0 });
	assert.equal(frame.grid, null);
	assert.deepEqual(frame.axes, []);
	assert.deepEqual(frame.planetOrbits.map(({ planet }) => planet), PLANET_NAMES.slice(0, 5));
	assert.deepEqual(orbitsOf(OPENED), [[BRIGHTEST, '#FF6347']]);
	assert.equal(frame.dots.length, 1 + 8 + 34);
	assert.deepEqual(frame.markers.map(({ name, color }) => [name, color]), [[BRIGHTEST, '#FF0000']]);
	// the bodies' names, then the info texts over them
	const [names, info] = [frame.texts.slice(0, 9), frame.texts.slice(9)];
	assert.deepEqual(names.map(({ text }) => text), [...PLANET_NAMES, BRIGHTEST]);
	assert.equal(info[0].text, BRIGHTEST);
	assert.match(info[1].text, /^Magnitude: /);
	assert.equal(info[4].text, '18 Oct 2026 00:00:00 UT');
	assert.equal(info[4].x, SIZE.width - 8);
});

test('each part follows its own part of the state', () => {
	const all = setShown(setShown(OPENED, 'orbits', DISPLAY_OBJECTS, true), 'labels', DISPLAY_OBJECTS, true);
	assert.equal(scene(all).planetOrbits.length, 8);
	assert.equal(scene(all).cometOrbits.length, 34);
	assert.deepEqual(orbitsOf(all).at(-1), [BRIGHTEST, '#FFD700']);
	assert.equal(texts(all).length, 8 + 34 + 5);

	const bare = ['selectedOrbit', 'selectedLabel', 'selectedMarker', 'showDistances', 'showDate']
		.reduce((state, option) => setOption(state, /** @type {any} */ (option), false), OPENED);
	assert.deepEqual([orbitsOf(bare), scene(bare).markers, texts(bare)], [[], [], [...PLANET_NAMES, BRIGHTEST]]);

	const axes = setOption(setOption(setOption(OPENED, 'axes', true), 'axesLabels', true), 'grid', true);
	assert.equal(scene(axes).axes.length, 6);
	assert.ok(scene(axes).grid);
	// under the bodies' names
	assert.equal(texts(axes)[0], 'Autumnal equinox');

	const marked = selectComet(toggleMark(OPENED), HALLEY);
	assert.deepEqual(orbitsOf(marked), [['1P/Halley', '#FFD700'], [BRIGHTEST, '#FF6347']].toSorted((a, b) =>
		SAMPLE.findIndex(c => c.full === a[0]) - SAMPLE.findIndex(c => c.full === b[0])));
	assert.deepEqual(scene(marked).markers.map(({ color }) => color).toSorted(), ['#00BFFF', '#FF0000']);

	const single = scene(selectComet(setMultiple(OPENED, false), HALLEY));
	assert.deepEqual(single.dots.slice(9).map(({ name }) => name), ['1P/Halley']);
});

test('the date filter hides the comets that fail it, or shows them in the weak colour', () => {
	const near = setDateLimit(OPENED, 'maxSunDist', { checked: true, value: 5 });
	const dots = (/** @type {ViewerState} */ state) => scene(state).dots.slice(9);
	assert.equal(dots(near).length, 34);
	const passing = dots(near).filter(({ color }) => color !== '#191946').map(({ name }) => name);
	assert.ok(passing.length > 0 && passing.length < 34);
	// the selected comet's dot stays with its label
	assert.deepEqual(dots(setOption(near, 'weak', false)).map(({ name }) => name).filter(name => name !== BRIGHTEST), passing.filter(name => name !== BRIGHTEST));
});

test('the camera looks at the centre, where the body is at the date', () => {
	const jupiter = setCenter(OPENED, 'Jupiter');
	const { target } = scene(jupiter).projection;
	assert.ok(Math.hypot(target.x, target.y, target.z) > 4.9);
	assert.notDeepEqual(scene(setDate(jupiter, VECTOR_NOW + 86_400_000 * 365)).projection.target, target);
	const comet = setCenter(OPENED, 'Comet');
	const dot = scene(comet).dots.find(({ name }) => name === BRIGHTEST);
	assert.deepEqual(scene(comet).projection.target, dot?.position);
});

test('a simulation draws the scene at its own clock and shows the date rounded, also once it has stopped', () => {
	const playing = advance(play(OPENED), 30);
	for (const state of [playing, stop(playing)]) {
		assert.equal(scene(state).jd, 2461331.5 + 0.6);
		assert.ok(texts(state).includes('18 Oct 2026 00:00:00 UT'));
	}
});
