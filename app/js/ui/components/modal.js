// Modal dialogs: which one is on top, and the life cycle of one shown for one use: added to the page,
// removed when it closes, and the focus given back to where it was. INTERNALS.md, The shell.

/**
 * the dialogs shown as modals, the top one last, since the browser doesn't tell the order of its top layer;
 * those closed go as the next one is shown
 * @type {ReadonlyArray<HTMLDialogElement>}
 */
let modals = [];

/**
 * shows a dialog as a modal over every other one; each modal is shown by this, so that topModal knows it
 * @param {HTMLDialogElement} dialog
 */
export function showModal(dialog) {
	modals = [...modals.filter(modal => modal.open), dialog];
	dialog.showModal();
}

/**
 * the modal dialog on top, the only one that can be used, or null while none is open
 * @returns {HTMLDialogElement | null}
 */
export const topModal = () => modals.filter(modal => modal.open).at(-1) ?? null;

/**
 * shows a dialog as a modal for one use
 * @param {HTMLDialogElement} dialog
 * @param {object} [options]
 * @param {HTMLElement} [options.host] where the dialog goes
 * @param {() => void} [options.onClose] once it has closed, by the close this returns, by the dialog's
 *   own `close()` or natively (Esc, a `method="dialog"` form)
 * @returns {() => void} closes it; the focus is back when it returns, as a caller that moves the
 *   focus next relies on, where the `close` event would come a task later
 */
export function openModal(dialog, { host = document.body, onClose } = {}) {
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
	showModal(dialog);
	return close;
}
