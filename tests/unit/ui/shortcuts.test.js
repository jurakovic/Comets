import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindingLabel, createCommandRegistry, isTextField, keyOf, keyRuns, listenForShortcuts, matchesBinding } from '../../../app/js/ui/shell/shortcuts.js';

/**
 * a keydown as key handling reads it
 * @param {string} key
 * @param {{ code?: string, ctrl?: boolean, meta?: boolean, shift?: boolean, alt?: boolean, target?: unknown }} [options]
 */
const press = (key, { code = '', ctrl = false, meta = false, shift = false, alt = false, target = null } = {}) =>
	({ key, code, ctrlKey: ctrl, metaKey: meta, shiftKey: shift, altKey: alt, target });

const SAVE = { key: 's', mod: true };

test('a binding matches its key with exactly its modifiers; Ctrl and ⌘ are the same', () => {
	assert.equal(matchesBinding(SAVE, press('s', { ctrl: true })), true);
	assert.equal(matchesBinding(SAVE, press('s', { meta: true })), true);
	assert.equal(matchesBinding(SAVE, press('S', { ctrl: true })), true, 'caps lock');
	assert.equal(matchesBinding(SAVE, press('s')), false);
	assert.equal(matchesBinding(SAVE, press('s', { ctrl: true, shift: true })), false);
	assert.equal(matchesBinding(SAVE, press('s', { ctrl: true, alt: true })), false);
	assert.equal(matchesBinding({ key: 'Escape' }, press('Escape')), true);
	assert.equal(matchesBinding({ key: 'Escape' }, press('Escape', { ctrl: true })), false);
	assert.equal(matchesBinding({ key: 'S', shift: true }, press('S', { shift: true })), false, 'letters are given in lower case');
});

test('a key is the same on every layout: digits by their place, letters and signs by what they type', () => {
	const cases = [
		// [what is typed, the place, the key]: US, then others
		['1', 'Digit1', '1'], ['!', 'Digit1', '1'], ['&', 'Digit1', '1'], ['-', 'Digit6', '6'], ['/', 'Digit7', '7'], ['7', 'Numpad7', '7'], ['Home', 'Numpad7', 'Home'],
		['q', 'KeyQ', 'q'], ['Q', 'KeyQ', 'q'], ['q', 'KeyA', 'q'], ['m', 'Semicolon', 'm'],
		['с', 'KeyC', 'c'], ['Щ', 'KeyO', 'o'], ['ž', 'Backslash', 'ž'],
		['-', 'Minus', '-'], ['-', 'Slash', '-'], ['-', 'NumpadSubtract', '-'], ['+', 'Equal', '+'], [',', 'KeyM', ','],
		[' ', 'Space', ' '], ['ArrowUp', 'ArrowUp', 'ArrowUp'], ['Enter', 'NumpadEnter', 'Enter']
	];
	for (const [key, code, expected] of cases) assert.equal(keyOf({ key, code }), expected, `${key} at ${code}`);
});

test('a sign matches with Shift or without it, as the layout has it; a digit and a letter only with exactly theirs', () => {
	for (const shift of [true, false]) {
		assert.equal(matchesBinding({ key: '+' }, press('+', { code: 'Equal', shift })), true);
		assert.equal(matchesBinding({ key: '+' }, press('+', { code: 'Equal', shift, ctrl: true })), false);
		assert.equal(matchesBinding({ key: '1', shift: true }, press('!', { code: 'Digit1', shift })), shift);
		assert.equal(matchesBinding({ key: '1' }, press('1', { code: 'Digit1', shift })), !shift);
		assert.equal(matchesBinding({ key: ' ' }, press(' ', { code: 'Space', shift })), !shift);
	}
});

test('bindings as the Help shows them', () => {
	assert.equal(bindingLabel(SAVE), 'Ctrl/⌘+S');
	assert.equal(bindingLabel({ key: 'Escape' }), 'Esc');
	assert.equal(bindingLabel({ key: 'ArrowUp' }), '↑');
	assert.equal(bindingLabel({ key: 'f', shift: true, alt: true }), 'Alt+Shift+F');
	assert.equal(bindingLabel({ key: 'F1' }), 'F1');
});

