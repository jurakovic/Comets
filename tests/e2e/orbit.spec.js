// The Orbit viewer over the sample collection at the vectors' clock: how it opens, what each panel of
// the toolbox changes in the picture, the comets it shows (single and multiple mode, Filter, the sort,
// the marks), Find, the toolbox shown and hidden, the view following the database, and the comets its
// renderer is given; and over the whole MPC file, the picture as it opens and as it plays.
import { readVectorText } from '../helpers/vectors.js';
import { expect, holdDatabase, landDatabase, seed, test } from './fixtures.js';
import { BRIGHTEST, checkbox, comboOf, NOW, open, panelOf, SAMPLE_TEXT, shownOf, titleOf, viewOf } from './orbit-page.js';

/** the whole MPC database, 963 comets */
const FULL = readVectorText('import/full/Soft00Cmt.txt');

/** colours of the scene and its texts, `#RRGGBB` */
const COLOR = Object.freeze({
	marker: '#FF0000', marked: '#00BFFF', axis: '#FFFF00', grid: '#1E2864', planet: '#00FF00', planetName: '#32CD32',
	cometName: '#CD853F', highlight: '#FFD700', cometOrbit: '#FF6347', info: '#FFFFFF', faint: '#464646',
	weak: '#191946', sun: '#FFA500', planetOrbit: '#4682B4'
});

/**
 * how many pixels of the canvas, as the page shows it, are exactly each colour
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Record<keyof typeof COLOR, number>>}
 */
async function pixels(page) {
	const shown = await viewOf(page).getByRole('img', { name: 'Orbit viewer' }).screenshot();
	return page.evaluate(async ({ bytes, colors }) => {
		const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
		const context = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d'));
		context.drawImage(bitmap, 0, 0);
		const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
		const counts = new Map(Object.values(colors).map(color => [parseInt(color.slice(1), 16), 0]));
		for (let i = 0; i < data.length; i += 4) {
			const key = data[i] * 65536 + data[i + 1] * 256 + data[i + 2];
			const count = counts.get(key);
			if (count !== undefined) counts.set(key, count + 1);
		}
		return /** @type {any} */ (Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, counts.get(parseInt(color.slice(1), 16))])));
	}, { bytes: [...shown], colors: COLOR });
}

