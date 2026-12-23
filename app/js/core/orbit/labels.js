// The orbit viewer's labels: the names of the planets and the comets beside their dots.
import { PLANETS } from '../astro/planets.js';
import { isPlanetVisible } from './bodies.js';
import { project } from './camera.js';
import { passesDateFilter } from './date-filter.js';

/** @typedef {import('../comets/comet.js').Comet} Comet */
/** @typedef {import('./camera.js').Projection} Projection */

/**
 * a text drawn over the scene
 * @typedef {object} SceneText
 * @property {string} text
 * @property {number} x of the end it is aligned by, CSS pixels from the left of the canvas
 * @property {number} y of its top, CSS pixels from the top of the canvas
 * @property {'left' | 'right'} align
 * @property {'name' | 'info' | 'axis'} font of a body's name, of the info texts, or of the name of
 *   an axis' end
 * @property {string} color `#RRGGBB`
 */

/**
 * what decides which bodies have a label, and in which colour
 * @typedef {object} LabelOptions
 * @property {number} zoom the camera's
 * @property {ReadonlySet<import('./orbits.js').DisplayObject>} labels what is switched on
 * @property {import('./date-filter.js').DateFilter} filter
 * @property {boolean} multiple whether the whole list is shown, not only the selected comet
 * @property {Comet | null} selected
 * @property {boolean} selectedLabel whether the selected comet's Label is on
 * @property {ReadonlySet<Comet>} marked
 */

const PLANET_COLOR = '#32CD32';
const COMET_COLOR = '#CD853F';
/** of the selected comet, where it is to stand out from the others' */
const HIGHLIGHT_COLOR = '#FFFFFF';

/** CSS pixels from the middle of a dot to its label */
const LABEL_OFFSET = 5;

/**
 * a body's name, its top left corner right of the body
 * @param {string} text
 * @param {Projection} projection
 * @param {import('./camera.js').ScenePoint} position
 * @param {string} color
 * @returns {SceneText}
 */
function nameAt(text, projection, position, color) {
	const { x, y } = project(projection, position);
	return Object.freeze({ text, x: x + LABEL_OFFSET, y, align: 'left', font: 'name', color });
}

/**
 * the labels of the bodies, in drawing order: the planets outwards, then the comets in list order.
 * With all the comets' labels on, those of the comets that pass the date filter are drawn, even
 * where the others show in the weak colour; the selected comet's, with its Label on, and the
 * marked ones' are drawn whatever the filter says
 * @param {import('./bodies.js').BodiesAtDate} bodies
 * @param {Projection} projection
 * @param {LabelOptions} options
 * @returns {ReadonlyArray<SceneText>}
 */
export function bodyLabels({ planets, comets }, projection, { zoom, labels, filter, multiple, selected, selectedLabel, marked }) {
	const all = labels.has('Comet');
	/** @type {SceneText[]} */
	const texts = [];
	for (const planet of PLANETS) {
		if (labels.has(planet) && isPlanetVisible(planet, zoom)) texts.push(nameAt(planet, projection, planets[planet], PLANET_COLOR));
	}
	for (const { comet, position, ephemeris } of comets) {
		const isSelected = selectedLabel && comet === selected;
		if (!isSelected && !marked.has(comet) && !(all && passesDateFilter(filter, ephemeris))) continue;
		const highlighted = isSelected && all && multiple && comets.length > 1;
		texts.push(nameAt(comet.full, projection, position, highlighted ? HIGHLIGHT_COLOR : COMET_COLOR));
	}
	return Object.freeze(texts);
}
