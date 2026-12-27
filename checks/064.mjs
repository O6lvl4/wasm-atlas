import { cluster, publish, apply, kubectl, pods, ready } from '../infra/cluster.mjs'
import { until } from '../lib/tools.mjs'
const ns = 'atlas-64'
export default async c => {
  await cluster(c, ns)
  const { ref } = await publish('build/worker.wasm', 'worker', 'v1')
  apply(JSON.stringify({ apiVersion: 'apps/v1', kind: 'Deployment', metadata: { name: 'worker', namespace: ns }, spec: { replicas: 2, selector: { matchLabels: { app: 'worker' } },
    template: { metadata: { labels: { app: 'worker' } }, spec: { runtimeClassName: 'wasmtime', terminationGracePeriodSeconds: 1, containers: [{ name: 'main', image: ref }] } } } }))
  const live = () => pods(ns, 'app=worker').filter(ready), uid = p => p.metadata.uid
  const log = p => kubectl('logs', '-n', ns, p.metadata.name).text
  const beating = p => /^atlas-worker v1 \nbeat 1\n/.test(log(p))
  await until(() => live().length === 2, 120000)
  await until(() => live().every(beating), 30000)
  const before = live(), [gone, kept] = before
  // A start can fail before the worker runs: when Pods of a module it has not compiled yet start together, the runwasi
  // Wasmtime shim 0.6.1 may refuse one ("executor can't handle spec") and the kubelet starts it again. Nothing else may end one.
  const ended = ps => ps.map(p => p.status.containerStatuses[0].lastState.terminated?.reason).filter(Boolean)
  c.ok('Ready が 2 個で、どちらでも Wasm のワーカーが動いている', before.length === 2 && before.every(beating) && ended(before).every(r => r === 'StartError'), { 起動前の失敗: ended(before) })
  const t0 = Date.now()
  kubectl('delete', 'pod', '-n', ns, gone.metadata.name, '--wait=false')
  await until(() => { const l = live(); return l.length === 2 && !l.some(p => uid(p) === uid(gone)) }, 60000, 100)
  const took = Date.now() - t0, after = live(), fresh = after.find(p => ![uid(gone), uid(kept)].includes(uid(p)))
  c.ok('別の UID の Pod が起動して Ready が 2 個に戻った', after.length === 2 && fresh, { 削除: uid(gone), 新規: fresh && uid(fresh) })
  const count = p => p?.status.containerStatuses[0].restartCount
  c.equal('残した Pod はそのまま（同じ UID、再起動なし）', count(after.find(p => uid(p) === uid(kept))), count(kept))
  c.ok('新しい Pod でもワーカーが動いている', await until(() => beating(fresh)))
  c.measure('runwasi の起動のやり直し', `${ended(before).length} 回`)
  c.measure('削除から Ready 2 個まで', `${(took / 1000).toFixed(1)} 秒`)
}
