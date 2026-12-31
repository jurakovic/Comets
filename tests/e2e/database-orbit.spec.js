// The orbit of the comet selected in the Database view: what its picture shows and at which date, how
// the pointer moves it, when it opens anew, and that of its canvas and the Orbit viewer's, both alive,
// only the one shown draws. On the phone it is in its tab. Where the texts over the scene are tells
// which camera it is drawn from.
import { SAMPLE } from '../helpers/ephemeris.js';
import { utcInstant } from '../helpers/vectors.js';
import { bodiesAt } from '../../app/js/core/orbit/bodies.js';
import { zoomCamera } from '../../app/js/core/orbit/camera.js';
import { dragCamera } from '../../app/js/core/orbit/navigation.js';
import { oneCometFrame, openingCamera } from '../../app/js/core/orbit/one-comet.js';
import { instantToJd } from '../../app/js/core/time/julian.js';
import { expect, seed, takesKey, test } from './fixtures.js';
import { frameOver, keepTexts, SAMPLE_TEXT, viewOf as viewerOf } from './orbit-page.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../app/js/core/orbit/camera.js').Camera} Camera */

/** a time for the clock, which goes only as the tests have it */
const NOW = new Date('2026-10-18T12:00:30.500Z');
const MINUTE = utcInstant('2026-10-18T12:00:00Z');
const HALLEY = '1P/Halley';
const ENCKE = '2P/Encke';

/** @param {Page} page */
const viewOf = page => page.locator('[data-view="database"]');
/** @param {Page} page */
const optionsOf = page => viewOf(page).getByRole('listbox', { name: 'Comets' }).getByRole('option');
/** @param {Page} page */
const orbitOf = page => viewOf(page).getByRole('region', { name: 'Orbit', exact: true });
/** @param {Page} page */
const canvasOf = page => orbitOf(page).getByRole('img', { name: 'Orbit' });
/** @param {Page} page @param {string} name */
const tabOf = (page, name) => viewOf(page).getByRole('tab', { name, exact: true });
/** @param {Page} page @param {string} full */
const choose = (page, full) => optionsOf(page).and(page.getByRole('option', { name: full, exact: true })).click();
/** @param {Page} page */
const frames = async page => (await frameOver(viewOf(page))).count;

/** the orbit in sight: in a narrow window its tab @param {Page} page */
async function showOrbit(page) {
	const tab = tabOf(page, 'Orbit');
	if (await tab.isVisible()) await tab.click();
	await canvasOf(page).scrollIntoViewIfNeeded();
}

/** the sample collection at the clock, a comet selected, and its orbit in sight @param {Page} page @param {string} [full] */
async function openOrbit(page, full = HALLEY) {
	await keepTexts(page);
	await page.clock.install({ time: new Date(NOW.getTime() - 60_000) });
	await page.clock.pauseAt(NOW);
	await seed(page, { database: SAMPLE_TEXT });
	await choose(page, full);
	await showOrbit(page);
}

/** the canvas' size, CSS pixels @param {Page} page */
const sizeOf = page => canvasOf(page).evaluate(element => {
	const { width, height } = /** @type {HTMLCanvasElement} */ (element);
	return { width: width / devicePixelRatio, height: height / devicePixelRatio };
});

/**
 * waits for the picture of a comet from a camera: its texts, each at its place
 * @param {Page} page
 * @param {string} full
 * @param {{ date?: number, move?: (camera: Camera) => Camera, at?: { width: number, height: number } }} [options]
 *   the date, how the camera was moved from the one the picture opens with, and at which size of the
 *   canvas, where that is not the present one
 */
async function expectPicture(page, full, { date = MINUTE, move = camera => camera, at } = {}) {
	const comet = SAMPLE.find(comet => comet.full === full);
	if (!comet) throw new Error(`no comet ${full}`);
	const bodies = bodiesAt([comet], instantToJd(date));
	await expect(async () => {
		const size = await sizeOf(page);
		const list = (/** @type {ReadonlyArray<{ text: string, x: number, y: number }>} */ texts) =>
			texts.map(({ text, x, y }) => `${text} ${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`);
		const { texts } = oneCometFrame(bodies, move(openingCamera(bodies, at ?? size)), date, size);
		expect(list((await frameOver(viewOf(page))).texts)).toEqual(list(texts));
	}).toPass({ timeout: 5000 });
}

/** the middle of the canvas in the window @param {Page} page */
async function middle(page) {
	const box = await canvasOf(page).boundingBox();
	if (!box) throw new Error('not shown');
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** a drag of 60 px to the right and 25 down, which turns the picture @param {Page} page */
async function drag(page) {
	const { x, y } = await middle(page);
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + 40, y + 10);
	await page.mouse.move(x + 60, y + 25);
	await page.mouse.up();
}

