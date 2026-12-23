// The Elements view (`FormElements`): the app-wide selection written in an export format, as
// read-only text, with the format's <select>, Save and Copy. INTERNALS.md, Views.
import { elementsFileName, elementsTitle, exportElements } from '../../../core/formats/export.js';
import { EXPORT_FORMATS } from '../../../core/formats/registry.js';
import { localPartsIn } from '../../../core/time/local.js';
import { el, saveFile } from '../../dom.js';

/** what Copy says when the browser refuses the clipboard */
const COPY_FAILED = 'The elements could not be copied.';

/**
 * @param {import('../../shell/context.js').AppContext} context
 * @returns {import('../../shell/router.js').View}
 */
export function createElementsView({ selection, notify, clock }) {
	const title = el('h1', { id: 'view-title-elements' });
	const format = el('select', { id: 'elements-format', class: 'elements-view__format' },
		...EXPORT_FORMATS.map(({ key, name }) => el('option', { value: key }, name)));
	const saveButton = el('button', { type: 'button', class: 'button' }, 'Save');
	const copyButton = el('button', { type: 'button', class: 'button' }, 'Copy');
	const output = el('pre', { class: 'elements-view__text', tabindex: '0' });
	const element = el('section', { class: 'elements-view', 'data-view': 'elements', 'aria-labelledby': 'view-title-elements' },
		title,
		el('div', { class: 'elements-view__tools' }, el('label', { for: format.id }, 'Format'), format, saveButton, copyButton),
		output);

	/** the text shown, with CRLF line endings */
	let text = '';

	/**
	 * the selection in the format chosen, written again as either changes and as the view shows; the
	 * desktop writes it only as the format changes, so an open form keeps the text of an older selection
	 */
	function render() {
		const { comets } = selection.state.get();
		title.textContent = elementsTitle(format.value);
		// without a comet there is at most the format's header, which is no element file
		saveButton.disabled = comets.length === 0;
		copyButton.disabled = comets.length === 0;
		const written = exportElements(format.value, comets, clock.now());
		// the same text keeps its place, as when a dialog over the view closes; a new one starts at its top
		if (written === text) return;
		text = written;
		// shown with LF line endings, which browsers draw as the line breaks they are
		output.textContent = text.replaceAll('\r\n', '\n');
		output.scrollTo(0, 0);
	}

	/**
	 * the text shown, as a file; nothing is said after it, where the desktop says "Export complete.",
	 * since the page does not hear whether the browser saved the file
	 */
	function save() {
		if (selection.state.get().comets.length === 0) return;
		saveFile(elementsFileName(format.value, localPartsIn(clock.timeZone())(clock.now())), new Blob([text], { type: 'text/plain' }));
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(text.replaceAll('\r\n', '\n'));
		} catch {
			notify(COPY_FAILED, { kind: 'error' });
		}
	}

	format.addEventListener('change', render);
	saveButton.addEventListener('click', save);
	copyButton.addEventListener('click', () => { copy(); });

	/** @type {(() => void) | null} */
	let unsubscribe = null;
	return {
		element,
		show() {
			unsubscribe ??= selection.state.subscribe(render);
			// what changed while it was hidden: the selection, or today's date, which some formats write
			render();
		},
		hide() {
			unsubscribe?.();
			unsubscribe = null;
		},
		save
	};
}
