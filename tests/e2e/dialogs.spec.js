// What every modal dialog does by the pointer: a press outside closes the one on top as Esc does, and
// nothing under it takes the press; its title moves it, inside the window, and all but a question are left
// where they are for the next time. The press on the Database view's question, the Update dialog, the import
// result browser and the date editor; the title on these, the Filter dialog and Find.
import { readFileSync } from 'node:fs';
import { selectedOf, tableOf, viewOf as databaseOf } from './database-page.js';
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
/** the Filter dialog, whose title is a count too @param {Page} page */
const filterOf = page => page.getByRole('dialog', { name: /^Database/ });
/** @param {Page} page */
const findOf = page => page.getByRole('dialog', { name: 'Find comet' });
/** @param {Page} page */
const editorOf = page => page.getByRole('dialog', { name: 'Universal Time (UTC)' });
/** @param {Page} page */
const questionOf = page => page.getByRole('alertdialog');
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

/** points by the window's left corners, the top and the bottom one, which no dialog covers @param {Page} page @returns {[Point, Point]} */
function cornersOf(page) {
	const height = page.viewportSize()?.height ?? 0;
	return [{ x: 4, y: 4 }, { x: 4, y: height - 4 }];
}

/**
 * a dialog, with what gets the page to where it is opened from, and what opens it there
 * @typedef {object} Opener
 * @property {string} name
 * @property {(page: Page) => Locator} dialogOf
 * @property {(page: Page) => Promise<unknown>} ready
 * @property {(page: Page) => Promise<unknown>} press
 */

/** @type {Opener} */
const UPDATE = {
	name: 'the Update dialog',
	dialogOf: updateOf,
	ready: page => page.goto('./#/database'),
	press: page => linkTo(page, 'update').click()
};

/** over the Update dialog, over the Database view @type {Opener} */
const BROWSER = {
	name: 'the import result browser',
	dialogOf: browserOf,
	async ready(page) {
		await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: NEW }));
		await seed(page, { database: SAMPLE });
		await linkTo(page, 'update').click();
		await updateOf(page).getByRole('button', { name: 'Download' }).click();
	},
	press: page => updateOf(page).getByRole('button', { name: 'View' }).click()
};

/** Start's, over the Ephemeris view's form @type {Opener} */
const EDITOR = {
	name: 'the date editor',
	dialogOf: editorOf,
	ready: page => page.goto('./#/ephemeris'),
	press: page => page.getByRole('group', { name: 'Start', exact: true }).getByRole('button').first().click()
};

/** the comet picker's, over the Ephemeris view's form @type {Opener} */
const FILTER = {
	name: 'the Filter dialog',
	dialogOf: filterOf,
	ready: page => page.goto('./#/ephemeris'),
	press: page => page.locator('[data-view="ephemeris"]').getByRole('button', { name: 'Filter' }).click()
};

/** @type {Opener} */
const FIND = {
	name: 'Find',
	dialogOf: findOf,
	async ready(page) {
		await seed(page, { database: SAMPLE });
		await page.goto('./#/orbit');
	},
	press: page => page.locator('[data-view="orbit"]').getByRole('button', { name: 'Find comet' }).click()
};

/** the one on Delete, over the Database view @type {Opener} */
const QUESTION = {
	name: 'a question',
	dialogOf: questionOf,
	ready: page => seed(page, { database: SAMPLE }),
	press: page => page.locator('[data-view="database"]').getByRole('button', { name: 'Delete' }).click()
};

/** opens a dialog from where the page is @param {Page} page @param {Opener} opener */
async function reopen(page, { dialogOf, press }) {
	await press(page);
	await expect(dialogOf(page)).toBeVisible();
	return dialogOf(page);
}

/** opens a dialog from anywhere @param {Page} page @param {Opener} opener */
async function open(page, opener) {
	await opener.ready(page);
	return reopen(page, opener);
}

