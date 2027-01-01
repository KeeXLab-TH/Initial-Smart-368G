#!/bin/sh
# /etc/zt/web.sh - ZT page on the bike (run by inetd, one request per run). v5.1 (sensor faults)
# Fixed, listed actions only. Text from the browser is checked and written to settings files - it is never run as a command.
Z=/etc/zt
W=$Z/www
CAM=/media/emmc/videostoragefolder      # clips of the bike's own camera program (read only, nothing is ever deleted)
read -r M P V || exit 0
CL=0
while read -r H; do H=$(printf '%s' "$H" | tr -d '\r'); [ -z "$H" ] && break
  case "$H" in [Cc]ontent-[Ll]ength:*) CL=$(printf '%s' "${H#*:}" | tr -cd '0-9') ;; esac
done
[ -z "$CL" ] && CL=0
P=$(printf '%s' "$P" | tr -d '\r')
Q=""; case "$P" in *\?*) Q=${P#*\?} ;; esac
P=${P%%\?*}
out() { printf 'HTTP/1.0 %s\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: %s\r\n\r\n%s' "$1" "${#2}" "$2"; exit 0; }
[ "$M" = OPTIONS ] && out "204 No Content" ""
body() { if [ "$(printf abc | head -c 1 2>/dev/null)" = a ]; then head -c "$CL"; else dd bs=1 count="$CL" 2>/dev/null; fi; }
poke() { : > /tmp/zt_reload; sync; }
cvf() { [ -f $Z/rearcam ] && ! grep -qw frame $Z/rearcam && return 0; printf ' frame'; }   # 22 Dec 2026: keep full screen / frame
# 20 Dec 2026 (bright): no PREMIUM / ALL (add-on writes lic=unlocked) = only the 10 free themes, as they come. Checked here too, not only on the page.
prem() { grep -q '^lic=unlocked' /tmp/zt_lic 2>/dev/null; }
need() { prem || out "403 Forbidden" "ERR needs PREMIUM"; }
wlog() { echo "$(cut -d' ' -f1 /proc/uptime)s $*" >> $Z/web.log; if [ "$(wc -l < $Z/web.log)" -gt 80 ]; then tail -n 40 $Z/web.log > $Z/web.log.t && mv $Z/web.log.t $Z/web.log; fi; }

# v5.3: /report = one text file for "the theme does not show" - the CAUSE line first, then the facts. Read-only; no Wi-Fi name/password, no welcome texts.
rep() {
  EN=0; [ -f $Z/enable ] && EN=1
  LN=$(grep -E 'Launcher exited' $Z/zt.log 2>/dev/null | tail -n 1)
  HB=$(cat /tmp/zt_ok 2>/dev/null)
  echo "== ZT REPORT (send this file to the theme maker)"
  echo "== CAUSE (automatic guess)"
  if ! grep -q zt_start /etc/qtenv.sh 2>/dev/null; then echo "safety net line is missing in /etc/qtenv.sh (a bike update may have replaced it) - run the install file again"
  elif [ ! -f $Z/zt_theme.so ]; then echo "add-on file /etc/zt/zt_theme.so is missing - run the install file again"
  elif [ $EN = 0 ] && grep -q AUTO-DISABLED $Z/zt.log 2>/dev/null; then
    echo "add-on was switched OFF by the safety net: it did not prove itself in 3 key-ons in a row."
    case "$LN" in *"rc=0"*) echo "last run: $LN" ; echo "likely: key turned OFF before the add-on had run 15 s (not a crash)." ;; ?*) echo "last run: $LN"; echo "likely: Launcher stopped/crashed with the add-on loaded." ;; *) echo "no 'Launcher exited' line (log may have been trimmed)" ;; esac
  elif [ $EN = 0 ]; then echo "add-on is OFF (no /etc/zt/enable): uninstalled, or never enabled - run the install file again"
  elif [ -z "$HB" ]; then echo "add-on is enabled but has not started in this key-on yet (wait 15 s after the screen is up) - or the Launcher is not running"
  elif ! grep -q zt_theme.so /proc/$(pidof Launcher 2>/dev/null | cut -d' ' -f1)/maps 2>/dev/null; then echo "add-on is enabled but not loaded in the running Launcher (factory start)"
  else echo "add-on is running (heartbeat: ${HB##* }); if the screen is the factory one, the bike may be set to its own theme - pick the theme in the bike menu"; fi
  echo "== STATE"
  echo "bike_time  $(date '+%Y-%m-%d %H:%M:%S')   uptime_s $(cut -d' ' -f1 /proc/uptime)"
  echo "enable=$EN bootfail=$(cat $Z/bootfail 2>/dev/null) theme=$(cat $Z/theme 2>/dev/null) factory=$([ -f $Z/factory ] && echo 1 || echo 0) noweb=$([ -f $Z/noweb ] && echo 1 || echo 0)"
  echo "launcher_pid $(pidof Launcher || echo not-running)   launcher_md5 $(md5sum /usr/bin/Launcher 2>/dev/null | cut -c1-32)"
  echo "addon_md5  $(md5sum $Z/zt_theme.so 2>/dev/null | cut -c1-12)   start_md5 $(md5sum $Z/zt_start.sh 2>/dev/null | cut -c1-12)"
  echo "heartbeat  ${HB:-none}"; M=$(stat -c %Y /tmp/zt_ok 2>/dev/null); [ -n "$M" ] && echo "draw_age_s $(( $(date +%s) - M ))"
  echo "qtenv_line $(grep -c zt_start /etc/qtenv.sh 2>/dev/null)"
  echo "== FILES /etc/zt"; ls -l $Z 2>/dev/null | awk '{print $5, $NF}' | head -n 60
  echo "== LICENCE"; cat /tmp/zt_lic 2>/dev/null; ls /etc/zt | grep "^lic_" 
  echo "== TRIP + FUEL (tripb = B*0.1km, saved A | tripa_adj | fuel.state = litres, trip, bar | fuellog = y m d odo km L*10 kml t baht*100 full conf)"
  for f in tripb tripa_adj fuel.state fuellog; do echo "-- $f"; cat $Z/$f 2>/dev/null; done; echo "-- /etc/zt_keep"; ls -l /etc/zt_keep 2>/dev/null | awk '{print $5, $NF}'
  echo "-- fuel lines of the add-on log"; grep -E '^R .*(fuel|refuel)' /tmp/zt_theme.log 2>/dev/null | tail -n 30
  echo "== BOOT LOG (last 40)"; tail -n 40 $Z/zt.log 2>/dev/null
  echo "== ADD-ON LOG"; grep -v -e '^S ' -e '^G ' /tmp/zt_theme.log 2>/dev/null | head -n 30
  echo "== KERNEL (Launcher / memory lines)"; dmesg 2>/dev/null | grep -iE 'launcher|segfault|out of memory|oom|killed process|zt_' | tail -n 12
  echo "== SYSTEM"; df /etc/zt 2>/dev/null | tail -n 1; free 2>/dev/null | sed -n 2p
  echo "== END"
}

