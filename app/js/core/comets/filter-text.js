// What a filter says it does, as its chip shows it: `Current magnitude < 16`, `Full name contains halley`,
// `Perihelion date > 01.09.2026.`.
import { DATE_DAY, DATE_FULL, formatDate } from '../format/dates.js';
import { trim } from '../format/parse.js';
import { instantToParts } from '../time/calendar.js';
import { jdToInstant } from '../time/julian.js';
import { numberCompare, textCompare } from './compares.js';
import { filterNumber, hasValue } from './filter.js';
import { property } from './properties.js';

/** @typedef {import('./filter.js').Filter} Filter */

/** the value while there is none */
const NO_VALUE = '…';

/** the value of a filter of each type of property @type {Readonly<Record<import('./properties.js').PropertyType, (text: string) => string>>} */
const VALUES = Object.freeze({
	string: trim,
	// as it is read, without the zeros and the point typed after it
	number: text => String(filterNumber(text) + 0),
	// the day alone at its start, as the default date is
	date(text) {
		const parts = instantToParts(jdToInstant(filterNumber(text)));
		return formatDate(parts, parts.hour === 0 && parts.minute === 0 && parts.second === 0 ? DATE_DAY : DATE_FULL);
	}
});

/**
 * the property's label, the compare, the value and its unit
 * @param {Readonly<Filter>} filter
 * @returns {string}
 */
export function filterText(filter) {
	const { label, type, unit } = property(filter.property);
	const { sign } = type === 'string' ? textCompare(filter.compare) : numberCompare(filter.compare);
	const value = hasValue(filter) ? VALUES[type](filter.text) : NO_VALUE;
	// a degree sign stands by its number
	return `${label} ${sign} ${value}${unit === '' || unit === '°' ? unit : ` ${unit}`}`;
}
