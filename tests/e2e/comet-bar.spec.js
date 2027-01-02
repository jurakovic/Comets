// The comet bar of the Ephemeris and Graph views, and the one comet every view shows: a comet chosen in one
// view in the others, also where the filters hide it; the switcher's popup, its search, keys and quick
// selections, how it opens and closes, and / that opens it; the comet's values, computed again once a minute;
// One comet or All, which each view has for itself; and where the bar is, in a wide window and on a phone.
import { ephemeris } from '../../app/js/core/astro/ephemeris.js';
import { matchingComets } from '../../app/js/core/comets/find.js';
import { formatNumber } from '../../app/js/core/format/number.js';
import { importElements } from '../../app/js/core/formats/import.js';
import { instantToJd } from '../../app/js/core/time/julian.js';
import { SAMPLE as SAMPLE_COMETS } from '../helpers/ephemeris.js';
import { readVector, readVectorText, VECTOR_NOW } from '../helpers/vectors.js';
import { allOf, barOf, chooseAll, chooseComet, findOf, oneOf, optionsOf, popupOf, switcherOf, valueOf } from './comet-bar-page.js';
import { addFilter, nameOf, namesOf, selectedOf, sortBy, viewOf as databaseOf } from './database-page.js';
import { expect, holdDatabase, landDatabase, MODIFIERS, seed, SIZES, takesKey, test } from './fixtures.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */

const SAMPLE = readVectorText('import/sample.txt');
const FULL = readVectorText('import/full/Soft00Cmt.txt');
const MINUTE = 60_000;
const ZAGREB = { latitude: 45.815, longitude: 15.9819 };
/** the quick selections over the sample at the vectors' clock, by their keys @type {Record<string, string>} */
const QUICK = Object.fromEntries(readVector('selection.json').cases.map((/** @type {any} */ c) => [c.type, c.comet]));
const BRIGHTEST = QUICK.Brightest;

/** @param {Page} page @param {string} key */
const viewOf = (page, key) => page.locator(`[data-view="${key}"]`);
/** goes to a view by the navigation @param {Page} page @param {string} key */
async function visit(page, key) {
	await page.locator(`.shell-nav a[href="#/${key}"]`).click();
	await expect(viewOf(page, key)).toBeVisible();
	return viewOf(page, key);
}
/** the entry the list is on @param {Locator} view */
const markedOf = view => popupOf(view).getByRole('option', { selected: true });
/** @param {Locator} view @param {string} name */
const quickOf = (view, name) => popupOf(view).getByRole('group', { name: 'Quick select' }).getByRole('button', { name, exact: true });

/**
 * a database stored, at the vectors' clock, and a view open over it
 * @param {Page} page
 * @param {{ key?: string, database?: string, located?: boolean }} [options]
 */
async function open(page, { key = 'ephemeris', database = SAMPLE, located = false } = {}) {
	await page.clock.setFixedTime(VECTOR_NOW);
	await seed(page, { database, settings: { automaticUpdate: false, ...(located && { location: { name: 'Zagreb', ...ZAGREB } }) } });
	await page.goto(`./#/${key}`);
	const view = viewOf(page, key);
	await expect(barOf(view)).toBeVisible();
	return view;
}

