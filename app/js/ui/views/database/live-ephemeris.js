// The live block, the details' group Now: a date picker whose instant ticks once a second, and the
// comet's values at it with their trends. The clock's rules are core/time/live-clock.js, the rows'
// core/comets/details.js. INTERNALS.md, Views.
import { ephemeris } from '../../../core/astro/ephemeris.js';
import { liveRows } from '../../../core/comets/details.js';
import { instantToJd, jdToInstant } from '../../../core/time/julian.js';
import { createLiveClock, pickLiveClock, resumeLiveClock, tickDelay, tickLiveClock } from '../../../core/time/live-clock.js';
import { createDatePicker } from '../../components/date-picker.js';
import { el } from '../../dom.js';
import { createDetailGroup } from './detail-group.js';

/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../core/astro/ephemeris.js').Ephemeris} Ephemeris */

/**
 * @typedef {object} LiveEphemeris
 * @property {HTMLElement} element
 * @property {(comet: Comet | null, Tn: number | null) => void} show the comet, its `Tn` for the
 *   Perihelion Date preset; none for null, which stops the ticks. A stopped block computes when it
 *   starts
 * @property {() => void} start the owner is shown: ticking resumes; nothing while it is started
 * @property {() => void} stop the owner is hidden or gone: ticking stops, nothing is left listening,
 *   and what is open closes, as by close
 * @property {() => void} close closes the date editor, whose date is dropped, or the presets menu, if one
 *   is open; the ticking goes on
 */

/**
 * @param {object} options
 * @param {import('../../../services/ports.js').Clock} options.clock
 * @param {() => import('../../../core/astro/ephemeris.js').Observer} options.observer
 * @param {(instant: number) => void} options.onInstant the instant shown, with each tick and each date
 *   picked; also without a comet
 * @returns {LiveEphemeris}
 */
export function createLiveEphemeris({ clock, observer, onInstant }) {
	let live = createLiveClock(clock.now());
	/** @type {Comet | null} */
	let comet = null;
	/** @type {Ephemeris | null} */
	let previous = null;
	let started = false;
	/** @type {ReturnType<typeof setTimeout> | null} */
	let timer = null;

	const rows = el('dl', { class: 'comet-details__rows live-ephemeris__rows', 'aria-live': 'off' });
	const picker = createDatePicker({
		value: live.shownAt,
		now: () => clock.now(),
		timeZone: () => clock.timeZone(),
		label: 'Ephemeris date',
		onChange: instant => {
			// picking a date restarts the clock from it; the ticks keep their boundaries
			live = pickLiveClock(instant);
			computeFirst();
		}
	});
	const element = createDetailGroup('Now', rows, picker.element);
	element.classList.add('live-ephemeris');

	function showInstant() {
		picker.setValue(live.shownAt);
		onInstant(live.shownAt);
	}

	/** @param {number} instant */
	const at = instant => ephemeris(/** @type {Comet} */ (comet), instantToJd(instant), observer());

	function render() {
		if (!comet || !previous) {
			rows.replaceChildren();
			return;
		}
		const record = at(live.shownAt);
		rows.replaceChildren(...liveRows(record, previous, observer().latitude).flatMap(({ key, label, value, unit, trend }) => [
			el('dt', { class: 'comet-details__label', 'data-key': key }, label),
			el('dd', { class: 'comet-details__value', 'data-key': key },
				el('span', { class: 'comet-details__number' }, value),
				unit ? el('span', { class: 'comet-details__unit' }, unit) : '',
				el('span', { class: `live-ephemeris__trend live-ephemeris__trend--${trend.tone}`, 'data-trend': trend.tone }, trend.arrow))
		]));
		previous = record;
	}

	// the first values compare with the instant 1 s earlier
	function computeFirst() {
		showInstant();
		previous = comet ? at(live.shownAt - 1000) : null;
		render();
	}

	const running = () => started && comet !== null && document.visibilityState === 'visible';

	// a tick pending is never cancelled while the clock runs: that would lose its second
	function keepTicking() {
		if (!running()) {
			if (timer !== null) clearTimeout(timer);
			timer = null;
			return;
		}
		if (timer !== null) return;
		timer = setTimeout(() => {
			timer = null;
			if (!running()) return;
			live = tickLiveClock(live);
			showInstant();
			render();
			keepTicking();
		}, tickDelay(clock.now()));
	}

	// back from a pause, or to a new comet: following the clock shows now, a picked date stays
	function resume() {
		live = resumeLiveClock(live, clock.now());
		computeFirst();
		keepTicking();
	}

	const onVisibility = () => {
		if (document.visibilityState === 'visible') resume();
		else keepTicking();
	};

	return Object.freeze({
		element,
		show(/** @type {Comet | null} */ next, /** @type {number | null} */ Tn) {
			comet = next;
			picker.setPerihelionDate(Tn === null ? null : jdToInstant(Tn));
			if (started) resume();
		},
		start() {
			// the owner's show() runs again when a dialog route over it closes, and its show() of the
			// comet has resumed the block already
			if (started) return;
			document.addEventListener('visibilitychange', onVisibility);
			started = true;
			resume();
		},
		stop() {
			picker.close();
			started = false;
			document.removeEventListener('visibilitychange', onVisibility);
			keepTicking();
		},
		close: picker.close
	});
}
