// Lines drawn with WebGL2: each segment of a line as a quad as wide as the line on the screen,
// since WebGL's own lines are a device pixel wide, in one colour above the ecliptic and another
// below it, opaque or not. INTERNALS.md, How the UI is written.

/** @typedef {import('../../../core/astro/orbit-sampling.js').Matrix3} Matrix3 */
/** @typedef {import('../../../core/orbit/camera.js').Projection} Projection */
/** @typedef {import('../../../core/orbit/orbits.js').OrbitColors} OrbitColors */

/**
 * the points of a line, or of straight lines apart from each other, in the graphics memory
 * @typedef {object} Line
 * @property {WebGLVertexArrayObject} vertexArray
 * @property {WebGLBuffer} buffer
 * @property {boolean} apart whether each two points are a line of their own
 * @property {number} segments
 */

/**
 * how a line is drawn
 * @typedef {object} LineStyle
 * @property {number} width CSS pixels
 * @property {OrbitColors} colors
 * @property {number} [alpha] how opaque it is, 0 to 1; 1 if left out
 * @property {Matrix3} [turn] from the points' axes to the scene's, the ecliptic of date; none for
 *   points that are in the scene's
 */

/**
 * @typedef {object} LinePainter
 * @property {(apart?: boolean) => Line} create a line without points; apart: for straight lines
 *   apart from each other
 * @property {(line: Line, points: Float64Array) => void} setPoints x, y, z of each in turn, AU
 * @property {(line: Line) => void} remove
 * @property {(projection: Projection) => void} begin the camera that the lines drawn from now on
 *   are seen by
 * @property {(line: Line, style: LineStyle) => void} draw
 */

/** the places of the attributes: a segment's two ends */
const START = 0;
const END = 1;
/** bytes of a point: x, y and z as floats */
const POINT = 3 * Float32Array.BYTES_PER_ELEMENT;

/** the turn of points that are already in the scene's axes @type {Matrix3} */
const NO_TURN = Object.freeze(/** @type {const} */ ([1, 0, 0, 0, 1, 0, 0, 0, 1]));

// a segment is an instance of four vertices, two at each of its ends; the ends reach half a line's
// width further out, so that no gap opens where two segments meet at an angle, and so that one
// shorter than a pixel still shows
const VERTEX_SHADER = `#version 300 es
layout(location = ${START}) in vec3 start;
layout(location = ${END}) in vec3 end;
uniform mat3 turn;
uniform mat3 rotation;
uniform vec3 target;
uniform vec3 halfExtent;	// AU from the target to the sides, the top and the depth's ends
uniform vec2 halfSize;	// of the canvas, device pixels
uniform float halfWidth;	// of the line, device pixels
out float height;

void main() {
	vec3 a = turn * start;
	vec3 b = turn * end;
	vec3 from = rotation * (a - target) / halfExtent;
	vec3 to = rotation * (b - target) / halfExtent;
	vec2 span = (to.xy - from.xy) * halfSize;
	float size = length(span);
	vec2 along = size > 1e-6 ? span / size : vec2(1.0, 0.0);
	vec2 across = vec2(-along.y, along.x);
	bool atEnd = gl_VertexID > 1;
	vec2 corner = (atEnd ? along : -along) + (gl_VertexID % 2 == 0 ? across : -across);
	vec3 at = atEnd ? to : from;
	// the nearer to the viewer, the smaller the depth
	gl_Position = vec4(at.xy + corner * halfWidth / halfSize, -at.z, 1.0);
	// carried on to the end drawn, so that it is 0 where the line is on the ecliptic; as far as a
	// segment's length at most, for one that points at the viewer
	float reach = min(halfWidth / max(size, 1e-6), 1.0);
	height = atEnd ? b.z + (b.z - a.z) * reach : a.z + (a.z - b.z) * reach;
}`;

// the side of the ecliptic is each fragment's own: a segment through it changes colour on it
const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec3 upper;
uniform vec3 lower;
uniform float alpha;
in float height;
out vec4 color;

