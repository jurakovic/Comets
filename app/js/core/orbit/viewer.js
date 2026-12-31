// The orbit viewer's state, everything its toolbox shows and its scene is drawn from, and the changes
// the user makes to it, each a new state.
import { PLANETS } from '../astro/planets.js';
import { findComet, rebindSelection } from '../comets/selection.js';
import { pickerListOver, sortPickerList } from '../input/comet-picker.js';
import { numberOf } from '../input/number.js';
import { startOfDay } from '../time/calendar.js';
import { jdToInstant } from '../time/julian.js';
import { clampToRange } from '../time/range.js';
import { OPENING_CAMERA } from './camera.js';
import { centerOn, centerOnComet, rebindCenter, SUN_CENTER } from './center.js';
import { NO_DATE_FILTER } from './date-filter.js';
import { EXTENT_RANGE } from './grid.js';
import { simulationStep } from './steps.js';

/** @typedef {import('../comets/comet.js').Comet} Comet */
/** @typedef {import('../comets/properties.js').ValueAccessor} ValueAccessor */
/** @typedef {import('../input/comet-picker.js').PickerList} PickerList */
/** @typedef {import('./center.js').Center} Center */
/** @typedef {import('./orbits.js').DisplayObject} DisplayObject */

/**
 * what a checkbox of the toolbox switches on its own
 * @typedef {object} ViewerOptions
 * @property {boolean} selectedOrbit the selected comet's Orbit
 * @property {boolean} selectedLabel its Label
 * @property {boolean} selectedMarker its Marker
 * @property {boolean} weak whether comets that fail the date filter show in the weak colour
 * @property {boolean} showDistances the info texts' magnitude and distances
 * @property {boolean} showDate the info texts' date
 * @property {boolean} axes
 * @property {boolean} axesLabels which show only with the axes
 * @property {boolean} grid
 */

/**
 * @typedef {object} ViewerFields
 * @property {Readonly<PickerList>} list the viewer's own comets, apart from the app-wide selection
 * @property {boolean} multiple whether the whole list is shown, not only the selected comet
 * @property {ReadonlyArray<Comet>} comets the comets loaded: the list's in multiple mode, the selected
 *   one alone in single mode, or none
 * @property {Comet | null} selected one of the list
 * @property {ReadonlySet<Comet>} marked of the list, in multiple mode only
 * @property {number} date the one that shows, UTC milliseconds, within the date range
 * @property {import('./camera.js').Camera} camera
 * @property {Center} center
 * @property {ReadonlySet<DisplayObject>} orbits what is switched on in the Orbit row
 * @property {ReadonlySet<DisplayObject>} labels what is switched on in the Label row
 * @property {import('./date-filter.js').DateFilter} filter
 * @property {number} extent AU, of the axes and the grid
 * @property {import('./steps.js').SimulationStep} step the simulation's, and the single steps'
 * @property {boolean} playing whether the simulation moves the date
 * @property {boolean} forward which way it does, or will
 * @property {number | null} clock the simulation's own, UTC milliseconds, within the date range, which
 *   the scene is drawn at (sceneDate) while the date shows it rounded; null once the date is set
 */

/** @typedef {Readonly<ViewerFields & ViewerOptions>} ViewerState */

/** what an orbit or a label is switched on for, in the toolbox's order @type {ReadonlyArray<DisplayObject>} */
export const DISPLAY_OBJECTS = Object.freeze([...PLANETS, /** @type {const} */ ('Comet')]);

/** the orbits, the labels and the centre the viewer opens with, which Default goes back to */
const OPENING_DISPLAY = Object.freeze({
	orbits: /** @type {ReadonlySet<DisplayObject>} */ (new Set(PLANETS.slice(0, 5))),
	labels: /** @type {ReadonlySet<DisplayObject>} */ (new Set(PLANETS)),
	center: SUN_CENTER
});

/** @type {ReadonlySet<Comet>} */
const NO_MARKS = new Set();

/**
 * the state the viewer opens with, but for the comets and the date, which openViewer gives it
 * @type {Readonly<Omit<ViewerFields & ViewerOptions, 'list' | 'multiple' | 'comets' | 'selected' | 'date'>>}
 */
export const OPENING_STATE = Object.freeze({
	marked: NO_MARKS,
	camera: OPENING_CAMERA,
	...OPENING_DISPLAY,
	selectedOrbit: true,
	selectedLabel: true,
	selectedMarker: true,
	filter: NO_DATE_FILTER,
	weak: true,
	showDistances: true,
	showDate: true,
	axes: false,
	axesLabels: false,
	grid: false,
	extent: EXTENT_RANGE.max,
	step: simulationStep('1 Day'),
	playing: false,
	forward: true,
	clock: null
});

