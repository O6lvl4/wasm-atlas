# wasm-atlas

`atlas/items.json` の 110 項目（Wasm Platform Atlas）を 1 つずつ実装し、`done`（達成条件）を検査する repo。

## 1 項目の形

- `checks/NNN.mjs`: `export default async c => {…}`。`c` は `lib/check.mjs` の `Check`。達成条件の文を 1 つずつ `c.ok` / `c.equal` にする
- `kernels/*.almd`: 計算の核。まず Almide で書く。Almide で書けない部分（SIMD、共有メモリ、相手側 SDK の都合）は `native/` に置き、理由をコメントで書く
- `web/items/NNN.js`: ブラウザの項目。`/web/item.html?id=N` で人も開ける。検査は `lib/browser.mjs` の `item(c, N)`
- `scripts/build.sh`: `build/` を作る。分野ごとの手順は `scripts/build.d/NAME.sh`
- `node scripts/atlas.mjs run 12 40-45` で実行、`report` で `RESULTS.md`

## 判定で守ること

- `met` は、条件を**書いてあるとおりの環境**で確かめたときだけ。回数・件数・許容誤差・台数も条件どおりにする
- 条件が実機や特定のクラウドを名指ししていて、シミュレーター・模擬サーバー・別の製品で代えたら `c.substitute('何の代わりに何を使ったか')`（結果は `partial`）
- 代わりも立てられないなら `c.block('要るもの')`
- 検査が落ちる仕組みになっているかを、わざと壊して 1 度は確かめる。期待値を実装の出力から写さない
- `evidence/` を手で書かない

## 環境

- ツールは `.tools/`（git 管理外）に置く。Homebrew・グローバルへのインストールはしない
- この Mac のほかのコンテナ・イメージ・ボリュームには触らない。作るものは名前を `atlas-` で始め、`c.cleanup` で片付ける
- 課金されるクラウドや外部のアカウントには触らない
- シェルの `ls` は対話用の別名で止まることがある。`/bin/ls` を使う
