import { ort, k, digits, classify, worst } from '/web/ort.js'
export default async () => {
  await k.init(); const list = await digits(), url = '/.tools/models/mnist.onnx'
  const cpu = await classify(await ort.InferenceSession.create(url, { executionProviders: ['wasm'] }), list), devices = []
  for (const deviceType of ['npu', 'gpu', 'cpu']) {
    const d = { asked: deviceType, api: 'ml' in navigator }
    try {
      const ctx = await navigator.ml.createContext({ deviceType, powerPreference: 'default' }); d.context = true
      for (const p of ['accelerated', 'cpuFallbackActive']) if (p in ctx) d[p] = ctx[p]
      const s = await ort.InferenceSession.create(url, { executionProviders: [{ name: 'webnn', deviceType }] }), r = await classify(s, list)
      Object.assign(d, { ran: true, right: r.filter(x => x.digit === x.guess).length, max_score_difference: worst(r, cpu), same_answers: r.every((x, i) => x.guess === cpu[i].guess), first_ms: r[0].ms, later_ms: r[5].ms })
    } catch (e) { d.refused = String(e.message ?? e).slice(0, 200) }
    devices.push(d)
  }
  return { cpu_right: cpu.filter(x => x.digit === x.guess).length, devices }
}
