// For the items that name a real device. Run it on this Mac, open the page on the device.
//   node scripts/devices.mjs serve          pages for TVs on the same network; results go to evidence/devices/
//   node scripts/devices.mjs engines        fetch the old Chromium builds checks 31 and 33 use (460 MB)
//   node scripts/devices.mjs tizen-sim      fetch Samsung's TV simulator that check 32 uses (470 MB)
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { must, at } from '../lib/tools.mjs'
import { recorder, engines } from '../apps/tv/record.mjs'
const fetchZip = (url, to) => {
  if (existsSync(at(to))) return console.log(`${to} is there`)
  mkdirSync(at(to), { recursive: true }); must('curl', ['-sfL', '-o', at(to, 'x.zip'), url]); must('unzip', ['-q', at(to, 'x.zip'), '-d', at(to)]); rmSync(at(to, 'x.zip')); console.log(to)
}
const cmd = process.argv[2]
if (cmd === 'engines') for (const e of engines) fetchZip(`https://commondatastorage.googleapis.com/chromium-browser-snapshots/Mac/${e.rev}/chrome-mac.zip`, `.tools/chromium/${e.rev}`)
else if (cmd === 'tizen-sim') fetchZip('https://download.tizen.org/sdk/extensions/tv_extensions/binary/tv-samsung-websimulator-core_10.0.6_macos-64.zip', '.tools/tizen/x')
else if (cmd === 'serve') {
  const kept = new Map(), dir = at('evidence/devices'); mkdirSync(dir, { recursive: true })
  const s = await recorder({ host: '0.0.0.0', port: 8031, onReport: r => {
    if (![31, 32, 33, 35].includes(r.item) || !r.name) return
    const key = `${r.item}-${r.name.replace(/[^\w.-]+/g, '_').slice(0, 60)}`, all = kept.get(key) ?? []; all.push(r.data); kept.set(key, all)
    writeFileSync(`${dir}/${key}.json`, JSON.stringify({ item: r.item, name: r.name, at: new Date().toISOString(), reports: all }, null, 2) + '\n'); console.log(key, r.data.kind)
  } })
  const ip = Object.values(networkInterfaces()).flat().find(a => a.family === 'IPv4' && !a.internal)?.address ?? 'THIS-MAC'
  for (const [item, page] of [[31, 'probe'], [33, 'schedule'], [35, 'subtitles']]) console.log(`${item}: http://${ip}:${s.port}/${page}.html?demo&item=${item}&record=MODEL-YEAR   (機種名と年式を MODEL-YEAR に)`)
} else { console.error('usage: devices.mjs serve | engines | tizen-sim'); process.exit(2) }
