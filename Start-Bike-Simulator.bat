@echo off
title Zontes 368G ARM64 Bike OS Simulator (RUNNING)
cd /d "%~dp0"
echo Starting Zontes 368G ARM64 Bike OS Simulator...
start "" cmd /c "timeout /t 3 >nul & start http://127.0.0.1:8088/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_bike_sim.ps1" -KeepAlive
