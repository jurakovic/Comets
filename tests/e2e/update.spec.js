// The Update dialog: the first-run download, the preview counts, an Import that waits for the
// stored database, a local file, errors, Cancel, automatic mode, the dialog route over the view, the
// import result browser, and Esc with a question under them, with the MPC URL answered from the vectors.
import { readFileSync } from 'node:fs';
import { expect, holdDatabase, holdFile, landDatabase, seed, test } from './fixtures.js';

const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const FULL = vector('import/full/Soft00Cmt.txt');
const MERGE = JSON.parse(vector('import-merge.json'));
const SAMPLE = vector(MERGE.oldFile);
const NEW = vector(MERGE.newFile);
const CORS = { 'access-control-allow-origin': '*', 'content-type': 'text/plain' };

/** the counts import-merge.json's results make, as the preview writes them */
function mergeCounts() {
	/** @param {string} result */
	const count = result => MERGE.result.filter((/** @type {{ importResult: string }} */ c) => c.importResult === result).length;
	return `${count('New')}, ${count('Update')}, ${count('NoChanges')}; ${MERGE.result.length}`;
}

/**
 * answers the MPC URL with text
 * @param {import('@playwright/test').Page} page
 * @param {string} body
 */
const answerMpc = (page, body) => page.route(MPC_URL, route => route.fulfill({ status: 200, headers: CORS, body }));

/** @param {import('@playwright/test').Page} page */
const dialogOf = page => page.getByRole('dialog', { name: 'Update' });

test('first run: the download is previewed, imported, stored and found again after a reload', async ({ page }) => {
	await answerMpc(page, FULL);
	await page.goto('./');
	await expect(page.locator('.shell-status__count')).toHaveText('Comets: 0');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('.update-view__format')).toHaveText('(no file selected)');
	await expect(dialog.locator('.update-view__counts')).toHaveText('-');
	await expect(dialog.getByRole('link', { name: 'Open in browser' })).toHaveAttribute('href', MPC_URL);
	await dialog.getByRole('button', { name: 'Download' }).click();
	await expect(dialog.locator('.update-view__format')).toHaveText('MPC (Soft00Cmt)');
	const counts = dialog.locator('.update-view__counts');
	await expect(counts).toHaveText('963, 0, 0; 963');
	await expect(counts).toHaveAttribute('title', 'New, updates, no changes; total');
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Import complete' })).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
	await expect(page.locator('.shell-status__count')).toHaveText('Comets: 963');
	await expect(page.locator('.shell-nav a[href="#/update"]')).toContainText('today');
	await page.reload();
	await expect(page.locator('.shell-status__count')).toHaveText('Comets: 963');
});

test('the preview counts a download merged into the database, as import-merge.json says', async ({ page }) => {
	await answerMpc(page, NEW);
	await seed(page, { database: SAMPLE });
	await page.goto('./#/update');
	const dialog = dialogOf(page);
	await dialog.getByRole('button', { name: 'Download' }).click();
	await expect(dialog.locator('.update-view__counts')).toHaveText(mergeCounts());
	expect(mergeCounts()).toBe('1, 1, 33; 35');
});

test('before the stored database has loaded: no empty state, and an Import waits for the load and is kept', async ({ page }) => {
	await seed(page, { database: SAMPLE });
	await holdDatabase(page);
	await page.reload();
	const view = page.locator('[data-view="database"]');
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Database');
	await expect(view).toHaveAttribute('aria-busy', 'true');
	await expect(view.getByText('The database is empty.')).toBeHidden();
	await expect(view.getByRole('link', { name: 'Download comet elements' })).toBeHidden();

	await page.goto('./#/update');
	const dialog = dialogOf(page);
	await dialog.getByLabel('Choose file').setInputFiles({ name: 'merge-new.txt', mimeType: 'text/plain', buffer: Buffer.from(NEW) });
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog.getByRole('button', { name: 'Import' })).toBeDisabled();
	await landDatabase(page);
	await expect(dialog).toBeHidden();
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Database (35 comets)');
	await expect(view).toHaveAttribute('aria-busy', 'false');
	await page.reload();
	await landDatabase(page);
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Database (35 comets)');
});

