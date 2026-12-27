// Every view in both themes, at desktop and phone size, over the sample collection with the clock
// held at the vectors' instant; and the empty database, the Orbital elements tab, the filters panel,
// the Update preview, the import result browser, the Ephemeris and Graph views' errors and a result,
// and the Orbit viewer with a marked comet, the grid and the axes, and with Find. Then the Orbit
// viewer's canvas alone, which is the same in both themes, once in each size: the orbits' colours, the
// markers and the axes, the planets hidden by the zoom, the grid fading, the comets' looks and labels,
// and the weak colour. Written to test-results/screenshots/.
import { readFileSync } from 'node:fs';
import { OPENING_CAMERA } from '../../app/js/core/orbit/camera.js';
import { expect, seed, test, VIEWS } from './fixtures.js';
import { canvasBox, checkbox, comboOf, open, panelOf, viewOf } from './orbit-page.js';

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const MERGE = JSON.parse(vector('import-merge.json'));
const SAMPLE = vector(MERGE.oldFile);
const MPC_URL = 'https://minorplanetcenter.net/iau/Ephemerides/Comets/Soft00Cmt.txt';
/** the vectors' clock; no timer runs, so the live block stays at this second */
const NOW = new Date('2026-10-18T12:00:00Z');
/** two days before NOW, within the update interval, so start-up asks nothing */
const LAST_UPDATE = '2026-10-16T09:30:00.000Z';
const SIZES = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

/** @param {import('@playwright/test').Page} page */
const databaseOf = page => page.locator('[data-view="database"]');

