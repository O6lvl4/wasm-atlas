import * as t from '/build/tables.js'
onmessage = async e => {
  await t.init(); const { canvas, samples, lo, hi } = e.data, w = canvas.width, h = canvas.height
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(t.chart(new Uint8Array(samples.buffer), w, h, lo, hi)), w, h), 0, 0)
  requestAnimationFrame(() => postMessage('drawn'))
}
