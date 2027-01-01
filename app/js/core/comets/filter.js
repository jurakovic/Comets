// Filters over a list of comets (`FilterManager.ApplyFilters`) and their validation.
import { parseDouble, trim } from '../format/parse.js';
import { invalid, valid } from '../validation.js';
import { numberCompare, textCompare } from './compares.js';
import { property } from './properties.js';

/** @typedef {import('./comet.js').Comet} Comet */
/** @typedef {import('./properties.js').ValueAccessor} ValueAccessor */

/**
 * one filter; one of the Perihelion date holds its date's JD as text
 * @typedef {object} Filter
 * @property {string} property the property key
 * @property {boolean} checked only checked ones count, as in the filters panel's rows
 * @property {string} text the terms (`halley, encke`) or the number
 * @property {string} compare the compare key (compares.js)
 */

/**
 * a filter with defaults: the property's default compare, unchecked, empty
 * @param {string} key the property key
 * @param {Partial<Filter>} [fields]
 * @returns {Filter}
 */
export function createFilter(key, fields = {}) {
	return Object.freeze({ property: key, checked: false, text: '', compare: property(key).compare, ...fields });
}

/** a filter set has at most this many */
export const MAX_FILTERS = 10;

/**
 * the filter's number: the text read as .NET's Double.TryParse reads it, or 0
 * @param {string} text
 * @returns {number}
 */
export function filterNumber(text) {
	return parseDouble(trim(text)) ?? 0;
}

/**
 * every checked filter must have text that is not only white space; the error names the first one
 * that has none (`FilterPanelManager.ValidateFilters`)
 * @param {ReadonlyArray<Filter>} filters
 * @returns {import('../validation.js').Validation<ReadonlyArray<Filter>>}
 */
export function validateFilters(filters) {
	const index = filters.findIndex(f => f.checked && trim(f.text) === '');
	if (index < 0) return valid(filters);
	const { label } = property(filters[index].property);
	return invalid([{ field: 'text', index, message: `Please enter value for "${label}"` }]);
}

/**
 * whether a filter being edited has a value to filter by: a text, or a number that can be read, which
 * the `-` before its digits cannot
 * @param {Readonly<Filter>} filter
 * @returns {boolean}
 */
export function hasValue({ property: key, text }) {
	return property(key).type === 'string' ? trim(text) !== '' : parseDouble(trim(text)) !== null;
}

/** @type {Readonly<Record<import('./properties.js').PropertyType, (filter: Filter, value: ValueAccessor) => (comet: Comet) => boolean>>} */
const PREDICATES = Object.freeze({
	string(filter, value) {
		// lower-cased, split on ",", each term trimmed: an empty term matches everything, as on the
		// desktop
		const terms = filter.text.toLowerCase().split(',').map(trim);
		const { test } = textCompare(filter.compare);
		return comet => test(String(value(comet, filter.property)).toLowerCase(), terms);
	},
	number: numberPredicate,
	date: numberPredicate
});

/**
 * @param {Filter} filter
 * @param {ValueAccessor} value
 * @returns {(comet: Comet) => boolean}
 */
function numberPredicate(filter, value) {
	const target = filterNumber(filter.text);
	const { tolerance } = property(filter.property);
	const { test } = numberCompare(filter.compare);
	return comet => test(Number(value(comet, filter.property)), target, tolerance);
}

/**
 * the comets that pass every checked filter, in list order; all of them when none is checked
 * @param {ReadonlyArray<Comet>} comets
 * @param {ReadonlyArray<Filter>} filters
 * @param {ValueAccessor} value
 * @returns {ReadonlyArray<Comet>} a new list
 */
export function applyFilters(comets, filters, value) {
	const tests = filters.filter(f => f.checked).map(f => PREDICATES[property(f.property).type](f, value));
	return Object.freeze(tests.length === 0 ? [...comets] : comets.filter(comet => tests.every(t => t(comet))));
}
