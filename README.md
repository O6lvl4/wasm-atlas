# wasm-atlas

「Wasm Platform Atlas」の 110 項目を 1 つずつ実装し、項目ごとの達成条件を検査するリポジトリです。計算の核は [Almide](https://github.com/almide/almide) で書いて Wasm にし、配布と実行には [Nautra](https://github.com/nautrahq/nautra) を使います。

結果は [RESULTS.md](RESULTS.md) にあります。達成と数えるのは、条件に書いてあるとおりの環境で検査が通ったものだけです。実機やクラウドの代わりにシミュレーターや模擬サーバーを使ったものは「一部」と記録しています。

## 使い方

```sh
npm ci
bash scripts/build.sh          # build/ に Wasm を作る
npm run check -- 7 11-15       # 項目を選んで検査。引数なしなら全部
npm run report                 # RESULTS.md と Wasm-Cloud-Progress.json を書く
bash scripts/break.sh          # カーネルをわざと壊し、検査が落ちることを確かめる
```

`Wasm-Cloud-Progress.json` は、Atlas のページの「保存済みのJSONを読み込む」からそのまま読み込めます。

ブラウザの項目は、`node scripts/serve.mjs` のあと `http://127.0.0.1:8110/web/item.html?id=7` のように番号で開けます。

## 中身

| 場所 | 内容 |
|---|---|
| `atlas/items.json` | 110 項目と達成条件 |
| `checks/` | 項目ごとの検査 |
| `kernels/` | Almide で書いた計算 |
| `native/` | Almide 以外で書いた部分。理由は各ファイルの先頭にある |
| `web/` | ブラウザで動くデモ |
| `evidence/` | 検査が書いた記録 |

## Almide 以外で書いた部分

Almide 0.71 の Wasm 出力には SIMD と共有メモリがないので、項目 3・19（Rust）と 4（WAT）の核は別の言語です。WebGPU、WebCodecs、DOM などを呼ぶ側は JavaScript、GPU の上で動く計算は WGSL です。

## 使っている他者の素材

`fixtures/digits.json` は MNIST の評価用画像から数字ごとに 1 枚ずつ取った 10 枚です（Yann LeCun、Corinna Cortes、CC BY-SA 3.0）。推論のモデル（MNIST-12、MobileNetV4）は `scripts/build.d/models.sh` がハッシュを確かめて取得します。
