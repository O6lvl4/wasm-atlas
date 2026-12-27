// The board the checks 76-80 talk to over its serial console: Renode's
// NUCLEO-H753ZI, or a real one when ATLAS_BOARD names its serial port
// (ATLAS_BOARD=/dev/cu.usbmodemXXXX, flashed with build/firmware/zephyr/zephyr.bin).
import { connect, createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { existsSync, createReadStream, createWriteStream, readFileSync } from 'node:fs'
import { at, must, sleep, tmp, until } from '../lib/tools.mjs'

const renode = at('.tools/zephyr/renode/Renode.app/Contents/MacOS/renode')
const bin = at('build/firmware/zephyr/zephyr.bin')
export const real = process.env.ATLAS_BOARD

const freePort = () => new Promise((ok, no) => {
  const s = createServer().on('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)) })
})

// Lines out of a byte stream, and the wait for the next `ready`.
class Console {
  constructor(input, output) {
    this.output = output; this.text = ''
    input.on('data', d => { this.text += d })
  }
  async ready(timeout = 60000) {
    const end = await until(() => { const i = this.text.indexOf('ready\r\n'); return i < 0 ? 0 : i + 1 }, timeout, 20) - 1
    const got = this.text.slice(0, end); this.text = this.text.slice(end + 7)
    return got.split(/\r?\n/).filter(Boolean)
  }
  // The answer to one command, without the echo of the command.
  async ask(line, timeout) { this.output.write(line + '\r'); return (await this.ready(timeout)).slice(1) }
}

export async function board(c) {
  c.env.firmware = 'Zephyr 4.4.3, WAMR 2.4.6 (interpreter), nucleo_h753zi'
  if (real) {
    c.env.board = real
    must('stty', ['-f', real, '115200', 'raw', '-echo', '-hupcl'])
    const input = createReadStream(real), output = createWriteStream(real)
    c.cleanup(() => { input.destroy(); output.destroy() })
    const con = new Console(input, output)
    await sleep(500) // whatever the board was still saying belongs to nobody
    const reset = async () => {
      con.text = ''
      output.write('reboot\r')
      const i = await until(() => con.text.indexOf('*** Booting') + 1, 20000, 20)
      con.text = con.text.slice(i - 1)
      return con.ready()
    }
    return { con, boot: await reset(), real: true, reset }
  }
  if (!existsSync(renode) || !existsSync(bin)) throw new Error('run scripts/build.d/devices.sh first')
  c.env.board = 'Renode 1.17.1 platforms/boards/nucleo_h753zi.repl'
  const dir = tmp(c, 'nucleo-' + String(c.item.id)), port = await freePort()
  const p = spawn(renode, ['--console', '--plain', '--disable-gui'], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] })
  let log = ''
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { log += d })
  c.cleanup(async () => { p.stdin.write('quit\n'); await until(() => p.exitCode !== null, 5000).catch(() => p.kill('SIGKILL')) })
  const monitor = line => p.stdin.write(line + '\n')
  monitor(`$port=${port}`)
  monitor(`$bin=@${bin}`)
  monitor(`python "ledlog = '${dir}/led.log'"`)
  monitor(`include @${at('firmware/nucleo.resc')}`)
  const sock = await until(() => new Promise((ok, no) => { const s = connect(port, '127.0.0.1', () => ok(s)).on('error', no) }), 30000)
    .catch(e => { throw new Error(e.message + '\n' + log.slice(-2000)) })
  sock.on('error', () => {})
  c.cleanup(() => sock.destroy())
  const con = new Console(sock, sock)
  monitor('start')
  return {
    con, monitor, boot: await con.ready(), log: () => log,
    // The black button: the machine starts again from its flash.
    reset: async () => { monitor('machine Reset'); return con.ready() },
    leds: () => readFileSync(`${dir}/led.log`, 'utf8').trim().split('\n').filter(Boolean).map(l => l.split(' ').map(Number)),
    celsius: t => monitor(`sysbus.i2c1.thermometer Temperature ${t}`),
  }
}
export const standIn = '実機 NUCLEO-H753ZI の代わりに、同じファームウェアを Renode 1.17.1 の nucleo_h753zi で動かした'

// Writes a module into slot a or b, one flash word at a time.
export async function flash(con, slot, wasm) {
  const { crc32 } = await import('node:zlib')
  const say = async l => { const r = await con.ask(l); if (r.at(-1) !== 'ok') throw new Error(`${l}: ${r}`) }
  await say(`erase ${slot}`)
  for (let i = 0; i < wasm.length; i += 32) await say(`put ${slot} ${i} ${wasm.subarray(i, i + 32).toString('hex')}`)
  await say(`commit ${slot} ${wasm.length} ${crc32(wasm).toString(16)}`)
}
