// The GL program every web renderer draws with: one triangle over the whole target, shaded by the
// fragment shader it's given.
const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`

/// `fragment` linked into a program on `gl`; when it won't build, it throws, saying `name` and why.
export function program(gl, fragment, name, vertex = VERTEX) {
    const compile = (type, text) => {
        const s = gl.createShader(type)
        gl.shaderSource(s, text)
        gl.compileShader(s)
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            const reason = gl.getShaderInfoLog(s)
            gl.deleteShader(s)
            throw new Error(`${name}: ${reason}`)
        }
        return s
    }
    const p = gl.createProgram()
    const shaders = []
    try {
        shaders.push(compile(gl.VERTEX_SHADER, vertex))
        shaders.push(compile(gl.FRAGMENT_SHADER, fragment))
        for (const shader of shaders) gl.attachShader(p, shader)
        gl.linkProgram(p)
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
            throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`)
        return p
    } catch (error) {
        gl.deleteProgram(p)
        throw error
    } finally {
        for (const shader of shaders) gl.deleteShader(shader)
    }
}
