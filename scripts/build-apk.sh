#!/usr/bin/env bash
# Builds a release APK (arm64) of the app. Needs: Android SDK at $ANDROID_HOME, JDK 17 and 21.
set -euo pipefail
cd "$(dirname "$0")/../app"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android}"
CI=1 npx expo prebuild -p android --no-install
echo "sdk.dir=$ANDROID_HOME" > android/local.properties
cd android
./gradlew assembleRelease \
  -PreactNativeArchitectures=arm64-v8a \
  --no-daemon --max-workers=4 \
  -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease \
  -Dorg.gradle.java.installations.paths=/usr/lib/jvm/java-17-openjdk-amd64 \
  -Dorg.gradle.internal.repository.max.tentatives=12 \
  -Dorg.gradle.internal.repository.initial.backoff=3000
ls -la app/build/outputs/apk/release/app-release.apk
