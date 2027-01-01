#!/bin/sh
# /etc/zt/web_start.sh - start the ZT theme page (inetd -> web.sh). Port 8080 always; port 80 too when nothing else uses it.
# Does nothing if an inetd is already running (e.g. an install in progress).
[ -f /etc/zt/camflip.sh ] && [ -f /etc/zt/camflip ] && ( sh /etc/zt/camflip.sh > /dev/null 2>&1 & )   # 78: camera flip (bb, 4 Dec 2026)
pidof inetd > /dev/null && exit 0
[ -f /etc/zt/web.sh ] || exit 0
[ -f /etc/zt/noweb ] && exit 0
C=/tmp/zt_web.conf
echo '8080 stream tcp nowait root /bin/sh sh /etc/zt/web.sh' > $C
if netstat -ltn 2>/dev/null | grep -q ':80 '; then :; else echo '80 stream tcp nowait root /bin/sh sh /etc/zt/web.sh' >> $C; fi
/usr/sbin/inetd $C
exit 0
