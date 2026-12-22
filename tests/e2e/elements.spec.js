// The Elements view over the sample collection at the vectors' clock: each format's title, text and
// saved file against its vector, the text following the selection and the date, Copy, and a
// selection without comets.
import { readFileSync } from 'node:fs';
import { readVector, readVectorText, toLf, VECTOR_NOW } from '../helpers/vectors.js';
import { formatByKey } from '../../app/js/core/formats/registry.js';
import { expect, holdDatabase, landDatabase, seed, test } from './fixtures.js';

/** @type {{ exports: Array<{ type: string, typeName: string, file: string }> }} */
const { exports: EXPORTS } = readVector('export/index.json');
const SAMPLE = readVectorText('import/sample.txt');
const MERGE_NEW = readVectorText('import/merge-new.txt');
const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
const NOW = new Date(VECTOR_NOW);

/** @param {import('@playwright/test').Page} page */
const viewOf = page => page.locator('[data-view="elements"]');
/** @param {import('@playwright/test').Page} page */
const databaseOf = page => page.locator('[data-view="database"]');
/** @param {import('@playwright/test').Locator} view */
const formatOf = view => view.getByRole('combobox', { name: 'Format' });
/** @param {import('@playwright/test').Locator} view */
const textOf = view => view.locator('pre');
/** @param {string} text an MPC text's full names, in its order */
const namesOf = text => text.split('\n').slice(0, -1).map(line => line.slice(102, 158).trimEnd());

/**
 * a view through the navigation, so the app keeps running
 * @param {import('@playwright/test').Page} page
 * @param {string} key
 */
const go = (page, key) => page.locator(`.shell-nav a[href="#/${key}"]`).click();

/**
 * the sample stored, at the vectors' clock, and the Elements view open over it
 * @param {import('@playwright/test').Page} page
 */
async function open(page) {
	await page.clock.setFixedTime(NOW);
	await seed(page, { database: SAMPLE });
	await page.goto('./#/elements');
	const view = viewOf(page);
	await expect(textOf(view)).toContainText('1P/Halley');
	return view;
}

/**
 * a save's download: its name, and its text with LF line endings, checked to have CRLF
 * @param {import('@playwright/test').Page} page
 * @param {() => Promise<unknown>} save
 */
async function saved(page, save) {
	const [download] = await Promise.all([page.waitForEvent('download'), save()]);
	const text = readFileSync(await download.path(), 'utf8');
	expect(text).toMatch(/^(?:[^\r\n]*\r\n)*$/);
	return { name: download.suggestedFilename(), text: toLf(text) };
}

test('the formats are the vectors\' ones, MPC at first', async ({ page }) => {
	const format = formatOf(await open(page));
	await expect(format.getByRole('option')).toHaveText(EXPORTS.map(({ typeName }) => typeName));
	await expect(format).toHaveValue('MPC');
});

// a test each, since headless Chromium drops a page's downloads after ten in quick succession
for (const { type, typeName, file } of EXPORTS) {
	test(`${typeName}: its title, and its text and saved file equal to its vector`, async ({ page }) => {
		const view = await open(page);
		const { software, extension } = formatByKey(type);
		await formatOf(view).selectOption({ label: typeName });
		await expect(view.getByRole('heading', { level: 1 })).toHaveText(`Orbital Elements (${software})`);
		const expected = readVectorText(file);
		expect(await textOf(view).textContent()).toBe(expected);
		const { name, text } = await saved(page, () => view.getByRole('button', { name: 'Save' }).click());
		expect(name).toBe(`${type}_2026-10-18_120000${extension}`);
		expect(text).toBe(expected);
	});
}

test.describe('in a time zone ahead of UTC', () => {
	test.use({ timezoneId: 'Europe/Zagreb' });

	test('the file is named in local time, the text dated in UTC, and written again on another day', async ({ page }) => {
		const view = await open(page);
		await page.clock.setFixedTime(new Date('2026-10-18T22:30:05Z'));
		await go(page, 'help');
		await go(page, 'elements');
		// Ctrl+S saves from the format's <select> too
		await formatOf(view).focus();
		const { name, text } = await saved(page, () => page.keyboard.press('Control+s'));
		expect(name).toBe('MPC_2026-10-19_003005.txt');
		expect(text).toBe(readVectorText('export/00-MPC.txt'));
		await page.clock.setFixedTime(new Date('2026-10-19T00:00:00Z'));
		await go(page, 'help');
		await go(page, 'elements');
		await expect.poll(() => textOf(view).textContent()).toBe(readVectorText('export/00-MPC.txt').replaceAll('20261018', '20261019'));
	});
});

