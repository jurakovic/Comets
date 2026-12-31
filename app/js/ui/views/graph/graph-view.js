// The Graph view (`FormGraphSettings`, `FormGraph`): the settings form and the results' charts in
// calculation tabs, the calculation through the jobs service with its question, and saving a chart
// as PNG or JPEG. INTERNALS.md, Views.
import { LONG_CALCULATION_QUESTION } from '../../../core/ephemeris/settings.js';
import { asksLongCalculation, calculationInput, cometsOf, graphFileName, IMAGE_FORMATS } from '../../../core/graph/form.js';
import { defaultGraphSettings, graphTitle } from '../../../core/graph/settings.js';
import { NO_CHOICE } from '../../../core/input/comet-picker.js';
import { localPartsIn } from '../../../core/time/local.js';
import { createCalculationTabs } from '../../components/calculation-tabs.js';
import { el, saveFile } from '../../dom.js';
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
export function createGraphView({ selection, database, settings, observations, jobs, dialogs, clock }) {
	const comets = () => database.state.get().comets;
	// a new form's settings and the dates of the Default presets, taken once for the view
	const initial = defaultGraphSettings(clock.now());

	/** @returns {Readonly<GraphDraft>} a new form's: a copy of the app-wide selection, the brightest chosen */
	function newDraft() {
		const { comets: list, filters, sort } = selection.state.get();
		return Object.freeze({ list: Object.freeze({ comets: list, filters, sort }), choice: NO_CHOICE, settings: initial, database: comets() });
	}

	const form = createGraphForm({
		draft: newDraft(),
		database: comets,
		value: observations.value,
		now: clock.now,
		timeZone: clock.timeZone,
		offers: observations.offers,
		defaults: initial,
		onCalculate: draft => { calculate(draft); },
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
		el('h1', { id: 'view-title-graph' }, 'Graph'),
		tabs.element);

	/** @param {Readonly<GraphDraft>} draft validated */
	async function calculate(draft) {
		const { list, choice, settings: chosen } = draft;
		// the observer and the now line are the location and the time when Calculate is pressed,
		// before the question
		const { location, showLongCalculationConfirmation } = settings.settings.get();
		const now = clock.now();
		const over = cometsOf(choice, list);
		if (asksLongCalculation(chosen, over.length, showLongCalculationConfirmation) && !await dialogs.confirm({ message: LONG_CALCULATION_QUESTION, owner: element })) return;
		const input = calculationInput({
			comets: over, settings: chosen, multiple: choice.all, observer: location, now, nearest: observations.nearestPerihelion
		});
		await tabs.run(draft, async signal => {
			const chart = createGraphChart(/** @type {GraphModel} */ (await jobs.run('graph', input, { signal })));
			const title = graphTitle(chosen, { multiple: choice.all, comets: list.comets, selected: choice.comet });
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

	/** @type {(() => void) | null} */
	let unsubscribe = null;
	return {
		element,
		show() {
			// the picker hears of no import or deletion: its list is read again over the database
			unsubscribe ??= database.state.subscribe(() => form.follow());
			form.follow();
		},
		hide() {
			// a dialog or the question open over the form would stay over the next view, where Yes still
			// calculates, and a menu come back with the form
			form.closePopups();
			dialogs.dismiss(element);
			unsubscribe?.();
			unsubscribe = null;
		},
		save() {
			const result = tabs.selected();
			if (result) saveResult(result, IMAGE_FORMATS[0]);
		}
	};
}
