// The Graph view's settings form (`FormGraphSettings`): the calculation form with the chart type,
// the chart options with their colours and the value range. What the fields give is
// core/graph/form.js. INTERNALS.md, Views.
import { fieldsOf, settingsOf } from '../../../core/graph/form.js';
import { CHART_TYPES, RANGE_INPUT, validateGraphSettings } from '../../../core/graph/settings.js';
import { createCalculationForm, createNumberSlot, group } from '../../components/calculation-form.js';
import { check } from '../../components/checked-number.js';
import { el } from '../../dom.js';

/** @typedef {import('../../../core/graph/settings.js').GraphSettings} GraphSettings */
/** @typedef {import('../../components/calculation-form.js').CalculationDraft<GraphSettings>} GraphDraft */

/** @param {string} label names the colour, for the input has no label of its own */
const colour = label => el('input', { type: 'color', class: 'graph-form__colour', 'aria-label': label });

/**
 * @param {import('../../components/calculation-form.js').CalculationFormOptions<GraphSettings>} options
 * @returns {import('../../components/calculation-form.js').CalculationForm<Readonly<GraphDraft>>}
 */
export function createGraphForm(options) {
	return createCalculationForm(options, {
		label: 'Graph settings', newLabel: 'New graph', fields: graphFields, validate: validateGraphSettings
	});
}

/**
 * @param {() => void} changed
 * @returns {import('../../components/calculation-form.js').CalculationFields<GraphSettings>}
 */
function graphFields(changed) {
	// radio buttons of one name are a group within their form
	const types = new Map(CHART_TYPES.map(({ key, label }) => [key, check(label, { type: 'radio', name: 'type', value: key })]));
	const valueColour = colour('Value colour');
	const lines = {
		perihelionLine: { box: check('Perihelion line'), colour: colour('Perihelion line colour') },
		nowLine: { box: check('Now line'), colour: colour('Now line colour') }
	};
	/** @param {string} label */
	const limit = label => createNumberSlot({ label, range: RANGE_INPUT, onChange: changed });
	const minimum = limit('Minimum');
	const maximum = limit('Maximum');

	for (const { input } of types.values()) input.addEventListener('change', changed);
	for (const { box } of Object.values(lines)) box.input.addEventListener('change', changed);

	return {
		groups: [
			group('Chart type', el('div', { class: 'graph-form__types' }, ...[...types.values()].map(t => t.element))),
			group('Chart options',
				el('div', { class: 'graph-form__line' }, el('span', { class: 'graph-form__line-label' }, 'Value'), valueColour),
				...Object.values(lines).map(line => el('div', { class: 'graph-form__line' }, line.box.element, line.colour))),
			group('Value range', minimum.element, maximum.element)
		],
		errors: [['minimum', minimum], ['maximum', maximum]],
		settings(timespan) {
			const line = (/** @type {keyof typeof lines} */ key) => ({ checked: lines[key].box.input.checked, color: lines[key].colour.value });
			return settingsOf({
				...timespan,
				chartType: [...types].find(([, t]) => t.input.checked)?.[0] ?? CHART_TYPES[0].key,
				valueColor: valueColour.value,
				perihelionLine: line('perihelionLine'),
				nowLine: line('nowLine'),
				minimum: minimum.value(),
				maximum: maximum.value()
			});
		},
		show(settings) {
			const fields = fieldsOf(settings);
			for (const [key, { input }] of types) input.checked = key === fields.chartType;
			valueColour.value = fields.valueColor;
			for (const key of /** @type {const} */ (['perihelionLine', 'nowLine'])) {
				lines[key].box.input.checked = fields[key].checked;
				lines[key].colour.value = fields[key].color;
			}
			minimum.setValue(fields.minimum);
			maximum.setValue(fields.maximum);
		}
	};
}
