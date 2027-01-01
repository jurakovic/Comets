import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeClock } from '../../../helpers/fakes.js';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { VECTOR_NOW } from '../../../helpers/vectors.js';
import { cometsToFind, matchingComets } from '../../../../app/js/core/comets/find.js';
import { createObservationsService } from '../../../../app/js/services/observations.js';

const { value } = createObservationsService({ clock: createFakeClock(VECTOR_NOW), observer: () => ({ latitude: 0, longitude: 0 }) });

/** @param {string} text */
const found = text => matchingComets(SAMPLE, text).map(({ full }) => full);

test('the comets by designation, whatever order the viewer has them in', () => {
	const sorted = cometsToFind(SAMPLE.toReversed(), value);
	const keys = SAMPLE.map(({ sortkey }) => sortkey);
	assert.deepEqual(sorted.map(({ sortkey }) => sortkey), keys);
});

test('a comet is found by any part of its name, whatever the case, the spaces and the signs', () => {
	assert.deepEqual(found('halley'), ['1P/Halley']);
	assert.deepEqual(found('PONS-BROOKS'), ['12P/Pons-Brooks']);
	assert.deepEqual(found('pons brooks'), ['12P/Pons-Brooks']);
	assert.deepEqual(found('c2026t'), ['C/2026 T99 (Parabola Test)']);
	assert.deepEqual(found('c/2026 t99 (par'), ['C/2026 T99 (Parabola Test)']);
	assert.deepEqual(found('no such comet'), []);
});

test('a text without a letter or a digit finds them all', () => {
	for (const text of ['', '  ', '/', '(-)']) assert.deepEqual(matchingComets(SAMPLE, text), SAMPLE, text);
});
