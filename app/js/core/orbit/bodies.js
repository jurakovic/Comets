// The orbit viewer's bodies: where the Sun, the planets and the comets are at a date, and the dots
// drawn for them.
import { ephemeris } from '../astro/ephemeris.js';
import { PLANETS, planetXyz } from '../astro/planets.js';
import { cometXyz } from '../astro/position.js';
import { passesDateFilter } from './date-filter.js';

/** @typedef {import('../astro/ephemeris.js').Ephemeris} Ephemeris */
/** @typedef {import('../astro/planets.js').Planet} Planet */
/** @typedef {import('../comets/comet.js').Comet} Comet */
/** @typedef {import('./camera.js').ScenePoint} ScenePoint */

/**
 * a comet at a date
 * @typedef {object} CometAtDate
 * @property {Comet} comet
 * @property {ScenePoint} position
 * @property {Ephemeris} ephemeris its magnitude and distances then
 */

/**
 * the bodies at a date, whatever of them is drawn; the Sun is the origin of the scene
 * @typedef {object} BodiesAtDate
 * @property {number} jd
 * @property {Readonly<Record<Planet, ScenePoint>>} planets
 * @property {ReadonlyArray<CometAtDate>} comets in list order
 */

/** the Sun's place, the origin of the scene @type {ScenePoint} */
export const SUN_POSITION = Object.freeze({ x: 0, y: 0, z: 0 });

/** the viewer's ephemerides are for a place at 0, 0, as on the desktop */
const OBSERVER = Object.freeze({ latitude: 0, longitude: 0 });

/**
 * the planets and the comets at a date: an ephemeris per comet, which bodiesOver keeps
 * @param {ReadonlyArray<Comet>} comets the comets loaded
 * @param {number} jd
 * @returns {BodiesAtDate}
 */
export function bodiesAt(comets, jd) {
	/** @type {Partial<Record<Planet, ScenePoint>>} */
	const planets = {};
	for (const planet of PLANETS) planets[planet] = planetXyz(planet, jd);
	return Object.freeze({
		jd,
		planets: Object.freeze(/** @type {Record<Planet, ScenePoint>} */ (planets)),
		comets: Object.freeze(comets.map(comet => Object.freeze({
			comet,
			position: cometXyz(comet, jd),
			ephemeris: ephemeris(comet, jd, OBSERVER)
		})))
	});
}

/**
 * the bodies at a date: those of the frame before while neither the date nor the comets have changed,
 * so that a turn of the camera computes no ephemeris
 * @param {BodiesAtDate | null} before
 * @param {ReadonlyArray<Comet>} comets the comets loaded
 * @param {number} jd
 * @returns {BodiesAtDate}
 */
export function bodiesOver(before, comets, jd) {
	const same = before && before.jd === jd && before.comets.length === comets.length
		&& comets.every((comet, k) => before.comets[k].comet === comet);
	return same ? before : bodiesAt(comets, jd);
}

/** a planet's distance from the Sun by which its visibility goes, AU @type {Readonly<Record<Planet, number>>} */
const REFERENCE_DISTANCES = Object.freeze({
	Mercury: 0.387, Venus: 0.723, Earth: 1, Mars: 1.524, Jupiter: 5.2, Saturn: 9.58, Uranus: 19.2, Neptune: 30.1
});

/**
 * whether a planet, its orbit and its label are drawn: not once zoomed out so far that its orbit
 * closes up around the Sun
 * @param {Planet} planet
 * @param {number} zoom the camera's
 * @returns {boolean}
 */
export function isPlanetVisible(planet, zoom) {
	return zoom * REFERENCE_DISTANCES[planet] >= 15;
}

/**
 * how bright a comet looks: its size, which its dot and its marker go by, and its dot's colour
 * @typedef {object} CometLook
 * @property {number} size
 * @property {string} color `#RRGGBB`
 */

/**
 * @param {number} size
 * @param {string} color
 * @returns {CometLook}
 */
const look = (size, color) => Object.freeze({ size, color });

/** the looks by magnitude, each up to its limit, the brightest first */
const LOOKS = Object.freeze([
	{ below: 0, look: look(6, '#FFFFFF') },
	{ below: 2, look: look(5, '#FFFFFF') },
	{ below: 3, look: look(4, '#FFFFFF') },
	{ below: 5, look: look(4, '#C0C0C0') },
	{ below: 8, look: look(3, '#C0C0C0') },
	{ below: 12, look: look(2, '#A9A9A9') }
]);

/** from magnitude 12 on */
const FAINT = look(2, '#464646');

/**
 * @param {number} magnitude
 * @returns {CometLook}
 */
export function cometLook(magnitude) {
	return LOOKS.find(({ below }) => magnitude < below)?.look ?? FAINT;
}

/**
 * a body as it is drawn: a round point
 * @typedef {object} Dot
 * @property {string} name `Sun`, the planet's or the comet's full name
 * @property {ScenePoint} position
 * @property {number} diameter CSS pixels
 * @property {string} color `#RRGGBB`
 */

/**
 * what decides which dots are drawn and in which colour
 * @typedef {object} DotOptions
 * @property {number} zoom the camera's
 * @property {import('./date-filter.js').DateFilter} filter
 * @property {boolean} weak whether comets that fail the filter are drawn all the same
 * @property {Comet | null} selected
 * @property {boolean} selectedLabel whether the selected comet's Label is on; it keeps its dot
 *   too, where its Orbit and Marker do not, as on the desktop
 * @property {ReadonlySet<Comet>} marked
 */

const SUN = Object.freeze({ name: 'Sun', position: SUN_POSITION, diameter: 7, color: '#FFA500' });
const PLANET_DIAMETER = 6;
const PLANET_COLOR = '#00FF00';
/** of a comet that fails the filter, whatever its magnitude */
const WEAK_COLOR = '#191946';

/**
 * the dots of the bodies: the Sun, the planets outwards, the comets in list order. They are drawn with
 * the markers by the depth of their bodies, the farthest first; this order decides only at the same
 * depth, where the later shows
 * @param {BodiesAtDate} bodies
 * @param {DotOptions} options
 * @returns {ReadonlyArray<Dot>}
 */
export function bodyDots({ planets, comets }, { zoom, filter, weak, selected, selectedLabel, marked }) {
	/** @type {Dot[]} */
	const dots = [SUN];
	for (const planet of PLANETS) {
		if (!isPlanetVisible(planet, zoom)) continue;
		dots.push(Object.freeze({ name: planet, position: planets[planet], diameter: PLANET_DIAMETER, color: PLANET_COLOR }));
	}
	for (const { comet, position, ephemeris: ep } of comets) {
		const passes = passesDateFilter(filter, ep);
		if (!passes && !weak && !(selectedLabel && comet === selected) && !marked.has(comet)) continue;
		const { size, color } = cometLook(ep.Magnitude);
		dots.push(Object.freeze({ name: comet.full, position, diameter: size * 1.25 + 1, color: passes ? color : WEAK_COLOR }));
	}
	return Object.freeze(dots);
}
