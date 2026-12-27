# 全部を達成にするために必要なもの

110 件のうち 79 件が達成、31 件が「一部」です（2026-12-28 時点）。31 件とも実装は動いています。達成条件にある実機やクラウドの代わりに、シミュレーターやローカルの公式ツールで確かめたので「一部」にしています。

## そろえるもの

進めやすい順です。

| そろえるもの | 進む項目 | 件数 | 補足 |
|---|---|---|---|
| Cloudflare のアカウント | 71 | 1 | 小さな Worker を 1 つ公開する |
| AWS のアカウント | 66・68・70、103〜105 | 6 | 小さく試して消せば少額の見込み。料金は始める前に確かめる |
| iPhone（iOS 27.2.1 以降）と開発用証明書 | 36〜38 | 3 | 検査用アプリを入れる。36 は機内モードにする |
| Linux の実機（Raspberry Pi など） | 101・51 | 2 | 51 は別の端末なら何でもよい |
| マイコン基板 ST NUCLEO-H753ZI | 76・77・79 | 3 | USB でつなぐ。77 は LED を目で確かめる |
| 同じ基板と I²C の温度計（TMP108） | 78・80 | 2 | 実機用の検査をこれから作る |
| Fastly のアカウント | 74・75 | 2 | 75 は Cloudflare も要る |
| Android の端末 | 39・40 | 2 | 40 は iPhone も要る |
| Android TV | 34 | 1 | |
| Samsung の TV（Tizen 6.5 以降）と証明書 | 32 | 1 | 目で確かめる |
| LG の TV（webOS 22 以降） | 33 | 1 | |
| 年式の違う TV 2 台 | 31 | 1 | 上の TV を使い回せる |
| 字幕に対応した TV と、対応しない TV | 35 | 1 | 同上 |
| WebXR 対応のヘッドセット | 46・47・50 | 3 | 50 は手の追跡も要る。目で確かめる |
| WebXR の AR に対応した端末と、1 m の目印 | 48・49 | 2 | ヘッドセットが AR に対応していれば兼ねられる |

合計 31 件です。

## 手順

### 71 Cloudflare、74・75 Fastly

手元では `native/edge/workers/` と `build/edge/` のものを公式のローカル実行環境で動かしています。本物に置いて、同じ入力を送って比べます。デプロイ用の設定と、公開先を相手にする検査は、これから作ります。

### 66・68・70、103〜105 AWS

| 項目 | 使うサービス | することと、いまの代わり |
|---|---|---|
| 66 | Lambda | 同じ関数を置いて、同じ JSON を渡す（いまは Runtime Interface Emulator） |
| 68 | Lambda、Step Functions、S3 | 同じ定義で 100 行を分散処理する（いまは moto） |
| 70 | Lambda、Step Functions、SQS | 承認を待って再開する（いまは Step Functions Local） |
| 103 | IoT Device Shadow | 切断と再接続で設定を同期する（いまは moto） |
| 104 | Kinesis Data Streams | 10 分間の切断のあと 10 件を送る（いまは kinesis-mock）。条件にある Stream Manager も、いまは自作の部品で代えている |
| 105 | IoT Core | 集計だけが届くことを確かめる（いまは mosquitto） |

終わったら作ったものを消します。

### 36〜40 iPhone と Android

```sh
# iPhone: apps/ios/Atlas.xcodeproj を Xcode で開き、チームを選んで入れる
ATLAS_IPHONE=<udid> npm run check 36 37 38
# Android: USB デバッグを有効にする
ATLAS_ANDROID=<serial> npm run check 34 39
# 両方をつないで
ATLAS_IPHONE=<udid> ATLAS_ANDROID=<serial> npm run check 40
```

### 31・33・35 TV

`node scripts/devices.mjs serve` が出す URL を、`MODEL-YEAR` を機種と年に替えて TV のブラウザで開きます。そのあと `npm run check 31 33 35` で判定します。33 でブラウザから OS の版が読めないときは、アプリとして入れます。

### 32 Samsung の TV

`build/tizen` を Tizen Studio で包んで入れ、方向キーだけで全 27 ページを往復します。

### 34 Android TV

上の Android と同じです。

### 46〜50 ヘッドセットと AR

HTTPS で `/web/xr.html` を開き、項目のボタンを押します。

- 46: 頭を左右に動かしても、部品どうしの位置が変わらない
- 47: 重なった 2 個のうち手前だけが選ばれ、空振りでは何も開かない
- 48: 床を見つけた場所に 1 台だけ置け、見つける前は置けない
- 49: 実測 1 m の目印を 5 回測り、誤差の中央値が 5 cm 以内
- 50: つまむ・離すを 10 回くり返して二重にならず、手が隠れると止まる

### 76〜80 マイコン

`build/firmware/zephyr/zephyr.bin` を基板の USB ドライブにコピーします。

```sh
ATLAS_BOARD=/dev/cu.usbmodemXXXX npm run check 76 77 79
```

### 51 別の端末

その端末に Nautra を入れ、ダイジェストを指定してイメージを取得し、同じ入力から同じ出力が出るかを比べます。

### 101 Linux の実機

AWS IoT Greengrass の nucleus lite を入れ、同じ `ggl-cli deploy` で v1、v2、v1 の順に配ります。AWS のアカウントは要りません。

## 注意

- 実機をつなぐ経路（`ATLAS_IPHONE`、`ATLAS_ANDROID`、`ATLAS_BOARD`）は書いてありますが、実機ではまだ動かしていません。手直しが要るかもしれません
- 37・39・78・80 の条件の文には「実機」と書かれていません。シミュレーターでよいと読めば達成ですが、厳しいほうに揃えています
