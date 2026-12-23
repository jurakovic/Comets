// What the orbit viewer's camera is centred on, the Sun, a planet or a comet, and where that is at
// the scene's date.
import { findComet } from '../comets/selection.js';
import { SUN_POSITION } from './bodies.js';

/** @typedef {import('../astro/planets.js').Planet} Planet */
/** @typedef {import('../comets/comet.js').Comet} Comet */

/** @typedef {'Sun' | Planet | 'Comet'} CenterObject */

/**
 * @typedef {object} Center
 * @property {CenterObject} object
 * @property {Comet | null} comet the comet the camera is locked onto while object is Comet; null
 *   when there was none to lock onto
 */

/** the centre the viewer opens with @type {Center} */
export const SUN_CENTER = Object.freeze({ object: 'Sun', comet: null });

/**
 * the centre once an object is chosen: Comet locks onto the comet selected at that moment, and
 * choosing it again changes nothing
 * @param {Center} center
 * @param {CenterObject} object
 * @param {Comet | null} selected
 * @returns {Center}
 */
export function centerOn(center, object, selected) {
	if (object === center.object) return center;
	return Object.freeze({ object, comet: object === 'Comet' ? selected : null });
}

/**
 * the centre locked onto a comet, whatever it was
 * @param {Comet} comet
 * @returns {Center}
 */
export function centerOnComet(comet) {
	return Object.freeze({ object: 'Comet', comet });
}

/**
 * the centre after the comets loaded or the selection changed. A comet it is locked onto stays
 * while it is loaded, whichever is selected, where the desktop turns to the selected one with every
 * new list; after an import, which replaces the records, it is the list's own record (findComet).
 * Without one, the centre locks onto the selected comet, as on the desktop: so in single mode,
 * where only the selected comet is loaded, it follows the selection
 * @param {Center} center
 * @param {ReadonlyArray<Comet>} comets the comets loaded
 * @param {Comet | null} selected
 * @returns {Center}
 */
export function rebindCenter(center, comets, selected) {
	if (center.object !== 'Comet') return center;
	const { comet: locked } = center;
	if (locked && comets.includes(locked)) return center;
	const comet = (locked && findComet(comets, locked)) ?? selected;
	return comet === locked ? center : Object.freeze({ object: 'Comet', comet });
}

/**
 * where the centre is: the camera's target, which moves with the bodies; the Sun's place while
 * there is no comet to centre on
 * @param {Center} center
 * @param {import('./bodies.js').BodiesAtDate} bodies
 * @returns {import('./camera.js').ScenePoint}
 */
export function centerPosition({ object, comet }, { planets, comets }) {
	if (object === 'Sun') return SUN_POSITION;
	if (object !== 'Comet') return planets[object];
	return comets.find(entry => entry.comet === comet)?.position ?? SUN_POSITION;
}
