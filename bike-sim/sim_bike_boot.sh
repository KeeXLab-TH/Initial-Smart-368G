#!/bin/bash
set -e

REPO="/mnt/d/Zontes368GV2/initial-zontes-smart"
ZT="/etc/zt"

echo "[SIM] Preparing real /etc/zt filesystem inside WSL2..."
mkdir -p "$ZT/www" "$ZT/th" "$ZT/fonts" /etc/zt_keep

# Copy real bike scripts (strip CRLF safely)
for f in web.sh; do
  tr -d '\r' < "$REPO/public/bike/$f" > "$ZT/$f"
  chmod 755 "$ZT/$f"
done
for f in web_start.sh wifi.sh zt_start.sh camflip.sh; do
  if [ -f "/mnt/d/Zontes368GV2/zt_work/$f" ]; then
    tr -d '\r' < "/mnt/d/Zontes368GV2/zt_work/$f" > "$ZT/$f"
    chmod 755 "$ZT/$f"
  fi
done

# Symlink themes & fonts so /etc/zt/th and /etc/zt/fonts have all 80 themes & 101 fonts instantly
rm -rf "$ZT/th" "$ZT/fonts"
ln -s "$REPO/public/th" "$ZT/th"
ln -s "$REPO/public/fonts" "$ZT/fonts"

echo "full 1.4.17-smart" > "$ZT/www/zt_ver.txt"
echo "bighex" > "$ZT/theme"
touch "$ZT/enable"
echo "on cam1 t hold clear frame" > "$ZT/rearcam"
cat > /tmp/zt_lic <<'EOF'
id=ZT-FR5X-24XG
lic=unlocked
days=0
hours=0
freeok=0
std=0
rcok=0
cam=1
pkg=PREMIUM
EOF

# Compile ARM64 smart_camd locally in 1 second!
echo "[SIM] Cross-compiling ARM64 smart_camd locally..."
aarch64-linux-gnu-gcc -O2 -Wall -static -s -o "$ZT/smart_camd" "$REPO/smart-cam/smart_camd.c"
cp -f "$ZT/smart_camd" "$REPO/smart-cam/smart_camd"
chmod 755 "$ZT/smart_camd"

cat > "$ZT/smart_cam.conf" <<'EOF'
enable=1
cam=1
hold_ms=1600
fb_punch=0
left_lamp=0011_014_79x55
right_lamp=1189_014_79x55
EOF

# Stop any previous simulator processes
pkill -f "sim_dvr_server.py" 2>/dev/null || true
pkill -f "sim_panel.py" 2>/dev/null || true
pkill -f "sim_inetd.py" 2>/dev/null || true
pkill -f "vnc_bridge.py" 2>/dev/null || true
pkill -f "usr/bin/Launcher" 2>/dev/null || true
pkill -f "smart_camd" 2>/dev/null || true
sleep 0.3

# Start simulated factory /tmp/DVR_Server
nohup setsid python3 "$REPO/bike-sim/sim_dvr_server.py" </dev/null >/tmp/sim_dvr_stdout.log 2>&1 &

# Start telemetry + web control panel (:8088)
nohup setsid python3 "$REPO/bike-sim/sim_panel.py" </dev/null >/tmp/sim_panel_stdout.log 2>&1 &

# Start REAL /etc/zt/web.sh (:8080) + PTY Telnet (:2323 with real echo)
nohup setsid python3 "$REPO/bike-sim/sim_inetd.py" </dev/null >/tmp/sim_inetd_stdout.log 2>&1 &

# Start REAL ARM64 smart_camd binary under qemu-aarch64!
sleep 0.4
nohup setsid qemu-aarch64 "$ZT/smart_camd" </dev/null >/tmp/sim_camd_stdout.log 2>&1 &

# Start 100% REAL Zontes 368G /usr/bin/Launcher (if rootfs extracted) + VNC->MJPEG bridge (:8089)
if [ -x /opt/zontes_rootfs/usr/bin/Launcher ]; then
  echo "[SIM] Booting 100% REAL Zontes 368G /usr/bin/Launcher (ARM64 QEMU VNC :5900 -> :8089)..."
  tr -d '\r' < "$REPO/bike-sim/run_real_launcher.sh" > /tmp/run_real_launcher.sh
  chmod +x /tmp/run_real_launcher.sh
  nohup setsid /tmp/run_real_launcher.sh </dev/null >/tmp/real_launcher.log 2>&1 &
  nohup setsid python3 "$REPO/bike-sim/vnc_bridge.py" </dev/null >/tmp/vnc_bridge.log 2>&1 &
fi

sleep 1.2
ss -ltn 2>/dev/null | grep -E ':(8080|8088|8089|5900|2323)' || true

sleep 0.5
echo "======================================================"
echo "  Zontes 368G ARM64 Bike OS Simulator READY!"
echo "  Control Panel : http://127.0.0.1:8088/"
echo "  Real web.sh   : http://127.0.0.1:8080/state"
echo "  Real Telnet   : 127.0.0.1:2323"
echo "  DVR_Server    : /tmp/DVR_Server (active)"
echo "  ARM64 Daemon  : qemu-aarch64 /etc/zt/smart_camd (running)"
echo "======================================================"
if [ "$1" = "--keep-alive" ]; then
  echo "[SIM] Keeping WSL2 simulator alive (press Ctrl+C or run Stop-Bike-Simulator.bat to stop)..."
  trap 'pkill -f sim_dvr_server.py 2>/dev/null; pkill -f sim_panel.py 2>/dev/null; pkill -f sim_inetd.py 2>/dev/null; pkill -f smart_camd 2>/dev/null; exit 0' INT TERM
  while true; do sleep 30; done
fi
