<#
.SYNOPSIS
  Start Zontes 368G ARM64 Bike OS Simulator in WSL2 (stays alive until stopped).
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/start_bike_sim.ps1
  powershell -ExecutionPolicy Bypass -File scripts/start_bike_sim.ps1 -Stop
#>
param(
  [switch]$Stop,
  [switch]$KeepAlive
)

if ($Stop) {
  wsl -d Ubuntu -u root -- bash -c "pkill -f sim_dvr_server.py 2>/dev/null; pkill -f sim_panel.py 2>/dev/null; pkill -f sim_inetd.py 2>/dev/null; pkill -f vnc_bridge.py 2>/dev/null; pkill -f 'usr/bin/Launcher' 2>/dev/null; pkill -f smart_camd 2>/dev/null; pkill -f sim_bike_boot.sh 2>/dev/null; echo '[SIM] Stopped.'"
  exit 0
}

$arg = if ($KeepAlive) { "--keep-alive" } else { "" }
wsl -d Ubuntu -u root -- bash -c "tr -d '\r' < /mnt/d/Zontes368GV2/initial-zontes-smart/bike-sim/sim_bike_boot.sh > /tmp/sim_bike_boot.sh && bash /tmp/sim_bike_boot.sh $arg"
