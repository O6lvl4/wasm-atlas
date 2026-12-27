import { duck } from '/web/duck.js'
import * as r from '/build/runs.js'
export default async ({ stage }) => {
  await r.init(); const { db, rows } = await duck(), file = new Uint8Array(await (await fetch('/fixtures/runs.parquet')).arrayBuffer()), text = b => new TextDecoder().decode(b), magic = text(file.subarray(0, 4)) + text(file.subarray(-4))
  await db.registerFileBuffer('runs.parquet', file); await db.registerFileText('modules.csv', await (await fetch('/fixtures/modules.csv')).text())
  const counted = await rows(r.rates_sql('runs.parquet', 'modules.csv')), rates = r.rates(counted); stage.textContent = rates.map(x => x.text).join(' / ')
  return { magic, counted, rates }
}
