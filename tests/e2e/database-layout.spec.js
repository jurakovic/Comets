// The Database view at the widths its details change at: their groups together under the comet's orbit
// from 1200 px, in tabs under it, beside the list or, under 720 px, below it; a width crossed with the
// view as it was, with a menu open, or with the focus over the orbit; a low window; and the import result
// browser, whose details keep the tabs, without the orbit.
import { readFileSync } from 'node:fs';
import { expect, seed, test } from './fixtures.js';

const SAMPLE = readFileSync(new URL('../vectors/data/import/sample.txt', import.meta.url), 'utf8');
/** a time for the clock, which the tests hold, so that no date shown moves on */
const NOW = new Date('2026-11-05T06:19:30.500Z');

/** @param {import('@playwright/test').Page} page */
const viewOf = page => page.locator('[data-view="database"]');
/** @param {import('@playwright/test').Page} page */
const listOf = page => viewOf(page).getByRole('listbox', { name: 'Comets' });
/** a group of the details, also one its tab hides: `Now`, `Perihelion`, `Orbital elements`; or the `Orbit` */
const groupOf = (/** @type {import('@playwright/test').Page} */ page, /** @type {string} */ name) => viewOf(page).getByRole('region', { name, exact: true });
/** @param {import('@playwright/test').Page} page */
const tabsOf = page => viewOf(page).getByRole('tab');
/** @param {import('@playwright/test').Page} page */
const dateOf = page => viewOf(page).locator('.live-ephemeris .date-picker__button');
/** the period's value, wherever it shows @param {import('@playwright/test').Page} page */
const periods = page => viewOf(page).locator('dd[data-key="P"]:visible');

/**
 * where an element is on the page
 * @param {import('@playwright/test').Locator} locator
 */
