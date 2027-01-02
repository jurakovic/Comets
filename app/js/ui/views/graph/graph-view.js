// The Graph view (`FormGraphSettings`, `FormGraph`): the comet bar over the settings form and the results'
// charts in calculation tabs, the calculation through the jobs service with its question, and saving a chart
// as PNG or JPEG. INTERNALS.md, Views.
import { cometsToCalculate } from '../../../core/ephemeris/calculation.js';
import { LONG_CALCULATION_QUESTION } from '../../../core/ephemeris/settings.js';
import { asksLongCalculation, calculationInput, graphFileName, IMAGE_FORMATS } from '../../../core/graph/form.js';
import { defaultGraphSettings, graphTitle } from '../../../core/graph/settings.js';
import { localPartsIn } from '../../../core/time/local.js';
import { createCalculationTabs } from '../../components/calculation-tabs.js';
import { el, saveFile } from '../../dom.js';
import { createCometBar } from '../../shell/comet-bar.js';
import { createGraphChart } from './graph-chart.js';
import { createGraphForm } from './graph-form.js';

/** @typedef {import('./graph-form.js').GraphDraft} GraphDraft */
/** @typedef {import('../../../core/graph/form.js').ImageFormat} ImageFormat */
/** @typedef {import('../../../core/graph/model.js').GraphModel} GraphModel */

/**
 * a result tab's, with its chart
 * @typedef {import('../../components/calculation-tabs.js').CalculationResult & { chart: import('./graph-chart.js').GraphChart }} GraphResult
 */

/**
 * @param {import('../../shell/context.js').AppContext} context
 * @returns {import('../../shell/router.js').View}
 */
export function createGraphView(context) {
	const { settings, observations, jobs, dialogs, clock } = context;
	// a new form's settings and the dates of the Default presets, taken once for the view
	const initial = defaultGraphSettings(clock.now());

	const bar = createCometBar(context, () => form.follow());
	const form = createGraphForm({
		settings: initial,
		bar,
		value: observations.value,
		now: clock.now,
		timeZone: clock.timeZone,
		onCalculate: (draft, scope) => { calculate(draft, scope); },
		onCancel: () => tabs.cancel(),
		onNew: () => tabs.stopEditing()
	});
	/** @type {import('../../components/calculation-tabs.js').CalculationTabs<Readonly<GraphDraft>, GraphResult>} */
	const tabs = createCalculationTabs({
		form,
		actions: IMAGE_FORMATS.map(format => ({ label: format.label, run: result => { saveResult(result, format); } })),
		onRemove: ({ chart }) => chart.destroy()
	});
	const element = el('section', { class: 'graph-view', 'data-view': 'graph', 'aria-labelledby': 'view-title-graph' },
		bar.element,
		el('h1', { id: 'view-title-graph' }, 'Graph'),
		tabs.element);

	/**
	 * @param {Readonly<GraphDraft>} draft validated
	 * @param {Readonly<import('../../../core/comets/selection.js').CometScope>} scope
	 */
	async function calculate(draft, scope) {
		const { settings: chosen } = draft;
		// the observer and the now line are the location and the time when Calculate is pressed,
		// before the question
		const { location, showLongCalculationConfirmation } = settings.settings.get();
		const now = clock.now();
		const over = cometsToCalculate(scope);
		if (asksLongCalculation(chosen, over.length, showLongCalculationConfirmation) && !await dialogs.confirm({ message: LONG_CALCULATION_QUESTION, owner: element })) return;
		const input = calculationInput({
			comets: over, settings: chosen, multiple: scope.multiple, observer: location, now, nearest: observations.nearestPerihelion
		});
		await tabs.run(draft, async signal => {
			const chart = createGraphChart(/** @type {GraphModel} */ (await jobs.run('graph', input, { signal })));
			const title = graphTitle(chosen, scope);
			return { title, content: el('div', { class: 'graph-view__chart' }, chart.element), chart };
		});
	}

	/**
	 * the chart as it shows, named for the local time of the save
	 * @param {GraphResult} result
	 * @param {Readonly<ImageFormat>} format
	 */
	async function saveResult({ chart }, format) {
		const name = graphFileName(localPartsIn(clock.timeZone())(clock.now()), format);
		const image = await chart.image(format.type);
		if (image) saveFile(name, image);
	}

	return {
		element,
		show: bar.start,
		hide() {
			// a date editor or the question open over the form would stay over the next view, where Yes still
			// calculates, and a menu or the bar's switcher come back with the view
			bar.stop();
			form.closePopups();
			dialogs.dismiss(element);
		},
		find: bar.find,
		save() {
			const result = tabs.selected();
			if (result) saveResult(result, IMAGE_FORMATS[0]);
		}
	};
}
