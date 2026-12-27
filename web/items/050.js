import { start } from '/web/xr.js'
import { headset, frames } from '/web/xr-emulated.js'
export default async () => {
  const d = await headset(); d.primaryInputMode = 'hand'; const s = await start('hand'), h = d.hands.right; h.position.set(0.1, 1.2, -0.4); await frames(s, 8); s.balls = [{ id: 1, at: { x: 0.1, y: 1.2, z: -0.4 }, r: 0.3 }]
  for (let i = 0; i < 10; i++) { h.updatePinchValue(1); await frames(s, 25); h.updatePinchValue(0); await frames(s, 25) } const ten = { ...s.hold }
  h.connected = false; await frames(s, 10); const open_lost = { ...s.hold, tracked: s.tracked }; h.connected = true; await frames(s, 10)
  h.updatePinchValue(1); await frames(s, 25); const held = s.hold.held, a = { ...s.balls[0].at }; h.position.set(0.3, 1.2, -0.4); await frames(s, 6); const moved = { ...s.balls[0].at }; h.connected = false; h.position.set(0.8, 1.2, -0.4); await frames(s, 10); const lost = { ...s.balls[0].at }
  return { ten, open_lost, held, a, moved, lost, tracked: s.tracked }
}
