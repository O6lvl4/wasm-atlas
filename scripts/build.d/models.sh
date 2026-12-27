#!/usr/bin/env bash
# The two ONNX models items 16-20 run (MNIST-12 and MobileNetV4 small, both Apache-2.0), pinned by hash.
set -euo pipefail
mkdir -p .tools/models
get() { [ -e "$1" ] || curl -fsSL "$2" -o "$1"; echo "$3  $1" | shasum -a 256 -c --quiet; }
get .tools/models/mnist.onnx https://huggingface.co/onnxmodelzoo/mnist-12/resolve/main/mnist-12.onnx 5c688690f8bacf667d4c2074af5ad0646ca328d7ab03eccf944a65b320171bdd
get .tools/models/mobilenet.onnx https://huggingface.co/onnx-community/mobilenetv4_conv_small.e2400_r224_in1k/resolve/main/onnx/model.onnx ca5b8dbf490f54e83c5d72f787821565447ea94347935f6b834cf0a4af0e8d37