if [ "$M" = POST ]; then
  case "$P" in
  /update)
    # signed theme update file from the phone (zt_upd.c). Nothing is changed before the whole file is here, checked and unpacked; then everything is swapped by rename.
    # zt_start.sh (boot) is never touched here; /etc/zt/enable and all settings stay as they are.
    trap '' HUP PIPE; exec 2>/dev/null
    U=$Z/upd; LK=/tmp/zt_upd.lock
    case "$CL" in ??????|???????|????????|?????????) : ;; *) out "400 Bad Request" "ERR not an update file" ;; esac
    if ! mkdir $LK 2>/dev/null; then
      kill -0 "$(cat $LK/pid 2>/dev/null)" 2>/dev/null && out "409 Conflict" "ERR busy"
      rm -rf $LK; mkdir $LK 2>/dev/null || out "409 Conflict" "ERR busy"
    fi
    echo $$ > $LK/pid; trap 'rm -rf $U $LK' EXIT
    rm -rf $U; mkdir -p $U/n || out "500 Error" "ERR storage"
    DF=$(df -k $Z | tail -n 1 | tr -s ' ' | cut -d' ' -f4)
    [ -n "$DF" ] && [ "$DF" -lt $((CL / 512 + 4000)) ] && out "507 No Space" "ERR space"
    body > $U/f
    [ "$(wc -c < $U/f | tr -d ' ')" = "$CL" ] || out "400 Bad Request" "ERR incomplete"
    read -r K0 V0 < $W/zt_ver.txt
    cp $W/zt_upd $U/zt_upd && chmod 755 $U/zt_upd || out "500 Error" "ERR storage"
    R=$($U/zt_upd $U/f "$K0" "$V0" 2>/dev/null); case "$R" in "OK "*) : ;; "ERR "*) wlog "update refused: $R"; out "403 Forbidden" "$R" ;; *) out "500 Error" "ERR check did not run" ;; esac
    dd if=$U/f bs=512 skip=1 2>/dev/null | tar xf - -C $U/n || out "500 Error" "ERR unpack"
    rm -f $U/f; N=$U/n
    { [ -s $N/zt_theme.so ] && [ -d $N/th ] && [ -d $N/fonts ] && [ -s $N/www/index.html ] && [ -s $N/www/zt_upd ] && [ -s $N/www/zt_ver.txt ]; } || out "500 Error" "ERR content"
    for f in web.sh web_start.sh wifi.sh; do sh -n $N/$f 2>/dev/null || out "500 Error" "ERR content $f"; done
    cp $N/zt_theme.so $N/zt_a2.so || out "500 Error" "ERR storage"
    ls $N/www > $U/list; sync
    for d in th fonts; do
      [ -e $Z/$d ] && { mv $Z/$d $U/old_$d || out "500 Error" "ERR swap $d"; }
      mv $N/$d $Z/$d || { mv $U/old_$d $Z/$d; out "500 Error" "ERR swap $d"; }
    done
    mkdir -p $W
    for f in $(grep -vx zt_ver.txt $U/list); do mv -f $N/www/$f $W/$f || out "500 Error" "ERR swap www"; done
    for f in $(ls $W); do [ "$f" = zt_set.txt ] && continue; grep -qxF "$f" $U/list || rm -f $W/$f; done   # 23 Dec 2026: keep the set name
    for f in web_start.sh wifi.sh web.sh zt_a2.so zt_theme.so; do mv -f $N/$f $Z/$f || out "500 Error" "ERR swap $f"; done
    echo 0 > $Z/bootfail; sync
    mv -f $N/www/zt_ver.txt $W/zt_ver.txt || out "500 Error" "ERR swap version"
    sync; wlog "update $R"; out "200 OK" "$R" ;;
  /sys)
    case "$Q" in
      do=off) rm -f $Z/enable; sync; wlog "add-on off" ;;
      do=factory) : > $Z/factory; rm -f $Z/factory.once; sync; wlog "factory look (until theme)" ;;
      do=theme) rm -f $Z/factory $Z/factory.once; sync; wlog "factory look cancelled" ;;
      do=camon) grep -q '^rcok=1' /tmp/zt_lic 2>/dev/null || out "403 Forbidden" "ERR camera locked"; echo "on cam1 t hold clear$(cvf)" > $Z/rearcam; sync; wlog "turn-signal camera on" ;;
      do=camoff) echo "cam1 t hold clear$(cvf)" > $Z/rearcam; sync; wlog "turn-signal camera off" ;;
      do=uninstall)
        { [ "$CL" = 9 ] && [ "$(body)" = UNINSTALL ]; } || out "400 Bad Request" "ERR confirm"
        mkdir -p /etc/zt_keep
        for f in theme lang colors name tagline kml reserve limit fuelprice stop_s sum_s day_s pin hzswap split_left emptyl nowelcome nostopped nosportfx noshadow; do if [ -f $Z/$f ]; then cp $Z/$f /etc/zt_keep/$f; else rm -f /etc/zt_keep/$f; fi; done; sync
        for n in 1 2 3; do [ -d $Z/th/mine$n ] && rm -rf /etc/zt_keep/mine$n && mv $Z/th/mine$n /etc/zt_keep/; done; sync   # 16 Dec 2026: keep ธีมของฉัน (old uninstall.sh deletes all of /etc/zt)
        S=$(sh $Z/uninstall.sh 2>&1)
        case "$S" in *"ZT_RESULT: OK"*) out "200 OK" "OK uninstalled" ;; *) out "500 Error" "$(printf '%s' "$S" | grep ZT_RESULT || echo 'ERR no result')" ;; esac ;;
      *) out "400 Bad Request" "ERR" ;;
    esac
    out "200 OK" "OK" ;;
  /set)
    case "$Q" in camview=full|camview=frame)   # 22 Dec 2026 (bright): camera picture full screen / frame in the middle
      grep -q '^rcok=1' /tmp/zt_lic 2>/dev/null || out "403 Forbidden" "ERR camera locked"   # file 02: CAMERA LIGHT / ALL
      [ -f $Z/rearcam ] || out "409 Conflict" "ERR camera not installed"
      N=; for x in $(cat $Z/rearcam); do case "$x" in frame|keep) ;; *) N="$N $x" ;; esac; done; [ "$Q" = camview=frame ] && N="$N frame"
      echo "${N# }" > $Z/rearcam.tmp && mv $Z/rearcam.tmp $Z/rearcam; sync; wlog "camera picture ${Q#camview=}"; out "200 OK" "OK set" ;;
      camview=*) out "400 Bad Request" "ERR camview" ;; esac
    case "$Q" in country=th|country=my) echo "${Q#country=}" > $Z/country.tmp && mv $Z/country.tmp $Z/country; : > /tmp/zt_flreload; sync; wlog "country ${Q#country=}"; out "200 OK" "OK set" ;;
      country=*) out "400 Bad Request" "ERR country" ;; esac   # 22 Dec 2026 (bright): Thailand / Malaysia, not locked
    case "$Q" in setcam=*)   # 22 Dec 2026 (bright): hold SET to open the camera (V.1), set in the app
      case "$Q" in setcam=off) rm -f $Z/setcam; sync; wlog "SET camera off"; out "200 OK" "OK set" ;; setcam=on\&*) ;; *) out "400 Bad Request" "ERR" ;; esac
      grep -q '^rcok=1' /tmp/zt_lic 2>/dev/null || out "403 Forbidden" "ERR camera locked"   # file 02: CAMERA LIGHT / ALL
      H=$(printf '%s' "$Q" | sed -n 's/.*[&]hold=\([1-9][0-9]\{2,4\}\)\(&.*\)\{0,1\}$/\1/p'); F=$(printf '%s' "$Q" | sed -n 's/.*[&]off=\(0\|[1-9][0-9]\{0,2\}\)\(&.*\)\{0,1\}$/\1/p')
      { [ -n "$H" ] && [ -n "$F" ] && [ "$H" -ge 300 ] && [ "$H" -le 10000 ] && [ "$F" -le 600 ]; } || out "400 Bad Request" "ERR setcam numbers"
      echo "hold=$H off=$F" > $Z/setcam.tmp && mv $Z/setcam.tmp $Z/setcam; sync; wlog "SET camera on hold ${H}ms off ${F}s"; out "200 OK" "OK set" ;;
    esac
    case "$Q" in theme=a2|theme=arc|theme=retro|theme=formula|theme=orbit|theme=tunnel|theme=wings|theme=stair|theme=slope|theme=corner|lang=*|hzswap=off|split=right|look=*) ;; *) need ;; esac
    case "$Q" in
      theme=mine1|theme=mine2|theme=mine3|theme=a2|theme=arc|theme=retro|theme=formula|theme=arcnav|theme=orbit|theme=tunnel|theme=wings|theme=stair|theme=slope|theme=corner|theme=aurora|theme=carbon|theme=circuit|theme=horizon|theme=hyper|theme=liquid|theme=monaco|theme=prism|theme=topo|theme=zen|theme=inkcat|theme=inknoir|theme=inkpop|theme=nocturne|theme=synth|theme=pastel|theme=thai|theme=campfire|theme=mangafalls|theme=comiccover|theme=stickertrip|theme=nightpatrol|theme=stickerride|theme=showroom|theme=neongarage|theme=poster|theme=showneon|theme=dashred|theme=dashgreen|theme=dashgrey|theme=dashblue|theme=dashspeedo|theme=dashtacho|theme=dashmin|theme=nobgred|theme=nobggreen|theme=nobggrey|theme=nobgblue|theme=nobgspeedo|theme=nobgtacho|theme=dashnobg|theme=dashbar|theme=nobgbar|theme=bigdial|theme=bighex|theme=bigtower|theme=mecha|theme=crimson|theme=arcana|theme=camp|theme=data|theme=stepped|theme=split|theme=rounddial|theme=bluedial|theme=web02|theme=starship|theme=apexgt|theme=oem|theme=cyberhex|theme=redcarbon|theme=racearc|theme=dragon)
        echo "${Q#theme=}" > $Z/theme; rm -f $Z/factory $Z/factory.once; poke; wlog "theme ${Q#theme=}" ;;
      lang=th) echo th > $Z/lang; poke; wlog "lang th" ;;
      lang=en) rm -f $Z/lang; poke; wlog "lang en" ;;
      hzswap=on) : > $Z/hzswap; poke; wlog "horizon swap on" ;;
      split=left) : > $Z/split_left; poke; wlog "split map left" ;;
      split=right) rm -f $Z/split_left; poke; wlog "split map right" ;;
      hzswap=off) rm -f $Z/hzswap; poke; wlog "horizon swap off" ;;
      look=factory) : > $Z/factory; : > $Z/factory.once; sync; wlog "factory look (next key-on only)" ;;
      look=theme) rm -f $Z/factory $Z/factory.once; sync; wlog "factory look cancelled" ;;
      *) out "400 Bad Request" "ERR" ;;
    esac
    out "200 OK" "OK set" ;;
  /lic)
    # 17 Dec 2026 (bright): package links from the theme maker: PREMIUM / CAMLIGHT / ALL (signed ZT2|<NAME>|<ID>). Only the format is checked here; the add-on checks the signature. Kept in /etc/zt_keep (stays over updates).
    L=${Q#zt=}
    echo "$L" | grep -qE '^(PREMIUM|CAMLIGHT|ALL)\.ZT-[0-9A-Z]{4}-[0-9A-Z]{4}\.[A-Za-z0-9_-]{86}$' || out "400 Bad Request" "ERR link"
    ID=$(echo "$L" | cut -d. -f2); MY=$(sed -n 's/^id=//p' /tmp/zt_lic 2>/dev/null)
    [ -n "$MY" ] && [ "$ID" != "$MY" ] && out "409 Conflict" "ERR other bike"
    mkdir -p /etc/zt_keep; case "$L" in PREMIUM.*) echo "$L" | cut -d. -f3 > /etc/zt_keep/lic2_premium ;; CAMLIGHT.*) echo "$L" | cut -d. -f3 > /etc/zt_keep/lic2_camlight ;; ALL.*) echo "$L" | cut -d. -f3 > /etc/zt_keep/lic2_all ;; esac; sync
    poke; wlog "licence ${L%%.*} $ID"; out "200 OK" "OK lic" ;;
  /colors)
    need
    [ "$CL" -le 12000 ] || out "413 Too Large" "ERR too long"
    body | tr -d '\r' | grep -E '^((a2|arc|re|fo|or|tu|wi|st)\.(S?(bg|acc|num|tx|di|hl|ca|ba|li|of)|sp|sn|S?cy|S?ok)|[a-z][a-z0-9]{2,15}\.(S?(num|tx|di|ring|bar|ndl)|S?c_(spd|rpm|batt|cool|fuel|tyre|trip|clock|eco)|sz))=[0-9A-Fa-f]{6}$' > $Z/colors.tmp
    if [ -s $Z/colors.tmp ]; then mv $Z/colors.tmp $Z/colors; else rm -f $Z/colors.tmp $Z/colors; fi
    poke; wlog "colours"; out "200 OK" "OK colors" ;;
  /cfg)
    [ "$CL" -le 4000 ] || out "413 Too Large" "ERR too long"
    F=/tmp/zt_cfg.$$; body | tr -d '\r' > $F
    g() { grep "^$1=" $F | head -n 1 | cut -d= -f2-; }
    if ! prem; then case "$(g lang)" in th) echo th > $Z/lang ;; en) rm -f $Z/lang ;; esac; rm -f $F; poke; wlog "settings: lang only (no PREMIUM)"; out "200 OK" "OK cfg (lang only)"; fi
    if grep -q '^stop_s=' $F; then v=$(g stop_s | tr -cd '0-9'); [ -n "$v" ] && [ "$v" -ge 3 ] && [ "$v" -le 600 ] && echo "$v" > $Z/stop_s; fi
    if grep -q '^nostop=' $F; then case "$(g nostop)" in 1) : > $Z/nostopped ;; 0) rm -f $Z/nostopped ;; esac; fi
    if grep -q '^sum_s=' $F; then v=$(g sum_s | tr -cd '0-9'); [ -n "$v" ] && [ "$v" -ge 5 ] && [ "$v" -le 600 ] && echo "$v" > $Z/sum_s; fi
    if grep -q '^day_s=' $F; then v=$(g day_s | tr -cd '0-9'); [ -n "$v" ] && [ "$v" -ge 5 ] && [ "$v" -le 600 ] && echo "$v" > $Z/day_s; fi
    if grep -q '^reserve=' $F; then v=$(g reserve | tr -cd '0-9'); [ -n "$v" ] && [ "$v" -le 6 ] && echo "$v" > $Z/reserve; fi
    if grep -q '^kml=' $F; then v=$(g kml | tr -cd '0-9.'); if [ -n "$v" ]; then echo "$v" > $Z/kml; else rm -f $Z/kml; fi; fi
    if grep -q '^name=' $F; then v=$(g name | tr -d '\000-\037' | cut -b1-63); if [ -n "$v" ]; then printf '%s\n' "$v" > $Z/name; else rm -f $Z/name; fi; fi
    if grep -q '^tagline=' $F; then v=$(g tagline | tr -d '\000-\037' | cut -b1-190); if [ -n "$v" ]; then printf '%s\n' "$v" > $Z/tagline; else rm -f $Z/tagline; fi; fi
    if grep -q '^pin=' $F; then v=$(g pin | tr -cd '0-9' | cut -b1-2); if [ -n "$v" ] && [ "$v" -ge 1 ] && [ "$v" -le 77 ]; then echo "$v" > $Z/pin; else rm -f $Z/pin; fi; fi
    case "$(g lang)" in th) echo th > $Z/lang ;; en) rm -f $Z/lang ;; esac
    rm -f $F; poke; wlog "settings"; out "200 OK" "OK cfg" ;;
  /fuelprice)
    [ "$CL" -le 200 ] || out "413 Too Large" "ERR too long"
    body | tr -d '\r' | grep -E '^(95|E20|E85)=[0-9]{1,3}(\.[0-9]{1,2})?$|^def=[012]$' > $Z/fuelprice.tmp
    if [ -s $Z/fuelprice.tmp ]; then mv $Z/fuelprice.tmp $Z/fuelprice; : > /tmp/zt_flreload; sync; wlog "fuel prices"; out "200 OK" "OK prices"; else rm -f $Z/fuelprice.tmp; out "400 Bad Request" "ERR prices"; fi ;;
  /fuelfix)
    I=$(echo "$Q" | sed -n 's/.*i=\([0-5]\).*/\1/p'); T=$(echo "$Q" | sed -n 's/.*t=\([012]\).*/\1/p')
    L=$(echo "$Q" | sed -n 's/.*L=\([0-9]\{1,2\}\)\(\.\([0-9]\)\)\{0,1\}.*/\1 \3/p'); B=$(echo "$Q" | sed -n 's/.*b=\([0-9]\{1,5\}\).*/\1/p')
    F=$(echo "$Q" | sed -n 's/.*full=\([01]\).*/\1/p')
    [ -n "$I" ] && [ -n "$T" ] && [ -n "$L" ] && [ -n "$B" ] && [ -n "$F" ] || out "400 Bad Request" "ERR fill"
    L10=$(( ${L% *} * 10 + ${L#* }0 / 10 )); [ -z "${L#* }" ] && L10=$(( ${L% *} * 10 ))
    [ -f $Z/fuellog ] || out "404 Not Found" "ERR no fills yet"
    awk -v n=$((I + 1)) -v l=$L10 -v t=$T -v b=$B -v f=$F 'NR==n { $6=l; $7=0; $8=t; $9=b; $10=f; $11=1 } { print }' $Z/fuellog > $Z/fuellog.web && mv $Z/fuellog.web $Z/fuellog
    : > /tmp/zt_flreload; sync; wlog "fill $I fixed"; out "200 OK" "OK fill" ;;
  /fueldel)
    I=$(echo "$Q" | sed -n 's/.*i=\([0-5]\).*/\1/p'); [ -n "$I" ] || out "400 Bad Request" "ERR fill"
    [ -f $Z/fuellog ] || out "404 Not Found" "ERR no fills yet"
    awk -v n=$((I + 1)) 'NR!=n { print }' $Z/fuellog > $Z/fuellog.web && mv $Z/fuellog.web $Z/fuellog
    : > /tmp/zt_flreload; sync; wlog "fill $I deleted"; out "200 OK" "OK deleted" ;;
  /bgstyle)
    need
    # 14 Dec 2026: look of the rider picture on the Big themes: a = the centre gauge keeps its face, o = its face is see-through too
    case "$Q" in *t=bigdial*) TN=bigdial ;; *t=bighex*) TN=bighex ;; *t=bigtower*) TN=bigtower ;; *t=bluedial*) TN=bluedial ;; *t=web02*) TN=web02 ;; *) out "400 Bad Request" "ERR theme" ;; esac
    case "$Q" in *s=o*) echo o > $Z/bgstyle_$TN ;; *s=a*) rm -f $Z/bgstyle_$TN ;; *) out "400 Bad Request" "ERR look" ;; esac
    : > /tmp/zt_bg_reload; sync; wlog "picture look $TN $(cat $Z/bgstyle_$TN 2>/dev/null || echo a)"; out "200 OK" "OK look" ;;
  /mine)
    # 16 Dec 2026 (bright) "ธีมของฉัน": a theme made on the designer web site = .tar of theme.txt + PNG pictures -> slot 1-3 (/etc/zt/th/mine<n>/).
    # Only plain files named [a-z0-9_].png / .txt are taken; the add-on checks theme.txt itself (zt_mine.h) and needs the full unlock link.
    N=$(printf '%s' "$Q" | sed -n 's/.*n=\([123]\).*/\1/p'); [ -n "$N" ] || out "400 Bad Request" "ERR slot"
    D=$Z/th/mine$N; U=$Z/th/.mine_up
    case "$Q" in *del=1*) rm -rf $D; poke; wlog "mine$N deleted"; out "200 OK" "OK deleted" ;; esac
    need
    [ "$CL" -gt 100 ] && [ "$CL" -le 25000000 ] || out "413 Too Large" "ERR file must be up to 25 MB"
    FR=$(df -k $Z 2>/dev/null | tail -n 1 | awk '{print $(NF-2)}'); [ -n "$FR" ] && [ "$FR" -gt $((CL / 1024 + 20000)) ] || out "507 Insufficient Storage" "ERR bike storage full"
    rm -rf $U $U.tar; mkdir -p $U; body > $U.tar
    bad() { rm -rf $U $U.tar; out "400 Bad Request" "ERR $1"; }
    [ "$(wc -c < $U.tar | tr -d ' ')" = "$CL" ] || bad "file did not arrive completely"
    LS=$(tar tf $U.tar 2>/dev/null) || bad "not a theme file"
    echo "$LS" | grep -qvE '^[a-z0-9_]{1,40}\.(png|txt)$' && bad "not a theme file (names)"
    echo "$LS" | grep -qx 'theme.txt' || bad "not a theme file (no theme.txt)"
    tar tvf $U.tar 2>/dev/null | grep -qv '^-' && bad "not a theme file (links)"
    tar xf $U.tar -C $U 2>/dev/null || bad "could not unpack (bike storage full?)"
    rm -f $U.tar; [ "$(head -n 1 $U/theme.txt | tr -d '\r')" = "ZTMINE 1" ] || bad "not a theme file (first line)"
    rm -rf $D.old; [ -d $D ] && mv $D $D.old; mv $U $D; rm -rf $D.old
    case "$Q" in *use=1*) echo mine$N > $Z/theme; rm -f $Z/factory $Z/factory.once ;; esac
    poke; wlog "mine$N $(sed -n 's/^code //p' $D/theme.txt | head -n 1 | tr -cd 'A-Za-z0-9_-' | cut -c1-20)"; out "200 OK" "OK mine$N" ;;
  /wvideo)
    # 21 Dec 2026 (bright): video Welcome (<= 5 s, made by the app) = /etc/zt/wvideo.bin; the add-on plays it from the next key-on
    V=$Z/wvideo.bin
    case "$Q" in *del=1*) rm -f $V $V.tmp; sync; wlog "welcome video deleted"; out "200 OK" "OK deleted" ;; esac
    grep -q '^lic=unlocked' /tmp/zt_lic 2>/dev/null || out "403 Forbidden" "ERR needs PREMIUM"   # file 02: PREMIUM / ALL only
    [ "$CL" -ge 24 ] && [ "$CL" -le 25165824 ] || out "413 Too Large" "ERR video file must be up to 24 MB"
    FR=$(df -k $Z 2>/dev/null | tail -n 1 | awk '{print $(NF-2)}'); [ -n "$FR" ] && [ "$FR" -gt $((CL / 1024 + 1024)) ] || out "507 Insufficient Storage" "ERR bike storage full"
    rm -f $V.tmp; body > $V.tmp
    [ "$(wc -c < $V.tmp | tr -d ' ')" = "$CL" ] || { rm -f $V.tmp; out "500 Error" "ERR video did not arrive completely (bike storage full?)"; }
    [ "$(head -c 8 $V.tmp | od -An -tx1 | tr -d ' \n')" = 5a54575601000000 ] || { rm -f $V.tmp; out "400 Bad Request" "ERR not a ZT video file"; }
    mv $V.tmp $V; sync; wlog "welcome video $CL bytes"; out "200 OK" "OK video" ;;
  /bg)
    TN=a2; case "$Q" in *t=arc*) TN=arc ;; *t=retro*) TN=retro ;; *t=formula*) TN=formula ;; *t=orbit*) TN=orbit ;; *t=tunnel*) TN=tunnel ;; *t=wings*) TN=wings ;; *t=stair*) TN=stair ;; *t=slope*) TN=slope ;; *t=corner*) TN=corner ;; *t=bigdial*) TN=bigdial ;; *t=bighex*) TN=bighex ;; *t=bigtower*) TN=bigtower ;; *t=nobgred*) TN=nobgred ;; *t=nobggreen*) TN=nobggreen ;; *t=nobggrey*) TN=nobggrey ;; *t=nobgblue*) TN=nobgblue ;; *t=nobgspeedo*) TN=nobgspeedo ;; *t=nobgtacho*) TN=nobgtacho ;; *t=dashnobg*) TN=dashnobg ;; *t=nobgbar*) TN=nobgbar ;; *t=data*) TN=data ;; *t=rounddial*) TN=rounddial ;; *t=bluedial*) TN=bluedial ;; *t=web02*) TN=web02 ;; esac
    case "$Q" in m=tour*) B=$Z/bg_$TN.raw ;; m=sport*) B=$Z/bg_${TN}_sport.raw ;; *) out "400 Bad Request" "ERR mode" ;; esac
    case "$Q" in *del=1*) rm -f $B; : > /tmp/zt_bg_reload; sync; wlog "picture deleted ${B##*/}"; out "200 OK" "OK deleted" ;; esac
    need
    [ "$CL" = 1843200 ] || out "400 Bad Request" "ERR picture must be 1843200 bytes"
    body > $B.tmp
    if [ "$(wc -c < $B.tmp)" = 1843200 ]; then mv $B.tmp $B; : > /tmp/zt_bg_reload; sync; wlog "picture ${B##*/}"; out "200 OK" "OK picture"
    else rm -f $B.tmp; out "500 Error" "ERR picture did not arrive completely (bike storage full?)"; fi ;;
  esac
  out "404 Not Found" "ERR"
