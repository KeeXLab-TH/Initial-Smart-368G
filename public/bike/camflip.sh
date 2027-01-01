#!/bin/sh
# /etc/zt/camflip.sh - flips the camera picture left/right ON THE SCREEN (bb, 4 Dec 2026). Recordings are not changed.
# Started in the background by /etc/zt/web_start.sh at every key-on, only if /etc/zt/camflip exists. Turn off: rm /etc/zt/camflip (then reboot).
# How: libsdk_camera.so has the factory code that flips the preview with the G2D chip (g2dRotate mode 3) but a constant switches it off.
#   libsdk_camera_flipH.so = the same library with 2 instructions changed (8 bytes at 0x35dd0 / 0x35ddc). It is bind-mounted over
#   /usr/lib/libsdk_camera.so in RAM only (flash is never written), then DVR is restarted once. Reboot = factory again.
# Only for the exact library below (bike kernel #456, May 2026). Any other library: nothing is done.
Z=/etc/zt
L=/usr/lib/libsdk_camera.so
F=$Z/libsdk_camera_flipH.so
ORIG=6c3f6bc6c08011437c5114d7b14e7704
PATCHED=b0ec32ffc988d3c728b590ebbe0c026a
LOCK=/tmp/zt_camflip.lock
log() { echo "$(cut -d' ' -f1 /proc/uptime)s camflip: $*" >> $Z/zt.log; }

[ -f $Z/camflip ] || exit 0
[ -f $F ] || exit 0
[ -e $LOCK ] && exit 0
echo $$ > $LOCK
cur=$(md5sum $L 2>/dev/null | cut -d' ' -f1)
[ "$cur" = "$PATCHED" ] && { log "already patched"; exit 0; }
[ "$cur" = "$ORIG" ] || { log "library md5 ${cur:-none} is not the supported one - skipped"; exit 0; }
[ "$(md5sum $F | cut -d' ' -f1)" = "$PATCHED" ] || { log "patched file damaged - skipped"; exit 0; }

# wait for DVR (max 60 s) so that it is restarted only once, after the mount
n=0
while [ -z "$(pidof DVR)" ] && [ $n -lt 30 ]; do sleep 2; n=$((n + 1)); done

mount --bind $F $L || { log "mount failed"; exit 0; }
log "mounted"
if [ -n "$(pidof DVR)" ]; then
  killall DVR 2>/dev/null
  sleep 3
  if [ -z "$(pidof DVR)" ]; then nohup sh /etc/start_dvr.sh > /dev/null 2>&1 & fi
  sleep 8
  if [ -z "$(pidof DVR)" ]; then
    umount $L
    log "DVR did not come back - unmounted, factory library again"
    nohup sh /etc/start_dvr.sh > /dev/null 2>&1 &
    exit 0
  fi
  log "DVR restarted with the flip library"
fi
exit 0
