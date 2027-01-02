import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ephemeris } from '../../../../app/js/core/astro/ephemeris.js';
import { barValues, cometTooltip, perihelionInstant, perihelionText } from '../../../../app/js/core/comets/comet-bar.js';
import { LIVE_VALUES, liveRows } from '../../../../app/js/core/comets/details.js';
import { fieldValue } from '../../../../app/js/core/comets/properties.js';
import { importElements } from '../../../../app/js/core/formats/import.js';
import { instantToJd, jdToInstant } from '../../../../app/js/core/time/julian.js';
import { readVector, readVectorText, VECTOR_NOW } from '../../../helpers/vectors.js';

/** @typedef {import('../../../../app/js/core/comets/comet.js').Comet} Comet */

const ZAGREB = Object.freeze({ latitude: 45.815, longitude: 15.9819 });
const DAY_MS = 86_400_000;
const NOW_JD = instantToJd(VECTOR_NOW);

/** the sample collection, and its session values as the desktop gave them at the vectors' clock */
const sample = importElements([], 'MPC', readVectorText('import/sample.txt')).comets;
/** @type {Map<string, Record<string, number>>} */
const desktop = new Map(readVector('comets.json').comets.map((/** @type {any} */ x) => [x.full, x]));
const value = (/** @type {Comet} */ comet, /** @type {string} */ key) => desktop.get(comet.full)?.[key] ?? fieldValue(comet, key);
/** @param {string} full */
const cometOf = full => {
	const found = sample.find(x => x.full === full);
	assert.ok(found, full);
	return found;
};

test('the magnitude and the altitude now, as the desktop\'s ephemeris has them', () => {
	const at = readVector('ephemeris.json').cases.filter((/** @type {any} */ c) => c.observer.name === 'Zagreb' && Date.parse(c.utc) === VECTOR_NOW);
	assert.equal(at.length, sample.length);
	for (const { comet, observer, ephemeris: { Magnitude, Alt } } of at) {
		const values = barValues(cometOf(comet), VECTOR_NOW, observer);
		assert.deepEqual(values.map(({ key, label, name }) => [key, label, name]), [['CurrentMag', 'mag', 'Current magnitude'], ['CurrentAlt', 'alt', 'Current altitude']]);
		assert.ok(Math.abs(Number(values[0].text) - Magnitude) < 0.00501, `${comet} ${values[0].text}`);
		assert.match(values[1].text, /^-?\d+\.\d°$/);
		assert.ok(Math.abs(parseFloat(values[1].text) - Alt) < 0.0501, `${comet} ${values[1].text}`);
	}
});

test('the altitude is left out while no location is set', () => {
	assert.deepEqual(barValues(cometOf('1P/Halley'), VECTOR_NOW, { latitude: 0, longitude: 0 }).map(({ key }) => key), ['CurrentMag']);
});

test('the trends are those of the live block as it starts at that instant', () => {
	const [magnitude, altitude] = ['Magnitude', 'Alt'].map(key => LIVE_VALUES.findIndex(live => live.key === key));
	const arrows = new Set();
	for (const comet of sample) {
		const [record, previous] = [VECTOR_NOW, VECTOR_NOW - 1000].map(instant => ephemeris(comet, instantToJd(instant), ZAGREB));
		const rows = liveRows(record, previous, ZAGREB.latitude);
		const trends = barValues(comet, VECTOR_NOW, ZAGREB).map(({ trend }) => trend);
		assert.deepEqual(trends, [rows[magnitude].trend, rows[altitude].trend], comet.full);
		for (const [i, { arrow, tone }] of trends.entries()) arrows.add(`${i} ${arrow} ${tone}`);
	}
	// fainter is worse, higher is better
	assert.deepEqual([...arrows].toSorted(), ['0 ▲ worse', '0 ▼ better', '1 ▲ better', '1 ▼ worse']);
});

test('the days to the perihelion and since it, whole ones, and today within a day', () => {
	const at = (/** @type {number} */ days) => perihelionText(NOW_JD + days, VECTOR_NOW);
	assert.equal(at(39.68), 'perihelion in 39 days');
	assert.equal(at(2), 'perihelion in 2 days');
	assert.equal(at(1.99), 'perihelion in 1 day');
	assert.equal(at(1), 'perihelion in 1 day');
	assert.equal(at(0.99), 'perihelion today');
	assert.equal(at(0), 'perihelion today');
	assert.equal(at(-0.99), 'perihelion today');
	assert.equal(at(-1), 'perihelion 1 day ago');
	assert.equal(at(-12.5), 'perihelion 12 days ago');
	// the nearest perihelion of a comet, as it comes nearer
	const Tn = value(cometOf('C/2026 T99 (Parabola Test)'), 'Tn');
	assert.equal(perihelionText(Number(Tn), VECTOR_NOW), 'perihelion in 15 days');
	assert.equal(perihelionText(Number(Tn), VECTOR_NOW + 20 * DAY_MS), 'perihelion 4 days ago');
});

test('the Perihelion Date preset is the nearest perihelion', () => {
	const halley = cometOf('1P/Halley');
	assert.equal(perihelionInstant(halley, value), jdToInstant(Number(value(halley, 'Tn'))));
	assert.equal(new Date(perihelionInstant(halley, value)).toISOString(), '2061-08-01T12:31:23.000Z');
});

test('the tooltip: the full name over T, P, q, r, d and m', () => {
	assert.equal(cometTooltip(cometOf('1P/Halley'), value),
		'1P/Halley\nT: 01 Aug 2061 12:31:23\nP: 75.4705 years\nq: 0.570945 AU\nr: 35.011933 AU\nd: 35.198224 AU\nm: 25.59');
	assert.equal(cometTooltip(cometOf('C/2023 A3 (Tsuchinshan-ATLAS)'), value),
		'C/2023 A3 (Tsuchinshan-ATLAS)\nT: 27 Sep 2024 20:00:31\nP: -\nq: 0.391312 AU\nr: 8.716899 AU\nd: 9.049030 AU\nm: 18.81');
});

test('the period shows below 10000 years, and "-" from there on', () => {
	const southern = cometOf('C/1947 X1-B (Southern comet)');
	assert.match(cometTooltip(southern, value), /^P: 3300\.7960 years$/m);
	assert.match(cometTooltip(cometOf('A/2018 W3'), value), /^P: -$/m);
	assert.match(cometTooltip({ ...southern, P: 9999.99999 }, value), /^P: 10000\.0000 years$/m);
	assert.match(cometTooltip({ ...southern, P: 10_000 }, value), /^P: -$/m);
});
