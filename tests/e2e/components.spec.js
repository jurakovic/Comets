// The shared components in a real browser, each mounted alone on the page: the number field, the
// sort menu, the date picker with its editor and presets, and the result tabs.
import { expect, MODIFIERS, takesKey, test } from './fixtures.js';

/**
 * mounts a number field over the Help view and records what it reports
 * @param {import('@playwright/test').Page} page
 * @param {object} options the field's options, without onInput
 */
async function mountNumberField(page, options) {
	await page.goto('./#/help');
	await page.locator('[data-view="help"]').waitFor();
	await page.evaluate(async options => {
		const { createNumberField } = await import(new URL('js/ui/components/number-field.js', location.href).href);
		/** @type {any} */
		const probe = window;
		probe.inputs = [];
		probe.field = createNumberField({ ...options, label: 'Probe', onInput: (/** @type {string} */ text) => probe.inputs.push(text) });
		document.body.prepend(probe.field.element);
	}, options);
	return page.getByRole('textbox', { name: 'Probe' });
}

/** @param {import('@playwright/test').Page} page */
const inputs = page => page.evaluate(() => /** @type {any} */ (window).inputs);

test.describe('the number field', () => {
	test('refuses what would make the text invalid or out of range', async ({ page }) => {
		const field = await mountNumberField(page, { range: { min: -20, max: 40, decimals: 2 } });
		await field.pressSequentially('a-1x2.3,45');
		await expect(field).toHaveValue('-12.34');
		await field.fill('');
		await field.pressSequentially('41');
		await expect(field).toHaveValue('4');
		await field.press('End');
		await field.press('Backspace');
		await expect(field).toHaveValue('');
		expect(await inputs(page)).toEqual(['-', '-1', '-12', '-12.', '-12.3', '-12.34', '', '4', '']);
	});

	test('a typed or pasted , is a .', async ({ page }) => {
		const field = await mountNumberField(page, { range: { min: 0, max: 90, decimals: 6 } });
		await field.pressSequentially('45,5');
		await expect(field).toHaveValue('45.5');
		await field.fill('');
		await page.evaluate(() => navigator.clipboard?.writeText?.('12,25').catch(() => {}));
		// a paste as the browser sends it, without the clipboard
		await field.evaluate(input => {
			const event = new InputEvent('beforeinput', { inputType: 'insertFromPaste', data: '12,25', bubbles: true, cancelable: true });
			if (input.dispatchEvent(event)) throw new Error('the paste was not taken over');
		});
		await expect(field).toHaveValue('12.25');
		expect((await inputs(page)).at(-1)).toBe('12.25');
	});

	test('a change beforeinput did not foresee is undone', async ({ page }) => {
		const field = await mountNumberField(page, { range: { min: 0, max: 99, decimals: 0 }, text: '12' });
		await field.evaluate(input => {
			/** @type {HTMLInputElement} */ (input).value = '1x2';
			input.dispatchEvent(new Event('input', { bubbles: true }));
		});
		await expect(field).toHaveValue('12');
		expect(await inputs(page)).toEqual([]);
	});

	test('↑ and ↓ step an integer within the range', async ({ page }) => {
		const field = await mountNumberField(page, { range: { min: 1, max: 99, decimals: 0 }, text: '98' });
		await field.press('ArrowUp');
		await expect(field).toHaveValue('99');
		await field.press('ArrowUp');
		await expect(field).toHaveValue('99');
		await field.press('ArrowDown');
		await expect(field).toHaveValue('98');
		expect(await inputs(page)).toEqual(['99', '98']);
	});

	test('a field with decimals does not step', async ({ page }) => {
		const field = await mountNumberField(page, { range: { min: 0, max: 9.99, decimals: 2 }, text: '5' });
		await field.press('ArrowUp');
		await expect(field).toHaveValue('5');
	});

	test('a range typed into digit by digit is marked, not refused', async ({ page }) => {
		const field = await mountNumberField(page, { range: { min: 2341972.5, max: 2560755.5, decimals: 5 }, markOutOfRange: true });
		await field.pressSequentially('24x5');
		await expect(field).toHaveValue('245');
		await expect(field).toHaveAttribute('aria-invalid', 'true');
		expect(await page.evaluate(() => /** @type {any} */ (window).field.value())).toBeNull();
		await field.pressSequentially('1545.5');
		await expect(field).not.toHaveAttribute('aria-invalid');
		expect(await page.evaluate(() => /** @type {any} */ (window).field.value())).toBe(2451545.5);
	});
});

