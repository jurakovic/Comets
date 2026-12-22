import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elementsFileName, elementsTitle } from '../../../../app/js/core/formats/export.js';
import { EXPORT_FORMATS } from '../../../../app/js/core/formats/registry.js';

const LOCAL = Object.freeze({ year: 2026, month: 10, day: 18, hour: 14, minute: 5, second: 1 });

test('the Elements view\'s title names the format\'s program', () => {
	assert.equal(elementsTitle('MPC'), 'Orbital Elements (MPC)');
	assert.equal(elementsTitle('MegaStarV4'), 'Orbital Elements (MegaStar V4.x)');
	assert.equal(elementsTitle('Autostar'), 'Orbital Elements (Autostar)');
});

test('a saved element file\'s name: the format\'s key, the local time, the format\'s extension', () => {
	assert.equal(elementsFileName('MPC', LOCAL), 'MPC_2026-10-18_140501.txt');
	assert.equal(elementsFileName('HomePlanet', LOCAL), 'HomePlanet_2026-10-18_140501.csv');
	assert.equal(elementsFileName('SpaceEngine', LOCAL), 'SpaceEngine_2026-10-18_140501.sc');
	assert.equal(elementsFileName('Celestia', LOCAL), 'Celestia_2026-10-18_140501.ssc');
	const others = EXPORT_FORMATS.map(f => f.key).filter(key => !['HomePlanet', 'SpaceEngine', 'Celestia'].includes(key));
	assert.deepEqual(others.map(key => elementsFileName(key, LOCAL)), others.map(key => `${key}_2026-10-18_140501.txt`));
});