test('a press outside a question answers it No, and the comet under it is not chosen', async ({ page, hasTouch }) => {
	await seed(page, { database: SAMPLE });
	const view = databaseOf(page);
	await tableOf(page).getByRole('row').nth(1).click();
	const chosen = String(await selectedOf(page).textContent());
	const remove = view.getByRole('button', { name: 'Delete' });
	await remove.click();
	const question = page.getByRole('alertdialog', { name: /^Do you really want to delete/ });
	const other = tableOf(page).getByRole('row').nth(2);
	await expect(other).toHaveAttribute('aria-selected', 'false');
	await pressOutside(question, await middleOf(other), hasTouch);
	await expect(question).toHaveCount(0);
	await expect(selectedOf(page)).toHaveText(chosen);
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
	await open(page, BROWSER);
	await browserOf(page).locator('.live-ephemeris .date-picker__button').click();
	await expect(editorOf(page)).toBeVisible();
	// apart, since two quick presses in one place are a double click
	const [top, bottom] = cornersOf(page);
	await pressOutside(editorOf(page), top, hasTouch);
	await expect(editorOf(page)).toHaveCount(0);
	await expect(browserOf(page)).toBeVisible();
	await pressOutside(browserOf(page), bottom, hasTouch);
	await expect(browserOf(page)).toHaveCount(0);
	await expect(updateOf(page).getByRole('button', { name: 'View' })).toBeFocused();
	await pressOutside(updateOf(page), top, hasTouch);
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
	await open(page, EDITOR);
	const [top, bottom] = cornersOf(page);
	const menu = editorOf(page).getByRole('menu');
	await editorOf(page).locator('.menu__button').click();
	await expect(menu).toBeVisible();
	await pressOutside(editorOf(page), top, hasTouch);
	await expect(menu).toBeHidden();
	await expect(editorOf(page)).toBeVisible();
	await pressOutside(editorOf(page), bottom, hasTouch);
	await expect(editorOf(page)).toHaveCount(0);
});

