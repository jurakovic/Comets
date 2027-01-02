// The comet bar, at the top of a view over comets: the chosen comet, which its switcher changes for the whole app,
// that comet's values now, and whether the view is over it or over all comets of the app-wide selection, which
// each view's bar holds for itself. INTERNALS.md, The shell.
import { barValues, perihelionText } from '../../core/comets/comet-bar.js';
import { el } from '../dom.js';
import { createCometSwitcher } from '../components/comet-switcher.js';

/** @typedef {import('../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../core/comets/selection.js').CometScope} CometScope */

/**
 * @typedef {object} CometBar
 * @property {HTMLElement} element hidden while the database is empty
 * @property {() => Readonly<CometScope>} scope the comets its view is over, as they are now
 * @property {(multiple: boolean, comet?: Comet | null) => void} show All or One comet, and a comet to choose,
 *   if one is given and the database has it
 * @property {() => void} find opens the switcher, if the bar has it
 * @property {() => void} start its view is shown: the bar follows the comet, the selection and the time
 * @property {() => void} stop its view is hidden: it follows nothing, and the switcher closes
 */

/** how often the values are computed again */
const REFRESH_MS = 60_000;

/**
 * @param {Pick<import('./context.js').AppContext, 'chosenComet' | 'selection' | 'database' | 'settings' | 'observations' | 'clock'>} context
 * @param {() => void} onChange after the scope has changed, or may have while the view was hidden
 * @returns {CometBar}
 */
export function createCometBar({ chosenComet, selection, database, settings, observations, clock }, onChange) {
	/** whether the view is over all comets */
	let multiple = false;

	const switcher = createCometSwitcher({
		// in database order, which is by designation
		comets: () => database.state.get().comets,
		quickComets: () => selection.state.get().comets,
		value: observations.value,
		now: clock.now,
		onChoose: chosenComet.choose
	});
	const values = el('div', { class: 'comet-bar__values' });
	const oneButton = el('button', { type: 'button', class: 'comet-bar__scope' }, 'One comet');
	const allButton = el('button', { type: 'button', class: 'comet-bar__scope' });
	const element = el('div', { class: 'comet-bar', role: 'group', 'aria-label': 'Comet' },
		switcher.element, values, el('div', { class: 'comet-bar__scopes', role: 'group', 'aria-label': 'One comet or all' }, oneButton, allButton));

	function showValues() {
		const comet = chosenComet.state.get();
		if (multiple || !comet) return;
		const now = clock.now();
		values.replaceChildren(
			...barValues(comet, now, settings.settings.get().location).map(({ key, label, name, text, trend }) =>
				el('span', { class: 'comet-bar__value', 'data-key': key, title: name },
					el('span', { class: 'comet-bar__label' }, label), ' ', text, ' ',
					el('span', { class: `comet-bar__trend comet-bar__trend--${trend.tone}`, 'data-trend': trend.tone }, trend.arrow))),
			el('span', { class: 'comet-bar__value', 'data-key': 'Tn' }, perihelionText(observations.nearestPerihelion(comet), now)));
	}

	function render() {
		const { comets, total } = selection.state.get();
		element.hidden = total === 0;
		// on All the comet plays no part
		const leaves = multiple && switcher.element.contains(document.activeElement);
		if (multiple || total === 0) switcher.close();
		switcher.element.hidden = values.hidden = multiple;
		// to the button that brings the switcher back
		if (leaves) oneButton.focus();
		switcher.show(chosenComet.state.get());
		oneButton.setAttribute('aria-pressed', String(!multiple));
		allButton.setAttribute('aria-pressed', String(multiple));
		allButton.textContent = `All ${comets.length}`;
		allButton.disabled = comets.length === 0;
		showValues();
		onChange();
	}

	/** @param {boolean} next */
	function setMultiple(next) {
		if (next === multiple) return;
		multiple = next;
		render();
	}

	// a page that was hidden may have missed some minutes
	function refresh() {
		if (document.visibilityState === 'visible') showValues();
	}

	oneButton.addEventListener('click', () => setMultiple(false));
	allButton.addEventListener('click', () => setMultiple(true));

	/** @type {ReadonlyArray<() => void> | null} */
	let following = null;
	return Object.freeze({
		element,
		scope: () => Object.freeze({ multiple, comets: selection.state.get().comets, selected: multiple ? null : chosenComet.state.get() }),
		show(/** @type {boolean} */ next, /** @type {Comet | null | undefined} */ comet) {
			if (comet) chosenComet.choose(comet);
			setMultiple(next);
		},
		find() {
			if (!element.hidden && !multiple) switcher.open();
		},
		start() {
			if (!following) {
				const timer = setInterval(refresh, REFRESH_MS);
				document.addEventListener('visibilitychange', refresh);
				following = [
					chosenComet.state.subscribe(render), selection.state.subscribe(render), settings.settings.subscribe(showValues),
					() => clearInterval(timer), () => document.removeEventListener('visibilitychange', refresh)
				];
			}
			render();
		},
		stop() {
			following?.forEach(stop => stop());
			following = null;
			switcher.close();
		}
	});
}
