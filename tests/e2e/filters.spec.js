// The Database view's filters as chips: + Filter and the editor at a chip, which applies every edit, each
// kind of value with its compares, a filter left without a value, how the editor closes and where the focus
// goes, removing chips, ten filters, Reset, an import or another view while the editor is open, the chosen
// comet kept under a filter that hides it; and filters.json cases through the chips, over the MPC snapshot at the
// vectors' clock.
import { readFileSync } from 'node:fs';
import { COMPARES_BY_TYPE } from '../../app/js/core/comets/compares.js';
import { createFilter } from '../../app/js/core/comets/filter.js';
import { filterText } from '../../app/js/core/comets/filter-text.js';
import { property } from '../../app/js/core/comets/properties.js';
import { addButton, addFilter, chipOf, chipsOf, editorOf, nameOf, namesOf, selectedOf, valueOf, viewOf } from './database-page.js';
import { expect, holdDatabase, landDatabase, seed, test } from './fixtures.js';

/** @typedef {import('@playwright/test').Page} Page */

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const SAMPLE = vector('import/sample.txt');
/** @type {Array<{ full: string, q: number, e: number, Tn: number, sortkey: string }>} the sample collection */
const COMETS = JSON.parse(vector('comets.json')).comets
	.toSorted((/** @type {any} */ a, /** @type {any} */ b) => (a.sortkey < b.sortkey ? -1 : a.sortkey > b.sortkey ? 1 : 0));
/** the sample's full names that pass, in the table's order */
const names = (/** @type {(comet: typeof COMETS[number]) => boolean} */ pass) => COMETS.filter(pass).map(c => c.full);
const FILTERS = JSON.parse(vector('filters.json'));
/** the vectors' clock, at which the default Perihelion date is 1 September 2026 */
const VECTOR_NOW = new Date('2026-10-18T12:00:00Z');

/** @param {Page} page */
const titleOf = page => viewOf(page).getByRole('heading', { level: 1 });
/** the texts of the chips, in their order @param {Page} page */
const textsOf = page => chipsOf(page).evaluateAll(chips => chips.map(chip => chip.querySelector('button')?.textContent));
/** @param {Page} page */
const propertyOf = page => editorOf(page).getByRole('combobox', { name: 'Property' });
/** @param {Page} page */
const compareOf = page => editorOf(page).getByRole('combobox', { name: 'Compare' });
/** the date picker's button in the editor @param {Page} page */
const dateOf = page => editorOf(page).locator('.date-picker__button');
/** @param {Page} page */
const dateEditorOf = page => page.getByRole('dialog', { name: 'Universal Time (UTC)' });

/**
 * types into a field that refuses what it cannot hold, from empty
 * @param {import('@playwright/test').Locator} field
 * @param {string} text
 */
async function typeInto(field, text) {
	await field.fill('');
	await field.pressSequentially(text);
}

/** sets the editor's date through its date editor's JD field @param {Page} page @param {string} jd */
async function pickJd(page, jd) {
	await dateOf(page).click();
	await typeInto(dateEditorOf(page).getByRole('textbox', { name: 'JD' }), jd);
	await dateEditorOf(page).getByRole('button', { name: 'OK' }).click();
	await expect(dateEditorOf(page)).toBeHidden();
}

/** imports the sample from a file, in the Update dialog shown @param {Page} page */
async function importSample(page) {
	const dialog = page.getByRole('dialog', { name: 'Update' });
	await dialog.getByLabel('Choose file').setInputFiles({ name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from(SAMPLE) });
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(dialog).toBeHidden();
}

