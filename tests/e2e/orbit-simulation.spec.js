// The Orbit viewer's simulation: its buttons, step menu and keys, how fast it goes, how it goes on from
// where it was and under the viewer's dialogs, and what stops it. The page's time goes only as the
// tests have it.
import { expect, test } from './fixtures.js';
import { canvasBox, comboOf, NOW, open, panelOf, titleOf, viewOf } from './orbit-page.js';

const DAY = 86_400_000;

/** @param {import('@playwright/test').Page} page @param {string} name */
const button = (page, name) => panelOf(page, 'Simulation').getByRole('button', { name });
/** @param {import('@playwright/test').Page} page */
const stepOf = page => panelOf(page, 'Simulation').getByRole('combobox', { name: 'Step' });
/** @param {import('@playwright/test').Page} page */
const dateOf = page => panelOf(page, 'Date').getByRole('button').first();

/** the viewer open with the time held @param {import('@playwright/test').Page} page */
async function openHeld(page) {
	await open(page);
	await page.clock.pauseAt(NOW);
}

/** days from the date the viewer opens at to the one that shows @param {import('@playwright/test').Page} page */
async function daysShown(page) {
	const [day, month, year, hour, minute, second] = (await dateOf(page).innerText()).split(/\D+/).map(Number);
	return (Date.UTC(year, month - 1, day, hour, minute, second) - Date.UTC(2026, 9, 18)) / DAY;
}

/** @param {import('@playwright/test').Page} page @param {'backward' | 'forward' | null} way */
async function expectPlaying(page, way) {
	for (const name of ['backward', 'forward']) await expect(button(page, `Play ${name}`)).toHaveAttribute('aria-pressed', String(name === way));
}

/** how far the date that shows goes in a time @param {import('@playwright/test').Page} page @param {number} ms */
async function moved(page, ms) {
	const from = await daysShown(page);
	await page.clock.runFor(ms);
	return await daysShown(page) - from;
}

test('it plays forward and back, 20 steps a second, and goes on from its own clock', async ({ page }) => {
	await openHeld(page);
	const picture = () => viewOf(page).getByRole('img', { name: 'Orbit viewer' }).screenshot();
	const opened = await picture();
	await expectPlaying(page, null);
	await button(page, 'Play forward').click();
	await expectPlaying(page, 'forward');
	// less the part of a frame at its end, and the time of the day, which does not show
	const days = await moved(page, 400);
	expect(days).toBeGreaterThanOrEqual(7);
	expect(days).toBeLessThanOrEqual(8);
	expect((await picture()).equals(opened)).toBe(false);

	// steps of a year for a while, then of an hour, which show as whole hours
	await stepOf(page).selectOption('1 Year');
	expect(Math.abs(await moved(page, 300) / 365.25 - 6)).toBeLessThan(0.5);
	await stepOf(page).selectOption('1 Hour');
	const hours = await moved(page, 200) * 24;
	expect(hours).toBeCloseTo(Math.round(hours), 6);
	await expectPlaying(page, 'forward');

	await button(page, 'Stop').click();
	await expectPlaying(page, null);
	expect(await moved(page, 200)).toBe(0);
	const stopped = await picture();
	await button(page, 'Play backward').click();
	await expectPlaying(page, 'backward');
	await button(page, 'Stop').click();
	// the picture is of the clock, not of the date rounded
	expect((await picture()).equals(stopped)).toBe(true);
	await button(page, 'Play backward').click();
	expect(await moved(page, 200)).toBeLessThan(0);
});

test('a single step goes by the calendar, and stops it', async ({ page }) => {
	await openHeld(page);
	await stepOf(page).selectOption('6 Months');
	await button(page, 'Step forward').click();
	await expect(dateOf(page)).toHaveText('18.04.2027. 00:00:00');
	await button(page, 'Step back').click();
	await expect(dateOf(page)).toHaveText('18.10.2026. 00:00:00');
	await stepOf(page).selectOption('1 Day');
	await button(page, 'Play forward').click();
	await page.clock.runFor(200);
	const days = await daysShown(page);
	await button(page, 'Step back').click();
	expect(await daysShown(page)).toBe(days - 1);
	await expectPlaying(page, null);
});