/** @param {Camera} camera */
const dragged = camera => dragCamera(camera, 60, 25);

test('the picture is the one the viewer opens with, over the selected comet, at the live block\'s minute', async ({ page }) => {
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	const { texts } = await frameOver(viewOf(page));
	expect(texts.at(-1)?.text).toBe('18 Oct 2026 12:00 UT');
	expect(texts.filter(({ text }) => text === HALLEY)).toHaveLength(1);
	// the scene under the texts, which are not painted
	const halley = await canvasOf(page).screenshot();
	await choose(page, ENCKE);
	await expectPicture(page, ENCKE);
	expect((await canvasOf(page).screenshot()).equals(halley)).toBe(false);
});

test('it is drawn again once a minute while the clock ticks, and at once when a date is picked', async ({ page }) => {
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	const before = await frames(page);
	await page.clock.runFor(29_000);
	expect(await frames(page)).toBe(before);
	await page.clock.runFor(1000);
	expect(await frames(page)).toBe(before + 1);
	await expectPicture(page, HALLEY, { date: MINUTE + 60_000 });
	await page.clock.runFor(59_000);
	expect(await frames(page)).toBe(before + 1);

	// the comet is then near the Sun, and in the picture all the same
	if (await tabOf(page, 'Ephemeris').isVisible()) await tabOf(page, 'Ephemeris').click();
	await viewOf(page).locator('.live-ephemeris').getByRole('button', { name: 'Date presets' }).click();
	await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Perihelion Date' }).click();
	await expect(viewOf(page).locator('.live-ephemeris .date-picker__button')).toHaveText('01.08.2061. 12:31:23');
	await showOrbit(page);
	await expectPicture(page, HALLEY, { date: utcInstant('2061-08-01T12:31:00Z') });
	await page.clock.runFor(37_000);
	await expectPicture(page, HALLEY, { date: utcInstant('2061-08-01T12:32:00Z') });
});

test('a drag turns it and the wheel zooms it; a double click goes back to the picture it opened with, a click does nothing', async ({ page }) => {
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	await drag(page);
	await expectPicture(page, HALLEY, { move: dragged });
	// by script: the turn of the test's own wheel depends on the pixels
	await canvasOf(page).dispatchEvent('wheel', { deltaY: -200 });
	await expectPicture(page, HALLEY, { move: camera => zoomCamera(dragged(camera), 1.15 ** 2) });
	// the date moves on without the camera
	await page.clock.runFor(30_000);
	const { x, y } = await middle(page);
	await page.mouse.click(x, y);
	await expectPicture(page, HALLEY, { date: MINUTE + 60_000, move: camera => zoomCamera(dragged(camera), 1.15 ** 2) });
	await page.mouse.dblclick(x, y);
	await expectPicture(page, HALLEY, { date: MINUTE + 60_000 });
});

test('the camera stays while the comet does, over another view too, and opens anew for another comet', async ({ page }) => {
	await openOrbit(page);
	await drag(page);
	await page.locator('.shell-nav a[href="#/settings"]').click();
	await expect(viewOf(page)).toBeHidden();
	await page.locator('.shell-nav a[href="#/database"]').click();
	await expectPicture(page, HALLEY, { move: dragged });
	await choose(page, ENCKE);
	await expectPicture(page, ENCKE);
	await choose(page, HALLEY);
	await expectPicture(page, HALLEY);
});

test('at another width the picture still opens with the comet in it, and once moved keeps its camera', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 900 });
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(viewOf(page).getByRole('tablist')).toBeHidden();
	await expectPicture(page, HALLEY);
	const at = await sizeOf(page);
	await drag(page);
	await expectPicture(page, HALLEY, { move: dragged });
	await page.setViewportSize({ width: 390, height: 800 });
	await expect(viewOf(page).getByRole('tablist')).toBeVisible();
	await expectPicture(page, HALLEY, { move: dragged, at });
});

test('a width crossed in the middle of a drag ends it, and what follows a press ends with it', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 900 });
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	const { x, y } = await middle(page);
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(viewOf(page).getByRole('tablist')).toBeHidden();
	await page.mouse.move(x + 60, y);
	await page.mouse.up();
	await expectPicture(page, HALLEY);
	// while a press lasts no menu opens, wherever it is asked for
	await page.evaluate(() => addEventListener('contextmenu', event => Object.assign(window, { menu: !event.defaultPrevented })));
	await page.clock.runFor(200);
	await viewOf(page).getByRole('heading', { level: 1 }).click({ button: 'right' });
	expect(await page.evaluate(() => /** @type {any} */ (window).menu)).toBe(true);
});

