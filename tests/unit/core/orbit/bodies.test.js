import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertClose, readVector } from '../../../helpers/vectors.js';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { PLANETS } from '../../../../app/js/core/astro/planets.js';
import { bodiesAt, bodiesOver, bodyDots, cometLook, isPlanetVisible } from '../../../../app/js/core/orbit/bodies.js';
import { NO_DATE_FILTER } from '../../../../app/js/core/orbit/date-filter.js';

/** the vectors' clock */
const JD = 2461332;

test('the bodies at a date: the vectors\' positions, magnitudes and distances, comets in list order', () => {
	const { jd, planets, comets } = bodiesAt(SAMPLE, JD);
	assert.equal(jd, JD);
	const close = (/** @type {any} */ actual, /** @type {any} */ expected, /** @type {string} */ what) => {
		for (const axis of ['x', 'y', 'z']) assertClose(actual[axis], expected[axis], 1e-8, `${what} ${axis}`);
	};
	for (const expected of readVector('planets.json').cases.find((/** @type {any} */ c) => c.jd === JD).planets) {
		close(planets[/** @type {import('../../../../app/js/core/astro/planets.js').Planet} */ (expected.planet)], expected, expected.planet);
	}

	assert.deepEqual(comets.map(entry => entry.comet), SAMPLE);
	const positions = new Map(readVector('orbit-viewer-positions.json').cases.filter((/** @type {any} */ c) => c.jd === JD).map((/** @type {any} */ c) => [c.comet, c]));
	const values = new Map(readVector('comets.json').comets.map((/** @type {any} */ c) => [c.full, c]));
	for (const { comet: { full }, position, ephemeris } of comets) {
		close(position, positions.get(full), full);
		assertClose(ephemeris.SunDist, values.get(full).CurrentSunDist, 1e-8, `${full} Sun distance`);
		assertClose(ephemeris.EarthDist, values.get(full).CurrentEarthDist, 1e-8, `${full} Earth distance`);
		assertClose(ephemeris.Magnitude, values.get(full).CurrentMag, 1e-8, `${full} magnitude`);
	}
});

test('the bodies are kept until the date or the comets change', () => {
	const comets = SAMPLE.slice(0, 3);
	const before = bodiesOver(null, comets, JD);
	assert.deepEqual(before, bodiesAt(comets, JD));
	assert.equal(bodiesOver(before, comets, JD), before);
	// another array of the same comets too
	assert.equal(bodiesOver(before, [...comets], JD), before);
	for (const [next, jd] of /** @type {const} */ ([[comets, JD + 1], [comets.slice(1), JD], [comets.toReversed(), JD], [[...comets.slice(0, 2), SAMPLE[3]], JD]])) {
		const after = bodiesOver(before, next, jd);
		assert.notEqual(after, before);
		assert.deepEqual(after, bodiesAt(next, jd));
	}
	assert.deepEqual(bodiesOver(before, [], JD).comets, []);
});

test('the planets drawn at a zoom, the inner ones hidden as it zooms out', () => {
	const visible = (/** @type {number} */ zoom) => PLANETS.filter(planet => isPlanetVisible(planet, zoom));
	assert.deepEqual(visible(100), PLANETS);
	assert.deepEqual(visible(38), PLANETS.slice(1));
	assert.deepEqual(visible(20), PLANETS.slice(2));
	// Earth goes just below 15
	assert.equal(isPlanetVisible('Earth', 15), true);
	assert.equal(isPlanetVisible('Earth', 14.99), false);
	assert.deepEqual(visible(9), PLANETS.slice(4));
	assert.deepEqual(visible(2.5), PLANETS.slice(5));
	assert.deepEqual(visible(1.5), PLANETS.slice(6));
});

test('a comet\'s size and colour by magnitude, each limit in the fainter class', () => {
	const looks = /** @type {const} */ ([
		[-1.5, 6, '#FFFFFF'], [-0.01, 6, '#FFFFFF'],
		[0, 5, '#FFFFFF'], [1.99, 5, '#FFFFFF'],
		[2, 4, '#FFFFFF'], [2.99, 4, '#FFFFFF'],
		[3, 4, '#C0C0C0'], [4.99, 4, '#C0C0C0'],
		[5, 3, '#C0C0C0'], [7.99, 3, '#C0C0C0'],
		[8, 2, '#A9A9A9'], [11.99, 2, '#A9A9A9'],
		[12, 2, '#464646'], [48.6, 2, '#464646'], [NaN, 2, '#464646']
	]);
	for (const [magnitude, size, color] of looks) assert.deepEqual(cometLook(magnitude), { size, color }, String(magnitude));
});

