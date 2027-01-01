// The filters panel's rows (`FilterControl`, `FilterPanelManager`): each a filter being edited
// (filter-draft.js) with a checkbox, how each edit changes them, and the filter rows they give.
import { createFilter, MAX_FILTERS } from '../comets/filter.js';
import { trim } from '../format/parse.js';
import { draftOf, draftText, editDraft, newDraft } from './filter-draft.js';

/** @typedef {import('../comets/filter.js').Filter} Filter */

/** @typedef {import('./filter-draft.js').FilterDraft & { checked: boolean }} PanelRow */

/** an edit of one row: of its filter, or the checkbox @typedef {import('./filter-draft.js').FilterEdit | { checked: boolean }} RowEdit */

/** the property a row added by + starts with */
export const NEW_ROW_PROPERTY = 'full';

/**
 * a row of the property, unchecked and empty
 * @param {string} key the property key
 * @param {number} now UTC milliseconds
 * @returns {Readonly<PanelRow>}
 */
export function newRow(key, now) {
	return Object.freeze({ ...newDraft(key, now), checked: false });
}

/**
 * the rows that show filters, each value in the editor of its property's type; without any, one row as
 * + adds it
 * @param {ReadonlyArray<Filter>} filters
 * @param {number} now for the date pickers of rows that are not dates
 * @returns {ReadonlyArray<Readonly<PanelRow>>}
 */
export function panelRows(filters, now) {
	if (filters.length === 0) return addRow([], now);
	return Object.freeze(filters.map(filter => Object.freeze({ ...draftOf(filter, now), checked: filter.checked })));
}

/**
 * the filters the rows give: each row's value from the editor its property shows, trimmed
 * @param {ReadonlyArray<Readonly<PanelRow>>} rows
 * @returns {ReadonlyArray<Filter>}
 */
export function rowFilters(rows) {
	return Object.freeze(rows.map(row => createFilter(row.property, { checked: row.checked, compare: row.compare, text: draftText(row) })));
}

/**
 * whether + may add a row
 * @param {ReadonlyArray<unknown>} rows
 * @returns {boolean}
 */
export function canAddRow(rows) {
	return rows.length < MAX_FILTERS;
}

/**
 * the rows with a Full name row added at the end; the same rows when they are full
 * @param {ReadonlyArray<Readonly<PanelRow>>} rows
 * @param {number} now
 * @returns {ReadonlyArray<Readonly<PanelRow>>}
 */
export function addRow(rows, now) {
	return canAddRow(rows) ? Object.freeze([...rows, newRow(NEW_ROW_PROPERTY, now)]) : rows;
}

/**
 * the rows without the one at index
 * @param {ReadonlyArray<Readonly<PanelRow>>} rows
 * @param {number} index
 * @returns {ReadonlyArray<Readonly<PanelRow>>}
 */
export function removeRow(rows, index) {
	return Object.freeze(rows.filter((_, i) => i !== index));
}

/** @param {string} text */
const isFilled = text => trim(text) !== '';

/**
 * whether a value makes its row checked: when it is not empty, and a date always; an empty one unchecks it
 * @type {Readonly<Record<string, (value: never) => boolean>>}
 */
const CHECKS = Object.freeze({ text: isFilled, number: isFilled, date: () => true });

/**
 * a row with one edit made to it, which keeps the checkbox unless it is of a value
 * @param {Readonly<PanelRow>} row
 * @param {Readonly<RowEdit>} edit
 * @returns {PanelRow}
 */
function edited(row, edit) {
	if ('checked' in edit) return { ...row, checked: edit.checked };
	const [[name, value]] = Object.entries(edit);
	return { ...editDraft(row, edit), checked: CHECKS[name]?.(/** @type {never} */ (value)) ?? row.checked };
}

/**
 * the rows with one edit made to the row at index
 * @param {ReadonlyArray<Readonly<PanelRow>>} rows
 * @param {number} index
 * @param {Readonly<RowEdit>} edit
 * @returns {ReadonlyArray<Readonly<PanelRow>>}
 */
export function editRow(rows, index, edit) {
	return Object.freeze(rows.map((row, i) => (i === index ? Object.freeze(edited(row, edit)) : row)));
}
