import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readVector, VECTOR_NOW } from '../../../helpers/vectors.js';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { ephemeris } from '../../../../app/js/core/astro/ephemeris.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';
import { DATE_CONDITIONS, NO_DATE_FILTER, passesDateFilter } from '../../../../app/js/core/orbit/date-filter.js';

/** @typedef {import('../../../../app/js/core/orbit/date-filter.js').DateFilter} DateFilter */

const EXPECTED = readVector('comets.json').comets;
const NOW = SAMPLE.map(comet => ({ full: comet.full, ep: ephemeris(comet, instantToJd(VECTOR_NOW), { latitude: 0, longitude: 0 }) }));

const on = (/** @type {number | null} */ value) => ({ checked: true, value });

/** the sample comets that pass at the vectors' clock @param {Partial<DateFilter>} filter */
const passing = filter => NOW.filter(({ ep }) => passesDateFilter({ ...NO_DATE_FILTER, ...filter }, ep)).map(({ full }) => full);

/** the full names of the vector comets whose values then meet a test @param {(comet: any) => boolean} meets */
const expected = meets => EXPECTED.filter(meets).map((/** @type {any} */ comet) => comet.full);

test('the conditions as the toolbox shows them, with the ranges of their fields', () => {
	assert.deepEqual(DATE_CONDITIONS.map(({ key, label, range }) => [key, label, range.min, range.max, range.decimals]), [
		['maxSunDist', 'Distance from Sun ≤', 0, 99.99, 2],
		['maxEarthDist', 'Distance from Earth ≤', 0, 99.99, 2],
		['maxMagnitude', 'Magnitude ≤', -20, 40, 2]
	]);
	assert.deepEqual(DATE_CONDITIONS.map(({ key }) => key), Object.keys(NO_DATE_FILTER));
});

test('no condition: every comet passes', () => {
	assert.equal(passing({}).length, 34);
});

test('each condition against the desktop\'s values', () => {
	const near = passing({ maxSunDist: on(5) });
	assert.deepEqual(near.toSorted(), expected(comet => comet.CurrentSunDist <= 5).toSorted());
	assert.ok(near.length > 0 && near.length < 34);
	assert.deepEqual(passing({ maxEarthDist: on(5) }).toSorted(), expected(comet => comet.CurrentEarthDist <= 5).toSorted());
	assert.deepEqual(passing({ maxMagnitude: on(18.5) }).toSorted(), expected(comet => comet.CurrentMag <= 18.5).toSorted());
});

test('a comet passes when it meets all of them, at the limit too', () => {
	const ep = /** @type {any} */ ({ SunDist: 2, EarthDist: 3, Magnitude: 10 });
	const filter = { maxSunDist: on(2), maxEarthDist: on(3), maxMagnitude: on(10) };
	assert.equal(passesDateFilter(filter, ep), true);
	assert.equal(passesDateFilter({ ...filter, maxSunDist: on(1.99) }, ep), false);
	assert.equal(passesDateFilter({ ...filter, maxEarthDist: on(2.99) }, ep), false);
	assert.equal(passesDateFilter({ ...filter, maxMagnitude: on(9.99) }, ep), false);
	assert.equal(passesDateFilter({ ...filter, maxMagnitude: on(-1) }, { ...ep, Magnitude: -1.5 }), true);
});

test('a condition unchecked or without a value does not count; 0 is a value', () => {
	const ep = /** @type {any} */ ({ SunDist: 2, EarthDist: 3, Magnitude: 10 });
	assert.equal(passesDateFilter({ ...NO_DATE_FILTER, maxSunDist: { checked: false, value: 1 } }, ep), true);
	assert.equal(passesDateFilter({ ...NO_DATE_FILTER, maxSunDist: on(null) }, ep), true);
	assert.equal(passesDateFilter({ ...NO_DATE_FILTER, maxMagnitude: on(0) }, ep), false);
});
