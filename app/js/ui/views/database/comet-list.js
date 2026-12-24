// The list of comets by their full names: a listbox whose selection the arrow keys, Home, End and
// the page keys move, in the list or in a text field over it. INTERNALS.md, Views.
import { el } from '../../dom.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */

/**
 * @typedef {object} CometList
 * @property {HTMLElement} element
 * @property {(comets: ReadonlyArray<Comet>, index: number) => void} show a list, with the index to
 *   select (-1 for none); onSelect does not run. The same array keeps its entries and their scroll
 * @property {() => number} index the selected index, -1 for none
 * @property {() => Comet | null} selected
 */

let ids = 0;

/**
 * @param {object} options
 * @param {string} options.label the list's accessible name
 * @param {(comet: Comet | null, index: number) => void} options.onSelect after the user selects
 * @param {(comet: Comet) => void} [options.onActivate] a double click on an entry
 * @param {HTMLInputElement} [options.field] a text field that has the focus in place of the list, and
 *   whose arrow and page keys move the selection; Home and End are the text's there
 * @returns {CometList}
 */
export function createCometList({ label, onSelect, onActivate, field }) {
	const prefix = `comet-list-${++ids}`;
	const element = el('ul', { id: prefix, class: 'comet-list', role: 'listbox', tabindex: field ? undefined : '0', 'aria-label': label });
	/** what has the focus while the keys move the selection @type {HTMLElement} */
	const focused = field ?? element;
	if (field) {
		for (const [name, value] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-expanded', 'true'], ['aria-controls', prefix]]) {
			field.setAttribute(name, value);
		}
		// a press on an entry leaves the focus in the field
		element.addEventListener('mousedown', event => event.preventDefault());
	}
	/** @type {ReadonlyArray<Comet>} */
	let comets = [];
	let selectedIndex = -1;

	/** @param {number} index */
	const optionAt = index => /** @type {HTMLElement | undefined} */ (element.children[index]);

	/** @param {number} index */
	function mark(index) {
		optionAt(selectedIndex)?.setAttribute('aria-selected', 'false');
		selectedIndex = index;
		const option = optionAt(index);
		if (option) {
			option.setAttribute('aria-selected', 'true');
			focused.setAttribute('aria-activedescendant', option.id);
			option.scrollIntoView({ block: 'nearest' });
		} else {
			focused.removeAttribute('aria-activedescendant');
		}
	}

	/** @param {number} index */
	function select(index) {
		if (comets.length === 0) return;
		const next = Math.min(Math.max(index, 0), comets.length - 1);
		if (next === selectedIndex) return;
		mark(next);
		onSelect(comets[next], next);
	}

	/** the entries one page of the list holds */
	function pageSize() {
		const first = optionAt(0);
		return first ? Math.max(1, Math.floor(element.clientHeight / first.offsetHeight) - 1) : 10;
	}

	element.addEventListener('click', event => {
		const option = /** @type {HTMLElement} */ (event.target).closest('[role="option"]');
		if (option) select(Number(/** @type {HTMLElement} */ (option).dataset.index));
	});
	element.addEventListener('dblclick', event => {
		const option = /** @type {HTMLElement} */ (event.target).closest('[role="option"]');
		if (option && onActivate) onActivate(comets[Number(/** @type {HTMLElement} */ (option).dataset.index)]);
	});
	focused.addEventListener('keydown', event => {
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		// with Shift they select text, and while a text is composed they are its own
		if (field && (event.shiftKey || event.isComposing)) return;
		/** @type {Record<string, () => number>} */
		const moves = {
			ArrowDown: () => selectedIndex + 1,
			ArrowUp: () => Math.max(0, selectedIndex - 1),
			PageDown: () => selectedIndex + pageSize(),
			PageUp: () => selectedIndex - pageSize(),
			...(field ? {} : { Home: () => 0, End: () => comets.length - 1 })
		};
		const move = moves[event.key];
		if (!move) return;
		event.preventDefault();
		select(move());
	});

	return Object.freeze({
		element,
		show(/** @type {ReadonlyArray<Comet>} */ list, /** @type {number} */ index) {
			if (list === comets && index === selectedIndex) return;
			if (list !== comets) {
				comets = list;
				const fragment = document.createDocumentFragment();
				list.forEach((comet, i) => {
					fragment.append(el('li', { id: `${prefix}-${i}`, class: 'comet-list__option', role: 'option', 'aria-selected': 'false', 'data-index': i }, comet.full));
				});
				element.replaceChildren(fragment);
				selectedIndex = -1;
			}
			mark(index);
		},
		index: () => selectedIndex,
		selected: () => comets[selectedIndex] ?? null
	});
}
