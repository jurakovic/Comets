// The orbit viewer's toolbox (`Controls/Toolbox`): its panels, each of which shows the viewer's state
// and changes it as the user works its controls. What each change does is core/orbit/viewer.js and
// core/orbit/simulation.js. INTERNALS.md, How the UI is written.
import { checkedNumber } from '../../../core/input/number.js';
import { DATE_CONDITIONS } from '../../../core/orbit/date-filter.js';
import { EXTENT_RANGE } from '../../../core/orbit/grid.js';
import { IMAGE_ACTIONS } from '../../../core/orbit/image.js';
import { play, setStep, stepOnce, stop } from '../../../core/orbit/simulation.js';
import { SIMULATION_STEPS } from '../../../core/orbit/steps.js';
import {
	canMark, clearMarks, perihelionOf, selectComet, setDate, setDateLimit, setExtent, setList, setMultiple, setOption, sortList, toggleMark
} from '../../../core/orbit/viewer.js';
import { instantToJd } from '../../../core/time/julian.js';
import { check, createCheckedNumber } from '../../components/checked-number.js';
import { createDatePicker } from '../../components/date-picker.js';
import { createFilterDialog } from '../../components/filter-dialog.js';
import { createNumberField } from '../../components/number-field.js';
import { createSortMenu } from '../../components/sort-menu.js';
import { el } from '../../dom.js';
import { displayControls } from './display-controls.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../core/orbit/viewer.js').ViewerState} ViewerState */

/**
 * @typedef {object} Toolbox
 * @property {HTMLElement} element
 * @property {(state: ViewerState) => void} show
 * @property {() => void} close closes the Filter dialog, the date editor or the menu open over it,
 *   if one is
 * @property {() => void} filter opens the Filter dialog, as its button does
 * @property {() => void} editDate opens the date editor, as the date's button does
 */

/**
 * what a panel's controls are given
 * @typedef {object} ToolboxOptions
 * @property {(next: (state: ViewerState) => ViewerState) => void} change makes a change to the state
 *   and shows the state after it, before it returns
 * @property {(format: Readonly<import('../../../core/format/images.js').ImageFormat>) => void} saveImage
 *   the picture that shows
 * @property {() => ReadonlyArray<Comet>} database the main collection, as it is now
 * @property {import('../../../core/comets/properties.js').ValueAccessor} value
 * @property {() => number} now
 * @property {() => string} timeZone
 * @property {(key: string) => boolean} offers whether a property is offered to filter by, and to sort by
 */

/**
 * a panel's controls
 * @typedef {object} PanelControls
 * @property {ReadonlyArray<HTMLElement>} content
 * @property {(state: ViewerState) => void} [show] none where the controls hold all they show
 * @property {() => void} [close]
 * @property {() => void} [filter] the Toolbox's, of the panel with that dialog, as is editDate
 * @property {() => void} [editDate]
 */

/** the panels, in their order; all but Display start open */
const PANELS = Object.freeze(/** @type {{ title: string, collapsed?: boolean, controls: (options: ToolboxOptions) => PanelControls }[]} */ ([
	{ title: 'Comet', controls: cometControls },
	{ title: 'Mode', controls: modeControls },
	{ title: 'Display', collapsed: true, controls: displayControls },
	{ title: 'Date and time', controls: dateControls },
	{ title: 'Simulation', controls: simulationControls },
	{ title: 'Filter on date', controls: dateFilterControls },
	{ title: 'Info labels', controls: infoControls },
	{ title: 'Misc.', controls: miscControls }
]));

/**
 * @param {ToolboxOptions} options
 * @returns {Toolbox}
 */
export function createToolbox(options) {
	const panels = PANELS.map(({ title, collapsed = false, controls }) => {
		const { content, ...rest } = controls(options);
		const element = el('details', { class: 'orbit-toolbox__panel', open: !collapsed },
			el('summary', { class: 'orbit-toolbox__title' }, title),
			el('div', { class: 'orbit-toolbox__controls', role: 'group', 'aria-label': title }, ...content));
		return { element, ...rest };
	});
	return Object.freeze({
		element: el('div', { class: 'orbit-toolbox', role: 'group', 'aria-label': 'Toolbox' }, ...panels.map(({ element }) => element)),
		show(/** @type {ViewerState} */ state) {
			for (const { show } of panels) show?.(state);
		},
		close() {
			for (const { close } of panels) close?.();
		},
		filter() {
			for (const { filter } of panels) filter?.();
		},
		editDate() {
			for (const { editDate } of panels) editDate?.();
		}
	});
}

