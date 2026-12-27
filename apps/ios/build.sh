#!/usr/bin/env bash
# build/ios/Atlas.app for the simulator. For a real iPhone: open apps/ios/Atlas.xcodeproj in Xcode, choose a team, run.
set -euo pipefail
cd "$(dirname "$0")/../.."
log=build/ios.log; mkdir -p build/ios
xcodebuild -project apps/ios/Atlas.xcodeproj -scheme Atlas -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' ARCHS=arm64 \
  -derivedDataPath build/ios/derived -clonedSourcePackagesDirPath build/ios/packages CODE_SIGNING_ALLOWED=NO build > $log 2>&1 || { grep -E 'error|warning: unre' $log | head -20; tail -5 $log; exit 1; }
rm -rf build/ios/Atlas.app; cp -R build/ios/derived/Build/Products/Debug-iphonesimulator/Atlas.app build/ios/; rm -rf build/ios/derived
