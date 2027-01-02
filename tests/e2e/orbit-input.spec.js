// The Orbit viewer's canvas under the mouse and the fingers: a click, a double click, a drag, the
// wheel and a pinch; and the viewer's keys. Where a comet is found afterwards tells how the camera has
// moved.
import { SAMPLE } from '../helpers/ephemeris.js';
import { OPENING_CAMERA, turnCamera, zoomCamera } from '../../app/js/core/orbit/camera.js';
import { centerOnComet } from '../../app/js/core/orbit/center.js';
import { expect, takesKey, test } from './fixtures.js';
import { BRIGHTEST, canvasBox, checkbox, comboOf, NOW, open, panelOf, placeOf, titleOf, viewOf } from './orbit-page.js';

/** two comets in sight on a phone too, whatever the tests do with the camera */
const COMET = '2P/Encke';
const OTHER = '73P-BT/Schwassmann-Wachmann';

/** @param {string} full */
const titleWith = full => `Orbit Viewer - ${full} (34 comets)`;

/** a corner of the canvas with no comet near it @param {import('@playwright/test').Page} page */
async function emptyPlace(page) {
	const { x, y, width } = await canvasBox(page);
	return { x: x + width - 20, y: y + 20 };
}

/** the pointer over the canvas, away from the comets @param {import('@playwright/test').Page} page */
async function hover(page) {
	const { x, y } = await emptyPlace(page);
	await page.mouse.move(x, y);
}

/**
 * whether a comet is where a camera has it: a click there selects it
 * @param {import('@playwright/test').Page} page
 * @param {string} full
 * @param {Parameters<typeof placeOf>[2]} view
 */
async function expectAt(page, full, view) {
	const { x, y } = await placeOf(page, full, view);
	await page.mouse.click(x, y);
	await expect(titleOf(page)).toHaveText(titleWith(full));
}

test('a click selects the comet under it, and none where there is none; in single mode it does nothing', async ({ page }) => {
	await open(page);
	await expectAt(page, COMET, {});
	const empty = await emptyPlace(page);
	await page.mouse.click(empty.x, empty.y);
	await expect(titleOf(page)).toHaveText('Orbit Viewer (34 comets)');
	// within 4 px a press that moves is a click
	const { x, y } = await placeOf(page, OTHER);
	await page.mouse.move(x - 2, y);
	await page.mouse.down();
	await page.mouse.move(x + 1, y);
	await page.mouse.up();
	await expect(titleOf(page)).toHaveText(titleWith(OTHER));
	// the right button selects nothing
	await page.mouse.click(empty.x, empty.y, { button: 'right' });
	await expect(titleOf(page)).toHaveText(titleWith(OTHER));

	await panelOf(page, 'Mode').getByRole('radio', { name: 'Single' }).check();
	await page.mouse.click(empty.x, empty.y);
	await expect(titleOf(page)).toHaveText(`Orbit Viewer - ${OTHER}`);
});

test('a double click centres on a comet, then switches its orbit and label', async ({ page }) => {
	await open(page);
	await viewOf(page).getByText('Display', { exact: true }).click();
	const center = panelOf(page, 'Display').getByRole('radio', { name: 'Center Comets' });
	const [orbit, label] = [checkbox(page, 'Comet', 'Orbit'), checkbox(page, 'Comet', 'Label')];
	const empty = await emptyPlace(page);
	await page.mouse.dblclick(empty.x, empty.y);
	await expect(center).not.toBeChecked();

	const { x, y } = await placeOf(page, COMET);
	await page.mouse.dblclick(x, y);
	await expect(titleOf(page)).toHaveText(titleWith(COMET));
	await expect(center).toBeChecked();
	await expect(orbit).toBeChecked();
	await expect(label).toBeChecked();
	const comet = SAMPLE.find(({ full }) => full === COMET);
	if (!comet) throw new Error(COMET);
	await expectAt(page, OTHER, { center: centerOnComet(comet) });

	// in the middle now
	const box = await canvasBox(page);
	const middle = /** @type {const} */ ([box.x + box.width / 2, box.y + box.height / 2]);
	await page.mouse.dblclick(...middle);
	await expect(titleOf(page)).toHaveText(titleWith(COMET));
	await expect(orbit).not.toBeChecked();
	await expect(label).not.toBeChecked();
	await page.mouse.dblclick(...middle);
	await expect(orbit).toBeChecked();
	await label.uncheck();
	await page.mouse.dblclick(...middle);
	await expect(orbit).toBeChecked();
	await expect(label).toBeChecked();
});

