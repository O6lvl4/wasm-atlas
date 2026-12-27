#!/usr/bin/env bash
# Items 76-80: the Zephyr firmware for the NUCLEO-H753ZI (firmware/), and Renode to run it.
# Items 81-85: the ROS 2 image with rosbag2 and wasmtime (ros/Dockerfile).
# To take the space back: rm -rf .tools/zephyr build/firmware; docker rmi atlas-ros:jazzy ros:jazzy-ros-core
# Running this script again makes them anew (about 700 MB of downloads).
# Everything goes into .tools/zephyr (0.6 GB, 2 GB while it is being made) or the image atlas-ros:jazzy.
set -euo pipefail
cd "$(dirname "$0")/../.."
Z=$PWD/.tools/zephyr
newer() { [ ! -e "$2" ] || [ "$1" -nt "$2" ]; }

if [ ! -e "$Z/ok" ]; then
  mkdir -p "$Z/dl" "$Z/modules"
  sdk=https://github.com/zephyrproject-rtos/sdk-ng/releases/download/v1.0.1
  (
    cd "$Z/dl"
    curl -fsSLO "$sdk/toolchain_gnu_macos-aarch64_arm-zephyr-eabi.tar.xz"
    curl -fsSLO "$sdk/zephyr-sdk-1.0.1_macos-aarch64_minimal.tar.xz"
    curl -fsSLo renode.dmg https://github.com/renode/renode/releases/download/v1.17.1/renode-1.17.1.osx-arm64-portable.dmg
    shasum -a 256 -c <<'SUMS'
4008edb5d4840cd994aedd7f1309bfb63e7243729d57839ebf1cc83c1f17c886  toolchain_gnu_macos-aarch64_arm-zephyr-eabi.tar.xz
867063901f39528a6175a80ebc20367bd6cb440593e7e2650eda30392f1f6b65  zephyr-sdk-1.0.1_macos-aarch64_minimal.tar.xz
SUMS
  )
  cd "$Z"
  tar xf dl/zephyr-sdk-1.0.1_macos-aarch64_minimal.tar.xz
  rm -rf zephyr-sdk-1.0.1/hosttools # QEMU and OpenOCD; not used
  mkdir -p zephyr-sdk-1.0.1/gnu renode mnt
  tar xf dl/toolchain_gnu_macos-aarch64_arm-zephyr-eabi.tar.xz -C zephyr-sdk-1.0.1/gnu
  hdiutil attach -quiet -nobrowse -readonly -mountpoint "$Z/mnt" dl/renode.dmg
  cp -R mnt/Renode.app renode/
  hdiutil detach -quiet "$Z/mnt" && rmdir mnt
  rm -rf dl
  # DIR URL REV [PATHS..]: one commit, only the paths named
  get() {
    local dir=$1 url=$2 rev=$3; shift 3
    [ -e "$dir/.git" ] && return
    git init -q "$dir"
    git -C "$dir" remote add origin "$url"
    [ $# -gt 0 ] && git -C "$dir" sparse-checkout set --no-cone "$@"
    git -C "$dir" fetch -q --depth 1 --filter=blob:none origin "$rev"
    git -C "$dir" checkout -q FETCH_HEAD
  }
  get zephyr https://github.com/zephyrproject-rtos/zephyr v4.4.3
  get wamr https://github.com/wasm-micro-runtime/wasm-micro-runtime WAMR-2.4.6
  # The revisions zephyr/west.yml names, without west: two modules are all this board needs.
  get modules/cmsis_6 https://github.com/zephyrproject-rtos/CMSIS_6 30a859f44ef8ab4dc8f84b03ed586fd16ccf9d74
  get modules/stm32 https://github.com/zephyrproject-rtos/hal_stm32 fc11896dd39cfca37bf9b4aeaaa2df8861b81875 \
    /CMakeLists.txt /zephyr/ /scripts/ /lib/CMakeLists.txt /dts/st/h7/ /stm32cube/CMakeLists.txt '/stm32cube/Kconfig*' /stm32cube/common_ll/ /stm32cube/stm32h7xx/
  python3 -m venv venv
  venv/bin/pip -q install ninja pyelftools pyyaml pykwalify packaging jsonschema west
  rm -rf zephyr/{.git,doc,tests,samples} wamr/{.git,tests,samples,test-tools} modules/*/.git
  # What this one board does not use: other CPUs' libraries, C++, LTO, gdb, other boards. 1.4 GB -> 0.6 GB.
  T=zephyr-sdk-1.0.1/gnu/arm-zephyr-eabi
  for lib in "$T/arm-zephyr-eabi/lib" "$T"/lib/gcc/arm-zephyr-eabi/*; do
    rm -rf "$lib/arm"
    find "$lib/thumb" -mindepth 1 -maxdepth 1 ! -name 'v7e-m+dp' -exec rm -rf {} +
  done
  rm -rf "$T"/arm-zephyr-eabi/include/c++ "$T"/libexec/gcc/*/*/{cc1plus,lto1} "$T"/bin/*{lto-dump,gdb,gdb-py}
  find zephyr/boards -mindepth 1 -maxdepth 1 -type d ! -name st ! -name common ! -name shields -exec rm -rf {} +
  find zephyr/boards/st -mindepth 1 -maxdepth 1 -type d ! -name nucleo_h753zi ! -name common -exec rm -rf {} +
  touch ok
  cd ../..
fi

almd() { almide build "$1" --target wasm --host js -o "$2" 2>&1 | { grep -v '^Built' || true; }; }
# Item 79's module that wants 8 pages at once: 70,000 bytes of text in the module itself,
# the one way an Almide program has to raise the number of pages it starts with.
if [ ! -e build/mcu_big.wasm ]; then
  printf 'let ROOM = "%s"\n\n@export(wasm, "size")\nfn size() -> Int = string.len(ROOM)\n' "$(printf 'x%.0s' $(seq 70000))" >build/mcu_big.almd
  almd build/mcu_big.almd build/mcu_big.wasm
fi
# build.sh looks at each kernel's own file; these two also contain robot.almd.
for n in brake_old brake_new; do newer kernels/robot.almd "build/$n.wasm" && almd "kernels/$n.almd" "build/$n.wasm"; done
export PATH="$Z/venv/bin:$PATH" ZEPHYR_BASE=$Z/zephyr ZEPHYR_SDK_INSTALL_DIR=$Z/zephyr-sdk-1.0.1 ZEPHYR_TOOLCHAIN_VARIANT=zephyr
[ -e build/firmware/build.ninja ] ||
  cmake -G Ninja -S firmware -B build/firmware --log-level=WARNING -DBOARD=nucleo_h753zi "-DZEPHYR_MODULES=$Z/modules/cmsis_6;$Z/modules/stm32" "-DUSER_CACHE_DIR=$PWD/build/firmware-cache" >build/firmware.log 2>&1 || { rm -f build/firmware/build.ninja; tail -30 build/firmware.log; exit 1; }
ninja -C build/firmware >build/firmware/ninja.log || { cat build/firmware/ninja.log; exit 1; }

if docker info >/dev/null 2>&1; then docker build -q -t atlas-ros:jazzy ros >/dev/null
else echo 'devices.sh: Docker is not running, the ROS 2 image is not built'; fi
