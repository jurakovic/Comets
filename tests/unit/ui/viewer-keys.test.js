import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../helpers/ephemeris.js';
import { utcInstant, VECTOR_NOW } from '../../helpers/vectors.js';
import { PLANETS } from '../../../app/js/core/astro/planets.js';
import { DEFAULT_SORT } from '../../../app/js/core/comets/sort.js';
import { CAMERA_MOVES } from '../../../app/js/core/orbit/navigation.js';
import { play } from '../../../app/js/core/orbit/simulation.js';
import { openViewer, selectComet, setMultiple, toggleMark } from '../../../app/js/core/orbit/viewer.js';
import { instantToJd } from '../../../app/js/core/time/julian.js';
import { createCommandRegistry } from '../../../app/js/ui/shell/shortcuts.js';
import { VIEWER_KEYS } from '../../../app/js/ui/views/orbit/viewer-keys.js';

/** @typedef {import('../../../app/js/core/orbit/viewer.js').ViewerState} ViewerState */

const HALLEY = SAMPLE.find(({ full }) => full === '1P/Halley') ?? null;
const OPEN = openViewer(Object.freeze({ comets: SAMPLE, filters: [], sort: DEFAULT_SORT }), () => 0, VECTOR_NOW, instantToJd(VECTOR_NOW));
/** with a comet selected @type {ViewerState} */
const START = selectComet(OPEN, HALLEY);

/**
 * a state after a key, pressed on its own or after another one in a chord, what the key opened, and the
 * moves it holds, by its place
 * @param {string} key
 * @param {{ shift?: boolean, after?: string, state?: ViewerState }} [options]
 */
function after(key, { shift = false, after: first, state = START } = {}) {
	/** @type {string[]} */
	const opened = [];
	/** @type {Record<string, object>} */
	const held = {};
	const actions = Object.fromEntries(['find', 'filter', 'editDate', 'showJplInfo', 'toggleToolbox'].map(name => [name, () => opened.push(name)]));
	const viewer = /** @type {any} */ ({ change: (/** @type {(state: ViewerState) => ViewerState} */ next) => { state = next(state); }, now: () => VECTOR_NOW, hold: (/** @type {string} */ code, /** @type {object} */ move) => { held[code] = move; }, ...actions });
	const registry = createCommandRegistry();
	for (const { run, ...command } of VIEWER_KEYS) registry.register({ ...command, enabled: () => true, run: press => run(viewer, press) });
	const press = { key, code: /^\d$/.test(key) ? `Digit${key}` : `place of ${key}`, ctrlKey: false, metaKey: false, shiftKey: shift, altKey: false, target: null };
	registry.commandFor(press, first)?.run(press);
	return { state, opened, held };
}

test('no two commands have the same key', () => {
	const bindings = VIEWER_KEYS.flatMap(({ keys }) => keys.map(binding => JSON.stringify(Object.entries(binding).sort())));
	assert.equal(new Set(bindings).size, bindings.length);
});

test('S and 0 centre on the Sun, 1 to 8 on a planet, C and 9 on the selected comet', () => {
	PLANETS.forEach((planet, index) => assert.deepEqual(after(String(index + 1)).state.center, { object: planet, comet: null }));
	for (const key of ['c', '9']) {
		const { state } = after(key);
		assert.deepEqual(state.center, { object: 'Comet', comet: HALLEY });
		for (const sun of ['s', '0']) assert.deepEqual(after(sun, { state }).state.center, { object: 'Sun', comet: null });
	}
});

test('with Shift they switch a label, after O an orbit', () => {
	for (const [key, object] of /** @type {const} */ ([['1', 'Mercury'], ['3', 'Earth'], ['8', 'Neptune'], ['c', 'Comet'], ['9', 'Comet']])) {
		const label = after(key, { shift: true }).state;
		assert.equal(label.labels.has(object), !START.labels.has(object), `label ${key}`);
		assert.deepEqual([label.orbits, label.center], [START.orbits, START.center]);
		assert.deepEqual(after(key, { shift: true, state: label }).state.labels, START.labels);
		const orbit = after(key, { after: 'o' }).state;
		assert.equal(orbit.orbits.has(object), !START.orbits.has(object), `orbit ${key}`);
		assert.deepEqual([orbit.labels, orbit.center], [START.labels, START.center]);
	}
});

test('G, H and M switch the selected comet\'s Orbit, Label and Marker', () => {
	for (const [key, option] of /** @type {const} */ ([['g', 'selectedOrbit'], ['h', 'selectedLabel'], ['m', 'selectedMarker']])) {
		assert.deepEqual({ ...after(key).state }, { ...START, [option]: false });
	}
});

test('Enter marks the selected comet or removes its mark, Delete removes all, Esc clears the selection', () => {
	const marked = after('Enter').state;
	assert.deepEqual([...marked.marked], [HALLEY]);
	assert.equal(after('Enter', { state: marked }).state.marked.size, 0);
	assert.equal(after('Delete', { state: toggleMark(OPEN) }).state.marked.size, 0);
	assert.equal(after('Enter', { state: setMultiple(START, false) }).state.marked.size, 0);
	const none = after('Escape').state;
	assert.equal(none.selected, null);
	assert.equal(none.comets, SAMPLE);
});

test('N goes to today, B to the selected comet\'s perihelion, and nowhere without one', () => {
	const { state } = after('b');
	assert.equal(state.date, utcInstant('2061-08-01T12:31:23Z'));
	const none = selectComet(state, null);
	assert.equal(after('b', { state: none }).state, none);
	assert.equal(after('n', { state }).state.date, utcInstant('2026-10-18T00:00:00Z'));
});

test('Space and P start and stop the simulation, J turns it, K makes it slower and L faster', () => {
	for (const key of [' ', 'p']) {
		const { state } = after(key);
		assert.deepEqual(state, play(START));
		assert.equal(after(key, { state }).state.playing, false);
	}
	assert.deepEqual({ ...after('j').state }, { ...START, forward: false });
	assert.equal(after('k', { state: play(START) }).state.step.label, '12 Hours');
	assert.equal(after('l', { state: play(START) }).state.step.label, '3 Days');
});

test('the keys that open something, or show the toolbox', () => {
	const cases = /** @type {const} */ ([['f', {}, 'find'], ['/', {}, 'find'], ['/', { shift: true }, 'find'], ['f', { shift: true }, 'filter'], ['i', {}, 'showJplInfo'], ['d', {}, 'editDate'], ['t', {}, 'toggleToolbox']]);
	for (const [key, options, opened] of cases) assert.deepEqual(after(key, options), { state: START, opened: [opened], held: {} }, key);
});

test('the arrows, Q and A and the signs move the camera while they are held', () => {
	const { left, right, up, down, in: zoomIn, out } = CAMERA_MOVES;
	const cases = /** @type {const} */ ([['ArrowLeft', left], ['ArrowRight', right], ['ArrowUp', up], ['ArrowDown', down], ['q', zoomIn], ['+', zoomIn], ['=', zoomIn], ['a', out], ['-', out]]);
	for (const [key, move] of cases) assert.deepEqual(after(key), { state: START, opened: [], held: { [`place of ${key}`]: move } }, key);
	assert.deepEqual(after('+', { shift: true }).held, { 'place of +': zoomIn });
	assert.deepEqual(after('ArrowLeft', { shift: true }).held, {});
});
