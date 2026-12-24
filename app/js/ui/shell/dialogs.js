// Confirmation dialogs: modal, answered by a button, closed as a No by Esc, or by the view that
// asked once another shows. Open dialogs form a stack, so the Esc command closes the top one.
// INTERNALS.md, The shell.
import { openModal } from '../components/modal.js';
import { el } from '../dom.js';

/**
 * @typedef {object} ConfirmOptions
 * @property {string} message the question
 * @property {HTMLElement | null} owner the element of the view that asks, whose `hide()` dismisses
 *   the question; null where no view asks, so that the question stays open whichever view shows
 * @property {string} [yes] the button that answers true
 * @property {string} [no] the button that answers false, as Esc does
 */

/**
 * @typedef {object} Dialogs
 * @property {(options: ConfirmOptions) => Promise<boolean>} confirm
 * @property {() => boolean} isOpen whether a dialog is open
 * @property {() => void} closeTop closes the top dialog as Esc does
 * @property {(owner: HTMLElement) => void} dismiss answers the question the owner has open No, if there is one
 */

/**
 * @param {HTMLElement} host where the dialogs go
 * @returns {Dialogs}
 */
export function createDialogs(host) {
	/** @type {Array<{ owner: HTMLElement | null, cancel: () => void }>} the open dialogs, the top last */
	const open = [];
	let ids = 0;

	return Object.freeze({
		confirm({ message, owner, yes = 'Yes', no = 'No' }) {
			return new Promise(resolve => {
				const id = `shell-dialog-${++ids}`;
				const yesButton = el('button', { type: 'button', class: 'shell-dialog__button shell-dialog__button--primary' }, yes);
				const noButton = el('button', { type: 'button', class: 'shell-dialog__button' }, no);
				const dialog = el('dialog', { class: 'shell-dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': id },
					el('p', { id, class: 'shell-dialog__message' }, message),
					el('div', { class: 'shell-dialog__actions' }, yesButton, noButton));
				let answered = false;
				/** @param {boolean} value */
				const answer = value => {
					if (answered) return;
					answered = true;
					open.splice(open.indexOf(question), 1);
					close();
					resolve(value);
				};
				const cancel = () => answer(false);
				const question = { owner, cancel };
				yesButton.addEventListener('click', () => answer(true));
				noButton.addEventListener('click', cancel);
				// the browser's own Esc, for when the key never reaches the command
				dialog.addEventListener('cancel', event => {
					event.preventDefault();
					cancel();
				});
				open.push(question);
				const close = openModal(dialog, { host });
				yesButton.focus();
			});
		},
		isOpen: () => open.length > 0,
		closeTop: () => { open.at(-1)?.cancel(); },
		dismiss(owner) {
			for (const question of open.filter(q => q.owner === owner)) question.cancel();
		}
	});
}
