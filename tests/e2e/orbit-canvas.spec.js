// The orbit viewer's canvas in a real browser, mounted alone over the Help view: its size in the
// screen's own pixels, the frames it asks its owner for, the texts over the scene, its image, whether it
// takes the focus, and its message without WebGL2.
import { expect, test } from './fixtures.js';

/** @typedef {import('../../app/js/core/orbit/labels.js').SceneText} SceneText */

/**
 * mounts a canvas over the top of the page, which draws Jupiter's orbit, as window.orbit, with the
 * size of each frame asked for and the texts of the next one as window.texts, null for no frame
 * @param {import('@playwright/test').Page} page
 * @param {{ keys?: boolean }} [options]
 */
async function mountCanvas(page, { keys = true } = {}) {
	await page.goto('./#/help');
	await page.locator('[data-view="help"]').waitFor();
	await page.evaluate(async keys => {
		const load = (/** @type {string} */ path) => import(new URL(`js/${path}`, location.href).href);
		const [{ createOrbitCanvas }, { cameraProjection, OPENING_CAMERA }, { planetOrbits }] = await Promise.all([
			load('ui/views/orbit/orbit-canvas.js'), load('core/orbit/camera.js'), load('core/orbit/orbits.js')
		]);
		const box = document.createElement('div');
		box.id = 'probe';
		box.style.cssText = 'position: fixed; left: 0; top: 0; width: 100%; height: 300.4px; z-index: 10';
		/** @type {Array<{ width: number, height: number }>} */
		const sizes = [];
		const orbit = createOrbitCanvas((/** @type {{ width: number, height: number }} */ size) => {
			sizes.push(size);
			const { texts } = /** @type {any} */ (window);
			return texts && {
				jd: 2461332,
				projection: cameraProjection(OPENING_CAMERA, { x: 0, y: 0, z: 0 }, size),
				grid: null,
				planetOrbits: planetOrbits({ zoom: OPENING_CAMERA.zoom, orbits: new Set(['Jupiter']) }),
				cometOrbits: [],
				axes: [],
				dots: [],
				markers: [],
				texts
			};
		}, { label: 'Orbit viewer', keys });
		box.append(orbit.element);
		document.body.append(box);
		Object.assign(window, { orbit, sizes, texts: [] });
	}, keys);
	return page.locator('#probe').getByRole('img', { name: 'Orbit viewer' });
}

/** @param {import('@playwright/test').Page} page */
const sizes = page => page.evaluate(() => /** @type {any} */ (window).sizes);

/**
 * the canvas' pixels, its size on the page and its box's, and whether the texts' canvas over it is
 * the same
 * @param {import('@playwright/test').Locator} canvas
 */
const measure = canvas => canvas.evaluate(element => {
	const c = /** @type {HTMLCanvasElement} */ (element);
	const { width, height } = c.getBoundingClientRect();
	const box = /** @type {HTMLElement} */ (document.getElementById('probe')).getBoundingClientRect();
	const texts = /** @type {HTMLCanvasElement} */ (document.querySelector('#probe canvas[aria-hidden]'));
	const place = (/** @type {HTMLCanvasElement} */ canvas) => JSON.stringify([canvas.width, canvas.height, canvas.getBoundingClientRect()]);
	return {
		pixels: [c.width, c.height],
		textsToo: place(texts) === place(c),
		nearest: [box.width, box.height].map(side => Math.round(side * devicePixelRatio)),
		own: { width: c.width / devicePixelRatio, height: c.height / devicePixelRatio },
		// off the pixels' own size by the layout's rounding alone, to 1/64 px
		off: Math.max(Math.abs(width - c.width / devicePixelRatio), Math.abs(height - c.height / devicePixelRatio))
	};
});

test('the canvas has the box\'s device pixels, and a frame is asked for at its size, again after a resize', async ({ page }) => {
	const canvas = await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	const before = await measure(canvas);
	expect(before.pixels).toEqual(before.nearest);
	expect(before.textsToo).toBe(true);
	expect(before.off).toBeLessThanOrEqual(1 / 64);
	expect(await sizes(page)).toEqual([before.own]);

	await page.evaluate(() => { /** @type {HTMLElement} */ (document.getElementById('probe')).style.width = '300.3px'; });
	await expect.poll(async () => (await sizes(page)).length).toBe(2);
	const after = await measure(canvas);
	expect(after.pixels).toEqual(after.nearest);
	expect(after.textsToo).toBe(true);
	expect(after.pixels).not.toEqual(before.pixels);
	expect(await sizes(page)).toEqual([before.own, after.own]);

	await page.evaluate(() => /** @type {any} */ (window).orbit.draw());
	expect(await sizes(page)).toEqual([before.own, after.own, after.own]);
});