test('two clicks apart in time or in place are not a double click', async ({ page }) => {
	await open(page);
	await viewOf(page).getByText('Display', { exact: true }).click();
	const sun = panelOf(page, 'Display').getByRole('radio', { name: 'Center Sun' });
	const { x, y } = await placeOf(page, COMET);
	await page.mouse.click(x, y);
	await page.waitForTimeout(600);
	await page.mouse.click(x, y);
	await page.mouse.click(x + 12, y);
	await expect(titleOf(page)).toHaveText('Orbit Viewer (34 comets)');
	await expect(sun).toBeChecked();
});

for (const button of /** @type {const} */ (['left', 'right'])) {
	test(`a drag with the ${button} button turns the scene, also outside the canvas, and selects nothing`, async ({ page }) => {
		await open(page);
		await page.evaluate(() => {
			Object.assign(window, { menus: [] });
			document.addEventListener('contextmenu', event => /** @type {any} */ (window).menus.push(event.defaultPrevented));
		});
		const box = await canvasBox(page);
		const from = { x: box.x + 60, y: box.y + 60 };
		await page.mouse.move(from.x, from.y);
		await page.mouse.down({ button });
		await page.mouse.move(from.x + 1, from.y - 1);
		// over the canvas' top edge
		await page.mouse.move(from.x + 90, from.y - 70, { steps: 4 });
		await page.mouse.move(from.x + 120, from.y - 50);
		await page.mouse.up({ button });
		await expect(titleOf(page)).toHaveText(titleWith(BRIGHTEST));
		await expectAt(page, COMET, { camera: turnCamera(OPENING_CAMERA, -60, 20) });
		// the button is up
		await page.mouse.move(from.x, from.y);
		await expectAt(page, OTHER, { camera: turnCamera(OPENING_CAMERA, -60, 20) });
		// headless Chromium asks for a menu too
		expect(await page.evaluate(() => /** @type {any} */ (window).menus)).toEqual(button === 'right' ? [true] : []);
	});
}

