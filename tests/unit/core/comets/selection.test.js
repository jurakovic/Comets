import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chosenAfterDelete, findComet, QUICK_SELECTIONS, quickSelect, rebindSelection } from '../../../../app/js/core/comets/selection.js';
import { createComet } from '../../../../app/js/core/comets/comet.js';
import { fieldValue } from '../../../../app/js/core/comets/properties.js';

/** @typedef {import('../../../../app/js/core/comets/comet.js').Comet} Comet */

/** @param {string} full @param {number} q */
const comet = (full, q) => {
	const c = createComet({ full, id: '1P', q, e: 0.5 });
	assert.ok(c);
	return c;
};
const [a, b, c] = [comet('a', 3), comet('b', 1), comet('c', 1)];
/** the session values from fixed tables, for the sake of the test */
const values = new Map([[a, { CurrentMag: 9, CurrentEarthDist: 0.5, CurrentSunDist: 2, Tn: 100 }], [b, { CurrentMag: 5, CurrentEarthDist: 1, CurrentSunDist: 1, Tn: 90 }], [c, { CurrentMag: 5, CurrentEarthDist: 2, CurrentSunDist: 1, Tn: 111 }]]);
const value = (/** @type {Comet} */ comet, /** @type {string} */ key) => /** @type {any} */ (values.get(comet))?.[key] ?? fieldValue(comet, key);

test('the quick-select menu', () => {
	assert.deepEqual(QUICK_SELECTIONS.map(s => s.label), ['Brightest', 'Closest to perihelion', 'Closest to Earth', 'Closest to Sun']);
});

test('each picks the smallest, the first in list order on a tie', () => {
	const list = [a, b, c];
	assert.equal(quickSelect(list, 'Brightest', value, 0), b);
	assert.equal(quickSelect([a, c, b], 'Brightest', value, 0), c);
	assert.equal(quickSelect(list, 'ClosestToEarth', value, 0), a);
	assert.equal(quickSelect(list, 'ClosestToSun', value, 0), b);
	// |100 − 105| = 5 against |111 − 105| = 6 and |90 − 105| = 15
	assert.equal(quickSelect(list, 'ClosestToPerihelion', value, 105), a);
	// a tie at 105.5: a first
	assert.equal(quickSelect(list, 'ClosestToPerihelion', value, 105.5), a);
	assert.equal(quickSelect([c, a], 'ClosestToPerihelion', value, 105.5), c);
});

test('an empty list selects nothing; an unknown selection is a programmer error', () => {
	assert.equal(quickSelect([], 'Brightest', value, 0), null);
	assert.throws(() => quickSelect([a], 'Faintest', value, 0), /unknown quick selection/);
});

test('rebinding keeps the selected comet when an equal one is in the new list', () => {
	const again = comet('a', 3);
	assert.notEqual(again, a);
	values.set(again, { CurrentMag: 9, CurrentEarthDist: 0.5, CurrentSunDist: 2, Tn: 100 });
	assert.equal(rebindSelection([b, again, c], a, value, 0), again);
});

test('otherwise the first with its full name, as after an import that changed its elements', () => {
	const changed = comet('a', 3.5);
	values.set(changed, { CurrentMag: 9, CurrentEarthDist: 0.5, CurrentSunDist: 2, Tn: 100 });
	assert.equal(rebindSelection([b, changed, c], a, value, 0), changed);
	// two of one name: the equal one, though it is not the first; with none equal, the first
	assert.equal(rebindSelection([b, changed, a], a, value, 0), a);
	assert.equal(rebindSelection([b, changed, a], comet('a', 4), value, 0), changed);
});

test('otherwise the brightest', () => {
	assert.equal(rebindSelection([b, c], a, value, 0), b);
	assert.equal(rebindSelection([a, c], null, value, 0), c);
	assert.equal(rebindSelection([], a, value, 0), null);
});

test('a comet is found as its own record first, where a list has it twice', () => {
	const twin = comet('a', 3);
	assert.equal(findComet([twin, a], a), a);
	assert.equal(findComet([twin, b], a), twin);
	assert.equal(findComet([b, c], a), undefined);
});

test('the one after a deleted comet is chosen in its place, or the one before the last', () => {
	assert.equal(chosenAfterDelete([[a, b, c]], a), b);
	assert.equal(chosenAfterDelete([[a, b, c]], b), c);
	assert.equal(chosenAfterDelete([[a, b, c]], c), b);
});

test('its place is the one in the first list that has it and another', () => {
	// the comets a search finds, those the filters leave, and the whole database
	assert.equal(chosenAfterDelete([[a, c], [c, a, b], [a, b, c]], a), c);
	assert.equal(chosenAfterDelete([[a], [c, a, b], [a, b, c]], a), b, 'the only one found');
	assert.equal(chosenAfterDelete([[c], [c, a], [a, b, c]], a), c, 'hidden by the search');
	assert.equal(chosenAfterDelete([[c], [c], [a, b, c]], a), b, 'hidden by the filters');
	assert.equal(chosenAfterDelete([[a], [a], [a]], a), null, 'the last of the database');
	assert.equal(chosenAfterDelete([[], [], []], a), null);
});