test('an Import that waited for the load leaves a later opening of the dialog open', async ({ page }) => {
	await seed(page, { database: SAMPLE });
	await holdDatabase(page);
	await page.reload();
	const view = page.locator('[data-view="database"]');
	await expect(view).toHaveAttribute('aria-busy', 'true');
	const nav = page.locator('.shell-nav a[href="#/update"]');
	await nav.click();
	const dialog = dialogOf(page);
	const importButton = dialog.getByRole('button', { name: 'Import' });
	await dialog.getByLabel('Choose file').setInputFiles({ name: 'merge-new.txt', mimeType: 'text/plain', buffer: Buffer.from(NEW) });
	await importButton.click();
	await expect(importButton).toBeDisabled();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await nav.click();
	await expect(dialog).toBeVisible();
	await dialog.getByLabel('Choose file').setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from(SAMPLE) });
	await expect(importButton).toBeEnabled();
	await landDatabase(page);
	// the first Import applies and says so; the dialog opened since stays, with its file
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Database (35 comets)');
	await expect(page.getByRole('status').filter({ hasText: 'Import complete' })).toBeVisible();
	await expect(dialog).toBeVisible();
	await expect(dialog.getByText('sample.txt')).toBeVisible();
	await expect(importButton).toBeEnabled();
});

test('a local file, chosen or dropped and decoded by its byte-order mark, is the candidate', async ({ page }) => {
	await seed(page, { database: SAMPLE });
	await page.goto('./#/update');
	const dialog = dialogOf(page);
	await dialog.getByLabel('Choose file').setInputFiles({ name: 'merge-new.txt', mimeType: 'text/plain', buffer: Buffer.from(NEW) });
	await expect(dialog.locator('.update-view__file-name')).toHaveText('merge-new.txt');
	await expect(dialog.locator('.update-view__counts')).toHaveText('1, 1, 33; 35');

	// UTF-16 with its byte-order mark, dropped on the zone
	const utf16 = [0xff, 0xfe, ...Buffer.from(SAMPLE, 'utf16le')];
	await dialog.locator('.update-view__drop').evaluate((zone, bytes) => {
		const transfer = new DataTransfer();
		transfer.items.add(new File([new Uint8Array(bytes)], 'sample-utf16.txt'));
		zone.dispatchEvent(new DragEvent('dragover', { dataTransfer: transfer, bubbles: true, cancelable: true }));
		zone.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
	}, utf16);
	await expect(dialog.locator('.update-view__file-name')).toHaveText('sample-utf16.txt');
	await expect(dialog.locator('.update-view__counts')).toHaveText('0, 0, 34; 34');

	// a file has no last update; without Close when finished the dialog stays, its counts afresh
	await dialog.getByLabel('Choose file').setInputFiles({ name: 'merge-new.txt', mimeType: 'text/plain', buffer: Buffer.from(NEW) });
	await dialog.getByRole('checkbox', { name: 'Close when finished' }).uncheck();
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(page.locator('.shell-status__count')).toHaveText('Comets: 35');
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('.update-view__counts')).toHaveText('0, 0, 35; 35');
	await expect(page.locator('.shell-nav a[href="#/update"]')).toContainText('never');
});

test.describe('a failed download', () => {
	// the browser logs the failed requests the test makes
	test.use({ expectedErrors: /Failed to load resource|net::ERR_FAILED/ });

	test('errors: the HTTP status, an empty body, and the cross-origin hint for another URL', async ({ page }) => {
		await page.route(MPC_URL, route => route.fulfill({ status: 404, headers: CORS, body: 'Not here' }));
		await page.goto('./#/update');
		const dialog = dialogOf(page);
		await dialog.getByRole('button', { name: 'Download' }).click();
		await expect(dialog.getByRole('alert')).toHaveText('Download failed: HTTP 404 Not Found.');
		await expect(dialog.locator('.update-view__counts')).toHaveText('-');

		await page.unroute(MPC_URL);
		await answerMpc(page, '');
		await dialog.getByRole('button', { name: 'Download' }).click();
		await expect(dialog.getByRole('alert')).toHaveText('Download failed: the response is empty.');

		const other = 'https://example.org/elements.txt';
		await page.route(other, route => route.abort('failed'));
		await seed(page, { settings: { downloadUrl: other } });
		await page.goto('./#/update');
		await expect(dialogOf(page).locator('.update-view__url')).toHaveText(other);
		await dialogOf(page).getByRole('button', { name: 'Download' }).click();
		await expect(dialogOf(page).getByRole('alert')).toHaveText(
			'Download failed: network error. The server must allow cross-origin requests (CORS) from this page, or the browser refuses the download.');
	});
});