/** @param {...(Node | string)} children side by side where they fit */
const row = (...children) => el('div', { class: 'orbit-toolbox__row' }, ...children);

/**
 * a checkbox that switches an option of the viewer
 * @param {string} label
 * @param {keyof import('../../../core/orbit/viewer.js').ViewerOptions} option
 * @param {ToolboxOptions['change']} change
 */
function optionCheck(label, option, change) {
	const { element, input } = check(label);
	input.addEventListener('change', () => change(state => setOption(state, option, input.checked)));
	return { element, input, show: (/** @type {ViewerState} */ state) => { input.checked = state[option]; } };
}

/**
 * the viewer's comets, Filter over the whole database, the list's sort, the marks, and the selected
 * comet's own Orbit, Label and Marker
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function cometControls({ change, database, value, now, timeZone, offers }) {
	const select = el('select', { class: 'orbit-toolbox__select', 'aria-label': 'Comet' });
	const filterButton = el('button', { type: 'button', class: 'button', 'aria-haspopup': 'dialog' }, 'Filter');
	const markButton = el('button', { type: 'button', class: 'button' }, 'Mark');
	const clearButton = el('button', { type: 'button', class: 'button' }, 'Clear marks');
	const options = [
		optionCheck('Orbit', 'selectedOrbit', change), optionCheck('Label', 'selectedLabel', change), optionCheck('Marker', 'selectedMarker', change)
	];
	/** the state shown @type {ViewerState} */
	let current;
	/** the state before Filter opened, whose comet and centre each list it gives keeps @type {ViewerState} */
	let filteredFrom;
	/** whether the simulation goes on once Filter closes: it stops while Filter is open */
	let resumes = false;
	/** @type {ReadonlyArray<Comet> | null} the comets the entries show */
	let listed = null;
	const filter = createFilterDialog({
		list: () => current.list,
		database,
		value,
		now,
		timeZone,
		offers,
		onList: list => change(state => setList(state, list, filteredFrom, value, instantToJd(now()))),
		onClose() {
			if (resumes) change(state => play(state));
		}
	});
	const sortMenu = createSortMenu({ sort: () => current.list.sort, onSort: sort => change(state => sortList(state, sort, value)), offers });

	select.addEventListener('change', () => change(state => selectComet(state, state.list.comets[select.selectedIndex] ?? null)));
	function openFilter() {
		resumes = current.playing;
		if (resumes) change(stop);
		filteredFrom = current;
		filter.open();
	}
	filterButton.addEventListener('click', openFilter);
	markButton.addEventListener('click', () => change(toggleMark));
	clearButton.addEventListener('click', () => change(clearMarks));

	return {
		content: [select, row(filterButton, sortMenu.element), row(markButton, clearButton), row(...options.map(({ element }) => element))],
		show(state) {
			current = state;
			const { list: { comets }, selected, marked } = state;
			if (comets !== listed) {
				listed = comets;
				select.replaceChildren(...comets.map(({ full }) => el('option', {}, full)));
			}
			select.disabled = comets.length === 0;
			select.selectedIndex = selected ? comets.indexOf(selected) : -1;
			filter.count();
			markButton.disabled = !canMark(state);
			markButton.setAttribute('aria-pressed', String(selected !== null && marked.has(selected)));
			clearButton.disabled = marked.size === 0;
			for (const option of options) option.show(state);
		},
		close() {
			filter.close();
			sortMenu.close();
		},
		filter: openFilter
	};
}

/**
 * Single or Multiple
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function modeControls({ change }) {
	const [single, multiple] = ['Single', 'Multiple'].map(label => check(label, { type: 'radio', name: 'orbit-mode' }));
	for (const { input } of [single, multiple]) input.addEventListener('change', () => change(state => setMultiple(state, multiple.input.checked)));
	return {
		content: [row(single.element, multiple.element)],
		show(state) {
			single.input.checked = !state.multiple;
			multiple.input.checked = state.multiple;
		}
	};
}

/**
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function dateControls({ change, now, timeZone }) {
	const picker = createDatePicker({ value: now(), now, timeZone, label: 'Date', onChange: instant => change(state => setDate(state, instant)) });
	return {
		content: [picker.element],
		show(state) {
			// the picker holds the date it was given, which the viewer may have clamped
			if (picker.value() !== state.date) picker.setValue(state.date);
			picker.setPerihelionDate(perihelionOf(state));
		},
		close: picker.close,
		editDate: picker.edit
	};
}

/**
 * the buttons, as the desktop draws them, each with its name, its change, and for the two that play the
 * way they do
 * @type {ReadonlyArray<{ text: string, name: string, next: (state: ViewerState) => ViewerState, forward?: boolean }>}
 */
