#!/usr/bin/env python3
"""
Zontes 368G ARM64 Bike OS Simulator - Full Boot & Live 1280x720 TFT Display (:8088)
- Simulates complete Zontes 368G Key-ON -> Kernel/zt_start.sh Boot -> WELCOME -> RIDE -> STOP -> SUMMARY -> DAY -> FACTORY
- Reads real /etc/zt/theme, /etc/zt/factory, /etc/zt/name, /etc/zt/tagline, /etc/zt/th, /etc/zt/fonts
- Watches /tmp/zt_reload just like zt_theme.so
- Driven live by /tmp/zt_live + REAL ARM64 smart_camd (qemu-aarch64) -> /tmp/DVR_Server
"""
import json
import mimetypes
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

REPO = "/mnt/d/Zontes368GV2/initial-zontes-smart"
PUBLIC_DIR = os.path.join(REPO, "public")
ZT_DIR = "/etc/zt"
LIVE_PATH = "/tmp/zt_live"
OK_PATH = "/tmp/zt_ok"
RELOAD_PATH = "/tmp/zt_reload"
DVR_STATE_PATH = "/tmp/sim_dvr_state"
DVR_LOG_PATH = "/tmp/sim_dvr.log"
CAMD_LOG_PATH = "/tmp/smart_camd.log"
WEB_LOG_PATH = "/etc/zt/web.log"
THEME_PATH = "/etc/zt/theme"
FACTORY_PATH = "/etc/zt/factory"
NAME_PATH = "/etc/zt/name"
TAG_PATH = "/etc/zt/tagline"
OS_LOG_PATH = "/tmp/sim_os.log"

sim = {
    "power": "on",      # off | boot | welcome | on | summary
    "screen": "ride",   # ride | stop | welcome | summary | day | factory
    "boot_step": "",
    "boot_pct": 100,
    "turn": "off",      # off | left | right | hazard
    "spd": 68,
    "rpm": 5200,
    "batt": 13.8,
    "fuel_b": 4,
    "mode": "T",
    "cam_mode": "frame",
    "blink": False,
}


def os_log(msg):
    ts = time.strftime("%H:%M:%S")
    with open(OS_LOG_PATH, "a") as f:
        f.write(f"[{ts}] {msg}\n")


def read_text(path, default=""):
    try:
        with open(path, "r", errors="ignore") as f:
            return f.read().strip()
    except Exception:
        return default


def read_kv(path):
    out = {}
    if not os.path.exists(path):
        return out
    with open(path, "r", errors="ignore") as f:
        for ln in f:
            if "=" in ln:
                k, v = ln.strip().split("=", 1)
                out[k] = v
    return out


def read_tail(path, n=18):
    if not os.path.exists(path):
        return ""
    with open(path, "r", errors="ignore") as f:
        lines = f.readlines()
    return "".join(lines[-n:])


def run_boot_sequence():
    sim["power"] = "boot"
    sim["turn"] = "off"
    sim["boot_pct"] = 10
    sim["boot_step"] = "Booting Linux 4.9.170 #456 aarch64 (kunos)..."
    os_log("KEY-ON: Linux 4.9.170 aarch64 boot started")
    time.sleep(0.8)

    sim["boot_pct"] = 35
    sim["boot_step"] = "Mounting /etc/zt & /media/emmc · Checking /etc/zt/bootfail (0/3)..."
    os_log("zt_start.sh: enable=1 bootfail=0/3 -> LD_PRELOAD=/etc/zt/zt_theme.so Launcher")
    time.sleep(0.8)

    sim["boot_pct"] = 65
    sim["boot_step"] = "Starting /usr/bin/DVR (/tmp/DVR_Server) & smart_camd (ARM64)..."
    os_log("start_dvr.sh: /tmp/DVR_Server ready · smart_camd active")
    time.sleep(0.7)

    sim["boot_pct"] = 90
    sim["boot_step"] = "Starting wifi.sh (ZT_e08f210987be_3) & web_start.sh (:8080)..."
    os_log("web_start.sh: port 8080 listening · heartbeat alive")
    time.sleep(0.6)

    if os.path.exists(FACTORY_PATH):
        sim["power"] = "on"
        sim["screen"] = "factory"
        os_log("Launcher: /etc/zt/factory present -> Zontes OEM Factory Screen")
        return

    sim["power"] = "welcome"
    sim["screen"] = "welcome"
    sim["boot_pct"] = 100
    os_log(f"Launcher: WELCOME screen (theme={read_text(THEME_PATH, 'bighex')})")
    time.sleep(2.4)

    if sim["power"] == "welcome":
        sim["power"] = "on"
        sim["screen"] = "ride"
        os_log("Launcher: entered RIDE screen (heartbeat=alive)")