test('a drag with the right button that ends outside the canvas opens no menu there; a later press does', async ({ page }) => {
	await open(page);
	/** whether a menu asked for at the page's title would open */
	const opens = () => titleOf(page).evaluate(title => title.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
	const title = /** @type {{ x: number, y: number }} */ (await titleOf(page).boundingBox());
	const { x, y } = await emptyPlace(page);
	expect(await opens()).toBe(true);
	// as Windows has it, a menu is asked for as the button is released, where the pointer then is
	await page.evaluate(() => {
		Object.assign(window, { menus: [] });
		document.addEventListener('mouseup', ({ clientX, clientY }) => setTimeout(() => {
			const at = document.elementFromPoint(clientX, clientY);
			const opened = at?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
			/** @type {any} */ (window).menus.push({ at: at?.tagName, opened });
		}));
	});
	await page.mouse.move(x, y);
	await page.mouse.down({ button: 'right' });
	await page.mouse.move(title.x + 5, title.y + 5, { steps: 4 });
	expect(await opens()).toBe(false);
	await page.mouse.up({ button: 'right' });
	await expect.poll(() => page.evaluate(() => /** @type {any} */ (window).menus)).toEqual([{ at: 'H1', opened: false }]);
	await expect.poll(opens).toBe(true);
});

test('the wheel zooms the scene, not the page', async ({ page, isMobile }) => {
	test.skip(isMobile, 'a wheel');
	await page.setViewportSize({ width: 700, height: 500 });
	await open(page);
	const box = await canvasBox(page);
	await page.mouse.move(box.x + box.width / 2, box.y + 30);
	const scroll = () => page.evaluate(() => [...document.querySelectorAll('*')].reduce((sum, { scrollTop }) => sum + scrollTop, 0));
	const before = await scroll();
	for (const delta of [-100, -100, -40, 140, -100]) await page.mouse.wheel(0, delta);
	// two notches in, in all
	const camera = zoomCamera(OPENING_CAMERA, 1.15 ** 2);
	await expectAt(page, COMET, { camera });
	await expectAt(page, OTHER, { camera });
	expect(await scroll()).toBe(before);
});

test('touch: a tap selects, a double tap centres, a finger turns and two zoom', async ({ page, hasTouch }) => {
	test.skip(!hasTouch, 'a touch screen');
	await open(page);
	const session = await page.context().newCDPSession(page);
	/** @typedef {{ x: number, y: number }} Point */
	/** the fingers on the screen, or the one that leaves it; all of them for none @param {'touchStart' | 'touchMove' | 'touchEnd'} type @param {Array<Point & { id?: number }>} points */
	const touch = (type, ...points) => session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ id, ...point })) });
	/** @param {Point} at */
	const tap = async at => {
		await touch('touchStart', at);
		await touch('touchEnd');
	};

	await tap(await placeOf(page, COMET));
	await expect(titleOf(page)).toHaveText(titleWith(COMET));

	// one finger, then a second one which makes it a pinch, then the first alone again
	const { x, y, width, height } = await canvasBox(page);
	const [middle, line] = [x + width / 2, y + height / 2];
	await touch('touchStart', { x: middle, y: line });
	for (const k of [1, 2, 3, 4]) await touch('touchMove', { x: middle + 10 * k, y: line - 5 * k });
	const first = { x: middle + 40, y: line - 20 };
	await touch('touchStart', first, { x: first.x, y: first.y + 100 });
	for (const k of [1, 2, 3]) await touch('touchMove', first, { x: first.x, y: first.y + 100 + 10 * k });
	await touch('touchEnd', { x: first.x, y: first.y + 130, id: 1 });
	for (const k of [1, 2]) await touch('touchMove', { x: first.x + 10 * k, y: first.y });
	await touch('touchEnd');
	// none of it was a tap
	await expect(titleOf(page)).toHaveText(titleWith(COMET));
	const camera = zoomCamera(turnCamera(OPENING_CAMERA, -30, 8), 1.3);
	await tap(await placeOf(page, OTHER, { camera }));
	await expect(titleOf(page)).toHaveText(titleWith(OTHER));

	await viewOf(page).getByText('Display', { exact: true }).click();
	const at = await placeOf(page, COMET, { camera });
	await tap(at);
	await tap(at);
	await expect(panelOf(page, 'Display').getByRole('radio', { name: 'Center Comets' })).toBeChecked();
	await expect(titleOf(page)).toHaveText(titleWith(COMET));
	expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);
});