test.describe('the sort menu', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('./#/help');
		await page.locator('[data-view="help"]').waitFor();
		await page.evaluate(async () => {
			const { createSortMenu } = await import(new URL('js/ui/components/sort-menu.js', location.href).href);
			/** @type {any} */
			const probe = window;
			probe.sort = { property: 'sortkey', ascending: true };
			probe.sorts = [];
			const menu = createSortMenu({
				sort: () => probe.sort,
				offers: (/** @type {string} */ key) => key !== 'CurrentAlt' || probe.located === true,
				onSort: (/** @type {any} */ sort) => { probe.sort = sort; probe.sorts.push(`${sort.property} ${sort.ascending ? 'asc' : 'desc'}`); }
			});
			document.body.prepend(menu.element);
		});
	});

	/** @param {import('@playwright/test').Page} page */
	const sorts = page => page.evaluate(() => /** @type {any} */ (window).sorts);

	test('lists the properties and the directions, the current ones marked', async ({ page }) => {
		const button = page.getByRole('button', { name: 'Sort by' });
		await expect(button).toHaveAttribute('aria-expanded', 'false');
		await button.click();
		const menu = page.getByRole('menu', { name: 'Sort by' });
		await expect(menu).toBeVisible();
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		await expect(menu.getByRole('menuitemradio')).toHaveCount(18);
		await expect(menu.getByRole('menuitemradio', { checked: true })).toHaveText(['Designation', 'Ascending']);
		await expect(menu.getByRole('menuitemradio', { name: 'Designation' })).toBeFocused();
	});

	test('offers a property once it is offered, and the one sorted by all the same', async ({ page }) => {
		const button = page.getByRole('button', { name: 'Sort by' });
		const menu = page.getByRole('menu', { name: 'Sort by' });
		await button.click();
		await expect(menu.getByRole('menuitemradio', { name: 'Current magnitude' })).toBeVisible();
		await expect(menu.getByRole('menuitemradio', { name: 'Current altitude' })).toHaveCount(0);
		await page.keyboard.press('Escape');
		await page.evaluate(() => Object.assign(window, { located: true }));
		await button.click();
		await menu.getByRole('menuitemradio', { name: 'Current altitude' }).click();
		expect(await sorts(page)).toEqual(['CurrentAlt asc']);
		await page.evaluate(() => Object.assign(window, { located: false }));
		await button.click();
		await expect(menu.getByRole('menuitemradio', { checked: true })).toHaveText(['Current altitude', 'Ascending']);
	});

	test('another property keeps the direction; the one chosen does nothing; a direction sorts', async ({ page }) => {
		const button = page.getByRole('button', { name: 'Sort by' });
		const menu = page.getByRole('menu', { name: 'Sort by' });
		await button.click();
		await menu.getByRole('menuitemradio', { name: 'Descending' }).click();
		await expect(menu).toBeHidden();
		await expect(button).toBeFocused();
		await button.click();
		await menu.getByRole('menuitemradio', { name: 'Perihelion distance', exact: true }).click();
		await button.click();
		await expect(menu.getByRole('menuitemradio', { checked: true })).toHaveText(['Perihelion distance', 'Descending']);
		await menu.getByRole('menuitemradio', { name: 'Perihelion distance', exact: true }).click();
		await button.click();
		await menu.getByRole('menuitemradio', { name: 'Descending' }).click();
		expect(await sorts(page)).toEqual(['sortkey desc', 'q desc', 'q desc']);
	});

	test('works from the keyboard, and Esc closes it', async ({ page }) => {
		const button = page.getByRole('button', { name: 'Sort by' });
		const menu = page.getByRole('menu', { name: 'Sort by' });
		await button.focus();
		await page.keyboard.press('Enter');
		await expect(menu.getByRole('menuitemradio', { name: 'Designation' })).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(menu.getByRole('menuitemradio', { name: 'Discoverer' })).toBeFocused();
		await page.keyboard.press('ArrowUp');
		await page.keyboard.press('ArrowUp');
		await expect(menu.getByRole('menuitemradio', { name: 'Descending' })).toBeFocused();
		await page.keyboard.press('Home');
		await expect(menu.getByRole('menuitemradio', { name: 'Designation' })).toBeFocused();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await expect(menu).toBeHidden();
		expect(await sorts(page)).toEqual(['sortkey desc']);
		await page.keyboard.press('Enter');
		await expect(menu).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(button).toBeFocused();
	});

	test('a key with a modifier is left to the browser, as Alt+Home is the home page; Shift+Tab closes it', async ({ page }) => {
		await page.getByRole('button', { name: 'Sort by' }).click();
		const menu = page.getByRole('menu', { name: 'Sort by' });
		await expect(menu.getByRole('menuitemradio', { name: 'Designation' })).toBeFocused();
		// from the second entry, each key would move the focus
		await page.keyboard.press('ArrowDown');
		const second = menu.getByRole('menuitemradio', { name: 'Discoverer' });
		for (const modifier of MODIFIERS) {
			for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End']) {
				expect(await takesKey(second, { key, [modifier]: true }), `${modifier} ${key}`).toBe(false);
			}
		}
		await expect(second).toBeFocused();
		expect(await takesKey(second, { key: 'Home' })).toBe(true);
		await expect(menu.getByRole('menuitemradio', { name: 'Designation' })).toBeFocused();
		await page.keyboard.press('Shift+Tab');
		await expect(menu).toBeHidden();
	});

	test('stays within the window', async ({ page }) => {
		await page.getByRole('button', { name: 'Sort by' }).click();
		const box = await page.getByRole('menu', { name: 'Sort by' }).boundingBox();
		const viewport = page.viewportSize();
		expect(box && viewport).toBeTruthy();
		if (!box || !viewport) return;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
		expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
	});
});

