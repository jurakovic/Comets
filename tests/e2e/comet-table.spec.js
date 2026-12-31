// The Database view's comet table: the values in its columns and which columns its width has room for,
// also with no location set, in a window as narrow as a phone's and as the width changes; its headings,
// which sort; the Columns menu, whose choice this browser keeps; Enter; the values read again as they age, at another location and on a return to the view,
// with the rows where they are; what a cut off text says; and the whole MPC file, as quick as a few comets.
import { readFileSync } from 'node:fs';
import { createFakeClock } from '../helpers/fakes.js';
import { SAMPLE } from '../helpers/ephemeris.js';
import { VECTOR_NOW } from '../helpers/vectors.js';
import { COLUMNS } from '../../app/js/core/comets/columns.js';
import { sortComets } from '../../app/js/core/comets/sort.js';
import { importElements } from '../../app/js/core/formats/import.js';
import { createObservationsService } from '../../app/js/services/observations.js';
import { nameOf, namesOf, selectedOf, sortBy, tableOf, viewOf } from './database-page.js';
import { expect, MODIFIERS, seed, takesKey, test } from './fixtures.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../app/js/core/astro/ephemeris.js').Observer} Observer */

/** @param {string} path a file under tests/vectors/data */
const vector = path => readFileSync(new URL(`../vectors/data/${path}`, import.meta.url), 'utf8');
const ZAGREB = { latitude: 45.815, longitude: 15.9819 };
const LONDON = { latitude: 51.5, longitude: 0 };
const MINUTE = 60_000;

/** the values at an instant and a location, as the app has them @param {number} instant @param {Observer} [observer] */
const valuesAt = (instant, observer = ZAGREB) => createObservationsService({ clock: createFakeClock(instant), observer: () => observer }).value;

/**
 * a column's texts over comets
 * @param {string} heading
 * @param {ReadonlyArray<import('../../app/js/core/comets/comet.js').Comet>} comets
 * @param {ReturnType<typeof valuesAt>} value
 */
function textsOf(heading, comets, value) {
	const column = COLUMNS.find(c => c.heading === heading);
	if (!column) throw new Error(`no column ${heading}`);
	return comets.map(comet => column.format(value(comet, column.key), comet));
}

/** @param {Page} page @param {string} [name] */
const headingsOf = (page, name) => tableOf(page).getByRole('columnheader', name === undefined ? {} : { name, exact: true });
/** the headings' texts, without the arrow of the one sorted by @param {Page} page */
const headings = page => headingsOf(page).evaluateAll(cells => cells.map(cell => cell.querySelector('button')?.firstChild?.textContent));
/** a heading's button @param {Page} page @param {string} name */
const buttonOf = (page, name) => headingsOf(page).getByRole('button', { name, exact: true });
/** the texts a column shows, from the top @param {Page} page @param {string} heading */
async function columnTexts(page, heading) {
	const index = (await headings(page)).indexOf(heading);
	expect(index, heading).toBeGreaterThan(-1);
	return tableOf(page).getByRole('row').evaluateAll((rows, index) => rows.slice(1).map(row => row.children[index].textContent), index);
}

/**
 * the sample at the vectors' clock, which only the test moves, in a window of a width
 * @param {Page} page
 * @param {number} width
 * @param {Observer | null} [observer] the location, or none set
 */
async function open(page, width, observer = ZAGREB) {
	await page.setViewportSize({ width, height: 800 });
	await page.clock.install({ time: new Date(VECTOR_NOW - MINUTE) });
	await page.clock.pauseAt(new Date(VECTOR_NOW));
	await seed(page, { database: vector('import/sample.txt'), settings: { automaticUpdate: false, ...(observer && { location: { name: 'Here', ...observer } }) } });
	await expect(namesOf(page)).toHaveCount(34);
}

