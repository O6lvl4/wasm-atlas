import { item } from '../lib/browser.mjs'
export default async c => { const { r } = await item(c, 90); c.equal('Parquet のファイルを読んでいる', r.magic, 'PAR1PAR1'); c.equal('10件中2件失敗の版は20%、5件すべて成功の版は0%', r.rows, [{ version: 'v1', runs: 10, failed: 2, percent: 20 }, { version: 'v2', runs: 5, failed: 0, percent: 0 }]) }
