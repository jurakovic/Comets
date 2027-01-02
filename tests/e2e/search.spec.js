// The Database view's search: the comets a name finds, on top of the filters and the sort, and what it
// leaves as it is, the selection, the details and the other views; its keys, / that goes to it, Enter, Esc
// and those of the table; when it is cleared; Delete while it is in use; and the whole MPC file, in which
// each letter shows at once.
import { readFileSync } from 'node:fs';
import { matchingComets } from '../../app/js/core/comets/find.js';
import { sortComets } from '../../app/js/core/comets/sort.js';
import { importElements } from '../../app/js/core/formats/import.js';
import { createObservationsService } from '../../app/js/services/observations.js';
import { createFakeClock } from '../helpers/fakes.js';
import { SAMPLE } from '../helpers/ephemeris.js';
import { VECTOR_NOW } from '../helpers/vectors.js';
import { addButton, addFilter, editorOf, nameOf, namesOf, selectedOf, sortBy, tableOf, valueOf, viewOf } from './database-page.js';
import { expect, holdDatabase, landDatabase, MODIFIERS, seed, takesKey, test } from './fixtures.js';

/** @typedef {import('@playwright/test').Page} Page */

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const SAMPLE_TEXT = vector('import/sample.txt');

/** @param {Page} page */
const searchOf = page => viewOf(page).getByRole('combobox', { name: 'Find a comet' });
/** @param {Page} page */
const titleOf = page => viewOf(page).getByRole('heading', { level: 1 });
/** the name over the details @param {Page} page */
const detailsOf = page => viewOf(page).getByRole('heading', { level: 2 });
/** the sample's full names that pass, in the table's order @param {(comet: typeof SAMPLE[number]) => boolean} pass */
const names = pass => SAMPLE.filter(pass).map(comet => comet.full);
const ATLAS = names(comet => comet.full.includes('ATLAS'));
/** those p/ finds, as every other name with a p */
const PERIODIC = names(comet => comet.full.toLowerCase().includes('p'));

/** goes to another view by the navigation, and back @param {Page} page @param {() => Promise<void>} [meanwhile] */
async function visitElements(page, meanwhile = async () => {}) {
	await page.locator('.shell-nav a[href="#/elements"]').click();
	await expect(page.locator('[data-view="elements"]')).toBeVisible();
	await meanwhile();
	await page.locator('.shell-nav a[href="#/database"]').click();
	await expect(viewOf(page)).toBeVisible();
}

