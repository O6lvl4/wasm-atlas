import init from '/node_modules/@sqlite.org/sqlite-wasm/dist/index.mjs'
export const sqlite = () => init({ print: () => {}, printErr: () => {} })
// Ten runs, three of them failed: 3, 6 and 9.
export const runs = Array.from({ length: 10 }, (_, i) => [i + 1, `job-${i + 1}`, (i + 1) % 3 ? 'ok' : 'failed', [40, 99, 100, 250, 12, 101, 98, 500, 77, 100][i]])
export const fill = db => { db.exec('CREATE TABLE run(id INTEGER PRIMARY KEY, name TEXT, state TEXT, ms INTEGER)'); for (const r of runs) db.exec({ sql: 'INSERT INTO run VALUES(?,?,?,?)', bind: r }) }
