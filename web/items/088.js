import { sqlite, fill, r } from '/web/sqlite.js'
export default async () => {
  const s = await sqlite(); const db = new s.oo1.DB(':memory:'); fill(db); let calls = 0
  db.createFunction('is_slow', (_, ms, limit) => { calls++; return r.is_slow(ms, limit) }, { deterministic: true })
  return { edge: db.selectArrays('SELECT is_slow(99, 100), is_slow(100, 100)')[0], moved: db.selectArrays('SELECT is_slow(99, 99), is_slow(100, 101)')[0], slow: db.selectValues('SELECT id FROM run WHERE is_slow(ms, 100) ORDER BY id'), calls }
}
