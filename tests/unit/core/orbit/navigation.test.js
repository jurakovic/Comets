import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertClose } from '../../../helpers/vectors.js';
import { OPENING_CAMERA } from '../../../../app/js/core/orbit/camera.js';
import { dragCamera, wheelZoom } from '../../../../app/js/core/orbit/navigation.js';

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