fi

case "$P" in
/set) out "405 Method Not Allowed" "ERR use the buttons on the page" ;;
/fuel)
  S=$(cat $Z/fuellog 2>/dev/null; echo "--"; cat $Z/fuelprice 2>/dev/null)
  printf 'HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: %s\r\n\r\n' "$(printf '%s' "$S" | wc -c)"; printf '%s' "$S"; exit 0 ;;
/report)
  DL=""; case "$Q" in dl=1) DL='Content-Disposition: attachment; filename="zt_report.txt"\r\n' ;; esac
  printf "HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\n${DL}Cache-Control: no-store\r\n\r\n"; rep 2>&1; exit 0 ;;
/kernel)
    # 8 Dec 2026: read-only report of the bike's kernel (button "check the kernel" on the System page)
    BD=$(sed -n 's/.*[:=]boot@\(mmcblk[0-9]*p[0-9]*\).*/\1/p' /proc/cmdline | head -n 1); case "$BD" in mmcblk*) BD=/dev/$BD ;; *) BD=/dev/mmcblk0p3 ;; esac; [ -b $BD ] || BD=/dev/mmcblk0p3; DL=""; case "$Q" in dl=1) DL='Content-Disposition: attachment; filename="zt_kernel.txt"\r\n' ;; esac
    printf "HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\n${DL}Cache-Control: no-store\r\n\r\n"
    echo "== ZT KERNEL REPORT (send this file to the theme maker)"
    echo "== uname"; uname -a; echo "== proc version"; cat /proc/version; echo "== cmdline"; cat /proc/cmdline
    echo "== partitions"; cat /proc/partitions; echo "== boot partition: $BD"; echo "== boot head"; dd if=$BD bs=16 count=4 2>/dev/null | od -An -tx1
    A=$(dd if=$BD bs=4 skip=1563842 count=8 2>/dev/null | od -An -tx1 | tr -d ' \n'); B=$(dd if=$BD bs=4 skip=1599083 count=8 2>/dev/null | od -An -tx1 | tr -d ' \n')   # 17 Dec 2026: #456 = A, V.1 #145/#162 = B
    echo "== flip spot A 32 bytes"; echo "$A"; echo "== flip spot B 32 bytes"; echo "$B"
    zkv() { case "$1" in "$2"????????657860f8424c1453a5100091) case "$1" in "$2"820240b9*) echo "flip off" ;; "$2"62020012*) echo "flip on" ;; *) echo "unknown state" ;; esac ;; *) return 1 ;; esac; }
    C=$(dd if=$BD bs=4 skip=1599319 count=8 2>/dev/null | od -An -tx1 | tr -d ' \n'); echo "== flip spot C 32 bytes"; echo "$C"   # 20 Dec 2026: V.1 #234 = C
    # 20 Dec 2026: camera code anywhere: 32 bytes from 16 before it = ........e003132a........<instr>657860f8424c1453a5100091
    kfs() { case "$1" in ????????????????e003132a????????????????657860f8424c1453a5100091) case "$1" in ????????????????????????????????820240b9*) echo "flip off" ;; ????????????????????????????????62020012*) echo "flip on" ;; *) return 1 ;; esac ;; *) return 1 ;; esac; }
    KA=$(cat $Z/kflip_at 2>/dev/null | tr -cd '0-9'); KX=; [ -n "$KA" ] && [ $((KA % 4)) = 0 ] && [ "$KA" -ge 16 ] && KX=$(dd if=$BD bs=4 skip=$((KA / 4 - 4)) count=8 2>/dev/null | od -An -tx1 | tr -d ' \n')
    KR=/tmp/zt_kfweb.txt
    if KS=$(zkv "$A" ce7ee897a35d00b0e003132a63003b91); then echo "== VERDICT: known kernel #456 (20 May 2026) - $KS"
    elif KS=$(zkv "$B" 25f5e797e36900b0e003132a63601191); then echo "== VERDICT: known kernel V.1 (#145/#162) - $KS"
    elif KS=$(zkv "$C" 39f4e797e36900b0e003132a63201291); then echo "== VERDICT: known kernel V.1 (#234) - $KS"
    elif [ -n "$KX" ] && KS=$(kfs "$KX"); then echo "== camera code saved by the install file (kflip_at) at byte $KA"; echo "$KX"; echo "== VERDICT: kernel not in the list, camera code at byte $KA (found by the install file) - $KS"
    elif grep -q '^ZT_KN=' $KR 2>/dev/null; then
      KN=$(sed -n 's/^ZT_KN=//p' $KR | head -n 1); echo "== search: camera code found $KN time(s) $(grep '^ZT_KS=' $KR | tr '\n' ' ')"
      KT=$(sed -n 's/^ZT_KS=\([0-9]*\)=.*/\1/p' $KR | head -n 1); KX=
      [ "$KN" = 1 ] && [ -n "$KT" ] && [ $((KT % 4)) = 0 ] && KX=$(dd if=$BD bs=4 skip=$((KT / 4 - 4)) count=8 2>/dev/null | od -An -tx1 | tr -d ' \n')
      if [ -n "$KX" ] && KS=$(kfs "$KX"); then echo "$KX"; echo "== VERDICT: kernel not in the list, camera code found by search at byte $KT - $KS (file 02 flips it)"; else echo "== VERDICT: NOT the known kernel"; fi
    else
      # read-only search, ~1-2 min on the bike: in the background, the page asks again
      if ! { [ -f /tmp/zt_kfweb.pid ] && kill -0 "$(cat /tmp/zt_kfweb.pid)" 2>/dev/null; }; then
        rm -f $KR.tmp; ( trap '' HUP; dd if=$BD bs=65536 skip=76 count=46 2>/dev/null | od -Ad -tx1 | awk -v b=4980736 -v O=820240b9 -v N=62020012 -v P=657860f8424c1453a5100091 '{a=$1+0;if(a!=n){p1="";p2=""};n=a+16;h="";for(i=2;i<=NF;i++)h=h $i;s=p2 p1 h;if(length(p1)==32&&length(p2)==32)for(j=33;j<=57;j+=8){w=substr(s,j,8);if((w==O||w==N)&&substr(s,j+8,24)==P&&substr(s,j-16,8)=="e003132a"){c++;print "ZT_KS=" b+a-32+(j-1)/2 "=" w}};p2=p1;p1=h}END{print "ZT_KN=" c+0}' > $KR.tmp; mv $KR.tmp $KR ) < /dev/null > /dev/null 2>&1 &
        echo $! > /tmp/zt_kfweb.pid
      fi
      echo "== VERDICT: SEARCHING - kernel not in the list, the bike is searching it for the camera code (1-2 minutes, read only)"
    fi
    echo "== camera lib"; md5sum /usr/lib/libsdk_camera.so 2>&1
    echo "== launcher"; md5sum /usr/bin/Launcher 2>&1
    echo "== model"; head -n 1 $Z/name 2>/dev/null
    echo "== END"; exit 0 ;;
