// The Kubernetes cluster of items 61-65 and 69: kind, one node without and one with Wasm shims, and a registry.
//   node infra/cluster.mjs up | down
// A check that finds no cluster makes one and deletes it. With `up` first, the checks share it until `down`.
import { sh, must, at, until } from '../lib/tools.mjs'
import { push } from './oci.mjs'
import { image } from './images.mjs'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
const name = 'atlas', net = 'atlas-kind', registry = 'localhost:5057'
export const kubeconfig = at('.tools/atlas-kubeconfig')
export const bin = t => at('.tools/k8s-bin', t)
const env = { ...process.env, KUBECONFIG: kubeconfig, KUBECACHEDIR: at('.tools/kube-cache'), KIND_EXPERIMENTAL_DOCKER_NETWORK: net }
export const helm = (...a) => must(bin('helm'), a, { env: { ...env, HELM_CACHE_HOME: at('.tools/helm/cache'), HELM_CONFIG_HOME: at('.tools/helm/config'), HELM_DATA_HOME: at('.tools/helm/data') }, timeout: 600000 })
export const kubectl = (...a) => must('kubectl', a, { env, timeout: 400000 })
export const tryKubectl = (...a) => sh('kubectl', a, { env, timeout: 400000 })
export const apply = yaml => must('kubectl', ['apply', '-f', '-'], { env, input: yaml })
export const get = (...a) => JSON.parse(kubectl('get', ...a, '-o', 'json').text)
export const pods = (ns, label) => get('pods', '-n', ns, '-l', label).items.filter(p => !p.metadata.deletionTimestamp)
export const ready = p => (p.status.conditions ?? []).some(x => x.type === 'Ready' && x.status === 'True')
const isUp = () => sh(bin('kind'), ['get', 'clusters'], { env }).text.split('\n').includes(name) && existsSync(kubeconfig)

export async function up() {
  image('atlas-node:1')
  const r = sh(bin('kind'), ['create', 'cluster', '--name', name, '--config', at('infra/kind.yaml'), '--kubeconfig', kubeconfig, '--wait', '180s'], { env, timeout: 600000 })
  if (r.code) { down(); throw new Error('kind: ' + r.err) }
  must('docker', ['run', '-d', '--name', 'atlas-registry', '--network', net, '-p', '127.0.0.1:5057:5000', '--tmpfs', '/var/lib/registry', 'registry:2'])
  await until(async () => (await fetch(`http://${registry}/v2/`)).ok)
  kubectl('wait', '--for=condition=Ready', 'nodes', '--all', '--timeout=180s')
  kubectl('apply', '-f', at('infra/k8s/runtimeclass.yaml'))
}
export function down() {
  sh('docker', ['rm', '-f', '-v', 'atlas-registry'])
  sh(bin('kind'), ['delete', 'cluster', '--name', name, '--kubeconfig', kubeconfig], { env })
  sh('docker', ['network', 'rm', net])
  sh('rm', ['-f', kubeconfig])
}
// The cluster, with a namespace of the check's own.
export async function cluster(c, ns) {
  if (!isUp()) { c.cleanup(down); await up() }
  sh('kubectl', ['delete', 'namespace', ns, '--ignore-not-found'], { env })
  kubectl('create', 'namespace', ns)
  c.cleanup(() => sh('kubectl', ['delete', 'namespace', ns], { env }))
  c.env.cluster = `kind, Kubernetes ${get('nodes').items.map(n => `${n.metadata.name} ${n.status.nodeInfo.kubeletVersion} ${n.status.nodeInfo.containerRuntimeVersion} ${n.status.nodeInfo.architecture}`).join(', ')}`
}
// A .wasm file as an image in the cluster's registry; answers its reference. With the digest, because a node
// that has the tag already does not ask the registry again.
export const publish = (file, repo, tag) => push(`http://${registry}`, repo, tag, { name: repo + '.wasm', wasm: readFileSync(at(file)) }).then(digest => ({ ref: `${registry}/${repo}:${tag}@${digest}`, digest }))
export async function pinned(ref) {
  const [, repo, tag] = ref.match(/^[^/]+\/(.+):([^:]+)$/)
  const r = await fetch(`http://${registry}/v2/${repo}/manifests/${tag}`, { method: 'HEAD', headers: { accept: 'application/vnd.oci.image.manifest.v1+json' } })
  if (!r.ok) throw new Error(`${ref}: ${r.status}`)
  return `${ref}@${r.headers.get('docker-content-digest')}`
}
// Calls f(port) while kubectl forwards a local port to a Service or Pod.
export async function forward(ns, target, port, f) {
  const { spawn } = await import('node:child_process')
  const p = spawn('kubectl', ['port-forward', '-n', ns, target, `:${port}`, '--address', '127.0.0.1'], { env, stdio: ['ignore', 'pipe', 'pipe'] })
  try {
    let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d)
    const local = await until(() => out.match(/127\.0\.0\.1:(\d+)/)?.[1], 30000).catch(() => { throw new Error('port-forward: ' + out) })
    return await f(Number(local))
  } finally { p.kill() }
}
mkdirSync(at('.tools'), { recursive: true })
if (process.argv[1]?.endsWith('infra/cluster.mjs')) {
  if (process.argv[2] === 'up') { if (!isUp()) await up() } else if (process.argv[2] === 'down') down()
  else { console.error('usage: node infra/cluster.mjs up | down'); process.exit(2) }
}
