#!/usr/bin/env bash
# Builds a release APK of the app: arm64 for phones (Seeker included) and x86_64 for PC emulators. Needs: Android SDK at $ANDROID_HOME, JDK 17 and 21.
# Release signing (optional): set PT_KEYSTORE (path to the .jks) and PT_KEYSTORE_PASS_FILE (file holding its password).
# Without them the APK keeps Expo's debug signature, fine for testing but not for a store.
set -euo pipefail
cd "$(dirname "$0")/../app"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android}"
CI=1 npx expo prebuild -p android --no-install
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
cd android
./gradlew assembleRelease \
  -PreactNativeArchitectures=arm64-v8a,x86_64 \
  --no-daemon --max-workers=4 \
  -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease \
  -Dorg.gradle.java.installations.paths=/usr/lib/jvm/java-17-openjdk-amd64 \
  -Dorg.gradle.internal.repository.max.tentatives=12 \
  -Dorg.gradle.internal.repository.initial.backoff=3000
APK=app/build/outputs/apk/release/app-release.apk
if [ -n "${PT_KEYSTORE:-}" ]; then
  BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
  "$BT/apksigner" sign --ks "$PT_KEYSTORE" --ks-key-alias "${PT_KEY_ALIAS:-papertrail}" \
    --ks-pass "file:$PT_KEYSTORE_PASS_FILE" --out "$APK.signed" "$APK"
  mv "$APK.signed" "$APK"
  "$BT/apksigner" verify --print-certs "$APK" | grep -m1 "SHA-256"
fi
ls -la "$APK"
