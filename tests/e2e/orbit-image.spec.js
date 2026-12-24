// The Orbit viewer's Save image: the picture that shows, in either format, by its buttons and by
// Ctrl/⌘+S, and the message where there is none.
import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures.js';
import { NOW, open, panelOf, viewOf } from './orbit-page.js';

/**
 * a download: its name and its bytes
 * @param {import('@playwright/test').Page} page
 * @param {() => Promise<void>} save
 */
async function savedBy(page, save) {
	const [download] = await Promise.all([page.waitForEvent('download'), save()]);
	return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

/** @param {import('@playwright/test').Page} page @param {string} name */
const button = (page, name) => panelOf(page, 'Misc.').getByRole('button', { name });

test('it saves the picture that shows, as PNG or JPEG, at the canvas\' pixels', async ({ page }) => {
	await open(page);
	const png = await savedBy(page, () => button(page, 'Save image').click());
	expect(png.name).toBe('Comets_OrbitViewer_2026-10-18_120000.png');
	const pixels = await viewOf(page).getByRole('img', { name: 'Orbit viewer' }).evaluate(canvas => {
		const { width, height } = /** @type {HTMLCanvasElement} */ (canvas);
		return [width, height];
	});
	// of the PNG's header
	expect([png.bytes.toString('latin1', 1, 4), png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual(['PNG', ...pixels]);
	const jpeg = await savedBy(page, () => button(page, 'Save as JPEG').click());
	expect(jpeg.name).toBe('Comets_OrbitViewer_2026-10-18_120000.jpg');
	expect(jpeg.bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
	const byKey = await savedBy(page, () => page.keyboard.press('Control+s'));
	expect(byKey.name).toBe(png.name);
	expect(byKey.bytes.equals(png.bytes)).toBe(true);
});

test('it saves the frame that shows of a simulation, which goes on', async ({ page }) => {
	await open(page);
	await page.clock.pauseAt(NOW);
	const play = panelOf(page, 'Simulation').getByRole('button', { name: 'Play forward' });
	await play.click();
	await page.clock.runFor(100);
	const playing = await savedBy(page, () => button(page, 'Save image').click());
	await expect(play).toHaveAttribute('aria-pressed', 'true');
	await panelOf(page, 'Simulation').getByRole('button', { name: 'Stop' }).click();
	const stopped = await savedBy(page, () => button(page, 'Save image').click());
	expect(stopped.bytes.equals(playing.bytes)).toBe(true);
});

test('a message shows when the picture cannot be drawn', async ({ page }) => {
	await open(page);
	await viewOf(page).getByRole('img', { name: 'Orbit viewer' }).evaluate(canvas => {
		/** @type {any} */ (canvas).getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
	});
	await button(page, 'Save image').click();
	await expect(page.getByRole('alert')).toContainText('The orbit panel could not be captured.');
});