/capon) : > $Z/capture; out "200 OK" "OK - capture on: switch the light on/off 3 times, then press load" ;;
/capoff) rm -f $Z/capture; out "200 OK" "OK - capture off" ;;
/cap)
    [ -s /tmp/zt_cap.log ] || out "404 Not Found" "no capture yet - press start first"
    printf "HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nContent-Disposition: attachment; filename=\"zt_cap.txt\"\r\nCache-Control: no-store\r\n\r\n"; cat /tmp/zt_cap.log; exit 0 ;;
/bootimg)
    # 8 Dec 2026: READ-ONLY copy of the boot (kernel) partition for the theme maker. Nothing is written on the bike.
    BD=$(sed -n 's/.*[:=]boot@\(mmcblk[0-9]*p[0-9]*\).*/\1/p' /proc/cmdline | head -n 1); case "$BD" in mmcblk*) BD=/dev/$BD ;; *) BD=/dev/mmcblk0p3 ;; esac; [ -b $BD ] || BD=/dev/mmcblk0p3; 
    if command -v gzip >/dev/null 2>&1; then FN=zt_boot.img.gz; else FN=zt_boot.img; fi
    printf "HTTP/1.0 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=\"$FN\"\r\nCache-Control: no-store\r\n\r\n"
    if [ $FN = zt_boot.img.gz ]; then dd if=$BD bs=65536 2>/dev/null | gzip -1 2>/dev/null; else dd if=$BD bs=65536 2>/dev/null; fi
    exit 0 ;;
