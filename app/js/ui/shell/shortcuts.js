// The commands keys run, the app's and a view's own: each one an id, a label, its keys and an enabled
// test, registered once, so that key handling, the text-field guard and the Help's list are written
// against a registry. INTERNALS.md, The shell.

/**
 * a key that runs a command; `mod` is Ctrl, or ⌘ on a Mac
 * @typedef {object} KeyBinding
 * @property {string} key as keyOf gives it: `s`, `1`, `+`, `Escape`
 * @property {boolean} [mod]
 * @property {boolean} [shift] not for a sign, which takes Shift or not as the keyboard's layout has it
 * @property {boolean} [alt]
 * @property {string} [after] in a chord, the key pressed on its own before this one
 */

/**
 * @typedef {object} Command
 * @property {string} id
 * @property {string} label what it does, as the Help lists it
 * @property {ReadonlyArray<KeyBinding>} keys
 * @property {boolean} [inTextFields] runs while a text field has focus too, as the app-wide ones do
 * @property {() => boolean} enabled
 * @property {(press: Readonly<KeyPress>) => void} run given the press that runs it, once however long
 *   the key is held
 */

/**
 * what key handling reads of a keydown
 * @typedef {object} KeyPress
 * @property {string} key what the key types, or its name
 * @property {string} code its place on the keyboard
 * @property {boolean} ctrlKey
 * @property {boolean} metaKey
 * @property {boolean} shiftKey
 * @property {boolean} altKey
 * @property {unknown} target
 */

/**
 * the key a press is of, on any keyboard layout: a digit of the row over the letters by its place, since
 * with Shift, or on some layouts without it, it types a sign; a letter, in lower case, and a sign by
 * what is typed, since their places differ, but a letter other than a to z, as of the Greek alphabet, by
 * its place; any other key by what it types or its name, as the number pad's 7, which is Home with Num
 * Lock off
 * @param {Readonly<Pick<KeyPress, 'key' | 'code'>>} press
 * @returns {string}
 */
export function keyOf({ key, code }) {
	const digit = /^Digit(\d)$/.exec(code);
	if (digit) return digit[1];
	if (key.length > 1) return key;
	const typed = key.toLowerCase();
	const letter = /^Key([A-Z])$/.exec(code);
	return letter && /[^\P{L}a-z]/u.test(typed) ? letter[1].toLowerCase() : typed;
}

/** a key named by the sign it types */
const SIGN = /^[^\p{L}\p{Nd}\s]$/u;

/**
 * whether a key press is a binding: the key, and exactly its modifiers; the key pressed before it, in
 * a chord, is not looked at
 * @param {Readonly<KeyBinding>} binding
 * @param {Readonly<KeyPress>} press
 * @returns {boolean}
 */
export function matchesBinding(binding, press) {
	return keyOf(press) === binding.key
		&& (press.ctrlKey || press.metaKey) === Boolean(binding.mod)
		&& (SIGN.test(binding.key) || press.shiftKey === Boolean(binding.shift))
		&& press.altKey === Boolean(binding.alt);
}

/**
 * a press by what it types alone, whatever its place: a digit's key that runs nothing as the digit is of
 * the sign it types, as on the many keyboards that have the / over the 7
 * @param {Readonly<KeyPress>} press
 * @returns {KeyPress}
 */
const asTyped = ({ key, ctrlKey, metaKey, shiftKey, altKey, target }) => ({ key, code: '', ctrlKey, metaKey, shiftKey, altKey, target });

