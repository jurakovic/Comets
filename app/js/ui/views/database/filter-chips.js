// The Database view's filters as chips, one for each in use, and + Filter: a click on a chip edits its
// filter in a popover at it, and × or Delete removes it. What a chip says is core/comets/filter-text.js, and
// what an edit does core/input/filter-draft.js. INTERNALS.md, How the UI is written.
import { MAX_FILTERS, hasValue } from '../../../core/comets/filter.js';
import { filterText } from '../../../core/comets/filter-text.js';
import { draftFilter, draftOf, editDraft, NEW_FILTER_PROPERTY, newDraft, withDraft } from '../../../core/input/filter-draft.js';
import { el } from '../../dom.js';
import { createFilterEditor } from './filter-editor.js';

/** @typedef {import('../../../core/comets/filter.js').Filter} Filter */
/** @typedef {import('../../../core/input/filter-draft.js').FilterDraft} FilterDraft */

/**
 * @typedef {object} FilterChips
 * @property {HTMLElement} element
 * @property {(filters: ReadonlyArray<Filter>) => void} show the filters as the owner has them: those the
 *   chips gave it change nothing, and any other close the editor, whose filter may be gone
 * @property {(disabled: boolean) => void} setDisabled whether a filter can be added
 * @property {() => void} close closes the editor, if it is open; a filter without a value goes with it
 */

/** @typedef {{ element: HTMLElement, button: HTMLButtonElement, remove: HTMLButtonElement }} Chip */

/**
 * the filter being edited
 * @typedef {object} Editing
 * @property {Chip} chip
 * @property {number} at its place among the filters
 * @property {ReadonlyArray<Filter>} others the filters without it
 * @property {Readonly<FilterDraft>} draft
 */

/**
 * @param {object} options
 * @param {() => number} options.now for a new filter's date, and the date picker's presets
 * @param {() => string} options.timeZone the date picker's local time
 * @param {(key: string) => boolean} options.offers whether a property is offered to filter by
 * @param {(filters: ReadonlyArray<Filter>) => void} options.onFilters the filters in use after each edit and
 *   each removal that changes them
 * @returns {FilterChips}
 */
export function createFilterChips({ now, timeZone, offers, onFilters }) {
	const list = el('div', { class: 'filter-chips__list', role: 'list', 'aria-label': 'Filters' });
	const add = el('button', { type: 'button', class: 'filter-chips__add', 'aria-haspopup': 'dialog' }, '+ Filter');
	const editor = createFilterEditor({
		now, timeZone, offers,
		onEdit(edit) {
			if (!editing) return;
			editing.draft = editDraft(editing.draft, edit);
			name(editing.chip, draftFilter(editing.draft));
			editor.sync(editing.draft);
			apply(withDraft(editing.others, editing.at, editing.draft));
		},
		onDone() {
			const at = editing?.at ?? 0;
			editor.close();
			focusAt(at);
		},
		onClose: closed
	});
	const element = el('div', { class: 'filter-chips' }, list, add, editor.element);

	/** @type {ReadonlyArray<Filter>} the filters in use, which the chips gave their owner or got from it */
	let filters = [];
	/** @type {Chip[]} in the filters' order; the one being edited is there without a value too */
	let chips = [];
	/** @type {Editing | null} */
	let editing = null;
	/** @type {ReadonlyArray<Filter> | null} the filters the owner last showed */
	let shown = null;
	/** whether the owner is taking over the chips' own filters */
	let applying = false;

	/** @param {ReadonlyArray<Filter>} next */
	function apply(next) {
		if (next === filters) return;
		filters = next;
		applying = true;
		try {
			onFilters(next);
		} finally {
			applying = false;
		}
	}

	/** @param {Chip} chip @param {Readonly<Filter>} filter */
	function name({ button, remove }, filter) {
		const text = filterText(filter);
		button.textContent = text;
		remove.setAttribute('aria-label', `Remove filter: ${text}`);
	}

	/** @param {Readonly<Filter>} filter @returns {Chip} */
	function chipOf(filter) {
		const button = el('button', { type: 'button', class: 'filter-chip__text', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
		const remove = el('button', { type: 'button', class: 'filter-chip__remove', title: 'Remove filter' }, '×');
		const chip = { element: el('div', { class: 'filter-chip', role: 'listitem' }, button, remove), button, remove };
		name(chip, filter);
		button.addEventListener('click', event => {
			// the editor is opened and closed here, not by the browser, for which the button is the editor's only
			// while it is open, so that a press on it is no press outside
			event.preventDefault();
			const own = editing?.chip === chip;
			// another chip's is open still when the click came without a press, as from a screen reader
			editor.close();
			if (!own) open(chip, draftOf(filters[chips.indexOf(chip)], now()));
		});
		// what its width cuts off shows whole in a tooltip
		button.addEventListener('pointerenter', () => {
			if (button.scrollWidth > button.clientWidth) button.title = button.textContent ?? '';
			else button.removeAttribute('title');
		});
		remove.addEventListener('click', () => removed(chip));
		chip.element.addEventListener('keydown', event => {
			if (event.key !== 'Delete') return;
			event.preventDefault();
			removed(chip);
		});
		return chip;
	}

	/** an empty list would be read as one, and + Filter goes with the last filter there may be */
	function layout() {
		list.hidden = chips.length === 0;
		add.hidden = chips.length >= MAX_FILTERS;
	}

	/** takes a chip out, and leaves the others in the page, since one of them may be under a press @param {Chip} chip */
	function drop(chip) {
		chips = chips.filter(other => other !== chip);
		chip.element.remove();
		layout();
	}

	/** the focus on the chip at a place, or on + Filter after the last @param {number} at */
	function focusAt(at) {
		(chips[at]?.button ?? add).focus();
	}

	/** @param {Chip} chip @param {Readonly<FilterDraft>} draft */
	function open(chip, draft) {
		const at = chips.indexOf(chip);
		editing = { chip, at, others: at < filters.length ? Object.freeze(filters.filter((_, i) => i !== at)) : filters, draft };
		chip.button.setAttribute('aria-expanded', 'true');
		chip.button.popoverTargetElement = editor.element;
		editor.open(draft, chip.element);
	}

	/** the editor has closed, however it did: a filter without a value goes */
	function closed() {
		if (!editing) return;
		const { chip, draft } = editing;
		editing = null;
		chip.button.setAttribute('aria-expanded', 'false');
		chip.button.popoverTargetElement = null;
		if (!hasValue(draftFilter(draft))) drop(chip);
	}

	/** @param {Chip} chip */
	function removed(chip) {
		editor.close();
		const at = chips.indexOf(chip);
		if (at >= 0) {
			drop(chip);
			apply(Object.freeze(filters.filter((_, i) => i !== at)));
		}
		focusAt(at);
	}

	add.addEventListener('click', () => {
		editor.close();
		const draft = newDraft(NEW_FILTER_PROPERTY, now());
		const chip = chipOf(draftFilter(draft));
		chips = [...chips, chip];
		list.append(chip.element);
		layout();
		open(chip, draft);
	});
	layout();

	return Object.freeze({
		element,
		show(/** @type {ReadonlyArray<Filter>} */ next) {
			if (next === shown) return;
			shown = next;
			if (applying) return;
			editor.close();
			filters = next;
			chips = next.map(chipOf);
			list.replaceChildren(...chips.map(chip => chip.element));
			layout();
		},
		setDisabled(/** @type {boolean} */ disabled) { add.disabled = disabled; },
		close: editor.close
	});
}