/log)
  printf 'HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\n\r\n'
  sh $Z/status.sh 2>&1 | sed -n '/add-on/,/Launcher/p'; echo '-- theme --'; grep -v -e '^L ' -e '^P ' /tmp/zt_theme.log 2>&1
  echo '-- lamps (last 15) --'; grep '^P ' /tmp/zt_theme.log 2>/dev/null | tail -n 15; echo '-- learn (last 40) --'; grep '^L ' /tmp/zt_theme.log 2>/dev/null | tail -n 40; exit 0 ;;
/clips)
  grep -q '^cam=1' /tmp/zt_lic 2>/dev/null || out "403 Forbidden" "ERR premium"
  case "$Q" in c=front) D=frontVideo0 ;; c=rear) D=rearVideo1 ;; *) out "400 Bad Request" "ERR camera" ;; esac
  [ -d $CAM/$D ] || out "404 Not Found" "ERR no clips"
  printf 'HTTP/1.0 200 OK\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\n\r\n'
  ls -lt $CAM/$D 2>/dev/null | awk '$NF ~ /^[A-Za-z0-9_-]+[.]mp4$/ { print $5, $NF }'; echo END; exit 0 ;;
/clip|/thumb)
  grep -q '^cam=1' /tmp/zt_lic 2>/dev/null || out "403 Forbidden" "ERR premium"
  case "$P $Q" in "/clip front/"*) D=frontVideo0 X=mp4 ;; "/clip rear/"*) D=rearVideo1 X=mp4 ;; "/thumb front/"*) D=frontOnePicture X=jpg ;; "/thumb rear/"*) D=rearOnePicture X=jpg ;; *) out "404 Not Found" "ERR" ;; esac
  N=${Q#*/}; N=${N%.$X}
  case "$N" in ""|*[!A-Za-z0-9_-]*) out "404 Not Found" "ERR" ;; esac
  F=$CAM/$D/$N.$X; [ -f "$F" ] || out "404 Not Found" "ERR"
  case $X in mp4) T=application/octet-stream C=no-store ;; *) T=image/jpeg C=max-age=86400 ;; esac
  printf 'HTTP/1.0 200 OK\r\nContent-Type: %s\r\nCache-Control: %s\r\nContent-Length: %s\r\n\r\n' "$T" "$C" "$(ls -l "$F" | awk '{ print $5 }')"; cat "$F"; exit 0 ;;
