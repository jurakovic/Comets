import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { assertClose, isoUtc, utcInstant, VECTOR_NOW } from '../../../helpers/vectors.js';
import { DEFAULT_SORT } from '../../../../app/js/core/comets/sort.js';
import {
	advance, faster, play, reverse, sceneDate, setStep, slower, stepOnce, stop, togglePlaying
} from '../../../../app/js/core/orbit/simulation.js';
import { SIMULATION_STEPS, simulationStep } from '../../../../app/js/core/orbit/steps.js';
import { openViewer, setDate } from '../../../../app/js/core/orbit/viewer.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';
import { MAXIMUM_DATE, MINIMUM_DATE } from '../../../../app/js/core/time/range.js';

/** @typedef {import('../../../../app/js/core/orbit/viewer.js').ViewerState} ViewerState */

const OPENED = openViewer(Object.freeze({ comets: SAMPLE, filters: [], sort: DEFAULT_SORT }), () => 0, VECTOR_NOW, instantToJd(VECTOR_NOW));
const DAY = 86_400_000;

/** the viewer at a date with a step @param {string} date @param {string} step */
const at = (date, step) => setStep(setDate(OPENED, utcInstant(date)), simulationStep(step));

/** a state some frames later @param {ViewerState} state @param {number} count @param {number} elapsed ms each */
function frames(state, count, elapsed) {
	for (let n = 0; n < count; n++) state = advance(state, elapsed);
	return state;
}

/** the date shown and the scene's @param {ViewerState} state */
const dates = state => [isoUtc(state.date), isoUtc(sceneDate(state))];

test('it moves 20 steps a second, whatever the frame rate, forward or back', () => {
	const start = play(at('2026-10-18T00:00:00Z', '1 Day'));
	for (const [count, elapsed] of [[20, 50], [50, 20], [125, 8]]) {
		assertClose(sceneDate(frames(start, count, elapsed)), start.date + 20 * DAY, 1, `${count} frames`);
		assertClose(sceneDate(frames(play(start, false), count, elapsed)), start.date - 20 * DAY, 1, `${count} frames back`);
	}
	// a year and a month as long as they are on average
	assertClose(sceneDate(advance(play(at('2026-10-18T00:00:00Z', '1 Month')), 50)), start.date + 365.25 / 12 * DAY, 1, 'a month');
	assertClose(sceneDate(advance(play(at('2026-10-18T00:00:00Z', '3 Years')), 50)), start.date + 3 * 365.25 * DAY, 1, 'three years');
});

test('a stall moves it by 100 ms, and stopped it does not move', () => {
	const state = play(OPENED);
	assert.deepEqual(advance(state, 5000), advance(state, 100));
	assert.equal(advance(OPENED, 50), OPENED);
	const stopped = stop(advance(state, 50));
	assert.equal(advance(stopped, 50), stopped);
});

test('the date shows rounded to the step under a day, half a step going up, and as the day otherwise', () => {
	/** @param {string} step @param {number} elapsed from noon, ms */
	const after = (step, elapsed) => dates(advance(play(at('2026-10-18T12:00:00Z', step)), elapsed));
	assert.deepEqual(after('1 Hour', 20), ['2026-10-18T12:00:00Z', '2026-10-18T12:24:00Z']);
	assert.deepEqual(after('1 Hour', 25), ['2026-10-18T13:00:00Z', '2026-10-18T12:30:00Z']);
	assert.deepEqual(after('6 Hours', 25), ['2026-10-18T18:00:00Z', '2026-10-18T15:00:00Z']);
	assert.deepEqual(after('12 Hours', 24), ['2026-10-18T12:00:00Z', '2026-10-18T17:45:36Z']);
	// to the end of the day, which is the next one's start
	assert.deepEqual(after('12 Hours', 25), ['2026-10-19T00:00:00Z', '2026-10-18T18:00:00Z']);
	assert.deepEqual(after('1 Day', 20), ['2026-10-18T00:00:00Z', '2026-10-18T21:36:00Z']);
	assert.deepEqual(after('1 Day', 30), ['2026-10-19T00:00:00Z', '2026-10-19T02:24:00Z']);
});