test('an empty URL, or one without a scheme, fails the download without a request', async ({ page }) => {
	for (const downloadUrl of ['', 'minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt']) {
		await seed(page, { settings: { downloadUrl } });
		await page.goto('./#/update');
		const dialog = dialogOf(page);
		await expect(dialog).toBeVisible();
		/** @type {string[]} */
		const requests = [];
		const record = (/** @type {import('@playwright/test').Request} */ request) => { requests.push(request.url()); };
		page.on('request', record);
		await dialog.getByRole('button', { name: 'Download' }).click();
		await expect(dialog.getByRole('alert')).toHaveText('Download failed: the URL is not valid.');
		page.off('request', record);
		expect(requests).toEqual([]);
		await expect(dialog.locator('.update-view__format')).toHaveText('(no file selected)');
	}
});

test('Cancel stops a download that shows its progress', async ({ page }) => {
	await page.route(MPC_URL, () => {});
	await page.goto('./#/update');
	const dialog = dialogOf(page);
	await dialog.getByRole('button', { name: 'Download' }).click();
	await expect(dialog.getByRole('progressbar', { name: 'Download progress' })).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'Download' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog.getByRole('progressbar')).toBeHidden();
	await expect(dialog.getByRole('button', { name: 'Download' })).toBeEnabled();
	await expect(dialog.getByRole('alert')).toBeHidden();
});

test('automatic mode from the start-up question: the download at once, no local file, closed by Import', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-10-18T12:00:00Z'));
	await answerMpc(page, NEW);
	await seed(page, { settings: { lastUpdateDate: '2026-10-08T12:00:00.000Z' }, database: SAMPLE });
	await page.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await expect(dialog.locator('.update-view__counts')).toHaveText('1, 1, 33; 35');
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await expect(dialog.getByRole('checkbox', { name: 'Close when finished' })).toBeHidden();
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
	await expect(page.locator('.shell-status__count')).toHaveText('Comets: 35');
	await expect(page.locator('.shell-nav a[href="#/update"]')).toContainText('today');
});

test('the dialog stays over the view it was opened from; Esc and Close go back to it', async ({ page }) => {
	await page.goto('./#/graph');
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await expect(page.locator('.shell-nav a[href="#/update"]')).toHaveAttribute('aria-current', 'page');
	await expect(page).toHaveTitle('Update - Comets');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page).toHaveTitle('Graph - Comets');

	// opened by a reload: the default view goes under it, and Close goes there
	await page.goto('./#/update');
	await page.reload();
	await expect(dialogOf(page)).toBeVisible();
	await expect(page.locator('[data-view="database"]')).toBeVisible();
	await dialogOf(page).getByRole('button', { name: 'Close' }).click();
	await expect(dialogOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
});

/**
 * the Update dialog opened from the navigation while the Graph view, navigated to before it, is
 * still loading
 * @param {import('@playwright/test').Page} page
 * @param {boolean} starting the app starts on the Graph view, rather than going to it from the Database view
 */
