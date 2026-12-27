import { cluster, publish, apply, kubectl, get, tryKubectl } from '../infra/cluster.mjs'
import { until } from '../lib/tools.mjs'
const ns = 'atlas-61'
export default async c => {
  await cluster(c, ns)
  const { ref, digest } = await publish('build/echoargs.wasm', 'echoargs', 'v1')
  const pod = (name, spec, main) => ({ apiVersion: 'v1', kind: 'Pod', metadata: { name, namespace: ns }, spec: { restartPolicy: 'Never', terminationGracePeriodSeconds: 1, ...spec, containers: [{ name: 'main', ...main }] } })
  const onWasmNode = { nodeSelector: { 'atlas/wasm': 'yes' } }
  apply(JSON.stringify({ apiVersion: 'v1', kind: 'List', items: [
    pod('linux', onWasmNode, { image: 'alpine:3', command: ['sh', '-c', 'echo "linux $(uname -s) $(ls /bin/busybox)"; sleep 3600'] }),
    pod('wasm', { runtimeClassName: 'wasmtime' }, { image: ref, args: ['hello from', 'wasm'] }),
  ] }))
  const log = n => kubectl('logs', '-n', ns, n).text
  const phase = n => get('pod', '-n', ns, n).status.phase
  await until(() => phase('linux') === 'Running' && phase('wasm') === 'Succeeded', 120000).catch(() => { throw new Error(kubectl('get', 'events', '-n', ns).text.slice(-3000)) })
  c.equal('Linux Pod のログ', log('linux'), 'linux Linux /bin/busybox\n')
  c.equal('Wasm Pod のログ', log('wasm'), 'hello from wasm\n')
  c.equal('同じノードに共存し、Wasm の方だけが runtimeClassName を持つ', get('pods', '-n', ns).items.map(p => [p.metadata.name, p.spec.nodeName, p.spec.runtimeClassName ?? null]).sort(), [['linux', 'atlas-worker', null], ['wasm', 'atlas-worker', 'wasmtime']])
  // The class is what makes the difference: the same image without it does not run.
  apply(JSON.stringify(pod('wasm-by-runc', onWasmNode, { image: ref, args: ['hello'] })))
  const state = () => get('pod', '-n', ns, 'wasm-by-runc').status.containerStatuses?.[0].state
  await until(() => { const s = state(); return s?.terminated || /Err|BackOff/.test(s?.waiting?.reason) }, 60000)
  c.ok('RuntimeClass なしでは同じイメージは動かない', state().terminated?.exitCode !== 0 && tryKubectl('logs', '-n', ns, 'wasm-by-runc').text !== 'hello\n', state())
  c.measure('Wasm イメージ', digest)
}
