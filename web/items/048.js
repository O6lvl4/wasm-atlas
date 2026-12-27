import { start } from '/web/xr.js'
import { headset, frames } from '/web/xr-emulated.js'
const look = (d, pitch) => d.quaternion.set(Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2))
export default async () => {
  const d = await headset('living_room'), s = await start('place'), right = d.controllers.right, press = async () => { right.updateButtonValue('trigger', 1); await frames(s); right.updateButtonValue('trigger', 0); await frames(s) }
  look(d, 1.2); await frames(s, 10); await press(); const before = { floor: s.floor, placed: s.balls.length, refused: s.refused }
  look(d, -1.2); await frames(s, 10); const seen = s.floor; await press(); const first = structuredClone(s.balls); look(d, -1.3); await frames(s, 6); await press()
  return { before, seen, first, after: structuredClone(s.balls) }
}
