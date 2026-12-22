// The graph chart: a graph model drawn on a Canvas 2D in the screen's own pixels, drawn again when
// its size, the device pixel ratio or the theme changes, with a tooltip for what the pointer is
// over, and its image for a save. INTERNALS.md, How the UI is written.
import { traceCurve } from '../../../core/graph/curve.js';
import { hoverAt, projection } from '../../../core/graph/hover.js';
import { graphLayout } from '../../../core/graph/layout.js';
import { el } from '../../dom.js';
import { watchTheme } from '../../shell/theme.js';

/** @typedef {import('../../../core/graph/model.js').GraphModel} GraphModel */
/** @typedef {import('../../../core/graph/model.js').GraphSeries} GraphSeries */
/** @typedef {import('../../../core/graph/layout.js').GraphLayout} GraphLayout */

/**
 * @typedef {object} GraphChart
 * @property {HTMLElement} element fills the box its owner gives it, its canvas to the nearest
 *   device pixel
 * @property {(type: string) => Promise<Blob | null>} image the chart as it shows, a pixel per device
 *   pixel, encoded as the media type (`image/png`, `image/jpeg`); null while it is hidden
 * @property {() => void} destroy stops following the size, the screen and the theme
 */

/**
 * @typedef {object} Theme the chart's colours and font, from the theme's custom properties
 * @property {string} background
 * @property {string} text
 * @property {string} font
 */

/** the fonts in CSS pixels, and their line height */
const LABEL_SIZE = 12;
const TITLE_SIZE = 15;
const LINE_HEIGHT = 1.25;
/** the tooltip's distance from the pointer */
const OFFSET = 12;

/** @param {Element} element */
function themeOf(element) {
	const style = getComputedStyle(element);
	const value = (/** @type {string} */ name) => style.getPropertyValue(name).trim();
	return Object.freeze({ background: value('--color-graph-bg'), text: value('--color-graph-text'), font: value('--font-ui') || 'sans-serif' });
}

/**
 * where lines a whole number of device pixels wide lie on whole ones, so that they stay sharp; in
 * device pixels, for drawing without the canvas' scale: under it the rounding of a line's width and
 * place spills a little of its colour into the pixel beside it
 * @param {number} ratio device pixels per CSS pixel
 */
function pixelGrid(ratio) {
	const width = Math.max(1, Math.round(ratio));
	const offset = width % 2 === 1 ? 0.5 : 0;
	return {
		ratio,
		width,
		half: width / 2,
		// the middle of the line at a CSS position, across or down
		snap: (/** @type {number} */ v) => Math.round(v * ratio - offset) + offset
	};
}

/**
 * the titles, the labels, the axes along the top and the left of the plot, and their ticks
 * @param {CanvasRenderingContext2D} context
 * @param {GraphLayout} layout
 * @param {Theme} theme
 * @param {ReturnType<typeof pixelGrid>} grid
 */
function paintFrame(context, layout, theme, grid) {
	const { area, title, timeTitle, valueTitle, tickLength } = layout;
	context.fillStyle = theme.text;
	context.textBaseline = 'top';
	if (title) {
		context.font = `${TITLE_SIZE}px ${theme.font}`;
		context.textAlign = 'center';
		context.fillText(title.text, title.x, title.y);
	}
	context.font = `${LABEL_SIZE}px ${theme.font}`;
	context.textAlign = 'right';
	context.fillText(timeTitle.text, timeTitle.x, timeTitle.y);
	context.textAlign = 'center';
	for (const tick of layout.timeTicks) context.fillText(tick.label, tick.labelX, layout.timeLabelY);
	context.textAlign = 'right';
	context.textBaseline = 'middle';
	for (const tick of layout.valueTicks) {
		if (tick.label !== null) context.fillText(tick.label, layout.valueLabelX, tick.y);
	}
	// read upwards, ending at the top of the axis
	context.save();
	context.translate(valueTitle.x, valueTitle.y);
	context.rotate(-Math.PI / 2);
	context.fillText(valueTitle.text, 0, 0);
	context.restore();

	const { half, snap } = grid;
	const left = snap(area.left);
	const top = snap(area.top);
	context.save();
	context.resetTransform();
	context.beginPath();
	context.moveTo(snap(area.left + area.width) + half, top);
	context.lineTo(left, top);
	context.lineTo(left, snap(area.top + area.height) + half);
	for (const tick of layout.timeTicks) {
		context.moveTo(snap(tick.x), snap(area.top - tickLength) - half);
		context.lineTo(snap(tick.x), top);
	}
	for (const tick of layout.valueTicks) {
		context.moveTo(snap(area.left - tickLength) - half, snap(tick.y));
		context.lineTo(left, snap(tick.y));
	}
	context.strokeStyle = theme.text;
	context.lineWidth = grid.width;
	context.stroke();
	context.restore();
}

