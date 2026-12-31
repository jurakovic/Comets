import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeClock } from '../../../helpers/fakes.js';
import { readVectorText, VECTOR_NOW } from '../../../helpers/vectors.js';
import { COLUMN_CHOICES, columnKeys, COLUMNS, DEFAULT_COLUMNS, fitColumns, headingSort, narrowColumns, toggleColumn, wideColumns } from '../../../../app/js/core/comets/columns.js';
import { createComet } from '../../../../app/js/core/comets/comet.js';
import { sortProperty } from '../../../../app/js/core/comets/sort.js';
import { importElements } from '../../../../app/js/core/formats/import.js';
import { createObservationsService } from '../../../../app/js/services/observations.js';

/** @typedef {import('../../../../app/js/core/comets/columns.js').Column} Column */
/** @typedef {import('../../../../app/js/core/comets/columns.js').FittedColumn} FittedColumn */

const everywhere = () => true;
const nowhere = (/** @type {string} */ key) => key !== 'CurrentAlt';
const headings = (/** @type {ReadonlyArray<Readonly<Column>>} */ columns) => columns.map(c => c.heading);
/** the headings that fit in a room, characters */
const fitting = (/** @type {ReadonlyArray<Readonly<Column>>} */ columns, /** @type {number} */ room, /** @type {number} */ least = 1) =>
	headings(fitColumns(columns, room, least).map(({ column }) => column));
const total = (/** @type {ReadonlyArray<Readonly<FittedColumn>>} */ fitted) => fitted.reduce((sum, { width }) => sum + width, 0);
const columnOf = (/** @type {string} */ key) => {
	const found = COLUMNS.find(c => c.key === key);
	assert.ok(found, key);
	return found;
};
const full = importElements([], 'MPC', readVectorText('import/full/Soft00Cmt.txt')).comets;

test('the columns in the table\'s order, each with its heading, the property\'s label and unit, and its sort', () => {
	assert.deepEqual(COLUMNS.map(c => [c.key, c.heading, c.label]), [
		['full', 'Comet', 'Full name'],
		['CurrentMag', 'Mag', 'Current magnitude'],
		['CurrentAlt', 'Altitude', 'Current altitude (°)'],
		['Tn', 'Perihelion', 'Perihelion date'],
		['CurrentSunDist', 'Sun', 'Current distance from Sun (AU)'],
		['CurrentEarthDist', 'Earth', 'Current distance from Earth (AU)'],
		['name', 'Discoverer', 'Discoverer'],
		['PerihMag', 'Peri. mag', 'Perihelion magnitude'],
		['q', 'Peri. dist.', 'Perihelion distance (AU)'],
		['PerihEarthDist', 'Peri. Earth', 'Perihelion distance from Earth (AU)'],
		['P', 'Period', 'Period (years)'],
		['Q', 'Aphelion', 'Aphelion distance (AU)'],
		['a', 'a', 'Semi-major axis (AU)'],
		['e', 'e', 'Eccentricity'],
		['i', 'i', 'Inclination (°)'],
		['N', 'Ω', 'Longitude of Ascending Node (°)'],
		['w', 'ω', 'Argument of Pericenter (°)']
	]);
	assert.ok(Object.isFrozen(COLUMNS) && COLUMNS.every(c => Object.isFrozen(c)));
	// a heading sorts by what the sort menu offers
	for (const { key, sort } of COLUMNS) assert.equal(sortProperty(sort).key, key === 'full' ? 'sortkey' : key);
});

