// Calculation tabs: result tabs whose first tab is a settings form. They run its calculation, one
// at a time, open each result in a tab under its toolbar, and keep the new form while the form
// edits a result. The Ephemeris and Graph views are these. INTERNALS.md, How the UI is written.
import { el } from '../dom.js';
import { isAbort } from '../shell/errors.js';
import { createResultTabs } from './result-tabs.js';

/**
 * the settings form, as the tabs use it; its owner makes it, with buttons that call run, cancel and
 * stopEditing here
 * @template Draft
 * @typedef {object} CalculationForm
 * @property {HTMLElement} element
 * @property {() => Draft} draft what the form holds now
 * @property {(draft: Draft) => void} fill shows a draft
 * @property {() => void} closePopups closes the dialog or menu open over the form, if one is
 * @property {(running: boolean) => void} setRunning whether a calculation runs
 * @property {(title: string | null) => void} setEditing the result Calculate replaces; null for a new one
 */

/**
 * what a calculation gives, with whatever else its owner's actions need
 * @typedef {object} CalculationResult
 * @property {string} title the tab's
 * @property {HTMLElement} content shown under the toolbar
 */

/**
 * a button of a result's toolbar
 * @template {CalculationResult} Result
 * @typedef {object} ResultAction
 * @property {string} label
 * @property {(result: Result) => void} run on the result shown
 */

/**
 * @template Draft
 * @template {CalculationResult} Result
 * @typedef {object} CalculationTabs
 * @property {HTMLElement} element
 * @property {(draft: Draft, calculate: (signal: AbortSignal) => Promise<Result>) => Promise<void>} run
 *   calculates a draft of the form and opens the result: in place of the result edited when it
 *   began, if that one is still open, otherwise in a new tab. Nothing while another runs, and
 *   nothing opens if it is cancelled
 * @property {() => void} cancel the calculation under way
 * @property {() => void} stopEditing the new form comes back as it was before the edit
 * @property {() => Result | null} selected the result shown; null on the form's tab
 */

/**
 * @template Draft
 * @template {CalculationResult} Result
 * @param {object} options
 * @param {CalculationForm<Draft>} options.form
 * @param {ReadonlyArray<ResultAction<Result>>} options.actions between Edit settings and Close
 * @param {(result: Result) => void} [options.onRemove] a result replaced or closed
 * @returns {CalculationTabs<Draft, Result>}
 */
export function createCalculationTabs({ form, actions, onRemove = () => {} }) {
	const tabs = createResultTabs({ label: 'Results', name: 'Settings', content: form.element, onClose: closed });
	/** @type {Map<number, { draft: Draft, result: Result }>} by tab id, each with the draft it was calculated from */
	const results = new Map();
	/** @type {number | null} the result the form edits, which Calculate replaces */
	let editing = null;
	/** @type {Draft | null} the new form's draft, kept while a result is edited */
	let kept = null;
	/** @type {AbortController | null} */
	let running = null;

	/**
	 * @param {Draft} draft
	 * @param {(signal: AbortSignal) => Promise<Result>} calculate
	 */
	async function run(draft, calculate) {
		if (running) return;
		const target = editing;
		const controller = new AbortController();
		running = controller;
		form.setRunning(true);
		/** @type {Result} */
		let result;
		try {
			result = await calculate(controller.signal);
		} catch (error) {
			// Cancel discards everything
			if (isAbort(error)) return;
			throw error;
		} finally {
			running = null;
			form.setRunning(false);
		}
		// a dialog or menu open over the form would go on changing it once it shows another draft, or
		// is hidden; the focus goes back to the form, and from there to the tab selected
		form.closePopups();
		const replaced = target === null ? undefined : results.get(target);
		if (target !== null && replaced) {
			results.set(target, { draft, result });
			tabs.replace(target, result.title, panelOf(result));
			onRemove(replaced.result);
			if (editing === target) stopEditing();
		} else {
			results.set(tabs.add(result.title, panelOf(result)), { draft, result });
		}
	}

	/**
	 * a result's panel: its toolbar over its content, which fills the rest
	 * @param {Result} result
	 */
	function panelOf(result) {
		/**
		 * @param {string} label
		 * @param {() => void} act
		 */
		const button = (label, act) => {
			const element = el('button', { type: 'button', class: 'button' }, label);
			element.addEventListener('click', act);
			return element;
		};
		/** @param {(id: number) => void} act on the result shown, whose panel this is */
		const onShown = act => () => {
			const id = tabs.selected();
			if (id !== null) act(id);
		};
		return el('div', { class: 'calculation-tabs__result' },
			el('div', { class: 'calculation-tabs__actions' },
				button('Edit settings', onShown(edit)),
				...actions.map(({ label, run: act }) => button(label, () => act(result))),
				button('Close', onShown(tabs.close))),
			result.content);
	}

	/** @param {number} id */
	function edit(id) {
		const entry = results.get(id);
		if (!entry) return;
		kept ??= form.draft();
		editing = id;
		form.fill(entry.draft);
		form.setEditing(entry.result.title);
		tabs.select(null);
	}

	function stopEditing() {
		if (editing === null) return;
		editing = null;
		form.setEditing(null);
		if (kept) form.fill(kept);
		kept = null;
	}

	/** @param {number} id */
	function closed(id) {
		const entry = results.get(id);
		results.delete(id);
		if (entry) onRemove(entry.result);
		if (editing === id) stopEditing();
	}

	return Object.freeze({
		element: tabs.element,
		run,
		cancel: () => running?.abort(new DOMException('The calculation was cancelled', 'AbortError')),
		stopEditing,
		selected() {
			const id = tabs.selected();
			return id === null ? null : results.get(id)?.result ?? null;
		}
	});
}