test.describe('with the sample collection', () => {
	test.beforeEach(async ({ page }) => {
		await page.clock.setFixedTime(VECTOR_NOW);
		await seed(page, { database: SAMPLE_TEXT, settings: { automaticUpdate: false } });
		await expect(namesOf(page)).toHaveCount(34);
	});

	test('the table has the comets found as a name is typed, and all else stays as it is', async ({ page }) => {
		await nameOf(page, '2P/Encke').click();
		await searchOf(page).pressSequentially('c2023A3');
		await expect(namesOf(page)).toHaveText(['C/2023 A3 (Tsuchinshan-ATLAS)']);
		// the comet chosen is not in the table, and its details still show
		await expect(tableOf(page).getByRole('row', { selected: true })).toHaveCount(0);
		await expect(detailsOf(page)).toHaveText('2P/Encke');
		await expect(titleOf(page)).toHaveText('Database (34 comets)');
		await expect(page.locator('.shell-status__count')).toHaveText('Comets: 34');
		await searchOf(page).fill('no such comet');
		await expect(namesOf(page)).toHaveCount(0);
		await expect(viewOf(page).getByRole('button', { name: 'Delete' })).toBeEnabled();
		await searchOf(page).fill('encke');
		await expect(selectedOf(page)).toHaveText('2P/Encke');
		// what has no letter and no digit finds them all
		await searchOf(page).fill('/');
		await expect(namesOf(page)).toHaveCount(34);
		await expect(selectedOf(page)).toBeInViewport();
	});

	test('it is over the filters and in the sort, which change under it', async ({ page }) => {
		await addFilter(page, 'Perihelion distance', '1');
		await searchOf(page).fill('atlas');
		const near = names(comet => comet.q < 1 && comet.full.includes('ATLAS'));
		await expect(namesOf(page)).toHaveText(near);
		await expect(titleOf(page)).toHaveText(`Database (${names(comet => comet.q < 1).length}/34 comets)`);
		await viewOf(page).getByRole('button', { name: /^Remove filter/ }).click();
		await expect(namesOf(page)).toHaveText(ATLAS);
		await sortBy(page, 'Current magnitude');
		const { value } = createObservationsService({ clock: createFakeClock(VECTOR_NOW), observer: () => ({ latitude: 0, longitude: 0 }) });
		const byMagnitude = sortComets(SAMPLE, { property: 'CurrentMag', ascending: true }, value).map(comet => comet.full);
		await searchOf(page).fill('p/');
		expect(byMagnitude.filter(full => PERIODIC.includes(full))).not.toEqual(PERIODIC);
		await expect(namesOf(page)).toHaveText(byMagnitude.filter(full => PERIODIC.includes(full)));
		await searchOf(page).fill('atlas');
		// a filter that hides the comet chosen leaves it, and Enter goes on to the first one still found
		await nameOf(page, ATLAS[0]).click();
		await addFilter(page, 'Full name', ATLAS[1].slice(0, 9));
		await expect(namesOf(page)).toHaveText([ATLAS[1]]);
		await expect(selectedOf(page)).toHaveCount(0);
		await expect(detailsOf(page)).toHaveText(ATLAS[0]);
		await searchOf(page).press('Enter');
		await expect(tableOf(page)).toBeFocused();
		await expect(selectedOf(page)).toHaveText(ATLAS[1]);
		await expect(detailsOf(page)).toHaveText(ATLAS[1]);
		// with nothing typed it only goes to the table
		await searchOf(page).fill('');
		await viewOf(page).getByRole('button', { name: /^Remove filter/ }).click();
		await addFilter(page, 'Full name', 'encke');
		await expect(namesOf(page)).toHaveText(['2P/Encke']);
		await searchOf(page).press('Enter');
		await expect(tableOf(page)).toBeFocused();
		await expect(selectedOf(page)).toHaveCount(0);
		await expect(detailsOf(page)).toHaveText(ATLAS[1]);
	});

	test('the arrow and the page keys in it move the selection; Enter goes to the table, on the first comet found or the one they have gone on to', async ({ page }) => {
		const search = searchOf(page);
		await nameOf(page, ATLAS[2]).click();
		await search.fill('atlas');
		await search.press('Enter');
		await expect(tableOf(page)).toBeFocused();
		await expect(selectedOf(page)).toHaveText(ATLAS[0]);
		await expect(detailsOf(page)).toHaveText(ATLAS[0]);

		// from none in the table, on to the second one
		await nameOf(page, ATLAS[1]).click();
		await search.fill('p/');
		await expect(namesOf(page)).toHaveText(PERIODIC);
		await search.press('ArrowDown');
		await expect(selectedOf(page)).toHaveText(PERIODIC[0]);
		await search.press('ArrowDown');
		await expect(selectedOf(page)).toHaveText(PERIODIC[1]);
		await expect(detailsOf(page)).toHaveText(PERIODIC[1]);
		await expect(search).toBeFocused();
		const selected = tableOf(page).getByRole('row', { selected: true });
		expect(await search.getAttribute('aria-activedescendant')).toBe(await selected.getAttribute('id'));
		expect(await search.getAttribute('aria-controls')).toBe(await tableOf(page).getAttribute('id'));
		await search.press('Enter');
		await expect(tableOf(page)).toBeFocused();
		await expect(selectedOf(page)).toHaveText(PERIODIC[1]);
		await expect(search).toHaveValue('p/');

		// Home and End are the text's, and so is a key with a modifier
		for (const key of ['Home', 'End']) expect(await takesKey(search, { key }), key).toBe(false);
		for (const modifier of MODIFIERS) expect(await takesKey(search, { key: 'ArrowDown', [modifier]: true }), modifier).toBe(false);
		await search.press('PageDown');
		await expect(selectedOf(page)).not.toHaveText(PERIODIC[1]);
		await expect(selectedOf(page)).toBeInViewport();
		// with none found Enter does nothing, and held it opens no comet in the Orbit viewer
		await search.fill('no such comet');
		await search.press('Enter');
		await expect(search).toBeFocused();
		await search.fill('encke');
		await page.keyboard.down('Enter');
		await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
		await expect(tableOf(page)).toBeFocused();
		await expect(selectedOf(page)).toHaveText('2P/Encke');
		await expect(viewOf(page)).toBeVisible();
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/#\/orbit$/);
	});

	test('Esc clears it, with the focus where it is, and an empty one leaves Esc to the browser', async ({ page }) => {
		await nameOf(page, ATLAS[0]).click();
		await searchOf(page).fill('encke');
		await expect(namesOf(page)).toHaveCount(1);
		await searchOf(page).press('Escape');
		await expect(searchOf(page)).toHaveValue('');
		await expect(searchOf(page)).toBeFocused();
		await expect(namesOf(page)).toHaveCount(34);
		await expect(selectedOf(page)).toHaveText(ATLAS[0]);
		await expect(selectedOf(page)).toBeInViewport();
		expect(await takesKey(searchOf(page), { key: 'Escape' })).toBe(false);
	});

	test('/ goes to it from anywhere in the view but a text field, also where the key is a digit\'s', async ({ page }) => {
		const search = searchOf(page);
		await tableOf(page).focus();
		await page.keyboard.press('/');
		await expect(search).toBeFocused();
		await expect(search).toHaveValue('');
		await page.keyboard.type('c/2023 a3');
		await expect(search).toHaveValue('c/2023 a3');
		await search.press('Enter');
		// what is typed next takes the place of the text
		expect(await takesKey(tableOf(page), { key: '/', code: 'Digit7', shiftKey: true })).toBe(true);
		await expect(search).toBeFocused();
		await page.keyboard.type('encke');
		await expect(search).toHaveValue('encke');

		// it closes the filter editor and the menus, and is a letter like any other in the editor's text
		await addButton(page).click();
		await editorOf(page).getByRole('combobox', { name: 'Property' }).selectOption('Full name');
		await valueOf(page).focus();
		await page.keyboard.press('/');
		await expect(valueOf(page)).toHaveValue('/');
		await editorOf(page).getByRole('combobox', { name: 'Compare' }).focus();
		await page.keyboard.press('/');
		await expect(editorOf(page)).toBeHidden();
		await expect(search).toBeFocused();
		// the date presets in the details are a menu too; the clock beside them goes on
		const live = viewOf(page).locator('.live-ephemeris');
		await live.getByRole('button', { name: 'Date presets' }).click();
		const presets = page.getByRole('menu', { name: 'Date presets' });
		await expect(presets.getByRole('menuitem', { name: 'Today' })).toBeVisible();
		await page.keyboard.press('/');
		await expect(presets).toBeHidden();
		await expect(search).toBeFocused();
		const date = live.locator('.date-picker__button');
		await expect(date).not.toHaveText(String(await date.textContent()));

		// under a dialog, or in a view without a search, the key is the browser's
		await viewOf(page).getByRole('button', { name: 'Delete' }).click();
		const question = page.getByRole('alertdialog');
		expect(await takesKey(question.getByRole('button', { name: 'No' }), { key: '/' })).toBe(false);
		await question.getByRole('button', { name: 'No' }).click();
		await visitElements(page, async () => {
			expect(await takesKey(page.locator('body'), { key: '/' })).toBe(false);
		});
	});

	test('it goes with Reset and as another view shows, and stays under Update and across a width', async ({ page }) => {
		const search = searchOf(page);
		await nameOf(page, ATLAS[0]).click();
		await search.fill('encke');
		await viewOf(page).getByRole('button', { name: 'Reset', exact: true }).click();
		await expect(search).toHaveValue('');
		await expect(namesOf(page)).toHaveCount(34);

		await search.fill('encke');
		await visitElements(page, async () => {
			// the whole selection, which the search is not part of
			await expect(page.locator('[data-view="elements"] pre')).toContainText('1P/Halley');
		});
		await expect(search).toHaveValue('');
		await expect(namesOf(page)).toHaveCount(34);
		await expect(selectedOf(page)).toHaveText(ATLAS[0]);
		await expect(selectedOf(page)).toBeInViewport();

		await search.fill('encke');
		for (const width of [800, 390, 1280]) {
			await page.setViewportSize({ width, height: 800 });
			await expect(search).toHaveValue('encke');
			await expect(namesOf(page)).toHaveText(['2P/Encke']);
		}
		await page.locator('.shell-nav a[href="#/update"]').click();
		const dialog = page.getByRole('dialog', { name: 'Update' });
		await dialog.getByLabel('Choose file').setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from(SAMPLE_TEXT) });
		await dialog.getByRole('button', { name: 'Import' }).click();
		await expect(dialog).toBeHidden();
		await expect(search).toHaveValue('encke');
		await expect(namesOf(page)).toHaveText(['2P/Encke']);
		await expect(detailsOf(page)).toHaveText(ATLAS[0]);
	});

	test('Delete goes on to the comet in its place among those found, and from one the search hides to the next of all', async ({ page }) => {
		const remove = async (/** @type {string} */ full) => {
			await viewOf(page).getByRole('button', { name: 'Delete' }).click();
			await page.getByRole('alertdialog', { name: `Do you really want to delete ${full}` }).getByRole('button', { name: 'Yes' }).click();
		};
		await searchOf(page).fill('atlas');
		await nameOf(page, ATLAS[1]).click();
		await remove(ATLAS[1]);
		await expect(namesOf(page)).toHaveText(ATLAS.filter(full => full !== ATLAS[1]));
		await expect(selectedOf(page)).toHaveText(ATLAS[2]);
		await nameOf(page, String(ATLAS.at(-1))).click();
		await remove(String(ATLAS.at(-1)));
		await expect(selectedOf(page)).toHaveText(String(ATLAS.at(-2)));
		// the only one found, and then one not in the table
		await searchOf(page).fill('1phalley');
		await searchOf(page).press('Enter');
		await remove('1P/Halley');
		await expect(namesOf(page)).toHaveCount(0);
		await expect(detailsOf(page)).toHaveText('2P/Encke');
		await remove('2P/Encke');
		await expect(detailsOf(page)).toHaveText(SAMPLE[2].full);
		await expect(titleOf(page)).toHaveText('Database (30 comets)');
	});
});

