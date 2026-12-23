// The calculation form: a calculation's settings form, with what every one has: the comet picker,
// Start and End, errors by their fields, the line for the result under edit, Calculate and Cancel.
// Its owner gives it the calculation's own fields. INTERNALS.md, How the UI is written.
import { canCalculate } from '../../core/ephemeris/form.js';
import { pickerListOver } from '../../core/input/comet-picker.js';
import { el } from '../dom.js';
import { createCometPicker } from './comet-picker.js';
import { createDatePicker } from './date-picker.js';
import { createNumberField } from './number-field.js';

/** @typedef {import('../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../core/input/comet-picker.js').PickerChoice} PickerChoice */
/** @typedef {import('../../core/input/comet-picker.js').PickerList} PickerList */
/** @typedef {import('../../core/validation.js').ValidationError} ValidationError */

/** @typedef {{ start: number, end: number }} Timespan UTC milliseconds */

/**
 * what the form holds, to calculate from or to show again: the picker's list and choice, the
 * settings the fields give, and the database the list was read over
 * @template {Timespan} Settings
 * @typedef {object} CalculationDraft
 * @property {Readonly<PickerList>} list
 * @property {Readonly<PickerChoice>} choice
 * @property {Settings} settings validated when Calculate hands them over
 * @property {ReadonlyArray<Comet>} database
 */

/**
 * @template Draft
 * @typedef {object} CalculationForm
 * @property {HTMLFormElement} element
 * @property {() => Draft} draft what the form holds now
 * @property {(draft: Draft) => void} fill shows a draft, its list read again if the database has
 *   changed since; no error shows
 * @property {() => void} follow reads the picker's list again if the database has changed since
 * @property {() => void} closePopups closes the date editor, Filter or the menu open over the form,
 *   if one is; what a date editor held is dropped
 * @property {(running: boolean) => void} setRunning Calculate waits, and Cancel shows, while a
 *   calculation runs
 * @property {(title: string | null) => void} setEditing the result Calculate replaces; null for a new one
 */

/**
 * a control and where its error shows
 * @typedef {object} ErrorSlot
 * @property {HTMLElement} control
 * @property {HTMLElement} message
 */

/**
 * the calculation's own fields
 * @template {Timespan} Settings
 * @typedef {object} CalculationFields
 * @property {ReadonlyArray<HTMLElement>} groups shown after the comet's and the timespan's
 * @property {Iterable<readonly [string, ErrorSlot]>} errors where each field's error shows, by the
 *   name the validation gives the field; Start's is the form's own
 * @property {(timespan: Readonly<Timespan>) => Settings} settings what the fields give, with the timespan
 * @property {(settings: Settings) => void} show shows settings, with no change reported
 */

/**
 * what a calculation's view gives its form
 * @template {Timespan} Settings
 * @typedef {object} CalculationFormOptions
 * @property {Readonly<CalculationDraft<Settings>>} draft what the form shows first
 * @property {() => ReadonlyArray<Comet>} database the main collection, as it is now
 * @property {import('../../core/comets/properties.js').ValueAccessor} value
 * @property {() => number} now
 * @property {() => string} timeZone
 * @property {Readonly<Timespan>} defaults the dates of Start's and End's Default preset
 * @property {(draft: Readonly<CalculationDraft<Settings>>) => void} onCalculate with settings that validate
 * @property {() => void} onCancel Cancel, while a calculation runs
 * @property {() => void} onNew the New button, while a result is edited
 */

let ids = 0;

/** where a field's error shows, hidden while it has none */
const errorMessage = () =>
	el('p', { id: `calculation-form-error-${++ids}`, class: 'calculation-form__error', role: 'alert', hidden: true });

/**
 * a checkbox or radio button with its label after it
 * @param {string} label
 * @param {Record<string, string>} [attributes]
 * @returns {{ element: HTMLElement, input: HTMLInputElement }}
 */
export function check(label, attributes = { type: 'checkbox' }) {
	const input = el('input', { class: 'calculation-form__box', ...attributes });
	return { input, element: el('label', { class: 'calculation-form__check' }, input, label) };
}

/**
 * @param {string} legend
 * @param {...(Node | string)} children
 */
export const group = (legend, ...children) =>
	el('fieldset', { class: 'calculation-form__group' }, el('legend', {}, legend), ...children);

/** @param {...(Node | string)} children side by side where they fit */
export const row = (...children) => el('div', { class: 'calculation-form__row' }, ...children);

/**
 * a number that counts only while its checkbox is checked: the checkbox, the field and its error
 * @param {object} options
 * @param {string} options.label the checkbox's, which names the field too
 * @param {Readonly<import('../../core/input/number.js').NumberRange>} options.range
 * @param {(text: string) => { checked: boolean }} options.typed whether the box is checked once the
 *   field is typed into
 * @param {() => void} options.onChange
 */
export function createCheckedNumber({ label, range, typed, onChange }) {
	const box = check(label);
	const field = createNumberField({
		range, label, className: 'calculation-form__number',
		onInput: text => {
			box.input.checked = typed(text).checked;
			onChange();
		}
	});
	const message = errorMessage();
	box.input.addEventListener('change', onChange);
	return Object.freeze({
		element: el('div', { class: 'calculation-form__checked-number' }, box.element, field.element, message),
		control: field.element,
		message,
		value: () => ({ checked: box.input.checked, text: field.text() }),
		setValue(/** @type {Readonly<{ checked: boolean, text: string }>} */ { checked, text }) {
			box.input.checked = checked;
			field.setText(text);
		}
	});
}