for (const theme of /** @type {const} */ (['light', 'dark'])) {
	for (const [size, viewport] of Object.entries(SIZES)) {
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
			await seed(page, { database: SAMPLE, settings: { lastUpdateDate: LAST_UPDATE } });
			await expect(databaseOf(page).getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
			await expect(databaseOf(page).locator('.live-ephemeris dd')).toHaveCount(8);
		}

		/**
		 * @param {import('@playwright/test').Page} page
		 * @param {string} name
		 */
		const shot = (page, name) => page.screenshot({ path: `test-results/screenshots/${name}-${theme}-${size}.png` });

		test(`views, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await page.goto('./');
			await expect(databaseOf(page).getByText('The database is empty.')).toBeVisible();
			await shot(page, 'database-empty');
			await seedSample(page);
			for (const [key] of VIEWS) {
				await page.goto(`./#/${key}`);
				await page.locator(`[data-view="${key}"]`).waitFor();
				await shot(page, key);
			}
		});

		test(`the Database view's elements and filters, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			const view = databaseOf(page);
			await view.getByRole('tab', { name: 'Orbital elements' }).click();
			await expect(view.getByRole('tabpanel').locator('dd[data-key="T"]')).toHaveText('2061-08-01.5218');
			await shot(page, 'database-elements');
			// a row that filters, and a row checked without a value, which shows its error
			await view.getByRole('button', { name: 'Filters' }).click();
			const panel = view.getByRole('form', { name: 'Filters' });
			await panel.getByRole('group', { name: 'Filter 3', exact: true }).getByRole('textbox', { name: 'Value' }).pressSequentially('1');
			await panel.getByRole('group', { name: 'Filter 4', exact: true }).getByRole('checkbox', { name: 'Active' }).check();
			await expect(panel.getByRole('alert')).toHaveText('Please enter value for "Current magnitude"');
			await expect(view.getByRole('heading', { level: 1 })).toHaveText(/^Database \(\d+\/34 comets\)$/);
			await shot(page, 'database-filters');
		});

		test(`the Ephemeris view's errors and a result, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			await page.goto('./#/ephemeris');
			const view = page.locator('[data-view="ephemeris"]');
			await expect(view.getByRole('combobox', { name: 'Comet' }).getByRole('option')).toHaveCount(35);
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
		});

		test(`the Graph view's errors and a result, ${theme}, ${size}`, async ({ page }) => {
			await prepare(page);
			await seedSample(page);
			await page.goto('./#/graph');
			const view = page.locator('[data-view="graph"]');
			await expect(view.getByRole('combobox', { name: 'Comet' }).getByRole('option')).toHaveCount(35);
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
			await view.getByRole('combobox', { name: 'Comet' }).selectOption({ label: '12P/Pons-Brooks' });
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

test.describe('the Orbit viewer\'s scene', () => {
	// at twice the pixels, the sizes and the colours of the dots can be told apart
	test.use({ deviceScaleFactor: 2 });

	for (const [size, viewport] of Object.entries(SIZES)) {
		/** the viewer open with its Display panel @param {import('@playwright/test').Page} page */
		async function openViewer(page) {
			await page.setViewportSize(viewport);
			await open(page);
			await viewOf(page).getByText('Display', { exact: true }).click();
		}

		/**
		 * @param {import('@playwright/test').Page} page
		 * @param {string} date `YYYY-MM-DD`, which the scene is at from 00:00 UTC
		 */
		async function setDate(page, date) {
			await panelOf(page, 'Date').getByRole('button').first().click();
			const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
			await editor.getByRole('textbox', { name: 'JD' }).fill(String(Date.parse(date) / 86_400_000 + 2440587.5));
			await editor.getByRole('button', { name: 'OK' }).click();
			await expect(panelOf(page, 'Date').getByRole('button').first()).toHaveText(`${date.split('-').toReversed().join('.')}. 00:00:00`);
		}

		/** the comets' names alone, without the planets' @param {import('@playwright/test').Page} page */
		async function labelComets(page) {
			await panelOf(page, 'Display').getByRole('group', { name: 'Labels' }).getByRole('button', { name: 'None' }).click();
			await checkbox(page, 'Display', 'Label Comets').check();
		}

		/**
		 * the canvas alone, as wide as the view, from the camera the viewer opens with but for what is given
		 * @param {import('@playwright/test').Page} page
		 * @param {string} name
		 * @param {{ tilt?: number, zoom?: number }} camera
		 */
		async function shot(page, name, { tilt = OPENING_CAMERA.v, zoom = OPENING_CAMERA.zoom }) {
			const canvas = viewOf(page).getByRole('img', { name: 'Orbit viewer' });
			await viewOf(page).getByRole('button', { name: 'Toolbox' }).click();
			// without a move it would be a click, which clears the selection
			if (tilt !== OPENING_CAMERA.v) {
				const { x, y } = await canvasBox(page);
				await page.mouse.move(x + 100, y + 100);
				await page.mouse.down();
				await page.mouse.move(x + 100, y + 100 - (tilt - OPENING_CAMERA.v) / 0.4);
				await page.mouse.up();
			}
			// by script: at twice the pixels, Chromium halves what the test's own wheel turns
			await canvas.dispatchEvent('wheel', { deltaY: -100 * Math.log(zoom / OPENING_CAMERA.zoom) / Math.log(1.15) });
			await canvas.screenshot({ path: `test-results/screenshots/${name}-${size}.png` });
		}

		test(`the orbits' two colours, the markers, and the axes with their labels, ${size}`, async ({ page }) => {
			await openViewer(page);
			await setDate(page, '2023-02-01');
			await comboOf(page).selectOption({ label: '2P/Encke' });
			await panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true }).click();
			await comboOf(page).selectOption({ label: 'C/2022 E3 (ZTF)' });
			await checkbox(page, 'Misc.', 'Show axes').check();
			await checkbox(page, 'Misc.', 'Show axes labels').check();
			// and the grid, which does not fade, since all of it is in the picture
			await panelOf(page, 'Misc.').getByRole('textbox', { name: 'Extent' }).fill('4');
			await panelOf(page, 'Misc.').getByRole('textbox', { name: 'Extent' }).press('Enter');
			await shot(page, 'orbit-ecliptic', { zoom: 120 });
		});

		test(`the outer planets alone, zoomed out, ${size}`, async ({ page }) => {
			await openViewer(page);
			for (const planet of ['Saturn', 'Uranus', 'Neptune']) await checkbox(page, 'Display', `Orbit ${planet}`).check();
			for (const name of ['Orbit', 'Label', 'Marker']) await checkbox(page, 'Comet', name).uncheck();
			await shot(page, 'orbit-zoomed-out', { tilt: 50, zoom: 9 });
		});

		test(`the grid fading near the ecliptic, ${size}`, async ({ page }) => {
			await openViewer(page);
			await checkbox(page, 'Misc.', 'Show grid').check();
			await shot(page, 'orbit-grid-fading', { tilt: 80, zoom: 200 });
		});

		// one of them at magnitude -1.66, and one at 4.49
		for (const [date, comet] of [['1997-04-01', 'C/1995 O1 (Hale-Bopp)'], ['1986-02-09', '1P/Halley']]) {
			test(`the comets' sizes and colours, with their labels, ${date}, ${size}`, async ({ page }) => {
				await openViewer(page);
				await setDate(page, date);
				await labelComets(page);
				await comboOf(page).selectOption({ label: comet });
				await shot(page, `orbit-magnitudes-${date.slice(0, 4)}`, { zoom: 200 });
			});
		}

		test(`the comets more than 5 AU from the Sun in the weak colour, one of them marked, ${size}`, async ({ page }) => {
			await openViewer(page);
			await labelComets(page);
			await comboOf(page).selectOption({ label: '29P/Schwassmann-Wachmann' });
			await panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true }).click();
			await panelOf(page, 'Filter on date').getByRole('textbox', { name: 'Distance from Sun ≤' }).fill('5');
			await shot(page, 'orbit-weak-color', { zoom: 75 });
		});
	}
});
