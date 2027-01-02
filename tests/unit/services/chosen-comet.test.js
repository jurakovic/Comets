import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeClock } from '../../helpers/fakes.js';
import { readVector, readVectorText, VECTOR_NOW } from '../../helpers/vectors.js';
import { createStore } from '../../../app/js/lib/store.js';
import { createFilter } from '../../../app/js/core/comets/filter.js';
import { importElements, previewImport } from '../../../app/js/core/formats/import.js';
import { createChosenCometService } from '../../../app/js/services/chosen-comet.js';
import { createObservationsService } from '../../../app/js/services/observations.js';
import { createSelectionService } from '../../../app/js/services/selection.js';
import { DEFAULT_SETTINGS } from '../../../app/js/services/settings.js';

/** @typedef {import('../../../app/js/core/comets/comet.js').Comet} Comet */
/** @typedef {import('../../../app/js/services/database.js').DatabaseState} DatabaseState */
/** @typedef {import('../../../app/js/services/database.js').DatabaseChange} DatabaseChange */

const load = () => importElements([], 'MPC', readVectorText('import/sample.txt')).comets;
const sample = load();
/** the sample's brightest at the vector clock, as the desktop's quick selection has it */
const BRIGHTEST = readVector('selection.json').cases.find((/** @type {any} */ c) => c.type === 'Brightest').comet;
/** @param {string} full @param {ReadonlyArray<Comet>} [comets] */
const named = (full, comets = sample) => /** @type {Comet} */ (comets.find(comet => comet.full === full));

/** the chosen comet over a database store the test changes, with what it says of each change */
function setup(/** @type {ReadonlyArray<Comet>} */ comets = [], loaded = true) {
	const database = createStore(/** @type {Readonly<DatabaseState>} */ ({ comets, change: 'load', loaded }));
	const clock = createFakeClock(VECTOR_NOW);
	const { value, offers } = createObservationsService({ clock, observer: () => ({ latitude: 0, longitude: 0 }) });
	const chosen = createChosenCometService({ database, value, clock });
	/** @type {Array<string | null>} */
	const heard = [];
	chosen.state.subscribe(comet => heard.push(comet && comet.full));
	return {
		database, chosen, heard, value, offers,
		set: (/** @type {ReadonlyArray<Comet>} */ comets, /** @type {DatabaseChange} */ change) => database.set({ comets, change, loaded: true })
	};
}

test('none until the database has loaded, and then its brightest', () => {
	const { chosen, heard, set } = setup([], false);
	assert.equal(chosen.state.get(), null);
	set(sample, 'load');
	assert.equal(chosen.state.get(), named(BRIGHTEST));
	assert.deepEqual(heard, [BRIGHTEST]);
});

test('a first import into an empty database chooses its brightest, and so does one after the database was cleared', () => {
	const { chosen, set } = setup();
	set(sample, 'import');
	assert.equal(chosen.state.get()?.full, BRIGHTEST);
	chosen.choose(named('1P/Halley'));
	set([], 'clear');
	assert.equal(chosen.state.get(), null);
	set(sample, 'import');
	assert.equal(chosen.state.get()?.full, BRIGHTEST);
});

test('the one chosen is the database\'s own record, also for a record an import has replaced', () => {
	const { chosen, heard } = setup(sample);
	chosen.choose(named('1P/Halley'));
	assert.equal(chosen.state.get(), named('1P/Halley'));
	const other = named('2P/Encke', load());
	assert.notEqual(other, named('2P/Encke'));
	chosen.choose(other);
	assert.equal(chosen.state.get(), named('2P/Encke'));
	// the same again is no change
	chosen.choose(named('2P/Encke'));
	assert.deepEqual(heard, ['1P/Halley', '2P/Encke']);
});

test('a comet the database lacks leaves the choice as it is', () => {
	const { chosen, set } = setup(sample);
	chosen.choose(named('1P/Halley'));
	set(sample.filter(comet => comet.full !== '2P/Encke'), 'delete');
	chosen.choose(named('2P/Encke'));
	assert.equal(chosen.state.get(), named('1P/Halley'));
});

test('an import keeps the comet: the equal record, or the one with its name where its elements changed', () => {
	const { chosen, set } = setup(sample);
	chosen.choose(named('2P/Encke'));
	const again = load();
	set(again, 'import');
	assert.equal(chosen.state.get(), named('2P/Encke', again));

	// 2P with another perihelion distance, and 21P new
	const merged = previewImport(again, readVectorText('import/merge-new.txt')).merge?.comets ?? [];
	set(merged, 'import');
	assert.equal(chosen.state.get(), named('2P/Encke', merged));
	assert.equal(chosen.state.get()?.q, 0.3387);
});

test('an import that lacks it chooses the brightest, and one that adds comets changes nothing', () => {
	const { chosen, heard, set } = setup(sample.filter(comet => comet.full !== BRIGHTEST));
	chosen.choose(named('1P/Halley'));
	set(sample, 'import');
	assert.equal(chosen.state.get(), named('1P/Halley'), 'a brighter one that comes in');
	set(sample.filter(comet => comet.full !== '1P/Halley'), 'import');
	assert.equal(chosen.state.get(), named(BRIGHTEST));
	assert.deepEqual(heard, ['1P/Halley', BRIGHTEST]);
});

test('a deletion of another comet leaves it, and one of the last comet leaves none', () => {
	const two = [named('1P/Halley'), named('2P/Encke')];
	const { chosen, heard, set } = setup(two);
	chosen.choose(two[0]);
	set([two[0]], 'delete');
	assert.equal(chosen.state.get(), two[0]);
	set([], 'delete');
	assert.equal(chosen.state.get(), null);
	assert.deepEqual(heard, ['1P/Halley', null]);
});

test('filters that hide it and a sort leave it, whatever they make of the app-wide selection', () => {
	const { database, chosen, heard, value, offers } = setup(sample);
	const selection = createSelectionService({ database, value, offers, settings: createStore(DEFAULT_SETTINGS) });
	chosen.choose(named('1P/Halley'));
	selection.filter([createFilter('full', { checked: true, text: 'encke' })]);
	assert.deepEqual(selection.state.get().comets, [named('2P/Encke')]);
	assert.equal(chosen.state.get(), named('1P/Halley'));
	selection.filter([createFilter('full', { checked: true, text: 'no such comet' })]);
	selection.sort({ property: 'q', ascending: false });
	selection.reset();
	assert.equal(chosen.state.get(), named('1P/Halley'));
	assert.deepEqual(heard, ['1P/Halley']);
});
