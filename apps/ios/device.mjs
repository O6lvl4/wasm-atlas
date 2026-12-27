// An iPhone to run apps/ios on. By default a simulator made for this check and deleted after it.
// ATLAS_IPHONE=<udid> uses a real one, on which the app was put from Xcode (never yet tried: no iPhone was at hand).
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { at, must, sh, until, tmp } from '../../lib/tools.mjs'
const app = 'dev.almide.atlas', type = 'com.apple.CoreSimulator.SimDeviceType.iPhone-17'
const sim = (...a) => must('xcrun', ['simctl', ...a], { timeout: 180000 }).text.trim()
export const missing = 'iPhone。代わりのシミュレーター用アプリも手元にない（scripts/build.sh）'
export async function iphone(c, n) {
  const dir = tmp(c, `ios-${n}`), lines = f => existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
  const phone = process.env.ATLAS_IPHONE
  if (phone) {
    const ctl = (...a) => must('xcrun', ['devicectl', 'device', ...a], { timeout: 60000 }), domain = ['--device', phone, '--domain-type', 'appDataContainer', '--domain-identifier', app]
    c.env.iphone = `実機 ${phone.slice(0, 8)}…`
    const reports = () => { rmSync(`${dir}/r`, { force: true }); ctl('copy', 'from', ...domain, '--source', 'Documents/report.jsonl', '--destination', `${dir}/r`); return lines(`${dir}/r`) }
    return { real: true, reports, when: (f, t = 60000) => until(() => f(reports()), t, 1000), open: page => ctl('process', 'launch', '--terminate-existing', '--device', phone, app, '-page', page),
      put: (name, text) => { writeFileSync(`${dir}/${name}`, text); ctl('copy', 'to', ...domain, '--source', `${dir}/${name}`, '--destination', `Documents/${name}`) }, shot: () => null }
  }
  if (!existsSync(at('build/ios/Atlas.app'))) return null
  const id = sim('create', `atlas-${n}`, type)
  c.cleanup(() => { sh('xcrun', ['simctl', 'shutdown', id]); sh('xcrun', ['simctl', 'delete', id]) })
  sim('boot', id); sim('bootstatus', id, '-b'); sim('install', id, at('build/ios/Atlas.app'))
  const home = sim('get_app_container', id, app, 'data')
  c.env.iphone = `iPhone 17 シミュレーター iOS ${sim('getenv', id, 'SIMULATOR_RUNTIME_VERSION')}`
  const reports = () => lines(`${home}/Documents/report.jsonl`)
  return { real: false, reports, when: (f, t = 60000) => until(() => f(reports()), t), open: page => sim('launch', '--terminate-running-process', id, app, '-page', page), put: (name, text) => writeFileSync(`${home}/Documents/${name}`, text),
    // The words on the screen, read off a screenshot.
    shot: () => { sim('io', id, 'screenshot', `${dir}/s.png`); return must(at('build/tools/ocr'), [`${dir}/s.png`]).text } }
}
