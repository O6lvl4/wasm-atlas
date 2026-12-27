# A kind node that can also run Wasm: the containerd shims of runwasi (Wasmtime, WasmEdge) and of Spin,
# with a runtime handler for each. The checks also start it as a bare containerd, without Kubernetes.
FROM kindest/node:v1.36.4@sha256:099e049362a1526b2db71494e1947aae99bd16290d7c895f2b7ea312e3cbfaed
ARG TARGETARCH
ADD --checksum=sha256:0ae922715dd484a923825fd4fa25052fe00f8769d29c236704f1f5638f735ae0 https://github.com/containerd/runwasi/releases/download/containerd-shim-wasmtime%2Fv0.6.1/containerd-shim-wasmtime-aarch64-linux-musl.tar.gz /shims/
ADD --checksum=sha256:4a0fbd8323d401ec9ff30e3d666c6b83d278070a9c26490f616b23a97f1bc546 https://github.com/containerd/runwasi/releases/download/containerd-shim-wasmedge%2Fv0.6.1/containerd-shim-wasmedge-aarch64-linux-musl.tar.gz /shims/
ADD --checksum=sha256:c2331d8384ce008de713c6570449b12315565361a8cd0ec2df0efccf4be2c785 https://github.com/spinframework/containerd-shim-spin/releases/download/v0.29.0/containerd-shim-spin-v2-linux-aarch64.tar.gz /shims/
RUN test "$TARGETARCH" = arm64 && cd /shims && for f in *.tar.gz; do tar xzf "$f" -C /usr/local/bin; done && rm -rf /shims && ls /usr/local/bin/containerd-shim-*
COPY runtimes.toml /tmp/runtimes.toml
RUN cat /tmp/runtimes.toml >> /etc/containerd/config.toml && rm /tmp/runtimes.toml
COPY hosts.toml /etc/containerd/certs.d/localhost:5057/hosts.toml
COPY bare-containerd.sh /usr/local/bin/bare-containerd
