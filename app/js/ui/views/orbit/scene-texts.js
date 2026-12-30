// The orbit viewer's texts, the labels and the info texts, painted on a Canvas 2D over the scene.
// INTERNALS.md, How the UI is written.

/** @typedef {import('../../../core/orbit/labels.js').SceneText} SceneText */

/** a font for each kind of text, as a Canvas 2D takes it @typedef {Readonly<Record<SceneText['font'], string>>} SceneFonts */

/**
 * the texts' fonts, of the page's family, which is the same in both themes
 * @returns {SceneFonts}
 */
export function sceneFonts() {
	const family = getComputedStyle(document.documentElement).getPropertyValue('--font-ui').trim() || 'monospace';
	return Object.freeze({ name: `10pt ${family}`, axis: `8.5pt ${family}`, info: `bold 10pt ${family}` });
}

/**
 * paints the texts in their order, the later over the earlier, on a canvas cleared for them
 * @param {CanvasRenderingContext2D} context
 * @param {ReadonlyArray<SceneText>} texts
 * @param {SceneFonts} fonts
 * @param {number} ratio pixels of the canvas per CSS pixel
 */
export function paintTexts(context, texts, fonts, ratio) {
	context.resetTransform();
	context.clearRect(0, 0, context.canvas.width, context.canvas.height);
	context.scale(ratio, ratio);
	context.textBaseline = 'top';
	for (const { text, x, y, align, font, color } of texts) {
		context.font = fonts[font];
		context.textAlign = align;
		context.fillStyle = color;
		context.fillText(text, x, y);
	}
}
