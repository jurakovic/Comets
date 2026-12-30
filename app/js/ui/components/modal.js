// Modal dialogs: which one is on top, the press outside that closes it, where each one is, and the life
// cycle of one shown for one use: added to the page, removed when it closes, and the focus given back to
// where it was. INTERNALS.md, How the UI is written.
import { createModalPlace } from './modal-place.js';

/**
 * the dialogs shown as modals, the top one last, since the browser doesn't tell the order of its top layer;
 * those closed go as the next one is shown
 * @type {ReadonlyArray<HTMLDialogElement>}
 */
let modals = [];

/** where each dialog shown is, also one that is shown again @type {WeakMap<HTMLDialogElement, import('./modal-place.js').ModalPlace>} */
const places = new WeakMap();

/**
 * the dialog the last press began outside, with no menu open in it; null when it began anywhere else
 * @type {HTMLDialogElement | null}
 */
let pressedOutside = null;

/**
 * the dialog shown last, until it is first clicked: where that is the second click of a double one, the
 * first click opened the dialog
 * @type {HTMLDialogElement | null}
 */
let unclicked = null;

/**
 * whether the pointer is outside a modal dialog: on its backdrop, which covers the window and every
 * dialog under it, and whose events are the dialog's own
 * @param {HTMLDialogElement} dialog
 * @param {MouseEvent} event
 */
function isOutside(dialog, { target, clientX, clientY }) {
	if (target !== dialog) return false;
	const { left, top, right, bottom } = dialog.getBoundingClientRect();
	return clientX < left || clientX >= right || clientY < top || clientY >= bottom;
}

/** @this {HTMLDialogElement} @param {PointerEvent} event */
function onPress(event) {
	// with a menu open the press is the menu's, which the browser closes before the click
	pressedOutside = isOutside(this, event) && !this.querySelector(':popover-open') ? this : null;
}

/**
 * closes the dialog as Esc does. The click is the last event of a press, so nothing under the dialog
 * gets any of it. A text selected in the dialog and let go outside is a click there too
 * @this {HTMLDialogElement} @param {MouseEvent} event
 */
function onClick(event) {
	const ofOpening = unclicked === this && event.detail > 1;
	unclicked = null;
	if (!ofOpening && pressedOutside === this && isOutside(this, event)) this.close();
}

/** keeps every dialog shown in a window whose size has changed */
function onResize() {
	for (const dialog of modals) places.get(dialog)?.keep();
}

/**
 * @typedef {object} ModalOptions
 * @property {() => void} [home] puts the dialog at its own place, by its margin, where its stylesheet
 *   can't: as it opens, and as its size or the window's changes
 */

/**
 * shows a dialog as a modal over every other one, which a press outside closes, as Esc does, and which its
 * title moves: the element that names it (`aria-labelledby`). Each modal is shown by this, so that topModal
 * knows it
 * @param {HTMLDialogElement} dialog
 * @param {ModalOptions} [options] those it is first shown with stay
 */
export function showModal(dialog, options) {
	modals = [...modals.filter(modal => modal.open), dialog];
	let place = places.get(dialog);
	if (!place) {
		place = createModalPlace(dialog, options);
		places.set(dialog, place);
		dialog.addEventListener('pointerdown', onPress);
		dialog.addEventListener('click', onClick);
	}
	// the same one each time, so that the window has it once
	addEventListener('resize', onResize);
	dialog.showModal();
	unclicked = dialog;
	place.open();
}

/**
 * the modal dialog on top, the only one that can be used, or null while none is open
 * @returns {HTMLDialogElement | null}
 */
export const topModal = () => modals.filter(modal => modal.open).at(-1) ?? null;

/**
 * shows a dialog as a modal for one use
 * @param {HTMLDialogElement} dialog
 * @param {ModalOptions & { host?: HTMLElement, onClose?: () => void }} [options] host is where the dialog
 *   goes; onClose is called once it has closed, by the close this returns, by the dialog's own `close()`, as
 *   a press outside does, or natively (Esc, a `method="dialog"` form)
 * @returns {() => void} closes it; the focus is back when it returns, as a caller that moves the
 *   focus next relies on, where the `close` event would come a task later
 */
export function openModal(dialog, { host = document.body, onClose, ...options } = {}) {
	const previous = document.activeElement;
	let closed = false;
	function close() {
		if (closed) return;
		closed = true;
		if (dialog.open) dialog.close();
		dialog.remove();
		if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
		onClose?.();
	}
	dialog.addEventListener('close', close);
	host.append(dialog);
	showModal(dialog, options);
	return close;
}
