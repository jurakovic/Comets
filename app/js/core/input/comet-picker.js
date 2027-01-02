// The list of a comet picker with filters and a sort of its own (`SelectCometControl`), as the Orbit viewer's
// toolbox has one: filtered over the whole database, sorted, and read again when the database changes.
import { applyFilters, validateFilters } from '../comets/filter.js';
import { sortComets } from '../comets/sort.js';
import { valid } from '../validation.js';

/** @typedef {import('../comets/comet.js').Comet} Comet */
/** @typedef {import('../comets/filter.js').Filter} Filter */
/** @typedef {import('../comets/sort.js').Sort} Sort */
/** @typedef {import('../comets/properties.js').ValueAccessor} ValueAccessor */

/**
 * the comets a picker offers, with the filters and sort that made them, apart from the app-wide selection
 * @typedef {object} PickerList
 * @property {ReadonlyArray<Comet>} comets in the picker's order
 * @property {ReadonlyArray<Filter>} filters the rows last applied, over the whole database
 * @property {Readonly<Sort>} sort
 */

/**
 * the picker's list sorted again as it is, so equal comets keep their order (`SortMenuControl`)
 * @param {Readonly<PickerList>} list
 * @param {Readonly<Sort>} sort
 * @param {ValueAccessor} value
 * @returns {Readonly<PickerList>}
 */
export function sortPickerList(list, sort, value) {
	return Object.freeze({ ...list, comets: sortComets(list.comets, sort, value), sort: Object.freeze({ ...sort }) });
}

/**
 * the picker's list from filter rows over the whole database, in database order through the
 * picker's sort, as the Database dialog of the desktop's Filter gave it; rows that do not
 * validate give their errors instead
 * @param {ReadonlyArray<Comet>} database the main collection
 * @param {ReadonlyArray<Filter>} filters
 * @param {Readonly<Sort>} sort the picker's
 * @param {ValueAccessor} value
 * @returns {import('../validation.js').Validation<Readonly<PickerList>>}
 */
export function filterPickerList(database, filters, sort, value) {
	const validation = validateFilters(filters);
	if (!validation.ok) return validation;
	return valid(Object.freeze({
		comets: sortComets(applyFilters(database, filters, value), sort, value),
		filters: Object.freeze([...filters]),
		sort
	}));
}

/**
 * the picker's list read again over a database that has changed (the load, an import, a deletion,
 * Clear all data): its own filters, which validated when they were applied, over the new database
 * in database order through its sort, so that it offers the database's own records
 * @param {Readonly<PickerList>} list
 * @param {ReadonlyArray<Comet>} database the main collection as it is now
 * @param {ValueAccessor} value
 * @returns {Readonly<PickerList>}
 */
export function pickerListOver(list, database, value) {
	return Object.freeze({ ...list, comets: sortComets(applyFilters(database, list.filters, value), list.sort, value) });
}
