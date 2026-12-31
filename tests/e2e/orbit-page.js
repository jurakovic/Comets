// The Orbit viewer's view for its browser tests: open over the sample collection at the vectors' clock,
// its parts, the picture it saves, where a comet is on its canvas, and the frames a canvas has drawn, with
// their texts.
import { readFileSync } from 'node:fs';
import { SAMPLE } from '../helpers/ephemeris.js';
import { readVectorText, VECTOR_NOW } from '../helpers/vectors.js';
import { bodiesAt } from '../../app/js/core/orbit/bodies.js';
import { cameraProjection, OPENING_CAMERA, project } from '../../app/js/core/orbit/camera.js';
import { SUN_CENTER, centerPosition } from '../../app/js/core/orbit/center.js';
import { startOfDay } from '../../app/js/core/time/calendar.js';
import { instantToJd } from '../../app/js/core/time/julian.js';
import { expect, seed } from './fixtures.js';

/** the sample collection as it is stored */
export const SAMPLE_TEXT = readVectorText('import/sample.txt');
export const NOW = new Date(VECTOR_NOW);
/** the sample's brightest comet at the vectors' clock, which the viewer selects as it opens */
export const BRIGHTEST = 'C/2026 T99 (Parabola Test)';

/** @param {import('@playwright/test').Page} page */
export const viewOf = page => page.locator('[data-view="orbit"]');
/** @param {import('@playwright/test').Page} page @param {string} name a panel's title */
export const panelOf = (page, name) => viewOf(page).getByRole('group', { name, exact: true });
/** @param {import('@playwright/test').Page} page */
export const titleOf = page => viewOf(page).getByRole('heading', { level: 1 });
/** @param {import('@playwright/test').Page} page */
export const comboOf = page => panelOf(page, 'Comet').getByRole('combobox', { name: 'Comet' });
/** the text of the entry the comet combo box shows @param {import('@playwright/test').Page} page */
export const shownOf = page => comboOf(page).evaluate(select => /** @type {HTMLSelectElement} */ (select).selectedOptions[0]?.text ?? null);
/** @param {import('@playwright/test').Page} page @param {string} panel @param {string} name */
export const checkbox = (page, panel, name) => panelOf(page, panel).getByRole('checkbox', { name, exact: true });

/**
 * a database stored, at the vectors' clock, and the Orbit viewer open over it
 * @param {import('@playwright/test').Page} page
 * @param {{ database?: string, count?: number }} [options]
 */
export async function open(page, { database = SAMPLE_TEXT, count = 34 } = {}) {
	// the dark theme, which has none of the scene's colours on the page around the canvas
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.clock.setFixedTime(NOW);
	await seed(page, { database });
	await page.goto('./#/orbit');
	await expect(comboOf(page).getByRole('option')).toHaveCount(count);
}

/**
 * a download, such as the picture Save image gives: its name and its bytes
 * @param {import('@playwright/test').Page} page
 * @param {() => Promise<void>} save
 */
export async function savedBy(page, save) {
	const [download] = await Promise.all([page.waitForEvent('download'), save()]);
	return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

/** the bodies at the date the viewer opens at */
const BODIES = bodiesAt(SAMPLE, instantToJd(startOfDay(VECTOR_NOW)));

/** the box of the canvas in the window, scrolled into it, CSS pixels @param {import('@playwright/test').Page} page */
export async function canvasBox(page) {
	const canvas = viewOf(page).getByRole('img', { name: 'Orbit viewer' });
	await canvas.scrollIntoViewIfNeeded();
	const box = await canvas.boundingBox();
	return /** @type {{ x: number, y: number, width: number, height: number }} */ (box);
}

/**
 * where in the window a comet of the sample is at the date the viewer opens at
 * @param {import('@playwright/test').Page} page
 * @param {string} full
 * @param {{ camera?: import('../../app/js/core/orbit/camera.js').Camera, center?: import('../../app/js/core/orbit/center.js').Center }} [options]
 */
export async function placeOf(page, full, { camera = OPENING_CAMERA, center = SUN_CENTER } = {}) {
	const box = await canvasBox(page);
	const comet = BODIES.comets.find(entry => entry.comet.full === full);
	if (!comet) throw new Error(`no comet ${full}`);
	const { x, y } = project(cameraProjection(camera, centerPosition(center, BODIES), box), comet.position);
	return { x: box.x + x, y: box.y + y };
}

/** @typedef {{ text: string, x: number, y: number, align: string, font: string, color: string }} PaintedText */

/**
 * from the next load on, the texts over a scene are kept instead of painted, for frameOver
 * @param {import('@playwright/test').Page} page
 */
export const keepTexts = page => page.addInitScript(() => {
	const { prototype } = CanvasRenderingContext2D;
	const { clearRect } = prototype;
	/** @type {WeakMap<HTMLCanvasElement, { count: number, texts: PaintedText[] }>} */
	const frames = new WeakMap();
	Object.assign(window, { lastFrame: (/** @type {HTMLCanvasElement} */ canvas) => frames.get(canvas) ?? { count: 0, texts: [] } });
	// each frame clears the texts' canvas first
	prototype.clearRect = function (...args) {
		frames.set(this.canvas, { count: (frames.get(this.canvas)?.count ?? 0) + 1, texts: [] });
		clearRect.apply(this, args);
	};
	prototype.fillText = function (text, x, y) {
		frames.get(this.canvas)?.texts.push({ text, x, y, align: this.textAlign, font: this.font, color: String(this.fillStyle) });
	};
});

/**
 * how many frames the orbit canvas in an element has drawn since the load, and the last one's texts
 * @param {import('@playwright/test').Locator} owner
 * @returns {Promise<{ count: number, texts: PaintedText[] }>}
 */
export const frameOver = owner => owner.locator('.orbit-canvas canvas[aria-hidden]').evaluate(canvas => /** @type {any} */ (window).lastFrame(canvas));