test('it opens on the whole list with the brightest comet selected, as the toolbox shows', async ({ page }) => {
	await open(page);
	await expect(titleOf(page)).toHaveText(`Orbit Viewer - ${BRIGHTEST} (34 comets)`);
	expect(await shownOf(page)).toBe(BRIGHTEST);
	for (const name of ['Orbit', 'Label', 'Marker']) await expect(checkbox(page, 'Comet', name)).toBeChecked();
	await expect(panelOf(page, 'Mode').getByRole('radio', { name: 'Multiple' })).toBeChecked();
	await expect(panelOf(page, 'Date').getByRole('button').first()).toHaveText('18.10.2026. 00:00:00');
	await expect(panelOf(page, 'Simulation').getByRole('combobox', { name: 'Step' })).toHaveValue('1 Day');
	for (const name of ['Play backward', 'Play forward']) await expect(panelOf(page, 'Simulation').getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');
	await expect(checkbox(page, 'Filter on date', 'Show in weak color')).toBeChecked();
	for (const name of ['Distance from Sun ≤', 'Distance from Earth ≤', 'Magnitude ≤']) await expect(checkbox(page, 'Filter on date', name)).not.toBeChecked();
	for (const name of ['Magnitude and distances', 'Date and Time']) await expect(checkbox(page, 'Info labels', name)).toBeChecked();
	for (const name of ['Show axes', 'Show axes labels', 'Show grid']) await expect(checkbox(page, 'Misc.', name)).not.toBeChecked();
	await expect(panelOf(page, 'Misc.').getByRole('textbox', { name: 'Extent' })).toHaveValue('150');
	await expect(panelOf(page, 'Misc.').getByRole('button')).toHaveText(['Save image', 'Save as JPEG']);

	// Display starts collapsed, the others open
	await expect(panelOf(page, 'Display')).toBeHidden();
	await viewOf(page).getByText('Display', { exact: true }).click();
	const display = panelOf(page, 'Display');
	/** @param {string} row */
	const on = async row => (await display.getByRole('checkbox', { name: new RegExp(`^${row} `), checked: true }).all()).length;
	expect([await on('Orbit'), await on('Label')]).toEqual([5, 8]);
	await expect(display.getByRole('checkbox')).toHaveCount(18);
	await expect(display.getByRole('radio')).toHaveCount(10);
	await expect(display.getByRole('radio', { name: 'Center Sun' })).toBeChecked();

	const seen = await pixels(page);
	for (const name of /** @type {const} */ (['sun', 'planet', 'planetOrbit', 'planetName', 'cometOrbit', 'cometName', 'marker', 'info'])) {
		expect(seen[name], name).toBeGreaterThan(0);
	}
	expect(seen).toMatchObject({ marked: 0, axis: 0, grid: 0, highlight: 0, weak: 0 });
});

test('the Comet panel: another comet, its Orbit, Label and Marker, and the marks', async ({ page }) => {
	await open(page);
	// one near the Sun, in sight on a phone too
	await comboOf(page).selectOption({ label: '2P/Encke' });
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 2P/Encke (34 comets)');
	for (const [name, color] of /** @type {const} */ ([['Orbit', 'cometOrbit'], ['Label', 'cometName'], ['Marker', 'marker']])) {
		const before = await pixels(page);
		expect(before[color], name).toBeGreaterThan(0);
		await checkbox(page, 'Comet', name).uncheck();
		expect((await pixels(page))[color], name).toBe(0);
		await checkbox(page, 'Comet', name).check();
		expect(await pixels(page), name).toEqual(before);
	}

	const mark = panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true });
	const clear = panelOf(page, 'Comet').getByRole('button', { name: 'Clear marks' });
	await expect(mark).toHaveAttribute('aria-pressed', 'false');
	await expect(clear).toBeDisabled();
	await mark.click();
	await expect(mark).toHaveAttribute('aria-pressed', 'true');
	expect(await pixels(page)).toMatchObject({ marker: 0, highlight: 0 });
	// another comet selected beside the marked one
	await comboOf(page).selectOption({ label: BRIGHTEST });
	await expect(mark).toHaveAttribute('aria-pressed', 'false');
	const both = await pixels(page);
	for (const name of /** @type {const} */ (['marker', 'marked', 'highlight', 'cometOrbit'])) expect(both[name], name).toBeGreaterThan(0);
	await clear.click();
	await expect(clear).toBeDisabled();
	expect(await pixels(page)).toMatchObject({ marked: 0, highlight: 0 });
});

test('Single shows the selected comet alone and has no marks; Multiple loads the list again', async ({ page }) => {
	await open(page);
	const mark = panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true });
	await mark.click();
	await panelOf(page, 'Mode').getByRole('radio', { name: 'Single' }).check();
	await expect(titleOf(page)).toHaveText(`Orbit Viewer - ${BRIGHTEST}`);
	await expect(mark).toBeDisabled();
	await expect(mark).toHaveAttribute('aria-pressed', 'false');
	await expect(comboOf(page).getByRole('option')).toHaveCount(34);
	await comboOf(page).selectOption({ label: '1P/Halley' });
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 1P/Halley');
	await panelOf(page, 'Mode').getByRole('radio', { name: 'Multiple' }).check();
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 1P/Halley (34 comets)');
	expect(await pixels(page)).toMatchObject({ marked: 0 });
});

