// What every modal dialog does by the pointer: a press outside closes the one on top as Esc does, and
// nothing under it takes the press. On the Database view's question, the Update dialog, the import
// result browser and the date editor.
import { readFileSync } from 'node:fs';
import { expect, seed, test } from './fixtures.js';

const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const SAMPLE = vector('import/sample.txt');
const NEW = vector('import/merge-new.txt');

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */
/** @typedef {{ x: number, y: number }} Point CSS pixels in the window */

/** @param {Page} page */
const updateOf = page => page.getByRole('dialog', { name: 'Update' });
/** @param {Page} page */
const browserOf = page => page.getByRole('dialog', { name: /^Database/ });
/** @param {Page} page */
const editorOf = page => page.getByRole('dialog', { name: 'Universal Time (UTC)' });
/** @param {Page} page @param {string} route */
const linkTo = (page, route) => page.locator(`.shell-nav a[href="#/${route}"]`);

/** @param {Locator} locator */
async function boxOf(locator) {
	const box = await locator.boundingBox();
	if (!box) throw new Error(`${locator} is not shown`);
	return box;
}

/** the middle of an element's part in the window @param {Locator} locator @returns {Promise<Point>} */
async function middleOf(locator) {
	const { x, y, width, height } = await boxOf(locator);
	return { x: x + width / 2, y: y + height / 2 };
}

/** whether a dialog's box has a point in it @param {Locator} dialog @param {Point} point */
async function covers(dialog, { x, y }) {
	const box = await boxOf(dialog);
	return x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
}

/**
 * presses a point outside a dialog, with a finger where the device has a touch screen
 * @param {Locator} dialog
 * @param {Point} point
 * @param {boolean} hasTouch
 */
async function pressOutside(dialog, point, hasTouch) {
	expect(await covers(dialog, point)).toBe(false);
	if (hasTouch) await dialog.page().touchscreen.tap(point.x, point.y);
	else await dialog.page().mouse.click(point.x, point.y);
}

/** the import result browser over the Update dialog, over the Database view @param {Page} page */
async function openBrowser(page) {
	await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: NEW }));
	await seed(page, { database: SAMPLE });
	await linkTo(page, 'update').click();
	await updateOf(page).getByRole('button', { name: 'Download' }).click();
	await updateOf(page).getByRole('button', { name: 'View' }).click();
	await expect(browserOf(page)).toBeVisible();
}

/** Start's editor over the Ephemeris view's form @param {Page} page */
async function openEditor(page) {
	await page.goto('./#/ephemeris');
	await page.getByRole('group', { name: 'Start', exact: true }).getByRole('button').first().click();
	await expect(editorOf(page)).toBeVisible();
}

