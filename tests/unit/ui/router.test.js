import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entriesToView, parseRoute } from '../../../app/js/ui/shell/router.js';
import { DEFAULT_ROUTE, ROUTES } from '../../../app/js/ui/shell/routes.js';

const keys = ['database', 'graph'];

test('a known route with its parameters', () => {
	const route = parseRoute('#/graph?tab=2', keys, 'database');
	assert.equal(route.key, 'graph');
	assert.equal(route.params.get('tab'), '2');
	assert.ok(route.canonical);
});

test('an empty, unknown or malformed hash opens the fallback', () => {
	for (const hash of ['', '#', '#/', '#/nope', '#graph', '#/Graph', '#/graph/x']) {
		const route = parseRoute(hash, keys, 'database');
		assert.equal(route.key, 'database', hash);
		assert.equal(route.canonical, false, hash);
	}
});

test('from a dialog route, the last view\'s entry is past every entry of the dialog\'s before it, and counts only if that view is under it', () => {
	const isDialog = (/** @type {string} */ hash) => hash.startsWith('#/update');
	const isGraph = (/** @type {string} */ hash) => hash === '#/graph';
	/** @param {string[]} hashes the app's own entries; `other` is another document's */
	const entriesOf = (...hashes) => hashes.map(hash => ({
		url: `http://localhost/app/${hash === 'other' ? 'other.html' : hash}`,
		sameDocument: hash !== 'other'
	}));
	/** @type {[string[], number, number][]} the entries, the current one's index, the count with the Graph view under the dialog */
	const cases = [
		[['#/graph', '#/update'], 1, 1],
		[['#/graph', '#/update', '#/update', '#/update?automatic'], 3, 3],
		// Back to the first of them
		[['#/graph', '#/update', '#/update?automatic', '#/update'], 1, 1],
		// the nearest view's, not an earlier one's
		[['#/graph', '#/update', '#/graph', '#/update'], 3, 1],
		// another view's before it
		[['#/help', '#/update', '#/graph'], 1, 0],
		[['#/graph', '#/help', '#/update'], 2, 0],
		// the app started on the dialog, with a view's entry after it
		[['#/update', '#/graph'], 0, 0],
		[['#/update', '#/update'], 1, 0],
		// the app loaded on it, after another page
		[['#/graph', 'other', '#/update', '#/update'], 3, 0]
	];
	for (const [hashes, current, count] of cases) {
		assert.equal(entriesToView(entriesOf(...hashes), current, isDialog, isGraph), count, `${hashes.join(' ')}, at ${current}`);
	}
	assert.equal(entriesToView([{ url: null, sameDocument: false }, ...entriesOf('#/update')], 1, isDialog, isGraph), 0, 'an entry without a URL');
});

test('the route table: unique keys the parser accepts, and the default among them', () => {
	const tableKeys = ROUTES.map(route => route.key);
	assert.equal(new Set(tableKeys).size, tableKeys.length);
	assert.ok(tableKeys.includes(DEFAULT_ROUTE));
	for (const key of tableKeys) assert.equal(parseRoute(`#/${key}`, tableKeys, DEFAULT_ROUTE).key, key);
});
