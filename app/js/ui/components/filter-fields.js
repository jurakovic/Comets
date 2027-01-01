// The controls one filter is edited with, in a row of the filters panel and in the Database view's filter
// editor: the property, the compare, the editor of the property's type (a text field, a number field or a
// date picker, each keeping its own value) and the unit. What an edit does is core/input/filter-draft.js.
import { COMPARES_BY_TYPE } from '../../core/comets/compares.js';
import { PROPERTIES, property } from '../../core/comets/properties.js';
import { el } from '../dom.js';
import { createDatePicker } from './date-picker.js';
import { createNumberField } from './number-field.js';

/** @typedef {import('../../core/input/filter-draft.js').FilterDraft} FilterDraft */
/** @typedef {import('../../core/input/filter-draft.js').FilterEdit} FilterEdit */

/**
 * the controls, which their owner lays out
 * @typedef {object} FilterFields
 * @property {HTMLSelectElement} property
 * @property {HTMLSelectElement} compare
 * @property {HTMLElement} value holds the editors, of which one shows
 * @property {HTMLElement} unit
 * @property {(draft: Readonly<FilterDraft>) => void} show a filter as the owner sets it
 * @property {(draft: Readonly<FilterDraft>) => void} sync what an edit leads to: the properties, the
 *   compares, the editor shown and the unit, but not the editors' values, which the user types
 * @property {(messageId: string | null) => void} invalid marks the value as in error, as a message says; null unmarks it
 * @property {() => void} focus the value
 * @property {() => void} close closes the date editor, as Cancel does, or the date presets, if one is open
 */

/** a number field's range while the property is not a number */
const NO_RANGE = Object.freeze({ min: 0, max: 0, decimals: 0 });

/**
 * @param {object} options
 * @param {() => number} options.now for the date picker's presets
 * @param {() => string} options.timeZone the date picker's local time
 * @param {(key: string) => boolean} options.offers whether a property is offered to filter by; the one the
 *   filter has is there all the same
 * @param {(edit: Readonly<FilterEdit>) => void} options.onEdit
 * @param {HTMLElement} [options.host] the popover they are in, as the date picker needs it
 * @returns {FilterFields}
 */
export function createFilterFields({ now, timeZone, offers, onEdit, host }) {
	const propertySelect = el('select', { class: 'filter-fields__property', 'aria-label': 'Property' });
	const compareSelect = el('select', { class: 'filter-fields__compare', 'aria-label': 'Compare' });
	const text = el('input', { type: 'text', class: 'text-field filter-fields__text', 'aria-label': 'Value', autocomplete: 'off' });
	const number = createNumberField({ range: NO_RANGE, label: 'Value', className: 'filter-fields__number', onInput: number => onEdit({ number }) });
	const date = createDatePicker({ value: now(), now, timeZone, label: 'Value', host, onChange: date => onEdit({ date }) });
	const unit = el('span', { class: 'filter-fields__unit' });
	/** @type {Readonly<Record<import('../../core/comets/properties.js').PropertyType, HTMLElement>>} */
	const editors = { string: text, number: number.element, date: date.element };
	/** the properties the menu holds, by their keys */
	let shownProperties = '';
	/** @type {string | null} the type whose compares the menu holds */
	let shownType = null;

	propertySelect.addEventListener('change', () => onEdit({ property: propertySelect.value }));
	compareSelect.addEventListener('change', () => onEdit({ compare: compareSelect.value }));
	text.addEventListener('input', () => onEdit({ text: text.value }));

	/** the editor of the property's type */
	const shownEditor = () => editors[property(propertySelect.value).type];

	/** @param {Readonly<FilterDraft>} draft */
	function sync({ property: key, compare }) {
		const { type, unit: unitText, input } = property(key);
		const offered = PROPERTIES.filter(p => offers(p.key) || p.key === key);
		const keys = offered.map(p => p.key).join();
		if (keys !== shownProperties) {
			propertySelect.replaceChildren(...offered.map(p => el('option', { value: p.key }, p.label)));
			shownProperties = keys;
		}
		propertySelect.value = key;
		if (type !== shownType) {
			compareSelect.replaceChildren(...COMPARES_BY_TYPE[type].map(c => el('option', { value: c.key }, c.label)));
			shownType = type;
		}
		compareSelect.value = compare;
		for (const [kind, editor] of Object.entries(editors)) editor.hidden = kind !== type;
		if (input) number.setRange(input);
		unit.textContent = unitText;
	}

	return Object.freeze({
		property: propertySelect,
		compare: compareSelect,
		value: el('div', { class: 'filter-fields__value' }, text, number.element, date.element),
		unit,
		show(/** @type {Readonly<FilterDraft>} */ draft) {
			text.value = draft.text;
			number.setText(draft.number);
			date.setValue(draft.date);
			sync(draft);
		},
		sync,
		invalid(/** @type {string | null} */ messageId) {
			for (const field of [text, number.element]) {
				field.removeAttribute('aria-invalid');
				field.removeAttribute('aria-describedby');
			}
			if (messageId === null) return;
			shownEditor().setAttribute('aria-invalid', 'true');
			shownEditor().setAttribute('aria-describedby', messageId);
		},
		focus() {
			const editor = shownEditor();
			(editor.matches('input') ? editor : editor.querySelector('button'))?.focus();
		},
		close: date.close
	});
}
