// The calculation form: a calculation's settings form, with what every one has: Start and End, errors
// by their fields, the line for the result under edit, Calculate and Cancel. Its owner gives it the
// calculation's own fields, and the comet bar that says which comets it is over. INTERNALS.md, How the
// UI is written.
import { perihelionInstant } from '../../core/comets/comet-bar.js';
import { canCalculate } from '../../core/ephemeris/form.js';
import { el } from '../dom.js';
import { createCheckedNumber } from './checked-number.js';
import { createDatePicker } from './date-picker.js';

/** @typedef {import('../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../core/comets/selection.js').CometScope} CometScope */
/** @typedef {import('../../core/validation.js').ValidationError} ValidationError */

/** @typedef {{ start: number, end: number }} Timespan UTC milliseconds */

/**
 * what the form holds, to calculate from or to show again
 * @template {Timespan} Settings
 * @typedef {object} CalculationDraft
 * @property {Settings} settings what the fields give, validated when Calculate hands them over
 * @property {boolean} multiple whether it is over all comets
 * @property {Comet | null} comet the one Calculate was over, which is chosen again with the draft; null for
 *   all comets, and in a draft kept to go on with, which leaves the comet chosen by then
 */

/**
 * @template Draft
 * @typedef {object} CalculationForm
 * @property {HTMLFormElement} element
 * @property {() => Draft} draft what the form holds now, to keep
 * @property {(draft: Draft) => void} fill shows a draft; no error shows
 * @property {() => void} follow the comets the bar gives may have changed: Calculate and the dates'
 *   Perihelion Date preset go with them
 * @property {() => void} closePopups closes the date editor or the menu open over the form, if one is;
 *   what a date editor held is dropped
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
 * @property {ReadonlyArray<HTMLElement>} groups shown after the timespan's
 * @property {Iterable<readonly [string, ErrorSlot]>} errors where each field's error shows, by the
 *   name the validation gives the field; Start's is the form's own
 * @property {(timespan: Readonly<Timespan>) => Settings} settings what the fields give, with the timespan
 * @property {(settings: Settings) => void} show shows settings, with no change reported
 */

/**
 * what a calculation's view gives its form
 * @template {Timespan} Settings
 * @typedef {object} CalculationFormOptions
 * @property {Settings} settings what the form shows first; their dates are those of Start's and End's
 *   Default preset
 * @property {Pick<import('../shell/comet-bar.js').CometBar, 'scope' | 'show'>} bar the view's comet bar
 * @property {import('../../core/comets/properties.js').ValueAccessor} value
 * @property {() => number} now
 * @property {() => string} timeZone
 * @property {(draft: Readonly<CalculationDraft<Settings>>, scope: Readonly<CometScope>) => void} onCalculate
 *   with settings that validate, and the comets to calculate over, at least one
 * @property {() => void} onCancel Cancel, while a calculation runs
 * @property {() => void} onNew the New button, while a result is edited
 */

let ids = 0;

/** where a field's error shows, hidden while it has none */
const errorMessage = () =>
	el('p', { id: `calculation-form-error-${++ids}`, class: 'calculation-form__error', role: 'alert', hidden: true });

/**
 * @param {string} legend
 * @param {...(Node | string)} children
 */
export const group = (legend, ...children) =>
	el('fieldset', { class: 'calculation-form__group' }, el('legend', {}, legend), ...children);

/** @param {...(Node | string)} children side by side where they fit */
export const row = (...children) => el('div', { class: 'calculation-form__row' }, ...children);

/**
 * a number with its checkbox, and its error under them
 * @param {Parameters<typeof createCheckedNumber>[0]} options
 */
export function createNumberSlot(options) {
	const number = createCheckedNumber(options);
	const message = errorMessage();
	number.element.append(message);
	return Object.freeze({ ...number, message });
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
	{ settings: initial, bar, value, now, timeZone, onCalculate, onCancel, onNew },
	{ label, newLabel, fields, validate }
) {
	const start = createDatePicker({ value: initial.start, now, timeZone, defaultDate: initial.start, label: 'Start', onChange: changed });
	const end = createDatePicker({ value: initial.end, now, timeZone, defaultDate: initial.end, label: 'End', onChange: changed });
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
	const element = el('form', { class: 'calculation-form', 'aria-label': label, novalidate: true },
		editing,
		el('div', { class: 'calculation-form__groups' },
			group('Timespan (Universal Time)', row(dateLabel('Start:'), start.element, startError), row(dateLabel('End:'), end.element)),
			...own.groups),
		el('div', { class: 'calculation-form__actions' }, calculate, cancel));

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
		calculate.disabled = running || !canCalculate(bar.scope());
	}

	// errors that show follow the fields
	function changed() {
		if (showingErrors) {
			const result = validate(settings());
			showErrors(result.ok ? [] : result.errors, false);
		}
	}

	function follow() {
		const { selected } = bar.scope();
		const date = selected && perihelionInstant(selected, value);
		for (const picker of [start, end]) picker.setPerihelionDate(date);
		enable();
	}

	/** @param {Comet | null} comet @returns {Readonly<CalculationDraft<Settings>>} */
	const draftOver = comet => Object.freeze({ settings: settings(), multiple: bar.scope().multiple, comet });

	/** @param {Readonly<CalculationDraft<Settings>>} next */
	function fill(next) {
		start.setValue(next.settings.start);
		end.setValue(next.settings.end);
		own.show(next.settings);
		bar.show(next.multiple, next.comet);
		showErrors([], false);
	}

	newButton.addEventListener('click', onNew);
	cancel.addEventListener('click', onCancel);
	element.addEventListener('submit', event => {
		event.preventDefault();
		const scope = bar.scope();
		if (running || !canCalculate(scope)) return;
		const result = validate(settings());
		showErrors(result.ok ? [] : result.errors, true);
		if (result.ok) onCalculate(draftOver(scope.selected), scope);
	});

	own.show(initial);
	follow();
	return Object.freeze({
		element,
		draft: () => draftOver(null),
		fill,
		follow,
		closePopups() {
			for (const picker of [start, end]) picker.close();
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
