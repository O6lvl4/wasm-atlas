import { start } from '/web/xr.js'
import { headset, frames } from '/web/xr-emulated.js'
export default async () => {
  const d = await headset(), s = await start('modules'), out = []
  for (const x of [0, -0.4, 0.4]) { d.position.set(x, 1.6, 0); await frames(s); out.push({ x, views: s.views }) }
  return { nodes: s.balls.length, world: s.balls.map(b => b.at), out }
}
