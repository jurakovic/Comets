// A checkbox or radio button with its label, and a number that counts only while its checkbox is
// checked, which typing checks (core/input/number.js). INTERNALS.md, How the UI is written.
import { typedNumber } from '../../core/input/number.js';
import { el } from '../dom.js';
import { createNumberField } from './number-field.js';

/** @typedef {import('../../core/input/number.js').NumberRange} NumberRange */

/**
 * @typedef {object} CheckedNumber
 * @property {HTMLElement} element the checkbox, then the field
 * @property {HTMLInputElement} control the field
 * @property {() => Readonly<{ checked: boolean, text: string }>} value
 * @property {(value: Readonly<{ checked: boolean, text: string }>) => void} setValue as the owner
 *   sets it: no onChange
 */

/**
 * a checkbox or radio button with its label after it
 * @param {string} label
 * @param {Record<string, string>} [attributes]
 * @returns {{ element: HTMLElement, input: HTMLInputElement }}
 */
export function check(label, attributes = { type: 'checkbox' }) {
	const input = el('input', { class: 'check__box', ...attributes });
	return { input, element: el('label', { class: 'check' }, input, label) };
}

/**
 * @param {object} options
 * @param {string} options.label the checkbox's, which names the field too
 * @param {Readonly<NumberRange>} options.range
 * @param {() => void} options.onChange after each change the user makes to either
 * @returns {CheckedNumber}
 */
export function createCheckedNumber({ label, range, onChange }) {
	const box = check(label);
	const field = createNumberField({
		range, label, className: 'checked-number__field',
		onInput: text => {
			box.input.checked = typedNumber(text).checked;
			onChange();
		}
	});
	box.input.addEventListener('change', () => onChange());
	return Object.freeze({
		element: el('div', { class: 'checked-number' }, box.element, field.element),
		control: field.element,
		value: () => ({ checked: box.input.checked, text: field.text() }),
		setValue(/** @type {Readonly<{ checked: boolean, text: string }>} */ { checked, text }) {
			box.input.checked = checked;
			field.setText(text);
		}
	});
}