test.describe('the date picker', () => {
	test.use({ timezoneId: 'Europe/Zagreb' });

	/**
	 * mounts a date picker over the Help view, with a fixed clock, and records its changes
	 * @param {import('@playwright/test').Page} page
	 * @param {{ value: string, defaultDate?: string, perihelionDate?: string }} dates ISO instants
	 */
	async function mountDatePicker(page, dates) {
		await page.clock.setFixedTime(new Date('2026-11-05T06:19:11Z'));
		await page.goto('./#/help');
		await page.locator('[data-view="help"]').waitFor();
		await page.evaluate(async ({ value, defaultDate, perihelionDate }) => {
			const { createDatePicker } = await import(new URL('js/ui/components/date-picker.js', location.href).href);
			/** @type {any} */
			const probe = window;
			probe.changes = [];
			probe.zoneReads = 0;
			probe.picker = createDatePicker({
				value: Date.parse(value),
				now: () => Date.now(),
				timeZone: () => { probe.zoneReads += 1; return Intl.DateTimeFormat().resolvedOptions().timeZone; },
				defaultDate: defaultDate ? Date.parse(defaultDate) : null,
				perihelionDate: perihelionDate ? Date.parse(perihelionDate) : null,
				label: 'Probe date',
				onChange: (/** @type {number} */ instant) => probe.changes.push(new Date(instant).toISOString())
			});
			document.body.prepend(probe.picker.element);
		}, dates);
		return page.getByRole('group', { name: 'Probe date' });
	}

	/** @param {import('@playwright/test').Page} page */
	const changes = page => page.evaluate(() => /** @type {any} */ (window).changes);

	test('shows the UTC instant, with local time in its tooltip', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-07-05T06:19:11Z' });
		const button = picker.getByRole('button', { name: '05.07.2026. 06:19:11' });
		await expect(button).toBeVisible();
		await button.hover();
		await expect(button).toHaveAttribute('title', 'Local Time\n05.07.2026. 08:19:11');
	});

	test('the tooltip is built as it is seen, not each time the owner sets the date', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-07-05T06:19:11Z' });
		const button = picker.getByRole('button').first();
		const zoneReads = () => page.evaluate(() => /** @type {any} */ (window).zoneReads);
		const before = await zoneReads();
		await page.evaluate(() => {
			for (let second = 12; second < 72; second += 1) /** @type {any} */ (window).picker.setValue(Date.UTC(2026, 6, 5, 6, 19, second));
		});
		await expect(button).toHaveText('05.07.2026. 06:20:11');
		expect(await zoneReads()).toBe(before);
		await button.focus();
		await expect(button).toHaveAttribute('title', 'Local Time\n05.07.2026. 08:20:11');
		await page.evaluate(() => /** @type {any} */ (window).picker.setValue(Date.UTC(2026, 6, 5, 6, 21, 0)));
		await button.hover();
		await expect(button).toHaveAttribute('title', 'Local Time\n05.07.2026. 08:21:00');
	});

	test('the editor: the fields in UTC, local time, the JD; OK focused', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-11-05T06:19:11Z' });
		await picker.getByRole('button', { name: '05.11.2026. 06:19:11' }).click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		await expect(editor).toBeVisible();
		await expect(editor.getByRole('button', { name: 'OK' })).toBeFocused();
		const values = await Promise.all(['Day', 'Month', 'Year', 'Hour', 'Minute', 'Second', 'Local Time', 'JD']
			.map(name => editor.getByRole('textbox', { name, exact: true }).inputValue()));
		expect(values).toEqual(['5', '11', '2026', '6', '19', '11', '05.11.2026. 07:19:11', '2461349.76332']);
	});

	test('typing sets the date; the day follows the month; OK keeps it', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2024-01-31T10:20:30Z' });
		await picker.getByRole('button').first().click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		const month = editor.getByRole('textbox', { name: 'Month' });
		await month.fill('');
		await month.pressSequentially('2');
		await expect(editor.getByRole('textbox', { name: 'Day' })).toHaveValue('29');
		await expect(editor.getByRole('textbox', { name: 'JD' })).toHaveValue('2460369.9309');
		const hour = editor.getByRole('textbox', { name: 'Hour' });
		await hour.fill('');
		await expect(editor.getByRole('textbox', { name: 'Local Time' })).toHaveValue('29.02.2024. 11:20:30');
		await hour.pressSequentially('23');
		await expect(editor.getByRole('textbox', { name: 'Local Time' })).toHaveValue('01.03.2024. 00:20:30');
		await hour.press('Enter');
		await expect(editor).toHaveCount(0);
		await expect(picker.getByRole('button').first()).toHaveText('29.02.2024. 23:20:30');
		await expect(picker.getByRole('button').first()).toBeFocused();
		expect(await changes(page)).toEqual(['2024-02-29T23:20:30.000Z']);
	});

	test('↑ and ↓ step every field with calendar arithmetic, the JD by a day', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2024-01-31T10:20:30Z' });
		await picker.getByRole('button').first().click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		await editor.getByRole('textbox', { name: 'Month' }).press('ArrowUp');
		await expect(editor.getByRole('textbox', { name: 'Day' })).toHaveValue('29');
		await expect(editor.getByRole('textbox', { name: 'Month' })).toHaveValue('2');
		await editor.getByRole('textbox', { name: 'Year' }).press('ArrowUp');
		await expect(editor.getByRole('textbox', { name: 'Day' })).toHaveValue('28');
		await editor.getByRole('textbox', { name: 'Second' }).press('ArrowDown');
		await expect(editor.getByRole('textbox', { name: 'Second' })).toHaveValue('29');
		await editor.getByRole('textbox', { name: 'JD' }).press('ArrowUp');
		await expect(editor.getByRole('textbox', { name: 'Day' })).toHaveValue('1');
		await expect(editor.getByRole('textbox', { name: 'Month' })).toHaveValue('3');
		await editor.getByRole('button', { name: 'OK' }).click();
		expect(await changes(page)).toEqual(['2025-03-01T10:20:29.000Z']);
	});

	test('a JD typed sets the other fields; out of the range it is marked and sets nothing', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-11-05T06:19:11Z' });
		await picker.getByRole('button').first().click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		const jd = editor.getByRole('textbox', { name: 'JD' });
		await jd.fill('');
		await jd.pressSequentially('2451545');
		await expect(jd).not.toHaveAttribute('aria-invalid');
		await expect(editor.getByRole('textbox', { name: 'Year' })).toHaveValue('2000');
		await expect(editor.getByRole('textbox', { name: 'Hour' })).toHaveValue('12');
		await jd.pressSequentially('0');
		await expect(jd).toHaveAttribute('aria-invalid', 'true');
		await expect(editor.getByRole('textbox', { name: 'Year' })).toHaveValue('2000');
		await editor.getByRole('button', { name: 'OK' }).click();
		expect(await changes(page)).toEqual(['2000-01-01T12:00:00.000Z']);
	});

	test('OK clamps to the date range; Cancel and Esc change nothing', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-11-05T06:19:11Z' });
		const button = picker.getByRole('button').first();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		await button.click();
		await editor.getByRole('textbox', { name: 'Year' }).fill('2400');
		await editor.getByRole('button', { name: 'OK' }).click();
		await expect(button).toHaveText('01.01.2300. 00:00:00');
		await button.click();
		await editor.getByRole('textbox', { name: 'Year' }).fill('1650');
		await editor.getByRole('button', { name: 'Cancel' }).click();
		await expect(editor).toHaveCount(0);
		await button.click();
		await editor.getByRole('textbox', { name: 'Year' }).fill('1650');
		await page.keyboard.press('Escape');
		await expect(editor).toHaveCount(0);
		await expect(button).toHaveText('01.01.2300. 00:00:00');
		await button.click();
		await editor.getByRole('textbox', { name: 'Year' }).fill('1650');
		await editor.getByRole('button', { name: 'OK' }).click();
		await expect(button).toHaveText('01.01.1700. 00:00:00');
		expect(await changes(page)).toEqual(['2300-01-01T00:00:00.000Z', '1700-01-01T00:00:00.000Z']);
	});

	test('the presets: Today, the years, steps on the value; Default and Perihelion Date when set', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-01-31T01:02:03Z' });
		const presets = picker.getByRole('button', { name: 'Date presets' });
		const menu = page.getByRole('menu', { name: 'Date presets' });
		await presets.click();
		await expect(menu.getByRole('menuitem')).toHaveText([
			'Today', '01 Jan 2025 00:00:00', '01 Jan 2026 00:00:00', '01 Jan 2027 00:00:00', '01 Jan 2028 00:00:00',
			'Add 3 months', 'Add 6 months', 'Add 1 year', 'Subtract 3 months', 'Subtract 6 months', 'Subtract 1 year'
		]);
		await menu.getByRole('menuitem', { name: 'Add 3 months' }).click();
		await expect(picker.getByRole('button').first()).toHaveText('30.04.2026. 01:02:03');
		await presets.click();
		await menu.getByRole('menuitem', { name: 'Today' }).click();
		await expect(picker.getByRole('button').first()).toHaveText('05.11.2026. 00:00:00');
		expect(await changes(page)).toEqual(['2026-04-30T01:02:03.000Z', '2026-11-05T00:00:00.000Z']);
	});

	test('Default and Perihelion Date show when set, here and in the editor', async ({ page }) => {
		const picker = await mountDatePicker(page, { value: '2026-01-31T01:02:03Z', defaultDate: '2026-11-01T00:00:00Z', perihelionDate: '2024-09-27T17:47:00Z' });
		await picker.getByRole('button', { name: 'Date presets' }).click();
		const menu = page.getByRole('menu', { name: 'Date presets' });
		await expect(menu.getByRole('menuitem').first()).toHaveText('Default');
		await menu.getByRole('menuitem', { name: 'Perihelion Date' }).click();
		await expect(picker.getByRole('button').first()).toHaveText('27.09.2024. 17:47:00');
		await picker.getByRole('button').first().click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		await editor.getByRole('button', { name: 'Date presets' }).click();
		await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Default' }).click();
		await expect(editor).toBeVisible();
		await expect(editor.getByRole('textbox', { name: 'Month' })).toHaveValue('11');
		await editor.getByRole('button', { name: 'OK' }).click();
		expect(await changes(page)).toEqual(['2024-09-27T17:47:00.000Z', '2026-11-01T00:00:00.000Z']);
	});
});