const SIMULATION_BUTTONS = Object.freeze([
	{ text: '<<', name: 'Play backward', next: state => play(state, false), forward: false },
	{ text: '|<', name: 'Step back', next: state => stepOnce(state, false) },
	{ text: '||', name: 'Stop', next: stop },
	{ text: '>|', name: 'Step forward', next: state => stepOnce(state, true) },
	{ text: '>>', name: 'Play forward', next: state => play(state, true), forward: true }
]);

/**
 * the buttons, of which the one the simulation plays by is pressed, and the step menu
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function simulationControls({ change }) {
	const buttons = SIMULATION_BUTTONS.map(({ text, name, next, forward }) => {
		const button = el('button', { type: 'button', class: 'button', 'aria-label': name, title: name }, text);
		button.addEventListener('click', () => change(next));
		return { button, forward };
	});
	const step = el('select', { class: 'orbit-toolbox__select', 'aria-label': 'Step' },
		...SIMULATION_STEPS.map(({ label }) => el('option', { value: label }, label)));
	step.addEventListener('change', () => change(state => setStep(state, SIMULATION_STEPS[step.selectedIndex])));
	return {
		content: [row(...buttons.map(({ button }) => button)), step],
		show(state) {
			for (const { button, forward } of buttons) {
				if (forward !== undefined) button.setAttribute('aria-pressed', String(state.playing && state.forward === forward));
			}
			step.value = state.step.label;
		}
	};
}

/**
 * each condition with its checkbox, and Show in weak color
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function dateFilterControls({ change }) {
	const weak = optionCheck('Show in weak color', 'weak', change);
	const limits = DATE_CONDITIONS.map(({ key, label, range }) => {
		const number = createCheckedNumber({
			label,
			range,
			onChange() {
				const { checked, text } = number.value();
				change(state => setDateLimit(state, key, checkedNumber(checked, text)));
			}
		});
		return number.element;
	});
	// the limits hold what the user typed, which nothing else changes
	return { content: [...limits, weak.element], show: weak.show };
}

/**
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function infoControls({ change }) {
	const options = [optionCheck('Magnitude and distances', 'showDistances', change), optionCheck('Date and Time', 'showDate', change)];
	return {
		content: options.map(({ element }) => element),
		show(state) {
			for (const option of options) option.show(state);
		}
	};
}

/**
 * the axes, their labels, which need them, and the grid, with the extent, applied on Enter and as its
 * field loses the focus; and Save image, in either format
 * @param {ToolboxOptions} options
 * @returns {PanelControls}
 */
function miscControls({ change, saveImage }) {
	const axes = optionCheck('Show axes', 'axes', change);
	const labels = optionCheck('Show axes labels', 'axesLabels', change);
	const grid = optionCheck('Show grid', 'grid', change);
	// a larger number is typed as it is, and clamped as it is applied
	const field = createNumberField({ range: EXTENT_RANGE, markOutOfRange: true, className: 'orbit-toolbox__extent' });
	const saves = IMAGE_ACTIONS.map(({ label, format }) => {
		const button = el('button', { type: 'button', class: 'button' }, label);
		button.addEventListener('click', () => saveImage(format));
		return button;
	});
	let extent = NaN;

	function apply() {
		change(state => setExtent(state, field.text()));
		// the extent there is, where the text's was clamped or ignored
		field.setText(String(extent));
	}

	field.element.addEventListener('blur', apply);
	field.element.addEventListener('keydown', event => {
		if (event.key === 'Enter') apply();
	});
	return {
		content: [axes.element, labels.element, grid.element, el('label', { class: 'orbit-toolbox__field' }, 'Extent', field.element), row(...saves)],
		show(state) {
			for (const option of [axes, labels, grid]) option.show(state);
			labels.input.disabled = !state.axes;
			// only a new extent, so that no other change takes away what is being typed
			if (state.extent === extent) return;
			extent = state.extent;
			field.setText(String(extent));
		}
	};
}
