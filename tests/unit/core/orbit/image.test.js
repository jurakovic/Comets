import { test } from 'node:test';
import assert from 'node:assert/strict';
import { IMAGE_ACTIONS, orbitFileName } from '../../../../app/js/core/orbit/image.js';

test('it saves as PNG first, or as JPEG, named for the local time', () => {
	const local = { year: 2026, month: 10, day: 18, hour: 14, minute: 5, second: 1 };
	assert.deepEqual(IMAGE_ACTIONS.map(({ label, format }) => [label, format.type, orbitFileName(local, format)]), [
		['Save image', 'image/png', 'Comets_OrbitViewer_2026-10-18_140501.png'],
		['Save as JPEG', 'image/jpeg', 'Comets_OrbitViewer_2026-10-18_140501.jpg']
	]);
});
