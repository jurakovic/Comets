// One filter while it is edited: the property, the compare and what each kind of value editor holds, how
// each edit changes them, and the filter they give.
import { defaultTimespan } from '../ephemeris/timespan.js';
import { createFilter, filterNumber, hasValue } from '../comets/filter.js';
import { property } from '../comets/properties.js';
import { trim } from '../format/parse.js';
import { instantToJd, jdToInstant } from '../time/julian.js';

/** @typedef {import('../comets/filter.js').Filter} Filter */
/** @typedef {import('../comets/properties.js').PropertyType} PropertyType */

/**
 * the text field, the number field and the date picker each keep their own value, as on the desktop
 * (`FilterControl`), and the property's type says which one is shown and counts
 * @typedef {object} FilterDraft
 * @property {string} property the property key
 * @property {string} compare the compare key
 * @property {string} text the text field's, for a string property
 * @property {string} number the number field's, for a number property
 * @property {number} date the date picker's, UTC milliseconds, for the Perihelion date
 */

/**
 * an edit: the property, the compare, or one editor's value
 * @typedef {{ property: string } | { compare: string } | { text: string } | { number: string } | { date: number }} FilterEdit
 */

/** the property a new filter starts with */
export const NEW_FILTER_PROPERTY = 'CurrentMag';

/**
 * a filter of the property with its default compare, empty fields, and the default start date in its
 * date picker (`CommonManager.DefaultDateStart`)
 * @param {string} key the property key
 * @param {number} now UTC milliseconds
 * @returns {Readonly<FilterDraft>}
 */
export function newDraft(key, now) {
	return Object.freeze({ property: key, compare: property(key).compare, text: '', number: '', date: defaultTimespan(now).start });
}

/**
 * how a filter's text goes into the editor of its type, and back
 * @type {Readonly<Record<PropertyType, { read: (text: string) => Partial<FilterDraft>, text: (draft: Readonly<FilterDraft>) => string }>>}
 */
const EDITORS = Object.freeze({
	string: { read: text => ({ text }), text: ({ text }) => trim(text) },
	number: { read: number => ({ number }), text: ({ number }) => trim(number) },
	// the date as its JD in text, as `FilterControl.CollectFilters` writes it
	date: { read: text => ({ date: jdToInstant(filterNumber(text)) }), text: ({ date }) => String(instantToJd(date)) }
});

/**
 * a filter to edit, its value in the editor of its property's type
 * @param {Readonly<Filter>} filter
 * @param {number} now for the date picker of a filter that is not of a date
 * @returns {Readonly<FilterDraft>}
 */
export function draftOf({ property: key, compare, text }, now) {
	return Object.freeze({ ...newDraft(key, now), compare, ...EDITORS[property(key).type].read(text) });
}

/**
 * the value that counts, the shown editor's, as a filter's text, trimmed
 * @param {Readonly<FilterDraft>} draft
 * @returns {string}
 */
export function draftText(draft) {
	return EDITORS[property(draft.property).type].text(draft);
}

/**
 * what each edit does: a new property starts from its default compare and keeps every editor's value
 * @type {Readonly<Record<string, (value: never) => Partial<FilterDraft>>>}
 */
const EDITS = Object.freeze({
	property: (/** @type {string} */ key) => ({ property: key, compare: property(key).compare }),
	compare: (/** @type {string} */ compare) => ({ compare }),
	text: (/** @type {string} */ text) => ({ text }),
	number: (/** @type {string} */ number) => ({ number }),
	date: (/** @type {number} */ date) => ({ date })
});

/**
 * @param {Readonly<FilterDraft>} draft
 * @param {Readonly<FilterEdit>} edit
 * @returns {Readonly<FilterDraft>}
 */
export function editDraft(draft, edit) {
	const [[name, value]] = Object.entries(edit);
	const change = EDITS[name];
	if (!change) throw new Error(`unknown filter edit: ${name}`);
	return Object.freeze({ ...draft, ...change(/** @type {never} */ (value)) });
}

/**
 * the filter a draft gives, in use, also where it has no value yet and so filters nothing (hasValue)
 * @param {Readonly<FilterDraft>} draft
 * @returns {Filter}
 */
export function draftFilter(draft) {
	return createFilter(draft.property, { checked: true, compare: draft.compare, text: draftText(draft) });
}

/**
 * the filters in use while one of them is edited: the others, with the draft's at its place once it has
 * a value
 * @param {ReadonlyArray<Filter>} others
 * @param {number} at
 * @param {Readonly<FilterDraft>} draft
 * @returns {ReadonlyArray<Filter>} the others themselves without one
 */
export function withDraft(others, at, draft) {
	const filter = draftFilter(draft);
	return hasValue(filter) ? Object.freeze([...others.slice(0, at), filter, ...others.slice(at)]) : others;
}
