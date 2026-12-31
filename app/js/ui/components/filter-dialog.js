// Filter of a list of comets with filters and a sort of its own (`FormDatabase`, as the desktop's
// comet pickers open it): the filters panel in a dialog over the whole database, from the list's
// filters, applied after every edit, in the list's sort, under how many comets that leaves.
// INTERNALS.md, How the UI is written.
import { databaseTitle } from '../../core/comets/counts.js';
import { filterPickerList } from '../../core/input/comet-picker.js';
import { valid } from '../../core/validation.js';
import { el } from '../dom.js';
import { createFiltersPanel } from './filters-panel.js';
import { openModal } from './modal.js';

/** @typedef {import('../../core/input/comet-picker.js').PickerList} PickerList */

/**
 * @typedef {object} FilterDialog
 * @property {() => void} open
 * @property {() => void} count counts the owner's list and the database again: once the owner has a
 *   new list, which it may get while the dialog is open too
 * @property {() => void} close closes it, with a date editor open over it, if it is open
 */

let ids = 0;

/**
 * @param {object} options
 * @param {() => Readonly<PickerList>} options.list the owner's, as it is now
 * @param {() => ReadonlyArray<import('../../core/comets/comet.js').Comet>} options.database the main
 *   collection, read at each edit
 * @param {import('../../core/comets/properties.js').ValueAccessor} options.value
 * @param {() => number} options.now for the filters' dates
 * @param {() => string} options.timeZone the filters' date pickers' local time
 * @param {(key: string) => boolean} options.offers whether a property is offered to filter by
 * @param {(list: Readonly<PickerList>) => void} options.onList the list each edit that validates
 *   gives, which the owner takes over
 * @param {() => void} [options.onClose] once the dialog has closed
 * @returns {FilterDialog}
 */
export function createFilterDialog({ list, database, value, now, timeZone, offers, onList, onClose }) {
	// one for every time it opens, so that it is counted while the dialog is open too
	const title = el('h2', { id: `filter-dialog-${++ids}-title`, class: 'filter-dialog__title' });
	/** @type {(() => void) | null} closes the dialog, while it is open */
	let closeOpen = null;

	return Object.freeze({
		open() {
			const panel = createFiltersPanel({
				filters: list().filters,
				now,
				timeZone,
				offers,
				apply(rows) {
					const result = filterPickerList(database(), rows, list().sort, value);
					if (!result.ok) return result;
					onList(result.value);
					return valid(result.value.filters);
				},
				onClose: () => closeOpen?.()
			});
			const dialog = el('dialog', { class: 'filter-dialog', 'aria-labelledby': title.id }, title, panel.element);
			// Esc closes it natively, and a press outside does too; the focus goes back to where it was
			const closeDialog = openModal(dialog, {
				// one place, whatever view opens it
				remember: 'filter',
				onClose() {
					closeOpen = null;
					onClose?.();
				}
			});
			closeOpen = () => {
				panel.closeEditor();
				closeDialog();
			};
		},
		count() {
			title.textContent = databaseTitle(list().comets.length, database().length);
		},
		close() {
			closeOpen?.();
		}
	});
}
