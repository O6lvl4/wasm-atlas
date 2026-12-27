import { sqlite, fill } from '/web/sqlite.js'
const s = await sqlite(), pool = await s.installOpfsSAHPoolVfs({ name: 'atlas-087' }), db = new pool.OpfsSAHPoolDb('/history.db')
const had = db.selectValue("SELECT count(*) FROM sqlite_master WHERE name = 'run'") === 1; if (!had) fill(db)
const rows = db.selectArrays('SELECT id, name, state, ms FROM run ORDER BY id'); db.close(); postMessage({ had, rows })
