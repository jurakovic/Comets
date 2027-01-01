// A comet's details under its name, with JPL Info beside it: the groups Now, the live block, and
// Perihelion, and beside them Orbital elements, all under the comet's orbit where the owner gives one;
// or, until the owner shows them together, tabs: Ephemeris with the first two, Orbital elements, and
// Orbit. What the rows say is core/comets/details.js. INTERNALS.md, Views.
import { elementsRows, jplUrl, perihelionRows } from '../../../core/comets/details.js';
import { el, modifierHeld } from '../../dom.js';
import { createDetailGroup } from './detail-group.js';
import { createLiveEphemeris } from './live-ephemeris.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../core/comets/details.js').DetailRow} DetailRow */

/**
 * @typedef {object} CometDetails
 * @property {HTMLElement} element
 * @property {(comet: Comet | null) => void} show the comet's details; none for null
 * @property {(together: boolean) => void} setTogether every group at once, and the orbit, or the tabs,
 *   with the one selected before
 * @property {() => void} switchTab the next tab, as a double click on the import result browser's list
 *   does; nothing while the groups show together
 * @property {() => void} start the owner is shown: the live clock ticks
 * @property {() => void} stop the owner is hidden or gone: the live clock stops, and its date editor or
 *   presets menu closes, if one is open
 * @property {() => void} close closes the live block's date editor or presets menu, if one is open
 */

let ids = 0;

/**
 * rows as a description list: label and symbol, then value and unit
 * @param {HTMLElement} list
 * @param {ReadonlyArray<DetailRow>} rows
 */
function showRows(list, rows) {
	list.replaceChildren(...rows.flatMap(({ key, label, symbol, value, unit }) => [
		el('dt', { class: 'comet-details__label', 'data-key': key }, label, symbol ? el('span', { class: 'comet-details__symbol' }, symbol) : ''),
		el('dd', { class: 'comet-details__value', 'data-key': key }, el('span', { class: 'comet-details__number' }, value), unit && value ? el('span', { class: 'comet-details__unit' }, unit) : '')
	]));
}

/**
 * @param {object} options
 * @param {import('../../../core/comets/properties.js').ValueAccessor} options.value the session
 *   values (`Tn`, `Perih*`) of the Perihelion group
 * @param {import('../../../services/ports.js').Clock} options.clock for the live block
 * @param {() => import('../../../core/astro/ephemeris.js').Observer} options.observer the location
 * @param {import('./comet-orbit.js').CometOrbit} [options.orbit] which gets the comet, and the live
 *   block's date
 * @returns {CometDetails}
 */
export function createCometDetails({ value, clock, observer, orbit }) {
	const prefix = `comet-details-${++ids}`;
	const perihelion = el('dl', { class: 'comet-details__rows' });
	const elements = el('dl', { class: 'comet-details__rows' });
	const name = el('h2', { class: 'comet-details__name' });
	const jpl = el('a', { class: 'button', href: '', target: '_blank', rel: 'noopener' }, 'JPL Info');
	const live = createLiveEphemeris({ clock, observer, onInstant: instant => orbit?.setDate(instant) });
	const orbitPanel = orbit && el('div', { class: 'comet-details__panel comet-details__orbit' }, orbit.element);

	const tabs = [
		{ label: 'Ephemeris', panel: el('div', { class: 'comet-details__panel comet-details__ephemeris' }, live.element, createDetailGroup('Perihelion', perihelion)) },
		{ label: 'Orbital elements', panel: el('div', { class: 'comet-details__panel' }, createDetailGroup('Orbital elements', elements)) },
		...(orbitPanel ? [{ label: 'Orbit', panel: orbitPanel }] : [])
	].map(({ label, panel }, index) => {
		const tab = el('button', {
			type: 'button', role: 'tab', id: `${prefix}-tab-${index}`, class: 'comet-details__tab',
			'aria-controls': `${prefix}-panel-${index}`
		}, label);
		panel.id = `${prefix}-panel-${index}`;
		return { tab, panel };
	});
	const tablist = el('div', { class: 'comet-details__tabs', role: 'tablist', 'aria-label': 'Details' }, ...tabs.map(t => t.tab));
	const element = el('div', { class: 'comet-details' },
		el('div', { class: 'comet-details__header' }, name, jpl), tablist, ...tabs.map(t => t.panel));
	/** the tab selected, kept while the groups show together */
	let active = 0;
	let together = false;
	/** @type {Comet | null} */
	let shown = null;

	/** the tabs with the panel of the one selected, or all the panels, which are no tab's then */
	function arrange() {
		element.classList.toggle('comet-details--together', together);
		tablist.hidden = together;
		tabs.forEach(({ tab, panel }, i) => {
			tab.setAttribute('aria-selected', String(i === active));
			tab.tabIndex = i === active ? 0 : -1;
			panel.hidden = !together && i !== active;
			for (const [name, value] of [['role', 'tabpanel'], ['aria-labelledby', tab.id]]) {
				if (together) panel.removeAttribute(name);
				else panel.setAttribute(name, value);
			}
		});
	}

	/** @param {number} index */
	function choose(index) {
		active = (index + tabs.length) % tabs.length;
		arrange();
	}

	function showPerihelion() {
		if (!shown) {
			perihelion.replaceChildren();
			return;
		}
		showRows(perihelion, perihelionRows(shown, {
			Tn: Number(value(shown, 'Tn')),
			PerihEarthDist: Number(value(shown, 'PerihEarthDist')),
			PerihMag: Number(value(shown, 'PerihMag'))
		}, together));
	}

	tabs.forEach(({ tab }, index) => tab.addEventListener('click', () => choose(index)));
	tablist.addEventListener('keydown', event => {
		// a combination is the browser's, as Alt+← is Back
		if (modifierHeld(event)) return;
		/** @type {Record<string, () => number>} */
		const moves = { ArrowRight: () => active + 1, ArrowLeft: () => active - 1, Home: () => 0, End: () => tabs.length - 1 };
		const move = moves[event.key];
		if (!move) return;
		event.preventDefault();
		choose(move());
		tabs[active].tab.focus();
	});
	arrange();

	return Object.freeze({
		element,
		show(/** @type {Comet | null} */ comet) {
			shown = comet;
			element.classList.toggle('comet-details--empty', !comet);
			name.textContent = comet?.full ?? '';
			live.show(comet, comet && Number(value(comet, 'Tn')));
			orbit?.show(comet);
			showPerihelion();
			showRows(elements, comet ? elementsRows(comet) : []);
			jpl.hidden = !comet;
			if (comet) jpl.href = jplUrl(comet);
		},
		setTogether(/** @type {boolean} */ next) {
			if (next === together) return;
			together = next;
			const { activeElement } = document;
			// the first or the last, as it shows, for the Tab key and a screen reader too
			if (orbitPanel) element.insertBefore(orbitPanel, together ? element.firstChild : null);
			arrange();
			showPerihelion();
			// from a group its tab hides now, or from a menu open in it, which would come back with it
			if (tabs.some(({ panel }) => panel.hidden && panel.contains(activeElement))) {
				/** @type {HTMLElement | null | undefined} */ (activeElement?.closest(':popover-open'))?.hidePopover();
				tabs[active].tab.focus();
			} else if (orbitPanel?.contains(activeElement)) {
				// moved, it has lost the focus
				/** @type {HTMLElement} */ (activeElement).focus();
			}
		},
		switchTab() {
			if (!together) choose(active + 1);
		},
		start: live.start,
		stop: live.stop,
		close: live.close
	});
}
