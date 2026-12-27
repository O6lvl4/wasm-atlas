// The line between a site and the cloud, with a switch: a TCP relay that can be
// down (connections are refused) or lose answers (requests arrive, replies do
// not). Node: a fixture of the checks, not a part of what they check.
import net from 'node:net'
export async function line(c, host, port) {
  let up = true, loseAnswers = 0
  const open = new Set(), stats = { refused: 0, passed: 0, lost: 0 }
  const accept = s => {
    const far = net.connect(port, host), lose = loseAnswers > 0 && loseAnswers--; open.add(s); open.add(far); stats.passed++
    s.pipe(far); if (lose) far.once('data', () => { stats.lost++; s.destroy(); far.destroy() }); else far.pipe(s)
    for (const x of [s, far]) { x.on('error', () => {}); x.on('close', () => { s.destroy(); if (!lose) far.destroy(); open.delete(x) }) }
  }
  let server = net.createServer(accept)
  const listen = p => new Promise(r => server.listen(p, '127.0.0.1', () => r(server.address().port)))
  const at = await listen(0)
  c.cleanup(() => { for (const s of open) s.destroy(); server.close() })
  return {
    port: at, stats, loseNextAnswer: () => { loseAnswers++ }, isUp: () => up,
    // Nothing listens while it is down, so a connection is refused, as with no route.
    async down() { up = false; for (const s of open) s.destroy(); await new Promise(r => server.close(r)) },
    async restore() { server = net.createServer(accept); await listen(at); up = true },
  }
}
