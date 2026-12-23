// The orbit viewer's markers: the crosshairs around the selected comet's dot and the marked ones'.
import { cometLook } from './bodies.js';

/** @typedef {import('../comets/comet.js').Comet} Comet */

/**
 * a crosshair of four arms around a comet's dot: up, down, left and right on the canvas, each
 * from one distance from the middle of the dot to the other, CSS pixels
 * @typedef {object} Marker
 * @property {string} name the comet's full name
 * @property {import('./camera.js').ScenePoint} position of the comet
 * @property {number} from
 * @property {number} to
 * @property {number} width of the arms' lines, CSS pixels
 * @property {string} color `#RRGGBB`
 */

/**
 * what decides which comets have a marker
 * @typedef {object} MarkerOptions
 * @property {Comet | null} selected
 * @property {boolean} selectedMarker whether the selected comet's Marker is on
 * @property {ReadonlySet<Comet>} marked
 */

const SELECTED_COLOR = '#FF0000';
const MARKED_COLOR = '#00BFFF';
const LINE_WIDTH = 3;

/**
 * the markers of the selected comet and the marked ones, in list order; they show whatever the
 * date filter says, and a comet that is both has a marked one's, as on the desktop
 * @param {import('./bodies.js').BodiesAtDate} bodies
 * @param {MarkerOptions} options
 * @returns {ReadonlyArray<Marker>}
 */
export function cometMarkers({ comets }, { selected, selectedMarker, marked }) {
	return Object.freeze(comets
		.filter(({ comet }) => marked.has(comet) || (selectedMarker && comet === selected))
		.map(({ comet, position, ephemeris }) => {
			const { size } = cometLook(ephemeris.Magnitude);
			return Object.freeze({
				name: comet.full,
				position,
				from: size + 4,
				to: size + 8,
				width: LINE_WIDTH,
				color: marked.has(comet) ? MARKED_COLOR : SELECTED_COLOR
			});
		}));
}