test('the Display panel: each orbit and label, a whole row, All and Default, and the centre', async ({ page }) => {
	await open(page);
	await viewOf(page).getByText('Display', { exact: true }).click();
	const display = panelOf(page, 'Display');
	const orbits = display.getByRole('group', { name: 'Orbits' });
	const labels = display.getByRole('group', { name: 'Labels' });
	const before = await pixels(page);
	/** @param {'Orbit' | 'Label'} row */
	const on = async row => (await display.getByRole('checkbox', { name: new RegExp(`^${row} `), checked: true }).all()).length;

	await orbits.getByRole('button', { name: 'None' }).click();
	await labels.getByRole('button', { name: 'None' }).click();
	expect([await on('Orbit'), await on('Label')]).toEqual([0, 0]);
	expect(await pixels(page)).toMatchObject({ planetOrbit: 0, planetName: 0 });
	await display.getByRole('checkbox', { name: 'Orbit Jupiter' }).check();
	await display.getByRole('checkbox', { name: 'Label Earth' }).check();
	const some = await pixels(page);
	expect(some.planetOrbit).toBeGreaterThan(0);
	expect(some.planetOrbit).toBeLessThan(before.planetOrbit);
	expect(some.planetName).toBeGreaterThan(0);
	expect(some.planetName).toBeLessThan(before.planetName);

	// the comets' too, among which the selected one's orbit stands out
	await display.getByRole('button', { name: 'All', exact: true }).last().click();
	expect([await on('Orbit'), await on('Label')]).toEqual([9, 9]);
	expect((await pixels(page)).highlight).toBeGreaterThan(0);

	await display.getByRole('radio', { name: 'Center Earth' }).check();
	await display.getByRole('button', { name: 'Default' }).click();
	await expect(display.getByRole('radio', { name: 'Center Sun' })).toBeChecked();
	expect(await pixels(page)).toEqual(before);
	await orbits.getByRole('button', { name: 'All' }).click();
	await labels.getByRole('button', { name: 'All' }).click();
	expect([await on('Orbit'), await on('Label')]).toEqual([9, 9]);
});

test('the date: the presets, the selected comet\'s perihelion, and the date range', async ({ page }) => {
	await open(page);
	const date = panelOf(page, 'Date');
	const button = date.getByRole('button').first();
	const preset = async (/** @type {string} */ name) => {
		await date.getByRole('button', { name: 'Date presets' }).click();
		await page.getByRole('menu', { name: 'Date presets' }).getByRole('menuitem', { name, exact: true }).click();
	};
	const before = await viewOf(page).getByRole('img', { name: 'Orbit viewer' }).screenshot();
	await preset('Add 1 year');
	await expect(button).toHaveText('18.10.2027. 00:00:00');
	expect((await viewOf(page).getByRole('img', { name: 'Orbit viewer' }).screenshot()).equals(before)).toBe(false);
	await comboOf(page).selectOption({ label: '1P/Halley' });
	await preset('Perihelion Date');
	await expect(button).toHaveText('01.08.2061. 12:31:23');
	// 146 BC, before the range
	await comboOf(page).selectOption({ label: 'C/-146 P1' });
	await preset('Perihelion Date');
	await expect(button).toHaveText('01.01.1700. 00:00:00');
	await preset('Subtract 1 year');
	await expect(button).toHaveText('01.01.1700. 00:00:00');
});