test('it shows the scene on black, in both themes', async ({ page }) => {
	const canvas = await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	for (const theme of ['light', 'dark']) {
		await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
		// as the page shows it, not the canvas alone
		const shown = await canvas.screenshot();
		const colours = await page.evaluate(async bytes => {
			const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
			const context = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d'));
			context.drawImage(bitmap, 0, 0);
			// within the edges, which the screenshot takes up to whole pixels
			const { data } = context.getImageData(2, 2, bitmap.width - 4, bitmap.height - 4);
			let black = 0, blue = 0;
			for (let i = 0; i < data.length; i += 4) {
				if (data[i] + data[i + 1] + data[i + 2] === 0) black++;
				else if (data[i + 2] >= Math.max(data[i], data[i + 1])) blue++;
			}
			return { black: black / (data.length / 4), blue, other: data.length / 4 - black - blue };
		}, [...shown]);
		expect(colours.black, theme).toBeGreaterThan(0.9);
		expect(colours.blue, theme).toBeGreaterThan(200);
		expect(colours.other, theme).toBe(0);
	}
});

test('the texts show over the scene, each at its place in its font and colour, those of the frame before gone', async ({ page }) => {
	await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	const texts = /** @type {SceneText[]} */ ([
		{ text: 'Jupiter', x: 40.5, y: 20.25, align: 'left', font: 'name', color: '#32CD32' },
		{ text: 'Vernal equinox', x: 40, y: 60, align: 'left', font: 'axis', color: '#808080' },
		{ text: '18 Oct 2026 00:00:00 UT', x: 300, y: 100, align: 'right', font: 'info', color: '#FFFFFF' }
	]);
	const { off, gone, colours, over } = await page.evaluate(async texts => {
		const { orbit } = /** @type {any} */ (window);
		const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('#probe canvas[aria-hidden]'));
		const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
		const family = getComputedStyle(document.documentElement).getPropertyValue('--font-ui');
		// 10 and 8.5 points in CSS pixels
		const fonts = { name: `${40 / 3}px ${family}`, axis: `${34 / 3}px ${family}`, info: `bold ${40 / 3}px ${family}` };
		const read = () => context.getImageData(0, 0, canvas.width, canvas.height).data;
		/** the box around what is painted, CSS pixels, and the colour of its fullest pixel */
		const painted = () => {
			const data = read();
			let [left, top, right, bottom, fullest] = [Infinity, Infinity, -Infinity, -Infinity, 3];
			for (let i = 3; i < data.length; i += 4) {
				if (data[i] === 0) continue;
				const x = (i - 3) / 4 % canvas.width, y = Math.floor((i - 3) / 4 / canvas.width);
				[left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
				if (data[i] > data[fullest]) fullest = i;
			}
			const color = `#${[...data.slice(fullest - 3, fullest)].map(v => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
			return { box: [left, top, right, bottom].map(v => v / devicePixelRatio), color };
		};
		const measuring = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(1, 1).getContext('2d'));
		measuring.textBaseline = 'top';
		const found = texts.map(text => {
			Object.assign(window, { texts: [text] });
			orbit.draw();
			const { box, color } = painted();
			measuring.font = fonts[text.font];
			measuring.textAlign = text.align;
			const { actualBoundingBoxLeft: l, actualBoundingBoxAscent: a, actualBoundingBoxRight: r, actualBoundingBoxDescent: d } = measuring.measureText(text.text);
			const wanted = [text.x - l, text.y - a, text.x + r, text.y + d];
			return { off: Math.max(...box.map((v, k) => Math.abs(v - wanted[k]))), color };
		});
		Object.assign(window, { texts: [] });
		orbit.draw();
		return {
			off: Math.max(...found.map(({ off }) => off)),
			colours: found.map(({ color }) => color),
			gone: read().every(value => value === 0),
			over: document.elementFromPoint(40, 20) === canvas
		};
	}, texts);
	expect(off).toBeLessThanOrEqual(2);
	expect(colours).toEqual(texts.map(({ color }) => color));
	expect(gone).toBe(true);
	expect(over).toBe(true);
});

test('hidden, it asks for no frame, and draws when it shows', async ({ page }) => {
	await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	const hide = (/** @type {boolean} */ hidden) => page.evaluate(async hidden => {
		/** @type {HTMLElement} */ (document.getElementById('probe')).hidden = hidden;
		// time for the change of the size to be reported
		await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		if (hidden) /** @type {any} */ (window).orbit.draw();
	}, hidden);
	await hide(true);
	expect(await sizes(page)).toHaveLength(1);
	await hide(false);
	await expect.poll(async () => (await sizes(page)).length).toBe(2);
});

test('without a frame the picture stays as it was, and there is none to save', async ({ page }) => {
	const canvas = await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	const before = await canvas.screenshot();
	const image = await page.evaluate(() => {
		Object.assign(window, { texts: null });
		/** @type {any} */ (window).orbit.draw();
		return /** @type {any} */ (window).orbit.image('image/png');
	});
	expect(image).toBeNull();
	expect(await sizes(page)).toHaveLength(2);
	expect((await canvas.screenshot()).equals(before)).toBe(true);
});

test('it takes the focus, as an application, only where its owner has keys', async ({ page }) => {
	for (const keys of [true, false]) {
		await mountCanvas(page, { keys });
		await expect(page.locator('#probe').getByRole('application', { name: 'Orbit viewer' })).toHaveCount(keys ? 1 : 0);
		await page.locator('#probe canvas').last().click();
		expect(await page.evaluate(() => document.activeElement?.closest('#probe') !== null)).toBe(keys);
		await page.reload();
	}
});

test('a lost context is restored and the frame drawn again', async ({ page }) => {
	const canvas = await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	await canvas.evaluate(async element => {
		const gl = /** @type {WebGL2RenderingContext} */ (/** @type {HTMLCanvasElement} */ (element).getContext('webgl2'));
		const extension = /** @type {WEBGL_lose_context} */ (gl.getExtension('WEBGL_lose_context'));
		const lost = new Promise(resolve => element.addEventListener('webglcontextlost', resolve, { once: true }));
		extension.loseContext();
		await lost;
		// once the event is over: only then can the context be restored
		await new Promise(resolve => setTimeout(resolve));
		extension.restoreContext();
	});
	await expect.poll(async () => (await sizes(page)).length).toBe(2);
});

test('its image is what shows, the texts over the scene, in PNG or JPEG, at its pixels; none while hidden or lost', async ({ page }) => {
	const canvas = await mountCanvas(page);
	await expect.poll(async () => (await sizes(page)).length).toBe(1);
	const images = await canvas.evaluate(async element => {
		const { orbit, sizes } = /** @type {any} */ (window);
		const scene = /** @type {HTMLCanvasElement} */ (element);
		const box = /** @type {HTMLElement} */ (document.getElementById('probe'));
		Object.assign(window, { texts: [{ text: '18 Oct 2026 00:00:00 UT', x: 40, y: 20, align: 'left', font: 'info', color: '#FFFFFF' }] });
		orbit.draw();
		// in the task that drew it, since the browser may clear the scene's canvas after it
		const drawn = [scene, /** @type {HTMLCanvasElement} */ (document.querySelector('#probe canvas[aria-hidden]'))].map(layer => {
			const copy = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(layer.width, layer.height).getContext('2d'));
			copy.drawImage(layer, 0, 0);
			return copy.getImageData(0, 0, layer.width, layer.height).data;
		});
		const read = async (/** @type {string} */ type) => {
			/** @type {Blob | null} */
			const blob = await orbit.image(type);
			if (!blob) return null;
			const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
			const context = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d'));
			context.drawImage(bitmap, 0, 0);
			const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
			// the pixels of each layer where it shows alone, and those of them the image has otherwise
			let orbits = 0, texts = 0, wrong = 0;
			for (let i = 0; i < data.length; i += 4) {
				const [lit, alpha] = [drawn[0][i + 2] > 0, drawn[1][i + 3]];
				if (alpha > 0 && alpha < 255) continue;
				if (alpha === 255) texts++;
				else if (lit) orbits++;
				const layer = drawn[alpha === 255 ? 1 : 0];
				if ([0, 1, 2].some(k => data[i + k] !== layer[i + k])) wrong++;
			}
			return { type: blob.type, size: [bitmap.width, bitmap.height], orbits: orbits > 200, texts: texts > 20, wrong };
		};
		const asked = sizes.length;
		// once the browser has shown the picture and may have cleared it
		await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
		const png = await read('image/png');
		const jpeg = await read('image/jpeg');
		const pixels = [scene.width, scene.height];
		const again = sizes.length - asked;
		// before the change is reported
		box.style.width = '300px';
		const resized = await read('image/png');
		const width = Math.round(300 * devicePixelRatio);
		box.hidden = true;
		const hidden = await read('image/png');
		box.hidden = false;
		const back = await read('image/png');
		/** @type {any} */ (scene.getContext('webgl2')).getExtension('WEBGL_lose_context').loseContext();
		return { png, jpeg, pixels, again, resized: resized?.size[0] === width, hidden, back: back !== null, lost: await read('image/png') };
	});
	expect(images.png).toEqual({ type: 'image/png', size: images.pixels, orbits: true, texts: true, wrong: 0 });
	expect(images.jpeg).toMatchObject({ type: 'image/jpeg', size: images.pixels });
	expect(images).toMatchObject({ again: 0, resized: true, hidden: null, back: true, lost: null });
});

test('without WebGL2 a message takes its place', async ({ page }) => {
	await page.addInitScript(() => {
		const { getContext } = HTMLCanvasElement.prototype;
		HTMLCanvasElement.prototype.getContext = function (/** @type {any[]} */ ...args) {
			return args[0] === 'webgl2' ? null : /** @type {any} */ (getContext).apply(this, args);
		};
	});
	const canvas = await mountCanvas(page);
	await expect(page.getByText('The orbit viewer needs WebGL2, which this browser does not support or has turned off.')).toBeVisible();
	await expect(canvas).toHaveCount(0);
	await page.evaluate(() => {
		const { orbit } = /** @type {any} */ (window);
		orbit.setOrbits([]);
		orbit.draw();
	});
	expect(await page.evaluate(() => /** @type {any} */ (window).orbit.image('image/png'))).toBeNull();
	expect(await sizes(page)).toEqual([]);
});