void main() {
	color = vec4(height >= 0.0 ? upper : lower, alpha);
}`;

/**
 * a colour's red, green and blue, 0 to 1
 * @param {string} color `#RRGGBB`
 * @returns {[number, number, number]}
 */
function rgb(color) {
	const value = Number(`0x${color.slice(1)}`);
	return [(value >> 16) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertexSource
 * @param {string} fragmentSource
 * @returns {WebGLProgram}
 */
function createProgram(gl, vertexSource, fragmentSource) {
	const program = gl.createProgram();
	for (const [type, source] of /** @type {const} */ ([[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]])) {
		const shader = gl.createShader(type);
		// none on a lost context
		if (!shader) continue;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
		// it goes with the program
		gl.deleteShader(shader);
	}
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
		const logs = (gl.getAttachedShaders(program) ?? []).map(shader => gl.getShaderInfoLog(shader));
		throw new Error(`the orbit viewer's shaders do not link: ${[gl.getProgramInfoLog(program), ...logs].filter(Boolean).join(' ')}`);
	}
	return program;
}

/**
 * @param {WebGL2RenderingContext} gl
 * @returns {LinePainter}
 */
export function createLinePainter(gl) {
	const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
	const uniform = (/** @type {string} */ name) => gl.getUniformLocation(program, name);
	const uniforms = {
		turn: uniform('turn'),
		rotation: uniform('rotation'),
		target: uniform('target'),
		halfExtent: uniform('halfExtent'),
		halfSize: uniform('halfSize'),
		halfWidth: uniform('halfWidth'),
		upper: uniform('upper'),
		lower: uniform('lower'),
		alpha: uniform('alpha')
	};
	/** device pixels per CSS pixel */
	let ratio = 1;

	return {
		create(apart = false) {
			const line = { vertexArray: gl.createVertexArray(), buffer: gl.createBuffer(), apart, segments: 0 };
			gl.bindVertexArray(line.vertexArray);
			gl.bindBuffer(gl.ARRAY_BUFFER, line.buffer);
			// each instance takes a point and the one after it, and the next one starts from the second
			// of them, or after both where they are a line of their own
			for (const [location, offset] of [[START, 0], [END, POINT]]) {
				gl.enableVertexAttribArray(location);
				gl.vertexAttribPointer(location, 3, gl.FLOAT, false, apart ? 2 * POINT : POINT, offset);
				gl.vertexAttribDivisor(location, 1);
			}
			return line;
		},
		setPoints(line, points) {
			gl.bindBuffer(gl.ARRAY_BUFFER, line.buffer);
			gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
			const count = points.length / 3;
			line.segments = line.apart ? count / 2 : Math.max(count - 1, 0);
		},
		remove({ vertexArray, buffer }) {
			gl.deleteVertexArray(vertexArray);
			gl.deleteBuffer(buffer);
		},
		begin({ rotation, target, halfWidth, halfHeight, halfDepth, width }) {
			const { drawingBufferWidth, drawingBufferHeight } = gl;
			gl.useProgram(program);
			// row by row, so transposed for WebGL
			gl.uniformMatrix3fv(uniforms.rotation, true, rotation);
			gl.uniform3f(uniforms.target, target.x, target.y, target.z);
			gl.uniform3f(uniforms.halfExtent, halfWidth, halfHeight, halfDepth);
			gl.uniform2f(uniforms.halfSize, drawingBufferWidth / 2, drawingBufferHeight / 2);
			ratio = drawingBufferWidth / width;
		},
		draw({ vertexArray, segments }, { width, colors: { upper, lower }, alpha = 1, turn = NO_TURN }) {
			gl.uniform1f(uniforms.halfWidth, width / 2 * ratio);
			gl.uniformMatrix3fv(uniforms.turn, true, turn);
			gl.uniform3fv(uniforms.upper, rgb(upper));
			gl.uniform3fv(uniforms.lower, rgb(lower));
			gl.uniform1f(uniforms.alpha, alpha);
			gl.bindVertexArray(vertexArray);
			gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, segments);
		}
	};
}
