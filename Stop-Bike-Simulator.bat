@echo off
title Zontes 368G ARM64 Bike OS Simulator - STOP
cd /d "%~dp0"
echo Stopping Zontes 368G ARM64 Bike OS Simulator...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_bike_sim.ps1" -Stop
echo.
echo Stopped cleanly!
timeout /t 3 >nul
