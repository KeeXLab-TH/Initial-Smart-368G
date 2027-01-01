@echo off
title Zontes 368G ARM64 Bike OS Simulator - START
cd /d "%~dp0"
echo Starting Zontes 368G ARM64 Bike OS Simulator...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start_bike_sim.ps1"
if errorlevel 1 (
  echo.
  echo [ERROR] Failed to start simulator.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:8088/"
echo.
echo Opened http://127.0.0.1:8088/ — You can close this window anytime.
timeout /t 4 >nul
