// The Database view: the empty state, the list and its keys, a double click on it, the sort menu,
// Reset, Delete, an import that keeps the selected comet, the details' name, tabs and live block; and
// another view that shows while a menu, Delete's question or the live block's date editor is open.
import { readFileSync } from 'node:fs';
import { expect, MODIFIERS, seed, takesKey, test } from './fixtures.js';

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const SAMPLE = vector('import/sample.txt');
/** @type {Array<{ full: string, id: string, q: number, sortkey: string }>} the sample collection */
const COMETS = JSON.parse(vector('comets.json')).comets;
const BY_SORTKEY = COMETS.toSorted((a, b) => (a.sortkey < b.sortkey ? -1 : a.sortkey > b.sortkey ? 1 : 0)).map(c => c.full);
const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';

/** @param {import('@playwright/test').Page} page */
const viewOf = page => page.locator('[data-view="database"]');
/** @param {import('@playwright/test').Page} page */
const listOf = page => viewOf(page).getByRole('listbox', { name: 'Comets' });
/** @param {import('@playwright/test').Page} page */
const selectedOf = page => listOf(page).getByRole('option', { selected: true });
/** @param {import('@playwright/test').Page} page */
const detailName = page => viewOf(page).getByRole('heading', { level: 2 });

/** makes a window too wide for the details' tabs narrower @param {import('@playwright/test').Page} page */
async function showTabs(page) {
	const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
	if (width >= 1200) await page.setViewportSize({ width: 800, height });
	await expect(viewOf(page).getByRole('tablist')).toBeVisible();
}

test('an empty database has nothing to delete, and offers the download, which opens Update and starts it', async ({ page }) => {
	await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: SAMPLE }));
	await page.goto('./');
	await expect(viewOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (0 comets)');
	await expect(viewOf(page).getByText('The database is empty.')).toBeVisible();
	await expect(listOf(page)).toBeHidden();
	await expect(viewOf(page).getByRole('button', { name: 'Delete' })).toBeDisabled();
	await viewOf(page).getByRole('link', { name: 'Download comet elements' }).click();
	await expect(page).toHaveURL(/#\/update\?download$/);
	const dialog = page.getByRole('dialog', { name: 'Update' });
	await expect(dialog.locator('.update-view__counts')).toHaveText('34, 0, 0; 34');
	await expect(dialog.getByLabel('Choose file')).toBeEnabled();
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(viewOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
	await expect(listOf(page).getByRole('option')).toHaveCount(34);
});

test.describe(() => {
	test.use({ expectedErrors: /Failed to load resource|dynamically imported module/ });

	test('the empty database\'s download opens Update and starts it when clicked again after Update failed to load', async ({ page }) => {
		await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: SAMPLE }));
		await page.route('**/js/ui/views/update/update-view.js', route => route.abort(), { times: 1 });
		await page.goto('./');
		const download = viewOf(page).getByRole('link', { name: 'Download comet elements' });
		await download.click();
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*update-view\.js/);
		await expect(page).toHaveURL(/#\/update\?download$/);
		await download.click();
		await expect(page.getByRole('dialog', { name: 'Update' }).locator('.update-view__counts')).toHaveText('34, 0, 0; 34');
		await expect(page.getByRole('alert')).toHaveCount(1);
	});
});

