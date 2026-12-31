// The session cache of the values that depend on the clock and the observer: Tn, Perih*,
// Current*.
import { nearestPerihelion } from '../core/comets/comet.js';
import { currentValues, perihelionValues } from '../core/comets/observer-values.js';
import { fieldValue, isOffered } from '../core/comets/properties.js';
import { instantToJd } from '../core/time/julian.js';

/** @typedef {import('../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../core/astro/ephemeris.js').Observer} Observer */

/** Current* are recomputed once their ephemeris is more than this old (`MinimumMinutesForRecalculate`) */
export const CURRENT_REFRESH_MS = 5 * 60_000;

/**
 * @typedef {object} ObservationsService
 * @property {import('../core/comets/properties.js').ValueAccessor} value a property's value: the
 *   session values from the cache, the rest from the comet
 * @property {(key: string) => boolean} offers whether a property can be a column, a filter or a sort at the
 *   location as it is
 * @property {(comet: Comet) => number} nearestPerihelion `Tn`, kept from its first use
 */

/**
 * @param {object} deps
 * @param {import('./ports.js').Clock} deps.clock
 * @param {() => Observer} deps.observer the location from settings, as it is; of the values only the
 *   altitude depends on it, the others being geocentric
 * @returns {ObservationsService}
 */
export function createObservationsService({ clock, observer }) {
	// by comet record: a re-imported comet is a new record and starts afresh, as on the desktop
	/** @type {WeakMap<Comet, number>} */
	const nearest = new WeakMap();
	/** @type {WeakMap<Comet, ReturnType<typeof perihelionValues>>} */
	const perihelion = new WeakMap();
	/** @type {WeakMap<Comet, { at: number, from: Observer, values: ReturnType<typeof currentValues> }>} */
	const current = new WeakMap();

	// Tn and Perih* keep the clock of their first use for the session, as on the desktop
	/** @param {Comet} comet */
	function tn(comet) {
		let value = nearest.get(comet);
		if (value === undefined) {
			value = nearestPerihelion(comet, instantToJd(clock.now()));
			nearest.set(comet, value);
		}
		return value;
	}

	/** @param {Comet} comet */
	function atPerihelion(comet) {
		let values = perihelion.get(comet);
		if (!values) {
			values = perihelionValues(comet, tn(comet), observer());
			perihelion.set(comet, values);
		}
		return values;
	}

	/** @param {Comet} comet */
	function now(comet) {
		const at = clock.now();
		const from = observer();
		let entry = current.get(comet);
		if (!entry || at - entry.at > CURRENT_REFRESH_MS || entry.from.latitude !== from.latitude || entry.from.longitude !== from.longitude) {
			entry = { at, from, values: currentValues(comet, instantToJd(at), from) };
			current.set(comet, entry);
		}
		return entry.values;
	}

	/** @type {Readonly<Record<string, (comet: Comet) => number>>} */
	const SESSION = Object.freeze({
		Tn: tn,
		PerihEarthDist: c => atPerihelion(c).PerihEarthDist,
		PerihMag: c => atPerihelion(c).PerihMag,
		CurrentSunDist: c => now(c).CurrentSunDist,
		CurrentEarthDist: c => now(c).CurrentEarthDist,
		CurrentMag: c => now(c).CurrentMag,
		CurrentAlt: c => now(c).CurrentAlt
	});

	return Object.freeze({
		value(/** @type {Comet} */ comet, /** @type {string} */ key) {
			return Object.hasOwn(SESSION, key) ? SESSION[key](comet) : fieldValue(comet, key);
		},
		offers: (/** @type {string} */ key) => isOffered(key, observer()),
		nearestPerihelion: tn
	});
}