test('a press outside a question answers it No, and the comet under it is not chosen', async ({ page, hasTouch }) => {
	await seed(page, { database: SAMPLE });
	const view = page.locator('[data-view="database"]');
	const list = view.getByRole('listbox');
	const chosen = String(await list.getByRole('option', { selected: true }).textContent());
	const remove = view.getByRole('button', { name: 'Delete' });
	await remove.click();
	const question = page.getByRole('alertdialog', { name: /^Do you really want to delete/ });
	const other = list.getByRole('option').nth(1);
	await expect(other).toHaveAttribute('aria-selected', 'false');
	await pressOutside(question, await middleOf(other), hasTouch);
	await expect(question).toHaveCount(0);
	await expect(list.getByRole('option', { selected: true })).toHaveText(chosen);
	await expect(view.getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
	await expect(remove).toBeFocused();
	// the next one is the page's again
	await other.click();
	await expect(other).toHaveAttribute('aria-selected', 'true');
});

test('a press outside the Update dialog goes back to the view under it, not where the link under the press goes', async ({ page, hasTouch }) => {
	await page.goto('./#/graph');
	await expect(page.locator('[data-view="graph"]')).toBeVisible();
	await linkTo(page, 'update').click();
	await expect(updateOf(page)).toBeVisible();
	await linkTo(page, 'database').scrollIntoViewIfNeeded();
	await pressOutside(updateOf(page), await middleOf(linkTo(page, 'database')), hasTouch);
	await expect(updateOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/graph$/);
	await expect(page).toHaveTitle('Graph - Comets');
	// by Back, as Close does, so that Forward opens it again
	await page.goForward();
	await expect(updateOf(page)).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page).toHaveURL(/#\/graph$/);
});

test('a press outside the date editor keeps the date as it was, and the picture under it as it is', async ({ page, hasTouch }) => {
	await seed(page, { database: SAMPLE });
	await page.goto('./#/orbit');
	const view = page.locator('[data-view="orbit"]');
	const title = view.getByRole('heading', { level: 1 });
	await expect(title).toContainText('34 comets');
	const before = String(await title.textContent());
	const canvas = view.getByRole('application');
	const date = view.locator('.date-picker__button');
	const shown = String(await date.textContent());
	await date.click();
	await editorOf(page).getByRole('textbox', { name: 'Year' }).fill('2031');
	await canvas.evaluate(element => element.scrollIntoView());
	const { x, y } = await boxOf(canvas);
	const corner = { x: x + 3, y: y + 3 };
	await pressOutside(editorOf(page), corner, hasTouch);
	await expect(editorOf(page)).toHaveCount(0);
	await expect(date).toHaveText(shown);
	await expect(date).toBeFocused();
	await expect(title).toHaveText(before);
	// the next one is the picture's again: where there is no comet, it clears the selection
	await page.mouse.click(corner.x, corner.y);
	await expect(title).not.toHaveText(before);
});

test('a press outside closes the dialog on top alone: the date editor, the import result browser, then Update', async ({ page, hasTouch }) => {
	await openBrowser(page);
	await browserOf(page).locator('.live-ephemeris .date-picker__button').click();
	await expect(editorOf(page)).toBeVisible();
	const corner = { x: 4, y: 4 };
	await pressOutside(editorOf(page), corner, hasTouch);
	await expect(editorOf(page)).toHaveCount(0);
	await expect(browserOf(page)).toBeVisible();
	await pressOutside(browserOf(page), corner, hasTouch);
	await expect(browserOf(page)).toHaveCount(0);
	await expect(updateOf(page).getByRole('button', { name: 'View' })).toBeFocused();
	await pressOutside(updateOf(page), corner, hasTouch);
	await expect(updateOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
});

test('a press outside a question over the Update dialog answers it No and leaves the dialog open', async ({ page, hasTouch }) => {
	await page.clock.setFixedTime(new Date('2026-10-18T12:00:00Z'));
	await seed(page, { settings: { lastUpdateDate: '2026-10-08T12:00:00.000Z' } });
	await page.goto('./#/update');
	await page.reload();
	const question = page.getByRole('alertdialog', { name: 'Last update was 10 days ago. Update now?' });
	await expect(question).toBeVisible();
	// on the dialog under it, which doesn't take it either
	const close = updateOf(page).getByRole('checkbox', { name: 'Close when finished' });
	await pressOutside(question, await middleOf(close), hasTouch);
	await expect(question).toHaveCount(0);
	await expect(updateOf(page)).toBeVisible();
	await expect(updateOf(page).getByLabel('Choose file')).toBeEnabled();
	await expect(close).toBeChecked();
	await pressOutside(updateOf(page), { x: 4, y: 4 }, hasTouch);
	await expect(updateOf(page)).toBeHidden();
	await expect(page).toHaveURL(/#\/database$/);
});

test('with a menu open in the dialog a press outside closes the menu alone', async ({ page, hasTouch }) => {
	await openEditor(page);
	const menu = editorOf(page).getByRole('menu');
	await editorOf(page).locator('.menu__button').click();
	await expect(menu).toBeVisible();
	await pressOutside(editorOf(page), { x: 4, y: 4 }, hasTouch);
	await expect(menu).toBeHidden();
	await expect(editorOf(page)).toBeVisible();
	await pressOutside(editorOf(page), { x: 4, y: 4 }, hasTouch);
	await expect(editorOf(page)).toHaveCount(0);
});

test('a double click on what opens a dialog leaves it open', async ({ page }) => {
	await seed(page, { database: SAMPLE });
	const remove = page.locator('[data-view="database"]').getByRole('button', { name: 'Delete' });
	const point = await middleOf(remove);
	await remove.dblclick();
	const question = page.getByRole('alertdialog', { name: /^Do you really want to delete/ });
	expect(await covers(question, point)).toBe(false);
	await expect(question).toBeVisible();
	await expect(question.getByRole('button', { name: 'Yes' })).toBeVisible();
	await page.mouse.click(point.x, point.y);
	await expect(question).toHaveCount(0);
});

test('a text selected and let go outside leaves the dialog open, and so does a press that ends in it', async ({ page, isMobile }) => {
	await page.goto('./#/update');
	const dialog = updateOf(page);
	const url = await boxOf(dialog.locator('.update-view__url'));
	const inside = { x: url.x + url.width / 2, y: url.y + 5 };
	const outside = { x: 4, y: 4 };
	expect(await covers(dialog, outside)).toBe(false);
	await page.mouse.move(inside.x, inside.y);
	await page.mouse.down();
	await page.mouse.move(outside.x, outside.y, { steps: 5 });
	await page.mouse.up();
	// a phone selects by a long press, not by a drag
	if (!isMobile) expect(await page.evaluate(() => String(getSelection()))).toContain('https://');
	await expect(dialog).toBeVisible();
	await page.mouse.move(outside.x, outside.y);
	await page.mouse.down();
	await page.mouse.move(inside.x, inside.y, { steps: 5 });
	await page.mouse.up();
	await expect(dialog).toBeVisible();
	// nor one on its own edge, where the click is the dialog's too
	const { x, y } = await boxOf(dialog);
	await page.mouse.click(x + 2, y + 2);
	await expect(dialog).toBeVisible();
	await expect(page).toHaveURL(/#\/update$/);
});
