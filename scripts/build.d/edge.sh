#!/usr/bin/env bash
# Items 71-75 and 91-100. Run from the repo root by scripts/build.sh, or alone.
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="$HOME/.cargo/bin:$PATH"
out=build/edge
mkdir -p $out
merge=tools/edge/node_modules/.bin/wasm-merge
# Released tools, into .tools/edge: URL SHA256 DIRECTORY
fetch() {
  [ -e ".tools/edge/$3" ] && return 0
  local dir=".tools/edge/$3.part"
  rm -rf "$dir" && mkdir -p "$dir"
  curl -sSfL "$1" -o "$dir.tgz"
  echo "$2  $dir.tgz" | shasum -a 256 -c - >/dev/null
  tar xzf "$dir.tgz" -C "$dir" && rm "$dir.tgz" && mv "$dir" ".tools/edge/$3"
}
fetch https://github.com/fastly/Viceroy/releases/download/v0.23.0/viceroy_v0.23.0_darwin-arm64.tar.gz aff023f807e890969f7555fcb7a523d3c3c9c632788f50e921da7b06f8083da3 viceroy_v0.23.0_darwin-arm64
fetch https://github.com/bytecodealliance/componentize-go/releases/download/v0.5.4/componentize-go-darwin-arm64.tar.gz 64a42e3c66d0c7fad344f3a293bd48d4c931e327e8b9a5de7e1ba6ddb19d8a6d componentize-go-darwin-arm64
fetch https://go.dev/dl/go1.27.5.darwin-arm64.tar.gz fc3e42ad253316ca380b8c79650e5949a2070035240bcba14020400eef19d2b0 go-1.27.5
chmod +x .tools/edge/componentize-go-darwin-arm64/componentize-go
[ -x "$merge" ] || (cd tools/edge && npm ci --no-audit --no-fund --silent)
# older OUT IN...: true when OUT is missing or any IN is newer
# Only what Almide emits: with --all-features wasm-merge writes the compact import section, which V8 in Envoy refuses.
features=(--enable-bulk-memory --enable-tail-call --enable-mutable-globals --enable-multivalue --enable-nontrapping-float-to-int --enable-sign-ext --enable-reference-types)
older() { local o=$1; shift; [ -e "$o" ] || return 0; for i; do [ "$i" -nt "$o" ] && return 0; done; return 1; }
src=kernels/edge/src
kernel() { (cd kernels/edge && almide build "src/$1.almd" --target wasm "${@:3}" -o "../../$out/$2.wasm"); } # SOURCE OUTPUT [flags]
# join NAME: the Almide kernel and its ABI shim (native/edge/NAME.wat) in one module with one memory
join() {
  kernel "$1" "$1-kernel"
  wasm-tools parse "native/edge/$2.wat" -o "$out/$2-shim.wasm"
  "$merge" "$out/$1-kernel.wasm" kernel "$out/$2-shim.wasm" "$2" "${features[@]}" -o "$out/$1.wasm"
}

older $out/envoy.wasm $src/envoy.almd native/edge/proxy.wat && join envoy proxy
true
for n in headings glossary; do
  older $out/$n.wasm $src/$n.almd $src/extism.almd native/edge/pdk.wat && join $n pdk
done
for n in units cachekey loglines redirect; do
  older $out/$n.wasm $src/$n.almd && kernel $n $n --host js
done
older $out/kvredirect.wasm $src/{kvredirect,fastly}.almd native/edge/fastly.wat && join kvredirect fastly
older $out/redirect_fastly.wasm $src/{redirect_fastly,redirect,fastly}.almd native/edge/fastly.wat && join redirect_fastly fastly

# ---- items 98-100: components of native/edge/wit ----
wit=native/edge/wit
# almide_component SOURCE WORLD EXPORT OUT [IMPORT_SHIM MODULE]: component.wat stands in for the WASI imports too
almide_component() {
  local core="$out/$1-core.wasm" abi="$out/$1-abi.wasm" more=()
  kernel "$1" "$1-kernel"
  sed "s|EXPORT\"|$3\"|" native/edge/component.wat | wasm-tools parse - -o "$abi"
  if [ $# -gt 4 ]; then wasm-tools parse "native/edge/$5.wat" -o "$out/$5.wasm"; more=("$out/$5.wasm" "$6"); fi
  # The ABI module goes in under both names the kernel imports from: its own, and WASI's.
  wasm-tools print "$out/$1-kernel.wasm" | sed 's/(import "wasi_snapshot_preview1"/(import "abi"/' | wasm-tools parse - -o "$core.in"
  "$merge" "$abi" abi "$core.in" kernel ${more[@]+"${more[@]}"} "${features[@]}" -o "$core"
  wasm-tools component embed $wit --world "$2" "$core" -o "$core.in"
  wasm-tools component new "$core.in" -o "$out/$4"
  rm "$core.in"
}
older $out/checker-almide.wasm $src/{checker,component,lint}.almd native/edge/component.wat $wit/doc.wit &&
  almide_component checker checker-plugin 'atlas:doc/checker@0.1.0#check' checker-almide.wasm
older $out/normalizer.wasm $src/{normalizer,component}.almd native/edge/component.wat $wit/doc.wit &&
  almide_component normalizer normalizer-plugin 'atlas:doc/normalizer@0.1.0#normalize' normalizer.wasm
older $out/checker-open.wasm $src/{normalizing_checker,component,lint}.almd native/edge/{component,normalizer-import}.wat $wit/doc.wit &&
  almide_component normalizing_checker normalizing-checker 'atlas:doc/checker@0.1.0#check' checker-open.wasm normalizer-import normalizer
older $out/checker-composed.wasm $out/checker-open.wasm $out/normalizer.wasm &&
  .tools/wac plug $out/checker-open.wasm --plug $out/normalizer.wasm -o $out/checker-composed.wasm

cargo="$(rustup which --toolchain stable cargo)"
export RUSTC="$(rustup which --toolchain stable rustc)"
rs=native/edge/checker-rs
if older $out/checker-rust.wasm $rs/src/lib.rs $rs/Cargo.toml $wit/doc.wit; then
  "$cargo" build -q --release --locked --target wasm32-unknown-unknown --manifest-path $rs/Cargo.toml --target-dir build/cargo
  wasm-tools component new build/cargo/wasm32-unknown-unknown/release/checker.wasm -o $out/checker-rust.wasm
fi

# Go: componentize-go wants Go 1.27.1 or later, kept with its caches in .tools/edge.
if older $out/checker-go.wasm native/edge/checker-go/checker.go native/edge/checker-go/go.mod $wit/doc.wit; then
  tools="$PWD/.tools/edge"
  rm -rf $out/go && mkdir -p $out/go && cp native/edge/checker-go/go.{mod,sum} $out/go/
  (cd $out/go
    export PATH="$tools/go-1.27.5/go/bin:$PATH" GOTOOLCHAIN=local GOMODCACHE="$tools/gomod" GOCACHE="$tools/gocache" GOFLAGS=-modcacherw
    cgo="$tools/componentize-go-darwin-arm64/componentize-go -q -d ../../../$wit -w checker-plugin"
    $cgo bindings --generate-stubs
    cp ../../../native/edge/checker-go/checker.go export_atlas_doc_checker/wit_bindings.go

    $cgo build -o ../checker-go.wasm)
fi

host=native/edge/component-host
if older $out/component-host $host/src/main.rs $host/Cargo.toml $wit/doc.wit; then
  "$cargo" build -q --release --locked --manifest-path $host/Cargo.toml --target-dir build/cargo
  cp build/cargo/release/component-host $out/component-host
fi
true
