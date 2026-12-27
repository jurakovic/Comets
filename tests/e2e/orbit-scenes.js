// The Orbit viewer's scenes that the pictures of its canvas show: the orbits' colours with the markers
// and the axes, the planets hidden by the zoom, the grid fading, the comets' looks and labels at two
// dates, and the weak colour. screenshots.spec.js takes the pictures for looking at, and
// orbit-scenes.spec.js compares the canvas with the reference pictures.
import { OPENING_CAMERA } from '../../app/js/core/orbit/camera.js';
import { expect } from './fixtures.js';
import { canvasBox, checkbox, comboOf, open, panelOf, viewOf } from './orbit-page.js';

/** @typedef {import('@playwright/test').Page} Page */

/**
 * @typedef {object} Scene
 * @property {string} name of its pictures' files, before their size
 * @property {string} shows
 * @property {(page: Page) => Promise<void>} arrange sets it in the toolbox, whose Display panel is open
 * @property {{ tilt?: number, zoom?: number }} camera where it is not the one the viewer opens with
 */

/**
 * @param {Page} page
 * @param {string} date `YYYY-MM-DD`, which the scene is at from 00:00 UTC
 */
async function setDate(page, date) {
	await panelOf(page, 'Date').getByRole('button').first().click();
	const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
	await editor.getByRole('textbox', { name: 'JD' }).fill(String(Date.parse(date) / 86_400_000 + 2440587.5));
	await editor.getByRole('button', { name: 'OK' }).click();
	await expect(panelOf(page, 'Date').getByRole('button').first()).toHaveText(`${date.split('-').toReversed().join('.')}. 00:00:00`);
}

/** the comets' names alone, without the planets' @param {Page} page */
async function labelComets(page) {
	await panelOf(page, 'Display').getByRole('group', { name: 'Labels' }).getByRole('button', { name: 'None' }).click();
	await checkbox(page, 'Display', 'Label Comets').check();
}

/** @param {Page} page */
const mark = page => panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true }).click();

/** @type {ReadonlyArray<Scene>} */
export const SCENES = [
	{
		name: 'orbit-ecliptic',
		shows: 'the orbits\' two colours, the markers, and the axes with their labels',
		async arrange(page) {
			await setDate(page, '2023-02-01');
			await comboOf(page).selectOption({ label: '2P/Encke' });
			await mark(page);
			await comboOf(page).selectOption({ label: 'C/2022 E3 (ZTF)' });
			await checkbox(page, 'Misc.', 'Show axes').check();
			await checkbox(page, 'Misc.', 'Show axes labels').check();
			// and the grid, which does not fade, since all of it is in the picture
			await panelOf(page, 'Misc.').getByRole('textbox', { name: 'Extent' }).fill('4');
			await panelOf(page, 'Misc.').getByRole('textbox', { name: 'Extent' }).press('Enter');
		},
		camera: { zoom: 120 }
	},
	{
		name: 'orbit-zoomed-out',
		shows: 'the outer planets alone, zoomed out',
		async arrange(page) {
			for (const planet of ['Saturn', 'Uranus', 'Neptune']) await checkbox(page, 'Display', `Orbit ${planet}`).check();
			for (const name of ['Orbit', 'Label', 'Marker']) await checkbox(page, 'Comet', name).uncheck();
		},
		camera: { tilt: 50, zoom: 9 }
	},
	{
		name: 'orbit-grid-fading',
		shows: 'the grid fading near the ecliptic',
		arrange: page => checkbox(page, 'Misc.', 'Show grid').check(),
		camera: { tilt: 80, zoom: 200 }
	},
	// one of them at magnitude -1.66, and one at 4.49
	...[['1997-04-01', 'C/1995 O1 (Hale-Bopp)'], ['1986-02-09', '1P/Halley']].map(([date, comet]) => ({
		name: `orbit-magnitudes-${date.slice(0, 4)}`,
		shows: `the comets' sizes and colours, with their labels, ${date}`,
		/** @param {Page} page */
		async arrange(page) {
			await setDate(page, date);
			await labelComets(page);
			await comboOf(page).selectOption({ label: comet });
		},
		camera: { zoom: 200 }
	})),
	{
		name: 'orbit-weak-color',
		shows: 'the comets more than 5 AU from the Sun in the weak colour, one of them marked',
		async arrange(page) {
			await labelComets(page);
			await comboOf(page).selectOption({ label: '29P/Schwassmann-Wachmann' });
			await mark(page);
			await panelOf(page, 'Filter on date').getByRole('textbox', { name: 'Distance from Sun ≤' }).fill('5');
		},
		camera: { zoom: 75 }
	}
];

/**
 * a scene in the Orbit viewer, over the sample collection, its canvas as wide as the view
 * @param {Page} page
 * @param {Scene} scene
 * @param {{ width: number, height: number }} viewport the window's size
 * @returns {Promise<import('@playwright/test').Locator>} the canvas
 */
export async function openScene(page, { arrange, camera: { tilt = OPENING_CAMERA.v, zoom = OPENING_CAMERA.zoom } }, viewport) {
	await page.setViewportSize(viewport);
	await open(page);
	await viewOf(page).getByText('Display', { exact: true }).click();
	await arrange(page);
	const canvas = viewOf(page).getByRole('img', { name: 'Orbit viewer' });
	await viewOf(page).getByRole('button', { name: 'Toolbox' }).click();
	// without a move it would be a click, which clears the selection
	if (tilt !== OPENING_CAMERA.v) {
		const { x, y } = await canvasBox(page);
		await page.mouse.move(x + 100, y + 100);
		await page.mouse.down();
		await page.mouse.move(x + 100, y + 100 - (tilt - OPENING_CAMERA.v) / 0.4);
		await page.mouse.up();
	}
	// by script: at twice the pixels, Chromium halves what the test's own wheel turns
	await canvas.dispatchEvent('wheel', { deltaY: -100 * Math.log(zoom / OPENING_CAMERA.zoom) / Math.log(1.15) });
	return canvas;
}