test('it waits for the stored database, and an empty one has nothing to find', async ({ page }) => {
	await page.goto('./');
	await expect(titleOf(page)).toHaveText('Database (0 comets)');
	await expect(searchOf(page)).toBeDisabled();
	await seed(page, { database: SAMPLE_TEXT });
	await holdDatabase(page);
	await page.reload();
	await expect(titleOf(page)).toHaveText('Database');
	await expect(searchOf(page)).toBeDisabled();
	await landDatabase(page);
	await expect(namesOf(page)).toHaveCount(34);
	await expect(searchOf(page)).toBeEnabled();
});

test('over the whole MPC file each letter typed shows at once', async ({ page }) => {
	const full = importElements([], 'MPC', vector('import/full/Soft00Cmt.txt')).comets;
	await page.clock.setFixedTime(VECTOR_NOW);
	await seed(page, { database: vector('import/full/Soft00Cmt.txt'), settings: { automaticUpdate: false } });
	await expect(namesOf(page)).toHaveCount(963);
	await tableOf(page).press('End');
	// how long after each letter, typed or deleted, the next frame is there, ms
	const delays = await searchOf(page).evaluate(async field => {
		const input = /** @type {HTMLInputElement} */ (field);
		const frame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
		const delays = [];
		for (const text of ['c', 'c/', 'c/2', 'c/20', 'c/202', 'c/20', 'c/2', 'c', '']) {
			await frame();
			const start = performance.now();
			input.value = text;
			input.dispatchEvent(new InputEvent('input', { bubbles: true }));
			await frame();
			delays.push(performance.now() - start);
		}
		return delays.toSorted((a, b) => a - b);
	});
	// about 30 ms on a desktop, with room for a slow machine
	expect(delays[4]).toBeLessThan(250);
	await searchOf(page).pressSequentially('linear');
	const found = matchingComets(full, 'linear').map(comet => comet.full);
	expect(found.length).toBeGreaterThan(50);
	expect(await namesOf(page).allTextContents()).toEqual(found);
	// from the top, though the table was at its end
	await expect(namesOf(page).first()).toBeInViewport();
});
