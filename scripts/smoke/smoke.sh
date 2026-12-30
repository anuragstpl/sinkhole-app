#!/usr/bin/env bash
# Smoke test on an emulator: the title (a hole roaming town on its own), town 1 with the
# autopilot for a while, the end of the round, the upgrades, back to the title.
PKG=com.anuragstpl.sinkhole
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-title
connect
js "JSON.stringify({banner: getComputedStyle(document.documentElement).getPropertyValue('--banner'), top: getComputedStyle(document.documentElement).getPropertyValue('--top'), text: __g.text().slice(0,60), gl: !!document.createElement('canvas').getContext('webgl2')})"
js "__g.auto(1, 25)"
shot 02-round
js "(async()=>{await __round.end(); await new Promise(r=>setTimeout(r,4000)); return __g.text().slice(0,200)})()"
shot 03-result
js "(async()=>{__g.go.upgrades(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,200)})()"
shot 04-upgrades
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,3000)); return __g.core('state',{})})()"
shot 05-title
finish
