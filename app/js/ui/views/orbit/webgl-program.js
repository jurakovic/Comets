// What the orbit viewer's WebGL2 painters share: a program made of its shaders, and a colour as
// WebGL takes it. INTERNALS.md, How the UI is written.

/**
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertexSource
 * @param {string} fragmentSource
 * @returns {WebGLProgram}
 */
export function createProgram(gl, vertexSource, fragmentSource) {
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
 * a colour's red, green and blue, 0 to 1
 * @param {string} color `#RRGGBB`
 * @returns {[number, number, number]}
 */
export function rgb(color) {
	const value = Number(`0x${color.slice(1)}`);
	return [(value >> 16) / 255, (value >> 8 & 255) / 255, (value & 255) / 255];
}
