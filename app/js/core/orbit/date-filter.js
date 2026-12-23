// The orbit viewer's Filter on date: which comets are near or bright enough at the scene's date.

/** @typedef {import('../astro/ephemeris.js').Ephemeris} Ephemeris */

/** @typedef {'maxSunDist' | 'maxEarthDist' | 'maxMagnitude'} DateCondition */

/**
 * a condition's checkbox and its field, null when the field is empty
 * @typedef {object} DateLimit
 * @property {boolean} checked
 * @property {number | null} value
 */

/** @typedef {Readonly<Record<DateCondition, DateLimit>>} DateFilter */

/** @type {Readonly<Record<DateCondition, (ep: Ephemeris, limit: number) => boolean>>} */
const CONDITIONS = Object.freeze({
	maxSunDist: (ep, limit) => ep.SunDist <= limit,
	maxEarthDist: (ep, limit) => ep.EarthDist <= limit,
	maxMagnitude: (ep, limit) => ep.Magnitude <= limit
});

const KEYS = /** @type {ReadonlyArray<DateCondition>} */ (Object.keys(CONDITIONS));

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
	return KEYS.every(key => {
		const { checked, value } = filter[key];
		return !checked || value === null || CONDITIONS[key](ep, value);
	});
}
