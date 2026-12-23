import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modifierHeld } from '../../../app/js/ui/dom.js';

const NONE = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

test('a modifier is held with Alt, Ctrl, Meta or Shift, alone or together, and not with none', () => {
	assert.equal(modifierHeld(NONE), false);
	for (const modifier of Object.keys(NONE)) assert.equal(modifierHeld({ ...NONE, [modifier]: true }), true, modifier);
	assert.equal(modifierHeld({ ...NONE, ctrlKey: true, shiftKey: true }), true);
});
