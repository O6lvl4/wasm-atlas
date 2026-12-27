#!/usr/bin/env bash
# build/atlas.apk without Gradle: aapt2, javac, d8 and apksigner. Needs .tools/android (apps/android/tools.sh).
set -euo pipefail
cd "$(dirname "$0")/../.."
T=.tools/android; S="${ANDROID_SDK:-$HOME/Library/Android/sdk}"; B="$S/build-tools/$(/bin/ls "$S/build-tools" | sort -V | tail -1)"; P="$S/platforms/$(/bin/ls "$S/platforms" | sort -V | tail -1)/android.jar"
export JAVA_HOME="$PWD/$T/jdk/Contents/Home"; export PATH="$JAVA_HOME/bin:$PATH"
O=build/android; rm -rf $O; mkdir -p $O/classes $O/lib $O/dex $O/assets
unzip -p $T/aar/webkit.aar classes.jar > $O/lib/webkit.jar; unzip -p $T/aar/core.aar classes.jar > $O/lib/core.jar; cp $T/aar/annotation.jar $O/lib/
cp -R build/app/. $O/assets/
javac -nowarn --release 11 -d $O/classes -cp "$P:$O/lib/webkit.jar:$O/lib/core.jar:$O/lib/annotation.jar" $(find apps/android/java -name '*.java') 2>&1 | grep -v '^warning\|^Note\|warnings\?$' || true
# Of androidx.core only the one class the loader uses goes in: the rest would want the rest of androidx.
unzip -q $O/lib/core.jar 'androidx/core/util/Pair.class' 'androidx/core/util/ObjectsCompat*.class' -d $O/classes
(cd $O/classes && jar cf ../app.jar .)
"$B/d8" --release --min-api 26 --lib "$P" --output $O/dex $O/app.jar $O/lib/webkit.jar $O/lib/annotation.jar 2>&1 | grep -v -i '^warning\|^Missing\|^  ' || true
"$B/aapt2" link --manifest apps/android/AndroidManifest.xml -I "$P" --min-sdk-version 26 --target-sdk-version 35 --version-code 1 --version-name 1 -A $O/assets -0 wasm -0 mp4 -o $O/raw.apk
(cd $O/dex && jar uf ../raw.apk classes*.dex)
"$B/zipalign" -f 4 $O/raw.apk $O/aligned.apk
# A throwaway debug key: it says nothing about who built this.
[ -e $T/debug.p12 ] || keytool -genkeypair -keystore $T/debug.p12 -storetype PKCS12 -storepass android -alias debug -dname CN=debug -keyalg RSA -validity 3650 2>/dev/null
"$B/apksigner" sign --ks $T/debug.p12 --ks-pass pass:android --out build/atlas.apk $O/aligned.apk
rm -rf $O; /bin/ls -la build/atlas.apk
