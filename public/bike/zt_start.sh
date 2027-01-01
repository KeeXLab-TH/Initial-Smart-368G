#!/bin/sh
# /etc/zt/zt_start.sh - ZT safety net (Zontes 368G, Launcher e0a133c4) - v2 (3.28: Wi-Fi at key-on, page, one-time factory look, clearer log); v3.44: counter reset at first frame
# Called from /etc/qtenv.sh as:
#   sh /etc/zt/zt_start.sh || FRAMEBUFFER=/dev/fb0  Launcher &
# Whole line runs in background -> never blocks boot / Wi-Fi.
# If this file is missing or broken, sh exits non-zero -> factory Launcher starts.
# This script itself ALWAYS ends with exit 0 after a Launcher has been started.

Z=/etc/zt
L=/usr/bin/Launcher
SO=$Z/zt_theme.so
MAXTRY=3          # add-on gets 3 boots to prove itself, then auto-disabled (v3.42, 17 Dec 2026: was 2 - a V.1 bike switched off twice before 15 s and lost the add-on though it never crashed)
OKWAIT=15         # seconds Launcher must stay alive + heartbeat file present (v3.41: was 45 - a key-off before that counted as a failed boot, 2 of them switched the add-on off)
OKFILE=/tmp/zt_ok # written by the add-on when it is working

log() {
  echo "$(cut -d' ' -f1 /proc/uptime)s $*" >> $Z/zt.log
  if [ "$(wc -l < $Z/zt.log)" -gt 80 ]; then
    tail -n 40 $Z/zt.log > $Z/zt.log.t && mv $Z/zt.log.t $Z/zt.log
  fi
}

factory() {
  if pidof Launcher > /dev/null; then log "factory: Launcher already running"; exit 0; fi
  log "factory: start Launcher ($1)"
  FRAMEBUFFER=/dev/fb0 $L
  exit 0
}

# v3.28: the bike's own Wi-Fi at key-on (wifi.sh), then the ZT page (web_start.sh). Background only - can never block or fail the boot.
# Turn off with: touch /etc/zt/nowifi   /   touch /etc/zt/noweb
( sleep 12; [ -f $Z/wifi.sh ] && sh $Z/wifi.sh; sleep 6; [ -f $Z/web_start.sh ] && sh $Z/web_start.sh ) > /dev/null 2>&1 &

# v3.28: "factory look" chosen on the ZT page lasts this key-on only (the add-on reads the flag in its first 2-3 s)
if [ -f $Z/factory.once ]; then rm -f $Z/factory.once; ( sleep 20; rm -f $Z/factory; sync ) > /dev/null 2>&1 & log "factory look: this key-on only"
elif [ -f $Z/factory ]; then log "factory look flag present (set from iSH: sh ~/59_zt.sh theme <name> to clear)"; fi

[ -f $Z/enable ] || factory "add-on off"
[ -f $SO ] || factory "no zt_theme.so"

n=$(cat $Z/bootfail 2>/dev/null)
case "$n" in ''|*[!0-9]*) n=0 ;; esac
if [ "$n" -ge "$MAXTRY" ]; then
  rm -f $Z/enable
  echo 0 > $Z/bootfail
  sync
  log "AUTO-DISABLED after $n failed boots"
  factory "auto-disabled"
fi
echo $((n + 1)) > $Z/bootfail
sync

rm -f $OKFILE
log "add-on: start Launcher with zt_theme.so (try $((n + 1))/$MAXTRY)"
FRAMEBUFFER=/dev/fb0 LD_PRELOAD=$SO $L &
P=$!

# v3.44 (18 Dec 2026, bright): look every 1 s - the counter is reset as soon as the theme has drawn its first frame
# (a few s after key-on), not only after OKWAIT s: a key-off / power dip in those 15 s no longer counts as a failed boot.
# Launcher gone -> stop looking, the "wait" below logs it and starts the factory screen (counter stays).
( i=0; HB=
  while [ $i -lt $OKWAIT ]; do
    sleep 1; i=$((i + 1))
    kill -0 $P 2> /dev/null || exit 0
    HB=$(cat $OKFILE 2>/dev/null); HB=${HB##* }
    case "$HB" in alive|first-draw|factory) break ;; esac
  done
  if kill -0 $P 2> /dev/null && [ -f $OKFILE ]; then
    echo 0 > $Z/bootfail; sync
    case "$HB" in
      alive|first-draw) log "add-on: healthy after ${i}s -> counter reset (theme on screen)" ;;
      factory) log "add-on: healthy after ${i}s -> counter reset (FACTORY LOOK flag)" ;;
      *) log "add-on: healthy after ${i}s -> counter reset (theme NOT drawn: bike's own theme 2 or a menu is showing)" ;;
    esac
  else
    log "add-on: NOT healthy after ${i}s (counter stays $((n + 1)))"
  fi ) &

T0=$(cut -d. -f1 /proc/uptime)
wait $P
RC=$?
T1=$(cut -d. -f1 /proc/uptime)
log "add-on: Launcher exited rc=$RC after $((T1 - T0))s -> fallback"
factory "fallback after add-on exit"