test.describe('with the sample collection', () => {
	test.beforeEach(async ({ page }) => {
		await seed(page, { database: SAMPLE });
		await expect(listOf(page).getByRole('option')).toHaveCount(34);
	});

	test('the list in database order, the first selected and its details shown', async ({ page }) => {
		await expect(viewOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
		await expect(listOf(page).getByRole('option')).toHaveText(BY_SORTKEY);
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[0]);
		await expect(detailName(page)).toHaveText(BY_SORTKEY[0]);
	});

	test('the arrow keys, Home and End move the selection, and the details follow', async ({ page }) => {
		await listOf(page).focus();
		await page.keyboard.press('ArrowDown');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[1]);
		await expect(detailName(page)).toHaveText(BY_SORTKEY[1]);
		await page.keyboard.press('End');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[33]);
		await page.keyboard.press('ArrowDown');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[33]);
		await page.keyboard.press('Home');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[0]);
		await page.keyboard.press('ArrowUp');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[0]);
		await page.keyboard.press('PageDown');
		await expect(selectedOf(page)).not.toHaveText(BY_SORTKEY[0]);
		await listOf(page).getByRole('option', { name: BY_SORTKEY[5], exact: true }).click();
		await expect(detailName(page)).toHaveText(BY_SORTKEY[5]);
	});

	test('Page Up moves the selection up as far as Page Down moves it down, and stops at the first', async ({ page }) => {
		await listOf(page).focus();
		await page.keyboard.press('PageDown');
		await expect(selectedOf(page)).not.toHaveText(BY_SORTKEY[0]);
		// the entries a page holds, which the list's height sets
		const pageSize = BY_SORTKEY.indexOf(await selectedOf(page).textContent() ?? '');
		expect(pageSize).toBeGreaterThan(1);
		expect(pageSize).toBeLessThan(33);
		await page.keyboard.press('End');
		await page.keyboard.press('PageUp');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[33 - pageSize]);
		await expect(detailName(page)).toHaveText(BY_SORTKEY[33 - pageSize]);
		await expect(selectedOf(page)).toBeInViewport();
		await page.keyboard.press('PageDown');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[33]);
		// less than a page from the first, it goes to the first, and stays there
		await page.keyboard.press('Home');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('PageUp');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[0]);
		await expect(detailName(page)).toHaveText(BY_SORTKEY[0]);
		await page.keyboard.press('PageUp');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[0]);
	});

	test('the sort menu sorts the list and keeps the selected comet; Reset restores the default', async ({ page }) => {
		await listOf(page).getByRole('option', { name: BY_SORTKEY[3], exact: true }).click();
		await viewOf(page).getByRole('button', { name: 'Sort by' }).click();
		await page.getByRole('menu', { name: 'Sort by' }).getByRole('menuitemradio', { name: 'Perihelion distance', exact: true }).click();
		const byQ = COMETS.toSorted((a, b) => a.q - b.q).map(c => c.full);
		await expect(listOf(page).getByRole('option').first()).toHaveText(byQ[0]);
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[3]);
		await viewOf(page).getByRole('button', { name: 'Sort by' }).click();
		await page.getByRole('menu', { name: 'Sort by' }).getByRole('menuitemradio', { name: 'Descending' }).click();
		await expect(listOf(page).getByRole('option').first()).toHaveText(byQ.at(-1) ?? '');
		await viewOf(page).getByRole('button', { name: 'Reset', exact: true }).click();
		await expect(listOf(page).getByRole('option')).toHaveText(BY_SORTKEY);
		await viewOf(page).getByRole('button', { name: 'Sort by' }).click();
		await expect(page.getByRole('menu', { name: 'Sort by' }).getByRole('menuitemradio', { checked: true })).toHaveText(['Designation', 'Ascending']);
	});

	test('another view closes the open sort menu, which stays closed when the view shows again', async ({ page }) => {
		await viewOf(page).getByRole('button', { name: 'Sort by' }).click();
		const menu = page.getByRole('menu', { name: 'Sort by' });
		await expect(menu.getByRole('menuitemradio', { name: 'Descending' })).toBeVisible();
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await page.goto('./#/database');
		await expect(listOf(page)).toBeVisible();
		await expect(menu).toHaveCount(0);
	});

	test('Delete asks first, keeps the index, and the database stays smaller after a reload', async ({ page }) => {
		await listOf(page).getByRole('option', { name: BY_SORTKEY[2], exact: true }).click();
		await viewOf(page).getByRole('button', { name: 'Delete' }).click();
		const question = page.getByRole('alertdialog', { name: `Do you really want to delete ${BY_SORTKEY[2]}` });
		await expect(question).toBeVisible();
		await question.getByRole('button', { name: 'No' }).click();
		await expect(listOf(page).getByRole('option')).toHaveCount(34);
		await viewOf(page).getByRole('button', { name: 'Delete' }).click();
		await question.getByRole('button', { name: 'Yes' }).click();
		await expect(listOf(page).getByRole('option')).toHaveCount(33);
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[3]);
		await expect(viewOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (33 comets)');
		await expect(page.locator('.shell-status__count')).toHaveText('Comets: 33');
		await expect(listOf(page)).toBeFocused();
		await page.reload();
		await expect(listOf(page).getByRole('option')).toHaveCount(33);
		await expect(listOf(page).getByRole('option', { name: BY_SORTKEY[2], exact: true })).toHaveCount(0);
	});

	test('another view answers Delete\'s question No, and the comet stays, selected', async ({ page }) => {
		await listOf(page).getByRole('option', { name: BY_SORTKEY[2], exact: true }).click();
		await viewOf(page).getByRole('button', { name: 'Delete' }).click();
		const question = page.getByRole('alertdialog', { name: `Do you really want to delete ${BY_SORTKEY[2]}` });
		await expect(question).toBeVisible();
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await expect(question).toHaveCount(0);
		await page.goto('./#/database');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[2]);
		await expect(listOf(page).getByRole('option')).toHaveCount(34);
	});

	test('an import keeps the selected comet, whose record it replaces', async ({ page }) => {
		await listOf(page).getByRole('option', { name: BY_SORTKEY[5], exact: true }).click();
		await page.locator('.shell-nav a[href="#/update"]').click();
		const dialog = page.getByRole('dialog', { name: 'Update' });
		await dialog.getByLabel('Choose file').setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from(SAMPLE) });
		await expect(dialog.locator('.update-view__counts')).toHaveText('0, 0, 34; 34');
		await dialog.getByRole('button', { name: 'Import' }).click();
		await expect(dialog).toBeHidden();
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[5]);
		await expect(detailName(page)).toHaveText(BY_SORTKEY[5]);
	});

	test('Delete is disabled while a filter hides every comet, and enabled with a comet selected again', async ({ page }) => {
		const deleteButton = viewOf(page).getByRole('button', { name: 'Delete' });
		await expect(deleteButton).toBeEnabled();
		await viewOf(page).getByRole('button', { name: 'Filters' }).click();
		const value = viewOf(page).getByRole('form', { name: 'Filters' }).getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' });
		await value.fill('no such comet');
		await expect(viewOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (0/34 comets)');
		await expect(listOf(page).getByRole('option')).toHaveCount(0);
		await expect(deleteButton).toBeDisabled();
		// without a comet the details have no name either
		await viewOf(page).getByRole('button', { name: 'Filters' }).click();
		await expect(value).toBeHidden();
		await expect(detailName(page)).toHaveCount(0);
		await viewOf(page).getByRole('button', { name: 'Filters' }).click();
		await value.fill('');
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[0]);
		await expect(deleteButton).toBeEnabled();
	});

	test('the last comet deleted moves the selection up', async ({ page }) => {
		await listOf(page).focus();
		await page.keyboard.press('End');
		await viewOf(page).getByRole('button', { name: 'Delete' }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[32]);
	});

	test('the Orbital elements tab, and JPL Info', async ({ page }) => {
		await showTabs(page);
		const halley = COMETS.find(c => c.full === '1P/Halley');
		await listOf(page).getByRole('option', { name: '1P/Halley', exact: true }).click();
		await viewOf(page).getByRole('tab', { name: 'Orbital elements' }).click();
		const panel = viewOf(page).getByRole('tabpanel');
		await expect(panel.locator('dd[data-key="T"]')).toHaveText('2061-08-01.5218');
		await expect(panel.locator('dd[data-key="q"]')).toHaveText('0.570945AU');
		await expect(viewOf(page).getByRole('link', { name: 'JPL Info' })).toHaveAttribute('href', `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${halley?.id}`);
		await viewOf(page).getByRole('tab', { name: 'Orbital elements' }).press('ArrowLeft');
		await expect(viewOf(page).getByRole('tab', { name: 'Ephemeris' })).toHaveAttribute('aria-selected', 'true');
		await expect(viewOf(page).getByRole('tabpanel').locator('dd[data-key="Tn"]')).toHaveText('01.08.2061. 12:31:23');
		await viewOf(page).getByRole('tab', { name: 'Ephemeris' }).press('ArrowRight');
		await expect(viewOf(page).getByRole('tab', { name: 'Orbital elements' })).toBeFocused();
	});

	test('a double click on the list opens the Orbit viewer, and Back goes to the comet clicked, its details as they were', async ({ page }) => {
		await showTabs(page);
		await viewOf(page).getByRole('tab', { name: 'Orbital elements' }).click();
		await listOf(page).getByRole('option', { name: '1P/Halley', exact: true }).dblclick();
		await expect(page).toHaveURL(/#\/orbit$/);
		await expect(page.locator('[data-view="orbit"]')).toBeVisible();
		await expect(viewOf(page)).toBeHidden();
		await page.goBack();
		await expect(viewOf(page)).toBeVisible();
		await expect(selectedOf(page)).toHaveText('1P/Halley');
		await expect(viewOf(page).getByRole('tab', { name: 'Orbital elements' })).toHaveAttribute('aria-selected', 'true');
	});

	test('the details tabs leave a key with a modifier to the browser, as Alt+← is Back', async ({ page }) => {
		await showTabs(page);
		const tab = viewOf(page).getByRole('tab', { name: 'Ephemeris' });
		await expect(tab).toHaveAttribute('aria-selected', 'true');
		for (const modifier of MODIFIERS) {
			for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
				expect(await takesKey(tab, { key, [modifier]: true }), `${modifier} ${key}`).toBe(false);
			}
		}
		await expect(tab).toHaveAttribute('aria-selected', 'true');
		expect(await takesKey(tab, { key: 'ArrowRight' })).toBe(true);
		await expect(viewOf(page).getByRole('tab', { name: 'Orbital elements' })).toHaveAttribute('aria-selected', 'true');
	});
});

