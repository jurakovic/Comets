// The keys that move the selection of a list of comets: by one, by a page, or to an end.

/**
 * @typedef {object} ListPlace
 * @property {number} index the entry selected, -1 for none
 * @property {number} count how many entries there are, at least one
 * @property {number} page how many of them a page holds
 */

/** @type {Readonly<Record<string, (place: Readonly<ListPlace>) => number>>} */
const MOVES = Object.freeze({
	ArrowDown: ({ index }) => index + 1,
	ArrowUp: ({ index }) => index - 1,
	PageDown: ({ index, page }) => index + page,
	PageUp: ({ index, page }) => index - page,
	Home: () => 0,
	End: ({ count }) => count - 1
});

/**
 * the entry a key selects, which stops at the ends
 * @param {string} key as KeyboardEvent.key names it
 * @param {Readonly<ListPlace>} place
 * @returns {number | null} null for a key that is not the list's
 */
export function listMove(key, place) {
	if (!Object.hasOwn(MOVES, key)) return null;
	return Math.min(Math.max(MOVES[key](place), 0), place.count - 1);
}
