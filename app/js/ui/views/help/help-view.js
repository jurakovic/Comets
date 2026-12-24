// The Help view: the controls, the app-wide keys listed from the command registry, and About.
// INTERNALS.md, Views.
import { keyRuns } from '../../shell/shortcuts.js';
import { el } from '../../dom.js';
import { POINTER_CONTROLS } from '../orbit/pointer-input.js';
import { VIEWER_KEYS } from '../orbit/viewer-keys.js';
import { APP_VERSION, COPYRIGHT, CREDITS, LICENCE, REFERENCES, REPOSITORY } from './about.js';

/** @param {import('./about.js').Line} line */
const lineOf = line => line.map(part => typeof part === 'string'
	? part
	: el('a', { href: part[1], target: '_blank', rel: 'noopener' }, part[0]));

/**
 * what the user can do, each with what it does
 * @param {string} heading of the controls
 * @param {ReadonlyArray<{ control: ReadonlyArray<Node | string>, label: string }>} rows
 */
function controlsTable(heading, rows) {
	return el('table', { class: 'help-view__controls' },
		el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, heading), el('th', { scope: 'col' }, 'Action'))),
		el('tbody', {}, ...rows.map(({ control, label }) => el('tr', {}, el('td', {}, ...control), el('td', {}, label)))));
}

/** @param {string} label */
const key = label => el('kbd', {}, label);

/**
 * the keys of commands: `F, /`, `O then 1–8`
 * @param {ReadonlyArray<Pick<import('../../shell/shortcuts.js').Command, 'keys' | 'label'>>} commands
 */
function keysTable(commands) {
	return controlsTable('Keys', commands.filter(({ keys }) => keys.length > 0).map(({ keys, label }) => ({
		control: keyRuns(keys).flatMap(({ after, first, last }, index) => [
			index > 0 ? ', ' : '', ...(after ? [key(after), ' then '] : []), key(first), ...(last ? ['–', key(last)] : [])
		]),
		label
	})));
}

/**
 * @param {import('../../shell/context.js').AppContext} context
 * @returns {import('../../shell/router.js').View}
 */
export function createHelpView({ commands }) {
	const controls = el('div', {});
	const element = el('section', { class: 'help-view', 'data-view': 'help', 'aria-labelledby': 'view-title-help' },
		el('h1', { id: 'view-title-help' }, 'Help'),
		el('h2', {}, 'Controls'),
		el('h3', {}, 'Everywhere'),
		controls,
		el('h3', {}, 'Orbit Viewer'),
		controlsTable('Mouse and touch', POINTER_CONTROLS.map(({ control, label }) => ({ control: [control], label }))),
		el('p', {}, 'The keys work while the pointer is over the picture, or the picture has the focus.'),
		keysTable(VIEWER_KEYS),
		el('h2', {}, 'About'),
		el('p', { class: 'help-view__version' }, `Comets ${APP_VERSION}`),
		el('p', {}, COPYRIGHT),
		el('p', {}, el('a', { href: REPOSITORY, target: '_blank', rel: 'noopener' }, REPOSITORY)),
		el('h3', {}, 'Credits'),
		...CREDITS.map(line => el('p', {}, ...lineOf(line))),
		el('h3', {}, 'References'),
		...REFERENCES.flatMap(({ title, lines }) => [el('h4', {}, title), el('ul', {}, ...lines.map(line => el('li', {}, ...lineOf(line))))]),
		el('h3', {}, 'Licence'),
		el('p', {}, LICENCE));

	return {
		element,
		// the registry can change while the app runs, so the list is built afresh
		show() { controls.replaceChildren(keysTable(commands.list())); },
		hide() {}
	};
}