test('it resumes from its own clock, and from the date once that is set', () => {
	const stopped = stop(advance(play(OPENED), 30));
	assert.deepEqual(dates(stopped), ['2026-10-18T00:00:00Z', '2026-10-18T14:24:00Z']);
	assert.deepEqual(dates(advance(play(stopped), 0)), dates(stopped));
	const set = setDate(stopped, stopped.date);
	assert.deepEqual(dates(set), ['2026-10-18T00:00:00Z', '2026-10-18T00:00:00Z']);
	assert.deepEqual(dates(advance(play(set), 0)), dates(set));
});

test('a date set while it plays stops it', () => {
	const set = setDate(advance(play(OPENED), 30), utcInstant('2030-01-01T06:07:08Z'));
	assert.equal(set.playing, false);
	assert.deepEqual(dates(set), ['2030-01-01T06:07:08Z', '2030-01-01T06:07:08Z']);
});

test('it stops at the end of the date range, from which it goes the other way', () => {
	for (const [start, forward, end] of /** @type {const} */ ([['2299-12-30T00:00:00Z', true, MAXIMUM_DATE], ['1700-01-03T00:00:00Z', false, MINIMUM_DATE]])) {
		const near = play(at(start, '10 Days'), forward);
		const ended = advance(near, 50);
		assert.deepEqual([ended.playing, ended.date, sceneDate(ended)], [false, end, end]);
		const back = advance(play(ended, !forward), 5);
		assert.equal(back.playing, true);
		assert.equal(sceneDate(back), end + (forward ? -DAY : DAY));
	}
});

test('a single step goes by the calendar from the date that shows, and stops it there', () => {
	const playing = advance(play(at('2026-01-31T00:00:00Z', '1 Month')), 1);
	assert.notEqual(sceneDate(playing), playing.date);
	const stepped = stepOnce(playing, true);
	assert.equal(stepped.playing, false);
	assert.deepEqual(dates(stepped), ['2026-02-28T00:00:00Z', '2026-02-28T00:00:00Z']);
	assert.deepEqual(dates(stepOnce(stepped, false)), ['2026-01-28T00:00:00Z', '2026-01-28T00:00:00Z']);
	// the way it plays stays
	assert.equal(stepOnce(playing, false).forward, true);
	assert.equal(stepOnce(at('2299-06-01T00:00:00Z', '1 Year'), true).date, MAXIMUM_DATE);
});

test('faster and slower go along the step menu, and start it while it is stopped', () => {
	assert.deepEqual([faster(OPENED), slower(OPENED)], [play(OPENED), play(OPENED)]);
	let state = play(OPENED);
	for (const step of SIMULATION_STEPS.slice(4)) {
		state = faster(state);
		assert.equal(state.step, step);
	}
	assert.equal(faster(state).step.label, '10 Years');
	for (const step of SIMULATION_STEPS.slice(0, -1).reverse()) {
		state = slower(state);
		assert.deepEqual([state.step, state.playing], [step, true]);
	}
	const stopped = slower(state);
	assert.deepEqual([stopped.step.label, stopped.playing], ['1 Hour', false]);
});

test('reversing it neither starts nor stops it, and a new start goes the way it went last', () => {
	const back = reverse(OPENED);
	assert.deepEqual([back.playing, back.forward], [false, false]);
	const playing = togglePlaying(back);
	assert.deepEqual([playing.playing, playing.forward], [true, false]);
	assert.deepEqual([reverse(playing).playing, reverse(playing).forward], [true, true]);
	assert.deepEqual([togglePlaying(playing).playing, togglePlaying(playing).forward], [false, false]);
	assert.equal(play(playing, true).forward, true);
});
