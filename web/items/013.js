import * as g from '/build/graphics.js'
import { f32 } from '/web/gpu.js'
export default async ({ canvas }) => {
  await g.init(); const W = 480, H = 360, el = canvas(W, H), gl = el.getContext('webgl2', { preserveDrawingBuffer: true }); if (!gl) throw new Error('no WebGL 2')
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o }
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
in vec4 a; uniform mat4 m; flat out float f; out vec4 clip; void main(){ clip = m * vec4(a.xyz,1); gl_Position = clip; f = a.w; }`)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; flat in float f; in vec4 clip; out vec4 o; void main(){ o = vec4(.25+.12*f,.9-.1*f,.95-.08*f,1); }`))
  gl.transformFeedbackVaryings(p, ['clip'], gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, g.cube(), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.enable(gl.DEPTH_TEST)
  const fb = gl.createBuffer(), u = gl.getUniformLocation(p, 'm')
  // Transform feedback returns the positions the GPU itself projected.
  const frame = turn => {
    gl.uniformMatrix4fv(u, false, new Float32Array(g.cube_matrix(turn, W / H))); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, fb); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, 36 * 16, gl.STREAM_READ)
    gl.beginTransformFeedback(gl.TRIANGLES); gl.drawArrays(gl.TRIANGLES, 0, 36); gl.endTransformFeedback(); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindBuffer(gl.COPY_READ_BUFFER, fb)
    const c = new Float32Array(144); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, c); gl.bindBuffer(gl.COPY_READ_BUFFER, null) // a buffer bound twice cannot take feedback
    const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return { screen: Array.from({ length: 36 }, (_, i) => [(c[i * 4] / c[i * 4 + 3] + 1) * W / 2, (1 - c[i * 4 + 1] / c[i * 4 + 3]) * H / 2]), px }
  }
  const dist = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])))
  const first = frame(0), steps = 60; let far = 0, last
  for (let i = 1; i <= steps; i++) { last = frame(i / steps); far = Math.max(far, dist(first.screen, last.screen)); await new Promise(requestAnimationFrame) }
  let lit = 0; for (let i = 0; i < first.px.length; i += 4) if (first.px[i + 1]) lit++
  return { renderer: gl.getParameter(gl.VERSION), steps, moved_on_the_way_px: far, back_at_start_px: dist(first.screen, last.screen), lit, error: undefined, gl_error: gl.getError() }
}
