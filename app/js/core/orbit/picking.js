// Picking a comet on the orbit viewer's canvas by its dot.
import { project } from './camera.js';
import { passesDateFilter } from './date-filter.js';

/** @typedef {import('../comets/comet.js').Comet} Comet */

/** CSS pixels from the middle of a dot, across and down, within which it is picked */
const REACH = 5;

/**
 * the first comet in list order whose dot is at a point of the canvas; null when there is none.
 * One that fails the date filter can be picked with the weak colour on, or while it is marked, but
 * not where only the selected comet's Label keeps its dot, as on the desktop
 * @param {import('./bodies.js').BodiesAtDate} bodies
 * @param {import('./camera.js').Projection} projection
 * @param {{ x: number, y: number }} point CSS pixels from the left and the top of the canvas
 * @param {Pick<import('./bodies.js').DotOptions, 'filter' | 'weak' | 'marked'>} options
 * @returns {Comet | null}
 */
export function pickComet({ comets }, projection, { x, y }, { filter, weak, marked }) {
	const picked = comets.find(({ comet, position, ephemeris }) => {
		if (!weak && !marked.has(comet) && !passesDateFilter(filter, ephemeris)) return false;
		const dot = project(projection, position);
		return Math.abs(dot.x - x) <= REACH && Math.abs(dot.y - y) <= REACH;
	});
	return picked?.comet ?? null;
}