async function boxOf(locator) {
	const box = await locator.boundingBox();
	if (!box) throw new Error('not shown');
	return { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
}

/** @param {import('@playwright/test').Page} page @param {number} width @param {number} [height] */
const resize = (page, width, height = 800) => page.setViewportSize({ width, height });

/** the comet chosen, whose texts are among the longest: a full date, a period and distances with two digits */
async function openHalley(/** @type {import('@playwright/test').Page} */ page) {
	await page.clock.install({ time: new Date(NOW.getTime() - 60_000) });
	await page.clock.pauseAt(NOW);
	await seed(page, { database: SAMPLE });
	await listOf(page).getByRole('option', { name: '1P/Halley', exact: true }).click();
	await expect(viewOf(page).getByRole('heading', { level: 2 })).toHaveText('1P/Halley');
}

for (const width of [1920, 1280, 1200]) {
	test(`at ${width} px the details' groups show together under the orbit: Now over Perihelion, Orbital elements beside them`, async ({ page }) => {
		await resize(page, width);
		await openHalley(page);
		await expect(viewOf(page).getByRole('tablist')).toBeHidden();
		await expect(viewOf(page).getByRole('tabpanel')).toHaveCount(0);
		await expect(viewOf(page).getByRole('heading', { level: 3 })).toHaveText(['Now', 'Perihelion', 'Orbital elements']);
		const [list, now, perihelion, elements] = await Promise.all([listOf(page), groupOf(page, 'Now'), groupOf(page, 'Perihelion'), groupOf(page, 'Orbital elements')].map(boxOf));
		expect(now.left).toBeGreaterThan(list.right);
		// the orbit is as wide as the groups, and with them as high as the list
		const [orbit, name, details] = await Promise.all([groupOf(page, 'Orbit'), viewOf(page).getByRole('heading', { level: 2 }), viewOf(page).locator('.comet-details')].map(boxOf));
		expect(orbit).toMatchObject({ left: now.left, top: list.top, right: elements.right });
		expect(orbit.bottom - orbit.top).toBeGreaterThan(200);
		expect(name.top).toBeGreaterThan(orbit.bottom);
		expect(now.top).toBeGreaterThan(name.bottom);
		expect(details.bottom - 4).toBeCloseTo(list.bottom, 3);
		expect(perihelion.left).toBe(now.left);
		expect(perihelion.top).toBeGreaterThan(now.bottom);
		expect(elements.left).toBeGreaterThan(now.right);
		expect(elements.top).toBe(now.top);
		// the rows of the two columns start at the same height
		const [sun, T] = await Promise.all(['SunDist', 'T'].map(key => boxOf(viewOf(page).locator(`dd[data-key="${key}"]`))));
		expect(T.top).toBe(sun.top);
		// what Orbital elements shows too is there once
		await expect(periods(page)).toHaveText(['75.470540years']);
		await expect(groupOf(page, 'Perihelion').locator('dt')).toHaveText(['Perihelion date', 'Perihelion distance', 'Perihelion distance from Earth', 'Perihelion magnitude']);
	});
}

for (const { width, place } of [{ width: 1199, place: 'beside' }, { width: 800, place: 'beside' }, { width: 720, place: 'beside' }, { width: 719, place: 'under' }, { width: 390, place: 'under' }]) {
	test(`at ${width} px the details and the orbit show in three tabs ${place} the list`, async ({ page }) => {
		await resize(page, width);
		await openHalley(page);
		await expect(tabsOf(page)).toHaveText(['Ephemeris', 'Orbital elements', 'Orbit']);
		const [list, now, perihelion] = await Promise.all([listOf(page), groupOf(page, 'Now'), groupOf(page, 'Perihelion')].map(boxOf));
		if (place === 'beside') expect(now.left).toBeGreaterThan(list.right);
		else expect(now.top).toBeGreaterThan(list.bottom);
		expect(perihelion.top).toBeGreaterThan(now.bottom);
		for (const name of ['Orbital elements', 'Orbit']) await expect(groupOf(page, name)).toBeHidden();
		// each of the two has the period
		await expect(periods(page)).toHaveText(['75.470540years']);
		await tabsOf(page).nth(1).click();
		await expect(groupOf(page, 'Orbital elements')).toBeVisible();
		await expect(groupOf(page, 'Now')).toBeHidden();
		await expect(periods(page)).toHaveText(['75.470540years']);
		await tabsOf(page).nth(2).click();
		await expect(groupOf(page, 'Orbital elements')).toBeHidden();
		const [tabs, orbit] = await Promise.all([viewOf(page).getByRole('tablist'), groupOf(page, 'Orbit')].map(boxOf));
		expect(orbit).toMatchObject({ left: tabs.left, right: tabs.right });
		expect(orbit.top).toBeGreaterThan(tabs.bottom);
		// down to the list's end beside it, and nearly as high as wide under it, but for a low window
		if (place === 'beside') expect(orbit.bottom).toBeCloseTo(list.bottom, 3);
		else expect(orbit.bottom - orbit.top).toBeCloseTo(Math.min(width, 0.6 * 800) - 12, 3);
	});
}

test('no value of the details breaks into two lines, and nothing goes past the window, at any width', async ({ page }) => {
	await resize(page, 1920);
	await openHalley(page);
	for (const width of [1920, 1280, 1200, 1199, 800, 720, 390]) {
		await resize(page, width);
		// the view hears of the new width a moment after the window has it
		await expect(viewOf(page).getByRole('tablist')).toBeVisible({ visible: width < 1200 });
		const tabs = await tabsOf(page).all();
		for (const tab of tabs.length > 0 ? tabs : [null]) {
			await tab?.click();
			expect(await page.locator('#view').evaluate(view => view.scrollWidth - view.clientWidth), `${width} px`).toBe(0);
			// the orbit has no values
			if (await tab?.textContent() === 'Orbit') continue;
			// the lines the number, the unit and the trend of each value take
			const lines = await viewOf(page).locator('dd:visible').evaluateAll(values => values.map(value =>
				new Set([...value.children].flatMap(part => [...part.getClientRects()].map(({ top }) => Math.round(top)))).size));
			expect(lines.length, `${width} px`).toBeGreaterThan(11);
			expect(new Set(lines), `${width} px`).toEqual(new Set([1]));
		}
	}
});

test('a width crossed keeps the comet, the tab, the date and the filters', async ({ page }) => {
	await resize(page, 800);
	await openHalley(page);
	await viewOf(page).locator('.live-ephemeris').getByRole('button', { name: 'Date presets' }).click();
	await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Perihelion Date' }).click();
	await expect(dateOf(page)).toHaveText('01.08.2061. 12:31:23');
	await tabsOf(page).nth(1).click();
	for (const width of [1280, 390, 1920, 800]) {
		await resize(page, width);
		await expect(viewOf(page).getByRole('tablist')).toBeVisible({ visible: width < 1200 });
		await expect(groupOf(page, 'Orbital elements')).toBeVisible();
		await expect(groupOf(page, 'Now')).toBeVisible({ visible: width >= 1200 });
		await expect(listOf(page).getByRole('option', { selected: true })).toHaveText('1P/Halley');
	}
	await expect(tabsOf(page).nth(1)).toHaveAttribute('aria-selected', 'true');
	await tabsOf(page).nth(0).click();
	await expect(dateOf(page)).toHaveText('01.08.2061. 12:31:23');

	await viewOf(page).getByRole('button', { name: 'Filters' }).click();
	const filters = viewOf(page).getByRole('form', { name: 'Filters' });
	await filters.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).fill('halley');
	await resize(page, 1280);
	await expect(filters).toBeVisible();
	await expect(viewOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (1/34 comets)');
	await expect(groupOf(page, 'Now')).toBeHidden();
	await viewOf(page).getByRole('button', { name: 'Filters' }).click();
	await expect(groupOf(page, 'Now')).toBeVisible();
	await expect(groupOf(page, 'Orbital elements')).toBeVisible();
});

test('a window made narrow closes a menu of the group its tab hides, and the focus goes to the tab selected', async ({ page }) => {
	await resize(page, 800);
	await openHalley(page);
	await tabsOf(page).nth(1).click();
	await resize(page, 1280);
	await viewOf(page).locator('.live-ephemeris').getByRole('button', { name: 'Date presets' }).click();
	const menu = page.getByRole('menu', { name: 'Date presets' });
	await expect(menu.getByRole('menuitem').first()).toBeFocused();
	await resize(page, 800);
	await expect(tabsOf(page).nth(1)).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(groupOf(page, 'Now')).toBeVisible();
	await expect(menu).toHaveCount(0);
});

test('a width crossed keeps the focus on the link over the orbit, or gives it to the tab selected where that hides the orbit', async ({ page }) => {
	await resize(page, 800);
	await openHalley(page);
	await tabsOf(page).nth(2).click();
	const link = groupOf(page, 'Orbit').getByRole('link', { name: 'Orbit viewer' });
	await link.focus();
	for (const width of [1280, 800]) {
		await resize(page, width);
		await expect(viewOf(page).getByRole('tablist')).toBeVisible({ visible: width < 1200 });
		await expect(link).toBeFocused();
	}
	// it comes where it shows: after the tabs, or before JPL Info
	await page.keyboard.press('Shift+Tab');
	await expect(tabsOf(page).nth(2)).toBeFocused();
	await tabsOf(page).nth(0).click();
	await resize(page, 1280);
	await expect(viewOf(page).getByRole('tablist')).toBeHidden();
	await link.focus();
	await page.keyboard.press('Tab');
	await expect(viewOf(page).getByRole('link', { name: 'JPL Info' })).toBeFocused();
	await link.focus();
	await resize(page, 800);
	await expect(tabsOf(page).nth(0)).toBeFocused();
});

test('in a low window the orbit and the details scroll as one, beside the list, which stays', async ({ page }) => {
	await resize(page, 1280, 540);
	await openHalley(page);
	const last = viewOf(page).locator('dd[data-key="PerihMag"]');
	await expect(last).not.toBeInViewport({ ratio: 1 });
	/** where the list, and the parts of the details, are */
	const tops = async () => (await Promise.all([listOf(page), groupOf(page, 'Orbit'), viewOf(page).getByRole('heading', { level: 2 }), groupOf(page, 'Now'), groupOf(page, 'Orbital elements')].map(boxOf))).map(box => box.top);
	const [list, ...details] = await tops();
	await groupOf(page, 'Orbital elements').hover();
	await page.mouse.wheel(0, 2000);
	await expect(last).toBeInViewport({ ratio: 1 });
	const [listAfter, ...detailsAfter] = await tops();
	expect(listAfter).toBe(list);
	const [scrolled, ...others] = detailsAfter.map((top, i) => details[i] - top);
	expect(scrolled).toBeGreaterThan(0);
	expect(others).toEqual([scrolled, scrolled, scrolled]);
});

test('the import result browser keeps the tabs in a wide window', async ({ page }) => {
	await resize(page, 1920);
	await openHalley(page);
	await page.locator('.shell-nav a[href="#/update"]').click();
	const update = page.getByRole('dialog', { name: 'Update' });
	await update.getByLabel('Choose file').setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from(SAMPLE) });
	await update.getByRole('button', { name: 'View' }).click();
	const browser = page.getByRole('dialog', { name: /^Database/ });
	await browser.getByLabel('Import result').selectOption({ label: 'All comets' });
	await expect(browser.getByRole('tab')).toHaveText(['Ephemeris', 'Orbital elements']);
	await expect(browser.getByRole('tab', { name: 'Ephemeris' })).toHaveAttribute('aria-selected', 'true');
	await expect(browser.getByRole('region', { name: 'Orbital elements' })).toBeHidden();
	await browser.getByRole('option', { name: '1P/Halley', exact: true }).dblclick();
	await expect(browser.getByRole('region', { name: 'Orbital elements' })).toBeVisible();
	await expect(browser.getByRole('region', { name: 'Now' })).toBeHidden();
});