test('a comet chosen in one view is the one in the others, in the table, in the bars and under a filter that hides it', async ({ page }) => {
	const ephemerisView = await open(page);
	await expect(switcherOf(ephemerisView)).toHaveText(BRIGHTEST);
	await chooseComet(ephemerisView, '1P/Halley');
	const graphView = await visit(page, 'graph');
	await expect(switcherOf(graphView)).toHaveText('1P/Halley');
	await visit(page, 'database');
	const details = databaseOf(page).getByRole('heading', { level: 2 });
	await expect(selectedOf(page)).toHaveText('1P/Halley');
	await expect(selectedOf(page)).toBeInViewport();
	await expect(details).toHaveText('1P/Halley');

	await nameOf(page, '2P/Encke').click();
	await visit(page, 'graph');
	await expect(switcherOf(graphView)).toHaveText('2P/Encke');
	await chooseComet(graphView, 'C/2023 A3 (Tsuchinshan-ATLAS)');
	await visit(page, 'ephemeris');
	await expect(switcherOf(ephemerisView)).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');

	// the filters change what All is over, not the comet, which the switcher offers all the same
	await visit(page, 'database');
	await addFilter(page, 'Full name', 'halley');
	await sortBy(page, 'Current magnitude');
	await expect(details).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
	await visit(page, 'ephemeris');
	await expect(switcherOf(ephemerisView)).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
	await expect(allOf(ephemerisView)).toHaveText('All 1');
	await chooseComet(ephemerisView, '2P/Encke');
	await visit(page, 'database');
	await expect(namesOf(page)).toHaveText(['1P/Halley']);
	await expect(selectedOf(page)).toHaveCount(0);
	await expect(details).toHaveText('2P/Encke');
	await databaseOf(page).getByRole('button', { name: 'Reset', exact: true }).click();
	await expect(selectedOf(page)).toHaveText('2P/Encke');
});

test('the choice is not kept over a reload: the app starts on the brightest again', async ({ page }) => {
	const view = await open(page);
	await chooseComet(view, '1P/Halley');
	await page.reload();
	await expect(switcherOf(view)).toHaveText(BRIGHTEST);
});