/** the Columns menu's button and entries @param {Page} page */
const columnsOf = page => {
	const menu = page.getByRole('menu', { name: 'Columns' });
	return {
		button: viewOf(page).getByRole('button', { name: 'Columns' }),
		menu,
		boxes: menu.getByRole('menuitemcheckbox'),
		box: (/** @type {string} */ name) => menu.getByRole('menuitemcheckbox', { name, exact: true })
	};
};
/** the UI state stored @param {Page} page */
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('comets.ui') ?? 'null'));

/** goes to another view, and back @param {Page} page @param {string} key @param {() => Promise<void>} [meanwhile] */
async function visit(page, key, meanwhile = async () => {}) {
	await page.goto(`./#/${key}`);
	await expect(page.locator(`[data-view="${key}"]`)).toBeVisible();
	await meanwhile();
	await page.goto('./#/database');
	await expect(viewOf(page)).toBeVisible();
}

test('a wide window has a row per comet, each with its values, the altitudes under the horizon in the muted colour', async ({ page }) => {
	await open(page, 1920);
	expect(await headings(page)).toEqual(['Comet', 'Mag', 'Altitude', 'Perihelion', 'Sun', 'Earth']);
	const value = valuesAt(VECTOR_NOW);
	for (const heading of await headings(page)) expect(await columnTexts(page, String(heading)), String(heading)).toEqual(textsOf(String(heading), SAMPLE, value));
	await expect(tableOf(page).getByRole('row').nth(1)).toHaveText('1P/Halley25.59-3.2°01.08.2061.35.01235.198');

	const muted = await viewOf(page).locator('.comet-details__label').first().evaluate(element => getComputedStyle(element).color);
	const colours = await tableOf(page).getByRole('row').evaluateAll(rows => rows.slice(1).map(row => getComputedStyle(row.children[2]).color));
	const [accentText] = colours;
	for (const [i, comet] of SAMPLE.entries()) {
		if (i > 0) expect(colours[i] === muted, comet.full).toBe(Number(value(comet, 'CurrentAlt')) < 0);
	}
	// but in the selected row, on whose colour the muted one would not show
	const [low] = SAMPLE.filter(comet => Number(value(comet, 'CurrentAlt')) < 0);
	await nameOf(page, low.full).click();
	await expect(tableOf(page).getByRole('row', { selected: true }).getByRole('gridcell').nth(1)).toHaveCSS('color', accentText);
});

