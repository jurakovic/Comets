// The editor of one filter in the Database view, a popover at its chip: the filter's fields
// (ui/components/filter-fields.js), each edit told at once. Enter and Esc close it, and so do a press outside and
// Tab out of it. INTERNALS.md, How the UI is written.
import { el } from '../../dom.js';
import { createFilterFields } from '../../components/filter-fields.js';
import { placeAt } from '../../components/popover-place.js';

/** @typedef {import('../../../core/input/filter-draft.js').FilterDraft} FilterDraft */
/** @typedef {import('../../../core/input/filter-draft.js').FilterEdit} FilterEdit */

/**
 * @typedef {object} FilterEditor
 * @property {HTMLElement} element
 * @property {(draft: Readonly<FilterDraft>, chip: HTMLElement) => void} open at a chip, with the focus on the value
 * @property {(draft: Readonly<FilterDraft>) => void} sync what an edit leads to, and the place, since the
 *   chip may have moved as its text grew
 * @property {() => void} close closes it, with a date editor or the date presets open over it, whose date is
 *   dropped
 */

/**
 * @param {object} options
 * @param {() => number} options.now for the date picker's presets
 * @param {() => string} options.timeZone the date picker's local time
 * @param {(key: string) => boolean} options.offers whether a property is offered to filter by
 * @param {(edit: Readonly<FilterEdit>) => void} options.onEdit
 * @param {() => void} options.onDone Enter or Esc, which leave the closing, and where the focus goes, to the owner
 * @param {() => void} options.onClose as it closes, however it does
 * @returns {FilterEditor}
 */
export function createFilterEditor({ now, timeZone, offers, onEdit, onDone, onClose }) {
	const element = el('div', { class: 'filter-editor', role: 'dialog', 'aria-label': 'Filter', popover: 'auto' });
	const fields = createFilterFields({ now, timeZone, offers, onEdit, host: element });
	const form = el('form', { class: 'filter-editor__form', novalidate: true },
		fields.property, fields.compare, el('div', { class: 'filter-editor__value' }, fields.value, fields.unit),
		// Enter submits a form with more than one field only where it has a button, which Safari wants laid out
		el('button', { type: 'submit', class: 'filter-editor__submit', tabindex: '-1', 'aria-hidden': 'true' }));
	element.append(form);

	/** @type {HTMLElement | null} the chip it is at, while it is open */
	let anchor = null;
	/** whether Tab is what moves the focus */
	let tabbing = false;

	function place() {
		if (anchor) placeAt(element, anchor);
	}

	function close() {
		if (element.matches(':popover-open')) element.hidePopover();
	}

	form.addEventListener('submit', event => {
		event.preventDefault();
		onDone();
	});
	element.addEventListener('keydown', event => {
		tabbing = event.key === 'Tab';
		// the date editor and the date presets, which open in here too, have an Esc of their own
		if (event.key !== 'Escape' || element.querySelector('dialog, :popover-open')) return;
		event.preventDefault();
		onDone();
	});
	element.addEventListener('keyup', () => { tabbing = false; });
	// not by a press, which closes it only once it is over, so that what is pressed doesn't move under it
	element.addEventListener('focusout', ({ relatedTarget }) => {
		if (tabbing && relatedTarget instanceof Node && !element.contains(relatedTarget)) close();
	});
	element.addEventListener('beforetoggle', event => {
		if (/** @type {ToggleEvent} */ (event).newState !== 'closed') return;
		anchor = null;
		removeEventListener('resize', place);
		fields.close();
		onClose();
	});

	return Object.freeze({
		element,
		open(/** @type {Readonly<FilterDraft>} */ draft, /** @type {HTMLElement} */ chip) {
			anchor = chip;
			tabbing = false;
			fields.show(draft);
			element.showPopover();
			place();
			addEventListener('resize', place);
			fields.focus();
		},
		sync(/** @type {Readonly<FilterDraft>} */ draft) {
			fields.sync(draft);
			place();
		},
		close
	});
}
