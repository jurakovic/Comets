// The comet switcher: a button with the chosen comet's name, and a popup under it that chooses another: a field
// over the list of comets, which it narrows to those a name finds, and the quick selections. INTERNALS.md, How
// the UI is written.
import { cometTooltip } from '../../core/comets/comet-bar.js';
import { matchingComets } from '../../core/comets/find.js';
import { QUICK_SELECTIONS, quickSelect } from '../../core/comets/selection.js';
import { instantToJd } from '../../core/time/julian.js';
import { el } from '../dom.js';
import { createCometList } from './comet-list.js';
import { createPopup } from './popup.js';

/** @typedef {import('../../core/comets/comet.js').Comet} Comet */

/** what the popup is for, as its name and its field's, and in the field while it is empty */
const LABEL = 'Find a comet';

/**
 * @typedef {object} CometSwitcher
 * @property {HTMLElement} element the button and its popup
 * @property {(comet: Comet | null) => void} show the comet chosen
 * @property {() => void} open opens the popup, or goes to its field where it is open
 * @property {() => void} close
 */

let ids = 0;

/**
 * @param {object} options
 * @param {() => ReadonlyArray<Comet>} options.comets those the list has, in its order, read as the popup opens
 * @param {() => ReadonlyArray<Comet>} options.quickComets those a quick selection is made over, read then too
 * @param {import('../../core/comets/properties.js').ValueAccessor} options.value
 * @param {() => number} options.now for Closest to perihelion
 * @param {(comet: Comet) => void} options.onChoose after the user chooses, the popup closed
 * @returns {CometSwitcher}
 */
export function createCometSwitcher({ comets, quickComets, value, now, onChoose }) {
	const prefix = `comet-switcher-${++ids}`;
	const button = el('button', {
		type: 'button', class: 'comet-switcher__button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': prefix, 'aria-keyshortcuts': '/'
	});
	const field = el('input', {
		type: 'text', class: 'text-field comet-switcher__field', placeholder: LABEL, 'aria-label': LABEL,
		autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search'
	});
	const list = createCometList({ label: 'Comets', field, onClick: choose });
	const quick = QUICK_SELECTIONS.map(({ key, label }) => {
		const element = el('button', { type: 'button', class: 'button' }, label);
		element.addEventListener('click', () => {
			const comet = quickSelect(quickComets(), key, value, instantToJd(now()));
			if (comet) choose(comet);
		});
		return element;
	});
	const element = el('div', { id: prefix, class: 'comet-switcher__popup', role: 'dialog', 'aria-label': LABEL, popover: 'auto' },
		field, list.element,
		el('div', { class: 'comet-switcher__quick', role: 'group', 'aria-labelledby': `${prefix}-quick` },
			el('span', { id: `${prefix}-quick`, class: 'comet-switcher__label' }, 'Quick select'), ...quick));
	const popup = createPopup(element, () => button.setAttribute('aria-expanded', 'false'));
	// it is opened and closed here, not by the browser, for which a press on its button is no press outside
	button.popoverTargetElement = element;

	/** @type {Comet | null} */
	let chosen = null;
	/** the comets the list has while nothing is typed @type {ReadonlyArray<Comet>} */
	let all = [];

	function open() {
		if (!element.matches(':popover-open')) {
			all = comets();
			field.value = '';
			for (const entry of quick) entry.disabled = quickComets().length === 0;
			// a key may open it while the page is scrolled past it
			button.scrollIntoView({ block: 'nearest' });
			popup.open(button);
			button.setAttribute('aria-expanded', 'true');
			// selected anew, so that the chosen comet is scrolled to, also in a list that stayed as it was
			list.show(all, -1);
			showFound();
			popup.place();
		}
		field.focus();
	}

	function close() {
		popup.close();
		button.focus();
	}

	/** @param {Comet} comet */
	function choose(comet) {
		close();
		onChoose(comet);
	}

	/** the comets what is typed finds, from the first one; all of them, from the one chosen, while nothing is */
	function showFound() {
		const found = field.value === '' ? all : matchingComets(all, field.value);
		list.show(found, field.value === '' && chosen ? found.indexOf(chosen) : found.length > 0 ? 0 : -1);
	}

	// the tooltip, built as it is about to be seen, since the current values age
	function describe() {
		if (chosen) button.title = cometTooltip(chosen, value);
	}

	button.addEventListener('click', event => {
		event.preventDefault();
		if (element.matches(':popover-open')) close();
		else open();
	});
	button.addEventListener('pointerenter', describe);
	button.addEventListener('focus', describe);
	field.addEventListener('input', showFound);
	field.addEventListener('keydown', event => {
		// while a text is composed it is the text's
		if (event.key !== 'Enter' || event.isComposing) return;
		event.preventDefault();
		const comet = list.selected();
		if (comet) choose(comet);
	});
	element.addEventListener('keydown', event => {
		if (event.key !== 'Escape' || event.isComposing) return;
		event.preventDefault();
		close();
	});

	return Object.freeze({
		element: el('div', { class: 'comet-switcher' }, button, element),
		show(/** @type {Comet | null} */ comet) {
			chosen = comet;
			button.textContent = comet?.full ?? '';
			describe();
		},
		open,
		close: popup.close
	});
}
