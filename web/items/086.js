import { sqlite, fill, runs, r } from '/web/sqlite.js'
export default async ({ stage }) => {
  const s = await sqlite()
  // Called after the network is gone; the database is made then, in memory.
  globalThis.offline = async () => {
    const reach = await fetch('/atlas/items.json?' + Math.random()).then(() => true, () => false), db = new s.oo1.DB(':memory:'); fill(db)
    const failed = db.selectObjects(r.state_sql('failed')); stage.textContent = JSON.stringify(failed)
    return { reach, all: db.selectObjects(r.all_sql()).length, failed, as_almide_finds: r.digest(failed) === r.digest(r.with_state(runs(), 'failed')) }
  }
  return { version: s.version.libVersion }
}
