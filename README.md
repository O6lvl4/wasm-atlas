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
| `apps/` | iOS、Android、macOS、Windows、Linux、TV のアプリ |
| `infra/` `host/` | コンテナ、Kubernetes、ゲートウェイ、起動判定 |
| `firmware/` `ros/` | マイコンと ROS 2 |
| `web/` | ブラウザで動くデモ |
| `evidence/` | 検査が書いた記録。`evidence/ci/` は GitHub Actions の x86-64、Arm、Windows、macOS での実行結果 |

## Almide 以外で書いた部分

項目ごとの分担は `atlas/almide.json` にあり、[RESULTS.md](RESULTS.md) の表にも出ます。計算はできるだけ Almide に置き、次のものだけをほかの言語にしています。

- SIMD（項目 3・19、Rust）と共有メモリ（4、WAT）: Almide の Wasm 出力にこの機能がない
- GPU の上で動く計算: WGSL と GLSL
- 相手の数値の幅に合わせる小さな WAT: Envoy、Extism、Fastly、Spin など。Almide は整数を i64 で渡す
- 画面と機器を持つ側: ブラウザは JavaScript、ほかは Swift、Java、C#、Python、C。それぞれの API を呼び、計算は Almide に渡す
- 推論と DB のエンジン: ONNX Runtime Web、SQLite、DuckDB の既製の Wasm

58〜60 は、既存の Linux のプログラムを Nautra で動かす項目なので、Almide は使っていません。

「一部」の項目に要る機器やアカウントは [docs/remaining.md](docs/remaining.md) にあります。

## 使っている他者の素材

`fixtures/digits.json` は MNIST の評価用画像から数字ごとに 1 枚ずつ取った 10 枚です（Yann LeCun、Corinna Cortes、CC BY-SA 3.0）。推論のモデル（MNIST-12、MobileNetV4）は `scripts/build.d/models.sh` がハッシュを確かめて取得します。
