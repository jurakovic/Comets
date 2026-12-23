import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { PLANETS } from '../../../../app/js/core/astro/planets.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { cameraProjection, project } from '../../../../app/js/core/orbit/camera.js';
import { NO_DATE_FILTER } from '../../../../app/js/core/orbit/date-filter.js';
import { bodyLabels } from '../../../../app/js/core/orbit/labels.js';

const [A, B, C] = SAMPLE;

/** three comets at 1, 2 and 3 AU from the Sun, with the planets of the date */
const BODIES = {
	...bodiesAt([], 2461332),
	comets: [A, B, C].map((comet, k) => ({
		comet,
		position: { x: k + 1, y: 0, z: 0 },
		ephemeris: /** @type {any} */ ({ Magnitude: 10, SunDist: k + 1, EarthDist: k + 1 })
	}))
};

/** A and B pass */
const NEAR = { ...NO_DATE_FILTER, maxSunDist: { checked: true, value: 2 } };

const PROJECTION = cameraProjection({ h: 15, v: 70, zoom: 100 }, { x: 0, y: 0, z: 0 }, { width: 1200, height: 800 });

const WHITE = '#FFFFFF';
const PERU = '#CD853F';

const ALL = new Set(/** @type {const} */ (['Comet']));

/** @type {Parameters<typeof bodyLabels>[2]} */
const OPTIONS = Object.freeze({
	zoom: 100, labels: new Set(), filter: NO_DATE_FILTER, multiple: true, selected: null, selectedLabel: true, marked: new Set()
});

/** the labels' texts and colours @param {Partial<typeof OPTIONS>} options */
const colors = (options, bodies = BODIES) => bodyLabels(bodies, PROJECTION, { ...OPTIONS, ...options }).map(({ text, color }) => [text, color]);

test('a label starts 5 px right of its body, its top level with it', () => {
	const [mars, comet] = bodyLabels(BODIES, PROJECTION, { ...OPTIONS, labels: new Set(['Mars']), selected: B });
	const at = project(PROJECTION, BODIES.planets.Mars);
	assert.deepEqual(mars, { text: 'Mars', x: at.x + 5, y: at.y, align: 'left', font: 'name', color: '#32CD32' });
	const { x, y } = project(PROJECTION, { x: 2, y: 0, z: 0 });
	assert.deepEqual(comet, { text: B.full, x: x + 5, y, align: 'left', font: 'name', color: PERU });
});

test('the planets\' labels switched on and not hidden at the zoom, outwards, before the comets\'', () => {
	const labels = new Set(/** @type {const} */ (['Comet', 'Venus', 'Mercury']));
	assert.deepEqual(colors({ labels }).map(([text]) => text), ['Mercury', 'Venus', A.full, B.full, C.full]);
	assert.deepEqual(colors({ labels: new Set(PLANETS), zoom: 1.5 }).map(([text]) => text), ['Uranus', 'Neptune']);
});

test('all the comets\' labels: those that pass the date filter', () => {
	assert.deepEqual(colors({ labels: ALL }), [[A.full, PERU], [B.full, PERU], [C.full, PERU]]);
	assert.deepEqual(colors({ labels: ALL, filter: NEAR }), [[A.full, PERU], [B.full, PERU]]);
});

test('the selected comet\'s label and the marked ones\' are drawn whatever the date filter says', () => {
	assert.deepEqual(colors({ filter: NEAR, selected: C }), [[C.full, PERU]]);
	assert.deepEqual(colors({ filter: NEAR, selected: C, selectedLabel: false }), []);
	assert.deepEqual(colors({ filter: NEAR, marked: new Set([C, A]) }), [[A.full, PERU], [C.full, PERU]]);
});

test('the selected comet\'s label is white among all the comets\' labels, only', () => {
	assert.deepEqual(colors({ labels: ALL, selected: B }), [[A.full, PERU], [B.full, WHITE], [C.full, PERU]]);
	// even if it fails the filter
	assert.deepEqual(colors({ labels: ALL, filter: NEAR, selected: C }), [[A.full, PERU], [B.full, PERU], [C.full, WHITE]]);
	assert.deepEqual(colors({ labels: ALL, selected: B, selectedLabel: false })[1], [B.full, PERU]);
	assert.deepEqual(colors({ selected: B, marked: new Set([A]) }), [[A.full, PERU], [B.full, PERU]]);
	// one comet loaded, in either mode
	const one = { ...BODIES, comets: BODIES.comets.slice(0, 1) };
	assert.deepEqual(colors({ labels: ALL, selected: A }, one), [[A.full, PERU]]);
	assert.deepEqual(colors({ labels: ALL, selected: A, multiple: false }, one), [[A.full, PERU]]);
});
