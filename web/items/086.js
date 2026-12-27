import { sqlite, fill } from '/web/sqlite.js'
export default async ({ stage }) => {
  const s = await sqlite()
  // Called after the network is gone; the database is made then, in memory.
  globalThis.offline = async () => { const reach = await fetch('/atlas/items.json?' + Math.random()).then(() => true, () => false), db = new s.oo1.DB(':memory:'); fill(db); const failed = db.selectObjects("SELECT id, name FROM run WHERE state = 'failed' ORDER BY id"); stage.textContent = JSON.stringify(failed); return { reach, all: db.selectValue('SELECT count(*) FROM run'), failed } }
  return { version: s.version.libVersion }
}
