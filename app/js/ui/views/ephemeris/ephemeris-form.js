// The Ephemeris view's settings form (`FormEphemerisSettings`): the calculation form with the
// interval, the output data and the requirements. What the fields give is core/ephemeris/form.js.
// INTERNALS.md, Views.
import { COLUMNS } from '../../../core/ephemeris/columns.js';
import { fieldsOf, fieldText, INTERVAL_FIELDS, settingsOf } from '../../../core/ephemeris/form.js';
import { DEFAULT_INTERVAL, INTERVAL_INPUT, REQUIREMENTS, validateEphemerisSettings } from '../../../core/ephemeris/settings.js';
import { createCalculationForm, createNumberSlot, group, row } from '../../components/calculation-form.js';
import { check } from '../../components/checked-number.js';
import { createNumberField } from '../../components/number-field.js';
import { el } from '../../dom.js';

/** @typedef {import('../../../core/ephemeris/settings.js').EphemerisSettings} EphemerisSettings */
/** @typedef {import('../../components/calculation-form.js').CalculationDraft<EphemerisSettings>} EphemerisDraft */
/** @typedef {import('../../components/number-field.js').NumberField} NumberField */

/**
 * @param {import('../../components/calculation-form.js').CalculationFormOptions<EphemerisSettings>} options
 * @returns {import('../../components/calculation-form.js').CalculationForm<Readonly<EphemerisDraft>>}
 */
export function createEphemerisForm(options) {
	return createCalculationForm(options, {
		label: 'Ephemeris settings', newLabel: 'New ephemeris', fields: ephemerisFields, validate: validateEphemerisSettings
	});
}

/**
 * @param {() => void} changed
 * @returns {import('../../components/calculation-form.js').CalculationFields<EphemerisSettings>}
 */
function ephemerisFields(changed) {
	/** @type {Map<string, NumberField>} */
	const interval = new Map(INTERVAL_FIELDS.map(({ key, name }) =>
		[key, createNumberField({ range: INTERVAL_INPUT[key], label: name, className: 'ephemeris-form__part', onInput: changed })]));
	const defaultInterval = el('button', { type: 'button', class: 'button' }, 'Default');

	// radio buttons of one name are a group within their form
	const localTime = check('Local Time', { type: 'radio', name: 'time', value: 'local' });
	const universalTime = check('Universal Time', { type: 'radio', name: 'time', value: 'universal' });
	const columns = new Map(COLUMNS.map(({ key, label }) => [key, check(label)]));

	const requirements = new Map(REQUIREMENTS.map(({ key, label, input }) =>
		[key, createNumberSlot({ label, range: input, onChange: changed })]));

	defaultInterval.addEventListener('click', () => {
		for (const { key } of INTERVAL_FIELDS) interval.get(key)?.setText(fieldText(DEFAULT_INTERVAL[key]));
		changed();
	});
	for (const { input } of [localTime, universalTime, ...columns.values()]) input.addEventListener('change', changed);

	return {
		groups: [
			group('Interval',
				row(...INTERVAL_FIELDS.map(({ key, letter }) => el('label', { class: 'ephemeris-form__part-label' },
					el('span', { 'aria-hidden': 'true' }, letter), /** @type {NumberField} */ (interval.get(key)).element))),
				row(defaultInterval)),
			group('Output data',
				el('div', { class: 'ephemeris-form__times', role: 'radiogroup', 'aria-label': 'Time' }, localTime.element, universalTime.element),
				el('div', { class: 'ephemeris-form__columns' }, ...[...columns.values()].map(c => c.element))),
			group('Requirements', ...[...requirements.values()].map(r => r.element))
		],
		errors: requirements,
		settings(timespan) {
			/** @param {string} key */
			const text = key => /** @type {NumberField} */ (interval.get(key)).text();
			return settingsOf({
				...timespan,
				interval: { days: text('days'), hours: text('hours'), minutes: text('minutes') },
				localTime: localTime.input.checked,
				columns: Object.fromEntries([...columns].map(([key, { input }]) => [key, input.checked])),
				requirements: Object.fromEntries([...requirements].map(([key, requirement]) => [key, requirement.value()]))
			});
		},
		show(settings) {
			const fields = fieldsOf(settings);
			for (const { key } of INTERVAL_FIELDS) interval.get(key)?.setText(fields.interval[key]);
			localTime.input.checked = fields.localTime;
			universalTime.input.checked = !fields.localTime;
			for (const [key, { input }] of columns) input.checked = fields.columns[key];
			for (const [key, requirement] of requirements) requirement.setValue(fields.requirements[key]);
		}
	};
}
