// The Ephemeris view (`FormEphemerisSettings`, `FormEphemeris`): the settings form and the results
// in calculation tabs, the calculation through the jobs service with its question, and a result's
// Save and Copy. INTERNALS.md, Views.
import { asksLongCalculation, calculationInput, cometsOf, ephemerisFileName } from '../../../core/ephemeris/form.js';
import { defaultEphemerisSettings, ephemerisTitle, LONG_CALCULATION_QUESTION } from '../../../core/ephemeris/settings.js';
import { NO_CHOICE } from '../../../core/input/comet-picker.js';
import { localPartsIn } from '../../../core/time/local.js';
import { createCalculationTabs } from '../../components/calculation-tabs.js';
import { el, saveFile } from '../../dom.js';
import { createEphemerisForm } from './ephemeris-form.js';

/** @typedef {import('./ephemeris-form.js').EphemerisDraft} EphemerisDraft */

/**
 * a result tab's, with its text, which has CRLF line endings
 * @typedef {import('../../components/calculation-tabs.js').CalculationResult & { text: string }} EphemerisResult
 */

/** what Copy says when the browser refuses the clipboard */
const COPY_FAILED = 'The ephemeris could not be copied.';

/**
 * @param {import('../../shell/context.js').AppContext} context
 * @returns {import('../../shell/router.js').View}
 */
export function createEphemerisView({ selection, database, settings, observations, jobs, dialogs, notify, clock }) {
	const comets = () => database.state.get().comets;
	// a new form's settings and the dates of the Default presets, taken once for the view
	const initial = defaultEphemerisSettings(clock.now());

	/** @returns {Readonly<EphemerisDraft>} a new form's: a copy of the app-wide selection, the brightest chosen */
	function newDraft() {
		const { comets: list, filters, sort } = selection.state.get();
		return Object.freeze({ list: Object.freeze({ comets: list, filters, sort }), choice: NO_CHOICE, settings: initial, database: comets() });
	}

	const form = createEphemerisForm({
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
	/** @type {import('../../components/calculation-tabs.js').CalculationTabs<Readonly<EphemerisDraft>, EphemerisResult>} */
	const tabs = createCalculationTabs({ form, actions: [{ label: 'Save', run: saveResult }, { label: 'Copy', run: copy }] });
	const element = el('section', { class: 'ephemeris-view', 'data-view': 'ephemeris', 'aria-labelledby': 'view-title-ephemeris' },
		el('h1', { id: 'view-title-ephemeris' }, 'Ephemeris'),
		tabs.element);

	/** @param {Readonly<EphemerisDraft>} draft validated */
	async function calculate(draft) {
		const { list, choice, settings: chosen } = draft;
		// the observer is the location when Calculate is pressed
		const { location, showLongCalculationConfirmation } = settings.settings.get();
		const over = cometsOf(choice, list);
		if (asksLongCalculation(chosen, over.length, showLongCalculationConfirmation) && !await dialogs.confirm({ message: LONG_CALCULATION_QUESTION, owner: element })) return;
		const input = calculationInput({ comets: over, settings: chosen, observer: location, timeZone: clock.timeZone(), nearest: observations.nearestPerihelion });
		await tabs.run(draft, async signal => {
			const text = /** @type {string} */ (await jobs.run('ephemeris', input, { signal }));
			return { title: ephemerisTitle({ multiple: choice.all, comets: list.comets, selected: choice.comet }), content: contentOf(text), text };
		});
	}

	/**
	 * the text as it shows, with LF line endings, which browsers draw as the line breaks they are;
	 * it keeps its TABs and does not wrap
	 * @param {string} text
	 */
	const contentOf = text => el('pre', { class: 'ephemeris-view__text', tabindex: '0' }, text.replaceAll('\r\n', '\n'));

	/** @param {EphemerisResult} result */
	function saveResult({ text }) {
		saveFile(ephemerisFileName(localPartsIn(clock.timeZone())(clock.now())), new Blob([text], { type: 'text/plain' }));
	}

	/** @param {EphemerisResult} result */
	async function copy({ text }) {
		try {
			await navigator.clipboard.writeText(text.replaceAll('\r\n', '\n'));
		} catch {
			notify(COPY_FAILED, { kind: 'error' });
		}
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
			if (result) saveResult(result);
		}
	};
}
