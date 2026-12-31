import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listMove } from '../../../../app/js/core/input/list.js';

/** where each key goes from an entry of a list of 34 with pages of 10 */
const from = (/** @type {number} */ index) => Object.fromEntries(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End']
	.map(key => [key, listMove(key, { index, count: 34, page: 10 })]));

test('the arrow keys move by one, the page keys by a page, Home and End to the ends', () => {
	assert.deepEqual(from(15), { ArrowDown: 16, ArrowUp: 14, PageDown: 25, PageUp: 5, Home: 0, End: 33 });
});

test('the ends stop them, and with none selected the first is the nearest', () => {
	assert.deepEqual(from(0), { ArrowDown: 1, ArrowUp: 0, PageDown: 10, PageUp: 0, Home: 0, End: 33 });
	assert.deepEqual(from(30), { ArrowDown: 31, ArrowUp: 29, PageDown: 33, PageUp: 20, Home: 0, End: 33 });
	assert.deepEqual(from(33), { ArrowDown: 33, ArrowUp: 32, PageDown: 33, PageUp: 23, Home: 0, End: 33 });
	assert.deepEqual(from(-1), { ArrowDown: 0, ArrowUp: 0, PageDown: 9, PageUp: 0, Home: 0, End: 33 });
});

test('any other key is not the list\'s', () => {
	for (const key of ['ArrowLeft', 'Enter', ' ', 'a', 'toString']) assert.equal(listMove(key, { index: 3, count: 34, page: 10 }), null, key);
});
