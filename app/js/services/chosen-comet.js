// The comet chosen for the whole app, which every view shows: one of the database, followed as the
// database changes, whatever the app-wide selection has of it.
import { createStore, readonly } from '../lib/store.js';
import { findComet, rebindSelection } from '../core/comets/selection.js';
import { instantToJd } from '../core/time/julian.js';

/** @typedef {import('../core/comets/comet.js').Comet} Comet */

/**
 * @typedef {object} ChosenCometService
 * @property {import('../lib/store.js').ReadableStore<Comet | null>} state the database's own record; null
 *   only while the database is empty
 * @property {(comet: Comet) => void} choose a comet of the database, also as a record an import has
 *   replaced since; one the database lacks leaves the choice as it is
 */

/**
 * @param {object} deps
 * @param {import('../lib/store.js').ReadableStore<Readonly<import('./database.js').DatabaseState>>} deps.database
 * @param {import('../core/comets/properties.js').ValueAccessor} deps.value the Observations service's
 * @param {import('./ports.js').Clock} deps.clock
 * @returns {ChosenCometService}
 */
export function createChosenCometService({ database, value, clock }) {
	/** the database's comet for the one chosen before, or its brightest @param {Comet | null} previous */
	const rebound = previous => rebindSelection(database.get().comets, previous, value, instantToJd(clock.now()));

	const state = createStore(rebound(null));
	database.subscribe(() => state.update(rebound));

	return Object.freeze({
		state: readonly(state),
		choose(/** @type {Comet} */ comet) {
			state.set(findComet(database.get().comets, comet) ?? state.get());
		}
	});
}
