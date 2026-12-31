// Shared setup for the browser tests: requests that leave the local server are refused unless a
// test answers them, and any script error fails the test unless it expects it; the views in the
// navigation (VIEWS); the desktop's and the phone's window size, at which every view's pictures are
// taken (SIZES); stored data (seed); IndexedDB's open held (holdDatabase, landDatabase), the jobs sent
// to the Worker (holdJobs, landJobs), and a file of the app (holdFile); whether the app takes a key from
// the browser (takesKey).
import { test as base, expect } from '@playwright/test';

export const test = base.extend({
	// page errors and console errors a test provokes on purpose (one RegExp: test.use reads an
	// array as a value with its options)
	expectedErrors: [/** @type {RegExp | null} */ (null), { option: true }],
	page: async ({ page, expectedErrors }, use) => {
		/** @type {string[]} */
		const errors = [];
		page.on('pageerror', error => errors.push(error.message));
		page.on('console', message => {
			if (message.type() === 'error') errors.push(message.text());
		});
		await page.route(url => url.hostname !== '127.0.0.1', route => route.fulfill({ status: 404, body: '' }));
		await use(page);
		expect(errors.filter(error => !expectedErrors?.test(error)), 'errors on the page').toEqual([]);
	}
});

export { expect };

/** the views in the navigation, in order: [route key, heading] */
export const VIEWS = [
	['database', 'Database'],
	['ephemeris', 'Ephemeris'],
	['graph', 'Graph'],
	['orbit', 'Orbit Viewer'],
	['elements', 'Orbital Elements'],
	['update', 'Update'],
	['settings', 'Settings'],
	['help', 'Help']
];

/** the desktop's and the phone's window size, at which every view's pictures are taken, CSS pixels */
export const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

/**
 * stores settings and a database where the app keeps them (INTERNALS.md, Storage), then
 * reloads, so the app starts with them
 * @param {import('@playwright/test').Page} page
 * @param {{ settings?: object, database?: string }} stored settings without their version
 */
export async function seed(page, { settings, database }) {
	await page.goto('./');
	await page.evaluate(async ({ settings, database }) => {
		const stores = await import(new URL('js/adapters/key-value-stores.js', location.href).href);
		if (settings) await stores.createWebStorageStore(() => localStorage).put('comets.settings', JSON.stringify({ version: 1, ...settings }));
		if (database !== undefined) await stores.createIndexedDbStore({ factory: () => indexedDB, database: 'comets', store: 'kv' }).put('database', database);
	}, { settings, database });
	await page.reload();
}

/**
 * from the next load on, IndexedDB's open answers only once the test calls landDatabase
 * @param {import('@playwright/test').Page} page
 */
export async function holdDatabase(page) {
	await page.addInitScript(() => {
		const open = IDBFactory.prototype.open;
		/** @type {Array<() => void>} */
		const held = [];
		let landed = false;
		Object.assign(window, { landDatabase: () => { landed = true; held.splice(0).forEach(run => run()); } });
		IDBFactory.prototype.open = function (...args) {
			const request = open.apply(this, args);
			/** @type {((event: Event) => void) | null} */
			let onsuccess = null;
			// the handler the app sets runs later; the request's own one never does
			Object.defineProperty(request, 'onsuccess', { get: () => onsuccess, set: handler => { onsuccess = handler; } });
			request.addEventListener('success', event => {
				const run = () => onsuccess?.call(request, event);
				if (landed) run();
				else held.push(run);
			});
			return request;
		};
	});
}

/**
 * lets the held IndexedDB opens answer
 * @param {import('@playwright/test').Page} page
 */
export const landDatabase = page => page.evaluate(() => /** @type {any} */ (window).landDatabase());

/**
 * from now on, what the page sends its Worker waits until the test calls landJobs, so that a job
 * runs for as long as the test needs
 * @param {import('@playwright/test').Page} page
 */
export const holdJobs = page => page.evaluate(() => {
	const post = Worker.prototype.postMessage;
	/** @type {Array<() => void>} */
	const held = [];
	Object.assign(window, { landJobs: () => { Worker.prototype.postMessage = post; held.splice(0).forEach(run => run()); } });
	Worker.prototype.postMessage = function (/** @type {[any]} */ ...args) { held.push(() => post.apply(this, args)); };
});

/**
 * lets the Worker have what was held, and from now on what the page sends it
 * @param {import('@playwright/test').Page} page
 */
export const landJobs = page => page.evaluate(() => /** @type {any} */ (window).landJobs());

/**
 * from now on, a file of the app is answered only once the test lets it land, or fail
 * @param {import('@playwright/test').Page} page
 * @param {string} path under app/
 * @returns {Promise<{ land: () => void, fail: () => void }>}
 */
export async function holdFile(page, path) {
	/** @type {(landed: boolean) => void} */
	let settle = () => {};
	/** @type {Promise<boolean>} */
	const settled = new Promise(resolve => { settle = resolve; });
	await page.route(`**/app/${path}`, async route => {
		if (await settled) await route.continue();
		else await route.abort();
	});
	return { land: () => settle(true), fail: () => settle(false) };
}

/**
 * a keydown on an element, by script, so that no browser action follows: whether the app took it,
 * and so kept it from the browser
 * @param {import('@playwright/test').Locator} locator
 * @param {KeyboardEventInit} press the key, with the modifiers held
 * @returns {Promise<boolean>}
 */
export const takesKey = (locator, press) => locator.evaluate(
	(element, press) => !element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...press })), press);

/** the modifiers, one held at a time, as takesKey's press names them */
export const MODIFIERS = /** @type {const} */ (['altKey', 'ctrlKey', 'metaKey', 'shiftKey']);
