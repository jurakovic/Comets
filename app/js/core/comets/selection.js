// Which comet is chosen: quick selection (`GetCometBySelectionType`), the comet of a new list that is
// the one chosen before, and the one that takes a deleted comet's place.
import { sameComet } from './comet.js';
import { compareNumbers } from './sort.js';

/** @typedef {import('./comet.js').Comet} Comet */
/** @typedef {import('./properties.js').ValueAccessor} ValueAccessor */

/**
 * the comets a view is over: the chosen one, or all of the app-wide selection (multiple mode)
 * @typedef {object} CometScope
 * @property {boolean} multiple
 * @property {ReadonlyArray<Comet>} comets the selection, in its order
 * @property {Comet | null} selected the chosen comet; null in multiple mode, and while the database is empty
 */

/**
 * @typedef {object} QuickSelection
 * @property {string} key
 * @property {string} label as its button shows it
 * @property {(comet: Comet, value: ValueAccessor, nowJd: number) => number} measure the smallest wins
 */

/**
 * @param {string} key
 * @param {string} label
 * @param {QuickSelection['measure']} measure
 * @returns {QuickSelection}
 */
const entry = (key, label, measure) => Object.freeze({ key, label, measure });

/** the quick selections, in their order */
export const QUICK_SELECTIONS = Object.freeze([
	entry('Brightest', 'Brightest', (comet, value) => Number(value(comet, 'CurrentMag'))),
	entry('ClosestToPerihelion', 'Closest to perihelion', (comet, value, nowJd) => Math.abs(Number(value(comet, 'Tn')) - nowJd)),
	entry('ClosestToEarth', 'Closest to Earth', (comet, value) => Number(value(comet, 'CurrentEarthDist'))),
	entry('ClosestToSun', 'Closest to Sun', (comet, value) => Number(value(comet, 'CurrentSunDist')))
]);

/**
 * the comet with the smallest measure, the first in list order on a tie
 * @param {ReadonlyArray<Comet>} comets
 * @param {string} key a QuickSelection key
 * @param {ValueAccessor} value
 * @param {number} nowJd the JD of now, its milliseconds dropped
 * @returns {Comet | null} null for an empty list
 */
export function quickSelect(comets, key, value, nowJd) {
	const selection = QUICK_SELECTIONS.find(s => s.key === key);
	if (!selection) throw new Error(`unknown quick selection: ${key}`);
	/** @type {Comet | null} */
	let best = null;
	let smallest = 0;
	for (const comet of comets) {
		const measure = selection.measure(comet, value, nowJd);
		// strictly smaller, so the first of equal ones stays; NaN orders first, as in .NET
		if (best === null || compareNumbers(measure, smallest) < 0) {
			best = comet;
			smallest = measure;
		}
	}
	return best;
}

/**
 * a comet as a list has it, maybe as another record, since an import replaces the records: the
 * equal comet or, when the import changed its elements, the first with its full name, where the
 * desktop looks only for an equal one
 * @param {ReadonlyArray<Comet>} comets
 * @param {Comet} comet
 * @returns {Comet | undefined} the list's own record
 */
export function findComet(comets, comet) {
	// the record itself first: a Voyager II import may bring a comet twice
	if (comets.includes(comet)) return comet;
	return comets.find(other => sameComet(other, comet)) ?? comets.find(other => other.full === comet.full);
}

/**
 * the comet chosen once a list is a new one: the one chosen before, as the list has it (findComet);
 * otherwise the brightest
 * @param {ReadonlyArray<Comet>} comets
 * @param {Comet | null} previous
 * @param {ValueAccessor} value
 * @param {number} nowJd
 * @returns {Comet | null} the list's own record; null for an empty list
 */
export function rebindSelection(comets, previous, value, nowJd) {
	const kept = previous && findComet(comets, previous);
	return kept ?? quickSelect(comets, 'Brightest', value, nowJd);
}

/**
 * the comet chosen in place of one that is about to be deleted: the one after it, or the one before it
 * where it is the last, in the first of some lists that has it and another
 * @param {ReadonlyArray<ReadonlyArray<Comet>>} lists
 * @param {Comet} comet
 * @returns {Comet | null} null where no list has both
 */
export function chosenAfterDelete(lists, comet) {
	for (const comets of lists) {
		const index = comets.indexOf(comet);
		if (index >= 0 && comets.length > 1) return comets[index + 1] ?? comets[index - 1];
	}
	return null;
}
