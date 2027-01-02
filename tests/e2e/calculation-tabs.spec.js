// What the Ephemeris and Graph views share, their calculation tabs and the comet bar over them, over the
// sample collection at the vectors' clock: a run that ends, or another view that shows, while a date
// editor, the question or a menu of the form is open, a run whose edited tab was closed meanwhile, the
// comet chosen during a run or an edit, the Perihelion Date preset, and an import that changes the
// chosen comet.
import { readVectorText, VECTOR_NOW } from '../helpers/vectors.js';
import { allOf, chooseAll, chooseComet, findOf, oneOf, popupOf, switcherOf } from './comet-bar-page.js';
import { expect, holdJobs, landJobs, seed, test } from './fixtures.js';

const SAMPLE = readVectorText('import/sample.txt');
const MERGE_NEW = readVectorText('import/merge-new.txt');
const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
/** the sample's brightest comet at the vectors' clock, chosen at start-up */
const BRIGHTEST = 'C/2026 T99 (Parabola Test)';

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
			await expect(switcherOf(view)).toHaveText(BRIGHTEST);
			return view;
		}

		/**
		 * the view with 1P's result under edit, its Calculate running until landJobs, and the new
		 * form, over all comets, kept
		 * @param {import('@playwright/test').Page} page
		 */
		async function openEditing(page) {
			const view = await open(page);
			await chooseComet(view, '1P/Halley');
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 1P/Halley`]);
			await tabsOf(view).first().click();
			await chooseAll(view);
			await tabsOf(view).nth(1).click();
			await view.getByRole('button', { name: 'Edit settings' }).click();
			await holdJobs(page);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(page.locator('.shell-status__job')).toBeVisible();
			return view;
		}

		test('a run that ends under the switcher leaves it open, and the result is of the comet it was pressed for', async ({ page }) => {
			const view = await open(page);
			await holdJobs(page);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(page.locator('.shell-status__job')).toBeVisible();
			await switcherOf(view).click();
			await findOf(view).pressSequentially('hal');
			await landJobs(page);
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - ${BRIGHTEST}`]);
			await expect(findOf(view)).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(popupOf(view)).toBeHidden();
			await expect(switcherOf(view)).toHaveText('1P/Halley');
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - ${BRIGHTEST}`]);
		});

		test('a run that ends under the switcher, and brings back a new form over all comets, closes it, with the focus on One comet', async ({ page }) => {
			const view = await openEditing(page);
			await switcherOf(view).click();
			await findOf(view).pressSequentially('encke');
			await landJobs(page);
			await expect(tabsOf(view).nth(1)).toHaveAttribute('aria-selected', 'true');
			await expect(popupOf(view)).toBeHidden();
			await expect(switcherOf(view)).toBeHidden();
			await expect(oneOf(view)).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(switcherOf(view)).toHaveText('1P/Halley');
		});

		test('a comet chosen during an edit stays when the new form comes back, over one comet or all as it was', async ({ page }) => {
			const view = await openEditing(page);
			await expect(switcherOf(view)).toHaveText('1P/Halley');
			await expect(oneOf(view)).toHaveAttribute('aria-pressed', 'true');
			await chooseComet(view, '2P/Encke');
			await landJobs(page);
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 1P/Halley`]);
			await expect(tabsOf(view).nth(1)).toHaveAttribute('aria-selected', 'true');
			await expect(allOf(view)).toHaveAttribute('aria-pressed', 'true');
			await oneOf(view).click();
			await expect(switcherOf(view)).toHaveText('2P/Encke');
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
			await chooseAll(view);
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
			await expect(allOf(view)).toHaveAttribute('aria-pressed', 'true');
			await chooseComet(view, '2P/Encke');
			await landJobs(page);
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 1P/Halley`]);
			await expect(tabsOf(view).nth(1)).toHaveAttribute('aria-selected', 'true');
			await tabsOf(view).first().click();
			await expect(view.getByText('Editing')).toBeHidden();
			await expect(switcherOf(view)).toHaveText('2P/Encke');
			await expect(oneOf(view)).toHaveAttribute('aria-pressed', 'true');
		});

		test('the Perihelion Date preset is the chosen comet\'s, and there is none on All', async ({ page }) => {
			const view = await open(page);
			const start = startOf(view);
			const presets = page.getByRole('menu', { name: 'Date presets' });
			const preset = presets.getByRole('menuitem', { name: 'Perihelion Date' });
			const openPresets = async () => {
				await start.getByRole('button', { name: 'Date presets' }).click();
				await expect(presets.getByRole('menuitem', { name: 'Today' })).toBeVisible();
			};
			await openPresets();
			await preset.click();
			await expect(start.getByRole('button').first()).toHaveText('03.11.2026. 06:00:00');
			await chooseComet(view, '1P/Halley');
			await openPresets();
			await preset.click();
			await expect(start.getByRole('button').first()).toHaveText('01.08.2061. 12:31:23');
			await chooseAll(view);
			await openPresets();
			await expect(preset).toHaveCount(0);
			await page.keyboard.press('Escape');
			await oneOf(view).click();
			await openPresets();
			await expect(preset).toHaveCount(1);
		});

		test('an import that changes the chosen comet keeps it, and a result\'s settings find it again', async ({ page }) => {
			await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: MERGE_NEW }));
			const view = await open(page);
			await chooseComet(view, '2P/Encke');
			await switcherOf(view).hover();
			await expect(switcherOf(view)).toHaveAttribute('title', /^2P\/Encke\n[^]*\nq: 0\.338603 AU\n/);
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(tabsOf(view)).toHaveText(['Settings', `${title} - 2P/Encke`]);
			await tabsOf(view).first().click();

			// 21P comes in, and 2P's perihelion distance changes
			await page.locator('.shell-nav a[href="#/update"]').click();
			const dialog = page.getByRole('dialog', { name: 'Update' });
			await dialog.getByRole('button', { name: 'Download' }).click();
			await dialog.getByRole('button', { name: 'Import' }).click();
			await expect(dialog).toHaveCount(0);
			await expect(allOf(view)).toHaveText('All 35');
			await expect(switcherOf(view)).toHaveText('2P/Encke');
			await expect(switcherOf(view)).toHaveAttribute('title', /^2P\/Encke\n[^]*\nq: 0\.338700 AU\n/);

			// the result's settings hold 2P as it was, and it is found again as they come back
			await chooseComet(view, '12P/Pons-Brooks');
			await tabsOf(view).nth(1).click();
			await view.getByRole('button', { name: 'Edit settings' }).click();
			await expect(view.getByText(`Editing ${title} - 2P/Encke`)).toBeVisible();
			await expect(switcherOf(view)).toHaveText('2P/Encke');
			await expect(switcherOf(view)).toHaveAttribute('title', /^2P\/Encke\n[^]*\nq: 0\.338700 AU\n/);
		});
	});
}
