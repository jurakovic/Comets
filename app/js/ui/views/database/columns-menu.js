// The Columns menu of the comet table: a checkbox for each column but the comets' names, and Default. What
// a choice makes of the columns is core/comets/columns.js. INTERNALS.md, How the UI is written.
import { COLUMN_CHOICES, toggleColumn } from '../../../core/comets/columns.js';
import { property } from '../../../core/comets/properties.js';
import { createMenu } from '../../components/menu.js';

/** @typedef {import('../../components/menu.js').MenuEntry} MenuEntry */

/**
 * @param {object} options
 * @param {() => ReadonlyArray<string>} options.chosen the keys of the columns chosen, as they are
 * @param {(key: string) => boolean} options.offers whether the location gives a property; a column of one it
 *   does not can't be chosen
 * @param {string} options.settingsRoute where the location is set
 * @param {(keys: ReadonlyArray<string> | null) => void} options.onChoose null for Default
 * @returns {import('../../components/menu.js').Menu}
 */
export function createColumnsMenu({ chosen, offers, settingsRoute, onChoose }) {
	return createMenu({
		label: 'Columns',
		name: 'Columns',
		entries: () => [
			...COLUMN_CHOICES.flatMap(({ key, heading }) => {
				const offered = offers(key);
				/** @type {MenuEntry[]} */
				const entries = [{ label: property(key).label, checkbox: chosen().includes(key), disabled: !offered, run: () => onChoose(toggleColumn(chosen(), key)) }];
				if (!offered) entries.push({ label: `${heading} needs your location`, href: settingsRoute });
				return entries;
			}),
			{ separator: /** @type {const} */ (true) },
			{ label: 'Default', run: () => onChoose(null) }
		]
	});
}