async function openOverLoadingGraph(page, starting) {
	const graphView = await holdFile(page, 'js/ui/views/graph/graph-view.js');
	if (starting) {
		await page.goto('./#/graph');
	} else {
		await page.goto('./');
		await expect(page.locator('[data-view="database"]')).toBeVisible();
		await page.locator('.shell-nav a[href="#/graph"]').click();
	}
	await page.locator('.shell-nav a[href="#/update"]').click();
	await expect(page).toHaveURL(/#\/update$/);
	return graphView;
}

for (const starting of [false, true]) {
	const from = starting ? 'as the app starts' : 'from another view';

	test(`the dialog opened while a view loads ${from} shows over that view, and goes back to it`, async ({ page }) => {
		const graphView = await openOverLoadingGraph(page, starting);
		graphView.land();
		const dialog = dialogOf(page);
		await expect(dialog).toBeVisible();
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
		await expect(page.locator('.shell-view > :not([hidden])')).toHaveCount(1);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(/#\/graph$/);
		await expect(page).toHaveTitle('Graph - Comets');
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
		// back past its entry, which Forward finds again
		await page.goForward();
		await expect(dialog).toBeVisible();
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
	});

	test.describe(() => {
		test.use({ expectedErrors: /Failed to load resource|dynamically imported module/ });

		test(`the dialog opened while a view loads ${from} shows over the Database view when that view fails, and Close and Esc go back there`, async ({ page }) => {
			const graphView = await openOverLoadingGraph(page, starting);
			graphView.fail();
			const dialog = dialogOf(page);
			await expect(dialog).toBeVisible();
			await expect(page.locator('[data-view="database"]')).toBeVisible();
			await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*graph-view\.js/);
			const backOnDatabase = async () => {
				await expect(dialog).toBeHidden();
				await expect(page).toHaveURL(/#\/database$/);
				await expect(page.locator('.shell-nav a[href="#/database"]')).toHaveAttribute('aria-current', 'page');
				await expect(page).toHaveTitle('Database - Comets');
				await expect(page.locator('[data-view="database"]')).toBeVisible();
			};
			await dialog.getByRole('button', { name: 'Close' }).click();
			await backOnDatabase();
			await page.locator('.shell-nav a[href="#/update"]').click();
			await expect(dialog).toBeVisible();
			await page.keyboard.press('Escape');
			await backOnDatabase();
			// not back to the failed view, whose load would fail again
			await expect(page.getByRole('alert')).toHaveCount(1);
		});
	});
}

test.describe(() => {
	test.use({ expectedErrors: /Failed to load resource|dynamically imported module/ });

	for (const starting of [false, true]) {
		const from = starting ? 'as the app starts on it' : 'over a view still loading';
		const [key, title] = starting ? ['database', 'Database'] : ['graph', 'Graph'];

		test(`the dialog that fails to load ${from}: the view under it shows without it, and its link tries again`, async ({ page }) => {
			await page.route('**/js/ui/views/update/update-view.js', route => route.abort(), { times: 1 });
			if (starting) await page.goto('./#/update');
			else (await openOverLoadingGraph(page, true)).land();
			const under = page.locator(`[data-view="${key}"]`);
			const link = page.locator('.shell-nav a[href="#/update"]');
			await expect(under).toBeVisible();
			await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*update-view\.js/);
			await expect(page.locator(`.shell-nav a[href="#/${key}"]`)).toHaveAttribute('aria-current', 'page');
			await expect(page).toHaveTitle(`${title} - Comets`);
			await link.click();
			const dialog = dialogOf(page);
			await expect(dialog).toBeVisible();
			await expect(link).toHaveAttribute('aria-current', 'page');
			await dialog.getByRole('button', { name: 'Close' }).click();
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL(new RegExp(`#/${key}$`));
			await expect(under).toBeVisible();
			await expect(page.getByRole('alert')).toHaveCount(1);
		});
	}

	for (const [starting, opened] of /** @type {const} */ ([[true, 'as the app starts on it'], [false, 'as the default view loads']])) {
		test(`the dialog opened ${opened} shows with no view under it when the default view fails, and Close tries that view again`, async ({ page }) => {
			// its first load, and any made as the dialog opens
			const databaseView = await holdFile(page, 'js/ui/views/database/database-view.js*');
			await page.goto(starting ? './#/update' : './');
			if (!starting) await page.locator('.shell-nav a[href="#/update"]').click();
			databaseView.fail();
			const dialog = dialogOf(page);
			await expect(dialog).toBeVisible();
			await expect(page.locator('.shell-view > *')).toHaveCount(0);
			await expect(page.locator('.shell-nav a[href="#/update"]')).toHaveAttribute('aria-current', 'page');
			await expect(page).toHaveTitle('Update - Comets');
			await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*database-view\.js/);
			await page.unroute('**/app/js/ui/views/database/database-view.js*');
			await dialog.getByRole('button', { name: 'Close' }).click();
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL(/#\/database$/);
			await expect(page.locator('[data-view="database"]')).toBeVisible();
			await expect(page).toHaveTitle('Database - Comets');
			await expect(page.getByRole('alert')).toHaveCount(1);
		});
	}

	for (const way of ['Close', 'Esc']) {
		test(`${way} on the dialog with no view under it closes it when the default view fails again, and a click on that view's link tries again`, async ({ page }) => {
			await page.route('**/js/ui/views/database/database-view.js*', route => route.abort(), { times: 2 });
			await page.goto('./#/update');
			const dialog = dialogOf(page);
			await expect(dialog).toBeVisible();
			if (way === 'Close') await dialog.getByRole('button', { name: 'Close' }).click();
			else await page.keyboard.press('Escape');
			await expect(page.getByRole('alert')).toHaveCount(2);
			await expect(dialog).toBeHidden();
			await expect(page).toHaveURL(/#\/database$/);
			// no route is shown
			await expect(page).toHaveTitle('Comets');
			await expect(page.locator('.shell-nav [aria-current]')).toHaveCount(0);
			await page.locator('.shell-nav a[href="#/database"]').click();
			await expect(page.locator('[data-view="database"]')).toBeVisible();
			await expect(page.getByRole('alert')).toHaveCount(2);
		});
	}

	test('the dialog navigated to twice before it fails to load is reported once, and its link tries again', async ({ page }) => {
		const updateView = await holdFile(page, 'js/ui/views/update/update-view.js');
		await page.goto('./#/graph');
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
		await page.goto('./#/update?automatic');
		// the address the link has, so that a click on it fires no hashchange
		await page.goto('./#/update');
		updateView.fail();
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*update-view\.js/);
		await expect(page.locator('.shell-nav a[href="#/graph"]')).toHaveAttribute('aria-current', 'page');
		await page.locator('.shell-nav a[href="#/update"]').click();
		await expect(dialogOf(page)).toBeVisible();
		await expect(page.getByRole('alert')).toHaveCount(1);
	});

	test('the default view that fails to load under the dialog navigated to twice is reported once', async ({ page }) => {
		const databaseView = await holdFile(page, 'js/ui/views/database/database-view.js');
		await page.goto('./#/update?automatic');
		await page.goto('./#/update');
		databaseView.fail();
		await expect(dialogOf(page)).toBeVisible();
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*database-view\.js/);
		await expect(page.getByRole('alert')).toHaveCount(1);
	});

	test('a view navigated to from the dialog that fails to load closes it, for the view under it', async ({ page }) => {
		await page.route('**/js/ui/views/graph/graph-view.js', route => route.abort());
		await page.goto('./#/elements');
		await page.locator('.shell-nav a[href="#/update"]').click();
		const dialog = dialogOf(page);
		await expect(dialog).toBeVisible();
		await page.goto('./#/graph');
		await expect(dialog).toBeHidden();
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await expect(page.locator('.shell-nav a[href="#/elements"]')).toHaveAttribute('aria-current', 'page');
		await expect(page).toHaveTitle('Elements - Comets');
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*graph-view\.js/);
	});
});

