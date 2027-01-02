import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createComet } from '../../../../app/js/core/comets/comet.js';
import { createFilter } from '../../../../app/js/core/comets/filter.js';
import { fieldValue } from '../../../../app/js/core/comets/properties.js';
import { filterPickerList, pickerListOver, sortPickerList } from '../../../../app/js/core/input/comet-picker.js';

/** @typedef {import('../../../../app/js/core/comets/comet.js').Comet} Comet */

/** @param {string} full @param {number} q */
const comet = (full, q) => {
	const c = createComet({ full, id: '1P', q, e: 0.5 });
	assert.ok(c);
	return c;
};
const [a, b, c, d] = [comet('a', 3), comet('b', 1), comet('c', 2), comet('d', 1)];
const value = fieldValue;
const byDesignation = Object.freeze({ property: 'sortkey', ascending: true });
const fullNames = (/** @type {ReadonlyArray<Comet>} */ comets) => comets.map(x => x.full).join('');

test('the sort re-sorts the list as it is: equal comets keep their order', () => {
	const filters = Object.freeze([createFilter('q', { checked: true, text: '0', compare: 'greaterThan' })]);
	const list = Object.freeze({ comets: Object.freeze([d, a, b, c]), filters, sort: byDesignation });
	const sorted = sortPickerList(list, { property: 'q', ascending: true }, value);
	assert.equal(fullNames(sorted.comets), 'dbca');
	assert.deepEqual({ ...sorted.sort }, { property: 'q', ascending: true });
	assert.equal(sorted.filters, filters);
	assert.ok(Object.isFrozen(sorted) && Object.isFrozen(sorted.sort));
	assert.equal(fullNames(sortPickerList(sorted, { property: 'q', ascending: false }, value).comets), 'acdb');
	assert.equal(fullNames(list.comets), 'dabc');
});

test('a filter runs over the whole database, in database order through the picker\'s sort', () => {
	const database = [a, b, c, d];
	const rows = [createFilter('q', { checked: true, text: '2.5', compare: 'lessThan' }), createFilter('full')];
	const descending = Object.freeze({ property: 'q', ascending: false });
	const result = filterPickerList(database, rows, descending, value);
	assert.ok(result.ok);
	assert.equal(fullNames(result.value.comets), 'cbd');
	assert.deepEqual(result.value.filters, rows);
	assert.notEqual(result.value.filters, rows);
	assert.equal(result.value.sort, descending);
	// no checked row: the whole database
	const all = filterPickerList(database, [createFilter('full')], byDesignation, value);
	assert.ok(all.ok);
	assert.equal(fullNames(all.value.comets), 'abcd');
});

test('a changed database: the list again from its own filters, in database order through its sort', () => {
	const filters = Object.freeze([createFilter('q', { checked: true, text: '2.5', compare: 'lessThan' })]);
	const descending = Object.freeze({ property: 'q', ascending: false });
	const list = Object.freeze({ comets: Object.freeze([c, b]), filters, sort: descending });
	// d is new, b's record was replaced by an equal one, and c was deleted
	const twin = comet('b', 1);
	const relisted = pickerListOver(list, [d, a, twin], value);
	assert.deepEqual(relisted.comets, [d, twin]);
	assert.equal(relisted.comets[1], twin);
	assert.equal(relisted.filters, filters);
	assert.equal(relisted.sort, descending);
	assert.ok(Object.isFrozen(relisted));
	assert.deepEqual(pickerListOver(list, [], value).comets, []);
	// a row that is not checked filters nothing: the whole database
	assert.equal(fullNames(pickerListOver({ ...list, filters: [createFilter('full')] }, [d, c, a], value).comets), 'acd');
});

test('rows that do not validate give their error, by its row', () => {
	const rows = [createFilter('full'), createFilter('q', { checked: true, text: ' ' })];
	const result = filterPickerList([a, b], rows, byDesignation, value);
	assert.ok(!result.ok);
	assert.deepEqual(result.errors.map(e => ({ ...e })), [{ field: 'text', index: 1, message: 'Please enter value for "Perihelion distance"' }]);
});
