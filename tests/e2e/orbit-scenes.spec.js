// The Orbit viewer's scenes (orbit-scenes.js) against the reference pictures in references/: the
// canvas' own pixels, as Save image gives them, without the texts, whose glyphs differ with the
// machine's fonts; and the texts as a list, each with its place, size and colour. INTERNALS.md,
// Testing.
import { expect, SIZES, test } from './fixtures.js';
import { savedBy } from './orbit-page.js';
import { openScene, SCENES } from './orbit-scenes.js';

/** @typedef {{ text: string, x: number, y: number, align: string, font: string, color: string }} PaintedText */

/**
 * a rounding in a pixel's colour, and no pixel further off but at an antialiased edge, which the
 * comparison leaves out: a small dot half behind another is only a few pixels
 */
const TOLERANCE = { threshold: 0.01 };

/**
 * from the next load on, the texts a canvas is given are kept instead of painted, those since it was
 * last cleared, as it is for each frame
 * @param {import('@playwright/test').Page} page
 */
const keepTexts = page => page.addInitScript(() => {
	const { prototype } = CanvasRenderingContext2D;
	const { clearRect } = prototype;
	/** @type {PaintedText[]} */
	let texts = [];
	Object.assign(window, { keptTexts: () => texts });
	prototype.clearRect = function (...args) {
		texts = [];
		clearRect.apply(this, args);
	};
	prototype.fillText = function (text, x, y) {
		texts.push({ text, x, y, align: this.textAlign, font: this.font, color: String(this.fillStyle) });
	};
});

/** a line per text: its place to a tenth of a CSS pixel, its font without the families @param {PaintedText[]} texts */
const listOf = texts => texts.map(({ text, x, y, align, font, color }) => {
	const [left, top] = [x, y].map(value => Math.round(value * 10) / 10);
	return `${text} | ${left}, ${top} | ${align} | ${font.replace(/px .*/, 'px')} | ${color}\n`;
}).join('');

// at twice the pixels, the sizes and the colours of the dots can be told apart
test.use({ deviceScaleFactor: 2 });

for (const scene of SCENES) {
	for (const [size, viewport] of Object.entries(SIZES)) {
		test(`${scene.shows}, ${size}`, async ({ page }) => {
			await keepTexts(page);
			await openScene(page, scene, viewport);
			const { bytes } = await savedBy(page, () => page.keyboard.press('Control+s'));
			// after the save, which first draws a frame at a size not reported yet
			const texts = await page.evaluate(() => /** @type {any} */ (window).keptTexts());
			expect.soft(listOf(texts)).toMatchSnapshot(`${scene.name}-${size}.txt`);
			expect(bytes).toMatchSnapshot(`${scene.name}-${size}.png`, TOLERANCE);
		});
	}
}
