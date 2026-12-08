// returns the webgl context for a given canvas
// NOTE: the browser caches one context per canvas,
// so each canvas gets its own distinct context;
// contexts are intentionally NOT cached here so that
// multiple instances never share rendering state
export default function Gl(canvas) {
	var gl = canvas && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'));
	if (!gl) {
		throw 'No WebGL support';
	}
	return gl;
}

export class Shader {
	constructor(gl, vertSource, fragSource) {
		this.gl = gl;
		this.vertSource = vertSource;
		this.fragSource = fragSource;
		this.program = this.gl.createProgram();

		try {
			this.vertShader = this.compileShader(this.vertSource, this.gl.VERTEX_SHADER);
			this.fragShader = this.compileShader(this.fragSource, this.gl.FRAGMENT_SHADER);
		} catch (error) {
			this.gl.deleteProgram(this.program);
			delete this.program;
			console.error('Couldn\'t create shader: ', error);
			throw error;
		}

		this.gl.attachShader(this.program, this.vertShader);
		this.gl.deleteShader(this.vertShader);
		delete this.vertShader;
		this.gl.attachShader(this.program, this.fragShader);
		this.gl.deleteShader(this.fragShader);
		delete this.fragShader;
		this.gl.linkProgram(this.program);
	}

	/**
	 * Compiles shader source code into bytecode
	 *
	 * @param  {string} source Shader source code in plain text format
	 * @param  {enum} type     Shader type (e.g. gl.VERTEX_SHADER)
	 * @return {object}          Compiled shader
	 */
	compileShader(source, type) {
		try {
			var s = this.gl.createShader(type);
			this.gl.shaderSource(s, source);
			this.gl.compileShader(s);

			if (!this.gl.getShaderParameter(s, this.gl.COMPILE_STATUS)) {
				throw this.gl.getShaderInfoLog(s);
			}

			return s;
		} catch (error) {
			console.error(`Couldn't compile shader (${type}): `, source, error);
			throw error;
		}
	}

	/**
	 * Tells GL to use this shader as the current program
	 */
	useProgram() {
		this.gl.useProgram(this.program);
	}

	/**
	 * Releases the GL program
	 */
	destroy() {
		if (this.program) {
			this.gl.deleteProgram(this.program);
			delete this.program;
		}
	}
}

export class Texture {
	constructor(gl, source, id, pixelate) {
		this.gl = gl;
		this.source = source;
		this.texture = this.gl.createTexture();
		this.bind(id);

		this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.source);
		this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, true);

		this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MAG_FILTER, pixelate ? this.gl.NEAREST : this.gl.LINEAR);
		this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_MIN_FILTER, pixelate ? this.gl.NEAREST : this.gl.LINEAR);

		this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_S, this.gl.CLAMP_TO_EDGE);
		this.gl.texParameteri(this.gl.TEXTURE_2D, this.gl.TEXTURE_WRAP_T, this.gl.CLAMP_TO_EDGE);

		this.gl.bindTexture(this.gl.TEXTURE_2D, null);
	}

	/**
	 * Updates the texture from its source
	 */
	update() {
		this.bind();
		this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, true);
		this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.source);
		this.gl.bindTexture(this.gl.TEXTURE_2D, null);
	}

	/**
	 * Tells GL to use this texture
	 * @param {int} id The texture bound is `gl.TEXTURE0 + id`; default: 0
	 */
	bind(id) {
		var _id = id || this.lastBoundId || 0;
		this.gl.activeTexture(this.gl.TEXTURE0 + _id);
		this.gl.bindTexture(this.gl.TEXTURE_2D, this.texture);
		this.lastBoundId = _id;
	}

	/**
	 * Releases the GL texture
	 */
	destroy() {
		if (this.texture) {
			this.gl.deleteTexture(this.texture);
			delete this.texture;
		}
	}
}
