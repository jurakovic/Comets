// The shell: routes, navigation, views kept between visits, and a view that fails to load.
import { expect, holdFile, test, VIEWS } from './fixtures.js';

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
