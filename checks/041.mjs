import { writeFileSync, readFileSync } from 'node:fs'
import { must, tmp, at } from '../lib/tools.mjs'
export default async c => {
  const dir = tmp(c, '041')
  // The answers are worked out here by hand: 5 rows; 1200+3400.5+0+980+15 = 5595.5; 0.1+0.2+0.3+0.15+0.25 = 1.
  const text = '\uFEFF店舗名,売上（円）,重さ,備考\r\n渋谷,"1,200",0.1,\r\n新宿,3400.5,0.2,"改装中、\r\n""仮店舗"""\r\n池袋,0,0.3,\r\n"横浜, 西口",980,0.15,新規\r\n千葉,15,0.25,\r\n'
  writeFileSync(`${dir}/売上.csv`, text)
  // 日付,数量 / 1月,-3 / 2月,10 in Shift_JIS.
  writeFileSync(`${dir}/sjis.csv`, Buffer.from([0x93, 0xfa, 0x95, 0x74, 0x2c, 0x90, 0x94, 0x97, 0xca, 0x0a, 0x31, 0x8c, 0x8e, 0x2c, 0x2d, 0x33, 0x0a, 0x32, 0x8c, 0x8e, 0x2c, 0x31, 0x30, 0x0a]))
  writeFileSync(`${dir}/broken.csv`, 'a,b\n1,2\n3\n')
  must(at('build/tools/atlas-mac'), [at('build/app'), '--check', `${dir}/report`, `${dir}/売上.csv`, `${dir}/sjis.csv`, `${dir}/broken.csv`], { timeout: 60000 })
  const r = readFileSync(`${dir}/report`, 'utf8').trim().split('\n').map(l => JSON.parse(l)), t = r.filter(x => x.kind === 'table')
  c.equal('ページの誤り', r.filter(x => x.kind === 'error'), [])
  c.equal('行数', t[0]?.title.normalize('NFC'), '売上.csv: 5 行')
  c.equal('日本語の列名と列ごとの合計', t[0]?.cells, [['列', '入力済み', '合計'], ['店舗名', '5', '—'], ['売上（円）', '5', '5595.5'], ['重さ', '5', '1'], ['備考', '2', '—']])
  c.equal('Shift_JIS の見本', [t[1]?.title, t[1]?.cells], ['sjis.csv: 2 行', [['列', '入力済み', '合計'], ['日付', '2', '—'], ['数量', '2', '7']]])
  c.ok('列数の合わない行は集計せず知らせる', /読めません/.test(t[2]?.title) && t[2].cells.length === 0, t[2]?.title)
  c.env.macos = must('sw_vers', ['-productVersion']).text.trim()
  c.env.drop = 'ドロップは AppKit が渡す NSDraggingInfo を検査側で作って渡した'
}