test.describe('the switcher', () => {
	test('lists the whole database by designation, on the chosen comet, and narrows to what is typed', async ({ page }) => {
		const view = await open(page);
		const button = switcherOf(view);
		await chooseComet(view, 'C/2023 A3 (Tsuchinshan-ATLAS)');
		await expect(button).toHaveAttribute('aria-expanded', 'false');
		await button.click();
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		await expect(findOf(view)).toBeFocused();
		await expect(findOf(view)).toHaveValue('');
		await expect(optionsOf(view)).toHaveText(SAMPLE_COMETS.map(comet => comet.full));
		await expect(markedOf(view)).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
		await expect(markedOf(view)).toBeInViewport({ ratio: 1 });

		// what is typed finds as the Database view's search does, and the list is on the first one found
		await page.keyboard.type('c2023');
		const found = matchingComets(SAMPLE_COMETS, 'c2023').map(comet => comet.full);
		expect(found.length).toBeGreaterThan(1);
		await expect(optionsOf(view)).toHaveText(found);
		await expect(markedOf(view)).toHaveText(found[0]);
		await findOf(view).fill('no such comet');
		await expect(optionsOf(view)).toHaveCount(0);
		await page.keyboard.press('Enter');
		await expect(popupOf(view)).toBeVisible();
		await findOf(view).fill('');
		await expect(optionsOf(view)).toHaveCount(34);
		await expect(markedOf(view)).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
		// nothing was chosen meanwhile
		await expect(button).toHaveText('C/2023 A3 (Tsuchinshan-ATLAS)');
	});

	test('the arrow and page keys move through the list, and Enter or a click chooses and closes', async ({ page }) => {
		const view = await open(page);
		await chooseComet(view, '1P/Halley');
		await expect(switcherOf(view)).toBeFocused();
		await page.keyboard.press('Enter');
		await expect(findOf(view)).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowDown');
		await expect(markedOf(view)).toHaveText(SAMPLE_COMETS[2].full);
		await page.keyboard.press('ArrowUp');
		await expect(markedOf(view)).toHaveText(SAMPLE_COMETS[1].full);
		await page.keyboard.press('PageDown');
		await expect(markedOf(view)).not.toHaveText(SAMPLE_COMETS[1].full);
		await expect(markedOf(view)).toBeInViewport({ ratio: 1 });
		await page.keyboard.press('PageUp');
		await expect(markedOf(view)).toHaveText(SAMPLE_COMETS[1].full);
		// Home and End are the text's, and so is a key with a modifier
		for (const key of ['Home', 'End']) expect(await takesKey(findOf(view), { key }), key).toBe(false);
		for (const modifier of MODIFIERS) expect(await takesKey(findOf(view), { key: 'ArrowDown', [modifier]: true }), modifier).toBe(false);
		await expect(switcherOf(view)).toHaveText('1P/Halley');
		await page.keyboard.press('Enter');
		await expect(popupOf(view)).toBeHidden();
		await expect(switcherOf(view)).toHaveText(SAMPLE_COMETS[1].full);
		await expect(switcherOf(view)).toBeFocused();

		await switcherOf(view).click();
		await optionsOf(view).nth(4).click();
		await expect(popupOf(view)).toBeHidden();
		await expect(switcherOf(view)).toHaveText(SAMPLE_COMETS[4].full);
		await expect(switcherOf(view)).toBeFocused();
	});

	test('the quick selections choose over the app-wide selection, and wait while it is empty', async ({ page }) => {
		const view = await open(page);
		for (const [name, key] of [['Closest to Earth', 'ClosestToEarth'], ['Closest to perihelion', 'ClosestToPerihelion'], ['Closest to Earth', 'ClosestToEarth'], ['Closest to Sun', 'ClosestToSun'], ['Closest to Earth', 'ClosestToEarth'], ['Brightest', 'Brightest']]) {
			await switcherOf(view).click();
			await quickOf(view, name).click();
			await expect(popupOf(view)).toBeHidden();
			await expect(switcherOf(view)).toHaveText(QUICK[key]);
		}
		await visit(page, 'database');
		await addFilter(page, 'Full name', 'halley');
		await visit(page, 'ephemeris');
		await switcherOf(view).click();
		// the list has the whole database all the same
		await expect(optionsOf(view)).toHaveCount(34);
		await quickOf(view, 'Brightest').click();
		await expect(switcherOf(view)).toHaveText('1P/Halley');
		await visit(page, 'database');
		await addFilter(page, 'Discoverer', 'no such name');
		await visit(page, 'ephemeris');
		await switcherOf(view).click();
		for (const name of ['Brightest', 'Closest to perihelion', 'Closest to Earth', 'Closest to Sun']) await expect(quickOf(view, name)).toBeDisabled();
	});

	test('Esc, its button, a press outside and Tab out of it close it and choose nothing', async ({ page }) => {
		const view = await open(page);
		const popup = popupOf(view);
		const opened = async () => {
			await switcherOf(view).click();
			await expect(findOf(view)).toBeFocused();
			await page.keyboard.type('encke');
			await expect(markedOf(view)).toHaveText('2P/Encke');
		};
		const closed = async () => {
			await expect(popup).toBeHidden();
			await expect(switcherOf(view)).toHaveText(BRIGHTEST);
			await expect(switcherOf(view)).toHaveAttribute('aria-expanded', 'false');
		};
		await opened();
		await page.keyboard.press('Escape');
		await closed();
		await expect(switcherOf(view)).toBeFocused();
		await opened();
		await switcherOf(view).click();
		await closed();
		await opened();
		await page.locator('.shell-status').click({ position: { x: 300, y: 10 } });
		await closed();
		await opened();
		for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
		await expect(quickOf(view, 'Closest to Sun')).toBeFocused();
		await page.keyboard.press('Tab');
		await closed();
		await expect(oneOf(view)).toBeFocused();
		await opened();
		await page.keyboard.press('Shift+Tab');
		await closed();
	});

	test('/ opens it from anywhere but a text field or a dialog, also where the key is a digit\'s; on All there is none to open', async ({ page }) => {
		for (const key of ['ephemeris', 'graph']) {
			const view = key === 'ephemeris' ? await open(page) : await visit(page, key);
			await view.getByRole('button', { name: 'Calculate' }).focus();
			await page.keyboard.press('/');
			await expect(findOf(view)).toBeFocused();
			await page.keyboard.type('1p/');
			await expect(findOf(view)).toHaveValue('1p/');
			await page.keyboard.press('Escape');
			expect(await takesKey(page.locator('body'), { key: '/', code: 'Digit7', shiftKey: true })).toBe(true);
			await expect(findOf(view)).toBeFocused();
			await expect(findOf(view)).toHaveValue('');
			// from its own buttons it goes back to the field
			await quickOf(view, 'Brightest').focus();
			await page.keyboard.press('/');
			await expect(findOf(view)).toBeFocused();
			await page.keyboard.press('Escape');
		}
		const view = viewOf(page, 'graph');
		// a menu closes for it; a text field and a dialog keep the key
		await view.getByRole('group', { name: 'Start', exact: true }).getByRole('button', { name: 'Date presets' }).click();
		const presets = page.getByRole('menu', { name: 'Date presets' });
		await expect(presets.getByRole('menuitem', { name: 'Today' })).toBeVisible();
		await page.keyboard.press('/');
		await expect(presets).toBeHidden();
		await expect(findOf(view)).toBeFocused();
		await page.keyboard.press('Escape');
		expect(await takesKey(view.getByRole('textbox', { name: 'Maximum' }), { key: '/' })).toBe(false);
		await view.getByRole('group', { name: 'Start', exact: true }).getByRole('button').first().click();
		const editor = page.getByRole('dialog', { name: 'Universal Time (UTC)' });
		expect(await takesKey(editor.getByRole('button', { name: 'OK' }), { key: '/' })).toBe(false);
		await editor.getByRole('button', { name: 'Cancel' }).click();

		await chooseAll(view);
		await page.keyboard.press('/');
		await expect(popupOf(view)).toBeHidden();
	});

	test('another view and Update close it', async ({ page }) => {
		const view = await open(page);
		await switcherOf(view).click();
		await findOf(view).fill('encke');
		await page.goto('./#/graph');
		await expect(viewOf(page, 'graph')).toBeVisible();
		await page.goto('./#/ephemeris');
		await expect(switcherOf(view)).toBeVisible();
		await expect(popupOf(view)).toBeHidden();
		await switcherOf(view).click();
		await expect(findOf(view)).toHaveValue('');
		await page.goto('./#/update');
		await expect(page.getByRole('dialog', { name: 'Update' })).toBeVisible();
		await expect(popupOf(view)).toBeHidden();
	});

	test('its tooltip has the comet\'s values of the moment it shows', async ({ page }) => {
		const view = await open(page);
		await switcherOf(view).hover();
		await expect(switcherOf(view)).toHaveAttribute('title', `${BRIGHTEST}\nT: 03 Nov 2026 06:00:00\nP: -\nq: 0.812345 AU\nr: 0.865609 AU\nd: 1.474289 AU\nm: 9.72`);
		await page.mouse.move(0, 0);
		await page.clock.setFixedTime(VECTOR_NOW + 24 * 60 * MINUTE);
		await switcherOf(view).hover();
		await expect(switcherOf(view)).not.toHaveAttribute('title', /r: 0\.865609 AU/);
		await chooseComet(view, '1P/Halley');
		await expect(switcherOf(view)).toHaveAttribute('title', /^1P\/Halley\nT: 01 Aug 2061 12:31:23\nP: 75\.4705 years\n/);
	});

	test('it is wholly in the window, its list lower in a low one, also where the page is scrolled past the bar', async ({ page }) => {
		const view = await open(page);
		for (const size of [SIZES.desktop, SIZES.phone, { width: 1280, height: 420 }]) {
			await page.setViewportSize(size);
			await page.locator('#view').evaluate(element => { element.scrollTop = element.scrollHeight; });
			await page.keyboard.press('/');
			await expect(popupOf(view)).toBeVisible();
			const box = await popupOf(view).boundingBox();
			if (!box) throw new Error('no popup');
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.y).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(size.width);
			expect(box.y + box.height).toBeLessThanOrEqual(size.height);
			await expect(markedOf(view)).toBeInViewport({ ratio: 1 });
			await expect(quickOf(view, 'Closest to Sun')).toBeInViewport({ ratio: 1 });
			await findOf(view).press('Escape');
		}
	});
});

