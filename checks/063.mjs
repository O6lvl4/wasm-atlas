import { cluster, apply, kubectl, tryKubectl, helm, get, pods, ready, forward, pinned, bin } from '../infra/cluster.mjs'
import { at, must, tmp, until } from '../lib/tools.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const ns = 'atlas-63', certs = 'https://github.com/cert-manager/cert-manager/releases/download/v1.21.0/cert-manager.yaml'
const release = 'https://github.com/spinframework/spin-operator/releases/download/v0.6.1'
export default async c => {
  await cluster(c, ns)
  const dir = tmp(c, '063')
  c.cleanup(() => {
    // While the operator still runs: it removes the finalizers.
    tryKubectl('delete', '-n', ns, 'spinapps,spinappexecutors', '--all', '--timeout=60s')
    try { helm('uninstall', '-n', 'spin-operator', 'spin-operator') } catch {}
    for (const f of [`${release}/spin-operator.crds.yaml`, certs]) tryKubectl('delete', '--ignore-not-found', '--wait=false', '-f', f)
    tryKubectl('delete', 'runtimeclass', 'wasmtime-spin-v2', '--ignore-not-found'); tryKubectl('delete', 'namespace', 'spin-operator', '--ignore-not-found')
  })
  kubectl('apply', '-f', certs)
  kubectl('wait', '-n', 'cert-manager', '--for=condition=Available', 'deployment', '--all', '--timeout=240s')
  // The webhook answers a little after its Deployment is Available, once its certificate is known to the API server.
  await until(() => tryKubectl('create', '--dry-run=server', '-f', at('infra/k8s/issuer.yaml')).code === 0, 120000, 1000)
  kubectl('apply', '--server-side', '-f', `${release}/spin-operator.crds.yaml`)
  helm('upgrade', '--install', 'spin-operator', `${release}/spin-operator-0.6.1.tgz`, '-n', 'spin-operator', '--create-namespace', '--wait', '--timeout', '5m')
  await until(() => tryKubectl('apply', '-f', at('infra/k8s/spinkube.yaml')).code === 0, 60000, 1000)

  // Each release of the Almide function becomes a Spin app, pushed as `spin` pushes it.
  const image = {}
  for (const [v, file] of [['v1', 'greeter'], ['v2', 'greeter-v2']]) {
    mkdirSync(`${dir}/${v}`)
    writeFileSync(`${dir}/${v}/spin.toml`, readFileSync(at('infra/spinkube/spin.toml.in'), 'utf8').replace('@SOURCE@', at(`build/${file}.wasm`)))
    image[v] = `localhost:5057/greeter-app:${v}`
    must(bin('spin'), ['registry', 'push', '--insecure', '-f', `${dir}/${v}/spin.toml`, image[v]], { env: { ...process.env, SPIN_DATA_DIR: `${dir}/data`, XDG_CACHE_HOME: `${dir}/cache` } })
    image[v] = await pinned(image[v])
  }
  const app = v => apply(JSON.stringify({ apiVersion: 'core.spinkube.dev/v1alpha1', kind: 'SpinApp', metadata: { name: 'greeter', namespace: ns }, spec: { image: image[v], executor: 'containerd-shim-spin', replicas: 2 } }))
  const label = 'core.spinkube.dev/app-name=greeter'
  const settled = v => until(() => { const ps = pods(ns, label); return ps.length === 2 && ps.every(p => ready(p) && p.spec.containers[0].image === image[v]) }, 180000)
    .catch(() => { throw new Error(kubectl('get', 'events', '-n', ns).text.slice(-3000)) })
  // Spin's Pods have no readiness probe, so the first connection may come before the app listens.
  const ask = () => until(() => forward(ns, 'service/greeter', get('service', '-n', ns, 'greeter').spec.ports[0].port, async port => (await fetch(`http://127.0.0.1:${port}/hello`, { method: 'POST', body: 'four' })).text()), 60000, 1000)
  app('v1'); await settled('v1')
  const ps = pods(ns, label)
  c.ok('SpinApp から operator が Deployment と Service を作った', get('deployment', '-n', ns, 'greeter').metadata.ownerReferences?.[0].kind === 'SpinApp' && get('service', '-n', ns, 'greeter').metadata.ownerReferences?.[0].kind === 'SpinApp')
  c.equal('Pod は Spin の RuntimeClass で動く', ps.map(p => p.spec.runtimeClassName), ['wasmtime-spin-v2', 'wasmtime-spin-v2'])
  c.equal('サービス経由の変更前の応答', await ask(), 'greeter v1 POST /hello 4\n')
  app('v2'); await settled('v2')
  c.equal('サービス経由の変更後の応答', await ask(), 'greeter v2 POST /hello 4\n')
  kubectl('delete', 'spinapp', '-n', ns, 'greeter')
  await until(() => pods(ns, label).length === 0 && tryKubectl('get', 'service', '-n', ns, 'greeter').code !== 0, 60000)
  c.ok('SpinApp を消すと Pod と Service も消える', true)
  c.measure('Spin operator / アプリ', '0.6.1 / Almide の http.serve（wasi:http 0.3）')
}