/** key names as the Help shows them */
const KEY_NAMES = Object.freeze(/** @type {Record<string, string>} */ ({ Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Space' }));

/**
 * a binding as the Help shows it, without the key before it in a chord: `Ctrl/⌘+S`, `Esc`
 * @param {Readonly<KeyBinding>} binding
 * @returns {string}
 */
export function bindingLabel(binding) {
	const key = KEY_NAMES[binding.key] ?? (binding.key.length === 1 ? binding.key.toUpperCase() : binding.key);
	return [binding.mod ? 'Ctrl/⌘' : '', binding.alt ? 'Alt' : '', binding.shift ? 'Shift' : '', key].filter(Boolean).join('+');
}

/**
 * a key of a command as the Help shows it, or some digits in a row: `O` then `1` to `8`
 * @typedef {object} KeyRun
 * @property {string | null} after the key before it in a chord
 * @property {string} first
 * @property {string | null} last of the digits; null for one key
 */

/**
 * a command's keys as the Help shows them
 * @param {ReadonlyArray<KeyBinding>} keys
 * @returns {ReadonlyArray<KeyRun>}
 */
export function keyRuns(keys) {
	/** @type {Array<{ first: KeyBinding, last: KeyBinding }>} */
	const runs = [];
	for (const binding of keys) {
		const run = runs.at(-1);
		if (run && followsDigit(run.last, binding)) run.last = binding;
		else runs.push({ first: binding, last: binding });
	}
	return Object.freeze(runs.map(({ first, last }) => Object.freeze({
		after: first.after === undefined ? null : bindingLabel({ key: first.after }),
		first: bindingLabel(first),
		last: last === first ? null : bindingLabel(last)
	})));
}

/**
 * whether a binding is the digit after another one's, the rest of it the same
 * @param {KeyBinding} binding
 * @param {KeyBinding} next
 */
function followsDigit(binding, next) {
	return /^\d$/.test(next.key) && binding.key === String(Number(next.key) - 1)
		&& bindingLabel({ ...binding, key: next.key }) === bindingLabel(next) && binding.after === next.after;
}

/** the input types that take typing; the rest (checkbox, button, range…) do not */
const TEXT_INPUTS = new Set(['text', 'search', 'url', 'email', 'tel', 'password', 'number', 'date', 'datetime-local', 'time', 'month', 'week']);

/**
 * whether keys typed at a target belong to it: a text input, a text area or an editable element, but not
 * a `<select>`, which has the focus still when the pointer has gone on to what the keys are for
 * @param {unknown} target
 * @returns {boolean}
 */
export function isTextField(target) {
	if (typeof target !== 'object' || target === null) return false;
	const { tagName, type, isContentEditable } = /** @type {{ tagName?: unknown, type?: unknown, isContentEditable?: unknown }} */ (target);
	if (isContentEditable === true) return true;
	if (tagName === 'TEXTAREA') return true;
	return tagName === 'INPUT' && TEXT_INPUTS.has(String(type).toLowerCase());
}

/**
 * @typedef {object} CommandRegistry
 * @property {(command: Command) => () => void} register adds a command; returns its removal
 * @property {() => ReadonlyArray<Command>} list in registration order
 * @property {(press: Readonly<KeyPress>, after?: string) => Command | null} commandFor the enabled
 *   command a key press runs, on its own or in the chord `after` begins; for a key of the digits' row
 *   without one, the command of the sign it types
 * @property {(press: Readonly<KeyPress>) => boolean} beginsChord whether a key press is the first key of
 *   an enabled command's chord
 */

/**
 * @returns {CommandRegistry}
 */
export function createCommandRegistry() {
	/** @type {Map<string, Command>} */
	const commands = new Map();

	/**
	 * the first enabled command with a binding that passes a test, but for those that leave the keys of a
	 * text field to it
	 * @param {unknown} target
	 * @param {(binding: KeyBinding) => boolean} matches
	 */
	function find(target, matches) {
		const typing = isTextField(target);
		for (const command of commands.values()) {
			if (typing && !command.inTextFields) continue;
			if (command.keys.some(matches) && command.enabled()) return command;
		}
		return null;
	}

	return Object.freeze({
		register(/** @type {Command} */ command) {
			if (commands.has(command.id)) throw new Error(`the command ${command.id} is already registered`);
			commands.set(command.id, Object.freeze({ ...command, keys: Object.freeze(command.keys.map(k => Object.freeze({ ...k }))) }));
			return () => { commands.delete(command.id); };
		},
		list: () => Object.freeze([...commands.values()]),
		commandFor(/** @type {Readonly<KeyPress>} */ press, /** @type {string | undefined} */ after) {
			/** @param {Readonly<KeyPress>} press */
			const commandOf = press => find(press.target, binding => binding.after === after && matchesBinding(binding, press));
			return commandOf(press) ?? commandOf(asTyped(press));
		},
		beginsChord(/** @type {Readonly<KeyPress>} */ press) {
			return find(press.target, ({ after }) => after !== undefined && matchesBinding({ key: after }, press)) !== null;
		}
	});
}

/** the longest time between the two keys of a chord, ms */
const CHORD_TIME = 1000;

/**
 * runs the command a keydown is for, instead of what the browser would do with it
 * @param {CommandRegistry} registry
 * @param {EventTarget} [target]
 * @returns {() => void} stops listening
 */
export function listenForShortcuts(registry, target = document) {
	/** the first key of a chord, until the next one @type {{ key: string, at: number } | null} */
	let first = null;

	/** @param {Event} event */
	function onKeydown(event) {
		const press = /** @type {KeyboardEvent} */ (event);
		if (press.defaultPrevented || press.isComposing) return;
		const after = first && press.timeStamp - first.at <= CHORD_TIME ? first.key : undefined;
		first = null;
		const command = (after && registry.commandFor(press, after)) || registry.commandFor(press);
		if (!command) {
			if (!registry.beginsChord(press)) return;
			first = { key: keyOf(press), at: press.timeStamp };
		}
		press.preventDefault();
		if (!press.repeat) command?.run(press);
	}

	target.addEventListener('keydown', onKeydown);
	return () => target.removeEventListener('keydown', onKeydown);
}
