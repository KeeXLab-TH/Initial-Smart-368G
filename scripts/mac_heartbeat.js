#!/usr/bin/env node
/**
 * MacBook Air M1 Heartbeat Reporter for Initial Zontes SMART (/compile).
 * Reports online status, LAN/Public IP, Wi-Fi SSID, MAC address, approximate location,
 * CPU/RAM/Disk & uptime to GitHub Release "runner-status" as mac-status.json (no git spam).
 *
 * Run once or every 60s on MacBook Air M1 (requires `gh auth login`):
 *   node scripts/mac_heartbeat.js          # sends once
 *   node scripts/mac_heartbeat.js --loop   # sends every 60 seconds
 */
import os from 'os';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const REPO = 'KeeXLab-TH/Initial-Zontes-SMART';
const TAG = 'runner-status';
const OUT_FILE = path.join(os.tmpdir(), 'mac-status.json');
const INTERVAL_MS = 60 * 1000;

function sh(cmd) {
  try { return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return ''; }
}

function getNetworkInfo() {
  const ifaces = os.networkInterfaces();
  let lanIp = '';
  let mac = '';
  for (const name of ['en0', 'en1', ...Object.keys(ifaces)]) {
    const list = ifaces[name] || [];
    const v4 = list.find((x) => x.family === 'IPv4' && !x.internal);
    if (v4) {
      lanIp = v4.address;
      mac = v4.mac || '';
      break;
    }
  }
  const wifi =
    sh("/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport -I | awk '/ SSID/ {print substr($0, index($0, $2))}'") ||
    sh('networksetup -getairportnetwork en0 | sed "s/Current Wi-Fi Network: //"') ||
    'N/A';

  let publicIp = '';
  let city = '';
  let country = '';
  let isp = '';
  try {
    const raw = sh('curl -fsS --max-time 4 https://ipinfo.io/json');
    if (raw) {
      const info = JSON.parse(raw);
      publicIp = info.ip || '';
      city = info.city || '';
      country = info.country || '';
      isp = info.org || '';
    }
  } catch {}

  return { lanIp, mac, wifi, publicIp, location: [city, country].filter(Boolean).join(', '), isp };
}

function collectStatus() {
  const net = getNetworkInfo();
  const totalRamGb = (os.totalmem() / (1024 ** 3)).toFixed(1);
  const freeRamGb = (os.freemem() / (1024 ** 3)).toFixed(1);
  const diskFree = sh("df -h / | awk 'NR==2 {print $4}'");
  const diskPct = sh("df -h / | awk 'NR==2 {print $5}'");
  const chip = sh('sysctl -n machdep.cpu.brand_string') || os.arch();
  const loadAvg = os.loadavg()[0].toFixed(2);
  const pingMs = sh("ping -c 1 -W 2000 api.github.com | awk -F'time=' 'NR==2 {print $2}'") || '';

  return {
    host: os.hostname(),
    chip,
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    uptimeSec: Math.floor(os.uptime()),
    load1m: loadAvg,
    ram: `${freeRamGb} / ${totalRamGb} GB ว่าง`,
    diskFree: diskFree ? `${diskFree} ว่าง (ใช้ ${diskPct})` : 'N/A',
    pingGithub: pingMs || 'N/A',
    ...net,
    updatedAt: new Date().toISOString(),
  };
}

function publish(status) {
  const jsonText = JSON.stringify(status, null, 2) + '\n';
  fs.writeFileSync(OUT_FILE, jsonText, 'utf8');
  const exists = sh(`gh release view ${TAG} -R ${REPO} --json tagName`);
  if (!exists) {
    sh(`gh release create ${TAG} "${OUT_FILE}" -R ${REPO} --title "MacBook Runner Status" --notes-file "${OUT_FILE}" --prerelease`);
  } else {
    sh(`gh release edit ${TAG} -R ${REPO} --notes-file "${OUT_FILE}"`);
    sh(`gh release upload ${TAG} "${OUT_FILE}" -R ${REPO} --clobber`);
  }
  console.log(`[${new Date().toLocaleTimeString()}] Sent status: ${status.host} (${status.lanIp || '-'} | ${status.wifi} | ${status.location || '-'})`);
}

function tick() {
  try {
    publish(collectStatus());
  } catch (e) {
    console.error('Heartbeat error:', e.message);
  }
}

tick();
if (process.argv.includes('--loop')) {
  console.log(`MacBook Heartbeat running every ${INTERVAL_MS / 1000}s...`);
  setInterval(tick, INTERVAL_MS);
}