for (const { width, located, shown } of [
	{ width: 1920, located: true, shown: ['Comet', 'Mag', 'Altitude', 'Perihelion', 'Sun', 'Earth'] },
	{ width: 1280, located: true, shown: ['Comet', 'Mag', 'Altitude', 'Perihelion'] },
	{ width: 800, located: true, shown: ['Comet', 'Mag', 'Altitude'] },
	{ width: 390, located: true, shown: ['Comet', 'Mag'] },
	// with no location the altitude is no column
	{ width: 1920, located: false, shown: ['Comet', 'Mag', 'Perihelion', 'Sun', 'Earth'] },
	{ width: 1280, located: false, shown: ['Comet', 'Mag', 'Perihelion', 'Sun'] }
]) {
	test(`at ${width} px${located ? '' : ' with no location set'} the columns are ${shown.join(', ')}, and no number is cut off`, async ({ page }) => {
		await open(page, width, located ? ZAGREB : null);
		expect(await headings(page)).toEqual(shown);
		const table = viewOf(page).locator('.comet-table');
		expect(await table.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
		// but the date of C/-146 P1, whose year has a character more than any since
		const cut = await table.locator('[role="gridcell"], [role="columnheader"] button').evaluateAll(cells =>
			cells.filter(cell => cell.scrollWidth > cell.clientWidth).map(cell => cell.textContent));
		expect(cut.filter(text => text !== '13.08.-0146.')).toEqual([]);
		// headings and cells are in line: the numbers end where their heading does
		const ends = await table.locator('[role="row"]').evaluateAll(rows => rows.map(row => [...row.children].map(cell => cell.getBoundingClientRect().right).join()));
		expect(new Set(ends).size).toBe(1);
	});
}

test('a heading sorts by its column, and again the other way round; the altitude starts from the highest', async ({ page }) => {
	await open(page, 1280);
	const value = valuesAt(VECTOR_NOW);
	await nameOf(page, '1P/Halley').click();
	await expect(headingsOf(page, 'Comet')).toHaveAttribute('aria-sort', 'ascending');
	/** the comets after each click: a sort of the ones before it, so that equal ones keep their order */
	let comets = SAMPLE;
	for (const { heading, property, ascending } of [
		{ heading: 'Mag', property: 'CurrentMag', ascending: true },
		{ heading: 'Mag', property: 'CurrentMag', ascending: false },
		{ heading: 'Altitude', property: 'CurrentAlt', ascending: false },
		{ heading: 'Altitude', property: 'CurrentAlt', ascending: true },
		{ heading: 'Perihelion', property: 'Tn', ascending: true },
		{ heading: 'Comet', property: 'sortkey', ascending: true },
		{ heading: 'Comet', property: 'sortkey', ascending: false }
	]) {
		const button = buttonOf(page, heading);
		await button.click();
		comets = [...sortComets(comets, { property, ascending }, value)];
		await expect(namesOf(page)).toHaveText(comets.map(comet => comet.full));
		await expect(headingsOf(page, heading)).toHaveAttribute('aria-sort', ascending ? 'ascending' : 'descending');
		await expect(button).toHaveText(`${heading}${ascending ? '▲' : '▼'}`);
		// no other heading is marked, the focus stays, and so does the comet, in sight
		await expect(tableOf(page).locator('[aria-sort]')).toHaveCount(1);
		await expect(button).toBeFocused();
		await expect(selectedOf(page)).toHaveText('1P/Halley');
		await expect(selectedOf(page)).toBeInViewport();
	}
	await expect(buttonOf(page, 'Altitude')).toHaveAttribute('title', 'Current altitude (°)');
	// the keyboard's click sorts too, and opens no comet
	await buttonOf(page, 'Mag').press('Enter');
	await expect(headingsOf(page, 'Mag')).toHaveAttribute('aria-sort', 'ascending');
	await expect(viewOf(page)).toBeVisible();
});

test('a narrow window shows the value sorted by beside the name, which the menu sorts by', async ({ page }) => {
	await open(page, 390);
	const sortMenu = viewOf(page).getByRole('button', { name: 'Sort by' });
	await expect(sortMenu).toBeVisible();
	for (const { label, heading, property } of [
		{ label: 'Current altitude', heading: 'Altitude', property: 'CurrentAlt' },
		{ label: 'Aphelion distance', heading: 'Aphelion', property: 'Q' },
		{ label: 'Discoverer', heading: 'Discoverer', property: 'name' }
	]) {
		await sortBy(page, label);
		const comets = sortComets(SAMPLE, { property, ascending: true }, valuesAt(VECTOR_NOW));
		await expect.poll(() => headings(page)).toEqual(['Comet', heading]);
		expect(await columnTexts(page, heading)).toEqual(textsOf(heading, comets, valuesAt(VECTOR_NOW)));
	}
	await sortBy(page, 'Designation');
	await expect.poll(() => headings(page)).toEqual(['Comet', 'Mag']);
	expect(await page.locator('#view').evaluate(view => view.scrollWidth - view.clientWidth)).toBe(0);
});

test('a width crossed changes the columns, keeps the sort and the comet, and closes the sort menu, which is a narrow window\'s', async ({ page }) => {
	await open(page, 1280);
	const sortMenu = viewOf(page).getByRole('button', { name: 'Sort by' });
	await expect(sortMenu).toBeHidden();
	await nameOf(page, '2P/Encke').click();
	await buttonOf(page, 'Perihelion').click();
	await expect(buttonOf(page, 'Perihelion')).toBeFocused();
	await page.setViewportSize({ width: 800, height: 800 });
	await expect.poll(() => headings(page)).toEqual(['Comet', 'Mag', 'Altitude']);
	// its heading is gone, so the table has the focus, whose keys work on
	await expect(tableOf(page)).toBeFocused();
	await expect(tableOf(page).locator('[aria-sort]')).toHaveCount(0);
	await page.setViewportSize({ width: 719, height: 800 });
	await expect.poll(() => headings(page)).toEqual(['Comet', 'Perihelion']);
	await sortMenu.click();
	const menu = page.getByRole('menu', { name: 'Sort by' });
	await expect(menu.getByRole('menuitemradio', { checked: true })).toHaveText(['Perihelion date', 'Ascending']);
	await page.setViewportSize({ width: 1920, height: 800 });
	await expect.poll(() => headings(page)).toEqual(['Comet', 'Mag', 'Altitude', 'Perihelion', 'Sun', 'Earth']);
	await expect(menu).toHaveCount(0);
	await expect(sortMenu).toBeHidden();
	await expect(headingsOf(page, 'Perihelion')).toHaveAttribute('aria-sort', 'ascending');
	await expect(selectedOf(page)).toHaveText('2P/Encke');
	await expect(selectedOf(page)).toBeInViewport();
});

test('the Columns menu shows and hides columns as they are checked, and stays open; the choice is kept, until Default', async ({ page }) => {
	await open(page, 1920);
	const { button, menu, boxes, box } = columnsOf(page);
	await button.click();
	await expect(boxes).toHaveText([
		'Current magnitude', 'Current altitude', 'Perihelion date', 'Current distance from Sun', 'Current distance from Earth', 'Discoverer',
		'Perihelion magnitude', 'Perihelion distance', 'Perihelion distance from Earth', 'Period', 'Aphelion distance', 'Semi-major axis',
		'Eccentricity', 'Inclination', 'Longitude of Ascending Node', 'Argument of Pericenter'
	]);
	await expect(menu.getByRole('menuitemcheckbox', { checked: true })).toHaveCount(5);
	await expect(box('Current magnitude')).toBeFocused();
	expect(await stored(page)).toBeNull();

	// unchecked by a click, and another checked by the keyboard, where it goes by the table's order
	await box('Current altitude').click();
	await expect(box('Current altitude')).toHaveAttribute('aria-checked', 'false');
	await expect(box('Current altitude')).toBeFocused();
	expect(await headings(page)).toEqual(['Comet', 'Mag', 'Perihelion', 'Sun', 'Earth']);
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowUp');
	await expect(box('Argument of Pericenter')).toBeFocused();
	await page.keyboard.press('Space');
	await expect(box('Argument of Pericenter')).toHaveAttribute('aria-checked', 'true');
	await expect(box('Argument of Pericenter')).toBeFocused();
	await box('Perihelion distance').click();
	const chosen = ['Comet', 'Mag', 'Perihelion', 'Sun', 'Earth', 'Peri. dist.', 'ω'];
	expect(await headings(page)).toEqual(chosen);
	expect(await columnTexts(page, 'ω')).toEqual(textsOf('ω', SAMPLE, valuesAt(VECTOR_NOW)));
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	await expect(button).toBeFocused();
	expect(await stored(page)).toEqual({ dialogs: {}, columns: ['CurrentMag', 'Tn', 'CurrentSunDist', 'CurrentEarthDist', 'q', 'w'] });

	// Reset leaves the columns, and so does a reload
	await buttonOf(page, 'Peri. dist.').click();
	await expect(headingsOf(page, 'Peri. dist.')).toHaveAttribute('aria-sort', 'ascending');
	await viewOf(page).getByRole('button', { name: 'Reset', exact: true }).click();
	expect(await headings(page)).toEqual(chosen);
	await page.reload();
	await expect(namesOf(page)).toHaveCount(34);
	expect(await headings(page)).toEqual(chosen);

	await button.click();
	await menu.getByRole('menuitem', { name: 'Default' }).click();
	await expect(menu).toBeHidden();
	await expect(button).toBeFocused();
	expect(await headings(page)).toEqual(['Comet', 'Mag', 'Altitude', 'Perihelion', 'Sun', 'Earth']);
	expect(await stored(page)).toEqual({ dialogs: {} });
});

test('every column but the names\' can go, and all of them show as far as they fit', async ({ page }) => {
	await open(page, 1920);
	const { button, menu, boxes } = columnsOf(page);
	await button.click();
	for (const box of await boxes.all()) if (await box.getAttribute('aria-checked') === 'true') await box.click();
	expect(await headings(page)).toEqual(['Comet']);
	for (const box of await boxes.all()) await box.click();
	await expect(menu.getByRole('menuitemcheckbox', { checked: false })).toHaveCount(0);
	const all = COLUMNS.map(column => column.heading);
	const shown = await headings(page);
	expect(shown.length).toBeGreaterThan(6);
	expect(shown.length).toBeLessThan(all.length);
	expect(shown).toEqual(all.slice(0, shown.length));
	const table = viewOf(page).locator('.comet-table');
	expect(await table.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);

	// in a low window the menu scrolls, and stays where it is as an entry is unchecked
	await page.keyboard.press('Escape');
	await page.setViewportSize({ width: 1920, height: 400 });
	await button.click();
	await boxes.last().scrollIntoViewIfNeeded();
	const scrolled = await menu.evaluate(list => list.scrollTop);
	expect(scrolled).toBeGreaterThan(0);
	await boxes.last().click();
	await expect(boxes.last()).toHaveAttribute('aria-checked', 'false');
	expect(await menu.evaluate(list => list.scrollTop)).toBe(scrolled);
});

test('with no location the menu has the altitude disabled, and a link to the setting; once it is set, its column shows', async ({ page }) => {
	await open(page, 1920, null);
	const { button, menu, box } = columnsOf(page);
	await button.click();
	await expect(box('Current altitude')).toBeDisabled();
	// the keys pass it by, to the link
	await page.keyboard.press('ArrowDown');
	const link = menu.getByRole('menuitem', { name: 'Altitude needs your location' });
	await expect(link).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/#\/settings$/);
	const settings = page.locator('[data-view="settings"]');
	await expect(settings).toBeVisible();
	await expect(menu).toHaveCount(0);
	await settings.getByLabel('Latitude', { exact: true }).fill('45.815');
	await page.goBack();
	await expect(viewOf(page)).toBeVisible();
	expect(await headings(page)).toEqual(['Comet', 'Mag', 'Altitude', 'Perihelion', 'Sun', 'Earth']);
	await button.click();
	await expect(box('Current altitude')).toBeEnabled();
	await expect(box('Current altitude')).toHaveAttribute('aria-checked', 'true');
	await expect(link).toHaveCount(0);
	// another view closes the menu
	await page.goto('./#/elements');
	await expect(page.locator('[data-view="elements"]')).toBeVisible();
	await page.goto('./#/database');
	await expect(tableOf(page)).toBeVisible();
	await expect(menu).toHaveCount(0);
});

test('a narrow window has no Columns menu, and the wide one its columns back', async ({ page }) => {
	await open(page, 1280);
	const { button, menu, box } = columnsOf(page);
	await button.click();
	await box('Current magnitude').click();
	expect(await headings(page)).toEqual(['Comet', 'Altitude', 'Perihelion', 'Sun']);
	await page.setViewportSize({ width: 390, height: 800 });
	await expect(button).toBeHidden();
	await expect(menu).toHaveCount(0);
	// from the menu, which went with its button
	await expect(tableOf(page)).toBeFocused();
	expect(await headings(page)).toEqual(['Comet', 'Mag']);
	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(button).toBeVisible();
	await expect.poll(() => headings(page)).toEqual(['Comet', 'Altitude', 'Perihelion', 'Sun']);
});

test('the keys are the table\'s, which names the row they are on; Enter opens it in the Orbit viewer, or closes the filters', async ({ page }) => {
	await open(page, 1280);
	const table = tableOf(page);
	await table.focus();
	await page.keyboard.press('ArrowDown');
	const selected = table.getByRole('row', { selected: true });
	await expect(selected.getByRole('rowheader')).toHaveText('2P/Encke');
	expect(await table.getAttribute('aria-activedescendant')).toBe(await selected.getAttribute('id'));
	for (const key of ['ArrowDown', 'Home', 'PageDown', 'Enter']) {
		for (const modifier of MODIFIERS.filter(modifier => modifier !== 'shiftKey')) expect(await takesKey(table, { key, [modifier]: true }), `${modifier} ${key}`).toBe(false);
	}
	expect(await takesKey(table, { key: 'ArrowRight' })).toBe(false);

	await viewOf(page).getByRole('button', { name: 'Filters' }).click();
	await table.focus();
	await page.keyboard.press('Enter');
	await expect(viewOf(page).getByRole('form', { name: 'Filters' })).toBeHidden();
	await expect(viewOf(page)).toBeVisible();
	await table.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/#\/orbit$/);
	await expect(page.locator('[data-view="orbit"]')).toBeVisible();
	await page.goBack();
	await expect(selectedOf(page)).toHaveText('2P/Encke');
});

test('the values are read again every 5 minutes, the rows where they are until the next sort', async ({ page }) => {
	await open(page, 1920);
	await buttonOf(page, 'Altitude').click();
	const byAltitude = sortComets(SAMPLE, { property: 'CurrentAlt', ascending: false }, valuesAt(VECTOR_NOW));
	await expect(namesOf(page)).toHaveText(byAltitude.map(comet => comet.full));
	const texts = textsOf('Altitude', byAltitude, valuesAt(VECTOR_NOW));
	expect(await columnTexts(page, 'Altitude')).toEqual(texts);
	await page.clock.fastForward(5 * MINUTE - 20_000);
	expect(await columnTexts(page, 'Altitude'), 'kept').toEqual(texts);
	await page.clock.fastForward(30_000);
	const now = await page.evaluate(() => Date.now());
	const later = valuesAt(now);
	expect(textsOf('Altitude', byAltitude, later)).not.toEqual(texts);
	for (const heading of ['Mag', 'Altitude', 'Sun', 'Earth']) expect(await columnTexts(page, heading), heading).toEqual(textsOf(heading, byAltitude, later));
	await expect(namesOf(page)).toHaveText(byAltitude.map(comet => comet.full));

	// two hours on, the order is another one, which the next sort finds
	await page.clock.fastForward(120 * MINUTE);
	await expect(namesOf(page)).toHaveText(byAltitude.map(comet => comet.full));
	await buttonOf(page, 'Altitude').click();
	const hours = valuesAt(await page.evaluate(() => Date.now()));
	const sorted = sortComets(byAltitude, { property: 'CurrentAlt', ascending: true }, hours).map(comet => comet.full);
	expect(sorted.toReversed()).not.toEqual(byAltitude.map(comet => comet.full));
	await expect(namesOf(page)).toHaveText(sorted);
});

test('a return to the view has the values of then, and those of another location, with the rows where they were', async ({ page }) => {
	await open(page, 1920);
	await buttonOf(page, 'Altitude').click();
	const byAltitude = sortComets(SAMPLE, { property: 'CurrentAlt', ascending: false }, valuesAt(VECTOR_NOW));
	// hidden, the table reads nothing
	await visit(page, 'help', async () => {
		await page.clock.fastForward(30 * MINUTE);
		expect(await viewOf(page).locator('.comet-table__row').first().locator('[role="gridcell"]').nth(1).textContent()).toBe(textsOf('Altitude', byAltitude, valuesAt(VECTOR_NOW))[0]);
	});
	const now = await page.evaluate(() => Date.now());
	expect(await columnTexts(page, 'Altitude')).toEqual(textsOf('Altitude', byAltitude, valuesAt(now)));

	await visit(page, 'settings', async () => {
		for (const [label, degrees] of /** @type {const} */ ([['Latitude', LONDON.latitude], ['Longitude', LONDON.longitude]])) {
			const field = page.locator('[data-view="settings"]').getByLabel(label, { exact: true });
			await field.fill('');
			await field.pressSequentially(String(degrees));
		}
	});
	const there = await page.evaluate(() => Date.now());
	expect(await columnTexts(page, 'Altitude')).toEqual(textsOf('Altitude', byAltitude, valuesAt(there, LONDON)));
	await expect(namesOf(page)).toHaveText(byAltitude.map(comet => comet.full));
});

test('a name its column cuts off is whole in its tooltip, and one that fits has none', async ({ page }) => {
	await open(page, 800);
	const [long, short] = [nameOf(page, '73P-BT/Schwassmann-Wachmann'), nameOf(page, '1P/Halley')];
	await long.hover();
	await expect(long).toHaveAttribute('title', '73P-BT/Schwassmann-Wachmann');
	await short.hover();
	await expect(short).not.toHaveAttribute('title');
	await page.setViewportSize({ width: 1920, height: 800 });
	await expect.poll(() => headings(page)).toHaveLength(6);
	await long.hover();
	await expect(long).not.toHaveAttribute('title');
});

test('over the whole MPC file a sort and the arrow keys are as quick: only the rows in sight are laid out', async ({ page }) => {
	const full = importElements([], 'MPC', vector('import/full/Soft00Cmt.txt')).comets;
	await page.clock.setFixedTime(VECTOR_NOW);
	await page.setViewportSize({ width: 1920, height: 800 });
	await seed(page, { database: vector('import/full/Soft00Cmt.txt'), settings: { location: { name: 'Here', ...ZAGREB } } });
	await expect(namesOf(page)).toHaveCount(963);
	/** the rows the browser has laid out */
	const laidOut = () => viewOf(page).locator('.comet-table__row').evaluateAll(rows =>
		rows.filter(row => row.firstElementChild?.checkVisibility({ contentVisibilityAuto: true })).length);
	/** how long after each click or key the next frame is there, the middle one, ms */
	const delay = (/** @type {string} */ selector, /** @type {string | null} */ key) => page.locator(selector).evaluate(async (element, key) => {
		const frame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
		const delays = [];
		for (let i = 0; i < 9; i++) {
			await frame();
			const start = performance.now();
			if (key) element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
			else /** @type {HTMLElement} */ (element).click();
			await frame();
			delays.push(performance.now() - start);
		}
		return delays.toSorted((a, b) => a - b)[4];
	}, key);

	await buttonOf(page, 'Mag').click();
	const byMagnitude = sortComets(full, { property: 'CurrentMag', ascending: true }, valuesAt(VECTOR_NOW)).map(comet => comet.full);
	await expect(namesOf(page).first()).toHaveText(byMagnitude[0]);
	expect(await namesOf(page).allTextContents()).toEqual(byMagnitude);
	expect(await laidOut()).toBeLessThan(120);
	// about 50 and 30 ms on a desktop, with room for a slow machine
	expect(await delay('.comet-table__heading:nth-child(2) button', null)).toBeLessThan(400);
	expect(await delay('.comet-table__grid', 'ArrowDown')).toBeLessThan(250);
	await tableOf(page).focus();
	await page.keyboard.press('End');
	await expect(selectedOf(page)).toHaveText(String(await namesOf(page).last().textContent()));
	await expect(selectedOf(page)).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('PageUp');
	await expect(selectedOf(page)).toBeInViewport({ ratio: 1 });
	expect(await laidOut()).toBeLessThan(120);
});
