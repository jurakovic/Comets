// Find comet in the orbit viewer (`FormFind`): a text field over the list of the viewer's comets, which
// it filters; the comet the list is on is selected in the viewer at once. INTERNALS.md, Views.
import { matchingComets } from '../../../core/comets/find.js';
import { createCometList } from '../../components/comet-list.js';
import { openModal } from '../../components/modal.js';
import { el } from '../../dom.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */

/** CSS pixels from the corner of the canvas to the dialog, and at least from the canvas' other side
 * and the window's edges, as its greatest width and height in css/orbit.css allow for */
const MARGIN = 7;

let ids = 0;

/**
 * opens Find where it was left, or at its own place: over the top left corner of the canvas, the rest of
 * which stays in sight; higher up where the window ends before the dialog does
 * @param {object} options
 * @param {ReadonlyArray<Comet>} options.comets in the list's order
 * @param {Comet | null} options.selected the comet the list starts on
 * @param {HTMLElement} options.canvas
 * @param {(comet: Comet | null) => void} options.onSelect the comet the user has moved to, or the first
 *   that what is typed finds, as on the desktop; null when it finds none
 * @returns {() => void} closes it, as Enter, a double click, Close, Esc and a press outside do; nothing once
 *   it is closed
 */
export function openFind({ comets, selected, canvas, onSelect }) {
	const titleId = `find-comet-${++ids}`;
	const field = el('input', { type: 'text', class: 'text-field find-comet__name', 'aria-label': 'Name', autocomplete: 'off', spellcheck: 'false', autofocus: true });
	const list = createCometList({ label: 'Comets', field, onSelect, onActivate: () => close() });
	// Enter in the field submits the form, which closes the dialog
	const dialog = el('dialog', { class: 'find-comet', 'aria-labelledby': titleId },
		el('form', { class: 'find-comet__form', method: 'dialog' },
			el('h2', { id: titleId, class: 'find-comet__title' }, 'Find comet'),
			field, list.element,
			el('button', { type: 'submit', class: 'button' }, 'Close')));

	field.addEventListener('input', () => {
		const found = matchingComets(comets, field.value);
		list.show(found, found.length > 0 ? 0 : -1);
		onSelect(list.selected());
	});

	// in the window as it is then: its size may change while the dialog is open, as when a phone is turned
	function home() {
		const { left, top } = canvas.getBoundingClientRect();
		const lowest = innerHeight - MARGIN - dialog.getBoundingClientRect().height;
		dialog.style.marginLeft = `${Math.max(left, 0) + MARGIN}px`;
		dialog.style.marginTop = `${Math.max(MARGIN, Math.min(Math.max(top, 0) + MARGIN, lowest))}px`;
	}

	const close = openModal(dialog, { home, remember: 'find-comet' });
	// once it is laid out, so that the comet selected is scrolled to
	list.show(comets, selected ? comets.indexOf(selected) : -1);
	return close;
}
