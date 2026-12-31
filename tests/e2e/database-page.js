// The parts of the Database view its tests share: the view, its comet table with the names of its rows,
// the comet selected, and its sort, by the headings or, on the phone, by the menu.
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
