// The controls of the toolbox's Display panel (`DisplayControl`): for the Sun, the planets and the
// comets, whose orbits and labels show, and which one the camera is centred on.
// INTERNALS.md, How the UI is written.
import { DISPLAY_OBJECTS, setCenter, setDefaultDisplay, setShown } from '../../../core/orbit/viewer.js';
import { el } from '../../dom.js';

/** @typedef {import('../../../core/orbit/center.js').CenterObject} CenterObject */
/** @typedef {import('../../../core/orbit/viewer.js').ViewerState} ViewerState */

/** the columns, each headed by its first letter: S M V E M J S U N C @type {ReadonlyArray<CenterObject>} */
const COLUMNS = Object.freeze([/** @type {const} */ ('Sun'), ...DISPLAY_OBJECTS]);

/** @param {CenterObject} object */
const nameOf = object => object === 'Comet' ? 'Comets' : object;

/** the rows of checkboxes; the Sun has none */
const ROWS = Object.freeze(/** @type {const} */ ([
	{ key: 'orbits', label: 'Orbit', all: 'Orbits' },
	{ key: 'labels', label: 'Label', all: 'Labels' }
]));

/**
 * @param {import('./toolbox.js').ToolboxOptions} options
 * @returns {import('./toolbox.js').PanelControls}
 */
export function displayControls({ change }) {
	/**
	 * @param {string} row
	 * @param {CenterObject} object
	 * @param {Record<string, string>} attributes
	 */
	const input = (row, object, attributes) =>
		el('input', { class: 'check__box', 'aria-label': `${row} ${nameOf(object)}`, title: nameOf(object), ...attributes });

	const rows = ROWS.map(({ key, label, all }) => {
		const boxes = new Map(DISPLAY_OBJECTS.map(object => [object, input(label, object, { type: 'checkbox' })]));
		for (const [object, box] of boxes) box.addEventListener('change', () => change(state => setShown(state, key, [object], box.checked)));
		const buttons = [{ text: 'All', on: true }, { text: 'None', on: false }].map(({ text, on }) => {
			const button = el('button', { type: 'button', class: 'button' }, text);
			button.addEventListener('click', () => change(state => setShown(state, key, DISPLAY_OBJECTS, on)));
			return button;
		});
		return {
			cells: el('tr', {}, el('th', { scope: 'row' }, label), el('td'), ...[...boxes.values()].map(box => el('td', {}, box))),
			buttons: el('div', { class: 'orbit-display__all', role: 'group', 'aria-label': all }, el('span', { 'aria-hidden': 'true' }, all), ...buttons),
			show(/** @type {ViewerState} */ state) {
				for (const [object, box] of boxes) box.checked = state[key].has(object);
			}
		};
	});
	const centers = new Map(COLUMNS.map(object => [object, input('Center', object, { type: 'radio', name: 'orbit-center' })]));
	for (const [object, radio] of centers) radio.addEventListener('change', () => change(state => setCenter(state, object)));

	const defaults = el('button', { type: 'button', class: 'button' }, 'Default');
	const everything = el('button', { type: 'button', class: 'button' }, 'All');
	defaults.addEventListener('click', () => change(setDefaultDisplay));
	everything.addEventListener('click', () => change(state => ROWS.reduce((next, { key }) => setShown(next, key, DISPLAY_OBJECTS, true), state)));

	return {
		content: [
			el('table', { class: 'orbit-display' },
				el('thead', {}, el('tr', {}, el('td'), ...COLUMNS.map(object => el('th', { scope: 'col' }, el('abbr', { title: nameOf(object) }, object[0]))))),
				el('tbody', {}, ...rows.map(({ cells }) => cells),
					el('tr', {}, el('th', { scope: 'row' }, 'Center'), ...[...centers.values()].map(radio => el('td', {}, radio))))),
			...rows.map(({ buttons }) => buttons),
			el('div', { class: 'orbit-toolbox__row' }, defaults, everything)
		],
		show(state) {
			for (const { show } of rows) show(state);
			for (const [object, radio] of centers) radio.checked = object === state.center.object;
		}
	};
}
