// The mouse, the pen and the fingers on the orbit viewer's canvas: a drag turns the camera, the wheel
// and a pinch zoom it, and a click or a tap, one or two, is on a place of the canvas.
// INTERNALS.md, How the UI is written.
import { wheelZoom } from '../../../core/orbit/navigation.js';

/** @typedef {{ x: number, y: number }} Place CSS pixels from the left and the top of the canvas */

/** what they do, as the Help lists it */
export const POINTER_CONTROLS = Object.freeze([
	{ control: 'Click or tap a comet', label: 'Select comet (multiple mode)' },
	{ control: 'Click or tap where there is no comet', label: 'Clear selection (multiple mode)' },
	{ control: 'Double-click or double-tap a comet', label: 'Center on comet; when it is centered already, toggle on/off its orbit and label' },
	{ control: 'Drag, with the left or right button or a finger', label: 'Rotate' },
	{ control: 'Wheel or pinch', label: 'Zoom in/out' }
]);

/** how far a press moves, CSS pixels, to be a drag and no longer a click */
const DRAG_START = 4;
/** the longest time between two clicks that make a double one, ms: Windows' own, since no browser tells
 * the system's for a touch */
const DOUBLE_TIME = 500;
/** and how far apart they may be, CSS pixels: about as far as two clicks that pick the same comet */
const DOUBLE_REACH = 10;

/** how long after a press the menu it asks for may come, ms: Windows asks as the right button is
 * released, where the pointer then is, once the capture is over */
const MENU_WAIT = 100;

/** the buttons a press counts with: the left one, a finger or a pen's tip among them, and the right one */
const LEFT = 0;
const RIGHT = 2;

/**
 * follows the pointers on a canvas from now on; it lives as long as the page, as the views do
 * @param {HTMLElement} canvas
 * @param {object} options
 * @param {(dx: number, dy: number) => void} options.onDrag how far a pointer has moved, CSS pixels
 * @param {(factor: number) => void} options.onZoom over 1 to zoom in
 * @param {(place: Place) => void} options.onClick with the left button, or a tap; the first click of a
 *   double one too
 * @param {(place: Place) => void} options.onDoubleClick in place of its second click
 */
export function followPointer(canvas, { onDrag, onZoom, onClick, onDoubleClick }) {
	/** the pointers pressed, the first ones first, each where it was last counted @type {Map<number, Place>} */
	const pressed = new Map();
	/** the press that is still a click: where it began, and its button @type {Place & { button: number } | null} */
	let click = null;
	/** the last click, until it is one of a double one @type {Place & { at: number } | null} */
	let clicked = null;
	/** the time until which no menu opens, wherever it is asked for, on the events' own clock */
	let noMenuUntil = -Infinity;

	/** @param {MouseEvent} event @returns {Place} */
	function placeOf({ clientX, clientY }) {
		const { left, top } = canvas.getBoundingClientRect();
		return { x: clientX - left, y: clientY - top };
	}

	/** the distance between the first two fingers */
	function spread() {
		const [a, b] = pressed.values();
		return Math.hypot(a.x - b.x, a.y - b.y);
	}

	canvas.addEventListener('pointerdown', event => {
		const { button, pointerId } = event;
		if (button !== LEFT && button !== RIGHT) return;
		// a drag goes on outside the canvas
		canvas.setPointerCapture(pointerId);
		noMenuUntil = Infinity;
		const place = placeOf(event);
		pressed.set(pointerId, place);
		// a second finger makes it a pinch
		click = pressed.size === 1 ? { ...place, button } : null;
	});
	canvas.addEventListener('pointermove', event => {
		const before = pressed.get(event.pointerId);
		if (!before) return;
		const place = placeOf(event);
		if (pressed.size > 1) {
			const from = spread();
			pressed.set(event.pointerId, place);
			const to = spread();
			if (from > 0 && to > 0 && from !== to) onZoom(to / from);
			return;
		}
		if (click) {
			if (Math.hypot(place.x - click.x, place.y - click.y) < DRAG_START) return;
			click = clicked = null;
		}
		pressed.set(event.pointerId, place);
		// from where the press began, the first time
		onDrag(place.x - before.x, place.y - before.y);
	});
	canvas.addEventListener('pointerup', event => {
		if (click?.button !== LEFT) return;
		const place = placeOf(event);
		const { timeStamp: at } = event;
		const double = clicked && at - clicked.at <= DOUBLE_TIME
			&& Math.hypot(place.x - clicked.x, place.y - clicked.y) <= DOUBLE_REACH;
		clicked = double ? null : { ...place, at };
		if (double) onDoubleClick(place);
		else onClick(place);
	});
	// after pointerup, and when the browser ends the press itself
	canvas.addEventListener('lostpointercapture', ({ pointerId, timeStamp }) => {
		pressed.delete(pointerId);
		click = null;
		if (pressed.size === 0) noMenuUntil = timeStamp + MENU_WAIT;
	});
	canvas.addEventListener('wheel', event => {
		// which would scroll the page
		event.preventDefault();
		const { deltaMode, deltaY } = event;
		if (deltaY !== 0) onZoom(wheelZoom(deltaY, deltaMode === WheelEvent.DOM_DELTA_PIXEL));
	}, { passive: false });
	// the right button rotates, and a drag with it may end outside the canvas
	canvas.addEventListener('contextmenu', event => event.preventDefault());
	window.addEventListener('contextmenu', event => {
		if (event.timeStamp <= noMenuUntil) event.preventDefault();
	});
}
