import { start } from '/web/xr.js'
import { headset, frames } from '/web/xr-emulated.js'
export default async () => {
  const d = await headset('living_room'), s = await start('measure'), right = d.controllers.right, press = async () => { right.updateButtonValue('trigger', 1); await frames(s); right.updateButtonValue('trigger', 0); await frames(s) }, got = []
  // Looking straight down, the hit point is under the head: moving the head 1 m moves the point 1 m.
  d.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)
  for (let i = 0; i < 5; i++) { const z = -0.1 * i; d.position.set(-0.5, 1.6, z); await frames(s, 6); await press(); d.position.set(0.5, 1.6, z); await frames(s, 6); await press(); got.push({ metres: s.metres, points: s.points }) }
  return { got }
}
