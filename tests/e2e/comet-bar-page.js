// The parts of the comet bar the tests of the views that have it share: the chosen comet and its switcher, the
// comet's values, and One comet or All.
import { expect } from './fixtures.js';

/** @typedef {import('@playwright/test').Locator} Locator */

/** @param {Locator} view */
export const barOf = view => view.getByRole('group', { name: 'Comet', exact: true });

/** the button with the chosen comet's name @param {Locator} view */
export const switcherOf = view => barOf(view).locator('.comet-switcher__button');

/** the switcher's popup @param {Locator} view */
export const popupOf = view => barOf(view).getByRole('dialog', { name: 'Find a comet' });

/** the popup's field @param {Locator} view */
export const findOf = view => popupOf(view).getByRole('combobox', { name: 'Find a comet' });

/** the comets the popup lists @param {Locator} view */
export const optionsOf = view => popupOf(view).getByRole('listbox', { name: 'Comets' }).getByRole('option');

/** what the bar says of the comet now @param {Locator} view @param {'CurrentMag' | 'CurrentAlt' | 'Tn'} key */
export const valueOf = (view, key) => barOf(view).locator(`[data-key="${key}"]`);

/** @param {Locator} view */
export const oneOf = view => barOf(view).getByRole('button', { name: 'One comet' });

/** @param {Locator} view */
export const allOf = view => barOf(view).getByRole('button', { name: /^All \d+$/ });

/**
 * chooses a comet through the switcher, on One comet
 * @param {Locator} view
 * @param {string} full
 */
export async function chooseComet(view, full) {
	await oneOf(view).click();
	await switcherOf(view).click();
	await findOf(view).fill(full);
	await optionsOf(view).filter({ hasText: full }).first().click();
	await expect(popupOf(view)).toBeHidden();
	await expect(switcherOf(view)).toHaveText(full);
}

/**
 * All, over some comets
 * @param {Locator} view
 * @param {number} [count]
 */
export async function chooseAll(view, count = 34) {
	await expect(allOf(view)).toHaveText(`All ${count}`);
	await allOf(view).click();
	await expect(allOf(view)).toHaveAttribute('aria-pressed', 'true');
}
