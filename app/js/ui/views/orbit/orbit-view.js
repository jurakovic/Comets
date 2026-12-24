// The Orbit viewer (`FormOrbitViewer`, `OrbitViewerControl`): the canvas with the toolbox beside it,
// over one state, which the toolbox's controls change (core/orbit/viewer.js). INTERNALS.md, Views.
import { bodiesOver } from '../../../core/orbit/bodies.js';
import { frameOf } from '../../../core/orbit/scene.js';
import { openViewer, readAgain, viewerTitle } from '../../../core/orbit/viewer.js';
import { instantToJd } from '../../../core/time/julian.js';
import { el } from '../../dom.js';
import { createOrbitCanvas } from './orbit-canvas.js';
import { createToolbox } from './toolbox.js';

/** @typedef {import('../../../core/orbit/viewer.js').ViewerState} ViewerState */

/**
 * @param {import('../../shell/context.js').AppContext} context
 * @returns {import('../../shell/router.js').View}
 */
export function createOrbitView({ selection, database, observations, clock }) {
	const comets = () => database.state.get().comets;
	const nowJd = () => instantToJd(clock.now());

	/** the database the viewer's list was read over */
	let listDatabase = comets();
	/** opened over a copy of the app-wide selection, which it does not follow afterwards @type {ViewerState} */
	let state = opened();
	/** where the bodies of the last frame were @type {import('../../../core/orbit/bodies.js').BodiesAtDate | null} */
	let bodies = null;
	/** the comets the canvas was last given */
	let loaded = state.comets;

	const title = el('h1', { id: 'view-title-orbit' });
	const canvas = createOrbitCanvas(size => {
		bodies = bodiesOver(bodies, state.comets, instantToJd(state.date));
		return frameOf(state, bodies, size);
	});
	const toolbox = createToolbox({ change, database: comets, value: observations.value, now: clock.now, timeZone: clock.timeZone });
	toolbox.element.id = 'orbit-toolbox';
	const toolboxButton = el('button', { type: 'button', class: 'button', 'aria-expanded': 'true', 'aria-controls': toolbox.element.id }, 'Toolbox');
	const element = el('section', { class: 'orbit-view', 'data-view': 'orbit', 'aria-labelledby': title.id },
		el('header', { class: 'orbit-view__header' }, title, el('div', { class: 'orbit-view__tools' }, toolboxButton)),
		el('div', { class: 'orbit-view__body' }, toolbox.element, el('div', { class: 'orbit-view__canvas' }, canvas.element)));

	function opened() {
		const { comets: list, filters, sort } = selection.state.get();
		return openViewer(Object.freeze({ comets: list, filters, sort }), observations.value, clock.now(), nowJd());
	}

	/** @param {(state: ViewerState) => ViewerState} next the change the user makes */
	function change(next) {
		state = next(state);
		render();
	}

	function render() {
		title.textContent = viewerTitle(state);
		// also where the state is the same: a control may show what the change did not accept
		toolbox.show(state);
		if (state.comets !== loaded) {
			loaded = state.comets;
			canvas.setOrbits(loaded);
		}
		canvas.draw();
	}

	/** the viewer's list read again if the database has changed since */
	function follow() {
		if (comets() === listDatabase) return;
		listDatabase = comets();
		change(current => readAgain(current, listDatabase, observations.value, nowJd()));
	}

	toolboxButton.addEventListener('click', () => {
		toolbox.element.hidden = !toolbox.element.hidden;
		toolboxButton.setAttribute('aria-expanded', String(!toolbox.element.hidden));
	});
	render();

	/** @type {(() => void) | null} */
	let unsubscribe = null;
	return {
		element,
		show() {
			unsubscribe ??= database.state.subscribe(follow);
			follow();
		},
		hide() {
			toolbox.close();
			unsubscribe?.();
			unsubscribe = null;
		}
	};
}
