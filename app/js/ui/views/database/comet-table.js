// The comets as a table: a grid with a row per comet, of which one is selected, and the columns its owner
// gives for its width, whose headings sort. The arrow keys, Home, End and the page keys move the selection,
// the arrow and the page keys also in a text field over it.
// What the cells say is core/comets/columns.js. INTERNALS.md, How the UI is written.
import { listMove } from '../../../core/input/list.js';
import { el, modifierHeld } from '../../dom.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../core/comets/columns.js').Column} Column */
/** @typedef {import('../../../core/comets/columns.js').FittedColumn} FittedColumn */
/** @typedef {import('../../../core/comets/sort.js').Sort} Sort */

/**
 * @typedef {object} CometTable
 * @property {HTMLElement} element
 * @property {(comets: ReadonlyArray<Comet>, index: number, sort: Readonly<Sort>) => void} show a list in its
 *   sort, with the index to select (-1 for none); onSelect does not run. The same array and index keep the
 *   scroll, and a new list with none to select starts at the top. The values are read again, and so are the
 *   owner's columns
 * @property {(index: number) => void} select selects another row of the list shown, or none for -1; onSelect does
 *   not run
 * @property {() => void} arrange reads the owner's columns again
 * @property {() => void} focus
 * @property {() => void} start the owner is shown: the values are read again as they age
 * @property {() => void} stop the owner is hidden
 */

/**
 * a comet's row, kept while the comet is in memory, so that a sort or a filter only moves it
 * @typedef {object} Row
 * @property {HTMLElement} element
 * @property {number} index its place in the list shown
 * @property {ReadonlyArray<Readonly<Column>>} columns what the cells are of
 * @property {HTMLElement[]} cells
 * @property {Array<number | string | undefined>} values what the cells show
 */

/** how often the values are read again, so that one is shown at most this much longer than it is kept */
const REFRESH_MS = 10_000;

/** the characters the probe measures */
const PROBE = 10;

let ids = 0;

/**
 * @param {object} options
 * @param {string} options.label the table's accessible name
 * @param {import('../../../core/comets/properties.js').ValueAccessor} options.value
 * @param {(room: number) => ReadonlyArray<Readonly<FittedColumn>>} options.columns the columns for a table as
 *   wide as room, characters; the first is the comets' names
 * @param {(comet: Comet, index: number) => void} options.onSelect after the user selects
 * @param {(comet: Comet) => void} options.onActivate a double click on a row, or Enter
 * @param {(column: Readonly<Column>) => void} options.onSort a click on a heading
 * @param {HTMLInputElement} options.field a text field whose arrow and page keys move the selection too; Home
 *   and End are the text's there
 * @returns {CometTable}
 */
