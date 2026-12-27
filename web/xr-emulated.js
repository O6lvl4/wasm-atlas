import { XRDevice, metaQuest3 } from '/node_modules/iwer/build/iwer.module.js'
export async function headset(room) {
  const d = new XRDevice(metaQuest3); d.installRuntime({ forceInstall: true }); d.position.set(0, 1.6, 0)
  if (room) { const { SyntheticEnvironmentModule } = await import('/node_modules/@iwer/sem/build/es/index.js'); d.installSEM(SyntheticEnvironmentModule); await d.sem.loadDefaultEnvironment(room) }
  return d
}
export const frames = async (s, n = 4) => { const to = s.frames + n, end = Date.now() + 8000; while (s.frames < to) { if (s.error) throw new Error(s.error); if (Date.now() > end) throw new Error('no XR frames'); await new Promise(r => setTimeout(r, 10)) } }