test('Filter on date: typing checks a limit, emptying it unchecks it, and unchecking keeps the text', async ({ page }) => {
	await open(page);
	const limit = (/** @type {string} */ name) => panelOf(page, 'Filter on date').getByRole('textbox', { name });
	const none = await pixels(page);
	await limit('Distance from Sun ≤').pressSequentially('5');
	await expect(checkbox(page, 'Filter on date', 'Distance from Sun ≤')).toBeChecked();
	const weak = (await pixels(page)).weak;
	expect(weak).toBeGreaterThan(0);
	await checkbox(page, 'Filter on date', 'Show in weak color').uncheck();
	expect((await pixels(page)).weak).toBe(0);
	await checkbox(page, 'Filter on date', 'Show in weak color').check();
	await checkbox(page, 'Filter on date', 'Distance from Sun ≤').uncheck();
	await expect(limit('Distance from Sun ≤')).toHaveValue('5');
	expect(await pixels(page)).toEqual(none);
	await checkbox(page, 'Filter on date', 'Distance from Sun ≤').check();
	expect((await pixels(page)).weak).toBe(weak);
	await limit('Distance from Sun ≤').fill('');
	await expect(checkbox(page, 'Filter on date', 'Distance from Sun ≤')).not.toBeChecked();
	expect(await pixels(page)).toEqual(none);

	// the ranges, beyond which typing is refused
	await limit('Distance from Earth ≤').pressSequentially('100.999');
	await expect(limit('Distance from Earth ≤')).toHaveValue('10.99');
	await limit('Magnitude ≤').pressSequentially('-20.5');
	await expect(limit('Magnitude ≤')).toHaveValue('-20.');
	await expect(checkbox(page, 'Filter on date', 'Magnitude ≤')).toBeChecked();
});

test('the info labels, the axes with their labels, and the grid with its extent', async ({ page }) => {
	await open(page);
	const info = (await pixels(page)).info;
	await checkbox(page, 'Info labels', 'Magnitude and distances').uncheck();
	const date = (await pixels(page)).info;
	expect(date).toBeLessThan(info);
	await checkbox(page, 'Info labels', 'Date and Time').uncheck();
	const name = (await pixels(page)).info;
	expect(name).toBeLessThan(date);
	expect(name).toBeGreaterThan(0);

	const labels = checkbox(page, 'Misc.', 'Show axes labels');
	await expect(labels).toBeDisabled();
	await checkbox(page, 'Misc.', 'Show axes').check();
	expect((await pixels(page)).axis).toBeGreaterThan(0);
	await labels.check();
	await checkbox(page, 'Misc.', 'Show axes').uncheck();
	await expect(labels).toBeDisabled();
	await expect(labels).toBeChecked();
	expect(await pixels(page)).toMatchObject({ axis: 0, grid: 0 });

	const grid = checkbox(page, 'Misc.', 'Show grid');
	const extent = panelOf(page, 'Misc.').getByRole('textbox', { name: 'Extent' });
	// passed through, or the same again: no grid
	await extent.click();
	await extent.press('Enter');
	await extent.blur();
	await expect(grid).not.toBeChecked();
	await extent.fill('6');
	await expect(grid).not.toBeChecked();
	await extent.press('Enter');
	await expect(grid).toBeChecked();
	const small = (await pixels(page)).grid;
	expect(small).toBeGreaterThan(0);
	// on losing the focus too, and at most 150
	await extent.fill('900');
	await expect(extent).toHaveAttribute('aria-invalid', 'true');
	await extent.blur();
	await expect(extent).toHaveValue('150');
	await expect(extent).not.toHaveAttribute('aria-invalid');
	expect((await pixels(page)).grid).not.toBe(small);
	await grid.uncheck();
	for (const ignored of ['0', '', '150']) {
		await extent.fill(ignored);
		await extent.press('Enter');
		await expect(extent).toHaveValue('150');
		await expect(grid).not.toBeChecked();
	}
	// what is typed stays while something else changes
	await extent.fill('30');
	await checkbox(page, 'Misc.', 'Show axes').evaluate(box => /** @type {HTMLInputElement} */ (box).click());
	await expect(extent).toHaveValue('30');
});