test.describe('the result tabs', () => {
	/**
	 * mounts result tabs over the Help view, a button in the first tab's panel, and records the
	 * results closed
	 * @param {import('@playwright/test').Page} page
	 */
	async function mountTabs(page) {
		await page.goto('./#/help');
		await page.locator('[data-view="help"]').waitFor();
		await page.evaluate(async () => {
			const { createResultTabs } = await import(new URL('js/ui/components/result-tabs.js', location.href).href);
			/** @type {any} */
			const probe = window;
			probe.closedTabs = [];
			/** @param {string} text */
			const content = text => Object.assign(document.createElement('button'), { textContent: text });
			probe.content = content;
			probe.tabs = createResultTabs({ label: 'Probe', name: 'Settings', content: content('Form'), onClose: (/** @type {number} */ id) => probe.closedTabs.push(id) });
			document.body.prepend(probe.tabs.element);
		});
		return page.getByRole('tablist', { name: 'Probe' });
	}

	/** @param {import('@playwright/test').Page} page @param {string} script */
	const run = (page, script) => page.evaluate(script);
	/** @param {import('@playwright/test').Page} page */
	const closed = page => page.evaluate(() => /** @type {any} */ (window).closedTabs);

	test('the first tab, then each result added, selected with its panel; replace keeps its place', async ({ page }) => {
		const list = await mountTabs(page);
		const tabs = list.getByRole('tab');
		await expect(tabs).toHaveText(['Settings']);
		await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByRole('tabpanel', { name: 'Settings' })).toHaveText('Form');
		expect(await run(page, 'tabs.selected()')).toBeNull();
		expect(await run(page, 'tabs.add("First", content("one"))')).toBe(1);
		expect(await run(page, 'tabs.add("Second", content("two"))')).toBe(2);
		await expect(tabs).toHaveText(['Settings', 'First', 'Second']);
		await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
		await expect(page.getByRole('tabpanel')).toHaveText('two');
		expect(await run(page, 'tabs.selected()')).toBe(2);
		await run(page, 'tabs.replace(1, "First again", content("one again"))');
		await expect(tabs).toHaveText(['Settings', 'First again', 'Second']);
		await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
		await expect(tabs.nth(1)).toHaveAttribute('title', 'First again');
		await expect(page.getByRole('tabpanel', { name: 'First again' })).toHaveText('one again');
		await run(page, 'tabs.select(null)');
		await expect(page.getByRole('tabpanel', { name: 'Settings' })).toBeVisible();
		expect(await run(page, '[tabs.has(1), tabs.has(3)]')).toEqual([true, false]);
		// one tab in the tab order, the selected one; the arrows, Home and End move
		await tabs.first().focus();
		await page.keyboard.press('ArrowLeft');
		await expect(tabs.nth(2)).toBeFocused();
		await expect(tabs.nth(2)).toHaveAttribute('tabindex', '0');
		await expect(tabs.first()).toHaveAttribute('tabindex', '-1');
		await page.keyboard.press('Home');
		await expect(tabs.first()).toBeFocused();
		await page.keyboard.press('End');
		await expect(page.getByRole('tabpanel', { name: 'Second' })).toBeVisible();
	});

	test('close and Delete: the tab before is selected, the focus follows, and the owner hears of it', async ({ page }) => {
		const list = await mountTabs(page);
		const tabs = list.getByRole('tab');
		await run(page, 'tabs.add("First", content("one")); tabs.add("Second", content("two")); tabs.add("Third", content("three"))');
		await run(page, 'tabs.select(2)');
		// a close from a button in the panel hands the focus to the tab selected instead
		await page.getByRole('tabpanel').getByRole('button').focus();
		await run(page, 'tabs.close(2)');
		await expect(tabs).toHaveText(['Settings', 'First', 'Third']);
		await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
		await expect(tabs.nth(1)).toBeFocused();
		await page.keyboard.press('Delete');
		await expect(tabs).toHaveText(['Settings', 'Third']);
		await expect(tabs.first()).toBeFocused();
		// the first tab stays, and a result not selected closes without moving the selection
		await page.keyboard.press('Delete');
		await expect(tabs).toHaveText(['Settings', 'Third']);
		await run(page, 'tabs.close(3)');
		await expect(tabs).toHaveText(['Settings']);
		await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
		expect(await closed(page)).toEqual([2, 1, 3]);
	});

	test('a key with a modifier is left to the browser, as Alt+← is Back', async ({ page }) => {
		const list = await mountTabs(page);
		const tabs = list.getByRole('tab');
		await run(page, 'tabs.add("First", content("one")); tabs.add("Second", content("two")); tabs.select(1)');
		for (const modifier of MODIFIERS) {
			for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Delete']) {
				expect(await takesKey(tabs.nth(1), { key, [modifier]: true }), `${modifier} ${key}`).toBe(false);
			}
		}
		await expect(tabs).toHaveText(['Settings', 'First', 'Second']);
		await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
		expect(await takesKey(tabs.nth(1), { key: 'ArrowRight' })).toBe(true);
		await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
	});

	test('a result added or replaced while a tab has the focus takes it, so that Delete closes the tab it is on', async ({ page }) => {
		const list = await mountTabs(page);
		const tabs = list.getByRole('tab');
		await run(page, 'tabs.add("First", content("one")); tabs.add("Second", content("two"))');
		await tabs.nth(1).click();
		await expect(tabs.nth(1)).toBeFocused();
		await run(page, 'tabs.add("Third", content("three"))');
		await expect(tabs.nth(3)).toHaveAttribute('aria-selected', 'true');
		await expect(tabs.nth(3)).toBeFocused();
		await page.keyboard.press('Delete');
		await expect(tabs).toHaveText(['Settings', 'First', 'Second']);
		expect(await closed(page)).toEqual([3]);
		await expect(tabs.nth(2)).toBeFocused();
		// from the first tab, a result replaced
		await tabs.first().click();
		await run(page, 'tabs.replace(1, "First again", content("one again"))');
		await expect(tabs.nth(1)).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(tabs.nth(2)).toBeFocused();
		await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
	});

	test('the tab selected is scrolled into view, also when the tabs show again or get narrower; the page stays', async ({ page }) => {
		const list = await mountTabs(page);
		const tabs = list.getByRole('tab');
		// all of a tab but the fraction of a pixel a scroll position is rounded by
		const whole = { ratio: 0.99 };
		/** @param {string} style of the tabs' element */
		const styled = style => page.evaluate(style => { /** @type {any} */ (window).tabs.element.style = style; }, style);
		await styled('width: 300px; height: 200px; margin-top: 200vh');
		await run(page, 'tabs.add("A title of some length", content("one")); tabs.add("Another title as long", content("two"))');
		await page.evaluate(() => scrollTo(0, 0));
		await run(page, 'tabs.add("A third, the longest title", content("three"))');
		expect(await page.evaluate(() => scrollY)).toBe(0);
		await list.scrollIntoViewIfNeeded();
		await expect(tabs.nth(3)).toBeInViewport(whole);
		await run(page, 'tabs.select(1)');
		await expect(tabs.nth(1)).toBeInViewport(whole);
		await run(page, 'tabs.close(1)');
		await expect(tabs.first()).toBeInViewport(whole);

		// a result added while the tabs are hidden, as with their view
		await styled('display: none');
		// drawn hidden first: the tabs hidden and shown within one frame did not change for the page
		await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
		await run(page, 'tabs.add("A result while hidden", content("four"))');
		await styled('width: 300px; height: 200px');
		await expect(tabs.nth(3)).toBeInViewport(whole);
		await styled('width: 200px; height: 200px');
		await expect(tabs.nth(3)).toBeInViewport(whole);
		// a tab wider than the list shows its start, within the pixel a scroll position is rounded by
		await styled('width: 100px; height: 200px');
		await expect.poll(async () => {
			const tab = await tabs.nth(3).boundingBox();
			const shown = await list.boundingBox();
			return tab && shown ? Math.abs(tab.x - shown.x) : Infinity;
		}).toBeLessThan(1);
	});

	test('a panel leaves room for the focus outline of the controls at its edges, and its content in line with the tabs', async ({ page }) => {
		const list = await mountTabs(page);
		await list.getByRole('tab').first().focus();
		await page.keyboard.press('Tab');
		const panel = page.getByRole('tabpanel');
		await expect(panel.getByRole('button')).toBeFocused();
		const { button, outline, box, tabs } = await panel.evaluate(element => {
			const focused = /** @type {HTMLElement} */ (document.activeElement);
			const { outlineWidth, outlineOffset } = getComputedStyle(focused);
			/** @param {Element} e */
			const edges = e => { const { left, top, right, bottom } = e.getBoundingClientRect(); return { left, top, right, bottom }; };
			return {
				button: edges(focused), outline: parseFloat(outlineWidth) + parseFloat(outlineOffset),
				box: edges(element), tabs: edges(/** @type {Element} */ (element.parentElement))
			};
		});
		expect(outline).toBe(4);
		expect(button.left - box.left).toBeGreaterThanOrEqual(outline);
		expect(box.bottom - button.bottom).toBeGreaterThanOrEqual(outline);
		expect(button.left).toBe(tabs.left);
		expect(box.right - tabs.right).toBeGreaterThanOrEqual(outline);
	});

	test('a panel hidden with the focus in it hands the focus to the new tab; a focus outside the tabs stays', async ({ page }) => {
		const list = await mountTabs(page);
		const tabs = list.getByRole('tab');
		await page.getByRole('tabpanel', { name: 'Settings' }).getByRole('button').focus();
		await run(page, 'tabs.add("First", content("one"))');
		await expect(tabs.nth(1)).toBeFocused();
		await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.blur());
		await run(page, 'tabs.add("Second", content("two"))');
		await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
		await expect(tabs.nth(2)).not.toBeFocused();
	});
});
