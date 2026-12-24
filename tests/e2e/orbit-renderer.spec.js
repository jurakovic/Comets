// The orbit viewer's WebGL2 renderer in a real browser, on a canvas of its own: the orbit lines,
// the grid, the axes and the bodies where the camera's projection puts them, the orbits' colours by
// the side of the ecliptic, the lines' width, the shapes of the dots and the markers, what shows
// where two things meet, the lines kept while a comet is loaded, and a lost context.
import { expect, test } from './fixtures.js';
import { SAMPLE } from '../helpers/ephemeris.js';

/** device pixels per CSS pixel: a line is 6 device pixels wide, so its middle is all its colour */
const RATIO = 4;
const SIZE = { width: 300, height: 200 };
/** 1700-01-01, by when precession has turned the comets' orbits by 4° */
const JD = 2341972.5;

const comet = (/** @type {string} */ full) => /** @type {import('../../app/js/core/comets/comet.js').Comet} */ (SAMPLE.find(c => c.full === full));
const HALLEY = comet('1P/Halley');
const PONS = comet('12P/Pons-Brooks');

/**
 * a renderer on a canvas out of the page as window.orbit, with what the tests read from it. A
 * picture is read in the task that draws it, since the browser may clear the canvas after it
 * @param {import('@playwright/test').Page} page
 */