test('a double click that closes the dialog on top leaves the one under it open, with what it has loaded', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await open(page, BROWSER);
	const update = updateOf(page);
	const counts = String(await update.locator('.update-view__counts').textContent());
	const close = browserOf(page).getByRole('button', { name: 'Close' });
	const point = await middleOf(close);
	expect(await covers(update, point)).toBe(false);
	await close.dblclick();
	await expect(browserOf(page)).toHaveCount(0);
	await update.getByRole('button', { name: 'View' }).click();
	await expect(browserOf(page)).toBeVisible();
	// and one outside it
	expect(await covers(browserOf(page), { x: 4, y: 4 })).toBe(false);
	await page.mouse.dblclick(4, 4);
	await expect(browserOf(page)).toHaveCount(0);
	await expect(update.locator('.update-view__counts')).toHaveText(counts);
	await expect(update).toBeVisible();
	await expect(page).toHaveURL(/#\/update$/);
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

/** the dialogs that open where they were left */
const REMEMBERED = [UPDATE, BROWSER, EDITOR, FILTER, FIND];

/** a dialog's title, which moves it; a question's is its text @param {Locator} dialog */
const titleOf = dialog => dialog.locator('.modal-title');

/**
 * drags a dialog by its title with the mouse, some CSS pixels to the right and down, or as many of them as
 * the pointer has in the window
 * @param {Locator} dialog
 * @param {number} dx
 * @param {number} dy
 */
async function drag(dialog, dx, dy) {
	const { mouse } = dialog.page();
	const { width, height } = dialog.page().viewportSize() ?? { width: 0, height: 0 };
	const from = await middleOf(titleOf(dialog));
	const to = { x: Math.max(1, Math.min(from.x + dx, width - 2)), y: Math.max(1, Math.min(from.y + dy, height - 2)) };
	await mouse.move(from.x, from.y);
	await mouse.down();
	await mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2);
	await mouse.move(to.x, to.y);
	await mouse.up();
}

/** further than any window goes, CSS pixels */
const FAR = 3000;

/**
 * expects a dialog at a place, within the rounding of the browser's layout, and as large as it was
 * @param {Locator} dialog
 * @param {{ x: number, y: number, width: number, height: number }} expected
 */
async function expectAt(dialog, expected) {
	const box = await boxOf(dialog);
	for (const side of /** @type {const} */ (['x', 'y', 'width', 'height'])) expect(box[side], side).toBeCloseTo(expected[side], 1);
}

test.describe('in a window with room, the title moves a dialog', () => {
	const ROOM = { width: 1100, height: 800 };
	test.beforeEach(({ page }) => page.setViewportSize(ROOM));

	for (const opener of [...REMEMBERED, QUESTION]) {
		test(`${opener.name}, wholly in the window, with the focus left where it is; a double click there puts it back`, async ({ page }) => {
			const dialog = await open(page, opener);
			const own = await boxOf(dialog);
			const focus = await page.evaluateHandle(() => document.activeElement);
			await drag(dialog, 60, -30);
			await expectAt(dialog, { ...own, x: own.x + 60, y: own.y - 30 });
			await drag(dialog, -10, 20);
			await expectAt(dialog, { ...own, x: own.x + 50, y: own.y - 10 });
			await drag(dialog, FAR, FAR);
			await expectAt(dialog, { ...own, x: ROOM.width - own.width, y: ROOM.height - own.height });
			await drag(dialog, -FAR, -FAR);
			await expectAt(dialog, { ...own, x: 0, y: 0 });
			expect(await focus.evaluate(element => element === document.activeElement)).toBe(true);
			expect(await page.evaluate(() => String(getSelection()))).toBe('');
			await titleOf(dialog).dblclick();
			await expectAt(dialog, own);
			await expect(dialog).toBeVisible();
		});
	}

	test('and a press on it that hardly moves is a click; a click and a drag soon after it move it all the same', async ({ page }) => {
		await page.goto('./#/update');
		const dialog = updateOf(page);
		const own = await boxOf(dialog);
		await drag(dialog, 2, -3);
		await expectAt(dialog, own);
		const { x, y } = await middleOf(titleOf(dialog));
		await page.mouse.click(x, y);
		await page.mouse.down({ clickCount: 2 });
		await page.mouse.move(x + 40, y + 30);
		await page.mouse.up({ clickCount: 2 });
		await expectAt(dialog, { ...own, x: own.x + 40, y: own.y + 30 });
	});

	test('and goes on doing so with the pointer outside the window, where letting go of it doesn\'t close the dialog', async ({ page }) => {
		await page.goto('./#/update');
		const dialog = updateOf(page);
		const own = await boxOf(dialog);
		const { x, y } = await middleOf(titleOf(dialog));
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + FAR, y + 10);
		await expectAt(dialog, { ...own, x: ROOM.width - own.width, y: own.y + 10 });
		await page.mouse.move(x - 40, y - FAR);
		await expectAt(dialog, { ...own, x: own.x - 40, y: 0 });
		await page.mouse.up();
		await page.mouse.move(x, y);
		await expect(dialog).toBeVisible();
		await expectAt(dialog, { ...own, x: own.x - 40, y: 0 });
	});

	test('a menu open in the dialog closes as it is moved', async ({ page }) => {
		await open(page, EDITOR);
		const own = await boxOf(editorOf(page));
		await editorOf(page).locator('.menu__button').click();
		await expect(editorOf(page).getByRole('menu')).toBeVisible();
		const { x, y } = await middleOf(titleOf(editorOf(page)));
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + 40, y + 30);
		await expect(editorOf(page).getByRole('menu')).toBeHidden();
		await page.mouse.up();
		await expectAt(editorOf(page), { ...own, x: own.x + 40, y: own.y + 30 });
	});

	test('a control in the title is itself', async ({ page }) => {
		await page.goto('./#/help');
		await page.locator('[data-view="help"]').waitFor();
		await page.evaluate(async () => {
			const { openModal } = await import(new URL('js/ui/components/modal.js', location.href).href);
			const dialog = document.createElement('dialog');
			dialog.setAttribute('aria-labelledby', 'probe-title');
			dialog.innerHTML = '<h2 id="probe-title" style="width: 400px">Probe <button type="button">Copy</button></h2>';
			openModal(dialog);
		});
		const dialog = page.getByRole('dialog', { name: 'Probe' });
		const own = await boxOf(dialog);
		const { x, y } = await middleOf(dialog.getByRole('button', { name: 'Copy' }));
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + 60, y + 60);
		await page.mouse.up();
		await expectAt(dialog, own);
		await dialog.getByRole('button', { name: 'Copy' }).dblclick();
		await expect(dialog.getByRole('button', { name: 'Copy' })).toBeFocused();
		await drag(dialog, 60, 60);
		await expectAt(dialog, { ...own, x: own.x + 60, y: own.y + 60 });
	});

	test('in a smaller window, and as it grows, a moved dialog stays wholly in the window', async ({ page }) => {
		await seed(page, { settings: { downloadUrl: 'no address' } });
		await page.goto('./#/update');
		const dialog = updateOf(page);
		await drag(dialog, FAR, FAR);
		const moved = await boxOf(dialog);
		/** how far its right and bottom edges are from the window's */
		const gaps = async () => {
			const { x, y, width, height } = await boxOf(dialog);
			const window = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
			return [window.width - x - width, window.height - y - height].map(Math.round);
		};
		await page.setViewportSize({ width: 800, height: 600 });
		await expect.poll(gaps).toEqual([0, 0]);
		await expectAt(dialog, { ...moved, x: 800 - moved.width, y: 600 - moved.height });
		// the message under the download makes it higher
		await dialog.getByRole('button', { name: 'Download' }).click();
		await expect(dialog.getByRole('alert')).toBeVisible();
		await expect.poll(gaps).toEqual([0, 0]);
		expect((await boxOf(dialog)).height).toBeGreaterThan(moved.height);
	});

	test('a window with no room puts it at its own place, where its title doesn\'t move it, until there is room again', async ({ page }) => {
		await page.goto('./#/update');
		const dialog = updateOf(page);
		await drag(dialog, -FAR, -FAR);
		await expect.poll(async () => (await boxOf(dialog)).x).toBe(0);
		await page.setViewportSize({ width: 719, height: 800 });
		await expect.poll(async () => (await boxOf(dialog)).x).toBeGreaterThan(0);
		const own = await boxOf(dialog);
		expect(own.x).toBeCloseTo((719 - own.width) / 2, 0);
		expect(own.y).toBeCloseTo((800 - own.height) / 2, 0);
		await drag(dialog, 20, 20);
		await expectAt(dialog, own);
		await page.setViewportSize({ width: 720, height: 800 });
		await expect.poll(async () => { const { x, y } = await boxOf(dialog); return [x, y]; }).toEqual([0, 0]);
	});

	test('a pen moves it as the mouse does, and a finger doesn\'t', async ({ page }) => {
		await page.goto('./#/update');
		const dialog = updateOf(page);
		const own = await boxOf(dialog);
		const { x, y } = await middleOf(titleOf(dialog));
		const session = await page.context().newCDPSession(page);
		const to = { x: x + 40, y: y + 30 };
		await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
		await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [to] });
		await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expectAt(dialog, own);
		const pen = /** @type {const} */ ({ button: 'left', pointerType: 'pen' });
		await session.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, ...pen, buttons: 1, clickCount: 1 });
		await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...to, ...pen, buttons: 1 });
		await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, ...pen, clickCount: 1 });
		await expectAt(dialog, { ...own, x: own.x + 40, y: own.y + 30 });
	});
});

