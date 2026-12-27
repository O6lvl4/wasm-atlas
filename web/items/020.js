import { ort, k, digits, classify } from '/web/ort.js'
export default async ({ stage }) => {
  await k.init(); const list = await digits(), url = '/.tools/models/mnist.onnx', eps = { WebNN: { name: 'webnn', deviceType: 'gpu' }, WebGPU: 'webgpu', CPU: 'wasm' }
  const probe = {
    WebNN: async () => { if (!navigator.ml) return 'API がない'; await navigator.ml.createContext({ deviceType: 'gpu' }); return '' },
    WebGPU: async () => (await navigator.gpu?.requestAdapter()) ? '' : 'アダプターがない', CPU: async () => '' }
  const seen = {}; for (const n in probe) seen[n] = await probe[n]().catch(e => String(e.message))
  const runs = []
  for (const off of [[], ['WebNN'], ['WebGPU'], ['CPU'], ['WebNN', 'WebGPU'], ['WebNN', 'WebGPU', 'CPU']]) {
    const c = k.choose(Object.keys(probe).map(name => ({ name, supported: seen[name] === '', allowed: !off.includes(name), note: seen[name] })))
    const r = c.name ? await classify(await ort.InferenceSession.create(url, { executionProviders: [eps[c.name]] }), list) : []
    const row = { off, route: c.name, reason: c.reason, guesses: r.map(x => x.guess) }; runs.push(row)
    const p = document.createElement('p'); p.textContent = `無効: ${off.join('、') || 'なし'} → ${c.name || 'なし'}（${c.reason}） ${row.guesses.join(' ')}`; stage.append(p)
  }
  return { seen, runs, shown: stage.textContent }
}
