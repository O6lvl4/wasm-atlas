import { envoy, upstream } from '../lib/envoy.mjs'
export default async c => {
  const old = await upstream(c, (req, res) => res.end('old')), fresh = await upstream(c, (req, res) => res.end('new'))
  const proxy = await envoy(c, { plugin: 'split', clusters: { old: old.port, new: fresh.port }, routes: [
    { match: { prefix: '/', headers: [{ name: 'x-atlas-group', string_match: { exact: '0' } }] }, route: { cluster: 'new' } },
    { match: { prefix: '/' }, route: { cluster: 'old' } }] })
  const numbers = Array.from({ length: 100 }, (_, i) => i), answers = []
  for (const n of numbers) answers.push(await (await fetch(`${proxy.url}/user/${n}`)).text())
  const number = r => Number(r.url.split('/').pop())
  const zero = numbers.filter(n => String(n).endsWith('0'))
  c.equal('新版に届いたのは末尾が 0 の 10 件だけ', fresh.seen.map(number), zero)
  c.equal('残りの 90 件は旧版に届いた', old.seen.map(number), numbers.filter(n => !zero.includes(n)))
  c.equal('呼び出し側が受けた応答も同じ振り分け', numbers.filter(n => answers[n] === 'new'), zero)
  c.ok('フィルターが書いた番号が API から見える', [...old.seen, ...fresh.seen].every(r => r.headers['x-atlas-group'] === String(number(r) % 10)))
  const forged = await fetch(`${proxy.url}/user/5`, { headers: { 'x-atlas-group': '0' } })
  c.equal('呼び出し側が番号を偽っても旧版に届く', [await forged.text(), old.seen.at(-1).headers['x-atlas-group']], ['old', '5'])
}
