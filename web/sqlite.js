// The engine is SQLite's own Wasm. The log, the SQL and the judgement are kernels/runs.almd.
import init from '/node_modules/@sqlite.org/sqlite-wasm/dist/index.mjs'
import * as r from '/build/runs.js'
export { r }
export async function sqlite() { await r.init(); return init({ print: () => {}, printErr: () => {} }) }
export const runs = () => r.parse_log(r.sample_log())
export const fill = db => db.exec(r.store_sql(runs()))
