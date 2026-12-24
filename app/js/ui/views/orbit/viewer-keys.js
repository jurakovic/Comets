// The orbit viewer's keys (`OrbitViewerControl_KeyDown`), each with what it does to the viewer, as the
// view runs them and the Help lists them. INTERNALS.md, How the UI is written.
import { PLANETS } from '../../../core/astro/planets.js';
import { CAMERA_MOVES } from '../../../core/orbit/navigation.js';
import { faster, reverse, slower, togglePlaying } from '../../../core/orbit/simulation.js';
import { clearMarks, perihelionOf, selectComet, setCenter, setDate, toggleMark, toggleOption, toggleShown } from '../../../core/orbit/viewer.js';
import { startOfDay } from '../../../core/time/calendar.js';
import { keyOf } from '../../shell/shortcuts.js';

/** @typedef {import('../../../core/orbit/navigation.js').CameraMove} CameraMove */
/** @typedef {import('../../../core/orbit/viewer.js').ViewerState} ViewerState */
/** @typedef {import('../../shell/shortcuts.js').KeyBinding} KeyBinding */
/** @typedef {import('../../shell/shortcuts.js').KeyPress} KeyPress */

/**
 * what the keys work on
 * @typedef {object} KeyedViewer
 * @property {(next: (state: ViewerState) => ViewerState) => void} change makes a change to the state
 * @property {(code: string, move: CameraMove) => void} hold moves the camera while a key is held
 * @property {() => number} now
 * @property {() => void} find opens Find
 * @property {() => void} filter opens the Filter dialog
 * @property {() => void} editDate opens the date editor
 * @property {() => void} showJplInfo opens JPL's page of the selected comet
 * @property {() => void} toggleToolbox
 */

/**
 * @typedef {object} ViewerKey
 * @property {string} id
 * @property {string} label
 * @property {ReadonlyArray<KeyBinding>} keys
 * @property {(viewer: KeyedViewer, press: Readonly<KeyPress>) => void} run
 */

/**
 * bindings of keys, all with the same modifiers or after the same key
 * @param {ReadonlyArray<string>} keys
 * @param {Omit<KeyBinding, 'key'>} [held]
 * @returns {KeyBinding[]}
 */
const bind = (keys, held = {}) => keys.map(key => ({ key, ...held }));

/** a digit for each planet, outwards from the Sun: 1 to 8 */
const PLANET_KEYS = PLANETS.map((_, index) => String(index + 1));
const COMET_KEYS = ['c', '9'];

/** the planet of a digit, or the comets @param {Readonly<KeyPress>} press */
const objectOf = press => PLANETS[PLANET_KEYS.indexOf(keyOf(press))] ?? 'Comet';

/** @type {ViewerKey['run']} */
const center = ({ change }, press) => change(state => setCenter(state, objectOf(press)));

/** @param {'orbits' | 'labels'} row @returns {ViewerKey['run']} */
const toggle = row => ({ change }, press) => change(state => toggleShown(state, row, objectOf(press)));

/** @param {keyof import('../../../core/orbit/viewer.js').ViewerOptions} name @returns {ViewerKey['run']} */
const option = name => ({ change }) => change(state => toggleOption(state, name));

/** which way each arrow turns or tilts the camera @type {Readonly<Record<string, CameraMove>>} */
const ARROWS = Object.freeze({ ArrowLeft: CAMERA_MOVES.left, ArrowRight: CAMERA_MOVES.right, ArrowUp: CAMERA_MOVES.up, ArrowDown: CAMERA_MOVES.down });