/**
 * @template {Timespan} Settings
 * @param {CalculationFormOptions<Settings>} options the view's
 * @param {object} calculation what sets this calculation's form apart
 * @param {string} calculation.label names the form
 * @param {string} calculation.newLabel the New button's
 * @param {(changed: () => void) => CalculationFields<Settings>} calculation.fields makes its own
 *   fields, which call changed after each change the user makes
 * @param {(settings: Settings) => import('../../core/validation.js').Validation<Settings>} calculation.validate
 * @returns {CalculationForm<Readonly<CalculationDraft<Settings>>>}
 */
export function createCalculationForm(
	{ draft, database, value, now, timeZone, defaults, onCalculate, onCancel, onNew },
	{ label, newLabel, fields, validate }
) {
	const start = createDatePicker({ value: draft.settings.start, now, timeZone, defaultDate: defaults.start, label: 'Start', onChange: changed });
	const end = createDatePicker({ value: draft.settings.end, now, timeZone, defaultDate: defaults.end, label: 'End', onChange: changed });
	const picker = createCometPicker({ list: draft.list, choice: draft.choice, database, value, now, timeZone, datePickers: [start, end], onChange: changed });
	const startError = errorMessage();
	const startButton = /** @type {HTMLButtonElement} */ (start.element.querySelector('button'));
	const own = fields(changed);
	/** @type {ReadonlyMap<string, ErrorSlot>} where each field's error shows */
	const slots = new Map([/** @type {const} */ (['start', { control: startButton, message: startError }]), ...own.errors]);

	const editingTitle = el('strong', {});
	const newButton = el('button', { type: 'button', class: 'button' }, newLabel);
	const editing = el('p', { class: 'calculation-form__editing', hidden: true }, 'Editing ', editingTitle, newButton);
	const calculate = el('button', { type: 'submit', class: 'button button--primary' }, 'Calculate');
	const cancel = el('button', { type: 'button', class: 'button', hidden: true }, 'Cancel');

	/** @param {string} text the date picker beside it has its own name */
	const dateLabel = text => el('span', { class: 'calculation-form__label', 'aria-hidden': 'true' }, text);
	const comet = group('Comet', picker.element);
	comet.classList.add('calculation-form__group--comet');
	const element = el('form', { class: 'calculation-form', 'aria-label': label, novalidate: true },
		editing,
		el('div', { class: 'calculation-form__groups' },
			comet,
			group('Timespan (Universal Time)', row(dateLabel('Start:'), start.element, startError), row(dateLabel('End:'), end.element)),
			...own.groups),
		el('div', { class: 'calculation-form__actions' }, calculate, cancel));

	/** @type {ReadonlyArray<Comet>} the database the picker's list was read over */
	let listDatabase = draft.database;
	let running = false;
	/** whether errors show, so that each change shows what is still wrong */
	let showingErrors = false;

	const settings = () => own.settings({ start: start.value(), end: end.value() });

	/**
	 * each error by its field, and the focus on the first when asked
	 * @param {ReadonlyArray<ValidationError>} errors
	 * @param {boolean} focus
	 */
	function showErrors(errors, focus) {
		showingErrors = errors.length > 0;
		for (const [field, { control, message }] of slots) {
			const error = errors.find(e => e.field === field);
			message.textContent = error?.message ?? '';
			message.hidden = !error;
			if (error) {
				control.setAttribute('aria-invalid', 'true');
				control.setAttribute('aria-describedby', message.id);
			} else {
				control.removeAttribute('aria-invalid');
				control.removeAttribute('aria-describedby');
			}
		}
		if (focus && errors.length > 0) slots.get(errors[0].field)?.control.focus();
	}

	function enable() {
		calculate.disabled = running || !canCalculate(picker.choice());
	}

	// a change: Calculate follows the choice, and errors that show follow the fields
	function changed() {
		enable();
		if (showingErrors) {
			const result = validate(settings());
			showErrors(result.ok ? [] : result.errors, false);
		}
	}

	function follow() {
		const comets = database();
		if (comets === listDatabase) return;
		listDatabase = comets;
		picker.setList(pickerListOver(picker.list(), comets, value));
		enable();
	}

	/** @returns {Readonly<CalculationDraft<Settings>>} */
	const current = () => Object.freeze({ list: picker.list(), choice: picker.choice(), settings: settings(), database: listDatabase });

	/** @param {Readonly<CalculationDraft<Settings>>} next */
	function fill(next) {
		start.setValue(next.settings.start);
		end.setValue(next.settings.end);
		own.show(next.settings);
		listDatabase = next.database;
		picker.setList(next.list, next.choice);
		follow();
		showErrors([], false);
		enable();
	}

	newButton.addEventListener('click', onNew);
	cancel.addEventListener('click', onCancel);
	element.addEventListener('submit', event => {
		event.preventDefault();
		if (running || !canCalculate(picker.choice())) return;
		const result = validate(settings());
		showErrors(result.ok ? [] : result.errors, true);
		if (result.ok) onCalculate(current());
	});

	fill(draft);
	return Object.freeze({
		element,
		draft: current,
		fill,
		follow,
		closePopups() {
			for (const component of [start, end, picker]) component.close();
		},
		setRunning(/** @type {boolean} */ on) {
			running = on;
			cancel.hidden = !on;
			element.setAttribute('aria-busy', String(on));
			enable();
		},
		setEditing(/** @type {string | null} */ title) {
			editing.hidden = title === null;
			editingTitle.textContent = title ?? '';
		}
	});
}
