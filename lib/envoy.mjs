// Envoy in its official container with the filter of kernels/edge/src/envoy.almd
// in front of small HTTP servers in this process (items 91-95).
import { createServer } from 'node:http'
import { writeFileSync, copyFileSync, chmodSync } from 'node:fs'
import { at, must, sh, tmp, until, sha } from './tools.mjs'
import { readFileSync } from 'node:fs'

export const IMAGE = 'envoyproxy/envoy:distroless-v1.40.2'

// An upstream that keeps what reached it. handler(req, res, body)
export async function upstream(c, handler) {
  const seen = []
  const server = createServer((req, res) => {
    const parts = []
    req.on('data', d => parts.push(d)).on('end', () => {
      const body = Buffer.concat(parts)
      seen.push({ method: req.method, url: req.url, headers: req.headers, body: body.toString() })
      handler(req, res, body)
    })
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  c.cleanup(() => { server.closeAllConnections(); return new Promise(r => server.close(r)) })
  const { port } = server.address()
  return { port, seen, url: `http://127.0.0.1:${port}` }
}

const cluster = (name, port) => ({ name, type: 'STRICT_DNS', dns_lookup_family: 'V4_ONLY', connect_timeout: '5s',
  load_assignment: { cluster_name: name, endpoints: [{ lb_endpoints: [{ endpoint: { address: { socket_address: { address: 'host.docker.internal', port_value: port } } } }] }] } })

// plugin: the configuration string of the filter. clusters: { name: port }. routes: Envoy route objects.
export async function envoy(c, { plugin, clusters, routes }) {
  const id = String(c.item.id).padStart(3, '0'), name = `atlas-envoy-${id}`, dir = tmp(c, `envoy-${id}`)
  const wasm = at('build/edge/envoy.wasm')
  copyFileSync(wasm, `${dir}/filter.wasm`)
  const filters = []
  if (plugin !== null) filters.push({ name: 'atlas', typed_config: { '@type': 'type.googleapis.com/envoy.extensions.filters.http.wasm.v3.Wasm',
    config: { name: 'atlas', fail_open: false, configuration: { '@type': 'type.googleapis.com/google.protobuf.StringValue', value: plugin },
      vm_config: { runtime: 'envoy.wasm.runtime.v8', code: { local: { filename: '/etc/atlas/filter.wasm' } } } } } })
  filters.push({ name: 'router', typed_config: { '@type': 'type.googleapis.com/envoy.extensions.filters.http.router.v3.Router' } })
  const config = { static_resources: {
    listeners: [{ name: 'in', address: { socket_address: { address: '0.0.0.0', port_value: 10000 } }, filter_chains: [{ filters: [{
      name: 'hcm', typed_config: { '@type': 'type.googleapis.com/envoy.extensions.filters.network.http_connection_manager.v3.HttpConnectionManager',
        stat_prefix: 'atlas', http_filters: filters,
        route_config: { virtual_hosts: [{ name: 'all', domains: ['*'], routes: routes ?? [{ match: { prefix: '/' }, route: { cluster: Object.keys(clusters)[0] } }] }] } } }] }] }],
    clusters: Object.entries(clusters).map(([n, p]) => cluster(n, p)) } }
  writeFileSync(`${dir}/envoy.json`, JSON.stringify(config, null, 1))
  for (const f of ['filter.wasm', 'envoy.json']) chmodSync(`${dir}/${f}`, 0o644)
  sh('docker', ['rm', '-f', name])
  c.cleanup(() => sh('docker', ['rm', '-f', name]))
  must('docker', ['run', '-d', '--name', name, '-p', '127.0.0.1::10000', '-v', `${dir}:/etc/atlas:ro`, IMAGE,
    '-c', '/etc/atlas/envoy.json', '--concurrency', '1', '--log-level', 'info'])
  const logs = () => { const r = sh('docker', ['logs', name]); return r.text + r.err }
  const port = must('docker', ['port', name, '10000/tcp']).text.trim().split('\n')[0].split(':').pop()
  try { await until(() => { if (/starting main dispatch loop/.test(logs())) return true; if (/exiting|error initializing/i.test(logs())) return 'dead' }, 40000) } catch { throw new Error(logs().slice(-2000)) }
  if (!/starting main dispatch loop/.test(logs())) throw new Error(logs().slice(-2500))
  c.env.envoy = must('docker', ['exec', name, 'envoy', '--version']).text.trim().replace(/^envoy\s+version:\s*/, '')
  c.env.filter_sha256 = sha(readFileSync(wasm))
  return { url: `http://127.0.0.1:${port}`, logs, dir }
}
