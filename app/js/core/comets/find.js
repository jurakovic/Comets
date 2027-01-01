// Finding a comet by its name (`FormFind`): the comets whose full name has what is typed in it, and the
// order the orbit viewer's Find lists its comets in.
import { DEFAULT_SORT, sortComets } from './sort.js';

/** @typedef {import('./comet.js').Comet} Comet */

/** what is left out of the names and of what is typed: all but letters and digits (`char.IsLetterOrDigit`) */
const LEFT_OUT = /[^\p{L}\p{Nd}]/gu;

/** @param {string} text */
const normalized = text => text.toLowerCase().replace(LEFT_OUT, '');

/**
 * the viewer's comets in the order Find lists them, by designation whatever the viewer's own sort
 * @param {ReadonlyArray<Comet>} comets
 * @param {import('./properties.js').ValueAccessor} value
 * @returns {ReadonlyArray<Comet>}
 */
export function cometsToFind(comets, value) {
	return sortComets(comets, DEFAULT_SORT, value);
}

/**
 * the comets whose full name has a text in it, whatever the case, the spaces and the signs of either:
 * `c2026t` finds `C/2026 T99 (Parabola Test)`; all of them for a text without a letter or a digit
 * @param {ReadonlyArray<Comet>} comets
 * @param {string} text
 * @returns {ReadonlyArray<Comet>} in their order
 */
export function matchingComets(comets, text) {
	const wanted = normalized(text);
	return Object.freeze(comets.filter(({ full }) => normalized(full).includes(wanted)));
}
