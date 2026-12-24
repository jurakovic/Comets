// What the Ephemeris and Graph views share, their calculation tabs and the comet picker in their
// form, over the sample collection at the vectors' clock: a run that ends, or another view that
// shows, while a dialog, the question or a menu of the form is open, a run whose edited tab was
// closed meanwhile, an import that changes the comet chosen, and the stored database loading while
// Filter is open.
import { readVectorText, VECTOR_NOW } from '../helpers/vectors.js';
import { expect, holdDatabase, holdJobs, landDatabase, landJobs, seed, test } from './fixtures.js';

const SAMPLE = readVectorText('import/sample.txt');
const MERGE_NEW = readVectorText('import/merge-new.txt');
const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
/** the sample's brightest comet at the vectors' clock, which a new form chooses */
const BRIGHTEST = 'C/2026 T99 (Parabola Test)';

/** @param {import('@playwright/test').Locator} view */
const comboOf = view => view.getByRole('combobox', { name: 'Comet' });
/** @param {import('@playwright/test').Locator} combo the text of the entry shown */
const shownOf = combo => combo.evaluate(select => /** @type {HTMLSelectElement} */ (select).selectedOptions[0]?.text ?? null);
/** @param {import('@playwright/test').Locator} view */
const tabsOf = view => view.getByRole('tablist', { name: 'Results' }).getByRole('tab');
/** @param {import('@playwright/test').Locator} view */
const startOf = view => view.getByRole('group', { name: 'Start', exact: true });

