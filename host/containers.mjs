// Containers and networks for one check. Every name starts with atlas-, and
// each is removed when the check ends.
import { sh, must } from '../lib/tools.mjs'
const full = name => { if (!name.startsWith('atlas-')) throw new Error(`container name ${name}`); return name }
export function container(c, name, options, image, args = []) {
  sh('docker', ['rm', '-f', full(name)])
  c.cleanup(() => sh('docker', ['rm', '-f', '-v', name]))
  must('docker', ['run', '-d', '--name', name, ...options, image, ...args])
  return {
    name,
    exec: (args, opt) => sh('docker', ['exec', ...(opt?.input === undefined ? [] : ['-i']), name, ...args], opt),
    port: p => Number(must('docker', ['port', name, String(p)]).text.trim().split('\n')[0].split(':').at(-1)),
    logs: () => { const r = sh('docker', ['logs', name]); return r.text + r.err },
  }
}
export function network(c, name, ...options) {
  sh('docker', ['network', 'rm', '-f', full(name)])
  c.cleanup(() => sh('docker', ['network', 'rm', '-f', name]))
  must('docker', ['network', 'create', ...options, name])
  return name
}
