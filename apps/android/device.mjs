// An Android to run build/atlas.apk on: ATLAS_ANDROID=<adb serial> for a real one, else the emulator in .tools/android.
import { spawn } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { connect } from 'node:net'
import { at, must, sh, until, sleep } from '../../lib/tools.mjs'
const sdk = process.env.ANDROID_SDK ?? join(homedir(), 'Library/Android/sdk'), home = at('.tools/android'), adb = join(sdk, 'platform-tools/adb'), app = 'dev.almide.atlas'
export async function android(c) {
  let serial = process.env.ATLAS_ANDROID
  const run = (...a) => must(adb, ['-s', serial, ...a], { timeout: 60000 }).text.trim(), shell = cmd => run('shell', cmd)
  if (!existsSync(at('build/atlas.apk')) || !serial && !existsSync(join(home, 'avd/atlas-tv.ini'))) return null
  if (!serial) {
    serial = 'emulator-5582'
    const avd = join(home, 'avd/atlas-tv.avd')
    const p = spawn(join(sdk, 'emulator/emulator'), ['-avd', 'atlas-tv', '-port', '5582', '-no-window', '-no-audio', '-no-snapshot', '-no-boot-anim', '-wipe-data', '-gpu', 'swiftshader_indirect', '-qemu', '-monitor', 'tcp:127.0.0.1:5590,server,nowait'],
      { stdio: 'ignore', env: { ...process.env, ANDROID_SDK_ROOT: join(home, 'sdk'), ANDROID_HOME: join(home, 'sdk'), ANDROID_AVD_HOME: join(home, 'avd') } })
    const gone = new Promise(r => p.on('exit', r))
    // The disks it made are 1 GB; config.ini stays.
    c.cleanup(async () => { sh(adb, ['-s', serial, 'emu', 'kill']); await Promise.race([gone, sleep(20000)]); p.kill('SIGKILL'); sh('/usr/bin/find', [avd, '-mindepth', '1', '!', '-name', 'config.ini', '-delete']) })
    await until(() => shell('getprop sys.boot_completed') === '1', 180000, 1000)
    await until(() => /Success/.test(run('install', '-r', at('build/atlas.apk'))), 60000, 2000)
  } else { sh(adb, ['-s', serial, 'uninstall', app]); run('install', at('build/atlas.apk')) }
  const real = shell('getprop ro.boot.qemu') !== '1' && shell('getprop ro.kernel.qemu') !== '1'
  c.env.android = `${shell('getprop ro.product.manufacturer')} ${shell('getprop ro.product.model')} / Android ${shell('getprop ro.build.version.release')}${real ? '' : ' エミュレーター'}`
  const reports = () => sh(adb, ['-s', serial, 'exec-out', 'run-as', app, 'cat', 'files/report.jsonl']).text.trim().split('\n').filter(Boolean).map(l => JSON.parse(l))
  const d = {
    real, shell, reports,
    when: (f, t = 60000) => until(() => f(reports()), t, 250),
    async open(page) {
      shell(`am force-stop ${app}`); shell(`am start -W -n ${app}/.MainActivity --es page '${page}'`)
      const host = await d.when(r => r.find(x => x.kind === 'host')); c.env.webview = `Android WebView ${host.webview}`
    },
    key: code => shell(`input keyevent ${code}`),
    // Airplane mode, and on the emulator, whose network is a cable that airplane mode leaves in, that cable too.
    // A ping that must fail shows that it is so.
    async offline(on) {
      shell(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`); shell(`svc wifi ${on ? 'disable' : 'enable'}`)
      if (!process.env.ATLAS_ANDROID) await new Promise((ok, no) => { const m = connect(5590, '127.0.0.1', () => { m.write(`set_link virtio-net-device.0 ${on ? 'off' : 'on'}\n`); setTimeout(() => { m.destroy(); ok() }, 1000) }); m.on('error', no) })
      await until(() => (sh(adb, ['-s', serial, 'shell', 'ping -c 1 -W 2 8.8.8.8']).code !== 0) === on, 60000, 1000)
    },
  }
  if (real) c.cleanup(() => sh(adb, ['-s', serial, 'uninstall', app]))
  return d
}
export const missing = 'Android の端末。代わりのエミュレーターも手元にない（apps/android/tools.sh のあと scripts/build.sh）'