test('the dialog navigated to twice before it has loaded: one Close goes back to the view', async ({ page }) => {
	await answerMpc(page, NEW);
	const updateView = await holdFile(page, 'js/ui/views/update/update-view.js');
	await page.goto('./#/graph');
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	// two history entries, the first one's navigation overtaken by the second
	await page.goto('./#/update');
	await page.goto('./#/update?automatic');
	updateView.land();
	const dialog = dialogOf(page);
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page).toHaveTitle('Graph - Comets');
});

test('the dialog\'s link clicked twice while it loads: Back to its entry, then Close, goes back to the view', async ({ page }) => {
	await answerMpc(page, NEW);
	const updateView = await holdFile(page, 'js/ui/views/update/update-view.js');
	await page.goto('./#/graph');
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	const link = page.locator('.shell-nav a[href="#/update"]');
	await link.click();
	await link.click();
	await page.goto('./#/update?automatic');
	updateView.land();
	const dialog = dialogOf(page);
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await page.evaluate(() => history.back());
	await expect(dialog.getByLabel('Choose file')).toBeEnabled();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
});

test('the dialog\'s own URL navigated to while it is open: one Close goes back to the view', async ({ page }) => {
	await page.goto('./#/graph');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	// an entry with the same hash, which fires no hashchange, as an extension's navigation adds it
	const entries = await page.evaluate(() => history.length);
	await page.goto('./#/update');
	expect(await page.evaluate(() => history.length), 'history entries').toBe(entries + 1);
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
});

