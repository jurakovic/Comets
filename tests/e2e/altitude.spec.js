// The current altitude, a property that needs the user's location: offered to filter by and to sort by
// once the location is set, in the Database view and in the lists of the other views, and gone with it.
import { readFileSync } from 'node:fs';
import { expect, seed, test } from './fixtures.js';

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const SAMPLE = vector('import/sample.txt');
/** the vectors' clock, at which ephemeris.json has the altitudes at Zagreb */
const VECTOR_NOW = new Date('2026-10-18T12:00:00Z');
/** @type {Array<{ comet: string, utc: string, observer: { name: string, latitude: number, longitude: number }, ephemeris: { Alt: number } }>} */
const ZAGREB = JSON.parse(vector('ephemeris.json')).cases
	.filter((/** @type {any} */ c) => c.observer.name === 'Zagreb' && Date.parse(c.utc) === VECTOR_NOW.getTime());
const LOCATION = { latitude: ZAGREB[0].observer.latitude, longitude: ZAGREB[0].observer.longitude };
const RISEN = ZAGREB.filter(c => c.ephemeris.Alt > 0).map(c => c.comet).toSorted();

/** @param {import('@playwright/test').Page} page */
const databaseOf = page => page.locator('[data-view="database"]');
/** @param {import('@playwright/test').Page} page */
const optionsOf = page => databaseOf(page).getByRole('listbox', { name: 'Comets' }).getByRole('option');
/** the first row of the Database view's filters @param {import('@playwright/test').Page} page */
const rowOf = page => databaseOf(page).getByRole('group', { name: 'Filter 1', exact: true });
/** @param {import('@playwright/test').Locator} row */
const propertiesOf = row => row.getByRole('combobox', { name: 'Property' });

/** types the location into the Settings view @param {import('@playwright/test').Page} page @param {{ latitude: number, longitude: number }} location */
async function setLocation(page, { latitude, longitude }) {
	await page.goto('./#/settings');
	const view = page.locator('[data-view="settings"]');
	for (const [label, degrees] of /** @type {const} */ ([['Latitude', latitude], ['Longitude', longitude]])) {
		const field = view.getByLabel(label, { exact: true });
		await field.fill('');
		await field.pressSequentially(String(degrees));
	}
	await page.goto('./#/database');
	await expect(databaseOf(page)).toBeVisible();
}

test('the Database view offers it once the location is set, and filters by it; the location taken back takes the filter with it', async ({ page }) => {
	await page.clock.setFixedTime(VECTOR_NOW);
	await seed(page, { database: SAMPLE });
	await expect(optionsOf(page)).toHaveCount(34);
	await databaseOf(page).getByRole('button', { name: 'Filters' }).click();
	await expect(propertiesOf(rowOf(page)).getByRole('option')).toHaveCount(17);
	await expect(propertiesOf(rowOf(page)).getByRole('option', { name: 'Current altitude' })).toHaveCount(0);

	await setLocation(page, LOCATION);
	await expect(propertiesOf(rowOf(page)).getByRole('option')).toHaveCount(18);
	await expect(propertiesOf(rowOf(page))).toHaveValue('full');
	await propertiesOf(rowOf(page)).selectOption('Current altitude');
	await expect(rowOf(page).getByRole('combobox', { name: 'Compare' })).toHaveValue('greaterThan');
	await expect(rowOf(page).locator('.filters-panel__unit')).toHaveText('°');
	await rowOf(page).getByRole('textbox', { name: 'Value' }).pressSequentially('0');
	expect(RISEN.length).toBeGreaterThan(0);
	await expect.poll(async () => (await optionsOf(page).allTextContents()).toSorted()).toEqual(RISEN);

	await setLocation(page, { latitude: 0, longitude: 0 });
	await expect(optionsOf(page)).toHaveCount(34);
	await expect(databaseOf(page).getByRole('group', { name: /^Filter \d+$/ })).toHaveCount(3);
	await expect(propertiesOf(rowOf(page)).getByRole('option')).toHaveCount(17);
});

test('the comet lists of the Ephemeris view and the Orbit viewer offer it with a location, and not without', async ({ page }) => {
	await page.clock.setFixedTime(VECTOR_NOW);
	for (const located of [false, true]) {
		await seed(page, { database: SAMPLE, settings: located ? { location: { name: 'Zagreb', ...LOCATION } } : {} });
		for (const key of ['ephemeris', 'orbit']) {
			await page.goto(`./#/${key}`);
			const view = page.locator(`[data-view="${key}"]`);
			await view.getByRole('button', { name: 'Sort by' }).click();
			const menu = page.getByRole('menu', { name: 'Sort by' });
			await expect(menu.getByRole('menuitemradio', { name: 'Current magnitude' })).toBeVisible();
			await expect(menu.getByRole('menuitemradio', { name: 'Current altitude' })).toHaveCount(located ? 1 : 0);
			await page.keyboard.press('Escape');
			await view.getByRole('button', { name: 'Filter', exact: true }).click();
			const dialog = page.getByRole('dialog', { name: /^Database/ });
			await expect(propertiesOf(dialog.getByRole('group', { name: 'Filter 1', exact: true })).getByRole('option')).toHaveCount(located ? 18 : 17);
			await dialog.getByRole('button', { name: 'Close' }).click();
		}
	}
});
