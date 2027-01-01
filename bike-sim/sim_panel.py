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
BOOT_ANIM_DIR = os.path.join(REPO, "bike-sim", "boot_anim")
OEM_SET_DIR = os.path.join(REPO, "bike-sim", "oem_set")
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
    sim["boot_started"] = time.time()
    sim["boot_pct"] = 0
    sim["boot_step"] = "Playing factory /etc/input/0..50.jpg (animation.fex)..."
    os_log("KEY-ON: Linux 4.9.170 aarch64 -> playing real Zontes boot animation (51 frames)")
    time.sleep(0.7)
    os_log("zt_start.sh: enable=1 bootfail=0/3 -> LD_PRELOAD=/etc/zt/zt_theme.so Launcher")
    time.sleep(0.8)
    os_log("start_dvr.sh: /tmp/DVR_Server ready · smart_camd (ARM64) active")
    time.sleep(0.9)
    os_log("web_start.sh: port 8080 listening · heartbeat alive")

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
.joy-wrap{display:flex;align-items:center;gap:16px;margin:10px 0;padding:12px;background:#070d18;border:1px solid #1e293b;border-radius:14px}
.dpad{display:grid;grid-template-columns:46px 46px 46px;grid-template-rows:42px 42px 42px;gap:5px;flex-shrink:0}
.dpad button{padding:0;display:flex;align-items:center;justify-content:center;font-size:15px;border-radius:10px;background:#1e293b}
.dpad .set-btn{background:#0284c7;border-color:#38bdf8;color:#fff;font-size:12px;font-weight:800;border-radius:50%}
.joy-side{display:flex;flex-direction:column;gap:6px;flex:1}
pre{background:#020617;border:1px solid #1e293b;border-radius:10px;padding:8px;font-size:11px;overflow:auto;max-height:115px;margin:5px 0 0;color:#7dd3fc}
</style></head><body><div class="wrap">
  <div class="top">
    <div>
      <h1>Zontes 368G · Full Bike OS &amp; 1280×720 TFT Simulator (ARM64 Linux)</h1>
      <div class="sub">Real 51-Frame Factory Boot · Real Zontes OEM Settings Graphics (83 PNGs) · Real <code>/etc/zt/web.sh</code> (:8080) · Real PTY Telnet (:2323) · Real ARM64 <code>smart_camd</code></div>
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <span style="font-size:13px;color:#94a3b8">สถานะ: <b id="pwr-lbl" style="color:#38bdf8">ON</b> · ธีม: <b id="theme-lbl" style="color:#fff">-</b></span>
      <span id="cam-badge" class="badge cam-off">DVR: CLOSED</span>
    </div>
  </div>

  <div class="tft-shell">
    <div class="tft-wrap">
      <canvas id="tft" width="1280" height="720" style="display:block"></canvas>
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
      <div class="joy-wrap">
        <div class="dpad">
          <div></div><button onclick="joy('up')" title="ArrowUp">▲</button><div></div>
          <button onclick="joy('left')" title="ArrowLeft">◀</button>
          <button class="set-btn" onclick="joy('set')" title="Enter">SET</button>
          <button onclick="joy('right')" title="ArrowRight">▶</button>
          <div></div><button onclick="joy('down')" title="ArrowDown">▼</button><div></div>
        </div>
        <div class="joy-side">
          <div style="font-size:12.5px;font-weight:700;color:#38bdf8">🕹 Handlebar Joystick (ปุ่มแฮนด์รถ)</div>
          <div style="font-size:11.5px;color:#94a3b8">กด <b>SET</b> (หรือ Enter) เพื่อเข้า/เลือก <b>Settings</b> · กด <b>▲▼◀▶</b> เลื่อนเมนู · กด <b>BACK</b> (หรือ Esc) ย้อนกลับ</div>
          <div class="row" style="margin:2px 0 0">
            <button onclick="joy('set')" class="on">⚙ เข้าเมนู Settings (SET)</button>
            <button onclick="joy('back')">↩ ย้อนกลับ (BACK)</button>
          </div>
        </div>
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
let allThemeKeys = [];
let imgCache = new Map();
let state = { power: 'on', screen: 'ride', boot_step: '', boot_pct: 100, theme: 'bighex', name: 'Thanapoom', tagline: 'Excellent of Mechatronics', turn: 'off', blink: false, spd: 68, rpm: 5200, fuel_b: 4, batt: 13.8, mode: 'T', cam_mode: 'frame', dvr: { open: '0', cam: '1', last_hex: '' } };
let demoOn = false, demoT = 0;

// Real Zontes 368G OEM Settings Menu (using exact extracted SET_NIGHT_B_*.png from /usr/bin/Launcher)
const MENU_ITEMS = [
  { id: 'theme',   title: 'THEME · ธีมหน้าจอ (80 ธีม + โรงงาน)', ck: 'SET_NIGHT_B_Check_theme1.png',     uc: 'SET_NIGHT_B_UnCheck_theme1.png',     sub: () => state.theme || 'bighex' },
  { id: 'dvrprev', title: 'DVR PREVIEW · กล้องหลังสด',            ck: 'SET_NIGHT_B_Check_dvrpreview.png', uc: 'SET_NIGHT_B_UnCheck_dvrpreview.png', sub: () => state.dvr?.open === '1' ? 'REAR LIVE' : 'กด SET เปิดกล้อง' },
  { id: 'dvrset',  title: 'DVR SETTINGS · ตั้งค่ากล้องไฟเลี้ยว',  ck: 'SET_NIGHT_B_Check_dvrset.png',     uc: 'SET_NIGHT_B_UnCheck_dvrset.png',     sub: () => state.cam_mode === 'full' ? 'FULL SCREEN' : 'CENTER FRAME' },
  { id: 'tire',    title: 'TPMS · แรงดันลมยาง & อุณหภูมิ',        ck: 'SET_NIGHT_B_Check_tire.png',       uc: 'SET_NIGHT_B_UnCheck_tire.png',       sub: () => 'F 34.7 psi (35°C) · R 35.1 psi (38°C)' },
  { id: 'tcs',     title: 'TCS · ระบบป้องกันล้อหมุนฟรี',          ck: 'SET_NIGHT_B_Check_tcson.png',      uc: 'SET_NIGHT_B_UnCheck_tcs.png',        sub: () => oemState.tcs ? 'TCS ON' : 'TCS OFF' },
  { id: 'abs',     title: 'ABS · ระบบเบรก ABS ล้อหลัง',           ck: 'SET_NIGHT_B_Check_abs.png',        uc: 'SET_NIGHT_B_UnCheck_abs.png',        sub: () => oemState.abs ? 'ABS DUAL ON' : 'REAR OFF (OFF-ROAD)' },
  { id: 'bt',      title: 'BLUETOOTH · เชื่อมต่อบลูทูธ',          ck: 'SET_NIGHT_B_Check_bt.png',         uc: 'SET_NIGHT_B_UnCheck_bt.png',         sub: () => 'ZONTES-368G-BT · Ready' },
  { id: 'wifi',    title: 'INTERCONNECTION · Wi-Fi & 8080',       ck: 'SET_NIGHT_B_Check_ecconnect.png',  uc: 'SET_NIGHT_B_UnCheck_ecconnect.png',  sub: () => 'ZT_e08f210987be_3 · 192.168.3.1:8080' },
  { id: 'lcd',     title: 'BRIGHTNESS · ความสว่างจอ TFT',         ck: 'SET_NIGHT_B_Check_lcd.png',        uc: 'SET_NIGHT_B_UnCheck_lcd.png',        sub: () => `Level ${oemState.bright} / 5 (AUTO)` },
  { id: 'unit',    title: 'UNIT & MODE · หน่วย / โหมดขับขี่',     ck: 'SET_NIGHT_B_Check_unit.png',       uc: 'SET_NIGHT_B_UnCheck_unit.png',       sub: () => `km/h · psi · ${state.mode === 'S' ? 'SPORT' : 'TOUR'}` },
  { id: 'time',    title: 'TIME · นาฬิกา',                        ck: 'SET_NIGHT_B_Check_time.png',       uc: 'SET_NIGHT_B_UnCheck_time.png',       sub: () => new Date().toTimeString().slice(0, 8) },
  { id: 'lang',    title: 'LANGUAGE · ภาษา',                      ck: 'SET_NIGHT_B_Check_launguage.png',  uc: 'SET_NIGHT_B_UnCheck_launguage.png',  sub: () => oemState.lang },
  { id: 'vechl',   title: 'VEHICLE INFO · ข้อมูลระบบรถ',          ck: 'SET_NIGHT_B_Check_vechl.png',      uc: 'SET_NIGHT_B_UnCheck_vechl.png',      sub: () => 'kunos 4.9.170 aarch64 · ZT-FR5X-24XG' },
  { id: 'reboot',  title: 'UPGRADE / REBOOT · รีบูตจอ 51 เฟรม',   ck: 'SET_NIGHT_B_Check_upgrade.png',    uc: 'SET_NIGHT_B_UnCheck_upgrade.png',    sub: () => 'v1.4.17 · /etc/input/0..50.jpg' },
];
let oemState = { tcs: true, abs: true, bright: 5, lang: 'TH / EN' };
let menuOpen = false;
let menuIdx = 0;
let subMenu = null; // null | 'theme'
let themeCursor = 0;

function joy(dir) {
  if (state.power === 'off') {
    if (dir === 'set') sendAction('key_on');
    return;
  }
  if (state.power === 'boot' || state.power === 'welcome') return;

  if (!menuOpen) {
    if (dir === 'set') {
      menuOpen = true;
      subMenu = null;
      return;
    }
    const order = ['ride', 'stop', 'day', 'summary'];
    const cur = order.indexOf(state.screen);
    if (dir === 'right') setScreen(order[(cur + 1 + order.length) % order.length]);
    else if (dir === 'left') setScreen(order[(cur - 1 + order.length) % order.length]);
    else if (dir === 'up') setMode(state.mode === 'T' ? 'S' : 'T');
    else if (dir === 'down') setTurn(state.turn === 'off' ? 'left' : 'off');
    return;
  }

  if (dir === 'back') {
    if (subMenu) { subMenu = null; return; }
    menuOpen = false;
    return;
  }

  if (subMenu === 'theme') {
    if (!allThemeKeys.length) return;
    if (dir === 'up' || dir === 'left') themeCursor = (themeCursor - 1 + allThemeKeys.length) % allThemeKeys.length;
    else if (dir === 'down' || dir === 'right') themeCursor = (themeCursor + 1) % allThemeKeys.length;
    else if (dir === 'set') {
      setTheme(allThemeKeys[themeCursor]);
      subMenu = null;
      menuOpen = false;
    }
    return;
  }

  // Real Zontes horizontal carousel: Left/Right (or Up/Down) scrolls items!
  if (dir === 'left' || dir === 'up') menuIdx = (menuIdx - 1 + MENU_ITEMS.length) % MENU_ITEMS.length;
  else if (dir === 'right' || dir === 'down') menuIdx = (menuIdx + 1) % MENU_ITEMS.length;
  else if (dir === 'set') {
    const item = MENU_ITEMS[menuIdx];
    if (item.id === 'theme') {
      subMenu = 'theme';
      themeCursor = Math.max(0, allThemeKeys.indexOf(state.theme));
    } else if (item.id === 'dvrprev') {
      menuOpen = false;
      setTurn(state.turn === 'off' ? 'left' : 'off');
    } else if (item.id === 'dvrset') {
      setCamMode(state.cam_mode === 'frame' ? 'full' : 'frame');
    } else if (item.id === 'tcs') {
      oemState.tcs = !oemState.tcs;
    } else if (item.id === 'abs') {
      oemState.abs = !oemState.abs;
    } else if (item.id === 'lcd') {
      oemState.bright = (oemState.bright % 5) + 1;
    } else if (item.id === 'unit') {
      setMode(state.mode === 'T' ? 'S' : 'T');
    } else if (item.id === 'lang') {
      oemState.lang = oemState.lang === 'TH / EN' ? 'EN / TH' : 'TH / EN';
      fetch('http://127.0.0.1:8080/set?lang=' + (oemState.lang.startsWith('TH') ? 'th' : 'en'), { method: 'POST' }).catch(() => {});
    } else if (item.id === 'reboot') {
      menuOpen = false; subMenu = null;
      sendAction('key_on');
    }
  }
}

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowUp') { e.preventDefault(); joy('up'); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); joy('down'); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); joy('left'); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); joy('right'); }
  else if (e.key === 'Enter') { e.preventDefault(); joy('set'); }
  else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); joy('back'); }
});

