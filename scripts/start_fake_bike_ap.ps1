param(
  [string]$Ssid = "ZT_5258656bn",
  [string]$Password = "12345678",
  [switch]$Hotspot,
  [switch]$Telnet
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeScript = Join-Path $scriptDir "fake_bike_ap.js"

$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Host ""
Write-Host "=== Initial Zontes SMART · Fake Bike AP Launcher ===" -ForegroundColor Cyan
Write-Host "Admin Rights : $isAdmin" -ForegroundColor $(if ($isAdmin) { "Green" } else { "Yellow" })
if (-not $isAdmin) {
  Write-Host "Tip: Run PowerShell as Administrator to bind IP 192.168.3.1 & Telnet port 23." -ForegroundColor Yellow
} else {
  # Open Windows Firewall on Public/Private for phone -> PC connections on 8080 & 23
  netsh advfirewall firewall delete rule name="ZontesFakeBike8080" 2>$null | Out-Null
  netsh advfirewall firewall add rule name="ZontesFakeBike8080" dir=in action=allow protocol=TCP localport=8080 profile=any | Out-Null
  netsh advfirewall firewall delete rule name="ZontesFakeBike23" 2>$null | Out-Null
  netsh advfirewall firewall add rule name="ZontesFakeBike23" dir=in action=allow protocol=TCP localport=23 profile=any | Out-Null
  Write-Host "Firewall     : Opened TCP 8080 & 23 (Any Profile)" -ForegroundColor Green
}

$nodeArgs = @($nodeScript, "--ssid", $Ssid, "--pass", $Password)
if ($Hotspot) { $nodeArgs += "--hotspot" }
if ($Telnet) { $nodeArgs += "--telnet" }

Write-Host "Starting: node $($nodeArgs -join ' ')" -ForegroundColor Gray
& node @nodeArgs