test('a date chosen stops it, and so does the end of the date range', async ({ page }) => {
	await openHeld(page);
	await button(page, 'Play forward').click();
	await page.clock.runFor(200);
	const preset = async (/** @type {string} */ name) => {
		await panelOf(page, 'Date').getByRole('button', { name: 'Date presets' }).click();
		await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name }).click();
	};
	await preset('Today');
	await expectPlaying(page, null);
	expect(await moved(page, 200)).toBe(0);

	// 146 BC, before the range, so that the date is at its start
	await comboOf(page).selectOption({ label: 'C/-146 P1' });
	await preset('Perihelion Date');
	await button(page, 'Step forward').click();
	await expect(dateOf(page)).toHaveText('02.01.1700. 00:00:00');
	await stepOf(page).selectOption('10 Years');
	await button(page, 'Play backward').click();
	await page.clock.runFor(100);
	await expect(dateOf(page)).toHaveText('01.01.1700. 00:00:00');
	await expectPlaying(page, null);
});

test('its keys start and stop it, turn it, and make it faster and slower', async ({ page }) => {
	await openHeld(page);
	const { x, y, width } = await canvasBox(page);
	await page.mouse.move(x + width - 20, y + 20);
	const scrolled = await page.evaluate(() => scrollY);
	for (const key of ['Space', 'p']) {
		await page.keyboard.press(key);
		await expectPlaying(page, 'forward');
		await page.keyboard.press(key);
		await expectPlaying(page, null);
	}
	// which would scroll the page
	expect(await page.evaluate(() => scrollY)).toBe(scrolled);
	await page.keyboard.press('j');
	await expectPlaying(page, null);
	await page.keyboard.press('l');
	await expectPlaying(page, 'backward');
	await expect(stepOf(page)).toHaveValue('1 Day');
	await page.keyboard.press('l');
	await expect(stepOf(page)).toHaveValue('3 Days');
	for (const step of ['1 Day', '12 Hours', '6 Hours', '1 Hour']) {
		await page.keyboard.press('k');
		await expect(stepOf(page)).toHaveValue(step);
		await expectPlaying(page, 'backward');
	}
	await page.keyboard.press('k');
	await expectPlaying(page, null);
	await page.keyboard.press('k');
	await expectPlaying(page, 'backward');
	await page.keyboard.press('j');
	await expectPlaying(page, 'forward');
	// the camera turns while it plays
	const before = await daysShown(page);
	await page.keyboard.down('ArrowLeft');
	await page.clock.runFor(200);
	await page.keyboard.up('ArrowLeft');
	expect(await daysShown(page)).toBeGreaterThan(before);
});

test('it goes on under Find and the date editor, which closes with its date dropped as another view shows', async ({ page }) => {
	await openHeld(page);
	await button(page, 'Play forward').click();
	await viewOf(page).getByRole('button', { name: 'Find comet' }).click();
	const find = page.getByRole('dialog', { name: 'Find comet' });
	await expect(find).toBeVisible();
	expect(await moved(page, 200)).toBeGreaterThan(0);
	await page.keyboard.press('Escape');
	await expect(find).toHaveCount(0);

	await dateOf(page).click();
	const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
	await expect(editor).toBeVisible();
	expect(await moved(page, 200)).toBeGreaterThan(0);
	await expectPlaying(page, 'forward');
	const date = await dateOf(page).innerText();
	await page.goto('./#/help');
	await expect(titleOf(page)).toBeHidden();
	await expect(editor).toHaveCount(0);
	await page.goto('./#/orbit');
	await expect(dateOf(page)).toHaveText(date);
});

test('it waits while Filter is open, and stops as the page is hidden or another view shows', async ({ page }) => {
	await openHeld(page);
	const filter = panelOf(page, 'Comet').getByRole('button', { name: 'Filter' });
	const dialog = page.getByRole('dialog', { name: /^Database/ });
	await filter.click();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expectPlaying(page, null);

	await button(page, 'Play forward').click();
	await filter.click();
	await expect(dialog).toBeVisible();
	expect(await moved(page, 500)).toBe(0);
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expectPlaying(page, 'forward');
	expect(await moved(page, 500)).toBeGreaterThan(8);

	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expectPlaying(page, null);

	// also under Filter, which closes with the view
	for (const open of [false, true]) {
		await button(page, 'Play forward').click();
		if (open) await filter.click();
		await page.goto('./#/help');
		await expect(titleOf(page)).toBeHidden();
		await page.clock.runFor(500);
		await page.goto('./#/orbit');
		await expect(titleOf(page)).toBeVisible();
		await expectPlaying(page, null);
		expect(await moved(page, 200)).toBe(0);
	}
});
