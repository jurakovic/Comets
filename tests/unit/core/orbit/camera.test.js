import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertClose } from '../../../helpers/vectors.js';
import { cameraProjection, OPENING_CAMERA, project, turnCamera, zoomCamera } from '../../../../app/js/core/orbit/camera.js';

const SUN = { x: 0, y: 0, z: 0 };
const CANVAS = { width: 1200, height: 800 };

/**
 * @param {import('../../../../app/js/core/orbit/camera.js').CanvasPoint} actual
 * @param {[x: number, y: number, depth: number]} expected
 * @param {string} what
 */
function assertPoint(actual, [x, y, depth], what) {
	assertClose(actual.x, x, 1e-9, `${what} x`);
	assertClose(actual.y, y, 1e-9, `${what} y`);
	assertClose(actual.depth, depth, 1e-9, `${what} depth`);
}

test('the camera the viewer opens with', () => {
	assert.deepEqual(OPENING_CAMERA, { h: 15, v: 70, zoom: 100 });
});

test('both angles wrap into [0, 360)', () => {
	assert.deepEqual(turnCamera({ h: 350, v: 10, zoom: 100 }, 20, -30), { h: 10, v: 340, zoom: 100 });
	assert.deepEqual(turnCamera({ h: 0, v: 300, zoom: 100 }, -725, 60), { h: 355, v: 0, zoom: 100 });
	// a full turn less than nothing is 0, not 360
	assert.deepEqual(turnCamera({ h: 0, v: 0, zoom: 100 }, -1e-15, 0), { h: 0, v: 0, zoom: 100 });
});

test('the zoom is multiplied and stays within its limits', () => {
	assert.deepEqual(zoomCamera(OPENING_CAMERA, 1.5), { h: 15, v: 70, zoom: 150 });
	assert.equal(zoomCamera(OPENING_CAMERA, 1000).zoom, 5000);
	assert.equal(zoomCamera(OPENING_CAMERA, 0.001).zoom, 1.5);
});

test('the canvas spans about ±7.5 AU from top to bottom at the opening zoom, and more to the sides', () => {
	const projection = cameraProjection(OPENING_CAMERA, SUN, CANVAS);
	assertClose(projection.halfHeight, 18 * Math.tan(Math.PI / 8), 1e-12, 'half height');
	assertClose(projection.halfWidth, 27 * Math.tan(Math.PI / 8), 1e-12, 'half width');
	assert.equal(projection.halfDepth, 518);
	assert.equal(cameraProjection({ ...OPENING_CAMERA, zoom: 1.5 }, SUN, CANVAS).halfDepth, 1700);
});

test('a canvas without a size is taken as square', () => {
	for (const size of [{ width: 0, height: 0 }, { width: 300, height: 0 }, { width: 0, height: 300 }]) {
		const { halfWidth, halfHeight } = cameraProjection(OPENING_CAMERA, SUN, size);
		assert.equal(halfWidth, halfHeight);
	}
});

test('straight down from the north pole: the vernal equinox right, the summer solstice up', () => {
	const projection = cameraProjection({ h: 0, v: 0, zoom: 100 }, SUN, CANVAS);
	const pixels = 400 / projection.halfHeight;
	assertPoint(project(projection, SUN), [600, 400, 0], 'the Sun');
	assertPoint(project(projection, { x: 1, y: 0, z: 0 }), [600 + pixels, 400, 0], '+X');
	assertPoint(project(projection, { x: 0, y: 1, z: 0 }), [600, 400 - pixels, 0], '+Y');
	assertPoint(project(projection, { x: 0, y: 0, z: 1 }), [600, 400, 1], '+Z');
});

test('along the ecliptic: the north pole up, the far side of the plane behind', () => {
	const projection = cameraProjection({ h: 0, v: 90, zoom: 100 }, SUN, CANVAS);
	const pixels = 400 / projection.halfHeight;
	assertPoint(project(projection, { x: 0, y: 0, z: 1 }), [600, 400 - pixels, 0], '+Z');
	assertPoint(project(projection, { x: 0, y: 1, z: 0 }), [600, 400, -1], '+Y');
	assertPoint(project(projection, { x: 0, y: -1, z: 0 }), [600, 400, 1], '−Y');
});

test('a turn about the pole brings +Y to the right', () => {
	const projection = cameraProjection({ h: 90, v: 0, zoom: 100 }, SUN, CANVAS);
	const pixels = 400 / projection.halfHeight;
	assertPoint(project(projection, { x: 0, y: 1, z: 0 }), [600 + pixels, 400, 0], '+Y');
	assertPoint(project(projection, { x: 1, y: 0, z: 0 }), [600, 400 + pixels, 0], '+X');
});

test('any angles, target and point', () => {
	const target = { x: -3, y: 4, z: 0.5 };
	const projection = cameraProjection({ h: 15, v: 70, zoom: 250 }, target, CANVAS);
	const [ch, sh] = [Math.cos(Math.PI / 12), Math.sin(Math.PI / 12)];
	const [cv, sv] = [Math.cos(70 * Math.PI / 180), Math.sin(70 * Math.PI / 180)];
	const [x, y, z] = [2, -1.5, 0.25];
	const Xc = x * ch + y * sh;
	const Yc = cv * (-x * sh + y * ch) + z * sv;
	const Zc = sv * (x * sh - y * ch) + z * cv;
	const halfH = 7.2 * Math.tan(Math.PI / 8);
	assertPoint(project(projection, { x: target.x + x, y: target.y + y, z: target.z + z }),
		[(Xc / (halfH * 1.5) + 1) / 2 * 1200, (1 - Yc / halfH) / 2 * 800, Zc], 'the point');
	// the target itself stays in the middle at any zoom
	assertPoint(project(cameraProjection({ h: 200, v: 300, zoom: 5000 }, target, CANVAS), target), [600, 400, 0], 'the target');
});
