// The keys that move the orbit viewer's camera for as long as they are held, by the time each frame
// takes, however fast the keyboard repeats them. INTERNALS.md, How the UI is written.

/** @typedef {import('../../../core/orbit/navigation.js').CameraMove} CameraMove */

/**
 * it lives as long as the page, as the views do
 * @typedef {object} HeldKeys
 * @property {(code: string, move: CameraMove) => void} hold a key pressed, which moves the camera until
 *   it is released or the keys stop
 * @property {() => void} stop until a key is pressed again
 */

/**
 * @param {HTMLElement} canvas the keys stop once the pointer leaves it or it loses the focus
 * @param {object} options
 * @param {() => boolean} options.enabled whether the keys still are the canvas'
 * @param {(moves: ReadonlyArray<CameraMove>, elapsed: number) => void} options.onMove for each frame,
 *   with the time since the one before, ms
 * @returns {HeldKeys}
 */
export function createHeldKeys(canvas, { enabled, onMove }) {
	/** by the key's place, since what it types may change while it is held, as + with Shift @type {Map<string, CameraMove>} */
	const held = new Map();
	/** the frame asked for; 0 while no key is held */
	let frame = 0;
	let last = 0;

	function stop() {
		held.clear();
		cancelAnimationFrame(frame);
		frame = 0;
	}

	function step() {
		// a dialog that opens over a pointer lying still takes it from the canvas some frames later, if at all
		if (!enabled()) {
			stop();
			return;
		}
		const now = performance.now();
		onMove([...held.values()], now - last);
		last = now;
		frame = requestAnimationFrame(step);
	}

	document.addEventListener('keyup', ({ code }) => {
		held.delete(code);
		if (held.size === 0) stop();
	});
	// macOS tells of no key released while ⌘ is held
	document.addEventListener('keydown', ({ key }) => {
		if (key === 'Meta') stop();
	});
	// nor does any browser of one released in another window
	document.addEventListener('visibilitychange', stop);
	window.addEventListener('blur', stop);
	canvas.addEventListener('blur', stop);
	canvas.addEventListener('pointerleave', stop);

	return Object.freeze({
		hold(/** @type {string} */ code, /** @type {CameraMove} */ move) {
			held.set(code, move);
			if (frame !== 0) return;
			last = performance.now();
			frame = requestAnimationFrame(step);
		},
		stop
	});
}
