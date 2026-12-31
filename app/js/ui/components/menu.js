// A menu under a button: a popover whose entries are built each time it opens, with the arrow
// keys, Home and End among them, Esc to close, and focus back on the button. The sort menu, the
// date presets, the comet picker's quick select and the comet table's columns are menus. INTERNALS.md,
// How the UI is written.
import { el, modifierHeld } from '../dom.js';

/**
 * an entry: an action, a choice marked when it is the current one (`checked`), a checkbox (`checkbox`),
 * which leaves the menu open and whose run checks or unchecks it, a link, or a separator
 * @typedef {{ separator: true } | { label: string, href: string }
 *   | { label: string, checkbox: boolean, disabled: boolean, run: () => void }
 *   | { label: string, checked?: boolean, run: () => void }} MenuEntry
 */

/**
 * @typedef {object} Menu
 * @property {HTMLElement} element the button and its menu
 * @property {HTMLButtonElement} button
 * @property {() => void} close
 */

/** room kept between the menu and the window's edges, in px */
const EDGE = 8;

let ids = 0;

/**
 * @param {object} options
 * @param {string | Node} options.label the button's content
 * @param {string} options.name the menu's accessible name, and the button's when its content
 *   is not text
 * @param {() => ReadonlyArray<MenuEntry>} options.entries what the menu shows, read as it opens
 * @param {string} [options.className] added to the element
 * @returns {Menu}
 */
export function createMenu({ label, name, entries, className = '' }) {
	const id = `menu-${++ids}`;
	const button = el('button', {
		type: 'button', class: 'menu__button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-controls': id,
		'aria-label': typeof label === 'string' ? undefined : name
	}, label);
	const list = el('div', { id, class: 'menu__list', role: 'menu', 'aria-label': name, popover: 'auto' });
	button.popoverTargetElement = list;
	const element = el('div', { class: `menu ${className}`.trim() }, button, list);

	/** the entries the keys go to */
	const items = () => [.../** @type {NodeListOf<HTMLElement>} */ (list.querySelectorAll('button:not(:disabled), a'))];

	function close() {
		if (list.matches(':popover-open')) list.hidePopover();
	}

	/**
	 * @param {string} text
	 * @param {Record<string, string | boolean | undefined>} attributes
	 * @param {(item: HTMLElement) => void} run on a click
	 */
	function itemOf(text, attributes, run) {
		const item = el('button', { type: 'button', class: 'menu__item', tabindex: '-1', ...attributes }, text);
		item.addEventListener('click', () => run(item));
		return item;
	}

	/** @param {MenuEntry} entry */
	function build(entry) {
		if ('separator' in entry) return el('div', { class: 'menu__separator', role: 'separator' });
		if ('href' in entry) {
			const link = el('a', { class: 'menu__item menu__item--link', role: 'menuitem', tabindex: '-1', href: entry.href }, entry.label);
			link.addEventListener('click', close);
			return link;
		}
		if ('checkbox' in entry) {
			return itemOf(entry.label, { role: 'menuitemcheckbox', 'aria-checked': String(entry.checkbox), disabled: entry.disabled }, item => {
				entry.run();
				item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
				// Safari gives a button clicked no focus, which the keys go on from
				item.focus();
			});
		}
		const checkable = entry.checked !== undefined;
		return itemOf(entry.label, { role: checkable ? 'menuitemradio' : 'menuitem', 'aria-checked': checkable ? String(entry.checked) : undefined }, () => {
			close();
			button.focus();
			entry.run();
		});
	}

	// below the button, or above it when it fits only there; on the roomier side, scrolling, when
	// it fits on neither; within the window
	function place() {
		const anchor = button.getBoundingClientRect();
		list.style.maxHeight = '';
		const { width, height } = list.getBoundingClientRect();
		const roomBelow = innerHeight - EDGE - anchor.bottom;
		const roomAbove = anchor.top - EDGE;
		const below = height <= roomBelow || roomBelow >= roomAbove;
		const shown = Math.min(height, Math.max(0, below ? roomBelow : roomAbove));
		list.style.maxHeight = `${shown}px`;
		list.style.top = `${below ? anchor.bottom : anchor.top - shown}px`;
		list.style.left = `${Math.max(EDGE, Math.min(anchor.left, innerWidth - EDGE - width))}px`;
		list.style.visibility = '';
	}

	list.addEventListener('beforetoggle', event => {
		if (/** @type {ToggleEvent} */ (event).newState !== 'open') return;
		list.replaceChildren(...entries().map(build));
		// unseen until placed: the toggle event comes a task later, after a frame may be drawn
		list.style.visibility = 'hidden';
	});
	list.addEventListener('toggle', event => {
		const open = /** @type {ToggleEvent} */ (event).newState === 'open';
		button.setAttribute('aria-expanded', String(open));
		if (!open) return;
		place();
		const all = items();
		(all.find(item => item.matches('[role="menuitemradio"][aria-checked="true"]')) ?? all[0])?.focus();
	});
	list.addEventListener('keydown', event => {
		const all = items();
		const at = all.indexOf(/** @type {HTMLElement} */ (document.activeElement));
		/** @type {Record<string, () => number>} */
		const moves = {
			ArrowDown: () => (at + 1) % all.length,
			ArrowUp: () => (at - 1 + all.length) % all.length,
			Home: () => 0,
			End: () => all.length - 1
		};
		// an arrow, Home or End with a modifier is the browser's, as Alt+Home is the home page
		if (event.key in moves && !modifierHeld(event) && all.length > 0) {
			event.preventDefault();
			all[moves[event.key]()].focus();
		} else if (event.key === 'Escape') {
			// the menu's own: the app's Esc would close a dialog the menu is in
			event.preventDefault();
			event.stopPropagation();
			close();
			button.focus();
		} else if (event.key === 'Tab') {
			close();
		}
	});

	return Object.freeze({ element, button, close });
}
