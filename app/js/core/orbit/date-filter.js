// The orbit viewer's Filter on date: its conditions, and which comets are near or bright enough at the
// scene's date.

/** @typedef {import('../astro/ephemeris.js').Ephemeris} Ephemeris */

/** @typedef {'maxSunDist' | 'maxEarthDist' | 'maxMagnitude'} DateCondition */

/**
 * a condition's checkbox and its field, null when the field is empty
 * @typedef {object} DateLimit
 * @property {boolean} checked
 * @property {number | null} value
 */

/** @typedef {Readonly<Record<DateCondition, DateLimit>>} DateFilter */

/**
 * @typedef {object} DateConditionEntry
 * @property {DateCondition} key
 * @property {string} label as the toolbox shows it
 * @property {Readonly<import('../input/number.js').NumberRange>} range its field's
 * @property {(ep: Ephemeris, limit: number) => boolean} passes
 */

/** AU, of both distances */
const DISTANCE = Object.freeze({ min: 0, max: 99.99, decimals: 2 });
const MAGNITUDE = Object.freeze({ min: -20, max: 40, decimals: 2 });

/** the conditions, in the toolbox's order */
export const DATE_CONDITIONS = Object.freeze(/** @type {DateConditionEntry[]} */ ([
	{ key: 'maxSunDist', label: 'Distance from Sun ≤', range: DISTANCE, passes: (ep, limit) => ep.SunDist <= limit },
	{ key: 'maxEarthDist', label: 'Distance from Earth ≤', range: DISTANCE, passes: (ep, limit) => ep.EarthDist <= limit },
	{ key: 'maxMagnitude', label: 'Magnitude ≤', range: MAGNITUDE, passes: (ep, limit) => ep.Magnitude <= limit }
]).map(entry => Object.freeze(entry)));

const OFF = Object.freeze({ checked: false, value: null });

/** the filter the viewer opens with, which every comet passes @type {DateFilter} */
export const NO_DATE_FILTER = Object.freeze({ maxSunDist: OFF, maxEarthDist: OFF, maxMagnitude: OFF });

/**
 * whether a comet passes every condition that counts: one that is checked and has a value
 * @param {DateFilter} filter
 * @param {Ephemeris} ep the comet's at the scene's date
 * @returns {boolean}
 */
export function passesDateFilter(filter, ep) {
	return DATE_CONDITIONS.every(({ key, passes }) => {
		const { checked, value } = filter[key];
		return !checked || value === null || passes(ep, value);
	});
}