async function mountRenderer(page) {
	await page.goto('./#/help');
	await page.locator('[data-view="help"]').waitFor();
	await page.evaluate(async ({ ratio, size, jd }) => {
		const load = (/** @type {string} */ path) => import(new URL(`js/${path}`, location.href).href);
		const [{ createWebGlRenderer }, { cameraProjection, project }, { cometOrbitLine, dateRotation }, { planetOrbitLine }, { axisLines, gridLines }] = await Promise.all([
			load('ui/views/orbit/webgl-renderer.js'), load('core/orbit/camera.js'), load('core/astro/orbit-sampling.js'), load('core/astro/planets.js'), load('core/orbit/grid.js')
		]);
		const canvas = document.createElement('canvas');
		/** the points the renderer has uploaded, a number per line */
		const uploads = /** @type {number[]} */ ([]);
		const { bufferData } = WebGL2RenderingContext.prototype;
		WebGL2RenderingContext.prototype.bufferData = function (/** @type {any[]} */ ...args) {
			uploads.push(args[1].length / 3);
			return /** @type {any} */ (bufferData).apply(this, args);
		};
		let redraws = 0;
		const renderer = createWebGlRenderer(canvas, () => { redraws++; });
		const origin = { x: 0, y: 0, z: 0 };
		const orbit = {
			canvas,
			renderer,
			uploads,
			redraws: () => redraws,
			project,
			shown: renderer.resize({ ...size, ratio }),
			/** the core's grid and axes for a camera @param {any} camera @param {any} options */
			ruled(camera, options) {
				const projection = cameraProjection(camera, origin, size);
				return { grid: gridLines(projection, options), axes: axisLines(projection, options) };
			},
			/**
			 * the point of the scene at a place on the canvas, CSS pixels, so many AU from the origin
			 * towards the viewer @param {any} camera @param {{ x: number, y: number, depth?: number }} place
			 */
			pointAt(camera, { x, y, depth = 0 }) {
				const { rotation: m, halfWidth, halfHeight } = cameraProjection(camera, origin, size);
				const right = (2 * x / size.width - 1) * halfWidth;
				const up = (1 - 2 * y / size.height) * halfHeight;
				const [px, py, pz] = [0, 1, 2].map(k => right * m[k] + up * m[3 + k] + depth * m[6 + k]);
				return { x: px, y: py, z: pz };
			},
			/** draws a frame, of what it is given alone, and reads the picture @param {any} frame */
			picture({ camera = { h: 15, v: 70, zoom: 100 }, target = origin, jd: date = jd, ...drawn }) {
				const projection = cameraProjection(camera, target, size);
				renderer.draw({ jd: date, projection, grid: null, planetOrbits: [], cometOrbits: [], axes: [], dots: [], markers: [], ...drawn });
				const copy = new OffscreenCanvas(canvas.width, canvas.height);
				const context = /** @type {OffscreenCanvasRenderingContext2D} */ (copy.getContext('2d'));
				context.drawImage(canvas, 0, 0);
				const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
				/** the colour at a point in CSS pixels, `#RRGGBB` */
				const at = (/** @type {number} */ x, /** @type {number} */ y) => {
					const i = (Math.floor(y * ratio) * canvas.width + Math.floor(x * ratio)) * 4;
					return `#${[...data.slice(i, i + 3)].map(v => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
				};
				return { projection, data, at };
			},
			/** the points of a comet's or a planet's orbit in the scene @param {any} body */
			points(body, date = jd) {
				const line = typeof body === 'string' ? planetOrbitLine(body, date) : cometOrbitLine(body);
				const m = typeof body === 'string' ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : dateRotation(date);
				return Array.from({ length: line.length / 3 }, (_, k) => {
					const [x, y, z] = line.slice(3 * k, 3 * k + 3);
					return { x: m[0] * x + m[1] * y, y: m[3] * x + m[4] * y, z };
				});
			}
		};
		Object.assign(window, { orbit });
	}, { ratio: RATIO, size: SIZE, jd: JD });
}

const SPLIT = { upper: '#FFD700', lower: '#4682B4' };

for (const { name, body, zoom } of [
	{ name: 'a planet', body: 'Jupiter', zoom: 100 },
	{ name: 'a planet close up', body: 'Mercury', zoom: 1200 },
	{ name: 'a comet, turned to the ecliptic of date', body: HALLEY, zoom: 60 }
]) {
	test(`the orbit of ${name} lies where the projection puts it, in the colour of its side of the ecliptic`, async ({ page }) => {
		await mountRenderer(page);
		const found = await page.evaluate(({ body, zoom, colors, size }) => {
			const { orbit } = /** @type {any} */ (window);
			const orbits = typeof body === 'string' ? { planetOrbits: [{ planet: body, colors }] } : { cometOrbits: [{ comet: body, colors }] };
			const { projection, at } = orbit.picture({ camera: { h: 40, v: 50, zoom }, ...orbits });
			/** @type {Record<string, number>} */
			const seen = {};
			for (const point of orbit.points(body)) {
				const { x, y } = orbit.project(projection, point);
				// within the canvas, and not where the line changes its colour
				if (x < 1 || y < 1 || x > size.width - 1 || y > size.height - 1 || Math.abs(point.z) / projection.halfHeight * size.height < 2) continue;
				const key = `${point.z > 0 ? 'above' : 'below'} ${at(x, y)}`;
				seen[key] = (seen[key] ?? 0) + 1;
			}
			return { seen, corner: at(1, 1) };
		}, { body, zoom, colors: SPLIT, size: SIZE });
		expect(Object.keys(found.seen).sort()).toEqual([`above ${SPLIT.upper}`, `below ${SPLIT.lower}`]);
		expect(Math.min(...Object.values(found.seen))).toBeGreaterThan(20);
		expect(found.corner).toBe('#000000');
	});
}

test('a line changes its colour on the ecliptic, within a segment', async ({ page }) => {
	await mountRenderer(page);
	const { across, before, after } = await page.evaluate(({ comet, colors, size }) => {
		const { orbit } = /** @type {any} */ (window);
		const points = orbit.points(comet);
		const k = points.findIndex((/** @type {any} */ p, /** @type {number} */ i) => i > 0 && p.z * points[i - 1].z < 0);
		const [a, b] = [points[k - 1], points[k]];
		// the camera on the node, so close that the segment is far longer than the line is wide
		const t = a.z / (a.z - b.z);
		const target = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: 0 };
		const { projection, at } = orbit.picture({ camera: { h: 0, v: 0, zoom: 5000 }, target, cometOrbits: [{ comet, colors }] });
		const [from, to] = [a, b].map(p => orbit.project(projection, p));
		const length = Math.hypot(to.x - from.x, to.y - from.y);
		// the picture's colour so many CSS pixels along the segment from the node
		const along = (/** @type {number} */ d) => at(size.width / 2 + (to.x - from.x) / length * d, size.height / 2 + (to.y - from.y) / length * d);
		const [first, second] = a.z > 0 ? [colors.upper, colors.lower] : [colors.lower, colors.upper];
		return {
			across: length,
			before: [-3, -1, -0.5].map(d => along(d) === first),
			after: [0.5, 1, 3].map(d => along(d) === second)
		};
	}, { comet: HALLEY, colors: SPLIT, size: SIZE });
	expect(across).toBeGreaterThan(8);
	expect([...before, ...after]).toEqual(Array(6).fill(true));
});

for (const { name, width, frame } of [
	// down the canvas left of its middle, from above
	{ name: 'an orbit line', width: 1.5, frame: { planetOrbits: [{ planet: 'Earth', colors: { upper: '#FFFFFF', lower: '#FFFFFF' } }] } },
	{ name: 'an axis', width: 3, frame: { axes: [{ points: [-0.85, -0.2, 0, -0.8, 0.2, 0], width: 3, color: '#FFFFFF' }] } }
]) {
	test(`${name} is ${width} px wide, its edges antialiased`, async ({ page }) => {
		await mountRenderer(page);
		const { across, partial } = await page.evaluate(({ size, ratio, frame }) => {
			const { orbit } = /** @type {any} */ (window);
			const { data } = orbit.picture({ camera: { h: 0, v: 0, zoom: 1000 }, ...frame });
			const row = size.height / 2 * ratio;
			const reds = Array.from({ length: size.width * ratio / 2 }, (_, x) => data[(row * size.width * ratio + x) * 4]);
			return {
				across: reds.reduce((sum, red) => sum + red / 255, 0),
				// anywhere on it, a pixel partly covered
				partial: data.some((/** @type {number} */ value, /** @type {number} */ i) => i % 4 === 0 && value > 0 && value < 255)
			};
		}, { size: SIZE, ratio: RATIO, frame });
		expect(Math.abs(across - width * RATIO)).toBeLessThanOrEqual(0.5);
		expect(partial).toBe(true);
	});
}

test('the grid\'s lines and the axes lie where the projection puts them, each in its colour', async ({ page }) => {
	await mountRenderer(page);
	const { grid, axes, drawn } = await page.evaluate(({ size }) => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 50, zoom: 100 };
		const ruled = orbit.ruled(camera, { grid: true, axes: true, axesLabels: false, extent: 10 });
		/** the colours along lines, from a fifth of the way from an end to a fifth from the other @param {any} picture @param {any} points */
		const along = ({ projection, at }, points) => {
			const colours = new Set();
			for (let k = 0; k < points.length; k += 6) {
				const [ax, ay, az, bx, by, bz] = points.slice(k, k + 6);
				for (let t = 0.2; t <= 0.8; t += 0.05) {
					const { x, y } = orbit.project(projection, { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, z: az + (bz - az) * t });
					if (x > 0 && y > 0 && x < size.width && y < size.height) colours.add(at(x, y));
				}
			}
			return [...colours];
		};
		const axesPicture = orbit.picture({ camera, axes: ruled.axes });
		return {
			grid: along(orbit.picture({ camera, grid: ruled.grid }), ruled.grid.points),
			axes: ruled.axes.map((/** @type {any} */ axis) => along(axesPicture, axis.points)),
			drawn: { grid: [ruled.grid.color], axes: ruled.axes.map((/** @type {any} */ axis) => [axis.color]) }
		};
	}, { size: SIZE });
	expect(grid).toEqual(drawn.grid);
	expect(axes).toHaveLength(6);
	expect(axes).toEqual(drawn.axes);
});

for (const { name, alpha, writesDepth, over } of [
	{ name: 'an opaque grid hides what is behind it', alpha: 1, writesDepth: true, over: '#0000FF' },
	{ name: 'a faded grid hides nothing', alpha: 0.5, writesDepth: false, over: '#FF0000' }
]) {
	test(`${name}, and what is nearer shows`, async ({ page }) => {
		await mountRenderer(page);
		const shown = await page.evaluate(({ alpha, writesDepth }) => {
			const { orbit } = /** @type {any} */ (window);
			// from above: Earth's orbit under one line of the grid, over the other and over an axis
			const { projection, at } = orbit.picture({
				camera: { h: 0, v: 0, zoom: 1000 },
				grid: { points: [-2, 0.2, 1, 2, 0.2, 1, -2, -0.2, -1, 2, -0.2, -1], width: 4, color: '#0000FF', alpha, writesDepth },
				planetOrbits: [{ planet: 'Earth', colors: { upper: '#FF0000', lower: '#FF0000' } }],
				axes: [{ points: [-2, 0, -1, 2, 0, -1], width: 4, color: '#00FF00' }]
			});
			// the colour where the orbit crosses a line across the canvas, right of the Sun
			const crossing = (/** @type {number} */ y) => {
				const line = orbit.points('Earth');
				const k = line.findIndex((/** @type {any} */ p, /** @type {number} */ i) => i > 0 && p.x > 0 && (p.y - y) * (line[i - 1].y - y) <= 0);
				const [a, b] = [line[k - 1], line[k]];
				const { x: left, y: top } = orbit.project(projection, { x: a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y), y, z: 0 });
				return at(left, top);
			};
			const alone = orbit.project(projection, { x: 0, y: 0.2, z: 1 });
			return { nearGrid: crossing(0.2), farGrid: crossing(-0.2), farAxis: crossing(0), alone: at(alone.x, alone.y) };
		}, { alpha, writesDepth });
		expect(shown).toMatchObject({ nearGrid: over, farGrid: '#FF0000', farAxis: '#FF0000' });
		// over black
		expect(Math.abs(parseInt(shown.alone.slice(5), 16) - 255 * alpha)).toBeLessThanOrEqual(1);
		expect(shown.alone.slice(0, 5)).toBe('#0000');
	});
}

test('a dot is round, as large as it is to be, its edge antialiased', async ({ page }) => {
	await mountRenderer(page);
	const { area, partial, inside, outside } = await page.evaluate(({ ratio }) => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 50, zoom: 100 };
		const { data, at } = orbit.picture({ camera, dots: [{ position: orbit.pointAt(camera, { x: 100, y: 80 }), diameter: 8.5, color: '#FFFFFF' }] });
		let covered = 0, partial = 0;
		for (let i = 0; i < data.length; i += 4) {
			covered += data[i] / 255;
			if (data[i] > 0 && data[i] < 255) partial++;
		}
		/** the colours in 16 directions, so far from the middle @param {number} distance */
		const around = distance => [...new Set(Array.from({ length: 16 }, (_, k) => at(100 + distance * Math.cos(k * Math.PI / 8), 80 + distance * Math.sin(k * Math.PI / 8))))];
		return { area: covered / ratio ** 2, partial, inside: around(3.9), outside: around(4.6) };
	}, { ratio: RATIO });
	expect(Math.abs(area - Math.PI * 4.25 ** 2)).toBeLessThan(0.2);
	expect(partial).toBeGreaterThan(20);
	expect(inside).toEqual(['#FFFFFF']);
	expect(outside).toEqual(['#000000']);
});

test('a marker is four arms around its comet, up, down, left and right', async ({ page }) => {
	await mountRenderer(page);
	const { area, arms, around } = await page.evaluate(({ ratio }) => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 50, zoom: 100 };
		const { data, at } = orbit.picture({ camera, markers: [{ position: orbit.pointAt(camera, { x: 100, y: 80 }), from: 10, to: 14, width: 3, color: '#FFFFFF' }] });
		let covered = 0;
		for (let i = 0; i < data.length; i += 4) covered += data[i] / 255;
		/** the colours of the arms, so far out and to either side of their middle lines @param {number[][]} places */
		const of = places => [...new Set(places.flatMap(([out, aside]) => [-1, 1].flatMap(side => [
			at(100 + side * out, 80 + aside), at(100 + side * out, 80 - aside), at(100 + aside, 80 + side * out), at(100 - aside, 80 + side * out)
		])))];
		return {
			area: covered / ratio ** 2,
			arms: of([[10.4, 0], [13.6, 0], [10.4, 1.1], [13.6, 1.1]]),
			around: of([[9.6, 0], [14.4, 0], [10.4, 1.9], [13.6, 1.9]])
		};
	}, { ratio: RATIO });
	expect(Math.abs(area - 4 * 4 * 3)).toBeLessThan(0.2);
	expect(arms).toEqual(['#FFFFFF']);
	expect(around).toEqual(['#000000']);
});

test('the bodies show where the projection puts them, each in its colour, also one over the canvas\' edge', async ({ page }) => {
	await mountRenderer(page);
	const colours = await page.evaluate(() => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 50, zoom: 100 };
		const dots = [
			{ position: { x: 0, y: 0, z: 0 }, diameter: 7, color: '#FFA500' },
			{ position: { x: 3, y: -4, z: 1 }, diameter: 6, color: '#00FF00' },
			{ position: { x: -2, y: 1, z: -3 }, diameter: 3.5, color: '#464646' }
		];
		const { projection, at } = orbit.picture({ camera, dots: [...dots, { position: orbit.pointAt(camera, { x: -1, y: 20 }), diameter: 7, color: '#00FF00' }] });
		return [...dots.map(({ position }) => {
			const { x, y } = orbit.project(projection, position);
			return at(x, y);
		}), at(1, 20)];
	});
	expect(colours).toEqual(['#FFA500', '#00FF00', '#464646', '#00FF00']);
});

test('a planet\'s dot shows over its own orbit, all the way round', async ({ page }) => {
	await mountRenderer(page);
	const colours = await page.evaluate(() => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 70, zoom: 100 };
		const points = orbit.points('Jupiter');
		const colours = new Set();
		for (let k = 1; k < points.length - 1; k += 20) {
			const { projection, at } = orbit.picture({
				camera,
				planetOrbits: [{ planet: 'Jupiter', colors: { upper: '#FF0000', lower: '#FF0000' } }],
				dots: [{ position: points[k], diameter: 6, color: '#00FF00' }]
			});
			const [before, middle, after] = [k - 1, k, k + 1].map(i => orbit.project(projection, points[i]));
			const length = Math.hypot(after.x - before.x, after.y - before.y);
			for (const d of [-2, 0, 2]) colours.add(at(middle.x + (after.x - before.x) / length * d, middle.y + (after.y - before.y) / length * d));
		}
		return [...colours];
	});
	expect(colours).toEqual(['#00FF00']);
});

test('the nearer of a line and a body\'s dot or marker shows', async ({ page }) => {
	await mountRenderer(page);
	const shown = await page.evaluate(() => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 70, zoom: 100 };
		const position = orbit.pointAt(camera, { x: 100, y: 80, depth: 10 });
		return [5, 15].map(depth => {
			const [a, b] = [0, 200].map(x => orbit.pointAt(camera, { x, y: 80, depth }));
			const { at } = orbit.picture({
				camera,
				axes: [{ points: [a.x, a.y, a.z, b.x, b.y, b.z], width: 2, color: '#FF0000' }],
				dots: [{ position, diameter: 6, color: '#00FF00' }],
				markers: [{ position, from: 10, to: 14, width: 3, color: '#0000FF' }]
			});
			return { dot: at(100, 80), arm: at(112, 80) };
		});
	});
	expect(shown).toEqual([{ dot: '#00FF00', arm: '#0000FF' }, { dot: '#FF0000', arm: '#FF0000' }]);
});

test('the nearer of two dots shows, whichever is given first, its edge over the farther one', async ({ page }) => {
	await mountRenderer(page);
	const pictures = await page.evaluate(() => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 70, zoom: 100 };
		const near = { position: orbit.pointAt(camera, { x: 100, y: 80, depth: 3 }), diameter: 7, color: '#FF0000' };
		const far = { position: orbit.pointAt(camera, { x: 100, y: 80 }), diameter: 20, color: '#FFFFFF' };
		return [[near, far], [far, near]].map(dots => {
			const { at } = orbit.picture({ camera, dots });
			let reds = 255;
			for (let x = 94; x <= 106; x += 0.25) {
				for (let y = 74; y <= 86; y += 0.25) reds = Math.min(reds, parseInt(at(x, y).slice(1, 3), 16));
			}
			return { middle: at(100, 80), beside: at(106, 80), reds };
		});
	});
	// red over white leaves the red as it is; over the black of the canvas it would not
	expect(pictures).toEqual(Array(2).fill({ middle: '#FF0000', beside: '#FFFFFF', reds: 255 }));
});

test('of two bodies\' dots and markers the nearer body\'s shows, however large the other\'s', async ({ page }) => {
	await mountRenderer(page);
	const shown = await page.evaluate(() => {
		const { orbit } = /** @type {any} */ (window);
		const camera = { h: 40, v: 70, zoom: 100 };
		// so little apart in depth, AU, that a depth that goes with their size would turn them round
		return [-0.2, 0.2].map(depth => {
			const large = { position: orbit.pointAt(camera, { x: 100, y: 80 }), diameter: 7, color: '#FFA500' };
			const small = { position: orbit.pointAt(camera, { x: 100, y: 80, depth }), diameter: 3.5, color: '#464646' };
			// an arm of it over the middle of the large dot
			const marker = { position: orbit.pointAt(camera, { x: 88, y: 80, depth }), from: 10, to: 14, width: 3, color: '#FF0000' };
			return [{ dots: [large, small] }, { dots: [small, large] }, { dots: [large], markers: [marker] }].map(frame => orbit.picture({ camera, ...frame }).at(100, 80));
		});
	});
	expect(shown).toEqual([['#FFA500', '#FFA500', '#FFA500'], ['#464646', '#464646', '#FF0000']]);
});

test('where two orbits cross on the canvas the nearer shows, whichever is drawn first', async ({ page }) => {
	await mountRenderer(page);
	const { differing, nearer, wrong } = await page.evaluate(({ comets, size, ratio }) => {
		const { orbit } = /** @type {any} */ (window);
		const orbits = comets.map((comet, k) => ({ comet, colors: [{ upper: '#FF0000', lower: '#FF0000' }, { upper: '#0000FF', lower: '#0000FF' }][k] }));
		const camera = { h: 100, v: 75, zoom: 40 };
		const pictures = [[orbits[0]], [orbits[1]], orbits, [...orbits].reverse()].map(cometOrbits => orbit.picture({ camera, cometOrbits }));
		const [one, other, first, second] = pictures.map(picture => picture.data);
		const lines = comets.map(comet => orbit.points(comet).map((/** @type {any} */ point) => orbit.project(pictures[0].projection, point)));
		/** the depth of a line's nearest part over a point of the canvas, in CSS pixels */
		const depthAt = (/** @type {any[]} */ line, /** @type {number} */ x, /** @type {number} */ y) => {
			let depth = -Infinity;
			for (let k = 1; k < line.length; k++) {
				const a = line[k - 1], b = line[k];
				const dx = b.x - a.x, dy = b.y - a.y;
				const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
				// half the line's 1.5 px
				if (Math.hypot(a.x + dx * t - x, a.y + dy * t - y) <= 0.75) depth = Math.max(depth, a.depth + (b.depth - a.depth) * t);
			}
			return depth;
		};
		let differing = 0, wrong = 0;
		/** the pixels on both lines where each is clearly the nearer */
		const nearer = [0, 0];
		for (let i = 0; i < one.length; i += 4) {
			if (first[i] !== second[i] || first[i + 2] !== second[i + 2]) differing++;
			// both cover the whole pixel, and it is one of them: not the two in part, on the edge of an arc
			if (one[i] !== 255 || other[i + 2] !== 255 || first[i] !== 255 && first[i + 2] !== 255) continue;
			const x = (i / 4 % (size.width * ratio) + 0.5) / ratio;
			const y = (Math.floor(i / 4 / (size.width * ratio)) + 0.5) / ratio;
			const [a, b] = lines.map(line => depthAt(line, x, y));
			// closer in depth than this, the lines meet
			if (Math.abs(a - b) < 0.5) continue;
			const k = a > b ? 0 : 1;
			nearer[k]++;
			if (first[i + (k === 0 ? 0 : 2)] !== 255) wrong++;
		}
		return { differing, nearer, wrong };
	}, { comets: [HALLEY, PONS], size: SIZE, ratio: RATIO });
	expect(Math.min(...nearer)).toBeGreaterThan(0);
	expect(wrong).toBe(0);
	expect(differing).toBe(0);
});

test('a comet\'s line is made once while the comet is loaded, a planet\'s once for each date', async ({ page }) => {
	await mountRenderer(page);
	const uploads = await page.evaluate(({ comets: [halley, pons], jd }) => {
		const { orbit } = /** @type {any} */ (window);
		const colors = { upper: '#FFFFFF', lower: '#FFFFFF' };
		const drawn = (/** @type {number} */ date, /** @type {any[]} */ comets) => {
			orbit.uploads.length = 0;
			orbit.picture({ jd: date, planetOrbits: [{ planet: 'Mars', colors }], cometOrbits: comets.map(comet => ({ comet, colors })) });
			return [...orbit.uploads];
		};
		orbit.renderer.setOrbits([halley, pons]);
		const first = drawn(jd, [halley]);
		const again = drawn(jd, [halley, pons]);
		const later = drawn(jd + 1, [halley, pons]);
		orbit.renderer.setOrbits([pons]);
		orbit.renderer.setOrbits([pons, halley]);
		return { first, again, later, reloaded: drawn(jd + 1, [pons, halley]), points: [halley, pons].map(comet => orbit.points(comet).length) };
	}, { comets: [HALLEY, PONS], jd: JD });
	const [halley, pons] = uploads.points;
	expect(uploads).toMatchObject({ first: [301, halley], again: [pons], later: [301], reloaded: [halley] });
});

test('a lost context asks for the frame again once restored, and draws it as before', async ({ page }) => {
	await mountRenderer(page);
	const result = await page.evaluate(async ({ comet, colors }) => {
		const { orbit } = /** @type {any} */ (window);
		const frame = {
			...orbit.ruled({ h: 15, v: 70, zoom: 100 }, { grid: true, axes: true, axesLabels: false, extent: 5 }),
			planetOrbits: [{ planet: 'Jupiter', colors }],
			cometOrbits: [{ comet, colors }],
			dots: [{ position: { x: 1, y: 2, z: 3 }, diameter: 7, color: '#FFA500' }],
			markers: [{ position: { x: 1, y: 2, z: 3 }, from: 6, to: 10, width: 3, color: '#FF0000' }]
		};
		const before = orbit.picture(frame).data;
		const gl = orbit.canvas.getContext('webgl2');
		const extension = gl.getExtension('WEBGL_lose_context');
		const event = (/** @type {string} */ name) => new Promise(resolve => orbit.canvas.addEventListener(name, resolve, { once: true }));
		const lost = event('webglcontextlost');
		extension.loseContext();
		// before the page hears of it, and after
		orbit.picture(frame);
		await lost;
		// once the event is over: only then can the context be restored
		await new Promise(resolve => setTimeout(resolve));
		orbit.picture(frame);
		const whileLost = orbit.redraws();
		const restored = event('webglcontextrestored');
		extension.restoreContext();
		await restored;
		const after = orbit.picture(frame).data;
		return { whileLost, redraws: orbit.redraws(), lit: before.some((/** @type {number} */ v, /** @type {number} */ i) => i % 4 < 3 && v > 0), same: before.every((/** @type {number} */ v, /** @type {number} */ i) => v === after[i]) };
	}, { comet: HALLEY, colors: SPLIT });
	expect(result).toEqual({ whileLost: 0, redraws: 1, lit: true, same: true });
});

test('without WebGL2 there is no renderer', async ({ page }) => {
	await page.addInitScript(() => {
		HTMLCanvasElement.prototype.getContext = () => null;
	});
	await page.goto('./#/help');
	expect(await page.evaluate(async () => {
		const { createWebGlRenderer } = await import(new URL('js/ui/views/orbit/webgl-renderer.js', location.href).href);
		return createWebGlRenderer(document.createElement('canvas'), () => {});
	})).toBeNull();
});