/**
 * a state once the list, the mode or the selected comet has changed: the comets loaded, which are
 * the list's or the selected one alone, and the centre over them
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
function reload(state) {
	const { list, multiple, selected } = state;
	let comets = list.comets;
	if (!multiple) {
		const loaded = selected ? [selected] : [];
		// the comets loaded are the same: so is their array
		const same = state.comets.length === loaded.length && state.comets[0] === loaded[0];
		comets = same ? state.comets : Object.freeze(loaded);
	}
	return Object.freeze({ ...state, comets, center: rebindCenter(state.center, comets, selected) });
}

/**
 * the state the viewer opens with: the whole list, its brightest comet selected, today at 00:00 UTC
 * @param {Readonly<PickerList>} list
 * @param {ValueAccessor} value
 * @param {number} now UTC milliseconds
 * @param {number} nowJd the JD of now
 * @returns {ViewerState}
 */
export function openViewer(list, value, now, nowJd) {
	return Object.freeze({
		...OPENING_STATE,
		list,
		multiple: true,
		comets: list.comets,
		selected: rebindSelection(list.comets, null, value, nowJd),
		date: clampToRange(startOfDay(now))
	});
}

/**
 * the view's title: the selected comet's name, and in multiple mode how many are shown
 * @param {ViewerState} state
 * @returns {string}
 */
export function viewerTitle({ selected, multiple, comets }) {
	const name = selected ? ` - ${selected.full}` : '';
	const count = multiple && comets.length > 1 ? ` (${comets.length} comets)` : '';
	return `Orbit Viewer${name}${count}`;
}

/**
 * @param {ViewerState} state
 * @param {Comet | null} comet one of the list, or null for none
 * @returns {ViewerState}
 */
export function selectComet(state, comet) {
	return comet === state.selected ? state : reload({ ...state, selected: comet });
}

/**
 * a click on the canvas, which selects the comet it picks, and none where it picks none; in single mode
 * it does nothing
 * @param {ViewerState} state
 * @param {Comet | null} comet
 * @returns {ViewerState}
 */
export function clickCanvas(state, comet) {
	return state.multiple ? selectComet(state, comet) : state;
}

/**
 * a double click on a comet, which selects it and centres the camera on it; on the one centred already
 * it switches the selected comet's Orbit and Label, both on if only one is
 * (`CometControl.SetDoubleClickDisplay`)
 * @param {ViewerState} state
 * @param {Comet} comet
 * @returns {ViewerState}
 */
export function doubleClickComet(state, comet) {
	const { center, selectedOrbit, selectedLabel } = state;
	const selected = selectComet(state, comet);
	if (center.object !== 'Comet' || center.comet !== comet) return Object.freeze({ ...selected, center: centerOnComet(comet) });
	const on = selectedOrbit !== selectedLabel || !selectedOrbit;
	return Object.freeze({ ...selected, selectedOrbit: on, selectedLabel: on });
}

/**
 * the scene from another camera
 * @param {ViewerState} state
 * @param {import('./camera.js').Camera} camera
 * @returns {ViewerState}
 */
export function setCamera(state, camera) {
	return Object.freeze({ ...state, camera });
}

/**
 * multiple mode, or single mode, which drops the marks
 * @param {ViewerState} state
 * @param {boolean} multiple
 * @returns {ViewerState}
 */
export function setMultiple(state, multiple) {
	return multiple === state.multiple ? state : reload({ ...state, multiple, marked: NO_MARKS });
}

/**
 * the viewer over the list a filter gives: the marks are gone, and the comet selected and the camera's
 * centre are found again in it, the brightest comet selected where it lacks the one before
 * @param {ViewerState} state
 * @param {Readonly<PickerList>} list
 * @param {Pick<ViewerState, 'selected' | 'center'>} before what the list keeps: as it was before the
 *   Filter dialog opened, so that a list on the way to the one wanted loses neither
 * @param {ValueAccessor} value
 * @param {number} nowJd the JD of now
 * @returns {ViewerState}
 */
export function setList(state, list, { selected, center }, value, nowJd) {
	return reload({ ...state, list, selected: rebindSelection(list.comets, selected, value, nowJd), center, marked: NO_MARKS });
}

/**
 * the viewer's list sorted again as it is, in which the comets stay the same ones: so do the one
 * selected, the marks and the camera's centre
 * @param {ViewerState} state
 * @param {Readonly<import('../comets/sort.js').Sort>} sort
 * @param {ValueAccessor} value
 * @returns {ViewerState}
 */
export function sortList(state, sort, value) {
	return reload({ ...state, list: sortPickerList(state.list, sort, value) });
}

/**
 * the viewer over a database that has changed: its list read again (pickerListOver), with the comet
 * selected, the marked ones and the centre as the list has them now. A selection cleared stays so: only
 * where the list has lost the comet, or was empty, is the brightest selected
 * @param {ViewerState} state
 * @param {ReadonlyArray<Comet>} database the main collection as it is now
 * @param {ValueAccessor} value
 * @param {number} nowJd the JD of now
 * @returns {ViewerState}
 */
