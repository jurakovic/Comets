// The Database view's search: a field that narrows the table to the comets a name finds, as it is typed.
// The arrow and page keys in it are the table's (comet-table.js); Enter goes there, and Esc clears it.
// INTERNALS.md, How the UI is written.
import { el } from '../../dom.js';

/** what the field is for, as its name and while it is empty */
const LABEL = 'Find a comet';

/**
 * @typedef {object} CometSearch
 * @property {HTMLElement} element
 * @property {HTMLInputElement} field
 * @property {() => string} text
 * @property {() => void} clear as the owner clears it: no onSearch
 * @property {(disabled: boolean) => void} setDisabled
 * @property {() => void} focus with its text selected, which what is typed next takes the place of
 */

/**
 * @param {object} options
 * @param {() => void} options.onSearch after each change of the text the user makes
 * @param {() => void} options.onEnter
 * @returns {CometSearch}
 */
export function createCometSearch({ onSearch, onEnter }) {
	const field = el('input', {
		type: 'search', class: 'text-field comet-search__field', placeholder: LABEL, 'aria-label': LABEL,
		'aria-keyshortcuts': '/', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search'
	});
	const element = el('div', { class: 'comet-search', role: 'search' },
		field, el('kbd', { class: 'comet-search__key', 'aria-hidden': 'true' }, '/'));

	field.addEventListener('input', onSearch);
	field.addEventListener('keydown', event => {
		// while a text is composed they are its own
		if (event.isComposing) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			onEnter();
		} else if (event.key === 'Escape' && field.value !== '') {
			event.preventDefault();
			field.value = '';
			onSearch();
		}
	});

	return Object.freeze({
		element,
		field,
		text: () => field.value,
		clear() { field.value = ''; },
		setDisabled(/** @type {boolean} */ disabled) { field.disabled = disabled; },
		focus() {
			field.focus();
			field.select();
		}
	});
}
