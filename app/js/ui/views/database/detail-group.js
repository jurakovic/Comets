// One group of a comet's details: its name, with a control beside it where it has one, over its
// rows. INTERNALS.md, Views.
import { el } from '../../dom.js';

let ids = 0;

/**
 * @param {string} name
 * @param {HTMLElement} rows
 * @param {HTMLElement} [control]
 * @returns {HTMLElement}
 */
export function createDetailGroup(name, rows, control) {
	const id = `detail-group-${++ids}`;
	return el('section', { class: 'detail-group', 'aria-labelledby': id },
		el('div', { class: 'detail-group__bar' }, el('h3', { id, class: 'detail-group__name' }, name), control ?? ''),
		rows);
}
