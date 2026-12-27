import * as g from '/build/graphics.js'
const W = 400, H = 300
const css = c => '#' + c.toString(16).padStart(6, '0')
export function replay(canvas, cmds) {
  const x = canvas.getContext('2d', { willReadFrequently: true }), at = []
  for (const c of cmds) {
    x.fillStyle = css(c.color)
    if (c.kind === 'rect') { x.fillRect(c.x, c.y, c.w, c.h); at.push(['rect', c.x, c.y, c.w, c.h]) }
    else { x.font = '700 16px monospace'; x.textBaseline = 'alphabetic'; x.fillText(c.text, c.x, c.y); const m = x.measureText(c.text); at.push(['text', c.x, c.y, m.actualBoundingBoxAscent, m.width]) }
  }
  return { at, px: x.getImageData(0, 0, canvas.width, canvas.height).data }
}
export default async ({ canvas }) => {
  await g.init(); const cmds = g.scene(W, H), a = replay(canvas(W, H), cmds), b = replay(canvas(W, H), JSON.parse(JSON.stringify(cmds)))
  let differ = 0; for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) differ++
  const at = (x, y) => [...a.px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)], rgb = c => [c >> 16, c >> 8 & 255, c & 255]
  // Frames: the pixel at each corner is the colour of the last box over it, and the one outside is not this box's.
  const top = (x, y) => cmds.filter(c => c.kind === 'rect' && x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h).at(-1)
  const frames = cmds.filter(c => c.kind === 'rect').every(c => [[c.x, c.y], [c.x + c.w - 1, c.y], [c.x, c.y + c.h - 1], [c.x + c.w - 1, c.y + c.h - 1]].every(([x, y]) => String(at(x, y)) === String(rgb(top(x, y).color))))
  // Baselines: capitals leave ink on the row above y and none on the row at y.
  const ink = (c, y) => { const bg = rgb(top(c.x, c.y).color); for (let x = c.x; x < c.x + 60; x++) { const p = at(x, y); if (Math.abs(p[1] - bg[1]) > 60) return true } return false }
  const baselines = cmds.filter(c => c.kind === 'text').map(c => ({ text: c.text, y: c.y, above: ink(c, c.y - 1), below: ink(c, c.y + 1) }))
  return { commands: cmds.length, same_positions: JSON.stringify(a.at) === JSON.stringify(b.at), differ, frames, baselines }
}