test('a command\'s keys as the Help shows them: digits in a row as the first and the last, a chord with its first key', () => {
	const one = (/** @type {string} */ first) => ({ after: null, first, last: null });
	assert.deepEqual(keyRuns([{ key: 's' }, { key: '0' }]), [one('S'), one('0')]);
	const digits = ['1', '2', '3'];
	assert.deepEqual(keyRuns(digits.map(key => ({ key }))), [{ after: null, first: '1', last: '3' }]);
	assert.deepEqual(keyRuns(digits.map(key => ({ key, shift: true }))), [{ after: null, first: 'Shift+1', last: 'Shift+3' }]);
	assert.deepEqual(keyRuns(digits.map(key => ({ key, after: 'o' }))), [{ after: 'O', first: '1', last: '3' }]);
	// not in a row, or not alike
	assert.deepEqual(keyRuns([{ key: '1' }, { key: '3' }, { key: '4', shift: true }, { key: '5', after: 'o' }]),
		[one('1'), one('3'), one('Shift+4'), { after: 'O', first: '5', last: null }]);
	assert.deepEqual(keyRuns([]), []);
});

test('text fields: inputs that take typing, text areas and editable elements', () => {
	for (const type of ['text', 'search', 'number', 'url', 'TEXT']) assert.equal(isTextField({ tagName: 'INPUT', type }), true, type);
	for (const type of ['checkbox', 'radio', 'button', 'range', 'file']) assert.equal(isTextField({ tagName: 'INPUT', type }), false, type);
	assert.equal(isTextField({ tagName: 'TEXTAREA' }), true);
	assert.equal(isTextField({ tagName: 'DIV', isContentEditable: true }), true);
	for (const tagName of ['BUTTON', 'SELECT']) assert.equal(isTextField({ tagName }), false, tagName);
	assert.equal(isTextField(null), false);
	assert.equal(isTextField(undefined), false);
});

test('the registry finds the enabled command a key press runs, skipping view commands while typing', () => {
	const registry = createCommandRegistry();
	let canSave = true;
	const ran = [];
	registry.register({ id: 'save', label: 'Save', keys: [SAVE], inTextFields: true, enabled: () => canSave, run: () => ran.push('save') });
	const removeNext = registry.register({ id: 'next', label: 'Next', keys: [{ key: 'n' }], enabled: () => true, run: () => ran.push('next') });
	const field = { tagName: 'INPUT', type: 'text' };
	assert.equal(registry.commandFor(press('s', { ctrl: true }))?.id, 'save');
	assert.equal(registry.commandFor(press('s', { ctrl: true, target: field }))?.id, 'save');
	assert.equal(registry.commandFor(press('n'))?.id, 'next');
	assert.equal(registry.commandFor(press('n', { target: field })), null);
	canSave = false;
	assert.equal(registry.commandFor(press('s', { ctrl: true })), null);
	removeNext();
	assert.equal(registry.commandFor(press('n')), null);
	assert.deepEqual(registry.list().map(c => c.id), ['save']);
	assert.deepEqual(ran, []);
});

test('a digit\'s key runs the command of the digit, and where there is none that of the sign it types', () => {
	const registry = createCommandRegistry();
	registry.register({ id: 'find', label: 'Find', keys: [{ key: '/' }], enabled: () => true, run: () => {} });
	const slash = press('/', { code: 'Digit7', shift: true });
	assert.equal(registry.commandFor(slash)?.id, 'find');
	assert.equal(registry.commandFor(press('/', { code: 'Slash' }))?.id, 'find');
	assert.equal(registry.commandFor(press('7', { code: 'Digit7' })), null);
	assert.equal(registry.commandFor(press('/', { code: 'Digit7', shift: true, ctrl: true })), null);
	assert.equal(registry.commandFor(press('/', { code: 'Digit7', shift: true, target: { tagName: 'INPUT', type: 'text' } })), null);
	registry.register({ id: 'label', label: 'Label', keys: [{ key: '7', shift: true }], enabled: () => true, run: () => {} });
	assert.equal(registry.commandFor(slash)?.id, 'label');
	assert.equal(registry.commandFor(press('/', { code: 'Slash' }))?.id, 'find');
});

