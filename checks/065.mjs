import { cluster, publish, apply, kubectl, pods, ready } from '../infra/cluster.mjs'
import { until, sleep } from '../lib/tools.mjs'
const ns = 'atlas-65'
export default async c => {
  await cluster(c, ns)
  const v1 = await publish('build/worker.wasm', 'worker', 'v1'), v2 = await publish('build/worker-v2.wasm', 'worker', 'v2')
  c.ok('版ごとに別の成果物', v1.digest !== v2.digest, [v1.digest, v2.digest])
  apply(JSON.stringify({ apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'worker', namespace: ns }, spec: { replicas: 4, selector: { matchLabels: { app: 'worker' } },
    strategy: { type: 'RollingUpdate', rollingUpdate: { maxUnavailable: 1, maxSurge: 1 } },
    template: { metadata: { labels: { app: 'worker' } }, spec: { runtimeClassName: 'wasmtime', terminationGracePeriodSeconds: 1, containers: [{ name: 'main', image: v1.ref }] } } } }))
  const settled = r => until(() => { const ps = pods(ns, 'app=worker'); return ps.length === 4 && ps.every(p => ready(p) && p.spec.containers[0].image === r.ref) }, 180000, 100)
  // What each Pod itself says, and the digest its node ran.
  const says = () => pods(ns, 'app=worker').map(p => [kubectl('logs', '-n', ns, p.metadata.name).text.split(' ')[1], p.status.containerStatuses[0].imageID.split('@')[1]])
  const all = (v, r) => Array(4).fill([v, r.digest])
  await settled(v1); c.equal('はじめは 4 個とも v1', says(), all('v1', v1))
  // Watches the whole update: how many are ready, and whether both releases were there at once.
  let least = 4, mixed = false, going = true
  const watch = (async () => { while (going) { const ps = pods(ns, 'app=worker').filter(ready); least = Math.min(least, ps.length); mixed ||= new Set(ps.map(p => p.spec.containers[0].image)).size > 1; await sleep(50) } })()
  kubectl('set', 'image', '-n', ns, 'deployment/worker', `main=${v2.ref}`)
  await settled(v2); going = false; await watch
  c.equal('更新後は全 Pod が v2', says(), all('v2', v2))
  c.ok('更新中も 3 個以上が Ready で、新旧が並んだ時間がある', least >= 3 && mixed, { 最少: least, 混在: mixed })
  kubectl('rollout', 'undo', '-n', ns, 'deployment/worker')
  await settled(v1); c.equal('rollout undo の後は全 Pod が v1', says(), all('v1', v1))
}
