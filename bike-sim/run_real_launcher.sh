#!/bin/bash
R=/opt/zontes_rootfs
mkdir -p "$R/tmp" "$R/proc" "$R/dev" "$R/media/emmc"
export LD_LIBRARY_PATH="$R/usr/local/Qt_5.12.5/lib:$R/usr/lib/cedarx:$R/usr/lib:$R/lib"
export QT_QPA_PLATFORM_PLUGIN_PATH="$R/usr/local/Qt_5.12.5/plugins"
export QT_QPA_FONTDIR="$R/usr/local/Qt_5.12.5/fonts"
export QT_QPA_PLATFORM="vnc:size=1280x720:port=5900"
export QT_OPENGL=software
export XDG_RUNTIME_DIR=/tmp
while true; do
  qemu-aarch64 -L "$R" "$R/usr/bin/Launcher"
  sleep 1
done
