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

# What the app shows, as text. Android's own screen reader view (uiautomator)
# misses pop-ups that have just opened, so ask the page itself.
page() {
  local pid
  pid=$(adb shell pidof "$APP" | tr -d "\r")
  adb forward tcp:9333 localabstract:webview_devtools_remote_"$pid" >/dev/null
  node "$(dirname "$0")/android_page.mjs" 2>/dev/null
}
wait_for() {
  echo "$(date +%T) waiting for: $1"
  local text
  for _ in $(seq 20); do
    text=$(page || true)
    if grep -q -- "$1" <<<"$text"; then return 0; fi
    sleep 1
  done
  echo "Never saw \"$1\" on the screen. It showed:" >&2
  echo "$text" >&2
  adb exec-out screencap -p >"$OUT/failed.png"
  return 1
}
# Taps the first thing whose text or label starts with $1.
tap() {
  local xy=""
  # The countdown changes every second, so finding it can take a few tries.
  for _ in $(seq 10); do
    adb shell rm -f /sdcard/ui.xml
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    xy=$(adb shell cat /sdcard/ui.xml 2>/dev/null | python3 -c '
import re, sys
import xml.etree.ElementTree as ET
xml = sys.stdin.read()
nodes = ET.fromstring(xml[xml.index("<"):]).iter("node") if "<hierarchy" in xml else []
for n in nodes:
    if n.get("text", "").startswith(sys.argv[1]) or n.get("content-desc", "").startswith(sys.argv[1]):
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", n.get("bounds")))
        print((x1 + x2) // 2, (y1 + y2) // 2)
        break
' "$1") || true
    if [ -n "$xy" ]; then break; fi
    sleep 1
  done
  echo "$(date +%T) tap: $1 at ${xy:-nowhere}"
  if [ -z "$xy" ]; then return 1; fi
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
sleep 2 # the words are there a moment before they are drawn
shot 1-front-page
tap "Play"
wait_for "Check my link"
shot 2-pitch
tap "Player 1"
wait_for "Close search"
adb shell input text "messi"
wait_for "Lionel Messi"
shot 3-search
# Back three times: the keyboard, then search, then the pitch.
adb shell dumpsys input_method | grep "mInputShown=true"
back
wait_for "Close search"
back
wait_for "Check my link"
back
wait_for "About"
tap "Stats"
wait_for "Google backup"
shot 4-stats
back
tap "About"
wait_for "Spotted a wrong link"
shot 5-about
back
tap "Privacy"
wait_for "Back to the game"
back
wait_for "Stats"
# The same way back, by the page's own link.
tap "Privacy"
tap "Back to the game"
wait_for "Stats"
shot 6-front-page-again
adb shell pidof "$APP"
back
adb shell dumpsys activity activities >"$OUT/activities.txt"
if grep "ResumedActivity" "$OUT/activities.txt" | grep "$APP"; then
  echo "Back on the front page should leave the app." >&2
  exit 1
fi

# The day of a big game: the pop-up shows once, and Back closes it.
open_again() {
  adb shell am force-stop "$APP"
  adb shell am start -W -n "$APP/com.fiveasidelink.app.MainActivity"
  wait_for "Chelsea vs Man United"
  sleep 2
}
no_popup() {
  if page | grep "a big game day!"; then
    echo "The big game pop-up should be gone." >&2
    exit 1
  fi
}
adb root
adb wait-for-device
adb shell settings put global auto_time 0
adb shell date 011012002027.00
open_again
wait_for "a big game day!"
shot 7-big-game-pop-up
back
wait_for "Chelsea vs Man United"
no_popup
shot 8-big-game-front-page
open_again
no_popup
tap "Play"
wait_for "Check my link"
shot 9-big-game-pitch

adb logcat -d >"$OUT/logcat.txt"
if grep -A2 "FATAL EXCEPTION" "$OUT/logcat.txt" | grep "$APP"; then
  echo "The app crashed." >&2
  exit 1
fi
