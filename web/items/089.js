import { duck } from '/web/duck.js'
import * as r from '/build/runs.js'
export default async ({ stage }) => {
  await r.init(); const { db, rows } = await duck(), csv = 'env,run,ms\nbrowser,1,12.5\nbrowser,2,13.5\nbrowser,3,16.0\ncli,1,4.0\ncli,2,5.0\ncli,3,4.5\ncli,4,6.5\n'
  await db.registerFileText('bench.csv', csv); const got = await rows(r.mean_sql('bench.csv')); stage.textContent = JSON.stringify(got)
  return { rows: got, almide_agrees: r.same_means(got, r.means(csv)) }
}
