#!/bin/sh
# /etc/zt/wifi.sh - turn on the bike's own Wi-Fi at key-on (v3.28), with the factory's own name and password.
# The factory only starts Wi-Fi when its theme menu is opened. The first time that happens, this script copies the
# factory's Wi-Fi settings (/tmp/hostapd.conf, /tmp/udhcpd_ap.conf, wlan0 address) to /etc/zt/wifi/ and from then on
# starts the same Wi-Fi by itself at every key-on. Nothing is started if those settings were never seen.
# Off: touch /etc/zt/nowifi      Forget the settings: rm -rf /etc/zt/wifi
# 14 Dec 2026: keeps retrying and brings our Wi-Fi back if it goes away, for the whole key-on (see the end).
# 20 Dec 2026: the first start (~18 s) failed on many bikes ("Interface wlan0 wasn't started", wlan0 not ready yet) and the
# next try came ~15 s later. Now: wait for wlan0, then retry every 3 s (wlan0 down/up first) for about the first minute.
Z=/etc/zt; W=$Z/wifi
log() { echo "$(cut -d' ' -f1 /proc/uptime)s wifi: $*" >> $Z/zt.log; }
running() { ps | grep -v grep | grep -q 'hostapd '; }
factory_ap() { ps | grep -v grep | grep -q 'hostapd /tmp/hostapd.conf'; }

learn() {      # copy the factory's settings while its Wi-Fi is on (only when something changed)
  factory_ap || return 1
  [ -f /tmp/hostapd.conf ] || return 1
  IP=$(ifconfig wlan0 2>/dev/null | grep 'inet addr' | sed 's/.*inet addr:\([0-9.]*\).*/\1/')
  [ -n "$IP" ] || return 1
  if [ -f $W/hostapd.conf ] && cmp -s /tmp/hostapd.conf $W/hostapd.conf && [ "$(cat $W/ip 2>/dev/null)" = "$IP" ]; then return 0; fi
  mkdir -p $W
  cp /tmp/hostapd.conf $W/hostapd.conf.t && mv $W/hostapd.conf.t $W/hostapd.conf
  [ -f /tmp/udhcpd_ap.conf ] && cp /tmp/udhcpd_ap.conf $W/udhcpd_ap.conf
  echo "$IP" > $W/ip; sync
  log "learned the factory Wi-Fi ($(grep '^ssid=' $W/hostapd.conf | cut -d= -f2), $IP)"
  return 0
}

start() {
  running && { log "already on"; return 0; }
  [ -f $W/hostapd.conf ] && [ -f $W/ip ] || { log "not learned yet - open the bike's theme menu once to turn Wi-Fi on"; return 1; }
  IP=$(cat $W/ip)
  [ "$2" = reset ] && { ifconfig wlan0 down 2>/dev/null; sleep 1; }
  ifconfig wlan0 up 2>/dev/null; ifconfig wlan0 "$IP" netmask 255.255.255.0 up 2>/dev/null
  hostapd -B $W/hostapd.conf > /tmp/zt_hostapd.err 2>&1
  sleep 3
  if [ -f $W/udhcpd_ap.conf ] && ! ps | grep -v grep | grep -q udhcpd_ap; then udhcpd $W/udhcpd_ap.conf > /dev/null 2>&1; fi
  sleep 1
  if running; then log "started $1 ($IP)"; return 0; fi
  log "start failed $1: $(grep -v '^$' /tmp/zt_hostapd.err 2>/dev/null | tail -n 1 | cut -c1-80)"; return 1
}

[ -f $Z/nowifi ] && { log "off (/etc/zt/nowifi)"; exit 0; }
learn
k=0; while [ ! -e /sys/class/net/wlan0 ] && [ $k -lt 10 ]; do sleep 1; k=$((k + 1)); done   # 20 Dec 2026: wait up to 10 s for wlan0
start "at key-on"
# 14 Dec 2026 (bright: Wi-Fi often missing): before, only 2 tries (~18 s and ~33 s) and some key-ons both failed = no Wi-Fi
# until the factory theme menu was opened. Now keep watching for the whole key-on, in the background (web_start.sh is not delayed):
# every 10 s for the first 2 min, then every 20 s. No hostapd running (never came up, or it went away) = start ours again.
# The factory's own Wi-Fi (theme menu) counts as running, so it is never fought. After 20 failed tries in a row it stops
# trying until the next key-on (keeps zt.log short). Still learns new factory settings like before.
ME=$$; echo $ME > /tmp/zt_wifi_watch      # a newer wifi.sh run takes over: the older watch stops
( n=0; f=0
  while :; do
    [ "$(cat /tmp/zt_wifi_watch 2>/dev/null)" = "$ME" ] || exit 0
    if [ $n -lt 15 ]; then sleep 3; elif [ $n -lt 25 ]; then sleep 10; else sleep 20; fi   # 20 Dec 2026: fast at first
    n=$((n + 1)); learn
    [ -f $Z/nowifi ] && continue
    running && { f=0; continue; }
    [ $f -ge 40 ] && continue
    if start "again (check $n)" reset; then f=0; else f=$((f + 1)); [ $f -ge 40 ] && log "gave up until next key-on"; fi
  done ) > /dev/null 2>&1 &
exit 0
