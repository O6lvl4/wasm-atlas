import { cluster, publish, apply, tryKubectl, get, pods, ready } from '../infra/cluster.mjs'
import { until } from '../lib/tools.mjs'
const ns = 'atlas-62'
export default async c => {
  await cluster(c, ns)
  const { ref } = await publish('build/worker.wasm', 'worker', 'v1')
  c.equal('対応・未対応の 2 台で、どちらにも taint はない', get('nodes').items.map(n => [n.metadata.name, n.metadata.labels['atlas/wasm'] ?? null, (n.spec.taints ?? []).length]).sort(), [['atlas-control-plane', null, 0], ['atlas-worker', 'yes', 0]])
  const deploy = (name, spec, main) => ({ apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name, namespace: ns }, spec: { replicas: 3, selector: { matchLabels: { app: name } },
    template: { metadata: { labels: { app: name } }, spec: { ...spec, terminationGracePeriodSeconds: 1, containers: [{ name: 'main', ...main }] } } } })
  apply(JSON.stringify(deploy('wasm', { runtimeClassName: 'wasmtime' }, { image: ref })))
  await until(() => pods(ns, 'app=wasm').filter(ready).length === 3, 120000)
  c.equal('3 個の Wasm Pod がすべて対応ノードにある', pods(ns, 'app=wasm').map(p => p.spec.nodeName), Array(3).fill('atlas-worker'))
  c.equal('条件は Deployment ではなく RuntimeClass が足した', [get('deployment', '-n', ns, 'wasm').spec.template.spec.nodeSelector ?? null, pods(ns, 'app=wasm')[0].spec.nodeSelector], [null, { 'atlas/wasm': 'yes' }])
  // The other node is open to Pods, and Wasm fails on it.
  apply(JSON.stringify(deploy('linux', {}, { image: 'alpine:3', command: ['sleep', '3600'] })))
  await until(() => pods(ns, 'app=linux').filter(ready).length === 3, 120000)
  c.ok('通常の Pod は未対応ノードにも載る', pods(ns, 'app=linux').some(p => p.spec.nodeName === 'atlas-control-plane'), pods(ns, 'app=linux').map(p => p.spec.nodeName))
  c.cleanup(() => tryKubectl('delete', 'runtimeclass', 'wasmtime-anywhere', '--ignore-not-found'))
  apply(JSON.stringify({ apiVersion: 'node.k8s.io/v1', kind: 'RuntimeClass', metadata: { name: 'wasmtime-anywhere' }, handler: 'wasmtime' }))
  apply(JSON.stringify({ apiVersion: 'v1', kind: 'Pod', metadata: { name: 'stray', namespace: ns }, spec: { runtimeClassName: 'wasmtime-anywhere', nodeSelector: { 'kubernetes.io/hostname': 'atlas-control-plane' }, containers: [{ name: 'main', image: ref }] } }))
  const why = await until(() => get('events', '-n', ns, '--field-selector', 'involvedObject.name=stray').items.map(e => e.message).find(m => /runtime/.test(m)), 60000)
  c.ok('未対応ノードでは Wasm Pod を作れない', /no runtime for "wasmtime"/.test(why), why)
}
