import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { PLANETS } from '../../../../app/js/core/astro/planets.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { NO_DATE_FILTER } from '../../../../app/js/core/orbit/date-filter.js';
import { cometOrbits, planetOrbits } from '../../../../app/js/core/orbit/orbits.js';

const [A, B, C, D] = SAMPLE;

/** four comets at 1, 2, 3 and 4 AU from the Sun */
const BODIES = {
	...bodiesAt([], 2461332),
	comets: [A, B, C, D].map((comet, k) => ({
		comet,
		position: { x: k + 1, y: 0, z: 0 },
		ephemeris: /** @type {any} */ ({ Magnitude: 10, SunDist: k + 1, EarthDist: k + 1 })
	}))
};

/** A and B pass */
const NEAR = { ...NO_DATE_FILTER, maxSunDist: { checked: true, value: 2 } };

const COMET = { upper: '#FF6347', lower: '#B22222' };
const HIGHLIGHT = { upper: '#FFD700', lower: '#FF8C00' };

/** @type {Parameters<typeof cometOrbits>[1]} */
const OPTIONS = Object.freeze({
	orbits: new Set(), filter: NO_DATE_FILTER, multiple: true, selected: null, selectedOrbit: true, marked: new Set()
});

/** @param {Partial<typeof OPTIONS>} options */
const drawn = options => cometOrbits(BODIES, { ...OPTIONS, ...options }).map(orbit => [orbit.comet, orbit.colors]);

const ALL = new Set(/** @type {const} */ (['Comet']));

test('the planets\' orbits switched on and not hidden at the zoom, outwards, Earth\'s in one colour', () => {
	const split = { upper: '#4682B4', lower: '#483D8B' };
	assert.deepEqual(planetOrbits({ zoom: 100, orbits: new Set(['Jupiter', 'Comet', 'Earth', 'Mercury']) }), [
		{ planet: 'Mercury', colors: split },
		{ planet: 'Earth', colors: { upper: '#4682B4', lower: '#4682B4' } },
		{ planet: 'Jupiter', colors: split }
	]);
	assert.deepEqual(planetOrbits({ zoom: 1.5, orbits: new Set(PLANETS) }).map(({ planet }) => planet), ['Uranus', 'Neptune']);
	assert.deepEqual(planetOrbits({ zoom: 100, orbits: ALL }), []);
});

test('all the comets\' orbits: those that pass the date filter, in list order', () => {
	assert.deepEqual(drawn({ orbits: ALL }), [[A, COMET], [B, COMET], [C, COMET], [D, COMET]]);
	assert.deepEqual(drawn({ orbits: ALL, filter: NEAR }), [[A, COMET], [B, COMET]]);
	assert.deepEqual(drawn({ orbits: new Set(PLANETS) }), []);
});

test('the selected comet\'s orbit and the marked ones\' are drawn whatever the date filter says, after the others', () => {
	assert.deepEqual(drawn({ filter: NEAR, selected: D }), [[D, COMET]]);
	assert.deepEqual(drawn({ filter: NEAR, selected: D, selectedOrbit: false }), []);
	assert.deepEqual(drawn({ filter: NEAR, marked: new Set([D, A]) }), [[A, COMET], [D, COMET]]);
	// each once
	assert.deepEqual(drawn({ orbits: ALL, filter: NEAR, marked: new Set([A, D]) }), [[B, COMET], [A, COMET], [D, COMET]]);
	assert.deepEqual(drawn({ orbits: ALL, selected: B }), [[A, COMET], [C, COMET], [D, COMET], [B, HIGHLIGHT]]);
});

test('the selected comet\'s orbit is highlighted with all orbits on, or with another comet marked', () => {
	/** @param {Partial<typeof OPTIONS>} options */
	const selected = options => drawn({ selected: B, ...options }).find(([comet]) => comet === B)?.[1];
	assert.deepEqual(selected({}), COMET);
	assert.deepEqual(selected({ orbits: ALL }), HIGHLIGHT);
	// all on, even if it is the only one that passes, or none does
	assert.deepEqual(selected({ orbits: ALL, filter: { ...NEAR, maxSunDist: { checked: true, value: 0 } } }), HIGHLIGHT);
	assert.deepEqual(selected({ marked: new Set([A]) }), HIGHLIGHT);
	assert.deepEqual(selected({ marked: new Set([A, B]) }), HIGHLIGHT);
	// the only one marked
	assert.deepEqual(selected({ marked: new Set([B]) }), COMET);
	// drawn because it is all on or marked, not for its own Orbit
	assert.deepEqual(selected({ orbits: ALL, selectedOrbit: false }), COMET);
	assert.deepEqual(selected({ marked: new Set([A, B]), selectedOrbit: false }), COMET);
	// the other marked ones never are
	assert.deepEqual(drawn({ selected: B, marked: new Set([A, B]) }), [[A, COMET], [B, HIGHLIGHT]]);
});

test('in single mode the selected comet\'s orbit is not highlighted', () => {
	const single = { ...BODIES, comets: BODIES.comets.slice(1, 2) };
	const options = { ...OPTIONS, multiple: false, selected: B };
	assert.deepEqual(cometOrbits(single, options), [{ comet: B, colors: COMET }]);
	assert.deepEqual(cometOrbits(single, { ...options, orbits: ALL }), [{ comet: B, colors: COMET }]);
});
