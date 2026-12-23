import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { cometMarkers } from '../../../../app/js/core/orbit/markers.js';

const [A, B, C] = SAMPLE;

/** three comets of magnitudes 4, 14 and 1 */
const BODIES = {
	...bodiesAt([], 2461332),
	comets: [A, B, C].map((comet, k) => ({
		comet,
		position: { x: k + 1, y: 0, z: 0 },
		ephemeris: /** @type {any} */ ({ Magnitude: [4, 14, 1][k], SunDist: 1, EarthDist: 1 })
	}))
};

const RED = '#FF0000';
const BLUE = '#00BFFF';

/** @param {Parameters<typeof cometMarkers>[1]} options */
const colors = options => cometMarkers(BODIES, options).map(({ name, color }) => [name, color]);

test('the selected comet\'s marker, with its Marker on: around its dot, its arms by its size', () => {
	assert.deepEqual(cometMarkers(BODIES, { selected: A, selectedMarker: true, marked: new Set() }),
		[{ name: A.full, position: { x: 1, y: 0, z: 0 }, from: 8, to: 12, width: 3, color: RED }]);
	const [faint] = cometMarkers(BODIES, { selected: B, selectedMarker: true, marked: new Set() });
	assert.deepEqual([faint.from, faint.to], [6, 10]);
	assert.deepEqual(colors({ selected: A, selectedMarker: false, marked: new Set() }), []);
	assert.deepEqual(colors({ selected: null, selectedMarker: true, marked: new Set() }), []);
});

test('the marked comets\' markers, in list order; the selected comet has one of theirs once it is marked', () => {
	assert.deepEqual(colors({ selected: B, selectedMarker: true, marked: new Set([C, A]) }), [[A.full, BLUE], [B.full, RED], [C.full, BLUE]]);
	assert.deepEqual(colors({ selected: A, selectedMarker: true, marked: new Set([A]) }), [[A.full, BLUE]]);
	assert.deepEqual(colors({ selected: A, selectedMarker: false, marked: new Set([A]) }), [[A.full, BLUE]]);
});
