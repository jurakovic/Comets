import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecordingStore } from '../../helpers/fakes.js';
import { createUiStateService, readUiState, UI_STATE_KEY } from '../../../app/js/services/ui-state.js';

const UPDATE = { left: 0.25, top: 0.1 };
const EDITOR = { left: 0, top: 1 };

test('nothing stored, or anything but JSON of its shape, remembers nothing', () => {
	for (const text of [undefined, '', 'not json', 'null', '[]', '{}', '{"dialogs":null}', '{"dialogs":[1]}', '{"dialogs":"update"}']) {
		assert.deepEqual(readUiState(text), { dialogs: {} }, String(text));
	}
});

test('a stored place that isn\'t two fractions is dropped, and the rest are kept', () => {
	const stored = {
		dialogs: {
			update: { ...UPDATE, width: 640 }, 'date-editor': EDITOR, a: null, b: { left: 0.5 }, c: { left: '0.5', top: 0.5 },
			d: { left: -0.1, top: 0.5 }, e: { left: 0.5, top: 1.1 }, f: { left: null, top: 0.5 }
		}
	};
	const state = readUiState(JSON.stringify(stored));
	assert.deepEqual(state, { dialogs: { update: UPDATE, 'date-editor': EDITOR } });
	assert.ok(Object.isFrozen(state) && Object.isFrozen(state.dialogs) && Object.isFrozen(state.dialogs.update));
});

test('a dialog\'s place is remembered at once, saved, and found again by the next load', async () => {
	const store = createRecordingStore();
	const uiState = createUiStateService({ store });
	await uiState.load();
	assert.equal(uiState.dialogPlace('update'), null);
	const saved = Promise.all([uiState.setDialogPlace('update', { left: 0.5, top: 0.5 }), uiState.setDialogPlace('update', UPDATE), uiState.setDialogPlace('date-editor', EDITOR)]);
	assert.deepEqual(uiState.dialogPlace('update'), UPDATE);
	await saved;
	assert.deepEqual(store.writes, Array(3).fill(`put ${UI_STATE_KEY}`));
	assert.equal(store.values.get('comets.ui'), '{"dialogs":{"update":{"left":0.25,"top":0.1},"date-editor":{"left":0,"top":1}}}');

	const next = createUiStateService({ store });
	assert.equal(next.dialogPlace('update'), null);
	await next.load();
	assert.deepEqual(next.dialogPlace('update'), UPDATE);
	assert.deepEqual(next.dialogPlace('date-editor'), EDITOR);
	assert.equal(next.dialogPlace('import-results'), null);
});

test('a place forgotten leaves the others', async () => {
	const store = createRecordingStore({ [UI_STATE_KEY]: JSON.stringify({ dialogs: { update: UPDATE, 'date-editor': EDITOR } }) });
	const uiState = createUiStateService({ store });
	await uiState.load();
	await uiState.setDialogPlace('update', null);
	assert.equal(uiState.dialogPlace('update'), null);
	assert.equal(store.values.get(UI_STATE_KEY), '{"dialogs":{"date-editor":{"left":0,"top":1}}}');
});