test('the keys work while the pointer is over the canvas or it has the focus, but not in a text field', async ({ page }) => {
	await open(page);
	await viewOf(page).getByText('Display', { exact: true }).click();
	const display = panelOf(page, 'Display');
	const center = (/** @type {string} */ name) => display.getByRole('radio', { name: `Center ${name}` });
	await comboOf(page).selectOption({ label: COMET });
	// the pointer is off the canvas
	await page.mouse.move(0, 0);
	await comboOf(page).blur();
	await page.keyboard.press('Digit3');
	await expect(center('Sun')).toBeChecked();

	await hover(page);
	await page.keyboard.press('Digit3');
	await expect(center('Earth')).toBeChecked();
	await page.keyboard.press('Shift+Digit3');
	await expect(display.getByRole('checkbox', { name: 'Label Earth' })).not.toBeChecked();
	await page.keyboard.press('o');
	await page.keyboard.press('Digit6');
	await expect(display.getByRole('checkbox', { name: 'Orbit Saturn' })).toBeChecked();
	await expect(center('Earth')).toBeChecked();
	await page.keyboard.press('Enter');
	await expect(panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true })).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('b');
	const date = panelOf(page, 'Date').getByRole('button').first();
	await expect(date).not.toHaveText('18.10.2026. 00:00:00');
	await page.keyboard.press('n');
	await expect(date).toHaveText('18.10.2026. 00:00:00');

	// with a comet just chosen, whose list would take a letter for a name
	await comboOf(page).selectOption({ label: OTHER });
	await comboOf(page).focus();
	await page.keyboard.press('c');
	await expect(center('Comets')).toBeChecked();
	await expect(titleOf(page)).toHaveText(titleWith(OTHER));
	const limit = panelOf(page, 'Filter on date').getByRole('textbox', { name: 'Magnitude ≤' });
	await limit.focus();
	await hover(page);
	await page.keyboard.press('Digit4');
	await expect(limit).toHaveValue('4');
	await expect(center('Comets')).toBeChecked();

	// the focus alone
	await page.mouse.move(0, 0);
	const canvas = viewOf(page).getByRole('application', { name: 'Orbit viewer' });
	await canvas.focus();
	await page.keyboard.press('Digit4');
	await expect(center('Mars')).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(titleOf(page)).toHaveText('Orbit Viewer (34 comets)');
	// which a click gives it
	await limit.focus();
	const { x, y } = await emptyPlace(page);
	await page.mouse.click(x, y);
	await expect(canvas).toBeFocused();
});

test('a key that types / over a digit is the digit\'s here: Shift+7 toggles Uranus\' label, and F finds', async ({ page }) => {
	await open(page);
	await viewOf(page).getByText('Display', { exact: true }).click();
	const label = panelOf(page, 'Display').getByRole('checkbox', { name: 'Label Uranus' });
	const canvas = viewOf(page).getByRole('application', { name: 'Orbit viewer' });
	const find = page.getByRole('dialog', { name: 'Find comet' });
	await canvas.focus();
	await expect(label).toBeChecked();
	expect(await takesKey(canvas, { key: '/', code: 'Digit7', shiftKey: true })).toBe(true);
	await expect(label).not.toBeChecked();
	await expect(find).toHaveCount(0);
	await page.keyboard.press('f');
	await expect(find).toBeVisible();
	await expect(label).not.toBeChecked();
});

