import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { VECTOR_NOW } from '../../../helpers/vectors.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { infoTexts } from '../../../../app/js/core/orbit/info.js';

const [A, B] = SAMPLE;
const SIZE = { width: 1200, height: 800 };

/** two comets, the second with the given magnitude and distances @param {[number, number, number]} values */
const bodies = ([Magnitude, EarthDist, SunDist]) => ({
	...bodiesAt([], 2461332),
	comets: [[A, 1, 1, 1], [B, Magnitude, EarthDist, SunDist]].map(([comet, magnitude, earth, sun]) => ({
		comet: /** @type {typeof A} */ (comet),
		position: { x: 1, y: 0, z: 0 },
		ephemeris: /** @type {any} */ ({ Magnitude: magnitude, EarthDist: earth, SunDist: sun })
	}))
});

const OPTIONS = Object.freeze({ selected: B, showDistances: true, showDate: true, date: VECTOR_NOW });

test('the selected comet\'s name and values on the left, the date on the right', () => {
	const common = { font: 'info', color: '#FFFFFF' };
	assert.deepEqual(infoTexts(bodies([9.124, 0.5, 12.3456789]), SIZE, OPTIONS), [
		{ text: B.full, x: 8, y: 8, align: 'left', ...common },
		{ text: 'Magnitude:       9.12', x: 8, y: 742, align: 'left', ...common },
		{ text: 'Earth Distance:  0.500000 AU', x: 8, y: 757, align: 'left', ...common },
		{ text: 'Sun Distance:   12.345679 AU', x: 8, y: 772, align: 'left', ...common },
		{ text: '18 Oct 2026 12:00:00 UT', x: 1192, y: 772, align: 'right', ...common }
	]);
});

test('values wider than their columns push the text on', () => {
	const texts = infoTexts(bodies([-10.25, 123.4567891, 100]), SIZE, OPTIONS).map(({ text }) => text);
	assert.deepEqual(texts.slice(1, 4), ['Magnitude:      -10.25', 'Earth Distance: 123.456789 AU', 'Sun Distance:   100.000000 AU']);
});

test('each text shows only when it is on, the comet\'s only while one is selected', () => {
	const shown = (/** @type {Partial<Parameters<typeof infoTexts>[2]>} */ options) =>
		infoTexts(bodies([1, 1, 1]), SIZE, { ...OPTIONS, ...options }).map(({ text }) => text);
	assert.deepEqual(shown({ showDistances: false }), [B.full, '18 Oct 2026 12:00:00 UT']);
	assert.equal(shown({ showDate: false }).length, 4);
	assert.deepEqual(shown({ showDistances: false, showDate: false }), [B.full]);
	assert.deepEqual(shown({ selected: null }), ['18 Oct 2026 12:00:00 UT']);
});

test('the date is the one given, not the scene\'s', () => {
	const [text] = infoTexts(bodies([1, 1, 1]), SIZE, { ...OPTIONS, selected: null, date: Date.UTC(1700, 0, 2, 3, 4, 5) });
	assert.equal(text.text, '02 Jan 1700 03:04:05 UT');
});