test('Filter replaces the viewer\'s list, not the app-wide selection, and keeps the comet and the centre', async ({ page }) => {
	await open(page);
	await comboOf(page).selectOption({ label: '1P/Halley' });
	await panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true }).click();
	await viewOf(page).getByText('Display', { exact: true }).click();
	await panelOf(page, 'Display').getByRole('radio', { name: 'Center Comets' }).check();
	const centred = await pixels(page);
	expect(centred.cometName).toBeGreaterThan(0);
	const filter = panelOf(page, 'Comet').getByRole('button', { name: 'Filter' });
	await filter.click();
	const dialog = page.getByRole('dialog', { name: /^Database/ });
	await expect(dialog).toHaveAccessibleName('Database (34 comets)');
	const name = dialog.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' });
	// a list without the comet on the way to one with it
	await name.fill('pons');
	await expect(dialog).toHaveAccessibleName(/^Database \(\d+\/34 comets\)$/);
	await expect(titleOf(page)).toHaveText(/^Orbit Viewer - 12P\/Pons-Brooks/);
	await name.fill('halley');
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 1P/Halley');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(filter).toBeFocused();
	await expect(comboOf(page).getByRole('option')).toHaveCount(1);
	await expect(panelOf(page, 'Comet').getByRole('button', { name: 'Clear marks' })).toBeDisabled();
	// the camera is still on it, far from the Sun
	expect((await pixels(page)).cometName).toBe(centred.cometName);

	// from the viewer's own filters
	await filter.click();
	await expect(name).toHaveValue('halley');
	await name.fill('no such comet');
	await expect(titleOf(page)).toHaveText('Orbit Viewer');
	await expect(comboOf(page)).toBeDisabled();
	await name.fill('');
	await page.keyboard.press('Escape');
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 1P/Halley (34 comets)');
	await page.goto('./#/database');
	await expect(page.locator('[data-view="database"]').getByRole('heading', { level: 1 })).toHaveText('Database (34 comets)');
});

test('Sort by sorts the viewer\'s list, not the app-wide selection, and keeps the comet, the marks and the centre', async ({ page }) => {
	await open(page);
	const byDesignation = await comboOf(page).getByRole('option').allTextContents();
	await comboOf(page).selectOption({ label: '2P/Encke' });
	await panelOf(page, 'Comet').getByRole('button', { name: 'Mark', exact: true }).click();
	await comboOf(page).selectOption({ label: BRIGHTEST });
	await viewOf(page).getByText('Display', { exact: true }).click();
	await panelOf(page, 'Display').getByRole('radio', { name: 'Center Comets' }).check();
	const before = await pixels(page);
	expect(before.marked).toBeGreaterThan(0);

	const sort = panelOf(page, 'Comet').getByRole('button', { name: 'Sort by' });
	const menu = page.getByRole('menu', { name: 'Sort by' });
	await sort.click();
	await expect(menu.getByRole('menuitemradio', { name: 'Designation' })).toHaveAttribute('aria-checked', 'true');
	await menu.getByRole('menuitemradio', { name: 'Descending' }).click();
	await expect(comboOf(page).getByRole('option')).toHaveText(byDesignation.toReversed());
	expect(await shownOf(page)).toBe(BRIGHTEST);
	// all but the comets' names, which are drawn over each other in the list's order
	expect({ ...await pixels(page), cometName: before.cometName }).toEqual(before);

	// the list Filter gives is in the viewer's own sort
	await panelOf(page, 'Comet').getByRole('button', { name: 'Filter' }).click();
	const dialog = page.getByRole('dialog', { name: /^Database/ });
	await dialog.getByRole('group', { name: 'Filter 1', exact: true }).getByRole('textbox', { name: 'Value' }).fill('p/');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(comboOf(page).getByRole('option')).toHaveText(byDesignation.filter(full => full.toLowerCase().includes('p/')).toReversed());

	// a menu open over the view closes with it
	await sort.click();
	await expect(menu).toBeVisible();
	await page.goto('./#/database');
	await expect(menu).toBeHidden();
	await expect(page.locator('[data-view="database"]').getByRole('option')).toHaveText(byDesignation);
});