test.describe('with the sample collection', () => {
	test.beforeEach(async ({ page }) => {
		await page.clock.setFixedTime(VECTOR_NOW);
		await seed(page, { database: SAMPLE });
		await expect(namesOf(page)).toHaveCount(34);
	});

	test('there are none at first; + Filter opens the editor on a new one, of the current magnitude', async ({ page }) => {
		await expect(chipsOf(page)).toHaveCount(0);
		await addButton(page).click();
		await expect(editorOf(page)).toBeVisible();
		expect(await textsOf(page)).toEqual(['Current magnitude < …']);
		await expect(chipOf(page, 'Current magnitude < …')).toHaveAttribute('aria-expanded', 'true');
		await expect(propertyOf(page)).toHaveValue('CurrentMag');
		await expect(propertyOf(page).getByRole('option')).toHaveCount(17);
		await expect(compareOf(page)).toHaveValue('lessThan');
		await expect(compareOf(page).getByRole('option')).toHaveText(['Greater than (>)', 'Less than (<)', 'Equals (=)']);
		await expect(valueOf(page)).toHaveValue('');
		await expect(valueOf(page)).toBeFocused();
		await expect(titleOf(page)).toHaveText('Database (34 comets)');
	});

	test('a value filters as it is typed, and its chip says so; the chip opens it again', async ({ page }) => {
		await addButton(page).click();
		await propertyOf(page).selectOption('Full name');
		await expect(compareOf(page).getByRole('option')).toHaveText(['Contains', 'Does not contain', 'Starts with', 'Ends with']);
		await valueOf(page).pressSequentially('halley');
		await expect(namesOf(page)).toHaveText(['1P/Halley']);
		await expect(titleOf(page)).toHaveText('Database (1/34 comets)');
		await expect(page.locator('.shell-status__count')).toHaveText('Comets: 1 (34)');
		await valueOf(page).pressSequentially(', encke');
		await expect(namesOf(page)).toHaveText(names(c => /halley|encke/i.test(c.full)));
		await valueOf(page).press('Enter');
		await expect(editorOf(page)).toBeHidden();
		const chip = chipOf(page, 'Full name contains halley, encke');
		await expect(chip).toBeFocused();
		await expect(chip).toHaveAttribute('aria-expanded', 'false');

		await addFilter(page, 'Perihelion distance', '0.5');
		await expect(namesOf(page)).toHaveText(['2P/Encke']);
		expect(await textsOf(page)).toEqual(['Full name contains halley, encke', 'Perihelion distance < 0.5 AU']);
		await chip.click();
		await expect(propertyOf(page)).toHaveValue('full');
		await expect(valueOf(page)).toHaveValue('halley, encke');
		await expect(valueOf(page)).toBeFocused();
		await typeInto(valueOf(page), 'machholz');
		await expect(namesOf(page)).toHaveText(['96P-B/Machholz']);
		expect(await textsOf(page)).toEqual(['Full name contains machholz', 'Perihelion distance < 0.5 AU']);
		// a click on its own chip closes it, and one on another chip moves it there
		await chipOf(page, 'Full name contains machholz').click();
		await expect(editorOf(page)).toBeHidden();
		await chipOf(page, 'Full name contains machholz').click();
		await chipOf(page, 'Perihelion distance < 0.5 AU').click();
		await expect(propertyOf(page)).toHaveValue('q');
		await expect(valueOf(page)).toHaveValue('0.5');
		await expect(chipsOf(page).locator('[aria-expanded="true"]')).toHaveText('Perihelion distance < 0.5 AU');
	});

	test('a click that comes without a press, as a screen reader makes one, moves the editor to its chip too', async ({ page }) => {
		const click = (/** @type {import('@playwright/test').Locator} */ button) => button.evaluate(element => /** @type {HTMLElement} */ (element).click());
		await addFilter(page, 'Eccentricity', '1');
		await addButton(page).click();
		await click(chipOf(page, 'Eccentricity < 1'));
		await expect(propertyOf(page)).toHaveValue('e');
		await expect(valueOf(page)).toHaveValue('1');
		// the new filter, left without a value, is gone
		expect(await textsOf(page)).toEqual(['Eccentricity < 1']);
		await expect(chipsOf(page).locator('[aria-expanded="true"]')).toHaveText('Eccentricity < 1');
		await click(chipOf(page, 'Eccentricity < 1'));
		await expect(editorOf(page)).toBeHidden();
		await expect(namesOf(page)).toHaveText(names(c => c.e < 1));
	});

	test('a number takes what its property allows; the property and the compare apply as they change', async ({ page }) => {
		await addButton(page).click();
		await propertyOf(page).selectOption('Perihelion distance');
		await expect(editorOf(page).locator('.filter-fields__unit')).toHaveText('AU');
		await valueOf(page).pressSequentially('0.5x');
		await expect(valueOf(page)).toHaveValue('0.5');
		await expect(namesOf(page)).toHaveText(names(c => c.q < 0.5));
		await valueOf(page).pressSequentially('1234567');
		await expect(valueOf(page)).toHaveValue('0.512345');
		await typeInto(valueOf(page), '16');
		await expect(valueOf(page)).toHaveValue('1');
		await typeInto(valueOf(page), '0.5');
		await compareOf(page).selectOption('Greater than (>)');
		await expect(namesOf(page)).toHaveText(names(c => c.q > 0.5));

		// a new property: its default compare and its unit, the number kept
		await propertyOf(page).selectOption('Eccentricity');
		await expect(compareOf(page)).toHaveValue('lessThan');
		await expect(valueOf(page)).toHaveValue('0.5');
		await expect(namesOf(page)).toHaveText(names(c => c.e < 0.5));
		await propertyOf(page).selectOption('Inclination');
		await expect(editorOf(page).locator('.filter-fields__unit')).toHaveText('°');
		expect(await textsOf(page)).toEqual(['Inclination < 0.5°']);
		// a text has a field of its own, empty at first, and the number is back with a number's property
		await propertyOf(page).selectOption('Discoverer');
		await expect(compareOf(page)).toHaveValue('contains');
		await expect(valueOf(page)).toHaveValue('');
		await expect(namesOf(page)).toHaveCount(34);
		await valueOf(page).pressSequentially('halley');
		await expect(namesOf(page)).toHaveText(['1P/Halley']);
		await propertyOf(page).selectOption('Eccentricity');
		await expect(valueOf(page)).toHaveValue('0.5');
		await expect(namesOf(page)).toHaveText(names(c => c.e < 0.5));
		// no value yet: a sign without its digits
		await propertyOf(page).selectOption('Current magnitude');
		await typeInto(valueOf(page), '-');
		expect(await textsOf(page)).toEqual(['Current magnitude < …']);
		await expect(namesOf(page)).toHaveCount(34);
	});

	test('a date filters at once, from the default start date; its editor and its presets open over the filter\'s', async ({ page }) => {
		await addButton(page).click();
		await propertyOf(page).selectOption('Perihelion date');
		await expect(dateOf(page)).toHaveText('01.09.2026. 00:00:00');
		await expect(compareOf(page)).toHaveValue('greaterThan');
		await expect(namesOf(page)).toHaveText(names(c => c.Tn > 2461284.5));
		expect(await textsOf(page)).toEqual(['Perihelion date > 01.09.2026.']);
		await editorOf(page).getByRole('button', { name: 'Date presets' }).click();
		await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Today' }).click();
		await expect(editorOf(page)).toBeVisible();
		await expect(namesOf(page)).toHaveText(names(c => c.Tn > 2461331.5));
		await pickJd(page, '2461331.75');
		await expect(editorOf(page)).toBeVisible();
		await expect(dateOf(page)).toBeFocused();
		await compareOf(page).selectOption('Less than (<)');
		await expect(namesOf(page)).toHaveText(names(c => c.Tn < 2461331.75));
		await compareOf(page).selectOption('Equals (=)');
		await expect(namesOf(page)).toHaveText(names(c => Math.abs(c.Tn - 2461331.75) <= 1));
		expect(await textsOf(page)).toEqual(['Perihelion date = 18.10.2026. 06:00:00']);

		// Esc and a press outside close what is on top, and then the filter's editor
		await dateOf(page).click();
		await page.keyboard.press('Escape');
		await expect(dateEditorOf(page)).toHaveCount(0);
		await expect(editorOf(page)).toBeVisible();
		await dateOf(page).click();
		await expect(dateEditorOf(page)).toBeVisible();
		await page.mouse.click(2, 2);
		await expect(dateEditorOf(page)).toHaveCount(0);
		await expect(editorOf(page)).toBeVisible();
		await editorOf(page).getByRole('button', { name: 'Date presets' }).click();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('menu', { name: 'Date presets' })).toBeHidden();
		await expect(editorOf(page)).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(editorOf(page)).toBeHidden();
		await expect(chipOf(page, 'Perihelion date = 18.10.2026. 06:00:00')).toBeFocused();
	});

	test('a filter without a value filters nothing, and goes as the editor closes, by Enter, Esc, Tab or a press outside', async ({ page }) => {
		for (const close of [
			() => page.keyboard.press('Enter'),
			() => page.keyboard.press('Escape'),
			() => page.keyboard.press('Tab')
		]) {
			await addButton(page).click();
			await expect(chipsOf(page)).toHaveCount(1);
			await close();
			await expect(editorOf(page)).toBeHidden();
			await expect(chipsOf(page)).toHaveCount(0);
		}
		await addButton(page).click();
		await page.keyboard.press('Escape');
		await expect(addButton(page)).toBeFocused();
		await addButton(page).click();
		await titleOf(page).click();
		await expect(editorOf(page)).toBeHidden();
		await expect(chipsOf(page)).toHaveCount(0);

		// one emptied goes too, and the focus to the next chip; until then it is there, off
		await addFilter(page, 'Full name', 'halley');
		await addFilter(page, 'Eccentricity', '1');
		await chipOf(page, 'Full name contains halley').click();
		await valueOf(page).fill('');
		await expect(namesOf(page)).toHaveText(names(c => c.e < 1));
		expect(await textsOf(page)).toEqual(['Full name contains …', 'Eccentricity < 1']);
		await page.keyboard.press('Enter');
		expect(await textsOf(page)).toEqual(['Eccentricity < 1']);
		await expect(chipOf(page, 'Eccentricity < 1')).toBeFocused();
		// a press on another chip, which moves as the one without a value goes, is still a press on it
		await addButton(page).click();
		await chipOf(page, 'Eccentricity < 1').click();
		await expect(propertyOf(page)).toHaveValue('e');
		expect(await textsOf(page)).toEqual(['Eccentricity < 1']);
		await valueOf(page).fill('');
		await valueOf(page).press('Escape');
		await addFilter(page, 'Eccentricity', '1');
		await addFilter(page, 'Full name', 'p/');
		await chipOf(page, 'Eccentricity < 1').click();
		await valueOf(page).fill('');
		await chipsOf(page).nth(1).getByRole('button', { name: 'Remove filter: Full name contains p/' }).click();
		await expect(chipsOf(page)).toHaveCount(0);
		await expect(namesOf(page)).toHaveCount(34);
	});

	test('× or Delete removes a filter, and the focus goes to the next chip, or to + Filter', async ({ page }) => {
		await addFilter(page, 'Full name', 'atlas');
		await addFilter(page, 'Perihelion distance', '1');
		await addFilter(page, 'Eccentricity', '1');
		await chipsOf(page).first().getByRole('button', { name: 'Remove filter: Full name contains atlas' }).click();
		expect(await textsOf(page)).toEqual(['Perihelion distance < 1 AU', 'Eccentricity < 1']);
		await expect(chipOf(page, 'Perihelion distance < 1 AU')).toBeFocused();
		await expect(namesOf(page)).toHaveText(names(c => c.q < 1 && c.e < 1));
		await page.keyboard.press('Delete');
		expect(await textsOf(page)).toEqual(['Eccentricity < 1']);
		await expect(chipOf(page, 'Eccentricity < 1')).toBeFocused();
		await page.keyboard.press('Delete');
		await expect(chipsOf(page)).toHaveCount(0);
		await expect(addButton(page)).toBeFocused();
		await expect(titleOf(page)).toHaveText('Database (34 comets)');
	});

	test('there are ten at most, several on one property; + Filter hides at the tenth, and is back with a place', async ({ page }) => {
		for (let n = 1; n <= 9; n++) await addFilter(page, 'Eccentricity', `1.0${n}`);
		await addButton(page).click();
		await expect(chipsOf(page)).toHaveCount(10);
		await expect(addButton(page)).toBeHidden();
		// without a value the tenth goes, and the focus to the button that is back
		await page.keyboard.press('Escape');
		await expect(chipsOf(page)).toHaveCount(9);
		await expect(addButton(page)).toBeFocused();
		await addFilter(page, 'Eccentricity', '0.9');
		await expect(addButton(page)).toBeHidden();
		await expect(chipOf(page, 'Eccentricity < 0.9')).toBeFocused();
		await expect(namesOf(page)).toHaveText(names(c => c.e < 0.9));
		await chipsOf(page).nth(3).getByRole('button', { name: /^Remove filter/ }).click();
		await expect(chipsOf(page)).toHaveCount(9);
		await expect(addButton(page)).toBeVisible();
		await expect(chipOf(page, 'Eccentricity < 1.05')).toBeFocused();
	});

	test('the editor is wholly in the window, under its chip, also as the chip moves or the window gets smaller', async ({ page }) => {
		for (const value of ['1.1', '1.2', '1.3']) await addFilter(page, 'Perihelion distance from Earth', value);
		await addButton(page).click();
		const gap = async () => {
			const [chip, editor] = [await chipsOf(page).last().boundingBox(), await editorOf(page).boundingBox()];
			const { innerWidth, innerHeight } = await page.evaluate(() => ({ innerWidth, innerHeight }));
			if (!chip || !editor) throw new Error('not shown');
			expect(editor.x).toBeGreaterThanOrEqual(0);
			expect(editor.x + editor.width).toBeLessThanOrEqual(innerWidth);
			expect(editor.y + editor.height).toBeLessThanOrEqual(innerHeight);
			return Math.round(editor.y - chip.y - chip.height);
		};
		expect(await gap()).toBe(0);
		await propertyOf(page).selectOption('Full name');
		await valueOf(page).fill('a name so long that its chip has no room beside the others');
		expect(await gap()).toBe(0);
		await page.setViewportSize({ width: 400, height: 700 });
		await expect.poll(gap).toBe(0);
		await expect(editorOf(page)).toBeVisible();
		expect(await page.locator('#view').evaluate(view => view.scrollWidth - view.clientWidth)).toBe(0);
	});

	test('Reset and an import take every filter with them', async ({ page }) => {
		for (const clear of [
			() => viewOf(page).getByRole('button', { name: 'Reset', exact: true }).click(),
			async () => {
				await page.locator('.shell-nav a[href="#/update"]').click();
				await importSample(page);
			}
		]) {
			await addFilter(page, 'Full name', 'halley');
			await addFilter(page, 'Current magnitude', '30');
			await expect(namesOf(page)).toHaveCount(1);
			await clear();
			await expect(namesOf(page)).toHaveCount(34);
			await expect(chipsOf(page)).toHaveCount(0);
		}
		// pressed while the editor is open
		await addFilter(page, 'Full name', 'halley');
		await addButton(page).click();
		await viewOf(page).getByRole('button', { name: 'Reset', exact: true }).click();
		await expect(editorOf(page)).toBeHidden();
		await expect(chipsOf(page)).toHaveCount(0);
		await expect(namesOf(page)).toHaveCount(34);
	});

	test('Update opened over the editor closes it, its date editor too, and its import the filters', async ({ page }) => {
		await addButton(page).click();
		await propertyOf(page).selectOption('Perihelion date');
		await dateOf(page).click();
		await expect(dateEditorOf(page)).toBeVisible();
		// as Forward opens it
		await page.goto('./#/update');
		await expect(page.getByRole('dialog', { name: 'Update' })).toBeVisible();
		await expect(dateEditorOf(page)).toHaveCount(0);
		await expect(chipsOf(page)).toHaveCount(1);
		await importSample(page);
		await expect(editorOf(page)).toBeHidden();
		await expect(chipsOf(page)).toHaveCount(0);
		await expect(namesOf(page)).toHaveCount(34);
	});

	test('another view closes the editor, and its date editor, whose date is not applied; the filters stay', async ({ page }) => {
		await addFilter(page, 'Full name', 'halley');
		await addButton(page).click();
		await propertyOf(page).selectOption('Perihelion date');
		await dateOf(page).click();
		await dateEditorOf(page).getByRole('textbox', { name: 'Year' }).fill('2199');
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await expect(dateEditorOf(page)).toHaveCount(0);
		await page.goto('./#/database');
		await expect(namesOf(page)).toHaveText(['1P/Halley']);
		await expect(editorOf(page)).toBeHidden();
		expect(await textsOf(page)).toEqual(['Full name contains halley', 'Perihelion date > 01.09.2026.']);
		// and one without a value goes
		await addButton(page).click();
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await page.goto('./#/database');
		await expect(editorOf(page)).toBeHidden();
		await expect(chipsOf(page)).toHaveCount(2);
	});

	test('a filter keeps the chosen comet, marked while it is in the table, and in the details also where it is not', async ({ page }) => {
		const selected = selectedOf(page);
		const name = viewOf(page).getByRole('heading', { level: 2 });
		await nameOf(page, 'C/2023 A3 (Tsuchinshan-ATLAS)').click();
		await addButton(page).click();
		await propertyOf(page).selectOption('Full name');
		await valueOf(page).pressSequentially('atlas');
		const atlas = names(c => c.full.toLowerCase().includes('atlas'));
		await expect(namesOf(page)).toHaveText(atlas);
		expect(atlas.indexOf('C/2023 A3 (Tsuchinshan-ATLAS)')).toBeGreaterThan(0);
		await expect(selected).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
		await valueOf(page).fill('machholz');
		await expect(namesOf(page)).toHaveText(['96P-B/Machholz', '141P-A/Machholz']);
		await expect(selected).toHaveCount(0);
		await expect(name).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
		await valueOf(page).fill('');
		await expect(namesOf(page)).toHaveCount(34);
		await expect(selected).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
		await expect(selected).toBeInViewport();
	});
});

