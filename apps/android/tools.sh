#!/usr/bin/env bash
# .tools/android: a JDK, androidx.webkit, and an Android TV 16 system image with a virtual device of its own.
# About 2.5 GB when done. Uses the emulator and build tools of the SDK that is installed, and changes nothing there.
set -euo pipefail
cd "$(dirname "$0")/../.."; S="${ANDROID_SDK:-$HOME/Library/Android/sdk}"; T="$PWD/.tools/android"; mkdir -p "$T/aar" "$T/avd/atlas-tv.avd"
G=https://dl.google.com/android/maven2/androidx
get() { [ -e "$2" ] || { curl -sfL -o "$2.part" "$1" && mv "$2.part" "$2"; }; }
get $G/webkit/webkit/1.12.1/webkit-1.12.1.aar "$T/aar/webkit.aar"
get $G/annotation/annotation-jvm/1.8.1/annotation-jvm-1.8.1.jar "$T/aar/annotation.jar"
get $G/core/core/1.13.1/core-1.13.1.aar "$T/aar/core.aar"
if [ ! -d "$T/jdk" ]; then mkdir "$T/jdk"; curl -sfL "https://api.adoptium.net/v3/binary/latest/17/ga/mac/aarch64/jdk/hotspot/normal/eclipse" | tar xz -C "$T/jdk" --strip-components 1; fi
I="$T/sdk/system-images/android-36/android-tv"
if [ ! -d "$I/arm64-v8a" ]; then
  mkdir -p "$I"; get https://dl.google.com/android/repository/sys-img/android-tv/arm64-v8a-36_r04.zip "$T/tv.zip"
  python3 -I apps/android/unpack.py "$T/tv.zip" "$I"; rm "$T/tv.zip"
fi
for d in platform-tools emulator platforms licenses build-tools; do ln -sfn "$S/$d" "$T/sdk/$d"; done
printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-36\n' "$T/avd/atlas-tv.avd" > "$T/avd/atlas-tv.ini"
cat > "$T/avd/atlas-tv.avd/config.ini" <<C
AvdId=atlas-tv
avd.ini.displayname=atlas-tv
avd.ini.encoding=UTF-8
abi.type=arm64-v8a
hw.cpu.arch=arm64
hw.cpu.ncore=4
hw.ramSize=2048
hw.lcd.width=1920
hw.lcd.height=1080
hw.lcd.density=320
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.keyboard=yes
hw.dPad=yes
hw.initialOrientation=landscape
disk.dataPartition.size=1G
sdcard.size=0
image.sysdir.1=system-images/android-36/android-tv/arm64-v8a/
tag.id=android-tv
C