test('the formats', () => {
	const comet = createComet({ full: '1P/Halley', id: '1P', name: 'Halley', q: 0.5, e: 0.9 });
	assert.ok(comet);
	const text = (/** @type {string} */ key, /** @type {number | string} */ value) => columnOf(key).format(value, comet);
	assert.equal(text('full', '1P/Halley'), '1P/Halley');
	assert.equal(text('CurrentMag', 9.725), '9.73');
	assert.equal(text('CurrentAlt', 53.58), '53.6°');
	assert.equal(text('CurrentAlt', -16.94), '-16.9°');
	// JD 2461371.678, 27 Nov 2026 04:16
	assert.equal(text('Tn', 2461371.678), '27.11.2026.');
	assert.equal(text('CurrentSunDist', 1.378092), '1.378');
	assert.equal(text('CurrentEarthDist', 0.67358), '0.674');
	assert.equal(text('name', 'Halley'), 'Halley');
	assert.equal(text('PerihMag', 10.768), '10.77');
	assert.equal(text('q', 1.265109), '1.265');
	assert.equal(text('PerihEarthDist', 1.403103), '1.403');
	assert.equal(text('P', 21.460584), '21.46');
	assert.equal(text('Q', 14.180001), '14.180');
	assert.equal(text('a', 7.722555), '7.723');
	assert.equal(text('e', 0.83618), '0.8362');
	assert.deepEqual([text('i', 95.7919), text('N', 1.4736), text('w', 47.0652)], ['95.79°', '1.47°', '47.07°']);
});

test('the period and the aphelion are empty from 1000 years, the semi-major axis is not', () => {
	const texts = (/** @type {number} */ e) => {
		const comet = createComet({ full: 'C/2000 A1', id: 'C/2000 A1', q: 1, e });
		assert.ok(comet);
		return ['P', 'Q', 'a'].map(key => columnOf(key).format(/** @type {any} */ (comet)[key], comet));
	};
	assert.deepEqual(texts(0.98999), ['998.50', '198.800', '99.900']);
	assert.deepEqual(texts(0.9901), ['', '', '101.010']);
});

test('an altitude under the horizon is muted, and nothing else', () => {
	assert.deepEqual([-0.01, 0, 12].map(columnOf('CurrentAlt').muted), [true, false, false]);
	assert.equal(columnOf('CurrentMag').muted(-5), false);
});

test('the texts of the whole MPC file fit their columns, but for some names', () => {
	const observations = createObservationsService({ clock: createFakeClock(VECTOR_NOW), observer: () => ({ latitude: 45.8, longitude: 16 }) });
	for (const column of COLUMNS) {
		const longer = full.map(comet => column.format(observations.value(comet, column.key), comet)).filter(text => text.length > column.width);
		// names are cut off: of the 963, one in 14 full names is longer
		assert.ok(longer.length <= ({ full: 70, name: 20 }[column.key] ?? 0), `${column.key}: ${longer.length}, as ${longer[0]}`);
		assert.ok(column.heading.length <= column.width, column.heading);
	}
	assert.ok(full.filter(comet => comet.full.length > 32).length <= 3);
});

test('a wide window has the name and the columns chosen, in the table\'s order, the altitude where the location gives it', () => {
	assert.deepEqual(headings(wideColumns(DEFAULT_COLUMNS, everywhere)), ['Comet', 'Mag', 'Altitude', 'Perihelion', 'Sun', 'Earth']);
	assert.deepEqual(headings(wideColumns(DEFAULT_COLUMNS, nowhere)), ['Comet', 'Mag', 'Perihelion', 'Sun', 'Earth']);
	assert.deepEqual(headings(wideColumns(['q', 'CurrentMag'], everywhere)), ['Comet', 'Mag', 'Peri. dist.']);
	assert.deepEqual(headings(wideColumns([], everywhere)), ['Comet']);
});

test('the user chooses among all the columns but the name, each checked and unchecked in the table\'s order', () => {
	assert.deepEqual(COLUMN_CHOICES, COLUMNS.slice(1));
	assert.deepEqual(DEFAULT_COLUMNS, ['CurrentMag', 'CurrentAlt', 'Tn', 'CurrentSunDist', 'CurrentEarthDist']);
	assert.deepEqual(toggleColumn(DEFAULT_COLUMNS, 'Tn'), ['CurrentMag', 'CurrentAlt', 'CurrentSunDist', 'CurrentEarthDist']);
	assert.deepEqual(toggleColumn(['CurrentMag', 'w'], 'q'), ['CurrentMag', 'q', 'w']);
	assert.deepEqual(toggleColumn(['q'], 'q'), []);
	assert.ok(Object.isFrozen(toggleColumn([], 'q')));
});

