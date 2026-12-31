// Quick selection in the comet pickers (`GetCometBySelectionType`), and which comet of a new list is
// the one chosen before.
import { sameComet } from './comet.js';
import { compareNumbers } from './sort.js';

/** @typedef {import('./comet.js').Comet} Comet */
/** @typedef {import('./properties.js').ValueAccessor} ValueAccessor */

/**
 * @typedef {object} QuickSelection
 * @property {string} key
 * @property {string} label as the quick-select menu shows it
 * @property {(comet: Comet, value: ValueAccessor, nowJd: number) => number} measure the smallest wins
 */

/**
 * @param {string} key
 * @param {string} label
 * @param {QuickSelection['measure']} measure
 * @returns {QuickSelection}
 */
const entry = (key, label, measure) => Object.freeze({ key, label, measure });

/** the quick-select menu, in its order */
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
	return comets.find(other => sameComet(other, comet)) ?? comets.find(other => other.full === comet.full);
}

/**
 * the comet a picker selects when it gets a new list: the one selected before, as the list has it
 * (findComet); otherwise the brightest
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
 * the index selected after the Database view's table changes: the comet selected before, while it is
 * in the table, as this record or, after an import replaced the record, by its full name; otherwise the
 * index given, clamped to the table's comets (Delete keeps the index, a new filter or sort starts at 0);
 * -1 for an empty table
 * @param {ReadonlyArray<Comet>} comets
 * @param {Comet | null} selected
 * @param {number} index
 * @returns {number}
 */
export function indexAfterChange(comets, selected, index) {
	const kept = selected ? comets.indexOf(selected) : -1;
	if (kept >= 0) return kept;
	const named = selected ? comets.findIndex(comet => comet.full === selected.full) : -1;
	if (named >= 0) return named;
	return comets.length === 0 ? -1 : Math.min(Math.max(index, 0), comets.length - 1);
}