test('a jump between two of the dialog\'s entries with the same hash: Close goes back to the view', async ({ page }) => {
	await answerMpc(page, NEW);
	await page.goto('./#/graph');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await page.goto('./#/update?automatic');
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await page.goto('./#/update');
	await expect(dialog.getByLabel('Choose file')).toBeEnabled();
	// as from the browser's history menu; the hash stays, so no hashchange tells of it
	await page.evaluate(() => new Promise(resolve => {
		addEventListener('popstate', resolve, { once: true });
		history.go(-2);
	}));
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
});

test('Close while a view navigated to from the dialog loads leaves for that view', async ({ page }) => {
	const graphView = await holdFile(page, 'js/ui/views/graph/graph-view.js');
	await page.goto('./');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	let loads = 0;
	page.on('load', () => { loads += 1; });
	await page.goto('./#/graph');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeVisible();
	graphView.land();
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page).toHaveTitle('Graph - Comets');
	expect(loads, 'reloads of the page').toBe(0);
});

test('Esc while a view navigated to from the dialog loads closes the dialog at once, and the route follows when that view shows', async ({ page }) => {
	const graphView = await holdFile(page, 'js/ui/views/graph/graph-view.js');
	await page.goto('./#/elements');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await page.goto('./#/graph');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(page.locator('[data-view="elements"]')).toBeVisible();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page).toHaveTitle('Update - Comets');
	await expect(page.locator('.shell-nav a[href="#/update"]')).toHaveAttribute('aria-current', 'page');
	graphView.land();
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await expect(page.locator('[data-view="elements"]')).toBeHidden();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page).toHaveTitle('Graph - Comets');
});

test('the dialog navigated to again while a view navigated to from it loads: one Close goes back to that view', async ({ page }) => {
	await answerMpc(page, NEW);
	const graphView = await holdFile(page, 'js/ui/views/graph/graph-view.js');
	await page.goto('./');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await page.goto('./#/graph');
	await page.goto('./#/update?automatic');
	graphView.land();
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
});

test('Back into the dialog the app started on: Close goes to the view under it', async ({ page }) => {
	await page.goto('./#/update');
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await page.goto('./#/graph');
	await expect(dialog).toBeHidden();
	// by script, since the browser's Back may skip an entry left without a gesture
	await page.evaluate(() => history.back());
	await expect(dialog).toBeVisible();
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
});

test('Back into the dialog over another view than it was opened from: Close goes to the view under it', async ({ page }) => {
	await page.goto('./#/graph');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	await page.goto('./#/elements');
	await expect(dialog).toBeHidden();
	await expect(page.locator('[data-view="elements"]')).toBeVisible();
	await page.evaluate(() => history.back());
	await expect(dialog).toBeVisible();
	await expect(page.locator('[data-view="elements"]')).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/elements$/);
	await expect(page).toHaveTitle('Elements - Comets');
	await expect(page.locator('[data-view="elements"]')).toBeVisible();
});

test('Yes to the start-up question over an open dialog: Close goes back to the view, and so do Back and Forward', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-10-18T12:00:00Z'));
	await answerMpc(page, NEW);
	await seed(page, { settings: { lastUpdateDate: '2026-10-08T12:00:00.000Z' }, database: SAMPLE });
	await holdDatabase(page);
	await page.goto('./#/graph');
	await page.reload();
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog.getByLabel('Choose file')).toBeEnabled();
	// the question comes once the database has loaded, over the dialog; Yes opens #/update?automatic
	await landDatabase(page);
	await page.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
	await expect(page).toHaveURL(/#\/update\?automatic$/);
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);

	// Forward into both entries at once, Back to the first, Esc: the view again
	await page.goForward();
	await expect(dialog.getByLabel('Choose file')).toBeEnabled();
	await page.goForward();
	await expect(dialog.getByLabel('Choose file')).toBeDisabled();
	await page.goBack();
	await expect(dialog.getByLabel('Choose file')).toBeEnabled();
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
});