test('it takes neither the focus nor the viewer\'s keys', async ({ page }) => {
	await openOrbit(page);
	const { x, y } = await middle(page);
	await page.mouse.click(x, y);
	expect(await orbitOf(page).evaluate(orbit => orbit.contains(document.activeElement))).toBe(false);
	const before = await frames(page);
	for (const key of ['ArrowLeft', '+', 's', 'c', ' ', 'n', 't', 'f']) expect(await takesKey(canvasOf(page), { key }), key).toBe(false);
	await page.keyboard.down('ArrowLeft');
	await page.clock.runFor(500);
	await page.keyboard.up('ArrowLeft');
	expect(await frames(page)).toBe(before);
	await expectPicture(page, HALLEY);
});

test('of its canvas and the Orbit viewer\'s only the one shown draws, and it shows the present as it comes back', async ({ page }) => {
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	await orbitOf(page).getByRole('link', { name: 'Orbit viewer' }).click();
	await expect(viewerOf(page)).toBeVisible();
	const viewer = async () => (await frameOver(viewerOf(page))).count;
	await expect.poll(viewer).toBeGreaterThan(0);
	const [before, viewerBefore] = [await frames(page), await viewer()];
	await viewerOf(page).getByRole('button', { name: 'Play forward' }).click();
	await page.clock.runFor(1000);
	expect(await viewer()).toBeGreaterThan(viewerBefore + 20);
	await viewerOf(page).getByRole('button', { name: 'Stop' }).click();
	await page.clock.runFor(119_000);
	expect(await frames(page)).toBe(before);

	await page.locator('.shell-nav a[href="#/database"]').click();
	await expectPicture(page, HALLEY, { date: MINUTE + 120_000 });
	const viewerAfter = await viewer();
	await drag(page);
	await page.clock.runFor(60_000);
	await expectPicture(page, HALLEY, { date: MINUTE + 180_000, move: dragged });
	expect(await viewer()).toBe(viewerAfter);
	// and the viewer's picture is still there to go on from
	await page.locator('.shell-nav a[href="#/orbit"]').click();
	await expect.poll(viewer).toBeGreaterThan(viewerAfter);
});

test('hidden in another tab or behind the filters it draws nothing, and without a comet it is not there', async ({ page }) => {
	await page.setViewportSize({ width: 800, height: 900 });
	await openOrbit(page);
	await expectPicture(page, HALLEY);
	await tabOf(page, 'Ephemeris').click();
	const before = await frames(page);
	await page.clock.runFor(60_000);
	await choose(page, ENCKE);
	expect(await frames(page)).toBe(before);
	await tabOf(page, 'Orbit').click();
	await expectPicture(page, ENCKE, { date: MINUTE + 60_000 });

	const shown = await frames(page);
	const filters = viewOf(page).getByRole('button', { name: 'Filters' });
	await filters.click();
	const name = viewOf(page).getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' });
	await name.fill('no such comet');
	await expect(optionsOf(page)).toHaveCount(0);
	expect(await frames(page)).toBe(shown);
	await filters.click();
	await expect(canvasOf(page)).toHaveCount(0);
	await expect(orbitOf(page).getByRole('link')).toHaveCount(0);
	await viewOf(page).getByRole('button', { name: 'Reset', exact: true }).click();
	await expectPicture(page, SAMPLE[0].full, { date: MINUTE + 60_000 });
});

test('without WebGL2 the viewer\'s message shows, clear of the link', async ({ page }) => {
	await page.addInitScript(() => {
		const { getContext } = HTMLCanvasElement.prototype;
		HTMLCanvasElement.prototype.getContext = function (/** @type {any[]} */ ...args) {
			return args[0] === 'webgl2' ? null : /** @type {any} */ (getContext).apply(this, args);
		};
	});
	await seed(page, { database: SAMPLE_TEXT });
	await choose(page, HALLEY);
	const tab = tabOf(page, 'Orbit');
	if (await tab.isVisible()) await tab.click();
	const message = orbitOf(page).getByText('The orbit viewer needs WebGL2, which this browser does not support or has turned off.');
	await expect(message).toBeVisible();
	const link = orbitOf(page).getByRole('link', { name: 'Orbit viewer' });
	const top = await message.evaluate(element => {
		const range = document.createRange();
		range.selectNodeContents(element);
		return range.getBoundingClientRect().top;
	});
	const box = await link.boundingBox();
	expect(top).toBeGreaterThanOrEqual((box?.y ?? 0) + (box?.height ?? Infinity));
	await link.click();
	await expect(viewerOf(page)).toBeVisible();
});
