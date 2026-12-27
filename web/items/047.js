import { start } from '/web/xr.js'
import { headset, frames } from '/web/xr-emulated.js'
export default async () => {
  const d = await headset(), s = await start('select'), right = d.controllers.right; s.balls = [{ id: 1, at: { x: 0, y: 1.4, z: -3 }, r: 0.2 }, { id: 2, at: { x: 0, y: 1.45, z: -1.5 }, r: 0.2 }]
  const click = async yaw => { right.position.set(0, 1.4, 0); right.quaternion.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); await frames(s); right.updateButtonValue('trigger', 1); await frames(s); right.updateButtonValue('trigger', 0); await frames(s) }
  await click(0); const over = [...s.opened]; await click(Math.PI / 2); await click(Math.PI); const missed = { opened: [...s.opened], misses: s.misses }; s.balls = s.balls.filter(b => b.id === 1); await click(0); return { over, missed, alone: [...s.opened] }
}
