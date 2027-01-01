// The parts of the Database view its tests share: the view, its comet table with the names of its rows,
// the comet selected, its sort, by the headings or, on the phone, by the menu, and its filters, a chip each.
import { expect } from './fixtures.js';

/** @param {import('@playwright/test').Page} page */
export const viewOf = page => page.locator('[data-view="database"]');

/** @param {import('@playwright/test').Page} page */
export const tableOf = page => viewOf(page).getByRole('grid', { name: 'Comets' });

/** the comets' names, one in each row @param {import('@playwright/test').Page} page */
export const namesOf = page => tableOf(page).getByRole('rowheader');

/**
 * a comet's name in the table
 * @param {import('@playwright/test').Page} page
 * @param {string} full
 */
export const nameOf = (page, full) => tableOf(page).getByRole('rowheader', { name: full, exact: true });

/** the name in the row selected @param {import('@playwright/test').Page} page */
export const selectedOf = page => tableOf(page).getByRole('row', { selected: true }).getByRole('rowheader');

/**
 * sorts the table by a property it has a column of, ascending from another one
 * @param {import('@playwright/test').Page} page
 * @param {string} label the property's
 */
export async function sortBy(page, label) {
	const menuButton = viewOf(page).getByRole('button', { name: 'Sort by' });
	await expect(tableOf(page)).toBeVisible();
	if (await menuButton.isVisible()) {
		await menuButton.click();
		await page.getByRole('menu', { name: 'Sort by' }).getByRole('menuitemradio', { name: label, exact: true }).click();
	} else {
		await tableOf(page).getByTitle(label).click();
	}
}

/** + Filter @param {import('@playwright/test').Page} page */
export const addButton = page => viewOf(page).getByRole('button', { name: '+ Filter' });

/** the filters' chips, in their order @param {import('@playwright/test').Page} page */
export const chipsOf = page => viewOf(page).getByRole('list', { name: 'Filters' }).getByRole('listitem');

/** the button of a chip, which says what its filter does @param {import('@playwright/test').Page} page @param {string} text */
export const chipOf = (page, text) => chipsOf(page).getByRole('button', { name: text, exact: true });

/** the editor of a filter, at its chip @param {import('@playwright/test').Page} page */
export const editorOf = page => viewOf(page).getByRole('dialog', { name: 'Filter', exact: true });

/** the value's field in a filter's editor @param {import('@playwright/test').Page} page */
export const valueOf = page => editorOf(page).getByRole('textbox', { name: 'Value' });

/**
 * adds a filter with the property's own compare, and closes its editor
 * @param {import('@playwright/test').Page} page
 * @param {string} label the property's
 * @param {string} value a text or a number
 */
export async function addFilter(page, label, value) {
	await addButton(page).click();
	await editorOf(page).getByRole('combobox', { name: 'Property' }).selectOption(label);
	await valueOf(page).fill(value);
	await valueOf(page).press('Enter');
	await expect(editorOf(page)).toBeHidden();
}
