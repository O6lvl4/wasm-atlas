import * as duckdb from '/node_modules/@duckdb/duckdb-wasm/dist/duckdb-browser.mjs'
export async function duck() {
  const d = '/node_modules/@duckdb/duckdb-wasm/dist/', db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(d + 'duckdb-browser-eh.worker.js')); await db.instantiate(d + 'duckdb-eh.wasm')
  const c = await db.connect(), rows = async q => (await c.query(q)).toArray().map(r => Object.fromEntries(Object.entries(r.toJSON()).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])))
  return { db, c, rows }
}
