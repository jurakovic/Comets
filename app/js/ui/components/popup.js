// A popup at a control, such as a filter's editor at its chip or the comets to choose from under their button:
// a popover that stays at the control as the window's size changes, and that its owner, a press outside or Tab
// out of it closes. INTERNALS.md, How the UI is written.
import { placeAt } from './popover-place.js';

/**
 * @typedef {object} Popup
 * @property {(control: HTMLElement) => void} open opens it at a control; the focus is its owner's to move
 * @property {() => void} place puts it at its control again, which may have moved
 * @property {() => void} close
 */

/**
 * @param {HTMLElement} element a `popover="auto"`
 * @param {() => void} onClose as it closes, however it does
 * @returns {Popup}
 */
export function createPopup(element, onClose) {
	/** @type {HTMLElement | null} the control it is at, while it is open */
	let anchor = null;
	/** whether Tab is what moves the focus */
	let tabbing = false;

	function place() {
		if (anchor) placeAt(element, anchor);
	}

	function close() {
		if (element.matches(':popover-open')) element.hidePopover();
	}

	element.addEventListener('keydown', event => { tabbing = event.key === 'Tab'; });
	element.addEventListener('keyup', () => { tabbing = false; });
	// not by a press, which closes it only once it is over, so that what is pressed doesn't move under it
	element.addEventListener('focusout', ({ relatedTarget }) => {
		if (tabbing && relatedTarget instanceof Node && !element.contains(relatedTarget)) close();
	});
	element.addEventListener('beforetoggle', event => {
		if (/** @type {ToggleEvent} */ (event).newState !== 'closed') return;
		anchor = null;
		removeEventListener('resize', place);
		onClose();
	});

	return Object.freeze({
		open(/** @type {HTMLElement} */ control) {
			anchor = control;
			tabbing = false;
			element.showPopover();
			place();
			addEventListener('resize', place);
		},
		place,
		close
	});
}
