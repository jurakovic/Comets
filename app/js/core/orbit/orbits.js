// The orbit viewer's orbit lines: which planets' and comets' orbits are drawn, in which colours
// and how wide. The points of the lines are planetOrbitLine's and cometOrbitLine's (core/astro).
import { PLANETS } from '../astro/planets.js';
import { isPlanetVisible } from './bodies.js';
import { passesDateFilter } from './date-filter.js';

/** @typedef {import('../astro/planets.js').Planet} Planet */
/** @typedef {import('../comets/comet.js').Comet} Comet */

/**
 * what an orbit or a label is switched on for: a planet, or all the comets
 * @typedef {Planet | 'Comet'} DisplayObject
 */

/**
 * the colours of an orbit line, `#RRGGBB`: which one a point of it takes goes by its height over
 * the ecliptic of date
 * @typedef {object} OrbitColors
 * @property {string} upper where z ≥ 0
 * @property {string} lower where z < 0
 */

/** @typedef {{ planet: Planet, colors: OrbitColors }} PlanetOrbit */
/** @typedef {{ comet: Comet, colors: OrbitColors }} CometOrbit */

/**
 * what decides which comets' orbits are drawn and in which colours
 * @typedef {object} CometOrbitOptions
 * @property {ReadonlySet<DisplayObject>} orbits what is switched on
 * @property {import('./date-filter.js').DateFilter} filter
 * @property {boolean} multiple whether the whole list is shown, not only the selected comet
 * @property {Comet | null} selected
 * @property {boolean} selectedOrbit whether the selected comet's Orbit is on
 * @property {ReadonlySet<Comet>} marked
 */

/**
 * @param {string} upper
 * @param {string} lower
 * @returns {OrbitColors}
 */
const colors = (upper, lower) => Object.freeze({ upper, lower });

/** of every orbit line, CSS pixels */
export const ORBIT_WIDTH = 1.5;

const PLANET_COLORS = colors('#4682B4', '#483D8B');
/** Earth's orbit is the ecliptic, so it has no other side */
const EARTH_COLORS = colors('#4682B4', '#4682B4');
const COMET_COLORS = colors('#FF6347', '#B22222');
/** of the selected comet, where it is to stand out from other orbits */
const HIGHLIGHT_COLORS = colors('#FFD700', '#FF8C00');

/**
 * the planets' orbits drawn, outwards
 * @param {{ zoom: number, orbits: ReadonlySet<DisplayObject> }} options the camera's zoom, and what
 *   is switched on
 * @returns {ReadonlyArray<PlanetOrbit>}
 */
export function planetOrbits({ zoom, orbits }) {
	return Object.freeze(PLANETS.filter(planet => orbits.has(planet) && isPlanetVisible(planet, zoom))
		.map(planet => Object.freeze({ planet, colors: planet === 'Earth' ? EARTH_COLORS : PLANET_COLORS })));
}

/**
 * the comets' orbits drawn, each once, in drawing order: with all of them on, those of the comets
 * that pass the date filter, then, whatever the filter says, the selected comet's with its Orbit
 * on and the marked ones', each in list order
 * @param {import('./bodies.js').BodiesAtDate} bodies
 * @param {CometOrbitOptions} options
 * @returns {ReadonlyArray<CometOrbit>}
 */
export function cometOrbits({ comets }, { orbits, filter, multiple, selected, selectedOrbit, marked }) {
	const all = orbits.has('Comet');
	/** @type {CometOrbit[]} */
	const filtered = [];
	/** @type {CometOrbit[]} */
	const always = [];
	// the selected comet's stands out where another comet's is or may be drawn: with its Orbit off
	// it does not, even if it is marked, as on the desktop
	const others = comets.some(({ comet }) => comet !== selected && marked.has(comet));
	const selectedColors = multiple && (all || others) ? HIGHLIGHT_COLORS : COMET_COLORS;
	for (const { comet, ephemeris } of comets) {
		if (selectedOrbit && comet === selected) {
			always.push(Object.freeze({ comet, colors: selectedColors }));
		} else if (marked.has(comet)) {
			always.push(Object.freeze({ comet, colors: COMET_COLORS }));
		} else if (all && passesDateFilter(filter, ephemeris)) {
			filtered.push(Object.freeze({ comet, colors: COMET_COLORS }));
		}
	}
	return Object.freeze([...filtered, ...always]);
}
