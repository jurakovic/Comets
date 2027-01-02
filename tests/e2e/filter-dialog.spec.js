// The Filter dialog mounted alone on the page, over a list of the sample collection with filters and a sort
// of its own: the lists its edits give over the whole database, a row in error, the editors of the rows, up
// to ten of them, and the filters it starts from.
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures.js';

const SAMPLE = readFileSync(new URL('../vectors/data/import/sample.txt', import.meta.url), 'utf8');
const VECTOR_NOW = new Date('2026-10-18T12:00:00Z');

/**
 * mounts a button that opens the dialog over the Help view, with the sample as the database and the list
 * @param {import('@playwright/test').Page} page
 * @param {string[]} [properties] of the list's filters, each in a row that isn't checked
 */
async function mountDialog(page, properties = ['full', 'q', 'CurrentMag']) {
	await page.clock.setFixedTime(VECTOR_NOW);
	await page.goto('./#/help');
	await page.locator('[data-view="help"]').waitFor();
	await page.evaluate(async ({ sample, properties }) => {
		/** @param {string} path */
		const load = path => import(new URL(`js/${path}`, location.href).href);
		const [{ createFilterDialog }, { importElements }, { createFilter }, { DEFAULT_SORT }, { createObservationsService }] = await Promise.all([
			load('ui/components/filter-dialog.js'), load('core/formats/import.js'), load('core/comets/filter.js'),
			load('core/comets/sort.js'), load('services/observations.js')
		]);
		const clock = { now: () => Date.now(), timeZone: () => 'UTC' };
		const database = importElements([], 'MPC', sample).comets;
		const observations = createObservationsService({ clock, observer: () => ({ latitude: 0, longitude: 0 }) });
		/** @type {any} */
		const probe = window;
		probe.list = { comets: database, filters: properties.map(key => createFilter(key)), sort: DEFAULT_SORT };
		const dialog = createFilterDialog({
			list: () => probe.list,
			database: () => database,
			value: observations.value,
			now: clock.now,
			timeZone: clock.timeZone,
			offers: observations.offers,
			onList(/** @type {any} */ list) {
				probe.list = list;
				dialog.count();
			}
		});
		dialog.count();
		const button = document.createElement('button');
		button.textContent = 'Open';
		button.addEventListener('click', dialog.open);
		document.body.prepend(button);
	}, { sample: SAMPLE, properties });
	return page.getByRole('button', { name: 'Open' });
}

/** the names in the list @param {import('@playwright/test').Page} page */
const names = page => page.evaluate(() => /** @type {any} */ (window).list.comets.map((/** @type {any} */ comet) => comet.full));
/** @param {import('@playwright/test').Page} page */
const dialogOf = page => page.getByRole('dialog');
/**
 * @param {import('@playwright/test').Page} page
 * @param {number} n from 1
 */
const rowOf = (page, n) => dialogOf(page).getByRole('group', { name: `Filter ${n}`, exact: true });
/**
 * sets a row's value in one edit, which applies the rows once
 * @param {import('@playwright/test').Page} page
 * @param {number} n from 1
 * @param {string} text
 */
const typeInto = (page, n, text) => rowOf(page, n).getByRole('textbox', { name: 'Value' }).fill(text);

test('it opens the filters panel over the whole database, and applies it to the list as it is edited', async ({ page }) => {
	const button = await mountDialog(page);
	await button.click();
	const dialog = dialogOf(page);
	await expect(dialog.getByRole('heading', { name: 'Database (34 comets)' })).toBeVisible();
	await expect(dialog.getByRole('form', { name: 'Filters' })).toBeVisible();
	await typeInto(page, 3, '20');
	await expect(dialog.getByRole('heading')).toHaveText('Database (9/34 comets)');
	expect(await names(page)).toHaveLength(9);
	await typeInto(page, 1, 'lemmon');
	expect(await names(page)).toEqual(['C/2025 A6 (Lemmon)']);
	await typeInto(page, 1, '');
	await expect(dialog.getByRole('heading')).toHaveText('Database (9/34 comets)');
	await typeInto(page, 1, 'nothing like it');
	await expect(dialog.getByRole('heading')).toHaveText('Database (0/34 comets)');
	await typeInto(page, 1, '');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(button).toBeFocused();
	// the next opening starts from the filters the list has
	await button.click();
	await expect(dialog.getByRole('heading')).toHaveText('Database (9/34 comets)');
	await expect(rowOf(page, 3).getByRole('checkbox', { name: 'Active' })).toBeChecked();
	await expect(rowOf(page, 3).getByRole('textbox', { name: 'Value' })).toHaveValue('20');
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	expect(await names(page)).toHaveLength(9);
});

