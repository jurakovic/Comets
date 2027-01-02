// Every view in both themes, at desktop and phone size, over the sample collection seen from Zagreb with
// the clock held at the vectors' instant; and the empty database, the Orbital elements and Orbit tabs,
// where the details have tabs, the Columns menu, a search, the filters' chips with one's editor, the Update
// preview, the import result browser, the Ephemeris and Graph views' errors and a result, the comet bar over
// the Ephemeris view with its switcher open and on All, and the Orbit viewer with a marked comet, the grid and
// the axes, and with Find. The Database view, with its tabs, its menu, its search and its filters, is in two
// more sizes. Then the Orbit viewer's canvas alone, which is the same in both themes, once in each size, with
// each scene of orbit-scenes.js. Written to test-results/screenshots/.
import { readFileSync } from 'node:fs';
import { chooseAll, chooseComet, findOf, optionsOf, switcherOf } from './comet-bar-page.js';
import { addButton, addFilter, editorOf } from './database-page.js';
import { expect, seed, SIZES, test, VIEWS } from './fixtures.js';
import { openScene, SCENES } from './orbit-scenes.js';

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const MERGE = JSON.parse(vector('import-merge.json'));
const SAMPLE = vector(MERGE.oldFile);
const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
/** the vectors' clock; no timer runs, so the live block stays at this second */
const NOW = new Date('2026-10-18T12:00:00Z');
/** two days before NOW, within the update interval, so start-up asks nothing */
const LAST_UPDATE = '2026-10-16T09:30:00.000Z';
/** a location set, so that the comet table has its altitudes */
const ZAGREB = { name: 'Zagreb', latitude: 45.815, longitude: 15.9819 };

/** the Database view's other sizes, CSS pixels: a wide window, and its tabs beside the table */
const DATABASE_SIZES = { wide: { width: 1920, height: 1080 }, tablet: { width: 800, height: 1100 } };

/** @param {import('@playwright/test').Page} page */
const databaseOf = page => page.locator('[data-view="database"]');

