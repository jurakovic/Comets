import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeClock } from '../../../helpers/fakes.js';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { utcInstant, VECTOR_NOW } from '../../../helpers/vectors.js';
import { PLANETS } from '../../../../app/js/core/astro/planets.js';
import { createComet } from '../../../../app/js/core/comets/comet.js';
import { DEFAULT_SORT } from '../../../../app/js/core/comets/sort.js';
import { MAXIMUM_DATE, MINIMUM_DATE } from '../../../../app/js/core/time/range.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';
import { OPENING_CAMERA } from '../../../../app/js/core/orbit/camera.js';
import { SUN_CENTER } from '../../../../app/js/core/orbit/center.js';
import { NO_DATE_FILTER } from '../../../../app/js/core/orbit/date-filter.js';
import {
	canMark, clearMarks, clickCanvas, DISPLAY_OBJECTS, doubleClickComet, openViewer, perihelionOf, readAgain, selectComet, setCamera, setCenter,
	setDate, setDateLimit, setDefaultDisplay, setExtent, setList, setMultiple, setOption, setShown, sortList, toggleMark, toggleOption,
	toggleShown, viewerTitle
} from '../../../../app/js/core/orbit/viewer.js';
import { createObservationsService } from '../../../../app/js/services/observations.js';

/** @typedef {import('../../../../app/js/core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../../app/js/core/orbit/viewer.js').ViewerState} ViewerState */

const { value } = createObservationsService({ clock: createFakeClock(VECTOR_NOW), observer: () => ({ latitude: 0, longitude: 0 }) });
const NOW_JD = instantToJd(VECTOR_NOW);
const comet = (/** @type {string} */ full) => /** @type {Comet} */ (SAMPLE.find(c => c.full === full));
const BRIGHTEST = comet('C/2026 T99 (Parabola Test)');
const HALLEY = comet('1P/Halley');
const PONS = comet('12P/Pons-Brooks');
const OTHERS = SAMPLE.filter(c => c !== BRIGHTEST && c !== HALLEY);

/** @param {ReadonlyArray<Comet>} comets */
const listOf = comets => Object.freeze({ comets, filters: Object.freeze([]), sort: DEFAULT_SORT });

/** @param {ReadonlyArray<Comet>} [comets] */
const open = (comets = SAMPLE) => openViewer(listOf(comets), value, VECTOR_NOW, NOW_JD);

/** @param {ViewerState} state @param {ReadonlyArray<Comet>} comets @param {ViewerState} [before] */
const over = (state, comets, before = state) => setList(state, listOf(comets), before, value, NOW_JD);

/** the names in a row of the display that are switched on, in its order @param {ReadonlySet<any>} row */
const on = row => DISPLAY_OBJECTS.filter(object => row.has(object));

