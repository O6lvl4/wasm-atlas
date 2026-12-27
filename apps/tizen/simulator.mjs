// Samsung's TV Web Simulator, driven over its debugging port. It gets a profile of its own and no network.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { at, tmp, until, sleep } from '../../lib/tools.mjs'
const home = '.tools/tizen/x/data/tools/sec-tv-simulator'
export const there = () => existsSync(at(home))
export async function simulator(c, page) {
  const dir = tmp(c, '032'), port = 9377
  c.env.simulator = 'Tizen TV Web Simulator ' + /[\d.]+/.exec(readFileSync(at(home, 'sec-tv-simulator.version'), 'utf8'))[0]
  for (let turn = 0; ; turn++) {
    // A process group of its own: the simulator starts helpers that outlive it.
    const p = spawn(at(home, 'nwjs.app/Contents/MacOS/nwjs'), [`--user-data-dir=${dir}`, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', `--remote-debugging-port=${port}`, `--file=${page}`, '--tizentvversion=8.0'], { stdio: 'ignore', detached: true })
    const stop = async () => { try { process.kill(-p.pid, 'SIGKILL') } catch {} await sleep(1500) }
    c.cleanup(stop)
    const b = await until(() => chromium.connectOverCDP(`http://127.0.0.1:${port}`), 60000)
    c.cleanup(() => b.close())
    // A fresh profile shows its welcome page and forgets the file; the second start opens it.
    try {
      return await until(async () => { for (const g of b.contexts().flatMap(x => x.pages())) for (const f of g.frames()) if (/\/app\/[^/]+\/index\.html/.test(f.url()) && await f.evaluate(() => window.reports?.length >= 2)) return { page: g, frame: f } }, turn ? 40000 : 15000)
    } catch (e) { if (turn) throw e; await b.close().catch(() => {}); await stop() }
  }
}
