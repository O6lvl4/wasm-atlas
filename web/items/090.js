import { duck } from '/web/duck.js'
const log = '/fixtures/runs.parquet'
export default async () => {
  const { db, rows } = await duck(), file = new Uint8Array(await (await fetch(log)).arrayBuffer()), magic = new TextDecoder().decode(file.subarray(0, 4)) + new TextDecoder().decode(file.subarray(-4))
  await db.registerFileBuffer('runs.parquet', file); await db.registerFileText('modules.csv', await (await fetch('/fixtures/modules.csv')).text())
  return { magic, rows: await rows("SELECT m.version, count(*) AS runs, count(*) FILTER (r.failed) AS failed, 100.0 * count(*) FILTER (r.failed) / count(*) AS percent FROM read_parquet('runs.parquet') r JOIN read_csv('modules.csv') m ON r.module = m.id GROUP BY m.version ORDER BY m.version") }
}