test('a close event that comes after the dialog was opened again does not leave it', async ({ page }) => {
	await page.goto('./#/graph');
	await page.locator('.shell-nav a[href="#/update"]').click();
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	// the event hide() queued when the dialog closed, arriving after the next show()
	await dialog.evaluate(element => element.dispatchEvent(new Event('close')));
	await expect(page).toHaveURL(/#\/update$/);
	await expect(dialog).toBeVisible();
});

test('View browses the merged list by import result, read-only, over the dialog', async ({ page }) => {
	await answerMpc(page, NEW);
	await seed(page, { database: SAMPLE });
	await page.goto('./#/update');
	const dialog = dialogOf(page);
	await expect(dialog.getByRole('button', { name: 'View' })).toBeDisabled();
	await dialog.getByRole('button', { name: 'Download' }).click();
	await dialog.getByRole('button', { name: 'View' }).click();
	const browser = page.getByRole('dialog', { name: /^Database/ });
	await expect(browser).toBeVisible();
	const choice = browser.getByLabel('Import result');
	await expect(choice).toHaveValue('New');
	await expect(browser.getByRole('option', { name: 'New comets' })).toBeAttached();
	const list = browser.getByRole('listbox', { name: 'Comets' });
	const title = browser.getByRole('heading', { name: /^Database/ });
	await expect(title).toHaveText('Database (1/35 comets)');
	await expect(list.getByRole('option')).toHaveText(['21P/Giacobini-Zinner']);
	await expect(browser.getByRole('heading', { name: '21P/Giacobini-Zinner', exact: true })).toBeVisible();
	await choice.selectOption({ label: 'Updates' });
	await expect(list.getByRole('option')).toHaveText(['2P/Encke']);
	await choice.selectOption({ label: 'No changes' });
	await expect(list.getByRole('option')).toHaveCount(33);
	await choice.selectOption({ label: 'All comets' });
	await expect(title).toHaveText('Database (35 comets)');
	await expect(list.getByRole('option')).toHaveText(MERGE.result.map((/** @type {{ full: string }} */ c) => c.full));
	await expect(browser.getByRole('button', { name: 'Delete' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(browser).toHaveCount(0);
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('button', { name: 'View' })).toBeFocused();
	await expect(page).toHaveURL(/#\/update$/);
});

test('the browser\'s live clock shows now when a result with comets follows an empty one', async ({ page }) => {
	await page.clock.install({ time: new Date('2026-11-05T06:19:11.500Z') });
	await answerMpc(page, SAMPLE);
	await seed(page, { database: SAMPLE });
	await page.goto('./#/update');
	await dialogOf(page).getByRole('button', { name: 'Download' }).click();
	await expect(dialogOf(page).locator('.update-view__counts')).toHaveText('0, 0, 34; 34');
	await dialogOf(page).getByRole('button', { name: 'View' }).click();
	const browser = page.getByRole('dialog', { name: /^Database/ });
	await expect(browser.getByRole('listbox').getByRole('option')).toHaveCount(0);
	await page.clock.pauseAt(new Date('2026-11-05T06:19:50.500Z'));
	await browser.getByLabel('Import result').selectOption({ label: 'All comets' });
	await expect(browser.locator('.live-ephemeris .date-picker__button')).toHaveText('05.11.2026. 06:19:50');
});

test('Close twice, or Close and Esc, leaves the dialog once', async ({ page }) => {
	await page.goto('./#/graph');
	await page.locator('.shell-nav a[href="#/database"]').click();
	await expect(page.locator('[data-view="database"]')).toBeVisible();
	await page.locator('.shell-nav a[href="#/update"]').click();
	await dialogOf(page).getByRole('button', { name: 'Close' }).dblclick();
	await expect(dialogOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
	await page.locator('.shell-nav a[href="#/update"]').click();
	await dialogOf(page).getByRole('button', { name: 'Close' }).evaluate(button => {
		/** @type {HTMLButtonElement} */ (button).click();
		button.closest('dialog')?.close();
	});
	await expect(dialogOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
	await expect(page.locator('[data-view="database"]')).toBeVisible();
});

test('Back closes the result browser with the dialog', async ({ page }) => {
	await answerMpc(page, NEW);
	await seed(page, { database: SAMPLE });
	await page.locator('.shell-nav a[href="#/update"]').click();
	await dialogOf(page).getByRole('button', { name: 'Download' }).click();
	await dialogOf(page).getByRole('button', { name: 'View' }).click();
	const browser = page.getByRole('dialog', { name: /^Database/ });
	await expect(browser).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(/#\/database$/);
	await expect(browser).toHaveCount(0);
	await expect(dialogOf(page)).toBeHidden();
	await expect(page.locator('[data-view="database"]').getByRole('listbox')).toBeVisible();
});

test('Back closes the result browser with a date editor open over it', async ({ page }) => {
	await answerMpc(page, NEW);
	await seed(page, { database: SAMPLE });
	await page.locator('.shell-nav a[href="#/update"]').click();
	await dialogOf(page).getByRole('button', { name: 'Download' }).click();
	await dialogOf(page).getByRole('button', { name: 'View' }).click();
	const browser = page.getByRole('dialog', { name: /^Database/ });
	await browser.locator('.live-ephemeris .date-picker__button').click();
	const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
	await expect(editor).toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(/#\/database$/);
	await expect(dialogOf(page)).toBeHidden();
	await expect(browser).toHaveCount(0);
	await expect(editor).toHaveCount(0);
});

test('Esc closes the dialogs over a view\'s question one by one, the top one first, before it answers the question No', async ({ page }) => {
	await answerMpc(page, NEW);
	await seed(page, { database: SAMPLE });
	await page.locator('.shell-nav a[href="#/update"]').click();
	await dialogOf(page).getByRole('button', { name: 'Close' }).click();
	await expect(dialogOf(page)).toBeHidden();
	const view = page.locator('[data-view="database"]');
	await view.getByRole('button', { name: 'Delete' }).click();
	const question = page.getByRole('alertdialog', { name: /^Do you really want to delete/ });
	await expect(question).toBeVisible();
	await page.goForward();
	await dialogOf(page).getByRole('button', { name: 'Download' }).click();
	await dialogOf(page).getByRole('button', { name: 'View' }).click();
	const browser = page.getByRole('dialog', { name: /^Database/ });
	await browser.locator('.live-ephemeris .date-picker__button').click();
	const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
	await expect(editor).toBeVisible();

	await page.keyboard.press('Escape');
	await expect(editor).toHaveCount(0);
	await expect(browser).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(browser).toHaveCount(0);
	await expect(dialogOf(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialogOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
	await expect(question.getByRole('button', { name: 'Yes' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(question).toHaveCount(0);
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
});

test('a drag over the dialog never gets the browser\'s default, which would open the file', async ({ page }) => {
	await page.goto('./#/update');
	const zone = dialogOf(page).locator('.update-view__drop');
	// whether the browser's default was prevented, and whether the zone shows it takes the file (a
	// synthetic DataTransfer ignores dropEffect, which follows the same decision)
	/** @param {string} selector @returns {Promise<{ prevented: boolean, taking: boolean }>} */
	const dragOver = selector => dialogOf(page).locator(selector).evaluate(target => {
		const event = new DragEvent('dragover', { dataTransfer: new DataTransfer(), bubbles: true, cancelable: true });
		target.dispatchEvent(event);
		const drop = /** @type {HTMLElement} */ (target.closest('dialog')?.querySelector('.update-view__drop'));
		return { prevented: event.defaultPrevented, taking: drop.classList.contains('update-view__drop--over') };
	});
	expect(await dragOver('.update-view__drop-hint')).toEqual({ prevented: true, taking: true });
	expect(await dragOver('h1')).toEqual({ prevented: true, taking: false });
	await expect(zone).not.toHaveClass(/update-view__drop--over/);

	await page.route(MPC_URL, () => {});
	await page.goto('./#/update?automatic');
	await expect(dialogOf(page).getByLabel('Choose file')).toBeDisabled();
	expect(await dragOver('.update-view__drop-hint')).toEqual({ prevented: true, taking: false });
});
