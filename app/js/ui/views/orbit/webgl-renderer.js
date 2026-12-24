// The orbit viewer's scene drawn with WebGL2: the orbit lines of the planets and the comets, nearer
// lines over farther ones. INTERNALS.md, How the UI is written.
import { cometOrbitLine, dateRotation } from '../../../core/astro/orbit-sampling.js';
import { planetOrbitLine } from '../../../core/astro/planets.js';
import { ORBIT_WIDTH } from '../../../core/orbit/orbits.js';
import { fitCanvas } from '../../device-pixels.js';
import { createLinePainter } from './webgl-lines.js';

/** @typedef {import('../../../core/astro/planets.js').Planet} Planet */
/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('./webgl-lines.js').Line} Line */

/**
 * the scene at one moment, as the core gives it
 * @typedef {object} OrbitFrame
 * @property {number} jd
 * @property {import('../../../core/orbit/camera.js').Projection} projection of the camera on a
 *   canvas of the size `resize` gave
 * @property {ReadonlyArray<import('../../../core/orbit/orbits.js').PlanetOrbit>} planetOrbits
 * @property {ReadonlyArray<import('../../../core/orbit/orbits.js').CometOrbit>} cometOrbits of
 *   comets `setOrbits` was given
 */

/**
 * what draws the scene on a canvas
 * @typedef {object} OrbitRenderer
 * @property {(size: import('../../device-pixels.js').ScreenSize) => { width: number, height: number } | null} resize
 *   fits the canvas to the element of that size, which clears it, and gives its own size in CSS
 *   pixels; null for an element that is hidden
 * @property {(comets: ReadonlyArray<Comet>) => void} setOrbits the comets loaded: the line made for
 *   one as its orbit is first drawn is kept for as long as it is loaded
 * @property {(frame: OrbitFrame) => void} draw
 */

/** the turn of a line that is already in the ecliptic of date @type {import('../../../core/astro/orbit-sampling.js').Matrix3} */
const NO_TURN = Object.freeze(/** @type {const} */ ([1, 0, 0, 0, 1, 0, 0, 0, 1]));

/**
 * @param {HTMLCanvasElement} canvas
 * @param {() => void} redraw called when the picture was lost with the graphics memory, as when the
 *   graphics driver restarts, and can be drawn again
 * @returns {OrbitRenderer | null} null where the browser has no WebGL2
 */
export function createWebGlRenderer(canvas, redraw) {
	const gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
	if (!gl) return null;
	let lines = createLinePainter(gl);
	/** @type {Map<Comet, Line>} in the ecliptic of J2000, so that no change of the date touches them */
	const cometLines = new Map();
	/** @type {Map<Planet, { line: Line, jd: number }>} each with the date it is for */
	const planetLines = new Map();

	canvas.addEventListener('webglcontextlost', event => {
		// otherwise it is never restored
		event.preventDefault();
	});
	canvas.addEventListener('webglcontextrestored', () => {
		cometLines.clear();
		planetLines.clear();
		lines = createLinePainter(gl);
		redraw();
	});

	/**
	 * @param {Planet} planet
	 * @param {number} jd
	 */
	function planetLine(planet, jd) {
		let entry = planetLines.get(planet);
		if (!entry) {
			entry = { line: lines.create(), jd: NaN };
			planetLines.set(planet, entry);
		}
		if (entry.jd !== jd) {
			lines.setPoints(entry.line, planetOrbitLine(planet, jd));
			entry.jd = jd;
		}
		return entry.line;
	}

	/** @param {Comet} comet */
	function cometLine(comet) {
		let line = cometLines.get(comet);
		if (!line) {
			line = lines.create();
			lines.setPoints(line, cometOrbitLine(comet));
			cometLines.set(comet, line);
		}
		return line;
	}

	return {
		resize: size => fitCanvas(canvas, size),
		setOrbits(comets) {
			const loaded = new Set(comets);
			for (const [comet, line] of cometLines) {
				if (loaded.has(comet)) continue;
				lines.remove(line);
				cometLines.delete(comet);
			}
		},
		draw({ jd, projection, planetOrbits, cometOrbits }) {
			// nothing can be made on it; the frame is asked for again once it is restored
			if (gl.isContextLost()) return;
			gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
			gl.clearColor(0, 0, 0, 1);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			gl.enable(gl.DEPTH_TEST);
			// of two at the same depth, the one drawn later shows
			gl.depthFunc(gl.LEQUAL);
			lines.begin(projection, ORBIT_WIDTH);
			for (const { planet, colors } of planetOrbits) lines.draw(planetLine(planet, jd), NO_TURN, colors);
			const turn = dateRotation(jd);
			for (const { comet, colors } of cometOrbits) lines.draw(cometLine(comet), turn, colors);
		}
	};
}
