import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { cameraProjection, project } from '../../../../app/js/core/orbit/camera.js';
import { NO_DATE_FILTER } from '../../../../app/js/core/orbit/date-filter.js';
import { pickComet } from '../../../../app/js/core/orbit/picking.js';

const [A, B, C] = SAMPLE;

/** three comets, the first and the last behind each other on the canvas */
const PROJECTION = cameraProjection({ h: 0, v: 0, zoom: 100 }, { x: 0, y: 0, z: 0 }, { width: 1200, height: 800 });
const BODIES = {
	...bodiesAt([], 2461332),
	comets: [A, B, C].map((comet, k) => ({
		comet,
		position: [{ x: 2, y: 1, z: 0 }, { x: -4, y: 1, z: 0 }, { x: 2, y: 1, z: 3 }][k],
		ephemeris: /** @type {any} */ ({ Magnitude: [12, 8, 5][k], SunDist: 1, EarthDist: 1 })
	}))
};

const AT_A = project(PROJECTION, BODIES.comets[0].position);
const AT_B = project(PROJECTION, BODIES.comets[1].position);

const OPTIONS = Object.freeze({ filter: NO_DATE_FILTER, weak: true, marked: new Set() });

/** @param {{ x: number, y: number }} from @param {number} dx @param {number} dy @param {Partial<Parameters<typeof pickComet>[3]>} [options] */
const pick = (from, dx, dy, options) => pickComet(BODIES, PROJECTION, { x: from.x + dx, y: from.y + dy }, { ...OPTIONS, ...options });

test('a comet is picked within 5 px of its dot across and down', () => {
	for (const [dx, dy] of [[0, 0], [4.99, 0], [0, -4.99], [-4.99, 4.99]]) assert.equal(pick(AT_B, dx, dy), B, `${dx}, ${dy}`);
	for (const [dx, dy] of [[5.01, 0], [0, 5.01], [-5.01, 0], [0, -5.01]]) assert.equal(pick(AT_B, dx, dy), null, `${dx}, ${dy}`);
});

test('of several, the first in list order, not the nearest to the pointer or the viewer', () => {
	assert.equal(pick(AT_A, 0, 0), A);
	const beside = { ...BODIES, comets: [...BODIES.comets].reverse() };
	assert.equal(pickComet(beside, PROJECTION, AT_A, OPTIONS), C);
});

test('without the weak colour, only comets that pass the date filter or are marked are picked', () => {
	const bright = { ...NO_DATE_FILTER, maxMagnitude: { checked: true, value: 6 } };
	const hidden = { filter: bright, weak: false };
	assert.equal(pick(AT_A, 0, 0, { filter: bright }), A);
	assert.equal(pick(AT_A, 0, 0, hidden), C);
	assert.equal(pick(AT_B, 0, 0, hidden), null);
	assert.equal(pick(AT_A, 0, 0, { ...hidden, marked: new Set([A]) }), A);
	assert.equal(pick(AT_B, 0, 0, { ...hidden, marked: new Set([B]) }), B);
});
