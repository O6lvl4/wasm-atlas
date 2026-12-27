#!/usr/bin/env bash
# Items 51-65, 67, 69: tools into .tools/k8s-bin and modules into build/. Runs after the kernels are built.
# The images and the cluster are made by the checks that need them (infra/images.mjs, infra/cluster.mjs).
set -euo pipefail
cd "$(dirname "$0")/../.."
export PATH="$HOME/.cargo/bin:$PATH"
newer() { [ ! -e "$2" ] || [ "$1" -nt "$2" ]; }

bin=.tools/k8s-bin
mkdir -p "$bin" build
fetch() { # name url sha256 [member of the tar.gz]
  [ -x "$bin/$1" ] && return
  local d; d=$(mktemp -d)
  curl -fsSL -o "$d/file" "$2"
  echo "$3  $d/file" | shasum -a 256 -c - >/dev/null
  if [ -n "${4:-}" ]; then tar xzf "$d/file" -C "$d" "$4"; mv "$d/$4" "$bin/$1"; else mv "$d/file" "$bin/$1"; fi
  chmod +x "$bin/$1"; rm -rf "$d"
}
fetch kind https://github.com/kubernetes-sigs/kind/releases/download/v0.33.0/kind-darwin-arm64 0c8c7dbe5e23594a198b786c4bc13dacc101fa6196b0cb0b23a1ca44e61f4b4f
fetch helm https://get.helm.sh/helm-v3.22.2-darwin-arm64.tar.gz b27f240a5dd58a5a13173b90427fcd6a231f99dc8f3a5ae0246bac3766d0f189 darwin-arm64/helm
fetch spin https://github.com/spinframework/spin/releases/download/v4.4.0/spin-v4.4.0-macos-aarch64.tar.gz 7685d59bbc7adc327ba120e038b8d6e5d3d68a45d1fec8304c74ff4169f53a55 spin
fetch wash https://github.com/wasmCloud/wasmCloud/releases/download/v2.14.0/wash-aarch64-apple-darwin 39550f85b24093a1d921e9acd2a636211be63804589b8ce8211ec6fcd443971d

# The second release of the two workloads that are updated in place.
for k in worker greeter; do
  newer "kernels/$k.almd" "build/$k-v2.wasm" || continue
  sed 's/^let release = "v1"$/let release = "v2"/' "kernels/$k.almd" > "build/$k-v2.almd"
  almide build "build/$k-v2.almd" --target wasm -o "build/$k-v2.wasm"
done
# The WasmEdge shim runs with tail calls off, and Almide emits them. `call` and `return` do the same with more stack.
if newer build/tally.wasm build/tally-plain.wasm; then
  wasm-tools print build/tally.wasm | sed -E 's/^( *)return_call (.*)$/\1call \2\
\1return/' > build/tally-plain.wat
  wasm-tools parse build/tally-plain.wat -o build/tally-plain.wasm
fi

# An Almide kernel and the shim that speaks its host's ABI (native/containers), in one module with one memory.
merge=tools/edge/node_modules/.bin/wasm-merge
[ -x "$merge" ] || (cd tools/edge && npm ci --no-audit --no-fund --silent)
features=(--enable-bulk-memory --enable-tail-call --enable-mutable-globals --enable-multivalue --enable-nontrapping-float-to-int --enable-sign-ext --enable-reference-types)
join() { # KERNEL SHIM NAME WIT WORLD OUT
  (cd "kernels/containers/$1" && almide build "src/$1.almd" --target wasm -o "../../../build/$1-kernel.wasm")
  wasm-tools parse "native/containers/$2.wat" -o "build/$2-shim.wasm"
  "$merge" "build/$2-shim.wasm" "$3" "build/$1-kernel.wasm" kernel --skip-export-conflicts "${features[@]}" -o "build/$1-core.wasm"
  wasm-tools component embed "native/containers/$4" --world "$5" "build/$1-core.wasm" -o "$6"
}
src=kernels/containers
if newer $src/counter/src/counter.almd build/counter-http.wasm || newer native/containers/counter.wat build/counter-http.wasm; then
  join counter counter wasi_snapshot_preview1 wit-http counter build/counter-embedded.wasm
  wasm-tools component new build/counter-embedded.wasm -o build/counter-http.wasm
fi
# Spin turns this module into a component itself, with its own preview 1 adapter for the kernel's stdout.
if newer $src/convert/src/convert.almd build/redis-trigger.wasm || newer native/containers/redis.wat build/redis-trigger.wasm; then
  join convert redis redis wit-redis redis-trigger build/redis-trigger.wasm
fi

if newer native/wasi-host/src/main.rs build/wasi-host; then
  RUSTC="$(rustup which --toolchain stable rustc)" "$(rustup which --toolchain stable cargo)" build -q --release --locked --manifest-path native/wasi-host/Cargo.toml --target-dir build/cargo-host
  mv build/cargo-host/release/wasi-host build/wasi-host # not cp: macOS kills a signed program whose file was written over
  rm -rf build/cargo-host # 700 MB of Wasmtime
fi
