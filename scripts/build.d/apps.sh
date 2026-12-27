#!/usr/bin/env bash
# build/app: the pages, modules and data every host app of items 31-43 carries, and the inputs CI is given.
set -euo pipefail
export PATH="$HOME/.cargo/bin:$PATH"
newer() { [ ! -e "$2" ] || [ "$1" -nt "$2" ]; }
app=build/app
mkdir -p $app/data build/tools
cp -p apps/pages/*.html apps/pages/*.js apps/pages/*.css $app/
cp -p apps/pages/data/* $app/data/
for k in tvprobe device desk; do cp -p build/$k.wasm build/$k.js $app/; done
# TVs: almide 0.71.3 writes calls in tail position as return_call, which engines before Chromium 112 refuse
# (webOS 24 and Tizen 8 have 108). A plain call and a return do the same with one more frame.
cp -p build/tv.js $app/
if newer build/tv.wasm $app/tv.wasm; then
  wasm-tools print build/tv.wasm | sed -E 's/^( *)return_call_indirect (.*)$/\1call_indirect \2\n\1return/; s/^( *)return_call (.*)$/\1call \2\n\1return/' | wasm-tools parse -o $app/tv.wasm
  wasm-tools validate --features=mvp,mutable-global,bulk-memory,sign-extension,saturating-float-to-int,multi-value $app/tv.wasm
fi
if newer apps/tools/media.swift $app/data/movie.mp4; then
  swiftc -O apps/tools/media.swift -o build/tools/media && build/tools/media $app/data && rm -f $app/data/*.sb-*
fi
if newer apps/tools/ocr.swift build/tools/ocr; then swiftc -O apps/tools/ocr.swift -o build/tools/ocr; fi
# 38: the command as a static Linux arm64 program, alone in a tar. rust-lld, since the Mac's cc links no ELF.
if newer kernels/box_sales.almd build/box_sales; then
  CARGO_TARGET_AARCH64_UNKNOWN_LINUX_MUSL_LINKER=rust-lld almide build kernels/box_sales.almd --release --target aarch64-unknown-linux-musl -o build/box_sales 2>&1 | grep -E '^(error|Built)' || true
fi
if newer build/box_sales $app/data/box.tar; then
  rm -rf build/box && mkdir -p build/box/bin build/box/tmp && cp build/box_sales build/box/bin/sales
  COPYFILE_DISABLE=1 tar --format ustar --no-xattrs --uid 0 --gid 0 -cf $app/data/box.tar -C build/box bin tmp && rm -rf build/box
fi
# The host apps of this Mac. Android needs .tools/android (apps/android/tools.sh), iOS the simulator SDK.
if newer apps/macos/main.swift build/tools/atlas-mac; then swiftc -O -swift-version 6 apps/macos/main.swift -o build/tools/atlas-mac; fi
if newer apps/converter/src/main.rs build/tools/atlas-converter; then
  cargo build -q --release --manifest-path apps/converter/Cargo.toml --target-dir build/converter-target
  cp build/converter-target/release/atlas-converter build/tools/; rm -rf build/converter-target        # 1 GB
fi
stale() { [ ! -e "$1" ] || [ -n "$(find "${@:2}" -type f -newer "$1" -print -quit)" ]; }
if [ -d .tools/android/jdk ] && stale build/atlas.apk apps/android $app; then bash apps/android/build.sh > build/android.log 2>&1 || { tail -20 build/android.log; exit 1; }; fi
if stale build/ios/stamp apps/ios $app; then bash apps/ios/build.sh && touch build/ios/stamp; fi
# What the CI runners need and cannot build. The checks compare these with build/.
mkdir -p fixtures/ci
for f in blend.wasm tidy.wasm desk.wasm desk.js; do cmp -s build/$f fixtures/ci/$f || cp build/$f fixtures/ci/$f; done
node apps/tv/bundle.mjs
