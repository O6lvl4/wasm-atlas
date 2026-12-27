import * as g from '/build/graphics.js'
import { f32 } from '/web/gpu.js'
// A cubic from x=8 to x=92 whose x grows with t, so the true edge at a column is one number.
const P = [8, 60, 30, 0, 60, 110, 92, 20], BASE = 75
export default async ({ canvas }) => {
  await g.init(); const out = []
  const bez = (a, t) => { const u = 1 - t; return u ** 3 * P[a] + 3 * u * u * t * P[a + 2] + 3 * u * t * t * P[a + 4] + t ** 3 * P[a + 6] }
  const truth = x => { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; bez(0, m) < x ? lo = m : hi = m } return bez(1, (lo + hi) / 2) }
  for (const scale of [1, 8]) {
    const S = 100 * scale, gl = canvas(S, S).getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }), mesh = f32(g.curve_mesh(P, BASE, scale, 0.25))
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o }, p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a.x/50.-1.,1.-a.y/50.,0,1); }`)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(.4,.8,1,1); }`)); gl.linkProgram(p); gl.useProgram(p)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    gl.viewport(0, 0, S, S); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 2)
    const px = new Uint8Array(S * S * 4); gl.readPixels(0, 0, S, S, gl.RGBA, gl.UNSIGNED_BYTE, px)
    const lit = (x, y) => px[((S - 1 - y) * S + x) * 4 + 2] > 0; let worst = 0, columns = 0
    for (let x = 9 * scale; x < 91 * scale; x++) {
      const edge = truth((x + 0.5) / scale) * scale; if (Math.abs(edge - BASE * scale) < 3) continue
      const up = edge < BASE * scale; let y = Math.floor(BASE * scale) + (up ? -1 : 0); while (y >= 0 && y < S && lit(x, y)) y += up ? -1 : 1
      // The boundary lies between the last lit row and the first dark one: half a pixel is the sampling itself.
      worst = Math.max(worst, Math.abs((up ? y + 1 : y) - edge)); columns++
    }
    // The mesh itself, without the pixel grid.
    let chord = 0; const n = mesh.length / 12; for (let i = 0; i < n; i++) for (let k = 1; k < 8; k++) { const t = (i + k / 8) / n, x = bez(0, t), y = bez(1, t), [ax, ay, , , ] = mesh.subarray(i * 12), bx = mesh[i * 12 + 2], by = mesh[i * 12 + 3]; chord = Math.max(chord, Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / Math.hypot(bx - ax, by - ay) * scale) }
    out.push({ scale, pieces: n, columns, worst_px: worst, mesh_px: chord })
  }
  return { views: out }
}