test('a row in error is marked by its row and leaves the list as it was', async ({ page }) => {
	await (await mountDialog(page)).click();
	await typeInto(page, 1, 'encke');
	const value = rowOf(page, 2).getByRole('textbox', { name: 'Value' });
	await rowOf(page, 2).getByRole('checkbox', { name: 'Active' }).check();
	await expect(rowOf(page, 2).getByRole('alert')).toHaveText('Please enter value for "Perihelion distance"');
	await expect(value).toHaveAttribute('aria-invalid', 'true');
	await expect(rowOf(page, 1).getByRole('alert')).toBeHidden();
	expect(await names(page)).toEqual(['2P/Encke']);
	await expect(dialogOf(page).getByRole('heading')).toHaveText('Database (1/34 comets)');
	// Apply and Enter go to its field, and a value takes the mark away
	await dialogOf(page).getByRole('button', { name: 'Apply' }).click();
	await expect(value).toBeFocused();
	await rowOf(page, 1).getByRole('textbox', { name: 'Value' }).press('Enter');
	await expect(value).toBeFocused();
	await value.pressSequentially('1');
	await expect(rowOf(page, 2).getByRole('alert')).toBeHidden();
	await expect(value).not.toHaveAttribute('aria-invalid');
	expect(await names(page)).toEqual(['2P/Encke']);
});

test('a row has the editor of its property; + adds rows up to ten, and a row removed applies', async ({ page }) => {
	await (await mountDialog(page)).click();
	const row = rowOf(page, 2);
	await row.getByRole('combobox', { name: 'Property' }).selectOption('Perihelion date');
	await expect(row.getByRole('combobox', { name: 'Compare' })).toHaveValue('greaterThan');
	await expect(row.locator('.date-picker__button')).toHaveText('01.09.2026. 00:00:00');
	await row.getByRole('button', { name: 'Date presets' }).click();
	await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Today' }).click();
	await expect(row.getByRole('checkbox', { name: 'Active' })).toBeChecked();
	expect((await names(page)).length).toBeLessThan(34);
	await row.getByRole('combobox', { name: 'Property' }).selectOption('Inclination');
	await expect(row.locator('.filter-fields__unit')).toHaveText('°');

	const add = dialogOf(page).getByRole('button', { name: 'Add filter' });
	for (let n = 4; n <= 10; n++) {
		await add.click();
		await expect(rowOf(page, n).getByRole('combobox', { name: 'Property' })).toBeFocused();
		await expect(rowOf(page, n).getByRole('combobox', { name: 'Property' })).toHaveValue('full');
	}
	await expect(add).toBeHidden();
	await rowOf(page, 2).getByRole('button', { name: 'Remove filter' }).click();
	await expect(dialogOf(page).getByRole('group', { name: /^Filter \d+$/ })).toHaveCount(9);
	await expect(rowOf(page, 2).getByRole('button', { name: 'Remove filter' })).toBeFocused();
	await expect(rowOf(page, 2).getByRole('combobox', { name: 'Property' })).toHaveValue('CurrentMag');
	await expect(add).toBeVisible();
	expect(await names(page)).toHaveLength(34);
	await typeInto(page, 9, 'halley');
	expect(await names(page)).toEqual(['1P/Halley']);
	await rowOf(page, 9).getByRole('button', { name: 'Remove filter' }).click();
	expect(await names(page)).toHaveLength(34);
});

test('over a list without filters it starts with a row to fill in', async ({ page }) => {
	await (await mountDialog(page, [])).click();
	await expect(dialogOf(page).getByRole('group', { name: /^Filter \d+$/ })).toHaveCount(1);
	await typeInto(page, 1, 'encke');
	expect(await names(page)).toEqual(['2P/Encke']);
});
