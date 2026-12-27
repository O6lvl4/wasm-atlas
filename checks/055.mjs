import { containerd } from '../infra/containerd.mjs'
import { at, until } from '../lib/tools.mjs'
export default async c => {
  const d = await containerd(c)
  d.serve('wasmtime', d.fromWasm(at('build/counter-http.wasm'), 'atlas-counter'), 'counter')
  const get = path => { const r = d.exec('curl', '-s', '-m', '10', '-w', ' %{http_code}', `http://localhost:8080/${path}`); if (r.code) throw new Error(r.err); return r.text }
  await until(() => get('0') === '0 200')
  c.equal('連続 10 回とも 1', Array.from({ length: 10 }, () => get('')), Array(10).fill('1 200'))
  // The counter does count: five additions within one request.
  c.equal('1 回の中で 5 回足せば 5、次はまた 1', [get('5'), get('')], ['5 200', '1 200'])
}
