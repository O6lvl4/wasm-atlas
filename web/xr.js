// The headset app of items 46-50. /web/xr.html runs it on a real device;
// the checks run the same code on an emulated one.
import * as k from '/build/xr.js'
const mul = (m, x, y, z, w) => [0, 1, 2, 3].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i] * w)
const v = p => ({ x: p.x, y: p.y, z: p.z })
export const forward = m => ({ x: -m[8], y: -m[9], z: -m[10] })
export async function start(kind) {
  await k.init()
  const ar = kind === 'place' || kind === 'measure', gl = document.createElement('canvas').getContext('webgl2', { xrCompatible: true })
  const session = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { requiredFeatures: ['local-floor', ...(ar ? ['hit-test'] : []), ...(kind === 'hand' ? ['hand-tracking'] : [])] })
  await gl.makeXRCompatible?.(); session.updateRenderState({ baseLayer: new XRWebGLLayer(session, gl) })
  const space = await session.requestReferenceSpace('local-floor'), viewer = await session.requestReferenceSpace('viewer'), hits = ar ? await session.requestHitTestSource({ space: viewer }) : null
  const s = { kind, frames: 0, balls: ar ? [] : k.shelves(kind === 'modules' ? 15 : 5), opened: [], misses: 0, floor: null, refused: 0, points: [], metres: null, hold: k.open_hand(), views: [], session, error: null }
  const draw = painter(gl)
  session.addEventListener('select', e => {
    if (kind === 'select') { const p = e.frame.getPose(e.inputSource.targetRaySpace, space), id = k.pick(v(p.transform.position), forward(p.transform.matrix), s.balls); id ? s.opened.push(id) : s.misses++ }
    if (kind === 'place') { const n = k.place({ placed: s.balls, refused: s.refused }, s.floor ?? undefined); s.balls = n.placed; s.refused = n.refused }
    if (kind === 'measure') { const n = k.mark({ points: s.points, metres: s.metres ?? undefined, refused: s.refused }, s.floor ?? undefined); s.points = n.points; s.metres = n.metres ?? null; s.refused = n.refused }
  })
  const frame = (t, f) => {
    session.requestAnimationFrame(frame); try {
      const pose = f.getViewerPose(space); if (!pose) return
      if (hits) { const h = f.getHitTestResults(hits)[0]?.getPose(space)?.transform; s.floor = h && (kind === 'measure' || k.is_floor(h.matrix[5])) ? v(h.position) : null }
      if (kind === 'hand') for (const i of session.inputSources) {
        if (!i.hand || i.handedness !== 'right') continue
        const a = f.getJointPose(i.hand.get('thumb-tip'), space), b = f.getJointPose(i.hand.get('index-finger-tip'), space), tracked = !!(a && b), zero = { x: 0, y: 0, z: 0 }, ta = tracked ? v(a.transform.position) : zero, tb = tracked ? v(b.transform.position) : zero
        s.hold = k.pinch(s.hold, tracked, ta, tb, s.balls); if (tracked && s.hold.held) s.balls.find(x => x.id === s.hold.held).at = { x: (ta.x + tb.x) / 2, y: (ta.y + tb.y) / 2, z: (ta.z + tb.z) / 2 }
      } else s.tracked = false
      if (kind === 'hand') s.tracked = [...session.inputSources].some(i => i.hand && i.handedness === 'right' && f.getJointPose(i.hand.get('thumb-tip'), space))
      const layer = session.renderState.baseLayer; gl.bindFramebuffer(gl.FRAMEBUFFER, layer.framebuffer); gl.clearColor(0, 0, 0, ar ? 0 : 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      s.views = pose.views.map(w => { const q = layer.getViewport(w); gl.viewport(q.x, q.y, q.width, q.height); draw(w, s.balls, s.opened.at(-1)); return { eye: w.eye, at: v(w.transform.position), seen: s.balls.map(b => mul(w.transform.inverse.matrix, b.at.x, b.at.y, b.at.z, 1).slice(0, 3)) } }); s.frames++
    } catch (e) { s.error = String(e.stack) }
  }
  session.requestAnimationFrame(frame); return s
}
function painter(gl) {
  const sh = (t, c) => { const o = gl.createShader(t); gl.shaderSource(o, c); gl.compileShader(o); return o }, p = gl.createProgram()
  gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
in vec3 a; uniform mat4 proj, view; uniform vec4 ball; out vec3 n; void main(){ n = a; gl_Position = proj * view * vec4(a * ball.w * .58 + ball.xyz, 1); }`)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float; in vec3 n; uniform vec3 tint; out vec4 o; void main(){ o = vec4(tint * (.6 + .4 * n.y), 1); }`)); gl.linkProgram(p)
  const c = [-1, 1], tri = []; for (const [i, j, l] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const d of c) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[i] = d; q[j] = x; q[l] = y; tri.push(...q) }
  const b = gl.createBuffer(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tri), gl.STATIC_DRAW); const at = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0); const u = n => gl.getUniformLocation(p, n)
  return (w, balls, open) => { gl.useProgram(p); gl.bindVertexArray(vao); gl.enable(gl.DEPTH_TEST); gl.uniformMatrix4fv(u('proj'), false, w.projectionMatrix); gl.uniformMatrix4fv(u('view'), false, w.transform.inverse.matrix); for (const x of balls) { gl.uniform4f(u('ball'), x.at.x, x.at.y, x.at.z, x.r); gl.uniform3f(u('tint'), ...(x.id === open ? [1, .83, .4] : [.46, .66, 1])); gl.drawArrays(gl.TRIANGLES, 0, 36) } }
}