test('Delete without its question when the setting is off', async ({ page }) => {
	await seed(page, { database: SAMPLE, settings: { showDeleteCometConfirmation: false } });
	await expect(listOf(page).getByRole('option')).toHaveCount(34);
	await viewOf(page).getByRole('button', { name: 'Delete' }).click();
	await expect(listOf(page).getByRole('option')).toHaveCount(33);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test.describe('the live ephemeris', () => {
	/** @param {import('@playwright/test').Page} page */
	const dateButton = page => viewOf(page).locator('.live-ephemeris .date-picker__button');
	/** @param {import('@playwright/test').Page} page */
	const liveValues = page => viewOf(page).locator('.live-ephemeris dd');
	/** the instant a date picker's button shows, `dd.MM.yyyy. HH:mm:ss` in UTC */
	const instantOf = (/** @type {string | null} */ text) => {
		const [, d, m, y, time] = /^(\d\d)\.(\d\d)\.(\d{4})\. (\d\d:\d\d:\d\d)$/.exec(text ?? '') ?? [];
		return Date.parse(`${y}-${m}-${d}T${time}Z`);
	};
	/** @param {import('@playwright/test').Page} page */
	const shown = async page => instantOf(await dateButton(page).textContent());

	test.beforeEach(async ({ page }) => {
		await page.clock.install({ time: new Date('2026-11-05T06:19:11.500Z') });
		await seed(page, { database: SAMPLE });
		await expect(liveValues(page)).toHaveCount(8);
		// from here only the test moves the clock
		await page.clock.pauseAt(new Date('2026-11-05T06:19:30.500Z'));
	});

	test('ticks once a second, a second each, with the values at the instant shown', async ({ page }) => {
		const first = await shown(page);
		await page.clock.runFor(1000);
		await expect.poll(() => shown(page)).toBe(first + 1000);
		await page.clock.runFor(3000);
		await expect.poll(() => shown(page)).toBe(first + 4000);
		// the values are the ephemeris at that instant, for the observer in settings
		const expected = await page.evaluate(async instant => {
			const base = new URL('js/', location.href).href;
			const { importElements } = await import(`${base}core/formats/import.js`);
			const { ephemeris } = await import(`${base}core/astro/ephemeris.js`);
			const { instantToJd } = await import(`${base}core/time/julian.js`);
			const { formatNumber } = await import(`${base}core/format/number.js`);
			const stores = await import(`${base}adapters/key-value-stores.js`);
			const text = await stores.createIndexedDbStore({ factory: () => indexedDB, database: 'comets', store: 'kv' }).get('database');
			const [comet] = importElements([], 'MPC', text).comets;
			return formatNumber(ephemeris(comet, instantToJd(instant), { latitude: 0, longitude: 0 }).SunDist, '0.000000');
		}, first + 4000);
		await expect(viewOf(page).locator('.live-ephemeris dd[data-key="SunDist"] .comet-details__number')).toHaveText(expected);
	});

	test('a return to the view computes the live values once, and keeps the list\'s entries and scroll', async ({ page }) => {
		await listOf(page).getByRole('option').nth(2).click();
		const scrolled = await listOf(page).evaluate(list => {
			/** @type {any} */
			const probe = window;
			list.scrollTop = list.scrollHeight;
			probe.firstEntry = list.firstElementChild;
			probe.renders = 0;
			const rows = /** @type {Element} */ (document.querySelector('[data-view="database"] .live-ephemeris__rows'));
			new MutationObserver(records => { probe.renders += records.length; }).observe(rows, { childList: true });
			return list.scrollTop;
		});
		expect(scrolled).toBeGreaterThan(0);
		await page.locator('.shell-nav a[href="#/help"]').click();
		await expect(viewOf(page)).toBeHidden();
		await page.locator('.shell-nav a[href="#/database"]').click();
		await expect(viewOf(page)).toBeVisible();
		const after = await listOf(page).evaluate(list => {
			/** @type {any} */
			const probe = window;
			return { same: list.firstElementChild === probe.firstEntry, scrollTop: list.scrollTop, renders: probe.renders };
		});
		expect(after).toEqual({ same: true, scrollTop: scrolled, renders: 1 });
		await expect(selectedOf(page)).toHaveText(BY_SORTKEY[2]);
	});

	test('a dialog route closed over the view computes the live values once', async ({ page }) => {
		await listOf(page).getByRole('option').nth(2).click();
		await page.evaluate(() => {
			/** @type {any} */
			const probe = window;
			probe.renders = 0;
			const rows = /** @type {Element} */ (document.querySelector('[data-view="database"] .live-ephemeris__rows'));
			new MutationObserver(records => { probe.renders += records.length; }).observe(rows, { childList: true });
		});
		await page.locator('.shell-nav a[href="#/update"]').click();
		const dialog = page.getByRole('dialog', { name: 'Update' });
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Close' }).click();
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(/#\/database$/);
		expect(await page.evaluate(() => /** @type {any} */ (window).renders)).toBe(1);
	});

	test('the trend arrows take the colours of what is better', async ({ page }) => {
		await page.clock.runFor(1000);
		const trends = await viewOf(page).locator('.live-ephemeris__trend').evaluateAll(spans => spans.map(span => `${span.textContent} ${span.getAttribute('data-trend')}`));
		expect(trends).toHaveLength(8);
		for (const [index, trend] of trends.entries()) {
			const [arrow, tone] = trend.split(' ');
			if (index <= 2) expect(tone, trend).toBe(arrow === '▲' ? 'worse' : 'better');
			else if (index === 3 || index === 6) expect(tone, trend).toBe('neutral');
			else expect(tone, trend).toBe(arrow === '▲' ? 'better' : 'worse');
		}
	});

	test('a picked date restarts the clock from it; Perihelion Date is Tn', async ({ page }) => {
		await listOf(page).getByRole('option', { name: '1P/Halley', exact: true }).click();
		await viewOf(page).locator('.live-ephemeris').getByRole('button', { name: 'Date presets' }).click();
		await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Perihelion Date' }).click();
		await expect(dateButton(page)).toHaveText('01.08.2061. 12:31:23');
		await page.clock.runFor(1000);
		await expect(dateButton(page)).toHaveText('01.08.2061. 12:31:24');
		// a picked date goes on where it stopped when the view comes back
		await page.locator('.shell-nav a[href="#/graph"]').click();
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
		await page.clock.runFor(5000);
		await page.locator('.shell-nav a[href="#/database"]').click();
		await expect(viewOf(page)).toBeVisible();
		await expect(dateButton(page)).toHaveText('01.08.2061. 12:31:24');
		// the next second, however late the view's show ran under load
		await expect.poll(async () => {
			await page.clock.runFor(250);
			return dateButton(page).textContent();
		}).toBe('01.08.2061. 12:31:25');
	});

	test('another view closes the date editor and drops its date, and the clock is followed as before', async ({ page }) => {
		await dateButton(page).click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		await editor.getByRole('textbox', { name: 'Year' }).fill('1999');
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await expect(editor).toHaveCount(0);
		await page.goto('./#/database');
		await expect(viewOf(page)).toBeVisible();
		const now = await page.evaluate(() => Math.floor(Date.now() / 1000) * 1000);
		await expect.poll(() => shown(page)).toBe(now);
	});

	test('another view closes the open date presets, which stay closed when the view shows again', async ({ page }) => {
		await viewOf(page).locator('.live-ephemeris').getByRole('button', { name: 'Date presets' }).click();
		const menu = page.getByRole('menu', { name: 'Date presets' });
		await expect(menu.getByRole('menuitem', { name: 'Today' })).toBeVisible();
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await page.goto('./#/database');
		await expect(dateButton(page)).toBeVisible();
		await expect(menu).toHaveCount(0);
	});

	test('stops while the view or the page is hidden; following the clock, it comes back at now', async ({ page }) => {
		const first = await shown(page);
		await page.locator('.shell-nav a[href="#/graph"]').click();
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
		await page.clock.runFor(5000);
		await page.locator('.shell-nav a[href="#/database"]').click();
		const now = await page.evaluate(() => Math.floor(Date.now() / 1000) * 1000);
		await expect.poll(() => shown(page)).toBe(now);
		expect(now).toBeGreaterThanOrEqual(first + 5000);

		const setVisibility = (/** @type {'hidden' | 'visible'} */ state) => page.evaluate(value => {
			Object.defineProperty(document, 'visibilityState', { value, configurable: true });
			document.dispatchEvent(new Event('visibilitychange'));
		}, state);
		await setVisibility('hidden');
		const paused = await shown(page);
		await page.clock.runFor(3000);
		expect(await shown(page)).toBe(paused);
		await setVisibility('visible');
		const later = await page.evaluate(() => Math.floor(Date.now() / 1000) * 1000);
		await expect.poll(() => shown(page)).toBe(later);
	});
});