test('the filters wait for the stored database, whose load replaces them', async ({ page }) => {
	await seed(page, { database: SAMPLE });
	await holdDatabase(page);
	await page.reload();
	await expect(titleOf(page)).toHaveText('Database');
	await expect(addButton(page)).toBeDisabled();
	await landDatabase(page);
	await expect(namesOf(page)).toHaveCount(34);
	await expect(addButton(page)).toBeEnabled();
});

test('an empty database has nothing to filter', async ({ page }) => {
	await page.goto('./');
	await expect(titleOf(page)).toHaveText('Database (0 comets)');
	await expect(addButton(page)).toBeDisabled();
});

test.describe('filters.json through the chips', () => {
	test.beforeEach(async ({ page }) => {
		await page.clock.setFixedTime(VECTOR_NOW);
		await seed(page, { database: vector(FILTERS.input) });
		await expect(namesOf(page)).toHaveCount(963);
	});

	// every editor and every compare, and filters together
	const CASES = [1, 2, 3, 4, 8, 9, 11, 16, 19, 26];
	for (const index of CASES) {
		const { title, filters, result } = FILTERS.cases[index];
		test(title, async ({ page }) => {
			const texts = [];
			for (const filter of filters) {
				const compare = COMPARES_BY_TYPE[property(filter.property).type][filter.compare].key;
				await addButton(page).click();
				await propertyOf(page).selectOption(filter.property);
				await compareOf(page).selectOption(compare);
				if (filter.property === 'Tn') await pickJd(page, filter.text);
				else await typeInto(valueOf(page), filter.text);
				await page.keyboard.press('Escape');
				await expect(editorOf(page)).toBeHidden();
				texts.push(filterText(createFilter(filter.property, { compare, text: filter.text })));
			}
			expect(await textsOf(page)).toEqual(texts);
			await expect(namesOf(page)).toHaveText(result);
		});
	}
});
