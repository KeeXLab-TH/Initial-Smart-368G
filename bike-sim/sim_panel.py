#!/usr/bin/env python3
"""
Zontes 368G ARM64 Bike OS Simulator - Live Telemetry & Control Panel (:8088)
Updates /tmp/zt_live continuously (matching real bike format) and provides a web UI
to toggle left/right turn signals, inspect /etc/zt/theme, /tmp/DVR_Server state, and logs.
"""
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

LIVE_PATH = "/tmp/zt_live"
OK_PATH = "/tmp/zt_ok"
DVR_STATE_PATH = "/tmp/sim_dvr_state"
DVR_LOG_PATH = "/tmp/sim_dvr.log"
CAMD_LOG_PATH = "/tmp/smart_camd.log"
WEB_LOG_PATH = "/etc/zt/web.log"
THEME_PATH = "/etc/zt/theme"

sim = {
    "turn": "off",  # off | left | right | hazard
    "spd": 0,
    "rpm": 1450,
    "batt": 13.8,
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
    blink = False
    while True:
        blink = not blink
        lamps = ["0011_235_68x55_0", "0018_575_61x58_2", "0503_669_106x41_0"]
        if blink:
            if sim["turn"] in ("left", "hazard"):
                lamps.insert(0, "0011_014_79x55_0")
            if sim["turn"] in ("right", "hazard"):
                lamps.insert(0, "1189_014_79x55_0")
        now = time.localtime()
        body = (
            f"live=1\nmodel=TH\nrun={1 if sim['spd'] > 0 else 0}\n"
            f"spd={sim['spd']}\nrpm={sim['rpm']}\n"
            f"hh={now.tm_hour:02d}\nmm={now.tm_min:02d}\n"
            f"trip_a=57.9\ntrip_b=66.6\nodo=4363\nfuel_l=11.4\nrange=260\nkml=29.4\n"
            f"batt={sim['batt']:.1f}\ntyf=34.7\ntyf_bad=0\ntyf_c=35\ntyr=35.1\ntyr_bad=0\ntyr_c=38\n"
            f"fuel_b=4\nmode=T\nbeam=0\nfaults=0\n"
            f"lamps={','.join(lamps)},\nlampn={len(lamps)}\n"
        )
        with open(LIVE_PATH + ".tmp", "w") as f:
            f.write(body)
        os.replace(LIVE_PATH + ".tmp", LIVE_PATH)
        with open(OK_PATH, "w") as f:
            f.write(f"{time.monotonic():.1f} alive\n")
        time.sleep(0.35)


HTML = """<!doctype html>
<html lang="th"><head><meta charset="utf-8"><title>Zontes 368G ARM64 Bike OS Simulator</title>
<style>
body{font-family:system-ui,sans-serif;background:#0b1220;color:#e2e8f0;margin:0;padding:24px}
.wrap{max-width:980px;margin:0 auto}
h1{margin:0 0 6px;color:#38bdf8;font-size:22px}
.sub{color:#94a3b8;font-size:13px;margin-bottom:18px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.card{background:#111b2e;border:1px solid #233354;border-radius:14px;padding:16px}
.row{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
button{background:#1e293b;color:#f8fafc;border:1px solid #334155;border-radius:10px;padding:9px 14px;cursor:pointer;font-weight:600}
button.on{background:#0284c7;border-color:#38bdf8}
.badge{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700}
.cam-on{background:#16a34a;color:#fff}.cam-off{background:#334155;color:#cbd5e1}
pre{background:#070d18;border:1px solid #1e293b;border-radius:10px;padding:10px;font-size:12px;overflow:auto;max-height:190px;margin:8px 0 0;color:#a5f3fc}
</style></head><body><div class="wrap">
<h1>Zontes 368G ARM64 Bike OS Simulator (WSL2 + BusyBox + QEMU)</h1>
<div class="sub">Real <code>/etc/zt/web.sh</code> (:8080) · Real <code>busybox telnetd</code> (:2323) · Real <code>/tmp/DVR_Server</code> · Real ARM64 <code>smart_camd</code></div>
<div class="grid">
  <div class="card">
    <div><b>สถานะจอรถ &amp; กล้องหลัง (DVR_Server)</b></div>
    <div style="margin-top:10px">ธีมปัจจุบัน (<code>/etc/zt/theme</code>): <b id="theme">-</b></div>
    <div style="margin-top:8px">กล้องหลัง (<code>/tmp/DVR_Server</code>): <span id="cam" class="badge cam-off">CLOSED</span></div>
    <div style="margin-top:12px"><b>จำลองไฟเลี้ยวรถ</b></div>
    <div class="row">
      <button id="b-left" onclick="setTurn('left')">⬅ ไฟเลี้ยวซ้าย</button>
      <button id="b-off" onclick="setTurn('off')">ปิดไฟเลี้ยว</button>
      <button id="b-right" onclick="setTurn('right')">ไฟเลี้ยวขวา ➡</button>
      <button id="b-hazard" onclick="setTurn('hazard')">ไฟฉุกเฉิน</button>
    </div>
    <div style="margin-top:12px"><b>ทดสอบสลับธีมผ่าน Real web.sh (:8080)</b></div>
    <div class="row">
      <button onclick="setTheme('bighex')">Big Hexagon</button>
      <button onclick="setTheme('hyper')">Hyperdrive</button>
      <button onclick="setTheme('starship')">Starship</button>
      <button onclick="setTheme('aurora')">Aurora</button>
    </div>
  </div>
  <div class="card">
    <div><b>Log: /tmp/DVR_Server</b></div><pre id="dvrlog"></pre>
    <div style="margin-top:10px"><b>Log: ARM64 smart_camd</b></div><pre id="camlog"></pre>
  </div>
</div>
<div class="card" style="margin-top:16px">
  <div><b>Log: /etc/zt/web.log (Real web.sh)</b></div><pre id="weblog"></pre>
</div>
</div>
<script>
async function setTurn(t){ await fetch('/api/turn?v='+t,{method:'POST'}); poll(); }
async function setTheme(th){ await fetch('http://127.0.0.1:8080/set?theme='+th,{method:'POST'}); poll(); }
async function poll(){
  const d = await (await fetch('/api/status')).json();
  document.getElementById('theme').textContent = d.theme || '(none)';
  const cam = document.getElementById('cam');
  cam.textContent = d.dvr.open === '1' ? 'OPEN (cam=' + d.dvr.cam + ' · ' + d.dvr.last_hex + ')' : 'CLOSED';
  cam.className = 'badge ' + (d.dvr.open === '1' ? 'cam-on' : 'cam-off');
  for (const k of ['left','off','right','hazard']) document.getElementById('b-'+k).className = d.turn === k ? 'on' : '';
  document.getElementById('dvrlog').textContent = d.dvr_log || '(waiting...)';
  document.getElementById('camlog').textContent = d.cam_log || '(waiting...)';
  document.getElementById('weblog').textContent = d.web_log || '(waiting...)';
}
setInterval(poll, 500); poll();
</script></body></html>"""


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_GET(self):
        if self.path == "/api/status":
            theme = open(THEME_PATH).read().strip() if os.path.exists(THEME_PATH) else ""
            payload = json.dumps({
                "theme": theme,
                "turn": sim["turn"],
                "dvr": read_kv(DVR_STATE_PATH),
                "dvr_log": read_tail(DVR_LOG_PATH, 15),
                "cam_log": read_tail(CAMD_LOG_PATH, 15),
                "web_log": read_tail(WEB_LOG_PATH, 15),
            }).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(payload)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(HTML.encode())

    def do_POST(self):
        if self.path.startswith("/api/turn?v="):
            v = self.path.split("v=", 1)[1]
            if v in ("off", "left", "right", "hazard"):
                sim["turn"] = v
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"OK")
            return
        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    threading.Thread(target=telemetry_loop, daemon=True).start()
    print("[SIM PANEL] http://127.0.0.1:8088", flush=True)
    HTTPServer(("0.0.0.0", 8088), Handler).serve_forever()
