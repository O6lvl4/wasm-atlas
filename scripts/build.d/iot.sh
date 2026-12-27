#!/usr/bin/env bash
# Items 66, 68, 70 and 101-110: Linux builds of the runtimes and AWS's own
# Greengrass nucleus lite, into .tools/, each held to a pinned digest.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p .tools/dl
get() { # URL SHA256 FILE
  if ! echo "$2  .tools/dl/$3" | shasum -a 256 -c --status 2>/dev/null; then
    curl -fsSL "$1" -o ".tools/dl/$3"
    echo "$2  .tools/dl/$3" | shasum -a 256 -c --quiet
  fi
}
if [ ! -x .tools/nautra-linux-aarch64/nautra ]; then
  get https://github.com/nautrahq/nautra/releases/download/v0.9.1/nautra-linux-aarch64.tar.gz ccb16789fc5a419f77999d764d28f13e238dc8fa1ff16439979dfe55bcb6503d nautra-linux-aarch64.tar.gz
  tar -xzf .tools/dl/nautra-linux-aarch64.tar.gz -C .tools
fi
if [ ! -x .tools/wasmtime-v52.0.1-aarch64-linux/wasmtime ]; then
  get https://github.com/bytecodealliance/wasmtime/releases/download/v52.0.1/wasmtime-v52.0.1-aarch64-linux.tar.xz 58149ae79333e859908004dfeeac34648bf47b69a82e255a7971693365f829ca wasmtime-v52.0.1-aarch64-linux.tar.xz
  tar -xJf .tools/dl/wasmtime-v52.0.1-aarch64-linux.tar.xz -C .tools
fi
if [ ! -e .tools/greengrass-lite/aws-greengrass-lite.deb ]; then
  get https://github.com/aws-greengrass/aws-greengrass-lite/releases/download/v2.7.0/aws-greengrass-lite-deb-arm64.zip bcf9906a697bf102e22aad6fa7ea21f4e2dc8918c70012a1bbc9e1e98c5d6e35 aws-greengrass-lite-deb-arm64.zip
  mkdir -p .tools/greengrass-lite
  unzip -p .tools/dl/aws-greengrass-lite-deb-arm64.zip aws-greengrass-lite-2.7.0-Linux.deb > .tools/greengrass-lite/aws-greengrass-lite.deb
fi
# A Kinesis Data Streams stand-in that answers the real wire protocol (item 104).
if [ ! -e .tools/kinesis-mock/main.cjs ]; then
  at=https://github.com/etspaceman/kinesis-mock/releases/download/v0.6.2
  get $at/main.js 9d42da04fa5f62400b747308073598f99c6ca7506f45ec92ea80eb085a348d55 kinesis-mock-0.6.2.js
  get $at/server.json 98d0c8ebcbdb949a0c7785ced21f015416671ec298a05359fa5d5fb162ca3a76 kinesis-mock-0.6.2-server.json
  mkdir -p .tools/kinesis-mock
  cp .tools/dl/kinesis-mock-0.6.2.js .tools/kinesis-mock/main.cjs
  cp .tools/dl/kinesis-mock-0.6.2-server.json .tools/kinesis-mock/server.json
fi
# Almide packages: the gateway as a Wasm component, the launcher for this machine.
newer() { [ ! -e "$2" ] || [ -n "$(find "$1" -newer "$2" -type f | head -1)" ]; }
if newer host/gateway build/gateway.wasm; then almide build host/gateway/src/main.almd --target wasm -o build/gateway.wasm; fi
if newer host/launch build/launch; then almide build host/launch/src/main.almd -o build/launch; fi