def trigger_key_off():
    os_log("KEY-OFF: showing Trip Summary then shutting down TFT...")
    sim["turn"] = "off"
    sim["power"] = "summary"
    sim["screen"] = "summary"
    time.sleep(2.2)
    if sim["power"] == "summary":
        sim["power"] = "off"
        os_log("TFT screen powered OFF (Key-OFF)")


def telemetry_loop():
    last_reload_mtime = 0
    while True:
        # Watch /tmp/zt_reload just like zt_theme.so
        if os.path.exists(RELOAD_PATH):
            try:
                mt = os.path.getmtime(RELOAD_PATH)
                if mt != last_reload_mtime:
                    last_reload_mtime = mt
                    th = read_text(THEME_PATH, "bighex")
                    fac = os.path.exists(FACTORY_PATH)
                    os_log(f"live reload: theme={th} factory={1 if fac else 0}")
                    if sim["power"] == "on":
                        sim["screen"] = "factory" if fac else "ride"
            except Exception:
                pass

        sim["blink"] = not sim["blink"]
        lamps = ["0011_235_68x55_0", "0018_575_61x58_2", "0503_669_106x41_0"]
        if sim["power"] == "on" and sim["blink"]:
            if sim["turn"] in ("left", "hazard"):
                lamps.insert(0, "0011_014_79x55_0")
            if sim["turn"] in ("right", "hazard"):
                lamps.insert(0, "1189_014_79x55_0")

        now = time.localtime()
        fuel_l = round((sim["fuel_b"] / 6.0) * 17.0, 1)
        body = (
            f"live=1\nmodel=TH\nrun={1 if (sim['power'] == 'on' and sim['spd'] > 0) else 0}\n"
            f"spd={sim['spd']}\nrpm={sim['rpm']}\n"
            f"hh={now.tm_hour:02d}\nmm={now.tm_min:02d}\n"
            f"trip_a=57.9\ntrip_b=66.6\nodo=4363\nfuel_l={fuel_l}\nrange={int(fuel_l * 29.4)}\nkml=29.4\n"
            f"batt={sim['batt']:.1f}\ntyf=34.7\ntyf_bad=0\ntyf_c=35\ntyr=35.1\ntyr_bad=0\ntyr_c=38\n"
            f"fuel_b={sim['fuel_b']}\nmode={sim['mode']}\nbeam=0\nfaults=0\n"
            f"lamps={','.join(lamps)},\nlampn={len(lamps)}\n"
        )
        with open(LIVE_PATH + ".tmp", "w") as f:
            f.write(body)
        os.replace(LIVE_PATH + ".tmp", LIVE_PATH)
        with open(OK_PATH, "w") as f:
            f.write(f"{time.monotonic():.1f} alive\n")
        time.sleep(0.35)


