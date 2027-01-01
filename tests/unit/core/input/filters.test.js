import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFilter, MAX_FILTERS } from '../../../../app/js/core/comets/filter.js';
import { addRow, canAddRow, editRow, newRow, panelRows, removeRow, rowFilters } from '../../../../app/js/core/input/filters.js';

const NOW = Date.parse('2026-11-05T06:19:11Z');
const START = Date.parse('2026-10-01T00:00:00Z');
/** rows of four properties, one of each type of value and a second number, as + would not add them */
const ROWS = ['full', 'Tn', 'q', 'CurrentMag'].map(key => newRow(key, NOW));

test('a new row: the property\'s default compare, unchecked, empty, the default start date', () => {
	assert.deepEqual({ ...newRow('full', NOW) }, { property: 'full', checked: false, compare: 'contains', text: '', number: '', date: START });
	assert.deepEqual({ ...newRow('q', NOW) }, { property: 'q', checked: false, compare: 'lessThan', text: '', number: '', date: START });
	assert.equal(newRow('Tn', NOW).compare, 'greaterThan');
	assert.ok(Object.isFrozen(newRow('e', NOW)));
});

test('rows from filters put each text in the editor of its type, and give the same filters back', () => {
	const filters = [
		createFilter('full', { checked: true, text: 'halley, encke', compare: 'startsWith' }),
		createFilter('q', { checked: false, text: '1.5', compare: 'equals' }),
		createFilter('Tn', { checked: true, text: '2461406.5', compare: 'lessThan' })
	];
	const rows = panelRows(filters, NOW);
	assert.deepEqual(rows.map(r => ({ ...r })), [
		{ property: 'full', checked: true, compare: 'startsWith', text: 'halley, encke', number: '', date: START },
		{ property: 'q', checked: false, compare: 'equals', text: '', number: '1.5', date: START },
		{ property: 'Tn', checked: true, compare: 'lessThan', text: '', number: '', date: Date.parse('2027-01-01T00:00:00Z') }
	]);
	assert.deepEqual(rowFilters(rows), filters);
});

test('without filters there is one row to fill in, as + adds it, which filters nothing', () => {
	const rows = panelRows([], NOW);
	assert.deepEqual(rows.map(r => ({ ...r })), [{ ...newRow('full', NOW) }]);
	assert.deepEqual(rowFilters(rows), [createFilter('full')]);
});

test('the filters take each row\'s checkbox, compare and value', () => {
	const row = { ...newRow('full', NOW), text: '  halley ', number: '3' };
	assert.deepEqual(rowFilters([row, { ...row, property: 'P', compare: 'equals', checked: true }]),
		[createFilter('full', { text: 'halley' }), createFilter('P', { text: '3', compare: 'equals', checked: true })]);
});

test('a value makes its row checked, and emptying it unchecks it', () => {
	let rows = editRow(ROWS, 0, { text: 'atlas' });
	assert.equal(rows[0].checked, true);
	rows = editRow(rows, 0, { text: '   ' });
	assert.equal(rows[0].checked, false);
	assert.equal(rows[0].text, '   ');
	rows = editRow(rows, 2, { number: '0.5' });
	assert.equal(rows[2].checked, true);
	rows = editRow(rows, 2, { number: '' });
	assert.equal(rows[2].checked, false);
	assert.ok(Object.isFrozen(rows) && Object.isFrozen(rows[2]));
});

test('a date makes its row checked, even the same date', () => {
	const edited = editRow(ROWS, 1, { date: ROWS[1].date });
	assert.equal(edited[1].checked, true);
	assert.equal(edited[1].date, START);
});

test('a new property keeps the checkbox', () => {
	for (const checked of [true, false]) {
		const [row] = editRow([{ ...newRow('full', NOW), checked, text: 'atlas', compare: 'endsWith' }], 0, { property: 'q' });
		assert.deepEqual({ ...row }, { property: 'q', checked, compare: 'lessThan', text: 'atlas', number: '', date: START });
	}
});

test('the checkbox and the compare change alone', () => {
	const rows = editRow(editRow([newRow('q', NOW)], 0, { checked: true }), 0, { compare: 'greaterThan' });
	assert.deepEqual({ ...rows[0] }, { ...newRow('q', NOW), checked: true, compare: 'greaterThan' });
	assert.throws(() => editRow(rows, 0, /** @type {any} */ ({ colour: 'red' })), /unknown filter edit/);
});

test('an edit changes only its row', () => {
	const edited = editRow(ROWS, 3, { number: '12' });
	assert.equal(edited[3].number, '12');
	for (const i of [0, 1, 2]) assert.equal(edited[i], ROWS[i]);
});

test('+ adds Full name rows up to ten; remove takes out the row at its index', () => {
	/** @type {ReadonlyArray<Readonly<import('../../../../app/js/core/input/filters.js').PanelRow>>} */
	let rows = ROWS;
	while (canAddRow(rows)) rows = addRow(rows, NOW);
	assert.equal(rows.length, MAX_FILTERS);
	assert.deepEqual({ ...rows[9] }, { ...newRow('full', NOW) });
	assert.equal(addRow(rows, NOW), rows);
	rows = removeRow(rows, 1);
	assert.equal(rows.length, 9);
	assert.deepEqual(rows.slice(0, 3).map(r => r.property), ['full', 'q', 'CurrentMag']);
	assert.ok(canAddRow(rows));
	assert.deepEqual(removeRow([newRow('q', NOW)], 0), []);
});