export function readAgain(state, database, value, nowJd) {
	const list = pickerListOver(state.list, database, value);
	const marked = new Set([...state.marked].flatMap(comet => findComet(list.comets, comet) ?? []));
	const cleared = state.selected === null && state.list.comets.length > 0;
	const selected = cleared ? null : rebindSelection(list.comets, state.selected, value, nowJd);
	return reload({ ...state, list, selected, marked });
}

/**
 * whether Mark does anything: a comet is selected, in multiple mode
 * @param {ViewerState} state
 * @returns {boolean}
 */
export function canMark({ multiple, selected }) {
	return multiple && selected !== null;
}

/**
 * the selected comet marked, or its mark removed; the same state in single mode or with none selected
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function toggleMark(state) {
	const { selected } = state;
	if (!canMark(state) || !selected) return state;
	const marked = new Set(state.marked);
	if (!marked.delete(selected)) marked.add(selected);
	return Object.freeze({ ...state, marked });
}

/**
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function clearMarks(state) {
	return Object.freeze({ ...state, marked: NO_MARKS });
}

/**
 * the camera centred on an object, a comet being the one selected now
 * @param {ViewerState} state
 * @param {import('./center.js').CenterObject} object
 * @returns {ViewerState}
 */
export function setCenter(state, object) {
	return Object.freeze({ ...state, center: centerOn(state.center, object, state.selected) });
}

/**
 * objects switched on or off in the Orbit or the Label row, the others left as they are
 * @param {ViewerState} state
 * @param {'orbits' | 'labels'} row
 * @param {ReadonlyArray<DisplayObject>} objects
 * @param {boolean} on
 * @returns {ViewerState}
 */
export function setShown(state, row, objects, on) {
	const shown = new Set(state[row]);
	for (const object of objects) {
		if (on) shown.add(object);
		else shown.delete(object);
	}
	return Object.freeze({ ...state, [row]: shown });
}

/**
 * an object of the Orbit or the Label row switched the other way
 * @param {ViewerState} state
 * @param {'orbits' | 'labels'} row
 * @param {DisplayObject} object
 * @returns {ViewerState}
 */
export function toggleShown(state, row, object) {
	return setShown(state, row, [object], !state[row].has(object));
}

/**
 * Default: the orbits and labels the viewer opens with, centred on the Sun; the selected comet's own
 * Orbit, Label and Marker stay, as on the desktop
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function setDefaultDisplay(state) {
	return Object.freeze({ ...state, ...OPENING_DISPLAY });
}

/**
 * @param {ViewerState} state
 * @param {keyof ViewerOptions} option
 * @param {boolean} on
 * @returns {ViewerState}
 */
export function setOption(state, option, on) {
	return Object.freeze({ ...state, [option]: on });
}

/**
 * @param {ViewerState} state
 * @param {keyof ViewerOptions} option
 * @returns {ViewerState}
 */
export function toggleOption(state, option) {
	return setOption(state, option, !state[option]);
}

/**
 * the scene at another date, or at the nearest end of the date range, which stops the simulation: it
 * goes on from there
 * @param {ViewerState} state
 * @param {number} instant UTC milliseconds
 * @returns {ViewerState}
 */
export function setDate(state, instant) {
	return Object.freeze({ ...state, date: clampToRange(instant), playing: false, clock: null });
}

/**
 * the date picker's Perihelion Date: the selected comet's own `T`, as on the desktop, where the other
 * date pickers have its nearest perihelion
 * @param {ViewerState} state
 * @returns {number | null} UTC milliseconds; null with no comet selected
 */
export function perihelionOf({ selected }) {
	return selected && jdToInstant(selected.T);
}

/**
 * @param {ViewerState} state
 * @param {import('./date-filter.js').DateCondition} condition
 * @param {Readonly<import('./date-filter.js').DateLimit>} limit
 * @returns {ViewerState}
 */
export function setDateLimit(state, condition, limit) {
	return Object.freeze({ ...state, filter: Object.freeze({ ...state.filter, [condition]: limit }) });
}

/**
 * the extent once its field is applied (`MiscControl.ApplyGridExtent`): at most the largest there is,
 * and nothing for 0 or no number. A changed one shows the grid too; an unchanged one, as when the
 * field was only passed through, does nothing
 * @param {ViewerState} state
 * @param {string} text the field's
 * @returns {ViewerState}
 */
export function setExtent(state, text) {
	const extent = Math.min(numberOf(text) ?? 0, EXTENT_RANGE.max);
	if (extent <= 0 || extent === state.extent) return state;
	return Object.freeze({ ...state, extent, grid: true });
}
