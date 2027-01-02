// What the comet bar shows of the chosen comet: its magnitude and altitude now, with their trends, how many
// days away its nearest perihelion is, and the tooltip on its name (`SelectCometControl`).
import { ephemeris } from '../astro/ephemeris.js';
import { compileDateFormat, DATE_PERIHELION } from '../format/dates.js';
import { formatNumber } from '../format/number.js';
import { instantToParts } from '../time/calendar.js';
import { instantToJd, jdToInstant } from '../time/julian.js';
import { trendOf } from './details.js';
import { isOffered, property } from './properties.js';

/** @typedef {import('./comet.js').Comet} Comet */
/** @typedef {import('./properties.js').ValueAccessor} ValueAccessor */
/** @typedef {import('../astro/ephemeris.js').Ephemeris} Ephemeris */

/**
 * @typedef {object} BarValue
 * @property {string} key the property it is the value of now
 * @property {string} label the short one beside it
 * @property {string} name the property's label
 * @property {string} text
 * @property {import('./details.js').LiveRow['trend']} trend
 */

/** the values, as the comet table writes them @type {ReadonlyArray<{ key: string, label: string, of: 'Magnitude' | 'Alt', format: (value: number) => string }>} */
const VALUES = Object.freeze([
	{ key: 'CurrentMag', label: 'mag', of: 'Magnitude', format: (/** @type {number} */ value) => formatNumber(value, '0.00') },
	{ key: 'CurrentAlt', label: 'alt', of: 'Alt', format: (/** @type {number} */ value) => `${formatNumber(value, '0.0')}°` }
]);

/**
 * the chosen comet's magnitude and, where the location gives one, its altitude, each against the one a
 * second before, as the live block's first
 * @param {Comet} comet
 * @param {number} now UTC milliseconds
 * @param {import('../astro/ephemeris.js').Observer} observer
 * @returns {ReadonlyArray<Readonly<BarValue>>}
 */
export function barValues(comet, now, observer) {
	const [record, previous] = [now, now - 1000].map(instant => ephemeris(comet, instantToJd(instant), observer));
	return Object.freeze(VALUES.filter(({ key }) => isOffered(key, observer)).map(({ key, label, of, format }) => Object.freeze({
		key, label, name: property(key).label, text: format(record[of]), trend: trendOf(of, record, previous, observer.latitude)
	})));
}

/**
 * how far the nearest perihelion is, in whole days as the last update's are counted: `perihelion in 39 days`,
 * `perihelion 1 day ago`, or `perihelion today` within a day of it
 * @param {number} Tn its JD
 * @param {number} now UTC milliseconds
 * @returns {string}
 */
export function perihelionText(Tn, now) {
	const away = Tn - instantToJd(now);
	const days = Math.floor(Math.abs(away));
	if (days === 0) return 'perihelion today';
	const count = `${days} ${days === 1 ? 'day' : 'days'}`;
	return away > 0 ? `perihelion in ${count}` : `perihelion ${count} ago`;
}

/**
 * the instant of a comet's nearest perihelion (`JDToDateTime(Tn)`), the date pickers' Perihelion Date preset
 * @param {Comet} comet
 * @param {ValueAccessor} value
 * @returns {number} UTC milliseconds
 */
export function perihelionInstant(comet, value) {
	return jdToInstant(Number(value(comet, 'Tn')));
}

/** a period from this many years on shows as `-` in the tooltip */
const LONG_PERIOD = 10_000;

const PERIHELION_DATE = compileDateFormat(DATE_PERIHELION);

/**
 * the tooltip on the chosen comet's name (`SelectCometControl.OnSelectedCometChangedInternal`): the name,
 * then its perihelion date, period, perihelion distance and current distances and magnitude
 * @param {Comet} comet
 * @param {ValueAccessor} value
 * @returns {string}
 */
export function cometTooltip(comet, value) {
	/** @param {number} x */
	const six = x => formatNumber(x, '0.000000');
	/** @param {string} key */
	const number = key => Number(value(comet, key));
	return [
		comet.full,
		`T: ${PERIHELION_DATE(instantToParts(perihelionInstant(comet, value)))}`,
		`P: ${comet.P < LONG_PERIOD ? `${formatNumber(comet.P, '0.0000')} years` : '-'}`,
		`q: ${six(comet.q)} AU`,
		`r: ${six(number('CurrentSunDist'))} AU`,
		`d: ${six(number('CurrentEarthDist'))} AU`,
		`m: ${formatNumber(number('CurrentMag'), '0.00')}`
	].join('\n');
}
