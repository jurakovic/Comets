import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cornerAt, placeOf } from '../../../app/js/ui/components/modal-place.js';

const WINDOW = { width: 1280, height: 800 };
const DIALOG = { width: 640, height: 400 };

test('a dialog\'s place is a fraction of the window, and goes with its size', () => {
	const place = placeOf({ left: 320, top: 80 }, WINDOW);
	assert.deepEqual(place, { left: 0.25, top: 0.1 });
	assert.deepEqual(cornerAt(place, DIALOG, WINDOW), { left: 320, top: 80 });
	assert.deepEqual(cornerAt(place, DIALOG, { width: 1920, height: 1000 }), { left: 480, top: 100 });
});

test('a dialog stays wholly in the window, on each side', () => {
	assert.deepEqual(cornerAt({ left: -0.5, top: -0.1 }, DIALOG, WINDOW), { left: 0, top: 0 });
	assert.deepEqual(cornerAt({ left: 0.9, top: 0.6 }, DIALOG, WINDOW), { left: 640, top: 400 });
	// a window made smaller
	assert.deepEqual(cornerAt({ left: 0.25, top: 0.1 }, DIALOG, { width: 800, height: 410 }), { left: 160, top: 10 });
});

test('a dialog larger than the window has its top left corner in it', () => {
	assert.deepEqual(cornerAt({ left: 0.25, top: 0.1 }, DIALOG, { width: 600, height: 300 }), { left: 0, top: 0 });
});
