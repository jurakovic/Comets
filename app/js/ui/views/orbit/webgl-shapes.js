// The bodies' dots and the markers drawn with WebGL2: flat shapes that face the viewer, as large at
// every zoom, at their body's place on the canvas and in depth, but taken for a little nearer where
// they meet a line. INTERNALS.md, How the UI is written.
import { project } from '../../../core/orbit/camera.js';
import { createProgram, rgb } from './webgl-program.js';

/** @typedef {import('../../../core/orbit/bodies.js').Dot} Dot */
/** @typedef {import('../../../core/orbit/camera.js').Projection} Projection */
/** @typedef {import('../../../core/orbit/camera.js').ScenePoint} ScenePoint */
/** @typedef {import('../../../core/orbit/markers.js').Marker} Marker */

/**
 * a box with round corners: a disc when they are as round as it is large
 * @typedef {object} Shape
 * @property {number} x of its middle, CSS pixels from the left of the canvas
 * @property {number} y CSS pixels from the top
 * @property {number} depth its body's, AU from the camera's target towards the viewer: which of two
 *   shapes shows goes by it
 * @property {number} front the depth by which it hides a line, or a line hides it
 * @property {number} halfWidth CSS pixels
 * @property {number} halfHeight
 * @property {number} radius of its corners, CSS pixels
 * @property {string} color `#RRGGBB`
 */

/**
 * @typedef {object} ShapePainter
 * @property {(projection: Projection, dots: ReadonlyArray<Dot>, markers: ReadonlyArray<Marker>) => void} draw
 *   after the lines, which hide a shape or are hidden by it as its `front` says; of two shapes the one
 *   of the nearer body shows, and at the same depth the later, the markers after the dots
 */

/** the places of the attributes, of three numbers each */
const MIDDLE = 0;
const BOX = 1;
const FILL = 2;
/** the numbers a shape is */
const SHAPE = 9;

/**
 * how much nearer to the viewer than their body the shapes are taken for where they meet a line, in
 * times as far as they reach from it: its own orbit goes through its middle, and does not cross them
 * this way until the view is within about 18° of the orbit's plane
 */
const NEARER = 3;

// a shape is an instance of four vertices, the corners of its box, half a device pixel further out
// for its edges to fade in
const VERTEX_SHADER = `#version 300 es
layout(location = ${MIDDLE}) in vec3 middle;	// CSS pixels from the left and the top, and the depth against the lines, AU
layout(location = ${BOX}) in vec3 box;	// half its size and the radius of its corners, CSS pixels
layout(location = ${FILL}) in vec3 fill;
uniform vec2 halfSize;	// of the canvas, device pixels
uniform float halfDepth;	// AU from the target to the depth's ends
uniform float ratio;	// device pixels per CSS pixel
out vec2 at;	// from the middle, device pixels
flat out vec2 halfBox;
flat out float radius;
flat out vec3 paint;

void main() {
	halfBox = box.xy * ratio;
	radius = box.z * ratio;
	paint = fill;
	at = (vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.0 - 1.0) * (halfBox + 0.5);
	vec2 place = (middle.xy * ratio + at) / halfSize - 1.0;
	// the nearer to the viewer, the smaller the depth
	gl_Position = vec4(place.x, -place.y, -middle.z / halfDepth, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 at;
flat in vec2 halfBox;
flat in float radius;
flat in vec3 paint;
out vec4 color;

void main() {
	// the distance from the pixel's middle to the edge, less than 0 inside
	vec2 corner = abs(at) - halfBox + radius;
	float outside = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - radius;
	float covered = clamp(0.5 - outside, 0.0, 1.0);
	if (covered == 0.0) discard;
	color = vec4(paint, covered);
}`;

/**
 * the shapes of the dots and the markers, those of the farther bodies first
 * @param {Projection} projection
 * @param {ReadonlyArray<Dot>} dots
 * @param {ReadonlyArray<Marker>} markers
 * @returns {Shape[]}
 */
function shapesOf(projection, dots, markers) {
	/** AU in a CSS pixel */
	const scale = 2 * projection.halfHeight / projection.height;
	/**
	 * where the shapes of a body are
	 * @param {ScenePoint} position
	 * @param {number} reach how far they reach from it, CSS pixels
	 */
	const place = (position, reach) => {
		const { x, y, depth } = project(projection, position);
		return { x, y, depth, front: depth + NEARER * reach * scale };
	};
	const shapes = dots.map(({ position, diameter, color }) => {
		const radius = diameter / 2;
		return { ...place(position, radius), halfWidth: radius, halfHeight: radius, radius, color };
	});
	for (const { position, from, to, width, color } of markers) {
		const { x, y, depth, front } = place(position, to);
		const middle = (from + to) / 2;
		const along = (to - from) / 2;
		const across = width / 2;
		for (const side of [-1, 1]) {
			shapes.push(
				{ x, y: y + side * middle, depth, front, halfWidth: across, halfHeight: along, radius: 0, color },
				{ x: x + side * middle, y, depth, front, halfWidth: along, halfHeight: across, radius: 0, color }
			);
		}
	}
	return shapes.sort((a, b) => a.depth - b.depth);
}

/**
 * @param {WebGL2RenderingContext} gl
 * @returns {ShapePainter}
 */
export function createShapePainter(gl) {
	const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
	const uniforms = {
		halfSize: gl.getUniformLocation(program, 'halfSize'),
		halfDepth: gl.getUniformLocation(program, 'halfDepth'),
		ratio: gl.getUniformLocation(program, 'ratio')
	};
	const vertexArray = gl.createVertexArray();
	const buffer = gl.createBuffer();
	gl.bindVertexArray(vertexArray);
	gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
	for (const location of [MIDDLE, BOX, FILL]) {
		gl.enableVertexAttribArray(location);
		gl.vertexAttribPointer(location, 3, gl.FLOAT, false, SHAPE * Float32Array.BYTES_PER_ELEMENT, 3 * location * Float32Array.BYTES_PER_ELEMENT);
		gl.vertexAttribDivisor(location, 1);
	}

	return {
		draw(projection, dots, markers) {
			const shapes = shapesOf(projection, dots, markers);
			if (shapes.length === 0) return;
			const numbers = new Float32Array(shapes.length * SHAPE);
			shapes.forEach(({ x, y, front, halfWidth, halfHeight, radius, color }, k) => {
				numbers.set([x, y, front, halfWidth, halfHeight, radius, ...rgb(color)], k * SHAPE);
			});
			gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
			gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STREAM_DRAW);
			gl.useProgram(program);
			gl.uniform2f(uniforms.halfSize, gl.drawingBufferWidth / 2, gl.drawingBufferHeight / 2);
			gl.uniform1f(uniforms.halfDepth, projection.halfDepth);
			gl.uniform1f(uniforms.ratio, gl.drawingBufferWidth / projection.width);
			gl.bindVertexArray(vertexArray);
			// in their order, the nearer over the farther, so that an edge fades into what is behind it:
			// by their depth against the lines, a large one would hide a small one in front of it
			gl.depthMask(false);
			gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shapes.length);
			// the clearing of the next frame needs it
			gl.depthMask(true);
		}
	};
}
