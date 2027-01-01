// The filters panel (`FilterControl`): up to ten rows, each with a checkbox, a filter's fields
// (filter-fields.js) and a remove button; + adds a row. Every edit applies the rows, as do Apply and
// Enter. The rules are core/input/filters.js. INTERNALS.md, How the UI is written.
import { addRow, canAddRow, editRow, panelRows, removeRow, rowFilters } from '../../core/input/filters.js';
import { el } from '../dom.js';
import { createFilterFields } from './filter-fields.js';

/** @typedef {import('../../core/comets/filter.js').Filter} Filter */
/** @typedef {import('../../core/input/filters.js').PanelRow} PanelRow */
/** @typedef {import('../../core/input/filters.js').RowEdit} RowEdit */
/** @typedef {import('../../core/validation.js').Validation<ReadonlyArray<Filter>>} FiltersValidation */

/**
 * @typedef {object} FiltersPanel
 * @property {HTMLFormElement} element
 * @property {() => void} closeEditor closes a row's date editor, as Cancel does, or its presets menu,
 *   if one is open
 */

/**
 * one row's controls
 * @typedef {object} RowView
 * @property {HTMLElement} element
 * @property {(row: Readonly<PanelRow>) => void} sync the checkbox, and the fields after an edit
 * @property {(index: number) => void} place names the row by its place
 * @property {(message: string | null) => void} error shows a message by the row, or none
 * @property {() => void} closeEditor its date editor or presets menu, if one is open
 * @property {() => void} focusEditor
 * @property {() => void} focusRemove
 * @property {() => void} focusProperty
 */

let ids = 0;

/**
 * @param {object} options
 * @param {ReadonlyArray<Filter>} options.filters the rows to start with; one to fill in where there is none
 * @param {() => number} options.now for new rows' dates, and the date pickers' presets
 * @param {() => string} options.timeZone the date pickers' local time
 * @param {(key: string) => boolean} options.offers whether a property is offered to filter by; the one a
 *   row has is there all the same
 * @param {(filters: ReadonlyArray<Filter>) => FiltersValidation} options.apply after every edit,
 *   Apply and Enter; an error is shown by its row
 * @param {() => void} options.onClose Close
 * @param {string} [options.label]
 * @returns {FiltersPanel}
 */
export function createFiltersPanel({ filters, now, timeZone, offers, apply, onClose, label = 'Filters' }) {
	const prefix = `filters-panel-${++ids}`;
	const list = el('div', { class: 'filters-panel__rows' });
	const add = el('button', { type: 'button', class: 'button filters-panel__add', 'aria-label': 'Add filter', title: 'Add filter' }, '+');
	const close = el('button', { type: 'button', class: 'button' }, 'Close');
	const element = el('form', { class: 'filters-panel', 'aria-label': label, novalidate: true },
		list, add,
		el('div', { class: 'filters-panel__actions' }, el('button', { type: 'submit', class: 'button button--primary' }, 'Apply'), close));

	let rows = panelRows(filters, now());
	const views = rows.map(rowView);

	/**
	 * applies the rows and shows the error by its row; an explicit apply also focuses its field
	 * @param {boolean} explicit
	 */
	function run(explicit) {
		const result = apply(rowFilters(rows));
		const errors = result.ok ? [] : result.errors;
		views.forEach((view, i) => view.error(errors.find(e => e.index === i)?.message ?? null));
		if (explicit && errors.length > 0) views[errors[0].index ?? 0]?.focusEditor();
	}

	/**
	 * @param {HTMLElement} element the row's
	 * @param {Readonly<RowEdit>} edit
	 */
	function edited(element, edit) {
		const index = views.findIndex(v => v.element === element);
		rows = editRow(rows, index, edit);
		views[index].sync(rows[index]);
		run(false);
	}

	/** @param {HTMLElement} element the row's */
	function removed(element) {
		const index = views.findIndex(v => v.element === element);
		if (index < 0) return;
		rows = removeRow(rows, index);
		views.splice(index, 1);
		element.remove();
		layout();
		// the focus goes to the row that took its place, or the last one, or +
		const next = views[Math.min(index, views.length - 1)];
		if (next) next.focusRemove();
		else add.focus();
		run(false);
	}

	function layout() {
		views.forEach((view, i) => view.place(i));
		add.hidden = !canAddRow(rows);
	}

	/**
	 * @param {Readonly<PanelRow>} row
	 * @returns {RowView}
	 */
	function rowView(row) {
		const checkbox = el('input', { type: 'checkbox', class: 'filters-panel__checked', 'aria-label': 'Active' });
		const fields = createFilterFields({ now, timeZone, offers, onEdit: edit => edited(rowElement, edit) });
		const remove = el('button', { type: 'button', class: 'button filters-panel__remove', 'aria-label': 'Remove filter', title: 'Remove filter' }, '−');
		const message = el('p', { id: `${prefix}-${++ids}-error`, class: 'filters-panel__error', role: 'alert', hidden: true });
		const rowElement = el('div', { class: 'filters-panel__row', role: 'group' },
			checkbox, fields.property, fields.compare, fields.value, fields.unit, remove, message);

		checkbox.addEventListener('change', () => edited(rowElement, { checked: checkbox.checked }));
		remove.addEventListener('click', () => removed(rowElement));
		checkbox.checked = row.checked;
		fields.show(row);

		return {
			element: rowElement,
			sync(/** @type {Readonly<PanelRow>} */ current) {
				checkbox.checked = current.checked;
				fields.sync(current);
			},
			place(/** @type {number} */ index) {
				rowElement.setAttribute('aria-label', `Filter ${index + 1}`);
			},
			error(/** @type {string | null} */ shown) {
				message.textContent = shown ?? '';
				message.hidden = shown === null;
				fields.invalid(shown === null ? null : message.id);
			},
			closeEditor: fields.close,
			focusEditor: fields.focus,
			focusRemove: () => remove.focus(),
			focusProperty: () => fields.property.focus()
		};
	}

	add.addEventListener('click', () => {
		rows = addRow(rows, now());
		const view = rowView(rows[rows.length - 1]);
		views.push(view);
		list.append(view.element);
		layout();
		view.focusProperty();
		run(false);
	});
	close.addEventListener('click', onClose);
	element.addEventListener('submit', event => {
		event.preventDefault();
		run(true);
	});

	list.append(...views.map(view => view.element));
	layout();
	return Object.freeze({
		element,
		closeEditor() {
			for (const view of views) view.closeEditor();
		}
	});
}
