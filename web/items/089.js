import { duck } from '/web/duck.js'
export default async () => {
  const { db, rows } = await duck(), csv = 'env,run,ms\nbrowser,1,12.5\nbrowser,2,13.5\nbrowser,3,16.0\ncli,1,4.0\ncli,2,5.0\ncli,3,4.5\ncli,4,6.5\n'
  await db.registerFileText('bench.csv', csv); return { rows: await rows("SELECT env, avg(ms)::DOUBLE AS mean, count(*) AS n FROM read_csv('bench.csv') GROUP BY env ORDER BY env") }
}