test('an id is registered once, and a registered command is frozen', () => {
	const registry = createCommandRegistry();
	registry.register({ id: 'save', label: 'Save', keys: [SAVE], enabled: () => true, run: () => {} });
	assert.throws(() => registry.register({ id: 'save', label: 'Again', keys: [], enabled: () => true, run: () => {} }), /already registered/);
	const [command] = registry.list();
	assert.ok(Object.isFrozen(command) && Object.isFrozen(command.keys) && Object.isFrozen(command.keys[0]));
});

/**
 * what a registry's commands take of the keydowns given to it, and which of them ran
 * @param {{ enabled?: () => boolean }} [options] of the commands
 */
function listen({ enabled = () => true } = {}) {
	const registry = createCommandRegistry();
	/** @type {string[]} */
	const ran = [];
	for (const [id, keys] of /** @type {const} */ ([
		['center', [{ key: '1' }, { key: '2' }]],
		['orbit', [{ key: '1', after: 'o' }, { key: '2', after: 'o' }]],
		['toggle', [{ key: 'g' }]]
	])) registry.register({ id, label: id, keys, enabled, run: ({ key }) => ran.push(`${id} ${key}`) });
	const target = new EventTarget();
	const stop = listenForShortcuts(registry, target);
	/**
	 * whether a keydown was taken from the browser
	 * @param {string} key
	 * @param {number} timeStamp
	 * @param {Partial<KeyboardEvent> & { prevented?: boolean }} [options]
	 */
	function takes(key, timeStamp, { prevented = false, target: focused = null, ...options } = {}) {
		const event = new Event('keydown', { cancelable: true });
		if (prevented) event.preventDefault();
		const own = { ...press(key, { code: /\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}` }), repeat: false, isComposing: false, timeStamp, target: focused, ...options };
		for (const [name, value] of Object.entries(own)) Object.defineProperty(event, name, { value });
		return !target.dispatchEvent(event);
	}
	return { ran, takes, stop };
}

test('a keydown runs its command and is kept from the browser, unless something else has taken it', () => {
	const { ran, takes, stop } = listen();
	assert.equal(takes('g', 0), true);
	assert.equal(takes('x', 0), false);
	assert.equal(takes('g', 0, { isComposing: true }), false);
	assert.equal(takes('g', 0, { prevented: true }), true);
	assert.deepEqual(ran, ['toggle g']);
	stop();
	assert.equal(takes('g', 0), false);
	assert.deepEqual(ran, ['toggle g']);
});

test('a key held down runs its command once, and stays the app\'s', () => {
	const { ran, takes } = listen();
	assert.equal(takes('g', 0), true);
	for (const at of [500, 530, 560]) assert.equal(takes('g', at, { repeat: true }), true);
	assert.deepEqual(ran, ['toggle g']);
});

test('a chord: its second key within a second of the first runs its command, not the key\'s own', () => {
	const { ran, takes } = listen();
	assert.equal(takes('o', 0), true);
	assert.deepEqual(ran, []);
	takes('1', 1000);
	// once: the next key is on its own
	takes('2', 1100);
	assert.deepEqual(ran.splice(0), ['orbit 1', 'center 2']);
	takes('o', 2000);
	takes('1', 3001);
	assert.deepEqual(ran.splice(0), ['center 1'], 'too late');
	takes('o', 4000);
	takes('g', 4100);
	takes('1', 4200);
	assert.deepEqual(ran.splice(0), ['toggle g', 'center 1'], 'another key ends it');
	takes('o', 5000);
	for (const at of [5500, 6000, 6500]) takes('o', at, { repeat: true });
	takes('2', 7000);
	assert.deepEqual(ran.splice(0), ['orbit 2'], 'the first key held');
	assert.equal(takes('o', 8000, { shiftKey: true }), false);
	takes('1', 8100);
	assert.deepEqual(ran.splice(0), ['center 1'], 'the first key with a modifier');
});

test('no chord begins while its commands are disabled, or in a text field', () => {
	const disabled = listen({ enabled: () => false });
	assert.equal(disabled.takes('o', 0), false);
	const { ran, takes } = listen();
	const target = /** @type {any} */ ({ tagName: 'INPUT', type: 'text' });
	assert.equal(takes('o', 0, { target }), false);
	assert.equal(takes('o', 0), true);
	assert.equal(takes('1', 100, { target }), false);
	assert.deepEqual(ran, []);
});
