import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isRecord, parseRecord } from '../../../app/js/lib/json.js';

test('a record is an object, not null or an array', () => {
	assert.ok(isRecord({}) && isRecord({ a: 1 }));
	for (const value of [null, undefined, [], [{}], 'text', 42, true]) assert.equal(isRecord(value), false, String(value));
});

test('the object a text holds, or null', () => {
	assert.deepEqual(parseRecord('{"a":{"b":1}}'), { a: { b: 1 } });
	for (const text of [undefined, '', 'not json', '{"a":', 'null', '42', '[]', '"text"']) assert.equal(parseRecord(text), null, String(text));
});
