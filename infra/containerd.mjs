// containerd on Linux without Kubernetes, in a container of its own (infra/node), for items 52-55.
import { must, sh, until, tmp } from '../lib/tools.mjs'
import { wasmImage } from './oci.mjs'
import { image } from './images.mjs'
import { readFileSync, openSync } from 'node:fs'
export async function containerd(c) {
  const name = `atlas-ctrd-${c.item.id}`
  image('atlas-node:1')
  sh('docker', ['rm', '-f', '-v', name])
  c.cleanup(() => sh('docker', ['rm', '-f', '-v', name]))
  must('docker', ['run', '-d', '--name', name, '--privileged', '--cgroupns', 'private', '-v', '/var/lib/containerd', '-v', '/run/containerd', '--entrypoint', 'bare-containerd', 'atlas-node:1'])
  const ctr = (...a) => sh('docker', ['exec', name, 'ctr', ...a])
  await until(() => ctr('version').code === 0)
  c.env.containerd = ctr('version').text.match(/Version:\s+(\S+)/)?.[1]
  const dir = tmp(c, name)
  let n = 0
  return {
    ctr,
    exec: (...a) => sh('docker', ['exec', name, ...a]),
    // The image as docker built it, from docker's store into this containerd.
    fromDocker(ref) {
      image(ref)
      must('docker', ['save', '-o', `${dir}/d.tar`, ref])
      must('docker', ['exec', '-i', name, 'ctr', 'images', 'import', '-'], { stdio: [openSync(`${dir}/d.tar`), 'pipe', 'pipe'] })
      return `docker.io/library/${ref}`
    },
    // An image that is the module alone, as one layer.
    fromWasm(file, repo) {
      const ref = `docker.io/library/${repo}:1`
      wasmImage(`${dir}/w.tar`, { ref, name: `${repo}.wasm`, wasm: readFileSync(file) })
      must('docker', ['exec', '-i', name, 'ctr', 'images', 'import', '--all-platforms', '--local', '-'], { stdio: [openSync(`${dir}/w.tar`), 'pipe', 'pipe'] })
      return ref
    },
    manifest(ref) {
      const digest = ctr('images', 'ls', `name==${ref}`).text.match(/sha256:[0-9a-f]{64}/)[0]
      return { digest, ...JSON.parse(ctr('content', 'get', digest).text) }
    },
    // ctr run; the exit code is the workload's.
    run: (shim, ref, args, { wasm = false } = {}) =>
      ctr('run', '--rm', ...(wasm ? ['--platform', 'wasip1/wasm'] : []), '--runtime', `io.containerd.${shim}.v1`, ref, `w${++n}`, ...args),
    serve: (shim, ref, id) => must('docker', ['exec', '-d', name, 'ctr', 'run', '--rm', '--net-host', '--platform', 'wasip1/wasm', '--runtime', `io.containerd.${shim}.v1`, ref, id]),
  }
}
