// Where a modal dialog is: at its own place, the one its stylesheet or its owner gives it, or where the
// user has moved it by its title, wholly inside the window; all but the questions open again where they
// were left. INTERNALS.md, How the UI is written.
import { query } from '../dom.js';

/** @typedef {{ left: number, top: number }} Corner a top left corner, CSS pixels from the window's */
/** @typedef {{ width: number, height: number }} Size CSS pixels */

/** @typedef {import('../../services/ui-state.js').DialogPlace} Place where the user has put a dialog */
/** @typedef {Pick<import('../../services/ui-state.js').UiStateService, 'dialogPlace' | 'setDialogPlace'>} PlaceMemory */

/** the window has room to move a dialog in; in a narrower one it stays at its own place */
const ROOM = '(width >= 720px)';

/** how far a press on the title moves, CSS pixels, to be a drag and no longer a click */
const DRAG_START = 4;

/**
 * keeps where the dialogs that are remembered were left; none are until the app gives its own
 * @type {PlaceMemory | null}
 */
let memory = null;

/** @param {PlaceMemory} uiState where every dialog shown from now on is remembered */
export function rememberPlaces(uiState) {
	memory = uiState;
}

/**
 * @param {Readonly<Corner>} corner
 * @param {Readonly<Size>} room the window's
 * @returns {Place}
 */
export const placeOf = ({ left, top }, room) => ({ left: left / room.width, top: top / room.height });

/**
 * where a dialog goes to be at a place, or as near to it as the window has all of the dialog in it; one
 * larger than the window keeps its top left corner in it
 * @param {Readonly<Place>} place
 * @param {Readonly<Size>} size the dialog's
 * @param {Readonly<Size>} room the window's
 * @returns {Corner}
 */
export function cornerAt(place, size, room) {
	return {
		left: Math.max(0, Math.min(place.left * room.width, room.width - size.width)),
		top: Math.max(0, Math.min(place.top * room.height, room.height - size.height))
	};
}

const roomOfWindow = () => ({ width: innerWidth, height: innerHeight });

/**
 * @typedef {object} ModalPlace
 * @property {() => void} open puts the dialog, which has just opened, where it was left, or at its own place
 * @property {() => void} keep puts it where it is to be again, once the window's size has changed
 */

/**
 * @typedef {object} PlaceOptions
 * @property {() => void} [home] puts the dialog at its own place where its stylesheet can't, by its margin,
 *   as its inset is how far it is moved from there: as it opens, and as its size or the window's changes
 * @property {string} [remember] the name where the user leaves it is remembered under, in this browser;
 *   without one it opens at its own place each time
 */

/**
 * lets the mouse or a pen move a dialog by its title, the element that names it, and a double click there
 * put it back
 * @param {HTMLDialogElement} dialog
 * @param {PlaceOptions} [options]
 * @returns {ModalPlace}
 */
export function createModalPlace(dialog, { home = () => {}, remember } = {}) {
	const title = query(`#${dialog.getAttribute('aria-labelledby')}`, dialog);
	title.classList.add('modal-title');
	/** @type {Place | null} where the user has put it, or null while it is at its own place */
	let place = null;
	/**
	 * the press on the title that moves it: where the pointer and the dialog were as it began
	 * @type {{ pointerId: number, x: number, y: number, corner: Corner } | null}
	 */
	let press = null;
	/** whether the last press on the title has moved it */
	let dragged = false;

	function keep() {
		dialog.style.inset = '';
		if (!dialog.open) return;
		home();
		if (!place || !matchMedia(ROOM).matches) return;
		const own = dialog.getBoundingClientRect();
		const { left, top } = cornerAt(place, own, roomOfWindow());
		const [x, y] = [left - own.left, top - own.top];
		// both sides of each axis, so that the room it has, which its size may depend on, stays the same
		dialog.style.inset = `${y}px ${-x}px ${-y}px ${x}px`;
	}

	/** @param {Place | null} next */
	function leaveAt(next) {
		place = next;
		if (remember !== undefined) memory?.setDialogPlace(remember, place);
	}

	/** whether an event is on the title, where the window has room; a control in the title is itself @param {Event} event */
	function onTitle({ target }) {
		return target instanceof Element && title.contains(target) && !target.closest('a, button, input, select, textarea')
			&& matchMedia(ROOM).matches;
	}

	dialog.addEventListener('pointerdown', event => {
		const { button, pointerId, pointerType, clientX: x, clientY: y } = event;
		if (button !== 0 || pointerType === 'touch' || !onTitle(event)) return;
		// it goes on outside the title, and outside the window
		title.setPointerCapture(pointerId);
		const { left, top } = dialog.getBoundingClientRect();
		press = { pointerId, x, y, corner: { left, top } };
		dragged = false;
	});
	// the press takes no focus from the control that has it, and selects no text
	dialog.addEventListener('mousedown', event => {
		if (onTitle(event)) event.preventDefault();
	});
	dialog.addEventListener('pointermove', ({ pointerId, clientX, clientY }) => {
		if (press?.pointerId !== pointerId) return;
		const [x, y] = [clientX - press.x, clientY - press.y];
		if (!dragged) {
			if (Math.hypot(x, y) < DRAG_START) return;
			dragged = true;
			// a menu open in the dialog would stay behind
			for (const menu of dialog.querySelectorAll('[popover]:popover-open')) /** @type {HTMLElement} */ (menu).hidePopover();
		}
		place = placeOf({ left: press.corner.left + x, top: press.corner.top + y }, roomOfWindow());
		keep();
	});
	// after pointerup, and when the browser ends the press itself
	dialog.addEventListener('lostpointercapture', ({ pointerId }) => {
		if (press?.pointerId !== pointerId) return;
		press = null;
		// where it has stopped at the window's edge, not where the pointer has gone
		if (!dragged || !place || !dialog.open) return;
		const room = roomOfWindow();
		leaveAt(placeOf(cornerAt(place, dialog.getBoundingClientRect(), room), room));
	});
	dialog.addEventListener('dblclick', event => {
		// a click and a drag soon after it are a double click too
		if (dragged || !onTitle(event)) return;
		leaveAt(null);
		keep();
	});
	// what it shows may need more room
	new ResizeObserver(keep).observe(dialog);

	return Object.freeze({
		open() {
			place = remember === undefined ? null : memory?.dialogPlace(remember) ?? null;
			keep();
		},
		keep
	});
}
