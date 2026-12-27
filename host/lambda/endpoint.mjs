// The Lambda service's place for local runs: takes Invoke calls by function
// name and passes each to a free runtime container (one event at a time each,
// as in Lambda). Everything else goes to UPSTREAM, if one is named.
//   node endpoint.mjs PORT '{"name": ["http://container:8080", ...]}' [UPSTREAM]
// Prints one JSON line for each invocation.
//
// This stands in for AWS and is no part of the function or its runtime. Node,
// because the pool is shared between requests and it runs in a Linux container:
// Almide 0.71.3 keeps such state in kv, which a wasm build refuses (E081), and a
// native Linux build needs the rust target aarch64-unknown-linux-musl, which
// is not installed here (nothing is installed globally for this repo).
import http from 'node:http'
import os from 'node:os'
const [port, functions, upstream] = process.argv.slice(2)
const free = Object.fromEntries(Object.entries(JSON.parse(functions)).map(([n, urls]) => [n, [...urls]])), waiting = Object.fromEntries(Object.keys(free).map(n => [n, []]))
const take = n => free[n].length ? free[n].shift() : new Promise(r => waiting[n].push(r))
const give = (n, u) => waiting[n].length ? waiting[n].shift()(u) : free[n].push(u)
process.on('SIGTERM', () => process.exit(0))
const answer = (q, r) => {
  const chunks = []
  q.on('data', d => chunks.push(d)).on('end', async () => {
    const body = Buffer.concat(chunks), name = decodeURIComponent(q.url).match(/^\/2015-03-31\/functions\/(?:.*:)?([\w-]+)\/invocations/)?.[1]
    if (name && free[name]) {
      const at = await take(name), start = Date.now()
      try {
        const a = await fetch(`${at}/2015-03-31/functions/function/invocations`, { method: 'POST', body }), text = await a.text()
        const failed = a.headers.get('x-amz-function-error') ?? (/^\{"errorType"|^\{"errorMessage"/.test(text) ? 'Unhandled' : null)
        console.log(JSON.stringify({ function: name, runtime: at, start, end: Date.now(), failed, event: body.toString() }))
        r.writeHead(200, { 'Content-Type': 'application/json', 'X-Amz-Executed-Version': '$LATEST', ...(failed ? { 'X-Amz-Function-Error': failed } : {}) }).end(text)
      } catch (e) { r.writeHead(502).end(String(e)) } finally { give(name, at) }
    } else if (upstream && !name) {
      const to = new URL(upstream)
      http.request({ host: to.hostname, port: to.port, method: q.method, path: q.url, headers: q.headers }, a => { r.writeHead(a.statusCode, a.headers); a.pipe(r) }).on('error', e => r.writeHead(502).end(String(e))).end(body)
    } else r.writeHead(404, { 'Content-Type': 'application/json', 'x-amzn-ErrorType': 'ResourceNotFoundException' }).end('{"Type":"User","Message":"Function not found"}')
  })
}
// Each address by itself: UPSTREAM may hold the same port on another loopback address.
for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4') http.createServer(answer).listen(Number(port), a.address)
