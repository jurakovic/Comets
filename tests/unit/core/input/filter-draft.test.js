import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFilter } from '../../../../app/js/core/comets/filter.js';
import { draftFilter, draftOf, draftText, editDraft, newDraft, withDraft } from '../../../../app/js/core/input/filter-draft.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';

const NOW = Date.parse('2026-10-18T12:00:00Z');
const START = Date.parse('2026-09-01T00:00:00Z');

test('a new draft: the property\'s default compare, empty fields, the default start date', () => {
	assert.deepEqual({ ...newDraft('CurrentMag', NOW) }, { property: 'CurrentMag', compare: 'lessThan', text: '', number: '', date: START });
	assert.equal(newDraft('full', NOW).compare, 'contains');
	assert.equal(newDraft('Tn', NOW).compare, 'greaterThan');
	assert.ok(Object.isFrozen(newDraft('e', NOW)));
});

test('a filter\'s text goes into the editor of its type, and comes back from it', () => {
	const noon = Date.parse('2026-10-18T12:00:00Z');
	for (const [filter, draft] of /** @type {const} */ ([
		[createFilter('full', { checked: true, text: 'halley, encke', compare: 'startsWith' }), { property: 'full', compare: 'startsWith', text: 'halley, encke', number: '', date: START }],
		[createFilter('q', { checked: true, text: '1.5', compare: 'equals' }), { property: 'q', compare: 'equals', text: '', number: '1.5', date: START }],
		[createFilter('Tn', { checked: true, text: '2461332', compare: 'lessThan' }), { property: 'Tn', compare: 'lessThan', text: '', number: '', date: noon }]
	])) {
		assert.deepEqual({ ...draftOf(filter, NOW) }, draft);
		assert.deepEqual(draftFilter(draftOf(filter, NOW)), filter);
	}
});

test('the value that counts is the shown editor\'s, trimmed; a date as its JD', () => {
	const draft = { ...newDraft('full', NOW), text: '  halley ', number: ' 3', date: NOW };
	assert.equal(draftText(draft), 'halley');
	assert.equal(draftText({ ...draft, property: 'P' }), '3');
	assert.equal(draftText({ ...draft, property: 'Tn' }), '2461332');
	assert.equal(draftText({ ...draft, property: 'Tn' }), String(instantToJd(NOW)));
});

test('a new property takes its default compare and keeps every editor\'s value', () => {
	let draft = editDraft(newDraft('full', NOW), { text: 'atlas' });
	draft = editDraft(draft, { compare: 'endsWith' });
	assert.equal(draft.compare, 'endsWith');
	draft = editDraft(draft, { property: 'q' });
	draft = editDraft(draft, { number: '2' });
	draft = editDraft(draft, { compare: 'equals' });
	draft = editDraft(draft, { property: 'Tn' });
	draft = editDraft(draft, { date: NOW });
	assert.deepEqual({ ...draft }, { property: 'Tn', compare: 'greaterThan', text: 'atlas', number: '2', date: NOW });
	assert.equal(draftText(editDraft(draft, { property: 'e' })), '2');
	draft = editDraft(draft, { property: 'name' });
	assert.equal(draft.compare, 'contains');
	assert.equal(draftText(draft), 'atlas');
	assert.ok(Object.isFrozen(draft));
	assert.throws(() => editDraft(draft, /** @type {any} */ ({ colour: 'red' })), /unknown filter edit: colour/);
});

test('the edited filter takes its place among the others once it has a value', () => {
	const others = Object.freeze([createFilter('q', { checked: true, text: '1' }), createFilter('e', { checked: true, text: '0.5' })]);
	const draft = newDraft('CurrentMag', NOW);
	assert.equal(withDraft(others, 1, draft), others);
	assert.equal(withDraft(others, 1, editDraft(draft, { number: '-' })), others);
	const filter = createFilter('CurrentMag', { checked: true, text: '16' });
	for (const [at, expected] of /** @type {const} */ ([[0, [filter, ...others]], [1, [others[0], filter, others[1]]], [2, [...others, filter]]])) {
		assert.deepEqual(withDraft(others, at, editDraft(draft, { number: '16' })), expected);
	}
	// a date always has one
	assert.deepEqual(withDraft([], 0, editDraft(draft, { property: 'Tn' })), [createFilter('Tn', { checked: true, text: '2461284.5' })]);
});