for (const theme of /** @type {const} */ (['light', 'dark'])) {
	for (const [size, viewport] of Object.entries({ ...SIZES, ...DATABASE_SIZES })) {
		/**
		 * the page in this theme and size, with the clock held at NOW
		 * @param {import('@playwright/test').Page} page
		 */
		async function prepare(page) {
			await page.emulateMedia({ colorScheme: theme });
			await page.setViewportSize(viewport);
			// installed a minute before: the fake clock runs in real time until paused, so pausing at
			// the instant it was installed at may be a step back, which fails
			await page.clock.install({ time: new Date(NOW.getTime() - 60_000) });
			await page.clock.pauseAt(NOW);
		}

		/**
		 * the sample collection stored, then loaded into the Database view
		 * @param {import('@playwright/test').Page} page
		 */
		async function seedSample(page) {
			await seed(page, { database: SAMPLE, settings: { lastUpdateDate: LAST_UPDATE, location: ZAGREB } });
			await expect(databaseOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
			await expect(databaseOf(page).locator('.live-ephemeris dd')).toHaveCount(8);
		}

		/**
		 * @param {import('@playwright/test').Page} page
		 * @param {string} name
		 */
		const shot = (page, name) => page.screenshot({ path: `test-results/screenshots/${name}-${theme}-${size}.png` });

		test(`the Database view's details, orbit, search and filters, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			const view = databaseOf(page);
			await shot(page, 'database');
			const columnsButton = view.getByRole('button', { name: 'Columns' });
			if (await columnsButton.isVisible()) {
				await columnsButton.click();
				await expect(page.getByRole('menu', { name: 'Columns' }).getByRole('menuitem', { name: 'Default' })).toBeVisible();
				await shot(page, 'database-columns');
				await page.keyboard.press('Escape');
			}
			const elementsTab = view.getByRole('tab', { name: 'Orbital elements' });
			if (await elementsTab.isVisible()) {
				await elementsTab.click();
				await expect(view.getByRole('tabpanel').locator('dd[data-key="T"]')).toHaveText('2026-11-03.2500');
				await shot(page, 'database-elements');
				await view.getByRole('tab', { name: 'Orbit', exact: true }).click();
				await view.getByRole('img', { name: 'Orbit' }).scrollIntoViewIfNeeded();
				await shot(page, 'database-orbit');
			}
			// the comets a search finds, without the one in the details
			const search = view.getByRole('combobox', { name: 'Find a comet' });
			await search.pressSequentially('atlas');
			await search.scrollIntoViewIfNeeded();
			await shot(page, 'database-search');
			await search.press('Escape');
			// a filter of each kind, the last one in its editor
			await addFilter(page, 'Perihelion distance', '1');
			await addFilter(page, 'Full name', 'c/');
			await addButton(page).click();
			await editorOf(page).getByRole('combobox', { name: 'Property' }).selectOption('Perihelion date');
			await expect(view.getByRole('heading', { level: 1 })).toHaveText(/^Database \(\d+\/34 comets\)$/);
			await shot(page, 'database-filters');
		});

		if (!(size in SIZES)) continue;

		test(`the other views, and the empty database, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await page.goto('./');
			await expect(databaseOf(page).getByText('The database is empty.')).toBeVisible();
			await shot(page, 'database-empty');
			await seedSample(page);
			for (const [key] of VIEWS.filter(([key]) => key !== 'database')) {
				await page.goto(`./#/${key}`);
				await page.locator(`[data-view="${key}"]`).waitFor();
				await shot(page, key);
			}
		});

		test(`the Ephemeris view's errors and a result, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			await page.goto('./#/ephemeris');
			const view = page.locator('[data-view="ephemeris"]');
			await expect(switcherOf(view)).toHaveText('C/2026 T99 (Parabola Test)');
			// a requirement checked without a value, and End before Start
			await view.getByRole('checkbox', { name: 'Max Sun distance' }).check();
			await view.getByRole('group', { name: 'End', exact: true }).getByRole('button', { name: 'Date presets' }).click();
			await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Subtract 1 year' }).click();
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(view.getByRole('alert')).toHaveCount(2);
			await shot(page, 'ephemeris-errors');
			await view.getByRole('checkbox', { name: 'Max Sun distance' }).uncheck();
			await view.getByRole('group', { name: 'End', exact: true }).getByRole('button', { name: 'Date presets' }).click();
			await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Default' }).click();
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(view.getByRole('tab', { name: 'Ephemeris - C/2026 T99 (Parabola Test)' })).toHaveAttribute('aria-selected', 'true');
			await shot(page, 'ephemeris-result');
			await switcherOf(view).click();
			await expect(optionsOf(view)).toHaveCount(34);
			await shot(page, 'ephemeris-switcher');
			await findOf(view).press('Escape');
			await chooseAll(view);
			await shot(page, 'ephemeris-all');
		});

		test(`the Graph view's errors and a result, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			await page.goto('./#/graph');
			const view = page.locator('[data-view="graph"]');
			await expect(switcherOf(view)).toHaveText('C/2026 T99 (Parabola Test)');
			// Minimum not below Maximum, and End before Start
			await view.getByRole('textbox', { name: 'Minimum' }).fill('12');
			await view.getByRole('group', { name: 'End', exact: true }).getByRole('button', { name: 'Date presets' }).click();
			await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Subtract 1 year' }).click();
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(view.getByRole('alert')).toHaveCount(2);
			await shot(page, 'graph-errors');
			await view.getByRole('textbox', { name: 'Minimum' }).fill('');
			await view.getByRole('group', { name: 'End', exact: true }).getByRole('button', { name: 'Date presets' }).click();
			await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: 'Default' }).click();
			// 12P's Sun distance from a year before its perihelion, with its line and the now line
			await chooseComet(view, '12P/Pons-Brooks');
			await view.getByRole('radio', { name: 'Sun distance' }).check();
			for (const preset of ['Perihelion Date', 'Subtract 1 year']) {
				await view.getByRole('group', { name: 'Start', exact: true }).getByRole('button', { name: 'Date presets' }).click();
				await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name: preset }).click();
			}
			await view.getByRole('button', { name: 'Calculate' }).click();
			await expect(view.getByRole('img', { name: 'Sun distance (AU), 12P/Pons-Brooks' })).toBeVisible();
			await shot(page, 'graph-result');
		});

		test(`the Orbit viewer with a marked comet, the grid and the axes, and with Find, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			await page.goto('./#/orbit');
			const view = page.locator('[data-view="orbit"]');
			await expect(view.getByRole('heading', { level: 1 })).toHaveText('Orbit Viewer - C/2026 T99 (Parabola Test) (34 comets)');
			await view.getByRole('button', { name: 'Mark', exact: true }).click();
			await view.getByRole('combobox', { name: 'Comet' }).selectOption({ label: '2P/Encke' });
			await view.getByRole('checkbox', { name: 'Show axes', exact: true }).check();
			await view.getByRole('checkbox', { name: 'Show axes labels' }).check();
			await view.getByRole('textbox', { name: 'Extent' }).fill('6');
			await view.getByRole('textbox', { name: 'Extent' }).press('Enter');
			// some comets in the weak colour, and the Display panel open
			await view.getByRole('textbox', { name: 'Distance from Sun ≤' }).fill('10');
			await view.getByText('Display', { exact: true }).click();
			await view.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
			await shot(page, 'orbit-toolbox');
			await view.getByRole('button', { name: 'Find comet' }).click();
			await page.getByRole('dialog', { name: 'Find comet' }).getByRole('combobox', { name: 'Name' }).pressSequentially('p');
			await shot(page, 'orbit-find');
		});

		test(`the Update preview and the import result browser, ${theme}, ${size}`, async ({ page }) => {
			await page.route(MPC_URL, route => route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: vector(MERGE.newFile) }));
			await prepare(page);
			await seedSample(page);
			await page.locator('.shell-nav a[href="#/update"]').click();
			const dialog = page.getByRole('dialog', { name: 'Update' });
			await dialog.getByRole('button', { name: 'Download' }).click();
			await expect(dialog.locator('.update-view__counts')).toHaveText('1, 1, 33; 35');
			await shot(page, 'update-preview');
			await dialog.getByRole('button', { name: 'View' }).click();
			const browser = page.getByRole('dialog', { name: /^Database/ });
			await expect(browser.getByRole('listbox', { name: 'Comets' }).getByRole('option')).toHaveCount(1);
			await expect(browser.locator('.live-ephemeris dd')).toHaveCount(8);
			await shot(page, 'update-result-browser');
		});
	}
}

test.describe('the Orbit viewer\'s scenes', () => {
	// at twice the pixels, the sizes and the colours of the dots can be told apart
	test.use({ deviceScaleFactor: 2 });

	for (const scene of SCENES) {
		for (const [size, viewport] of Object.entries(SIZES)) {
			test(`${scene.shows}, ${size}`, async ({ page }) => {
				const canvas = await openScene(page, scene, viewport);
				await canvas.screenshot({ path: `test-results/screenshots/${scene.name}-${size}.png` });
			});
		}
	}
});
