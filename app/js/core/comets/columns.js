// The comet table's columns: what each shows of a comet and under which heading, which the user has
// chosen, which of them fit in the table's width, and how a click on a heading sorts. INTERNALS.md, How
// the UI is written.
import { compileDateFormat, DATE_DAY } from '../format/dates.js';
import { formatNumber } from '../format/number.js';
import { jdToParts } from '../time/julian.js';
import { MAX_PERIOD } from './details.js';
import { property } from './properties.js';

/** @typedef {import('./comet.js').Comet} Comet */
/** @typedef {import('./sort.js').Sort} Sort */

/**
 * @typedef {object} Column
 * @property {string} key the property it shows
 * @property {string} heading
 * @property {string} label the property's label with its unit, which the heading's tooltip gives
 * @property {string} sort what its heading sorts by (sort.js)
 * @property {boolean} highestFirst whether the first click on its heading sorts descending
 * @property {boolean} text whether it holds text rather than numbers or dates, which are set to the right
 * @property {number} width characters of its longest text or heading; what is longer is cut off
 * @property {boolean} initial whether it shows until the user has chosen the columns
 * @property {(value: number | string, comet: Comet) => string} format
 * @property {(value: number | string) => boolean} muted whether a value counts for less: an altitude
 *   under the horizon
 */

/**
 * a column with its share of the table's width
 * @typedef {object} FittedColumn
 * @property {Readonly<Column>} column
 * @property {number} width characters, the space between the columns included
 */

/**
 * @param {string} key
 * @param {string} heading
 * @param {number} width
 * @param {Column['format']} format
 * @param {Partial<Column>} [rest]
 * @returns {Readonly<Column>}
 */
function column(key, heading, width, format, rest = {}) {
	const { label, unit } = property(key);
	return Object.freeze({
		key, heading, width, format,
		label: unit ? `${label} (${unit})` : label,
		sort: key, highestFirst: false, text: false, initial: false, muted: () => false, ...rest
	});
}

/** @param {number | string} value */
const asItIs = value => String(value);
/** @type {(pattern: string) => Column['format']} */
const number = pattern => value => formatNumber(Number(value), pattern);
/** @type {(pattern: string) => Column['format']} a value of the orbit's far end, left out as in the details */
const ifPeriodic = pattern => (value, comet) => (comet.P < MAX_PERIOD ? formatNumber(Number(value), pattern) : '');
/** @type {Column['format']} */
const degrees = value => `${formatNumber(Number(value), '0.00')}°`;
const day = compileDateFormat(DATE_DAY);

/** the width of the names: what most of them take, and what all but a few do */
const NAME_WIDTH = Object.freeze({ least: 21, most: 32 });

/** the comet's name, which shows always */
const NAME = column('full', 'Comet', NAME_WIDTH.least, asItIs, { sort: 'sortkey', text: true, initial: true });
const MAGNITUDE = column('CurrentMag', 'Mag', 5, number('0.00'), { initial: true });

/** the columns, in the table's order */
export const COLUMNS = Object.freeze([
	NAME,
	MAGNITUDE,
	column('CurrentAlt', 'Altitude', 8, value => `${formatNumber(Number(value), '0.0')}°`, { initial: true, highestFirst: true, muted: value => Number(value) < 0 }),
	column('Tn', 'Perihelion', 11, value => day(jdToParts(Number(value))), { initial: true }),
	column('CurrentSunDist', 'Sun', 7, number('0.000'), { initial: true }),
	column('CurrentEarthDist', 'Earth', 7, number('0.000'), { initial: true }),
	column('name', 'Discoverer', 20, asItIs, { text: true }),
	column('PerihMag', 'Peri. mag', 9, number('0.00')),
	column('q', 'Peri. dist.', 11, number('0.000')),
	column('PerihEarthDist', 'Peri. Earth', 11, number('0.000')),
	column('P', 'Period', 6, ifPeriodic('0.00')),
	column('Q', 'Aphelion', 8, ifPeriodic('0.000')),
	column('a', 'a', 11, number('0.000')),
	column('e', 'e', 6, number('0.0000')),
	column('i', 'i', 7, degrees),
	column('N', 'Ω', 7, degrees),
	column('w', 'ω', 7, degrees)
]);

/** the columns the user can choose: all but the name */
export const COLUMN_CHOICES = Object.freeze(COLUMNS.filter(column => column !== NAME));

/** the keys of the columns that show until the user has chosen */
export const DEFAULT_COLUMNS = Object.freeze(COLUMN_CHOICES.filter(({ initial }) => initial).map(({ key }) => key));

/**
 * the keys that are of columns the user can choose, once each and in the table's order
 * @param {ReadonlyArray<unknown>} keys
 * @returns {ReadonlyArray<string>}
 */
export function columnKeys(keys) {
	return Object.freeze(COLUMN_CHOICES.map(({ key }) => key).filter(key => keys.includes(key)));
}

/**
 * the columns chosen once the user checks or unchecks one
 * @param {ReadonlyArray<string>} chosen their keys
 * @param {string} key
 * @returns {ReadonlyArray<string>}
 */
export function toggleColumn(chosen, key) {
	return columnKeys(chosen.includes(key) ? chosen.filter(other => other !== key) : [...chosen, key]);
}

/**
 * the columns the table has where its window has room for them: the name and those chosen
 * @param {ReadonlyArray<string>} chosen their keys
 * @param {(key: string) => boolean} offers whether the location gives a property (properties.js)
 * @returns {ReadonlyArray<Readonly<Column>>}
 */
export function wideColumns(chosen, offers) {
	return Object.freeze(COLUMNS.filter(column => column === NAME || (chosen.includes(column.key) && offers(column.key))));
}

/**
 * the columns in a narrow window: the name and the value sorted by, or the magnitude in a sort by the
 * name
 * @param {Readonly<Sort>} sort
 * @returns {ReadonlyArray<Readonly<Column>>}
 */
export function narrowColumns(sort) {
	const sorted = COLUMNS.find(column => column.sort === sort.property);
	return Object.freeze([NAME, sorted && sorted !== NAME ? sorted : MAGNITUDE]);
}

/** the space between two columns, characters */
const GAP = 1.5;

/**
 * the columns that fit side by side, from the left; the names get what is left of the room first, up to
 * the longest ones
 * @param {ReadonlyArray<Readonly<Column>>} columns the name first
 * @param {number} room the table's width, characters
 * @param {number} [least] how many of them show in any room
 * @returns {ReadonlyArray<Readonly<FittedColumn>>}
 */
export function fitColumns(columns, room, least = 1) {
	let left = room;
	const fitting = columns.map(column => ({ column, width: column.width + GAP }));
	let count = 0;
	for (const { width } of fitting) {
		if (count >= least && width > left) break;
		left -= width;
		count += 1;
	}
	fitting[0].width += Math.min(Math.max(left, 0), NAME_WIDTH.most - NAME_WIDTH.least);
	return Object.freeze(fitting.slice(0, count).map(entry => Object.freeze(entry)));
}

/**
 * the sort after a click on a column's heading: by it, or the other way round when it is already
 * @param {Readonly<Sort>} current
 * @param {Readonly<Column>} column
 * @returns {Readonly<Sort>}
 */
export function headingSort(current, { sort, highestFirst }) {
	return Object.freeze({ property: sort, ascending: current.property === sort ? !current.ascending : !highestFirst });
}