export function createCometTable({ label, value, columns, onSelect, onActivate, onSort, field }) {
	const prefix = `comet-table-${++ids}`;
	const headings = el('div', { class: 'comet-table__headings', role: 'row' });
	const body = el('div', { role: 'rowgroup' });
	const table = el('div', { id: prefix, class: 'comet-table__grid', role: 'grid', tabindex: '0', 'aria-label': label }, el('div', { class: 'comet-table__head', role: 'rowgroup' }, headings), body);
	const probe = el('span', { class: 'comet-table__probe', 'aria-hidden': 'true' });
	probe.style.width = `${PROBE}ch`;
	const element = el('div', { class: 'comet-table' }, table, probe);
	for (const [name, value] of [['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-haspopup', 'grid'], ['aria-expanded', 'true'], ['aria-controls', prefix]]) {
		field.setAttribute(name, value);
	}

	/** @type {ReadonlyArray<Comet>} */
	let comets = [];
	/** @type {ReadonlyArray<Readonly<Column>>} the columns that show */
	let shown = [];
	/** @type {ReadonlyArray<{ column: Readonly<Column>, cell: HTMLElement, button: HTMLButtonElement, arrow: HTMLElement }>} their headings */
	let heads = [];
	/** @type {Readonly<Sort> | null} */
	let sort = null;
	let selectedIndex = -1;
	/** @type {WeakMap<Comet, Row>} */
	const rows = new WeakMap();
	/** the rows by their elements @type {WeakMap<Element, Row>} */
	const rowsByElement = new WeakMap();
	/** @type {HTMLElement | null} */
	let selectedRow = null;
	/** @type {ReturnType<typeof setInterval> | null} */
	let timer = null;

	/** @param {Comet} comet */
	function rowOf(comet) {
		let row = rows.get(comet);
		if (!row) {
			row = { element: el('div', { id: `${prefix}-${++ids}`, class: 'comet-table__row', role: 'row', 'aria-selected': 'false' }), index: -1, columns: [], cells: [], values: [] };
			rows.set(comet, row);
			rowsByElement.set(row.element, row);
		}
		return row;
	}

	/**
	 * the comet's values in its row's cells, of which only those that differ are written
	 * @param {Comet} comet
	 */
	function fill(comet) {
		const row = rowOf(comet);
		if (row.columns !== shown) {
			row.columns = shown;
			row.values = [];
			row.cells = shown.map(({ text }, i) => el('div', { role: i === 0 ? 'rowheader' : 'gridcell', class: text ? 'comet-table__cell comet-table__cell--text' : 'comet-table__cell' }));
			row.element.replaceChildren(...row.cells);
		}
		shown.forEach((column, i) => {
			const next = value(comet, column.key);
			if (Object.is(next, row.values[i])) return;
			row.values[i] = next;
			row.cells[i].textContent = column.format(next, comet);
			row.cells[i].classList.toggle('comet-table__cell--muted', column.muted(next));
		});
		return row;
	}

	function refresh() {
		for (const comet of comets) fill(comet);
	}

	function showSort() {
		heads.forEach(({ column, cell, arrow }) => {
			const sorted = column.sort === sort?.property;
			if (sorted) cell.setAttribute('aria-sort', sort?.ascending ? 'ascending' : 'descending');
			else cell.removeAttribute('aria-sort');
			arrow.textContent = sorted ? (sort?.ascending ? '▲' : '▼') : '';
		});
	}

	function buildHeadings() {
		const { activeElement } = document;
		const focused = heads.find(({ button }) => button === activeElement);
		heads = shown.map(column => {
			const arrow = el('span', { class: 'comet-table__arrow', 'aria-hidden': 'true' });
			const button = el('button', { type: 'button', class: 'comet-table__sort', title: column.label }, column.heading, arrow);
			button.addEventListener('click', () => onSort(column));
			return { column, cell: el('div', { role: 'columnheader', class: column.text ? 'comet-table__heading comet-table__heading--text' : 'comet-table__heading' }, button), button, arrow };
		});
		headings.replaceChildren(...heads.map(({ cell }) => cell));
		showSort();
		// the focus stays on the heading it was on, or goes to the table where that one is gone
		if (focused) (heads.find(({ column }) => column === focused.column)?.button ?? table).focus({ preventScroll: true });
	}

	/** the columns for the width the table has; hidden, it has none, and they stay as they are */
	function arrange() {
		const width = element.clientWidth;
		if (width === 0) return;
		const fitted = columns(width * PROBE / probe.getBoundingClientRect().width);
		// in shares of the table's width, so that what is left over goes to each by its width
		table.style.setProperty('--columns', fitted.map(({ width }) => `minmax(0, ${width}fr)`).join(' '));
		if (fitted.length === shown.length && fitted.every(({ column }, i) => column === shown[i])) return;
		shown = fitted.map(({ column }) => column);
		buildHeadings();
		refresh();
	}

	/** @param {number} index */
	function mark(index) {
		selectedRow?.setAttribute('aria-selected', 'false');
		selectedIndex = index;
		const comet = comets[index];
		selectedRow = comet ? rowOf(comet).element : null;
		for (const focused of [table, field]) {
			if (selectedRow) focused.setAttribute('aria-activedescendant', selectedRow.id);
			else focused.removeAttribute('aria-activedescendant');
		}
		selectedRow?.setAttribute('aria-selected', 'true');
		selectedRow?.scrollIntoView({ block: 'nearest' });
	}

	/** the user's choice of a row @param {number} index */
	function choose(index) {
		if (index === selectedIndex) return;
		mark(index);
		onSelect(comets[index], index);
	}

	/** the rows one page of the table holds, under its headings */
	function pageSize() {
		const room = element.clientHeight - headings.offsetHeight;
		return Math.max(1, Math.floor(room / (selectedRow ?? /** @type {HTMLElement} */ (body.firstElementChild)).offsetHeight) - 1);
	}

	/**
	 * moves the selection, if the key is one that does
	 * @param {KeyboardEvent} event
	 * @returns {boolean}
	 */
	function move(event) {
		if (comets.length === 0) return false;
		const next = listMove(event.key, { index: selectedIndex, count: comets.length, page: pageSize() });
		if (next === null) return false;
		event.preventDefault();
		choose(next);
		return true;
	}

	/** @param {Event} event */
	function rowAt(event) {
		const row = /** @type {Element} */ (event.target).closest('.comet-table__row');
		return row && rowsByElement.get(row);
	}

	body.addEventListener('click', event => {
		const row = rowAt(event);
		if (row) choose(row.index);
	});
	body.addEventListener('dblclick', event => {
		const row = rowAt(event);
		if (row) onActivate(comets[row.index]);
	});
	// a text its column cuts off shows whole in a tooltip
	body.addEventListener('pointerover', event => {
		const cell = /** @type {HTMLElement} */ (event.target).closest('.comet-table__cell');
		if (!(cell instanceof HTMLElement)) return;
		if (cell.scrollWidth > cell.clientWidth) cell.title = cell.textContent ?? '';
		else cell.removeAttribute('title');
	});
	table.addEventListener('keydown', event => {
		// a heading's keys are its own
		if (event.target !== table || event.altKey || event.ctrlKey || event.metaKey) return;
		if (move(event) || event.key !== 'Enter' || comets.length === 0) return;
		event.preventDefault();
		// once: the field's Enter may be held still, which gave the table the focus
		if (selectedIndex >= 0 && !event.repeat) onActivate(comets[selectedIndex]);
	});
	field.addEventListener('keydown', event => {
		// with Shift they select text, and while a text is composed they are its own
		if (!modifierHeld(event) && !event.isComposing && event.key !== 'Home' && event.key !== 'End') move(event);
	});
	new ResizeObserver(arrange).observe(element);

	return Object.freeze({
		element,
		show(/** @type {ReadonlyArray<Comet>} */ list, /** @type {number} */ index, /** @type {Readonly<Sort>} */ next) {
			sort = next;
			arrange();
			showSort();
			if (list === comets) {
				refresh();
				if (index !== selectedIndex) mark(index);
				return;
			}
			comets = list;
			const fragment = document.createDocumentFragment();
			comets.forEach((comet, i) => {
				const row = fill(comet);
				row.index = i;
				fragment.append(row.element);
			});
			body.replaceChildren(fragment);
			if (index < 0) element.scrollTop = 0;
			mark(index);
		},
		select(/** @type {number} */ index) {
			if (index !== selectedIndex) mark(index);
		},
		arrange,
		focus: () => table.focus({ preventScroll: true }),
		start() {
			timer ??= setInterval(() => {
				if (document.visibilityState === 'visible') refresh();
			}, REFRESH_MS);
		},
		stop() {
			if (timer !== null) clearInterval(timer);
			timer = null;
		}
	});
}
