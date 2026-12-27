import * as t from '/build/tables.js'
onmessage = async e => {
  await t.init(); const { canvas, samples, lo, hi } = e.data, x = canvas.getContext('2d'), W = canvas.width, H = canvas.height, b = t.extremes(new Uint8Array(samples.buffer), W), m = new Float32Array(b.buffer, b.byteOffset, W * 2), y = v => Math.min(H - 1, Math.floor((hi - v) / (hi - lo) * (H - 1) + 0.5))
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.fillStyle = '#76a9ff'; for (let c = 0; c < W; c++) x.fillRect(c, y(m[c * 2 + 1]), 1, y(m[c * 2]) - y(m[c * 2 + 1]) + 1)
  requestAnimationFrame(() => postMessage('drawn'))
}
