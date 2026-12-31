import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { assertClose, utcInstant, VECTOR_NOW } from '../../../helpers/vectors.js';
import { planetOrbitLine } from '../../../../app/js/core/astro/planets.js';
import { instantToJd } from '../../../../app/js/core/time/julian.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { cameraProjection, MIN_ZOOM, OPENING_CAMERA, project } from '../../../../app/js/core/orbit/camera.js';
import { oneCometFrame, openingCamera, pictureDate } from '../../../../app/js/core/orbit/one-comet.js';

/** @typedef {import('../../../../app/js/core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../../app/js/core/orbit/camera.js').ScenePoint} ScenePoint */

const SUN = { x: 0, y: 0, z: 0 };
/** wide, tall and square canvases */
const SIZES = [{ width: 880, height: 220 }, { width: 440, height: 850 }, { width: 358, height: 358 }];
const comet = (/** @type {string} */ full) => /** @type {Comet} */ (SAMPLE.find(c => c.full === full));
const HALLEY = comet('1P/Halley');

/** the comet alone at a date @param {Comet} comet @param {number} [instant] */
const bodiesOf = (comet, instant = VECTOR_NOW) => bodiesAt([comet], instantToJd(instant));

/** @param {ScenePoint} position */
const alone = position => ({ ...bodiesOf(HALLEY), comets: [{ comet: HALLEY, position, ephemeris: /** @type {any} */ ({}) }] });

/**
 * how far a point is from the middle of the canvas, the Sun's place, as a share of the way to its edges
 * @param {import('../../../../app/js/core/orbit/camera.js').Camera} camera
 * @param {ScenePoint} point
 * @param {{ width: number, height: number }} size
 */
function reachOf(camera, point, size) {
	const { x, y } = project(cameraProjection(camera, SUN, size), point);
	return Math.max(Math.abs(2 * x / size.width - 1), Math.abs(2 * y / size.height - 1));
}

test('the date of the picture is the whole minute of the clock, before 1970 too', () => {
	const minute = utcInstant('2026-10-18T12:34:00Z');
	assert.deepEqual([0, 1, 59_999, 60_000].map(ms => pictureDate(minute + ms) - minute), [0, 0, 0, 60_000]);
	assert.equal(pictureDate(utcInstant('1700-01-01T00:00:30Z')), utcInstant('1700-01-01T00:00:00Z'));
});

test('the picture opens at the viewer\'s angles, with every comet in it and room around it', () => {
	for (const size of SIZES) {
		for (const comet of SAMPLE) {
			const bodies = bodiesOf(comet);
			const camera = openingCamera(bodies, size);
			assert.deepEqual([camera.h, camera.v], [OPENING_CAMERA.h, OPENING_CAMERA.v]);
			const reach = reachOf(camera, bodies.comets[0].position, size);
			// the farthest ones are out of reach of the zoom
			if (camera.zoom === MIN_ZOOM) continue;
			assert.ok(reach <= 0.7 + 1e-9, `${comet.full} at ${reach} of ${size.width}×${size.height}`);
		}
	}
});

test('a comet beyond Mars is as far from the middle as it may be, across or down, whichever it reaches first', () => {
	const [wide, tall] = SIZES;
	const far = bodiesOf(HALLEY);
	for (const size of SIZES) assertClose(reachOf(openingCamera(far, size), far.comets[0].position, size), 0.7, 1e-9, `${size.width}×${size.height}`);
	// high over the ecliptic, only the height counts: twice as high is twice as far out
	const [near, twice] = [10, 20].map(z => openingCamera(alone({ x: 0, y: 0, z }), wide));
	assertClose(near.zoom, 2 * twice.zoom, 1e-9, 'zoom');
	// to the right at the opening turn, only the width does
	const right = alone({ x: 10 * Math.cos(Math.PI / 12), y: 10 * Math.sin(Math.PI / 12), z: 0 });
	const { halfWidth } = cameraProjection(openingCamera(right, tall), SUN, tall);
	assertClose(halfWidth, 10 / 0.7, 1e-9, 'half width');
});

test('it opens no closer than shows all of Mars\' orbit, however near the Sun the comet is', () => {
	for (const size of SIZES) {
		const camera = openingCamera(alone({ x: 0.1, y: 0, z: 0 }), size);
		assert.deepEqual(openingCamera(alone({ x: 0, y: 0.3, z: -0.2 }), size), camera);
		const line = planetOrbitLine('Mars', instantToJd(VECTOR_NOW));
		let farthest = 0;
		for (let i = 0; i < line.length; i += 3) farthest = Math.max(farthest, reachOf(camera, { x: line[i], y: line[i + 1], z: line[i + 2] }, size));
		assert.ok(farthest > 0.65 && farthest < 0.8, `${farthest}`);
	}
});

test('a comet beyond the zoom opens at its farthest', () => {
	assert.equal(openingCamera(alone({ x: 0, y: 0, z: 2000 }), SIZES[0]).zoom, MIN_ZOOM);
});

test('the picture is the viewer\'s opening one over the comet alone, the date its only text at the edges', () => {
	const [size] = SIZES;
	const date = utcInstant('2061-08-01T12:31:00Z');
	const bodies = bodiesOf(HALLEY, date);
	const camera = openingCamera(bodies, size);
	const frame = oneCometFrame(bodies, camera, date, size);
	assert.equal(frame.jd, instantToJd(date));
	assert.deepEqual(frame.projection, cameraProjection(camera, SUN, size));
	assert.deepEqual([frame.grid, frame.axes], [null, []]);
	const planets = ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
	assert.deepEqual(frame.planetOrbits.map(({ planet }) => planet), planets.slice(0, 5));
	assert.deepEqual(frame.cometOrbits, [{ comet: HALLEY, colors: { upper: '#FF6347', lower: '#B22222' } }]);
	assert.deepEqual(frame.dots.map(({ name }) => name), ['Sun', ...planets, '1P/Halley']);
	assert.deepEqual(frame.markers.map(({ name, color }) => [name, color]), [['1P/Halley', '#FF0000']]);
	assert.deepEqual(frame.texts.map(({ text }) => text), [...planets, '1P/Halley', '01 Aug 2061 12:31 UT']);
	const { x, y, align, font } = /** @type {import('../../../../app/js/core/orbit/labels.js').SceneText} */ (frame.texts.at(-1));
	assert.deepEqual({ x, y, align, font }, { x: 872, y: 192, align: 'right', font: 'info' });
});
