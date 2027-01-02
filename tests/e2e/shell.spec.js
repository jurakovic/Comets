// The shell: routes, navigation, views kept between visits, a view that fails to load, and what every
// view looks like: its width, its font and corners, fields wide enough for their numbers, and how the
// focus shows.
import { expect, holdFile, SIZES, test, VIEWS } from './fixtures.js';

test('an empty hash opens the Database view', async ({ page }) => {
	await page.goto('./');
	await expect(page).toHaveURL(/#\/database$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Database' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Database' })).toHaveAttribute('aria-current', 'page');
	await expect(page).toHaveTitle('Database - Comets');
});

test('every navigation link opens its view', async ({ page }) => {
	await page.goto('./');
	for (const [key, heading] of VIEWS) {
		await page.locator(`.shell-nav a[href="#/${key}"]`).click();
		await expect(page).toHaveURL(new RegExp(`#/${key}$`));
		await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
		await expect(page.locator('.shell-view > :not([hidden])')).toHaveCount(1);
		// hidden, and not shown anyway by a class that sets display
		await expect(page.locator('.shell-view > *').filter({ visible: true })).toHaveCount(1);
		// Update is a dialog over the view: Esc closes it before the next link can be used
		if (key === 'update') {
			await page.keyboard.press('Escape');
			await expect(page).toHaveURL(/#\/elements$/);
		}
	}
});

test('a reload reopens the route, and an unknown route falls back', async ({ page }) => {
	await page.goto('./#/graph');
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: 'Graph' })).toBeVisible();
	await page.goto('./#/nowhere');
	await expect(page).toHaveURL(/#\/database$/);
});

test('a view is created once and kept', async ({ page }) => {
	await page.goto('./#/graph');
	await page.goto('./#/database');
	await page.goto('./#/graph');
	await expect(page.locator('[data-view="graph"]')).toHaveCount(1);
});

test.describe('a view that fails to load', () => {
	test.use({ expectedErrors: /Failed to load resource|dynamically imported module/ });

	test('is tried again after each failure', async ({ page }) => {
		await page.route('**/js/ui/views/graph/graph-view.js*', route => route.abort(), { times: 2 });
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		const link = page.locator('.shell-nav a[href="#/graph"]');
		await link.click();
		await expect(page.getByRole('alert')).toHaveCount(1);
		await link.click();
		await expect(page.getByRole('alert')).toHaveCount(2);
		await link.click();
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
	});

	test('leaves the view before it shown, and its link clicked again tries again', async ({ page }) => {
		// the module's own address fails every time, as in a browser that keeps a failed import()
		await page.route('**/js/ui/views/graph/graph-view.js', route => route.abort());
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		const link = page.locator('.shell-nav a[href="#/graph"]');
		await link.click();
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*graph-view\.js/);
		await expect(page).toHaveURL(/#\/graph$/);
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await expect(page).toHaveTitle('Elements - Comets');
		await link.click();
		await expect(page.locator('[data-view="graph"]')).toBeVisible();
		await expect(page.locator('[data-view="elements"]')).toBeHidden();
		await expect(page).toHaveTitle('Graph - Comets');
		await expect(link).toHaveAttribute('aria-current', 'page');
		await expect(page.getByRole('alert')).toHaveCount(1);
	});

	test('is reported once when its link is clicked twice while it loads', async ({ page }) => {
		const graphView = await holdFile(page, 'js/ui/views/graph/graph-view.js');
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		await page.locator('.shell-nav a[href="#/graph"]').dblclick();
		graphView.fail();
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*graph-view\.js/);
		await expect(page.getByRole('alert')).toHaveCount(1);
	});

	test('is reported once when it is left and navigated to again while it loads', async ({ page }) => {
		const graphView = await holdFile(page, 'js/ui/views/graph/graph-view.js');
		await page.goto('./#/elements');
		await expect(page.locator('[data-view="elements"]')).toBeVisible();
		const link = page.locator('.shell-nav a[href="#/graph"]');
		await link.click();
		await page.locator('.shell-nav a[href="#/elements"]').click();
		await link.click();
		graphView.fail();
		await expect(page.getByRole('alert')).toHaveText(/Something went wrong: .*graph-view\.js/);
		await expect(page.locator('.shell-nav a[href="#/elements"]')).toHaveAttribute('aria-current', 'page');
		await expect(page.getByRole('alert')).toHaveCount(1);
	});
});

test('no view makes the page wider than the window', async ({ page }) => {
	for (const [key] of VIEWS) {
		await page.goto(`./#/${key}`);
		await page.locator(`[data-view="${key}"]`).waitFor();
		const { scrollWidth, clientWidth } = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			clientWidth: document.documentElement.clientWidth
		}));
		expect(scrollWidth, key).toBeLessThanOrEqual(clientWidth);
	}
});

test('every text is in the one font and size, those of the fields included and the headings\' size aside, and every corner is square', async ({ page }) => {
	for (const [key] of VIEWS) {
		await page.goto(`./#/${key}`);
		await page.locator(`[data-view="${key}"]`).waitFor();
		const { font, others, sizes, round } = await page.evaluate(() => {
			/** @param {Element} element */
			const fontOf = element => { const { fontFamily } = getComputedStyle(element); return fontFamily; };
			const font = fontOf(document.body);
			const all = [...document.body.querySelectorAll('*')];
			const texts = all.filter(element => element.matches('select, input:is([type="text"], [type="url"])')
				|| [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()));
			return {
				font, others: texts.filter(element => fontOf(element) !== font).map(element => element.outerHTML),
				sizes: texts.filter(element => !element.matches('h1, h2, h3') && getComputedStyle(element).fontSize !== '13px').map(element => element.outerHTML),
				round: all.filter(element => getComputedStyle(element).borderRadius !== '0px').map(element => element.outerHTML)
			};
		});
		expect(font).toMatch(/ monospace$/);
		expect(others, key).toEqual([]);
		expect(sizes, key).toEqual([]);
		expect(round, key).toEqual([]);
	}
});