test('the text follows the selection: its filters and sort, a deletion, and an import while the view is shown', async ({ page }) => {
	await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: MERGE_NEW }));
	const view = await open(page);
	const database = databaseOf(page);
	const options = database.getByRole('listbox', { name: 'Comets' }).getByRole('option');
	const written = async () => namesOf(await textOf(view).textContent() ?? '');

	// a filter and another sort: the comets left, in that order
	await go(page, 'database');
	await database.getByRole('button', { name: 'Filters' }).click();
	await database.getByRole('group', { name: 'Filter 3', exact: true }).getByRole('textbox', { name: 'Value' }).pressSequentially('1');
	await database.getByRole('button', { name: 'Sort by' }).click();
	await page.getByRole('menu', { name: 'Sort by' }).getByRole('menuitemradio', { name: 'Perihelion distance', exact: true }).click();
	await expect(database.getByRole('heading', { level: 1 })).toHaveText(/^Database \(\d+\/34 comets\)$/);
	const filtered = await options.allTextContents();
	expect(filtered.length).toBeLessThan(34);
	await go(page, 'elements');
	await expect.poll(written).toEqual(filtered);

	// a deletion
	await go(page, 'database');
	await database.getByRole('button', { name: 'Reset', exact: true }).click();
	const remaining = (await options.allTextContents()).filter(full => full !== '1P/Halley');
	await options.filter({ hasText: /^1P\/Halley$/ }).click();
	await database.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
	await expect(database.getByRole('heading', { level: 1 })).toHaveText('Database (33 comets)');
	await go(page, 'elements');
	await expect.poll(written).toEqual(remaining);

	// an import from the Update dialog over the view: 1P and 21P come in
	await go(page, 'update');
	const dialog = page.getByRole('dialog', { name: 'Update' });
	await dialog.getByRole('button', { name: 'Download' }).click();
	await dialog.getByRole('button', { name: 'Import' }).click();
	await expect(textOf(view)).toContainText('21P/Giacobini-Zinner');
	await expect.poll(written).toHaveLength(35);
});

test('the format stays while the app runs; a new text starts at its top, and the same one keeps its place', async ({ page }) => {
	// narrow enough that every text used here scrolls both ways
	await page.setViewportSize({ width: 800, height: 600 });
	const view = await open(page);
	const text = textOf(view);
	const place = () => text.evaluate(pre => [pre.scrollLeft, pre.scrollTop]);
	await formatOf(view).selectOption({ label: 'Starry Night (Soft07Cmt)' });
	await text.evaluate(pre => pre.scrollTo(20, 100));
	expect(await place()).toEqual([20, 100]);
	await go(page, 'update');
	await expect(page.getByRole('dialog', { name: 'Update' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/#\/elements$/);
	await expect(page.getByRole('dialog', { name: 'Update' })).toBeHidden();
	expect(await place()).toEqual([20, 100]);
	await formatOf(view).selectOption({ label: 'MPC (Soft00Cmt)' });
	expect(await place()).toEqual([0, 0]);
	await formatOf(view).selectOption({ label: 'xephem (Soft03Cmt)' });
	await go(page, 'database');
	await go(page, 'elements');
	await expect(formatOf(view)).toHaveValue('xephem');
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Orbital Elements (xephem)');
});

test('Copy puts the text on the clipboard with its line breaks; a refused clipboard says so', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const view = await open(page);
	await formatOf(view).selectOption({ label: 'MyStars! (Soft05Cmt)' });
	await view.getByRole('button', { name: 'Copy' }).click();
	await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(readVectorText('export/05-MyStars.txt'));
	await expect(page.locator('#notices')).toBeEmpty();
	await page.evaluate(() => {
		navigator.clipboard.writeText = () => Promise.reject(new DOMException('refused', 'NotAllowedError'));
	});
	await view.getByRole('button', { name: 'Copy' }).click();
	await expect(page.locator('#notices')).toContainText('The elements could not be copied.');
});

test('without a comet in the selection there is nothing to save or copy', async ({ page }) => {
	/** @type {string[]} */
	const downloads = [];
	page.on('download', download => downloads.push(download.suggestedFilename()));
	const view = await open(page);
	const database = databaseOf(page);
	const save = view.getByRole('button', { name: 'Save' });
	const copy = view.getByRole('button', { name: 'Copy' });
	await go(page, 'database');
	await database.getByRole('button', { name: 'Filters' }).click();
	await database.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).pressSequentially('no such comet');
	await expect(database.getByRole('heading', { level: 1 })).toHaveText('Database (0/34 comets)');
	await go(page, 'elements');
	await expect(textOf(view)).toBeEmpty();
	await expect(save).toBeDisabled();
	await expect(copy).toBeDisabled();
	// only the header, in a format that has one
	await formatOf(view).selectOption({ label: 'MyStars! (Soft05Cmt)' });
	expect(await textOf(view).textContent()).toBe('RDPC\t0\n');
	await expect(save).toBeDisabled();
	await page.keyboard.press('Control+s');
	// the comets back: only this save downloads
	await go(page, 'database');
	await database.getByRole('button', { name: 'Reset', exact: true }).click();
	await go(page, 'elements');
	await expect(copy).toBeEnabled();
	await saved(page, () => save.click());
	expect(downloads).toEqual(['MyStars_2026-10-18_120000.txt']);
});

test('a view opened before the stored database has loaded shows its elements once it lands', async ({ page }) => {
	await page.clock.setFixedTime(NOW);
	await seed(page, { database: SAMPLE });
	await holdDatabase(page);
	await page.goto('./#/elements');
	await page.reload();
	const view = viewOf(page);
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Orbital Elements (MPC)');
	await expect(textOf(view)).toBeEmpty();
	await expect(view.getByRole('button', { name: 'Save' })).toBeDisabled();
	await landDatabase(page);
	await expect(view.getByRole('button', { name: 'Save' })).toBeEnabled();
	expect(await textOf(view).textContent()).toBe(readVectorText('export/00-MPC.txt'));
});