const [BRIGHT, FAINT, OTHER] = SAMPLE;

/** three comets of magnitudes 4, 14 and 15 at 1, 2 and 3 AU, with the planets of the date */
const BODIES = {
	...bodiesAt([], JD),
	comets: [BRIGHT, FAINT, OTHER].map((comet, k) => ({
		comet,
		position: { x: k + 1, y: 0, z: 0 },
		ephemeris: /** @type {any} */ ({ Magnitude: [4, 14, 15][k], SunDist: k + 1, EarthDist: k + 1 })
	}))
};

/** only BRIGHT passes */
const NEAR = { ...NO_DATE_FILTER, maxSunDist: { checked: true, value: 1.5 } };

const OPTIONS = Object.freeze({
	zoom: 100, filter: NO_DATE_FILTER, weak: true, selected: null, selectedLabel: true, marked: new Set()
});

/** the comets' dots, by full name with their colour @param {Partial<Parameters<typeof bodyDots>[1]>} options */
const cometColors = options =>
	Object.fromEntries(bodyDots(BODIES, { ...OPTIONS, ...options }).slice(9).map(({ name, color }) => [name, color]));

test('the dots: the Sun, the planets, then the comets, each at its place', () => {
	const dots = bodyDots(BODIES, OPTIONS);
	assert.deepEqual(dots.map(dot => dot.name), ['Sun', ...PLANETS, BRIGHT.full, FAINT.full, OTHER.full]);
	assert.deepEqual(dots[0], { name: 'Sun', position: { x: 0, y: 0, z: 0 }, diameter: 7, color: '#FFA500' });
	assert.deepEqual(dots[3], { name: 'Earth', position: BODIES.planets.Earth, diameter: 6, color: '#00FF00' });
	assert.deepEqual(dots[9], { name: BRIGHT.full, position: { x: 1, y: 0, z: 0 }, diameter: 6, color: '#C0C0C0' });
	assert.deepEqual(dots[10], { name: FAINT.full, position: { x: 2, y: 0, z: 0 }, diameter: 3.5, color: '#464646' });
});

test('a planet hidden at the zoom has no dot; the Sun always has one', () => {
	assert.deepEqual(bodyDots({ ...BODIES, comets: [] }, { ...OPTIONS, zoom: 1.5 }).map(dot => dot.name), ['Sun', 'Uranus', 'Neptune']);
});

test('comets that fail the date filter: in the weak colour at their size, or not at all', () => {
	assert.deepEqual(cometColors({ filter: NEAR }), { [BRIGHT.full]: '#C0C0C0', [FAINT.full]: '#191946', [OTHER.full]: '#191946' });
	assert.deepEqual(cometColors({ filter: NEAR, weak: false }), { [BRIGHT.full]: '#C0C0C0' });
	const none = { ...NO_DATE_FILTER, maxMagnitude: { checked: true, value: 0 } };
	assert.equal(bodyDots(BODIES, { ...OPTIONS, filter: none })[9].diameter, 6);
});

test('without the weak colour, the selected comet with its Label on and the marked ones keep their dots, in it', () => {
	const hidden = { filter: NEAR, weak: false };
	assert.deepEqual(cometColors({ ...hidden, selected: FAINT }), { [BRIGHT.full]: '#C0C0C0', [FAINT.full]: '#191946' });
	assert.deepEqual(cometColors({ ...hidden, selected: FAINT, selectedLabel: false }), { [BRIGHT.full]: '#C0C0C0' });
	assert.deepEqual(cometColors({ ...hidden, marked: new Set([OTHER]) }), { [BRIGHT.full]: '#C0C0C0', [OTHER.full]: '#191946' });
	// one that passes shows whatever its Label
	assert.deepEqual(cometColors({ ...hidden, selected: BRIGHT, selectedLabel: false }), { [BRIGHT.full]: '#C0C0C0' });
});
