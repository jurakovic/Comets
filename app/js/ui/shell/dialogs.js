// Confirmation questions: modal dialogs answered by a button, closed as a No by Esc, by a press outside,
// or by the view that asked once another shows. While one is open, the Esc command closes the top dialog,
// which may be another one over it. INTERNALS.md, The shell.
import { openModal, topModal } from '../components/modal.js';
import { el } from '../dom.js';

/**
 * @typedef {object} ConfirmOptions
 * @property {string} message the question
 * @property {HTMLElement | null} owner the element of the view that asks, whose `hide()` dismisses
 *   the question; null where no view asks, so that the question stays open whichever view shows
 * @property {string} [yes] the button that answers true
 * @property {string} [no] the button that answers false, as Esc and a press outside do
 */

/**
 * @typedef {object} Dialogs
 * @property {(options: ConfirmOptions) => Promise<boolean>} confirm
 * @property {() => boolean} isOpen whether a question is open, on top or under another dialog
 * @property {() => void} closeTop closes the top dialog: the question, as a No, or one opened over it, as
 *   Forward opens the Update dialog
 * @property {(owner: HTMLElement) => void} dismiss answers the question the owner has open No, if there is one
 */

/**
 * @param {HTMLElement} host where the dialogs go
 * @returns {Dialogs}
 */
export function createDialogs(host) {
	/** @type {Array<{ owner: HTMLElement | null, cancel: () => void }>} the open questions */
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
				open.push(question);
				// closed by closeTop, by a press outside, or by the browser's own Esc when the key never reaches the command
				const close = openModal(dialog, { host, onClose: cancel });
				yesButton.focus();
			});
		},
		isOpen: () => open.length > 0,
		// a dialog over the question isn't left to the browser's own Esc, which closes together the dialogs
		// opened with no click or key before them, as start-up's question and the Update dialog may be
		closeTop: () => { topModal()?.close(); },
		dismiss(owner) {
			for (const question of open.filter(q => q.owner === owner)) question.cancel();
		}
	});
}