/** @type {ReadonlyArray<ViewerKey>} */
export const VIEWER_KEYS = Object.freeze([
	{ id: 'rotate', label: 'Rotate', keys: bind(Object.keys(ARROWS)), run: ({ hold }, press) => hold(press.code, ARROWS[keyOf(press)]) },
	// = is the key of + without Shift, on many keyboards
	{ id: 'zoom-in', label: 'Zoom in', keys: bind(['+', '=', 'q']), run: ({ hold }, { code }) => hold(code, CAMERA_MOVES.in) },
	{ id: 'zoom-out', label: 'Zoom out', keys: bind(['-', 'a']), run: ({ hold }, { code }) => hold(code, CAMERA_MOVES.out) },
	{ id: 'center-sun', label: 'Center on Sun', keys: bind(['s', '0']), run: ({ change }) => change(state => setCenter(state, 'Sun')) },
	{ id: 'center-planet', label: 'Center on planet', keys: bind(PLANET_KEYS), run: center },
	{ id: 'center-comet', label: 'Center on comet', keys: bind(COMET_KEYS), run: center },
	{ id: 'planet-label', label: 'Toggle on/off planet label', keys: bind(PLANET_KEYS, { shift: true }), run: toggle('labels') },
	{ id: 'comet-label', label: 'Toggle on/off comet label', keys: bind(COMET_KEYS, { shift: true }), run: toggle('labels') },
	// Ctrl with a digit on the desktop, which browsers keep to their tabs
	{ id: 'planet-orbit', label: 'Toggle on/off planet orbit', keys: bind(PLANET_KEYS, { after: 'o' }), run: toggle('orbits') },
	{ id: 'comet-orbit', label: 'Toggle on/off comet orbit', keys: bind(COMET_KEYS, { after: 'o' }), run: toggle('orbits') },
	{ id: 'simulation', label: 'Start/stop simulation', keys: bind([' ', 'p']), run: ({ change }) => change(togglePlaying) },
	{ id: 'simulation-direction', label: 'Reverse/forward time', keys: bind(['j']), run: ({ change }) => change(reverse) },
	{ id: 'simulation-slower', label: 'Slower time rate', keys: bind(['k']), run: ({ change }) => change(slower) },
	{ id: 'simulation-faster', label: 'Faster time rate', keys: bind(['l']), run: ({ change }) => change(faster) },
	{ id: 'selected-orbit', label: 'Toggle on/off selected comet orbit', keys: bind(['g']), run: option('selectedOrbit') },
	{ id: 'selected-label', label: 'Toggle on/off selected comet label', keys: bind(['h']), run: option('selectedLabel') },
	{ id: 'selected-marker', label: 'Toggle on/off selected comet marker', keys: bind(['m']), run: option('selectedMarker') },
	{ id: 'mark', label: 'Mark/unmark selected comet', keys: bind(['Enter']), run: ({ change }) => change(toggleMark) },
	{ id: 'clear-marks', label: 'Clear marks', keys: bind(['Delete']), run: ({ change }) => change(clearMarks) },
	{ id: 'clear-selection', label: 'Clear selection', keys: bind(['Escape']), run: ({ change }) => change(state => selectComet(state, null)) },
	{ id: 'find', label: 'Find comet', keys: bind(['f', '/']), run: viewer => viewer.find() },
	{ id: 'filter', label: 'Filter comets', keys: bind(['f'], { shift: true }), run: viewer => viewer.filter() },
	{ id: 'jpl-info', label: 'JPL Info', keys: bind(['i']), run: viewer => viewer.showJplInfo() },
	{ id: 'edit-date', label: 'Select date', keys: bind(['d']), run: viewer => viewer.editDate() },
	{ id: 'today', label: 'Set date to today', keys: bind(['n']), run: ({ change, now }) => change(state => setDate(state, startOfDay(now()))) },
	{
		id: 'perihelion', label: 'Set date to perihelion date of selected comet', keys: bind(['b']),
		run: ({ change }) => change(state => {
			const perihelion = perihelionOf(state);
			return perihelion === null ? state : setDate(state, perihelion);
		})
	},
	{ id: 'toolbox', label: 'Toggle on/off toolbox', keys: bind(['t']), run: viewer => viewer.toggleToolbox() }
]);
