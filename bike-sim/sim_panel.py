#!/usr/bin/env python3
"""
Zontes 368G ARM64 Bike OS Simulator - Live 1280x720 TFT Display & Control Panel (:8088)
- Renders the REAL 1280x720 TFT theme from /etc/zt/theme + /etc/zt/th + /etc/zt/fonts
- Driven live by /tmp/zt_live (speed, RPM, fuel, battery, blinking turn arrows)
- Overlays live Rear Camera feed whenever REAL ARM64 smart_camd opens /tmp/DVR_Server
- All theme switches go through REAL /etc/zt/web.sh (:8080)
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
DVR_STATE_PATH = "/tmp/sim_dvr_state"
DVR_LOG_PATH = "/tmp/sim_dvr.log"
CAMD_LOG_PATH = "/tmp/smart_camd.log"
WEB_LOG_PATH = "/etc/zt/web.log"
THEME_PATH = "/etc/zt/theme"

sim = {
    "turn": "off",  # off | left | right | hazard
    "spd": 68,
    "rpm": 5200,
    "batt": 13.8,
    "fuel_b": 4,
    "mode": "T",
    "cam_mode": "frame",  # frame | full
    "blink": False,
}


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


def read_tail(path, n=25):
    if not os.path.exists(path):
        return ""
    with open(path, "r", errors="ignore") as f:
        lines = f.readlines()
    return "".join(lines[-n:])


def telemetry_loop():
    while True:
        sim["blink"] = not sim["blink"]
        lamps = ["0011_235_68x55_0", "0018_575_61x58_2", "0503_669_106x41_0"]
        if sim["blink"]:
            if sim["turn"] in ("left", "hazard"):
                lamps.insert(0, "0011_014_79x55_0")
            if sim["turn"] in ("right", "hazard"):
                lamps.insert(0, "1189_014_79x55_0")
        now = time.localtime()
        fuel_l = round((sim["fuel_b"] / 6.0) * 17.0, 1)
        body = (
            f"live=1\nmodel=TH\nrun={1 if sim['spd'] > 0 else 0}\n"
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
<html lang="th"><head><meta charset="utf-8"><title>Zontes 368G Live TFT Simulator (ARM64 OS)</title>
<style>
*{box-sizing:border-box}
body{font-family:system-ui,-apple-system,sans-serif;background:#070c17;color:#e2e8f0;margin:0;padding:18px}
.wrap{max-width:1280px;margin:0 auto}
.top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px}
h1{margin:0;color:#38bdf8;font-size:20px}
.sub{color:#94a3b8;font-size:12px}
.tft-shell{background:#020617;border:3px solid #1e293b;border-radius:20px;padding:10px;box-shadow:0 20px 60px rgba(0,0,0,.65);margin-bottom:16px}
.tft-wrap{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden}
#tft{width:100%;height:100%;display:block}
.grid{display:grid;grid-template-columns:1.25fr 1fr;gap:14px}
@media(max-width:960px){.grid{grid-template-columns:1fr}}
.card{background:#0f172a;border:1px solid #1e293b;border-radius:14px;padding:14px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}
button,select{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:10px;padding:8px 13px;cursor:pointer;font-weight:600;font-size:13px}
button:hover{border-color:#38bdf8}
button.on{background:#0284c7;border-color:#38bdf8;color:#fff}
button.warn{background:#ea580c;border-color:#fb923c;color:#fff}
.badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700}
.cam-on{background:#16a34a;color:#fff}.cam-off{background:#334155;color:#cbd5e1}
.sliders{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.sl label{display:flex;justify-content:space-between;font-size:12px;color:#cbd5e1;margin-bottom:3px}
.sl input{width:100%;accent-color:#38bdf8}
pre{background:#020617;border:1px solid #1e293b;border-radius:10px;padding:9px;font-size:11.5px;overflow:auto;max-height:135px;margin:6px 0 0;color:#7dd3fc}
</style></head><body><div class="wrap">
  <div class="top">
    <div>
      <h1>Zontes 368G · Live 1280×720 TFT Simulator (ARM64 Linux OS)</h1>
      <div class="sub">Real <code>/etc/zt/web.sh</code> (:8080) · Real PTY Telnet (:2323) · Real <code>/tmp/DVR_Server</code> · Real ARM64 <code>smart_camd</code> (QEMU)</div>
    </div>
    <div style="display:flex;gap:8px;align-items:center">
      <span style="font-size:13px;color:#94a3b8">ธีมบนรถ: <b id="theme-lbl" style="color:#fff">-</b></span>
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
      <div style="font-weight:700;margin-bottom:6px">ควบคุมรถจำลอง (ส่งเข้า /tmp/zt_live &amp; Real web.sh :8080)</div>
      <div class="row">
        <button id="b-left" onclick="setTurn('left')">⬅ ไฟเลี้ยวซ้าย</button>
        <button id="b-off" onclick="setTurn('off')">ปิดไฟเลี้ยว</button>
        <button id="b-right" onclick="setTurn('right')">ไฟเลี้ยวขวา ➡</button>
        <button id="b-hazard" onclick="setTurn('hazard')">⚠ ไฟฉุกเฉิน</button>
        <button id="b-cam-frame" onclick="setCamMode('frame')">กล้อง: กรอบกลาง</button>
        <button id="b-cam-full" onclick="setCamMode('full')">กล้อง: เต็มจอ</button>
      </div>
      <div class="row">
        <span style="font-size:12px;color:#94a3b8">เปลี่ยนธีมผ่าน Real <code>web.sh</code>:</span>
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
      <div style="font-weight:700;font-size:13px">Log: /tmp/DVR_Server (Factory IPC)</div><pre id="dvrlog"></pre>
      <div style="font-weight:700;font-size:13px;margin-top:8px">Log: ARM64 smart_camd + /etc/zt/web.log</div><pre id="camlog"></pre>
    </div>
  </div>
</div>

<script>
const cvs = document.getElementById('tft');
const ctx = cvs.getContext('2d');
let themesExact = {};
let imgCache = new Map();
let state = { theme: 'bighex', turn: 'off', blink: false, spd: 68, rpm: 5200, fuel_b: 4, batt: 13.8, mode: 'T', cam_mode: 'frame', dvr: { open: '0', cam: '1', last_hex: '' } };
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
  setInterval(poll, 350);
  requestAnimationFrame(drawLoop);
}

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
    document.getElementById('theme-lbl').textContent = d.theme || 'bighex';
    const sel = document.getElementById('theme-sel');
    if (sel.value !== d.theme && d.theme) sel.value = d.theme;
    const badge = document.getElementById('cam-badge');
    const isOpen = d.dvr && d.dvr.open === '1';
    badge.textContent = isOpen ? `DVR: REAR OPEN (${d.dvr.last_hex})` : 'DVR: CLOSED';
    badge.className = 'badge ' + (isOpen ? 'cam-on' : 'cam-off');
    for (const k of ['left','off','right','hazard']) document.getElementById('b-'+k).className = d.turn === k ? (k==='hazard'?'warn':'on') : '';
    document.getElementById('b-mode-t').className = d.mode === 'T' ? 'on' : '';
    document.getElementById('b-mode-s').className = d.mode === 'S' ? 'warn' : '';
    document.getElementById('b-cam-frame').className = d.cam_mode === 'frame' ? 'on' : '';
    document.getElementById('b-cam-full').className = d.cam_mode === 'full' ? 'on' : '';
    document.getElementById('dvrlog').textContent = d.dvr_log || '(waiting...)';
    document.getElementById('camlog').textContent = (d.cam_log || '') + '\n--- web.log ---\n' + (d.web_log || '');
  } catch {}
}

function drawRearCameraOverlay(tSec) {
  const isFull = state.cam_mode === 'full';
  const x = isFull ? 0 : 154, y = isFull ? 0 : 86, w = isFull ? 1280 : 972, h = isFull ? 720 : 548;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, isFull ? 0 : 18);
  ctx.clip();

  // Simulated rear road camera feed (moving perspective road lines)
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.38, '#1e293b');
  grad.addColorStop(0.40, '#1f2937');
  grad.addColorStop(1, '#0b0f19');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  const hy = y + h * 0.40;
  const cx = x + w * 0.5;
  // Road trapezoid
  ctx.fillStyle = '#18202c';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.08, hy);
  ctx.lineTo(cx + w * 0.08, hy);
  ctx.lineTo(x + w * 0.92, y + h);
  ctx.lineTo(x + w * 0.08, y + h);
  ctx.closePath();
  ctx.fill();

  // Animated center dashed road lines
  const speedFactor = Math.max(0.4, (state.spd || 40) / 35);
  const phase = (tSec * speedFactor) % 1;
  ctx.strokeStyle = 'rgba(250,204,21,0.85)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const p0 = ((i + phase) / 6);
    const p1 = Math.min(1, p0 + 0.07);
    const y0 = hy + Math.pow(p0, 2.2) * (y + h - hy);
    const y1 = hy + Math.pow(p1, 2.2) * (y + h - hy);
    ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y1); ctx.stroke();
  }

  // Distance guide lines (parking / blind-spot safety lines)
  ctx.strokeStyle = 'rgba(34,197,94,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.28, y + h * 0.92); ctx.lineTo(cx - w * 0.14, y + h * 0.56);
  ctx.moveTo(cx + w * 0.28, y + h * 0.92); ctx.lineTo(cx + w * 0.14, y + h * 0.56);
  ctx.stroke();

  // Top HUD bar
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.fillRect(x, y, w, 44);
  ctx.fillStyle = '#ef4444';
  ctx.beginPath(); ctx.arc(x + 22, y + 22, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 17px system-ui';
  ctx.fillText(`REAR CAMERA LIVE · DVR_Server (${state.dvr?.last_hex || '55 AA 11 01'})`, x + 38, y + 28);
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'right';
  ctx.fillText(`${state.spd} km/h · smart_camd ARM64`, x + w - 18, y + 28);
  ctx.textAlign = 'left';
  ctx.restore();

  if (!isFull) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.stroke();
  }
}

function drawLoop(ms) {
  const tSec = ms / 1000;
  if (demoOn) {
    demoT += 0.04;
    const sp = Math.round(70 + Math.sin(demoT) * 55);
    const rp = Math.round(1800 + sp * 60);
    state.spd = sp; state.rpm = rp;
    document.getElementById('s-spd').value = sp;
    document.getElementById('s-rpm').value = rp;
    document.getElementById('v-spd').textContent = sp + ' km/h';
    document.getElementById('v-rpm').textContent = rp + ' rpm';
  }

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1280, 720);

  const th = state.theme || 'bighex';
  const suf = state.mode === 'S' ? 's' : 't';
  const cfg = themesExact[th] || {};
  const basePng = cfg.bg ? `/th/${th}/${cfg.bg}` : `/th/${th}/ride_${suf}.png`;
  const altPng = `/th/${th}/bg_${suf}.png`;
  const im = loadImg(basePng);
  if (im.complete && im.naturalWidth > 0) {
    ctx.drawImage(im, 0, 0, 1280, 720);
  } else {
    const im2 = loadImg(altPng);
    if (im2.complete && im2.naturalWidth > 0) ctx.drawImage(im2, 0, 0, 1280, 720);
  }

  // Draw live numeric telemetry overlay using theme fields (if present) or clean center HUD
  const vals = {
    spd: String(state.spd), spdlz: state.spd < 10 ? '00' : state.spd < 100 ? '0' : '',
    rpm: String(state.rpm), rpmk: (state.rpm / 1000).toFixed(1),
    batt: Number(state.batt).toFixed(1), fuel: ((state.fuel_b / 6) * 17).toFixed(1),
    range: String(Math.round((state.fuel_b / 6) * 17 * 29.4)), eco: '29.4',
    cool: '82', amb: '29', tyf: '34.7', tyr: '35.1', odo: '4363', trip: '57.9',
    clock: new Date().toTimeString().slice(0, 5), MODE: state.mode === 'S' ? 'SPORT' : 'TOUR',
  };
  if (Array.isArray(cfg.fields) && cfg.fields.length) {
    for (const f of cfg.fields) {
      if (f.scr && f.scr !== 'ride') continue;
      let txt = f.fmt || f.key || '';
      txt = txt.replace(/\{(\w+)\}/g, (_, k) => vals[k] ?? '');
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
    ctx.fillStyle = 'rgba(2,6,23,0.45)';
    ctx.beginPath(); ctx.roundRect(515, 285, 250, 140, 20); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = '800 84px system-ui'; ctx.fillText(String(state.spd), 640, 385);
    ctx.font = '600 18px system-ui'; ctx.fillStyle = '#94a3b8'; ctx.fillText(`km/h · ${state.rpm} RPM`, 640, 412);
    ctx.textAlign = 'left';
  }

  // Draw live Rear Camera overlay when REAL ARM64 smart_camd opened /tmp/DVR_Server!
  if (state.dvr && state.dvr.open === '1') {
    drawRearCameraOverlay(tSec);
  }

  // Draw blinking Left / Right turn-signal arrows (from /tmp/zt_live)
  if (state.blink) {
    ctx.fillStyle = '#22c55e';
    if (state.turn === 'left' || state.turn === 'hazard') {
      ctx.beginPath();
      ctx.moveTo(22, 42); ctx.lineTo(62, 18); ctx.lineTo(62, 32); ctx.lineTo(90, 32);
      ctx.lineTo(90, 52); ctx.lineTo(62, 52); ctx.lineTo(62, 66); ctx.closePath();
      ctx.fill();
    }
    if (state.turn === 'right' || state.turn === 'hazard') {
      ctx.beginPath();
      ctx.moveTo(1258, 42); ctx.lineTo(1218, 18); ctx.lineTo(1218, 32); ctx.lineTo(1190, 32);
      ctx.lineTo(1190, 52); ctx.lineTo(1218, 52); ctx.lineTo(1218, 66); ctx.closePath();
      ctx.fill();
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
            theme = open(THEME_PATH).read().strip() if os.path.exists(THEME_PATH) else "bighex"
            payload = json.dumps({
                "theme": theme,
                "turn": sim["turn"],
                "blink": sim["blink"],
                "spd": sim["spd"],
                "rpm": sim["rpm"],
                "fuel_b": sim["fuel_b"],
                "batt": sim["batt"],
                "mode": sim["mode"],
                "cam_mode": sim["cam_mode"],
                "dvr": read_kv(DVR_STATE_PATH),
                "dvr_log": read_tail(DVR_LOG_PATH, 12),
                "cam_log": read_tail(CAMD_LOG_PATH, 12),
                "web_log": read_tail(WEB_LOG_PATH, 10),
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
    print("[SIM PANEL] http://127.0.0.1:8088", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8088), Handler).serve_forever()
