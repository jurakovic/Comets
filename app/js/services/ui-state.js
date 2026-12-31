// What the UI remembers in this browser beside the settings: where the dialogs were left, and the comet
// table's columns. The JSON it is stored as, and the service that owns it.
import { columnKeys } from '../core/comets/columns.js';
import { isRecord, parseRecord } from '../lib/json.js';
import { createQueue } from '../lib/queue.js';

/** where it is stored (INTERNALS.md, Storage) */
export const UI_STATE_KEY = 'comets.ui';

/**
 * where a dialog is in the window: its top left corner in fractions, 0 to 1, of the window's width and
 * height, so that it goes with the window's size
 * @typedef {object} DialogPlace
 * @property {number} left
 * @property {number} top
 */

/**
 * @typedef {object} UiState
 * @property {Readonly<Record<string, Readonly<DialogPlace>>>} dialogs where each dialog was left, by its
 *   name; one that has not been moved has none
 * @property {ReadonlyArray<string> | null} columns the keys of the comet table's columns the user has chosen,
 *   in its order; null while they have not
 */

/** @type {(value: unknown) => boolean} */
const isFraction = value => typeof value === 'number' && value >= 0 && value <= 1;

/**
 * the state stored as text: each place that is one and each column there is, and none when there is no text
 * or it is not JSON of this shape
 * @param {string | undefined} text
 * @returns {Readonly<UiState>}
 */
export function readUiState(text) {
	const { dialogs, columns } = parseRecord(text) ?? {};
	const places = Object.entries(isRecord(dialogs) ? dialogs : {})
		.filter(([, place]) => isRecord(place) && isFraction(place.left) && isFraction(place.top))
		.map(([name, place]) => {
			const { left, top } = /** @type {DialogPlace} */ (place);
			return [name, Object.freeze({ left, top })];
		});
	return Object.freeze({ dialogs: Object.freeze(Object.fromEntries(places)), columns: Array.isArray(columns) ? columnKeys(columns) : null });
}

/**
 * @typedef {object} UiStateService
 * @property {() => Promise<void>} load reads the stored state
 * @property {(name: string) => Readonly<DialogPlace> | null} dialogPlace where a dialog was left, or null
 *   while it has not been moved
 * @property {(name: string, place: Readonly<DialogPlace> | null) => Promise<void>} setDialogPlace keeps where
 *   a dialog is left, or forgets it, at once, and resolves once that is saved
 * @property {() => ReadonlyArray<string> | null} columns the comet table's columns the user has chosen, or null
 * @property {(keys: ReadonlyArray<string> | null) => Promise<void>} setColumns keeps the columns chosen, or
 *   forgets the choice, as setDialogPlace does a place
 */

/**
 * @param {object} deps
 * @param {import('./ports.js').KeyValueStore} deps.store localStorage
 * @returns {UiStateService}
 */
export function createUiStateService({ store }) {
	let state = readUiState(undefined);
	// writes in the order they were made, so the last change is the one stored
	const queue = createQueue();

	/** @param {Partial<UiState>} change */
	async function save(change) {
		state = Object.freeze({ ...state, ...change });
		// no columns chosen, none stored
		const text = JSON.stringify({ ...state, columns: state.columns ?? undefined });
		await queue(() => store.put(UI_STATE_KEY, text));
	}

	return Object.freeze({
		async load() {
			state = readUiState(await store.get(UI_STATE_KEY));
		},
		dialogPlace: (/** @type {string} */ name) => state.dialogs[name] ?? null,
		async setDialogPlace(/** @type {string} */ name, /** @type {Readonly<DialogPlace> | null} */ place) {
			const dialogs = { ...state.dialogs };
			if (place) dialogs[name] = Object.freeze({ ...place });
			else delete dialogs[name];
			await save({ dialogs: Object.freeze(dialogs) });
		},
		columns: () => state.columns,
		setColumns: (/** @type {ReadonlyArray<string> | null} */ keys) => save({ columns: keys })
	});
}