test.describe('where a dialog was left', () => {
	test.beforeEach(({ page }) => page.setViewportSize({ width: 1100, height: 800 }));

	/** what is stored of it (INTERNALS.md, Storage) @param {Page} page */
	const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('comets.ui') ?? 'null'));

	for (const opener of REMEMBERED) {
		test(`is where ${opener.name} opens again, after a reload too, until a double click on its title`, async ({ page }) => {
			const dialog = await open(page, opener);
			const own = await boxOf(dialog);
			await drag(dialog, 70, -40);
			const moved = { ...own, x: own.x + 70, y: own.y - 40 };
			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await reopen(page, opener);
			await expectAt(dialog, moved);
			await page.reload();
			await open(page, opener);
			await expectAt(dialog, moved);
			const { dialogs } = await stored(page);
			expect(Object.values(dialogs)).toEqual([{ left: expect.closeTo(moved.x / 1100, 3), top: expect.closeTo(moved.y / 800, 3) }]);

			await titleOf(dialog).dblclick();
			await expectAt(dialog, own);
			expect(await stored(page)).toEqual({ dialogs: {} });
			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await reopen(page, opener);
			await expectAt(dialog, own);
			await page.reload();
			await open(page, opener);
			await expectAt(dialog, own);
		});
	}

	test('is one for every date editor, and its own for each other dialog', async ({ page }) => {
		await open(page, BROWSER);
		await browserOf(page).locator('.live-ephemeris .date-picker__button').click();
		const own = await boxOf(editorOf(page));
		await drag(editorOf(page), 100, 100);
		await page.keyboard.press('Escape');
		await expect(editorOf(page)).toHaveCount(0);
		const browser = await boxOf(browserOf(page));
		expect(browser.x + browser.width / 2).toBeCloseTo(1100 / 2, 0);
		await page.keyboard.press('Escape');
		await expect(browserOf(page)).toHaveCount(0);
		await open(page, EDITOR);
		await expectAt(editorOf(page), { ...own, x: own.x + 100, y: own.y + 100 });
	});

	test('is one for the Filter dialog, whatever view opens it', async ({ page }) => {
		const own = await boxOf(await open(page, FILTER));
		for (const [view, dx, dy] of /** @type {const} */ ([['graph', 60, 50], ['orbit', -20, -90], ['ephemeris', 30, 10]])) {
			await drag(filterOf(page), dx, dy);
			own.x += dx;
			own.y += dy;
			await page.keyboard.press('Escape');
			await expect(filterOf(page)).toHaveCount(0);
			await linkTo(page, view).click();
			await page.locator(`[data-view="${view}"]`).getByRole('button', { name: 'Filter' }).click();
			await expect(filterOf(page)).toBeVisible();
			await expectAt(filterOf(page), own);
		}
		expect(Object.keys((await stored(page)).dialogs)).toEqual(['filter']);
	});

	test('is where the pointer has taken it to in the window, not past the edge', async ({ page }) => {
		await page.goto('./#/update');
		await drag(updateOf(page), -FAR, -FAR);
		expect(await stored(page)).toEqual({ dialogs: { update: { left: 0, top: 0 } } });
		// also as the app starts on the dialog
		await page.reload();
		await expect(updateOf(page)).toBeVisible();
		await expect.poll(async () => { const { x, y } = await boxOf(updateOf(page)); return [x, y]; }).toEqual([0, 0]);
	});

	test('is not remembered for a question, which opens in the middle', async ({ page }) => {
		const own = await boxOf(await open(page, QUESTION));
		await drag(questionOf(page), 100, 100);
		await page.keyboard.press('Escape');
		await expect(questionOf(page)).toHaveCount(0);
		expect(await stored(page)).toBeNull();
		await expectAt(await reopen(page, QUESTION), own);
	});

	test('waits, in a window with no room to move a dialog in, for one that has it', async ({ page }) => {
		await page.goto('./#/update');
		await drag(updateOf(page), -FAR, -FAR);
		await page.setViewportSize({ width: 719, height: 800 });
		await page.reload();
		await expect(updateOf(page)).toBeVisible();
		expect((await boxOf(updateOf(page))).x).toBeGreaterThan(0);
		await page.setViewportSize({ width: 1100, height: 800 });
		await expect.poll(async () => (await boxOf(updateOf(page))).x).toBe(0);
	});

	test('is none when what is stored can\'t be read, and is stored anew', async ({ page }) => {
		await page.goto('./#/update');
		const own = await boxOf(updateOf(page));
		await page.evaluate(() => localStorage.setItem('comets.ui', '{"dialogs":{"update":{"left":"far"'));
		await page.reload();
		await expect(updateOf(page)).toBeVisible();
		await expectAt(updateOf(page), own);
		await drag(updateOf(page), -FAR, FAR);
		expect((await stored(page)).dialogs.update.left).toBe(0);
	});
});
