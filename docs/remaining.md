# 「一部」を達成にするために要るもの

34 件とも実装は動いています。条件が名指しする実機やサービスの代わりに、シミュレーターやローカルの公式ツールを使っているので「一部」にしています。

## GitHub Actions（1・42・45）

`.github/workflows/platforms.yml` が x86-64、Windows、Linux で動かします。動いたら次のとおりです。

```sh
gh run download <run id> --dir tmp/ci && mkdir -p evidence/ci && cp tmp/ci/*/*.json evidence/ci/ && npm run check 1 42 43 45
```

## 実機

| 項目 | 要るもの | 手順 |
|---|---|---|
| 31 | 年式の違う TV 2 台 | `node scripts/devices.mjs serve` が出す URL を TV のブラウザで開き、`npm run check 31` |
| 33 | LG の TV（webOS 22 以降） | 同上。ブラウザから OS の版が読めない場合は、アプリとして入れる |
| 35 | 字幕に対応した TV と、対応しない TV | 同上 |
| 32 | Samsung の TV（Tizen 6.5 以降）と証明書 | `build/tizen` を Tizen Studio で包んで入れ、方向キーだけで全 27 ページを往復する。目で確かめる |
| 34・39 | Android TV、Android の端末 | USB デバッグを有効にし、`ATLAS_ANDROID=<serial> npm run check 34 39` |
| 36・37 | iPhone | `apps/ios/Atlas.xcodeproj` から入れ、`ATLAS_IPHONE=<udid> npm run check 36 37`。36 は機内モードで行う |
| 38 | iOS 27.2.1 以降の iPhone | `ATLAS_IPHONE=<udid> npm run check 38` |
| 40 | iPhone と Android の端末 | 上の 2 つの変数を両方つけて `npm run check 40` |
| 46・47・50 | WebXR 対応のヘッドセット（50 は手の追跡も） | HTTPS で `/web/xr.html` を開く。目で確かめる |
| 48・49 | WebXR の AR に対応した端末、1 m の目印 | 同上。49 は同じ目印を 5 回測る |
| 76・79 | ST の NUCLEO-H753ZI | `zephyr.bin` を書き込み、`ATLAS_BOARD=/dev/cu.usbmodemXXXX npm run check 76 79` |
| 77 | 同じ基板 | 同上。緑の LED を目で確かめる |
| 78・80 | 同じ基板と I²C の温度計 | 実機用の検査がまだない |
| 51 | もう 1 台の端末 | `nautra pull` をダイジェストで行い、同じ入力の出力を比べる |
| 101 | Linux の実機（Raspberry Pi など） | Greengrass nucleus lite を入れ、同じ `ggl-cli deploy` を行う |

`ATLAS_IPHONE`、`ATLAS_ANDROID`、`ATLAS_BOARD` の経路は書いてありますが、実機ではまだ動かしていません。

## クラウドのアカウント

| 項目 | 要るもの |
|---|---|
| 66・68・70 | AWS の Lambda、Step Functions、S3、SQS |
| 103・104・105 | AWS の IoT Core と Device Shadow、Kinesis Data Streams |
| 71 | Cloudflare Workers |
| 74 | Fastly Compute と KV Store |
| 75 | Cloudflare Workers と Fastly Compute |
