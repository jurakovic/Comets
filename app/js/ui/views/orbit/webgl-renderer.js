// The orbit viewer's scene drawn with WebGL2: the grid, the orbit lines of the planets and the
// comets, the axes, the bodies and the markers, what is nearer over what is farther. INTERNALS.md,
// How the UI is written.
import { cometOrbitLine, dateRotation } from '../../../core/astro/orbit-sampling.js';
import { planetOrbitLine } from '../../../core/astro/planets.js';
import { ORBIT_WIDTH } from '../../../core/orbit/orbits.js';
import { fitCanvas } from '../../device-pixels.js';
import { createLinePainter } from './webgl-lines.js';
import { createShapePainter } from './webgl-shapes.js';

/** @typedef {import('../../../core/astro/planets.js').Planet} Planet */
/** @typedef {import('../../../core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../core/orbit/grid.js').Lines} Lines */
/** @typedef {import('./webgl-lines.js').Line} Line */

/**
 * the scene at one moment, as the core gives it
 * @typedef {object} OrbitScene
 * @property {number} jd
 * @property {import('../../../core/orbit/camera.js').Projection} projection of the camera on a
 *   canvas of the size `resize` gave
 * @property {import('../../../core/orbit/grid.js').GridLines | null} grid
 * @property {ReadonlyArray<import('../../../core/orbit/orbits.js').PlanetOrbit>} planetOrbits
 * @property {ReadonlyArray<import('../../../core/orbit/orbits.js').CometOrbit>} cometOrbits of
 *   comets `setOrbits` was given
 * @property {ReadonlyArray<Lines>} axes
 * @property {ReadonlyArray<import('../../../core/orbit/bodies.js').Dot>} dots
 * @property {ReadonlyArray<import('../../../core/orbit/markers.js').Marker>} markers
 */

/**
 * what draws the scene on a canvas; the texts over it are the canvas' owner's
 * @typedef {object} OrbitRenderer
 * @property {(size: import('../../device-pixels.js').ScreenSize) => { width: number, height: number } | null} resize
 *   fits the canvas to the element of that size, which clears it, and gives its own size in CSS
 *   pixels; null for an element that is hidden
 * @property {(comets: ReadonlyArray<Comet>) => void} setOrbits the comets loaded: the line made for
 *   one as its orbit is first drawn is kept for as long as it is loaded
 * @property {(scene: OrbitScene) => void} draw
 * @property {(scene: OrbitScene, context: CanvasRenderingContext2D) => boolean} capture draws the
 *   scene and copies the picture onto a Canvas 2D, pixel for pixel; false when it cannot be drawn
 */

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
	/** the grid and the axes in turn: they change with the camera, so they are made as they are drawn */
	let ruled = lines.create(true);
	let shapes = createShapePainter(gl);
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
		ruled = lines.create(true);
		shapes = createShapePainter(gl);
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

	/**
	 * @param {Lines} straight
	 * @param {number} [alpha]
	 */
	function drawRuled({ points, width, color }, alpha) {
		lines.setPoints(ruled, points);
		lines.draw(ruled, { width, colors: { upper: color, lower: color }, alpha });
	}

	/** @type {OrbitRenderer} */
	const renderer = {
		resize: size => fitCanvas(canvas, size),
		setOrbits(comets) {
			const loaded = new Set(comets);
			for (const [comet, line] of cometLines) {
				if (loaded.has(comet)) continue;
				lines.remove(line);
				cometLines.delete(comet);
			}
		},
		draw({ jd, projection, grid, planetOrbits, cometOrbits, axes, dots, markers }) {
			// nothing can be made on it; the scene is asked for again once it is restored
			if (gl.isContextLost()) return;
			gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
			gl.clearColor(0, 0, 0, 1);
			gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
			gl.enable(gl.DEPTH_TEST);
			// of two at the same depth, the one drawn later shows
			gl.depthFunc(gl.LEQUAL);
			gl.enable(gl.BLEND);
			gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
			lines.begin(projection);
			if (grid) {
				gl.depthMask(grid.writesDepth);
				drawRuled(grid, grid.alpha);
				// the clearing of the next frame needs it too
				gl.depthMask(true);
			}
			for (const { planet, colors } of planetOrbits) lines.draw(planetLine(planet, jd), { width: ORBIT_WIDTH, colors });
			const turn = dateRotation(jd);
			for (const { comet, colors } of cometOrbits) lines.draw(cometLine(comet), { width: ORBIT_WIDTH, colors, turn });
			for (const axis of axes) drawRuled(axis);
			shapes.draw(projection, dots, markers);
		},
		capture(scene, context) {
			renderer.draw(scene);
			if (gl.isContextLost()) return false;
			// at once: the browser may clear the canvas once it has shown the picture
			context.drawImage(canvas, 0, 0);
			return true;
		}
	};
	return renderer;
}