/lamp)
  # 12 Dec 2026: picture of one lit factory lamp (names come from /live lamps=), read only
  case "$Q" in ""|*[!0-9x_]*) out "400 Bad Request" "ERR name" ;; esac
  F=/tmp/zt_icons/$Q.png; [ -s "$F" ] || out "404 Not Found" "ERR no picture"
  printf 'HTTP/1.0 200 OK\r\nContent-Type: image/png\r\nCache-Control: no-store\r\nContent-Length: %s\r\n\r\n' "$(wc -c < "$F" | tr -d ' ')"; cat "$F"; exit 0 ;;
/live)
  # 12 Dec 2026: live values for the phone app (read only). age = seconds since the add-on wrote them; an old file = the theme is not drawing now.
  [ -s /tmp/zt_live ] || out "404 Not Found" "ERR no live values"
  M=$(stat -c %Y /tmp/zt_live 2>/dev/null); N=$(date +%s); A=0; [ -n "$M" ] && A=$((N - M)); [ $A -lt 0 ] && A=0
  out "200 OK" "$(cat /tmp/zt_live; echo "age=$A")" ;;
/state)
  S=$(echo "theme=$(cat $Z/theme 2>/dev/null)"; for k in 1 2 3; do [ -f $Z/th/mine$k/theme.txt ] && echo "mine$k=$(sed -n 's/^name //p' $Z/th/mine$k/theme.txt | head -n 1 | tr -d '\r|')|$(sed -n 's/^code //p' $Z/th/mine$k/theme.txt | head -n 1 | tr -cd 'A-Za-z0-9_-')"; done; echo bgt=rounddial,bluedial,web02; [ -f $Z/lang ] && echo lang=th || echo lang=en
      [ -f $Z/factory ] && echo factory=1 || echo factory=0; [ -f $Z/factory ] && [ ! -f $Z/factory.once ] && echo perm=1; [ -f $Z/enable ] && echo enable=1 || echo enable=0; grep -qw on $Z/rearcam 2>/dev/null && echo rc=1 || echo rc=0
      HB=$(cat /tmp/zt_ok 2>/dev/null); echo "hb=${HB##* }"
      M=$(stat -c %Y /tmp/zt_ok 2>/dev/null); N=$(date +%s)
      if [ -n "$M" ]; then echo "drawage=$((N - M))"; fi
      echo "free=$(df -k $Z 2>/dev/null | tail -n 1 | tr -s ' ' | cut -d' ' -f4)"; echo "stop_s=$(cat $Z/stop_s 2>/dev/null)"; echo "sum_s=$(cat $Z/sum_s 2>/dev/null)"; echo "day_s=$(cat $Z/day_s 2>/dev/null)"; echo "nostop=$([ -f $Z/nostopped ] && echo 1 || echo 0)"; echo "reserve=$(cat $Z/reserve 2>/dev/null)"; echo "kml=$(cat $Z/kml 2>/dev/null)"
      [ -f $Z/split_left ] && echo split=left || echo split=right; echo "bgo=$(ls $Z 2>/dev/null | sed -n 's/^bgstyle_//p' | tr '\n' ',')"; [ -f $Z/hzswap ] && echo hz=1; echo "name=$(head -n 1 $Z/name 2>/dev/null)"; echo "tagline=$(head -n 1 $Z/tagline 2>/dev/null)"; echo "pin=$(head -n 1 $Z/pin 2>/dev/null)"; cat $Z/colors 2>/dev/null
      echo "wvideo=$( [ -f $Z/wvideo.bin ] && wc -c < $Z/wvideo.bin | tr -d ' ' || echo 0)"   # 21 Dec 2026
      echo "setcam=$(sed -n 's/^hold=\([0-9]*\) off=\([0-9]*\)$/\1,\2/p' $Z/setcam 2>/dev/null | head -n 1 | grep . || echo 0)"   # 22 Dec 2026
      echo "country=$(grep -qx my $Z/country 2>/dev/null && echo my || echo th)"   # 22 Dec 2026
      [ -f $Z/rearcam ] && { grep -qw frame $Z/rearcam && echo camview=frame || echo camview=full; }   # 22 Dec 2026
      sed -n 's/^\([a-z_]*\)$/fault=\1/p' $Z/faults 2>/dev/null; cat /tmp/zt_lic 2>/dev/null)
  printf 'HTTP/1.0 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: %s\r\n\r\n' "$(printf '%s' "$S" | wc -c)"; printf '%s' "$S"; exit 0 ;;
/|/f/*)
  N=${P#/f/}; [ "$P" = / ] && N=index.html
  case "$N" in ""|.*|*[!A-Za-z0-9_.]*) out "404 Not Found" "ERR" ;; esac
  [ -f "$W/$N" ] || out "404 Not Found" "ERR"
  case "$N" in *.html) T="text/html; charset=utf-8" ;; *.js) T="application/javascript" ;; *.png) T="image/png" ;; *.jpg) T="image/jpeg" ;; *) T="application/octet-stream" ;; esac
  C="max-age=86400"; case "$N" in *.html) C="no-store" ;; esac
  printf 'HTTP/1.0 200 OK\r\nContent-Type: %s\r\nCache-Control: %s\r\nContent-Length: %s\r\n\r\n' "$T" "$C" "$(wc -c < "$W/$N" | tr -d ' ')"; cat "$W/$N"; exit 0 ;;
*) out "404 Not Found" "ERR" ;;
esac

