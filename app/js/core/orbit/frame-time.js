// The time between two frames of the orbit viewer, by which the simulation and the keys held down
// move what it shows.

/** the most of a frame's time that counts, ms: a stall costs movement, never a jump */
const LONGEST_FRAME = 100;

/**
 * what counts of the time since the frame before
 * @param {number} elapsed ms
 * @returns {number} ms
 */
export function frameTime(elapsed) {
	return Math.min(elapsed, LONGEST_FRAME);
}