HTML = r"""<!doctype html>
<html lang="th"><head><meta charset="utf-8"><title>Zontes 368G Full Bike OS Simulator (ARM64)</title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,sans-serif;background:#070c17;color:#e2e8f0;margin:0;padding:16px}
.wrap{max-width:1280px;margin:0 auto}
.top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px}
h1{margin:0;color:#38bdf8;font-size:19px}
.sub{color:#94a3b8;font-size:12px}
.tft-shell{background:#020617;border:3px solid #1e293b;border-radius:20px;padding:10px;box-shadow:0 20px 60px rgba(0,0,0,.65);margin-bottom:14px}
.tft-wrap{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden}
#tft{width:100%;height:100%;display:block}
.grid{display:grid;grid-template-columns:1.3fr 1fr;gap:14px}
@media(max-width:960px){.grid{grid-template-columns:1fr}}
.card{background:#0f172a;border:1px solid #1e293b;border-radius:14px;padding:14px}
.row{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin:7px 0}
button,select{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:9px;padding:7px 12px;cursor:pointer;font-weight:600;font-size:12.5px}
button:hover{border-color:#38bdf8}
button.on{background:#0284c7;border-color:#38bdf8;color:#fff}
button.ok{background:#16a34a;border-color:#4ade80;color:#fff}
button.warn{background:#ea580c;border-color:#fb923c;color:#fff}
button.danger{background:#b91c1c;border-color:#f87171;color:#fff}
.badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700}
.cam-on{background:#16a34a;color:#fff}.cam-off{background:#334155;color:#cbd5e1}
.sliders{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
.sl label{display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;margin-bottom:2px}
.sl input{width:100%;accent-color:#38bdf8}
pre{background:#020617;border:1px solid #1e293b;border-radius:10px;padding:8px;font-size:11px;overflow:auto;max-height:115px;margin:5px 0 0;color:#7dd3fc}
</style></head><body><div class="wrap">
  <div class="top">
    <div>
      <h1>Zontes 368G · Full Bike OS &amp; 1280×720 TFT Simulator (ARM64 Linux)</h1>
      <div class="sub">Real <code>/etc/zt/web.sh</code> (:8080) · Real PTY Telnet (:2323) · Real <code>/tmp/DVR_Server</code> · Real ARM64 <code>smart_camd</code> (QEMU)</div>
    </div>
    <div style="display:flex;gap:8px;align-items:center">
      <span style="font-size:13px;color:#94a3b8">สถานะ: <b id="pwr-lbl" style="color:#38bdf8">ON</b> · ธีม: <b id="theme-lbl" style="color:#fff">-</b></span>
      <span id="cam-badge" class="badge cam-off">DVR: CLOSED</span>
    </div>
  </div>

  <div class="tft-shell">
    <div class="tft-wrap">
      <canvas id="tft" width="1280" height="720"></canvas>
    </div>
  </div>

  <div class="grid">
    <div class="card">
      <div class="row">
        <button class="ok" onclick="sendAction('key_on')">🔑 บิดกุญแจเปิด (Boot ใหม่)</button>
        <button class="danger" onclick="sendAction('key_off')">⏻ ดับกุญแจ (Key-OFF)</button>
        <button onclick="setScreen('welcome')" id="sc-welcome">WELCOME</button>
        <button onclick="setScreen('ride')" id="sc-ride">RIDE</button>
        <button onclick="setScreen('stop')" id="sc-stop">STOP</button>
        <button onclick="setScreen('summary')" id="sc-summary">SUMMARY</button>
        <button onclick="setScreen('day')" id="sc-day">DAY</button>
        <button onclick="setScreen('factory')" id="sc-factory">FACTORY</button>
      </div>
      <div class="row">
        <button id="b-left" onclick="setTurn('left')">⬅ ไฟเลี้ยวซ้าย</button>
        <button id="b-off" onclick="setTurn('off')">ปิดไฟเลี้ยว</button>
        <button id="b-right" onclick="setTurn('right')">ไฟเลี้ยวขวา ➡</button>
        <button id="b-hazard" onclick="setTurn('hazard')">⚠ ไฟฉุกเฉิน</button>
        <button id="b-cam-frame" onclick="setCamMode('frame')">กล้อง: กรอบกลาง</button>
        <button id="b-cam-full" onclick="setCamMode('full')">กล้อง: เต็มจอ</button>
      </div>
      <div class="row">
        <span style="font-size:12px;color:#94a3b8">ธีม (Real <code>web.sh</code>):</span>
        <select id="theme-sel" onchange="setTheme(this.value)"></select>
        <button id="b-mode-t" onclick="setMode('T')">TOUR</button>
        <button id="b-mode-s" onclick="setMode('S')">SPORT</button>
        <button onclick="toggleDemo()" id="b-demo">▶ วิ่งอัตโนมัติ</button>
      </div>
      <div class="sliders">
        <div class="sl"><label><span>ความเร็ว</span><b id="v-spd">68 km/h</b></label><input id="s-spd" type="range" min="0" max="180" value="68" oninput="pushTelemetry()"></div>
        <div class="sl"><label><span>รอบเครื่อง</span><b id="v-rpm">5200 rpm</b></label><input id="s-rpm" type="range" min="0" max="11000" step="50" value="5200" oninput="pushTelemetry()"></div>
        <div class="sl"><label><span>ขีดน้ำมัน</span><b id="v-fuel">4 / 6</b></label><input id="s-fuel" type="range" min="0" max="6" value="4" oninput="pushTelemetry()"></div>
        <div class="sl"><label><span>แบตเตอรี่</span><b id="v-batt">13.8 V</b></label><input id="s-batt" type="range" min="110" max="148" value="138" oninput="pushTelemetry()"></div>
      </div>
    </div>

    <div class="card">
      <div style="font-weight:700;font-size:12.5px">Bike OS / Boot / Live Reload Log</div><pre id="oslog"></pre>
      <div style="font-weight:700;font-size:12.5px;margin-top:7px">DVR_Server + ARM64 smart_camd Log</div><pre id="dvrlog"></pre>
    </div>
  </div>
</div>

<script>
const cvs = document.getElementById('tft');
const ctx = cvs.getContext('2d');
let themesExact = {};
let imgCache = new Map();
let state = { power: 'on', screen: 'ride', boot_step: '', boot_pct: 100, theme: 'bighex', name: 'Thanapoom', tagline: 'Excellent of Mechatronics', turn: 'off', blink: false, spd: 68, rpm: 5200, fuel_b: 4, batt: 13.8, mode: 'T', cam_mode: 'frame', dvr: { open: '0', cam: '1', last_hex: '' } };
let demoOn = false, demoT = 0;

function loadImg(url) {
  if (imgCache.has(url)) return imgCache.get(url);
  const im = new Image();
  im.src = url;
  imgCache.set(url, im);
  return im;
}

async function init() {
  try {
    themesExact = await (await fetch('/themes_exact.json')).json();
    const sel = document.getElementById('theme-sel');
    const keys = Object.keys(themesExact).filter(k => !/_(g|o|p|l|r|dawn|dusk|night|th)$/.test(k)).sort();
    for (const k of keys) {
      const o = document.createElement('option');
      o.value = k; o.textContent = k;
      sel.appendChild(o);
    }
  } catch (e) { console.error(e); }
  poll();
  setInterval(poll, 300);
  requestAnimationFrame(drawLoop);
}

async function sendAction(a) { await fetch('/api/ctrl?action=' + a, { method: 'POST' }); poll(); }
async function setScreen(s) { await fetch('/api/ctrl?screen=' + s, { method: 'POST' }); poll(); }
async function setTurn(t) { await fetch('/api/ctrl?turn=' + t, { method: 'POST' }); poll(); }
async function setMode(m) { await fetch('/api/ctrl?mode=' + m, { method: 'POST' }); poll(); }
async function setCamMode(m) { await fetch('/api/ctrl?cam_mode=' + m, { method: 'POST' }); poll(); }
async function setTheme(th) { await fetch('http://127.0.0.1:8080/set?theme=' + encodeURIComponent(th), { method: 'POST' }); poll(); }
function toggleDemo() {
  demoOn = !demoOn;
  document.getElementById('b-demo').className = demoOn ? 'on' : '';
  document.getElementById('b-demo').textContent = demoOn ? '⏸ หยุดวิ่งอัตโนมัติ' : '▶ วิ่งอัตโนมัติ';
}

let pushTm = null;
function pushTelemetry() {
  const spd = +document.getElementById('s-spd').value;
  const rpm = +document.getElementById('s-rpm').value;
  const fuel = +document.getElementById('s-fuel').value;
  const batt = (+document.getElementById('s-batt').value / 10).toFixed(1);
  document.getElementById('v-spd').textContent = spd + ' km/h';
  document.getElementById('v-rpm').textContent = rpm + ' rpm';
  document.getElementById('v-fuel').textContent = fuel + ' / 6';
  document.getElementById('v-batt').textContent = batt + ' V';
  clearTimeout(pushTm);
  pushTm = setTimeout(() => fetch(`/api/ctrl?spd=${spd}&rpm=${rpm}&fuel_b=${fuel}&batt=${batt}`, { method: 'POST' }), 60);
}

async function poll() {
  try {
    const d = await (await fetch('/api/status')).json();
    state = { ...state, ...d };
    document.getElementById('pwr-lbl').textContent = (d.power || 'on').toUpperCase();
    document.getElementById('theme-lbl').textContent = d.theme || 'bighex';
    const sel = document.getElementById('theme-sel');
    if (sel.value !== d.theme && d.theme) sel.value = d.theme;
    const badge = document.getElementById('cam-badge');
    const isOpen = d.dvr && d.dvr.open === '1';
    badge.textContent = isOpen ? `DVR: REAR OPEN (${d.dvr.last_hex})` : 'DVR: CLOSED';
    badge.className = 'badge ' + (isOpen ? 'cam-on' : 'cam-off');
    for (const k of ['left','off','right','hazard']) document.getElementById('b-'+k).className = d.turn === k ? (k==='hazard'?'warn':'on') : '';
    for (const k of ['welcome','ride','stop','summary','day','factory']) document.getElementById('sc-'+k).className = d.screen === k ? 'on' : '';
    document.getElementById('b-mode-t').className = d.mode === 'T' ? 'on' : '';
    document.getElementById('b-mode-s').className = d.mode === 'S' ? 'warn' : '';
    document.getElementById('b-cam-frame').className = d.cam_mode === 'frame' ? 'on' : '';
    document.getElementById('b-cam-full').className = d.cam_mode === 'full' ? 'on' : '';
    document.getElementById('oslog').textContent = (d.os_log || '') + '\n--- web.log ---\n' + (d.web_log || '');
    document.getElementById('dvrlog').textContent = (d.dvr_log || '') + '\n--- smart_camd (ARM64) ---\n' + (d.cam_log || '');
  } catch {}
}

function drawBootScreen(tSec) {
  const g = ctx.createRadialGradient(640, 340, 40, 640, 360, 620);
  g.addColorStop(0, '#0f172a'); g.addColorStop(1, '#020617');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);

  // Pulsing ring + ZONTES 368G emblem
  const pulse = 0.5 + 0.5 * Math.sin(tSec * 4);
  ctx.strokeStyle = `rgba(56,189,248,${0.35 + pulse * 0.45})`;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(640, 290, 92, 0, Math.PI * 2); ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(640, 290, 108, tSec * 2.6, tSec * 2.6 + Math.PI * 0.9); ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.font = '800 54px system-ui';
  ctx.fillText('ZONTES', 640, 295);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 22px system-ui';
  ctx.fillText('368G · INITIAL ZONTES SMART OS', 640, 332);

  // Progress bar
  const pct = Math.max(0, Math.min(100, state.boot_pct || 0));
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.roundRect(340, 465, 600, 12, 6); ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.roundRect(340, 465, (600 * pct) / 100, 12, 6); ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 18px ui-monospace, monospace';
  ctx.fillText(state.boot_step || 'Booting...', 640, 515);
  ctx.fillStyle = '#475569';
  ctx.font = '500 14px ui-monospace, monospace';
  ctx.fillText('Linux kunos 4.9.170 #456 SMP PREEMPT aarch64 · /dev/fb0 1280x720', 640, 680);
  ctx.textAlign = 'left';
}

function drawRearCameraOverlay(tSec) {
  const isFull = state.cam_mode === 'full';
  const x = isFull ? 0 : 154, y = isFull ? 0 : 86, w = isFull ? 1280 : 972, h = isFull ? 720 : 548;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, isFull ? 0 : 18); ctx.clip();
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#0f172a'); grad.addColorStop(0.38, '#1e293b');
  grad.addColorStop(0.40, '#1f2937'); grad.addColorStop(1, '#0b0f19');
  ctx.fillStyle = grad; ctx.fillRect(x, y, w, h);

  const hy = y + h * 0.40, cx = x + w * 0.5;
  ctx.fillStyle = '#18202c';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.08, hy); ctx.lineTo(cx + w * 0.08, hy);
  ctx.lineTo(x + w * 0.92, y + h); ctx.lineTo(x + w * 0.08, y + h);
  ctx.closePath(); ctx.fill();

  const speedFactor = Math.max(0.4, (state.spd || 40) / 35);
  const phase = (tSec * speedFactor) % 1;
  ctx.strokeStyle = 'rgba(250,204,21,0.85)'; ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const p0 = (i + phase) / 6, p1 = Math.min(1, p0 + 0.07);
    const y0 = hy + Math.pow(p0, 2.2) * (y + h - hy);
    const y1 = hy + Math.pow(p1, 2.2) * (y + h - hy);
    ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y1); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(34,197,94,0.85)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.28, y + h * 0.92); ctx.lineTo(cx - w * 0.14, y + h * 0.56);
  ctx.moveTo(cx + w * 0.28, y + h * 0.92); ctx.lineTo(cx + w * 0.14, y + h * 0.56);
  ctx.stroke();

  ctx.fillStyle = 'rgba(2,6,23,0.72)'; ctx.fillRect(x, y, w, 44);
  ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x + 22, y + 22, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc'; ctx.font = '700 17px system-ui';
  ctx.fillText(`REAR CAMERA LIVE · DVR_Server (${state.dvr?.last_hex || '55 AA 11 01'})`, x + 38, y + 28);
  ctx.fillStyle = '#38bdf8'; ctx.textAlign = 'right';
  ctx.fillText(`${state.spd} km/h · smart_camd ARM64`, x + w - 18, y + 28);
  ctx.textAlign = 'left';
  ctx.restore();
  if (!isFull) {
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke();
  }
}

function drawLoop(ms) {
  const tSec = ms / 1000;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 720);

  if (state.power === 'off') {
    ctx.fillStyle = '#334155'; ctx.textAlign = 'center';
    ctx.font = '600 22px system-ui';
    ctx.fillText('KEY OFF · กด "🔑 บิดกุญแจเปิด" เพื่อบูตจอรถ', 640, 365);
    ctx.textAlign = 'left';
    requestAnimationFrame(drawLoop);
    return;
  }

  if (state.power === 'boot') {
    drawBootScreen(tSec);
    requestAnimationFrame(drawLoop);
    return;
  }

  if (demoOn && state.power === 'on') {
    demoT += 0.04;
    const sp = Math.round(70 + Math.sin(demoT) * 55);
    const rp = Math.round(1800 + sp * 60);
    state.spd = sp; state.rpm = rp;
    document.getElementById('s-spd').value = sp;
    document.getElementById('s-rpm').value = rp;
    document.getElementById('v-spd').textContent = sp + ' km/h';
    document.getElementById('v-rpm').textContent = rp + ' rpm';
  }

  const th = state.theme || 'bighex';
  const suf = state.mode === 'S' ? 's' : 't';
  const sc = state.screen || 'ride';

  if (sc === 'factory') {
    const im = loadImg('/th/factory_adv/ride_t.png');
    if (im.complete && im.naturalWidth > 0) ctx.drawImage(im, 0, 0, 1280, 720);
  } else {
    const fileMap = { welcome: `welc_${suf}.png`, ride: `ride_${suf}.png`, stop: `stop_${suf}.png`, summary: `sum_${suf}.png`, day: `day_${suf}.png` };
    const candidates = [`/th/${th}/${fileMap[sc] || 'ride_t.png'}`, `/th/${th}/ride_${suf}.png`, `/th/${th}/bg_${suf}.png`];
    let drawn = false;
    for (const u of candidates) {
      const im = loadImg(u);
      if (im.complete && im.naturalWidth > 0) { ctx.drawImage(im, 0, 0, 1280, 720); drawn = true; break; }
    }
    if (!drawn) {
      ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, 1280, 720);
    }

    if (sc === 'welcome') {
      ctx.fillStyle = 'rgba(2,6,23,0.45)'; ctx.beginPath(); ctx.roundRect(340, 260, 600, 190, 24); ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#38bdf8'; ctx.font = '700 24px system-ui';
      ctx.fillText('WELCOME', 640, 318);
      ctx.fillStyle = '#fff'; ctx.font = '800 52px system-ui';
      ctx.fillText(state.name || 'Thanapoom', 640, 378);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '500 22px system-ui';
      ctx.fillText(state.tagline || 'Excellent of Mechatronics', 640, 420);
      ctx.textAlign = 'left';
    } else if (sc === 'ride' || sc === 'stop') {
      const cfg = themesExact[th] || {};
      const vals = {
        spd: String(sc === 'stop' ? 0 : state.spd), spdlz: (sc === 'stop' ? 0 : state.spd) < 10 ? '00' : state.spd < 100 ? '0' : '',
        rpm: String(sc === 'stop' ? 1350 : state.rpm), rpmk: ((sc === 'stop' ? 1350 : state.rpm) / 1000).toFixed(1),
        batt: Number(state.batt).toFixed(1), fuel: ((state.fuel_b / 6) * 17).toFixed(1),
        range: String(Math.round((state.fuel_b / 6) * 17 * 29.4)), eco: '29.4',
        cool: '82', amb: '29', tyf: '34.7', tyr: '35.1', odo: '4363', trip: '57.9',
        clock: new Date().toTimeString().slice(0, 5), MODE: state.mode === 'S' ? 'SPORT' : 'TOUR',
      };
      if (Array.isArray(cfg.fields) && cfg.fields.length) {
        for (const f of cfg.fields) {
          if (f.scr && f.scr !== sc) continue;
          let txt = (f.fmt || f.key || '').replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
          if (!txt || txt.includes('{')) continue;
          ctx.save();
          ctx.font = `700 ${f.sz || 28}px system-ui, sans-serif`;
          ctx.fillStyle = f.col || '#ffffff';
          ctx.textAlign = f.al === 1 ? 'center' : f.al === 2 ? 'right' : 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(txt, f.x || 0, f.y || 0);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = 'rgba(2,6,23,0.45)'; ctx.beginPath(); ctx.roundRect(515, 285, 250, 140, 20); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.font = '800 84px system-ui'; ctx.fillText(vals.spd, 640, 385);
        ctx.font = '600 18px system-ui'; ctx.fillStyle = '#94a3b8'; ctx.fillText(`km/h · ${vals.rpm} RPM`, 640, 412);
        ctx.textAlign = 'left';
      }
    }
  }

  if (state.dvr && state.dvr.open === '1' && state.power === 'on') {
    drawRearCameraOverlay(tSec);
  }

  if (state.power === 'on' && state.blink) {
    ctx.fillStyle = '#22c55e';
    if (state.turn === 'left' || state.turn === 'hazard') {
      ctx.beginPath();
      ctx.moveTo(22, 42); ctx.lineTo(62, 18); ctx.lineTo(62, 32); ctx.lineTo(90, 32);
      ctx.lineTo(90, 52); ctx.lineTo(62, 52); ctx.lineTo(62, 66); ctx.closePath(); ctx.fill();
    }
    if (state.turn === 'right' || state.turn === 'hazard') {
      ctx.beginPath();
      ctx.moveTo(1258, 42); ctx.lineTo(1218, 18); ctx.lineTo(1218, 32); ctx.lineTo(1190, 32);
      ctx.lineTo(1190, 52); ctx.lineTo(1218, 52); ctx.lineTo(1218, 66); ctx.closePath(); ctx.fill();
    }
  }

  requestAnimationFrame(drawLoop);
}

init();
</script></body></html>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def serve_file(self, abs_path):
        if not os.path.isfile(abs_path):
            self.send_response(404)
            self.end_headers()
            return
        ctype, _ = mimetypes.guess_type(abs_path)
        with open(abs_path, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Cache-Control", "public, max-age=3600")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        u = urlparse(self.path)
        p = u.path
        if p == "/api/status":
            payload = json.dumps({
                "power": sim["power"],
                "screen": sim["screen"],
                "boot_step": sim["boot_step"],
                "boot_pct": sim["boot_pct"],
                "theme": read_text(THEME_PATH, "bighex"),
                "name": read_text(NAME_PATH, "Thanapoom"),
                "tagline": read_text(TAG_PATH, "Excellent of Mechatronics"),
                "turn": sim["turn"],
                "blink": sim["blink"],
                "spd": sim["spd"],
                "rpm": sim["rpm"],
                "fuel_b": sim["fuel_b"],
                "batt": sim["batt"],
                "mode": sim["mode"],
                "cam_mode": sim["cam_mode"],
                "dvr": read_kv(DVR_STATE_PATH),
                "dvr_log": read_tail(DVR_LOG_PATH, 10),
                "cam_log": read_tail(CAMD_LOG_PATH, 10),
                "web_log": read_tail(WEB_LOG_PATH, 8),
                "os_log": read_tail(OS_LOG_PATH, 10),
            }).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(payload)
            return
        if p == "/themes_exact.json":
            return self.serve_file(os.path.join(PUBLIC_DIR, "themes_exact.json"))
        if p.startswith("/th/"):
            rel = os.path.normpath(p[4:]).lstrip("/\\")
            return self.serve_file(os.path.join(ZT_DIR, "th", rel))
        if p.startswith("/fonts/"):
            rel = os.path.normpath(p[7:]).lstrip("/\\")
            return self.serve_file(os.path.join(ZT_DIR, "fonts", rel))
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(HTML.encode())

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == "/api/ctrl":
            q = parse_qs(u.query)
            if "action" in q:
                a = q["action"][0]
                if a == "key_on":
                    threading.Thread(target=run_boot_sequence, daemon=True).start()
                elif a == "key_off":
                    threading.Thread(target=trigger_key_off, daemon=True).start()
            if "screen" in q and q["screen"][0] in ("welcome", "ride", "stop", "summary", "day", "factory"):
                sim["power"] = "on"
                sim["screen"] = q["screen"][0]
            if "turn" in q and q["turn"][0] in ("off", "left", "right", "hazard"):
                sim["turn"] = q["turn"][0]
            if "mode" in q and q["mode"][0] in ("T", "S"):
                sim["mode"] = q["mode"][0]
            if "cam_mode" in q and q["cam_mode"][0] in ("frame", "full"):
                sim["cam_mode"] = q["cam_mode"][0]
            if "spd" in q:
                sim["spd"] = max(0, min(180, int(q["spd"][0])))
            if "rpm" in q:
                sim["rpm"] = max(0, min(11000, int(q["rpm"][0])))
            if "fuel_b" in q:
                sim["fuel_b"] = max(0, min(6, int(q["fuel_b"][0])))
            if "batt" in q:
                sim["batt"] = max(10.0, min(16.0, float(q["batt"][0])))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"OK")
            return
        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    threading.Thread(target=telemetry_loop, daemon=True).start()
    threading.Thread(target=run_boot_sequence, daemon=True).start()
    print("[SIM PANEL] http://127.0.0.1:8088", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8088), Handler).serve_forever()