const BOOT_FRAMES = [];
let bootAnimStartMs = 0;
let lastPower = '';

function loadImg(url) {
  if (imgCache.has(url)) return imgCache.get(url);
  const im = new Image();
  im.src = url;
  imgCache.set(url, im);
  return im;
}

async function init() {
  // Preload all 51 real Zontes 368G factory boot animation frames (/etc/input/0..50.jpg)
  for (let i = 0; i <= 50; i++) {
    BOOT_FRAMES.push(loadImg(`/boot_anim/${i}.jpg`));
  }
  try {
    themesExact = await (await fetch('/themes_exact.json')).json();
    const sel = document.getElementById('theme-sel');
    const keys = Object.keys(themesExact).filter(k => !/_(g|o|p|l|r|dawn|dusk|night|th)$/.test(k)).sort();
    allThemeKeys = keys;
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
    const pwrEl = document.getElementById('pwr-lbl');
    if (pwrEl) pwrEl.textContent = (d.power || 'on').toUpperCase();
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

function drawBootScreen(ms) {
  if (lastPower !== 'boot') {
    bootAnimStartMs = ms;
    lastPower = 'boot';
  }
  const elapsed = Math.max(0, (ms - bootAnimStartMs) / 1000);
  const idx = Math.min(50, Math.floor(elapsed * 22));
  const im = BOOT_FRAMES[idx];
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1280, 720);
  if (im && im.complete && im.naturalWidth > 0) {
    ctx.drawImage(im, 0, 0, 1280, 720);
  }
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

function drawOemImg(name, x, y, w, h) {
  const im = loadImg('/oem_set/' + name);
  if (im.complete && im.naturalWidth > 0) {
    if (w && h) ctx.drawImage(im, x, y, w, h);
    else ctx.drawImage(im, x, y);
  }
}

function drawSettingsOverlay() {
  ctx.save();
  const bg = ctx.createRadialGradient(640, 320, 80, 640, 360, 740);
  bg.addColorStop(0, '#0c1629'); bg.addColorStop(1, '#02060f');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1280, 720);

  // Top real Zontes title banner (SET_NIGHT_B_Check_txtbg.png 784x154)
  drawOemImg('SET_NIGHT_B_Check_txtbg.png', 248, 8, 784, 112);
  const activeItem = MENU_ITEMS[menuIdx];
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.font = '800 28px system-ui';
  ctx.fillText(subMenu === 'theme' ? 'SELECT THEME · เลือกธีมหน้าจอ (80 ธีม)' : activeItem.title, 640, 56);
  ctx.fillStyle = '#38bdf8'; ctx.font = '600 18px system-ui';
  ctx.fillText(subMenu === 'theme' ? '◀▶ เลื่อนเลือกธีม · SET ติดตั้งจริงผ่าน web.sh · BACK ย้อนกลับ' : activeItem.sub(), 640, 88);
  ctx.textAlign = 'left';

  if (subMenu === 'theme') {
    const start = Math.max(0, Math.min(allThemeKeys.length - 7, themeCursor - 3));
    const slice = allThemeKeys.slice(start, start + 7);
    slice.forEach((k, i) => {
      const idx = start + i;
      const y = 138 + i * 74;
      const sel = idx === themeCursor;
      ctx.fillStyle = sel ? 'rgba(2, 132, 199, 0.38)' : 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = sel ? '#38bdf8' : '#1e293b'; ctx.lineWidth = sel ? 3 : 1;
      ctx.beginPath(); ctx.roundRect(70, y, 520, 62, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = sel ? '#fff' : '#cbd5e1';
      ctx.font = sel ? '800 23px system-ui' : '600 21px system-ui';
      ctx.fillText(`${idx + 1}. ${k}`, 96, y + 39);
      if (k === state.theme) {
        ctx.fillStyle = '#4ade80'; ctx.font = '700 15px system-ui'; ctx.textAlign = 'right';
        ctx.fillText('● ACTIVE', 566, y + 37); ctx.textAlign = 'left';
      }
    });
    drawOemImg('SET_NIGHT_B_Content_stylebg.png', 625, 140, 603, 338);
    const curK = allThemeKeys[themeCursor] || state.theme;
    const pv = loadImg(`/th/${curK}/ride_t.png`);
    ctx.save(); ctx.beginPath(); ctx.roundRect(652, 160, 549, 296, 12); ctx.clip();
    if (pv.complete && pv.naturalWidth > 0) ctx.drawImage(pv, 652, 160, 549, 296);
    ctx.restore();
    ctx.fillStyle = '#38bdf8'; ctx.font = '800 28px system-ui'; ctx.fillText(curK, 652, 524);
    ctx.fillStyle = '#94a3b8'; ctx.font = '600 18px system-ui'; ctx.fillText('กด SET (Enter) เพื่อสลับธีมนี้ทันที · กด BACK (Esc) ย้อนกลับ', 652, 558);
    ctx.restore();
    return;
  }

  // Center real Zontes OEM content panel!
  if (activeItem.id === 'tire') {
    drawOemImg('SET_NIGHT_B_Content_carbody.png', 409, 175, 462, 278);
    drawOemImg('SET_NIGHT_B_Content_Fwnormal.png', 425, 295, 139, 149);
    drawOemImg('SET_NIGHT_B_Content_Rwnormal.png', 715, 292, 138, 153);
    drawOemImg('SET_NIGHT_B_Content_tireLeftLine.png', 90, 210, 346, 200);
    drawOemImg('SET_NIGHT_B_Content_tireRightLine.png', 844, 210, 346, 200);
    ctx.fillStyle = '#38bdf8'; ctx.font = '800 42px system-ui'; ctx.fillText('34.7 psi', 120, 260);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '600 24px system-ui'; ctx.fillText('FRONT · 35 °C', 120, 300);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8'; ctx.font = '800 42px system-ui'; ctx.fillText('35.1 psi', 1160, 260);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '600 24px system-ui'; ctx.fillText('REAR · 38 °C', 1160, 300);
    ctx.textAlign = 'left';
  } else if (activeItem.id === 'theme') {
    drawOemImg('SET_NIGHT_B_Content_stylebg.png', 338, 150, 603, 338);
    const pv = loadImg(`/th/${state.theme || 'bighex'}/ride_t.png`);
    ctx.save(); ctx.beginPath(); ctx.roundRect(365, 170, 549, 296, 12); ctx.clip();
    if (pv.complete && pv.naturalWidth > 0) ctx.drawImage(pv, 365, 170, 549, 296);
    ctx.restore();
  } else if (activeItem.id === 'wifi') {
    drawOemImg('SET_NIGHT_B_Content_ecconnect.png', 160, 165, 549, 296);
    drawOemImg('SET_NIGHT_B_Content_QRbg.png', 750, 160, 353, 307);
    ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.font = '800 24px ui-monospace, monospace';
    ctx.fillText('ZT_e08f210987be_3', 926, 285);
    ctx.fillStyle = '#38bdf8'; ctx.font = '700 22px ui-monospace, monospace';
    ctx.fillText('192.168.3.1:8080', 926, 325);
    ctx.fillStyle = '#4ade80'; ctx.font = '600 18px system-ui';
    ctx.fillText('ID: ZT-FR5X-24XG · PREMIUM', 926, 365);
    ctx.textAlign = 'left';
  } else {
    drawOemImg('SET_NIGHT_B_Content_stylebg.png', 338, 150, 603, 338);
    drawOemImg(activeItem.ck, 588, 195, 104, 104);
    ctx.textAlign = 'center'; ctx.fillStyle = '#f8fafc'; ctx.font = '800 32px system-ui';
    ctx.fillText(activeItem.sub(), 640, 355);
    ctx.fillStyle = '#94a3b8'; ctx.font = '600 20px system-ui';
    ctx.fillText('กด SET (Enter) เพื่อสลับ/ปรับค่า · กด ◀ ▶ เลื่อนเมนู', 640, 405);
    ctx.textAlign = 'left';
  }

  // Bottom REAL Zontes 5-slot curved icon carousel (SET_NIGHT_B_UnCheck_bg0..4 + Check_light2)
  const slots = [
    { dx: -2, x: 110, y: 556, w: 166, h: 109, bg: 'SET_NIGHT_B_UnCheck_bg0.png' },
    { dx: -1, x: 325, y: 566, w: 138, h: 89,  bg: 'SET_NIGHT_B_UnCheck_bg1.png' },
    { dx:  0, x: 552, y: 545, w: 176, h: 118, bg: 'SET_NIGHT_B_Check_light0.png' },
    { dx:  1, x: 817, y: 566, w: 138, h: 89,  bg: 'SET_NIGHT_B_UnCheck_bg3.png' },
    { dx:  2, x: 1004,y: 556, w: 166, h: 109, bg: 'SET_NIGHT_B_UnCheck_bg4.png' },
  ];
  for (const sl of slots) {
    const idx = (menuIdx + sl.dx + MENU_ITEMS.length) % MENU_ITEMS.length;
    const it = MENU_ITEMS[idx];
    drawOemImg(sl.bg, sl.x, sl.y, sl.w, sl.h);
    const iw = sl.dx === 0 ? 78 : 56;
    drawOemImg(sl.dx === 0 ? it.ck : it.uc, sl.x + (sl.w - iw) / 2, sl.y + (sl.h - iw) / 2 - 4, iw, iw);
  }
  ctx.restore();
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
    drawBootScreen(ms);
    requestAnimationFrame(drawLoop);
    return;
  }
  lastPower = state.power;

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

  if (menuOpen && state.power === 'on') {
    drawSettingsOverlay();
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
        if p.startswith("/boot_anim/"):
            rel = os.path.basename(p[11:])
            return self.serve_file(os.path.join(BOOT_ANIM_DIR, rel))
        if p.startswith("/oem_set/"):
            rel = os.path.basename(p[9:])
            return self.serve_file(os.path.join(OEM_SET_DIR, rel))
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