/**
 * what the bar says of a comet at an instant in Zagreb
 * @param {string} full
 * @param {number} instant
 */
function textsAt(full, instant) {
	const comet = SAMPLE_COMETS.find(c => c.full === full);
	if (!comet) throw new Error(`no ${full}`);
	const [record, previous] = [instant, instant - 1000].map(at => ephemeris(comet, instantToJd(at), ZAGREB));
	const arrow = (/** @type {'Magnitude' | 'Alt'} */ key) => (record[key] >= previous[key] ? '▲' : '▼');
	return { CurrentMag: `mag ${formatNumber(record.Magnitude, '0.00')} ${arrow('Magnitude')}`, CurrentAlt: `alt ${formatNumber(record.Alt, '0.0')}° ${arrow('Alt')}` };
}

test('the values are the comet\'s now, computed again once a minute, for another comet at once, and as the page shows again', async ({ page }) => {
	// on a phone only the magnitude shows
	await page.setViewportSize(SIZES.desktop);
	await page.clock.install({ time: new Date(VECTOR_NOW - MINUTE) });
	await page.clock.pauseAt(new Date(VECTOR_NOW));
	await seed(page, { database: SAMPLE, settings: { automaticUpdate: false, location: { name: 'Zagreb', ...ZAGREB } } });
	await page.goto('./#/ephemeris');
	const view = viewOf(page, 'ephemeris');
	const expectAt = async (/** @type {string} */ full, /** @type {number} */ instant) => {
		const texts = textsAt(full, instant);
		await expect(valueOf(view, 'CurrentMag')).toHaveText(texts.CurrentMag);
		await expect(valueOf(view, 'CurrentAlt')).toHaveText(texts.CurrentAlt);
	};
	const now = () => page.evaluate(() => Date.now());
	await expect(switcherOf(view)).toHaveText(BRIGHTEST);
	const shown = await now();
	await expectAt(BRIGHTEST, shown);
	await expect(valueOf(view, 'Tn')).toHaveText('perihelion in 15 days');
	await expect(valueOf(view, 'CurrentMag')).toHaveAttribute('title', 'Current magnitude');
	const first = String(await valueOf(view, 'CurrentAlt').textContent());

	await page.clock.runFor(MINUTE - 5000);
	await expect(valueOf(view, 'CurrentAlt')).toHaveText(first);
	await page.clock.runFor(5000);
	expect(textsAt(BRIGHTEST, shown + MINUTE).CurrentAlt).not.toBe(first);
	await expectAt(BRIGHTEST, shown + MINUTE);

	await page.clock.runFor(10_000);
	await chooseComet(view, '1P/Halley');
	await expectAt('1P/Halley', await now());
	await expect(valueOf(view, 'Tn')).toHaveText('perihelion in 12706 days');

	// a hidden page computes nothing, and has the values of then as it shows again
	const setVisibility = (/** @type {'hidden' | 'visible'} */ state) => page.evaluate(value => {
		Object.defineProperty(document, 'visibilityState', { value, configurable: true });
		document.dispatchEvent(new Event('visibilitychange'));
	}, state);
	await setVisibility('hidden');
	const paused = String(await valueOf(view, 'CurrentAlt').textContent());
	await page.clock.runFor(30 * MINUTE);
	await expect(valueOf(view, 'CurrentAlt')).toHaveText(paused);
	await setVisibility('visible');
	await expectAt('1P/Halley', await now());

	// and so does a view that shows again
	await visit(page, 'help');
	await page.clock.runFor(30 * MINUTE);
	await visit(page, 'ephemeris');
	await expectAt('1P/Halley', await now());
});

