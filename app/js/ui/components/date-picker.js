// The date picker (`SelectDateControl`): a button with the UTC instant and its local time in the
// tooltip, which opens the editor, and the presets menu beside it.
import { buttonText, LOCAL_TIME, localText } from '../../core/input/date.js';
import { localPartsIn } from '../../core/time/local.js';
import { el } from '../dom.js';
import { editDate } from './date-editor.js';
import { createPresetsMenu } from './date-presets.js';

/**
 * @typedef {object} DatePicker
 * @property {HTMLElement} element
 * @property {() => number} value the date shown, UTC milliseconds
 * @property {(instant: number) => void} setValue as the owner sets it: no onChange, and the tooltip
 *   waits until it can be seen, since a live clock sets it every second
 * @property {(instant: number | null) => void} setPerihelionDate the Perihelion Date preset; null hides it
 * @property {() => Promise<void>} edit opens the editor, as the button does
 * @property {() => void} close closes the editor, as Cancel does, or the presets menu, if one is open
 */

/** local date parts by time zone, since a formatter is costly to build */
const zones = new Map();

/**
 * @param {string} timeZone
 * @returns {(instant: number) => import('../../core/time/calendar.js').DateParts}
 */
function localIn(timeZone) {
	let local = zones.get(timeZone);
	if (!local) zones.set(timeZone, local = localPartsIn(timeZone));
	return local;
}

/**
 * @param {object} options
 * @param {number} options.value UTC milliseconds
 * @param {() => number} options.now for Today and the year presets
 * @param {() => string} options.timeZone local time's zone, read each time the tooltip is shown
 * @param {(instant: number) => void} options.onChange after the editor's OK or a preset
 * @param {number | null} [options.defaultDate] the Default preset; none without one
 * @param {number | null} [options.perihelionDate] the Perihelion Date preset; none without one
 * @param {string} [options.label] names the picker, as the field it is for
 * @param {HTMLElement} [options.host] the popover the picker is in, which the editor then goes into: the
 *   browser closes a popover as a dialog opens anywhere else
 * @returns {DatePicker}
 */
export function createDatePicker({ value, now, timeZone, onChange, defaultDate = null, perihelionDate = null, label, host }) {
	let current = value;
	let perihelion = perihelionDate;
	const button = el('button', { type: 'button', class: 'date-picker__button', 'aria-haspopup': 'dialog' });
	const context = () => ({ now: now(), defaultDate, perihelionDate: perihelion });

	/** @param {number} instant */
	function show(instant) {
		current = instant;
		button.textContent = buttonText(instant);
	}

	// the tooltip, built as it is about to be seen, in the time zone the clock is in then
	function describe() {
		button.title = `${LOCAL_TIME}\n${localText(current, localIn(timeZone()))}`;
	}

	/** @param {number} instant */
	function pick(instant) {
		show(instant);
		onChange(instant);
	}

	const menu = createPresetsMenu(() => ({ ...context(), value: current }), pick);

	/** @type {AbortController | null} closes the editor, while it is open */
	let editing = null;

	async function edit() {
		editing = new AbortController();
		const result = await editDate({ value: current, local: localIn(timeZone()), presets: context, signal: editing.signal, host });
		editing = null;
		if (result !== null) pick(result);
	}

	button.addEventListener('click', () => { edit(); });
	button.addEventListener('pointerenter', describe);
	button.addEventListener('focus', describe);
	show(value);

	const element = el('div', { class: 'date-picker', role: 'group', 'aria-label': label }, button, menu.element);
	return Object.freeze({
		element,
		value: () => current,
		setValue: show,
		setPerihelionDate(/** @type {number | null} */ instant) { perihelion = instant; },
		edit,
		close() {
			editing?.abort();
			menu.close();
		}
	});
}
