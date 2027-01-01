import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUICK_SELECTIONS, quickSelect, rebindSelection, selectedAfterChange } from '../../../../app/js/core/comets/selection.js';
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

test('the comet selected after a change is the one before, also where the search hides it', () => {
	const first = { inTable: 0, inAll: 0 };
	assert.equal(selectedAfterChange([a, b, c], [a, b, c], b, first), b);
	assert.equal(selectedAfterChange([a, b, c], [c], b, first), b);
	// an import replaces the records: the comet is found again by its full name
	const [a2, b2, c2] = [comet('a', 3), comet('b', 1), comet('c', 1)];
	assert.notEqual(c2, c);
	assert.equal(selectedAfterChange([a2, b2, c2], [a2], c, first), c2);
});

test('otherwise it is the one at the index in the table, or among all where the table has none', () => {
	const first = { inTable: 0, inAll: 0 };
	assert.equal(selectedAfterChange([c, a], [c, a], b, first), c, 'gone: the first');
	assert.equal(selectedAfterChange([c, a], [a], b, first), a, 'the first the search finds');
	assert.equal(selectedAfterChange([c, a], [], b, first), c);
	assert.equal(selectedAfterChange([], [], a, first), null);
	// after Delete: the same place, or the last
	assert.equal(selectedAfterChange([a, c], [a, c], null, { inTable: 1, inAll: 1 }), c);
	assert.equal(selectedAfterChange([a, c], [a, c], null, { inTable: 2, inAll: 2 }), c);
	assert.equal(selectedAfterChange([a, b, c], [a, b], null, { inTable: 2, inAll: 3 }), b);
	assert.equal(selectedAfterChange([a, b, c], [], null, { inTable: 0, inAll: 1 }), b);
	assert.equal(selectedAfterChange([a, b, c], [a], null, { inTable: -1, inAll: 2 }), c, 'the search hid the one deleted');
});