test('the keys open Find, Filter, the date editor and JPL\'s page, and hide the toolbox; what is open has the keys', async ({ page }) => {
	await open(page);
	await comboOf(page).selectOption({ label: COMET });
	const canvas = viewOf(page).getByRole('application', { name: 'Orbit viewer' });
	await canvas.focus();
	await hover(page);
	const toolbox = viewOf(page).getByRole('group', { name: 'Toolbox' });
	await page.keyboard.press('t');
	await expect(toolbox).toBeHidden();
	await expect(viewOf(page).getByRole('button', { name: 'Toolbox' })).toHaveAttribute('aria-expanded', 'false');

	for (const [key, name] of /** @type {const} */ ([['f', 'Find comet'], ['/', 'Find comet'], ['Shift+F', /^Database/], ['d', 'Universal Time (UTC)']])) {
		await page.keyboard.press(key);
		const dialog = page.getByRole('dialog', { name });
		await expect(dialog, key).toBeVisible();
		// not the viewer's: neither these nor the Esc that closes the dialog
		await page.keyboard.press('t');
		await page.keyboard.press('Escape');
		await expect(dialog, key).toHaveCount(0);
		await expect(canvas, key).toBeFocused();
		await expect(toolbox, key).toBeHidden();
		// the t in Find's field has found one
		await expect(titleOf(page), key).toHaveText(titleWith(OTHER));
	}
	await page.keyboard.press('t');
	await expect(toolbox).toBeVisible();

	const menu = page.getByRole('menu', { name: 'Sort by' });
	await panelOf(page, 'Comet').getByRole('button', { name: 'Sort by' }).click();
	await expect(menu).toBeVisible();
	await hover(page);
	await page.keyboard.press('t');
	await expect(toolbox).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(titleOf(page)).toHaveText(titleWith(OTHER));

	await page.context().route('https://ssd.jpl.nasa.gov/**', route => route.fulfill({ contentType: 'text/html', body: 'JPL' }));
	const opened = page.context().waitForEvent('page');
	await page.keyboard.press('i');
	const jpl = await opened;
	await expect.poll(() => jpl.url()).toBe('https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=73P');

	// another view has none of them
	await page.goto('./#/help');
	await page.keyboard.press('f');
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

/**
 * from now on the page's time goes only as the test has it, its animation frames too
 * @param {import('@playwright/test').Page} page
 */
const holdTime = page => page.clock.pauseAt(NOW);

test('the arrows, Q and + move the camera together while they are held, by the time they are', async ({ page }) => {
	await open(page);
	await holdTime(page);
	await hover(page);
	await page.keyboard.down('ArrowLeft');
	await page.clock.runFor(400);
	await page.keyboard.down('q');
	// Shift is up before +, which then is another sign's key
	await page.keyboard.down('Shift');
	await page.keyboard.down('Equal');
	await page.keyboard.up('Shift');
	await page.clock.runFor(200);
	for (const key of ['ArrowLeft', 'Equal', 'q']) await page.keyboard.up(key);
	await page.keyboard.down('ArrowDown');
	await page.clock.runFor(200);
	await page.keyboard.up('ArrowDown');
	await page.clock.runFor(1000);
	const camera = zoomCamera(turnCamera(OPENING_CAMERA, 36, -12), 2.5 ** 0.2);
	await expectAt(page, COMET, { camera });
	await expectAt(page, OTHER, { camera });
});

test('a held key moves the camera no more once the pointer or the focus goes, ⌘ is pressed, the page is hidden, or a dialog or another view opens', async ({ page }) => {
	await open(page);
	await holdTime(page);
	const canvas = viewOf(page).getByRole('application', { name: 'Orbit viewer' });
	/** @type {Record<string, () => Promise<unknown>>} */
	const ends = {
		'the pointer leaves the canvas, which has the focus': () => page.mouse.move(0, 0),
		'the canvas loses the focus': () => canvas.blur(),
		'the window does': () => page.evaluate(() => window.dispatchEvent(new Event('blur'))),
		'the page is hidden': () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))),
		'⌘ is pressed, while which macOS tells of no key released': () => page.keyboard.press('Meta'),
		'another view takes its place': async () => {
			await page.goto('./#/help');
			await expect(canvas).toBeHidden();
		},
		'a dialog opens': () => page.keyboard.press('d'),
		'a dialog opens with the pointer alone over the canvas': async () => {
			await canvas.blur();
			await page.keyboard.up('ArrowLeft');
			await page.keyboard.down('ArrowLeft');
			await page.keyboard.press('d');
		}
	};
	for (const [what, end] of Object.entries(ends)) {
		await test.step(what, async () => {
			await canvas.focus();
			await hover(page);
			await page.keyboard.down('ArrowLeft');
			await end();
			await page.clock.runFor(200);
			// the keyboard repeats it
			await page.keyboard.down('ArrowLeft');
			await page.clock.runFor(200);
			await page.keyboard.up('ArrowLeft');
			if (await page.getByRole('dialog').count() > 0) await page.keyboard.press('Escape');
			if (!await canvas.isVisible()) await page.goto('./#/orbit');
			await expect(canvas).toBeVisible();
			await expectAt(page, COMET, {});
			await expectAt(page, OTHER, {});
		});
	}
	await page.keyboard.down('ArrowLeft');
	await page.clock.runFor(500);
	await page.keyboard.up('ArrowLeft');
	await expectAt(page, COMET, { camera: turnCamera(OPENING_CAMERA, 30, 0) });
});
