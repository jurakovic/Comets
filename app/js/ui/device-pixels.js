// A canvas in the screen's own pixels: the size of the element it fills followed in CSS pixels
// with the device pixel ratio, and a canvas given a pixel per device pixel of it. INTERNALS.md,
// How the UI is written.

/**
 * @typedef {object} ScreenSize an element's size on the screen
 * @property {number} width CSS pixels
 * @property {number} height
 * @property {number} ratio device pixels per CSS pixel
 */

/**
 * @typedef {object} SizeFollower
 * @property {() => void} follow reports a change that has not been reported yet at once
 * @property {() => void} stop
 */

/**
 * calls changed with the size of an element once it is laid out, and whenever the size or the
 * device pixel ratio changes: once for a zoom step, which changes both and reports them in either
 * order. Hidden, its width and height are 0
 * @param {HTMLElement} element
 * @param {(size: ScreenSize) => void} changed
 * @returns {SizeFollower}
 */
export function followSize(element, changed) {
	/** @type {ScreenSize} */
	let size = { width: 0, height: 0, ratio: 0 };
	function follow() {
		const { width, height } = element.getBoundingClientRect();
		const ratio = devicePixelRatio;
		if (width === size.width && height === size.height && ratio === size.ratio) return;
		size = { width, height, ratio };
		changed(size);
	}

	const resizes = new ResizeObserver(follow);
	resizes.observe(element);
	/** @type {() => void} */
	let stopResolution = () => {};
	// the device pixel ratio changes with the zoom, and from one screen to another
	const watchResolution = () => {
		const media = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
		const report = () => {
			stopResolution();
			watchResolution();
			follow();
		};
		media.addEventListener('change', report);
		stopResolution = () => media.removeEventListener('change', report);
	};
	watchResolution();
	return {
		follow,
		stop() {
			resizes.disconnect();
			stopResolution();
		}
	};
}

/**
 * gives a canvas a pixel of its own per device pixel of the element it fills, to the nearest, and
 * shows it at exactly their size: at the element's, whose edges can lie within a device pixel, the
 * browser would stretch them over one more or one fewer. It clears the canvas
 * @param {HTMLCanvasElement} canvas
 * @param {ScreenSize} size the element's
 * @returns {{ width: number, height: number } | null} the canvas' size, CSS pixels; null, the
 *   canvas left as it was, for an element that is hidden or not laid out yet
 */
export function fitCanvas(canvas, { width, height, ratio }) {
	const across = Math.round(width * ratio);
	const down = Math.round(height * ratio);
	if (across === 0 || down === 0) return null;
	canvas.width = across;
	canvas.height = down;
	const size = { width: across / ratio, height: down / ratio };
	canvas.style.width = `${size.width}px`;
	canvas.style.height = `${size.height}px`;
	return size;
}