test('the number fields and the date editor show their longest texts whole', async ({ page }) => {
	/** a field narrower than its text scrolls it @param {import('@playwright/test').Locator} field */
	const showsWhole = async field => expect(await field.evaluate(input => input.scrollWidth <= input.clientWidth), String(field)).toBe(true);
	/** each view's fields, with a number as long as they take @type {Record<string, Array<[string, string]>>} */
	const fields = {
		settings: [['Update interval in days', '99'], ['Latitude', '89.123456'], ['Longitude', '179.123456']],
		ephemeris: [['Days', '3652'], ['Hours', '23'], ['Max Sun distance', '9.99'], ['Min magnitude', '-19.99']],
		graph: [['Minimum', '-19.99'], ['Maximum', '-10.99']],
		orbit: [['Distance from Earth ≤', '99.99'], ['Magnitude ≤', '-19.99'], ['Extent', '150']]
	};
	for (const [key, entries] of Object.entries(fields)) {
		await page.goto(`./#/${key}`);
		const view = page.locator(`[data-view="${key}"]`);
		for (const [name, text] of entries) {
			const field = view.getByRole('textbox', { name });
			await field.fill(text);
			await expect(field).toHaveValue(text);
			await showsWhole(field);
		}
	}
	await page.goto('./#/ephemeris');
	await page.getByRole('group', { name: 'Start', exact: true }).getByRole('button').first().click();
	const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
	await editor.getByRole('textbox', { name: 'JD' }).fill('2341973.12345');
	await expect(editor.getByRole('textbox', { name: 'Year' })).toHaveValue('1700');
	for (const field of await editor.getByRole('textbox').all()) await showsWhole(field);
});

test('at a phone\'s width the forms fit without scrolling sideways', async ({ page }) => {
	await page.setViewportSize(SIZES.phone);
	for (const key of ['ephemeris', 'graph']) {
		await page.goto(`./#/${key}`);
		const panel = page.locator(`[data-view="${key}"]`).getByRole('tabpanel');
		await expect(panel.getByRole('button', { name: 'Calculate' })).toBeVisible();
		expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth), key).toBe(true);
	}
});

test('fields and selects show the focus by their border, clicked or tabbed to; the rest by a ring, for the keyboard only', async ({ page }) => {
	// the light theme's --color-accent and --color-border
	const [accent, border] = ['rgb(37, 99, 201)', 'rgb(212, 216, 223)'];
	/** the focused control's ring and its border's colour @param {import('@playwright/test').Locator} control */
	const focusOf = async control => {
		await expect(control).toBeFocused();
		return control.evaluate(element => {
			const { outlineStyle, outlineWidth, outlineColor, borderTopColor } = getComputedStyle(element);
			return { ring: outlineStyle === 'none' ? null : `${outlineWidth} ${outlineColor}`, border: borderTopColor };
		});
	};
	const byBorder = { ring: null, border: accent };
	const byRing = { ring: `2px ${accent}`, border };

	await page.goto('./#/settings');
	const view = page.locator('[data-view="settings"]');
	const hemisphere = view.getByRole('combobox', { name: 'Longitude hemisphere' });
	await hemisphere.click();
	expect(await focusOf(hemisphere)).toEqual(byBorder);
	// closes the list the click opened
	await page.keyboard.press('Escape');
	await page.keyboard.press('Tab');
	const button = view.getByRole('button', { name: 'Use my location' });
	expect(await focusOf(button)).toEqual(byRing);
	await page.keyboard.press('Shift+Tab');
	expect(await focusOf(hemisphere)).toEqual(byBorder);
	await page.keyboard.press('Shift+Tab');
	const longitude = view.getByRole('textbox', { name: 'Longitude' });
	expect(await focusOf(longitude)).toEqual(byBorder);
	const name = view.getByRole('textbox', { name: 'Name' });
	await name.click();
	expect(await focusOf(name)).toEqual(byBorder);
	const restore = view.getByRole('button', { name: 'Restore default' });
	await restore.click();
	expect((await focusOf(restore)).ring).toBeNull();

	// a field in error too, which has a border colour of its own
	const interval = view.getByRole('textbox', { name: 'Update interval in days' });
	await interval.fill('');
	await expect(interval).toHaveAttribute('aria-invalid', 'true');
	expect(await focusOf(interval)).toEqual(byBorder);

	// the ring stays where the browser sets every border's colour itself
	await page.emulateMedia({ forcedColors: 'active' });
	expect((await focusOf(interval)).ring).not.toBeNull();
	await hemisphere.click();
	expect((await focusOf(hemisphere)).ring).not.toBeNull();
	await page.emulateMedia({ forcedColors: 'none' });

	await page.goto('./#/ephemeris');
	await page.getByRole('group', { name: 'Start', exact: true }).getByRole('button', { name: 'Date presets' }).press('Enter');
	const entry = page.getByRole('menu').locator(':focus');
	expect((await focusOf(entry)).ring).toBe(byRing.ring);
});
