import { cluster, apply, kubectl, tryKubectl, helm, get, ready, forward, bin } from '../infra/cluster.mjs'
import { must, until, at, tmp } from '../lib/tools.mjs'
const ns = 'atlas-69', host = 'greeter.atlas'
export default async c => {
  await cluster(c, ns)
  c.cleanup(() => {
    // While the operator still runs: it removes the finalizers.
    tryKubectl('delete', '-n', ns, 'workloaddeployments.runtime.wasmcloud.dev', '--all', '--timeout=60s')
    tryKubectl('wait', '-n', ns, '--for=delete', 'workloads.runtime.wasmcloud.dev', '--all', '--timeout=60s')
    tryKubectl('scale', '-n', ns, 'deployment', 'hostgroup-default', '--replicas=0')
    tryKubectl('wait', '-n', ns, '--for=delete', 'pods', '-l', 'wasmcloud.com/name=hostgroup', '--timeout=60s')
    try { helm('uninstall', '-n', ns, 'wasmcloud') } catch {}
    tryKubectl('delete', '-n', ns, 'hosts.runtime.wasmcloud.dev', '--all', '--timeout=20s')
    for (const k of ['workloaddeployments', 'workloadreplicasets', 'workloaddaemonsets', 'workloads', 'hosts', 'artifacts']) tryKubectl('delete', 'crd', `${k}.runtime.wasmcloud.dev`, '--ignore-not-found', '--wait=false')
  })
  const args = ['--set', 'gateway.enabled=false', '--set', 'runtime.hostGroups[0].name=default', '--set', 'runtime.hostGroups[0].replicas=2', '--set', 'runtime.hostGroups[0].http.enabled=true', '--set', 'runtime.hostGroups[0].http.port=8080', '--set', 'runtime.extraArgs[0]=--allow-insecure-registries']
  helm('upgrade', '--install', 'wasmcloud', 'oci://ghcr.io/wasmcloud/charts/runtime-operator', '--version', '2.14.0', '-n', ns, ...args, '--wait', '--timeout', '6m')
  must(bin('wash'), ['oci', 'push', '--insecure', 'localhost:5057/greeter-component:v1', at('build/greeter.wasm')], { env: { ...process.env, HOME: tmp(c, '069') } })

  // What the operator knows about the hosts, from their heartbeats over NATS.
  const hosts = () => get('hosts.runtime.wasmcloud.dev', '-A').items.filter(h => (h.status?.conditions ?? []).some(x => x.type === 'Ready' && x.status === 'True'))
  await until(() => hosts().length === 2, 120000)
  const known = hosts().map(h => ({ id: h.hostId, address: h.hostname }))
  const podOf = h => get('pods', '-n', ns).items.find(p => p.status.podIP === h.address && ready(p))
  c.ok('2 台のホストが別々の Pod で動いている', known.every(podOf) && new Set(known.map(h => h.address)).size === 2, known)

  const deploy = replicas => apply(JSON.stringify({ apiVersion: 'runtime.wasmcloud.dev/v1alpha1', kind: 'WorkloadDeployment', metadata: { name: 'greeter', namespace: ns }, spec: { replicas, template: { spec: {
    hostSelector: { hostgroup: 'default' }, components: [{ name: 'greeter', image: 'atlas-registry:5000/greeter-component:v1' }],
    hostInterfaces: [{ namespace: 'wasi', package: 'http', interfaces: ['handler'], config: { host } }] } } } }))
  const placed = () => get('workloads.runtime.wasmcloud.dev', '-n', ns).items.filter(w => (w.status?.conditions ?? []).some(x => x.type === 'Ready' && x.status === 'True')).map(w => w.status.hostId).sort()
  // Each host is asked directly, not through a Service that would pick one.
  const ask = h => forward(ns, `pod/${podOf(h).metadata.name}`, 8080, async port => {
    const r = must('curl', ['-s', '-m', '10', '-H', `Host: ${host}`, '-d', 'four', '-w', '%{http_code}', `http://127.0.0.1:${port}/x`]); return r.text })
  const answers = async () => { const o = {}; for (const h of known) o[h.id] = await ask(h); return o }
  const wait = n => until(() => placed().length === n, 120000, 500).catch(() => { throw new Error(kubectl('get', 'workloads.runtime.wasmcloud.dev', '-n', ns, '-o', 'yaml').text.slice(-3000)) })
  const works = 'greeter v1 POST /x 4\n200'

  deploy(1); await wait(1)
  const one = placed()[0], first = await answers()
  c.equal('1 個のとき、管理側が示すホストだけが応答する', known.map(h => [h.id === one, first[h.id] === works]).sort(), [[false, false], [true, true]])
  c.measure('配置されていないホストの応答', JSON.stringify(first[known.find(h => h.id !== one).id]))
  deploy(2); await wait(2)
  c.equal('同じコンポーネントが 2 台に 1 個ずつ配置された', placed(), known.map(h => h.id).sort())
  c.equal('2 台ともそれぞれ応答する', Object.values(await answers()), [works, works])
  c.measure('wasmCloud', `2.14.0。operator と 2 台のホストは NATS でつながる。Kubernetes 上の別々の Pod`)
}
