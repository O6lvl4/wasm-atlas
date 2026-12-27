// One gateway: a Linux container with systemd and AWS IoT Greengrass nucleus
// lite. Nothing here needs an AWS account; deployments are local (ggl-cli).
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { at, must, sh, sleep, until } from '../../lib/tools.mjs'
import { container } from '../containers.mjs'
export const image = 'atlas-greengrass:2.7.0'
export async function gateway(c, name, dir, { endpoint = 'atlas.invalid', certs, options = [] } = {}) {
  if (sh('docker', ['image', 'inspect', image]).code) must('docker', ['build', '-q', '-t', image, '-f', at('host/greengrass/Dockerfile'), at('.tools/greengrass-lite')], { timeout: 900000 })
  mkdirSync(`${dir}/dep/recipes`, { recursive: true })
  writeFileSync(`${dir}/config.yaml`, readFileSync(at('host/greengrass/config.yaml'), 'utf8').replace('ENDPOINT', endpoint))
  // systemd wants cgroups it may write to, and mounts of its own. Not --privileged.
  const box = container(c, name, ['-m', '512m', '--cgroupns', 'private', '--security-opt', 'writable-cgroups=true', '--cap-add', 'SYS_ADMIN', '--tmpfs', '/run', '--tmpfs', '/run/lock', '--tmpfs', '/tmp',
    '-v', `${dir}/config.yaml:/etc/greengrass/config.d/greengrass-lite.yaml:ro`, ...(certs ? ['-v', `${certs}:/certs:ro`] : []), ...options], image)
  await until(() => box.exec(['systemctl', 'is-active', 'ggl.core.ggdeploymentd.service']).text.trim() === 'active', 60000)
  await sleep(2000)
  return {
    ...box,
    // A version of a component: its recipe, and files that become its artifacts.
    release(component, version, recipe, artifacts) {
      writeFileSync(`${dir}/dep/recipes/${component}-${version}.yaml`, recipe)
      const a = `${dir}/dep/artifacts/${component}/${version}`; mkdirSync(a, { recursive: true })
      for (const [to, from] of Object.entries(artifacts)) cpSync(from, `${a}/${to}`)
      must('docker', ['cp', `${dir}/dep/.`, `${name}:/dep`]); must('docker', ['exec', name, 'chmod', '-R', 'a+rX', '/dep'])
    },
    deploy(component, version) {
      const r = must('docker', ['exec', name, 'ggl-cli', 'deploy', '--recipe-dir', '/dep/recipes', '--artifacts-dir', '/dep/artifacts', '--add-component', `${component}=${version}`])
      return (r.text + r.err).match(/Deployment id: ([\w-]+)/)?.[1]
    },
    file: path => box.exec(['cat', path]).text,
    log: unit => box.exec(['journalctl', '--no-pager', '-a', '-u', unit]).text,
  }
}