test('the altitude is there with a location only, and on a phone there is the magnitude alone', async ({ page }) => {
	await page.setViewportSize(SIZES.desktop);
	const view = await open(page, { located: true });
	await expect(valueOf(view, 'CurrentAlt')).toBeVisible();
	await page.setViewportSize(SIZES.phone);
	await expect(valueOf(view, 'CurrentMag')).toBeVisible();
	await expect(valueOf(view, 'CurrentAlt')).toBeHidden();
	await expect(valueOf(view, 'Tn')).toBeHidden();
	await page.setViewportSize(SIZES.desktop);
	await open(page);
	await expect(valueOf(view, 'CurrentMag')).toBeVisible();
	await expect(valueOf(view, 'Tn')).toBeVisible();
	await expect(valueOf(view, 'CurrentAlt')).toHaveCount(0);
});

test('One comet or All is each view\'s own, and on All the bar has no comet', async ({ page }) => {
	const view = await open(page);
	await expect(oneOf(view)).toHaveAttribute('aria-pressed', 'true');
	await expect(allOf(view)).toHaveAttribute('aria-pressed', 'false');
	await chooseAll(view);
	await expect(oneOf(view)).toHaveAttribute('aria-pressed', 'false');
	await expect(switcherOf(view)).toBeHidden();
	await expect(valueOf(view, 'CurrentMag')).toBeHidden();
	const graphView = await visit(page, 'graph');
	await expect(oneOf(graphView)).toHaveAttribute('aria-pressed', 'true');
	await chooseComet(graphView, '1P/Halley');
	await visit(page, 'ephemeris');
	await expect(allOf(view)).toHaveAttribute('aria-pressed', 'true');
	await oneOf(view).click();
	await expect(switcherOf(view)).toHaveText('1P/Halley');
	await expect(valueOf(view, 'CurrentMag')).toHaveText(/^mag 25\.59 /);
});

