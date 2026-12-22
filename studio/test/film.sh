#!/bin/bash
# Runs inside the emulator step: installs the app and its test, films, brings the frames back
adb logcat -c
adb install -r -t android/app/build/outputs/apk/debug/app-debug.apk
adb install -r -t android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell am instrument -w in.rupantar.app.test/androidx.test.runner.AndroidJUnitRunner | tee instrument.txt
adb logcat -d > logcat.txt
mkdir -p film && adb pull /sdcard/Android/data/in.rupantar.app/files/film . || true
exit 0
