// The Orbit viewer (`FormOrbitViewer`, `OrbitViewerControl`): the canvas with the toolbox beside it,
// over one state, which the toolbox's controls, the pointer on the canvas and the keys change
// (core/orbit/viewer.js). INTERNALS.md, Views.
import { jplUrl } from '../../../core/comets/details.js';
import { bodiesOver } from '../../../core/orbit/bodies.js';
import { zoomCamera } from '../../../core/orbit/camera.js';
import { cometsToFind } from '../../../core/orbit/find.js';
import { dragCamera, moveCamera } from '../../../core/orbit/navigation.js';
import { pickComet } from '../../../core/orbit/picking.js';
import { frameOf } from '../../../core/orbit/scene.js';
import { sceneDate } from '../../../core/orbit/simulation.js';
import { clickCanvas, doubleClickComet, openViewer, readAgain, selectComet, setCamera, viewerTitle } from '../../../core/orbit/viewer.js';
import { instantToJd } from '../../../core/time/julian.js';
import { el } from '../../dom.js';
import { createCommandRegistry, listenForShortcuts } from '../../shell/shortcuts.js';
import { openFind } from './find-comet.js';
import { createHeldKeys } from './held-keys.js';
import { createOrbitCanvas } from './orbit-canvas.js';
import { followPointer } from './pointer-input.js';
import { createToolbox } from './toolbox.js';
import { VIEWER_KEYS } from './viewer-keys.js';

/** @typedef {import('../../../core/orbit/viewer.js').ViewerState} ViewerState */

/** what is open over the view and has the keys to itself: a dialog, or a menu */
const OPEN_OVER = 'dialog:modal, [popover="auto"]:popover-open';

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
	/** the projection of the last frame, by which the pointer picks @type {import('../../../core/orbit/camera.js').Projection | null} */
	let projection = null;
	/** the comets the canvas was last given */
	let loaded = state.comets;
	/** closes Find, if it is open */
	let closeFind = () => {};

	const title = el('h1', { id: 'view-title-orbit' });
	const canvas = createOrbitCanvas(size => {
		bodies = bodiesOver(bodies, state.comets, instantToJd(sceneDate(state)));
		const frame = frameOf(state, bodies, size);
		({ projection } = frame);
		return frame;
	});
	const toolbox = createToolbox({ change, database: comets, value: observations.value, now: clock.now, timeZone: clock.timeZone });
	toolbox.element.id = 'orbit-toolbox';
	const toolboxButton = el('button', { type: 'button', class: 'button', 'aria-expanded': 'true', 'aria-controls': toolbox.element.id }, 'Toolbox');
	const findButton = el('button', { type: 'button', class: 'button', 'aria-haspopup': 'dialog' }, 'Find comet');
	const element = el('section', { class: 'orbit-view', 'data-view': 'orbit', 'aria-labelledby': title.id },
		el('header', { class: 'orbit-view__header' }, title, el('div', { class: 'orbit-view__tools' }, findButton, toolboxButton)),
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

	/**
	 * another camera, which nothing but the picture shows
	 * @param {(camera: import('../../../core/orbit/camera.js').Camera) => import('../../../core/orbit/camera.js').Camera} next
	 */
	function look(next) {
		state = setCamera(state, next(state.camera));
		canvas.draw();
	}

	/** @param {import('./pointer-input.js').Place} place of the canvas */
	const cometAt = place => bodies && projection && pickComet(bodies, projection, place, state);

	function render() {
		title.textContent = viewerTitle(state);
		// also where the state is the same: a control may show what the change did not accept
		toolbox.show(state);
		findButton.disabled = state.list.comets.length === 0;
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
		// it lists the comets as they were
		closeFind();
		change(current => readAgain(current, listDatabase, observations.value, nowJd()));
	}

	if (canvas.interactive) {
		followPointer(canvas.element, {
			onDrag: (dx, dy) => look(camera => dragCamera(camera, dx, dy)),
			onZoom: factor => look(camera => zoomCamera(camera, factor)),
			onClick: place => change(current => clickCanvas(current, cometAt(place))),
			onDoubleClick(place) {
				const comet = cometAt(place);
				if (comet) change(current => doubleClickComet(current, comet));
			}
		});
	}

	function find() {
		if (state.list.comets.length === 0) return;
		closeFind = openFind({
			comets: cometsToFind(state.list.comets, observations.value),
			selected: state.selected,
			canvas: canvas.element,
			onSelect: comet => change(current => selectComet(current, comet))
		});
	}

	function toggleToolbox() {
		toolbox.element.hidden = !toolbox.element.hidden;
		toolboxButton.setAttribute('aria-expanded', String(!toolbox.element.hidden));
	}

	function showJplInfo() {
		if (state.selected) open(jplUrl(state.selected), '_blank', 'noopener');
	}

	/** the keys are the viewer's while its canvas has the focus or the pointer over it */
	const enabled = () => canvas.interactive && canvas.element.matches(':focus, :hover') && !document.querySelector(OPEN_OVER);
	const { hold, stop: stopMoving } = createHeldKeys(canvas.element, {
		enabled,
		onMove: (moves, elapsed) => look(camera => moveCamera(camera, moves, elapsed))
	});
	const keys = createCommandRegistry();
	const viewer = { change, hold, now: clock.now, find, filter: toolbox.filter, editDate: toolbox.editDate, showJplInfo, toggleToolbox };
	for (const { run, ...command } of VIEWER_KEYS) keys.register({ ...command, enabled, run: press => run(viewer, press) });

	findButton.addEventListener('click', find);
	toolboxButton.addEventListener('click', toggleToolbox);
	render();

	/** @type {(() => void) | null} */
	let unsubscribe = null;
	/** @type {(() => void) | null} */
	let stopKeys = null;
	return {
		element,
		show() {
			unsubscribe ??= database.state.subscribe(follow);
			stopKeys ??= listenForShortcuts(keys);
			follow();
		},
		hide() {
			closeFind();
			toolbox.close();
			unsubscribe?.();
			stopKeys?.();
			stopMoving();
			unsubscribe = stopKeys = null;
		}
	};
}
