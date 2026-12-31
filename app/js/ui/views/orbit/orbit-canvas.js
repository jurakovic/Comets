// The orbit viewer's canvas: the scene its owner gives with the texts over it, drawn in the screen's
// own pixels and again when its size or the device pixel ratio changes, or a message where the
// browser cannot draw it, and its image for a save. INTERNALS.md, How the UI is written.
import { fitCanvas, followSize } from '../../device-pixels.js';
import { el } from '../../dom.js';
import { paintTexts, sceneFonts } from './scene-texts.js';
import { createWebGlRenderer } from './webgl-renderer.js';

/** @typedef {import('../../../core/orbit/scene.js').OrbitFrame} OrbitFrame */

/**
 * it lives as long as the page, as the views do
 * @typedef {object} OrbitCanvas
 * @property {HTMLElement} element fills the box its owner gives it
 * @property {boolean} interactive whether it takes the pointer, and the focus where it has keys: not
 *   where the message shows
 * @property {(comets: ReadonlyArray<import('../../../core/comets/comet.js').Comet>) => void} setOrbits
 *   the comets loaded, before a frame has the orbit of one
 * @property {() => void} draw asks for the frame and draws it, at once; nothing while hidden, since
 *   the canvas draws itself when it shows
 * @property {(type: string) => Promise<Blob | null>} image the frame that shows as it is called, a
 *   pixel per device pixel, encoded as the media type (`image/png`, `image/jpeg`); null while it is
 *   hidden, and when it cannot be drawn
 */

/** what shows in the canvas' place without WebGL2 */
const NO_WEBGL2 = 'The orbit viewer needs WebGL2, which this browser does not support or has turned off.';

/**
 * @param {(size: { width: number, height: number }) => OrbitFrame | null} frameAt
 *   the frame to draw on a canvas of a size in CSS pixels; null for none, which leaves the one before
 * @param {object} options
 * @param {string} options.label the canvas' accessible name
 * @param {boolean} options.keys whether its owner has keys for it: only then does it take the focus
 * @returns {OrbitCanvas}
 */
export function createOrbitCanvas(frameAt, { label, keys }) {
	const canvas = el('canvas', { class: 'orbit-canvas__canvas', role: 'img', 'aria-label': label });
	const renderer = createWebGlRenderer(canvas, draw);
	if (!renderer) {
		return {
			element: el('div', { class: 'orbit-canvas' }, el('p', { class: 'orbit-canvas__message' }, NO_WEBGL2)),
			interactive: false,
			setOrbits() {},
			draw() {},
			image: () => Promise.resolve(null)
		};
	}
	// a canvas of its own, since the scene's draws with WebGL2 alone
	const overlay = el('canvas', { class: 'orbit-canvas__canvas', 'aria-hidden': 'true' });
	// with keys an application, to which a screen reader leaves them
	const element = el('div', { class: 'orbit-canvas', ...(keys ? { role: 'application', 'aria-label': label, tabindex: '0' } : {}) }, canvas, overlay);
	const context = overlay.getContext('2d');
	const fonts = sceneFonts();
	const { resize, setOrbits, draw: drawScene, capture } = renderer;
	/** the canvas' in CSS pixels; null while it is hidden @type {{ width: number, height: number } | null} */
	let size = null;
	/** the frame that shows @type {OrbitFrame | null} */
	let shown = null;

	function draw() {
		shown = size && frameAt(size);
		if (!size || !shown) return;
		drawScene(shown);
		if (context) paintTexts(context, shown.texts, fonts, overlay.width / size.width);
	}

	const follower = followSize(element, changed => {
		size = resize(changed);
		fitCanvas(overlay, changed);
		draw();
	});
	return {
		element,
		interactive: true,
		setOrbits,
		draw,
		image(type) {
			// as it shows, also before a change of its size or of the ratio is reported
			follower.follow();
			const picture = el('canvas', { width: canvas.width, height: canvas.height });
			const copy = picture.getContext('2d');
			if (!shown || !copy || !capture(shown, copy)) return Promise.resolve(null);
			copy.drawImage(overlay, 0, 0);
			return new Promise(resolve => picture.toBlob(resolve, type));
		}
	};
}
