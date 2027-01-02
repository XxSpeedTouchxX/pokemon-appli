#!/usr/bin/env bash
# Lancé par .github/workflows/android-check.yml, dans mobile/android, émulateur allumé.
set -euo pipefail
./gradlew --no-daemon :app:assembleDebug :app:assembleDebugAndroidTest
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb install -r app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
mkdir -p apercu
adb shell am instrument -w -e class fr.dropicards.app.ApercuTest fr.dropicards.app.test/androidx.test.runner.AndroidJUnitRunner | tee apercu/tests.txt
for n in hausse baisse masque bas mini vide; do adb exec-out run-as fr.dropicards.app cat "files/widget-$n.png" > "apercu/$n.png" || true; done
adb logcat -d -s AndroidRuntime:E FirebaseApp:W > apercu/journal.txt || true
grep -q '^OK (' apercu/tests.txt