/**
 * what a series traces on the plot, by its kind
 * @typedef {object} Painting
 * @property {CanvasRenderingContext2D} context in device pixels, as the grid
 * @property {ReturnType<typeof projection>} at
 * @property {ReturnType<typeof pixelGrid>} grid
 * @property {Map<ReadonlyArray<number>, Float64Array>} xs the value series' x on the chart, which
 *   they share
 */

/**
 * @param {GraphSeries} series
 * @param {Painting} painting
 */
function verticalLine({ x, y }, { context, at, grid: { width, half, snap } }) {
	const left = snap(at.x(x[0]));
	context.moveTo(left, snap(at.y(y[0])) - half);
	context.lineTo(left, snap(at.y(y[1])) + half);
	context.lineWidth = width;
}

/** @type {Readonly<Record<GraphSeries['kind'], (series: GraphSeries, painting: Painting) => void>>} */
const PAINTERS = Object.freeze({
	value(series, { context, at, grid, xs }) {
		let x = xs.get(series.x);
		if (!x) {
			x = Float64Array.from(series.x, at.x);
			xs.set(series.x, x);
		}
		context.scale(grid.ratio, grid.ratio);
		traceCurve(context, x, Float64Array.from(series.y, at.y));
		context.lineWidth = 1;
	},
	perihelion: verticalLine,
	now: verticalLine
});

/**
 * the series in their order, the last on top, within the plot
 * @param {CanvasRenderingContext2D} context
 * @param {GraphModel} model
 * @param {GraphLayout} layout
 * @param {ReturnType<typeof pixelGrid>} grid
 */
function paintSeries(context, model, { area }, grid) {
	const painting = { context, at: projection(model, area), grid, xs: new Map() };
	const { half, snap } = grid;
	const left = snap(area.left) - half;
	const top = snap(area.top) - half;
	context.save();
	context.resetTransform();
	// a line on the plot's edge is drawn whole
	context.beginPath();
	context.rect(left, top, snap(area.left + area.width) + half - left, snap(area.top + area.height) + half - top);
	context.clip();
	context.lineJoin = 'round';
	for (const series of model.series) {
		context.save();
		context.beginPath();
		PAINTERS[series.kind](series, painting);
		context.strokeStyle = series.color;
		context.stroke();
		context.restore();
	}
	context.restore();
}

/**
 * a chart of the model, drawn once its element is laid out
 * @param {GraphModel} model
 * @returns {GraphChart}
 */
