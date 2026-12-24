// The orbit viewer's simulation (`OrbitViewerControl`, `SimulationControl`): the date moving by itself,
// as fast as the step says, forward or back, by a clock of its own that the scene is drawn at while
// what shows is rounded to the step; and the single steps.
import { DAY_MS, startOfDay } from '../time/calendar.js';
import { clampToRange } from '../time/range.js';
import { frameTime } from './frame-time.js';
import { SIMULATION_STEPS, stepDate, stepDays } from './steps.js';
import { setDate } from './viewer.js';

/** @typedef {import('./steps.js').SimulationStep} SimulationStep */
/** @typedef {import('./viewer.js').ViewerState} ViewerState */

/** the time a step takes, ms: 20 of them a second, whatever the frame rate */
const STEP_TIME = 50;

/**
 * the date of the scene: the simulation's clock, also once it has stopped, until the date is set
 * @param {Pick<ViewerState, 'clock' | 'date'>} state
 * @returns {number} UTC milliseconds
 */
export function sceneDate({ clock, date }) {
	return clock ?? date;
}

/**
 * the date that shows for the clock: its day, or with a step under a day the nearest of the day's
 * steps, half a step going up
 * @param {number} clock UTC milliseconds
 * @param {SimulationStep} step
 * @returns {number} UTC milliseconds
 */
function shownDate(clock, step) {
	const day = startOfDay(clock);
	if (stepDays(step) >= 1) return day;
	// only hours are under a day; whole seconds count, as on the desktop
	const length = step.hours * 3600;
	const seconds = Math.floor((clock - day) / 1000);
	return day + Math.floor(seconds / length + 0.5) * length * 1000;
}

/**
 * the simulation started, from its own clock if the date hasn't been set since, as the date that shows
 * is rounded
 * @param {ViewerState} state
 * @param {boolean} [forward] the way it went last if left out
 * @returns {ViewerState}
 */
export function play(state, forward = state.forward) {
	return Object.freeze({ ...state, playing: true, forward, clock: sceneDate(state) });
}

/**
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function stop(state) {
	return state.playing ? Object.freeze({ ...state, playing: false }) : state;
}

/**
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function togglePlaying(state) {
	return state.playing ? stop(state) : play(state);
}

/**
 * the simulation the other way from now on, playing or not
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function reverse(state) {
	return Object.freeze({ ...state, forward: !state.forward });
}

/**
 * @param {ViewerState} state
 * @param {SimulationStep} step
 * @returns {ViewerState}
 */
export function setStep(state, step) {
	return Object.freeze({ ...state, step });
}

/**
 * the simulation a step of the menu faster, the longest one staying; started if it is stopped
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function faster(state) {
	if (!state.playing) return play(state);
	return setStep(state, SIMULATION_STEPS[SIMULATION_STEPS.indexOf(state.step) + 1] ?? state.step);
}

/**
 * the simulation a step of the menu slower, stopped at the shortest one; started if it is stopped
 * @param {ViewerState} state
 * @returns {ViewerState}
 */
export function slower(state) {
	if (!state.playing) return play(state);
	const step = SIMULATION_STEPS[SIMULATION_STEPS.indexOf(state.step) - 1];
	return step ? setStep(state, step) : stop(state);
}

/**
 * a single step from the date that shows, which stops the simulation
 * @param {ViewerState} state
 * @param {boolean} forward the way of this step alone
 * @returns {ViewerState}
 */
export function stepOnce(state, forward) {
	return setDate(state, stepDate(state.date, state.step, forward));
}

/**
 * the simulation a frame later: its clock moved on, and stopped at an end of the date range once it
 * would go beyond it; the same state while it is stopped
 * @param {ViewerState} state
 * @param {number} elapsed since the frame before, ms
 * @returns {ViewerState}
 */
export function advance(state, elapsed) {
	if (!state.playing) return state;
	const moved = stepDays(state.step) * DAY_MS * (frameTime(elapsed) / STEP_TIME);
	const next = sceneDate(state) + (state.forward ? moved : -moved);
	const clock = clampToRange(next);
	return Object.freeze({ ...state, clock, date: shownDate(clock, state.step), playing: clock === next });
}