test('the opening state: the whole list, its brightest comet selected, today at 00:00 UTC', () => {
	const state = open();
	assert.equal(state.multiple, true);
	assert.equal(state.comets, SAMPLE);
	assert.equal(state.selected, BRIGHTEST);
	assert.equal(state.marked.size, 0);
	assert.equal(state.date, utcInstant('2026-10-18T00:00:00Z'));
	assert.equal(state.camera, OPENING_CAMERA);
	assert.equal(state.center, SUN_CENTER);
	assert.deepEqual(on(state.orbits), ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter']);
	assert.deepEqual(on(state.labels), PLANETS);
	const { selectedOrbit, selectedLabel, selectedMarker, weak, showDistances, showDate, axes, axesLabels, grid, extent } = state;
	assert.deepEqual({ selectedOrbit, selectedLabel, selectedMarker, weak, showDistances, showDate }, {
		selectedOrbit: true, selectedLabel: true, selectedMarker: true, weak: true, showDistances: true, showDate: true
	});
	assert.deepEqual({ axes, axesLabels, grid, extent }, { axes: false, axesLabels: false, grid: false, extent: 150 });
	assert.equal(state.filter, NO_DATE_FILTER);
	assert.equal(state.step.label, '1 Day');
	assert.equal(open([]).selected, null);
});

test('the title: the selected comet, and how many are shown when more than one is', () => {
	const state = open();
	assert.equal(viewerTitle(state), 'Orbit Viewer - C/2026 T99 (Parabola Test) (34 comets)');
	assert.equal(viewerTitle(selectComet(state, null)), 'Orbit Viewer (34 comets)');
	assert.equal(viewerTitle(setMultiple(state, false)), 'Orbit Viewer - C/2026 T99 (Parabola Test)');
	assert.equal(viewerTitle(open([HALLEY])), 'Orbit Viewer - 1P/Halley');
	assert.equal(viewerTitle(open([])), 'Orbit Viewer');
});

test('single mode loads the selected comet alone, multiple mode the whole list again', () => {
	const single = setMultiple(open(), false);
	assert.deepEqual(single.comets, [BRIGHTEST]);
	const halley = selectComet(single, HALLEY);
	assert.deepEqual(halley.comets, [HALLEY]);
	assert.deepEqual(selectComet(halley, null).comets, []);
	const multiple = setMultiple(halley, true);
	assert.equal(multiple.comets, SAMPLE);
	assert.equal(multiple.selected, HALLEY);
	// in multiple mode the comets loaded stay whichever is selected
	assert.equal(selectComet(multiple, PONS).comets, SAMPLE);
	// a list without a change to the comet shown alone leaves the array as it is
	assert.equal(over(halley, [HALLEY, PONS]).comets, halley.comets);
	assert.equal(setMultiple(multiple, true), multiple);
	assert.equal(selectComet(multiple, HALLEY), multiple);
});

test('a click selects the comet it picks, or none, in multiple mode only', () => {
	const state = open();
	assert.equal(clickCanvas(state, HALLEY).selected, HALLEY);
	assert.equal(clickCanvas(state, null).selected, null);
	const single = setMultiple(state, false);
	assert.equal(clickCanvas(single, null), single);
	assert.equal(clickCanvas(single, BRIGHTEST), single);
});

test('a double click selects a comet and centres on it, and then switches its Orbit and Label', () => {
	const state = open();
	const centred = doubleClickComet(state, HALLEY);
	assert.deepEqual([centred.selected, centred.center], [HALLEY, { object: 'Comet', comet: HALLEY }]);
	assert.deepEqual([centred.selectedOrbit, centred.selectedLabel], [true, true]);
	// from one comet to another, still centred on a comet
	const other = doubleClickComet(centred, PONS);
	assert.deepEqual([other.selected, other.center.comet, other.selectedOrbit], [PONS, PONS, true]);

	/** the Orbit and Label of a state that has them so, after a double click on its centre @param {boolean} orbit @param {boolean} label */
	const after = (orbit, label) => {
		const next = doubleClickComet(setOption(setOption(centred, 'selectedOrbit', orbit), 'selectedLabel', label), HALLEY);
		assert.equal(next.center, centred.center);
		return [next.selectedOrbit, next.selectedLabel];
	};
	assert.deepEqual([after(true, true), after(false, false)], [[false, false], [true, true]]);
	assert.deepEqual([after(true, false), after(false, true)], [[true, true], [true, true]]);

	// the one centred, with another selected since: selected again, and its own switched
	const back = doubleClickComet(selectComet(centred, PONS), HALLEY);
	assert.deepEqual([back.selected, back.center.comet, back.selectedOrbit, back.selectedLabel], [HALLEY, HALLEY, false, false]);
	// in single mode, the comet shown
	const single = doubleClickComet(setMultiple(state, false), BRIGHTEST);
	assert.deepEqual([single.multiple, single.center.comet], [false, BRIGHTEST]);
});

test('Mark marks the selected comet or removes its mark, in multiple mode only', () => {
	const state = open();
	const one = toggleMark(state);
	assert.deepEqual([...one.marked], [BRIGHTEST]);
	assert.equal(state.marked.size, 0);
	const two = toggleMark(selectComet(one, HALLEY));
	assert.deepEqual([...two.marked], [BRIGHTEST, HALLEY]);
	assert.deepEqual([...toggleMark(two).marked], [BRIGHTEST]);
	assert.equal(clearMarks(two).marked.size, 0);
	// single mode has none, nor are they back after it
	const single = setMultiple(two, false);
	assert.equal(single.marked.size, 0);
	assert.equal(toggleMark(single), single);
	assert.equal(setMultiple(single, true).marked.size, 0);
	const none = selectComet(state, null);
	assert.equal(toggleMark(none), none);
	assert.deepEqual([state, single, none].map(canMark), [true, false, false]);
});

test('a filter\'s list drops the marks and keeps the comet selected, or selects the brightest', () => {
	const state = toggleMark(selectComet(open(), HALLEY));
	const kept = over(state, [PONS, HALLEY]);
	assert.equal(kept.selected, HALLEY);
	assert.equal(kept.marked.size, 0);
	assert.deepEqual(kept.comets, [PONS, HALLEY]);
	const without = over(state, SAMPLE.filter(c => c !== HALLEY));
	assert.equal(without.selected, BRIGHTEST);
	const empty = over(state, []);
	assert.equal(empty.selected, null);
	assert.deepEqual(empty.comets, []);
	// what it keeps is as it was before the filter's first list, not what a list on the way left
	assert.equal(over(empty, SAMPLE, state).selected, HALLEY);
	assert.equal(over(empty, SAMPLE).selected, BRIGHTEST);
});

test('the centre stays on its comet across the changes, and goes to the selected one without it', () => {
	const state = setCenter(selectComet(open(), HALLEY), 'Comet');
	assert.deepEqual(state.center, { object: 'Comet', comet: HALLEY });
	assert.equal(selectComet(state, PONS).center.comet, HALLEY);
	assert.equal(setCenter(selectComet(state, PONS), 'Comet').center.comet, HALLEY);
	assert.equal(over(selectComet(state, PONS), [PONS, HALLEY]).center.comet, HALLEY);
	assert.equal(over(selectComet(state, PONS), OTHERS).center.comet, PONS);
	// in single mode the comet loaded is the selected one
	const single = setMultiple(selectComet(state, PONS), false);
	assert.equal(single.center.comet, PONS);
	assert.equal(selectComet(single, HALLEY).center.comet, HALLEY);
	// a list on the way without the comet does not lose it
	const away = over(state, OTHERS);
	assert.notEqual(away.center.comet, HALLEY);
	assert.equal(over(away, SAMPLE, state).center.comet, HALLEY);
	assert.deepEqual(setCenter(state, 'Mars').center, { object: 'Mars', comet: null });
});

test('a sort changes the order of the list alone: the comet selected, the marks and the centre stay', () => {
	const state = selectComet(setCenter(toggleMark(selectComet(open(), HALLEY)), 'Comet'), PONS);
	const sort = Object.freeze({ property: 'q', ascending: false });
	const sorted = sortList(state, sort, value);
	assert.deepEqual(sorted.list.sort, sort);
	assert.deepEqual(sorted.comets, SAMPLE.toSorted((a, b) => b.q - a.q));
	assert.equal(sorted.comets, sorted.list.comets);
	assert.deepEqual({ ...sorted, list: state.list, comets: state.comets }, { ...state });
	// in single mode the list behind the comet shown alone
	const single = setMultiple(state, false);
	const behind = sortList(single, sort, value);
	assert.equal(behind.comets, single.comets);
	assert.deepEqual(behind.list.comets, sorted.comets);
	// the list read again over a changed database is in the new sort too
	assert.deepEqual(readAgain(sorted, SAMPLE.slice(5), value, NOW_JD).comets, SAMPLE.slice(5).toSorted((a, b) => b.q - a.q));
});

test('a changed database: the list read again through its filters and sort, with its own records of each comet', () => {
	const filters = Object.freeze([{ property: 'full', checked: true, compare: 'contains', text: 'P/' }]);
	const list = Object.freeze({ comets: SAMPLE.filter(c => c.full.includes('P/')), filters, sort: Object.freeze({ property: 'sortkey', ascending: false }) });
	const opened = openViewer(list, value, VECTOR_NOW, NOW_JD);
	const state = selectComet(setCenter(toggleMark(selectComet(toggleMark(selectComet(opened, PONS)), HALLEY)), 'Comet'), PONS);
	// an import: every record is a new one, and Halley's elements have changed; 12P is gone
	const imported = SAMPLE.filter(c => c !== PONS).map(c => Object.freeze({ ...c, g: c === HALLEY ? c.g + 1 : c.g }));
	const halley = imported.find(c => c.full === HALLEY.full);
	const after = readAgain(state, imported, value, NOW_JD);
	assert.deepEqual(after.comets.map(c => c.full), SAMPLE.filter(c => c !== PONS && c.full.includes('P/')).map(c => c.full).toReversed());
	assert.ok(after.comets.every(c => imported.includes(c)));
	assert.deepEqual([...after.marked], [halley]);
	assert.equal(after.center.comet, halley);
	assert.ok(after.selected && after.selected.full !== PONS.full);
	assert.equal(readAgain(selectComet(state, HALLEY), imported, value, NOW_JD).selected, halley);

	// the stored database that lands after the view opened
	const early = readAgain(open([]), SAMPLE, value, NOW_JD);
	assert.equal(early.comets.length, 34);
	assert.equal(early.selected, BRIGHTEST);
});

test('a changed database selects no comet where the user has cleared the selection', () => {
	const changed = SAMPLE.filter(c => c !== PONS);
	const cleared = readAgain(selectComet(toggleMark(open()), null), changed, value, NOW_JD);
	assert.equal(cleared.selected, null);
	assert.deepEqual([cleared.comets, [...cleared.marked]], [changed, [BRIGHTEST]]);
	// a camera with no comet to centre on stays where it is
	const centred = readAgain(setCenter(selectComet(open(), null), 'Comet'), changed, value, NOW_JD);
	assert.deepEqual(centred.center, { object: 'Comet', comet: null });
	// and in single mode none shows
	const single = readAgain(selectComet(setMultiple(open(), false), null), changed, value, NOW_JD);
	assert.deepEqual([single.selected, single.comets], [null, []]);
	// a list emptied and filled again has a comet selected, as when the viewer opens
	assert.equal(readAgain(readAgain(cleared, [], value, NOW_JD), SAMPLE, value, NOW_JD).selected, BRIGHTEST);
});

test('the display: a planet, a whole row, All, and Default, which leaves the selected comet\'s own', () => {
	const state = open();
	assert.deepEqual(on(setShown(state, 'orbits', ['Saturn'], true).orbits), PLANETS.slice(0, 6));
	assert.deepEqual(on(setShown(state, 'labels', ['Earth'], false).labels), PLANETS.filter(p => p !== 'Earth'));
	assert.deepEqual(on(setShown(state, 'orbits', DISPLAY_OBJECTS, false).orbits), []);
	const all = setShown(setShown(state, 'orbits', DISPLAY_OBJECTS, true), 'labels', DISPLAY_OBJECTS, true);
	assert.deepEqual([on(all.orbits), on(all.labels)], [DISPLAY_OBJECTS, DISPLAY_OBJECTS]);
	assert.equal(DISPLAY_OBJECTS.at(-1), 'Comet');
	const back = setDefaultDisplay(setOption(setCenter(all, 'Mars'), 'selectedOrbit', false));
	assert.deepEqual([on(back.orbits), on(back.labels), back.center], [on(state.orbits), on(state.labels), SUN_CENTER]);
	assert.equal(back.selectedOrbit, false);
});

test('an object of a row, or an option, switched the other way leaves the others as they are', () => {
	const state = open();
	const saturn = toggleShown(state, 'orbits', 'Saturn');
	assert.deepEqual([on(saturn.orbits), saturn.labels], [PLANETS.slice(0, 6), state.labels]);
	assert.deepEqual(on(toggleShown(saturn, 'orbits', 'Saturn').orbits), on(state.orbits));
	assert.deepEqual(on(toggleShown(state, 'labels', 'Comet').labels), DISPLAY_OBJECTS);
	const off = toggleOption(state, 'selectedMarker');
	assert.deepEqual({ ...off }, { ...state, selectedMarker: false });
	assert.deepEqual({ ...toggleOption(off, 'selectedMarker') }, { ...state });
});

test('a date is clamped to the date range', () => {
	const state = open();
	assert.equal(setDate(state, VECTOR_NOW).date, VECTOR_NOW);
	assert.equal(setDate(state, MAXIMUM_DATE + 1).date, MAXIMUM_DATE);
	assert.equal(setDate(state, MINIMUM_DATE - 1).date, MINIMUM_DATE);
});

test('the Perihelion Date is the comet\'s own T, not its nearest perihelion', () => {
	const old = createComet({ ...comet('2P/Encke'), Ty: 1980, Tm: 12, Td: 6, Th: 5000 });
	assert.ok(old);
	assert.ok(Math.abs(Number(value(old, 'Tn')) - old.T) > 365);
	const state = open([old, HALLEY]);
	assert.equal(perihelionOf(selectComet(state, old)), utcInstant('1980-12-06T12:00:00Z'));
	assert.equal(perihelionOf(selectComet(state, HALLEY)), utcInstant('2061-08-01T12:31:23Z'));
	assert.equal(perihelionOf(selectComet(state, null)), null);
});

test('a date limit changes its own condition alone', () => {
	const near = setDateLimit(open(), 'maxSunDist', { checked: true, value: 5 });
	const both = setDateLimit(near, 'maxMagnitude', { checked: false, value: 12 });
	assert.deepEqual(both.filter, {
		...NO_DATE_FILTER, maxSunDist: { checked: true, value: 5 }, maxMagnitude: { checked: false, value: 12 }
	});
});

test('the extent: clamped to 150, 0 and no number ignored, and a changed one shows the grid', () => {
	const state = open();
	const near = setExtent(state, '40');
	assert.deepEqual([near.extent, near.grid], [40, true]);
	// unchanged: a grid switched off stays off
	const off = setOption(near, 'grid', false);
	assert.equal(setExtent(off, '40'), off);
	assert.equal(setExtent(state, '150'), state);
	assert.equal(setExtent(state, '900'), state);
	assert.deepEqual([setExtent(near, '151').extent, setExtent(off, '900').grid], [150, true]);
	for (const text of ['', '0', '000', '-', 'x']) assert.equal(setExtent(near, text), near, text);
});

test('every state is frozen', () => {
	const state = open();
	for (const next of [state, selectComet(state, HALLEY), setMultiple(state, false), toggleMark(state), readAgain(state, SAMPLE, value, NOW_JD),
		doubleClickComet(state, HALLEY), doubleClickComet(doubleClickComet(state, HALLEY), HALLEY), setCamera(state, OPENING_CAMERA)]) {
		assert.ok(Object.isFrozen(next));
	}
});
