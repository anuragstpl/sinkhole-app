#!/usr/bin/env bash
# Store screenshots (1080x1920, no banner): title, a small hole in town, a big hole downtown, the result, upgrades, towns.
PKG=com.anuragstpl.sinkhole
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
source "$(dirname "$0")/${STORE_HEAD:-store-head.sh}"

# Replaces the app's save with a ready-made one (a few hours of play) and reopens the app.
seed() {
  if [ -n "${UDID:-}" ]; then
    # iPhone simulator: the app's files are a plain folder on the Mac
    local d p
    d=$(xcrun simctl get_app_container "$UDID" "$PKG" data 2>/dev/null)
    p=$(find "$d" -name progress.json 2>/dev/null | head -1)
    [ -z "$p" ] && { echo "no save file found"; return; }
    xcrun simctl terminate "$UDID" "$PKG" 2>/dev/null; sleep 1
    cp "$HERE/store-seed.json" "$p"
    head -c 120 "$p"; echo
    SIMCTL_CHILD_SKIP_ATT=1 xcrun simctl launch "$UDID" "$PKG" >/dev/null 2>&1
  else
    local p
    p=$(adb shell run-as "$PKG" find . -name progress.json 2>/dev/null | head -1 | tr -d '\r')
    [ -z "$p" ] && { echo "no save file found"; return; }
    adb shell am force-stop "$PKG"; sleep 1
    adb shell "run-as $PKG sh -c 'cat > $p'" < "$HERE/store-seed.json"
    adb shell run-as "$PKG" cat "$p" | head -c 120; echo
    adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
  fi
  sleep 12; calm
  connect
  noads
  nobanner
}

store_setup
js "(async()=>{await __g.auto(1, 3); await __round.end(); await new Promise(r=>setTimeout(r,3000)); return 'saved'})()"
seed
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,3500)); return 'ok'})()"
sshot 1-title 1
js "__g.auto(2, 16)"
sshot 2-street 0
js "__g.auto(5, 40)"
sshot 3-downtown 0
js "(async()=>{await __round.end(); await new Promise(r=>setTimeout(r,4000)); return __g.text().slice(0,120)})()"
sshot 4-result 0.5
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,3500)); [...document.querySelectorAll('button')].find(b=>b.textContent.includes('Towns')).click(); await new Promise(r=>setTimeout(r,1500)); return 'ok'})()"
sshot 5-towns 1
js "(async()=>{__g.go.upgrades(); await new Promise(r=>setTimeout(r,1500)); return 'ok'})()"
sshot 6-upgrades 1
finish