for (const { route, title } of [{ route: 'ephemeris', title: 'Ephemeris' }, { route: 'graph', title: 'Magnitude graph' }]) {
	test.describe(`the ${route} view`, () => {
		/**
		 * the view over the stored sample
		 * @param {import('@playwright/test').Page} page
		 */
		async function open(page) {
			await page.clock.setFixedTime(new Date(VECTOR_NOW));
			await seed(page, { database: SAMPLE });
			await page.goto(`./#/${route}`);
			const view = page.locator(`[data-view="${route}"]`);
			await expect(comboOf(view).getByRole('option')).toHaveCount(35);
			return view;
		}

		/**
		 * the view with 1P's result under edit, its Calculate running until landJobs, and the new
		 * form, with the brightest comet chosen, kept
		 * @param {import('@playwright/test').Page} page
		 */
		async function openEditing(page) {
			const view = await open(page);
			await comboOf(view).selectOption({ label: '1P/Halley' });
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 1P/Halley`]);
			await tabsOf(view).first().click();
			await comboOf(view).selectOption({ label: BRIGHTEST });
			await tabsOf(view).nth(1).click();
			await view.getByRole('button', { name: 'Edit settings' }).click();
			await holdJobs(page);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(page.locator('.shell-status__job')).toBeVisible();
			return view;
		}

		test('a run that ends under Filter closes it: the kept new form is as it was, and the result\'s tab has the focus', async ({ page }) => {
			const view = await openEditing(page);
			await view.getByRole('button', { name: 'Filter' }).click();
			const dialog = page.getByRole('dialog', { name: /^Database/ });
			await dialog.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).pressSequentially('halley');
			await expect(dialog.getByRole('heading')).toHaveText('Database (1/34 comets)');
			await landJobs(page);
			await expect(dialog).toHaveCount(0);
			await expect(tabsOf(view).nth(1)).toHaveAttribute('aria-selected', 'true');
			await expect(tabsOf(view).nth(1)).toBeFocused();
			await page.keyboard.press('ArrowLeft');
			await expect(comboOf(view).getByRole('option')).toHaveCount(35);
			expect(await shownOf(comboOf(view))).toBe(BRIGHTEST);
		});

		test('a run that ends under Start\'s editor drops its date, and closes an open presets menu', async ({ page }) => {
			const view = await openEditing(page);
			const start = startOf(view).getByRole('button').first();
			const before = await start.textContent();
			await start.click();
			const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
			await editor.getByRole('textbox', { name: 'Year' }).fill('1999');
			await landJobs(page);
			await expect(editor).toHaveCount(0);
			await expect(tabsOf(view).nth(1)).toBeFocused();
			await page.keyboard.press('ArrowLeft');
			await expect(start).toHaveText(/** @type {string} */ (before));

			// the menu's presets are worked out from the date of the form under edit
			await tabsOf(view).nth(1).click();
			await view.getByRole('button', { name: 'Edit settings' }).click();
			await holdJobs(page);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await startOf(view).getByRole('button', { name: 'Date presets' }).click();
			const menu = page.getByRole('menu', { name: 'Date presets' });
			await expect(menu.getByRole('menuitem', { name: 'Today' })).toBeVisible();
			await landJobs(page);
			await expect(tabsOf(view).nth(1)).toBeFocused();
			await page.keyboard.press('ArrowLeft');
			await expect(view.getByRole('button', { name: 'Calculate' })).toBeVisible();
			await expect(menu).toHaveCount(0);
		});

		test('without an edit, a run that ends under a date editor of Filter closes both and keeps the filters applied', async ({ page }) => {
			const view = await open(page);
			await holdJobs(page);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(page.locator('.shell-status__job')).toBeVisible();
			await view.getByRole('button', { name: 'Filter' }).click();
			const dialog = page.getByRole('dialog', { name: /^Database/ });
			const row = dialog.getByRole('group', { name: 'Filter 1', exact: true });
			await row.getByRole('textbox', { name: 'Value' }).pressSequentially('halley');
			await expect(dialog.getByRole('heading')).toHaveText('Database (1/34 comets)');
			await dialog.getByRole('button', { name: 'Add filter' }).click();
			const added = dialog.getByRole('group', { name: /^Filter \d+$/ }).last();
			await added.getByRole('combobox', { name: 'Property' }).selectOption({ label: 'Perihelion date' });
			await added.getByRole('group', { name: 'Value' }).getByRole('button').first().click();
			const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
			await expect(editor).toBeVisible();
			await landJobs(page);
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - ${BRIGHTEST}`]);
			await expect(editor).toHaveCount(0);
			await expect(dialog).toHaveCount(0);
			await expect(tabsOf(view).nth(1)).toBeFocused();
			await page.keyboard.press('ArrowLeft');
			await expect(comboOf(view).getByRole('option')).toHaveText(['[ALL COMETS (1)]', '1P/Halley']);
		});

		test('another view closes Filter, with a date editor open over it, and keeps the filters applied', async ({ page }) => {
			const view = await open(page);
			await view.getByRole('button', { name: 'Filter' }).click();
			const dialog = page.getByRole('dialog', { name: /^Database/ });
			await dialog.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).pressSequentially('halley');
			await expect(dialog.getByRole('heading')).toHaveText('Database (1/34 comets)');
			await dialog.getByRole('button', { name: 'Add filter' }).click();
			const added = dialog.getByRole('group', { name: /^Filter \d+$/ }).last();
			await added.getByRole('combobox', { name: 'Property' }).selectOption({ label: 'Perihelion date' });
			await added.getByRole('group', { name: 'Value' }).getByRole('button').first().click();
			const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
			await expect(editor).toBeVisible();
			await page.goto('./#/elements');
			await expect(page.locator('[data-view="elements"]')).toBeVisible();
			await expect(editor).toHaveCount(0);
			await expect(dialog).toHaveCount(0);
			await page.goto(`./#/${route}`);
			await expect(comboOf(view).getByRole('option')).toHaveText(['[ALL COMETS (1)]', '1P/Halley']);
		});

		test('another view closes Start\'s editor and drops its date', async ({ page }) => {
			const view = await open(page);
			const start = startOf(view).getByRole('button').first();
			const before = await start.textContent();
			await start.click();
			const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
			await editor.getByRole('textbox', { name: 'Year' }).fill('1999');
			await page.goto('./#/elements');
			await expect(page.locator('[data-view="elements"]')).toBeVisible();
			await expect(editor).toHaveCount(0);
			await page.goto(`./#/${route}`);
			await expect(start).toHaveText(/** @type {string} */ (before));
		});

		test('another view closes an open menu, which stays closed when the form shows again', async ({ page }) => {
			const view = await open(page);
			await startOf(view).getByRole('button', { name: 'Date presets' }).click();
			const menu = page.getByRole('menu', { name: 'Date presets' });
			await expect(menu.getByRole('menuitem', { name: 'Today' })).toBeVisible();
			await page.goto('./#/elements');
			await expect(page.locator('[data-view="elements"]')).toBeVisible();
			await page.goto(`./#/${route}`);
			await expect(startOf(view)).toBeVisible();
			await expect(menu).toHaveCount(0);
		});

		test('another view answers the long-calculation question No', async ({ page }) => {
			const view = await open(page);
			// every comet of the sample over decades asks first
			await comboOf(view).selectOption({ label: '[ALL COMETS (34)]' });
			await startOf(view).getByRole('button').first().click();
			const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
			await editor.getByRole('textbox', { name: 'Year' }).fill('1977');
			await editor.getByRole('button', { name: 'OK' }).click();
			await view.getByRole('button', { name: 'Calculate' }).click();
			const question = page.getByRole('alertdialog', { name: /^Calculation using selected settings could take a while/ });
			await expect(question).toBeVisible();
			await page.goto('./#/elements');
			await expect(page.locator('[data-view="elements"]')).toBeVisible();
			await expect(question).toHaveCount(0);
			await expect(page.locator('.shell-status__job')).toBeHidden();
			await page.goto(`./#/${route}`);
			await expect(view.getByRole('button', { name: 'Calculate' })).toBeEnabled();
			await expect(tabsOf(view)).toHaveText(['Settings']);
		});

		test('a run whose edited tab was closed meanwhile opens a new tab, and the new form stays', async ({ page }) => {
			const view = await openEditing(page);
			await tabsOf(view).nth(1).click();
			await page.keyboard.press('Delete');
			await expect(tabsOf(view)).toHaveText(['Settings']);
			expect(await shownOf(comboOf(view))).toBe(BRIGHTEST);
			await comboOf(view).selectOption({ label: '2P/Encke' });
			await landJobs(page);
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 1P/Halley`]);
			await expect(tabsOf(view).nth(1)).toHaveAttribute('aria-selected', 'true');
			await tabsOf(view).first().click();
			await expect(view.getByText('Editing')).toBeHidden();
			expect(await shownOf(comboOf(view))).toBe('2P/Encke');
		});

		test('an import that changes the comet chosen keeps it in the form, and in a result\'s settings', async ({ page }) => {
			await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: MERGE_NEW }));
			const view = await open(page);
			const combo = comboOf(view);
			await combo.selectOption({ label: '2P/Encke' });
			await expect(combo).toHaveAttribute('title', /^2P\/Encke\n[^]*\nq: 0\.338603 AU\n/);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 2P/Encke`]);
			await tabsOf(view).first().click();

			// 21P comes in, and 2P's perihelion distance changes
			await page.locator('.shell-nav a[href="#/update"]').click();
			const dialog = page.getByRole('dialog', { name: 'Update' });
			await dialog.getByRole('button', { name: 'Download' }).click();
			await dialog.getByRole('button', { name: 'Import' }).click();
			await expect(dialog).toHaveCount(0);
			await expect(combo.getByRole('option').first()).toHaveText('[ALL COMETS (35)]');
			expect(await shownOf(combo)).toBe('2P/Encke');
			await expect(combo).toHaveAttribute('title', /^2P\/Encke\n[^]*\nq: 0\.338700 AU\n/);

			// the result's settings hold 2P as it was, and their list is read again as they come back
			await combo.selectOption({ label: '12P/Pons-Brooks' });
			await tabsOf(view).nth(1).click();
			await view.getByRole('button', { name: 'Edit settings' }).click();
			await expect(view.getByText(`Editing ${title} - 2P/Encke`)).toBeVisible();
			expect(await shownOf(combo)).toBe('2P/Encke');
			await expect(combo).toHaveAttribute('title', /^2P\/Encke\n[^]*\nq: 0\.338700 AU\n/);
		});

		test('Filter opened before the stored database has loaded counts its comets once it lands', async ({ page }) => {
			await page.clock.setFixedTime(new Date(VECTOR_NOW));
			await seed(page, { database: SAMPLE });
			await holdDatabase(page);
			await page.goto(`./#/${route}`);
			await page.reload();
			const view = page.locator(`[data-view="${route}"]`);
			await view.getByRole('button', { name: 'Filter' }).click();
			const dialog = page.getByRole('dialog', { name: /^Database/ });
			const heading = dialog.getByRole('heading');
			await expect(heading).toHaveText('Database (0 comets)');
			// a filter applied meanwhile runs over the database as it loads
			await dialog.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).fill('halley');
			await landDatabase(page);
			await expect(comboOf(view).getByRole('option')).toHaveText(['[ALL COMETS (1)]', '1P/Halley']);
			await expect(heading).toHaveText('Database (1/34 comets)');
			await dialog.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).fill('');
			await expect(heading).toHaveText('Database (34 comets)');
		});
	});
}