export function createGraphChart(model) {
	const canvas = el('canvas', { class: 'graph-chart__canvas', role: 'img', 'aria-label': [model.valueAxis.title, model.title ?? ''].filter(Boolean).join(', ') });
	const tooltip = el('div', { class: 'graph-chart__tooltip', role: 'tooltip', hidden: true });
	const element = el('div', { class: 'graph-chart' }, canvas, tooltip);
	/** what the last draw was for: the element's size in CSS pixels, and the device pixel ratio */
	let box = { width: 0, height: 0 };
	let ratio = 0;
	/** @type {GraphLayout | null} */
	let layout = null;
	let drawnTheme = '';
	/** what the tooltip shows, kept while the pointer stays over the same */
	let shown = '';

	/**
	 * draws for the size and the ratio the chart shows at, unless it is drawn for them: a zoom step
	 * changes both, and reports them in either order
	 */
	function follow() {
		const { width, height } = element.getBoundingClientRect();
		if (width === box.width && height === box.height && devicePixelRatio === ratio) return;
		box = { width, height };
		draw();
	}

	function draw() {
		hideTooltip();
		ratio = devicePixelRatio;
		const context = canvas.getContext('2d');
		// a pixel of its own per device pixel
		const width = Math.round(box.width * ratio);
		const height = Math.round(box.height * ratio);
		// hidden, or not laid out yet
		if (!context || width === 0 || height === 0) {
			layout = null;
			return;
		}
		const theme = themeOf(element);
		drawnTheme = JSON.stringify(theme);
		canvas.width = width;
		canvas.height = height;
		// shown at the size of its own pixels: at the box's, whose edges can lie within a device pixel,
		// the browser would stretch them over one more or one fewer
		const size = { width: width / ratio, height: height / ratio };
		canvas.style.width = `${size.width}px`;
		canvas.style.height = `${size.height}px`;
		context.fillStyle = theme.background;
		context.fillRect(0, 0, width, height);
		context.scale(ratio, ratio);
		context.font = `${LABEL_SIZE}px ${theme.font}`;
		layout = graphLayout(model, size, {
			width: text => context.measureText(text).width,
			lineHeight: Math.ceil(LABEL_SIZE * LINE_HEIGHT),
			titleHeight: Math.ceil(TITLE_SIZE * LINE_HEIGHT)
		});
		const grid = pixelGrid(ratio);
		paintFrame(context, layout, theme, grid);
		paintSeries(context, model, layout, grid);
	}

	function hideTooltip() {
		tooltip.hidden = true;
		shown = '';
	}

	/** @param {PointerEvent} event */
	function hover({ offsetX, offsetY }) {
		const found = layout && hoverAt(model, layout.area, offsetX, offsetY);
		if (!found) {
			hideTooltip();
			return;
		}
		const text = [found.title, ...found.lines].join('\n');
		if (text !== shown) {
			shown = text;
			tooltip.replaceChildren(el('div', { class: 'graph-chart__tooltip-title' }, found.title), ...found.lines.map(line => el('div', {}, line)));
		}
		tooltip.hidden = false;
		// above and right of the pointer, or where there is room
		const { offsetWidth: width, offsetHeight: height } = tooltip;
		const x = offsetX + OFFSET + width <= box.width ? offsetX + OFFSET : offsetX - OFFSET - width;
		const y = offsetY - OFFSET - height >= 0 ? offsetY - OFFSET - height : offsetY + OFFSET;
		tooltip.style.left = `${Math.max(0, x)}px`;
		tooltip.style.top = `${Math.max(0, y)}px`;
	}

	canvas.addEventListener('pointermove', hover);
	canvas.addEventListener('pointerdown', hover);
	// a touch leaves as it lifts: its tooltip stays until the next touch
	canvas.addEventListener('pointerleave', event => {
		if (event.pointerType !== 'touch') hideTooltip();
	});

	const resizes = new ResizeObserver(follow);
	resizes.observe(element);
	/** @type {() => void} */
	let stopResolution = () => {};
	// the device pixel ratio changes with the zoom, and from one screen to another
	const watchResolution = () => {
		const media = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
		const changed = () => {
			stopResolution();
			watchResolution();
			follow();
		};
		media.addEventListener('change', changed);
		stopResolution = () => media.removeEventListener('change', changed);
	};
	watchResolution();
	const stopTheme = watchTheme(() => {
		if (JSON.stringify(themeOf(element)) !== drawnTheme) draw();
	});

	return {
		element,
		image(/** @type {string} */ type) {
			// as it shows, also before a change of its size or of the ratio is reported
			follow();
			if (!layout) return Promise.resolve(null);
			return new Promise(resolve => canvas.toBlob(resolve, type));
		},
		destroy() {
			resizes.disconnect();
			stopResolution();
			stopTheme();
		}
	};
}