test('the bar is right under the navigation, as wide as the window, in the views that have it, and not while the database is empty', async ({ page }) => {
	await page.goto('./#/ephemeris');
	const view = viewOf(page, 'ephemeris');
	await expect(view.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(barOf(view)).toBeHidden();
	await page.keyboard.press('/');
	await expect(popupOf(view)).toBeHidden();

	await seed(page, { database: SAMPLE });
	await holdDatabase(page);
	await page.goto('./#/ephemeris');
	await page.reload();
	await expect(view.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(barOf(view)).toBeHidden();
	await landDatabase(page);
	for (const size of Object.values(SIZES)) {
		await page.setViewportSize(size);
		for (const key of ['ephemeris', 'graph']) {
			const bar = barOf(await visit(page, key));
			await expect(bar).toBeVisible();
			const box = await bar.boundingBox();
			const header = await page.locator('.shell-header').boundingBox();
			expect(box?.x).toBe(0);
			expect(box?.width).toBe(size.width);
			expect(box?.y).toBe(header && header.y + header.height);
			expect(await page.locator('#view').evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
		}
	}
	for (const key of ['database', 'orbit', 'elements']) await expect((await visit(page, key)).locator('.comet-bar')).toHaveCount(0);
});

test('over the whole MPC file it opens, and shows what is typed, at once', async ({ page }) => {
	const full = importElements([], 'MPC', FULL).comets;
	const view = await open(page, { database: FULL });
	await expect(allOf(view)).toHaveText('All 963');
	await switcherOf(view).click();
	await expect(optionsOf(view)).toHaveCount(963);
	await expect(markedOf(view)).toBeInViewport({ ratio: 1 });
	// how long after each letter, typed or deleted, the next frame is there, the middle one, ms
	const delay = await findOf(view).evaluate(async field => {
		const input = /** @type {HTMLInputElement} */ (field);
		const frame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));
		const delays = [];
		for (const text of ['c', 'c/', 'c/2', 'c/20', 'c/202', 'c/20', 'c/2', 'c', '']) {
			await frame();
			const start = performance.now();
			input.value = text;
			input.dispatchEvent(new InputEvent('input', { bubbles: true }));
			await frame();
			delays.push(performance.now() - start);
		}
		return delays.toSorted((a, b) => a - b)[4];
	});
	// with room for a slow machine
	expect(delay).toBeLessThan(250);
	await findOf(view).pressSequentially('linear');
	expect(await optionsOf(view).allTextContents()).toEqual(matchingComets(full, 'linear').map(comet => comet.full));
});
