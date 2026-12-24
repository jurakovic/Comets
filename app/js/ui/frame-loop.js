// What moves on the screen by itself, a frame at a time.

/**
 * @typedef {object} FrameLoop
 * @property {() => void} start from now on; nothing if it is running
 * @property {() => void} stop
 */

/**
 * @param {(elapsed: number) => void} onFrame for each animation frame while it runs, with the time
 *   since the one before, or since the start, ms; it may stop the loop
 * @returns {FrameLoop}
 */
export function createFrameLoop(onFrame) {
	/** the frame asked for; 0 while it is stopped */
	let frame = 0;
	let last = 0;

	function step() {
		const now = performance.now();
		const elapsed = now - last;
		last = now;
		onFrame(elapsed);
		if (frame !== 0) frame = requestAnimationFrame(step);
	}

	return Object.freeze({
		start() {
			if (frame !== 0) return;
			last = performance.now();
			frame = requestAnimationFrame(step);
		},
		stop() {
			cancelAnimationFrame(frame);
			frame = 0;
		}
	});
}
