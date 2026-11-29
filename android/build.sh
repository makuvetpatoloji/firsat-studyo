#!/usr/bin/env bash
# Fırsat Okuyucu APK'sını Gradle olmadan derler (Ubuntu: aapt, dx, zipalign, apksigner, android-sdk-platform-23).
# Kullanım: KS=/yol/okuyucu.jks KS_PASS=parola ./build.sh   → ../indir/firsat-okuyucu.apk
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk
JAR=$SDK/platforms/android-23/android.jar
DX=$(ls $SDK/build-tools/*/dx | head -1)
OUT=build
rm -rf $OUT && mkdir -p $OUT/gen $OUT/obj $OUT/assets
cp ../okuyucu.js $OUT/assets/okuyucu.js
aapt package -f -M AndroidManifest.xml -S res -A $OUT/assets -I "$JAR" -J $OUT/gen -F $OUT/base.apk
javac -source 8 -target 8 -nowarn -Xlint:-options -encoding UTF-8 -bootclasspath "$JAR" -d $OUT/obj $(find src $OUT/gen -name '*.java')
"$DX" --dex --min-sdk-version=24 --output=$OUT/classes.dex $OUT/obj
cp $OUT/base.apk $OUT/unsigned.apk
(cd $OUT && aapt add -f unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 $OUT/unsigned.apk $OUT/aligned.apk
apksigner sign --v4-signing-enabled false --ks "${KS:?KS ayarla}" --ks-pass "pass:${KS_PASS:?KS_PASS ayarla}" --out ../indir/firsat-okuyucu.apk $OUT/aligned.apk
apksigner verify --print-certs ../indir/firsat-okuyucu.apk | head -3
ls -la ../indir/firsat-okuyucu.apk
