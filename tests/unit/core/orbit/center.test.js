import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE } from '../../../helpers/ephemeris.js';
import { bodiesAt } from '../../../../app/js/core/orbit/bodies.js';
import { centerOn, centerOnComet, centerPosition, rebindCenter, SUN_CENTER } from '../../../../app/js/core/orbit/center.js';

const [A, B, C] = SAMPLE;
const LOADED = [A, B, C];

test('the Sun at first; a planet or the Sun chosen drops the comet', () => {
	assert.deepEqual(SUN_CENTER, { object: 'Sun', comet: null });
	assert.deepEqual(centerOn(SUN_CENTER, 'Mars', A), { object: 'Mars', comet: null });
	assert.deepEqual(centerOn(centerOnComet(A), 'Sun', A), SUN_CENTER);
});

test('the comet centre locks onto the comet selected when it is chosen', () => {
	const onA = centerOn(SUN_CENTER, 'Comet', A);
	assert.deepEqual(onA, { object: 'Comet', comet: A });
	// another comet selected, the comet centre chosen again, or no comet selected: still A
	assert.equal(rebindCenter(onA, LOADED, B), onA);
	assert.equal(centerOn(onA, 'Comet', B), onA);
	assert.equal(rebindCenter(onA, LOADED, null), onA);
	// by way of another centre: the comet selected now
	assert.deepEqual(centerOn(centerOn(onA, 'Earth', B), 'Comet', B), { object: 'Comet', comet: B });
	assert.deepEqual(centerOnComet(B), { object: 'Comet', comet: B });
});

test('without a comet to stay on, the comet centre takes the selected one', () => {
	const onA = centerOnComet(A);
	// A is no longer loaded: a new list, or single mode with another comet
	assert.deepEqual(rebindCenter(onA, [B, C], C), { object: 'Comet', comet: C });
	assert.deepEqual(rebindCenter(onA, [], null), { object: 'Comet', comet: null });
	// none was selected when it was chosen: the first one selected afterwards
	const onNone = centerOn(SUN_CENTER, 'Comet', null);
	assert.deepEqual(onNone, { object: 'Comet', comet: null });
	assert.equal(rebindCenter(onNone, LOADED, null), onNone);
	assert.deepEqual(rebindCenter(onNone, LOADED, B), { object: 'Comet', comet: B });
	// the Sun and the planets stay
	assert.equal(rebindCenter(SUN_CENTER, [B], B), SUN_CENTER);
});

test('the lock holds onto a comet that an import replaced, as the list\'s own record', () => {
	const onA = centerOnComet(A);
	// every record of an imported file is a new one, also where nothing changed
	const equal = Object.freeze({ ...A });
	const changed = Object.freeze({ ...A, q: A.q + 0.01 });
	for (const again of [equal, changed]) {
		const loaded = [B, again, C];
		const center = rebindCenter(onA, loaded, B);
		assert.equal(center.object, 'Comet');
		assert.equal(center.comet, again);
		const bodies = bodiesAt(loaded, 2461332);
		assert.equal(centerPosition(center, bodies), bodies.comets[1].position);
		assert.equal(rebindCenter(center, loaded, C), center);
	}
	// the record itself before an equal one, the equal one before one with only the name
	assert.equal(rebindCenter(onA, [equal, A], B), onA);
	assert.equal(rebindCenter(onA, [changed, equal], B).comet, equal);
});

test('the camera follows the centred body from date to date', () => {
	for (const jd of [2461332, 2450539.5]) {
		const bodies = bodiesAt(LOADED, jd);
		assert.deepEqual(centerPosition(SUN_CENTER, bodies), { x: 0, y: 0, z: 0 });
		assert.equal(centerPosition(centerOn(SUN_CENTER, 'Jupiter', null), bodies), bodies.planets.Jupiter);
		assert.equal(centerPosition(centerOnComet(B), bodies), bodies.comets[1].position);
	}
});

test('a comet centre without a comet is at the Sun\'s place', () => {
	assert.deepEqual(centerPosition(centerOn(SUN_CENTER, 'Comet', null), bodiesAt(LOADED, 2461332)), { x: 0, y: 0, z: 0 });
});
