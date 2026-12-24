// The Orbit viewer's canvas under the mouse and the fingers: a click, a double click, a drag, the
// wheel and a pinch. Where a comet is found afterwards tells how the camera has moved.
import { SAMPLE } from '../helpers/ephemeris.js';
import { OPENING_CAMERA, turnCamera, zoomCamera } from '../../app/js/core/orbit/camera.js';
import { centerOnComet } from '../../app/js/core/orbit/center.js';
import { expect, test } from './fixtures.js';
import { BRIGHTEST, canvasBox, checkbox, open, panelOf, placeOf, titleOf, viewOf } from './orbit-page.js';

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