test('Find filters the viewer\'s comets as a name is typed, and selects the one the list is on at once', async ({ page }) => {
	await open(page);
	const button = viewOf(page).getByRole('button', { name: 'Find comet' });
	await button.click();
	const dialog = page.getByRole('dialog', { name: 'Find comet' });
	const field = dialog.getByRole('combobox', { name: 'Name' });
	const list = dialog.getByRole('listbox', { name: 'Comets' });
	await expect(field).toBeFocused();
	// over the canvas' corner and within its width, on the comet selected
	const [box, canvas] = await Promise.all([dialog.boundingBox(), viewOf(page).getByRole('img', { name: 'Orbit viewer' }).boundingBox()]);
	expect([Math.round((box?.x ?? 0) - (canvas?.x ?? 0)), Math.round((box?.y ?? 0) - (canvas?.y ?? 0))]).toEqual([7, 7]);
	expect(Math.round((canvas?.x ?? 0) + (canvas?.width ?? 0) - (box?.x ?? 0) - (box?.width ?? 0))).toBeGreaterThanOrEqual(7);
	await expect(list.getByRole('option')).toHaveCount(34);
	const on = list.getByRole('option', { selected: true });
	await expect(on).toHaveText(BRIGHTEST);
	await expect(on).toBeInViewport();
	await field.press('ArrowUp');
	await expect(on).toHaveText('A/2025 S2');
	await expect(titleOf(page)).toHaveText('Orbit Viewer - A/2025 S2 (34 comets)');
	expect(await field.getAttribute('aria-activedescendant')).toBe(await on.getAttribute('id'));

	await field.pressSequentially('p-b');
	await expect(list.getByRole('option')).toHaveText(['73P-BT/Schwassmann-Wachmann', '96P-B/Machholz']);
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 73P-BT/Schwassmann-Wachmann (34 comets)');
	await field.press('ArrowDown');
	await field.press('ArrowDown');
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 96P-B/Machholz (34 comets)');
	// Home is the text's
	await field.press('Home');
	await field.pressSequentially('96');
	await expect(field).toHaveValue('96p-b');
	await field.press('Enter');
	await expect(dialog).toHaveCount(0);
	await expect(button).toBeFocused();
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 96P-B/Machholz (34 comets)');

	// none found selects none; a click selects, with the focus still in the field, and a double click closes
	await button.click();
	await field.fill('no such comet');
	await expect(list.getByRole('option')).toHaveCount(0);
	await expect(titleOf(page)).toHaveText('Orbit Viewer (34 comets)');
	await field.fill('');
	await list.getByRole('option', { name: '2P/Encke' }).click();
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 2P/Encke (34 comets)');
	await expect(field).toBeFocused();
	await list.getByRole('option', { name: '12P/Pons-Brooks' }).dblclick();
	await expect(dialog).toHaveCount(0);
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 12P/Pons-Brooks (34 comets)');
	expect(await shownOf(page)).toBe('12P/Pons-Brooks');

	await button.click();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await button.click();
	await dialog.getByRole('button', { name: 'Close' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 12P/Pons-Brooks (34 comets)');
});

test('Find lists the whole list in single mode, by designation, and closes as another view shows', async ({ page }) => {
	await page.clock.setFixedTime(NOW);
	await seed(page, { database: SAMPLE_TEXT });
	const database = page.locator('[data-view="database"]');
	await expect(database.getByRole('option')).toHaveCount(34);
	const byDesignation = await database.getByRole('option').allTextContents();
	await database.getByRole('button', { name: 'Sort by' }).click();
	await page.getByRole('menu', { name: 'Sort by' }).getByRole('menuitemradio', { name: 'Perihelion distance', exact: true }).click();
	const byDistance = await database.getByRole('option').allTextContents();
	expect(byDistance).not.toEqual(byDesignation);

	// the viewer opens with the app-wide sort, which Find does not go by
	await page.goto('./#/orbit');
	await expect(comboOf(page).getByRole('option')).toHaveText(byDistance);
	await panelOf(page, 'Mode').getByRole('radio', { name: 'Single' }).check();
	await viewOf(page).getByRole('button', { name: 'Find comet' }).click();
	const dialog = page.getByRole('dialog', { name: 'Find comet' });
	await expect(dialog.getByRole('option')).toHaveText(byDesignation);
	await dialog.getByRole('combobox', { name: 'Name' }).pressSequentially('halley');
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 1P/Halley');
	await page.goto('./#/help');
	await expect(dialog).toHaveCount(0);
});

test('in a low window Find is wholly in it, moved up, then with a lower list', async ({ page }) => {
	await page.setViewportSize({ width: 640, height: 360 });
	await open(page);
	await viewOf(page).getByRole('button', { name: 'Find comet' }).click();
	const dialog = page.getByRole('dialog', { name: 'Find comet' });
	const list = dialog.getByRole('listbox', { name: 'Comets' });
	const close = dialog.getByRole('button', { name: 'Close' });
	/** the dialog's place in the window, and the list's height */
	const measure = async () => {
		const [box, height] = [await dialog.boundingBox(), (await list.boundingBox())?.height ?? 0];
		return { top: box?.y ?? NaN, bottom: (box?.y ?? NaN) + (box?.height ?? NaN), list: height };
	};
	const low = await measure();
	expect(low.top).toBeGreaterThanOrEqual(7);
	expect(low.bottom).toBeLessThanOrEqual(360 - 7);
	expect(low.list).toBe(180);
	await expect(close).toBeInViewport({ ratio: 1 });

	// lower still while it is open, as a phone turned on its side
	await page.setViewportSize({ width: 640, height: 250 });
	await expect.poll(async () => (await measure()).bottom).toBeLessThanOrEqual(250 - 7);
	const lower = await measure();
	expect(lower.top).toBe(7);
	expect(lower.list).toBeGreaterThan(60);
	expect(lower.list).toBeLessThan(180);
	await close.click();
	await expect(dialog).toHaveCount(0);
	// opened in so low a window, with the comet selected in sight in the list
	await viewOf(page).getByRole('button', { name: 'Find comet' }).click();
	expect(await measure()).toEqual(lower);
	await expect(list.getByRole('option', { selected: true })).toBeInViewport({ ratio: 0.9 });
});

test('the Toolbox button hides the toolbox and shows it again, and the canvas takes its room', async ({ page, isMobile }) => {
	await open(page);
	const button = viewOf(page).getByRole('button', { name: 'Toolbox' });
	const canvas = viewOf(page).getByRole('img', { name: 'Orbit viewer' });
	const width = async () => (await canvas.boundingBox())?.width ?? 0;
	const beside = await width();
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	await button.click();
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(viewOf(page).getByRole('group', { name: 'Toolbox' })).toBeHidden();
	// on a phone the toolbox is under the canvas
	if (!isMobile) await expect.poll(width).toBeGreaterThan(beside + 200);
	await button.click();
	await expect(viewOf(page).getByRole('group', { name: 'Toolbox' })).toBeVisible();
	await expect.poll(width).toBe(beside);
});

test('the viewer keeps its state for the session, and reads its list again over a changed database', async ({ page }) => {
	await open(page);
	await comboOf(page).selectOption({ label: '1P/Halley' });
	await checkbox(page, 'Misc.', 'Show grid').check();
	// what is open over the view closes as another view takes its place
	await panelOf(page, 'Comet').getByRole('button', { name: 'Filter' }).click();
	await page.goto('./#/database');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	const database = page.locator('[data-view="database"]');
	await database.getByRole('option', { name: '12P/Pons-Brooks' }).click();
	await database.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Yes' }).click();
	await expect(database.getByRole('heading', { level: 1 })).toHaveText('Database (33 comets)');
	await page.goto('./#/orbit');
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 1P/Halley (33 comets)');
	await expect(checkbox(page, 'Misc.', 'Show grid')).toBeChecked();
	expect((await pixels(page)).grid).toBeGreaterThan(0);
});

test('a view opened before the stored database has loaded shows its comets once it lands', async ({ page }) => {
	await page.clock.setFixedTime(NOW);
	await seed(page, { database: SAMPLE_TEXT });
	await holdDatabase(page);
	await page.goto('./#/orbit');
	await page.reload();
	await expect(titleOf(page)).toHaveText('Orbit Viewer');
	await expect(comboOf(page)).toBeDisabled();
	await landDatabase(page);
	await expect(titleOf(page)).toHaveText(`Orbit Viewer - ${BRIGHTEST} (34 comets)`);
	expect((await pixels(page)).marker).toBeGreaterThan(0);
});

test('the renderer is given the comets loaded before a frame has the orbit of one, also those the viewer opens with', async ({ page }) => {
	// watched: how many comets' orbits it draws, and which it was not given; not the Database view's, which
	// may be made after it
	await page.route('**/orbit/webgl-renderer.js', route => route.fulfill({ contentType: 'text/javascript', body: `
		import { createWebGlRenderer as create } from './webgl-renderer.js?watched';
		export function createWebGlRenderer(canvas, redraw) {
			const renderer = create(canvas, redraw);
			if (canvas.getAttribute('aria-label') !== 'Orbit viewer') return renderer;
			let loaded = [];
			Object.assign(window, { orbitsDrawn: 0, orbitsMissed: [] });
			return {
				...renderer,
				setOrbits(comets) {
					loaded = comets;
					renderer.setOrbits(comets);
				},
				draw(scene) {
					for (const { comet } of scene.cometOrbits) {
						window.orbitsDrawn += 1;
						if (!loaded.includes(comet)) window.orbitsMissed.push(comet.full);
					}
					renderer.draw(scene);
				}
			};
		}` }));
	await open(page);
	const drawn = () => page.evaluate(() => /** @type {any} */ (window).orbitsDrawn);
	const missed = () => page.evaluate(() => /** @type {any} */ (window).orbitsMissed);
	// the first frame waits for the canvas' size, which the browser reports after the layout
	await expect.poll(drawn).toBeGreaterThan(0);
	expect(await missed()).toEqual([]);
	const before = await drawn();
	await panelOf(page, 'Mode').getByRole('radio', { name: 'Single' }).check();
	await comboOf(page).selectOption({ label: '1P/Halley' });
	expect(await drawn()).toBeGreaterThan(before);
	expect(await missed()).toEqual([]);
});

test('over the whole MPC file it opens with its comets in the picture, and plays', async ({ page }) => {
	await open(page, { database: FULL, count: 963 });
	await expect(titleOf(page)).toHaveText('Orbit Viewer - 161P/Hartley-IRAS (963 comets)');
	const opened = await pixels(page);
	for (const name of /** @type {const} */ (['sun', 'planet', 'planetOrbit', 'planetName', 'cometOrbit', 'cometName', 'marker', 'info'])) {
		expect(opened[name], name).toBeGreaterThan(0);
	}
	// hundreds of dots
	expect(opened.faint).toBeGreaterThan(2000);

	const date = panelOf(page, 'Date').getByRole('button').first();
	const simulation = panelOf(page, 'Simulation');
	await page.clock.pauseAt(NOW);
	await simulation.getByRole('button', { name: 'Play forward' }).click();
	await page.clock.runFor(200);
	await expect(simulation.getByRole('button', { name: 'Play forward' })).toHaveAttribute('aria-pressed', 'true');
	await expect(date).toHaveText(/^2\d\.10\.2026\. 00:00:00$/);
	const playing = await pixels(page);
	expect(playing.faint).toBeGreaterThan(2000);
	expect(playing).not.toEqual(opened);
});
