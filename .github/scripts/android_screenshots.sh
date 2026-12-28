#!/usr/bin/env bash
# Installs the test APK on an Android emulator, opens it and takes screenshots.
# Fails if the app doesn't start, crashes, or the back button doesn't work.
# Usage: android_screenshots.sh <apk> <output folder>
set -euo pipefail
APK=$1
OUT=$2
APP=com.fiveasidelink.app.test
IMAGE="system-images;android-36;google_apis;x86_64"
SDK=${ANDROID_HOME:?}
PATH="$SDK/cmdline-tools/latest/bin:$SDK/platform-tools:$SDK/emulator:$PATH"
# Both tools must agree on where the emulator's files are; on GitHub's machines they don't.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$OUT" "$ANDROID_AVD_HOME"

yes 2>/dev/null | sdkmanager --licenses >/dev/null || true
sdkmanager "platform-tools" "emulator" "$IMAGE" >/dev/null
echo no | avdmanager create avd --force --name fsl --device pixel_7 --package "$IMAGE"
emulator -avd fsl -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect \
  >"$OUT/emulator.log" 2>&1 &
EMULATOR=$!
finish() {
  status=$?
  if [ $status != 0 ]; then
    echo "--- emulator log" && tail -40 "$OUT/emulator.log"
    timeout 20 adb logcat -d >"$OUT/logcat.txt" 2>/dev/null || true
    echo "--- app log" && grep -iE "capacitor|chromium|AndroidRuntime|InputMethod.*(show|hide)" "$OUT/logcat.txt" | tail -60 || true
  fi
  kill $EMULATOR 2>/dev/null || true
}
trap finish EXIT

booted() { [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; }
for _ in $(seq 100); do
  if booted; then break; fi
  if ! kill -0 $EMULATOR 2>/dev/null; then
    echo "The emulator stopped." >&2
    exit 1
  fi
  sleep 3
done
booted
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb install -r "$APK"

# What is on the screen, as text. The countdown changes every second, so reading it can take a few tries.
screen() {
  adb shell rm -f /sdcard/ui.xml
  for _ in $(seq 8); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    if adb shell cat /sdcard/ui.xml 2>/dev/null | grep "<hierarchy"; then return 0; fi
    sleep 1
  done
  return 1
}
wait_for() {
  echo "$(date +%T) waiting for: $1"
  for _ in $(seq 15); do
    if grep -q -- "$1" <<<"$(screen || true)"; then return 0; fi
    sleep 2
  done
  echo "Never saw \"$1\" on the screen." >&2
  echo "On the screen instead:" >&2
  screen | grep -oE '(text|content-desc)="[^"]+"' >&2 || true
  adb exec-out screencap -p >"$OUT/failed.png"
  return 1
}
# Taps the first thing whose text or label starts with $1.
tap() {
  wait_for "=\"$1"
  local xy
  xy=$(screen | python3 -c '
import re, sys
import xml.etree.ElementTree as ET
xml = sys.stdin.read()
for n in ET.fromstring(xml[xml.index("<"):]).iter("node"):
    if n.get("text", "").startswith(sys.argv[1]) or n.get("content-desc", "").startswith(sys.argv[1]):
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", n.get("bounds")))
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break
' "$1")
  echo "$(date +%T) tap: $1"
  # shellcheck disable=SC2086
  adb shell input tap $xy
  sleep 2
}
shot() { adb exec-out screencap -p >"$OUT/$1.png"; }
back() {
  echo "$(date +%T) back"
  adb shell input keyevent KEYCODE_BACK
  sleep 2
}

adb shell am start -W -n "$APP/com.fiveasidelink.app.MainActivity"
wait_for "Play"
shot 1-front-page
tap "Play"
wait_for "Check my link"
shot 2-pitch
tap "Player 1"
adb shell input text "messi"
sleep 2
shot 3-search
# Back: the keyboard (if the emulator shows one), then search, then the pitch.
back
SEEN=$(screen)
if grep -q "Close search" <<<"$SEEN"; then back; fi
SEEN=$(screen)
if grep -q "Close search" <<<"$SEEN"; then
  echo "Back didn't close the search." >&2
  exit 1
fi
wait_for "Check my link"
probe() { # PROBE
  PID=$(adb shell pidof "$APP" | tr -d "\r")
  adb forward tcp:9333 localabstract:webview_devtools_remote_"$PID" >/dev/null
  node .github/scripts/probe.mjs "$1" || true
}
probe "location.href + ' ' + history.length + ' ' + JSON.stringify(history.state) + ' ' + navigator.userAgent"
back
probe "history.length + ' ' + JSON.stringify(history.state) + ' ' + !!document.querySelector('.game-top') + ' ' + !!document.querySelector('.search-page')"
if grep -q "Check my link" <<<"$(screen)"; then
  echo "PROBE: still on the pitch after back"
  probe "String(window.fslBack && window.fslBack())"
  sleep 2
  probe "JSON.stringify(history.state) + ' ' + !!document.querySelector('.game-top')"
  probe "history.go(-1), 'go'"
  sleep 2
  probe "JSON.stringify(history.state) + ' ' + !!document.querySelector('.game-top')"
  back
fi
wait_for "Stats"
tap "Stats"
wait_for "Google backup"
shot 4-stats
back
tap "About"
shot 5-about
back
tap "Privacy"
wait_for "Back to the game"
back
wait_for "Stats"
adb shell pidof "$APP"
back
adb shell dumpsys activity activities >"$OUT/activities.txt"
if grep "ResumedActivity" "$OUT/activities.txt" | grep "$APP"; then
  echo "Back on the front page should leave the app." >&2
  exit 1
fi
adb logcat -d >"$OUT/logcat.txt"
if grep -A2 "FATAL EXCEPTION" "$OUT/logcat.txt" | grep "$APP"; then
  echo "The app crashed." >&2
  exit 1
fi
