// The orbit viewer's info texts at the edges of the canvas: the selected comet's name, its
// magnitude and distances, and the date.
import { compileFormat } from '../format/composite.js';
import { DATE_PERIHELION, formatDate } from '../format/dates.js';
import { instantToParts } from '../time/calendar.js';

/** @typedef {import('./labels.js').SceneText} SceneText */

/**
 * what decides which texts show
 * @typedef {object} InfoOptions
 * @property {import('../comets/comet.js').Comet | null} selected
 * @property {boolean} showDistances whether Magnitude and distances is on
 * @property {boolean} showDate whether Date and Time is on
 * @property {number} date the date to show, UTC milliseconds; the scene's own is a finer one in a
 *   simulation, which shows it rounded
 */

/** CSS pixels between the texts and the edges of the canvas */
const MARGIN = 8;
const COLOR = '#FFFFFF';

/** the lines of the comet's values, each with how far its top is above the bottom margin */
const VALUE_LINES = Object.freeze([
	{ above: 50, line: compileFormat('Magnitude:      {0,5:0.00}') },
	{ above: 35, line: compileFormat('Earth Distance: {1,9:0.000000} AU') },
	{ above: 20, line: compileFormat('Sun Distance:   {2,9:0.000000} AU') }
]);
/** the date is level with the last of them */
const DATE_ABOVE = 20;

/**
 * @param {string} text
 * @param {{ x: number, y: number }} place of the corner it is aligned by, CSS pixels
 * @param {'left' | 'right'} [align]
 * @returns {SceneText}
 */
const infoText = (text, { x, y }, align = 'left') => Object.freeze({ text, x, y, align, font: 'info', color: COLOR });

/**
 * the date in the bottom right corner of the canvas
 * @param {number} date UTC milliseconds
 * @param {string} pattern a date format
 * @param {{ width: number, height: number }} size of the canvas, CSS pixels
 * @returns {SceneText}
 */
export function dateText(date, pattern, { width, height }) {
	return infoText(`${formatDate(instantToParts(date), pattern)} UT`, { x: width - MARGIN, y: height - MARGIN - DATE_ABOVE }, 'right');
}

/**
 * the info texts: the selected comet's name in the top left corner, with its magnitude and
 * distances at the scene's date in the bottom left one, and the date in the bottom right one
 * @param {import('./bodies.js').BodiesAtDate} bodies
 * @param {{ width: number, height: number }} size of the canvas, CSS pixels
 * @param {InfoOptions} options
 * @returns {ReadonlyArray<SceneText>}
 */
export function infoTexts({ comets }, size, { selected, showDistances, showDate, date }) {
	/** @type {SceneText[]} */
	const texts = [];
	const shown = comets.find(({ comet }) => comet === selected);
	if (shown) {
		texts.push(infoText(shown.comet.full, { x: MARGIN, y: MARGIN }));
		if (showDistances) {
			const { Magnitude, EarthDist, SunDist } = shown.ephemeris;
			for (const { above, line } of VALUE_LINES) texts.push(infoText(line([Magnitude, EarthDist, SunDist]), { x: MARGIN, y: size.height - MARGIN - above }));
		}
	}
	if (showDate) texts.push(dateText(date, DATE_PERIHELION, size));
	return Object.freeze(texts);
}
