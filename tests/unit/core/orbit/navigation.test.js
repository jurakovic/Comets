import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertClose } from '../../../helpers/vectors.js';
import { OPENING_CAMERA } from '../../../../app/js/core/orbit/camera.js';
import { CAMERA_MOVES, dragCamera, moveCamera, wheelZoom } from '../../../../app/js/core/orbit/navigation.js';

test('a drag turns the camera by half a degree a pixel and tilts it by 0.4, against the pointer', () => {
	assert.deepEqual(dragCamera(OPENING_CAMERA, 20, 0), { h: 5, v: 70, zoom: 100 });
	assert.deepEqual(dragCamera(OPENING_CAMERA, 0, 50), { h: 15, v: 50, zoom: 100 });
	assert.deepEqual(dragCamera(OPENING_CAMERA, 40, -25), { h: 355, v: 80, zoom: 100 });
});

test('a notch of the wheel zooms by 1.15, in when it turns away; a finer turn by its part of a notch', () => {
	assertClose(wheelZoom(-100, true), 1.15, 1e-12, 'away');
	assertClose(wheelZoom(100, true), 1 / 1.15, 1e-12, 'towards');
	assertClose(wheelZoom(-25, true) ** 4, 1.15, 1e-12, 'a quarter');
	// a notch in lines, of which each system has its own number, or in pages
	for (const lines of [1, 3, 5]) {
		assertClose(wheelZoom(-lines, false), 1.15, 1e-12, `${lines} lines away`);
		assertClose(wheelZoom(lines, false), 1 / 1.15, 1e-12, `${lines} lines towards`);
	}
});

const { left, right, up, down, in: zoomIn, out } = CAMERA_MOVES;

/**
 * a camera after a time with keys held, in frames of 20 ms
 * @param {ReadonlyArray<import('../../../../app/js/core/orbit/navigation.js').CameraMove>} moves
 * @param {number} time ms
 */
function hold(moves, time) {
	let camera = OPENING_CAMERA;
	for (let at = 0; at < time; at += 20) camera = moveCamera(camera, moves, 20);
	return camera;
}

/** @param {import('../../../../app/js/core/orbit/camera.js').Camera} actual @param {[h: number, v: number, zoom: number]} expected @param {string} what */
function assertCamera(actual, [h, v, zoom], what) {
	assertClose(actual.h, h, 1e-9, `${what} h`);
	assertClose(actual.v, v, 1e-9, `${what} v`);
	assertClose(actual.zoom, zoom, 1e-9, `${what} zoom`);
}

test('a held key turns or tilts the camera by 60° a second, or zooms it by 2.5', () => {
	assertCamera(hold([left], 1000), [75, 70, 100], 'left');
	assertCamera(hold([right], 500), [345, 70, 100], 'right');
	assertCamera(hold([up], 1000), [15, 130, 100], 'up');
	assertCamera(hold([down], 1500), [15, 340, 100], 'down');
	assertCamera(hold([zoomIn], 1000), [15, 70, 250], 'in');
	assertCamera(hold([out], 2000), [15, 70, 16], 'out');
});

test('held together they add up: opposite ones cancel out, and two of one move count once', () => {
	assertCamera(hold([left, up, zoomIn], 1000), [75, 130, 250], 'three');
	assertCamera(hold([left, right, zoomIn, out], 1000), [15, 70, 100], 'opposite');
	assertCamera(hold([zoomIn, zoomIn], 1000), [15, 70, 250], 'twice');
});

test('a frame counts for 100 ms at most', () => {
	assertCamera(moveCamera(OPENING_CAMERA, [left], 100), [21, 70, 100], '100 ms');
	assert.deepEqual(moveCamera(OPENING_CAMERA, [left, zoomIn], 5000), moveCamera(OPENING_CAMERA, [left, zoomIn], 100));
});
