// Where a popover under a control goes: a menu under its button, the filter editor under its chip.

/** room kept between the popover and the window's edges, in px */
const EDGE = 8;

/**
 * places an open popover below an element, or above it when it fits only there; on the roomier side,
 * scrolling, when it fits on neither; within the window
 * @param {HTMLElement} popover
 * @param {HTMLElement} control
 */
export function placeAt(popover, control) {
	const anchor = control.getBoundingClientRect();
	popover.style.maxHeight = '';
	const { width, height } = popover.getBoundingClientRect();
	const roomBelow = innerHeight - EDGE - anchor.bottom;
	const roomAbove = anchor.top - EDGE;
	const below = height <= roomBelow || roomBelow >= roomAbove;
	const shown = Math.min(height, Math.max(0, below ? roomBelow : roomAbove));
	popover.style.maxHeight = `${shown}px`;
	popover.style.top = `${below ? anchor.bottom : anchor.top - shown}px`;
	popover.style.left = `${Math.max(EDGE, Math.min(anchor.left, innerWidth - EDGE - width))}px`;
}