test('of any list of keys, those of columns to choose, once each and in order', () => {
	assert.deepEqual(columnKeys(['w', 'nonsense', 'q', null, 'full', 'q', 3]), ['q', 'w']);
	assert.deepEqual(columnKeys([]), []);
});

test('a narrow window has the name and the value sorted by, or the magnitude in a sort by designation', () => {
	const sortedBy = (/** @type {string} */ property) => headings(narrowColumns({ property, ascending: true }));
	assert.deepEqual(sortedBy('sortkey'), ['Comet', 'Mag']);
	assert.deepEqual(sortedBy('CurrentMag'), ['Comet', 'Mag']);
	assert.deepEqual(sortedBy('CurrentAlt'), ['Comet', 'Altitude']);
	// also one that is not shown at first
	assert.deepEqual(sortedBy('Q'), ['Comet', 'Aphelion']);
	assert.deepEqual(sortedBy('name'), ['Comet', 'Discoverer']);
});

test('as many columns fit as the room has space for, from the left, and the name in any', () => {
	const columns = wideColumns(DEFAULT_COLUMNS, everywhere);
	// 22.5 characters for the names, 6.5 for the magnitude, 9.5 for the altitude, 12.5 for the date, 8.5 for each distance
	const rooms = [22.5, 29, 38.5, 51, 59.5, 68];
	rooms.forEach((room, i) => {
		assert.deepEqual(fitting(columns, room), headings(columns).slice(0, i + 1), `${room}`);
		assert.deepEqual(fitting(columns, room - 0.1), headings(columns).slice(0, Math.max(i, 1)), `${room - 0.1}`);
		assert.equal(total(fitColumns(columns, room)), room);
	});
	assert.deepEqual(fitting(columns, 5), ['Comet']);
	// one that does not fit ends them: a narrower one after it is not taken in its place
	assert.deepEqual(fitting([columnOf('full'), columnOf('q'), columnOf('e')], 31), ['Comet']);
});

test('the names get the room that is left first, as far as the longest; more is left to share', () => {
	const columns = wideColumns(DEFAULT_COLUMNS, everywhere);
	const [name, ...rest] = fitColumns(columns, 72);
	assert.equal(name.width, 26.5);
	assert.deepEqual(rest.map(({ width }) => width), [6.5, 9.5, 12.5, 8.5, 8.5]);
	assert.equal(fitColumns(columns, 79)[0].width, 33.5);
	assert.equal(fitColumns(columns, 200)[0].width, 33.5);
	assert.equal(fitColumns(columns, 45)[0].width, 29, 'also of a column that does not fit');
});

test('a narrow window\'s two columns show in any room', () => {
	const columns = narrowColumns({ property: 'name', ascending: true });
	assert.deepEqual(fitting(columns, 36, 2), ['Comet', 'Discoverer']);
	assert.deepEqual(fitColumns(columns, 36, 2).map(({ width }) => width), [22.5, 21.5]);
	assert.deepEqual(fitting(columns, 36), ['Comet']);
});

test('a heading sorts by its column, the altitude from the highest; another click turns it round', () => {
	const click = (/** @type {import('../../../../app/js/core/comets/sort.js').Sort} */ sort, /** @type {string} */ key) => ({ ...headingSort(sort, columnOf(key)) });
	const byMagnitude = { property: 'CurrentMag', ascending: true };
	assert.deepEqual(click(byMagnitude, 'full'), { property: 'sortkey', ascending: true });
	assert.deepEqual(click({ ...byMagnitude, ascending: false }, 'q'), { property: 'q', ascending: true });
	assert.deepEqual(click(byMagnitude, 'CurrentMag'), { property: 'CurrentMag', ascending: false });
	assert.deepEqual(click({ ...byMagnitude, ascending: false }, 'CurrentMag'), byMagnitude);
	assert.deepEqual(click(byMagnitude, 'CurrentAlt'), { property: 'CurrentAlt', ascending: false });
	assert.deepEqual(click({ property: 'CurrentAlt', ascending: false }, 'CurrentAlt'), { property: 'CurrentAlt', ascending: true });
});
